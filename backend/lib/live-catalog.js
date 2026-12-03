const { fetchBounded } = require('./upstream')
const { checkAbort } = require('./request-abort')

const LANGUAGES = ['ko','ja','en']
const API = 'https://api.tcgdex.net/v2/'
const cache = new Map()
const koreanSources = require('./korean-reference-sources.json').filter(source=>!source.metadataFallback)
const normalize = value=>String(value||'').normalize('NFKC').replace(/\s+/g,'').toLowerCase()
const isTcgSetQuery=q=>/^(?:(?:sv|sm|swsh|xy|base|dp|bw|s|m)\d+[a-z.\d]*|SVA[M-]?)$/i.test(q)
function koreanHint(setCode,number,name) {
    return koreanSources.some(row=>normalize(row.setCode)===normalize(setCode) &&
        Number(row.number)===Number(number) && normalize(row.name)===normalize(name))
}
function conflictingKorean(provider,language,id) {
    return provider==='tcgdex' && language==='ko' && /^SV5K-0?(90|91|92)$/i.test(id)
}
function fail(status, message) { return Object.assign(new Error(message), {status}) }

function parseKey(key) {
    if (key === 'tcgdex:en:exu-!' || key === 'tcgdex:en:exu-%3F')
        return {provider:'tcgdex',language:'en',externalId:key.slice('tcgdex:en:'.length)}
    const parts = typeof key === 'string' && /^(tcgdex|pokemon-korea):(en|ja|ko):([\p{L}\p{N}][\p{L}\p{N}_.-]{0,119})$/u.exec(key)
    if (!parts || (parts[1] === 'pokemon-korea' && (parts[2] !== 'ko' || !/^[A-Z]{1,5}\d{9,12}[a-zA-Z]?$/.test(parts[3]))))
        throw fail(400, '지원하지 않는 카드 식별자입니다.')
    if(conflictingKorean(parts[1],parts[2],parts[3]))throw fail(409,'한국 공식 인쇄 정보와 일치하지 않는 원본 카드입니다.')
    return {provider:parts[1],language:parts[2],externalId:parts[3]}
}

async function cached(key, signal, load, {refresh=false,withCacheInfo=false}={}) {
    checkAbort(signal)
    const entry = cache.get(key)
    if (!refresh && entry && entry.until > Date.now())
        return withCacheInfo ? {value:entry.value,cached:true,checkedAt:entry.checkedAt} : entry.value
    const value = await load()
    checkAbort(signal)
    const fetchedAt=Date.now(),checkedAt=new Date(fetchedAt).toISOString()
    if (cache.size >= 128) cache.delete(cache.keys().next().value)
    cache.set(key, {value,until:fetchedAt+45000,checkedAt})
    return withCacheInfo ? {value,cached:false,checkedAt} : value
}

function validateImageUrl(input, provider) {
    let url
    try { url = new URL(input) } catch { throw fail(502, '원본 이미지 주소가 올바르지 않습니다.') }
    if(provider==='pokemon-korea')url.pathname=url.pathname.replace(/%2b/gi,'+')
    const tcg = provider === 'tcgdex' && url.origin === 'https://assets.tcgdex.net' &&
        /^\/(en|ja|ko)\/[\w.%~-]+\/[\w.%~-]+\/[\w.%~-]+\/high\.webp$/.test(url.pathname) && !url.search
    const korean = provider === 'pokemon-korea' && url.origin === 'https://pokemoncard.co.kr' &&
        /^\/public-assets\/home\/data\/cards\.image_www\/data\/wmimages\/[\w./+-]+\.(png|jpg|jpeg|webp)$/i.test(url.pathname) &&
        (!url.search || /^\?w=\d{1,4}$/.test(url.search))
    const japanese = provider === 'pokemon-japan' && url.origin === 'https://www.pokemon-card.com' &&
        /^\/assets\/images\/card_images\/large\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.jpg$/.test(url.pathname) && !url.search && !/%/.test(input)
    const promo = provider === 'limitless-mep' && url.origin === 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com' &&
        /^\/tpci\/MEP\/MEP_\d{3}_R_EN_SM\.png$/.test(url.pathname) && !url.search
    if ((!tcg && !korean && !japanese && !promo) || url.username || url.password || url.hash || /%(?:2e|2f|5c|25)/i.test(url.pathname))
        throw fail(502, '허용되지 않은 원본 이미지 주소입니다.')
    return url.href
}

