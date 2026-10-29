import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const source=await readFile(new URL('../src/views/CatalogView.vue',import.meta.url),'utf8')
const script=source.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm,'').replace('export default','return')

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
