import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,access} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url),Vue=require('vue')
const {parse}=require('@vue/compiler-sfc'),{renderToString}=require('@vue/server-renderer')
const library=await readFile(new URL('../src/lib/pocketbook-template.js',import.meta.url),'utf8')
const mascots=JSON.parse(await readFile(new URL('../src/lib/theme-mascots.json',import.meta.url),'utf8'))
const picker=parse(await readFile(new URL('../src/components/account/ThemePicker.vue',import.meta.url),'utf8')).descriptor
function fixture(){
    const storage=new Map([['pocketbook-template-v1','sports']])
    const api=new Function('ref','mascots','localStorage',library.replace(/^import .*$/gm,'').replace(/\bexport /g,'')+';return {POCKETBOOK_TEMPLATES,pocketbookTemplate,setPocketbookTemplate,IDOL_CHARACTERS}')(Vue.ref,mascots,{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)})
    const component=new Function(...Object.keys(api),picker.script.content.replace(/^import .*$/gm,'').replace('export default','return'))(...Object.values(api))
    const focus=[],context={...component.data(),...component.methods,$nextTick:fn=>fn(),$refs:{trigger:{focus:()=>focus.push('trigger')},options:{querySelectorAll:()=>api.POCKETBOOK_TEMPLATES.map((_,i)=>({focus:()=>focus.push(i)}))}}}
    Object.defineProperty(context,'current',{get:()=>component.computed.current.call(context)})
    return {api,component,context,storage,focus}
}
test('header and profile pickers share persisted selection and reject unknown themes',()=>{
    const {api,component,context,storage}=fixture()
    assert.equal(context.choose('idol'),true)
    assert.equal(api.pocketbookTemplate.value,'idol')
    assert.equal(storage.get('pocketbook-template-v1'),'idol')
    assert.equal(component.computed.current.call({...context,themes:api.POCKETBOOK_TEMPLATES}).label,'아이돌')
    assert.equal(context.choose('unknown'),false)
    assert.equal(api.pocketbookTemplate.value,'idol')
})
test('keyboard arrows, Home, End, Escape and Tab preserve normal focus behavior',()=>{
    const {context,focus}=fixture(),event=key=>({key,preventDefault(){this.prevented=true}})
    context.navigate(event('ArrowDown'));assert.equal(context.open,true);assert.equal(focus.at(-1),1)
    context.navigate(event('ArrowDown'));assert.equal(focus.at(-1),2)
    context.navigate(event('End'));assert.equal(focus.at(-1),3)
    context.navigate(event('Home'));assert.equal(focus.at(-1),0)
    context.navigate(event('ArrowUp'));assert.equal(focus.at(-1),3)
    context.navigate(event('Escape'));assert.equal(context.open,false);assert.equal(focus.at(-1),'trigger')
    context.open=true;const tab=event('Tab');context.navigate(tab);assert.equal(context.open,true);assert.equal(tab.prevented,undefined)
    context.leave({currentTarget:{contains:()=>false},relatedTarget:{}});assert.equal(context.open,false)
})
test('the rendered dropdown shows four illustrated options and identifies the selected theme',async()=>{
    const {component}=fixture()
    component.render=Vue.compile(picker.template.content)
    component.data=()=>({open:true,focusIndex:1,themes:fixture().api.POCKETBOOK_TEMPLATES})
    const html=await renderToString(Vue.createSSRApp(component,{compact:true,pickerId:'test-theme-picker'}))
    assert.equal((html.match(/role="option"/g)||[]).length,4)
    assert.equal((html.match(/aria-selected="true"/g)||[]).length,1)
    assert.ok(html.includes('aria-expanded="true"'))
    assert.ok(html.includes('test-theme-picker-options'))
    assert.ok(!html.includes('/credits.html'))
})
test('all idol milestone characters are local background-free official illustrations',async()=>{
    const characters=fixture().api.IDOL_CHARACTERS
    assert.equal(characters.length,8)
    for(const character of characters){
        assert.match(character.src,/^\/themes\/mascots\/official\/[a-z0-9-]+\.png$/)
        assert.ok(character.source&&character.originalSha256)
        assert.equal(character.backgroundFree,true)
        await access(new URL('../public'+character.src,import.meta.url))
    }
})
