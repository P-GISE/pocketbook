const { createHash } = require('node:crypto')
const { createReadStream, statfsSync } = require('node:fs')
const { readFile } = require('node:fs/promises')
const { dirname, join } = require('node:path')
const { createInterface } = require('node:readline')
const { DatabaseSync } = require('node:sqlite')
const { setTimeout: delay } = require('node:timers/promises')
const sharp = require('sharp')
const { fingerprint, FEATURE_VERSION } = require('../lib/image-features')
const { edgeDescriptor, VERSION } = require('../lib/card-edges')
const { referenceImage } = require('../lib/catalog-photo-index')
const { fetchBounded } = require('../lib/upstream')

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const limit = 8 * 1024 * 1024
const cardBackSha256 = 'fd7c3800f9b8ebadf4b31a735f569a180e66201741b00fafa17879967884ad2c'
const downloadTimeoutMs = 18000

function reviewedReference(row) {
    const url = new URL(row.image_url)
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) return null
    if (row.review_status === 'exact-official-record' && url.hostname === 'press.pokemon.com'
        && url.pathname === '/Files/File') return url.href
    if (row.review_status === 'exact-official-record' && row.provider === 'pokemon-korea'
        && row.language === 'ko' && row.external_id === 'BS2023014150m'
        && row.evidence_page === 'https://pokemoncard.co.kr/cards/detail/BS2023014150m'
        && url.hostname === 'cards.image.pokemonkorea.co.kr' && url.search === '?w=512'
        && url.pathname === '/data/wmimages/SV/SV2a/SV2a_150_m.png') return url.href
    if (row.review_status === 'exact-live-listing' && url.hostname === 'img.japanesepokecards.com'
        && /^\/s\/[\w-]+\/[\w-]+\.webp$/.test(url.pathname) && !url.search
        && /^https:\/\/japanesepokecards\.com\/sets\/[a-z0-9-]+-japanese-card-list\/$/.test(row.evidence_page)) return url.href
    if (row.review_status === 'exact-pcg-listing' && url.hostname === 'pcg-search.com'
        && /^\/img\/[\w-]+\/[\w-]+\.png$/.test(url.pathname) && !url.search
        && row.evidence_page === url.origin + url.pathname.replace(/^\/img\//, '/card/').replace(/\.png$/, '.php')) return url.href
    if (row.review_status === 'exact-retro-archive' && url.hostname === 'www.retrotcg.net'
        && /^\/api\/card-image\/pokemon-tcg\/[\w-]+$/.test(url.pathname) && url.search === '?w=600'
        && /^PMCG[56]$/.test(row.set_code) && row.evidence_archive === 'retro' + row.set_code.at(-1) + '.html') return url.href
    if (row.review_status === 'exact-pokellector-listing' && row.provider === 'tcgdex' && row.language === 'ja'
        && url.hostname === 'den-cards.pokellector.com' && !url.search) {
        const key = /^(PMCG[56])-(\d{3})$/.exec(row.external_id)
        const asset = /^\/(31[67])\/[A-Za-z0-9_-]+\.B0([56])\.(\d+)\.(\d{5})\.png$/.exec(url.pathname)
        if (key && asset && row.set_code === key[1] && key[1] === 'PMCG' + asset[2]
            && Number(key[2]) === Number(asset[3]) && Number(asset[1]) === 311 + Number(asset[2])
            && Number(asset[4]) === (asset[2] === '5' ? 38324 : 38420) + Number(key[2])) return url.href
    }
    if (row.review_status === 'exact-pmcg1-archive' && url.hostname === 'images.dexli.st'
        && /^\/ja\/japan-pokellector-[\w-]+\/high\.webp$/.test(url.pathname) && !url.search
        && row.set_code === 'PMCG1' && row.evidence_archive === 'pmcg1-review.json') return url.href
    if (row.review_status === 'exact-en-archive' && url.hostname === 'images.pokemontcg.io'
        && url.pathname === '/ex10/!.png' && !url.search
        && row.external_id === 'exu-!' && row.evidence_archive === 'unseen.json') return url.href
    if (row.review_status === 'exact-dexli-archive' && url.hostname === 'images.dexli.st'
        && /^\/ja\/japan-(?:pokellector-[\w-]+|pcg-search-1st4\d{3}-[a-f0-9]+)\/high\.webp$/.test(url.pathname) && !url.search
        && /^PMCG[234]$/.test(row.set_code) && row.evidence_archive === 'pmcg234-review.json') return url.href
    if (row.review_status === 'exact-dexli-live' && row.language === 'ja' && !url.search
        && url.hostname === 'images.dexli.st' && ['M6','M6a','SM8b','SM11b'].includes(row.set_code)
        && row.evidence_page === `https://dexli.st/sets/japan/${row.set_code.toLowerCase()}`
        && /^\/ja\/japan-(?:serebii-)?[\w-]+-[a-f0-9]+\/high\.webp$/.test(url.pathname)) return url.href
    if (row.review_status === 'exact-dexli-unnumbered' && row.language === 'ja' && !url.search
        && url.hostname === 'images.dexli.st' && ['VS1','PMCG4'].includes(row.set_code) && !row.printed_number
        && row.evidence_page === `https://dexli.st/sets/japan/${row.set_code.toLowerCase()}`
        && /^\/ja\/japan-(?:pokellector-2784[678]|pcg-search-1st4007)-[a-f0-9]+\/high\.webp$/.test(url.pathname)) return url.href
    if (row.review_status === 'exact-vs-archive' && url.hostname === 'img.japanesepokecards.com'
        && /^\/s\/pokemon-vs-japanese\/[\w-]+\.webp$/.test(url.pathname) && !url.search
        && row.set_code === 'VS1' && row.evidence_archive === 'vs-last-urls.json') return url.href
    if (row.review_status === 'exact-vs-lenz-archive' && url.hostname === 'poke-images.nyc3.cdn.digitaloceanspaces.com'
        && /^\d{3}$/.test(row.printed_number) && url.pathname === `/high/ja-vs1_ja-${row.printed_number}.webp`
        && !url.search && row.set_code === 'VS1' && row.evidence_archive === 'lenzset.html') return url.href
    if (row.review_status === 'exact-pocket-archive' && row.language === 'en' && !url.search) {
        if (url.hostname === 'r2.pokedaily.net' && /^\/m\/pocket\/(B1a|B2a|P-A)\/[\w-]+_\d{3}_EN_SM\.webp$/.test(url.pathname)
            && /^(dailyb|pa|b1a|b2a)\.html$/.test(row.evidence_archive)) return url.href
        if (url.hostname === 'tcgpocket-card-art-a.pages.dev' && /^\/images\/game-cards\/v2\/[\w-]+\/en\.[a-f0-9]+\.webp$/.test(url.pathname)
            && /^(pocket-a2|pocket-a3|b1a|b2a)\.html$/.test(row.evidence_archive)) return url.href
    }
    if (row.review_status === 'exact-shinybeak-listing' && url.hostname === 'images.scrydex.com'
        && row.language === 'ja' && !url.search) {
        const asset = /^\/pokemon\/([\w.-]+_ja)-[\w.-]+\/(?:medium|small|large)$/.exec(url.pathname)
        const listing = /^https:\/\/shinybeak\.com\/sets\/([\w.-]+_ja)\?page=[1-8]$/.exec(row.evidence_page)
        if (asset && listing && asset[1] === listing[1]) return url.href
    }
    if (row.review_status === 'exact-final-archive' && !url.search) {
        if (row.evidence_archive === 'globe.html' && url.hostname === 'www.tcgglobe.com'
            && row.set_code === 'mfb' && /^mfb-\d+$/.test(row.external_id)) {
            const source = '/assets/sell-catalogue/pokemon-fallback/'
            if (url.pathname === `${source}bulbagarden/mfb/${row.external_id}.jpg`
                || !row.printed_number && url.pathname === `${source}eyevo/mfb/${row.external_id}.png`) return url.href
        }
        if (row.evidence_archive === 'serebii-m6a.json' && url.hostname === 'www.serebii.net'
            && /^M6a-\d{3}$/.test(row.external_id)
            && url.pathname === `/card/30thcelebrationjapan/${row.external_id.slice(4)}.jpg`) return url.href
        if (row.evidence_archive === 'm6a-energy.json' && url.hostname === 'bills-archive.nyc3.cdn.digitaloceanspaces.com'
            && /^M6a-[A-Z]{3}$/.test(row.external_id) && /^\/30th\/30th_JP_energy_[a-z]+\.webp$/.test(url.pathname)) return url.href
        if (url.hostname === 'images.scrydex.com') {
            if (row.evidence_archive === 'sve.html' && /^sve-\d{3}$/.test(row.external_id)
                && url.pathname === `/pokemon/sve-${Number(row.external_id.slice(4))}/medium`) return url.href
            if (row.evidence_archive === 'scrydex-rest.json' && row.language === 'ja'
                && /^\/pokemon\/[\w.-]+_ja-\d+\/medium$/.test(url.pathname)) return url.href
        }
    }
    if (row.review_status === 'exact-printed-archive' && row.language === 'en' && !url.search) {
        if (row.evidence_archive === 'me55c.json' && row.set_code === '30th-c'
            && url.hostname === 'images.scrydex.com' && /^\/pokemon\/me55c-\d+[a-z]?\/large$/.test(url.pathname)) return url.href
        if (url.hostname === 'images.pokemontcg.io') {
            if (row.evidence_archive === 'classic.json' && row.set_code === 'cel25cc'
                && /^\/cel25c\/[\w-]+\.png$/.test(url.pathname)) return url.href
            if (/^ecard[23]$/.test(row.set_code) && row.evidence_archive === `last-${row.set_code}.json`
                && new RegExp(`^/${row.set_code}/H[0-9]+[.]png$`).test(url.pathname)) return url.href
        }
    }
    if (row.review_status === 'exact-collector-archive' && !url.search) {
        if (row.evidence_archive === 'aq.html' && row.set_code === 'ecard2' && row.language === 'en'
            && url.hostname === 'hvkcwfcvizrvhkerupfc.supabase.co'
            && /^\/storage\/v1\/object\/public\/card-images\/AQ-[\w.-]+\.jpg$/.test(url.pathname)) return url.href
        if (row.evidence_archive === 'sm2l-rep.json' && row.set_code === 'SM2L' && row.language === 'ja'
            && url.hostname === 'tcgrepublic.com' && /^\/media\/binary\/(?:\d+\/){3}\d+\.jpg$/.test(url.pathname)) return url.href
        if (row.evidence_archive === 'ko-alternatives.json' && row.language === 'ko' && row.external_id === 'BS2023014150m'
            && url.hostname === 'img.tcginside.com' && url.pathname === '/kr/sv2a/BS2023014150m.webp') return url.href
        if (row.language === 'ja' && url.hostname === 'limitlesstcg.nyc3.cdn.digitaloceanspaces.com'
            && ((row.set_code === 'M6a' && row.evidence_archive === 'm6a-late.json')
                || (row.set_code === 'SM12a' && row.evidence_archive === 'late-sm.json'))) {
            const number = row.external_id.slice(row.set_code.length + 1)
            if (/^\d{3}$/.test(number) && url.pathname === `/tpc/${row.set_code}/${row.set_code}_${number}_R_JP_SM.png`) return url.href
        }
    }
    if (row.review_status === 'exact-neo-legacy' && url.hostname === 'old.pokemonaaah.net'
        && row.language === 'ja' && row.set_code === 'neo1' && !url.search
        && /^\/tcg\/neogenesis\/japanese-cards\/\d{3}-[\w-]+\.jpg$/.test(url.pathname)
        && row.evidence_archive === 'neo-alt.html'
        && /^https:\/\/shinybeak\.com\/sets\/neo1_ja\?page=[1-4]$/.test(row.evidence_page)) return url.href
    if (row.review_status === 'exact-limitless-live' && row.language === 'ja' && !url.search
        && ['M6','SM6','SM8b'].includes(row.set_code) && /^\d{3}$/.test(row.printed_number)
        && url.hostname === 'limitlesstcg.nyc3.cdn.digitaloceanspaces.com') {
        const number = Number(row.printed_number)
        if (row.evidence_page === `https://limitlesstcg.com/cards/jp/${row.set_code}/${number}`
            && url.pathname === `/tpc/${row.set_code}/${row.set_code}_${number}_R_JP_SM.png`) return url.href
    }
    if (row.review_status === 'exact-minority-archive') {
        const source = {
            '30th-c-022': ['me55c.json','https://images.scrydex.com/pokemon/me55c-106p/large'],
            'cel25cc-CC014': ['classic.json','https://images.pokemontcg.io/cel25c/93_A.png'],
            'exu-%3F': ['unseen.json','https://images.pokemontcg.io/ex10/question.png'],
            BS2025007109: ['koalt.html','https://img.tcginside.com/kr/sv11b/BS2025007109.webp'],
            BS2017001032: ['meow-ko.html','https://pub-41c2ef36112f48f3bba1ce11a627209d.r2.dev/card-images/ko/ko-SM1S/ko-SM1S-032_060_large.webp'],
        }[row.external_id]
        if (source && source[0] === row.evidence_archive && source[1] === url.href) return url.href
        if (row.evidence_archive === 'meta30.html' && row.language === 'ja' && row.set_code === 'M6a'
            && url.hostname === 'cdn.shopify.com' && /^[BGR]$/.test(row.printed_number)
            && url.pathname === `/s/files/1/0916/7424/7510/files/30th-celebration-jp-${row.printed_number}-mew-rgb.jpg`
            && /^\?v=\d+$/.test(url.search)) return url.href
    }
    if (row.review_status === 'exact-promo-original' && row.language === 'en'
        && url.hostname === 'images.scrydex.com' && !url.search && /^SWSH(?:299|300|301)$/.test(row.printed_number)
        && row.external_id === `swshp-${row.printed_number}`
        && url.pathname === `/pokemon/${row.external_id}/large`
        && row.evidence_archive === `sw${row.printed_number.slice(4)}.png`) return url.href
    if (row.review_status === 'exact-bwp-original' && row.language === 'en' && row.set_code === 'bwp'
        && url.hostname === 'images.scrydex.com' && !url.search
        && ((row.external_id === 'bwp-BW04' && row.printed_number === 'BW004' && row.name === 'Reshiram')
            || (row.external_id === 'bwp-BW05' && row.printed_number === 'BW005' && row.name === 'Zekrom'))
        && url.pathname === `/pokemon/bwp-${row.printed_number}/large`
        && row.evidence_page === `https://scrydex.com/pokemon/cards/${row.name.toLowerCase()}/bwp-${row.printed_number}`) return url.href
    if (row.review_status === 'exact-graded-archive' && row.language === 'en' && row.external_id === 'svp-500'
        && row.evidence_archive === 'tera.html'
        && url.href === 'https://i.ebayimg.com/images/g/hfMAAeSw1rFq0NNo/s-l1600.webp') return url.href
    if (row.review_status === 'exact-hgss-original' && row.language === 'en' && row.external_id === 'hgssp-HGSS18'
        && row.name === 'Tropical Tidal Wave' && row.printed_number === 'HGSS18'
        && row.evidence_page === 'https://pokemon.trackingtcg.com/cards/HSP-HGSS18'
        && url.href === 'https://cdn.trackingtcg.com/pokemon-international/heartgold-and-soulsilver/heartgold-and-soulsilver-black-star-promos/cards/HGSS18/full.png') return url.href
    if (row.review_status === 'exact-retailer-live' && row.language === 'ja' && !url.search) {
        const evidence = {
            'M6a-119': ['https://www.pokeca.net/product/24309','https://www.pokeca.net/data/pokeca/product/m6ac/119.jpg'],
            'M6a-121': ['https://www.pokeca.net/product/24311','https://www.pokeca.net/data/pokeca/product/m6ac/121.jpg'],
            'M6a-131': ['https://pokeca.jp/card/m6a-131/','https://pokeca.jp/wp-content/uploads/pokeca/cards/tc/m6a-131.webp'],
            'VS1-021': ['https://www.serebii.net/card/vs/021.shtml','https://www.serebii.net/card/vs/21.jpg'],
        }[row.external_id]
        if (evidence && evidence[0] === row.evidence_page && evidence[1] === url.href) return url.href
    }
    if (row.review_status === 'exact-xya-archive' && row.language === 'en' && row.set_code === 'xya'
        && url.hostname === 'product-images.tcgplayer.com' && !url.search && /^\d+$/.test(row.evidence_product)
        && row.evidence_archive === 'alt.html'
        && url.pathname === `/fit-in/656x656/${row.evidence_product}.jpg`) return url.href
    if (row.review_status === 'exact-pokenin-live' && row.language === 'ja'
        && ['S8b','S12a'].includes(row.set_code) && url.hostname === 'cdn.shopify.com'
        && row.evidence_page === `https://www.pokeninjapan.store/ko/pages/card-index/${row.set_code.toLowerCase()}`
        && /^\/s\/files\/1\/0515\/3003\/9451\/files\/[\w-]+_300x\.jpg$/.test(url.pathname)
        && /^\?v=\d+$/.test(url.search)) return url.href
    const scrydexPage = /^https:\/\/scrydex\.com\/pokemon\/expansions\/[\w-]+\/[\w.-]+$/.test(row.evidence_page)
    const pokemonTcgPage = /^https:\/\/raw\.githubusercontent\.com\/PokemonTCG\/pokemon-tcg-data\/master\/cards\/en\/[\w.-]+\.json$/.test(row.evidence_page)
    const historical = row.review_status === 'exact-historical-verification'
    const exactCatalog = row.review_status === 'exact-en-catalog'
    if (url.hostname === 'images.scrydex.com' && /^\/pokemon\/[\w-]+\/(small|medium|large)$/.test(url.pathname)
        && !url.search && (historical || exactCatalog && scrydexPage)) return url.href
    if (url.hostname === 'images.pokemontcg.io' && /^\/[\w.-]+\/[\w-]+\.png$/.test(url.pathname)
        && !url.search && (historical || exactCatalog && pokemonTcgPage)) return url.href
    if (url.hostname === 'www.pokemon-card.com' && /^\/info\/\d{4}\/\d{2}\/images\/[\w.-]+$/.test(url.pathname)
        && !url.search && historical) return url.href
    return null
}

function checkStorage(path) {
    const stat = statfsSync(dirname(path))
    if (stat.bavail * stat.bsize < 2 * 1024 ** 3) {
        throw Object.assign(new Error('Storage reserve reached'), { code: 'STORAGE_RESERVE' })
    }
}

async function main() {
    const [, , manifest, path, reviewed, archivedImages] = process.argv
    const db = new DatabaseSync(path)
    try {
        db.exec('PRAGMA busy_timeout=10000; PRAGMA journal_mode=WAL;')
        db.exec(`CREATE TABLE IF NOT EXISTS verified_photo (
            provider TEXT NOT NULL, language TEXT NOT NULL, external_id TEXT NOT NULL,
            name TEXT NOT NULL, set_code TEXT, printed_number TEXT, printed_total TEXT,
            image_url TEXT NOT NULL, source_sha256 TEXT NOT NULL,
            fingerprint_version TEXT NOT NULL, edge_version TEXT NOT NULL,
            rgb BLOB NOT NULL, hash BLOB NOT NULL, edge_bits BLOB NOT NULL,
            thumbnail BLOB NOT NULL, thumbnail_sha256 TEXT NOT NULL,
            PRIMARY KEY(provider,language,external_id)
        )`)
        const existing = db.prepare(`SELECT 1 FROM verified_photo WHERE provider=? AND language=? AND external_id=?
            AND image_url=? AND source_sha256=? AND fingerprint_version=? AND edge_version=?`)
        const updateName = db.prepare(`UPDATE verified_photo SET name=?
            WHERE provider=? AND language=? AND external_id=? AND name IS NOT ?`)
        const save = db.prepare('INSERT OR REPLACE INTO verified_photo VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        const counts = { saved: 0, resumed: 0, failed: 0 }
        let backoffMs = 0
        let resumeUpstreamAt = 0
        async function index(row) {
            const id = [row.provider, row.language, row.external_id]
            try {
                const url = referenceImage(row.image_url) || (reviewed === '--reviewed' && reviewedReference(row))
                if (!url) throw new Error('source-needs-review')
                if (!/^[a-f0-9]{64}$/.test(row.image_sha256)) throw new Error('invalid-source-sha256')
                if (row.image_sha256 === cardBackSha256) throw new Error('reference-is-card-back')
                if (existing.get(...id, row.image_url, row.image_sha256, FEATURE_VERSION, VERSION)) {
                    if (row.name) updateName.run(row.name, ...id, row.name)
                    counts.resumed++
                    return
                }
                while (!archivedImages && Date.now() < resumeUpstreamAt) await delay(resumeUpstreamAt - Date.now())
                const bytes = archivedImages ? await readFile(join(archivedImages, row.image_sha256)) : (await fetchBounded(url, { timeoutMs: downloadTimeoutMs, maxBytes: limit,
                    headers: { 'User-Agent': 'Pocketbook reference verification' },
                    contentType: row.review_status === 'exact-vs-lenz-archive'
                        || row.review_status === 'exact-minority-archive' && row.external_id === 'BS2017001032'
                        ? /^(?:image\/webp|application\/octet-stream)(?:;|$)/i
                        : /^image\/(jpeg|png|webp)(?:;|$)/i })).bytes
                if (Date.now() >= resumeUpstreamAt) backoffMs = 0
                if (bytes.length > limit || sha256(bytes) !== row.image_sha256) throw new Error('source-sha256-mismatch')
                const color = await fingerprint(bytes)
                const edges = await edgeDescriptor(bytes)
                const thumbnail = await sharp(bytes, { limitInputPixels: 20000000 }).rotate()
                    .resize({ width: 192, height: 268, fit: 'inside', withoutEnlargement: true })
                    .webp({ quality: 70 }).toBuffer()
                checkStorage(path)
                save.run(...id, row.name || '', row.set_code, row.printed_number, row.printed_total,
                    row.image_url, row.image_sha256, FEATURE_VERSION, VERSION,
                    Buffer.from(color.rgb), Buffer.from(color.hash), edges.bits, thumbnail, sha256(thumbnail))
                counts.saved++
            } catch (error) {
                if (String(error.code || '').startsWith('ERR_SQLITE') || error.code === 'STORAGE_RESERVE') throw error
                if ([429, 503].includes(error.upstreamStatus) && Date.now() >= resumeUpstreamAt) {
                    backoffMs = Math.min(300000, Math.max(60000, backoffMs * 2))
                    resumeUpstreamAt = Date.now() + backoffMs
                }
                counts.failed++
                console.log(JSON.stringify({ id, reason: error.message, upstreamStatus: error.upstreamStatus }))
            }
        }
        const lines = createInterface({ input: createReadStream(manifest), crlfDelay: Infinity })
        const iterator = lines[Symbol.asyncIterator]()
        let stopped = false
        async function worker() {
            try {
                while (!stopped) {
                    const { done, value } = await iterator.next()
                    if (done || stopped) return
                    await index(JSON.parse(value))
                }
            } catch (error) {
                stopped = true
                throw error
            }
        }
        const parallelism = Number(process.env.POCKETBOOK_INDEX_WORKERS || 3)
        if (!Number.isInteger(parallelism) || parallelism < 1 || parallelism > 3) throw new Error('Invalid worker count')
        const result = await Promise.allSettled(Array.from({ length: parallelism }, worker))
        lines.close()
        const rejected = result.find(result => result.status === 'rejected')
        if (rejected) throw rejected.reason
        db.exec('CREATE INDEX IF NOT EXISTS verified_hashes ON verified_photo(fingerprint_version,edge_version,hash)')
        if (db.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw new Error('Invalid staging index')
        console.log(JSON.stringify(counts))
        if (counts.failed) process.exitCode = 1
    } finally {
        db.close()
    }
}

main().catch(error => {
    console.error(error.message)
    process.exitCode = 1
})
