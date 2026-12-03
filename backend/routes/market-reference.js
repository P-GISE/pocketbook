const express=require('express')
function createMarketReferenceRouter({accounts,demand,origins,tokenForRequest,now=Date.now,limit=30}){
 const router=express.Router(),allowed=new Set(origins),attempts=new Map()
 router.use((req,res,next)=>{
  res.set('Cache-Control','no-store')
  if(req.method!=='GET'&&(!allowed.has(req.headers.origin)||req.headers['x-pocketbook-request']!=='1'||!req.is('application/json')))return res.status(403).json({error:'허용된 화면에서 다시 요청해주세요.'})
  next()
 })
 router.use(express.json({limit:'2kb',strict:true}))
 router.use(async(req,res,next)=>{
  try{
   const token=tokenForRequest(req),user=await accounts.session(token)
   if(!user)return res.status(401).json({error:'로그인이 필요합니다.'})
   if(req.headers['x-pocketbook-account']!==user.id)return res.status(409).json({error:'로그인 계정이 변경됐어요. 다시 열어주세요.'})
   const input=req.method==='GET'?req.query:req.body
   if(!input||Array.isArray(input)||typeof input.key!=='string'||input.key.length>180||typeof input.grade!=='string'||input.grade.length>20||Object.keys(input).some(k=>!['key','grade'].includes(k)))return res.status(400).json({error:'올바른 요청이 아닙니다.'})
   if(req.method!=='GET'){
    const time=now();for(const [key,value] of attempts)if(value.until<=time)attempts.delete(key)
    const entry=attempts.get(token)||{count:0,until:time+900000}
    if((attempts.size>=2048&&!attempts.has(token))||entry.count>=limit)return res.status(429).set('Retry-After',String(Math.max(1,Math.ceil((entry.until-time)/1000)))).json({error:'요청이 많습니다. 잠시 후 다시 시도해주세요.'})
    entry.count++;attempts.set(token,entry)
   }
   next()
  }catch(error){next(error)}
 })
 const handle=method=>async(req,res,next)=>{try{res.json(await demand[method](req.method==='GET'?req.query:req.body))}catch(error){next(error)}}
 router.get('/',handle('status'));router.post('/',handle('request'))
 return router
}
module.exports={createMarketReferenceRouter}
