const test=require('node:test'),assert=require('node:assert/strict')
const {searchCards}=require('../lib/live-catalog')
test('official legacy plus folders have one safe canonical path without admitting encoded traversal',()=>{
 const {validateImageUrl}=require('../lib/live-catalog'),base='https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SM/'
 assert.equal(validateImageUrl(base+'SM4%2B/SM4plus_025.png','pokemon-korea'),base+'SM4+/SM4plus_025.png')
 for(const path of ['SM4%2Fprivate/SM4plus_025.png','%252e%252e/SM4plus_025.png','SM4%20/SM4plus_025.png'])assert.throws(()=>validateImageUrl(base+path,'pokemon-korea'))
})

test('Japanese publisher images have one narrow source path without widening TCGdex URLs',()=>{
 const {validateImageUrl}=require('../lib/live-catalog'),url='https://www.pokemon-card.com/assets/images/card_images/large/S8b/040262_P_DOTAKUN.jpg'
 assert.equal(validateImageUrl(url,'pokemon-japan'),url)
 assert.throws(()=>validateImageUrl(url,'tcgdex'))
 for(const invalid of [url+'?w=512',url+'#fragment',url.replace('www.pokemon-card.com','www.pokemon-card.com.example.com'),url.replace('https://','https://user:pass@'),url.replace('/large/S8b/','/large/S8b%2Fprivate/'),url.replace('/large/S8b/','/large/%2e/S8b/'),url.replace('.jpg','.html')])assert.throws(()=>validateImageUrl(invalid,'pokemon-japan'))
})
test('unfinished discovery preserves the requested offset and is never a complete empty result',async t=>{
 const korean=require('../lib/korean-live-provider'),rows=[];rows.pending=true;rows.scanned=60
 t.mock.method(korean,'searchKorean',async()=>rows)
 const r=await searchCards({q:'025',language:'ko',offset:96,limit:24})
 assert.equal(r.pending,true);assert.equal(r.nextOffset,96);assert.equal(r.hasMore,true);assert.deepEqual(r.cards,[]);assert.equal(r.scanned,60)
})
test('visible official details are resolved with bounded concurrency and retain source order',async t=>{
 const korean=require('../lib/korean-live-provider'),query=korean.parseKoreanQuery('SV2a');let active=0,max=0
 const ids=['BS2023014001','BS2023014002','BS2023014003','BS2023014004']
 t.mock.method(korean,'searchKorean',async()=>ids.map((id,i)=>({id,localId:String(i+1),set:{id:'SV2a'},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SV2a/SV2a_00'+(i+1)+'.png',query})))
 t.mock.method(korean,'getKorean',async id=>{const i=ids.indexOf(id);active++;max=Math.max(max,active);try{await new Promise(r=>setTimeout(r,i===0?25:3));return {id,name:'검증카드',localId:String(i+1),set:{id:'SV2a'},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SV2a/SV2a_00'+(i+1)+'.png'}}finally{active--}})
 const r=await searchCards({q:'SV2a',language:'ko',limit:4});assert.equal(max,2);assert.deepEqual(r.cards.map(c=>c.externalId),ids);assert.equal(r.partial,false)
})
