const {getPool,dialect}=require('./db')
const {isExpectedCardmarketProduct}=require('./cardmarket-price-holds')
const maxAge=24*60*60*1000
const finishes={n:'일반',h:'홀로',r:'리버스 홀로'}
function minorAmount(value){
 if(!['string','number'].includes(typeof value)||!/^\d+(?:\.\d{1,2})?$/.test(String(value)))return null
 const [whole,fraction='']=String(value).split('.')
 const amount=Number(whole)*100+Number(fraction.padEnd(2,'0'))
 return Number.isSafeInteger(amount)&&amount>0?amount:null
}
function sourceTime(value,now=Date.now()){
 if(value instanceof Date)value=value.toISOString()
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})?$/.test(value))return null
 // PokéWallet's timezone-free updated_at is interpreted as UTC, never host-local time.
 const parsed=Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/.test(value)?value:value+'Z')
 return Number.isFinite(parsed)&&parsed<=now&&now-parsed<=maxAge?new Date(parsed).toISOString():null
}
function publicQuote(row,key,now=Date.now()){
 const provider=row.provider, id=String(row.provider_product_id),observedAt=sourceTime(row.source_updated_at,now)
 if(!['TCGplayer','Cardmarket'].includes(provider)||!/^\d+$/.test(id)||Number(id)<=0||
  typeof row.source_product_id!=='string'||!row.source_product_id||!finishes[row.finish]||!observedAt||
  !Number.isSafeInteger(row.amount_minor)||row.amount_minor<=0||!['en','ja'].includes(row.language)||
  (provider==='TCGplayer'&&(row.currency!=='USD'||row.field!=='market'))||
  (provider==='Cardmarket'&&(row.currency!=='EUR'||row.field!=='trend'||!isExpectedCardmarketProduct(key,id))))return null
 return {source:'PokéWallet',provider,sourceProductId:row.source_product_id,providerProductId:id,
  finish:finishes[row.finish],currency:row.currency,amountMinor:row.amount_minor,observedAt,
  url:provider==='TCGplayer'?'https://www.tcgplayer.com/product/'+id:'https://www.cardmarket.com/en/Pokemon/Products?idProduct='+id,
  languageScope:provider==='Cardmarket'?'mixed':row.language,
  languageNote:provider==='Cardmarket'?'여러 거래 언어가 섞인 EUR 참고시세':row.language==='ja'?'일본판 USD 참고시세':'영문판 USD 참고시세',field:row.field,kind:'market_reference'}
}
async function apiReferenceQuotes({key,grade}){
 if(dialect!=='postgres'||process.env.POCKETBOOK_POKEWALLET_REFERENCE!=='1'||grade!=='raw'||!/^tcgdex:(en|ja):[^\s:]+$/.test(key))return []
 try{
  const [rows]=await getPool().execute(`SELECT q.*,l.language FROM pokewallet_reference_quotes q JOIN pokewallet_printing_links l USING(catalog_key,source_product_id,provider,provider_product_id,finish) WHERE q.catalog_key=? AND q.source_updated_at>=CURRENT_TIMESTAMP-INTERVAL '24 hours' AND q.source_updated_at<=CURRENT_TIMESTAMP ORDER BY q.provider,q.finish`,[key])
  return rows.map(row=>publicQuote(row,key)).filter(Boolean)
 }catch{return []}
}
module.exports={minorAmount,sourceTime,publicQuote,apiReferenceQuotes}
const normalized=value=>typeof value==='string'?value.normalize('NFKC').trim().replace(/\s+/g,' '):''
const numberToken=value=>/^[A-Za-z]*\d+[A-Za-z]*$/.test(value)?value.replace(/(^|\D)0+(?=\d)/g,'$1'):value
const sourceFinishes={Normal:'n',Holofoil:'h','Reverse Holofoil':'r'}
const sourceLanguages=new Map(Object.entries({en:'en',eng:'en',ja:'ja',jap:'ja',de:'de',es:'es',fr:'fr',it:'it',pt:'pt',ko:'ko',kor:'ko','zh-cn':'zh-cn','zh-tw':'zh-tw',th:'th',id:'id'}))
const reviewedNames=require('../data/pokewallet-source-names.json')
const nativeEvidenceFields=['key','name','language','setCode','setName','number','total','provider','providerProductId','sourceSha256']
function sourceLanguage(value){return sourceLanguages.get(value)}
function providerId(card,provider){
 try{
  const url=new URL(provider==='TCGplayer'?card.tcgplayer?.url:card.cardmarket?.product_url)
  const hosts=provider==='TCGplayer'?['www.tcgplayer.com','tcgplayer.com']:['www.cardmarket.com','cardmarket.com']
  if(url.protocol!=='https:'||!hosts.includes(url.host)||url.username||url.password)return null
  const id=url.pathname.match(/^\/product\/([1-9]\d*)(?:\/|$)/)?.[1]||(provider==='Cardmarket'?url.searchParams.get('idProduct'):null)
  return /^[1-9]\d*$/.test(id||'')?id:null
 }catch{return null}
}
function reviewedSourceIds(key,set,manifest){
 if(!set||!Array.isArray(manifest))return []
 return [...new Set(reviewedNames.filter(proof=>{
  if(proof.key!==key||sourceLanguage(set.language)!==proof.language||String(set.set_id)!==proof.originSet||set.set_code!==proof.originSetCode||set.name!==proof.setName||!/^[-_A-Za-z0-9]{1,128}$/.test(proof.sourceProductId))return false
  const candidates=manifest.filter(row=>row.provider===proof.provider&&row.providerProductId===proof.providerProductId)
  return candidates.every(row=>row.key===key)&&candidates.some(row=>nativeEvidenceFields.every(field=>row[field]===proof[field])&&proof.finishes.includes(row.finish))
 }).map(proof=>proof.sourceProductId))]
}
Object.assign(module.exports,{reviewedSourceIds})
function nameEvidence(card,set,row,partial=false){
 const info=card.card_info
 if(normalized(row.name)===normalized(info.name)&&(partial||normalized(info.name)===normalized(info.clean_name||info.name)))return true
 return reviewedNames.some(proof=>{
  if(!nativeEvidenceFields.every(field=>row[field]===proof[field])||
   !proof.finishes.includes(row.finish)||card.id!==proof.sourceProductId||info.name!==proof.sourceName||
   ((info.clean_name!==undefined||!partial)&&info.clean_name!==proof.sourceCleanName))return false
  const id=providerId(card,row.provider)
  if((id||!partial)&&id!==proof.providerProductId)return false
  if(info.language!==undefined&&sourceLanguage(info.language)!==proof.language)return false
  if(!partial&&(sourceLanguage(set.language)!==proof.language||String(set.set_id)!==proof.originSet||set.set_code!==proof.originSetCode||set.name!==proof.setName))return false
  if((info.set_id!==undefined||!partial)&&String(info.set_id)!==proof.originSet)return false
  if((info.set_code!==undefined||!partial)&&info.set_code!==proof.originSetCode)return false
  if((info.set_name!==undefined||!partial)&&info.set_name!==proof.setName)return false
  if(!partial&&info.card_number!==proof.number+'/'+proof.total)return false
  return true
 })
}
function matchIdentity(card,set,manifest){
 const info=card?.card_info,language=sourceLanguage(set?.language)
 if(!['en','ja'].includes(language)||!info||(sourceLanguage(info.language)&&sourceLanguage(info.language)!==language)||info.product_type!=='card'||typeof card.id!=='string'||!/^[-_A-Za-z0-9]{1,128}$/.test(card.id)||
  !normalized(info.name)||
  !normalized(set.name)||![normalized(set.name),normalized(set.set_code),String(set.set_id)].includes(normalized(info.set_name))||
  (info.set_id!==undefined&&String(info.set_id)!==String(set.set_id))||
  (info.set_id===undefined&&![String(set.set_id),set.set_code].includes(info.set_code)))return []
 const parts=normalized(info.card_number).split('/').map(s=>numberToken(s.trim()))
 if(parts.length>2||!parts[0])return []
 const result=[]
 for(const provider of ['TCGplayer','Cardmarket']){
  const id=providerId(card,provider)
  if(!id)continue
  const candidates=manifest.filter(row=>row.provider===provider&&row.providerProductId===id)
  if(new Set(candidates.map(row=>row.key)).size!==1)continue
  for(const row of candidates){
   if(row.language!==language||!nameEvidence(card,set,row)||!sameNativeSet(row,set)||
    numberToken(row.number)!==parts[0]||!row.total||(parts.length===2&&numberToken(row.total)!==parts[1])||!finishes[row.finish]||
    (provider==='Cardmarket'&&!isExpectedCardmarketProduct(row.key,id)))continue
   if(provider==='TCGplayer'&&(!Array.isArray(info.variants)||!info.variants.some(v=>sourceFinishes[v]===row.finish)))continue
   result.push({...row,sourceProductId:card.id})
  }
 }
 return result
}
function normalizeQuotes(card,identities,now=Date.now()){
 const result=[]
 for(const identity of identities){
  const provider=identity.provider,source=provider==='TCGplayer'?card.tcgplayer:card.cardmarket
  const rows=Array.isArray(source?.prices)?source.prices:[]
  const eligible=rows.filter(row=>(provider==='TCGplayer'?sourceFinishes[row.sub_type_name]:{normal:'n',holo:'h'}[row.variant_type])===identity.finish)
  if(eligible.length!==1)continue
  const row=eligible[0],amount=minorAmount(provider==='TCGplayer'?row.market_price:row.trend),updated=sourceTime(row.updated_at,now)
  if(!amount||!updated)continue
  result.push({catalog_key:identity.key,source_product_id:card.id,provider,provider_product_id:identity.providerProductId,finish:identity.finish,
   currency:provider==='TCGplayer'?'USD':'EUR',field:provider==='TCGplayer'?'market':'trend',amount_minor:amount,source_updated_at:updated})
 }
 return result
}
Object.assign(module.exports,{matchIdentity,normalizeQuotes,providerId})
function setCode(value){return normalized(value).toLowerCase().replace(/\d+/g,digits=>String(Number(digits)))}
function sameNativeSet(row,set){
 const expected=normalized(row.setName),actual=normalized(set.name)
 if(!expected||!actual)return false
 if(expected===actual)return true
 const nativeCode=setCode(row.setCode),sourceCode=setCode(set.set_code)
 if(!nativeCode||nativeCode!==sourceCode)return false
 const numbered=actual.match(/^([A-Za-z]+\d+(?:\.\d+)?)\s*:\s*(.+)$/)
 if(numbered&&setCode(numbered[1])===sourceCode)return expected===numbered[2]
 const series=actual.match(/^(SM|XY|SWSH|SV|ME) - (.+)$/)
 return Boolean(series&&new RegExp('^'+series[1].toLowerCase()+'\\d').test(sourceCode)&&expected===series[2])
}
Object.assign(module.exports,{sameNativeSet})
function identityConflict(card,set,link){
 const native=link.identity_proof?.native,info=card?.card_info,proof=link.identity_proof
 if(!native||!info||card.id!==link.source_product_id)return false
 if(typeof info.product_type==='string'&&info.product_type!=='card')return true
 if(normalized(info.name)&&!nameEvidence(card,set,native,true))return true
 if(normalized(info.card_number)){
  const parts=normalized(info.card_number).split('/').map(s=>numberToken(s.trim()))
  if(parts.length>2||parts[0]!==numberToken(native.number)||(parts.length===2&&parts[1]!==numberToken(native.total)))return true
 }
 if(info.set_id!==undefined&&info.set_id!==null&&String(info.set_id)!==String(proof.originSet))return true
 if(String(set?.set_id)===String(proof.originSet)){
  if(sourceLanguage(set.language)&&sourceLanguage(set.language)!==native.language)return true
  if(normalized(info.set_name)&&![normalized(set.name),normalized(set.set_code),String(set.set_id)].includes(normalized(info.set_name)))return true
 }
 if(sourceLanguage(info.language)&&sourceLanguage(info.language)!==native.language)return true
 const id=providerId(card,link.provider)
 if(id&&id!==String(link.provider_product_id))return true
 if(link.provider==='TCGplayer'&&Array.isArray(info.variants)&&info.variants.length>0&&info.variants.every(v=>typeof v==='string')&&!info.variants.some(v=>sourceFinishes[v]===link.finish))return true
 return false
}
Object.assign(module.exports,{identityConflict})
