const {readFile,stat}=require('node:fs/promises')
const {fetchBounded}=require('./upstream')
const shiny=require('./shiny-offers')
const mir=require('./mir-purchase-offers')
const fullcompExpanded=require('./fullcomp-expanded-offers')
const totalcardsExpanded=require('./totalcards-expanded-offers')
const foilcityExpanded=require('./foilcity-expanded-offers')
const kreamProducts=new Map([
    ['pokemon-korea:ko:BS2023001092','805318'],
    ['pokemon-korea:ko:BS2023001092m','805317'],
    ['pokemon-korea:ko:BS2024019152','803129']
])
const fullcompProducts=new Map([
    ['tcgdex:ja:M6a-160',{handle:'pdwdfh2dwb80',name:'[M6a]ピカチュウ&ゼクロムGX【No Mark】160/103'}],
    ['tcgdex:ja:M6a-158',{handle:'pdtd5o1rpyxc',name:'[M6a]ソルガレオGX【No Mark】158/103'}]
])
const fullcompCache=new Map()
const fullcompCollections=new Map(Object.entries({
    p_m6a:require('./fullcomp-m6a-market.json'),
    ...require('./fullcomp-more-markets.json')
}))
const fullcompCollectionsByKey=new Map()
for(const [collection,printings] of fullcompCollections)
    for(const key of Object.keys(printings))fullcompCollectionsByKey.set(key,collection)
const fullcompCollectionCache=new Map()

function fullcompCollectionOffers(products,now,collection='p_m6a'){
    if(!Array.isArray(products))throw Error('Invalid Fullcomp collection')
    const byHandle=new Map(products.map(product=>[product.handle,product]))
    const offers=new Map()
    for(const [key,references] of Object.entries(fullcompCollections.get(collection)||{})){
        const rows=[]
        for(const {handle,name} of references){
            const product=byHandle.get(handle)
            if(product?.title!==name||!Array.isArray(product.variants))continue
            for(const variant of product.variants){
                if(variant.available!==true||!['中古A','中古B'].includes(variant.title)||
                    !/^\d{1,8}$/.test(variant.price)||!Number.isSafeInteger(variant.id)||variant.id<=0)continue
                const priceMinor=Number(variant.price)
                if(priceMinor<=0)continue
                rows.push({key,country:'JP',grade:'raw',seller:'Fullcomp · '+variant.title,
                    url:'https://shopping.fullcomp.jp/products/'+handle+'?variant='+variant.id,
                    currency:'JPY',priceMinor,shippingMinor:priceMinor>=5000?0:250,
                    available:true,expiresAt:now+300000})
            }
        }
        offers.set(key,rows)
    }
    return offers
}

async function readFullcompMarket(key){
    const collection=fullcompCollectionsByKey.get(key)
    if(!collection)return readFullcomp(key)
    const now=Date.now()
    let cached=fullcompCollectionCache.get(collection)
    if(!(cached?.until>now)){
        const result=fetchBounded('https://shopping.fullcomp.jp/collections/'+collection+'/products.json?limit=250',
            {timeoutMs:7000,maxBytes:4194304,contentType:/^application\/json\b/i})
            .then(({bytes})=>fullcompCollectionOffers(JSON.parse(bytes.toString('utf8')).products,Date.now(),collection))
            .catch(()=>null)
        cached={until:now+300000,result}
        fullcompCollectionCache.set(collection,cached)
    }
    const offers=await cached.result
    if(offers)return offers.get(key)
    return fullcompProducts.has(key)?readFullcomp(key):null
}
let verifiedOffersCache