function present(provider, language, raw, imageProvider=provider) {
    if (!raw || typeof raw.id !== 'string' || typeof raw.name !== 'string' || !raw.name.trim() || raw.name.length > 200 ||
        !['string','number'].includes(typeof raw.localId) || String(raw.localId).length > 40) throw fail(502, '잘못된 원본 카드입니다.')
    const id = [provider,language,raw.id].join(':')
    try { parseKey(id) } catch { throw fail(502, '잘못된 원본 카드 식별자입니다.') }
    const sourceImageUrl = raw.image ? validateImageUrl(imageProvider === 'tcgdex' ? raw.image+'/high.webp' : raw.image, imageProvider) : null
    if (sourceImageUrl && imageProvider==='tcgdex' && !new URL(sourceImageUrl).pathname.startsWith('/'+language+'/'))
        throw fail(502,'원본 이미지의 언어가 카드와 일치하지 않습니다.')
    if (provider==='tcgdex' && raw.set?.id!=null && raw.id!==raw.set.id+'-'+String(raw.localId))
        throw fail(502,'원본 카드의 세트와 인쇄 번호가 식별자와 일치하지 않습니다.')
    const base = '/api/cards/catalog/remote/'+encodeURIComponent(id)
    const number = String(raw.localId)
    const setCode = String(raw.set?.id || raw.id.slice(0,raw.id.lastIndexOf('-'))).slice(0,80)
    const setName = String(raw.set?.name || setCode).slice(0,200)
    const setTotal = Number(raw.set?.cardCount?.official) || null
    const imageAvailable=sourceImageUrl || (language==='ko' && koreanHint(setCode,number,raw.name))
    return {id,name:raw.name,language,setCode,setName,number,setTotal,externalId:raw.id,sourceImageUrl,imageProvider,
        ...(provider==='pokemon-korea'&&raw.metadataFallback?{metadataFallback:true,verifiedImageSha256:raw.verifiedImageSha256,referenceVerifiedAt:raw.referenceVerifiedAt}:{}),
        ...(raw.discoveryOnly?{discoveryOnly:true}:{}),...(provider==='pokemon-korea'&&raw.printedDenominator!==undefined?{printedDenominator:raw.printedDenominator}:{}),source:imageProvider==='limitless-mep'?'https://limitlesstcg.com/cards/MEP/'+number:provider==='tcgdex'?'https://tcgdex.net':'https://pokemoncard.co.kr/cards',
        image:imageAvailable ? base+'/image' : null,edgeImage:imageAvailable ? base+'/edges' : null,
        prices:[],person:'Pokémon',clue:[setName,number,language].join(' · '),memo:''}
}

async function tcgJson(url, signal) {
    let bytes
    for(let attempt=0;attempt<2;attempt++){
        try{({bytes}=await fetchBounded(url,{maxBytes:512*1024,timeoutMs:6500,signal,contentType:/^application\/json\b/i}));break}
        catch(error){checkAbort(signal);if(attempt||error.status===429||error.upstreamStatus===404)throw error;await new Promise(resolve=>setTimeout(resolve,150))}
    }
    return JSON.parse(bytes.toString('utf8'))
}

