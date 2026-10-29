import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const source=await readFile(new URL('../src/lib/cardCornerModel.js',import.meta.url),'utf8')
const {decodeCardCorners}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
test('corner decoder preserves perspective vertices and rejects uncertain or crossed corners',()=>{
    const data=new Float32Array([240,240,300,400,.96,120,50,.99,400,90,.99,350,440,.99,80,400,.98])
    const output={dims:[1,17,1],data}
    const result=decodeCardCorners(output)
    assert.equal(result.points.length,4)
    assert.equal(result.points[0].x,.25)
    assert.ok(result.points[1].y>result.points[0].y)
    data[16]=.5
    assert.equal(decodeCardCorners(output),null)
    data[16]=.98; data[4]=.2
    assert.equal(decodeCardCorners(output),null)
    data[4]=.96; data[11]=40
    assert.equal(decodeCardCorners(output),null)
})
