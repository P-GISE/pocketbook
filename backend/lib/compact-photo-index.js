const { DatabaseSync } = require('node:sqlite')
const { createHash } = require('node:crypto')
const { delimiter } = require('node:path')
const { readFileSync } = require('node:fs')
const { FEATURE_VERSION, fingerprint, similarity } = require('./image-features')
const { VERSION, edgeDescriptor, compareEdges } = require('./card-edges')
const { checkAbort } = require('./request-abort')

const validKey = /^(?:tcgdex:ja:[A-Za-z0-9_-]{1,120}|tcgdex:en:[A-Za-z0-9_.!%-]{1,120}|(?:pokemon-korea|official-printing):ko:[A-Za-z0-9_-]+(?: [A-Za-z0-9_-]+)?)$/
const paths = value => value?.split(delimiter).filter(Boolean) || []
const visualFiles = new Map()
const visualRowBytes = 4 + 64 + 1152

function packedVisuals(path) {
    if (!visualFiles.has(path)) {
        try {
            const bytes = readFileSync(path + '.visual-v1')
            visualFiles.set(path, bytes.length % visualRowBytes === 0 ? bytes : null)
        } catch (error) {
            if (error.code !== 'ENOENT') throw error
            visualFiles.set(path, null)
        }
    }
    return visualFiles.get(path)
}

for (const path of paths(process.env.POCKETBOOK_COMPACT_INDEX)) {
    try { packedVisuals(path) } catch { visualFiles.set(path, null) }
}

function* visualMatches(bytes, color, signal) {
    for (let offset = 0; offset < bytes.length; offset += visualRowBytes) {
        checkAbort(signal)
        const hashOffset = offset + 4
        let distance = 0
        for (let i = 0; i < 64 && distance <= 19; i++) distance += color.hash[i] !== bytes[hashOffset + i] ? 1 : 0
        if (distance > 19) continue
        const visualScore = similarity(color, {
            hash: bytes.subarray(hashOffset, hashOffset + 64),
            rgb: bytes.subarray(hashOffset + 64, offset + visualRowBytes),
        })
        if (visualScore >= .88) yield [bytes.readUInt32LE(offset), visualScore]
    }
}

