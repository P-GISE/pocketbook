const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const cash=require('../lib/cash-reference'),approval=require('../lib/trainers-mirror-extra-approval.json'),prices=require('./fixtures/trainers-mirror/prices-seventeen.json').cards
const item=r=>Object.fromEntries(['key','sourceId','name','setCode','number','total','rarity','finish'].map(k=>[k,r[k]])),catalog={cards:prices,totals:{sv8a:187,sv4a:190}}
async function displayed(row){return cash.cashReferences({key:row.key,country:'KR',grade:'raw'},{enabled:true,now:100000,pool:{execute:async()=>[[{source_card_id:row.sourceId,currency:row.currency,amount_minor:row.amountMinor,source_url:row.url,observed_at:new Date(100000),metadata:row.metadata}]]}})}
test('SV8a sixteen photo-reviewed Pokeball mirrors retain literal absent rarity and their own printed keys',async()=>{
 const refs=approval.records.filter(r=>r.setCode==='sv8a'),rows=cash.buildCashRows(catalog,prices,refs.map(item),100000)
 a.equal(rows.length,16);a.ok(rows.every(r=>r.metadata.rarity==='-'&&r.metadata.primaryRarityLiteral===''&&r.metadata.variantLabel==='몬스터볼 미러판'))
 a.ok(rows.every(r=>r.key.endsWith('m')&&r.metadata.total===187));a.match((await displayed(rows[0]))[0].conditionNote,/몬스터볼 미러판/)
})
test('one Pikachu grid-holo source spelling is finite and never relabeled as a Pokeball mirror',async()=>{
 const ref=approval.records.find(r=>r.setCode==='sv4a'),[row]=cash.buildCashRows(catalog,prices,[item(ref)],100000)
 a.ok(row);a.equal(row.metadata.variantLabel,'격자 홀로 미러판');a.equal(row.metadata.finish,'grid_holo_mirror');a.equal(row.metadata.name,'피카츄 (홀로)');a.equal(row.metadata.canonicalName,'피카츄');a.equal(row.metadata.primaryRarityLiteral,'')
 const [shown]=await displayed(row);a.match(shown.conditionNote,/격자 홀로 미러판/);a.doesNotMatch(shown.conditionNote,/몬스터볼/)
 for(const patch of [{name:'피카츄'},{key:ref.key.slice(0,-1)},{finish:'monster_ball_mirror'}])a.deepEqual(cash.buildCashRows(catalog,prices,[{...item(ref),...patch}],100000),[])
})
test('a master-ball photo, invented rarity or another denominator cannot reuse either extra cohort',()=>{
 for(const ref of approval.records.filter(r=>['sv4a-55-h','sv8a-40-m'].includes(r.sourceId))){
  const original=prices.find(p=>p.id===ref.sourceId)
  for(const patch of [{image_url:original.image_url+'?master-ball=1'},{rarity:'C'},{name:original.name+'x'}])a.throws(()=>cash.buildCashRows(catalog,[{...original,...patch}],[item(ref)],100000),e=>e.code==='TRAINERS_MIRROR_IDENTITY_'+ref.sourceId)
  a.deepEqual(cash.buildCashRows(catalog,prices,[{...item(ref),finish:'master_ball_mirror'}],100000),[])
  a.throws(()=>cash.buildCashRows({...catalog,totals:{sv4a:187,sv8a:190}},prices,[item(ref)],100000),/mirror identity/)
 }
})
test('primary set, exact feature filename and fixed Pikachu name pair are checked at load',()=>{
 const source=fs.readFileSync(require.resolve('../lib/cash-reference'),'utf8')
 const load=changed=>vm.runInNewContext(source,{module:{exports:{}},Buffer,require:id=>id==='./trainers-mirror-extra-approval.json'?changed:id.startsWith('./')?require('../lib/'+id.slice(2)):require(id)})
 for(const mutate of [r=>r.records[0].officialFeatureImageURL=r.records[0].officialFeatureImageURL.replace('055m','055_m'),r=>r.records[0].canonicalName='피츄',r=>r.records[1].rarity='C',r=>r.records[1].setCode='SV8a',r=>r.records[1].pattern='master_ball_M']){
  const changed=structuredClone(approval);mutate(changed);a.throws(()=>load(changed),/mirror approval/)
 }
})
