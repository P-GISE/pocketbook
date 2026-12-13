import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'

const require=createRequire(import.meta.url)
const {parse,compileTemplate}=require('@vue/compiler-sfc')
const Vue=require('vue')
const {compile}=require('@vue/compiler-dom')
const {renderToString}=require('vue/server-renderer')
const parsed=parse(await readFile(new URL('../src/views/PocketbookView.vue',import.meta.url),'utf8'))
const script=parsed.descriptor.script.content
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\r?$/gm,'')
    .replace('export default','return')
const dependencies=['CollectionSprite','BinderShare','BinderEditor','CardInfoFields','CardRegistration','CardReferenceEditor','CardDetailPanel','GymBadgePanel','CardShowcase','JourneyBackdrop','BinderCover','CollectionTracker','BOOKMARK_COLORS','coverStyle','ThemeArtwork']
const component=new Function(...dependencies,script)(...dependencies.map(name=>name==='coverStyle'?()=>{}:{}))
const marketTemplate=parsed.descriptor.template.content.split('<section class="gallery-market"')[1].split('<div class="gallery-danger">')[0].replace(/ v-if="selectedCard\?\.cardType !== 'photo'"/,'')
const renderMarket=new Function('Vue',compile('<section class="gallery-market"'+marketTemplate,{mode:'function'}).code)(Vue)
const quote={source:'PokéWallet',provider:'TCGplayer',sourceProductId:'sv1-001',providerProductId:'1234',finish:'일반',currency:'USD',amountMinor:1250,observedAt:'2026-12-01T00:00:00Z',url:'https://www.tcgplayer.com/product/1234',languageScope:'en',languageNote:'영문판 시장 참고가',field:'market',kind:'market_reference'}
const payload=()=>({status:'available',totals:[],shippingUnknown:[],cashReferences:[],referenceQuotes:[],apiReferenceQuotes:[{...quote}]})
function context(get=async()=>({data:payload()})){
    const ctx={...component.data(),selectedId:'owned-a',selectedCatalogId:'tcgdex:en:sv01-001',collectionAdapter:{ownerId:'a'},$refs:{},$axios:{get}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    return ctx
}
async function market(ctx){
    let tree
    await renderToString(Vue.createSSRApp({render(){
        tree=renderMarket({...ctx,auctionSales:[],currentQuote:null,quoteProviders:[],priceCheckedAt:null},[])
        return tree
    }}))
    return tree
}
function elements(node){
    if(!node||typeof node!=='object')return []
    return [node,...(Array.isArray(node.children)?node.children.flatMap(elements):[])]
}
function referenceSection(tree){return elements(tree).find(node=>node.props?.['aria-label']==='외부 API 시장 참고가')}

test('market renders API provider, finish, currency, timestamp, language note and static attribution',async t=>{
    const ctx=context()
    await ctx.loadOffers()
    const tree=await market(ctx)
    const section=referenceSection(tree)
    assert.ok(section,'external API reference section is visible')
    const html=await renderToString(Vue.createSSRApp({render:()=>section}))
    assert.match(html,/TCGplayer/)
    assert.match(html,/일반/)
    assert.match(html,/12\.50/)
    assert.ok(html.includes(ctx.formatPriceTime(quote.observedAt)))
    assert.match(html,/영문판 시장 참고가/)
    assert.match(html,/배송비/)
    assert.match(html,/구매 가능/)
    assert.match(html,/등급 10/)
    assert.match(html,/완료 거래/)
    const links=elements(section).filter(node=>node.type==='a')
    assert.ok(links.some(node=>node.props.href==='https://pokewallet.io'&&node.children==='Data by PokéWallet'))
    assert.ok(links.some(node=>node.props.href===quote.url))
    t.diagnostic(html)
})

test('distinct API provider, product, finish, field and currency rows have distinct keys',async()=>{
    const quotes=[quote,{...quote,provider:'Cardmarket',url:'https://www.cardmarket.com/en/Pokemon/Products/Singles/Test'},
        {...quote,sourceProductId:'sv1-002'},{...quote,finish:'리버스 홀로'},{...quote,field:'trend'},{...quote,currency:'EUR'}]
    const ctx=context(async()=>({data:{...payload(),apiReferenceQuotes:quotes}}))
    await ctx.loadOffers()
    const rows=elements(referenceSection(await market(ctx))).filter(node=>node.type==='li')
    assert.equal(rows.length,6)
    assert.equal(new Set(rows.map(row=>row.key)).size,6)
})

test('API section hides missing references and immediately hides raw references for PSA 10',async()=>{
    const ctx=context()
    assert.equal(referenceSection(await market(ctx)),undefined)
    ctx.offers=payload();ctx.offerGrade='psa-10'
    assert.equal(referenceSection(await market(ctx)),undefined)
    delete ctx.offers.apiReferenceQuotes;ctx.offerGrade='raw'
    assert.equal(referenceSection(await market(ctx)),undefined)
})

test('PokéWallet references stay separate from purchases, cash and legacy quotes',async()=>{
    const data=payload()
    data.totals=[{currency:'USD',amountMinor:800}]
    data.shippingUnknown=[{currency:'EUR',amountMinor:600}]
    data.cashReferences=[{currency:'JPY',amountMinor:500}]
    data.referenceQuotes=[{productId:5,finish:'홀로',currency:'EUR',amountMinor:450}]
    data.buyback={currency:'JPY',amountMinor:400}
    const ctx=context(async()=>({data}))
    await ctx.loadOffers()
    assert.deepEqual(ctx.offers.apiReferenceQuotes,[quote])
    assert.deepEqual(ctx.offers.totals,[{currency:'USD',amountMinor:800}])
    assert.deepEqual(ctx.offers.shippingUnknown,[{currency:'EUR',amountMinor:600}])
    assert.deepEqual(ctx.offers.cashReferences,[{currency:'JPY',amountMinor:500}])
    assert.deepEqual(ctx.offers.referenceQuotes,[{productId:5,finish:'홀로',currency:'EUR',amountMinor:450}])
    assert.deepEqual(ctx.offers.buyback,{currency:'JPY',amountMinor:400})
})

test('old API responses and failed reloads clear the previous API reference',async()=>{
    const ctx=context()
    await ctx.loadOffers()
    ctx.$axios.get=async()=>({data:{status:'available',totals:[],shippingUnknown:[]}})
    await ctx.loadOffers()
    assert.deepEqual(ctx.offers.apiReferenceQuotes,[])
    ctx.offers=payload()
    ctx.$axios.get=async()=>{throw Error('offline')}
    await ctx.loadOffers()
    assert.deepEqual(ctx.offers.apiReferenceQuotes,[])
    assert.equal(ctx.offerBusy,false)
    assert.match(ctx.offerMessage,/불러오지 못/)
})

test('PSA 10 responses never expose ungraded API references',async()=>{
    const ctx=context()
    ctx.offerGrade='psa-10'
    await ctx.loadOffers()
    assert.deepEqual(ctx.offers.apiReferenceQuotes,[])
})

test('a previous raw response cannot leak after grade changes',async()=>{
    let release
    const ctx=context(()=>new Promise(resolve=>{release=resolve}))
    const pending=ctx.loadOffers()
    ctx.offerGrade='psa-10'
    release({data:payload()})
    await pending
    assert.deepEqual(ctx.offers.apiReferenceQuotes,[])
})

test('a previous card response cannot overwrite the newly selected card',async()=>{
    const pending=[]
    const ctx=context(()=>new Promise(resolve=>pending.push(resolve)))
    const first=ctx.loadOffers()
    ctx.selectedId='owned-b';ctx.selectedCatalogId='tcgdex:en:sv01-002'
    const second=ctx.loadOffers()
    pending[1]({data:{...payload(),apiReferenceQuotes:[{...quote,sourceProductId:'sv1-002',amountMinor:2500}]}})
    await second
    pending[0]({data:payload()})
    await first
    assert.equal(ctx.offers.apiReferenceQuotes[0].amountMinor,2500)
    assert.equal(ctx.offerBusy,false)
})

test('selection change clears shown API references and invalidates same-catalog responses',async()=>{
    let release
    const ctx=context(()=>new Promise(resolve=>{release=resolve}))
    const pending=ctx.loadOffers()
    ctx.offers=payload()
    ctx.selectedId='owned-copy'
    component.watch.selectedId.call(ctx)
    assert.deepEqual(ctx.offers.apiReferenceQuotes,[])
    release({data:payload()})
    await pending
    assert.deepEqual(ctx.offers.apiReferenceQuotes,[])
})

test('account replacement clears references and rejects the previous account response',async()=>{
    let release
    const ctx=context(()=>new Promise(resolve=>{release=resolve}))
    const pending=ctx.loadOffers()
    ctx.offers=payload()
    ctx.collectionAdapter={ownerId:'b'}
    component.watch.collectionAdapter?.call(ctx)
    assert.deepEqual(ctx.offers.apiReferenceQuotes,[])
    release({data:payload()})
    await pending
    assert.deepEqual(ctx.offers.apiReferenceQuotes,[])
})

test('correcting the selected card catalog identity clears the previous reference',()=>{
    const ctx=context()
    ctx.offers=payload()
    ctx.selectedCatalogId='tcgdex:en:sv01-002'
    component.watch.selectedCatalogId?.call(ctx)
    assert.deepEqual(ctx.offers.apiReferenceQuotes,[])
})

test('unmount during an offer request prevents restoring old account references',async()=>{
    let release
    const ctx=context(()=>new Promise(resolve=>{release=resolve}))
    const pending=ctx.loadOffers()
    component.beforeUnmount.call(ctx)
    release({data:payload()})
    await pending
    assert.deepEqual(ctx.offers.apiReferenceQuotes,[])
})

test('updated Pocketbook template compiles without errors',()=>{
    assert.deepEqual(parsed.errors,[])
    assert.deepEqual(compileTemplate({source:parsed.descriptor.template.content,filename:'PocketbookView.vue',id:'pokewallet-reference'}).errors,[])
})
