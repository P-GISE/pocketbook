import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { test } from 'node:test'
const require=createRequire(import.meta.url)
const catalogSource=await readFile(new URL('../src/lib/cardCatalog.js',import.meta.url),'utf8')
const {matchCatalog,searchCatalogPage,priceSummary}=await import(`data:text/javascript;base64,${Buffer.from(catalogSource).toString('base64')}`)
const detailSource=await readFile(new URL('../src/lib/cardDetail.js',import.meta.url),'utf8')
const {catalogIdFor}=await import(`data:text/javascript;base64,${Buffer.from(detailSource).toString('base64')}`)
const {parse,compileTemplate}=require('@vue/compiler-sfc')
const parsed=parse(await readFile(new URL('../src/components/pocketbook/CardRegistration.vue',import.meta.url),'utf8'))
const themeSource=await readFile(new URL('../src/lib/pocketbook-template.js',import.meta.url),'utf8')
const mascots=JSON.parse(await readFile(new URL('../src/lib/theme-mascots.json',import.meta.url),'utf8'))
const themeApi=new Function('ref','localStorage','mascots',themeSource.replace(/^import .*$/gm,'').replace(/\bexport /g,'')+';return {templatePresentation}')((value)=>({value}),{getItem:()=>null},mascots)
const script=`const catalogIdFor=${catalogIdFor.toString()};\nconst pocketbookTemplate={value:'pokemon'},templatePresentation=()=>(${JSON.stringify(themeApi.templatePresentation('pokemon'))});\n`+parsed.descriptor.script.content.replace(/^import .*$/gm,'').replace('export default','const CardInfoFields = {}; return')

