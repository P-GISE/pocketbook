const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const os=require('node:os')
const path=require('node:path')
const sharp=require('sharp')
const {init,inspectImage,validate,main}=require('../scripts/grading-dataset.cjs')

async function fixture(t){
 const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'grading-intake-'))
 t.after(()=>fs.rm(temporary,{recursive:true,force:true}))
 const root=path.join(temporary,'dataset'),created=await init(root)
 const file=created.physicalCardId+'/labels.json'
 const card=JSON.parse(await fs.readFile(path.join(root,file),'utf8'))
 Object.assign(card,{split:'train',rights:{trainingAllowed:true,basis:'Synthetic code-test fixture only'},review:{status:'reviewed',reviewerId:'test-reviewer',reviewedAt:'2026-12-03'},capture:{device:'synthetic-test',lighting:'synthetic-test',sleeve:'none'}})
 for(const [index,[side,view]] of [['front','straight'],['back','straight'],['front','angled']].entries()){
  const name=side+'-'+view+'.jpg',relative=created.physicalCardId+'/'+name
  await sharp({create:{width:32+index,height:44,channels:3,background:{r:30+index*30,g:80,b:120}}}).jpeg().toFile(path.join(root,relative))
  const metadata=await inspectImage(root,relative)
  card.images.push({imageId:'image-'+index,side,view,file:name,sha256:metadata.sha256,width:metadata.width,height:metadata.height,assessment:'no_damage_observed',wholeCardVisible:true,findings:[]})
 }
 const save=()=>fs.writeFile(path.join(root,file),JSON.stringify(card))
 await save()
 return {root,temporary,file,card,save}
}

