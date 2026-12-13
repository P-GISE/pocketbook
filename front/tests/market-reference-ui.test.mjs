import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url),Vue=require('vue')
const {parse}=require('@vue/compiler-sfc'),{compile}=require('@vue/compiler-dom'),{renderToString}=require('vue/server-renderer')
const lib=await readFile(new URL('../src/lib/market-reference-client.js',import.meta.url),'utf8')
const {marketReferenceMessage}=await import(`data:text/javascript;base64,${Buffer.from(lib).toString('base64')}`)
const catalog=await readFile(new URL('../src/lib/cardCatalog.js',import.meta.url),'utf8')
const {registrationRecord,priceSummary,printingLabel,recognitionSummary}=await import(`data:text/javascript;base64,${Buffer.from(catalog).toString('base64')}`)
const detail=await readFile(new URL('../src/lib/cardDetail.js',import.meta.url),'utf8')
const {catalogIdFor}=await import(`data:text/javascript;base64,${Buffer.from(detail).toString('base64')}`)
const quote={provider:'TCGplayer',sourceProductId:'sv1-001',finish:'일반',currency:'USD',amountMinor:1250,observedAt:'2026-12-01T00:00:00Z',languageNote:'영문판 시장 참고가',url:'https://www.tcgplayer.com/product/1234',field:'market'}
async function fixture(file){
    const parsed=parse(await readFile(new URL(file,import.meta.url),'utf8'))
    const source=parsed.descriptor.script.content.replace(/^import[\s\S]*?from ['"][^'"]+['"]\r?$/gm,'').replace('export default','return')
    const requests=[],accountState={user:{id:'owner-a'}}
    const deps={accountState,marketReferenceMessage,catalogIdFor,registrationRecord,priceSummary,printingLabel,recognitionSummary,coverStyle:()=>{},BOOKMARK_COLORS:{},markRaw:value=>value}
    for(const name of ['CollectionSprite','BinderShare','BinderEditor','CardInfoFields','CardRegistration','CardReferenceEditor','CardDetailPanel','GymBadgePanel','CardShowcase','JourneyBackdrop','BinderCover','CollectionTracker','ThemeArtwork'])deps[name]={}
    deps.refreshMarketReference=options=>new Promise(resolve=>requests.push({...options,resolve}))
    const component=new Function(...Object.keys(deps),source)(...Object.values(deps))
    const ctx={...component.data(),step:3,registrationMode:'pokemon',zoomOpen:true,selectedId:'owned-a',selectedCatalogId:'tcgdex:en:sv01-001',collectionAdapter:{ownerId:'owner-a'},$refs:{dialog:{open:true},imageZoom:{open:true,close(){this.open=false}}},$axios:{get:()=>new Promise(()=>{})}}
    Object.defineProperty(ctx,'marketOwnerId',{get:()=>accountState.user?.id||null})
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.stopCamera=()=>{}
    return {ctx,component,requests,accountState,template:parsed.descriptor.template.content}
}
const card=()=>({id:'tcgdex:en:sv01-001',name:'Sprigatito',image:'/card.png',prices:[]})
const tick=()=>new Promise(setImmediate)
const ready=request=>{request.onUpdate({key:request.key,grade:'raw',status:'ready',quotes:[quote]});request.resolve()}
test('registration starts reference independently, keeps legacy prices and allows submit while pending',async()=>{
    const {ctx,requests}=await fixture('../src/components/pocketbook/CardRegistration.vue')
    const selected=card();ctx.selectCatalogCard(selected)
    assert.equal(requests.length,1);assert.equal(ctx.catalogPriceBusy,true)
    ctx.cropped=()=>({toDataURL:()=> 'photo'});const emitted=[];ctx.$emit=(...args)=>emitted.push(args)
    ctx.submit();assert.equal(emitted[0][0],'register')
    ready(requests[0]);await tick()
    assert.deepEqual(ctx.catalogApiReferenceQuotes,[quote]);assert.deepEqual(selected.prices,[])
    assert.equal(ctx.catalogPriceBusy,true)
})
test('registration guest preserves legacy request without starting demand',async()=>{
    const {ctx,requests,accountState}=await fixture('../src/components/pocketbook/CardRegistration.vue');accountState.user=null
    ctx.selectCatalogCard(card());assert.equal(requests.length,0);assert.equal(ctx.catalogPriceBusy,true)
})
test('registration accepts the selected card after Vue wraps it reactively',async()=>{
    const {ctx,requests}=await fixture('../src/components/pocketbook/CardRegistration.vue')
    ctx.selectCatalogCard(card());ctx.catalogMatch=Vue.reactive(ctx.catalogMatch)
    ready(requests[0]);await tick();assert.deepEqual(ctx.catalogApiReferenceQuotes,[quote])
})
test('empty cached or ready result explains missing price rather than claiming a displayed reference',()=>{
    for(const status of ['cached','ready'])assert.match(marketReferenceMessage({status,quotes:[]}),/아직 없습니다/)
})
test('registration late reference cannot return after selection, account, close or unmount',async()=>{
    for(const action of ['selection','account','close','unmount']){
        const {ctx,component,requests,accountState}=await fixture('../src/components/pocketbook/CardRegistration.vue')
        ctx.selectCatalogCard(card());assert.equal(requests.length,1)
        if(action==='selection')ctx.selectCatalogCard({...card(),id:'tcgdex:en:sv01-002'})
        if(action==='account'){accountState.user={id:'owner-b'};component.watch.marketOwnerId.call(ctx)}
        if(action==='close'){ctx.$refs.dialog.open=false;ctx.invalidate()}
        if(action==='unmount')component.beforeUnmount.call(ctx)
        assert.equal(requests[0].signal.aborted,true);ready(requests[0]);await tick()
        assert.deepEqual(ctx.catalogApiReferenceQuotes,[])
    }
})
test('detail only refreshes empty raw references and preserves purchase and cash fields',async()=>{
    const {ctx,requests}=await fixture('../src/views/PocketbookView.vue')
    const data={status:'available',totals:[{amountMinor:900}],cashReferences:[{amountMinor:700}],referenceQuotes:[{amountMinor:500}],apiReferenceQuotes:[]}
    ctx.$axios.get=async()=>({data});await ctx.loadOffers();assert.equal(requests.length,1)
    ready(requests[0]);await tick();assert.deepEqual(ctx.offers.apiReferenceQuotes,[quote])
    assert.deepEqual(ctx.offers.totals,data.totals);assert.deepEqual(ctx.offers.cashReferences,data.cashReferences);assert.deepEqual(ctx.offers.referenceQuotes,data.referenceQuotes)
    data.apiReferenceQuotes=[quote];await ctx.loadOffers();assert.equal(requests.length,1)
    data.apiReferenceQuotes=[];ctx.offerGrade='psa-10';await ctx.loadOffers();assert.equal(requests.length,1)
})
test('detail late demand cannot restore references after account, card, grade, country, close or unmount',async()=>{
    for(const action of ['account','card','grade','country','close','unmount']){
        const {ctx,component,requests,accountState}=await fixture('../src/views/PocketbookView.vue')
        ctx.$axios.get=async()=>({data:{status:'available',totals:[],apiReferenceQuotes:[]}})
        await ctx.loadOffers();assert.equal(requests.length,1)
        if(action==='account'){accountState.user={id:'owner-b'};component.watch.marketOwnerId.call(ctx)}
        if(action==='card'){ctx.selectedId='owned-b';component.watch.selectedId.call(ctx)}
        if(action==='grade'){ctx.offerGrade='psa-10';component.watch.offerGrade.call(ctx)}
        if(action==='country'){ctx.offerCountry='JP';component.watch.offerCountry.call(ctx)}
        if(action==='close'){ctx.$refs.imageZoom.open=false;ctx.onImageZoomClose()}
        if(action==='unmount')component.beforeUnmount.call(ctx)
        assert.equal(requests[0].signal.aborted,true);ready(requests[0]);await tick()
        assert.deepEqual(ctx.offers.apiReferenceQuotes,[])
    }
})
test('registration renders separate reference, exact labels and attribution; pending submit stays enabled',async t=>{
    const {ctx,template,requests}=await fixture('../src/components/pocketbook/CardRegistration.vue')
    ctx.selectCatalogCard(card());assert.equal(requests.length,1);ready(requests[0]);await tick()
    const render=new Function('Vue',compile(template,{mode:'function'}).code)(Vue)
    const app=Vue.createSSRApp({render:()=>render({...ctx,themeKey:'pokemon',scanner:{},presentation:{},clueLabel:'확장팩'},[])})
    app.component('CardInfoFields',{render:()=>null})
    const html=await renderToString(app)
    assert.match(html,/Data by PokéWallet/);assert.match(html,/TCGplayer/);assert.match(html,/일반/);assert.match(html,/USD/);assert.match(html,/영문판/);assert.match(html,/12\.50/)
    assert.match(html,/<button type="submit" class="primary">바인더에 등록/)
    t.diagnostic(html.slice(html.indexOf('aria-label="외부 API 시장 참고가"'),html.indexOf('aria-label="외부 API 시장 참고가"')+1300))
})
test('detail renders meaningful terminal demand states separately from purchase availability',async()=>{
    for(const status of ['no_data','unsupported','rate_limited','unavailable','busy']){
        const {ctx,template,requests}=await fixture('../src/views/PocketbookView.vue')
        ctx.$axios.get=async()=>({data:{status:'available',totals:[],shippingUnknown:[],cashReferences:[],apiReferenceQuotes:[]}});await ctx.loadOffers();assert.equal(requests.length,1)
        requests[0].onUpdate({status,quotes:[]});requests[0].resolve();await tick()
        const market='<section class="gallery-market"'+template.split('<section class="gallery-market"')[1].split('<div class="gallery-danger">')[0].replace(/ v-if="selectedCard\?\.cardType !== 'photo'"/,'')
        const render=new Function('Vue',compile(market,{mode:'function'}).code)(Vue)
        const html=await renderToString(Vue.createSSRApp({render:()=>render({...ctx,auctionSales:[],currentQuote:null,quoteProviders:[],priceCheckedAt:null},[])}))
        assert.ok(html.includes(marketReferenceMessage({status})));assert.match(html,/구매 가능한 매물이 없습니다/)
    }
})
