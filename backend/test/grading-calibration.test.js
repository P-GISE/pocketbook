const {test}=require('node:test')
const assert=require('node:assert/strict')
const {calibrate}=require('../lib/grading-calibration')
const hash=n=>n.toString(16).padStart(64,'0')
const base=()=>({schemaVersion:1,modelSha256:hash(1),ruleVersion:'PB-RESEARCH-1',rights:{allowed:true,license:'CC-BY-4.0',sourceUrl:'https://example.org/fixture',evidenceSha256:hash(2)},conditions:[],sales:[]})
const condition=(n,split,score,grade)=>({id:'c'+n,physicalCardId:'physical'+n,split,score,grade,labelKind:'independent_reference',dataKind:'software_fixture',labelEvidenceSha256:hash(1000+n),imageHashes:[1,2,3,4].map(v=>hash(10000+n*4+v))})
function conditions(){return ['train','validation','test'].flatMap((split,s)=>['PB-A','PB-B','PB-C','PB-D'].map((grade,g)=>condition(s*4+g,split,g,grade)))}
const sale=(n,split,grade,amountMinor)=>({id:'s'+n,physicalCardId:'salephysical'+n,sourceId:'fixture',sourceRecordId:'record'+n,transactionId:'trade'+n,split,sourceAt:`2026-${split==='train'?'01':split==='validation'?'02':'03'}-${String(n%20+1).padStart(2,'0')}T00:00:00Z`,catalogId:'card1',printing:'set1#1',language:'ko',variant:'normal',currency:'KRW',grade,amountMinor,kind:'verified_transaction',bundle:false,refundStatus:'none',dataKind:'software_fixture',conditionEvidenceSha256:hash(2000+n),settlementEvidenceSha256:hash(3000+n)})
test('empty data yields no fitted model, metrics or price and never a release',()=>{
 const result=calibrate(base());assert.equal(result.publicationReady,false);assert.equal(result.condition.fit,null);assert.equal(result.condition.test,null);assert.deepEqual(result.pricing.cohorts,[])
})
test('ordinal calibration learns from training only and reports actual held-out errors',()=>{
 const input=base();input.conditions=conditions();const good=calibrate(input)
 assert.equal(good.condition.test.accuracy,1);assert.equal(good.condition.test.mae,0);assert.equal(good.condition.test.physicalCards,4)
 assert.ok(good.condition.test.accuracy95.lower<1);assert.equal(good.realDataDeclared,false);assert.equal(good.publicationReady,false)
 input.conditions.find(r=>r.id==='c8').grade='PB-D';const changed=calibrate(input)
 assert.deepEqual(changed.condition.fit,good.condition.fit);assert.equal(changed.condition.test.accuracy,.75);assert.equal(changed.condition.test.mae,.75);assert.equal(changed.condition.test.severeUndergrades,1)
})
test('isotonic fitting pools inverted/tied training scores without claiming perfect separation',()=>{
 const input=base();input.conditions=conditions();input.conditions[0].score=3;input.conditions[3].score=0
 const result=calibrate(input);const values=result.condition.fit.map(b=>b.value)
 assert.ok(values.every((v,i)=>!i||v>=values[i-1]));assert.ok(result.condition.test.accuracy<1)
 input.conditions[0].score=1;assert.doesNotThrow(()=>calibrate(input))
})
test('all equal-score observations are aggregated before adjacent-violation pooling',()=>{
 const input=base();input.conditions=[condition(0,'train',0,'PB-B'),condition(1,'train',1,'PB-A'),condition(2,'train',1,'PB-D'),condition(3,'train',3,'PB-C')]
 assert.deepEqual(calibrate(input).condition.fit,[{min:0,max:0,value:1,physicalCards:1},{min:1,max:1,value:1.5,physicalCards:2},{min:3,max:3,value:2,physicalCards:1}])
})
test('physical card and image reuse, AI ground truth, mixed real/fixture inputs are rejected',()=>{
 for(const mutate of [r=>{r[4].physicalCardId=r[0].physicalCardId},r=>{r[4].imageHashes[0]=r[0].imageHashes[0]},r=>{r[0].labelKind='ai_generated'},r=>{r[0].dataKind='real'},r=>{r[0].score=NaN}]){
  const input=base();input.conditions=conditions();mutate(input.conditions);assert.throws(()=>calibrate(input))
 }
 const input=base();input.rights.allowed=false;assert.throws(()=>calibrate(input))
})
test('missing condition classes are explicit and do not produce a fitted model',()=>{
 const input=base();input.conditions=conditions().filter(r=>r.grade!=='PB-D');const result=calibrate(input)
 assert.equal(result.condition.fit,null);assert.ok(result.condition.reasons.includes('training_classes_missing'));assert.equal(result.condition.test,null)
})
test('price cohorts use exact card conditions and later verified sales, comparing a grade-blind baseline',()=>{
 const input=base();input.sales=[...Array.from({length:5},(_,i)=>sale(i,'train','PB-A',10000)),...Array.from({length:5},(_,i)=>sale(i+5,'train','PB-D',1000)),sale(10,'test','PB-A',10000),sale(11,'test','PB-D',1000)]
 const result=calibrate(input);assert.equal(result.pricing.cohorts.length,2);assert.equal(result.pricing.test.maeMinor,0);assert.equal(result.pricing.test.baselineMaeMinor,4500);assert.equal(result.pricing.test.samples,2)
 assert.deepEqual(result.pricing.cohorts.map(c=>c.medianMinor).sort((a,b)=>a-b),[1000,10000]);assert.equal(result.publicationReady,false)
 input.sales[10].variant='holo';assert.equal(calibrate(input).pricing.test.uncovered,1)
})
test('asking prices, bundles and refunds cannot train a sale-price estimate; sparse cohorts remain withheld',()=>{
 const input=base();input.sales=Array.from({length:5},(_,i)=>sale(i,'train','PB-A',100));input.sales[0].kind='sell_ask';input.sales[1].bundle=true;input.sales[2].refundStatus='refunded'
 const result=calibrate(input);assert.equal(result.pricing.excluded,3);assert.equal(result.pricing.cohorts[0].medianMinor,null);assert.equal(result.pricing.cohorts[0].reason,'fewer_than_five_independent_sales')
})
test('future leakage, repeated trades, repeated payment proof and unsafe amounts fail closed',()=>{
 for(const mutate of [r=>{r[1].sourceAt='2025-01-01T00:00:00Z'},r=>{r[1].transactionId=r[0].transactionId},r=>{r[1].settlementEvidenceSha256=r[0].settlementEvidenceSha256},r=>{r[1].amountMinor=1.2},r=>{r[1].physicalCardId=r[0].physicalCardId}]){
  const input=base();input.sales=[sale(0,'train','PB-A',100),sale(1,'test','PB-A',100)];mutate(input.sales);assert.throws(()=>calibrate(input))
 }
})
test('different currencies cannot be averaged and uncertainty coverage is not fabricated',()=>{
 const input=base();input.sales=[sale(0,'train','PB-A',100),sale(1,'test','PB-A',100)];input.sales[1].currency='USD'
 assert.throws(()=>calibrate(input),/run_each_currency_separately/)
 input.sales[1].currency='KRW';const report=calibrate(input);assert.equal(report.pricing.test.samples,0);assert.equal(report.pricing.test.uncovered,1);assert.equal(report.pricing.test.maeMinor,null)
})
