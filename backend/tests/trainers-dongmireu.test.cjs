const {test}=require('node:test'),assert=require('node:assert/strict')
const cash=require('../lib/cash-reference'),mapping=require('../lib/trainers-cash-reference-map.json')
const standardApproval=require('../lib/trainers-standard-approval-20261201.json')
const key='pokemon-korea:ko:BS2024004074'
const row={id:'sv5k-74',game:'pokemon',series:'sv5K',name:'동미러',card_number:'74',rarity:'AR',base_price:500,boosted_price:999,min_grade_required:null,suspended:false,buy_limit:null}
test('verified Pokemon name Dongmireu is standard finish rather than suffix classification',()=>{
 const entry=mapping.find(x=>x.key===key)
 assert.ok(entry);assert.equal(entry.name,'동미러');assert.equal(entry.finish,'standard');assert.equal(mapping.length,1541+standardApproval.records.length)
 const result=cash.buildCashRows({cards:[row],totals:{sv5K:71}},[row])
 assert.equal(result.length,1);assert.equal(result[0].amountMinor,500);assert.equal(result[0].metadata.finish,'standard')
})
test('decorated mirror ID still rejected and cannot replace standard name',()=>{
 const entry={key,sourceId:'sv5k-74',name:'동미러',setCode:'sv5K',number:'74',total:71,rarity:'AR',finish:'standard'}
 const mirror={...row,id:'sv5k-74-m'}
 assert.equal(cash.buildCashRows({cards:[mirror],totals:{sv5K:71}},[mirror],[{...entry,sourceId:mirror.id}]).length,0)
 assert.equal(cash.buildCashRows({cards:[row],totals:{sv5K:71}},[row],[{...entry,finish:'mirror'}]).length,0)
})
