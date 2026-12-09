import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)

const librarySource=await readFile(new URL('../src/lib/pocketbook.js',import.meta.url),'utf8')
const {readCollection,newBinder,STORAGE_KEY,coverStyle,parseCollectionBackup,MAX_BACKUP_BYTES,BOOKMARK_COLORS}=await import(`data:text/javascript;base64,${Buffer.from(librarySource).toString('base64')}`)
const detailSource=await readFile(new URL('../src/lib/cardDetail.js',import.meta.url),'utf8')
const {priceKey,preferredPrice}=await import(`data:text/javascript;base64,${Buffer.from(detailSource).toString('base64')}`)
const syncSource=await readFile(new URL('../src/lib/collection-sync.js',import.meta.url),'utf8')
const {materializeCollectionImages,collectionBackupMetadata,restoreCollectionImages}=await import('data:text/javascript;base64,'+Buffer.from(syncSource).toString('base64'))
const viewSource=await readFile(new URL('../src/views/PocketbookView.vue',import.meta.url),'utf8')
const script=`const BOOKMARK_COLORS=${JSON.stringify(BOOKMARK_COLORS)};\n`+viewSource.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/^import[\s\S]*?from\s+['"][^'"]+['"]\s*/gm,'').replace('export default','const CollectionSprite = {}, CardInfoFields = {}, BinderShare = {}, BinderCover = {}, CardDetailPanel = {}, GymBadgePanel = {}, JourneyBackdrop = {}, CardShowcase = {}, ThemeArtwork = {}, GYM_ROAD = []; return')

function view(){
    const component=new Function('readCollection','newBinder','STORAGE_KEY','coverStyle','CardReferenceEditor','CollectionTracker','BinderEditor','CardRegistration','setInterval','parseCollectionBackup','MAX_BACKUP_BYTES','priceKey','preferredPrice','accountState','materializeCollectionImages','collectionBackupMetadata','restoreCollectionImages',script)(readCollection,newBinder,STORAGE_KEY,coverStyle,{}, {},{}, {},()=>1,parseCollectionBackup,MAX_BACKUP_BYTES,priceKey,preferredPrice,{user:{id:'backup-owner'}},materializeCollectionImages,collectionBackupMetadata,restoreCollectionImages)
    const ctx={...component.data(),notices:[],$nextTick:async()=>{},$refs:{}}
    for(const [name,method] of Object.entries(component.methods))ctx[name]=method.bind(ctx)
    Object.defineProperty(ctx,'activeBinder',{get:()=>component.computed.activeBinder.call(ctx)})
    ctx.notify=message=>ctx.notices.push(message)
    return {component,ctx}
}

test('existing malformed collection data is distinct from an absent collection',()=>{
    for(const raw of ['{','null','{"cards":{}}','{"cards":[],"binders":{}}','{"cards":[null]}']){
        let writes=0
        globalThis.localStorage={getItem:()=>raw,setItem:()=>writes++}
        assert.throws(()=>readCollection(),/컬렉션/)
        assert.equal(writes,0)
    }
    globalThis.localStorage={getItem:()=>{throw Error('storage denied')}}
    assert.throws(()=>readCollection(),/컬렉션/)
})

test('mounting with damaged or unreadable storage preserves the original and blocks later saves',async()=>{
    globalThis.document={title:'',hidden:false}
    for(const denied of [false,true]){
        const original='{damaged collection';let raw=original,writes=0
        globalThis.localStorage={getItem:()=>{if(denied)throw Error('storage denied');return raw},setItem:(_key,value)=>{raw=value;writes++}}
        const {component,ctx}=view()
        await component.mounted.call(ctx)
        assert.equal(ctx.loading,false);assert.ok(ctx.activeBinder);assert.match(ctx.storageError,/기존.*보존/)
        assert.equal(ctx.save(),false)
        assert.equal(ctx.transaction(()=>ctx.cards.push({id:'new',name:'new'})),false)
        assert.equal(ctx.cards.length,0);assert.equal(writes,0);assert.equal(raw,original)
    }
    assert.match(viewSource,/role="alert"[\s\S]*?storageError|storageError[\s\S]*?role="alert"/)
})

