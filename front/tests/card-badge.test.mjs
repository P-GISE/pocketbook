import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const source=await readFile(new URL('../src/lib/cardCatalog.js',import.meta.url),'utf8')
const {normalizeCatalog}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
const card={id:3,name:'날뛰는우레 ex',image:'/api/cards/catalog/3/image',visualScore:1,edgeScore:1}
const badge={label:'ex',method:'reference-region',visualScore:1,edgeScore:1}
test('catalog keeps validated badge image evidence without inventing OCR text',()=>{
 const result=normalizeCatalog({cards:[{...card,badgeEvidence:badge}]})[0]
 assert.deepEqual(result.badgeEvidence,badge);assert.equal(result.ocrScore,0)
})
test('uncertain or malformed badge evidence is not shown as a recognized logo',()=>{
 for(const value of [{...badge,method:'ocr'},{...badge,visualScore:.7},{...badge,edgeScore:.5},{...badge,label:'GX'},{...badge,visualScore:Infinity}])assert.equal(normalizeCatalog({cards:[{...card,badgeEvidence:value}]})[0].badgeEvidence,undefined)
})
