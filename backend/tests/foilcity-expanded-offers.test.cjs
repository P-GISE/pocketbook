const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs')
const m=require('../lib/foilcity-expanded-offers'),map=require('../lib/foilcity-expanded-map.json'),ref=map.references[0],html=fs.readFileSync(__dirname+'/fixtures/foilcity-product.html','utf8')
test('public NM sale binds exact English scan/printed identity, preserves base and shipping tax uncertainty',()=>{
 const rows=m.parseProduct(ref,html,Date.now());a.equal(rows.length,1)
 const q=rows[0];a.equal(q.priceMinor,3825);a.equal(q.basePriceMinor,4500);a.equal(q.salePriceMinor,3825);a.equal(q.shippingMinor,1200)
 a.equal(q.currency,'CAD');a.equal(q.condition,'NM - Near Mint');a.equal(q.taxInclusion,'unknown');a.equal(q.taxInclusiveTotalVerified,false)
})
test('changed source title/product/number/stock/currency and conflicting visible price fail closed',()=>{
 for(const [from,to] of [['Zinnia&#039;s Trust','Other card'],['const productId      = '+ref.productId,'const productId      = 999999'],['$45.00 CDN','$45.00 USD'],['"stock":1','"stock":-1'],['$38.25 CDN','$38.24 CDN']]){
  const bad=html.replaceAll(from,to);a.equal(bad!==html,true,from);a.throws(()=>m.parseProduct(ref,bad,Date.now()),undefined,from)
 }
})
test('raw Canada only; wrong country or grade never calls the merchant',async()=>{
 let calls=0;const p=m.createProvider({fetchBounded:async()=>{calls++;throw Error('not needed')}})
 for(const country of ['KR','JP','US'])a.deepEqual(await p.offers({key:ref.catalogKey,country,grade:'raw'}),[])
 a.deepEqual(await p.offers({key:ref.catalogKey,country:'CA',grade:'PSA10'}),[]);a.equal(calls,0)
})

