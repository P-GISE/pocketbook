const {createHash}=require('node:crypto'),sharp=require('sharp')
const {pipeline}=require('node:stream/promises')
const {createImageFiles,hashPattern}=require('./collection-image-files')
const PREFIX='/api/auth/collection/images/',MAX_BYTES=100*1024*1024,MAX_IMAGE_BYTES=15*1024*1024,RETENTION=48*3600000
const imageFields=new Set(['image','scannedImage','originalImage','referenceImage','sourceImage','src'])
const fail=(status,message)=>Object.assign(Error(message),{status})
const parse=value=>typeof value==='string'?JSON.parse(value):value
function imageHash(value){
 if(typeof value!=='string'||!value.startsWith(PREFIX))return null
 const hash=value.slice(PREFIX.length)
 if(!hashPattern.test(hash))throw fail(400,'사진 주소가 올바르지 않습니다.')
 return hash
}
function references(value){
 const hashes=new Set()
 function walk(item,depth=0){
  if(depth>20)throw fail(400,'컬렉션 형식을 확인해주세요.')
  if(!item||typeof item!=='object')return
  for(const [key,value] of Object.entries(item)){
   if(imageFields.has(key)){const hash=imageHash(value);if(hash)hashes.add(hash)}
   if(value&&typeof value==='object')walk(value,depth+1)
  }
 }
 walk(value);return hashes
}
function createCollectionImages({pool,root=process.env.POCKETBOOK_COLLECTION_IMAGES,files,now=Date.now,maxBytes=MAX_BYTES,minFreeBytes}){
 files=files||createImageFiles({root,minFreeBytes})
 const select=async(db,sql,args=[])=>(await db.execute(sql,args))[0]
 const one=async(db,sql,args=[])=>(await select(db,sql,args))[0]
 async function transaction(owner,token,operation){
  if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw fail(401,'다시 로그인해주세요.')
  const db=await pool.getConnection()
  try{
   await db.beginTransaction()
   try{
    if(!await one(db,'SELECT id FROM app_users WHERE id=? FOR UPDATE',[owner]))throw fail(401,'다시 로그인해주세요.')
    const hash=createHash('sha256').update(token).digest('hex')
    if(!await one(db,'SELECT token_hash FROM app_sessions WHERE token_hash=? AND user_id=? AND expires_at>? FOR UPDATE',[hash,owner,now()]))throw fail(401,'다시 로그인해주세요.')
    const result=await operation(db);await db.commit();return result
   }catch(error){await db.rollback();throw error}
  }finally{db.release()}
 }
 async function active(owner,hash){
  if(!hashPattern.test(hash))throw fail(404,'사진을 찾을 수 없습니다.')
  const row=await one(pool,"SELECT mime_type,byte_size FROM collection_images WHERE owner_id=? AND content_hash=? AND status='active'",[owner,hash])
  if(!row)throw fail(404,'사진을 찾을 수 없습니다.')
  return row
 }
 return {
  files,references,maxBytes,
  async put(owner,token,bytes,mime){
   if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>MAX_IMAGE_BYTES)throw fail(413,'사진은 한 장에 15 MB 이하여야 해요.')
   const expected={'image/jpeg':'jpeg','image/png':'png','image/webp':'webp'}[mime]
   if(!expected)throw fail(400,'JPEG·PNG·WebP 사진을 선택해주세요.')
   try{
    const info=await sharp(bytes,{limitInputPixels:20000000,failOn:'warning'}).metadata()
    if(info.format!==expected||!info.width||!info.height||info.width*info.height>20000000||(info.pages||1)!==1)throw Error('invalid_image')
    await sharp(bytes,{limitInputPixels:20000000,failOn:'warning'}).timeout({seconds:15}).stats()
   }catch{throw fail(400,'사진 전체를 읽을 수 없습니다. 다른 원본 사진을 선택해주세요.')}
   const hash=createHash('sha256').update(bytes).digest('hex')
   return transaction(owner,token,async db=>{
    const existing=await one(db,'SELECT status,byte_size FROM collection_images WHERE owner_id=? AND content_hash=?',[owner,hash])
    const total=await one(db,"SELECT COALESCE(SUM(byte_size),0) AS bytes,COUNT(*) AS count FROM collection_images WHERE owner_id=? AND status IN ('active','pending')",[owner])
    const additional=!existing||existing.status==='orphaned'?bytes.length:0
    if(Number(total.bytes)+additional>2*maxBytes||(!existing&&Number(total.count)>=12000))throw fail(413,'사진 업로드 대기 공간이 가득 찼어요. 저장을 완료한 뒤 다시 시도해주세요.')
    await files.put(owner,hash,bytes)
    if(!existing)await db.execute('INSERT INTO collection_images(owner_id,content_hash,mime_type,byte_size,status,created_at) VALUES(?,?,?,?,?,?)',[owner,hash,mime,bytes.length,'pending',now()])
    else if(existing.status!=='active')await db.execute("UPDATE collection_images SET status='pending',created_at=?,orphaned_at=NULL WHERE owner_id=? AND content_hash=?",[now(),owner,hash])
    return {ownerId:owner,image:PREFIX+hash,bytes:bytes.length}
   })
  },
  async activate(db,owner,collection,metadataBytes){
   const needed=references(collection),rows=await select(db,'SELECT content_hash,byte_size FROM collection_images WHERE owner_id=?',[owner]),byHash=new Map(rows.map(r=>[r.content_hash,r]))
   let total=metadataBytes
   for(const hash of needed){
    const row=byHash.get(hash)
    if(!row||!await files.exists(owner,hash,row.byte_size))throw fail(400,'저장할 사진 파일을 찾지 못했어요. 사진을 다시 선택해주세요.')
    total+=Number(row.byte_size)
   }
   if(total>maxBytes)throw fail(413,'사진과 카드 정보를 합쳐 100MB 이하로 저장해주세요.')
   await db.execute("UPDATE collection_images SET status='orphaned',orphaned_at=? WHERE owner_id=? AND status='active'",[now(),owner])
   for(const hash of needed)await db.execute("UPDATE collection_images SET status='active',orphaned_at=NULL WHERE owner_id=? AND content_hash=?",[owner,hash])
   return total
  },
  async send(owner,hash,res){
   const row=await active(owner,hash),file=await files.open(owner,hash)
   if(file.size!==Number(row.byte_size)){await file.handle.close();throw fail(503,'사진 파일의 크기를 확인할 수 없습니다.')}
   res.set({'Content-Type':row.mime_type,'Content-Length':String(file.size),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'})
   await pipeline(file.handle.createReadStream({start:0,autoClose:true}),res)
  },
  async buffer(owner,value){const hash=imageHash(value);if(!hash)return null;await active(owner,hash);return files.read(owner,hash)},
  retireOwner:owner=>files.retire(owner,now()),
  async pruneExpired(){
   const cutoff=now()-RETENTION,result={files:0,owners:0}
   const owners=await select(pool,"SELECT DISTINCT owner_id FROM collection_images WHERE (status='orphaned' AND orphaned_at<?) OR (status='pending' AND created_at<?)",[cutoff,cutoff])
   for(const row of owners){
    const db=await pool.getConnection()
    try{
     await db.beginTransaction()
     try{
      await one(db,'SELECT id FROM app_users WHERE id=? FOR UPDATE',[row.owner_id])
      const expired=await select(db,"SELECT content_hash FROM collection_images WHERE owner_id=? AND ((status='orphaned' AND orphaned_at<?) OR (status='pending' AND created_at<?)) FOR UPDATE",[row.owner_id,cutoff,cutoff])
      for(const image of expired){await files.remove(row.owner_id,image.content_hash);await db.execute('DELETE FROM collection_images WHERE owner_id=? AND content_hash=?',[row.owner_id,image.content_hash]);result.files++}
      await db.commit()
     }catch(error){await db.rollback();throw error}
    }finally{db.release()}
   }
   for(const owner of await files.owners())if(!await one(pool,'SELECT id FROM app_users WHERE id=?',[owner]))if(await files.removeRetired(owner,now(),RETENTION))result.owners++
   return result
  }
 }
}
module.exports={createCollectionImages,imageHash,references,PREFIX,MAX_BYTES,MAX_IMAGE_BYTES,RETENTION}
