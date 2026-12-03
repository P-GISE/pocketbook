const crypto = require('node:crypto')
const references = require('./capefear-cash-reference-map.json')
const source = 'capefear'
const table = 'market_public_buylist_references'
const policyUrl = 'https://www.capefeargames.com/buylist'
const maxAgeMs = 48 * 60 * 60 * 1000
const labels = {n: '일반', h: '홀로', r: '리버스 홀로'}
let inFlight

function decode(value) {
    return String(value).replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (_, entity) => {
        if (entity[0] === '#') {
            const number = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1))
            if (!Number.isSafeInteger(number) || number < 0 || number > 0x10ffff) throw Error('Invalid HTML entity')
            return String.fromCodePoint(number)
        }
        return {amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' '}[entity.toLowerCase()]
    })
}
function plain(value) {
    return decode(String(value).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
}
function attrs(value) {
    return Object.fromEntries([...String(value).matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], decode(m[2])]))
}
function detail(html, name) {
    const match = html.match(new RegExp('<div class="' + name + '">([\\s\\S]*?)<\\/div>'))
    if (!match) return null
    const values = [...match[1].matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)]
    return values.length === 1 ? plain(values[0][1]) : null
}
function checkedTime(value) {
    const time = typeof value === 'number' ? value : Date.parse(value)
    if (!Number.isFinite(time) || time > Date.now() + 300000 || Date.now() - time > maxAgeMs) throw Error('Invalid Cape Fear observation time')
    return time
}
function validatePolicy(html) {
    const text = plain(html)
    for (const clause of [
        'Cash payouts are only available for in-store buylists up to $300.',
        'Any amount after $300 will be paid out in a check.',
        'Checks are fee-free, can be mailed within the United States, and have a $10 minimum.',
        'PayPal charges a 3-5% fee for using their services.',
        'If you are trying to seek an international payment method outside of the above listed, contact us'
    ]) if (!text.includes(clause)) throw Error('Cape Fear payout policy changed or unavailable')
    return {
        cashTransactionLimitMinor: 30000, cashLocation: 'US store only',
        aboveCashLimit: 'check', mailedCheckCountry: 'US', mailedCheckMinimumMinor: 1000,
        paypalFeePercentRange: [3, 5], internationalPaymentConfirmed: false,
        notGrade10: true, notCompletedSale: true, notGlobalNetCash: true,
        inspectionMayReduce: true, policyUrl, policySha256: crypto.createHash('sha256').update(html).digest('hex')
    }
}
function parsePage(html, reference, observedAt = Date.now()) {
    const time = checkedTime(observedAt)
    const metas = [...html.matchAll(/<meta\b([^>]+)>/gi)].map(m => attrs(m[1]))
    const page = metas.find(m => m.class === 'site-settings')
    if (!page || page['data-mode'] !== 'buylist' || page['data-template'] !== 'product' ||
        page['data-controller'] !== 'products') throw Error('Unrecognized Cape Fear product page')
    const held = reason => ({status: 'held', catalogKey: reference.catalog_key, reason})
    if (page['data-product-id'] !== reference.product_id || page['data-product'] !== reference.title ||
        page['data-category'] !== reference.source_category) return held('Product identity changed')
    if (!/"currency"\s*:\s*"USD"/.test(html)) return held('Currency changed')
    if (detail(html, 'set') !== reference.expected_detail_set ||
        detail(html, 'card-number') !== reference.expected_detail_number ||
        detail(html, 'finish') !== reference.source_finish ||
        detail(html, 'rarity') !== reference.expected_rarity ||
        detail(html, 'edition') !== reference.expected_edition) return held('Printing metadata changed')
    const images = [...html.matchAll(/<img\b([^>]+)>/gi)].map(m => attrs(m[1]))
        .filter(m => m.alt === reference.title && m.class === 'pre-zoom')
    if (images.length !== 1 || images[0].src !== reference.full_image_url) return held('Source image changed')
    const variants = []
    for (const match of html.matchAll(/<form class="add-to-cart-form"([^>]+)>([\s\S]*?)<\/form>/g)) {
        const data = attrs(match[1])
        if (data['data-vid'] !== reference.variant_id) continue
        if (data['data-id'] !== reference.product_id || data['data-name'] !== reference.title ||
            data['data-category'] !== reference.source_category || data['data-variant'] !== 'NM-Mint')
            return held('Condition or variant identity changed')
        const quantityMatch = match[2].match(/<input\b[^>]*\bmax="(\d+)"/)
        if (!quantityMatch || !/^\$(?:\d+|\d{1,3}(?:,\d{3})+)\.\d{2}$/.test(data['data-price'] || ''))
            return held('Unrecognized cash or buying capacity')
        const amountMinor = Math.round(Number(data['data-price'].slice(1).replaceAll(',', '')) * 100)
        const quantity = Number(quantityMatch[1])
        if (!Number.isSafeInteger(amountMinor) || amountMinor < 0 || !Number.isSafeInteger(quantity) || quantity < 0)
            return held('Invalid cash or buying capacity')
        variants.push({amountMinor, quantity})
    }
    if (!variants.length) return held('Verified NM variant missing')
    if (variants.some(v => v.amountMinor !== variants[0].amountMinor || v.quantity !== variants[0].quantity))
        return held('Conflicting duplicate NM variants')
    const {amountMinor, quantity} = variants[0]
    if (!amountMinor || !quantity) return {status: 'withdrawn', catalogKey: reference.catalog_key}
    return {status: 'active', row: {
        catalogKey: reference.catalog_key, source, productId: reference.product_id,
        variantId: reference.variant_id, language: 'en', currency: 'USD', amountMinor,
        conditionLabel: 'NM-Mint', finish: reference.finish, edition: reference.edition,
        sourceCountry: 'US', inspectionRequired: true, quantity,
        conditionNote: labels[reference.finish] + ' · 에디션 별도 표기 없음 · NM-Mint · 검수 후 확정. 미국 매장 정산은 거래 총액 $300 이하 현금, $300 초과 시 수표 조건. 미국 우편 수표 최소 $10, PayPal 수수료 3–5%. 해외 정산 미확인.',
        languageProof: {method: reference.language_evidence_method, imageSha256: reference.image_sha256,
            imageUrl: reference.full_image_url, visualLedgerSha256: reference.visual_ledger_sha256},
        identityProof: {setCode: reference.set_code, cardName: reference.card_name,
            printedNumber: reference.printed_number, printedTotal: reference.printed_total,
            sellerSet: reference.expected_detail_set, sellerFinish: reference.source_finish,
            editionField: reference.expected_edition, primarySourceCommit: reference.primary_source_commit,
            primarySourceSha256: reference.primary_source_file_sha256},
        url: reference.source_url, observedAt: new Date(time).toISOString(),
        expiresAt: new Date(time + maxAgeMs).toISOString()
    }}
}
async function cashReferences({key, country, grade}, dependencies = {}) {
    const db = dependencies.db || require('./db')
    if (db.dialect !== 'postgres' || process.env.POCKETBOOK_MARKET_PRICE_HISTORY !== '1' ||
        country !== 'US' || grade !== 'raw' || !references.some(r => r.catalog_key === key)) return []
    try {
        const [rows] = await (dependencies.pool || db.getPool()).execute(
            "SELECT * FROM " + table + " WHERE catalog_key=? AND source='capefear' AND language='en' AND currency='USD' AND source_country='US' AND amount_minor>0 AND buying_quantity>0 AND observed_at<=CURRENT_TIMESTAMP+INTERVAL '5 minutes' AND observed_at>=CURRENT_TIMESTAMP-INTERVAL '48 hours' AND expires_at>CURRENT_TIMESTAMP AND expires_at<=observed_at+INTERVAL '48 hours' ORDER BY source_variant_id", [key])
        const now = Date.now()
        return rows.filter(row => {
            const observed = Date.parse(row.observed_at), expires = Date.parse(row.expires_at)
            return row.source === source && row.language === 'en' && row.currency === 'USD' &&
                row.source_country === 'US' && row.condition_label === 'NM-Mint' && row.inspection_required === true &&
                Number.isSafeInteger(row.amount_minor) && row.amount_minor > 0 &&
                Number.isSafeInteger(row.buying_quantity) && row.buying_quantity > 0 &&
                Number.isFinite(observed) && observed <= now + 300000 && now - observed <= maxAgeMs &&
                Number.isFinite(expires) && expires > now && expires > observed && expires <= observed + maxAgeMs &&
                references.some(r => r.catalog_key === key && r.catalog_key === row.catalog_key &&
                    r.product_id === row.source_product_id && r.variant_id === row.source_variant_id &&
                    r.finish === row.finish && r.edition === row.edition && r.source_url === row.source_url &&
                    row.language_proof?.imageSha256 === r.image_sha256)
        })
            .map(row => ({seller: 'Cape Fear Games', currency: row.currency, amountMinor: row.amount_minor,
                observedAt: row.observed_at, url: row.source_url, conditionNote: row.condition_note,
                inspectionRequired: true, sourceCountry: 'US', condition: row.condition_label,
                finish: labels[row.finish], edition: row.edition, buyingQuantity: row.buying_quantity,
                payoutBasis: row.payout_basis, kind: 'conditional_buylist_reference'}))
    } catch (error) {
        console.error('Cape Fear cash reference lookup failed', error.code || 'UNKNOWN')
        return []
    }
}
async function performRefresh(now, dependencies) {
    const db = dependencies.db || require('./db')
    if (db.dialect !== 'postgres' || process.env.POCKETBOOK_MARKET_PRICE_HISTORY !== '1') return
    checkedTime(now)
    if (references.length !== 20 || new Set(references.map(r => r.catalog_key)).size !== 20)
        throw Error('Invalid verified Cape Fear reference set')
    const fetch = dependencies.fetchBounded || require('./upstream').fetchBounded
    const sleep = dependencies.sleep || (ms => new Promise(resolve => setTimeout(resolve, ms)))
    const headers = {'User-Agent': 'Pocketbook/1.0 (daily public buylist reference sync)'}
    const htmlOptions = {headers, timeoutMs: 20000, maxBytes: 3145728, contentType: /^text\/html\b/i}
    const policy = await fetch(policyUrl, htmlOptions)
    const payoutBasis = validatePolicy(policy.bytes.toString('utf8'))
    const active = [], held = [], withdrawn = []
    for (const reference of references) {
        await sleep(1000)
        const response = await fetch(reference.source_url, htmlOptions)
        const parsed = parsePage(response.bytes.toString('utf8'), reference, now)
        if (parsed.status === 'active') {
            await sleep(1000)
            const image = await fetch(reference.full_image_url, {headers, timeoutMs: 20000,
                maxBytes: 5242880, contentType: /^image\/(?:jpeg|png|webp)\b/i})
            if (crypto.createHash('sha256').update(image.bytes).digest('hex') !== reference.image_sha256) {
                held.push(reference.catalog_key)
                continue
            }
            parsed.row.payoutBasis = payoutBasis
            active.push(parsed.row)
        } else if (parsed.status === 'held') held.push(reference.catalog_key)
        else withdrawn.push(reference.catalog_key)
    }
    if (active.length + held.length + withdrawn.length !== references.length) throw Error('Incomplete Cape Fear snapshot')
    const connection = await (dependencies.pool || db.getPool()).getConnection()
    try {
        await connection.beginTransaction()
        await connection.execute('SELECT pg_advisory_xact_lock(706278020)')
        const [[latest]] = await connection.execute("SELECT MAX(observed_at) AS observed FROM " + table + " WHERE source='capefear'")
        if (latest?.observed && Date.parse(latest.observed) > now) {
            await connection.rollback()
            return {active: 0, held: 0, withdrawn: 0, skippedOlder: true}
        }
        await connection.execute("DELETE FROM " + table + " WHERE source='capefear'")
        const columns = ['catalog_key','source','source_product_id','source_variant_id','language','currency',
            'amount_minor','condition_label','finish','edition','source_country','condition_note','inspection_required',
            'payout_basis','language_proof','identity_proof','source_url','buying_quantity','observed_at','expires_at']
        for (const row of active) {
            const values = [row.catalogKey,source,row.productId,row.variantId,row.language,row.currency,row.amountMinor,
                row.conditionLabel,row.finish,row.edition,row.sourceCountry,row.conditionNote,true,
                JSON.stringify(row.payoutBasis),JSON.stringify(row.languageProof),JSON.stringify(row.identityProof),
                row.url,row.quantity,row.observedAt,row.expiresAt]
            await connection.execute('INSERT INTO ' + table + ' (' + columns.join(',') + ') VALUES (' +
                columns.map(() => '?').join(',') + ')', values)
        }
        await connection.commit()
        return {active: active.length, held: held.length, withdrawn: withdrawn.length, observedAt: new Date(now).toISOString()}
    } catch (error) {
        await connection.rollback()
        throw error
    } finally {
        connection.release()
    }
}
function refreshCashReferences(now = Date.now(), dependencies = {}) {
    if (inFlight) return inFlight
    inFlight = performRefresh(now, dependencies).finally(() => { inFlight = undefined })
    return inFlight
}
module.exports = {cashReferences, refreshCashReferences, parsePage, validatePolicy}
