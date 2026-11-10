import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const source=await readFile(new URL('../src/views/CatalogView.vue',import.meta.url),'utf8')
const script="const recognitionSummary=()=>'';\n"+source.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm,'').replace('export default','return')

function searchPage() {
    const component=new Function('normalizeCatalog','priceSummary',script)(payload=>payload.cards,()=>{})
    const requests=[]
    const ctx={...component.data(),$axios:{get:(url,options)=>new Promise((resolve,reject)=>requests.push({url,...options,resolve,reject}))}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    return {component,ctx,requests}
}

test('mounting or submitting whitespace does not search, and clearing cancels pending results',async()=>{
    const {component,ctx,requests}=searchPage()
    component.mounted.call(ctx)
    assert.equal(requests.length,0)
    assert.match(ctx.searchStatus,/입력해 검색/)
    ctx.query='나오하'
    const pending=ctx.load(true)
    ctx.query='   '
    await ctx.load(true)
    assert.equal(requests.length,1)
    assert.equal(requests[0].signal.aborted,true)
    requests[0].resolve({data:{cards:[{id:'stale'}],hasMore:true,nextOffset:24}})
    await pending
    assert.deepEqual(ctx.cards,[])
    assert.equal(ctx.hasMore,false)
    assert.equal(ctx.nextOffset,0)
    assert.equal(ctx.searching,false)
    assert.match(ctx.searchStatus,/입력해 검색/)
})

test('a newer API search wins, and a partial result identifies its missing language',async()=>{
    const {ctx,requests}=searchPage()
    ctx.query='Pikachu'
    const old=ctx.load(true)
    ctx.query='  나오하  '
    ctx.language='ko'
    const current=ctx.load(true)
    assert.equal(requests[0].signal.aborted,true)
    assert.equal(requests[0].url,'/cards/catalog')
    assert.equal(requests[0].params.language,'all')
    assert.deepEqual(requests[1].params,{q:'나오하',language:'ko',limit:24,offset:0})
    requests[1].resolve({data:{cards:[{id:'ko1'}],hasMore:false,nextOffset:null,partial:true,errors:[{language:'ko',source:'tcgdex'}]}})
    await current
    requests[0].resolve({data:{cards:[{id:'old'}],hasMore:true,nextOffset:24}})
    await old
    assert.deepEqual(ctx.cards,[{id:'ko1'}])
    assert.match(ctx.searchStatus,/일부.*한국어/)
    assert.equal(ctx.hasMore,false)
})

test('load more continues the submitted query at the API offset and deduplicates cards',async()=>{
    const {ctx,requests}=searchPage()
    ctx.query='Sprigatito'
    const first=ctx.load(true)
    requests[0].resolve({data:{cards:[{id:'a'}],hasMore:true,nextOffset:24}})
    await first
    ctx.query='unsent'
    const more=ctx.load(false)
    await ctx.load(false)
    assert.equal(requests.length,2)
    assert.deepEqual(requests[1].params,{q:'Sprigatito',language:'all',limit:24,offset:24})
    requests[1].resolve({data:{cards:[{id:'a'},{id:'b'}],hasMore:false,nextOffset:null}})
    await more
    assert.deepEqual(ctx.cards.map(c=>c.id),['a','b'])
    assert.equal(ctx.hasMore,false)
})

test('an upstream failure is distinguishable from a successful empty search',async()=>{
    const {ctx,requests}=searchPage()
    ctx.query='없는 카드'
    const empty=ctx.load(true)
    requests[0].resolve({data:{cards:[],partial:false,hasMore:false,nextOffset:null}})
    await empty
    assert.match(ctx.searchStatus,/결과가 없습니다/)
    const failure=ctx.load(true)
    requests[1].reject(Error('offline'))
    await failure
    assert.match(ctx.searchStatus,/실패/)
    assert.doesNotMatch(ctx.searchStatus,/결과가 없습니다/)
})

test('unfinished deep discovery retries the same offset without clearing existing cards',async()=>{
 const {ctx,requests}=searchPage();ctx.query='025';ctx.searchParams={q:'025',language:'ko'};ctx.cards=[{id:'old'}];ctx.hasMore=true;ctx.nextOffset=96
 const pending=ctx.load(false);requests[0].resolve({data:{cards:[],pending:true,hasMore:true,nextOffset:96}})
 await new Promise(setImmediate);assert.equal(requests.length,2);assert.equal(requests[1].params.offset,96);assert.deepEqual(ctx.cards,[{id:'old'}]);assert.doesNotMatch(ctx.searchStatus,/결과가 없습니다/)
 requests[1].resolve({data:{cards:[{id:'new'}],hasMore:true,nextOffset:120}});await pending;assert.deepEqual(ctx.cards.map(c=>c.id),['old','new']);assert.equal(ctx.nextOffset,120)
})
test('automatic continuation is bounded and the user can resume without skipping a page',async()=>{
 const {ctx,requests}=searchPage();ctx.query='025';const pending=ctx.load(true)
 for(let i=0;i<3;i++){requests[i].resolve({data:{cards:[],pending:true,hasMore:true,nextOffset:0}});await new Promise(setImmediate)}
 await pending;assert.equal(requests.length,3);assert.equal(ctx.hasMore,true);assert.equal(ctx.nextOffset,0);assert.equal(ctx.searchPending,true);assert.doesNotMatch(ctx.searchStatus,/결과가 없습니다/)
 const resume=ctx.load(false);assert.equal(requests[3].params.offset,0);requests[3].resolve({data:{cards:[],hasMore:false,nextOffset:null}});await resume;assert.equal(ctx.searchPending,false);assert.match(ctx.searchStatus,/결과가 없습니다/)
})
test('changing a query cancels unfinished discovery and never starts its next retry',async()=>{
 const {ctx,requests}=searchPage();ctx.query='025';const old=ctx.load(true);ctx.query='SV2a';const current=ctx.load(true)
 requests[0].resolve({data:{cards:[],pending:true,hasMore:true,nextOffset:0}});await old;assert.equal(requests.length,2);assert.equal(requests[0].signal.aborted,true)
 requests[1].resolve({data:{cards:[],hasMore:false,nextOffset:null}});await current
})

test('catalog renders metadata without a broken image and disables reference comparison',async()=>{
    const Vue=require('vue'),{compile}=require('@vue/compiler-dom'),{renderToString}=require('@vue/server-renderer')
    const component=new Function('priceSummary',script)(()=> '시세 정보 없음')
    component.render=new Function('Vue',compile(source.match(/<template>([\s\S]*?)<\/template>/)[1],{mode:'function',prefixIdentifiers:true}).code)(Vue)
    const initial=component.data
    component.data=()=>({...initial(),cards:[{id:'1',name:'로젤리아',image:null,clue:'SV5K · 001 · ko'}]})
    const app=Vue.createSSRApp(component)
    app.component('router-link',{template:'<a><slot /></a>'})
    const html=await renderToString(app)
    assert.match(html,/로젤리아/)
    assert.match(html,/기준 이미지 없음 · 카드 정보만 제공/)
    assert.doesNotMatch(html,/<img\b/)
    assert.match(html,/<button disabled>이 기준 이미지로 비교 테스트<\/button>/)
})

test('metadata-only cards cannot start a reference image comparison',async()=>{
    const component=new Function('priceSummary',script)(()=>{})
    const ctx={...component.data()}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    await ctx.compareReference({id:'1',name:'로젤리아',image:null})
    assert.equal(ctx.status,'기준 이미지가 없어 사진 비교를 할 수 없습니다.')
    assert.equal(ctx.job,0)
    assert.equal(ctx.busy,false)
})

test('comparing a search result passes its remote identity through the regular comparison',async()=>{
    const key='tcgdex:ja:SV1a-004'
    const canvas={toDataURL:()=> 'photo'}
    let request
    const component=new Function('loadImage','imageCanvas','matchCatalog','priceSummary','rankImages',script)(
        async()=>({}),()=>canvas,async(...args)=>{request=args;return []},()=>{},()=>{})
    const ctx={...component.data()}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    await ctx.compareReference({id:key,image:'/api/cards/catalog/remote/'+encodeURIComponent(key)+'/image'})
    assert.equal(request[0],canvas)
    assert.equal(request[5],key)
    assert.deepEqual(ctx.matches,[])
})

test('catalog labels server visual fallback without claiming successful neural comparison',async()=>{
    const component=new Function('matchCatalog','rankImages','priceSummary',script)(async()=>[{id:'card',recognition:{method:'visual+edges'},needsReview:true}],()=>{},()=>{})
    const ctx={...component.data()}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    await ctx.compare({toDataURL:()=> 'photo'})
    assert.match(ctx.status,/서버 이미지·윤곽/);assert.doesNotMatch(ctx.status,/MobileNet/)
})

test('navigating away while decoding an upload never starts a comparison request',async()=>{
    let decoded,calls=0
    const component=new Function('fileImage','matchCatalog','priceSummary','rankImages',script)(()=>new Promise(resolve=>{decoded=resolve}),async()=>{calls++;return []},()=>{},()=>{})
    const ctx={...component.data()}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    const pending=ctx.upload({target:{files:[{}],value:'photo.png'}})
    component.beforeUnmount.call(ctx)
    decoded({toDataURL:()=> 'photo'})
    await pending
    assert.equal(calls,0)
    assert.equal(ctx.busy,false)
})
