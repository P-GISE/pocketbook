const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const {eraseBoundaryBlack}=require('../lib/card-ocr')

test('outline cleanup erases boundary-connected black while preserving enclosed glyphs',()=>{
 const pixels=new Uint8Array(25)
 for(const i of [6,7,8,11,13,16,17,18])pixels[i]=255
 assert.equal(eraseBoundaryBlack(pixels,5,5),16);assert.equal(pixels[12],0)
 const black=new Uint8Array(12);assert.equal(eraseBoundaryBlack(black,4,3),12);assert(black.every(x=>x===255))
 const white=new Uint8Array(12).fill(255);assert.equal(eraseBoundaryBlack(white,4,3),0);assert(white.every(x=>x===255))
})

function fixture(responses,{bright=false}={}){
 const calls=[],parameters=[],terminations=[],module={exports:{}}
 let workerId=0
 const sharp=()=>{let raw=false;const chain={}
  for(const method of ['rotate','flatten','resize','grayscale','normalize','sharpen','png','extract','threshold'])chain[method]=()=>chain
  chain.raw=()=>{raw=true;return chain}
  chain.toBuffer=async()=>{if(!raw)return Buffer.from('image');const data=Buffer.alloc(25,bright?255:0);if(bright)data[12]=0;else for(const i of [6,7,8,11,13,16,17,18])data[i]=255;return {data,info:{width:5,height:5,channels:1}}}
  return chain
 }
 const requireMock=name=>name==='sharp'?sharp:name==='tesseract.js'?{PSM:{SPARSE_TEXT:11,SINGLE_LINE:7},createWorker:async()=>{
  const id=++workerId;return {setParameters:async p=>parameters.push(p.tessedit_pageseg_mode),terminate:async()=>terminations.push(id),recognize:async(...args)=>{calls.push(args);const response=responses.shift();return typeof response==='function'?response():{data:response}}}
 }}:require(name==='./request-abort'?'../lib/request-abort':name)
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../lib/card-ocr.js'),'utf8'),{require:requireMock,module,exports:module.exports,Buffer,Uint32Array,process:{env:{}},__dirname:path.join(__dirname,'../lib')})
 return {...module.exports,calls,parameters,terminations}
}

test('low-confidence outlined title gets one raw retry and restores sparse footer mode',async()=>{
 const ocr=fixture([{text:'unreadable',confidence:45},{text:'トド 回 クツ キ',confidence:91},{text:'051/071',confidence:90}])
 try{const result=await ocr.readCardText(Buffer.from('input'));assert.match(result.title,/unreadable/);assert.match(result.title,/トド 回 クツ キ/);assert.equal(result.footer,'051/071');assert.equal(ocr.calls.length,3);assert.deepEqual(ocr.parameters,[11,7,11])}finally{await ocr.closeOcr()}
})

test('confident titles skip the extra OCR pass',async()=>{
 const ocr=fixture([{text:'Charizard',confidence:90},{text:'4/102',confidence:90}])
 try{const result=await ocr.readCardText(Buffer.from('input'));assert.equal(result.title,'Charizard');assert.equal(ocr.calls.length,2);assert.deepEqual(ocr.parameters,[11])}finally{await ocr.closeOcr()}
})

test('an uncertain outline retry does not append guessed text',async()=>{
 const ocr=fixture([{text:'original',confidence:45},{text:'uncertain',confidence:70},{text:'리 자 몽',confidence:79},{text:'051/071',confidence:90}])
 try{const result=await ocr.readCardText(Buffer.from('input'));assert.equal(result.title,'original');assert.equal(result.titleHint,undefined);assert.equal(result.footer,'051/071');assert.equal(ocr.calls.length,4);assert.deepEqual(ocr.parameters,[11,7,11])}finally{await ocr.closeOcr()}
})

