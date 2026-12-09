import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const source = await readFile(new URL('../src/lib/collection-sync.js', import.meta.url),'utf8')
const {createCollectionAdapter, pendingCollections, readDraft, collectionApi, materializeCollectionImages, collectionBackupMetadata, restoreCollectionImages} = await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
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

test('draft quota counts embedded photo bytes once across repeated image fields',async()=>{
 const adapter=createCollectionAdapter({ownerId:'large',revision:0,currentOwner:()=> 'large',api:async()=>({ownerId:'large',revision:1})})
 const photo='data:image/png;base64,'+'A'.repeat(15*1024*1024/3*4)
 const raw=JSON.stringify({cards:Array.from({length:4},()=>({image:photo,originalImage:photo,scannedImage:photo}))})
 assert.ok(new Blob([raw]).size>150*1024*1024)
 assert.doesNotThrow(()=>adapter.setItem('',raw));await adapter.flush()
 assert.throws(()=>adapter.setItem('',JSON.stringify({image:photo+'AAAA'})),/15 MB/)
 assert.throws(()=>adapter.setItem('',JSON.stringify({memo:'A'.repeat(13*1024*1024)})),/100MB/)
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

test('embedded photos upload once before small collection metadata without changing the draft',async()=>{
 const image='data:image/png;base64,AQIDBA==',privateImage='/api/auth/collection/images/'+'a'.repeat(64),calls=[]
 const body={revision:3,collection:{cards:[{id:'one',image,originalImage:image,memo:'unchanged'}]}}
 const api=collectionApi('photo-owner',async(url,options)=>{
  calls.push({url,options})
  if(url.endsWith('/images')){assert.equal(options.headers['Content-Type'],'image/png');assert.equal(options.credentials,'same-origin');assert.equal(options.body.size,4);return Response.json({ownerId:'photo-owner',image:privateImage,bytes:4},{status:201})}
  return Response.json({ownerId:'photo-owner',revision:4})
 })
 await api('PUT',body)
 assert.deepEqual(calls.map(c=>c.url),['/api/auth/collection/images','/api/auth/collection'])
 const sent=JSON.parse(calls[1].options.body)
 assert.equal(sent.collection.cards[0].image,privateImage);assert.equal(sent.collection.cards[0].originalImage,privateImage)
 assert.equal(body.collection.cards[0].image,image)
})

test('portable backup embeds each authenticated private photo once and preserves text',async()=>{
 const image='/api/auth/collection/images/'+'a'.repeat(64),value={cards:[{image,originalImage:image,memo:image}]};let calls=0
 const raw=await materializeCollectionImages(JSON.stringify(value),{ownerId:'owner',fetcher:async(url,options)=>{calls++;assert.equal(url,image);assert.equal(options.headers['X-Pocketbook-Account'],'owner');return new Response(new Uint8Array([1,2,3,4]),{headers:{'content-type':'image/png'}})}})
 const parsed=JSON.parse(raw);assert.equal(calls,1);assert.equal(Object.keys(parsed.images).length,1);assert.equal(Object.values(parsed.images)[0],'data:image/png;base64,AQIDBA==');assert.equal(parsed.collection.cards[0].originalImage,parsed.collection.cards[0].image);assert.equal(parsed.collection.cards[0].memo,image)
})

test('portable backup restores repeated photos once under the destination account before metadata save',async()=>{
 const photo='data:image/png;base64,AQIDBA==',value={cards:[{image:photo,originalImage:photo}],binders:[{theme:{image:photo,imageLayers:[{src:photo}]}}]}
 const raw=await materializeCollectionImages(JSON.stringify(value),{ownerId:'source'})
 const archive=JSON.parse(raw),hash=Object.keys(archive.images)[0],calls=[]
 assert.equal(Object.keys(archive.images).length,1)
 assert.equal(JSON.parse(collectionBackupMetadata(raw)).cards[0].image,'/api/auth/collection/images/'+hash)
 const restored=await restoreCollectionImages(raw,{ownerId:'destination',fetcher:async(url,options)=>{calls.push(url);assert.equal(options.headers['X-Pocketbook-Account'],'destination');assert.equal(options.body.size,4);return Response.json({ownerId:'destination',image:'/api/auth/collection/images/'+hash})}})
 assert.equal(calls.length,1);assert.equal(JSON.parse(restored).cards[0].originalImage,'/api/auth/collection/images/'+hash)
 assert.ok(restored.length<1000)
 const damaged={...archive,images:{[hash]:'data:image/png;base64,AQIDBQ=='}}
 await assert.rejects(restoreCollectionImages(JSON.stringify(damaged),{ownerId:'destination',fetcher:async()=>{throw Error('must not upload')}}),/손상/)
 const missing={...archive,images:{}}
 await assert.rejects(restoreCollectionImages(JSON.stringify(missing),{ownerId:'destination'}),/빠져/)
 assert.equal(await restoreCollectionImages(JSON.stringify(value)),JSON.stringify(value))
})
test('account switches and failed uploads do not replace the pending photo draft',async()=>{
 let owner='one';const image='/api/auth/collection/images/'+'a'.repeat(64)
 await assert.rejects(materializeCollectionImages(JSON.stringify({cards:[{image}]}),{ownerId:owner,currentOwner:()=>owner,fetcher:async()=>{owner='two';return new Response('data',{headers:{'content-type':'image/png'}})}}),/로그인|사진/)
 const draft={revision:0,collection:{cards:[{image:'data:image/png;base64,AQIDBA=='}]}}
 const api=collectionApi('one',async()=>Response.json({error:'사진 저장 실패'},{status:507}))
 await assert.rejects(api('PUT',draft),/사진 저장 실패/);assert.equal(draft.collection.cards[0].image,'data:image/png;base64,AQIDBA==')
})
