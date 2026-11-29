const {test}=require('node:test'),a=require('node:assert/strict'),m=require('../lib/f2f-cash-reference'),items=require('./fixtures/f2f-printed-alias-items.json'),raw=require('./fixtures/f2f-printed-alias-documents.json'),refs=require('../lib/f2f-cash-reference-map.json')
const hgss=items.filter(r=>r.printedAliasProof.kind==='HGSS_SET'),docs=()=>new Map(Object.entries(structuredClone(raw)))
test('exact four publication-backed set correspondences accept the corpus without fuzzy names',()=>{
 a.equal(hgss.length,426)
 for(const r of hgss)a.equal(m.validReference(r),true,r.title)
 const out=m.buildCashRows(docs(),hgss)
 a.equal(out.rows.length,426);a.equal(out.withdrawn,0)
 for(const r of out.rows){a.equal(r.buying_quantity,null);a.equal(r.payout_basis.notFirmBid,true);a.equal(r.payout_basis.notGrade10,true)}
})
test('existing a7ca frozen references remain valid',()=>{for(const r of refs)a.equal(m.validReference(r),true)})
test('set alias is not generic HS stripping and cannot change the card/rarity/number or stamp',()=>{
 const r=hgss[0]
 for(const patch of [{setName:'HS—Other'},{canonicalSetName:'Unleashed'},{cardName:'Charizard'},{rarity:'Ultra Rare'},{printedNumber:'999'},{candidateVersion:'bad'}])a.equal(m.validReference({...r,...patch}),false)
 for(const patch of [{publicationURL:'https://evil.example/checklist.pdf'},{primaryCardSha256:'bad'},{variantEntries:[{type:'normal',stamp:"['1st-edition']",keys:['type','stamp']}]}])a.equal(m.validReference({...r,printedAliasProof:{...r.printedAliasProof,...patch}}),false)
})
test('live source may use exactly the documented set title counterpart, never another expansion',()=>{
 const r=hgss[0],d=docs();d.get(r.sourceProductId).product.Set=r.canonicalSetName
 a.equal(m.buildCashRows(d,[r]).rows.length,1)
 d.get(r.sourceProductId).product.Set='HS—Unleashed'
 a.throws(()=>m.buildCashRows(d,[r]),/printing|identity/)
})

test('exact Technical Machine delimiters retain Ice/Steel numbered identities and plain physical variants',()=>{
 const r=items.filter(x=>x.printedAliasProof.kind==='PAREN_BRACKET');a.equal(r.length,4)
 for(const q of r)a.equal(m.validReference(q),true,q.title)
 a.equal(m.buildCashRows(docs(),r).rows.length,4)
 const q=r[0],d=docs();d.get(q.sourceProductId).product['Card Name']=q.canonicalName
 d.get(q.sourceProductId).product.title=q.canonicalName+q.title.slice(q.cardName.length)
 a.equal(m.buildCashRows(d,[q]).rows.length,1)
 d.get(q.sourceProductId).product['Card Name']='Ancient Technical Machine [Rock]'
 a.throws(()=>m.buildCashRows(d,[q]),/printing|identity/)
})

test('expanded references stay CA raw only and reject stale or changed persisted identity',async()=>{
 const r=hgss[0],now=Date.now(),row=m.buildCashRows(docs(),[r],now).rows[0]
 const pool={execute:async()=>[[row]]},options={enabled:true,pool,now}
 a.equal((await m.cashReferences({key:r.catalogKey,country:'CA',grade:'raw'},options)).length,1)
 for(const [country,grade] of [['US','raw'],['CA','PSA10'],['CA','10']])a.equal((await m.cashReferences({key:r.catalogKey,country,grade},options)).length,0)
 const original=row.identity_proof.printedAliasProofHash;row.identity_proof.printedAliasProofHash='bad'
 a.equal((await m.cashReferences({key:r.catalogKey,country:'CA',grade:'raw'},options)).length,0)
 row.identity_proof.printedAliasProofHash=original
 a.equal((await m.cashReferences({key:r.catalogKey,country:'CA',grade:'raw'},{...options,now:now+49*3600000})).length,0)
})
