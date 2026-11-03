const test=require('node:test'),assert=require('node:assert/strict')
const {searchCards}=require('../lib/live-catalog')
test('empty search never downloads an entire provider catalog',async t=>{const fetch=t.mock.method(global,'fetch',async()=>{throw Error('unexpected download')});const r=await searchCards({q:'  '});assert.equal(r.cards.length,0);assert.equal(fetch.mock.callCount(),0)})
test('verified Korean source aliases yield one printing rather than duplicate search results',async t=>{
 const korean=require('../lib/korean-live-provider')
 t.mock.method(korean,'searchKorean',async()=>[{id:'BS2024004001',name:'로젤리아',localId:'001',set:{id:'SV5K',cardCount:{official:71}},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SV5K/SV5K_001.png?w=512'}])
 t.mock.method(global,'fetch',async url=>new URL(url).pathname.includes('/sets/')?Response.json({id:'SV5K',serie:{id:'SV'}}):Response.json([{id:'SV5K-001',name:'로젤리아',localId:'001'}]))
 const r=await searchCards({q:'로젤리아',language:'ko',limit:8});assert.equal(r.cards.length,1);assert.equal(r.cards[0].id,'pokemon-korea:ko:BS2024004001')
})
test('one transient metadata fetch failure can recover without an unbounded retry loop',async t=>{
 let calls=0;t.mock.method(global,'fetch',async()=>{if(++calls===1)throw Error('temporary network failure');return Response.json([])})
 const r=await searchCards({q:'Unique transient fixture',language:'en',limit:3});assert.equal(r.cards.length,0);assert.equal(calls,2)
})
