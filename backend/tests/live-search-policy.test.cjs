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


test('official lightweight references hydrate only the selected global page, never earlier card details',async t=>{
 const korean=require('../lib/korean-live-provider'),calls=[]
 t.mock.method(korean,'searchKorean',async options=>{assert.equal(options.deferDetails,true);return Array.from({length:options.limit},(_,i)=>({id:'BS2026006'+String(i+1).padStart(3,'0'),localId:String(i+1).padStart(3,'0'),set:{id:'M6a'},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/MEGA/M6a/M6a_'+String(i+1).padStart(3,'0')+'.png?w=400',discoveryOnly:true}))})
 t.mock.method(korean,'getKorean',async id=>{calls.push(id);const n=id.slice(-3);return {id,name:'피카츄',localId:n,set:{id:'M6a',cardCount:{official:103}},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/MEGA/M6a/M6a_'+n+'.png?w=512'}})
 t.mock.method(global,'fetch',async()=>Response.json([]))
 const r=await searchCards({q:'피카츄',language:'ko',limit:2,offset:30});assert.equal(r.cards.length,2);assert.deepEqual(calls,['BS2026006031','BS2026006032']);assert.equal(r.cards[0].name,'피카츄');assert.equal(r.nextOffset,32);assert(!('officialImage' in r.cards[0]))
})

test('a failed official page detail is visible as a partial error without discarding valid results',async t=>{
 const korean=require('../lib/korean-live-provider')
 t.mock.method(korean,'searchKorean',async()=>[{id:'BS2026006001',localId:'001',set:{id:'M6a'},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/MEGA/M6a/M6a_001.png?w=400'},{id:'BS2026006002',localId:'002',set:{id:'M6a'},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/MEGA/M6a/M6a_002.png?w=400'}])
 t.mock.method(korean,'getKorean',async id=>{if(id.endsWith('001'))throw Error('detail unavailable');return {id,name:'검증피카츄',localId:'002',set:{id:'M6a'},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/MEGA/M6a/M6a_002.png?w=512'}})
 t.mock.method(global,'fetch',async()=>Response.json([]))
 const r=await searchCards({q:'검증피카츄',language:'ko',limit:2});assert.equal(r.cards.length,1);assert(r.partial);assert.deepEqual(r.errors,[{language:'ko',source:'pokemon-korea'}])
})


test('a noncurated official printing is deduplicated against TCGdex before pagination with verified name evidence',async t=>{
 const korean=require('../lib/korean-live-provider')
 t.mock.method(korean,'searchKorean',async()=>[{id:'BS2023022001',localId:'001',set:{id:'SV4M'},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SV4M/SV4M_001.png?w=400'}])
 t.mock.method(korean,'getKorean',async id=>({id,name:'비구술',localId:'001',set:{id:'SV4M',cardCount:{official:66}},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SV4M/SV4M_001.png?w=512'}))
 t.mock.method(global,'fetch',async url=>new URL(url).pathname.includes('/sets/')?Response.json({id:'SV4M',serie:{id:'SV'}}):Response.json([{id:'SV4M-001',name:'비구술',localId:'001'}]))
 const r=await searchCards({q:'비구술',language:'ko',limit:1});assert.equal(r.cards.length,1);assert.equal(r.cards[0].id,'pokemon-korea:ko:BS2023022001');assert.equal(r.hasMore,false);assert.equal(r.partial,false)
})

test('known name fallback is marked partial instead of masquerading as a complete official search',async t=>{
 const korean=require('../lib/korean-live-provider')
 t.mock.method(korean,'searchKorean',async()=>[{id:'BS2024004001',name:'로젤리아',localId:'001',set:{id:'SV5K'},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SV5K/SV5K_001.png?w=512',discoveryError:true}])
 t.mock.method(global,'fetch',async()=>Response.json([]))
 const r=await searchCards({q:'로젤리',language:'ko',limit:8});assert.equal(r.cards.length,1);assert.equal(r.partial,true);assert.deepEqual(r.errors,[{language:'ko',source:'pokemon-korea'}])
})


test('a verified known fallback survives even when the other provider is unavailable',async t=>{
 const korean=require('../lib/korean-live-provider')
 t.mock.method(korean,'searchKorean',async()=>[{id:'BS2024004001',name:'로젤리아',localId:'001',set:{id:'SV5K'},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SV5K/SV5K_001.png?w=512',discoveryError:true}])
 t.mock.method(global,'fetch',async()=>{throw Error('provider unavailable')})
 const r=await searchCards({q:'젤리아',language:'ko',limit:8});assert.equal(r.cards.length,1);assert.equal(r.partial,true);assert.equal(r.errors.length,2)
})

test('official mirror variants remain separate while the ordinary TCGdex alias is removed across pages',async t=>{
 const korean=require('../lib/korean-live-provider')
 t.mock.method(korean,'searchKorean',async()=>['BS2024001012','BS2024001012m'].map(id=>({id,localId:'012',set:{id:'SV4a'},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SV4a/SV4a_012'+(id.endsWith('m')?'m':'')+'.png?w=400'})))
 t.mock.method(korean,'getKorean',async id=>({id,name:'나오하',localId:'012',set:{id:'SV4a'},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SV4a/SV4a_012'+(id.endsWith('m')?'m':'')+'.png?w=512'}))
 t.mock.method(global,'fetch',async url=>new URL(url).pathname.includes('/sets/')?Response.json({id:'SV4a',serie:{id:'SV'}}):Response.json([{id:'SV4a-012',name:'나오하',localId:'012'}]))
 const first=await searchCards({q:'나오하',language:'ko',limit:1});assert.equal(first.cards[0].id,'pokemon-korea:ko:BS2024001012');assert.equal(first.nextOffset,1)
 const next=await searchCards({q:'나오하',language:'ko',limit:1,offset:1});assert.equal(next.cards[0].id,'pokemon-korea:ko:BS2024001012m');assert.equal(next.hasMore,false)
})


test('a verified official image wins even when its matching TCGdex row arrives first across page boundaries',async t=>{
 const korean=require('../lib/korean-live-provider'),ids=['BS2023021002','BS2023021003','BS2023021001']
 t.mock.method(korean,'searchKorean',async()=>ids.map(id=>({id,localId:id.slice(-3),set:{id:'SV4K'},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SV4K/SV4K_'+id.slice(-3)+'.png?w=400'})))
 t.mock.method(korean,'getKorean',async id=>({id,name:'야나프',localId:id.slice(-3),set:{id:'SV4K'},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SV4K/SV4K_'+id.slice(-3)+'.png?w=512'}))
 t.mock.method(global,'fetch',async url=>new URL(url).pathname.includes('/sets/')?Response.json({id:'SV4K',serie:{id:'SV'}}):Response.json([{id:'SV4K-001',name:'야나프',localId:'001'}]))
 const first=await searchCards({q:'야나프',language:'ko',limit:2});assert.deepEqual(first.cards.map(c=>c.id),['pokemon-korea:ko:BS2023021002','pokemon-korea:ko:BS2023021001']);assert(first.cards.every(c=>c.image));assert.equal(first.nextOffset,2)
 const next=await searchCards({q:'야나프',language:'ko',limit:2,offset:2});assert.deepEqual(next.cards.map(c=>c.id),['pokemon-korea:ko:BS2023021003']);assert.equal(next.hasMore,false)
})


test('Korean structured searches use official constraints and do not mix unfiltered TCGdex printings',async t=>{
 const korean=require('../lib/korean-live-provider'),query=korean.parseKoreanQuery('SV2a 025/165')
 t.mock.method(korean,'searchKorean',async()=>[{id:'BS2023014025',localId:'025',set:{id:'SV2a'},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SV2a/SV2a_025.png?w=400',query}])
 t.mock.method(korean,'getKorean',async id=>({id,name:'피카츄',localId:'025',set:{id:'SV2a',name:'포켓몬 카드 151',cardCount:{official:165}},printedDenominator:'165',image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SV2a/SV2a_025.png?w=512'}))
 const fetch=t.mock.method(global,'fetch',async()=>{throw Error('structured Korean search must not use TCGdex')})
 const r=await searchCards({q:'SV2a 025/165',language:'ko',limit:8});assert.equal(r.cards.length,1);assert.equal(r.cards[0].name,'피카츄');assert.equal(r.cards[0].printedDenominator,'165');assert.equal(r.partial,false);assert.equal(fetch.mock.callCount(),0)
})

test('official set references display the real energy marker even when the filename has a number',async t=>{
 const korean=require('../lib/korean-live-provider'),query=korean.parseKoreanQuery('SVAM')
 t.mock.method(korean,'searchKorean',async()=>[{id:'BS2023002025',localId:'025',set:{id:'SVAM'},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SVA/SVAM_025.png?w=400',query}])
 t.mock.method(korean,'getKorean',async id=>({id,name:'기본 격투 에너지',localId:'FIG',set:{id:'SVAM'},printedDenominator:null,image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SVA/SVAM_025.png?w=512'}))
 t.mock.method(global,'fetch',async()=>{throw Error('unexpected TCGdex lookup')})
 const r=await searchCards({q:'SVAM',language:'ko',limit:24});assert.equal(r.partial,false);assert.equal(r.cards[0].number,'FIG');assert.equal(r.cards[0].printedDenominator,null);assert(r.cards[0].image)
})

test('an effective official product-name query is validated against the product rather than the card title',async t=>{
 const korean=require('../lib/korean-live-provider'),query={kind:'set',term:'샤이니트레저ex',sourceText:'샤이니트레저 ex',searchParams:'all',setName:'샤이니트레저 ex'}
 t.mock.method(korean,'searchKorean',async()=>[{id:'BS2024001055',localId:'055',set:{id:'SV4a'},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SV4a/SV4a_055.png?w=400',query}])
 t.mock.method(korean,'getKorean',async id=>({id,name:'피카츄',localId:'055',set:{id:'SV4a',name:'스칼렛&바이올렛 하이클래스팩 「샤이니트레저 ex」',cardCount:{official:190}},printedDenominator:'190',image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SV4a/SV4a_055.png?w=512'}))
 t.mock.method(global,'fetch',async()=>Response.json([]))
 const r=await searchCards({q:'샤이니트레저 ex',language:'ko',limit:8});assert.equal(r.partial,false);assert.equal(r.cards[0].name,'피카츄');assert.equal(r.cards[0].setCode,'SV4a')
})
