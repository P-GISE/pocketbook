import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { test } from 'node:test'

const require=createRequire(import.meta.url)
const lib=await readFile(new URL('../src/lib/cardCatalog.js',import.meta.url),'utf8')
const catalog=await import(`data:text/javascript;base64,${Buffer.from(lib).toString('base64')}`)
const listed={id:'tcgdex:en:sv05-002',name:'Pineco',language:'en',setCode:'sv05',setName:'Temporal Forces',number:'002',setTotal:162,image:'/api/cards/catalog/remote/tcgdex%3Aen%3Asv05-002/image',source:'https://tcgdex.net',person:'Pokémon',clue:'Temporal Forces · 002 · en'}
const reference=catalog.normalizeCatalog([listed])[0]
const owned={id:'owned',name:'Wrong',scannedImage:'my-crop',originalImage:'my-original',image:'my-crop',imageChoice:'scan',memo:'내 메모',custom:'keep',catalogId:'old'}

test('registration retains structured set, print number and language for the selected printing',()=>{
    const registered=catalog.registrationRecord({match:reference,selectedImage:'scan',scan:'my-crop',original:'my-original',id:'owned'})
    for(const field of ['language','setCode','setName','number','setTotal']){
        assert.equal(reference[field],listed[field])
        assert.equal(registered[field],listed[field])
    }
    assert.equal(registered.catalogId,listed.id)
})

test('registration renders the three comparison choices with printing details and each choice state',async()=>{
    const file=await readFile(new URL('../src/components/pocketbook/CardRegistration.vue',import.meta.url),'utf8')
    const {parse}=require('@vue/compiler-sfc'),{compile}=require('@vue/compiler-dom')
    const Vue=require('vue'),{renderToString}=require('@vue/server-renderer')
    const parsed=parse(file)
    const script=parsed.descriptor.script.content.replace(/^import .*$/gm,'').replace('export default','const CardInfoFields = {}; return')
    const component=new Function('pocketbookTemplate','templatePresentation',...Object.keys(catalog),script)({value:'pokemon'},()=>({scanner:{}}),...Object.values(catalog))
    component.render=new Function('Vue',compile(parsed.descriptor.template.content,{mode:'function',prefixIdentifiers:true}).code)(Vue)
    const initial=component.data
    const matches=['002','003','004','005'].map((number,index)=>({...reference,id:'edition-'+index,number}))
    component.data=()=>({...initial(),step:2,catalogMatches:matches,catalogMatch:matches[1]})
    const html=await renderToString(Vue.createSSRApp(component))
    const group=html.match(/<fieldset[^>]*aria-label="카드 후보 선택"[^>]*>([\s\S]*?)<\/fieldset>/)
    assert.ok(group,'ranked alternatives have a named group')
    assert.equal((group[1].match(/aria-pressed="true"/g)||[]).length,1)
    assert.equal((group[1].match(/aria-pressed="false"/g)||[]).length,2)
    assert.match(group[1],/영어/);assert.match(group[1],/Temporal Forces/)
    assert.match(group[1],/002/);assert.match(group[1],/003/);assert.match(group[1],/004/)
    assert.doesNotMatch(group[1],/005/)
})

test('reference correction preserves the physical copy, user photos and memo while updating printing and prices',()=>{
    const before=structuredClone(owned)
    const corrected=catalog.correctCardReference(owned,reference)
    assert.deepEqual(owned,before)
    for(const field of ['id','memo','originalImage','scannedImage','image','custom']) assert.equal(corrected[field],owned[field])
    for(const field of ['name','language','setName','setCode','setTotal','number','source']) assert.equal(corrected[field],listed[field])
    assert.equal(corrected.catalogId,listed.id)
    assert.equal(corrected.referenceImage,listed.image)
    assert.deepEqual(corrected.prices,[])
    const useReference={...owned,imageChoice:'reference',image:'previous-reference'}
    assert.equal(catalog.correctCardReference(useReference,reference).image,reference.image)
    const missingImage=catalog.correctCardReference(useReference,{...reference,image:null})
    assert.equal(missingImage.image,owned.scannedImage)
    assert.equal(missingImage.imageChoice,'scan')
    assert.equal(missingImage.referenceImage,null)
    const oldReferenceScan={...useReference,scannedImage:'previous-reference',referenceImage:'previous-reference'}
    assert.equal(catalog.correctCardReference(oldReferenceScan,{...reference,image:null}).image,owned.originalImage)
    assert.throws(()=>catalog.correctCardReference({...useReference,scannedImage:null,originalImage:null},{...reference,image:null}))
})

