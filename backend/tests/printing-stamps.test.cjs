const {test}=require('node:test'),assert=require('node:assert/strict'),sharp=require('sharp')
const {hasUnexplainedPrintingMark}=require('../lib/printing-stamps')
const blank=()=>sharp({create:{width:360,height:504,channels:3,background:'#8060a0'}})
async function marked(left=290,width=30,height=40){
    const mark=await sharp({create:{width,height,channels:3,background:'#e06a30'}}).png().toBuffer()
    return blank().composite([{input:mark,left,top:210}]).png().toBuffer()
}
test('a new localized printing mark requires edition review',async()=>{
    assert.equal(await hasUnexplainedPrintingMark(await marked(),await blank().png().toBuffer()),true)
})
test('a known mark tolerates small photographic alignment differences',async()=>{
    assert.equal(await hasUnexplainedPrintingMark(await marked(),await marked(292)),false)
})
test('a narrow foil reflection is not a localized printing mark',async()=>{
    assert.equal(await hasUnexplainedPrintingMark(await marked(290,4,70),await blank().png().toBuffer()),false)
})

test('a foil reflection spanning the probe is not a localized stamp',async()=>{
    const glare=Buffer.from('<svg width="360" height="504"><path d="M265 185 V275 H350 V185" fill="none" stroke="#e06a30" stroke-width="10"/></svg>')
    const photo=await blank().composite([{input:glare}]).png().toBuffer()
    assert.equal(await hasUnexplainedPrintingMark(photo,await blank().png().toBuffer()),false)
})

test('a tight yellow-bordered card still checks its printing mark',async()=>{
    const border=await sharp({create:{width:360,height:504,channels:3,background:'#f3e070'}})
        .composite([{input:await sharp({create:{width:336,height:480,channels:3,background:'#8060a0'}}).png().toBuffer(),left:12,top:12}]).png().toBuffer()
    const photo=await sharp(border).composite([{input:await sharp({create:{width:30,height:40,channels:3,background:'#e06a30'}}).png().toBuffer(),left:290,top:210}]).png().toBuffer()
    assert.equal(await hasUnexplainedPrintingMark(photo,border),true)
    assert.equal(await hasUnexplainedPrintingMark(photo,photo),false)
})

test('a verified card pose excludes orange background without hiding a mark on the card',async()=>{
    const reference=await blank().png().toBuffer()
    const orange=await sharp({create:{width:60,height:80,channels:3,background:'#e06a30'}}).png().toBuffer()
    const background=await sharp({create:{width:720,height:1008,channels:3,background:'#555'}})
        .composite([{input:reference,left:0,top:0},{input:orange,left:580,top:420}]).png().toBuffer()
    const pose={buffer:background,width:720,height:1008,matrix:[1,0,0,0,1,0,0,0,1]}
    assert.equal(await hasUnexplainedPrintingMark(background,reference,{pose}),false)
    const stamped=await sharp(background).composite([{input:await sharp(orange).resize(30,40).png().toBuffer(),left:290,top:210}]).png().toBuffer()
    assert.equal(await hasUnexplainedPrintingMark(stamped,reference,{pose:{...pose,buffer:stamped}}),true)
})
