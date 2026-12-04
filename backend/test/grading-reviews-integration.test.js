const {test,before,after,beforeEach}=require('node:test')
const assert=require('node:assert/strict')
const {randomUUID,randomBytes}=require('node:crypto')
const fs=require('node:fs')
const path=require('node:path')
const sharp=require('sharp')
const {createAccountStore}=require('../lib/account-store')
const {createCollectionStore}=require('../lib/personal-collections')
const {createCommunityStore}=require('../lib/community-store')
const {createGradingReviewStore}=require('../lib/grading-review-store')
const pgAdmin=process.env.POCKETBOOK_TEST_POSTGRES_ADMIN,mysqlAdmin=process.env.POCKETBOOK_TEST_MYSQL_ADMIN
const enabled=Boolean(pgAdmin||mysqlAdmin),integration=enabled?test:test.skip
let pool,fixture,photos,receiptSequence=0
const password='grading-review-test-password'
const image=async background=>'data:image/png;base64,'+(await sharp({create:{width:600,height:800,channels:3,background}}).png().toBuffer()).toString('base64')
before(async()=>{
 if(!enabled)return
 if(pgAdmin){fixture=await require('./postgres-fixture').postgresFixture(pgAdmin);pool=fixture.pool}
 else{
  const mysql=require('mysql2/promise'),settings=JSON.parse(fs.readFileSync(mysqlAdmin,'utf8')),admin=await mysql.createConnection(settings),name='pocketbook_test_'+randomBytes(8).toString('hex')
  await admin.query('CREATE DATABASE `'+name+'` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci')
  pool=mysql.createPool({...settings,database:name,connectionLimit:5})
  fixture={close:async()=>{await pool.end();await admin.query('DROP DATABASE `'+name+'`');await admin.end()}}
  for(const file of ['003-accounts.sql','004-personal-collections.sql','005-community.sql','006-grading-reviews.sql'])for(const sql of fs.readFileSync(path.join(__dirname,'../sql',file),'utf8').split(';').map(s=>s.trim()).filter(Boolean))await pool.query(sql)
 }
 photos=await Promise.all(['front','back','front_angled','back_angled'].map(async(view,i)=>({view,dataUrl:await image(['red','green','blue','white'][i])})))
})
beforeEach(async()=>{if(enabled)await pool.execute('DELETE FROM app_users')})
after(async()=>{if(fixture)await fixture.close()})
async function waitFor(reviews,user,id,status){for(let i=0;i<100;i++){const a=(await reviews.assessment(user.id,id)).assessment;if(a.status===status)return a;await new Promise(r=>setTimeout(r,20))}assert.fail('analysis did not reach '+status)}
async function setup(){
 const accounts=createAccountStore({pool}),collections=createCollectionStore({pool}),community=createCommunityStore({pool}),users=[]
 for(let i=0;i<5;i++){const user=await accounts.register({email:randomUUID()+'@example.com',nickname:'Review '+i,password});users.push({...user,token:await accounts.issueSession(user.id)})}
 const ai={status:async()=>({status:'ready',id:'test-local'}),analyze:async()=>({cardPresent:true,dimensions:{centering:0,corners:1,edges:0,surface:0},referenceGrade:'PB-B',validation:'not_validated',views:[{view:'front',facts:'The borders are even.'},{view:'back',facts:'The top corners have visible whitening.'},{view:'front_angled',facts:'The edges are intact.'},{view:'back_angled',facts:'The card surface is smooth.'}],uncertainty:'Synthetic test observations, not real grading evidence.',model:{id:'test-local'}})}; const reviews=createGradingReviewStore({pool,ai,reviewerIds:[users[3].id]})
 async function cards(user,count=5){const data={version:2,activeBinderId:'b',cards:Array.from({length:count},(_,i)=>({id:'c'+i,name:'Card '+i,catalogId:'catalog-1',memo:'private',image:null})),binders:[{id:'b',name:'Binder',cols:3,rows:3,spread:0,theme:{cover:'#fff'},pages:[Array.from({length:9},(_,i)=>i<count?'c'+i:null),Array(9).fill(null)]}]};await collections.write(user.id,user.token,0,data)}
 for(const user of users.slice(0,3))await cards(user)
 const input=cardId=>({cardId,notes:'앞뒷면과 기울인 사진에서 모서리 마모를 관찰했습니다.',photos,trainingConsent:false,rightsConfirmed:true})
 const assess=async(user,cardId='c0')=>(await reviews.submitAssessment(user.id,user.token,input(cardId))).assessment
 const approve=async a=>{await reviews.analyze(users[0].id,users[0].token,a.id,{revision:a.revision});return waitFor(reviews,users[0],a.id,'analyzed')}
 async function trade(owner,cardId='c0',amount=100){
  const buyer=users[4],share=await community.createShare(owner.id,owner.token,'b'),c=(await community.inquire(buyer.id,buyer.token,share.token,cardId)).conversation
  await community.trade(owner.id,owner.token,c.id,'reserve',{revision:0,amountMinor:amount,currency:'KRW'})
  await community.trade(owner.id,owner.token,c.id,'confirm',{revision:1})
  await community.trade(buyer.id,buyer.token,c.id,'confirm',{revision:2})
  return c.id
 }
 async function submit(owner,a,conversationId){const sequence=++receiptSequence;return (await reviews.submitObservation(owner.id,owner.token,{conversationId,assessmentId:a.id,printing:'first',language:'ko',variant:'normal',receiptDataUrl:await image({r:sequence*37%256,g:sequence*73%256,b:sequence*109%256}),rightsConfirmed:true,notes:'단일 카드 거래. 결제·수령 확인 근거를 제출합니다.'})).observation}
 return {users,accounts,collections,community,reviews,ai,input,assess,approve,trade,submit}
}
integration('AI lifecycle is private, asynchronous, revision guarded and never a validated grade',async()=>{
 const {users:[owner,other,,reviewer],reviews,input,assess,approve}=await setup()
 const pending=await assess(owner)
 assert.equal(pending.status,'awaiting_model');assert.equal(pending.grade,null);assert.equal(pending.proposedGrade,null)
 assert.equal((await reviews.assessment(owner.id,pending.id)).assessment.photos.length,4)
 for(const user of [other,reviewer])await assert.rejects(reviews.assessment(user.id,pending.id),{status:404})
 await assert.rejects(reviews.queue(reviewer.id),{status:410})
 await assert.rejects(reviews.reviewAssessment(reviewer.id,reviewer.token,pending.id,{}),{status:410})
 await assert.rejects(reviews.submitAssessment(owner.id,owner.token,{...input('c0'),dimensions:{surface:0}}),{status:400})
 await assert.rejects(reviews.analyze(owner.id,owner.token,pending.id,{revision:99}),{status:409})
 const analyzed=await approve(pending)
 assert.equal(analyzed.grade,null);assert.equal(analyzed.proposedGrade,null);assert.equal(analyzed.aiAnalysis.referenceGrade,'PB-B');assert.equal(analyzed.revision,2)
 assert.equal(JSON.stringify(await reviews.mine(owner.id)).includes('data:image'),false)
 assert.equal((await reviews.analyze(owner.id,owner.token,pending.id,{revision:2})).assessment.status,'analyzed')
 await reviews.removeAssessment(owner.id,owner.token,pending.id)
 await assert.rejects(reviews.assessment(owner.id,pending.id),{status:404})
})
integration('AI tasks bound concurrency, fail closed on logout and recover after process interruption',async()=>{
 const {users:[owner],accounts,reviews,ai,assess}=await setup()
 let finish,entered;const started=new Promise(r=>entered=r)
 ai.analyze=async()=>{entered();return new Promise(r=>finish=r)}
 const a=await assess(owner),b=await assess(owner,'c1')
 await reviews.analyze(owner.id,owner.token,a.id,{revision:0});await started
 assert.equal((await reviews.analyze(owner.id,owner.token,a.id,{revision:0})).assessment.status,'analysis_running')
 await assert.rejects(reviews.analyze(owner.id,owner.token,b.id,{revision:0}),{status:503})
 await accounts.logout(owner.token);finish({dimensions:{surface:0}})
 assert.equal((await waitFor(reviews,owner,a.id,'analysis_failed')).aiAnalysis,null)
 await pool.execute("UPDATE grading_assessments SET status='analysis_running' WHERE id=?",[b.id])
 assert.equal((await reviews.assessment(owner.id,b.id)).assessment.status,'analysis_failed')
 await pool.execute("UPDATE grading_assessments SET rule_version='PB-MANUAL-1',status='approved',proposed_grade='PB-A' WHERE id=?",[b.id])
 const legacy=(await reviews.assessment(owner.id,b.id)).assessment
 assert.equal(legacy.legacy,true);assert.equal(legacy.grade,null);assert.equal(legacy.aiAnalysis,null)
 owner.token=await accounts.issueSession(owner.id)
 await assert.rejects(reviews.analyze(owner.id,owner.token,b.id,{revision:legacy.revision}),{status:409})
 await pool.execute('DELETE FROM app_users WHERE id=?',[owner.id])
 assert.equal((await pool.execute('SELECT id FROM grading_assessments WHERE owner_id=?',[owner.id]))[0].length,0)
})
integration('trade evidence stores actual completed amount but AI cannot verify payments or publish prices',async()=>{
 const {users:[owner,other],reviews,assess,approve,trade,submit}=await setup()
 const a=await approve(await assess(owner)),conversationId=await trade(owner,'c0',1234),record=await submit(owner,a,conversationId)
 assert.equal(record.status,'recorded');assert.equal(record.amountMinor,1234);assert.equal(record.grade,null);assert.equal(record.verification,'unverified')
 await assert.rejects(reviews.observation(other.id,record.id),{status:404})
 await assert.rejects(submit(owner,a,conversationId),{status:409})
 const market=await reviews.market(owner.id,{assessmentId:a.id,printing:'first',language:'ko',variant:'normal',currency:'KRW'})
 assert.equal(market.status,'withheld');assert.equal(market.medianMinor,null)
 await reviews.removeAssessment(owner.id,owner.token,a.id)
 await assert.rejects(reviews.observation(owner.id,record.id),{status:404})
})
integration('unavailable and failed models can retry, while deletion cancels and quotas remain bounded',async()=>{
 const {users:[owner],reviews,ai,assess}=await setup()
 const a=await assess(owner)
 ai.status=async()=>({status:'unavailable'})
 await assert.rejects(reviews.analyze(owner.id,owner.token,a.id,{revision:0}),{status:503})
 assert.equal((await reviews.assessment(owner.id,a.id)).assessment.status,'awaiting_model')
 ai.status=async()=>({status:'ready'});ai.analyze=async()=>{throw Error('invalid model JSON')}
 await reviews.analyze(owner.id,owner.token,a.id,{revision:0})
 const failed=await waitFor(reviews,owner,a.id,'analysis_failed')
 assert.equal(failed.aiAnalysis,null)
 let entered,cancelled;const started=new Promise(r=>entered=r),aborted=new Promise(r=>cancelled=r)
 ai.analyze=async(photos,{signal})=>{entered();return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>{cancelled();reject(Error('cancelled'))},{once:true}))}
 await reviews.analyze(owner.id,owner.token,a.id,{revision:failed.revision});await started
 await reviews.removeAssessment(owner.id,owner.token,a.id);await aborted
 await assert.rejects(reviews.assessment(owner.id,a.id),{status:404})
 await assess(owner);await assess(owner);await assess(owner)
 await assert.rejects(assess(owner),{status:409})
})
