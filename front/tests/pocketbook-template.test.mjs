import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'

const require=createRequire(import.meta.url)
const Vue=require('vue')
const {renderToString}=require('@vue/server-renderer')
const {parse,compileScript,compileTemplate}=require('@vue/compiler-sfc')
const source=await readFile(new URL('../src/lib/pocketbook-template.js',import.meta.url),'utf8')
const journeySource=await readFile(new URL('../src/lib/trainerJourney.js',import.meta.url),'utf8')
const {GYM_ROAD,getJourney}=await import('data:text/javascript;base64,'+Buffer.from(journeySource).toString('base64'))
function moduleWith(storage){
    const script=source.replace(/^import .*$/gm,'').replace(/\bexport /g,'')
    return new Function('ref','localStorage',script+';return {POCKETBOOK_TEMPLATES,pocketbookTemplate,setPocketbookTemplate,templatePresentation,templateRoute}')(Vue.ref,storage)
}
function memoryStorage(value){
    const map=new Map(value===undefined?[]:[['pocketbook-template-v1',value]])
    return {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),map}
}

test('four original theme choices persist across reload and reject unknown values without writes',()=>{
    const storage=memoryStorage(),api=moduleWith(storage)
    assert.deepEqual(api.POCKETBOOK_TEMPLATES.map(t=>t.value),['pokemon','sports','idol','general'])
    assert.equal(api.pocketbookTemplate.value,'pokemon')
    for(const {value} of api.POCKETBOOK_TEMPLATES){
        assert.equal(api.setPocketbookTemplate(value),true)
        assert.equal(api.pocketbookTemplate.value,value)
        assert.equal(moduleWith(storage).pocketbookTemplate.value,value)
    }
    for(const invalid of ['',null,undefined,'constructor','__proto__','unknown',{}]){
        assert.equal(api.setPocketbookTemplate(invalid),false)
        assert.equal(api.pocketbookTemplate.value,'general')
        assert.equal(storage.map.get('pocketbook-template-v1'),'general')
    }
})

test('invalid stored values and unavailable storage keep a usable default or current-session selection',()=>{
    for(const value of ['',null,'invalid','constructor','__proto__'])assert.equal(moduleWith(memoryStorage(value)).pocketbookTemplate.value,'pokemon')
    for(const storage of [undefined,{getItem(){throw Error('blocked')},setItem(){throw Error('quota')}}]){
        const api=moduleWith(storage)
        assert.equal(api.pocketbookTemplate.value,'pokemon')
        assert.equal(api.setPocketbookTemplate('sports'),true)
        assert.equal(api.pocketbookTemplate.value,'sports')
    }
})

test('theme route skins retain every current six-card threshold and the sixty-card goal',()=>{
    const api=moduleWith(memoryStorage())
    assert.equal(api.templateRoute('pokemon',GYM_ROAD),GYM_ROAD)
    assert.equal(api.templateRoute('constructor',GYM_ROAD),GYM_ROAD)
    assert.equal(api.templatePresentation('constructor').title,'챔피언 로드')
    for(const theme of ['sports','idol','general']){
        const route=api.templateRoute(theme,GYM_ROAD)
        assert.deepEqual(route.map(stop=>stop.threshold),[6,12,18,24,30,36,42,48])
        for(let count=0;count<=60;count++){
            assert.equal(route.filter(stop=>count>=stop.threshold).length,getJourney(count).unlockedGymCount)
            assert.equal(getJourney(count).championTarget,60)
        }
        assert.ok(route.every(stop=>stop.symbol&&!stop.sprite))
    }
})

