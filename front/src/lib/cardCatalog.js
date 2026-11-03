export function normalizeCatalog(payload) {
    const records=Array.isArray(payload)?payload:payload?.cards
    if(!Array.isArray(records))throw Error('카드 API 응답에 cards 배열이 필요합니다.')
    return records.filter(c=>c&&c.id!=null&&typeof c.name==='string'&&(c.image==null||(typeof c.image==='string'&&/^(https?:\/\/|\/(?!\/)|data:image\/(png|jpeg|webp);base64,)/i.test(c.image)))).map(c=>({
        id:String(c.id),name:c.name.slice(0,100),image:c.image??null,
        person:String(c.person||'').slice(0,80),clue:String(c.clue||'').slice(0,80),memo:String(c.memo||'').slice(0,200),
        source:typeof c.source==='string'&&/^https?:\/\//.test(c.source)?c.source:null
        ,prices:Array.isArray(c.prices)?c.prices:[],language:c.language||'',visualScore:Number(c.visualScore)||0,
        edgeScore:Number(c.edgeScore)||0,ocrScore:Number(c.ocrScore)||0,matchScore:Number(c.matchScore)||0,edgeImage:c.edgeImage||null,
        badgeEvidence:c.badgeEvidence?.label==='ex'&&c.badgeEvidence.method==='reference-region'&&Number.isFinite(c.badgeEvidence.visualScore)&&c.badgeEvidence.visualScore>=.95&&c.badgeEvidence.visualScore<=1&&Number.isFinite(c.badgeEvidence.edgeScore)&&c.badgeEvidence.edgeScore>=.9&&c.badgeEvidence.edgeScore<=1
            ?{label:'ex',method:'reference-region',visualScore:c.badgeEvidence.visualScore,edgeScore:c.badgeEvidence.edgeScore}:undefined
    }))
}

export async function matchCatalog(photo, client, rank, isCurrent=()=>true, signal, referenceId=null) {
    const endpoint=import.meta.env?.VITE_CARD_CATALOG_URL || '/cards/catalog'
    let response
    const body={image:photo.toDataURL('image/jpeg',.9)}
    if(referenceId)body.referenceId=referenceId
    try { response=await client.post(`${endpoint}/match`,body,{signal}) }
    catch(error){if(signal?.aborted||error.code==='ERR_CANCELED')throw error;throw Error(error.response?.data?.error||'사진 인식 서버에 연결하지 못했습니다.')}
    if(signal?.aborted||!isCurrent())return []
    const records=normalizeCatalog(response.data).filter(c=>c.image)
    const warnings=Array.isArray(response.data.warnings)?response.data.warnings.filter(w=>typeof w==='string'&&w.trim()):[]
    function withWarnings(matches){
        if(!warnings.length)return matches
        if(!matches.length)throw Error(warnings.join(' '))
        return matches.map(card=>({...card,warnings}))
    }
    if(!records.length)return withWarnings([])
    const recognition=response.data.recognition
    if(recognition?.method==='ocr+edges'){
        const ocrMatches=records.filter(c=>c.ocrScore>=.6&&c.visualScore>=.6&&c.edgeScore>=.3)
        if(ocrMatches.length)return withWarnings(ocrMatches.slice(0,3).map(c=>({...c,recognition,needsReview:false})))
    }
    const current=()=>!signal?.aborted&&isCurrent()
    const ranked=await rank(photo,records.map(record=>({...record,thumb:record.image,title:record.name})),current,signal)
    if(!current())return []
    if(recognition){
        const matches=ranked.filter(c=>Number.isFinite(c.score)&&c.score>=.75)
            .sort((a,b)=>b.score-a.score).slice(0,3)
            .map(c=>({...c,matchScore:c.score,recognition:{...recognition,method:'mobilenet',candidateCount:records.length},needsReview:true}))
        return withWarnings(matches)
    }
    const confident=ranked.filter(c=>Number.isFinite(c.score)&&c.score>=.75&&c.visualScore>=.65).map(c=>({...c,matchScore:c.score*.65+c.visualScore*.35})).sort((a,b)=>b.matchScore-a.matchScore).slice(0,3)
    if(confident.length)return withWarnings(confident)
    // A low neural score is not proof that the card is absent from the DB.
    // Preserve visually close candidates, explicitly marked for manual review.
    return withWarnings(records.filter(c=>c.visualScore>=.75).sort((a,b)=>b.visualScore-a.visualScore).slice(0,3).map(c=>({...c,needsReview:true})))
}

export function registrationRecord({form,manual,match,selectedImage,scan,original,id}) {
    const info=manual?form:match
    if(!info?.name?.trim())throw Error('카드를 선택하거나 카드 정보 수동 입력에서 이름을 입력하세요.')
    if(selectedImage==='reference'&&!match?.image)throw Error('DB 기준 이미지가 없습니다.')
    return {id,name:info.name.trim(),person:(info.person||'').trim(),clue:(info.clue||'').trim(),memo:(info.memo||'').trim(),
        image:selectedImage==='reference'?match.image:scan,
        scannedImage:scan,originalImage:original,referenceImage:match?.image||null,catalogId:match?.id||null,
        source:match?.source||null,sourceImage:match?.image||null,imageChoice:selectedImage,prices:match?.prices||[],sample:false}
}

export function priceSummary(card) {
    const price=card?.prices?.find(p=>p.type==='trend'&&p.variant==='unspecified')||card?.prices?.find(p=>p.type==='marketPrice')||card?.prices?.find(p=>p.type==='trend')||card?.prices?.[0]
    if(!price)return '시세 정보 없음 · 국내 한국어판 시세가 아닙니다.'
    const date=String(price.observedAt).slice(0,10)
    return `해외 참고 가격: ${price.amount} ${price.currency} · ${price.provider} · ${price.variant} · ${price.type} · ${date} 기준`
}
