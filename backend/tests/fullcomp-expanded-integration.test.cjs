const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module'),fs=require('node:fs'),path=require('node:path')
const base=path.resolve(__dirname,'../lib')
function load(name,overrides={},suffix=''){
 const file=path.join(base,name),m=new Module(file,module);m.filename=file;m.paths=module.paths.concat(['/app/backend/node_modules'])
 overrides={'./foilcity-expanded-offers':{has:()=>false,keys:()=>[],offers:async()=>[],refreshOffers:async()=>{}},'./totalcards-expanded-offers':{has:()=>false,keys:()=>[],offers:async()=>[],refreshOffers:async()=>{}},...overrides}; const normal=m.require.bind(m)
 m.require=id=>Object.hasOwn(overrides,id)?overrides[id]:id.endsWith('.json')?{}:id.startsWith('.')?normal(path.join('/app/backend/lib',id)):normal(id)
 m._compile(fs.readFileSync(file,'utf8')+suffix,file);return m.exports
}
const params={key:'tcgdex:ja:S9-001',country:'JP',grade:'raw'}
const empty={has:()=>false,offers:async()=>[]}
function purchaseOverrides(provider){return {'./fullcomp-expanded-offers':provider,'./mir-purchase-offers':empty,'./shiny-offers':empty}}

test('expanded Fullcomp stock is added to shipping-inclusive purchases, not cash',async()=>{
 let calls=0
 const offer={...params,seller:'Fullcomp · 中古A',url:'https://shopping.fullcomp.jp/products/example?variant=123',currency:'JPY',priceMinor:300,shippingMinor:250,available:true,expiresAt:Date.now()+300000}
 const provider={has:key=>key===params.key,offers:async()=>{calls++;return [offer]},keys:()=>[params.key]}
 const api=load('purchase-offers.js',purchaseOverrides(provider),'\nmodule.exports.readPurchaseOffers=readPurchaseOffers')
 const result=await api.readPurchaseOffers(params)
 assert.equal(calls,1);assert.equal(result.status,'available');assert.equal(result.totals.length,1)
 assert.equal(result.totals[0].priceMinor,300);assert.equal(result.totals[0].shippingMinor,250);assert.equal(result.totals[0].amountMinor,550)
 assert.equal(result.shippingUnknown.length,0);assert.equal(result.cashReferences,undefined)
 for(const patch of [{country:'KR'},{grade:'psa-10'},{key:'tcgdex:ja:UNKNOWN'}])await api.readPurchaseOffers({...params,...patch})
 assert.equal(calls,1)
})

test('expanded Fullcomp outage preserves empty fallback and maps daily markets without network',async()=>{
 const provider={has:()=>true,offers:async()=>{throw Error('source down')},keys:()=>[params.key]}
 const api=load('purchase-offers.js',purchaseOverrides(provider),'\nmodule.exports.readPurchaseOffers=readPurchaseOffers')
 const result=await api.readPurchaseOffers(params)
 assert.equal(result.status,'unavailable');assert.deepEqual(result.totals,[]);assert.deepEqual(result.shippingUnknown,[])
 assert((await api.snapshotMarkets()).some(row=>row.key===params.key&&row.country==='JP'&&row.grade==='raw'))
})

test('daily Fullcomp failure preserves existing cash, MIR, reference and history jobs',async()=>{
 const calls=[],sources=['./cash-reference','./capefear-cash-reference','./hare2-cash-reference','./f2f-cash-reference']
 const overrides={'./db':{dialect:'postgres'},'./mir-purchase-offers':{refreshOffers:async()=>calls.push('mir')},'./fullcomp-expanded-offers':{refreshOffers:async()=>{calls.push('fullcomp');throw Error('partial source')}},'./market-reference':{refreshReferences:async()=>calls.push('reference')},'./purchase-offers':{snapshotMarkets:async()=>{calls.push('history');return []}}}
 for(const source of sources)overrides[source]={refreshCashReferences:async()=>calls.push(source)}
 const api=load('market-price-history.js',overrides),original=console.error;console.error=()=>{}
 try{await api.refresh(123456)}finally{console.error=original}
 assert.deepEqual(calls,[...sources,'mir','fullcomp','reference','history'])
})
