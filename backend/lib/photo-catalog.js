const {readCardText}=require('./card-ocr')
const {createRecognizer}=require('./recognition')
const {searchCards,isTcgSetQuery}=require('./live-catalog')
const {ensureReference}=require('./reference-cache')
const {checkAbort}=require('./request-abort')
const {eastAsian,logoOnly,hasKoreanFooter,usableTitleHint}=require('./ocr-evidence')
const {orientFromCachedReferences,enrichRecognition}=require('./recognition-evidence')
const {enhancePhoto}=require('./photo-variants')
const {extractCardEvidence}=require('./card-text-evidence')
const {fingerprint}=require('./image-features')
const {edgeDescriptor}=require('./card-edges')
const conflict=card=>card.evidence?.numberConflict||card.evidence?.setConflict||card.evidence?.nameConflict
const strong=card=>card.visualScore>=.95&&card.edgeScore>=.9&&!conflict(card)
function photoQueries(ocr){
    const names=[]
    const hint=usableTitleHint(ocr),hintWords=hint.match(/\p{L}[\p{L}\p{M}'’.-]*/gu)||[]
    const preferred=hintWords.join(/[\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(hint)?'':' ')
    for(const line of [hint,String(ocr.title||'')].join('\n').normalize('NFKC').split('\n')){
        const clean=line.replace(/\bHP\s*\d+|\b\d+\s*HP\b/gi,'')
        const words=clean.match(/\p{L}[\p{L}\p{M}'’.-]*/gu)||[]
        const cjk=/[\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(clean)
        const q=words.join(cjk?'':' ').trim()
        if((q.length>=(cjk?2:4)||/^\p{Script=Hangul}$/u.test(q))&&q.length<=40&&!logoOnly(q)&&!names.includes(q)){names.push(q);const joined=words.join('');if(!cjk&&words.length>1&&joined.length>=4&&!names.includes(joined))names.push(joined)}
    }
    names.sort((a,b)=>Number(b===preferred)-Number(a===preferred)||Number(eastAsian(b))-Number(eastAsian(a))||b.length-a.length)
    const chosen=names.slice(0,2)
    const stem=names.find(name=>eastAsian(name)&&name.length>=4)?.replace(/.$/u,'')
    if(stem&&!chosen.includes(stem)){
        // A terminal Han glyph in a Katakana name can be an OCR error; try its printed prefix within the page budget.
        const ambiguousEnding=/^[\p{Script=Katakana}ー]{3,}\p{Script=Han}$/u.test(chosen[0])
        chosen.splice(ambiguousEnding?1:chosen.length,0,stem)
    }
    return chosen.concat(names.filter(name=>!chosen.includes(name))).slice(0,3)
}
function titleLanguage(ocr){
    const primary=detectTitleLanguage(ocr.title),hint=detectTitleLanguage(usableTitleHint(ocr))
    if(primary&&hint&&primary!==hint&&primary!=='en'&&hint!=='en')return null
    if(primary||hint)return primary&&primary!=='en'?primary:hint||primary
    return hasKoreanFooter(ocr)?'ko':null
}
function detectTitleLanguage(value){
    const title=String(value||'').normalize('NFKC')
    const hangul=(title.match(/\p{Script=Hangul}/gu)||[]).length
    const kana=(title.match(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu)||[]).length
    if(hangul>=3&&kana<=1)return 'ko'
    if(kana>=3&&hangul<=1)return 'ja'
    if(!hangul&&!kana&&!/\p{Script=Han}/u.test(title)&&/[a-z]{4}/i.test(title))return 'en'
    return null
}
async function recognizePhoto(buffer,{signal,language,referenceCardId,measure}={}){
    const stage=async(name,run)=>{
        if(!measure)return run()
        const started=performance.now()
        try{return await run()}finally{measure(name,performance.now()-started)}
    }
    const started=Date.now(),oriented=await stage('orientation',()=>orientFromCachedReferences(buffer,{signal,language}))
    buffer=oriented.buffer
    let transform=oriented.transform,evidenceLimited=Boolean(oriented.orientationLimited)
    let ocr={title:'',footer:'',confidence:0},ocrError=null
    const readIndex=typeof process!=='undefined'&&Boolean(require('./catalog-photo-index').catalogIndexPath())&&referenceCardId===undefined
    try{ocr=await stage('ocr',()=>readCardText(buffer,{signal,...(readIndex?{readTitleLine:true}:{})}))}catch{checkAbort(signal);ocrError='글자를 읽지 못해 저장된 이미지 색인에서 비교했습니다.'}
    if(readIndex){
        try{
            const indexed=await stage('image-index',()=>require('./catalog-photo-index').compareCatalogIndex(buffer,{ocr,signal}))
                ||await stage('printing-comparison',()=>require('./printing-comparison').compareM6aPrinting(buffer,{ocr,signal}))
            if(indexed)return {...indexed,transform,detectedLanguage:indexed.indexCards[0].language,warnings:[]}
        }catch{checkAbort(signal)}
    }
    const fraction=String(ocr.footer||'').normalize('NFKC').match(/\b(\d{1,3})\s*\/\s*(\d{2,3})\b/)
    const number=fraction?.[1]||''
    let expectedLanguage=language||titleLanguage(ocr)
    const warnings=[],keys=new Set(),searched=new Set(),names=referenceCardId===undefined?photoQueries(ocr):[]
    const queries=names.map(q=>({q,number,language:expectedLanguage||(/\p{Script=Hangul}/u.test(q)?'ko':/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(q)?'ja':'en'),offset:0}))
    const printed=extractCardEvidence(ocr),fallbackLanguage=expectedLanguage||queries[0]?.language||'all'
    const printedSets=[...new Set((String(ocr.footer||'').normalize('NFKC').match(/[a-z][a-z0-9-]*/gi)||[]).filter(word=>word.toUpperCase()===printed.set))]
    const printedSet=printedSets.length===1?printedSets[0]:null
    const set=printedSet&&(fallbackLanguage==='ko'||(fallbackLanguage!=='all'&&isTcgSetQuery(printedSet)))?printedSet:null
    const fallback=referenceCardId===undefined&&fraction?{
        q:set?(fallbackLanguage==='ko'?set+' '+number+'/'+fraction[2]:set):number+'/'+fraction[2],
        number:set&&fallbackLanguage!=='ko'?number:'',language:fallbackLanguage,offset:0
    }:null
    if(fallback)queries.push(fallback)
    let result,calls=0,matched=false
    let originalFeatures
    const readFeatures=()=>originalFeatures??=Promise.all([fingerprint(buffer),edgeDescriptor(buffer)])
    const recognize=()=>stage('candidate-scoring',()=>createRecognizer()(buffer,{ocr,skipOcr:true,signal,language:expectedLanguage,referenceCardId,readFeatures}))
    if(queries.length){
        result=await recognize()
        checkAbort(signal)
        const first=result.candidates[0]
        // Require printed identity too: similar artwork can be reused across printings.
        matched=Boolean(first&&strong(first)&&first.evidence?.numberMatch===true&&first.evidence.nameScore>=.78)
    }
    // shortcut: three API pages cannot cover every printing; continue with explicit name/set search for broader results.
    while(!matched&&queries.length&&calls<3){
        checkAbort(signal)
        // Reserve a source attempt for printed identity when an OCR name is wrong.
        const retry=fallback&&!searched.has(JSON.stringify(fallback))&&((set&&calls>0)||calls===2)?queries.indexOf(fallback):-1
        const query=retry>=0?queries.splice(retry,1)[0]:queries.shift(),identity=JSON.stringify(query)
        if(searched.has(identity))continue
        searched.add(identity);calls++
        if(query===fallback)warnings.push('이름을 확인하지 못해 세트·카드 번호로 검색했습니다. 세트와 언어를 확인해주세요.')
        let page
        try{page=await stage('upstream-search',()=>searchCards({...query,limit:8,signal}))}
        catch{checkAbort(signal);warnings.push('원본 카드 검색에 실패해 기존 인식 캐시를 함께 확인했습니다.');if(query.number)queries.unshift({...query,number:'',offset:0});continue}
        if(page.pending){warnings.push('원본 카드 검색이 진행 중입니다. 이름·번호 검색에서 이어서 확인해주세요.');continue}
        if(page.cards.some(card=>card.metadataFallback))warnings.push('공식 상세를 조회할 수 없어 별도로 검증한 기준 이미지를 사용했습니다. 카드 정보를 확인해주세요.')
        if(page.partial)warnings.push('일부 원본 카드 검색에 실패했습니다.')
        let prepared=0
        for(const card of page.cards.slice(0,8)){
            if(!card.image||keys.has(card.id)||keys.size>=24)continue
            keys.add(card.id);checkAbort(signal)
            try{await stage('reference-image',()=>ensureReference(card.id,{signal}));prepared++}
            catch{checkAbort(signal);warnings.push('일부 후보 이미지를 색인하지 못했습니다.')}
        }
        if(prepared){
            // Each batch needs a fresh descriptor view including references inserted by this request.
            result=await recognize()
            if(result.candidates.some(strong)){matched=true;break}
        }
        const next=page.hasMore&&Number.isSafeInteger(page.nextOffset)&&page.nextOffset>query.offset?{...query,offset:page.nextOffset}:null
        const broad=query.number?{...query,number:'',offset:0}:null
        if(next){if(prepared)queries.unshift(next);else queries.push(next)}
        if(broad){
            if(!set&&names.length>1)queries.push(broad)
            else if(!prepared||!next)queries.unshift(broad)
            else queries.splice(1,0,broad)
        }
    }
    if(!matched&&calls===3&&queries.length)warnings.push('자동 검색 범위 안에서 비교했습니다. 다른 판본은 이름·세트 검색으로 이어서 확인해주세요.')
    result=result||await recognize()
    if(!result.candidates.some(strong)){
        const remaining=55000-(Date.now()-started)
        if(remaining>=5000){
            const extraEnds=Date.now()+Math.min(15000,remaining),deadline=AbortSignal.timeout(Math.min(15000,remaining)),extraSignal=AbortSignal.any([signal,deadline])
            try{
                const enhanced=await stage('enhance',()=>enhancePhoto(buffer,{signal:extraSignal})),enhancedOcr=await stage('enhanced-ocr',()=>readCardText(enhanced,{signal:extraSignal,quick:true})),enhancedLanguage=language||titleLanguage(enhancedOcr)||expectedLanguage
                let enhancedFeatures
                const readEnhancedFeatures=()=>enhancedFeatures??=Promise.all([fingerprint(enhanced),edgeDescriptor(enhanced)])
                const recognizeEnhanced=()=>stage('candidate-scoring',()=>createRecognizer()(enhanced,{ocr:enhancedOcr,skipOcr:true,signal:extraSignal,language:enhancedLanguage,referenceCardId,readFeatures:readEnhancedFeatures}))
                let improved=await recognizeEnhanced()
                // Reuse any unused source budget when preprocessing makes a previously unreadable name searchable.
                if(!improved.candidates.some(strong)&&referenceCardId===undefined&&calls<3){
                    for(const q of photoQueries(enhancedOcr)){
                        if(calls>=3)break
                        const query={q,number:'',language:enhancedLanguage||'all',offset:0}
                        if(searched.has(JSON.stringify(query)))continue
                        searched.add(JSON.stringify(query));calls++
                        const page=await stage('upstream-search',()=>searchCards({...query,limit:8,signal:extraSignal}))
                        for(const card of page.cards.slice(0,8)){
                            if(!card.image||keys.has(card.id)||keys.size>=24)continue
                            keys.add(card.id)
                            try{await stage('reference-image',()=>ensureReference(card.id,{signal:extraSignal}))}catch{checkAbort(extraSignal)}
                        }
                        improved=await recognizeEnhanced()
                        if(improved.candidates.some(strong))break
                    }
                }
                const score=value=>Math.max(0,...value.candidates.filter(card=>!conflict(card)).map(card=>card.edgeScore*.75+card.visualScore*.25))
                if(!result.candidates.length||(improved.candidates.some(strong)&&!result.candidates.some(strong))||score(improved)>score(result)+.02){result=improved;buffer=enhanced;ocr=enhancedOcr;expectedLanguage=enhancedLanguage;transform={...transform,enhanced:true}}
            }catch{checkAbort(signal);evidenceLimited=true}
            if(!deadline.aborted&&!result.candidates.some(strong)){
                result=await stage('evidence',()=>enrichRecognition(buffer,result,{signal,language:expectedLanguage,timeoutMs:Math.max(1,extraEnds-Date.now())}))
                evidenceLimited=evidenceLimited||result.evidenceLimited===true
            }else if(deadline.aborted)evidenceLimited=true
        }else evidenceLimited=true
    }
    return {...result,transform,evidenceLimited,detectedLanguage:expectedLanguage,ocrError:ocrError||result.ocrError,warnings:[...new Set(warnings)]}
}
async function matchRemotePhoto(buffer,options={}){
 const deadline=AbortSignal.timeout(60000),signal=options.signal?AbortSignal.any([options.signal,deadline]):deadline
 try{return await recognizePhoto(buffer,{signal,language:options.language,referenceCardId:options.referenceCardId,measure:options.measure})}catch(error){if(deadline.aborted&&!options.signal?.aborted)throw Object.assign(Error('사진 인식 시간이 초과되었습니다. 이름·번호로 검색해주세요.'),{status:504});throw error}
}
module.exports={matchRemotePhoto,photoQueries,titleLanguage}
