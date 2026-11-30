const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const source=fs.readFileSync(path.join(__dirname,'../routes/catalog.js'),'utf8')
function priceResponse(getRemoteCard,compact=()=>null){
 const start=source.indexOf('async function priceResponse('),end=source.indexOf("\nrouter.get('/status'",start)
 return vm.runInNewContext('('+source.slice(start,end).trim()+')',{
  getRemoteCard,sanitizeCardmarketCard:(_key,card)=>card,
  checkAbort:signal=>signal?.throwIfAborted(),require:()=>({getCompactImage:compact})
 })
}
const key='tcgdex:en:me06-136'
for(const status of [404,502,503,504])test('verified indexed card keeps optional price failure out of HTTP '+status,async()=>{
 const failure=Object.assign(Error('upstream unavailable'),{status});let calls=0
 const response=await priceResponse(async id=>{calls++;assert.equal(id,key);throw failure},id=>id===key?{hash:'verified'}:null)(key,new AbortController().signal)
 assert.equal(calls,1);assert.equal(response.status,'temporarily_unavailable');assert.equal(response.prices.length,0)
 assert.equal(response.checkedAt,null);assert.equal(response.lastSuccessAt,null);assert.equal(response.cached,false);assert.equal(response.stale,false)
})
test('unindexed, malformed, conflicts, capacity and programming errors are not hidden',async()=>{
 for(const status of [400,404,409,429,502]){
  const error=Object.assign(Error('strict'),{status})
  await assert.rejects(priceResponse(async()=>{throw error})(key),e=>e===error)
 }
 for(const status of [400,409,429,undefined]){
  const error=Object.assign(Error('strict'),{status})
  await assert.rejects(priceResponse(async()=>{throw error},()=>({hash:'verified'}))(key),e=>e===error)
 }
})
test('client cancellation remains an error even for an indexed card',async()=>{
 const controller=new AbortController(),reason=Error('client disconnected')
 const fn=priceResponse(async()=>{controller.abort(reason);throw Object.assign(Error('upstream failure'),{status:502})},()=>({hash:'verified'}))
 await assert.rejects(fn(key,controller.signal),error=>error===reason)
})
test('successful optional prices retain truthful metadata and quotes',async()=>{
 const prices=[{provider:'tcgplayer',amount:99.36}],checkedAt='2026-11-30T10:00:00Z'
 const response=await priceResponse(async()=>({value:{prices,source:'TCGdex'},cached:true,checkedAt}))(key)
 assert.equal(response.status,'live');assert.equal(response.prices,prices);assert.equal(response.checkedAt,checkedAt);assert.equal(response.lastSuccessAt,checkedAt);assert.equal(response.cached,true)
})
