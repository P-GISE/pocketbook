const {getPool,dialect,close}=require('../../backend/lib/db')
const lockId=706278032
function reserveQuota(state,now=Date.now()){
 if(state.blocked_until&&Date.parse(state.blocked_until)>now)return null
 if(!Array.isArray(state.reservations)||state.reservations.some(t=>!Number.isSafeInteger(t)||t>now))return null
 const reservations=state.reservations.filter(t=>now-t<86400000)
 if(reservations.length>=900||reservations.filter(t=>now-t<3600000).length>=90)return null
 return {...state,reservations:[...reservations,now]}
}
function freeUrl(path){
 if(typeof path!=='string'||!/^\/(?:sets(?:\/[A-Za-z0-9_-]+)?|cards\/[A-Za-z0-9_-]+|search)(?:\?[^#]*)?$/.test(path))throw Error('Free endpoint required')
 const url=new URL(path,'https://api.pokewallet.io')
 if(url.pathname==='/sets/trending')throw Error('Free endpoint required')
 for(const [key,value] of url.searchParams){
  if(!['page','limit','q','language'].includes(key))throw Error('Unsupported parameter')
  if(['page','limit'].includes(key)&&(!/^[1-9]\d{0,5}$/.test(value)||(key==='limit'&&Number(value)>(url.pathname==='/search'?100:200))))throw Error('Invalid page bound')
  if(key==='language'&&!['eng','jap'].includes(value))throw Error('Unsupported origin language')
 }
 return url
}
async function requestPage(connection,path,key,fetcher=fetch,{allowMissing404=false}={}){
 const url=freeUrl(path)
 await connection.beginTransaction()
 try{
  const [[state]]=await connection.execute("SELECT * FROM pokewallet_sync_state WHERE id='free' FOR UPDATE")
  const reserved=reserveQuota(state)
  if(!reserved){await connection.commit();return null}
  await connection.execute("UPDATE pokewallet_sync_state SET reservations=?::jsonb,updated_at=CURRENT_TIMESTAMP WHERE id='free'",[JSON.stringify(reserved.reservations)])
  await connection.commit()
 }catch(error){await connection.rollback();throw error}
 let response
 try{
  response=await fetcher(url,{headers:{'X-API-Key':key,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(20000)})
  if(response.status===404&&allowMissing404&&url.pathname.startsWith('/cards/')){await response.body?.cancel();return {missing:true}}
  if(!response.ok)throw Object.assign(Error('Source response rejected'),{status:response.status})
  if(!/^application\/json\b/i.test(response.headers.get('content-type')||''))throw Error('Invalid source content')
  const chunks=[];let size=0
  for await(const chunk of response.body){size+=chunk.length;if(size>4194304)throw Error('Source page too large');chunks.push(chunk)}
  const parsed=JSON.parse(Buffer.concat(chunks).toString('utf8'))
  for(const [header,floor,wait] of [['x-ratelimit-remaining-hour',10,3600000],['x-ratelimit-remaining-day',100,86400000],['x-ratelimit-remaining',0,3600000]]){
   if(response.headers.has(header)&&Number(response.headers.get(header))<=floor)await backoff(connection,response,wait,'rate_limit')
  }
  return parsed
 }catch(error){
  await backoff(connection,response,error.status===401?86400000:error.status===429?3600000:60000,error.status===401?'unauthorized':error.status===429?'rate_limit':'source_failure')
  return null
 }
}
async function backoff(connection,response,minimum,status){
 const now=Date.now(),retry=response?.headers.get('retry-after'),reset=response?.headers.get('x-ratelimit-reset')
 const retryAt=/^\d+$/.test(retry||'')?now+Number(retry)*1000:Date.parse(retry)
 const resetAt=/^\d+$/.test(reset||'')?Number(reset)*1000:Date.parse(reset)
 const until=new Date(Math.max(now+minimum,Number.isFinite(retryAt)?retryAt:0,Number.isFinite(resetAt)?resetAt:0)).toISOString()
 await connection.execute("UPDATE pokewallet_sync_state SET blocked_until=GREATEST(COALESCE(blocked_until,?::timestamptz),?::timestamptz),last_status=?,updated_at=CURRENT_TIMESTAMP WHERE id='free'",[until,until,status])
}
module.exports={reserveQuota,freeUrl,requestPage,backoff,lockId}
async function persistPage(connection,cards,set,manifest,nextCursor,observedCards=cards){
 return persistPrices(connection,cards,set,manifest,{nextCursor,observedCards})
}
async function persistPrices(connection,cards,set,manifest,{nextCursor,observedCards=cards,targetKey,attemptToken}={}){
 const {matchIdentity,normalizeQuotes,identityConflict}=require('../../backend/lib/pokewallet-reference')
 let links=0,quotes=0,revoked=0
 await connection.beginTransaction()
 try{
  if(attemptToken){
   const [[job]]=await connection.execute('SELECT attempt_token,lease_until,status FROM pokewallet_demand_jobs WHERE catalog_key=? FOR UPDATE',[targetKey])
   if(job?.attempt_token!==attemptToken||job.status!=='pending'||Date.parse(job.lease_until)<=Date.now()){
    await connection.commit();return {links,quotes,revoked,skipped:true}
   }
  }
  for(const card of observedCards){
   const [known]=await connection.execute('SELECT * FROM pokewallet_printing_links WHERE source_product_id=?'+(targetKey?' AND catalog_key=?':''),targetKey?[card.id,targetKey]:[card.id])
   for(const link of known.filter(link=>identityConflict(card,set,link))){
    const tuple=[link.catalog_key,link.source_product_id,link.provider,link.provider_product_id,link.finish]
    const [removed]=await connection.execute('DELETE FROM pokewallet_reference_quotes WHERE catalog_key=? AND source_product_id=? AND provider=? AND provider_product_id=? AND finish=?',tuple)
    await connection.execute('DELETE FROM pokewallet_printing_links WHERE catalog_key=? AND source_product_id=? AND provider=? AND provider_product_id=? AND finish=?',tuple)
    revoked+=removed.affectedRows
   }
  }
  for(const card of cards){
   const identities=matchIdentity(card,set,manifest).filter(row=>!targetKey||row.key===targetKey)
   for(const r of identities){
    const [written]=await connection.execute(`INSERT INTO pokewallet_printing_links(catalog_key,source_product_id,provider,provider_product_id,finish,language,identity_proof) SELECT ?,?,?,?,?,?,?::jsonb WHERE EXISTS(SELECT 1 FROM market_printings WHERE catalog_key=?) ON CONFLICT(catalog_key,source_product_id,provider,provider_product_id,finish) DO UPDATE SET identity_proof=EXCLUDED.identity_proof`,[r.key,r.sourceProductId,r.provider,r.providerProductId,r.finish,r.language,JSON.stringify({native:r,originSet:set.set_id,originLanguage:set.language,sourceName:card.card_info.name,sourceNumber:card.card_info.card_number}),r.key]);links+=written.affectedRows
   }
   for(const r of normalizeQuotes(card,identities)){
    const [written]=await connection.execute(`INSERT INTO pokewallet_reference_quotes(catalog_key,source_product_id,provider,provider_product_id,finish,currency,field,amount_minor,source_updated_at) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM pokewallet_printing_links WHERE catalog_key=? AND source_product_id=? AND provider=? AND provider_product_id=? AND finish=?) ON CONFLICT(catalog_key,source_product_id,provider,provider_product_id,finish) DO UPDATE SET amount_minor=EXCLUDED.amount_minor,source_updated_at=EXCLUDED.source_updated_at,fetched_at=CURRENT_TIMESTAMP WHERE pokewallet_reference_quotes.source_updated_at<=EXCLUDED.source_updated_at`,[r.catalog_key,r.source_product_id,r.provider,r.provider_product_id,r.finish,r.currency,r.field,r.amount_minor,r.source_updated_at,r.catalog_key,r.source_product_id,r.provider,r.provider_product_id,r.finish]);quotes+=written.affectedRows
   }
  }
  if(nextCursor!==undefined)await connection.execute("UPDATE pokewallet_sync_state SET cursor=?::jsonb,last_status='page_complete',updated_at=CURRENT_TIMESTAMP WHERE id='free'",[JSON.stringify(nextCursor)])
  await connection.commit();return {links,quotes,revoked}
 }catch(error){await connection.rollback();throw error}
}
function validateSetPage(data,cursor){
 const expected=cursor.sets[cursor.index],set=data?.set,cards=data?.cards
 if(data?.success!==true||!set||String(set.set_id)!==String(expected.set_id)||set.language!==expected.language||set.name!==expected.name||
  !Number.isSafeInteger(set.total_cards)||set.total_cards<0||set.total_cards>20000||!Array.isArray(cards)||
  cards.length!==Math.min(200,Math.max(0,set.total_cards-(cursor.page-1)*200))||
  (cursor.total!==undefined&&cursor.total!==set.total_cards))throw Error('Incomplete source page')
 const ids=cards.map(c=>c?.id),seen=cursor.seen||[]
 if(ids.some(id=>typeof id!=='string'||seen.includes(id))||new Set(ids).size!==ids.length)throw Error('Duplicate source page')
 const done=cursor.page*200>=set.total_cards
 return {set,cards,next:done?{sets:cursor.sets,index:cursor.index+1,page:1}:{...cursor,page:cursor.page+1,total:set.total_cards,seen:[...seen,...ids]}}
}
async function collect({manifest,maxRequests=1,fetcher=fetch}){
 if(dialect!=='postgres'||!process.env.POCKETBOOK_POKEWALLET_API_KEY)throw Error('Server credentials required')
 if(!Number.isSafeInteger(maxRequests)||maxRequests<1||maxRequests>90)throw Error('Request bound required')
 const connection=await getPool().getConnection();let locked=false
 const summary={requests:0,pages:0,links:0,quotes:0,status:'bounded'}
 try{
  const [[lock]]=await connection.execute('SELECT pg_try_advisory_lock(?) AS acquired',[lockId]);locked=lock.acquired
  if(!locked)return {...summary,status:'already_running'}
  const [[state]]=await connection.execute("SELECT cursor FROM pokewallet_sync_state WHERE id='free'")
  let cursor=state.cursor
  if(cycleFresh(cursor))return {...summary,status:'fresh'}
  if(!Array.isArray(cursor.sets)){
   summary.requests++
   const registry=await requestPage(connection,'/sets',process.env.POCKETBOOK_POKEWALLET_API_KEY,fetcher)
   if(!registry)return {...summary,status:'source_or_budget_blocked'}
   if(registry.success!==true||!Array.isArray(registry.data)||registry.total!==registry.data.length||registry.data.length>2000)throw Error('Incomplete set registry')
   const sets=registry.data.filter(s=>eligibleSet(s,manifest))
   if(new Set(sets.map(s=>String(s.set_id))).size!==sets.length)throw Error('Duplicate set registry')
   cursor={sets:sets.map(({set_id,set_code,name,language})=>({set_id,set_code,name,language})),index:0,page:1,mode:'search'}
   await connection.execute("UPDATE pokewallet_sync_state SET cursor=?::jsonb WHERE id='free'",[JSON.stringify(cursor)])
  }
  if(cursor.mode!=='search'){
   cursor={sets:cursor.sets,index:cursor.index,page:1,mode:'search',holds:cursor.holds||[]}
   await connection.execute("UPDATE pokewallet_sync_state SET cursor=?::jsonb WHERE id='free'",[JSON.stringify(cursor)])
  }
  while(summary.requests<maxRequests&&cursor.index<cursor.sets.length){
   if(!eligibleSet(cursor.sets[cursor.index],manifest)){
    cursor=nextSetCursor(cursor)
    await connection.execute("UPDATE pokewallet_sync_state SET cursor=?::jsonb WHERE id='free'",[JSON.stringify(cursor)])
    continue
   }
   summary.requests++
   const data=await requestPage(connection,'/search?q='+encodeURIComponent(cursor.query||cursor.sets[cursor.index].set_code)+'&page='+cursor.page+'&limit=100',process.env.POCKETBOOK_POKEWALLET_API_KEY,fetcher)
   if(!data)return {...summary,status:'source_or_budget_blocked'}
   if(data.metadata?.truncated===true&&data.query===(cursor.query||cursor.sets[cursor.index].set_code)&&data.pagination?.page===cursor.page){
    const next=refineTruncatedQuery(cursor)
    summary.heldSets=(summary.heldSets||0)+(next.index!==cursor.index?1:0)
    cursor=next
    await connection.execute("UPDATE pokewallet_sync_state SET cursor=?::jsonb,last_status='search_truncated' WHERE id='free'",[JSON.stringify(cursor)])
    continue
   }
   const page=validateSearchPage(data,cursor)
   const result=await persistPage(connection,page.cards,page.set,manifest,page.next,page.observedCards)
   summary.pages++;summary.links+=result.links;summary.quotes+=result.quotes;summary.revoked=(summary.revoked||0)+result.revoked;cursor=page.next
  }
  if(cursor.index>=cursor.sets.length){
   await connection.execute("UPDATE pokewallet_sync_state SET cursor=?::jsonb WHERE id='free'",[JSON.stringify({doneAt:new Date().toISOString(),holds:cursor.holds||[]})]);summary.status='cycle_complete'
  }
  return summary
 }catch{
  if(locked)await backoff(connection,null,3600000,'incomplete_or_invalid')
  return {...summary,status:'incomplete_or_invalid'}
 }finally{if(locked)await connection.execute('SELECT pg_advisory_unlock(?)',[lockId]);connection.release()}
}
function readManifest(path){
 const fs=require('node:fs'),{createHash}=require('node:crypto')
 if(fs.statSync(path).size>16777216)throw Error('Manifest too large')
 const value=JSON.parse(fs.readFileSync(path,'utf8'))
 if(value.version!==1||value.primaryCommit!=='f4c5c759a18d154fba6de71d96c49a56eac73602'||value.primaryIndexSha256!=='eb64bf33a3866238e99d0f23192b30c134362f8e644a0ed00252a86248066c8a'||!Array.isArray(value.entries)||createHash('sha256').update(JSON.stringify(value.entries)).digest('hex')!==value.entriesSha256)throw Error('Invalid native manifest')
 return value.entries
}
Object.assign(module.exports,{persistPrices,persistPage,validateSetPage,collect,readManifest})
if(require.main===module){
 const args=process.argv.slice(2),manifestPath=args[args.indexOf('--manifest')+1],limit=Number(args[args.indexOf('--max-requests')+1]||1)
 Promise.resolve().then(()=>collect({manifest:readManifest(manifestPath),maxRequests:limit})).then(result=>console.log(JSON.stringify(result))).catch(()=>{console.error('Pokewallet collector configuration failed');process.exitCode=1}).finally(()=>close())
}
function eligibleSet(set,manifest){
 if(set?.language!=='eng'||!/^[1-9]\d*$/.test(String(set.set_id))||typeof set.set_code!=='string'||!/^[-A-Za-z0-9.]{1,32}$/.test(set.set_code))return false
 const {sameNativeSet}=require('../../backend/lib/pokewallet-reference')
 return manifest.some(row=>row.language==='en'&&row.provider==='TCGplayer'&&/^[A-Za-z]*\d+[A-Za-z]*$/.test(row.number||'')&&sameNativeSet(row,set))
}
Object.assign(module.exports,{eligibleSet})
function validateSearchPage(data,cursor){
 const set=cursor.sets[cursor.index],p=data?.pagination,cards=data?.results
 if(data?.query!==(cursor.query||set.set_code)||!p||p.page!==cursor.page||p.limit!==100||
  !Number.isSafeInteger(p.total)||p.total<0||p.total>20000||p.total_pages!==Math.ceil(p.total/100)||
  data.metadata?.truncated!==false||data.metadata.total_count!==p.total||!Array.isArray(cards)||
  cards.length!==Math.min(100,Math.max(0,p.total-(cursor.page-1)*100))||
  (cursor.total!==undefined&&cursor.total!==p.total))throw Error('Incomplete search page')
 const ids=cards.map(c=>c?.id),seen=cursor.seen||[]
 if(ids.some(id=>typeof id!=='string'||seen.includes(id))||new Set(ids).size!==ids.length)throw Error('Duplicate search page')
 const done=cursor.page*100>=p.total
 return {set,observedCards:cards,cards:cards.filter(card=>String(card.card_info?.set_id)===String(set.set_id)),next:done?nextSetCursor(cursor):{...cursor,page:cursor.page+1,total:p.total,seen:[...seen,...ids]}}
}
Object.assign(module.exports,{validateSearchPage})
function nextSetCursor(cursor){return {sets:cursor.sets,index:cursor.index+1,page:1,mode:'search',holds:cursor.holds||[]}}
function refineTruncatedQuery(cursor){
 const set=cursor.sets[cursor.index]
 if(!cursor.query&&typeof set.name==='string'&&set.name.length<=200&&set.name!==set.set_code)return {sets:cursor.sets,index:cursor.index,page:1,mode:'search',query:set.name,holds:cursor.holds||[]}
 const next=nextSetCursor(cursor)
 next.holds=[...next.holds,{setId:String(set.set_id),reason:'search_truncated'}].slice(-200)
 return next
}
Object.assign(module.exports,{refineTruncatedQuery})
function cycleFresh(cursor,now=Date.now()){
 const completed=Date.parse(cursor.doneAt)
 return Number.isFinite(completed)&&completed<=now&&now-completed<6*3600000
}
Object.assign(module.exports,{cycleFresh})