async function verifiedOfferIndex(path){
    const info=await stat(path,{bigint:true})
    const version=`${info.dev}:${info.ino}:${info.size}:${info.mtimeNs}:${info.ctimeNs}`
    if(verifiedOffersCache?.path!==path||verifiedOffersCache.version!==version){
        const index=readFile(path,'utf8').then(raw=>{
            const rows=JSON.parse(raw)
            if(!Array.isArray(rows))throw Error('Invalid offer feed')
            const byKey=new Map()
            for(const row of rows){
                if(typeof row?.key!=='string')continue
                const group=byKey.get(row.key)
                if(group)group.push(row)
                else byKey.set(row.key,[row])
            }
            return byKey
        })
        const entry={path,version,index}
        verifiedOffersCache=entry
        index.catch(()=>{if(verifiedOffersCache===entry)verifiedOffersCache=undefined})
    }
    return verifiedOffersCache.index
}
const sweetsProduct='https://www.sweetsandgeeks.com/products/charizard-vstar-secrethp-swsh09-brilliant-stars-174-172'
let sweetsCache
const clutchProducts=new Map([["tcgdex:en:sv08.5-162",["roaring-moon-ex-162-131-holofoil-sv-prismatic-evolutions-special-illustration-rare","Roaring Moon EX - 162/131 - Special Illustration Rare","PKM-119-PRE-162-1",47188097073396]],["tcgdex:en:me01-177",["mega-venusaur-ex-177-132-holofoil-me01-mega-evolution-special-illustration-rare","Mega Venusaur EX - 177/132 - Special Illustration Rare","PKM-123-MEG-177-1",47332192944372]],["tcgdex:en:sv04-199",["groudon-199-182-holofoil-sv04-paradox-rift-illustration-rare","Groudon - 199/182 - Illustration Rare","PKM-112-PAR-199-1",46875597144308]],["tcgdex:en:sv03-223",["charizard-ex-223-197-holofoil-sv03-obsidian-flames-special-illustration-rare","Charizard EX - 223/197 - Special Illustration Rare","PKM-110-OBF-223-1",46651519664372]],["tcgdex:en:sv07-169",["dachsbun-ex-169-142-holofoil-sv07-stellar-crown-special-illustration-rare","Dachsbun EX - 169/142 - Special Illustration Rare","PKM-117-SCR-169-1",47647386140916]],["tcgdex:en:sv06-188",["eevee-188-167-holofoil-sv06-twilight-masquerade-illustration-rare","Eevee - 188/167 - Illustration Rare","PKM-115-TWM-188-1",47441416454388]],["tcgdex:en:sv08.5-165",["dragapult-ex-165-131-holofoil-sv-prismatic-evolutions-special-illustration-rare","Dragapult EX - 165/131 - Special Illustration Rare","PKM-119-PRE-165-1",46613854552308]],["tcgdex:en:sv08.5-166",["raging-bolt-ex-166-131-holofoil-sv-prismatic-evolutions-special-illustration-rare","Raging Bolt EX - 166/131 - Special Illustration Rare","PKM-119-PRE-166-1",47555490611444]],["tcgdex:en:me02.5-274",["mega-feraligatr-ex-274-217-holofoil-me-ascended-heroes-special-illustration-rare","Mega Feraligatr EX - 274/217 - Special Illustration Rare","PKM-125-ASC-274-1",47557345935604]],["tcgdex:en:sv10.5w-143",["zoroark-143-086-holofoil-sv-white-flare-illustration-rare","Zoroark - 143/086 - Illustration Rare","PKM-122.5-WHT-143-1",47888575693044]],["tcgdex:en:me01-182",["mega-kangaskhan-ex-182-132-holofoil-me01-mega-evolution-special-illustration-rare","Mega Kangaskhan EX - 182/132 - Special Illustration Rare","PKM-123-MEG-182-1",47214770454772]],["tcgdex:en:sv03.5-173",["pikachu-173-165-holofoil-sv-scarlet-violet-151-illustration-rare","Pikachu - 173/165 - Illustration Rare","PKM-111-MEW-173-1",46819836657908]]])
for(const [key,product] of Object.entries(require('./clutch-verified-products.json')))clutchProducts.set(key,product)
const isClutchMarket=({key,country,grade})=>country==='CA'&&grade==='raw'&&clutchProducts.has(key)
const clutchCache=new Map()
let clutchPolicy
function readClutchBuyOffer(key){
    const now=Date.now()
    if(clutchCache.get(key)?.until>now)return clutchCache.get(key).result
    if(!(clutchPolicy?.until>now)){
        const result=fetchBounded('https://clutchgames.ca/policies/shipping-policy',{timeoutMs:4500,maxBytes:1048576,contentType:/^text\/html\b/i})
            .then(({bytes})=>bytes.toString('utf8').includes('Free shipping over $500 - For Canadian &amp; US residents only')&&bytes.toString('utf8').includes('flat rate of $10.95 anywhere in Canada and are eligible for free shipping if the value of the order meets or exceeds $200.00 before taxes'))
            .catch(()=>false)
        clutchPolicy={until:now+300000,result}
    }
    const [slug,title,sku,id]=clutchProducts.get(key)
    const url='https://clutchgames.ca/products/'+slug
    const result=Promise.all([clutchPolicy.result,fetchBounded(url+'.js',{timeoutMs:4500,maxBytes:1048576,contentType:/^(application\/json|text\/javascript)\b/i})])
        .then(([shipping,{bytes}])=>{
            const p=JSON.parse(bytes.toString('utf8'))
            if(!shipping||p.handle!==slug||p.title!==title||!Array.isArray(p.variants))return null
            const v=p.variants.find(v=>v.id===id&&v.sku===sku&&v.title==='Near Mint'&&v.available===true&&v.requires_shipping===true)
            if(!Number.isSafeInteger(v?.price)||v.price<=0||(v.price>=20000&&v.price<=50000))return null
            return [{key,country:'CA',grade:'raw',seller:'Clutch Games · NM · Tracked',url:url+'?variant='+id,
                currency:'CAD',priceMinor:v.price,shippingMinor:v.price>50000?0:1095,available:true,expiresAt:Date.now()+300000}]
        }).catch(()=>null)
    clutchCache.set(key,{until:now+300000,result})
    return result
}

const pokemonCanadaProducts=new Map([["tcgdex:en:me05-114",["mega-zeraora-ex-114-084-pitch-black-holo-english","Mega Zeraora ex 114/084 - Pitch Black - Holo",43419781824573]],["tcgdex:en:me03-121",["meowth-ex-121-088-perfect-order-holo-english","Meowth ex 121/088 - Perfect Order - Holo",43440451059773]]])
const pokemonCanadaCache=new Map()
let pokemonCanadaPolicy
function readPokemonCanadaOffer(key){
    const now=Date.now()
    if(pokemonCanadaCache.get(key)?.until>now)return pokemonCanadaCache.get(key).result
    if(!(pokemonCanadaPolicy?.until>now)){
        const result=fetchBounded('https://shop.pokemontcgcanada.ca/policies/shipping-policy',{timeoutMs:4500,maxBytes:1048576,contentType:/^text\/html\b/i})
            .then(({bytes})=>bytes.toString('utf8').includes('Eligible Canadian orders with a merchandise subtotal of $99 CAD or more after discounts and before taxes qualify for free tracked shipping.'))
            .catch(()=>false)
        pokemonCanadaPolicy={until:now+300000,result}
    }
    const [slug,title,id]=pokemonCanadaProducts.get(key)
    const url='https://shop.pokemontcgcanada.ca/products/'+slug
    const result=Promise.all([pokemonCanadaPolicy.result,fetchBounded(url+'.js',{timeoutMs:4500,maxBytes:1048576,contentType:/^(application\/json|text\/javascript)\b/i})]).then(([policy,{bytes}])=>{
        const p=JSON.parse(bytes.toString('utf8'))
        if(!policy||p.handle!==slug||p.title!==title||!Array.isArray(p.variants))return null
        const v=p.variants.find(v=>v?.id===id&&v.title==='Near Mint'&&v.available===true&&v.requires_shipping===true)
        if(!Number.isSafeInteger(v?.price)||v.price<9900)return null
        return [{key,country:'CA',grade:'raw',seller:'Pokémon TCG Canada · NM · Tracked',url:url+'?variant='+id,
            currency:'CAD',priceMinor:v.price,shippingMinor:0,available:true,expiresAt:Date.now()+300000}]
    }).catch(()=>null)
    pokemonCanadaCache.set(key,{until:now+300000,result})
    return result
}


