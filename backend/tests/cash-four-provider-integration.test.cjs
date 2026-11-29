const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module'),fs=require('node:fs'),path=require('node:path')
const base=path.resolve(__dirname,'../lib')
function load(name,overrides={},suffix=''){
 const file=path.join(base,name),m=new Module(file,module);m.filename=file;m.paths=module.paths.concat(['/app/backend/node_modules'])
 const normal=m.require.bind(m);m.require=id=>Object.hasOwn(overrides,id)?overrides[id]:id==='./foilcity-expanded-offers'?{has:()=>false,keys:()=>[],offers:async()=>[],refreshOffers:async()=>{}}:id==='./totalcards-expanded-offers'?{has:()=>false,keys:()=>[],offers:async()=>[],refreshOffers:async()=>{}}:id==='./fullcomp-expanded-offers'?{has:()=>false,keys:()=>[],offers:async()=>[],refreshOffers:async()=>{}}:id==='./mir-purchase-offers'?{has:()=>false,offers:async()=>[],refreshOffers:async()=>{}}:id==='./shiny-offers'?{offers:async()=>[]}:id.endsWith('.json')?{}:id.startsWith('.')?normal(path.join('/app/backend/lib',id)):normal(id)
 m._compile(fs.readFileSync(file,'utf8')+suffix,file);return m.exports
}
test('purchase offers concatenates four conditional reference arrays, preserves other response arrays and removes old Hare2 buyback',async()=>{
 const refs=['trainers','capefear','hare2','f2f'].map(source=>({source,amountMinor:123}))
 const overrides={'./cash-reference':{cashReferences:async()=>[refs[0]]},'./capefear-cash-reference':{cashReferences:async()=>[refs[1]]},'./hare2-cash-reference':{cashReferences:async()=>[refs[2]]},'./f2f-cash-reference':{cashReferences:async()=>[refs[3]]},'./market-reference':{referenceQuotes:async()=>[{source:'Cardmarket'}]},'./upstream':{fetchBounded:()=>{throw Error('Old Hare2 network call must not run')}}}
 const p=load('purchase-offers.js',overrides,"\nreadPurchaseOffers=async()=>({totals:[],shippingUnknown:[]});")
 const r=await p.purchaseOffers({key:'tcgdex:ja:M6a-160',country:'JP',grade:'raw'})
 assert.deepEqual(r.cashReferences,refs);assert.equal(r.referenceQuotes.length,1);assert.equal(r.buyback,undefined);assert.deepEqual(r.totals,[])
})
test('one cash provider failure preserves the other providers and purchase result',async()=>{
 for(const bad of [0,1,2,3]){
  const names=['./cash-reference','./capefear-cash-reference','./hare2-cash-reference','./f2f-cash-reference'],overrides={'./market-reference':{referenceQuotes:async()=>[]}}
  for(let i=0;i<4;i++)overrides[names[i]]={cashReferences:async()=>{if(i===bad)throw Error('provider unavailable');return [{source:names[i]}]}}
  const p=load('purchase-offers.js',overrides,"\nreadPurchaseOffers=async()=>({totals:[],shippingUnknown:[]});")
  const r=await p.purchaseOffers({key:'tcgdex:ja:SV8a-161',country:'JP',grade:'raw'})
  assert.equal(r.cashReferences.length,3);assert.deepEqual(r.totals,[])
 }
})
test('daily refresh isolates each provider failure and still runs existing market and history workflow',async()=>{
 for(const bad of [0,1,2,3]){
  const calls=[],names=['./cash-reference','./capefear-cash-reference','./hare2-cash-reference','./f2f-cash-reference'],overrides={'./db':{dialect:'postgres'},'./market-reference':{refreshReferences:async()=>calls.push('market')},'./purchase-offers':{snapshotMarkets:async()=>{calls.push('existing');return []}}}
  names.forEach((name,i)=>overrides[name]={refreshCashReferences:async()=>{calls.push(name);if(i===bad)throw Error('provider unavailable')}})
  const h=load('market-price-history.js',overrides),original=console.error;console.error=()=>{}
  try{await h.refresh(123456)}finally{console.error=original}
  assert.deepEqual(calls,[...names,'market','existing'])
 }
})
