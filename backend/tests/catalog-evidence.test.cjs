const {test}=require('node:test'),assert=require('node:assert/strict'),express=require('express'),sharp=require('sharp')
test('match response preserves bounded transform, limitation and per-card evidence fields',async t=>{
 const photo=require('../lib/photo-catalog'),cache=require('../lib/reference-cache')
 const transform={rotation:90,mirrored:true,enhanced:true},evidence={hpMatch:true,bodyMatch:false,numberConflict:false,setConflict:true,nameConflict:false,iconScore:.8,needsReview:true}
 t.mock.method(photo,'matchRemotePhoto',async()=>({candidates:[{id:6,evidence,evidenceStatus:'complete'}],ocr:{title:'Pineco'},method:'image-candidates',transform,evidenceLimited:true}))
 t.mock.method(cache,'resolveCachedKey',async()=> 'tcgdex:en:sv05-002')
 t.mock.method(cache,'ensureReference',async()=>({id:6,card:{id:'tcgdex:en:sv05-002',name:'Pineco'}}))
 delete require.cache[require.resolve('../routes/catalog')]
 const app=express();app.use(express.json({limit:'3mb'}));app.use('/catalog',require('../routes/catalog'));const server=app.listen(0,'127.0.0.1')
 await new Promise(resolve=>server.on('listening',resolve))
 try{
  const image=await sharp({create:{width:16,height:24,channels:3,background:'white'}}).png().toBuffer()
  const upload=bytes=>fetch(`http://127.0.0.1:${server.address().port}/catalog/match`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:'data:image/png;base64,'+bytes.toString('base64')})})
  const limit=2*1024*1024
  const padded=Buffer.concat([image,Buffer.alloc(limit+1-image.length)])
  assert.equal((await upload(padded)).status,400)
  const response=await upload(padded.subarray(0,limit))
  assert.equal(response.status,200);const body=await response.json();assert.deepEqual(body.cards[0].evidence,evidence);assert.equal(body.cards[0].evidenceStatus,'complete');assert.deepEqual(body.recognition.transform,transform);assert.equal(body.recognition.evidenceLimited,true)
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));delete require.cache[require.resolve('../routes/catalog')]}
})
