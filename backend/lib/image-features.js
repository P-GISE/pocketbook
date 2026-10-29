const sharp = require('sharp')
const FEATURE_VERSION = 'rgb16-dhash-v1'
async function fingerprint(buffer) {
    const image = sharp(buffer, { limitInputPixels: 20000000 }).rotate().flatten({ background: '#ffffff' })
    const rgb = await image.clone().resize(16, 24, { fit: 'fill' }).removeAlpha().raw().toBuffer()
    const gray = await image.clone().resize(9, 8, { fit: 'fill' }).grayscale().raw().toBuffer()
    const hash = []
    for (let y=0;y<8;y++) for(let x=0;x<8;x++) hash.push(gray[y*9+x]>gray[y*9+x+1]?1:0)
    return { rgb: Array.from(rgb), hash }
}
function similarity(a, b) {
    if(a?.rgb?.length!==1152||b?.rgb?.length!==1152||a?.hash?.length!==64||b?.hash?.length!==64)return 0
    const color = 1 - Math.sqrt(a.rgb.reduce((sum,v,i)=>sum+(v-b.rgb[i])**2,0)/a.rgb.length)/255
    const structure = 1 - a.hash.reduce((sum,v,i)=>sum+(v!==b.hash[i]?1:0),0)/64
    return Math.max(0, color*.6+structure*.4)
}
module.exports = { fingerprint, similarity, FEATURE_VERSION }
