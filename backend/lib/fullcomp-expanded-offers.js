const {createHash}=require('node:crypto')
const {setTimeout:sleep}=require('node:timers/promises')
const manifest=require('./fullcomp-expanded-map.json')
const origin='https://shopping.fullcomp.jp',policyUrl=origin+'/pages/info'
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
  for(const r of c.products){
   if(typeof r.key!=='string'||!r.key.startsWith('tcgdex:ja:')||byKey.has(r.key)||
      !Number.isSafeInteger(r.id)||!/^[-a-z0-9]+$/.test(r.handle)||!['n','h'].includes(r.finish)||
      !Array.isArray(r.variantIds)||!r.variantIds.length||r.variantIds.some(v=>!Number.isSafeInteger(v.id)||!['中古A','中古B'].includes(v.condition)))throw Error('Invalid Fullcomp pinned product')
   byKey.set(r.key,handle)
  }
 }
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
 async function loadCollection(handle){
  const c=collections.get(handle)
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
 async function offers({key,country,grade}){
  if(country!=='JP'||grade!=='raw'||!byKey.has(key))return []
  try{return (await current(byKey.get(key))).rows.filter(r=>r.key===key&&r.expiresAt>clock())}catch{return []}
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