async function compareCompactIndex(buffer, { signal, databasePath = process.env.POCKETBOOK_COMPACT_INDEX,
    readColor = () => fingerprint(buffer), readEdges = () => edgeDescriptor(buffer) } = {}) {
    if (!databasePath) return null
    checkAbort(signal)
    const color = await readColor()
    const shortlist = []
    for (const path of paths(databasePath)) {
        const db = new DatabaseSync(path, { readOnly: true })
        try {
            const features = db.prepare(`SELECT provider,language,external_id,name,set_code,printed_number,printed_total,
                image_url,edge_bits FROM verified_photo WHERE rowid=?`)
            const packed = packedVisuals(path)
            if (packed) {
                for (const [rowid, visualScore] of visualMatches(packed, color, signal)) {
                    const card = features.get(rowid)
                    if (card) shortlist.push({ card, visualScore, path })
                    if (shortlist.length > 32) return null
                }
                continue
            }
            const hashes = db.prepare(`SELECT rowid, hash FROM verified_photo
                WHERE fingerprint_version=? AND edge_version=?`)
            const colors = db.prepare('SELECT rgb,hash FROM verified_photo WHERE rowid=?')
            const similarHashes = []
            for (const row of hashes.iterate(FEATURE_VERSION, VERSION)) {
                checkAbort(signal)
                if (row.hash.length !== 64) continue
                let distance = 0
                for (let i = 0; i < 64 && distance <= 19; i++) distance += color.hash[i] !== row.hash[i] ? 1 : 0
                if (distance <= 19) similarHashes.push(row.rowid)
            }
            // Read nearby rows together and load edge data only for visual matches.
            similarHashes.sort((a, b) => a - b)
            for (const rowid of similarHashes) {
                checkAbort(signal)
                const visualScore = similarity(color, colors.get(rowid))
                if (visualScore >= .88) shortlist.push({ card: features.get(rowid), visualScore, path })
                if (shortlist.length > 32) return null
            }
        } finally {
            db.close()
        }
    }
    if (!shortlist.length) return null
    const edges = await readEdges()
    const compareQueryEdges = compareEdges(edges.bits)
    const ranked = shortlist.map(({ card, visualScore, path }) => {
        const edgeScore = compareQueryEdges(card.edge_bits)
        return { card, visualScore, edgeScore, matchScore: .75 * edgeScore + .25 * visualScore, path }
    }).sort((a, b) => b.matchScore - a.matchScore)
    const { pixels, correlation } = require('./printing-comparison')
    const photo = await pixels(buffer)
    let [match] = ranked
    if (ranked.slice(1).some(other => match.visualScore - other.visualScore < .02 || match.edgeScore - other.edgeScore < .025)) {
        const rivals = ranked.filter(other => match.visualScore - other.visualScore < .02 || match.edgeScore - other.edgeScore < .025)
        match = await distinguishJapanesePrinting(photo, rivals, signal)
    }
    if (!match?.card.name || match.visualScore < .92 || match.edgeScore < .9) return null
    const { card, visualScore, edgeScore, matchScore } = match
    const id = [card.provider, card.language, card.external_id].join(':')
    if (!validKey.test(id)) return null
    checkAbort(signal)
    const reference = getCompactImage(id, match.path)
    // shortcut: the title window rejects shared artwork across printings; uncertain photos use OCR.
    if (!reference || correlation(photo, await pixels(reference.bytes), [40, 16, 155, 29], 15, 12) < .42) return null
    return {
        indexCards: [{ id, name: card.name, language: card.language, setCode: card.set_code,
            number: card.printed_number, setTotal: card.printed_total, source: card.image_url,
            image: '/api/cards/catalog/compact-image/' + encodeURIComponent(id), prices: [], person: 'Pokémon',
            visualScore, edgeScore, matchScore, needsReview: true }],
        candidates: [], ocr: {}, method: 'image-candidates',
        queryEdge: edges.png.toString('base64'), indexedCards: shortlist.length, evidenceLimited: true,
    }
}

function getCompactImage(key, databasePath = process.env.POCKETBOOK_COMPACT_INDEX) {
    if (!databasePath || !validKey.test(key)) return null
    for (const path of paths(databasePath)) {
        const db = new DatabaseSync(path, { readOnly: true })
        try {
            const row = db.prepare(`SELECT thumbnail,thumbnail_sha256 FROM verified_photo
                WHERE provider=? AND language=? AND external_id=?`).get(...key.split(':'))
            if (!row) continue
            const bytes = Buffer.from(row.thumbnail)
            if (createHash('sha256').update(bytes).digest('hex') !== row.thumbnail_sha256) return null
            return { bytes, mime: 'image/webp', hash: row.thumbnail_sha256 }
        } finally {
            db.close()
        }
    }
    return null
}

async function distinguishJapanesePrinting(photo, candidates, signal) {
    if (candidates.length !== 2 || candidates.some(({card}) => card.language !== 'ja' || !card.name)
        || candidates[0].card.set_code === candidates[1].card.set_code) return null
    const names = candidates.map(({card}) => card.name.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, ''))
    if (names[0] !== names[1]) return null
    const { pixels, correlation } = require('./printing-comparison')
    const scores = []
    for (const candidate of candidates) {
        checkAbort(signal)
        const { card } = candidate
        const image = getCompactImage([card.provider, card.language, card.external_id].join(':'), candidate.path)
        if (!image) return null
        const printedRegion = correlation(photo, await pixels(image.bytes), [22, 464, 120, 25], 15, 12)
        scores.push({ candidate, printedRegion })
    }
    scores.sort((a,b) => b.printedRegion - a.printedRegion)
    return scores[0].printedRegion >= .62 && scores[0].printedRegion - scores[1].printedRegion >= .10
        ? scores[0].candidate : null
}

module.exports = { compareCompactIndex, getCompactImage }