test('a confident name-only crop preserves raw Korean evidence after both title reads fail',async()=>{
 const hint="리 자 몽 '\n",ocr=fixture([{text:'넓은 영역의 원문',confidence:41},{text:'히 자몽 62,',confidence:74},{text:hint,confidence:92},{text:'footer',confidence:50}])
 try{
  const result=await ocr.readCardText(Buffer.from('input'));assert.equal(result.titleHint,hint);assert.equal(result.title,'넓은 영역의 원문');assert.equal(result.footer,'footer');assert.equal(result.confidence,41);assert.equal(ocr.calls.length,4);assert.deepEqual(ocr.parameters,[11,7,11])
 }finally{await ocr.closeOcr()}
})

test('even a confident name-only crop cannot promote a short label or number to a search hint',async()=>{
 const ocr=fixture([{text:'original',confidence:41},{text:'',confidence:74},{text:'HP 280',confidence:95},{text:'footer',confidence:50}]);try{
  const result=await ocr.readCardText(Buffer.from('input'));assert.equal(result.titleHint,undefined);assert.equal(result.title,'original');assert.equal(result.footer,'footer')
 }finally{await ocr.closeOcr()}
})

test('cancelling the name-only crop releases its worker and the next job reads its own footer',async()=>{
 const controller=new AbortController(),ocr=fixture([{text:'original',confidence:41},{text:'',confidence:74},()=>new Promise(()=>setImmediate(()=>controller.abort())),{text:'Charizard',confidence:90},{text:'4/102',confidence:90}]);try{
  await assert.rejects(ocr.readCardText(Buffer.from('input'),{signal:controller.signal}),{name:'AbortError'});assert.equal(ocr.calls[2].length,1);assert.deepEqual(ocr.parameters,[11,7]);const next=await ocr.readCardText(Buffer.from('input'));assert.equal(next.title,'Charizard');assert.equal(next.footer,'4/102');assert.deepEqual(ocr.terminations,[1])
 }finally{await ocr.closeOcr()}
})

test('cancelling the outline retry terminates its worker and allows the next request',async()=>{
 const controller=new AbortController(),ocr=fixture([{text:'unreadable',confidence:45},()=>new Promise(()=>setImmediate(()=>controller.abort())),{text:'Charizard',confidence:90},{text:'4/102',confidence:90}])
 try{await assert.rejects(ocr.readCardText(Buffer.from('input'),{signal:controller.signal}),{name:'AbortError'});assert.equal(ocr.calls[1].length,1);assert.deepEqual(ocr.parameters,[11,7]);const next=await ocr.readCardText(Buffer.from('input'));assert.equal(next.title,'Charizard');assert.deepEqual(ocr.terminations,[1]);assert.equal(ocr.calls.length,4)}finally{await ocr.closeOcr()}
})

test('low-confidence bright titles get one narrow raw read without inventing an ex badge',async()=>{
 const ocr=fixture([{text:'unreadable',confidence:45},{text:'タケ ル ラ イコ',confidence:88},{text:'100/071',confidence:90}],{bright:true})
 try{const result=await ocr.readCardText(Buffer.from('input'));assert.match(result.title,/タケ ル ラ イコ/);assert.ok(!result.title.includes('ex'));assert.equal(result.footer,'100/071');assert.equal(ocr.calls.length,3);assert.deepEqual(ocr.parameters,[11,7,11])}finally{await ocr.closeOcr()}
})

test('cancelling the narrow title retry restores the next worker without mixing modes',async()=>{
 const controller=new AbortController(),ocr=fixture([{text:'unreadable',confidence:45},()=>new Promise(()=>setImmediate(()=>controller.abort())),{text:'Charizard',confidence:90},{text:'4/102',confidence:90}],{bright:true})
 try{await assert.rejects(ocr.readCardText(Buffer.from('input'),{signal:controller.signal}),{name:'AbortError'});assert.equal(ocr.calls[1].length,1);assert.deepEqual(ocr.parameters,[11,7]);assert.equal((await ocr.readCardText(Buffer.from('input'))).title,'Charizard');assert.deepEqual(ocr.terminations,[1])}finally{await ocr.closeOcr()}
})

