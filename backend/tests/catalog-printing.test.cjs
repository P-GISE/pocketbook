const {test}=require('node:test'),assert=require('node:assert/strict'),express=require('express'),sharp=require('sharp')

for(const mode of ['no-family','uncertain','error','verified','already-verified','explicit-conflict','verified-explicit-conflict','stamp','aborted'])test('match printing postvalidation: '+mode,async t=>{
 const photo=require('../lib/photo-catalog'),keypoints=require('../lib/card-keypoints'),catalog=require('../lib/catalog-photo-index'),compact=require('../lib/compact-photo-index'),stamps=require('../lib/printing-stamps')
 const original={id:'tcgdex:en:base1-58',name:'Pikachu',language:'en'},replacement={...original,id:'tcgdex:en:base2-87'},pose={matrix:[1,0,0,0,1,0,0,0,1]}
 const preverified=mode==='already-verified'||mode==='verified-explicit-conflict',explicit=mode.includes('explicit-conflict')
 const result=()=>({indexCards:[original],candidates:[],ocr:{title:'Pikachu'},method:'compact+edges',warnings:['existing warning'],printingFamilyVerified:preverified})
 t.mock.method(photo,'matchRemotePhoto',async()=>result())
 t.mock.method(catalog,'compareCatalogIndex',async()=>result())
 const controller=new AbortController()
 if(mode==='aborted')t.mock.method(require('../lib/upstream'),'forResponse',async(res,load)=>load(controller.signal))
 const verify=t.mock.method(keypoints,'verifyIndexedPrinting',async(image,id,{signal})=>{
  assert.ok(Buffer.isBuffer(image));assert.equal(id,original.id);assert.ok(signal instanceof AbortSignal)
  if(mode==='aborted'){controller.abort(Object.assign(Error('printing verification aborted'),{status:499}));return null}
  if(mode==='error')throw Error('reference unavailable')
  if(mode==='uncertain')return null
  if(mode==='no-family')return undefined
  return {indexCards:[replacement],method:'printing+edges',evidenceLimited:true,printingPose:pose,printingFamilyVerified:true}
 })
 const previousIndex=process.env.POCKETBOOK_COMPACT_INDEX
 process.env.POCKETBOOK_COMPACT_INDEX='route-test-index'
 t.after(()=>{if(previousIndex===undefined)delete process.env.POCKETBOOK_COMPACT_INDEX;else process.env.POCKETBOOK_COMPACT_INDEX=previousIndex})
 t.mock.method(compact,'getCompactImage',()=>({bytes:Buffer.from('reference')}))
 const stamp=t.mock.method(stamps,'hasUnexplainedPrintingMark',async(image,reference,{pose:received})=>{
  if(['verified','stamp'].includes(mode))assert.deepEqual(received,pose)
  return mode==='stamp'
 })
 delete require.cache[require.resolve('../routes/catalog')]
 const app=express();app.use(express.json());app.use('/catalog',require('../routes/catalog'))
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.on('listening',resolve))
 t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));delete require.cache[require.resolve('../routes/catalog')]})
 const image=await sharp({create:{width:16,height:24,channels:3,background:'white'}}).png().toBuffer()
 const response=await fetch(`http://127.0.0.1:${server.address().port}/catalog/match`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:'data:image/png;base64,'+image.toString('base64'),...(explicit?{referenceId:mode==='verified-explicit-conflict'?replacement.id:original.id}:{})})})
 const body=await response.json()
 assert.equal(verify.mock.callCount(),preverified?0:1)
 if(mode==='aborted'){assert.equal(response.status,499);assert.equal(body.error,'printing verification aborted');assert.equal(stamp.mock.callCount(),0);return}
 assert.equal(response.status,200);assert.ok(body.warnings.includes('existing warning'));assert.equal(body.recognition.ocr.title,'Pikachu')
 if(['uncertain','error','explicit-conflict','verified-explicit-conflict','stamp'].includes(mode)){
  assert.deepEqual(body.cards,[]);assert.equal(body.recognition.method,mode==='stamp'?'unverified-variant':'unverified-printing');assert.equal(body.recognition.evidenceLimited,true)
  assert.match(body.warnings.join(' '),mode==='stamp'?/인쇄 표식/:/다른 판본/)
  assert.equal(stamp.mock.callCount(),mode==='stamp'?1:0)
 }else{
  assert.equal(body.cards[0].id,mode==='verified'?replacement.id:original.id)
  assert.equal(body.recognition.method,mode==='verified'?'printing+edges':'compact+edges')
  assert.equal(stamp.mock.callCount(),1)
 }
 assert.equal(body.recognition.printingPose,undefined)
})
