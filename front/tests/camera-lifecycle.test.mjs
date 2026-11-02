import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'

const source=await readFile(new URL('../src/components/pocketbook/CardRegistration.vue',import.meta.url),'utf8')
const script=source.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm,'').replace('export default','return')
function fixture(fileImage=async()=>{}){
 const component=new Function('markRaw','fileImage',script)(v=>v,fileImage),notices=[]
 const ctx={...component.data(),$refs:{file:{value:''},video:{srcObject:null},dialog:{open:true,querySelector:()=>null}},$nextTick:fn=>fn(),$emit:(event,message)=>notices.push({event,message})}
 for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
 ctx.draw=()=>{};ctx.straighten=async()=>{}
 return {component,ctx,notices}
}
const photo=name=>({toDataURL:()=>name})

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
 assert.equal(ctx.photo,null);assert.equal(ctx.step,0)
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
 assert.deepEqual(notices,[{event:'notice',message:'invalid image'}]);assert.equal(ctx.step,0);assert.equal(ctx.photo,null)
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
