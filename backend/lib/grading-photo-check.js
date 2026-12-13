const {createHash}=require('node:crypto')
const sharp=require('sharp')
const VIEWS=Object.freeze(['front','back','front_angled','back_angled'])
const LIMITS=Object.freeze({maxPhotos:4,maxImageBytes:15*1024*1024,maxPixels:20000000,recommendedMinSide:600})
const fail=(status,message)=>Object.assign(Error(message),{status})
const cancelled=()=>new DOMException('사진 점검을 취소했습니다.','AbortError')
function gradingStatus(){
 return {mode:'self-hosted-only',model:{status:'not_configured',version:null},requiredViews:[...VIEWS],limits:{...LIMITS},grading:{status:'withheld',grade:null,reasons:['model_not_ready']},pricing:{status:'withheld',amountMinor:null,reasons:['verified_price_data_missing']}}
}
function inputPhotos(body){
 if(!body||Array.isArray(body)||Object.keys(body).some(key=>key!=='photos')||!Array.isArray(body.photos)||!body.photos.length||body.photos.length>LIMITS.maxPhotos)throw fail(400,'1~4장의 사진을 선택해주세요.')
 const seen=new Set()
 return body.photos.map(photo=>{
  if(!photo||Array.isArray(photo)||Object.keys(photo).some(key=>!['view','dataUrl'].includes(key))||!VIEWS.includes(photo.view)||seen.has(photo.view))throw fail(400,'사진의 촬영 면을 확인해주세요.')
  seen.add(photo.view)
  if(typeof photo.dataUrl!=='string')throw fail(400,'JPEG, PNG, WebP 사진을 선택해주세요.')
  if(photo.dataUrl.length>Math.ceil(LIMITS.maxImageBytes/3)*4+32)throw fail(413,'사진 한 장은 15MiB 이하여야 합니다.')
  const match=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(photo.dataUrl)
  if(!match||match[2].length%4!==0)throw fail(400,'사진 파일 내용을 확인해주세요.')
  const bytes=Buffer.from(match[2],'base64')
  if(!bytes.length||bytes.length>LIMITS.maxImageBytes)throw fail(413,'사진 한 장은 15MiB 이하여야 합니다.')
  if(bytes.toString('base64')!==match[2])throw fail(400,'사진 파일 내용을 확인해주세요.')
  return {view:photo.view,format:match[1],bytes}
 })
}
async function checkPhotos(body,{signal,authorize=async()=>{},timeoutMs=10000}={}){
 const checkAbort=()=>{if(signal?.aborted)throw cancelled()}
 checkAbort()
 const photos=inputPhotos(body),checks=[],deadline=Date.now()+timeoutMs
 for(const photo of photos){
  checkAbort();await authorize();checkAbort()
  const remaining=deadline-Date.now();if(remaining<=0)throw fail(408,'사진 점검 시간이 초과됐어요. 다시 시도해주세요.')
  const pipeline=sharp(photo.bytes,{limitInputPixels:LIMITS.maxPixels,failOn:'warning'}).timeout({seconds:Math.max(1,Math.ceil(remaining/1000))})
  let abortListener,timer,decoding
  const interrupted=new Promise((resolve,reject)=>{
   abortListener=()=>{pipeline.destroy();reject(cancelled())}
   signal?.addEventListener('abort',abortListener,{once:true})
   timer=setTimeout(()=>{pipeline.destroy();reject(fail(408,'사진 점검 시간이 초과됐어요. 다시 시도해주세요.'))},remaining)
  })
  try{
   const decode=async()=>{
    const meta=await pipeline.metadata()
    checkAbort()
    if(Date.now()>=deadline)throw fail(408,'사진 점검 시간이 초과됐어요. 다시 시도해주세요.')
    if(meta.format!==photo.format||!meta.width||!meta.height||meta.width*meta.height>LIMITS.maxPixels||(meta.pages||1)!==1)throw fail(400,'한 장의 JPEG, PNG, WebP 사진을 선택해주세요.')
    // Full decoding catches truncated pixel data; a metadata read alone cannot.
    await pipeline.rotate().raw().toBuffer()
    checkAbort()
    return {view:photo.view,width:meta.width,height:meta.height,sha256:createHash('sha256').update(photo.bytes).digest('hex'),issues:Math.min(meta.width,meta.height)<LIMITS.recommendedMinSide?['low_resolution']:[]}
   }
   decoding=decode()
   checks.push(await Promise.race([decoding,interrupted]))
  }catch(error){if(error.name==='AbortError'||error.status)throw error;throw fail(400,'사진을 끝까지 읽을 수 없어요. 다른 원본 사진을 선택해주세요.')}
  finally{
   clearTimeout(timer);signal?.removeEventListener('abort',abortListener);pipeline.destroy()
   // Keep the global slot until native work settles, including after cancellation.
   await decoding?.catch(()=>{})
  }
 }
 checkAbort();await authorize();checkAbort()
 const counts=new Map();for(const check of checks)counts.set(check.sha256,(counts.get(check.sha256)||0)+1)
 for(const check of checks)if(counts.get(check.sha256)>1)check.issues.push('duplicate_photo')
 const missingViews=VIEWS.filter(view=>!checks.some(check=>check.view===view)),result=gradingStatus()
 if(missingViews.length)result.grading.reasons.push('missing_views')
 if(checks.some(check=>check.issues.includes('duplicate_photo')))result.grading.reasons.push('duplicate_photo')
 if(checks.some(check=>check.issues.includes('low_resolution')))result.grading.reasons.push('low_resolution')
 return {...result,status:'photos_checked',checks,missingViews}
}
module.exports={checkPhotos,gradingStatus}
