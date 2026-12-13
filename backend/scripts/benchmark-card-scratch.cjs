#!/usr/bin/env node
// Research only: supplied defect crops, never whole-card detection or grading.
const fs=require('node:fs/promises'),path=require('node:path'),{createHash}=require('node:crypto')
const hash=value=>createHash('sha256').update(value).digest('hex')
const check=(value,message)=>{if(!value)throw Error(message)}
const encode=value=>JSON.stringify(value,null,2)+'\n'
function splitGroups(rows){
 const parents=rows.map((_,i)=>i),find=i=>parents[i]===i?i:(parents[i]=find(parents[i])),join=(a,b)=>{a=find(a);b=find(b);if(a!==b)parents[Math.max(a,b)]=Math.min(a,b)}
 const names=new Map(),hashes=new Map(),pixels=new Map(),fingerprints=rows.map(r=>BigInt('0x'+r.perceptual))
 rows.forEach((row,i)=>{for(const [map,key] of [[names,(row.sourceName||row.file.split('.rf.')[0]).replace(/[._-](?:jpe?g|png|webp)$/i,'').replace(/[_-](?:front|rear|back)$/i,'').toLowerCase()],[hashes,row.hash],...(row.pixelHash?[[pixels,row.pixelHash]]:[])]){if(map.has(key))join(i,map.get(key));else map.set(key,i)}})
 for(let i=0;i<rows.length;i++)for(let j=0;j<i;j++){
  let difference=fingerprints[i]^fingerprints[j],count=0
  while(difference&&count<=2){difference&=difference-1n;count++}if(count<=2)join(i,j)
 }
 return rows.map((row,i)=>{const group=String(find(i)),bucket=parseInt(hash('PB-SECOND-GROUP-V1:'+rows[find(i)].file).slice(0,8),16)%1000;return {...row,group,split:bucket<700?'train':bucket<850?'valid':'test'}})
}
function predict(weights,features){let score=0;for(let i=0;i<weights.length;i++)score+=weights[i]*features[i];return 1/(1+Math.exp(-Math.max(-50,Math.min(50,score))))}
function train(samples,epochs,balanced){
 const weights=new Float64Array(samples[0].features.length),counts=[0,0];samples.forEach(s=>counts[s.label]++);check(counts.every(Boolean),'both_training_classes_required')
 let state=1337;const order=samples.map((_,i)=>i)
 for(let epoch=0;epoch<epochs;epoch++){
  for(let i=order.length-1;i>0;i--){state=(Math.imul(state,1664525)+1013904223)>>>0;const j=Math.floor(state/4294967296*(i+1));[order[i],order[j]]=[order[j],order[i]]}
  for(const i of order){const sample=samples[i],factor=balanced?samples.length/(2*counts[sample.label]):1,error=(predict(weights,sample.features)-sample.label)*factor;for(let f=0;f<weights.length;f++)weights[f]-=0.08*error*sample.features[f]}
 }
 return Array.from(weights)
}
function evaluate(samples,weights,threshold=0.5){
 const confusion={tp:0,fn:0,fp:0,tn:0};for(const s of samples){const positive=predict(weights,s.features)>=threshold;confusion[s.label?(positive?'tp':'fn'):(positive?'fp':'tn')]++}
 const {tp,fn,fp,tn}=confusion,precision=tp+fp?tp/(tp+fp):0,recall=tp+fn?tp/(tp+fn):0
 return {crops:samples.length,confusion,accuracy:(tp+tn)/samples.length,precision,recall,f1:precision+recall?2*precision*recall/(precision+recall):0,threshold}
}
function safeRelative(relative){
 check(typeof relative==='string'&&!relative.includes('\\')&&!/[:\0]/.test(relative)&&!path.isAbsolute(relative)&&relative.split('/').every(p=>p&&p!=='.'&&p!=='..'),'invalid_path')
 return relative
}
async function main(args){
 const [root,output]=args;check(root&&output&&args.length===2,'usage_raw_root_new_output')
 const sharp=require('sharp'),{safePath}=require('./train-card-damage-pilot.cjs');await safePath(root);await safePath(path.dirname(path.resolve(output)))
 try{await fs.lstat(output);throw Error('output_already_exists')}catch(e){if(e.code!=='ENOENT')throw e}
 const started=Date.now(),deadline=()=>check(Date.now()-started<600000,'time_limit_exceeded'),rows=[],annotations=new Map(),annotationHashes={},classCounts={},errors=[],unlabelled=[]
 const allowed=new Set(['Delamination','corner-wear','crease','delamination_corner','dent','edge-wear','ink-loss','perfect corner','perfect edge','scratch','thread']),seenPaths=new Set()
 async function imageRow(relative,image,anns,categories,originalSplit){
  deadline();safeRelative(relative);check(!seenPaths.has(relative),'duplicate_path');seenPaths.add(relative)
  const filename=path.join(root,relative);await safePath(filename);const entry=await fs.lstat(filename);check(entry.isFile()&&entry.nlink===1&&entry.size<=25*1024*1024,'invalid_image_file');const bytes=await fs.readFile(filename)
  const decoder=sharp(bytes,{limitInputPixels:20000000,failOn:'warning'}).timeout({seconds:10}),meta=await decoder.metadata();check(['jpeg','png','webp'].includes(meta.format)&&(meta.pages||1)===1&&(meta.orientation||1)===1,'unsupported_image')
  // Fully decode every image, including unlabelled exports; none are assumed healthy.
  const decoded=await decoder.clone().flatten({background:'#fff'}).toColourspace('srgb').removeAlpha().raw().toBuffer()
  const tiny=await sharp(decoded,{raw:{width:meta.width,height:meta.height,channels:3}}).resize(9,8,{fit:'fill'}).greyscale().raw().toBuffer();let bits=0n;for(let y=0;y<8;y++)for(let x=0;x<8;x++)bits=(bits<<1n)|BigInt(tiny[y*9+x]>tiny[y*9+x+1])
  const row={relative,file:path.basename(relative),sourceName:image?.extra?.name||path.basename(relative).split('.rf.')[0],originalSplit,hash:hash(bytes),pixelHash:hash(decoded),perceptual:bits.toString(16).padStart(16,'0'),width:meta.width,height:meta.height,labelled:Boolean(image),metadataDimensions:image?[image.width,image.height]:null,geometryMatches:image?image.width===meta.width&&image.height===meta.height:null}
  const clean=[];for(const a of anns||[]){const label=categories.get(a.category_id),b=a.bbox;check(allowed.has(label),'unknown_used_category');classCounts[label]=(classCounts[label]||0)+1
   if(!Array.isArray(b)||b.length!==4||!b.every(Number.isFinite)||b[0]<0||b[1]<0||b[2]<=0||b[3]<=0||b[0]+b[2]>image.width||b[1]+b[3]>image.height){errors.push({relative,id:a.id,reason:'invalid_bbox'});continue}
   clean.push({id:a.id,label,bbox:b})
  }
  annotations.set(relative,clean);rows.push(row)
 }
 for(const split of ['train','valid','test','export']){
  const annpath=path.join(root,split,'_annotations.coco.json');if(split==='export'){try{await fs.lstat(annpath)}catch(e){if(e.code==='ENOENT')continue;throw e}}await safePath(annpath);const annstat=await fs.lstat(annpath);check(annstat.isFile()&&annstat.nlink===1&&annstat.size>0&&annstat.size<16*1024*1024,'annotation_size_limit');const bytes=await fs.readFile(annpath);check(bytes.length<16*1024*1024,'annotation_size_limit');annotationHashes[split+'/_annotations.coco.json']=hash(bytes);const coco=JSON.parse(bytes),cats=new Map(coco.categories.map(c=>[c.id,c.name])),images=new Map(coco.images.map(i=>[i.id,i])),grouped=new Map()
  check(images.size===coco.images.length&&cats.size===coco.categories.length,'duplicate_coco_ids');check(rows.length+images.size<=5000&&coco.annotations.length<=40000&&cats.size<=20,'coco_count_limit');const ids=new Set();for(const a of coco.annotations){check(!ids.has(a.id)&&images.has(a.image_id)&&cats.has(a.category_id),'invalid_annotation_reference');ids.add(a.id);if(!grouped.has(a.image_id))grouped.set(a.image_id,[]);grouped.get(a.image_id).push(a)}
  for(const image of coco.images){check(path.basename(image.file_name)===image.file_name,'invalid_filename');await imageRow(split+'/'+image.file_name,image,grouped.get(image.id)||[],cats,split)}
 }
 for(const sub of ['export']){let files;try{files=await fs.readdir(path.join(root,sub))}catch(e){if(e.code==='ENOENT')continue;throw e}check(files.length<=5001,'image_count_limit');for(const filename of files){if(filename==='_annotations.coco.json'||seenPaths.has(sub+'/'+filename))continue;check(/\.(jpg|jpeg|png|webp)$/i.test(filename),'unknown_export_file');unlabelled.push(sub+'/'+filename);await imageRow(sub+'/'+filename,null,[],new Map(),sub)}}
 check(rows.length<=5000,'image_count_limit');const grouped=splitGroups(rows.sort((a,b)=>a.relative.localeCompare(b.relative))),trainRows=grouped.filter(r=>r.labelled&&r.split==='train'),audit={images:rows.length,labelledImages:rows.length-unlabelled.length,unlabelledImages:unlabelled.length,classCounts,geometryMismatches:rows.filter(r=>r.labelled&&!r.geometryMatches).length,structuralErrors:errors,groups:new Set(grouped.map(r=>r.group)).size,splitImages:Object.fromEntries(['train','valid','test'].map(s=>[s,grouped.filter(r=>r.labelled&&r.split===s).length])),physicalCardIdentityKnown:false,nearDuplicateRule:'union canonical source name with front/rear/back paired, exact encoded/pixel SHA256, or 64-bit dHash distance <=2; not exhaustive across rotation/crop',originalCrossSplitGroups:[...new Set(grouped.map(r=>r.group))].filter(g=>new Set(grouped.filter(r=>r.group===g).map(r=>r.originalSplit)).size>1).length}
 check(!errors.length,'invalid_annotations');check(trainRows.length>0,'no_training_images')
 const duplicates=new Map(),excluded=new Set(),duplicateAudit=[]
 for(const row of grouped.filter(r=>r.labelled)){const key=row.width+'x'+row.height+':'+row.pixelHash;if(!duplicates.has(key))duplicates.set(key,[]);duplicates.get(key).push(row)}
 for(const matches of duplicates.values())if(matches.length>1){const signatures=matches.map(row=>JSON.stringify(annotations.get(row.relative).map(a=>[a.label,a.bbox]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))))),conflicting=new Set(signatures).size>1;for(const row of conflicting?matches:matches.slice(1))excluded.add(row.relative);duplicateAudit.push({files:matches.map(r=>r.relative),conflictingAnnotationSets:conflicting,policy:conflicting?'exclude all ambiguous copies':'retain first identical annotated image'})}
 Object.assign(audit,{duplicatePixelGroups:duplicateAudit.length,excludedDuplicateOrAmbiguousImages:excluded.size,duplicateAudit});console.log(encode({stage:'audit',audit}))
 const samples=[],transform=[];let cropCount=0
 for(const row of grouped.filter(r=>r.labelled&&!excluded.has(r.relative))){
  deadline();const bytes=await fs.readFile(path.join(root,row.relative)),decoded=await sharp(bytes).flatten({background:'#fff'}).toColourspace('srgb').removeAlpha().raw().toBuffer(),meta=row.metadataDimensions
  for(const ann of annotations.get(row.relative)){
   // Coordinate scaling is an explicit research assumption; original geometry remains unverified.
   const [x,y,w,h]=ann.bbox,sx=row.width/meta[0],sy=row.height/meta[1],left=Math.floor(x*sx),top=Math.floor(y*sy),right=Math.min(row.width,Math.ceil((x+w)*sx)),bottom=Math.min(row.height,Math.ceil((y+h)*sy));check(right>left&&bottom>top,'empty_transformed_crop')
   const rgb=await sharp(decoded,{raw:{width:row.width,height:row.height,channels:3}}).extract({left,top,width:right-left,height:bottom-top}).flatten({background:'#fff'}).toColourspace('srgb').removeAlpha().resize(8,8,{fit:'fill'}).raw().toBuffer(),rgbFeatures=Array.from(rgb,v=>(v/255-0.5)/Math.sqrt(192)),gray=Array.from({length:64},(_,i)=>(rgb[i*3]*.299+rgb[i*3+1]*.587+rgb[i*3+2]*.114)/255),edge=gray.map((v,i)=>Math.abs(v-gray[Math.floor(i/8)*8+Math.min(7,i%8+1)])+Math.abs(v-gray[Math.min(7,Math.floor(i/8)+1)*8+i%8])),grayFeatures=[...gray.map(v=>(v-.5)/8),...edge.map(v=>v/8),1]
   samples.push({split:row.split,group:row.group,label:ann.label==='scratch'?1:0,sourceLabel:ann.label,rgb:[...rgbFeatures,1],gray:grayFeatures,shape:[left/row.width,top/row.height,(right-left)/row.width,(bottom-top)/row.height,Math.min(10,(right-left)/(bottom-top))/10,1]});cropCount++;check(cropCount<=40000,'crop_limit')
   if(!row.geometryMatches)transform.push({relative:row.relative,id:ann.id,before:ann.bbox,after:[left,top,right-left,bottom-top]})
  }
 }
 const configs=[{feature:'rgb',balanced:false},{feature:'rgb',balanced:true},{feature:'gray',balanced:true}],candidates=[]
 for(const config of configs){deadline();const splits=Object.fromEntries(['train','valid','test'].map(s=>[s,samples.filter(r=>r.split===s).map(r=>({features:r[config.feature],label:r.label}))]));for(const ss of Object.values(splits))check([0,1].every(c=>ss.some(r=>r.label===c)),'both_classes_required_per_split');const weights=train(splits.train,20,config.balanced),validation=evaluate(splits.valid,weights);candidates.push({config,weights,validation})}
 const baseline=candidates[0];candidates.sort((a,b)=>b.validation.f1-a.validation.f1);const selected=candidates[0]
 const frozenSelection={selectedConfig:selected.config,selectedWeightsSha256:hash(encode(selected.weights)),baselineConfig:baseline.config,baselineWeightsSha256:hash(encode(baseline.weights)),criterion:'highest validation scratch F1',threshold:.5,frozenBeforeTest:true}
 await fs.mkdir(output,{mode:0o700});await fs.writeFile(path.join(output,'selection-before-test.json'),encode(frozenSelection),{flag:'wx',mode:0o600})
 const testSamples=samples.filter(r=>r.split==='test').map(r=>({features:r[selected.config.feature],label:r.label})),test=evaluate(testSamples,selected.weights),baselineTest=evaluate(samples.filter(r=>r.split==='test').map(r=>({features:r[baseline.config.feature],label:r.label})),baseline.weights)
 const negativeClassFalsePositiveRates=Object.fromEntries([...allowed].filter(l=>l!=='scratch').map(label=>{const ss=samples.filter(r=>r.split==='test'&&r.sourceLabel===label),fp=ss.filter(r=>predict(selected.weights,r[selected.config.feature])>=.5).length;return [label,{crops:ss.length,falsePositives:fp,rate:ss.length?fp/ss.length:null}]}))
 const shapeModel=train(samples.filter(r=>r.split==='train').map(r=>({features:r.shape,label:r.label})),20,true),shapeOnlyTest=evaluate(samples.filter(r=>r.split==='test').map(r=>({features:r.shape,label:r.label})),shapeModel)
 const model={schemaVersion:1,task:'provided-crop-scratch-vs-other-annotated-defect-or-perfect-region',config:selected.config,weights:selected.weights,threshold:.5,releaseReady:false,inferenceReady:false,grade:null,pricing:null},report={schemaVersion:1,modelTrained:true,algorithm:'from-scratch-logistic-sgd',epochs:20,seed:1337,device:'cpu',oracleCrops:true,physicalAccuracyValidated:false,releaseReady:false,inferenceReady:false,grade:null,pricing:null,audit,splitCrops:Object.fromEntries(['train','valid','test'].map(s=>[s,{total:samples.filter(r=>r.split===s).length,scratch:samples.filter(r=>r.split===s&&r.label===1).length}])),selection:'highest validation F1, threshold fixed 0.5, selected model evaluated once on test',validationCandidates:candidates.map(({config,validation})=>({config,validation})),selected:selected.config,test,geometryAssumption:'identity when metadata agrees; otherwise explicit linear research mapping with outward rounding; physical geometry not independently verified',elapsedMs:Date.now()-started,modelSha256:hash(encode(model)),imageManifestSha256:hash(encode(grouped)),node:process.version}
 const testGroupMetrics=[...new Set(samples.filter(s=>s.split==='test').map(s=>s.group))].map(group=>({group,...evaluate(samples.filter(s=>s.split==='test'&&s.group===group).map(s=>({features:s[selected.config.feature],label:s.label})),selected.weights)}))
 Object.assign(report,{annotationHashes,baselineTest,negativeClassFalsePositiveRates,shapeOnlyTest,frozenSelection,testGroupMetrics,testEvaluationStage:'one final stage after immutable validation selection; selected, predeclared RGB baseline and shape-only diagnostic evaluated; no test tuning'})
 for(const [file,data] of [['run.json',report],['weights.json',model],['image-manifest.json',grouped],['geometry-transform.json',transform]])await fs.writeFile(path.join(output,file),encode(data),{flag:'wx',mode:0o600});return report
}
if(require.main===module)main(process.argv.slice(2)).then(r=>console.log(encode(r))).catch(e=>{console.error(JSON.stringify({releaseReady:false,code:/^[a-z][a-z0-9_]{0,90}$/.test(e.message)?e.message:'scratch_benchmark_failed'}));process.exitCode=1})
module.exports={train,predict,evaluate,splitGroups,main,safeRelative}
