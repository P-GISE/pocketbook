const {test}=require('node:test'),assert=require('node:assert/strict')
const manifest=require('../lib/fullcomp-expanded-map.json'),provider=require('../lib/fullcomp-expanded-offers')
const aliases=['SM1p','SM2p','SM3p','SM4p','SM5p']
test('51 per-card verified internal/printed aliases added without guessing other prefixes',()=>{
 const refs=Object.values(manifest.collections).flatMap(c=>c.products)
 const newRefs=refs.filter(r=>aliases.some(code=>r.key.startsWith('tcgdex:ja:'+code+'-')))
 assert.equal(newRefs.length,51);assert.equal(provider.keys().length,4935)
 for(const r of newRefs){const p=r.proof.explicitInternalIdAlias
  assert.ok(aliases.includes(p.catalogInternalSetId));assert.equal(p.printedSetCode,p.catalogInternalSetId.slice(0,-1)+'+')
  assert.equal(p.canonicalCardId,r.key.slice('tcgdex:ja:'.length));assert.equal(p.notGenericPrefixReplacement,true)
  assert.match(p.manufacturerProductUrl,/^https:\/\/www.pokemon-card.com\/products\/sm\/sm[1-5]p[.]html$/)
  assert.equal(p.manufacturerPrintedCodeVerified,true);assert.ok(['n','h'].includes(r.finish))
 }
 assert.equal(refs.some(r=>r.proof.explicitInternalIdAlias?.catalogInternalSetId==='SM6p'),false)
})
