const {isIP}=require('node:net')
function publicUrl(value){try{const u=new URL(value),host=u.hostname.toLowerCase();return u.protocol==='https:'&&!u.username&&!u.password&&!isIP(host.replace(/^\[|\]$/g,''))&&host.includes('.')&&!/(^|\.)(localhost|local|internal)$/.test(host)?u.href:null}catch{return null}}
function normalizeWebDetection(payload){
 const annotation=payload.responses?.[0]
 if(annotation?.error)throw Object.assign(Error('이미지 역검색 API가 요청을 처리하지 못했어요.'),{status:502})
 const web=annotation?.webDetection||{},sources=[],images=[],seen=new Set()
 const add=(item,kind,source)=>{const url=publicUrl(item?.url);if(!url||seen.has(url))return;seen.add(url);images.push({url,kind,sourceUrl:source||null})}
 for(const page of (web.pagesWithMatchingImages||[]).slice(0,8)){
  const url=publicUrl(page.url);if(!url)continue
  sources.push({url,title:String(page.pageTitle||'일치 이미지 출처').replace(/<[^>]*>/g,'').slice(0,200)})
  for(const image of page.fullMatchingImages||[])add(image,'full',url)
  for(const image of page.partialMatchingImages||[])add(image,'partial',url)
 }
 for(const image of web.fullMatchingImages||[])add(image,'full')
 for(const image of web.partialMatchingImages||[])add(image,'partial')
 for(const image of web.visuallySimilarImages||[])add(image,'similar')
 return {sources,images:images.slice(0,12)}
}
async function reverseImageSearch(image,{fetchImpl=fetch,key=process.env.GOOGLE_VISION_API_KEY}={}){
 if(!key)throw Object.assign(Error('이미지 역검색용 Google Cloud Vision 인증 설정이 필요합니다.'),{status:503})
 if(typeof image!=='string'||image.length>2800000||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image))throw Object.assign(Error('검색할 카드 이미지를 다시 준비해주세요.'),{status:400})
 let response
 try{response=await fetchImpl('https://vision.googleapis.com/v1/images:annotate',{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':key},body:JSON.stringify({requests:[{image:{content:image.split(',')[1]},features:[{type:'WEB_DETECTION',maxResults:12}]}]}),signal:AbortSignal.timeout(25000)})}catch{throw Object.assign(Error('이미지 역검색 연결 시간이 초과됐어요.'),{status:504})}
 if([401,403].includes(response.status)){
  let payload;try{payload=await response.json()}catch{payload={}}
  const reasons=(payload.error?.details||[]).map(item=>item.reason)
  const messages={SERVICE_DISABLED:'키를 발급한 프로젝트에서 Cloud Vision API를 사용 설정해주세요.',BILLING_DISABLED:'Cloud Vision 키를 발급한 프로젝트의 결제 연결을 확인해주세요.',API_KEY_SERVICE_BLOCKED:'Vision 키의 API 제한사항에서 Cloud Vision API를 허용해주세요.',API_KEY_INVALID:'서버의 GOOGLE_VISION_API_KEY에 올바른 Cloud Vision 키를 저장해주세요.',API_KEY_HTTP_REFERRER_BLOCKED:'Vision 키에 웹사이트 제한이 걸려 서버 호출이 차단됐어요. 서버용 키 제한 설정을 확인해주세요.',API_KEY_IP_ADDRESS_BLOCKED:'Vision 키가 현재 서버의 IP 주소를 허용하지 않습니다.'}
  const reason=reasons.find(value=>messages[value])
  throw Object.assign(Error(reason?messages[reason]:'Cloud Vision이 접근을 거부했어요. 해당 키를 발급한 프로젝트의 Vision API 사용 설정·키 제한·결제 연결을 확인해주세요.'),{status:503})
 }
 if(!response.ok)throw Object.assign(Error(response.status===429?'이미지 역검색 사용량 한도를 초과했습니다.':'이미지 역검색 서비스에 연결하지 못했어요.'),{status:response.status===429?429:502})
 return normalizeWebDetection(await response.json())
}
module.exports={reverseImageSearch,normalizeWebDetection,publicUrl}
