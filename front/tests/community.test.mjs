import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const code=await readFile(new URL('../src/lib/community-api.js',import.meta.url),'utf8').catch(()=> '')
const community=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))

test('prices retain KRW whole units and exact USD cents, rejecting invalid precision',()=>{
    assert.equal(typeof community.amountToMinor,'function')
    assert.equal(community.amountToMinor('15000','KRW'),15000)
    assert.equal(community.amountToMinor('12.30','USD'),1230)
    assert.equal(community.amountToMinor('0.29','USD'),29)
    for(const [value,currency] of [['1.1','KRW'],['1.001','USD'],['-2','USD'],['1e3','KRW'],['','KRW'],['999999999999999999','KRW']])assert.throws(()=>community.amountToMinor(value,currency))
})
test('private requests send account guard and encoded resource paths; public reads omit account',async()=>{
    assert.equal(typeof community.createCommunityClient,'function')
    const calls=[]
    const api=community.createCommunityClient({ownerId:'a',currentOwner:()=> 'a',fetcher:async(url,options)=>{calls.push({url,options});return Response.json({messages:[]})}})
    await api.shared('a/b');await api.messages('c/d','cursor?')
    assert.equal(calls[0].url,'/api/auth/community/shared/a%2Fb')
    assert.equal(calls[0].options.headers['X-Pocketbook-Account'],undefined)
    assert.equal(calls[1].url,'/api/auth/community/conversations/c%2Fd/messages?cursor=cursor%3F')
    assert.equal(calls[1].options.headers['X-Pocketbook-Account'],'a')
    assert.equal(calls[1].options.credentials,'same-origin')
    assert.equal(calls[1].options.referrerPolicy,'no-referrer')
    api.dispose()
})
test('account switch rejects stale results and disposal aborts in-flight requests',async()=>{
    assert.equal(typeof community.createCommunityClient,'function')
    let owner='a',resolve,signal
    const api=community.createCommunityClient({ownerId:owner,currentOwner:()=>owner,fetcher:async(url,options)=>{signal=options.signal;return new Promise(r=>resolve=r)}})
    const pending=api.conversations();owner='b';api.dispose()
    assert.equal(signal.aborted,true)
    resolve(Response.json({conversations:[{id:'private'}]}))
    await assert.rejects(pending,error=>error.name==='AbortError')
    await assert.rejects(api.conversations(),error=>error.name==='AbortError')
})
test('polling serializes refreshes and hides abort outstanding work before resuming',async()=>{
    assert.equal(typeof community.createCommunityPoller,'function')
    let hidden=false,listener,timer=null,resolve,calls=0,signal
    const poll=community.createCommunityPoller({load:s=>{calls++;signal=s;return new Promise(r=>resolve=r)},document:{get hidden(){return hidden},addEventListener:(n,fn)=>listener=fn,removeEventListener:()=>{}},setTimer:fn=>{timer=fn;return 1},clearTimer:()=>{timer=null}})
    poll.start();poll.refresh();assert.equal(calls,1)
    hidden=true;listener();assert.equal(signal.aborted,true)
    resolve();await new Promise(setImmediate);assert.equal(timer,null)
    hidden=false;listener();assert.equal(calls,2)
    resolve();await new Promise(setImmediate);assert.equal(typeof timer,'function')
    poll.stop();assert.equal(timer,null)
})
test('login return only permits community routes and rejects external or unrelated destinations',()=>{
    assert.equal(typeof community.communityReturnPath,'function')
    assert.equal(community.communityReturnPath('/shared/abc?card=card-1'),'/shared/abc?card=card-1')
    assert.equal(community.communityReturnPath('/conversations/abc'),'/conversations/abc')
    for(const path of ['//evil.test','/\\evil.test','https://evil.test','/mypage','/shared/abc?redirect=//evil.test'])assert.equal(community.communityReturnPath(path),'/')
})

