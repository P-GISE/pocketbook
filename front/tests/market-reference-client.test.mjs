import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const source=await readFile(new URL('../src/lib/market-reference-client.js',import.meta.url),'utf8')
const {refreshMarketReference}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
const key='tcgdex:en:sv01-001'
const quote={provider:'TCGplayer',finish:'일반',currency:'USD',amountMinor:1250}
const result=(status,extra={})=>({key,grade:'raw',status,quotes:[],retryAt:null,checkedAt:null,reason:null,...extra})
function run(responses,options={}){
    const calls=[],updates=[]
    const done=refreshMarketReference({key,ownerId:'owner-a',pollIntervalMs:5,timeoutMs:80,
        fetchImpl:async(url,init)=>{calls.push({url,...init});const value=responses.shift();if(value instanceof Error)throw value;return {ok:true,json:async()=>value}},
        onUpdate:value=>updates.push(value),...options})
    return {calls,updates,done}
}
test('cache hit displays immediately and makes no polling GET',async()=>{
    const {calls,updates,done}=run([result('cached',{quotes:[quote]})]);await done
    assert.equal(calls.length,1);assert.equal(calls[0].method,'POST')
    assert.equal(calls[0].url,'/api/auth/market-reference')
    assert.deepEqual(JSON.parse(calls[0].body),{key,grade:'raw'})
    assert.equal(calls[0].headers['X-Pocketbook-Account'],'owner-a')
    assert.equal(calls[0].headers['X-Pocketbook-Request'],'1')
    assert.equal(calls[0].credentials,'same-origin');assert.deepEqual(updates.at(-1).quotes,[quote])
})
test('pending polls read-only GET until ready',async()=>{
    const {calls,updates,done}=run([result('pending'),result('ready',{quotes:[quote]})]);await done
    assert.deepEqual(calls.map(call=>call.method),['POST','GET'])
    assert.equal(calls[1].url,'/api/auth/market-reference?key=tcgdex%3Aen%3Asv01-001&grade=raw')
    assert.deepEqual(updates.map(value=>value.status),['pending','ready'])
})
test('no-data, unsupported, rate-limit and unavailable are terminal states',async()=>{
    for(const status of ['no_data','unsupported','rate_limited','unavailable']){
        const {calls,updates,done}=run([result(status)]);await done
        assert.equal(calls.length,1);assert.equal(updates.at(-1).status,status)
    }
})

test('HTTP429 is a terminal rate-limit state even without a JSON response',async()=>{
    const updates=[],calls=[]
    await refreshMarketReference({key,ownerId:'owner-a',timeoutMs:80,
        fetchImpl:async(...args)=>{calls.push(args);return {ok:false,status:429,json:async()=>{throw Error('not JSON')}}},
        onUpdate:value=>updates.push(value)})
    assert.equal(calls.length,1)
    assert.equal(updates.length,1)
    assert.equal(updates[0].status,'rate_limited')
    assert.equal(updates[0].key,key)
    assert.equal(updates[0].grade,'raw')
    assert.deepEqual(updates[0].quotes,[])
})

test('HTTP429 from an obsolete owner cannot restore a status message',async()=>{
    let release,current=true
    const updates=[]
    const done=refreshMarketReference({key,ownerId:'owner-a',timeoutMs:80,isCurrent:()=>current,
        fetchImpl:()=>new Promise(resolve=>{release=resolve}),onUpdate:value=>updates.push(value)})
    current=false;release({ok:false,status:429,json:async()=>({error:'too many'})});await done
    assert.deepEqual(updates,[])
})
test('failure, malformed identity and hung transport terminate as unavailable',async()=>{
    for(const value of [Error('offline'),result('ready',{key:'another',quotes:[quote]})]){
        const {updates,done}=run([value]);await done;assert.equal(updates.at(-1).status,'unavailable')
    }
    const {updates,done}=run([],{timeoutMs:15,fetchImpl:()=>new Promise(()=>{})});await done
    assert.equal(updates.at(-1).status,'unavailable')
})
test('busy retries POST once after retryAt then stops',async()=>{
    const start=Date.now(),calls=[]
    const {done,updates}=run([],{fetchImpl:async(url,init)=>{calls.push({method:init.method,at:Date.now()});return {ok:true,json:async()=>result('busy',{retryAt:new Date(start+20).toISOString()})}}})
    await done;assert.equal(calls.length,2);assert.ok(calls[1].at>=start+20)
    assert.deepEqual(calls.map(call=>call.method),['POST','POST']);assert.equal(updates.at(-1).status,'busy')
})

