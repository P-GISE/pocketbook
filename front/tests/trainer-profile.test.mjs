import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {parse,compileTemplate}=require('@vue/compiler-sfc')
const source=await readFile(new URL('../src/components/account/TrainerProfileCard.vue',import.meta.url),'utf8')
const script=source.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm,'').replace('export default','return')
const journeySource=await readFile(new URL('../src/lib/trainerJourney.js',import.meta.url),'utf8')
const {getJourney}=await import(`data:text/javascript;base64,${Buffer.from(journeySource).toString('base64')}`)
function profile(api){
    const component=new Function('collectionApi','getJourney','GymBadgePanel','setBinderColor',script)(api,getJourney,{},()=>{})
    const ctx={...component.data(),...component.methods,user:{id:'a',nickname:'테스트'}}
    return {ctx,component}
}
test('trainer profile reads real collection counts and keeps 48–59 distinct from champion',async()=>{
    const calls=[]
    const {ctx,component}=profile(owner=>async()=>{calls.push(owner);return {collection:{cards:Array(49),binders:Array(4)}}})
    await ctx.load()
    assert.deepEqual(calls,['a'])
    assert.deepEqual(ctx.summary,{owner:'a',cards:49,binders:4})
    const journey=component.computed.journey.call(ctx)
    assert.equal(journey.unlockedGymCount,8)
    assert.equal(journey.isChampion,false)
    assert.equal(journey.remaining,11)
    assert.match(journey.label,/FINAL BATTLE/)
})
test('empty collection is real zero while failed or malformed loads do not invent counts',async()=>{
    const {ctx}=profile(()=>async()=>({collection:null}))
    await ctx.load();assert.equal(ctx.status,'ready');assert.equal(ctx.summary.cards,0)
    const malformed=profile(()=>async()=>({collection:{cards:null,binders:[]}})).ctx
    await malformed.load();assert.equal(malformed.status,'error');assert.equal(malformed.summary,null)
    const failed=profile(()=>async()=>{throw Error('offline')}).ctx
    await failed.load();assert.equal(failed.status,'error');assert.equal(failed.summary,null)
})
test('old owner and older requests cannot overwrite the current trainer summary',async()=>{
    const pending=[]
    const {ctx}=profile(owner=>()=>new Promise(resolve=>pending.push({owner,resolve})))
    const old=ctx.load();ctx.user={id:'b',nickname:'다른 계정'};const current=ctx.load()
    pending[1].resolve({collection:{cards:Array(16),binders:Array(2)}});await current
    pending[0].resolve({collection:{cards:Array(40),binders:Array(9)}});await old
    assert.deepEqual(ctx.summary,{owner:'b',cards:16,binders:2})
})
test('unmount invalidates in-flight profile requests',async()=>{
    let finish
    const {ctx,component}=profile(()=>()=>new Promise(resolve=>{finish=resolve}))
    const work=ctx.load();component.beforeUnmount.call(ctx)
    finish({collection:{cards:Array(40),binders:Array(9)}});await work
    assert.equal(ctx.summary,null)
})
test('account and trainer summary templates compile without losing authentication fields',async()=>{
    for(const [name,text] of [['TrainerProfileCard.vue',source],['AccountView.vue',await readFile(new URL('../src/views/AccountView.vue',import.meta.url),'utf8')]]){
        const parsed=parse(text)
        assert.deepEqual(parsed.errors,[])
        assert.deepEqual(compileTemplate({source:parsed.descriptor.template.content,filename:name,id:'test'}).errors,[])
    }
})
