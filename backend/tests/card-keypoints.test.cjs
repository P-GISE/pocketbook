const {test,after}=require('node:test'),assert=require('node:assert/strict'),sharp=require('sharp')
const {cropUprightCard}=require('../lib/card-edges')
const {compareKeypoints}=require('../lib/card-keypoints')
const {getCompactImage}=require('../lib/compact-photo-index')
after(()=>require('../lib/card-ocr').closeOcr())

test('uncropped portrait backgrounds do not become directly aligned printing frames',async()=>{
    const {Module,createRequire}=require('node:module'),fs=require('node:fs'),filename=require.resolve('../lib/card-keypoints')
    const subject=new Module(filename,module)
    subject.filename=filename;subject.paths=module.paths;subject.require=createRequire(filename)
    subject._compile(fs.readFileSync(filename,'utf8')+'\nmodule.exports.upright=uprightPrintingPhotos',filename)
    const background=await sharp({create:{width:600,height:800,channels:3,background:'#ddd'}}).png().toBuffer()
    const card=await sharp({create:{width:600,height:840,channels:3,background:'#eee'}}).png().toBuffer()
    assert.equal((await subject.exports.upright([background])).length,0)
    assert.equal((await subject.exports.upright([card])).length,1)
})

test('a missing same-art rival stays uncertain instead of becoming a nonexistent family',async()=>{
    const {Module,createRequire}=require('node:module'),fs=require('node:fs'),filename=require.resolve('../lib/card-keypoints')
    const subject=new Module(filename,module)
    subject.filename=filename;subject.paths=module.paths;subject.require=createRequire(filename)
    subject._compile(fs.readFileSync(filename,'utf8')+'\nmodule.exports.siblings=printingSiblings',filename)
    const card={id:'one',language:'ja',name:'same',artHashVersion:1,artHash:Array(64).fill(0)}
    const other={...card,id:'two'},lookup={cards:[card,other],names:new Map([['ja:same',[0,1]]])}
    assert.equal(await subject.exports.siblings({card,pixels:Buffer.alloc(1)},lookup,async row=>row.id==='one'?{pixels:Buffer.alloc(1)}:null,()=>1),null)
})

test('blurred upright reprints retain independently corroborated printing evidence',async t=>{
    if(!process.env.POCKETBOOK_QA_FIXTURES||!process.env.POCKETBOOK_COMPACT_INDEX)return t.skip('Requires independently sourced QA photos and immutable index')
    const photo=require('node:fs').readFileSync(require('node:path').join(process.env.POCKETBOOK_QA_FIXTURES,'ja-oddish-blur.jpg'))
    assert.equal((await require('../lib/card-keypoints').verifyIndexedPrinting(photo,'tcgdex:ja:SV4a-001'))?.indexCards[0]?.id,'tcgdex:ja:SV2a-043')
})

test('quick and full searches prepare a photo only once within the same request',async t=>{
    if(!process.env.POCKETBOOK_COMPACT_INDEX)return t.skip('Requires the immutable QA image index')
    const {Module,createRequire}=require('node:module'),fs=require('node:fs')
    const filename=require.resolve('../lib/card-keypoints'),nativeRequire=createRequire(filename),subject=new Module(filename,module)
    const edges=nativeRequire('./card-edges')
    let crops=0
    subject.filename=filename;subject.paths=module.paths
    subject.require=name=>name==='./card-edges'?{...edges,cropUprightCard:(...args)=>{crops++;return edges.cropUprightCard(...args)}}:nativeRequire(name)
    subject._compile(fs.readFileSync(filename,'utf8'),filename)
    const image=getCompactImage('tcgdex:en:base1-63'),state={}
    assert(image)
    try{
        for(const quick of [true,false])assert.equal((await subject.exports.compareKeypoints(image.bytes,{quick,state}))?.indexCards[0]?.id,'tcgdex:en:base1-63')
        assert.equal(crops,1,'Falling back to full comparison must reuse the prepared photo')
        assert.equal(typeof state.dispose,'function')
        await assert.rejects(subject.exports.compareKeypoints(image.bytes,{dense:true,state}),/another feature density/)
    }finally{state.dispose?.()}
    const denseState={}
    try{
        assert.equal((await subject.exports.compareKeypoints(image.bytes,{dense:true,state:denseState}))?.indexCards[0]?.id,'tcgdex:en:base1-63')
        assert.equal(crops,2,'Dense fallback owns a separate prepared photo')
    }finally{denseState.dispose?.()}
})

