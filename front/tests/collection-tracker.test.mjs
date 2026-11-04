import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'

const require=createRequire(import.meta.url)
const source=await readFile(new URL('../src/components/pocketbook/CollectionTracker.vue',import.meta.url),'utf8')
const script=source.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm,'').replace('export default','return')
const {catalogKey,ownedSetProgress}=await import('../src/lib/collectionTools.js')
const {catalogIdFor}=await import('../src/lib/cardDetail.js')
const {normalizeCatalog,printingLabel,searchCatalogPage}=await import('../src/lib/cardCatalog.js')
const component=new Function('normalizeCatalog','printingLabel','searchCatalogPage','catalogKey','ownedSetProgress','catalogIdFor',script)(normalizeCatalog,printingLabel,searchCatalogPage,catalogKey,ownedSetProgress,catalogIdFor)

function tracker() {
    const requests=[],events=[]
    const dialog={open:true,showModal(){this.open=true},close(){this.open=false}}
    const ctx={...component.data(),cards:[],wishlist:[],trackedSets:[],disabled:false,$refs:{dialog},
        $emit:(name,value)=>events.push({name,value}),
        $axios:{get:(url,options)=>new Promise((resolve,reject)=>requests.push({url,...options,resolve,reject}))}}
    for(const [name,fn] of Object.entries(component.methods))ctx[name]=fn.bind(ctx)
    for(const [name,fn] of Object.entries(component.computed))Object.defineProperty(ctx,name,{get:()=>fn.call(ctx)})
    return {ctx,requests,events}
}
const makeCard=(number,language='ja',setCode='SV5K')=>({
    id:`tcgdex:${language}:${setCode}-${number}`,name:'ロズレイド '+number,language,setCode,setName:'ワイルドフォース',number,
    image:null,source:'https://tcgdex.net',prices:[{amount:3}],memo:'not a wish field'})
const a=makeCard('001'),b=makeCard('002'),c=makeCard('003')
function page(cards,extra={}){return {cards,total:3,prefixIds:[],set:{id:'SV5K',name:'ワイルドフォース',language:'ja'},hasMore:false,nextOffset:null,pending:false,partial:false,errors:[],...extra}}
function submitSet(ctx){ctx.setCode='SV5K';ctx.setLanguage='ja';return ctx.loadSet(true)}

test('a temporary source outage preserves the current page and a successful resume can confirm completion',async()=>{
 const {ctx,requests}=tracker()
 let job=submitSet(ctx)
 requests.at(-1).resolve({data:page([a],{hasMore:true,nextOffset:1,total:null})});await job
 job=ctx.loadSet(false)
 requests.at(-1).resolve({data:page([],{pending:true,hasMore:true,nextOffset:1,total:null,partial:true,errors:[{source:'tcgdex',reason:'upstream-unavailable'}]})});await job
 assert.equal(ctx.setExact,false);assert.equal(ctx.setPage.offset,1);assert.deepEqual(ctx.setPage.rows.map(c=>c.id),[a.id])
 assert.match(ctx.setPage.message,/일시.*실패/)
 job=ctx.loadSet(false);assert.equal(requests.at(-1).params.offset,1)
 requests.at(-1).resolve({data:page([b,c],{prefixIds:[a.id]})});await job
 assert.equal(ctx.setExact,true);assert.equal(ctx.setPage.partial,false);assert.equal(ctx.progress.total,3)
})

test('set progress counts distinct owned printings only after the verified last page',async()=>{
    const {ctx,requests}=tracker()
    ctx.cards=[{id:'copy-a',catalogId:a.id},{id:'copy-b',catalogId:a.id},{id:'another-language',catalogId:makeCard('002','en').id}]
    const first=submitSet(ctx)
    assert.equal(requests[0].url,'/cards/catalog/set')
    assert.deepEqual(requests[0].params,{setCode:'SV5K',language:'ja',limit:24,offset:0})
    requests[0].resolve({data:page([a,b],{hasMore:true,nextOffset:2})});await first
    assert.equal(ctx.setExact,false)
    assert.equal(ctx.progress.owned,1)
    ctx.setCode='not submitted'
    const more=ctx.loadSet(false)
    assert.equal(requests[1].params.setCode,'SV5K');assert.equal(requests[1].params.offset,2)
    requests[1].resolve({data:page([b,c],{prefixIds:[a.id,b.id]})});await more
    assert.equal(ctx.setExact,true);assert.equal(ctx.progress.total,3)
    assert.equal(ctx.percent,33);assert.deepEqual(ctx.progress.missing.map(x=>x.id),[b.id,c.id])
})

