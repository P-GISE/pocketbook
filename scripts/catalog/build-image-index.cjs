/* Index verified image responses using Pocketbook's existing feature functions. */
const { DatabaseSync } = require('node:sqlite')
const { createHash } = require('node:crypto')
const { setTimeout: delay } = require('node:timers/promises')
const sharp = require('/app/backend/node_modules/sharp')
const { getKorean } = require('/app/backend/lib/korean-live-provider')
const { fingerprint, FEATURE_VERSION } = require('/app/backend/lib/image-features')
const { edgeDescriptor, VERSION } = require('/app/backend/lib/card-edges')

const MAX_BYTES = 8 * 1024 * 1024
const [catalogPath, indexPath, limitArg = '0'] = process.argv.slice(2)
const limit = Number(limitArg)
if (!catalogPath || !indexPath || catalogPath === indexPath || !Number.isSafeInteger(limit) || limit < 0) {
    throw Error('Usage: node build-image-index.cjs listings.sqlite3 index.sqlite3 [limit]')
}

async function download(imageUrl) {
    const url = new URL(imageUrl)
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        !(['assets.tcgdex.net', 'pokemoncard.co.kr'].includes(url.hostname) ||
          url.hostname === 'www.pokemon-card.com' &&
          /^\/assets\/images\/card_images\/(?:large|legend)\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.jpg$/i.test(url.pathname) &&
          !url.search)) {
        throw Error('unexpected_image_url')
    }
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) })
    if (!response.ok) throw Error('http_' + response.status)
    if (!/^image\/(?:jpeg|png|webp)(?:;|$)/i.test(response.headers.get('content-type') ?? '')) {
        await response.body?.cancel()
        throw Error('unexpected_content_type')
    }
    const chunks = []
    let length = 0
    for await (const chunk of response.body) {
        length += chunk.length
        if (length > MAX_BYTES) throw Error('image_too_large')
        chunks.push(chunk)
    }
    return Buffer.concat(chunks, length)
}

async function main() {
    const catalog = new DatabaseSync(catalogPath, { readOnly: true })
    const index = new DatabaseSync(indexPath)
    try {
        index.exec(`
            CREATE TABLE IF NOT EXISTS descriptors (
                provider TEXT NOT NULL, language TEXT NOT NULL, external_id TEXT NOT NULL,
                image_url TEXT NOT NULL, image_sha256 TEXT NOT NULL,
                fingerprint_version TEXT NOT NULL, edge_version TEXT NOT NULL,
                rgb BLOB NOT NULL, hash BLOB NOT NULL, edge_bits BLOB NOT NULL,
                PRIMARY KEY(provider,language,external_id)
            );
            CREATE TABLE IF NOT EXISTS verified_printings (
                provider TEXT NOT NULL, language TEXT NOT NULL, external_id TEXT NOT NULL,
                name TEXT NOT NULL, set_code TEXT NOT NULL, printed_number TEXT NOT NULL,
                printed_total TEXT, official_image_url TEXT NOT NULL,
                PRIMARY KEY(provider,language,external_id)
            );
            CREATE TABLE IF NOT EXISTS failures (
                provider TEXT NOT NULL, language TEXT NOT NULL, external_id TEXT NOT NULL,
                image_url TEXT NOT NULL, reason TEXT NOT NULL,
                PRIMARY KEY(provider,language,external_id)
            );
        `)
        const rows = catalog.prepare(`SELECT provider,language,external_id,image_url
            FROM listings WHERE image_url IS NOT NULL ORDER BY ROW_NUMBER() OVER (PARTITION BY language ORDER BY external_id), language`).all()
        const current = index.prepare(`SELECT 1 FROM descriptors
            WHERE provider=? AND language=? AND external_id=? AND image_url=?
              AND fingerprint_version=? AND edge_version=?`)
        const insert = index.prepare(`INSERT OR REPLACE INTO descriptors VALUES (?,?,?,?,?,?,?,?,?,?)`)
        const failed = index.prepare(`INSERT OR REPLACE INTO failures VALUES (?,?,?,?,?)`)
        const recovered = index.prepare(`DELETE FROM failures WHERE provider=? AND language=? AND external_id=?`)
        const printing = index.prepare('INSERT OR REPLACE INTO verified_printings VALUES (?,?,?,?,?,?,?,?)')
        let attempted = 0
        for (const row of rows) {
            const id = [row.provider, row.language, row.external_id]
            if (current.get(...id, row.image_url, FEATURE_VERSION, VERSION)) continue
            if (limit && attempted >= limit) break
            attempted++
            try {
                const detail = row.provider === 'pokemon-korea'
                    ? await getKorean(row.external_id, { signal: AbortSignal.timeout(12000) })
                    : null
                const bytes = await download(detail?.image ?? row.image_url)
                const { width, height } = await sharp(bytes, { limitInputPixels: 20000000 }).metadata()
                if (!width || !height || width >= height) throw Error('invalid_card_dimensions')
                const color = await fingerprint(bytes)
                const edge = await edgeDescriptor(bytes)
                if (edge.bits.length !== 2880) throw Error('invalid_edge_descriptor')
                insert.run(...id, row.image_url, createHash('sha256').update(bytes).digest('hex'),
                    FEATURE_VERSION, VERSION, Buffer.from(color.rgb), Buffer.from(color.hash), edge.bits)
                if (detail) {
                    printing.run(...id, detail.name, detail.set.id, detail.localId,
                        detail.printedDenominator, detail.image)
                }
                recovered.run(...id)
            } catch (error) {
                failed.run(...id, row.image_url, String(error.message).slice(0, 160))
                if (error.message === 'http_429' || error.upstreamStatus === 429) {
                    throw Error('provider_rate_limit_checkpointed')
                }
            }
            if (attempted % 100 === 0) console.log(JSON.stringify({ attempted }))
            await delay(750)
        }
        console.log(JSON.stringify({ attempted, indexed: index.prepare(
            'SELECT language,COUNT(*) AS count FROM descriptors GROUP BY language').all(),
            failures: index.prepare('SELECT language,COUNT(*) AS count FROM failures GROUP BY language').all() }))
    } finally {
        index.close()
        catalog.close()
    }
}

main().catch(error => {
    console.error(error.message)
    process.exitCode = 1
})
