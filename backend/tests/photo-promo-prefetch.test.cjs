const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const {getEventListeners}=require('node:events')
const turn=()=>new Promise(resolve=>setImmediate(resolve))
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done});return {promise,resolve}}
const indexed={indexCards:[{id:'verified-image',language:'ja'}],candidates:[],ocr:{}}
const row={id:'mep-116',name:'Seel',localId:'116'},hint={title:'Seel',titleConfidence:90}

function fixture({readHint=async()=>hint,preload=async()=>{},cached=()=>[row],keypoints=async()=>null,manualTimers=false,art=1,fingerprint=async()=>({}),dimensions={width:600,height:840},geometry}={}){
 const events=[],timers=[],input=Buffer.from('photo'),crop=Buffer.from('crop'),module={exports:{}}
 let hintSignal,requestSignal,hintCalls=0,preloadCalls=0
 const deps={
  './card-ocr':{prepareOcr:async()=>{},readPromoTitle:async(_,options)=>{hintCalls++;hintSignal=options.signal;events.push('hint');return readHint(options.signal)},readCardText:async()=>({title:'',footer:'',confidence:0})},
  './recognition':{textEvidence:()=>({score:1}),ocrHints:()=>({names:[]}),createRecognizer:()=>async()=>({candidates:[],ocr:{}})},
  './db':{dialect:'postgres'},
  './live-catalog':{present:(_,language,value)=>({...value,id:'tcgdex:en:'+value.id,language}),searchCards:async()=>({cards:[]})},
  './english-promos':{preloadPromos:async(...args)=>{preloadCalls++;return preload(...args)},getFreshCachedPromos:name=>{events.push('cached');return cached(name)},searchPromos:async()=>{events.push('live');return [row]},rememberPreview:()=>{}},
  './reference-cache':{downloadReference:async()=>{events.push('verify');return {bytes:Buffer.from('reference')}}},
  './request-abort':require('../lib/request-abort'),
  './ocr-evidence':require('../lib/ocr-evidence'),
  './card-text-evidence':require('../lib/card-text-evidence'),
  './recognition-evidence':{orientFromCachedReferences:async buffer=>({buffer,transform:{}}),enrichRecognition:async(_,result)=>result},
  './photo-variants':{},
  './image-features':{fingerprint,similarity:()=>1},
  './card-edges':{loadCv:async()=>({}),cropUprightCard:async()=>crop,edgeDescriptor:async()=>({bits:Buffer.alloc(1)}),edgeSimilarity:()=>1},
  './compact-photo-index':{compareCompactIndex:async()=>null,comparePhotographedPrinting:async()=>null,compareKoreanPrintings:async()=>null},
  './catalog-photo-index':{catalogIndexPath:()=>null},
  './printing-comparison':{pixels:async()=>Buffer.alloc(1),createCorrelation:()=>((_,__,region)=>region[0]===75?art:1)},
  './card-keypoints':{preloadKeypoints:()=>{},hasStrongBoundaryGeometry:async()=>geometry,compareKeypoints:async(_,options)=>{
   requestSignal=options.signal
   const phase=options.initial?'initial':options.dense?'dense':'full';events.push(phase);if(options.state)options.state.dispose=()=>events.push('dispose-'+phase)
   return keypoints(phase)
  }},
  sharp:()=>({metadata:async()=>({autoOrient:dimensions})})
 }
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../lib/photo-catalog.js'),'utf8'),{
  require:name=>{assert.ok(deps[name],name);return deps[name]},module,exports:module.exports,process:{env:{POCKETBOOK_COMPACT_INDEX:'/immutable'}},Buffer,AbortSignal,AbortController,
  setTimeout:manualTimers?(fn,ms)=>{const timer={fn,ms,cleared:false};timers.push(timer);return timer}:setTimeout,
  clearTimeout:manualTimers?timer=>{if(timer)timer.cleared=true}:clearTimeout
 })
 return {match:options=>module.exports.matchRemotePhoto(input,options),events,timers,get preloadCalls(){return preloadCalls},get hintCalls(){return hintCalls},get hintSignal(){return hintSignal},get requestSignal(){return requestSignal}}
}

