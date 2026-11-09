import {visionSource} from './vision-source.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
const require=createRequire(import.meta.url)
const tf=require('@tensorflow/tfjs')
const source=(await visionSource()).replace("'@tensorflow/tfjs'",JSON.stringify(pathToFileURL(require.resolve('@tensorflow/tfjs')).href))
const {rankImages}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
await tf.setBackend('cpu')

function surfaces(t,fetchImage){
    const original={window:globalThis.window,Image:globalThis.Image,fetch:globalThis.fetch}
    globalThis.window={mobilenet:{load:async()=>({infer:image=>tf.tensor2d([image.vector])})}}
    globalThis.Image=class {async decode(){this.vector=await original.fetch(this.src).then(r=>r.json())}}
    globalThis.fetch=fetchImage
    t.after(()=>Object.assign(globalThis,original))
}
test('MobileNet ranking uses cosine similarity and releases image URLs and tensors',async t=>{
    const controller=new AbortController(),before=tf.memory().numTensors
    let downloads=0
    surfaces(t,async(url,options)=>{
        assert.equal(options.signal.aborted,false);downloads++
        return new Response(JSON.stringify(url==='opposite'?[-1,0]:[1,0]),{headers:{'Content-Type':'image/png'}})
    })
    const result=await rankImages({vector:[1,0]},[{id:1,thumb:'opposite'},{id:2,thumb:'same'}],()=>true,controller.signal)
    assert.equal(result[0].id,2);assert.equal(result[0].score,1);assert.equal(result[1].score,-1)
    assert.equal(downloads,2);assert.equal(tf.memory().numTensors,before)
})

test('candidate downloads overlap with at most three in flight',async t=>{
    const before=tf.memory().numTensors
    let release,entered,downloads=0,active=0,peak=0
    const gate=new Promise(resolve=>{release=resolve})
    const started=new Promise(resolve=>{entered=resolve})
    surfaces(t,async()=>{
        downloads++;active++;peak=Math.max(peak,active);entered()
        await gate
        active--
        return new Response(JSON.stringify([1,0]))
    })
    const items=Array.from({length:7},(_,id)=>({id,thumb:String(id)}))
    const pending=rankImages({vector:[1,0]},items)
    try {
        await started;await new Promise(setImmediate)
        assert.equal(downloads,3,'a slow first download must not block the next two')
    } finally {release();await pending}
    assert.equal(downloads,7);assert.equal(peak,3)
    assert.ok(items.every(item=>item.score===1))
    assert.equal(tf.memory().numTensors,before)
})
test('cancelling candidate image download stops ranking and releases the query tensor',async t=>{
    const controller=new AbortController(),before=tf.memory().numTensors
    let entered,downloads=0
    const started=new Promise(resolve=>{entered=resolve})
    surfaces(t,(url,{signal})=>new Promise((resolve,reject)=>{
        downloads++;entered();signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
    }))
    const items=Array.from({length:7},(_,id)=>({id,thumb:String(id),score:0.2}))
    const pending=rankImages({vector:[1,0]},items,()=>true,controller.signal)
    await started;controller.abort()
    assert.deepEqual(await pending,[])
    assert.ok(downloads<=3);assert.ok(items.every(item=>item.score===0.2))
    assert.equal(tf.memory().numTensors,before)
})

test('ranking timeout releases its tensor and URL while a late image decode cannot change scores',async t=>{
    let expire,entered,revoked=0
    const releases=[]
    const started=new Promise(resolve=>{entered=resolve})
    const previous=globalThis.captureVisionTimer,originalRevoke=URL.revokeObjectURL
    globalThis.captureVisionTimer=fn=>{expire=fn;return 0}
    URL.revokeObjectURL=url=>{revoked++;originalRevoke(url)}
    t.after(()=>{globalThis.captureVisionTimer=previous;URL.revokeObjectURL=originalRevoke})
    const timedSource=source.replace('setTimeout(() => {','globalThis.captureVisionTimer(() => {')
    const timed=await import(`data:text/javascript;base64,${Buffer.from(timedSource).toString('base64')}`)
    surfaces(t,async()=>new Response('image'))
    globalThis.Image=class {decode(){return new Promise(resolve=>{releases.push(resolve);if(releases.length===3)entered()})}}
    const before=tf.memory().numTensors,items=Array.from({length:3},(_,id)=>({thumb:String(id),score:0.2}))
    const pending=timed.rankImages({vector:[1,0]},items)
    await started;expire()
    await assert.rejects(pending,/시간.*수동/)
    assert.equal(tf.memory().numTensors,before);assert.equal(revoked,3)
    releases.forEach(resolve=>resolve());await new Promise(setImmediate)
    assert.ok(items.every(item=>item.score===0.2));assert.equal(tf.memory().numTensors,before)
})

for(const mode of ['timeout','abort','obsolete'])test(`completed scores survive only comparison timeout, never ${mode==='timeout'?'include unfinished candidates':mode}`,async t=>{
    let expire,entered,current=true,revoked=0
    const releases=[],controller=new AbortController(),nativeFetch=globalThis.fetch
    const started=new Promise(resolve=>{entered=resolve})
    const previous=globalThis.captureVisionTimer,originalRevoke=URL.revokeObjectURL
    globalThis.captureVisionTimer=fn=>{expire=fn;return 0}
    URL.revokeObjectURL=url=>{revoked++;originalRevoke(url)}
    t.after(()=>{globalThis.captureVisionTimer=previous;URL.revokeObjectURL=originalRevoke})
    const timedSource=source.replace('setTimeout(() => {','globalThis.captureVisionTimer(() => {')+`\n// partial-${mode}`
    const timed=await import(`data:text/javascript;base64,${Buffer.from(timedSource).toString('base64')}`)
    surfaces(t,async url=>new Response(JSON.stringify({pending:url!=='0',vector:[1,0]})))
    globalThis.Image=class {async decode(){
        const payload=await nativeFetch(this.src).then(r=>r.json())
        if(payload.pending)await new Promise(resolve=>{releases.push(resolve);if(releases.length===3)entered()})
        this.vector=payload.vector
    }}
    const before=tf.memory().numTensors,items=Array.from({length:7},(_,id)=>({id,thumb:String(id),score:0.2}))
    const pending=timed.rankImages({vector:[1,0]},items,()=>current,controller.signal)
    await started
    if(mode==='abort')controller.abort()
    else {if(mode==='obsolete')current=false;expire()}
    let result,error
    try {result=await pending}catch(value){error=value}
    releases.forEach(resolve=>resolve());await new Promise(setImmediate)
    assert.equal(error,undefined)
    if(mode==='timeout'){
        assert.deepEqual(result.map(item=>item.id),[0])
        assert.equal(result[0].score,1);assert.equal(result.comparisonIncomplete,true)
    }else assert.deepEqual(result,[])
    assert.ok(items.slice(1).every(item=>item.score===0.2))
    assert.equal(revoked,4);assert.equal(tf.memory().numTensors,before)
})
