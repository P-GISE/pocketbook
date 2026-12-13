const express=require('express')
const {checkPhotos,gradingStatus}=require('../lib/grading-photo-check')
function createGradingRouter({accounts,origins,tokenForRequest,now=Date.now,limit=10,check=checkPhotos}){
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
   const key=user.id+':'+req.method,entry=requests.get(key)||{count:0,until:time+60000},budget=req.method==='GET'?60:limit
   if((requests.size>=4096&&!requests.has(key))||entry.count>=budget)return res.status(429).set('Retry-After','60').json({error:'요청이 많습니다. 잠시 후 다시 시도해주세요.'})
   entry.count++;requests.set(key,entry)
   req.gradingAuthorize=async()=>{
    const current=await accounts.session(token)
    if(!current)throw Object.assign(Error('로그인이 필요합니다.'),{status:401})
    if(current.id!==user.id)throw Object.assign(Error('로그인 계정이 변경됐어요. 다시 열어주세요.'),{status:409})
   }
   next()
  }catch(error){next(error)}
 })
 router.get('/status',(req,res)=>res.json(gradingStatus()))
 router.post('/photo-check',(req,res,next)=>{
  if(occupied)return res.status(503).set('Retry-After','1').json({error:'다른 사진을 점검 중이에요. 잠시 후 다시 시도해주세요.'})
  occupied=true
  const controller=new AbortController();let processing=false,released=false
  const release=()=>{if(!released){released=true;occupied=false;clearTimeout(timer);res.removeListener('close',close)}}
  const close=()=>{controller.abort();if(!processing)release()}
  const timer=setTimeout(()=>{controller.abort();if(!processing){res.status(408).json({error:'사진 전송 시간이 초과됐어요. 다시 시도해주세요.'});req.destroy();release()}},120000)
  res.once('close',close)
  express.json({limit:'81mb',strict:true,inflate:false})(req,res,async error=>{
   if(released||controller.signal.aborted)return
   if(error){release();return res.status(error.status||400).json({error:'사진 요청의 형식이나 크기를 확인해주세요.'})}
   processing=true
   try{
    await req.gradingAuthorize()
    const result=await check(req.body,{signal:controller.signal,authorize:req.gradingAuthorize})
    await req.gradingAuthorize()
    if(!controller.signal.aborted&&!res.destroyed)res.json(result)
   }catch(error){
    if(!res.destroyed){if(error.name==='AbortError')res.status(408).json({error:'사진 점검을 취소했어요. 다시 시도해주세요.'});else if(error.status)res.status(error.status).json({error:error.message});else next(error)}
   }finally{release()}
  })
 })
 return router
}
module.exports={createGradingRouter}
