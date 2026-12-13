// Each adapter belongs to one account. Pending edits never enter shared localStorage.
export const pendingCollections = new Map()
const writers = new Map()
const draftKey = id => 'pocketbook-draft:' + id
const imagePrefix='/api/auth/collection/images/'
const imageKeys=new Set(['image','scannedImage','originalImage','referenceImage','sourceImage','src'])
async function transformImages(value,transform,depth=0){
    if(depth>20)throw Error('컬렉션 형식을 확인해주세요.')
    if(!value||typeof value!=='object')return value
    if(Array.isArray(value)){const result=[];for(const item of value)result.push(await transformImages(item,transform,depth+1));return result}
    const result=Object.create(null)
    for(const [key,item] of Object.entries(value))result[key]=imageKeys.has(key)&&typeof item==='string'?await transform(item):await transformImages(item,transform,depth+1)
    return result
}
function imageBlob(value){
    const match=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value)
    if(!match||match[2].length>20*1024*1024)throw Error('사진은 한 장에 15 MB 이하여야 해요.')
    const binary=atob(match[2]),bytes=new Uint8Array(binary.length)
    if(!bytes.length||bytes.length>15*1024*1024)throw Error('사진은 한 장에 15 MB 이하여야 해요.')
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i)
    return new Blob([bytes],{type:match[1]})
}
export async function materializeCollectionImages(raw,{ownerId,currentOwner=()=>ownerId,fetcher=fetch}={}){
    const cache=new Map(),images=Object.create(null),collection=JSON.parse(raw)
    const result=await transformImages(collection,async value=>{
        if(!value.startsWith(imagePrefix)&&!value.startsWith('data:image/'))return value
        if(currentOwner()!==ownerId)throw Error('계정이 변경됐어요. 다시 로그인해주세요.')
        if(cache.has(value))return cache.get(value)
        let data=value
        if(value.startsWith(imagePrefix)){
            if(!/^\/api\/auth\/collection\/images\/[a-f0-9]{64}$/.test(value))throw Error('백업할 사진 주소를 확인해주세요.')
            const response=await fetcher(value,{credentials:'same-origin',cache:'no-store',headers:{'X-Pocketbook-Account':ownerId}})
            if(!response.ok||currentOwner()!==ownerId)throw Error('백업할 사진을 읽지 못했어요. 로그인 상태를 확인해주세요.')
            const mime=(response.headers.get('content-type')||'').split(';')[0]
            if(!['image/jpeg','image/png','image/webp'].includes(mime))throw Error('백업할 사진 형식을 확인해주세요.')
            const bytes=new Uint8Array(await response.arrayBuffer())
            if(bytes.length>15*1024*1024)throw Error('백업할 사진 크기를 확인해주세요.')
            const parts=[];for(let i=0;i<bytes.length;i+=32768)parts.push(String.fromCharCode(...bytes.subarray(i,i+32768)))
            data='data:'+mime+';base64,'+btoa(parts.join(''))
        }
        const bytes=await imageBlob(data).arrayBuffer()
        const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('')
        const reference=imagePrefix+hash
        images[hash]=data;cache.set(value,reference);return reference
    })
    if(currentOwner()!==ownerId)throw Error('계정이 변경됐어요. 다시 로그인해주세요.')
    const archive=JSON.stringify({format:'pocketbook-backup',version:1,collection:result,images})
    if(new Blob([archive]).size>150*1024*1024)throw Error('백업 사진과 카드 정보가 너무 큽니다.')
    return archive
}
function backupArchive(raw){
    if(typeof raw!=='string'||new Blob([raw]).size>150*1024*1024)throw Error('150MB 이하의 백업 파일을 선택해 주세요.')
    const archive=JSON.parse(raw)
    if(archive?.format!=='pocketbook-backup')return null
    if(archive.version!==1||!archive.collection||!archive.images||typeof archive.images!=='object'||Array.isArray(archive.images))throw Error('백업 사진 형식을 확인해주세요.')
    const assets=Object.entries(archive.images)
    if(assets.length>12000||assets.some(([hash,data])=>!/^[a-f0-9]{64}$/.test(hash)||typeof data!=='string'))throw Error('백업 사진 형식을 확인해주세요.')
    return archive
}
export function collectionBackupMetadata(raw){const archive=backupArchive(raw);return archive?JSON.stringify(archive.collection):raw}
export async function restoreCollectionImages(raw,{ownerId,currentOwner=()=>ownerId,fetcher=fetch}={}){
    const archive=backupArchive(raw)
    if(!archive)return raw
    const needed=new Set(),uploaded=new Map()
    await transformImages(archive.collection,async value=>{if(value.startsWith(imagePrefix)){const hash=value.slice(imagePrefix.length);if(!/^[a-f0-9]{64}$/.test(hash)||!Object.hasOwn(archive.images,hash))throw Error('백업 사진 파일이 빠져 있습니다.');needed.add(hash)}return value})
    if(needed.size!==Object.keys(archive.images).length)throw Error('백업 사진 참조를 확인해주세요.')
    let total=0
    for(const hash of needed){const blob=imageBlob(archive.images[hash]);total+=blob.size;if(total>100*1024*1024)throw Error('사진과 카드 정보를 합쳐 100MB 이하로 저장해주세요.')}
    for(const hash of needed){
        if(!ownerId||currentOwner()!==ownerId)throw Error('계정이 변경됐어요. 다시 로그인해주세요.')
        const blob=imageBlob(archive.images[hash]),bytes=await blob.arrayBuffer()
        const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('')
        if(actual!==hash)throw Error('백업 사진이 손상됐습니다.')
        const response=await fetcher('/api/auth/collection/images',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':blob.type,'X-Pocketbook-Request':'1','X-Pocketbook-Account':ownerId},body:blob})
        const data=await response.json()
        if(!response.ok)throw Error(data?.error||'백업 사진을 복원하지 못했어요.')
        if(currentOwner()!==ownerId||data.ownerId!==ownerId||data.image!==imagePrefix+hash)throw Error('사진을 저장한 계정을 확인해주세요.')
        uploaded.set(hash,data.image)
    }
    const restored=await transformImages(archive.collection,async value=>value.startsWith(imagePrefix)?uploaded.get(value.slice(imagePrefix.length)):value)
    if(currentOwner()!==ownerId)throw Error('계정이 변경됐어요. 다시 로그인해주세요.')
    return JSON.stringify(restored)
}
function checkDraftSize(raw){
    let metadata=new Blob([raw]).size,photos=0,nodes=0
    const seen=new Set(),value=JSON.parse(raw)
    function walk(item,depth=0){
        if(++nodes>250000||depth>20)throw Error('컬렉션 형식을 확인해주세요.')
        if(!item||typeof item!=='object')return
        for(const [key,value] of Object.entries(item)){
            if(imageKeys.has(key)&&typeof value==='string'&&value.startsWith('data:image/')){
                const match=/^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value)
                if(!match)throw Error('사진 형식을 확인해주세요.')
                const size=match[1].length*3/4-(match[1].endsWith('==')?2:match[1].endsWith('=')?1:0)
                if(size>15*1024*1024)throw Error('사진은 한 장에 15 MB 이하여야 해요.')
                metadata-=value.length-(imagePrefix.length+64)
                if(!seen.has(value)){seen.add(value);photos+=size}
            }else if(value&&typeof value==='object')walk(value,depth+1)
        }
    }
    walk(value)
    if(metadata>12*1024*1024||photos+metadata>100*1024*1024)throw Error('사진과 카드 정보를 합쳐 100MB 이하로 저장해주세요.')
}
export function readDraft(owner, storage) {
    if (pendingCollections.has(owner)) return pendingCollections.get(owner)
    try { const value = JSON.parse(storage?.getItem(draftKey(owner)) || 'null'); return value?.ownerId === owner ? value : null } catch { return null }
}
export function collectionApi(ownerId, fetcher = fetch) {
    const uploaded=new Map()
    return async (method = 'GET', body) => {
        const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 180000)
        try {
            const headers={'Content-Type':'application/json','X-Pocketbook-Request':'1','X-Pocketbook-Account':ownerId}
            if(method==='PUT'&&body?.collection){
                const collection=await transformImages(body.collection,async value=>{
                    if(!value.startsWith('data:image/'))return value
                    if(uploaded.has(value))return uploaded.get(value)
                    if(controller.signal.aborted)throw Error('사진 업로드가 취소됐어요. 다시 시도해주세요.')
                    const blob=imageBlob(value)
                    const response=await fetcher('/api/auth/collection/images',{method:'POST',credentials:'same-origin',cache:'no-store',signal:controller.signal,
                        headers:{...headers,'Content-Type':blob.type},body:blob})
                    let data;try{data=await response.json()}catch{throw Error('사진을 업로드하지 못했어요. 잠시 후 다시 시도해주세요.')}
                    if(!response.ok)throw Object.assign(Error(data?.error||'사진을 저장하지 못했어요.'),{status:response.status})
                    if(data.ownerId!==ownerId||!/^\/api\/auth\/collection\/images\/[a-f0-9]{64}$/.test(data.image))throw Object.assign(Error('사진을 저장한 계정을 확인해주세요.'),{status:409})
                    uploaded.set(value,data.image);return data.image
                })
                body={...body,collection}
            }
            let payload=body ? JSON.stringify(body) : undefined
            if(payload && new Blob([payload]).size>8*1024*1024){
                if(typeof CompressionStream!=='function')throw Error('큰 컬렉션을 저장하려면 최신 브라우저로 업데이트해주세요.')
                payload=await new Response(new Blob([payload]).stream().pipeThrough(new CompressionStream('gzip'))).blob()
                if(payload.size>95*1024*1024)throw Error('전송할 사진 용량이 너무 커요. 사진 크기를 줄여 다시 저장해주세요.')
                headers['Content-Encoding']='gzip'
            }
            const response = await fetcher('/api/auth/collection', {method, credentials:'same-origin', cache:'no-store', signal:controller.signal,
                headers, ...(body ? {body:payload} : {})})
            const value = await response.json()
            if (!response.ok) throw Object.assign(Error(value.message || value.error || '저장하지 못했어요. 다시 시도해주세요.'), {status:response.status})
            if (value.ownerId !== ownerId) throw Object.assign(Error('계정이 변경됐어요. 다시 로그인해주세요.'),{status:409})
            return value
        } catch(error){uploaded.clear();throw error} finally { clearTimeout(timer) }
    }
}
export function createCollectionAdapter({ownerId, revision, raw = null, savedRaw = raw, api, currentOwner, storage, onStatus = () => {}}) {
    let flight = null, disposed = false, blocked = false
    const writer = Symbol(ownerId)
    writers.set(ownerId, writer)
    const remember = () => {
        if (writers.get(ownerId) !== writer) return
        const draft = {ownerId, revision, raw}
        pendingCollections.set(ownerId, draft)
        try { storage?.setItem(draftKey(ownerId), JSON.stringify(draft)) } catch { /* Memory retains large drafts when the browser quota is full. */ }
    }
    const clean = () => { if (writers.get(ownerId) !== writer) return; pendingCollections.delete(ownerId); try { storage?.removeItem(draftKey(ownerId)) } catch {} }
    const adapter = {
        getItem: () => raw,
        setItem(key, value) {
            if (disposed || currentOwner() !== ownerId) throw Error('다시 로그인해주세요.')
            checkDraftSize(value)
            raw = value
            if (raw === savedRaw) return
            remember(); onStatus('saving'); adapter.flush().catch(() => {})
        },
        get dirty() { return raw !== savedRaw },
        get revision() { return revision },
        async flush() {
            if (flight) return flight
            if (blocked) throw Object.assign(Error('다른 곳에서 변경된 컬렉션이 있어요. 백업 후 최신 자료를 불러와주세요.'),{status:409})
            flight = (async () => {
                try {
                    while (raw !== savedRaw) {
                        if (disposed || currentOwner() !== ownerId) throw Error('다시 로그인해주세요.')
                        const sending = raw
                        onStatus('saving')
                        const result = await api('PUT', {revision, collection:JSON.parse(sending)})
                        if (result.ownerId !== ownerId) throw Object.assign(Error('계정이 변경됐어요.'),{status:409})
                        revision = result.revision; savedRaw = sending
                        if (raw !== savedRaw) remember()
                    }
                    clean(); if (!disposed) onStatus('saved')
                } catch (error) {
                    blocked = error.status === 409; remember()
                    if (!disposed) onStatus(blocked ? 'conflict' : 'error', error.message)
                    throw error
                }
            })()
            try { await flight } finally { flight = null }
        },
        dispose() { disposed = true; if (adapter.dirty) remember() },
    }
    if (raw !== savedRaw) remember()
    return adapter
}
