import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const load=path=>import('data:text/javascript;base64,'+Buffer.from(readFileSync(new URL(path,import.meta.url),'utf8')).toString('base64'))
const catalog=await load('../src/lib/cardCatalog.js'),storage=await load('../src/lib/pocketbook.js')
const sources=[{url:'https://shop.example/card',title:'공식 포토카드'}],images=[{url:'https://cdn.example/card.jpg',sourceUrl:sources[0].url,title:'검색된 카드'}]
const make=(cardType='photo',researchSources=sources,researchImages=images)=>catalog.registrationRecord({form:{name:'나의 카드'},manual:true,scan:'data:image/jpeg;base64,YQ==',original:null,id:'one',cardType,researchSources,researchImages})
test('general photocard saves source metadata and thumbnails; Pokemon registration never does',()=>{
 assert.deepEqual(make().photocardResearch,{sources,images});assert.equal(make('pokemon').photocardResearch,undefined);assert.equal(make('photo',[],[]).photocardResearch,undefined)
})
test('unsafe and duplicate links are discarded, and thumbnails require a matching saved source',()=>{
 const card=make('photo',[...sources,...sources,{url:'javascript:alert(1)',title:'bad'},{url:'https://127.0.0.1/x',title:'private'}],[...images,...images,{url:'https://cdn.example/other.jpg',sourceUrl:'https://unrelated.example/card',title:'unmatched'}]);assert.deepEqual(card.photocardResearch,{sources,images})
})
test('research remains available after backup, server validation and collection reload',()=>{
 const {validateCollection}=require('../../backend/lib/personal-collections');const binder=storage.newBinder();const value={version:2,cards:[make()],binders:[binder],activeBinderId:binder.id};const raw=validateCollection(value);assert.deepEqual(storage.parseCollectionBackup(raw).cards[0].photocardResearch,{sources,images});assert.deepEqual(storage.readCollection({getItem:()=>raw}).cards[0].photocardResearch,{sources,images});assert.equal(storage.parseCollectionBackup(JSON.stringify({...value,cards:[{id:'old',name:'기존 카드'}]})).cards[0].photocardResearch,undefined)
})
test('malformed or unsafe saved research is rejected on both server and backup import',()=>{
 const {validateCollection}=require('../../backend/lib/personal-collections'),binder=storage.newBinder();for(const bad of [{sources:[{url:'javascript:alert(1)',title:'bad'}],images:[]},{sources,images:[{url:'https://localhost/x',sourceUrl:sources[0].url,title:'bad'}]},{sources,images:[{...images[0],sourceUrl:'https://elsewhere.example/card'}]},{sources:Array(9).fill(sources[0]),images:[]},{sources,images:Array(5).fill(images[0])},{sources:'wrong',images:[]}]){const value={version:2,cards:[{...make(),photocardResearch:bad}],binders:[binder],activeBinderId:binder.id};assert.throws(()=>validateCollection(value));assert.throws(()=>storage.parseCollectionBackup(JSON.stringify(value)))}
})
test('detail renders the saved image candidates and collapsible sources without a market panel for photo cards',async()=>{
 const Vue=require('vue'),{renderToString}=require('@vue/server-renderer'),text=readFileSync(new URL('../src/views/PocketbookView.vue',import.meta.url),'utf8');const start=text.indexOf('<section v-if="selectedCard.cardType === \'photo\'"');const research=text.slice(start,text.indexOf('</section>',start)+10);const market=text.match(/<section class="gallery-market"[^>]*>/)[0]+'CARD MARKET</section>';for(const type of ['photo','pokemon']){const html=await renderToString(Vue.createSSRApp({data:()=>({selectedCard:make(type)}),render:Vue.compile('<div>'+research+market+'</div>')}));assert.equal(html.includes('검색한 카드 정보'),type==='photo');assert.equal(html.includes('CARD MARKET'),type==='pokemon');if(type==='photo'){assert.match(html,/https:\/\/cdn.example\/card.jpg/);assert.match(html,/출처 링크 1개/);assert.match(html,/<details[^>]*>/);assert.ok(!/<details[^>]* open/.test(html))}}
})

test('submitting a general photocard passes its current search results into the saved card',()=>{
 const {parse}=require('@vue/compiler-sfc');const text=readFileSync(new URL('../src/components/pocketbook/CardRegistration.vue',import.meta.url),'utf8');const script=parse(text).descriptor.script.content.replace(/^import .*$/gm,'').replace('export default','return');const component=new Function('CardInfoFields','markRaw','registrationRecord',script)({},value=>value,catalog.registrationRecord);let saved;const ctx={...component.data(),step:3,registrationMode:'photo',form:{name:'테스트 카드'},photocardSources:sources,photocardImages:images,cropped:()=>({toDataURL:()=> 'data:image/jpeg;base64,YQ=='}),$emit:(name,value)=>{if(name==='register')saved=value}};component.methods.submit.call(ctx);assert.deepEqual(saved.photocardResearch,{sources,images})
})
