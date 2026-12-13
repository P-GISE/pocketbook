const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const express=require('express')
const sharp=require('sharp')
const {preparePhotos,prepareReceipt,rules}=require('../lib/grading-rules')
const {createGradingReviewsRouter}=require('../routes/grading-reviews')

const image=async(background='red',width=600)=>'data:image/png;base64,'+(await sharp({create:{width,height:800,channels:3,background}}).png().toBuffer()).toString('base64')

test('four private photos fully decode, strip metadata, and reject missing/duplicate/low resolution',async()=>{
 const photos=await Promise.all(['front','back','front_angled','back_angled'].map(async(view,i)=>({view,dataUrl:await image(['red','green','blue','white'][i])})))
 const result=await preparePhotos(photos)
 assert.equal(result.length,4);assert.match(result[0].dataUrl,/^data:image\/webp;base64,/);assert.match(result[0].sha256,/^[a-f0-9]{64}$/)
 for(const invalid of [photos.slice(0,3),photos.map(p=>({...p,dataUrl:photos[0].dataUrl})),[{...photos[0],dataUrl:await image('red',100)},...photos.slice(1)]])await assert.rejects(preparePhotos(invalid),{status:400})
 await assert.rejects(prepareReceipt('https://example.com/receipt.png'),{status:400})
 const receipt=await prepareReceipt(await image());assert.match(receipt.dataUrl,/^data:image\/webp;base64,/)
})
async function serve(t,options={}){
 const calls=[]
 const reviews={rules:actor=>({...rules(false),reviewer:actor==='reviewer'}),mine:async actor=>{calls.push(actor);return {assessments:[],observations:[]}},submitAssessment:async()=>({assessment:{id:'new'}}),...options.reviews}
 const app=express();app.use(createGradingReviewsRouter({accounts:{session:async token=>token==='valid'?{id:'owner'}:null},reviews,origins:['https://app.example'],tokenForRequest:req=>req.headers.cookie,...options}));app.use((e,req,res,next)=>res.status(e.status||500).json({error:'failed'}))
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)}))
 return {calls,request:(path='/rules',body,headers={})=>fetch('http://127.0.0.1:'+server.address().port+path,{method:body===undefined?'GET':'POST',headers:{cookie:'valid','X-Pocketbook-Account':'owner',Origin:'https://app.example','X-Pocketbook-Request':'1','Content-Type':'application/json',...headers},...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)})})}
}
test('review routes authenticate and bind account/CSRF before parsing private photos',async t=>{
 const {request}=await serve(t)
 for(const [headers,status] of [[{cookie:''},401],[{'X-Pocketbook-Account':'other'},409],[{Origin:'https://evil.example'},403],[{'X-Pocketbook-Request':''},403]])assert.equal((await request('/assessments','bad json',headers)).status,status)
 const response=await request();assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(response.headers.get('referrer-policy'),'no-referrer')
 assert.equal((await request('/assessments','{')).status,400)
})
test('review request limits precede work and revoked sessions cannot return private evidence',async t=>{
 const {request,calls}=await serve(t,{limit:1});assert.equal((await request('/mine')).status,200);assert.equal((await request('/mine')).status,429);assert.equal(calls.length,1)
 let active=true
 const revoked=await serve(t,{accounts:{session:async()=>active?{id:'owner'}:null},reviews:{mine:async()=>{active=false;return {assessments:[{private:true}]}}}})
 const response=await revoked.request('/mine');assert.equal(response.status,401);assert.equal(JSON.stringify(await response.json()).includes('private'),false)
})
test('large upload parser has one processing slot and releases malformed and oversized requests',async t=>{
 let entered,release,calls=0
 const started=new Promise(resolve=>entered=resolve)
 const {request}=await serve(t,{reviews:{submitAssessment:async()=>{if(++calls===1){entered();await new Promise(resolve=>release=resolve)}return {assessment:{id:'submitted'}}}}})
 const first=request('/assessments',{});await started
 assert.equal((await request('/assessments',{})).status,503)
 release();assert.equal((await first).status,200)
 assert.equal((await request('/assessments','{')).status,400)
 assert.equal((await request('/assessments',JSON.stringify({padding:'x'.repeat(81*1024*1024)}))).status,413)
 assert.equal((await request('/assessments',{})).status,200)
})
test('account router mounts manual reviews before the existing photo router',async t=>{
 const {createAccountRouter}=require('../routes/accounts'),app=express()
 app.use(createAccountRouter({store:{session:async()=>({id:'owner'})},reviews:{rules:()=>rules(true)},origins:['https://app.example']}))
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)}))
 const response=await fetch('http://127.0.0.1:'+server.address().port+'/grading/reviews/rules',{headers:{'X-Pocketbook-Account':'owner'}})
 assert.equal(response.status,200);assert.equal((await response.json()).reviewer,false)
})
test('AI route returns 202 and removed human-review routes return 410',async t=>{
 const removed=async()=>{throw Object.assign(Error('removed'),{status:410})}
 const {request}=await serve(t,{reviews:{analyze:async(actor,token,id,input)=>({assessment:{id,status:'analysis_running',revision:input.revision+1}}),queue:removed,reviewAssessment:removed,reviewObservation:removed}})
 const response=await request('/assessments/card/analyze',{revision:0});assert.equal(response.status,202);assert.equal((await response.json()).assessment.status,'analysis_running')
 assert.equal((await request('/queue')).status,410)
 for(const path of ['/assessments/card/review','/observations/card/review'])assert.equal((await request(path,{})).status,410)
})

test('assessment parser accepts four 15MiB originals but receipt parser keeps its smaller limit',async t=>{
 const {request}=await serve(t)
 const dataUrl='data:image/png;base64,'+Buffer.alloc(15*1024*1024).toString('base64')
 assert.equal((await request('/assessments',{photos:['front','back','front_angled','back_angled'].map(view=>({view,dataUrl}))})).status,200)
 assert.equal((await request('/observations',{receiptDataUrl:dataUrl})).status,413)
})
