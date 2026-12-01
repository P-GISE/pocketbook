const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const collector=require('../../scripts/market/pokewallet-collect.cjs')
const demandPath=require('node:path').join(__dirname,'../lib/pokewallet-demand.js')
const demand=fs.existsSync(demandPath)?require(demandPath):{}
test('quota commits row lock reservation before HTTP even outside bulk lock',async()=>{
 let transaction=false,committed=false,locked=false,state={reservations:[]}
 const c={beginTransaction:async()=>{transaction=true},commit:async()=>{transaction=false;committed=true},rollback:async()=>{},execute:async(sql,args)=>{
 if(sql.startsWith('SELECT')){locked=transaction&&sql.includes('FOR UPDATE');return [[state]]}
 if(sql.includes('SET reservations='))state.reservations=JSON.parse(args[0]);return [{affectedRows:1}]
 }}
 await collector.requestPage(c,'/search?q=605%201&limit=100&page=1','fixture',async()=>{
 assert.equal(locked,true);assert.equal(committed,true);assert.equal(transaction,false);assert.equal(state.reservations.length,1)
 return new Response('{}',{headers:{'content-type':'application/json'}})
 })
 assert.equal(locked,true)
})
test('demand rejects unsupported keys and grades without database or HTTP',async()=>{
 assert.equal(typeof demand.createDemandService,'function')
 const service=demand.createDemandService({enabled:true,pool:{execute(){throw Error('unsupported must not query')}}})
 for(const input of [{key:'tcgdex:ja:base1-1',grade:'raw'},{key:'tcgdex:en:base1-1',grade:'psa10'},{key:'idol:1',grade:'raw'}])assert.equal((await service.request(input)).status,'unsupported')
})
test('disabled demand is unavailable without database or HTTP',async()=>{
 assert.equal(typeof demand.createDemandService,'function')
 assert.equal((await demand.createDemandService({enabled:false}).request({key:'tcgdex:en:base1-1',grade:'raw'})).status,'unavailable')
})
test('native ingestion rejects global product ambiguity and nonunique source sets',()=>{
 const p=require('node:path').join(__dirname,'../../scripts/market/pokewallet-ingest-demand.cjs'),api=fs.existsSync(p)?require(p):{}
 assert.equal(typeof api.buildEvidence,'function')
 const row={key:'tcgdex:en:base4-1',provider:'TCGplayer',providerProductId:'123',language:'en',setName:'Base Set 2',number:'1',total:'130',finish:'h',name:'Alakazam'}
 const set={set_id:'605',set_code:'BS2',name:'Base Set 2',language:'eng'}
 assert.equal(api.buildEvidence([row],[set]).length,1)
 assert.equal(api.buildEvidence([row,{...row,key:'tcgdex:en:base4-2'}],[set]).length,0)
 assert.equal(api.buildEvidence([row],[set,{...set,set_id:'606'}]).length,0)
 for(const bad of [{...set,language:'jap'},{...set,set_id:'-1'}])assert.equal(api.buildEvidence([row],[bad]).length,0)
})
test('authenticated price router enforces account origin body and read-only polling',async t=>{
 const express=require('express'),{once}=require('node:events'),{createAccountRouter}=require('../routes/accounts')
 let requests=0,polls=0
 const service={request:async input=>{requests++;return {...input,status:'pending'}},status:async input=>{polls++;return {...input,status:'busy'}}}
 const app=express();app.use(createAccountRouter({store:{session:async token=>token?{id:'one'}:null},origins:['https://example.com'],demand:service,limit:2}))
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close()})
 const url='http://127.0.0.1:'+server.address().port+'/market-reference'
 const headers={cookie:'pocketbook_session='+'a'.repeat(64),'X-Pocketbook-Account':'one',Origin:'https://example.com','X-Pocketbook-Request':'1','Content-Type':'application/json'}
 const post=(changes={},body={key:'tcgdex:en:base4-1',grade:'raw'})=>fetch(url,{method:'POST',headers:{...headers,...changes},body:JSON.stringify(body)})
 assert.equal((await post({cookie:''})).status,401)
 assert.equal((await post({'X-Pocketbook-Account':'two'})).status,409)
 assert.equal((await post({Origin:'https://evil.example'})).status,403)
 assert.equal((await post({},{})).status,400)
 for(let i=0;i<4;i++)assert.equal((await fetch(url+'?key=tcgdex:en:base4-1&grade=raw',{headers})).status,200)
 assert.equal(polls,4);assert.equal(requests,0)
})
test('expired ready quotes must be eligible for refresh instead of empty ready cooldown',async()=>{
 const pool={execute:async sql=>sql.includes('reference_quotes')?[[]]:sql.includes('native_evidence')?[[{catalog_key:'tcgdex:en:base4-1'}]]:[[{status:'ready',retry_at:new Date(Date.now()+3600000)}]]}
 const service=demand.createDemandService({enabled:true,pool})
 assert.equal((await service.status({key:'tcgdex:en:base4-1',grade:'raw'})).status,'busy')
})
test('quota retry timestamps reflect rolling hour day and persisted block',()=>{
 const now=Date.now()
 assert.equal(demand.quotaRetry({reservations:Array(90).fill(now-1000)},now),now+3599000)
 assert.equal(demand.quotaRetry({reservations:Array(900).fill(now-7200000)},now),now+79200000)
 assert.equal(demand.quotaRetry({reservations:[],blocked_until:new Date(now+90000000).toISOString()},now),now+90000000)
})
test('secret file refuses public permissions oversized content and symlink',async t=>{
 const fsp=require('node:fs/promises'),path=require('node:path'),dir=await fsp.mkdtemp('/tmp/pb-secret-')
 t.after(()=>fsp.rm(dir,{recursive:true,force:true}))
 const file=path.join(dir,'key');await fsp.writeFile(file,'fixture-only',{mode:0o600})
 assert.equal(await demand.readKey(file),'fixture-only')
 await fsp.chmod(file,0o644);await assert.rejects(demand.readKey(file))
 await fsp.chmod(file,0o600);await fsp.writeFile(file,'x'.repeat(513));await assert.rejects(demand.readKey(file))
 await fsp.writeFile(file,'fixture-only');await fsp.symlink(file,path.join(dir,'link'));await assert.rejects(demand.readKey(path.join(dir,'link')))
})
test('HTTP404 consumes one reservation but only a short transient cooldown',async()=>{
 let state={reservations:[]}
 const c={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},execute:async(sql,args)=>{
 if(sql.startsWith('SELECT'))return [[state]]
 if(sql.includes('SET reservations='))state.reservations=JSON.parse(args[0])
 if(sql.includes('blocked_until=')){state.blocked_until=args[0];state.last_status=args[2]}
 return [{affectedRows:1}]
 }}
 const start=Date.now()
 assert.equal(await collector.requestPage(c,'/search?q=605%201&limit=100&page=1','fixture',async()=>new Response('',{status:404})),null)
 assert.equal(state.reservations.length,1);assert.equal(state.last_status,'source_failure')
 assert.ok(Date.parse(state.blocked_until)>=start+60000&&Date.parse(state.blocked_until)<start+62000)
})
test('demand detail lookup uses known identity, stale404 discovers strict set metadata, never broad search',async()=>{
 assert.equal(typeof demand.lookupCard,'function')
 const native={key:'tcgdex:en:base4-1',language:'en',name:'Alakazam',setName:'Base Set 2',number:'1',total:'130',provider:'TCGplayer',providerProductId:'42444',finish:'h'}
 const set={set_id:'605',set_code:'BS2',name:'Base Set 2',language:'eng'}
 const card={id:'pk_fixture_detail',card_info:{name:'Alakazam',clean_name:'Alakazam',product_type:'card',set_id:'605',set_name:set.name,card_number:'1/130',variants:['Holofoil']},tcgplayer:{url:'https://www.tcgplayer.com/product/42444',prices:[]}}
 const link={catalog_key:native.key,source_product_id:card.id,provider:'TCGplayer',provider_product_id:'42444',finish:'h',language:'en',identity_proof:{originSet:'605',native}}
 const calls=[]
 const read=async path=>{calls.push(path);return path.startsWith('/cards/')?card:{success:true,set:{...set,total_cards:1},cards:[card]}}
 assert.equal((await demand.lookupCard({key:native.key,set,manifest:[native],links:[link],read})).card.id,card.id)
 assert.deepEqual(calls,['/cards/pk_fixture_detail']);calls.length=0
 const stale={...link,source_product_id:'stale'}
 const found=await demand.lookupCard({key:native.key,set,manifest:[native],links:[stale],read:async path=>{if(path==='/cards/stale'){calls.push(path);return {missing:true}}return read(path)}})
 assert.equal(found.card.id,card.id)
 assert.deepEqual(calls,['/cards/stale','/sets/605?limit=200&page=1','/cards/pk_fixture_detail'])
 calls.length=0
 const ambiguous=await demand.lookupCard({key:native.key,set,manifest:[native],links:[],read:async path=>{calls.push(path);return {success:true,set:{...set,total_cards:2},cards:[card,{...card,id:'other'}]}}})
 assert.equal(ambiguous.reason,'ambiguous_identity');assert.equal(calls.length,1)
 calls.length=0
 const fillers=Array.from({length:200},(_,i)=>({...card,id:'other_'+i,card_info:{...card.card_info,name:'Other',clean_name:'Other'}}))
 const second=await demand.lookupCard({key:native.key,set,manifest:[native],links:[stale],read:async path=>{
  calls.push(path)
  if(path==='/cards/stale')return {missing:true}
  if(path.startsWith('/cards/'))return card
  return {success:true,set:{...set,total_cards:201},cards:path.endsWith('page=1')?fillers:[card]}
 }})
 assert.equal(second.card.id,card.id)
 assert.deepEqual(calls,['/cards/stale','/sets/605?limit=200&page=1','/sets/605?limit=200&page=2','/cards/pk_fixture_detail'])
 calls.length=0
 const bounded=await demand.lookupCard({key:native.key,set,manifest:[native],links:[],read:async path=>{
  calls.push(path);return {success:true,set:{...set,total_cards:401},cards:fillers.map((c,i)=>({...c,id:'page'+path.at(-1)+'_'+i}))}
 }})
 assert.equal(bounded.reason,'set_scan_bounded');assert.equal(calls.length,2)
 await assert.rejects(demand.lookupCard({key:native.key,set,manifest:[native],links:[link],read:async()=>({...card,id:'wrong_id'})}),/Invalid card detail/)
})
test('known card404 allows discovery without setting global source backoff',async()=>{
 let state={reservations:[]},blocked=false
 const c={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},execute:async(sql,args)=>{
 if(sql.startsWith('SELECT'))return [[state]]
 if(sql.includes('SET reservations='))state.reservations=JSON.parse(args[0]);if(sql.includes('blocked_until='))blocked=true
 return [{affectedRows:1}]
 }}
 assert.deepEqual(await collector.requestPage(c,'/cards/stale','fixture',async()=>new Response('',{status:404}),{allowMissing404:true}),{missing:true})
 assert.equal(blocked,false);assert.equal(state.reservations.length,1)
})
test('captured245-result numeric search can supply only strictly matching discovery metadata',async()=>{
 const fixture=require('./fixtures/pokewallet-live-detail.json'),calls=[]
 assert.equal(fixture.broadQuery,'605 2');assert.equal(fixture.broadTotal,245)
 const key=fixture.native[0].key
 const result=await demand.lookupCard({key,set:fixture.set,manifest:fixture.native,links:[],read:async path=>{
  calls.push(path)
  if(path.startsWith('/sets/'))return {success:true,set:{...fixture.set,total_cards:1},cards:[fixture.card]}
  return fixture.card
 }})
 assert.equal(result.matched,true);assert.equal(result.card.id,fixture.card.id)
 assert.deepEqual(calls,['/sets/605?limit=200&page=1','/cards/'+fixture.card.id])
 assert.equal((await demand.lookupCard({key,set:fixture.set,manifest:fixture.native,links:[],read:async()=>({success:true,set:{...fixture.set,total_cards:1},cards:[{...fixture.card,card_info:{...fixture.card.card_info,card_number:'1/999'}}]})})).reason,'no_verified_identity')
})

