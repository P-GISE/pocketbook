const {postgres,now:sqlNow,upsert}=require('./catalog-sql')
const {getPool}=require('./db')
const {download,priceRows}=require('./catalog-sync')
const {withPurchaseLinks}=require('./market-links')
const {filterCardmarketQuotes}=require('./cardmarket-price-holds')
const pending=new Map()
async function storedPrices(id){
    const [rows]=await getPool().execute(`SELECT p.provider,p.variant,p.price_type AS type,p.currency,p.amount,p.observed_at AS ${postgres?'"observedAt"':'observedAt'} FROM price_quotes p JOIN (SELECT provider,variant,price_type,MAX(observed_at) AS latest FROM price_quotes WHERE card_id=? GROUP BY provider,variant,price_type) last ON p.provider=last.provider AND p.variant=last.variant AND p.price_type=last.price_type AND p.observed_at=last.latest WHERE p.card_id=?`,[id,id])
    return rows.map(p=>({...p,amount:Number(p.amount)}))
}
async function getCardPrices(id,{force=false}={}){
    if(pending.has(String(id)))return pending.get(String(id))
    const job=refresh(id,force).finally(()=>pending.delete(String(id)))
    pending.set(String(id),job)
    return job
}
async function refresh(id,force){
    const pool=getPool()
    const [[card]]=await pool.execute("SELECT l.external_card_id,l.language_code,l.source_id,l.raw_payload,c.variants FROM card_source_links l JOIN data_sources s ON s.id=l.source_id JOIN catalog_cards c ON c.id=l.card_id WHERE l.card_id=? AND s.code='tcgdex' LIMIT 1",[id])
    if(!card){
        const [[existing]]=await pool.execute('SELECT id FROM catalog_cards WHERE id=?',[id])
        if(existing)return {prices:[],status:'unsupported_source',checkedAt:null,lastSuccessAt:null,stale:false,cached:false,preferredVariant:'unspecified'}
        const error=Error('DB에 연결된 포켓몬 카드가 없습니다.');error.status=404;throw error
    }
    const [[check]]=await pool.execute('SELECT checked_at,last_success_at,status FROM card_price_status WHERE card_id=?',[id])
    const age=check?Date.now()-new Date(check.checked_at).getTime():Infinity
    const variants=typeof card.variants==='string'?JSON.parse(card.variants):card.variants
    const preferredVariant=variants?.holo&&!variants?.normal?'holo':'unspecified'
    let payload=typeof card.raw_payload==='string'?JSON.parse(card.raw_payload):card.raw_payload
    const key=`tcgdex:${card.language_code}:${card.external_card_id}`
    const checkedQuotes=quotes=>filterCardmarketQuotes(key,quotes,payload?.pricing?.cardmarket?.idProduct||payload?.thirdParty?.cardmarket)
    // Stored rows have no product provenance; today's payload cannot authorize yesterday's quote.
    const linkedPrices=async()=>withPurchaseLinks(filterCardmarketQuotes(key,await storedPrices(id)),payload)
    if(age<(force?15000:60000))return {prices:check.status==='no_data'?[]:await linkedPrices(),checkedAt:check.checked_at,lastSuccessAt:check.last_success_at,stale:check.status==='failed',cached:true,preferredVariant}
    let stale=false,noData=false,freshPrices=null
    const checkedAt=new Date()
    try {
        const source=await download(`https://api.tcgdex.net/v2/${encodeURIComponent(card.language_code)}/cards/${encodeURIComponent(card.external_card_id)}`)
        if(source.id!==card.external_card_id)throw Error('Card identity mismatch')
        payload=source
        const quotes=checkedQuotes(priceRows(source))
        noData=!quotes.length
        const connection=await pool.getConnection()
        try {
            await connection.beginTransaction()
            for(const p of quotes)await connection.execute(`INSERT INTO price_quotes(card_id,source_id,provider,variant,price_type,currency,amount,observed_at,fetched_at) VALUES(?,?,?,?,?,?,?,?,${sqlNow})`+upsert(["card_id","provider","variant","price_type","observed_at"],["amount","fetched_at"]),[id,card.source_id,p.provider,p.variant,p.type,p.currency,p.amount,p.date])
            await connection.execute(`INSERT INTO card_price_status(card_id,checked_at,last_success_at,status) VALUES(?,${sqlNow},${sqlNow},?)`+upsert(["card_id"],["checked_at","last_success_at","status"]),[id,noData?'no_data':'success'])
            await connection.commit()
            freshPrices=withPurchaseLinks(quotes.map(({date,...quote})=>({...quote,observedAt:date})),payload)
        }catch(error){await connection.rollback();throw error}finally{connection.release()}
    }catch{
        stale=true
        await pool.execute(`INSERT INTO card_price_status(card_id,checked_at,status) VALUES(?,${sqlNow},'failed')`+upsert(["card_id"],["checked_at","status"]),[id])
    }
    return {prices:noData?[]:freshPrices||await linkedPrices(),checkedAt,lastSuccessAt:stale?check?.last_success_at||null:checkedAt,stale,cached:false,preferredVariant}
}
module.exports={getCardPrices}
