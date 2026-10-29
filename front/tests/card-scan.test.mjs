import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { createRequire } from 'node:module'

const source = await readFile(new URL('../src/lib/cardScan.js', import.meta.url), 'utf8')
const { validateCardCorners, scoreCardOutline, outlineFromSegments, warpCardRegion, hasCardBorderEvidence } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
const points = [{x:.1,y:.2},{x:.8,y:.1},{x:.9,y:.8},{x:.2,y:.9}]

test('automatic correction requires evidence on all four outer sides, not just a valid inner rectangle',()=>{
    const width=200,height=280,data=new Uint8ClampedArray(width*height*4)
    for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
        const value=x>=40&&x<=160&&y>=40&&y<=240?220:30
        data.set([value,value,value,255],(y*width+x)*4)
    }
    assert.equal(hasCardBorderEvidence(data,width,height,[{x:40/199,y:40/279},{x:160/199,y:40/279},{x:160/199,y:240/279},{x:40/199,y:240/279}]),true)
    assert.equal(hasCardBorderEvidence(data,width,height,[{x:.3,y:.3},{x:.7,y:.3},{x:.7,y:.7},{x:.3,y:.7}]),false)
    assert.equal(hasCardBorderEvidence(data,width,height,[{x:40/199,y:40/279},{x:160/199,y:40/279},{x:160/199,y:.7},{x:40/199,y:.7}]),false)
})

test('perspective selection rejects crossed, overlapping, invalid or too-small corners', () => {
    assert.ok(validateCardCorners(points, 900, 1200))
    assert.equal(validateCardCorners([points[0],points[2],points[1],points[3]],900,1200),false)
    assert.equal(validateCardCorners(Array(4).fill(points[0]),900,1200),false)
    assert.equal(validateCardCorners([{x:NaN,y:.1},...points.slice(1)],900,1200),false)
    assert.equal(validateCardCorners(points,5,5),false)
})

function mockCv(fail = false) {
    let live = 0, corners, applied = 0, enhanced = 0
    class Mat { constructor(){live++} delete(){live--} convertTo(){enhanced++} }
    const cv = {
        Mat,Size:class{},imread:()=>new Mat(),
        matFromArray(rows, columns, type, values){ if(!corners)corners=values; return new Mat() },
        getPerspectiveTransform:()=>new Mat(),
        warpPerspective(){ applied++; if(fail)throw Error('warp failed') },imshow(){},GaussianBlur(){},
        addWeighted(source,a,blur,b){assert.equal(a,1.16);assert.equal(b,-.16)}
    }
    return {cv,get live(){return live},get corners(){return corners},get applied(){return applied},get enhanced(){return enhanced}}
}

test('automatic outline must overlap the detected card and have card proportions', () => {
    const expected=[{x:.1,y:.1},{x:.9,y:.1},{x:.9,y:.9},{x:.1,y:.9}]
    assert.ok(scoreCardOutline(expected,expected,360,480)>0)
    assert.equal(scoreCardOutline([{x:.7,y:.7},{x:1,y:.7},{x:1,y:1},{x:.7,y:1}],expected,360,480),0)
    assert.equal(scoreCardOutline([{x:.1,y:.1},{x:.9,y:.1},{x:.9,y:.2},{x:.1,y:.2}],expected,360,480),0)
    const borders=[[36,70,36,420],[324,60,324,420],[36,48,324,48],[36,432,324,432]]
    assert.ok(outlineFromSegments(borders,expected,360,480))
    assert.equal(outlineFromSegments(borders.slice(0,3),expected,360,480),null)
})

test('optional enhancement can be disabled and always starts from the original', () => {
    const plain=mockCv(), improved=mockCv(), frame={width:901,height:1201}
    warpCardRegion(plain.cv,frame,{},points)
    warpCardRegion(improved.cv,frame,{},points,{enhance:true})
    assert.equal(plain.enhanced,0)
    assert.equal(improved.enhanced,1)
    assert.deepEqual(improved.corners,plain.corners)
    assert.equal(improved.live,0)
})

test('correction uses the selected corners, preserves original and releases OpenCV memory', () => {
    const mock = mockCv(), frame = {width:901,height:1201}, original = JSON.stringify(points)
    warpCardRegion(mock.cv,frame,{},points)
    assert.deepEqual(mock.corners,[90,240,720,120,810,960,180,1080])
    assert.equal(JSON.stringify(points),original)
    assert.deepEqual(frame,{width:901,height:1201})
    assert.equal(mock.applied,1)
    assert.equal(mock.live,0)
    const failed=mockCv(true)
    assert.throws(()=>warpCardRegion(failed.cv,frame,{},points),/warp failed/)
    assert.equal(failed.live,0)
})

test('editor compiles and corner edits invalidate the old result', () => {
    const require=createRequire(import.meta.url)
    const {parse,compileTemplate}=require('@vue/compiler-sfc')
    return readFile(new URL('../src/components/pocketbook/CardScanEditor.vue',import.meta.url),'utf8').then(text=>{
        const parsed=parse(text)
        assert.deepEqual(parsed.errors,[])
        assert.deepEqual(compileTemplate({source:parsed.descriptor.template.content,filename:'CardScanEditor.vue',id:'test'}).errors,[])
        const component=new Function('validateCardCorners',parsed.descriptor.script.content.replace(/^import .*$/gm,'').replace('export default','return'))(validateCardCorners)
        const state={corners:points.map(p=>({...p})),busy:false,result:'old-result',message:'old',revision:0,changed:component.methods.changed}
        component.methods.nudge.call(state,{key:'ArrowRight',preventDefault(){}},0)
        assert.equal(state.result,'')
        assert.equal(state.revision,1)
        assert.equal(state.corners[0].x,.10200000000000001)
    })
})

test('editor runs automatic correction on entry and leaves ambiguous corners for manual adjustment', async () => {
    const require=createRequire(import.meta.url)
    const {parse}=require('@vue/compiler-sfc')
    const text=await readFile(new URL('../src/components/pocketbook/CardScanEditor.vue',import.meta.url),'utf8')
    const script=parse(text).descriptor.script.content.replace(/^import .*$/gm,'').replace('export default','return')
    let candidate=points, rendered=0, autoStarted=0
    const component=new Function('prepareCardDetection','findCardOutline',script)(async()=>({cv:{}}),()=>candidate)
    component.mounted.call({$refs:{heading:{focus(){}}},autoCorrect(){autoStarted++}})
    assert.equal(autoStarted,1)
    const state={busy:false,revision:0,frame:{width:900,height:1200},initialPoints:points,corners:[],result:'',renderResult(){rendered++}}
    await component.methods.autoCorrect.call(state)
    assert.equal(rendered,1)
    assert.deepEqual(state.corners,points)
    assert.equal(state.busy,false)
    candidate=null
    await component.methods.autoCorrect.call(state)
    assert.equal(rendered,1,'Ambiguous outline must not warp the model bounding box as if it were exact corners')
    assert.match(state.message,/모서리/)
})
