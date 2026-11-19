const {test}=require('node:test')
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path')
const sharp=require('sharp')
const {readPrintingFractionRegion,closeOcr}=require('../lib/card-ocr')

test('printing fraction region reader is available to reference indexing',()=>{
 assert.equal(typeof readPrintingFractionRegion,'function')
})

function fractionFixture(reads){
 const vm=require('node:vm'),module={exports:{}},chain={},parameters=[],crops=[]
 for(const method of ['rotate','flatten','resize','png','extract','grayscale','normalize','sharpen'])chain[method]=()=>chain
 chain.toBuffer=async()=>Buffer.from('crop')
 chain.extract=crop=>{crops.push(crop);return chain}
 const worker={setParameters:async value=>parameters.push(value),recognize:async()=>({data:{blocks:[{paragraphs:[{lines:[{words:typeof reads==='function'?reads(crops.at(-1)):reads.shift()||[]}]}]}]}}),terminate:async()=>{}}
 vm.runInNewContext(require('node:fs').readFileSync(path.join(__dirname,'../lib/card-ocr.js'),'utf8'),{
  require:name=>name==='sharp'?()=>chain:name==='tesseract.js'?{createWorker:async()=>worker,PSM:{SINGLE_LINE:7}}:require(name.startsWith('./')?'../lib/'+name.slice(2):name),
  module,exports:module.exports,Buffer,process:{env:{}},__dirname:path.join(__dirname,'../lib')
 })
 return {...module.exports,parameters,crops}
}
function fractionWord(text='043/165C',second=false,{confidence=98,shift=0,yShift=0}={}){
 return {text,confidence:0,symbols:[...text].map((character,index)=>({text:character,confidence:character==='C'?0:confidence,
  bbox:{x0:140+45*index+shift,y0:100-(second?70:0)+yShift,x1:180+45*index+shift,y1:150-(second?70:0)+yShift}}))}
}
test('fraction bbox uses confident matched glyphs and excludes low-confidence suffix',async()=>{
 const ocr=fractionFixture(crop=>crop.left===90&&crop.top===930?[fractionWord()]:crop.left===90&&crop.top===944?[fractionWord('043/165C',true)]:[])
 try{
  const result=await ocr.readPrintingFractionRegion(Buffer.from('reference'))
  assert.equal(JSON.stringify(result),JSON.stringify({number:'43',total:'165',region:[57,473,35,9]}))
  assert.equal(ocr.parameters.at(-1).user_defined_dpi,'0')
 }finally{await ocr.closeOcr()}
})
test('a failed broad crop requires two agreeing independent tighter reads',async()=>{
 const ocr=fractionFixture(crop=>crop.left===90&&crop.top===944?[fractionWord('082/100',true,{yShift:50})]:crop.left===90&&crop.top===950?[fractionWord('082/100',true,{yShift:20})]:[])
 try{
  const result=await ocr.readPrintingFractionRegion(Buffer.from('reference'))
  assert.equal(result?.number,'82');assert.equal(result.total,'100')
  assert.equal(JSON.stringify(result.region),JSON.stringify([57,478,35,9]))
 }finally{await ocr.closeOcr()}
})
test('higher footer bands retain two-read agreement and exact glyph coordinates',async()=>{
 const ocr=fractionFixture(crop=>crop.left===90&&crop.top===806?[fractionWord()]:crop.left===90&&crop.top===812?[fractionWord('043/165C',true,{yShift:40})]:[])
 try{
  const result=await ocr.readPrintingFractionRegion(Buffer.from('reference'))
  assert.equal(result?.number,'43');assert.equal(JSON.stringify(result.region),JSON.stringify([57,411,35,9]))
 }finally{await ocr.closeOcr()}
})
test('a confident narrow crop gets independent confirmation without reading a contaminated wider crop',async()=>{
 const ocr=fractionFixture(crop=>crop.left===118&&crop.top===944?[fractionWord('011/044')]:crop.left===118&&crop.top===950?[fractionWord('011/044',true,{yShift:40})]:[])
 try{
  const result=await ocr.readPrintingFractionRegion(Buffer.from('reference'))
  assert.equal(result?.number,'11');assert.equal(result.total,'44')
  assert.equal(JSON.stringify(result.region),JSON.stringify([71,480,35,9]))
  assert.ok(!ocr.crops.some(crop=>crop.left===90))
 }finally{await ocr.closeOcr()}
})
test('clipped glyphs, degenerate glyph boxes and partial numeric words cannot become printing fractions',async()=>{
 for(const kind of ['clipped','degenerate','prefix','suffix','letters']){
  const ocr=fractionFixture(crop=>{
   if(crop.left!==90||![930,944].includes(crop.top))return []
   const second=crop.top===944,word=fractionWord(kind==='prefix'?'1/095':kind==='suffix'?'14/1':kind==='letters'?'oa1/173':'043/165',second)
   if(kind==='clipped')word.symbols[0].bbox.x0=0
   if(kind==='degenerate')word.symbols[0].bbox.x1=word.symbols[0].bbox.x0+1
   return kind==='prefix'?[fractionWord('03',second),word]:kind==='suffix'?[word,fractionWord('10',second)]:[word]
  })
  try{assert.equal(await ocr.readPrintingFractionRegion(Buffer.from('reference')),null,kind)}finally{await ocr.closeOcr()}
 }
})
test('uncertain, invalid, missing and inconsistent fraction glyphs fail closed',async()=>{
 for(const reads of [
  [[],[],[],[]],
  [[fractionWord('043/000')],[fractionWord('043/000',true)],[],[]],
  [[fractionWord('2023/165')],[fractionWord('2023/165',true)],[],[]],
  [[fractionWord('043/165C',false,{confidence:89})],[fractionWord('043/165C',true)],[],[]],
  [[fractionWord()],[fractionWord('043/165C',true,{shift:40})],[],[]],
  [[fractionWord()],[fractionWord('044/165C',true)],[],[]],
  [[fractionWord()],[fractionWord('043/165C',true)],[fractionWord('001/190C')],[fractionWord('001/190C',true)]]
 ]){
  const ocr=fractionFixture(reads)
  try{assert.equal(await ocr.readPrintingFractionRegion(Buffer.from('reference')),null);assert.equal(ocr.parameters.at(-1).user_defined_dpi,'0')}
  finally{await ocr.closeOcr()}
 }
})

