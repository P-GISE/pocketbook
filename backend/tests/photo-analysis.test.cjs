const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
function load({orient=async buffer=>({buffer,transform:{rotation:0,mirrored:false,enhanced:false}}),enrich=async(_,result)=>result,read,recognize,enhance=async b=>b}){
 const module={exports:{}},deps={
  './db':{dialect:'mysql'},
  './image-features':{fingerprint:async()=>null},'./card-edges':{edgeDescriptor:async()=>null},
  './english-promos':{searchPromos:async()=>[],preloadPromos:async()=>{},rememberPreview:()=>{}},
  './compact-photo-index':{compareCompactIndex:async()=>null,compareKoreanPrintings:async()=>null,comparePhotographedPrinting:async()=>null},
  './catalog-photo-index':{catalogIndexPath:()=>null},
  './card-ocr':{readCardText:read},'./recognition':{createRecognizer:()=>recognize},
  './live-catalog':{isTcgSetQuery:require('../lib/live-catalog').isTcgSetQuery,searchCards:async()=>({cards:[]})},'./reference-cache':{ensureReference:async()=>{}},
  './request-abort':{checkAbort:s=>s?.throwIfAborted()},'./ocr-evidence':require('../lib/ocr-evidence'),'./card-text-evidence':require('../lib/card-text-evidence'),
  './recognition-evidence':{orientFromCachedReferences:orient,enrichRecognition:enrich},'./photo-variants':{enhancePhoto:enhance}}
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../lib/photo-catalog.js'),'utf8'),{require:n=>deps[n],module,exports:module.exports,process:{env:{}},Set,Error,AbortSignal,Date,Buffer})
 return module.exports.matchRemotePhoto
}
test('orientation precedes OCR and search, and OCR/color/edges consume the same selected buffer',async()=>{
 const raw=Buffer.from('raw'),oriented=Buffer.from('oriented'),events=[]
 const match=load({orient:async b=>{assert.equal(b,raw);events.push('orient');return {buffer:oriented,transform:{rotation:90,mirrored:true,enhanced:false}}},read:async b=>{assert.equal(b,oriented);events.push('ocr');return {title:'Pineco',footer:'002/162'}},recognize:async b=>{assert.equal(b,oriented);events.push('match');return {candidates:[{visualScore:1,edgeScore:1,evidence:{numberConflict:false}}]}}})
 const result=await match(raw);assert.deepEqual(events,['orient','ocr','match']);assert.equal(result.transform.rotation,90)
})
test('uncertain result uses at most one enhanced image and exposes remaining evidence limits',async()=>{
 let reads=0,matches=0,enhances=0;const raw=Buffer.from('raw'),filtered=Buffer.from('filtered')
 const match=load({read:async b=>{reads++;return {title:'',footer:'',confidence:0}},recognize:async b=>{matches++;return {candidates:[],ocr:{title:''}}},enhance:async b=>{enhances++;assert.equal(b,raw);return filtered},enrich:async(_,r)=>({...r,evidenceLimited:true})})
 const result=await match(raw);assert.equal(enhances,1);assert.equal(reads,2);assert.equal(matches,2);assert.equal(result.evidenceLimited,true);assert.equal(result.candidates.length,0)
})
test('request cancellation at orientation must not fall through to OCR/source work',async()=>{
 const c=new AbortController();let reads=0
 const match=load({orient:async()=>{c.abort();c.signal.throwIfAborted()},read:async()=>{reads++;return {}},recognize:async()=>({candidates:[]})})
 await assert.rejects(match(Buffer.from('raw'),{signal:c.signal}),{name:'AbortError'});assert.equal(reads,0)
})
test('enhancement that already provides a strong visual match skips supplementary OCR',async()=>{
 const raw=Buffer.from('raw'),filtered=Buffer.from('filtered');let enriches=0
 const match=load({read:async()=>({title:'',footer:'',confidence:0}),enhance:async()=>filtered,recognize:async buffer=>buffer===filtered?{method:'ocr+edges',candidates:[{id:1,visualScore:.96,edgeScore:.92,ocrScore:.8,matchScore:.847,evidence:{numberConflict:false}}],ocr:{title:'',footer:''}}:{method:'image-candidates',candidates:[{id:1,visualScore:.714,edgeScore:.916,ocrScore:.8,matchScore:.865,evidence:{numberConflict:false}}],ocr:{title:'',footer:''}},enrich:async(_,result)=>{enriches++;return result}})
 const result=await match(raw)
 assert.equal(result.candidates[0].id,1);assert.equal(result.transform.enhanced,true);assert.equal(result.method,'ocr+edges');assert.equal(enriches,0)
})
test('variant comparison uses the same visual scale when Japanese OCR changes the scoring method',async()=>{
 const raw=Buffer.from('raw'),filtered=Buffer.from('filtered')
 const match=load({read:async()=>({title:'ロズレイド',footer:'',confidence:80}),enhance:async()=>filtered,recognize:async buffer=>buffer===filtered?{method:'ocr+edges',candidates:[{id:1,visualScore:.9412785,edgeScore:.9534113,ocrScore:.68,matchScore:.7741167,evidence:{numberConflict:false}}],ocr:{title:'ロズレイド',footer:''}}:{method:'image-candidates',candidates:[{id:1,visualScore:.7100473,edgeScore:.8172266,ocrScore:0,matchScore:.7904317,evidence:{numberConflict:false}}],ocr:{title:'ロズレイド',footer:''}}})
 const result=await match(raw)
 assert.equal(result.transform.enhanced,true);assert.equal(result.method,'ocr+edges');assert.equal(result.candidates[0].visualScore,.9412785)
})
