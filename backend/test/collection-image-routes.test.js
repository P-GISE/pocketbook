const {test}=require('node:test'),assert=require('node:assert/strict'),express=require('express'),{once}=require('node:events')
const {createCollectionRouter}=require('../routes/personal-collections')
test('private image uploads and reads authenticate before parsing and bind the account',async t=>{
 let uploads=0,reads=0
 const images={put:async(owner,token,bytes,mime)=>{uploads++;assert.equal(owner,'one');assert.equal(token,'one');assert.ok(Buffer.isBuffer(bytes));assert.equal(mime,'image/png');return {ownerId:owner,image:'/api/auth/collection/images/'+'a'.repeat(64),bytes:bytes.length}},send:async(owner,hash,res)=>{reads++;if(owner!=='one')throw Object.assign(Error('missing'),{status:404});res.type('png').send(Buffer.from('private'))}}
 const app=express();app.use(createCollectionRouter({accounts:{session:async token=>['one','two'].includes(token)?{id:token}:null},collections:{read:async()=>({}),write:async()=>({})},images,origins:['https://app.example'],tokenForRequest:req=>req.headers.cookie}));app.use((e,req,res,next)=>res.status(e.status||500).json({error:'failed'}))
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close()})
 const url='http://127.0.0.1:'+server.address().port
 const headers={cookie:'one',Origin:'https://app.example','X-Pocketbook-Account':'one','X-Pocketbook-Request':'1','Content-Type':'image/png'}
 for(const [changed,status] of [[{cookie:''},401],[{Origin:'https://evil.example'},403],[{'X-Pocketbook-Account':'two'},409]])assert.equal((await fetch(url+'/images',{method:'POST',headers:{...headers,...changed},body:'not parsed'})).status,status)
 assert.equal(uploads,0)
 const uploaded=await fetch(url+'/images',{method:'POST',headers,body:Buffer.from('bytes')});assert.equal(uploaded.status,201);assert.equal((await uploaded.json()).ownerId,'one');assert.equal(uploads,1)
 const photo=url+'/images/'+'a'.repeat(64)
 assert.equal((await fetch(photo)).status,401)
 const own=await fetch(photo,{headers:{cookie:'one'}});assert.equal(own.status,200);assert.equal(await own.text(),'private')
 assert.equal((await fetch(photo,{headers:{cookie:'two'}})).status,404)
 assert.equal((await fetch(photo,{headers:{cookie:'one','X-Pocketbook-Account':'two'}})).status,409)
 assert.equal(reads,2)
 assert.equal((await fetch(url,{method:'PUT',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({padding:'A'.repeat(13*1024*1024)})})).status,413)
})
