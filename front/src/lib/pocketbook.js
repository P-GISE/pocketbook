export const STORAGE_KEY = 'pocketbook-v1'
export const STICKERS = ['⭐', '💗', '🌸', '🎀', '🦋', '🍀', '✨', '🌙']
export const BOOKMARK_COLORS = Object.freeze({
    rose: '#e7a0a0',
    sage: '#a9c68f',
    sky: '#8fc8e8',
    lavender: '#b9a4df',
    yellow: '#f2c85b'
})
const BOOKMARK_COLOR_KEYS = new Set(Object.keys(BOOKMARK_COLORS))

const managedImage=value=>typeof value==='string'&&/^\/api\/auth\/collection\/images\/[a-f0-9]{64}$/.test(value)
export function normalizeTheme(value = {}) {
    return {
        cover: /^#[0-9a-f]{6}$/i.test(value.cover) ? value.cover : '#bc8f94',
        page: /^#[0-9a-f]{6}$/i.test(value.page) ? value.page : '#ffffff',
        pattern: ['plain', 'dots', 'grid', 'stripes'].includes(value.pattern)
            ? value.pattern
            : 'plain',
        font: value.font === 'serif' ? 'serif' : 'sans',
        shape:['classic','rounded','slim','custom'].includes(value.shape)?value.shape:'classic',
        material:['matte','leather','quilt','holographic'].includes(value.material)?value.material:'matte',
        closure:['none','snap','zipper'].includes(value.closure)?value.closure:'none',
        cornerRadius:Math.max(4,Math.min(48,Number(value.cornerRadius)||12)),
        spineWidth:Math.max(6,Math.min(36,Number(value.spineWidth)||14)),
        imageLayers:(Array.isArray(value.imageLayers)?value.imageLayers:[]).filter(layer=>(managedImage(layer?.src)||/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(layer?.src||''))&&layer.src.length<350000).slice(0,6).map(layer=>({src:layer.src,x:Math.max(5,Math.min(95,Number(layer.x)||50)),y:Math.max(5,Math.min(95,Number(layer.y)||50)),width:Math.max(12,Math.min(90,Number(layer.width)||40)),rotation:Math.max(-180,Math.min(180,Number(layer.rotation)||0)),frame:['plain','round','circle','heart'].includes(layer.frame)?layer.frame:'plain'})),
        image:
            (managedImage(value.image)||/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value.image || '')) &&
            value.image.length < 1500000
                ? value.image
                : null,
        stickers: (Array.isArray(value.stickers) ? value.stickers : [])
            .filter(s => STICKERS.includes(s.symbol))
            .slice(0, 12)
            .map(s => ({
                symbol: s.symbol,
                x: Math.max(4, Math.min(96, Number(s.x) || 50)),
                y: Math.max(4, Math.min(96, Number(s.y) || 50))
            }))
    }
}

export function newBinder(name = '첫 번째 컬렉션', layout = '3,3', theme) {
    const [cols, rows] = layout.split(',').map(Number)
    return {
        id: crypto.randomUUID(),
        name,
        cols,
        rows,
        spread: 0,
        bookmarks: [],
        theme: normalizeTheme(theme),
        pages: Array.from({ length: 6 }, () => Array(9).fill(null))
    }
}

export function readCollection(storage = localStorage) {
    try { return parseCollection(storage.getItem(STORAGE_KEY)) }
    catch { throw Error('기존 컬렉션을 읽지 못했습니다. 기존 데이터를 보존하며 저장을 중단합니다. 데이터를 복구한 뒤 새로고침해 주세요.') }
}

// Only personal selections belong in storage; never accept entire remote catalog payloads.
export function validateTrackerFields(record) {
    const object = value => value && typeof value === 'object' && !Array.isArray(value)
    const exact = (value,keys) => object(value) && Object.keys(value).length === keys.length && keys.every(k=>Object.hasOwn(value,k))
    const text = (value,max) => typeof value === 'string' && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value)
    const lang = value => ['ko','ja','en'].includes(value)
    const code = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/.test(value)
    const remote = /^(?:tcgdex:(?:ko|ja|en)|pokemon-korea:ko):[\p{L}\p{N}][\p{L}\p{N}_.-]{0,127}$/u
    const link = value => {
        if(value === null) return true
        if(!text(value,2048) || /[\s\\]/.test(value) || !/^https?:\/\//i.test(value)) return false
        try { const url = new URL(value); return !url.username && !url.password } catch { return false }
    }
    function list(key, limit, validate, identity) {
        if (!Object.hasOwn(record,key)) return []
        const items=record[key]
        if(!Array.isArray(items) || items.length>limit || items.some(item=>!validate(item)) || new Set(items.map(identity)).size!==items.length) throw Error('잘못된 수집 관리 데이터입니다.')
        return items
    }
    const wishlist=list('wishlist',200, ctx=>exact(ctx,['id','name','language','setCode','setName','number','image','source']) &&
        typeof ctx.id==='string' && remote.test(ctx.id) && lang(ctx.language) && ctx.id.split(':')[1]===ctx.language &&
        text(ctx.name,200) && ctx.name.trim() && (ctx.setCode==='' || code(ctx.setCode)) && text(ctx.setName,200) && text(ctx.number,64) &&
        (ctx.image===null || ctx.image==='/api/cards/catalog/remote/'+encodeURIComponent(ctx.id)+'/image') && link(ctx.source),ctx=>ctx.id)
    const trackedSets=list('trackedSets',20, ctx=>exact(ctx,['language','setCode','setName']) && lang(ctx.language) && code(ctx.setCode) && text(ctx.setName,200),
        ctx=>ctx.language+':'+ctx.setCode.toLowerCase())
    return {wishlist,trackedSets}
}

