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

test('a tight yellow-bordered card still checks its printing mark',async()=>{
    const border=await sharp({create:{width:360,height:504,channels:3,background:'#f3e070'}})
        .composite([{input:await sharp({create:{width:336,height:480,channels:3,background:'#8060a0'}}).png().toBuffer(),left:12,top:12}]).png().toBuffer()
    const photo=await sharp(border).composite([{input:await sharp({create:{width:30,height:40,channels:3,background:'#e06a30'}}).png().toBuffer(),left:290,top:210}]).png().toBuffer()
    assert.equal(await hasUnexplainedPrintingMark(photo,border),true)
    assert.equal(await hasUnexplainedPrintingMark(photo,photo),false)
})
