import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {parse}=require('@vue/compiler-sfc')
const source=await readFile(new URL('../src/lib/trainerJourney.js',import.meta.url),'utf8')
const {GYM_ROAD,CHAMPION_TARGET,getJourney}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)

test('all eight six-card badge thresholds use one shared configuration at every boundary',()=>{
 assert.deepEqual(GYM_ROAD.map(gym=>gym.threshold),[6,12,18,24,30,36,42,48])
 assert.equal(CHAMPION_TARGET,60)
 for(let i=0;i<GYM_ROAD.length;i++){
  const gym=GYM_ROAD[i],before=getJourney(gym.threshold-1),at=getJourney(gym.threshold)
  assert.equal(before.unlockedGymCount,i);assert.equal(before.nextGym.leader,gym.leader);assert.equal(before.remaining,1)
  assert.equal(at.unlockedGymCount,i+1);assert.equal(at.nextGym?.leader,GYM_ROAD[i+1]?.leader)
 }
 for(let count=0;count<=75;count++){
  const journey=getJourney(count)
  assert.equal(journey.unlockedGymCount,Math.min(8,Math.floor(count/6)))
  assert.equal(journey.isChampion,count>=60&&journey.unlockedGymCount===8)
  assert.equal(journey.championRemaining,Math.max(0,60-count))
 }
})

test('48–59 cards are FINAL BATTLE and only 60 with eight badges is champion',()=>{
 for(let count=48;count<60;count++){
  const journey=getJourney(count)
  assert.equal(journey.nextGym,null);assert.equal(journey.unlockedGymCount,8);assert.equal(journey.isChampion,false)
  assert.equal(journey.theme,'finale');assert.equal(journey.target,60);assert.equal(journey.remaining,60-count);assert.match(journey.label,/FINAL BATTLE/)
 }
 for(const count of [60,61,100]){assert.equal(getJourney(count).isChampion,true);assert.equal(getJourney(count).theme,'champion');assert.equal(getJourney(count).remaining,0)}
})

test('16 cards means two badges and Lt Surge in two more, with 44 until champion',()=>{
 const journey=getJourney(16)
 assert.equal(journey.nextGym.leader,'마티스');assert.equal(journey.theme,'electric');assert.equal(journey.unlockedGymCount,2)
 assert.equal(journey.remaining,2);assert.equal(journey.championRemaining,44)
 assert.equal(getJourney(0).nextGym.leader,'웅')
 for(const invalid of [-1,NaN,Infinity,undefined])assert.equal(getJourney(invalid).count,0)
})

const view=await readFile(new URL('../src/views/PocketbookView.vue',import.meta.url),'utf8')
const componentScript=parse(view).descriptor.script.content.replace(/^import[\s\S]*?from\s+['"][^'"]+['"]\s*/gm,'').replace('export default','return')
function registrationFixture(count,adapter){
 const names=['getJourney','BOOKMARK_COLORS','CollectionSprite','BinderShare','BinderEditor','CardRegistration','CardInfoFields','CardReferenceEditor','CollectionTracker','BinderCover','CardDetailPanel','GymBadgePanel','CardShowcase','JourneyBackdrop','coverStyle','ThemeArtwork']
 const component=new Function(...names,componentScript)(getJourney,{},...Array(14).fill({}))
 const notifications=[],ctx={...component.data(),cards:Array.from({length:count},(_,i)=>({id:String(i),name:'existing'})),collectionAdapter:adapter,$refs:{registration:{finish(){}}},transaction(change){change();return true},notify(...args){notifications.push(args)}}
 return {component,ctx,notifications}
}

test('registration confirms saving after flush without claiming binder placement progress',async()=>{
 let complete
 const adapter={flush:()=>new Promise(resolve=>{complete=resolve})}
 const {component,ctx,notifications}=registrationFixture(5,adapter)
 const work=component.methods.registerCard.call(ctx,{id:'new',name:'saved'})
 assert.equal(ctx.cards.length,6);assert.deepEqual(notifications,[]);assert.equal(ctx.registrationPending,true)
 complete();await work
 assert.equal(ctx.registrationPending,false);assert.match(notifications[0][0],/한 장이 추가/);assert.equal(notifications[0][1],true)
})

test('failed flush never shows discovery or badge success, and stale completions stay silent',async()=>{
 const failed=registrationFixture(59,{flush:async()=>{throw Error('offline')}})
 await failed.component.methods.registerCard.call(failed.ctx,{id:'new',name:'pending'})
 assert.equal(failed.notifications.length,1);assert.match(failed.notifications[0][0],/서버 저장/);assert.notEqual(failed.notifications[0][1],true)
 let complete
 const stale=registrationFixture(5,{flush:()=>new Promise(resolve=>{complete=resolve})})
 const work=stale.component.methods.registerCard.call(stale.ctx,{id:'new',name:'pending'})
 stale.ctx.registrationAlive=false;complete();await work
 assert.deepEqual(stale.notifications,[])
})

test('journey companions keep the same group through rerenders within each theme',async()=>{
 const text=await readFile(new URL('../src/components/pocketbook/JourneyBackdrop.vue',import.meta.url),'utf8')
 const setup=parse(text).descriptor.scriptSetup.content.replace(/^import .*$/gm,'')
 const props={cardCount:16,closed:true,collectionTemplate:'pokemon'},calls=[]
 const value=new Function('computed','defineProps','getJourney','selectCompanions',setup+';return {companions}')(
  fn=>({get value(){return fn()}}),()=>props,getJourney,(theme,count)=>{calls.push(theme);return Array.from({length:count},(_,i)=>({id:theme+i}))})
 const electric=value.companions.value
 props.cardCount=17
 assert.equal(value.companions.value,electric)
 props.cardCount=18
 assert.notEqual(value.companions.value,electric)
 props.cardCount=16
 assert.equal(value.companions.value,electric)
 assert.deepEqual(calls,['electric','grass'])
})

test('registration of sixty total cards does not award a binder champion and old adapters stay silent',async()=>{
 let complete
 const fixture=registrationFixture(59,{flush:()=>new Promise(resolve=>{complete=resolve})})
 const work=fixture.component.methods.registerCard.call(fixture.ctx,{id:'last',name:'champion'})
 assert.deepEqual(fixture.notifications,[])
 complete();await work
 assert.match(fixture.notifications[0][0],/한 장이 추가/)
 let finish
 const changed=registrationFixture(5,{flush:()=>new Promise(resolve=>{finish=resolve})})
 const pending=changed.component.methods.registerCard.call(changed.ctx,{id:'six',name:'badge'})
 changed.ctx.collectionAdapter={flush:async()=>{}}
 finish();await pending
 assert.deepEqual(changed.notifications,[])
})