const fixture=r=>fs.readFileSync(__dirname+'/fixtures/foilcity-'+r.productId+'.html','utf8')
const one={...map,references:[ref]}
test('all approved raw source observations bind reviewed image/number and positive NM variants',()=>{
 for(const r of map.references){a.equal(m.validRef(r),true);a.equal(m.parseProduct(r,fixture(r),Date.now()).length,1)}
 for(const patch of [{language:'ja'},{finish:'r'},{printedNumber:'999'},{primary:{...ref.primary,variantEntries:[...ref.primary.variantEntries,{type:'normal',size:null,stampLiteral:null,foilLiteral:null,subtypeLiteral:null}]}}])a.equal(m.validRef({...ref,...patch}),false)
 a.equal(m.validRef({...ref,languageProof:{...ref.languageProof,printedCollectorNumber:'1/2'}}),false)
})
test('explicit stock zero is a verified withdrawal; absent NM or policy is unknown and must throw',()=>{
 const zero=html.replaceAll('"stock":1','"stock":0').replaceAll('data-stock="1"','data-stock="0"')
 a.deepEqual(m.parseProduct(ref,zero,Date.now()),[])
 a.throws(()=>m.parseProduct(ref,html.replace('"ref_value":"nm"','"ref_value":"lp"'),Date.now()))
 a.throws(()=>m.parseProduct(ref,html.replace('$12.00 shipping anywhere in Canada','$13.00 shipping anywhere in Canada'),Date.now()))
})
test('queue enforces 5100ms, duplicate flights share one fetch and five-minute cache never stores raw HTML',async()=>{
 let now=1000000;const calls=[],waits=[]
 const p=m.createProvider({manifest:{...map,references:map.references.slice(0,2)},clock:()=>now,sleep:async ms=>{waits.push(ms);now+=ms},fetchBounded:async url=>{calls.push({url,at:now});return {bytes:Buffer.from(fixture(map.references.find(r=>r.sourceURL===url)))}}})
 await Promise.all([p.offers({key:ref.catalogKey,country:'CA',grade:'raw'}),p.offers({key:ref.catalogKey,country:'CA',grade:'raw'}),p.offers({key:map.references[1].catalogKey,country:'CA',grade:'raw'})])
 a.equal(calls.length,2);a.equal(calls[1].at-calls[0].at,5100);a.deepEqual(waits,[5100])
 const rows=await p.offers({key:ref.catalogKey,country:'CA',grade:'raw'});a.equal(rows.length,1);a.equal(calls.length,2);a.equal('html'in rows[0],false)
 now+=300001;await p.offers({key:ref.catalogKey,country:'CA',grade:'raw'});a.equal(calls.length,3)
})
test('interactive budget returns empty while genuine shared flight can finish and populate cache',async()=>{
 let resolve;const p=m.createProvider({manifest:one,lookupBudgetMs:5,fetchBounded:()=>new Promise(r=>resolve=r)})
 a.deepEqual(await p.offers({key:ref.catalogKey,country:'CA',grade:'raw'}),[])
 resolve({bytes:Buffer.from(html)});await new Promise(r=>setImmediate(r))
 a.equal((await p.offers({key:ref.catalogKey,country:'CA',grade:'raw'})).length,1)
})
test('partial or changed source prevents any snapshot transaction',async()=>{
 let gets=0,now=1000
 const p=m.createProvider({clock:()=>now,sleep:async ms=>{now+=ms},getPool:()=>{gets++;throw Error('must not write')},fetchBounded:async url=>{const r=map.references.find(r=>r.sourceURL===url);return {bytes:Buffer.from(r===map.references[1]?fixture(r).replace('const conditionsData =','const alteredData ='):fixture(r))}}})
 await a.rejects(p.refreshOffers(),/condition data/);a.equal(gets,0)
})
test('atomic refresh rolls back failed write and commits all-zero withdrawal watermark',async()=>{
 let now=1000,commits=0,rollbacks=0,deleted=0,inserted=0,watermarks=0,fail=true
 const client={beginTransaction:async()=>{},commit:async()=>{commits++},rollback:async()=>{rollbacks++},release(){},execute:async(sql)=>{
  if(sql.includes('GREATEST'))return [[{observed:null}]]
  if(sql.startsWith('DELETE'))deleted++
  if(sql.startsWith('INSERT INTO market_foilcity_purchase_offers')){inserted++;if(fail)throw Error('injected insert fail')}
  if(sql.startsWith('INSERT INTO market_foilcity_refresh_state'))watermarks++
  return [[],[]]
 }}
 const p=m.createProvider({manifest:one,clock:()=>now,sleep:async ms=>{now+=ms},getPool:()=>({getConnection:async()=>client}),fetchBounded:async()=>({bytes:Buffer.from(html)})})
 await a.rejects(p.refreshOffers(),/injected/);a.equal(rollbacks,1);a.equal(commits,0);a.equal(watermarks,0)
 fail=false;await p.refreshOffers();a.equal(commits,1);a.equal(inserted,2);a.equal(watermarks,1)
 const zero=html.replaceAll('"stock":1','"stock":0').replaceAll('data-stock="1"','data-stock="0"')
 const p2=m.createProvider({manifest:one,clock:()=>now,getPool:()=>({getConnection:async()=>client}),fetchBounded:async()=>({bytes:Buffer.from(zero)})})
 const result=await p2.refreshOffers();a.equal(result.rows,0);a.equal(commits,2);a.equal(watermarks,2);a.equal(deleted,3)
})

test('unreviewed native physical-variant qualifiers are not inferred from omission',()=>{
 const qualified={...ref,primary:{...ref.primary,variantEntries:ref.primary.variantEntries.map(v=>({...v,propertyKeys:[...v.propertyKeys,'foilPattern']}))}}
 a.equal(m.validRef(qualified),false)
})

test('discount crosses unclear free-shipping threshold: retain amount but never guess delivered shipping',()=>{
 const crossing=html.replaceAll('"price":4500','"price":33500').replaceAll('data-price="4500"','data-price="33500"').replaceAll('$45.00 CDN','$335.00 CDN').replaceAll('"sale_price":3825','"sale_price":28475').replaceAll('$38.25 CDN','$284.75 CDN')
 const q=m.parseProduct(ref,crossing,Date.now())[0];a.equal(q.priceMinor,28475);a.equal(q.shippingMinor,null);a.equal(q.shippingBasis,'sale_threshold_basis_unconfirmed')
})

test('legacy public canonical HTML can share source-global queue; API/filter/foreign URLs are rejected',async()=>{
 let now=1000;const starts=[]
 const p=m.createProvider({manifest:one,clock:()=>now,sleep:async ms=>{now+=ms},fetchBounded:async()=>{starts.push(now);return {bytes:Buffer.from(html)}}})
 await Promise.all([p.canonicalHTML(ref.sourceURL),p.offers({key:ref.catalogKey,country:'CA',grade:'raw'})]);a.equal(starts.length,2);a.equal(starts[1]-starts[0],5100)
 for(const url of ['https://foilcitycards.com/api/products','https://foilcitycards.com/products/x/?q=a','https://evil.example/products/x/'])await a.rejects(p.canonicalHTML(url),/canonical/)
 a.equal(starts.length,2)
})

