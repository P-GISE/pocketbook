const {createHash,randomBytes,randomUUID}=require('node:crypto')
const fail=(status,message)=>Object.assign(Error(message),{status})
const hash=value=>createHash('sha256').update(value).digest('hex')
const parse=value=>typeof value==='string'?JSON.parse(value):value
const select=async(db,sql,args=[])=> (await db.execute(sql,args))[0]
const one=async(db,sql,args=[])=> (await select(db,sql,args))[0]
const participant=(c,id)=>{if(!c||![c.ownerId,c.buyerId].includes(id))throw fail(404,'대화를 찾을 수 없습니다.')}
async function publicImage(value,owner,images){
 if(typeof value!=='string')return null
 if(/^\/api\/cards\/catalog\/[A-Za-z0-9%_.\/-]+\/image$/.test(value))return value
 const privateImage=images&&value.startsWith('/api/auth/collection/images/')
 if(!privateImage&&(!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)||value.length>1500000))return null
 try{
  const bytes=privateImage?await images.buffer(owner,value):Buffer.from(value.split(',')[1],'base64')
  const preview=await require('sharp')(bytes,{limitInputPixels:20000000}).rotate().resize({width:1200,height:1200,fit:'inside',withoutEnlargement:true}).webp({quality:82}).toBuffer()
  return preview.length<=1048576?'data:image/webp;base64,'+preview.toString('base64'):null
 }catch{return null}
}
async function cardSummary(card,owner,images){return {id:card.id,name:card.name,image:await publicImage(card.image,owner,images),catalogId:typeof card.catalogId==='string'||Number.isSafeInteger(card.catalogId)?card.catalogId:null}}
async function publicBinder(share,owner,collection,slots,images){
 const binder=collection?.binders.find(b=>String(b.id)===String(share.binder_id))
 if(!binder)throw fail(404,'공유 바인더를 찾을 수 없습니다.')
 const ids=new Set(binder.pages.flat().filter(id=>id!==null).map(String)),theme={}
 for(const key of ['cover','page','pattern','font','accent','textColor'])if(typeof binder.theme[key]==='string')theme[key]=binder.theme[key].slice(0,100)
 if(binder.theme.image)theme.image=await publicImage(binder.theme.image,owner.id,images)
 const cards=[]
 for(const card of collection.cards.filter(c=>ids.has(String(c.id))))cards.push({...await cardSummary(card,owner.id,images),tradeState:slots.find(s=>s.card_id===String(card.id))?.state||'available'})
 return {share:{id:share.id,binderId:binder.id},owner:{id:owner.id,nickname:owner.nickname},binder:{id:binder.id,name:binder.name,cols:binder.cols,rows:binder.rows,pages:binder.pages,theme},cards}
}
function transition(current,actor,action,input,now){
 participant(current,actor)
 if(!Number.isSafeInteger(input?.revision)||input.revision<0)throw fail(400,'거래 버전을 확인해주세요.')
 if(input.revision!==current.revision)throw fail(409,'거래가 변경됐어요. 새로 확인해주세요.')
 if(['completed','cancelled'].includes(current.state))throw fail(409,'종료된 거래는 변경할 수 없습니다.')
 const next={...current,revision:current.revision+1}
 if(action==='reserve'){
  if(actor!==current.ownerId)throw fail(403,'판매자만 예약할 수 있습니다.')
  if(!Number.isSafeInteger(input.amountMinor)||input.amountMinor<0||input.amountMinor>1000000000000||!['KRW','USD','JPY','EUR'].includes(input.currency))throw fail(400,'가격과 통화를 확인해주세요.')
  Object.assign(next,{state:'reserved',amountMinor:input.amountMinor,currency:input.currency,ownerConfirmedAt:null,buyerConfirmedAt:null})
 }else if(action==='confirm'){
  if(current.state!=='reserved')throw fail(409,'예약 후 거래 완료를 확인해주세요.')
  next[actor===current.ownerId?'ownerConfirmedAt':'buyerConfirmedAt']=now
  if(next.ownerConfirmedAt!==null&&next.buyerConfirmedAt!==null)next.state='completed'
 }else if(action==='cancel')Object.assign(next,{state:'cancelled',ownerConfirmedAt:null,buyerConfirmedAt:null})
 else throw fail(400,'잘못된 거래 요청입니다.')
 return next
}
function conversation(row){return row?{id:row.id,ownerId:row.owner_id,buyerId:row.buyer_id,card:parse(row.card_summary),state:row.state,revision:Number(row.revision),amountMinor:row.amount_minor===null?null:Number(row.amount_minor),currency:row.currency,ownerConfirmedAt:row.owner_confirmed_at===null?null:Number(row.owner_confirmed_at),buyerConfirmedAt:row.buyer_confirmed_at===null?null:Number(row.buyer_confirmed_at),createdAt:Number(row.created_at)}:null}
function createCommunityStore({pool,images,now=Date.now}){
 async function collection(db,owner){return parse((await one(db,'SELECT payload FROM user_collections WHERE user_id=?',[owner]))?.payload)}
 async function transaction(actor,token,owner,operation){
  if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw fail(401,'다시 로그인해주세요.')
  const db=await pool.getConnection()
  try{
   await db.beginTransaction()
   try{
    // Same owner row lock as collection writes; sorted participant locks avoid cross-trade inversions.
    for(const id of [...new Set([owner,actor])].sort())if(!await one(db,'SELECT id FROM app_users WHERE id=? FOR UPDATE',[id]))throw fail(401,'다시 로그인해주세요.')
    if(!await one(db,'SELECT token_hash FROM app_sessions WHERE token_hash=? AND user_id=? AND expires_at>? FOR UPDATE',[hash(token),actor,now()]))throw fail(401,'다시 로그인해주세요.')
    const result=await operation(db);await db.commit();return result
   }catch(error){await db.rollback();throw error}
  }finally{db.release()}
 }
 async function shareByToken(db,token){
  if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw fail(404,'공유 바인더를 찾을 수 없습니다.')
  const share=await one(db,'SELECT * FROM binder_shares WHERE token_hash=? AND revoked_at IS NULL',[hash(token)])
  if(!share)throw fail(404,'공유 바인더를 찾을 수 없습니다.')
  return share
 }
 async function withConversation(actor,token,id,operation){
  const snapshot=conversation(await one(pool,'SELECT * FROM card_conversations WHERE id=?',[id]));participant(snapshot,actor)
  return transaction(actor,token,snapshot.ownerId,async db=>{
   const current=conversation(await one(db,'SELECT * FROM card_conversations WHERE id=? FOR UPDATE',[id]));participant(current,actor)
   return operation(db,current)
  })
 }
 const message=row=>({id:row.id,conversationId:row.conversation_id,senderId:row.sender_id,clientMessageId:row.client_message_id,text:row.body,createdAt:Number(row.created_at),sequence:Number(row.sequence_number)})
 return {
  async shared(token){
   const share=await shareByToken(pool,token),owner=await one(pool,'SELECT id,nickname FROM app_users WHERE id=?',[share.owner_id])
   if(!owner)throw fail(404,'공유 바인더를 찾을 수 없습니다.')
   const result=await publicBinder(share,owner,await collection(pool,owner.id),await select(pool,"SELECT card_id,state FROM card_trade_slots WHERE owner_id=? AND (conversation_id IS NOT NULL OR state='completed')",[owner.id]),images)
   await shareByToken(pool,token)
   return result
  },
  async listShares(actor){return {shares:(await select(pool,'SELECT id,binder_id,created_at,revoked_at FROM binder_shares WHERE owner_id=? AND revoked_at IS NULL ORDER BY created_at DESC',[actor])).map(s=>({id:s.id,binderId:s.binder_id,createdAt:Number(s.created_at)}))}},
  async createShare(actor,token,binderId){
   return transaction(actor,token,actor,async db=>{
    const binder=(await collection(db,actor))?.binders.find(b=>String(b.id)===String(binderId))
    if(!binder)throw fail(404,'바인더를 찾을 수 없습니다.')
    await db.execute('UPDATE binder_shares SET revoked_at=? WHERE owner_id=? AND binder_id=? AND revoked_at IS NULL',[now(),actor,String(binder.id)])
    const id=randomUUID(),access=randomBytes(32).toString('hex')
    await db.execute('INSERT INTO binder_shares(id,owner_id,binder_id,token_hash,created_at) VALUES(?,?,?,?,?)',[id,actor,String(binder.id),hash(access),now()])
    return {share:{id,binderId:binder.id},token:access}
   })
  },
  async revokeShare(actor,token,id){return transaction(actor,token,actor,async db=>{
   if(!await one(db,'SELECT id FROM binder_shares WHERE id=? AND owner_id=?',[id,actor]))throw fail(404,'공유를 찾을 수 없습니다.')
   await db.execute('UPDATE binder_shares SET revoked_at=? WHERE id=?',[now(),id]);return {revoked:true}
  })},
  async inquire(actor,token,access,cardId){
   const snapshot=await shareByToken(pool,access)
   if(actor===snapshot.owner_id)throw fail(400,'본인 카드에는 문의할 수 없습니다.')
   return transaction(actor,token,snapshot.owner_id,async db=>{
    const share=await shareByToken(db,access),data=await collection(db,share.owner_id),binder=data?.binders.find(b=>String(b.id)===share.binder_id)
    const card=binder?.pages.flat().some(id=>id!==null&&String(id)===String(cardId))&&data.cards.find(c=>String(c.id)===String(cardId))
    if(!card)throw fail(404,'공유 카드를 찾을 수 없습니다.')
    const previous=await one(db,'SELECT * FROM card_conversations WHERE owner_id=? AND buyer_id=? AND card_id=?',[share.owner_id,actor,String(card.id)])
    if(previous?.state==='completed')return {conversation:conversation(previous)}
    const slot=await one(db,'SELECT state FROM card_trade_slots WHERE owner_id=? AND card_id=?',[share.owner_id,String(card.id)])
    if(slot?.state==='completed')throw fail(409,'거래가 완료된 카드입니다.')
    if(previous){
     if(previous.state==='cancelled'){
      await db.execute('UPDATE card_conversations SET state=?,revision=revision+1,amount_minor=NULL,currency=NULL,owner_confirmed_at=NULL,buyer_confirmed_at=NULL,share_id=?,card_summary=? WHERE id=?',['inquiry',share.id,JSON.stringify(await cardSummary(card,share.owner_id,images)),previous.id])
      return {conversation:conversation(await one(db,'SELECT * FROM card_conversations WHERE id=?',[previous.id]))}
     }
     return {conversation:conversation(previous)}
    }
    const id=randomUUID()
    await db.execute('INSERT INTO card_conversations(id,owner_id,buyer_id,share_id,card_id,card_summary,state,revision,created_at) VALUES(?,?,?,?,?,?,?,?,?)',[id,share.owner_id,actor,share.id,String(card.id),JSON.stringify(await cardSummary(card,share.owner_id,images)),'inquiry',0,now()])
    return {conversation:conversation(await one(db,'SELECT * FROM card_conversations WHERE id=?',[id]))}
   })
  },
  async listConversations(actor){return {conversations:(await select(pool,'SELECT * FROM card_conversations WHERE owner_id=? OR buyer_id=? ORDER BY created_at DESC LIMIT 200',[actor,actor])).map(conversation)}},
  async getConversation(actor,id){const c=conversation(await one(pool,'SELECT * FROM card_conversations WHERE id=?',[id]));participant(c,actor);return {conversation:c}},
  async messages(actor,id,cursor=0){
   if(!Number.isSafeInteger(cursor)||cursor<0)throw fail(400,'메시지 위치가 올바르지 않습니다.')
   await this.getConversation(actor,id)
   const rows=await select(pool,'SELECT * FROM card_messages WHERE conversation_id=? AND sequence_number>? ORDER BY sequence_number LIMIT 50',[id,cursor])
   return {messages:rows.map(message),nextCursor:rows.length?Number(rows.at(-1).sequence_number):cursor}
  },
  async sendMessage(actor,token,id,input){
   if(typeof input?.text!=='string'||!input.text.trim()||input.text.length>2000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(input.text)||!input.text.isWellFormed()||typeof input.clientMessageId!=='string'||! /^[A-Za-z0-9_-]{1,100}$/.test(input.clientMessageId))throw fail(400,'메시지는 1~2000자로 입력해주세요.')
   return withConversation(actor,token,id,async db=>{
    const previous=await one(db,'SELECT * FROM card_messages WHERE conversation_id=? AND sender_id=? AND client_message_id=?',[id,actor,input.clientMessageId])
    if(previous){if(previous.body!==input.text.trim())throw fail(409,'이미 사용한 메시지 ID입니다.');return {message:message(previous)}}
    const last=await one(db,'SELECT sequence_number FROM card_messages WHERE conversation_id=? ORDER BY sequence_number DESC LIMIT 1',[id])
    const messageId=randomUUID()
    await db.execute('INSERT INTO card_messages(id,conversation_id,sender_id,client_message_id,sequence_number,body,created_at) VALUES(?,?,?,?,?,?,?)',[messageId,id,actor,input.clientMessageId,Number(last?.sequence_number||0)+1,input.text.trim(),now()])
    return {message:message(await one(db,'SELECT * FROM card_messages WHERE id=?',[messageId]))}
   })
  },
  async trade(actor,token,id,action,input){return withConversation(actor,token,id,async(db,current)=>{
   const next=transition(current,actor,action,input,now()),cardId=String(current.card.id)
   const slot=await one(db,'SELECT * FROM card_trade_slots WHERE owner_id=? AND card_id=? FOR UPDATE',[current.ownerId,cardId])
   if(action==='reserve'){
    if(!(await collection(db,current.ownerId))?.cards.some(c=>String(c.id)===cardId))throw fail(409,'삭제된 카드는 예약할 수 없습니다.')
    if(slot?.state==='completed'||slot?.conversation_id&&slot.conversation_id!==id&&slot.state==='reserved')throw fail(409,'이미 예약되었거나 거래가 완료된 카드입니다.')
    if(!slot)await db.execute('INSERT INTO card_trade_slots(owner_id,card_id,conversation_id,state,revision) VALUES(?,?,?,?,?)',[current.ownerId,cardId,id,'reserved',1])
    else await db.execute('UPDATE card_trade_slots SET conversation_id=?,state=?,revision=revision+1 WHERE owner_id=? AND card_id=?',[id,'reserved',current.ownerId,cardId])
   }else if(current.state==='reserved'){
    if(!slot||slot.conversation_id!==id||slot.state!=='reserved')throw fail(409,'예약 정보가 변경됐어요.')
    await db.execute('UPDATE card_trade_slots SET conversation_id=?,state=?,revision=revision+1 WHERE owner_id=? AND card_id=?',[action==='cancel'?null:id,action==='cancel'?'available':next.state,current.ownerId,cardId])
   }
   await db.execute('UPDATE card_conversations SET state=?,revision=?,amount_minor=?,currency=?,owner_confirmed_at=?,buyer_confirmed_at=? WHERE id=?',[next.state,next.revision,next.amountMinor,next.currency,next.ownerConfirmedAt,next.buyerConfirmedAt,id])
   return {conversation:next}
  })}
 }
}
async function assertReservedCardsPresent(db,ownerId,collection){
 const cards=new Set(collection.cards.map(c=>String(c.id)))
 const slots=await select(db,"SELECT card_id FROM card_trade_slots WHERE owner_id=? AND state='reserved' AND conversation_id IS NOT NULL",[ownerId])
 if(slots.some(slot=>!cards.has(slot.card_id)))throw fail(409,'예약 중인 카드는 삭제할 수 없습니다. 먼저 거래를 취소해주세요.')
}
module.exports={createCommunityStore,publicBinder,publicImage,transition,assertReservedCardsPresent}