const japan2ukOrigin='https://www.japan2uk.com'
const japan2ukProducts=new Map([
    ['pokemon-korea:ko:BS2025006124',['pokemon-moltres-ex-sar-glory-of-team-rocket-sv10-124-098-korean-single-card','Pokemon Moltres ex SAR Glory of Team Rocket sv10 124/098 Korean Single Card',63875543302521]],
    ['pokemon-korea:ko:BS2025008174',['pokemon-reshiram-ex-bwr-white-flare-sv11w-174-086-korean-single-card','Pokemon Reshiram ex BWR White Flare sv11W 174/086 Korean Single Card',63875541860729]]
])
const japan2ukCache=new Map()
let japan2ukPolicy
function readJapan2ukOffer(key){
    const now=Date.now()
    const cached=japan2ukCache.get(key)
    if(cached?.until>now)return cached.result
    if(!(japan2ukPolicy?.until>now)){
        const result=fetchBounded(japan2ukOrigin+'/policies/shipping-policy',{timeoutMs:4500,maxBytes:2097152,contentType:/^text\/html\b/i})
            .then(({bytes})=>bytes.toString('utf8').includes('Spend £200+ on a single order — postage cost: free'))
            .catch(()=>false)
        japan2ukPolicy={until:now+300000,result}
    }
    const [slug,title,id]=japan2ukProducts.get(key)
    const url=japan2ukOrigin+'/products/'+slug
    const result=Promise.all([japan2ukPolicy.result,fetchBounded(url+'.js?country=GB',{timeoutMs:4500,maxBytes:1048576,contentType:/^(application\/json|text\/javascript)\b/i})])
        .then(([policy,{bytes}])=>{
            const body=JSON.parse(bytes.toString('utf8'))
            if(body.handle!==slug||body.title!==title||!Array.isArray(body.variants))return null
            const v=body.variants.find(row=>row.id===id&&row.title==='Mint'&&row.available===true&&row.requires_shipping===true)
            if(!Number.isSafeInteger(v?.price)||v.price<=0)return null
            return [{key,country:'GB',grade:'raw',seller:'Japan2UK · Mint · 영국 본토',url:url+'?variant='+id,
                currency:'GBP',priceMinor:v.price,shippingMinor:policy&&v.price>=20000?0:null,available:true,expiresAt:Date.now()+300000}]
        }).catch(()=>null)
    japan2ukCache.set(key,{until:now+300000,result})
    return result
}


const tcgBoxProducts=new Map([
    ['pokemon-korea:ko:BS2019001031',['7742','피카츄&제크로무GX (SM9 031) - LP등급']],
    ['pokemon-korea:ko:BS2019017128',['10501','비스트링 (SM12a 128) - LP등급']]
])
const tcgBoxCache=new Map()
function readTcgBoxOffer(key){
    const now=Date.now()
    const cached=tcgBoxCache.get(key)
    if(cached?.until>now)return cached.result
    const [id,title]=tcgBoxProducts.get(key)
    const url='https://tcgbox.co.kr/product/detail.html?product_no='+id
    const result=fetchBounded(url,{timeoutMs:5000,maxBytes:1048576,contentType:/^text\/html\b/i})
        .then(({bytes})=>{
            const html=bytes.toString('utf8')
            if(!html.includes('배송 비용 : 3,000원')||!html.includes('배송 지역 : 전국지역/일부 산간지역제외')||
                !/class="btnSubmit sizeL "\s+onclick="product_submit\(1,/.test(html)||
                [...html.matchAll(/<button type="button" class="([^"]+)">SOLD OUT/g)].some(([,classes])=>!classes.split(/\s+/).includes('displaynone')))return null
            const products=[]
            for(const [,raw] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)){
                try{
                    const product=JSON.parse(raw)
                    if(product?.['@type']==='Product'&&product.name===title)products.push(product)
                }catch{}
            }
            if(products.length!==1)return null
            const o=products[0].offers
            const offer=Array.isArray(o)?(o.length===1?o[0]:null):o
            const price=Number(offer?.price)
            if(!offer||offer.availability!=='https://schema.org/InStock'||offer.priceCurrency!=='KRW'||
                !Number.isSafeInteger(price)||price<=0||new URL(offer.url).hostname!=='tcgbox.co.kr'||
                !new URL(offer.url).pathname.endsWith('/'+id+'/'))return null
            return [{key,country:'KR',grade:'raw',seller:'TCGBox · LP · 국내 일반배송',url,currency:'KRW',
                priceMinor:price,shippingMinor:3000,available:true,expiresAt:Date.now()+300000}]
        }).catch(()=>null)
    tcgBoxCache.set(key,{until:now+300000,result})
    return result
}


