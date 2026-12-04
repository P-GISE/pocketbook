import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const source=await readFile(new URL('../src/lib/grading-review-api.js',import.meta.url),'utf8')
const api=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
test('review requests preserve authenticated account and encode selectors without changing evidence',async()=>{
 const calls=[],client=api.createGradingReviewClient({ownerId:'owner',currentOwner:()=> 'owner',fetcher:async(url,options)=>{calls.push({url,options});return Response.json({ok:true})}})
 const body={cardId:'a/b',trainingConsent:false,photos:[{view:'front',dataUrl:'private'}]}
 await client.submitAssessment(body);await client.mine('a/b');await client.analyze('id/1',{revision:2})
 assert.equal(calls[0].url,'/api/auth/grading/reviews/assessments');assert.deepEqual(JSON.parse(calls[0].options.body),body)
 assert.equal(calls[0].options.headers['X-Pocketbook-Account'],'owner');assert.equal(calls[0].options.credentials,'same-origin');assert.equal(calls[0].options.cache,'no-store')
 assert.equal(calls[1].url,'/api/auth/grading/reviews/mine?cardId=a%2Fb');assert.match(calls[2].url,/assessments\/id%2F1\/analyze$/)
 client.dispose()
})
test('account switch and dismissal discard private responses and abort in-flight requests',async()=>{
 let owner='one',resolve,signal
 const client=api.createGradingReviewClient({ownerId:owner,currentOwner:()=>owner,fetcher:async(u,o)=>{signal=o.signal;return new Promise(r=>resolve=r)}})
 const pending=client.detail('assessments','private');owner='two';client.dispose();assert.equal(signal.aborted,true);resolve(Response.json({photos:['private']}))
 await assert.rejects(pending,{name:'AbortError'});await assert.rejects(client.rules(),{name:'AbortError'})
})
test('proxy and HTTP errors retain actionable messages and retryable status',async()=>{
 for(const status of [413,502]){const c=api.createGradingReviewClient({ownerId:'u',currentOwner:()=> 'u',fetcher:async()=>new Response('<html>proxy</html>',{status})});await assert.rejects(c.rules(),e=>e.status===status&&!e.message.includes('<html>'));c.dispose()}
 const c=api.createGradingReviewClient({ownerId:'u',currentOwner:()=> 'u',fetcher:async()=>Response.json({error:'다른 검수자가 처리했어요.'},{status:409})});await assert.rejects(c.rules(),e=>e.status===409&&e.message==='다른 검수자가 처리했어요.');c.dispose()
})
test('only completed seller transactions for this card are eligible and no price is invented',()=>{
 const rows=[{id:'yes',ownerId:'u',state:'completed',card:{id:'c'},amountMinor:100,currency:'KRW'},{id:'buyer',ownerId:'other',state:'completed',card:{id:'c'}},{id:'pending',ownerId:'u',state:'reserved',card:{id:'c'}},{id:'other',ownerId:'u',state:'completed',card:{id:'d'}}]
 assert.deepEqual(api.eligibleTrades(rows,'u','c').map(x=>x.id),['yes']);assert.equal(api.reviewLabel('analyzed'),'AI 분석 완료')
})
test('AI grading components compile as Vue templates',async()=>{
 const {parse,compileScript,compileTemplate}=require('@vue/compiler-sfc')
 for(const name of ['ManualGrading','ManualPriceEvidence','ManualReviewDetail']){const source=await readFile(new URL('../src/components/pocketbook/'+name+'.vue',import.meta.url),'utf8'),{descriptor}=parse(source);compileScript(descriptor,{id:name});assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:name+'.vue',id:name}).errors,[])}
})
async function component(name,bindings){
 const source=await readFile(new URL('../src/components/pocketbook/'+name+'.vue',import.meta.url),'utf8'),{descriptor}=require('@vue/compiler-sfc').parse(source)
 return new Function(...Object.keys(bindings),descriptor.script.content.replace(/^import .*$/gm,'').replace('export default','return'))(...Object.values(bindings))
}
const bindings={markRaw:x=>x,accountState:{user:{id:'owner'}},PHOTO_VIEWS:['front','back','front_angled','back_angled'].map(id=>({id})),validatePhoto:()=>{},readPhoto:async file=>file.dataUrl,createGradingReviewClient:api.createGradingReviewClient,reviewLabel:api.reviewLabel,formatAmount:x=>String(x),ManualPriceEvidence:{},ManualReviewDetail:{}}
test('dismissal clears private evidence, aborts requests and resets all consent',async()=>{
 const c=await component('ManualGrading',bindings),old=URL.revokeObjectURL,revoked=[];URL.revokeObjectURL=x=>revoked.push(x)
 let aborted=0,disposed=0
 const ctx={...c.data(),...c.methods,photos:{front:{url:'blob:private'}},detail:{row:{photos:['private']}},trainingConsent:true,rightsConfirmed:true,notes:'private',api:{dispose(){disposed++}},reading:{abort(){aborted++}}}
 try{ctx.cleanup();assert.deepEqual(revoked,['blob:private']);assert.equal(aborted,1);assert.equal(disposed,1);assert.equal(ctx.detail,null);assert.equal(ctx.trainingConsent,false);assert.equal(ctx.rightsConfirmed,false);assert.equal(ctx.notes,'');assert.deepEqual(ctx.assessments,[]);assert.equal(ctx.opened,false)}finally{URL.revokeObjectURL=old}
 let closed=0;c.watch['card.id'].call({dismiss(){closed++}});c.watch['state.user.id'].call({dismiss(){closed++}});assert.equal(closed,2)
})
test('submitting captures four explicit originals and opt-in value, clears originals only after success',async()=>{
 const c=await component('ManualGrading',bindings),old=URL.revokeObjectURL;URL.revokeObjectURL=()=>{}
 let sent,refresh=0
 const ctx={...c.data(),...c.methods,readyToSubmit:true,card:{id:'c'},rightsConfirmed:true,trainingConsent:false,dimensions:{centering:0,corners:1,edges:2,surface:3},photos:Object.fromEntries(bindings.PHOTO_VIEWS.map(v=>[v.id,{file:{dataUrl:v.id},url:'blob:'+v.id}])),api:{submitAssessment:async body=>{sent=body;return {assessment:{id:"a",status:"awaiting_model"}}}},refresh:async()=>{refresh++}}
 try{await ctx.submit();assert.equal(sent.photos.length,4);assert.deepEqual(sent.photos.map(p=>p.dataUrl),bindings.PHOTO_VIEWS.map(v=>v.id));assert.equal(sent.trainingConsent,false);assert.equal(sent.rightsConfirmed,true);assert.equal(sent.cardId,'c');assert.equal('dimensions' in sent,false);assert.equal(refresh,1);assert.deepEqual(ctx.photos,{});assert.equal(ctx.tab,'records');assert.equal(ctx.busy,false)}finally{URL.revokeObjectURL=old}
})
test('failed submission retains evidence for retry and produces no saved state',async()=>{
 const c=await component('ManualGrading',bindings),photos=Object.fromEntries(bindings.PHOTO_VIEWS.map(v=>[v.id,{file:{dataUrl:v.id},url:'blob:'+v.id}]))
 const ctx={...c.data(),...c.methods,readyToSubmit:true,card:{id:'c'},photos,api:{submitAssessment:async()=>{throw Error('사진을 다시 확인해주세요.')}}}
 await ctx.submit();assert.equal(ctx.error,'사진을 다시 확인해주세요.');assert.equal(ctx.photos,photos);assert.equal(ctx.message,'');assert.equal(ctx.busy,false)
})
test('owner deletion uses DELETE with CSRF headers and AI requests preserve revision',async()=>{
 const calls=[],c=api.createGradingReviewClient({ownerId:'o',currentOwner:()=> 'o',fetcher:async(url,options)=>{calls.push({url,options});return Response.json({deleted:true})}})
 await c.remove('assessments','a');assert.equal(calls[0].options.method,'DELETE');assert.equal(calls[0].options.headers['X-Pocketbook-Request'],'1');assert.deepEqual(JSON.parse(calls[0].options.body),{})
 await c.analyze('a',{revision:3});assert.equal(JSON.parse(calls[1].options.body).revision,3);assert.throws(()=>c.detail('../private','id'));c.dispose()
})

