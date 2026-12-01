const {sameNativeSet}=require('../../backend/lib/pokewallet-reference')
const {readManifest}=require('./pokewallet-collect.cjs')
function buildEvidence(entries,sets){
 const owners=new Map(),grouped=new Map()
 for(const row of entries){
  const id=row.provider+':'+row.providerProductId
  if(!owners.has(id))owners.set(id,new Set())
  owners.get(id).add(row.key)
 }
 for(const row of entries){
  if(!/^tcgdex:en:[^\s:]+$/.test(row.key)||row.language!=='en'||!['TCGplayer','Cardmarket'].includes(row.provider)||
   !/^[1-9]\d*$/.test(row.providerProductId)||owners.get(row.provider+':'+row.providerProductId).size!==1||
   !/^[A-Za-z]*\d+[A-Za-z]*$/.test(row.number||'')||!/^[A-Za-z]*\d+[A-Za-z]*$/.test(row.total||'')||!['n','h','r'].includes(row.finish)||!row.name)continue
  if(!grouped.has(row.key))grouped.set(row.key,[])
  grouped.get(row.key).push(row)
 }
 const result=[]
 for(const [key,rows] of grouped){
  if(!rows.some(r=>r.provider==='TCGplayer')||new Set(rows.map(r=>r.number+'|'+r.total+'|'+r.name)).size!==1)continue
  const matches=sets.filter(s=>s.language==='eng'&&/^[1-9]\d*$/.test(String(s.set_id))&&typeof s.set_code==='string'&&/^[-A-Za-z0-9.]{1,32}$/.test(s.set_code)&&rows.every(r=>sameNativeSet(r,s)))
  if(matches.length===1)result.push({key,native_entries:rows,source_set:matches[0]})
 }
 return result
}
async function ingest(pool,entries,registry){
 if(registry.success!==true||!Array.isArray(registry.data)||registry.total!==registry.data.length||registry.data.length>2000||new Set(registry.data.map(s=>String(s.set_id))).size!==registry.data.length)throw Error('Invalid registry')
 const evidence=buildEvidence(entries,registry.data),c=await pool.getConnection();let written=0
 try{
  await c.beginTransaction()
  for(const row of evidence){
   const [result]=await c.execute('INSERT INTO pokewallet_native_evidence(catalog_key,native_entries,source_set) SELECT ?,?::jsonb,?::jsonb WHERE EXISTS(SELECT 1 FROM market_printings WHERE catalog_key=?) ON CONFLICT(catalog_key) DO UPDATE SET native_entries=EXCLUDED.native_entries,source_set=EXCLUDED.source_set',[row.key,JSON.stringify(row.native_entries),JSON.stringify(row.source_set),row.key]);written+=result.affectedRows
  }
  await c.commit();return {eligible:evidence.length,written}
 }catch(error){await c.rollback();throw error}finally{c.release()}
}
module.exports={buildEvidence,ingest}
if(require.main===module){
 const {getPool,close}=require('../../backend/lib/db'),fs=require('node:fs'),args=process.argv.slice(2)
 Promise.resolve().then(()=>{
  const path=args[args.indexOf('--registry')+1]
  if(fs.statSync(path).size>4194304)throw Error('Registry too large')
  return ingest(getPool(),readManifest(args[args.indexOf('--manifest')+1]),JSON.parse(fs.readFileSync(path,'utf8')))
 }).then(value=>console.log(JSON.stringify(value))).catch(()=>{console.error('Native evidence ingest failed');process.exitCode=1}).finally(close)
}