async function physicalCard(raw,language,signal) {
    if(conflictingKorean('tcgdex',language,raw?.id))return false
    const localId=String(raw?.localId||'')
    const suffix='-'+localId
    const setId = raw?.set?.id || (localId && raw?.id?.endsWith(suffix) && raw.id.slice(0,-suffix.length))
    if(!setId)throw fail(502,'원본 세트를 확인할 수 없습니다.')
    const series = raw.set?.serie?.id || raw.set?.series?.id || raw.serie?.id
    if(series) return series.toLowerCase()!=='tcgp'
    if(raw.image) {
        const image = new URL(validateImageUrl(raw.image+'/high.webp','tcgdex'))
        return image.pathname.split('/')[2].toLowerCase()!=='tcgp'
    }
    // Per TCGdex, every Pocket set belongs to the tcgp series. Resolve the
    // actual locale's set, since card briefs need not include an image or series.
    if(!/^[\p{L}\p{N}][\p{L}\p{N}_.-]{0,119}$/u.test(setId))throw fail(502,'잘못된 원본 세트입니다.')
    const url=API+language+'/sets/'+encodeURIComponent(setId)
    return cached('physical:'+url,signal,async()=>{
        const result=await tcgJson(url,signal)
        const seriesId=result?.serie?.id || result?.series?.id
        if(result?.id!==setId || typeof seriesId!=='string' || !seriesId)
            throw fail(502,'원본 세트의 시리즈를 확인할 수 없습니다.')
        return seriesId.toLowerCase()!=='tcgp'
    })
}

async function getRemoteCard(key, {signal,refresh=false,withCacheInfo=false} = {}) {
    const {provider,language,externalId} = parseKey(key)
    const result = await cached('detail:'+key,signal,async () => {
        try {
            const raw = provider === 'tcgdex'
                ? await tcgJson(API+language+'/cards/'+encodeURIComponent(externalId),signal)
                : await require('./korean-live-provider').getKorean(externalId,{signal})
            if (raw?.id !== externalId) throw fail(502, '카드 식별자가 원본과 다릅니다.')
            if(provider==='tcgdex' && !(await physicalCard(raw,language,signal)))
                throw fail(404,'실물 카드 카탈로그에 없는 카드입니다.')
            let card = present(provider,language,raw)
            if(provider==='tcgdex' && language==='ko' && !raw.image && koreanHint(card.setCode,card.number,card.aliasName||card.name)) {
                const official=await require('./korean-live-provider').getKoreanMatch({setCode:card.setCode,number:card.number,name:card.name},{signal})
                if(!official?.image || normalize(official.set?.id)!==normalize(card.setCode) ||
                   normalize(official.name)!==normalize(card.name) || Number(official.localId)!==Number(card.number))
                    throw fail(502,'한국 공식 이미지와 카드 정보가 일치하지 않습니다.')
                card=present(provider,language,{...raw,image:official.image},'pokemon-korea')
            }
            if (provider==='tcgdex' && raw.pricing) {
                const quotes = require('./catalog-sync').priceRows(raw).slice(0,100)
                    .map(({date,...quote})=>({...quote,observedAt:date.toISOString()}))
                card.prices = require('./market-links').withPurchaseLinks(quotes,raw)
            }
            return card
        } catch (error) {
            checkAbort(signal)
            const promo=provider==='tcgdex'&&language==='en'&&(error.upstreamStatus===404||error.status===404)&&/^mep-(\d{3})$/.exec(externalId)
            if(promo){
                const row=await require('./english-promos').readPromo(promo[1],signal)
                if(row)return present(provider,language,row,'limitless-mep')
            }
            throw error.status ? error : fail(502,'원본 카드 조회에 실패했습니다.')
        }
    },{refresh,withCacheInfo})
    const {sanitizeCardmarketCard}=require('./cardmarket-price-holds')
    return withCacheInfo?{...result,value:sanitizeCardmarketCard(key,result.value)}:sanitizeCardmarketCard(key,result)
}

