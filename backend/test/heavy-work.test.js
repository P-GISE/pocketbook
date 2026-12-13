const {test}=require('node:test')
const assert=require('node:assert/strict')
const {acquireHeavyWork,withHeavyWork}=require('../lib/heavy-work')
test('recognition and collection share one slot until native work settles',async()=>{
 let entered,finish
 const started=new Promise(resolve=>entered=resolve)
 const operation=withHeavyWork(async()=>{entered();await new Promise(resolve=>finish=resolve)})
 const first=operation({},{});await started
 assert.equal(acquireHeavyWork(),null)
 let status
 const response={status(value){status=value;return this},set(){return this},json(){}}
 await operation({},response);assert.equal(status,503)
 finish();await first
 const release=acquireHeavyWork();assert.equal(typeof release,'function');release();release()
})
test('failed recognition releases shared memory admission',async()=>{
 await assert.rejects(withHeavyWork(async()=>{throw Error('failed')})({},{}),/failed/)
 const release=acquireHeavyWork();assert.equal(typeof release,'function');release()
})
