const express=require('express'),crypto=require('node:crypto')
const {withHeavyWork}=require('../lib/heavy-work')
const {getPool}=require('../lib/db'),{fingerprint}=require('../lib/image-features')
const {searchCards,getRemoteCard,getSetCards,parseKey}=require('../lib/live-catalog')
const {sanitizeCardmarketCard}=require('../lib/cardmarket-price-holds')
const {ensureReference,resolveCachedKey,downloadReference,getCachedImage}=require('../lib/reference-cache')
const {matchRemotePhoto}=require('../lib/photo-catalog')
const {getPreview}=require('../lib/english-promos')
const {query,checkAbort}=require('../lib/request-abort'),{forResponse}=require('../lib/upstream')
const legacyKeys=require('../lib/legacy-catalog-keys.json'),router=express.Router()
let imageRunning=false
const imageQueue=[]
async function imageSlot(signal,load){
 checkAbort(signal)
 if(imageRunning){
  if(imageQueue.length>=32)throw Object.assign(Error('이미지 요청이 많습니다. 잠시 후 다시 시도해주세요.'),{status:429})
  await new Promise((resolve,reject)=>{const ticket={resolve};const abort=()=>{const i=imageQueue.indexOf(ticket);if(i>=0)imageQueue.splice(i,1);reject(signal.reason)};ticket.resolve=()=>{signal.removeEventListener('abort',abort);resolve()};signal.addEventListener('abort',abort,{once:true});imageQueue.push(ticket)})
 }else imageRunning=true
 try{checkAbort(signal);return await load()}finally{const next=imageQueue.shift();if(next)next.resolve();else imageRunning=false}
}
async function proxyImage(key,signal){
 const preview=getPreview(key)
 if(preview){checkAbort(signal);return preview}
 let cached
 try{cached=await getCachedImage(key,{signal})}catch(error){checkAbort(signal);if(error.status)throw error}
 if(cached)return cached
 return imageSlot(signal,async()=>{const card=await getRemoteCard(key,{signal});return downloadReference(card,{signal})})
}
const handle=fn=>async(req,res,next)=>{try{await fn(req,res)}catch(error){if(res.destroyed)return;if(error.status)return res.status(error.status).json({error:error.message});if(error.code||/database/i.test(error.message))return res.status(503).json({error:'사진 인식 캐시에 연결하지 못했습니다.'});next(error)}}
function sendImage(req,res,bytes,mime,hash){hash=hash||crypto.createHash('sha256').update(bytes).digest('hex');res.set({'Content-Type':mime,'X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=3600','ETag':`"${hash}"`});if(req.headers['if-none-match']===`"${hash}"`)return res.status(304).end();res.send(bytes)}
async function keyForId(id,signal){return legacyKeys[id]||await resolveCachedKey(id,{signal})}
async function priceResponse(key,signal,refresh=false){
 if(typeof key==='string'&&(key.startsWith('pokemon-korea:ko:')||key.startsWith('official-printing:ko:'))&&require('../lib/compact-photo-index').getCompactImage(key))return {
  prices:[],checkedAt:null,lastSuccessAt:null,cached:false,stale:false,preferredVariant:'unspecified',
  status:'unsupported_source',source:'https://pokemoncard.co.kr/cards'
 }
 let remote
 try{remote=await getRemoteCard(key,{signal,refresh,withCacheInfo:true})}catch(error){
  if(signal)checkAbort(signal)
  if((error.status===404||(error.status>=500&&error.status<=599))&&require('../lib/compact-photo-index').getCompactImage(key))return {
   prices:[],checkedAt:null,lastSuccessAt:null,cached:false,stale:false,preferredVariant:'unspecified',status:'temporarily_unavailable'
  }
  throw error
 }
 const {value:remoteCard,cached,checkedAt}=remote,card=sanitizeCardmarketCard(key,remoteCard),prices=card.prices||[]
 return {prices,checkedAt,lastSuccessAt:prices.length?checkedAt:null,cached,stale:false,preferredVariant:'unspecified',status:key.startsWith('pokemon-korea:')?'unsupported_source':prices.length?'live':'no_data',source:card.source}
}
router.get('/status',handle(async(req,res)=>{const [[count]]=await getPool().query('SELECT COUNT(*) AS cards FROM card_images');res.set('Cache-Control','no-store').json({cards:Number(count.cards),mode:'live-api',cacheOnly:true,source:'TCGdex / Pokémon Korea',fullImport:null})}))
router.get('/',handle(async(req,res)=>forResponse(res,async signal=>{const limit=Math.min(100,Math.max(1,parseInt(req.query.limit,10)||24)),offset=Math.max(0,parseInt(req.query.offset,10)||0);res.set('Cache-Control','no-store').json(await searchCards({q:String(req.query.q||'').trim().slice(0,100),language:String(req.query.language||'all'),limit,offset,signal}))})))
router.get('/set',handle(async(req,res)=>forResponse(res,async signal=>{
 const limit=req.query.limit===undefined?24:Number(req.query.limit),offset=req.query.offset===undefined?0:Number(req.query.offset)
 res.set('Cache-Control','no-store').json(await getSetCards({language:req.query.language,setCode:req.query.setCode,limit,offset,signal}))
})))
router.get('/index-image/:key',handle(async(req,res)=>forResponse(res,async signal=>{
 const image=await require('../lib/catalog-photo-index').getIndexImage(req.params.key,{signal})
 if(!image)return res.sendStatus(404)
 checkAbort(signal);sendImage(req,res,image.bytes,image.mime,image.hash)
})))
router.get('/compact-image/:key',handle(async(req,res)=>forResponse(res,async signal=>{
 const image=require('../lib/compact-photo-index').getCompactImage(req.params.key)
 if(!image)return res.sendStatus(404)
 checkAbort(signal);sendImage(req,res,image.bytes,image.mime,image.hash)
})))
router.get('/remote/:key/image',handle(async(req,res)=>forResponse(res,async signal=>{const image=await proxyImage(req.params.key,signal);checkAbort(signal);sendImage(req,res,image.bytes,image.mime,image.hash)})))
router.get('/remote/:key/edges',handle(async(req,res)=>forResponse(res,async signal=>{const reference=await ensureReference(req.params.key,{signal});const [[feature]]=await query(getPool(),'SELECT edge_png FROM card_recognition_features WHERE card_id=?',[reference.id],signal);if(!feature)return res.sendStatus(404);sendImage(req,res,feature.edge_png,'image/png')})))
router.get('/remote/:key/prices',handle(async(req,res)=>forResponse(res,async signal=>res.set('Cache-Control','no-store').json(await priceResponse(req.params.key,signal,req.query.refresh==='1')))))
router.get('/offers/:key',handle(async(req,res)=>forResponse(res,async signal=>{
 const {country,grade}=req.query
 if(typeof country!=='string'||!(/^[A-Z]{2}$/).test(country)||
    !['raw','psa-10','bgs-10','cgc-10','cgc-pristine-10','bgs-black-label-10','sgc-10','tag-10','ace-10'].includes(grade))
  return res.status(400).json({error:'배송 국가와 카드 등급을 확인해주세요.'})
 let key=req.params.key
 if(/^[1-9]\d{0,15}$/.test(key))key=await keyForId(key,signal)
 if(!key)return res.sendStatus(404)
 if(key.length>200)return res.sendStatus(400)
 let printing
 try {
  printing=await require('../lib/market-printing').marketPrinting(key,signal)
 } catch(error) {
  checkAbort(signal)
  console.error('Market printing lookup failed',error.code||'UNKNOWN')
 }
 if(!printing&&!/^official-printing:ko:[A-Za-z0-9_-]{1,120}$/.test(key))parseKey(key)
 const params={key,country,grade}
 const offers=await require('../lib/purchase-offers').purchaseOffers(params)
 const result=await require('../lib/market-price-history').withHistory(params,offers)
 checkAbort(signal)
 res.set('Cache-Control','no-store').json(printing?{...result,printing}:result)
})))
router.get('/:id/prices',handle(async(req,res)=>forResponse(res,async signal=>{if(!/^[1-9]\d{0,15}$/.test(req.params.id))return res.sendStatus(404);const key=await keyForId(req.params.id,signal);if(!key)return res.sendStatus(404);res.set('Cache-Control','no-store').json(await priceResponse(key,signal,req.query.refresh==='1'))})))
for(const kind of ['image','edges'])router.get('/:id/'+kind,handle(async(req,res)=>forResponse(res,async signal=>{
 if(!/^[1-9]\d{0,15}$/.test(req.params.id))return res.sendStatus(404)
 const key=legacyKeys[req.params.id]
 if(kind==='image'&&key){const image=await proxyImage(key,signal);return sendImage(req,res,image.bytes,image.mime,image.hash)}
 const id=key?(await ensureReference(key,{signal})).id:req.params.id
 const [[row]]=await query(getPool(),kind==='image'?'SELECT image_data AS bytes,mime_type AS mime,content_hash AS hash FROM card_images WHERE card_id=?':'SELECT edge_png AS bytes FROM card_recognition_features WHERE card_id=?',[id],signal)
 if(!row)return res.sendStatus(404);sendImage(req,res,row.bytes,row.mime||'image/png',row.hash)
})))
router.post('/match',handle(withHeavyWork(async(req,res)=>forResponse(res,async signal=>{
 const match=/^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(req.body?.image||'')
 const image=match&&Buffer.from(match[1],'base64')
 if(!image||image.length>2*1024*1024)return res.status(400).json({error:'2MB 이하 카드 이미지를 보내주세요.'})
 try{await fingerprint(image)}catch{return res.status(400).json({error:'이미지를 읽지 못했습니다.'})}
 let selectedReference,indexResult
 if(typeof req.body.referenceId==='string'&&req.body.referenceId.length<=160){
  const {compareCatalogIndex}=require('../lib/catalog-photo-index')
  try{indexResult=await compareCatalogIndex(image,{referenceKey:req.body.referenceId,signal})}catch{checkAbort(signal)}
 }
 if(!indexResult&&req.body.referenceId!==undefined){if(typeof req.body.referenceId!=='string'||req.body.referenceId.length>160)return res.status(400).json({error:'카드 식별자가 올바르지 않습니다.'});selectedReference=await ensureReference(req.body.referenceId,{signal})}
 const result=indexResult||await matchRemotePhoto(image,{signal,language:typeof req.body.referenceId==='string'?req.body.referenceId.split(':')[1]:undefined,referenceCardId:selectedReference?.id}),cards=[...(result.indexCards||[])],expectedLanguage=typeof req.body.referenceId==='string'?req.body.referenceId.split(':')[1]:result.detectedLanguage
 for(const candidate of result.candidates){if(selectedReference&&candidate.id!==selectedReference.id)continue;const key=await resolveCachedKey(candidate.id,{signal});if(!key||(expectedLanguage&&key.split(':')[1]!==expectedLanguage))continue;const reference=await ensureReference(key,{signal});const {id,...scores}=candidate;cards.push({...reference.card,...scores})}
 if(cards[0]){
  let uncertain=false
  if(!result.printingFamilyVerified){
   let verified=null
   try{verified=await require('../lib/card-keypoints').verifyIndexedPrinting(image,cards[0].id,{signal})}catch{checkAbort(signal)}
   checkAbort(signal)
   if(verified===null)uncertain=true
   else if(verified){
    cards.splice(0,cards.length,...verified.indexCards)
    for(const key of ['indexCards','method','evidenceLimited','printingPose','printingFamilyVerified'])result[key]=verified[key]
   }
  }
  if(req.body.referenceId!==undefined&&cards[0]?.id!==req.body.referenceId)uncertain=true
  if(uncertain){
   checkAbort(signal);cards.length=0;result.method='unverified-printing';result.evidenceLimited=true
   result.warnings=[...(result.warnings||[]),'같은 그림의 다른 판본을 구분해 확인하지 못했습니다. 카드 번호·세트·인쇄 표식을 확인하거나 수동 입력해주세요.']
  }
 }
 if(process.env.POCKETBOOK_COMPACT_INDEX&&cards[0]?.language==='en'){
  let uncertain=false
  try{
  const reference=require('../lib/compact-photo-index').getCompactImage(cards[0].id)
  if(reference){
   if(await require('../lib/printing-stamps').hasUnexplainedPrintingMark(image,reference.bytes,{pose:result.printingPose})){
    uncertain=true
   }
  }
  }catch{checkAbort(signal);uncertain=true}
  if(uncertain){
   cards.length=0;result.method='unverified-variant';result.evidenceLimited=true
   result.warnings=[...(result.warnings||[]),'기준 이미지와 인쇄 표식을 구분해 확인하지 못했습니다. 도장·재판본인지 확인하고 등록해주세요.']
  }
 }
 const {ocr,method,ocrError,queryEdge,indexedCards,transform,evidenceLimited}=result,warnings=[...(result.warnings||[])];if(!cards.length&&result.candidates.length&&expectedLanguage)warnings.push(selectedReference?'선택한 기준 이미지의 비교 후보를 찾지 못했습니다. 다른 카드를 선택하거나 수동 입력해주세요.':'대상 언어와 다른 카드 후보는 제외했습니다. 카드 이름·번호로 검색해주세요.');checkAbort(signal)
 res.set('Cache-Control','no-store').json({cards,recognition:{ocr,method,ocrError,queryEdge,indexedCards,transform,evidenceLimited},warnings,message:cards.length?(method==='ocr+edges'?'API에서 찾은 OCR 후보입니다. 카드 번호와 언어를 확인해주세요.':'인식 캐시의 이미지 비교 후보입니다.'):'원격 검색과 인식 캐시에서 후보를 찾지 못했습니다. 이름·번호로 검색하거나 수동 입력해주세요.'})
}))))
module.exports=router
