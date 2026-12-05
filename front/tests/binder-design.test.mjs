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
const script=parsed.descriptor.script.content.replace(/^import .*$/gm,'').replace('export default','const CardInfoFields = {}, BinderCover = {}; return')
const layoutCss=(await readFile(new URL('../src/assets/pocketbook/style.css',import.meta.url),'utf8')).replace(/\s+/g,' ')
const binderCss=(await readFile(new URL('../src/assets/pocketbook/binders.css',import.meta.url),'utf8')).replace(/\s+/g,' ')
const motionCss=(await readFile(new URL('../src/assets/pocketbook/book-motion.css',import.meta.url),'utf8')).replace(/\s+/g,' ')
const customizerCss=(await readFile(new URL('../src/assets/pocketbook/binder-customize.css',import.meta.url),'utf8')).replace(/\s+/g,' ')
const viewSource=await readFile(new URL('../src/views/PocketbookView.vue',import.meta.url),'utf8')
const viewCss=viewSource.replace(/\s+/g,' ')
const accountNav=(await readFile(new URL('../src/components/account/AccountNav.vue',import.meta.url),'utf8')).replace(/\s+/g,' ')
const workspaceView=(await readFile(new URL('../src/views/CollectionWorkspace.vue',import.meta.url),'utf8')).replace(/\s+/g,' ')
const appView=(await readFile(new URL('../src/App.vue',import.meta.url),'utf8')).replace(/\s+/g,' ')

test('a slim cover never shrinks the card pages for any supported pocket layout',()=>{
    const body=viewSource.match(/bookStyle\(\) \{([\s\S]*?)\n        \},/)[1]
    const style=new Function('binderStacks','contrastColor','patternBackground','return function(){'+body+'}')(binderStacks,()=>'#222',()=>'none')
    for(const [cols,rows] of [[2,2],[3,2],[3,3]]){
        const binder={cols,rows,pages:Array(6),theme:normalizeTheme({cover:'#304c48'})}
        const context={activeBinder:binder,bookPosition:0,pageTurn:null}
        const standard=style.call(context)
        binder.theme.shape='slim'
        const slim=style.call(context)
        assert.equal(slim['--book-ratio'],standard['--book-ratio'])
        assert.equal(slim['--book-rows'],rows)
        assert.equal(slim.backgroundColor,binder.theme.cover)
    }
})

