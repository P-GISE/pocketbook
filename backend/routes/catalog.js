const express=require('express')
const {getPool}=require('../lib/db')
const {fingerprint}=require('../lib/image-features')
const {recognizeCard}=require('../lib/recognition')
const {getCardPrices}=require('../lib/card-prices')
const {query:abortableQuery,checkAbort}=require('../lib/request-abort')
const router=express.Router()
const baseSelect=`SELECT c.id,c.official_name AS name,c.language_code AS language,c.set_name,c.set_code,c.card_number,c.rarity,i.content_hash,(SELECT s.code FROM card_source_links l JOIN data_sources s ON s.id=l.source_id WHERE l.card_id=c.id ORDER BY l.id LIMIT 1) AS sourceCode FROM catalog_cards c LEFT JOIN card_images i ON i.card_id=c.id`
function present(c){return {id:String(c.id),name:c.name,image:c.content_hash?`/api/cards/catalog/${c.id}/image?v=${c.content_hash}`:null,edgeImage:c.content_hash?`/api/cards/catalog/${c.id}/edges?v=${c.content_hash}`:null,person:'Pokémon',clue:`${c.set_name} · ${c.card_number} · ${c.language}`,memo:c.rarity||'',language:c.language,setCode:c.set_code,number:c.card_number,source:c.sourceCode==='tcgdex'?'https://tcgdex.net':c.sourceCode==='pokemon-korea'?'https://pokemoncard.co.kr/cards':null,prices:c.prices||[],...(c.badgeEvidence?{badgeEvidence:c.badgeEvidence}:{}),...(c.visualScore==null?{}:{visualScore:c.visualScore,edgeScore:c.edgeScore,ocrScore:c.ocrScore,matchScore:c.matchScore})}}
async function withPrices(cards,signal){
    if(!cards.length)return cards
    const ids=cards.map(c=>c.id)
    const [rows]=await abortableQuery(getPool(),`SELECT p.card_id,p.provider,p.variant,p.price_type,p.currency,p.amount,p.observed_at FROM price_quotes p JOIN (SELECT card_id,provider,variant,price_type,MAX(observed_at) AS latest FROM price_quotes WHERE card_id IN (?) GROUP BY card_id,provider,variant,price_type) latest ON p.card_id=latest.card_id AND p.provider=latest.provider AND p.variant=latest.variant AND p.price_type=latest.price_type AND p.observed_at=latest.latest`,[ids],signal)
    return cards.map(c=>({...c,prices:rows.filter(p=>String(p.card_id)===String(c.id)).map(p=>({provider:p.provider,variant:p.variant,type:p.price_type,currency:p.currency,amount:Number(p.amount),observedAt:p.observed_at}))}))
}
const handle=fn=>async(req,res,next)=>{try{await fn(req,res)}catch(error){if(error.status)return res.status(error.status).json({error:error.message});if(error.code||/database/i.test(error.message))return res.status(503).json({error:'카탈로그 DB에 연결하지 못했습니다. backend/.env 및 DB 초기화를 확인해주세요.'});next(error)}}
router.get('/status',handle(async(req,res)=>{
    const [[count]]=await getPool().query('SELECT COUNT(*) AS cards FROM card_images')
    const [runs]=await getPool().query('SELECT id,status,started_at,finished_at,added_count,updated_count,failed_count FROM sync_runs ORDER BY id DESC LIMIT 1')
    const [[tables]]=await getPool().query("SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='catalog_import_sets'")
    let fullImport=null
    if(tables.count){
        const [languages]=await getPool().query("SELECT language_code AS language,COUNT(*) AS sets,SUM(expected_cards) AS expectedCards,SUM(status='complete') AS completeSets,SUM(saved_cards) AS savedCards,SUM(failed_cards) AS failedCards,SUM(missing_images) AS missingImages FROM catalog_import_sets GROUP BY language_code")
        const [workers]=await getPool().query('SELECT status,language_code AS language,set_code AS setCode,message,updated_at AS updatedAt FROM catalog_import_worker WHERE id=1')
        fullImport={worker:workers[0]||null,languages}
    }
    res.set('Cache-Control','no-store').json({cards:Number(count.cards),source:'TCGdex',lastSync:runs[0]||null,fullImport})
}))
router.get('/',handle(async(req,res)=>{
    const limit=Math.min(100,Math.max(1,parseInt(req.query.limit,10)||30)),offset=Math.max(0,parseInt(req.query.offset,10)||0)
    const q=String(req.query.q||'').trim().slice(0,100)
    const where=q?' WHERE (c.official_name LIKE ? OR c.card_number = ? OR c.set_code = ?)':''
    const params=q?[`%${q}%`,q,q]:[]
    const [rows]=await getPool().execute(`${baseSelect}${where} ORDER BY c.id LIMIT ${limit} OFFSET ${offset}`,params)
    res.json({cards:(await withPrices(rows)).map(present),offset,limit,source:'TCGdex'})
}))
router.get('/:id/prices',handle(async(req,res)=>{
    if(!/^\d+$/.test(req.params.id))return res.sendStatus(404)
    const result=await getCardPrices(req.params.id,{force:req.query.refresh==='1'})
    res.set('Cache-Control','no-store').json(result)
}))
router.get('/:id/image',handle(async(req,res)=>{
    if(!/^\d+$/.test(req.params.id))return res.sendStatus(404)
    const [[image]]=await getPool().execute('SELECT image_data,mime_type,content_hash FROM card_images WHERE card_id=?',[req.params.id])
    if(!image)return res.sendStatus(404)
    res.set({'Content-Type':image.mime_type,'X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=3600','ETag':`"${image.content_hash}"`})
    if(req.headers['if-none-match']===`"${image.content_hash}"`)return res.status(304).end()
    res.send(image.image_data)
}))
router.get('/:id/edges',handle(async(req,res)=>{
    if(!/^\d+$/.test(req.params.id))return res.sendStatus(404)
    const [[feature]]=await getPool().execute('SELECT f.edge_png FROM card_recognition_features f JOIN card_images i ON i.card_id=f.card_id AND i.content_hash=f.image_hash WHERE f.card_id=?',[req.params.id])
    if(!feature)return res.sendStatus(404)
    res.set({'Content-Type':'image/png','Cache-Control':'private, max-age=3600','X-Content-Type-Options':'nosniff'}).send(feature.edge_png)
}))
router.post('/match',handle(async(req,res)=>{
    const controller=new AbortController(),{signal}=controller
    const cancel=()=>{if(!res.writableEnded)controller.abort()}
    res.on('close',cancel)
    req.on('aborted',cancel)
    try{
        const match=/^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(req.body?.image||'')
        if(!match||match[1].length>2500000)return res.status(400).json({error:'2MB 이하 카드 이미지를 보내주세요.'})
        const image=Buffer.from(match[1],'base64')
        try{await fingerprint(image)}catch{return res.status(400).json({error:'이미지를 읽지 못했습니다.'})}
        checkAbort(signal)
        const result=await recognizeCard(image,{signal})
        const candidates=result.candidates
        if(!candidates.length)return res.json({cards:[],message:'DB에 수집된 카드가 없습니다. 포켓몬 동기화를 먼저 실행해주세요.'})
        const [rows]=await abortableQuery(getPool(),`${baseSelect} WHERE c.id IN (?) AND i.card_id IS NOT NULL`,[candidates.map(c=>c.id)],signal)
        const scores=new Map(candidates.map(c=>[String(c.id),c]))
        const cards=await withPrices(rows.map(c=>({...c,...scores.get(String(c.id))})),signal)
        cards.sort((a,b)=>b.matchScore-a.matchScore)
        const {ocr,method,ocrError,queryEdge,indexedCards}=result
        res.set('Cache-Control','no-store').json({cards:cards.map(present),recognition:{ocr,method,ocrError,queryEdge,indexedCards},message:method==='ocr+edges'?'OCR 글자로 찾은 후보입니다. 같은 카드인지 확인해주세요.':'MobileNet 이미지 비교용 후보입니다.'})
    }catch(error){if(!signal.aborted)throw error}
    finally{res.removeListener('close',cancel);req.removeListener('aborted',cancel)}
}))
module.exports=router
