const {fetchBounded}=require('./upstream')

const site='https://limitlesstcg.com'
const cdn='https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com'
const promoImage=number=>cdn+'/tpci/MEP/MEP_'+number+'_R_EN_SM.png'
const normalize=text=>text.toLowerCase().replace(/[^a-z0-9]/g,'')
const promo=(number,name)=>({id:'mep-'+number,name,localId:number,set:{id:'mep',name:'Mega Promos (MEP)'},image:promoImage(number)})
const previews=new Map()
let promoList,promoListRefresh
function rememberPreview(key,image){
    if(image.bytes.length>512*1024)return
    previews.delete(key)
    if(previews.size>=8)previews.delete(previews.keys().next().value)
    previews.set(key,{image,expires:Date.now()+45000})
}
function getPreview(key){
    const entry=previews.get(key)
    if(!entry)return null
    if(Date.now()<entry.expires)return entry.image
    previews.delete(key)
    return null
}
async function page(path,signal){
    return (await fetchBounded(site+path,{signal,timeoutMs:4500,maxBytes:768*1024,contentType:/^text\/html(?:;|$)/i})).bytes.toString('utf8')
}
async function readPromo(number,signal){
    if(!/^\d{3}$/.test(number))return null
    const html=await page('/cards/MEP/'+number,signal)
    const title=/<title>([^<>]{1,100}) - Mega Promos \(MEP\) #(\d{3}) [–-] Limitless<\/title>/i.exec(html)
    if(!title||title[2]!==number||!html.includes('content="'+promoImage(number)+'"'))return null
    return promo(number,title[1])
}
function getFreshCachedPromos(name){
    if(typeof name!=='string'||!/^[A-Za-z][A-Za-z .'-]{3,39}$/.test(name))return []
    const rows=promoList?.expires>Date.now()?promoList.rows.filter(row=>normalize(row.name)===normalize(name)):[]
    return rows.length<=4?rows:[]
}
async function searchPromos(name,number,signal){
    if(!/^[A-Za-z][A-Za-z .'-]{3,39}$/.test(name))return []
    if(number){
        const row=await readPromo(number,signal)
        return row&&normalize(row.name)===normalize(name)?[row]:[]
    }
    const cached=promoList?.expires>Date.now()?promoList.rows.filter(row=>normalize(row.name)===normalize(name)):[]
    if(cached.length)return cached.length<=4?cached:[]
    const rows=parseList(await page('/cards?q='+encodeURIComponent(name)+'&display=list',signal))
        .filter(row=>normalize(row.name)===normalize(name))
    return rows.length<=4?rows:[]
}
function parseList(html){
    const rows=new Map()
    for(const hit of html.matchAll(/<td><a href="\/cards\/MEP\/(\d{3})">\1<\/a><\/td>\s*<td><a href="\/cards\/MEP\/\1">([^<>]{1,100})<\/a><\/td>/g)){
        rows.set(hit[1],promo(hit[1],hit[2]))
    }
    return [...rows.values()]
}
async function preloadPromos(){
    if(promoList?.expires>Date.now())return
    if(!promoListRefresh)promoListRefresh=(async()=>{
        const rows=parseList(await page('/cards/MEP?display=list'))
        if(rows.length)promoList={rows,expires:Date.now()+600000}
    })().finally(()=>{promoListRefresh=undefined})
    return promoListRefresh
}
module.exports={readPromo,searchPromos,getFreshCachedPromos,preloadPromos,rememberPreview,getPreview}
