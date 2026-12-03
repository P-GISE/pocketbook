const test=require('node:test')
const assert=require('node:assert/strict')
const api=require('../lib/pokewallet-reference')
const reviewed=require('../data/pokewallet-source-names.json')
const captured=require('./fixtures/pokewallet-source-name-expansion.json')
const original=require('./fixtures/pokewallet-source-names.json')
const fields=['key','name','language','setCode','setName','number','total','provider','providerProductId','sourceSha256']
const originalKeys=new Set(original.fixtures.map(f=>f.native[0].key))
const rows=matches=>matches.map(r=>[r.key,r.provider,r.providerProductId,r.finish])

for(const {card,set,native} of captured.fixtures)test('reviewed metadata maps exact printing '+native[0].key,()=>{
 assert.deepEqual(rows(api.matchIdentity(card,set,native)),rows(native))
 assert.deepEqual(api.reviewedSourceIds(native[0].key,set,native),[card.id])
 for(const row of native){
  const link={catalog_key:row.key,source_product_id:card.id,provider:row.provider,provider_product_id:row.providerProductId,finish:row.finish,identity_proof:{native:row,originSet:set.set_id}}
  assert.equal(api.identityConflict(card,set,link),false)
 }
})

test('finite expansion binds each proof to captured exact names, native fields, finishes and source hashes',()=>{
 assert.equal(captured.primarySha256,'19fea2288c49ac98b1745c43cf788beeab457c94c92012fc0a452ec0f947c008')
 assert.equal(captured.registrySha256,'ac575456c0816fc65b6f344e77aaca46f470e5f66d1ce8bf1a32e6ade76b35e2')
 assert.equal(captured.fixtures.length,44)
 const expansion=reviewed.filter(p=>!originalKeys.has(p.key)&&p.originSet==='24831')
 assert.equal(expansion.length,44)
 assert.equal(new Set(expansion.map(p=>p.key)).size,44)
 const clean=s=>s.replace(/&/g,'and').replace(/['’]/g,'').replace(/[-/]/g,' ').replace(/\s+/g,' ').trim()
 for(const {proof,card,set,native,captureFile} of captured.fixtures){
  assert.deepEqual(expansion.find(p=>p.key===proof.key),proof)
  assert.equal(proof.captureSha256,captured.captures.find(c=>c.file===captureFile).sha256)
  assert.equal(proof.originSet,'24831')
  assert.equal(proof.originSet,String(set.set_id))
  assert.equal(proof.originSetCode,set.set_code)
  assert.equal(proof.sourceProductId,card.id)
  assert.equal(proof.sourceName,card.card_info.name)
  assert.equal(proof.sourceCleanName,card.card_info.clean_name)
  assert.equal(proof.sourceCleanName,clean(proof.sourceName))
  assert(proof.sourceName===proof.name||proof.sourceName===proof.name+' - '+proof.number+'/'+proof.total)
  assert.equal(card.card_info.card_number,proof.number+'/'+proof.total)
  assert.equal(card.card_info.product_type,'card')
  assert.equal(card.card_info.set_name,proof.setName)
  assert.equal(card.card_info.set_code,proof.originSetCode)
  assert.equal(String(card.card_info.set_id),proof.originSet)
  assert(card.card_info.variants.every(v=>['Normal','Holofoil','Reverse Holofoil'].includes(v)))
  assert.deepEqual(proof.finishes,native.map(r=>r.finish))
  for(const row of native){
   for(const field of fields)assert.equal(proof[field],row[field],proof.key+':'+field)
   assert(card.card_info.variants.includes({n:'Normal',h:'Holofoil',r:'Reverse Holofoil'}[row.finish]))
  }
 }
})

test('reviewed expansion cannot approve changed names, Staff, IDs, language, denominator or finish',()=>{
 for(const {card,set,native} of captured.fixtures){
  const info=card.card_info
  const invalidCards=[
   {...card,id:card.id+'x'},
   {...card,tcgplayer:{...card.tcgplayer,url:'https://www.tcgplayer.com/product/999999999'}},
   ...[{name:info.name+' (Staff)'},{name:info.name+' (1st Edition)'},{name:info.name+' Full Art'},{name:info.name+' Left'},
    {clean_name:info.clean_name+' Staff'},{card_number:native[0].number},{card_number:native[0].number+'/999'},
    {card_number:'999/'+native[0].total},{set_id:'999'},{set_code:'other'},{set_name:'Other'},
    {language:'ja'},{language:'ko'},{language:'unknown'},{product_type:'sealed'},{variants:[]},{variants:['Staff']},
    {variants:['1st Edition']},{variants:['Unlimited']},{variants:['Cosmos Holofoil']}].map(patch=>({...card,card_info:{...info,...patch}}))
  ]
  for(const bad of invalidCards)assert.deepEqual(api.matchIdentity(bad,set,native),[],native[0].key+' '+JSON.stringify(bad.card_info))
  for(const patch of [{key:'tcgdex:en:unreviewed'},{name:'Other'},{language:'ja'},{setCode:'other'},{setName:'Other'},
   {number:'999'},{total:'999'},{providerProductId:'999999999'},{sourceSha256:'0'.repeat(64)},{finish:'unreviewed'}])
   assert.deepEqual(api.matchIdentity(card,set,native.map(r=>({...r,...patch}))),[],native[0].key+' '+JSON.stringify(patch))
  for(const patch of [{language:'jap'},{set_id:'999'},{set_code:'other'},{name:'Other'}])
   assert.deepEqual(api.matchIdentity(card,{...set,...patch},native),[],JSON.stringify(patch))
  assert.deepEqual(api.matchIdentity(card,set,[...native,{...native[0],key:'tcgdex:en:ambiguous-owner'}]),[])
 }
})

test('metadata-only fixtures do not fabricate market, purchase, buyback or grade prices',()=>{
 for(const {card,set,native} of captured.fixtures){
  assert.deepEqual(card.tcgplayer.prices,[])
  assert.deepEqual(api.normalizeQuotes(card,api.matchIdentity(card,set,native)),[])
 }
})
