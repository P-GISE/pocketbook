const sharp=require('sharp')
const fs=require('node:fs'),path=require('node:path')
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

function offsetBounds(reference,[left,top,w,h],horizontal,vertical,step){
    return [Math.max(-horizontal,1-left),Math.min(horizontal,width-2-left-Math.floor((w-1)/step)*step),
        Math.max(-vertical,1-top),Math.min(vertical,reference.length/width-2-top-Math.floor((h-1)/step)*step)]
}
function correlation(photo,reference,[left,top,w,h],horizontal=10,vertical=8,step=1){
    let best=0
    const [minX,maxX,minY,maxY]=offsetBounds(reference,[left,top,w,h],horizontal,vertical,step)
    for(let dy=minY;dy<=maxY;dy++)for(let dx=minX;dx<=maxX;dx++){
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
        const [minX,maxX,minY,maxY]=offsetBounds(reference,[left,top,w,h],horizontal,vertical,step)
        if(minX>maxX||minY>maxY)return 0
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
            for(let py=0;py<step&&py<=maxY-minY;py++)for(let px=0;px<step&&px<=maxX-minX;px++){
                const nx=Math.floor((maxX-minX-px)/step)+1,ny=Math.floor((maxY-minY-py)/step)+1
                const sw=cols+nx-1,sh=rows+ny-1,data=new Float32Array(sw*sh*2)
                for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){
                    const i=(top+minY+py+y*step)*width+left+minX+px+x*step,j=(y*sw+x)*2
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

let numberIndex
function printingFractionMarkRegion([left,top,w,h]){
    const x=left+w-1,y=Math.max(1,top-2),width=Math.min(359,x+h+4)-x,height=Math.min(503,top+h+2)-y
    return width>=8&&height>=4?[x,y,width,height]:null
}
function indexedPrintingFraction(card,image){
    if(numberIndex===undefined){
        try{
            const data=JSON.parse(fs.readFileSync(path.join(__dirname,'printing-number-index.json'),'utf8'))
            if(data.version!==2||!Array.isArray(data.entries)||data.entries.length>57627||new Set(data.entries.map(entry=>entry.id)).size!==data.entries.length)throw Error('Invalid printing number index')
            numberIndex=new Map(data.entries.map(entry=>[entry.id,entry]))
        }catch{numberIndex=new Map()}
    }
    const entry=numberIndex.get(card.id)
    if(!entry||entry.sourceHash!==image.sourceHash||entry.thumbnailHash!==image.hash)return null
    const {region,patch,markRegion}=entry
    if(!/^\d{1,3}$/.test(entry.number)||!/^\d{1,3}$/.test(entry.total)||Number(entry.total)<1||
        !Array.isArray(region)||region.length!==4||!region.every(Number.isInteger)||!patch||
        ![patch.left,patch.top,patch.width,patch.height].every(Number.isInteger)||patch.left<0||patch.top<0||patch.width<1||patch.height<1||
        patch.left+patch.width>width||patch.top+patch.height>height||region[0]<patch.left+1||region[1]<patch.top+1||
        region[2]<1||region[3]<1||region[0]+region[2]>=patch.left+patch.width||region[1]+region[3]>=patch.top+patch.height||
        !Array.isArray(entry.variants)||entry.variants.length!==3)return null
    if(JSON.stringify(markRegion)!==JSON.stringify(printingFractionMarkRegion(region)))return null
    if(markRegion&&(markRegion[0]<patch.left+1||markRegion[1]<patch.top+1||
        markRegion[0]+markRegion[2]>=patch.left+patch.width||markRegion[1]+markRegion[3]>=patch.top+patch.height))return null
    const variants=[]
    for(const encoded of entry.variants){
        if(typeof encoded!=='string'||!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded))return null
        const bytes=Buffer.from(encoded,'base64')
        if(bytes.length!==patch.width*patch.height)return null
        const pixels=Buffer.alloc(width*height,255)
        for(let y=0;y<patch.height;y++)bytes.copy(pixels,(patch.top+y)*width+patch.left,y*patch.width,(y+1)*patch.width)
        variants.push(pixels)
    }
    return {fraction:{number:entry.number,total:entry.total,region},markRegion,variants}
}
async function comparePrintingFamily(photos,candidates,{signal,correlation:compare,cache=new Map(),measure}={}){
    if(candidates.length<2||candidates.length>8)return null
    const deadline=AbortSignal.timeout(2500),bounded=signal?AbortSignal.any([signal,deadline]):deadline
    const references=await Promise.all(candidates.map(async candidate=>{
        const {image,card}=candidate
        if(!/^[a-f0-9]{64}$/.test(image.sourceHash||'')||!image.sourceUrl)return null
        if(!cache.has(image.sourceHash))cache.set(image.sourceHash,(async()=>{
            const indexed=indexedPrintingFraction(card,image)
            if(indexed)return indexed
            let started=performance.now()
            const downloaded=await require('./reference-cache').downloadReference({id:card.id,sourceImageUrl:image.sourceUrl,
                imageProvider:card.language==='ja'&&image.sourceUrl.startsWith('https://www.pokemon-card.com/')?'pokemon-japan':undefined,
                metadataFallback:true,verifiedImageSha256:image.sourceHash},{signal:bounded})
            measure?.('printing-family-image',performance.now()-started);started=performance.now()
            const fraction=await require('./card-ocr').readPrintingFractionRegion(downloaded.bytes,{signal:bounded})
            measure?.('printing-family-reference-ocr',performance.now()-started)
            if(!fraction)return null
            const base=await pixels(downloaded.bytes),variants=[base]
            for(const sigma of [.8,1.5]){
                const blurred=await sharp(base,{raw:{width,height,channels:1}}).blur(sigma).greyscale().raw().toBuffer()
                if(blurred.length!==width*height)throw Error('Invalid printing fraction channels')
                variants.push(blurred)
            }
            return {fraction,markRegion:printingFractionMarkRegion(fraction.region),variants}
        })().catch(error=>{checkAbort(signal);return null}))
        const reference=await cache.get(image.sourceHash)
        return reference?{candidate,...reference,variants:[...reference.variants,candidate.pixels]}:null
    }))
    checkAbort(signal)
    if(references.some(reference=>!reference)||new Set(references.map(r=>r.fraction.number+'/'+r.fraction.total)).size!==references.length)return null
    const started=performance.now()
    const choices=[]
    let conflicting=false
    const regions=references.flatMap(reference=>[reference.fraction.region,...(reference.markRegion?[reference.markRegion]:[])])
    const minX=Math.max(-12,...regions.map(([left])=>1-left)),maxX=Math.min(12,...regions.map(([left,,w])=>width-1-left-w))
    const minY=Math.max(-8,...regions.map(([,top])=>1-top)),maxY=Math.min(8,...regions.map(([,top,,h])=>height-1-top-h))
    const unique=(scores,mark)=>{
        const ranked=scores.map((score,i)=>({score,i})).sort((a,b)=>b.score-a.score),[best,next]=ranked
        const region=mark?references[best.i].markRegion:references[best.i].fraction.region
        return region&&best.score>=.65&&best.score-next.score>=.10&&
            compare(references[best.i].variants[0],references[next.i].variants[0],region,8,8)<.9?best.i:null
    }
    for(const photo of photos){
        checkAbort(signal)
        if(photo.pixels.length!==width*height)throw Error('Invalid photographed fraction channels')
        const padded=Buffer.concat([Buffer.alloc(width*20,255),photo.pixels,Buffer.alloc(width*20,255)])
        for(let level=0;level<references[0].variants.length;level++){
            let aligned
            for(let dy=minY;dy<=maxY;dy++)for(let dx=minX;dx<=maxX;dx++){
                const source=padded.subarray((20+dy)*width+dx)
                const scores=references.map(reference=>correlation(reference.variants[level],source,reference.fraction.region,0,0))
                const mean=scores.reduce((sum,value)=>sum+value,0)/scores.length
                if(!aligned||mean>aligned.mean)aligned={mean,scores,source}
            }
            if(!aligned)continue
            // Every rival uses the same footer alignment and blur level; a conflicting mark cannot overrule its number.
            const marks=references.map(reference=>reference.markRegion?correlation(reference.variants[level],aligned.source,reference.markRegion,0,0):0)
            const numbered=unique(aligned.scores,false),marked=unique(marks,true)
            if(numbered!==null&&marked!==null&&numbered!==marked){conflicting=true;continue}
            const selected=numbered??marked
            if(selected!==null&&aligned.scores[selected]>=.65)choices.push({candidate:references[selected].candidate,photo,score:aligned.scores[selected]})
        }
    }
    if(!choices.length&&!conflicting&&references.every(({candidate,fraction})=>candidate.card.language==='ko'&&
        candidate.card.number!=null&&candidate.card.setTotal!=null&&fraction.region[0]>=260&&
        Number(candidate.card.number)===Number(fraction.number)&&Number(candidate.card.setTotal)===Number(fraction.total))){
        // Right-aligned Korean printings can have the same artwork but different number and set badge positions.
        const numberRegion=[273,474,43,16],badgeRegion=[314,472,22,18]
        for(const photo of photos){
            checkAbort(signal)
            const scores=references.map(({candidate})=>({
                candidate,number:compare(photo.pixels,candidate.pixels,numberRegion,8,7),
                badge:compare(photo.pixels,candidate.pixels,badgeRegion,8,7)
            })).sort((a,b)=>b.number+b.badge-a.number-a.badge)
            const [best,next]=scores
            if(best.number>=.5&&best.badge>=.55&&best.number>next.number&&best.badge>next.badge&&
                (best.number+best.badge-next.number-next.badge)/2>=.12&&
                scores.slice(1).every(({candidate})=>compare(best.candidate.pixels,candidate.pixels,badgeRegion,8,7)<.9))
                choices.push({candidate:best.candidate,photo,score:(best.number+best.badge)/2})
        }
    }
    measure?.('printing-family-comparison',performance.now()-started)
    return choices.length&&choices.every(choice=>choice.candidate.card.id===choices[0].candidate.card.id)?choices[0]:null
}

module.exports={compareM6aPrinting,comparePrintingFamily,printingFractionMarkRegion,correlation,pixels,artHash,createCorrelation}