const wrightyProducts=new Map(Object.entries(require('./wrighty-products.json')))
const wrightyCache=new Map()
function readWrightyOffer(key){
    const now=Date.now()
    const cached=wrightyCache.get(key)
    if(cached?.until>now)return cached.result
    const expected=wrightyProducts.get(key)
    const result=fetchBounded(expected.url,{timeoutMs:7000,maxBytes:1048576,contentType:/^text\/html\b/i})
        .then(({bytes})=>{
            const products=[]
            for(const [,raw] of bytes.toString('utf8').matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)){
                if(!raw.trim().startsWith('{"config"'))continue
                try{
                    const state=JSON.parse(raw).state?.['woocommerce/products']?.products
                    if(state?.[expected.id])products.push(state[expected.id])
                }catch{}
            }
            if(products.length!==1)return null
            const product=products[0]
            const description=product.description||''
            const price=Number(product.prices?.price)
            if(product.id!==expected.id||product.name!==expected.title||product.permalink!==expected.url||
                product.is_in_stock!==true||product.is_purchasable!==true||product.prices?.currency_code!=='GBP'||
                product.prices?.currency_minor_unit!==2||!Number.isSafeInteger(price)||price<=0||price>=5000||
                !description.includes('Language: Korean')||!description.includes('Condition: Near Mint')||
                !description.includes('Set: M2a: High Class Pack: MEGA Dream ex')||
                !description.includes('Number: '+expected.number+'/193')||
                !description.includes('£3.49 delivery charge altogether per order'))return null
            return [{key,country:'GB',grade:'raw',seller:'WrightyTCG · NM · UK Tracked 48',url:expected.url,
                currency:'GBP',priceMinor:price,shippingMinor:349,available:true,expiresAt:Date.now()+300000}]
        }).catch(()=>null)
    wrightyCache.set(key,{until:now+300000,result})
    return result
}

const games401Products=new Map([
    ['tcgdex:en:sv04-199',{"id":"qz1qKPGWnu","query":"Groudon 199","name":"Groudon - 199/182 - Illustration Rare","vendor":"Scarlet & Violet: Paradox Rift"}],
    ['tcgdex:en:sv08.5-162',{"id":"pYzEkau5by","query":"Roaring Moon ex 162","name":"Roaring Moon ex - 162/131 - Special Illustration Rare","vendor":"Scarlet & Violet: Prismatic Evolutions"}],
    ['tcgdex:en:sv07-169',{"id":"YiHg0lNEwf","query":"Dachsbun ex 169","name":"Dachsbun ex - 169/142 - Special Illustration Rare","vendor":"Scarlet & Violet: Stellar Crown"}],
    ['tcgdex:en:sv03.5-198',{"id":"cJAxgHqENY","query":"Venusaur ex 198","name":"Venusaur ex - 198/165 - Special Illustration Rare","vendor":"Scarlet & Violet: 151"}],
    ['tcgdex:en:sv06-214',{"id":"qVlOMTrFiH","query":"Greninja ex 214","name":"Greninja ex - 214/167 - Special Illustration Rare","vendor":"Scarlet & Violet: Twilight Masquerade"}],
    ['tcgdex:en:sv08-238',{"id":"JxkzlmjS0H","query":"Pikachu ex 238","name":"Pikachu ex - 238/191 - Special Illustration Rare","vendor":"Scarlet & Violet: Surging Sparks"}],
    ['tcgdex:en:sv06-188',{"id":"3OgS76hdgK","query":"Eevee 188","name":"Eevee - 188/167 - Illustration Rare","vendor":"Scarlet & Violet: Twilight Masquerade"}],
    ['tcgdex:en:sv02-203',{"id":"VyUWv6GB9E","query":"Magikarp 203","name":"Magikarp - 203/193 - Illustration Rare","vendor":"Scarlet & Violet: Paldea Evolved"}],
    ['tcgdex:en:svp-196',{id:'lec3kRUy4Y',query:'Charizard',vendor:'Scarlet & Violet Promos',name:'Charizard ex - SVP196 - Promo'}],
    ['tcgdex:en:svp-161',{id:'JeWhDUpEtu',query:'Charizard',vendor:'Scarlet & Violet Promos',name:'Charizard ex - SVP161 - Promo'}],
    ['tcgdex:en:sv03.5-199',{"id":"GnwtkHPbyF","query":"Charizard ex 199","name":"Charizard ex - 199/165 - Special Illustration Rare","vendor":"Scarlet & Violet: 151"}],
    ['tcgdex:en:sv04.5-232',{"id":"NCzSSulO9Y","query":"Mew ex 232","name":"Mew ex - 232/091 - Special Illustration Rare","vendor":"Scarlet & Violet: Paldean Fates"}],
    ['tcgdex:en:sv03.5-200',{"id":"zetva7ANrl","query":"Blastoise ex 200","name":"Blastoise ex - 200/165 - Special Illustration Rare","vendor":"Scarlet & Violet: 151"}],
    ['tcgdex:en:sv02-201',{"id":"1tibYvAvmT","query":"Fuecoco","name":"Fuecoco - 201/193 - Illustration Rare","vendor":"Scarlet & Violet: Paldea Evolved"}]
])
const games401Page='https://buylist.401games.ca/retailer/buylist?product_line=Pokemon&q='
const games401Search='https://buylist.401games.ca/saas/search?store_id=USYSFNJ9bg&product_line=Pokemon&mongo=true&sort=Relevance&buylist_products=true&name='
for(const [key,product] of Object.entries(require('./games401-verified-products.json')))games401Products.set(key,product)
const games401Cache=new Map()
const isGames401Market=({key,country,grade})=>country==='CA'&&grade==='raw'&&games401Products.has(key)

