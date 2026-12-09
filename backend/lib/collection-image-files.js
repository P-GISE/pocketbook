const fs=require('node:fs/promises'),{constants}=require('node:fs'),path=require('node:path')
const {randomUUID}=require('node:crypto')
const fail=(status,message)=>Object.assign(Error(message),{status})
const ownerPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/
const hashPattern=/^[a-f0-9]{64}$/
function createImageFiles({root,minFreeBytes=2*1024**3}){
 root=path.resolve(root)
 const directory=owner=>{if(!ownerPattern.test(owner))throw fail(400,'계정을 확인해주세요.');return path.join(root,owner)}
 const filename=(owner,hash)=>{if(!hashPattern.test(hash))throw fail(400,'사진 주소가 올바르지 않습니다.');return path.join(directory(owner),hash)}
 async function checkedDirectory(dir,create=false){
  if(create)await fs.mkdir(dir,{recursive:true,mode:0o700})
  const info=await fs.lstat(dir)
  if(!info.isDirectory()||info.isSymbolicLink())throw fail(503,'사진 저장 경로를 확인할 수 없습니다.')
 }
 async function open(owner,hash){
  const file=filename(owner,hash)
  let handle
  try{
   await checkedDirectory(root);await checkedDirectory(directory(owner))
   handle=await fs.open(file,constants.O_RDONLY|(constants.O_NOFOLLOW||0))
   const stat=await handle.stat()
   if(!stat.isFile()||stat.size<1||stat.size>15*1024*1024)throw fail(404,'사진을 찾을 수 없습니다.')
   return {handle,size:stat.size}
  }catch(error){await handle?.close();if(error.code==='ENOENT')throw fail(404,'사진을 찾을 수 없습니다.');throw error}
 }
 return {
  root,
  async put(owner,hash,bytes){
   const file=filename(owner,hash)
   await checkedDirectory(root,true);await checkedDirectory(directory(owner),true)
   try{const existing=await open(owner,hash);try{if(existing.size!==bytes.length)throw fail(503,'저장된 사진의 크기를 확인할 수 없습니다.');return}finally{await existing.handle.close()}}catch(error){if(error.status!==404)throw error}
   const space=await fs.statfs(root)
   if(space.bavail*space.bsize<minFreeBytes+bytes.length)throw fail(507,'서버 사진 저장 공간이 부족합니다. 잠시 후 다시 시도해주세요.')
   const temporary=path.join(directory(owner),'.upload-'+randomUUID())
   let handle
   try{
    handle=await fs.open(temporary,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|(constants.O_NOFOLLOW||0),0o600)
    await handle.writeFile(bytes);await handle.sync()
    await handle.close();handle=null
    await fs.link(temporary,file)
   }catch(error){
    if(error.code==='EEXIST'){
     const existing=await open(owner,hash)
     try{if(existing.size!==bytes.length)throw fail(503,'저장된 사진의 크기를 확인할 수 없습니다.')}finally{await existing.handle.close()}
     return
    }
    throw error
   }finally{await handle?.close();await fs.unlink(temporary).catch(error=>{if(error.code!=='ENOENT')throw error})}
  },
  open,
  async read(owner,hash){const file=await open(owner,hash);try{return await file.handle.readFile()}finally{await file.handle.close()}},
  async exists(owner,hash,size){try{const file=await open(owner,hash);try{return file.size===Number(size)}finally{await file.handle.close()}}catch(error){if(error.status===404)return false;throw error}},
  async remove(owner,hash){await fs.unlink(filename(owner,hash)).catch(error=>{if(error.code!=='ENOENT')throw error})},
  async retire(owner,time){try{await checkedDirectory(directory(owner));const temporary=path.join(directory(owner),'.retire-'+randomUUID());await fs.writeFile(temporary,String(time),{mode:0o600,flag:'wx'});await fs.rename(temporary,path.join(directory(owner),'.retired-at'))}catch(error){if(error.code!=='ENOENT')throw error}},
  async owners(){try{return (await fs.readdir(root,{withFileTypes:true})).filter(e=>e.isDirectory()&&!e.isSymbolicLink()&&ownerPattern.test(e.name)).map(e=>e.name)}catch(error){if(error.code==='ENOENT')return [];throw error}},
  async removeRetired(owner,time,retention){
   const dir=directory(owner);await checkedDirectory(dir)
   const marker=path.join(dir,'.retired-at')
   let retired
   try{retired=Number(await fs.readFile(marker,'utf8'))}catch(error){if(error.code!=='ENOENT')throw error;await fs.writeFile(marker,String(time),{mode:0o600});return false}
   if(!Number.isFinite(retired)||retired>time-retention)return false
   if(path.dirname(path.resolve(dir))!==root)throw fail(503,'사진 경로를 확인해주세요.')
   await fs.rm(dir,{recursive:true});return true
  }
 }
}
module.exports={createImageFiles,ownerPattern,hashPattern}
