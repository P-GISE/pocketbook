const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const enabled=process.env.CARDMARKET_HOLD_QA==='1'
test('actual PostgreSQL prevents legacy bad-SKU reinsertion without harming other references',{skip:!enabled},async()=>{
 assert.match(process.env.DB_NAME||'',/^qa_cm_holds(?:_|$)/,'Use a dedicated QA database')
 const {createRequire}=require('node:module'),{Client}=createRequire('/app/backend/lib/db.js')('pg')
 const client=new Client({host:process.env.DB_HOST,port:Number(process.env.DB_PORT||5432),
  user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME})
 const held=JSON.parse(fs.readFileSync('/fixtures/held.json'))
 const legacy=JSON.parse(fs.readFileSync('/fixtures/old-rows.json'))
 const pair=row=>row[0]+'|'+row[2]
 const pairs=new Set(held.map(r=>r.key+'|'+r.productId))
 const columns=['catalog_key','source','product_id','finish','field','currency','amount_minor','source_updated_at']
 const hash=rows=>crypto.createHash('sha256').update(JSON.stringify(rows)).digest('hex')
 const queryRows=async()=>client.query('SELECT '+columns.join(',')+' FROM public.market_reference_quotes ORDER BY catalog_key,source,product_id,finish,field').then(r=>r.rows)
 const unaffected=rows=>rows.filter(r=>!pairs.has(r.catalog_key+'|'+r.product_id)||r.source!=='cardmarket')
 const insert=async rows=>{
  const values=rows.flat(),args=rows.map((r,i)=>'('+r.map((_,j)=>'$'+(i*columns.length+j+1)).join(',')+')').join(',')
  return client.query('INSERT INTO public.market_reference_quotes('+columns.join(',')+') VALUES '+args,values)
 }
 await client.connect()
 try{
  await client.query('CREATE TABLE public.market_reference_quotes(catalog_key text NOT NULL,source text NOT NULL,product_id integer NOT NULL,finish text NOT NULL,field text NOT NULL,currency text NOT NULL,amount_minor bigint NOT NULL,source_updated_at timestamptz NOT NULL,PRIMARY KEY(catalog_key,source,product_id,finish))')
  await client.query('GRANT SELECT,INSERT,UPDATE,DELETE ON public.market_reference_quotes TO pocketbook_app')
  for(let i=0;i<legacy.length;i+=500)await insert(legacy.slice(i,i+500))
  const other=[held[0].key,'other',held[0].productId,held[0].finish,held[0].field,'EUR',777,new Date().toISOString()]
  await insert([other])
  const before=await queryRows(),checksum=hash(unaffected(before))
  const pocketBefore=await client.query("SELECT md5(string_agg(provider||language||external_id||name,E'\\n' ORDER BY provider,language,external_id)) AS checksum,count(*)::int AS n FROM pocketbook_ocr.reference_text")
  await client.query(fs.readFileSync(path.join(__dirname,'../backend/sql/postgres/022-cardmarket-identity-holds.sql'),'utf8'))
  // Simulate a legacy refresh after the administrator has already removed held data.
  const bad=legacy.filter(row=>pairs.has(pair(row)))
  assert.equal(bad.length,42)
  for(const row of bad)await client.query('DELETE FROM public.market_reference_quotes WHERE catalog_key=$1 AND source=$2 AND product_id=$3',[row[0],row[1],row[2]])
  await client.query('SET ROLE pocketbook_app')
  try{assert.equal((await insert(bad)).rowCount,0,'Legacy INSERT must succeed with zero admitted bad rows')}
  finally{await client.query('RESET ROLE')}
  const registry=await client.query('SELECT * FROM public.market_reference_holds ORDER BY catalog_key,product_id,finish,field')
  assert.equal(registry.rowCount,42)
  const after=await queryRows();assert.equal(hash(unaffected(after)),checksum)
  assert.equal(after.filter(r=>r.source==='cardmarket'&&pairs.has(r.catalog_key+'|'+r.product_id)).length,0)
  assert.ok(after.some(r=>r.catalog_key==='tcgdex:en:pl3-7'&&r.product_id===278698&&r.finish==='r'))
  assert.ok(after.some(r=>r.source==='other'&&r.product_id===held[0].productId))
  console.log('PASS exact bad pairs blocked; nonheld full-snapshot checksum and valid Metagross reverse preserved')
  const different=['tcgdex:en:swsh12-186','cardmarket',held[0].productId,'n','trend','EUR',123,new Date().toISOString()]
  await client.query('SET ROLE pocketbook_app')
  try{
   assert.equal((await insert([different])).rowCount,1,'Same PID with a different catalog key must remain allowed')
   assert.equal((await client.query('UPDATE public.market_reference_quotes SET catalog_key=$1 WHERE catalog_key=$2 AND source=$3 AND product_id=$4',[held[0].key,different[0],different[1],different[2]])).rowCount,0,'Legacy UPDATE into a held pair must be ignored')
   await assert.rejects(client.query('UPDATE public.market_reference_holds SET reason=reason WHERE FALSE'),e=>e.code==='42501')
   assert.equal((await insert([[held[0].key,'cardmarket',held[0].productId,'r','trend-holo','EUR',1,new Date().toISOString()]])).rowCount,0,'Every finish/field of the bad pair must be blocked')
  }finally{await client.query('RESET ROLE')}
  const rights=await client.query("SELECT has_table_privilege('pocketbook_app','public.market_reference_holds','SELECT') AS read,has_table_privilege('pocketbook_app','public.market_reference_holds','INSERT') AS insert,has_table_privilege('pocketbook_app','public.market_reference_holds','UPDATE') AS update,has_table_privilege('pocketbook_app','public.market_reference_holds','DELETE') AS delete")
  assert.deepEqual(rights.rows[0],{read:true,insert:false,update:false,delete:false})
  const registryHash=hash(registry.rows),stableRows=hash(await queryRows())
  await client.query(fs.readFileSync(path.join(__dirname,'../backend/sql/postgres/022-cardmarket-identity-holds.sql'),'utf8'))
  assert.equal(hash((await client.query('SELECT * FROM public.market_reference_holds ORDER BY catalog_key,product_id,finish,field')).rows),registryHash)
  assert.equal(hash(await queryRows()),stableRows)
  assert.deepEqual((await client.query("SELECT md5(string_agg(provider||language||external_id||name,E'\\n' ORDER BY provider,language,external_id)) AS checksum,count(*)::int AS n FROM pocketbook_ocr.reference_text")).rows,pocketBefore.rows)
  console.log('PASS registry SELECT-only role, second migration no drift, all 57627 OCR source records unchanged')
 }finally{await client.end()}
})