test('full references locate printed fraction glyphs and blank references yield no region',{
 skip:!process.env.POCKETBOOK_QA_REFERENCE_FIXTURES,timeout:60000
},async t=>{
 try{
  for(const [file,number,total,expected] of [['full-ref-SV2a-043.webp','43','165',[58,477,41,11]],['full-ref-SV4a-001.webp','1','190',[58,477,41,11]],['full-ref-S9-082.webp','82','100',[59,477,41,11]],['full-ref-base2-4.webp','4','64',[314,480,23,12]],
   ['fraction-failure-fixtures/tcgdex_ja_SVK-011.webp','11','44',[60,477,40,11]],['fraction-failure-fixtures/pokemon-korea_ko_BS2022002015.webp','15','100',[60,477,38,11]],['fraction-failure-fixtures/tcgdex_ja_MC-031.webp','31','742',[58,477,40,11]],
   ['fraction-failure-fixtures/tcgdex_ja_M6a-160.webp','160','103',[59,477,39,11]],['fraction-failure-fixtures/official-printing_ko_M6a-160.webp','160','103',[59,477,39,11]],['fraction-failure-fixtures/tcgdex_ja_SM9-031.webp','31','95',[59,477,39,11]],['fraction-failure-fixtures/tcgdex_en_lc-14.webp','14','110',[306,478,29,12]]]){
   const result=await readPrintingFractionRegion(await fs.readFile(path.join(process.env.POCKETBOOK_QA_REFERENCE_FIXTURES,file)))
   t.diagnostic(JSON.stringify({file,result}))
   assert.ok(result,file);assert.equal(result.number,number);assert.equal(result.total,total)
   assert.ok(result.region.every((value,index)=>Math.abs(value-expected[index])<=2),JSON.stringify(result))
  }
  const blank=await sharp({create:{width:600,height:825,channels:3,background:'#fff'}}).png().toBuffer()
  assert.equal(await readPrintingFractionRegion(blank),null)
  await assert.rejects(readPrintingFractionRegion(Buffer.from('not an image')))
 }finally{await closeOcr()}
})