async function editor(overrides={}) {
    const file=await readFile(new URL('../src/components/pocketbook/CardReferenceEditor.vue',import.meta.url),'utf8')
    const {parse,compileTemplate}=require('@vue/compiler-sfc')
    const parsed=parse(file)
    assert.deepEqual(parsed.errors,[])
    assert.deepEqual(compileTemplate({source:parsed.descriptor.template.content,filename:'CardReferenceEditor.vue',id:'editor-test'}).errors,[])
    const script=parsed.descriptor.script.content.replace(/^import[\s\S]*?from\s+['"][^'"]+['"]\s*/gm,'').replace('export default','const CardInfoFields = {}; return')
    const injections={...catalog,loadImage:async src=>src,imageCanvas:image=>({input:image}),rankImages:()=>{},...overrides}
    const component=new Function(...Object.keys(injections),script)(...Object.values(injections))
    const events=[]
    const dialog={open:false,showModal(){this.open=true},close(){this.open=false}}
    const ctx={...component.data(),$refs:{dialog},$emit:(...args)=>events.push(args),$axios:{get:async()=>({data:{cards:[listed]}})}}
    for(const [key,fn] of Object.entries(component.methods))ctx[key]=fn.bind(ctx)
    for(const [key,fn] of Object.entries(component.computed||{}))Object.defineProperty(ctx,key,{get:()=>fn.call(ctx)})
    return {ctx,events,dialog}
}

test('correction compares the owner scan against the chosen API ID and emits an explicit save intent',async()=>{
    let compared
    const {ctx,events,dialog}=await editor({matchCatalog:async(...args)=>{compared=args;return [reference]}})
    ctx.open(owned)
    await ctx.search(true)
    ctx.select(ctx.results[0])
    await ctx.compare()
    assert.equal(compared[0].input,owned.scannedImage)
    assert.equal(compared[5],reference.id)
    assert.equal(events.length,0)
    ctx.apply()
    assert.equal(events[0][0],'save')
    assert.equal(events[0][1].id,owned.id)
    assert.equal(events[0][1].match.id,reference.id)
    assert.equal(dialog.open,true,'parent closes only when persistence succeeds')
})

test('a copy without its own photograph can be corrected by user choice without scoring a reference against itself',async()=>{
    let calls=0
    const {ctx,events}=await editor({matchCatalog:async()=>{calls++;return []}})
    ctx.open({...owned,originalImage:null,scannedImage:null,image:reference.image,imageChoice:'reference',referenceImage:reference.image})
    await ctx.search(true)
    ctx.select(ctx.results[0])
    await ctx.compare()
    assert.equal(calls,0)
    ctx.apply()
    assert.equal(events[0][1].match.id,reference.id)
})

test('closing the editor aborts an old request and prevents its data from replacing a later card',async()=>{
    let request
    const {ctx}=await editor()
    ctx.open(owned)
    ctx.$axios.get=(_url,options)=>new Promise(resolve=>{request={...options,resolve}})
    const old=ctx.search(true)
    ctx.finish()
    ctx.open({...owned,id:'new',name:'Another'})
    assert.equal(request.signal.aborted,true)
    request.resolve({data:{cards:[listed],hasMore:true,nextOffset:12}})
    await old
    assert.equal(ctx.card.id,'new')
    assert.deepEqual(ctx.results,[])
    assert.equal(ctx.choice,null)
})
