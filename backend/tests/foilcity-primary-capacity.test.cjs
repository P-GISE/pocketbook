const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module')
const key='tcgdex:en:sv08.5-159',params={key,country:'CA',grade:'raw'},tuple=require('../lib/clutch-verified-products.json')[key]
const empty={has:()=>false,keys:()=>[],offers:async()=>[],refreshOffers:async()=>{}}
const policy='Free shipping over $500 - For Canadian &amp; US residents only\nflat rate of $10.95 anywhere in Canada and are eligible for free shipping if the value of the order meets or exceeds $200.00 before taxes'
const product={handle:tuple[0],title:tuple[1],variants:[{id:tuple[3],sku:tuple[2],title:'Near Mint',available:true,requires_shipping:true,price:3000}]}
const quote={...params,seller:'Foil City Cards · NM',url:'https://foilcitycards.com/products/sandy-shock-ex-159-131-prismatic-evolutions/',currency:'CAD',priceMinor:2380,shippingMinor:1200,available:true,expiresAt:Date.now()+300000}
function load(fetchBounded,offers){
 const file=path.resolve(__dirname,'../lib/purchase-offers.js'),m=new Module(file,module);m.filename=file;m.paths=module.paths;const normal=m.require.bind(m)
 m.require=id=>id==='./upstream'?{fetchBounded}:id==='./foilcity-expanded-offers'?{...empty,has:k=>k===key,offers}:id==='./clutch-verified-products.json'?{[key]:tuple}:id.endsWith('.json')?{}:id.startsWith('.')?empty:normal(id)
 m._compile(fs.readFileSync(file,'utf8')+'\nmodule.exports.readPurchaseOffers=readPurchaseOffers',file);return m.exports
}
const tick=()=>new Promise(resolve=>setImmediate(resolve))

test('expanded Foil begins only after real Clutch policy and product requests settle',async()=>{
 const pending=[],requests=[];let foilCalls=0,settled=false
 const api=load(url=>{requests.push(url);return new Promise(resolve=>pending.push(()=>resolve({bytes:Buffer.from(url.endsWith('.js')?JSON.stringify(product):policy)})))},async()=>{foilCalls++;assert.equal(settled,true);return[quote]})
 const result=api.readPurchaseOffers(params)
 try{
  await tick();assert.equal(requests.length,2);assert.equal(foilCalls,0,'Foil must not consume the fifth upstream slot while primary requests are pending')
 }finally{settled=true;for(const resolve of pending)resolve();await result.catch(()=>{})}
 const rows=await result;assert.equal(foilCalls,1);assert.equal(rows.totals[0].seller,quote.seller);assert.equal(rows.totals[0].amountMinor,3580)
})

test('primary merchant HTTP429/500 failure still permits the independent Foil quote without retry',async()=>{
 for(const status of [429,500]){
  const pending=[];let requests=0,foilCalls=0,settled=false
  const api=load(()=>{requests++;return new Promise((resolve,reject)=>pending.push(()=>reject(Object.assign(Error('merchant failure'),{upstreamStatus:status}))))},async()=>{foilCalls++;assert.equal(settled,true);return[quote]})
  const result=api.readPurchaseOffers(params)
  try{await tick();assert.equal(requests,2);assert.equal(foilCalls,0)}finally{settled=true;for(const reject of pending)reject();await result.catch(()=>{})}
  const rows=await result;assert.equal(foilCalls,1);assert.equal(requests,2);assert.equal(rows.totals[0].seller,quote.seller)
 }
})

test('Foil merchant HTTP429/500 is isolated with zero retry and primary quote survives',async()=>{
 for(const status of [429,500]){
  let primaryRequests=0,foilRequests=0
  const api=load(async url=>{primaryRequests++;return{bytes:Buffer.from(url.endsWith('.js')?JSON.stringify(product):policy)}},async()=>{foilRequests++;throw Object.assign(Error('merchant failure'),{upstreamStatus:status})})
  const rows=await api.readPurchaseOffers(params)
  assert.equal(primaryRequests,2);assert.equal(foilRequests,1);assert.equal(rows.totals[0].seller,'Clutch Games · NM · Tracked')
 }
})

test('ordering change never requests Canadian raw sellers for wrong country or graded cards',async()=>{
 let requests=0,foilCalls=0
 const api=load(async()=>{requests++;throw Error('unexpected upstream')},async()=>{foilCalls++;return[quote]})
 for(const patch of [{country:'US'},{country:'KR'},{grade:'psa-10'}])await api.readPurchaseOffers({...params,...patch})
 assert.equal(requests,0);assert.equal(foilCalls,0)
})
