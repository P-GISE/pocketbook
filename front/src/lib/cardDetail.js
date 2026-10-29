export function catalogIdFor(card) {
    if(/^\d+$/.test(String(card?.catalogId||'')))return String(card.catalogId)
    // Older saved records may only contain the DB image URL.
    const match=/^\/api\/cards\/catalog\/(\d+)\/image(?:\?|$)/.exec(card?.referenceImage||card?.sourceImage||card?.image||'')
    return match?.[1]||null
}
export function priceKey(price){return [price.provider,price.variant,price.type,price.currency].join('|')}
export function preferredPrice(prices,variant='unspecified') {
    return prices.find(p=>p.variant===variant&&['trend','marketPrice'].includes(p.type))||prices.find(p=>p.type==='marketPrice')||prices.find(p=>p.type==='trend')||prices[0]||null
}
