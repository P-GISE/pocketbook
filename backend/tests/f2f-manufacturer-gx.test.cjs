const {test}=require('node:test'),a=require('node:assert/strict')
const m=require('../lib/f2f-cash-reference'),items=require('./fixtures/f2f-manufacturer-gx-items.json'),raw=require('./fixtures/f2f-manufacturer-gx-documents.json'),all=require('../lib/f2f-cash-reference-map.json')
const docs=()=>new Map(Object.entries(structuredClone(raw)))
test('only23 manufacturer-confirmed standard foil GX cards accept exact vendor Ultra/NM cash',()=>{
 a.equal(items.length,23)
 for(const r of items)a.equal(m.validReference(r),true,r.catalogKey)
 const rows=m.buildCashRows(docs(),items).rows;a.equal(rows.length,23)
 a.deepEqual(rows.slice(0,2).map(r=>r.amount_minor),[70,550])
 for(const r of rows){a.equal(r.finish,'h');a.equal(r.buying_quantity,null);a.equal(r.inspection_required,true);a.equal(r.payout_basis.notFirmBid,true);a.equal(r.payout_basis.notGrade10,true);a.equal(r.payout_basis.sellerCountryEligibility,'unverified')}
})
test('per-ID manufacturer approval rejects sibling GX, identifiers, rarity/finish, numbering and set changes',()=>{
 const r=items[0]
 for(const patch of [{catalogKey:'tcgdex:en:sm3-100'},{sourceProductId:'gid://shopify/Product/1'},{sourceVariantId:'gid://shopify/ProductVariant/1'},{cardName:'Noivern EX'},{canonicalName:'Charizard GX'},{finish:'Secret'},{finishCode:'n'},{rarity:'Ultra Rare'},{printedNumber:'100'},{printedTotal:'148'},{setName:'Other set'},{canonicalSetCode:'sm4'}])a.equal(m.validReference({...r,...patch}),false,JSON.stringify(patch))
 for(const patch of [{manufacturerSha256:'0'.repeat(64)},{manufacturerPage:2},{manufacturerFinish:'parallel'},{manufacturerRow:{...r.gxManufacturerProof.manufacturerRow,number:100}},{nativeRarity:'Secret Rare'},{variantEntries:[{type:'holo',size:'jumbo',keys:['type','size']}]},{variantEntries:[{type:'holo',size:null,stamp:'1st-edition',keys:['type','stamp']}]},{variantEntries:[{type:'holo',size:null,foil:'cosmos',keys:['type','foil']}]},{variantEntries:[{type:'holo',size:null,subtype:'other',keys:['type','subtype']}]}])a.equal(m.validReference({...r,gxManufacturerProof:{...r.gxManufacturerProof,...patch}}),false)
})
test('fresh source physical labels and NM condition must remain exactly approved',()=>{
 const r=items[0]
 for(const [field,value] of [['Finish','Holo'],['PKM_Foil_Option','Holo'],['Rarity','Ultra Rare'],['Card Name','Charizard-GX'],['Collector Number','100/147'],['Set','Crimson Invasion'],['Edition',['1st Edition']]]){
  const d=docs();d.get(r.sourceProductId).product[field]=value;a.throws(()=>m.buildCashRows(d,[r]),undefined,field)
 }
})
test('existing10751 references retain old guards and cannot turn Ultra/Secret into generic holo',()=>{
 a.equal(all.length,10774)
 for(const r of all.slice(0,10751))a.equal(m.validReference(r),true)
 const r=all[0];a.equal(m.validReference({...r,finish:'Ultra'}),false);a.equal(m.validReference({...r,finish:'Secret'}),false)
})

test('new persisted cash rows require manufacturer proof while country and grading guards remain',async()=>{
 const now=Date.now()
 for(const r of items){
  const row=m.buildCashRows(docs(),[r],now).rows[0],options={enabled:true,now,pool:{execute:async()=>[[row]]}},query={key:r.catalogKey,country:'CA',grade:'raw'}
  a.equal((await m.cashReferences(query,options)).length,1)
  a.equal((await m.cashReferences({...query,country:'US'},options)).length,0)
  a.equal((await m.cashReferences({...query,grade:'PSA10'},options)).length,0)
  row.identity_proof.gxManufacturerProofHash='bad';a.equal((await m.cashReferences(query,options)).length,0)
 }
})
