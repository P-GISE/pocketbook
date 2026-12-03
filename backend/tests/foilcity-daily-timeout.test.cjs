const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const api=require('../lib/foilcity-expanded-offers'),ref=api.manifest.references[0],manifest={...api.manifest,references:[ref]},html=fs.readFileSync(__dirname+'/fixtures/foilcity-product.html')
function pool(writes){return{getConnection:async()=>({beginTransaction:async()=>{},execute:async sql=>{writes.push(sql);return sql.includes('GREATEST')?[[{observed:null}]]:[[]]},commit:async()=>writes.push('commit'),rollback:async()=>writes.push('rollback'),release(){}})}}
test('daily collection accepts a valid response slower than the interactive 4500ms budget without retry',async()=>{
 const budgets=[],writes=[];const p=api.createProvider({manifest,getPool:()=>pool(writes),fetchBounded:async(url,o)=>{budgets.push(o.timeoutMs);if(o.timeoutMs<6500)throw Object.assign(Error('aborted at interactive deadline'),{code:20});return{bytes:html}}})
 const result=await p.refreshOffers();assert.equal(result.rows,1);assert.deepEqual(budgets,[15000]);assert(writes.includes('commit'))
})
test('interactive product fetch remains bounded at4500ms and failure preserves fallback',async()=>{
 let calls=0;const p=api.createProvider({manifest,fetchBounded:async(url,o)=>{calls++;assert.equal(o.timeoutMs,4500);throw Object.assign(Error('timeout'),{code:20})}})
 assert.deepEqual(await p.offers({key:ref.catalogKey,country:'CA',grade:'raw'}),[]);assert.equal(calls,1)
})
test('daily timeout and merchant blocks are not retried and never replace a partial snapshot',async()=>{
 for(const extra of [{code:20},{upstreamStatus:403},{upstreamStatus:429}]){
  let calls=0,writes=0;const failure=Object.assign(Error('source failure'),extra)
  const p=api.createProvider({manifest,getPool:()=>{writes++;throw Error('must not replace')},fetchBounded:async()=>{calls++;throw failure}})
  await assert.rejects(p.refreshOffers(),e=>e.code==='FOILCITY_PRODUCT_'+ref.productId&&e.cause===failure);assert.equal(calls,1);assert.equal(writes,0)
 }
})
test('interactive deadline stays independent when sharing a longer daily flight',async()=>{
 let resolve,calls=0;const writes=[];const p=api.createProvider({manifest,lookupBudgetMs:5,getPool:()=>pool(writes),fetchBounded:async()=>{calls++;return await new Promise(r=>resolve=r)}})
 const daily=p.refreshOffers();await new Promise(r=>setImmediate(r));assert.equal(calls,1)
 assert.deepEqual(await p.offers({key:ref.catalogKey,country:'CA',grade:'raw'}),[]);assert(!writes.includes('commit'))
 resolve({bytes:html});assert.equal((await daily).rows,1);assert.equal(calls,1);assert(writes.includes('commit'))
 assert.equal((await p.offers({key:ref.catalogKey,country:'CA',grade:'raw'})).length,1)
})
