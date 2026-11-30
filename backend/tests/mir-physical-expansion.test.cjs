const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const mir=require('../lib/mir-purchase-offers'),approval=require('../lib/mir-physical-approval-20261201.json')
const approved=approval.records

test('five MC physical printings extend the immutable original MIR manifest',()=>{
 const prior=mir.manifest.products.slice(0,approval.originalProductsCount)
 assert.equal(crypto.createHash('sha256').update(JSON.stringify(prior)).digest('hex'),approval.originalProductsSha256)
 assert.equal(approved.length,5);assert.equal(mir.manifest.products.length,approval.originalProductsCount+5)
 for(const r of approved){assert.deepEqual(mir.manifest.products.find(x=>x.product.id===r.product.id),{key:r.key,product:r.product,official:r.official});assert.equal(r.product.metadata.serie,'MC');assert.equal(r.physicalEvidence.shippingMinor,null)}
})

test('a reviewed source photo cannot drift while metadata still matches',()=>{
 const r=approved[0],p=structuredClone(r.product)
 assert.equal(mir.matches(p,r),true)
 p.images[0]=p.images[0]+'?different-copy'
 assert.equal(mir.matches(p,r),false)
 assert.equal(mir.matches({...r.product,images:undefined},r),false)
 assert.equal(mir.matches({...r.product,images:[...r.product.images].reverse()},r),false)
})

test('five reviewed raw offers retain literal source condition and unknown shipping',()=>{
 const rows=mir.catalogOffers(approved.map(x=>structuredClone(x.product)),1000)
 assert.equal(rows.length,5);assert.deepEqual(rows.map(r=>r.priceMinor),approved.map(r=>r.product.prices.krw))
 for(const r of rows){assert.equal(r.country,'KR');assert.equal(r.grade,'raw');assert.equal(r.shippingMinor,null);assert.equal(r.seller,'MIR TCG · '+approved.find(a=>a.key===r.key).product.metadata.grade);assert.match(r.url,/^https:\/\/mirtcg\.com\/ko\/products\/single-mir-/)}
})

test('identity, stock, price and finish changes retract reviewed offers',()=>{
 for(const r of approved){
  for(const patch of [{inStock:false},{stockQty:0},{prices:{krw:0}}])assert.deepEqual(mir.catalogOffers([{...structuredClone(r.product),...patch}],1000),[])
  for(const [field,value] of Object.entries({serie:'M2a',number_raw:'101/193',langue:'JP',finish:'masterball',grade:'S',rarity:'RR',card_source_id:'wrong'})){
   const p=structuredClone(r.product);p.metadata[field]=value;assert.deepEqual(mir.catalogOffers([p],1000),[])
  }
 }
 for(const r of approval.excluded)assert(!mir.manifest.products.some(x=>x.product.handle===r.handle))
})

