import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const source=await readFile(new URL('../src/lib/cardCatalog.js',import.meta.url),'utf8')
const {matchCatalog,registrationRecord,normalizeCatalog,priceSummary}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
const card={id:1,name:'Alakazam',image:'/api/cards/catalog/1/image',visualScore:.99,person:'Pokémon',clue:'Base Set · 1 · en',prices:[{amount:47.99,currency:'EUR',provider:'cardmarket',type:'trend',variant:'unspecified',observedAt:'2026-10-19T10:00:00Z'}]}

test('registration sends lossless pixels when they fit the catalog image limit',async()=>{
    const prefix='data:image/png;base64,',jpeg='data:image/jpeg;base64,abcd'
    for(const length of [2500000,2500004]){
        const png=prefix+'A'.repeat(length)
        const photo={toDataURL:type=>type==='image/png'?png:jpeg}
        const client={post:async(url,{image})=>{
            assert.equal(image,length===2500000?png:jpeg)
            return {data:{cards:[]}}
        }}
        await matchCatalog(photo,client,()=>{},undefined,undefined,null,true)
    }
})

test('evidence labels report only observed matches and disclose comparison-only correction',async()=>{
    const {recognitionSummary}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
    const label=recognitionSummary({evidence:{numberMatch:true,hpMatch:true,bodyMatch:false,iconScore:.9},recognition:{transform:{rotation:90,mirrored:true,enhanced:true},evidenceLimited:true}})
    assert.match(label,/번호.*HP/);assert.doesNotMatch(label,/설명 일치/)
    assert.match(label,/90.*좌우반전.*밝기.*일부.*원본/)
    assert.equal(recognitionSummary(null),'')
})

test('clear printed identity conflicts cannot pass any image matching path',async()=>{
    for(const method of ['ocr+edges','image-candidates',null]){
        for(const conflict of ['nameConflict','numberConflict','setConflict']){
            const cards=[{...card,ocrScore:.99,edgeScore:.99,evidence:{[conflict]:true,hpMatch:true,bodyMatch:true}}]
            const result=await matchCatalog({toDataURL:()=> 'photo'},{post:async()=>({data:{cards,recognition:method?{method}:undefined}})},async(photo,items)=>items.map(c=>({...c,score:.99})))
            assert.deepEqual(result,[],`${method}/${conflict}`)
        }
    }
})

test('catalog keeps bounded evidence and preserves manual review requirements',async()=>{
    const evidence={hpMatch:true,bodyMatch:true,setMatch:true,nameConflict:false,iconScore:.85,queryHp:70,refHp:70,untrusted:'discard'}
    const candidate={...card,ocrScore:.9,edgeScore:.9,evidence,evidenceStatus:'limited',needsReview:true}
    const normalized=normalizeCatalog([candidate])[0]
    assert.equal(normalized.evidence.hpMatch,true)
    assert.equal(normalized.evidence.untrusted,undefined)
    assert.equal(normalized.evidenceStatus,'limited')
    const matches=await matchCatalog({toDataURL:()=> 'photo'},{post:async()=>({data:{cards:[candidate],recognition:{method:'ocr+edges'}}})},()=>{throw Error('no neural load')})
    assert.equal(matches[0].needsReview,true)
    assert.equal(normalizeCatalog([{...candidate,evidence:{iconScore:Infinity,queryHp:-1,hpMatch:'true'}}])[0].evidence.iconScore,undefined)
})

test('strict server image and edge evidence skips optional neural preparation',async()=>{
    const recognition={method:'image-candidates',ocr:{title:'noise'}}
    const cards=[{...card,id:'pineco',visualScore:.967059,edgeScore:.946429,ocrScore:.33},
        {...card,id:'visual-boundary',visualScore:.9,edgeScore:.75},
        {...card,id:'weak-visual',visualScore:.899,edgeScore:.99},
        {...card,id:'weak-edge',visualScore:.99,edgeScore:.749},
        {...card,id:'non-finite',visualScore:Infinity,edgeScore:.99},
        {...card,id:'over-range',visualScore:.99,edgeScore:1.1}]
    const result=await matchCatalog({toDataURL:()=> 'photo'},{post:async()=>({data:{cards,recognition,warnings:['원천 일부 지연']}})},()=>{throw Error('strict server evidence must not load MobileNet')})
    assert.deepEqual(result.map(c=>c.id),['pineco','visual-boundary'])
    assert.ok(result.every(c=>c.needsReview&&c.recognition.method==='visual+edges'))
    assert.deepEqual(result[0].recognition.ocr,recognition.ocr)
    assert.match(result[0].warnings.join(' '),/원천 일부 지연.*직접 확인/)
})

