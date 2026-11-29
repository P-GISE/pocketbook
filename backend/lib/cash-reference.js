const {setTimeout:sleep}=require('node:timers/promises')
const mapping=require('./trainers-cash-reference-map.json')
const SOURCE='trainers',URL='https://buy.trainers.kr/series/M3',MAX_AGE=48*3600000
const normalize=value=>String(value??'').replace(/\s+/gu,'').toLocaleLowerCase('ko')
const number=value=>/^\d+$/.test(String(value))?String(Number(value)):''
function parseCatalog(html){
 const values=[]
 for(const match of html.matchAll(/self\.__next_f\.push\((.*?)\)<\/script>/gs)){
  const chunk=JSON.parse(match[1]);if(typeof chunk[1]==='string')values.push(chunk[1])
 }
 const text=values.join('')
 const read=key=>{
  const token='"'+key+'":',i=text.indexOf(token)
  if(i<0)throw Error('Missing Trainers '+key)
  let start=i+token.length,depth=0,quoted=false,escape=false
  for(let p=start;p<text.length;p++){
   const char=text[p]
   if(quoted){if(escape)escape=false;else if(char==='\\')escape=true;else if(char==='"')quoted=false;continue}
   if(char==='"')quoted=true
   else if(char==='['||char==='{')depth++
   else if(char===']'||char==='}'){if(--depth===0)return JSON.parse(text.slice(start,p+1))}
  }
  throw Error('Invalid Trainers '+key)
 }
 const cards=read('allCards'),totals=read('totalByCode')
 if(!Array.isArray(cards)||!cards.length||!totals||typeof totals!=='object')throw Error('Invalid Trainers catalog')
 return {cards,totals}
}
function uniqueRows(rows){
 const index=new Map()
 for(const row of rows){
  if(!row||typeof row.id!=='string'||index.has(row.id))throw Error('Duplicate or invalid Trainers card')
  index.set(row.id,row)
 }
 return index
}
function identity(item,row,total){
 return row?.game==='pokemon'&&normalize(row.series)===normalize(item.setCode)&&normalize(row.name)===normalize(item.name)&&
  number(row.card_number)===item.number&&row.rarity===item.rarity&&total===item.total&&
  row.id===item.sourceId&&/^[a-z0-9]+-\d+$/.test(row.id)&&item.finish==='standard'&&row.min_grade_required===null
}
function available(row){
 if(row.suspended!==false||!Number.isSafeInteger(row.base_price)||row.base_price<=0)return false
 for(const field of ['remaining','base_remaining','buy_remaining']){
  if(Object.hasOwn(row,field)&&row[field]!==null&&(!Number.isSafeInteger(row[field])||row[field]<=0))return false
 }
 // Capped listings need an explicit remaining count; never infer remaining from a configured limit.
 if(row.buy_limit!=null&&!['remaining','base_remaining','buy_remaining'].some(f=>Number.isSafeInteger(row[f])&&row[f]>0))return false
 return true
}
function buildCashRows(catalog,current,items=mapping,now=Date.now()){
 const originals=uniqueRows(catalog.cards),prices=uniqueRows(current),seen=new Set(),result=[]
 for(const item of items){
  if(seen.has(item.key))throw Error('Duplicate Trainers catalog mapping')
  seen.add(item.key)
  const original=originals.get(item.sourceId),price=prices.get(item.sourceId)
  if(!/^pokemon-korea:ko:[A-Z0-9-]+$/.test(item.key)||!identity(item,original,catalog.totals[item.setCode])||
   !identity(item,price,catalog.totals[item.setCode])||!available(original)||!available(price))continue
  result.push({key:item.key,sourceId:item.sourceId,currency:'KRW',amountMinor:price.base_price,
   kind:'cash_reference',condition:'inspection_pending',url:'https://buy.trainers.kr/series/'+encodeURIComponent(item.setCode),
   observedAt:new Date(now).toISOString(),metadata:{condition:'inspection_pending',language:'ko',setCode:item.setCode,
    number:item.number,total:item.total,name:item.name,rarity:item.rarity,finish:item.finish,capacity:'not_confirmed',
    priceBasis:'base_cash_before_inspection',cashOrPoints:'cash',boostedPriceExcluded:true}})
 }
 return result
}
async function replaceCashRows(rows,pool){
 const connection=await pool.getConnection()
 try{
  await connection.beginTransaction()
  await connection.execute('SELECT pg_advisory_xact_lock(706278019)')
  const [[latest]]=await connection.execute("SELECT MAX(observed_at) AS observed FROM market_cash_references WHERE source='trainers'")
  if(rows.length&&latest?.observed&&Date.parse(latest.observed)>Date.parse(rows[0].observedAt)){await connection.rollback();return}
  await connection.execute("DELETE FROM market_cash_references WHERE source='trainers'")
  for(let i=0;i<rows.length;i+=200){
   const batch=rows.slice(i,i+200)
   await connection.execute('INSERT INTO market_cash_references (catalog_key,source,source_card_id,currency,amount_minor,source_url,observed_at,metadata) VALUES '+batch.map(()=>'(?,?,?,?,?,?,?,?::jsonb)').join(','),
    batch.flatMap(r=>[r.key,SOURCE,r.sourceId,r.currency,r.amountMinor,r.url,r.observedAt,JSON.stringify(r.metadata)]))
  }
  await connection.commit()
 }catch(error){await connection.rollback();throw error}finally{connection.release()}
}
async function cashReferences({key,grade,country},options={}){
 const db=options.pool?null:require('./db')
 const enabled=options.enabled??(db.dialect==='postgres'&&process.env.POCKETBOOK_MARKET_PRICE_HISTORY==='1')
 if(!enabled||country!=='KR'||grade!=='raw'||!/^pokemon-korea:ko:[A-Z0-9-]+$/.test(key))return []
 const item=mapping.find(row=>row.key===key)
 if(!item)return []
 const now=options.now??Date.now()
 try{
  const [rows]=await (options.pool??db.getPool()).execute("SELECT source_card_id,currency,amount_minor,source_url,observed_at,metadata FROM market_cash_references WHERE catalog_key=? AND source='trainers' AND observed_at>=CURRENT_TIMESTAMP-INTERVAL '48 hours' AND observed_at<=CURRENT_TIMESTAMP",[key])
  return rows.filter(r=>r.source_card_id===item.sourceId&&r.currency==='KRW'&&Number.isSafeInteger(r.amount_minor)&&r.amount_minor>0&&
   Number.isFinite(Date.parse(r.observed_at))&&Date.parse(r.observed_at)<=now&&now-Date.parse(r.observed_at)<=MAX_AGE&&r.metadata?.condition==='inspection_pending'&&r.metadata?.priceBasis==='base_cash_before_inspection'&&r.metadata?.finish===item.finish&&normalize(r.metadata?.name)===normalize(item.name)&&r.metadata?.setCode===item.setCode&&r.metadata?.number===item.number&&r.metadata?.total===item.total&&
   r.source_url==='https://buy.trainers.kr/series/'+encodeURIComponent(item.setCode)).map(r=>({source:'trainers',sourceCountry:'KR',inspectionRequired:true,conditionNote:'국내 매입처 기준 · 검수 전 현금 기준가 · 상태 검수 후 감액될 수 있습니다',seller:'트레이너스',kind:'cash_reference',
    label:'검수 전 현금 매입 기준가',currency:r.currency,amountMinor:r.amount_minor,url:r.source_url,observedAt:r.observed_at,
    condition:'inspection_pending',notice:'실물 검수 후 상태에 따라 감액되거나 매입이 거절될 수 있습니다. 확정 매입가가 아닙니다.'}))
 }catch(error){console.error('Cash reference lookup failed',error.code||'UNKNOWN');return []}
}
async function refreshCashReferences(now=Date.now(),options={}){
 const db=options.pool?null:require('./db')
 if(!(options.enabled??(db.dialect==='postgres'&&process.env.POCKETBOOK_MARKET_PRICE_HISTORY==='1')))return
 const fetcher=options.fetchBounded??require('./upstream').fetchBounded
 const response=await fetcher(URL,{timeoutMs:20000,maxBytes:4194304,contentType:/^text\/html\b/i})
 const catalog=parseCatalog(response.bytes.toString('utf8'))
 if(catalog.cards.length<1000)throw Error('Incomplete Trainers catalog')
 const ids=new Set(catalog.cards.map(x=>x.id))
 if(mapping.some(x=>!ids.has(x.sourceId)))throw Error('Incomplete Trainers catalog: missing mapped card')
 const expected=mapping.map(x=>x.sourceId)
 const current=[]
 for(let i=0;i<expected.length;i+=100){
  const ids=expected.slice(i,i+100)
  const result=await fetcher('https://buy.trainers.kr/api/cards/prices',{timeoutMs:20000,maxBytes:1048576,contentType:/^application\/json\b/i,
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids})})
  const parsed=JSON.parse(result.bytes.toString('utf8'))
  if(!Array.isArray(parsed.cards)||parsed.cards.length!==ids.length||parsed.cards.some(x=>!ids.includes(x.id)))throw Error('Incomplete Trainers prices')
  current.push(...parsed.cards)
  if(i+100<expected.length)await (options.sleep??sleep)(1000)
 }
 const rows=buildCashRows(catalog,current,mapping,now)
 await replaceCashRows(rows,options.pool??db.getPool())
 console.log('Trainers cash references refreshed',rows.length)
 return rows.length
}
module.exports={parseCatalog,buildCashRows,replaceCashRows,cashReferences,refreshCashReferences}
