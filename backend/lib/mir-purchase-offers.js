const manifest=require('./mir-purchase-map.json')
const physicalApproval=require('./mir-physical-approval-20261201.json')
const physicalPhotos=new Map()
const singlePhotoKeys={
    'single-mir-2026-00000471':'pokemon-korea:ko:BS2022010029',
    'single-mir-2026-00000481':'pokemon-korea:ko:BS2022010022',
    'single-mir-2026-00000482':'pokemon-korea:ko:BS2022010043'
}
if(physicalApproval.version!==4||physicalApproval.recordCount!==65||physicalApproval.keyCount!==38||
    !Array.isArray(physicalApproval.records)||physicalApproval.records.length!==65||new Set(physicalApproval.records.map(r=>r?.key)).size!==38)throw Error('Invalid MIR physical approval')
for(const row of physicalApproval.records){
    if(!row?.product)throw Error('Invalid MIR physical approval')
    const ref=manifest.products.find(x=>x.product.id===row.product.id),proof=row.physicalEvidence,urls=proof?.sourceImageUrls
    const singlePhoto=singlePhotoKeys[row.product.handle]===row.key
    if(!ref||ref.key!==row.key||physicalPhotos.has(row.product.id)||!Array.isArray(urls)||urls.length!==(singlePhoto?1:2)||
        (singlePhoto&&proof?.manualReview?.review!=='s10b-r-holo-finite-20261201b')||
        urls.some(u=>typeof u!=='string'||!u.startsWith('https://api.mirtcg.com/static/'))||
        JSON.stringify(ref.product.images)!==JSON.stringify(urls)||JSON.stringify(row.product.images)!==JSON.stringify(urls)||
        proof.sourcePhotoUrl!==urls[0]||!/^[a-f0-9]{64}$/.test(proof.sourcePhotoSha256)||
        ref.official.physicalPhotoSha256!==proof.sourcePhotoSha256)throw Error('Unbound MIR physical photo approval')
    physicalPhotos.set(row.product.id,{key:row.key,urls})
}
const source='mir-tcg'
const catalogURL='https://mirtcg.com/ko/cards/pokemon-card-korean'
const ttl=300000
const byKey=new Map()
for(const row of manifest.products){const group=byKey.get(row.key)||[];group.push(row);byKey.set(row.key,group)}
function parseCatalog(html){
    const chunks=[]
    for(const m of html.matchAll(/self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g)){
        const chunk=JSON.parse(m[1]);if(chunk[0]===1&&typeof chunk[1]==='string')chunks.push(chunk[1])
    }
    const flight=chunks.join('')
    const marker='"products":[';const start=flight.indexOf(marker)
    if(start<0||flight.indexOf(marker,start+marker.length)!==-1)throw Error('Missing or ambiguous MIR catalog')
    const tail=flight.slice(start+marker.length-1)
    let depth=0,string=false,escape=false,end=-1
    for(let n=0;n<tail.length;n++){
        const c=tail[n]
        if(string){if(escape)escape=false;else if(c==='\\')escape=true;else if(c==='"')string=false;continue}
        if(c==='"')string=true;else if(c==='['||c==='{')depth++;else if(c===']'||c==='}'){if(--depth===0){end=n+1;break}}
    }
    if(end<0)throw Error('Truncated MIR catalog')
    const products=JSON.parse(tail.slice(0,end))
    const counts=[...html.matchAll(/>(\d+)개 제품<\/p>/g)].map(m=>Number(m[1]))
    const lists=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1])).filter(x=>x['@type']==='ItemList')
    if(counts.length!==1||counts[0]!==products.length||!products.length||lists.length!==1||lists[0].itemListElement?.length!==products.length)throw Error('Incomplete MIR catalog')
    const ids=new Set(),handles=new Set()
    for(let i=0;i<products.length;i++){
        const p=products[i],m=p?.metadata
        if(typeof p?.id!=='string'||typeof p.handle!=='string'||!/^single-mir-\d{4}-\d+$/.test(p.handle)||ids.has(p.id)||handles.has(p.handle)||typeof p.title!=='string'||!m||typeof m.name_ko!=='string'||typeof m.serie!=='string'||typeof m.number_raw!=='string'||typeof m.rarity!=='string'||!['S','A','B','C','D'].includes(m.grade)||m.langue!=='KR'||m.single!==true||typeof p.inStock!=='boolean'||!Number.isSafeInteger(p.stockQty)||p.stockQty<0||!Number.isSafeInteger(p.prices?.krw)||p.prices.krw<0||p.categoryHandle!=='pokemon-card-korean')throw Error('Invalid MIR product schema')
        const item=lists[0].itemListElement[i]
        if(item.position!==i+1||item.url!=='https://mirtcg.com/ko/products/'+p.handle)throw Error('MIR declared list mismatch')
        ids.add(p.id);handles.add(p.handle)
    }
    return products
}
function matches(p,reference){
    const q=reference.product,a=p?.metadata,b=q.metadata
    const photo=physicalPhotos.get(p?.id)
    if(photo&&(reference.key!==photo.key||JSON.stringify(p.images)!==JSON.stringify(photo.urls)))return false
    if(!a||p.id!==q.id||p.handle!==q.handle||p.title!==q.title||p.variantId!==q.variantId||p.sku!==q.sku||p.barcode!==q.barcode||p.categoryHandle!==q.categoryHandle)return false
    for(const field of ['name_ko','serie','number_raw','rarity','grade','finish','langue','graded','single','card_source_id','card_id','serial'])if(a[field]!==b[field])return false
    return a.langue==='KR'&&a.single===true&&a.graded!==true&&['S','A','B','C','D'].includes(a.grade)&&reference.official.canonicalIdentityMatch===true
}
function catalogOffers(products,now){
    const index=new Map(products.map(p=>[p.id,p])),rows=[]
    for(const ref of manifest.products){const p=index.get(ref.product.id)
        if(!matches(p,ref)||p.inStock!==true||p.stockQty<=0||!Number.isSafeInteger(p.prices?.krw)||p.prices.krw<=0)continue
        rows.push({key:ref.key,country:'KR',grade:'raw',seller:'MIR TCG · '+p.metadata.grade,currency:'KRW',priceMinor:p.prices.krw,shippingMinor:null,available:true,url:'https://mirtcg.com/ko/products/'+p.handle,expiresAt:now+ttl})
    }
    return rows
}
function createProvider({fetchCatalog, getPool,clock=Date.now}={}){
    let cached,flight
    const load=fetchCatalog||(()=>require('./upstream').fetchBounded(catalogURL,{timeoutMs:12000,maxBytes:20000000,contentType:/^text\/html\b/i}).then(x=>x.bytes.toString('utf8')))
    async function current(force=false){
        if(flight)return flight
        if(!force&&cached?.until>clock())return cached
        flight=Promise.resolve().then(load).then(html=>{const products=parseCatalog(html),observedAt=clock();cached={products,observedAt,until:observedAt+ttl};return cached}).catch(error=>{cached=undefined;throw error}).finally(()=>{flight=undefined})
        return flight
    }
    async function offers({key,country,grade}){
        if(country!=='KR'||grade!=='raw'||!byKey.has(key))return []
        try{const snapshot=await current();return catalogOffers(snapshot.products,snapshot.observedAt).filter(row=>row.key===key)}catch{return []}
    }
    async function refreshOffers(now=clock()){
        if(!Number.isSafeInteger(now)||now<0)throw Error('Invalid MIR snapshot time')
        const snapshot=await current(true),rows=catalogOffers(snapshot.products,snapshot.observedAt)
        const pool=(getPool||(()=>require('./db').getPool()))(),connection=await pool.getConnection()
        try{
            await connection.beginTransaction()
            await connection.execute('SELECT pg_advisory_xact_lock(183562708, 1)')
            await connection.execute('DELETE FROM market_public_purchase_offers WHERE source = ?',[source])
            for(const row of rows)await connection.execute('INSERT INTO market_public_purchase_offers (source, product_url, market_key, country, grade, seller, currency, price_minor, shipping_minor, observed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',[source,row.url,row.key,row.country,row.grade,row.seller,row.currency,row.priceMinor,null,new Date(snapshot.observedAt)])
            await connection.commit()
            return {source,observedAt:snapshot.observedAt,refreshedAt:now,catalogCount:snapshot.products.length,offerCount:rows.length,keyCount:new Set(rows.map(r=>r.key)).size}
        }catch(error){await connection.rollback();throw error}finally{connection.release()}
    }
    return {offers,refreshOffers}
}
module.exports={...createProvider(),createProvider,parseCatalog,catalogOffers,matches,manifest,has:key=>byKey.has(key),keys:()=>[...byKey.keys()]}