export function validPhotocardResearch(value) {
    const object=v=>v&&typeof v==='object'&&!Array.isArray(v)
    const link=v=>{try{const u=new URL(v),host=u.hostname.toLowerCase();return typeof v==='string'&&v.length<=2048&&u.protocol==='https:'&&!u.username&&!u.password&&host.includes('.')&&!host.includes(':')&&!/^(\d{1,3}\.){3}\d{1,3}$/.test(host)&&!/(^|\.)(localhost|local|internal)$/.test(host)}catch{return false}}
    const title=v=>typeof v==='string'&&v.length<=200&&!/[\u0000-\u001f\u007f]/.test(v)
    return object(value)&&Array.isArray(value.sources)&&value.sources.length<=8&&value.sources.every(s=>object(s)&&link(s.url)&&title(s.title))&&Array.isArray(value.images)&&value.images.length<=4&&value.images.every(i=>object(i)&&link(i.url)&&title(i.title)&&value.sources.some(s=>s.url===i.sourceUrl))
}

export function validRegisteredBinderId(value) {
    return typeof value === 'string' && value.length > 0 && value.length <= 200 && !/[\u0000-\u001f\u007f]/.test(value) || Number.isSafeInteger(value) && value > 0
}

export function validCopyGroupId(value) {
    return typeof value === 'string' && value.length > 0 && value.length <= 200 && !/[\u0000-\u001f\u007f-\u009f]/.test(value)
}

function readBookmarks(value, pageCount) {
    if (value === undefined) return []
    if (!Array.isArray(value) || value.length > 60 || value.some(mark =>
        !mark || typeof mark !== 'object' || Array.isArray(mark) ||
        ![2,3].includes(Object.keys(mark).length) ||
        !Object.keys(mark).every(key => ['page','label','color'].includes(key)) ||
        !Number.isInteger(mark.page) || mark.page < 1 || mark.page > pageCount ||
        typeof mark.label !== 'string' || !mark.label.trim() || mark.label.length > 32 || /[\u0000-\u001f\u007f-\u009f]/.test(mark.label) ||
        (mark.color !== undefined && !BOOKMARK_COLOR_KEYS.has(mark.color))
    ) || new Set(value.map(mark => mark.page)).size !== value.length) throw Error('Invalid bookmarks')
    return value.map(mark => ({page:mark.page,label:mark.label,color:mark.color || 'rose'})).sort((a,b) => a.page-b.page)
}

function parseCollection(raw) {
        if (raw === null) return null
        const s = JSON.parse(raw)
        if (!Array.isArray(s?.cards) || s.cards.some(c => !c || typeof c !== 'object' || Array.isArray(c))) throw Error('Invalid cards')
        if (s.cards.some(c => c.photocardResearch != null && !validPhotocardResearch(c.photocardResearch))) throw Error('Invalid photocard research')
        if (s.cards.some(c => c.registeredBinderId != null && !validRegisteredBinderId(c.registeredBinderId))) throw Error('Invalid registered binder')
        if (s.cards.some(c => Object.hasOwn(c,'copyGroupId') && !validCopyGroupId(c.copyGroupId))) throw Error('Invalid copy group')
        if (s.binders != null && !Array.isArray(s.binders)) throw Error('Invalid binders')
        const tracker = validateTrackerFields(s)
        const cards = s.cards
        const cardIds = new Set(cards.map(card => card.id))
        const rawBinders = s.binders?.length
            ? s.binders
            : [{ ...s, id: crypto.randomUUID(), name: '첫 번째 컬렉션' }]
        if (rawBinders.some(b => !b || typeof b !== 'object' || Array.isArray(b))) throw Error('Invalid binder')
        if (rawBinders.some(b => Object.hasOwn(b, 'pages') && (!Array.isArray(b.pages) || b.pages.some(page => !Array.isArray(page))))) throw Error('Invalid pages')
        const binders = rawBinders.map(b => {
            const result = newBinder(
                String(b.name || '나의 바인더').slice(0, 60),
                ['2,2', '3,2', '3,3'].includes(b.cols + ',' + b.rows)
                    ? b.cols + ',' + b.rows
                    : '3,3',
                b.theme
            )
            result.id = b.id || result.id
            const pageCount=Math.max(2,Math.min(60,Math.ceil((Array.isArray(b.pages)?b.pages.length:6)/2)*2))
            result.spread = Math.max(0, Math.min(pageCount/2-1, Number(b.spread) || 0))
            result.bookmarks = readBookmarks(b.bookmarks, pageCount)
            result.pages = Array.from({length:pageCount},()=>Array(9).fill(null)).map((a, p) =>
                a.map((_, i) =>
                    cardIds.has(b.pages?.[p]?.[i]) ? b.pages[p][i] : null
                )
            )
            return result
        })
        return {
            cards,
            binders,
            ...tracker,
            activeBinderId: binders.some(b => b.id === s.activeBinderId)
                ? s.activeBinderId
                : binders[0].id
        }
}