test('a ready title verifies only fresh cached promos after the initial image miss',async()=>{
 const f=fixture({keypoints:async()=>{await turn();return null}})
 const result=await f.match()
 assert.equal(result.indexCards[0].id,'tcgdex:en:mep-116')
 assert.equal(f.hintCalls,1);assert.ok(f.events.indexOf('hint')<f.events.indexOf('cached'))
 assert.ok(f.events.includes('initial'));assert.ok(!f.events.includes('dense'));assert.ok(!f.events.includes('full'));assert.ok(!f.events.includes('live'))
 assert.ok(f.events.includes('verify'));assert.equal(f.hintSignal.aborted,true)
})

test('an initial image winner cancels its pending hint without promo lookup or image download',async()=>{
 const f=fixture({readHint:signal=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true})),keypoints:async()=>{await turn();return indexed}})
 assert.equal((await f.match()).indexCards[0].id,'verified-image')
 assert.equal(f.hintCalls,1);assert.equal(f.hintSignal.aborted,true)
 for(const event of ['cached','live','verify','dense'])assert.ok(!f.events.includes(event),event)
})

test('a late hint gets a bounded wait, then dense comparison proceeds and cancels it on success',async()=>{
 const controller=new AbortController(),pending=deferred(),f=fixture({manualTimers:true,readHint:()=>pending.promise,keypoints:async phase=>phase==='dense'?indexed:null})
 const result=f.match({signal:controller.signal});result.catch(()=>{})
 try{
  await turn();assert.equal(f.timers.length,1);assert.equal(f.timers[0].ms,750)
  assert.equal(getEventListeners(f.requestSignal,'abort').length,1)
  assert.ok(!f.events.includes('dense'));f.timers[0].fn()
  assert.equal((await result).indexCards[0].id,'verified-image')
  assert.equal(f.timers[0].cleared,true);assert.equal(f.hintSignal.aborted,true);assert.equal(f.hintCalls,1)
  assert.equal(getEventListeners(f.requestSignal,'abort').length,0)
  assert.ok(!f.events.includes('live'));assert.ok(!f.events.includes('verify'))
 }finally{controller.abort();pending.resolve(null);await result.catch(()=>{})}
})

test('the final live fallback reuses a title that became ready during dense comparison',async()=>{
 const controller=new AbortController(),pending=deferred(),dense=deferred(),f=fixture({manualTimers:true,readHint:()=>pending.promise,keypoints:async phase=>phase==='dense'?dense.promise:null})
 const result=f.match({signal:controller.signal});result.catch(()=>{})
 try{
  await turn();assert.equal(f.timers.length,1);f.timers[0].fn();await turn()
  assert.ok(f.events.includes('dense'));pending.resolve(hint);dense.resolve(null)
  assert.equal((await result).indexCards[0].id,'tcgdex:en:mep-116')
  assert.equal(f.hintCalls,1);assert.equal(f.events.filter(event=>event==='live').length,1)
  assert.ok(f.events.indexOf('full')<f.events.indexOf('live'));assert.ok(!f.events.includes('cached'))
 }finally{controller.abort();pending.resolve(null);dense.resolve(null);await result.catch(()=>{})}
})

test('an out-of-aspect photo uses a hint ready after ordinary preparation without a readiness wait or dense search',async()=>{
 const controller=new AbortController(),pending=deferred(),f=fixture({manualTimers:true,dimensions:{width:900,height:1054},readHint:()=>pending.promise,
  keypoints:async phase=>{if(phase==='full'){pending.resolve(hint);await turn()}return null}})
 const result=f.match({signal:controller.signal});result.catch(()=>{})
 try{
  await turn();assert.equal(f.timers.length,0)
  assert.equal((await result).indexCards[0].id,'tcgdex:en:mep-116')
  assert.equal(f.timers.length,0);assert.equal(f.hintCalls,1)
  assert.equal(f.events.filter(event=>event==='cached').length,1)
  assert.ok(f.events.includes('full'));assert.ok(!f.events.includes('initial'));assert.ok(!f.events.includes('dense'));assert.ok(!f.events.includes('live'))
 }finally{controller.abort();pending.resolve(null);await result.catch(()=>{})}
})