test('resuming a hidden conversation does not wait for an aborted request to settle',async()=>{
    let hidden=false,listener,timer=null
    const flights=[]
    const poll=community.createCommunityPoller({document:{get hidden(){return hidden},addEventListener:(_,fn)=>listener=fn,removeEventListener(){}},load:signal=>new Promise(resolve=>flights.push({signal,resolve})),setTimer:fn=>{timer=fn;return 1},clearTimer:()=>timer=null})
    poll.start();hidden=true;listener();hidden=false;listener()
    assert.equal(flights.length,2)
    assert.equal(flights[0].signal.aborted,true)
    flights[0].resolve();await new Promise(setImmediate)
    assert.equal(timer,null,'retired work cannot schedule or release the active request')
    await poll.refresh();assert.equal(flights.length,2)
    flights[1].resolve();await new Promise(setImmediate)
    assert.equal(typeof timer,'function');poll.stop()
})

test('restarting polling retires old work without allowing it to overwrite the new flight',async()=>{
    const flights=[];let timer=null
    const poll=community.createCommunityPoller({document:{hidden:false,addEventListener(){},removeEventListener(){}},load:signal=>new Promise(resolve=>flights.push({signal,resolve})),setTimer:fn=>{timer=fn;return 1},clearTimer:()=>timer=null})
    poll.start();poll.stop();poll.start()
    assert.equal(flights.length,2)
    flights[0].resolve();await new Promise(setImmediate)
    await poll.refresh();assert.equal(flights.length,2)
    flights[1].resolve();await new Promise(setImmediate)
    assert.equal(typeof timer,'function');poll.stop()
})
export async function componentFile(name,dependencies={}) {
    dependencies={markRaw:require('vue').markRaw,...dependencies}
    const source=await readFile(new URL('../src/'+name,import.meta.url),'utf8').catch(()=> '')
    assert.ok(source,'community component exists: '+name)
    const {parse,compileScript,compileTemplate}=require('@vue/compiler-sfc')
    const {descriptor,errors}=parse(source)
    assert.deepEqual(errors,[])
    compileScript(descriptor,{id:name})
    const template=compileTemplate({source:descriptor.template.content,filename:name,id:name})
    assert.deepEqual(template.errors,[])
    const script=descriptor.script.content.replace(/^import .*$/gm,'').replace('export default','return')
    return {component:new Function(...Object.keys(dependencies),script)(...Object.values(dependencies)),template:descriptor.template.content}
}
test('public card enquiry sends the selected card and routes to returned conversation',async()=>{
    const {component}=await componentFile('views/SharedBinderView.vue',{accountState:{user:{id:'buyer'}},createCommunityClient:()=>{},communityReturnPath:community.communityReturnPath})
    const calls=[]
    const ctx={...component.data(),...component.methods,$route:{params:{token:'token'},query:{},fullPath:'/shared/token'},$router:{push:async path=>calls.push(path)},api:{inquire:async(token,cardId)=>{calls.push([token,cardId]);return {conversation:{id:'conversation'}}}},payload:{owner:{id:'owner'}},busy:false}
    await ctx.inquire({id:'card'})
    assert.deepEqual(calls,[['token','card'],'/conversations/conversation'])
})
test('trade controls distinguish seller reservation and each participant confirmation',async()=>{
    const {component}=await componentFile('views/ConversationsView.vue',{accountState:{user:{id:'buyer'}},TRADE_LABELS:community.TRADE_LABELS,CURRENCIES:community.CURRENCIES,amountFromMinor:community.amountFromMinor,formatAmount:community.formatAmount,amountToMinor:community.amountToMinor})
    const ctx={...component.data(),conversation:{state:'reserved',ownerId:'owner',buyerId:'buyer',ownerConfirmedAt:'now',buyerConfirmedAt:null}}
    ctx.isSeller=component.computed.isSeller.call(ctx)
    assert.equal(ctx.isSeller,false)
    assert.equal(component.computed.myConfirmed.call(ctx),false)
    ctx.conversation.buyerConfirmedAt='now'
    assert.equal(component.computed.myConfirmed.call(ctx),true)
})
test('share management compiles with native dialog and generates only after collection flush',async()=>{
    const {component}=await componentFile('components/pocketbook/BinderShare.vue',{accountState:{user:{id:'owner'}},createCommunityClient:()=>{}})
    const order=[]
    const ctx={...component.data(),...component.methods,shareReady:true,binder:{id:'b'},adapter:{flush:async()=>order.push('flush')},api:{createShare:async id=>{order.push(id);return {share:{id:'s'},token:'token'}}},origin:'https://example.test'}
    await ctx.generate()
    assert.deepEqual(order,['flush','b'])
    assert.match(ctx.link,/\/shared\/token$/)
})