function registrationPrices() {
    const component=new Function('priceSummary',script)(priceSummary),requests=[]
    const ctx={...component.data(),step:3,$refs:{dialog:{open:true}},$axios:{get:(url,options)=>new Promise((resolve,reject)=>requests.push({url,...options,resolve,reject}))}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.stopCamera=()=>{}
    return {component,ctx,requests}
}
const priceCandidate=id=>({id,name:'Pikachu',image:'/api/cards/catalog/compact-image/'+encodeURIComponent(id),prices:[]})
const quote={provider:'cardmarket',variant:'unspecified',type:'trend',amount:12,currency:'EUR',observedAt:'2026-11-18T00:00:00Z'}

test('registration support hint follows a completed no-match result, not an outage or cancelled search',async()=>{
    let outcome=[]
    const component=new Function('matchCatalog','rankImages',script)(async()=>{if(outcome instanceof Error)throw outcome;return outcome},()=>{})
    const ctx={...component.data(),step:3,$refs:{dialog:{open:true}}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.cropped=()=>({toDataURL:()=> 'photo'})
    assert.equal(ctx.catalogNoMatch,false)
    const search=ctx.findCatalogCard()
    assert.equal(ctx.catalogNoMatch,false);assert.equal(ctx.catalogBusy,true)
    await search;assert.equal(ctx.catalogNoMatch,true)
    ctx.cancelCatalog();assert.equal(ctx.catalogNoMatch,false)
    outcome=Error('offline');await ctx.findCatalogCard();assert.equal(ctx.catalogNoMatch,false)
    outcome=Object.assign(Error('no verified candidate'),{code:'NO_CATALOG_MATCH'})
    await ctx.findCatalogCard();assert.equal(ctx.catalogNoMatch,false)
    outcome=[priceCandidate('unknown-card')];await ctx.findCatalogCard();assert.equal(ctx.catalogNoMatch,false)
})

test('HTTP 200 empty matches with warnings preserve the warning without claiming unsupported scope',async()=>{
    const warning='일부 원본 조회를 완료하지 못했습니다.'
    let data={cards:[],warnings:[]}
    const component=new Function('matchCatalog','rankImages',script)(matchCatalog,()=>{throw Error('empty matches must not rank images')})
    const ctx={...component.data(),step:3,$refs:{dialog:{open:true}},$axios:{post:async()=>({status:200,data})}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.cropped=()=>({toDataURL:()=> 'photo'})
    await ctx.findCatalogCard();assert.equal(ctx.catalogNoMatch,true)
    data={cards:[],warnings:[warning],partial:true,pending:true}
    await assert.rejects(()=>matchCatalog(ctx.cropped(),ctx.$axios,()=>{}),error=>error.code==='NO_CATALOG_MATCH')
    await ctx.findCatalogCard()
    assert.equal(ctx.catalogNoMatch,false);assert.equal(ctx.catalogBusy,false)
    assert.deepEqual(ctx.catalogMatches,[]);assert.equal(ctx.catalogMatch,null)
    assert.ok(ctx.catalogStatus.includes(warning))
})

test('only a completed empty search renders general support limits and manual registration',async()=>{
    const Vue=require('vue'),{compile}=require('@vue/compiler-dom'),{renderToString}=require('@vue/server-renderer')
    for(const [catalogNoMatch,catalogBusy] of [[false,false],[false,true],[true,true],[true,false]]){
        const component=new Function(script)(),initial=component.data
        component.render=new Function('Vue',compile(parsed.descriptor.template.content,{mode:'function',prefixIdentifiers:true}).code)(Vue)
        component.data=()=>({...initial(),step:catalogNoMatch?3:0,catalogNoMatch,catalogBusy})
        const html=await renderToString(Vue.createSSRApp(component))
        if(catalogNoMatch&&!catalogBusy){
            assert.match(html,/한국어·일본어·영어 실물 TCG/);assert.match(html,/Pocket·커스텀·비공식 카드/)
            assert.match(html,/수동으로 등록할 수 있어요/);assert.match(html,/카드 정보 수동 입력/)
        }else assert.doesNotMatch(html,/Pocket·커스텀·비공식 카드/)
        assert.doesNotMatch(html,/가짜 카드|위조 카드|이 사진은/)
    }
})

test('registration displays the selected name and image before exact-card prices arrive',async()=>{
    for(const id of ['tcgdex:en:base1-58','tcgdex:ja:SV1a-004','618','tcgdex:en:A1-001']){
        const {ctx,requests}=registrationPrices(),card=priceCandidate(id)
        assert.equal(ctx.selectCatalogCard(card),undefined)
        assert.equal(ctx.catalogMatch,card);assert.equal(ctx.form.name,card.name);assert.equal(ctx.catalogMatch.image,card.image)
        assert.equal(ctx.catalogBusy,false);assert.equal(ctx.catalogPriceBusy,true);assert.match(ctx.catalogPriceMessage,/확인하고/)
        assert.equal(requests.length,1)
        assert.equal(requests[0].url,'/cards/catalog/'+(/^\d+$/.test(id)?id:'remote/'+encodeURIComponent(id))+'/prices')
        assert.equal(requests[0].signal.aborted,false)
        requests[0].resolve({data:{prices:[quote],status:'live'}});await new Promise(setImmediate)
        assert.deepEqual(ctx.catalogMatch.prices,[quote]);assert.match(ctx.priceSummary(ctx.catalogMatch),/12 EUR/)
        assert.equal(ctx.catalogPriceBusy,false)
    }
})

test('reselecting the same card cannot revive obsolete price responses or errors',async()=>{
    const {ctx,requests}=registrationPrices(),first=priceCandidate('tcgdex:en:base1-58'),second=priceCandidate('tcgdex:en:base2-87')
    ctx.selectCatalogCard(first);ctx.selectCatalogCard(second);ctx.selectCatalogCard(first)
    assert.equal(requests[0].signal.aborted,true);assert.equal(requests[1].signal.aborted,true)
    requests[2].resolve({data:{prices:[quote],status:'live'}});await new Promise(setImmediate)
    const message=ctx.catalogPriceMessage
    requests[0].resolve({data:{prices:[{...quote,amount:999}],status:'live'}})
    requests[1].reject(Error('obsolete failure'));await new Promise(setImmediate)
    assert.equal(ctx.catalogMatch,first);assert.deepEqual(first.prices,[quote]);assert.deepEqual(second.prices,[])
    assert.equal(ctx.catalogPriceMessage,message);assert.equal(ctx.catalogPriceBusy,false)
})

test('cancel, reset and unmount abort registration prices and ignore late responses',async()=>{
    for(const action of ['cancelCatalog','invalidate','beforeUnmount']){
        const {component,ctx,requests}=registrationPrices(),card=priceCandidate('tcgdex:ja:SV1a-004')
        ctx.selectCatalogCard(card)
        if(action==='beforeUnmount'){component.beforeUnmount.call(ctx);ctx.$refs={}}
        else ctx[action]()
        assert.equal(requests[0].signal.aborted,true);assert.equal(ctx.catalogPriceBusy,false)
        requests[0].resolve({data:{prices:[quote],status:'live'}});await new Promise(setImmediate)
        assert.deepEqual(card.prices,[]);assert.equal(ctx.catalogPriceMessage,'')
    }
})

test('registration distinguishes unsupported Korean prices, empty data and failed requests',async()=>{
    for(const status of ['unsupported_source','no_data','error','stale']){
        const {ctx,requests}=registrationPrices(),card=priceCandidate(status==='unsupported_source'?'pokemon-korea:ko:BS2023002004':'tcgdex:en:base1-58')
        if(status==='stale')card.prices=[quote]
        ctx.selectCatalogCard(card)
        if(status==='error'||status==='stale')requests[0].reject(Error('offline'))
        else requests[0].resolve({data:{prices:[],status}})
        await new Promise(setImmediate)
        assert.match(ctx.catalogPriceMessage,{unsupported_source:/한국 공식.*제공하지/,no_data:/가격 정보가 없/,error:/불러오지 못/,stale:/연결 오류.*저장된 가격/}[status])
        assert.deepEqual(card.prices,status==='stale'?[quote]:[]);assert.equal(ctx.catalogPriceBusy,false)
    }
    const {ctx,requests}=registrationPrices()
    ctx.selectCatalogCard({...priceCandidate('fake-card'),name:'Charizard'})
    assert.equal(requests.length,0);assert.match(ctx.catalogPriceMessage,/연결되면/)
    ctx.selectCatalogCard(priceCandidate('official-printing:ko:M6a-160'))
    assert.equal(requests.length,0);assert.match(ctx.catalogPriceMessage,/시세 원천이 연결되어 있지/)
    assert.match(parsed.descriptor.template.content,/class="hint price-info"[^>]*role="status"/)
})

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
 const ctx={...component.data(),step:3,photo:{},$refs:{dialog:{open:true}},$nextTick:fn=>fn()};for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
 ctx.cropped=()=>({toDataURL:()=> 'photo'});ctx.draw=()=>{};await ctx.findCatalogCard();assert.equal(ctx.catalogMatch.name,'리자몽 VSTAR');assert.match(ctx.catalogStatus,/공식 상세/)
})

test('registration identifies server visual fallback without claiming a MobileNet comparison',async()=>{
 const component=new Function('matchCatalog','rankImages','markRaw',script)(async()=>[{id:'s9',name:'리자몽',image:'/image',recognition:{method:'visual+edges'},needsReview:true,warnings:['추가 비교를 완료하지 못했습니다. 직접 확인해주세요.']}],()=>{},v=>v)
 const ctx={...component.data(),step:3,photo:{},$refs:{dialog:{open:true}},$nextTick:fn=>fn()};for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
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
    const ctx={...component.data(),step:3,photo:{},sourcePhoto:original,$axios:client,$refs:{dialog:{open:true}}}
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
    const ctx={...component.data(),step:3,registrationMode:'pokemon',photo:{},$refs:{file:{value:''},dialog:{open:true,querySelector:()=>null}},$nextTick:fn=>fn()}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.cropped=()=>({toDataURL:()=> 'photo'});ctx.draw=()=>{};ctx.stopCamera=()=>{}
    const old=ctx.findCatalogCard()
    ctx.goStep(1)
    assert.equal(pending[0].signal?.aborted,true)
    ctx.step=3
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
    const ctx={...component.data(),step:3,$refs:{dialog:{open:true}}}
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

test('back to capture preserves the current photo without replacing it through auto capture',()=>{
    const component=new Function(script)()
    let starts=0
    const ctx={...component.data(),registrationMode:'pokemon',photo:{},$refs:{file:{value:'same.png'},dialog:{open:true,scrollTop:20,querySelector:()=>null}},$nextTick:fn=>fn()}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.draw=()=>{};ctx.startCamera=()=>starts++
    ctx.goStep(1)
    assert.equal(starts,0)
    assert.equal(ctx.step,1)
    assert.equal(ctx.$refs.file.value,'')
    assert.equal(ctx.visionBusy,false)
})

test('back through edit and capture retains the photo crop and entered details until an explicit kind reset',()=>{
    const component=new Function(script)(),photo={},source={},box={x:12,y:8,w:60,h:90},corners=[{x:0,y:0}]
    const ctx={...component.data(),step:3,registrationMode:'photo',photo,sourcePhoto:source,original:'original',box,cornerPoints:corners,form:{name:'내 카드',person:'이름',clue:'세트',memo:'메모'},$refs:{viewport:{scrollTop:200},file:{value:'same.png'},dialog:{open:true,querySelector:()=>null}},$nextTick:fn=>fn()}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    let starts=0
    ctx.draw=()=>{};ctx.startCamera=()=>starts++;ctx.cropped=()=>({toDataURL:()=> 'edited'})
    const form=ctx.form
    ctx.goStep(2);ctx.goStep(1)
    assert.equal(ctx.photo,photo);assert.equal(ctx.sourcePhoto,source);assert.equal(ctx.original,'original')
    assert.equal(ctx.box,box);assert.equal(ctx.cornerPoints,corners);assert.equal(ctx.form,form);assert.equal(starts,0)
    ctx.goStep(2);ctx.goStep(3)
    assert.equal(ctx.scanPreview,'edited');assert.equal(ctx.form.name,'내 카드');assert.equal(ctx.photo,photo)
    ctx.goStep(0)
    assert.equal(ctx.photo,null);assert.equal(ctx.sourcePhoto,null);assert.equal(ctx.original,null);assert.equal(ctx.box,null)
    ctx.chooseCardType('photo');assert.equal(starts,1)
})

test('camera capture enters the same automatic correction path as upload',async()=>{
    const component=new Function('markRaw',script)(v=>v)
    const ctx={...component.data(),step:1,registrationMode:'pokemon',cameraActive:true,$refs:{video:{videoWidth:900,videoHeight:1200},dialog:{open:true}},$emit(){}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    let corrected=0
    ctx.drawCameraFrame=()=>{};ctx.setPhoto=()=>{};ctx.goStep=step=>{ctx.step=step};ctx.straighten=async()=>{corrected++}
    const previous=globalThis.document
    globalThis.document={createElement:()=>({})}
    try {await ctx.capture()} finally {globalThis.document=previous}
    assert.equal(ctx.step,2)
    assert.equal(corrected,1)
    assert.equal(ctx.capturing,false)
})

test('manual perspective correction uses the selected four vertices and keeps the source photo',async()=>{
    const original={width:800,height:1000,toDataURL:()=> 'original'},result={toDataURL:()=> 'corrected'}
    const points=[{x:.2,y:.1},{x:.9,y:.2},{x:.8,y:.9},{x:.1,y:.8}]
    const component=new Function('markRaw','correctCardCorners',script)(v=>v,async(frame,vertices)=>{assert.equal(frame,original);assert.deepEqual(vertices,points);return result})
    const ctx={...component.data(),registrationMode:'pokemon',photo:original,sourcePhoto:original,cornerPoints:points,$refs:{dialog:{open:true}}}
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
    const ctx={...component.data(),step:1,registrationMode:'pokemon',$refs:{dialog:{open:true}},$emit(){}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.draw=()=>{}
    ctx.stopCamera=()=>{}
    ctx.goStep=step=>{ctx.step=step}
    await ctx.upload({target:{files:[{}]}})
    assert.equal(ctx.step,2)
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
    const ctx={...component.data(),step:1,registrationMode:'pokemon',$refs:{dialog:{open:true}},$emit(){}}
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
    const ctx={...component.data(),step:2,registrationMode:'pokemon',$refs:{dialog:{open:true,querySelector:()=>null}},$nextTick:fn=>fn(),$emit(){}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    ctx.draw=()=>{};ctx.stopCamera=()=>{};ctx.findCatalogCard=()=>{searches++}
    ctx.setPhoto(original)
    const pending=ctx.straighten()
    assert.equal(ctx.visionBusy,true)
    assert.match(parsed.descriptor.template.content,/@click="continueOriginal"[^>]*>원본으로 계속/)
    ctx.continueOriginal()
    assert.equal(ctx.step,3);assert.equal(ctx.visionBusy,false);assert.equal(searches,1)
    assert.equal(current(),false)
    resolveExtraction(late);await pending
    assert.equal(ctx.photo,original);assert.equal(ctx.step,3);assert.equal(searches,1)
})

function referenceSearch() {
    const requests=[]
    const component=new Function('normalizeCatalog','searchCatalogPage',script)(payload=>payload.cards,searchCatalogPage)
    const ctx={...component.data(),step:3,registrationMode:'pokemon',photo:{},$refs:{file:{value:''},dialog:{open:true,querySelector:()=>null}},$nextTick:fn=>fn(),$axios:{get:(url,options)=>new Promise((resolve,reject)=>requests.push({url,...options,resolve,reject}))}}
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
    ctx.step=3;ctx.referenceQuery='피카츄';const current=ctx.searchReferences(true)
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
    const ctx={...component.data(),step:3,$refs:{dialog:{open:true}}}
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
    component.data=()=>({...initial(),step:3,referenceCards:[{id:'1',name:'로젤리아',clue:'SV5K · 001 · ko',image:null,source:'https://tcgdex.net'}]})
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

test('photo registration goes straight to the edited preview and skips catalog search',()=>{
    const {ctx}=registrationPrices()
    ctx.registrationMode='photo'
    ctx.photo={}
    ctx.cropped=()=>({toDataURL:()=> 'data:image/jpeg;base64,edited'})
    ctx.$nextTick=()=>{}
    ctx.findCatalogCard=()=>assert.fail('Photo registration must not search the catalog')
    ctx.goStep(3)
    assert.equal(ctx.scanPreview,'data:image/jpeg;base64,edited')
    assert.equal(ctx.selectedImage,'scan')
})

test('switching to photo registration cancels a search and retains the same photo and crop',()=>{
    const {ctx}=registrationPrices()
    const controller=new AbortController(),photo={},box={x:12,y:8,w:60,h:90}
    Object.assign(ctx,{catalogAbort:controller,catalogMatch:priceCandidate('tcgdex:en:base1-58'),catalogBusy:true,photo,box})
    ctx.cropped=()=>({toDataURL:()=> 'data:image/jpeg;base64,edited'})
    ctx.$nextTick=()=>{}
    ctx.usePhotoRegistration()
    assert.equal(ctx.registrationMode,'photo')
    assert.equal(ctx.catalogMatch,null)
    assert.equal(ctx.catalogBusy,false)
    assert.equal(controller.signal.aborted,true)
    assert.equal(ctx.photo,photo)
    assert.equal(ctx.box,box)
    assert.equal(ctx.scanPreview,'data:image/jpeg;base64,edited')
})
