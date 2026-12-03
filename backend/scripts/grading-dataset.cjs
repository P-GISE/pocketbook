#!/usr/bin/env node
// Offline intake only: structural checks do not establish label truth or model accuracy.
const fs=require('node:fs/promises')
const {constants}=require('node:fs')
const path=require('node:path')
const {createHash,randomUUID}=require('node:crypto')
const sharp=require('sharp')
const MAX_JSON=1024*1024,MAX_IMAGE=25*1024*1024,MAX_PIXELS=20000000
const splits=new Set(['train','validation','test'])
const assessments=new Set(['no_damage_observed','damage_observed','unobservable','uncertain'])
const defects=new Set(['scratch','whitening','corner_damage','edge_wear','crease','stain','dent'])
const id=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(value)
const text=value=>typeof value==='string'&&value.trim().length>0&&value.length<=500
function check(value,code){if(!value)throw Error(code)}
function errorCode(error){
 if(typeof error.code==='string'&&/^[A-Z][A-Z0-9_]{0,79}$/.test(error.code))return error.code
 if(/^[a-z][a-z0-9_]{0,79}$/.test(error.message||''))return error.message
 return error instanceof SyntaxError?'invalid_json':'image_or_file_read_failed'
}
function relative(value){
 check(typeof value==='string'&&value.length>0&&value.length<=500&&!/[\\:\0]/.test(value)&&!path.isAbsolute(value),'invalid_relative_path')
 check(value.split('/').every(part=>part&&part!=='.'&&part!=='..'),'invalid_relative_path')
 return value
}
async function datasetRoot(directory){
 const root=path.resolve(directory),info=await fs.lstat(root)
 check(info.isDirectory()&&!info.isSymbolicLink(),'unsafe_dataset_root')
 return fs.realpath(root)
}
async function readFile(root,relativePath,limit){
 relative(relativePath)
 let current=root,entry
 for(const component of relativePath.split('/')){
  current=path.join(current,component)
  entry=await fs.lstat(current)
  check(!entry.isSymbolicLink(),'symlink_not_allowed')
 }
 check(entry.isFile()&&entry.nlink===1&&entry.size>0&&entry.size<=limit,'invalid_file_size_or_type')
 const handle=await fs.open(current,constants.O_RDONLY|(constants.O_NOFOLLOW||0)|(constants.O_NONBLOCK||0))
 try{
  const before=await handle.stat()
  check(before.isFile()&&before.nlink===1&&before.size>0&&before.size<=limit,'invalid_file_size_or_type')
  check(await fs.realpath(current)===current,'path_changed')
  const buffer=Buffer.alloc(before.size)
  let offset=0
  while(offset<buffer.length){const {bytesRead}=await handle.read(buffer,offset,buffer.length-offset,offset);check(bytesRead>0,'file_changed');offset+=bytesRead}
  const after=await handle.stat(),named=await fs.lstat(current)
  check(after.size===before.size&&after.mtimeMs===before.mtimeMs&&named.ino===before.ino&&named.dev===before.dev&&!named.isSymbolicLink(),'file_changed')
  return buffer
 }finally{await handle.close()}
}
async function jsonFile(root,file){return JSON.parse((await readFile(root,file,MAX_JSON)).toString('utf8'))}
async function inspectImage(root,file){
 const buffer=await readFile(root,file,MAX_IMAGE)
 const image=sharp(buffer,{limitInputPixels:MAX_PIXELS,failOn:'warning'}),meta=await image.metadata()
 check(['jpeg','png','webp'].includes(meta.format)&&(meta.pages||1)===1,'unsupported_image')
 const formats={'.jpg':'jpeg','.jpeg':'jpeg','.png':'png','.webp':'webp'}
 check(formats[path.extname(file).toLowerCase()]===meta.format,'image_extension_mismatch')
 check(Number.isSafeInteger(meta.width)&&Number.isSafeInteger(meta.height)&&meta.width*meta.height<=MAX_PIXELS,'invalid_dimensions')
 await image.stats()
 return {sha256:createHash('sha256').update(buffer).digest('hex'),width:meta.width,height:meta.height,format:meta.format,embeddedMetadata:!!(meta.exif||meta.xmp||meta.iptc),orientation:meta.orientation||1}
}
function region(value,width,height){
 check(value&&typeof value==='object'&&!Array.isArray(value),'invalid_region')
 const point=([x,y])=>Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&y>=0&&x<=width&&y<=height
 if(Array.isArray(value.box)&&value.polygon===undefined){
  const [x,y,w,h]=value.box
  check(value.box.length===4&&[x,y,w,h].every(Number.isFinite)&&w>0&&h>0&&point([x,y])&&point([x+w,y+h]),'region_out_of_bounds')
 }else{
  const points=value.polygon
  check(value.box===undefined&&Array.isArray(points)&&points.length>=3&&points.length<=100&&points.every(p=>Array.isArray(p)&&p.length===2&&point(p)),'invalid_polygon')
  const area=points.reduce((sum,p,index)=>{const q=points[(index+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1]},0)
  check(area!==0,'invalid_polygon')
 }
}
function reviewFields(card,draft){
 check(card.schemaVersion===1&&id(card.physicalCardId),'invalid_card_identity')
 check(card.catalogId===null||typeof card.catalogId==='string'&&card.catalogId.length<=200,'invalid_catalog_id')
 check(card.catalogId!==card.physicalCardId,'physical_id_is_catalog_id')
 check(card.split==='unassigned'||splits.has(card.split),'invalid_split')
 check(card.rights&&typeof card.rights.trainingAllowed==='boolean'&&typeof card.rights.basis==='string','invalid_rights')
 check(card.review&&['draft','reviewed','uncertain'].includes(card.review.status),'invalid_review')
 if(!draft){
  check(splits.has(card.split),'split_required')
  check(card.rights.trainingAllowed===true&&text(card.rights.basis),'training_rights_required')
  check(card.review.status==='reviewed'&&text(card.review.reviewerId)&&/^\d{4}-\d{2}-\d{2}$/.test(card.review.reviewedAt)&&new Date(card.review.reviewedAt).toISOString().slice(0,10)===card.review.reviewedAt,'human_review_required')
  check(card.capture&&text(card.capture.device)&&text(card.capture.lighting)&&['none','sleeve','toploader','unknown'].includes(card.capture.sleeve),'capture_conditions_required')
 }
 check(Array.isArray(card.images)&&card.images.length<=12,'invalid_image_list')
}
async function validate(directory,{draft=false}={}){
 const errors=[],summary={schemaVersion:1,mode:draft?'draft':'reviewed',cards:0,images:0,splits:{train:0,validation:0,test:0,unassigned:0},modelTrained:false}
 try{
  const root=await datasetRoot(directory),manifest=await jsonFile(root,'dataset.json')
  check(manifest.schemaVersion===1&&Array.isArray(manifest.cards)&&manifest.cards.length>0&&manifest.cards.length<=1000,'invalid_dataset_manifest')
  const physical=new Set(),hashes=new Map(),entries=new Set()
  for(const file of manifest.cards){
   try{
    relative(file);check(!entries.has(file),'duplicate_card_entry');entries.add(file)
    const card=await jsonFile(root,file);reviewFields(card,draft)
    check(!physical.has(card.physicalCardId),'duplicate_physical_card');physical.add(card.physicalCardId)
    summary.cards++;summary.splits[card.split]++
    const imageIds=new Set(),views=new Set()
    for(const image of card.images){
     try{
      check(image&&id(image.imageId)&&!imageIds.has(image.imageId),'invalid_or_duplicate_image_id');imageIds.add(image.imageId)
      check(['front','back'].includes(image.side)&&['straight','angled','detail'].includes(image.view),'invalid_image_view')
      check(image.split===undefined||image.split===card.split,'physical_card_split_leakage')
      const imagePath=path.posix.join(path.posix.dirname(file),relative(image.file))
      const actual=await inspectImage(root,imagePath)
      check(image.sha256===actual.sha256&&image.width===actual.width&&image.height===actual.height,'image_metadata_mismatch')
      const previous=hashes.get(actual.sha256)
      check(!previous,previous&&previous.split!==card.split?'photo_split_leakage':'duplicate_photo')
      hashes.set(actual.sha256,{split:card.split,physicalCardId:card.physicalCardId})
      check(assessments.has(image.assessment),'image_assessment_required')
      check(Array.isArray(image.findings)&&image.findings.length<=200,'invalid_findings')
      check(image.assessment!=='damage_observed'||image.findings.length>0,'damage_regions_required')
      check(!['no_damage_observed','unobservable'].includes(image.assessment)||image.findings.length===0,'inconsistent_findings')
      check(!['uncertain','unobservable'].includes(image.assessment)||text(image.reason),'observation_reason_required')
      for(const finding of image.findings){
       check(finding&&defects.has(finding.kind)&&['minor','moderate','severe'].includes(finding.severity),'invalid_finding')
       region(finding.region,actual.width,actual.height)
      }
      if(image.view==='detail')check(id(image.parentImageId)&&card.images.some(parent=>parent.imageId===image.parentImageId&&parent.side===image.side&&parent.view!=='detail'),'detail_parent_required')
      if(!draft){check(!actual.embeddedMetadata&&actual.orientation===1,'strip_embedded_metadata_before_intake');check(image.view!=='straight'||image.wholeCardVisible===true,'whole_card_visibility_required')}
      views.add(image.side+':'+image.view);summary.images++
     }catch(error){errors.push({card:file,imageId:id(image?.imageId)?image.imageId:null,code:errorCode(error)})}
    }
    if(!draft)check(views.has('front:straight')&&views.has('back:straight')&&(views.has('front:angled')||views.has('back:angled')),'front_back_and_angled_required')
   }catch(error){errors.push({card:typeof file==='string'&&file.length<=500?file:null,code:errorCode(error)})}
  }
 }catch(error){errors.push({code:errorCode(error)})}
 return {...summary,valid:errors.length===0,readyForDatasetReview:errors.length===0&&!draft,errors}
}
async function init(directory){
 const target=path.resolve(directory)
 await fs.mkdir(target,{recursive:false})
 const physicalCardId='card-'+randomUUID(),cardDirectory=path.join(target,physicalCardId)
  await fs.mkdir(cardDirectory)
  const card={schemaVersion:1,physicalCardId,catalogId:null,split:'unassigned',rights:{trainingAllowed:false,basis:''},review:{status:'draft',reviewerId:'',reviewedAt:''},capture:{device:'',lighting:'',sleeve:'unknown'},images:[]}
  await fs.writeFile(path.join(cardDirectory,'labels.json'),JSON.stringify(card,null,2)+'\n',{flag:'wx'})
  await fs.writeFile(path.join(target,'dataset.json'),JSON.stringify({schemaVersion:1,cards:[physicalCardId+'/labels.json']},null,2)+'\n',{flag:'wx'})
 return {created:true,physicalCardId,draft:true,photosCreated:0}
}
async function main(args){
 const [action,directory,...extra]=args
 if(!action||action==='--help')return {scope:'offline-intake-only',usage:['init NEW_DIRECTORY','inspect DATASET_ROOT RELATIVE_IMAGE','validate DATASET_ROOT [--draft]']}
 check(directory,'dataset_directory_required')
 if(action==='init'){check(extra.length===0,'unexpected_arguments');return init(directory)}
 if(action==='inspect'){check(extra.length===1,'relative_image_required');return inspectImage(await datasetRoot(directory),relative(extra[0]))}
 check(action==='validate'&&(extra.length===0||extra.length===1&&extra[0]==='--draft'),'unexpected_arguments')
 return validate(directory,{draft:extra[0]==='--draft'})
}
if(require.main===module)main(process.argv.slice(2)).then(result=>{console.log(JSON.stringify(result,null,2));if(result.valid===false)process.exitCode=1}).catch(error=>{console.error(JSON.stringify({valid:false,code:errorCode(error)}));process.exitCode=1})
module.exports={init,inspectImage,validate,main}
