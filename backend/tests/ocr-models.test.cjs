const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
test('OCR model preparation rejects failed, corrupt and oversized responses before writing',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../scripts/prepare-ocr-data.cjs'),'utf8').replace(/main\(\)\.catch[\s\S]*$/,'main()')
 for(const [response,message] of [[{ok:false,status:503},/HTTP 503/],[{ok:true,body:[Buffer.from('corrupt')]},/checksum mismatch/],[{ok:true,body:[Buffer.alloc(12*1024*1024+1)]},/too large/]]){
  const writes=[],requests=[]
  const promise=vm.runInNewContext(source,{require:name=>name==='node:fs/promises'?{mkdir:async()=>{},writeFile:async(...args)=>writes.push(args)}:require(name),__dirname:'/tmp/ocr/scripts',Buffer,AbortSignal,fetch:async(url,options)=>{requests.push({url,options});return response}})
  await assert.rejects(promise,message);assert.equal(writes.length,0)
  assert.match(requests[0].url,/87416418657359cb625c412a48b6e1d6d41c29bd\/eng\.traineddata$/);assert.equal(requests[0].options.redirect,'error')
 }
})
