const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path')
const {photoQueries,correctedJapaneseName}=require('../lib/photo-catalog')
const analysisMocks={
 './db':{dialect:'mysql'},
 './english-promos':{searchPromos:async()=>[],getFreshCachedPromos:()=>[],preloadPromos:async()=>{},rememberPreview:()=>{}},
 './compact-photo-index':{compareCompactIndex:async()=>null,compareKoreanPrintings:async()=>null,comparePhotographedPrinting:async()=>null},
 './catalog-photo-index':{catalogIndexPath:()=>null},
 './image-features':{fingerprint:async()=>null},
 './card-edges':{edgeDescriptor:async()=>null},
 './recognition-evidence':{orientFromCachedReferences:async buffer=>({buffer,transform:{rotation:0,mirrored:false,enhanced:false}}),enrichRecognition:async(_,result)=>result},
 './photo-variants':{enhancePhoto:async()=>{throw Error('quality preprocessing is covered separately')}}
}

test('Japanese OCR correction adds only a unique one-edit catalog name',async()=>{
 const term='ロスズレイド'
 const pool=names=>({getConnection:async()=>({
  query:async(_sql,args)=>{assert.deepEqual(args,[term,term]);return [names.map(name_key=>({name_key}))]},
  release(){}
 })})
 assert.equal(await correctedJapaneseName(term,undefined,pool(['エルレイド','ロズレイド'])),'ロズレイド')
 assert.equal(await correctedJapaneseName(term,undefined,pool([term,'ロズレイド'])),null)
 assert.equal(await correctedJapaneseName(term,undefined,pool(['ロズレイド','ロスズレード'])),null)
})

test('a single Hangul card name remains searchable without making arbitrary one-letter queries',()=>{
 assert(photoQueries({title:'뮤 HP70',footer:'001/025'}).includes('뮤'))
 assert(!photoQueries({title:'A HP70',footer:'001/025'}).includes('A'))
})

test('short or unreadable Korean titles use corroborating printed Korean footer text',()=>{
 const {titleLanguage}=require('../lib/photo-catalog')
 const footer='포켓몬 카드 게임 상대에게 데미지를 준다 001/025'
 assert.equal(titleLanguage({title:'뮤츠 HP70',footer}),'ko')
 assert.equal(titleLanguage({title:'뮤 HP70',footer}),'ko')
 assert.equal(titleLanguage({title:'',footer}),'ko')
 assert.equal(titleLanguage({title:'Pikachu',footer}),'en')
 assert.equal(titleLanguage({title:'ニャオハ',footer}),'ja')
 assert.equal(titleLanguage({title:'',footer:'저항력 001/025'}),null)
 assert.equal(titleLanguage({title:'',footer:'포 켓 モ ン カ ー ド ゲ ー ム'}),null)
})

test('an independently read Latin name can survive one echoed CJK noise glyph but never a clear CJK title',()=>{
 const {titleLanguage}=require('../lib/photo-catalog')
 const ocr={title:'ーー ン Pineco\n=\neS 4\n-.70@',titleHint:'Pineco\n',footer:'resistance weakness retreat'}
 assert.equal(photoQueries(ocr)[0],'Pineco');assert.equal(titleLanguage(ocr),'en')
 for(const title of ['나오하 Pineco','ニャオハ Pineco','博士的研究 Pineco','ーー ン Pinexc']){
  assert(!photoQueries({...ocr,title}).includes('Pineco'))
 }
 assert(!photoQueries({...ocr,title:'뮤 Pineco',footer:'포켓몬 카드 게임 상대에게 데미지를 준다'}).includes('Pineco'))
})
test('a separately verified title crop is queried before broad artwork noise without rewriting OCR',()=>{
 const ocr={title:'ay me 여서 진 와\nMg 和 々',titleHint:"리 자 몽 '\n"},raw=ocr.title
 assert.equal(photoQueries(ocr)[0],'리자몽');assert.equal(ocr.title,raw)
 const {titleLanguage}=require('../lib/photo-catalog');assert.equal(titleLanguage(ocr),'ko');assert.equal(titleLanguage({title:'ニャオハ',titleHint:'Charizard'}),'ja')
})
test('shared VSTAR and VMAX logos cannot become names or force a mixed CJK title into English',()=>{
 const {titleLanguage}=require('../lib/photo-catalog')
 for(const titleHint of ['VSTAR','VMAX','V-UNION']){const ocr={title:'博士的研究 VSTAR',titleHint};assert.equal(titleLanguage(ocr),null);assert(!photoQueries(ocr).includes(titleHint))}
 assert.equal(titleLanguage({title:'리자몽 VSTAR',titleHint:'VMAX'}),'ko')
 assert.equal(titleLanguage({title:'博士的研究',titleHint:'Charizard'}),null)
 const mixed={title:'博士の研究',titleHint:'Trainer'};assert.equal(photoQueries(mixed)[0],'博士の研究');assert(!photoQueries(mixed).includes('Trainer'))
})

test('conflicting Korean and Japanese title readings cannot exclude the correct printed language',async()=>{
 const ocr={title:'し ズール </\n44000 12\nDO\nNb シバ や',titleHint:"리 자 몽 '\n",footer:'저항력 VSTARE --',confidence:45}
 const {titleLanguage}=require('../lib/photo-catalog')
 assert.equal(titleLanguage(ocr),null)
 assert.equal(titleLanguage({title:'나오하',titleHint:'ニャオハ'}),null)
 const queries=[],key='pokemon-korea:ko:BS2022002015'
 const result=await discovery({ocr,search:async query=>{queries.push(query);return {cards:[advertised(key)]}},recognize:async(buffer,options)=>{assert.equal(options.language,null);return {candidates:[strong(647)],ocr}}})(Buffer.alloc(0))
 assert.equal(queries[0].q,'리자몽');assert.equal(queries[0].language,'ko')
 assert.equal(result.detectedLanguage,null);assert.equal(result.ocr,ocr)
 assert.equal(result.candidates[0].id,647)
})

