const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module'),fs=require('node:fs'),path=require('node:path')
const base=path.resolve(__dirname,'../lib'),empty={has:()=>false,keys:()=>[],offers:async()=>[],refreshOffers:async()=>{}}
function load(provider){
 const file=path.join(base,'purchase-offers.js'),m=new Module(file,module);m.filename=file;m.paths=module.paths.concat(['/app/backend/node_modules'])
 const normal=m.require.bind(m),overrides={'./fullcomp-expanded-offers':provider,'./mir-purchase-offers':empty,'./shiny-offers':empty,'./totalcards-expanded-offers':empty,'./foilcity-expanded-offers':empty}
 m.require=id=>Object.hasOwn(overrides,id)?overrides[id]:id.endsWith('.json')?{}:id.startsWith('.')?normal(path.join('/app/backend/lib',id)):normal(id)
 const suffix=`
 let legacyCalls=0;
 readFullcompMarket=async key=>{legacyCalls++;return [{key,country:'JP',grade:'raw',seller:'Fullcomp · 中古A',url:'https://shopping.fullcomp.jp/products/legacy?variant=1',currency:'JPY',priceMinor:100,shippingMinor:250,available:true,expiresAt:Date.now()+300000}]};
 module.exports.readPurchaseOffers=readPurchaseOffers;module.exports.legacyCalls=()=>legacyCalls;`
 m._compile(fs.readFileSync(file,'utf8')+suffix,file);return m.exports
}
const params={key:'tcgdex:ja:M6a-160',country:'JP',grade:'raw'}
test('approved legacy printing uses one strict provider instead of duplicate legacy network work',async()=>{
 let calls=0
 const row={...params,seller:'Fullcomp · 中古A',url:'https://shopping.fullcomp.jp/products/strict?variant=2',currency:'JPY',priceMinor:120,shippingMinor:250,available:true,expiresAt:Date.now()+300000}
 const api=load({...empty,has:k=>k===params.key,offers:async()=>{calls++;return [row]}}),r=await api.readPurchaseOffers(params)
 assert.equal(api.legacyCalls(),0);assert.equal(calls,1);assert.equal(r.totals[0].url,row.url)
})
test('strict migration failure cannot fall through to a weaker stale legacy quote',async()=>{
 const api=load({...empty,has:()=>true,offers:async()=>{throw Error('partial source')}}),r=await api.readPurchaseOffers(params)
 assert.equal(api.legacyCalls(),0);assert.equal(r.status,'unavailable');assert.deepEqual(r.totals,[])
})
test('unmigrated legacy printing retains its original purchase path',async()=>{
 const api=load(empty),r=await api.readPurchaseOffers({...params,key:'tcgdex:ja:M6a-158'})
 assert.equal(api.legacyCalls(),1);assert.equal(r.status,'available');assert.equal(r.totals[0].amountMinor,350)
})
