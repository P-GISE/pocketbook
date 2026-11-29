const {createHash}=require('node:crypto')
const {setTimeout:sleep}=require('node:timers/promises')
const manifest=require('./totalcards-expanded-map.json')
const origin='https://totalcards.net',source='totalcards-expanded',ttl=300000,maxAge=48*3600000
const seller='Total Cards · NM · 쿠폰 미적용'
const hash=value=>createHash('sha256').update(value).digest('hex')
const decode=value=>String(value).replace(/&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi,entity=>{
 const named={'&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>','&nbsp;':' '}
 if(named[entity.toLowerCase()]!==undefined)return named[entity.toLowerCase()]
 const code=entity.toLowerCase().startsWith('&#x')?parseInt(entity.slice(3,-1),16):parseInt(entity.slice(2,-1),10)
 return Number.isInteger(code)&&code>=0&&code<=0x10ffff?String.fromCodePoint(code):entity
})
const stripScripts=html=>html.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'')
const text=html=>decode(html.replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim()
function attributes(tag){
 const attrs={}
 for(const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g))attrs[m[1].toLowerCase()]=decode(m[2]??m[3]??m[4])
 return attrs
}
function divSection(html,predicate){
 const openings=[...html.matchAll(/<div\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)].filter(m=>predicate(attributes(m[0])))
 if(openings.length!==1)throw Error('Missing or ambiguous scoped Total Cards container')
 const start=openings[0].index+openings[0][0].length,tail=html.slice(start)
 let depth=1
 for(const m of tail.matchAll(/<\/?div\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)){
  depth+=/^<\//.test(m[0])?-1:1
  if(depth===0)return tail.slice(0,m.index)
 }
 throw Error('Truncated Total Cards container')
}
function scopedInfo(html,title){
 const markets=[...html.matchAll(/\bShopify[.]country\s*=\s*["']([A-Z]{2})["']\s*;/g)]
 if(markets.length!==1||markets[0][1]!=='GB')throw Error('Unverified Total Cards GB market context')
 const clean=stripScripts(html)
 const info=divSection(clean,a=>a.id?.startsWith('ProductInfo-')&&a.class?.split(/\s+/).includes('product-info'))
 const headings=[...info.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)]
 if(headings.length!==1||text(headings[0][1])!==title)throw Error('Changed Total Cards product heading')
 const stack=[];let english=false,nm=false,foreign=false
 for(const m of info.matchAll(/<\/?[a-z][\w:-]*\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)){
  const tag=m[0],name=/^<\/?([\w:-]+)/.exec(tag)[1].toLowerCase()
  if(/^<\//.test(tag)){if(name==='div')stack.pop();continue}
  const a=attributes(tag),tip=a.title??a['data-bs-original-title']
  if(name==='div')stack.push(a)
  if(tip==='This card is in Near Mint Condition!')nm=true
  if(['Japanese Print','Korean Print','French Print','German Print','Italian Print','Spanish Print','Chinese Print'].includes(tip))foreign=true
  if(name==='img'&&a.alt==='English Print'&&stack.some(p=>(p.title??p['data-bs-original-title'])==='English Print'))english=true
 }
 if(!english||foreign)throw Error('Unverified Total Cards printing language')
 const online=text(divSection(info,a=>a.id==='home'))
 if(!/\bIn Stock\b/i.test(online)&&!/out\s+of\s+stock|sold\s+out|pre[- ]?order|back[- ]?order/i.test(online))throw Error('Unknown Total Cards online stock state')
 return {nm,inStock:/\bIn Stock\b/i.test(online)&&!/out\s+of\s+stock|pre[- ]?order|back[- ]?order/i.test(online),preorder:/\b(?:pre[- ]?order|back[- ]?order)\b/i.test(text(info))}
}
function jsonObjectAt(input,start){
 let depth=0,string=false,escape=false
 for(let i=start;i<input.length;i++){
  const c=input[i]
  if(string){if(escape)escape=false;else if(c==='\\')escape=true;else if(c==='"')string=false}
  else if(c==='"')string=true
  else if(c==='{')depth++
  else if(c==='}'&&--depth===0)return JSON.parse(input.slice(start,i+1))
 }
 throw Error('Truncated Total Cards structured offer')
}
function structuredProduct(html,reference){
 const products=[]
 for(const m of html.matchAll(/richSnippet\s*\(\s*\{/g)){
  const tail=html.slice(m.index+m[0].length),data=/\bdata\s*:\s*(\{)/.exec(tail)
  if(!data)continue
  let product
  try{product=jsonObjectAt(tail,data.index+data[0].lastIndexOf('{'))}catch{continue}
  if(product.name===reference.title&&product.url===origin+'/products/'+reference.handle)products.push(product)
 }
 if(products.length!==1)throw Error('Missing or ambiguous Total Cards structured product')
 return products[0]
}
function priceMinor(value){
 if(typeof value!=='number'||!Number.isFinite(value))throw Error('Invalid Total Cards decimal price')
 const minor=Math.round(value*100)
 if(!Number.isSafeInteger(minor)||minor<1||minor>999999999||Math.abs(value*100-minor)>0.000001)throw Error('Invalid Total Cards minor price')
 return minor
}
function productOffers(reference,product,html,observedAt,proof={}){
 if(!product||product.id!==reference.id||product.handle!==reference.handle||product.title!==reference.title||product.vendor!==reference.vendor||product.type!=='Single Card'||
    typeof product.description!=='string'||hash(product.description)!==reference.descriptionSha256||!Array.isArray(product.images)||hash(JSON.stringify(product.images))!==reference.imagesSha256||
    !Array.isArray(product.variants)||!Array.isArray(product.tags))throw Error('Changed Total Cards product identity')
 const ids=new Set()
 for(const v of product.variants){if(!Number.isSafeInteger(v?.id)||ids.has(v.id)||typeof v.available!=='boolean')throw Error('Invalid Total Cards variant identities or stock state');ids.add(v.id)}
 const info=scopedInfo(html,reference.title),data=structuredProduct(html,reference),declared=Array.isArray(data.offers)?data.offers:[data.offers]
 if(!declared.length||declared.some(o=>!o||o.priceCurrency!=='GBP'))throw Error('Changed Total Cards currency')
 if(declared.some(o=>!/^https?:\/\/schema[.]org\/(?:InStock|OutOfStock|PreOrder|BackOrder)$/.test(o.availability)))throw Error('Unknown Total Cards declared stock state')
 const preorder=info.preorder||[product.title,...product.tags].some(x=>/\b(?:pre[- ]?order|back[- ]?order|graded|PSA|BGS|Beckett|CGC)\b/i.test(x))
 const rows=[]
 for(const pin of reference.variantIds){
  const v=product.variants.find(v=>v.id===pin.id)
  if(!v||v.title!==pin.title||v.option1!==pin.title||v.sku!==pin.sku||v.option2!==null||v.option3!==null)throw Error('Changed Total Cards selected variant')
  if(v.available!==true||v.requires_shipping!==true||!info.nm||!info.inStock||preorder)continue
  if(!['NM','Near Mint','Default Title'].includes(v.title)||(v.title==='Default Title'&&product.variants.length!==1))throw Error('Unverified Total Cards NM condition')
  if(!Number.isSafeInteger(v.price)||v.price<0||v.price>999999999)throw Error('Invalid Total Cards selected price')
  if(v.price===0)continue
  const url=origin+'/products/'+reference.handle+'?variant='+v.id
  const offers=declared.filter(o=>o.url===url&&o.sku===v.sku)
  if(offers.length!==1||priceMinor(offers[0].price)!==v.price)throw Error('Contradictory Total Cards base price or variant')
  if(!['http://schema.org/InStock','https://schema.org/InStock'].includes(offers[0].availability))continue
  rows.push({key:reference.key,country:'GB',grade:'raw',seller,currency:'GBP',priceMinor:v.price,shippingMinor:null,available:true,url,
   expiresAt:observedAt+ttl,source,productId:product.id,variantId:v.id,condition:'NM',observedAt:new Date(observedAt).toISOString(),
   htmlSha256:proof.htmlSha256,productSha256:proof.productSha256,notice:'영국 배송 · 판매처 NM · 쿠폰 미적용 기본 판매가 · 배송비 미확인'})
 }
 return rows
}
function createProvider(options={}){
 const pinned=options.manifest||manifest,clock=options.clock||Date.now,pause=options.sleep||sleep
 const lookupBudgetMs=options.lookupBudgetMs??9000
 if(!Number.isSafeInteger(lookupBudgetMs)||lookupBudgetMs<1||lookupBudgetMs>9000)throw Error('Invalid Total Cards lookup budget')
 const fetcher=options.fetchBounded||((...args)=>require('./upstream').fetchBounded(...args)),getPool=options.getPool||(()=>require('./db').getPool())
 const byKey=new Map(),products=new Map()
 for(const r of pinned.products){
  if(!/^tcgdex:en:[a-zA-Z0-9_.-]+$/.test(r.key)||!Number.isSafeInteger(r.id)||products.has(r.id)||!/^[-a-z0-9]+$/.test(r.handle)||
     typeof r.title!=='string'||typeof r.vendor!=='string'||!Array.isArray(r.variantIds)||!r.variantIds.length||r.variantIds.some(v=>!Number.isSafeInteger(v.id)||!['NM','Near Mint','Default Title'].includes(v.title)||typeof v.sku!=='string')||
     !/^[a-f0-9]{64}$/.test(r.descriptionSha256)||!/^[a-f0-9]{64}$/.test(r.imagesSha256))throw Error('Invalid Total Cards printing map')
  products.set(r.id,r);const group=byKey.get(r.key)||[];group.push(r.id);byKey.set(r.key,group)
 }
 const cache=new Map(),flights=new Map();let queue=Promise.resolve(),lastCompleted=0,refreshFlight
 function bounded(url,type,maxBytes){
  const promise=queue.then(async()=>{
   const delay=lastCompleted+1100-clock();if(delay>0)await pause(delay)
   try{
    const result=await fetcher(url,{timeoutMs:3500,maxBytes,contentType:type,headers:{'User-Agent':'Pocketbook/1.0 (noncommercial public price comparison)','Accept-Language':'',Accept:type.test('text/html')?'text/html':'application/json'}})
    if(!Buffer.isBuffer(result.bytes)||result.bytes.length>maxBytes)throw Error('Invalid Total Cards response size')
    return result.bytes
   }finally{lastCompleted=clock()}
  })
  queue=promise.then(()=>{},()=>{});return promise
 }
 async function current(id,force=false){
  if(flights.has(id))return flights.get(id)
  if(!force&&cache.get(id)?.until>clock())return cache.get(id)
  const reference=products.get(id)
  const promise=(async()=>{
   const url=origin+'/products/'+reference.handle
   const htmlBytes=await bounded(url+'?variant='+reference.variantIds[0].id,/^text\/html\b/i,2097152),htmlAt=clock()
   const productBytes=await bounded(url+'.js',/^(?:application\/json|text\/javascript)\b/i,1048576),observedAt=clock()
   const product=JSON.parse(productBytes.toString('utf8'))
   const rows=productOffers(reference,product,htmlBytes.toString('utf8'),observedAt,{htmlSha256:hash(htmlBytes),productSha256:hash(productBytes)})
   const until=htmlAt+ttl
   for(const row of rows)row.expiresAt=until
   const result={rows,until,observedAt};cache.set(id,result);return result
  })().catch(error=>{cache.delete(id);throw error}).finally(()=>flights.delete(id))
  flights.set(id,promise);return promise
 }
 async function offers({key,country,grade}){
  if(country!=='GB'||grade!=='raw'||!byKey.has(key))return []
  const request=Promise.all(byKey.get(key).map(id=>current(id))).catch(()=>null)
  let timer
  try{
   const snapshots=await Promise.race([request,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),lookupBudgetMs)})])
   return snapshots?snapshots.flatMap(x=>x.rows.filter(r=>r.expiresAt>clock())):[]
  }finally{clearTimeout(timer)}
 }
 async function replace(rows,observedAt){
  const connection=await getPool().getConnection()
  try{
   await connection.beginTransaction();await connection.execute('SELECT pg_advisory_xact_lock(183562708,3)')
   const [[latest]]=await connection.execute("SELECT GREATEST((SELECT MAX(observed_at) FROM market_totalcards_purchase_offers),(SELECT observed_at FROM market_totalcards_refresh_state WHERE source='totalcards-expanded')) AS observed")
   if(latest?.observed&&Date.parse(latest.observed)>observedAt){await connection.rollback();return false}
   await connection.execute("DELETE FROM market_totalcards_purchase_offers WHERE source='totalcards-expanded'")
   for(let i=0;i<rows.length;i+=100){const batch=rows.slice(i,i+100)
    await connection.execute('INSERT INTO market_totalcards_purchase_offers (source,market_key,product_id,variant_id,product_url,country,grade,condition_label,seller,currency,price_minor,shipping_minor,observed_at,expires_at,html_sha256,product_sha256) VALUES '+batch.map(()=>'(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').join(','),
     batch.flatMap(r=>[source,r.key,r.productId,r.variantId,r.url,'GB','raw','NM',seller,'GBP',r.priceMinor,null,r.observedAt,new Date(Date.parse(r.observedAt)+maxAge).toISOString(),r.htmlSha256,r.productSha256]))
   }
   await connection.execute("INSERT INTO market_totalcards_refresh_state(source,observed_at) VALUES('totalcards-expanded',?) ON CONFLICT(source) DO UPDATE SET observed_at=EXCLUDED.observed_at",[new Date(observedAt).toISOString()])
   await connection.commit();return true
  }catch(error){await connection.rollback();throw error}finally{connection.release()}
 }
 async function performRefresh(now){
  const rows=[]
  for(const id of products.keys())rows.push(...(await current(id,true)).rows)
  const observedAt=Math.max(now,clock(),...rows.map(r=>Date.parse(r.observedAt))),replaced=await replace(rows,observedAt)
  return {source,rows:rows.length,keyCount:new Set(rows.map(r=>r.key)).size,products:products.size,observedAt:new Date(observedAt).toISOString(),replaced}
 }
 function refreshOffers(now=clock()){
  if(!Number.isFinite(now)||now>clock()+300000||clock()-now>maxAge)return Promise.reject(Error('Invalid Total Cards refresh time'))
  if(!refreshFlight)refreshFlight=performRefresh(now).finally(()=>{refreshFlight=undefined})
  return refreshFlight
 }
 return {offers,refreshOffers,has:key=>byKey.has(key),keys:()=>[...byKey.keys()]}
}
// Keep the verified mapping for isolated evaluation; a blank merchant product
// browser must not become a public purchase route or a daily collection job.
const publicHold={has:()=>false,keys:()=>[],offers:async()=>[],refreshOffers:async()=>({source,held:true,reason:'merchant_product_browser_unavailable',replaced:false})}
module.exports={...publicHold,createProvider,scopedInfo,structuredProduct,productOffers,manifest}
