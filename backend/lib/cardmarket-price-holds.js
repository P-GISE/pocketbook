const rows=require('./cardmarket-price-holds.json')
const positive=value=>/^[1-9]\d*$/.test(String(value))?String(value):null
const held=new Map()
for(const row of rows){
 if(!/^tcgdex:(en|ja):[\w.-]+$/.test(row.key)||!positive(row.productId))throw Error('Invalid Cardmarket hold')
 if(!held.has(row.key))held.set(row.key,new Set())
 held.get(row.key).add(String(row.productId))
}
function isHeldProduct(key,id){return Boolean(positive(id)&&held.get(key)?.has(String(id)))}
function linkedProductId(input){
 try{
  const url=new URL(input)
  if(url.protocol!=='https:'||!['cardmarket.com','www.cardmarket.com'].includes(url.host)||url.username||url.password)return null
  return positive(url.searchParams.get('idProduct'))
 }catch{return null}
}
function filterCardmarketQuotes(key,quotes,rawProductId=null){
 if(!held.has(key)||!Array.isArray(quotes))return quotes
 return quotes.flatMap(quote=>{
  if(quote?.provider!=='cardmarket')return [quote]
  const explicit=positive(quote.productId)||positive(quote.idProduct)
  const linked=linkedProductId(quote.purchaseUrl),id=explicit||linked||positive(rawProductId)
  if(!id||isHeldProduct(key,id))return []
  if(quote.purchaseUrl&&(!linked||linked!==id))return [{...quote,purchaseUrl:explicit?'https://www.cardmarket.com/en/Pokemon/Products?idProduct='+explicit:null}]
  return [{...quote}]
 })
}
function sanitizeCardmarketCard(key,card){
 if(!held.has(key)||!card||typeof card!=='object')return card
 card=structuredClone(card)
 const cleanPricing=(pricing,fallback=null)=>{
  if(!pricing||typeof pricing!=='object')return pricing
  const result={...pricing},id=positive(pricing.cardmarket?.idProduct)||positive(fallback)
  if(pricing.cardmarket&&(!id||isHeldProduct(key,id)))delete result.cardmarket
  return result
 }
 const cleanThirdParty=thirdParty=>{
  if(!thirdParty||typeof thirdParty!=='object')return thirdParty
  const result={...thirdParty}
  if(Object.hasOwn(result,'cardmarket')&&(!positive(result.cardmarket)||isHeldProduct(key,result.cardmarket)))delete result.cardmarket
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
module.exports={isHeldProduct,linkedProductId,filterCardmarketQuotes,sanitizeCardmarketCard}