test('unfinished remote photo discovery is reported rather than a normal unmatched photo',async()=>{
 const module={exports:{}},ocr={title:'나오하',footer:'004/023'},deps={
  './card-ocr':{readCardText:async()=>ocr},'./recognition':{createRecognizer:()=>async()=>({candidates:[],ocr})},
  './live-catalog':{isTcgSetQuery:require('../lib/live-catalog').isTcgSetQuery,searchCards:async()=>({pending:true,cards:[],partial:false})},'./reference-cache':{ensureReference:async()=>{throw Error('unexpected cache write')}},'./request-abort':{checkAbort:s=>s?.throwIfAborted()}}
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../lib/photo-catalog.js'),'utf8'),{require:name=>['./ocr-evidence','./card-text-evidence'].includes(name)?require('../lib/'+name.slice(2)):deps[name]||analysisMocks[name],module,exports:module.exports,process:{env:{}},Set,Error,AbortSignal})
 const result=await module.exports.matchRemotePhoto(Buffer.alloc(0));assert.equal(result.candidates.length,0);assert(result.warnings.some(x=>x.includes('검색이 진행 중')))
})
test('photo query extraction joins split Korean and Japanese without changing raw OCR',()=>{const ocr={title:'나 오 하\nHP70\nニャオハ\nSprigatito 70 HP'};const raw=ocr.title;assert.deepEqual(new Set(photoQueries(ocr)),new Set(['나오하','ニャオハ','ニャオ']));assert.equal(ocr.title,raw)})
test('cold recognition reads a fresh descriptor view after remote candidates are indexed',async()=>{
 const events=[],ocr={title:'나 오 하',footer:'004/023',confidence:80},module={exports:{}}
 const deps={'./card-ocr':{readCardText:async()=>ocr},'./recognition':{createRecognizer:()=>async(buffer,options)=>{assert.equal(options.ocr,ocr);assert.equal(options.skipOcr,true);assert.equal(options.language,'ko');events.push('recognize');return {candidates:events.includes('cache')?[{id:641,visualScore:.98,edgeScore:.96}]:[],ocr}}},'./live-catalog':{isTcgSetQuery:require('../lib/live-catalog').isTcgSetQuery,searchCards:async options=>{assert.equal(options.q,'나오하');assert.equal(options.number,'004');assert.equal(options.language,'ko');events.push('search');return {cards:[{id:'pokemon-korea:ko:BS2023002004',image:'/image'}]}}},'./reference-cache':{ensureReference:async key=>{events.push('cache');assert.equal(key,'pokemon-korea:ko:BS2023002004')}},'./request-abort':{checkAbort:signal=>signal?.throwIfAborted()}}
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../lib/photo-catalog.js'),'utf8'),{require:name=>['./ocr-evidence','./card-text-evidence'].includes(name)?require('../lib/'+name.slice(2)):deps[name]||analysisMocks[name],module,exports:module.exports,process:{env:{}},Set,Error,AbortSignal})
 const result=await module.exports.matchRemotePhoto(Buffer.alloc(0));assert.equal(result.candidates[0].id,641);assert.deepEqual(events,['recognize','search','cache','recognize'])
})

test('a low-confidence Japanese last glyph can search a bounded raw prefix without rewriting OCR',()=>{const ocr={title:'TE uta.\nニャ オル\nニャ オ 八'},raw=ocr.title;const queries=photoQueries(ocr);assert.equal(queries.length,3);assert(queries.includes('ニャオ'));assert(!queries.includes('TE uta.'));assert.equal(ocr.title,raw)})

test('clear title scripts constrain the printed language while mixed scripts stay uncertain',()=>{const {titleLanguage}=require('../lib/photo-catalog');assert.equal(titleLanguage({title:'나 오 하 HP70'}),'ko');assert.equal(titleLanguage({title:'ニャ オル\nニャ オ 八'}),'ja');assert.equal(titleLanguage({title:'Sprigatito 70HP'}),'en');assert.equal(titleLanguage({title:'나오하 ニャオハ'}),null);assert.equal(titleLanguage({title:'博士的研究 VSTAR'}),null)})

function discovery({ocr,search,prepare=async()=>{},recognize=async()=>({candidates:[],ocr}),extraDeps={},env={}}){
 const module={exports:{}},deps={
  './card-ocr':{readCardText:async()=>ocr},'./recognition':{createRecognizer:()=>recognize},
  './live-catalog':{isTcgSetQuery:require('../lib/live-catalog').isTcgSetQuery,searchCards:search},'./reference-cache':{ensureReference:prepare},'./request-abort':{checkAbort:signal=>signal?.throwIfAborted()}}
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../lib/photo-catalog.js'),'utf8'),{require:name=>['./ocr-evidence','./card-text-evidence'].includes(name)?require('../lib/'+name.slice(2)):extraDeps[name]||deps[name]||analysisMocks[name],module,exports:module.exports,process:{env},Set,Error,AbortSignal,AbortController,setTimeout,clearTimeout})
 return module.exports.matchRemotePhoto
}

test('request keypoint preparations are released when a legacy printing wins',async()=>{
 let disposed=0
 const expected={indexCards:[{id:'verified-printing',language:'ko'}],candidates:[],ocr:{}}
 const match=discovery({ocr:{},search:async()=>{throw Error('Unexpected external search')},env:{POCKETBOOK_COMPACT_INDEX:'/qa/index'},extraDeps:{
  './db':{dialect:'postgres'},
  './card-ocr':{prepareOcr:async()=>{},readCardText:async()=>{throw Error('Unexpected OCR')}},
  './card-edges':{loadCv:async()=>({}),cropUprightCard:async()=>null},
  './card-keypoints':{preloadKeypoints:()=>{},compareKeypoints:async(_,options)=>{options.state.dispose=()=>disposed++;return null}},
  './compact-photo-index':{compareCompactIndex:async()=>null,comparePhotographedPrinting:async()=>null,compareKoreanPrintings:async()=>expected}
 }})
 assert.equal((await match(Buffer.alloc(0),{language:'ko'})).indexCards[0].id,'verified-printing')
 assert.equal(disposed,2)
})

