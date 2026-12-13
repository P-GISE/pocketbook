const test=require('node:test'),assert=require('node:assert/strict')
const {normalizeResult,searchPhotocard}=require('../lib/photocard-search')
const payload=(value,chunks=[])=>({content:[{type:'text',text:JSON.stringify({...value,evidence:value.evidence||Object.fromEntries(['name','person','clue','memo'].map(key=>[key,{certain:true,sourceIndexes:[0]}]))})}]})
test('unsourced identity and album claims never populate fields',()=>{const r=normalizeResult(payload({name:'unsupported',person:'invented',clue:'unknown'}));assert.equal(r.fields.person,'');assert.equal(r.fields.name,'');assert.equal(r.fields.clue,'')})
test('only public HTTPS search sources permit researched fields',()=>{const bad=normalizeResult(payload({name:'test'}),[{url:'javascript:alert(1)'}]);assert.equal(bad.fields.name,'');const good=normalizeResult(payload({name:'카드',person:'그룹',clue:'앨범'}),[{url:'https://example.com/card',title:'출처'}]);assert.equal(good.fields.name,'카드');assert.equal(good.sources[0].url,'https://example.com/card')})
test('invalid images do not invoke the paid provider',async()=>{let calls=0;await assert.rejects(searchPhotocard({image:'https://localhost/private',key:'test',fetchImpl:()=>{calls++}}),e=>e.status===400);assert.equal(calls,0)})
test('model quota failure keeps Lens candidates visible without exposing secrets',async()=>{const r=await searchPhotocard({image:'data:image/png;base64,aGVsbG8=',key:'secret-value',reverseSearch:async()=>({sources:[{title:'test',url:'https://example.com/card'}],images:[]}),fetchImpl:async()=>({ok:false,status:429})});assert.equal(r.sources.length,1);assert.equal(r.fields.person,'');assert.match(r.message,/한도/);assert.ok(!r.message.includes('secret-value'))})
test('Unapproved endpoints cannot receive the Claude key',async()=>{let called=false;await assert.rejects(searchPhotocard({image:'data:image/png;base64,aGVsbG8=',key:'baze_test',baseUrl:'https://generativelanguage.googleapis.com/v1beta',fetchImpl:()=>{called=true}}),e=>e.status===503);assert.equal(called,false)})
const {normalizeWebDetection,reverseImageSearch}=require('../lib/photocard-web-search')
test('reverse search keeps actual matching images separate from similar images',()=>{const r=normalizeWebDetection({responses:[{webDetection:{pagesWithMatchingImages:[{url:'https://example.com/card',pageTitle:'<b>Album</b>',fullMatchingImages:[{url:'https://cdn.example.com/full.jpg'}]}],visuallySimilarImages:[{url:'https://cdn.example.com/similar.jpg'}]}}]});assert.equal(r.sources[0].title,'Album');assert.deepEqual(r.images.map(i=>i.kind),['full','similar']);assert.equal(r.images[0].sourceUrl,r.sources[0].url)})
test('reverse search rejects unsafe URLs',()=>{const r=normalizeWebDetection({responses:[{webDetection:{fullMatchingImages:[{url:'https://127.0.0.1/x'},{url:'javascript:alert(1)'},{url:'https://localhost/x'}]}}]});assert.deepEqual(r.images,[])})
test('Vision auth rejection is a configuration error, never an empty success',async()=>{await assert.rejects(reverseImageSearch('data:image/png;base64,aGVsbG8=',{key:'test',fetchImpl:async()=>({ok:false,status:401})}),e=>e.status===503)})
test('no reverse matches means no model request or fabricated metadata',async()=>{let called=false;const r=await searchPhotocard({image:'data:image/png;base64,aGVsbG8=',key:'test',reverseSearch:async()=>({sources:[],images:[]}),fetchImpl:()=>{called=true}});assert.equal(called,false);assert.equal(r.fields.person,'')})

test('Vision disabled API and billing errors explain the required setting without exposing provider details',async()=>{
 for(const [reason,expected] of [['SERVICE_DISABLED',/사용 설정/],['BILLING_DISABLED',/결제/],['API_KEY_SERVICE_BLOCKED',/API 제한/]]){
  await assert.rejects(reverseImageSearch('data:image/png;base64,aGVsbG8=',{key:'secret',fetchImpl:async()=>({ok:false,status:403,json:async()=>({error:{message:'secret',details:[{reason}]}})})}),e=>e.status===503&&expected.test(e.message)&&!e.message.includes('secret'))
 }
})

test('Claude Messages request fills all fields from Lens results using only the Anthropic key',async()=>{
 let called=0;const r=await searchPhotocard({image:'data:image/png;base64,aGVsbG8=',key:'synthetic-key',reverseSearch:async()=>({sources:[{title:'Card product',url:'https://example.com/card'}],images:[]}),fetchImpl:async(url,options)=>{called++;assert.equal(url,'https://api.anthropic.com/v1/messages');assert.equal(options.headers['x-api-key'],'synthetic-key');assert.equal(options.headers['anthropic-version'],'2023-06-01');assert.equal(options.headers['x-goog-api-key'],undefined);const body=JSON.parse(options.body);assert.ok(body.model.startsWith('claude-'));assert.deepEqual(body.messages[0].content[1],{type:'image',source:{type:'base64',media_type:'image/png',data:'aGVsbG8='}});return {ok:true,json:async()=>payload({name:'카드',person:'그룹 멤버',clue:'앨범',memo:'출처 설명'})}}});assert.equal(called,1);assert.deepEqual(r.fields,{name:'카드',person:'그룹 멤버',clue:'앨범',memo:'출처 설명'})
})
test('Claude timeout and invalid output preserve Lens candidates without invented fields',async()=>{
 for(const fetchImpl of [async()=>{throw Error('synthetic-key')},async()=>({ok:true,json:async()=>({content:[{type:'text',text:'invalid'}]})})]){const r=await searchPhotocard({image:'data:image/png;base64,aGVsbG8=',key:'synthetic-key',reverseSearch:async()=>({sources:[{title:'Card',url:'https://example.com/card'}],images:[]}),fetchImpl});assert.equal(r.fields.name,'');assert.equal(r.sources.length,1);assert.ok(!r.message.includes('synthetic-key'))}
})

test('uncertain variant is left empty and untranslated explanation is never shown',()=>{
 const r=normalizeResult(payload({name:'세븐틴 포토카드',person:'SEVENTEEN DK',clue:'FML M2U Lucky Draw',memo:'Multiple sources confirm the card',message:'Image quality prevents detailed verification',evidence:{name:{certain:true,sourceIndexes:[0]},person:{certain:true,sourceIndexes:[0]},clue:{certain:false,sourceIndexes:[0]},memo:{certain:true,sourceIndexes:[0]}}}),[{url:'https://example.com/card',title:'Product'}]);assert.equal(r.fields.clue,'');assert.equal(r.fields.memo,'');assert.equal(r.fields.name,'세븐틴 포토카드');assert.match(r.message,/확인/);assert.ok(!r.message.includes('Image quality'))
})
test('missing or invalid evidence never fills a field from unrelated results',()=>{
 for(const evidence of [{},{person:{certain:true,sourceIndexes:[99]}},{person:{certain:true,sourceIndexes:['0']}}]){const r=normalizeResult(payload({person:'Unsupported identity',evidence}),[{url:'https://example.com/card'}]);assert.equal(r.fields.person,'')}
})
