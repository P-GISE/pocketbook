const {getPool}=require('./db')
const {postgres}=require('./catalog-sql')
const {query,checkAbort}=require('./request-abort')
const {readCardText,readCardDetails}=require('./card-ocr')
const {extractCardEvidence,compareCardEvidence}=require('./card-text-evidence')
const {orientFromReferences,iconSimilarity}=require('./photo-variants')
const EVIDENCE_VERSION='printed-regions-v1'
function createReferenceEvidenceCache(read=readCardText){
    const completed=new Map()
    return async function referenceEvidence(hash,buffer,{signal}={}){
        checkAbort(signal)
        const key=EVIDENCE_VERSION+':'+hash
        if(completed.has(key)){const value=completed.get(key);completed.delete(key);completed.set(key,value);return value}
        // Cache only completed OCR: another request's cancellation must never own this work.
        const value=await read(buffer,{signal,quick:true,details:true})
        checkAbort(signal)
        completed.set(key,value)
        while(completed.size>128)completed.delete(completed.keys().next().value)
        return value
    }
}
const referenceEvidence=createReferenceEvidenceCache()
function mergeEvidence(base,extra,iconScore){
    const numberConflict=base.numberConflict===true||extra.numberConflict===true,setConflict=base.setConflict===true||extra.setConflict===true,nameConflict=base.nameConflict===true
    const identity=base.nameScore>=.78||base.numberMatch===true
    const conflict=numberConflict||setConflict||nameConflict
    return {...base,...extra,numberMatch:!numberConflict&&(base.numberMatch===true||extra.numberMatch===true),numberConflict,setConflict,nameConflict,
        iconScore:Number.isFinite(iconScore)?Math.max(0,Math.min(1,iconScore)):0,
        score:conflict?0:base.score||0,needsReview:conflict||!identity}
}
async function orientFromCachedReferences(buffer,{signal,pool,language}={}){
    checkAbort(signal)
    const deadline=AbortSignal.timeout(2500),bounded=signal?AbortSignal.any([signal,deadline]):deadline
    try{
        const [rows]=await query(pool||getPool(),'SELECT i.fingerprint FROM card_images i JOIN catalog_cards c ON c.id=i.card_id'+(language?' WHERE c.language_code=?':'')+' ORDER BY i.card_id DESC LIMIT 128',language?[language]:[],bounded)
        return await orientFromReferences(buffer,rows,{signal:bounded})
    }catch{checkAbort(signal);return {buffer,transform:{rotation:0,mirrored:false,enhanced:false},orientationLimited:true}}
}
async function enrichRecognition(buffer,result,{signal,language,pool,readText,readDetails=readCardDetails,timeoutMs=15000}={}){
    checkAbort(signal)
    const candidates=result.candidates.map(card=>({...card,evidence:{...card.evidence}}))
    const limited=()=>({...result,candidates:result.candidates.map(original=>{
        const observed=candidates.find(card=>card.id===original.id)?.evidence
        const evidence={...original.evidence}
        for(const key of ['numberConflict','setConflict','nameConflict'])if(observed?.[key]===true)evidence[key]=true
        if(evidence.numberConflict||evidence.setConflict||evidence.nameConflict)evidence.needsReview=true
        return {...original,evidence,evidenceStatus:'limited'}
    }),evidenceLimited:true})
    if(!language||!result.candidates.length)return limited()
    const deadline=AbortSignal.timeout(Math.max(1,Math.floor(timeoutMs))),bounded=signal?AbortSignal.any([signal,deadline]):deadline
    const readReference=readText?createReferenceEvidenceCache(readText):referenceEvidence
    // Additional evidence cannot clear a printing conflict already observed.
    const ids=candidates.slice(0,2).filter(({evidence})=>!evidence.numberConflict&&!evidence.setConflict&&!evidence.nameConflict).map(card=>card.id)
    if(!ids.length)return limited()
    try{
        const [references]=await query(pool||getPool(),'SELECT i.card_id,i.image_data,i.content_hash,c.language_code AS language FROM card_images i JOIN catalog_cards c ON c.id=i.card_id WHERE '+(postgres?'i.card_id = ANY(?::bigint[])':'i.card_id IN (?)')+' AND c.language_code=? LIMIT 2',[ids,language],bounded)
        if(!references.length)return limited()
        const ocr={...result.ocr,...await readDetails(buffer,{signal:bounded})},queryEvidence=extractCardEvidence(ocr)
        const needsReferenceText=queryEvidence.hp!==null||queryEvidence.number!==null||queryEvidence.bodyTokens.length>=2
        const storedEvidence=new Map()
        if(needsReferenceText&&postgres&&!readText)try{
            const [rows]=await query(pool||getPool(),`SELECT i.card_id,r.title,r.footer,r.body,
                r.title_confidence AS "titleConfidence",r.footer_confidence AS "footerConfidence",r.body_confidence AS "bodyConfidence"
                FROM card_images i JOIN card_source_links l ON l.card_id=i.card_id JOIN data_sources s ON s.id=l.source_id
                JOIN pocketbook_ocr.reference_text r ON r.provider=s.code AND r.language=l.language_code
                    AND r.external_id=l.external_card_id AND r.image_sha256=i.content_hash
                WHERE i.card_id=ANY(?::bigint[]) AND r.language=?`,[references.map(r=>r.card_id),language],bounded)
            for(const row of rows){
                const fields=extractCardEvidence(row)
                const hasPrinting=queryEvidence.number===null||fields.number!==null
                const hasHp=queryEvidence.hp===null||fields.hp!==null
                const hasBody=queryEvidence.bodyTokens.length<2||fields.bodyTokens.length>=2
                if(hasPrinting&&hasHp&&hasBody)storedEvidence.set(row.card_id,fields)
            }
        }catch{checkAbort(bounded)}
        for(const reference of references.slice(0,2)){
            checkAbort(bounded)
            const card=candidates.find(candidate=>candidate.id===reference.card_id)
            if(!card||reference.language!==language||!Buffer.isBuffer(reference.image_data))continue
            const referenceFields=needsReferenceText
                ? storedEvidence.get(reference.card_id)||extractCardEvidence(await readReference(reference.content_hash,reference.image_data,{signal:bounded}))
                : extractCardEvidence()
            const iconScore=await iconSimilarity(buffer,reference.image_data,{signal:bounded})
            card.evidence=mergeEvidence(card.evidence,compareCardEvidence(queryEvidence,referenceFields),iconScore)
            card.evidence.queryHp=queryEvidence.hp;card.evidence.refHp=referenceFields.hp
            card.evidenceStatus='complete'
            card.ocrScore=card.evidence.score
            if(card.evidence.numberConflict||card.evidence.setConflict||card.evidence.nameConflict){card.matchScore=0;continue}
            const identity=card.evidence.nameScore>=.78&&(card.evidence.numberMatch||(card.evidence.hpMatch&&card.evidence.bodyMatch))
            if(identity&&card.visualScore>=.6&&card.edgeScore>=.3&&!card.evidence.fuzzyName&&!card.evidence.badgeBackedName){
                card.evidence.needsReview=false
                card.matchScore=card.ocrScore*.65+card.edgeScore*.22+card.visualScore*.13
                card.supported=true
            }
        }
        checkAbort(bounded)
        candidates.sort((a,b)=>Number(Boolean(b.supported))-Number(Boolean(a.supported))||(b.matchScore||0)-(a.matchScore||0))
        const promoted=candidates.some(card=>card.supported)
        const selected=promoted&&result.method!=='ocr+edges'?candidates.filter(card=>card.supported):candidates
        return {...result,ocr,candidates:selected,method:promoted?'ocr+edges':result.method,evidenceLimited:selected.slice(0,2).some(card=>card.evidenceStatus!=='complete')}
    }catch{checkAbort(signal);return limited()}
}
module.exports={createReferenceEvidenceCache,mergeEvidence,orientFromCachedReferences,enrichRecognition}
