const references=require('./shiny-market.json')
const products=new Map(references.map(r=>[r.catalog_key,r]))
const cache=new Map()
const origin='https://shinycardboard4u.com'
function plain(value){
    return String(value||'').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').replace(/\s*:\s*/g,': ').trim()
}
function parseOffer(product,html,reference,now=Date.now()){
    if(product?.id!==reference.product_id||product.handle!==reference.handle||product.title!==reference.title||
        !/"priceCurrency"\s*:\s*"GBP"/.test(html)||!Array.isArray(product.variants))return null
    const body=plain(product.body_html)
    const details=new Set([...product.body_html.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map(m=>plain(m[1])))
    for(const [label,value] of Object.entries({'Language':'Korean','Condition':'Near Mint','Reverse Holo':'No',
        'Finish':reference.expected_seller_finish,'Card Number':reference.expected_card_number}))
        if(!value||!details.has(label+': '+value))return null
    if(!['Pokemon','Pokémon/Trainer'].some(label=>details.has(label+': '+reference.expected_seller_name)))return null
    if(!reference.expected_body_tokens.every(token=>body.includes(plain(token))))return null
    const v=product.variants.find(v=>v.id===reference.variant_id&&v.available===true&&v.requires_shipping===true)
    if(!v||!/^\d+\.\d{2}$/.test(String(v.price)))return null
    const priceMinor=Math.round(Number(v.price)*100)
    if(!Number.isSafeInteger(priceMinor)||priceMinor<=0)return null
    let linked=false
    for(const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
        let json
        try{json=JSON.parse(match[1])}catch{continue}
        const nodes=Array.isArray(json)?json:json['@graph']||[json]
        for(const node of nodes){
            if(node['@type']!=='Product'||node.name!==reference.title||node.url!==origin+'/products/'+reference.handle)continue
            const offers=Array.isArray(node.offers)?node.offers:[node.offers]
            if(offers.some(o=>o?.priceCurrency==='GBP'&&Number(o.price)===Number(v.price)&&
                /^https?:\/\/schema.org\/InStock$/.test(o.availability)&&
                o.url===origin+'/products/'+reference.handle+'?variant='+reference.variant_id))linked=true
        }
    }
    if(!linked)return null
    return {key:reference.catalog_key,country:'GB',grade:'raw',seller:'ShinyCardboard4U · NM',
        url:origin+'/products/'+reference.handle+'?variant='+reference.variant_id,currency:'GBP',
        priceMinor,shippingMinor:null,available:true,expiresAt:now+300000}
}
async function offers(params){
    if(params.country!=='GB'||params.grade!=='raw'||!products.has(params.key))return []
    const now=Date.now(),cached=cache.get(params.key)
    if(cached?.until>now)return cached.result
    const r=products.get(params.key)
    const {fetchBounded}=require('./upstream')
    const url=origin+'/products/'+r.handle
    const result=Promise.all([
        fetchBounded(url+'.js',{headers:{"User-Agent":"Pocketbook/1.0 (+https://pocketbook.pigs0516.com)","Accept-Language":""},timeoutMs:4500,maxBytes:1048576,contentType:/^(application\/json|text\/javascript)\b/i}),
        fetchBounded(url,{headers:{"User-Agent":"Pocketbook/1.0 (+https://pocketbook.pigs0516.com)","Accept-Language":"","Accept":"text/html"},timeoutMs:4500,maxBytes:2097152,contentType:/^text\/html\b/i})
    ]).then(([json,html])=>{
        const raw=JSON.parse(json.bytes.toString('utf8'))
        if(!Array.isArray(raw.variants))return []
        const product={...raw,body_html:raw.description,variants:raw.variants.map(v=>({...v,
            price:Number.isSafeInteger(v.price)?(v.price/100).toFixed(2):null}))}
        const row=parseOffer(product,html.bytes.toString('utf8'),r)
        return row?[row]:[]
    }).catch(()=>[])
    cache.set(params.key,{until:now+300000,result})
    return result
}
module.exports={offers,parseOffer,keys:()=>products.keys(),has:key=>products.has(key)}