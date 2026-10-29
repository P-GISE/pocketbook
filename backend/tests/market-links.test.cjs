const {test}=require('node:test')
const assert=require('node:assert/strict')
const {purchaseUrl,withPurchaseLinks}=require('../lib/market-links')
const quote={provider:'cardmarket',variant:'holo',type:'trend',currency:'EUR',amount:123.63,observedAt:'2026-10-20T10:29:52Z'}

test('purchase links use provider product IDs rather than the user card name or arbitrary URLs',()=>{
    assert.equal(purchaseUrl({pricing:{cardmarket:{idProduct:273699}}},quote),'https://www.cardmarket.com/en/Pokemon/Products?idProduct=273699')
    assert.equal(purchaseUrl({pricing:{tcgplayer:{idProduct:42382}}},{...quote,provider:'tcgplayer'}),'https://www.tcgplayer.com/product/42382')
    for(const id of [null,0,-1,'https://bad.example','1&other=2'])assert.equal(purchaseUrl({pricing:{cardmarket:{idProduct:id}}},quote),null)
    assert.equal(purchaseUrl({},quote),null)
    assert.equal(withPurchaseLinks([quote],{} )[0].purchaseUrl,null)
})

test('variant fallback requires quote evidence and rejects ambiguous printings',()=>{
    const variant={thirdParty:{tcgplayer:42382},pricing:{tcgplayer:{updated:quote.observedAt,unit:'USD',holo:{marketPrice:12}}}}
    const tcgQuote={...quote,provider:'tcgplayer',currency:'USD',type:'marketPrice',amount:12}
    assert.equal(purchaseUrl({variants_detailed:[variant]},tcgQuote),'https://www.tcgplayer.com/product/42382')
    assert.equal(purchaseUrl({variants_detailed:[variant,{...variant,thirdParty:{tcgplayer:106999}}]},tcgQuote),null)
    assert.equal(purchaseUrl({variants_detailed:[variant]},{...tcgQuote,amount:20}),null)
})
