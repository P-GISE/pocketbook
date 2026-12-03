const test=require('node:test'),assert=require('node:assert/strict')
const api=require('../lib/f2f-cash-reference'),refs=require('../lib/f2f-cash-reference-map.json').slice(0,2),fixture=require('./fixtures/f2f-product.json')
function hit(r,patch={}){return {_id:r.sourceProductId,_source:{...structuredClone(fixture.source),title:r.title,handle:r.handle,Set:r.setName,'Card Name':r.cardName,'Collector Number':r.collectorNumber,Finish:r.finish,Rarity:r.rarity,variants:[{id:r.sourceVariantId,selectedOptions:[{name:'Condition',value:'NM'}],sellPrice:'2.34'}],...patch}}}
function page(hits,published){return {timed_out:false,_shards:{failed:0},hits:{total:{value:hits.length,relation:'eq'},hits},searchParams:{index:'shopify_products_1_en',body:{size:96,from:0,query:{bool:{must:[{term:{'collections.case_insensitive_keyword':'gid://shopify/collection/616194015604'}},...(published?[{term:{'publishedF2FSell.case_insensitive_keyword':'1'}}]:[])],...(published?{filter:[{range:{'variants.sellPrice':{gte:'0.01'}}}]}:{})}}}}}}
const fetchPages=(hits,fallback=[])=>async url=>({bytes:Buffer.from(JSON.stringify(page(url.includes('/keyword/')?fallback:hits,!url.includes('/keyword/'))))})
function database({newer=false,fail=false}={}){const log=[];return {log,pool:{getConnection:async()=>({beginTransaction:async()=>log.push('begin'),execute:async(q,p)=>{log.push([q,p]);if(q.startsWith('SELECT GREATEST'))return [[{observed:newer?new Date(200000):null}]];if(fail&&q.startsWith('INSERT INTO market_public'))throw Error('insert failed');return [[]]},commit:async()=>log.push('commit'),rollback:async()=>log.push('rollback'),release:()=>log.push('release')})}}}
const options=(db,hits,fallback)=>({enabled:true,references:refs,pool:db.pool,sleep:async()=>{},fetchBounded:fetchPages(hits,fallback)})
test('verified subset commits but reports typed partial failure and preserves unresolved product IDs',async()=>{
 const db=database()
 await assert.rejects(api.refreshCashReferences(100000,options(db,[hit(refs[0])])),e=>e.code==='F2F_PARTIAL_REFRESH'&&e.refreshedRows===1&&e.unresolvedProductIds.length===1&&e.unresolvedProductIds[0]===refs[1].sourceProductId)
 assert(db.log.includes('commit'));const deletion=db.log.find(x=>Array.isArray(x)&&x[0].startsWith('DELETE'))
 assert.match(deletion[0],/source_product_id/);assert.deepEqual(deletion[1],[[refs[1].sourceProductId]])
})
test('all missing remains a typed partial failure without opening a transaction',async()=>{
 const db=database();await assert.rejects(api.refreshCashReferences(100000,options(db,[])),e=>e.code==='F2F_PARTIAL_REFRESH'&&e.refreshedRows===0&&e.unresolvedProductIds.length===2);assert.deepEqual(db.log,[])
})
test('identity drift or incomplete response is fatal before any partial update',async()=>{
 const db=database();await assert.rejects(api.refreshCashReferences(100000,options(db,[hit(refs[0],{Language:'French'})])),/identity or language/);assert.deepEqual(db.log,[])
 const opts=options(db,[]);opts.fetchBounded=async()=>({bytes:Buffer.from(JSON.stringify({...page([],true),timed_out:true}))});await assert.rejects(api.refreshCashReferences(100000,opts),/Incomplete/);assert.deepEqual(db.log,[])
})
test('partial insert failure rolls back and cannot masquerade as a committed partial refresh',async()=>{
 const db=database({fail:true});await assert.rejects(api.refreshCashReferences(100000,options(db,[hit(refs[0])])),/insert failed/);assert(db.log.includes('rollback'));assert(!db.log.includes('commit'))
})
test('older partial snapshot does not update or resurrect rows, later complete snapshot succeeds',async()=>{
 const old=database({newer:true});await assert.rejects(api.refreshCashReferences(100000,options(old,[hit(refs[0])])),e=>e.code==='F2F_PARTIAL_REFRESH'&&e.refreshedRows===0&&e.skippedOlder===true);assert(!old.log.some(x=>Array.isArray(x)&&/^(DELETE|INSERT)/.test(x[0])))
 const complete=database(),result=await api.refreshCashReferences(300000,options(complete,[hit(refs[0]),hit(refs[1])]))
 assert.equal(result.rows.length,2);assert.equal(result.withdrawn,0);assert(complete.log.includes('commit'))
})
