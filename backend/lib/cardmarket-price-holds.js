const rows=require('./cardmarket-price-holds.json')
const primary=require('./cardmarket-primary-identity.json')
const {createHash}=require('node:crypto')
const positive=value=>/^[1-9]\d*$/.test(String(value))?String(value):null
if(primary.version!=='tcgdex-en-price-identity-20261130'||primary.primaryCommit!=='f4c5c759a18d154fba6de71d96c49a56eac73602'||
 primary.primaryIndexSha256!=='eb64bf33a3866238e99d0f23192b30c134362f8e644a0ed00252a86248066c8a'||
 primary.entriesSha256!=='15251049aadbd1a2909ad292c2377b28762f7e0b0bb46fb2ef28719a52511e7a'||
 !Array.isArray(primary.entries)||primary.entries.length!==21431||
 createHash('sha256').update(JSON.stringify(primary.entries)).digest('hex')!==primary.entriesSha256)throw Error('Invalid Cardmarket primary identity provenance')
const expected=new Map()
for(const entry of primary.entries){
 if(!Array.isArray(entry)||entry.length!==2||!/^tcgdex:en:[^\s:]+$/.test(entry[0])||expected.has(entry[0])||
  !Array.isArray(entry[1])||entry[1].some((id,index,ids)=>!Number.isSafeInteger(id)||id<=0||(index>0&&id<=ids[index-1])))throw Error('Invalid Cardmarket primary identity entry')
 expected.set(entry[0],new Set(entry[1].map(String)))
}
const held=new Map()
for(const row of rows){
 if(!/^tcgdex:(en|ja):[\w.-]+$/.test(row.key)||!positive(row.productId))throw Error('Invalid Cardmarket hold')
 if(!held.has(row.key))held.set(row.key,new Set())
 held.get(row.key).add(String(row.productId))
}
function isHeldProduct(key,id){return Boolean(positive(id)&&held.get(key)?.has(String(id)))}
function isExpectedCardmarketProduct(key,id){return !isHeldProduct(key,id)&&(!expected.has(key)||Boolean(positive(id)&&expected.get(key).has(String(id))))}
function linkedProductId(input){
 try{
  const url=new URL(input)
  if(url.protocol!=='https:'||!['cardmarket.com','www.cardmarket.com'].includes(url.host)||url.username||url.password)return null
  return positive(url.searchParams.get('idProduct'))
 }catch{return null}
}
function filterCardmarketQuotes(key,quotes,rawProductId=null){
 if((!held.has(key)&&!expected.has(key))||!Array.isArray(quotes))return quotes
 return quotes.flatMap(quote=>{
  if(quote?.provider!=='cardmarket')return [quote]
  const explicit=positive(quote.productId)||positive(quote.idProduct)
  const linked=linkedProductId(quote.purchaseUrl),id=explicit||linked||positive(rawProductId)
  if(!id||!isExpectedCardmarketProduct(key,id))return []
  if(quote.purchaseUrl&&(!linked||linked!==id))return [{...quote,purchaseUrl:explicit?'https://www.cardmarket.com/en/Pokemon/Products?idProduct='+explicit:null}]
  return [{...quote}]
 })
}
function sanitizeCardmarketCard(key,card){
 if((!held.has(key)&&!expected.has(key))||!card||typeof card!=='object')return card
 card=structuredClone(card)
 const cleanPricing=(pricing,fallback=null)=>{
  if(!pricing||typeof pricing!=='object')return pricing
  const result={...pricing},id=positive(pricing.cardmarket?.idProduct)||positive(fallback)
  if(pricing.cardmarket&&(!id||!isExpectedCardmarketProduct(key,id)))delete result.cardmarket
  return result
 }
 const cleanThirdParty=thirdParty=>{
  if(!thirdParty||typeof thirdParty!=='object')return thirdParty
  const result={...thirdParty}
  if(Object.hasOwn(result,'cardmarket')&&(!positive(result.cardmarket)||!isExpectedCardmarketProduct(key,result.cardmarket)))delete result.cardmarket
  return result
 }
 const rawProductId=positive(card.pricing?.cardmarket?.idProduct)||positive(card.thirdParty?.cardmarket)
 const result={...card}
 if(Array.isArray(card.prices))result.prices=filterCardmarketQuotes(key,card.prices,rawProductId)
 if(card.pricing)result.pricing=cleanPricing(card.pricing,card.thirdParty?.cardmarket)
 if(card.thirdParty)result.thirdParty=cleanThirdParty(card.thirdParty)
 if(Array.isArray(card.variants_detailed))result.variants_detailed=card.variants_detailed.map(variant=>({
  ...variant,
  ...(variant.pricing?{pricing:cleanPricing(variant.pricing,variant.thirdParty?.cardmarket)}:{}),
  ...(variant.thirdParty?{thirdParty:cleanThirdParty(variant.thirdParty)}:{})
 }))
 return result
}
module.exports={isHeldProduct,isExpectedCardmarketProduct,linkedProductId,filterCardmarketQuotes,sanitizeCardmarketCard}
