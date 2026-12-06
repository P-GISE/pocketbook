const express=require('express')
const {searchPhotocard}=require('../lib/photocard-search')
function createPhotocardSearchRouter({accounts,origins,tokenForRequest,search=searchPhotocard,now=Date.now}){
 const router=express.Router(),allowed=new Set(origins),attempts=new Map()
 router.use((req,res,next)=>{res.set('Cache-Control','no-store');if(!allowed.has(req.headers.origin)||req.headers['x-pocketbook-request']!=='1'||!req.is('application/json'))return res.status(403).json({error:'허용된 화면에서 다시 요청해주세요.'});next()})
 router.use(async(req,res,next)=>{try{const user=await accounts.session(tokenForRequest(req));if(!user)return res.status(401).json({error:'로그인이 필요합니다.'});if(req.headers['x-pocketbook-account']!==user.id)return res.status(409).json({error:'계정이 변경됐어요. 다시 열어주세요.'});const time=now();for(const [key,item]of attempts)if(item.until<=time)attempts.delete(key);const entry=attempts.get(user.id)||{count:0,until:time+600000};if(entry.count>=6||attempts.size>=2048&&!attempts.has(user.id))return res.status(429).json({error:'검색 요청이 많습니다. 잠시 후 다시 시도해주세요.'});entry.count++;attempts.set(user.id,entry);next()}catch(error){next(error)}})
 router.use(express.json({limit:'3mb'}))
 router.post('/',async(req,res,next)=>{try{res.json(await search({image:req.body?.image,hint:req.body?.hint}))}catch(error){if(error.status)return res.status(error.status).json({error:error.message});next(error)}})
 return router
}
module.exports={createPhotocardSearchRouter}
