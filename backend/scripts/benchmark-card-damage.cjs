#!/usr/bin/env node
// Oracle defect-crop diagnostics, never whole-card detection, physical-card validation or grading.
const fs=require('node:fs/promises'),path=require('node:path'),{createHash}=require('node:crypto')
const {inspect,optimize,probabilities,PREPROCESSING,CLASSES,safePath}=require('./train-card-damage-pilot.cjs')
const check=(value,code)=>{if(!value)throw Error(code)}
const encode=value=>JSON.stringify(value,null,2)+'\n'
const hash=value=>createHash('sha256').update(value).digest('hex')
function evaluate(samples,weights,majority,deadline){
 const confusion=CLASSES.map(()=>[0,0,0]);let correct=0,baseline=0
 for(const sample of samples){deadline();const p=probabilities(weights,sample.features),prediction=p.indexOf(Math.max(...p));confusion[sample.label][prediction]++;if(prediction===sample.label)correct++;if(majority===sample.label)baseline++}
 const perClass=CLASSES.map((label,c)=>{const support=confusion[c].reduce((a,b)=>a+b,0),predicted=confusion.reduce((sum,row)=>sum+row[c],0),tp=confusion[c][c],precision=predicted?tp/predicted:0,recall=support?tp/support:0;return {label,support,precision,recall,f1:precision+recall?2*precision*recall/(precision+recall):0}})
 return {crops:samples.length,accuracy:correct/samples.length,majorityBaselineAccuracy:baseline/samples.length,confusion,perClass,macroF1:perClass.reduce((sum,c)=>sum+c.f1,0)/3}
}
async function main(args){
 const [root,licenseFile,output,...rest]=args;check(root&&licenseFile&&output,'usage_root_license_new_output')
 const options={epochs:20,seconds:600,maxSamples:10000},seen=new Set()
 while(rest.length){const key=rest.shift(),value=Number(rest.shift());check(['--epochs','--seconds'].includes(key)&&!seen.has(key)&&Number.isSafeInteger(value)&&value>0,'invalid_option');seen.add(key);options[key.slice(2)]=value}
 check(options.epochs<=100&&options.seconds<=600,'option_limit_exceeded')
 const start=Date.now(),deadline=()=>check(Date.now()-start<options.seconds*1000,'time_limit_exceeded'),target=path.resolve(output)
 await safePath(path.dirname(target));try{await fs.lstat(target);throw Error('output_already_exists')}catch(error){if(error.code!=='ENOENT')throw error}
 const data=await inspect(root,licenseFile,options,deadline),groups=new Map()
 for(const source of data.sources.filter(s=>s.kind==='image')){const group=source.fileName.split('.rf.')[0];check(!groups.has(group)||groups.get(group)===source.split,'source_group_split_leakage');groups.set(group,source.split)}
 const splits=Object.fromEntries(['train','valid','test'].map(split=>[split,data.samples.filter(s=>s.split===split)]))
 for(const samples of Object.values(splits))check(CLASSES.every((_,c)=>samples.some(s=>s.label===c)),'all_benchmark_split_classes_required')
 const trained=optimize(splits.train,options.epochs,deadline),counts=CLASSES.map((_,c)=>splits.train.filter(s=>s.label===c).length),majority=counts.indexOf(Math.max(...counts))
 const model={schemaVersion:1,classes:CLASSES,preprocessing:PREPROCESSING,weights:trained.weights,releaseReady:false,task:'provided-defect-crop-classification'}
 const modelBytes=encode(model),report={schemaVersion:1,modelTrained:true,dataUse:data.license.synthetic?'SOFTWARE TESTS ONLY':'REAL-IMAGE DEFECT-CROP RESEARCH',task:model.task,algorithm:'from-scratch-linear-softmax',device:'cpu',releaseReady:false,inferenceReady:false,physicalAccuracyValidated:false,grade:null,pricing:null,oracleCrops:true,splitPolicy:'source-filename-groups; physical-card identity unknown',sourceGroupCounts:Object.fromEntries(['train','valid','test'].map(s=>[s,[...groups.values()].filter(v=>v===s).length])),trainCrops:splits.train.length,optimizationSteps:trained.steps,trace:trained.trace,validation:evaluate(splits.valid,trained.weights,majority,deadline),test:evaluate(splits.test,trained.weights,majority,deadline),hashes:{...data.hashes,model:hash(modelBytes)},preprocessing:PREPROCESSING,elapsedMs:Date.now()-start,options,environment:{node:process.version,platform:process.platform,arch:process.arch}}
 deadline();await fs.mkdir(target,{mode:0o700});for(const [filename,bytes] of [['weights.json',modelBytes],['run.json',encode(report)],['data-hashes.json',encode(data.sources)],['license.json',data.licenseBytes]])await fs.writeFile(path.join(target,filename),bytes,{flag:'wx',mode:0o600})
 return report
}
if(require.main===module)main(process.argv.slice(2)).then(report=>console.log(encode(report))).catch(error=>{console.error(JSON.stringify({modelTrained:false,releaseReady:false,code:/^[a-z][a-z0-9_]{0,90}$/.test(error.message||'')?error.message:'benchmark_failed'}));process.exitCode=1})
module.exports={main}
