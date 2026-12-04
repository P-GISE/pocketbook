const {test}=require('node:test')
const assert=require('node:assert/strict')
const {createGradingAI,validateAnalysis}=require('../lib/grading-ai')
const output={cardPresent:true,dimensions:{centering:null,corners:1,edges:0,surface:null},views:{front:'Visible border',back:'White edge',front_angled:'Glare',back_angled:'Blur'},uncertainty:'Small marks cannot be confirmed'}
const physicalViews={front:'The left border is wider than the right border.',back:'The top corners have visible whitening.',front_angled:'The right edge has visible wear.',back_angled:'The card surface has no visible scratches.'}
const capturedStats={cardPresent:true,dimensions:{centering:0,corners:1,edges:2,surface:3},views:Object.fromEntries(['front','back','front_angled','back_angled'].map(view=>[view,'Charizard v.60'])),uncertainty:'Charizard v.60 has damage and attack stats, but no damage or attack details are visible.'}
test('captured stats-only model response cannot assign physical severities or reference grade',()=>{
 const result=validateAnalysis(capturedStats)
 assert.deepEqual(Object.values(result.dimensions),[null,null,null,null]);assert.equal(result.referenceGrade,null)
 assert.equal(result.withheldReason,'insufficient_physical_evidence')
})
test('only explicit physical observations in view facts can support their own dimension',()=>{
 const result=validateAnalysis({...capturedStats,views:{...capturedStats.views,back:'The top corners have visible whitening.'},uncertainty:'Borders are uneven, edges are worn and the surface has scratches.'})
 assert.deepEqual(result.dimensions,{centering:null,corners:1,edges:null,surface:null});assert.equal(result.referenceGrade,null)
 for(const facts of ['The corners might be worn and the edge may have wear.','The corners appear worn but are not clearly visible.','The surface seems scratched but is partly obscured.','The corners are not visible and edge wear cannot be assessed.','Attack damage stats mention worn corners and scratched surface.']){
  assert.deepEqual(Object.values(validateAnalysis({...capturedStats,views:{...capturedStats.views,front:facts}}).dimensions),[null,null,null,null])
 }
})
test('stored unsafe analysis is normalized on owner reads without changing the saved row',async()=>{
 const {createGradingReviewStore}=require('../lib/grading-review-store'),{RULE_VERSION}=require('../lib/grading-rules')
 const analysis={...capturedStats,views:Object.entries(capturedStats.views).map(([view,facts])=>({view,facts})),referenceGrade:'PB-D',model:{id:'old-local'},promptVersion:'PB-AI-OBS-2',inputHashes:[]}
 const row={id:'00000000-0000-0000-0000-000000000001',owner_id:'owner',rule_version:RULE_VERSION,status:'analyzed',revision:4,dimensions:JSON.stringify({version:1,analysis}),reviewed_at:null};const saved=row.dimensions
 const pool={execute:async sql=>[sql.includes("status='analysis_running'")?[]:[row]]},store=createGradingReviewStore({pool})
 const result=(await store.assessment('owner',row.id)).assessment
 assert.equal(result.aiAnalysis.referenceGrade,null);assert.deepEqual(Object.values(result.dimensions),[null,null,null,null]);assert.equal(result.aiAnalysis.model.id,'old-local');assert.equal(row.dimensions,saved)
})
test('AI output is observations only and strictly bounded',()=>{
 assert.equal(validateAnalysis(output).dimensions.surface,null)
 for(const invalid of [{...output,grade:'PB-A'},{...output,dimensions:{...output.dimensions,edges:4}},{...output,views:{front:'missing'}},{...output,uncertainty:'x'.repeat(501)}])assert.throws(()=>validateAnalysis(invalid))
})
test('non-card or unknown observations cannot produce reference grades',()=>{
 const complete={...output,views:physicalViews,dimensions:{centering:1,corners:1,edges:2,surface:0}}
 assert.equal(validateAnalysis(complete).referenceGrade,'PB-C')
 for(const cardPresent of [false,null]){const result=validateAnalysis({...complete,cardPresent});assert.equal(result.referenceGrade,null);assert.deepEqual(Object.values(result.dimensions),[null,null,null,null])}
 assert.equal(validateAnalysis(output).referenceGrade,null)
})

