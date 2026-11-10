const {test}=require('node:test'),assert=require('node:assert/strict')
const {searchKorean,getKorean}=require('../lib/korean-live-provider')
test('official Korean detail is fetched and validated instead of serving a stored catalog payload',async t=>{
 const urls=[];t.mock.method(global,'fetch',async url=>{urls.push(url);if(String(url).endsWith('/v2/ajax2_dev2'))return officialPage([{CardNum:'BS2023002004',feature_image:'wmimages/SV/SVA/SVAM_004.png?w=400'}]);return new Response('<span class="card-hp title">나오하</span><span class="p_num">004/023</span><img src="/public-assets/home/data/cards.image_www/data/wmimages/SV/SVA/SVAM_004.png?w=512" class="feature_image">',{headers:{'Content-Type':'text/html'}})})
 const rows=await searchKorean({q:'나오하',number:'004'});assert.equal(rows.length,1);assert.equal(rows[0].id,'BS2023002004');assert.equal(urls.length,2);assert(urls[1].endsWith('/BS2023002004'));assert.equal(rows[0].set.cardCount.official,23)
 await assert.rejects(getKorean('../../etc/passwd'),{status:404});assert.equal(urls.length,2)
})

test('official set discovery requests a bounded live page and defers visible detail checks',async t=>{
 const upstream=t.mock.method(global,'fetch',async(url,options)=>{assert(String(url).endsWith('/v2/ajax2_dev2'));assert.equal(options.body.get('search_params'),'all');assert.equal(options.body.get('search_text'),'SVAM');return officialPage(Array.from({length:30},(_,i)=>({CardNum:'BS2023002'+String(i+1).padStart(3,'0'),feature_image:'wmimages/SV/SVA/SVAM_'+String(i+1).padStart(3,'0')+'.png?w=400'})))})
 const rows=await searchKorean({q:'SVAM',limit:24,deferDetails:true});assert.equal(rows.length,24);assert(rows.every(r=>r.discoveryOnly&&r.image&&r.query.kind==='set'));assert.equal(upstream.mock.callCount(),1)
})

function freshKorean(){delete require.cache[require.resolve('../lib/korean-live-provider')];return require('../lib/korean-live-provider')}
function officialHtml(name='피카츄',number='017/103',file='MEGA/M6a/M6a_017.png'){
 return '<span class="card-hp title">'+name+'</span><span class="p_num">'+number+'<span id="no_wrap_by_admin"></span></span><img src="/public-assets/home/data/cards.image_www/data/wmimages/'+file+'?w=512" class="feature_image">'
}
function officialPage(rows,next=1){return new Response(JSON.stringify({status:true,count:rows.length,limit:next,msg:'',result:Object.fromEntries(rows.map((x,i)=>[i+1,x]))}),{headers:{'content-type':'text/html; charset=UTF-8'}})}

test('official PNG listing resolves the same Meowth printing in WebP detail',async t=>{
 t.mock.method(global,'fetch',async url=>String(url).endsWith('/v2/ajax2_dev2')?officialPage([{CardNum:'BS2026002061',feature_image:'wmimages/MEGA/M3/M3_061.png?w=400'}]):new Response(officialHtml('나옹 ex','061/080','MEGA/M3/M3_061.webp'),{headers:{'content-type':'text/html'}}))
 const rows=await freshKorean().searchKorean({q:'M3 061/080',limit:1});assert.equal(rows.length,1);assert.equal(rows[0].name,'나옹 ex');assert.match(rows[0].image,/M3_061\.webp/)
})

test('WebP rendition cannot replace a different official printing',async t=>{
 t.mock.method(global,'fetch',async url=>String(url).endsWith('/v2/ajax2_dev2')?officialPage([{CardNum:'BS2026002061',feature_image:'wmimages/MEGA/M3/M3_061.png?w=400'}]):new Response(officialHtml('나옹 ex','061/080','MEGA/OTHER/M3_061.webp'),{headers:{'content-type':'text/html'}}))
 await assert.rejects(freshKorean().searchKorean({q:'M3 061/080',limit:1}))
})

