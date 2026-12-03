const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto')
const api=require('../lib/foilcity-expanded-offers'),map=require('../lib/foilcity-expanded-map.json')
const expected=[
 ['30th-133',13166,425,2],['30th-136',8283,255,2],['30th-145',10573,340,1],
 ['g1-17',9593,1870,1],['g1-18',9590,3825,1],['sm10-1',5924,1785,1],['sm10-120',5927,4080,1],
 ['sm10-130',12294,10030,1],['sm10-20',13246,7140,1],['sm10-61',10160,2720,1],['sm10-82',5942,3910,1],
 ['sm12-158',5920,1530,2],['sm12-210',13486,5015,1],['sm12-22',5930,4930,1],['sm4-74',12558,510,1],
 ['sm7.5-65',11463,4250,1],['sm8-130',10124,425,1],['sm9-1',8587,7055,1],['sm9-53',10157,46750,1],
 ['xy11-78',8716,680,1],['xy12-104',14105,1190,1],['xy9-122',13477,6290,1]
]
const keys=expected.map(([id])=>'tcgdex:en:'+id)
const refs=()=>{const rows=keys.map(key=>map.references.find(r=>r.catalogKey===key));assert.equal(rows.filter(Boolean).length,22,'22 independently reviewed printings must be mapped');return rows}
const fixture=r=>fs.readFileSync(__dirname+'/fixtures/foilcity-'+r.productId+'.html','utf8')
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex')

test('accepts the 22 exact reviewed printings while preserving the first 300 references',()=>{
 // Given the reviewed cohort and the previously released references.
 const rows=refs()
 // When each exact identity passes the provider trust boundary.
 const accepted=rows.map(api.validRef)
 // Then the finite cohort is accepted and the prior approval values are unchanged.
 assert.deepEqual(accepted,Array(22).fill(true))
 assert.equal(sha(map.references.slice(0,300)),'52f9c7e4ebeefe57b532c364c5af19d7b89aa4bc0d16e76d7cace2c2a1e2cc99')
 assert.deepEqual(map.references.slice(300,322).map(r=>r.catalogKey),keys)
 for(const r of rows.slice(0,3))assert.equal(r.primary.variantEntries[0].stampLiteral,'["30th-anniversary"]')
 for(const r of rows.slice(3))assert.deepEqual(r.primary.variantEntries,[])
})

test('rejects altered printing evidence, URL, condition and unsupported adjacent identities',()=>{
 // Given exact reviewed references with one identity fact changed.
 for(const original of refs())for(const mutate of [
  r=>{delete r.finitePrintingReview},r=>{r.finitePrintingReview.stamp='1st-edition'},
  r=>{r.finitePrintingReview.officialImage.sha256='0'.repeat(64)},r=>{r.finitePrintingReview.officialImage.url='https://example.com/other.png'},
  r=>{r.languageProof.imageSha256='0'.repeat(64)},r=>{r.languageProof.imageUrl+='.other'},
  r=>{r.language='ja'},r=>{r.finish='r'},r=>{r.finish='n'},r=>{r.setCode='other'},
  r=>{r.catalogKey+='x';r.primary.id+='x'},r=>{r.primary.variantEntries=[{type:'reverse'}]},
  r=>{r.printedNumber='999'},r=>{r.printedTotal='999'},r=>{r.languageProof.printedCollectorNumber='1/999'},
  r=>{r.sourceURL='https://foilcitycards.com/products/other/'},r=>{r.sourceURL='https://example.com/products/other/'},
  r=>{r.productId++},r=>{r.condition='LP - Lightly Played'},r=>{r.conditionId++},
  r=>{r.primary.sourceSha256='0'.repeat(64)},r=>{r.primary.set.sha256='0'.repeat(64)}
 ]){
  const changed=structuredClone(original);mutate(changed)
  // When the changed identity is validated, then it fails closed.
  assert.equal(api.validRef(changed),false,original.catalogKey)
 }
})

test('replays exact NM CAD sale prices and stock from captured public source excerpts',()=>{
 // Given source excerpts and amounts observed independently on the merchant pages.
 for(const [i,r] of refs().entries()){
  // When the real parser reads each captured page.
  const rows=api.parseProduct(r,fixture(r),1000000)
  // Then the offer keeps the reviewed identity, CAD price, quantity and published shipping.
  assert.equal(rows.length,1);const row=rows[0]
  assert.equal(row.key,keys[i]);assert.equal(row.productId,expected[i][1]);assert.equal(row.priceMinor,expected[i][2]);assert.equal(row.stock,expected[i][3])
  assert.equal(row.shippingMinor,i===18?0:1200);assert.equal(row.currency,'CAD');assert.equal(row.finish,'h');assert.equal(row.grade,'raw')
  assert.equal(row.url,r.sourceURL);assert.equal(row.taxInclusiveTotalVerified,false)
 }
})

test('rejects source identity, price, condition and quantity drift and omits sold-out offers',()=>{
 // Given a captured source page with one material fact changed.
 for(const r of refs()){
  const html=fixture(r)
  for(const changed of [
   html.replace(/(<h5[^>]*>).*?(<\/h5>)/s,'$1Wrong printing$2'),
   html.replace(r.languageProof.imageUrl.replace('https://foilcitycards.com',''),'/wrong.jpg'),
   html.replace(/data-price="/g,'data-price="9'),html.replace(/"ref_value":"nm"/g,'"ref_value":"lp"'),
   html.replace(/(<dt>Set<\/dt>\s*<dd>).*?(<\/dd>)/,'$1Other set$2'),
   html.replace(/"stock":\d+/g,'"stock":-1'),html.replace(/data-stock="/g,'data-stock="9')
  ]){
   assert.notEqual(changed,html)
   // When the real parser encounters drift, then no mismatched offer is admitted.
   assert.throws(()=>api.parseProduct(r,changed,1000000))
  }
  const sold=html.replace(/"stock":\d+/g,'"stock":0').replace(/data-stock="\d+"/g,'data-stock="0"')
  assert.deepEqual(api.parseProduct(r,sold,1000000),[])
 }
})
