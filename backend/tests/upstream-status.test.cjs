const test=require('node:test'),assert=require('node:assert/strict'),{fetchBounded}=require('../lib/upstream')
test('upstream HTTP failure is distinguishable from a successful malformed response',async t=>{
 const options={timeoutMs:1000,maxBytes:100,contentType:/^text\/html/}
 t.mock.method(global,'fetch',async()=>new Response('unavailable',{status:500}))
 await assert.rejects(fetchBounded('https://example.invalid',options),e=>e.upstreamStatus===500)
 global.fetch=async()=>new Response('wrong mime',{headers:{'content-type':'application/json'}})
 await assert.rejects(fetchBounded('https://example.invalid',options),e=>e.upstreamStatus===undefined)
})