test('AI submission requires permission and four photos, no client severity or mandatory notes',async()=>{
 const c=await component('ManualGrading',bindings),ctx={...c.data(),rightsConfirmed:true,notes:'',photos:Object.fromEntries(bindings.PHOTO_VIEWS.map(v=>[v.id,{}]))}
 assert.equal(c.computed.readyToSubmit.call(ctx),true);delete ctx.photos.front;assert.equal(c.computed.readyToSubmit.call(ctx),false)
})
test('AI polling updates terminal results and stops after cancellation',async()=>{
 const c=await component('ManualGrading',bindings),ctx={...c.data(),...c.methods,assessments:[{id:'a'}],detail:{type:'assessments',row:{id:'a'}}}
 let calls=0;ctx.api={detail:async()=>{calls++;return {assessment:{id:'a',status:'analyzed',aiAnalysis:{referenceGrade:'PB-B'}}}},dispose(){}}
 ctx.analysisId='a';await ctx.pollAnalysis('a',ctx.api,ctx.generation,Date.now()+1000);assert.equal(calls,1);assert.equal(ctx.detail.row.status,'analyzed');assert.equal(ctx.analysisId,null)
 ctx.cleanup();await ctx.pollAnalysis('a',{},ctx.generation-1,Date.now()+1000);assert.equal(calls,1)
})
test('AI retry starts once and presents failure while keeping saved evidence',async()=>{
 const c=await component('ManualGrading',bindings),ctx={...c.data(),...c.methods,detail:{type:'assessments',row:{id:'a'}}}
 let starts=0;ctx.api={analyze:async()=>{starts++;return {assessment:{id:'a',status:'analysis_failed'}}},detail:async()=>({assessment:{id:'a',status:'analysis_failed'}})}
 await ctx.analyze({id:'a',revision:1});assert.equal(starts,1);assert.equal(ctx.detail.row.status,'analysis_failed');assert.equal(ctx.analysisId,null);assert.match(ctx.message,/다시/)
})
test('owner detail loads linked photos without a human approval operation',async()=>{
 const c=await component('ManualReviewDetail',{reviewLabel:api.reviewLabel,formatAmount:x=>String(x),PHOTO_VIEWS:bindings.PHOTO_VIEWS})
 const ctx={...c.data(),...c.methods,row:{assessmentId:'a'},api:{detail:async()=>({assessment:{photos:[{dataUrl:'private'}]}})}}
 await ctx.loadLinked();assert.equal(ctx.linkedAssessment.photos.length,1);c.beforeUnmount.call(ctx);assert.equal(ctx.linkedAssessment,null)
 assert.equal(c.methods.severity(null),'판단 보류 · 재촬영 권장');assert.equal(c.methods.severity(0),'뚜렷한 손상 관찰 없음')
})
test('detail renders withheld physical-evidence reason without presenting a reference grade',async()=>{
 const {createSSRApp}=require('vue'),{renderToString}=require('@vue/server-renderer'),{parse}=require('@vue/compiler-sfc')
 const c=await component('ManualReviewDetail',{reviewLabel:api.reviewLabel,formatAmount:x=>String(x),PHOTO_VIEWS:bindings.PHOTO_VIEWS})
 c.template=parse(await readFile(new URL('../src/components/pocketbook/ManualReviewDetail.vue',import.meta.url),'utf8')).descriptor.template.content
 const row={id:'a',cardName:'QA card',status:'analyzed',photos:[],aiAnalysis:{referenceGrade:null,withheldReason:'insufficient_physical_evidence',dimensions:{centering:null,corners:null,edges:null,surface:null},views:[]}}
 const html=await renderToString(createSSRApp(c,{type:'assessments',row,ownerId:'owner'}))
 assert.match(html,/<strong>판단 보류<\/strong>/);assert.match(html,/카드 이름이나 게임 수치는 손상 근거가 아닙니다/);assert.doesNotMatch(html,/<strong>PB-[A-D]<\/strong>/)
})
test('AI polling is bounded and stale private results never repopulate the dialog',async()=>{
 const c=await component('ManualGrading',bindings),ctx={...c.data(),...c.methods,detail:{type:'assessments',row:{id:'a'}}}
 ctx.api={detail:async()=>({assessment:{id:'a',status:'analysis_running'}}),dispose(){}};ctx.analysisId='a';await ctx.pollAnalysis('a',ctx.api,ctx.generation,0);assert.equal(ctx.pollTimer,null);assert.equal(ctx.analysisId,null);assert.match(ctx.message,/오래/)
 let resolve;ctx.api={detail:()=>new Promise(r=>resolve=r),dispose(){}};const pending=ctx.pollAnalysis('a',ctx.api,ctx.generation,Date.now()+1000);ctx.cleanup();resolve({assessment:{id:'a',photos:['private'],status:'analyzed'}});await pending;assert.equal(ctx.detail,null);assert.deepEqual(ctx.assessments,[])
})
test('only nonlegacy completed AI analysis can link a receipt',async()=>{
 const c=await component('ManualPriceEvidence',{markRaw:x=>x,createCommunityClient:()=>{},formatAmount:x=>String(x),CURRENCIES:['KRW'],accountState:bindings.accountState,eligibleTrades:api.eligibleTrades,validatePhoto:()=>{},readPhoto:async()=>{}})
 assert.deepEqual(c.computed.analyzed.call({assessments:[{id:'a',status:'analyzed'},{id:'b',status:'approved',legacy:true},{id:'c',status:'awaiting_model'}]}).map(x=>x.id),['a'])
})

