const {test}=require('node:test')
const assert=require('node:assert/strict')
const {createReferenceEvidenceCache,mergeEvidence,enrichRecognition}=require('../lib/recognition-evidence')

test('already conflicting candidates do not repeat reference OCR',async()=>{
    const result={candidates:[{id:1,evidence:{numberConflict:true}},{id:2,evidence:{setConflict:true}}]}
    let lookups=0,ocrRuns=0
    const enriched=await enrichRecognition(Buffer.alloc(0),result,{
        language:'ko',
        pool:{getConnection:async()=>{lookups++;throw Error('unexpected lookup')}},
        readDetails:async()=>{ocrRuns++;throw Error('unexpected OCR')}
    })
    assert.equal(lookups,0)
    assert.equal(ocrRuns,0)
    assert.equal(enriched.evidenceLimited,true)
    assert.equal(enriched.candidates[0].evidence.numberConflict,true)
    assert.equal(enriched.candidates[1].evidence.setConflict,true)
})
test('completed reference OCR is keyed by content hash and version, bounded to128 without sharing inflight cancellation',async()=>{
 let calls=0;const cache=createReferenceEvidenceCache(async(buffer,{signal})=>{signal?.throwIfAborted();calls++;return {title:String(buffer)}})
 await cache('a',Buffer.from('one'));await cache('a',Buffer.from('one'));assert.equal(calls,1)
 for(let i=0;i<128;i++)await cache('hash'+i,Buffer.from('x'))
 await cache('a',Buffer.from('one'));assert.equal(calls,130)
 const controller=new AbortController();controller.abort()
 await assert.rejects(cache('a',Buffer.from('one'),{signal:controller.signal}),{name:'AbortError'})
})
test('failed and aborted reference evidence never poisons a later request',async()=>{
 let calls=0;const cache=createReferenceEvidenceCache(async()=>{if(++calls===1)throw Error('OCR failed');return {title:'ok'}})
 await assert.rejects(cache('a',Buffer.from('x')));assert.equal((await cache('a',Buffer.from('x'))).title,'ok');assert.equal(calls,2)
 let release;const running=createReferenceEvidenceCache(async(_,opts)=>{await new Promise(r=>release=r);opts.signal?.throwIfAborted();return {title:'done'}})
 const c=new AbortController(),job=running('b',Buffer.from('x'),{signal:c.signal});c.abort();release();await assert.rejects(job)
})
test('requests never share in-flight OCR or an abort signal for the same reference',async()=>{
 const releases=[];let calls=0
 const cache=createReferenceEvidenceCache(async(_,opts)=>{calls++;await new Promise(r=>releases.push(r));opts.signal?.throwIfAborted();return {title:'healthy'}})
 const c=new AbortController(),first=cache('same',Buffer.from('x'),{signal:c.signal}),second=cache('same',Buffer.from('x'))
 c.abort();releases.forEach(r=>r());await assert.rejects(first);assert.equal((await second).title,'healthy');assert.equal(calls,2)
 assert.equal((await cache('same',Buffer.from('x'))).title,'healthy');assert.equal(calls,2)
})
test('HP body and icon support cannot override clear number/set conflicts or identify an unknown card',()=>{
 const base={nameScore:1,numberMatch:true,numberConflict:false,score:1}
 const conflict=mergeEvidence(base,{hpMatch:true,bodyMatch:true,numberMatch:false,numberConflict:true,setMatch:false,setConflict:true},1)
 assert.equal(conflict.numberConflict,true);assert.equal(conflict.setConflict,true);assert.equal(conflict.needsReview,true);assert.equal(conflict.score,0)
 const unknown=mergeEvidence({nameScore:0,numberMatch:false,numberConflict:false,score:0},{hpMatch:true,bodyMatch:true,numberMatch:false,numberConflict:false,setMatch:true,setConflict:false},1)
 assert.equal(unknown.score,0);assert.equal(unknown.needsReview,true)
 const neutral=mergeEvidence(base,{hpMatch:false,bodyMatch:false,numberMatch:false,numberConflict:false,setMatch:false,setConflict:false},0)
 assert.equal(neutral.score,1);assert.equal(neutral.numberMatch,true)
})
test('supplementary OCR timeout returns original candidates with a limitation and external abort still propagates',async()=>{
 const result={candidates:[{id:1,evidence:{nameScore:1,score:.8},visualScore:.7,edgeScore:.4}],ocr:{title:'Pineco',titleConfidence:90}}
 const pool={getConnection:async()=>({query:async()=>[[{card_id:1,language:'en',content_hash:'a',image_data:Buffer.from('x')}]],release(){},destroy(){}})}
 const readDetails=async(_, {signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))
 const keepAlive=setTimeout(()=>{},100)
 try{
  const limited=await enrichRecognition(Buffer.from('x'),result,{language:'en',pool,readDetails,timeoutMs:5})
  assert.equal(limited.evidenceLimited,true);assert.equal(limited.candidates[0].id,1);assert.equal(result.evidenceLimited,undefined)
  const c=new AbortController();c.abort()
  await assert.rejects(enrichRecognition(Buffer.from('x'),result,{language:'en',pool,readDetails,signal:c.signal}),{name:'AbortError'})
 }finally{clearTimeout(keepAlive)}
})
test('timeout after one reference restores order and scores, retaining only already observed conflicts',async()=>{
 const image=await require('sharp')({create:{width:40,height:56,channels:3,background:'green'}}).png().toBuffer()
 const ocr={title:'Pineco HP70',titleConfidence:90,footer:'002/162',footerConfidence:90}
 for(const conflict of [false,true]){
  const result={ocr,method:'image-candidates',candidates:[1,2].map(id=>({id,matchScore:.5,visualScore:.7,edgeScore:.4,evidence:{nameScore:1,numberMatch:false,score:.8}}))}
  const pool={getConnection:async()=>({query:async()=>[[1,2].map(card_id=>({card_id,language:'en',content_hash:String(card_id),image_data:image}))],release(){},destroy(){}})}
  let reads=0
  const readText=async(_, {signal})=>{
   if(++reads===1)return {...ocr,footer:conflict?'003/162':'002/162',body:'Tackle\nNeedle Storm',bodyConfidence:90}
   return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))
  }
  const keepAlive=setTimeout(()=>{},500)
  try{
   const limited=await enrichRecognition(image,result,{language:'en',pool,readText,readDetails:async()=>({body:'Tackle\nNeedle Storm',bodyConfidence:90}),timeoutMs:200})
   assert.equal(reads,2);assert.equal(limited.evidenceLimited,true);assert.equal(limited.method,'image-candidates')
   assert.deepEqual(limited.candidates.map(card=>card.id),[1,2]);assert.equal(limited.candidates[0].matchScore,.5)
   assert.equal(limited.candidates[0].supported,undefined);assert.equal(limited.candidates[0].evidence.hpMatch,undefined)
   assert.equal(limited.candidates[0].evidence.numberConflict===true,conflict);assert.equal(limited.candidates[0].evidenceStatus,'limited')
  }finally{clearTimeout(keepAlive)}
 }
})
test('an unreadable query keeps its visual candidate without rereading reference text',async()=>{
 const image=await require('sharp')({create:{width:40,height:56,channels:3,background:'green'}}).png().toBuffer()
 const result={ocr:{footer:'002/162',footerConfidence:35},method:'image-candidates',
  candidates:[{id:1,matchScore:.5,visualScore:.8,edgeScore:.6,evidence:{nameScore:0,score:0}}]}
 const pool={getConnection:async()=>({query:async()=>[[{card_id:1,language:'en',content_hash:'hash',image_data:image}]],release(){},destroy(){}})}
 let reads=0
 const checked=await enrichRecognition(image,result,{language:'en',pool,
  readDetails:async()=>({body:'',bodyConfidence:0}),readText:async()=>{reads++;return {}}})
 assert.equal(reads,0)
 assert.equal(checked.method,'image-candidates')
 assert.equal(checked.candidates[0].id,1)
 assert.equal(checked.candidates[0].matchScore,.5)
})
test('one supported reference cannot promote unrelated weak candidates through the global OCR method',async()=>{
 const image=await require('sharp')({create:{width:40,height:56,channels:3,background:'green'}}).png().toBuffer()
 const ocr={title:'Pineco HP70',titleConfidence:90,footer:'002/162',footerConfidence:90}
 const result={ocr,method:'image-candidates',candidates:[1,2].map(id=>({id,matchScore:.5,visualScore:.7,edgeScore:.4,ocrScore:.68,evidence:{nameScore:.85,numberMatch:false,score:.68}}))}
 const pool={getConnection:async()=>({query:async()=>[[1,2].map(card_id=>({card_id,language:'en',content_hash:String(card_id),image_data:image}))],release(){},destroy(){}})}
 let reads=0
 const enriched=await enrichRecognition(image,result,{language:'en',pool,readDetails:async()=>({body:'',bodyConfidence:0}),readText:async()=>++reads===1?ocr:{title:'',footer:'',titleConfidence:0,footerConfidence:0}})
 assert.equal(enriched.method,'ocr+edges')
 const frontendOcrCandidates=enriched.candidates.filter(card=>!card.evidence.nameConflict&&!card.evidence.numberConflict&&!card.evidence.setConflict&&card.ocrScore>=.6&&card.visualScore>=.6&&card.edgeScore>=.3)
 assert.deepEqual(frontendOcrCandidates.map(card=>card.id),[1]);assert.deepEqual(enriched.candidates.map(card=>card.id),[1])
 assert.equal(result.candidates.length,2)
 reads=0
 const existing=await enrichRecognition(image,{...result,method:'ocr+edges',candidates:result.candidates.map(card=>({...card,visualScore:.8,edgeScore:.6}))},{language:'en',pool,readDetails:async()=>({body:'',bodyConfidence:0}),readText:async()=>++reads===1?ocr:{title:'',footer:'',titleConfidence:0,footerConfidence:0}})
 assert.deepEqual(existing.candidates.map(card=>card.id),[1,2])
})
