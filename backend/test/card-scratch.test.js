const test=require('node:test'),assert=require('node:assert/strict')
const {train,predict,evaluate,splitGroups}=require('../scripts/benchmark-card-scratch.cjs')
test('scratch model learns a separable signal and reports missed scratches',()=>{
 const samples=[{features:[-1,1],label:0},{features:[-0.8,1],label:0},{features:[1,1],label:1},{features:[0.8,1],label:1}]
 const model=train(samples,30,true);assert.ok(predict(model,[1,1])>0.8);assert.ok(predict(model,[-1,1])<0.2)
 const metrics=evaluate([{features:[1,1],label:1},{features:[-1,1],label:1},{features:[-1,1],label:0}],model)
 assert.equal(metrics.confusion.fn,1);assert.equal(metrics.recall,0.5)
})
test('source names and duplicate fingerprints share a single split',()=>{
 const result=splitGroups([{file:'a.jpg.rf.1.jpg',hash:'h1',perceptual:'0000000000000000'},{file:'a.jpg.rf.2.jpg',hash:'h2',perceptual:'ffffffffffffffff'},{file:'b.jpg.rf.3.jpg',hash:'h3',perceptual:'0000000000000001'}]);assert.equal(result[0].group,result[1].group);assert.equal(result[0].group,result[2].group);assert.equal(result[0].split,result[2].split)
})
test('CLI emits parseable artifacts after full decode and separates unlabeled exports',async()=>{
 const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),sharp=require('sharp'),{main}=require('../scripts/benchmark-card-scratch.cjs'),dir=await fs.mkdtemp(path.join(os.tmpdir(),'scratch-test-'))
 try{
  for(const split of ['train','valid','test']){await fs.mkdir(path.join(dir,split));const images=[],annotations=[]
   for(let i=0;i<15;i++){let state=300+i+split.charCodeAt(0)*1000;const pixels=Buffer.alloc(16*16*3);for(let j=0;j<pixels.length;j++){state=(Math.imul(state,1664525)+1013904223)>>>0;pixels[j]=state>>>24}const filename=split+'-'+i+'.jpg';await sharp(pixels,{raw:{width:16,height:16,channels:3}}).jpeg().toFile(path.join(dir,split,filename));images.push({id:i,file_name:filename,width:16,height:16});annotations.push({id:i*2,image_id:i,category_id:1,bbox:[0,0,8,8]},{id:i*2+1,image_id:i,category_id:2,bbox:[8,8,8,8]})}
   await fs.writeFile(path.join(dir,split,'_annotations.coco.json'),JSON.stringify({images,annotations,categories:[{id:1,name:'scratch'},{id:2,name:'edge-wear'}]}))
  }
  await fs.mkdir(path.join(dir,'export'));await fs.copyFile(path.join(dir,'train','train-0.jpg'),path.join(dir,'export','unlabelled.jpg'));const output=path.join(dir,'output'),report=await main([dir,output]);assert.equal(report.releaseReady,false);assert.ok(report.annotationHashes,'annotation hashes required');assert.deepEqual(report.annotationHashes,Object.fromEntries(await Promise.all(['train','valid','test'].map(async split=>[split+'/_annotations.coco.json',require('node:crypto').createHash('sha256').update(await fs.readFile(path.join(dir,split,'_annotations.coco.json'))).digest('hex')]))));assert.equal(report.annotationHashes['train/_annotations.coco.json'],require('node:crypto').createHash('sha256').update(await fs.readFile(path.join(dir,'train','_annotations.coco.json'))).digest('hex'));assert.equal(report.audit.images,46);assert.equal(report.audit.unlabelledImages,1);assert.equal(Object.values(report.splitCrops).reduce((n,s)=>n+s.total,0),60);assert.equal(report.frozenSelection.frozenBeforeTest,true);assert.equal(JSON.parse(await fs.readFile(path.join(output,'run.json'),'utf8')).modelTrained,true);assert.equal(JSON.parse(await fs.readFile(path.join(output,'selection-before-test.json'),'utf8')).threshold,.5);assert.ok(report.test.crops>0);await assert.rejects(main([dir,output]),/output_already_exists/);await fs.writeFile(path.join(dir,'export','_annotations.coco.json'),JSON.stringify({images:[{id:0,file_name:'unlabelled.jpg',width:16,height:16}],annotations:[{id:0,image_id:0,category_id:1,bbox:[0,0,8,8]},{id:1,image_id:0,category_id:2,bbox:[8,8,8,8]}],categories:[{id:1,name:'scratch'},{id:2,name:'edge-wear'}]}));const withExport=await main([dir,path.join(dir,'output-labelled-export')]);assert.equal(withExport.audit.labelledImages,46);assert.equal(withExport.audit.unlabelledImages,0);assert.equal(withExport.audit.classCounts.scratch,46);assert.deepEqual(Object.keys(withExport.annotationHashes).sort(),['export','test','train','valid'].map(split=>split+'/_annotations.coco.json'));assert.equal(withExport.annotationHashes['export/_annotations.coco.json'],require('node:crypto').createHash('sha256').update(await fs.readFile(path.join(dir,'export','_annotations.coco.json'))).digest('hex'))
 }finally{await fs.rm(dir,{recursive:true,force:true})}
})
test('matching front/rear physical-source names stay in one group',()=>{
 const result=splitGroups([{file:'front.jpg',sourceName:'CARD_122000549_front.jpg',hash:'ha',perceptual:'0000000000000000'},{file:'rear.jpg',sourceName:'CARD_122000549_rear_jpg',hash:'hb',perceptual:'ffffffffffffffff'}]);assert.equal(result[0].group,result[1].group)
})
test('relative image paths reject backslashes on every platform',()=>{
 const {safeRelative}=require('../scripts/benchmark-card-scratch.cjs'),backslash=String.fromCharCode(92)
 assert.equal(safeRelative('train/card.jpg'),'train/card.jpg')
 for(const value of ['train/bad'+backslash+'image.jpg','train/'+backslash+'..'+backslash+'escape.jpg','../escape.jpg','C:/escape.jpg','train/'+String.fromCharCode(0)+'.jpg'])assert.throws(()=>safeRelative(value),/invalid_path/)
})
test('CLI rejects an existing literal-backslash COCO image before reading it',{skip:process.platform==='win32'},async()=>{
 const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),sharp=require('sharp'),{spawnSync}=require('node:child_process'),dir=await fs.mkdtemp(path.join(os.tmpdir(),'scratch-backslash-'))
 try{
  await fs.mkdir(path.join(dir,'train'));const filename='bad'+String.fromCharCode(92)+'image.jpg'
  await sharp({create:{width:16,height:16,channels:3,background:'#abcdef'}}).jpeg().toFile(path.join(dir,'train',filename))
  await fs.writeFile(path.join(dir,'train','_annotations.coco.json'),JSON.stringify({images:[{id:0,file_name:filename,width:16,height:16}],annotations:[],categories:[]}))
  assert.ok((await fs.stat(path.join(dir,'train',filename))).isFile())
  const output=path.join(dir,'output'),result=spawnSync(process.execPath,[path.resolve(__dirname,'../scripts/benchmark-card-scratch.cjs'),dir,output],{encoding:'utf8'})
  assert.equal(result.status,1);assert.equal(JSON.parse(result.stderr).code,'invalid_path');await assert.rejects(fs.stat(output),{code:'ENOENT'})
 }finally{await fs.rm(dir,{recursive:true,force:true})}
})
