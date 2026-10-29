const crypto = require('node:crypto')
const sharp = require('sharp')
const { getPool } = require('./db')
const { fingerprint, FEATURE_VERSION } = require('./image-features')
const {storeRecognition}=require('./recognition')
const hash = value => crypto.createHash('sha256').update(value).digest('hex')
const API = 'https://api.tcgdex.net/v2'

async function download(url, binary = false) {
    const parsed = new URL(url)
    if(parsed.protocol!=='https:' || !['api.tcgdex.net','assets.tcgdex.net'].includes(parsed.hostname))throw Error('Unsupported TCGdex URL')
    let failure
    for(let attempt=0;attempt<3;attempt++) {
        try {
            const response=await fetch(url,{signal:AbortSignal.timeout(25000),redirect:'error',headers:{'Cache-Control':'no-cache'}})
            if(!response.ok)throw Error(`HTTP ${response.status}`)
            const chunks=[];let size=0
            for await(const chunk of response.body){size+=chunk.length;if(size>12*1024*1024)throw Error('Response too large');chunks.push(chunk)}
            const data=Buffer.concat(chunks)
            return binary?data:JSON.parse(data.toString('utf8'))
        }catch(error){failure=error;if(attempt<2)await new Promise(r=>setTimeout(r,500*(attempt+1)))}
    }
    throw failure
}

function priceRows(card) {
    const rows=[]
    for(const [provider,prices] of Object.entries(card.pricing||{})) {
        if(!prices)continue
        const date=new Date(prices.updated)
        if(!Number.isFinite(date.getTime()))continue
        const currency=prices.unit || (provider==='cardmarket'?'EUR':'USD')
        if(!/^[A-Z]{3}$/.test(currency))continue
        const add=(variant,type,value)=>{if(typeof value==='number'&&Number.isFinite(value)&&value>=0)rows.push({provider,variant,type,currency,amount:value,date})}
        if(provider==='cardmarket') {
            for(const [key,value] of Object.entries(prices)) {
                const match=/^(avg|low|trend|avg1|avg7|avg30)(?:-(.+))?$/.exec(key)
                if(match)add(match[2]||'unspecified',match[1],value)
            }
        } else if(provider==='tcgplayer') {
            for(const [variant,values] of Object.entries(prices))if(values&&typeof values==='object')
                for(const [type,value] of Object.entries(values))if(['lowPrice','midPrice','highPrice','marketPrice','directLowPrice'].includes(type))add(variant,type,value)
        }
    }
    return rows
}

