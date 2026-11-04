const {test}=require('node:test'),assert=require('node:assert/strict')
const {getSetCards}=require('../lib/live-catalog')
const card=(set,n)=>({id:set+'-'+n,localId:n,name:'Fixture '+n,image:'https://assets.tcgdex.net/ja/SV/'+set+'/'+n})

test('temporary set transport, upstream and JSON failures resume without caching an empty collection',async t=>{
 let mode,phase='failed',set
 t.mock.method(global,'fetch',async()=>{
  if(phase==='ready')return Response.json({id:set,name:'Recovered',serie:{id:'sv'},cardCount:{total:1},cards:[card(set,'001')]})
  if(mode==='network')throw new TypeError('fetch failed')
  if(mode==='http')return new Response('Unavailable',{status:503,headers:{'content-type':'application/json'}})
  return new Response('{',{headers:{'content-type':'application/json'}})
 })
 for(mode of ['network','http','json']){
  set='SVretry'+mode;phase='failed'
  const waiting=await getSetCards({language:'ja',setCode:set,offset:24})
  assert.equal(waiting.pending,true);assert.equal(waiting.total,null);assert.equal(waiting.hasMore,true)
  assert.equal(waiting.nextOffset,24);assert.deepEqual(waiting.cards,[])
  assert.equal(waiting.errors[0].reason,'upstream-unavailable')
  phase='ready'
  const recovered=await getSetCards({language:'ja',setCode:set})
  assert.equal(recovered.pending,undefined);assert.equal(recovered.partial,false);assert.equal(recovered.total,1)
  assert.deepEqual(recovered.cards.map(c=>c.id),['tcgdex:ja:'+set+'-001'])
 }
})
test('a live physical set pages the exact source list including secret and image-less cards',async t=>{
 const set='SV88',cards=[card(set,'001'),{id:set+'-002',localId:'002',name:'No image'},card(set,'099')];let calls=0
 t.mock.method(global,'fetch',async url=>{calls++;assert.equal(new URL(url).pathname,'/v2/ja/sets/'+set);return Response.json({id:set,name:'Set fixture',serie:{id:'sv'},cardCount:{official:2,total:3},cards})})
 const page=await getSetCards({language:'ja',setCode:set,limit:2});assert.equal(page.total,3);assert.equal(page.hasMore,true);assert.equal(page.nextOffset,2);assert.equal(page.cards[1].image,null);assert.equal(page.partial,false)
 const last=await getSetCards({language:'ja',setCode:set,limit:2,offset:2});assert.deepEqual(last.cards.map(c=>c.id),['tcgdex:ja:SV88-099']);assert.deepEqual(last.prefixIds,['tcgdex:ja:SV88-001','tcgdex:ja:SV88-002']);assert.equal(last.hasMore,false);assert.equal(last.set.name,'Set fixture');assert.equal(calls,1)
})
test('Korean totals and prefix identities reflect the source rather than the requested offset',async t=>{
 const korean=require('../lib/korean-live-provider'),rows=[{id:'BS2099002001',name:'현재 표본',localId:'001',image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SV5K/SV5K_001.png?w=512',set:{id:'SV5K',name:'현재 세트',cardCount:{official:1}}}]
 t.mock.method(korean,'searchKorean',async()=>rows)
 t.mock.method(global,'fetch',async()=>{throw Error('unexpected TCGdex request')})
 const result=await getSetCards({language:'ko',setCode:'SV5K',offset:24});assert.equal(result.total,1);assert.deepEqual(result.cards,[]);assert.deepEqual(result.prefixIds,['pokemon-korea:ko:BS2099002001']);assert.equal(result.hasMore,false)
})
test('invalid set selectors and cancellation do not make upstream requests',async t=>{
 const fetch=t.mock.method(global,'fetch',async()=>{throw Error('unexpected request')})
 for(const options of [{language:'all',setCode:'SV1'},{language:'ja',setCode:'../SV1'},{language:'ko',setCode:'name'},{language:'en',setCode:'sv1',offset:-1},{language:'en',setCode:'sv1',limit:101}])await assert.rejects(getSetCards(options),{status:400})
 const controller=new AbortController();controller.abort();await assert.rejects(getSetCards({language:'ja',setCode:'SV1',signal:controller.signal}),{name:'AbortError'});assert.equal(fetch.mock.callCount(),0)
})
test('a digital or contradictory set cannot be used for physical collection completion',async t=>{
 t.mock.method(global,'fetch',async url=>{const id=new URL(url).pathname.split('/').at(-1);return Response.json(id==='A88'?{id,name:'Digital',serie:{id:'tcgp'},cardCount:{total:1},cards:[card(id,'001')]}:{id,name:'Wrong card',serie:{id:'sv'},cardCount:{total:1},cards:[card('OTHER','001')]})})
 await assert.rejects(getSetCards({language:'ja',setCode:'A88'}),{status:404});await assert.rejects(getSetCards({language:'ja',setCode:'SV89'}),{status:502})
})
test('an incomplete declared set stays partial instead of claiming full completion',async t=>{
 t.mock.method(global,'fetch',async()=>Response.json({id:'SV90',name:'Incomplete',serie:{id:'sv'},cardCount:{total:3},cards:[card('SV90','001')]}))
 const result=await getSetCards({language:'ja',setCode:'SV90'});assert.equal(result.total,null);assert.equal(result.partial,true);assert.equal(result.hasMore,false);assert.equal(result.cards.length,1)
})
test('duplicate or mismatched source identities fail before a misleading count is served',async t=>{
 t.mock.method(global,'fetch',async url=>{const id=new URL(url).pathname.split('/').at(-1);return Response.json({id,name:'Duplicate',serie:{id:'sv'},cardCount:{total:2},cards:[card(id,'001'),card(id,'001')]})})
 await assert.rejects(getSetCards({language:'ja',setCode:'SV91'}),{status:502})
})
test('Korean set pages use the official source and confirm a total only after the last complete page',async t=>{
 const korean=require('../lib/korean-live-provider'),rows=['001','002'].map((n,i)=>({id:'BS2099001'+n,name:'공식 표본 '+n,localId:n,image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SVA/SVAM_'+n+'.png?w=512',set:{id:'SVAM',name:'공식 세트',cardCount:{official:2}}}))
 t.mock.method(korean,'searchKorean',async options=>{assert.equal(options.q,'SVAM');return rows.slice(0,options.limit)})
 t.mock.method(global,'fetch',async()=>{throw Error('unexpected TCGdex request')})
 const first=await getSetCards({language:'ko',setCode:'SVAM',limit:1});assert.equal(first.total,null);assert.equal(first.hasMore,true)
 const last=await getSetCards({language:'ko',setCode:'SVAM',limit:1,offset:1});assert.equal(last.total,2);assert.equal(last.hasMore,false);assert.equal(last.cards[0].language,'ko');assert.equal(last.set.name,'공식 세트')
})
