import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { test } from 'node:test'
const require=createRequire(import.meta.url)
const {parse,compileTemplate}=require('@vue/compiler-sfc')
const parsed=parse(await readFile(new URL('../src/components/pocketbook/CardRegistration.vue',import.meta.url),'utf8'))
const script=parsed.descriptor.script.content.replace(/^import .*$/gm,'').replace('export default','return')

test('registration shows a source outage warning beside a usable comparison candidate',async()=>{
 const component=new Function('matchCatalog','rankImages','markRaw',script)(async()=>[{id:'s9',name:'리자몽 VSTAR',image:'/image',warnings:['공식 상세 메타데이터를 확인하지 못했습니다.']}],()=>{},v=>v)
 const ctx={...component.data(),step:2,photo:{},$refs:{dialog:{open:true}},$nextTick:fn=>fn()};for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
 ctx.cropped=()=>({toDataURL:()=> 'photo'});ctx.draw=()=>{};await ctx.findCatalogCard();assert.equal(ctx.catalogMatch.name,'리자몽 VSTAR');assert.match(ctx.catalogStatus,/공식 상세/)
})

test('leaving registration cancels the request and stale results cannot clear a newer request',async()=>{
    const pending=[]
    const component=new Function('matchCatalog','rankImages','markRaw',script)((photo,client,rank,current,signal)=>new Promise(resolve=>pending.push({signal,resolve})),()=>{},v=>v)
    const ctx={...component.data(),step:2,photo:{},$refs:{dialog:{open:true,querySelector:()=>null}},$nextTick:fn=>fn()}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.cropped=()=>({toDataURL:()=> 'photo'});ctx.draw=()=>{};ctx.stopCamera=()=>{}
    const old=ctx.findCatalogCard()
    ctx.goStep(1)
    assert.equal(pending[0].signal?.aborted,true)
    ctx.step=2
    const next=ctx.findCatalogCard()
    pending[0].resolve([]);await old
    assert.equal(ctx.catalogBusy,true)
    ctx.invalidate()
    assert.equal(pending[1].signal.aborted,true)
    pending[1].resolve([]);await next
    assert.equal(ctx.catalogMatch,null)
    assert.equal(ctx.catalogBusy,false)
})

