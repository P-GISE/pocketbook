const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const p=require('node:path').join(__dirname,'../../scripts/market/pokewallet-collect.cjs')
const api=fs.existsSync(p)?require(p):{}
test('rolling quota reservations survive restart and never exceed free safety limits',()=>{
 assert.equal(typeof api.reserveQuota,'function')
 const now=Date.parse('2026-12-01T12:00:00Z');let state={reservations:[]}
 for(let i=0;i<90;i++){state=api.reserveQuota(JSON.parse(JSON.stringify(state)),now);assert.ok(state)}
 assert.equal(api.reserveQuota(state,now),null)
 assert.ok(api.reserveQuota(state,now+3600001))
 assert.equal(api.reserveQuota({reservations:Array(900).fill(now-3600001)},now),null)
 assert.equal(api.reserveQuota({reservations:[],blocked_until:new Date(now+1).toISOString()},now),null)
})
test('client allows only fixed origin free endpoints and rejects translation',()=>{
 assert.equal(typeof api.freeUrl,'function')
 for(const p of ['/prices','/cards/x/history','/sets/x/analytics','https://evil.example/sets','/search?lang=ko','/sets/x?limit=201','/cards/../prices'])assert.throws(()=>api.freeUrl(p))
 assert.equal(api.freeUrl('/sets/sv1?page=1&limit=200').origin,'https://api.pokewallet.io')
})
test('request reservation is durable before HTTP, failure consumes quota and keeps cursor',async()=>{
 let state={reservations:[],cursor:{index:2,page:3}},blocked=false
 const connection={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},execute:async(sql,args)=>{
  if(sql.startsWith('SELECT'))return [[state]]
  if(sql.includes('SET reservations='))state={...state,reservations:JSON.parse(args[0])}
  if(sql.includes('blocked_until=')){blocked=true;state.blocked_until=args[0]}
  return [{affectedRows:1}]
 }}
 const result=await api.requestPage(connection,'/sets','test-only-key',async()=>{
  assert.equal(state.reservations.length,1)
  return new Response('',{status:401})
 })
 assert.equal(result,null);assert.equal(state.reservations.length,1);assert.equal(blocked,true)
 assert.deepEqual(state.cursor,{index:2,page:3})
 assert.equal(await api.requestPage(connection,'/sets','test-only-key',()=>{throw Error('must not request')}),null)
})
test('upstream day remaining header blocks further requests despite local quota',async()=>{
 let state={reservations:[]}
 const connection={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},execute:async(sql,args)=>{
  if(sql.startsWith('SELECT'))return [[state]]
  if(sql.includes('SET reservations='))state.reservations=JSON.parse(args[0])
  if(sql.includes('blocked_until='))state.blocked_until=args[0]
  return [{affectedRows:1}]
 }}
 await api.requestPage(connection,'/sets','test-only-key',async()=>new Response('{"success":true,"data":[],"total":0}',{headers:{'content-type':'application/json','X-RateLimit-Remaining-Day':'0'}}))
 assert.ok(Date.parse(state.blocked_until)>Date.now()+23*3600000)
})
test('incomplete or repeated page rejects before any snapshot write',()=>{
 const cursor={sets:[{set_id:'1',name:'Base',language:'eng'}],index:0,page:1}
 const data={success:true,set:{...cursor.sets[0],total_cards:2},cards:[{id:'a'},{id:'b'}]}
 assert.equal(api.validateSetPage(data,cursor).next.index,1)
 for(const bad of [{...data,cards:[{id:'a'}]},{...data,cards:[{id:'a'},{id:'a'}]},{...data,set:{...data.set,language:'kor'}}])assert.throws(()=>api.validateSetPage(bad,cursor))
})
test('collection skips negative CM-only and sets without verified native TCG identities',()=>{
 assert.equal(typeof api.eligibleSet,'function')
 const manifest=[{provider:'TCGplayer',language:'en',setName:'Brilliant Stars',setCode:'swsh9',number:'174'}]
 assert.equal(api.eligibleSet({set_id:'2948',name:'SWSH09: Brilliant Stars',set_code:'SWSH09',language:'eng'},manifest),true)
 for(const set of [{set_id:'-188',name:'2022 World Championship Decks',set_code:'WCD22',language:'eng'},{set_id:'1',name:'Other',set_code:'OTHER',language:'eng'},{set_id:'2948',name:'SWSH09: Brilliant Stars',set_code:'SWSH09',language:'jap'}])assert.equal(api.eligibleSet(set,manifest),false)
})
test('search pages require complete bounded pagination and never treat related-set hits as target cards',()=>{
 assert.equal(typeof api.validateSearchPage,'function')
 const cursor={sets:[{set_id:'605',set_code:'BS2',name:'Base Set 2',language:'eng'}],index:0,page:1,mode:'search'}
 const page={query:'BS2',results:[{id:'one',card_info:{set_id:'605'}},{id:'other',card_info:{set_id:'999'}}],pagination:{page:1,limit:100,total:2,total_pages:1},metadata:{total_count:2,truncated:false}}
 const parsed=api.validateSearchPage(page,cursor)
 assert.equal(parsed.next.index,1);assert.equal(parsed.next.mode,'search')
 assert.deepEqual(parsed.cards.map(c=>c.id),['one'])
 for(const bad of [{...page,results:page.results.slice(0,1)},{...page,query:'OTHER'},{...page,metadata:{...page.metadata,truncated:true}},{...page,pagination:{...page.pagination,page:2}},{...page,results:[page.results[0],page.results[0]]}])assert.throws(()=>api.validateSearchPage(bad,cursor))
})
test('truncated code queries refine once, then hold only that set without losing prior holds',()=>{
 assert.equal(typeof api.refineTruncatedQuery,'function')
 const cursor={mode:'search',sets:[{set_id:'1397',set_code:'AQ',name:'Aquapolis',language:'eng'},{set_id:'605',set_code:'BS2',name:'Base Set 2',language:'eng'}],index:0,page:1,holds:[]}
 const refine=api.refineTruncatedQuery(cursor)
 assert.equal(refine.index,0);assert.equal(refine.query,'Aquapolis');assert.equal(refine.page,1)
 const held=api.refineTruncatedQuery(refine)
 assert.equal(held.index,1);assert.equal(held.page,1);assert.equal(held.query,undefined)
 assert.deepEqual(held.holds,[{setId:'1397',reason:'search_truncated'}])
})
test('sets with only unproven alphabetic collector denominators do not consume scan quota',()=>{
 const set={set_id:'24722',set_code:'30C',name:'30th Celebration',language:'eng'}
 const rows=[{provider:'TCGplayer',language:'en',setName:'30th Celebration',setCode:'30th',number:'R',total:'128'}]
 assert.equal(api.eligibleSet(set,rows),false)
})
test('collector persists a truncated-set hold and continues another set without clearing request reservations',async()=>{
 const db=require('../lib/db'),oldDialect=db.dialect,oldPool=db.getPool,oldKey=process.env.POCKETBOOK_POKEWALLET_API_KEY,oldModule=require.cache[p]
 const state={cursor:{sets:[{set_id:'1397',set_code:'AQ',name:'Aquapolis',language:'eng'},{set_id:'605',set_code:'BS2',name:'Base Set 2',language:'eng'}],index:0,page:1,mode:'search'},reservations:[]}
 const requests=[]
 const connection={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release:()=>{},execute:async(sql,args)=>{
  if(sql.includes('pg_try_advisory_lock'))return [[{acquired:true}]]
  if(sql.startsWith('SELECT'))return [[state]]
  if(sql.includes('SET cursor='))state.cursor=JSON.parse(args[0])
  if(sql.includes('SET reservations='))state.reservations=JSON.parse(args[0])
  assert.ok(!sql.includes('blocked_until='),'query truncation must not set global source backoff')
  return [{affectedRows:1}]
 }}
 try{
  db.dialect='postgres';db.getPool=()=>({getConnection:async()=>connection});process.env.POCKETBOOK_POKEWALLET_API_KEY='fixture-only'
  delete require.cache[p]
  const isolated=require(p),manifest=[{language:'en',provider:'TCGplayer',setName:'Aquapolis',setCode:'ecard2',number:'1'},{language:'en',provider:'TCGplayer',setName:'Base Set 2',setCode:'base4',number:'1'}]
  const result=await isolated.collect({manifest,maxRequests:3,fetcher:async url=>{
   const q=url.searchParams.get('q');requests.push(q)
   return new Response(JSON.stringify({query:q,results:[],pagination:{page:1,limit:100,total:0,total_pages:0},metadata:{total_count:0,truncated:q!=='BS2'}}),{headers:{'content-type':'application/json'}})
  }})
  assert.deepEqual(requests,['AQ','Aquapolis','BS2']);assert.equal(result.status,'cycle_complete')
  assert.equal(state.reservations.length,3);assert.deepEqual(state.cursor.holds,[{setId:'1397',reason:'search_truncated'}])
 }finally{db.dialect=oldDialect;db.getPool=oldPool;require.cache[p]=oldModule;if(oldKey===undefined)delete process.env.POCKETBOOK_POKEWALLET_API_KEY;else process.env.POCKETBOOK_POKEWALLET_API_KEY=oldKey}
})
test('completed collection wakes after six hours before the 24h quote expiry',()=>{
 assert.equal(typeof api.cycleFresh,'function')
 const done=Date.parse('2026-12-01T00:00:00Z'),cursor={doneAt:new Date(done).toISOString()}
 assert.equal(api.cycleFresh(cursor,done+5*3600000),true)
 assert.equal(api.cycleFresh(cursor,done+6*3600000),false)
 assert.equal(api.cycleFresh(cursor,done-1),false)
})
