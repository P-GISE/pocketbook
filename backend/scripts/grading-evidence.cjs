#!/usr/bin/env node
// Offline evidence intake. No network, inference, training or public price estimation.
const fs=require('node:fs/promises')
const {constants}=require('node:fs')
const path=require('node:path')
const {createHash}=require('node:crypto')
const MAX_JSON=1024*1024,MAX_ARTIFACT=512*1024*1024
const check=(value,code)=>{if(!value)throw Error(code)}
const text=value=>typeof value==='string'&&value.trim().length>0&&value.length<=200
const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().replace('.000Z','Z')===value.replace('.000Z','Z')
const rights=value=>value&&value.allowed===true&&text(value.basis)
const reviewed=value=>value&&value.decision==='accepted'&&text(value.reviewerId)&&date(value.reviewedAt)
const code=error=>error instanceof SyntaxError?'invalid_json':/^[a-z][a-z0-9_]{0,79}$/.test(error.message||'')?error.message:'file_access_failed'
async function safePath(filename){
 const absolute=path.resolve(filename),root=path.parse(absolute).root
 let current=root
 for(const part of absolute.slice(root.length).split(path.sep).filter(Boolean)){
  current=path.join(current,part)
  check(!(await fs.lstat(current)).isSymbolicLink(),'symlink_not_allowed')
 }
 return absolute
}
function relative(value){
 check(typeof value==='string'&&value.length>0&&value.length<=200&&!/[\\:\0]/.test(value)&&!path.isAbsolute(value)&&value.split('/').every(p=>p&&p!=='.'&&p!=='..'),'invalid_relative_path')
 return value
}
async function read(filename,limit=MAX_JSON,hashOnly=false){
 const absolute=await safePath(filename),entry=await fs.lstat(absolute)
 check(entry.isFile()&&entry.nlink===1&&entry.size>0&&entry.size<=limit,'invalid_file_size_or_type')
 const handle=await fs.open(absolute,constants.O_RDONLY|(constants.O_NOFOLLOW||0)|(constants.O_NONBLOCK||0))
 try{
  const before=await handle.stat()
  check(before.isFile()&&before.nlink===1&&before.ino===entry.ino&&before.dev===entry.dev&&before.size===entry.size,'file_changed')
  const digest=createHash('sha256'),chunks=[]
  let offset=0
  while(offset<before.size){const buffer=Buffer.alloc(Math.min(65536,before.size-offset));const {bytesRead}=await handle.read(buffer,0,buffer.length,offset);check(bytesRead>0,'file_changed');const bytes=buffer.subarray(0,bytesRead);digest.update(bytes);if(!hashOnly)chunks.push(bytes);offset+=bytesRead}
  const after=await handle.stat(),named=await fs.lstat(absolute)
  check(!named.isSymbolicLink()&&after.nlink===1&&named.nlink===1&&named.ino===before.ino&&named.dev===before.dev&&after.size===before.size&&after.mtimeMs===before.mtimeMs&&named.size===before.size&&named.mtimeMs===before.mtimeMs,'file_changed')
  await safePath(absolute)
  return {sha256:digest.digest('hex'),buffer:hashOnly?null:Buffer.concat(chunks)}
 }finally{await handle.close()}
}
async function json(filename){return JSON.parse((await read(filename)).buffer.toString('utf8'))}
async function evidence(root,ref,{artifact=false,parse=false}={}){
 check(ref&&/^[a-f0-9]{64}$/.test(ref.sha256||''),'invalid_evidence_hash')
 const result=await read(path.join(root,relative(ref.file)),artifact?MAX_ARTIFACT:MAX_JSON,!parse)
 check(result.sha256===ref.sha256,'evidence_hash_mismatch')
 return parse?JSON.parse(result.buffer.toString('utf8')):null
}
async function initPrice(filename){
 const target=path.resolve(filename),parent=await safePath(path.dirname(target))
 check((await fs.stat(parent)).isDirectory(),'invalid_parent')
 const handle=await fs.open(target,'wx',0o600)
 try{await handle.writeFile(JSON.stringify({schemaVersion:1,observations:[]},null,2)+'\n')}finally{await handle.close()}
 return {created:true,observationCount:0,publicationReady:false}
}
function priceBase(){return {valid:false,readyForPriceReview:false,publicationReady:false,purpose:'observed_distribution_only',pricing:{status:'withheld',amountMinor:null,reasons:['verified_price_data_missing']},groups:[],excludedCount:0,errors:[]}}
async function validatePrice(filename){
 const result=priceBase()
 try{
  const root=path.dirname(path.resolve(filename)),input=await json(filename)
  check(input&&input.schemaVersion===1&&Array.isArray(input.observations)&&input.observations.length<=10000,'invalid_price_schema')
  const ids=new Set(),sources=new Set(),trades=new Set(),physicalTrades=new Set(),groups=new Map()
  for(const row of input.observations){
   check(row&&['observationId','sourceId','sourceRecordId','transactionId','physicalCardId','catalogId','printing','language','variant'].every(k=>text(row[k])),'missing_price_provenance')
   check(['KRW','USD','JPY','EUR','GBP','CNY','TWD','HKD','CAD','AUD'].includes(row.currency),'invalid_currency')
   check(Number.isSafeInteger(row.amountMinor)&&row.amountMinor>0&&row.amountMinor<=1e12,'invalid_amount')
   check(date(row.sourceAt)&&date(row.observedAt)&&Date.parse(row.observedAt)>=Date.parse(row.sourceAt),'invalid_price_dates')
   check(rights(row.rights),'rights_not_confirmed')
   check(['sell_ask','buy_bid','participant_confirmed','verified_transaction'].includes(row.kind)&&typeof row.synthetic==='boolean'&&typeof row.bundle==='boolean'&&['none','pending','refunded'].includes(row.refundStatus),'invalid_observation_flags')
   check(row.review&&['accepted','pending','excluded'].includes(row.review.decision)&&text(row.review.reviewerId)&&date(row.review.reviewedAt)&&Date.parse(row.review.reviewedAt)>=Date.parse(row.sourceAt),'invalid_price_review')
   check(row.condition&&text(row.condition.grade)&&text(row.condition.ruleVersion),'condition_evidence_missing')
   const source=JSON.stringify([row.sourceId,row.sourceRecordId]),physicalTrade=JSON.stringify([row.physicalCardId,row.sourceAt])
   check(!ids.has(row.observationId)&&!sources.has(source)&&!trades.has(row.transactionId)&&!physicalTrades.has(physicalTrade),'duplicate_observation')
   ids.add(row.observationId);sources.add(source);trades.add(row.transactionId);physicalTrades.add(physicalTrade)
   await evidence(root,row.evidence)
   if(row.kind!=='verified_transaction'||row.synthetic||row.bundle||row.refundStatus!=='none'||!reviewed(row.review)){result.excludedCount++;continue}
   const identity={catalogId:row.catalogId,printing:row.printing,language:row.language,variant:row.variant,currency:row.currency,grade:row.condition.grade,ruleVersion:row.condition.ruleVersion},key=JSON.stringify(identity)
   if(!groups.has(key))groups.set(key,{identity,rows:[]})
   groups.get(key).rows.push(row)
  }
  result.groups=[...groups.values()].map(({identity,rows})=>{
   const amounts=rows.map(r=>r.amountMinor).sort((a,b)=>a-b),dates=rows.map(r=>Date.parse(r.sourceAt)).sort((a,b)=>a-b),middle=Math.floor(amounts.length/2)
   return {...identity,observationCount:rows.length,independentPhysicalCards:new Set(rows.map(r=>r.physicalCardId)).size,minMinor:amounts[0],medianMinor:amounts.length%2?amounts[middle]:(amounts[middle-1]+amounts[middle])/2,maxMinor:amounts.at(-1),period:{from:new Date(dates[0]).toISOString(),to:new Date(dates.at(-1)).toISOString()},estimateMinor:null}
  })
  result.valid=true;result.readyForPriceReview=result.groups.length>0
  if(result.readyForPriceReview)result.pricing.reasons=['pricing_policy_not_validated']
 }catch(error){result.groups=[];result.errors=[code(error)]}
 return result
}
async function validateModel(directory){
 const result={valid:false,readyForModelReview:false,modelTrained:false,inferenceReady:false,grade:null,checksScope:'structure_hashes_and_operator_attestations_only',errors:[]}
 try{
  const root=await safePath(directory),m=await json(path.join(root,'model.json'))
  check(m&&m.schemaVersion===1&&text(m.modelId)&&text(m.version)&&reviewed(m.review)&&rights(m.license),'invalid_model_manifest')
  check(m.artifact&&typeof m.artifact.file==='string'&&m.artifact.file.endsWith('.onnx'),'onnx_artifact_required')
  check(new Set([m.artifact.file,m.evaluation?.file,m.runtime?.file]).size===3,'distinct_model_evidence_required')
  await evidence(root,m.artifact,{artifact:true})
  const evaluation=await evidence(root,m.evaluation,{parse:true}),runtime=await evidence(root,m.runtime,{parse:true})
  check(evaluation?.modelSha256===m.artifact.sha256&&runtime?.modelSha256===m.artifact.sha256,'model_evidence_artifact_mismatch')
  check(evaluation&&evaluation.realCards===true&&rights(evaluation.rights)&&reviewed(evaluation.review),'real_evaluation_review_required')
  const seen=new Set()
  for(const split of ['train','validation','test']){
   const values=evaluation.splits?.[split]
   check(Array.isArray(values)&&values.length>0,'evaluation_split_required')
   for(const value of values){check(text(value)&&!seen.has(value),'physical_card_split_leakage');seen.add(value)}
  }
  check(evaluation.testPhysicalCards===evaluation.splits.test.length,'evaluation_sample_count_mismatch')
  check(evaluation.metrics&&['precision','recall'].every(k=>Number.isFinite(evaluation.metrics[k])&&evaluation.metrics[k]>=0&&evaluation.metrics[k]<=1),'invalid_evaluation_metrics')
  check(runtime&&runtime.device==='cpu'&&Number.isSafeInteger(runtime.samples)&&runtime.samples>0&&['latencyP95Ms','peakMemoryMiB'].every(k=>Number.isFinite(runtime[k])&&runtime[k]>0)&&text(runtime.environment)&&text(runtime.preprocessingVersion)&&reviewed(runtime.review),'cpu_measurement_evidence_required')
  result.valid=true;result.readyForModelReview=true
 }catch(error){result.errors=[code(error)]}
 return result
}
async function main(args=process.argv.slice(2)){
 const [command,target]=args
 if(args.length!==2||!['init-price','validate-price','summarize-price','validate-model'].includes(command)){console.error('Usage: grading-evidence.cjs init-price NEW_FILE | validate-price FILE | summarize-price FILE | validate-model DIRECTORY');return 1}
 try{const result=command==='init-price'?await initPrice(target):command==='validate-model'?await validateModel(target):await validatePrice(target);console.log(JSON.stringify(result,null,2));return result.valid===false?1:0}catch(error){console.log(JSON.stringify({valid:false,errors:[code(error)]}));return 1}
}
if(require.main===module)main().then(code=>{process.exitCode=code})
module.exports={initPrice,validatePrice,validateModel,main}
