const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const api=require('../lib/foilcity-expanded-offers'),map=require('../lib/foilcity-expanded-map.json')
const approved=require('./fixtures/foilcity-reviewed-map-67.json')
test('complete catalogue expansion preserves all67 approved identities and adds only two reviewed English holo printings',()=>{
 assert.deepEqual(map.references.slice(0,67),approved.references)
 assert.deepEqual(map.references.slice(67,69).map(r=>r.catalogKey),['tcgdex:en:me06-136','tcgdex:en:me06-111'])
 for(const r of map.references.slice(67,69)){
  assert.equal(api.validRef(r),true);assert.equal(r.languageProof.printedLanguageMark,'DLR EN')
  const html=fs.readFileSync(__dirname+'/fixtures/foilcity-'+r.productId+'.html','utf8')
  const [row]=api.parseProduct(r,html,Date.now())
  assert.equal(row.priceMinor,r.productId===14378?12070:1955)
  assert.equal(row.basePriceMinor,r.productId===14378?14200:2300)
  assert.equal(row.shippingMinor,1200);assert.equal(row.stock,1);assert.equal(row.grade,'raw');assert.equal(row.finish,'h')
  for(const patch of [{language:'ja'},{finish:'n'},{finish:'r'},{printedNumber:'999'}])assert.equal(api.validRef({...r,...patch}),false)
  assert.throws(()=>api.parseProduct(r,html.replaceAll('Delta Reign','Other Set'),Date.now()))
 }
})
test('all219 additional purchase references retain independent source and canonical artwork approval',()=>{
 const added=map.references.slice(69,288)
 assert.equal(added.length,219);assert.equal(new Set(added.map(r=>r.catalogKey)).size,219)
 for(const r of added){
  assert.equal(r.finish,'h');assert.equal(r.language,'en')
  assert.equal(r.independentVisualReview.verdict,'PASS_IDENTITY')
  assert.equal(r.canonicalArtworkReview.verdict,'PASS_ARTWORK')
  assert.equal(r.languageProof.imageSha256,r.canonicalArtworkReview.sourceImageSha256)
  assert(!r.sourceTitle.includes('(JP)'))
 }
 for(const key of ['tcgdex:en:sv04-194','tcgdex:en:pop2-12','tcgdex:en:pop2-16','tcgdex:en:pop2-7'])assert(!added.some(r=>r.catalogKey===key))
})
