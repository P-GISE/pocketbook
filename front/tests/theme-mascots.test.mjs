import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,access} from 'node:fs/promises'
import {createHash} from 'node:crypto'

const moduleURL=new URL('../src/lib/theme-mascots.js',import.meta.url)
async function api(){
    const data=JSON.parse(await readFile(new URL('../src/lib/theme-mascots.json',import.meta.url),'utf8'))
    const source=(await readFile(moduleURL,'utf8')).replace(/^import .*$/gm,'').replace(/\bexport /g,'')
    return new Function('mascots',source+';return {selectMascots,MASCOTS}')(data)
}
test('decorations use official basic source art with pixel preservation, never generated replacements or reaction emoticons',async()=>{
    const {MASCOTS}=await api()
    assert.equal(new Set(MASCOTS.filter(x=>x.theme==='sports').map(x=>x.team)).size,10)
    assert.ok(new Set(MASCOTS.filter(x=>x.theme==='idol').map(x=>x.team)).size>=6)
    for(const name of ['송용돌이','우락밤','쿠리','키슈'])assert.ok(MASCOTS.some(x=>x.name===name),name)
    for(const item of MASCOTS){
        assert.match(item.src,/^\/themes\/mascots\/official\/[\w.-]+\.png$/)
        assert.ok(item.source&&item.name&&item.team)
        assert.equal(item.backgroundFree,true,item.id)
        assert.equal(item.artwork,'official-basic-character',item.id)
        assert.equal(item.pixelAudit.changedRetainedPixels,0,item.id)
        assert.ok(item.pixelAudit.retainedPixelCount>50,item.id)
        assert.ok(!item.source.includes('e.kakao.com'),item.id)
        assert.equal(item.crop,undefined,item.id)
        await access(new URL('../public'+item.src,import.meta.url))
        const original=await readFile(new URL('../public'+item.originalSrc,import.meta.url))
        assert.equal(createHash('sha256').update(original).digest('hex'),item.originalSha256,item.id)
    }
})

test('all displayed mascots are real PNG images with no animation chunks',async()=>{
    const {MASCOTS}=await api()
    for(const item of MASCOTS){
        assert.match(item.src,/\/official\/[^/]+\.png$/,item.id)
        const image=await readFile(new URL('../public'+item.src,import.meta.url))
        assert.deepEqual(image.subarray(0,8),Buffer.from([137,80,78,71,13,10,26,10]),item.id)
        assert.equal(createHash('sha256').update(image).digest('hex'),item.sha256,item.id)
        assert.ok(image.readUInt32BE(16)>0&&image.readUInt32BE(20)>0,item.id)
        const chunks=[]
        for(let offset=8;offset<image.length;){
            assert.ok(offset+12<=image.length,item.id)
            const size=image.readUInt32BE(offset),type=image.toString('ascii',offset+4,offset+8)
            assert.ok(offset+12+size<=image.length,item.id)
            chunks.push(type);offset+=12+size
        }
        assert.ok(chunks.includes('IHDR')&&chunks.includes('IDAT')&&chunks.includes('IEND'),item.id)
        assert.ok([4,6].includes(image[25])||chunks.includes('tRNS'),'transparent PNG: '+item.id)
        assert.ok(!chunks.some(type=>['acTL','fcTL','fdAT'].includes(type)),item.id)
    }
})
test('random selections do not duplicate teams and avoid the previous set when possible',async()=>{
    const {selectMascots,MASCOTS}=await api()
    for(const theme of ['sports','idol','general']){
        const first=selectMascots(theme,3,[],()=>0)
        const second=selectMascots(theme,3,first.map(x=>x.id),()=>0.8)
        assert.equal(first.length,3)
        assert.equal(new Set(first.map(x=>x.team)).size,3)
        assert.equal(new Set(first.map(x=>x.id)).size,3)
        const availableFreshTeams=theme==='general'?5:new Set(MASCOTS.filter(x=>x.theme===theme&&!first.some(old=>old.id===x.id)).map(x=>x.team)).size
        assert.ok(second.filter(x=>first.some(old=>old.id===x.id)).length<=Math.max(0,3-availableFreshTeams))
    }
    assert.deepEqual(selectMascots('unknown',3),[])
    assert.deepEqual(selectMascots('sports',0),[])
    assert.equal(new Set(selectMascots('idol',6).map(x=>x.id)).size,6)
})
