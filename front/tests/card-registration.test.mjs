import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { test } from 'node:test'
const require=createRequire(import.meta.url)
const catalogSource=await readFile(new URL('../src/lib/cardCatalog.js',import.meta.url),'utf8')
const {matchCatalog,searchCatalogPage}=await import(`data:text/javascript;base64,${Buffer.from(catalogSource).toString('base64')}`)
const {parse,compileTemplate}=require('@vue/compiler-sfc')
const parsed=parse(await readFile(new URL('../src/components/pocketbook/CardRegistration.vue',import.meta.url),'utf8'))
const script=parsed.descriptor.script.content.replace(/^import .*$/gm,'').replace('export default','const CardInfoFields = {}; return')

test('web search discloses partial comparison counts while retaining the probability disclaimer',async()=>{
    const items=[{id:'one'},{id:'two'},{id:'three'}]
    const partial=Object.assign(items.slice(0,2),{comparisonIncomplete:true})
    const component=new Function('rankImages','markRaw','searchQuery',script)(async()=>partial,v=>v,()=> 'Pineco')
    const ctx={...component.data(),form:{person:'Pineco',clue:''},$axios:{get:async()=>({data:{results:items}})}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.cropped=()=>({});ctx.invalidate=()=>{ctx.run++}
    await ctx.webSearch()
    assert.equal(ctx.candidates,partial)
    assert.match(ctx.webStatus,/2.*3/);assert.match(ctx.webStatus,/확률이 아니므로 직접 확인/)
})

test('registration shows a source outage warning beside a usable comparison candidate',async()=>{
 const component=new Function('matchCatalog','rankImages','markRaw',script)(async()=>[{id:'s9',name:'리자몽 VSTAR',image:'/image',warnings:['공식 상세 메타데이터를 확인하지 못했습니다.']}],()=>{},v=>v)
 const ctx={...component.data(),step:2,photo:{},$refs:{dialog:{open:true}},$nextTick:fn=>fn()};for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
 ctx.cropped=()=>({toDataURL:()=> 'photo'});ctx.draw=()=>{};await ctx.findCatalogCard();assert.equal(ctx.catalogMatch.name,'리자몽 VSTAR');assert.match(ctx.catalogStatus,/공식 상세/)
})

test('registration identifies server visual fallback without claiming a MobileNet comparison',async()=>{
 const component=new Function('matchCatalog','rankImages','markRaw',script)(async()=>[{id:'s9',name:'리자몽',image:'/image',recognition:{method:'visual+edges'},needsReview:true,warnings:['추가 비교를 완료하지 못했습니다. 직접 확인해주세요.']}],()=>{},v=>v)
 const ctx={...component.data(),step:2,photo:{},$refs:{dialog:{open:true}},$nextTick:fn=>fn()};for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
 ctx.cropped=()=>({toDataURL:()=> 'photo'});ctx.draw=()=>{};await ctx.findCatalogCard()
 assert.match(ctx.catalogStatus,/서버 이미지·윤곽/);assert.doesNotMatch(ctx.catalogStatus,/MobileNet/)
 assert.match(ctx.catalogStatus,/직접 확인/)
})

test('registration retries the original when the edited photo yields no candidate',async()=>{
    const original={toDataURL:()=> 'original-photo'},edited={toDataURL:()=> 'edited-photo'},calls=[]
    const card={id:'pokemon-korea:ko:BS2026002061',name:'나옹 ex',image:'/image',visualScore:.97,edgeScore:.94}
    const component=new Function('matchCatalog','rankImages','imageCanvas',script)(matchCatalog,()=>{},image=>image)
    const client={post:async(endpoint,{image})=>{
        calls.push(image)
        return {data:image==='edited-photo'
            ?{cards:[],warnings:['자동 검색 범위 안에서 비교했습니다.']}
            :{cards:[card]}}
    }}
    const ctx={...component.data(),step:2,photo:{},sourcePhoto:original,$axios:client,$refs:{dialog:{open:true}}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.cropped=()=>edited
    await ctx.findCatalogCard()
    assert.deepEqual(calls,['edited-photo','original-photo'])
    assert.equal(ctx.catalogMatch.id,card.id)
    assert.equal(ctx.scanPreview,'edited-photo')
})

test('leaving registration cancels the request and stale results cannot clear a newer request',async()=>{
    const pending=[]
    const component=new Function('matchCatalog','rankImages','markRaw',script)((photo,client,rank,current,signal)=>new Promise(resolve=>pending.push({signal,resolve})),()=>{},v=>v)
    const ctx={...component.data(),step:2,photo:{},$refs:{dialog:{open:true,querySelector:()=>null}},$nextTick:fn=>fn()}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.cropped=()=>({toDataURL:()=> 'photo'});ctx.draw=()=>{};ctx.stopCamera=()=>{}
    const old=ctx.findCatalogCard()
    ctx.goStep(1)
    assert.equal(pending[0].signal?.aborted,true)
    ctx.step=2
    const next=ctx.findCatalogCard()
    pending[0].resolve([]);await old
    assert.equal(ctx.catalogBusy,true)
    ctx.invalidate()
    assert.equal(pending[1].signal.aborted,true)
    pending[1].resolve([]);await next
    assert.equal(ctx.catalogMatch,null)
    assert.equal(ctx.catalogBusy,false)
})

test('information step initially selects the strongest candidate and can switch the linked printing without another scan',async()=>{
    const first={id:'4',name:'Charizard',image:'/api/cards/catalog/4/image',person:'Pokémon',clue:'Base Set · 4 · en',memo:'Rare'}
    const second={...first,id:'24',name:'Charmeleon'}
    const component=new Function('matchCatalog','rankImages',script)(async()=>[first,second],()=>{})
    const ctx={...component.data(),step:2,$refs:{dialog:{open:true}}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.cropped=()=>({toDataURL:()=> 'edited-photo'})
    await ctx.findCatalogCard()
    assert.equal(ctx.catalogMatch,first)
    assert.equal(ctx.catalogMatch.image,'/api/cards/catalog/4/image')
    assert.equal(ctx.form.name,'Charizard')
    assert.equal(ctx.selectedImage,'scan','Auto display should preserve the separate image choice')
    assert.equal(ctx.catalogBusy,false)
    assert.match(parsed.descriptor.template.content,/aria-label="카드 후보 선택"/)
    ctx.chooseCandidate(second)
    assert.equal(ctx.catalogMatch,second)
    assert.equal(ctx.form.name,'Charmeleon')
    assert.equal(ctx.selectedImage,'scan')
    assert.match(ctx.catalogStatus,/Charmeleon/)
    ctx.chooseCandidate({...second,id:'not-returned'})
    assert.equal(ctx.catalogMatch,second)
})

test('back to capture restarts the camera and allows the same upload again',()=>{
    const component=new Function(script)()
    let starts=0
    const ctx={...component.data(),photo:{},$refs:{file:{value:'same.png'},dialog:{open:true,scrollTop:20,querySelector:()=>null}},$nextTick:fn=>fn()}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.draw=()=>{};ctx.startCamera=()=>starts++
    ctx.goStep(0)
    assert.equal(starts,1)
    assert.equal(ctx.step,0)
    assert.equal(ctx.$refs.file.value,'')
    assert.equal(ctx.visionBusy,false)
})

test('camera capture enters the same automatic correction path as upload',async()=>{
    const component=new Function('markRaw',script)(v=>v)
    const ctx={...component.data(),cameraActive:true,$refs:{video:{videoWidth:900,videoHeight:1200},dialog:{open:true}},$emit(){}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    let corrected=0
    ctx.drawCameraFrame=()=>{};ctx.setPhoto=()=>{};ctx.goStep=step=>{ctx.step=step};ctx.straighten=async()=>{corrected++}
    const previous=globalThis.document
    globalThis.document={createElement:()=>({})}
    try {await ctx.capture()} finally {globalThis.document=previous}
    assert.equal(ctx.step,1)
    assert.equal(corrected,1)
    assert.equal(ctx.capturing,false)
})

test('manual perspective correction uses the selected four vertices and keeps the source photo',async()=>{
    const original={width:800,height:1000,toDataURL:()=> 'original'},result={toDataURL:()=> 'corrected'}
    const points=[{x:.2,y:.1},{x:.9,y:.2},{x:.8,y:.9},{x:.1,y:.8}]
    const component=new Function('markRaw','correctCardCorners',script)(v=>v,async(frame,vertices)=>{assert.equal(frame,original);assert.deepEqual(vertices,points);return result})
    const ctx={...component.data(),photo:original,sourcePhoto:original,cornerPoints:points,$refs:{dialog:{open:true}}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.draw=()=>{}
    await ctx.applyCorners()
    assert.equal(ctx.photo,result)
    assert.equal(ctx.sourcePhoto,original)
    assert.equal(ctx.cornerPoints,null)
    assert.equal(ctx.visionBusy,false)
})

test('main registration upload automatically extracts the card and can restore the untouched original',async()=>{
    assert.deepEqual(parsed.errors,[])
    assert.deepEqual(compileTemplate({source:parsed.descriptor.template.content,filename:'CardRegistration.vue',id:'test'}).errors,[])
    const original={width:1400,height:2000,toDataURL:()=> 'original'}, output={width:700,height:1000,toDataURL:()=> 'card'}
    let calls=0
    const component=new Function('markRaw','fileImage','straightenCard',script)(image=>image,async(file,w,h)=>{assert.equal(w,2400);assert.equal(h,3300);return original},async image=>{assert.equal(image,original);calls++;return output})
    const ctx={...component.data(),$refs:{dialog:{open:true}},$emit(){}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.draw=()=>{}
    ctx.stopCamera=()=>{}
    ctx.goStep=step=>{ctx.step=step}
    await ctx.upload({target:{files:[{}]}})
    assert.equal(ctx.step,1)
    assert.equal(ctx.photo,output)
    assert.equal(ctx.sourcePhoto,original)
    assert.equal(ctx.original,'original')
    assert.equal(ctx.visionBusy,false)
    await ctx.straighten()
    assert.equal(calls,2,'Retry must reprocess the original rather than an already cropped result')
    ctx.restoreOriginal()
    assert.equal(ctx.photo,original)
})

test('a new upload wins over an older extraction result',async()=>{
    const pending=[]
    const component=new Function('markRaw','straightenCard',script)(image=>image,image=>new Promise(resolve=>pending.push({image,resolve})))
    const ctx={...component.data(),$refs:{dialog:{open:true}},$emit(){}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.draw=()=>{}
    const first={toDataURL:()=> 'first'},second={toDataURL:()=> 'second'},out={toDataURL:()=> 'new-output'}
    ctx.setPhoto(first)
    const old=ctx.straighten()
    ctx.setPhoto(second)
    const current=ctx.straighten()
    pending[0].resolve({toDataURL:()=> 'old-output'})
    await old
    assert.equal(ctx.photo,second)
    assert.equal(ctx.visionBusy,true)
    pending[1].resolve(out)
    await current
    assert.equal(ctx.photo,out)
    assert.equal(ctx.sourcePhoto,second)
    assert.equal(ctx.visionBusy,false)
})

test('continuing with the original releases the editor and ignores late automatic extraction',async()=>{
    let resolveExtraction,current,searches=0
    const original={toDataURL:()=> 'original'},late={toDataURL:()=> 'late'}
    const component=new Function('markRaw','straightenCard',script)(image=>image,(image,isCurrent)=>{current=isCurrent;return new Promise(resolve=>{resolveExtraction=resolve})})
    const ctx={...component.data(),step:1,$refs:{dialog:{open:true,querySelector:()=>null}},$nextTick:fn=>fn(),$emit(){}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.draw=()=>{};ctx.stopCamera=()=>{};ctx.findCatalogCard=()=>{searches++}
    ctx.setPhoto(original)
    const pending=ctx.straighten()
    assert.equal(ctx.visionBusy,true)
    assert.match(parsed.descriptor.template.content,/@click="continueOriginal"[^>]*>원본으로 계속/)
    ctx.continueOriginal()
    assert.equal(ctx.step,2);assert.equal(ctx.visionBusy,false);assert.equal(searches,1)
    assert.equal(current(),false)
    resolveExtraction(late);await pending
    assert.equal(ctx.photo,original);assert.equal(ctx.step,2);assert.equal(searches,1)
})

function referenceSearch() {
    const requests=[]
    const component=new Function('normalizeCatalog','searchCatalogPage',script)(payload=>payload.cards,searchCatalogPage)
    const ctx={...component.data(),step:2,photo:{},$refs:{dialog:{open:true,querySelector:()=>null}},$nextTick:fn=>fn(),$axios:{get:(url,options)=>new Promise((resolve,reject)=>requests.push({url,...options,resolve,reject}))}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.draw=()=>{};ctx.stopCamera=()=>{}
    return {ctx,requests}
}

test('registration API search keeps the submitted language and query while paging and deduplicating',async()=>{
    const {ctx,requests}=referenceSearch()
    ctx.referenceQuery='  Pikachu ';ctx.referenceLanguage='en'
    const first=ctx.searchReferences(true)
    assert.equal(requests[0].url,'/cards/catalog')
    assert.deepEqual(requests[0].params,{q:'Pikachu',language:'en',limit:12,offset:0})
    requests[0].resolve({data:{cards:[{id:'en1'}],hasMore:true,nextOffset:12}});await first
    ctx.referenceQuery='not submitted';ctx.referenceLanguage='ja'
    const more=ctx.searchReferences(false)
    assert.deepEqual(requests[1].params,{q:'Pikachu',language:'en',limit:12,offset:12})
    requests[1].resolve({data:{cards:[{id:'en1'},{id:'en2',image:null}],partial:true,hasMore:false,nextOffset:null}});await more
    assert.deepEqual(ctx.referenceCards.map(card=>card.id),['en1','en2'])
    assert.match(ctx.referenceStatus,/일부 원본 카드 API 조회에 실패/)
    assert.equal(ctx.referenceHasMore,false)
})

test('registration can resume unfinished API discovery without skipping its offset or losing earlier cards',async()=>{
    const {ctx,requests}=referenceSearch()
    ctx.referenceParams={q:'025',language:'ko'};ctx.referenceCards=[{id:'old'}];ctx.referenceHasMore=true;ctx.referenceOffset=12
    const pending=ctx.searchReferences(false)
    for(let i=0;i<3;i++){
        assert.equal(requests[i].params.offset,12)
        requests[i].resolve({data:{cards:[],pending:true,hasMore:true,nextOffset:12}})
        await new Promise(setImmediate)
    }
    await pending
    assert.equal(requests.length,3);assert.equal(ctx.referenceOffset,12);assert.equal(ctx.referencePending,true)
    assert.deepEqual(ctx.referenceCards,[{id:'old'}]);assert.match(ctx.referenceStatus,/진행 중/)
    const resume=ctx.searchReferences(false)
    requests[3].resolve({data:{cards:[{id:'next'}],hasMore:false,nextOffset:null}});await resume
    assert.deepEqual(ctx.referenceCards.map(card=>card.id),['old','next']);assert.equal(ctx.referencePending,false)
})

test('leaving or changing the photo clears API search and ignores its delayed response',async()=>{
    const {ctx,requests}=referenceSearch()
    ctx.referenceQuery='ニャオハ';const old=ctx.searchReferences(true)
    ctx.goStep(1)
    assert.equal(requests[0].signal.aborted,true)
    requests[0].resolve({data:{cards:[{id:'stale'}],hasMore:true,nextOffset:12}});await old
    assert.deepEqual(ctx.referenceCards,[]);assert.equal(ctx.referenceQuery,'');assert.equal(ctx.referenceSearching,false)
    ctx.step=2;ctx.referenceQuery='피카츄';const current=ctx.searchReferences(true)
    ctx.invalidate();assert.equal(requests[1].signal.aborted,true)
    requests[1].resolve({data:{cards:[],pending:true}});await current
    assert.equal(requests.length,2);assert.equal(ctx.referenceHasMore,false)
})

test('registration search differentiates API failure from no results and clearing cancels the prior query',async()=>{
    const {ctx,requests}=referenceSearch()
    ctx.referenceQuery='없는카드';const empty=ctx.searchReferences(true)
    requests[0].resolve({data:{cards:[],hasMore:false,nextOffset:null}});await empty
    assert.match(ctx.referenceStatus,/검색 결과가 없습니다/)
    const failure=ctx.searchReferences(true);requests[1].reject(Error('offline'));await failure
    assert.match(ctx.referenceStatus,/검색에 실패/)
    const old=ctx.searchReferences(true);ctx.referenceQuery=' ';await ctx.searchReferences(true)
    assert.equal(requests[2].signal.aborted,true)
    requests[2].resolve({data:{cards:[{id:'stale'}]}});await old
    assert.deepEqual(ctx.referenceCards,[]);assert.match(ctx.referenceStatus,/입력해주세요/)
})

test('choosing an API result compares the cropped upload and only accepts that identity from approved matches',async()=>{
    const upload={toDataURL:()=> 'upload photo'},selected={id:'tcgdex:ja:SV1a-004',name:'ニャオハ',image:'/reference'}
    let args,result=[{id:'other',name:'Another'},selected]
    const component=new Function('matchCatalog','rankImages',script)(async(...values)=>{args=values;return result},()=>{})
    const ctx={...component.data(),step:2,$refs:{dialog:{open:true}}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.cropped=()=>upload
    await ctx.findCatalogCard(selected.id)
    assert.equal(args[0],upload);assert.equal(args[5],selected.id)
    assert.equal(ctx.catalogMatch,selected);assert.deepEqual(ctx.catalogMatches,[selected]);assert.equal(ctx.selectedImage,'scan')
    result=[{id:'other',name:'Another'}]
    await ctx.findCatalogCard(selected.id)
    assert.equal(ctx.catalogMatch,null);assert.deepEqual(ctx.catalogMatches,[]);assert.match(ctx.catalogStatus,/유사도가 충분하지 않습니다/)
})

test('registration search renders source metadata and cannot compare a metadata-only result',async()=>{
    const Vue=require('vue'),{compile}=require('@vue/compiler-dom'),{renderToString}=require('@vue/server-renderer')
    const component=new Function(script)()
    component.render=new Function('Vue',compile(parsed.descriptor.template.content,{mode:'function',prefixIdentifiers:true}).code)(Vue)
    const initial=component.data
    component.data=()=>({...initial(),step:2,referenceCards:[{id:'1',name:'로젤리아',clue:'SV5K · 001 · ko',image:null,source:'https://tcgdex.net'}]})
    const html=await renderToString(Vue.createSSRApp(component))
    assert.match(html,/로젤리아/);assert.match(html,/기준 이미지 없음 · 카드 정보만 제공/)
    assert.match(html,/<button type="button" disabled>이 카드와 사진 비교<\/button>/)
    assert.match(html,/이 카드 정보 사용/)
    assert.match(html,/href="https:\/\/tcgdex.net"/)
    assert.equal((html.match(/<form\b/g)||[]).length,1,'API search must not nest another form in registration')
})

test('explicit API selection can use metadata without an image or a photo match',()=>{
    const component=new Function(script)()
    const card={id:'tcgdex:en:base1-63',name:'Squirtle',person:'',clue:'Base Set',memo:'',image:null}
    const ctx={...component.data(),referenceCards:[card],selectedImage:'reference',manualInfo:true}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.useReferenceInfo({...card})
    assert.equal(ctx.catalogMatch,null)
    ctx.useReferenceInfo(card)
    assert.equal(ctx.catalogMatch,card)
    assert.equal(ctx.selectedImage,'scan')
    assert.equal(ctx.manualInfo,false)
    assert.deepEqual(ctx.catalogMatches,[])
    assert.match(ctx.catalogStatus,/Squirtle/)
})
