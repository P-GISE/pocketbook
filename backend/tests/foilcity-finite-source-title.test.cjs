const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const api=require('../lib/foilcity-expanded-offers'),refs=require('./fixtures/foilcity-source-title-two.json')
test('two observed source-title exceptions bind literal title, product, image and printed fraction only',()=>{
 assert.deepEqual(refs.map(r=>r.catalogKey),['tcgdex:en:swsh7-169','tcgdex:en:sv08.5-159'])
 for(const ref of refs){
  assert.equal(api.validRef(ref),true)
  assert.equal(api.parseProduct(ref,fs.readFileSync(__dirname+'/fixtures/foilcity-'+ref.productId+'.html','utf8'),Date.now()).length,1)
  for(const patch of [{literalSourceTitleReview:undefined},{sourceTitle:'Other title'},{sourceURL:'https://foilcitycards.com/products/other-printing/'},{productId:99999},{setName:'Other Set'},{catalogKey:'tcgdex:en:swsh7-170'}])assert.equal(api.validRef({...ref,...patch}),false)
  const sha='0'.repeat(64)
  assert.equal(api.validRef({...ref,languageProof:{...ref.languageProof,imageSha256:sha},literalSourceTitleReview:{...ref.literalSourceTitleReview,imageSha256:sha}}),false)
  const fraction='0'+ref.printedNumber+'/'+ref.printedTotal
  assert.equal(api.validRef({...ref,printedNumber:'0'+ref.printedNumber,languageProof:{...ref.languageProof,printedCollectorNumber:fraction},literalSourceTitleReview:{...ref.literalSourceTitleReview,printedNumber:fraction}}),false)
 }
})
test('source title exceptions preserve raw-Canada and physical variant guards',async()=>{
 let requests=0
 const p=api.createProvider({manifest:{...api.manifest,references:refs},fetchBounded:async()=>{requests++;throw Error('unexpected fetch')}})
 for(const ref of refs){
  for(const patch of [{country:'US'},{country:'KR'},{grade:'psa-10'}])assert.deepEqual(await p.offers({key:ref.catalogKey,country:'CA',grade:'raw',...patch}),[])
  for(const extra of [{size:'jumbo'},{stampLiteral:'staff'},{foilLiteral:'cosmos'},{subtypeLiteral:'other'}])assert.equal(api.validRef({...ref,primary:{...ref.primary,variantEntries:[{...ref.primary.variantEntries[0],...extra}]}}),false)
 }
 assert.equal(requests,0)
})
