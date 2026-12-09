import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {parse}=require('@vue/compiler-sfc')
const script=parse(readFileSync(new URL('../src/components/pocketbook/CardRegistration.vue',import.meta.url),'utf8')).descriptor.script.content.replace(/^import .*$/gm,'').replace('export default','return')
const component=new Function('CardInfoFields','markRaw',script)({},value=>value)
function setup(){
 const requests=[]
 const ctx={...component.data(),marketOwnerId:'qa',registrationMode:'photo',step:3,$refs:{dialog:{open:true}},cropped:()=>({toDataURL:()=> 'data:image/jpeg;base64,YQ=='}),$axios:{post:(url,body,config)=>new Promise((resolve,reject)=>requests.push({url,body,config,resolve,reject}))}}
 for(const [key,value] of Object.entries(component.methods))ctx[key]=value.bind(ctx)
 ctx.cropped=()=>({toDataURL:()=> 'data:image/jpeg;base64,YQ=='})
 return {ctx,requests}
}
test('automatic photo research fills sourced fields while preserving edits made during search',async()=>{
 const {ctx,requests}=setup();const task=ctx.findPhotocard();
 assert.equal(ctx.photocardBusy,true);assert.equal(requests.length,1)
 assert.equal(require('axios').create({baseURL:'/api'}).getUri({url:requests[0].url}),'/api/auth/photocard-search')
 ctx.form.person='사용자 입력'
 requests[0].resolve({data:{fields:{name:'앨범 카드',person:'출처 멤버',clue:'앨범 A'},sources:[{url:'https://example.com/card',title:'상품'}]}})
 await task;assert.equal(ctx.form.name,'앨범 카드');assert.equal(ctx.form.person,'사용자 입력');assert.equal(ctx.form.clue,'앨범 A');assert.equal(ctx.photocardBusy,false)
})
test('leaving the step cancels research and prevents a stale result changing the form',async()=>{
 const {ctx,requests}=setup();const task=ctx.findPhotocard();ctx.cancelPhotocard();
 assert.equal(requests[0].config.signal.aborted,true)
 requests[0].resolve({data:{fields:{name:'늦은 결과'},sources:[{url:'https://example.com'}]}})
 await task;assert.equal(ctx.form.name,'')
})
test('missing API settings leave manual entry usable with an honest status',async()=>{
 const {ctx,requests}=setup();const task=ctx.findPhotocard();requests[0].reject({response:{status:503,data:{error:'사진 검색 API가 아직 설정되지 않았어요.'}}});await task
 assert.equal(ctx.photocardBusy,false);assert.equal(ctx.form.name,'');assert.match(ctx.photocardStatus,/설정/)
})


test('finishing the photo edit starts research automatically without a separate search action',async()=>{
 const {ctx,requests}=setup()
 ctx.photo={};ctx.step=2;ctx.stopCamera=()=>{};ctx.cancelCatalog=()=>{};ctx.$nextTick=()=>{}
 ctx.goStep(3)
 assert.equal(ctx.step,3);assert.equal(ctx.manualInfo,true);assert.equal(requests.length,1)
 requests[0].resolve({data:{fields:{name:'자동 입력'},sources:[{url:'https://example.com/card'}]}})
 await new Promise(resolve=>setImmediate(resolve));assert.equal(ctx.form.name,'자동 입력')
})

test('replacing a photo clears its old fields and candidates before applying new search results',async()=>{
 const {ctx,requests}=setup();ctx.draw=()=>{}
 const first=ctx.findPhotocard()
 requests[0].resolve({data:{fields:{name:'old card',person:'old member',clue:'old album',memo:'old memo'},sources:[{url:'https://example.com/old'}],images:[{url:'https://example.com/old.jpg'}]}})
 await first
 ctx.setPhoto({toDataURL:()=> 'new photo'})
 assert.deepEqual(ctx.form,{name:'',person:'',clue:'',memo:''})
 assert.deepEqual(ctx.photocardImages,[]);assert.deepEqual(ctx.photocardSources,[]);assert.equal(ctx.photocardStatus,'')
 const second=ctx.findPhotocard()
 requests[1].resolve({data:{fields:{name:'new card',person:'new member',clue:'new album',memo:'new memo'},sources:[{url:'https://example.com/new'}]}})
 await second;assert.equal(ctx.form.person,'new member');assert.equal(ctx.form.name,'new card')
})
test('a late search for the previous photo cannot refill a replacement photo',async()=>{
 const {ctx,requests}=setup();ctx.draw=()=>{}
 const first=ctx.findPhotocard();ctx.setPhoto({toDataURL:()=> 'new photo'})
 requests[0].resolve({data:{fields:{name:'old card'},sources:[{url:'https://example.com/old'}]}})
 await first;assert.equal(ctx.form.name,'')
})
test('correcting the same photo preserves manually edited information',()=>{
 const {ctx}=setup();ctx.draw=()=>{};ctx.form.person='manual member'
 ctx.setPhoto({},true);assert.equal(ctx.form.person,'manual member')
})

