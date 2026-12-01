const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),vm=require('node:vm')
const mir=require('../lib/mir-purchase-offers'),approval=require('../lib/mir-physical-approval-20261201.json')
const approved=approval.records,hash=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex')

test('65 physical products cover 38 keys while original and prior release approvals remain immutable',()=>{
 assert.equal(approval.version,4);assert.equal(approval.recordCount,65);assert.equal(approval.keyCount,38)
 assert.equal(approved.length,65);assert.equal(new Set(approved.map(r=>r.key)).size,38)
 assert.equal(mir.manifest.products.length,approval.originalProductsCount+65)
 assert.equal(hash(mir.manifest.products.slice(0,approval.originalProductsCount)),approval.originalProductsSha256)
 assert.equal(hash(mir.manifest.products.slice(0,approval.previousProductsCount)),approval.previousProductsSha256)
 assert.equal(hash(approved.slice(0,5)),approval.previousPhysicalRecordsSha256)
 assert.equal(approval.precedingReleaseProductsCount,1706);assert.equal(approval.precedingReleasePhysicalCount,33)
 assert.equal(hash(mir.manifest.products.slice(0,1706)),approval.precedingReleaseProductsSha256)
 assert.equal(hash(approved.slice(0,33)),approval.precedingReleasePhysicalSha256)
 const originalKeys=new Set(mir.manifest.products.slice(0,approval.originalProductsCount).map(r=>r.key))
 assert.deepEqual([...new Set(approved.map(r=>r.key))].filter(key=>originalKeys.has(key)),approval.existingManifestKeyOverlap)
 assert.equal(approval.incrementalManifestKeyCount,37)
 assert.deepEqual(approval.cohorts.map(r=>[r.recordCount,r.keyCount]),[[5,5],[28,12],[10,9],[22,12]])
 for(const r of approved){assert.deepEqual(mir.manifest.products.find(x=>x.product.id===r.product.id),{key:r.key,product:r.product,official:r.official});assert.equal(r.physicalEvidence.shippingMinor,null)}
})

test('every reviewed source photo is bound even when the remaining metadata still matches',()=>{
 for(const r of approved){
  assert.equal(mir.matches(structuredClone(r.product),r),true)
  const p=structuredClone(r.product);p.images[0]+='?different-copy';p.physicalReviewed=false
  assert.equal(mir.matches(p,r),false)
  assert.equal(mir.matches({...r.product,images:undefined},r),false)
  if(r.product.images.length>1)assert.equal(mir.matches({...r.product,images:[...r.product.images].reverse()},r),false)
  assert.equal(mir.matches({...r.product,images:[...r.product.images,r.product.images[0]]},r),false)
  assert.equal(mir.matches(structuredClone(r.product),{...r,key:'different:printing'}),false)
 }
})

test('65 reviewed raw offers retain each literal source condition and unknown shipping',()=>{
 const rows=mir.catalogOffers(approved.map(x=>structuredClone(x.product)),1000)
 assert.equal(rows.length,65);assert.equal(new Set(rows.map(r=>r.key)).size,38)
 assert.deepEqual(rows.map(r=>r.priceMinor),approved.map(r=>r.product.prices.krw))
 for(const r of rows){const ref=approved.find(a=>r.url==='https://mirtcg.com/ko/products/'+a.product.handle);assert(ref);assert.equal(r.country,'KR');assert.equal(r.grade,'raw');assert.equal(r.shippingMinor,null);assert.equal(r.seller,'MIR TCG · '+ref.product.metadata.grade)}
})

test('finite S10b R cohort keeps literal holo printing, stock state and all three seller conditions',()=>{
 const cohort=approved.slice(33,43)
 assert.equal(cohort.length,10);assert.equal(new Set(cohort.map(r=>r.key)).size,9)
 assert.deepEqual(cohort.map(r=>r.product.images.length),[1,1,1,2,2,2,2,2,2,2])
 assert.deepEqual(cohort.map(r=>r.product.metadata.grade),['A','S','A','B','A','B','B','B','B','A'])
 for(const r of cohort){const e=r.physicalEvidence,m=r.product.metadata
  assert.equal(m.serie,'S10b');assert.equal(m.rarity,'R');assert.equal(m.finish,'');assert.equal(e.printedRarity,'R');assert.equal(e.printedDenominator,'071')
  assert.equal(e.manualReview.review,'s10b-r-holo-finite-20261201b');assert.equal(r.official.identityProofKind,'physical_source_photo_and_exact_official_page_and_image')
  assert.equal(r.key,'pokemon-korea:ko:'+r.official.externalId);assert.equal(r.official.number+'/'+r.official.total,m.number_raw)
 }
})

test('missing, substituted or partially bound finite photo approval cannot load',()=>{
 const source=fs.readFileSync(require.resolve('../lib/mir-purchase-offers'),'utf8')
 const load=a=>vm.runInNewContext(source,{module:{exports:{}},require:id=>id==='./mir-physical-approval-20261201.json'?a:id==='./mir-purchase-map.json'?mir.manifest:require(id)})
 for(const mutate of [a=>a.version=3,a=>a.records.pop(),a=>a.records[33].key+='m',a=>a.records[33].physicalEvidence.sourceImageUrls=[],a=>a.records[33].physicalEvidence.sourceImageUrls.push('https://api.mirtcg.com/static/other.jpg'),a=>a.records[33].physicalEvidence.sourcePhotoSha256='',a=>a.records[34]=structuredClone(a.records[33])]){
  const a=structuredClone(approval);mutate(a);assert.throws(()=>load(a),/MIR.*approval/)
 }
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