test('official rendition equality preserves origin, directory and variant identity',()=>{
 const {sameOfficialImage}=freshKorean(),base='https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/MEGA/M3/M3_061'
 assert.equal(sameOfficialImage(base+'.png?w=400',base+'.webp?w=512'),true)
 assert.equal(sameOfficialImage(base+'.png',base+'m.webp'),false)
 assert.equal(sameOfficialImage(base+'.png',base+'.jpg'),false)
 assert.throws(()=>sameOfficialImage(base+'.png',base.replace('pokemoncard.co.kr','evil.invalid')+'.webp'))
})

test('Korean names outside the curated references use the public name search and real detail',async t=>{
 const calls=[];t.mock.method(global,'fetch',async(url,options)=>{
  calls.push(String(url))
  if(String(url).endsWith('/v2/ajax2_dev2')){
   assert.equal(options.method,'POST');const headers=new Headers(options.headers);assert.equal(headers.get('x-requested-with'),'XMLHttpRequest');assert.equal(headers.get('origin'),'https://pokemoncard.co.kr');assert.equal(headers.get('referer'),'https://pokemoncard.co.kr/cards')
   assert.equal(options.body.get('action'),'search_text_cards');assert.equal(options.body.get('search_params'),'cardname');assert.equal(options.body.get('search_text'),'피카츄');assert.equal(options.body.get('limit'),'0')
   return officialPage([{CardNum:'BS2026006017',feature_image:'wmimages/MEGA/M6a/M6a_017.png?w=400'}])
  }
  assert.equal(String(url),'https://pokemoncard.co.kr/cards/detail/BS2026006017');return new Response(officialHtml(),{headers:{'content-type':'text/html'}})
 })
 const rows=await freshKorean().searchKorean({q:'피카츄',limit:24});assert.equal(rows.length,1);assert.equal(rows[0].name,'피카츄');assert.equal(rows[0].id,'BS2026006017');assert.equal(rows[0].set.id,'M6a');assert.equal(rows[0].localId,'017');assert.equal(rows[0].set.cardCount.official,103);assert.equal(calls.length,2)
})

test('official promo identities preserve printed numbers and never invent a numeric set total',async t=>{
 t.mock.method(global,'fetch',async()=>new Response(officialHtml('피카츄 ex','085/M-P','MEGA/M-P/M-P_085.png'),{headers:{'content-type':'text/html'}}))
 const card=await freshKorean().getKorean('MP000000058');assert.equal(card.name,'피카츄 ex');assert.equal(card.set.id,'M-P');assert.equal(card.localId,'085');assert.equal(card.set.cardCount.official,null)
})

test('unknown names have a real empty upstream result rather than a fabricated reference',async t=>{
 let calls=0;t.mock.method(global,'fetch',async()=>{calls++;return new Response(JSON.stringify({status:true,count:0,limit:1,result:[]}),{headers:{'content-type':'text/html'}})})
 assert.equal((await freshKorean().searchKorean({q:'없는카드세계',limit:24})).length,0);assert.equal(calls,2)
})

test('official offset skips prior page details and returns stable next-page identities',async t=>{
 const calls=[];t.mock.method(global,'fetch',async(url,options)=>{
  if(String(url).endsWith('/v2/ajax2_dev2')){
   const page=Number(options.body.get('limit'));assert(page<=1);calls.push('page'+page)
   return officialPage(Array.from({length:30},(_,i)=>({CardNum:'BS2026006'+String(page*30+i+1).padStart(3,'0'),feature_image:'wmimages/MEGA/M6a/M6a_'+String(page*30+i+1).padStart(3,'0')+'.png?w=400'})),page+1)
  }
  const number=String(url).slice(-3);calls.push(number);return new Response(officialHtml('피카츄',number+'/103','MEGA/M6a/M6a_'+number+'.png'),{headers:{'content-type':'text/html'}})
 })
 const rows=await freshKorean().searchKorean({q:'피카츄',limit:2,offset:30});assert.deepEqual(rows.map(x=>x.id),['BS2026006031','BS2026006032']);assert.equal(calls.filter(x=>!x.startsWith('page')).length,2)
})

