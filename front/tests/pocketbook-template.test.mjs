import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'

const require=createRequire(import.meta.url)
const Vue=require('vue')
const {renderToString}=require('@vue/server-renderer')
const {parse,compileScript,compileTemplate}=require('@vue/compiler-sfc')
const source=await readFile(new URL('../src/lib/pocketbook-template.js',import.meta.url),'utf8')
const mascots=JSON.parse(await readFile(new URL('../src/lib/theme-mascots.json',import.meta.url),'utf8'))
const journeySource=await readFile(new URL('../src/lib/trainerJourney.js',import.meta.url),'utf8')
const {GYM_ROAD,getJourney}=await import('data:text/javascript;base64,'+Buffer.from(journeySource).toString('base64'))
function moduleWith(storage){
    const script=source.replace(/^import .*$/gm,'').replace(/\bexport /g,'')
    return new Function('ref','localStorage','mascots',script+';return {POCKETBOOK_TEMPLATES,pocketbookTemplate,setPocketbookTemplate,templatePresentation,templateRoute,binderPalette:typeof binderPalette === "function" ? binderPalette : null}')(Vue.ref,storage,mascots)
}
function memoryStorage(value){
    const map=new Map(value===undefined?[]:[['pocketbook-template-v1',value]])
    return {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),map}
}

test('registration follows the selected theme without changing the card processing mode',async()=>{
    const api=moduleWith(memoryStorage())
    const parsed=parse(await readFile(new URL('../src/components/pocketbook/CardRegistration.vue',import.meta.url),'utf8')).descriptor
    const script=parsed.script.content.replace(/^import .*$/gm,'').replace('export default','return')
    const component=new Function('pocketbookTemplate','templatePresentation','CardInfoFields',script)(api.pocketbookTemplate,api.templatePresentation,{template:'<div></div>'})
    const data=component.data
    component.data=()=>({...data(),step:1,registrationMode:'photo'})
    component.render=Vue.compile(parsed.template.content)
    for(const {value} of api.POCKETBOOK_TEMPLATES){
        api.setPocketbookTemplate(value)
        const html=await renderToString(Vue.createSSRApp(component))
        const scanner=api.templatePresentation(value).scanner
        assert.ok(html.includes(`data-theme="${value}"`))
        for(const key of ['title','intro','captureTitle','ready','photoKind'])assert.ok(html.includes(scanner[key]),`${value} ${key}`)
        assert.equal(html.includes('<strong>카드 한 장을 준비해주세요</strong>'),value==='pokemon')
        assert.match(html,/accept="image\/\*"/)
        assert.match(html,/카메라 촬영/)
    }
})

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

