const test=require('node:test'),assert=require('node:assert/strict');
const provider=require('../lib/hare2-cash-reference'),mapping=require('../lib/hare2-cash-reference-map.json');
const cases=[
 {key:'tcgdex:ja:M5-103',id:'23252',name:'エネルギーつけかえ(SR){グッズ}〈103/081〉[M5]',number:'103',total:'081',finish:'h',price:150},
 {key:'tcgdex:ja:MC-644',id:'22658',name:'クラッシュハンマー(-){グッズ}〈644/742〉[MC]',number:'644',total:'742',finish:'n',price:100},
];
const now=Date.parse('2026-11-30T05:36:51Z');
for(const c of cases){
 const item=mapping.find(m=>m.catalog_key===c.key),row={id:c.id,name:c.name,amountMinor:c.price,active:true,currency:'JPY'};
 test(c.key+' cached public identity and explicit finish match the appended mapping',()=>{
  assert(item);assert(mapping.indexOf(item)>=2240);assert.equal(item.source_product_id,c.id);assert.equal(item.source_name,c.name);assert.equal(item.finish,c.finish);
  assert.equal(item.identity_proof.printedNumber,c.number);assert.equal(item.identity_proof.printedTotal,c.total);
  const result=provider.buildCashRows([row],[item],now);assert.equal(result.length,1);assert.equal(result[0].amount_minor,c.price);
  assert.equal(result[0].payout_basis.grossReferenceBeforeInspection,true);assert.equal(result[0].payout_basis.notGrade10,true);
 });
 test(c.key+' wrong language, denominator, mirror, finish and inactive price guards',()=>{
  for(const patch of [{language:'en'},{finish:c.finish==='h'?'n':'h'},{identity_proof:{...item.identity_proof,printedTotal:'999'}},{identity_proof:{...item.identity_proof,printedNumber:'999'}}])assert.throws(()=>provider.buildCashRows([row],[{...item,...patch}],now));
  for(const name of [c.name+' ミラー',c.name.replace('〈'+c.number+'/', '〈999/'),c.name.replace('/'+c.total+'〉','/999〉')])assert.throws(()=>provider.buildCashRows([{...row,name}],[item],now));
  for(const patch of [{active:false},{amountMinor:0}])assert.equal(provider.buildCashRows([{...row,...patch}],[item],now).length,0);
 });
 test(c.key+' read is JA/JP/raw only and remains inspection-pending cash guidance',async()=>{
  let calls=0;const dbrow={...item,observed_at:new Date(now),expires_at:new Date(now+3600000)},pool={execute:async()=>{calls++;return [[dbrow]]}};
  for(const params of [{key:c.key,country:'JP',grade:'PSA 10'},{key:c.key,country:'KR',grade:'raw'},{key:c.key.replace(':ja:',':en:'),country:'JP',grade:'raw'}])assert.deepEqual(await provider.cashReferences(params,{pool,enabled:true,now}),[]);
  assert.equal(calls,0);const result=await provider.cashReferences({key:c.key,country:'JP',grade:'raw'},{pool,enabled:true,now});
  assert.equal(result.length,1);assert.equal(result[0].kind,'cash_reference');assert.equal(result[0].inspectionRequired,true);assert.equal(result[0].finish,c.finish);
 });
}
