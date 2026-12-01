const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm'),{createRequire}=require('node:module')
const baseRequire=createRequire(require('node:path').join(process.env.POCKETBOOK_TEST_BASE_LIB||require('node:path').resolve(__dirname,'../lib'),'live-catalog.js'))
function load(name,overrides={}) {
 const module={exports:{}},file=require('node:path').resolve(__dirname,'../lib')+'/'+name+'.js'
 vm.runInNewContext(fs.readFileSync(file,'utf8'),{module,exports:module.exports,require:id=>id in overrides?overrides[id]:baseRequire(id),Buffer,console,process,Date,URL,setTimeout,clearTimeout},{filename:file})
 return module.exports
}
for(const externalId of ['exu-!','exu-%3F'])test('exact official ID '+externalId,()=>{
 assert.deepEqual(JSON.parse(JSON.stringify(load('live-catalog').parseKey('tcgdex:en:'+externalId))),{provider:'tcgdex',language:'en',externalId})
})
for(const bad of ['tcgdex:ja:exu-!','tcgdex:en:exu-?','tcgdex:en:exu-%253F','tcgdex:en:exu-!/../','tcgdex:en:exu-%2F','tcgdex:en:exu-%3F?x=1'])test('reject nearby ID '+bad,()=>assert.throws(()=>load('live-catalog').parseKey(bad),e=>e.status===400))
for(const externalId of ['exu-!','exu-%3F'])test('fresh/cache preserve encoded ID and real quote fixture '+externalId,async()=>{
 let count=0;const urls=[]
 const api=load('live-catalog',{'./upstream':{fetchBounded:async url=>{
  count++;urls.push(url)
  if(url.includes('/sets/'))return {bytes:Buffer.from(JSON.stringify({id:'exu',serie:{id:'ex'}}))}
  assert.equal(url,'https://api.tcgdex.net/v2/en/cards/'+encodeURIComponent(externalId))
  const file=externalId==='exu-!'?'official-exu-bang.json':'official-exu-percent-question.json'
  return {bytes:fs.readFileSync(require('node:path').join(__dirname,'fixtures/special-printing',file))}
 }}})
 const a=await api.getRemoteCard('tcgdex:en:'+externalId,{withCacheInfo:true})
 assert.equal(a.cached,false);assert.equal(a.value.externalId,externalId);assert.ok(a.value.prices.length>0)
 const requests=count,b=await api.getRemoteCard('tcgdex:en:'+externalId,{withCacheInfo:true})
 assert.equal(b.cached,true);assert.equal(count,requests);assert.equal(b.value.prices.length,a.value.prices.length)
 console.log(JSON.stringify({externalId,quotes:a.value.prices.length,urls}))
})
test('bang Cardmarket reader rejects the legacy tuple without primary product identity',async()=>{
 process.env.POCKETBOOK_MARKET_PRICE_HISTORY='1'
 const mapping=baseRequire('./cardmarket-reference-map.json'),r=mapping.find(x=>x.key==='tcgdex:en:exu-!')
 assert.ok(r)
 let calls=0
 const api=load('market-reference',{'./db':{dialect:'postgres',getPool:()=>({execute:async(sql,args)=>{calls++;assert.equal(args[0],r.key);return [[{product_id:r.productId,finish:r.finish,field:r.field,amount_minor:1234,source_updated_at:new Date().toISOString()},{product_id:1,finish:r.finish,field:r.field,amount_minor:999,source_updated_at:new Date().toISOString()}]]}})}})
 // The pinned native printing has no Cardmarket ID; a legacy map alone is insufficient.
 assert.equal((await api.referenceQuotes({key:r.key,grade:'raw'})).length,0);assert.equal(calls,1)
 assert.equal((await api.referenceQuotes({key:'tcgdex:en:exu-!?x',grade:'raw'})).length,0)
 assert.equal((await api.referenceQuotes({key:r.key,grade:'psa-10'})).length,0)
})

function priceFunction(source,compact,getRemoteCard,parseKey) {
 const start=source.indexOf('async function priceResponse('),end=source.indexOf("\nrouter.get('/status'",start)
 return vm.runInNewContext('('+source.slice(start,end).trim()+')',{parseKey,getRemoteCard,sanitizeCardmarketCard:(_key,c)=>c,require:()=>({getCompactImage:compact})})
}
for(const key of ['pokemon-korea:ko:BS2022003102 m','pokemon-korea:ko:BS2022003348 m','pokemon-korea:ko:BS202300117 3','official-printing:ko:M6a-160'])test('indexed Korean source unsupported prices without upstream '+key,async()=>{
 const fn=priceFunction(fs.readFileSync(require('node:path').resolve(__dirname,'../routes/catalog.js'),'utf8'),k=>k===key?{hash:'a'.repeat(64)}:null,()=>{throw Error('upstream forbidden')},load('live-catalog').parseKey)
 const r=await fn(key);assert.equal(r.status,'unsupported_source');assert.equal(r.prices.length,0)
})
test('unindexed malformed Korean key still rejected',async()=>{
 const api=load('live-catalog'),fn=priceFunction(fs.readFileSync(require('node:path').resolve(__dirname,'../routes/catalog.js'),'utf8'),()=>null,async key=>api.parseKey(key),api.parseKey)
 await assert.rejects(()=>fn('pokemon-korea:ko:bad key'),e=>e.status===400)
})
