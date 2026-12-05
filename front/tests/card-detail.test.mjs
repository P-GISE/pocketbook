import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {parse,compileTemplate}=require('@vue/compiler-sfc')
const source=await readFile(new URL('../src/lib/cardDetail.js',import.meta.url),'utf8')
const {catalogIdFor,preferredPrice,priceKey}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
const pocketbookSource=await readFile(new URL('../src/lib/pocketbook.js',import.meta.url),'utf8')
const {BOOKMARK_COLORS}=await import(`data:text/javascript;base64,${Buffer.from(pocketbookSource).toString('base64')}`)
const parsed=parse(await readFile(new URL('../src/views/PocketbookView.vue',import.meta.url),'utf8'))
const script=`const BOOKMARK_COLORS=${JSON.stringify(BOOKMARK_COLORS)};\n`+parsed.descriptor.script.content.replace(/^import[\s\S]*?from ['"][^'"]+['"]\r?$/gm,'').replace('export default','const CollectionSprite = {}, CardInfoFields = {}, BinderShare = {}, BinderCover = {}, CardDetailPanel = {}, GymBadgePanel = {}, CardShowcase = {}, JourneyBackdrop = {}, ThemeArtwork = {}, GYM_ROAD = []; return')
test('price lookup uses stored catalog identity, never guessing by a user-edited name',()=>{
    assert.equal(catalogIdFor({catalogId:4,name:'내 리자몽'}),'4')
    assert.equal(catalogIdFor({image:'/api/cards/catalog/4/image?v=hash'}),'4')
    assert.equal(catalogIdFor({name:'Charizard',image:'data:image/jpeg;base64,abc'}),null)
    const quotes=[{variant:'unspecified',type:'trend'},{variant:'holo',type:'trend'}]
    assert.equal(preferredPrice(quotes,'holo'),quotes[1])
})
test('detail component compiles with saved metadata, keyboard-accessible zoom and no fake prices',()=>{
    assert.deepEqual(parsed.errors,[])
    assert.deepEqual(compileTemplate({source:parsed.descriptor.template.content,filename:'PocketbookView.vue',id:'test'}).errors,[])
    assert.match(parsed.descriptor.template.content,/selectedCard.person/)
    assert.match(parsed.descriptor.template.content,/selectedCard.clue/)
    assert.match(parsed.descriptor.template.content,/selectedCard.memo/)
    assert.match(parsed.descriptor.template.content,/<CardDetailPanel[^>]*@open-detail="openImageZoom"/)
    assert.ok(!parsed.descriptor.template.content.includes('currency(selectedCard.price)'))
})
test('prices use the encoded provider identity for API cards and numeric identity for older binders',async()=>{
    const component=new Function('preferredPrice','priceKey','CardReferenceEditor','CollectionTracker','BinderEditor','CardRegistration','coverStyle',script)(preferredPrice,priceKey,{},{},{},{},()=>{})
    for(const id of ['tcgdex:ja:SV1a-004','pokemon-korea:ko:BS2023002004','618']){
        const segment=id==='618'?id:'remote/'+encodeURIComponent(id)
        assert.equal(catalogIdFor({catalogId:id}),id)
        assert.equal(catalogIdFor({sourceImage:'/api/cards/catalog/'+segment+'/image?size=small'}),id)
        let path
        const ctx={...component.data(),selectedId:'mine',selectedCatalogId:id,$axios:{get:async url=>{path=url;return {data:{prices:[]}}}}}
        await component.methods.loadSelectedPrices.call(ctx)
        assert.equal(path,'/cards/catalog/'+segment+'/prices')
    }
    assert.equal(catalogIdFor({catalogId:'tcgdex:ja:../../elsewhere'}),null)
    assert.equal(catalogIdFor({image:'/api/cards/catalog/remote/%GG/image'}),null)
})
test('a slow previous-card price response cannot overwrite the newly selected card',async()=>{
    const component=new Function('preferredPrice','priceKey','CardReferenceEditor','CollectionTracker','BinderEditor','CardRegistration','coverStyle',script)(preferredPrice,priceKey,{},{},{},{},()=>{})
    const pending=[]
    const ctx={...component.data(),selectedId:'owned4',selectedCatalogId:'4',$axios:{get:()=>new Promise(resolve=>pending.push(resolve))}}
    for(const [key,fn] of Object.entries(component.methods))ctx[key]=fn.bind(ctx)
    const first=ctx.loadSelectedPrices()
    ctx.selectedId='owned2';ctx.selectedCatalogId='2'
    const second=ctx.loadSelectedPrices()
    const quote={provider:'cardmarket',variant:'holo',type:'trend',currency:'EUR',amount:10}
    pending[1]({data:{prices:[quote],checkedAt:'2026-10-21T00:00:00Z'}})
    await second
    pending[0]({data:{prices:[{...quote,amount:100}]}})
    await first
    assert.equal(ctx.livePrices[0].amount,10)
    assert.equal(ctx.priceBusy,false)
})