test('standard and dense descriptors can share a caller-owned boundary without sharing native state',async t=>{
    if(!process.env.POCKETBOOK_COMPACT_INDEX)return t.skip('Requires the immutable QA image index')
    const image=getCompactImage('tcgdex:en:base1-63'),states=[{},{}]
    let pending,crops=0
    const readBoundary=()=>pending??=Promise.resolve().then(()=>{crops++;return null})
    try{
        for(const [i,dense] of [false,true].entries())assert.equal((await compareKeypoints(image.bytes,{dense,state:states[i],readBoundary}))?.indexCards[0]?.id,'tcgdex:en:base1-63')
        assert.equal(crops,1)
        assert.notEqual(states[0].prepared.queries[0],states[1].prepared.queries[0])
    }finally{states.forEach(state=>state.dispose?.())}
    assert(states.every(state=>state.prepared===null))
})

test('the captured browser photo retains its distinct ordinary printing with the default search',async t=>{
    if(!process.env.POCKETBOOK_QA_PAYLOADS||!process.env.POCKETBOOK_COMPACT_INDEX)return t.skip('Requires captured QA browser payloads and immutable index')
    const photo=require('node:fs').readFileSync(require('node:path').join(process.env.POCKETBOOK_QA_PAYLOADS,'ko-machamp.webp.png'))
    assert.equal((await compareKeypoints(photo))?.indexCards[0]?.id,'pokemon-korea:ko:BS2023014068')
    const state={}
    try{assert.equal((await compareKeypoints(photo,{initial:true,state}))?.indexCards[0]?.id,'pokemon-korea:ko:BS2023014068')}
    finally{state.dispose?.()}
})

test('a dense boundary probe verifies the captured foil using one query and releases native matrices',async t=>{
    if(!process.env.POCKETBOOK_QA_PAYLOADS||!process.env.POCKETBOOK_COMPACT_INDEX)return t.skip('Requires captured QA browser payloads and immutable index')
    const fs=require('node:fs'),path=require('node:path'),{Module,createRequire}=require('node:module'),filename=require.resolve('../lib/card-keypoints')
    const subject=new Module(filename,module);subject.filename=filename;subject.paths=module.paths;subject.require=createRequire(filename)
    let source=fs.readFileSync(filename,'utf8'),anchor='const queries=prepared?.queries||[]'
    assert.equal(source.split(anchor).length-1,1)
    subject._compile(source.replace(anchor,anchor+';module.probeQueries=queries'),filename)
    const photo=fs.readFileSync(path.join(process.env.POCKETBOOK_QA_PAYLOADS,'ko-volcarona-background.jpg.png'))
    const boundary=await cropUprightCard(photo,{nested:true,edges:true});assert(boundary)
    const result=await subject.exports.compareKeypoints(photo,{dense:true,boundaryOnly:true,readBoundary:async()=>boundary})
    assert.equal(subject.probeQueries.length,1)
    assert.equal(subject.probeQueries[0].buffer,boundary)
    assert.equal(result?.indexCards[0]?.id,'pokemon-korea:ko:BS2021009069')
    for(const query of subject.probeQueries)for(const key of ['image','keypoints','descriptors'])assert(query[key].isDeleted())
    assert.equal(await subject.exports.compareKeypoints(photo,{dense:true,boundaryOnly:true,readBoundary:async()=>null}),null)
    assert.equal(subject.probeQueries.length,0)
})

