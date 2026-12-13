const {test}=require('node:test')
const assert=require('node:assert/strict')
const express=require('express')
const {once}=require('node:events')
const sharp=require('sharp')
const {validateCollection}=require('../lib/personal-collections')
const {createCollectionRouter}=require('../routes/personal-collections')
const {checkPhotos}=require('../lib/grading-photo-check')
const {preparePhotos,prepareReceipt}=require('../lib/grading-rules')
function collection(bytes){
 const value={version:2,cards:[{id:'one',name:'large photo',image:'data:image/png;base64,'}],binders:[{id:'binder',name:'binder',cols:3,rows:3,spread:0,theme:{},pages:[Array(9).fill(null),Array(9).fill(null)]}],activeBinderId:'binder',wishlist:[],trackedSets:[]}
 value.cards[0].image+='A'.repeat(bytes-Buffer.byteLength(JSON.stringify(value)))
 return value
}
test('100MiB collections pass and one byte over fails',()=>{
 const value=collection(100*1024*1024)
 assert.equal(Buffer.byteLength(validateCollection(value)),100*1024*1024)
 value.cards[0].image+='A'
 assert.throws(()=>validateCollection(value),{status:413})
})
test('collection HTTP parser accepts a 100MiB collection plus revision envelope',async t=>{
 let received
 const app=express();app.use(createCollectionRouter({accounts:{session:async()=>({id:'owner'})},collections:{write:async(owner,token,revision,value)=>{received=Buffer.byteLength(JSON.stringify(value));return {ownerId:owner,revision:revision+1}}},origins:['https://app.example'],tokenForRequest:()=> 'token'}))
 app.use((e,req,res,next)=>res.status(e.status||500).json({error:'failed'}))
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close()})
 const response=await fetch('http://127.0.0.1:'+server.address().port,{method:'PUT',headers:{Origin:'https://app.example','Content-Type':'application/json','X-Pocketbook-Request':'1','X-Pocketbook-Account':'owner'},body:JSON.stringify({revision:0,collection:collection(100*1024*1024)})})
 assert.equal(response.status,200);assert.equal(received,100*1024*1024)
})
test('15MiB originals decode and sanitize, but receipts retain their 2MiB limit',async()=>{
 const photos=[]
 for(const [i,view] of ['front','back','front_angled','back_angled'].entries()){
  const png=await sharp({create:{width:600,height:800,channels:3,background:['red','green','blue','white'][i]}}).png().toBuffer()
  const bytes=Buffer.concat([png,Buffer.alloc(15*1024*1024-png.length)])
  photos.push({view,dataUrl:'data:image/png;base64,'+bytes.toString('base64')})
 }
 assert.equal((await checkPhotos({photos})).checks.length,4)
 assert.equal((await preparePhotos(photos)).length,4)
 await assert.rejects(prepareReceipt(photos[0].dataUrl),{status:400})
 await assert.rejects(checkPhotos({photos:[{view:'front',dataUrl:'data:image/png;base64,'+Buffer.alloc(15*1024*1024+1).toString('base64')}]}),{status:413})
})

test('collection parser serializes large reads and writes and recovers after parser errors',async t=>{
 let entered,release
 const started=new Promise(resolve=>entered=resolve)
 const app=express();app.use(createCollectionRouter({accounts:{session:async()=>({id:'owner'})},collections:{read:async()=>({ownerId:'owner'}),write:async()=>{entered();await new Promise(resolve=>release=resolve);return {ownerId:'owner'}}},origins:['https://app.example'],tokenForRequest:()=> 'token'}))
 app.use((e,req,res,next)=>res.status(e.status||500).json({error:'failed'}))
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close()})
 const url='http://127.0.0.1:'+server.address().port,headers={Origin:'https://app.example','Content-Type':'application/json','X-Pocketbook-Request':'1','X-Pocketbook-Account':'owner'}
 const first=fetch(url,{method:'PUT',headers,body:'{}'});await started
 assert.equal((await fetch(url,{headers})).status,503)
 assert.equal((await fetch(url,{method:'PUT',headers,body:'{'})).status,503)
 release();assert.equal((await first).status,200)
 assert.equal((await fetch(url,{method:'PUT',headers,body:'{'})).status,400)
 assert.equal((await fetch(url,{headers})).status,200)
})

test('collection slot remains occupied until the response transport finishes',async t=>{
 const app=express();let finishResponse,entered
 const started=new Promise(resolve=>entered=resolve)
 app.use((req,res,next)=>{
  if(!finishResponse){const end=res.end.bind(res);res.end=(...args)=>{finishResponse=()=>end(...args);entered();return res}}
  next()
 })
 app.use(createCollectionRouter({accounts:{session:async()=>({id:'owner'})},collections:{read:async()=>({ownerId:'owner'})},origins:[],tokenForRequest:()=> 'token'}))
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close()})
 const url='http://127.0.0.1:'+server.address().port,headers={'X-Pocketbook-Account':'owner'}
 const first=fetch(url,{headers});await started
 assert.equal((await fetch(url,{headers})).status,503)
 finishResponse();assert.equal((await first).status,200)
 assert.equal((await fetch(url,{headers})).status,200)
})

test('gzip collections enforce the decoded limit and recover from corrupt compression',async t=>{
 const {gzipSync}=require('node:zlib'),app=express()
 app.use(createCollectionRouter({accounts:{session:async()=>({id:'owner'})},collections:{write:async(owner,token,revision,value)=>({ownerId:owner,bytes:Buffer.byteLength(validateCollection(value))})},origins:['https://app.example'],tokenForRequest:()=> 'token'}))
 app.use((e,req,res,next)=>res.status(e.status||500).json({error:'failed'}))
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close()})
 const url='http://127.0.0.1:'+server.address().port,headers={Origin:'https://app.example','Content-Type':'application/json','Content-Encoding':'gzip','X-Pocketbook-Request':'1','X-Pocketbook-Account':'owner'}
 const send=body=>fetch(url,{method:'PUT',headers,body})
 const response=await send(gzipSync(JSON.stringify({revision:0,collection:collection(100*1024*1024)})))
 assert.equal(response.status,200);assert.equal((await response.json()).bytes,100*1024*1024)
 assert.equal((await send(gzipSync(JSON.stringify({revision:0,collection:collection(100*1024*1024+1)})))).status,413)
 assert.equal((await send(Buffer.from('broken gzip'))).status,400)
 assert.equal((await send(gzipSync(JSON.stringify({revision:0,collection:collection(1024)})))).status,200)
})