test('a failed refresh keeps the stored price and clearly reports that it is cached',async()=>{
    const component=new Function('preferredPrice','priceKey','CardReferenceEditor','CollectionTracker','BinderEditor','CardRegistration','coverStyle',script)(preferredPrice,priceKey,{},{},{},{},()=>{})
    const quote={provider:'cardmarket',variant:'holo',type:'trend',currency:'EUR',amount:10}
    const ctx={...component.data(),selectedId:'owned4',selectedCatalogId:'4',livePrices:[quote],$axios:{get:async()=>{throw Error('offline')}}}
    for(const [key,fn] of Object.entries(component.methods))ctx[key]=fn.bind(ctx)
    await ctx.loadSelectedPrices(true)
    assert.equal(ctx.livePrices[0],quote)
    assert.match(ctx.priceMessage,/저장된 가격/)
    assert.equal(ctx.priceBusy,false)
})

test('unsupported pricing stops polling until card selection changes and distinguishes empty/cache responses',async()=>{
    const component=new Function('preferredPrice','priceKey','CardReferenceEditor','CollectionTracker','BinderEditor','CardRegistration','coverStyle',script)(preferredPrice,priceKey,{},{},{},{},()=>{})
    let calls=0,response={prices:[],status:'unsupported_source',checkedAt:'2026-11-04T00:00:00Z'}
    const ctx={...component.data(),selectedId:'ko',selectedCatalogId:'pokemon-korea:ko:BS2023002004',$refs:{},$axios:{get:async()=>{calls++;return {data:response}}}}
    for(const [key,fn] of Object.entries(component.methods))ctx[key]=fn.bind(ctx)
    await ctx.loadSelectedPrices();await ctx.loadSelectedPrices()
    assert.equal(calls,1);assert.match(ctx.priceMessage,/한국 공식.*제공하지/)
    ctx.selectedId='en';ctx.selectedCatalogId='tcgdex:en:base1-4'
    response={prices:[],status:'no_data'}
    await ctx.loadSelectedPrices();assert.equal(calls,2);assert.match(ctx.priceMessage,/가격 정보가 없/)
    response={prices:[{provider:'cardmarket',variant:'unspecified',type:'trend',currency:'EUR',amount:1}],status:'live',cached:true}
    await ctx.loadSelectedPrices();assert.match(ctx.priceMessage,/캐시/)
    assert.match(parsed.descriptor.template.content,/언어.*상태/)
    assert.match(parsed.descriptor.template.content,/원화.*일본 내수/)
    for(const type of ['lowPrice','midPrice','highPrice','directLowPrice'])assert.notEqual(ctx.priceTypeLabel(type),type)
})

test('overlapping timer ticks do not invalidate an in-flight price response',async()=>{
    const component=new Function('preferredPrice','priceKey','CardReferenceEditor','CollectionTracker','BinderEditor','CardRegistration','coverStyle',script)(preferredPrice,priceKey,{},{},{},{},()=>{})
    let finish,calls=0
    const ctx={...component.data(),selectedId:'en',selectedCatalogId:'tcgdex:en:base1-4',$axios:{get:()=>{calls++;return new Promise(resolve=>{finish=resolve})}}}
    const first=component.methods.loadSelectedPrices.call(ctx)
    await component.methods.loadSelectedPrices.call(ctx)
    assert.equal(calls,1)
    finish({data:{prices:[],status:'no_data'}});await first
    assert.equal(ctx.priceBusy,false)
})

test('detail window shows both price sections and edits card info inline',()=>{
    const template=parsed.descriptor.template.content
    assert.match(template,/detail-fields detail-summary/)
    assert.match(template,/국내 시세/)
    assert.match(template,/saveDetailEdit/)
    assert.doesNotMatch(template,/국내에서 찾아보기/)
})
test('changing the short price selectors preserves the chosen provider and metric when available',()=>{
    const component=new Function('preferredPrice','priceKey','CardReferenceEditor','CollectionTracker','BinderEditor','CardRegistration','coverStyle',script)(preferredPrice,priceKey,{},{},{},{},()=>{})
    const quotes=[{provider:'cardmarket',variant:'holo',type:'trend',currency:'EUR'},{provider:'cardmarket',variant:'normal',type:'trend',currency:'EUR'},{provider:'cardmarket',variant:'normal',type:'avg7',currency:'EUR'}]
    const ctx={livePrices:quotes,currentQuote:quotes[0],selectedPriceKey:''}
    component.methods.selectQuote.call(ctx,'variant','normal')
    assert.equal(ctx.selectedPriceKey,priceKey(quotes[1]))
    ctx.currentQuote=quotes[1]
    component.methods.selectQuote.call(ctx,'type','avg7')
    assert.equal(ctx.selectedPriceKey,priceKey(quotes[2]))
})

