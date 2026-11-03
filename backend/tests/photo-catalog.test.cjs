const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path')
const {photoQueries}=require('../lib/photo-catalog')

test('unfinished remote photo discovery is reported rather than a normal unmatched photo',async()=>{
 const module={exports:{}},ocr={title:'나오하',footer:'004/023'},deps={
  './card-ocr':{readCardText:async()=>ocr},'./recognition':{createRecognizer:()=>async()=>({candidates:[],ocr})},
  './live-catalog':{searchCards:async()=>({pending:true,cards:[],partial:false})},'./reference-cache':{ensureReference:async()=>{throw Error('unexpected cache write')}},'./request-abort':{checkAbort:s=>s?.throwIfAborted()}}
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../lib/photo-catalog.js'),'utf8'),{require:name=>deps[name],module,exports:module.exports,Set,Error,AbortSignal})
 const result=await module.exports.matchRemotePhoto(Buffer.alloc(0));assert.equal(result.candidates.length,0);assert(result.warnings.some(x=>x.includes('검색이 진행 중')))
})
test('photo query extraction joins split Korean and Japanese without changing raw OCR',()=>{const ocr={title:'나 오 하\nHP70\nニャオハ\nSprigatito 70 HP'};const raw=ocr.title;assert.deepEqual(new Set(photoQueries(ocr)),new Set(['나오하','ニャオハ','ニャオ']));assert.equal(ocr.title,raw)})
test('cold recognition resolves remote candidates before reading a fresh descriptor view',async()=>{
 const events=[],ocr={title:'나 오 하',footer:'004/023',confidence:80},module={exports:{}}
 const deps={'./card-ocr':{readCardText:async()=>ocr},'./recognition':{createRecognizer:()=>async(buffer,options)=>{assert.equal(options.ocr,ocr);assert.equal(options.skipOcr,true);assert.equal(options.language,'ko');events.push('recognize');return {candidates:[{id:641}],ocr}}},'./live-catalog':{searchCards:async options=>{assert.equal(options.q,'나오하');assert.equal(options.number,'004');assert.equal(options.language,'ko');events.push('search');return {cards:[{id:'pokemon-korea:ko:BS2023002004',image:'/image'}]}}},'./reference-cache':{ensureReference:async key=>{events.push('cache');assert.equal(key,'pokemon-korea:ko:BS2023002004')}},'./request-abort':{checkAbort:signal=>signal?.throwIfAborted()}}
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../lib/photo-catalog.js'),'utf8'),{require:name=>deps[name],module,exports:module.exports,Set,Error,AbortSignal})
 const result=await module.exports.matchRemotePhoto(Buffer.alloc(0));assert.equal(result.candidates[0].id,641);assert.deepEqual(events,['search','cache','recognize'])
})

test('a low-confidence Japanese last glyph can search a bounded raw prefix without rewriting OCR',()=>{const ocr={title:'TE uta.\nニャ オル\nニャ オ 八'},raw=ocr.title;const queries=photoQueries(ocr);assert.equal(queries.length,3);assert(queries.includes('ニャオ'));assert(!queries.includes('TE uta.'));assert.equal(ocr.title,raw)})

test('clear title scripts constrain the printed language while mixed scripts stay uncertain',()=>{const {titleLanguage}=require('../lib/photo-catalog');assert.equal(titleLanguage({title:'나 오 하 HP70'}),'ko');assert.equal(titleLanguage({title:'ニャ オル\nニャ オ 八'}),'ja');assert.equal(titleLanguage({title:'Sprigatito 70HP'}),'en');assert.equal(titleLanguage({title:'나오하 ニャオハ'}),null);assert.equal(titleLanguage({title:'博士的研究 VSTAR'}),null)})