test('empty explicit new target creates drafts only and never overwrites an existing directory',async t=>{
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'grading-init-'));t.after(()=>fs.rm(temp,{recursive:true,force:true}))
 const root=path.join(temp,'new'),result=await main(['init',root])
 assert.equal(result.photosCreated,0)
 assert.equal((await validate(root,{draft:true})).valid,true)
 assert.equal((await validate(root)).readyForDatasetReview,false)
 await assert.rejects(init(root),{code:'EEXIST'})
})
test('actual JPEG bytes, dimensions, human rights/review and all required views pass intake',async t=>{
 const f=await fixture(t),result=await validate(f.root)
 assert.deepEqual(result.errors,[])
 assert.equal(result.cards,1);assert.equal(result.images,3)
 assert.equal(result.readyForDatasetReview,true);assert.equal(result.modelTrained,false)
 const metadata=await main(['inspect',f.root,f.card.physicalCardId+'/front-straight.jpg'])
 assert.equal(metadata.format,'jpeg');assert.equal(metadata.width,32)
 f.card.images[0].assessment='damage_observed'
 f.card.images[0].findings=[{kind:'scratch',severity:'minor',region:{polygon:[[1,1],[5,1],[4,5]]}}]
 await f.save();assert.equal((await validate(f.root)).valid,true)
})
test('rights, review and capture are required rather than inferred from image appearance',async t=>{
 const f=await fixture(t)
 for(const [mutate,expected] of [
  [()=>{f.card.rights.trainingAllowed=false},'training_rights_required'],
  [()=>{f.card.rights.trainingAllowed=true;f.card.review.status='uncertain'},'human_review_required'],
  [()=>{f.card.review.status='reviewed';f.card.capture.device=''},'capture_conditions_required']
 ]){mutate();await f.save();assert.ok((await validate(f.root)).errors.some(e=>e.code===expected))}
})
test('observed damage needs bounded regions and invisible areas need explicit uncertainty reasons',async t=>{
 const f=await fixture(t),image=f.card.images[0]
 image.assessment='damage_observed';image.findings=[{kind:'scratch',severity:'minor',region:{box:[31,1,5,2]}}]
 await f.save();assert.ok((await validate(f.root)).errors.some(e=>e.code==='region_out_of_bounds'))
 image.findings=[];await f.save();assert.ok((await validate(f.root)).errors.some(e=>e.code==='damage_regions_required'))
 image.assessment='unobservable';await f.save();assert.ok((await validate(f.root)).errors.some(e=>e.code==='observation_reason_required'))
 image.reason='synthetic glare test';await f.save();assert.equal((await validate(f.root)).valid,true)
})
test('hash mismatch, missing sides, image split mismatch and duplicate physical identities fail',async t=>{
 const f=await fixture(t),original=f.card.images[0].sha256
 f.card.images[0].sha256='0'.repeat(64);await f.save()
 assert.ok((await validate(f.root)).errors.some(e=>e.code==='image_metadata_mismatch'))
 f.card.images[0].sha256=original;f.card.images[0].split='test';await f.save()
 assert.ok((await validate(f.root)).errors.some(e=>e.code==='physical_card_split_leakage'))
 delete f.card.images[0].split
 f.card.images=f.card.images.filter(i=>i.side==='front');await f.save()
 assert.ok((await validate(f.root)).errors.some(e=>e.code==='front_back_and_angled_required'))
 const duplicate='duplicate-labels.json'
 await fs.writeFile(path.join(f.root,duplicate),JSON.stringify(f.card))
 await fs.writeFile(path.join(f.root,'dataset.json'),JSON.stringify({schemaVersion:1,cards:[f.file,duplicate]}))
 assert.ok((await validate(f.root)).errors.some(e=>e.code==='duplicate_physical_card'))
})
test('identical actual photo bytes cannot cross train and test under different card IDs',async t=>{
 const f=await fixture(t)
 const duplicate=JSON.parse(JSON.stringify(f.card));duplicate.physicalCardId='different-physical-card';duplicate.split='test'
 duplicate.images=duplicate.images.map(image=>({...image,file:f.card.physicalCardId+'/'+image.file}))
 await fs.writeFile(path.join(f.root,'other.json'),JSON.stringify(duplicate))
 await fs.writeFile(path.join(f.root,'dataset.json'),JSON.stringify({schemaVersion:1,cards:[f.file,'other.json']}))
 assert.ok((await validate(f.root)).errors.some(e=>e.code==='photo_split_leakage'))
})
test('relative traversal, absolute paths, directory junctions and non-images are rejected',async t=>{
 const f=await fixture(t)
 for(const bad of ['../escape.jpg','/etc/passwd','C:\\photos\\card.jpg','photo:stream'])await assert.rejects(inspectImage(f.root,bad))
 await fs.writeFile(path.join(f.root,'not-image.jpg'),'not a photograph')
 await assert.rejects(inspectImage(f.root,'not-image.jpg'))
 const outside=path.join(f.temporary,'outside');await fs.mkdir(outside)
 await fs.copyFile(path.join(f.root,f.card.physicalCardId,f.card.images[0].file),path.join(outside,'photo.jpg'))
 await fs.symlink(outside,path.join(f.root,'escape'),'junction')
 await assert.rejects(inspectImage(f.root,'escape/photo.jpg'),/symlink_not_allowed/)
})
test('file extension mismatch, unchanged embedded metadata and corrupt/truncated pixels fail',async t=>{
 const f=await fixture(t),image=f.card.images[0],rel=f.card.physicalCardId+'/'+image.file
 await sharp({create:{width:32,height:44,channels:3,background:'red'}}).jpeg().withMetadata().toFile(path.join(f.root,f.card.physicalCardId,'metadata.jpg'))
 const meta=await inspectImage(f.root,f.card.physicalCardId+'/metadata.jpg')
 Object.assign(image,{file:'metadata.jpg',sha256:meta.sha256,width:meta.width,height:meta.height})
 await f.save();assert.ok((await validate(f.root)).errors.some(e=>e.code==='strip_embedded_metadata_before_intake'))
 await fs.copyFile(path.join(f.root,rel),path.join(f.root,'wrong.png'))
 await assert.rejects(inspectImage(f.root,'wrong.png'),/image_extension_mismatch/)
 const bytes=await fs.readFile(path.join(f.root,rel));await fs.writeFile(path.join(f.root,'broken.jpg'),bytes.subarray(0,Math.floor(bytes.length/2)))
 await assert.rejects(inspectImage(f.root,'broken.jpg'))
})
