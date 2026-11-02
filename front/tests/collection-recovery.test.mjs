import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)

const librarySource=await readFile(new URL('../src/lib/pocketbook.js',import.meta.url),'utf8')
const {readCollection,newBinder,STORAGE_KEY,coverStyle}=await import(`data:text/javascript;base64,${Buffer.from(librarySource).toString('base64')}`)
const viewSource=await readFile(new URL('../src/views/PocketbookView.vue',import.meta.url),'utf8')
const script=viewSource.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/^import[\s\S]*?from\s+['"][^'"]+['"]\s*/gm,'').replace('export default','return')

function view(){
    const component=new Function('readCollection','newBinder','STORAGE_KEY','coverStyle','BinderEditor','CardRegistration','setInterval',script)(readCollection,newBinder,STORAGE_KEY,coverStyle,{}, {},()=>1)
    const ctx={...component.data(),notices:[]}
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
