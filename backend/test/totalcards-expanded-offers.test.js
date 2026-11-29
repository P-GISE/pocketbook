const test=require('node:test'),assert=require('node:assert/strict'),{createProvider,manifest}=require('../lib/totalcards-expanded-offers'),fixtures=require('./fixtures/totalcards-expanded.json')
test('default public runtime holds Total Cards while the merchant product browser is unavailable',async()=>{
 const source=require('../lib/totalcards-expanded-offers')
 assert.equal(source.has(manifest.products[0].key),false)
 assert.deepEqual(source.keys(),[])
 assert.deepEqual(await source.offers({key:manifest.products[0].key,country:'GB',grade:'raw'}),[])
 assert.deepEqual(await source.refreshOffers(),{source:'totalcards-expanded',held:true,reason:'merchant_product_browser_unavailable',replaced:false})
})
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function page(f,{language='English Print',condition='This card is in Near Mint Condition!',stock='In Stock',currency='GBP',preorder=false,outerLanguage=false,price,availability,country='GB'}={}){
 const r=f.reference,v=f.product.variants[0],data={name:r.title,url:'https://totalcards.net/products/'+r.handle,offers:[{'@type':'Offer',sku:v.sku,availability:availability??'http://schema.org/'+(v.available?'InStock':'OutOfStock'),price:price??v.price/100,priceCurrency:currency,url:'https://totalcards.net/products/'+r.handle+'?variant='+v.id}]}
 return '<script>Shopify.country="'+country+'";</script><nav>Pre-Orders</nav>'+ (outerLanguage?'<div title="English Print"><img alt="English Print"></div>':'')+'<div id="ProductInfo-unit" class="product-info"><h1>'+esc(r.title)+'</h1><div title="'+language+'"><img alt="'+language+'"></div><div title="'+condition+'">'+condition+'</div><div id="home"><span>'+stock+'</span></div>'+(preorder?'<button>Pre-Order</button>':'')+'</div><script>richSnippet({store:"www.totalcards.net",data:'+JSON.stringify(data)+'});</script>'
}
function harness(options={}){
 const f=structuredClone(fixtures[0]),state={now:1000000,calls:[],f,fail:false,pageOptions:{},sleeps:[]}
 const provider=createProvider({manifest:{products:[f.reference]},clock:()=>state.now,sleep:async n=>{state.sleeps.push(n);state.now+=n},fetchBounded:async(url,requestOptions)=>{state.calls.push({url,at:state.now,headers:requestOptions.headers});if(state.fail)throw Error('upstream unavailable');return {bytes:Buffer.from(url.endsWith('.js')?JSON.stringify(f.product):page(f,state.pageOptions))}},...options})
 return {state,provider,params:{key:f.reference.key,country:'GB',grade:'raw'}}
}
test('verified English NM stock has GBP base price, no shipping total or grade substitution',async()=>{
 const {state,provider,params}=harness();const rows=await provider.offers(params);assert.equal(rows.length,1);const r=rows[0];assert.equal(r.key,params.key);assert.equal(r.country,'GB');assert.equal(r.grade,'raw');assert.equal(r.currency,'GBP');assert.equal(r.priceMinor,state.f.product.variants[0].price);assert.equal(r.shippingMinor,null);assert.equal(r.available,true);assert.match(r.seller,/NM/);assert.match(r.seller,/쿠폰/);assert.match(r.url,new RegExp('variant='+state.f.product.variants[0].id+'$'));assert.equal(state.calls.length,2)
})
test('country and graded markets never fetch',async()=>{const {state,provider,params}=harness();for(const [country,grade] of [['KR','raw'],['US','raw'],['GB','psa10'],['GB','PSA 10']])assert.deepEqual(await provider.offers({...params,country,grade}),[]);assert.equal(state.calls.length,0)})
test('English badge in navigation cannot replace a Japanese product badge',async()=>{const {state,provider,params}=harness();state.pageOptions={language:'Japanese Print',outerLanguage:true};assert.deepEqual(await provider.offers(params),[])})
test('condition downgrade, actual preorder and online sold-out are hidden',async()=>{for(const options of [{condition:'This card is in Excellent Condition!'},{preorder:true},{stock:'Out of Stock'}]){const {state,provider,params}=harness();state.pageOptions=options;assert.deepEqual(await provider.offers(params),[])}})
test('NM sold out with EX available is not an NM quote',async()=>{const {state,provider,params}=harness();state.f.product.variants[0].available=false;state.f.product.variants.push({...state.f.product.variants[0],id:123456,title:'EX',option1:'EX',available:true});assert.deepEqual(await provider.offers(params),[])})
test('live source identity and exact variant changes are rejected',async()=>{for(const mutate of [f=>f.product.title+=' Japanese',f=>f.product.description+=' changed',f=>f.product.images=['different-image'],f=>f.product.variants[0].sku+='-different',f=>f.product.variants[0].title='EX',f=>f.product.id++]){const {state,provider,params}=harness();mutate(state.f);assert.deepEqual(await provider.offers(params),[])}})
test('a USD page, contradictory base price, zero and fractional minor units are hidden',async()=>{for(const mutate of [s=>s.pageOptions.currency='USD',s=>s.pageOptions.price=1,s=>s.f.product.variants[0].price=0,s=>s.f.product.variants[0].price=123.5]){const {state,provider,params}=harness();mutate(state);assert.deepEqual(await provider.offers(params),[])}})
test('a changed valid source base price is reflected without coupon inference',async()=>{const {state,provider,params}=harness();state.f.product.variants[0].price+=100;const rows=await provider.offers(params);assert.equal(rows[0].priceMinor,state.f.product.variants[0].price);assert.equal(rows[0].shippingMinor,null)})
test('five-minute cache and singleflight retain only verified rows',async()=>{const {state,provider,params}=harness();const [a,b]=await Promise.all([provider.offers(params),provider.offers(params)]);assert.equal(a.length,1);assert.deepEqual(a,b);assert.equal(state.calls.length,2);await provider.offers(params);assert.equal(state.calls.length,2);state.now+=300001;state.fail=true;assert.deepEqual(await provider.offers(params),[]);assert.equal(state.calls.length,3)})
test('bounded public requests are spaced and upstream failures return an empty source',async()=>{const {state,provider,params}=harness();await provider.offers(params);assert(state.calls[1].at-state.calls[0].at>=1100);state.now+=300001;state.fail=true;assert.deepEqual(await provider.offers(params),[])})
test('partial source never begins a database replacement',async()=>{let opens=0;const h=harness({getPool:()=>{opens++;throw Error('must not open')}});h.state.fail=true;await assert.rejects(h.provider.refreshOffers(h.state.now));assert.equal(opens,0)})
test('insert failure rolls back and never mutates another source table',async()=>{const events=[];const c={beginTransaction:async()=>events.push('begin'),execute:async sql=>{events.push(sql);if(sql.startsWith('SELECT'))return [[{observed:null}]];if(sql.startsWith('INSERT INTO market_totalcards_purchase_offers'))throw Error('insert failure');return []},commit:async()=>events.push('commit'),rollback:async()=>events.push('rollback'),release:()=>events.push('release')};const h=harness({getPool:()=>({getConnection:async()=>c})});await assert.rejects(h.provider.refreshOffers(h.state.now));assert(events.includes('rollback'));assert(!events.includes('commit'));assert.equal(events.at(-1),'release');assert(!events.some(x=>/market_printings|user_data|market_public_purchase_offers|market_fullcomp/.test(x)))})
test('complete zero-stock refresh commits a watermark rather than restoring stale seeds',async()=>{const events=[];const c={beginTransaction:async()=>{},execute:async(sql,args)=>{events.push({sql,args});return [[{observed:null}]]},commit:async()=>events.push({sql:'commit'}),rollback:async()=>{},release:()=>{}};const h=harness({getPool:()=>({getConnection:async()=>c})});h.state.f.product.variants[0].available=false;const result=await h.provider.refreshOffers(h.state.now);assert.equal(result.rows,0);assert(events.some(x=>x.sql.startsWith('DELETE FROM market_totalcards_purchase_offers')));assert(events.some(x=>x.sql.startsWith('INSERT INTO market_totalcards_refresh_state')));assert(events.some(x=>x.sql==='commit'))})
test('older refresh cannot overwrite a newer durable snapshot',async()=>{const events=[];const c={beginTransaction:async()=>{},execute:async sql=>{events.push(sql);return [[{observed:new Date(9000000).toISOString()}]]},commit:async()=>events.push('commit'),rollback:async()=>events.push('rollback'),release:()=>{}};const h=harness({getPool:()=>({getConnection:async()=>c})});const r=await h.provider.refreshOffers(h.state.now);assert.equal(r.replaced,false);assert(events.includes('rollback'));assert(!events.some(x=>x.startsWith('DELETE')));assert(!events.includes('commit'))})
test('frozen cohort contains explicit physical printing and scoped language/condition proofs',()=>{assert(manifest.products.length>0);const ids=new Set();for(const r of manifest.products){assert(!ids.has(r.id));ids.add(r.id);assert.equal(r.nativeProof.physicalTypeCount,1);assert(['normal','holo'].includes(r.nativeProof.variantType));assert.equal(r.nativeProof.size,'standard');assert.equal(r.nativeProof.stamp,null);assert.equal(r.nativeProof.foilSubtype,null);assert.equal(r.verification.language,'English Print');assert.equal(r.verification.currency,'GBP');assert.equal(r.verification.shippingMinor,null);assert(r.verification.basePriceNoCoupon)}})
test('unknown availability metadata preserves the full previous snapshot',async()=>{
 for(const mutate of [s=>delete s.f.product.variants[0].available,s=>s.f.product.variants[0].available='true',s=>s.pageOptions.availability='http://schema.org/Unknown']){
  let opens=0;const h=harness({getPool:()=>{opens++;throw Error('must not open')}});mutate(h.state);await assert.rejects(h.provider.refreshOffers(h.state.now));assert.equal(opens,0)
 }
})
test('interactive lookup has a soft budget while the same flight warms the cache',async()=>{
 let release,calls=0,blocked=true;const gate=new Promise(resolve=>{release=resolve})
 const h=harness({lookupBudgetMs:5,fetchBounded:async url=>{calls++;if(blocked)await gate;return {bytes:Buffer.from(url.endsWith('.js')?JSON.stringify(h.state.f.product):page(h.state.f))}}})
 const first=h.provider.offers(h.params);const outcome=await Promise.race([first,new Promise(resolve=>setTimeout(()=>resolve('budget-not-applied'),100))]);assert.deepEqual(outcome,[])
 blocked=false;release();await new Promise(resolve=>setImmediate(resolve));assert.equal((await h.provider.offers(h.params)).length,1);assert.equal(calls,2)
})
test('GBP currency in an Australian market is never a GB purchase quote',async()=>{const {state,provider,params}=harness();state.pageOptions.country='AU';assert.deepEqual(await provider.offers(params),[])})
test('transport uses the normal store-default language negotiation without a fabricated country',async()=>{
 const {state,provider,params}=harness();assert.equal((await provider.offers(params)).length,1)
 assert.equal(state.calls[0].headers['Accept-Language'],'');assert.equal(state.calls[0].headers.Accept,'text/html');assert.equal(state.calls[1].headers['Accept-Language'],'');assert.equal(state.calls[1].headers.Accept,'application/json')
 for(const call of state.calls){assert(!Object.keys(call.headers).some(k=>/cookie|forwarded|country|geo/i.test(k)));assert(!/country=|localization/.test(call.url))}
})
test('multiple or conflicting market declarations fail closed',async()=>{
 for(const declaration of ['<script>Shopify.country="AU";</script>','<script>Shopify.country="GB";</script>']){
  const h=harness({fetchBounded:async url=>({bytes:Buffer.from(url.endsWith('.js')?JSON.stringify(h.state.f.product):page(h.state.f)+declaration)})})
  assert.deepEqual(await h.provider.offers(h.params),[])
 }
})
