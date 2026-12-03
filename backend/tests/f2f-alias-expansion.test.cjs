const {test}=require('node:test'),assert=require('node:assert/strict')
const mod=require('../lib/f2f-cash-reference'),items=require('./fixtures/f2f-alias-provisional.json'),docs=require('./fixtures/f2f-alias-documents.json'),base=require('../lib/f2f-cash-reference-map.json')
const literal=items.filter(r=>r.catalogKey==='tcgdex:en:bw7-107')
test('per-card typed normal/reverse pair accepts only reviewed apostrophe difference',()=>{
 assert.equal(literal.length,2)
 for(const r of literal)assert.equal(mod.validReference(r),true)
 const out=mod.buildCashRows(new Map(Object.entries(docs)),literal,Date.parse('2026-11-29T10:29:00Z'))
 assert.equal(out.rows.length,2);assert.deepEqual(out.rows.map(r=>r.finish).sort(),['n','r'])
 for(const row of out.rows){assert.equal(row.buying_quantity,null);assert.equal(row.payout_basis.notFirmBid,true);assert.equal(row.payout_basis.notGrade10,true)}
})
test('all existing frozen references retain validation',()=>{for(const r of base)assert.equal(mod.validReference(r),true)})
test('apostrophe authorization does not allow species, GX suffix, accent, whitespace punctuation or missing evidence',()=>{
 const ref=literal[0]
 for(const patch of [{canonicalName:'Charizard'},{canonicalName:ref.canonicalName+' EX'},{canonicalName:ref.canonicalName.replace('a','á')},{nameNormalizationProof:null},{candidateVersion:'unapproved'}]){
  assert.equal(mod.validReference({...ref,...patch}),false)
 }
})
test('same-day source row uses same narrow apostrophe normalization for card name and title',()=>{
 const r=literal[0],d=structuredClone(docs)
 d[r.sourceProductId].product['Card Name']=r.canonicalName
 d[r.sourceProductId].product.title=r.title.replaceAll("'",'’')
 assert.equal(mod.buildCashRows(new Map(Object.entries(d)),[r]).rows.length,1)
 d[r.sourceProductId].product['Card Name']='Charizard'
 assert.throws(()=>mod.buildCashRows(new Map(Object.entries(d)),[r]),/identity|language|printing/i)
})
test('published normal default alone is not physical evidence and cannot approve inferred reverse',()=>{
 const d=items.find(r=>r.catalogKey==='tcgdex:en:sm11-202')
 assert.equal(mod.validReference(d),false)
 const inferred={...d,finish:'Reverse Holo',finishCode:'r',canonicalVariantCodeProof:['n','r'],nameNormalizationProof:{...d.nameNormalizationProof,physicalEvidenceVerified:true,finishType:'reverse'}}
 assert.equal(mod.validReference(inferred),false)
})
test('three independently image-and-vendor-label verified non-holo entries join the typed pair',()=>{
 const verified=require('../lib/f2f-apostrophe-approved.json')
 assert.equal(verified.length,5)
 for(const r of verified)assert.equal(mod.validReference(r),true,r.catalogKey)
 const rows=mod.buildCashRows(new Map(Object.entries(docs)),verified).rows
 assert.equal(rows.length,5)
 for(const row of rows)assert.equal(row.identity_proof.candidateVersion,verified[0].candidateVersion)
})

test('daily collector projects physical finish labels and rebuilds all five approved additions',async()=>{
 const verified=require('../lib/f2f-apostrophe-approved.json'),hits=verified.map(r=>({_id:r.sourceProductId,_source:docs[r.sourceProductId].product}))
 const page={timed_out:false,_shards:{failed:0},hits:{total:{value:hits.length,relation:'eq'},hits},searchParams:{index:'shopify_products_1_en',body:{size:96,from:0,query:{bool:{must:[{term:{'collections.case_insensitive_keyword':'gid://shopify/collection/616194015604'}},{term:{'publishedF2FSell.case_insensitive_keyword':'1'}}],filter:[{range:{'variants.sellPrice':{gte:'0.01'}}}]}}}}}
 let calls=0
 const collected=await mod.collectReferences(verified,{sleep:async()=>{},fetchBounded:async()=>{calls++;return {bytes:Buffer.from(JSON.stringify(page))}}})
 assert.equal(calls,1)
 assert.equal(mod.buildCashRows(collected,verified).rows.length,5)
 const broken=new Map(collected),r=verified[0],changed=structuredClone(broken.get(r.sourceProductId))
 changed.product.PKM_Foil_Option='Holo';broken.set(r.sourceProductId,changed)
 assert.throws(()=>mod.buildCashRows(broken,verified),/physical finish/)
})
test('new version read requires approved normalization provenance and keeps CA raw scopes',async()=>{
 const verified=require('../lib/f2f-apostrophe-approved.json'),r=verified[0],now=100000
 const row=mod.buildCashRows(new Map(Object.entries(docs)),[r],now).rows[0]
 const p={key:r.catalogKey,country:'CA',grade:'raw'},pool={execute:async()=>[[row]]}
 assert.equal((await mod.cashReferences(p,{enabled:true,pool,now})).length,1)
 for(const patch of [{country:'KR'},{grade:'psa-10'}])assert.deepEqual(await mod.cashReferences({...p,...patch},{enabled:true,pool,now}),[])
 row.identity_proof.nameNormalizationProofHash='invalid'
 assert.deepEqual(await mod.cashReferences(p,{enabled:true,pool,now}),[])
})
test('left apostrophe, other foil, jumbo/stamp or absent Non-Holo evidence never gains alias eligibility',()=>{
 const verified=require('../lib/f2f-apostrophe-approved.json'),r=verified.find(x=>x.catalogKey==='tcgdex:en:sm11-202')
 for(const patch of [{physicalEvidenceVerified:false},{size:'jumbo'},{stamp:'1st-edition'},{vendorImageEvidenceSha256:null},{printedNumberVisuallyVerified:'235/236'}])
  assert.equal(mod.validReference({...r,nameNormalizationProof:{...r.nameNormalizationProof,...patch}}),false)
 const changed=structuredClone(docs)
 changed[r.sourceProductId].product['Card Name']=r.cardName.replaceAll("'",'‘')
 assert.throws(()=>mod.buildCashRows(new Map(Object.entries(changed)),[r]),/identity|printing/)
})
