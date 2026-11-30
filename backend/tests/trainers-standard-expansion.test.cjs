const {test}=require('node:test'),assert=require('node:assert/strict'),{createHash}=require('node:crypto'),fs=require('node:fs'),vm=require('node:vm')
const cash=require('../lib/cash-reference'),mapping=require('../lib/trainers-cash-reference-map.json'),approval=require('../lib/trainers-standard-approval-20261201.json')
const fields=['key','sourceId','name','setCode','number','total','rarity','finish']
const items=approval.records.map(r=>Object.fromEntries(fields.map(k=>[k,r[k]])))
const catalog={cards:approval.records.map(r=>r.sourceIdentity),totals:Object.fromEntries(items.map(r=>[r.setCode,r.total]))}
const prices=approval.records.map(r=>r.currentPrice),keys=new Set(items.map(r=>r.key))
test('photo-qualified standard cohort is active and pays exact fresh base cash once per key',()=>{
 const rows=cash.buildCashRows(catalog,prices).filter(r=>keys.has(r.key))
 assert.equal(rows.length,approval.records.length);assert.equal(new Set(rows.map(r=>r.key)).size,rows.length)
 for(const row of rows){const proof=approval.records.find(r=>r.key===row.key);assert.equal(row.amountMinor,proof.currentPrice.base_price);assert.equal(row.metadata.finish,'standard');assert.equal(row.metadata.rarity,proof.sourceRarityLiteral);assert.equal(row.condition,'inspection_pending')}
})
test('preexisting 1541 mapping records remain ordered and byte-canonical equivalent',()=>{
 const prefix=mapping.slice(0,approval.priorBaseMappingCount)
 assert.equal(approval.priorBaseMappingCount,1541)
 assert.equal(createHash('sha256').update(JSON.stringify(prefix)).digest('hex'),approval.priorBaseMappingCanonicalSha256)
 assert.deepEqual(mapping.slice(approval.priorBaseMappingCount),items)
 assert.equal(new Set(mapping.map(r=>r.sourceId)).size,mapping.length);assert.equal(new Set(mapping.map(r=>r.key)).size,mapping.length)
})
test('finite proofs preserve official blank rarity, printed fractions, image hashes and standard keys',()=>{
 for(const r of approval.records){assert.equal(r.finish,'standard');assert.match(r.key,/^pokemon-korea:ko:[A-Z0-9-]+$/);assert.equal(r.officialURL,'https://pokemoncard.co.kr/cards/detail/'+r.key.split(':').at(-1));assert.equal(Number(r.printedNumber),Number(r.number));assert.equal(Number(r.printedDenominatorLiteral),r.total);assert.equal(r.officialRarityLiteral,r.sourceId==='sv2a-25'?'C':'');assert.equal(r.sourceRarityLiteral,r.sourceId==='sv2a-25'?'C':'-');for(const k of ['officialHTMLSha256','officialImageSha256','sourceImageSha256'])assert.match(r[k],/^[a-f0-9]{64}$/);assert.equal(r.registry.stored_evidence_rows,'0')}
})
test('changed source set, number, name, rarity or grade cannot reuse a qualified standard mapping',()=>{
 for(const item of items){const row=prices.find(p=>p.id===item.sourceId)
  for(const patch of [{series:'WRONG'},{card_number:'9999'},{name:row.name+'x'},{rarity:'invented'},{min_grade_required:10}]){
   const changed={...row,...patch};assert.deepEqual(cash.buildCashRows({cards:[row],totals:catalog.totals},[changed],[item]),[]);assert.deepEqual(cash.buildCashRows({cards:[changed],totals:catalog.totals},[row],[item]),[])
  }
  assert.deepEqual(cash.buildCashRows({cards:[row],totals:{[item.setCode]:item.total+1}},[row],[item]),[])
 }
})
test('suspension, zero cash, exhausted capacity and an unconfirmed buy limit remain excluded',()=>{
 for(const item of items){const row=prices.find(p=>p.id===item.sourceId)
  for(const patch of [{suspended:true},{base_price:0},{remaining:0},{base_remaining:0},{buy_remaining:0},{buy_limit:1}]){
   const changed={...row,...patch};assert.deepEqual(cash.buildCashRows({cards:[row],totals:catalog.totals},[changed],[item]),[]);assert.deepEqual(cash.buildCashRows({cards:[changed],totals:catalog.totals},[row],[item]),[])
  }
 }
})
test('normal and mirror source IDs, keys or finish labels cannot be interchanged',()=>{
 for(const item of items){const row=prices.find(p=>p.id===item.sourceId),mirror={...row,id:row.id+'-m'}
  assert.deepEqual(cash.buildCashRows({cards:[row],totals:catalog.totals},[mirror],[item]),[])
  for(const patch of [{key:item.key+'m'},{finish:'monster_ball_mirror'},{sourceId:mirror.id}])assert.deepEqual(cash.buildCashRows({cards:[row],totals:catalog.totals},[row],[{...item,...patch}]),[])
  assert.deepEqual(cash.buildCashRows({cards:[mirror],totals:catalog.totals},[mirror],[{...item,sourceId:mirror.id}]),[])
 }
})
test('only the newly approved source image identity is pinned and fails closed on drift',()=>{
 for(const item of items){const row=prices.find(p=>p.id===item.sourceId)
  for(const patch of [{image_url:row.image_url+'?changed=1'},{image_text:'monster ball mirror'}]){
   const changed={...row,...patch};assert.deepEqual(cash.buildCashRows({cards:[row],totals:catalog.totals},[changed],[item]),[]);assert.deepEqual(cash.buildCashRows({cards:[changed],totals:catalog.totals},[row],[item]),[])
  }
 }
})
test('invalid finite evidence cannot disable the standard identity guard at module load',()=>{
 const source=fs.readFileSync(require.resolve('../lib/cash-reference'),'utf8')
 const load=(changed,base=mapping)=>vm.runInNewContext(source,{module:{exports:{}},Buffer,require:id=>id==='./trainers-standard-approval-20261201.json'?changed:id==='./trainers-cash-reference-map.json'?base:id.startsWith('./')?require('../lib/'+id.slice(2)):require(id)})
 for(const mutate of [a=>a.version='disabled',a=>a.records={length:18},a=>a.records[0]=null,a=>a.records.pop(),a=>a.records[0].key+='m',a=>a.records[0].finish='monster_ball_mirror',a=>a.records[0].name='wrong',a=>a.records[0].sourceImageSha256='',a=>a.records[0].officialImageSha256='',a=>a.records[0].officialHTMLSha256='',a=>a.records[0].sourceImageURL='https://example.com/card.png',a=>a.records[0].officialURL='https://example.com/card',a=>a.records[0].officialImageURL=a.records[0].officialImageURL.replace('.webp','_m.webp'),a=>a.records[0].sourceIdentity.image_text='mirror',a=>a.records[1]=structuredClone(a.records[0])]){
  const changed=structuredClone(approval);mutate(changed);assert.throws(()=>load(changed),/Trainers standard approval/)
 }
 assert.throws(()=>load(approval,[...mapping,items[0]]),/Trainers standard approval/)
})
