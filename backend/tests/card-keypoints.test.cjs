const {test}=require('node:test'),assert=require('node:assert/strict'),sharp=require('sharp')
const {cropUprightCard}=require('../lib/card-edges')
const {compareKeypoints}=require('../lib/card-keypoints')
const {getCompactImage}=require('../lib/compact-photo-index')

test('edge reframing retains the original printing resolution',async()=>{
    const card=await sharp({create:{width:700,height:1000,channels:3,background:'#eee'}}).png().toBuffer()
    const photo=await sharp({create:{width:1200,height:1600,channels:3,background:'#333'}})
        .composite([{input:card,left:250,top:300}]).png().toBuffer()
    const cropped=await cropUprightCard(photo,{nested:true,edges:true})
    assert(cropped)
    const {width,height}=await sharp(cropped).metadata()
    assert(width>=690&&width<=710&&height>=990&&height<=1010,JSON.stringify({width,height}))
})

test('uniform photos never become a locally verified printing',async()=>{
    const photo=await sharp({create:{width:600,height:800,channels:3,background:'#ddd'}}).png().toBuffer()
    assert.equal(await compareKeypoints(photo),null)
})

test('a stand interrupting the yellow border does not remove the card corners',async()=>{
    const card=await sharp({create:{width:600,height:840,channels:3,background:'#f3e070'}})
        .composite([{input:await sharp({create:{width:540,height:780,channels:3,background:'#604080'}}).png().toBuffer(),left:30,top:30},
            {input:await sharp({create:{width:60,height:30,channels:3,background:'#e02020'}}).png().toBuffer(),left:80,top:70}]).png().toBuffer()
    const photo=await sharp({create:{width:1000,height:1400,channels:3,background:'#222'}})
        .composite([{input:card,left:200,top:200},{input:await sharp({create:{width:300,height:120,channels:3,background:'#111'}}).png().toBuffer(),left:350,top:1000}]).png().toBuffer()
    const frame=await cropUprightCard(photo,{yellow:true})
    assert(frame)
    const {data,info}=await sharp(frame).removeAlpha().raw().toBuffer({resolveWithObject:true})
    assert.equal(info.width,360);assert.equal(info.height,504)
    const i=(50*360+60)*3
    assert(data[i]>150&&data[i+1]<80&&data[i+2]<80,'The printed header stayed in its card position')
})

test('shared artwork cannot replace missing name and printing evidence',async t=>{
    if(!process.env.POCKETBOOK_COMPACT_INDEX)return t.skip('Requires the immutable QA image index')
    for(const id of ['official-printing:ko:M6a-160','tcgdex:ja:M6a-160','tcgdex:en:base1-63']){
        const image=getCompactImage(id)
        assert(image,id)
        assert.equal((await compareKeypoints(image.bytes))?.indexCards[0]?.id,id,'Positive control: '+id)
        assert.equal((await compareKeypoints(image.bytes,{quick:true}))?.indexCards[0]?.id,id,'Quick positive control: '+id)
        const photo=await sharp(image.bytes).resize(360,504,{fit:'fill'}).composite([
            {input:await sharp({create:{width:360,height:65,channels:3,background:'#777'}}).png().toBuffer(),left:0,top:0},
            {input:await sharp({create:{width:360,height:64,channels:3,background:'#777'}}).png().toBuffer(),left:0,top:440}
        ]).png().toBuffer()
        assert.equal(await compareKeypoints(photo),null,id)
        assert.equal(await compareKeypoints(photo,{quick:true}),null,'Quick missing-printing control: '+id)
    }
})