test('a server-verified printing is displayed without loading MobileNet',async()=>{
    const candidate={...card,id:'official-printing:ko:M6a-160',visualScore:.806,edgeScore:.601}
    let ranked=false
    const result=await matchCatalog({toDataURL:()=> 'photo'},{post:async()=>({data:{
        cards:[candidate],recognition:{method:'printing+edges'}
    }})},async()=>{ranked=true;return []})
    assert.equal(ranked,false)
    assert.equal(result[0].id,candidate.id)
    assert.equal(result[0].needsReview,true)
})

test('incomplete neural comparison retains confidence rules and discloses compared candidate counts',async()=>{
    const cards=[{...card,id:'matched',visualScore:.8,edgeScore:.5},{...card,id:'not-compared',visualScore:.8,edgeScore:.5},{...card,id:'low-neural',visualScore:.8,edgeScore:.5}]
    const result=await matchCatalog({toDataURL:()=> 'photo'},{post:async()=>({data:{cards,recognition:{method:'image-candidates'}}})},async(photo,items)=>Object.assign([{...items[0],score:.92},{...items[2],score:.6}],{comparisonIncomplete:true}))
    assert.deepEqual(result.map(c=>c.id),['matched'])
    assert.equal(result[0].recognition.method,'mobilenet');assert.equal(result[0].needsReview,true)
    assert.equal(result[0].recognition.candidateCount,2)
    assert.match(result[0].warnings.join(' '),/2.*3.*직접 확인/)
    await assert.rejects(matchCatalog({toDataURL:()=> 'photo'},{post:async()=>({data:{cards}})},async(photo,items)=>Object.assign([{...items[0],score:.6},{...items[2],score:.6}],{comparisonIncomplete:true})),/2.*3.*직접 확인/)
})

test('source and index failures survive matching instead of appearing as a clean no-match',async()=>{
    const warnings=['일부 후보 이미지를 색인하지 못했습니다.']
    const key='pokemon-korea:ko:BS2023002004'
    const bodySeen=[]
    let cards=[]
    const client={post:async(url,body)=>{bodySeen.push(body);return {data:{cards,warnings,recognition:{method:'image-candidates'}}}}}
    const photo={toDataURL:()=> 'photo'}
    const rank=async(photo,items)=>items.map(c=>({...c,score:.99}))
    await assert.rejects(matchCatalog(photo,client,rank),/색인하지 못했습니다/)
    assert.deepEqual(bodySeen[0],{image:'photo'})
    cards=[{...card,id:key}]
    const result=await matchCatalog(photo,client,rank,()=>true,undefined,key)
    assert.deepEqual(bodySeen[1],{image:'photo',referenceId:key})
    assert.deepEqual(result[0].warnings,warnings)
    await assert.rejects(matchCatalog(photo,client,async()=>[{...cards[0],score:.1}],()=>true,undefined,key),/색인하지 못했습니다/)
})

test('metadata-only Korean cards remain browseable but never enter image recognition',async()=>{
    const metadata={...card,id:2,name:'로젤리아',language:'ko',image:null,edgeImage:null}
    const records=normalizeCatalog({cards:[metadata,card,{...metadata,id:3,image:'javascript:bad'}]})
    assert.deepEqual(records.map(c=>[c.id,c.name,c.image]),[['2','로젤리아',null],['1','Alakazam',card.image]])
    const client={post:async()=>({data:{cards:[metadata,card]}})}
    await matchCatalog({toDataURL:()=> 'photo'},client,async(photo,items)=>{
        assert.deepEqual(items.map(c=>c.id),['1'])
        return items.map(c=>({...c,score:.99}))
    })
    client.post=async()=>({data:{cards:[metadata]}})
    assert.deepEqual(await matchCatalog({toDataURL:()=> 'photo'},client,()=>{throw Error('No image to rank')}),[])
    assert.throws(()=>registrationRecord({manual:false,match:metadata,selectedImage:'reference'}),/DB 기준 이미지/)
})

