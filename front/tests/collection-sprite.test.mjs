import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {parse,compileTemplate}=require('@vue/compiler-sfc')
const source=await readFile(new URL('../src/components/CollectionSprite.vue',import.meta.url),'utf8')
const {descriptor}=parse(source)
const component=new Function(descriptor.script.content.replace('export default','return'))()

test('each companion selection has a bundled image and unknown characters retain the initial companion',async()=>{
    const ids=['eevee','pikachu','mew','bulbasaur','charmander','squirtle']
    const initial=component.data()
    assert.equal(initial.reaction,0)
    assert.ok(ids.includes(initial.randomCompanion.id))
    for(const id of ids){
        const selected=component.computed.companion.call({...initial,character:id})
        assert.equal(selected.id,id)
        assert.ok(selected.name.length>0)
        const image=await readFile(new URL('../public/characters/'+id+'.png',import.meta.url))
        assert.deepEqual([...image.subarray(0,8)],[137,80,78,71,13,10,26,10])
    }
    assert.equal(component.computed.companion.call({...initial,character:'unknown'}),initial.randomCompanion)
    assert.equal(component.computed.companion.call({...initial,character:''}),initial.randomCompanion)
})

test('repeated greetings restart the reaction without changing the session companion',()=>{
    const state=component.data(),initial=state.randomCompanion
    component.methods.greet.call(state)
    assert.equal(state.reaction,1)
    component.methods.greet.call(state)
    assert.equal(state.reaction,2)
    assert.equal(state.randomCompanion,initial)
    assert.equal(component.computed.companion.call(state),initial)
})

test('companion is a labelled native button and reduced motion disables idle and greeting effects',()=>{
    const compiled=compileTemplate({source:descriptor.template.content,filename:'CollectionSprite.vue',id:'companion'})
    assert.deepEqual(compiled.errors,[])
    assert.match(descriptor.template.content,/<button[^>]*type="button"[^>]*:aria-label=/)
    assert.match(descriptor.template.content,/@click="greet"/)
    assert.match(descriptor.styles[0].content,/@media\(prefers-reduced-motion:reduce\)\{\.collection-sprite img,\.collection-sprite img.greeting,\.sprite-sparks\{animation:none;/)
    assert.match(descriptor.styles[0].content,/:focus-visible\{outline:2px solid currentColor/)
})