test('out-of-aspect photos defer the initial printing probe without losing ordinary recognition',async()=>{
 for(const [width,height,initial] of [[360,504,true],[900,1200,false],[900,1054,false]]){
  const calls=[],match=discovery({env:{POCKETBOOK_COMPACT_INDEX:'/qa/index'},extraDeps:{
   sharp:()=>({metadata:async()=>({autoOrient:{width,height}})}),
   './card-ocr':{prepareOcr:async()=>{},readPromoTitle:async()=>assert.fail('Unexpected OCR')},
   './card-edges':{loadCv:async()=>({}),cropUprightCard:async()=>null},
   './card-keypoints':{preloadKeypoints:()=>{},compareKeypoints:async(_,options)=>{calls.push(options);return {indexCards:[{id:'verified-image',language:'ko'}],candidates:[],ocr:{}}}}
  }})
  assert.equal((await match(Buffer.alloc(0))).indexCards[0].id,'verified-image')
  assert.equal(calls.length,1);assert.equal(Boolean(calls[0].initial),initial)
  if(!initial)assert.equal(calls[0].deferWeak,true)
 }
})

test('ordinary and dense comparisons share one lazy boundary extraction',async()=>{
 const input=Buffer.from('same photo'),calls=[];let crops=0
 const match=discovery({env:{POCKETBOOK_COMPACT_INDEX:'/qa/index'},extraDeps:{
  './card-ocr':{prepareOcr:async()=>{},readPromoTitle:async()=>assert.fail('Unexpected OCR')},
  './card-edges':{loadCv:async()=>({}),cropUprightCard:async(photo,options)=>{assert.equal(photo,input);assert.equal(options.nested,true);assert.equal(options.edges,true);crops++;return null}},
  './card-keypoints':{preloadKeypoints:()=>{},compareKeypoints:async(_,options)=>{
   calls.push(options)
   if(!options.initial&&options.readBoundary)await options.readBoundary()
   return options.dense?{indexCards:[{id:'verified-dense',language:'ko'}],candidates:[],ocr:{}}:null
  }}
 }})
 assert.equal((await match(input)).indexCards[0].id,'verified-dense')
 assert.equal(crops,1);assert.equal(typeof calls[1].readBoundary,'function')
 assert.equal(calls[1].readBoundary,calls[2].readBoundary);assert.notEqual(calls[1].state,calls[2].state)
})

test('off-aspect boundary probes preserve complete dense and ordinary fallback on a miss',async()=>{
 for(const boundary of [null,Buffer.from('verified crop')])for(const probeWins of [false,true]){
  const calls=[],match=discovery({env:{POCKETBOOK_COMPACT_INDEX:'/qa/index'},extraDeps:{
   sharp:()=>({metadata:async()=>({autoOrient:{width:900,height:1054}})}),
   './card-ocr':{prepareOcr:async()=>{},readPromoTitle:async()=>null},
   './card-edges':{loadCv:async()=>({}),cropUprightCard:async()=>boundary},
   './card-keypoints':{preloadKeypoints:()=>{},compareKeypoints:async(_,options)=>{
    calls.push(options)
    if((options.boundaryOnly&&probeWins)||(!options.dense&&!options.deferWeak))return {indexCards:[{id:'verified-image',language:'ko'}],candidates:[],ocr:{}}
    return null
   }}
  }})
  assert.equal((await match(Buffer.alloc(0))).indexCards[0].id,'verified-image')
  const phases=calls.map(options=>options.boundaryOnly?'boundary':options.dense?'dense':options.deferWeak?'probe':'full')
  assert.deepEqual(phases,boundary?(probeWins?['probe','boundary']:['probe','boundary','dense','full']):['probe','dense','full'])
  if(boundary)assert.equal(calls[1].state,undefined)
  if(!boundary||!probeWins){assert.equal(calls[0].state,calls.at(-1).state);assert.notEqual(calls.at(-2).state,calls[0].state)}
 }
})

test('an image winner does not start OCR after its unfinished hint crop is cancelled',async()=>{
 let ocrCalls=0
 const match=discovery({ocr:{},search:async()=>{throw Error('Unexpected external search')},env:{POCKETBOOK_COMPACT_INDEX:'/qa/index'},extraDeps:{
  './db':{dialect:'postgres'},
  './card-ocr':{prepareOcr:async()=>{},readPromoTitle:async()=>{ocrCalls++;return null}},
  './card-edges':{loadCv:async()=>({}),cropUprightCard:async()=>null},
  './card-keypoints':{preloadKeypoints:()=>{},compareKeypoints:async()=>({indexCards:[{id:'verified-image',language:'ko'}],candidates:[],ocr:{}})}
 }})
 assert.equal((await match(Buffer.alloc(0))).indexCards[0].id,'verified-image')
 assert.equal(ocrCalls,0)
})

test('upright image candidates require independent printing verification before skipping OCR',async()=>{
 for(const verified of [undefined,null,{indexCards:[{id:'correct-reprint',language:'ja'}],candidates:[],ocr:{}}]){
  const events=[],candidate={indexCards:[{id:'same-art',language:'ja'}],candidates:[],ocr:{}}
  const match=discovery({env:{POCKETBOOK_COMPACT_INDEX:'/qa/index'},extraDeps:{
   sharp:()=>({metadata:async()=>({autoOrient:{width:360,height:504}})}),
   './card-ocr':{prepareOcr:async()=>{},readCardText:async()=>assert.fail('Unexpected OCR')},
   './card-edges':{loadCv:async()=>({}),cropUprightCard:async()=>null},
   './compact-photo-index':{compareCompactIndex:async()=>null,comparePhotographedPrinting:async()=>candidate},
   './card-keypoints':{preloadKeypoints:()=>{},verifyIndexedPrinting:async(_,id)=>{assert.equal(id,'same-art');events.push('printing');return verified},
    compareKeypoints:async()=>{events.push('fallback');return {...candidate,indexCards:[{id:'fallback',language:'ja'}]}}}
  }})
  assert.equal((await match(Buffer.alloc(0))).indexCards[0].id,verified===undefined?'same-art':verified===null?'fallback':'correct-reprint')
  assert.deepEqual(events,verified===null?['printing','fallback']:['printing'])
 }
})

