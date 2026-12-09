const {test}=require('node:test')
const assert=require('node:assert/strict')
const express=require('express')
const http=require('node:http')
const {once}=require('node:events')
const {gzipSync}=require('node:zlib')
const {createCollectionRouter}=require('../routes/personal-collections')
const headers={'Content-Type':'application/json',Origin:'http://localhost:8080','X-Pocketbook-Request':'1','X-Pocketbook-Account':'owner'}
async function fixture(t,options={}){
 const app=express(),writes=[]
 const dependencies={accounts:{session:async()=>({id:'owner'})},collections:{read:async()=>({ownerId:'owner',revision:1}),write:async(owner,token,revision,collection)=>{writes.push(collection);return {ownerId:owner,revision:1}}},origins:['http://localhost:8080'],tokenForRequest:()=> 'token',...options}
 app.use('/one',createCollectionRouter(dependencies));app.use('/two',createCollectionRouter(dependencies))
 app.use((error,req,res,next)=>res.status(error.status||500).json({error:'rejected'}))
 const server=app.listen(0,'127.0.0.1');await once(server,'listening')
 t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)}))
 function send(body,extra={},path='/one',method='PUT',chunked=false){
  const bytes=Buffer.isBuffer(body)?body:Buffer.from(body||'')
  return new Promise((resolve,reject)=>{
   const req=http.request({hostname:'127.0.0.1',port:server.address().port,path,method,headers:{...headers,...extra,...(!chunked&&method!=='GET'?{'Content-Length':bytes.length}:{})}},res=>{res.resume();res.on('end',()=>resolve(res.statusCode))})
   req.on('error',reject)
   if(chunked){req.write(bytes.subarray(0,5));req.end(bytes.subarray(5))}else req.end(method==='GET'?undefined:bytes)
  })
 }
 return {send,writes,server}
}
test('bounded decoded bodies reject content-length, chunked and small gzip expansion before storage',async t=>{
 const {send,writes}=await fixture(t,{bodyLimitBytes:128})
 const raw=JSON.stringify({collection:{photo:'x'.repeat(512)}})
 assert.equal(await send(raw),413)
 assert.equal(await send(raw,{},'/one','PUT',true),413)
 assert.equal(await send(gzipSync(raw),{'Content-Encoding':'gzip'}),413)
 assert.equal(writes.length,0)
 assert.equal(await send('{"collection":{"photo":"ok"}}'),200)
})
test('preparse structural budget ignores quoted and escaped delimiters but bounds object and primitive arrays',async t=>{
 const {send,writes}=await fixture(t,{structureLimit:12})
 assert.equal(await send(JSON.stringify({collection:{memo:'[{},:] \\" [ ] '.repeat(100)}})),200)
 assert.equal(await send(JSON.stringify({collection:{items:Array.from({length:20},()=>[])}})),413)
 assert.equal(await send(JSON.stringify({collection:{items:Array(20).fill(0)}})),413)
 assert.equal(writes.length,1)
})
test('one process slot covers different router instances and is released after a completed read',async t=>{
 let release,started
 const entered=new Promise(resolve=>{started=resolve})
 const {send}=await fixture(t,{collections:{read:()=>new Promise(resolve=>{release=()=>resolve({revision:1});started()}),write:async()=>({revision:1})}})
 const pending=send('',{},'/one','GET');await entered
 assert.equal(await send('{"collection":{}}',{},'/two'),429)
 release();assert.equal(await pending,200)
 assert.equal(await send('{"collection":{}}',{},'/two'),200)
})
test('parse failures and aborted uploads release the process slot',async t=>{
 const {send,server}=await fixture(t)
 assert.equal(await send('{'),400)
 assert.equal(await send('{"collection":{}}'),200)
 await new Promise(resolve=>{
  const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/one',method:'PUT',headers:{...headers,'Content-Length':1000}})
  req.on('error',()=>{});req.write('{')
  setTimeout(()=>{req.destroy();setTimeout(resolve,30)},30)
 })
 assert.equal(await send('{"collection":{}}'),200)
})
test('origin, authentication and owner checks stay ahead of body parsing and admission',async t=>{
 const raw=JSON.stringify({collection:{photo:'x'.repeat(1024)}})
 let f=await fixture(t,{bodyLimitBytes:128})
 assert.equal(await f.send(raw,{Origin:'https://wrong.example'}),403)
 assert.equal(await f.send(raw,{'X-Pocketbook-Account':'wrong'}),409)
 f=await fixture(t,{bodyLimitBytes:128,accounts:{session:async()=>null}})
 assert.equal(await f.send(raw),401)
})

test('disconnecting during storage keeps the shared slot until the operation settles',async t=>{
 let release,entered
 const started=new Promise(resolve=>{entered=resolve})
 const {send,server}=await fixture(t,{collections:{read:async()=>({revision:1}),write:()=>new Promise(resolve=>{release=resolve;entered()})}})
 const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/one',method:'PUT',headers})
 req.on('error',()=>{});req.end('{"collection":{}}')
 await started;req.destroy();await new Promise(resolve=>setTimeout(resolve,20))
 assert.equal(await send('',{},'/two','GET'),429)
 release({revision:1});await new Promise(resolve=>setTimeout(resolve,20))
 assert.equal(await send('',{},'/two','GET'),200)
})

test('a response closed while authentication is pending never acquires a leaked slot',async t=>{
 let release,entered,first=true
 const started=new Promise(resolve=>{entered=resolve})
 const {send,server}=await fixture(t,{accounts:{session:()=>{if(!first)return Promise.resolve({id:'owner'});first=false;entered();return new Promise(resolve=>{release=resolve})}}})
 const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/one',method:'GET',headers})
 req.on('error',()=>{});req.end();await started;req.destroy()
 await new Promise(resolve=>setTimeout(resolve,20));release({id:'owner'})
 await new Promise(resolve=>setTimeout(resolve,20))
 assert.equal(await send('',{},'/two','GET'),200)
})
