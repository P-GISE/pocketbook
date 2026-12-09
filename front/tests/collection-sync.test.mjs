import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const source = await readFile(new URL('../src/lib/collection-sync.js', import.meta.url),'utf8')
const {createCollectionAdapter, pendingCollections, readDraft, collectionApi} = await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const wait = () => new Promise(resolve => setImmediate(resolve))
test('serial saves carry the new revision and keep the latest edit', async () => {
    let release; const calls=[]
    const adapter=createCollectionAdapter({ownerId:'A',revision:0,currentOwner:()=> 'A',api:async(method,body)=>{calls.push(body); if(calls.length===1)await new Promise(r=>release=r);return {ownerId:'A',revision:calls.length}}})
    adapter.setItem('', '{"cards":[1]}'); await wait()
    adapter.setItem('', '{"cards":[2]}'); release(); await adapter.flush()
    assert.deepEqual(calls.map(x=>x.revision),[0,1]); assert.equal(adapter.dirty,false); assert.equal(pendingCollections.has('A'),false)
})
test('account switch prevents queued writes into the next account', async () => {
    let owner='A', release, count=0
    const adapter=createCollectionAdapter({ownerId:'A',revision:0,currentOwner:()=>owner,api:async()=>{count++;await new Promise(r=>release=r);return {ownerId:'A',revision:1}}})
    adapter.setItem('', '{"a":1}'); await wait(); adapter.setItem('', '{"a":2}'); owner='B';release()
    await assert.rejects(adapter.flush());assert.equal(count,1);assert.equal(readDraft('A').raw,'{"a":2}');assert.equal(readDraft('B'),null)
})
test('conflicts preserve the draft and never silently retry an overwrite',async()=>{
    let calls=0,status
    const adapter=createCollectionAdapter({ownerId:'C',revision:2,currentOwner:()=> 'C',api:async()=>{calls++;throw Object.assign(Error('conflict'),{status:409})},onStatus:s=>status=s})
    adapter.setItem('', '{"draft":1}');await assert.rejects(adapter.flush());await assert.rejects(adapter.flush())
    assert.equal(calls,1);assert.equal(status,'conflict');assert.equal(pendingCollections.get('C').raw,'{"draft":1}')
})
test('API sends owner hint and rejects responses belonging to another account',async()=>{
    let request
    const api=collectionApi('A',async(url,options)=>{request=options;return {ok:true,json:async()=>({ownerId:'B'})}})
    await assert.rejects(api()); assert.equal(request.headers['X-Pocketbook-Account'],'A');assert.equal(request.credentials,'same-origin')
})
test('an old in-flight save cannot clear a newer adapter draft for the same owner',async()=>{
    let releaseOld,releaseNew
    const options={ownerId:'D',revision:0,currentOwner:()=> 'D'}
    const old=createCollectionAdapter({...options,api:async()=>{await new Promise(r=>releaseOld=r);return {ownerId:'D',revision:1}}})
    old.setItem('', '{"old":1}');await wait();old.dispose()
    const next=createCollectionAdapter({...options,api:async()=>{await new Promise(r=>releaseNew=r);return {ownerId:'D',revision:2}}})
    next.setItem('', '{"new":1}');await wait();releaseOld();await old.flush()
    assert.equal(readDraft('D').raw,'{"new":1}');releaseNew();await next.flush()
})
test('conflicting drafts keep their original revision across repeated workspace loads',async()=>{
    const vue=await readFile(new URL('../src/views/CollectionWorkspace.vue',import.meta.url),'utf8')
    const script=vue.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm,'').replace(/if\(typeof window[\s\S]*?\n\}\)\n/,'').replace('export default','const AdventureLoading={}; return')
    const owner='E',state={user:{id:owner}},raw='{"version":2,"draft":true}',server={ownerId:owner,revision:5,collection:{version:2,server:true}}
    pendingCollections.set(owner,{ownerId:owner,revision:2,raw})
    let writes=0
    const component=new Function('markRaw','PocketbookView','accountState','STORAGE_KEY','readCollection','parseCollectionBackup','collectionApi','createCollectionAdapter','readDraft','pendingCollections',script)(x=>x,{},state,'key',()=>null,()=>{},()=>async(method)=>{if(method)writes++;return server},createCollectionAdapter,readDraft,pendingCollections)
    for(let i=0;i<2;i++){
        const context={...component.data(),...component.methods,owner,sessionStorage:()=>null}
        await context.load();assert.equal(context.status,'conflict');assert.equal(readDraft(owner).revision,2);context.adapter.dispose()
    }
    assert.equal(writes,0)
})

test('empty account opens its binder without reading or importing legacy browser data',async()=>{
    const vue=await readFile(new URL('../src/views/CollectionWorkspace.vue',import.meta.url),'utf8')
    const script=vue.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm,'').replace(/if\(typeof window[\s\S]*?\n\}\)\n/,'').replace('export default','const AdventureLoading={}; return')
    const owner='fresh-account',snapshot={ownerId:owner,revision:0,collection:null}
    let legacyReads=0,installed
    const component=new Function('markRaw','PocketbookView','accountState','STORAGE_KEY','readCollection','parseCollectionBackup','collectionApi','createCollectionAdapter','readDraft','pendingCollections','localStorage',script)(x=>x,{}, {user:{id:owner}},'pocketbook-v1',()=>{legacyReads++;return {cards:[],binders:[]}},()=>{},()=>async()=>snapshot,()=>({}),()=>null,new Map(),{getItem:()=>{legacyReads++;return 'old-private-data'}})
    const context={...component.data(),...component.methods,owner,sessionStorage:()=>null,install:(...args)=>{installed=args}}
    await context.load()
    assert.deepEqual(installed,[snapshot,null,null]);assert.equal(legacyReads,0)
    assert.doesNotMatch(vue,/이전에 등록한 카드가 있어요|이 계정으로 가져오기|새 컬렉션으로 시작/)
})

test('account collection accepts 100MiB and rejects larger drafts',async()=>{
 const adapter=createCollectionAdapter({ownerId:'large',revision:0,currentOwner:()=> 'large',api:async()=>({ownerId:'large',revision:1})})
 const raw=JSON.stringify({image:'A'.repeat(100*1024*1024-12)})
 assert.equal(new Blob([raw]).size,100*1024*1024)
 assert.doesNotThrow(()=>adapter.setItem('',raw));await adapter.flush()
 assert.throws(()=>adapter.setItem('',raw+' '),/100MB/)
 adapter.dispose()
})

test('large collection saves use gzip while preserving the revision envelope',async()=>{
 const body={revision:7,collection:{photo:'A'.repeat(9*1024*1024)}}
 let options
 const api=collectionApi('gzip-owner',async(url,value)=>{options=value;return Response.json({ownerId:'gzip-owner',revision:8})})
 await api('PUT',body)
 assert.equal(options.headers['Content-Encoding'],'gzip')
 const raw=await new Response(options.body.stream().pipeThrough(new DecompressionStream('gzip'))).json()
 assert.deepEqual(raw,body)
 assert.ok(options.body.size<1024*1024)
})