test('cancelled catalog HTTP requests preserve cancellation and never rank results',async()=>{
    const controller=new AbortController()
    const pending=matchCatalog({toDataURL:()=> 'image'},{post:(url,body,config)=>new Promise((resolve,reject)=>{
        assert.equal(config?.signal,controller.signal)
        config.signal.addEventListener('abort',()=>reject(Object.assign(Error('cancelled'),{name:'CanceledError',code:'ERR_CANCELED'})),{once:true})
    })},()=>{throw Error('must not rank')},()=>true,controller.signal)
    controller.abort()
    await assert.rejects(pending,{code:'ERR_CANCELED'})
})
test('comparison uses the internal DB API, then ranks local image candidates',async()=>{
    const matches=await matchCatalog({toDataURL:()=> 'data:image/jpeg;base64,test'},{post:async(url,body)=>{assert.equal(url,'/cards/catalog/match');assert.ok(body.image);return {data:{cards:[card]}}}},async(image,cards)=>cards.map(c=>({...c,score:.98})))
    assert.equal(matches[0].id,'1');assert.equal(matches[0].prices[0].currency,'EUR')
    const cancelled=await matchCatalog({toDataURL:()=> ''},{post:async()=>({data:{cards:[card]}})},()=>{throw Error('must not rank')},()=>false)
    assert.deepEqual(cancelled,[])
})
test('registration keeps DB identity and original/edited photos when choosing a reference image',()=>{
    const record=registrationRecord({form:{name:'내 이름',memo:'메모'},manual:true,match:card,selectedImage:'reference',scan:'scan',original:'raw',id:'owned1'})
    assert.equal(record.name,'내 이름');assert.equal(record.image,card.image);assert.equal(record.scannedImage,'scan');assert.equal(record.catalogId,1)
    assert.equal(registrationRecord({manual:false,match:card,selectedImage:'scan',scan:'scan',id:'owned2'}).name,'Alakazam')
    assert.throws(()=>registrationRecord({manual:false,match:null,selectedImage:'reference'}))
    assert.equal(normalizeCatalog({cards:[{...card,image:'javascript:bad'}]}).length,0)
    assert.match(priceSummary(card),/EUR/)
})

test('low neural confidence retains close DB candidates for explicit manual review',async()=>{
    const client={post:async()=>({data:{cards:[{...card,name:'Charizard',visualScore:.828}]}})}
    const result=await matchCatalog({toDataURL:()=> 'image'},client,async(image,cards)=>cards.map(c=>({...c,score:.5})))
    assert.equal(result[0].name,'Charizard');assert.equal(result[0].needsReview,true)
    client.post=async()=>({data:{cards:[{...card,visualScore:.5}]}})
    assert.deepEqual(await matchCatalog({toDataURL:()=> 'image'},client,async(image,cards)=>cards.map(c=>({...c,score:.5}))),[])
})

test('OCR and edge results retain server order without being discarded by MobileNet',async()=>{
    const recognition={method:'ocr+edges',ocr:{title:'Charizard'},queryEdge:'png'}
    const result=await matchCatalog({toDataURL:()=> 'image'},{post:async()=>({data:{cards:[{...card,name:'Charizard',visualScore:.8,edgeScore:.6,ocrScore:.8,matchScore:.8}],recognition}})},()=>{throw Error('OCR ordering must not be overwritten')})
    assert.equal(result[0].name,'Charizard');assert.equal(result[0].recognition.ocr.title,'Charizard');assert.equal(result[0].needsReview,false)
})

test('unreadable text below strict server evidence uses MobileNet scores rather than edge ordering',async()=>{
    const recognition={method:'image-candidates',ocr:{title:'',footer:'',confidence:0},indexedCards:15617}
    const first={...card,id:1,name:'Edge winner',visualScore:.89,edgeScore:.9,ocrScore:0}
    const second={...card,id:2,name:'Neural winner',visualScore:.55,edgeScore:.2,ocrScore:0}
    const result=await matchCatalog({toDataURL:()=> 'image'},{post:async()=>({data:{cards:[first,second],recognition}})},async(photo,items)=>items.map(c=>({...c,score:c.id==='2'?.94:.79})))
    assert.equal(result[0].id,'2')
    assert.equal(result[0].recognition.method,'mobilenet')
    assert.equal(result[0].matchScore,.94)
})
test('OCR candidates without enough text evidence also invoke MobileNet',async()=>{
    let ranked=false
    const result=await matchCatalog({toDataURL:()=> 'image'},{post:async()=>({data:{cards:[{...card,visualScore:.89,edgeScore:.9,ocrScore:0}],recognition:{method:'ocr+edges',ocr:{title:'noise'}}}})},async(photo,items)=>{ranked=true;return items.map(c=>({...c,score:.92}))})
    assert.equal(ranked,true);assert.equal(result[0].recognition.method,'mobilenet')
})
test('leaving during MobileNet comparison discards its result',async()=>{
    const controller=new AbortController()
    let compared=false
    const result=await matchCatalog({toDataURL:()=> 'image'},{post:async()=>({data:{cards:[card],recognition:{method:'image-candidates'}}})},async(photo,items,current,signal)=>{compared=true;assert.equal(signal,controller.signal);controller.abort();return items.map(c=>({...c,score:.99}))},()=>true,controller.signal)
    assert.equal(compared,true)
    assert.deepEqual(result,[])
})

