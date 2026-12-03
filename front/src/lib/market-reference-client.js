const statuses=new Set(['cached','pending','ready','no_data','unsupported','rate_limited','unavailable','busy'])

export function marketReferenceMessage(result) {
    if(['cached','ready'].includes(result?.status)&&!result.quotes?.length)return '이 판본의 시장 참고가가 아직 없습니다.'
    return ({cached:'저장된 미등급 시장 참고가입니다.',ready:'최신 미등급 시장 참고가입니다.',
        pending:'이 카드의 시장 참고가를 확인하고 있어요. 등록은 바로 할 수 있습니다.',
        no_data:'이 판본의 시장 참고가가 아직 없습니다.',unsupported:'이 언어·판본·등급은 시장 참고가 조회를 지원하지 않습니다.',
        rate_limited:'시장 참고가 조회 한도에 도달했습니다. 잠시 후 다시 확인해주세요.',
        unavailable:'시장 참고가를 불러오지 못했습니다. 잠시 후 다시 확인해주세요.',
        busy:'시장 참고가 조회가 밀려 있습니다. 잠시 후 다시 열어주세요.'})[result?.status]||''
}

export async function refreshMarketReference({key,ownerId,grade='raw',signal,isCurrent=()=>true,onUpdate,
    fetchImpl=globalThis.fetch,pollIntervalMs=1500,timeoutMs=20000}) {
    if(!key||!ownerId||grade!=='raw'||signal?.aborted||!isCurrent())return
    const controller=new AbortController(),deadline=Date.now()+timeoutMs
    const abort=()=>controller.abort()
    signal?.addEventListener('abort',abort,{once:true})
    const timeout=setTimeout(abort,timeoutMs)
    const current=()=>!signal?.aborted&&isCurrent()
    let delayTimer
    let rejectAborted
    const aborted=new Promise((resolve,reject)=>{rejectAborted=()=>reject(new Error('aborted'))})
    controller.signal.addEventListener('abort',rejectAborted,{once:true})
    const wait=ms=>Promise.race([new Promise(resolve=>{
        const due=Date.now()+ms
        const check=()=>{
            if(controller.signal.aborted)return
            const remaining=due-Date.now()
            if(remaining>0)delayTimer=setTimeout(check,remaining)
            else resolve()
        }
        delayTimer=setTimeout(check,ms)
    }),aborted])
    let method='POST',retriedBusy=false
    try {
        while(current()&&!controller.signal.aborted) {
            const query=method==='GET'?'?'+new URLSearchParams({key,grade}):''
            const response=await Promise.race([fetchImpl('/api/auth/market-reference'+query,{
                method,credentials:'same-origin',cache:'no-store',signal:controller.signal,
                headers:{'Content-Type':'application/json','X-Pocketbook-Request':'1','X-Pocketbook-Account':String(ownerId)},
                body:method==='POST'?JSON.stringify({key,grade}):undefined
            }),aborted])
            if(response.status===429) {
                if(current())onUpdate({key,grade,status:'rate_limited',quotes:[],retryAt:null,checkedAt:null,reason:'request_limit'})
                return
            }
            const result=await Promise.race([response.json(),aborted])
            if(!current())return
            if(!response.ok||result?.key!==key||result.grade!==grade||!statuses.has(result.status)||!Array.isArray(result.quotes))throw new Error('invalid response')
            onUpdate(result)
            if(result.status==='pending') {
                method='GET'
                await wait(pollIntervalMs)
            } else if(result.status==='busy'&&!retriedBusy) {
                const retryAt=Date.parse(result.retryAt)
                if(!Number.isFinite(retryAt)||retryAt>=deadline)return
                retriedBusy=true
                method='POST'
                await wait(Math.max(pollIntervalMs,retryAt-Date.now()))
            } else return
        }
    } catch {
        if(current())onUpdate({key,grade,status:'unavailable',quotes:[],retryAt:null,checkedAt:null,reason:'connection_or_timeout'})
    } finally {
        clearTimeout(timeout)
        clearTimeout(delayTimer)
        controller.signal.removeEventListener('abort',rejectAborted)
        signal?.removeEventListener('abort',abort)
        controller.abort()
    }
}
