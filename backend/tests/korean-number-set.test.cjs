const {test}=require('node:test'),assert=require('node:assert/strict')
function fresh(){delete require.cache[require.resolve('../lib/korean-live-provider')];return require('../lib/korean-live-provider')}
function row(id,file){return {CardNum:id,feature_image:'wmimages/'+file+'?w=400'}}
function html(name,printed,file,product='검증제품'){return new Response('<span class="card-hp title">'+name+'</span><span class="p_num">'+printed+'<span id="no_wrap_by_admin"></span></span><img src="/public-assets/home/data/cards.image_www/data/wmimages/'+file+'?w=512" class="feature_image"><a class="search_href">'+product+'</a>',{headers:{'content-type':'text/html'}})}
function page(rows,next=1){return new Response(JSON.stringify({status:true,count:rows.length,limit:next,result:Object.fromEntries(rows.map((r,i)=>[i+1,r]))}),{headers:{'content-type':'text/html'}})}
const pika=row('BS2023014025','SV/SV2a/SV2a_025.png'),mirror=row('BS2023014025m','SV/SV2a/SV2a_025_m.png'),wrong=row('BS2024001025','SV/SV4a/SV4a_025.png'),energy=row('BS2023002025','SV/SVA/SVAM_025.png')
function details(url){const id=String(url).split('/').at(-1);if(id===pika.CardNum)return html('피카츄','025/165','SV/SV2a/SV2a_025.png','스칼렛&바이올렛 강화 확장팩 「포켓몬 카드 151」');if(id===mirror.CardNum)return html('피카츄','025/165','SV/SV2a/SV2a_025_m.png','스칼렛&바이올렛 강화 확장팩 「포켓몬 카드 151」');if(id===wrong.CardNum)return html('검증카드','025/190','SV/SV4a/SV4a_025.png','스칼렛&바이올렛 하이클래스팩 「샤이니트레저 ex」');if(id===energy.CardNum)return html('기본 격투 에너지','FIG','SV/SVA/SVAM_025.png','스칼렛&바이올렛 스타터 세트 ex 「나오하&루카리오 ex」');throw Error('unexpected detail '+id)}

test('a set outside the old references is fetched live and filtered by its actual image set code',async t=>{
 let requests=0;t.mock.method(global,'fetch',async(url,options)=>{if(String(url).endsWith('/v2/ajax2_dev2')){requests++;assert.equal(options.body.get('search_params'),'all');assert.equal(options.body.get('search_text').toUpperCase(),'SV2A');return page([pika,mirror,wrong])}return details(url)})
 const cards=await fresh().searchKorean({q:'sv2a'});assert.deepEqual(cards.map(c=>c.id),[pika.CardNum,mirror.CardNum]);assert(cards.every(c=>c.set.id==='SV2a'));assert.equal(requests,1)
})

test('short printed fractions query the canonical full numerator and enforce the real denominator',async t=>{
 t.mock.method(global,'fetch',async(url,options)=>{if(String(url).endsWith('/v2/ajax2_dev2')){assert.equal(options.body.get('search_params'),'all');assert.equal(options.body.get('search_text'),'025/165');return page([pika,mirror,wrong,energy])}return details(url)})
 const cards=await fresh().searchKorean({q:'25/165'});assert.deepEqual(cards.map(c=>c.id),[pika.CardNum,mirror.CardNum]);assert(cards.every(c=>c.printedDenominator==='165'))
})

test('bare collector numbers use slash search and exclude a numeric energy filename with a symbolic printed marker',async t=>{
 t.mock.method(global,'fetch',async(url,options)=>{if(String(url).endsWith('/v2/ajax2_dev2')){assert.equal(options.body.get('search_text'),'025/');return page([energy,pika,mirror])}return details(url)})
 const cards=await fresh().searchKorean({q:'025',offset:1,limit:1});assert.deepEqual(cards.map(c=>c.id),[mirror.CardNum]);assert.equal(cards[0].localId,'025')
})