test('untrusted official listing rows cannot select another image host or make a request outside the provider',async t=>{
 let calls=0;t.mock.method(global,'fetch',async()=>{calls++;return officialPage([{CardNum:'../../private',feature_image:'https://evil.invalid/image.png'}])})
 await assert.rejects(freshKorean().searchKorean({q:'피카츄'}));assert.equal(calls,1)
})

test('official search failure is an error and an aborted request never starts upstream work',async t=>{
 const request=t.mock.method(global,'fetch',async()=>new Response('접근불가',{headers:{'content-type':'text/html'}}));await assert.rejects(freshKorean().searchKorean({q:'피카츄'}));const controller=new AbortController();controller.abort();const before=request.mock.callCount();await assert.rejects(freshKorean().searchKorean({q:'피카츄',signal:controller.signal}),{name:'AbortError'});assert.equal(request.mock.callCount(),before)
})


test('a detail cannot replace the printing image selected by the official search',async t=>{
 t.mock.method(global,'fetch',async url=>String(url).endsWith('/v2/ajax2_dev2')?officialPage([{CardNum:'BS2026006017',feature_image:'wmimages/MEGA/M6a/M6a_017.png?w=400'}]):new Response(officialHtml('피카츄','018/103','MEGA/M6a/M6a_018.png'),{headers:{'content-type':'text/html'}}))
 await assert.rejects(freshKorean().searchKorean({q:'피카츄'}))
})

test('official numeric OCR filtering selects the same named printing without inventing a promo denominator',async t=>{
 t.mock.method(global,'fetch',async url=>String(url).endsWith('/v2/ajax2_dev2')?officialPage([{CardNum:'BS2026006017',feature_image:'wmimages/MEGA/M6a/M6a_017.png?w=400'},{CardNum:'BS2026006018',feature_image:'wmimages/MEGA/M6a/M6a_018.png?w=400'}]):new Response(officialHtml('피카츄',String(url).slice(-3)+'/103','MEGA/M6a/M6a_'+String(url).slice(-3)+'.png'),{headers:{'content-type':'text/html'}}))
 const rows=await freshKorean().searchKorean({q:'피카츄',number:'018'});assert.equal(rows.length,1);assert.equal(rows[0].id,'BS2026006018')
})


test('official mirror and promotional source variants keep their identities while trimming source whitespace',async t=>{
 const rows=[{CardNum:'BS2024001055',feature_image:'wmimages/SV/SV4a/SV4a_055.png?w=400'},{CardNum:'BS2024001055m',feature_image:'wmimages/SV/SV4a/SV4a_055m.png?w=400'},{CardNum:'SVP000000126 ',feature_image:'wmimages/SV/SV-P/SV-P_126.png?w=400'},{CardNum:'BS2024006026',feature_image:'wmimages/SV/SVI/SVI_018_P.png?w=400'}]
 t.mock.method(global,'fetch',async url=>{
  if(String(url).endsWith('/v2/ajax2_dev2'))return officialPage(rows)
  const id=String(url).split('/').at(-1),row=rows.find(x=>x.CardNum.trim()===id),file=row.feature_image.replace('wmimages/','').split('?')[0],num=id.startsWith('SVP')?'126/SV-P':id.endsWith('026')?'018/066':'055/190'
  return new Response(officialHtml('피카츄',num,file),{headers:{'content-type':'text/html'}})
 })
 const cards=await freshKorean().searchKorean({q:'피카츄'});assert.deepEqual(cards.map(c=>c.id),['BS2024001055','BS2024001055m','SVP000000126','BS2024006026']);assert.equal(cards[3].localId,'018')
})

test('an official discovery outage retains a verified known-name detail with an explicit partial marker',async t=>{
 t.mock.method(global,'fetch',async url=>String(url).endsWith('/v2/ajax2_dev2')?new Response('접근불가',{headers:{'content-type':'text/html'}}):new Response(officialHtml('나오하','004/023','SV/SVA/SVAM_004.png'),{headers:{'content-type':'text/html'}}))
 const cards=await freshKorean().searchKorean({q:'나오하'});assert.equal(cards.length,1);assert.equal(cards[0].id,'BS2023002004');assert.equal(cards[0].discoveryError,true)
})
