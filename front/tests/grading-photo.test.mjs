import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const source=await readFile(new URL('../src/lib/grading-api.js',import.meta.url),'utf8').catch(()=> '')
const api=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
test('photo check sends originals only through authenticated same-origin endpoint',async()=>{
  assert.equal(typeof api.createGradingClient,'function')
  const calls=[]
  const client=api.createGradingClient({ownerId:'owner',currentOwner:()=> 'owner',fetcher:async(url,options)=>{calls.push({url,options});return Response.json({checks:[]})}})
  await client.photoCheck([{view:'front',dataUrl:'data:image/png;base64,AAAA'}])
  assert.equal(calls[0].url,'/api/auth/grading/photo-check')
  assert.equal(calls[0].options.headers['X-Pocketbook-Account'],'owner')
  assert.equal(calls[0].options.credentials,'same-origin')
  assert.deepEqual(JSON.parse(calls[0].options.body),{photos:[{view:'front',dataUrl:'data:image/png;base64,AAAA'}]})
  client.dispose()
})
test('closing or switching account aborts and rejects stale photo results',async()=>{
  assert.equal(typeof api.createGradingClient,'function')
  let owner='one',resolve,signal
  const client=api.createGradingClient({ownerId:owner,currentOwner:()=>owner,fetcher:async(url,options)=>{signal=options.signal;return new Promise(r=>resolve=r)}})
  const pending=client.status();owner='two';client.dispose()
  assert.equal(signal.aborted,true)
  resolve(Response.json({private:true}))
  await assert.rejects(pending,{name:'AbortError'})
  await assert.rejects(client.status(),{name:'AbortError'})
})

test('proxy HTML errors show actionable Korean guidance instead of parser details',async()=>{
  for(const status of [413,502]){
    const client=api.createGradingClient({ownerId:'owner',currentOwner:()=> 'owner',fetcher:async()=>new Response('<html>proxy error</html>',{status})})
    await assert.rejects(client.photoCheck([]),error=>!(error instanceof SyntaxError)&&/사진|서버/.test(error.message)&&!error.message.includes('<html>'))
    client.dispose()
  }
})
async function component(){
 const source=await readFile(new URL('../src/components/pocketbook/GradingReadiness.vue',import.meta.url),'utf8')
 const {parse,compileScript,compileTemplate}=require('@vue/compiler-sfc');const {descriptor}=parse(source)
 compileScript(descriptor,{id:'grading'})
 assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'grading.vue',id:'grading'}).errors,[])
 return new Function('markRaw','accountState','createGradingClient','PHOTO_VIEWS','validatePhoto','readPhoto',descriptor.script.content.replace(/^import .*$/gm,'').replace('export default','return'))(x=>x,{user:{id:'owner'}},api.createGradingClient,api.PHOTO_VIEWS,api.validatePhoto,api.readPhoto)
}
test('dialog cleanup revokes originals, clears input and aborts active API and file reads',async()=>{
 const c=await component();let revoked=[],disposed=0,aborted=0
 const old=URL.revokeObjectURL;URL.revokeObjectURL=url=>revoked.push(url)
 const input={value:'selected'}
 const ctx={...c.data(),...c.methods,photos:{front:{url:'blob:first',file:{}}},api:{dispose(){disposed++}},reading:{abort(){aborted++}},$refs:{dialog:{querySelectorAll:()=>[input]}}}
 try{ctx.cleanup();assert.deepEqual(revoked,['blob:first']);assert.equal(input.value,'');assert.equal(disposed,1);assert.equal(aborted,1);assert.deepEqual(ctx.photos,{});assert.equal(ctx.result,null)}finally{URL.revokeObjectURL=old}
})
test('invalid original files are rejected before reading or upload',()=>{
 assert.equal(typeof api.validatePhoto,'function')
 assert.throws(()=>api.validatePhoto({type:'image/svg+xml',size:20}),/JPEG/)
 assert.throws(()=>api.validatePhoto({type:'image/png',size:15728641}),/15 MB/)
 assert.doesNotThrow(()=>api.validatePhoto({type:'image/png',size:15728640}))
 assert.throws(()=>api.validatePhoto({type:'image/png',size:2097153},2*1024*1024),/2 MB/)
})
test('dialog submits selected originals, exposes server issues and allows retry after failure',async()=>{
 const c=await component();const old=globalThis.FileReader
 globalThis.FileReader=class {readAsDataURL(file){this.result=file.dataUrl;this.onload()}}
 let attempts=0
 const result={checks:[{view:'front',width:300,height:400,issues:['low_resolution']}],missingViews:['back']}
 const ctx={...c.data(),...c.methods,photos:{front:{file:{dataUrl:'data:image/png;base64,AAAA'},url:'blob:test'}},api:{async photoCheck(photos){assert.deepEqual(photos,[{view:'front',dataUrl:'data:image/png;base64,AAAA'}]);if(++attempts===1)throw Error('서버 혼잡');return result}}}
 try{await ctx.checkPhotos();assert.equal(ctx.error,'서버 혼잡');assert.equal(ctx.busy,false);assert.equal(ctx.result,null);await ctx.checkPhotos();assert.equal(ctx.result,result);assert.equal(ctx.error,'');assert.match(ctx.issueLabel('low_resolution'),/600 px/)}finally{globalThis.FileReader=old}
})
test('closing during file read prevents any photo upload and card/account watchers close dialog',async()=>{
 const c=await component();const old=globalThis.FileReader
 let aborted=0,submitted=0
 globalThis.FileReader=class {readAsDataURL(){} abort(){aborted++;this.onabort()}}
 const ctx={...c.data(),...c.methods,photos:{front:{file:{},url:'blob:test'}},api:{dispose(){},async photoCheck(){submitted++}},$refs:{dialog:{querySelectorAll:()=>[]}}}
 try{const pending=ctx.checkPhotos();ctx.cleanup();await pending;assert.equal(aborted,1);assert.equal(submitted,0);assert.equal(ctx.result,null);assert.equal(ctx.busy,false)}finally{globalThis.FileReader=old}
 let closed=0
 c.watch['card.id'].call({dismiss(){closed++}});c.watch['state.user.id'].call({dismiss(){closed++}})
 assert.equal(closed,2)
})
test('replacement and removal revoke previews and invalidate stale results; registration image is not selected',async()=>{
 const c=await component();const oldCreate=URL.createObjectURL,oldRevoke=URL.revokeObjectURL,revoked=[]
 URL.createObjectURL=()=> 'blob:replacement';URL.revokeObjectURL=url=>revoked.push(url)
 const ctx={...c.data(),...c.methods,card:{image:'https://example.test/catalog.png'},photos:{front:{file:{},url:'blob:old'}},result:{checks:[]}}
 const input={files:[{name:'original.png',type:'image/png',size:100}],value:'selected'}
 try{ctx.selectPhoto('front',{target:input});assert.equal(input.value,'');assert.equal(ctx.photos.front.url,'blob:replacement');assert.equal(ctx.result,null);ctx.removePhoto('front');assert.deepEqual(revoked,['blob:old','blob:replacement']);assert.deepEqual(ctx.photos,{})}finally{URL.createObjectURL=oldCreate;URL.revokeObjectURL=oldRevoke}
 assert.deepEqual(c.data().photos,{})
})
