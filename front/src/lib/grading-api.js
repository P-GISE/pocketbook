export const PHOTO_VIEWS=[{id:'front',label:'앞면',hint:'카드 전체를 정면에서'},{id:'back',label:'뒷면',hint:'모서리까지 모두 보이게'},{id:'front_angled',label:'앞면 기울임',hint:'빛에 비춰 표면이 보이게'},{id:'back_angled',label:'뒷면 기울임',hint:'빛에 비춰 표면이 보이게'}]
const cancelled=()=>new DOMException('점검을 취소했어요.','AbortError')
export function validatePhoto(file,maxBytes=15*1024*1024){
  if(!['image/jpeg','image/png','image/webp'].includes(file?.type))throw Error('JPEG·PNG·WebP 사진을 선택해주세요.')
  if(!file.size||file.size>maxBytes)throw Error(`사진은 한 장에 ${maxBytes/(1024*1024)} MB 이하여야 해요. 촬영 설정이나 파일 크기를 확인해주세요.`)
}
export function readPhoto(file,signal){
  return new Promise((resolve,reject)=>{
    if(signal.aborted){reject(cancelled());return}
    const reader=new FileReader()
    const abort=()=>{reader.abort();reject(cancelled())}
    const cleanup=()=>signal.removeEventListener('abort',abort)
    reader.onload=()=>{cleanup();resolve(reader.result)}
    reader.onerror=()=>{cleanup();reject(Error('사진을 읽지 못했어요. 다시 선택해주세요.'))}
    reader.onabort=()=>{cleanup();reject(cancelled())}
    signal.addEventListener('abort',abort,{once:true});reader.readAsDataURL(file)
  })
}
export function createGradingClient({ownerId,currentOwner,fetcher=globalThis.fetch}){
  let disposed=false
  const controllers=new Set()
  async function request(path,body){
    if(disposed||!ownerId||currentOwner()!==ownerId)throw cancelled()
    const controller=new AbortController();controllers.add(controller)
    const timer=setTimeout(()=>controller.abort(),180000)
    try{
      const response=await fetcher('/api/auth/grading'+path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal,headers:{'Content-Type':'application/json','X-Pocketbook-Request':'1','X-Pocketbook-Account':ownerId},...(body?{body:JSON.stringify(body)}:{})})
      let data
      try{data=await response.json()}catch{throw Error(response.status===413?'사진 요청이 너무 커요. 사진 수나 파일 크기를 줄여 다시 시도해주세요.':'서버 응답을 읽지 못했어요. 잠시 후 다시 시도해주세요.')}
      if(disposed||currentOwner()!==ownerId)throw cancelled()
      if(controller.signal.aborted)throw Error('응답이 지연되고 있어요. 잠시 후 다시 시도해주세요.')
      if(!response.ok)throw Error(data?.error||'사진 점검을 완료하지 못했어요. 다시 시도해주세요.')
      return data
    }catch(error){
      if(disposed||currentOwner()!==ownerId)throw cancelled()
      if(error.name==='AbortError')throw Error('응답이 지연되고 있어요. 잠시 후 다시 시도해주세요.')
      if(error instanceof TypeError)throw Error('서버에 연결하지 못했어요. 연결을 확인하고 다시 시도해주세요.')
      throw error
    }finally{clearTimeout(timer);controllers.delete(controller)}
  }
  return {status:()=>request('/status'),photoCheck:photos=>request('/photo-check',{photos}),dispose(){disposed=true;for(const c of controllers)c.abort();controllers.clear()}}
}
