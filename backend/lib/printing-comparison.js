const sharp=require('sharp')
const {getPool,dialect}=require('./db')
const {checkAbort,query}=require('./request-abort')
const {compareCatalogIndex,getIndexImage}=require('./catalog-photo-index')
const {extractCardEvidence}=require('./card-text-evidence')

const keys=['official-printing:ko:M6a-160','tcgdex:ja:M6a-160']
const width=360,height=504
const name=[67,19,115,23],number=[24,466,89,24],rules=[20,370,316,72]

const pixels=buffer=>sharp(buffer,{limitInputPixels:20000000}).resize(width,height,{fit:'fill'}).greyscale().raw().toBuffer()
async function artHash(data){
    const gray=await sharp(data,{raw:{width,height,channels:1}})
        .extract({left:62,top:105,width:220,height:150}).resize(9,8,{fit:'fill'}).greyscale().raw().toBuffer()
    if(gray.length!==72)throw Error('Invalid artwork hash channels')
    return Array.from({length:64},(_,i)=>gray[Math.floor(i/8)*9+i%8]>gray[Math.floor(i/8)*9+i%8+1]?1:0)
}

function correlation(photo,reference,[left,top,w,h],horizontal=10,vertical=8,step=1){
    let best=0
    for(let dy=-vertical;dy<=vertical;dy++)for(let dx=-horizontal;dx<=horizontal;dx++){
        let product=0,photoEnergy=0,referenceEnergy=0
        for(let y=top;y<top+h;y+=step)for(let x=left;x<left+w;x+=step){
            const i=y*width+x,j=i+dy*width+dx
            const px=photo[i+1]-photo[i-1],py=photo[i+width]-photo[i-width]
            const rx=reference[j+1]-reference[j-1],ry=reference[j+width]-reference[j-width]
            product+=px*rx+py*ry
            photoEnergy+=px*px+py*py
            referenceEnergy+=rx*rx+ry*ry
        }
        best=Math.max(best,product/(Math.sqrt(photoEnergy*referenceEnergy)||1))
    }
    return best
}

function createCorrelation(cv){
    return (photo,reference,[left,top,w,h],horizontal=10,vertical=8,step=1)=>{
        if(step>=3)return correlation(photo,reference,[left,top,w,h],horizontal,vertical,step)
        const cols=Math.ceil(w/step),rows=Math.ceil(h/step),sample=new Float32Array(cols*rows*2)
        let energy=0
        for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
            const i=(top+y*step)*width+left+x*step,j=(y*cols+x)*2
            const dx=photo[i+1]-photo[i-1],dy=photo[i+width]-photo[i-width]
            sample[j]=dx;sample[j+1]=dy;energy+=dx*dx+dy*dy
        }
        if(!energy)return 0
        const template=cv.matFromArray(rows,cols,cv.CV_32FC2,sample),output=new cv.Mat()
        let best=0
        try{
            for(let py=0;py<step&&py<=vertical*2;py++)for(let px=0;px<step&&px<=horizontal*2;px++){
                const nx=Math.floor((horizontal*2-px)/step)+1,ny=Math.floor((vertical*2-py)/step)+1
                const sw=cols+nx-1,sh=rows+ny-1,data=new Float32Array(sw*sh*2)
                for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){
                    const i=(top-vertical+py+y*step)*width+left-horizontal+px+x*step,j=(y*sw+x)*2
                    data[j]=reference[i+1]-reference[i-1];data[j+1]=reference[i+width]-reference[i-width]
                }
                const search=cv.matFromArray(sh,sw,cv.CV_32FC2,data)
                try{
                    cv.matchTemplate(search,template,output,cv.TM_CCORR_NORMED)
                    best=Math.max(best,cv.minMaxLoc(output).maxVal)
                }finally{search.delete()}
            }
            return Math.min(1,best)
        }finally{template.delete();output.delete()}
    }
}

async function compareM6aPrinting(buffer,{ocr,signal}){
    if(dialect!=='postgres')return null
    const printed=extractCardEvidence(ocr)
    if(printed.number!==null&&(printed.number!=='160'||printed.total!=='103'))return null
    const {data,info}=await sharp(buffer,{limitInputPixels:20000000}).trim({threshold:80}).png().toBuffer({resolveWithObject:true})
    const aspect=info.width/info.height
    if(aspect<.68||aspect>.76)return null
    const matches=await Promise.all(keys.map(referenceKey=>compareCatalogIndex(data,{referenceKey,signal})))
    if(matches.some(match=>!match?.indexCards.length))return null
    const [rows]=await query(getPool(),`SELECT provider,language,external_id,image_sha256
        FROM pocketbook_ocr.reference_text WHERE external_id=? AND lower(set_code)=?
        AND ltrim(printed_number,'0')=? AND split_part(printed_total,'.',1)=?
        AND ((provider=? AND language=?) OR (provider=? AND language=?))`,
    ['M6a-160','m6a','160','103','official-printing','ko','tcgdex','ja'],signal)
    if(rows.length!==keys.length)return null
    const images=await Promise.all(keys.map(key=>getIndexImage(key,{signal})))
    const photo=await pixels(data)
    const scores=await Promise.all(images.map(async(image,i)=>{
        const row=rows.find(row=>[row.provider,row.language,row.external_id].join(':')===keys[i])
        if(!image||image.hash!==row?.image_sha256)return null
        const reference=await pixels(image.bytes)
        checkAbort(signal)
        return {i,name:correlation(photo,reference,name),number:correlation(photo,reference,number),rules:correlation(photo,reference,rules)}
    }))
    if(scores.some(score=>!score))return null
    const [best,other]=scores.sort((a,b)=>b.name-a.name)
    // shortcut: calibrated for this shared-art pair, widen only with labeled printings.
    if(best.name<.40||best.name-other.name<.20||best.rules<.35||best.rules-other.rules<.15||best.number<.45)return null
    return {...matches[best.i],ocr,method:'printing+edges'}
}

module.exports={compareM6aPrinting,correlation,pixels,artHash,createCorrelation}
