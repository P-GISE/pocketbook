const { existsSync } = require('node:fs')
const { join } = require('node:path')
const { createHash } = require('node:crypto')
const { fetchBounded } = require('./upstream')
const { DatabaseSync } = require('node:sqlite')
const { fingerprint, similarity, FEATURE_VERSION } = require('./image-features')
const { edgeDescriptor, edgeSimilarity, VERSION } = require('./card-edges')
const { textEvidence } = require('./recognition')
const { extractCardEvidence } = require('./card-text-evidence')
const { checkAbort } = require('./request-abort')

const validKey = /^(?:tcgdex|pokemon-korea|official-printing):(ko|ja|en):[A-Za-z0-9_-]{1,120}$/

const normalize = text => String(text || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

function catalogIndexPath() {
    const bundled = join(__dirname, 'catalog-photo-index.sqlite3')
    const configured = process.env.POCKETBOOK_CATALOG_INDEX
    return configured && existsSync(configured) ? configured : existsSync(bundled) ? bundled : null
}

function referenceImage(value) {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) return null
    if (url.hostname === 'assets.tcgdex.net' && /^\/(en|ja)\//.test(url.pathname)) return url.href
    if (url.hostname === 'pokemoncard.co.kr' && url.pathname.startsWith('/public-assets/home/data/cards.image_www/data/wmimages/')) return url.href
    if (url.hostname === 'www.pokemon-card.com' && url.pathname.startsWith('/assets/images/card_images/')) return url.href
    return null
}

async function compareCatalogIndex(buffer, {ocr = {}, signal, referenceKey, databasePath = catalogIndexPath()} = {}) {
    if (!databasePath || referenceKey && !validKey.test(referenceKey)) return null
    checkAbort(signal)
    const printed = extractCardEvidence(ocr)
    const name = normalize(ocr?.titleHint || ocr?.title)
    const fractions = [...new Set([...String(ocr?.footer || '').slice(0, 500).normalize('NFKC')
        .matchAll(/\b(\d{1,3})\s*\/\s*(\d{2,3})\b/g)]
        .map(([, number, total]) => Number(number) + '/' + Number(total)))]
    const tentative = !printed.number && fractions.length === 1 ? fractions[0].split('/') : []
    const number = printed.number || tentative[0]
    const total = printed.total || tentative[1]
    const koreanTagName = !referenceKey && !number
        ? normalize(String(ocr.titleLine || '').match(/(?:[가-힣]\s*){2,}&\s*(?:[가-힣]\s*){2,}/u)?.[0])
        : ''
    if (!referenceKey && !number && !name && !koreanTagName) return null

    const db = new DatabaseSync(databasePath, { readOnly: true })
    let rows
    try {
        const filter = referenceKey ? 'provider=? AND language=? AND external_id=?' : number
            ? 'printed_number = ? AND printed_total = ?'
            : koreanTagName ? "language='ko' AND name_key>=? AND name_key<?" : 'name_key = ?'
        const values = referenceKey ? referenceKey.split(':') : number ? [number, Number(total)] : koreanTagName ? [koreanTagName, koreanTagName + '\u{10ffff}'] : [name]
        rows = db.prepare(`SELECT provider,language,external_id,name,set_code,printed_number,printed_total,image_url,
            image_blob IS NOT NULL AS has_blob,rgb,hash,edge_bits FROM photo_index WHERE ${filter}
            AND fingerprint_version = ? AND edge_version = ? ORDER BY external_id LIMIT 65`)
            .all(...values, FEATURE_VERSION, VERSION)
    } finally {
        db.close()
    }
    // A broad identity can match multiple sets; defer to the existing discovery path.
    if (!rows.length || rows.length > 64) return null

    const [color, edges] = await Promise.all([fingerprint(buffer), edgeDescriptor(buffer)])
    const candidates = []
    for (const row of rows) {
        checkAbort(signal)
        const key = [row.provider, row.language, row.external_id].join(':')
        const image = row.has_blob || referenceImage(row.image_url)
        if (!image) continue
        const evidence = textEvidence(ocr, {
            name: row.name, number: row.printed_number, total: row.printed_total,
        })
        const setConflict = Boolean(printed.set && printed.set !== row.set_code.toUpperCase())
        if (setConflict || evidence.numberConflict || evidence.nameConflict) continue
        const visualScore = similarity(color, { rgb: row.rgb, hash: row.hash })
        const edgeScore = edgeSimilarity(edges.bits, row.edge_bits)
        if (koreanTagName && normalize(row.name).replace(/gx$/, '') !== koreanTagName) continue
        const minimumVisual = referenceKey ? .75 : koreanTagName ? .78 : tentative.length ? .92 : .9
        const minimumEdge = referenceKey ? .3 : koreanTagName ? .58 : tentative.length ? .9 : .75
        if (visualScore < minimumVisual || edgeScore < minimumEdge) continue
        candidates.push({
            id: key,
            name: row.name, language: row.language, setCode: row.set_code,
            number: row.printed_number, setTotal: row.printed_total,
            image: '/api/cards/catalog/index-image/' + encodeURIComponent(key),
            source: row.image_url, prices: [], person: 'Pokémon',
            visualScore, edgeScore, ocrScore: evidence.score,
            matchScore: .75 * edgeScore + .25 * visualScore,
            evidence: { ...evidence, setConflict }, needsReview: true,
        })
    }
    candidates.sort((a, b) => b.matchScore - a.matchScore)
    const [first, second] = candidates
    if (!referenceKey && (!first || second && first.matchScore - second.matchScore < .05)) return null
    return { indexCards: first ? [first] : [], candidates: [], ocr, method: 'image-candidates',
        queryEdge: edges.png.toString('base64'), indexedCards: rows.length, evidenceLimited: true }
}

async function getIndexImage(key, {signal, databasePath = catalogIndexPath()} = {}) {
    if (!databasePath || !validKey.test(key)) return null
    const db = new DatabaseSync(databasePath, { readOnly: true })
    let row
    try {
        row = db.prepare(`SELECT image_url,image_sha256,image_blob FROM photo_index
                         WHERE provider=? AND language=? AND external_id=?`).get(...key.split(':'))
    } finally {
        db.close()
    }
    if (!row) return null
    const url = row.image_blob ? null : referenceImage(row.image_url)
    if (!row.image_blob && !url) return null
    const image = row.image_blob ? {bytes: Buffer.from(row.image_blob), type: 'image/png'}
        : await fetchBounded(url, {signal, timeoutMs: 8000, maxBytes: 8 * 1024 * 1024,
            contentType: /^image\/(jpeg|png|webp)(?:;|$)/i})
    if (createHash('sha256').update(image.bytes).digest('hex') !== row.image_sha256) return null
    return {bytes: image.bytes, mime: image.type.split(';')[0], hash: row.image_sha256}
}

module.exports = { catalogIndexPath, compareCatalogIndex, getIndexImage }
