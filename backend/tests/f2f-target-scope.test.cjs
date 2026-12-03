const test=require('node:test'),assert=require('node:assert/strict')
const api=require('../lib/f2f-cash-reference'),ref=require('../lib/f2f-cash-reference-map.json')[0],fixture=require('./fixtures/f2f-product.json')
const hit=(id,source=fixture.source)=>({_id:id,_source:structuredClone(source)})
const page=(hits,n,total=98)=>({timed_out:false,_shards:{failed:0},hits:{total:{value:total,relation:'eq'},hits},searchParams:{index:'shopify_products_1_en',body:{size:96,from:(n-1)*96,query:{bool:{must:[{term:{'collections.case_insensitive_keyword':'gid://shopify/collection/616194015604'}},{term:{'publishedF2FSell.case_insensitive_keyword':'1'}}],filter:[{range:{'variants.sellPrice':{gte:'0.01'}}}]}}}}})
function responses(duplicate,patch){
 const first=[hit(fixture.id),hit('gid://shopify/Product/999'),...Array.from({length:94},(_,i)=>hit('gid://shopify/Product/'+(1000+i)))]
 const changed=structuredClone(fixture.source);patch(changed)
 return[page(first,1),page([hit(duplicate,changed),hit('gid://shopify/Product/2000')],2)]
}
const collect=pages=>{let calls=0;return api.collectReferences([ref],{sleep:async()=>{},fetchBounded:async()=>({bytes:Buffer.from(JSON.stringify(pages[calls++]))})})}
test('unmapped live retail inventory and indexedAt change cannot abort mapped cash refresh',async()=>{
 const docs=await collect(responses('gid://shopify/Product/999',p=>{p.variants[0].inventoryQuantity=0;p.indexedAt='2026-11-30T05:38:51+00:00'}))
 assert.equal(docs.size,1);assert.equal(api.buildCashRows(docs,[ref],100000).rows[0].amount_minor,123)
})
test('mapped duplicate remains strict even when only unrelated inventory metadata changes',async()=>{
 await assert.rejects(()=>collect(responses(fixture.id,p=>{p.variants[0].inventoryQuantity=0;p.indexedAt='changed'})),/conflicting product payload/)
})
test('mapped duplicate identity or exact cash price conflict still aborts',async()=>{
 for(const patch of [p=>{p.Language='French'},p=>{p.Finish='Reverse Holo'},p=>{p.variants[0].sellPrice=2}])await assert.rejects(()=>collect(responses(fixture.id,patch)),/conflicting product payload/)
})
test('target scoping preserves all-row page validation and complete pagination',async()=>{
 for(const mutate of [pages=>{pages[1].hits.total.value=99},pages=>{pages[1].hits.hits.pop()},pages=>{pages[0].hits.hits[2]=pages[0].hits.hits[1]},pages=>{pages[0]._shards.failed=1},pages=>{pages[0].hits.hits[1]._source.publishedF2FSell=0}]){
  const pages=responses('gid://shopify/Product/999',()=>{});mutate(pages);await assert.rejects(()=>collect(pages))
 }
})
test('mapped conflict and unverified missing target never reach database replacement',async()=>{
 let writes=0
 for(const missing of [false,true]){
  const pages=responses(fixture.id,p=>{p.variants[0].sellPrice=2});if(missing){pages[0].hits.hits[0]._id='gid://shopify/Product/3000';pages[1].hits.hits[0]._id='gid://shopify/Product/3001'}
  let calls=0
  await assert.rejects(()=>api.refreshCashReferences(100000,{enabled:true,references:[ref],sleep:async()=>{},pool:{getConnection:async()=>{writes++;throw Error('unexpected database write')}},fetchBounded:async()=>{
   if(calls<2)return{bytes:Buffer.from(JSON.stringify(pages[calls++]))}
   const fallback=page([hit('gid://shopify/Product/4000')],1,1);fallback.searchParams.body.query={bool:{must:[{term:{'collections.case_insensitive_keyword':'gid://shopify/collection/616194015604'}}]}};return{bytes:Buffer.from(JSON.stringify(fallback))}
  }}),missing?/mapped product still missing/:/conflicting product payload/)
 }
 assert.equal(writes,0)
})
