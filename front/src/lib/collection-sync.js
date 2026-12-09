// Each adapter belongs to one account. Pending edits never enter shared localStorage.
export const pendingCollections = new Map()
const writers = new Map()
const draftKey = id => 'pocketbook-draft:' + id
export function readDraft(owner, storage) {
    if (pendingCollections.has(owner)) return pendingCollections.get(owner)
    try { const value = JSON.parse(storage?.getItem(draftKey(owner)) || 'null'); return value?.ownerId === owner ? value : null } catch { return null }
}
export function collectionApi(ownerId, fetcher = fetch) {
    return async (method = 'GET', body) => {
        const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 180000)
        try {
            const headers={'Content-Type':'application/json','X-Pocketbook-Request':'1','X-Pocketbook-Account':ownerId}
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
        } finally { clearTimeout(timer) }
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
            if (new Blob([value]).size > 100 * 1024 * 1024) throw Error('사진을 포함한 컬렉션은 100MB 이하로 저장해주세요.')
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
