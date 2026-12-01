const {publicQuote,matchIdentity,reviewedSourceIds}=require('./pokewallet-reference')
const {requestPage,persistPrices,validateSetPage}=require('../../scripts/market/pokewallet-collect.cjs')
const supported=({key,grade})=>grade==='raw'&&typeof key==='string'&&/^tcgdex:en:[^\s:]{1,150}$/.test(key)
const iso=value=>value?new Date(value).toISOString():null
function quotaRetry(state,now=Date.now()){
 const times=Array.isArray(state?.reservations)?state.reservations.filter(t=>Number.isSafeInteger(t)&&now-t<86400000).sort((a,b)=>a-b):[]
 const hour=times.filter(t=>now-t<3600000)
 return Math.max(Date.parse(state?.blocked_until)||0,hour.length>=90?hour[hour.length-90]+3600000:0,times.length>=900?times[times.length-900]+86400000:0)
}
async function readKey(path){
 const fs=require('node:fs/promises'),file=await fs.open(path,require('node:fs').constants.O_RDONLY|require('node:fs').constants.O_NOFOLLOW)
 try{
  const stat=await file.stat()
  if(!stat.isFile()||stat.size<1||stat.size>512||(stat.mode&0o077)!==0)throw Error('Invalid secret file')
  const key=(await file.readFile('utf8')).trim()
  if(!/^[\x21-\x7e]{1,512}$/.test(key))throw Error('Invalid secret')
  return key
 }finally{await file.close()}
}
async function lookupCard({key,set,manifest,links,read}){
 const matches=card=>matchIdentity(card,set,manifest).some(row=>row.key===key)
 const known=[...new Set(links.filter(link=>link.catalog_key===key&&link.language==='en'&&String(link.identity_proof?.originSet)===String(set.set_id)&&
  /^[-_A-Za-z0-9]{1,128}$/.test(link.source_product_id)&&manifest.some(row=>row.key===key&&row.provider===link.provider&&row.providerProductId===String(link.provider_product_id)&&row.finish===link.finish)).map(link=>link.source_product_id))]
 const detail=async id=>{
  const card=await read('/cards/'+id,{allowMissing404:true})
  if(!card||card.missing)return card
  if(card.id!==id||!card.card_info)throw Error('Invalid card detail')
  return {card,matched:matches(card)}
 }
 const direct=known.length?known:reviewedSourceIds(key,set,manifest)
 if(direct.length===1){const found=await detail(direct[0]);if(!found||!found.missing)return found}
 let cursor={sets:[set],index:0,page:1}
 for(let pageNumber=1;pageNumber<=2;pageNumber++){
  const data=await read('/sets/'+set.set_id+'?limit=200&page='+pageNumber)
  if(!data)return null
  const page=validateSetPage(data,cursor),ids=[...new Set(page.cards.filter(matches).map(card=>card.id))]
  if(ids.length>1)return {reason:'ambiguous_identity'}
  if(ids.length===1){const found=await detail(ids[0]);return found?.missing?{reason:'source_card_missing'}:found}
  if(page.next.index>0)return {reason:'no_verified_identity'}
  cursor=page.next
 }
 return {reason:'set_scan_bounded'}
}
function createDemandService({pool,enabled=false,keyFile,fetcher=fetch}={}){
 const result=(input,status,extra={})=>({key:input.key,grade:input.grade,status,quotes:[],retryAt:null,checkedAt:null,reason:null,...extra})
 async function inspect(input,connection=pool){
  if(!supported(input))return result(input,'unsupported',{reason:'unsupported_printing'})
  if(!enabled)return result(input,'unavailable',{reason:'disabled'})
  const [rows]=await connection.execute('SELECT q.*,l.language FROM pokewallet_reference_quotes q JOIN pokewallet_printing_links l USING(catalog_key,source_product_id,provider,provider_product_id,finish) WHERE q.catalog_key=?',[input.key])
  const quotes=rows.map(row=>publicQuote(row,input.key)).filter(Boolean)
  if(quotes.length)return result(input,'cached',{quotes,checkedAt:quotes.map(q=>q.observedAt).sort().at(-1)})
  const [[native]]=await connection.execute('SELECT * FROM pokewallet_native_evidence WHERE catalog_key=?',[input.key])
  if(!native)return result(input,'unsupported',{reason:'native_identity_unavailable'})
  const [[job]]=await connection.execute('SELECT * FROM pokewallet_demand_jobs WHERE catalog_key=?',[input.key])
  if(job?.status==='pending'&&Date.parse(job.lease_until)>Date.now())return result(input,'pending',{retryAt:iso(job.lease_until),checkedAt:iso(job.checked_at)})
  if(job&&job.status!=='ready'&&Date.parse(job.retry_at)>Date.now())return result(input,job.status==='pending'?'unavailable':job.status,{retryAt:iso(job.retry_at),checkedAt:iso(job.checked_at),reason:job.reason})
  return result(input,'busy',{retryAt:new Date(Date.now()+1000).toISOString(),reason:'refresh_required'})
 }
 async function finish(c,key,attemptToken,status,retryAt,reason){
  await c.execute("UPDATE pokewallet_demand_jobs SET status=?,lease_until=NULL,retry_at=?,checked_at=CURRENT_TIMESTAMP,reason=? WHERE catalog_key=? AND attempt_token=? AND status='pending' AND lease_until>clock_timestamp()",[status,retryAt,reason,key,attemptToken])
 }
 async function run(input,native,attemptToken){
  const c=await pool.getConnection()
  try{
   const [[owned]]=await c.execute("SELECT catalog_key FROM pokewallet_demand_jobs WHERE catalog_key=? AND attempt_token=? AND status='pending' AND lease_until>clock_timestamp()",[input.key,attemptToken])
   if(!owned)return
   const secret=await readKey(keyFile),set=native.source_set,manifest=native.native_entries
   const [links]=await c.execute('SELECT * FROM pokewallet_printing_links WHERE catalog_key=?',[input.key])
   let requests=0
   const data=await lookupCard({key:input.key,set,manifest,links,read:async(path,options)=>{
    if(++requests>4)throw Error('Request bound exceeded')
    return requestPage(c,path,secret,fetcher,options)
   }})
   if(!data){
    const [[state]]=await c.execute("SELECT * FROM pokewallet_sync_state WHERE id='free'")
    const retry=Math.max(Date.now()+60000,quotaRetry(state))
    const limited=state.last_status==='rate_limit'||quotaRetry({...state,blocked_until:null})>Date.now()
    await finish(c,input.key,attemptToken,limited?'rate_limited':'unavailable',new Date(retry).toISOString(),limited?'quota':'source_unavailable');return
   }
   if(data.reason){await finish(c,input.key,attemptToken,'no_data',new Date(Date.now()+6*3600000).toISOString(),data.reason);return}
   const persisted=await persistPrices(c,data.matched?[data.card]:[],set,manifest,{observedCards:[data.card],targetKey:input.key,attemptToken})
   if(persisted.skipped)return
   const value=await inspect(input,c)
   await finish(c,input.key,attemptToken,value.quotes.length?'ready':'no_data',value.quotes.length?null:new Date(Date.now()+6*3600000).toISOString(),value.quotes.length?null:'no_verified_price')
  }catch{await finish(c,input.key,attemptToken,'unavailable',new Date(Date.now()+60000).toISOString(),'source_unavailable').catch(()=>{})}
  finally{c.release()}
 }
 async function request(input){
  const current=await inspect(input)
  if(current.status!=='busy')return current
  const c=await pool.getConnection(),attemptToken=require('node:crypto').randomUUID();let native,claimed=false
  try{
   await c.beginTransaction()
   await c.execute('SELECT pg_advisory_xact_lock(706278033)')
   const latest=await inspect(input,c)
   if(latest.status!=='busy'){await c.commit();return latest}
   const [[count]]=await c.execute("SELECT count(*) AS active FROM pokewallet_demand_jobs WHERE status='pending' AND lease_until>CURRENT_TIMESTAMP")
   if(Number(count.active)>=2){await c.commit();return result(input,'busy',{reason:'capacity',retryAt:new Date(Date.now()+3000).toISOString()})}
   ;[[native]]=await c.execute('SELECT * FROM pokewallet_native_evidence WHERE catalog_key=?',[input.key])
   await c.execute("INSERT INTO pokewallet_demand_jobs(catalog_key,attempt_token,status,lease_until,retry_at,reason) VALUES(?,?,'pending',CURRENT_TIMESTAMP+INTERVAL '120 seconds',NULL,NULL) ON CONFLICT(catalog_key) DO UPDATE SET attempt_token=EXCLUDED.attempt_token,status='pending',lease_until=EXCLUDED.lease_until,retry_at=NULL,reason=NULL",[input.key,attemptToken])
   await c.commit();claimed=true
  }catch(error){await c.rollback();throw error}finally{c.release()}
  if(claimed)setImmediate(()=>run(input,native,attemptToken).catch(()=>{}))
  return result(input,'pending',{retryAt:new Date(Date.now()+120000).toISOString()})
 }
 return {request,status:inspect}
}
module.exports={createDemandService,quotaRetry,readKey,lookupCard}
