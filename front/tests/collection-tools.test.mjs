import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const src = name => readFile(new URL('../src/'+name,import.meta.url),'utf8')
const uri = code => 'data:text/javascript;base64,'+Buffer.from(code).toString('base64')
const detail = uri(await src('lib/cardDetail.js'))
const aliases = uri(await src('lib/edition-aliases.js'))
const {editionAliases}=await import(aliases)
const {catalogKey,copiesFor,ownedSetProgress,cardLocations} = await import(uri((await src('lib/collectionTools.js')).replace('./cardDetail.js',detail).replace('./edition-aliases.js',aliases)))
const {readCollection,parseCollectionBackup,newBinder}=await import(uri(await src('lib/pocketbook.js')))
const id='tcgdex:ja:sv1-001', image='/api/cards/catalog/remote/'+encodeURIComponent(id)+'/image'
const physical = [{id:'photo',referenceImage:image,name:'별명'}, {id:'paper',catalogId:id,name:'별명2'}, {id:'en',catalogId:id.replace(':ja:',':en:'),name:'별명'}, {id:'manual',name:'별명'}]
const wish={id,language:'ja',name:'カード',setCode:'sv1',setName:'セット',number:'001',image,source:null}
const set={language:'ja',setCode:'sv1',setName:'セット'}
async function view(){
    const api=await import(uri(await src('lib/pocketbook.js')))
    const catalog=await import(uri(await src('lib/cardCatalog.js')))
    const script=(await src('views/PocketbookView.vue')).match(/<script>([\s\S]*?)<\/script>/)[1].replace(/^import[\s\S]*?from\s+['"][^'"]+['"]\s*/gm,'').replace('export default','const CollectionSprite = {}, CardInfoFields = {}, BinderShare = {}, BinderCover = {}, CardDetailPanel = {}, GymBadgePanel = {}, JourneyBackdrop = {}, CardShowcase = {}, ThemeArtwork = {}, GYM_ROAD = []; return')
    const deps={...api,...catalog,catalogKey,cardLocations,copiesFor,BinderEditor:{},CardRegistration:{},CardReferenceEditor:{},CollectionTracker:{}}
    const component=new Function(...Object.keys(deps),script)(...Object.values(deps))
    const b=newBinder()
    const ctx={...component.data(),binders:[b],activeBinderId:b.id,activeBinder:b,cards:[{id:'copy',catalogId:id,name:'별명',image:'my-photo',memo:'기억',prices:[{type:'marketPrice'}]}],selectedId:'copy'}
    b.pages[0][0]='copy'
    for(const [key,method] of Object.entries(component.methods))ctx[key]=method.bind(ctx)
    Object.defineProperty(ctx,'selectedCard',{get:()=>ctx.cards.find(c=>c.id===ctx.selectedId)})
    ctx.notify=()=>{};ctx.loadSelectedPrices=()=>{}
    return ctx
}
test('adding a copy leaves original photo, price values, and placements independent; quota failure rolls back selection',async()=>{
    const ctx=await view()
    globalThis.localStorage={setItem(){}}
    ctx.addCopy()
    assert.equal(ctx.cards.length,2)
    assert.notEqual(ctx.selectedId,'copy');assert.equal(ctx.cards[1].image,'my-photo')
    assert.notEqual(ctx.cards[0].prices,ctx.cards[1].prices)
    assert.equal(ctx.binders[0].pages[0][0],'copy');assert.deepEqual(cardLocations(ctx.selectedId,ctx.binders),[])
    const before=JSON.stringify([ctx.cards,ctx.selectedId,ctx.binders])
    globalThis.localStorage={setItem(){throw Error('quota')}}
    ctx.addCopy()
    assert.equal(JSON.stringify([ctx.cards,ctx.selectedId,ctx.binders]),before)
})
test('reference correction saves only on successful transaction; wishlist and tracked sets also roll back after quota failure',async()=>{
    const ctx=await view();let closed=0,raw
    ctx.$refs={referenceEditor:{finish(){closed++}}}
    const match={...wish,id:'tcgdex:en:sv1-002',language:'en',image:null}
    globalThis.localStorage={setItem(){throw Error('quota')}}
    ctx.applyCorrection({id:'copy',match})
    assert.equal(closed,0);assert.equal(ctx.selectedCard.catalogId,id)
    ctx.updateWishlist([wish]);ctx.updateTrackedSets([set])
    assert.deepEqual(ctx.wishlist,[]);assert.deepEqual(ctx.trackedSets,[])
    globalThis.localStorage={setItem(_key,value){raw=JSON.parse(value)}}
    ctx.applyCorrection({id:'copy',match});ctx.updateWishlist([wish]);ctx.updateTrackedSets([set])
    assert.equal(closed,1);assert.equal(ctx.selectedCard.catalogId,match.id);assert.equal(ctx.selectedCard.id,'copy')
    assert.equal(ctx.selectedCard.image,'my-photo');assert.equal(ctx.selectedCard.memo,'기억');assert.equal(ctx.binders[0].pages[0][0],'copy')
    assert.deepEqual(raw.wishlist,[wish]);assert.deepEqual(raw.trackedSets,[set])
})
test('manual copies share explicit ancestry after the original is removed; unrelated manual cards stay separate',async()=>{
    const ctx=await view(), source={id:'copy',name:'포토카드',image:'data:image/png;base64,AAAA',memo:'첫 장'}
    const other={...source,id:'unrelated'}
    ctx.cards=[source,other]
    let raw
    globalThis.localStorage={setItem(_key,value){raw=value}}
    ctx.addCopy();ctx.addCopy()
    const group=copiesFor(ctx.cards,source)
    assert.equal(group.length,3);assert.equal(new Set(group.map(card=>card.id)).size,3)
    assert.equal(group.every(card=>card.image===source.image && card.memo===source.memo),true)
    assert.equal(Object.hasOwn(source,'copyGroupId'),false)
    assert.deepEqual(copiesFor(ctx.cards,other),[other])
    assert.equal(ctx.binders[0].pages[0][0],'copy')
    const restored=parseCollectionBackup(raw)
    assert.equal(copiesFor(restored.cards,restored.cards[0]).length,3)
    ctx.cards=ctx.cards.filter(card=>card!==source);ctx.binders[0].pages[0][0]=null
    assert.deepEqual(copiesFor(ctx.cards,ctx.selectedCard),group.slice(1))
    const before=JSON.stringify([ctx.cards,ctx.binders,ctx.selectedId])
    globalThis.localStorage={setItem(){throw Error('quota')}}
    ctx.addCopy();assert.equal(JSON.stringify([ctx.cards,ctx.binders,ctx.selectedId]),before)
    for(const bad of [null,7,'','x'.repeat(201),'bad\nkey']){
        const invalid=JSON.parse(raw)
        invalid.cards[1].copyGroupId=bad
        const original=JSON.stringify(invalid)
        globalThis.localStorage={getItem:()=>original,setItem(){assert.fail('must preserve original')}}
        assert.throws(()=>parseCollectionBackup(original));assert.throws(()=>readCollection())
    }
})
test('copies use remote print identity; one sheet may occupy different binders without increasing owned count',()=>{
    assert.equal(catalogKey(physical[0]),id)
    assert.deepEqual(copiesFor(physical,physical[0]),physical.slice(0,2))
    assert.deepEqual(copiesFor(physical,physical[3]),[physical[3]])
    const binders=[{id:'a',name:'A',pages:[['photo']]},{id:'b',name:'B',pages:[[null,'photo']]}]
    assert.deepEqual(cardLocations('photo',binders).map(x=>[x.binderName,x.page,x.pocket]),[['A',1,1],['B',1,2]])
    const missing={...wish,id:'tcgdex:ja:sv1-002'}
    assert.deepEqual(ownedSetProgress(physical,[wish,wish,missing]),{owned:1,total:2,missing:[missing]})
})
test('legacy ID with control characters remains restorable after copying and reloading',async()=>{
    const ctx=await view(), id='a\nb', binder=newBinder()
    binder.pages[0][0]=id
    const backup=JSON.stringify({version:2,cards:[{id,name:'내 카드',memo:'첫 장'}],binders:[binder],activeBinderId:binder.id})
    const restored=parseCollectionBackup(backup)
    Object.assign(ctx,restored,{activeBinder:restored.binders[0],selectedId:id})
    globalThis.localStorage={setItem(){throw Error('quota')}}
    ctx.addCopy()
    assert.equal(ctx.cards.length,1);assert.equal(Object.hasOwn(ctx.cards[0],'copyGroupId'),false)
    let raw=backup
    globalThis.localStorage={setItem(_key,value){raw=value},getItem:()=>raw}
    ctx.addCopy()
    for(const saved of [readCollection(),parseCollectionBackup(raw)]){
        const [source,copy]=saved.cards
        assert.equal(source.id,id);assert.equal(source.memo,'첫 장');assert.equal(saved.binders[0].pages[0][0],id)
        assert.equal(copy.copyGroupId,source.copyGroupId);assert.deepEqual(copiesFor(saved.cards,copy),[source,copy])
    }
})
test('known numerical catalog IDs, historical image paths and verified Korean source keys identify one printing',async()=>{
    const official='pokemon-korea:ko:BS2024004001',tcg='tcgdex:ko:SV5K-001'
    const cards=[{id:'old',catalogId:1},{id:'legacy-image',image:'/api/cards/catalog/1/image?v=1'},{id:'newer',catalogId:tcg},{id:'official',catalogId:official}]
    const mirror={id:official+'m'},otherLanguages=['ja','en'].map(lang=>({id:tcg.replace(':ko:',':'+lang)}))
    const sameNameOnly={id:1,name:'동명 카드'}
    const snapshot=JSON.stringify(cards)
    assert.equal(catalogKey(cards[0]),catalogKey({id:official}))
    assert.deepEqual(copiesFor([...cards,mirror,...otherLanguages,sameNameOnly],cards[0]),cards)
    assert.deepEqual(ownedSetProgress(cards,[{id:tcg},{id:official},mirror]),{owned:1,total:2,missing:[mirror]})
    assert.equal(catalogKey(sameNameOnly),null)
    for(const n of ['090','091','092'])assert.notEqual(catalogKey({id:'tcgdex:ko:SV5K-'+n}),catalogKey({id:'pokemon-korea:ko:BS2024004'+n}))
    const ctx=await view()
    ctx.cards=cards;ctx.selectedId='old';globalThis.localStorage={setItem(){}}
    ctx.addCopy()
    assert.equal(ctx.cards.length,5);assert.equal(ctx.selectedCard.catalogId,1)
    assert.equal(JSON.stringify(ctx.cards.slice(0,4)),snapshot)
})
test('edition aliases match historical keys and only verified, unambiguous Korean printing mappings',async()=>{
    const manifest=async name=>JSON.parse(await readFile(new URL('../../backend/lib/'+name,import.meta.url),'utf8'))
    const expected=await manifest('legacy-catalog-keys.json')
    for(const card of await manifest('korean-reference-sources.json')){
        if(card.metadataFallback || (card.setCode==='SV5K' && ['090','091','092'].includes(card.number))) continue
        expected['tcgdex:ko:'+card.setCode+'-'+card.number]='pokemon-korea:ko:'+card.id
    }
    assert.deepEqual(editionAliases,expected)
})
test('legacy backups default to empty tracker arrays; optional metadata round-trips and malformed fields block recovery',()=>{
    const b=newBinder(), base={version:2,cards:[],binders:[b],activeBinderId:b.id}
    const decode=extra=>parseCollectionBackup(JSON.stringify({...base,...extra}))
    assert.deepEqual(decode({}).wishlist,[]);assert.deepEqual(decode({}).trackedSets,[])
    const good=decode({wishlist:[wish],trackedSets:[set]})
    assert.deepEqual(good.wishlist,[wish]);assert.deepEqual(good.trackedSets,[set])
    for(const extra of [{wishlist:null},{trackedSets:[{...set,cards:[]}]},{trackedSets:[{...set,setCode:'A'.repeat(41)}]},{wishlist:[{...wish,setCode:'세트'}]},{wishlist:[{...wish,language:'en'}]},{wishlist:[{...wish,image:'javascript:bad'}]},{wishlist:[{...wish,source:'data:text/html,bad'}]},{wishlist:[wish,wish]},{trackedSets:Array(21).fill(set)}]){
        const original=JSON.stringify({...base,...extra});let writes=0
        globalThis.localStorage={getItem:()=>original,setItem:()=>writes++}
        assert.throws(()=>decode(extra));assert.throws(()=>readCollection());assert.equal(writes,0)
    }
})
