const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const os=require('node:os')
const path=require('node:path')
const {execFile}=require('node:child_process')
const {promisify}=require('node:util')
const {createHash}=require('node:crypto')
const sharp=require('sharp')
const exec=promisify(execFile), script=path.resolve(__dirname,'../scripts/train-card-damage-pilot.cjs')
async function fixture(t){
 const d=await fs.mkdtemp(path.join(os.tmpdir(),'damage-pilot-'))
 t.after(()=>fs.rm(d,{recursive:true,force:true}))
 await fs.mkdir(path.join(d,'train'))
 const coco={images:[],categories:['Scratch','Corner Wear','Edge Wear','Card'].map((name,id)=>({id,name})),annotations:[]}
 for(let id=0;id<3;id++){
  await sharp({create:{width:20,height:20,channels:3,background:['red','green','blue'][id]}}).png().toFile(path.join(d,'train',`${id}.png`))
  coco.images.push({id,file_name:`${id}.png`,width:20,height:20})
  coco.annotations.push({id,image_id:id,category_id:id,bbox:[0,0,20,20]})
 }
 coco.annotations.push({id:3,image_id:0,category_id:3,bbox:[0,0,20,20]})
 const license={sourceUrl:'https://example.org/software-test-only',license:'CC-BY-4.0',attribution:'SOFTWARE TESTS ONLY: generated solid colors',retrievedAt:'2026-12-04T00:00:00Z',archiveSha256:'0'.repeat(64),usage:'research-only',synthetic:true}
 await fs.writeFile(path.join(d,'license.json'),JSON.stringify(license))
 await save(d,coco)
 return {d,coco}
}
const save=(d,coco)=>fs.writeFile(path.join(d,'train','_annotations.coco.json'),JSON.stringify(coco))
async function run(d,mode='inspect',out='out',extra=[]){
 try{const r=await exec(process.execPath,[script,mode,d,'license.json',...(mode==='train'?[path.join(d,out)]:[]),...extra],{timeout:30000});return {code:0,...r,data:JSON.parse(r.stdout)}}
 catch(e){return {code:e.code,stdout:e.stdout||'',stderr:e.stderr||''}}
}
test('SOFTWARE TESTS ONLY: inspect excludes Card and train performs deterministic optimization without release claims',async t=>{
 const {d}=await fixture(t), inspected=await run(d)
 assert.equal(inspected.code,0,inspected.stderr)
 assert.equal(inspected.data.modelTrained,false)
 assert.equal(inspected.data.counts.crops,3)
 assert.equal(inspected.data.counts.excludedCardBoxes,1)
 const a=await run(d,'train','a'),b=await run(d,'train','b')
 assert.equal(a.code,0,a.stderr);assert.equal(b.code,0,b.stderr)
 const report=JSON.parse(await fs.readFile(path.join(d,'a','run.json')))
 const weights=JSON.parse(await fs.readFile(path.join(d,'a','weights.json')))
 assert.equal(report.modelTrained,true);assert.equal(report.releaseReady,false);assert.equal(report.inferenceReady,false)
 assert.equal(report.grade,null);assert.equal(report.pricing,null);assert.equal(report.metrics,null)
 assert.equal(report.dataUse,'SOFTWARE TESTS ONLY')
 assert.ok(report.trace.at(-1).trainingLoss<report.trace[0].trainingLoss)
 assert.ok(weights.weights.flat().some(x=>x!==0));assert.ok(report.optimizationSteps>0)
 assert.deepEqual(await fs.readFile(path.join(d,'a','weights.json')),await fs.readFile(path.join(d,'b','weights.json')))
 assert.match(report.hashes.model,/^[a-f0-9]{64}$/)
 assert.notEqual((await run(d,'train','a')).code,0)
 for(const [key,file] of [['model','weights.json'],['license','license.json'],['data','data-hashes.json']])assert.equal(report.hashes[key],createHash('sha256').update(await fs.readFile(path.join(d,'a',file))).digest('hex'))
 if(process.env.PILOT_TEST_EVIDENCE_DIR)await fs.cp(d,path.join(process.env.PILOT_TEST_EVIDENCE_DIR,'software-test-fixture'),{recursive:true,errorOnExist:true,force:false})
 t.diagnostic(`SOFTWARE TESTS ONLY: loss ${report.trace[0].trainingLoss} -> ${report.trace.at(-1).trainingLoss}; steps ${report.optimizationSteps}; weights SHA256 ${report.hashes.model}`)
})
test('invalid license, unknown labels, duplicate IDs and unsafe boxes fail before creating output',async t=>{
 for(const mutate of [x=>x.categories[0].name='unknown',x=>x.images.push({...x.images[0]}),x=>x.annotations.push({...x.annotations[0]}),x=>x.annotations[0].category_id=99,x=>x.annotations[0].image_id=99,x=>x.annotations[0].bbox=[19,0,2,2],x=>x.annotations[0].bbox=[0,0,0,2],x=>x.images[0].width=21]){
  const {d,coco}=await fixture(t);mutate(coco);await save(d,coco)
  const r=await run(d,'train');assert.equal(r.code,1);assert.match(r.stderr,/unknown_or_duplicate_category|invalid_or_duplicate_id|unknown_annotation_reference|invalid_bbox|image_dimensions_mismatch/);await assert.rejects(fs.stat(path.join(d,'out')))
 }
 const {d}=await fixture(t);await fs.unlink(path.join(d,'license.json'));assert.notEqual((await run(d)).code,0)
})
test('license attestations, JSON/pixel/sample bounds and duplicate image bytes are enforced',async t=>{
 for(const patch of [{license:'unknown'},{usage:'commercial'},{synthetic:undefined},{attribution:''},{sourceUrl:'file:///PRIVATE'},{archiveSha256:'invalid'},{retrievedAt:'2026-02-30T00:00:00Z'}]){
  const {d}=await fixture(t),file=path.join(d,'license.json'),license=JSON.parse(await fs.readFile(file));await fs.writeFile(file,JSON.stringify({...license,...patch}));assert.equal((await run(d)).code,1)
 }
 const {d,coco}=await fixture(t)
 assert.match((await run(d,'inspect','unused',['--max-samples','2'])).stderr,/sample_limit_exceeded/)
 await fs.copyFile(path.join(d,'train','0.png'),path.join(d,'train','1.png'));assert.match((await run(d)).stderr,/duplicate_image_content/)
 coco.images[0].width=20000001;await save(d,coco);assert.match((await run(d)).stderr,/invalid_dimensions/)
 await fs.writeFile(path.join(d,'train','_annotations.coco.json'),' '.repeat(8*1024*1024+1));assert.match((await run(d)).stderr,/invalid_file_size_or_type/)
})
test('unsafe image paths, linked files, corrupt decodes and size limits fail without leaking private paths',async t=>{
 for(const filename of ['../PRIVATE.png','/PRIVATE.png','C:/PRIVATE.png','a\\PRIVATE.png']){
  const {d,coco}=await fixture(t);coco.images[0].file_name=filename;await save(d,coco)
  const r=await run(d);assert.notEqual(r.code,0);assert.equal(r.stderr.includes('PRIVATE'),false)
 }
 for(const change of [async d=>fs.link(path.join(d,'train','0.png'),path.join(d,'linked.png')),async d=>fs.writeFile(path.join(d,'train','0.png'),'PRIVATE broken'),async d=>{const file=path.join(d,'train','0.png'),bytes=await fs.readFile(file);await fs.writeFile(file,bytes.subarray(0,bytes.length-20))},async d=>fs.writeFile(path.join(d,'train','0.png'),Buffer.alloc(25*1024*1024+1)),async d=>{await fs.rename(path.join(d,'train'),path.join(d,'real'));await fs.symlink(path.join(d,'real'),path.join(d,'train'),'junction')}]){
  const {d}=await fixture(t);await change(d);const r=await run(d);assert.notEqual(r.code,0);assert.equal(r.stderr.includes(d),false)
 }
})
test('all export splits are training-only and bounds cannot be disabled',async t=>{
 const {d}=await fixture(t);await fs.rename(path.join(d,'train'),path.join(d,'test'))
 const r=await run(d);assert.equal(r.code,0,r.stderr);assert.equal(r.data.splitPolicy,'all-provided-splits-training-only');assert.equal(r.data.metrics,null)
 for(const args of [['--epochs','0'],['--epochs','101'],['--max-samples','0'],['--seconds','601'],['--unknown','2']])assert.notEqual((await run(d,'train','out',args)).code,0)
})

