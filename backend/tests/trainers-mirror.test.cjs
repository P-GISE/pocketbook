const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs')
const cash=require('../lib/cash-reference'),approval=require('../lib/trainers-mirror-approval.json')
const prices=require('./fixtures/trainers-mirror/prices-three.json').cards,ref=approval.records.find(r=>r.sourceId==='sv2a-58-m'),source=prices.find(r=>r.id===ref.sourceId)
const item=r=>({key:r.key,sourceId:r.sourceId,name:r.name,setCode:r.setCode,number:r.number,total:r.total,rarity:r.rarity,finish:r.finish})
const catalog={cards:prices,totals:{sv2a:165}}
test('individually reviewed official mirror keys get cash references without changing the plain printing',()=>{
 const refs=approval.records.filter(r=>prices.some(p=>p.id===r.sourceId)),rows=cash.buildCashRows(catalog,prices,refs.map(item),100000)
 a.equal(rows.length,3);a.ok(rows.every(r=>r.key.endsWith('m')&&r.metadata.finish==='monster_ball_mirror'));a.equal(rows[0].metadata.variantLabel,'몬스터볼 미러판')
 a.ok(rows.every(r=>r.metadata.sourceImageSha256===approval.records.find(p=>p.key===r.key).sourceImageSha256));a.deepEqual(rows.map(r=>r.amountMinor),[100,100,1000])
 a.deepEqual(cash.buildCashRows(catalog,prices,[{...item(ref),key:ref.key.slice(0,-1)}],100000),[])
})
test('unreviewed suffixes and finish substitutions never become generic mirror aliases',()=>{
 for(const change of [{key:ref.key+'m'},{sourceId:'sv2a-999-m'},{finish:'standard'},{finish:'master_ball_mirror'}])a.deepEqual(cash.buildCashRows(catalog,prices,[{...item(ref),...change}],100000),[])
})
test('changed reviewed mirror photo, literal identity or primary denominator aborts before replacing a snapshot',()=>{
 for(const change of [{image_url:source.image_url+'?changed=1'},{name:source.name+' 미러'},{card_number:'59'},{rarity:'R'},{series:'SV2a'},{min_grade_required:'NM'}])a.throws(()=>cash.buildCashRows(catalog,[{...source,...change}],[item(ref)],100000),/mirror identity/)
 a.throws(()=>cash.buildCashRows({...catalog,totals:{sv2a:166}},prices,[item(ref)],100000),/mirror identity/)
})
test('current suspended, capped unknown and zero remaining cash references are withheld',()=>{
 for(const change of [{suspended:true},{base_price:0},{remaining:0},{buy_limit:2},{buy_remaining:'2'}])a.deepEqual(cash.buildCashRows(catalog,[{...source,...change}],[item(ref)],100000),[])
})
test('approved image bytes are revalidated and a byte change cannot silently reuse the prior finish approval',async()=>{
 a.equal(typeof cash.verifyMirrorImages,'function')
 const bytes=fs.readFileSync(__dirname+'/fixtures/trainers-mirror/growlithe.jpg');let calls=0
 await cash.verifyMirrorImages(catalog,[item(ref)],async url=>{a.equal(url,ref.sourceImageURL);calls++;return {bytes}},async()=>{})
 a.equal(calls,1)
 await a.rejects(cash.verifyMirrorImages(catalog,[item(ref)],async()=>({bytes:Buffer.concat([bytes,Buffer.from('changed')])}),async()=>{}),/image hash/)
})
test('mirror source failures identify the fixed source ID while preserving the transport cause',async()=>{
 const error=Object.assign(Error('offline transport failure'),{code:'ETIMEDOUT'})
 await a.rejects(cash.verifyMirrorImages(catalog,[item(ref)],async()=>{throw error},async()=>{}),e=>e.code==='TRAINERS_MIRROR_IMAGE_'+ref.sourceId&&e.cause===error)
 const changed={...source,image_url:source.image_url+'?changed=1'}
 a.throws(()=>cash.buildCashRows(catalog,[changed],[item(ref)],100000),e=>e.code==='TRAINERS_MIRROR_IDENTITY_'+ref.sourceId)
})
test('raw KR lookup exposes the finite mirror label and rejects other countries and grades',async()=>{
 const [saved]=cash.buildCashRows(catalog,[source],[item(ref)],100000);a.ok(saved)
 const pool={execute:async()=>[[{source_card_id:saved.sourceId,currency:'KRW',amount_minor:saved.amountMinor,source_url:saved.url,observed_at:new Date(100000),metadata:saved.metadata}]]}
 const options={pool,enabled:true,now:100000}
 const rows=await cash.cashReferences({key:ref.key,country:'KR',grade:'raw'},options);a.equal(rows.length,1);a.match(rows[0].conditionNote,/몬스터볼 미러판/)
 for(const params of [{key:ref.key,country:'GB',grade:'raw'},{key:ref.key,country:'KR',grade:'PSA10'},{key:ref.key+'m',country:'KR',grade:'raw'}])a.deepEqual(await cash.cashReferences(params,options),[])
})
