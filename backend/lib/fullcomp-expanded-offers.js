const {createHash}=require('node:crypto')
const {setTimeout:sleep}=require('node:timers/promises')
const manifest=require('./fullcomp-expanded-map.json')
const origin='https://shopping.fullcomp.jp',policyUrl=origin+'/pages/info'
const pinnedCoverageIds={p_m1l:287567773790,p_m2a:288418463838,p_m5:293530763358}
const ttl=300000,maxAge=48*3600000,source='fullcomp-expanded'
function validatePolicy(html){
 if(!/Shopify[.]locale\s*=\s*"ja"/.test(html)||!/Shopify[.]country\s*=\s*"JP"/.test(html)||
    !/Shopify[.]currency\s*=\s*\{\s*"active"\s*:\s*"JPY"/.test(html))throw Error('Fullcomp locale or currency policy changed')
 const text=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'')
  .replace(/<[^>]*>/g,'').replace(/&nbsp;|&#160;/g,' ').normalize('NFKC').replace(/\s+/g,'')
 if(!text.includes('ネコポス/送料250円(日本全国一律)税込5,000円以上のお買い上げで送料が無料になります。')||
    !text.includes('当店は海外への発送を行っておりません。'))throw Error('Fullcomp domestic shipping policy changed')
 return {sha256:createHash('sha256').update(html).digest('hex'),url:policyUrl,country:'JP',currency:'JPY'}
}
function collectionOffers(collection,products,observedAt,policySha256=null){
 if(!Array.isArray(products)||!Number.isFinite(observedAt))throw Error('Invalid Fullcomp snapshot')
 const byId=new Map()
 for(const product of products){
  if(!Number.isSafeInteger(product?.id)||byId.has(product.id))throw Error('Duplicate or invalid Fullcomp product')
  byId.set(product.id,product)
 }
 const rows=[]
 for(const reference of collection.products){
  const product=byId.get(reference.id)
  if(!product||product.title!==reference.title||product.handle!==reference.handle||!Array.isArray(product.variants))continue
  const seen=new Set()
  for(const variant of product.variants){
   if(!Number.isSafeInteger(variant?.id)||seen.has(variant.id))throw Error('Duplicate or invalid Fullcomp variant')
   seen.add(variant.id)
   const pinned=reference.variantIds.find(v=>v.id===variant.id&&v.condition===variant.title)
   if(!pinned||variant.available!==true||!['中古A','中古B'].includes(variant.title)||
      !/^[0-9]{1,8}$/.test(variant.price)||Number(variant.price)<=0)continue
   const priceMinor=Number(variant.price)
   rows.push({key:reference.key,country:'JP',grade:'raw',seller:'Fullcomp · '+variant.title,
    url:origin+'/products/'+reference.handle+'?variant='+variant.id,currency:'JPY',priceMinor,
    shippingMinor:priceMinor>=5000?0:250,available:true,expiresAt:observedAt+ttl,
    source,productId:product.id,variantId:variant.id,condition:variant.title,
    observedAt:new Date(observedAt).toISOString(),finish:reference.finish,
    policyUrl,policySha256,notice:'일본 국내 배송 · 판매처 中古A/B 상태 기준 · 주문 확정 전 재고 예약 아님'})
  }
 }
 return rows
}
function createProvider(options={}){
 const pinned=options.manifest||manifest,clock=options.clock||Date.now,pause=options.sleep||sleep
 const fetcher=options.fetchBounded||((...args)=>require('./upstream').fetchBounded(...args))
 const getPool=options.getPool||(()=>require('./db').getPool())
 const byKey=new Map(),collections=new Map(Object.entries(pinned.collections))
 for(const [handle,c] of collections){
  if(handle!==c.handle||!/^p_[a-z0-9_-]+$/.test(handle)||!Number.isSafeInteger(c.id)||!Array.isArray(c.products))throw Error('Invalid Fullcomp collection map')
  if(c.completenessMode!==undefined&&(c.completenessMode!=='pinned-product-coverage'||pinnedCoverageIds[handle]!==c.id||c.countModeProof?.review!=='20261130-pinned-product-evidence-v1'||c.countModeProof?.declaredCountMeaning!=='unresolved'||!/^[a-f0-9]{64}$/.test(c.countModeProof?.sourceSha256)))throw Error('Unreviewed count mode scope')
  for(const r of c.products){
   if(typeof r.key!=='string'||!r.key.startsWith('tcgdex:ja:')||byKey.has(r.key)||
      !Number.isSafeInteger(r.id)||!/^[-a-z0-9]+$/.test(r.handle)||!['n','h'].includes(r.finish)||
      !Array.isArray(r.variantIds)||!r.variantIds.length||r.variantIds.some(v=>!Number.isSafeInteger(v.id)||!['中古A','中古B'].includes(v.condition)))throw Error('Invalid Fullcomp pinned product')
   byKey.set(r.key,handle)
  }
 }
 const legacyApproval=pinned.legacySnapshotMigration
 if(legacyApproval&&(legacyApproval.review!=='20261130-strict-legacy-snapshot-v1'||!Array.isArray(legacyApproval.keys)))throw Error('Unreviewed legacy snapshot migration')
 const legacySnapshotKeys=new Set(legacyApproval?.keys||[])
 if(legacySnapshotKeys.size!==(legacyApproval?.keys.length||0))throw Error('Duplicate legacy migration key')
 for(const key of legacySnapshotKeys){
  const reference=collections.get(byKey.get(key))?.products.find(r=>r.key===key)
  if(reference?.proof?.legacyConnectionMigration!=='20261130-strict-legacy-snapshot-v1')throw Error('Invalid legacy migration proof')
 }
 const lookupBudgetMs=options.lookupBudgetMs??9000
 if(!Number.isSafeInteger(lookupBudgetMs)||lookupBudgetMs<1||lookupBudgetMs>9000)throw Error('Invalid Fullcomp lookup budget')
 const cache=new Map(),flights=new Map()
 let policy,policyFlight,lastStart=0,queue=Promise.resolve(),refreshFlight
 function bounded(url,contentType,maxBytes){
  const promise=queue.then(async()=>{
   const delay=lastStart+1100-clock()
   if(delay>0)await pause(delay)
   lastStart=clock()
   const result=await fetcher(url,{timeoutMs:12000,maxBytes,contentType,headers:{'User-Agent':'Pocketbook/1.0 (bounded public price refresh)'}})
   if(!Buffer.isBuffer(result.bytes)||result.bytes.length>maxBytes)throw Error('Oversized Fullcomp response')
   return result.bytes
  })
  queue=promise.then(()=>{},()=>{})
  return promise
 }
 async function json(url){return JSON.parse((await bounded(url,/^application\/json\b/i,4194304)).toString('utf8'))}
 async function shippingPolicy(){
  if(policy?.until>clock())return policy
  if(!policyFlight)policyFlight=(async()=>{
   const bytes=await bounded(policyUrl,/^text\/html\b/i,2097152)
   policy={...validatePolicy(bytes.toString('utf8')),until:clock()+ttl}
   return policy
  })().catch(error=>{policy=undefined;throw error}).finally(()=>{policyFlight=undefined})
  return policyFlight
 }
 async function directPinned(collection,reference){
  const url=origin+'/products/'+reference.handle
  const results=await Promise.allSettled([
   json(url+'.json'),
   bounded(url,/^text\/html\b/i,2097152).then(b=>b.toString('utf8'))
  ])
  if(results.every(r=>r.status==='rejected'&&r.reason?.upstreamStatus===404))return []
  if(results.some(r=>r.status==='rejected'))throw Error('Unverified missing Fullcomp product')
  const product=results[0].value?.product,html=results[1].value
  if(product?.id!==reference.id||product.title!==reference.title||product.handle!==reference.handle||!Array.isArray(product.variants))throw Error('Changed direct Fullcomp identity')
  const groups=[]
  for(const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
   const object=JSON.parse(match[1])
   if(object?.['@type']==='ProductGroup')groups.push(object)
  }
  if(groups.length!==1||groups[0].name!==reference.title||!Array.isArray(groups[0].hasVariant))throw Error('Missing direct Fullcomp stock evidence')
  const checked=[]
  for(const pinned of reference.variantIds){
   const variants=product.variants.filter(v=>v.id===pinned.id&&v.title===pinned.condition&&v.product_id===reference.id)
   const offers=groups[0].hasVariant.filter(v=>v.name===reference.title+' - '+pinned.condition&&v.offers?.url===url+'?variant='+pinned.id)
   if(variants.length!==1||offers.length!==1)throw Error('Missing direct Fullcomp variant identity')
   const variant=variants[0],quote=offers[0].offers
   if(variant.price_currency!=='JPY'||quote.priceCurrency!=='JPY'||!/^[0-9]{1,8}$/.test(variant.price)||
      typeof quote.price!=='string'||!/^[0-9]{1,8}$/.test(quote.price)||Number(variant.price)!==Number(quote.price))throw Error('Conflicting direct Fullcomp JPY price')
   if(!/^https?:\/\/schema[.]org\/(?:InStock|OutOfStock)$/.test(quote.availability))throw Error('Unknown direct Fullcomp stock')
   const available=quote.availability.endsWith('/InStock')
   if(available&&Number(variant.price)<=0)throw Error('Invalid positive Fullcomp offer')
   checked.push({...variant,available})
  }
  return collectionOffers(collection,[{...product,variants:checked}],clock())
 }
 async function loadPinnedCollection(c){
  const start=clock(),timeBound=()=>{if(clock()-start>45000)throw Error('Fullcomp pinned collection time limit')}
  const detail=(await json(origin+'/collections/'+c.handle+'.json')).collection
  if(!detail||detail.id!==c.id||detail.handle!==c.handle||detail.title!==c.title||!Number.isSafeInteger(detail.products_count)||detail.products_count<0||detail.products_count>5000)throw Error('Changed Fullcomp pinned collection identity')
  const wanted=new Map(c.products.map(r=>[r.id,r])),covered=new Set(),seen=new Set(),rows=[]
  let exhausted=false
  for(let page=1;page<=20;page++){
   timeBound()
   const products=(await json(origin+'/collections/'+c.handle+'/products.json?limit=250&page='+page)).products
   if(!Array.isArray(products)||products.length>250)throw Error('Invalid Fullcomp public page')
   for(const product of products){
    if(!Number.isSafeInteger(product?.id)||seen.has(product.id))throw Error('Duplicate Fullcomp paginated product')
    seen.add(product.id)
    if(seen.size>5000)throw Error('Fullcomp public product limit')
    const reference=wanted.get(product.id)
    if(!reference)continue
    if(product.handle!==reference.handle||product.title!==reference.title||!Array.isArray(product.variants))throw Error('Changed pinned Fullcomp identity')
    const variants=new Map()
    for(const variant of product.variants){if(!Number.isSafeInteger(variant?.id)||variants.has(variant.id))throw Error('Duplicate Fullcomp variant');variants.set(variant.id,variant)}
    if(reference.variantIds.some(v=>!variants.has(v.id)))continue
    for(const pinned of reference.variantIds){
     const variant=variants.get(pinned.id)
     if(variant.product_id!==reference.id||variant.title!==pinned.condition||typeof variant.available!=='boolean'||!/^[0-9]{1,8}$/.test(variant.price)||variant.available&&Number(variant.price)<=0)throw Error('Unknown pinned Fullcomp variant or stock')
    }
    rows.push(...collectionOffers(c,[product],clock()));covered.add(reference.id)
   }
   if(products.length<250){exhausted=true;break}
  }
  if(!exhausted)throw Error('Fullcomp public pagination limit')
  const missing=c.products.filter(r=>!covered.has(r.id))
  if(missing.length>12)throw Error('Too many missing Fullcomp pinned products')
  for(const reference of missing){timeBound();rows.push(...await directPinned(c,reference))}
  return {rows,observedAt:clock()}
 }
 async function loadCollection(handle){
  const c=collections.get(handle)
  if(c.completenessMode==='pinned-product-coverage')return loadPinnedCollection(c)
  const detail=(await json(origin+'/collections/'+handle+'.json')).collection
  if(!detail||detail.id!==c.id||detail.handle!==handle||detail.title!==c.title||
     !Number.isSafeInteger(detail.products_count)||detail.products_count<0||detail.products_count>5000)throw Error('Changed Fullcomp collection identity or count')
  const expected=detail.products_count,ids=new Set(),rows=[]
  const pageCount=Math.max(1,Math.ceil(expected/250))
  for(let page=1;page<=pageCount;page++){
   const products=(await json(origin+'/collections/'+handle+'/products.json?limit=250&page='+page)).products
   const wanted=Math.min(250,expected-(page-1)*250)
   if(!Array.isArray(products)||products.length!==wanted)throw Error('Incomplete Fullcomp collection pagination')
   for(const p of products){if(!Number.isSafeInteger(p?.id)||ids.has(p.id))throw Error('Duplicate Fullcomp paginated product');ids.add(p.id)}
   // Retain only verified offer fields; never cache raw catalog bodies.
   rows.push(...collectionOffers(c,products,clock()))
  }
  if(ids.size!==expected)throw Error('Incomplete Fullcomp collection')
  return {rows,observedAt:clock()}
 }
 async function current(handle){
  const entry=cache.get(handle)
  if(entry?.until>clock())return entry
  if(!flights.has(handle)){
   const promise=Promise.all([shippingPolicy(),loadCollection(handle)]).then(([policy,snapshot])=>{
    const rows=snapshot.rows.map(row=>({...row,policySha256:policy.sha256}))
    const result={rows,until:Math.min(policy.until,snapshot.observedAt+ttl,...rows.map(row=>row.expiresAt)),observedAt:snapshot.observedAt}
    cache.set(handle,result);return result
   }).catch(error=>{cache.delete(handle);throw error}).finally(()=>flights.delete(handle))
   flights.set(handle,promise)
  }
  return flights.get(handle)
 }
 async function lookupSnapshot(handle,key){
  const request=current(handle)
  if(collections.get(handle).completenessMode!=='pinned-product-coverage'&&!legacySnapshotKeys.has(key))return request
  let timer
  try{return await Promise.race([request,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),lookupBudgetMs)})])}
  finally{clearTimeout(timer)}
 }
 async function offers({key,country,grade}){
  if(country!=='JP'||grade!=='raw'||!byKey.has(key))return []
  try{const snapshot=await lookupSnapshot(byKey.get(key),key);return snapshot?snapshot.rows.filter(r=>r.key===key&&r.expiresAt>clock()):[]}catch{return []}
 }
 async function replace(rows,observedAt){
  const connection=await getPool().getConnection()
  try{
   await connection.beginTransaction()
   await connection.execute('SELECT pg_advisory_xact_lock(183562708, 2)')
   const [[latest]]=await connection.execute("SELECT GREATEST((SELECT MAX(observed_at) FROM market_fullcomp_purchase_offers),(SELECT observed_at FROM market_fullcomp_refresh_state WHERE source='fullcomp-expanded')) AS observed")
   if(latest?.observed&&Date.parse(latest.observed)>observedAt){await connection.rollback();return false}
   await connection.execute("DELETE FROM market_fullcomp_purchase_offers WHERE source='fullcomp-expanded'")
   for(let i=0;i<rows.length;i+=100){
    const batch=rows.slice(i,i+100)
    await connection.execute('INSERT INTO market_fullcomp_purchase_offers (source,market_key,product_id,variant_id,product_url,country,grade,condition_label,seller,currency,price_minor,shipping_minor,observed_at,expires_at,policy_sha256) VALUES '+batch.map(()=>'(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').join(','),
     batch.flatMap(r=>[source,r.key,r.productId,r.variantId,r.url,'JP','raw',r.condition,r.seller,'JPY',r.priceMinor,r.shippingMinor,r.observedAt,new Date(Date.parse(r.observedAt)+maxAge).toISOString(),r.policySha256]))
   }
   await connection.execute("INSERT INTO market_fullcomp_refresh_state(source,observed_at) VALUES('fullcomp-expanded',?) ON CONFLICT(source) DO UPDATE SET observed_at=EXCLUDED.observed_at",[new Date(observedAt).toISOString()])
   await connection.commit();return true
  }catch(error){await connection.rollback();throw error}finally{connection.release()}
 }
 async function performRefresh(now){
  const rows=[]
  for(const handle of collections.keys())rows.push(...(await current(handle)).rows)
  const observedAt=Math.max(now,clock(),...rows.map(r=>Date.parse(r.observedAt)))
  const replaced=await replace(rows,observedAt)
  return {source,rows:rows.length,keyCount:new Set(rows.map(r=>r.key)).size,collections:collections.size,replaced}
 }
 function refreshOffers(now=clock()){
  if(!Number.isFinite(now)||now>clock()+300000||clock()-now>maxAge)return Promise.reject(Error('Invalid Fullcomp refresh time'))
  if(!refreshFlight)refreshFlight=performRefresh(now).finally(()=>{refreshFlight=undefined})
  return refreshFlight
 }
 return {offers,refreshOffers,has:key=>byKey.has(key),keys:()=>[...byKey.keys()]}
}
module.exports={...createProvider(),createProvider,collectionOffers,validatePolicy,manifest}
