const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const api=require('../lib/mir-purchase-offers'),approval=require('../lib/mir-physical-approval-20261201.json'),fixture=require('./fixtures/mir-s8a-reviewed-20261202.json')
const refs=fixture.references,hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex')

test('22 photographed Korean S8a products yield 12 raw purchase keys with literal A/B conditions',()=>{
 const rows=api.catalogOffers(refs.map(r=>structuredClone(r.product)),1000)
 assert.equal(rows.length,22);assert.equal(new Set(rows.map(r=>r.key)).size,12)
 for(const row of rows){const ref=refs.find(r=>row.url==='https://mirtcg.com/ko/products/'+r.product.handle);assert(ref);assert.equal(row.key,ref.key);assert.equal(row.priceMinor,ref.product.prices.krw);assert.equal(row.shippingMinor,null);assert.equal(row.grade,'raw');assert.equal(row.country,'KR');assert.equal(row.seller,'MIR TCG · '+ref.product.metadata.grade)}
})

test('source image changes cannot retain a S8a offer under unchanged text metadata',()=>{
 for(const ref of refs){const p=structuredClone(ref.product);assert.equal(api.matches(p,ref),true);p.images[0]+='?other-photo';assert.equal(api.matches(p,ref),false);assert.deepEqual(api.catalogOffers([p],1000),[])}
})

test('S8a finite proof preserves the prior 1716 products and all 43 physical approvals',()=>{
 assert.equal(hash(api.manifest.products.slice(0,fixture.priorProductCount)),fixture.priorProductsSha256)
 assert.equal(hash(approval.records.slice(0,fixture.priorPhysicalRecordCount)),fixture.priorPhysicalRecordsSha256)
 const rows=approval.records.filter(r=>refs.some(ref=>ref.product.id===r.product.id));assert.equal(rows.length,22)
 for(const row of rows){const m=row.product.metadata,e=row.physicalEvidence;assert.equal(m.serie,'S8a');assert.equal(m.langue,'KR');assert.equal(m.rarity,'');assert.equal(m.finish,'');assert.equal(row.official.rarity,'');assert.equal(e.printedDenominator,'028');assert.equal(e.printedAnniversaryMark,'25th');assert.equal(e.manualReview.review,'s8a-25th-commemorative-foil-finite-20261202');assert.equal(e.shippingMinor,null);assert.equal(e.sourcePhotoSha256,row.official.physicalPhotoSha256)}
})

test('stock withdrawal, language, denominator and finish changes remove every new S8a offer',()=>{
 for(const ref of refs){for(const patch of [{inStock:false},{stockQty:0},{prices:{krw:0}}])assert.deepEqual(api.catalogOffers([{...structuredClone(ref.product),...patch}],1000),[])
  for(const [field,value] of Object.entries({langue:'JP',serie:'S8b',number_raw:'001/025',finish:'mirror',name_ko:'wrong',rarity:'R',card_source_id:'wrong'})){const p=structuredClone(ref.product);p.metadata[field]=value;assert.deepEqual(api.catalogOffers([p],1000),[])}
 }
})
