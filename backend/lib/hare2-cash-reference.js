const {createHash}=require('node:crypto')
const {setTimeout:sleep}=require('node:timers/promises')
const mapping=require('./hare2-cash-reference-map.json')
const COMMIT='f4c5c759a18d154fba6de71d96c49a56eac73602',AGE=48*3600000
const fields=['catalog_key','source','source_product_id','source_variant_id','language','currency','amount_minor','condition_label','finish','edition','source_country','condition_note','inspection_required','payout_basis','language_proof','identity_proof','source_url','buying_quantity','observed_at','expires_at']
const timestamp=value=>value instanceof Date?value.getTime():Date.parse(value)
const jsonFields=new Set(['payout_basis','language_proof','identity_proof'])
const norm=s=>String(s??'').normalize('NFKC').replace(/\s+/gu,'').toLowerCase()
const num=s=>/^\d+$/.test(String(s))?String(Number(s)):''
const mapByKey=new Map(mapping.map(x=>[x.catalog_key,x]))
const COMPLETE_CATALOG=Symbol('validated Hare2 catalog')
const sourceError=(error,code)=>{if(!error.code)error.code=code;return error}
function decode(s){
 return s.replace(/&(amp|lt|gt|quot|apos|#39|#x[0-9a-f]+|#\d+);/gi,(all,x)=>{
  const basic={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",'#39':"'"}
  if(Object.hasOwn(basic,x))return basic[x]
  const code=x.toLowerCase().startsWith('#x')?parseInt(x.slice(2),16):Number(x.slice(1))
  return Number.isSafeInteger(code)&&code>0&&code<=0x10ffff?String.fromCodePoint(code):all
 })
}
function parseListPage(html){
 const total=html.match(/<span class="number">([\d,]+)<\/span><span class="count_suffix">件<\/span>/)?.[1]
 if(!total||!/^\d{1,3}(?:,\d{3})*$|^\d+$/.test(total))throw Error('Missing Hare2 catalog count')
 const rows=[]
 for(const match of html.matchAll(/<li class="list_item_cell[^>]*>([\s\S]*?)<\/li>/g)){
  const cell=match[1],id=cell.match(/<a href="https:\/\/www\.hare2buy\.com\/product\/(\d+)" class="item_data_link">/)?.[1]
  const name=cell.match(/<span class="goods_name">([^]*?)<\/span>/)?.[1]
  const price=cell.match(/<span class="figure"><span class="currency_label before_price">￥<\/span>([\d,]+)<\/span>/)?.[1]
  if(!id||!name||price===undefined||!/^\d{1,3}(?:,\d{3})*$|^\d+$/.test(price))throw Error('Invalid Hare2 card schema/currency')
  const amountMinor=Number(price.replaceAll(',',''))
  if(!Number.isSafeInteger(amountMinor)||amountMinor<0)throw Error('Invalid Hare2 JPY amount')
  const stock=cell.match(/<p class="stock(?: soldout)?">\s*([^<]*)\s*<\/p>/)?.[1]?.trim()
  if(!['買取募集中！','在庫なし','買取停止中'].includes(stock))throw Error('Unknown Hare2 stock state')
  rows.push({id,name:decode(name.replace(/<[^>]+>/g,'')).trim(),amountMinor,active:stock==='買取募集中！',currency:'JPY'})
 }
 const count=Number(total.replaceAll(',',''))
 if(!Number.isSafeInteger(count)||count<1||count>50000)throw Error('Invalid Hare2 total')
 return {total:count,rows}
}
function titleMatches(item){
 const p=item.identity_proof
 const match=item.source_name?.match(/^(.+?)\(([^()]*)\)\{([^{}]*)\}〈([^/〈〉]+)\/([^/〈〉]+)〉\[([^\[\]]+)\]$/)
 return match&&norm(match[1])===norm(p?.japaneseName)&&match[2]===p?.sellerRaritySymbol&&norm(match[6])===norm(p?.setCode)&&
  num(match[4])===num(p?.printedNumber)&&num(match[5])===num(p?.printedTotal)&&/[\u3040-\u30ff\u3400-\u9fff]/u.test(match[1])&&
  !/:|ミラー|マスターボール|モンスターボールミラー|リバース|ホロ|海外|英語|English|PSA|BGS|CGC|ARS|鑑定|1st|Edition/i.test(item.source_name)
}
function validProof(item){
 const p=item.identity_proof
 return /^tcgdex:ja:[\w.-]+$/.test(item.catalog_key)&&item.source==='hare2'&&item.language==='ja'&&item.currency==='JPY'&&item.source_country==='JP'&&
  item.source_variant_id===item.source_product_id&&/^\d+$/.test(item.source_product_id)&&item.edition==='standard'&&['n','h','r'].includes(item.finish)&&
  p?.catalogKey===item.catalog_key&&p?.officialSourceCommit===COMMIT&&p?.finishProof==='exactly_one_explicit_literal_plain_variant'&&p?.verifiedFinish===item.finish&&
  /^[a-f0-9]{64}$/.test(p?.officialSourceSha256)&&/^[a-f0-9]{64}$/.test(p?.officialVariantLiteralSha256)&&
  item.language_proof?.kind==='native_japanese_listing_and_official_exact_name'&&norm(item.language_proof.nativeName)===norm(p.japaneseName)&&titleMatches(item)
}
function buildCashRows(current,items=mapping,now=Date.now(),completion){
 const source=new Map(),keys=new Set()
 for(const r of current){if(!r?.id||source.has(r.id))throw Error('Duplicate Hare2 source product');source.set(r.id,r)}
 const rows=[]
 let matched=0
 for(const item of items){
  if(keys.has(item.catalog_key)||!validProof(item))throw Error('Invalid Hare2 pinned printing proof')
  keys.add(item.catalog_key)
  const r=source.get(item.source_product_id)
  if(!r){if(completion===COMPLETE_CATALOG)continue;throw Error('Incomplete Hare2 catalog: missing mapped product')}
  matched++
  if(norm(r.name)!==norm(item.source_name)||r.currency!=='JPY'||!Number.isSafeInteger(r.amountMinor)||r.amountMinor<0)throw Error('Changed Hare2 printing or JPY currency')
  if(r.active!==true||r.amountMinor===0)continue
  rows.push({...item,identity_proof:{...item.identity_proof,pageSha256:r.sourcePageSha256??item.identity_proof.pageSha256,sourcePage:r.sourcePage??item.identity_proof.sourcePage},amount_minor:r.amountMinor,observed_at:new Date(now).toISOString(),expires_at:new Date(now+AGE).toISOString()})
 }
 if(completion===COMPLETE_CATALOG&&items.length&&matched===0)throw Error('Hare2 catalog contains no mapped products')
 return rows
}
async function replaceCashRows(rows,pool,now=Date.now()){
 const c=await pool.getConnection()
 try{
  await c.beginTransaction()
  await c.execute('SELECT pg_advisory_xact_lock(706278021)')
  const [[latest]]=await c.execute("SELECT MAX(observed_at) AS observed FROM market_public_buylist_references WHERE source='hare2'")
  if(latest?.observed&&timestamp(latest.observed)>now){await c.rollback();return}
  await c.execute("DELETE FROM market_public_buylist_references WHERE source='hare2'")
  for(let i=0;i<rows.length;i+=100){
   const batch=rows.slice(i,i+100)
   await c.execute('INSERT INTO market_public_buylist_references ('+fields.join(',')+') VALUES '+batch.map(()=>'('+fields.map(f=>jsonFields.has(f)?'?::jsonb':'?').join(',')+')').join(','),
    batch.flatMap(r=>fields.map(f=>jsonFields.has(f)?JSON.stringify(r[f]):r[f])))
  }
  await c.commit()
 }catch(error){await c.rollback();throw error}finally{c.release()}
}
async function cashReferences({key,grade,country},options={}){
 if(country!=='JP'||grade!=='raw'||!/^tcgdex:ja:[\w.-]+$/.test(key))return []
 const item=mapByKey.get(key)
 if(!item||!validProof(item))return []
 const db=options.pool?null:require('./db')
 if(!(options.enabled??(db.dialect==='postgres'&&process.env.POCKETBOOK_MARKET_PRICE_HISTORY==='1')))return []
 const now=options.now??Date.now()
 try{
  const [rows]=await (options.pool??db.getPool()).execute("SELECT * FROM market_public_buylist_references WHERE catalog_key=? AND source='hare2' AND observed_at<=CURRENT_TIMESTAMP AND expires_at>CURRENT_TIMESTAMP AND observed_at>=CURRENT_TIMESTAMP-INTERVAL '48 hours'",[key])
  return rows.filter(r=>{
   const observed=timestamp(r.observed_at),expires=timestamp(r.expires_at)
   return r.source==='hare2'&&r.language==='ja'&&r.currency==='JPY'&&r.source_country==='JP'&&r.source_product_id===item.source_product_id&&r.source_variant_id===item.source_variant_id&&
    r.source_url===item.source_url&&r.finish===item.finish&&r.edition===item.edition&&r.inspection_required===true&&r.condition_label==='検品前'&&r.buying_quantity===null&&
    r.identity_proof?.officialSourceSha256===item.identity_proof.officialSourceSha256&&r.identity_proof?.officialVariantLiteralSha256===item.identity_proof.officialVariantLiteralSha256&&
    r.identity_proof?.officialSourceCommit===COMMIT&&r.identity_proof?.verifiedFinish===item.finish&&
    r.catalog_key===item.catalog_key&&r.identity_proof?.finishProof==='exactly_one_explicit_literal_plain_variant'&&
    norm(r.identity_proof?.japaneseName)===norm(item.identity_proof.japaneseName)&&r.identity_proof?.setCode===item.identity_proof.setCode&&
    r.identity_proof?.printedNumber===item.identity_proof.printedNumber&&r.identity_proof?.printedTotal===item.identity_proof.printedTotal&&
    r.identity_proof?.sellerRaritySymbol===item.identity_proof.sellerRaritySymbol&&/^[a-f0-9]{64}$/.test(r.identity_proof?.pageSha256)&&
    r.language_proof?.kind==='native_japanese_listing_and_official_exact_name'&&norm(r.language_proof?.nativeName)===norm(item.identity_proof.japaneseName)&&
    r.payout_basis?.japanResidentsOnly===true&&r.payout_basis?.method==='bank_transfer'&&r.payout_basis?.grossReferenceBeforeInspection===true&&
    Number.isSafeInteger(r.amount_minor)&&r.amount_minor>0&&Number.isFinite(observed)&&Number.isFinite(expires)&&observed<=now&&now-observed<=AGE&&expires>now&&expires<=observed+AGE
  }).map(r=>({source:'hare2',seller:'하레루야2',sourceCountry:'JP',kind:'cash_reference',currency:'JPY',amountMinor:r.amount_minor,
   url:r.source_url,observedAt:r.observed_at,expiresAt:r.expires_at,inspectionRequired:true,condition:'inspection_pending',finish:r.finish,edition:r.edition,
   label:'검수 전 현금 매입 기준가',conditionNote:'일본 거주자 대상 · 검수 후 감액 가능 · 은행 송금 기준(개별 수수료 미반영)',payoutBasis:r.payout_basis}))
 }catch(error){console.error('Hare2 cash reference lookup failed',error.code||'UNKNOWN');return []}
}
async function refreshCashReferences(now=Date.now(),options={}){
 const db=options.pool?null:require('./db')
 if(!(options.enabled??(db.dialect==='postgres'&&process.env.POCKETBOOK_MARKET_PRICE_HISTORY==='1')))return
 const fetcher=options.fetchBounded??require('./upstream').fetchBounded,rows=[],ids=new Set()
 let total=null,pages=1
 for(let page=1;page<=pages;page++){
  const url='https://www.hare2buy.com/product-list?num=120&page='+page
  let response,parsed
  try{response=await fetcher(url,{timeoutMs:25000,maxBytes:4194304,contentType:/^text\/html\b/i})}
  catch(error){throw sourceError(error,Number.isInteger(error.upstreamStatus)?'HARE2_HTTP_'+error.upstreamStatus:'HARE2_FETCH')}
  try{parsed=parseListPage(response.bytes.toString('utf8'))}
  catch(error){throw sourceError(error,'HARE2_LIST_PARSE')}
  if(total===null){total=parsed.total;pages=Math.ceil(total/120)}
  if(parsed.total!==total||parsed.rows.length!==(page<pages?120:total-(pages-1)*120))throw sourceError(Error('Incomplete Hare2 pagination'),'HARE2_PAGINATION')
  for(const row of parsed.rows){if(ids.has(row.id))throw sourceError(Error('Duplicate Hare2 paginated product'),'HARE2_DUPLICATE_PRODUCT');ids.add(row.id);rows.push({...row,sourcePage:url,sourcePageSha256:createHash('sha256').update(response.bytes).digest('hex')})}
  if(page<pages)await (options.sleep??sleep)(1000)
 }
 if(rows.length!==total)throw sourceError(Error('Incomplete Hare2 total'),'HARE2_TOTAL')
 let qualified
 try{qualified=buildCashRows(rows,options.mapping??mapping,now,COMPLETE_CATALOG)}
 catch(error){throw sourceError(error,'HARE2_IDENTITY')}
 await replaceCashRows(qualified,options.pool??db.getPool(),now)
 console.log('Hare2 cash references refreshed',qualified.length,'from',total,'products')
 return qualified.length
}
module.exports={parseListPage,buildCashRows,replaceCashRows,cashReferences,refreshCashReferences,hare2CashReferences:cashReferences,refreshHare2CashReferences:refreshCashReferences}
