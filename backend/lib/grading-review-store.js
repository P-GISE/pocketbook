const {randomUUID}=require('node:crypto')
const {RULE_VERSION,rules,preparePhotos,prepareReceipt,text,exact,fail,hash}=require('./grading-rules')
const {createGradingAI,guardPhysicalEvidence}=require('./grading-ai')
const parse=value=>typeof value==='string'?JSON.parse(value):value
const select=async(db,sql,args=[])=>(await db.execute(sql,args))[0]
const one=async(db,sql,args=[])=>(await select(db,sql,args))[0]
const ASSESSMENT_COLUMNS='id,owner_id,card_id,card_name,catalog_id,rule_version,dimensions,proposed_grade,status,revision,notes,training_consent,created_at,reviewer_id,reviewed_at,review_notes'
const OBSERVATION_COLUMNS='id,owner_id,buyer_id,conversation_id,assessment_id,card_id,card_name,catalog_id,rule_version,grade,printing,language,variant,amount_minor,currency,completed_at,status,revision,notes,created_at,reviewer_id,reviewed_at,review_notes'
const common=row=>({id:row.id,ownerId:row.owner_id,cardId:row.card_id,cardName:row.card_name,catalogId:row.catalog_id,ruleVersion:row.rule_version,status:row.status,revision:Number(row.revision),notes:row.notes,createdAt:Number(row.created_at),reviewerId:row.reviewer_id,reviewedAt:row.reviewed_at===null?null:Number(row.reviewed_at),reviewNotes:row.review_notes})
const assessment=row=>{const legacy=row.rule_version!==RULE_VERSION,state=legacy?{}:parse(row.dimensions),analysis=state.analysis?guardPhysicalEvidence(state.analysis):null;return {...common(row),legacy,dimensions:analysis?.dimensions||{},aiAnalysis:analysis,analysisError:state.error||null,proposedGrade:null,grade:null,method:legacy?'legacy-manual-record':'self-hosted-visual-observations',provisional:true,validation:'not_validated',trainingConsent:!!row.training_consent,...(row.photos===undefined?{}:{photos:parse(row.photos)})}}
const observation=row=>({...common(row),legacy:row.rule_version!==RULE_VERSION,buyerId:row.buyer_id,conversationId:row.conversation_id,assessmentId:row.assessment_id,grade:null,verification:'unverified',printing:row.printing,language:row.language,variant:row.variant,amountMinor:Number(row.amount_minor),currency:row.currency,completedAt:Number(row.completed_at),...(row.receipt===undefined?{}:{receiptDataUrl:parse(row.receipt).dataUrl})})
function createGradingReviewStore({pool,ai=createGradingAI(),now=Date.now}){
 let active=null
 const removed=async()=>{throw fail(410,'담당자 검수 기능은 종료됐어요. 자체 서버 AI 분석을 이용해주세요.')}
 async function reconcile(actor){
  const rows=await select(pool,"SELECT id,revision FROM grading_assessments WHERE owner_id=? AND rule_version=? AND status='analysis_running'",[actor,RULE_VERSION])
  for(const row of rows)if(active?.id!==row.id)await pool.execute("UPDATE grading_assessments SET status='analysis_failed',dimensions=?,revision=revision+1 WHERE id=? AND revision=? AND status='analysis_running'",[JSON.stringify({version:1,analysis:null,error:'interrupted'}),row.id,row.revision])
 }
 async function transaction(actor,token,owners,operation){
  if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw fail(401,'다시 로그인해주세요.')
  const db=await pool.getConnection()
  try{
   await db.beginTransaction()
   try{
    for(const id of [...new Set([actor,...owners])].sort())if(!await one(db,'SELECT id FROM app_users WHERE id=? FOR UPDATE',[id]))throw fail(401,'계정을 다시 확인해주세요.')
    if(!await one(db,'SELECT token_hash FROM app_sessions WHERE token_hash=? AND user_id=? AND expires_at>? FOR UPDATE',[hash(token),actor,now()]))throw fail(401,'다시 로그인해주세요.')
    const result=await operation(db);await db.commit();return result
   }catch(error){await db.rollback();if(['ER_DUP_ENTRY','23505'].includes(error.code))throw fail(409,'이미 제출한 거래 또는 증빙입니다.');throw error}
  }finally{db.release()}
 }
 async function ownedCard(db,actor,cardId){
  const collection=parse((await one(db,'SELECT payload FROM user_collections WHERE user_id=?',[actor]))?.payload)
  const card=collection?.cards.find(c=>String(c.id)===cardId)
  if(!card)throw fail(404,'내 카드에서 해당 카드를 찾을 수 없습니다.')
  return card
 }
 const table=kind=>kind==='assessment'?['grading_assessments',ASSESSMENT_COLUMNS,assessment]:['grading_observations',OBSERVATION_COLUMNS,observation]
 async function detail(actor,id,kind){
  if(kind==='assessment')await reconcile(actor)
  const [name,,format]=table(kind),row=await one(pool,'SELECT * FROM '+name+' WHERE id=?',[text(id,36)])
  if(!row||row.owner_id!==actor)throw fail(404,'자료를 찾을 수 없습니다.')
  return {[kind]:format(row)}
 }
 async function remove(actor,token,id,kind){
  const [name]=table(kind)
  return transaction(actor,token,[],async db=>{
   const row=await one(db,'SELECT owner_id FROM '+name+' WHERE id=? FOR UPDATE',[text(id,36)])
   if(!row||row.owner_id!==actor)throw fail(404,'자료를 찾을 수 없습니다.')
   await db.execute('DELETE FROM '+name+' WHERE id=?',[id]);if(kind==='assessment'&&active?.id===id)active.controller.abort();return {deleted:true}
  })
 }
 return {
  rules:async()=>({...rules(),model:await ai.status()}),
  async mine(actor,cardId){
   await reconcile(actor)
   if(cardId!==undefined)cardId=text(cardId,200)
   const filter=cardId===undefined?'':' AND card_id=?',args=cardId===undefined?[actor]:[actor,cardId]
   return {assessments:(await select(pool,'SELECT '+ASSESSMENT_COLUMNS+' FROM grading_assessments WHERE owner_id=?'+filter+' ORDER BY created_at DESC,id DESC LIMIT 20',args)).map(assessment),observations:(await select(pool,'SELECT '+OBSERVATION_COLUMNS+' FROM grading_observations WHERE owner_id=?'+filter+' ORDER BY created_at DESC,id DESC LIMIT 50',args)).map(observation)}
  },
  queue:removed,
  assessment:(actor,id)=>detail(actor,id,'assessment'),
  observation:(actor,id)=>detail(actor,id,'observation'),
  async analyze(actor,token,id,input){
   exact(input,['revision']);id=text(id,36)
   if(!Number.isSafeInteger(input.revision)||input.revision<0)throw fail(400,'분석 자료 버전을 확인해주세요.')
   if(active){if(active.id===id&&active.actor===actor)return transaction(actor,token,[],async db=>{const row=await one(db,'SELECT '+ASSESSMENT_COLUMNS+' FROM grading_assessments WHERE id=? AND owner_id=?',[id,actor]);if(!row)throw fail(404,'내 분석 자료를 찾을 수 없습니다.');return {assessment:assessment(row)}});throw fail(503,'다른 사진을 분석 중이에요. 잠시 후 다시 시도해주세요.')}
   const job={id,actor,controller:new AbortController()};active=job
   try{
    const result=await transaction(actor,token,[],async db=>{
     const row=await one(db,'SELECT * FROM grading_assessments WHERE id=? FOR UPDATE',[id])
     if(!row||row.owner_id!==actor)throw fail(404,'내 분석 자료를 찾을 수 없습니다.')
     if(row.rule_version!==RULE_VERSION)throw fail(409,'이전 수동 자료입니다. 새 AI 분석 자료를 제출해주세요.')
     if(row.status==='analyzed')return {assessment:assessment(row)}
     if(Number(row.revision)!==input.revision)throw fail(409,'자료가 변경됐어요. 다시 확인해주세요.')
     if((await ai.status()).status!=='ready')throw fail(503,'자체 서버 AI 모델을 준비 중이에요. 잠시 후 다시 시도해주세요.')
     job.revision=Number(row.revision)+1;job.photos=parse(row.photos)
     await db.execute('UPDATE grading_assessments SET status=?,revision=?,dimensions=? WHERE id=?',['analysis_running',job.revision,JSON.stringify({version:1,analysis:null}),id])
     return {assessment:assessment({...row,status:'analysis_running',revision:job.revision,dimensions:{version:1,analysis:null},photos:undefined})}
    })
    if(!job.photos){active=null;return result}
    setImmediate(async()=>{
     let checking=false
     const monitor=setInterval(async()=>{if(checking)return;checking=true;try{const session=await one(pool,'SELECT token_hash FROM app_sessions WHERE token_hash=? AND user_id=? AND expires_at>?',[hash(token),actor,now()]);if(!session)job.controller.abort()}catch{job.controller.abort()}finally{checking=false}},2000)
     monitor.unref()
     try{
      const analysis=await ai.analyze(job.photos,{signal:job.controller.signal})
      if(job.controller.signal.aborted)throw Error('Analysis cancelled')
      await transaction(actor,token,[],async db=>{
       await db.execute("UPDATE grading_assessments SET status='analyzed',dimensions=?,revision=revision+1 WHERE id=? AND owner_id=? AND rule_version=? AND revision=? AND status='analysis_running'",[JSON.stringify({version:1,analysis}),id,actor,RULE_VERSION,job.revision])
      })
     }catch(error){
      try{await pool.execute("UPDATE grading_assessments SET status='analysis_failed',dimensions=?,revision=revision+1 WHERE id=? AND owner_id=? AND rule_version=? AND revision=? AND status='analysis_running'",[JSON.stringify({version:1,analysis:null,error:job.controller.signal.aborted?'cancelled':error.code==='low_information'?'low_information':'model_failed'}),id,actor,RULE_VERSION,job.revision])}catch{/* A subsequent owner read reconciles interrupted jobs. */}
     }finally{clearInterval(monitor);job.photos=null;if(active===job)active=null}
    })
    return result
   }catch(error){if(active===job)active=null;throw error}
  },
  async submitAssessment(actor,token,input){
   exact(input,['cardId','notes','photos','trainingConsent','rightsConfirmed'])
   const cardId=text(input.cardId,200),notes=text(input.notes??'',1000,false)
   if(input.rightsConfirmed!==true||typeof input.trainingConsent!=='boolean')throw fail(400,'사진 사용 권한과 학습 동의 여부를 확인해주세요.')
   await ownedCard(pool,actor,cardId)
   const photos=await preparePhotos(input.photos)
   return transaction(actor,token,[],async db=>{
    const card=await ownedCard(db,actor,cardId),counts=await select(db,'SELECT card_id,status FROM grading_assessments WHERE owner_id=?',[actor])
    if(counts.length>=20||counts.filter(r=>r.card_id===cardId&&['awaiting_model','analysis_running','analysis_failed'].includes(r.status)).length>=3)throw fail(409,'보관 가능한 분석 요청 수를 초과했어요. 기존 자료를 확인하거나 삭제해주세요.')
    const id=randomUUID(),catalogId=(typeof card.catalogId==='string'||Number.isSafeInteger(card.catalogId))&&String(card.catalogId).trim()?String(card.catalogId):null
    if(catalogId!==null)text(catalogId,200)
    await db.execute('INSERT INTO grading_assessments(id,owner_id,card_id,card_name,catalog_id,rule_version,dimensions,proposed_grade,status,revision,notes,photos,training_consent,rights_confirmed_at,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[id,actor,cardId,String(card.name||'내 카드').slice(0,200),catalogId,RULE_VERSION,JSON.stringify({version:1,analysis:null}),'WITHHELD','awaiting_model',0,notes,JSON.stringify(photos),input.trainingConsent?1:0,now(),now()])
    return {assessment:assessment(await one(db,'SELECT '+ASSESSMENT_COLUMNS+' FROM grading_assessments WHERE id=?',[id]))}
   })
  },
  reviewAssessment:removed,
  removeAssessment:(actor,token,id)=>remove(actor,token,id,'assessment'),
  async submitObservation(actor,token,input){
   exact(input,['conversationId','assessmentId','printing','language','variant','receiptDataUrl','rightsConfirmed','notes'])
   const conversationId=text(input.conversationId,36),assessmentId=text(input.assessmentId,36),printing=text(input.printing,100),language=text(input.language,30),variant=text(input.variant,100),notes=text(input.notes)
   if(input.rightsConfirmed!==true)throw fail(400,'거래 증빙의 사용 권한을 확인해주세요.')
   const snapshot=await one(pool,'SELECT owner_id,buyer_id FROM card_conversations WHERE id=?',[conversationId])
   if(!snapshot||snapshot.owner_id!==actor)throw fail(404,'판매한 거래를 찾을 수 없습니다.')
   const receipt=await prepareReceipt(input.receiptDataUrl)
   return transaction(actor,token,[snapshot.buyer_id],async db=>{
    const c=await one(db,'SELECT * FROM card_conversations WHERE id=? FOR UPDATE',[conversationId]),a=await one(db,'SELECT '+ASSESSMENT_COLUMNS+' FROM grading_assessments WHERE id=? FOR UPDATE',[assessmentId])
    if(!c||c.owner_id!==actor||!a||a.owner_id!==actor)throw fail(404,'거래 또는 검수 자료를 찾을 수 없습니다.')
    if(c.state!=='completed'||c.owner_confirmed_at===null||c.buyer_confirmed_at===null)throw fail(409,'양쪽이 완료 확인한 거래만 제출할 수 있습니다.')
    if(a.rule_version!==RULE_VERSION||a.status!=='analyzed'||!a.catalog_id||c.card_id!==a.card_id||String(parse(c.card_summary).catalogId)!==a.catalog_id)throw fail(409,'같은 카드의 AI 관찰 자료와 카드 식별 정보가 필요합니다.')
    const amount=Number(c.amount_minor)
    if(!Number.isSafeInteger(amount)||amount<=0||amount>1000000000000||!['KRW','USD','JPY','EUR'].includes(c.currency))throw fail(400,'가격이 있는 단일 카드 거래만 제출할 수 있습니다.')
    if(Number((await one(db,'SELECT COUNT(*) AS count FROM grading_observations WHERE owner_id=?',[actor])).count)>=50)throw fail(409,'보관 가능한 거래 증빙 수를 초과했어요.')
    const id=randomUUID(),completedAt=Math.max(Number(c.owner_confirmed_at),Number(c.buyer_confirmed_at))
    await db.execute('INSERT INTO grading_observations(id,owner_id,buyer_id,conversation_id,assessment_id,card_id,card_name,catalog_id,rule_version,grade,printing,language,variant,amount_minor,currency,completed_at,status,revision,notes,receipt,receipt_hash,rights_confirmed_at,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[id,actor,c.buyer_id,conversationId,assessmentId,a.card_id,a.card_name,a.catalog_id,a.rule_version,'WITHHELD',printing,language,variant,amount,c.currency,completedAt,'recorded',0,notes,JSON.stringify(receipt),receipt.sha256,now(),now()])
    return {observation:observation(await one(db,'SELECT '+OBSERVATION_COLUMNS+' FROM grading_observations WHERE id=?',[id]))}
   })
  },
  reviewObservation:removed,
  removeObservation:(actor,token,id)=>remove(actor,token,id,'observation'),
  async market(actor,input){
   exact(input,['assessmentId','printing','language','variant','currency'])
   const id=text(input.assessmentId,36),printing=text(input.printing,100),language=text(input.language,30),variant=text(input.variant,100),currency=text(input.currency,3)
   if(!['KRW','USD','JPY','EUR'].includes(currency))throw fail(400,'통화를 확인해주세요.')
   const a=await one(pool,'SELECT '+ASSESSMENT_COLUMNS+' FROM grading_assessments WHERE id=? AND owner_id=?',[id,actor])
   if(!a)throw fail(404,'내 검수 자료를 찾을 수 없습니다.')
   return {status:'withheld',method:'unverified-evidence',amountMinor:null,medianMinor:null,minMinor:null,maxMinor:null,sampleCount:0,sellerCount:0,reason:'검증된 손상 등급과 독립적으로 확인된 거래 자료가 필요합니다. AI 사진 관찰은 가격이나 결제를 검증하지 않습니다.',currency,catalogId:a.catalog_id,grade:null,ruleVersion:a.rule_version,printing,language,variant}
  },
 }
}
module.exports={createGradingReviewStore}
