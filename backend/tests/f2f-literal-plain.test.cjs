const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module')
const api=require('../lib/f2f-cash-reference'),approved=require('../lib/f2f-literal-plain-approved.json'),fixtures=require('./fixtures/f2f-literal-plain-fixture.json')
const items=Object.values(fixtures),docs=()=>new Map(items.map(x=>[x.reference.sourceProductId,structuredClone(x.observation)])),now=Date.parse('2026-11-30T05:36:31.394Z')
function isolated(rows){const file=path.resolve(__dirname,'../lib/f2f-cash-reference.js'),m=new Module(file,module);m.filename=file;m.paths=module.paths;const normal=m.require.bind(m);m.require=id=>id==='./f2f-literal-plain-approved.json'?rows:normal(id);m._compile(fs.readFileSync(file,'utf8'),file);return m.exports}
test('new honest finite version authorizes exactly211 plain products and174 new keys',()=>{
 assert.equal(approved.length,211);assert.equal(new Set(approved.map(r=>r.catalogKey)).size,174)
 for(const r of approved){assert(api.validReference(r),r.catalogKey);assert.equal(r.editionAmbiguityReview,'literal-plain-cache-20261130T053631Z');assert(!r.gxManufacturerProof&&!r.printedAliasProof&&!r.nameNormalizationProof)}
})
test('real source cash remains dynamic for explicit normal holo reverse with bound approval hash',()=>{
 const observations=docs(),refs=items.map(x=>x.reference),built=api.buildCashRows(observations,refs,now)
 assert.equal(built.rows.length,3);assert.deepEqual(new Set(built.rows.map(r=>r.finish)),new Set(['n','h','r']))
 for(const row of built.rows)assert.match(row.identity_proof.literalPlainApprovalHash,/^[a-f0-9]{64}$/)
 const changed=docs(),first=items[0];changed.get(first.reference.sourceProductId).product.variants.find(v=>v.id===first.reference.sourceVariantId).sellPrice=12.34
 assert.equal(api.buildCashRows(changed,[first.reference],now).rows[0].amount_minor,1234)
})
test('finite ID tuple native flags and proof hash cannot mutate or reuse old authority',()=>{
 const r=approved[0],mutations=[x=>x.sourceProductId+='9',x=>x.sourceVariantId+='9',x=>x.catalogKey='tcgdex:en:sm7-66',x=>x.printedNumber='999',x=>x.printedTotal='999',x=>x.language='French',x=>x.finish='Ultra',x=>x.title+=' Staff',x=>x.nativeSnapshotSha='0'.repeat(64),x=>x.candidateVersion='f0a6f1372a10a947a0a8439d0c33393289f1bdb80dc5342bdddd70d6d58e10ec',x=>x.editionAmbiguityReview='final-20261129T1100Z',x=>x.literalPlainProof.nativeVariantEntries[0].stampLiteral='STAFF',x=>x.literalPlainProof.nativeVariantEntries[0].size='jumbo',x=>x.literalPlainProof.nativeVariantEntries[0].propertyKeys.push('foil'),x=>x.literalPlainProof.sourcePhysicalFields.Edition=['First Edition'],x=>x.literalPlainProof.sourcePageSha256='0'.repeat(64)]
 for(const mutate of mutations){const candidate=structuredClone(r);mutate(candidate);assert.equal(api.validReference(candidate),false)}
})
test('actual source language edition availability physical flags variant and cash failures stay closed',()=>{
 const first=items[0],r=first.reference
 for(const patch of [p=>p.Language='French',p=>p.General_Card_Language='Japanese',p=>p.Edition=['First Edition'],p=>p.General_PreOrder_Availability='Unknown',p=>p.PKM_Foil_Option='Ultra',p=>p.Size='Jumbo',p=>p.Stamp='Staff',p=>p.variants.find(v=>v.id===r.sourceVariantId).sku+='-Staff',p=>p.variants.find(v=>v.id===r.sourceVariantId).selectedOptions=[{name:'Condition',value:'PL'}],p=>p.variants.find(v=>v.id===r.sourceVariantId).sellPrice=1.234]){
  const source=docs();patch(source.get(r.sourceProductId).product);assert.throws(()=>api.buildCashRows(source,[r],now))
 }
 const zero=docs();zero.get(r.sourceProductId).product.variants.find(v=>v.id===r.sourceVariantId).sellPrice=0;assert.equal(api.buildCashRows(zero,[r],now).withdrawn,1)
})
test('new cash getter binds exact approval hash and preserves country grade guards',async()=>{
 const r=items[0].reference,row=api.buildCashRows(docs(),[r],now).rows[0];let queries=0;const pool={execute:async()=>{queries++;return[[row]]}},params={key:r.catalogKey,country:'CA',grade:'raw'}
 assert.equal((await api.cashReferences(params,{enabled:true,pool,now})).length,1)
 const boundHash=row.identity_proof.literalPlainApprovalHash;row.identity_proof.canonicalVariantCodeProof.push('h+staff');assert.deepEqual(await api.cashReferences(params,{enabled:true,pool,now}),[]);row.identity_proof.canonicalVariantCodeProof.pop()
 row.identity_proof.literalPlainApprovalHash='0'.repeat(64);assert.deepEqual(await api.cashReferences(params,{enabled:true,pool,now}),[])
 row.identity_proof.literalPlainApprovalHash=boundHash;row.identity_proof.nativeSnapshotSha='0'.repeat(64);assert.deepEqual(await api.cashReferences(params,{enabled:true,pool,now}),[])
 const before=queries;for(const patch of [{country:'US'},{grade:'psa-10'}])assert.deepEqual(await api.cashReferences({...params,...patch},{enabled:true,pool,now}),[]);assert.equal(queries,before)
})
test('canonical manifest pin rejects any row mutation and outside ID, tolerates JSON key formatting',()=>{
 const mutated=structuredClone(approved);mutated[0].literalPlainProof.nativeVariantEntries[0].stampLiteral='Staff';assert.throws(()=>isolated(mutated),/frozen|approval/i)
 assert.throws(()=>isolated([...approved,{...approved[0],sourceVariantId:'gid://shopify/ProductVariant/999'}]),/frozen|approval/i)
 assert(isolated(JSON.parse(JSON.stringify(approved,null,4))).validReference(approved[0]))
})
test('actual collect projection retains only the new approved physical and NM tuple evidence',async()=>{
 const hits=items.map(x=>({_id:x.reference.sourceProductId,_source:x.observation.product})),page={timed_out:false,_shards:{failed:0},hits:{total:{value:hits.length,relation:'eq'},hits},searchParams:{index:'shopify_products_1_en',body:{size:96,from:0,query:{bool:{must:[{term:{'collections.case_insensitive_keyword':'gid://shopify/collection/616194015604'}},{term:{'publishedF2FSell.case_insensitive_keyword':'1'}}],filter:[{range:{'variants.sellPrice':{gte:'0.01'}}}]}}}}}
 const refs=items.map(x=>x.reference),collected=await api.collectReferences(refs,{sleep:async()=>{},fetchBounded:async()=>({bytes:Buffer.from(JSON.stringify(page))})})
 assert.equal(api.buildCashRows(collected,refs,now).rows.length,3)
})
