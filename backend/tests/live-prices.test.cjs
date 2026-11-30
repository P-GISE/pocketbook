const {test}=require('node:test')
const assert=require('node:assert/strict')
const http=require('node:http')
const express=require('express')

test('verified indexed Korean cards report unsupported prices without an upstream request',async t=>{
    const key='pokemon-korea:ko:BS2023002004'
    t.mock.method(require('../lib/compact-photo-index'),'getCompactImage',id=>id===key?{hash:'a'.repeat(64)}:null)
    const catalog=require('../lib/live-catalog')
    const remote=t.mock.method(catalog,'getRemoteCard',async key=>{catalog.parseKey(key);throw Object.assign(Error('Unknown card'),{status:404})})
    delete require.cache[require.resolve('../routes/catalog')]
    const app=express();app.use('/catalog',require('../routes/catalog'))
    const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve))
    t.after(()=>new Promise(resolve=>server.close(resolve)))
    const get=async id=>{const response=await fetch(`http://127.0.0.1:${server.address().port}/catalog/remote/${encodeURIComponent(id)}/prices`);return {status:response.status,body:await response.json()}}
    const found=await get(key)
    assert.equal(found.status,200);assert.equal(found.body.status,'unsupported_source')
    assert.deepEqual(found.body.prices,[]);assert.equal(found.body.checkedAt,null);assert.equal(remote.mock.callCount(),0)
    assert.equal((await get('pokemon-korea:ko:BS9999999999')).status,404)
    assert.equal((await get('pokemon-korea:ko:not-a-valid-id')).status,400)
    assert.equal(remote.mock.callCount(),2)
})

test('live price routes preserve quote provenance, report cache truthfully, refresh and distinguish absent/unsupported prices without DB writes',async t=>{
    t.mock.method(require('../lib/db'),'getPool',()=>{throw Error('Price route must not access DB')})
    let requests=0,amount=12.5,offline=false,now=Date.now()
    t.mock.method(Date,'now',()=>now)
    t.mock.method(globalThis,'fetch',async url=>{
        requests++
        if(offline)throw Error('offline')
        const parsed=new URL(url),language=parsed.pathname.split('/')[2],id=parsed.pathname.split('/').pop()
        return new Response(JSON.stringify({id,name:language==='ja'?'ピカチュウ':'Pikachu',localId:'4',set:{id:id.slice(0,-2),serie:{id:'base'}},pricing:id==='empty-4'?{}:{cardmarket:{updated:'2026-11-03T10:30:56Z',unit:'EUR',idProduct:273699,trend:amount},tcgplayer:{updated:'2026-11-03T11:00:00Z',unit:'USD',holofoil:{marketPrice:25}}}}),{headers:{'content-type':'application/json'}})
    })
    t.mock.method(require('../lib/korean-live-provider'),'getKorean',async id=>{
        if(id!=='BS2023002004')throw Object.assign(Error('Unknown card'),{status:404})
        return {id,name:'나오하',localId:'004',set:{id:'svAM'}}
    })
    delete require.cache[require.resolve('../lib/live-catalog')]
    delete require.cache[require.resolve('../routes/catalog')]
    const app=express();app.use('/catalog',require('../routes/catalog'))
    const server=app.listen(0,'127.0.0.1')
    await new Promise(resolve=>server.once('listening',resolve))
    t.after(()=>new Promise(resolve=>server.close(resolve)))
    const get=(id,refresh=false)=>new Promise((resolve,reject)=>http.get(`http://127.0.0.1:${server.address().port}/catalog/remote/${encodeURIComponent(id)}/prices${refresh?'?refresh=1':''}`,res=>{let body='';res.on('data',chunk=>body+=chunk);res.on('end',()=>resolve({status:res.statusCode,body:JSON.parse(body)}))}).on('error',reject))
    const first=(await get('tcgdex:en:price-4')).body
    assert.equal(first.status,'live');assert.equal(first.cached,false)
    assert.equal(first.prices[0].currency,'EUR');assert.equal(first.prices[0].variant,'unspecified')
    assert.equal(first.prices[0].observedAt,'2026-11-03T10:30:56.000Z')
    assert.match(first.prices[0].purchaseUrl,/idProduct=273699$/)
    assert.equal(first.prices[1].currency,'USD');assert.equal(first.prices[1].amount,25);assert.equal(first.prices[1].variant,'holofoil')
    assert.equal(first.prices[1].purchaseUrl,null)
    const second=(await get('tcgdex:en:price-4')).body
    assert.equal(second.cached,true);assert.equal(second.checkedAt,first.checkedAt);assert.equal(requests,1)
    now+=1000;amount=19
    const fresh=(await get('tcgdex:en:price-4',true)).body
    assert.equal(fresh.cached,false);assert.equal(fresh.prices[0].amount,19);assert.equal(requests,2)
    assert.notEqual(fresh.checkedAt,first.checkedAt)
    now+=45001
    assert.equal((await get('tcgdex:en:price-4')).body.cached,false);assert.equal(requests,3)
    offline=true
    assert.equal((await get('tcgdex:en:price-4',true)).status,502)
    assert.equal((await get('tcgdex:en:price-4')).body.prices[0].amount,19)
    offline=false
    const jp=(await get('tcgdex:ja:price-4')).body
    assert.equal(jp.status,'live');assert.equal(jp.prices[0].currency,'EUR')
    const empty=(await get('tcgdex:en:empty-4')).body
    assert.equal(empty.status,'no_data');assert.equal(empty.lastSuccessAt,null)
    const ko=(await get('pokemon-korea:ko:BS2023002004')).body
    assert.equal(ko.status,'unsupported_source');assert.equal(ko.lastSuccessAt,null);assert.deepEqual(ko.prices,[])
    assert.equal((await get('pokemon-korea:ko:BS9999999999')).status,404)
    const card=await require('../lib/live-catalog').getRemoteCard('tcgdex:en:price-4')
    assert.equal(card.id,'tcgdex:en:price-4');assert.equal(card.value,undefined)
})
