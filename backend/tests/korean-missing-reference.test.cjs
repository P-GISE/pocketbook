const test=require('node:test'),assert=require('node:assert/strict')
const id='BS2022002015',base='https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/S/S9/'
function fresh(){delete require.cache[require.resolve('../lib/korean-live-provider')];return require('../lib/korean-live-provider')}
function rows(ids){return Response.json({status:true,count:ids.length,limit:1,result:Object.fromEntries(ids.map((key,i)=>[i+1,{CardNum:key,feature_image:'wmimages/S/S9/S9_'+key.slice(-3)+'.png?w=400'}]))})}
function detail(key,name='리자몽 VSTAR',printed=key.slice(-3)+'/100',image=key.slice(-3)){return new Response(`<span class="card-hp title">${name}</span><span class="p_num">${printed}</span><img src="${base}S9_${image}.png?w=512" class="feature_image"><a class="search_href">현재 스타버스</a>`,{headers:{'content-type':'text/html'}})}

test('only the verified S9 reference can recover an unavailable detail and exposes its provenance',async t=>{
 const k=fresh();let requests=0;t.mock.method(global,'fetch',async()=>{requests++;return new Response('',{status:500})})
 const card=await k.getKorean(id);assert.equal(card.metadataFallback,true);assert.equal(card.name,'리자몽 VSTAR');assert.equal(card.localId,'015');assert.equal(card.printedDenominator,'100');assert.equal(card.image,base+'S9_015.png?w=512')
 await assert.rejects(k.getKorean('BS2022002016'));await assert.rejects(k.getKorean(id,{signal:AbortSignal.abort()}),{name:'AbortError'});assert.equal(requests,2)
})

test('matching Korean name, number or set can find the missing printing without leaking into another query',async t=>{
 const k=fresh();t.mock.method(global,'fetch',async url=>String(url).endsWith('/ajax2_dev2')?rows([]):new Response('',{status:500}))
 for(const input of [{q:'리자몽',number:'015'},{q:'리자몽VSTAR'},{q:'015/100'},{q:'S9 015/100'}]){
  const cards=await k.searchKorean(input);assert.deepEqual(cards.map(c=>c.id),[id]);assert.equal(cards[0].discoveryError,true)
 }
 for(const q of ['016/100','015/099','S8 015/100','이상해씨'])assert.deepEqual(await k.searchKorean({q}),[])
 delete require.cache[require.resolve('../lib/live-catalog')];const d=await require('../lib/live-catalog').searchCards({language:'ko',q:'S9 015/100'});assert.equal(d.partial,true);assert.equal(d.cards[0].metadataFallback,true);assert.equal(d.cards[0].externalId,id)
})

test('the reviewed reference appears first and a live listing of the same ID stays unique across offsets',async t=>{
 const k=fresh(),ids=['BS2022002016',id,'BS2022002017'];t.mock.method(global,'fetch',async url=>String(url).endsWith('/ajax2_dev2')?rows(ids):detail(String(url).split('/').at(-1)))
 const first=await k.searchKorean({q:'리자몽',limit:1}),next=await k.searchKorean({q:'리자몽',offset:1,limit:2});assert.deepEqual([...first,...next].map(c=>c.id),[id,ids[0],ids[2]]);assert.equal(first[0].set.name,'현재 스타버스');assert(!first[0].metadataFallback)
})

test('successful malformed, conflicting or unsafe details cannot turn into a curated response',async t=>{
 let make;t.mock.method(global,'fetch',async()=>make());
 for(make of [()=>new Response('bad',{headers:{'content-type':'text/html'}}),()=>new Response('{}',{headers:{'content-type':'application/json'}}),()=>detail(id,'다른 카드'),()=>detail(id,'리자몽 VSTAR','015/099'),()=>detail(id,'리자몽 VSTAR','015/100','016'),()=>new Response('',{status:403})])await assert.rejects(fresh().getKorean(id))
})

test('failure of the reviewed detail preserves healthy official rows and reports a partial source',async t=>{
 const others=['BS2024001015','BS2025001015'];let unavailable,listed
 t.mock.method(global,'fetch',async url=>{
  if(String(url).endsWith('/ajax2_dev2'))return rows(listed?[others[0],id,others[1]]:others)
  const key=String(url).split('/').at(-1);return key===id?unavailable():detail(key,'리자몽')
 })
 for(const include of [false,true])for(const fail of [()=>new Response('',{status:403}),()=>new Response('',{status:429}),()=>{throw Error('connection reset')},()=>detail(id,'다른 카드')]){
  listed=include;unavailable=fail;fresh();delete require.cache[require.resolve('../lib/live-catalog')]
  const result=await require('../lib/live-catalog').searchCards({q:'015/100',language:'ko',limit:2})
  assert.deepEqual(result.cards.map(c=>c.externalId),others);assert.equal(result.partial,true);assert.deepEqual(result.errors,[{language:'ko',source:'pokemon-korea'}]);assert.equal(result.hasMore,false)
 }
})

test('a rejected supplement alone remains an error and cancellation cannot become a partial success',async t=>{
 let stop=false;const controller=new AbortController()
 t.mock.method(global,'fetch',async url=>{
  if(String(url).endsWith('/ajax2_dev2'))return rows(stop?['BS2024001015']:[])
  if(stop&&String(url).endsWith(id))controller.abort()
  return String(url).endsWith(id)?new Response('',{status:403}):detail('BS2024001015','리자몽')
 })
 await assert.rejects(fresh().searchKorean({q:'015/100'}),{upstreamStatus:403});stop=true
 await assert.rejects(fresh().searchKorean({q:'015/100',signal:controller.signal}),{name:'AbortError'})
})

test('a contradictory image in the fetched listing is honored even beyond the requested slice',async t=>{
 const other='BS2022002016';t.mock.method(global,'fetch',async url=>{
  if(String(url).endsWith('/ajax2_dev2'))return Response.json({status:true,count:2,limit:1,result:{1:{CardNum:other,feature_image:'wmimages/S/S9/S9_016.png?w=400'},2:{CardNum:id,feature_image:'wmimages/S/S9/S9_099.png?w=400'}}})
  return String(url).endsWith(id)?new Response('',{status:500}):detail(other,'리자몽')
 });const r=await fresh().searchKorean({q:'리자몽',limit:1});assert.deepEqual(r.map(c=>c.id),[other]);assert.equal(r.discoveryError,true)
})