test('pending resumes the submitted set offset and a partial page never becomes complete',async()=>{
    const {ctx,requests}=tracker()
    const first=submitSet(ctx)
    requests[0].resolve({data:page([a],{hasMore:true,nextOffset:1,partial:true})});await first
    const second=ctx.loadSet(false)
    requests[1].resolve({data:page([],{pending:true,hasMore:true,nextOffset:1,total:null})});await second
    assert.equal(requests.length,2);assert.equal(ctx.setPage.offset,1)
    assert.equal(ctx.setExact,false);assert.equal(ctx.setPage.rows.length,1)
    const resume=ctx.loadSet(false);assert.equal(requests[2].params.offset,1)
    requests[2].resolve({data:page([b,c],{prefixIds:[a.id]})});await resume
    assert.equal(ctx.setExact,false);assert.equal(ctx.percent,null)
    assert.equal(ctx.setPage.partial,true)
})

test('a source replacement, reordering or shrink between pages requires a fresh set lookup',async()=>{
    const {ctx,requests}=tracker()
    ctx.cards=[a,b,c].map((card,index)=>({id:'copy-'+index,catalogId:card.id}))
    const replacement=makeCard('009')
    for(const last of [
        page([c],{prefixIds:[replacement.id,b.id]}),
        page([c],{prefixIds:[b.id,a.id]}),
        page([],{total:1,prefixIds:[a.id]}),
        page([c],{prefixIds:undefined})
    ]){
        const first=submitSet(ctx)
        requests.at(-1).resolve({data:page([a,b],{hasMore:true,nextOffset:2,total:null})});await first
        const more=ctx.loadSet(false)
        requests.at(-1).resolve({data:last});await more
        assert.equal(ctx.setExact,false);assert.equal(ctx.percent,null)
        assert.equal(ctx.setPage.hasMore,false);assert.deepEqual(ctx.setPage.rows,[])
        assert.match(ctx.setPage.message,/처음부터 다시/)
    }
    const fresh=submitSet(ctx)
    requests.at(-1).resolve({data:page([b,replacement],{total:2})});await fresh
    assert.equal(ctx.percent,50)
})

test('failed, wrong-language, wrong-set and inconsistent total responses cannot yield a collection percentage',async()=>{
    const {ctx,requests}=tracker();ctx.cards=[{id:'one',catalogId:a.id}]
    for(const data of [page([makeCard('001','en')],{total:1}),page([a],{total:2}),page([a],{total:null}),page([a],{set:{id:'OTHER',language:'ja'}})]){
        const request=submitSet(ctx);requests.at(-1).resolve({data});await request
        assert.equal(ctx.setExact,false);assert.equal(ctx.percent,null)
    }
    const failed=submitSet(ctx);requests.at(-1).reject(Error('offline'));await failed
    assert.equal(ctx.setExact,false);assert.deepEqual(ctx.setPage.rows,[]);assert.match(ctx.setPage.message,/실패/)
})

test('search keeps its submitted page, records only minimal wishes, and preserves controlled props',async()=>{
    const {ctx,requests,events}=tracker();ctx.query='  ロズレイド ';ctx.searchLanguage='ja'
    const first=ctx.searchCards(true)
    assert.equal(requests[0].url,'/cards/catalog');assert.deepEqual(requests[0].params,{q:'ロズレイド',language:'ja',limit:12,offset:0})
    requests[0].resolve({data:{cards:[a],hasMore:true,nextOffset:1}});await first
    ctx.query='unsubmitted';ctx.searchLanguage='en'
    const more=ctx.searchCards(false);assert.equal(requests[1].params.language,'ja');assert.equal(requests[1].params.offset,1)
    requests[1].resolve({data:{cards:[a,b],hasMore:false}});await more
    assert.equal(ctx.searchPage.rows.length,2)
    ctx.toggleWish(ctx.searchPage.rows[0]);assert.deepEqual(ctx.wishlist,[])
    assert.equal(events[0].name,'update:wishlist')
    assert.deepEqual(Object.keys(events[0].value[0]).sort(),['id','name','language','setCode','setName','number','image','source'].sort())
    ctx.wishlist=events[0].value;ctx.toggleWish(a);assert.deepEqual(events[1].value,[])
    ctx.disabled=true;ctx.toggleWish(b);assert.equal(events.length,2)
})

