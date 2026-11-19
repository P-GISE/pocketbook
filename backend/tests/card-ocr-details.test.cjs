const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
function fixture(reads){
 const calls=[],terminations=[],workers=[],chain={},module={exports:{}}
 for(const method of ['rotate','flatten','resize','grayscale','normalize','sharpen','png','extract','threshold','raw'])chain[method]=()=>chain
 chain.toBuffer=async options=>options?.resolveWithObject?{data:Buffer.alloc(25,255),info:{width:5,height:5,channels:1}}:Buffer.from('normalized')
 const requireMock=name=>name==='sharp'?()=>chain:name==='tesseract.js'?{PSM:{SPARSE_TEXT:11},createWorker:async()=>{
  const id=workers.push(true)
  return {setParameters:async()=>{},recognize:async(buffer,options)=>{calls.push(options?.rectangle);const next=reads.shift();return typeof next==='function'?next():{data:next}},terminate:async()=>{terminations.push(id)}}
 }}:require(name==='./request-abort'?'../lib/request-abort':name==='./card-text-evidence'?'../lib/card-text-evidence':name)
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../lib/card-ocr.js'),'utf8'),{require:requireMock,module,exports:module.exports,Buffer,process:{env:{}},__dirname:path.join(__dirname,'../lib')})
 return {...module.exports,calls,terminations,workers}
}
const row=(text,confidence)=>({text,confidence})
test('quick reference details uses exactly three regions without low-confidence retries',async()=>{
 const ocr=fixture([row('HP280',20),row('s9 015/100',91),row('Explosive Fire\nStar Blaze',82)])
 try{
  const result=await ocr.readCardText(Buffer.from('image'),{quick:true,details:true})
  assert.equal(result.titleConfidence,20);assert.equal(result.confidence,20);assert.equal(result.footerConfidence,91);assert.equal(result.bodyConfidence,82)
  assert.match(result.body,/Star Blaze/);assert.equal(ocr.calls.length,3)
  assert.ok(ocr.calls[2].top>255&&ocr.calls[2].top+ocr.calls[2].height<=1080)
 }finally{await ocr.closeOcr()}
})
test('default mode keeps two regions and body-only details shares its worker queue',async()=>{
 const ocr=fixture([row('Charizard HP280',90),row('015/100',88),row('x'.repeat(5000),81)])
 try{
  const [base,details]=await Promise.all([ocr.readCardText(Buffer.from('one')),ocr.readCardDetails(Buffer.from('two'))])
  assert.equal(base.body,undefined);assert.equal(base.footerConfidence,88);assert.equal(details.body.length,2000)
  assert.equal(details.bodyConfidence,81);assert.equal(ocr.calls.length,3);assert.equal(ocr.workers.length,1)
 }finally{await ocr.closeOcr()}
})
test('aborted body OCR resets the single worker and the next request succeeds',async()=>{
 const controller=new AbortController(),ocr=fixture([()=>{controller.abort();return new Promise(()=>{})},row('Recovered',85)])
 try{
  await assert.rejects(ocr.readCardDetails(Buffer.from('one'),{signal:controller.signal}),{name:'AbortError'})
  assert.equal((await ocr.readCardDetails(Buffer.from('two'))).body,'Recovered')
  assert.deepEqual(ocr.terminations,[1]);assert.equal(ocr.workers.length,2)
 }finally{await ocr.closeOcr()}
})
