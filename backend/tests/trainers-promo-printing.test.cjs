const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const cash=require('../lib/cash-reference'),approval=require('../lib/trainers-promo-approval-20261201.json')
const proof=approval.records[0],fields=['key','sourceId','name','setCode','number','total','rarity','finish']
const item=Object.fromEntries(fields.map(k=>[k,proof[k]])),row=proof.currentPrice
const build=(original=row,price=row,mapped=item,total=0)=>cash.buildCashRows({cards:[original],totals:{P:total}},[price],[mapped])

test('exact photo-verified 030/M-P promo produces one base cash reference without changing its printed denominator',()=>{
 const actual=build();assert.equal(actual.length,1)
 assert.equal(build({...row,printed_in:null}).length,1)
 assert.equal(actual[0].key,'pokemon-korea:ko:MP000000030');assert.equal(actual[0].amountMinor,row.base_price)
 assert.equal(actual[0].metadata.canonicalSetCode,'M-P');assert.equal(actual[0].metadata.printedNumber,'030');assert.equal(actual[0].metadata.printedDenominatorLiteral,'M-P')
 assert.equal(actual[0].condition,'inspection_pending');assert.equal(actual[0].metadata.priceBasis,'base_cash_before_inspection')
})

test('finite promo exception cannot admit a different promo, language, finish or numeric fraction',()=>{
 for(const patch of [{key:item.key+'m'},{key:'pokemon-korea:ja:MP000000030'},{key:'pokemon-korea:ko:MP000000031'},{sourceId:'p-31'},{setCode:'M-P'},{number:'31'},{total:30},{finish:'mirror'},{rarity:'RR'}])assert.deepEqual(build(row,row,{...item,...patch}),[])
 for(const patch of [{id:'p-31'},{series:'M-P'},{card_number:'31'},{name:'다른 카드'},{rarity:'RR'},{printed_in:'different printing'},{image_url:row.image_url+'?changed=1'},{image_text:'mirror'},{min_grade_required:10}]){
  assert.deepEqual(build({...row,...patch}),[]);assert.deepEqual(build(row,{...row,...patch}),[])
 }
 assert.deepEqual(build(row,row,item,30),[])
})

test('promo zero cash, paused buying and unavailable capacity remain excluded',()=>{
 for(const patch of [{base_price:0},{suspended:true},{buy_limit:1},{remaining:0},{base_remaining:0},{buy_remaining:0}]){
  assert.deepEqual(build({...row,...patch}),[]);assert.deepEqual(build(row,{...row,...patch}),[])
 }
})

test('stored promo needs its exact printed identity and remains cash-only raw Korea',async()=>{
 const built=build()[0],stored={source_card_id:'p-30',currency:'KRW',amount_minor:built.amountMinor,source_url:built.url,observed_at:new Date().toISOString(),metadata:built.metadata}
 const get=(r,params={})=>cash.cashReferences({key:item.key,country:'KR',grade:'raw',...params},{enabled:true,pool:{execute:async()=>[[r]]}})
 assert.equal((await get(stored)).length,1)
 for(const patch of [{canonicalSetCode:'P'},{printedNumber:'031'},{printedDenominatorLiteral:'000'},{sourceImageSha256:''}])assert.deepEqual(await get({...stored,metadata:{...stored.metadata,...patch}}),[])
 for(const params of [{country:'JP'},{grade:'psa-10'}])assert.deepEqual(await get(stored,params),[])
})

test('unreviewed or corrupted promo approval cannot load as a global promo-number bypass',()=>{
 const source=fs.readFileSync(require.resolve('../lib/cash-reference'),'utf8')
 const load=a=>vm.runInNewContext(source,{module:{exports:{}},Buffer,require:id=>id==='./trainers-promo-approval-20261201.json'?a:id.startsWith('./')?require('../lib/'+id.slice(2)):require(id)})
 for(const change of [a=>a.version='disabled',a=>a.records.push(a.records[0]),a=>a.records[0].key+='m',a=>a.records[0].sourceId='p-31',a=>a.records[0].total=30,a=>a.records[0].printedDenominatorLiteral='000',a=>a.records[0].canonicalSetCode='P',a=>a.records[0].officialSetLogoCode='M-P',a=>a.records[0].sourceIdentity.printed_in='different printing',a=>a.records[0].officialImageSha256='',a=>a.records[0].sourceImageURL='https://example.com/card.png']){
  const a=structuredClone(approval);change(a);assert.throws(()=>load(a),/Trainers promo approval/)
 }
})
