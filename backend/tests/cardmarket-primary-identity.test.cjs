const test=require('node:test'),assert=require('node:assert/strict')
const {isExpectedCardmarketProduct,filterCardmarketQuotes,sanitizeCardmarketCard,isHeldProduct}=require('../lib/cardmarket-price-holds')
const identities=require('../lib/cardmarket-primary-identity.json')
const rare='tcgdex:en:me06-136',regular='tcgdex:en:me06-033'
const cm=(id,extra={})=>({provider:'cardmarket',productId:id,amount:0.14,purchaseUrl:'https://www.cardmarket.com/en/Pokemon/Products?idProduct='+id,...extra})

test('actual Raikou SIR rejects regular printing ID while its correct native ID and regular printing remain valid',()=>{
 assert.equal(isExpectedCardmarketProduct(rare,918849),false)
 assert.equal(isExpectedCardmarketProduct(rare,918980),true)
 assert.equal(isExpectedCardmarketProduct(regular,918849),true)
 assert.deepEqual(filterCardmarketQuotes(rare,[cm(918849),cm(918980)]),[cm(918980)])
 assert.deepEqual(filterCardmarketQuotes(regular,[cm(918849)]),[cm(918849)])
})

test('all primary keys are guarded even without proven product IDs; catalogue numeric ID cannot authorize a price',()=>{
 const empty=identities.entries.find(([,ids])=>ids.length===0)[0]
 assert.equal(isExpectedCardmarketProduct(empty,918849),false)
 assert.deepEqual(filterCardmarketQuotes(empty,[cm(918849)]),[])
 assert.deepEqual(sanitizeCardmarketCard(rare,{id:918980,prices:[{provider:'cardmarket',amount:1}]}).prices,[])
 assert.deepEqual(filterCardmarketQuotes(rare,[{provider:'cardmarket',amount:1,purchaseUrl:'https://evil.example/?idProduct=918980'}]),[])
})

test('wrong legacy raw pricing is removed without changing TCGplayer or contaminating cached nested fields',()=>{
 const input={id:rare,prices:[cm(918849),{provider:'tcgplayer',amount:99.36}],pricing:{cardmarket:{idProduct:918849,trend:0.14},tcgplayer:{holofoil:{marketPrice:99.36}}},thirdParty:{cardmarket:918849,tcgplayer:726574},variants_detailed:[{type:'normal',thirdParty:{cardmarket:918849},pricing:{cardmarket:{idProduct:918849,trend:0.14}}}]}
 const saved=structuredClone(input),out=sanitizeCardmarketCard(rare,input)
 assert.deepEqual(out.prices,[{provider:'tcgplayer',amount:99.36}])
 assert.equal(out.pricing.cardmarket,undefined);assert.equal(out.thirdParty.cardmarket,undefined)
 assert.equal(out.variants_detailed[0].pricing.cardmarket,undefined);assert.equal(out.variants_detailed[0].thirdParty.cardmarket,undefined)
 assert.equal(out.thirdParty.tcgplayer,726574)
 out.prices[0].amount=1;out.pricing.tcgplayer.holofoil.marketPrice=1
 assert.deepEqual(input,saved)
})

test('trusted raw provider ID can authorize bare quotes, conflicting links are repaired only to proved ID',()=>{
 assert.equal(filterCardmarketQuotes(rare,[{provider:'cardmarket',amount:1}],918980).length,1)
 assert.equal(filterCardmarketQuotes(rare,[{provider:'cardmarket',amount:1}],918849).length,0)
 const fixed=filterCardmarketQuotes(rare,[cm(918980,{purchaseUrl:'https://www.cardmarket.com/en/Pokemon/Products?idProduct=918849'})])
 assert.equal(fixed[0].purchaseUrl,'https://www.cardmarket.com/en/Pokemon/Products?idProduct=918980')
})

test('finite holds still win, unrelated Japanese keys and noncanonical numeric keys retain existing behavior',()=>{
 assert.equal(isHeldProduct('tcgdex:en:pl2-1',278570),true)
 assert.equal(isExpectedCardmarketProduct('tcgdex:en:pl2-1',278570),false)
 for(const key of ['tcgdex:ja:unmapped-card','123','tcgdex:en:not-a-catalogue-key']){
  assert.equal(isExpectedCardmarketProduct(key,918849),true)
  const input={prices:[cm(918849)]};assert.equal(sanitizeCardmarketCard(key,input),input)
 }
})
