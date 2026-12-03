const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')

const crypto=require('node:crypto')
const fixtureDirectory=process.env.CAPEFEAR_TEST_FIXTURES
const policyFile=process.env.CAPEFEAR_TEST_POLICY
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')
const policyText='Cash payouts are only available for in-store buylists up to $300. Any amount after $300 will be paid out in a check. Checks are fee-free, can be mailed within the United States, and have a $10 minimum. PayPal charges a 3-5% fee for using their services. If you are trying to seek an international payment method outside of the above listed, contact us'
function sourcePolicy(){return policyFile?fs.readFileSync(policyFile):Buffer.from('<article>'+policyText+'</article>')}
function sourceImage(ref){return fixtureDirectory?fs.readFileSync(path.join(fixtureDirectory,ref.product_id+'.jpg')):Buffer.from('Cash reference image fixture '+ref.variant_id)}
function sourceHtml(ref){
 if(fixtureDirectory)return fs.readFileSync(path.join(fixtureDirectory,ref.product_id+'.html'),'utf8')
 const attrs={'class':'site-settings','data-mode':'buylist','data-template':'product','data-controller':'products','data-product-id':ref.product_id,'data-product':ref.title,'data-category':ref.source_category}
 const meta='<meta '+Object.entries(attrs).map(([k,v])=>k+'="'+escape(v)+'"').join(' ')+'>'
 const field=(name,value)=>'<div class="'+name+'"><strong>'+name+':</strong><a>'+escape(value)+'</a></div>'
 const fields=field('set',ref.expected_detail_set)+field('card-number',ref.expected_detail_number)+field('finish',ref.source_finish)+field('rarity',ref.expected_rarity)
 const form='<form class="add-to-cart-form" data-vid="'+ref.variant_id+'" data-id="'+ref.product_id+'" data-name="'+escape(ref.title)+'" data-category="'+escape(ref.source_category)+'" data-variant="NM-Mint" data-price="$'+(ref.cash_amount_minor/100).toFixed(2)+'"><span class="store-credit">$999,999.00</span><input max="'+ref.buying_quantity+'"></form>'
 return meta+'<script>{"currency":"USD"}</script>'+fields+'<img class="pre-zoom" alt="'+escape(ref.title)+'" src="'+escape(ref.full_image_url)+'">'+form.repeat(3)
}

const file=path.join(__dirname,'../lib/capefear-cash-reference.js')
test('Cape Fear verified cash-reference implementation exists',()=>assert.ok(fs.existsSync(file)))
if(fs.existsSync(file)){
 const api=require(file)
 const refs=require('../lib/capefear-cash-reference-map.json')
 const now=Date.now()
 const fixture=sourceHtml
 const originalHashes=refs.map(r=>r.image_sha256)
 if(!fixtureDirectory)for(const ref of refs)ref.image_sha256=crypto.createHash('sha256').update(sourceImage(ref)).digest('hex')
 test.after(()=>refs.forEach((r,i)=>{r.image_sha256=originalHashes[i]}))
 test('all 20 independently verified pages parse NM cash, capacity and exact printing',()=>{
  assert.equal(refs.length,20)
  for(const ref of refs){
   const parsed=api.parsePage(fixture(ref),ref,now)
   assert.equal(parsed.status,'active',ref.catalog_key)
   assert.equal(parsed.row.amountMinor,ref.cash_amount_minor)
   assert.equal(parsed.row.quantity,ref.buying_quantity)
   assert.equal(parsed.row.finish,ref.finish)
   assert.equal(parsed.row.currency,'USD')
   assert.equal(parsed.row.inspectionRequired,true)
  }
 })
 test('stock zero withdraws but credit is never used as a cash price',()=>{
  const ref=refs[0],html=fixture(ref)
  const zero=html.replaceAll('max="'+ref.buying_quantity+'"','max="0"')
  assert.equal(api.parsePage(zero,ref,now).status,'withdrawn')
  const changed=html.replaceAll('data-price="$'+(ref.cash_amount_minor/100).toFixed(2)+'"','data-price="$1,435.00"')
  assert.equal(api.parsePage(changed,ref,now).row.amountMinor,143500)
 })
 test('changed title, set, number, finish, edition, image and currency are held',()=>{
  const ref=refs[0],html=fixture(ref)
  for(const changed of [
   html.replaceAll(ref.title,'Other card'),
   html.replaceAll(ref.expected_detail_set,'Other set'),
   html.replaceAll(ref.expected_detail_number,'999/999'),
   html.replaceAll('>Holo</a>','>Reverse Holo</a>'),
   html.replace('<div class="finish">','<div class="edition"><strong>Edition:</strong><a>1st</a></div><div class="finish">'),
   html.replaceAll(ref.full_image_url,ref.full_image_url+'?changed=1'),
   html.replaceAll('"currency":"USD"','"currency":"EUR"')
  ])assert.equal(api.parsePage(changed,ref,now).status,'held')
 })
 test('unrecognizable pages are refresh failures; bad timestamps are rejected',()=>{
  assert.throws(()=>api.parsePage('<html>Login required</html>',refs[0],now))
  assert.throws(()=>api.parsePage(fixture(refs[0]),refs[0],now+600000))
  assert.throws(()=>api.parsePage(fixture(refs[0]),refs[0],now-49*3600000))
 })
 test('payout policy is pinned to published cash/check/PayPal restrictions',()=>{
  const html=sourcePolicy().toString('utf8')
  assert.ok(api.validatePolicy(html).cashTransactionLimitMinor===30000)
  assert.throws(()=>api.validatePolicy(html.replaceAll('$300','$500')))
 })
}

