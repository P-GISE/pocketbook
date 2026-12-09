import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url),{parse}=require('@vue/compiler-sfc')
const source=readFileSync(new URL('../src/views/PocketbookView.vue',import.meta.url),'utf8')
const script=parse(source).descriptor.script.content.replace(/^import[\s\S]*?from\s+['"][^'"]+['"]\s*/gm,'').replace('export default','return')
const api=await import('data:text/javascript;base64,'+Buffer.from(readFileSync(new URL('../src/lib/pocketbook.js',import.meta.url),'utf8')).toString('base64'))
const deps={...api,getJourney:()=>({unlockedGymCount:0,isChampion:false}),catalogKey:()=>null}
for(const name of ['CollectionSprite','BinderShare','BinderEditor','CardRegistration','CardInfoFields','CardReferenceEditor','CollectionTracker','BinderCover','CardDetailPanel','GymBadgePanel','CardShowcase','JourneyBackdrop','ThemeArtwork'])deps[name]={}
const component=new Function(...Object.keys(deps),script)(...Object.values(deps))
function fixture(){
 const a={...api.newBinder('골드바'),id:'a'},b={...api.newBinder('두 번째'),id:'b'}
 const ctx={...component.data(),binders:[a,b],activeBinderId:'a',cards:[],$refs:{registration:{finish(){}}},transaction(change){change();return true},notify(){}}
 for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
 ctx.transaction=change=>{change();return true};ctx.notify=()=>{}
 for(const name of ['activeBinder','selectedCard','activeBinderCardCount','placedCardIds','drawerCards','selectedPlacementBinders','drawerPlacementNames','filteredCards','drawerPageCount','drawerPageCards'])Object.defineProperty(ctx,name,{get:()=>component.computed[name].call(ctx)})
 return {ctx,a,b}
}
test('default drawer follows registration binder, while all view includes every card',()=>{
 const {ctx,a,b}=fixture();ctx.cards=[{id:'one',name:'카드',registeredBinderId:'a'},{id:'two',name:'카드',registeredBinderId:'b'},{id:'legacy',name:'기존'},{id:'unplaced',name:'미배치'}];a.pages[0][0]='legacy';b.pages[0][0]='one'
 assert.deepEqual(ctx.drawerCards.map(c=>c.id),['one','legacy']);ctx.activeBinderId='b';assert.deepEqual(ctx.drawerCards.map(c=>c.id),['two']);ctx.drawerScope='all';assert.equal(ctx.drawerCards.length,4);ctx.search='미배치';assert.deepEqual(ctx.filteredCards.map(c=>c.id),['unplaced']);assert.equal(ctx.cards[0].registeredBinderId,'a')
})
test('registration and copies capture the active binder independently of placement',async()=>{
 const {ctx}=fixture();await ctx.registerCard({id:'one',name:'새 카드'});assert.equal(ctx.cards[0].registeredBinderId,'a');ctx.activeBinderId='b';ctx.addCopy();assert.equal(ctx.cards[1].registeredBinderId,'b');assert.equal(ctx.cards[0].registeredBinderId,'a');assert.equal(ctx.drawerCards.length,1)
})
test('actual placement names update on movement, renaming and removal',()=>{
 const {ctx,a,b}=fixture();a.pages[0][0]='one';a.pages[0][1]='one';b.pages[0][0]='one';assert.equal(ctx.drawerPlacementLabel('one'),'골드바 · 두 번째에 배치됨');a.name='변경된 이름';assert.match(ctx.drawerPlacementLabel('one'),/변경된 이름/);b.pages[0][0]=null;assert.equal(ctx.drawerPlacementLabel('one'),'변경된 이름에 배치됨');a.pages[0].fill(null);assert.equal(ctx.drawerPlacementLabel('one'),'미배치')
})
test('drawer scope and active binder changes reset pagination',()=>{
 const {ctx}=fixture();ctx.drawerPage=4;component.watch.drawerScope.call(ctx);assert.equal(ctx.drawerPage,1);ctx.drawerScope='all';ctx.drawerPage=3;ctx.cancelPageTurn=()=>{};component.watch.activeBinderId.call(ctx);assert.equal(ctx.drawerScope,'binder');assert.equal(ctx.drawerPage,1)
})
test('registration binder survives backup and local collection reload; deleted binders do not lose cards',()=>{
 const {a,b}=fixture();const value={version:2,cards:[{id:'one',name:'카드',registeredBinderId:'deleted'}],binders:[a,b],activeBinderId:'a'};const raw=JSON.stringify(value);assert.equal(api.parseCollectionBackup(raw).cards[0].registeredBinderId,'deleted');assert.equal(api.readCollection({getItem:()=>raw}).cards[0].registeredBinderId,'deleted')
})
test('server and backup validators reject malformed registration IDs without requiring a DB migration',()=>{
 const {validateCollection}=require('../../backend/lib/personal-collections');const {a}=fixture();const base={version:2,cards:[{id:'one',name:'카드',registeredBinderId:'a'}],binders:[a],activeBinderId:'a'};assert.equal(JSON.parse(validateCollection(base)).cards[0].registeredBinderId,'a');for(const bad of [{},[],0,-1,'','x'.repeat(201),'bad\u0000id']){const value=structuredClone(base);value.cards[0].registeredBinderId=bad;assert.throws(()=>validateCollection(value));assert.throws(()=>api.parseCollectionBackup(JSON.stringify(value)))}
})
test('rendered drawer retains all-card toggle and placement tooltip without replacing the selection star',async()=>{
 const Vue=require('vue'),{renderToString}=require('@vue/server-renderer');const {ctx,a}=fixture();ctx.cards=[{id:'one',name:'카드',image:'/card.jpg',registeredBinderId:'a'}];ctx.selectedId='one';a.pages[0][0]='one';ctx.themePresentation={collectionKicker:'COLLECTION',drawerTitle:'내 카드 서랍'}
 const template=source.slice(source.indexOf('<aside'),source.indexOf('</aside>')+8);const view=Vue.createSSRApp({setup:()=>ctx,render:Vue.compile(template)});const html=await renderToString(view);assert.match(html,/전체 등록 카드 보기/);assert.doesNotMatch(html,/drawer-selected-location/);assert.match(html,/골드바에 배치됨/);assert.doesNotMatch(html,/바인더에 배치됨/)
})

