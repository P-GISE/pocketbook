const cancelled=()=>new DOMException('요청을 취소했어요.','AbortError')
const encoded=value=>encodeURIComponent(value)
export const reviewLabel=status=>({awaiting_model:'AI 분석 대기',analysis_running:'AI 분석 중',analyzed:'AI 분석 완료',analysis_failed:'분석 재시도 필요',recorded:'거래 근거 저장',pending:'이전 기록',approved:'이전 기록',rejected:'이전 기록'}[status]||'상태 확인 필요')
export const eligibleTrades=(rows,ownerId,cardId)=>rows.filter(row=>row.ownerId===ownerId&&row.state==='completed'&&String(row.card?.id)===String(cardId)&&Number.isSafeInteger(row.amountMinor)&&row.amountMinor>0)
export function createGradingReviewClient({ownerId,currentOwner,fetcher=globalThis.fetch}){
 let disposed=false
 const controllers=new Set()
 async function request(path,body,method=body===undefined?'GET':'POST'){
  if(disposed||!ownerId||currentOwner()!==ownerId)throw cancelled()
  const controller=new AbortController();controllers.add(controller)
  const timer=setTimeout(()=>controller.abort(),180000)
  try{
   const response=await fetcher('/api/auth/grading/reviews'+path,{method,credentials:'same-origin',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal,headers:{'Content-Type':'application/json','X-Pocketbook-Account':ownerId,'X-Pocketbook-Request':'1'},...(body===undefined?{}:{body:JSON.stringify(body)})})
   if(disposed||currentOwner()!==ownerId)throw cancelled()
   let data
   try{data=await response.json()}catch{throw Object.assign(Error(response.status===413?(path==='/observations'?'거래 증빙 사진은 한 장 2 MB 이하로 준비해주세요.':'상태 점검 사진은 한 장 15 MB 이하로 준비해주세요.'):'서버 응답을 읽지 못했어요. 잠시 후 다시 시도해주세요.'),{status:response.status})}
   if(disposed||currentOwner()!==ownerId)throw cancelled()
   if(controller.signal.aborted)throw Error('응답이 지연되고 있어요. 다시 시도해주세요.')
   if(!response.ok)throw Object.assign(Error(data?.error||'요청을 처리하지 못했어요.'),{status:response.status})
   return data
  }catch(error){if(disposed||currentOwner()!==ownerId)throw cancelled();if(error.name==='AbortError')throw Error('응답이 지연되고 있어요. 다시 시도해주세요.');if(error instanceof TypeError)throw Error('서버에 연결하지 못했어요. 연결을 확인해주세요.');throw error}
  finally{clearTimeout(timer);controllers.delete(controller)}
 }
 const kind=value=>{if(!['assessments','observations'].includes(value))throw Error('기록 종류를 확인해주세요.');return value}
 return {rules:()=>request('/rules'),mine:cardId=>request('/mine?cardId='+encoded(cardId)),submitAssessment:body=>request('/assessments',body),submitObservation:body=>request('/observations',body),detail:(type,id)=>request('/'+kind(type)+'/'+encoded(id)),analyze:(id,body)=>request('/assessments/'+encoded(id)+'/analyze',body),remove:(type,id)=>request('/'+kind(type)+'/'+encoded(id),{},'DELETE'),market:query=>request('/market?'+new URLSearchParams(query)),dispose(){disposed=true;for(const c of controllers)c.abort();controllers.clear()}}
}
