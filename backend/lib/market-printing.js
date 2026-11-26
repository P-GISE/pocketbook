const { dialect, getPool } = require('./db')

async function marketPrinting(key, signal) {
    if (dialect !== 'postgres') return null
    const { query } = require('./request-abort')
    const [[printing]] = await query(getPool(), `SELECT catalog_key AS id, language, name,
        set_code AS "setCode", listing_number AS "listingNumber",
        printed_number AS "printedNumber", printed_total AS "printedTotal"
        FROM market_printings WHERE catalog_key=?`, [key], signal)
    if (!printing) return null
    const [auctions] = await query(getPool(), `SELECT printing, grade, venue, sold_on::text AS date,
        currency, amount_minor AS "amountMinor", source_url AS url
        FROM market_verified_auctions WHERE catalog_key=? ORDER BY sold_on DESC, source_url`, [key], signal)
    return { ...printing, auctions }
}

module.exports = { marketPrinting }