test('collection count and badge progress follow actual unique cards in the active binder, never all-view state',()=>{
 const {ctx,a,b}=fixture();ctx.cards=Array.from({length:15},(_,i)=>({id:'c'+i,name:'카드 '+i}));a.pages[0][0]='c0';a.pages[0][1]='c1';a.pages[0][2]='c1';a.pages[0][3]='missing';b.pages[0]=Array.from({length:9},(_,i)=>'c'+i);assert.equal(ctx.activeBinderCardCount,2);ctx.drawerScope='all';assert.equal(ctx.activeBinderCardCount,2);ctx.activeBinderId='b';assert.equal(ctx.activeBinderCardCount,9);ctx.gymRoad=[{threshold:6},{threshold:12}];assert.equal(component.computed.unlockedGymCount.call(ctx),1);assert.equal(component.computed.nextGym.call(ctx).threshold,12);b.pages[0].fill(null);assert.equal(ctx.activeBinderCardCount,0)
})
test('banner, backdrop and badges use the same active binder count',()=>{
 assert.match(source,/<strong>\{\{ activeBinderCardCount \}\}<\/strong>/);assert.match(source,/<JourneyBackdrop[^>]*:card-count="activeBinderCardCount"/);assert.match(source,/<GymBadgePanel[^>]*:card-count="activeBinderCardCount"/)
})

test('card detail places real binder names below the title and shows an unplaced state',async()=>{
 const Vue=require('vue'),{renderToString}=require('@vue/server-renderer');const {ctx,a,b}=fixture();ctx.cards=[{id:'one',name:'상세 카드'}];ctx.selectedId='one';const start=source.indexOf('<div class="gallery-info-heading"');const template=source.slice(start,source.indexOf('<form v-if="detailDraft"',start));const render=Vue.compile(template);const html=()=>renderToString(Vue.createSSRApp({setup:()=>ctx,render}));let text=await html();assert.match(text,/배치 바인더/);assert.match(text,/미배치/);a.pages[0][0]='one';b.pages[0][0]='one';text=await html();assert.match(text,/class="gallery-binder-tab"[^>]*>골드바/);assert.match(text,/class="gallery-binder-tab"[^>]*>두 번째/);assert.ok(text.indexOf('상세 카드')<text.indexOf('배치 바인더'))
})

test('placement tabs keep each binder identity and original cover color even when names match',()=>{
 const {ctx,a,b}=fixture();ctx.cards=[{id:'one',name:'카드'}];ctx.selectedId='one';a.name=b.name='같은 이름';a.theme.cover='#dd0000';b.theme.cover='#0044aa';a.pages[0][0]=b.pages[0][0]='one';assert.equal(ctx.selectedPlacementBinders.length,2);assert.deepEqual(ctx.selectedPlacementBinders.map(b=>b.theme.cover),['#dd0000','#0044aa'])
})