test('reviewed source identity skips cold metadata discovery but revalidates card detail',async()=>{
 for(const fixture of require('./fixtures/pokewallet-source-names.json').fixtures){
  const {set,native:manifest,card}=fixture,key=manifest[0].key,calls=[]
  const found=await demand.lookupCard({key,set,manifest,links:[],read:async path=>{
   calls.push(path)
   return path.startsWith('/cards/')?card:{success:true,set:{...set,total_cards:1},cards:[card]}
  }})
  assert.equal(found.matched,true);assert.equal(found.card.id,card.id)
  assert.deepEqual(calls,['/cards/'+card.id])
 }
})

test('reviewed direct-card404 retains strict metadata fallback',async()=>{
 const {set,native:manifest,card}=require('./fixtures/pokewallet-source-names.json').fixtures[0],key=manifest[0].key,calls=[]
 const found=await demand.lookupCard({key,set,manifest,links:[],read:async(path,options)=>{
  calls.push(path)
  if(calls.length===1){assert.equal(options?.allowMissing404,true);return {missing:true}}
  return path.startsWith('/cards/')?card:{success:true,set:{...set,total_cards:1},cards:[card]}
 }})
 assert.equal(found.matched,true)
 assert.deepEqual(calls,['/cards/'+card.id,'/sets/'+set.set_id+'?limit=200&page=1','/cards/'+card.id])
})

