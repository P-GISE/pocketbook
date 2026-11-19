const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')

const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done});return {promise,resolve}}

function fixture(rows=[['116','Seel'],['117','Kyogre']],{listFetch}={}){
 let now=1000
 const calls=[],requests=[],module={exports:{}},html=items=>items.map(([number,name])=>`<td><a href="/cards/MEP/${number}">${number}</a></td><td><a href="/cards/MEP/${number}">${name}</a></td>`).join('')
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../lib/english-promos.js'),'utf8'),{
  module,exports:module.exports,Date:{now:()=>now},
  require:name=>{assert.equal(name,'./upstream');return {fetchBounded:async(url,options)=>{calls.push(url);requests.push(options);return {bytes:Buffer.from(html(url.includes('/cards/MEP?')?(listFetch?await listFetch():rows):url.includes('q=Seel')?[['116','Seel']]:[['118','Pineco']]))}}}}
 })
 return {...module.exports,calls,requests,advance:ms=>{now+=ms}}
}

test('fresh cached promo lookup is exact, bounded and never starts a request',async()=>{
 const promos=fixture()
 assert.equal(typeof promos.getFreshCachedPromos,'function')
 assert.equal(promos.getFreshCachedPromos('Seel').length,0);assert.equal(promos.calls.length,0)
 await promos.preloadPromos()
 assert.equal(promos.getFreshCachedPromos('seel')[0].id,'mep-116')
 for(const title of ['Seel ex','See','Pineco','ニャオハ',null,undefined,12345])assert.equal(promos.getFreshCachedPromos(title).length,0)
 assert.equal(promos.calls.length,1)
 promos.advance(600001)
 assert.equal(promos.getFreshCachedPromos('Seel').length,0);assert.equal(promos.calls.length,1)
})

test('a fresh cached miss and an expired cache still use existing live promo search',async()=>{
 for(const expired of [false,true]){
  const promos=fixture();await promos.preloadPromos();if(expired)promos.advance(600001)
  const name=expired?'Seel':'Pineco'
  assert.equal(promos.getFreshCachedPromos(name).length,0)
  const result=await promos.searchPromos(name,null)
  assert.equal(result[0].id,expired?'mep-116':'mep-118');assert.equal(promos.calls.length,2)
  assert.ok(promos.calls[1].endsWith('/cards?q='+name+'&display=list'))
 }
})

test('too many cached exact matches remain ambiguous without changing live-search semantics',async()=>{
 const promos=fixture(Array.from({length:5},(_,i)=>[String(100+i),'Seel']))
 await promos.preloadPromos()
 assert.equal(promos.getFreshCachedPromos('Seel').length,0)
 assert.equal((await promos.searchPromos('Seel',null)).length,0)
 assert.equal(promos.calls.length,1)
})

test('startup and expired-list refreshes are singleflight while fresh preloads do no network work',async()=>{
 let pending=deferred()
 const promos=fixture(undefined,{listFetch:()=>pending.promise})
 for(const number of ['116','119']){
  const before=promos.calls.length,loads=Array.from({length:3},()=>promos.preloadPromos())
  try{assert.equal(promos.calls.length,before+1)}finally{pending.resolve([[number,'Seel']]);await Promise.allSettled(loads)}
  assert.equal(promos.getFreshCachedPromos('Seel')[0].id,'mep-'+number)
  await Promise.all([promos.preloadPromos(),promos.preloadPromos()])
  assert.equal(promos.calls.length,before+1)
  promos.advance(600001);pending=deferred()
 }
 assert.ok(promos.requests.every(options=>options.signal===undefined&&options.timeoutMs===4500))
})

test('failed and empty refreshes never revive stale rows and permit a later retry',async()=>{
 for(const failure of ['throw','empty']){
  let mode='success'
  const promos=fixture(undefined,{listFetch:async()=>{
   if(mode==='throw')throw Error('publisher unavailable')
   return mode==='empty'?[]:[[mode==='replacement'?'119':'116','Seel']]
  }})
  await promos.preloadPromos();promos.advance(600001);mode=failure
  await promos.preloadPromos().catch(()=>{})
  assert.equal(promos.getFreshCachedPromos('Seel').length,0)
  mode='replacement';await promos.preloadPromos()
  assert.equal(promos.getFreshCachedPromos('Seel')[0].id,'mep-119')
  assert.equal(promos.calls.length,3)
 }
})
