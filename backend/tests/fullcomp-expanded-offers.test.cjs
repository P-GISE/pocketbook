const {test}=require('node:test'),assert=require('node:assert/strict')
let mod={};try{mod=require('../lib/fullcomp-expanded-offers')}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e}
const fixture=require('./fixtures/fullcomp-expanded.json')
const clone=x=>structuredClone(x),now=1000000
const policy='Shopify.locale = "ja"; Shopify.currency = {"active":"JPY","rate":"1.0"}; Shopify.country = "JP"; ネコポス／送料250円（日本全国一律）税込5,000円以上のお買い上げで送料が無料になります。当店は海外への発送を行っておりません。'
function smallManifest(){return {version:1,officialSourceCommit:'f4c5c759a18d154fba6de71d96c49a56eac73602',collections:{[fixture.collection.handle]:{...fixture.collection,products:clone(fixture.references)}}}}
function provider(options={}){
 let calls=[]
 const fetchBounded=async url=>{calls.push(url);const value=url.includes('/pages/')?policy:url.endsWith('.json')?JSON.stringify({collection:fixture.collection}):JSON.stringify({products:fixture.products});return {bytes:Buffer.from(value)}}
 return {api:mod.createProvider({manifest:smallManifest(),clock:()=>now,sleep:async()=>{},fetchBounded,...options}),calls}
}
test('pinned map has4935 verified cards82 collections and no reverse or unknown proof',()=>{
 assert.equal(typeof mod.createProvider,'function')
 assert.equal(mod.keys().length,4935);assert.equal(Object.keys(mod.manifest.collections).length,82)
 for(const c of Object.values(mod.manifest.collections))for(const r of c.products){
  assert.ok(['n','h'].includes(r.finish));assert.equal(r.proof.finishProof,'source_rarity_and_exact_primary_rarity_plus_single_undecorated_literal_finish')
 }
})
test('policy requires JPY Japan and current domestic250/free5000 terms',()=>{
 assert.ok(mod.validatePolicy(policy))
 for(const changed of [policy.replace('250円','300円'),policy.replace('5,000円','6,000円'),policy.replace('"JPY"','"USD"'),policy.replace('海外への発送を行っておりません','海外発送可能')])assert.throws(()=>mod.validatePolicy(changed))
})
test('raw JP keyed requests singleflight, guards and condition-aware totals',async()=>{
 const {api,calls}=provider(),key=fixture.references[0].key
 for(const params of [{key,country:'US',grade:'raw'},{key,country:'JP',grade:'psa-10'},{key:'tcgdex:ja:unknown',country:'JP',grade:'raw'}])assert.deepEqual(await api.offers(params),[])
 assert.equal(calls.length,0)
 const [a,b]=await Promise.all([api.offers({key,country:'JP',grade:'raw'}),api.offers({key,country:'JP',grade:'raw'})])
 assert.deepEqual(a,b);assert.ok(a.length>0);assert.equal(calls.length,3)
 for(const r of a){assert.equal(r.currency,'JPY');assert.equal(r.shippingMinor,r.priceMinor>=5000?0:250);assert.ok(['Fullcomp · 中古A','Fullcomp · 中古B'].includes(r.seller))}
})
test('source identity, soldout and zero price removed; safe integer and unknown IDs rejected',()=>{
 const reference=fixture.references[0],collection=smallManifest().collections[fixture.collection.handle],p=clone(fixture.products[0])
 assert.ok(mod.collectionOffers(collection,[p],now).length>0)
 for(const patch of [{title:p.title+'changed'},{handle:'wrong'},{id:1},{variants:p.variants.map(v=>({...v,available:false}))},{variants:p.variants.map(v=>({...v,price:'0'}))},{variants:p.variants.map(v=>({...v,id:v.id+123}))}])assert.deepEqual(mod.collectionOffers(collection,[{...p,...patch}],now),[])
 const p4999={...p,variants:p.variants.map(v=>({...v,available:true,price:'4999'}))}
 assert.equal(mod.collectionOffers(collection,[p4999],now)[0].shippingMinor,250)
 assert.equal(mod.collectionOffers(collection,[{...p4999,variants:p4999.variants.map(v=>({...v,price:'5000'}))}],now)[0].shippingMinor,0)
})
test('partial pages and duplicate products fail closed and preserve old DB snapshot',async()=>{
 let opens=0
 const {api}=provider({getPool:()=>{opens++;throw Error('No writes allowed')},fetchBounded:async url=>({bytes:Buffer.from(url.includes('/pages/')?policy:url.endsWith('.json')?JSON.stringify({collection:{...fixture.collection,products_count:3}}):JSON.stringify({products:fixture.products}))})})
 await assert.rejects(()=>api.refreshOffers(now),/Incomplete/)
 assert.equal(opens,0)
})
test('policy failure leaves no price offer',async()=>{
 const {api}=provider({fetchBounded:async()=>({bytes:Buffer.from('policy changed')})})
 assert.deepEqual(await api.offers({key:fixture.references[0].key,country:'JP',grade:'raw'}),[])
})
test('atomic replacement rollback and source-only zero withdrawal marker',async()=>{
 for(const fail of [false,true]){
  const log=[],connection={beginTransaction:async()=>log.push('begin'),execute:async(sql,args)=>{log.push(sql);if(fail&&sql.startsWith('INSERT INTO market_fullcomp_purchase_offers'))throw Error('insert failure');return [[]]},commit:async()=>log.push('commit'),rollback:async()=>log.push('rollback'),release:()=>log.push('release')}
  const {api}=provider({getPool:()=>({getConnection:async()=>connection})})
  if(fail){await assert.rejects(()=>api.refreshOffers(now));assert.ok(log.includes('rollback'));assert.ok(!log.includes('commit'))}
  else{await api.refreshOffers(now);assert.ok(log.includes('commit'));assert.ok(log.some(x=>x.includes('market_fullcomp_refresh_state')))}
  assert.ok(!log.some(x=>/market_public_buylist_references|market_public_purchase_offers|market_printings/.test(x)))
 }
})

