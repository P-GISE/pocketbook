const {test}=require('node:test')
const assert=require('node:assert/strict')
let community={}
try {community=require('../lib/community-store')} catch(error) {if(error.code!=='MODULE_NOT_FOUND')throw error}
test('public projection excludes private data and cards outside the shared binder',async()=>{
 assert.equal(typeof community.publicBinder,'function')
 const result=await community.publicBinder({id:'s',binder_id:'b'},{id:'o',nickname:'Owner',email:'secret'}, {cards:[{id:'c',name:'Card',memo:'secret',purchasePrice:99,image:null},{id:'hidden',name:'Private'}],binders:[{id:'b',name:'Binder',cols:3,rows:3,pages:[['c',null]],theme:{cover:'#fff',memo:'secret'}}]},[])
 assert.deepEqual(result.owner,{id:'o',nickname:'Owner'})
 assert.equal(result.cards.length,1)
 assert.equal(JSON.stringify(result).includes('secret'),false)
 assert.equal(JSON.stringify(result).includes('Private'),false)
})
test('trade state requires seller reservation, matching revision and two independent confirmations',()=>{
 assert.equal(typeof community.transition,'function')
 const c={ownerId:'o',buyerId:'b',state:'inquiry',revision:0,amountMinor:null,currency:null,ownerConfirmedAt:null,buyerConfirmedAt:null}
 assert.throws(()=>community.transition(c,'b','reserve',{revision:0,amountMinor:100,currency:'KRW'},1),{status:403})
 const reserved=community.transition(c,'o','reserve',{revision:0,amountMinor:100,currency:'KRW'},1)
 const first=community.transition(reserved,'o','confirm',{revision:1},2)
 assert.equal(first.state,'reserved')
 assert.throws(()=>community.transition(first,'b','confirm',{revision:1},3),{status:409})
 const repriced=community.transition(first,'o','reserve',{revision:2,amountMinor:200,currency:'KRW'},3)
 assert.equal(repriced.ownerConfirmedAt,null)
 const both=community.transition(community.transition(repriced,'o','confirm',{revision:3},4),'b','confirm',{revision:4},5)
 assert.equal(both.state,'completed')
 assert.throws(()=>community.transition(both,'o','cancel',{revision:5},6),{status:409})
 assert.throws(()=>community.transition(c,'outsider','cancel',{revision:0},1),{status:404})
})
test('public uploaded images are re-encoded without EXIF metadata',async()=>{
 assert.equal(typeof community.publicImage,'function')
 const sharp=require('sharp')
 const original=await sharp({create:{width:4,height:4,channels:3,background:'red'}}).jpeg().withMetadata({exif:{IFD0:{Copyright:'private-location'}}}).toBuffer()
 const image=await community.publicImage('data:image/jpeg;base64,'+original.toString('base64'))
 const metadata=await sharp(Buffer.from(image.split(',')[1],'base64')).metadata()
 assert.equal(metadata.exif,undefined)
 assert.equal(await community.publicImage('https://private.example/raw.jpg'),null)
})
test('community public endpoint mounts before login checks and authentication limiter',async t=>{
 const app=require('express')(),{once}=require('node:events')
 app.use('/api/auth',require('../routes/accounts').createAccountRouter({store:{session:async()=>null},community:{shared:async()=>({share:{id:'s'}})},origins:[],limit:0}))
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)}))
 const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/auth/community/shared/'+'a'.repeat(64))
 assert.equal(response.status,200)
 assert.equal((await response.json()).share.id,'s')
})
test('public SPA entry suppresses share tokens in logs and sets document referrer policy',()=>{
 const {spawnSync}=require('node:child_process')
 const result=spawnSync(process.execPath,['-e',`
 const assert=require('node:assert/strict'),app=require('./app');
 const server=app.listen(0,'127.0.0.1',async()=>{
 try {const response=await fetch('http://127.0.0.1:'+server.address().port+'/shared/'+'a'.repeat(64));assert.equal(response.status,200);assert.equal(response.headers.get('referrer-policy'),'no-referrer');assert.equal((await fetch('http://127.0.0.1:'+server.address().port+'/login?redirect=%2Fshared%2F'+'a'.repeat(64))).status,200)}
 catch(error){console.error(error);process.exitCode=1}
 finally {server.closeAllConnections();server.close()}
 });
 `],{cwd:require('node:path').join(__dirname,'..'),env:{...process.env,NODE_ENV:'production'},encoding:'utf8',timeout:10000})
 assert.equal(result.status,0,result.stdout+result.stderr)
 assert.equal(result.stdout.includes('a'.repeat(64)),false)
})
