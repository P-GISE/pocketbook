const path=require('node:path')
const fs=require('node:fs')
const sharp=require('sharp')
const {createWorker,PSM}=require('tesseract.js')
const {checkAbort,abortable}=require('./request-abort')
const {extractCardEvidence}=require('./card-text-evidence')
let workerPromise,promoWorkerPromise,queue=Promise.resolve()
const kanaCount=text=>(text.match(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu)||[]).length
function hasJapaneseFooter(text){
    const kana=kanaCount(text),hangul=(text.match(/\p{Script=Hangul}/gu)||[]).length
    return kana>=8&&kana>=3*hangul
}
function eraseBoundaryBlack(pixels,width,height){
    const queue=new Uint32Array(pixels.length);let head=0,tail=0
    const add=i=>{if(pixels[i]===0){pixels[i]=255;queue[tail++]=i}}
    for(let x=0;x<width;x++){add(x);add((height-1)*width+x)}
    for(let y=0;y<height;y++){add(y*width);add(y*width+width-1)}
    while(head<tail){
        const i=queue[head++],x=i%width
        if(x>0)add(i-1)
        if(x<width-1)add(i+1)
        if(i>=width)add(i-width)
        if(i+width<pixels.length)add(i+width)
    }
    return tail
}
async function worker(){
    if(!workerPromise){
        const languages=process.env.OCR_LANGUAGES||'eng',localPath=process.env.OCR_LANG_PATH
        if(!/^(?:eng|kor|jpn)(?:\+(?:eng|kor|jpn)){0,2}$/.test(languages)||new Set(languages.split('+')).size!==languages.split('+').length)throw Error('Invalid OCR languages')
        if((localPath&&!path.isAbsolute(localPath))||(languages!=='eng'&&!localPath))throw Error('OCR models require an absolute local path')
        const langPath=localPath||path.join(__dirname,'../node_modules/@tesseract.js-data/eng/4.0.0_best_int')
        if(localPath)for(const language of languages.split('+'))fs.accessSync(path.join(langPath,language+'.traineddata'),fs.constants.R_OK)
        workerPromise=createWorker(languages,1,{langPath,...(localPath?{gzip:false}:{}),cacheMethod:'none',logger:()=>{}}).catch(error=>{workerPromise=null;throw error})
    }
    return workerPromise
}
function promoWorker(){
    if((process.env.OCR_LANGUAGES||'eng')==='eng')return worker()
    const langPath=process.env.OCR_LANG_PATH
    if(!langPath||!path.isAbsolute(langPath))throw Error('OCR models require an absolute local path')
    return promoWorkerPromise??=createWorker('eng',1,{langPath,gzip:false,cacheMethod:'none'})
        .catch(error=>{promoWorkerPromise=null;throw error})
}
async function readRegions(buffer,{signal,quick=false,details=false,readTitleLine=false,printingQuick=false}={},bodyOnly=false){
    checkAbort(signal)
    // One worker, serialized jobs: concurrent uploads must not mix regions/parameters.
    const job=queue.then(async()=>{
        checkAbort(signal)
        const normalized=await sharp(buffer,{limitInputPixels:20000000}).rotate().flatten({background:'#fff'}).resize(900,1260,{fit:'fill'}).grayscale().normalize().sharpen().png().toBuffer()
        checkAbort(signal)
        const w=await worker()
        checkAbort(signal)
        try{
            await w.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT,user_defined_dpi:'300'})
            checkAbort(signal)
            const readBody=async()=>{
                checkAbort(signal)
                // shortcut: the lower text region covers standard layouts; expand only with layout-specific fixtures.
                const {data}=await abortable(w.recognize(normalized,{rectangle:{left:25,top:560,width:850,height:510}}),signal)
                checkAbort(signal)
                return {body:data.text.trim().slice(0,2000),bodyConfidence:data.confidence}
            }
            if(bodyOnly)return await readBody()
            const title=await abortable(w.recognize(normalized,{rectangle:printingQuick
                ? {left:130,top:30,width:585,height:125}
                : {left:30,top:15,width:840,height:240}}),signal)
            checkAbort(signal)
            let outlineText='',titleHint='',resized
            if(!quick&&title.data.confidence<70){
                // shortcut: this title crop covers the verified card layouts; evaluate new layouts before widening it.
                resized=await sharp(buffer,{limitInputPixels:20000000}).rotate().flatten({background:'#fff'}).resize(900,1260,{fit:'fill'}).png().toBuffer()
                const {data,info}=await sharp(resized).extract({left:150,top:40,width:450,height:80}).resize(1350,240,{fit:'fill'}).grayscale().threshold(120).raw().toBuffer({resolveWithObject:true})
                checkAbort(signal)
                const black=data.reduce((count,value)=>count+(value===0),0),erased=eraseBoundaryBlack(data,info.width,info.height)
                let retryImage
                if(black&&erased/black>=.25&&erased/black<=.95){
                    retryImage=await sharp(data,{raw:{width:info.width,height:info.height,channels:1}}).png().toBuffer()
                }else if(black&&erased/black<.25){
                    retryImage=await sharp(resized).extract({left:155,top:50,width:310,height:58}).resize(930,174,{fit:'fill'}).grayscale().normalize().sharpen().png().toBuffer()
                }
                checkAbort(signal)
                await w.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE})
                try{
                    checkAbort(signal)
                    if(retryImage){
                        const retry=await abortable(w.recognize(retryImage),signal)
                        if(retry.data.confidence>=80)outlineText=retry.data.text.trim().slice(0,250)
                    }
                    if(!outlineText){
                        checkAbort(signal)
                        const nameImage=await sharp(resized).extract({left:165,top:35,width:180,height:80}).resize(540,240,{fit:'fill'}).grayscale().normalize().sharpen().png().toBuffer()
                        checkAbort(signal)
                        const {data:name}=await abortable(w.recognize(nameImage),signal)
                        const raw=name.text.slice(0,250)
                        if(name.confidence>=80&&/(?:\p{Script=Hangul}\s*){3}|(?:[\p{Script=Hiragana}\p{Script=Katakana}]\s*){3}|[a-z]{4}/iu.test(raw))titleHint=raw
                    }
                }finally{if(!signal?.aborted)await w.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT})}
            }
            checkAbort(signal)
            const footer=await abortable(w.recognize(normalized,{rectangle:printingQuick
                ? {left:20,top:1135,width:505,height:120}
                : {left:20,top:1080,width:860,height:175}}),signal)
            const footerText=footer.data.text.trim().slice(0,500)
            if(resized&&!outlineText&&!titleHint&&hasJapaneseFooter(footerText)){
                checkAbort(signal)
                // The wider, unsharpened crop keeps neighboring kana strokes separate.
                const nameImage=await sharp(resized).extract({left:165,top:35,width:350,height:80}).resize(1050,240).grayscale().normalize().png().toBuffer()
                checkAbort(signal)
                await w.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE})
                try{
                    checkAbort(signal)
                    const {data:name}=await abortable(w.recognize(nameImage),signal)
                    const raw=name.text.slice(0,250),clean=raw.normalize('NFKC').trim()
                    if(name.confidence>=80&&kanaCount(clean)>=3&&/^[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー・ \t]+(?:ex|V(?:MAX|STAR)?)?$/iu.test(clean))titleHint=raw
                }finally{if(!signal?.aborted)await w.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT})}
            }
            let titleLine
            // The index only uses the extra title line when it has no reliable printing number.
            if(readTitleLine&&!quick&&!titleHint&&title.data.confidence<70&&
                extractCardEvidence({footer:footerText,footerConfidence:footer.data.confidence}).number===null){
                resized=resized||await sharp(buffer,{limitInputPixels:20000000}).rotate().flatten({background:'#fff'}).resize(900,1260,{fit:'fill'}).png().toBuffer()
                const pixels=await sharp(resized).extract({left:140,top:51,width:540,height:70})
                    .resize({width:1080}).grayscale().normalize().sharpen().threshold(140).png().toBuffer()
                checkAbort(signal)
                await w.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE})
                try{
                    const {data}=await abortable(w.recognize(pixels),signal)
                    if(data.confidence>=70)titleLine=data.text.trim().slice(0,160)
                }finally{if(!signal?.aborted)await w.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT})}
            }
            return {title:outlineText?[title.data.text.trim().slice(0,249),outlineText].join('\n'):title.data.text.trim().slice(0,500),...(titleHint?{titleHint}:{}),...(titleLine?{titleLine}:{}),footer:footerText,confidence:title.data.confidence,titleConfidence:title.data.confidence,footerConfidence:footer.data.confidence,...(details?await readBody():{})}
        }catch(error){
            if(signal?.aborted){workerPromise=null;await w.terminate();if(promoWorkerPromise){const p=promoWorkerPromise;promoWorkerPromise=null;await (await p).terminate()}}
            throw error
        }
    })
    queue=job.catch(()=>{})
    return abortable(job,signal)
}
function readPromoTitle(buffer,{signal,cropped=false,reframed=false}={}){
    const job=queue.then(async()=>{
        checkAbort(signal)
        const resized=await sharp(buffer,{limitInputPixels:20000000}).rotate().resize(450,630,{fit:'fill'}).png().toBuffer()
        const titleRegion=reframed?{left:73,top:12,width:136,height:48}
            :cropped?{left:80,top:16,width:130,height:44}:{left:72,top:41,width:135,height:44}
        const crop=await sharp(resized).extract(titleRegion)
            .resize(titleRegion.width*(reframed?5:4)).grayscale().normalize().sharpen().png().toBuffer()
        const english=await promoWorker()
        checkAbort(signal)
        await english.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE})
        const {data}=await english.recognize(crop)
        checkAbort(signal)
        const clean=data.text.trim().replace(/^[^a-z]+|[^a-z]+$/gi,'')
        return data.confidence>=(cropped?40:45)&&/^[a-z][a-z .'-]{3,39}$/i.test(clean)?{title:clean,titleConfidence:data.confidence}:null
    })
    queue=job.catch(()=>{})
    return abortable(job,signal)
}
function readPrintingFractionRegion(buffer,{signal}={}){
    const job=queue.then(async()=>{
        checkAbort(signal)
        const normalized=await sharp(buffer,{limitInputPixels:20000000}).rotate().flatten({background:'#fff'}).resize(720,1008,{fit:'fill'}).png().toBuffer()
        const english=await promoWorker()
        checkAbort(signal)
        try{
            await english.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE,user_defined_dpi:'300'})
            const sides=[],reads=[[],[]],crops=[[0,118,944,110,50],[0,118,950,110,44],[1,600,954,120,40],[1,600,958,120,36],
                [0,90,930,150,60],[0,90,944,150,50],[0,90,950,150,44],[0,110,948,130,30],[0,110,950,130,28],
                [1,540,930,180,60],[1,540,944,180,50],[1,620,958,100,36],[1,620,960,100,34]]
            // Independent overlapping bands cover higher footer layouts after the usual bottom crops fail.
            for(let top=806;top<=926;top+=30)for(const [side,left,width] of [[0,90,150],[1,540,180]])for(const delta of [0,6])crops.push([side,left,top+delta,width,60-delta])
            let observed
            for(const [index,[side,left,top,width,height]] of crops.entries()){
                if(index>=4&&sides.length)break
                if(index===1&&!reads[0].length)continue
                checkAbort(signal)
                const crop=await sharp(normalized).extract({left,top,width,height}).resize(width*5,height*5).grayscale().normalize().sharpen().png().toBuffer()
                const {data}=await english.recognize(crop,{}, {text:true,blocks:true})
                checkAbort(signal)
                const fractions=[]
                for(const block of data.blocks||[])for(const paragraph of block.paragraphs||[])for(const line of paragraph.lines||[])for(const [wordIndex,word] of (line.words||[]).entries()){
                    const symbols=word.symbols||[],text=symbols.map(symbol=>symbol.text).join('')
                    for(const match of text.matchAll(/(?<![A-Za-z\d])(\d{1,3})\/(\d{1,3})(?!\d)/g)){
                        if(Number(match[2])===0)continue
                        const adjacent=index=>(line.words[index]?.symbols||[]).map(symbol=>symbol.text).join('').trim()
                        if((match.index===0&&/^\d+$/.test(adjacent(wordIndex-1)))||
                            (match.index+match[0].length===text.length&&/^\d+$/.test(adjacent(wordIndex+1))))continue
                        let offset=0
                        const selected=symbols.filter(symbol=>{
                            const start=offset;offset+=symbol.text.length
                            return start<match.index+match[0].length&&offset>match.index
                        })
                        if(!selected.length||selected.some(symbol=>!Number.isFinite(symbol.confidence)||symbol.confidence<90||
                            !symbol.bbox||!['x0','y0','x1','y1'].every(key=>Number.isFinite(symbol.bbox[key]))||
                            symbol.bbox.x0<=0||symbol.bbox.y0<=0||symbol.bbox.x1>=width*5||symbol.bbox.y1>=height*5||
                            symbol.bbox.x1-symbol.bbox.x0<2||symbol.bbox.y1<=symbol.bbox.y0))continue
                        const x0=Math.max(1,Math.floor((left+Math.min(...selected.map(symbol=>symbol.bbox.x0))/5)/2)-2)
                        const y0=Math.max(1,Math.floor((top+Math.min(...selected.map(symbol=>symbol.bbox.y0))/5)/2)-2)
                        const x1=Math.min(359,Math.ceil((left+Math.max(...selected.map(symbol=>symbol.bbox.x1))/5)/2)+2)
                        const y1=Math.min(503,Math.ceil((top+Math.max(...selected.map(symbol=>symbol.bbox.y1))/5)/2)+2)
                        fractions.push({number:String(Number(match[1])),total:String(Number(match[2])),region:[x0,y0,x1-x0,y1-y0]})
                    }
                }
                if(fractions.length>1)return null
                const current=fractions[0]
                if(!current)continue
                if(observed&&(current.number!==observed.number||current.total!==observed.total))return null
                observed=current
                const edges=region=>[region[0],region[1],region[0]+region[2],region[1]+region[3]]
                const previous=reads[side].find(read=>edges(read.region).every((value,index)=>Math.abs(value-edges(current.region)[index])<=2))
                if(previous)sides.push(previous)
                reads[side].push(current)
            }
            return sides[0]||null
        }finally{await english.setParameters({user_defined_dpi:'0'})}
    })
    queue=job.catch(()=>{})
    return abortable(job,signal)
}
function readCardText(buffer,options){return readRegions(buffer,options)}
function readCardDetails(buffer,{signal}={}){return readRegions(buffer,{signal},true)}
async function closeOcr(){await queue;if(workerPromise){const w=await workerPromise;await w.terminate();workerPromise=null}if(promoWorkerPromise){const w=await promoWorkerPromise;await w.terminate();promoWorkerPromise=null}}
module.exports={readCardText,readPromoTitle,readPrintingFractionRegion,readCardDetails,closeOcr,eraseBoundaryBlack,prepareOcr:()=>Promise.all([worker(),promoWorker()])}
