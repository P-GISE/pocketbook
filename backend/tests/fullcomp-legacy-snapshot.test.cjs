const {test}=require('node:test'),assert=require('node:assert/strict'),mod=require('../lib/fullcomp-expanded-offers'),f=require('./fixtures/fullcomp-legacy.json')
const tag='20261130-strict-legacy-snapshot-v1'
const policy='Shopify.locale = "ja"; Shopify.currency = {"active":"JPY","rate":"1.0"}; Shopify.country = "JP"; ネコポス／送料250円（日本全国一律）税込5,000円以上のお買い上げで送料が無料になります。当店は海外への発送を行っておりません。'
test('394 approved existing connections migrate to durable evidence',()=>{
 assert.equal(mod.keys().length,4935);assert.equal(Object.keys(mod.manifest.collections).length,82)
 assert.equal(mod.manifest.legacySnapshotMigration.review,tag);assert.equal(mod.manifest.legacySnapshotMigration.keys.length,394)
 const refs=Object.values(mod.manifest.collections).flatMap(c=>c.products)
 for(const key of mod.manifest.legacySnapshotMigration.keys){const r=refs.find(r=>r.key===key);assert.equal(r.proof.legacyConnectionMigration,tag);assert.notEqual(r.proof.sourceRarity.toLowerCase(),'no mark')}
})
test('scoped migration preserves source guards',async()=>{
 const a=mod.createProvider({fetchBounded:async()=>{throw Error('source failed')}}),key=mod.manifest.legacySnapshotMigration.keys[0]
 assert.deepEqual(await a.offers({key,country:'KR',grade:'raw'}),[])
 assert.deepEqual(await a.offers({key,country:'JP',grade:'psa-10'}),[])
 assert.deepEqual(await a.offers({key,country:'JP',grade:'raw'}),[])
})
test('approved legacy budget permits fallback while cache finishes',{timeout:100},async()=>{
 let release;const wait=new Promise(r=>{release=r}),key=f.reference.key
 const manifest={version:1,legacySnapshotMigration:{review:tag,keys:[key]},collections:{[f.collection.handle]:{...f.collection,products:[{...f.reference,proof:{legacyConnectionMigration:tag}}]}}}
 const a=mod.createProvider({manifest,lookupBudgetMs:5,clock:()=>1000000,sleep:async()=>{},fetchBounded:async url=>{
  if(url.includes('/pages/')){await wait;return {bytes:Buffer.from(policy)}}
  return {bytes:Buffer.from(url.endsWith('.json')?JSON.stringify({collection:{...f.collection,products_count:1}}):JSON.stringify({products:[f.product]}))}
 }})
 assert.deepEqual(await a.offers({key,country:'JP',grade:'raw'}),[])
 release();await new Promise(r=>setTimeout(r,10));assert.ok((await a.offers({key,country:'JP',grade:'raw'})).length>0)
})
test('unreviewed migration cannot grant budget override',()=>{
 assert.throws(()=>mod.createProvider({manifest:{version:1,collections:{},legacySnapshotMigration:{review:'unknown',keys:['tcgdex:ja:x']}}}),/legacy|migration|review/i)
})
