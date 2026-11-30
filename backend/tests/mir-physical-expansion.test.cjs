const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const mir=require('../lib/mir-purchase-offers'),approval=require('../lib/mir-physical-approval-20261201.json')
const approved=approval.records,hash=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex')

test('33 physical products add 17 keys while original 1673 and first five approvals remain immutable',()=>{
 assert.equal(approval.version,2);assert.equal(approval.recordCount,33);assert.equal(approval.keyCount,17)
 assert.equal(approved.length,33);assert.equal(new Set(approved.map(r=>r.key)).size,17)
 assert.equal(mir.manifest.products.length,approval.originalProductsCount+33)
 assert.equal(hash(mir.manifest.products.slice(0,approval.originalProductsCount)),approval.originalProductsSha256)
 assert.equal(hash(mir.manifest.products.slice(0,approval.previousProductsCount)),approval.previousProductsSha256)
 assert.equal(hash(approved.slice(0,5)),approval.previousPhysicalRecordsSha256)
 const originalKeys=new Set(mir.manifest.products.slice(0,approval.originalProductsCount).map(r=>r.key))
 assert.deepEqual([...new Set(approved.map(r=>r.key))].filter(key=>originalKeys.has(key)),approval.existingManifestKeyOverlap)
 assert.equal(approval.incrementalManifestKeyCount,16)
 assert.deepEqual(approval.cohorts.map(r=>[r.recordCount,r.keyCount]),[[5,5],[28,12]])
 for(const r of approved){assert.deepEqual(mir.manifest.products.find(x=>x.product.id===r.product.id),{key:r.key,product:r.product,official:r.official});assert.equal(r.physicalEvidence.shippingMinor,null)}
})

test('every reviewed source photo is bound even when the remaining metadata still matches',()=>{
 for(const r of approved){
  assert.equal(mir.matches(structuredClone(r.product),r),true)
  const p=structuredClone(r.product);p.images[0]+='?different-copy';p.physicalReviewed=false
  assert.equal(mir.matches(p,r),false)
  assert.equal(mir.matches({...r.product,images:undefined},r),false)
  assert.equal(mir.matches({...r.product,images:[...r.product.images].reverse()},r),false)
  assert.equal(mir.matches(structuredClone(r.product),{...r,key:'different:printing'}),false)
 }
})

test('33 reviewed raw offers retain each literal source condition and unknown shipping',()=>{
 const rows=mir.catalogOffers(approved.map(x=>structuredClone(x.product)),1000)
 assert.equal(rows.length,33);assert.equal(new Set(rows.map(r=>r.key)).size,17)
 assert.deepEqual(rows.map(r=>r.priceMinor),approved.map(r=>r.product.prices.krw))
 for(const r of rows){const ref=approved.find(a=>r.url==='https://mirtcg.com/ko/products/'+a.product.handle);assert(ref);assert.equal(r.country,'KR');assert.equal(r.grade,'raw');assert.equal(r.shippingMinor,null);assert.equal(r.seller,'MIR TCG · '+ref.product.metadata.grade)}
})

test('identity, stock, price and finish changes retract every reviewed offer',()=>{
 for(const r of approved){
  for(const patch of [{inStock:false},{stockQty:0},{prices:{krw:0}}])assert.deepEqual(mir.catalogOffers([{...structuredClone(r.product),...patch}],1000),[])
  for(const [field,value] of Object.entries({serie:'WRONG',number_raw:'999/999',langue:'JP',finish:'masterball',grade:r.product.metadata.grade==='A'?'B':'A',rarity:'WRONG',card_source_id:'wrong',name_ko:'wrong'})){
   const p=structuredClone(r.product);p.metadata[field]=value;assert.deepEqual(mir.catalogOffers([p],1000),[])
  }
 }
 for(const r of approval.excluded)assert(!mir.manifest.products.some(x=>x.product.handle===r.handle))
})
