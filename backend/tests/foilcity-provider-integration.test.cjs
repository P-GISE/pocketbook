const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module'),fs=require('node:fs'),path=require('node:path')
const base=path.resolve(__dirname,'../lib'),empty={has:()=>false,keys:()=>[],offers:async()=>[],refreshOffers:async()=>{},canonicalHTML:async()=>{throw Error('unexpected legacy fetch')}}
function load(name,overrides={},suffix=''){
 const file=path.join(base,name),m=new Module(file,module);m.filename=file;m.paths=module.paths.concat(['/app/backend/node_modules']);const normal=m.require.bind(m)
 m.require=id=>Object.hasOwn(overrides,id)?overrides[id]:['./foilcity-expanded-offers','./totalcards-expanded-offers','./fullcomp-expanded-offers','./mir-purchase-offers','./shiny-offers'].includes(id)?empty:id.endsWith('.json')?{}:id==='./upstream'?{fetchBounded:async()=>{throw Error('unexpected upstream')}}:id.startsWith('.')?normal(path.join('/app/backend/lib',id)):normal(id)
 m._compile(fs.readFileSync(file,'utf8')+suffix,file);return m.exports
}
const params={key:'tcgdex:en:bw11-100',country:'CA',grade:'raw'},suffix='\nmodule.exports.readPurchaseOffers=readPurchaseOffers;module.exports.readFoilCity=readFoilCity;module.exports.setLegacy=(k,v)=>foilCityProducts.set(k,v)'
test('expanded Foil City is CA raw only and shipping unknown never becomes delivered total',async()=>{
 let calls=0;const row={...params,seller:'Foil City Cards · NM',url:'https://foilcitycards.com/products/example/',currency:'CAD',priceMinor:18000,shippingMinor:null,available:true,expiresAt:Date.now()+300000}
 const provider={...empty,has:k=>k===params.key,keys:()=>[params.key],offers:async()=>{calls++;return[row]}}
 const api=load('purchase-offers.js',{'./foilcity-expanded-offers':provider},suffix),r=await api.readPurchaseOffers(params)
 assert.equal(calls,1);assert.equal(r.status,'available');assert.equal(r.totals.length,0);assert.equal(r.shippingUnknown.length,1)
 for(const patch of [{country:'KR'},{grade:'psa-10'},{key:'tcgdex:ja:bw11-100'}])await api.readPurchaseOffers({...params,...patch})
 assert.equal(calls,1);assert(!(await api.snapshotMarkets()).some(x=>x.key===params.key))
})
test('expanded overlap suppresses legacy even when expanded source fails',async()=>{
 let legacy=0;const provider={...empty,has:k=>k===params.key,offers:async()=>{throw Error('down')},canonicalHTML:async()=>{legacy++;throw Error('legacy must not run')}}
 const api=load('purchase-offers.js',{'./foilcity-expanded-offers':provider},suffix);api.setLegacy(params.key,{slug:'example',name:'Example'})
 const r=await api.readPurchaseOffers(params);assert.equal(r.status,'unavailable');assert.equal(legacy,0);assert(!api.isFoilCityMarket(params));assert(!(await api.snapshotMarkets()).some(x=>x.key===params.key))
})
test('legacy Foil shares canonical queue and honors published sale/shipping ambiguity',async()=>{
 let queued=0,parsed=0;const provider={...empty,canonicalHTML:async()=>{queued++;return{bytes:Buffer.from('Example\nconst conditionsData = [{"id":1,"label":"NM - Near Mint","ref_value":"nm","stock":1,"price":35000}];')}},publishedConditionPrice:()=>{parsed++;return{priceMinor:25000,stock:1,shippingMinor:null,shippingBasis:'sale_threshold_basis_unconfirmed'}}}
 const api=load('purchase-offers.js',{'./foilcity-expanded-offers':provider},suffix);api.setLegacy(params.key,{slug:'example',name:'Example'})
 const r=await api.readFoilCity(params.key);assert.equal(queued,1);assert.equal(parsed,1);assert.equal(r[0].priceMinor,25000);assert.equal(r[0].shippingMinor,null)
})
test('expanded overlap preserves old Foil primary priority over Clutch',async()=>{
 let requests=0;const key='tcgdex:en:sv03-223',api=load('purchase-offers.js',{'./foilcity-expanded-offers':{...empty,has:k=>k===key},'./upstream':{fetchBounded:async()=>{requests++;throw Error('Clutch must not run')}}},suffix)
 api.setLegacy(key,{slug:'example',name:'Example'});await api.readPurchaseOffers({...params,key});assert.equal(requests,0)
})
test('legacy soft budget leaves the pending result alive for a warm lookup',async()=>{
 let done;const pending=new Promise(resolve=>{done=resolve}),api=load('purchase-offers.js',{},'\nmodule.exports.lookupFoilCity=lookupFoilCity')
 assert.equal(await api.lookupFoilCity(pending,2),null);done(['warm']);assert.deepEqual(await api.lookupFoilCity(pending,2),['warm'])
})
test('daily Foil refresh is independent and runs after Total Cards',async()=>{
 const calls=[],overrides={'./db':{dialect:'postgres'},'./mir-purchase-offers':{refreshOffers:async()=>{}},'./fullcomp-expanded-offers':{refreshOffers:async()=>{}},'./totalcards-expanded-offers':{refreshOffers:async()=>calls.push('totalcards')},'./foilcity-expanded-offers':{refreshOffers:async()=>{calls.push('foilcity');throw Error('down')}},'./market-reference':{refreshReferences:async()=>calls.push('reference')},'./purchase-offers':{snapshotMarkets:async()=>{calls.push('history');return[]}}}
 for(const s of ['./cash-reference','./capefear-cash-reference','./hare2-cash-reference','./f2f-cash-reference'])overrides[s]={refreshCashReferences:async()=>{}}
 const api=load('market-price-history.js',overrides),old=console.error;console.error=()=>{};try{await api.refresh(123456)}finally{console.error=old}
 assert.deepEqual(calls,['totalcards','foilcity','reference','history'])
})
