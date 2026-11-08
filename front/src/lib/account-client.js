export function createAccountClient(fetchImpl=globalThis.fetch.bind(globalThis)) {
    async function request(path,method='GET',body) {
        let response
        try {
            response=await fetchImpl('/api/auth'+path,{
                method,credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000),
                headers:{'Content-Type':'application/json','X-Pocketbook-Request':'1'},
                body:body===undefined?undefined:JSON.stringify(body)
            })
        } catch {throw Error('계정 서버에 연결하지 못했습니다. 연결을 확인하고 다시 시도해주세요.')}
        if(response.status===204)return null
        let payload
        try {payload=await response.json()}catch {throw Error('계정 요청을 처리하지 못했습니다. 잠시 후 다시 시도해주세요.')}
        if(!response.ok)throw Object.assign(Error(payload.error||'계정 요청을 처리하지 못했습니다.'),{status:response.status})
        return payload
    }
    return {
        me:()=>request('/me'),register:body=>request('/register','POST',body),
        login:body=>request('/login','POST',body),logout:()=>request('/logout','POST',{}),
        profile:body=>request('/me','PATCH',body),password:body=>request('/password','POST',body),
        remove:body=>request('/me','DELETE',body)
    }
}