async function tcgPage(language,q,count,signal,page=1,number='') {
    const url = new URL(API+language+'/cards')
    const params = url.searchParams
    params.set('pagination:page',page)
    params.set('pagination:itemsPerPage',count)
    const queryNumber = /^\d+(?:\/\d+)?$/.test(q)
    if (number || queryNumber) {
        const digits = String(Number(number || q.split('/')[0]))
        const forms = [...new Set([digits,digits.padStart(2,'0'),digits.padStart(3,'0')])]
        params.set('localId','eq:'+forms.join('|'))
    }

    if (isTcgSetQuery(q)) params.set('set.id','eq:'+q)
    else if (q && !queryNumber) params.set('name','like:'+q)
    return cached(url.href,signal,async () => {
        const result = await tcgJson(url,signal)
        if (!Array.isArray(result) || result.length > count) throw fail(502,'잘못된 카드 목록입니다.')
        const cards=[]
        for(const row of result) {
            if(await physicalCard(row,language,signal))cards.push(present('tcgdex',language,row))
        }
        return {cards,more:result.length===count}
    })
}

async function searchPage({q='',number='',language='all',limit=24,offset=0,signal,requestSignal,setPage=false}={}) {
    if (typeof q !== 'string' || q.length>100 || (number!=='' && !/^\d{1,3}$/.test(number)) || !['all',...LANGUAGES].includes(language) ||
        !Number.isSafeInteger(limit) || limit<1 || limit>100 || !Number.isSafeInteger(offset) || offset<0 || offset>10000)
        throw fail(400,'검색 조건이 올바르지 않습니다.')
    checkAbort(signal)
    q=q.trim()
    if(!q)return {cards:[],partial:false,errors:[],limit,offset,hasMore:false,nextOffset:null}
    const languages = language === 'all' ? LANGUAGES : [language]
    const korean=require('./korean-live-provider'),koreanQuery=korean.parseKoreanQuery(q,number)
    const officialOnly=['set','number'].includes(koreanQuery.kind)
    const sources = languages.filter(lang=>lang!=='ko'||!officialOnly).map(lang=>({language:lang,source:'tcgdex'}))
    if(languages.includes('ko')&&(koreanQuery.kind!=='name'||number||/[가-힣]/.test(q)))sources.unshift({language:'ko',source:'pokemon-korea'})
    // Interleave source results in a stable order. Page across all
    // streams with a single global offset, even when their lengths differ.
    const needed = offset+limit+1,discoveryFailures=[]
    let pendingDiscovery
    const results = await Promise.allSettled(sources.map(async ({language:lang,source})=>{
        if (source==='pokemon-korea') {
            const rows = await require('./korean-live-provider').searchKorean({q,number,limit:needed,offset:0,signal,deferDetails:true})
            if(rows.pending)pendingDiscovery=rows
            if(rows.discoveryError||rows.some(row=>row.discoveryError))discoveryFailures.push({language:lang,source})
            return rows.map(row=>row.name?present(source,lang,row):{
                id:[source,lang,row.id].join(':'),language:lang,setCode:row.set.id,number:row.localId,
                officialImage:validateImageUrl(row.image,source),officialQuery:row.query,aliasName:koreanSources.find(s=>s.id===row.id)?.name
            })
        }
        const size = Math.min(100,needed)
        const rows = []
        for(let page=1;rows.length<needed;page++) {
            const batch=await tcgPage(lang,q,size,signal,page,number)
            rows.push(...batch.cards)
            if(!batch.more)break
        }
        return rows
    }))
    checkAbort(signal)
    const errors = sources.filter((_,i)=>results[i].status==='rejected').concat(discoveryFailures)
    if(pendingDiscovery)return {cards:[],pending:true,scanned:pendingDiscovery.scanned,partial:errors.length>0,errors,limit,offset,hasMore:true,nextOffset:offset}
    if(results.every(result=>result.status==='rejected')) throw fail(502,'외부 카드 검색에 실패했습니다.')
    const streams = results.filter(entry=>entry.status==='fulfilled').map(entry=>entry.value)
    const streamsCards=streams.flat(),aliases=new Map()
    const printNumber=value=>/^\d+$/.test(String(value))?String(Number(value)):normalize(value)
    const printKey=card=>[normalize(card.setCode),printNumber(card.number),normalize(card.aliasName||card.name)].join(':')
    const variant=card=>card.id.startsWith('pokemon-korea:')&&!/_\d+\.(?:png|jpe?g|webp)$/i.test(new URL(card.officialImage||card.sourceImageUrl).pathname)
    async function resolveOfficial(card){
        const detail=card.resolvedDetail||await getRemoteCard(card.id,{signal})
        if(!korean.sameOfficialImage(detail.sourceImageUrl,card.officialImage)||
           !(card.officialQuery?korean.matchesKoreanQuery(detail,card.officialQuery):normalize(detail.name).includes(normalize(q))&&printNumber(detail.number)===printNumber(card.number)))
            throw fail(502,'한국 공식 검색 결과와 상세 카드가 일치하지 않습니다.')
        return detail
    }
    function officialError(){if(!errors.some(s=>s.source==='pokemon-korea'))errors.push({language:'ko',source:'pokemon-korea'})}
    for(const official of streamsCards.filter(card=>card.officialImage&&!variant(card))){
        const peer=streamsCards.find(card=>card.id.startsWith('tcgdex:ko:')&&normalize(card.setCode)===normalize(official.setCode)&&Number(card.number)===Number(official.number))
        if(!peer)continue
        try{
            const detail=await resolveOfficial(official)
            if(normalize(detail.name)===normalize(peer.name)&&printNumber(detail.number)===printNumber(peer.number)){
                official.aliasName=detail.name;official.resolvedDetail=detail;aliases.set(printKey(peer),official)
            }
        }catch(error){checkAbort(requestSignal);officialError()}
    }
    const rows=[],seen=new Set()
    for(let i=0;rows.length<needed && streams.some(stream=>stream.length>i);i++){
        for(const stream of streams){
            const card=stream[i]
            if(!card)continue
            const identity=card.language==='ko'&&!variant(card)&&(koreanHint(card.setCode,card.number,card.aliasName||card.name)||aliases.has(printKey(card)))
                ?[card.language,normalize(card.setCode),printNumber(card.number),normalize(card.aliasName||card.name)].join(':'):card.id
            if(!seen.has(identity)){seen.add(identity);rows.push(identity!==card.id&&aliases.get(printKey(card))||card)}
        }
    }
    const start = offset
    const selected = rows.slice(start,start+limit),cards=new Array(selected.length)
    let next=0
    async function hydrate(){
        while(next<selected.length){
            const index=next++,card=selected[index]
            if(!card.officialImage){cards[index]=card;continue}
            try{cards[index]=await resolveOfficial(card)}
            catch(error){checkAbort(signal);officialError()}
        }
    }
    await Promise.allSettled([hydrate(),hydrate()])
    checkAbort(signal)
    const visible=cards.filter(Boolean)
    if(selected.length&&!visible.length)throw fail(502,'한국 공식 검색 카드 상세를 확인하지 못했습니다.')
    const hasMore = rows.length>start+limit
    return {cards:visible,partial:errors.length>0,errors,limit,offset,hasMore,nextOffset:hasMore?offset+selected.length:null,
        ...(setPage?{total:!hasMore&&!errors.length?rows.length:null,prefixIds:rows.slice(0,start).map(card=>card.id)}:{})}
}

