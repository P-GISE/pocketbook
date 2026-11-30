const test=require('node:test'),assert=require('node:assert/strict')
const api=require('../lib/f2f-cash-reference')
const approved=require('../lib/f2f-native-literal-approved.json')
const prior=[...require('../lib/f2f-cash-reference-map.json'),...require('../lib/f2f-literal-plain-approved.json')]
const clone=x=>JSON.parse(JSON.stringify(x)),now=Date.parse('2026-11-30T05:36:31Z')
function documents(r){
 const proof=r.nativeLiteralProof
 return new Map([[r.sourceProductId,{pageSha256:proof.sourcePageSha256,url:proof.sourcePageURL,payloadSha256:'a'.repeat(64),product:{title:r.title,handle:r.handle,Language:'English',General_Card_Language:proof.sourceGeneralCardLanguage,product_type:'Singles','Game Type':proof.sourceGameType,Set:r.setName,'Card Name':r.cardName,'Collector Number':r.collectorNumber,Finish:r.finish,Rarity:r.rarity,Edition:[],publishedF2FSell:1,General_PreOrder_Availability:'Available',...proof.sourcePhysicalFields,variants:[{...clone(proof.sourceVariant),sellPrice:'12.34'}]}}]])
}
test('finite 596 native literal references are valid and preserve every prior reference',()=>{
 assert.equal(approved.length,596);assert.equal(new Set(approved.map(r=>r.catalogKey)).size,437)
 for(const r of approved)assert.equal(api.validReference(r),true,r.sourceVariantId)
 for(const r of prior)assert.equal(api.validReference(r),true)
 assert.equal(approved.some(r=>prior.some(p=>p.sourceVariantId===r.sourceVariantId||p.sourceProductId===r.sourceProductId)),false)
})
test('every approval field is bound and native/catalog authority cannot be changed',()=>{
 for(const field of Object.keys(approved[0])){
  const r=clone(approved[0]);r[field]=null;assert.equal(api.validReference(r),false,field)
 }
 for(const mutate of [p=>p.priorCatalogProjection.printedTotal='999',p=>p.nativeVariantEntries[0].stampLiteral='staff',p=>p.nativeVariantEntries.push(clone(p.nativeVariantEntries[0])),p=>p.nativeVariantEntries[0].propertyKeys.push('unknown'),p=>p.primaryCardSha256='0'.repeat(64),p=>p.sourceLanguage='Japanese']){
  const r=clone(approved[0]);mutate(r.nativeLiteralProof);assert.equal(api.validReference(r),false)
 }
 for(const code of ['h+1st-edition','shadowless','stamp']){const r=clone(approved[0]);r.nativeLiteralProof.priorCatalogProjection.variantCodes.push(code);assert.equal(api.validReference(r),false)}
})
test('fresh cash amount is computed for all approved sources and strict live identities reject drift',()=>{
 for(const r of approved){const result=api.buildCashRows(documents(r),[r],now);assert.equal(result.rows[0].amount_minor,1234);assert.equal(result.rows[0].observed_at,new Date(now).toISOString())}
 const r=approved[0]
 for(const [field,value] of [['Language','Japanese'],['General_Card_Language','French'],['PKM_Foil_Option','Ultra'],['Edition',['First Edition']],['title',r.title+' stamp'],['size','Jumbo'],['Collector Number','999/999']]){
  const docs=documents(r);docs.get(r.sourceProductId).product[field]=value;assert.throws(()=>api.buildCashRows(docs,[r],now),undefined,field)
 }
 for(const mutate of [p=>p.variants[0].selectedOptions=[{name:'Condition',value:'LP'}],p=>p.variants[0].sellPrice='-1',p=>p.variants.push(clone(p.variants[0])),p=>p.variants[0].sku='stamp']){
  const docs=documents(r);mutate(docs.get(r.sourceProductId).product);assert.throws(()=>api.buildCashRows(docs,[r],now))
 }
 const zero=documents(r);zero.get(r.sourceProductId).product.variants[0].sellPrice='0';assert.equal(api.buildCashRows(zero,[r],now).withdrawn,1)
})
test('persisted native authority is required and stale observations remain hidden',async()=>{
 const r=approved[0],row=api.buildCashRows(documents(r),[r],now).rows[0]
 async function read(value,time=now){return api.cashReferences({key:r.catalogKey,country:'CA',grade:'raw'},{enabled:true,now:time,pool:{execute:async()=>[[value]]}})}
 assert.equal((await read(row)).length,1)
 for(const mutate of [p=>delete p.nativeLiteralApprovalHash,p=>p.canonicalVariantCodeProof=['unknown'],p=>p.printedTotal='999',p=>p.nativeSnapshotSha='0'.repeat(64)]){const changed=clone(row);mutate(changed.identity_proof);assert.equal((await read(changed)).length,0)}
 assert.equal((await read(row,now+49*3600000)).length,0)
})
test('cached empty rarity arrays compare by value and both vendor language fields stay bound',()=>{
 const r=approved.find(r=>Array.isArray(r.rarity));assert(r)
 const docs=documents(r);docs.get(r.sourceProductId).product.Rarity=clone(r.rarity)
 assert.equal(api.buildCashRows(docs,[r],now).rows.length,1)
 for(const rarity of [['Rare'],null,'']){docs.get(r.sourceProductId).product.Rarity=rarity;assert.throws(()=>api.buildCashRows(docs,[r],now))}
 const missing=documents(approved[0]);delete missing.get(approved[0].sourceProductId).product.General_Card_Language
 assert.throws(()=>api.buildCashRows(missing,[approved[0]],now))
})
test('unproved Cosmo physical listings are excluded from the plain approval scope',()=>{
 const held=['51730904449396','51730906218868','51730906284404','51730907332980','51730908086644']
 assert.equal(approved.some(r=>held.includes(r.sourceVariantId.split('/').at(-1))),false)
 const r=approved[0]
 for(const caption of ['Cosmo Holo','Cracked Ice','Galaxy','Sequin','Crosshatch','Target Exclusive']){
  const docs=documents(r);docs.get(r.sourceProductId).product.title=r.cardName+' - '+caption+' - '+r.title.slice(r.cardName.length+3)
  assert.throws(()=>api.buildCashRows(docs,[r],now))
  const imageDocs=documents(r);imageDocs.get(r.sourceProductId).product.variants[0].image={altText:caption}
  assert.throws(()=>api.buildCashRows(imageDocs,[r],now))
 }
})
