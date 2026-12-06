import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'

const source=await readFile(new URL('../src/components/pocketbook/CardRegistration.vue',import.meta.url),'utf8')
const script=source.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm,'').replace('export default','const CardInfoFields = {}; return')
function fixture(fileImage=async()=>{}){
 const component=new Function('markRaw','fileImage',script)(v=>v,fileImage),notices=[]
 const ctx={...component.data(),step:1,registrationMode:'pokemon',$refs:{file:{value:''},video:{srcObject:null},dialog:{open:true,querySelector:()=>null}},$nextTick:fn=>fn?.(),$emit:(event,message)=>notices.push({event,message})}
 for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
 ctx.draw=()=>{};ctx.straighten=async()=>{}
 return {component,ctx,notices}
}
const photo=name=>({toDataURL:()=>name})

function cameraNavigator(getUserMedia){
 const original=Object.getOwnPropertyDescriptor(globalThis,'navigator')
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia}}})
 return ()=>{if(original)Object.defineProperty(globalThis,'navigator',original);else delete globalThis.navigator}
}
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return {promise,resolve,reject}}
function cameraStream(){
 const listeners=new Map(),track={stops:0,stop(){this.stops++},addEventListener(name,fn){listeners.set(name,fn)},removeEventListener(name,fn){if(listeners.get(name)===fn)listeners.delete(name)}}
 return {getTracks:()=>[track],track,end(){listeners.get('ended')?.()}}
}

test('pending permission is cancellable and a late grant cannot start preview',async()=>{
 const pending=deferred(),stream=cameraStream(),{ctx}=fixture();let calls=0
 const restore=cameraNavigator(()=>{calls++;return pending.promise})
 try{
  const first=ctx.startCamera();assert.equal(ctx.cameraPending,true)
  await ctx.startCamera();assert.equal(calls,1,'duplicate permission prompts must not stack')
  ctx.stopCamera();assert.equal(ctx.cameraPending,false)
  pending.resolve(stream);await first
  assert.equal(stream.track.stops,1);assert.equal(ctx.cameraActive,false);assert.equal(ctx.$refs.video.srcObject,null)
 }finally{restore()}
})

test('cancellation during nextTick cannot reattach a stopped camera stream',async()=>{
 const tick=deferred(),stream=cameraStream(),{ctx}=fixture();let plays=0
 ctx.$nextTick=()=>tick.promise;ctx.$refs.video.play=async()=>{plays++};ctx.startAutoCapture=()=>{throw Error('stale auto capture')}
 const restore=cameraNavigator(async()=>stream)
 try{const pending=ctx.startCamera();await Promise.resolve();ctx.stopCamera();tick.resolve();await pending
  assert.equal(plays,0);assert.equal(ctx.$refs.video.srcObject,null);assert.equal(stream.track.stops,1)
 }finally{restore()}
})

test('device interruption releases the current camera and retry starts a new stream',async()=>{
 const first=cameraStream(),next=cameraStream(),{ctx}=fixture();let calls=0,auto=0
 ctx.$refs.video.play=async()=>{};ctx.startAutoCapture=()=>{auto++}
 const restore=cameraNavigator(async()=>++calls===1?first:next)
 try{await ctx.startCamera();assert.equal(ctx.cameraActive,true);first.end()
  assert.equal(ctx.cameraActive,false);assert.equal(ctx.cameraStream,null);assert.equal(ctx.autoTimer,null);assert.match(ctx.cameraStatus,/연결.*끊/)
  await ctx.startCamera();assert.equal(ctx.cameraStream,next);assert.equal(ctx.cameraActive,true);assert.equal(auto,2)
  first.end();assert.equal(ctx.cameraStream,next,'an old ended callback must not stop the new camera')
  ctx.stopCamera();assert.equal(next.track.stops,1)
 }finally{restore()}
})

test('playback failure releases every track and allows another attempt',async()=>{
 const stream=cameraStream(),{ctx}=fixture();ctx.$refs.video.play=async()=>{throw Object.assign(Error('blocked'),{name:'NotAllowedError'})}
 const restore=cameraNavigator(async()=>stream)
 try{await ctx.startCamera();assert.equal(stream.track.stops,1);assert.equal(ctx.cameraActive,false);assert.equal(ctx.cameraPending,false);assert.equal(ctx.$refs.video.srcObject,null);assert.match(ctx.cameraStatus,/권한/)}finally{restore()}
})

test('camera failures explain permission missing device and busy device without losing the photo',async()=>{
 for(const [name,message] of [['NotAllowedError',/권한/],['NotFoundError',/찾지 못/],['NotReadableError',/다른 앱/],['OverconstrainedError',/조건/]]){
  const {ctx}=fixture(),original=photo('kept');ctx.setPhoto(original)
  const restore=cameraNavigator(async()=>{throw Object.assign(Error('private device detail'),{name})})
  try{await ctx.startCamera();assert.match(ctx.cameraStatus,message);assert.match(ctx.cameraStatus,/사진 업로드/);assert.doesNotMatch(ctx.cameraStatus,/private device/);assert.equal(ctx.photo,original);assert.equal(ctx.cameraPending,false)}finally{restore()}
 }
})

test('an obsolete camera error cannot overwrite a successful retry',async()=>{
 const old=deferred(),stream=cameraStream(),{ctx}=fixture();let calls=0
 ctx.$refs.video.play=async()=>{};ctx.startAutoCapture=()=>{}
 const restore=cameraNavigator(()=>++calls===1?old.promise:Promise.resolve(stream))
 try{const pending=ctx.startCamera();ctx.stopCamera();await ctx.startCamera();const status=ctx.cameraStatus
  old.reject(Object.assign(Error('denied'),{name:'NotAllowedError'}));await pending
  assert.equal(ctx.cameraStream,stream);assert.equal(ctx.cameraActive,true);assert.equal(ctx.cameraStatus,status);ctx.stopCamera()
 }finally{restore()}
})