test('reviewed direct-card response cannot bypass printing validation',async()=>{
 const {set,native:manifest,card}=require('./fixtures/pokewallet-source-names.json').fixtures[0],key=manifest[0].key
 for(const patch of [{name:card.card_info.name+' Staff'},{card_number:'100/999'},{variants:['Normal']},{language:'jap'}]){
  const calls=[],changed={...card,card_info:{...card.card_info,...patch}}
  const found=await demand.lookupCard({key,set,manifest,links:[],read:async path=>{calls.push(path);return changed}})
  assert.equal(found.matched,false);assert.deepEqual(calls,['/cards/'+card.id])
 }
})

test('unreviewed native evidence still uses strict discovery',async()=>{
 const fixture=require('./fixtures/pokewallet-source-names.json').fixtures[0],{set,card}=fixture,key=fixture.native[0].key
 for(const patch of [{sourceSha256:'changed'},{providerProductId:'1'},{setCode:'other'},{finish:'r'}]){
  const manifest=fixture.native.map(row=>({...row,...patch})),calls=[]
  const found=await demand.lookupCard({key,set,manifest,links:[],read:async path=>{
   calls.push(path);return {success:true,set:{...set,total_cards:1},cards:[card]}
  }})
  assert.equal(found.reason,'no_verified_identity');assert.deepEqual(calls,['/sets/'+set.set_id+'?limit=200&page=1'])
 }
})

test('reviewed hint cannot override an existing identity link or retry unavailable HTTP',async()=>{
 const {set,native:manifest,card}=require('./fixtures/pokewallet-source-names.json').fixtures[0],key=manifest[0].key
 const link={catalog_key:key,language:'en',source_product_id:'pk_existing',provider:manifest[0].provider,provider_product_id:manifest[0].providerProductId,finish:manifest[0].finish,identity_proof:{originSet:set.set_id}}
 const calls=[]
 assert.equal(await demand.lookupCard({key,set,manifest,links:[link],read:async path=>{calls.push(path);return null}}),null)
 assert.deepEqual(calls,['/cards/pk_existing']);calls.length=0
 assert.equal(await demand.lookupCard({key,set,manifest,links:[],read:async path=>{calls.push(path);return null}}),null)
 assert.deepEqual(calls,['/cards/'+card.id])
})
