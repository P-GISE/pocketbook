const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module')
let guard={};try{guard=require('../lib/cardmarket-price-holds')}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e}
const bad='tcgdex:en:pl2-1',metagross='tcgdex:en:pl3-7'
const quote=(id,extra={})=>({provider:'cardmarket',variant:'holo',type:'trend',currency:'EUR',amount:4.2,purchaseUrl:'https://www.cardmarket.com/en/Pokemon/Products?idProduct='+id,...extra})
test('42 holds are key+product scoped, all bad CM fields removed, other provider and good reverse remain',()=>{
 assert.equal(typeof guard.sanitizeCardmarketCard,'function')
 const input={prices:[quote(278570),quote(278570,{variant:'unspecified',type:'low'}),{provider:'tcgplayer',amount:68.65}],pricing:{cardmarket:{idProduct:278570,trend:4.2},tcgplayer:{unit:'USD'}},thirdParty:{cardmarket:278570,tcgplayer:83585}}
 const saved=structuredClone(input),out=guard.sanitizeCardmarketCard(bad,input)
 assert.equal(out.prices.length,1);assert.equal(out.prices[0].provider,'tcgplayer');assert.equal(out.pricing.cardmarket,undefined);assert.equal(out.thirdParty.cardmarket,undefined);assert.deepEqual(out.pricing.tcgplayer,input.pricing.tcgplayer);assert.deepEqual(input,saved)
 assert.equal(guard.sanitizeCardmarketCard('tcgdex:en:another-card',input).prices.length,3)
 const good=guard.sanitizeCardmarketCard(metagross,{prices:[quote(278689),quote(278698,{productId:278698})]})
 assert.equal(good.prices.length,1);assert.equal(good.prices[0].productId,278698)
})
test('raw nested bad provider removed without changing valid reverse/TCGplayer or assuming variant=holo finish',()=>{
 const input={pricing:{cardmarket:{idProduct:278689,trend:85.05}},variants_detailed:[{type:'holo',thirdParty:{cardmarket:278689,tcgplayer:87339},pricing:{cardmarket:{idProduct:278689},tcgplayer:{unit:'USD'}}},{type:'reverse',thirdParty:{cardmarket:278698},pricing:{cardmarket:{idProduct:278698,'trend-holo':3.94}}}],prices:[quote(278698,{productId:278698})]}
 const saved=structuredClone(input),out=guard.sanitizeCardmarketCard(metagross,input)
 assert.equal(out.pricing.cardmarket,undefined);assert.equal(out.variants_detailed[0].pricing.cardmarket,undefined);assert.equal(out.variants_detailed[0].thirdParty.cardmarket,undefined);assert.deepEqual(out.variants_detailed[0].pricing.tcgplayer,{unit:'USD'});assert.equal(out.variants_detailed[1].pricing.cardmarket.idProduct,278698);assert.equal(out.prices.length,1);assert.deepEqual(input,saved)
})
test('only explicit provider ID/trusted CM URL/raw provider ID prove product; numeric catalog ID never does',()=>{
 const bare={provider:'cardmarket',variant:'holo',amount:1}
 assert.equal(guard.sanitizeCardmarketCard(bad,{id:278570,prices:[bare]}).prices.length,0)
 assert.equal(guard.sanitizeCardmarketCard(bad,{pricing:{cardmarket:{idProduct:278570}},prices:[bare]}).prices.length,0)
 assert.equal(guard.sanitizeCardmarketCard(bad,{prices:[{...bare,purchaseUrl:'https://evil.example/?idProduct=999'}]}).prices.length,0)
 assert.equal(guard.sanitizeCardmarketCard(metagross,{prices:[{...bare,productId:278698}]}).prices.length,1)
 assert.equal(guard.sanitizeCardmarketCard('123',{prices:[quote(278570)]}).prices.length,1)
})
function loadFile(filename,overrides={}){
 const m=new Module(filename,module);m.filename=filename;m.paths=module.paths.concat(['/app/backend/node_modules'])
 const normal=m.require.bind(m);m.require=id=>Object.hasOwn(overrides,id)?overrides[id]:id.startsWith('.')?normal(path.join('/app/backend',filename.includes('/routes/')?'routes':'lib',id)):normal(id)
 m._compile(fs.readFileSync(filename,'utf8'),filename);return m.exports
}
test('actual getRemoteCard post-cache returns CM0 TCGplayer9 both fresh and cached without cache pollution',async()=>{
 const raw=require('./fixtures/legacy-pl2-1.json'),original=structuredClone(raw);let fetches=0
 const live=loadFile(path.join(__dirname,'../lib/live-catalog.js'),{'./cardmarket-price-holds':guard,'./upstream':{fetchBounded:async()=>{fetches++;return {bytes:Buffer.from(JSON.stringify(raw))}}}})
 const first=await live.getRemoteCard(bad,{withCacheInfo:true}),second=await live.getRemoteCard(bad,{withCacheInfo:true})
 assert.equal(first.cached,false);assert.equal(second.cached,true);assert.equal(fetches,1)
 for(const x of [first,second]){assert.equal(x.value.prices.filter(q=>q.provider==='cardmarket').length,0);assert.equal(x.value.prices.filter(q=>q.provider==='tcgplayer').length,9)}
 assert.deepEqual(raw,original)
})
test('remote and numeric price HTTP endpoints apply final defense with canonical source keys',async()=>{
 const express=require('express'),raw=require('./fixtures/legacy-pl2-1.json')
 const {priceRows}=require('/app/backend/lib/catalog-sync'),{withPurchaseLinks}=require('/app/backend/lib/market-links')
 const unsafe=withPurchaseLinks(priceRows(raw).map(({date,...x})=>({...x,observedAt:date.toISOString()})),raw)
 const router=loadFile(path.join(__dirname,'../routes/catalog.js'),{
  '../lib/cardmarket-price-holds':guard,
  '../lib/live-catalog':{getRemoteCard:async()=>({value:{id:bad,prices:unsafe,source:'TCGdex'},cached:true,checkedAt:'2026-11-29T00:00:00Z'}),parseKey:key=>({provider:'tcgdex',language:'en',externalId:key.split(':')[2]})},
  '../lib/db':{getPool:()=>{throw Error('No DB writes/read needed')}},
  '../lib/image-features':{},'../lib/reference-cache':{resolveCachedKey:async()=>bad},'../lib/photo-catalog':{},'../lib/english-promos':{},'../lib/request-abort':{checkAbort:()=>{}},
  '../lib/upstream':{forResponse:(res,fn)=>fn(new AbortController().signal)},
  '../lib/legacy-catalog-keys.json':{'123':bad}
 })
 const app=express();app.use('/api/cards/catalog',router)
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r))
 try{
  for(const p of ['/remote/'+encodeURIComponent(bad)+'/prices','/123/prices','/456/prices']){
   const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/cards/catalog'+p),body=await response.json()
   assert.equal(response.status,200);assert.equal(body.prices.filter(q=>q.provider==='cardmarket').length,0);assert.equal(body.prices.filter(q=>q.provider==='tcgplayer').length,9);assert.equal(body.status,'live')
  }
 }finally{await new Promise(r=>server.close(r))}
})

test('sanitized returns cannot mutate shared cached prices or nested provider metadata',()=>{
 const input={prices:[{provider:'tcgplayer',amount:68.65}],pricing:{cardmarket:{idProduct:278570},tcgplayer:{unit:'USD',holofoil:{marketPrice:68.65}}}}
 const output=guard.sanitizeCardmarketCard(bad,input)
 output.prices[0].amount=1;output.pricing.tcgplayer.holofoil.marketPrice=1
 assert.equal(input.prices[0].amount,68.65);assert.equal(input.pricing.tcgplayer.holofoil.marketPrice,68.65)
})
