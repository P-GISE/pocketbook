// Offline calibration of supplied evidence; never an image grader or release authorization.
const GRADES=['PB-A','PB-B','PB-C','PB-D'],SPLITS=['train','validation','test']
const check=(value,code)=>{if(!value)throw Error(code)}
const text=value=>typeof value==='string'&&value.length>0&&value.length<=300
const hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)
const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value.replace('Z','.000Z')
function unique(set,value,code){check(!set.has(value),code);set.add(value)}
function fitIsotonic(rows){
 const sorted=[...rows].sort((a,b)=>a.score-b.score),tied=[],blocks=[]
 for(const row of sorted){
  const last=tied.at(-1),y=GRADES.indexOf(row.grade)
  if(last&&last.max===row.score){last.sum+=y;last.n++}else tied.push({min:row.score,max:row.score,sum:y,n:1})
 }
 for(const group of tied){
  blocks.push(group)
  while(blocks.length>1&&blocks.at(-2).sum/blocks.at(-2).n>blocks.at(-1).sum/blocks.at(-1).n){
   const right=blocks.pop(),left=blocks.pop();blocks.push({min:left.min,max:right.max,sum:left.sum+right.sum,n:left.n+right.n})
  }
 }
 return blocks.map(b=>({min:b.min,max:b.max,value:b.sum/b.n,physicalCards:b.n}))
}
function predict(blocks,score){
 if(score<=blocks[0].min)return Math.round(blocks[0].value)
 for(let i=0;i<blocks.length;i++){
  const b=blocks[i];if(score<=b.max)return Math.round(b.value)
  const next=blocks[i+1]
  if(next&&score<next.min)return Math.round(b.value+(next.value-b.value)*(score-b.max)/(next.min-b.max))
 }
 return Math.round(blocks.at(-1).value)
}
function conditionMetrics(rows,fit){
 if(!rows.length||!fit)return null
 const confusion=Array.from({length:4},()=>Array(4).fill(0));let absolute=0,correct=0,severeUndergrades=0
 for(const row of rows){const truth=GRADES.indexOf(row.grade),prediction=predict(fit,row.score);confusion[truth][prediction]++;absolute+=Math.abs(truth-prediction);correct+=truth===prediction?1:0;severeUndergrades+=truth-prediction>=2?1:0}
 const n=rows.length,p=correct/n,z=1.959963984540054,denominator=1+z*z/n,center=(p+z*z/(2*n))/denominator,half=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/denominator
 return {physicalCards:n,gradeOrder:GRADES,confusion,accuracy:p,accuracy95:{lower:Math.max(0,center-half),upper:Math.min(1,center+half)},mae:absolute/n,severeUndergrades,perGradeCount:confusion.map(row=>row.reduce((a,b)=>a+b,0))}
}
const identity=row=>({catalogId:row.catalogId,printing:row.printing,language:row.language,variant:row.variant,currency:row.currency})
const key=(row,condition=true)=>JSON.stringify({...identity(row),...(condition?{grade:row.grade}:{})})
const median=values=>{const a=[...values].sort((x,y)=>x-y),i=Math.floor(a.length/2);return Math.round(a.length%2?a[i]:(a[i-1]+a[i])/2)}
function priceReport(sales){
 const eligible=sales.filter(r=>r.kind==='verified_transaction'&&!r.bundle&&r.refundStatus==='none'),groups=new Map(),baseline=new Map()
 for(const row of eligible.filter(r=>r.split==='train')){
  for(const [map,k] of [[groups,key(row)],[baseline,key(row,false)]]){if(!map.has(k))map.set(k,[]);map.get(k).push(row)}
 }
 const estimates=new Map([...groups].filter(([,rows])=>rows.length>=5).map(([k,rows])=>[k,median(rows.map(r=>r.amountMinor))]))
 const blindEstimates=new Map([...baseline].map(([k,rows])=>[k,median(rows.map(r=>r.amountMinor))]))
 const cohorts=[...groups].map(([k,rows])=>({...identity(rows[0]),grade:rows[0].grade,physicalCards:rows.length,medianMinor:estimates.get(k)??null,reason:estimates.has(k)?null:'fewer_than_five_independent_sales'}))
 function evaluate(split){
  const rows=eligible.filter(r=>r.split===split);if(!rows.length)return null
  let samples=0,uncovered=0,error=0,baseError=0,percentage=0
  for(const row of rows){
   const estimate=estimates.get(key(row))
   if(estimate===undefined){uncovered++;continue}
   const base=blindEstimates.get(key(row,false));samples++;error+=Math.abs(estimate-row.amountMinor);baseError+=Math.abs(base-row.amountMinor);percentage+=Math.abs(estimate-row.amountMinor)/row.amountMinor
  }
  return {samples,uncovered,maeMinor:samples?error/samples:null,baselineMaeMinor:samples?baseError/samples:null,meanAbsolutePercentageError:samples?percentage/samples:null,currency:sales[0]?.currency||null}
 }
 return {method:'exact_condition_training_median_v1',excluded:sales.length-eligible.length,cohorts,validation:evaluate('validation'),test:evaluate('test')}
}
function calibrate(input){
 check(input?.schemaVersion===1&&hash(input.modelSha256)&&text(input.ruleVersion),'invalid_calibration_header')
 check(input.rights?.allowed===true&&text(input.rights.license)&&hash(input.rights.evidenceSha256),'rights_evidence_required')
 const source=new URL(input.rights.sourceUrl);check(source.protocol==='https:'&&!source.username&&!source.password,'invalid_source_url')
 check(Array.isArray(input.conditions)&&Array.isArray(input.sales)&&input.conditions.length<=10000&&input.sales.length<=10000,'invalid_rows')
 const kinds=new Set(),ids=new Set(),cards=new Set(),images=new Set()
 function common(row){check(row&&text(row.id)&&text(row.physicalCardId)&&SPLITS.includes(row.split)&&GRADES.includes(row.grade)&&['real','software_fixture'].includes(row.dataKind),'invalid_row');kinds.add(row.dataKind)}
 for(const row of input.conditions){
  common(row);unique(ids,row.id,'duplicate_condition');unique(cards,row.physicalCardId,'physical_card_leakage')
  check(Number.isFinite(row.score)&&row.score>=0&&row.score<=3&&row.labelKind==='independent_reference'&&hash(row.labelEvidenceSha256),'independent_condition_reference_required')
  check(Array.isArray(row.imageHashes)&&row.imageHashes.length===4&&row.imageHashes.every(hash),'four_image_hashes_required')
  for(const value of row.imageHashes)unique(images,value,'reused_condition_image')
 }
 ids.clear();cards.clear();const trades=new Set(),sources=new Set(),payments=new Set(),currencies=new Set()
 for(const row of input.sales){
  common(row);unique(ids,row.id,'duplicate_sale');unique(cards,row.physicalCardId,'physical_sale_card_leakage')
  check(['sourceId','sourceRecordId','transactionId','catalogId','printing','language','variant'].every(k=>text(row[k])),'sale_provenance_required')
  check(['KRW','USD','JPY','EUR','GBP','CNY','TWD','HKD','CAD','AUD'].includes(row.currency)&&Number.isSafeInteger(row.amountMinor)&&row.amountMinor>0&&row.amountMinor<=1e12,'invalid_sale_amount')
  currencies.add(row.currency);check(date(row.sourceAt),'invalid_sale_date')
  check(['sell_ask','buy_bid','participant_confirmed','verified_transaction'].includes(row.kind)&&typeof row.bundle==='boolean'&&['none','pending','refunded'].includes(row.refundStatus)&&hash(row.conditionEvidenceSha256)&&hash(row.settlementEvidenceSha256),'sale_evidence_required')
  unique(trades,row.transactionId,'duplicate_transaction');unique(sources,JSON.stringify([row.sourceId,row.sourceRecordId]),'duplicate_source_record');unique(payments,row.settlementEvidenceSha256,'reused_payment_evidence')
 }
 check(kinds.size<=1,'mixed_real_and_fixture_data');check(currencies.size<=1,'run_each_currency_separately')
 let latest=-Infinity
 for(const split of SPLITS){const dates=input.sales.filter(r=>r.split===split).map(r=>Date.parse(r.sourceAt));if(dates.length){check(Math.min(...dates)>latest,'temporal_sale_leakage');latest=Math.max(...dates)}}
 const train=input.conditions.filter(r=>r.split==='train'),complete=GRADES.every(g=>train.some(r=>r.grade===g)),fit=complete?fitIsotonic(train):null
 const reasons=[];if(!complete)reasons.push('training_classes_missing')
 for(const split of ['validation','test'])if(!GRADES.every(g=>input.conditions.some(r=>r.split===split&&r.grade===g)))reasons.push(split+'_classes_missing')
 return {schemaVersion:1,publicationReady:false,evidenceVerification:'supplied_metadata_only_not_rights_or_label_verification',realDataDeclared:kinds.has('real'),dataKind:[...kinds][0]||'none',modelSha256:input.modelSha256,ruleVersion:input.ruleVersion,condition:{method:'ordinal_isotonic_squared_loss_v1',trainPhysicalCards:train.length,fit,validation:conditionMetrics(input.conditions.filter(r=>r.split==='validation'),fit),test:conditionMetrics(input.conditions.filter(r=>r.split==='test'),fit),reasons},pricing:priceReport(input.sales)}
}
module.exports={calibrate}
