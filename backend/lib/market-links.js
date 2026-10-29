const {priceRows}=require('./catalog-sync')
const productId=value=>/^[1-9]\d*$/.test(String(value))?String(value):null

function purchaseUrl(card,quote){
    if(!['cardmarket','tcgplayer'].includes(quote.provider))return null
    let id=productId(card?.pricing?.[quote.provider]?.idProduct)
    if(!id){
        // Variant mappings may point at different printings. Only use the IDs
        // whose own pricing matches this quote, and only when unambiguous.
        const ids=new Set()
        for(const variant of card?.variants_detailed||[]){
            const matches=priceRows({pricing:variant.pricing}).some(p=>p.provider===quote.provider&&p.variant===quote.variant&&p.type===quote.type&&p.currency===quote.currency&&p.amount===Number(quote.amount)&&p.date.getTime()===new Date(quote.observedAt).getTime())
            const mapped=productId(variant.thirdParty?.[quote.provider])
            if(matches&&mapped)ids.add(mapped)
        }
        if(ids.size===1)id=[...ids][0]
    }
    if(!id)return null
    return quote.provider==='cardmarket'?`https://www.cardmarket.com/en/Pokemon/Products?idProduct=${id}`:`https://www.tcgplayer.com/product/${id}`
}
function withPurchaseLinks(prices,payload){return prices.map(p=>({...p,purchaseUrl:purchaseUrl(payload,p)}))}
module.exports={purchaseUrl,withPurchaseLinks}