const badgeSource=await readFile(new URL('../src/components/pocketbook/GymBadgePanel.vue',import.meta.url),'utf8')
const badge=parse(badgeSource).descriptor
async function renderBadge(collectionTemplate,cardCount=16){
    const api=moduleWith(memoryStorage())
    const props={collectionTemplate,cardCount,gyms:GYM_ROAD,nextGym:getJourney(cardCount).nextGym,unlockedGymCount:getJourney(cardCount).unlockedGymCount}
    const setup=badge.scriptSetup.content.replace(/^import .*$/gm,'')
    const values=new Function('computed','defineProps','getJourney','templatePresentation','templateRoute',setup+';return {journey,presentation,stops,nextStop}')(
        Vue.computed,()=>props,getJourney,api.templatePresentation,api.templateRoute)
    return renderToString(Vue.createSSRApp({setup:()=>({...props,...values}),render:Vue.compile(badge.template.content)}))
}
test('actual badge component renders the selected themed route and only Pokemon renders character images',async()=>{
    const api=moduleWith(memoryStorage())
    for(const theme of ['pokemon','sports','idol','general']){
        const html=await renderBadge(theme)
        assert.ok(html.includes(api.templatePresentation(theme).routeTitle))
        assert.ok(html.includes(api.templatePresentation(theme).routeAriaLabel))
        assert.equal((html.match(/<details\b/g)||[]).length,8)
        assert.equal((html.match(/is-cleared/g)||[]).length,2)
        assert.equal((html.match(/<img\b/g)||[]).length,theme==='pokemon'?9:0)
        assert.ok(html.includes('60장'))
        assert.ok(html.includes('2장'))
    }
    assert.ok((await renderBadge('sports',60)).includes('레전드 달성'))
    assert.ok((await renderBadge('idol',60)).includes('앤코어 달성'))
})

test('the four updated Vue components compile without template errors',async()=>{
    for(const file of ['App.vue','components/account/AccountNav.vue','views/PocketbookView.vue','components/pocketbook/GymBadgePanel.vue']){
        const text=await readFile(new URL('../src/'+file,import.meta.url),'utf8')
        const {descriptor,errors}=parse(text)
        assert.deepEqual(errors,[])
        const script=compileScript(descriptor,{id:'theme-'+file})
        assert.deepEqual(compileTemplate({source:descriptor.template.content,id:'theme-'+file,compilerOptions:{bindingMetadata:script.bindings}}).errors,[])
    }
})

test('the actual header change handler updates the shared root theme and hides Pokemon decoration',async()=>{
    const api=moduleWith(memoryStorage())
    const account={ready:true,user:null}
    const headerText=await readFile(new URL('../src/components/account/AccountNav.vue',import.meta.url),'utf8')
    const header=parse(headerText).descriptor
    const script=header.script.content.replace(/^import .*$/gm,'').replace('export default','return')
    const component=new Function('accountState','TrainerRestingPlace','pocketbookTemplate','setPocketbookTemplate','POCKETBOOK_TEMPLATES',script)(
        account,{template:'<div data-testid="resting-pokemon"></div>'},api.pocketbookTemplate,api.setPocketbookTemplate,api.POCKETBOOK_TEMPLATES)
    component.components.RouterLink={props:['to'],template:'<a :href="to"><slot/></a>'}
    component.render=Vue.compile(header.template.content)
    const appText=await readFile(new URL('../src/App.vue',import.meta.url),'utf8')
    const appScript=parse(appText).descriptor.script.content.replace(/^import .*$/gm,'').replace('export default','return')
    const root=new Function('AccountNav','accountState','pocketbookTemplate',appScript)(component,{ready:true,user:null},api.pocketbookTemplate)
    for(const user of [null,{id:'theme-user',nickname:'테마 사용자'}]){
        account.user=user
        for(const {value,label} of [...api.POCKETBOOK_TEMPLATES,api.POCKETBOOK_TEMPLATES[0]]){
            component.methods.changePocketbookTemplate({target:{value}})
            assert.equal(root.computed.pocketbookTemplate(),value)
            const html=await renderToString(Vue.createSSRApp(component))
            assert.ok(html.includes('aria-label="화면 테마 선택"'))
            assert.equal((html.match(/<option\b/g)||[]).length,4)
            assert.ok(html.includes(label))
            assert.equal(html.includes('data-testid="resting-pokemon"'),value==='pokemon')
            assert.equal(html.includes('마이페이지'),Boolean(user))
            assert.equal(html.includes('회원가입'),!user)
        }
    }
})
