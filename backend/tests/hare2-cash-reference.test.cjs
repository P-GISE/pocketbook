const test=require('node:test'),a=require('node:assert/strict')
const mapping=require('../lib/hare2-cash-reference-map.json'),sample=mapping[0]
let m={};try{m=require('../lib/hare2-cash-reference')}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e}
const cell=(row,over={})=>({id:row.source_product_id,name:row.source_name,amountMinor:row.amount_minor,active:true,currency:'JPY',...over})
const html=(rows,total=rows.length)=>'<span class="number">'+total+'</span><span class="count_suffix">件</span>'+rows.map(x=>'<li class="list_item_cell wrapped_item"><a href="https://www.hare2buy.com/product/'+x.id+'" class="item_data_link"><span class="goods_name">'+x.name.replaceAll('&','&amp;')+'</span><span class="figure"><span class="currency_label before_price">￥</span>'+x.amountMinor.toLocaleString('en')+'</span><p class="stock">'+(x.active?'買取募集中！':'買取停止中')+'</p></a></li>').join('')
test('parses actual public schema count Japanese title JPY amount and active state',()=>{a.equal(typeof m.parseListPage,'function');const row=cell(sample);a.deepEqual(m.parseListPage(html([row])).rows,[row]);a.throws(()=>m.parseListPage('<html>login</html>'));a.throws(()=>m.parseListPage(html([row]).replace('￥','$')))})
test('JPY whole yen never divided or multiplied by100',()=>{a.equal(typeof m.buildCashRows,'function');const r=m.buildCashRows([cell(sample,{amountMinor:123})],[sample],100000);a.equal(r.length,1);a.equal(r[0].amount_minor,123);a.equal(new Intl.NumberFormat('en',{style:'currency',currency:'JPY'}).format(r[0].amount_minor),'¥123')})
test('wrong product title/identity currency and source proof rejected, missing/duplicate ID aborts',()=>{for(const over of [{name:sample.source_name+' ミラー'},{currency:'USD'},{amountMinor:1.1}])a.throws(()=>m.buildCashRows([cell(sample,over)],[sample],100000));a.throws(()=>m.buildCashRows([],[sample],100000));a.throws(()=>m.buildCashRows([cell(sample),cell(sample)],[sample],100000));for(const patch of [{finish:'r'},{identity_proof:{...sample.identity_proof,finishProof:'multiple'}},{identity_proof:{...sample.identity_proof,officialSourceCommit:'unknown'}}])a.throws(()=>m.buildCashRows([cell(sample)],[{...sample,...patch}],100000))})
test('zero and explicit inactive hide only own quote from complete snapshot',()=>{a.equal(m.buildCashRows([cell(sample,{amountMinor:0})],[sample],100000).length,0);a.equal(m.buildCashRows([cell(sample,{active:false})],[sample],100000).length,0)})
test('partial pagination and a catalog with no mapped IDs abort before DB writes',async()=>{let writes=0;const pool={getConnection:async()=>{writes++;throw Error('should not write')}};const two=mapping.slice(0,2);let calls=0;await a.rejects(()=>m.refreshCashReferences(100000,{pool,enabled:true,mapping:two,fetchBounded:async()=>{calls++;return {bytes:Buffer.from(html([cell(two[0])],2))}},sleep:async()=>{}}));a.equal(writes,0);a.equal(calls,1);await a.rejects(()=>m.refreshCashReferences(100000,{pool,enabled:true,mapping:two,fetchBounded:async()=>({bytes:Buffer.from(html([cell(two[0],{id:'99999999'})],1))}),sleep:async()=>{}}));a.equal(writes,0)})
test('read only JP country raw JA exactkey fresh rows and matching source proof',async()=>{let calls=0;const now=Date.now(),row={...sample,amount_minor:123,observed_at:new Date(now),expires_at:new Date(now+3600000)};const pool={execute:async()=>{calls++;return [[row]]}};for(const params of [{key:sample.catalog_key,country:'KR',grade:'raw'},{key:sample.catalog_key,country:'JP',grade:'PSA 10'},{key:'tcgdex:en:me02-125',country:'JP',grade:'raw'}])a.deepEqual(await m.cashReferences(params,{pool,enabled:true,now}),[]);a.equal(calls,0);const params={key:sample.catalog_key,country:'JP',grade:'raw'};const r=await m.cashReferences(params,{pool,enabled:true,now});a.equal(r[0].amountMinor,123);a.equal(r[0].sourceCountry,'JP');a.equal(r[0].inspectionRequired,true);a.deepEqual(await m.cashReferences(params,{pool,enabled:true,now:now-1}),[]);a.deepEqual(await m.cashReferences(params,{pool,enabled:true,now:now+49*3600000}),[])})
test('source-scoped atomic transaction commits repeatably and rolls back insert failure',async()=>{for(const fail of [false,true]){const log=[];const c={beginTransaction:async()=>log.push('begin'),execute:async q=>{log.push(q);if(fail&&q.startsWith('INSERT'))throw Error('insert');return [[]]},commit:async()=>log.push('commit'),rollback:async()=>log.push('rollback'),release:()=>log.push('release')};const rows=[sample],run=()=>m.replaceCashRows(rows,{getConnection:async()=>c},Date.now());if(fail){await a.rejects(run());a.ok(log.includes('rollback'));a.ok(!log.includes('commit'))}else{await run();await run();a.equal(log.filter(x=>x==='commit').length,2)}a.ok(log.includes("DELETE FROM market_public_buylist_references WHERE source='hare2'"));a.equal(log.at(-1),'release')}})

