const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const api=require('../lib/foilcity-expanded-offers'),refs=[...require('./fixtures/foilcity-curly-four.json'),require('./fixtures/foilcity-curly-az.json')]
test('only five explicitly reviewed curly names and frozen source images accept exact NM offers',()=>{
 assert.deepEqual(refs.map(r=>r.catalogKey),['tcgdex:en:me02.5-237','tcgdex:en:me02.5-239','tcgdex:en:me02.5-249','tcgdex:en:me02.5-286','tcgdex:en:me04-120'])
 for(const ref of refs){
  assert.equal(api.validRef(ref),true)
  const html=fs.readFileSync(__dirname+'/fixtures/foilcity-'+ref.productId+'.html','utf8')
  assert.equal(api.parseProduct(ref,html,Date.now()).length,1)
  for(const patch of [{catalogKey:'tcgdex:en:me02.5-238'},{printedTotal:'218'},{finish:'n'},{language:'ja'}])assert.equal(api.validRef({...ref,...patch}),false)
  const image='0'.repeat(64)
  assert.equal(api.validRef({...ref,languageProof:{...ref.languageProof,imageSha256:image},literalTypographyReview:{...ref.literalTypographyReview,imageSha256:image}}),false)
  assert.equal(api.validRef({...ref,literalTypographyReview:undefined,languageProof:{...ref.languageProof,printedName:ref.name}}),false)
  const fraction='0'+ref.printedNumber+'/'+ref.printedTotal
  assert.equal(api.validRef({...ref,printedNumber:'0'+ref.printedNumber,languageProof:{...ref.languageProof,printedCollectorNumber:fraction},literalTypographyReview:{...ref.literalTypographyReview,printedNumber:fraction,catalogNumber:fraction}}),false)
  const variant={...ref.primary.variantEntries[0],size:'jumbo',propertyKeys:['type','size']}
  assert.equal(api.validRef({...ref,primary:{...ref.primary,variantEntries:[variant]}}),false)
 }
})
test('curly cohort remains raw Canada only and never fetches for another country or grade',async()=>{
 let requests=0
 const provider=api.createProvider({manifest:{...api.manifest,references:refs},fetchBounded:async()=>{requests++;throw Error('unexpected source request')}})
 for(const ref of refs)for(const patch of [{country:'KR'},{country:'US'},{grade:'psa-10'}])assert.deepEqual(await provider.offers({key:ref.catalogKey,country:'CA',grade:'raw',...patch}),[])
 assert.equal(requests,0)
})
