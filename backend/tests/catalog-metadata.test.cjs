const {test}=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events')
test('catalog search returns upstream identities without reading or writing MySQL',async t=>{
 const db=require('../lib/db'),live=require('../lib/live-catalog');const originalPool=db.getPool,originalSearch=live.searchCards;let calls=0
 db.getPool=()=>{throw Error('search must not touch database')}
 live.searchCards=async options=>{calls++;assert.equal(options.q,'나오하');assert.equal(options.language,'ko');assert(options.signal instanceof AbortSignal);return {cards:[{id:'pokemon-korea:ko:BS2023002004',name:'나오하',image:'/api/cards/catalog/remote/x/image'}],partial:false,hasMore:false}}
 delete require.cache[require.resolve('../routes/catalog')];let router
 try{router=require('../routes/catalog')}finally{db.getPool=originalPool;live.searchCards=originalSearch}
 const res=new EventEmitter();let body;res.set=()=>res;res.json=x=>{body=x}
 await router.stack.find(l=>l.route?.path==='/').route.stack[0].handle({query:{q:'나오하',language:'ko'}},res,error=>{throw error})
 assert.equal(calls,1);assert.equal(body.cards[0].id,'pokemon-korea:ko:BS2023002004');assert.equal(body.partial,false)
})
