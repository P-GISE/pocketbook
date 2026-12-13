let occupied=false
function acquireHeavyWork(){
 if(occupied)return null
 occupied=true
 let released=false
 return ()=>{if(!released){released=true;occupied=false}}
}
function withHeavyWork(operation){
 return async(req,res)=>{
  const release=acquireHeavyWork()
  if(!release)return res.status(503).set('Retry-After','1').json({error:'다른 사진이나 컬렉션을 처리 중이에요. 잠시 후 다시 시도해주세요.'})
  try{return await operation(req,res)}finally{release()}
 }
}
module.exports={acquireHeavyWork,withHeavyWork}
