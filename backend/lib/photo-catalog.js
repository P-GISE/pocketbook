const {readCardText,readPromoTitle,prepareOcr}=require('./card-ocr')
const {createRecognizer,ocrHints,textEvidence}=require('./recognition')
const {getPool,dialect}=require('./db')
const {searchCards,isTcgSetQuery,present}=require('./live-catalog')
const {searchPromos,getFreshCachedPromos,preloadPromos,rememberPreview}=require('./english-promos')
const {ensureReference,downloadReference,getCachedImage}=require('./reference-cache')
const {checkAbort,query:dbQuery}=require('./request-abort')
const {eastAsian,logoOnly,hasKoreanFooter,usableTitleHint}=require('./ocr-evidence')
const {orientFromCachedReferences,enrichRecognition}=require('./recognition-evidence')
const {enhancePhoto}=require('./photo-variants')
const {extractCardEvidence}=require('./card-text-evidence')
const {fingerprint,similarity}=require('./image-features')
const {edgeDescriptor,edgeSimilarity,loadCv,cropUprightCard}=require('./card-edges')
const {compareCompactIndex,compareKoreanPrintings,comparePhotographedPrinting}=require('./compact-photo-index')
if(process.env.POCKETBOOK_COMPACT_INDEX){
    loadCv().catch(()=>{})
    prepareOcr().catch(()=>{})
    preloadPromos().catch(()=>{})
    require('./card-keypoints').preloadKeypoints()
}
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
async function correctedJapaneseName(term,signal,pool){
    if(!/^[\p{Script=Katakana}ー]{5,20}$/u.test(term))return null
    const [rows]=await dbQuery(pool||getPool(),`SELECT DISTINCT name_key FROM pocketbook_ocr.reference_text
        WHERE language='ja' AND (left(name_key,3)=left(?,3) OR right(name_key,3)=right(?,3))
        LIMIT 129`,[term,term],signal)
    if(rows.length>128||rows.some(row=>row.name_key===term))return null
    const names=rows.map(row=>row.name_key).filter(name=>textEvidence({title:term},{name}).fuzzyName)
    return names.length===1?names[0]:null
}
async function japaneseNameForPrinting(printed,signal){
    if(!printed.number||!printed.total)return null
    const fraction=`[[:<:]]0*${printed.number}[[:space:]]*/[[:space:]]*0*${printed.total}[[:>:]]`
    const [rows]=await dbQuery(getPool(),`SELECT DISTINCT name_key FROM pocketbook_ocr.reference_text
        WHERE language='ja' AND name_key IS NOT NULL AND footer_confidence>=70
          AND footer ~ ? AND (?::text IS NULL OR upper(set_code)=?)
        LIMIT 2`,[fraction,printed.set,printed.set],signal)
    return rows.length===1?rows[0].name_key:null
}
async function verifiedPrintingReferences(ocr,printed,language,signal){
    const names=new Set(ocrHints(ocr).names.map(name=>name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'')))
    if(language!=='ja'&&!names.size)return []
    const fraction=`[[:<:]]0*${printed.number}[[:space:]]*/[[:space:]]*0*${printed.total}[[:>:]]`
    const [rows]=await dbQuery(getPool(),`SELECT provider,external_id,name_key,set_code,image_url,image_sha256
        FROM pocketbook_ocr.reference_text WHERE language=?
        AND provider=? AND image_sha256 ~ '^[0-9a-f]{64}$'
        AND (?::text='ja' OR name_key=ANY(?::text[]))
        AND (?::text IS NULL OR upper(set_code)=?)
        AND ((ltrim(printed_number,'0')=? AND ltrim(split_part(printed_total,'.',1),'0')=?)
             OR (footer_confidence>=70 AND footer ~ ?))
        LIMIT 33`,[language,language==='ko'?'pokemon-korea':'tcgdex',language,[...names],printed.set,printed.set,
        printed.number,printed.total,fraction],signal)
    if(rows.length>32)return []
    const exact=rows.filter(row=>names.has(row.name_key))
    return exact.length?exact:rows.length===1?rows:[]
}
async function compareKoreanVariants(rows,readFeatures,signal){
    // shortcut: require both color and edge agreement for a pair of verified variants.
    if(rows.length!==2||!rows[0].name_key||rows[0].name_key!==rows[1].name_key||
        !rows[0].set_code||rows[0].set_code!==rows[1].set_code||rows[0].image_sha256===rows[1].image_sha256)return null
    const [a,b]=rows.map(row=>row.external_id).sort()
    if(b!==a+'m')return null
    const [[photo,edges],references]=await Promise.all([readFeatures(),Promise.all(rows.map(async row=>{
        const id='pokemon-korea:ko:'+row.external_id
        const cached=await getCachedImage(id,{signal})
        const image=cached?.hash===row.image_sha256?cached:await downloadReference({
            id,sourceImageUrl:row.image_url,metadataFallback:true,verifiedImageSha256:row.image_sha256
        },{signal})
        const [visual,shape]=await Promise.all([fingerprint(image.bytes),edgeDescriptor(image.bytes)])
        checkAbort(signal)
        return {row,image:cached?.hash===row.image_sha256?undefined:{...image,sourceUrl:row.image_url},visual,shape}
    }))])
    const candidates=references.map(reference=>({...reference,visual:similarity(photo,reference.visual),
        edge:edgeSimilarity(edges.bits,reference.shape.bits)}))
    const [best,other]=candidates.sort((a,b)=>b.edge-a.edge)
    return best.visual>=.9&&best.edge>=.9&&best.visual-other.visual>=.02&&best.edge-other.edge>=.025?best:null
}
async function cachedReferenceHasVerifiedImage(id,signal){
    const [rows]=await dbQuery(getPool(),`SELECT 1 FROM card_images i
        JOIN card_source_links l ON l.card_id=i.card_id JOIN data_sources s ON s.id=l.source_id
        JOIN pocketbook_ocr.reference_text r ON r.provider=s.code AND r.language=l.language_code
            AND r.external_id=l.external_card_id AND r.image_sha256=i.content_hash
        WHERE i.card_id=? LIMIT 1`,[id],signal)
    return rows.length===1
}
async function recognizePhoto(buffer,{signal,language,referenceCardId,measure}={}){
    const stage=async(name,run)=>{
        if(!measure)return run()
        const started=performance.now()
        try{return await run()}finally{measure(name,performance.now()-started)}
    }
    const started=Date.now(),oriented=await stage('orientation',()=>orientFromCachedReferences(buffer,{signal,language}))
    buffer=oriented.buffer
    const keypointState={}
    const denseKeypointState={}
    let keypointBoundary
    const readKeypointBoundary=()=>keypointBoundary??=cropUprightCard(buffer,{nested:true,edges:true})
    let promoController
    try{
    let transform=oriented.transform,evidenceLimited=Boolean(oriented.orientationLimited)
    let ocr={title:'',footer:'',confidence:0},ocrError=null
    let colorPromise,edgePromise
    const readColor=()=>colorPromise??=fingerprint(buffer)
    const readEdges=()=>edgePromise??=edgeDescriptor(buffer)
    const readFeatures=()=>Promise.all([readColor(),readEdges()])
    const readIndex=typeof process!=='undefined'&&Boolean(require('./catalog-photo-index').catalogIndexPath())&&referenceCardId===undefined
    if(referenceCardId===undefined&&process.env.POCKETBOOK_COMPACT_INDEX){
        try{
            const indexed=await stage('compact-image-index',()=>compareCompactIndex(buffer,{signal,readColor,readEdges}))
            if(indexed)return {...indexed,transform,detectedLanguage:indexed.indexCards[0].language,warnings:[]}
        }catch{colorPromise=edgePromise=undefined;checkAbort(signal)}
    }else if(readIndex){
        try{
            const indexed=await stage('preindexed-image',()=>require('./catalog-photo-index').compareCatalogIndex(buffer,{imageFirst:true,signal}))
            if(indexed)return {...indexed,transform,detectedLanguage:indexed.indexCards[0].language,warnings:[]}
        }catch{checkAbort(signal)}
    }
    let promoTitle,reframePromise
    const readReframe=()=>reframePromise??=stage('photo-boundary',()=>cropUprightCard(buffer,{nested:true}))
    const promoEligible=referenceCardId===undefined&&process.env.POCKETBOOK_COMPACT_INDEX&&dialect==='postgres'&&(!language||language==='en')
    let promoHintPromise,promoHintReady=false,promoHintResult
    const readPromoHint=()=>{
        if(!promoHintPromise){
            checkAbort(signal)
            promoController=new AbortController()
            const hintSignal=AbortSignal.any([signal,promoController.signal])
            const refresh=preloadPromos().catch(()=>{})
            const hint=stage('promo-title',async()=>{
                checkAbort(hintSignal)
                const exactCrop=await cropUprightCard(buffer)
                checkAbort(hintSignal)
                const cropped=exactCrop||await readReframe(),input=cropped||buffer
                checkAbort(hintSignal)
                return {promo:await readPromoTitle(input,{signal:hintSignal,cropped:Boolean(cropped),reframed:!exactCrop&&Boolean(cropped)}),input}
            }).catch(()=>null)
            promoHintPromise=Promise.all([hint,refresh]).then(([value])=>{promoHintReady=true;promoHintResult=value;return value})
        }
        return promoHintPromise
    }
    const waitPromoHint=timeout=>{
        checkAbort(signal)
        const pending=readPromoHint()
        if(promoHintReady)return Promise.resolve(promoHintResult)
        return new Promise((resolve,reject)=>{
            let timer,settled=false
            const finish=(value,rejected=false)=>{
                if(settled)return
                settled=true;clearTimeout(timer);signal.removeEventListener('abort',abort)
                if(rejected)reject(value);else resolve(value)
            }
            const abort=()=>finish(signal.reason,true)
            if(signal.aborted){abort();return}
            signal.addEventListener('abort',abort,{once:true})
            if(timeout!==undefined)timer=setTimeout(()=>finish(null),timeout)
            pending.then(value=>finish(value),error=>finish(error,true))
        })
    }
    const verifyPromo=async({promo,input},rows,promoSignal)=>{
        checkAbort(promoSignal)
        if(!rows.length)return null
        const {pixels,createCorrelation}=require('./printing-comparison')
        const correlation=createCorrelation((await loadCv()).cv)
        const [photo,[color,edges]]=await Promise.all([pixels(input),input===buffer?readFeatures():Promise.all([fingerprint(input),edgeDescriptor(input)])])
        checkAbort(promoSignal)
        const scores=await Promise.allSettled(rows.map(async row=>{
            const card=present('tcgdex','en',row,'limitless-mep')
            const reference=await downloadReference(card,{signal:promoSignal})
            const [visual,grey,shape]=await Promise.all([fingerprint(reference.bytes),pixels(reference.bytes),edgeDescriptor(reference.bytes)])
            checkAbort(promoSignal)
            const title=input!==buffer?correlation(photo,grey,[78,20,108,43],15,14,2):0
            const footer=input!==buffer?correlation(photo,grey,[22,468,90,20],15,15,2):0
            return {card,reference,visualScore:similarity(color,visual),edgeScore:edgeSimilarity(edges.bits,shape.bits),
                art:correlation(photo,grey,[75,105,200,150],22,18,3),title,footer}
        }))
        checkAbort(promoSignal)
        if(scores.some(result=>result.status!=='fulfilled'))return null
        const [best,next]=scores.map(result=>result.value).sort((a,b)=>b.art-a.art)
        // shortcut: this threshold covers skewed promo photos with an exact English title; widen with labeled fixtures.
        const verifiedCrop=best.visualScore>=.68&&best.title>=.60&&best.footer>=.5&&
            (best.art>=.42||(best.edgeScore>=.65&&best.title>=.74&&best.footer>=.74))
        if((best.visualScore<.78&&!verifiedCrop)||best.edgeScore<.5||best.art<.30||(next&&best.art-next.art<.08))return null
        const {card,visualScore,edgeScore}=best
        rememberPreview(card.id,best.reference)
        return {indexCards:[{...card,visualScore,edgeScore,ocrScore:textEvidence(promo,card).score,needsReview:true}],
            candidates:[],ocr:promo,method:'ocr+edges',transform,detectedLanguage:'en',evidenceLimited:true,warnings:[]}
    }
    let cachedPromoAttempted=false
    const tryCachedPromo=async hint=>{
        checkAbort(signal)
        if(!hint?.promo||cachedPromoAttempted)return null
        cachedPromoAttempted=true
        promoTitle=hint.promo.title
        const rows=getFreshCachedPromos(promoTitle)
        if(!rows.length)return null
        const promoSignal=AbortSignal.any([signal,AbortSignal.timeout(5500)])
        return stage('english-promo-cached',()=>verifyPromo(hint,rows,promoSignal))
    }
    if(referenceCardId===undefined&&process.env.POCKETBOOK_COMPACT_INDEX){
        let initialPrinting=true,wideFrame=false
        try{
            const upright=await stage('upright-printing',async()=>{
                const {autoOrient}=await require('sharp')(buffer,{limitInputPixels:20000000}).metadata()
                const ratio=autoOrient.width/autoOrient.height
                if(Number.isFinite(ratio)){
                    initialPrinting=ratio>=.70&&ratio<=.735
                    wideFrame=ratio>=.90
                }
                if(ratio<.70||ratio>.735)return null
                let regionalFamily
                const candidate=await comparePhotographedPrinting(buffer,{signal,onFamilyCandidates:evidence=>{regionalFamily=evidence}})
                if(!candidate){
                    if(!regionalFamily)return null
                    return await require('./card-keypoints').verifyIndexedPrinting(buffer,regionalFamily.candidates[0].id,{signal,measure,regionalFamily})||null
                }
                const verified=await require('./card-keypoints').verifyIndexedPrinting(buffer,candidate.indexCards[0].id,{signal,measure})
                return verified===undefined?candidate:verified
            })
            if(upright)return {...upright,transform,detectedLanguage:upright.indexCards[0].language,warnings:[]}
        }catch{checkAbort(signal)}
        if(initialPrinting&&dialect==='postgres'&&(!language||language==='ko'))try{
            const regional=await stage('upright-korean-printing',async()=>{
                const candidate=await compareKoreanPrintings(buffer,{signal,readColor,readEdges})
                if(!candidate)return null
                const id=candidate.indexCards[0].id
                const verified=await require('./card-keypoints').verifyIndexedPrinting(buffer,id,{signal,measure})
                return verified?.indexCards[0]?.id===id?verified:null
            })
            if(regional)return {...regional,transform,detectedLanguage:regional.indexCards[0].language,warnings:[]}
        }catch{checkAbort(signal)}
        if(dialect==='postgres')try{
            const reframe=await readReframe()
            if(reframe){
                const printing=await stage('reframed-printing',async()=>{
                    const candidate=await comparePhotographedPrinting(reframe,{signal})
                    if(!candidate)return null
                    const verified=await require('./card-keypoints').verifyIndexedPrinting(reframe,candidate.indexCards[0].id,{signal,measure})
                    if(verified===null)return null
                    return {...(verified||candidate),printingFamilyVerified:true}
                })
                if(printing)return {...printing,transform,detectedLanguage:printing.indexCards[0].language,warnings:[]}
            }
        }catch{checkAbort(signal)}
        if(promoEligible)readPromoHint()
        if(initialPrinting)try{
            const local=await stage('initial-keypoints',()=>require('./card-keypoints').compareKeypoints(buffer,{signal,measure,initial:true,state:keypointState}))
            if(local)return {...local,transform,detectedLanguage:local.indexCards[0].language,warnings:[]}
        }catch{checkAbort(signal)}
        if(promoEligible&&initialPrinting){
            try{
                const result=await tryCachedPromo(await waitPromoHint(750))
                if(result)return result
            }catch{checkAbort(signal)}
        }
        if(wideFrame)try{
            const local=await stage('wide-dense-keypoints',()=>require('./card-keypoints').compareKeypoints(buffer,{signal,measure,dense:true,state:denseKeypointState,readBoundary:readKeypointBoundary}))
            if(local)return {...local,transform,detectedLanguage:local.indexCards[0].language,warnings:[]}
        }catch{checkAbort(signal)}
        try{
            const local=await stage('ordinary-keypoints',()=>require('./card-keypoints').compareKeypoints(buffer,{signal,measure,deferWeak:true,state:keypointState,readBoundary:readKeypointBoundary}))
            if(local)return {...local,transform,detectedLanguage:local.indexCards[0].language,warnings:[]}
        }catch{checkAbort(signal)}
        if(promoEligible&&!cachedPromoAttempted&&(!initialPrinting||promoHintReady))try{
            const result=await tryCachedPromo(initialPrinting?promoHintResult:await waitPromoHint(750))
            if(result)return result
        }catch{checkAbort(signal)}
        if(!initialPrinting&&!wideFrame)try{
            if(await readKeypointBoundary()){
                const local=await stage('boundary-keypoints',()=>require('./card-keypoints').compareKeypoints(buffer,{signal,measure,dense:true,boundaryOnly:true,readBoundary:readKeypointBoundary}))
                if(local)return {...local,transform,detectedLanguage:local.indexCards[0].language,warnings:[]}
            }
        }catch{checkAbort(signal)}
        if(!wideFrame)try{
            const local=await stage('dense-keypoints',()=>require('./card-keypoints').compareKeypoints(buffer,{signal,measure,dense:true,state:denseKeypointState,readBoundary:readKeypointBoundary}))
            if(local)return {...local,transform,detectedLanguage:local.indexCards[0].language,warnings:[]}
        }catch{checkAbort(signal)}
        try{
            const local=await stage('local-keypoints',()=>require('./card-keypoints').compareKeypoints(buffer,{signal,measure,state:keypointState,readBoundary:readKeypointBoundary}))
            if(local)return {...local,transform,detectedLanguage:local.indexCards[0].language,warnings:[]}
        }catch{checkAbort(signal)}
    }
    if(promoEligible){
        try{
            const hint=await waitPromoHint()
            checkAbort(signal)
            if(hint?.promo){
                const {promo}=hint
                promoTitle=promo.title
                const promoSignal=AbortSignal.any([signal,AbortSignal.timeout(5500)])
                const result=await stage('english-promo',async()=>{
                    checkAbort(promoSignal)
                    const rows=await searchPromos(promo.title,null,promoSignal)
                    return verifyPromo(hint,rows,promoSignal)
                })
                if(result)return result
            }
        }catch{checkAbort(signal)}
    }
    if(referenceCardId===undefined&&process.env.POCKETBOOK_COMPACT_INDEX){
        try{
            const border=await stage('yellow-boundary',()=>cropUprightCard(buffer,{yellow:true}))
            if(border){
                const printing=await stage('border-printing',async()=>await compareCompactIndex(border,{signal})||await comparePhotographedPrinting(border,{signal}))
                if(printing)return {...printing,transform,detectedLanguage:printing.indexCards[0].language,warnings:[]}
            }
        }catch{checkAbort(signal)}
    }
    async function matchVerifiedPrinting(ocr,printed,fallbackLanguage){
        if(dialect!=='postgres'||referenceCardId!==undefined||!printed.number||!printed.total||
            !['ko','ja','en'].includes(fallbackLanguage))return null
        const warnings=[]
        const fastSignal=AbortSignal.any([signal,AbortSignal.timeout(3500)])
        try{
            const direct=await stage('verified-printing',async()=>{
                const rows=await verifiedPrintingReferences(ocr,printed,fallbackLanguage,fastSignal)
                const selected=rows.length===1?{row:rows[0]}:fallbackLanguage==='ko'
                    ? await compareKoreanVariants(rows,readFeatures,fastSignal):null
                if(!selected)return null
                const row=selected.row,key=[row.provider,fallbackLanguage,row.external_id].join(':')
                const [reference]=await Promise.all([ensureReference(key,{signal:fastSignal,expectedImageHash:row.image_sha256,expectedImageUrl:row.image_url,preparedImage:selected.image}),readFeatures()])
                const candidate=await createRecognizer()(buffer,{
                    ocr,skipOcr:true,signal:fastSignal,language:fallbackLanguage,referenceCardId:reference.id,readFeatures
                })
                const first=candidate.candidates[0]
                if(!first||candidate.method!=='ocr+edges'||!first.evidence.numberMatch||conflict(first)||
                    first.visualScore<.9||first.edgeScore<.75)return null
                return candidate
            })
            if(direct)return {...direct,transform,detectedLanguage:fallbackLanguage,evidenceLimited,ocrError,warnings}
        }catch{checkAbort(signal)}
    }
    if(referenceCardId===undefined&&process.env.POCKETBOOK_COMPACT_INDEX&&dialect==='postgres'){
        if(!language||language==='ko'){
            try{
                const printing=await stage('korean-printing-regions',()=>compareKoreanPrintings(buffer,{signal,readColor,readEdges}))
                if(printing)return {...printing,transform,detectedLanguage:'ko',warnings:[]}
            }catch{checkAbort(signal)}
        }
        try{
            const quick=await stage('quick-ocr',()=>readCardText(buffer,{signal,quick:true,printingQuick:true}))
            const direct=await matchVerifiedPrinting(quick,extractCardEvidence(quick),language||titleLanguage(quick))
            if(direct)return direct
        }catch{checkAbort(signal)}
    }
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
    let expectedLanguage=language||(promoTitle&&ocrHints(ocr).names.some(name=>name.toLowerCase()===promoTitle.toLowerCase())
        ? 'en' : titleLanguage(ocr))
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
    let result,calls=0,matched=false,correctedQuery
    async function preparePage(cards,signal,onFailure){
        const candidates=[]
        for(const card of cards.slice(0,8)){
            if(!card.image||keys.has(card.id)||keys.size>=24)continue
            keys.add(card.id)
            candidates.push(card.id)
        }
        const prepare=async id=>{
            checkAbort(signal)
            return stage('reference-image',()=>ensureReference(id,{signal}))
        }
        let prepared=0
        for(let i=0;i<candidates.length;i+=2){
            checkAbort(signal)
            const batch=candidates.slice(i,i+2)
            const outcomes=await Promise.allSettled(batch.map(prepare))
            for(const [index,outcome] of outcomes.entries()){
                checkAbort(signal)
                if(outcome.status==='fulfilled'){prepared++;continue}
                if(outcome.reason?.status===429){
                    try{await prepare(batch[index]);prepared++;continue}catch{checkAbort(signal)}
                }
                onFailure?.()
            }
        }
        return prepared
    }
    const recognize=()=>stage('candidate-scoring',()=>createRecognizer()(buffer,{ocr,skipOcr:true,signal,language:expectedLanguage,referenceCardId,readFeatures}))
    const direct=await matchVerifiedPrinting(ocr,printed,fallbackLanguage)
    if(direct)return direct
    if(queries.length){
        result=await recognize()
        checkAbort(signal)
        const first=result.candidates[0]
        // Require printed identity too: similar artwork can be reused across printings.
        matched=Boolean(first&&strong(first)&&first.evidence?.numberMatch===true&&first.evidence.nameScore>=.78)
        if(!matched&&dialect==='postgres'&&referenceCardId===undefined&&!printed.number&&
            result.method==='ocr+edges'&&result.candidates.length===1&&strong(first)&&first.evidence?.nameScore>=.78){
            try{matched=await stage('verified-cached-printing',()=>cachedReferenceHasVerifiedImage(first.id,signal))}
            catch{checkAbort(signal)}
        }
    }
    if(!matched&&dialect==='postgres'&&queries[0]?.language==='ja'&&referenceCardId===undefined){
        try{
            const corrected=await stage('ocr-name-lookup',async()=>
                await correctedJapaneseName(queries[0].q,signal)||await japaneseNameForPrinting(printed,signal))
            if(corrected&&!queries.some(query=>query.q===corrected)){
                correctedQuery={...queries[0],q:corrected}
                queries.unshift(correctedQuery)
            }
        }catch{checkAbort(signal)}
    }
    // shortcut: three API pages cannot cover every printing; continue with explicit name/set search for broader results.
    while(!matched&&queries.length&&calls<3){
        checkAbort(signal)
        // Reserve a source attempt for printed identity when an OCR name is wrong.
        const retry=fallback&&!searched.has(JSON.stringify(fallback))&&((set&&calls>0)||calls===2)?queries.indexOf(fallback):-1
        const query=retry>=0?queries.splice(retry,1)[0]:queries.shift(),identity=JSON.stringify(query)
        if(searched.has(identity))continue
        searched.add(identity)
        if(query!==correctedQuery)calls++
        if(query===fallback)warnings.push('이름을 확인하지 못해 세트·카드 번호로 검색했습니다. 세트와 언어를 확인해주세요.')
        let page
        try{page=await stage('upstream-search',()=>searchCards({...query,limit:8,signal}))}
        catch{checkAbort(signal);warnings.push('원본 카드 검색에 실패해 기존 인식 캐시를 함께 확인했습니다.');if(query.number)queries.unshift({...query,number:'',offset:0});continue}
        if(page.pending){warnings.push('원본 카드 검색이 진행 중입니다. 이름·번호 검색에서 이어서 확인해주세요.');continue}
        if(page.cards.some(card=>card.metadataFallback))warnings.push('공식 상세를 조회할 수 없어 별도로 검증한 기준 이미지를 사용했습니다. 카드 정보를 확인해주세요.')
        if(page.partial)warnings.push('일부 원본 카드 검색에 실패했습니다.')
        const prepared=await preparePage(page.cards,signal,()=>warnings.push('일부 후보 이미지를 색인하지 못했습니다.'))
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
                        await preparePage(page.cards,extraSignal)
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
    }finally{promoController?.abort();keypointState.dispose?.();denseKeypointState.dispose?.()}
}
async function matchRemotePhoto(buffer,options={}){
 const deadline=AbortSignal.timeout(60000),signal=options.signal?AbortSignal.any([options.signal,deadline]):deadline
 try{return await recognizePhoto(buffer,{signal,language:options.language,referenceCardId:options.referenceCardId,measure:options.measure})}catch(error){if(deadline.aborted&&!options.signal?.aborted)throw Object.assign(Error('사진 인식 시간이 초과되었습니다. 이름·번호로 검색해주세요.'),{status:504});throw error}
}
module.exports={matchRemotePhoto,photoQueries,titleLanguage,correctedJapaneseName}
