const {test}=require('node:test'),assert=require('node:assert/strict'),mod=require('../lib/fullcomp-expanded-offers'),f=require('./fixtures/fullcomp-count-mode.json')
const now=1000000,clone=x=>structuredClone(x)
const policy='Shopify.locale = "ja"; Shopify.currency = {"active":"JPY","rate":"1.0"}; Shopify.country = "JP"; ネコポス／送料250円（日本全国一律）税込5,000円以上のお買い上げで送料が無料になります。当店は海外への発送を行っておりません。'
const mode={completenessMode:'pinned-product-coverage',countModeProof:{review:'20261130-pinned-product-evidence-v1',declaredCountMeaning:'unresolved',sourceSha256:'a'.repeat(64)}}
function manifest(enabled=true){return {version:1,collections:{[f.collection.handle]:{...f.collection,...(enabled?mode:{}),products:[clone(f.reference)]}}}}
function group(stock='InStock',currency='JPY'){return '<script type="application/ld+json">'+JSON.stringify({'@type':'ProductGroup',name:f.reference.title,hasVariant:f.reference.variantIds.map(v=>({name:f.reference.title+' - '+v.condition,offers:{url:'https://shopping.fullcomp.jp/products/'+f.reference.handle+'?variant='+v.id,price:f.product.variants.find(x=>x.id===v.id).price,priceCurrency:currency,availability:'http://schema.org/'+stock}}))})+'</script>'}
function make({enabled=true,missing=false,directStock='InStock',directError=null,currency='JPY',fetchOverride}={}){
 const calls=[];let opens=0
 const fetchBounded=async url=>{
  calls.push(url)
  if(fetchOverride)return fetchOverride(url)
  if(url.includes('/pages/'))return {bytes:Buffer.from(policy)}
  if(url.includes('/collections/')&&url.endsWith('.json'))return {bytes:Buffer.from(JSON.stringify({collection:{...f.collection,products_count:3}}))}
  if(url.includes('/collections/'))return {bytes:Buffer.from(JSON.stringify({products:missing?[]:[f.product]}))}
  if(directError)throw Object.assign(Error('direct unavailable'),{upstreamStatus:directError})
  if(url.endsWith('.json'))return {bytes:Buffer.from(JSON.stringify({product:{...f.product,variants:f.product.variants.map(v=>({...v,price_currency:currency}))}}))}
  return {bytes:Buffer.from(group(directStock,currency))}
 }
 const api=mod.createProvider({manifest:manifest(enabled),clock:()=>now,sleep:async()=>{},fetchBounded,getPool:()=>{opens++;throw Error('DB must not open')}})
 return {api,calls,getOpens:()=>opens}
}
const params={key:f.reference.key,country:'JP',grade:'raw'}
test('approved scoped count mismatch accepts exact pinned positive SKU while strict path still rejects',async()=>{
 const a=make();assert.ok((await a.api.offers(params)).length>0);assert.equal(a.calls.length,3)
 const b=make({enabled:false});await assert.rejects(()=>b.api.refreshOffers(now),/Incomplete/)
})
test('missing pinned SKU must pass public JSON plus HTML JPY stock proof',async()=>{
 const a=make({missing:true}),rows=await a.api.offers(params)
 assert.ok(rows.length>0);assert.equal(a.calls.length,5)
 assert.ok(rows.every(r=>r.currency==='JPY'&&r.priceMinor===Number(f.product.variants.find(v=>v.id===r.variantId).price)))
})
for(const option of [{missing:true,directStock:'OutOfStock'},{missing:true,directError:404}])test('explicit withdrawal produces no current quote '+JSON.stringify(option),async()=>{
 const a=make(option);assert.deepEqual(await a.api.offers(params),[]);assert.equal(a.calls.length,5)
})
for(const directError of [403,408,500])test('ambiguous missing SKU does not authorize replacement '+directError,async()=>{
 const a=make({missing:true,directError});await assert.rejects(()=>a.api.refreshOffers(now));assert.equal(a.getOpens(),0)
})
test('cross-currency and unknown stock are failures not assumed withdrawal',async()=>{
 for(const option of [{missing:true,currency:'USD'},{missing:true,directStock:'PreOrder'}]){
  const a=make(option);await assert.rejects(()=>a.api.refreshOffers(now));assert.equal(a.getOpens(),0)
 }
})
test('JSON availability absent never replaces required HTML stock evidence',async()=>{
 const a=make({missing:true,fetchOverride:async url=>({bytes:Buffer.from(url.includes('/pages/')?policy:url.includes('/collections/')&&url.endsWith('.json')?JSON.stringify({collection:f.collection}):url.includes('/collections/')?JSON.stringify({products:[]}):url.endsWith('.json')?JSON.stringify({product:{...f.product,variants:f.product.variants.map(v=>({...v,price_currency:'JPY'}))}}):'<html>no stock proof</html>')})})
 await assert.rejects(()=>a.api.refreshOffers(now));assert.equal(a.getOpens(),0)
})
test('unreviewed collection cannot opt out of declared count guard',()=>{
 const m=manifest(),c=m.collections[f.collection.handle];m.collections={p_m1s:{...c,handle:'p_m1s'}}
 assert.throws(()=>mod.createProvider({manifest:m}),/count|review|scope/i)
})
test('duplicate paginated products never count as pinned coverage',async()=>{
 const a=make({fetchOverride:async url=>({bytes:Buffer.from(url.includes('/pages/')?policy:url.endsWith('.json')?JSON.stringify({collection:f.collection}):JSON.stringify({products:[f.product,f.product]}))})})
 await assert.rejects(()=>a.api.refreshOffers(now),/Duplicate/);assert.equal(a.getOpens(),0)
})

