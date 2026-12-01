const {setTimeout:sleep}=require('node:timers/promises')
const {createHash}=require('node:crypto')
const baseMapping=require('./trainers-cash-reference-map.json')
const standardApproval=require('./trainers-standard-approval-20261201.json')
const promoApproval=require('./trainers-promo-approval-20261201.json')
const mirrorApproval=require('./trainers-mirror-approval.json')
const extraMirrorApproval=require('./trainers-mirror-extra-approval.json')
const SOURCE='trainers',URL='https://buy.trainers.kr/series/M3',MAX_AGE=48*3600000
const normalize=value=>String(value??'').replace(/\s+/gu,'').toLocaleLowerCase('ko')
const number=value=>/^\d+$/.test(String(value))?String(Number(value)):''
const standardByKey=new Map(),standardBySourceId=new Map()
const standardFields=['key','sourceId','name','setCode','number','total','rarity','finish']
if(standardApproval.version!=='trainers-standard-physical-20261201'||!Array.isArray(standardApproval.records)||standardApproval.records.length!==18)throw Error('Invalid Trainers standard approval')
for(const r of standardApproval.records){
 if(!r||typeof r!=='object')throw Error('Invalid Trainers standard approval')
 const item=baseMapping.find(x=>x.key===r.key),s=r.sourceIdentity
 if(!/^pokemon-korea:ko:[A-Z0-9-]+$/.test(r.key)||!/^[a-z0-9]+-\d+$/.test(r.sourceId)||r.finish!=='standard'||!item||!standardFields.every(k=>item[k]===r[k])||
  baseMapping.some(x=>x!==item&&(x.key===r.key||x.sourceId===r.sourceId))||
  s?.id!==r.sourceId||s.game!=='pokemon'||s.series!==r.setCode||s.name!==r.name||number(s.card_number)!==r.number||s.rarity!==r.rarity||s.image_url!==r.sourceImageURL||s.image_text!==null||s.min_grade_required!==null||
  !/^https:\/\/zivkpftiydmknujgkzif[.]supabase[.]co\/storage\/v1\/object\/public\/card-images\/buysite\/[\w.-]+[.](?:jpg|png)$/.test(r.sourceImageURL)||
  r.officialURL!=='https://pokemoncard.co.kr/cards/detail/'+r.key.split(':').at(-1)||!/^https:\/\/pokemoncard[.]co[.]kr\/public-assets\/home\/data\/cards[.]image_www\/data\/wmimages\//.test(r.officialImageURL)||
  !normalize(r.officialImageURL).endsWith('/'+normalize(r.setCode)+'_'+r.printedNumber+'.webp?w=512')||number(r.printedNumber)!==r.number||number(r.printedDenominatorLiteral)!==String(r.total)||normalize(r.officialSetLogoCode)!==normalize(r.setCode)||
  (r.rarity==='-'?r.officialRarityLiteral!=='':r.officialRarityLiteral!==r.rarity)||![r.sourceImageSha256,r.officialImageSha256,r.officialHTMLSha256].every(x=>/^[a-f0-9]{64}$/.test(x))||standardByKey.has(r.key)||standardBySourceId.has(r.sourceId))throw Error('Invalid Trainers standard approval: '+r.key)
 standardByKey.set(r.key,r);standardBySourceId.set(r.sourceId,r)
}
function standardIdentity(item,row){
 const approved=standardByKey.get(item.key)||standardBySourceId.get(item.sourceId)
 return !approved||(standardFields.every(k=>item[k]===approved[k])&&row?.image_url===approved.sourceImageURL&&row.image_text===approved.sourceIdentity.image_text)
}
if(promoApproval.version!=='trainers-promo-030-mp-physical-20261201'||!Array.isArray(promoApproval.records)||promoApproval.records.length!==1)throw Error('Invalid Trainers promo approval')
const promo=promoApproval.records[0],promoSource=promo?.sourceIdentity
if(!promo||promo.key!=='pokemon-korea:ko:MP000000030'||promo.sourceId!=='p-30'||promo.setCode!=='P'||promo.number!=='30'||promo.total!==0||promo.rarity!=='-'||promo.finish!=='standard'||
 promo.canonicalSetCode!=='M-P'||promo.printedNumber!=='030'||promo.printedDenominatorLiteral!=='M-P'||promo.officialSetLogoCode!=='promo'||promo.officialRarityLiteral!==''||
 promoSource?.id!==promo.sourceId||promoSource.game!=='pokemon'||promoSource.series!==promo.setCode||promoSource.name!==promo.name||number(promoSource.card_number)!==promo.number||promoSource.rarity!==promo.rarity||promoSource.printed_in!==null||promoSource.image_url!==promo.sourceImageURL||promoSource.image_text!==null||promoSource.min_grade_required!==null||
 !/^https:\/\/zivkpftiydmknujgkzif[.]supabase[.]co\/storage\/v1\/object\/public\/card-images\/buysite\/[\w.-]+[.](?:jpg|png)$/.test(promo.sourceImageURL)||
 promo.officialURL!=='https://pokemoncard.co.kr/cards/detail/MP000000030'||promo.officialImageURL!=='https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/MEGA/M-P/M-P_030.webp?w=512'||
 ![promo.sourceImageSha256,promo.officialImageSha256,promo.officialHTMLSha256].every(x=>/^[a-f0-9]{64}$/.test(x))||
 promo.registry?.catalog_key!==promo.key||promo.registry.set_code!=='M-P'||promo.registry.printed_number!=='030'||promo.registry.printed_total!=='M-P'||
 baseMapping.some(r=>r.key===promo.key||r.sourceId===promo.sourceId))throw Error('Invalid Trainers promo approval')
