const express=require('express')
function createCommunityRouter({accounts,community,origins,tokenForRequest,limit=120,now=Date.now}){
 const router=express.Router(),allowed=new Set(origins),requests=new Map()
 const handle=operation=>async(req,res,next)=>{try{res.json(await operation(req))}catch(error){if(error.status)return res.status(error.status).json({error:error.message});next(error)}}
 router.use((req,res,next)=>{res.set({'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});next()})
 router.get('/shared/:token',handle(req=>community.shared(req.params.token)))
 router.use(async(req,res,next)=>{
  try{
   const user=await accounts.session(tokenForRequest(req))
   if(!user)return res.status(401).json({error:'로그인이 필요합니다.'})
   if(req.headers['x-pocketbook-account']!==user.id)return res.status(409).json({error:'로그인 계정이 변경됐어요. 다시 열어주세요.'})
   if(req.method!=='GET'&&(!allowed.has(req.headers.origin)||req.headers['x-pocketbook-request']!=='1'||!req.is('application/json')))return res.status(403).json({error:'허용된 화면에서 다시 요청해주세요.'})
   const time=now();for(const [key,value] of requests)if(value.until<=time)requests.delete(key)
   const key=user.id+':'+(req.method==='GET'?'read':'write'),entry=requests.get(key)||{count:0,until:time+60000}
   if(requests.size>=4096&&!requests.has(key)||++entry.count>limit)return res.status(429).set('Retry-After','60').json({error:'요청이 많습니다. 잠시 후 다시 시도해주세요.'})
   requests.set(key,entry);req.communityUser=user.id;next()
  }catch(error){next(error)}
 })
 router.use(express.json({limit:'12kb',strict:true}))
 router.get('/shares',handle(req=>community.listShares(req.communityUser)))
 router.post('/shares',handle(req=>community.createShare(req.communityUser,tokenForRequest(req),req.body?.binderId)))
 router.delete('/shares/:id',handle(req=>community.revokeShare(req.communityUser,tokenForRequest(req),req.params.id)))
 router.post('/shared/:token/conversations',handle(req=>community.inquire(req.communityUser,tokenForRequest(req),req.params.token,req.body?.cardId)))
 router.get('/conversations',handle(req=>community.listConversations(req.communityUser)))
 router.get('/conversations/:id',handle(req=>community.getConversation(req.communityUser,req.params.id)))
 router.get('/conversations/:id/messages',handle(req=>community.messages(req.communityUser,req.params.id,req.query.cursor===undefined?0:Number(req.query.cursor))))
 router.post('/conversations/:id/messages',handle(req=>community.sendMessage(req.communityUser,tokenForRequest(req),req.params.id,req.body)))
 for(const action of ['reserve','confirm','cancel'])router.post('/conversations/:id/'+action,handle(req=>community.trade(req.communityUser,tokenForRequest(req),req.params.id,action,req.body)))
 return router
}
module.exports={createCommunityRouter}
