const {test}=require('node:test'),assert=require('node:assert/strict')
const {collectionJson}=require('../lib/collection-json')
test('collection serialization preserves Korean, emoji, escaping and JSON scalar values',()=>{
 const value={name:'한글 🃏',quote:'"\n\\',missing:undefined,values:[null,true,false,1,-0,1.5,NaN,Infinity],nested:{이미지:'data:image/png;base64,AAAA'}}
 const raw=collectionJson(value,10000)
 assert.deepEqual(JSON.parse(raw),JSON.parse(JSON.stringify(value)))
 assert.match(raw,/^[\x00-\x7f]+$/)
 const bytes=Buffer.byteLength(JSON.stringify(value))
 assert.doesNotThrow(()=>collectionJson(value,bytes))
 assert.throws(()=>collectionJson(value,bytes-1),{status:413})
})
test('collection serialization rejects cycles and excessive nesting',()=>{
 const value={};value.self=value
 assert.throws(()=>collectionJson(value,10000),{status:400})
 let deep={};for(let i=0;i<22;i++)deep={deep}
 assert.throws(()=>collectionJson(deep,10000),{status:400})
})
