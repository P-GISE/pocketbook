const crypto=require('node:crypto'),{setTimeout:sleep}=require('node:timers/promises')
const literalApproved=require('./f2f-literal-plain-approved.json')
const nativeApproved=require('./f2f-native-literal-approved.json')
const references=[...require('./f2f-cash-reference-map.json'),...literalApproved,...nativeApproved]
const VERSION='f0a6f1372a10a947a0a8439d0c33393289f1bdb80dc5342bdddd70d6d58e10ec',AGE=48*3600000
const APOSTROPHE_VERSION='1bb021087dc1db0b41e073e6a8f40b4a1a76dcd0b1bba389f8d1cb7af174e68b',APOSTROPHE_REVIEW='apostrophe-primary-20261129'
const apostropheApprovals=new Map(require('./f2f-apostrophe-approved.json').map(r=>[r.sourceVariantId,r]))
const PRINTED_VERSION='2cc62161a997a2178277f71135c758abfaa8018f8989ac97e823431615f0dada',PRINTED_REVIEW='printed-alias-primary-20261130'
const printedApprovals=new Map(require('./f2f-printed-alias-approved.json').map(r=>[r.sourceVariantId,r]))
const GX_VERSION='5e4a9d4860599ce4674bab2dad1983dd3246764860d319a926e096654e4757c7',GX_REVIEW='manufacturer-sm3-gx-primary-20261130'
const LITERAL_VERSION='184ec89d2d7065cf3419e1f2dd2f68e6005bbc2825bd8ba69a27c728d073e0e9',LITERAL_REVIEW='literal-plain-cache-20261130T053631Z'
const literalApprovals=new Map(literalApproved.map(r=>[r.sourceVariantId,r]))
const NATIVE_VERSION='e8c50f0cafe4ac01a5a87dcd3f78962f83e99b4ed932a970056c089487d0c3cb',NATIVE_REVIEW='native-literal-catalog-gap-20261130'
const nativeApprovals=new Map(nativeApproved.map(r=>[r.sourceVariantId,r]))
const gxApprovalBytes=require('node:fs').readFileSync(require.resolve('./f2f-manufacturer-gx-approved.json'))
if(crypto.createHash('sha256').update(gxApprovalBytes).digest('hex')!=='def232a20835c9b3b53d176ac00ce42acf9d02b5f46afa26b356a673f615e55c')throw Error('Changed frozen F2F manufacturer approval')
const gxApprovals=new Map(JSON.parse(gxApprovalBytes).map(r=>[r.sourceVariantId,r]))
const gxNumbers=new Set([17,20,21,25,39,63,64,84,93,99,129,130,131,132,133,134,135,136,137,138,139,140,141])
if(gxApprovals.size!==23||[...gxApprovals.values()].some(r=>r.catalogKey!=='tcgdex:en:sm3-'+r.printedNumber||!gxNumbers.has(Number(r.printedNumber))))throw Error('Invalid finite F2F manufacturer scope')
const BASE='https://facetofacegames.com/apps/prod-indexer/buy/search/collections/616194015604/pageSize/96/page/'
const FINISH={'Non-Holo':'n',Holo:'h','Reverse Holo':'r'},LABEL={n:'일반',h:'홀로',r:'리버스 홀로'}
const norm=s=>String(s??'').normalize('NFKC').replace(/\s+/gu,' ').trim().toLowerCase()
const number=s=>{const m=String(s??'').trim().toLowerCase().match(/^([a-z]*)(\d+)([a-z]*)$/);return m?m[1]+String(BigInt(m[2]))+m[3]:null}
const stamp=s=>s instanceof Date?s.getTime():Date.parse(s)
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const stable=x=>x&&typeof x==='object'?Array.isArray(x)?x.map(stable):Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x
if(literalApprovals.size!==211||new Set(literalApproved.map(r=>r.catalogKey)).size!==174||sha(JSON.stringify(stable(literalApproved)))!=='9d829096cf068a92fd6a00f55c62f173fdcce7ca9a3f75612c3dbccca6e85526')throw Error('Changed frozen F2F literal plain approval')
if(nativeApprovals.size!==596||new Set(nativeApproved.map(r=>r.catalogKey)).size!==437||sha(JSON.stringify(stable(nativeApproved)))!=='47f9093dc6ab74d0eae9b358139e3aac9994f698f16ef12cac1029b7c15c6539')throw Error('Changed frozen F2F native literal approval')
const columns=['catalog_key','source','source_product_id','source_variant_id','language','currency','amount_minor','condition_label','finish','edition','source_country','condition_note','inspection_required','payout_basis','language_proof','identity_proof','source_url','buying_quantity','observed_at','expires_at']
const jsonFields=new Set(['payout_basis','language_proof','identity_proof'])
let inFlight
function cents(value){
 if(!['number','string'].includes(typeof value)||!/^\d+(?:\.\d{1,2})?$/.test(String(value)))throw Error('Invalid F2F cash amount')
 const [whole,fraction='']=String(value).split('.'),minor=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'))
 if(minor>BigInt(Number.MAX_SAFE_INTEGER))throw Error('F2F cash exceeds safe range')
 return Number(minor)
}
const apostrophe=s=>norm(s).replace(/\u2019/g,"'")
const proofHash=r=>sha(JSON.stringify(stable(r.nameNormalizationProof)))
function validApostropheProof(r){
 const expected=apostropheApprovals.get(r.sourceVariantId),p=r.nameNormalizationProof
 if(!expected||!p||r.candidateVersion!==APOSTROPHE_VERSION||r.editionAmbiguityReview!==APOSTROPHE_REVIEW||
  p.kind!=='curly-right-apostrophe-only'||p.reviewId!==APOSTROPHE_REVIEW||p.physicalEvidenceVerified!==true||
  p.sourceName!==r.cardName||p.canonicalName!==r.canonicalName||p.vendorFinish!==r.finish||p.vendorFoilOption!==r.finish||
  p.size!=='standard'||p.stamp!=='not_specified'||p.finishType!==({n:'normal',h:'holo',r:'reverse'}[r.finishCode])||!['explicit-per-card-typed-array','published-normal-default-plus-explicit-vendor-Non-Holo-label'].includes(p.variantEvidence)||
  (p.variantEvidence!=='explicit-per-card-typed-array'&&(r.finish!=='Non-Holo'||r.finishCode!=='n'||r.rarity!=='Uncommon'||! /^[a-f0-9]{64}$/.test(p.vendorImageEvidenceSha256)||p.printedNumberVisuallyVerified!==r.collectorNumber||p.printedRarityVisuallyVerified!=='black diamond'))||
  !/^[a-f0-9]{64}$/.test(p.primaryCardSha256)||!p.primaryCardPath||
  p.primaryCommit!=='f4c5c759a18d154fba6de71d96c49a56eac73602'||proofHash(r)!==proofHash(expected))return false
 const bound=['catalogKey','sourceProductId','sourceVariantId','cardName','canonicalName','setName','canonicalSetName','canonicalSetCode','printedNumber','printedTotal','canonicalNativeCollectorNumber','finish','finishCode','rarity','handle','title']
 return bound.every(k=>r[k]===expected[k])&&apostrophe(r.cardName)===apostrophe(r.canonicalName)
}
function sameObservedText(r,actual,expected){
 return norm(actual)===norm(expected)||(validApostropheProof(r)&&apostrophe(actual)===apostrophe(expected))
}
const printedHash=r=>sha(JSON.stringify(stable(r.printedAliasProof)))
const expansionNames={hgss1:['HeartGold & SoulSilver','HeartGold SoulSilver'],hgss2:['HS—Unleashed','Unleashed'],hgss3:['HS—Undaunted','Undaunted'],hgss4:['HS—Triumphant','Triumphant']}
function validPrintedProof(r){
 const expected=printedApprovals.get(r.sourceVariantId),p=r.printedAliasProof
 if(!expected||!p||r.candidateVersion!==PRINTED_VERSION||r.editionAmbiguityReview!==PRINTED_REVIEW||
  p.reviewId!==PRINTED_REVIEW||p.primaryCommit!=='f4c5c759a18d154fba6de71d96c49a56eac73602'||
  p.sourceName!==r.cardName||p.canonicalName!==r.canonicalName||p.sourceSet!==r.setName||p.canonicalSet!==r.canonicalSetName||p.canonicalSetCode!==r.canonicalSetCode||
  p.explicitTitleNativeId!==r.catalogKey.slice('tcgdex:en:'.length)||!r.title.includes('['+p.explicitTitleNativeId+']')||
  ![p.primaryCardSha256,p.primarySetSha256].every(s=>/^[a-f0-9]{64}$/.test(s))||
  p.vendorFinish!==r.finish||p.vendorFoilOption!==r.finish||p.sizeRule!=='published_omitted_size_is_standard'||p.stampRule!=='no_stamp_foil_subtype_in_any_primary_variant'||
  !Array.isArray(p.variantEntries)||!p.variantEntries.length||p.variantEntries.some(e=>!['normal','holo','reverse'].includes(e.type)||![null,'standard'].includes(e.size)||e.stamp||e.foil||e.subtype||!Array.isArray(e.keys)||e.keys.some(k=>!['type','size','thirdParty'].includes(k)))||
  p.variantEntries.filter(e=>e.type===({n:'normal',h:'holo',r:'reverse'}[r.finishCode])).length!==1||
  printedHash(r)!==printedHash(expected))return false
 const bound=['catalogKey','sourceProductId','sourceVariantId','cardName','canonicalName','setName','canonicalSetName','canonicalSetCode','printedNumber','printedTotal','canonicalNativeCollectorNumber','finish','finishCode','rarity','handle','title']
 if(!bound.every(k=>r[k]===expected[k]))return false
 if(p.kind==='HGSS_SET'){
  const pair=expansionNames[r.canonicalSetCode]
  return pair&&norm(r.setName)===norm(pair[0])&&norm(r.canonicalSetName)===norm(pair[1])&&norm(r.cardName)===norm(r.canonicalName)&&
   /^[a-f0-9]{64}$/.test(p.publicationSha256)&&/^https:\/\/(?:assets\.pokemon\.com\/assets\/(?:cms2\/pdf\/trading-card-game\/checklist|cms\/pdf\/tcg\/checklists)|www\.pokemon\.com\/static-assets\/content-assets\/cms2\/pdf\/trading-card-game\/checklist)\//.test(p.publicationURL)
 }
 if(p.kind==='PAREN_BRACKET')return p.primaryCategory==='Trainer'&&r.rarity==='Uncommon'&&
  /^Ancient Technical Machine \((Ice|Steel)\)$/.test(r.cardName)&&r.cardName.replace('(','[').replace(')',']')===r.canonicalName&&
  norm(r.setName)===norm(r.canonicalSetName)&&/^[a-f0-9]{64}$/.test(p.delimiterImageEvidenceSha256)&&p.imagePrintedName===r.canonicalName&&p.imagePrintedNumber===r.collectorNumber
 return false
}
const gxHash=r=>sha(JSON.stringify(stable(r.gxManufacturerProof)))
function validGXProof(r){
 const expected=gxApprovals.get(r.sourceVariantId),p=r.gxManufacturerProof,row=p?.manufacturerRow
 if(!expected||!p||r.candidateVersion!==GX_VERSION||r.editionAmbiguityReview!==GX_REVIEW||p.reviewId!==GX_REVIEW||
  r.catalogKey!=='tcgdex:en:sm3-'+r.printedNumber||!gxNumbers.has(Number(r.printedNumber))||r.canonicalSetCode!=='sm3'||r.setName!=='Burning Shadows'||r.canonicalSetName!=='Burning Shadows'||
  r.printedTotal!=='147'||r.finish!=='Ultra'||r.finishCode!=='h'||p.vendorFinish!=='Ultra'||p.vendorFoilOption!=='Ultra'||
  p.vendorName!==r.cardName||p.nativeName!==r.canonicalName||p.vendorRarity!==r.rarity||
  p.primaryCommit!=='f4c5c759a18d154fba6de71d96c49a56eac73602'||
  ![p.primaryCardSha256,p.primarySetSha256].every(x=>/^[a-f0-9]{64}$/.test(x))||
  p.manufacturerURL!=='https://assets.pokemon.com/assets/cms2/pdf/trading-card-game/checklist/sm3_web_cardlist_en.pdf'||
  p.manufacturerSha256!=='8b928432ddb501eb6b14286ac5094e46e34a831b111295d681e3558bf69a29dc'||p.manufacturerPage!==1||p.manufacturerFinish!=='standard-set-foil'||
  p.printedNumber!==r.printedNumber||p.printedTotal!=='147'||row?.number!==Number(r.printedNumber)||row.name!==r.cardName||
  row.row_boxes?.length!==1||row.row_boxes[0].color!=='orange'||row.row_boxes[0].legend_label!=='standard set foil'||row.row_boxes[0].state!=='empty'||
  p.sizeRule!=='published_omitted_size_is_standard'||!Array.isArray(p.variantEntries)||p.variantEntries.length!==1||
  p.variantEntries.some(e=>e.type!=='holo'||![null,'standard'].includes(e.size)||e.stamp||e.foil||e.subtype||!Array.isArray(e.keys)||e.keys.some(k=>!['type','size','thirdParty'].includes(k)))||
  gxHash(r)!==gxHash(expected))return false
 const bound=['catalogKey','sourceProductId','sourceVariantId','cardName','canonicalName','setName','canonicalSetName','canonicalSetCode','printedNumber','printedTotal','canonicalNativeCollectorNumber','listingNumber','canonicalPrintedNumber','finish','finishCode','rarity','handle','title']
 return bound.every(k=>r[k]===expected[k])
}
function samePrintedName(r,actual,expected){
 if(sameObservedText(r,actual,expected))return true
 if(validGXProof(r)){const names=[norm(r.cardName),norm(r.canonicalName)];return names.includes(norm(actual))&&names.includes(norm(expected))}
 if(!validPrintedProof(r)||r.printedAliasProof.kind!=='PAREN_BRACKET')return false
 const names=[norm(r.cardName),norm(r.canonicalName)]
 return names.includes(norm(actual))&&names.includes(norm(expected))
}
function samePrintedTitle(r,actual,expected){
 if(sameObservedText(r,actual,expected))return true
 if(!validPrintedProof(r)||r.printedAliasProof.kind!=='PAREN_BRACKET'||!r.title.startsWith(r.cardName+' - '))return false
 const titles=[norm(r.title),norm(r.canonicalName+r.title.slice(r.cardName.length))]
 return titles.includes(norm(actual))&&titles.includes(norm(expected))
}
function samePrintedSet(r,actual,expected){
 if(norm(actual)===norm(expected))return true
 if(!validPrintedProof(r)||r.printedAliasProof.kind!=='HGSS_SET')return false
 const pair=[norm(r.setName),norm(r.canonicalSetName)]
 return pair.includes(norm(actual))&&pair.includes(norm(expected))
}
const literalHash=r=>sha(JSON.stringify(stable(r.literalPlainProof)))
function validLiteralPlainProof(r){
 const expected=literalApprovals.get(r.sourceVariantId),p=r.literalPlainProof
 return !!expected&&!!p&&r.candidateVersion===LITERAL_VERSION&&r.editionAmbiguityReview===LITERAL_REVIEW&&p.reviewId===LITERAL_REVIEW&&
  !r.gxManufacturerProof&&!r.printedAliasProof&&!r.nameNormalizationProof&&sha(JSON.stringify(stable(r)))===sha(JSON.stringify(stable(expected)))&&
  p.nativeVariantModel==='typed-array'&&!p.nativeLegacyVariantFlags&&p.sourceLanguage==='English'&&p.sourceProductType==='Singles'&&p.sourceAvailability==='Available'&&
  Array.isArray(p.sourceEdition)&&p.sourceEdition.length===0&&p.vendorFoilOption===r.finish&&
  Array.isArray(p.nativeVariantEntries)&&p.nativeVariantEntries.length>0&&p.nativeVariantEntries.every(e=>['normal','holo','reverse'].includes(e.type)&&[null,'standard'].includes(e.size)&&!e.stampLiteral&&!e.foilLiteral&&!e.subtypeLiteral&&Array.isArray(e.propertyKeys)&&e.propertyKeys.every(k=>['type','size','thirdParty'].includes(k)))&&
  p.nativeVariantEntries.filter(e=>e.type===({n:'normal',h:'holo',r:'reverse'}[r.finishCode])).length===1&&r.canonicalVariantCodeProof.every(v=>['n','h','r'].includes(v))&&
  [p.primaryCardSha256,p.primarySetSha256,p.sourcePageSha256,p.nativeSourceSha256,p.catalogSourceSha256].every(s=>/^[a-f0-9]{64}$/.test(s))
}
function literalPhysicalFields(p){
 return Object.fromEntries(Object.entries(p).filter(([k,v])=>/stamp|edition|size|foil|subtype|finish|print|promo|qualifier/i.test(k)&&v!==null&&v!==undefined&&v!==''&&(!Array.isArray(v)||v.length)&&(!(v&&typeof v==='object'&&!Array.isArray(v))||Object.keys(v).length)))
}
const nativeHash=r=>sha(JSON.stringify(stable(r.nativeLiteralProof)))
function plainNativeTitle(r){
 const rarity=typeof r.rarity==='string'?r.rarity:Array.isArray(r.rarity)&&r.rarity.length===0?'':null
 if(rarity===null)return false
 const prefix=r.cardName+' - '+r.printedNumber+'/'+r.printedTotal+' - '+rarity+' ',suffix=r.title.slice(prefix.length)
 return r.title.startsWith(prefix)&&/^\[[A-Za-z0-9.-]+\] \[(?:Non-Holo|Holo|Reverse Holo)\]$/.test(suffix)&&suffix.endsWith('['+r.finish+']')
}
function validNativeLiteralProof(r){
 const expected=nativeApprovals.get(r.sourceVariantId),p=r.nativeLiteralProof
 if(!expected||!p||r.candidateVersion!==NATIVE_VERSION||r.editionAmbiguityReview!==NATIVE_REVIEW||p.reviewId!==NATIVE_REVIEW||
  r.literalPlainProof||r.gxManufacturerProof||r.printedAliasProof||r.nameNormalizationProof||sha(JSON.stringify(stable(r)))!==sha(JSON.stringify(stable(expected)))||!plainNativeTitle(r))return false
 const prior=p.priorCatalogProjection,entries=p.nativeVariantEntries
 return p.primaryCommit==='f4c5c759a18d154fba6de71d96c49a56eac73602'&&p.nativeVariantModel==='typed-array'&&!p.nativeLegacyVariantFlags&&
  Array.isArray(prior.variantCodes)&&prior.variantCodes.every(v=>['n','h','r'].includes(v))&&
  (!prior.printedNumber||number(prior.printedNumber)===number(r.printedNumber))&&(!prior.printedTotal||number(prior.printedTotal)===number(r.printedTotal))&&
  Array.isArray(entries)&&entries.length>0&&entries.every(e=>['normal','holo','reverse'].includes(e.type)&&[null,'standard'].includes(e.size)&&!e.stampLiteral&&!e.foilLiteral&&!e.subtypeLiteral&&Array.isArray(e.propertyKeys)&&e.propertyKeys.every(k=>['type','size','thirdParty'].includes(k)))&&
  entries.filter(e=>e.type===({n:'normal',h:'holo',r:'reverse'}[r.finishCode])).length===1&&r.canonicalVariantCodeProof.every(v=>['n','h','r'].includes(v))&&
  p.sourceLanguage==='English'&&p.sourceProductType==='Singles'&&p.sourceAvailability==='Available'&&Array.isArray(p.sourceEdition)&&p.sourceEdition.length===0&&p.vendorFoilOption===r.finish&&
  [p.primaryCardSha256,p.primarySetSha256,p.sourcePageSha256,p.nativeSourceSha256,p.catalogSourceSha256,p.nativeArchiveSha256].every(s=>/^[a-f0-9]{64}$/.test(s))
}
function validLiteralSource(r,p){
 const proof=r.literalPlainProof??r.nativeLiteralProof,variant=p.variants?.find(v=>v.id===r.sourceVariantId),forbidden=/promo|first.edition|1st.edition|shadowless|stamp|prerelease|staff|winner|oversiz|jumbo|world.championship|championship.deck/i
 const physicalCaption=/\b(?:cosmo|cosmos|cracked[ -]?ice|galaxy|sequin|crosshatch|target|walmart|costco|gamestop|best[ -]?buy|exclusive|theme[ -]?deck|battle[ -]?deck)\b/i
 return (!r.nativeLiteralProof||p.General_Card_Language===proof.sourceGeneralCardLanguage)&&p.PKM_Foil_Option===r.finish&&JSON.stringify(stable(literalPhysicalFields(p)))===JSON.stringify(stable(proof.sourcePhysicalFields))&&
  JSON.stringify({id:variant?.id,selectedOptions:variant?.selectedOptions,sku:variant?.sku??null})===JSON.stringify(proof.sourceVariant)&&
  (!r.nativeLiteralProof||(!physicalCaption.test(p.title+' '+p.handle)&&!p.variants.some(v=>physicalCaption.test((v.sku??'')+' '+(v.image?.altText??'')))))&&
  !forbidden.test(p.title+' '+p.Set+' '+p.handle)&&!p.variants.some(v=>forbidden.test((v.sku??'')+' '+(v.image?.altText??'')))
}
function validLiteralPersistedProof(r,p){
 return (r.nativeLiteralProof?p.nativeLiteralApprovalHash===nativeHash(r):p.literalPlainApprovalHash===literalHash(r))&&p.name===r.canonicalName&&p.setCode===r.canonicalSetCode&&p.setName===r.canonicalSetName&&
  p.nativeSnapshotSha===r.nativeSnapshotSha&&p.catalogSnapshotSha===r.catalogSnapshotSha&&p.editionSpecific===false&&JSON.stringify(p.canonicalVariantCodeProof)===JSON.stringify(r.canonicalVariantCodeProof)
}
function validReference(r){
 return /^tcgdex:en:[\w.-]+$/.test(r.catalogKey)&&/^gid:\/\/shopify\/Product\/\d+$/.test(r.sourceProductId)&&/^gid:\/\/shopify\/ProductVariant\/\d+$/.test(r.sourceVariantId)&&
  ((((r.candidateVersion===VERSION&&r.editionAmbiguityReview==='final-20261129T1100Z'&&!r.nameNormalizationProof)||validApostropheProof(r))&&!r.printedAliasProof)||validPrintedProof(r)||validGXProof(r)||validLiteralPlainProof(r)||validNativeLiteralProof(r))&&(!r.gxManufacturerProof||validGXProof(r))&&(!r.literalPlainProof||validLiteralPlainProof(r))&&(!r.nativeLiteralProof||validNativeLiteralProof(r))&&r.notEditionSpecificOffer===true&&r.language==='English'&&r.currency==='CAD'&&r.condition==='NM'&&
  (FINISH[r.finish]===r.finishCode||validGXProof(r)&&r.finish==='Ultra'&&r.finishCode==='h')&&r.canonicalVariantCodeProof?.includes(r.finishCode)&&!r.canonicalVariantCodeProof.some(v=>/first.edition|shadowless|prerelease|stamp/i.test(v))&&
  samePrintedName(r,r.cardName,r.canonicalName)&&samePrintedSet(r,r.setName,r.canonicalSetName)&&
  number(r.printedNumber)!==null&&number(r.printedTotal)!==null&&number(r.printedNumber)===number(r.canonicalNativeCollectorNumber)&&number(r.listingNumber)===number(r.canonicalNativeCollectorNumber)&&
  (!r.canonicalPrintedNumber||number(r.canonicalPrintedNumber)===number(r.printedNumber))&&number(r.printedTotal)===number(r.canonicalPrintedTotal)&&
  !/promo|first.edition|shadowless|stamp|prerelease|staff|winner/i.test(r.setName+' '+r.title)&&
  /^[a-z0-9][a-z0-9-]*$/.test(r.handle)&&/^[a-f0-9]{64}$/.test(r.nativeSnapshotSha)&&/^[a-f0-9]{64}$/.test(r.catalogSnapshotSha)
}
const byKey=new Map()
for(const r of references){if(!validReference(r))throw Error('Invalid approved F2F mapping');if(!byKey.has(r.catalogKey))byKey.set(r.catalogKey,[]);byKey.get(r.catalogKey).push(r)}
function hasTerm(value,key,wanted){
 if(!value||typeof value!=='object')return false
 if(Object.hasOwn(value,key)&&String(value[key])===String(wanted))return true
 return Object.values(value).some(x=>hasTerm(x,key,wanted))
}
function parseSearchPage(data,page,mode='published'){
 const total=data?.hits?.total,body=data?.searchParams?.body,hits=data?.hits?.hits
 if(data?.timed_out!==false||data?._shards?.failed!==0||total?.relation!=='eq'||!Number.isSafeInteger(total.value)||total.value<0||total.value>100000||
  data?.searchParams?.index!=='shopify_products_1_en'||body?.size!==96||body?.from!==(page-1)*96||!Array.isArray(hits)||hits.length>96||
  !hasTerm(body.query,'collections.case_insensitive_keyword','gid://shopify/collection/616194015604'))throw Error('Incomplete F2F public search page')
 if(mode==='published'&&!hasTerm(body.query,'publishedF2FSell.case_insensitive_keyword','1'))throw Error('Unexpected F2F published query')
 if(mode==='published'&&!hasTerm(body.query,'gte','0.01'))throw Error('Unexpected F2F minimum cash query')
 if(mode==='unfiltered'&&/publishedF2FSell|variants.sellPrice/.test(JSON.stringify(body.query)))throw Error('Filtered fallback cannot prove withdrawal')
 const ids=new Set()
 for(const h of hits){
  if(!/^gid:\/\/shopify\/Product\/\d+$/.test(h?._id)||!h._source||typeof h._source!=='object'||ids.has(h._id))throw Error('Invalid F2F source ID or duplicate page row')
  if(mode==='published'&&h._source.publishedF2FSell!==1)throw Error('Non-published row in F2F published snapshot')
  ids.add(h._id)
 }
 return {total:total.value,hits}
}
function projected(p,literal=false){
 const fields=['title','handle','Language','General_Card_Language','product_type','Game Type','Set','Card Name','Collector Number','Finish','PKM_Foil_Option','Rarity','Edition','publishedF2FSell','General_PreOrder_Availability','indexedAt']
 return {...Object.fromEntries(fields.map(k=>[k,p[k]])),...(literal?literalPhysicalFields(p):{}),variants:Array.isArray(p.variants)?p.variants.map(v=>({id:v.id,selectedOptions:v.selectedOptions,sellPrice:v.sellPrice,...(literal?{sku:v.sku??null,image:{altText:v.image?.altText??null}}:{})})):p.variants}
}
async function collectReferenceSnapshot(items=references,dependencies={}){
 const fetcher=dependencies.fetchBounded??require('./upstream').fetchBounded,wait=dependencies.sleep??sleep
 const expected=new Map(items.map(r=>[r.sourceProductId,r])),found=new Map(),hashes=new Map()
 let requests=0
 async function get(url,page,mode){
  if(requests++)await wait(1000)
  const result=await fetcher(url,{timeoutMs:30000,maxBytes:16777216,contentType:/^application\/json\b/i,headers:{'User-Agent':'Pocketbook/1.0 public cash reference daily sync'}})
  const parsed=parseSearchPage(JSON.parse(result.bytes.toString('utf8')),page,mode)
  for(const h of parsed.hits){
   if(!expected.has(h._id))continue
   const digest=sha(JSON.stringify(stable(h._source)))
   if(hashes.has(h._id)&&hashes.get(h._id)!==digest)throw Error('F2F conflicting product payload')
   hashes.set(h._id,digest)
   if(expected.has(h._id))found.set(h._id,{product:projected(h._source,!!(expected.get(h._id).literalPlainProof||expected.get(h._id).nativeLiteralProof)),pageSha256:sha(result.bytes),url,payloadSha256:digest})
  }
  return parsed
 }
 let pages=1,total=null
 for(let page=1;page<=pages;page++){
  const parsed=await get(BASE+page+'/minimum_sell_price/0.01/withFacets/false/publishedF2FSell/1',page,'published')
  if(total===null){total=parsed.total;pages=Math.max(1,Math.ceil(total/96))}
  if(parsed.total!==total||parsed.hits.length!==(page<pages?96:total-(pages-1)*96))throw Error('Incomplete F2F pagination')
 }
 const missing=[...expected.keys()].filter(id=>!found.has(id))
 if(missing.length>512)throw Error('F2F missing mapped product limit exceeded')
 for(const id of missing){
  if(found.has(id))continue
  const ref=expected.get(id),keyword=encodeURIComponent(encodeURIComponent(ref.title))
  let maxPage=1,lookupTotal=null
  for(let page=1;page<=maxPage;page++){
   const parsed=await get(BASE+page+'/withFacets/false/keyword/'+keyword,page,'unfiltered')
   if(lookupTotal===null){lookupTotal=parsed.total;if(lookupTotal>2000)throw Error('F2F keyword result too broad');maxPage=Math.max(1,Math.ceil(lookupTotal/96))}
   if(parsed.total!==lookupTotal||parsed.hits.length!==(page<maxPage?96:lookupTotal-(maxPage-1)*96))throw Error('Incomplete F2F keyword pagination')
  }
 }
 return {documents:found,unresolvedProductIds:[...expected.keys()].filter(id=>!found.has(id))}
}
async function collectReferences(items=references,dependencies={}){
 const snapshot=await collectReferenceSnapshot(items,dependencies)
 if(snapshot.unresolvedProductIds.length)throw Error('F2F mapped product still missing; withdrawal unverified')
 return snapshot.documents
}
function buildCashRows(documents,items=references,now=Date.now()){
 const rows=[],seen=new Set();let withdrawn=0
 for(const r of items){
  if(!validReference(r)||seen.has(r.sourceVariantId))throw Error('Invalid/duplicate F2F approved variant mapping')
  seen.add(r.sourceVariantId)
  const observation=documents.get(r.sourceProductId),p=observation?.product
  if(!p)throw Error('F2F mapped source missing')
  if(p.Language!=='English'||(p.General_Card_Language&&p.General_Card_Language!=='English')||p.product_type!=='Singles'||!Array.isArray(p['Game Type'])||!p['Game Type'].some(x=>['Pokémon','Pokemon'].includes(x))||
   !samePrintedTitle(r,p.title,r.title)||p.handle!==r.handle||!samePrintedSet(r,p.Set,r.setName)||!samePrintedName(r,p['Card Name'],r.cardName)||p['Collector Number']!==r.collectorNumber||p.Finish!==r.finish||(r.nativeLiteralProof?JSON.stringify(stable(p.Rarity))!==JSON.stringify(stable(r.rarity)):p.Rarity!==r.rarity)||
   !Array.isArray(p.Edition)||p.Edition.length!==0||![0,1].includes(p.publishedF2FSell))throw Error('F2F printing identity or language conflict')
  if((r.nameNormalizationProof||r.printedAliasProof||r.gxManufacturerProof)&&p.PKM_Foil_Option!==r.finish)throw Error('F2F physical finish label changed')
  if((r.literalPlainProof||r.nativeLiteralProof)&&!validLiteralSource(r,p))throw Error('F2F approved literal plain source changed')
  if(p.publishedF2FSell===0){withdrawn++;continue}
  if(p.General_PreOrder_Availability!=='Available')throw Error('F2F availability is not explicit current stock')
  if(!Array.isArray(p.variants))throw Error('Missing F2F variants')
  const variants=p.variants.filter(v=>v.id===r.sourceVariantId),nm=p.variants.filter(v=>JSON.stringify(v.selectedOptions)==='[{"name":"Condition","value":"NM"}]')
  if(variants.length!==1||nm.length!==1||nm[0].id!==r.sourceVariantId)throw Error('F2F exact NM source variant missing/ambiguous')
  const amount=cents(variants[0].sellPrice)
  if(amount===0){withdrawn++;continue}
  const variantNumber=r.sourceVariantId.split('/').at(-1),url='https://facetofacegames.com/en-intl/products/'+r.handle+'?variant='+variantNumber+'&site=sell'
  const identity={candidateVersion:r.candidateVersion,...(r.nativeLiteralProof?{nativeLiteralApprovalHash:nativeHash(r)}:{}),...(r.literalPlainProof?{literalPlainApprovalHash:literalHash(r)}:{}),...(r.gxManufacturerProof?{gxManufacturerProofHash:gxHash(r),actualGXSourceName:p['Card Name'],actualGXVendorFinish:p.Finish,actualGXRarity:p.Rarity}:{}),...(r.printedAliasProof?{printedAliasProofHash:printedHash(r),actualSourceSet:p.Set,actualPrintedSourceName:p['Card Name']}:{}),...(r.nameNormalizationProof?{nameNormalizationProofHash:proofHash(r),actualSourceName:p['Card Name']}:{}),canonicalKey:r.catalogKey,name:r.canonicalName,setCode:r.canonicalSetCode,setName:r.canonicalSetName,printedNumber:r.printedNumber,printedTotal:r.printedTotal,nativeLocalId:r.canonicalNativeCollectorNumber,listingNumber:r.listingNumber,numberProof:r.numberProof,canonicalPrintedNumber:r.canonicalPrintedNumber,plainFinish:r.finishCode,canonicalVariantCodeProof:r.canonicalVariantCodeProof,editionSpecific:false,nativeSnapshotSha:r.nativeSnapshotSha,catalogSnapshotSha:r.catalogSnapshotSha,sourcePageSha256:observation.pageSha256,sourcePageURL:observation.url,payloadSha256:observation.payloadSha256,sourceIndexedAt:p.indexedAt??null}
  rows.push({catalog_key:r.catalogKey,source:'f2f',source_product_id:r.sourceProductId,source_variant_id:r.sourceVariantId,language:'en',currency:'CAD',amount_minor:amount,condition_label:'NM',finish:r.finishCode,edition:'not_specified',source_country:'CA',
   condition_note:LABEL[r.finishCode]+' · NM 공개 현금 기준가 · 매입 수량·접수·지급 국가 미확인 · 검수·수수료 적용 가능',inspection_required:true,
   payout_basis:{publicReferenceOnly:true,notFirmBid:true,currentPurchasingAcceptance:'unverified',wantedQuantity:'unknown',sellerCountryEligibility:'unverified',countryFilterMeans:'display_market_context_only',inspectionMayReduce:true,feesMayApply:true,notGlobalNetPayout:true,currency:'CAD',creditMultiplierExcluded:1.3,sourceField:'variants.sellPrice',notGrade10:true,notCompletedSale:true,policyUrl:'https://facetofacegames.com/en-intl/pages/sell-your-cards',termsUrl:'https://facetofacegames.com/en-intl/pages/terms-conditions'},
   language_proof:{sourceLanguage:'English',canonicalLanguage:'en',explicitSourceLanguage:true,candidateVersion:r.candidateVersion},identity_proof:identity,source_url:url,buying_quantity:null,observed_at:new Date(now).toISOString(),expires_at:new Date(now+AGE).toISOString()})
 }
 return {rows,withdrawn}
}
async function replaceCashRows(rows,pool,now=Date.now(),preserveProductIds=[]){
 if(!Array.isArray(preserveProductIds)||preserveProductIds.some(id=>!/^gid:\/\/shopify\/Product\/\d+$/.test(id))||rows.some(r=>preserveProductIds.includes(r.source_product_id)))throw Error('Invalid F2F preservation scope')
 const c=await pool.getConnection()
 try{
  await c.beginTransaction();await c.execute('SELECT pg_advisory_xact_lock(706278023)')
  const [[latest]]=await c.execute("SELECT GREATEST((SELECT MAX(observed_at) FROM market_public_buylist_references WHERE source='f2f'),(SELECT observed_at FROM market_f2f_cash_refresh_state WHERE source='f2f')) AS observed")
  if(latest?.observed&&stamp(latest.observed)>now){await c.rollback();return false}
  if(preserveProductIds.length)await c.execute("DELETE FROM market_public_buylist_references WHERE source='f2f' AND NOT (source_product_id=ANY(?::text[]))",[preserveProductIds])
  else await c.execute("DELETE FROM market_public_buylist_references WHERE source='f2f'")
  for(let i=0;i<rows.length;i+=100){const batch=rows.slice(i,i+100);await c.execute('INSERT INTO market_public_buylist_references ('+columns.join(',')+') VALUES '+batch.map(()=>'('+columns.map(k=>jsonFields.has(k)?'?::jsonb':'?').join(',')+')').join(','),batch.flatMap(r=>columns.map(k=>jsonFields.has(k)?JSON.stringify(r[k]):r[k])))}
  await c.execute("INSERT INTO market_f2f_cash_refresh_state(source,observed_at) VALUES('f2f',?::timestamptz) ON CONFLICT(source) DO UPDATE SET observed_at=GREATEST(market_f2f_cash_refresh_state.observed_at,EXCLUDED.observed_at)",[new Date(now).toISOString()]);
  await c.commit();return true
 }catch(e){await c.rollback();throw e}finally{c.release()}
}
async function cashReferences({key,country,grade},options={}){
 if(country!=='CA'||grade!=='raw'||!/^tcgdex:en:[\w.-]+$/.test(key)||!byKey.has(key))return []
 const db=options.pool?null:require('./db')
 if(!(options.enabled??(db.dialect==='postgres'&&process.env.POCKETBOOK_MARKET_PRICE_HISTORY==='1')))return []
 const now=options.now??Date.now()
 try{
  const [rows]=await (options.pool??db.getPool()).execute("SELECT * FROM market_public_buylist_references WHERE catalog_key=? AND source='f2f' AND observed_at<=CURRENT_TIMESTAMP AND expires_at>CURRENT_TIMESTAMP AND observed_at>=CURRENT_TIMESTAMP-INTERVAL '48 hours'",[key])
  return rows.filter(row=>{
   const ref=byKey.get(key).find(r=>r.sourceProductId===row.source_product_id&&r.sourceVariantId===row.source_variant_id),start=stamp(row.observed_at),end=stamp(row.expires_at),proof=row.identity_proof,pay=row.payout_basis
   return ref&&row.catalog_key===key&&row.source==='f2f'&&row.language==='en'&&row.currency==='CAD'&&row.source_country==='CA'&&row.condition_label==='NM'&&row.finish===ref.finishCode&&row.edition==='not_specified'&&row.buying_quantity===null&&row.inspection_required===true&&
    row.source_url==='https://facetofacegames.com/en-intl/products/'+ref.handle+'?variant='+ref.sourceVariantId.split('/').at(-1)+'&site=sell'&&
    proof?.candidateVersion===ref.candidateVersion&&(!(ref.literalPlainProof||ref.nativeLiteralProof)||validLiteralPersistedProof(ref,proof))&&(!ref.gxManufacturerProof||(proof.gxManufacturerProofHash===gxHash(ref)&&samePrintedName(ref,proof.actualGXSourceName,ref.cardName)&&proof.actualGXVendorFinish===ref.finish&&proof.actualGXRarity===ref.rarity))&&(!ref.printedAliasProof||(proof.printedAliasProofHash===printedHash(ref)&&samePrintedSet(ref,proof.actualSourceSet,ref.setName)&&samePrintedName(ref,proof.actualPrintedSourceName,ref.cardName)))&&(!ref.nameNormalizationProof||(proof.nameNormalizationProofHash===proofHash(ref)&&sameObservedText(ref,proof.actualSourceName,ref.cardName)))&&proof?.canonicalKey===key&&proof?.plainFinish===ref.finishCode&&proof?.nativeLocalId===ref.canonicalNativeCollectorNumber&&proof?.printedNumber===ref.printedNumber&&proof?.printedTotal===ref.printedTotal&&
    row.language_proof?.explicitSourceLanguage===true&&row.language_proof?.sourceLanguage==='English'&&pay?.publicReferenceOnly===true&&pay?.notFirmBid===true&&pay?.currentPurchasingAcceptance==='unverified'&&pay?.wantedQuantity==='unknown'&&pay?.sellerCountryEligibility==='unverified'&&
    Number.isSafeInteger(row.amount_minor)&&row.amount_minor>0&&Number.isFinite(start)&&Number.isFinite(end)&&start<=now&&now-start<=AGE&&end>now&&end<=start+AGE
  }).map(r=>({source:'f2f',seller:'Face to Face Games',sourceCountry:'CA',currency:'CAD',amountMinor:r.amount_minor,url:r.source_url,observedAt:r.observed_at,expiresAt:r.expires_at,kind:'published_cash_reference',inspectionRequired:true,condition:'NM 공개 기준',conditionNote:r.condition_note,finish:LABEL[r.finish],edition:'별도 표기 없음',buyingQuantity:null,payoutBasis:r.payout_basis}))
 }catch(e){console.error('F2F public cash reference lookup failed',e.code||'UNKNOWN');return []}
}
async function performRefresh(now,options){
 const db=options.pool?null:require('./db')
 if(!(options.enabled??(db.dialect==='postgres'&&process.env.POCKETBOOK_MARKET_PRICE_HISTORY==='1')))return
 const items=options.references??references,{documents,unresolvedProductIds}=await collectReferenceSnapshot(items,options)
 const snapshot=buildCashRows(documents,items.filter(r=>documents.has(r.sourceProductId)),now)
 const replaced=documents.size?await replaceCashRows(snapshot.rows,options.pool??db.getPool(),now,unresolvedProductIds):false
 if(unresolvedProductIds.length)throw Object.assign(Error('F2F mapped product still missing; withdrawal unverified; refreshed '+(replaced?snapshot.rows.length:0)+' rows, unresolved '+unresolvedProductIds.length+' products'),{code:'F2F_PARTIAL_REFRESH',refreshedRows:replaced?snapshot.rows.length:0,withdrawn:replaced?snapshot.withdrawn:0,unresolvedProductIds,skippedOlder:documents.size>0&&!replaced})
 return {...(replaced?snapshot:{rows:[],withdrawn:0}),skippedOlder:!replaced}
}
function refreshCashReferences(now=Date.now(),options={}){if(inFlight)return inFlight;inFlight=performRefresh(now,options).finally(()=>{inFlight=undefined});return inFlight}
module.exports={cashReferences,refreshCashReferences,collectReferences,parseSearchPage,buildCashRows,replaceCashRows,cents,validReference}
