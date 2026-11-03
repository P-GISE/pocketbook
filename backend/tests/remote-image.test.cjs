const {test}=require('node:test'),assert=require('node:assert/strict'),express=require('express')
async function fixture(t,cacheHit){
 const live=require('../lib/live-catalog'),refs=require('../lib/reference-cache');let active=0,peak=0,fetches=0
 const bytes=Buffer.from('fixture-image')
 t.mock.method(refs,'getCachedImage',async()=>cacheHit?{bytes,mime:'image/png',hash:'known'}:null)
 t.mock.method(live,'getRemoteCard',async key=>{if(cacheHit)throw Error('warm image must not call upstream');active++;peak=Math.max(peak,active);fetches++;await new Promise(r=>setTimeout(r,10));return {id:key}})
 t.mock.method(refs,'downloadReference',async()=>{active--;return {bytes,mime:'image/png'}})
 delete require.cache[require.resolve('../routes/catalog')];const router=require('../routes/catalog'),app=express();app.use('/api/cards/catalog',router);const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.on('listening',r));t.after(async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));delete require.cache[require.resolve('../routes/catalog')]})
 return {url:'http://127.0.0.1:'+server.address().port+'/api/cards/catalog/remote/',bytes,state:()=>({peak,fetches})}
}
test('warm reference images survive an upstream outage without re-fetching metadata',async t=>{const f=await fixture(t,true);const r=await fetch(f.url+encodeURIComponent('tcgdex:en:base1-1')+'/image');assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),f.bytes);assert.equal(f.state().fetches,0)})
test('eight cold grid image requests are bounded and do not fail with upstream capacity errors',async t=>{const f=await fixture(t,false);const responses=await Promise.all(Array.from({length:8},(_,i)=>fetch(f.url+encodeURIComponent('tcgdex:en:base1-'+(i+1))+'/image')));for(const r of responses){assert.equal(r.status,200);await r.arrayBuffer()}assert.equal(f.state().fetches,8);assert.equal(f.state().peak,1)})
