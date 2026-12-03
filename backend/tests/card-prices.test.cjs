const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')

function fixture({exists=true,linked=false,cached=false,dbError=null,externalId='base1-1',payload={pricing:{cardmarket:{idProduct:273696}}},quotes=null,storedQuotes=null,downloaded=null}={}){
 const statements=[],downloads=[],module={exports:{}}
 const quote={provider:'tcgplayer',variant:'holofoil',type:'marketPrice',currency:'USD',amount:'1.25',observedAt:new Date()}
 const pool={getConnection:async()=>({beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release:()=>{},execute:async(sql,args)=>{statements.push({sql,args});return [{}]}}),execute:async(sql,args)=>{
  statements.push({sql,args})
  if(sql.includes('FROM card_source_links'))return [linked?[{external_card_id:externalId,language_code:'en',source_id:1,raw_payload:payload,variants:{}}]:[]]
  if(sql.includes('FROM catalog_cards'))return [exists?[{id:26,variants:{}}]:[]]
  if(sql.includes('FROM card_price_status'))return [cached?[{checked_at:new Date(),last_success_at:new Date(),status:'success'}]:[]]
  if(sql.includes('FROM price_quotes'))return [storedQuotes||quotes||[quote]]
  if(sql.startsWith('INSERT INTO card_price_status'))return [{}]
  throw Error('Unexpected SQL: '+sql)
 }}
 const dependencies={
  './catalog-sql':require('../lib/catalog-sql'),
  './db':{getPool:()=>{if(dbError)throw dbError;return pool}},
  './catalog-sync':{download:async url=>{downloads.push(url);if(downloaded)return downloaded;throw Error('upstream unavailable')},priceRows:()=>quotes||[]},
  './cardmarket-price-holds':require('../lib/cardmarket-price-holds'),
  './market-links':require('../lib/market-links')
 }
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../lib/card-prices.js'),'utf8'),{require:name=>dependencies[name],module,exports:module.exports,Map,Date})
 return {...module.exports,statements,downloads}
}

test('existing official-source cards return unsupported pricing without downloads or writes',async()=>{
 for(const force of [false,true]){
  const f=fixture(),result=await f.getCardPrices(26,{force})
  assert.equal(result.status,'unsupported_source');assert.equal(result.prices.length,0)
  assert.equal(result.checkedAt,null);assert.equal(result.lastSuccessAt,null);assert.equal(result.stale,false)
  assert.equal(f.downloads.length,0);assert.equal(f.statements.length,2)
  assert(f.statements.every(x=>x.sql.startsWith('SELECT ')))
 }
})

test('numeric card uses canonical source-link identity to suppress wrong Raikou CM while keeping TCGplayer',async()=>{
 const quotes=[{provider:'cardmarket',amount:'0.14'},{provider:'tcgplayer',amount:'99.36'}]
 const f=fixture({linked:true,cached:true,externalId:'me06-136',payload:{pricing:{cardmarket:{idProduct:918849}}},quotes})
 const result=await f.getCardPrices(918849)
 assert.equal(result.prices.length,1);assert.equal(result.prices[0].provider,'tcgplayer');assert.equal(result.prices[0].amount,99.36)
 assert.equal(f.downloads.length,0);assert(f.statements.every(x=>x.sql.startsWith('SELECT ')))
})

test('current matching payload and numeric card ID cannot authorize historical CM rows lacking provenance',async()=>{
 const quotes=[{provider:'cardmarket',variant:'unspecified',type:'avg7',currency:'EUR',amount:'0.14',observedAt:new Date()}]
 const valid=fixture({linked:true,cached:true,externalId:'me06-136',payload:{pricing:{cardmarket:{idProduct:918980}}},quotes})
 assert.equal((await valid.getCardPrices(1)).prices.length,0)
 const unproved=fixture({linked:true,cached:true,externalId:'me06-136',payload:{id:918980},quotes})
 assert.equal((await unproved.getCardPrices(918980)).prices.length,0)
})

test('successful fresh pricing returns only same-flight proven CM and never relabels an older avg7 row',async()=>{
 const payload={id:'me06-136',pricing:{cardmarket:{idProduct:918980}}}
 const quotes=[{provider:'cardmarket',variant:'unspecified',type:'trend',currency:'EUR',amount:81.25,date:new Date()}]
 const storedQuotes=[{provider:'cardmarket',variant:'unspecified',type:'avg7',currency:'EUR',amount:'0.14',observedAt:new Date()}]
 const f=fixture({linked:true,externalId:'me06-136',payload,quotes,storedQuotes,downloaded:payload})
 const result=await f.getCardPrices(7,{force:true})
 assert.equal(result.stale,false);assert.equal(result.prices.length,1)
 assert.equal(result.prices[0].type,'trend');assert.equal(result.prices[0].amount,81.25)
 assert.match(result.prices[0].purchaseUrl,/idProduct=918980$/)
 assert.equal(f.statements.filter(x=>x.sql.includes('FROM price_quotes')).length,0)
})

test('fresh download does not persist a mismatched CM quote and retains the TCGplayer quote',async()=>{
 const payload={id:'me06-136',pricing:{cardmarket:{idProduct:918849}}}
 const quotes=[{provider:'cardmarket',variant:'unspecified',type:'trend',currency:'EUR',amount:0.14,date:new Date()},{provider:'tcgplayer',variant:'holofoil',type:'marketPrice',currency:'USD',amount:99.36,date:new Date()}]
 const f=fixture({linked:true,externalId:'me06-136',payload,quotes,downloaded:payload})
 const result=await f.getCardPrices(7,{force:true})
 const inserted=f.statements.filter(x=>x.sql.startsWith('INSERT INTO price_quotes'))
 assert.equal(inserted.length,1);assert.equal(inserted[0].args[2],'tcgplayer')
 assert.equal(result.prices.length,1);assert.equal(result.prices[0].provider,'tcgplayer');assert.equal(result.stale,false)
})

test('only absent catalog cards return 404 when a TCGdex link is missing',async()=>{
 const f=fixture({exists:false})
 await assert.rejects(f.getCardPrices(999),error=>error.status===404)
 assert.equal(f.downloads.length,0);assert(f.statements.every(x=>x.sql.startsWith('SELECT ')))
})

test('pricing keeps a DB configuration failure visible',async()=>{
 const error=Object.assign(Error('DB not configured'),{code:'DB_NOT_CONFIGURED'}),f=fixture({dbError:error})
 await assert.rejects(f.getCardPrices(26),error)
 assert.equal(f.statements.length,0);assert.equal(f.downloads.length,0)
})

test('linked card pricing still serves fresh cached quotes without a download or write',async()=>{
 const f=fixture({linked:true,cached:true}),result=await f.getCardPrices(1)
 assert.equal(result.cached,true);assert.equal(result.stale,false);assert.equal(result.prices[0].amount,1.25)
 assert.equal(f.downloads.length,0);assert(f.statements.every(x=>x.sql.startsWith('SELECT ')))
})

test('linked card pricing retains saved quotes and failed status when the upstream fails',async()=>{
 const f=fixture({linked:true}),result=await f.getCardPrices(1,{force:true})
 assert.equal(result.stale,true);assert.equal(result.cached,false);assert.equal(result.prices[0].amount,1.25)
 assert.equal(f.downloads.length,1);assert.equal(f.statements.filter(x=>x.sql.startsWith('INSERT INTO card_price_status')).length,1)
})
