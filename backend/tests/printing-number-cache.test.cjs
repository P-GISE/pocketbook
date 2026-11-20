const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),sharp=require('sharp')
const {createRequire}=require('node:module'),{createHash}=require('node:crypto')
const {loadCv}=require('../lib/card-edges'),{createCorrelation}=require('../lib/printing-comparison')
const hash=value=>createHash('sha256').update(value).digest('hex')
const glyphs={0:['111','101','101','101','111'],1:['010','110','010','010','111'],3:['111','001','111','001','111'],4:['101','101','111','001','001'],5:['111','100','111','001','111'],6:['111','100','111','101','111'],9:['111','101','111','001','111'],'/':['001','001','010','100','100']}
async function reference(id,text,mark=false){
 const pixels=Buffer.alloc(360*504,255),region=[58,476,60,14],markRegion=[117,474,18,18],patch={left:56,top:472,width:81,height:22}
 for(let c=0;c<text.length;c++)for(let y=0;y<5;y++)for(let x=0;x<3;x++)if(glyphs[text[c]][y][x]==='1')
  for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++)pixels[(478+y*2+dy)*360+60+c*8+x*2+dx]=0
 if(mark)for(let y=0;y<5;y++)for(let x=0;x<3;x++)if(y===0||y===4||x===0)
  for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++)pixels[(478+y*2+dy)*360+120+x*2+dx]=0
 const variants=[]
 for(const sigma of [0,.8,1.5]){
  const data=sigma?await sharp(pixels,{raw:{width:360,height:504,channels:1}}).blur(sigma).greyscale().raw().toBuffer():pixels
  assert.equal(data.length,360*504)
  const bytes=Buffer.alloc(patch.width*patch.height)
  for(let y=0;y<patch.height;y++)data.copy(bytes,y*patch.width,(patch.top+y)*360+patch.left,(patch.top+y)*360+patch.left+patch.width)
  variants.push(bytes.toString('base64'))
 }
 const [number,total]=text.split('/').map(value=>String(Number(value)))
 const entry={id,sourceHash:hash(id+'source'),thumbnailHash:hash(id+'thumb'),number,total,region,markRegion,patch,variants}
 return {entry,pixels,candidate:{card:{id},pixels,image:{sourceHash:entry.sourceHash,hash:entry.thumbnailHash,sourceUrl:'https://assets.tcgdex.net/en/sm/sm1/101/high.webp'}}}
}
function subject(entries){
 const filename=require.resolve('../lib/printing-comparison'),native=createRequire(filename),module={exports:{}}
 let downloads=0
 vm.runInNewContext(fs.readFileSync(filename,'utf8'),{module,exports:module.exports,__dirname:path.dirname(filename),Buffer,performance,AbortSignal,
  require:name=>name==='node:fs'?{readFileSync:()=>JSON.stringify({version:2,entries})}:
   name==='./reference-cache'?{downloadReference:async()=>{downloads++;throw Error('Offline fixture')}}:native(name)})
 return {compare:module.exports.comparePrintingFamily,downloads:()=>downloads}
}
test('a cold blurred fraction uses verified reference patches without upstream requests',async()=>{
 const a=await reference('tcgdex:ja:SV2a-043','043/165'),b=await reference('tcgdex:ja:SV4a-001','001/190')
 const photo=await sharp(a.pixels,{raw:{width:360,height:504,channels:1}}).blur(1.5).greyscale().raw().toBuffer()
 const fixture=subject([a.entry,b.entry]),result=await fixture.compare([{pixels:photo}],[a.candidate,b.candidate],{correlation:createCorrelation((await loadCv()).cv)})
 assert.equal(result?.candidate.card.id,a.entry.id)
 assert.equal(fixture.downloads(),0)
})

