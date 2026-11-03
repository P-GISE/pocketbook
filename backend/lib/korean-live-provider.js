const {fetchBounded}=require('./upstream')
const {checkAbort}=require('./request-abort')
const sources=require('./korean-reference-sources.json')
const normalize=s=>String(s||'').normalize('NFKC').replace(/\s/g,'').toLowerCase()
const cache=new Map()
const fail=message=>Object.assign(Error(message),{status:502})
const officialId=id=>typeof id==='string'&&/^[A-Z]{1,5}\d{9,12}[A-Za-z]?$/.test(id)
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
function imageInfo(input,brief=false){
    if(typeof input!=='string'||/[%\\\x00-\x20]/.test(input)||input.split('/').some(part=>part==='.'||part==='..'))throw fail('한국 공식 이미지 주소가 올바르지 않습니다.')
    if(brief){if(!input.startsWith('wmimages/'))throw fail('한국 공식 검색 이미지가 올바르지 않습니다.');input='/public-assets/home/data/cards.image_www/data/'+input}
    let url
    try{url=new URL(input.replace(/&amp;/g,'&'),'https://pokemoncard.co.kr')}catch{throw fail('한국 공식 이미지 주소가 올바르지 않습니다.')}
    const match=/^\/public-assets\/home\/data\/cards\.image_www\/data\/wmimages\/(?:[\w.-]+\/){1,5}([\w.-]+)_(\d{1,4})(?:_?[A-Za-z])?\.(?:png|jpg|jpeg)$/i.exec(url.pathname)
    if(url.origin!=='https://pokemoncard.co.kr'||url.username||url.password||url.hash||!match||(url.search&&!/^\?w=\d{1,4}$/.test(url.search)))throw fail('한국 공식 이미지가 카드와 일치하지 않습니다.')
    return {url,setCode:match[1],number:match[2]}
}
async function getKorean(externalId,{signal}={}){
    if(!officialId(externalId))throw Object.assign(Error('지원하지 않는 한국 공식 카드 식별자입니다.'),{status:404})
    return cached('detail:'+externalId,signal,async()=>{
        const {bytes}=await fetchBounded('https://pokemoncard.co.kr/cards/detail/'+externalId,{signal,timeoutMs:8000,maxBytes:768*1024,contentType:/^text\/html\b/i})
        const html=bytes.toString('utf8'),name=/<span class="card-hp title">([\s\S]*?)<\/span>/.exec(html),number=/class="p_num">\s*(\d{1,4})\s*\/\s*([A-Za-z0-9-]{1,20})(?=\s|<|$)/.exec(html)
        const image=/<img[^>]+src="([^"]+)"[^>]+class="feature_image"/.exec(html)
        if(!name||!number||!image||!text(name[1])||text(name[1]).length>200)throw fail('한국 공식 상세의 카드 식별 정보를 확인하지 못했습니다.')
        const info=imageInfo(image[1]),known=sources.find(s=>s.id===externalId)
        if(Number(info.number)!==Number(number[1])||(known&&(info.setCode!==known.setCode||Number(number[1])!==Number(known.number)||normalize(text(name[1]))!==normalize(known.name))))throw fail('한국 공식 상세의 카드 식별 정보가 달라졌습니다.')
        const product=/<a\b[^>]*class="[^"]*\bsearch_href\b[^"]*"[^>]*>([\s\S]*?)<\/a>/.exec(html)
        const total=/^\d+$/.test(number[2])?Number(number[2]):null
        if(total!==null&&(!Number.isSafeInteger(total)||total<1))throw fail('한국 공식 카드의 인쇄 번호가 올바르지 않습니다.')
        return {id:externalId,name:text(name[1]),localId:number[1],set:{id:info.setCode,name:product?text(product[1]).slice(0,200):info.setCode,cardCount:{official:total}},image:info.url.href}
    })
}
async function searchPage(q,page,signal){
    return cached('search:'+JSON.stringify([q,page]),signal,async()=>{
        const body=new FormData()
        for(const [key,value] of Object.entries({action:'search_text_cards',search_params:'cardname',search_text:q,limit:String(page)}))body.set(key,value)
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
async function searchKorean({q='',number='',limit=24,offset=0,signal,deferDetails=false}={}){
    if(typeof q!=='string'||q.length>100||!Number.isSafeInteger(limit)||limit<1||limit>10101||!Number.isSafeInteger(offset)||offset<0||offset>10000||!/^\d{0,4}$/.test(number))throw Object.assign(Error('한국 공식 검색 조건이 올바르지 않습니다.'),{status:400})
    checkAbort(signal)
    q=q.normalize('NFKC').trim()
    const term=normalize(q)
    if(!term)return []
    signal=signal||AbortSignal.timeout(15000)
    if(officialId(q)){
        const card=await getKorean(q,{signal})
        return offset||number&&Number(card.localId)!==Number(number)?[]:[card]
    }
    const fraction=/^\d+(?:\/\d+)?$/.test(term)?Number(term.split('/')[0]):null
    // shortcut: bare numbers and set codes use verified reference discovery until official filter parameters are validated.
    if(fraction!==null||sources.some(s=>normalize(s.setCode)===term)){
        const denominator=term.includes('/')?Number(term.split('/')[1]):null
        const chosen=sources.filter(s=>(!denominator||s.total===denominator)&&(!number||Number(s.number)===Number(number))&&(normalize(s.setCode)===term||(fraction!==null&&Number(s.number)===fraction))).slice(offset,offset+limit)
        if(chosen.length>3)return chosen.map(s=>({id:s.id,name:s.name,localId:s.number,set:{id:s.setCode,name:s.setCode,cardCount:{official:s.total}},image:s.image,discoveryOnly:true}))
        const result=[]
        for(const source of chosen){checkAbort(signal);result.push(await getKorean(source.id,{signal}))}
        return result
    }
    const result=[],seen=new Set()
    let skip=number?offset:offset%30
    for(let page=number?0:Math.floor(offset/30);;page++){
        checkAbort(signal)
        let rows
        try { rows=await searchPage(q,page,signal) }
        catch(error) {
            checkAbort(signal)
            const known=error.discoveryFailure?sources.filter(s=>normalize(s.name).includes(term)&&(!number||Number(s.number)===Number(number))).slice(offset,offset+limit):[]
            if(!known.length)throw error
            const fallback=[]
            for(const source of known){checkAbort(signal);fallback.push({...await getKorean(source.id,{signal}),discoveryError:true})}
            return fallback
        }
        let fresh=0
        for(const row of rows){
            checkAbort(signal)
            if(seen.has(row.id))continue
            seen.add(row.id);fresh++
            if(number&&Number(row.number)!==Number(number))continue
            if(skip){skip--;continue}
            // Global paging hydrates only its final visible page, not every preceding reference.
            if(deferDetails)result.push({id:row.id,localId:row.number,set:{id:row.setCode},image:row.url.href,discoveryOnly:true})
            else {
                const card=await getKorean(row.id,{signal})
                if(new URL(card.image).pathname!==row.url.pathname||!normalize(card.name).includes(term)||(number&&Number(card.localId)!==Number(number)))throw fail('한국 공식 검색 결과와 상세 카드가 일치하지 않습니다.')
                result.push(card)
            }
            if(result.length===limit)return result
        }
        if(rows.length<30)return result
        if(!fresh)throw fail('한국 공식 검색 페이지가 반복되었습니다.')
    }
}
function hasKoreanMatch({setCode,number,name}){return sources.some(s=>s.setCode===setCode&&Number(s.number)===Number(number)&&normalize(s.name)===normalize(name))}
async function getKoreanMatch(fields,options={}){const found=sources.find(s=>s.setCode===fields.setCode&&Number(s.number)===Number(fields.number)&&normalize(s.name)===normalize(fields.name));return found?getKorean(found.id,options):null}
module.exports={getKorean,searchKorean,hasKoreanMatch,getKoreanMatch}
