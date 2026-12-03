const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
assert.ok(fs.existsSync(path.join(__dirname,'../lib/shiny-offers.js')),'validated shipping-unknown Shiny offers are not implemented')
const {parseOffer}=require('../lib/shiny-offers')
const refs=require('../lib/shiny-market.json'),products=require('./fixtures/shiny-products.json')
for(const r of refs){
 const p=products.find(p=>p.id===r.product_id)
 const url='https://shinycardboard4u.com/products/'+r.handle
 const html='<script type="application/ld+json">'+JSON.stringify({'@type':'Product',name:r.title,url,offers:{priceCurrency:'GBP',price:(r.amount_minor/100).toFixed(2),availability:'https://schema.org/InStock',url:url+'?variant='+r.variant_id}})+'</script>'
 const row=parseOffer(p,html,r,100)
 assert.ok(row,r.catalog_key);assert.equal(row.key,r.catalog_key);assert.equal(row.country,'GB');assert.equal(row.shippingMinor,null);assert.equal(row.priceMinor,r.amount_minor)
 for(const change of [{body_html:p.body_html.replace(/<\/?strong[^>]*>/gi,'').replaceAll('Reverse Holo: No','Reverse Holo: Not specified')},{body_html:p.body_html.replace(/<\/?strong[^>]*>/gi,'').replaceAll('Condition: Near Mint','Condition: Near Mint / Played')},{body_html:p.body_html.replace(/<\/?strong[^>]*>/gi,'').replaceAll('Finish: '+r.expected_seller_finish,'Finish: '+r.expected_seller_finish+' / Reverse')},{title:p.title+' altered'},{handle:'wrong'},{id:1},{body_html:p.body_html.replace(/<\/?strong[^>]*>/gi,'').replaceAll('Korean','Japanese')},{variants:p.variants.map(v=>({...v,available:false}))},{variants:p.variants.map(v=>({...v,price:'0.00'}))}])assert.equal(parseOffer({...p,...change},html,r,100),null)
 assert.equal(parseOffer(p,html.replace('GBP','USD'),r,100),null)
 assert.equal(parseOffer(p,html.replace('InStock','OutOfStock'),r,100),null)
 assert.equal(parseOffer(p,html.replace('variant='+r.variant_id,'variant=1'),r,100),null)
}
console.log('PASS '+refs.length+' exact identities, stock, currency, nonzero price, shipping unknown')