export const STORAGE_KEY = 'pocketbook-v1'
export const STICKERS = ['⭐', '💗', '🌸', '🎀', '🦋', '🍀', '✨', '🌙']
const names = [
    '캐터피',
    '피카츄',
    '뮤츠',
    '고라파덕',
    '슈륙챙이',
    '근육몬',
    '덩쿠리',
    '마임맨',
    '암나이트',
    '신뇽',
    '이상해꽃 ex',
    '리자몽 ex',
    '거북왕 ex',
    '아보크 ex',
    '나인테일 ex',
    '푸크린 ex',
    '후딘 ex',
    '골렘 ex'
]
const english = [
    'Caterpie',
    'Pikachu',
    'Mewtwo',
    'Psyduck',
    'Poliwhirl',
    'Machoke',
    'Tangela',
    'Mr. Mime',
    'Omanyte',
    'Dragonair',
    'Venusaur ex',
    'Charizard ex',
    'Blastoise ex',
    'Arbok ex',
    'Ninetales ex',
    'Wigglytuff ex',
    'Alakazam ex',
    'Golem ex'
]

export function normalizeTheme(value = {}) {
    return {
        cover: /^#[0-9a-f]{6}$/i.test(value.cover) ? value.cover : '#bc8f94',
        page: /^#[0-9a-f]{6}$/i.test(value.page) ? value.page : '#fcfbf7',
        pattern: ['plain', 'dots', 'grid', 'stripes'].includes(value.pattern)
            ? value.pattern
            : 'plain',
        font: value.font === 'serif' ? 'serif' : 'sans',
        image:
            /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value.image || '') &&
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
        theme: normalizeTheme(theme),
        pages: Array.from({ length: 6 }, () => Array(9).fill(null))
    }
}

export function readCollection() {
    try {
        const s = JSON.parse(localStorage.getItem(STORAGE_KEY))
        if (!Array.isArray(s?.cards)) return null
        const rawBinders = s.binders?.length
            ? s.binders
            : [{ ...s, id: crypto.randomUUID(), name: '첫 번째 컬렉션' }]
        const binders = rawBinders.map(b => {
            const result = newBinder(
                String(b.name || '나의 바인더').slice(0, 60),
                ['2,2', '3,2', '3,3'].includes(b.cols + ',' + b.rows)
                    ? b.cols + ',' + b.rows
                    : '3,3',
                b.theme
            )
            result.id = b.id || result.id
            result.spread = Math.max(0, Math.min(2, Number(b.spread) || 0))
            result.pages = result.pages.map((a, p) =>
                a.map((_, i) =>
                    s.cards.some(c => c.id === b.pages?.[p]?.[i]) ? b.pages[p][i] : null
                )
            )
            return result
        })
        return {
            cards: s.cards,
            binders,
            activeBinderId: binders.some(b => b.id === s.activeBinderId)
                ? s.activeBinderId
                : binders[0].id
        }
    } catch {
        return null
    }
}

export async function sampleCards() {
    const im = new Image()
    im.src = import.meta.env.BASE_URL + 'cards/reference.png'
    await im.decode()
    const xs = [140, 338, 537, 783, 981, 1180],
        ys = [190, 470, 753]
    return names.map((name, i) => {
        const side = Math.floor(i / 9),
            row = Math.floor((i % 9) / 3),
            col = i % 3,
            canvas = document.createElement('canvas')
        canvas.width = 180
        canvas.height = 245
        canvas.getContext('2d').drawImage(im, xs[side * 3 + col], ys[row], 180, 245, 0, 0, 180, 245)
        return {
            id: 'sample-' + i,
            name,
            english: english[i],
            image: canvas.toDataURL('image/jpeg', 0.88),
            sample: true,
            memo: '첨부 바인더에서 추출한 참고 카드 · 명칭은 확인이 필요합니다.',
            price: [
                5200, 42000, 28500, 7800, 12500, 9400, 4300, 8200, 5600, 16500, 39500, 87000, 34500,
                7200, 13400, 8800, 26800, 6100
            ][i]
        }
    })
}

export function searchQuery(card) {
    const text = [card.name, card.person, card.memo].filter(Boolean).join(' ')
    const pokemon =
        card.sample ||
        /포켓몬|pok[eé]mon|pikachu|charizard|mewtwo|eevee/i.test(text) ||
        names.some(n => text.includes(n.replace(/ ex$/, '')))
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
export async function fileImage(file) {
    if (!file || !/^image\//.test(file.type) || file.size > 15 * 1024 * 1024)
        throw Error('15MB 이하 이미지 파일을 선택하세요.')
    const url = URL.createObjectURL(file)
    try {
        return imageCanvas(await loadImage(url), 900, 600)
    } finally {
        URL.revokeObjectURL(url)
    }
}