test('saved set descriptors have no remote rows and late responses cannot repopulate closed or replaced views',async()=>{
    const {ctx,requests,events}=tracker();const old=submitSet(ctx)
    ctx.setCode='SVAM';ctx.setLanguage='ko';const current=ctx.loadSet(true)
    assert.equal(requests[0].signal.aborted,true)
    requests[0].resolve({data:page([a])});await old;assert.equal(ctx.setPage.rows.length,0)
    const ko={id:'SVAM',name:'스타터 세트',language:'ko'}
    requests[1].resolve({data:page([makeCard('001','ko','SVAM')],{set:ko,total:1})});await current
    ctx.toggleTracked();assert.equal(events[0].name,'update:trackedSets')
    assert.deepEqual(events[0].value,[{language:'ko',setCode:'SVAM',setName:'스타터 세트'}])
    ctx.query='Pineco';const searching=ctx.searchCards(true);ctx.finish()
    assert.equal(requests[2].signal.aborted,true)
    requests[2].resolve({data:{cards:[a]}});await searching
    assert.deepEqual(ctx.searchPage.rows,[]);assert.equal(ctx.$refs.dialog.open,false)
})

test('verified Korean provider aliases share counts and one wish but preserve raw paging and saved source IDs',async()=>{
    const {ctx,requests,events}=tracker()
    const tcg={...makeCard('001','ko'),name:'로젤리아'}
    const official={...tcg,id:'pokemon-korea:ko:BS2024004001'}
    ctx.cards=[{id:'one',catalogId:tcg.id},{id:'two',catalogId:official.id},{id:'another-language',catalogId:a.id}]
    ctx.query=tcg.name;ctx.searchLanguage='ko'
    const search=ctx.searchCards(true)
    requests.at(-1).resolve({data:{cards:[tcg],hasMore:false}});await search
    assert.deepEqual(ctx.searchPage.rows.map(c=>c.id),[tcg.id])
    assert.equal(ctx.copies(tcg),2);assert.equal(ctx.copies(official),2)
    ctx.toggleWish(tcg);ctx.wishlist=events.at(-1).value
    assert.equal(ctx.wishlist[0].id,tcg.id);assert.equal(ctx.hasWish(official),true)
    assert.equal(ctx.hasWish({...official,id:official.id+'m'}),false);assert.equal(ctx.hasWish(a),false)
    ctx.toggleWish(official);assert.deepEqual(events.at(-1).value,[])

    ctx.setCode='SV5K';ctx.setLanguage='ko'
    const set={id:'SV5K',name:'와일드포스',language:'ko'}
    for(const prefix of [tcg.id,official.id]){
        const first=ctx.loadSet(true)
        requests.at(-1).resolve({data:page([tcg],{set,total:2,hasMore:true,nextOffset:1})});await first
        const next=ctx.loadSet(false)
        requests.at(-1).resolve({data:page([official],{set,total:2,prefixIds:[prefix]})});await next
        if(prefix===tcg.id){
            assert.equal(ctx.percent,100);assert.equal(ctx.progress.owned,1);assert.equal(ctx.progress.total,1)
        }else{
            assert.equal(ctx.percent,null);assert.match(ctx.setPage.message,/처음부터 다시/)
        }
    }
})

test('the dialog renders progress and missing cards without exposing percentages for partial lists',async()=>{
    const Vue=require('vue'),{compile}=require('@vue/compiler-dom'),{renderToString}=require('@vue/server-renderer')
    const {ctx,requests}=tracker();ctx.panel='sets';ctx.cards=[{id:'one',catalogId:a.id}]
    const first=submitSet(ctx);requests[0].resolve({data:page([a,b,c])});await first
    const template=source.match(/<template>([\s\S]*)<\/template>/)[1]
    const render=new Function('Vue',compile(template,{mode:'function',prefixIdentifiers:true}).code)(Vue)
    async function rendered(){const state=Object.fromEntries(Object.keys(component.data()).map(k=>[k,ctx[k]]));return renderToString(Vue.createSSRApp({...component,data:()=>state,render},{cards:ctx.cards,wishlist:[],trackedSets:[]}))}
    const html=await rendered();assert.match(html,/<dialog/);assert.match(html,/33%/);assert.match(html,/로즈|ロズレイド 002/);assert.match(html,/미보유/)
    ctx.setPage.partial=true;const partial=await rendered()
    assert.doesNotMatch(partial,/33%/);assert.match(partial,/부분|일부/)
})