if(fs.existsSync(file)){
 const api=require(file),refs=require('../lib/capefear-cash-reference-map.json')
 const now=Date.now(),db={dialect:'postgres'}
 process.env.POCKETBOOK_MARKET_PRICE_HISTORY='1'
 function stored(ref, changes={}){
  return {catalog_key:ref.catalog_key,source:'capefear',source_product_id:ref.product_id,
   source_variant_id:ref.variant_id,language:'en',currency:'USD',amount_minor:ref.cash_amount_minor,
   condition_label:'NM-Mint',finish:ref.finish,edition:'standard',source_country:'US',
   condition_note:'NM; US store payout conditions',inspection_required:true,
   payout_basis:{notGlobalNetCash:true},language_proof:{imageSha256:ref.image_sha256},identity_proof:{},
   source_url:ref.source_url,buying_quantity:ref.buying_quantity,
   observed_at:new Date(now).toISOString(),expires_at:new Date(now+48*3600000).toISOString(),...changes}
 }
 test('cached API returns only whitelisted fresh raw US English quotes without network',async()=>{
  const ref=refs[0],rows=[stored(ref),stored(ref,{observed_at:new Date(now-49*3600000).toISOString()}),
   stored(ref,{observed_at:new Date(now+600000).toISOString()}),
   stored(ref,{expires_at:new Date(now+49*3600000).toISOString()}),
   stored(ref,{source_url:'https://wrong.example/'}),stored(ref,{condition_label:'Played'}),
   stored(ref,{buying_quantity:0})]
  let queries=0
  const dependencies={db,pool:{execute:async()=>{queries++;return[rows]}},
   fetchBounded:async()=>{throw Error('UI must not fetch a retailer')}}
  const result=await api.cashReferences({key:ref.catalog_key,country:'US',grade:'raw'},dependencies)
  assert.equal(result.length,1);assert.equal(result[0].amountMinor,ref.cash_amount_minor)
  assert.equal(result[0].sourceCountry,'US')
  for(const params of [{country:'KR',grade:'raw'},{country:'US',grade:'psa-10'}])
   assert.deepEqual(await api.cashReferences({key:ref.catalog_key,...params},dependencies),[])
  assert.equal(queries,1)
 })
 function database(failInsert=false){
  let rows=[{source:'capefear',catalog_key:'old',amount_minor:1},{source:'hare2',catalog_key:'jp',amount_minor:2}],backup
  const queries=[]
  const connection={
   beginTransaction:async()=>{backup=structuredClone(rows)},
   execute:async(sql,values)=>{
    queries.push(sql)
    if(sql.includes('MAX('))return[[{observed:null}]]
    if(sql.startsWith('DELETE')){rows=rows.filter(r=>r.source!=='capefear');return[[]]}
    if(sql.startsWith('INSERT')){
     if(failInsert)throw Error('Injected insert failure')
     rows.push({catalog_key:values[0],source:values[1],amount_minor:values[6]})
    }
    return[[]]
   },
   commit:async()=>{},rollback:async()=>{rows=backup},release:()=>{}
  }
  return {getConnection:async()=>connection,read:()=>structuredClone(rows),queries}
 }
 function sourceFetch(change){
  return async url=>{
   if(url==='https://www.capefeargames.com/buylist')
    return{bytes:sourcePolicy()}
   const ref=refs.find(r=>r.source_url===url||r.full_image_url===url)
   assert.ok(ref,url)
   let bytes=url===ref.source_url?Buffer.from(sourceHtml(ref)):sourceImage(ref)
   if(change)bytes=await change(url,ref,bytes)
   return{bytes}
  }
 }
 test('complete own-source refresh preserves other providers and stores all 20 variants',async()=>{
  const pool=database()
  const result=await api.refreshCashReferences(now,{db,pool,fetchBounded:sourceFetch(),sleep:async()=>{}})
  assert.deepEqual({active:result.active,held:result.held,withdrawn:result.withdrawn},{active:20,held:0,withdrawn:0})
  assert.equal(pool.read().length,21);assert.equal(pool.read().filter(r=>r.source==='hare2').length,1)
  assert.ok(pool.queries.every(sql=>!sql.includes('market_cash_references')&&!sql.includes('UPDATE ')))
 })
 test('a fully observed zero stock or changed source image removes only that quote',async()=>{
  for(const kind of ['withdrawn','held']){
   const pool=database(),ref=refs[0]
   const fetch=sourceFetch((url,r,bytes)=>{
    if(r!==ref)return bytes
    if(kind==='withdrawn'&&url===r.source_url)
     return Buffer.from(bytes.toString().replaceAll('max="'+r.buying_quantity+'"','max="0"'))
    if(kind==='held'&&url===r.full_image_url)return Buffer.from('changed image')
    return bytes
   })
   const result=await api.refreshCashReferences(now,{db,pool,fetchBounded:fetch,sleep:async()=>{}})
   assert.equal(result.active,19);assert.equal(result[kind],1);assert.equal(pool.read().length,20)
  }
 })
 test('partial upstream failure and DB insert failure preserve the previous full snapshot',async()=>{
  for(const fault of ['network','database']){
   const pool=database(fault==='database'),before=pool.read()
   const fetch=sourceFetch((url,ref,bytes)=>{if(fault==='network'&&ref===refs[10])throw Error('Network failed');return bytes})
   await assert.rejects(api.refreshCashReferences(now,{db,pool,fetchBounded:fetch,sleep:async()=>{}}))
   assert.deepEqual(pool.read(),before)
  }
 })
}
