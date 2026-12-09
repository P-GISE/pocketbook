// Each adapter belongs to one account. Pending edits never enter shared localStorage.
export const pendingCollections = new Map()
const writers = new Map()
const draftKey = id => 'pocketbook-draft:' + id
export function readDraft(owner, storage) {
    if (pendingCollections.has(owner)) return pendingCollections.get(owner)
    try { const value = JSON.parse(storage?.getItem(draftKey(owner)) || 'null'); return value?.ownerId === owner ? value : null } catch { return null }
}
const collectionImageFields = ['image','scannedImage','originalImage','referenceImage','sourceImage']
const assetPath = /^\/api\/auth\/collection\/images\/[a-f0-9]{64}$/
export function collectionApi(ownerId, fetcher = fetch) {
    const uploads = new Map(), downloads = new Map()
    async function request(path,method='GET',body) {
        const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 20000)
        try {
            const response = await fetcher(path, {method, credentials:'same-origin', cache:'no-store', signal:controller.signal,
                headers:{'Content-Type':'application/json','X-Pocketbook-Request':'1','X-Pocketbook-Account':ownerId}, ...(body ? {body:JSON.stringify(body)} : {})})
            const value = await response.json()
            if (!response.ok) throw Object.assign(Error(value.message || value.error || '저장하지 못했어요. 다시 시도해주세요.'), {status:response.status})
            if (value.ownerId !== ownerId) throw Object.assign(Error('계정이 변경됐어요. 다시 로그인해주세요.'),{status:409})
            return value
        } finally { clearTimeout(timer) }
    }
    async function upload(image) {
        if(!uploads.has(image)) {
            const pending=request('/api/auth/collection/images','POST',{image}).then(value=>{
                if(!assetPath.test(value.url))throw Error('사진 저장 응답이 올바르지 않아요.')
                return value.url
            }).catch(error=>{uploads.delete(image);throw error})
            uploads.set(image,pending)
        }
        return uploads.get(image)
    }
    async function download(url) {
        if(!downloads.has(url))downloads.set(url,request(url).then(value=>{
            if(typeof value.image!=='string'||!/^data:image\/(jpeg|png|webp);base64,/.test(value.image))throw Error('사진을 불러오지 못했어요.')
            uploads.set(value.image,Promise.resolve(url));return value.image
        }).catch(error=>{downloads.delete(url);throw error}))
        return downloads.get(url)
    }
    async function images(collection,encode) {
        if(!collection?.cards)return collection
        const cards=[]
        for(const card of collection.cards) {
            const next={...card}
            for(const field of collectionImageFields) {
                const value=next[field]
                if(typeof value!=='string')continue
                if(encode && /^data:image\/(jpeg|png|webp);base64,/.test(value))next[field]=await upload(value)
                else if(!encode && assetPath.test(value))next[field]=await download(value)
            }
            cards.push(next)
        }
        return {...collection,cards}
    }
    return async (method = 'GET', body) => {
        const sending=method==='PUT'&&body?.collection?{...body,collection:await images(body.collection,true)}:body
        const value=await request('/api/auth/collection',method,sending)
        if(method==='GET'&&value.collection)value.collection=await images(value.collection,false)
        return value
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