async function readGames401Buyback(key){
    const now=Date.now()
    const expected=games401Products.get(key)
    const query=encodeURIComponent(expected.query).replace(/[!'()*]/g,char=>'%'+char.charCodeAt(0).toString(16).toUpperCase())
    const cacheKey=query+'&vendor='+encodeURIComponent(expected.vendor)
    let state=games401Cache.get(cacheKey)
    if(!state||state.until<=now){
        const result=fetchBounded(games401Search+cacheKey,{timeoutMs:4500,maxBytes:1048576,contentType:/^application\/json\b/i})
            .then(({bytes})=>JSON.parse(bytes.toString('utf8')).products)
            .catch(()=>null)
        state={until:now+300000,result}
        if(games401Cache.size>=128)games401Cache.delete(games401Cache.keys().next().value)
        games401Cache.set(cacheKey,state)
    }
    const rows=await state.result
    if(!Array.isArray(rows))return null
    const matching=rows.filter(row=>row?.id===expected.id&&row.display_name===expected.name&&
        row.vendor===expected.vendor&&row.selectedFinish==='Holofoil'&&row.productType==='Pokemon Singles')
    if(matching.length!==1)return null
    const variants=matching[0].store_pass_variant_info
    if(!Array.isArray(variants))return null
    const offers=variants.filter(row=>row?.title==='NM'&&row.offer_hidden===false&&row.selected_finish==='Holofoil'&&!row.offer_price_quantity_threshold)
    if(offers.length!==1)return null
    const [offer]=offers
    if(typeof offer?.offer_price!=='number'||!Number.isFinite(offer.offer_price)||offer.offer_price<=0)return null
    const amountMinor=Math.round(offer.offer_price*100)
    if(!Number.isSafeInteger(amountMinor)||amountMinor<=0)return null
    return {seller:'401 Games · NM',url:games401Page+query,currency:'CAD',amountMinor}
}

const foilCityProducts=new Map([
    ...Object.entries(require('./foil-city-verified-products.json')),
    ['tcgdex:en:sv10.5b-172',{slug:'zekrom-ex-172-086-black-bolt',name:'Zekrom EX - 172/086 (Black Bolt)',
        image:'/site/assets/files/10244/1600_-_2026-10-12t114049_614.600x0.jpg'}],
    ['tcgdex:en:sv10.5w-173',{slug:'reshiram-ex-173-086-white-flare',name:'Reshiram EX - 173/086 (White Flare)',
        image:'/site/assets/files/11211/642289_in_1000x1000.600x0.jpg'}],
    ['tcgdex:en:me02.5-290',{slug:'mega-dragonite-ex-290-217',name:'Mega Dragonite EX - 290/217 (Ascended Heroes)',
        image:'/site/assets/files/5535/803bc95767851a5ac1af4dd444dbf40fb2662408_asset_sin_pkm_me025_290_eng_u.600x0.jpg'}],
    ['tcgdex:en:sv04.5-234',{slug:'charizard-ex-234-091',name:'Charizard EX - 234/091 (Paldean Fates)',
        image:'/site/assets/files/5550/1600_-_2026-09-08t115608_479.600x0.jpg'}],
    ['tcgdex:en:swsh3.5-79',{slug:'charizard-v-079-073',name:'Charizard V (Secret) - 079/073 (Champion&#039;s Path)',
        image:'/site/assets/files/5573/1600_-_2026-09-08t121304_400.600x0.jpg'}],
    ['tcgdex:en:sv08.5-155',{slug:'espeon-ex-155-131-prismatic-evolutions',name:'Espeon EX - 155/131 (Prismatic Evolutions)',
        image:'/site/assets/files/9495/1600_-_2026-10-06t152917_426.600x0.jpg'}],
    ['tcgdex:en:swsh3.5-74',{slug:'charizard-vmax-secret-74-73-champions-path',name:'Charizard VMAX (Secret) - 074/073 (Champion&#039;s Path)',
        image:'/site/assets/files/9717/images_-_2026-10-07t185129_159.600x0.jpeg'}],
    ['tcgdex:en:me02-130',{slug:'mega-charizard-x-ex',name:'Mega Charizard X EX - 130/094 (Phantasmal Flames)',
        image:'/site/assets/files/5007/qktmp2gdg7hhpfaeuwq1uevzf_66457.600x0.jpeg'}],
    ['tcgdex:en:sv03.5-200',{slug:'blastoise-ex-200-165-pokemon-151',name:'Blastoise EX - 200/165 (Pok&eacute;mon 151)',
        image:'/site/assets/files/8547/images_24.600x0.jpeg'}],
    ['tcgdex:en:swsh7-217',{slug:'rayquaza-vmax-secret-217-203-evolving-skies',name:'Rayquaza VMAX (Secret) - 217/203 (Evolving Skies)',
        image:'/site/assets/files/8611/images_33.600x0.jpeg'}],
    ['tcgdex:en:me02.5-286',{slug:'ns-zoroark-ex-286-217-ascended-heroes',name:'N&#039;s Zoroark EX - 286/217 (Ascended Heroes)',
        image:'/site/assets/files/8481/1600_9.600x0.jpg'}],
    ['tcgdex:en:sv08.5-147',{slug:'ceruledge-ex-147-131-prismatic-evolutions',name:'Ceruledge EX - 147/131 (Prismatic Evolutions)',
        image:'/site/assets/files/11521/1600_-_2026-10-26t142315_878.600x0.jpg'}],
    ['tcgdex:en:sv04.5-232',{slug:'mew-ex-232-091',name:'Mew EX - 232/091 (Paldean Fates)',
        image:'/site/assets/files/4997/1600_6.600x0.jpg'}],
    ['tcgdex:en:swsh6-201',{slug:'blaziken-vmax-alternate-art-secret-201-198-chilling-reign',name:'Blaziken VMAX (Alternate Art) - 201/198 (Chilling Reign)',
        image:'/site/assets/files/8569/1600_19.600x0.jpg'}],
    ['tcgdex:en:sv03.5-199',{slug:'charizard-ex-199-165',name:'Charizard EX - 199/165 (Pok&eacute;mon 151)',
        image:'/site/assets/files/5029/1600_14.600x0.jpg'}],
    ['tcgdex:en:swsh9-154',{slug:'charizard-v-154-172',name:'Charizard V (Alternate Full Art) - 154/172 (Brilliant Stars)',
        image:'/site/assets/files/5607/686153d8-67db-52b8-a0ec-bdbf563c67d8_800x.600x0.jpeg'}],
    ['tcgdex:en:sv08-238',{slug:'pikachu-ex-238-191-surging-sparks',name:'Pikachu EX - 238/191 (Surging Sparks)',
        image:'/site/assets/files/11214/1600_-_2026-10-23t133425_827.600x0.jpg'}],
    ['tcgdex:en:swsh5-155',{slug:'tyranitar-v-alternate-full-art-155-163-battle-styles',name:'Tyranitar V (Alternate Full Art) - 155/163 (Battle Styles)',
        image:'/site/assets/files/10591/1600_-_2026-10-17t174312_788.600x0.jpg'}],
    ['tcgdex:en:swsh9-174',{slug:'charizard-vstar-174-172-brilliant-stars',name:'Charizard VSTAR - 174/172 (Brilliant Stars)'}],
    ['tcgdex:en:swsh10.5-081',{slug:'dragonite-vstar-secret-081-078-pokemon-go',
        name:'Dragonite VSTAR (Secret) - 081/078 (Pok&egrave;mon Go)',image:'/site/assets/files/11585/1600_-_2026-10-26t160943_398.600x0.jpg'}],
    ['tcgdex:en:sv03.5-181',{slug:'dragonair-181-165',
        name:'Dragonair - 181/165 (Pok&eacute;mon 151)',image:'/site/assets/files/5559/1600_-_2026-09-08t120224_571.600x0.jpg'}]
])
const foilCityCache=new Map()
const isFoilCityMarket=({key,country,grade})=>country==='CA'&&grade==='raw'&&!foilcityExpanded.has(key)&&foilCityProducts.has(key)

async function lookupFoilCity(result,budget=9000){
    let timer
    try{return await Promise.race([result,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),budget)})])}
    finally{clearTimeout(timer)}
}
function readFoilCity(key){
    const now=Date.now()
    const cached=foilCityCache.get(key)
    if(cached?.until>now)return lookupFoilCity(cached.result)
    const expected=foilCityProducts.get(key)
    const foilCityProduct='https://foilcitycards.com/products/'+expected.slug+'/'
    const result=foilcityExpanded.canonicalHTML(foilCityProduct)
        .then(({bytes})=>{
            const html=bytes.toString('utf8')
            if(!html.includes(expected.name)||(expected.image&&!html.includes('src="'+expected.image+'"')))return null
            const data=html.match(/const conditionsData = (\[[^\r\n]+\]);/)?.[1]
            if(!data)return null
            return JSON.parse(data).flatMap(condition=>{
                if(condition.ref_value!=='nm'||condition.stock<=0||!Number.isSafeInteger(condition.stock)||
                    !Number.isSafeInteger(condition.price)||condition.price<=0)return []
                const {priceMinor,shippingMinor,shippingBasis}=foilcityExpanded.publishedConditionPrice(html,condition)
                return [{key,country:'CA',grade:'raw',seller:'Foil City Cards · NM',
                    url:foilCityProduct,currency:'CAD',priceMinor,shippingMinor,shippingBasis,available:true,expiresAt:Date.now()+300000}]
            })
        }).catch(()=>null)
    const entry={until:Infinity,result}
    foilCityCache.set(key,entry)
    result.finally(()=>{entry.until=Date.now()+300000})
    return lookupFoilCity(result)
}
const cardCavernProduct='https://www.cardcaverntradingcards.com/products/charizard-vstar-hyper-rare-174-172-brilliant-stars'
const bunjangProduct='https://m.bunjang.co.kr/products/450209933'
let bunjangCache