test('boundary geometry does no printing work and preserves the complete search on both outcomes',async t=>{
    if(!process.env.POCKETBOOK_QA_PAYLOADS||!process.env.POCKETBOOK_COMPACT_INDEX)return t.skip('Requires captured QA browser payloads and immutable index')
    const fs=require('node:fs'),path=require('node:path'),{Module,createRequire}=require('node:module'),filename=require.resolve('../lib/card-keypoints')
    const subject=new Module(filename,module);subject.filename=filename;subject.paths=module.paths;subject.require=createRequire(filename)
    let source=fs.readFileSync(filename,'utf8')
    for(const [before,after] of [
        ['const queries=prepared?.queries||[]','const queries=prepared?.queries||[];module.probeQueries=queries'],
        ['const referenceFor=printingReferenceReader()','if(module.geometryProbe)throw Error("Geometry probe entered printing");const referenceFor=printingReferenceReader()']
    ]){assert.equal(source.split(before).length-1,1);source=source.replace(before,after)}
    subject._compile(source,filename)
    assert.equal(typeof subject.exports.hasStrongBoundaryGeometry,'function')
    for(const [file,strong,id] of [['ko-machamp-background.jpg',true,'pokemon-korea:ko:BS2023014068'],['ko-volcarona-background.jpg',false,'pokemon-korea:ko:BS2021009069']]){
        const photo=fs.readFileSync(path.join(process.env.POCKETBOOK_QA_PAYLOADS,file+'.png'))
        const boundary=await cropUprightCard(photo,{nested:true,edges:true});assert(boundary)
        subject.geometryProbe=true
        assert.equal(await subject.exports.hasStrongBoundaryGeometry(photo,{readBoundary:async()=>boundary}),strong)
        assert.equal(subject.probeQueries.length,1);assert.equal(subject.probeQueries[0].buffer,boundary)
        for(const query of subject.probeQueries)for(const key of ['image','keypoints','descriptors'])assert(query[key].isDeleted())
        subject.geometryProbe=false
        assert.equal((await subject.exports.compareKeypoints(photo,{dense:!strong,readBoundary:async()=>boundary}))?.indexCards[0]?.id,id)
    }
    assert.equal(await subject.exports.hasStrongBoundaryGeometry(Buffer.alloc(0),{readBoundary:async()=>null}),undefined)
})

