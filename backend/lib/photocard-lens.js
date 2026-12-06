const sharp=require('sharp')
const {publicUrl}=require('./photocard-web-search')
const fail=(status,message)=>Object.assign(Error(message),{status})
function normalizeLens(payload){
 if(payload.error)throw fail(502,'Lens 검색 결과를 가져오지 못했어요. SerpApi 설정과 사용량을 확인해주세요.')
 const sources=[],images=[],seen=new Set()
 for(const item of (Array.isArray(payload.visual_matches)?payload.visual_matches:[]).slice(0,20)){
  const url=publicUrl(item.link);if(!url||seen.has(url))continue
  seen.add(url);sources.push({url,title:String(item.title||'카드 이미지 출처').replace(/<[^>]*>/g,'').slice(0,200)})
  const image=publicUrl(item.image)||publicUrl(item.thumbnail)
  if(image)images.push({url:image,kind:'candidate',sourceUrl:url,title:sources.at(-1).title})
  if(sources.length===8)break
 }
 return {sources,images}
}
async function searchLens(image,{key=process.env.SERPAPI_API_KEY,fetchImpl=fetch}={}){
 if(!key)throw fail(503,'Google Lens 검색용 SERPAPI_API_KEY를 서버에 설정해주세요.')
 if(typeof image!=='string'||image.length>2800000||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image))throw fail(400,'검색할 카드 이미지를 다시 준비해주세요.')
 let bytes
 try{bytes=await sharp(Buffer.from(image.split(',')[1],'base64'),{limitInputPixels:20000000}).rotate().resize({width:1000,height:1400,fit:'inside',withoutEnlargement:true}).jpeg({quality:78}).toBuffer()
  if(bytes.length>500000)bytes=await sharp(bytes).resize({width:650,height:900,fit:'inside'}).jpeg({quality:60}).toBuffer()
 }catch{throw fail(400,'사진 형식을 확인하고 다시 업로드해주세요.')}
 if(bytes.length>500000)throw fail(413,'검색할 사진이 너무 커요. 카드 영역만 남겨 다시 시도해주세요.')
 async function request(url,options){
  let response
  try{response=await fetchImpl(url,{...options,signal:AbortSignal.timeout(30000)})}catch{throw fail(504,'Google Lens 검색 연결 시간이 초과됐어요.')}
  if(!response.ok)throw fail([401,403].includes(response.status)?503:response.status===429?429:502,[401,403].includes(response.status)?'SerpApi가 인증을 거부했어요. SERPAPI_API_KEY를 확인해주세요.':response.status===429?'Google Lens 검색 한도에 도달했어요.':'Google Lens 검색 서비스에 연결하지 못했어요.')
  try{return await response.json()}catch{throw fail(502,'Google Lens 검색 응답을 읽지 못했어요.')}
 }
 const form=new FormData();form.set('api_key',key);form.set('image',new Blob([bytes],{type:'image/jpeg'}),'card.jpg')
 const upload=await request('https://serpapi.com/image',{method:'POST',body:form})
 if(typeof upload.image_id!=='string'||!upload.image_id||upload.image_id.length>2048)throw fail(502,'Lens 검색용 사진 업로드에 실패했어요.')
 const params=new URLSearchParams({engine:'google_lens',image_id:upload.image_id,type:'visual_matches',hl:'ko',api_key:key})
 return normalizeLens(await request('https://serpapi.com/search.json?'+params))
}
module.exports={normalizeLens,searchLens}