test('damaged binder pages preserve original storage and block saves',async()=>{
    globalThis.document={title:'',hidden:false}
    for(const pages of ['string',['owned']]){
        for(const legacy of [false,true]){
            const original=JSON.stringify(legacy ? {cards:[{id:'owned'}],pages} : {cards:[{id:'owned'}],binders:[{id:'binder',pages}]})
            let raw=original,writes=0
            globalThis.localStorage={getItem:()=>raw,setItem:(_key,value)=>{raw=value;writes++}}
            assert.throws(()=>readCollection(),/컬렉션/)
            const {component,ctx}=view();await component.mounted.call(ctx)
            assert.match(ctx.storageError,/기존.*보존/)
            assert.equal(ctx.save(),false);assert.equal(writes,0);assert.equal(raw,original)
        }
    }
    globalThis.localStorage={getItem:()=>JSON.stringify({cards:[{id:'owned'}]})}
    assert.equal(readCollection().cards[0].id,'owned')
})

test('actual collection action bindings enable normal storage and disable damaged storage',async()=>{
    const previousDocument=globalThis.document
    delete globalThis.document
    let Vue,compile,renderToString
    try {
        Vue=require('vue');({compile}=require('@vue/compiler-dom'));({renderToString}=require('@vue/server-renderer'))
    } finally {
        if(previousDocument!==undefined)globalThis.document=previousDocument
    }
    for(const id of ['addBinder','upload']){
        const openingTag=viewSource.match(new RegExp('<button\\b[^>]*\\bid="'+id+'"[^>]*>'))?.[0]
        assert.ok(openingTag,`Missing ${id} action`)
        const render=new Function('Vue',compile(openingTag+'</button>',{mode:'function',prefixIdentifiers:true}).code)(Vue)
        for(const storageError of ['', '기존 데이터 복구 필요']){
            const html=await renderToString(Vue.createSSRApp({data:()=>({storageError}),render}))
            assert.equal(/\sdisabled(?:[\s=>])/.test(html),Boolean(storageError),`${id}: ${html}`)
        }
    }
})

test('only genuinely absent storage initializes and saves an empty collection',async()=>{
    globalThis.document={title:'',hidden:false}
    let raw=null,writes=0
    globalThis.localStorage={getItem:()=>raw,setItem:(key,value)=>{assert.equal(key,STORAGE_KEY);raw=value;writes++}}
    const {component,ctx}=view();await component.mounted.call(ctx)
    assert.equal(writes,1);assert.equal(ctx.storageError,'');assert.deepEqual(JSON.parse(raw).cards,[])
    assert.equal(JSON.parse(raw).binders.length,1)
})

test('storage quota failure preserves saved data and rolls back a new registration',async()=>{
    globalThis.document={title:'',hidden:false}
    const binder=newBinder(),original=JSON.stringify({cards:[{id:'owned',name:'kept'}],binders:[binder],activeBinderId:binder.id})
    let raw=original
    globalThis.localStorage={getItem:()=>raw,setItem:()=>{throw Error('QuotaExceededError')}}
    const {component,ctx}=view();await component.mounted.call(ctx)
    assert.equal(ctx.transaction(()=>ctx.cards.push({id:'new',name:'unsaved'})),false)
    assert.equal(raw,original);assert.deepEqual(ctx.cards,[{id:'owned',name:'kept'}]);assert.match(ctx.notices.at(-1),/저장/)
})

function backupFixture() {
    const binder = newBinder('복원할 바인더', '2,2')
    binder.pages[0][0] = 'photo'
    const image = 'data:image/jpeg;base64,/9j/AA=='
    return {version:2, cards:[{id:'photo',name:'나오하',image,scannedImage:image,originalImage:image,referenceImage:'/api/cards/catalog/remote/pokemon-korea%3Ako%3ABS2023002004/image',memo:'내 사진'}], binders:[binder], activeBinderId:binder.id}
}
function backupEvent(raw) { return {target:{value:'backup.json',files:[{size:new Blob([raw]).size,text:async()=>raw}]}} }