test('regional ties never become candidates without a verified printing family',async()=>{
 for(const verified of [undefined,null,{indexCards:[{id:'correct-family',language:'ja'}],candidates:[],ocr:{}}]){
  const evidence={candidates:[{id:'unresolved-one'},{id:'unresolved-two'}]},events=[]
  const match=discovery({env:{POCKETBOOK_COMPACT_INDEX:'/qa/index'},extraDeps:{
   sharp:()=>({metadata:async()=>({autoOrient:{width:360,height:504}})}),
   './card-ocr':{prepareOcr:async()=>{},readCardText:async()=>assert.fail('Unexpected OCR')},
   './card-edges':{loadCv:async()=>({}),cropUprightCard:async()=>null},
   './compact-photo-index':{compareCompactIndex:async()=>null,comparePhotographedPrinting:async(_,options)=>{options.onFamilyCandidates(evidence);return null}},
   './card-keypoints':{preloadKeypoints:()=>{},verifyIndexedPrinting:async(_,id,options)=>{
    assert.equal(id,'unresolved-one');assert.equal(options.regionalFamily,evidence);events.push('verify');return verified
   },compareKeypoints:async()=>{events.push('fallback');return {indexCards:[{id:'fallback',language:'ja'}],candidates:[],ocr:{}}}}
  }})
  assert.equal((await match(Buffer.alloc(0))).indexCards[0].id,verified?'correct-family':'fallback')
  assert.deepEqual(events,verified?['verify']:['verify','fallback'])
 }
})

test('dense image comparison follows a missed ordinary comparison before request OCR',async()=>{
 const events=[],states=[],match=discovery({env:{POCKETBOOK_COMPACT_INDEX:'/qa/index'},extraDeps:{
  './card-ocr':{prepareOcr:async()=>{},readPromoTitle:async()=>assert.fail('Unexpected OCR')},
  './card-edges':{loadCv:async()=>({}),cropUprightCard:async()=>null},
  './card-keypoints':{preloadKeypoints:()=>{},compareKeypoints:async(_,options)=>{
   states.push(options.state);events.push(options.dense?'dense':'ordinary')
   options.state.dispose=()=>events.push(options.dense?'release-dense':'release-ordinary')
   return options.dense?{indexCards:[{id:'foil',language:'ko'}],candidates:[],ocr:{}}:null
  }}
 }})
 assert.equal((await match(Buffer.alloc(0))).indexCards[0].id,'foil')
 assert.equal(states[0],states[1]);assert.notEqual(states[0],states[2])
 assert.deepEqual(events,['ordinary','ordinary','dense','release-ordinary','release-dense'])
})

test('strong ordinary geometry can resolve its printing before dense matching',async()=>{
 const calls=[],match=discovery({env:{POCKETBOOK_COMPACT_INDEX:'/qa/index'},extraDeps:{
  './card-ocr':{prepareOcr:async()=>{},readPromoTitle:async()=>assert.fail('Unexpected OCR')},
  './card-edges':{loadCv:async()=>({}),cropUprightCard:async()=>null},
  './card-keypoints':{preloadKeypoints:()=>{},compareKeypoints:async(_,options)=>{
   calls.push(options)
   return calls.length===2?{indexCards:[{id:'late-ordinary',language:'ja'}],candidates:[],ocr:{}}:null
  }}
 }})
 assert.equal((await match(Buffer.alloc(0))).indexCards[0].id,'late-ordinary')
 assert.equal(calls[0].initial,true);assert.equal(calls[1].deferWeak,true);assert.equal(calls[1].dense,undefined);assert.equal(calls[1].initial,undefined)
 assert.equal(calls[0].state,calls[1].state)
})

test('a missed dense search resumes deferred ordinary evidence before OCR',async()=>{
 const calls=[],match=discovery({env:{POCKETBOOK_COMPACT_INDEX:'/qa/index'},extraDeps:{
  './card-ocr':{prepareOcr:async()=>{},readPromoTitle:async()=>assert.fail('Unexpected OCR')},
  './card-edges':{loadCv:async()=>({}),cropUprightCard:async()=>null},
  './card-keypoints':{preloadKeypoints:()=>{},compareKeypoints:async(_,options)=>{
   calls.push(options)
   return calls.length===4?{indexCards:[{id:'deferred-ordinary',language:'ja'}],candidates:[],ocr:{}}:null
  }}
 }})
 const result=await match(Buffer.alloc(0))
 assert.deepEqual(calls.map(options=>options.initial?'initial':options.dense?'dense':options.deferWeak?'probe':'full'),['initial','probe','dense','full'])
 assert.equal(result.indexCards?.[0]?.id,'deferred-ordinary')
 assert.equal(calls[0].state,calls[1].state);assert.equal(calls[0].state,calls[3].state)
 assert.notEqual(calls[0].state,calls[2].state)
})