async function searchCards(options={}) {
    const deadline = AbortSignal.timeout(15000)
    const signal = options.signal ? AbortSignal.any([options.signal,deadline]) : deadline
    try { return await searchPage({...options,signal,requestSignal:options.signal}) }
    catch (error) {
        if(deadline.aborted && !options.signal?.aborted) throw fail(504,'외부 카드 검색 시간이 초과되었습니다.')
        throw error
    }
}

async function getSetCards({language,setCode,limit=24,offset=0,signal:requestSignal}={}) {
    if(!LANGUAGES.includes(language)||typeof setCode!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/.test(setCode)||
       !Number.isSafeInteger(limit)||limit<1||limit>100||!Number.isSafeInteger(offset)||offset<0||offset>10000)
        throw fail(400,'세트와 언어를 확인해주세요.')
    const deadline=AbortSignal.timeout(15000),signal=requestSignal?AbortSignal.any([requestSignal,deadline]):deadline
    checkAbort(signal)
    try {
        if(language==='ko') {
            const query=require('./korean-live-provider').parseKoreanQuery(setCode)
            if(query.kind!=='set'||query.number!==undefined)throw fail(400,'한국어 세트 코드를 입력해주세요.')
            const page=await searchCards({q:setCode,language,limit,offset,signal,setPage:true})
            if(page.cards.some(card=>normalize(card.setCode)!==normalize(setCode)))throw fail(502,'다른 세트가 검색됐습니다.')
            const total=page.total??null
            return {...page,total,set:{id:setCode,name:page.cards[0]?.setName||setCode,language}}
        }
        const data=await cached('set-list:'+language+':'+setCode,signal,async()=>{
            let raw
            try { raw=await tcgJson(API+language+'/sets/'+encodeURIComponent(setCode),signal) }
            catch(error) {
                checkAbort(signal)
                if(error.message==='fetch failed'||['SyntaxError','AbortError','TimeoutError'].includes(error.name)||
                   error.upstreamStatus>=500||[408,429].includes(error.upstreamStatus))error.setUpstreamUnavailable=true
                throw error
            }
            if(raw?.id!==setCode||typeof raw.name!=='string'||!raw.name.trim()||raw.name.length>200||
               !Array.isArray(raw.cards)||raw.cards.length>2000||typeof raw.serie?.id!=='string'||!raw.serie.id)
                throw fail(502,'원본 세트 목록을 확인하지 못했습니다.')
            if(raw.serie.id.toLowerCase()==='tcgp')throw fail(404,'실물 카드 세트가 아닙니다.')
            const seen=new Set(),cards=raw.cards.map(row=>{
                if(!row||row.id!==setCode+'-'+String(row.localId)||!String(row.localId||'').trim()||seen.has(row.id))
                    throw fail(502,'원본 세트의 카드 식별자가 일치하지 않습니다.')
                seen.add(row.id)
                return present('tcgdex',language,{...row,set:{id:setCode,name:raw.name,cardCount:raw.cardCount}})
            })
            const complete=Number.isSafeInteger(raw.cardCount?.total)&&raw.cardCount.total===cards.length
            return {cards,name:raw.name,complete}
        })
        checkAbort(signal)
        const cards=data.cards.slice(offset,offset+limit),hasMore=offset+limit<data.cards.length
        return {cards,total:data.complete?data.cards.length:null,prefixIds:data.cards.slice(0,offset).map(card=>card.id),partial:!data.complete,
            errors:data.complete?[]:[{language,source:'tcgdex',reason:'incomplete-set'}],limit,offset,hasMore,
            nextOffset:hasMore?offset+cards.length:null,set:{id:setCode,name:data.name,language}}
    } catch(error) {
        checkAbort(requestSignal)
        if(deadline.aborted)throw fail(504,'세트 목록 조회 시간이 초과되었습니다.')
        if(error.setUpstreamUnavailable)return {cards:[],total:null,prefixIds:[],pending:true,partial:true,
            errors:[{language,source:'tcgdex',reason:'upstream-unavailable'}],limit,offset,hasMore:true,nextOffset:offset,
            set:{id:setCode,name:setCode,language}}
        throw error.status?error:fail(502,'원본 세트 조회에 실패했습니다.')
    }
}

module.exports = {searchCards,getRemoteCard,getSetCards,parseKey,present,validateImageUrl,isTcgSetQuery}