test('current backup round trips photos, references, pages and theme without writes',()=>{
    const value = backupFixture(), raw = JSON.stringify(value)
    let writes = 0
    globalThis.localStorage={getItem:()=>null,setItem:()=>writes++}
    const result = parseCollectionBackup(raw)
    assert.deepEqual(result.cards,value.cards)
    assert.deepEqual(result.binders,value.binders)
    assert.equal(result.activeBinderId,value.activeBinderId)
    assert.equal(writes,0)
})

test('backup rejects malformed, unsupported, duplicate, dangling and unsafe inputs',()=>{
    for (const raw of ['{','null','[]',JSON.stringify({...backupFixture(),version:3})]) assert.throws(()=>parseCollectionBackup(raw),/백업/)
    const mutations = [
        v=>v.cards.push({...v.cards[0]}),
        v=>v.binders.push({...v.binders[0]}),
        v=>{v.binders[0].pages[0][0]='missing'},
        v=>{v.activeBinderId='missing'},
        v=>{v.cards[0].name=null},
        v=>{v.cards[0].source='javascript:alert(1)'},
        v=>{v.cards[0].prices=[{amount:1,currency:'USD',provider:'tcgplayer',variant:'normal',type:'marketPrice',purchaseUrl:'javascript:alert(1)'}]},
        v=>{v.cards[0].prices=[{amount:1,currency:'bad-currency'}]},
        v=>{v.cards[0].image='javascript:alert(1)'},
        v=>{v.cards[0].originalImage='data:image/svg+xml;base64,AAAA'},
        v=>{v.cards[0].referenceImage='//evil.example/image'},
        v=>{v.cards[0].sourceImage='/\\evil.example/image'},
        v=>{v.binders[0].pages[0]=[]},
        v=>{v.binders[0].spread=99},
        v=>{v.binders[0].theme.imageLayers=[{src:'file:///private/photo'}]}
    ]
    for (const mutate of mutations) { const value=backupFixture();mutate(value);assert.throws(()=>parseCollectionBackup(JSON.stringify(value)),/백업/) }
    assert.throws(()=>parseCollectionBackup(' '.repeat(MAX_BACKUP_BYTES+1)),/백업/)
})

test('restore cancellation, invalid data and quota failure preserve saved and visible data',async()=>{
    for (const mode of ['cancel','invalid','quota','changed']) {
        const original = JSON.stringify(backupFixture());let raw=original,writes=0,confirmed=0
        globalThis.localStorage={getItem:()=>raw,setItem:(_key,value)=>{writes++;if(mode==='quota')throw Object.assign(Error('quota'),{name:'QuotaExceededError'});raw=value}}
        globalThis.confirm=()=>{confirmed++;if(mode==='changed')raw='other tab data';return mode!=='cancel'}
        const {component,ctx}=view();globalThis.document={title:'',hidden:false};await component.mounted.call(ctx);writes=0
        const savedRaw=raw
        ctx.priceJob=10;ctx.livePrices=[{amount:99}];ctx.priceMessage='kept'
        const before=JSON.stringify({cards:ctx.cards,binders:ctx.binders,activeBinderId:ctx.activeBinderId,priceJob:ctx.priceJob,livePrices:ctx.livePrices,priceMessage:ctx.priceMessage})
        await ctx.restoreCollection(backupEvent(mode==='invalid'?'{':original))
        assert.equal(writes,mode==='quota'?1:0)
        assert.equal(raw,mode==='changed'?'other tab data':savedRaw)
        assert.equal(JSON.stringify({cards:ctx.cards,binders:ctx.binders,activeBinderId:ctx.activeBinderId,priceJob:ctx.priceJob,livePrices:ctx.livePrices,priceMessage:ctx.priceMessage}),before)
        assert.equal(ctx.backupBusy,false)
        assert.equal(confirmed,mode==='invalid'?0:1)
    }
})

test('oversized file is rejected before reading and selecting no file is a no-op',async()=>{
    let reads=0,writes=0
    globalThis.localStorage={getItem:()=>'{damaged',setItem:()=>writes++}
    const {ctx}=view()
    await ctx.restoreCollection({target:{value:'large.json',files:[{size:MAX_BACKUP_BYTES+1,text:async()=>{reads++;return ''}}]}})
    await ctx.restoreCollection({target:{value:'',files:[]}})
    assert.equal(reads,0);assert.equal(writes,0);assert.match(ctx.notices[0],/150MB/)
})