test('compact and spatial matches avoid promo source discovery',async()=>{
 for(const mode of ['compact','promo','spatial']){
  const events=[],card={id:'tcgdex:en:mep-116',name:'Seel',language:'en',image:'/reference'},bytes=Buffer.alloc(1)
  const indexed=()=>({indexCards:[card],candidates:[],ocr:{},method:'printing+edges'})
  const match=discovery({env:{POCKETBOOK_COMPACT_INDEX:'/immutable'},extraDeps:{
   './db':{dialect:'postgres'},
   './card-ocr':{prepareOcr:async()=>{},readPromoTitle:async()=>{events.push('title');return mode==='promo'?{title:'Seel'}:null}},
   './card-edges':{loadCv:async()=>({}),cropUprightCard:async()=>bytes,edgeDescriptor:async()=>({bits:bytes}),edgeSimilarity:()=>1},
   './image-features':{fingerprint:async()=>({}),similarity:()=>1},
   './compact-photo-index':{compareCompactIndex:async()=>mode==='compact'?indexed():null,comparePhotographedPrinting:async()=>null,compareKoreanPrintings:async()=>null},
   './card-keypoints':{preloadKeypoints:()=>{},compareKeypoints:async()=>{events.push('spatial');return indexed()}},
   './english-promos':{preloadPromos:async()=>{},searchPromos:async()=>{events.push('promo');return [card]},rememberPreview:()=>{}},
   './live-catalog':{present:()=>card},
   './reference-cache':{downloadReference:async()=>({bytes})},
   './printing-comparison':{pixels:async()=>bytes,createCorrelation:()=>()=>1},
   './recognition':{textEvidence:()=>({score:1})}
  }})
  assert.equal((await match(bytes)).indexCards[0].id,card.id)
  assert.deepEqual(events.filter(event=>event!=='title'),mode==='compact'?[]:['spatial'])
  assert.ok(events.filter(event=>event==='title').length<=(mode==='compact'?0:1))
 }
})
const advertised=id=>({id,image:'/reference/'+id})
const strong=id=>({id,visualScore:.97,edgeScore:.95,evidence:{numberConflict:false}})

test('a single verified printing skips external discovery only after visual and printed confirmation',async()=>{
 const ocr={title:'Pineco',footer:'002/162',footerConfidence:90},hash='a'.repeat(64)
 let searches=0
 const recognition=async(_buffer,options)=>options.referenceCardId?
  {ocr,method:'ocr+edges',candidates:[{...strong(42),evidence:{numberMatch:true,nameScore:1}}]}:{ocr,candidates:[]}
 const run=discovery({ocr,search:async()=>{searches++;return {cards:[]}},
  prepare:async(key,options)=>{assert.equal(key,'tcgdex:en:sv05-002');assert.equal(options.expectedImageHash,hash);return {id:42}},
  extraDeps:{
   './db':{dialect:'postgres',getPool:()=>({})},
   './recognition':{ocrHints:()=>({names:['Pineco']}),createRecognizer:()=>recognition},
   './request-abort':{checkAbort:signal=>signal?.throwIfAborted(),query:async()=>[[{provider:'tcgdex',external_id:'sv05-002',name_key:'pineco',image_sha256:hash}]]}
  }})
 assert.equal((await run(Buffer.alloc(0))).candidates[0].id,42)
 assert.equal(searches,0)
})

test('an ambiguous printed identity keeps normal discovery available',async()=>{
 const ocr={title:'Pineco',footer:'002/162',footerConfidence:90}
 let searches=0,prepared=0
 const run=discovery({ocr,search:async()=>{searches++;return {cards:[]}},prepare:async()=>{prepared++},
  extraDeps:{
   './db':{dialect:'postgres',getPool:()=>({})},
   './recognition':{ocrHints:()=>({names:['Pineco']}),createRecognizer:()=>async()=>({ocr,candidates:[]})},
   './request-abort':{checkAbort:signal=>signal?.throwIfAborted(),query:async()=>[[1,2].map(id=>({
    provider:'tcgdex',external_id:'set-'+id,name_key:'pineco',image_sha256:'a'.repeat(64)
   }))]}
  }})
 await run(Buffer.alloc(0))
 assert.equal(prepared,0)
 assert.ok(searches>0)
})

test('verified Korean variants reuse the winning image only when both comparisons agree',async()=>{
 const ocr={title:'나로테',footer:'005/023',footerConfidence:90}
 const rows=['card','cardm'].map((external_id,i)=>({provider:'pokemon-korea',external_id,
  name_key:'나로테',set_code:'SVA',image_url:'https://fixture/'+external_id,image_sha256:String(i+1).repeat(64)}))
 for(const clear of [true,false]){
  let searches=0
  const prepared=[]
  const run=discovery({ocr,search:async()=>{searches++;return {cards:[]}},extraDeps:{
   './db':{dialect:'postgres',getPool:()=>({})},
   './request-abort':{checkAbort:s=>s?.throwIfAborted(),query:async()=>[rows]},
   './recognition':{ocrHints:()=>({names:['나로테']}),createRecognizer:()=>async(_,options)=>options.referenceCardId?
    {ocr,method:'ocr+edges',candidates:[{...strong(42),evidence:{numberMatch:true,nameScore:1}}]}:{ocr,candidates:[]}},
   './image-features':{fingerprint:async b=>b,similarity:(_,b)=>b[0]===1?.98:.94},
   './card-edges':{edgeDescriptor:async b=>({bits:b}),edgeSimilarity:(_,b)=>b[0]===1?.98:clear?.94:.97},
   './reference-cache':{getCachedImage:async()=>null,
    downloadReference:async card=>({bytes:Buffer.from([card.id.endsWith('m')?2:1])}),
    ensureReference:async(id,options)=>{prepared.push([id,options]);return {id:42}}}
  }})
  const match=await run(Buffer.from([0]))
  assert.equal(searches>0,!clear)
  assert.equal(prepared.length,clear?1:0)
  if(clear){
   assert.equal(match.candidates[0].id,42)
   assert.equal(prepared[0][0],'pokemon-korea:ko:card')
   assert.equal(prepared[0][1].preparedImage.sourceUrl,rows[0].image_url)
  }
 }
})

test('a remote page prepares two references at a time before rescoring',async()=>{
 const ocr={title:'Pineco',footer:'002/162'},ids=['a','b','c','d']
 let active=0,peak=0,completed=0
 const run=discovery({ocr,search:async()=>({cards:ids.map(advertised)}),
  prepare:async()=>{active++;peak=Math.max(peak,active);await Promise.resolve();active--;completed++},
  recognize:async()=>({candidates:completed===ids.length?[strong('a')]:[],ocr})})
 const result=await run(Buffer.alloc(0))
 assert.equal(peak,2)
 assert.equal(completed,ids.length)
 assert.equal(result.candidates[0].id,'a')
})

