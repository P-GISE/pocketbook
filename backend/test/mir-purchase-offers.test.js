const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const mir=require('../lib/mir-purchase-offers')
const physicalApproval=require('../lib/mir-physical-approval-20261201.json')
const expectedOffers=physicalApproval.originalProductsCount+physicalApproval.records.length,expectedKeys=physicalApproval.originalKeyCount+physicalApproval.incrementalManifestKeyCount
const addedConditionCount=grade=>physicalApproval.records.filter(r=>r.product.metadata.grade===grade).length
const products=mir.manifest.products.map(x=>structuredClone(x.product))
const page=products=>'<p>'+products.length+'개 제품</p><script type="application/ld+json">'+JSON.stringify({'@type':'ItemList',itemListElement:products.map((p,i)=>({position:i+1,url:'https://mirtcg.com/ko/products/'+p.handle}))})+'</script><script>self.__next_f.push('+JSON.stringify([1,'4d:["$","$L4e",null,'+JSON.stringify({products,locale:'ko'})+']'])+')</script>'
test('original and reviewed physical manifest offers retain literal conditions and unknown shipping',()=>{const rows=mir.catalogOffers(mir.parseCatalog(page(products)),1000);assert.equal(rows.length,expectedOffers);assert.equal(new Set(rows.map(x=>x.key)).size,expectedKeys);const counts={};for(const r of rows){assert.equal(r.shippingMinor,null);counts[r.seller]=(counts[r.seller]||0)+1}assert.deepEqual(counts,{"MIR TCG · A": 1268+addedConditionCount('A'), "MIR TCG · B": 310+addedConditionCount('B'), "MIR TCG · S": 33+addedConditionCount('S'), "MIR TCG · C": 47, "MIR TCG · D": 15})})
for(const [field,value] of Object.entries({langue:'JP',serie:'WRONG',number_raw:'135/999',finish:'Master Ball',rarity:'R',card_source_id:'wrong',grade:'S',name_ko:'wrong',graded:true,card_id:'wrong'}))test('hide changed '+field,()=>{const p=structuredClone(products[0]);p.metadata[field]=value;assert.equal(mir.catalogOffers([p],1000).length,0)})
test('hide sold out/zero price/zero stock',()=>{for(const patch of [{inStock:false},{stockQty:0},{prices:{krw:0}}])assert.equal(mir.catalogOffers([{...products[0],...patch}],1000).length,0)})
test('singleflight, cache expiry, wrong country/grade, failure hides old stock',async()=>{let calls=0,now=1000,fail=false;const provider=mir.createProvider({clock:()=>now,fetchCatalog:async()=>{calls++;if(fail)throw Error('down');return page(products)}});const params={key:mir.manifest.products[0].key,country:'KR',grade:'raw'};assert.deepEqual(await provider.offers({...params,country:'US'}),[]);assert.deepEqual(await provider.offers({...params,grade:'psa10'}),[]);const result=await Promise.all([provider.offers(params),provider.offers(params)]);assert.equal(calls,1);assert.ok(result[0].length);now+=300001;fail=true;assert.deepEqual(await provider.offers(params),[]);assert.equal(calls,2)})
test('partial and schema errors rejected',()=>{assert.throws(()=>mir.parseCatalog(page(products).replace(String(products.length)+'개 제품','1622개 제품')));assert.throws(()=>mir.parseCatalog(page(products).slice(0,-100)));assert.throws(()=>mir.parseCatalog(page([{...products[0],stockQty:null}])));assert.throws(()=>mir.parseCatalog(page([products[0],products[0]])))})
test('partial source never opens DB; insert failure rollback',async()=>{let opens=0;const bad=mir.createProvider({fetchCatalog:async()=>page(products).replace(String(products.length)+'개 제품','1622개 제품'),getPool:()=>{opens++;throw Error('must not open')}});await assert.rejects(bad.refreshOffers(1000));assert.equal(opens,0);const events=[];const c={beginTransaction:async()=>events.push('begin'),execute:async(sql)=>{events.push(sql);if(sql.startsWith('INSERT'))throw Error('failure')},commit:async()=>events.push('commit'),rollback:async()=>events.push('rollback'),release:()=>events.push('release')};const provider=mir.createProvider({fetchCatalog:async()=>page(products),getPool:()=>({getConnection:async()=>c})});await assert.rejects(provider.refreshOffers(1000));assert.ok(events.includes('rollback'));assert.ok(!events.includes('commit'));assert.equal(events.at(-1),'release');assert.ok(!events.some(x=>/market_printings|user_data/.test(x)))})
if(fs.existsSync('/audit/category.html'))test('immutable real whole catalog retains original offers and admits reviewed S10b and S8a products',()=>{
 const ps=mir.parseCatalog(fs.readFileSync('/audit/category.html','utf8')),rows=mir.catalogOffers(ps,1000)
 assert.equal(ps.length,1904)
 const s8a=new Set(physicalApproval.records.slice(43,65).map(r=>'https://mirtcg.com/ko/products/'+r.product.handle))
 assert.equal(rows.filter(r=>!s8a.has(r.url)).length,physicalApproval.previousProductsCount+10)
 assert.equal(rows.filter(r=>s8a.has(r.url)).length,22)
 const reviewed=new Set(physicalApproval.records.slice(33,43).map(r=>'https://mirtcg.com/ko/products/'+r.product.handle))
 assert.equal(rows.filter(r=>reviewed.has(r.url)).length,10)
})

test('reviewed split sets use exact official logos without changing coarse catalog identities',()=>{
 const added=mir.manifest.products.filter(x=>x.official.identityProofKind==='exact_official_id_name_number_denominator_rarity_and_official_set_logo')
 assert.equal(added.length,52);assert.equal(new Set(added.map(x=>x.key)).size,31)
 for(const x of added){const a=x.official,b=x.product.metadata;assert.equal(x.key,'pokemon-korea:ko:'+a.externalId);assert.equal(a.externalId,b.card_source_id);assert.equal(a.name,b.name_ko);assert.equal(a.number+'/'+a.total,b.number_raw);assert.equal(a.rarity,b.rarity);assert.equal(a.officialSetLogoCode.toLowerCase(),b.serie.toLowerCase());assert.match(a.catalogSetCode,/^S(?:5|6|7|10)$/);assert(!b.finish);assert(!a.externalId.endsWith('m'))}
 assert(mir.has('pokemon-korea:ko:BS2021009069'));assert(mir.has('pokemon-korea:ko:BS2022007049'))
 for(const handle of ['single-mir-2026-00004459','single-mir-2026-00000197','single-mir-2026-00004920'])assert(!mir.manifest.products.some(x=>x.product.handle===handle))
})
