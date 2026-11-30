const test=require('node:test'),assert=require('node:assert/strict')
const provider=require('../lib/hare2-cash-reference'),mapping=require('../lib/hare2-cash-reference-map.json')
const selected=mapping.slice(0,2),now=Date.parse('2026-11-30T05:36:51Z')
const observed=require('./fixtures/hare2-withdrawal/observed-list.json')
const row=item=>({id:item.source_product_id,name:item.source_name,amountMinor:100,active:true,currency:'JPY'})
const rows=[row(selected[0]),...Array.from({length:120},(_,i)=>({id:String(99000000+i),name:'テスト(U){無}〈001/001〉[TEST]',amountMinor:100,active:true,currency:'JPY'}))]
const html=(part,total)=>'<span class="number">'+total+'</span><span class="count_suffix">件</span>'+part.map(r=>'<li class="list_item_cell"><a href="https://www.hare2buy.com/product/'+r.id+'" class="item_data_link"><span class="goods_name">'+r.name+'</span><span class="figure"><span class="currency_label before_price">￥</span>'+r.amountMinor+'</span><p class="stock">'+(r.active?'買取募集中！':'買取停止中')+'</p></a></li>').join('')
function setup(change=()=>{}){
 const log=[],inserted=[],source=structuredClone(rows)
 const connection={beginTransaction:async()=>log.push('begin'),execute:async(sql,params)=>{log.push(sql);if(sql.startsWith('INSERT'))inserted.push(params);return [[]]},commit:async()=>log.push('commit'),rollback:async()=>log.push('rollback'),release:()=>log.push('release')}
 const options={enabled:true,mapping:selected,pool:{getConnection:async()=>{log.push('connection');return connection}},sleep:async()=>{},fetchBounded:async url=>{const page=Number(new URL(url).searchParams.get('page'));let part=source.slice((page-1)*120,page*120),total=source.length;const state={page,part,total};change(state);return {bytes:Buffer.from(html(state.part,state.total))}}}
 return {options,log,inserted,source,connection}
}
test('complete two-page public catalog withdraws absent quote and commits only present exact ID',async()=>{
 const fixture=setup();assert.equal(await provider.refreshCashReferences(now,fixture.options),1)
 assert(fixture.log.includes('commit'));assert.equal(fixture.inserted.length,1)
 assert.equal(fixture.inserted[0][0],selected[0].catalog_key)
 assert(!fixture.inserted[0].includes(selected[1].catalog_key))
})
test('standalone missing still throws and caller boolean or object cannot certify catalog completeness',()=>{
 for(const capability of [undefined,true,{completeCatalog:true},Symbol('completeCatalog')])assert.throws(()=>provider.buildCashRows([row(selected[0])],selected,now,capability),/missing mapped product/)
})
test('observed live exact ID and positive JPY fixture retains pinned printing identity',()=>{
 const item=mapping.find(r=>r.source_product_id===observed.current.id)
 assert(item);assert.match(observed.pageSha256,/^[a-f0-9]{64}$/)
 assert.equal(provider.buildCashRows([observed.current],[item],Date.parse(observed.observedAt))[0].amount_minor,64000)
 const absent=mapping.find(r=>r.source_product_id===observed.absentMappedProduct.sourceProductId)
 assert.equal(absent.catalog_key,observed.absentMappedProduct.catalogKey)
 assert.throws(()=>provider.buildCashRows([observed.current],[item,absent],now),/missing mapped product/)
})
test('truncated terminal page, total drift and duplicate page IDs never enter transaction',async()=>{
 for(const change of [s=>{if(s.page===2)s.part=[]},s=>{if(s.page===2)s.total++},s=>{if(s.page===2)s.part=[rows[0]]}]){
  const fixture=setup(change);await assert.rejects(provider.refreshCashReferences(now,fixture.options));assert(!fixture.log.includes('connection'))
 }
})
test('changed title or currency and unrecognized stock fail before transaction',async()=>{
 for(const field of ['title','currency','stock']){
  const fixture=setup(),fetch=fixture.options.fetchBounded
  fixture.options.fetchBounded=async url=>{const result=await fetch(url);if(new URL(url).searchParams.get('page')==='1')result.bytes=Buffer.from(result.bytes.toString().replace(field==='title'?selected[0].source_name:field==='currency'?'￥':'買取募集中！',field==='title'?selected[0].source_name+'変更':field==='currency'?'$':'不明'));return result}
  await assert.rejects(provider.refreshCashReferences(now,fixture.options));assert(!fixture.log.includes('connection'))
 }
})
test('complete catalog with no mapped IDs fails safe before transaction',async()=>{
 const fixture=setup();fixture.source[0]={...fixture.source[0],id:'99999999'}
 await assert.rejects(provider.refreshCashReferences(now,fixture.options));assert(!fixture.log.includes('connection'))
})
test('source fetch status gets an identifiable code while existing typed errors stay unchanged',async()=>{
 for(const failure of [Object.assign(Error('blocked'),{upstreamStatus:403}),Object.assign(Error('connection'),{code:'ECONNRESET'})]){
  const fixture=setup();fixture.options.fetchBounded=async()=>{throw failure}
  await assert.rejects(provider.refreshCashReferences(now,fixture.options),error=>error===failure&&error.code===(failure.upstreamStatus?'HARE2_HTTP_403':'ECONNRESET'))
  assert(!fixture.log.includes('connection'))
 }
})
test('DB typed constraint error remains unchanged and replacement rolls back',async()=>{
 const fixture=setup(),failure=Object.assign(Error('constraint'),{code:'23514'}),execute=fixture.connection.execute
 fixture.connection.execute=async(sql,params)=>{if(sql.startsWith('INSERT'))throw failure;return execute(sql,params)}
 await assert.rejects(provider.refreshCashReferences(now,fixture.options),error=>error===failure&&error.code==='23514')
 assert(fixture.log.includes('rollback'));assert(!fixture.log.includes('commit'));assert.equal(fixture.log.at(-1),'release')
})
