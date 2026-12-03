const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto')
const api=require('../lib/foilcity-expanded-offers'),map=require('../lib/foilcity-expanded-map.json')
const keys=['30th-129','30th-132','30th-140','30th-141','swsh3.5-23'].map(id=>'tcgdex:en:'+id)
const refs=()=>{const rows=keys.map(key=>map.references.find(r=>r.catalogKey===key));assert.equal(rows.filter(Boolean).length,5);return rows}
const fixture=r=>fs.readFileSync(__dirname+'/fixtures/foilcity-'+r.productId+'.html','utf8')
const sha=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex')

test('finite official five preserve all295 earlier rows and exact original primary variant evidence',()=>{
 assert.equal(sha(map.references.slice(0,295)),'3163972d49ab638a5527ed796ece2f4fed96ea9709329580cde227c72c444153')
 const rows=refs();assert.deepEqual(map.references.slice(295,300).map(r=>r.catalogKey),keys)
 for(const [i,r] of rows.entries()){
  assert.equal(api.validRef(r),true);assert.equal(r.finitePrintingReview.printedLanguage,'English')
  if(i<4){assert.equal(r.primary.variantEntries.length,1);assert.equal(r.primary.variantEntries[0].stampLiteral,'["30th-anniversary"]');assert.equal(r.finitePrintingReview.stamp,'30th-anniversary')}
  else {assert.equal(r.primary.variantEntries.length,0);assert.deepEqual(r.primary.legacyVariantFlags,{normal:false,reverse:false,holo:true,firstEdition:false});assert.equal(r.finitePrintingReview.officialRarity,'Holo Rare VMAX')}
 }
})

test('finite review fails closed for altered stamp finish key image and official identity',()=>{
 for(const original of refs())for(const change of [
  r=>{delete r.finitePrintingReview},r=>{r.finitePrintingReview.stamp='1st-edition'},
  r=>{r.finitePrintingReview.officialImage.sha256='0'.repeat(64)},r=>{r.finitePrintingReview.officialPage.url='https://www.pokemon.com/other'},
  r=>{r.finitePrintingReview.sourceDetailSetLiteral='Other set'},
  r=>{r.languageProof.imageSha256='0'.repeat(64)},r=>{r.languageProof.imageUrl=r.languageProof.imageUrl.replace('/files/','/files/other/')},
  r=>{r.finish='r'},r=>{r.language='ja'},r=>{r.catalogKey+='x';r.primary.id+='x'},r=>{r.primary.variantEntries=[];r.primary.legacyVariantFlags={holo:true}},
  r=>{r.printedNumber='1';r.primary.localId='1';r.languageProof.printedCollectorNumber='1/128'},
  r=>{r.productId=999;r.languageProof.productId='999'},r=>{r.condition='LP - Lightly Played'},
  r=>{r.primary.sourceSha256='0'.repeat(64)},r=>{r.primary.set.sha256='0'.repeat(64)}
 ]){const changed=structuredClone(original);change(changed);assert.equal(api.validRef(changed),false,original.catalogKey)}
 const ordinary=structuredClone(map.references[0]);ordinary.finitePrintingReview=structuredClone(refs()[0].finitePrintingReview);assert.equal(api.validRef(ordinary),false)
})

test('captured five current NM offers keep explicit CAD sales and Canada shipping, reject drift and sold out',()=>{
 const prices=[170,425,170,425,765],stock=[6,1,4,1,1]
 for(const [i,r] of refs().entries()){
  const html=fixture(r),rows=api.parseProduct(r,html,1000000);assert.equal(rows.length,1)
  const q=rows[0];assert.equal(q.priceMinor,prices[i]);assert.equal(q.stock,stock[i]);assert.equal(q.shippingMinor,1200);assert.equal(q.currency,'CAD');assert.equal(q.grade,'raw');assert.equal(q.finish,'h')
  assert.equal(q.taxInclusiveTotalVerified,false)
  for(const changed of [html.replace(/(<h5[^>]*>).*?(<\/h5>)/s,'$1Wrong printing$2'),html.replace(r.languageProof.imageUrl.replace('https://foilcitycards.com',''),'/wrong.jpg'),html.replace('data-price="','data-price="9'),html.replace('"ref_value":"nm"','"ref_value":"lp"'),html.replace(/(<dt>Set<\/dt>\s*<dd>).*?(<\/dd>)/,'$1Other set$2')]){assert.notEqual(changed,html);assert.throws(()=>api.parseProduct(r,changed,1000000))}
  const sold=html.replace(/"stock":\d+/g,'"stock":0').replace(/data-stock="\d+"/g,'data-stock="0"');assert.deepEqual(api.parseProduct(r,sold,1000000),[])
 }
})

test('finite cohort refresh records five exact keys and excludes wrong country or grade',async()=>{
 let now=1000000,committed=false;const rows=refs(),inserts=[]
 const client={beginTransaction:async()=>{},commit:async()=>{committed=true},rollback:async()=>{},release(){},execute:async(sql,args)=>{if(sql.includes('GREATEST'))return [[{observed:null}]];if(sql.startsWith('INSERT INTO market_foilcity_purchase_offers'))inserts.push(args);return [[]]}}
 const provider=api.createProvider({manifest:{...map,references:rows},clock:()=>now,sleep:async ms=>{now+=ms},getPool:()=>({getConnection:async()=>client}),fetchBounded:async url=>({bytes:Buffer.from(fixture(rows.find(r=>r.sourceURL===url)))})})
 const result=await provider.refreshOffers();assert.equal(result.rows,5);assert.equal(result.historyObservations.length,5);assert.equal(committed,true);assert.deepEqual(inserts.map(r=>r[1]),keys)
 for(const key of keys){assert.deepEqual(await provider.offers({key,country:'US',grade:'raw'}),[]);assert.deepEqual(await provider.offers({key,country:'CA',grade:'psa-10'}),[])}
})