function readBunjang(){
    const now=Date.now()
    if(bunjangCache?.until>now)return bunjangCache.result
    const result=fetchBounded('https://globalbunjang.com/product/450209933',
        {timeoutMs:4500,maxBytes:1048576,contentType:/^text\/html\b/i})
        .then(({bytes})=>{
            const html=bytes.toString('utf8').replaceAll('\\"','"')
            const listing=html.match(/"name":"한판 포켓몬 카드 나옹 ex m3 061 080 RR A급","nameGlobal":[^]*?"description":"([^"]{1,2500})","descriptionGlobal":"[^"]{1,2500}","price":(\d{1,8}),[^{}]{0,500}"saleStatus":"SELLING","condition":"LIGHTLY_USED",[^{}]{0,150}"imageUrl":"https:\/\/media\.bunjang\.co\.kr\/product\/450209933_\{cnt\}_[^"]+","imageCount":\d+,"qty":([1-9]\d*)/)
            if(!listing)return null
            const shipping=listing[1].match(/모든 택배는 CJ 대한통운으로만 발송 되며, 택배비는 ([1-9]\d?)천원 입니다/)
            if(!shipping||/최소 주문|이상부터 구매|이상만 주문/.test(listing[1]))return null
            return [{key:'pokemon-korea:ko:BS2026002061',country:'KR',grade:'raw',seller:'번개장터 · A급 · 도서산간 추가',
                url:bunjangProduct,currency:'KRW',priceMinor:Number(listing[2]),shippingMinor:Number(shipping[1])*1000,
                available:true,expiresAt:Date.now()+300000}]
        }).catch(()=>null)
    bunjangCache={until:now+300000,result}
    return result
}