test('damaged storage can restore a valid backup atomically and repeat without duplication',async()=>{
    globalThis.document={title:'',hidden:false}
    let raw='{damaged',writes=0
    globalThis.localStorage={getItem:()=>raw,setItem:(key,value)=>{assert.equal(key,STORAGE_KEY);raw=value;writes++}}
    const {component,ctx}=view();await component.mounted.call(ctx)
    assert.ok(ctx.storageError)
    const value=backupFixture(),backup=JSON.stringify(value)
    globalThis.confirm=message=>{assert.match(message,/바인더 1개 · 카드 1장/);assert.match(message,/전체가 교체/);return true}
    await ctx.restoreCollection(backupEvent(backup))
    assert.equal(raw,backup);assert.equal(writes,1);assert.equal(ctx.storageError,'')
    assert.deepEqual(ctx.cards,value.cards);assert.deepEqual(ctx.binders,value.binders);assert.equal(ctx.selectedId,'photo')
    await ctx.restoreCollection(backupEvent(backup))
    assert.equal(writes,2);assert.equal(ctx.cards.length,1);assert.equal(ctx.binders.length,1)
})

test('export preserves the exact stored original even when damaged',()=>{
    const create=URL.createObjectURL,revoke=URL.revokeObjectURL,previousSetTimeout=globalThis.setTimeout
    let blob,clicked=false,revoked=false
    const link={click:()=>{clicked=true}}
    try {
        URL.createObjectURL=value=>{blob=value;return 'blob:backup-test'}
        URL.revokeObjectURL=value=>{assert.equal(value,'blob:backup-test');revoked=true}
        globalThis.setTimeout=fn=>{fn();return 1}
        globalThis.document={createElement:tag=>{assert.equal(tag,'a');return link}}
        globalThis.localStorage={getItem:()=>'{damaged collection'}
        const {ctx}=view();ctx.storageError='손상';ctx.exportCollection()
        assert.ok(clicked);assert.ok(revoked);assert.match(link.download,/^pocketbook-backup-.*\.json$/)
        assert.match(ctx.notices[0],/원문/)
        return blob.text().then(raw=>assert.equal(raw,'{damaged collection'))
    } finally {URL.createObjectURL=create;URL.revokeObjectURL=revoke;globalThis.setTimeout=previousSetTimeout}
})


test('large bounded backups parse in linear time and keep typed pocket references', {timeout:10000},()=>{
    const value=backupFixture()
    value.cards=Array.from({length:25000},(_,i)=>({id:'card-'+i,name:'Card '+i}))
    value.binders=Array.from({length:100},(_,i)=>{
        const binder=newBinder('Binder '+i)
        binder.pages=Array.from({length:60},()=>Array(9).fill(null))
        binder.pages[59][8]='card-24999'
        return binder
    })
    value.activeBinderId=value.binders[0].id
    const raw=JSON.stringify(value)
    assert.ok(new Blob([raw]).size<MAX_BACKUP_BYTES)
    const started=performance.now(),parsed=parseCollectionBackup(raw)
    assert.equal(parsed.binders.length,100)
    assert.equal(parsed.binders[99].pages[59][8],'card-24999')
    assert.equal(parsed.binders[99].pages[0][0],null)
    assert.ok(performance.now()-started<5000,'Large valid backup must not scan all cards for every slot')
    const binder=newBinder()
    binder.pages[0][0]=7;binder.pages[0][1]='7'
    globalThis.localStorage={getItem:()=>JSON.stringify({cards:[{id:7}],binders:[binder]})}
    assert.deepEqual(readCollection().binders[0].pages[0].slice(0,2),[7,null])
})

