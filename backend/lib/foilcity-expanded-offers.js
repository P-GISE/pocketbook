const {createHash}=require('node:crypto')
const {setTimeout:sleep}=require('node:timers/promises')
const manifest=require('./foilcity-expanded-map.json')
const origin='https://foilcitycards.com',source='foilcity-expanded',ttl=300000,maxAge=48*3600000
const digest=x=>createHash('sha256').update(x).digest('hex')
function decode(s){return s.replace(/&(?:amp|quot|apos|lt|gt|nbsp|eacute);|&#(?:x[0-9a-f]+|[0-9]+);/gi,x=>{const map={'&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>','&nbsp;':' ','&eacute;':'é'};if(map[x])return map[x];if(x.startsWith('&#'))return String.fromCodePoint(x[2].toLowerCase()==='x'?parseInt(x.slice(3,-1),16):Number(x.slice(2,-1)));return x})}
const text=s=>decode(s.replace(/<[^>]+>/g,'')).trim()
function attr(tag,name){const m=tag.match(new RegExp('(?:\\s|^)'+name+'=(["\\\'])([\\s\\S]*?)\\1'));return m?decode(m[2]):null}
function integer(x,zero=false){if(!Number.isSafeInteger(x)||x<(zero?0:1)||x>99999999)throw Error('Invalid FoilCity integer amount or stock');return x}
function money(n){return '$'+String(Math.floor(n/100)).replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+String(n%100).padStart(2,'0')+' CDN'}
const typographyPairs={
 'tcgdex:en:bw11-100':['Black Kyurem EX','Black Kyurem-EX'],
 'tcgdex:en:bw11-44':['Kyurem EX','Kyurem-EX'],
 'tcgdex:en:bw11-52':['Zekrom EX','Zekrom-EX'],
 'tcgdex:en:bw4-94':['Shaymin EX','Shaymin-EX'],
 'tcgdex:en:bw6-71':['Terrakion EX','Terrakion-EX'],
 'tcgdex:en:bw6-85':['Rayquaza EX','Rayquaza-EX'],
 'tcgdex:en:swsh9-169':['Cynthia’s Ambition',"Cynthia's Ambition"]
}
const additionalTypographyPairs={
 'tcgdex:en:me02.5-237':['Hop’s Trevenant',"Hop's Trevenant",'237/217','35cd210a9bb065aadde3ddb256f359c6315c59b31f36a646ce37fd1f44807a1d'],
 'tcgdex:en:me02.5-239':['Team Rocket’s Dugtrio',"Team Rocket's Dugtrio",'239/217','40532272ce925a82aeb1fb4dc0efe98f0f1ef0ea98591c04a593b8c1a89d0789'],
 'tcgdex:en:me02.5-249':['Larry’s Staraptor',"Larry's Staraptor",'249/217','1b2ca7d17c4da4a6cfb27a38f53539806b1415ad7d330ff78374efac9e3e03d2'],
 'tcgdex:en:me02.5-286':['N’s Zoroark ex',"N's Zoroark ex",'286/217','fa9163a9d5c385dcd1e08f474e8266d6d8dd56e57dad7b5ea26329e72325dd58'],
 'tcgdex:en:me04-120':['AZ’s Tranquility',"AZ's Tranquility",'120/086','dda62f4cb7fc6e5d8e61663104d967c54ad24f36a92288354dc60298bb04ff87']
}
function reviewedTypography(r){
 const l=r.languageProof,t=r.literalTypographyReview,additional=additionalTypographyPairs[r.catalogKey]
 if(!t)return !additional&&l.printedName===r.name&&l.printedCollectorNumber===r.printedNumber+'/'+r.printedTotal
 const pair=typographyPairs[r.catalogKey]||additional,printed=r.catalogKey==='tcgdex:en:bw4-94'?'094/99':r.printedNumber+'/'+r.printedTotal
 if(additional&&(printed!==additional[2]||l.imageSha256!==additional[3]))return false
 return !!pair&&pair[0]===l.printedName&&pair[1]===r.name&&l.printedCollectorNumber===printed&&t.review==='foilcity-physical-literal-20261130'&&
 t.printedName===l.printedName&&t.canonicalName===r.name&&t.printedNumber===printed&&t.catalogNumber===r.printedNumber+'/'+r.printedTotal&&t.imageSha256===l.imageSha256
}
function reviewedSetTitle(r){
 if(!r.sourceTitle.endsWith('(Pokémon 151)'))return !r.literalSetAliasReview
 const t=r.literalSetAliasReview
 return ['tcgdex:en:sv03.5-181','tcgdex:en:sv03.5-199'].includes(r.catalogKey)&&r.setCode==='sv03.5'&&r.setName==='151'&&r.printedTotal==='165'&&
 t?.review==='foilcity-sv03.5-151-20261130'&&t.sourceTitleSet==='Pokémon 151'&&t.sourceDetailSet==='151'&&t.primarySet==='151'&&t.printedTotal==='165'&&/^[a-f0-9]{64}$/.test(t.sourceHTMLSha256)
}
const sourceTitleReviews={
 'tcgdex:en:swsh7-169':{title:'Flareon V (Full Art) - 169/203 (Evolving Skies)',name:'Flareon V',setCode:'swsh7',setName:'Evolving Skies',printed:'169/203',productId:8334,url:'https://foilcitycards.com/products/flareon-v-full-art-169-203-evolving-skies/',imageSha256:'41d3362de3a41f047a06743776784b165a9220a4036daaf69baf2d6c39f22eee'},
 'tcgdex:en:sv08.5-159':{title:'Sandy Shock EX - 159/131 (Prismatic Evolutions)',name:'Sandy Shocks ex',setCode:'sv08.5',setName:'Prismatic Evolutions',printed:'159/131',productId:9690,url:'https://foilcitycards.com/products/sandy-shock-ex-159-131-prismatic-evolutions/',imageSha256:'e55bb27689f2a41078304b2ee8762fdb0da65c978df2a553716db7d90c076ec8'}
}
function reviewedSourceTitle(r){
 const expected=sourceTitleReviews[r.catalogKey],t=r.literalSourceTitleReview
 if(!expected)return !t
 return !!t&&t.review==='foilcity-source-title-finite-20261130'&&r.sourceTitle===expected.title&&r.name===expected.name&&r.setCode===expected.setCode&&r.setName===expected.setName&&
 r.printedNumber+'/'+r.printedTotal===expected.printed&&r.productId===expected.productId&&r.sourceURL===expected.url&&r.languageProof.imageSha256===expected.imageSha256&&
 t.sourceTitle===expected.title&&t.canonicalName===expected.name&&t.printedNumber===expected.printed&&t.imageSha256===expected.imageSha256
}
function validRef(r){
 const p=r?.primary,l=r?.languageProof
 return r?.language==='en'&&/^tcgdex:en:[\w.-]+$/.test(r.catalogKey)&&r.catalogKey==='tcgdex:en:'+p?.id&&p?.setId===r.setCode&&p?.nativeLiteralNameEn===r.name&&p?.set?.nameEn===r.setName&&
 Number(r.printedNumber)===Number(p?.localId)&&Number(r.printedTotal)===Number(p?.set?.officialCountLiteral)&&
 r.finish==='h'&&Array.isArray(p?.variantEntries)&&p.variantEntries.filter(v=>v.type==='holo').length===1&&
 (p.variantEntries.length===1||/\(Holofoil\)/i.test(r.sourceTitle))&&p.variantEntries.every(v=>Array.isArray(v.propertyKeys)&&v.propertyKeys.every(k=>['type','thirdParty','size'].includes(k))&&!v.stampLiteral&&!v.foilLiteral&&!v.subtypeLiteral&&[null,'standard'].includes(v.size))&&
 Number.isSafeInteger(r.productId)&&r.productId>0&&Number.isSafeInteger(r.conditionId)&&r.conditionId>0&&r.condition==='NM - Near Mint'&&
 /^https:\/\/foilcitycards[.]com\/products\/[-a-z0-9]+\/$/.test(r.sourceURL)&&
 l?.status==='verified_match'&&l.language==='English'&&Number(l.productId)===r.productId&&l.productUrl===r.sourceURL&&l.merchantTitle===r.sourceTitle&&l.productTitleMatchedToImageAlt===true&&
 reviewedTypography(r)&&reviewedSetTitle(r)&&reviewedSourceTitle(r)&&/^https:\/\/foilcitycards[.]com\/site\/assets\/files\/[0-9]+\/[-\w.]+$/.test(l.imageUrl)&&/^[a-f0-9]{64}$/.test(l.imageSha256)&&/^[a-f0-9]{64}$/.test(p.sourceSha256)
}
function publishedConditionPrice(html,condition){
 const shipping=/\$12[.]00 shipping anywhere in Canada &mdash; free on orders of \$300 or more/.exec(html)
 if(!shipping)throw Error('Changed FoilCity Canada shipping policy')
 const data=[...html.matchAll(/const conditionsData\s*=\s*(\[[^\r\n]+\]);/g)]
 if(data.length!==1)throw Error('Missing FoilCity condition data')
 const conditions=JSON.parse(data[0][1])
 if(!Array.isArray(conditions))throw Error('Invalid FoilCity condition data')
 const nm=conditions.filter(v=>v.ref_value==='nm')
 if(nm.length!==1||nm[0].id!==condition?.id||nm[0].label!==condition?.label||condition.ref_value!=='nm')throw Error('Changed or missing exact FoilCity NM condition')
 const v=nm[0]
 for(const k of ['price','stock','price_display','sale_price','sale_display'])if(k in condition&&condition[k]!==v[k])throw Error('Changed supplied FoilCity condition price')
 const stock=integer(v.stock,true)
 const buttons=[...html.matchAll(/<button\b[^>]*class=["'][^"']*\bfcc-cond-btn\b[^"']*["'][^>]*>([\s\S]*?)<\/button>/gi)].filter(m=>Number(attr(m[0],'data-condition-id'))===condition.id)
 if(buttons.length!==1)throw Error('Missing visible FoilCity NM condition')
 const button=buttons[0][0],body=text(buttons[0][1])
 if(attr(button,'data-label')!==condition.label||attr(button,'data-stock')!==String(stock)||!body.includes('NM'))throw Error('FoilCity visible/source amount or stock conflict')
 const opening=button.match(/^<button\b[^>]*>/i)[0],classes=(attr(opening,'class')||'').split(/\s+/)
 const disabled=/\sdisabled(?:\s|=|>)/i.test(opening),unavailable=classes.includes('fcc-cond-unavailable'),outOfStock=/\bOut of stock\b/i.test(body)
 if(stock===0&&(disabled||unavailable||outOfStock)){
  if(!disabled||!unavailable||!outOfStock)throw Error('Conflicting FoilCity unavailable state')
  return {stock:0,priceMinor:null,basePriceMinor:null,salePriceMinor:null,shippingMinor:null,shippingBasis:'verified_unavailable',policySha256:null}
 }
 if(stock>0&&(disabled||unavailable||outOfStock))throw Error('Conflicting FoilCity positive stock state')
 const base=integer(v.price)
 if(v.price_display!==money(base))throw Error('FoilCity source currency/base price conflict')
 let price=base,sale=null
 if(v.sale_price!==undefined&&v.sale_price!==null){
  sale=integer(v.sale_price);if(sale>=base||v.sale_display!==money(sale))throw Error('Conflicting FoilCity explicit sale')
  price=sale
 }else if(v.sale_display)throw Error('Unproven FoilCity sale')
 if(attr(button,'data-label')!==condition.label||attr(button,'data-price')!==String(base)||attr(button,'data-stock')!==String(stock)||attr(button,'data-price-display')!==money(base)||
 !body.includes('NM')||!body.includes(money(price))||(sale?attr(button,'data-sale-display')!==money(sale):!!attr(button,'data-sale-display')))throw Error('FoilCity visible/source amount or stock conflict')

 const shippingMinor=price<30000&&base>=30000?null:price>=30000?0:1200
 const shippingBasis=shippingMinor===null?'sale_threshold_basis_unconfirmed':'published_canada_shipping'
 return {priceMinor:price,basePriceMinor:base,salePriceMinor:sale,stock,shippingMinor,shippingBasis,policySha256:digest(shipping[0])}
}
function parseProduct(r,html,observedAt){
 if(!validRef(r)||typeof html!=='string'||!Number.isFinite(observedAt))throw Error('Invalid FoilCity reference or observation')
 const h1=[...html.matchAll(/<h5\b[^>]*class=["\'][^"\']*fw-700[^"\']*mb-10px[^"\']*["\'][^>]*>([\s\S]*?)<\/h5>/gi)].map(m=>text(m[1]))
 if(h1.length!==1||h1[0]!==r.sourceTitle)throw Error('Changed FoilCity product title')
 const ids=[...html.matchAll(/const productId\s*=\s*([0-9]+)\s*;/g)]
 const productButtons=[...html.matchAll(/<button\b[^>]*\bid=["']fcc-add-to-cart-btn["'][^>]*>/gi)]
 if(ids.length!==1||Number(ids[0][1])!==r.productId||productButtons.length!==1||Number(attr(productButtons[0][0],'data-product-id'))!==r.productId)throw Error('Changed FoilCity product identity')
 const image=[...html.matchAll(/<img\b[^>]*>/gi)].some(m=>{const u=attr(m[0],'src');return (u?.startsWith('/')?origin+u:u)===r.languageProof.imageUrl&&attr(m[0],'alt')===r.sourceTitle})
 if(!image)throw Error('Changed reviewed FoilCity English scan')
 const details=new Map([...html.matchAll(/<dt>([^<]+)<\/dt>\s*<dd>([\s\S]*?)<\/dd>/gi)].map(m=>[text(m[1]),text(m[2])]))
 if(details.get('Game')!=='Pokémon'||details.get('Set')!==r.setName)throw Error('Changed FoilCity game or set')
 const facts=publishedConditionPrice(html,{id:r.conditionId,label:r.condition,ref_value:'nm'})
 const {priceMinor:price,basePriceMinor:base,salePriceMinor:sale,stock,shippingMinor,shippingBasis}=facts
 if(stock===0)return []
 return [{key:r.catalogKey,country:'CA',grade:'raw',seller:'Foil City Cards · NM',url:r.sourceURL,currency:'CAD',priceMinor:price,shippingMinor,shippingBasis,available:true,
  source,productId:r.productId,conditionId:r.conditionId,condition:r.condition,finish:r.finish,stock,basePriceMinor:base,salePriceMinor:sale,
  observedAt:new Date(observedAt).toISOString(),expiresAt:observedAt+ttl,sourceHtmlSha256:digest(html),imageSha256:r.languageProof.imageSha256,
  policyUrl:r.sourceURL,policySha256:facts.policySha256,taxInclusion:'unknown',taxInclusiveTotalVerified:false,
  notice:(shippingMinor===null?'캐나다 배송비 미확인':'캐나다 배송비 포함')+' · 세금 포함 여부 미확인 · 판매처 NM 상태 · 자동 공개 할인가만 적용 · 주문 전 재고 재확인'}]
}
function createProvider(options={}){
 const pinned=options.manifest||manifest,clock=options.clock||Date.now,pause=options.sleep||sleep,fetcher=options.fetchBounded||((...args)=>require('./upstream').fetchBounded(...args)),getPool=options.getPool||(()=>require('./db').getPool())
 if(pinned.version!=='foilcity-en-primary-20261130'||pinned.primaryCommit!=='f4c5c759a18d154fba6de71d96c49a56eac73602'||!Array.isArray(pinned.references)||!pinned.references.length)throw Error('Invalid FoilCity manifest')
 const byKey=new Map(),ids=new Set()
 for(const r of pinned.references){if(!validRef(r)||byKey.has(r.catalogKey)||ids.has(r.productId))throw Error('Invalid duplicate FoilCity map');byKey.set(r.catalogKey,r);ids.add(r.productId)}
 const budget=options.lookupBudgetMs??9000
 if(!Number.isSafeInteger(budget)||budget<1||budget>9000)throw Error('Invalid FoilCity lookup budget')
 const cache=new Map(),flights=new Map()
 let queue=Promise.resolve(),lastStart=null,refreshFlight
 function canonicalHTML(url,background=false){
  if(!/^https:\/\/foilcitycards[.]com\/products\/[-a-z0-9]+\/$/.test(url))return Promise.reject(Error('Invalid FoilCity canonical product URL'))
  const request=queue.then(async()=>{
   const wait=lastStart===null?0:lastStart+5100-clock();if(wait>0)await pause(wait);lastStart=clock()
   const response=await fetcher(url,{timeoutMs:background?15000:4500,maxBytes:1048576,contentType:/^text\/html\b/i,headers:{'User-Agent':'Pocketbook/1.0 (bounded public price refresh)'}})
   if(!Buffer.isBuffer(response.bytes)||response.bytes.length>1048576)throw Error('Invalid FoilCity HTML size')
   return response
  })
  queue=request.then(()=>{},()=>{});return request
 }
 function load(r,background=false){
  const cached=cache.get(r.catalogKey);if(cached&&cached.until>clock()+budget)return Promise.resolve(cached)
  if(!flights.has(r.catalogKey)){
   const job=canonicalHTML(r.sourceURL,background).then(response=>{
    const observedAt=clock(),rows=parseProduct(r,response.bytes.toString('utf8'),observedAt),snapshot={rows,observedAt,until:observedAt+ttl}
    cache.set(r.catalogKey,snapshot);return snapshot
   }).catch(error=>{
    cache.delete(r.catalogKey)
    if(!error.code||typeof error.code==='number')throw Object.assign(new Error(error.message,{cause:error}),{code:'FOILCITY_PRODUCT_'+r.productId})
    throw error
   }).finally(()=>flights.delete(r.catalogKey))
   flights.set(r.catalogKey,job)
  }
  return flights.get(r.catalogKey)
 }
 async function offers({key,country,grade}){
  if(country!=='CA'||grade!=='raw'||!byKey.has(key))return []
  let timer
  try{const snapshot=await Promise.race([load(byKey.get(key)),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),budget)})]);return snapshot?snapshot.rows.filter(r=>r.expiresAt>clock()):[]}catch{return []}finally{clearTimeout(timer)}
 }
 async function replace(rows,observedAt){
  const c=await getPool().getConnection()
  try{
   await c.beginTransaction();await c.execute('SELECT pg_advisory_xact_lock(183562708, 30)')
   const [[latest]]=await c.execute("SELECT GREATEST((SELECT MAX(observed_at) FROM market_foilcity_purchase_offers),(SELECT observed_at FROM market_foilcity_refresh_state WHERE source='foilcity-expanded')) AS observed")
   if(latest?.observed&&Date.parse(latest.observed)>observedAt){await c.rollback();return false}
   await c.execute("DELETE FROM market_foilcity_purchase_offers WHERE source='foilcity-expanded'")
   for(const r of rows)await c.execute('INSERT INTO market_foilcity_purchase_offers (source,market_key,product_id,condition_id,product_url,country,grade,condition_label,seller,currency,price_minor,base_price_minor,sale_price_minor,shipping_minor,shipping_basis,stock,observed_at,expires_at,html_sha256,image_sha256,policy_sha256,tax_inclusion) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[source,r.key,r.productId,r.conditionId,r.url,'CA','raw',r.condition,r.seller,'CAD',r.priceMinor,r.basePriceMinor,r.salePriceMinor,r.shippingMinor,r.shippingBasis,r.stock,r.observedAt,new Date(Date.parse(r.observedAt)+maxAge).toISOString(),r.sourceHtmlSha256,r.imageSha256,r.policySha256,'unknown'])
   await c.execute("INSERT INTO market_foilcity_refresh_state(source,observed_at) VALUES('foilcity-expanded',?) ON CONFLICT(source) DO UPDATE SET observed_at=EXCLUDED.observed_at",[new Date(observedAt).toISOString()])
   await c.commit();return true
  }catch(error){await c.rollback();throw error}finally{c.release()}
 }
 function refreshOffers(now=clock()){
  if(!Number.isFinite(now)||now>clock()+300000||clock()-now>maxAge)return Promise.reject(Error('Invalid FoilCity refresh time'))
  if(!refreshFlight)refreshFlight=(async()=>{const rows=[];for(const r of byKey.values())rows.push(...(await load(r,true)).rows);const replaced=await replace(rows,clock());return {source,rows:rows.length,keyCount:new Set(rows.map(r=>r.key)).size,products:byKey.size,replaced}})().finally(()=>{refreshFlight=undefined})
  return refreshFlight
 }
 return {offers,refreshOffers,canonicalHTML,has:key=>byKey.has(key),keys:()=>[...byKey.keys()]}
}
module.exports={...createProvider(),createProvider,parseProduct,publishedConditionPrice,validRef,manifest}
