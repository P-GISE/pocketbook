import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {parse,compileTemplate}=require('@vue/compiler-sfc')
const source=await readFile(new URL('../src/lib/pocketbook.js',import.meta.url),'utf8')
const {normalizeTheme,binderStacks,imageLayerStyle,coverStyle}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3ioAAAAASUVORK5CYII='
const parsed=parse(await readFile(new URL('../src/components/pocketbook/BinderEditor.vue',import.meta.url),'utf8'))
const script=parsed.descriptor.script.content.replace(/^import .*$/gm,'').replace('export default','return')
const layoutCss=(await readFile(new URL('../src/assets/pocketbook/style.css',import.meta.url),'utf8')).replace(/\s+/g,' ')
const binderCss=(await readFile(new URL('../src/assets/pocketbook/binders.css',import.meta.url),'utf8')).replace(/\s+/g,' ')
const viewCss=(await readFile(new URL('../src/views/PocketbookView.vue',import.meta.url),'utf8')).replace(/\s+/g,' ')

test('desktop workspace prioritizes the binder while keeping both side panels aligned and white',()=>{
    assert.match(layoutCss,/--paper:\s*#fbfcfd/)
    assert.match(layoutCss,/--surface:\s*#ffffff/)
    assert.match(viewCss,/--paper:\s*#fbfcfd/)
    assert.match(viewCss,/--surface:\s*#ffffff/)
    assert.match(layoutCss,/grid-template-columns:\s*minmax\(200px,\s*228px\)\s+minmax\(640px,\s*1fr\)\s+minmax\(200px,\s*228px\)/)
    assert.match(layoutCss,/@media \(min-width:\s*1180px\).*?height:\s*clamp\(720px,\s*calc\(100vh - 160px\),\s*1020px\)/)
    assert.match(layoutCss,/#library\s*\{[^}]*flex:\s*1/)
    assert.match(layoutCss,/\.workspace > \.binderarea \.book-stage\s*\{[^}]*container-type:\s*size/)
    assert.match(layoutCss,/\.workspace > \.binderarea \.book\s*\{[^}]*height:\s*auto[^}]*width:\s*min\(100%,\s*var\(--book-fit-width\)\)/)
    assert.match(viewCss,/--book-fit-width[^:]*:\s*ratio\*100\+'cqh'/)
})

test('the first spread has few sheets on the left, the last reverses them, and page count changes thickness',()=>{
    const first=binderStacks(6,0),last=binderStacks(6,2),middle=binderStacks(6,1)
    assert.ok(first.right>first.left*10)
    assert.equal(first.right,last.left);assert.equal(first.left,last.right)
    assert.equal(middle.left,middle.right)
    assert.ok(binderStacks(24,0).right>first.right)
    assert.deepEqual(binderStacks(2,0),{left:1,right:1})
})
test('custom designs and photo placement round-trip safely while old themes gain defaults',()=>{
    const theme=normalizeTheme({shape:'custom',material:'quilt',closure:'snap',cornerRadius:26,spineWidth:22,imageLayers:[{src:image,x:27,y:64,width:38,rotation:-20,frame:'heart'},{src:'javascript:bad'}]})
    assert.equal(theme.imageLayers.length,1)
    assert.deepEqual(normalizeTheme(JSON.parse(JSON.stringify(theme))),theme)
    assert.equal(imageLayerStyle(theme.imageLayers[0]).transform,'translate(-50%,-50%) rotate(-20deg)')
    assert.equal(coverStyle(theme)['--cover-radius'],'26px')
    assert.equal(normalizeTheme().material,'matte');assert.deepEqual(normalizeTheme().imageLayers,[])
    assert.equal(normalizeTheme({imageLayers:Array(9).fill({src:image,width:999,rotation:999})}).imageLayers.length,6)
})
test('editor supports bounded photo uploads, position and rotation controls without altering existing photos',async()=>{
    assert.deepEqual(parsed.errors,[])
    assert.deepEqual(compileTemplate({source:parsed.descriptor.template.content,filename:'BinderEditor.vue',id:'design'}).errors,[])
    const component=new Function('normalizeTheme','STICKERS','coverStyle','contrastColor','fileImage','imageLayerStyle',script)(normalizeTheme,[],coverStyle,()=>'',async()=>({toDataURL:()=>image}),imageLayerStyle)
    const ctx={...component.data(),$emit(){},$refs:{cover:{getBoundingClientRect:()=>({left:0,top:0,width:200,height:300})}}}
    const event={target:{files:[{type:'image/png'}],value:'file'}}
    await component.methods.addPhoto.call(ctx,event)
    assert.equal(ctx.theme.imageLayers[0].src,image);assert.equal(event.target.value,'')
    const original=ctx.theme.imageLayers[0].src
    ctx.photoDrag=0;component.methods.photoMove.call(ctx,{clientX:40,clientY:210},0)
    assert.equal(ctx.theme.imageLayers[0].x,20);assert.equal(ctx.theme.imageLayers[0].y,70)
    assert.equal(ctx.theme.imageLayers[0].src,original)
})