test('complete250+1 pagination reads last mapped printing and caches only offers',async()=>{
 let calls=0
 const c={...fixture.collection,products_count:251},products=[fixture.products[0],...Array.from({length:249},(_,i)=>({id:i+1,variants:[]})),fixture.products[1]]
 const {api}=provider({fetchBounded:async url=>{calls++;return {bytes:Buffer.from(url.includes('/pages/')?policy:url.endsWith('.json')?JSON.stringify({collection:c}):JSON.stringify({products:products.slice((Number(new URL(url).searchParams.get('page'))-1)*250,Number(new URL(url).searchParams.get('page'))*250)}))}}})
 const rows=await api.offers({key:fixture.references[1].key,country:'JP',grade:'raw'})
 assert.ok(rows.length>0);assert.equal(calls,4)
 await api.offers({key:fixture.references[0].key,country:'JP',grade:'raw'});assert.equal(calls,4)
})
test('duplicate public pagination IDs are rejected',async()=>{
 const {api}=provider({fetchBounded:async url=>({bytes:Buffer.from(url.includes('/pages/')?policy:url.endsWith('.json')?JSON.stringify({collection:fixture.collection}):JSON.stringify({products:[fixture.products[0],fixture.products[0]]}))})})
 await assert.rejects(()=>api.refreshOffers(now),/Duplicate/)
})
test('all stock withdrawn commits empty replacement plus durable zero marker',async()=>{
 const logs=[],c={beginTransaction:async()=>{},execute:async(sql,args)=>{logs.push({sql,args});return [[]]},commit:async()=>logs.push({sql:'commit'}),rollback:async()=>logs.push({sql:'rollback'}),release:()=>{}}
 const {api}=provider({getPool:()=>({getConnection:async()=>c}),fetchBounded:async url=>({bytes:Buffer.from(url.includes('/pages/')?policy:url.endsWith('.json')?JSON.stringify({collection:fixture.collection}):JSON.stringify({products:fixture.products.map(p=>({...p,variants:p.variants.map(v=>({...v,available:false}))}))}))})})
 const r=await api.refreshOffers(now)
 assert.equal(r.rows,0);assert.equal(r.replaced,true)
 assert.ok(logs.some(x=>x.sql.startsWith('DELETE FROM market_fullcomp_purchase_offers')))
 assert.ok(logs.some(x=>x.sql.startsWith('INSERT INTO market_fullcomp_refresh_state')))
 assert.ok(!logs.some(x=>x.sql.startsWith('INSERT INTO market_fullcomp_purchase_offers')))
 assert.ok(logs.some(x=>x.sql==='commit'))
})
