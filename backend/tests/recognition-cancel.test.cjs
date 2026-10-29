const {test}=require('node:test')
const assert=require('node:assert/strict')
const descriptorCache=require('../lib/recognition-cache')
const {query}=require('../lib/request-abort')
const {readCardText,closeOcr}=require('../lib/card-ocr')
const sharp=require('sharp')

test('cancelling an in-flight SQL query destroys its connection',async()=>{
    let started,destroyed=0,released=0
    const ready=new Promise(resolve=>{started=resolve})
    const pool={getConnection:async()=>({query(){started();return new Promise(()=>{})},destroy(){destroyed++},release(){released++}})}
    const controller=new AbortController(),pending=query(pool,'SELECT slow',[],controller.signal)
    await ready;controller.abort()
    await assert.rejects(pending,{name:'AbortError'})
    assert.equal(destroyed,1);assert.equal(released,1)
})

test('one cancelled cache reader does not cancel another, but the last one stops the refresh',async()=>{
    const loads=[]
    const cache=descriptorCache(signal=>new Promise((resolve,reject)=>{
        loads.push({signal,resolve});signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
    }))
    const a=new AbortController(),b=new AbortController()
    const first=cache(a.signal),second=cache(b.signal)
    a.abort();await assert.rejects(first,{name:'AbortError'})
    assert.equal(loads[0].signal.aborted,false)
    loads[0].resolve(['shared']);assert.deepEqual(await second,['shared'])
    const cancelledCache=descriptorCache(signal=>new Promise((resolve,reject)=>{
        loads.push({signal,resolve});signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
    }))
    const c=new AbortController(),last=cancelledCache(c.signal)
    c.abort();await assert.rejects(last,{name:'AbortError'})
    assert.equal(loads[1].signal.aborted,true)
    const retry=cancelledCache();loads[2].resolve(['retry'])
    assert.deepEqual(await retry,['retry'])
})

test('cancelled queued and active OCR jobs release the worker for the next request',async()=>{
    const image=await sharp(Buffer.from('<svg width="900" height="1260"><rect width="900" height="1260" fill="white"/><text x="60" y="100" font-size="55">Charizard 120 HP</text><text x="700" y="1200" font-size="35">4/102</text></svg>')).png().toBuffer()
    try{
        const first=readCardText(image),queuedController=new AbortController()
        const queued=readCardText(image,{signal:queuedController.signal})
        queuedController.abort();await assert.rejects(queued,{name:'AbortError'})
        assert.match((await first).title,/Charizard/)
        const activeController=new AbortController()
        const active=readCardText(image,{signal:activeController.signal})
        const timer=setTimeout(()=>activeController.abort(),30)
        try{await assert.rejects(active,{name:'AbortError'})}finally{clearTimeout(timer)}
        assert.match((await readCardText(image)).title,/Charizard/)
    }finally{await closeOcr()}
})