test('saved photos automatically start AI only when model is ready',async()=>{
 const c=await component('ManualGrading',bindings),old=URL.revokeObjectURL;URL.revokeObjectURL=()=>{}
 try{for(const status of ['ready','not_configured','unavailable']){let starts=0;const ctx={...c.data(),...c.methods,readyToSubmit:true,card:{id:'c'},rightsConfirmed:true,rules:{model:{status}},photos:Object.fromEntries(bindings.PHOTO_VIEWS.map(v=>[v.id,{file:{dataUrl:v.id},url:'blob:'+v.id}])),api:{submitAssessment:async()=>({assessment:{id:'a',status:'awaiting_model'}})},refresh:async()=>{},analyze:async row=>{assert.equal(row.id,'a');starts++}}
 await ctx.submit();assert.equal(starts,status==='ready'?1:0);assert.equal(ctx.detail.row.id,'a');assert.deepEqual(ctx.photos,{});assert.equal(ctx.busy,false)}}finally{URL.revokeObjectURL=old}
})
test('dismissal clears scheduled polling and duplicate analysis is suppressed',async()=>{
 const c=await component('ManualGrading',bindings),ctx={...c.data(),...c.methods};let requests=0
 ctx.api={analyze:async()=>{requests++},dispose(){}};ctx.analysisId='a';await ctx.analyze({id:'b'});assert.equal(requests,0)
 ctx.pollTimer=setTimeout(()=>{throw Error('poll survived dismissal')},50);ctx.cleanup();await new Promise(r=>setTimeout(r,70));assert.equal(ctx.pollTimer,null)
})