test('full-sized pages with no mapped cards or repeating next-page IDs never write',async()=>{
 const selected=mapping.slice(0,2),base=[cell(selected[0]),...Array.from({length:1200},(_,i)=>({id:String(99000000+i),name:'テスト(U){無}〈001/001〉[TEST]',amountMinor:100,active:true,currency:'JPY'}))]
 for(const duplicate of [false,true]){
  let writes=0,calls=0
  const fetchBounded=async(url)=>{calls++;const page=Number(new URL(url).searchParams.get('page'));let part=base.slice((page-1)*120,page*120);if(!duplicate&&page===1)part[0]={...part[0],id:'99999999'};if(duplicate&&page===2)part[0]=base[0];return {bytes:Buffer.from(html(part,base.length))}}
  await a.rejects(()=>m.refreshCashReferences(100000,{enabled:true,mapping:selected,pool:{getConnection:async()=>{writes++;throw Error('must not write')}},fetchBounded,sleep:async()=>{}}))
  a.equal(writes,0);a.equal(calls,duplicate?2:11)
 }
})
test('DB quote identity and payment metadata mismatch fail closed',async()=>{
 const now=Date.now(),row={...sample,observed_at:new Date(now),expires_at:new Date(now+3600000)}
 for(const changed of [{identity_proof:{...sample.identity_proof,japaneseName:'別のカード'}},{payout_basis:{...sample.payout_basis,method:'store_credit'}},{language_proof:{kind:'unknown'}},{identity_proof:{...sample.identity_proof,finishProof:'multiple'}}]){
  const pool={execute:async()=>[[{...row,...changed}]]}
  a.deepEqual(await m.cashReferences({key:sample.catalog_key,grade:'raw',country:'JP'},{enabled:true,pool,now}),[])
 }
})

test('missing or unknown public stock state is not fabricated inactive',()=>{
 const good=html([cell(sample)])
 a.throws(()=>m.parseListPage(good.replace('<p class="stock">買取募集中！</p>','')))
 a.throws(()=>m.parseListPage(good.replace('買取募集中！','状態不明')))
 const soldout=good.replace('<p class="stock">買取募集中！</p>','<p class="stock soldout">在庫なし</p>')
 a.equal(m.parseListPage(soldout).rows[0].active,false)
})
