const {test,before,after}=require('node:test')
const assert=require('node:assert/strict')
const express=require('express')
const {once}=require('node:events')
const {createAccountStore}=require('../lib/account-store')
const {createCollectionStore}=require('../lib/personal-collections')
const {createAccountRouter}=require('../routes/accounts')
const enabled=process.env.POCKETBOOK_TEST_POSTGRES_ADMIN
const integration=enabled?test:test.skip
let fixture,pool
before(async()=>{if(enabled){fixture=await require('./postgres-fixture').postgresFixture(enabled);pool=fixture.pool}})
after(async()=>{if(fixture)await fixture.close()})
function collection(){return {version:2,activeBinderId:'b',cards:[{id:'c',name:'Public card',memo:'PRIVATE',image:null},{id:'private',name:'PRIVATE'}],binders:[{id:'b',name:'Binder',cols:3,rows:3,spread:0,theme:{cover:'#fff'},pages:[['c',...Array(8).fill(null)],Array(9).fill(null)]}]}}
async function setup(t){
 const accounts=createAccountStore({pool}),collections=createCollectionStore({pool})
 const users=[]
 for(let i=0;i<3;i++){const user=await accounts.register({email:`${crypto.randomUUID()}@example.com`,nickname:'User '+i,password:'community-test-password'});users.push({...user,token:await accounts.issueSession(user.id)})}
 await collections.write(users[0].id,users[0].token,0,collection())
 let community
 try{community=require('../lib/community-store').createCommunityStore({pool})}catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error}
 const app=express();app.use('/api/auth',createAccountRouter({store:accounts,collections,community,origins:['http://localhost:8080']}))
 app.use((error,req,res,next)=>res.status(error.status||500).json({error:error.message}))
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)}))
 const call=async(user,path,method='GET',body)=>{const response=await fetch(`http://127.0.0.1:${server.address().port}/api/auth/community`+path,{method,headers:{'Content-Type':'application/json',Origin:'http://localhost:8080','X-Pocketbook-Request':'1','X-Pocketbook-Account':user?.id||'',cookie:user?'pocketbook_session='+user.token:''},body:body===undefined?undefined:JSON.stringify(body)});let data;try{data=await response.json()}catch{}return {status:response.status,data,headers:response.headers}}
 return {users,accounts,collections,community,call}
}
integration('share privacy, revocation, participant authorization and message idempotency',async t=>{
 const {users:[o,b,x],call}=await setup(t)
 const share=await call(o,'/shares','POST',{binderId:'b'});assert.equal(share.status,200)
 const path='/shared/'+share.data.token
 const publicView=await call(null,path);assert.equal(publicView.status,200);assert.equal(JSON.stringify(publicView.data).includes('PRIVATE'),false);assert.equal(JSON.stringify(publicView.data).includes('@example'),false)
 assert.equal(publicView.headers.get('referrer-policy'),'no-referrer')
 assert.equal((await call(o,path+'/conversations','POST',{cardId:'c'})).status,400)
 assert.equal((await call(b,path+'/conversations','POST',{cardId:'private'})).status,404)
 const c=(await call(b,path+'/conversations','POST',{cardId:'c'})).data.conversation
 assert.equal((await call(b,path+'/conversations','POST',{cardId:'c'})).data.conversation.id,c.id)
 assert.equal((await call(x,'/conversations/'+c.id)).status,404)
 assert.equal((await call(x,'/conversations/'+c.id+'/messages','POST',{text:'attack',clientMessageId:'a'})).status,404)
 const m='/conversations/'+c.id+'/messages'
 const first=await call(b,m,'POST',{text:'<script>text</script>',clientMessageId:'same'})
 const second=await call(b,m,'POST',{text:'<script>text</script>',clientMessageId:'same'})
 assert.equal(first.status,200);assert.equal(second.data.message.id,first.data.message.id)
 assert.equal((await call(o,m)).data.messages.length,1)
 assert.equal((await call(o,'/shares/'+share.data.share.id,'DELETE',{})).status,200)
 assert.equal((await call(null,path)).status,404)
 assert.equal((await call(x,path+'/conversations','POST',{cardId:'c'})).status,404)
 assert.equal((await call(b,m)).status,200)
})
integration('concurrent reservations serialize, stale revisions fail, two-party completion persists',async t=>{
 const {users:[o,b,x],call,collections}=await setup(t)
 const share=(await call(o,'/shares','POST',{binderId:'b'})).data
 const path='/shared/'+share.token+'/conversations'
 const c=(await call(b,path,'POST',{cardId:'c'})).data.conversation,d=(await call(x,path,'POST',{cardId:'c'})).data.conversation
 const result=await Promise.all([c,d].map(v=>call(o,'/conversations/'+v.id+'/reserve','POST',{revision:0,amountMinor:100,currency:'KRW'})))
 assert.deepEqual(result.map(r=>r.status).sort(),[200,409])
 const winner=result.find(r=>r.status===200).data.conversation, buyer=winner.buyerId===b.id?b:x,base='/conversations/'+winner.id
 const deleted=collection();deleted.cards=deleted.cards.filter(c=>c.id!=='c');deleted.binders[0].pages[0][0]=null
 await assert.rejects(collections.write(o.id,o.token,1,deleted),{status:409})
 const first=(await call(o,base+'/confirm','POST',{revision:1})).data.conversation;assert.equal(first.state,'reserved')
 assert.equal((await call(buyer,base+'/confirm','POST',{revision:1})).status,409)
 const changed=(await call(o,base+'/reserve','POST',{revision:2,amountMinor:200,currency:'KRW'})).data.conversation;assert.equal(changed.ownerConfirmedAt,null)
 await call(o,base+'/confirm','POST',{revision:3})
 const completed=(await call(buyer,base+'/confirm','POST',{revision:4})).data.conversation;assert.equal(completed.state,'completed')
 assert.equal((await call(o,base+'/cancel','POST',{revision:5})).status,409)
 await collections.write(o.id,o.token,1,deleted)
 assert.equal((await call(buyer,base)).data.conversation.card.name,'Public card')
})
integration('session revocation rechecked inside store; deletion and reservation cannot both succeed',async t=>{
 const {users:[o,b],call,collections,community,accounts}=await setup(t)
 const share=(await call(o,'/shares','POST',{binderId:'b'})).data
 const c=(await call(b,'/shared/'+share.token+'/conversations','POST',{cardId:'c'})).data.conversation
 const deleted=collection();deleted.cards=deleted.cards.filter(c=>c.id!=='c');deleted.binders[0].pages[0][0]=null
 const outcomes=await Promise.allSettled([collections.write(o.id,o.token,1,deleted),community.trade(o.id,o.token,c.id,'reserve',{revision:0,amountMinor:10,currency:'KRW'})])
 assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1)
 await accounts.logout(b.token)
 await assert.rejects(community.sendMessage(b.id,b.token,c.id,{text:'revoked',clientMessageId:'x'}),{status:401})
})
integration('rotated links, account binding, cancellation, cursor paging and account removal',async t=>{
 const {users:[o,b,x],call,community,accounts,collections}=await setup(t)
 const old=(await call(o,'/shares','POST',{binderId:'b'})).data
 const share=(await call(o,'/shares','POST',{binderId:'b'})).data
 assert.equal((await call(null,'/shared/'+old.token)).status,404)
 assert.equal((await call(o,'/shares')).data.shares.length,1)
 assert.equal((await call(null,'/conversations')).status,401)
 assert.equal((await call({...b,id:x.id},'/conversations')).status,409)
 const c=(await call(b,'/shared/'+share.token+'/conversations','POST',{cardId:'c'})).data.conversation,base='/conversations/'+c.id
 assert.equal((await call(b,base+'/reserve','POST',{revision:0,amountMinor:1,currency:'KRW'})).status,403)
 assert.equal((await call(o,base+'/reserve','POST',{revision:0,amountMinor:-1,currency:'KRW'})).status,400)
 assert.equal((await call(b,base+'/messages','POST',{text:'x'.repeat(2001),clientMessageId:'bad'})).status,400)
 for(let i=0;i<51;i++)await community.sendMessage(b.id,b.token,c.id,{text:'Message '+i,clientMessageId:'m'+i})
 const first=(await call(o,base+'/messages')).data
 assert.equal(first.messages.length,50);assert.equal(first.messages[0].text,'Message 0')
 const last=(await call(o,base+'/messages?cursor='+first.nextCursor)).data
 assert.equal(last.messages.length,1);assert.equal(last.messages[0].text,'Message 50')
 assert.equal((await call(o,base+'/messages?cursor='+last.nextCursor)).data.messages.length,0)
 await call(o,base+'/reserve','POST',{revision:0,amountMinor:1,currency:'KRW'})
 assert.equal((await call(b,base+'/cancel','POST',{revision:1})).data.conversation.state,'cancelled')
 const deleted=collection();deleted.cards=deleted.cards.filter(c=>c.id!=='c');deleted.binders[0].pages[0][0]=null
 await collections.write(o.id,o.token,1,deleted)
 await accounts.remove(b.id,'community-test-password',b.email,b.token)
 assert.equal((await call(o,base)).status,404)
 assert.equal((await pool.execute('SELECT id FROM card_messages WHERE conversation_id=?',[c.id]))[0].length,0)
})
integration('cancelled inquiry reopens explicitly without stealing another reservation',async t=>{
 const {users:[o,b,x],call}=await setup(t)
 const share=(await call(o,'/shares','POST',{binderId:'b'})).data,path='/shared/'+share.token+'/conversations'
 const c=(await call(b,path,'POST',{cardId:'c'})).data.conversation,base='/conversations/'+c.id
 await call(b,base+'/messages','POST',{text:'Keep history',clientMessageId:'history'})
 await call(o,base+'/reserve','POST',{revision:0,amountMinor:100,currency:'KRW'})
 await call(o,base+'/confirm','POST',{revision:1})
 const cancelled=(await call(b,base+'/cancel','POST',{revision:2})).data.conversation
 const other=(await call(x,path,'POST',{cardId:'c'})).data.conversation
 await call(o,'/conversations/'+other.id+'/reserve','POST',{revision:0,amountMinor:200,currency:'KRW'})
 const reopened=(await call(b,path,'POST',{cardId:'c'})).data.conversation
 assert.equal(reopened.id,c.id);assert.equal(reopened.state,'inquiry');assert.equal(reopened.revision,cancelled.revision+1)
 for(const key of ['amountMinor','currency','ownerConfirmedAt','buyerConfirmedAt'])assert.equal(reopened[key],null)
 assert.equal((await call(b,base+'/messages')).data.messages[0].text,'Keep history')
 assert.equal((await call(o,base+'/reserve','POST',{revision:reopened.revision,amountMinor:100,currency:'KRW'})).status,409)
 await call(x,'/conversations/'+other.id+'/cancel','POST',{revision:1})
 assert.equal((await call(o,base+'/reserve','POST',{revision:reopened.revision,amountMinor:100,currency:'KRW'})).status,200)
 assert.equal((await call(o,base+'/confirm','POST',{revision:1})).status,409)
})
integration('completed card stays sold after buyer deletion and blocks existing and new buyers',async t=>{
 const {users:[o,b,x],call,accounts}=await setup(t)
 const share=(await call(o,'/shares','POST',{binderId:'b'})).data,path='/shared/'+share.token+'/conversations'
 const c=(await call(b,path,'POST',{cardId:'c'})).data.conversation,base='/conversations/'+c.id
 const other=(await call(x,path,'POST',{cardId:'c'})).data.conversation
 await call(o,base+'/reserve','POST',{revision:0,amountMinor:100,currency:'KRW'})
 await call(o,base+'/confirm','POST',{revision:1});await call(b,base+'/confirm','POST',{revision:2})
 assert.equal((await call(b,path,'POST',{cardId:'c'})).data.conversation.state,'completed')
 await accounts.remove(b.id,'community-test-password',b.email,b.token)
 const slot=(await pool.execute('SELECT state,conversation_id FROM card_trade_slots WHERE owner_id=? AND card_id=?',[o.id,'c']))[0][0]
 assert.equal(slot.state,'completed');assert.equal(slot.conversation_id,null)
 assert.equal((await call(null,'/shared/'+share.token)).data.cards[0].tradeState,'completed')
 assert.equal((await call(x,path,'POST',{cardId:'c'})).status,409)
 assert.equal((await call(o,'/conversations/'+other.id+'/reserve','POST',{revision:0,amountMinor:100,currency:'KRW'})).status,409)
 const user=await accounts.register({email:`${crypto.randomUUID()}@example.com`,nickname:'New buyer',password:'community-test-password'})
 user.token=await accounts.issueSession(user.id)
 assert.equal((await call(user,path,'POST',{cardId:'c'})).status,409)
})
integration('buyer deletion releases an orphan reservation for another buyer',async t=>{
 const {users:[o,b,x],call,accounts}=await setup(t)
 const share=(await call(o,'/shares','POST',{binderId:'b'})).data,path='/shared/'+share.token+'/conversations'
 const c=(await call(b,path,'POST',{cardId:'c'})).data.conversation
 await call(o,'/conversations/'+c.id+'/reserve','POST',{revision:0,amountMinor:100,currency:'KRW'})
 await accounts.remove(b.id,'community-test-password',b.email,b.token)
 assert.equal((await call(null,'/shared/'+share.token)).data.cards[0].tradeState,'available')
 const other=(await call(x,path,'POST',{cardId:'c'})).data.conversation
 assert.equal((await call(o,'/conversations/'+other.id+'/reserve','POST',{revision:0,amountMinor:200,currency:'KRW'})).status,200)
})
