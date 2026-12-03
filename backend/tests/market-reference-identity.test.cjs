const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),{Module}=require('node:module')
const file=path.join(__dirname,'../lib/market-reference.js')
process.env.POCKETBOOK_MARKET_PRICE_HISTORY='1'
function load(rows=[],fetcher=async()=>{throw Error('source failed')}){
 let poolCalls=0,sql
 const provider=new Module(file)
 provider.filename=file;provider.paths=Module._nodeModulePaths(path.dirname(file))
 const normal=provider.require.bind(provider)
 provider.require=id=>{
  if(id==='./db')return {dialect:'postgres',getPool:()=>{poolCalls++;return{
   execute:async query=>{sql=query;return[rows]},
   getConnection:async()=>{throw Error('old snapshot must not be touched')}
  }}}
  if(id==='./upstream')return{fetchBounded:fetcher}
  return normal(id)
 }
 provider._compile(fs.readFileSync(file,'utf8'),file)
 return {api:provider.exports,poolCalls:()=>poolCalls,sql:()=>sql}
}
const current=()=>new Date().toISOString()
const products=()=>({createdAt:current(),products:[
 {idProduct:682234,idCategory:51,name:'Lugia V [Read the Wind | Aero Dive]',idExpansion:5142},
 {idProduct:278698,idCategory:51,name:'Metagross Lv.68 [Gravitation | Geo Impact]',idExpansion:1564}
]})
const prices=()=>({createdAt:current(),priceGuides:[
 {idProduct:682234,trend:123.45,'trend-holo':0},
 {idProduct:278698,trend:7.50,'trend-holo':16.00,'low-holo':5}
]})
test('known exact official product identity supplies Lugia and reverse Metagross',()=>{
 const rows=load().api.priceRows(products(),prices()).rows
 assert.equal(rows.find(r=>r[0]==='tcgdex:en:swsh12-186')[6],12345)
 assert.ok(rows.some(r=>r[0]==='tcgdex:en:pl3-7'&&r[3]==='r'&&r[4]==='trend-holo'))
})
test('same product ID/category with wrong product name cannot supply a price',()=>{
 const p=products();p.products[0].name='Solgaleo GX'
 const rows=load().api.priceRows(p,prices()).rows
 assert.ok(!rows.some(r=>r[0]==='tcgdex:en:swsh12-186'))
})
test('same product ID/category with wrong expansion cannot supply a price',()=>{
 const p=products();p.products[0].idExpansion=999999
 const rows=load().api.priceRows(p,prices()).rows
 assert.ok(!rows.some(r=>r[0]==='tcgdex:en:swsh12-186'))
})
test('conflicting duplicate product identities fail closed before replacement',()=>{
 const p=products();p.products.push({...p.products[0],name:'Wrong card'})
 assert.throws(()=>load().api.priceRows(p,prices()),/Duplicate|conflict/i)
})
test('known held normal Metagross DB row is blocked while verified reverse is preserved',async()=>{
 const p=load([
  {product_id:278698,finish:'n',field:'trend',amount_minor:750,source_updated_at:current()},
  {product_id:278698,finish:'r',field:'trend-holo',amount_minor:1600,source_updated_at:current()},
  {product_id:278698,finish:'r',field:'trend',amount_minor:9999,source_updated_at:current()}
 ])
 const rows=await p.api.referenceQuotes({key:'tcgdex:en:pl3-7',grade:'raw'})
 assert.equal(rows.length,1);assert.equal(rows[0].amountMinor,1600)
 assert.equal(rows[0].finish,'리버스 홀로')
 assert.match(p.sql(),/product_id,finish,field,/)
})
test('upstream failure never touches the previous DB snapshot',async()=>{
 const p=load()
 await assert.rejects(p.api.refreshReferences(),/source failed/)
 assert.equal(p.poolCalls(),0)
})

test('primary product guard blocks previously mapped ambiguous product on both snapshot and DB read paths',async()=>{
 const item=require('../lib/cardmarket-reference-map.json').find(x=>x.key==='tcgdex:en:ecard2-13'&&x.productId===275084)
 assert.ok(item)
 const p=products();p.products.push({idProduct:item.productId,idCategory:51,name:item.expectedProductName,idExpansion:item.expectedExpansionId})
 const q=prices();q.priceGuides.push({idProduct:item.productId,'trend-holo':3,'low-holo':1})
 const provider=load([{product_id:item.productId,finish:item.finish,field:item.field,amount_minor:300,source_updated_at:current()}])
 assert.ok(!provider.api.priceRows(p,q).rows.some(r=>r[0]===item.key))
 assert.deepEqual(await provider.api.referenceQuotes({key:item.key,grade:'raw'}),[])
})
test('prior stale/future/duplicate-price and reverse-liquidity rules remain',()=>{
 const p=load().api
 assert.throws(()=>p.priceRows(products(),{...prices(),createdAt:'2000-01-01'}))
 assert.throws(()=>p.priceRows(products(),{...prices(),createdAt:'2100-01-01'}))
 const q=prices();q.priceGuides.push({...q.priceGuides[0]})
 assert.throws(()=>p.priceRows(products(),q),/Duplicate/)
 const noReverse=prices();noReverse.priceGuides[1]['low-holo']=0
 assert.ok(!p.priceRows(products(),noReverse).rows.some(r=>r[0]==='tcgdex:en:pl3-7'))
})
if(process.env.CARDMARKET_IDENTITY_SNAPSHOT_DIR)test('fresh complete official snapshot admits only proven product identities',()=>{
 const dir=process.env.CARDMARKET_IDENTITY_SNAPSHOT_DIR
 const result=load().api.priceRows(JSON.parse(fs.readFileSync(path.join(dir,'products-current.json'))),
  JSON.parse(fs.readFileSync(path.join(dir,'prices-current.json'))))
 assert.ok(result.rows.length>0)
 assert.ok(!result.rows.some(row=>row[0]==='tcgdex:en:ecard2-13'&&row[2]===275084))
 assert.ok(!result.rows.some(row=>row[0]==='tcgdex:en:me06-136'&&row[2]===918849))
 assert.ok(result.rows.some(row=>row[0]==='tcgdex:en:swsh12-186'&&row[2]===682234))
})
