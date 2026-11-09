function printingFields(card) {
    return {
        language: ['ko','ja','en'].includes(card?.language) ? card.language : '',
        setCode: String(card?.setCode ?? '').slice(0,80),
        setName: String(card?.setName ?? '').slice(0,200),
        number: String(card?.number ?? '').slice(0,40),
        setTotal: Number.isSafeInteger(card?.setTotal) && card.setTotal > 0 ? card.setTotal : null
    }
}

export function printingLabel(card) {
    const language={ko:'한국어',ja:'일본어',en:'영어'}[card.language]
    const set=card.setName && card.setCode && card.setName !== card.setCode
        ? `${card.setName} (${card.setCode})` : card.setName || card.setCode
    return [language,set,card.number && `번호 ${card.number}`].filter(Boolean).join(' · ') || card.clue || '판본 정보 없음'
}

export async function searchCatalogPage(client,params,signal) {
    let data
    for(let attempt=0;attempt<3;attempt++){
        if(signal?.aborted)throw signal.reason || Error('검색을 취소했습니다.')
        const response=await client.get('/cards/catalog',{params,signal})
        data=response.data
        if(!data.pending)break
    }
    return data
}

export function normalizeCatalog(payload) {
    const records=Array.isArray(payload)?payload:payload?.cards
    if(!Array.isArray(records))throw Error('카드 API 응답에 cards 배열이 필요합니다.')
    return records.filter(c=>c&&c.id!=null&&typeof c.name==='string'&&(c.image==null||(typeof c.image==='string'&&/^(https?:\/\/|\/(?!\/)|data:image\/(png|jpeg|webp);base64,)/i.test(c.image)))).map(c=>({
        id:String(c.id),name:c.name.slice(0,100),image:c.image??null,
        person:String(c.person||'').slice(0,80),clue:String(c.clue||'').slice(0,80),memo:String(c.memo||'').slice(0,200),
        source:typeof c.source==='string'&&/^https?:\/\//.test(c.source)?c.source:null
        ,prices:Array.isArray(c.prices)?c.prices:[],...printingFields(c),visualScore:Number(c.visualScore)||0,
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
    const strong=records.filter(c=>Number.isFinite(c.visualScore)&&c.visualScore>=.9&&c.visualScore<=1&&Number.isFinite(c.edgeScore)&&c.edgeScore>=.75&&c.edgeScore<=1)
        .sort((a,b)=>b.visualScore-a.visualScore).slice(0,3)
    if(strong.length){
        warnings.push('서버 이미지·윤곽 비교 후보입니다. 이름·번호와 사진을 직접 확인해주세요.')
        return withWarnings(strong.map(c=>({...c,recognition:{...recognition,method:'visual+edges',candidateCount:records.length},needsReview:true})))
    }
    const current=()=>!signal?.aborted&&isCurrent()
    let ranked
    try { ranked=await rank(photo,records.map(record=>({...record,thumb:record.image,title:record.name})),current,signal) }
    catch(error){
        if(signal?.aborted||error?.code==='ERR_CANCELED'||error?.name==='AbortError'||error?.name==='CanceledError')throw error
        if(!current())return []
        const fallback=records.filter(c=>Number.isFinite(c.visualScore)&&c.visualScore>=.75&&c.visualScore<=1&&Number.isFinite(c.edgeScore)&&c.edgeScore>=.3&&c.edgeScore<=1)
            .sort((a,b)=>b.visualScore-a.visualScore).slice(0,3)
        if(!fallback.length)throw error
        warnings.push((error?.code==='VISION_TIMEOUT'?'추가 이미지 비교 시간이 초과되었습니다.':'추가 이미지 비교를 완료하지 못했습니다.')+' 서버 이미지·윤곽 비교 후보이므로 이름·번호와 사진을 직접 확인해주세요.')
        return withWarnings(fallback.map(c=>({...c,recognition:{...recognition,method:'visual+edges',candidateCount:records.length},needsReview:true})))
    }
    if(!current())return []
    if(ranked.comparisonIncomplete)warnings.push(`추가 이미지 비교 시간이 초과되어 ${ranked.length}/${records.length}장만 비교했습니다. 이름·번호와 사진을 직접 확인해주세요.`)
    if(recognition){
        const matches=ranked.filter(c=>Number.isFinite(c.score)&&c.score>=.75)
            .sort((a,b)=>b.score-a.score).slice(0,3)
            .map(c=>({...c,matchScore:c.score,recognition:{...recognition,method:'mobilenet',candidateCount:ranked.comparisonIncomplete?ranked.length:records.length},needsReview:true}))
        if(matches.length)return withWarnings(matches)
        return withWarnings([])
    }
    const confident=ranked.filter(c=>Number.isFinite(c.score)&&c.score>=.75&&c.visualScore>=.65).map(c=>({...c,matchScore:c.score*.65+c.visualScore*.35})).sort((a,b)=>b.matchScore-a.matchScore).slice(0,3)
    if(confident.length)return withWarnings(confident)
    if(ranked.comparisonIncomplete)return withWarnings([])
    // A low neural score is not proof that the card is absent from the DB.
    // Preserve visually close candidates, explicitly marked for manual review.
    return withWarnings(records.filter(c=>c.visualScore>=.75).sort((a,b)=>b.visualScore-a.visualScore).slice(0,3).map(c=>({...c,needsReview:true})))
}

export function registrationRecord({form,manual,match,selectedImage,scan,original,id}) {
    const info=manual?form:match
    if(!info?.name?.trim())throw Error('카드를 선택하거나 카드 정보 수동 입력에서 이름을 입력하세요.')
    if(selectedImage==='reference'&&!match?.image)throw Error('DB 기준 이미지가 없습니다.')
    return {id,name:info.name.trim(),person:(info.person||'').trim(),clue:(info.clue||'').trim(),memo:(info.memo||'').trim(),...printingFields(match),
        image:selectedImage==='reference'?match.image:scan,
        scannedImage:scan,originalImage:original,referenceImage:match?.image||null,catalogId:match?.id||null,
        source:match?.source||null,sourceImage:match?.image||null,imageChoice:selectedImage,prices:match?.prices||[],sample:false}
}

export function capturedPhoto(card,comparedImage) {
    if(!card)return null
    return [card.scannedImage,card.originalImage].find(src=>
        src && src!==card.referenceImage && src!==card.sourceImage && src!==comparedImage) || null
}

export function correctCardReference(card,match) {
    if(!card || !match?.id || !match.name?.trim())throw Error('수정할 카드와 판본을 선택해주세요.')
    const corrected={
        ...card, ...printingFields(match), catalogId:match.id, name:match.name.trim(), person:match.person||'',
        clue:match.clue||'', source:match.source||null, prices:match.prices||[],
        referenceImage:match.image||null, sourceImage:match.image||null
    }
    if(card.imageChoice==='reference'){
        if(match.image)corrected.image=match.image
        else {
            const scan=capturedPhoto(card,match.image)
            if(!scan)throw Error('이 판본의 기준 이미지가 없어 표시할 사진이 없습니다.')
            corrected.image=scan
            corrected.imageChoice='scan'
        }
    }
    return corrected
}

export function priceSummary(card) {
    const price=card?.prices?.find(p=>p.type==='trend'&&p.variant==='unspecified')||card?.prices?.find(p=>p.type==='marketPrice')||card?.prices?.find(p=>p.type==='trend')||card?.prices?.[0]
    if(!price)return '시세 정보 없음 · 국내 한국어판 시세가 아닙니다.'
    const date=String(price.observedAt).slice(0,10)
    return `해외 참고 가격: ${price.amount} ${price.currency} · ${price.provider} · ${price.variant} · ${price.type} · ${date} 기준`
}