function earlyClock(t){
    let now=1000
    const timers=new Map()
    t.mock.method(Date,'now',()=>now)
    t.mock.method(globalThis,'setTimeout',(callback,delay)=>{const timer={callback,at:now+delay};timers.set(timer,timer);return timer})
    t.mock.method(globalThis,'clearTimeout',timer=>timers.delete(timer))
    t.after(()=>t.mock.restoreAll())
    return {timers,advance:value=>{now=value},fire:timer=>{assert.ok(timer);timers.delete(timer);timer.callback()}}
}

test('a timer firing one millisecond early cannot POST before retryAt',async t=>{
    const clock=earlyClock(t),calls=[],retryAt=1020
    const {done}=run([],{fetchImpl:async(url,init)=>{calls.push({method:init.method,at:Date.now()});return {ok:true,json:async()=>result('busy',{retryAt:new Date(retryAt).toISOString()})}}})
    await new Promise(setImmediate)
    const firstDelay=[...clock.timers.values()].find(timer=>timer.at===retryAt)
    clock.advance(retryAt-1);clock.fire(firstDelay)
    await new Promise(setImmediate)
    assert.equal(calls.length,1)
    const remainingDelay=[...clock.timers.values()].find(timer=>timer.at===retryAt)
    clock.advance(retryAt);clock.fire(remainingDelay)
    await done
    assert.deepEqual(calls,[{method:'POST',at:1000},{method:'POST',at:retryAt}])
    assert.equal(clock.timers.size,0)
})

test('aborting after an early callback clears the remaining delay and prevents another retry',async t=>{
    const clock=earlyClock(t),controller=new AbortController(),retryAt=1020
    const {calls,done}=run([result('busy',{retryAt:new Date(retryAt).toISOString()})],{signal:controller.signal})
    await new Promise(setImmediate)
    const firstDelay=[...clock.timers.values()].find(timer=>timer.at===retryAt)
    clock.advance(retryAt-1);clock.fire(firstDelay)
    const remainingDelay=[...clock.timers.values()].find(timer=>timer.at===retryAt)
    assert.ok(remainingDelay)
    controller.abort();await done
    clock.advance(retryAt);remainingDelay.callback()
    await new Promise(setImmediate)
    assert.equal(calls.length,1)
    assert.equal(clock.timers.size,0)
})

test('pending never polls past its deadline and an aborted delay never polls again',async()=>{
    let calls=0
    const {done,updates}=run([],{timeoutMs:22,fetchImpl:async()=>{calls++;return {ok:true,json:async()=>result('pending')}}})
    await done;const completed=calls;await new Promise(resolve=>setTimeout(resolve,15))
    assert.equal(calls,completed);assert.ok(calls<=5);assert.equal(updates.at(-1).status,'unavailable')
    const controller=new AbortController(),second=run([result('pending')],{signal:controller.signal,pollIntervalMs:50})
    await new Promise(setImmediate);controller.abort();await second.done
    assert.equal(second.calls.length,1)
})
test('guest, non-raw and obsolete callers cannot request or restore quotes',async()=>{
    for(const options of [{ownerId:null},{grade:'psa-10'},{isCurrent:()=>false}]){
        const {done,calls,updates}=run([result('cached')],options);await done;assert.equal(calls.length,0);assert.equal(updates.length,0)
    }
    let release,current=true
    const {done,updates}=run([],{isCurrent:()=>current,fetchImpl:()=>new Promise(resolve=>{release=resolve})})
    current=false;release({ok:true,json:async()=>result('ready',{quotes:[quote]})});await done
    assert.deepEqual(updates,[])
})