const japaneseFooter='주 주 かぐわしい いばらのムチで打ちつける。 002/071 U'
const failedNames=[
 {text:'E“OXL4K の130',confidence:29},
 {text:'noise',confidence:47},
 {text:'OXL',confidence:48}
]

test('Japanese footer evidence recovers a raw name hint and its automatic API query',async()=>{
 const hint='ロ ズ レ イド\n'
 const ocr=fixture([...failedNames,{text:japaneseFooter,confidence:54},{text:hint,confidence:87}])
 try{
  const result=await ocr.readCardText(Buffer.from('input'))
  assert.equal(result.title,failedNames[0].text)
  assert.equal(result.confidence,29)
  assert.equal(result.footer,japaneseFooter)
  assert.equal(result.titleHint,hint)
  const {photoQueries,titleLanguage}=require('../lib/photo-catalog')
  assert.equal(photoQueries(result)[0],'ロズレイド')
  assert.equal(titleLanguage(result),'ja')
  assert.deepEqual(ocr.parameters,[11,7,11,7,11])
 }finally{await ocr.closeOcr()}
})

test('English, Korean, Han-only and sparse kana footers do not trigger the Japanese retry',async()=>{
 for(const footer of ['002/071 retreat','저항력 002/071','博士的研究 002/071','ゆうき 002/071','이카드는한국어 あいうえおかきく']){
  const ocr=fixture([...failedNames,{text:footer,confidence:70}])
  try{
   const result=await ocr.readCardText(Buffer.from('input'))
   assert.equal(result.titleHint,undefined)
   assert.equal(ocr.calls.length,4)
  }finally{await ocr.closeOcr()}
 }
})

test('the Japanese retry leaves earlier accepted title reads alone',async()=>{
 for(const reads of [
  [{text:'ロズレイド',confidence:90}],
  [failedNames[0],{text:'ロズレイド',confidence:90}],
  [failedNames[0],failedNames[1],{text:'ロズレイド',confidence:90}]
 ]){
  const ocr=fixture([...reads,{text:japaneseFooter,confidence:69}])
  try{await ocr.readCardText(Buffer.from('input'));assert.equal(ocr.calls.length,reads.length+1)}finally{await ocr.closeOcr()}
 }
})

test('a Japanese footer cannot turn uncertain or unrelated glyphs into a name',async()=>{
 for(const [text,confidence] of [['ロズレイド',79],['HP 130',97],['ロズ레イド',96],['ロズレイドHP',95],['博士的研究',95]]){
  const ocr=fixture([...failedNames,{text:japaneseFooter,confidence:69},{text,confidence}])
  try{
   const result=await ocr.readCardText(Buffer.from('input'))
   assert.equal(ocr.calls.length,5)
   assert.equal(result.titleHint,undefined)
  }finally{await ocr.closeOcr()}
 }
})

test('aborting the Japanese retry releases the worker for subsequent Korean and English requests',async()=>{
 const controller=new AbortController()
 const ocr=fixture([...failedNames,{text:japaneseFooter,confidence:54},
  ()=>new Promise(()=>setImmediate(()=>controller.abort())),
  {text:'나로테',confidence:91},{text:'005/023',confidence:93},
  {text:'Pineco',confidence:90},{text:'002/162',confidence:92}])
 try{
  await assert.rejects(ocr.readCardText(Buffer.from('input'),{signal:controller.signal}),{name:'AbortError'})
  assert.equal((await ocr.readCardText(Buffer.from('ko'))).title,'나로테')
  assert.equal((await ocr.readCardText(Buffer.from('en'))).title,'Pineco')
  assert.deepEqual(ocr.terminations,[1])
  assert.deepEqual(ocr.parameters,[11,7,11,7,11,11])
 }finally{await ocr.closeOcr()}
})