test('combined set and number queries retain mirror printings and reject another set with the same number',async t=>{
 t.mock.method(global,'fetch',async(url,options)=>String(url).endsWith('/v2/ajax2_dev2')?page([wrong,pika,mirror]):details(url))
 for(const q of ['SV2a 025','SV2a-025','SV2a 025/165']){const cards=await fresh().searchKorean({q});assert.deepEqual(cards.map(c=>c.id),[pika.CardNum,mirror.CardNum],q)}
})

test('promotional denominators are validated as printed text rather than invented set counts',async t=>{
 t.mock.method(global,'fetch',async(url,options)=>{if(String(url).endsWith('/v2/ajax2_dev2')){assert.equal(options.body.get('search_text'),'085/M-P');return page([row('MP000000058','MEGA/M-P/M-P_085.png')])}return html('피카츄 ex','085/M-P','MEGA/M-P/M-P_085.png','검증 프로모')})
 const cards=await fresh().searchKorean({q:'085/M-P'});assert.equal(cards.length,1);assert.equal(cards[0].printedDenominator,'M-P');assert.equal(cards[0].set.cardCount.official,null)
})

test('set searches preserve symbolic energy print markers without relabeling them from file numbers',async t=>{
 t.mock.method(global,'fetch',async url=>String(url).endsWith('/v2/ajax2_dev2')?page([energy]):details(url))
 const cards=await fresh().searchKorean({q:'SVAM'});assert.equal(cards.length,1);assert.equal(cards[0].localId,'FIG');assert.equal(cards[0].printedDenominator,null)
})

test('Korean product names fall back to official all-field discovery and verify the real product name',async t=>{
 const params=[];t.mock.method(global,'fetch',async(url,options)=>{if(String(url).endsWith('/v2/ajax2_dev2')){const kind=options.body.get('search_params');params.push(kind);return kind==='cardname'?page([]):page([wrong,pika])}return details(url)})
 const cards=await fresh().searchKorean({q:'샤이니트레저 ex'});assert.deepEqual(cards.map(c=>c.id),[wrong.CardNum]);assert.deepEqual(params,['cardname','all'])
})

test('a failed new set search cannot silently fall back to the old finite card list',async t=>{
 t.mock.method(global,'fetch',async()=>new Response('접근불가',{headers:{'content-type':'text/html'}}))
 await assert.rejects(fresh().searchKorean({q:'SVAM'}))
})

test('the shared query matcher accepts the exact set, number and denominator and rejects each mismatch',()=>{
 const {parseKoreanQuery,matchesKoreanQuery}=fresh();const q=parseKoreanQuery('SV2a 025/165');const card={name:'피카츄',number:'025',setCode:'SV2a',setName:'포켓몬 카드 151',setTotal:165,printedDenominator:'165'}
 assert(matchesKoreanQuery(card,q));for(const changes of [{number:'125'},{setCode:'SV4a'},{printedDenominator:'172'},{number:'FIG'}])assert.equal(matchesKoreanQuery({...card,...changes},q),false)
})


test('official grass energy is retained as GRA for its set but excluded from numeric 024 results',async t=>{
 const grass=row('BS2023002024','SV/SVA/SVAM_024.png')
 t.mock.method(global,'fetch',async url=>String(url).endsWith('/v2/ajax2_dev2')?page([grass]):html('기본 풀 에너지','GRA','SV/SVA/SVAM_024.png','스칼렛&바이올렛 스타터 세트 ex 「나오하&루카리오 ex」'))
 const cards=await fresh().searchKorean({q:'SVAM'});assert.equal(cards.length,1);assert.equal(cards[0].id,grass.CardNum);assert.equal(cards[0].localId,'GRA');assert.equal(cards[0].printedDenominator,null)
 assert.deepEqual(await fresh().searchKorean({q:'024'}),[])
})
