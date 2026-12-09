const {createHash}=require('node:crypto')
const {publicUrl}=require('./photocard-web-search')
const MAX_COLLECTION_BYTES=100*1024*1024
const BOOKMARK_COLORS=new Set(['rose','sage','sky','lavender','yellow'])
const fail=(status,message)=>Object.assign(Error(message),{status})
const object=value=>value&&typeof value==='object'&&!Array.isArray(value)
const validId=value=>typeof value==='string'&&value.length>0&&value.length<=200&&!/[\u0000-\u001f\u007f]/.test(value)||Number.isSafeInteger(value)&&value>0
const text=(value,max)=>typeof value==='string'&&value.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)
const managedImage=value=>typeof value==='string'&&/^\/api\/auth\/collection\/images\/[a-f0-9]{64}$/.test(value)
function url(value,image=false){
    if(value==null||value==='')return true
    if(typeof value!=='string'||/[\u0000-\u0020\\]/.test(value))return false
    if(image&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value))return true
    if(image&&/^\/(?!\/)/.test(value))return true
    try{const parsed=new URL(value);return ['https:','http:'].includes(parsed.protocol)&&!parsed.username&&!parsed.password}catch{return false}
}
function validateCollection(value){
    let raw
    try{raw=JSON.stringify(value)}catch{throw fail(400,'컬렉션 형식이 올바르지 않습니다.')}
    if(!raw||Buffer.byteLength(raw)>MAX_COLLECTION_BYTES)throw fail(413,'사진을 포함한 컬렉션은 100MB 이하로 저장해주세요.')
    const invalid=()=>{throw fail(400,'카드·바인더 데이터가 올바르지 않습니다.')}
    let nodes=0
    const validJsonText=value=>!value.includes('\0')&&value.isWellFormed()
    function inspect(item,depth=0){
        if(++nodes>250000||depth>20)invalid()
        if(typeof item==='string'&&!validJsonText(item))invalid()
        if(item&&typeof item==='object')for(const key of Object.keys(item)){
            if(!validJsonText(key)||['__proto__','constructor','prototype'].includes(key))invalid()
            inspect(item[key],depth+1)
        }
    }
    inspect(value)
    if(!object(value)||value.version!==2||!Array.isArray(value.cards)||value.cards.length>2000||!Array.isArray(value.binders)||value.binders.length<1||value.binders.length>100)invalid()
    const cards=new Set(),cardIds=new Set(),binders=new Set(),binderIds=new Set()
    for(const card of value.cards){
        if(!object(card)||!validId(card.id)||cards.has(String(card.id))||!text(card.name,200)||!card.name.trim())invalid()
        cards.add(String(card.id));cardIds.add(card.id)
        for(const field of ['image','scannedImage','originalImage','referenceImage','sourceImage'])if(!url(card[field],true))invalid()
        if(!url(card.source))invalid()
        if(card.photocardResearch!=null){
            const research=card.photocardResearch,link=value=>typeof value==='string'&&value.length<=2048&&Boolean(publicUrl(value))
            const title=value=>text(value,200)&&!/[\u0000-\u001f\u007f]/.test(value)
            if(!object(research)||!Array.isArray(research.sources)||research.sources.length>8||research.sources.some(s=>!object(s)||!link(s.url)||!title(s.title))||!Array.isArray(research.images)||research.images.length>4||research.images.some(i=>!object(i)||!link(i.url)||!title(i.title)||!research.sources.some(s=>s.url===i.sourceUrl)))invalid()
        }
        if(card.registeredBinderId!=null&&!validId(card.registeredBinderId))invalid()
        for(const field of ['person','clue','memo'])if(card[field]!=null&&!text(card[field],20000))invalid()
        if(card.copyGroupId!=null&&(!text(card.copyGroupId,200)||!card.copyGroupId||/[\u0000-\u001f\u007f-\u009f]/.test(card.copyGroupId)))invalid()
        if(card.prices!=null&&(!Array.isArray(card.prices)||card.prices.length>1000||card.prices.some(p=>!object(p)||!Number.isFinite(p.amount)||p.amount<0||!/^[A-Z]{3}$/.test(p.currency)||!url(p.purchaseUrl)||['provider','variant','type'].some(k=>typeof p[k]!=='string'))))invalid()
    }
    for(const binder of value.binders){
        if(!object(binder)||!validId(binder.id)||binders.has(String(binder.id))||!text(binder.name,60)||!binder.name.trim()||!['2,2','3,2','3,3'].includes(binder.cols+','+binder.rows)||!object(binder.theme))invalid()
        binders.add(String(binder.id));binderIds.add(binder.id)
        if(!Array.isArray(binder.pages)||binder.pages.length<2||binder.pages.length>60||binder.pages.length%2||!Number.isInteger(binder.spread)||binder.spread<0||binder.spread>=binder.pages.length/2)invalid()
        if(binder.bookmarks!==undefined){
            const marks=binder.bookmarks
            if(!Array.isArray(marks)||marks.length>60||new Set(marks.map(mark=>mark?.page)).size!==marks.length||marks.some(mark=>!object(mark)||Object.keys(mark).some(key=>key!=='page'&&key!=='label'&&key!=='color')||Object.hasOwn(mark,'color')&&!BOOKMARK_COLORS.has(mark.color)||!Number.isInteger(mark.page)||mark.page<1||mark.page>binder.pages.length||!text(mark.label,32)||!mark.label.trim()||/[\u0000-\u001f\u007f-\u009f]/.test(mark.label)))invalid()
        }
        for(const page of binder.pages)if(!Array.isArray(page)||page.length!==9||page.some(id=>id!==null&&(!validId(id)||!cardIds.has(id))))invalid()
        if(binder.theme.image!=null&&binder.theme.image!==''&&(typeof binder.theme.image!=='string'||binder.theme.image.length>=1500000||!managedImage(binder.theme.image)&&!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(binder.theme.image)))invalid()
        if(binder.theme.imageLayers!=null&&(!Array.isArray(binder.theme.imageLayers)||binder.theme.imageLayers.length>6||binder.theme.imageLayers.some(layer=>!object(layer)||typeof layer.src!=='string'||layer.src.length>=350000||!managedImage(layer.src)&&!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(layer.src))))invalid()
    }
    if(!validId(value.activeBinderId)||!binderIds.has(value.activeBinderId))invalid()
    const remote=/^(?:tcgdex:(?:ko|ja|en)|pokemon-korea:ko):[\p{L}\p{N}][\p{L}\p{N}_.-]{0,127}$/u
    if(value.wishlist!=null){
        if(!Array.isArray(value.wishlist)||value.wishlist.length>200)invalid()
        const keys=new Set()
        for(const wish of value.wishlist){
            if(!object(wish)||Object.keys(wish).length!==8||!['id','name','language','setCode','setName','number','image','source'].every(k=>Object.hasOwn(wish,k))||!(wish.setCode===''||typeof wish.setCode==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/.test(wish.setCode))||!text(wish.setName,200)||!text(wish.number,64)||/[\u0000-\u001f\u007f]/.test(wish.name+wish.setName+wish.number)||wish.source!==null&&!(typeof wish.source==='string'&&/^https?:\/\//i.test(wish.source)&&url(wish.source))||!remote.test(wish.id)||!['ko','ja','en'].includes(wish.language)||wish.id.split(':')[1]!==wish.language||keys.has(wish.id)||!text(wish.name,200)||!wish.name.trim()||!url(wish.source)||wish.image!==null&&wish.image!=='/api/cards/catalog/remote/'+encodeURIComponent(wish.id)+'/image')invalid()
            keys.add(wish.id)
        }
    }
    if(value.trackedSets!=null){
        if(!Array.isArray(value.trackedSets)||value.trackedSets.length>20)invalid()
        const keys=new Set()
        for(const set of value.trackedSets){
            const key=set?.language+':'+String(set?.setCode).toLowerCase()
            if(!object(set)||Object.keys(set).length!==3||!['language','setCode','setName'].every(k=>Object.hasOwn(set,k))||/[\u0000-\u001f\u007f]/.test(set.setName)||!['ko','ja','en'].includes(set.language)||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/.test(set.setCode)||!text(set.setName,200)||keys.has(key))invalid()
            keys.add(key)
        }
    }
    return raw
}
function createCollectionStore({pool,images,now=Date.now}){
    const hash=token=>createHash('sha256').update(token).digest('hex')
    return {
        async read(ownerId){
            const [[row]]=await pool.execute('SELECT revision,payload FROM user_collections WHERE user_id=?',[ownerId])
            return {ownerId,revision:row?Number(row.revision):0,collection:row?(typeof row.payload==='string'?JSON.parse(row.payload):row.payload):null}
        },
        async write(ownerId,token,revision,collection){
            if(!Number.isSafeInteger(revision)||revision<0)throw fail(400,'저장 버전이 올바르지 않습니다.')
            const raw=validateCollection(collection)
            if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw fail(401,'다시 로그인해주세요.')
            const connection=await pool.getConnection()
            try{
                await connection.beginTransaction()
                try{
                    const [[user]]=await connection.execute('SELECT id FROM app_users WHERE id=? FOR UPDATE',[ownerId])
                    const [[session]]=await connection.execute('SELECT token_hash FROM app_sessions WHERE token_hash=? AND user_id=? AND expires_at>? FOR UPDATE',[hash(token),ownerId,now()])
                    if(!user||!session)throw fail(401,'다시 로그인해주세요.')
                    const [[current]]=await connection.execute('SELECT revision FROM user_collections WHERE user_id=? FOR UPDATE',[ownerId])
                    if(Number(current?.revision||0)!==revision)throw fail(409,'다른 곳에서 컬렉션이 변경됐어요. 최신 자료를 확인해주세요.')
                    await require('./community-store').assertReservedCardsPresent(connection,ownerId,collection)
                    if(images)await images.activate(connection,ownerId,collection,Buffer.byteLength(raw))
                    const next=revision+1
                    if(current)await connection.execute('UPDATE user_collections SET payload=?,revision=?,updated_at=? WHERE user_id=?',[raw,next,now(),ownerId])
                    else await connection.execute('INSERT INTO user_collections(user_id,revision,payload,updated_at) VALUES(?,?,?,?)',[ownerId,next,raw,now()])
                    await connection.commit()
                    return {ownerId,revision:next}
                }catch(error){await connection.rollback();throw error}
            }finally{connection.release()}
        }
    }
}
module.exports={createCollectionStore,validateCollection,MAX_COLLECTION_BYTES}