export const MAX_BACKUP_BYTES = 150 * 1024 * 1024

export function parseCollectionBackup(raw) {
    const fail = () => { throw Error('지원하지 않거나 손상된 백업입니다. 현재 컬렉션은 변경하지 않았어요.') }
    if (typeof raw !== 'string' || new Blob([raw]).size > MAX_BACKUP_BYTES) fail()
    let value
    try { value = JSON.parse(raw) } catch { fail() }
    const record = value => value && typeof value === 'object' && !Array.isArray(value)
    const id = value => typeof value === 'string' && value.length > 0 && value.length <= 200 || typeof value === 'number' && Number.isSafeInteger(value) && value > 0
    function image(value) {
        if (value == null || value === '') return true
        if (typeof value !== 'string' || /[\u0000-\u0020\\]/.test(value)) return false
        if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return true
        if (/^\/(?!\/)/.test(value)) return true
        try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password } catch { return false }
    }
    function link(value) {
        if (value == null || value === '') return true
        if (typeof value !== 'string' || /[\u0000-\u0020\\]/.test(value)) return false
        try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password } catch { return false }
    }
    if (!record(value) || value.version !== 2 || !Array.isArray(value.cards) || !Array.isArray(value.binders) || !value.binders.length) fail()
    const cardIds = new Set(), cardKeys = new Set(), binderIds = new Set()
    for (const card of value.cards) {
        if (!record(card) || !id(card.id) || cardKeys.has(String(card.id)) || typeof card.name !== 'string' || !card.name.trim()) fail()
        if (!link(card.source)) fail()
        if (card.photocardResearch != null && !validPhotocardResearch(card.photocardResearch)) fail()
        if (card.registeredBinderId != null && !validRegisteredBinderId(card.registeredBinderId)) fail()
        cardIds.add(card.id)
        cardKeys.add(String(card.id))
        for (const field of ['image', 'scannedImage', 'originalImage', 'referenceImage', 'sourceImage']) if (!image(card[field])) fail()
        for (const field of ['person', 'clue', 'memo']) if (card[field] != null && typeof card[field] !== 'string') fail()
        if (card.prices != null && (!Array.isArray(card.prices) || card.prices.some(price => !record(price) || !link(price.purchaseUrl) || !Number.isFinite(price.amount) || price.amount < 0 || !/^[A-Z]{3}$/.test(price.currency) || ['provider', 'variant', 'type'].some(field => typeof price[field] !== 'string')))) fail()
    }
    for (const binder of value.binders) {
        if (!record(binder) || !id(binder.id) || binderIds.has(binder.id) || typeof binder.name !== 'string' || !binder.name.trim() || !['2,2', '3,2', '3,3'].includes(binder.cols + ',' + binder.rows)) fail()
        binderIds.add(binder.id)
        if (!Array.isArray(binder.pages) || binder.pages.length < 2 || binder.pages.length > 60 || binder.pages.length % 2 || !Number.isInteger(binder.spread) || binder.spread < 0 || binder.spread >= binder.pages.length / 2) fail()
        for (const page of binder.pages) if (!Array.isArray(page) || page.length !== 9 || page.some(ref => ref !== null && !cardIds.has(ref))) fail()
        if (!record(binder.theme)) fail()
        let theme
        try { theme = normalizeTheme(binder.theme) } catch { fail() }
        if (binder.theme.image && theme.image !== binder.theme.image) fail()
        if (binder.theme.imageLayers != null && (!Array.isArray(binder.theme.imageLayers) || binder.theme.imageLayers.length !== theme.imageLayers.length || binder.theme.imageLayers.some((layer, index) => !record(layer) || layer.src !== theme.imageLayers[index].src))) fail()
    }
    if (!binderIds.has(value.activeBinderId)) fail()
    try { return parseCollection(raw) } catch { fail() }
}

