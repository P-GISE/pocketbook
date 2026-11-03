const {test}=require('node:test'),assert=require('node:assert/strict')
const {searchKorean,getKorean}=require('../lib/korean-live-provider')
test('official Korean detail is fetched and validated instead of serving a stored catalog payload',async t=>{
 const urls=[];t.mock.method(global,'fetch',async url=>{urls.push(url);return new Response('<span class="card-hp title">나오하</span><span class="p_num">004/023</span><img src="/public-assets/home/data/cards.image_www/data/wmimages/SV/SVA/SVAM_004.png?w=512" class="feature_image">',{headers:{'Content-Type':'text/html'}})})
 const rows=await searchKorean({q:'나오하',number:'004'});assert.equal(rows.length,1);assert.equal(rows[0].id,'BS2023002004');assert.equal(urls.length,1);assert(urls[0].endsWith('/BS2023002004'));assert.equal(rows[0].set.cardCount.official,23)
 await assert.rejects(getKorean('../../etc/passwd'),{status:404});assert.equal(urls.length,1)
})

test('official set discovery is bounded and defers fresh detail checks until image use',async t=>{
 const upstream=t.mock.method(global,'fetch',async()=>{throw Error('listing must not download a whole official set')})
 const rows=await searchKorean({q:'SVAM',limit:24});assert.equal(rows.length,23);assert(rows.every(r=>r.discoveryOnly&&r.image));assert.equal(upstream.mock.callCount(),0)
})