test('shared legacy price helper validates source-bound visible automatic sale without map changes',()=>{
 const condition=JSON.parse(html.match(/const conditionsData\s*=\s*(\[[^\r\n]+\]);/)[1])[0]
 const p=m.publishedConditionPrice(html,condition)
 a.equal(p.priceMinor,3825);a.equal(p.basePriceMinor,4500);a.equal(p.shippingMinor,1200);a.equal(p.stock,1)
 a.throws(()=>m.publishedConditionPrice(html,{...condition,sale_price:1000}),/condition|sale|price/)
 const couponOnly=html.replace('"sale_price":3825,','')
 a.throws(()=>m.publishedConditionPrice(couponOnly,{...condition,sale_price:undefined}),/sale/)
})

test('individually reviewed printed typography does not become a generic name normalizer',()=>{
 const draft=require('./fixtures/foilcity-reviewed-map-67.json')
 a.equal(draft.references.length,67)
 for(const r of draft.references)a.equal(m.validRef(r),true,r.catalogKey)
 const q=draft.references.find(r=>r.catalogKey==='tcgdex:en:bw4-94')
 a.equal(q.languageProof.printedCollectorNumber,'094/99')
 a.equal(m.validRef({...q,catalogKey:'tcgdex:en:bw4-95'}),false)
 a.equal(m.validRef({...q,languageProof:{...q.languageProof,printedName:'Charizard EX'}}),false)
})

const realOut=fs.readFileSync(__dirname+'/fixtures/foilcity-13204-out-of-stock.html','utf8'),outRef=map.references.find(r=>r.productId===13204)
test('actual Altaria disabled out-of-stock layout is a verified withdrawal, not an unknown price',()=>{
 a.deepEqual(m.parseProduct(outRef,realOut,Date.now()),[])
 const condition=JSON.parse(realOut.match(/const conditionsData\s*=\s*(\[[^\r\n]+\]);/)[1])[0]
 const facts=m.publishedConditionPrice(realOut,condition);a.equal(facts.stock,0);a.equal(facts.priceMinor,null)
 const data=JSON.parse(realOut.match(/const conditionsData\s*=\s*(\[[^\r\n]+\]);/)[1]);for(const key of ['price','sale_price','price_display','sale_display'])delete data[0][key]
 const noHistoricalPrices=realOut.replace(/const conditionsData\s*=\s*(\[[^\r\n]+\]);/,'const conditionsData = '+JSON.stringify(data)+';')
 a.deepEqual(m.parseProduct(outRef,noHistoricalPrices,Date.now()),[])
})
test('real unavailable layout never treats contradictory or unknown NM state as zero',()=>{
 const changeButton=fn=>realOut.replace(/<button\b[^>]*class=["'][^"']*\bfcc-cond-btn\b[^"']*["'][^>]*>[\s\S]*?<\/button>/gi,fn)
 const invalid=[
  realOut.replace('"stock":0','"stock":1'),
  changeButton(s=>s.replace('data-stock="0"','data-stock="1"')),
  changeButton(s=>s.replace(/\sdisabled(?=\s|>)/,'')),
  changeButton(s=>s.replace(' fcc-cond-unavailable','')),
  changeButton(s=>s.replace('Out of stock','Availability unknown')),
  changeButton(s=>s.replace('data-condition-id="1054"','data-condition-id="1055"')),
  realOut.replace('"stock":0','"unknownStock":0'),
  realOut.replace('const productId      = 13204','const productId      = 999999')
 ]
 for(const bad of invalid){a.equal(bad!==realOut,true);a.throws(()=>m.parseProduct(outRef,bad,Date.now()))}
})

test('daily source failure identifies its trusted product without masking typed upstream or DB errors',async()=>{
 let writes=0
 const p=m.createProvider({manifest:{...map,references:[outRef]},getPool:()=>{writes++;throw Error('unexpected DB call')},fetchBounded:async()=>({bytes:Buffer.from(realOut.replace('"ref_value":"nm"','"ref_value":"unknown"'))})})
 await a.rejects(p.refreshOffers(),e=>e.code==='FOILCITY_PRODUCT_13204'&&e.cause instanceof Error&&e.message===e.cause.message);a.equal(writes,0)
 const upstream=Object.assign(Error('typed upstream failure'),{code:'UPSTREAM_TIMEOUT'})
 const typed=m.createProvider({manifest:{...map,references:[outRef]},fetchBounded:async()=>{throw upstream}})
 await a.rejects(typed.refreshOffers(),e=>e===upstream)
})