test('an initial single-query pass defers full preparation and resumes every ranked parent',async t=>{
    if(!process.env.POCKETBOOK_QA_FIXTURES||!process.env.POCKETBOOK_COMPACT_INDEX)return t.skip('Requires independently sourced QA photos and immutable index')
    const fs=require('node:fs'),path=require('node:path'),{Module,createRequire}=require('node:module')
    const filename=require.resolve('../lib/card-keypoints'),subject=new Module(filename,module),calls={rank:0,parents:[],queries:[],accumulated:0,crops:0}
    subject.filename=filename;subject.paths=module.paths;subject.require=createRequire(filename);subject.calls=calls
    let source=fs.readFileSync(filename,'utf8')
    for(const [before,after] of [
        ['readBoundary?readBoundary():cropUprightCard(buffer,{nested:true,edges:true})','readBoundary?readBoundary():(calls.crops++,cropUprightCard(buffer,{nested:true,edges:true}))'],
        ['matcher.match(reference,query.descriptors,matches)','calls.rank++;matcher.match(reference,query.descriptors,matches)'],
        ['const parent=await referenceFor(card)','calls.parents.push(card.id);const parent=await referenceFor(card)'],
        ['matcher.knnMatch(query.descriptors,ref.descriptors,matches,2)','calls.queries.push({id:card.id,query});matcher.knnMatch(query.descriptors,ref.descriptors,matches,2)'],
        ['function recognitionFor(results){','function recognitionFor(results){if(results===module.requestState?.prepared?.results)calls.accumulated++']
    ]){assert.equal(source.split(before).length-1,1);source=source.replace(before,after)}
    subject._compile('const calls=module.calls;\n'+source,filename)
    const photo=fs.readFileSync(path.join(process.env.POCKETBOOK_QA_FIXTURES,'ko-volcarona.webp')),state={}
    subject.requestState=state
    let preparation
    try{
        assert.equal(await subject.exports.compareKeypoints(photo,{initial:true,state}),null)
        preparation=state.prepared
        assert.equal(preparation.queries.length,1,'Initial comparison prepares only the 360-pixel query')
        const firstQuery=preparation.queries[0]
        assert.equal(firstQuery.image.cols,360)
        assert.equal(calls.crops,0,'Boundary extraction is deferred until full comparison')
        assert.equal(calls.rank,0,'Initial candidates come directly from weighted LSH votes')
        const initialParents=[...preparation.cards.keys()].slice(0,2)
        assert.deepEqual(calls.parents,initialParents)
        for(const id of initialParents)assert.deepEqual(calls.queries.filter(call=>call.id===id).map(call=>call.query),[firstQuery])
        assert.equal(preparation.ranked,undefined);assert.equal(preparation.results,undefined);assert.equal(preparation.triedParents,undefined)
        assert.equal(calls.accumulated,0,'A partial search must not accept its unfinished aggregate evidence')
        const parentStart=calls.parents.length,queryStart=calls.queries.length
        assert.equal(await subject.exports.compareKeypoints(photo,{state}),null)
        assert.equal(preparation.queries[0],firstQuery,'Resume reuses the original descriptors and native matrices')
        assert(preparation.queries.some(query=>query.image.cols===600),'Resume adds the full-resolution query')
        assert.equal(calls.crops,1,'Resume checks for a boundary crop once')
        const parents=preparation.ranked.slice(0,16).map(({card})=>card.id),rankCalls=calls.rank
        assert.equal(parents.length,Math.min(16,preparation.ranked.length));assert(parents.length>2);assert(rankCalls>0)
        assert.deepEqual(calls.parents.slice(parentStart),parents,'Resume includes every full-search parent, including initial candidates')
        for(const id of parents)assert.deepEqual(calls.queries.slice(queryStart).filter(call=>call.id===id).map(call=>call.query),preparation.queries)
        assert.deepEqual([...preparation.triedParents],parents)
        assert.equal(calls.accumulated,1,'Only the completed search evaluates the accumulated evidence')
        const results=preparation.results
        assert.equal(await subject.exports.compareKeypoints(photo,{state}),null)
        assert.equal(calls.rank,rankCalls);assert.equal(calls.crops,1)
        assert.equal(calls.parents.length,parentStart+parents.length)
        assert.equal(preparation.results,results)
    }finally{state.dispose?.()}
    assert.equal(state.prepared,null);assert.equal(state.dispose,null)
    assert.equal(preparation.queries.length,0);assert.equal(preparation.ranked.length,0)
    assert.equal(preparation.results.length,0);assert.equal(preparation.triedParents.size,0)
    assert.equal(preparation.cards.size,0);assert.equal(preparation.buffer,null)
    const abortPhoto=fs.readFileSync(path.join(process.env.POCKETBOOK_QA_FIXTURES,'ko-volcarona-background.jpg'))
    const controller=new AbortController(),abortedState={}
    controller.abort(new Error('Stopped keypoint search'))
    let abortedPreparation,abortedQueries
    try{
        await assert.rejects(compareKeypoints(abortPhoto,{initial:true,state:abortedState,signal:controller.signal}),/Stopped keypoint search/)
        abortedPreparation=abortedState.prepared
        assert.equal(abortedPreparation.queries.length,1)
        const firstQuery=abortedPreparation.queries[0]
        await assert.rejects(compareKeypoints(abortPhoto,{state:abortedState,signal:controller.signal}),/Stopped keypoint search/)
        assert.equal(abortedPreparation.queries[0],firstQuery)
        assert.equal(abortedPreparation.queries.length,3,'Full preparation includes raw 360, raw 600 and boundary queries')
        assert(abortedPreparation.boundaryQuery)
        abortedQueries=[...abortedPreparation.queries]
    }finally{abortedState.dispose?.()}
    assert.equal(abortedState.prepared,null);assert.equal(abortedPreparation.queries.length,0)
    assert.equal(abortedPreparation.cards.size,0);assert.equal(abortedPreparation.buffer,null)
    for(const query of abortedQueries)for(const native of [query.image,query.keypoints,query.descriptors])assert(native.isDeleted())
})