for(const title of ['','Wrongname'])test('unsupported textual English set falls back to its fraction without becoming a name query '+title,async()=>{
 const ocr={title,footer:'BRS 001/172',footerConfidence:85},queries=[]
 const run=discovery({ocr,search:async query=>{queries.push(query);return {cards:query.q==='001/172'?[advertised('right')]:[]}},recognize:async()=>({candidates:[strong('right')],ocr})})
 const result=await run(Buffer.alloc(0),{language:'en'})
 assert(queries.some(query=>query.q==='001/172'));assert(!queries.some(query=>query.q==='BRS'));assert.equal(result.candidates[0].id,'right')
})

for(const [language,title,set,number,total] of [['ko','나옹오독','M3','061','080'],['ja','ニャオ誤','SV1a','005','073'],['en','Meowthwrong','swsh9','061','172']]){
 for(const failure of ['empty','error','weak'])test(language+' printed set and number recover a '+failure+' name lookup',async()=>{
  const ocr={title,footer:set+' '+number+'/'+total,footerConfidence:85},queries=[],prepared=[]
  const fallback=language==='ko'?set+' '+number+'/'+total:set
  const run=discovery({ocr,search:async query=>{
   queries.push(query)
   if(query.q===fallback)return {cards:[advertised('right')]}
   if(failure==='error')throw Error('source failed')
   return {cards:failure==='weak'?[advertised('wrong')]:[],hasMore:failure==='weak',nextOffset:8}
  },prepare:async id=>prepared.push(id),recognize:async()=>({candidates:prepared.includes('right')?[strong('right')]:[],ocr})})
  const result=await run(Buffer.alloc(0),{language})
  assert.equal(queries.length,2);assert.equal(queries[1].q,fallback)
  assert.equal(queries[1].number,language==='ko'?'':number);assert.equal(queries[1].language,language)
  assert.equal(result.candidates[0].id,'right');assert.equal(result.ocr,ocr)
 })
}

test('an unreadable name uses the reliable printed set before a broad fraction lookup',async()=>{
 const ocr={title:'',footer:'M3 061/080',footerConfidence:85},queries=[]
 const run=discovery({ocr,search:async query=>{queries.push(query);return {cards:[advertised('meowth')]}},recognize:async()=>({candidates:[strong('meowth')],ocr})})
 const result=await run(Buffer.alloc(0),{language:'ko'})
 assert.equal(queries.length,1);assert.equal(queries[0].q,'M3 061/080');assert.equal(result.candidates[0].id,'meowth')
})

test('a failed name without a reliable set reserves a bounded printed fraction retry',async()=>{
 const ocr={title:'Meowthwrong',footer:'M3 061/080',footerConfidence:45},queries=[]
 const run=discovery({ocr,search:async query=>{queries.push(query);return {cards:query.q==='061/080'?[advertised('right')]:[]}},recognize:async()=>({candidates:[strong('right')],ocr})})
 const result=await run(Buffer.alloc(0),{language:'en'})
 assert(queries.some(query=>query.q==='061/080'&&query.number===''));assert(queries.length<=3)
 assert(!queries.some(query=>query.q==='M3'));assert.equal(result.candidates[0].id,'right')
})

test('only a Katakana name ending in a single Han glyph promotes its raw prefix over a second title line',()=>{
 for(const [title,queries] of [
  ['ャ ヤ オ\nニャ オ 八',['ニャオ八','ニャオ','ャヤオ']],
  ['ャ ヤ オ\nニャ オ 𠮷',['ニャオ𠮷','ニャオ','ャヤオ']],
  ['ャ ヤ オ\nニャ オ ハ',['ニャオハ','ャヤオ','ニャオ']],
  ['博士研究\n研究',['博士研究','研究','博士研']],
  ['피카츄카드\n나로테',['피카츄카드','나로테','피카츄카']],
  ['Pikachu\nRaichu',['Pikachu','Raichu']]
 ])assert.deepEqual(photoQueries({title}),queries)
})

test('an uncertain last Japanese glyph can discover the numbered printing within the existing request budget',async()=>{
 const title='ャ ヤ オ\nニャ オ 八',ocr={title,footer:'005/073',confidence:51}
 const key='tcgdex:ja:SV1a-005',queries=[],prepared=[]
 const run=discovery({ocr,search:async({q,language,number})=>{
  queries.push([q,language,number])
  return {cards:q==='ニャオ'&&number==='005'?[advertised(key)]:[]}
 },prepare:async id=>prepared.push(id),recognize:async()=>({candidates:prepared.map(strong),ocr})})
 const result=await run(Buffer.alloc(0))
 assert.deepEqual(queries,[['ニャオ八','ja','005'],['ニャオ','ja','005']])
 assert.deepEqual(prepared,[key])
 assert.equal(result.candidates[0].id,key)
 assert.equal(result.ocr.title,title)
})

for(const [language,title] of [['ko','피카츄'],['ja','ピカチュウ'],['en','Pikachu']])test('uncached '+language+' cards are prepared from API before comparison',async()=>{
 const ocr={title,footer:'025/165',confidence:80},cached=new Set(),events=[]
 const run=discovery({ocr,search:async options=>{events.push('api');assert.equal(options.language,language);assert.equal(options.number,'025');return {cards:[advertised(language)]}},prepare:async id=>{cached.add(id);events.push('prepare')},recognize:async(buffer,options)=>{events.push('compare');assert.equal(options.ocr,ocr);assert.equal(options.language,language);return {candidates:cached.has(language)?[strong(language)]:[],ocr}}})
 const result=await run(Buffer.alloc(0));assert.equal(result.candidates[0].id,language);assert.deepEqual(events,['compare','api','prepare','compare'])
})

test('a weak first page cannot hide a visually strong reference on the next API page',async()=>{
 const offsets=[],prepared=[],ocr={title:'Pikachu',footer:''}
 const run=discovery({ocr,search:async options=>{offsets.push(options.offset);return {cards:[advertised(options.offset===0?'wrong':'right')],hasMore:options.offset===0,nextOffset:8}},prepare:async id=>prepared.push(id),recognize:async()=>({candidates:[prepared.includes('right')?strong('right'):{id:'wrong',visualScore:.6,edgeScore:.5}],ocr})})
 const result=await run(Buffer.alloc(0));assert.deepEqual(offsets,[0,8]);assert.equal(result.candidates[0].id,'right')
})