test('a failed share status check cannot rotate links until status is retried successfully',async()=>{
    let offline=true,rotations=0
    const {component}=await componentFile('components/pocketbook/BinderShare.vue',{accountState:{user:{id:'owner'}},createCommunityClient:()=>({dispose(){},shares:async()=>{if(offline)throw Error('offline');return {shares:[]}},createShare:async()=>{rotations++;return {share:{id:'s'},token:'token'}}})})
    const ctx={...component.data(),...component.methods,binder:{id:'b'},$refs:{dialog:{showModal(){}}}}
    await ctx.open();await ctx.generate();assert.equal(rotations,0)
    offline=false;await ctx.open();await ctx.generate();assert.equal(rotations,1)
    assert.equal(ctx.shareReady,true)
    ctx.close();assert.equal(ctx.shareReady,false)
})

test('unknown sharing status is never presented as private after a network error',async()=>{
    const Vue=require('vue'),{compile}=require('@vue/compiler-dom'),{renderToString}=require('@vue/server-renderer')
    const {component,template}=await componentFile('components/pocketbook/BinderShare.vue',{accountState:{user:{id:'owner'}},createCommunityClient:()=>{}})
    component.render=new Function('Vue',compile(template,{mode:'function',prefixIdentifiers:true}).code)(Vue)
    const initial=component.data
    component.data=()=>({...initial(),loading:false,shareReady:false,error:'offline'})
    const html=await renderToString(Vue.createSSRApp(component,{binder:{id:'b',name:'binder'}}))
    assert.match(html,/상태 확인 필요/);assert.ok(!html.includes('>비공개<'))
})
test('anonymous revoked shares preserve 404 errors instead of treating absent account as cancellation',async()=>{
    const api=community.createCommunityClient({ownerId:undefined,currentOwner:()=>undefined,fetcher:async()=>Response.json({error:'revoked'},{status:404})})
    await assert.rejects(api.shared('revoked'),error=>error.status===404)
    api.dispose()
})
test('messages use server text field and preserve retry identity',async()=>{
    const requests=[]
    const api=community.createCommunityClient({ownerId:'a',fetcher:async(url,options)=>{requests.push(JSON.parse(options.body));return Response.json({message:{id:'m'}})}})
    await api.send('c','hello','same-id');await api.send('c','hello','same-id')
    assert.deepEqual(requests,[{text:'hello',clientMessageId:'same-id'},{text:'hello',clientMessageId:'same-id'}]);api.dispose()
})
async function conversationComponent(user={id:'buyer'}){
    return componentFile('views/ConversationsView.vue',{accountState:{user},TRADE_LABELS:community.TRADE_LABELS,CURRENCIES:community.CURRENCIES,amountFromMinor:community.amountFromMinor,formatAmount:community.formatAmount,amountToMinor:community.amountToMinor})
}
test('Vue reactive conversation refresh drains cursor pages and deduplicates a repeated message',async()=>{
    const {component}=await conversationComponent(),cursors=[]
    const ctx=require('vue').reactive({...component.data(),...component.methods,$route:{params:{id:'c'}}})
    ctx.api={conversations:async()=>({conversations:[]}),conversation:async()=>({conversation:{id:'c',revision:1}}),messages:async(id,cursor)=>{cursors.push(cursor);return cursor?{messages:[{id:'m49'},{id:'m50'}],nextCursor:51}:{messages:Array.from({length:50},(_,id)=>({id:'m'+id})),nextCursor:50}}}
    await ctx.refresh(new AbortController().signal)
    assert.deepEqual(cursors,[null,50]);assert.equal(ctx.messages.length,51);assert.equal(ctx.cursor,51)
})
test('buyer message markup escapes text and completed trades offer no state-changing controls',async()=>{
    const Vue=require('vue'),{compile}=require('@vue/compiler-dom'),{renderToString}=require('@vue/server-renderer')
    const {component,template}=await conversationComponent()
    component.render=new Function('Vue',compile(template,{mode:'function',prefixIdentifiers:true}).code)(Vue)
    const initial=component.data
    component.data=()=>({...initial(),loading:false,conversation:{id:'c',ownerId:'owner',buyerId:'buyer',card:{name:'카드'},revision:1,state:'completed',currency:'KRW',amountMinor:1000,ownerConfirmedAt:'now',buyerConfirmedAt:'now'},messages:[{id:'m',senderId:'owner',text:'<img src=x onerror=alert(1)>',createdAt:'2026-12-03T01:00:00Z'}]})
    const app=Vue.createSSRApp(component);app.config.globalProperties.$route={params:{id:'c'}};app.component('router-link',{template:'<a><slot /></a>'})
    const html=await renderToString(app)
    assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'))
    assert.ok(!html.includes('<img src=x'))
    assert.ok(!html.includes('이 카드 예약'));assert.ok(!html.includes('예약 취소'));assert.ok(!html.includes('>거래 완료 확인<'))
})
test('a trade conflict reloads current revision even when a polling refresh is already running',async()=>{
    const {component}=await conversationComponent(),calls=[]
    const latest={id:'c',ownerId:'owner',buyerId:'buyer',state:'reserved',revision:3,currency:'KRW',amountMinor:2000}
    const ctx={...component.data(),...component.methods,conversation:{...latest,revision:2,amountMinor:1000},poller:{refresh:async()=>{}}}
    ctx.api={trade:async(id,action,body)=>{calls.push(body);throw Object.assign(Error('changed'),{status:409})},conversation:async id=>{calls.push(id);return {conversation:latest}}}
    await ctx.changeTrade('confirm')
    assert.equal(ctx.conversation.revision,3);assert.equal(ctx.amount,'2000')
    assert.deepEqual(calls,[{revision:2},'c']);assert.match(ctx.error,/최신 조건/)
})
test('retrying a failed send preserves id and immediately shows the server-confirmed text',async()=>{
    const {component}=await conversationComponent(),calls=[]
    const ctx={...component.data(),...component.methods,conversation:{id:'c'},draft:'hello',poller:{refresh:async()=>{}}}
    ctx.api={send:async(id,text,clientMessageId)=>{calls.push({id,text,clientMessageId});if(calls.length===1)throw Error('offline');return {message:{id:'m',sequence:1,text}}}}
    await ctx.send();assert.equal(ctx.draft,'hello');await ctx.send()
    assert.equal(calls[0].clientMessageId,calls[1].clientMessageId)
    assert.equal(ctx.messages[0]?.text,'hello');assert.equal(ctx.draft,'');assert.equal(ctx.sending,false)
})

