const {readCardText}=require('./card-ocr')
const {createRecognizer}=require('./recognition')
const {searchCards}=require('./live-catalog')
const {ensureReference}=require('./reference-cache')
const {checkAbort}=require('./request-abort')
const logoOnly=value=>/^(?:vstar|vmax|vunion|mega|tagteam)$/i.test(String(value).replace(/[^\p{L}]/gu,''))
const eastAsian=value=>/[\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(String(value||''))
function usableTitleHint(ocr){
    const hint=String(ocr.titleHint||'').normalize('NFKC')
    return logoOnly(hint)||(eastAsian(ocr.title)&&!eastAsian(hint))?'':hint
}
function photoQueries(ocr){
    const names=[]
    const hint=usableTitleHint(ocr),hintWords=hint.match(/\p{L}[\p{L}\p{M}'’.-]*/gu)||[]
    const preferred=hintWords.join(/[\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(hint)?'':' ')
    for(const line of [hint,String(ocr.title||'')].join('\n').normalize('NFKC').split('\n')){
        const clean=line.replace(/\bHP\s*\d+|\b\d+\s*HP\b/gi,'')
        const words=clean.match(/\p{L}[\p{L}\p{M}'’.-]*/gu)||[]
        const cjk=/[\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(clean)
        const q=words.join(cjk?'':' ').trim()
        if(q.length>=(cjk?2:4)&&q.length<=40&&!logoOnly(q)&&!names.includes(q)){names.push(q);const joined=words.join('');if(!cjk&&words.length>1&&joined.length>=4&&!names.includes(joined))names.push(joined)}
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
    return primary&&primary!=='en'?primary:hint||primary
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
async function recognizePhoto(buffer,{signal,language,referenceCardId}={}){
    let ocr={title:'',footer:'',confidence:0},ocrError=null
    try{ocr=await readCardText(buffer,{signal})}catch{checkAbort(signal);ocrError='글자를 읽지 못해 저장된 이미지 색인에서 비교했습니다.'}
    const fraction=String(ocr.footer||'').normalize('NFKC').match(/\b(\d{1,3})\s*\/\s*(\d{2,3})\b/)
    const number=fraction?.[1]||''
    const expectedLanguage=language||titleLanguage(ocr)
    const warnings=[],keys=new Set(),searched=new Set(),names=referenceCardId===undefined?photoQueries(ocr):[]
    const queries=names.map(q=>({q,number,language:expectedLanguage||(/\p{Script=Hangul}/u.test(q)?'ko':/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(q)?'ja':'en'),offset:0}))
    if(referenceCardId===undefined&&!queries.length&&fraction){
        queries.push({q:number+'/'+fraction[2],number:'',language:expectedLanguage||'all',offset:0})
        warnings.push('이름을 읽지 못해 카드 번호로 검색했습니다. 세트와 언어를 확인해주세요.')
    }
    let result,calls=0,matched=false
    const recognize=()=>createRecognizer()(buffer,{ocr,skipOcr:true,signal,language:expectedLanguage,referenceCardId})
    // shortcut: three API pages cannot cover every printing; continue with explicit name/set search for broader results.
    while(queries.length&&calls<3){
        checkAbort(signal)
        const query=queries.shift(),identity=JSON.stringify(query)
        if(searched.has(identity))continue
        searched.add(identity);calls++
        let page
        try{page=await searchCards({...query,limit:8,signal})}
        catch{checkAbort(signal);warnings.push('원본 카드 검색에 실패해 기존 인식 캐시를 함께 확인했습니다.');if(query.number)queries.unshift({...query,number:'',offset:0});continue}
        if(page.pending){warnings.push('원본 카드 검색이 진행 중입니다. 이름·번호 검색에서 이어서 확인해주세요.');continue}
        if(page.cards.some(card=>card.metadataFallback))warnings.push('공식 상세를 조회할 수 없어 별도로 검증한 기준 이미지를 사용했습니다. 카드 정보를 확인해주세요.')
        if(page.partial)warnings.push('일부 원본 카드 검색에 실패했습니다.')
        let prepared=0
        for(const card of page.cards.slice(0,8)){
            if(!card.image||keys.has(card.id)||keys.size>=24)continue
            keys.add(card.id);checkAbort(signal)
            try{await ensureReference(card.id,{signal});prepared++}
            catch{checkAbort(signal);warnings.push('일부 후보 이미지를 색인하지 못했습니다.')}
        }
        if(prepared){
            // Each batch needs a fresh descriptor view including references inserted by this request.
            result=await recognize()
            if(result.candidates.some(card=>card.visualScore>=.95&&card.edgeScore>=.9&&!card.evidence?.numberConflict)){matched=true;break}
        }
        const next=page.hasMore&&Number.isSafeInteger(page.nextOffset)&&page.nextOffset>query.offset?{...query,offset:page.nextOffset}:null
        const broad=query.number?{...query,number:'',offset:0}:null
        if(next){if(prepared)queries.unshift(next);else queries.push(next)}
        if(broad){
            if(!prepared||!next)queries.unshift(broad)
            else queries.splice(1,0,broad)
        }
    }
    if(!matched&&calls===3&&queries.length)warnings.push('자동 검색 범위 안에서 비교했습니다. 다른 판본은 이름·세트 검색으로 이어서 확인해주세요.')
    result=result||await recognize()
    return {...result,detectedLanguage:expectedLanguage,ocrError:ocrError||result.ocrError,warnings:[...new Set(warnings)]}
}
async function matchRemotePhoto(buffer,options={}){
 const deadline=AbortSignal.timeout(60000),signal=options.signal?AbortSignal.any([options.signal,deadline]):deadline
 try{return await recognizePhoto(buffer,{signal,language:options.language,referenceCardId:options.referenceCardId})}catch(error){if(deadline.aborted&&!options.signal?.aborted)throw Object.assign(Error('사진 인식 시간이 초과되었습니다. 이름·번호로 검색해주세요.'),{status:504});throw error}
}
module.exports={matchRemotePhoto,photoQueries,titleLanguage}