test('a camera grant after unmount releases tracks even when dialog refs are gone',async()=>{
 const permission=deferred(),stream=cameraStream(),{component,ctx}=fixture(),restore=cameraNavigator(()=>permission.promise)
 try{const pending=ctx.startCamera();component.beforeUnmount.call(ctx);ctx.$refs={};permission.resolve(stream);await pending
  assert.equal(stream.track.stops,1);assert.equal(ctx.cameraStream,null)
 }finally{restore()}
})

test('a queued return to capture cannot restart camera after close or unmount',()=>{
 for(const unmount of [false,true]){
  const {component,ctx}=fixture();let queued,starts=0
  ctx.$nextTick=fn=>{queued=fn};ctx.startCamera=()=>{starts++}
  ctx.goStep(1);ctx.$refs.dialog.open=false
  if(unmount){component.beforeUnmount.call(ctx);ctx.$refs={}}
  else{ctx.stopCamera();ctx.invalidate()}
  assert.doesNotThrow(()=>queued());assert.equal(starts,0)
 }
})

test('a newer upload wins when image decoding completes out of order',async()=>{
 const pending=[],{ctx}=fixture(()=>new Promise(resolve=>pending.push(resolve)))
 const old=ctx.upload({target:{files:[{name:'old.png'}]}}),next=ctx.upload({target:{files:[{name:'next.png'}]}})
 const newer=photo('newer');pending[1](newer);await next;pending[0](photo('older'));await old
 assert.equal(ctx.photo,newer);assert.equal(ctx.original,'newer')
})

test('closing and reopening registration discards a previous pending decode',async()=>{
 let resolve;const {ctx}=fixture(()=>new Promise(done=>{resolve=done}))
 const pending=ctx.upload({target:{files:[{}]}})
 ctx.$refs.dialog.open=false;ctx.stopCamera();ctx.invalidate();ctx.$refs.dialog.open=true
 resolve(photo('previous session'));await pending
 assert.equal(ctx.photo,null);assert.equal(ctx.step,1)
})

test('a stale decode rejection cannot replace the current upload status',async()=>{
 const pending=[],{ctx,notices}=fixture(()=>new Promise((resolve,reject)=>pending.push({resolve,reject})))
 const old=ctx.upload({target:{files:[{}]}}),next=ctx.upload({target:{files:[{}]}})
 pending[1].resolve(photo('newer'));await next;pending[0].reject(Error('stale failure'));await old
 assert.deepEqual(notices,[]);assert.equal(ctx.original,'newer')
})

test('the current invalid image reports its error and leaves the dialog usable',async()=>{
 const {ctx,notices}=fixture(async()=>{throw Error('invalid image')})
 await ctx.upload({target:{files:[{}]}})
 assert.deepEqual(notices,[{event:'notice',message:'invalid image'}]);assert.equal(ctx.step,1);assert.equal(ctx.photo,null)
})

test('camera permission denial falls back to upload without keeping a stream',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'navigator'),{ctx}=fixture()
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:async()=>{throw Error('NotAllowedError')}}}})
 try{await ctx.startCamera();assert.equal(ctx.cameraActive,false);assert.equal(ctx.cameraStream,null);assert.match(ctx.cameraStatus,/사진 업로드/)}
 finally{if(original)Object.defineProperty(globalThis,'navigator',original);else delete globalThis.navigator}
})

test('a late camera grant after dialog close stops every acquired track',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'navigator'),{ctx}=fixture();let resolve,stops=0
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:()=>new Promise(done=>{resolve=done})}}})
 try{const pending=ctx.startCamera();ctx.$refs.dialog.open=false;ctx.stopCamera();resolve({getTracks:()=>[{stop(){stops++}},{stop(){stops++}}]});await pending;assert.equal(stops,2);assert.equal(ctx.cameraActive,false);assert.equal(ctx.$refs.video.srcObject,null)}
 finally{if(original)Object.defineProperty(globalThis,'navigator',original);else delete globalThis.navigator}
})

test('general photo upload uses the same automatic correction as Pokemon',async()=>{
 const {ctx}=fixture(async()=>photo('uploaded'));ctx.registrationMode='photo';let corrected=0
 ctx.straighten=async()=>{corrected++}
 await ctx.upload({target:{files:[{}]}})
 assert.equal(ctx.step,2);assert.equal(corrected,1)
})
test('general photo camera starts the same automatic capture tracker',async()=>{
 const {ctx}=fixture();ctx.registrationMode='photo';let started=0
 const restore=cameraNavigator(async()=>({getTracks:()=>[]}))
 ctx.$refs.video.play=async()=>{};ctx.startAutoCapture=()=>{started++}
 try{await ctx.startCamera();assert.equal(started,1)}finally{restore()}
})
test('both card types use the guide crop and automatic correction when captured',async()=>{
 const old=globalThis.document
 globalThis.document={createElement:()=>({width:0,height:0})}
 try{for(const mode of ['pokemon','photo']){
  const {ctx}=fixture();ctx.registrationMode=mode;ctx.cameraActive=true;ctx.$refs.video.videoWidth=1920;ctx.$refs.video.videoHeight=1080
  let drawn=0,corrected=0;ctx.drawCameraFrame=()=>{drawn++};ctx.setPhoto=()=>{};ctx.goStep=()=>{};ctx.straighten=async()=>{corrected++}
  await ctx.capture();assert.equal(drawn,1);assert.equal(corrected,1)
 }}finally{globalThis.document=old}
})
