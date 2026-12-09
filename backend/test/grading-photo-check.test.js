const {test}=require('node:test')
const assert=require('node:assert/strict')
const sharp=require('sharp')
const {once}=require('node:events')
const express=require('express')
const {randomBytes}=require('node:crypto')
const {checkPhotos,gradingStatus}=require('../lib/grading-photo-check')
const {createGradingRouter}=require('../routes/grading')
const image=async(width=600,height=800,format='png',background='red')=>'data:image/'+format+';base64,'+(await sharp({create:{width,height,channels:3,background}})[format]().toBuffer()).toString('base64')
const views=['front','back','front_angled','back_angled']
function withheld(result){assert.equal(result.grading.grade,null);assert.equal(result.pricing.amountMinor,null);assert.equal(result.grading.status,'withheld');assert.ok(result.grading.reasons.includes('model_not_ready'))}
test('readiness never claims an installed model, grade or own price',()=>{
 const result=gradingStatus();withheld(result);assert.equal(result.mode,'self-hosted-only');assert.equal(result.model.status,'not_configured');assert.deepEqual(result.requiredViews,views)
})
test('real JPEG PNG and WebP decode and all four views still withhold grading',async()=>{
 const photos=await Promise.all(views.map(async(view,i)=>({view,dataUrl:await image(600,800,['jpeg','png','webp','png'][i],['red','green','blue','white'][i])})))
 const result=await checkPhotos({photos});withheld(result);assert.equal(result.status,'photos_checked');assert.deepEqual(result.missingViews,[])
 assert.equal(result.checks.length,4);for(const c of result.checks){assert.equal(c.width,600);assert.equal(c.height,800);assert.match(c.sha256,/^[a-f0-9]{64}$/);assert.deepEqual(c.issues,[])}
 assert.equal(JSON.stringify(result).includes('data:image'),false)
})
test('missing sides, duplicate bytes and low resolution are explicit and never treated as damage',async()=>{
 const dataUrl=await image(20,30);const result=await checkPhotos({photos:[{view:'front',dataUrl},{view:'back',dataUrl}]})
 withheld(result);assert.deepEqual(result.missingViews,['front_angled','back_angled']);assert.ok(result.checks.every(c=>c.issues.includes('low_resolution')));assert.ok(result.checks.every(c=>c.issues.includes('duplicate_photo')))
})
test('invalid views, extra fields, malformed data, mismatched MIME and pixel bombs fail closed',async()=>{
 const png=await image(10,10)
 const inputs=[null,{}, {photos:[]}, {photos:[],url:'https://example.com'}, {photos:[{view:'other',dataUrl:png}]}, {photos:[{view:'front',dataUrl:png},{view:'front',dataUrl:png}]}, {photos:[{view:'front',dataUrl:'data:image/png;base64,AAAA'}]}, {photos:[{view:'front',dataUrl:png.replace('image/png','image/jpeg')}]}, {photos:[{view:'front',dataUrl:png,grade:10}]}, {photos:[{view:'front',dataUrl:await image(5000,4001)}]}, {photos:[{view:'front',dataUrl:'data:image/png;base64,'+Buffer.alloc(2097153).toString('base64')}]}]
 for(const body of inputs)await assert.rejects(checkPhotos(body),e=>e.status===400||e.status===413)
})
test('cancellation and account changes stop before decoding subsequent photos',async()=>{
 const controller=new AbortController();controller.abort();await assert.rejects(checkPhotos({photos:[{view:'front',dataUrl:await image()}]},{signal:controller.signal}),e=>e.name==='AbortError')
 let checks=0;await assert.rejects(checkPhotos({photos:[{view:'front',dataUrl:await image()},{view:'back',dataUrl:await image()}]},{authorize:async()=>{if(++checks===2)throw Object.assign(Error('changed'),{status:409})}}),{status:409});assert.equal(checks,2)
})
async function serve(t,options={}){
 const app=express();app.use('/grading',createGradingRouter({accounts:{session:async token=>token==='valid'?{id:'owner'}:null},tokenForRequest:req=>req.headers.cookie,origins:['https://app.example'],...options}));app.use((e,req,res,next)=>res.status(e.status||500).json({error:'failed'}))
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)}))
 return (path='/status',body,headers={})=>fetch('http://127.0.0.1:'+server.address().port+'/grading'+path,{method:body===undefined?'GET':'POST',headers:{cookie:'valid','X-Pocketbook-Account':'owner',Origin:'https://app.example','X-Pocketbook-Request':'1','Content-Type':'application/json',...headers},...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)})})
}
test('authentication, account binding and CSRF run before photo JSON parsing',async t=>{
 const req=await serve(t);for(const [headers,status] of [[{cookie:''},401],[{'X-Pocketbook-Account':'other'},409],[{Origin:'https://evil.example'},403],[{'X-Pocketbook-Request':''},403]])assert.equal((await req('/photo-check','broken json',headers)).status,status)
 const response=await req();assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');withheld(await response.json())
 assert.equal((await req('/photo-check','broken json')).status,400)
})
test('per-account request budgets reject further work before decode',async t=>{
 let calls=0;const req=await serve(t,{limit:1,check:async()=>{calls++;return gradingStatus()}})
 assert.equal((await req('/photo-check',{})).status,200);assert.equal((await req('/photo-check',{})).status,429);assert.equal(calls,1)
})
test('only one request can occupy the photo parser and decoder; capacity recovers',async t=>{
 let release,entered,calls=0;const enteredPromise=new Promise(resolve=>entered=resolve)
 const req=await serve(t,{check:async()=>{if(++calls===1){entered();await new Promise(resolve=>release=resolve)}return gradingStatus()}})
 const first=req('/photo-check',{});await enteredPromise;const second=await req('/photo-check',{});assert.equal(second.status,503);assert.equal(second.headers.get('retry-after'),'1');release();assert.equal((await first).status,200)
 assert.equal((await req('/photo-check',{})).status,200);assert.equal(calls,2)
})
test('revoked sessions cannot receive a completed photo result',async t=>{
 let active=true;const req=await serve(t,{accounts:{session:async()=>active?{id:'owner'}:null},check:async()=>{active=false;return gradingStatus()}})
 assert.equal((await req('/photo-check',{})).status,401)
})
test('account router mounts grading before its 16kb body limit',async t=>{
 const {createAccountRouter}=require('../routes/accounts'),app=express();app.use(createAccountRouter({store:{session:async()=>({id:'owner'})},origins:['https://app.example']}));app.use((e,req,res,next)=>res.status(e.status||500).json({error:'failed'}))
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)}))
 const png=await sharp(randomBytes(600*800*3),{raw:{width:600,height:800,channels:3}}).png().toBuffer()
 const body=JSON.stringify({photos:[{view:'front',dataUrl:'data:image/png;base64,'+png.toString('base64')}]});assert.ok(body.length>16384)
 const response=await fetch('http://127.0.0.1:'+server.address().port+'/grading/photo-check',{method:'POST',headers:{cookie:'pocketbook_session='+'a'.repeat(64),'X-Pocketbook-Account':'owner',Origin:'https://app.example','X-Pocketbook-Request':'1','Content-Type':'application/json'},body})
 assert.equal(response.status,200);withheld(await response.json())
})
test('truncated pixels and expired decode deadlines are rejected',async()=>{
 const buffer=await sharp(randomBytes(600*800*3),{raw:{width:600,height:800,channels:3}}).png().toBuffer()
 const body={photos:[{view:'front',dataUrl:'data:image/png;base64,'+buffer.subarray(0,buffer.length/2).toString('base64')}]}
 await assert.rejects(checkPhotos(body),{status:400})
 await assert.rejects(checkPhotos({photos:[{view:'front',dataUrl:await image()}]},{timeoutMs:0}),{status:408})
})
test('oversized JSON and malformed JSON release the parser slot',async t=>{
 const req=await serve(t,{check:async()=>gradingStatus()})
 assert.equal((await req('/photo-check',JSON.stringify({padding:'x'.repeat(81*1024*1024)}))).status,413)
 assert.equal((await req('/photo-check','{')).status,400)
 assert.equal((await req('/photo-check',{})).status,200)
})

test('photo parser accepts four 15MiB originals including Base64 overhead',async t=>{
 const req=await serve(t,{check:async body=>({count:body.photos.length})})
 const dataUrl='data:image/png;base64,'+Buffer.alloc(15*1024*1024).toString('base64')
 const response=await req('/photo-check',{photos:views.map(view=>({view,dataUrl}))})
 assert.equal(response.status,200);assert.equal((await response.json()).count,4)
})
