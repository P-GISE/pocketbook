const encoded=value=>encodeURIComponent(value)
const cancelled=()=>new DOMException('요청이 취소되었습니다.','AbortError')
export const TRADE_LABELS={inquiry:'문의 중',reserved:'예약 중',completed:'거래 완료',cancelled:'취소됨'}
export const CURRENCIES=['KRW','USD','JPY','EUR']
export function amountToMinor(value,currency) {
    if(!CURRENCIES.includes(currency))throw Error('통화를 선택해주세요.')
    const decimals=new Intl.NumberFormat('ko-KR',{style:'currency',currency}).resolvedOptions().maximumFractionDigits
    const text=String(value).trim()
    if(!new RegExp('^\\d+(?:\\.\\d{1,'+Math.max(1,decimals)+'})?$').test(text)||(decimals===0&&text.includes('.')))throw Error('금액의 소수 자릿수를 확인해주세요.')
    const [whole,fraction='']=text.split('.')
    const amount=Number(whole+fraction.padEnd(decimals,'0'))
    if(!Number.isSafeInteger(amount)||amount<=0)throw Error('0보다 큰 유효한 금액을 입력해주세요.')
    return amount
}
export function amountFromMinor(amount,currency) {
    const decimals=new Intl.NumberFormat('ko-KR',{style:'currency',currency}).resolvedOptions().maximumFractionDigits
    return (amount/10**decimals).toFixed(decimals)
}
export function formatAmount(amount,currency) {
    return amount==null?'합의 가격 미정':new Intl.NumberFormat('ko-KR',{style:'currency',currency}).format(Number(amountFromMinor(amount,currency)))
}
export function communityReturnPath(value) {
    return typeof value==='string'&&/^\/(?:shared\/[A-Za-z0-9_-]+|conversations(?:\/[A-Za-z0-9_-]+)?)(?:\?card=[A-Za-z0-9_%.-]+)?$/.test(value)?value:'/'
}
export function createCommunityClient({ownerId=null,currentOwner=()=>ownerId,fetcher=globalThis.fetch.bind(globalThis)}={}) {
    let disposed=false
    const controllers=new Set()
    async function request(path,{method='GET',body,publicRead=false,signal}={}) {
        if(disposed||(!publicRead&&currentOwner()!==ownerId))throw cancelled()
        if(!publicRead&&!ownerId)throw Object.assign(Error('로그인 후 이용해주세요.'),{status:401})
        const controller=new AbortController(),abort=()=>controller.abort()
        controllers.add(controller);signal?.addEventListener('abort',abort,{once:true})
        if(signal?.aborted)controller.abort()
        const timer=setTimeout(abort,20000)
        try {
            const response=await fetcher('/api/auth/community'+path,{method,credentials:'same-origin',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal,
                headers:{'Content-Type':'application/json','X-Pocketbook-Request':'1',...(!publicRead?{'X-Pocketbook-Account':ownerId}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})})
            if(disposed||controller.signal.aborted||(!publicRead&&currentOwner()!==ownerId))throw cancelled()
            const data=response.status===204?null:await response.json()
            if(disposed||controller.signal.aborted||(!publicRead&&currentOwner()!==ownerId))throw cancelled()
            if(!response.ok)throw Object.assign(Error(data?.message||data?.error||'요청을 처리하지 못했어요.'),{status:response.status})
            return data
        } catch(error) {
            if(disposed||signal?.aborted||(!publicRead&&currentOwner()!==ownerId))throw cancelled()
            if(error.name==='AbortError')throw Error('응답이 지연되고 있어요. 다시 시도해주세요.')
            if(error instanceof TypeError)throw Error('서버에 연결하지 못했어요. 연결을 확인해주세요.')
            throw error
        } finally {clearTimeout(timer);controllers.delete(controller);signal?.removeEventListener('abort',abort)}
    }
    const conversationPath=id=>'/conversations/'+encoded(id)
    return {
        shared:(token,signal)=>request('/shared/'+encoded(token),{publicRead:true,signal}),
        shares:()=>request('/shares'),createShare:binderId=>request('/shares',{method:'POST',body:{binderId}}),
        revokeShare:id=>request('/shares/'+encoded(id),{method:'DELETE'}),
        inquire:(token,cardId)=>request('/shared/'+encoded(token)+'/conversations',{method:'POST',body:{cardId}}),
        conversations:signal=>request('/conversations',{signal}),conversation:(id,signal)=>request(conversationPath(id),{signal}),
        messages:(id,cursor,signal)=>request(conversationPath(id)+'/messages'+(cursor?'?cursor='+encoded(cursor):''),{signal}),
        send:(id,text,clientMessageId)=>request(conversationPath(id)+'/messages',{method:'POST',body:{text,clientMessageId}}),
        trade:(id,action,body)=>request(conversationPath(id)+'/'+action,{method:'POST',body}),
        dispose(){disposed=true;for(const controller of controllers)controller.abort();controllers.clear()},
    }
}
export function createCommunityPoller({load,document=globalThis.document,setTimer=setTimeout,clearTimer=clearTimeout,onError=()=>{}}) {
    let stopped=true,flight=null,timer=null
    const clear=()=>{if(timer!==null)clearTimer(timer);timer=null}
    const retire=()=>{const previous=flight;flight=null;previous?.abort()}
    async function refresh() {
        if(stopped||document.hidden||flight)return
        clear();const controller=new AbortController();flight=controller
        try {await load(controller.signal)}catch(error){if(!controller.signal.aborted&&!stopped)onError(error)}
        finally {if(flight===controller){flight=null;if(!stopped&&!document.hidden)timer=setTimer(refresh,5000)}}
    }
    function visibility(){clear();if(document.hidden)retire();else refresh()}
    return {refresh,start(){if(!stopped)return;stopped=false;document.addEventListener('visibilitychange',visibility);refresh()},stop(){stopped=true;clear();retire();document.removeEventListener('visibilitychange',visibility)}}
}