test('page turns keep the old spread until completion, ignore repeated clicks and preserve page order',()=>{
    const component=new Function('preferredPrice','priceKey','CardReferenceEditor','CollectionTracker','BinderEditor','CardRegistration','coverStyle',script)(preferredPrice,priceKey,{},{},{},{},()=>{})
    const binder={id:'b1',spread:0,pages:Array.from({length:6},(_,i)=>['page-'+i])}
    const ctx={...component.data(),activeBinder:binder,endDrag(){},transaction(fn){fn()}}
    ctx.sheetsAt=component.methods.sheetsAt.bind(ctx)
    Object.defineProperty(ctx,'visibleSheets',{get:()=>component.computed.visibleSheets.call(ctx)})
    for(const name of ['turnPage','finishPageTurn','cancelPageTurn'])ctx[name]=component.methods[name].bind(ctx)
    ctx.turnPage(-1);assert.equal(ctx.pageTurn,null)
    assert.equal(ctx.visibleSheets[1].kind,'cover')
    ctx.turnPage(1)
    assert.equal(component.computed.turnFaces.call(ctx)[0].kind,'cover')
    ctx.finishPageTurn();assert.equal(ctx.bookPosition,0)
    ctx.turnPage(1);assert.equal(binder.spread,0)
    assert.deepEqual(component.computed.visiblePages.call(ctx),[binder.pages[0],binder.pages[3]])
    assert.deepEqual(component.computed.turnFaces.call(ctx).map(f=>f.cards),[binder.pages[1],binder.pages[2]])
    ctx.turnPage(1);assert.equal(ctx.pageTurn.to,1)
    ctx.finishPageTurn();assert.equal(binder.spread,1);assert.equal(ctx.pageTurn,null)
    ctx.turnPage(-1)
    assert.deepEqual(component.computed.turnFaces.call(ctx).map(f=>f.cards),[binder.pages[2],binder.pages[1]])
    ctx.cancelPageTurn();assert.equal(binder.spread,1)
    ctx.bookPosition=2;binder.spread=2
    ctx.turnPage(1)
    assert.equal(component.computed.turnFaces.call(ctx)[1].back,true)
    ctx.finishPageTurn();assert.equal(ctx.bookPosition,3)
    ctx.turnPage(1);assert.equal(ctx.pageTurn,null)
    ctx.turnPage(-1);ctx.finishPageTurn();assert.equal(ctx.bookPosition,2)
})

test('cover turns mount a stable first frame before reactively starting motion, and cancelled frames cannot restart',()=>{
    const {reactive,computed}=require('vue')
    const component=new Function('preferredPrice','priceKey','CardReferenceEditor','CollectionTracker','BinderEditor','CardRegistration','coverStyle',script)(preferredPrice,priceKey,{},{},{},{},()=>{})
    const frames=[],oldFrame=globalThis.requestAnimationFrame,oldCancel=globalThis.cancelAnimationFrame
    globalThis.requestAnimationFrame=fn=>{frames.push(fn);return frames.length}
    globalThis.cancelAnimationFrame=()=>{}
    const ctx=reactive({...component.data(),activeBinder:{id:'book',spread:0,pages:Array.from({length:6},()=>[])},$nextTick:fn=>fn(),endDrag(){},transaction(fn){fn()}})
    for(const name of ['turnPage','finishPageTurn','cancelPageTurn'])ctx[name]=component.methods[name].bind(ctx)
    try{
        ctx.turnPage(1)
        const started=computed(()=>ctx.pageTurn?.started)
        assert.equal(started.value,false);assert.equal(ctx.bookPosition,-1)
        frames.shift()();assert.equal(started.value,false)
        frames.shift()();assert.equal(started.value,true)
        ctx.finishPageTurn();assert.equal(ctx.bookPosition,0)
        ctx.turnPage(1);ctx.cancelPageTurn()
        frames.shift()();frames.shift()()
        assert.equal(ctx.pageTurn,null);assert.equal(ctx.bookPosition,0)
    }finally{ctx.cancelPageTurn();globalThis.requestAnimationFrame=oldFrame;globalThis.cancelAnimationFrame=oldCancel}
})

