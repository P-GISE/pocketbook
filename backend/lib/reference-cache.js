const {postgres,now:sqlNow,returningId,officialTotal,upsert,acquireCatalogLock,releaseCatalogLock}=require('./catalog-sql')
const crypto = require('node:crypto')
const sharp = require('sharp')
const {getPool} = require('./db')
const {fetchBounded} = require('./upstream')
const {parseKey,present,getRemoteCard,validateImageUrl} = require('./live-catalog')
const {fingerprint,FEATURE_VERSION} = require('./image-features')
const {VERSION:EDGE_VERSION} = require('./card-edges')
const {query,checkAbort} = require('./request-abort')

const failure = (status,message)=>Object.assign(new Error(message),{status})
const hash = bytes=>crypto.createHash('sha256').update(bytes).digest('hex')
const cachedSQL = `SELECT c.id,c.official_name AS name,c.set_code,c.set_name,c.card_number,
    i.source_url,i.content_hash,${officialTotal} AS total
    FROM card_source_links l JOIN data_sources s ON s.id=l.source_id
    JOIN catalog_cards c ON c.id=l.card_id
    JOIN card_images i ON i.card_id=c.id AND i.feature_version=?
    JOIN card_recognition_features f ON f.card_id=c.id AND f.image_hash=i.content_hash AND f.feature_version=?
    WHERE s.code=? AND l.language_code=? AND l.external_card_id=? LIMIT 1`

function savedCard(row,{provider,language,externalId}) {
    if (!row) return null
    const imageProvider=provider==='tcgdex' && language==='en' && row.source_url?.startsWith('https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/MEP/') ? 'limitless-mep'
        : provider==='tcgdex' && language==='ko' && row.source_url?.startsWith('https://pokemoncard.co.kr/') ? 'pokemon-korea' : provider
    const raw = {id:externalId,name:row.name,localId:row.card_number,
        set:{id:row.set_code,name:row.set_name,cardCount:{official:row.total}},
        image:imageProvider==='tcgdex'? row.source_url.replace(/\/high\.webp$/,'') : row.source_url}
    return {id:Number(row.id),card:present(provider,language,raw,imageProvider)}
}

async function getCachedImage(key,{signal}={}) {
    const {provider,language,externalId}=parseKey(key)
    const [[row]]=await query(getPool(),`SELECT i.image_data AS bytes,i.mime_type AS mime,i.content_hash AS hash
        FROM card_source_links l JOIN data_sources s ON s.id=l.source_id JOIN card_images i ON i.card_id=l.card_id
        WHERE s.code=? AND l.language_code=? AND l.external_card_id=? LIMIT 1`,[provider,language,externalId],signal)
    return row || null
}

async function resolveCachedKey(id,{signal}={}) {
    if (!/^[1-9]\d{0,15}$/.test(String(id))) return null
    const [rows] = await query(getPool(),`SELECT s.code,l.language_code,l.external_card_id
        FROM card_source_links l JOIN data_sources s ON s.id=l.source_id
        WHERE l.card_id=? AND s.code IN ('tcgdex','pokemon-korea') ORDER BY l.id LIMIT 1`,[id],signal)
    return rows.length ? [rows[0].code,rows[0].language_code,rows[0].external_card_id].join(':') : null
}

