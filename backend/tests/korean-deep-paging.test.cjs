const {test}=require('node:test'),assert=require('node:assert/strict')
function provider(){delete require.cache[require.resolve('../lib/korean-live-provider')];return require('../lib/korean-live-provider')}
const id=n=>'KT'+String(n).padStart(9,'0'),file='SV/SV2a/SV2a_025.png'
function mockSource(t,numbers,onDetail){
 const calls={pages:[],details:[]}
 t.mock.method(global,'fetch',async(url,opts)=>{
  if(String(url).endsWith('/v2/ajax2_dev2')){
   const page=Number(opts.body.get('limit'));calls.pages.push(page)
   const entries=numbers.slice(page*30,page*30+30).map((n,i)=>[i+1,{CardNum:id(n),feature_image:'wmimages/'+file+'?w=400'}]);return Response.json({status:true,count:entries.length,limit:page+1,result:Object.fromEntries(entries)})
  }
  const n=Number(String(url).split('/').at(-1).slice(2));calls.details.push(n);const printed=await onDetail?.(n,opts.signal)||'025/165'
  return new Response(`<span class="card-hp title">카드 ${n}</span><span class="p_num">${printed}</span><img src="/public-assets/home/data/cards.image_www/data/wmimages/${file}?w=512" class="feature_image">`,{headers:{'content-type':'text/html'}})
 });return calls
}

test('a time slice resumes the same deep offset without dropping filtered or duplicate rows',async t=>{
 const {searchKorean}=provider(),clock=AbortSignal.timeout.bind(AbortSignal);let budget,interrupt=true
 t.mock.method(AbortSignal,'timeout',ms=>ms===9000?(budget=new AbortController()).signal:clock(ms))
 const calls=mockSource(t,[1,2,2,3,4,5,6,7,8],async n=>{if(n===5&&interrupt){interrupt=false;budget?.abort(new DOMException('scan budget','TimeoutError'))}if(n===1)return 'GRA'})
 const query={q:'025',offset:3,limit:2,deferDetails:true},first=await searchKorean(query)
 assert.equal(first.pending,true);assert(first.scanned>=2);assert.equal(first.length,0)
 const next=await searchKorean(query);assert(!next.pending);assert.deepEqual(next.map(c=>c.id),[id(5),id(6)]);assert.equal(calls.details.filter(n=>n===1).length,1);assert.equal(calls.details.filter(n=>n===2).length,1)
})

test('a deep page reuses its validated prefix after the small detail cache has evicted early entries',async t=>{
 const {searchKorean}=provider(),calls=mockSource(t,Array.from({length:165},(_,i)=>i+1)),query={q:'025',deferDetails:true}
 const first=await searchKorean({...query,limit:139});assert.equal(first.length,139);const before=calls.details.length
 const next=await searchKorean({...query,offset:139,limit:8});assert.deepEqual(next.map(c=>c.id),Array.from({length:8},(_,i)=>id(140+i)));assert.equal(calls.details.length-before,8)
})

test('caller cancellation and upstream faults are not search progress; retry keeps the failed row',async t=>{
 const {searchKorean}=provider(),controller=new AbortController();let attempt=0
 const calls=mockSource(t,[1,2,3,4],async n=>{if(n!==3)return;if(attempt++===0)throw Error('source is down');if(attempt===2)controller.abort()})
 const query={q:'025',limit:4,deferDetails:true};await assert.rejects(searchKorean(query),/source is down/);await assert.rejects(searchKorean({...query,signal:controller.signal}),{name:'AbortError'})
 const done=await searchKorean(query);assert.deepEqual(done.map(c=>c.id),[1,2,3,4].map(id));assert.equal(calls.details.filter(n=>n===1).length,1)
})

test('simultaneous callers use at most two official details and one scan of a shared query',async t=>{
 const {searchKorean}=provider();let active=0,peak=0
 const calls=mockSource(t,[1,2,3,4,5,6],async()=>{peak=Math.max(peak,++active);await new Promise(resolve=>setImmediate(resolve));active--})
 const [a,b]=await Promise.all([searchKorean({q:'025',limit:4}),searchKorean({q:'025',limit:6})]);assert.deepEqual(a.map(c=>c.id),[1,2,3,4].map(id));assert.deepEqual(b.map(c=>c.id),[1,2,3,4,5,6].map(id));assert.equal(peak,2);assert.deepEqual(calls.pages,[0]);assert.equal(calls.details.length,6)
})

test('an aborted waiter cannot cancel the owner and an independent query shares the two detail slots',async t=>{
 const {searchKorean}=provider(),controller=new AbortController();let release,enter,active=0,peak=0
 const gate=new Promise(r=>{release=r}),started=new Promise(r=>{enter=r})
 mockSource(t,[1,2,3,4],async()=>{peak=Math.max(peak,++active);enter();await gate;await new Promise(r=>setImmediate(r));active--})
 const owner=searchKorean({q:'025',limit:4});await started
 const waiter=searchKorean({q:'025',limit:4,signal:controller.signal}),independent=searchKorean({q:'025/165',limit:4})
 controller.abort();try{await assert.rejects(waiter,{name:'AbortError'})}finally{release()}
 const pages=await Promise.all([owner,independent]);for(const cards of pages)assert.deepEqual(cards.map(c=>c.id),[1,2,3,4].map(id));assert.equal(peak,2)
})

test('a different denominator is not served from another query and an expired scan rediscovers the list',async t=>{
 const {searchKorean}=provider(),nums=[1,2],calls=mockSource(t,nums),start=Date.now();let now=start;t.mock.method(Date,'now',()=>now)
 assert.equal((await searchKorean({q:'025/165'})).length,2);assert.deepEqual(await searchKorean({q:'025/190'}),[]);nums.splice(0,2,3);now+=45001
 assert.deepEqual((await searchKorean({q:'025/165'})).map(c=>c.id),[id(3)]);assert.deepEqual(calls.pages,[0,0,0])
})