test('an out-of-aspect photo waits once after ordinary preparation for a nearly ready promo hint',async()=>{
 const pending=deferred(),f=fixture({manualTimers:true,dimensions:{width:900,height:1054},readHint:()=>pending.promise})
 const result=f.match();result.catch(()=>{})
 await turn()
 assert.ok(f.events.includes('full'));assert.ok(!f.events.includes('dense'))
 assert.equal(f.timers.length,1)
 pending.resolve(hint)
 assert.equal((await result).indexCards[0].id,'tcgdex:en:mep-116')
 assert.equal(f.timers[0].cleared,true);assert.equal(f.hintCalls,1)
 assert.ok(!f.events.includes('dense'));assert.ok(!f.events.includes('live'))
})

test('weak boundary geometry retains one promo readiness wait before either full search',async()=>{
 const pending=deferred(),f=fixture({manualTimers:true,dimensions:{width:900,height:1054},geometry:false,readHint:()=>pending.promise})
 const result=f.match();result.catch(()=>{})
 try{
  await turn();assert.equal(f.timers.length,1)
  assert.ok(!f.events.includes('full'));assert.ok(!f.events.includes('dense'))
  pending.resolve(hint)
  assert.equal((await result).indexCards[0].id,'tcgdex:en:mep-116')
  assert.equal(f.timers[0].cleared,true);assert.equal(f.hintCalls,1)
  assert.ok(!f.events.includes('full'));assert.ok(!f.events.includes('dense'));assert.ok(!f.events.includes('live'))
 }finally{pending.resolve(null);await result.catch(()=>{})}
})

test('request cancellation ends the readiness wait immediately and forbids external work',async()=>{
 const controller=new AbortController(),pending=deferred(),f=fixture({manualTimers:true,readHint:()=>pending.promise})
 const result=f.match({signal:controller.signal});result.catch(()=>{})
 try{
  await turn();assert.equal(f.timers.length,1);controller.abort()
  await assert.rejects(result,{name:'AbortError'})
  assert.equal(f.timers[0].cleared,true);assert.equal(f.hintSignal.aborted,true)
  for(const event of ['cached','live','verify','dense','full'])assert.ok(!f.events.includes(event),event)
 }finally{controller.abort();pending.resolve(null);await result.catch(()=>{})}
})

test('OCR failure, a cached miss and rejected promo pixels preserve the image fallback',async()=>{
 for(const options of [{readHint:async()=>{throw Error('OCR failed')}},{cached:()=>[]},{art:.2}]){
  const f=fixture({...options,keypoints:async phase=>{await turn();return phase==='dense'?indexed:null}})
  assert.equal((await f.match()).indexCards[0].id,'verified-image')
  assert.equal(f.hintCalls,1);assert.ok(!f.events.includes('live'));assert.ok(f.events.includes('dense'))
 }
})

test('a cached miss waits until both image fallbacks miss before using live promo search',async()=>{
 const f=fixture({cached:()=>[]})
 assert.equal((await f.match()).indexCards[0].id,'tcgdex:en:mep-116')
 assert.equal(f.hintCalls,1)
 assert.equal(f.events.filter(event=>event==='cached').length,1)
 const order=['initial','cached','full','dense','live','verify'].map(event=>f.events.indexOf(event))
 assert.ok(order.every((position,i)=>position>=0&&(i===0||position>order[i-1])))
})

test('cancellation while preparing promo pixels cannot start a reference download',async()=>{
 const controller=new AbortController(),features=deferred(),started=deferred()
 const f=fixture({fingerprint:async()=>{started.resolve();return features.promise}})
 const result=f.match({signal:controller.signal});result.catch(()=>{})
 try{
  await started.promise;controller.abort();features.resolve({})
  await assert.rejects(result,{name:'AbortError'})
  assert.ok(!f.events.includes('verify'));assert.ok(!f.events.includes('live'))
 }finally{controller.abort();features.resolve({});await result.catch(()=>{})}
})

