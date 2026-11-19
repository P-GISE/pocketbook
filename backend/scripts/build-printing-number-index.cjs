const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto'),sharp=require('sharp')
const {parseKey,validateImageUrl}=require('../lib/live-catalog')
const {pixels,printingFractionMarkRegion}=require('../lib/printing-comparison')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),hashPattern=/^[a-f0-9]{64}$/
const width=360,height=504

function expectedFraction(target){
    assert.ok(/^\d{1,3}$/.test(target.expectedNumber)&&/^\d{1,3}$/.test(target.expectedTotal)&&Number(target.expectedTotal)>0,'Invalid expected printing fraction')
    return {number:String(Number(target.expectedNumber)),total:String(Number(target.expectedTotal))}
}
function referenceKey(target){
    if(/^official-printing:ko:[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(target.id)&&hashPattern.test(target.sourceHash)&&hashPattern.test(target.thumbnailHash))return {provider:'pokemon-korea',language:'ko'}
    return parseKey(target.id)
}
function imageProvider(target){
    const {provider,language}=referenceKey(target)
    if(provider==='tcgdex'&&language==='ja'&&target.sourceUrl?.startsWith('https://www.pokemon-card.com/'))return 'pokemon-japan'
    if(provider==='tcgdex'&&language==='ko'&&target.sourceUrl?.startsWith('https://pokemoncard.co.kr/'))return 'pokemon-korea'
    return provider
}
function validateTargets(targets){
    assert.ok(Array.isArray(targets),'Targets must be an array')
    const seen=new Set()
    for(const target of targets){
        assert.ok(target&&typeof target.id==='string'&&!seen.has(target.id),'Invalid or duplicate target')
        const {provider,language}=referenceKey(target)
        assert.ok(hashPattern.test(target.sourceHash)&&hashPattern.test(target.thumbnailHash),'Invalid target hashes')
        expectedFraction(target)
        const url=validateImageUrl(target.sourceUrl,imageProvider(target))
        if(provider==='tcgdex'&&new URL(url).hostname==='assets.tcgdex.net')assert.ok(new URL(url).pathname.startsWith('/'+language+'/'),'Target language mismatch')
        seen.add(target.id)
    }
}
function patchBounds([left,top,w,h],mark){
    if(mark){
        const right=Math.max(left+w,mark[0]+mark[2]),bottom=Math.max(top+h,mark[1]+mark[3])
        left=Math.min(left,mark[0]);top=Math.min(top,mark[1]);w=right-left;h=bottom-top
    }
    const x=Math.max(0,left-2),y=Math.max(0,top-2)
    return {left:x,top:y,width:Math.min(width,left+w+2)-x,height:Math.min(height,top+h+2)-y}
}
function validateEntry(entry,target){
    assert.ok(entry&&typeof entry.id==='string','Invalid entry')
    referenceKey(entry)
    assert.ok(hashPattern.test(entry.sourceHash)&&hashPattern.test(entry.thumbnailHash),'Invalid entry hashes')
    assert.ok(typeof entry.number==='string'&&typeof entry.total==='string'&&/^(0|[1-9]\d{0,2})$/.test(entry.number)&&/^[1-9]\d{0,2}$/.test(entry.total),'Invalid printed fraction')
    if(target){
        assert.ok(entry.sourceHash===target.sourceHash&&entry.thumbnailHash===target.thumbnailHash,'Entry source binding mismatch')
        assert.deepEqual({number:entry.number,total:entry.total},expectedFraction(target),'Printing metadata mismatch')
    }
    assert.ok(Array.isArray(entry.region)&&entry.region.length===4&&entry.region.every(Number.isInteger),'Invalid fraction region')
    const [left,top,w,h]=entry.region
    assert.ok(left>=1&&top>=1&&w>0&&h>0&&left+w<=359&&top+h<=503,'Fraction region outside gradient bounds')
    assert.deepEqual(entry.markRegion,printingFractionMarkRegion(entry.region),'Invalid printing mark region')
    const patch=patchBounds(entry.region,entry.markRegion)
    assert.ok(entry.patch&&Object.keys(patch).every(key=>entry.patch[key]===patch[key]),'Invalid patch bounds')
    assert.ok(Array.isArray(entry.variants)&&entry.variants.length===3,'Invalid variants')
    for(const value of entry.variants){
        assert.equal(typeof value,'string','Invalid patch encoding')
        const bytes=Buffer.from(value,'base64')
        assert.ok(bytes.length===patch.width*patch.height&&bytes.toString('base64')===value,'Invalid patch bytes')
    }
}
async function createEntry(target,bytes,fraction){
    assert.equal(sha(bytes),target.sourceHash,'Source checksum mismatch')
    assert.deepEqual({number:fraction.number,total:fraction.total},expectedFraction(target),'Printing metadata mismatch')
    const markRegion=printingFractionMarkRegion(fraction.region)
    const entry={id:target.id,sourceHash:target.sourceHash,thumbnailHash:target.thumbnailHash,...fraction,markRegion,patch:patchBounds(fraction.region,markRegion),variants:[]}
    const base=await pixels(bytes)
    assert.equal(base.length,width*height,'Invalid source pixel channels')
    for(const sigma of [0,.8,1.5]){
        const data=sigma?await sharp(base,{raw:{width,height,channels:1}}).blur(sigma).greyscale().raw().toBuffer():base
        assert.equal(data.length,width*height,'Invalid variant pixel channels')
        const patch=Buffer.alloc(entry.patch.width*entry.patch.height)
        for(let y=0;y<entry.patch.height;y++){
            const start=(entry.patch.top+y)*width+entry.patch.left
            data.copy(patch,y*entry.patch.width,start,start+entry.patch.width)
        }
        entry.variants.push(patch.toString('base64'))
    }
    validateEntry(entry)
    return entry
}
async function build(outputDir,targetsFile){
    assert.ok(path.isAbsolute(outputDir)&&path.isAbsolute(targetsFile),'Both paths must be absolute')
    const output=path.join(outputDir,'printing-number-index.json'),proofFile=path.join(outputDir,'printing-number-proof.json')
    assert.ok(![output,proofFile,output+'.tmp',proofFile+'.tmp'].includes(path.resolve(targetsFile)),'Target file conflicts with output')
    const targets=JSON.parse(await fs.readFile(targetsFile,'utf8'))
    validateTargets(targets)
    const entries=new Map(),proof=[],byId=new Map(targets.map(target=>[target.id,target]))
    try{
        const saved=JSON.parse(await fs.readFile(output,'utf8'))
        assert.ok(saved.version===2&&Array.isArray(saved.entries),'Invalid index')
        for(const entry of saved.entries){
            const target=byId.get(entry.id),sameSource=target&&entry.sourceHash===target.sourceHash&&entry.thumbnailHash===target.thumbnailHash
            assert.ok(target,'Saved entry is outside the requested targets')
            validateEntry(entry,sameSource?target:undefined);assert.ok(!entries.has(entry.id),'Duplicate saved entry');entries.set(entry.id,entry)
        }
    }catch(error){if(error.code!=='ENOENT')throw error}
    await fs.mkdir(outputDir,{recursive:true})
    let checkpoint=Promise.resolve(),next=0
    const counts=()=>({total:targets.length,passed:proof.filter(row=>row.status==='passed').length,failed:proof.filter(row=>row.status==='failed').length})
    const save=()=>checkpoint=checkpoint.then(async()=>{
        const payload=JSON.stringify({version:2,entries:[...entries.values()].sort((a,b)=>a.id.localeCompare(b.id))})
        await fs.writeFile(output+'.tmp',payload);await fs.rename(output+'.tmp',output)
        await fs.writeFile(proofFile+'.tmp',JSON.stringify({...counts(),indexHash:sha(payload),entries:[...proof].sort((a,b)=>a.id.localeCompare(b.id))}))
        await fs.rename(proofFile+'.tmp',proofFile)
    })
    const {downloadReference}=require('../lib/reference-cache'),{readPrintingFractionRegion,closeOcr}=require('../lib/card-ocr')
    try{
        const jobs=await Promise.allSettled(Array.from({length:Math.min(4,targets.length)},async()=>{
            while(next<targets.length){
                const target=targets[next++],expected=expectedFraction(target),binding={id:target.id,sourceHash:target.sourceHash,thumbnailHash:target.thumbnailHash,expectedNumber:expected.number,expectedTotal:expected.total}
                let stage='source',entry=entries.get(target.id),resumed=false,observedFraction
                try{
                    if(entry?.sourceHash===target.sourceHash&&entry.thumbnailHash===target.thumbnailHash)resumed=true
                    else{
                        let downloaded
                        for(let attempt=0;attempt<2;attempt++){
                            try{downloaded=await downloadReference({id:target.id,sourceImageUrl:target.sourceUrl,imageProvider:imageProvider(target),metadataFallback:true,verifiedImageSha256:target.sourceHash});break}
                            catch(error){if(attempt===1)throw error}
                        }
                        stage='fraction'
                        const fraction=await readPrintingFractionRegion(downloaded.bytes)
                        assert.ok(fraction,'No consistent printing fraction')
                        observedFraction={number:fraction.number,total:fraction.total};stage='metadata'
                        assert.deepEqual(observedFraction,expected,'Printing metadata mismatch')
                        stage='patch';entry=await createEntry(target,downloaded.bytes,fraction);entries.set(target.id,entry)
                    }
                    proof.push({...binding,status:'passed',resumed,number:entry.number,total:entry.total,region:entry.region,markRegion:entry.markRegion,variantHashes:entry.variants.map(value=>sha(Buffer.from(value,'base64')))})
                }catch{proof.push({...binding,status:'failed',stage,...(observedFraction?{observedFraction}:{})})}
                await save()
                console.log(JSON.stringify({...counts(),last:target.id}))
            }
        }))
        const failed=jobs.find(job=>job.status==='rejected')
        if(failed)throw failed.reason
        await save()
        console.log(JSON.stringify({...counts(),indexHash:sha(await fs.readFile(output))}))
        return counts()
    }finally{try{await checkpoint}finally{await closeOcr()}}
}
if(require.main===module){
    const args=process.argv.slice(2)
    Promise.resolve().then(()=>{assert.equal(args.length,2,'Usage: node build-printing-number-index.cjs ABS_OUTPUT_DIR ABS_TARGETS_JSON');return build(...args)})
        .then(result=>{if(result.failed)process.exitCode=1})
        .catch(()=>{console.error(JSON.stringify({error:'Number artifact build failed; validate inputs and existing artifact'}));process.exitCode=1})
}
module.exports={validateTargets,validateEntry,createEntry,build}