test('dragging uses only the card image, holds the viewport and releases scroll handlers on end',()=>{
    const component=new Function('preferredPrice','priceKey','CardReferenceEditor','CollectionTracker','BinderEditor','CardRegistration','coverStyle',script)(preferredPrice,priceKey,{},{},{},{},()=>{})
    const previous=globalThis.window,listeners=new Map()
    const fakeWindow={scrollX:0,scrollY:180,addEventListener(name,fn){listeners.set(name,fn)},removeEventListener(name){listeners.delete(name)},scrollTo({left,top}){this.scrollX=left;this.scrollY=top}}
    globalThis.window=fakeWindow
    const ctx={...component.data()}
    ctx.endDrag=component.methods.endDrag.bind(ctx)
    const image={getBoundingClientRect:()=>({left:10,top:20,width:100,height:140})}
    let dragImage
    try{
        component.methods.startDrag.call(ctx,{stopPropagation(){},currentTarget:{querySelector:()=>image},clientX:35,clientY:60,dataTransfer:{setData(){},setDragImage(...args){dragImage=args}}},{id:'owned',p:0,i:0})
        assert.deepEqual(dragImage,[image,25,40])
        fakeWindow.scrollY=240;listeners.get('scroll')()
        assert.equal(fakeWindow.scrollY,180)
        ctx.endDrag();assert.equal(ctx.drag,null);assert.equal(listeners.size,0)
    }finally{ctx.endDrag();globalThis.window=previous}
})

test('card gallery effects are opt in, mouse only, reset on exit and respect reduced motion',async()=>{
    const parsedShowcase=parse(await readFile(new URL('../src/components/pocketbook/CardShowcase.vue',import.meta.url),'utf8'))
    assert.deepEqual(compileTemplate({source:parsedShowcase.descriptor.template.content,filename:'CardShowcase.vue',id:'test'}).errors,[])
    const script=parsedShowcase.descriptor.scriptSetup.content.replace(/^import .*$/gm,'')
    let motion=true
    const component=new Function('ref','onBeforeUnmount','defineProps','matchMedia',script+';return {effects,light,reflect,reset,viewer,openViewer,closeBackdrop}')(
        value=>({value}),()=>{},()=>{},()=>({matches:motion}))
    const event={pointerType:'mouse',clientX:100,clientY:0,currentTarget:{getBoundingClientRect:()=>({left:0,top:0,width:100,height:100})}}
    component.reflect(event)
    assert.deepEqual(component.light.value,{})
    component.effects.value=true
    component.reflect(event)
    assert.equal(component.light.value['--tilt-x'],'2.5deg')
    assert.equal(component.light.value['--tilt-y'],'2.5deg')
    component.reset()
    component.reflect({...event,pointerType:'touch'})
    assert.deepEqual(component.light.value,{})
    motion=false
    component.reflect(event)
    assert.deepEqual(component.light.value,{})
    let opened=false,closed=false
    component.viewer.value={showModal:()=>{opened=true},close:()=>{closed=true}}
    component.light.value={'--tilt-x':'2deg'}
    component.openViewer()
    assert.equal(opened,true)
    assert.deepEqual(component.light.value,{})
    component.closeBackdrop({target:{}})
    assert.equal(closed,false)
    component.closeBackdrop({target:component.viewer.value})
    assert.equal(closed,true)
})

test('gallery deletion uses existing confirmation and transaction and clears only that card placements',()=>{
    const component=new Function('preferredPrice','priceKey','CardReferenceEditor','CollectionTracker','BinderEditor','CardRegistration','coverStyle',script)(preferredPrice,priceKey,{},{},{},{},()=>{})
    const originalConfirm=globalThis.confirm
    const first={id:'owned-first',name:'삭제 테스트'},other={id:'other',name:'보존 테스트'}
    let closed=0
    const ctx={cards:[first,other],selectedCard:first,selectedId:first.id,binders:[{pages:[[first.id,other.id],[null,first.id]]}],transaction:fn=>{fn();return true},endDrag:()=>{},notify:()=>{},$refs:{imageZoom:{close:()=>{closed++}}}}
    try{
        globalThis.confirm=()=>false
        component.methods.deleteCard.call(ctx)
        assert.deepEqual(ctx.cards,[first,other])
        assert.equal(closed,0)
        globalThis.confirm=()=>true
        component.methods.deleteCard.call(ctx)
        assert.deepEqual(ctx.cards,[other])
        assert.deepEqual(ctx.binders[0].pages,[[null,other.id],[null,null]])
        assert.equal(ctx.selectedId,other.id)
        assert.equal(closed,1)
    }finally{globalThis.confirm=originalConfirm}
})