async function syncCatalog({language=process.env.TCG_LANGUAGE||'en',sets=(process.env.TCG_SETS||'base1').split(','),limit=Number(process.env.TCG_SYNC_LIMIT||0),cardIds=null,skipExisting=false,onProgress=async()=>{},beforeCard=async()=>{}}={}) {
    if(!/^[a-z]{2}(?:-[a-z]{2})?$/.test(language)||sets.some(s=>!/^[a-zA-Z0-9.-]+$/.test(s)))throw Error('Invalid language or set')
    const connection=await getPool().getConnection()
    let runId,sourceId,locked=false
    const stats={added:0,updated:0,unchanged:0,missingImages:0,failed:0,errors:[]}
    try {
        const [[lock]]=await connection.query("SELECT GET_LOCK('cardbook-catalog-sync', 0) AS acquired")
        if(!lock.acquired)throw Error('Another catalog sync is running')
        locked=true
        await connection.execute('INSERT INTO data_sources(code,name,base_url,attribution) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name)', ['tcgdex','TCGdex',API,'TCGdex community database. Pokémon images © their respective rights holders. Not affiliated with The Pokémon Company.'])
        const [[source]]=await connection.execute('SELECT id FROM data_sources WHERE code=?',['tcgdex']);sourceId=source.id
        const [run]=await connection.execute("INSERT INTO sync_runs(source_id,status) VALUES(?,'running')",[sourceId]);runId=run.insertId
        let processed=0
        for(const setId of sets) {
            const set=await download(`${API}/${language}/sets/${setId}`)
            for(const brief of set.cards||[]) {
                if(cardIds&&!cardIds.includes(brief.id))continue
                if(limit>0&&processed>=limit)break
                processed++
                try {
                    await beforeCard()
                    if(skipExisting){
                        const [[saved]]=await connection.execute('SELECT l.card_id FROM card_source_links l JOIN card_images i ON i.card_id=l.card_id JOIN card_recognition_features f ON f.card_id=l.card_id AND f.image_hash=i.content_hash WHERE l.source_id=? AND l.language_code=? AND l.external_card_id=?',[sourceId,language,brief.id])
                        if(saved){stats.unchanged++;await onProgress(stats);continue}
                    }
                    const card=await download(`${API}/${language}/cards/${encodeURIComponent(brief.id)}`)
                    if(!card.id||!card.name)throw Error('Missing card name')
                    const imageUrl=card.image?card.image+'/high.webp':null
                    const image=imageUrl?await download(imageUrl,true):null
                    const metadata=image?await sharp(image,{limitInputPixels:20000000}).metadata():null
                    if(image&&(metadata.format!=='webp'||!metadata.width||!metadata.height))throw Error('Invalid image')
                    const imageHash=image?hash(image):null,payload=JSON.stringify(card),payloadHash=hash(payload)
                    const [[existing]]=await connection.execute('SELECT l.card_id,l.payload_hash,i.content_hash FROM card_source_links l LEFT JOIN card_images i ON i.card_id=l.card_id WHERE l.source_id=? AND l.language_code=? AND l.external_card_id=?',[sourceId,language,card.id])
                    const changed=!existing||existing.payload_hash!==payloadHash||existing.content_hash!==imageHash
                    const feature=!image||existing?.content_hash===imageHash?null:JSON.stringify(await fingerprint(image))
                    await connection.beginTransaction()
                    let id=existing?.card_id
                    if(!id){const [row]=await connection.execute('INSERT INTO catalog_cards(official_name,language_code,set_code,set_name,card_number,rarity,variants) VALUES(?,?,?,?,?,?,?)',[card.name,language,card.set.id,card.set.name,String(card.localId),card.rarity||null,JSON.stringify(card.variants||{})]);id=row.insertId}
                    else if(changed)await connection.execute('UPDATE catalog_cards SET official_name=?,set_code=?,set_name=?,card_number=?,rarity=?,variants=? WHERE id=?',[card.name,card.set.id,card.set.name,String(card.localId),card.rarity||null,JSON.stringify(card.variants||{}),id])
                    await connection.execute('INSERT INTO card_source_links(card_id,source_id,external_card_id,language_code,payload_hash,raw_payload,external_updated_at,last_seen_at) VALUES(?,?,?,?,?,?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE payload_hash=VALUES(payload_hash),raw_payload=VALUES(raw_payload),external_updated_at=VALUES(external_updated_at),last_seen_at=UTC_TIMESTAMP()',[id,sourceId,card.id,language,payloadHash,payload,card.updated||null])
                    if(feature)await connection.execute('INSERT INTO card_images(card_id,source_url,image_data,mime_type,file_size,width,height,content_hash,fingerprint,feature_version,checked_at) VALUES(?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE source_url=VALUES(source_url),image_data=VALUES(image_data),mime_type=VALUES(mime_type),file_size=VALUES(file_size),width=VALUES(width),height=VALUES(height),content_hash=VALUES(content_hash),fingerprint=VALUES(fingerprint),feature_version=VALUES(feature_version),checked_at=UTC_TIMESTAMP()',[id,imageUrl,image,'image/webp',image.length,metadata.width,metadata.height,imageHash,feature,FEATURE_VERSION])
                    else await connection.execute('UPDATE card_images SET checked_at=UTC_TIMESTAMP() WHERE card_id=?',[id])
                    // Index new/changed reference images before committing them.
                    const [[indexed]]=await connection.execute('SELECT image_hash FROM card_recognition_features WHERE card_id=?',[id])
                    if(image&&indexed?.image_hash!==imageHash)await storeRecognition(connection,id,image,imageHash)
                    for(const p of priceRows(card))await connection.execute('INSERT INTO price_quotes(card_id,source_id,provider,variant,price_type,currency,amount,observed_at,fetched_at) VALUES(?,?,?,?,?,?,?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE amount=VALUES(amount),fetched_at=UTC_TIMESTAMP()',[id,sourceId,p.provider,p.variant,p.type,p.currency,p.amount,p.date])
                    await connection.commit()
                    stats[!existing?'added':changed?'updated':'unchanged']++
                    if(!image)stats.missingImages++
                    await onProgress(stats)
                    console.log(`Synced ${language}/${card.id}`)
                } catch(error) {
                    if(error.code==='IMPORT_PAUSED')throw error
                    await connection.rollback();stats.failed++;stats.errors.push({id:brief.id,error:error.code||error.message})
                    await onProgress(stats)
                }
            }
        }
        if(!stats.failed)await connection.execute('UPDATE data_sources SET last_success_at=UTC_TIMESTAMP() WHERE id=?',[sourceId])
        await finish(stats.failed?'partial':'success')
        return stats
    }catch(error){if(runId){stats.errors.push({error:error.code||error.message});await finish('failed')}throw error}
    finally {if(locked)await connection.query("SELECT RELEASE_LOCK('cardbook-catalog-sync')");connection.release()}
    async function finish(status){await connection.execute('UPDATE sync_runs SET status=?,finished_at=UTC_TIMESTAMP(),added_count=?,updated_count=?,unchanged_count=?,failed_count=?,errors=? WHERE id=?',[status,stats.added,stats.updated,stats.unchanged,stats.failed,JSON.stringify(stats.errors),runId])}
}
module.exports={syncCatalog,priceRows,download}
