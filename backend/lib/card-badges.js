const sharp=require('sharp')
const {fingerprint,similarity}=require('./image-features')
const {edgeDescriptor,edgeSimilarity}=require('./card-edges')
const {checkAbort}=require('./request-abort')
async function exBadgeEvidence(query,reference,{signal}={}){
    const descriptors=[]
    for(const buffer of [query,reference]){
        checkAbort(signal)
        // shortcut: this region is verified for Korean/Japanese SV5K-100; callers must exclude other layouts.
        const normalized=await sharp(buffer,{limitInputPixels:20000000}).rotate().flatten({background:'#fff'}).resize(900,1260,{fit:'fill'}).png().toBuffer()
        // Suppress JPEG edge noise equally in the query and reference.
        const badge=await sharp(normalized).extract({left:420,top:35,width:160,height:85}).blur(1).png().toBuffer()
        descriptors.push({fingerprint:await fingerprint(badge),edges:await edgeDescriptor(badge)})
    }
    checkAbort(signal)
    const visualScore=similarity(descriptors[0].fingerprint,descriptors[1].fingerprint),edgeScore=edgeSimilarity(descriptors[0].edges.bits,descriptors[1].edges.bits)
    return visualScore>=.95&&edgeScore>=.9?{label:'ex',method:'reference-region',visualScore,edgeScore}:null
}
module.exports={exBadgeEvidence}