test('bound compact thumbnails corroborate low-resolution fractions without mutating cached source variants',async t=>{
 if(!process.env.POCKETBOOK_COMPACT_INDEX)return t.skip('Requires the immutable QA image and printing number indexes')
 const {comparePrintingFamily,pixels}=require('../lib/printing-comparison'),{getCompactImage}=require('../lib/compact-photo-index')
 const ids=['official-printing:ko:M6a-160','pokemon-korea:ko:BS2019001031','pokemon-korea:ko:BS2019017041']
 const candidates=await Promise.all(ids.map(async id=>{
  const image=getCompactImage(id)
  assert(image,id)
  return {card:{id},image,pixels:await pixels(image.bytes)}
 }))
 const cache=new Map(),options={cache,correlation:createCorrelation((await loadCv()).cv)},photos=[{pixels:candidates[0].pixels}]
 assert.equal((await comparePrintingFamily(photos,candidates,options))?.candidate.card.id,ids[0])
 const references=await Promise.all(cache.values())
 assert.equal(references.length,candidates.length)
 for(const reference of references){assert.equal(reference.variants.length,3);Object.freeze(reference.variants)}
 assert.equal((await comparePrintingFamily(photos,candidates,options))?.candidate.card.id,ids[0])
 for(const reference of references)assert.equal(reference.variants.length,3)
})
test('a changed source binding or truncated patch remains unconfirmed when upstream is unavailable',async()=>{
 const a=await reference('tcgdex:ja:SV2a-043','043/165'),b=await reference('tcgdex:ja:SV4a-001','001/190'),correlation=createCorrelation((await loadCv()).cv)
 const mismatch=subject([a.entry,b.entry])
 assert.equal(await mismatch.compare([{pixels:a.pixels}],[{...a.candidate,image:{...a.candidate.image,sourceHash:'0'.repeat(64)}},b.candidate],{correlation}),null)
 const damaged=subject([{...a.entry,variants:['AA==',...a.entry.variants.slice(1)]},b.entry])
 assert.equal(await damaged.compare([{pixels:a.pixels}],[a.candidate,b.candidate],{correlation}),null)
})
test('different finishes sharing the same printed fraction cannot be chosen by their template texture',async()=>{
 const a=await reference('tcgdex:ja:SV2a-043','043/165'),b=await reference('tcgdex:ja:SV4a-001','001/190')
 const fixture=subject([a.entry,{...b.entry,number:a.entry.number,total:a.entry.total}])
 assert.equal(await fixture.compare([{pixels:a.pixels}],[a.candidate,b.candidate],{correlation:createCorrelation((await loadCv()).cv)}),null)
})

test('an adjacent mark cannot overrule a conflicting clearly matched fraction',async()=>{
 const a=await reference('tcgdex:ja:SV2a-043','043/165',true),b=await reference('tcgdex:ja:SV4a-001','001/190'),correlation=createCorrelation((await loadCv()).cv)
 const fixture=subject([a.entry,b.entry]),mixed=Buffer.from(b.pixels)
 for(let y=474;y<492;y++)a.pixels.copy(mixed,y*360+117,y*360+117,y*360+135)
 assert.equal(await fixture.compare([{pixels:mixed}],[a.candidate,b.candidate],{correlation}),null)
 assert.equal((await fixture.compare([{pixels:a.pixels}],[a.candidate,b.candidate],{correlation}))?.candidate.card.id,a.entry.id)
})

test('right-hand Korean imprint needs independent number and badge evidence',async()=>{
 const a=await reference('pokemon-korea:ko:sample-a','043/165'),b=await reference('pokemon-korea:ko:sample-b','001/190')
 for(const sample of [a,b]){
  const {entry,candidate}=sample
  entry.region[0]+=210;entry.markRegion[0]+=210;entry.patch.left+=210
  Object.assign(candidate.card,{language:'ko',number:entry.number,setTotal:entry.total})
 }
 const fixture=subject([a.entry,b.entry]),photo={pixels:Buffer.alloc(360*504,255)}
 let badge=.65
 const correlation=(image,ref,region)=>{
  if(image!==photo.pixels)return 0
  if(region[0]===273)return ref===a.pixels ? .59 : .42
  if(region[0]===314)return ref===a.pixels ? badge : .20
  return 0
 }
 assert.equal((await fixture.compare([photo],[a.candidate,b.candidate],{correlation}))?.candidate.card.id,a.entry.id)
 badge=.40
 assert.equal(await fixture.compare([photo],[a.candidate,b.candidate],{correlation}),null)
 badge=.65
 a.candidate.card.number='004'
 assert.equal(await fixture.compare([photo],[a.candidate,b.candidate],{correlation}),null)
 assert.equal(fixture.downloads(),0)
})