const promoMapping=Object.fromEntries(standardFields.map(k=>[k,promo[k]]))
function approvedPromo(item){return standardFields.every(k=>item[k]===promoMapping[k])}
function promoIdentity(item,row){
 return (item.key!==promo.key&&item.sourceId!==promo.sourceId)||(approvedPromo(item)&&row?.image_url===promo.sourceImageURL&&row.image_text===null&&(row.printed_in??null)===promoSource.printed_in)
}
const mirrorByKey=new Map(),mirrorSourceIds=new Set()
function reviewedFinish(r){
 if(r.setCode==='sv2a')return /^pokemon-korea:ko:BS2023014\d{3}m$/.test(r.key)&&/^sv2a-\d{1,3}-m$/.test(r.sourceId)&&r.total===165&&['C','U','R'].includes(r.rarity)&&r.finish==='monster_ball_mirror'&&r.review==='trainers-sv2a-monster-ball-physical-20261130'&&r.pattern==='repeated_ball_without_M'
 if(r.setCode==='sv8a')return /^pokemon-korea:ko:BS2024019\d{3}m$/.test(r.key)&&/^sv8a-\d{1,3}-m$/.test(r.sourceId)&&r.total===187&&r.rarity==='-'&&r.officialRarityLiteral===''&&r.canonicalName===r.name&&r.finish==='monster_ball_mirror'&&r.review==='trainers-sv8a-monster-ball-physical-20261130'&&r.pattern==='single_ball_without_M_over_hexagons'
 return r.setCode==='sv4a'&&r.key==='pokemon-korea:ko:BS2024001055m'&&r.sourceId==='sv4a-55-h'&&r.number==='55'&&r.printedNumber==='055'&&r.total===190&&r.rarity==='-'&&r.officialRarityLiteral===''&&r.name==='피카츄 (홀로)'&&r.canonicalName==='피카츄'&&r.finish==='grid_holo_mirror'&&r.review==='trainers-sv4a-pikachu-grid-physical-20261130'&&r.pattern==='geometric_square_holo'
}
function primaryMirrorImage(r){
 const p=r.primaryEvidence,feature=r.officialFeatureImageURL
 const file=r.setCode==='sv2a'?'SV2a/SV2a_'+r.printedNumber+'_m.webp':r.setCode==='sv8a'?'SV8a/SV8a_'+r.printedNumber+'_m.webp':'SV4a/SV4a_055m.webp'
 if(feature!=='https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/'+file+'?w=512')return false
 if(p?.kind==='current_fetch')return r.officialImageURL===feature
 return r.key==='pokemon-korea:ko:BS2023014150m'&&p?.kind==='previously_verified_readonly_index'&&p.currentFeatureImageHTTPStatus===403&&p.networkRequests===0&&
  p.originalSourceURL==='https://cards.image.pokemonkorea.co.kr/data/wmimages/SV/SV2a/SV2a_150_m.png?w=512'&&r.officialImageURL===p.originalSourceURL&&p.originalSourceSha256===r.officialImageSha256&&/^[a-f0-9]{64}$/.test(p.thumbnailSha256)
}
if(mirrorApproval.version!=='trainers-sv2a-monster-ball-20261130'||!Array.isArray(mirrorApproval.records))throw Error('Invalid Trainers mirror approval')
if(extraMirrorApproval.version!=='trainers-physical-finish-extra-20261130'||!Array.isArray(extraMirrorApproval.records))throw Error('Invalid Trainers extra mirror approval')
const reviewedRecords=mirrorApproval.records.concat(extraMirrorApproval.records)
for(const r of reviewedRecords){
 if(!reviewedFinish(r)||r.sourceIdentity?.id!==r.sourceId||r.sourceIdentity.game!=='pokemon'||r.sourceIdentity.series!==r.setCode||r.sourceIdentity.name!==r.name||number(r.sourceIdentity.card_number)!==r.number||r.sourceIdentity.rarity!==r.rarity||r.sourceIdentity.image_url!==r.sourceImageURL||r.sourceIdentity.image_text!==null||r.sourceIdentity.min_grade_required!==null||
 !/^https:\/\/zivkpftiydmknujgkzif[.]supabase[.]co\/storage\/v1\/object\/public\/card-images\/buysite\/[\w.-]+[.](?:jpg|png)$/.test(r.sourceImageURL)||
 r.officialURL!=='https://pokemoncard.co.kr/cards/detail/'+r.key.split(':').at(-1)||!primaryMirrorImage(r)||number(r.printedNumber)!==r.number||
 ![r.sourceImageSha256,r.officialImageSha256,r.officialHTMLSha256].every(x=>/^[a-f0-9]{64}$/.test(x))||mirrorByKey.has(r.key)||mirrorSourceIds.has(r.sourceId)||baseMapping.some(p=>p.key===r.key||p.sourceId===r.sourceId))throw Error('Invalid Trainers mirror approval: '+r.key)
 mirrorByKey.set(r.key,r);mirrorSourceIds.add(r.sourceId)
}
const mapping=baseMapping.concat(reviewedRecords.map(r=>Object.fromEntries(['key','sourceId','name','setCode','number','total','rarity','finish'].map(k=>[k,r[k]]))),promoMapping)
function approvedMirror(item){const p=mirrorByKey.get(item.key);return !!p&&['key','sourceId','name','setCode','number','total','rarity','finish'].every(k=>item[k]===p[k])}
const mirrorLabel=item=>item.finish==='grid_holo_mirror'?'격자 홀로 미러판':'몬스터볼 미러판'
const mirrorIdentityError=item=>Object.assign(Error('Changed Trainers mirror identity'),{code:'TRAINERS_MIRROR_IDENTITY_'+item.sourceId})
function parseCatalog(html){
 const values=[]
 for(const match of html.matchAll(/self\.__next_f\.push\((.*?)\)<\/script>/gs)){
  const chunk=JSON.parse(match[1]);if(typeof chunk[1]==='string')values.push(chunk[1])
 }
 const text=values.join('')
 const read=key=>{
  const token='"'+key+'":',i=text.indexOf(token)
  if(i<0)throw Error('Missing Trainers '+key)
  let start=i+token.length,depth=0,quoted=false,escape=false
  for(let p=start;p<text.length;p++){
   const char=text[p]
   if(quoted){if(escape)escape=false;else if(char==='\\')escape=true;else if(char==='"')quoted=false;continue}
   if(char==='"')quoted=true
   else if(char==='['||char==='{')depth++
   else if(char===']'||char==='}'){if(--depth===0)return JSON.parse(text.slice(start,p+1))}
  }
  throw Error('Invalid Trainers '+key)
 }
 const cards=read('allCards'),totals=read('totalByCode')
 if(!Array.isArray(cards)||!cards.length||!totals||typeof totals!=='object')throw Error('Invalid Trainers catalog')
 return {cards,totals}
}
function uniqueRows(rows){
 const index=new Map()
 for(const row of rows){
  if(!row||typeof row.id!=='string'||index.has(row.id))throw Error('Duplicate or invalid Trainers card')
  index.set(row.id,row)
 }
 return index
}
function identity(item,row,total){
 return standardIdentity(item,row)&&promoIdentity(item,row)&&row?.game==='pokemon'&&normalize(row.series)===normalize(item.setCode)&&normalize(row.name)===normalize(item.name)&&
  number(row.card_number)===item.number&&row.rarity===item.rarity&&total===item.total&&
  row.id===item.sourceId&&row.min_grade_required===null&&
  (item.finish==='standard'?/^[a-z0-9]+-\d+$/.test(row.id):approvedMirror(item)&&Object.entries(mirrorByKey.get(item.key).sourceIdentity).every(([k,v])=>row[k]===v))
}
async function verifyMirrorImages(catalog,items,fetcher,pause=sleep){
 const originals=uniqueRows(catalog.cards),reviewed=items.filter(approvedMirror)
 for(let i=0;i<reviewed.length;i++){
  const item=reviewed[i],p=mirrorByKey.get(item.key),original=originals.get(item.sourceId)
  if(!identity(item,original,catalog.totals[item.setCode]))throw mirrorIdentityError(item)
  let response
  try{response=await fetcher(p.sourceImageURL,{timeoutMs:8000,maxBytes:2097152,contentType:/^image\/(?:jpeg|webp|png)\b/i})}
  catch(error){throw Object.assign(new Error('Trainers reviewed mirror image unavailable',{cause:error}),{code:'TRAINERS_MIRROR_IMAGE_'+item.sourceId})}
  if(!Buffer.isBuffer(response.bytes)||response.bytes.length>2097152||createHash('sha256').update(response.bytes).digest('hex')!==p.sourceImageSha256)throw Object.assign(Error('Changed Trainers mirror image hash'),{code:'TRAINERS_MIRROR_IMAGE_'+item.sourceId})
  if(i+1<reviewed.length)await pause(1000)
 }
}
function available(row){
 if(row.suspended!==false||!Number.isSafeInteger(row.base_price)||row.base_price<=0)return false
 for(const field of ['remaining','base_remaining','buy_remaining']){
  if(Object.hasOwn(row,field)&&row[field]!==null&&(!Number.isSafeInteger(row[field])||row[field]<=0))return false
 }
 // Capped listings need an explicit remaining count; never infer remaining from a configured limit.
 if(row.buy_limit!=null&&!['remaining','base_remaining','buy_remaining'].some(f=>Number.isSafeInteger(row[f])&&row[f]>0))return false
 return true
}
function buildCashRows(catalog,current,items=mapping,now=Date.now()){
 const originals=uniqueRows(catalog.cards),prices=uniqueRows(current),seen=new Set(),result=[]
 for(const item of items){
  if(seen.has(item.key))throw Error('Duplicate Trainers catalog mapping')
  seen.add(item.key)
  const original=originals.get(item.sourceId),price=prices.get(item.sourceId)
  if(approvedMirror(item)&&(original||price)&&(!identity(item,original,catalog.totals[item.setCode])||!identity(item,price,catalog.totals[item.setCode])))throw mirrorIdentityError(item)
  if((!/^pokemon-korea:ko:[A-Z0-9-]+$/.test(item.key)&&!approvedMirror(item))||!identity(item,original,catalog.totals[item.setCode])||
   !identity(item,price,catalog.totals[item.setCode])||!available(original)||!available(price))continue
  result.push({key:item.key,sourceId:item.sourceId,currency:'KRW',amountMinor:price.base_price,
   kind:'cash_reference',condition:'inspection_pending',url:'https://buy.trainers.kr/series/'+encodeURIComponent(item.setCode),
   observedAt:new Date(now).toISOString(),metadata:{condition:'inspection_pending',language:'ko',setCode:item.setCode,
    number:item.number,total:item.total,name:item.name,rarity:item.rarity,finish:item.finish,capacity:'not_confirmed',
    priceBasis:'base_cash_before_inspection',cashOrPoints:'cash',boostedPriceExcluded:true,
    ...(approvedPromo(item)?{canonicalSetCode:promo.canonicalSetCode,printedNumber:promo.printedNumber,printedDenominatorLiteral:promo.printedDenominatorLiteral,officialURL:promo.officialURL,sourceImageSha256:promo.sourceImageSha256,officialImageSha256:promo.officialImageSha256}:{}),
    ...(approvedMirror(item)?{variantLabel:mirrorLabel(item),sourceImageSha256:mirrorByKey.get(item.key).sourceImageSha256,officialImageSha256:mirrorByKey.get(item.key).officialImageSha256,officialURL:mirrorByKey.get(item.key).officialURL,
     ...(item.setCode!=='sv2a'?{canonicalName:mirrorByKey.get(item.key).canonicalName,primaryRarityLiteral:mirrorByKey.get(item.key).officialRarityLiteral}:{})}:{})}})
 }
 return result
}
async function replaceCashRows(rows,pool){
 const connection=await pool.getConnection()
 try{
  await connection.beginTransaction()
  await connection.execute('SELECT pg_advisory_xact_lock(706278019)')
  const [[latest]]=await connection.execute("SELECT MAX(observed_at) AS observed FROM market_cash_references WHERE source='trainers'")
  if(rows.length&&latest?.observed&&Date.parse(latest.observed)>Date.parse(rows[0].observedAt)){await connection.rollback();return}
  await connection.execute("DELETE FROM market_cash_references WHERE source='trainers'")
  for(let i=0;i<rows.length;i+=200){
   const batch=rows.slice(i,i+200)
   await connection.execute('INSERT INTO market_cash_references (catalog_key,source,source_card_id,currency,amount_minor,source_url,observed_at,metadata) VALUES '+batch.map(()=>'(?,?,?,?,?,?,?,?::jsonb)').join(','),
    batch.flatMap(r=>[r.key,SOURCE,r.sourceId,r.currency,r.amountMinor,r.url,r.observedAt,JSON.stringify(r.metadata)]))
  }
  await connection.commit()
 }catch(error){await connection.rollback();throw error}finally{connection.release()}
}
async function cashReferences({key,grade,country},options={}){
 const db=options.pool?null:require('./db')
 const enabled=options.enabled??(db.dialect==='postgres'&&process.env.POCKETBOOK_MARKET_PRICE_HISTORY==='1')
 if(!enabled||country!=='KR'||grade!=='raw'||(!/^pokemon-korea:ko:[A-Z0-9-]+$/.test(key)&&!mirrorByKey.has(key)))return []
 const item=mapping.find(row=>row.key===key)
 if(!item)return []
 const now=options.now??Date.now()
 try{
  const [rows]=await (options.pool??db.getPool()).execute("SELECT source_card_id,currency,amount_minor,source_url,observed_at,metadata FROM market_cash_references WHERE catalog_key=? AND source='trainers' AND observed_at>=CURRENT_TIMESTAMP-INTERVAL '48 hours' AND observed_at<=CURRENT_TIMESTAMP",[key])
  return rows.filter(r=>r.source_card_id===item.sourceId&&r.currency==='KRW'&&Number.isSafeInteger(r.amount_minor)&&r.amount_minor>0&&
   Number.isFinite(Date.parse(r.observed_at))&&Date.parse(r.observed_at)<=now&&now-Date.parse(r.observed_at)<=MAX_AGE&&r.metadata?.condition==='inspection_pending'&&r.metadata?.priceBasis==='base_cash_before_inspection'&&r.metadata?.finish===item.finish&&normalize(r.metadata?.name)===normalize(item.name)&&r.metadata?.setCode===item.setCode&&r.metadata?.number===item.number&&r.metadata?.total===item.total&&
   r.source_url==='https://buy.trainers.kr/series/'+encodeURIComponent(item.setCode)&&(!approvedPromo(item)||(r.metadata?.canonicalSetCode===promo.canonicalSetCode&&r.metadata?.printedNumber===promo.printedNumber&&r.metadata?.printedDenominatorLiteral===promo.printedDenominatorLiteral&&r.metadata?.sourceImageSha256===promo.sourceImageSha256))&&(!approvedMirror(item)||(r.metadata?.variantLabel===mirrorLabel(item)&&r.metadata?.sourceImageSha256===mirrorByKey.get(item.key).sourceImageSha256))).map(r=>({source:'trainers',sourceCountry:'KR',inspectionRequired:true,conditionNote:'국내 매입처 기준 · '+(approvedMirror(item)?mirrorLabel(item)+' · ':'')+'검수 전 현금 기준가 · 상태 검수 후 감액될 수 있습니다',seller:'트레이너스',kind:'cash_reference',
    label:'검수 전 현금 매입 기준가',currency:r.currency,amountMinor:r.amount_minor,url:r.source_url,observedAt:r.observed_at,
    condition:'inspection_pending',notice:'실물 검수 후 상태에 따라 감액되거나 매입이 거절될 수 있습니다. 확정 매입가가 아닙니다.'}))
 }catch(error){console.error('Cash reference lookup failed',error.code||'UNKNOWN');return []}
}
async function refreshCashReferences(now=Date.now(),options={}){
 const db=options.pool?null:require('./db')
 if(!(options.enabled??(db.dialect==='postgres'&&process.env.POCKETBOOK_MARKET_PRICE_HISTORY==='1')))return
 const fetcher=options.fetchBounded??require('./upstream').fetchBounded
 const response=await fetcher(URL,{timeoutMs:20000,maxBytes:4194304,contentType:/^text\/html\b/i})
 const catalog=parseCatalog(response.bytes.toString('utf8'))
 if(catalog.cards.length<1000)throw Error('Incomplete Trainers catalog')
 const ids=new Set(catalog.cards.map(x=>x.id))
 if(mapping.some(x=>!ids.has(x.sourceId)))throw Error('Incomplete Trainers catalog: missing mapped card')
 await verifyMirrorImages(catalog,mapping,fetcher,options.sleep??sleep)
 const expected=mapping.map(x=>x.sourceId)
 const current=[]
 for(let i=0;i<expected.length;i+=100){
  const ids=expected.slice(i,i+100)
  const result=await fetcher('https://buy.trainers.kr/api/cards/prices',{timeoutMs:20000,maxBytes:1048576,contentType:/^application\/json\b/i,
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids})})
  const parsed=JSON.parse(result.bytes.toString('utf8'))
  if(!Array.isArray(parsed.cards)||parsed.cards.length!==ids.length||parsed.cards.some(x=>!ids.includes(x.id)))throw Error('Incomplete Trainers prices')
  current.push(...parsed.cards)
  if(i+100<expected.length)await (options.sleep??sleep)(1000)
 }
 const rows=buildCashRows(catalog,current,mapping,now)
 await replaceCashRows(rows,options.pool??db.getPool())
 console.log('Trainers cash references refreshed',rows.length)
 return rows.length
}
module.exports={parseCatalog,buildCashRows,replaceCashRows,cashReferences,refreshCashReferences,verifyMirrorImages}
