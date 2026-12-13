const express=require('express')
function createGradingReviewsRouter({accounts,reviews,origins,tokenForRequest,now=Date.now,limit=60}){
 const router=express.Router(),allowed=new Set(origins),requests=new Map()
 let occupied=false
 router.use((req,res,next)=>{res.set({'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});next()})
 router.use(async(req,res,next)=>{
  try{
   const token=tokenForRequest(req),user=await accounts.session(token)
   if(!user)return res.status(401).json({error:'로그인이 필요합니다.'})
   if(req.headers['x-pocketbook-account']!==user.id)return res.status(409).json({error:'로그인 계정이 변경됐어요. 다시 열어주세요.'})
   if(req.method!=='GET'&&(!allowed.has(req.headers.origin)||req.headers['x-pocketbook-request']!=='1'||!req.is('application/json')))return res.status(403).json({error:'허용된 화면에서 다시 요청해주세요.'})
   const time=now();for(const [key,value] of requests)if(value.until<=time)requests.delete(key)
   const key=user.id+':'+req.method,entry=requests.get(key)||{count:0,until:time+60000}
   if((requests.size>=4096&&!requests.has(key))||++entry.count>(req.method==='GET'?limit:Math.min(limit,10)))return res.status(429).set('Retry-After','60').json({error:'요청이 많습니다. 잠시 후 다시 시도해주세요.'})
   requests.set(key,entry);req.reviewActor=user.id;req.reviewToken=token
   req.reviewAuthorize=async()=>{if((await accounts.session(token))?.id!==user.id)throw Object.assign(Error('다시 로그인해주세요.'),{status:401})}
   next()
  }catch(error){next(error)}
 })
 const handle=(operation,status=200)=>async(req,res,next)=>{try{const result=await operation(req);await req.reviewAuthorize();if(!res.destroyed)res.status(status).json(result)}catch(error){if(error.status)return res.status(error.status).json({error:error.message});next(error)}}
 const upload=(operation,bodyLimit='81mb')=>(req,res,next)=>{
  if(occupied)return res.status(503).set('Retry-After','1').json({error:'다른 사진을 처리 중이에요. 잠시 후 다시 시도해주세요.'})
  occupied=true;let processing=false,released=false
  const release=()=>{if(!released){released=true;occupied=false;clearTimeout(timer);res.removeListener('close',close)}}
  const close=()=>{if(!processing)release()}
  const timer=setTimeout(()=>{if(!processing){res.status(408).json({error:'사진 전송 시간이 초과됐어요.'});req.destroy();release()}},120000)
  res.once('close',close)
  express.json({limit:bodyLimit,strict:true,inflate:false})(req,res,async error=>{
   if(released)return
   if(error){release();return res.status(error.status||400).json({error:'요청의 형식이나 크기를 확인해주세요.'})}
   processing=true
   try{await req.reviewAuthorize();await handle(operation)(req,res,next)}catch(error){next(error)}finally{release()}
  })
 }
 router.get('/rules',handle(req=>reviews.rules(req.reviewActor)))
 router.get('/mine',handle(req=>reviews.mine(req.reviewActor,req.query.cardId)))
 router.get('/queue',handle(req=>reviews.queue(req.reviewActor)))
 router.get('/assessments/:id',handle(req=>reviews.assessment(req.reviewActor,req.params.id)))
 router.get('/observations/:id',handle(req=>reviews.observation(req.reviewActor,req.params.id)))
 router.get('/market',handle(req=>reviews.market(req.reviewActor,req.query)))
 router.post('/assessments',upload(req=>reviews.submitAssessment(req.reviewActor,req.reviewToken,req.body)))
 router.post('/observations',upload(req=>reviews.submitObservation(req.reviewActor,req.reviewToken,req.body),'12mb'))
 router.use(express.json({limit:'4kb',strict:true,inflate:false}))
 router.post('/assessments/:id/analyze',handle(req=>reviews.analyze(req.reviewActor,req.reviewToken,req.params.id,req.body),202))
 router.post('/assessments/:id/review',handle(req=>reviews.reviewAssessment(req.reviewActor,req.reviewToken,req.params.id,req.body)))
 router.post('/observations/:id/review',handle(req=>reviews.reviewObservation(req.reviewActor,req.reviewToken,req.params.id,req.body)))
 router.delete('/assessments/:id',handle(req=>reviews.removeAssessment(req.reviewActor,req.reviewToken,req.params.id)))
 router.delete('/observations/:id',handle(req=>reviews.removeObservation(req.reviewActor,req.reviewToken,req.params.id)))
 return router
}
module.exports={createGradingReviewsRouter}
