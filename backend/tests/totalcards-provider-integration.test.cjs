const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module'),fs=require('node:fs'),path=require('node:path')
const base=path.resolve(__dirname,'../lib'),empty={has:()=>false,keys:()=>[],offers:async()=>[],refreshOffers:async()=>{}}
function load(name,overrides={},suffix=''){
 const file=path.join(base,name),m=new Module(file,module);m.filename=file;m.paths=module.paths.concat(['/app/backend/node_modules'])
 const normal=m.require.bind(m)
 m.require=id=>Object.hasOwn(overrides,id)?overrides[id]:['./foilcity-expanded-offers','./totalcards-expanded-offers','./fullcomp-expanded-offers','./mir-purchase-offers','./shiny-offers'].includes(id)?empty:id.endsWith('.json')?{}:id.startsWith('.')?normal(path.join('/app/backend/lib',id)):normal(id)
 m._compile(fs.readFileSync(file,'utf8')+suffix,file);return m.exports
}
const params={key:'tcgdex:en:swsh4-138',country:'GB',grade:'raw'}
test('verified Total Cards stock stays separate from delivered totals and cash',async()=>{
 let calls=0
 const row={...params,seller:'Total Cards · NM',url:'https://totalcards.net/products/test?variant=1',currency:'GBP',priceMinor:4595,shippingMinor:null,available:true,expiresAt:Date.now()+300000}
 const provider={...empty,has:k=>k===params.key,offers:async()=>{calls++;return [row]},keys:()=>[params.key]}
 const api=load('purchase-offers.js',{'./totalcards-expanded-offers':provider},'\nmodule.exports.readPurchaseOffers=readPurchaseOffers')
 const r=await api.readPurchaseOffers(params)
 assert.equal(calls,1);assert.equal(r.status,'available');assert.equal(r.totals.length,0);assert.equal(r.shippingUnknown.length,1);assert.equal(r.shippingUnknown[0].priceMinor,4595);assert.equal(r.cashReferences,undefined)
 for(const patch of [{country:'KR'},{grade:'psa-10'},{key:'tcgdex:ja:swsh4-138'}])await api.readPurchaseOffers({...params,...patch})
 assert.equal(calls,1)
})
test('Total Cards outage preserves normal fallback and does not add duplicate daily history traversal',async()=>{
 const api=load('purchase-offers.js',{'./totalcards-expanded-offers':{...empty,has:()=>true,offers:async()=>{throw Error('outage')},keys:()=>[params.key]}},'\nmodule.exports.readPurchaseOffers=readPurchaseOffers')
 const r=await api.readPurchaseOffers(params)
 assert.equal(r.status,'unavailable');assert.deepEqual(r.totals,[]);assert.deepEqual(r.shippingUnknown,[])
 assert(!(await api.snapshotMarkets()).some(x=>x.key===params.key))
})
test('daily Total Cards failure leaves all existing source refreshes intact',async()=>{
 const calls=[],sources=['./cash-reference','./capefear-cash-reference','./hare2-cash-reference','./f2f-cash-reference']
 const overrides={'./db':{dialect:'postgres'},'./mir-purchase-offers':{refreshOffers:async()=>calls.push('mir')},'./fullcomp-expanded-offers':{refreshOffers:async()=>calls.push('fullcomp')},'./totalcards-expanded-offers':{refreshOffers:async()=>{calls.push('totalcards');throw Error('source down')}},'./market-reference':{refreshReferences:async()=>calls.push('reference')},'./purchase-offers':{snapshotMarkets:async()=>{calls.push('history');return []}}}
 for(const source of sources)overrides[source]={refreshCashReferences:async()=>calls.push(source)}
 const api=load('market-price-history.js',overrides),original=console.error;console.error=()=>{}
 try{await api.refresh(123456)}finally{console.error=original}
 assert.deepEqual(calls,[...sources,'mir','fullcomp','totalcards','reference','history'])
})