test('advertised images that fail to download do not stop the next name search',async()=>{
 const queries=[],prepared=[],ocr={title:'Pikachu\nRaichu',footer:''}
 const run=discovery({ocr,search:async options=>{queries.push(options.q);return {cards:[advertised(options.q)]}},prepare:async id=>{if(id==='Pikachu')throw Error('missing image');prepared.push(id)},recognize:async()=>({candidates:[strong(prepared[0])],ocr})})
 const result=await run(Buffer.alloc(0));assert.deepEqual(queries,['Pikachu','Raichu']);assert.equal(result.candidates[0].id,'Raichu');assert(result.warnings.some(w=>w.includes('색인하지 못')))
})

test('an unreadable name still searches the printed fraction in the explicit language',async()=>{
 const ocr={title:'',footer:'025 / 165'},queries=[]
 const run=discovery({ocr,search:async options=>{queries.push(options);return {cards:[advertised('number')] }},recognize:async()=>({candidates:[strong('number')],ocr})})
 const result=await run(Buffer.alloc(0),{language:'ja'});assert.equal(queries.length,1);assert.equal(queries[0].q,'025/165');assert.equal(queries[0].language,'ja');assert.equal(result.detectedLanguage,'ja');assert(result.warnings.some(w=>w.includes('세트와 언어')));assert.equal(result.ocr.footer,'025 / 165')
})

test('a fraction without a known language uses bounded multi-language lookup and retains uncertainty',async()=>{
 const ocr={title:'',footer:'025/165'},queries=[]
 const run=discovery({ocr,search:async options=>{queries.push(options);return {cards:[]}}})
 const result=await run(Buffer.alloc(0));assert.equal(queries[0].language,'all');assert.equal(result.detectedLanguage,null);assert.equal(result.candidates.length,0);assert(result.warnings.some(w=>w.includes('번호로 검색')))
})

test('a misread footer number does not block a name-only retry or rewrite the OCR evidence',async()=>{
 const ocr={title:'Pikachu',footer:'999/165'},numbers=[]
 const run=discovery({ocr,search:async options=>{numbers.push(options.number);return {cards:options.number?[]:[advertised('right')]}},recognize:async()=>({candidates:[{...strong('right'),evidence:{numberConflict:true}}],ocr})})
 const result=await run(Buffer.alloc(0));assert.deepEqual(numbers,['999','','']);assert.equal(result.candidates[0].evidence.numberConflict,true);assert.equal(result.ocr.footer,'999/165')
})

test('an unavailable numbered search can still retry the same name without that filter',async()=>{
 const ocr={title:'Pikachu',footer:'999/165'},numbers=[]
 const run=discovery({ocr,search:async options=>{numbers.push(options.number);if(options.number)throw Error('numbered source unavailable');return {cards:[advertised('right')]}},recognize:async()=>({candidates:[strong('right')],ocr})})
 const result=await run(Buffer.alloc(0));assert.deepEqual(numbers,['999','']);assert.equal(result.candidates[0].id,'right');assert(result.warnings.some(w=>w.includes('검색에 실패')))
})

test('strong image scores with a contradictory printed number do not stop remote discovery',async()=>{
 let calls=0,prepared=0;const ocr={title:'Pikachu',footer:'025/165'}
 const run=discovery({ocr,search:async options=>{calls++;return {cards:[advertised(String(calls))],hasMore:true,nextOffset:options.offset+8}},prepare:async()=>prepared++,recognize:async()=>({candidates:[{...strong('wrong'),evidence:{numberConflict:true}}],ocr})})
 await run(Buffer.alloc(0));assert.equal(calls,3);assert.equal(prepared,3)
})

test('remote discovery is capped at three pages and twenty-four unique image attempts',async()=>{
 const pages=[],attempted=[],ocr={title:'Pikachu',footer:''}
 const run=discovery({ocr,search:async options=>{pages.push(options.offset);return {cards:Array.from({length:12},(_,i)=>advertised(String(options.offset+i))),hasMore:true,nextOffset:options.offset+8}},prepare:async id=>attempted.push(id)})
 const result=await run(Buffer.alloc(0));assert.deepEqual(pages,[0,8,16]);assert.equal(attempted.length,24);assert.equal(new Set(attempted).size,24);assert(result.warnings.some(w=>w.includes('자동 검색 범위')))
})

test('duplicate advertised references are not downloaded twice across pages',async()=>{
 let calls=0;const attempted=[],ocr={title:'Pikachu',footer:''}
 const run=discovery({ocr,search:async options=>({cards:[advertised('same')],hasMore:++calls<3,nextOffset:options.offset+8}),prepare:async id=>attempted.push(id)})
 await run(Buffer.alloc(0));assert.equal(calls,3);assert.deepEqual(attempted,['same'])
})

test('aborting an image preparation cannot start another API page or comparison',async()=>{
 const controller=new AbortController(),reason=Error('stop photo');let calls=0,compares=0
 const run=discovery({ocr:{title:'Pikachu',footer:''},search:async()=>{calls++;return {cards:[advertised('one'),advertised('two')],hasMore:true,nextOffset:8}},prepare:async()=>{controller.abort(reason);throw reason},recognize:async()=>{compares++;return {candidates:[]}}})
 await assert.rejects(run(Buffer.alloc(0),{signal:controller.signal}),error=>error===reason);assert.equal(calls,1);assert.equal(compares,1)
})

test('source failures retain warnings and the existing visual cache without inventing a match',async()=>{
 let calls=0,compares=0
 const run=discovery({ocr:{title:'Pikachu\nRaichu',footer:''},search:async()=>{calls++;throw Error('upstream unavailable')},recognize:async()=>{compares++;return {candidates:[]}}})
 const result=await run(Buffer.alloc(0));assert.equal(calls,2);assert.equal(compares,1);assert.equal(result.candidates.length,0);assert(result.warnings.some(w=>w.includes('검색에 실패')))
})