test('bounded public pagination never assumes missing means zero',async()=>{
 const a=make({fetchOverride:async url=>({bytes:Buffer.from(url.includes('/pages/')?policy:url.endsWith('.json')?JSON.stringify({collection:f.collection}):JSON.stringify({products:Array.from({length:250},(_,i)=>({id:Number(new URL(url).searchParams.get('page'))*1000+i,variants:[]}))}))})})
 await assert.rejects(()=>a.api.refreshOffers(now),/pagination limit/);assert.equal(a.getOpens(),0);assert.equal(a.calls.length,22)
})
test('one endpoint404 and another200 cannot authorize withdrawal',async()=>{
 const a=make({missing:true,fetchOverride:async url=>{
  if(url.includes('/pages/'))return {bytes:Buffer.from(policy)}
  if(url.includes('/collections/'))return {bytes:Buffer.from(url.endsWith('.json')?JSON.stringify({collection:f.collection}):JSON.stringify({products:[]}))}
  if(url.endsWith('.json'))throw Object.assign(Error('not found'),{upstreamStatus:404})
  return {bytes:Buffer.from(group())}
 }})
 await assert.rejects(()=>a.api.refreshOffers(now));assert.equal(a.getOpens(),0)
})
test('samecurrency price disagreement cannot authorize replacement',async()=>{
 const a=make({missing:true,fetchOverride:async url=>({bytes:Buffer.from(url.includes('/pages/')?policy:url.includes('/collections/')&&url.endsWith('.json')?JSON.stringify({collection:f.collection}):url.includes('/collections/')?JSON.stringify({products:[]}):url.endsWith('.json')?JSON.stringify({product:{...f.product,variants:f.product.variants.map(v=>({...v,price:String(Number(v.price)+1),price_currency:'JPY'}))}}):group())})})
 await assert.rejects(()=>a.api.refreshOffers(now),/JPY price/);assert.equal(a.getOpens(),0)
})

test('newmode lookup soft budget preserves eventual singleflight and warm cache',async()=>{
 let release,calls=0
 const wait=new Promise(resolve=>{release=resolve})
 const api=mod.createProvider({manifest:manifest(),lookupBudgetMs:5,clock:()=>now,sleep:async()=>{},fetchBounded:async url=>{
  calls++;if(url.includes('/pages/')){await wait;return {bytes:Buffer.from(policy)}}
  return {bytes:Buffer.from(url.endsWith('.json')?JSON.stringify({collection:f.collection}):JSON.stringify({products:[f.product]}))}
 }})
 assert.deepEqual(await api.offers(params),[])
 release();await new Promise(resolve=>setTimeout(resolve,10))
 assert.ok((await api.offers(params)).length>0);assert.equal(calls,3)
})

test('newmode daily collector enforces step time bound before more requests',async()=>{
 let tick=now,opens=0
 const api=mod.createProvider({manifest:manifest(),clock:()=>tick,sleep:async()=>{},getPool:()=>{opens++;throw Error('No DB')},fetchBounded:async url=>{
  if(url.includes('/pages/'))return {bytes:Buffer.from(policy)}
  tick=now+46000
  return {bytes:Buffer.from(JSON.stringify({collection:f.collection}))}
 }})
 await assert.rejects(()=>api.refreshOffers(now),/time limit/);assert.equal(opens,0)
})
