const express=require('express')
const MAX_BODY_BYTES=64*1024*1024,MAX_STRUCTURE=500032
let activeRequests=0
function createCollectionRouter({accounts,collections,origins,tokenForRequest,limit=300,bodyLimitBytes=MAX_BODY_BYTES,structureLimit=MAX_STRUCTURE}){
    const router=express.Router(),allowed=new Set(origins),clients=new Map()
    router.use((req,res,next)=>{
        res.set('Cache-Control','no-store')
        if(req.method!=='GET'&&(!allowed.has(req.headers.origin)||req.headers['x-pocketbook-request']!=='1'||!req.is('application/json')))return res.status(403).json({error:'허용된 화면에서 다시 요청해주세요.'})
        next()
    })
    router.use(async(req,res,next)=>{
        try{
            const user=await accounts.session(tokenForRequest(req))
            if(!user)return res.status(401).json({error:'로그인이 필요합니다.'})
            if(req.headers['x-pocketbook-account']!==user.id)return res.status(409).json({error:'로그인 계정이 변경됐어요. 다시 열어주세요.'})
            const time=Date.now()
            for(const [key,value] of clients)if(value.until<=time)clients.delete(key)
            if(clients.size>=2048&&!clients.has(user.id))return res.status(429).json({error:'요청이 많습니다. 잠시 후 다시 시도해주세요.'})
            const entry=clients.get(user.id)||{count:0,until:time+60000};entry.count++;clients.set(user.id,entry)
            if(entry.count>limit)return res.status(429).set('Retry-After','60').json({error:'저장 요청이 많습니다. 잠시 후 다시 시도해주세요.'})
            req.collectionOwner=user.id;next()
        }catch(error){next(error)}
    })
    router.use((req,res,next)=>{
        if(res.destroyed)return
        const declared=req.headers['content-length']
        if(declared!==undefined&&(!/^\d+$/.test(declared)||Number(declared)>bodyLimitBytes))return res.status(413).json({error:'컬렉션 저장 요청은 압축 해제 후 64MiB 이하로 나누어 저장해주세요.'})
        if(activeRequests>=1)return res.status(429).set('Retry-After','1').json({error:'다른 컬렉션을 처리 중입니다. 잠시 후 다시 시도해주세요.'})
        activeRequests++
        const gate={ended:false,pending:false,released:false,release(){
            if(this.ended&&!this.pending&&!this.released){this.released=true;activeRequests--}
        }}
        req.collectionGate=gate
        const end=()=>{gate.ended=true;gate.release()}
        res.once('finish',end);res.once('close',end)
        next()
    })
    const parse=express.json({limit:bodyLimitBytes,strict:true,verify(req,res,buffer,encoding){
        if(encoding!=='utf-8')throw Object.assign(Error('UTF-8 형식의 컬렉션을 사용해주세요.'),{status:415})
        let quoted=false,escaped=false,structures=0
        for(const byte of buffer){
            if(quoted){
                if(escaped)escaped=false
                else if(byte===92)escaped=true
                else if(byte===34)quoted=false
            }else if(byte===34)quoted=true
            else if(byte===123||byte===125||byte===91||byte===93||byte===44||byte===58){
                if(++structures>structureLimit)throw Object.assign(Error('컬렉션 구조가 너무 복잡합니다. 항목을 나누어 저장해주세요.'),{status:413,collectionStructureLimit:true})
            }
        }
    }})
    router.use((req,res,next)=>{
        const gate=req.collectionGate
        gate.pending=true
        parse(req,res,error=>{
            gate.pending=false;gate.release()
            if(!res.destroyed)next(error)
        })
    })
    const handle=operation=>async(req,res,next)=>{
        const gate=req.collectionGate
        gate.pending=true
        try{const result=await operation(req);if(!res.destroyed)res.json(result)}
        catch(error){if(res.destroyed)return;if(error.status)return res.status(error.status).json({error:error.message});next(error)}
        finally{gate.pending=false;gate.release()}
    }
    router.post('/images',handle(req=>collections.uploadImage(req.collectionOwner,req.body?.image)))
    router.get('/images/:id',handle(req=>collections.readImage(req.collectionOwner,req.params.id)))
    router.get('/',handle(req=>collections.read(req.collectionOwner)))
    router.put('/',handle(req=>collections.write(req.collectionOwner,tokenForRequest(req),req.body?.revision,req.body?.collection)))
    router.use((error,req,res,next)=>{
        if(error.status===413)return res.status(413).json({error:error.collectionStructureLimit?error.message:'컬렉션 저장 요청은 압축 해제 후 64MiB 이하로 나누어 저장해주세요.'})
        next(error)
    })
    return router
}
module.exports={createCollectionRouter}