test('information step immediately displays the highest ranked DB card without candidate buttons',async()=>{
    const first={id:'4',name:'Charizard',image:'/api/cards/catalog/4/image',person:'Pokémon',clue:'Base Set · 4 · en',memo:'Rare'}
    const second={...first,id:'24',name:'Charmeleon'}
    const component=new Function('matchCatalog','rankImages',script)(async()=>[first,second],()=>{})
    const ctx={...component.data(),step:2,$refs:{dialog:{open:true}}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.cropped=()=>({toDataURL:()=> 'edited-photo'})
    await ctx.findCatalogCard()
    assert.equal(ctx.catalogMatch,first)
    assert.equal(ctx.catalogMatch.image,'/api/cards/catalog/4/image')
    assert.equal(ctx.form.name,'Charizard')
    assert.equal(ctx.selectedImage,'scan','Auto display should preserve the separate image choice')
    assert.equal(ctx.catalogBusy,false)
    assert.ok(!parsed.descriptor.template.content.includes('aria-label="카드 후보 선택"'))
})

test('back to capture restarts the camera and allows the same upload again',()=>{
    const component=new Function(script)()
    let starts=0
    const ctx={...component.data(),photo:{},$refs:{file:{value:'same.png'},dialog:{scrollTop:20,querySelector:()=>null}},$nextTick:fn=>fn()}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.draw=()=>{};ctx.startCamera=()=>starts++
    ctx.goStep(0)
    assert.equal(starts,1)
    assert.equal(ctx.step,0)
    assert.equal(ctx.$refs.file.value,'')
    assert.equal(ctx.visionBusy,false)
})

test('camera capture enters the same automatic correction path as upload',async()=>{
    const component=new Function('markRaw',script)(v=>v)
    const ctx={...component.data(),cameraActive:true,$refs:{video:{videoWidth:900,videoHeight:1200},dialog:{open:true}},$emit(){}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    let corrected=0
    ctx.drawCameraFrame=()=>{};ctx.setPhoto=()=>{};ctx.goStep=step=>{ctx.step=step};ctx.straighten=async()=>{corrected++}
    const previous=globalThis.document
    globalThis.document={createElement:()=>({})}
    try {await ctx.capture()} finally {globalThis.document=previous}
    assert.equal(ctx.step,1)
    assert.equal(corrected,1)
    assert.equal(ctx.capturing,false)
})

test('manual perspective correction uses the selected four vertices and keeps the source photo',async()=>{
    const original={width:800,height:1000,toDataURL:()=> 'original'},result={toDataURL:()=> 'corrected'}
    const points=[{x:.2,y:.1},{x:.9,y:.2},{x:.8,y:.9},{x:.1,y:.8}]
    const component=new Function('markRaw','correctCardCorners',script)(v=>v,async(frame,vertices)=>{assert.equal(frame,original);assert.deepEqual(vertices,points);return result})
    const ctx={...component.data(),photo:original,sourcePhoto:original,cornerPoints:points,$refs:{dialog:{open:true}}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.draw=()=>{}
    await ctx.applyCorners()
    assert.equal(ctx.photo,result)
    assert.equal(ctx.sourcePhoto,original)
    assert.equal(ctx.cornerPoints,null)
    assert.equal(ctx.visionBusy,false)
})

test('main registration upload automatically extracts the card and can restore the untouched original',async()=>{
    assert.deepEqual(parsed.errors,[])
    assert.deepEqual(compileTemplate({source:parsed.descriptor.template.content,filename:'CardRegistration.vue',id:'test'}).errors,[])
    const original={width:1400,height:2000,toDataURL:()=> 'original'}, output={width:700,height:1000,toDataURL:()=> 'card'}
    let calls=0
    const component=new Function('markRaw','fileImage','straightenCard',script)(image=>image,async(file,w,h)=>{assert.equal(w,2400);assert.equal(h,3300);return original},async image=>{assert.equal(image,original);calls++;return output})
    const ctx={...component.data(),$refs:{dialog:{open:true}},$emit(){}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.draw=()=>{}
    ctx.stopCamera=()=>{}
    ctx.goStep=step=>{ctx.step=step}
    await ctx.upload({target:{files:[{}]}})
    assert.equal(ctx.step,1)
    assert.equal(ctx.photo,output)
    assert.equal(ctx.sourcePhoto,original)
    assert.equal(ctx.original,'original')
    assert.equal(ctx.visionBusy,false)
    await ctx.straighten()
    assert.equal(calls,2,'Retry must reprocess the original rather than an already cropped result')
    ctx.restoreOriginal()
    assert.equal(ctx.photo,original)
})

test('a new upload wins over an older extraction result',async()=>{
    const pending=[]
    const component=new Function('markRaw','straightenCard',script)(image=>image,image=>new Promise(resolve=>pending.push({image,resolve})))
    const ctx={...component.data(),$refs:{dialog:{open:true}},$emit(){}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.draw=()=>{}
    const first={toDataURL:()=> 'first'},second={toDataURL:()=> 'second'},out={toDataURL:()=> 'new-output'}
    ctx.setPhoto(first)
    const old=ctx.straighten()
    ctx.setPhoto(second)
    const current=ctx.straighten()
    pending[0].resolve({toDataURL:()=> 'old-output'})
    await old
    assert.equal(ctx.photo,second)
    assert.equal(ctx.visionBusy,true)
    pending[1].resolve(out)
    await current
    assert.equal(ctx.photo,out)
    assert.equal(ctx.sourcePhoto,second)
    assert.equal(ctx.visionBusy,false)
})
