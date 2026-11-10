const sharp=require('sharp')
const {fingerprint,similarity}=require('./image-features')
const {checkAbort}=require('./request-abort')
const unchanged=buffer=>({buffer,transform:{rotation:0,mirrored:false,enhanced:false}})
async function orientFromReferences(buffer,rows,{signal}={}){
    checkAbort(signal)
    if(!rows.length)return unchanged(buffer)
    const references=rows.slice(0,128).map(row=>typeof row.fingerprint==='string'?JSON.parse(row.fingerprint):row.fingerprint)
    const thumbnail=await sharp(buffer,{limitInputPixels:20000000}).rotate().resize(192,192,{fit:'inside'}).png().toBuffer()
    const candidates=[]
    for(const rotation of [0,90,180,270])for(const mirrored of [false,true]){
        checkAbort(signal)
        const pixels=await sharp(thumbnail).rotate(rotation).flop(mirrored).png().toBuffer(),feature=await fingerprint(pixels)
        candidates.push({rotation,mirrored,score:Math.max(...references.map(reference=>similarity(feature,reference)))})
    }
    const initial=candidates[0].score
    candidates.sort((a,b)=>b.score-a.score)
    const best=candidates[0]
    // A weak or ambiguous template must not invent the orientation of an unknown card.
    if(best.score<.94||best.score-initial<.04||best.score-candidates[1].score<.02)return unchanged(buffer)
    checkAbort(signal)
    const oriented=await sharp(buffer,{limitInputPixels:20000000}).autoOrient().rotate(best.rotation).flop(best.mirrored).resize(900,1260,{fit:'inside',withoutEnlargement:true}).png().toBuffer()
    checkAbort(signal)
    return {buffer:oriented,transform:{rotation:best.rotation,mirrored:best.mirrored,enhanced:false}}
}
async function enhancePhoto(buffer,{signal}={}){
    checkAbort(signal)
    const resized=await sharp(buffer,{limitInputPixels:20000000}).rotate().resize(900,1260,{fit:'inside',withoutEnlargement:true}).png().toBuffer()
    const stats=await sharp(resized).stats(),peak=Math.max(...stats.channels.slice(0,3).map(channel=>channel.max))
    checkAbort(signal)
    // LAB lightness normalization does not restore RGB evidence after uniform underexposure.
    const adjusted=peak<128?sharp(resized).linear(Math.min(4,255/Math.max(1,peak))):sharp(resized).normalize()
    const image=await adjusted.median(3).png().toBuffer()
    checkAbort(signal)
    return image
}
async function iconSimilarity(a,b,{signal}={}){
    checkAbort(signal)
    const crop=async buffer=>sharp(buffer,{limitInputPixels:20000000}).rotate().resize(200,280,{fit:'fill'}).extract({left:174,top:4,width:24,height:25}).png().toBuffer()
    const first=await fingerprint(await crop(a)),second=await fingerprint(await crop(b))
    checkAbort(signal)
    return similarity(first,second)
}
module.exports={orientFromReferences,enhancePhoto,iconSimilarity}
