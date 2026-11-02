const {test}=require('node:test'),assert=require('node:assert/strict'),sharp=require('sharp')
const {fingerprint}=require('../lib/image-features'),{edgeDescriptor}=require('../lib/card-edges'),{createRecognizer,textEvidence}=require('../lib/recognition')
async function fixture(){
 const image=await sharp(Buffer.from('<svg width="900" height="1260"><rect width="900" height="1260" fill="white"/><path d="M430 50h130v45H430z" fill="#79a8bf"/><circle cx="458" cy="71" r="15" fill="black"/><path d="M485 45l55 55m0-55l-55 55" stroke="black" stroke-width="7"/><circle cx="300" cy="400" r="150" fill="black"/></svg>')).png().toBuffer()
 const blank=await sharp({create:{width:160,height:85,channels:3,background:'#d6bc2d'}}).png().toBuffer()
 const occluded=await sharp(image).composite([{input:blank,left:420,top:35}]).png().toBuffer()
 return {image,occluded,features:await fingerprint(image),edges:await edgeDescriptor(image)}
}
test('reference-region badge evidence accepts matching pixels and rejects a locally hidden badge',async()=>{
 const {exBadgeEvidence}=require('../lib/card-badges'),{image,occluded}=await fixture()
 const evidence=await exBadgeEvidence(image,image);assert.equal(evidence.label,'ex');assert.equal(evidence.method,'reference-region');assert.equal(evidence.visualScore,1);assert.equal(evidence.edgeScore,1)
 assert.equal(await exBadgeEvidence(occluded,image),null)
})
function database(card,edges,image){
 const imageReads=[]
 return {imageReads,pool:{getConnection:async()=>({async query(sql,args){
  if(sql.includes('SELECT image_data')){imageReads.push(args[0]);return [[image===undefined?{card_id:card.id}:{image_data:image}]]}
  if(sql.includes('edge_bits'))return [[{card_id:card.id,edge_bits:edges.bits}]]
  return [[card]]
 },release(){},destroy(){}})}}
}
test('an unread ex suffix requires both visual badge evidence and the raw long name stem',async()=>{
 const {image,features,edges}=await fixture(),card={id:6,name:'タケルライコex',setCode:'SV5K',language:'ja',number:'100',total:71,fingerprint:features}
 const {pool,imageReads}=database(card,edges,image),ocr={title:'タケ ル ラ イコ',footer:'',confidence:88}
 const result=await createRecognizer({pool,readText:async()=>ocr})(image),first=result.candidates[0]
 assert.equal(first.badgeEvidence.label,'ex');assert.equal(first.evidence.badgeBackedName,true);assert.equal(first.evidence.nameScore,.85);assert.equal(result.method,'ocr+edges');assert.deepEqual(imageReads,[6]);assert.equal(ocr.title,'タケ ル ラ イコ')
 const missing=await createRecognizer({pool:database(card,edges).pool,readText:async()=>ocr})(image)
 assert.equal(missing.candidates[0].badgeEvidence,undefined);assert.equal(missing.method,'image-candidates')
 const noStem=await createRecognizer({pool:database(card,edges,image).pool,readText:async()=>({...ocr,title:'unreadable'})})(image)
 assert.equal(noStem.method,'image-candidates');assert.equal(noStem.candidates[0].evidence.nameScore,0)
})
test('non-ex and weak whole-card candidates do not read a badge reference',async()=>{
 const {image,features,edges}=await fixture()
 for(const [name,fingerprint,bits] of [['ロゼリア',features,edges.bits],['タケルライコex',{...features,hash:features.hash.map(x=>1-x)},edges.bits],['タケルライコex',features,Buffer.alloc(2880)]]){
  const {pool,imageReads}=database({id:6,name,setCode:'SV5K',language:'ja',number:'100',total:71,fingerprint},{bits},image)
  const r=await createRecognizer({pool,readText:async()=>({title:'',footer:'',confidence:0})})(image)
  assert.equal(r.candidates[0].badgeEvidence,undefined);assert.equal(imageReads.length,0)
 }
})
test('verified ex appearance never overrides a collector-number conflict or changes OCR text',async()=>{
 const {image,features,edges}=await fixture(),card={id:6,name:'タケルライコex',setCode:'SV5K',language:'ja',number:'100',total:71,fingerprint:features},ocr={title:'タケ ル ラ イコ',footer:'099/071',confidence:88}
 const r=await createRecognizer({pool:database(card,edges,image).pool,readText:async()=>ocr})(image)
 assert.equal(r.candidates[0].badgeEvidence.label,'ex');assert.equal(r.candidates[0].evidence.numberConflict,true);assert.equal(r.method,'image-candidates');assert.equal(r.ocr.title,ocr.title)
 assert.equal(textEvidence({title:'날 뛰 는 우 레 <',footer:''},{name:'날뛰는우레 ex',number:'100',total:71}).nameScore,0)
})
test('only the top visual candidate receives one badge-region comparison',async()=>{
 const {image,features,edges}=await fixture(),imageReads=[],cards=[{id:3,name:'날뛰는우레 ex',setCode:'SV5K',language:'ko',number:'100',total:71,fingerprint:features},{id:6,name:'タケルライコex',setCode:'SV5K',language:'ja',number:'100',total:71,fingerprint:features}]
 const pool={getConnection:async()=>({async query(sql,args){if(sql.includes('SELECT image_data')){imageReads.push(args[0]);return [[{image_data:image}]]}if(sql.includes('edge_bits'))return [cards.map(c=>({card_id:c.id,edge_bits:edges.bits}))];return [cards]},release(){},destroy(){}})}
 const r=await createRecognizer({pool,readText:async()=>({title:'날 뛰 는 우 레 <',footer:'',confidence:80})})(image)
 assert.deepEqual(imageReads,[3]);assert.equal(r.candidates[0].id,3);assert.equal(r.candidates[0].badgeEvidence.label,'ex');assert.equal(r.method,'ocr+edges')
})
test('unverified or unknown card layouts do not read a badge reference',async()=>{
 const {image,features,edges}=await fixture()
 for(const setCode of ['base1',undefined]){
  const {pool,imageReads}=database({id:6,name:'タケルライコex',setCode,language:'ja',number:'100',total:71,fingerprint:features},edges,image)
  const r=await createRecognizer({pool,readText:async()=>({title:'タケルライコ',footer:'',confidence:88})})(image)
  assert.equal(r.candidates[0].badgeEvidence,undefined);assert.equal(imageReads.length,0)
 }
})
test('other SV5K card numbers and unverified locales do not read a badge reference',async()=>{
 const {image,features,edges}=await fixture()
 for(const [number,language] of [['099','ja'],['100','en'],['100',undefined]]){
  const {pool,imageReads}=database({id:6,name:'タケルライコex',setCode:'SV5K',language,number,total:71,fingerprint:features},edges,image)
  const r=await createRecognizer({pool,readText:async()=>({title:'タケルライコ',footer:'',confidence:88})})(image)
  assert.equal(r.candidates[0].badgeEvidence,undefined);assert.equal(imageReads.length,0)
 }
})
test('the match API presents badge image evidence separately from unchanged OCR text',async()=>{
 const express=require('express'),db=require('../lib/db'),recognition=require('../lib/recognition'),oldPool=db.getPool,oldRecognize=recognition.recognizeCard
 const evidence={label:'ex',method:'reference-region',visualScore:1,edgeScore:1},ocr={title:'タケ ル ラ イコ',footer:'',confidence:88}
 db.getPool=()=>({getConnection:async()=>({query:async sql=>[sql.includes('price_quotes')?[]:[{id:6,name:'タケルライコex',language:'ja',set_name:'Wild Force',set_code:'SV5K',card_number:'100',content_hash:'abc'}]],release(){}})})
 recognition.recognizeCard=async()=>({candidates:[{id:6,badgeEvidence:evidence,visualScore:1,edgeScore:1,ocrScore:.68,matchScore:.9}],ocr,method:'ocr+edges',queryEdge:'',indexedCards:1})
 delete require.cache[require.resolve('../routes/catalog')]
 let router
 try{router=require('../routes/catalog')}finally{db.getPool=oldPool;recognition.recognizeCard=oldRecognize}
 const app=express();app.use(express.json());app.use('/api/cards/catalog',router);const server=app.listen(0,'127.0.0.1')
 await new Promise(resolve=>server.on('listening',resolve))
 try{
  const image=await sharp({create:{width:64,height:90,channels:3,background:'white'}}).png().toBuffer()
  const response=await fetch(`http://127.0.0.1:${server.address().port}/api/cards/catalog/match`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:'data:image/png;base64,'+image.toString('base64')})})
  assert.equal(response.status,200);const body=await response.json();assert.deepEqual(body.cards[0].badgeEvidence,evidence);assert.equal(body.recognition.ocr.title,ocr.title)
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));delete require.cache[require.resolve('../routes/catalog')]}
})
