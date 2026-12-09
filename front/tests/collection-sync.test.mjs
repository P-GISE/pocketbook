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

 test('collections larger than 10MB save and restore without an application byte cap', async () => {
    const {createRequire}=await import('node:module')
    const require=createRequire(import.meta.url)
    const {validateCollection}=require('../../backend/lib/personal-collections.js')
    const {parseCollectionBackup}=await import('../src/lib/pocketbook.js')
    const image='data:image/jpeg;base64,'+'A'.repeat(13*1024*1024)
    const collection={version:2,cards:[{id:'large',name:'Large photo',image}],binders:[{id:'binder',name:'Binder',cols:3,rows:3,spread:0,theme:{},pages:[Array(9).fill(null),Array(9).fill(null)]}],activeBinderId:'binder'}
    const raw=JSON.stringify(collection)
    assert.equal(validateCollection(collection),raw)
    assert.equal(parseCollectionBackup(raw).cards[0].image,image)
    let saved
    const adapter=createCollectionAdapter({ownerId:'large-owner',revision:0,currentOwner:()=> 'large-owner',api:async(method,body)=>{saved=body.collection;return {ownerId:'large-owner',revision:1}}})
    adapter.setItem('',raw);await adapter.flush()
    assert.equal(saved.cards[0].image,image);assert.equal(adapter.dirty,false)
})

test('authenticated collection route accepts requests larger than the old 12MB cap', async t => {
    const {createRequire}=await import('node:module'),{once}=await import('node:events')
    const require=createRequire(new URL('../../backend/app.js',import.meta.url))
    const express=require('express'),{createCollectionRouter}=require('./routes/personal-collections')
    let saved
    const app=express();app.use('/collection',createCollectionRouter({accounts:{session:async()=>({id:'owner'})},collections:{write:async(owner,token,revision,collection)=>{saved=collection;return {ownerId:owner,revision:1}}},origins:['http://localhost:8080'],tokenForRequest:()=> 'test-token'}))
    const server=app.listen(0,'127.0.0.1');await once(server,'listening')
    t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)}))
    const photo='A'.repeat(13*1024*1024)
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/collection',{method:'PUT',headers:{'Content-Type':'application/json','Origin':'http://localhost:8080','X-Pocketbook-Request':'1','X-Pocketbook-Account':'owner'},body:JSON.stringify({revision:0,collection:{photo}})})
    assert.equal(response.status,200);assert.equal(saved.photo.length,photo.length)
})

 test('photo uploads are deduplicated and subsequent placement saves contain only references',async()=>{
    const image='data:image/jpeg;base64,QUJD',url='/api/auth/collection/images/'+'a'.repeat(64),requests=[]
    const api=collectionApi('photo-owner',async(path,options)=>{
        const body=JSON.parse(options.body||'null');requests.push({path,body})
        return {ok:true,json:async()=>path.endsWith('/images')?{ownerId:'photo-owner',url}:{ownerId:'photo-owner',revision:requests.length}}
    })
    const collection={cards:[{id:'one',image,originalImage:image,scannedImage:image}],binders:[]}
    await api('PUT',{revision:0,collection});await api('PUT',{revision:1,collection})
    assert.equal(requests.filter(r=>r.path.endsWith('/images')).length,1)
    const saves=requests.filter(r=>r.path==='/api/auth/collection')
    assert.equal(saves.length,2);assert.equal(saves[0].body.collection.cards[0].image,url)
    assert.ok(saves.every(r=>!JSON.stringify(r.body).includes('base64')))
    assert.equal(collection.cards[0].image,image)
})
 test('loading image references preserves portable UI data without uploading again',async()=>{
    const image='data:image/png;base64,QUJD',url='/api/auth/collection/images/'+'b'.repeat(64),requests=[]
    const api=collectionApi('reader',async(path,options)=>{requests.push({path,options});return {ok:true,json:async()=>path===url?{ownerId:'reader',image}:{ownerId:'reader',revision:1,collection:{cards:[{id:'one',image:url,originalImage:url}],binders:[]}}}})
    const loaded=await api();assert.equal(loaded.collection.cards[0].image,image)
    await api('PUT',{revision:1,collection:loaded.collection})
    assert.equal(requests.filter(r=>r.path===url).length,1)
    assert.equal(requests.filter(r=>r.path.endsWith('/images')).length,0)
})

test('failed photo upload retries without marking the collection saved or sending an invalid reference',async()=>{
 let uploads=0,saves=0
 const image='data:image/jpeg;base64,QUJD',url='/api/auth/collection/images/'+'c'.repeat(64)
 const api=collectionApi('retry-photo',async(path)=>{
  if(path.endsWith('/images')){uploads++;return {ok:uploads>1,status:503,json:async()=>uploads===1?{error:'upload failed'}:{ownerId:'retry-photo',url}}}
  saves++;return {ok:true,json:async()=>({ownerId:'retry-photo',revision:1})}
 })
 const body={revision:0,collection:{cards:[{id:'one',image}],binders:[]}}
 await assert.rejects(api('PUT',body),/upload failed/);assert.equal(saves,0)
 await api('PUT',body);assert.equal(uploads,2);assert.equal(saves,1)
})
