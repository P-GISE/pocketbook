const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module'),fs=require('node:fs'),path=require('node:path')
const base=path.resolve(__dirname,'../lib')
function load(name,overrides={},suffix=''){
 const file=path.join(base,name),m=new Module(file,module);m.filename=file;m.paths=module.paths.concat(['/app/backend/node_modules'])
 const normal=m.require.bind(m);m.require=id=>Object.hasOwn(overrides,id)?overrides[id]:id==='./foilcity-expanded-offers'?{has:()=>false,keys:()=>[],offers:async()=>[],refreshOffers:async()=>{}}:id==='./totalcards-expanded-offers'?{has:()=>false,keys:()=>[],offers:async()=>[],refreshOffers:async()=>{}}:id==='./fullcomp-expanded-offers'?{has:()=>false,keys:()=>[],offers:async()=>[],refreshOffers:async()=>{}}:id==='./mir-purchase-offers'?{has:()=>false,offers:async()=>[],refreshOffers:async()=>{}}:id==='./shiny-offers'?{offers:async()=>[]}:id.endsWith('.json')?{}:id.startsWith('.')?normal(path.join('/app/backend/lib',id)):normal(id)
 m._compile(fs.readFileSync(file,'utf8')+suffix,file);return m.exports
}
const params={key:'pokemon-korea:ko:BS2024004074',country:'KR',grade:'raw'}
test('MIR shipping unknown goes only into unknown shipping, never cash or totals',async()=>{
 let requests=0
 const offer={...params,seller:'MIR TCG · A',url:'https://mirtcg.com/ko/products/test',currency:'KRW',priceMinor:500,shippingMinor:null,available:true,expiresAt:Date.now()+300000}
 const p=load('purchase-offers.js',{'./mir-purchase-offers':{has:k=>k===params.key,offers:async()=>{requests++;return [offer]}},'./shiny-offers':{has:()=>false,offers:async()=>[]}},'\nmodule.exports.readPurchaseOffers=readPurchaseOffers')
 const r=await p.readPurchaseOffers(params)
 assert.equal(requests,1);assert.equal(r.status,'available');assert.equal(r.totals.length,0);assert.equal(r.shippingUnknown.length,1);assert.equal(r.shippingUnknown[0].priceMinor,500);assert.equal(r.cashReferences,undefined)
 for(const patch of [{country:'JP'},{grade:'psa-10'},{key:'pokemon-korea:ko:UNKNOWN'}])await p.readPurchaseOffers({...params,...patch})
 assert.equal(requests,1)
})
test('MIR source failure leaves normal empty fallback and no batch snapshot keys',async()=>{
 const p=load('purchase-offers.js',{'./mir-purchase-offers':{has:()=>true,offers:async()=>{throw Error('source unavailable')}},'./shiny-offers':{has:()=>false,offers:async()=>[]}},'\nmodule.exports.readPurchaseOffers=readPurchaseOffers')
 const r=await p.readPurchaseOffers(params)
 assert.equal(r.status,'unavailable');assert.equal(r.totals.length,0);assert.equal(r.shippingUnknown.length,0)
 assert.equal((await p.snapshotMarkets()).some(x=>x.key===params.key),false)
})
test('daily MIR failure preserves cash four, market reference and old history refresh',async()=>{
 const calls=[],sources=['./cash-reference','./capefear-cash-reference','./hare2-cash-reference','./f2f-cash-reference']
 const overrides={'./db':{dialect:'postgres'},'./mir-purchase-offers':{refreshOffers:async()=>{calls.push('mir');throw Error('source unavailable')}},'./market-reference':{refreshReferences:async()=>calls.push('market')},'./purchase-offers':{snapshotMarkets:async()=>{calls.push('history');return []}}}
 for(const source of sources)overrides[source]={refreshCashReferences:async()=>calls.push(source)}
 const h=load('market-price-history.js',overrides),original=console.error;console.error=()=>{}
 try{await h.refresh(123456)}finally{console.error=original}
 assert.deepEqual(calls,[...sources,'mir','market','history'])
})
