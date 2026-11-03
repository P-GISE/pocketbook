const {fetchBounded}=require('./upstream')
const {checkAbort}=require('./request-abort')
const sources=require('./korean-reference-sources.json')
const normalize=s=>String(s||'').normalize('NFKC').replace(/\s/g,'').toLowerCase()
const cache=new Map()
const fail=message=>Object.assign(Error(message),{status:502})
function text(value){return value.replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").trim()}
async function getKorean(externalId,{signal}={}){
    const known=sources.find(s=>s.id===externalId)
    if(!known)throw Object.assign(Error('지원 범위 밖의 한국 공식 카드입니다.'),{status:404})
    checkAbort(signal)
    const saved=cache.get(externalId)
    if(saved&&saved.until>Date.now())return saved.card
    const {bytes}=await fetchBounded('https://pokemoncard.co.kr/cards/detail/'+externalId,{signal,timeoutMs:8000,maxBytes:768*1024,contentType:/^text\/html\b/i})
    const html=bytes.toString('utf8'),name=/<span class="card-hp title">([\s\S]*?)<\/span>/.exec(html),number=/class="p_num">\s*(\d+)\s*\/\s*(\d+)/.exec(html)
    const image=/<img[^>]+src="([^"]+)"[^>]+class="feature_image"/.exec(html)
    if(!name||!number||!image||Number(number[1])!==Number(known.number)||normalize(text(name[1]))!==normalize(known.name))throw fail('한국 공식 상세의 카드 식별 정보가 달라졌습니다.')
    const url=new URL(image[1].replace(/&amp;/g,'&'),'https://pokemoncard.co.kr')
    if(url.origin!=='https://pokemoncard.co.kr'||!url.pathname.endsWith('/'+known.setCode+'_'+known.number+'.png'))throw fail('한국 공식 이미지가 카드와 일치하지 않습니다.')
    const card={id:externalId,name:text(name[1]),localId:number[1],set:{id:known.setCode,name:known.setCode==='SVAM'?'나오하&루카리오 ex 스타터 세트':'와일드포스',cardCount:{official:Number(number[2])}},image:url.href}
    checkAbort(signal);cache.set(externalId,{card,until:Date.now()+45000});return card
}
async function searchKorean({q='',number='',limit=24,offset=0,signal}={}){
    const term=normalize(q),fraction=/^\d+(?:\/\d+)?$/.test(term)?Number(term.split('/')[0]):null
    const denominator=term.includes('/')?Number(term.split('/')[1]):null
    const chosen=sources.filter(s=>(!denominator||s.total===denominator)&&(!number||Number(s.number)===Number(number))&&(!term||normalize(s.name).includes(term)||normalize(s.setCode)===term||s.id===q||(fraction!==null&&Number(s.number)===fraction))).slice(offset,offset+limit)
    if(chosen.length>3)return chosen.map(s=>({id:s.id,name:s.name,localId:s.number,set:{id:s.setCode,name:s.setCode,cardCount:{official:s.total}},image:s.image,discoveryOnly:true}))
    const result=[]
    // The official site has no verified public search API: resolve only these
    // curated detail URLs, with one request at a time alongside TCGdex searches.
    for(const source of chosen){checkAbort(signal);result.push(await getKorean(source.id,{signal}))}
    return result
}
function hasKoreanMatch({setCode,number,name}){return sources.some(s=>s.setCode===setCode&&Number(s.number)===Number(number)&&normalize(s.name)===normalize(name))}
async function getKoreanMatch(fields,options={}){const found=sources.find(s=>s.setCode===fields.setCode&&Number(s.number)===Number(fields.number)&&normalize(s.name)===normalize(fields.name));return found?getKorean(found.id,options):null}
module.exports={getKorean,searchKorean,hasKoreanMatch,getKoreanMatch}