async function downloadReference(card,{signal}={}) {
    const reviewedKorean=card.metadataFallback&&/^[a-f0-9]{64}$/.test(card.verifiedImageSha256||'')&&
        /^official-printing:ko:[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(card.id)
    const {provider,language} = reviewedKorean?{provider:'pokemon-korea',language:'ko'}:parseKey(card.id)
    if (!card.sourceImageUrl) throw failure(404,'이 카드에는 원본 이미지가 없습니다.')
    const imageProvider=provider==='tcgdex' && language==='en' && card.imageProvider==='limitless-mep' ? 'limitless-mep'
        : provider==='tcgdex' && language==='ja' && card.imageProvider==='pokemon-japan' && card.metadataFallback ? 'pokemon-japan'
        : provider==='tcgdex' && language==='ko' && card.imageProvider==='pokemon-korea' ? 'pokemon-korea' : provider
    const url = validateImageUrl(card.sourceImageUrl,imageProvider)
    let result,metadata
    try {
        result = await fetchBounded(url,{signal,timeoutMs:12000,maxBytes:8*1024*1024,contentType:/^image\/(png|webp|jpeg)(?:\s*;|$)/i})
        if(card.metadataFallback&&(!/^[a-f0-9]{64}$/.test(card.verifiedImageSha256||'')||crypto.createHash('sha256').update(result.bytes).digest('hex')!==card.verifiedImageSha256))throw failure(502,'검증한 공식 기준 이미지와 일치하지 않습니다.')
        metadata = await sharp(result.bytes,{limitInputPixels:20000000}).metadata()
    } catch(error) {
        checkAbort(signal)
        throw error.status ? error : failure(502,'원본 이미지를 읽을 수 없습니다.')
    }
    const mime = 'image/'+metadata.format
    if (!['image/png','image/webp','image/jpeg'].includes(mime) ||
        result.type.split(';')[0].trim().toLowerCase()!==mime ||
        !metadata.width || !metadata.height || (metadata.pages||1)!==1)
        throw failure(502,'지원하지 않는 원본 이미지입니다.')
    return {bytes:result.bytes,mime,width:metadata.width,height:metadata.height}
}

const CACHE_LIMIT = 128
const legacyIds = Object.keys(require('./legacy-catalog-keys.json')).map(Number)
const legacySet = new Set(legacyIds)
const minimalPayload=postgres?`(l.raw_payload='{}'::jsonb OR (
    l.raw_payload=jsonb_build_object('set',jsonb_build_object('cardCount',jsonb_build_object('official',${officialTotal})))
    AND (${officialTotal})::text ~ '^-?[0-9]+$'))`:`JSON_TYPE(l.raw_payload)='OBJECT'
      AND (JSON_LENGTH(l.raw_payload)=0 OR
          (JSON_LENGTH(l.raw_payload)=1 AND JSON_LENGTH(l.raw_payload,'$.set')=1
           AND JSON_LENGTH(l.raw_payload,'$.set.cardCount')=1
           AND JSON_TYPE(JSON_EXTRACT(l.raw_payload,'$.set.cardCount.official'))='INTEGER'))`
const cacheCandidatesSQL = `SELECT l.card_id FROM card_source_links l
    JOIN data_sources s ON s.id=l.source_id
    JOIN card_images i ON i.card_id=l.card_id
    JOIN card_recognition_features f ON f.card_id=l.card_id AND f.image_hash=i.content_hash
    WHERE l.card_id NOT IN (${legacyIds.map(()=>'?').join(',')})
      AND s.code IN ('tcgdex','pokemon-korea')
      AND ${minimalPayload}
      AND NOT EXISTS (SELECT 1 FROM card_source_links other WHERE other.card_id=l.card_id AND other.id<>l.id)
    ORDER BY i.checked_at,l.card_id LIMIT ${CACHE_LIMIT} FOR UPDATE`

async function makeCacheRoom(conn, signal) {
    const [candidates] = await conn.execute(cacheCandidatesSQL,legacyIds)
    if(candidates.length < CACHE_LIMIT)return
    const id = Number(candidates[0].card_id)
    if(!Number.isSafeInteger(id) || id<=0 || legacySet.has(id))throw failure(503,'캐시 정리 대상을 확인할 수 없습니다.')
    // Every deletion shares the replacement image's transaction. A failed
    // download or index must never evict a previously useful reference.
    for(const table of ['card_recognition_features','card_images','card_source_links','card_price_status','price_quotes']) {
        checkAbort(signal)
        await conn.execute('DELETE FROM '+table+' WHERE card_id=?',[id])
    }
    await conn.execute('DELETE FROM catalog_cards WHERE id=?',[id])
}

let preparing = 0
async function ensureReference(key,{signal,expectedImageHash,expectedImageUrl,preparedImage}={}) {
    const identity = parseKey(key)
    const {provider,language,externalId} = identity
    const match = [FEATURE_VERSION,EDGE_VERSION,provider,language,externalId]
    const pool = getPool()
    const [[hit]] = await query(pool,cachedSQL,match,signal)
    const verify=imageHash=>{
        if(expectedImageHash&&imageHash!==expectedImageHash)throw failure(409,'OCR 참조 이미지와 현재 기준 이미지가 일치하지 않습니다.')
    }
    if(hit){verify(hit.content_hash);return savedCard(hit,identity)}
    if(preparing>=2)throw failure(429,'이미지 색인 처리 중입니다. 잠시 후 다시 시도해주세요.')
    preparing++
    try {
        const [card,earlyImage] = await Promise.all([
            getRemoteCard(key,{signal}),
            !preparedImage && expectedImageHash && expectedImageUrl && provider==='tcgdex' && language==='en'
                ? downloadReference({id:key,sourceImageUrl:expectedImageUrl,metadataFallback:true,verifiedImageSha256:expectedImageHash},{signal})
                    .then(image=>({...image,sourceUrl:expectedImageUrl})).catch(()=>null)
                : null
        ])
        preparedImage ||= earlyImage
        const image = preparedImage&&expectedImageHash&&preparedImage.sourceUrl===card.sourceImageUrl
            ? preparedImage : await downloadReference(card,{signal})
        checkAbort(signal)
        const imageHash = hash(image.bytes)
        verify(imageHash)
        const feature = JSON.stringify(await fingerprint(image.bytes))
        checkAbort(signal)
        const conn = await pool.getConnection()
        let locked=false,transaction=false,reusable=true
        try {
            checkAbort(signal)
            if(!await acquireCatalogLock(conn,3))throw failure(503,'카드 색인을 갱신하고 있습니다.')
            locked=true
            checkAbort(signal)
            const [[existing]] = await conn.execute(cachedSQL,match)
            if(existing){verify(existing.content_hash);return savedCard(existing,identity)}
            await conn.beginTransaction()
            transaction=true
            const [[source]] = await conn.execute('SELECT id FROM data_sources WHERE code=?',[provider])
            if(!source)throw failure(503,'카드 이미지 출처 설정이 필요합니다.')
            const [[link]] = await conn.execute('SELECT card_id FROM card_source_links WHERE source_id=? AND language_code=? AND external_card_id=?',[source.id,language,externalId])
            const identityFields = [card.name,language,card.setCode,card.setName,card.number]
            let id = link?.card_id
            if(!id) {
                await makeCacheRoom(conn,signal)
                const [insert] = await conn.execute("INSERT INTO catalog_cards(official_name,language_code,set_code,set_name,card_number,variants) VALUES(?,?,?,?,?,"+(postgres?"'{}'::jsonb":"JSON_OBJECT()")+")"+returningId,identityFields)
                id=insert.insertId
            } else {
                await conn.execute('UPDATE catalog_cards SET official_name=?,language_code=?,set_code=?,set_name=?,card_number=? WHERE id=?',[...identityFields,id])
            }
            const minimal = JSON.stringify(card.setTotal?{set:{cardCount:{official:card.setTotal}}}:{})
            await conn.execute(`INSERT INTO card_source_links(card_id,source_id,external_card_id,language_code,payload_hash,raw_payload,last_seen_at)
                VALUES(?,?,?,?,?,?,${sqlNow})`+upsert(["source_id","language_code","external_card_id"],["payload_hash","raw_payload","last_seen_at"]),
                [id,source.id,externalId,language,hash(minimal),minimal])
            await conn.execute(`INSERT INTO card_images(card_id,source_url,image_data,mime_type,file_size,width,height,content_hash,fingerprint,feature_version,checked_at)
                VALUES(?,?,?,?,?,?,?,?,?,?,${sqlNow})`+upsert(["card_id"],["source_url","image_data","mime_type","file_size","width","height","content_hash","fingerprint","feature_version","checked_at"]),
                [id,card.sourceImageUrl,image.bytes,image.mime,image.bytes.length,image.width,image.height,imageHash,feature,FEATURE_VERSION])
            checkAbort(signal)
            await require('./recognition').storeRecognition(conn,id,image.bytes,imageHash)
            checkAbort(signal)
            await conn.commit()
            transaction=false
            return {id:Number(id),card}
        } finally {
            try {
                if(transaction)await conn.rollback()
                if(locked)await releaseCatalogLock(conn)
            } catch {reusable=false}
            if(reusable)conn.release()
            else conn.destroy()
        }
    } finally {preparing--}
}

module.exports={ensureReference,resolveCachedKey,downloadReference,getCachedImage}