test('message shortcut requires Ctrl or Meta Enter and never submits Korean composition',async()=>{
    const {component}=await conversationComponent();let sent=0,prevented=0
    const ctx={...component.methods,send:()=>sent++}
    for(const event of [{key:'Enter'},{key:'Enter',ctrlKey:true,isComposing:true},{key:'a',ctrlKey:true}])ctx.composeKeydown({...event,preventDefault:()=>prevented++})
    assert.equal(sent,0)
    ctx.composeKeydown({key:'Enter',ctrlKey:true,preventDefault:()=>prevented++})
    ctx.composeKeydown({key:'Enter',metaKey:true,preventDefault:()=>prevented++})
    assert.equal(sent,2);assert.equal(prevented,2)
})
test('successful conversation refresh clears an earlier network error after all reads succeed',async()=>{
    const {component}=await conversationComponent()
    let offline=true
    const ctx={...component.data(),...component.methods,$route:{params:{id:'c'}}}
    ctx.api={conversations:async()=>({conversations:[]}),conversation:async()=>({conversation:{id:'c',revision:1}}),messages:async()=>{if(offline)throw Error('network unavailable');return {messages:[],nextCursor:0}}}
    await ctx.refresh(new AbortController().signal).catch(error=>{ctx.error=error.message})
    assert.equal(ctx.error,'network unavailable')
    offline=false
    await ctx.refresh(new AbortController().signal)
    assert.equal(ctx.error,'')
})
test('Vue reactive share dialog finishes loading and adopts the server share',async()=>{
    const {reactive}=require('vue'),opened=[]
    const {component}=await componentFile('components/pocketbook/BinderShare.vue',{accountState:{user:{id:'owner'}},createCommunityClient:()=>({dispose(){},shares:async()=>({shares:[{id:'share',binderId:'binder'}]})})})
    const ctx=reactive({...component.data(),...component.methods,binder:{id:'binder'},$refs:{dialog:{showModal:()=>opened.push(true)}}})
    await ctx.open()
    assert.equal(ctx.loading,false)
    assert.equal(ctx.share?.id,'share')
    assert.deepEqual(opened,[true])
})
test('Vue reactive public binder finishes loading and displays error after a failed reload',async()=>{
    const {reactive}=require('vue');let revoked=false
    const {component}=await componentFile('views/SharedBinderView.vue',{accountState:{user:null},communityReturnPath:community.communityReturnPath,createCommunityClient:()=>({dispose(){},shared:async()=>{if(revoked)throw Object.assign(Error('revoked'),{status:404});return {owner:{id:'owner'},binder:{name:'공유 바인더'},cards:[]}}})})
    const ctx=reactive({...component.data(),...component.methods,$route:{params:{token:'token'},query:{}}})
    await ctx.load()
    assert.equal(ctx.loading,false)
    assert.equal(ctx.payload?.binder.name,'공유 바인더')
    revoked=true;await ctx.load()
    assert.equal(ctx.loading,false)
    assert.equal(ctx.payload,null)
    assert.match(ctx.error,/공유가 중지/)
})
test('numeric legacy binder IDs recognize an existing share returned with a string binderId',async()=>{
    const {component}=await componentFile('components/pocketbook/BinderShare.vue',{accountState:{user:{id:'owner'}},createCommunityClient:()=>({dispose(){},shares:async()=>({shares:[{id:'share',binderId:'42'}]})})})
    const ctx=require('vue').reactive({...component.data(),...component.methods,binder:{id:42},$refs:{dialog:{showModal(){}}}})
    await ctx.open()
    assert.equal(ctx.share?.id,'share')
    assert.equal(ctx.loading,false)
})
test('login return resumes enquiry for a numeric card ID without matching empty pockets',async()=>{
    const calls=[],cards=[{id:42,name:'legacy'},{id:0,name:'zero'}]
    const {component}=await componentFile('views/SharedBinderView.vue',{accountState:{user:{id:'buyer'}},communityReturnPath:community.communityReturnPath,createCommunityClient:()=>({dispose(){},shared:async()=>({owner:{id:'owner'},binder:{name:'legacy',pages:[[42,null,0]]},cards}),inquire:async(token,cardId)=>{calls.push([token,cardId]);return {conversation:{id:'conversation'}}}})})
    const ctx=require('vue').reactive({...component.data(),...component.methods,$route:{params:{token:'token'},path:'/shared/token',query:{card:'42'}},$router:{replace:async()=>{},push:async route=>calls.push(route)}})
    await ctx.load()
    assert.deepEqual(calls,[['token',42],'/conversations/conversation'])
    assert.equal(ctx.cardById('0')?.id,0)
    assert.equal(ctx.cardById(42)?.id,42)
    for(const empty of [null,undefined,''])assert.equal(ctx.cardById(empty),undefined)
})
