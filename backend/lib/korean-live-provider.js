const {fetchBounded}=require('./upstream')
const {checkAbort,abortable}=require('./request-abort')
const sources=require('./korean-reference-sources.json')
const normalize=s=>String(s||'').normalize('NFKC').replace(/\s/g,'').toLowerCase()
const cache=new Map()
const scans=new Map(),detailWaiters=new Set()
let activeDetails=0
const busy=()=>Object.assign(Error('한국 공식 카드 검색이 혼잡합니다. 잠시 후 다시 검색해주세요.'),{status:429})
const fail=message=>Object.assign(Error(message),{status:502})
const officialId=id=>typeof id==='string'&&/^[A-Z]{1,5}\d{9,12}[A-Za-z]?$/.test(id)
const energyCode=/^(?:GRA|GRS|FIR|WAT|LIG|PSY|FIG|DAR|MET|FAI|COL|DRA)$/
const setCode=value=>/^(?:[A-Za-z]{1,5}\d+[A-Za-z0-9.-]*|(?:SV|SM|XY|BW|DP)[A-Za-z-]{1,5}|S[A-Za-z-]{1,4}|M[A-Za-z-]{0,4})$/i.test(value)
function text(value){return value.replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").trim()}
async function cached(key,signal,load){
    checkAbort(signal)
    const saved=cache.get(key)
    if(saved&&saved.until>Date.now())return saved.value
    const value=await load()
    checkAbort(signal)
    if(cache.size>=128)cache.delete(cache.keys().next().value)
    cache.set(key,{value,until:Date.now()+45000})
    return value
}
function parseKoreanQuery(q,number='') {
    if(typeof q!=='string'||q.length>100||typeof number!=='string'||!/^\d{0,4}$/.test(number))throw Object.assign(Error('한국 공식 검색 조건이 올바르지 않습니다.'),{status:400})
    q=q.normalize('NFKC').trim()
    if(officialId(q))return {kind:'id',id:q,term:q,...(number?{number:String(Number(number))}:{})}
    const combined=/^([A-Za-z][A-Za-z0-9.-]{0,19}?)(?:\s+|[-#:])([0-9]{1,4})(?:\/([A-Za-z0-9-]{1,20}))?$/.exec(q)
    const fraction=/^(\d{1,4})(?:\/([A-Za-z0-9-]{1,20}))?$/.exec(q)
    const query={kind:'name',term:q,sourceText:q,searchParams:'cardname',...(number?{number:String(Number(number))}:{})}
    if(combined&&setCode(combined[1]))Object.assign(query,{kind:'set',setCode:combined[1],number:String(Number(combined[2])),...(combined[3]?{denominator:combined[3].toUpperCase()}:{})})
    else if(fraction)Object.assign(query,{kind:'number',number:String(Number(fraction[1])),...(fraction[2]?{denominator:fraction[2].toUpperCase()}:{})})
    else if(setCode(q))Object.assign(query,{kind:'set',setCode:q})
    if(query.kind==='number'||(query.kind==='set'&&query.number!==undefined)){
        const denominator=query.denominator
        query.sourceText=query.number.padStart(3,'0')+'/'+(denominator?( /^\d+$/.test(denominator)?String(Number(denominator)).padStart(3,'0'):denominator):'')
        query.searchParams='all'
    }else if(query.kind==='set')Object.assign(query,{sourceText:query.setCode,searchParams:'all'})
    return query
}
function matchesKoreanQuery(card,query){
    if(!query)return false
    const printed=String(card.number??card.localId??''),code=card.setCode??card.set?.id,name=card.setName??card.set?.name
    if(query.kind==='id'&&String(card.externalId??card.id).split(':').at(-1)!==query.id)return false
    if(query.setCode&&normalize(code)!==normalize(query.setCode))return false
    if(query.setName&&!normalize(name).includes(normalize(query.setName)))return false
    if(query.kind==='name'&&!normalize(card.name).includes(normalize(query.term)))return false
    if(query.number!==undefined&&(!/^\d+$/.test(printed)||Number(printed)!==Number(query.number)))return false
    if(query.denominator){
        const actual=card.printedDenominator??card.setTotal??card.set?.cardCount?.official
        if(actual==null)return false
        if(/^\d+$/.test(query.denominator)){
            if(!/^\d+$/.test(String(actual))||Number(actual)!==Number(query.denominator))return false
        }else if(normalize(actual)!==normalize(query.denominator))return false
    }
    return true
}
function imageInfo(input,brief=false){
    if(typeof input==='string')input=input.replace(/%2B/gi,'+')
    if(typeof input!=='string'||/[%\\\x00-\x20]/.test(input)||input.split('/').some(part=>part==='.'||part==='..'))throw fail('한국 공식 이미지 주소가 올바르지 않습니다.')
    if(brief){if(!input.startsWith('wmimages/'))throw fail('한국 공식 검색 이미지가 올바르지 않습니다.');input='/public-assets/home/data/cards.image_www/data/'+input}
    let url
    try{url=new URL(input.replace(/&amp;/g,'&'),'https://pokemoncard.co.kr')}catch{throw fail('한국 공식 이미지 주소가 올바르지 않습니다.')}
    const path=/^\/public-assets\/home\/data\/cards\.image_www\/data\/wmimages\/(?:[\w.+-]+\/){1,5}([\w.+-]+)\.(?:png|jpg|jpeg|webp)$/i.exec(url.pathname)
    const numeric=path&&/^(.+)_(\d{1,4})(?:_?[A-Za-z])?$/.exec(path[1])
    const symbolic=path&&!numeric&&/^(.+)_([A-Z]{3})$/.exec(path[1])
    const match=numeric||(symbolic&&energyCode.test(symbolic[2])&&symbolic)
    if(url.origin!=='https://pokemoncard.co.kr'||url.username||url.password||url.hash||!match||(url.search&&!/^\?w=\d{1,4}$/.test(url.search)))throw fail('한국 공식 이미지가 카드와 일치하지 않습니다.')
    return {url,setCode:match[1],number:match[2]}
}
const reviewedReferences=new Map(sources.filter(source=>source.metadataFallback).map(source=>{
    const image=imageInfo(source.image)
    if(!officialId(source.id)||image.setCode!==source.setCode||image.number!==source.number||!Number.isSafeInteger(source.total)||source.total<1||!/^[a-f0-9]{64}$/.test(source.verifiedImageSha256))throw fail('검증된 한국 공식 기준 이미지의 식별 정보가 올바르지 않습니다.')
    return [source.id,{id:source.id,name:source.name,localId:source.number,printedDenominator:String(source.total),image:image.url.href,
        set:{id:source.setCode,name:source.setName,cardCount:{official:source.total}},metadataFallback:true,discoveryError:true,
        verifiedImageSha256:source.verifiedImageSha256,referenceVerifiedAt:source.verifiedAt}]
}))
async function readDetail(url,signal){
    checkAbort(signal)
    if(activeDetails<2)activeDetails++
    else {
        if(detailWaiters.size>=16)throw busy()
        await new Promise((resolve,reject)=>{
            const ready=()=>{signal?.removeEventListener('abort',cancel);resolve()}
            const cancel=()=>{detailWaiters.delete(ready);reject(signal.reason)}
            detailWaiters.add(ready);signal?.addEventListener('abort',cancel,{once:true})
        })
    }
    try {
        checkAbort(signal)
        return await fetchBounded(url,{signal,timeoutMs:8000,maxBytes:768*1024,contentType:/^text\/html\b/i})
    }finally{
        const next=detailWaiters.values().next().value
        if(next){detailWaiters.delete(next);next()}else activeDetails--
    }
}
function usesLegacyFileIndex(id,info,printed,denominator){
    // SM-P promo records, image files and printed cards each have their own number.
    if(/^SMP\d{10}$/.test(id))return /^\d{3}$/.test(printed)&&denominator==='SM-P'&&
        /^\/public-assets\/home\/data\/cards\.image_www\/data\/wmimages\/SM\/PROMO\/SMP_\d{3}\.png$/.test(info.url.pathname)
    // Some 2017–18 SM files carry the record index while the official detail carries the printed fraction.
    if(!/^BS201[78]\d{6}$/.test(id)||!/^\d{1,4}$/.test(printed)||!/^\d{1,4}$/.test(denominator||''))return false
    const match=/^\/public-assets\/home\/data\/cards\.image_www\/data\/wmimages\/SM\/(SM[\w+-]+)\/SM[\w+-]+_(\d{3})\.png$/i.exec(info.url.pathname)
    return !!match&&match[1].replace(/\+/g,'plus').toLowerCase()===info.setCode.toLowerCase()&&match[2]===id.slice(-3)
}
async function getKorean(externalId,{signal}={}){
    if(!officialId(externalId))throw Object.assign(Error('지원하지 않는 한국 공식 카드 식별자입니다.'),{status:404})
    return cached('detail:'+externalId,signal,async()=>{
        const reviewed=reviewedReferences.get(externalId)
        let bytes
        try{({bytes}=await readDetail('https://pokemoncard.co.kr/cards/detail/'+externalId,signal))}
        catch(error){
            checkAbort(signal)
            const status=error.upstreamStatus
            if(reviewed&&(status===404||status===410||(status>=500&&status<=599)))return reviewed
            throw error
        }
        const html=bytes.toString('utf8'),name=/<span class="card-hp title">([\s\S]*?)<\/span>/.exec(html),number=/class="p_num">\s*([A-Za-z0-9-]{1,20})(?:\s*\/\s*([A-Za-z0-9-]{1,20}))?(?=\s|<|$)/.exec(html)
        const image=/<img[^>]+src="([^"]+)"[^>]+class="feature_image"/.exec(html)
        if(!name||!number||(!/^\d{1,4}$/.test(number[1])&&!energyCode.test(number[1]))||!image||!text(name[1])||text(name[1]).length>200)throw fail('한국 공식 상세의 카드 식별 정보를 확인하지 못했습니다.')
        const info=imageInfo(image[1]),known=sources.find(s=>s.id===externalId)
        if(reviewed&&(number[2]!==reviewed.printedDenominator||info.url.pathname!==new URL(reviewed.image).pathname))throw fail('검증된 기준 카드와 공식 상세의 인쇄 정보가 다릅니다.')
        const fileMismatch=/^\d+$/.test(number[1])?Number(info.number)!==Number(number[1]):energyCode.test(info.number)&&info.number!==number[1]
        if((fileMismatch&&!usesLegacyFileIndex(externalId,info,number[1],number[2]))||(known&&(info.setCode!==known.setCode||Number(number[1])!==Number(known.number)||normalize(text(name[1]))!==normalize(known.name))))throw fail('한국 공식 상세의 카드 식별 정보가 달라졌습니다.')
        const product=/<a\b[^>]*class="[^"]*\bsearch_href\b[^"]*"[^>]*>([\s\S]*?)<\/a>/.exec(html)
        const total=number[2]&&/^\d+$/.test(number[2])?Number(number[2]):null
        if(total!==null&&(!Number.isSafeInteger(total)||total<1))throw fail('한국 공식 카드의 인쇄 번호가 올바르지 않습니다.')
        return {id:externalId,name:text(name[1]),localId:number[1],printedDenominator:number[2]||null,set:{id:info.setCode,name:product?text(product[1]).slice(0,200):info.setCode,cardCount:{official:total}},image:info.url.href}
    })
}
async function searchPage(query,page,signal){
    return cached('search:'+JSON.stringify([query.searchParams,query.sourceText,page]),signal,async()=>{
        const body=new FormData()
        for(const [key,value] of Object.entries({action:'search_text_cards',search_params:query.searchParams,search_text:query.sourceText,limit:String(page)}))body.set(key,value)
        let value
        try {
            const {bytes}=await fetchBounded('https://pokemoncard.co.kr/v2/ajax2_dev2',{method:'POST',body,headers:{'X-Requested-With':'XMLHttpRequest',Origin:'https://pokemoncard.co.kr',Referer:'https://pokemoncard.co.kr/cards'},signal,timeoutMs:8000,maxBytes:256*1024,contentType:/^(?:text\/html|application\/json)\b/i})
            value=JSON.parse(bytes.toString('utf8'))
            if(!value||value.status!==true||!Number.isInteger(value.count)||value.count<0||value.count>30||!Number.isInteger(value.limit)||value.limit!==page+1||!value.result||typeof value.result!=='object'||(Array.isArray(value.result)&&value.result.length))throw fail('한국 공식 카드 검색 응답이 올바르지 않습니다.')
        } catch(error) {
            checkAbort(signal)
            throw Object.assign(error,{discoveryFailure:true})
        }
        const rows=Object.values(value.result)
        if(rows.length!==value.count)throw fail('한국 공식 카드 검색 개수가 일치하지 않습니다.')
        return rows.map(row=>{
            const id=typeof row?.CardNum==='string'?row.CardNum.trim():null
            if(!officialId(id))throw fail('한국 공식 카드 검색 식별자가 올바르지 않습니다.')
            return {id,...imageInfo(row.feature_image,true)}
        })
    })
}
function scanFor(query){
    const key=JSON.stringify([query.kind,query.searchParams,query.sourceText,query.setCode?.toUpperCase(),query.number,query.denominator])
    const now=Date.now()
    for(const [k,s] of scans)if(!s.users&&s.until<=now)scans.delete(k)
    let s=scans.get(key)
    if(!s){
        if(scans.size>=4){
            const victim=[...scans].filter(([,v])=>!v.users).sort((a,b)=>a[1].until-b[1].until)[0]
            if(!victim)throw busy()
            scans.delete(victim[0])
        }
        s={query,page:0,rows:null,pos:0,fresh:0,seen:new Set(),reviewedImages:new Map(),accepted:[],bytes:0,done:false,users:0,lock:null,until:now+45000}
        scans.set(key,s)
    }
    if(s.users>=8)throw busy()
    return s
}
function sameOfficialImage(left,right){
    const a=imageInfo(left).url,b=imageInfo(right).url
    // Official listings can advertise PNG while the detail serves the same printing as WebP.
    return a.pathname===b.pathname||(/\.webp$/i.test(a.pathname)!==/\.webp$/i.test(b.pathname)&&a.pathname.replace(/\.(?:png|jpe?g|webp)$/i,'')===b.pathname.replace(/\.(?:png|jpe?g|webp)$/i,''))
}
async function checkedDetail(row,query,signal){
    const card=await getKorean(row.id,{signal})
    if(!sameOfficialImage(card.image,row.image))throw fail('한국 공식 검색 결과와 상세 카드가 일치하지 않습니다.')
    return matchesKoreanQuery(card,query)?{...card,query}:null
}
async function advanceScan(s,target,signal){
    while(!s.done&&s.accepted.length<target){
        checkAbort(signal)
        if(!s.rows){
            s.rows=await searchPage(s.query,s.page,signal)
            if(!s.page&&!s.rows.length&&s.query.kind==='name'){
                s.query={...s.query,kind:'set',setName:s.query.term,sourceText:s.query.term,searchParams:'all'}
                s.rows=null
                continue
            }
            s.pos=0;s.fresh=0
            for(const row of s.rows)if(reviewedReferences.has(row.id)){
                const previous=s.reviewedImages.get(row.id)
                s.reviewedImages.set(row.id,previous===undefined||previous===row.url.pathname?row.url.pathname:null)
            }
        }
        if(s.pos===s.rows.length){
            if(s.rows.length<30){s.done=true;break}
            if(!s.fresh)throw fail('한국 공식 검색 페이지가 반복되었습니다.')
            s.page++;s.rows=null;continue
        }
        const q=s.query,filter=q.number!==undefined||q.setName
        const chunk=s.rows.slice(s.pos,s.pos+Math.min(filter?2:30,target-s.accepted.length))
        const unique=chunk.filter((r,i)=>!s.seen.has(r.id)&&chunk.findIndex(other=>other.id===r.id)===i)
        if(s.seen.size+unique.length>20000)throw fail('한국 공식 검색 결과가 너무 많습니다. 검색 조건을 좁혀주세요.')
        // Reviewed IDs are verified separately so one unavailable detail cannot discard the ordinary page.
        const refs=unique.filter(r=>!reviewedReferences.has(r.id)&&(!q.setCode||normalize(r.setCode)===normalize(q.setCode)))
            .map(r=>({id:r.id,localId:r.number,set:{id:r.setCode},image:r.url.href,query:q,discoveryOnly:true}))
        // Commit the cursor only after every check in this chunk has finished, in source order.
        const settled=filter?await Promise.allSettled(refs.map(r=>checkedDetail(r,q,signal))):[]
        checkAbort(signal)
        const failure=settled.find(r=>r.status==='rejected')
        if(failure)throw failure.reason
        const accepted=filter?settled.map(r=>r.value).filter(Boolean):refs
        const bytes=accepted.reduce((total,row)=>total+Buffer.byteLength(JSON.stringify(row)),s.bytes)
        if(bytes>8*1024*1024)throw fail('한국 공식 검색 결과가 너무 많습니다. 검색 조건을 좁혀주세요.')
        s.bytes=bytes;s.accepted.push(...accepted)
        for(const r of unique)s.seen.add(r.id)
        s.fresh+=unique.length;s.pos+=chunk.length;s.until=Date.now()+45000
    }
}
async function searchKorean({q='',number='',limit=24,offset=0,signal,deferDetails=false}={}){
    if(!Number.isSafeInteger(limit)||limit<1||!Number.isSafeInteger(offset)||offset<0||offset>10000||offset+limit>10101)throw Object.assign(Error('한국 공식 검색 조건이 올바르지 않습니다.'),{status:400})
    const query=parseKoreanQuery(q,number)
    checkAbort(signal)
    if(!query.term)return []
    signal=signal||AbortSignal.timeout(15000)
    if(query.kind==='id'){
        const card=await getKorean(query.id,{signal})
        return offset||!matchesKoreanQuery(card,query)?[]:[{...card,query}]
    }
    const s=scanFor(query),budget=AbortSignal.timeout(9000),work=AbortSignal.any([signal,budget])
    let ordered,supplementError
    s.users++
    try{
        while(s.lock)await abortable(s.lock,work)
        checkAbort(work)
        let unlock
        s.lock=new Promise(resolve=>{unlock=resolve})
        try{
            await advanceScan(s,offset+limit,work)
            ordered=s.accepted
            for(const reference of reviewedReferences.values()){
                const effective=matchesKoreanQuery(reference,query)?query:s.query
                if(!matchesKoreanQuery(reference,effective))continue
                try{
                    const card=await getKorean(reference.id,{signal:work})
                    const listedImage=s.reviewedImages.get(reference.id)
                    if(listedImage!==undefined&&listedImage!==new URL(card.image).pathname)throw fail('한국 공식 검색 결과와 상세 카드가 일치하지 않습니다.')
                    if(matchesKoreanQuery(card,effective))ordered=[{...card,query:effective},...ordered]
                }catch(error){checkAbort(work);supplementError=error}
            }
            if(supplementError&&ordered.length<=offset)throw supplementError
        }
        finally{s.lock=null;unlock()}
    }catch(error){
        checkAbort(signal)
        if(budget.aborted)return Object.assign([],{pending:true,scanned:s.seen.size})
        const known=error.discoveryFailure&&s.query.kind==='name'?sources.filter(r=>normalize(r.name).includes(normalize(query.term))&&(!query.number||Number(r.number)===Number(query.number))).slice(offset,offset+limit):[]
        if(!known.length)throw error
        const fallback=[]
        for(const r of known)fallback.push({...await getKorean(r.id,{signal}),query,discoveryError:true})
        return fallback
    }finally{s.users--}
    const result=ordered.slice(offset,offset+limit)
    if(supplementError)result.discoveryError=true
    if(!deferDetails)for(let i=0;i<result.length;i++)if(result[i].discoveryOnly){
        const card=await checkedDetail(result[i],s.query,signal)
        if(!card)throw fail('한국 공식 검색 결과와 상세 카드가 일치하지 않습니다.')
        result[i]=card
    }
    return result
}
function hasKoreanMatch({setCode,number,name}){return sources.some(s=>!s.metadataFallback&&s.setCode===setCode&&Number(s.number)===Number(number)&&normalize(s.name)===normalize(name))}
async function getKoreanMatch(fields,options={}){const found=sources.find(s=>!s.metadataFallback&&s.setCode===fields.setCode&&Number(s.number)===Number(fields.number)&&normalize(s.name)===normalize(fields.name));return found?getKorean(found.id,options):null}
module.exports={getKorean,searchKorean,hasKoreanMatch,getKoreanMatch,parseKoreanQuery,matchesKoreanQuery,sameOfficialImage}