test('vacuous model strings are rejected instead of becoming an AI grade',()=>{
 for(const value of ['0','null','none','front','back','front_angled','back_angled','visible facts','limitations']){
  assert.throws(()=>validateAnalysis({...output,views:{...output.views,front:value}}))
  assert.throws(()=>validateAnalysis({...output,uncertainty:value}))
 }
})
test('AI transport rejects external hosts, credentials, redirects and unconfigured use',async()=>{
 for(const url of ['https://api.openai.com','http://evil.example','http://127.0.0.1.evil.example','http://user:pass@127.0.0.1:8080','http://127.0.0.1:8080/a'])assert.throws(()=>createGradingAI({url}))
 await assert.rejects(createGradingAI().analyze([]),{status:503})
})
test('AI transport handles malformed and oversized responses without yielding analysis',async()=>{
 const options={url:'http://127.0.0.1:8080',model:'local',version:'test',sha256:'a'.repeat(64)}
 for(const body of ['not json',JSON.stringify({choices:[{message:{content:'not JSON'}}]}),'x'.repeat(32769)]){
  await assert.rejects(createGradingAI({...options,fetch:async()=>new Response(body)}).analyze([]))
 }
 await assert.rejects(createGradingAI({...options,fetch:async()=>new Response('failed',{status:500})}).analyze([]))
})

test('blank photographs fail before model inference rather than receiving a reference grade',async()=>{
 const sharp=require('sharp');let called=false
 const dataUrl='data:image/png;base64,'+(await sharp({create:{width:640,height:900,channels:3,background:'white'}}).png().toBuffer()).toString('base64')
 const ai=createGradingAI({url:'http://127.0.0.1:8080',model:'local',version:'test',sha256:'a'.repeat(64),fetch:async()=>{called=true;throw Error('must not call model')}})
 await assert.rejects(ai.analyze([{view:'front',dataUrl}]),error=>error.code==='low_information')
 assert.equal(called,false)
})
test('real loopback HTTP inference sends four sanitized images and respects timeout',async t=>{
 const http=require('node:http'),{once}=require('node:events'),sharp=require('sharp');let received,hanging=false
 const server=http.createServer(async(req,res)=>{let bytes='';for await(const chunk of req)bytes+=chunk;if(hanging)return;received=JSON.parse(bytes);res.setHeader('content-type','application/json');res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(output)}}]}))})
 server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close()})
 const options={url:'http://127.0.0.1:'+server.address().port,model:'local',version:'test',sha256:'a'.repeat(64)}
 const ai=createGradingAI({...options,timeoutMs:2000})
 const dataUrl='data:image/png;base64,'+(await sharp(Buffer.from('<svg width="600" height="800"><rect width="600" height="800" fill="white"/><rect x="50" y="50" width="500" height="700" fill="red"/></svg>')).png().toBuffer()).toString('base64')
 const result=await ai.analyze(['front','back','front_angled','back_angled'].map(view=>({view,dataUrl})))
 assert.equal(result.cardPresent,true);assert.equal(received.messages[0].content.filter(c=>c.type==='image_url').length,4)
 assert.equal(result.promptVersion,'PB-AI-OBS-3');assert.equal(result.inputHashes.length,4)
 for(const input of result.inputHashes)assert.match(input.sha256,/^[a-f0-9]{64}$/)
 for(const image of received.messages[0].content.filter(c=>c.type==='image_url')){const meta=await sharp(Buffer.from(image.image_url.url.split(',')[1],'base64')).metadata();assert.ok(meta.width<=384&&meta.height<=384);assert.equal(meta.format,'jpeg')}
 hanging=true;await assert.rejects(createGradingAI({...options,timeoutMs:40}).analyze([]),error=>error.name==='TimeoutError')
})
test('AI calls the self-hosted endpoint with strict output validation',async()=>{
 let request
 const ai=createGradingAI({url:'http://127.0.0.1:8080',model:'local',version:'test',sha256:'a'.repeat(64),fetch:async(url,options)=>{request={url,options};return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(output)}}]}))}})
 const result=await ai.analyze([])
 assert.equal(result.validation,'not_validated');assert.equal(result.model.id,'local')
 assert.equal(request.url,'http://127.0.0.1:8080/v1/chat/completions');assert.equal(request.options.redirect,'error')
 assert.equal(JSON.parse(request.options.body).max_tokens,320)
 const format=JSON.parse(request.options.body).response_format
 assert.equal(format.type,'json_schema');assert.deepEqual(format.json_schema.schema.required,['cardPresent','dimensions','views','uncertainty'])
 assert.deepEqual(format.json_schema.schema.properties.dimensions.properties.surface.type,['integer','null'])
})
