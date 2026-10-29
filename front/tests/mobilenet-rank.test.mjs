import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
const require=createRequire(import.meta.url)
const tf=require('@tensorflow/tfjs')
const source=(await readFile(new URL('../src/lib/cardVision.js',import.meta.url),'utf8')).replace("'@tensorflow/tfjs'",JSON.stringify(pathToFileURL(require.resolve('@tensorflow/tfjs')).href))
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
        assert.equal(options.signal,controller.signal);downloads++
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
