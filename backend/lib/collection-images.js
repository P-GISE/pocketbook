const {createHash}=require('node:crypto')
const fields=['image','scannedImage','originalImage','referenceImage','sourceImage']
const prefix='/api/auth/collection/images/'
const pattern=/^\/api\/auth\/collection\/images\/([a-f0-9]{64})$/
const fail=(status,message)=>Object.assign(Error(message),{status})
function imageRefs(collection){return [...new Set((collection?.cards||[]).flatMap(card=>fields.map(field=>card[field])).filter(value=>typeof value==='string'&&pattern.test(value)))]}
function createImageStore(pool){
 return {
  async upload(ownerId,image){
   if(typeof image!=='string'||!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(image))throw fail(400,'사진 형식이 올바르지 않습니다.')
   const id=createHash('sha256').update(image).digest('hex')
   const [[existing]]=await pool.execute('SELECT image_id FROM collection_images WHERE owner_id=? AND image_id=?',[ownerId,id])
   if(!existing){try{await pool.execute('INSERT INTO collection_images(owner_id,image_id,image_data) VALUES(?,?,?)',[ownerId,id,image])}catch(error){if(!['ER_DUP_ENTRY','23505'].includes(error.code))throw error}}
   return {ownerId,url:prefix+id}
  },
  async read(ownerId,id){
   if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))throw fail(404,'사진을 찾을 수 없습니다.')
   const [[row]]=await pool.execute('SELECT image_data FROM collection_images WHERE owner_id=? AND image_id=?',[ownerId,id])
   if(!row)throw fail(404,'사진을 찾을 수 없습니다.')
   return {ownerId,image:row.image_data}
  },
  async verify(ownerId,collection){
   const ids=imageRefs(collection).map(url=>url.slice(prefix.length))
   if(!ids.length)return
   const [rows]=await pool.execute('SELECT image_id FROM collection_images WHERE owner_id=? AND image_id IN ('+ids.map(()=>'?').join(',')+')',[ownerId,...ids])
   if(rows.length!==ids.length)throw fail(400,'저장된 사진을 확인할 수 없습니다. 다시 등록해주세요.')
  },
  async hydrate(ownerId,collection){
   if(!collection)return collection
   const resolved=new Map()
   for(const url of imageRefs(collection))resolved.set(url,(await this.read(ownerId,url.slice(prefix.length))).image)
   return {...collection,cards:collection.cards.map(card=>{const next={...card};for(const field of fields)if(resolved.has(next[field]))next[field]=resolved.get(next[field]);return next})}
  }
 }
}
module.exports={createImageStore,imageRefs}
