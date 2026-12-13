const {getPool,close}=require('../lib/db')
const {createCollectionImages}=require('../lib/collection-images')
async function main(){
 if(!process.env.POCKETBOOK_COLLECTION_IMAGES)throw Error('collection_image_root_not_configured')
 const result=await createCollectionImages({pool:getPool()}).pruneExpired()
 console.log(JSON.stringify(result))
}
main().catch(()=>{console.error('collection_image_cleanup_failed');process.exitCode=1}).finally(close)
