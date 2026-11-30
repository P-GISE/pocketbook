const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs')
const api=require('../lib/foilcity-expanded-offers'),map=require('../lib/foilcity-expanded-map.json')
const cases=[['sv08-249','gold',425,500,1],['sv08-250','gold',1530,1800,1],['sv08.5-178','gold',765,900,2],['swsh12-207','rainbow',1955,2300,1],['swsh2-195','rainbow',1700,2000,1],['swsh9-174','rainbow',6630,7800,1],['swsh9-175','rainbow',765,900,1]]
const refs=cases.map(([id])=>map.references.find(r=>r.catalogKey==='tcgdex:en:'+id))
const fixture=r=>fs.readFileSync(__dirname+'/fixtures/foilcity-'+r.productId+'.html','utf8')
const seller=foil=>'Foil City Cards · NM · '+(foil==='gold'?'골드 홀로':'레인보우 홀로')

test('seven reviewed explicit foils produce raw CAD sale offers with visible finish labels',()=>{
 a.equal(refs.filter(Boolean).length,7)
 for(const [i,r] of refs.entries()){
  const [,foil,price,base,stock]=cases[i],rows=api.parseProduct(r,fixture(r),1000000)
  a.equal(api.validRef(r),true);a.equal(rows.length,1)
  const q=rows[0];a.equal(q.foil,foil);a.equal(q.seller,seller(foil));a.equal(q.priceMinor,price);a.equal(q.basePriceMinor,base)
  a.equal(q.salePriceMinor,price);a.equal(q.stock,stock);a.equal(q.shippingMinor,1200);a.equal(q.currency,'CAD');a.equal(q.grade,'raw');a.equal(q.finish,'h')
 }
})

test('special foil authority rejects altered evidence and every unreviewed physical variant',()=>{
 a.equal(refs.filter(Boolean).length,7)
 const mutations=[
  r=>{delete r.specialFoilReview},r=>{r.specialFoilReview.review='foilcity-physical-literal-20261130'},
  r=>{r.specialFoilReview.foil='silver'},r=>{r.specialFoilReview.declaredFoil='silver'},
  r=>{r.specialFoilReview.sourceCardSha256='0'.repeat(64)},r=>{r.primary.sourceSha256=r.specialFoilReview.sourceCardSha256='0'.repeat(64)},
  r=>{r.primary.set.sha256=r.specialFoilReview.sourceSetSha256='0'.repeat(64)},
  r=>{r.languageProof.imageSha256=r.specialFoilReview.imageSha256='0'.repeat(64)},
  r=>{r.productId=r.languageProof.productId=999999},r=>{r.sourceURL=r.languageProof.productUrl='https://foilcitycards.com/products/other/'},
  r=>{r.sourceTitle=r.languageProof.merchantTitle=r.languageProof.imageAlt='Other printing'},
  r=>{r.languageProof.imageUrl='https://foilcitycards.com/site/assets/files/999/other.jpg'},
  r=>{r.specialFoilReview.printedName='Other'},r=>{r.specialFoilReview.printedNumber='1/1'},
  r=>{r.primary.variantEntries[0].foilLiteral="'silver'"},r=>{r.primary.variantEntries.push({...r.primary.variantEntries[0]})},
  r=>{r.primary.variantEntries[0].stampLiteral="'promo'"},r=>{r.primary.variantEntries[0].subtypeLiteral="'reverse'"},
  r=>{r.primary.variantEntries[0].size='jumbo'},r=>{r.primary.variantEntries[0].propertyKeys.push('foilPattern')},
  r=>{r.primary.variantEntries[0].propertyKeys=r.primary.variantEntries[0].propertyKeys.filter(k=>k!=='foil')},
  r=>{r.primary.variantEntries[0].foilLiteral=null;r.primary.variantEntries[0].propertyKeys=['type','thirdParty']},
  r=>{r.catalogKey='tcgdex:en:sv08-999';r.primary.id='sv08-999';r.printedNumber=r.primary.localId='999';r.languageProof.printedCollectorNumber='999/191'},
 ]
 for(const original of refs)for(const [i,mutate] of mutations.entries()){
  const r=structuredClone(original);mutate(r);a.equal(api.validRef(r),false,original.catalogKey+' mutation '+i)
 }
 const ordinary=structuredClone(map.references[0]);ordinary.specialFoilReview=structuredClone(refs[0].specialFoilReview)
 a.equal(api.validRef(ordinary),false,'special review cannot be attached to ordinary approval')
})

test('explicit foil still rejects conflicting stock/price and changed merchant caption',()=>{
 a.equal(refs.filter(Boolean).length,7)
 for(const r of refs){
  const html=fixture(r)
  const bad=[html.replace(/data-stock="\d+"/,'data-stock="99"'),html.replace(/data-price="\d+"/,'data-price="1"'),html.replace(r.sourceTitle,'Other card'),html.replace('"ref_value":"nm"','"ref_value":"lp"')]
  for(const changed of bad){a.notEqual(changed,html);a.throws(()=>api.parseProduct(r,changed,1000000))}
  const zero=html.replace(/"stock":\d+/g,'"stock":0').replace(/data-stock="\d+"/g,'data-stock="0"')
  a.deepEqual(api.parseProduct(r,zero,1000000),[])
 }
})

test('daily special foil persists schema vendor while direct and history offers retain finish labels',async()=>{
 a.equal(refs.filter(Boolean).length,7)
 let now=1000000,commits=0;const inserted=[]
 const client={beginTransaction:async()=>{},commit:async()=>{commits++},rollback:async()=>{},release(){},execute:async(sql,args)=>{
  if(sql.includes('GREATEST'))return [[{observed:null}]]
  if(sql.startsWith('INSERT INTO market_foilcity_purchase_offers'))inserted.push(args)
  return [[],[]]
 }}
 const p=api.createProvider({manifest:{...map,references:refs},clock:()=>now,sleep:async ms=>{now+=ms},getPool:()=>({getConnection:async()=>client}),fetchBounded:async url=>({bytes:Buffer.from(fixture(refs.find(r=>r.sourceURL===url)))})})
 const report=await p.refreshOffers();a.equal(commits,1);a.equal(report.products,7);a.equal(report.rows,7);a.equal(report.replaced,true);a.equal(inserted.length,7)
 a.equal(report.historyObservations.length,7)
 for(const [i,r] of refs.entries()){
  const [,foil,price]=cases[i],h=report.historyObservations.find(x=>x.params.key===r.catalogKey)
  a.equal(inserted[i][8],'Foil City Cards · NM');a.equal(h.offer.seller,seller(foil));a.equal(h.offer.amountMinor,price+1200)
  a.equal((await p.offers({key:r.catalogKey,country:'CA',grade:'raw'}))[0].seller,seller(foil))
  a.deepEqual(await p.offers({key:r.catalogKey,country:'CA',grade:'psa-10'}),[])
 }
 a.equal(api.parseProduct(map.references[0],fixture(map.references[0]),now)[0].seller,'Foil City Cards · NM')
})
