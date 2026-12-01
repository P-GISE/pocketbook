const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const modulePath=path.join(__dirname,'../lib/pokewallet-reference.js')
const api=fs.existsSync(modulePath)?require(modulePath):{}
test('exact minor money rejects rounding, coercion and unsafe values',()=>{
 assert.equal(typeof api.minorAmount,'function')
 for(const v of [0,-1,NaN,Infinity,null,true,'', '1e2',1.234,90071992547409.92])assert.equal(api.minorAmount(v),null)
 assert.equal(api.minorAmount('12.30'),1230)
 assert.equal(api.minorAmount(0.29),29)
})
test('source timestamps expire after 24h and reject future or ambiguous time',()=>{
 assert.equal(typeof api.sourceTime,'function')
 const now=Date.parse('2026-12-01T12:00:00Z')
 assert.equal(api.sourceTime('2026-12-01T11:00:00',now),'2026-12-01T11:00:00.000Z')
 for(const t of ['2026-11-30T11:59:59Z','2026-12-01T12:00:01Z','yesterday',null])assert.equal(api.sourceTime(t,now),null)
})
test('disabled, non-raw and Korean lookup cannot fetch network',async()=>{
 assert.equal(typeof api.apiReferenceQuotes,'function')
 const old=global.fetch;global.fetch=()=>{throw Error('network forbidden')}
 try{for(const params of [{key:'tcgdex:en:sv1-1',grade:'raw'},{key:'tcgdex:en:sv1-1',grade:'psa10'},{key:'pokemon-korea:ko:x',grade:'raw'}])assert.deepEqual(await api.apiReferenceQuotes(params),[])}finally{global.fetch=old}
})
test('native numeric ID, origin language, exact name, set and printed fraction must all agree',()=>{
 assert.equal(typeof api.matchIdentity,'function')
 const native=[{key:'tcgdex:en:base4-1',language:'en',name:'Alakazam',setName:'Base Set 2',number:'1',total:'130',provider:'TCGplayer',providerProductId:'42444',finish:'h'}]
 const set={set_id:'600',set_code:'B2',name:'Base Set 2',language:'eng'}
 const card={id:'pk_abc123',card_info:{name:'Alakazam',clean_name:'Alakazam',product_type:'card',set_name:'Base Set 2',set_id:'600',card_number:'001/130',variants:['Holofoil']},tcgplayer:{url:'https://www.tcgplayer.com/product/42444',prices:[{sub_type_name:'Holofoil',market_price:12.30,updated_at:'2026-12-01T11:00:00'}]}}
 const now=Date.parse('2026-12-01T12:00:00Z')
 const good=api.matchIdentity(card,set,native)
 assert.equal(good.length,1)
 assert.equal(api.normalizeQuotes(card,good,now)[0].amount_minor,1230)
 for(const patch of [{card_number:'1/131'},{name:'Alakazam (Staff)'},{product_type:'sealed'},{set_id:'601'},{variants:['Reverse Holofoil']}])assert.deepEqual(api.matchIdentity({...card,card_info:{...card.card_info,...patch}},set,native),[])
 for(const language of ['kor','jap',null])assert.deepEqual(api.matchIdentity(card,{...set,language},native),[])
 assert.deepEqual(api.matchIdentity(card,set,[...native,{...native[0],key:'tcgdex:en:base4-2'}]),[])
 assert.deepEqual(api.matchIdentity({...card,tcgplayer:{url:'https://evil.test/product/42444'}},set,native),[])
 assert.equal(api.matchIdentity({...card,card_info:{...card.card_info,card_number:'1'}},set,native).length,1)
 assert.deepEqual(api.normalizeQuotes({...card,tcgplayer:{...card.tcgplayer,prices:[{sub_type_name:'Reverse Holofoil',market_price:99,updated_at:'2026-12-01T11:00:00Z'}]}},good,now),[])
})
test('source failure leaves all legacy purchase offer fields unchanged',async()=>{
 const provider=require('../lib/pokewallet-reference'),old=provider.apiReferenceQuotes
 const {purchaseOffers}=require('../lib/purchase-offers')
 const params={key:'tcgdex:en:base1-63',grade:'raw',country:'US'}
 try{
  provider.apiReferenceQuotes=async()=>[]
  const before=await purchaseOffers(params)
  provider.apiReferenceQuotes=async()=>{throw Error('fixture source unavailable')}
  const after=await purchaseOffers(params)
  assert.deepEqual(after,before)
  assert.deepEqual(after.apiReferenceQuotes,[])
 }finally{provider.apiReferenceQuotes=old}
})
test('Cardmarket held IDs, wrong currency and stale cache are never public quotes',()=>{
 const held=require('../lib/cardmarket-price-holds.json')[0]
 const now=Date.parse('2026-12-01T12:00:00Z')
 const row={provider:'Cardmarket',provider_product_id:String(held.productId),source_product_id:'hash-card',finish:'h',amount_minor:100,language:'en',currency:'EUR',field:'trend',source_updated_at:'2026-12-01T11:00:00Z'}
 assert.equal(api.publicQuote(row,held.key,now),null)
 const valid={...row,provider:'TCGplayer',provider_product_id:'42444',currency:'USD',field:'market'}
 assert.equal(api.publicQuote(valid,'tcgdex:en:base4-1',now).url,'https://www.tcgplayer.com/product/42444')
 for(const patch of [{currency:'JPY'},{amount_minor:0},{amount_minor:1.5},{finish:'stamp'},{source_updated_at:'2026-11-29T00:00:00Z'}])assert.equal(api.publicQuote({...valid,...patch},'tcgdex:en:base4-1',now),null)
})
test('verified native set codes allow only bounded series prefixes and source code labels',()=>{
 assert.equal(typeof api.sameNativeSet,'function')
 const row={setName:'Brilliant Stars',setCode:'swsh9',language:'en'}
 assert.equal(api.sameNativeSet(row,{name:'SWSH09: Brilliant Stars',set_code:'SWSH09'}),true)
 assert.equal(api.sameNativeSet(row,{name:'SWSH09: Brilliant Stars (Staff)',set_code:'SWSH09'}),false)
 assert.equal(api.sameNativeSet(row,{name:'SWSH09: Brilliant Stars',set_code:'SWSH08'}),false)
 assert.equal(api.sameNativeSet({setName:'Team Up',setCode:'sm9'},{name:'SM - Team Up',set_code:'SM9'}),true)
 assert.equal(api.sameNativeSet({setName:'Team Up',setCode:'sm9'},{name:'Other - Team Up',set_code:'SM9'}),false)
 const native=[{...row,key:'tcgdex:en:swsh9-174',name:'Charizard VSTAR',number:'174',total:'172',provider:'TCGplayer',providerProductId:'262280',finish:'h'}]
 const set={name:'SWSH09: Brilliant Stars',set_code:'SWSH09',set_id:'2948',language:'eng'}
 const card={id:'pk_set_code_fixture',card_info:{name:'Charizard VSTAR',product_type:'card',set_name:'SWSH09',set_code:'SWSH09',card_number:'174/172',variants:['Holofoil']},tcgplayer:{url:'https://www.tcgplayer.com/product/262280'}}
 assert.equal(api.matchIdentity(card,set,native).length,1)
 assert.deepEqual(api.matchIdentity({...card,card_info:{...card.card_info,set_name:'SWSH08'}},set,native),[])
})
test('actual API UTC microsecond timestamps are accepted without host timezone conversion',()=>{
 assert.equal(api.sourceTime('2026-12-01T05:01:38.819205',Date.parse('2026-12-01T12:00:00Z')),'2026-12-01T05:01:38.819Z')
})
test('enabled cached reference display needs no API credential and performs no HTTP',async()=>{
 const db=require('../lib/db'),oldDialect=db.dialect,oldPool=db.getPool,oldFlag=process.env.POCKETBOOK_POKEWALLET_REFERENCE,oldKey=process.env.POCKETBOOK_POKEWALLET_API_KEY,oldModule=require.cache[modulePath],oldFetch=global.fetch
 try{
  db.dialect='postgres';db.getPool=()=>({execute:async()=>[[{provider:'TCGplayer',provider_product_id:'42444',source_product_id:'cached-id',finish:'h',amount_minor:5093,language:'en',currency:'USD',field:'market',source_updated_at:new Date(Date.now()-1000)}]]})
  process.env.POCKETBOOK_POKEWALLET_REFERENCE='1';delete process.env.POCKETBOOK_POKEWALLET_API_KEY
  global.fetch=()=>{throw Error('getter HTTP forbidden')};delete require.cache[modulePath]
  const provider=require(modulePath)
  const result=await provider.apiReferenceQuotes({key:'tcgdex:en:base4-1',grade:'raw'})
  assert.equal(result.length,1);assert.equal(result[0].amountMinor,5093)
 }finally{
  db.dialect=oldDialect;db.getPool=oldPool;require.cache[modulePath]=oldModule;global.fetch=oldFetch
  if(oldFlag===undefined)delete process.env.POCKETBOOK_POKEWALLET_REFERENCE;else process.env.POCKETBOOK_POKEWALLET_REFERENCE=oldFlag
  if(oldKey===undefined)delete process.env.POCKETBOOK_POKEWALLET_API_KEY;else process.env.POCKETBOOK_POKEWALLET_API_KEY=oldKey
 }
})
test('explicit observed identity changes revoke a known source while empty prices or missing identity do not',()=>{
 assert.equal(typeof api.identityConflict,'function')
 const native={key:'tcgdex:en:base4-1',language:'en',name:'Alakazam',setName:'Base Set 2',setCode:'base4',number:'1',total:'130',provider:'TCGplayer',providerProductId:'42444',finish:'h'}
 const link={source_product_id:'known-source',provider:'TCGplayer',provider_product_id:'42444',finish:'h',identity_proof:{native,originSet:'605',originLanguage:'eng'}}
 const set={set_id:'605',set_code:'BS2',name:'Base Set 2',language:'eng'}
 const card={id:'known-source',card_info:{name:'Alakazam',product_type:'card',set_name:'Base Set 2',set_id:'605',card_number:'1/130',variants:['Holofoil']},tcgplayer:{url:'https://www.tcgplayer.com/product/42444',prices:[]}}
 assert.equal(api.identityConflict(card,set,link),false)
 assert.equal(api.identityConflict({id:card.id,card_info:{}},set,link),false)
 for(const patch of [{name:'Alakazam (Staff)'},{product_type:'sealed'},{card_number:'1/131'},{set_id:'999'},{variants:['Reverse Holofoil']}])assert.equal(api.identityConflict({...card,card_info:{...card.card_info,...patch}},set,link),true)
 assert.equal(api.identityConflict({...card,tcgplayer:{url:'https://www.tcgplayer.com/product/42445',prices:[]}},set,link),true)
 assert.equal(api.identityConflict(card,{...set,language:'jap'},link),true)
 assert.equal(api.identityConflict(card,{...set,set_id:'999',name:'Other'},link),false)
})
test('identity revocation recognizes source language aliases and preserves unknown language labels',()=>{
 const native={name:'Alakazam',number:'1',total:'130',language:'en'}
 const link={source_product_id:'known',provider:'TCGplayer',provider_product_id:'42444',finish:'h',identity_proof:{native,originSet:'605',originLanguage:'eng'}}
 for(const language of ['en','eng','unrecognized'])assert.equal(api.identityConflict({id:'known',card_info:{language}},{set_id:'999'},link),false)
 for(const language of ['ja','jap','ko'])assert.equal(api.identityConflict({id:'known',card_info:{language}},{set_id:'999'},link),true)
})
test('recognized contradictory card language cannot match and reinsert a revoked quote',()=>{
 const native=[{key:'tcgdex:en:base4-1',language:'en',name:'Alakazam',setName:'Base Set 2',number:'1',total:'130',provider:'TCGplayer',providerProductId:'42444',finish:'h'}]
 const set={set_id:'605',set_code:'BS2',name:'Base Set 2',language:'eng'}
 const card={id:'pk_language',card_info:{name:'Alakazam',product_type:'card',set_name:'Base Set 2',set_id:'605',card_number:'1/130',variants:['Holofoil']},tcgplayer:{url:'https://www.tcgplayer.com/product/42444',prices:[]}}
 for(const language of ['ja','jap','ko','kor'])assert.deepEqual(api.matchIdentity({...card,card_info:{...card.card_info,language}},set,native),[])
 for(const language of ['en','eng','unrecognized'])assert.equal(api.matchIdentity({...card,card_info:{...card.card_info,language}},set,native).length,1)
})
