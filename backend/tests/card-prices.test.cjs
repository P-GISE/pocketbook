const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')

function fixture({exists=true,linked=false,cached=false,dbError=null}={}){
 const statements=[],downloads=[],module={exports:{}}
 const quote={provider:'cardmarket',variant:'unspecified',type:'trend',currency:'EUR',amount:'1.25',observedAt:new Date()}
 const pool={execute:async(sql,args)=>{
  statements.push({sql,args})
  if(sql.includes('FROM card_source_links'))return [linked?[{external_card_id:'base1-1',language_code:'en',source_id:1,raw_payload:{},variants:{}}]:[]]
  if(sql.includes('FROM catalog_cards'))return [exists?[{id:26,variants:{}}]:[]]
  if(sql.includes('FROM card_price_status'))return [cached?[{checked_at:new Date(),last_success_at:new Date(),status:'success'}]:[]]
  if(sql.includes('FROM price_quotes'))return [[quote]]
  if(sql.startsWith('INSERT INTO card_price_status'))return [{}]
  throw Error('Unexpected SQL: '+sql)
 }}
 const dependencies={
  './catalog-sql':require('../lib/catalog-sql'),
  './db':{getPool:()=>{if(dbError)throw dbError;return pool}},
  './catalog-sync':{download:async url=>{downloads.push(url);throw Error('upstream unavailable')},priceRows:()=>[]},
  './market-links':{withPurchaseLinks:prices=>prices.map(p=>({...p,purchaseUrl:null}))}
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