test('official legacy plus folders and confirmed file/print differences retain printed 025',async t=>{
 const rows=[['BS2018011025','SM/SM4+/SM4plus_025.png','025/114'],['BS2018013078','SM/SM8A/SM8a_078.png','025/052'],['BS2017007088','SM/SM2+/SM2plus_088.png','025/049'],['BS2017003079','SM/SM1+/SM1plus_079.png','025/051']]
 t.mock.method(global,'fetch',async(url,opts)=>{
  if(String(url).endsWith('/v2/ajax2_dev2')){assert.equal(opts.body.get('search_text'),'025/');return Response.json({status:true,count:rows.length,limit:1,result:Object.fromEntries(rows.map(([CardNum,path],i)=>[i+1,{CardNum,feature_image:'wmimages/'+path+'?w=400'}]))})}
  const [,path,print]=rows.find(([key])=>String(url).endsWith('/'+key));return new Response(`<span class="card-hp title">구판 카드</span><span class="p_num">${print}</span><img src="/public-assets/home/data/cards.image_www/data/wmimages/${path.replace('+','%2B')}?w=512" class="feature_image">`,{headers:{'content-type':'text/html'}})
 })
 const cards=await provider().searchKorean({q:'025'});assert.deepEqual(cards.map(c=>[c.id,c.localId+'/'+c.printedDenominator]),rows.map(([key,,print])=>[key,print]));assert(cards.every((c,i)=>new URL(c.image).pathname.endsWith('/'+rows[i][1])))
})

test('the plus escape cannot authorize another path separator, host or unconfirmed printed identity',async t=>{
 let path;const key='BS2017007088',prefix='https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/'
 let printed='025/049';t.mock.method(global,'fetch',async url=>String(url).endsWith('/v2/ajax2_dev2')?Response.json({status:true,count:1,limit:1,result:{1:{CardNum:key,feature_image:'wmimages/SM/SM2+/SM2plus_088.png?w=400'}}}):new Response(`<span class="card-hp title">구판 카드</span><span class="p_num">${printed}</span><img src="${path}?w=512" class="feature_image">`,{headers:{'content-type':'text/html'}}))
 for(path of [prefix+'SM/SM2%2F/SM2plus_088.png',prefix.replace('pokemoncard.co.kr','example.com')+'SM/SM2%2B/SM2plus_088.png',prefix+'SM/SM2%2B/SM2plus_089.png',prefix+'SM/SM1%2B/SM2plus_088.png',prefix+'SV/SM2%2B/SM2plus_088.png'])await assert.rejects(provider().getKorean(key))
 path=prefix+'SM/SM2%2B/SM2plus_088.png';printed='026/049';const changed=provider();assert.equal((await changed.getKorean(key)).localId,'026');assert.deepEqual(await changed.searchKorean({q:'025'}),[])
 printed='025/049';for(const other of ['BS2017007089','BS2020007088'])await assert.rejects(provider().getKorean(other));printed='025/M-P';await assert.rejects(provider().getKorean(key))
})

function promoDetail(path,printed,name='피카츄'){
 return new Response(`<span class="card-hp title">${name}</span><span class="p_num">${printed}</span><img src="/public-assets/home/data/cards.image_www/data/wmimages/${path}?w=512" class="feature_image">`,{headers:{'content-type':'text/html'}})
}
test('SM-P search preserves separate source, image and printed numbers for official promos',async t=>{
 const rows=[['SMP0000000093','087','069','피카츄'],['SMP0000000070','066','049','지우의 피카츄'],['SMP0000000058','056','041','지우의 피카츄']]
 t.mock.method(global,'fetch',async url=>{
  if(String(url).endsWith('/v2/ajax2_dev2'))return Response.json({status:true,count:rows.length,limit:1,result:Object.fromEntries(rows.map(([CardNum,file],i)=>[i+1,{CardNum,feature_image:`wmimages/SM/PROMO/SMP_${file}.png?w=400` }]))})
  const [,file,printed,name]=rows.find(([key])=>String(url).endsWith('/'+key));return promoDetail(`SM/PROMO/SMP_${file}.png`,printed+'/SM-P',name)
 })
 const korean=provider();const names=await korean.searchKorean({q:'피카츄'});assert.deepEqual(names.map(c=>[c.id,c.localId,c.printedDenominator]),rows.map(([key,,n])=>[key,n,'SM-P']))
 const number=await korean.searchKorean({q:'069/SM-P'});assert.deepEqual(number.map(c=>c.id),[rows[0][0]]);assert.equal(number[0].set.cardCount.official,null)
})

test('SM-P print differences require the official identifier, image folder, printed fraction and matching search reference',async t=>{
 const good='SM/PROMO/SMP_087.png',key='SMP0000000093';let image=good,printed='069/SM-P'
 t.mock.method(global,'fetch',async url=>String(url).endsWith('/v2/ajax2_dev2')?Response.json({status:true,count:1,limit:1,result:{1:{CardNum:key,feature_image:'wmimages/SM/PROMO/SMP_088.png?w=400'}}}):promoDetail(image,printed))
 await assert.rejects(provider().searchKorean({q:'피카츄'}));await assert.rejects(provider().getKorean('SVP0000000093'))
 for(image of ['SM/SMP/SMP_087.png','SM/PROMO/MP_087.png','SV/PROMO/SMP_087.png'])await assert.rejects(provider().getKorean(key))
 image=good;for(printed of ['069/SV-P','069/099','69/SM-P'])await assert.rejects(provider().getKorean(key))
})
