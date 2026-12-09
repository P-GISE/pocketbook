const express=require('express')
const {acquireHeavyWork}=require('../lib/heavy-work')
function createCollectionRouter({accounts,collections,images,origins,tokenForRequest,limit=300}){
    const router=express.Router(),allowed=new Set(origins),clients=new Map()
    if(images)router.get('/images/:hash',async(req,res,next)=>{
        try{
            const user=await accounts.session(tokenForRequest(req))
            if(!user)return res.status(401).json({error:'로그인이 필요합니다.'})
            if(req.headers['x-pocketbook-account']&&req.headers['x-pocketbook-account']!==user.id)return res.status(409).json({error:'로그인 계정이 변경됐어요. 다시 열어주세요.'})
            await images.send(user.id,req.params.hash,res)
        }catch(error){if(res.destroyed)return;if(error.status&&!res.headersSent)return res.status(error.status).json({error:error.message});next(error)}
    })
    router.use((req,res,next)=>{
        res.set('Cache-Control','no-store')
        const upload=images&&req.method==='POST'&&/^\/images\/?$/.test(req.path)
        const type=upload?['image/jpeg','image/png','image/webp'].includes((req.headers['content-type']||'').split(';')[0].trim().toLowerCase()):req.is('application/json')
        if(req.method!=='GET'&&(!allowed.has(req.headers.origin)||req.headers['x-pocketbook-request']!=='1'||!type))return res.status(403).json({error:'허용된 화면에서 다시 요청해주세요.'})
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
        const releaseWork=acquireHeavyWork()
        if(!releaseWork)return res.status(503).set('Retry-After','1').json({error:'다른 사진이나 컬렉션을 처리 중이에요. 잠시 후 다시 시도해주세요.'})
        let processing=false,released=false
        const release=()=>{if(!released){released=true;releaseWork();clearTimeout(timer);res.removeListener('close',close)}}
        const close=()=>{if(!processing)release()}
        let timer=setTimeout(()=>{if(!processing){res.status(408).json({error:'컬렉션 전송 시간이 초과됐어요. 다시 시도해주세요.'});req.destroy();release()}},120000)
        req.collectionStart=()=>{processing=true;clearTimeout(timer)}
        req.collectionComplete=()=>{
            processing=false
            if(res.destroyed||res.writableFinished)return release()
            timer=setTimeout(()=>{res.destroy();release()},120000)
        }
        res.once('close',close);res.once('finish',release)
        next()
    })
    const handle=(operation,status=200)=>async(req,res,next)=>{
        req.collectionStart()
        try{const result=await operation(req);if(!res.destroyed)res.status(status).json(result)}catch(error){if(res.destroyed)return;if(error.status)return res.status(error.status).json({error:error.message});next(error)}finally{req.collectionComplete()}
    }
    if(images)router.post('/images',express.raw({type:['image/jpeg','image/png','image/webp'],limit:'15mb',inflate:false}),handle(req=>images.put(req.collectionOwner,tokenForRequest(req),req.body,(req.headers['content-type']||'').split(';')[0].trim().toLowerCase()),201))
    router.use(express.json({limit:images?'12mb':'101mb',strict:true,inflate:true}))
    router.get('/',handle(req=>collections.read(req.collectionOwner)))
    router.put('/',handle(req=>collections.write(req.collectionOwner,tokenForRequest(req),req.body?.revision,req.body?.collection)))
    return router
}
module.exports={createCollectionRouter}
