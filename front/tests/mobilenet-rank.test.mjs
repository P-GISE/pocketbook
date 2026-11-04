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
test('cancelling candidate image download stops ranking and releases the query tensor',async t=>{
    const controller=new AbortController(),before=tf.memory().numTensors
    let entered
    const started=new Promise(resolve=>{entered=resolve})
    surfaces(t,(url,{signal})=>new Promise((resolve,reject)=>{
        entered();signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
    }))
    const pending=rankImages({vector:[1,0]},[{id:1,thumb:'pending'},{id:2,thumb:'must-not-download'}],()=>true,controller.signal)
    await started;controller.abort()
    assert.deepEqual(await pending,[])
    assert.equal(tf.memory().numTensors,before)
})

test('ranking timeout releases its tensor and URL while a late image decode cannot change scores',async t=>{
    let expire,entered,release,revoked=0
    const started=new Promise(resolve=>{entered=resolve})
    const previous=globalThis.captureVisionTimer,originalRevoke=URL.revokeObjectURL
    globalThis.captureVisionTimer=fn=>{expire=fn;return 0}
    URL.revokeObjectURL=url=>{revoked++;originalRevoke(url)}
    t.after(()=>{globalThis.captureVisionTimer=previous;URL.revokeObjectURL=originalRevoke})
    const timedSource=source.replace('setTimeout(() => {','globalThis.captureVisionTimer(() => {')
    const timed=await import(`data:text/javascript;base64,${Buffer.from(timedSource).toString('base64')}`)
    surfaces(t,async()=>new Response('image'))
    globalThis.Image=class {decode(){entered();return new Promise(resolve=>{release=resolve})}}
    const before=tf.memory().numTensors,items=[{thumb:'pending',score:0.2}]
    const pending=timed.rankImages({vector:[1,0]},items)
    await started;expire()
    await assert.rejects(pending,/시간.*수동/)
    assert.equal(tf.memory().numTensors,before);assert.equal(revoked,1)
    release();await new Promise(setImmediate)
    assert.equal(items[0].score,0.2);assert.equal(tf.memory().numTensors,before)
})