test('turning off external search finishes editing without sending the photo',()=>{
 const {ctx,requests}=setup()
 ctx.photo={};ctx.step=2;ctx.photocardAutoSearch=false;ctx.stopCamera=()=>{};ctx.cancelCatalog=()=>{};ctx.$nextTick=()=>{}
 ctx.goStep(3)
 assert.equal(ctx.step,3);assert.equal(ctx.manualInfo,true);assert.equal(requests.length,0)
 assert.match(ctx.photocardStatus,/외부.*전송하지/)
})

test('Pokemon no-match fallback registers manually without starting external photo search',()=>{
 const {ctx,requests}=setup()
 ctx.registrationMode='pokemon';ctx.cancelCatalog=()=>{};ctx.cancelReferenceSearch=()=>{};ctx.$nextTick=()=>{}
 ctx.usePhotoRegistration()
 assert.equal(ctx.registrationMode,'photo');assert.equal(requests.length,0)
 assert.equal(ctx.photocardAutoSearch,false);assert.match(ctx.photocardStatus,/직접 입력/)
})

test('photo registration keeps automatic research without an extra checkbox or a long source list',async()=>{
 const Vue=require('vue'),{renderToString}=require('@vue/server-renderer')
 const descriptor=parse(readFileSync(new URL('../src/components/pocketbook/CardRegistration.vue',import.meta.url),'utf8')).descriptor
 const render=Vue.compile(descriptor.template.content)
 const presentation={scanner:{},collectionKicker:''}
 async function html(step){
  const view={...component,render,components:{CardInfoFields:{render:()=>null}},computed:{presentation:()=>presentation,scanner:()=>({}),themeKey:()=> 'general'},data:()=>({...component.data(),registrationMode:'photo',step,photocardSources:[{url:'https://example.com/source-only',title:'사진 없는 원문 출처'}],photocardImages:[]})}
  return renderToString(Vue.createSSRApp(view))
 }
 const edit=await html(2)
 assert.doesNotMatch(edit,/사진으로 카드 정보 자동 검색|photocard-search-choice|선택한 상태로 다음 단계/)
 const result=await html(3)
 assert.doesNotMatch(result,/카드 정보 검색 출처|사진 없는 원문 출처|photocard-sources/)
})

test('explicitly choosing a new general photocard restores automatic research after Pokemon manual fallback',()=>{
 const {ctx}=setup();ctx.photocardAutoSearch=false;ctx.goStep=step=>{ctx.step=step};ctx.chooseCardType('photo');assert.equal(ctx.photocardAutoSearch,true);assert.equal(ctx.step,1);ctx.chooseCardType('pokemon');assert.equal(ctx.photocardAutoSearch,false)
})

test('photo research uses a neutral loading message with no elapsed-time timer',async()=>{
 const {ctx,requests}=setup();const pending=ctx.findPhotocard();assert.equal(ctx.photocardStatus,'카드 정보를 찾고 있어요.');assert.equal(ctx.photocardBusy,true);assert.equal(ctx.photocardElapsedTimer,undefined);requests[0].resolve({data:{fields:{},sources:[]}});await pending;assert.equal(ctx.photocardBusy,false)
})
test('photo loading indicator is a rotating circle rather than elapsed seconds',()=>{
 const text=readFileSync(new URL('../src/components/pocketbook/CardRegistration.vue',import.meta.url),'utf8');assert.match(text,/v-if="photocardBusy" class="photocard-spinner" aria-hidden="true"/);assert.match(text,/@keyframes photocard-spin/);assert.doesNotMatch(text,/photocardElapsed|초 경과/)
})
