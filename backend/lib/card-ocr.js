const path=require('node:path')
const sharp=require('sharp')
const {createWorker,PSM}=require('tesseract.js')
const {checkAbort,abortable}=require('./request-abort')
let workerPromise,queue=Promise.resolve()
async function worker(){
    if(!workerPromise)workerPromise=createWorker('eng',1,{langPath:path.join(__dirname,'../node_modules/@tesseract.js-data/eng/4.0.0_best_int'),cacheMethod:'none',logger:()=>{}}).catch(error=>{workerPromise=null;throw error})
    return workerPromise
}
async function readCardText(buffer,{signal}={}){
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
            const title=await abortable(w.recognize(normalized,{rectangle:{left:30,top:15,width:840,height:240}}),signal)
            checkAbort(signal)
            const footer=await abortable(w.recognize(normalized,{rectangle:{left:20,top:1080,width:860,height:175}}),signal)
            return {title:title.data.text.trim().slice(0,500),footer:footer.data.text.trim().slice(0,500),confidence:title.data.confidence}
        }catch(error){
            if(signal?.aborted){workerPromise=null;await w.terminate()}
            throw error
        }
    })
    queue=job.catch(()=>{})
    return abortable(job,signal)
}
async function closeOcr(){await queue;if(workerPromise){const w=await workerPromise;await w.terminate();workerPromise=null}}
module.exports={readCardText,closeOcr}
