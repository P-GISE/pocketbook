export function catalogIdFor(card) {
    const remote=/^(?:tcgdex:(?:ko|ja|en)|pokemon-korea:ko):[\p{L}\p{N}][\p{L}\p{N}_.-]{0,127}$/u
    const id=String(card?.catalogId??'')
    if(/^\d+$/.test(id)||remote.test(id))return id
    for(const image of [card?.referenceImage,card?.sourceImage,card?.image]){
        if(typeof image!=='string'||!image.startsWith('/api/cards/catalog/'))continue
        const match=/^\/api\/cards\/catalog\/(?:(\d+)|remote\/([^/?#]+))\/image(?:[?#]|$)/.exec(image)
        if(match?.[1])return match[1]
        if(match?.[2]){
            try{
                const key=decodeURIComponent(match[2])
                if(remote.test(key))return key
            }catch{/* Malformed URL in an older saved card. */}
        }
    }
    return null
}
export function priceKey(price){return [price.provider,price.variant,price.type,price.currency].join('|')}
export function preferredPrice(prices,variant='unspecified') {
    return prices.find(p=>p.variant===variant&&['trend','marketPrice'].includes(p.type))||prices.find(p=>p.type==='marketPrice')||prices.find(p=>p.type==='trend')||prices[0]||null
}