test('optional ranking failure retains only strong finite server evidence for manual review',async()=>{
    const recognition={method:'image-candidates',ocr:{title:'',footer:''},queryEdge:'edge'}
    const cards=[{...card,id:'strong',visualScore:.82,edgeScore:.4,matchScore:.71},
        {...card,id:'weak-visual',visualScore:.74,edgeScore:.99},
        {...card,id:'weak-edge',visualScore:.99,edgeScore:.29},
        {...card,id:'non-finite',visualScore:Infinity,edgeScore:.9},
        {...card,id:'invalid-range',visualScore:1.1,edgeScore:.9}]
    const result=await matchCatalog({toDataURL:()=> 'photo'},{post:async()=>({data:{cards,recognition,warnings:['원천 일부 지연']}})},async()=>{throw Object.assign(Error('timed out'),{code:'VISION_TIMEOUT'})})
    assert.deepEqual(result.map(c=>c.id),['strong'])
    assert.equal(result[0].needsReview,true);assert.equal(result[0].recognition.method,'visual+edges')
    assert.equal(result[0].recognition.queryEdge,'edge');assert.equal(result[0].score,undefined)
    assert.equal(result[0].matchScore,.71)
    assert.match(result[0].warnings.join(' '),/원천 일부 지연/)
    assert.match(result[0].warnings.join(' '),/시간.*서버.*직접 확인/)
})

test('ranking failure with weak candidates preserves the error rather than promoting an uncertain card',async()=>{
    const error=Error('model unavailable')
    await assert.rejects(matchCatalog({toDataURL:()=> 'photo'},{post:async()=>({data:{cards:[{...card,visualScore:.74,edgeScore:.9}]}})},async()=>{throw error}),value=>value===error)
})

test('strict server candidates require explicit review without hiding OCR conflicts',async()=>{
    const recognition={method:'image-candidates',ocr:{title:'noise',footer:'2/80'}}
    const strong={...card,id:'charizard',visualScore:.9452346966,edgeScore:.9522916635}
    const cards=[strong,{...card,id:'weak-visual',visualScore:.899,edgeScore:.99},{...card,id:'weak-edge',visualScore:.99,edgeScore:.749},{...card,id:'invalid',visualScore:Infinity,edgeScore:.99},{...card,id:'over-range',visualScore:.99,edgeScore:1.1}]
    const client={post:async()=>({data:{cards,recognition,warnings:['원천 일부 지연']}})},photo={toDataURL:()=> 'photo'}
    const low=async(photo,items)=>items.map(c=>({...c,score:.5}))
    const result=await matchCatalog(photo,client,()=>{throw Error('strict server candidates must not load MobileNet')})
    assert.deepEqual(result.map(c=>c.id),['charizard'])
    assert.equal(result[0].needsReview,true)
    assert.equal(result[0].recognition.method,'visual+edges')
    assert.deepEqual(result[0].recognition.ocr,recognition.ocr)
    assert.match(result[0].warnings.join(' '),/원천 일부 지연.*직접 확인/)
    const weakClient={post:async()=>({data:{cards:cards.slice(1),recognition}})}
    const neural=await matchCatalog(photo,weakClient,async(photo,items)=>items.map(c=>({...c,score:c.id==='weak-edge'?.8:.5})))
    assert.deepEqual(neural.map(c=>c.id),['weak-edge'])
    assert.equal(neural[0].recognition.method,'mobilenet')
    let current=true
    assert.deepEqual(await matchCatalog(photo,weakClient,async(...args)=>{const result=await low(...args);current=false;return result},()=>current),[])
    const controller=new AbortController()
    assert.deepEqual(await matchCatalog(photo,weakClient,async(...args)=>{const result=await low(...args);controller.abort();return result},()=>true,controller.signal),[])
    assert.deepEqual(await matchCatalog(photo,{post:async()=>({data:{cards:cards.slice(1),recognition}})},low),[])
})

test('cancelled or obsolete failed ranking never publishes server fallback candidates',async()=>{
    const client={post:async()=>({data:{cards:[{...card,visualScore:.85,edgeScore:.9}]}})},photo={toDataURL:()=> 'photo'}
    const controller=new AbortController(),cancelled=Object.assign(Error('cancelled'),{code:'ERR_CANCELED'})
    await assert.rejects(matchCatalog(photo,client,async()=>{controller.abort();throw cancelled},()=>true,controller.signal),value=>value===cancelled)
    let current=true
    assert.deepEqual(await matchCatalog(photo,client,async()=>{current=false;throw Error('late failure')},()=>current),[])
})
