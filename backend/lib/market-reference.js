const {getPool,dialect}=require('./db')
const {fetchBounded}=require('./upstream')
const mapping=require('./cardmarket-reference-map.json')
const {isExpectedCardmarketProduct}=require('./cardmarket-price-holds')
const priceUrl='https://downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_6.json'
const productsUrl='https://downloads.s3.cardmarket.com/productCatalog/productList/products_singles_6.json'
const maxAge=7*24*60*60*1000
const allowedQuotes=new Set(mapping.map(item=>JSON.stringify([item.key,item.productId,item.finish,item.field])))

function validateSnapshot(snapshot,field,now=Date.now()){
    const updated=Date.parse(snapshot?.createdAt)
    if(!Number.isFinite(updated)||updated>now+5*60*1000||now-updated>maxAge||!Array.isArray(snapshot[field]))
        throw Error('Invalid Cardmarket snapshot')
    return new Date(updated).toISOString()
}

function priceRows(products,prices,now=Date.now()){
    validateSnapshot(products,'products',now)
    const updated=validateSnapshot(prices,'priceGuides',now)
    const productIdentities=new Map()
    for(const product of products.products){
        if(!Number.isSafeInteger(product?.idProduct))continue
        const previous=productIdentities.get(product.idProduct)
        if(previous&&(previous.name!==product.name||previous.idExpansion!==product.idExpansion||
            previous.idCategory!==product.idCategory))throw Error('Conflicting duplicate Cardmarket product identity')
        productIdentities.set(product.idProduct,product)
    }
    const quotes=new Map()
    for(const row of prices.priceGuides){
        if(!Number.isSafeInteger(row?.idProduct)||quotes.has(row.idProduct))throw Error('Duplicate Cardmarket product')
        quotes.set(row.idProduct,row)
    }
    const rows=[]
    for(const item of mapping){
        if(!isExpectedCardmarketProduct(item.key,item.productId))continue
        const product=productIdentities.get(item.productId)
        if(product?.idCategory!==51||product.name!==item.expectedProductName||
            product.idExpansion!==item.expectedExpansionId)continue
        const quote=quotes.get(item.productId)
        const value=quote?.[item.field]
        const amount=typeof value==='number'&&Number.isFinite(value)?Math.round(value*100):0
        if(value<=0||!Number.isSafeInteger(amount)||amount<=0||Math.abs(value*100-amount)>0.000001)continue
        if(item.finish==='r'&&!(quote['low-holo']>0))continue
        rows.push([item.key,'cardmarket',item.productId,item.finish,item.field,'EUR',amount,updated])
    }
    if(!rows.length)throw Error('Cardmarket snapshot has no mapped prices')
    return {rows,updated}
}

async function referenceQuotes({key,grade}){
    if(dialect!=='postgres'||process.env.POCKETBOOK_MARKET_PRICE_HISTORY!=='1'||grade!=='raw'||
        !(key==='tcgdex:en:exu-!'||/^tcgdex:(en|ja):[-.\w]+$/.test(key)))return []
    try{
        const [rows]=await getPool().execute("SELECT product_id,finish,field,amount_minor,source_updated_at FROM market_reference_quotes WHERE catalog_key=? AND source='cardmarket' AND source_updated_at>=CURRENT_TIMESTAMP-INTERVAL '7 days' AND source_updated_at<=CURRENT_TIMESTAMP+INTERVAL '5 minutes' ORDER BY finish,product_id",[key])
        return rows.filter(r=>Number.isSafeInteger(r.amount_minor)&&r.amount_minor>0&&
            isExpectedCardmarketProduct(key,r.product_id)&&
            allowedQuotes.has(JSON.stringify([key,r.product_id,r.finish,r.field]))).map(r=>({
            source:'Cardmarket',currency:'EUR',amountMinor:r.amount_minor,
            finish:{n:'일반',h:'홀로',r:'리버스 홀로'}[r.finish],
            observedAt:r.source_updated_at,productId:r.product_id,url:'https://www.cardmarket.com/Pokemon/Products?idProduct='+r.product_id,
            languageScope:'mixed',kind:'market_reference'
        }))
    }catch(error){
        console.error('Market reference lookup failed',error.code||'UNKNOWN')
        return []
    }
}

async function refreshReferences(now=Date.now()){
    if(dialect!=='postgres'||process.env.POCKETBOOK_MARKET_PRICE_HISTORY!=='1')return
    const options={timeoutMs:30000,maxBytes:33554432,contentType:/^application\/json\b/i,
        headers:{'User-Agent':'Pocketbook/1.0 (daily market reference sync)'}}
    const productResponse=await fetchBounded(productsUrl,options)
    const priceResponse=await fetchBounded(priceUrl,options)
    const snapshot=priceRows(JSON.parse(productResponse.bytes.toString('utf8')),JSON.parse(priceResponse.bytes.toString('utf8')),now)
    const connection=await getPool().getConnection()
    try{
        await connection.beginTransaction()
        await connection.execute("SELECT pg_advisory_xact_lock(706278004)")
        const [[latest]]=await connection.execute("SELECT MAX(source_updated_at) AS updated FROM market_reference_quotes WHERE source='cardmarket'")
        if(latest?.updated&&Date.parse(latest.updated)>Date.parse(snapshot.updated)){
            await connection.rollback()
            return
        }
        await connection.execute("DELETE FROM market_reference_quotes WHERE source='cardmarket'")
        for(let i=0;i<snapshot.rows.length;i+=500){
            const batch=snapshot.rows.slice(i,i+500)
            await connection.execute('INSERT INTO market_reference_quotes (catalog_key,source,product_id,finish,field,currency,amount_minor,source_updated_at) VALUES '+batch.map(()=>'(?,?,?,?,?,?,?,?)').join(','),batch.flat())
        }
        await connection.commit()
        console.log('Cardmarket reference refreshed',snapshot.updated,snapshot.rows.length)
    }catch(error){
        await connection.rollback()
        throw error
    }finally{
        connection.release()
    }
}

module.exports={priceRows,validateSnapshot,referenceQuotes,refreshReferences}
