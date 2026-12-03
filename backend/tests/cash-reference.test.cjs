const test=require('node:test'),a=require('node:assert/strict')
let m={};try{m=require('../lib/cash-reference')}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e}
const map={key:'pokemon-korea:ko:BS2026002061',sourceId:'m3-61',name:'나옹ex',setCode:'M3',number:'61',total:80,rarity:'RR',finish:'standard'}
const c={id:'m3-61',game:'pokemon',series:'M3',name:'나옹ex',card_number:'61',rarity:'RR',base_price:400,boosted_price:900,min_grade_required:null,suspended:false,buy_limit:null}
test('parse public flight catalog, fail closed on missing',()=>{a.equal(typeof m.parseCatalog,'function');a.deepEqual(m.parseCatalog('<script>self.__next_f.push('+JSON.stringify([1,'1:'+JSON.stringify({allCards:[c],totalByCode:{M3:80}})])+')</script>').cards,[c]);a.throws(()=>m.parseCatalog('<html>login</html>'))})
test('cash only, never boosted/credit',()=>{a.equal(typeof m.buildCashRows,'function');const r=m.buildCashRows({cards:[c],totals:{M3:80}},[c],[map],100000);a.equal(r.length,1);a.equal(r[0].amountMinor,400);a.equal(r[0].condition,'inspection_pending')})
test('wrong identity, variants, condition, stock and suspension fail closed',()=>{for(const bad of [{series:'M2'},{name:'뮤츠ex'},{card_number:'62'},{rarity:'SAR'},{id:'m3-61-mirror'},{min_grade_required:'NM'},{suspended:true},{base_price:0},{base_price:1.1},{remaining:0},{remaining:'3'},{buy_limit:1}])a.equal(m.buildCashRows({cards:[c],totals:{M3:80}},[{...c,...bad}],[map],100000).length,0,JSON.stringify(bad));a.equal(m.buildCashRows({cards:[c],totals:{M3:81}},[c],[map],100000).length,0)})
test('duplicates reject full snapshot',()=>{a.throws(()=>m.buildCashRows({cards:[c,c],totals:{M3:80}},[c],[map],100000));a.throws(()=>m.buildCashRows({cards:[c],totals:{M3:80}},[c,c],[map],100000))})
test('read fast raw Korean only and TTL/future guards',async()=>{let calls=0;const pool={execute:async()=>{calls++;return [[{source_card_id:'m3-61',currency:'KRW',amount_minor:400,source_url:'https://buy.trainers.kr/series/M3',observed_at:new Date(100000),metadata:{condition:'inspection_pending',priceBasis:'base_cash_before_inspection',finish:'standard',name:map.name,setCode:map.setCode,number:map.number,total:map.total}}]]}};for(const p of [{key:map.key,grade:'PSA 10'},{key:'tcgdex:en:x',grade:'raw',country:'KR'},{key:map.key,grade:'raw',country:'GB'},{key:map.key,grade:'raw',country:'US'}])a.deepEqual(await m.cashReferences(p,{pool,enabled:true,now:100000}),[]);a.equal(calls,0);a.equal((await m.cashReferences({key:map.key,grade:'raw',country:'KR'},{pool,enabled:true,now:100000}))[0].amountMinor,400);for(const now of [0,100000+49*3600000])a.deepEqual(await m.cashReferences({key:map.key,grade:'raw',country:'KR'},{pool,enabled:true,now}),[])})
test('atomic replacement repeatable and rollback on insert failure',async()=>{for(const fail of [false,true]){const log=[];const c={beginTransaction:async()=>log.push('begin'),execute:async q=>{log.push(q);if(q.startsWith('INSERT')&&fail)throw Error('insert');return [[]]},commit:async()=>log.push('commit'),rollback:async()=>log.push('rollback'),release:()=>log.push('release')};const run=()=>m.replaceCashRows([{key:map.key,sourceId:map.sourceId,currency:'KRW',amountMinor:400,url:'https://buy.trainers.kr/series/M3',observedAt:new Date(100000).toISOString(),metadata:{}}],{getConnection:async()=>c});if(fail){await a.rejects(run());a.ok(log.includes('rollback'));a.ok(!log.includes('commit'))}else{await run();await run();a.equal(log.filter(x=>x==='commit').length,2)}a.equal(log.at(-1),'release')}})

test('partial public catalog over1000 missing one mapped ID preserves prior rows without any price requests',async()=>{
 const mappings=require('../lib/trainers-cash-reference-map.json')
 const cards=mappings.slice(1).map(x=>({id:x.sourceId,game:'pokemon',series:x.setCode,name:x.name,card_number:x.number,rarity:x.rarity,base_price:400,min_grade_required:null,suspended:false,buy_limit:null}))
 a.ok(cards.length>1000)
 const totals=Object.fromEntries(mappings.map(x=>[x.setCode,x.total]))
 const html='<script>self.__next_f.push('+JSON.stringify([1,'1:'+JSON.stringify({allCards:cards,totalByCode:totals})])+')</script>'
 let requests=0,writes=0
 const connection={beginTransaction:async()=>{},execute:async q=>{if(q.startsWith('DELETE')||q.startsWith('INSERT'))writes++;return [[]]},commit:async()=>{},rollback:async()=>{},release:()=>{}}
 const fetchBounded=async(url,options)=>{
  requests++
  if(!url.includes('/api/'))return {bytes:Buffer.from(html)}
  const ids=JSON.parse(options.body).ids
  return {bytes:Buffer.from(JSON.stringify({cards:cards.filter(x=>ids.includes(x.id))}))}
 }
 await a.rejects(()=>m.refreshCashReferences(Date.now(),{pool:{getConnection:async()=>connection},enabled:true,fetchBounded,sleep:async()=>{}}),/Incomplete Trainers catalog/)
 a.equal(requests,1);a.equal(writes,0)
})