test('the app uses one neutral background and quiet one-pixel boundaries',()=>{
    assert.match(layoutCss,/--paper:\s*#fcfdfb/)
    assert.match(layoutCss,/--surface:\s*#ffffff/)
    assert.match(layoutCss,/--ink:\s*#171a18/)
    assert.match(layoutCss,/--line:\s*#e8e8e8/)
    assert.match(layoutCss,/--panel-line:\s*#d8d8d8/)
    assert.match(viewCss,/--paper:\s*#fcfdfb/)
    assert.match(viewCss,/--surface:\s*#ffffff/)
    assert.match(accountNav,/background:\s*#fcfdfb/)
    assert.match(appView,/background:\s*var\(--paper,#fcfdfb\)/)
    assert.match(binderCss,/\.collection\s*\{[^}]*border:\s*1px solid var\(--panel-line\)/)
    assert.match(layoutCss,/\.binderarea\s*\{[^}]*border:\s*1px solid var\(--panel-line\)/)
    assert.match(layoutCss,/\.detail\s*\{[^}]*border:\s*1px solid var\(--panel-line\)/)
    assert.match(layoutCss,/\.pocket\s*\{[^}]*border:\s*1px solid var\(--line\)/)
    assert.match(customizerCss,/\.custom-book \.pocket\s*\{[^}]*border-color:\s*var\(--line\)/)
    assert.match(viewCss,/--bookmark-edge:\s*#e8e8e8/)
    assert.match(viewCss,/\.price-selector select\s*\{[^}]*border:\s*1px solid var\(--line\)/)
    assert.match(viewCss,/\.page-bookmark-add\s*\{[^}]*border-color:\s*var\(--line\)/)
})

test('binder shelf uses the bookshelf view without view switches',()=>{
    assert.match(accountNav,/height:48px/)
    assert.doesNotMatch(viewSource,/<Teleport to="#accountBinderSlot">/)
    assert.match(viewSource,/class="champion-binders"/)
    assert.match(viewSource,/class="mini-binder"/)
    assert.doesNotMatch(viewSource,/aria-label="바인더 표시 방식"/)
    assert.match(viewSource,/book-side-prev/)
    assert.match(viewSource,/book-side-next/)
})

test('desktop page fits its three clear workspace columns into one viewport',()=>{
    assert.match(viewCss,/\.pocketbook\s*\{[^}]*min-height:\s*calc\(100dvh - 33px\)/)
    assert.match(layoutCss,/main\s*\{[^}]*padding:\s*6px var\(--page-gutter,\s*16px\) 8px/)
    assert.match(layoutCss,/@media \(min-width:\s*1180px\)[^]*?height:\s*max\(520px,\s*calc\(100dvh - 162px\)\)/)
    assert.match(layoutCss,/@media \(min-width:\s*1180px\)[^]*?footer\s*\{[^}]*display:\s*none/)
    assert.match(binderCss,/\.collection\s*\{[^}]*border:\s*1px solid var\(--panel-line\)/)
    assert.match(layoutCss,/\.binderarea\s*\{[^}]*border:\s*1px solid var\(--panel-line\)/)
    assert.match(layoutCss,/\.detail\s*\{[^}]*border:\s*1px solid var\(--panel-line\)/)
    assert.match(layoutCss,/\.workspace > \.binderarea \.book-stage\s*\{[^}]*max-width:\s*none/)
})

test('desktop workspace prioritizes the enlarged binder while keeping side panels aligned',()=>{
    assert.match(layoutCss,/grid-template-columns:\s*minmax\(190px,\s*212px\)\s+minmax\(640px,\s*1fr\)\s+minmax\(190px,\s*212px\)/)
    assert.match(layoutCss,/@media \(min-width:\s*1180px\).*?height:\s*max\(520px,\s*calc\(100dvh - 162px\)\)/)
    assert.match(layoutCss,/#library\s*\{[^}]*flex:\s*1/)
    assert.match(layoutCss,/\.workspace > \.binderarea \.book-stage\s*\{[^}]*max-width:\s*none[^}]*container-type:\s*size/)
    assert.match(layoutCss,/\.workspace > \.binderarea \.book\s*\{[^}]*height:\s*auto[^}]*width:\s*min\(100%,\s*var\(--book-fit-width\)\)/)
    assert.match(viewCss,/--book-fit-width[^:]*:\s*ratio\*100\+'cqh'/)
})

test('opened binder prioritizes card space over surrounding controls',()=>{
    assert.match(layoutCss,/\.binderarea\s*\{[^}]*padding:\s*10px/)
    assert.match(layoutCss,/\.toolbar\s*\{[^}]*gap:\s*10px[^}]*margin-bottom:\s*8px[^}]*padding-bottom:\s*8px/)
    assert.match(layoutCss,/\.toolbar select\s*\{[^}]*min-height:\s*34px[^}]*font-size:\s*11px/)
    assert.match(binderCss,/\.toolbar-button\s*\{[^}]*min-height:\s*34px[^}]*font-size:\s*10px/)
    assert.match(binderCss,/\.toolbar-button svg\s*\{[^}]*width:\s*14px[^}]*height:\s*14px/)
    assert.match(layoutCss,/\.page\s*\{[^}]*padding:\s*12px 10px 8px/)
    assert.match(layoutCss,/\.pagetop\s*\{[^}]*font-size:\s*11px[^}]*margin-bottom:\s*8px/)
    assert.match(viewCss,/\.page-bookmark-add\s*\{[^}]*min-height:\s*28px[^}]*font-size:\s*9px/)
    assert.match(layoutCss,/\.pockets\s*\{[^}]*gap:\s*10px/)
    assert.match(layoutCss,/@media \(min-width:\s*1500px\)[^]*?\.pockets\s*\{[^}]*gap:\s*10px/)
    assert.match(motionCss,/\.book-stage\s*\{[^}]*padding:\s*6px 6px calc\(var\(--book-depth,12px\) \+ 10px\)/)
    assert.match(layoutCss,/\.bookfooter\s*\{[^}]*margin-top:\s*6px/)
    assert.match(layoutCss,/\.center\s*\{[^}]*font-size:\s*9px/)
    assert.match(viewCss,/\.page-bookmark-add::before\s*\{[^}]*inset:\s*-8px -4px/)
    assert.match(viewCss,/\.book-stage\.has-bookmarks\s*\{[^}]*padding-right:\s*64px/)
    assert.match(viewCss,/\.bookmark-tabs\s*\{[^}]*width:\s*60px/)
    assert.match(viewCss,/\.bookmark-tab\s*\{[^}]*min-height:\s*36px/)
    assert.match(viewCss,/\.bookmark-tab b,\.bookmark-tab span\s*\{[^}]*font-size:\s*10px/)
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

test('workshop tab changes preserve the edited binder title, decoration and supported pocket layout on save',()=>{
    const component=new Function('normalizeTheme','STICKERS','coverStyle','contrastColor','fileImage','imageLayerStyle',script)(normalizeTheme,[],coverStyle,()=>'',async()=>({toDataURL:()=>image}),imageLayerStyle)
    const saved=[]
    const input={validity:{valid:true},setCustomValidity(){}}
    const ctx={...component.data(),$refs:{binderName:input,pageCount:input,dialog:{showModal(){}}},$emit:(name,value)=>saved.push({name,value})}
    const binder={id:'kept-binder',name:'나의 작은 컬렉션',cols:3,rows:2,pages:Array.from({length:8},()=>Array(9).fill(null)),theme:normalizeTheme({font:'serif',cover:'#b29dc9',stickers:[{symbol:'⭐',x:22,y:31}],imageLayers:[{src:image,x:41,y:63,width:42,rotation:17,frame:'round'}]})}
    component.methods.open.call(ctx,binder)
    for(const tab of ['style','decorate','basic'])ctx.activeTab=tab
    component.methods.submit.call(ctx)
    const result=saved.find(event=>event.name==='save').value
    assert.equal(result.id,binder.id)
    assert.equal(result.name,binder.name)
    assert.equal(result.layout,'3,2')
    assert.equal(result.pageCount,8)
    assert.deepEqual(result.theme,binder.theme)
    assert.notEqual(ctx.theme,binder.theme)
})
