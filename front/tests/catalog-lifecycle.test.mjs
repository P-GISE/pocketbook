import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const source=await readFile(new URL('../src/views/CatalogView.vue',import.meta.url),'utf8')
const script=source.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm,'').replace('export default','return')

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
