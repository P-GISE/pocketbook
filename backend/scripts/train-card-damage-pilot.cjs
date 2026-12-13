#!/usr/bin/env node
// Offline research baseline: classify provided defect crops, never detect or grade cards.
const fs=require('node:fs/promises')
const {constants}=require('node:fs')
const path=require('node:path')
const {createHash}=require('node:crypto')
const sharp=require('sharp')
const CLASSES=['Scratch','Corner Wear','Edge Wear']
const LIMITS={jsonBytes:8*1024*1024,imageBytes:25*1024*1024,pixels:20000000,totalBytes:512*1024*1024,images:5000,annotations:20000}
const PREPROCESSING={version:1,width:16,height:16,channels:'RGB',orientation:'stored-pixels; nonidentity EXIF rejected',crop:'floor left/top, ceil right/bottom',resize:'stretch lanczos3',alpha:'flatten white',normalization:'(byte/255-0.5)/sqrt(768)',bias:1}
const check=(value,code)=>{if(!value)throw Error(code)}
const hash=value=>createHash('sha256').update(value).digest('hex')
const encode=value=>JSON.stringify(value,null,2)+'\n'
const integer=value=>Number.isSafeInteger(value)&&value>=0
function relative(value){
 check(typeof value==='string'&&value.length>0&&value.length<=500&&!/[\\:\0]/.test(value)&&!path.isAbsolute(value)&&value.split('/').every(p=>p&&p!=='.'&&p!=='..'&&!/[. ]$/.test(p)),'invalid_relative_path')
 return value
}
async function safePath(filename){
 const absolute=path.resolve(filename),root=path.parse(absolute).root
 let current=root
 for(const part of absolute.slice(root.length).split(path.sep).filter(Boolean)){
  current=path.join(current,part);check(!(await fs.lstat(current)).isSymbolicLink(),'symlink_not_allowed')
 }
 return absolute
}
async function read(filename,limit){
 const absolute=await safePath(filename),entry=await fs.lstat(absolute)
 check(entry.isFile()&&entry.nlink===1&&entry.size>0&&entry.size<=limit,'invalid_file_size_or_type')
 const handle=await fs.open(absolute,constants.O_RDONLY|(constants.O_NOFOLLOW||0)|(constants.O_NONBLOCK||0))
 try{
  const before=await handle.stat()
  check(before.isFile()&&before.nlink===1&&before.ino===entry.ino&&before.dev===entry.dev&&before.size===entry.size,'file_changed')
  const buffer=Buffer.alloc(before.size)
  for(let offset=0;offset<buffer.length;){const {bytesRead}=await handle.read(buffer,offset,buffer.length-offset,offset);check(bytesRead>0,'file_changed');offset+=bytesRead}
  const after=await handle.stat(),named=await fs.lstat(absolute)
  check(!named.isSymbolicLink()&&after.nlink===1&&named.nlink===1&&named.ino===before.ino&&named.dev===before.dev&&after.size===before.size&&after.mtimeMs===before.mtimeMs&&named.size===before.size&&named.mtimeMs===before.mtimeMs,'file_changed')
  await safePath(absolute)
  return buffer
 }finally{await handle.close()}
}
function validateLicense(license){
 check(license&&license.license==='CC-BY-4.0'&&license.usage==='research-only'&&typeof license.synthetic==='boolean','invalid_license')
 check(typeof license.attribution==='string'&&license.attribution.trim().length>0&&license.attribution.length<=2000,'attribution_required')
 check(typeof license.sourceUrl==='string'&&license.sourceUrl.length<=2000,'invalid_source_url')
 const url=new URL(license.sourceUrl)
 check(url.protocol==='https:'&&!url.username&&!url.password,'invalid_source_url')
 check(typeof license.retrievedAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(license.retrievedAt)&&Number.isFinite(Date.parse(license.retrievedAt))&&new Date(license.retrievedAt).toISOString()===license.retrievedAt.replace('Z','.000Z'),'invalid_retrieval_time')
 check(/^[a-f0-9]{64}$/.test(license.archiveSha256||''),'archive_hash_required')
}
function indexed(rows,limit){
 check(Array.isArray(rows)&&rows.length<=limit,'invalid_coco_array')
 const map=new Map()
 for(const row of rows){check(row&&integer(row.id)&&!map.has(row.id),'invalid_or_duplicate_id');map.set(row.id,row)}
 return map
}
async function inspect(root,licenseFile,options,deadline){
 root=await safePath(root);check((await fs.stat(root)).isDirectory(),'invalid_root')
 const licenseBytes=await read(path.join(root,relative(licenseFile)),LIMITS.jsonBytes),license=JSON.parse(licenseBytes)
 validateLicense(license)
 const samples=[],sources=[],seenHashes=new Set(),classCounts=Object.fromEntries(CLASSES.map(x=>[x,0]))
 const counts={images:0,annotations:0,crops:0,excludedCardBoxes:0,classes:classCounts,splits:{}}
 let totalBytes=licenseBytes.length,categorySignature
 for(const split of ['train','valid','test']){
  deadline()
  try{await fs.lstat(path.join(root,split))}catch(e){if(e.code==='ENOENT')continue;throw e}
  const annotationBytes=await read(path.join(root,split,'_annotations.coco.json'),LIMITS.jsonBytes)
  totalBytes+=annotationBytes.length;check(totalBytes<=LIMITS.totalBytes,'total_bytes_exceeded')
  sources.push({kind:'annotations',split,sha256:hash(annotationBytes)})
  const coco=JSON.parse(annotationBytes),images=indexed(coco.images,LIMITS.images),categories=indexed(coco.categories,4),annotations=indexed(coco.annotations,LIMITS.annotations)
  check(categories.size>0,'categories_required')
  const names=new Set()
  for(const category of categories.values()){check([...CLASSES,'Card'].includes(category.name)&&!names.has(category.name),'unknown_or_duplicate_category');names.add(category.name)}
  const signature=JSON.stringify([...categories].map(([id,c])=>[id,c.name]).sort((a,b)=>a[0]-b[0]))
  check(categorySignature===undefined||signature===categorySignature,'category_mapping_mismatch');categorySignature=signature
  counts.images+=images.size;counts.annotations+=annotations.size;counts.splits[split]={images:images.size,annotations:annotations.size}
  check(counts.images<=LIMITS.images&&counts.annotations<=LIMITS.annotations,'dataset_count_exceeded')
  const grouped=new Map(),boxes=new Set(),paths=new Set()
  for(const a of annotations.values()){
   check(images.has(a.image_id)&&categories.has(a.category_id),'unknown_annotation_reference')
   const image=images.get(a.image_id),b=a.bbox
   check(Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[0]>=0&&b[1]>=0&&b[2]>0&&b[3]>0&&b[0]+b[2]<=image.width&&b[1]+b[3]<=image.height,'invalid_bbox')
   check(a.iscrowd===undefined||a.iscrowd===0,'crowd_annotation_unsupported')
   const key=JSON.stringify([a.image_id,categories.get(a.category_id).name==='Card'?'card':'defect',b]);check(!boxes.has(key),'duplicate_or_conflicting_box');boxes.add(key)
   if(!grouped.has(a.image_id))grouped.set(a.image_id,[])
   grouped.get(a.image_id).push(a)
  }
  for(const image of images.values()){
   deadline()
   check(integer(image.width)&&integer(image.height)&&image.width>0&&image.height>0&&image.width*image.height<=LIMITS.pixels,'invalid_dimensions')
   const filename=relative(image.file_name),pathKey=filename.toLowerCase()
   check(!paths.has(pathKey),'duplicate_image_path');paths.add(pathKey)
   const bytes=await read(path.join(root,split,filename),LIMITS.imageBytes),sha256=hash(bytes)
   totalBytes+=bytes.length;check(totalBytes<=LIMITS.totalBytes,'total_bytes_exceeded')
   check(!seenHashes.has(sha256),'duplicate_image_content');seenHashes.add(sha256)
   const decoder=sharp(bytes,{limitInputPixels:LIMITS.pixels,failOn:'warning'}).timeout({seconds:10}),meta=await decoder.metadata()
   check(['jpeg','png','webp'].includes(meta.format)&&(meta.pages||1)===1&&(meta.orientation||1)===1,'unsupported_image')
   check(meta.width===image.width&&meta.height===image.height,'image_dimensions_mismatch')
   const decoded=await decoder.flatten({background:'#ffffff'}).toColourspace('srgb').removeAlpha().raw().toBuffer({resolveWithObject:true})
   check(decoded.info.channels===3,'invalid_decoded_channels')
   sources.push({kind:'image',split,id:image.id,fileName:filename,sha256})
   for(const a of grouped.get(image.id)||[]){
    deadline()
    const label=categories.get(a.category_id).name
    if(label==='Card'){counts.excludedCardBoxes++;continue}
    check(samples.length<options.maxSamples,'sample_limit_exceeded')
    const [x,y,w,h]=a.bbox,left=Math.floor(x),top=Math.floor(y)
    const pixels=await sharp(decoded.data,{raw:decoded.info}).extract({left,top,width:Math.ceil(x+w)-left,height:Math.ceil(y+h)-top}).resize(16,16,{fit:'fill',kernel:'lanczos3'}).raw().toBuffer()
    const features=Float64Array.from([...pixels,255],(v,i)=>i===768?1:(v/255-0.5)/Math.sqrt(768))
    samples.push({features,label:CLASSES.indexOf(label),split,fileName:filename});classCounts[label]++;counts.crops++
   }
  }
 }
 check(counts.images>0&&CLASSES.every(label=>classCounts[label]>0),'all_defect_classes_required')
 return {samples,license,licenseBytes,counts,sources,hashes:{data:hash(encode(sources)),license:hash(licenseBytes),preprocessing:hash(encode(PREPROCESSING))}}
}
function probabilities(weights,features){
 const scores=weights.map(row=>row.reduce((sum,w,i)=>sum+w*features[i],0)),max=Math.max(...scores),exps=scores.map(x=>Math.exp(x-max)),sum=exps.reduce((a,b)=>a+b,0)
 return exps.map(x=>x/sum)
}
function optimize(samples,epochs,deadline){
 const weights=CLASSES.map(()=>new Float64Array(769)),trace=[]
 let state=1337,steps=0
 const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
 const loss=()=>samples.reduce((sum,s)=>{deadline();return sum-Math.log(Math.max(1e-300,probabilities(weights,s.features)[s.label]))},0)/samples.length
 trace.push({epoch:0,trainingLoss:loss()})
 const order=samples.map((_,i)=>i)
 for(let epoch=1;epoch<=epochs;epoch++){
  for(let i=order.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
  for(const index of order){
   deadline();const s=samples[index],p=probabilities(weights,s.features)
   for(let c=0;c<3;c++){const gradient=p[c]-(c===s.label?1:0);for(let f=0;f<769;f++)weights[c][f]-=0.1*gradient*s.features[f]}
   steps++
  }
  trace.push({epoch,trainingLoss:loss()})
 }
 check(steps>0&&weights.every(row=>row.every(Number.isFinite))&&trace.every(row=>Number.isFinite(row.trainingLoss)),'optimization_failed')
 return {weights:weights.map(row=>Array.from(row)),trace,steps}
}
async function main(args){
 const [mode,root,licenseFile,...rest]=args
 check(['inspect','train'].includes(mode)&&root&&licenseFile,'usage_inspect_or_train_root_license_relative_output')
 const output=mode==='train'?rest.shift():null,options={epochs:20,maxSamples:5000,seconds:120},seen=new Set()
 check(mode!=='train'||output,'new_output_required')
 while(rest.length){const key=rest.shift(),value=Number(rest.shift());check(['--epochs','--max-samples','--seconds'].includes(key)&&!seen.has(key)&&Number.isSafeInteger(value)&&value>0,'invalid_option');seen.add(key);options[{'--epochs':'epochs','--max-samples':'maxSamples','--seconds':'seconds'}[key]]=value}
 check(options.epochs<=100&&options.maxSamples<=10000&&options.seconds<=600,'option_limit_exceeded')
 const start=Date.now(),deadline=()=>check(Date.now()-start<options.seconds*1000,'time_limit_exceeded')
 let target
 if(output){target=path.resolve(output);await safePath(path.dirname(target));try{await fs.lstat(target);throw Error('output_already_exists')}catch(e){if(e.code!=='ENOENT')throw e}}
 const data=await inspect(root,licenseFile,options,deadline)
 const report={schemaVersion:1,task:'provided-defect-crop-classification',algorithm:'from-scratch-linear-softmax',device:'cpu',dataUse:data.license.synthetic?'SOFTWARE TESTS ONLY':'UNVERIFIED REAL-DATA RESEARCH PILOT',modelTrained:false,releaseReady:false,inferenceReady:false,grade:null,pricing:null,metrics:null,metricsWithheldReason:'physical_card_grouping_unknown; no held-out evaluation',splitPolicy:'all-provided-splits-training-only',counts:data.counts,hashes:data.hashes,limits:{...LIMITS,...options},seed:1337,learningRate:0.1,preprocessing:PREPROCESSING,licenseVerification:'operator declaration; archive hash recorded, not verified against archive',environment:{node:process.version,sharp:sharp.versions.sharp,vips:sharp.versions.vips,platform:process.platform,arch:process.arch}}
 if(mode==='inspect')return report
 const trained=optimize(data.samples,options.epochs,deadline)
 const model={schemaVersion:1,task:report.task,dataUse:report.dataUse,releaseReady:false,inferenceReady:false,grade:null,pricing:null,classes:CLASSES,preprocessing:PREPROCESSING,weights:trained.weights}
 const modelBytes=encode(model)
 Object.assign(report,{modelTrained:true,optimizationSteps:trained.steps,trace:trained.trace,elapsedMs:Date.now()-start})
 report.hashes.model=hash(modelBytes)
 deadline();await safePath(path.dirname(target));await fs.mkdir(target,{mode:0o700})
 for(const [file,contents] of [['weights.json',modelBytes],['license.json',data.licenseBytes],['data-hashes.json',encode(data.sources)],['run.json',encode(report)]]){
  await safePath(target);await fs.writeFile(path.join(target,file),contents,{flag:'wx',mode:0o600})
 }
 return report
}
if(require.main===module)main(process.argv.slice(2)).then(result=>console.log(encode(result))).catch(error=>{
 const code=/^[a-z][a-z0-9_]{0,90}$/.test(error.message||'')?error.message:'input_or_file_operation_failed'
 console.error(JSON.stringify({valid:false,modelTrained:false,releaseReady:false,inferenceReady:false,grade:null,pricing:null,code}));process.exitCode=1
})
module.exports={main,inspect,optimize,probabilities,PREPROCESSING,CLASSES,safePath}