test('a ready hint waits for the shared metadata refresh before reading fresh cached rows',async()=>{
 const controller=new AbortController(),refresh=deferred()
 let fresh=false
 const f=fixture({manualTimers:true,preload:()=>refresh.promise,cached:()=>fresh?[row]:[]})
 const result=f.match({signal:controller.signal});result.catch(()=>{})
 try{
  await turn();assert.equal(f.preloadCalls,2);assert.equal(f.hintCalls,1)
  assert.equal(f.timers.length,1);assert.equal(f.timers[0].ms,750)
  for(const event of ['cached','dense','live','verify'])assert.ok(!f.events.includes(event),event)
  fresh=true;refresh.resolve()
  assert.equal((await result).indexCards[0].id,'tcgdex:en:mep-116')
  assert.equal(f.timers[0].cleared,true)
  assert.equal(getEventListeners(f.requestSignal,'abort').length,0)
  assert.ok(!f.events.includes('dense'));assert.ok(!f.events.includes('live'))
 }finally{controller.abort();refresh.resolve();await result.catch(()=>{})}
})

test('a refresh beyond 750 ms preserves dense/full fallback and reuses the single hint for live search',async()=>{
 const controller=new AbortController(),refresh=deferred(),dense=deferred()
 const f=fixture({manualTimers:true,preload:()=>refresh.promise,keypoints:async phase=>phase==='dense'?dense.promise:null})
 const result=f.match({signal:controller.signal});result.catch(()=>{})
 try{
  await turn();assert.equal(f.timers.length,1);assert.equal(f.timers[0].ms,750)
  f.timers[0].fn();await turn();assert.ok(f.events.includes('dense'))
  assert.ok(!f.events.includes('cached'));assert.ok(!f.events.includes('live'))
  refresh.resolve();dense.resolve(null)
  assert.equal((await result).indexCards[0].id,'tcgdex:en:mep-116')
  assert.equal(f.hintCalls,1);assert.equal(f.events.filter(event=>event==='live').length,1)
  assert.ok(f.events.indexOf('full')<f.events.indexOf('live'))
 }finally{controller.abort();refresh.resolve();dense.resolve(null);await result.catch(()=>{})}
})

test('refresh rejection cannot authorize stale candidates and retains the final live fallback',async()=>{
 const f=fixture({preload:async()=>{throw Error('publisher unavailable')},cached:()=>[]})
 const result=await f.match()
 assert.equal(f.preloadCalls,2);assert.equal(result.indexCards[0].id,'tcgdex:en:mep-116')
 assert.equal(f.hintCalls,1)
 assert.ok(f.events.indexOf('full')<f.events.indexOf('dense'))
 assert.ok(f.events.indexOf('full')<f.events.indexOf('live'))
 assert.ok(f.events.indexOf('live')<f.events.indexOf('verify'))
})

test('cancelling one request leaves shared metadata refresh available to another request',async()=>{
 const first=new AbortController(),second=new AbortController(),refresh=deferred(),argumentsSeen=[]
 const f=fixture({manualTimers:true,preload:(...args)=>{argumentsSeen.push(args);return refresh.promise}})
 const a=f.match({signal:first.signal}),b=f.match({signal:second.signal});a.catch(()=>{});b.catch(()=>{})
 try{
  await turn();assert.equal(f.preloadCalls,3);assert.equal(f.timers.length,2)
  first.abort();await assert.rejects(a,{name:'AbortError'})
  assert.ok(!f.events.includes('verify'));assert.ok(!f.events.includes('live'))
  assert.ok(argumentsSeen.every(args=>args.length===0))
  refresh.resolve()
  assert.equal((await b).indexCards[0].id,'tcgdex:en:mep-116')
  assert.equal(f.hintCalls,2);assert.ok(f.timers.every(timer=>timer.cleared))
 }finally{first.abort();second.abort();refresh.resolve();await Promise.allSettled([a,b])}
})

test('an already-aborted request cannot admit a new metadata refresh',async()=>{
 const controller=new AbortController(),f=fixture()
 assert.equal(f.preloadCalls,1);controller.abort()
 await assert.rejects(f.match({signal:controller.signal}),{name:'AbortError'})
 assert.equal(f.preloadCalls,1);assert.equal(f.hintCalls,0)
 for(const event of ['cached','live','verify'])assert.ok(!f.events.includes(event),event)
})
