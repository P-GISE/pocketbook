const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const api=require('../lib/foilcity-expanded-offers'),{lowestOffers}=require('../lib/purchase-offers')
const ref=api.manifest.references[0],html=fs.readFileSync(__dirname+'/fixtures/foilcity-product.html','utf8')

test('a quote near expiry is refreshed before slower comparison providers can make it disappear',async()=>{
 let now=1000,requests=0
 const provider=api.createProvider({manifest:{...api.manifest,references:[ref]},clock:()=>now,sleep:async ms=>{now+=ms},fetchBounded:async()=>{requests++;return {bytes:Buffer.from(html)}}})
 const params={key:ref.catalogKey,country:'CA',grade:'raw'}
 await provider.offers(params)
 now=2000;await provider.offers(params);assert.equal(requests,1,'healthy cache is reused')
 now=300500
 const rows=await provider.offers(params)
 now+=1278
 assert.equal(lowestOffers(rows,{...params,now}).totals.length,1,'comparison delay must not discard an almost-expired cached quote')
 assert.equal(requests,2,'near-expiry quote must be fetched, not given an invented later expiry')
})

test('near-expiry refresh observes a real stock withdrawal and never extends the old quote',async()=>{
 let now=1000,withdrawn=false,requests=0
 const zero=fs.readFileSync(__dirname+'/fixtures/foilcity-13204-out-of-stock.html','utf8')
 const r=api.manifest.references.find(r=>r.productId===13204)
 const initial=fs.readFileSync(__dirname+'/fixtures/foilcity-13204.html','utf8')
 const provider=api.createProvider({manifest:{...api.manifest,references:[r]},clock:()=>now,sleep:async ms=>{now+=ms},fetchBounded:async()=>{requests++;return {bytes:Buffer.from(withdrawn?zero:initial)}}})
 const params={key:r.catalogKey,country:'CA',grade:'raw'}
 assert.equal((await provider.offers(params)).length,1)
 now=300500;withdrawn=true
 assert.deepEqual(await provider.offers(params),[])
 assert.equal(requests,2)
})