test('weak ordinary geometry defers printing work and preserves every full-search parent for fallback',async t=>{
    if(!process.env.POCKETBOOK_QA_PAYLOADS||!process.env.POCKETBOOK_COMPACT_INDEX)return t.skip('Requires captured QA browser payloads and immutable index')
    const fs=require('node:fs'),path=require('node:path'),{Module,createRequire}=require('node:module')
    const filename=require.resolve('../lib/card-keypoints'),subject=new Module(filename,module),calls={parents:[],matches:0,aggregate:0}
    subject.filename=filename;subject.paths=module.paths;subject.require=createRequire(filename);subject.calls=calls
    let source=fs.readFileSync(filename,'utf8')
    for(const [before,after] of [
        ['const parent=await referenceFor(card)','calls.parents.push(card.id);const parent=await referenceFor(card)'],
        ['matcher.knnMatch(query.descriptors,ref.descriptors,matches,2)','calls.matches++;matcher.knnMatch(query.descriptors,ref.descriptors,matches,2)'],
        ['function recognitionFor(results){','function recognitionFor(results){if(results===module.requestState?.prepared?.results)calls.aggregate++']
    ]){assert.equal(source.split(before).length-1,1);source=source.replace(before,after)}
    subject._compile('const calls=module.calls;\n'+source,filename)
    const photo=fs.readFileSync(path.join(process.env.POCKETBOOK_QA_PAYLOADS,'ko-volcarona-background.jpg.png')),state={}
    subject.requestState=state
    try{
        assert.equal(await subject.exports.compareKeypoints(photo,{initial:true,state}),null)
        const firstQuery=state.prepared.queries[0]
        calls.parents.length=0;calls.matches=0
        assert.equal(await subject.exports.compareKeypoints(photo,{deferWeak:true,state}),null)
        assert.equal(calls.matches,0,'Weak ordinary geometry must not spend precise matching work before dense fallback')
        assert.equal(calls.parents.length,0);assert.equal(calls.aggregate,0)
        const ranked=state.prepared.ranked
        assert.equal(state.prepared.queries[0],firstQuery)
        assert.equal(await subject.exports.compareKeypoints(photo,{state}),null)
        assert.equal(state.prepared.ranked,ranked,'Fallback reuses the complete ordinary ranking')
        assert.equal(calls.parents.length,16);assert.equal(calls.matches,48)
        assert.deepEqual(calls.parents,ranked.slice(0,16).map(({card})=>card.id))
        assert.equal(calls.aggregate,1)
    }finally{state.dispose?.()}
    assert.equal(state.prepared,null)
})

test('strong ordinary geometry keeps other same-art parents eligible to resolve the printing',async t=>{
    if(!process.env.POCKETBOOK_QA_PAYLOADS||!process.env.POCKETBOOK_COMPACT_INDEX)return t.skip('Requires captured QA browser payloads and immutable index')
    const photo=require('node:fs').readFileSync(require('node:path').join(process.env.POCKETBOOK_QA_PAYLOADS,'ko-machamp-background.jpg.png')),state={}
    try{
        assert.equal(await compareKeypoints(photo,{initial:true,state}),null)
        assert.equal((await compareKeypoints(photo,{deferWeak:true,state}))?.indexCards[0]?.id,'pokemon-korea:ko:BS2023014068')
    }finally{state.dispose?.()}
    assert.equal(state.prepared,null)
})

test('a photographed reprint is checked against same-name editions outside the initial shortlist',async t=>{
    if(!process.env.POCKETBOOK_QA_FIXTURES||!process.env.POCKETBOOK_COMPACT_INDEX)return t.skip('Requires the independently sourced QA photos and immutable index')
    const fs=require('node:fs'),path=require('node:path')
    const photo=fs.readFileSync(path.join(process.env.POCKETBOOK_QA_FIXTURES,'ja-oddish-background.jpg'))
    assert.equal((await compareKeypoints(photo))?.indexCards[0]?.id,'tcgdex:ja:SV2a-043')
})