test('idol milestones use distinct official character illustrations without group photographs',()=>{
    const api=moduleWith(memoryStorage())
    const idol=api.templateRoute('idol',GYM_ROAD)
    assert.ok(idol.every(stop=>/^\/themes\/mascots\/official\//.test(stop.character?.src || '') && !stop.photo && !stop.artist))
    assert.equal(new Set(idol.map(stop=>stop.character.id)).size,8)
    assert.ok(new Set(idol.map(stop=>stop.character.team)).size>=5)
    for(const stop of idol){
        assert.equal(stop.character.artwork,'official-basic-character')
        assert.doesNotMatch(stop.character.assetKind || '',/photograph/)
    }
    const general=api.templateRoute('general',GYM_ROAD)
    assert.ok(general.every(stop=>stop.symbol&&!/^\d+$/.test(stop.symbol)))
    assert.ok(general.some(stop=>/[⭐🌟💛💗❤️]/u.test(stop.symbol)))
})

test('binder accents accept only hex colors and leave theme selection and saved data intact',()=>{
    const storage=memoryStorage('sports'),api=moduleWith(storage)
    assert.equal(typeof api.binderPalette,'function')
    assert.deepEqual(api.binderPalette('#ab12EF'),{'--binder-accent':'#ab12ef'})
    assert.deepEqual(api.binderPalette('#fff'),{'--binder-accent':'#ffffff'})
    for(const invalid of [null,undefined,'red','url(https://example.com)','var(--evil)','#12345678',{}]) {
        assert.deepEqual(api.binderPalette(invalid),{'--binder-accent':'#bc8f94'})
    }
    assert.equal(api.pocketbookTemplate.value,'sports')
    assert.equal(storage.map.size,1)
})

test('each theme supplies its own navigation, profile and collection vocabulary',()=>{
    const api=moduleWith(memoryStorage())
    const names=new Set()
    for(const theme of ['pokemon','sports','idol','general']) {
        const view=api.templatePresentation(theme)
        for(const field of ['navKicker','navTitle','profileTitle','profileKicker','drawerTitle','collectionKicker','stageLabel','loginTitle','signupTitle']) assert.ok(view[field],theme+': '+field)
        names.add(view.profileTitle)
        if(theme!=='pokemon') assert.doesNotMatch(Object.values(view).join(' '),/포켓몬|트레이너|체육관|KANTO|TRAINER/)
    }
    assert.equal(names.size,4)
})

const badgeSource=await readFile(new URL('../src/components/pocketbook/GymBadgePanel.vue',import.meta.url),'utf8')
const badge=parse(badgeSource).descriptor

test('every theme renders Current Journey with its own next goal and shared collection progress',async()=>{
    const api=moduleWith(memoryStorage())
    const text=await readFile(new URL('../src/components/pocketbook/JourneyBackdrop.vue',import.meta.url),'utf8')
    const parsed=parse(text).descriptor
    const setup=parsed.scriptSetup.content.replace(/^import .*$/gm,'')
    for(const theme of ['pokemon','sports','idol','general'])for(const count of [0,2,6,16,48,59,60]){
        const props={collectionTemplate:theme,cardCount:count,closed:true}
        const values=new Function('computed','defineProps','getJourney','GYM_ROAD','selectCompanions','templatePresentation','templateRoute',setup+';return {journey,presentation,nextStop,journeyLabel,journeyHint,companions}')(
            Vue.computed,()=>props,getJourney,GYM_ROAD,()=>[{id:1,src:'/pokemon.png'}],api.templatePresentation,api.templateRoute)
        const html=await renderToString(Vue.createSSRApp({setup:()=>({...props,...values}),render:Vue.compile(parsed.template.content)}))
        const journey=getJourney(count),next=api.templateRoute(theme,GYM_ROAD).find(stop=>count<stop.threshold)
        const expected=theme==='pokemon'?journey.label:next?'다음 목표 · '+next.leader:api.templatePresentation(theme).finaleTitle+(journey.isChampion?' 달성':' 도전')
        assert.ok(html.includes('CURRENT JOURNEY'),theme)
        assert.ok(html.includes(expected),theme+' '+count)
        assert.ok(html.includes(`카드 ${count} / ${journey.target}장`))
        assert.ok(html.includes(`value="${Math.min(count,journey.target)}" max="${journey.target}"`))
        assert.equal(html.includes('journey-companions'),theme==='pokemon')
        if(theme!=='pokemon'){
            assert.ok(html.includes(api.templatePresentation(theme).stageLabel))
            assert.doesNotMatch(html,/웅|체육관|챔피언|다음 배지/)
        }
    }
    const parent=await readFile(new URL('../src/views/PocketbookView.vue',import.meta.url),'utf8')
    assert.match(parent,/<JourneyBackdrop :collection-template="pocketbookTemplate"/)
})
async function renderBadge(collectionTemplate,cardCount=16){
    const api=moduleWith(memoryStorage())
    const props={collectionTemplate,cardCount,gyms:GYM_ROAD,nextGym:getJourney(cardCount).nextGym,unlockedGymCount:getJourney(cardCount).unlockedGymCount}
    const setup=badge.scriptSetup.content.replace(/^import .*$/gm,'')
    const values=new Function('computed','defineProps','getJourney','templatePresentation','templateRoute',setup+';return {journey,presentation,stops,nextStop}')(
        Vue.computed,()=>props,getJourney,api.templatePresentation,api.templateRoute)
    return renderToString(Vue.createSSRApp({setup:()=>({...props,...values}),render:Vue.compile(badge.template.content)}))
}
test('actual badges render Pokemon sprites, idol characters or themed symbols with unchanged progress',async()=>{
    const api=moduleWith(memoryStorage())
    for(const theme of ['pokemon','sports','idol','general']){
        const html=await renderBadge(theme)
        assert.ok(html.includes(api.templatePresentation(theme).routeTitle))
        assert.ok(html.includes(api.templatePresentation(theme).routeAriaLabel))
        assert.equal((html.match(/<details class="gym-stop/g)||[]).length,8)
        assert.equal((html.match(/is-cleared/g)||[]).length,2)
        assert.equal((html.match(/<img\b/g)||[]).length,theme==='pokemon'?9:theme==='idol'?8:0)
        assert.ok(!html.includes('사진 출처'))
        assert.ok(!html.includes('그룹 사진'))
        assert.ok(html.includes('60장'))
        assert.ok(html.includes('2장'))
    }
    assert.ok((await renderBadge('sports',60)).includes('레전드 달성'))
    assert.ok((await renderBadge('idol',60)).includes('앤코어 달성'))
})

test('the four updated Vue components compile without template errors',async()=>{
    for(const file of ['App.vue','components/account/AccountNav.vue','components/account/ThemePicker.vue','components/pocketbook/ThemeArtwork.vue','components/pocketbook/ThemeMascots.vue','views/AccountView.vue','views/PocketbookView.vue','components/pocketbook/GymBadgePanel.vue']){
        const text=await readFile(new URL('../src/'+file,import.meta.url),'utf8')
        const {descriptor,errors}=parse(text)
        assert.deepEqual(errors,[])
        const script=compileScript(descriptor,{id:'theme-'+file})
        assert.deepEqual(compileTemplate({source:descriptor.template.content,id:'theme-'+file,compilerOptions:{bindingMetadata:script.bindings}}).errors,[])
    }
})

test('header and root follow the shared theme while hiding Pokemon decoration in other themes',async()=>{
    const api=moduleWith(memoryStorage())
    const account={ready:true,user:null}
    const headerText=await readFile(new URL('../src/components/account/AccountNav.vue',import.meta.url),'utf8')
    const header=parse(headerText).descriptor
    const script=header.script.content.replace(/^import .*$/gm,'').replace('export default','return')
    const component=new Function('accountState','TrainerRestingPlace','pocketbookTemplate','templatePresentation','ThemePicker','ThemeMascots',script)(
        account,{template:'<div data-testid="resting-pokemon"></div>'},api.pocketbookTemplate,api.templatePresentation,{template:'<button aria-label="화면 테마 선택">테마</button>'},{template:'<div data-testid="theme-mascots"></div>'})
    component.components.RouterLink={props:['to'],template:'<a :href="to"><slot/></a>'}
    component.render=Vue.compile(header.template.content)
    const appText=await readFile(new URL('../src/App.vue',import.meta.url),'utf8')
    const appScript=parse(appText).descriptor.script.content.replace(/^import .*$/gm,'').replace('export default','return')
    const root=new Function('AccountNav','accountState','pocketbookTemplate',appScript)(component,{ready:true,user:null},api.pocketbookTemplate)
    for(const user of [null,{id:'theme-user',nickname:'테마 사용자'}]){
        account.user=user
        for(const {value,label} of [...api.POCKETBOOK_TEMPLATES,api.POCKETBOOK_TEMPLATES[0]]){
            api.setPocketbookTemplate(value)
            assert.equal(root.computed.pocketbookTemplate(),value)
            const html=await renderToString(Vue.createSSRApp(component))
            assert.ok(html.includes('aria-label="화면 테마 선택"'))
            assert.ok(html.includes('화면 테마 선택'))
            assert.equal(html.includes('data-testid="resting-pokemon"'),value==='pokemon')
            assert.equal(html.includes('마이페이지'),Boolean(user))
            assert.equal(html.includes('회원가입'),!user)
        }
    }
})
