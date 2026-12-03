const assert=require('node:assert/strict')
const {getPool,dialect,close}=require('../lib/db')
const {collect,requestPage,persistPage,lockId}=require('../../scripts/market/pokewallet-collect.cjs')
const {apiReferenceQuotes}=require('../lib/pokewallet-reference')
async function main(){
 assert.equal(dialect,'postgres')
 assert.equal(process.env.DB_NAME,'qa_pokewallet_20261201')
 const pool=getPool(),connection=await pool.getConnection()
 const [[saved]]=await connection.execute("SELECT id,cursor,reservations,blocked_until::text AS blocked_until,last_status,updated_at::text AS updated_at FROM pokewallet_sync_state WHERE id='free'")
 const originalKey=process.env.POCKETBOOK_POKEWALLET_API_KEY
 process.env.POCKETBOOK_POKEWALLET_API_KEY='fixture-only-key'
 process.env.POCKETBOOK_POKEWALLET_REFERENCE='1'
 const native={key:'tcgdex:en:base4-1',language:'en',name:'Alakazam',setName:'Base Set 2',number:'1',total:'130',provider:'TCGplayer',providerProductId:'900000000001',finish:'h',sourceSha256:'fixture'}
 const set={set_id:'fixture',set_code:'B2',name:'Base Set 2',language:'eng'}
 const card={id:'pk_fixture_backend_20261201',card_info:{name:'Alakazam',clean_name:'Alakazam',product_type:'card',set_name:set.name,set_id:set.set_id,card_number:'1/130',variants:['Holofoil']},tcgplayer:{url:'https://www.tcgplayer.com/product/900000000001',prices:[{sub_type_name:'Holofoil',market_price:12.30,updated_at:new Date(Date.now()-1000).toISOString()}]}}
 try{
  await connection.execute('SELECT pg_advisory_lock(?)',[lockId])
  const locked=await collect({manifest:[native],fetcher:()=>{throw Error('HTTP forbidden')}})
  assert.equal(locked.status,'already_running')
  await connection.execute("UPDATE pokewallet_sync_state SET reservations='[]',blocked_until=NULL WHERE id='free'")
  const failure=await requestPage(connection,'/sets','fixture',async()=>new Response('',{status:429,headers:{'retry-after':'7200'}}))
  assert.equal(failure,null)
  const [[reserved]]=await connection.execute("SELECT reservations,blocked_until FROM pokewallet_sync_state WHERE id='free'")
  assert.equal(reserved.reservations.length,1)
  assert.ok(Date.parse(reserved.blocked_until)>Date.now()+7190000)
  await persistPage(connection,[card],set,[native],{fixture:true})
  const previousFetch=global.fetch;global.fetch=()=>{throw Error('GET must not fetch')}
  try{
   const quotes=await apiReferenceQuotes({key:native.key,grade:'raw'})
   assert.equal(quotes.find(q=>q.sourceProductId===card.id)?.amountMinor,1230)
   assert.deepEqual(await apiReferenceQuotes({key:native.key,grade:'psa10'}),[])
  }finally{global.fetch=previousFetch}
  await persistPage(connection,[{...card,tcgplayer:{...card.tcgplayer,prices:[]}}],set,[native],{fixture:2})
  const [[quote]]=await connection.execute('SELECT amount_minor FROM pokewallet_reference_quotes WHERE source_product_id=?',[card.id])
  assert.equal(quote.amount_minor,1230)
  const changed={...card,card_info:{...card.card_info,card_number:'1/131'}}
  const failing={...connection,execute:async(sql,args)=>{
   if(sql.startsWith('UPDATE pokewallet_sync_state SET cursor='))throw Error('fixture transaction failure')
   return connection.execute(sql,args)
  }}
  await assert.rejects(persistPage(failing,[],set,[native],{fixture:3},[changed]),/fixture transaction failure/)
  const [[rolledBack]]=await connection.execute('SELECT amount_minor FROM pokewallet_reference_quotes WHERE source_product_id=?',[card.id])
  assert.equal(rolledBack.amount_minor,1230)
  await persistPage(connection,[],set,[native],{fixture:3},[changed])
  const [remaining]=await connection.execute('SELECT * FROM pokewallet_reference_quotes WHERE source_product_id=?',[card.id])
  const [remainingLinks]=await connection.execute('SELECT * FROM pokewallet_printing_links WHERE source_product_id=?',[card.id])
  assert.equal(remaining.length,0);assert.equal(remainingLinks.length,0)
  await persistPage(connection,[card],set,[native],{fixture:4})
  const wrongLanguage={...card,card_info:{...card.card_info,language:'jap'}}
  await persistPage(connection,[wrongLanguage],set,[native],{fixture:5})
  const [reinserted]=await connection.execute('SELECT * FROM pokewallet_reference_quotes WHERE source_product_id=?',[card.id])
  const [relinked]=await connection.execute('SELECT * FROM pokewallet_printing_links WHERE source_product_id=?',[card.id])
  assert.equal(reinserted.length,0,'Contradictory language must not reinsert a revoked quote')
  assert.equal(relinked.length,0,'Contradictory language must not recreate a revoked link')
  console.log(JSON.stringify({contradictoryLanguageNotReinserted:true,revocationRollbackPreserved:true,explicitIdentityConflictRevoked:true,sessionLock:true,reservationBefore429:true,retryAfterPersisted:true,dbOnlyGet:true,rawOnly:true,emptyPricesPreserve:true,amountMinor:1230}))
 }finally{
  await connection.execute('DELETE FROM pokewallet_reference_quotes WHERE source_product_id=?',[card.id])
  await connection.execute('DELETE FROM pokewallet_printing_links WHERE source_product_id=?',[card.id])
  await connection.execute("UPDATE pokewallet_sync_state SET cursor=?::jsonb,reservations=?::jsonb,blocked_until=?,last_status=?,updated_at=? WHERE id='free'",[JSON.stringify(saved.cursor),JSON.stringify(saved.reservations),saved.blocked_until,saved.last_status,saved.updated_at])
  const [[restored]]=await connection.execute("SELECT id,cursor,reservations,blocked_until::text AS blocked_until,last_status,updated_at::text AS updated_at FROM pokewallet_sync_state WHERE id='free'")
  assert.deepEqual(restored,saved)
  console.log(JSON.stringify({syncStateRestored:true,reservedRequests:restored.reservations.length}))
  await connection.execute('SELECT pg_advisory_unlock(?)',[lockId]);connection.release()
  if(originalKey===undefined)delete process.env.POCKETBOOK_POKEWALLET_API_KEY;else process.env.POCKETBOOK_POKEWALLET_API_KEY=originalKey
  await close()
 }
}
main().catch(error=>{console.error(error.code||error.name,error.message);process.exitCode=1})