test('a failed first OCR name cannot spend every page attempt ahead of the next usable name',async()=>{
 const queries=[],ocr={title:'Pikachu\nRaichu',footer:''}
 const run=discovery({ocr,search:async options=>{queries.push(options.q);return {cards:[advertised(options.q)],hasMore:options.q==='Pikachu',nextOffset:options.offset+8}},prepare:async id=>{if(id==='Pikachu')throw Error('missing image')},recognize:async()=>({candidates:[strong('Raichu')],ocr})})
 const result=await run(Buffer.alloc(0));assert.deepEqual(queries,['Pikachu','Raichu']);assert.equal(result.candidates[0].id,'Raichu')
})

test('a later scoring failure is surfaced instead of returning stale candidates from an earlier page',async()=>{
 let scored=0;const failure=Error('database scoring failed'),ocr={title:'Pikachu',footer:''}
 const run=discovery({ocr,search:async options=>({cards:[advertised(String(options.offset))],hasMore:true,nextOffset:options.offset+8}),recognize:async()=>{if(++scored===3)throw failure;return {candidates:[{id:'weak',visualScore:.5,edgeScore:.4}],ocr}}})
 await assert.rejects(run(Buffer.alloc(0)),error=>error===failure);assert.equal(scored,3)
})

test('an explicitly selected reference skips unrelated API discovery and scores the original photo',async()=>{
 const photo=Buffer.from('original cropped photo'),ocr={title:'ニャオハ',footer:'004/023'};let comparisons=0
 const run=discovery({ocr,search:async()=>{throw Error('must not search')},prepare:async()=>{throw Error('route already prepared selected reference')},recognize:async(buffer,options)=>{comparisons++;assert.equal(buffer,photo);assert.equal(options.referenceCardId,900);assert.equal(options.language,'ko');assert.equal(options.ocr,ocr);return {candidates:[{id:900,visualScore:.4,edgeScore:.3}],ocr}}})
 const result=await run(photo,{language:'ko',referenceCardId:900});assert.equal(comparisons,1);assert.equal(result.candidates[0].visualScore,.4);assert.equal(result.detectedLanguage,'ko');assert.equal(result.warnings.length,0)
})

test('strong cached artwork with matching name and number skips remote discovery',async()=>{
 const ocr={title:'Pikachu',footer:'025/165'},card={...strong('cached'),evidence:{nameScore:.9,numberMatch:true}}
 let searched=0
 const run=discovery({ocr,search:async()=>{searched++;return {cards:[]}},
  prepare:async()=>assert.fail('unexpected reference preparation'),recognize:async()=>({candidates:[card],ocr})})
 assert.equal((await run(Buffer.alloc(0))).candidates[0].id,'cached')
 assert.equal(searched,0)
})

for(const evidence of [{nameScore:.9},{nameScore:.7,numberMatch:true},{nameScore:.9,numberMatch:true,setConflict:true}]){
 test('strong artwork alone cannot skip source lookup '+JSON.stringify(evidence),async()=>{
  const ocr={title:'Pikachu',footer:'025/165'}
  let searched=0
  const run=discovery({ocr,search:async()=>{searched++;return {cards:[]}},
   recognize:async()=>({candidates:[{...strong('cached'),evidence}],ocr})})
  await run(Buffer.alloc(0))
  assert(searched>0)
 })
}

test('verified reframed printing skips keypoints, while ambiguous reframed results fall through',async()=>{
 for(const verified of [undefined,null]){
  const photo=Buffer.from('photo'),crop=Buffer.from('crop'),events=[]
  const candidate={indexCards:[{id:'reframed',language:'ko'}],candidates:[],ocr:{}}
  const match=discovery({env:{POCKETBOOK_COMPACT_INDEX:'/qa/index'},extraDeps:{
   './db':{dialect:'postgres'},
   sharp:()=>({metadata:async()=>({autoOrient:{width:480,height:504}})}),
   './card-ocr':{prepareOcr:async()=>{}},
   './card-edges':{loadCv:async()=>({}),cropUprightCard:async()=>crop},
   './compact-photo-index':{compareCompactIndex:async()=>null,comparePhotographedPrinting:async(frame)=>{
    assert.equal(frame,crop);events.push('reframe');return candidate
   }},
   './card-keypoints':{preloadKeypoints:()=>{},verifyIndexedPrinting:async(frame,id)=>{assert.equal(frame,crop);assert.equal(id,'reframed');events.push('verify');return verified},
    compareKeypoints:async()=>{events.push('keypoints');return {...candidate,indexCards:[{id:'fallback',language:'ko'}]}}}
  }})
  const result=await match(photo,{language:'ko'})
  assert.equal(result.indexCards[0].id,verified===null?'fallback':'reframed')
  assert.deepEqual(events,verified===null?['reframe','verify','keypoints']:['reframe','verify'])
  if(verified===undefined)assert.equal(result.printingFamilyVerified,true)
 }
})

test('wide frames may try dense geometry first while narrower photos retain the ordinary search',async()=>{
 for(const width of [770,900]){
  const events=[]
  const match=discovery({env:{POCKETBOOK_COMPACT_INDEX:'/qa/index'},extraDeps:{
   './db':{dialect:'postgres'},
   sharp:()=>({metadata:async()=>({autoOrient:{width,height:900}})}),
   './card-ocr':{prepareOcr:async()=>{}},
   './card-edges':{loadCv:async()=>({}),cropUprightCard:async()=>null},
   './card-keypoints':{preloadKeypoints:()=>{},compareKeypoints:async(_,options)=>{
     events.push(options.dense?'dense':'ordinary')
     return {indexCards:[{id:'confirmed',language:'ko'}],candidates:[],ocr:{}}
    }}
  }})
  assert.equal((await match(Buffer.alloc(0),{language:'ko'})).indexCards[0].id,'confirmed')
  assert.deepEqual(events,width===900?['dense']:['ordinary'])
 }
})
