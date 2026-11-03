const test=require('node:test')
const assert=require('node:assert/strict')
const {present}=require('../lib/live-catalog')

const printing={id:'SV1a-004',name:'Fixture',set:{id:'SV1a'},localId:'004',image:'https://assets.tcgdex.net/ja/sv/SV1a/004'}

test('a TCGdex image must have the language of the requested printing',()=>{
    assert.equal(present('tcgdex','ja',printing).language,'ja')
    assert.throws(()=>present('tcgdex','en',printing),{status:502})
})

test('TCGdex set and collector number must reconstruct the full printing ID',()=>{
    for(const changes of [{set:{id:'SV1b'}},{localId:'4'},{id:'SV1a-004a'}])
        assert.throws(()=>present('tcgdex','ja',{...printing,...changes}),{status:502})
    assert.equal(present('tcgdex','ja',{...printing,id:'S-P-004a',set:{id:'S-P'},localId:'004a'}).number,'004a')
})

test('official Korean promo keys are accepted while foreign locale and path-like IDs are rejected',()=>{
 const {parseKey}=require('../lib/live-catalog')
 assert.deepEqual(parseKey('pokemon-korea:ko:MP000000058'),{provider:'pokemon-korea',language:'ko',externalId:'MP000000058'})
 for(const key of ['pokemon-korea:ja:MP000000058','pokemon-korea:ko:../MP000000058','pokemon-korea:ko:MP000000058?x=1'])assert.throws(()=>parseKey(key),{status:400})
})
