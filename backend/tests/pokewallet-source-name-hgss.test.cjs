const test=require('node:test')
const assert=require('node:assert/strict')
const api=require('../lib/pokewallet-reference')
const reviewed=require('../data/pokewallet-source-names.json')
const captured=require('./fixtures/pokewallet-source-name-hgss.json')
const fields=['key','name','language','setCode','setName','number','total','provider','providerProductId','sourceSha256']
const rows=matches=>matches.map(r=>[r.key,r.provider,r.providerProductId,r.finish]).sort()

for(const {proof,card,set,native,captureFile} of captured.fixtures)test('HGSS exact captured alias '+proof.key,()=>{
 assert.deepEqual(rows(api.matchIdentity(card,set,native)),rows(native))
 assert.deepEqual(api.reviewedSourceIds(proof.key,set,native),[card.id])
 assert.deepEqual(reviewed.find(p=>p.key===proof.key),proof)
 assert.equal(captured.captures.find(c=>c.file===captureFile).sha256,proof.captureSha256)
 for(const row of native)for(const field of fields)assert.equal(row[field],proof[field])
 assert.deepEqual([...proof.finishes].sort(),native.map(n=>n.finish).sort())
 assert.equal(card.card_info.card_number,proof.number+'/'+proof.total)
 assert.equal(api.providerId(card,'TCGplayer'),proof.providerProductId)
 assert.equal(card.card_info.set_code,proof.originSetCode)
 assert.equal(String(card.card_info.set_id),proof.originSet)
 assert.equal(card.card_info.set_name,proof.setName)
 assert.deepEqual(api.normalizeQuotes(card,api.matchIdentity(card,set,native)),[])
})

test('HGSS exact alias rejects cross-printing mutations and ambiguous provider ownership',()=>{
 for(const {proof,card,set,native} of captured.fixtures){
  for(const patch of [{name:proof.sourceName+' Staff'},{name:proof.sourceName+' 1st Edition'},
   {clean_name:proof.sourceCleanName+' Other'},{card_number:proof.number},{card_number:proof.number+'/999'},
   {card_number:'999/'+proof.total},{set_code:'other'},{set_id:'999'},{set_name:'Other'},
   {language:'ja'},{language:'ko'},{product_type:'sealed'},{variants:[]},{variants:['1st Edition']},
   {variants:['Unlimited']},{variants:['Cosmos Holofoil']}])
   assert.deepEqual(api.matchIdentity({...card,card_info:{...card.card_info,...patch}},set,native),[],proof.key+JSON.stringify(patch))
  assert.deepEqual(api.matchIdentity({...card,id:card.id+'x'},set,native),[])
  assert.deepEqual(api.matchIdentity(card,set,[...native,{...native[0],key:'tcgdex:en:other'}]),[])
  for(const patch of [{sourceSha256:'0'.repeat(64)},{name:'Other'},{setCode:'other'},{providerProductId:'999'}])
   assert.deepEqual(api.matchIdentity(card,set,native.map(n=>({...n,...patch}))),[])
 }
})

test('HGSS bounded cohort retains unverified LEGEND halves and Deoxys formes as held',()=>{
 assert.equal(captured.fixtures.length,14)
 assert.equal(captured.held.length,13)
 for(const entry of captured.held)for(const card of entry.cards)
  assert.deepEqual(api.matchIdentity(card,entry.sourceSet,entry.native),[],entry.key)
})
