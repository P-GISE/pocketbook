const {test}=require('node:test'),assert=require('node:assert/strict'),sharp=require('sharp')
const {normalizeLens,searchLens}=require('../lib/photocard-lens')
test('Lens candidates keep public product sources and distinguish candidate images',()=>{
 const r=normalizeLens({visual_matches:[{title:'Album member photocard',link:'https://shop.example/card',image:'https://cdn.example/card.jpg'},{title:'duplicate',link:'https://shop.example/card'},{title:'unsafe',link:'https://127.0.0.1/private'}]})
 assert.equal(r.sources.length,1);assert.equal(r.images[0].kind,'candidate');assert.equal(r.images[0].sourceUrl,'https://shop.example/card')
})
test('Lens compresses the upload then searches with image_id, without a public local image URL',async()=>{
 const image='data:image/png;base64,'+(await sharp({create:{width:24,height:32,channels:3,background:'#fff'}}).png().toBuffer()).toString('base64'),calls=[]
 const r=await searchLens(image,{key:'test-key',fetchImpl:async(url,options)=>{
  calls.push({url,options})
  if(calls.length===1){assert.ok(options.body.get('image').size<=500000);assert.equal(options.body.get('api_key'),'test-key');return {ok:true,json:async()=>({image_id:'uploaded-image'})}}
  assert.equal(new URL(url).searchParams.get('image_id'),'uploaded-image');assert.equal(new URL(url).searchParams.get('engine'),'google_lens');return {ok:true,json:async()=>({visual_matches:[{title:'card',link:'https://shop.example/card'}]})}
 }})
 assert.equal(calls.length,2);assert.equal(r.sources.length,1)
})
test('missing Lens key never invokes a provider',async()=>{let calls=0;await assert.rejects(searchLens('data:image/png;base64,YQ==',{key:'',fetchImpl:()=>{calls++}}),e=>e.status===503);assert.equal(calls,0)})
test('invalid image is rejected before upload',async()=>{let calls=0;await assert.rejects(searchLens('data:image/png;base64,YQ==',{key:'test',fetchImpl:()=>{calls++}}),e=>e.status===400);assert.equal(calls,0)})
