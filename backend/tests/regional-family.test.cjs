const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {Module,createRequire}=require('node:module'),{createHash}=require('node:crypto')

test('the real regional tie requires independent printed-number evidence to select Oddish',{
 skip:!process.env.POCKETBOOK_QA_PAYLOADS||!process.env.POCKETBOOK_COMPACT_INDEX
},async()=>{
 const photo=fs.readFileSync(require('node:path').join(process.env.POCKETBOOK_QA_PAYLOADS,'ja-oddish.webp.png'))
 let regionalFamily
 assert.equal(await require('../lib/compact-photo-index').comparePhotographedPrinting(photo,{onFamilyCandidates:value=>{regionalFamily=value}}),null)
 assert.ok(regionalFamily)
 const {verifyIndexedPrinting}=require('../lib/card-keypoints')
 assert.equal((await verifyIndexedPrinting(photo,regionalFamily.candidates[0].id,{regionalFamily}))?.indexCards[0]?.id,'tcgdex:ja:SV2a-043')
 assert.equal(await verifyIndexedPrinting(Buffer.concat([photo,Buffer.from('changed')]),regionalFamily.candidates[0].id,{regionalFamily}),null)
})

for(const mode of ['valid','photo','source','thumbnail','duplicate','foreign','singleton','no-family','uncertain'])test('regional family evidence: '+mode,async()=>{
 const filename=require.resolve('../lib/card-keypoints'),subject=new Module(filename,module),nativeRequire=createRequire(filename)
 const photo=Buffer.from('photographed card'),hash='a'.repeat(64),source='b'.repeat(64)
 const cards=['one','two'].map(id=>({id,language:'ja',name:'same',thumbnailHash:hash}))
 const members=cards.map(card=>({card,image:{hash,sourceHash:source},pixels:Buffer.alloc(1)}))
 let comparisons=0
 subject.filename=filename;subject.paths=module.paths
 subject.require=name=>name==='./compact-photo-index'?{getCompactImage:()=>null,comparePhotographedPrinting:async()=>null}:name==='./card-edges'?{loadCv:async()=>({cv:{}}),cropUprightCard:async()=>null}:
  name==='./printing-comparison'?{...nativeRequire(name),createCorrelation:()=>()=>0,comparePrintingFamily:async()=>{comparisons++;return mode==='uncertain'?null:{candidate:members[0],photo:{pixels:photo},score:1}}}:nativeRequire(name)
 subject.fixture={cards,members,mode}
 subject._compile(fs.readFileSync(filename,'utf8')+`
readIndex=()=>({cards:module.fixture.cards});printingReferenceReader=()=>async()=>module.fixture.members[0];
printingSiblings=async()=>module.fixture.mode==='no-family'?undefined:module.fixture.members;
uprightPrintingPhotos=async()=>[{pixels:Buffer.alloc(1)}];printingScore=()=>null;
recognitionFor=results=>({id:results[0].card.id});`,filename)
 const evidence={photoHash:createHash('sha256').update(photo).digest('hex'),candidates:cards.map(card=>({id:card.id,sourceHash:source,thumbnailHash:hash}))}
 if(mode==='photo')evidence.photoHash='c'.repeat(64)
 if(mode==='source')evidence.candidates[1].sourceHash='c'.repeat(64)
 if(mode==='thumbnail')evidence.candidates[1].thumbnailHash='c'.repeat(64)
 if(mode==='duplicate')evidence.candidates[1]=evidence.candidates[0]
 if(mode==='foreign')evidence.candidates[1].id='foreign'
 if(mode==='singleton')evidence.candidates.pop()
 const result=await subject.exports.verifyIndexedPrinting(photo,'one',{regionalFamily:evidence})
 assert.deepEqual(result,mode==='valid'?{id:'one'}:null)
 assert.equal(comparisons,['valid','uncertain'].includes(mode)?1:0)
})
