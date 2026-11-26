import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const source=await readFile(new URL('../src/lib/decorPokemon.js',import.meta.url),'utf8')
const {DECOR_POKEMON,THEME_POOLS,selectCompanions}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))

test('decor selections are unique and include theme companions from the reusable pool',()=>{
    assert(DECOR_POKEMON.length>=30)
    for(const theme of Object.keys(THEME_POOLS)) {
        const selected=selectCompanions(theme,6,()=>.37)
        assert.equal(selected.length,6)
        assert.equal(new Set(selected.map(p=>p.id)).size,6)
        assert(selected.slice(0,2).every(p=>THEME_POOLS[theme].includes(p.id)))
        assert(selected.every(p=>DECOR_POKEMON.includes(p)))
    }
    assert.equal(selectCompanions('rock',0).length,0)
    assert.equal(selectCompanions('rock',100).length,DECOR_POKEMON.length)
})

test('new random seeds give varied decorative groups without changing the source pool',()=>{
    const before=JSON.stringify(DECOR_POKEMON)
    assert.notDeepEqual(selectCompanions('water',6,()=>0).map(p=>p.id),selectCompanions('water',6,()=>.9).map(p=>p.id))
    assert.equal(JSON.stringify(DECOR_POKEMON),before)
})
