const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module')
const foil=require('../lib/foilcity-expanded-offers'),base=path.resolve(__dirname,'../lib')
function history(provider,pool){
 const filename=path.join(base,'market-price-history.js'),m=new Module(filename,module),normal=m.require.bind(m)
 const other={refreshCashReferences:async()=>{},refreshOffers:async()=>{},refreshReferences:async()=>{}}
 const overrides={'./db':{dialect:'postgres',getPool:()=>pool},'./foilcity-expanded-offers':provider,
  './purchase-offers':{snapshotMarkets:async()=>[{key:'other:card',country:'US',grade:'raw'}],isFoilCityMarket:()=>false,isClutchMarket:()=>false,isGames401Market:()=>false,
   purchaseOffers:async()=>({totals:[{currency:'USD',seller:'Other shop',url:'https://example.com/card',amountMinor:1234}],buyback:null})}}
 m.filename=filename;m.paths=Module._nodeModulePaths(base)
 m.require=id=>Object.hasOwn(overrides,id)?overrides[id]:id.startsWith('./')?other:normal(id)
 m._compile(fs.readFileSync(filename,'utf8'),filename);return m.exports
}
function scenario(mode){
 const start=Date.parse('2026-11-29T15:01:00Z'),writes=[],events=[],calls=[],snapshots=[];let now=start
 const client={beginTransaction:async()=>events.push('begin'),rollback:async()=>events.push('rollback'),release(){},commit:async()=>events.push('commit'),execute:async(sql,args)=>{
  if(sql.includes('GREATEST'))return [[{observed:mode==='older'?new Date(start+86400000).toISOString():mode==='subsecond-older'?new Date(now+1):null}]]
  if(sql.startsWith('INSERT INTO market_foilcity_purchase_offers')&&mode==='write-failure')throw Error('injected replacement failure')
  if(sql.startsWith('INSERT INTO market_foilcity_purchase_offers'))snapshots.push(args)
  return [[]]
 }}
 const pool={getConnection:async()=>client,execute:async(sql,args)=>{assert(sql.includes('ON CONFLICT DO NOTHING'));assert(events.includes('commit')||mode);for(let i=0;i<args.length;i+=9)writes.push(args.slice(i,i+9));return [[]]}}
 const provider=foil.createProvider({clock:()=>now,sleep:async ms=>{now+=ms},getPool:()=>pool,fetchBounded:async(url,options)=>{
  calls.push(url);assert.equal(options.timeoutMs,15000)
  if(mode==='source-failure')throw Error('injected source failure')
  const ref=foil.manifest.references.find(r=>r.sourceURL===url)
  return {bytes:fs.readFileSync(path.join(__dirname,'fixtures','foilcity-'+ref.productId+'.html'))}
 }})
 return {start,writes,events,calls,snapshots,provider,pool,now:()=>now}
}
test('daily history captures every approved known-shipping delivery once from the committed batch without a second merchant pass',async()=>{
 const s=scenario();await history(s.provider,s.pool).refresh(s.start)
 assert.equal(s.calls.length,foil.manifest.references.length);assert(s.now()-s.start>300000)
 const rows=s.writes.filter(r=>r[5].startsWith('Foil City Cards · NM'))
 assert.equal(rows.length,foil.manifest.references.length-2)
 assert.equal(new Set(rows.map(r=>r[0])).size,foil.manifest.references.length-2)
 for(const row of rows){
  const ref=foil.manifest.references.find(r=>r.catalogKey===row[0]);assert(ref)
  const label=ref.specialFoilReview?.foil==='gold'?' · 골드 홀로':ref.specialFoilReview?.foil==='rainbow'?' · 레인보우 홀로':''
  assert.deepEqual(row.slice(1,8),['CA','raw','purchase','CAD','Foil City Cards · NM'+label,ref.sourceURL,'2026-11-30'])
  assert(Number.isSafeInteger(row[8])&&row[8]>0)
  const snapshot=s.snapshots.find(r=>r[1]===row[0]);assert.equal(row[8],snapshot[10]+snapshot[13]);assert.equal(snapshot[8],'Foil City Cards · NM')
 }
 const unknown=s.snapshots.filter(r=>r[13]===null);assert.equal(unknown.length,2)
 for(const snapshot of unknown)assert(!rows.some(r=>r[0]===snapshot[1]))
 assert.equal(s.snapshots[0][16],new Date(s.start).toISOString())
 assert.deepEqual(rows.find(r=>r[0]===foil.manifest.references[0].catalogKey).slice(8),[5025])
 assert.deepEqual(s.writes.filter(r=>r[0]==='other:card'),[['other:card','US','raw','purchase','USD','Other shop','https://example.com/card','2026-11-30',1234]])
})
for(const mode of ['older','subsecond-older','write-failure','source-failure'])test(mode+' does not capture rejected batch history and preserves other providers',async()=>{
 const s=scenario(mode),old=console.error;console.error=()=>{}
 try{await history(s.provider,s.pool).refresh(s.start)}finally{console.error=old}
 assert.equal(s.writes.length,1);assert.equal(s.writes[0][0],'other:card');assert(!s.events.includes('commit'))
 assert.equal(s.calls.length,mode==='source-failure'?1:foil.manifest.references.length)
})
test('history database failure after a committed batch propagates for the existing daily retry',async()=>{
 const s=scenario(),failure=Error('injected history insert failure'),old=console.error
 s.pool.execute=async(sql,args)=>{if(args[0]!=='other:card')throw failure;return [[]]};console.error=()=>{}
 try{await assert.rejects(history(s.provider,s.pool).refresh(s.start),error=>error===failure)}finally{console.error=old}
 assert(s.events.includes('commit'));assert.equal(s.calls.length,foil.manifest.references.length)
})