export function searchQuery(card) {
    const text = [card.name, card.person, card.memo].filter(Boolean).join(' ')
    const pokemon =
        /포켓몬|pok[eé]mon/i.test(text)
    if (pokemon)
        return (
            card.name.replace(/포카|포토카드/g, '카드') +
            (/포켓몬|pok[eé]mon/i.test(card.name)
                ? /카드|card/i.test(card.name)
                    ? ''
                    : ' 카드'
                : ' 포켓몬 카드')
        )
    return /포카|포토카드|photocard/i.test(card.name)
        ? card.name
        : card.name + (card.person ? ' 포카' : ' 카드')
}

export function patternBackground(pattern) {
    return (
        {
            plain: 'none',
            dots: 'radial-gradient(#ffffff77 1.5px,transparent 1.5px)',
            grid: 'linear-gradient(#ffffff44 1px,transparent 1px),linear-gradient(90deg,#ffffff44 1px,transparent 1px)',
            stripes:
                'repeating-linear-gradient(45deg,transparent,transparent 9px,#ffffff33 9px,#ffffff33 16px)'
        }[pattern] || 'none'
    )
}
export function contrastColor(hex) {
    const n = hex
        .slice(1)
        .match(/../g)
        .map(x => parseInt(x, 16))
    return n[0] * 0.299 + n[1] * 0.587 + n[2] * 0.114 > 155 ? '#293d36' : '#fffdf5'
}
export function coverStyle(theme) {
    return {
        '--cover-radius':(theme.shape==='rounded'?32:theme.shape==='slim'?10:theme.shape==='custom'?theme.cornerRadius:12)+'px',
        '--cover-spine':(theme.spineWidth||14)+'px',
        '--cover-finish':({matte:'linear-gradient(130deg,#ffffff12,transparent)',leather:'repeating-radial-gradient(ellipse at 20% 30%,#ffffff12 0 1px,#00000008 1px 3px)',quilt:'repeating-linear-gradient(45deg,transparent 0 30px,#ffffff60 30px 32px,transparent 32px 60px),repeating-linear-gradient(-45deg,transparent 0 30px,#ffffff60 30px 32px,transparent 32px 60px)',holographic:'linear-gradient(120deg,#96e7ff55,#ffb6e855 28%,#ffe9a955 52%,#a7fff055 76%,#c9aeff55)'})[theme.material||'matte'],
        borderRadius:'var(--cover-radius)',
        backgroundColor: theme.cover,
        backgroundImage: theme.image ? `url("${theme.image}")` : patternBackground(theme.pattern),
        backgroundSize: theme.image
            ? 'cover'
            : theme.pattern === 'dots'
            ? '12px 12px'
            : theme.pattern === 'grid'
            ? '14px 14px'
            : 'auto',
        color: contrastColor(theme.cover)
    }
}

export function imageLayerStyle(layer){return {left:layer.x+'%',top:layer.y+'%',width:layer.width+'%',aspectRatio:['circle','heart'].includes(layer.frame)?'1':undefined,objectFit:['circle','heart'].includes(layer.frame)?'cover':'contain',transform:`translate(-50%,-50%) rotate(${layer.rotation}deg)`,borderRadius:layer.frame==='circle'?'50%':layer.frame==='round'?'14px':'0',clipPath:layer.frame==='heart'?'polygon(50% 95%,7% 50%,0 28%,8% 10%,28% 5%,50% 24%,72% 5%,92% 10%,100% 28%,93% 50%)':undefined}}

export function binderStacks(pageCount,position){const spreads=Math.ceil(pageCount/2);if(spreads<=1)return {left:1,right:1};const total=Math.min(42,8+pageCount*1.2),fraction=Math.max(0,Math.min(1,position/(spreads-1)));return {left:Math.max(1,total*fraction),right:Math.max(1,total*(1-fraction))}}
export function imageCanvas(image, maxWidth = 600, maxHeight = 800) {
    const width = image.naturalWidth || image.videoWidth || image.width,
        height = image.naturalHeight || image.videoHeight || image.height
    const canvas = document.createElement('canvas'),
        scale = Math.min(1, maxWidth / width, maxHeight / height)
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas
}
export async function loadImage(url) {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
}
export async function fileImage(file, maxWidth = 900, maxHeight = 600) {
    if (!file || !/^image\//.test(file.type) || file.size > 15 * 1024 * 1024)
        throw Error('15MB 이하 이미지 파일을 선택하세요.')
    const url = URL.createObjectURL(file)
    try {
        return imageCanvas(await loadImage(url), maxWidth, maxHeight)
    } finally {
        URL.revokeObjectURL(url)
    }
}
