const {test}=require('node:test')
const assert=require('node:assert/strict')
const sharp=require('sharp')
const {fingerprint,similarity}=require('../lib/image-features')
const {orientFromReferences,enhancePhoto,iconSimilarity}=require('../lib/photo-variants')
const sample=()=>sharp(Buffer.from('<svg width="160" height="224"><rect width="160" height="224" fill="#bbd253"/><rect x="8" y="8" width="98" height="30" fill="#101010"/><circle cx="115" cy="80" r="30" fill="#c0292a"/><path d="M10 120 L140 190 L20 215 Z" fill="#1864ac"/></svg>')).png().toBuffer()

test('cached fingerprints restore mirrors and right angle rotations without altering the input',async()=>{
 const original=await sample(),rows=[{fingerprint:await fingerprint(original)}]
 for(const input of [await sharp(original).flop().png().toBuffer(),await sharp(original).rotate(90).png().toBuffer(),await sharp(original).rotate(180).png().toBuffer()]){
  const before=Buffer.from(input),result=await orientFromReferences(input,rows)
  assert(similarity(await fingerprint(result.buffer),rows[0].fingerprint)>.99)
  assert(result.transform.mirrored||result.transform.rotation!==0)
  assert.deepEqual(input,before)
 }
})
test('cold cache and unrelated low-information pictures cannot invent an orientation',async()=>{
 const input=await sample(),blank=await sharp({create:{width:160,height:224,channels:3,background:'white'}}).png().toBuffer()
 for(const rows of [[],[{fingerprint:await fingerprint(blank)}]]){
  const result=await orientFromReferences(input,rows)
  assert.equal(result.buffer,input);assert.equal(result.transform.rotation,0);assert.equal(result.transform.mirrored,false)
 }
})
test('EXIF orientation and a selected pixel rotation compose on the same full-resolution buffer',async()=>{
 const original=await sample(),input=await sharp(original).jpeg({quality:100,chromaSubsampling:'4:4:4'}).withMetadata({orientation:6}).toBuffer()
 const feature=await fingerprint(original),result=await orientFromReferences(input,[{fingerprint:feature}])
 assert(similarity(await fingerprint(result.buffer),feature)>.98)
})
test('bounded enhancement accepts dark and blurred striped photos, preserving original and dimensions',async()=>{
 const original=await sample(),dark=await sharp(original).linear(.25).png().toBuffer()
 const stripes=Buffer.from('<svg width="160" height="224">'+Array.from({length:28},(_,i)=>`<rect y="${i*8}" width="160" height="1" fill="black"/>`).join('')+'</svg>')
 for(const input of [dark,await sharp(original).blur(1.2).composite([{input:stripes}]).png().toBuffer()]){
  const before=Buffer.from(input),out=await enhancePhoto(input)
  assert.deepEqual(input,before);const m=await sharp(out).metadata();assert.equal(m.width,160);assert.equal(m.height,224)
 }
 assert((await sharp(await enhancePhoto(dark)).stats()).channels[0].mean>(await sharp(dark).stats()).channels[0].mean)
})
test('uniformly dark colored photos recover RGB evidence without replacing it with gray contrast',async t=>{
 const original=await sharp(Buffer.from('<svg width="180" height="252"><rect width="180" height="252" fill="#ffffff"/><rect y="20" width="90" height="116" fill="#d82c35"/><rect x="90" y="20" width="90" height="116" fill="#35ad45"/><rect y="136" width="90" height="116" fill="#2e53c9"/><rect x="90" y="136" width="90" height="116" fill="#f6d12c"/></svg>')).png().toBuffer()
 const dark=await sharp(original).linear(.35).png().toBuffer(),before=Buffer.from(dark),enhanced=await enhancePhoto(dark)
 const feature=await fingerprint(original),darkFeature=await fingerprint(dark),enhancedFeature=await fingerprint(enhanced)
 const rgbError=value=>value.rgb.reduce((sum,channel,index)=>sum+Math.abs(channel-feature.rgb[index]),0)/feature.rgb.length
 const peak=Math.max(...(await sharp(dark).stats()).channels.slice(0,3).map(channel=>channel.max))
 const candidate=await sharp(dark).linear(Math.min(4,255/Math.max(1,peak))).median(3).png().toBuffer(),candidateFeature=await fingerprint(candidate)
 const luma=async image=>{const pixels=await sharp(image).removeAlpha().grayscale().raw().toBuffer();return pixels.reduce((sum,value)=>sum+value,0)/pixels.length}
 t.diagnostic(JSON.stringify({darkSimilarity:similarity(feature,darkFeature),enhancedSimilarity:similarity(feature,enhancedFeature),enhancedRgbError:rgbError(enhancedFeature),boundedGainCandidateSimilarity:similarity(feature,candidateFeature),boundedGainCandidateRgbError:rgbError(candidateFeature),originalLuma:await luma(original),darkLuma:await luma(dark),enhancedLuma:await luma(enhanced),peak}))
 assert.deepEqual(dark,before)
 assert(rgbError(enhancedFeature)<=8,'restored colored regions must retain their RGB evidence')
 assert(similarity(feature,enhancedFeature)>=.96,'restored image must remain close to its reference fingerprint')
})
test('dark enhancement limits amplification to four times and leaves blank black images blank',async()=>{
 const pixels=Buffer.alloc(16*24*3)
 for(let y=0;y<24;y++)for(let x=0;x<16;x++)for(let c=0;c<3;c++)pixels[(y*16+x)*3+c]=x<8?1:8
 const low=await sharp(pixels,{raw:{width:16,height:24,channels:3}}).png().toBuffer(),copy=Buffer.from(low)
 const enhanced=await enhancePhoto(low),stats=await sharp(enhanced).stats()
 assert(Math.max(...stats.channels.slice(0,3).map(channel=>channel.max))<=32,'near-black noise must not be amplified without a bound')
 assert.deepEqual(low,copy)
 const blank=await sharp({create:{width:16,height:24,channels:3,background:'black'}}).png().toBuffer()
 assert.equal(Math.max(...(await sharp(await enhancePhoto(blank)).stats()).channels.slice(0,3).map(channel=>channel.max)),0)
})
test('icon comparison is visual support and cancellation propagates',async()=>{
 const original=await sample();assert((await iconSimilarity(original,original))>.99)
 const controller=new AbortController();controller.abort()
 await assert.rejects(orientFromReferences(original,[],{signal:controller.signal}),{name:'AbortError'})
 await assert.rejects(enhancePhoto(original,{signal:controller.signal}),{name:'AbortError'})
})