test('foil photographs retain enough independent geometric support for their printed edition',async t=>{
    if(!process.env.POCKETBOOK_QA_FIXTURES||!process.env.POCKETBOOK_COMPACT_INDEX)return t.skip('Requires the independently sourced QA photos and immutable index')
    const fs=require('node:fs'),path=require('node:path')
    for(const [file,id] of [['ko-volcarona.webp','pokemon-korea:ko:BS2021009069'],['en-mewtwo.webp','tcgdex:en:swsh10.5-030']]){
        const photo=fs.readFileSync(path.join(process.env.POCKETBOOK_QA_FIXTURES,file))
        let result=await compareKeypoints(photo)
        t.diagnostic(file+': '+(result?'default search':'dense fallback'))
        if(!result)result=await compareKeypoints(photo,{dense:true})
        assert.equal(result?.indexCards[0]?.id,id,file)
        if(result.indexCards[0].language==='en')assert.equal(await require('../lib/printing-stamps').hasUnexplainedPrintingMark(photo,getCompactImage(id).bytes,{pose:result.printingPose}),false)
    }
})

test('edge reframing retains the original printing resolution',async()=>{
    const card=await sharp({create:{width:700,height:1000,channels:3,background:'#eee'}}).png().toBuffer()
    const photo=await sharp({create:{width:1200,height:1600,channels:3,background:'#333'}})
        .composite([{input:card,left:250,top:300}]).png().toBuffer()
    const cropped=await cropUprightCard(photo,{nested:true,edges:true})
    assert(cropped)
    const {width,height}=await sharp(cropped).metadata()
    assert(width>=690&&width<=710&&height>=990&&height<=1010,JSON.stringify({width,height}))
})

test('uniform photos never become a locally verified printing',async()=>{
    const photo=await sharp({create:{width:600,height:800,channels:3,background:'#ddd'}}).png().toBuffer()
    assert.equal(await compareKeypoints(photo),null)
    assert.equal(await compareKeypoints(photo,{dense:true}),null)
})

test('a stand interrupting the yellow border does not remove the card corners',async()=>{
    const card=await sharp({create:{width:600,height:840,channels:3,background:'#f3e070'}})
        .composite([{input:await sharp({create:{width:540,height:780,channels:3,background:'#604080'}}).png().toBuffer(),left:30,top:30},
            {input:await sharp({create:{width:60,height:30,channels:3,background:'#e02020'}}).png().toBuffer(),left:80,top:70}]).png().toBuffer()
    const photo=await sharp({create:{width:1000,height:1400,channels:3,background:'#222'}})
        .composite([{input:card,left:200,top:200},{input:await sharp({create:{width:300,height:120,channels:3,background:'#111'}}).png().toBuffer(),left:350,top:1000}]).png().toBuffer()
    const frame=await cropUprightCard(photo,{yellow:true})
    assert(frame)
    const {data,info}=await sharp(frame).removeAlpha().raw().toBuffer({resolveWithObject:true})
    assert.equal(info.width,360);assert.equal(info.height,504)
    const i=(50*360+60)*3
    assert(data[i]>150&&data[i+1]<80&&data[i+2]<80,'The printed header stayed in its card position')
})

test('shared artwork cannot replace missing name and printing evidence',async t=>{
    if(!process.env.POCKETBOOK_COMPACT_INDEX)return t.skip('Requires the immutable QA image index')
    for(const id of ['official-printing:ko:M6a-160','tcgdex:ja:M6a-160','tcgdex:en:base1-63']){
        const image=getCompactImage(id)
        assert(image,id)
        for(const quick of [false,true]){
            const result=await compareKeypoints(image.bytes,{quick})||await compareKeypoints(image.bytes,{quick,dense:true})
            assert.equal(result?.indexCards[0]?.id,id,(quick?'Quick positive control: ':'Positive control: ')+id)
        }
        const photo=await sharp(image.bytes).resize(360,504,{fit:'fill'}).composite([
            {input:await sharp({create:{width:360,height:65,channels:3,background:'#777'}}).png().toBuffer(),left:0,top:0},
            {input:await sharp({create:{width:360,height:64,channels:3,background:'#777'}}).png().toBuffer(),left:0,top:440}
        ]).png().toBuffer()
        assert.equal(await compareKeypoints(photo),null,id)
        assert.equal(await compareKeypoints(photo,{dense:true}),null,'Dense missing-printing control: '+id)
        assert.equal(await compareKeypoints(photo,{quick:true}),null,'Quick missing-printing control: '+id)
    }
})