function readSweets(){
    const now=Date.now()
    if(sweetsCache?.until>now)return sweetsCache.result
    const result=fetchBounded(sweetsProduct,{timeoutMs:4500,maxBytes:1048576,contentType:/^text\/html\b/i})
        .then(({bytes})=>{
            for(const script of bytes.toString('utf8').matchAll(/<script\b[^>]*\btype="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)){
                let page
                try{page=JSON.parse(script[1])}catch{continue}
                if(page?.['@type']!=='Product'||page.name!=='Charizard VSTAR (Secret)(HP) SWSH09: Brilliant Stars # 174/172')continue
                return (Array.isArray(page.offers)?page.offers:[page.offers]).flatMap(offer=>{
                    const cents=Math.round(Number(offer?.price)*100)
                    if(!/^https?:\/\/schema\.org\/InStock$/.test(offer?.availability)||offer.priceCurrency!=='USD'||
                        !Number.isSafeInteger(cents)||cents<=0||typeof offer.url!=='string'||
                        !offer.url.startsWith(sweetsProduct+'?variant=')||!/^\d+$/.test(offer.url.slice(sweetsProduct.length+9)))return []
                    return [{key:'tcgdex:en:swsh9-174',country:'US',grade:'raw',seller:'Sweets and Geeks · HP',
                        url:offer.url,currency:'USD',priceMinor:cents,shippingMinor:null,available:true,expiresAt:Date.now()+300000}]
                })
            }
            throw Error('Sweets and Geeks printing metadata unavailable')
        }).catch(()=>null)
    sweetsCache={until:now+300000,result}
    return result
}

function fullcompOffers(html,now,key='tcgdex:ja:M6a-160'){
    const expected=fullcompProducts.get(key)
    const productUrl='https://shopping.fullcomp.jp/products/'+expected.handle
    const rows=[]
    for(const script of html.matchAll(/<script\b[^>]*\btype="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)){
        let product
        try{product=JSON.parse(script[1])}catch{continue}
        if(product?.['@type']!=='ProductGroup'||
            product.name!==expected.name)continue
        for(const variant of Array.isArray(product.hasVariant)?product.hasVariant:[]){
            const quote=variant?.offers
            const condition=variant?.name?.slice(expected.name.length)
            if(!variant?.name?.startsWith(expected.name)||![' - 中古A',' - 中古B'].includes(condition)||
                !/^https?:\/\/schema\.org\/InStock$/.test(quote?.availability)||
                quote.priceCurrency!=='JPY'||!/^\d{1,8}$/.test(quote.price)||
                typeof quote.url!=='string'||!quote.url.startsWith(productUrl+'?variant=')||
                !/^\d+$/.test(quote.url.slice(productUrl.length+9)))continue
            const priceMinor=Number(quote.price)
            rows.push({key,country:'JP',grade:'raw',seller:'Fullcomp · '+variant.name.slice(-3),
                url:quote.url,currency:'JPY',priceMinor,shippingMinor:priceMinor>=5000?0:250,available:true,expiresAt:now+300000})
        }
        return rows
    }
    throw Error('Fullcomp printing metadata unavailable')
}

function readFullcomp(key){
    const now=Date.now()
    const cached=fullcompCache.get(key)
    if(cached?.until>now)return cached.result
    const url='https://shopping.fullcomp.jp/products/'+fullcompProducts.get(key).handle
    const result=fetchBounded(url,{timeoutMs:4500,maxBytes:524288,contentType:/^text\/html\b/i})
        .then(({bytes})=>fullcompOffers(bytes.toString('utf8'),Date.now(),key))
        .catch(()=>null)
    fullcompCache.set(key,{until:now+300000,result})
    return result
}

function lowestOffers(rows,{key,country,grade,now=Date.now()}){
    const totals=new Map(),unknown=new Map()
    for(const item of rows){
        if(item?.key!==key||item.country!==country||item.grade!==grade||
            item.available!==true||!Number.isFinite(item.expiresAt)||item.expiresAt<=now||
            !Number.isSafeInteger(item.priceMinor)||item.priceMinor<=0||
            typeof item.seller!=='string'||!item.seller.trim()||item.seller.length>120||
            !/^[A-Z]{3}$/.test(item.currency))continue
        let url
        try{url=new URL(item.url)}catch{continue}
        if(url.protocol!=='https:'||url.username||url.password)continue
        const shipping=item.shippingMinor
        if(shipping!==null&&(!Number.isSafeInteger(shipping)||shipping<0||
            !Number.isSafeInteger(item.priceMinor+shipping)))continue
        const group=shipping===null?unknown:totals
        const amount=shipping===null?item.priceMinor:item.priceMinor+shipping
        if((group.get(item.currency)?.amountMinor??Infinity)<=amount)continue
        group.set(item.currency,{seller:item.seller,url:url.href,currency:item.currency,
            priceMinor:item.priceMinor,shippingMinor:shipping,amountMinor:amount})
    }
    return {totals:[...totals.values()],shippingUnknown:[...unknown.values()]}
}

async function purchaseOffers(params){
    const [offers,buyback,referenceQuotes,cashReferences,apiReferenceQuotes]=await Promise.all([
        readPurchaseOffers(params),
        params.grade!=='raw' ? null :
            games401Products.has(params.key) ? readGames401Buyback(params.key) : null,
        require('./market-reference').referenceQuotes(params),
        Promise.allSettled(['./cash-reference','./capefear-cash-reference','./hare2-cash-reference','./f2f-cash-reference']
            .map(source=>Promise.resolve().then(()=>require(source).cashReferences(params))))
            .then(results=>results.flatMap(result=>result.status==='fulfilled'&&Array.isArray(result.value)?result.value:[])),
        Promise.resolve().then(()=>require('./pokewallet-reference').apiReferenceQuotes(params)).catch(()=>[])
    ])
    offers.referenceQuotes=referenceQuotes
    offers.cashReferences=cashReferences
    offers.apiReferenceQuotes=apiReferenceQuotes
    if(buyback)return {...offers,buyback}
    if(params.grade==='raw'&&params.key==='tcgdex:en:swsh9-174')
        return {...offers,buybackLink:{seller:'Card Cavern',url:cardCavernProduct}}
    return offers
}

async function readPurchaseOffers(params){
    const product=params.grade==='raw'&&kreamProducts.get(params.key)
    const productLinks=product?[{seller:'KREAM',url:'https://kream.co.kr/products/'+product}]:[]
    if(params.grade==='raw'&&params.key==='pokemon-korea:ko:BS2026002061'){
        productLinks.push({seller:'도감',url:'https://www.dogam.app/cards/01KW1C5R9SN2KF6QBXSY9SZY4W'})
        if(params.country==='KR')
            productLinks.push({seller:'번개장터',url:bunjangProduct})
    }
    const japan2uk=params.grade==='raw'&&japan2ukProducts.get(params.key)
    if(japan2uk&&params.country!=='GB')productLinks.push({seller:'Japan2UK',url:japan2ukOrigin+'/products/'+japan2uk[0]+'?variant='+japan2uk[2]})
    const usesWrighty=params.country==='GB'&&params.grade==='raw'&&wrightyProducts.has(params.key)
    if(params.grade==='raw'&&wrightyProducts.has(params.key)&&params.country!=='GB')productLinks.push({seller:'WrightyTCG',url:wrightyProducts.get(params.key).url})
    const usesTcgBox=params.country==='KR'&&params.grade==='raw'&&tcgBoxProducts.has(params.key)
    const usesJapan2uk=Boolean(japan2uk&&params.country==='GB')
    const path=process.env.POCKETBOOK_VERIFIED_OFFERS_FILE
    const usesExpandedFullcomp=params.country==='JP'&&params.grade==='raw'&&fullcompExpanded.has(params.key)
    const usesFullcomp=!usesExpandedFullcomp&&(fullcompCollectionsByKey.has(params.key)||fullcompProducts.has(params.key))&&params.country==='JP'&&params.grade==='raw'
    const usesSweets=params.key==='tcgdex:en:swsh9-174'&&params.country==='US'&&params.grade==='raw'
    const usesPokemonCanada=params.country==='CA'&&params.grade==='raw'&&pokemonCanadaProducts.has(params.key)
    const usesClutch=isClutchMarket(params)
    const usesFoilCity=isFoilCityMarket(params)
    const legacyFoilEligible=params.country==='CA'&&params.grade==='raw'&&foilCityProducts.has(params.key)
    const usesBunjang=params.key==='pokemon-korea:ko:BS2026002061'&&params.country==='KR'&&params.grade==='raw'
    const primaryPromise=usesFullcomp?readFullcompMarket(params.key):usesSweets?readSweets():
        legacyFoilEligible?(foilcityExpanded.has(params.key)?null:readFoilCity(params.key)):usesBunjang?readBunjang():usesClutch?readClutchBuyOffer(params.key):usesPokemonCanada?readPokemonCanadaOffer(params.key):usesJapan2uk?readJapan2ukOffer(params.key):usesTcgBox?readTcgBoxOffer(params.key):usesWrighty?readWrightyOffer(params.key):null
    const usesShiny=params.country==='GB'&&params.grade==='raw'&&shiny.has(params.key)
    const usesMir=params.country==='KR'&&params.grade==='raw'&&mir.has(params.key)
    const usesTotalcards=params.country==='GB'&&params.grade==='raw'&&totalcardsExpanded.has(params.key)
    const usesExpandedFoilCity=params.country==='CA'&&params.grade==='raw'&&foilcityExpanded.has(params.key)
    const [primaryRows,shinyRows,mirRows,expandedRows,totalcardsRows,foilcityRows]=await Promise.all([primaryPromise,shiny.offers(params),
        usesMir?Promise.resolve().then(()=>mir.offers(params)).catch(()=>[]):[],
        usesExpandedFullcomp?Promise.resolve().then(()=>fullcompExpanded.offers(params)).catch(()=>[]):[],
        usesTotalcards?Promise.resolve().then(()=>totalcardsExpanded.offers(params)).catch(()=>[]):[],
        usesExpandedFoilCity?Promise.resolve(primaryPromise).then(()=>foilcityExpanded.offers(params)).catch(()=>[]):[]])
    const shopRows=primaryRows||shinyRows.length||mirRows.length||expandedRows.length||totalcardsRows.length||foilcityRows.length?[...(primaryRows||[]),...shinyRows,...mirRows,...expandedRows,...totalcardsRows,...foilcityRows]:null
    if(shopRows?.length&&usesBunjang)productLinks.pop()
    if(!path)return {status:shopRows?'available':usesFullcomp||usesSweets||usesFoilCity||usesBunjang||usesClutch||usesPokemonCanada||usesJapan2uk||usesTcgBox||usesWrighty||usesShiny||usesMir||usesExpandedFullcomp||usesTotalcards||usesExpandedFoilCity?'unavailable':'not_configured',
        ...lowestOffers(shopRows||[],params),productLinks}
    try{
        const rows=(await verifiedOfferIndex(path)).get(params.key)||[]
        return {status:'available',...lowestOffers([...rows,...(shopRows||[])],params),productLinks}
    }catch{return {status:shopRows?'available':'unavailable',...lowestOffers(shopRows||[],params),productLinks}}
}
async function snapshotMarkets(){
    const markets=new Map()
    const add=(key,country,grade='raw')=>{
        if(typeof key!=='string'||!/^[-\w]+:(ko|ja|en):[-.\w]+$/.test(key)||
            typeof country!=='string'||!(/^[A-Z]{2}$/).test(country)||
            typeof grade!=='string'||!(/^[a-z0-9-]{1,36}$/).test(grade))return
        markets.set(JSON.stringify([key,country,grade]),{key,country,grade})
    }
    for(const key of fullcompProducts.keys())add(key,'JP')
    for(const key of fullcompCollectionsByKey.keys())add(key,'JP')
    for(const key of fullcompExpanded.keys())add(key,'JP')
    add('pokemon-korea:ko:BS2026002061','KR')
    for(const key of foilCityProducts.keys())if(!foilcityExpanded.has(key))add(key,'CA')
    for(const key of games401Products.keys())add(key,'CA')
    for(const key of clutchProducts.keys())add(key,'CA')
    for(const key of pokemonCanadaProducts.keys())add(key,'CA')
    for(const key of japan2ukProducts.keys())add(key,'GB')
    for(const key of tcgBoxProducts.keys())add(key,'KR')
    for(const key of wrightyProducts.keys())add(key,'GB')
    const path=process.env.POCKETBOOK_VERIFIED_OFFERS_FILE
    if(path){
        for(const [key,rows] of await verifiedOfferIndex(path))
            for(const row of rows)add(key,row.country,row.grade)
    }
    return [...markets.values()]
}
module.exports={lowestOffers,purchaseOffers,fullcompOffers,fullcompCollectionOffers,snapshotMarkets,isFoilCityMarket,isClutchMarket,isGames401Market}
