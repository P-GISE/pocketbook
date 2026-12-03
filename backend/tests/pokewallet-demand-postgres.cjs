const assert=require('node:assert/strict'),fs=require('node:fs/promises')
const {getPool,close}=require('../lib/db')
const {createDemandService}=require('../lib/pokewallet-demand')
const {ingest}=require('../../scripts/market/pokewallet-ingest-demand.cjs')
const {requestPage,persistPrices}=require('../../scripts/market/pokewallet-collect.cjs')
const keys=['tcgdex:en:2011bw-1','tcgdex:en:2011bw-10','tcgdex:en:2011bw-11']
const set={set_id:'605',set_code:'BS2',name:'Base Set 2',language:'eng'}
const natives=keys.map((key,i)=>({key,language:'en',name:'Fixture'+i,setName:set.name,number:String(i+1),total:'130',provider:'TCGplayer',providerProductId:String(900000000051+i),finish:'h'}))
const cards=natives.map((r,i)=>({id:'pk_demand_fixture_'+i,card_info:{name:r.name,clean_name:r.name,product_type:'card',set_name:set.name,set_id:set.set_id,card_number:r.number+'/130',variants:['Holofoil']},tcgplayer:{url:'https://www.tcgplayer.com/product/'+r.providerProductId,prices:[{sub_type_name:'Holofoil',market_price:'12.30',updated_at:new Date(Date.now()-1000).toISOString()}]}}))
async function main(){
 assert.equal(process.env.DB_NAME,'qa_pocketbook_demand_20261201')
 global.fetch=()=>{throw Error('Real API forbidden')}
 const pool=getPool(),c=await pool.getConnection(),secret='/tmp/demand-fixture-key'
 const [[saved]]=await c.execute("SELECT cursor,reservations,blocked_until::text,last_status,updated_at::text FROM pokewallet_sync_state WHERE id='free'")
 const [savedNative]=await c.execute('SELECT * FROM pokewallet_native_evidence WHERE catalog_key IN (?,?,?)',keys)
 assert.equal((await c.execute('SELECT * FROM pokewallet_demand_jobs WHERE catalog_key IN (?,?,?)',keys))[0].length,0,'fixture jobs must start absent')
 await fs.writeFile(secret,'fixture-only',{mode:0o600})
 const unblock=[]
 const wait=async service=>{for(let i=0;i<300;i++){const state=await service.status({key:keys[0],grade:'raw'});if(state.status!=='pending')return state;await new Promise(r=>setTimeout(r,10))}throw Error('job did not finish')}
 try{
  assert.deepEqual(await ingest(pool,natives,{success:true,data:[set],total:1}),{eligible:3,written:3})
  const [[rights]]=await c.execute("SELECT has_table_privilege('pocketbook_app','pokewallet_native_evidence','SELECT') AS read,has_table_privilege('pocketbook_app','pokewallet_native_evidence','UPDATE') AS write")
  assert.deepEqual(rights,{read:true,write:false})
  await c.execute("UPDATE pokewallet_sync_state SET reservations='[]',blocked_until=NULL,last_status=NULL WHERE id='free'")
  let calls=0,release;const gate=new Promise(resolve=>release=resolve)
  unblock.push(release)
  const service=createDemandService({pool,enabled:true,keyFile:secret,fetcher:async url=>{
   calls++;await gate
   assert.ok(url.pathname==='/sets/605'||url.pathname.startsWith('/cards/pk_demand_fixture_'))
   const data=url.pathname==='/sets/605'?{success:true,set:{...set,total_cards:3},cards}:cards.find(card=>url.pathname==='/cards/'+card.id)
   return new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}})
  }})
  const input={key:keys[0],grade:'raw'}
  const results=await Promise.all(Array.from({length:8},()=>service.request(input)))
  assert.ok(results.every(x=>x.status==='pending'))
  assert.equal((await service.request({key:keys[1],grade:'raw'})).status,'pending')
  assert.equal((await service.request({key:keys[2],grade:'raw'})).status,'busy')
  for(let i=0;i<100&&calls<2;i++)await new Promise(resolve=>setTimeout(resolve,10))
  assert.equal(calls,2)
  const [[beforePoll]]=await c.execute("SELECT reservations,cursor FROM pokewallet_sync_state WHERE id='free'")
  for(let i=0;i<5;i++)assert.equal((await service.status(input)).status,'pending')
  const [[afterPoll]]=await c.execute("SELECT reservations,cursor FROM pokewallet_sync_state WHERE id='free'")
  assert.deepEqual(afterPoll,beforePoll)
  release();const ready=await wait(service);assert.equal(ready.status,'cached');assert.equal(ready.quotes[0].amountMinor,1230)
  for(let i=0;i<100;i++){if((await service.status({key:keys[1],grade:'raw'})).status!=='pending')break;await new Promise(r=>setTimeout(r,10))}
  assert.equal(calls,4);assert.equal((await service.request(input)).status,'cached');assert.equal(calls,4)
  const [[after]]=await c.execute("SELECT cursor,reservations FROM pokewallet_sync_state WHERE id='free'")
  assert.deepEqual(after.cursor,saved.cursor);assert.equal(after.reservations.length,4)
  await persistPrices(c,[],set,natives,{targetKey:keys[0],observedCards:[{...cards[0],card_info:{...cards[0].card_info,card_number:'1/131'}}]})
  assert.equal((await c.execute('SELECT * FROM pokewallet_reference_quotes WHERE source_product_id=?',[cards[0].id]))[0].length,0)
  assert.equal((await c.execute('SELECT * FROM pokewallet_reference_quotes WHERE source_product_id=?',[cards[1].id]))[0].length,1)
  await c.execute('UPDATE pokewallet_demand_jobs SET retry_at=NULL,lease_until=NULL WHERE catalog_key=?',[keys[0]])
  let emptyCalls=0
  const empty=createDemandService({pool,enabled:true,keyFile:secret,fetcher:async()=>{emptyCalls++;return new Response(JSON.stringify({success:true,set:{...set,total_cards:0},cards:[]}),{headers:{'content-type':'application/json'}})}})
  assert.equal((await empty.request(input)).status,'pending');assert.equal((await wait(empty)).status,'no_data');assert.equal((await empty.request(input)).status,'no_data');assert.equal(emptyCalls,1)
  await c.execute('UPDATE pokewallet_demand_jobs SET retry_at=NULL WHERE catalog_key=?',[keys[0]])
  let oldStarted,oldResume,oldDone,connectionsOpened=0
  const started=new Promise(resolve=>oldStarted=resolve),resume=new Promise(resolve=>oldResume=resolve),done=new Promise(resolve=>oldDone=resolve)
  unblock.push(oldResume)
  const oldPool={...pool,getConnection:async()=>{
   const conn=await pool.getConnection();connectionsOpened++
   if(connectionsOpened===2)return {...conn,release(){conn.release();oldDone()}}
   return conn
  }}
  const page=card=>new Response(JSON.stringify(card),{headers:{'content-type':'application/json'}})
  const metadata=()=>page({success:true,set:{...set,total_cards:3},cards})
  const oldService=createDemandService({pool:oldPool,enabled:true,keyFile:secret,fetcher:async url=>{if(url.pathname==='/sets/605')return metadata();oldStarted();await resume;return page({...cards[0],card_info:{...cards[0].card_info,card_number:'1/131'}})}})
  assert.equal((await oldService.request(input)).status,'pending');await started
  await c.execute("UPDATE pokewallet_demand_jobs SET lease_until=CURRENT_TIMESTAMP-INTERVAL '1 second' WHERE catalog_key=?",[keys[0]])
  const freshService=createDemandService({pool,enabled:true,keyFile:secret,fetcher:async url=>url.pathname==='/sets/605'?metadata():page(cards[0])})
  assert.equal((await freshService.request(input)).status,'pending');assert.equal((await wait(freshService)).quotes[0].amountMinor,1230)
  let freshJob
  for(let i=0;i<100;i++){
   ;[[freshJob]]=await c.execute('SELECT * FROM pokewallet_demand_jobs WHERE catalog_key=?',[keys[0]])
   if(freshJob.status==='ready')break
   await new Promise(r=>setTimeout(r,10))
  }
  assert.equal(freshJob.status,'ready')
  oldResume();await done
  assert.equal((await freshService.status(input)).quotes[0]?.amountMinor,1230,'expired old job must not revoke fresh quote')
  assert.deepEqual((await c.execute('SELECT * FROM pokewallet_demand_jobs WHERE catalog_key=?',[keys[0]]))[0][0],freshJob,'expired old job must not overwrite new status')
  console.log(JSON.stringify({expiredAttemptCannotRevokeOrOverwrite:true}))
  await c.execute("UPDATE pokewallet_sync_state SET reservations=?::jsonb,blocked_until=NULL WHERE id='free'",[JSON.stringify(Array(89).fill(Date.now()))])
  const connections=await Promise.all([pool.getConnection(),pool.getConnection()]);let budgetCalls=0
  try{await Promise.all(connections.map(conn=>requestPage(conn,'/sets','fixture',async()=>{budgetCalls++;return new Response('{}',{headers:{'content-type':'application/json'}})})))}finally{connections.forEach(conn=>conn.release())}
  assert.equal(budgetCalls,1)
  assert.equal((await c.execute("SELECT reservations FROM pokewallet_sync_state WHERE id='free'"))[0][0].reservations.length,90)
  console.log(JSON.stringify({sameKey8RequestsOneJob:true,globalTwoJobs:true,pollReadOnly:true,cacheNoHTTP:true,boundedSetDiscoveryAndDetail:true,quoteAmountMinor:1230,revocationTargetOnly:true,noDataSixHourCooldown:true,concurrentHour90:true,nativeSelectOnly:true,cursorUnchanged:true}))
 }catch(error){console.error('Scenario failed:',error);throw error}finally{
  unblock.forEach(resolve=>resolve());await new Promise(resolve=>setTimeout(resolve,100))
  await c.execute('DELETE FROM pokewallet_reference_quotes WHERE source_product_id IN (?,?,?)',cards.map(x=>x.id))
  await c.execute('DELETE FROM pokewallet_printing_links WHERE source_product_id IN (?,?,?)',cards.map(x=>x.id))
  await c.execute('DELETE FROM pokewallet_demand_jobs WHERE catalog_key IN (?,?,?)',keys)
  await c.execute('DELETE FROM pokewallet_native_evidence WHERE catalog_key IN (?,?,?)',keys)
  for(const row of savedNative)await c.execute('INSERT INTO pokewallet_native_evidence(catalog_key,native_entries,source_set) VALUES(?,?::jsonb,?::jsonb)',[row.catalog_key,JSON.stringify(row.native_entries),JSON.stringify(row.source_set)])
  await c.execute("UPDATE pokewallet_sync_state SET cursor=?::jsonb,reservations=?::jsonb,blocked_until=?,last_status=?,updated_at=? WHERE id='free'",[JSON.stringify(saved.cursor),JSON.stringify(saved.reservations),saved.blocked_until,saved.last_status,saved.updated_at])
  const [[restored]]=await c.execute("SELECT cursor,reservations,blocked_until::text,last_status,updated_at::text FROM pokewallet_sync_state WHERE id='free'")
  assert.deepEqual(restored,saved);console.log(JSON.stringify({exactSyncStateRestored:true,reservations:restored.reservations.length}))
  await fs.unlink(secret);c.release();await close()
 }
}
main().catch(error=>{console.error(error);process.exitCode=1})