test('same-id restore refreshes its new catalog and ignores an older pending quote',async()=>{
    const value=backupFixture();value.cards[0].catalogId='new-catalog'
    const savedQuote={amount:20,currency:'USD',provider:'tcgplayer',variant:'normal',type:'marketPrice'}
    value.cards[0].prices=[savedQuote]
    let raw=JSON.stringify({...value,cards:[{...value.cards[0],catalogId:'old-catalog'}]})
    globalThis.localStorage={getItem:()=>raw,setItem:(_key,value)=>{raw=value}}
    globalThis.confirm=()=>true
    const {ctx}=view();ctx.cards=JSON.parse(raw).cards;ctx.selectedId='photo';ctx.livePrices=[{amount:999}];ctx.selectedPriceKey='old';ctx.priceStale=true;ctx.priceCheckedAt='old';ctx.priceMessage='old'
    Object.defineProperty(ctx,'selectedCatalogId',{get:()=>ctx.cards.find(card=>card.id===ctx.selectedId)?.catalogId})
    const calls=[];let oldResolve,newResolve
    ctx.$axios={get:url=>{calls.push(url);return new Promise(resolve=>{if(calls.length===1)oldResolve=resolve;else newResolve=resolve})}}
    const oldRequest=ctx.loadSelectedPrices()
    await ctx.restoreCollection(backupEvent(JSON.stringify(value)))
    assert.deepEqual(calls,['/cards/catalog/remote/old-catalog/prices','/cards/catalog/remote/new-catalog/prices'])
    assert.deepEqual(ctx.livePrices,[savedQuote]);assert.equal(ctx.selectedPriceKey,'');assert.equal(ctx.priceCheckedAt,null);assert.equal(ctx.priceStale,false)
    oldResolve({data:{prices:[{amount:999}],checkedAt:'stale'}})
    await oldRequest
    assert.deepEqual(ctx.livePrices,[savedQuote]);assert.equal(ctx.priceCheckedAt,null)
    const currentQuote={...savedQuote,amount:21}
    newResolve({data:{prices:[currentQuote],checkedAt:'current'}})
    await Promise.resolve();await Promise.resolve()
    assert.deepEqual(ctx.livePrices,[currentQuote]);assert.equal(ctx.priceCheckedAt,'current');assert.equal(ctx.priceBusy,false);assert.equal(ctx.priceStale,false)
})

test('150MiB portable backups allow for base64-expanded account photos',()=>{
 const value=backupFixture();value.cards=[{id:'large',name:'large',image:'data:image/png;base64,'}];value.binders[0].pages=[Array(9).fill(null),Array(9).fill(null)]
 value.cards[0].image+='A'.repeat(150*1024*1024-new Blob([JSON.stringify(value)]).size)
 const raw=JSON.stringify(value)
 assert.equal(new Blob([raw]).size,150*1024*1024)
 assert.doesNotThrow(()=>parseCollectionBackup(raw))
 assert.throws(()=>parseCollectionBackup(raw+' '),/백업/)
})

test('backup export materializes authenticated card and binder photos before download',async()=>{
 const value=backupFixture(),image='/api/auth/collection/images/'+'a'.repeat(64)
 value.cards[0].image=image;value.binders[0].theme.image=image;value.binders[0].theme.imageLayers=[{src:image,x:50,y:50,width:40,rotation:0,frame:'plain'}]
 assert.doesNotThrow(()=>parseCollectionBackup(JSON.stringify(value)))
 const {ctx}=view();ctx.collectionAdapter={getItem:()=>JSON.stringify(value)}
 const oldFetch=globalThis.fetch,oldDocument=globalThis.document,oldCreate=URL.createObjectURL
 let downloaded,calls=0,clicked=false
 globalThis.fetch=async()=>{calls++;return new Response(new Uint8Array([1,2,3,4]),{headers:{'content-type':'image/png'}})}
 globalThis.document={createElement:()=>({click(){clicked=true}})};URL.createObjectURL=blob=>{downloaded=blob;return 'blob:backup'}
 try{await ctx.exportCollection();assert.equal(clicked,true);assert.equal(calls,1);const saved=JSON.parse(await downloaded.text());assert.equal(Object.keys(saved.images).length,2);assert.equal(saved.collection.binders[0].theme.image,saved.collection.cards[0].image);assert.equal(ctx.backupBusy,false)}finally{globalThis.fetch=oldFetch;globalThis.document=oldDocument;URL.createObjectURL=oldCreate}
})