test('source-group benchmark trains only train and keeps diagnostic holdouts separate from physical accuracy',async t=>{
 const {d,coco}=await fixture(t)
 for(const [split,tint] of [['valid',220],['test',200]]){
  await fs.mkdir(path.join(d,split));const copy=structuredClone(coco)
  for(const image of copy.images){image.file_name=split+'-'+image.id+'.png';const rgb=[0,0,0];rgb[image.id]=tint;await sharp({create:{width:20,height:20,channels:3,background:{r:rgb[0],g:rgb[1],b:rgb[2]}}}).png().toFile(path.join(d,split,image.file_name))}
  await fs.writeFile(path.join(d,split,'_annotations.coco.json'),JSON.stringify(copy))
 }
 const benchmark=path.resolve(__dirname,'../scripts/benchmark-card-damage.cjs'),out=path.join(d,'benchmark')
 await exec(process.execPath,[benchmark,d,'license.json',out,'--epochs','5'])
 const report=JSON.parse(await fs.readFile(path.join(out,'run.json')))
 assert.equal(report.optimizationSteps,15);assert.equal(report.validation.crops,3);assert.equal(report.test.crops,3)
 assert.equal(report.physicalAccuracyValidated,false);assert.equal(report.releaseReady,false);assert.equal(report.grade,null);assert.equal(report.pricing,null);assert.equal(report.dataUse,'SOFTWARE TESTS ONLY')
 const file=path.join(d,'valid','_annotations.coco.json'),v=JSON.parse(await fs.readFile(file));await fs.rename(path.join(d,'valid',v.images[0].file_name),path.join(d,'valid','0.png'));v.images[0].file_name='0.png';await fs.writeFile(file,JSON.stringify(v))
 await assert.rejects(exec(process.execPath,[benchmark,d,'license.json',path.join(d,'leaked')]),error=>error.stderr.includes('source_group_split_leakage'))
 await assert.rejects(fs.stat(path.join(d,'leaked')),{code:'ENOENT'})
})
