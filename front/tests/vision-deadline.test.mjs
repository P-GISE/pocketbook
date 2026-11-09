import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

const source=(await readFile(new URL('../src/lib/cardVision.js',import.meta.url),'utf8'))
    .replace(/^import .*$/gm,'').replace(/export /g,'')
    .replace("import('@tensorflow/tfjs')",'importTf()')
    .replace(/import\('\.\/cardScan'\)/g,'importScan()')
    .replace("import('./cardCornerModel')",'importCorners()')
const corners=[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}]
function fixture(options={}) {
    let timer,warps=0,modelLoads=0,detects=0
    const timers=[]
    const input={width:options.width||100,height:options.height||140,getContext:()=>({getImageData:()=>({data:[]})})}
    const api=new Function('loadScript','visionAssets','window','document','importTf','importScan','importCorners','setTimeout','clearTimeout',source+'\nreturn {straightenCard,rankImages}')(
        async()=>{}, {opencv:{}}, options.window||{cv:{Mat:true}}, {createElement:()=>({output:true})},
        options.importTf||(()=>new Promise(()=>{})),
        ()=>options.scan||Promise.resolve({findUploadCardOutline:()=>options.classical===false?null:options.classicalPoints||corners,hasCardBorderEvidence:()=>options.border!==false,warpCardRegion:()=>{warps++}}),
        async()=>{modelLoads++;return {prepareCardCornerModel:async()=>({detect:async()=>{detects++;return options.detect?options.detect():{points:corners}}})}},
        (fn,ms)=>{timer=fn;timers.push({ms});return timers.length},()=>{})
    return {...api,input,timers,timeout:()=>timer?.(),counts:()=>({warps,modelLoads,detects})}
}

test('cold MobileNet preparation has 45 seconds before a fresh 15 second comparison budget',async()=>{
    let release
    const tf={ready:async()=>{},tidy:fn=>fn()}
    const f=fixture({importTf:()=>new Promise(resolve=>{release=()=>resolve(tf)}),window:{mobilenet:{load:async()=>({infer:()=>{throw Error('comparison reached')}})}}})
    const pending=f.rankImages({},[{thumb:'candidate'}])
    const rejected=assert.rejects(pending,/comparison reached/)
    try {assert.deepEqual(f.timers,[{ms:45000}])}
    finally {release();await rejected}
    assert.deepEqual(f.timers,[{ms:45000},{ms:15000}])
})

test('valid classical borders skip the optional ONNX model entirely',async()=>{
    const f=fixture()
    assert.deepEqual(await f.straightenCard(f.input),{output:true})
    assert.deepEqual(f.counts(),{warps:1,modelLoads:0,detects:0})
})

test('missing classical corners use the model while retaining border validation',async()=>{
    const f=fixture({classical:false})
    await f.straightenCard(f.input)
    assert.deepEqual(f.counts(),{warps:1,modelLoads:1,detects:1})
    const invalid=fixture({border:false})
    await assert.rejects(invalid.straightenCard(invalid.input),/네 테두리/)
    assert.equal(invalid.counts().warps,0)
})

test('portrait uploads never crop a landscape artwork rectangle even with strong borders',async()=>{
    const artwork=[{x:.1,y:.33},{x:.9,y:.33},{x:.9,y:.65},{x:.1,y:.65}]
    const f=fixture({classicalPoints:artwork,detect:async()=>({points:artwork})})
    await assert.rejects(f.straightenCard(f.input),/네 테두리/)
    assert.deepEqual(f.counts(),{warps:0,modelLoads:1,detects:1})
    const recovered=fixture({classicalPoints:artwork})
    await recovered.straightenCard(recovered.input)
    assert.deepEqual(recovered.counts(),{warps:1,modelLoads:1,detects:1})
    const landscape=fixture({width:140,height:100})
    await landscape.straightenCard(landscape.input)
    assert.equal(landscape.counts().warps,1)
})

test('automatic extraction deadline includes chunk loading and late loading cannot warp',async()=>{
    let release
    const f=fixture({scan:new Promise(resolve=>{release=resolve})})
    const pending=f.straightenCard(f.input)
    f.timeout()
    await assert.rejects(pending,/시간.*원본|원본.*시간/)
    release({findUploadCardOutline:()=>corners,hasCardBorderEvidence:()=>true,warpCardRegion:()=>assert.fail('late warp')})
    await new Promise(setImmediate)
    assert.equal(f.counts().modelLoads,0)
})

test('MobileNet deadline covers TensorFlow import and late import cannot start a model',async()=>{
    let release,ready=0
    const f=fixture({importTf:()=>new Promise(resolve=>{release=resolve})})
    const items=[{thumb:'untouched',score:0.2}]
    const pending=f.rankImages({},items)
    f.timeout()
    await assert.rejects(pending,/시간.*수동|수동.*시간/)
    release({ready:()=>{ready++;return Promise.resolve()}})
    await new Promise(setImmediate)
    assert.equal(ready,0);assert.equal(items[0].score,0.2)
})

test('retry after ONNX timeout cannot queue another inference behind an unfinished one',async()=>{
    let release
    const detection=new Promise(resolve=>{release=resolve})
    const f=fixture({classical:false,detect:()=>detection})
    const first=f.straightenCard(f.input)
    await new Promise(setImmediate)
    assert.equal(f.counts().detects,1)
    f.timeout();await assert.rejects(first,/시간/)
    const second=f.straightenCard(f.input)
    const rejected=assert.rejects(second,/진행 중.*원본/)
    await new Promise(setImmediate)
    assert.equal(f.counts().detects,1)
    await rejected
    release({points:corners});await new Promise(setImmediate)
    assert.equal(f.counts().warps,0)
})
