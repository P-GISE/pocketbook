import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const source=await readFile(new URL('../src/lib/pocketbook.js',import.meta.url),'utf8')
const {readCollection,STORAGE_KEY,newBinder}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)

test('old demo cards and their pocket references are removed while owned and DB cards survive',()=>{
    const binder=newBinder('내 바인더')
    binder.pages[0][0]='sample-0';binder.pages[0][1]='owned-1';binder.pages[0][2]='db-4'
    const cards=[{id:'sample-0',sample:true},{id:'owned-1',name:'직접 등록',image:'my-photo',memo:'내 메모'},{id:'db-4',name:'Charizard',catalogId:'4',sample:false}]
    globalThis.localStorage={getItem:key=>{assert.equal(key,STORAGE_KEY);return JSON.stringify({cards,binders:[binder],activeBinderId:binder.id})}}
    const result=readCollection()
    assert.deepEqual(result.cards,cards.slice(1))
    assert.deepEqual(result.binders[0].pages[0].slice(0,3),[null,'owned-1','db-4'])
    assert.equal(result.activeBinderId,binder.id)
})

test('new collections do not seed demo content and demo-only collections retain their empty binder',()=>{
    globalThis.localStorage={getItem:()=>null}
    assert.equal(readCollection(),null)
    const binder=newBinder()
    globalThis.localStorage={getItem:()=>JSON.stringify({cards:[{id:'sample-1',sample:true}],binders:[binder]})}
    const result=readCollection()
    assert.deepEqual(result.cards,[])
    assert.ok(result.binders[0].pages.flat().every(id=>id===null))
})

test('custom page counts and cards beyond the original six pages survive reload',()=>{
    const binder=newBinder()
    binder.pages=Array.from({length:14},()=>Array(9).fill(null));binder.pages[13][2]='owned';binder.spread=6
    globalThis.localStorage={getItem:()=>JSON.stringify({cards:[{id:'owned',name:'보유 카드'}],binders:[binder]})}
    const result=readCollection()
    assert.equal(result.binders[0].pages.length,14)
    assert.equal(result.binders[0].pages[13][2],'owned')
    assert.equal(result.binders[0].spread,6)
})
