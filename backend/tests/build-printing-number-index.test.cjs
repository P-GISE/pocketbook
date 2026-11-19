const {test}=require('node:test'),assert=require('node:assert/strict'),sharp=require('sharp'),{createHash}=require('node:crypto')
let builder
try{builder=require('../scripts/build-printing-number-index.cjs')}catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error}
test('number artifact builder validates source bindings and rejects damaged patch data',async()=>{
 assert.equal(typeof builder?.createEntry,'function')
 const bytes=await sharp({create:{width:360,height:504,channels:3,background:'#eee'}}).png().toBuffer()
 const target={id:'tcgdex:ja:SV2a-043',sourceUrl:'https://assets.tcgdex.net/ja/sv/sv2a/043/high.webp',sourceHash:createHash('sha256').update(bytes).digest('hex'),thumbnailHash:'a'.repeat(64),expectedNumber:'043',expectedTotal:'165'}
 assert.doesNotThrow(()=>builder.validateTargets([target]))
 assert.throws(()=>builder.validateTargets([target,target]))
 assert.throws(()=>builder.validateTargets([{...target,sourceUrl:'http://127.0.0.1/image'}]))
 assert.throws(()=>builder.validateTargets([{...target,sourceHash:'invalid'}]))
 assert.throws(()=>builder.validateTargets([{...target,expectedTotal:undefined}]))
 const entry=await builder.createEntry(target,bytes,{number:'43',total:'165',region:[58,477,41,11]})
 assert.doesNotThrow(()=>builder.validateEntry(entry))
 assert.doesNotThrow(()=>builder.validateEntry(entry,target))
 assert.throws(()=>builder.validateEntry(entry,{...target,expectedNumber:'44'}))
 assert.doesNotThrow(()=>builder.validateEntry({...entry,id:'official-printing:ko:M6a-160'}))
 assert.deepEqual(entry.markRegion,[98,475,15,15])
 assert.deepEqual(entry.patch,{left:56,top:473,width:59,height:19})
 assert.equal(entry.variants.length,3)
 assert.ok(entry.variants.every(value=>Buffer.from(value,'base64').length===1121))
 assert.throws(()=>builder.validateEntry({...entry,markRegion:[99,475,15,15]}))
 assert.throws(()=>builder.validateEntry({...entry,variants:[...entry.variants.slice(0,2),'AAAA']}))
 assert.throws(()=>builder.validateEntry({...entry,patch:{...entry.patch,left:58}}))
 assert.throws(()=>builder.validateEntry({...entry,region:[0,477,41,11]}))
 await assert.rejects(builder.createEntry({...target,sourceHash:'b'.repeat(64)},bytes,{number:'43',total:'165',region:[58,477,41,11]}))
 await assert.rejects(builder.createEntry({...target,expectedNumber:'44'},bytes,{number:'43',total:'165',region:[58,477,41,11]}))
 const edge=await builder.createEntry(target,bytes,{number:'43',total:'165',region:[350,477,9,11]})
 assert.equal(edge.markRegion,null);assert.doesNotThrow(()=>builder.validateEntry(edge))
 const fs=require('node:fs/promises'),path=require('node:path'),dir=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'number-builder-'))
 try{
  const targets=path.join(dir,'targets.json'),index=path.join(dir,'printing-number-index.json')
  await fs.writeFile(targets,JSON.stringify([target]))
  const v1=JSON.stringify({version:1,entries:[entry]});await fs.writeFile(index,v1)
  await assert.rejects(builder.build(dir,targets),/Invalid index/);assert.equal(await fs.readFile(index,'utf8'),v1)
  await fs.writeFile(index,JSON.stringify({version:2,entries:[entry]}))
  const unchanged=await fs.readFile(index,'utf8');await fs.writeFile(targets,JSON.stringify([{...target,expectedTotal:'166'}]))
  await assert.rejects(builder.build(dir,targets));assert.equal(await fs.readFile(index,'utf8'),unchanged)
  await fs.writeFile(targets,JSON.stringify([target]))
  const outside=JSON.stringify({version:2,entries:[entry,{...entry,id:'tcgdex:ja:SV2a-044'}]})
  const proofFile=path.join(dir,'printing-number-proof.json')
  await fs.writeFile(index,outside);await fs.writeFile(proofFile,'preserved proof')
  await assert.rejects(builder.build(dir,targets),/outside the requested targets/)
  assert.equal(await fs.readFile(index,'utf8'),outside);assert.equal(await fs.readFile(proofFile,'utf8'),'preserved proof')
  await fs.writeFile(index,JSON.stringify({version:2,entries:[entry]}))
  assert.deepEqual(await builder.build(dir,targets),{total:1,passed:1,failed:0})
  assert.equal(JSON.parse(await fs.readFile(index,'utf8')).version,2)
  assert.equal(JSON.parse(await fs.readFile(path.join(dir,'printing-number-proof.json'),'utf8')).entries[0].resumed,true)
 }finally{await fs.rm(dir,{recursive:true,force:true})}
})
test('builder permits official Japanese sources only for Japanese targets through the image allowlist',()=>{
 const sourceUrl='https://www.pokemon-card.com/assets/images/card_images/large/SV2a/043_SAMPLE.jpg'
 const target={id:'tcgdex:ja:SV2a-043',sourceUrl,sourceHash:'a'.repeat(64),thumbnailHash:'b'.repeat(64),expectedNumber:'43',expectedTotal:'165'}
 assert.doesNotThrow(()=>builder.validateTargets([target]))
 assert.throws(()=>builder.validateTargets([{...target,id:'tcgdex:en:SV2a-043'}]))
 for(const url of [sourceUrl+'?q=1',sourceUrl+'#fragment',sourceUrl.replace('/SV2a/','/%2e%2e/'),sourceUrl.replace('www.pokemon-card.com','www.pokemon-card.com.evil.example'),sourceUrl.replace('https://','https://user@')]){
  assert.throws(()=>builder.validateTargets([{...target,sourceUrl:url}]))
 }
})
test('reviewed Korean aliases require source hashes and the Korean image allowlist',()=>{
 const target={id:'official-printing:ko:M6a-160',sourceUrl:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/KO/M6a_160.png',sourceHash:'a'.repeat(64),thumbnailHash:'b'.repeat(64),expectedNumber:'160',expectedTotal:'103'}
 assert.doesNotThrow(()=>builder.validateTargets([target]))
 assert.throws(()=>builder.validateTargets([{...target,sourceHash:''}]))
 assert.throws(()=>builder.validateTargets([{...target,thumbnailHash:''}]))
 assert.throws(()=>builder.validateTargets([{...target,id:'official-printing:ja:M6a-160'}]))
 assert.throws(()=>builder.validateTargets([{...target,sourceUrl:'https://assets.tcgdex.net/ja/sv/m6a/160/high.webp'}]))
 assert.throws(()=>require('../lib/live-catalog').parseKey(target.id))
})
