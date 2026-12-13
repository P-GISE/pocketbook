import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {parse,compileTemplate}=require('@vue/compiler-sfc')
const source=await readFile(new URL('../src/lib/pocketbook.js',import.meta.url),'utf8')
const {newBinder,readCollection,parseCollectionBackup,STORAGE_KEY,MAX_BACKUP_BYTES,coverStyle,BOOKMARK_COLORS}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
const syncSource=await readFile(new URL('../src/lib/collection-sync.js',import.meta.url),'utf8')
const {collectionBackupMetadata,restoreCollectionImages}=await import(`data:text/javascript;base64,${Buffer.from(syncSource).toString('base64')}`)
const viewSource=await readFile(new URL('../src/views/PocketbookView.vue',import.meta.url),'utf8')
const parsed=parse(viewSource)
const script=parsed.descriptor.script.content.replace(/^import[\s\S]*?from\s+['"][^'"]+['"]\s*/gm,'').replace('export default','const CollectionSprite = {}, CardInfoFields = {}, BinderShare = {}, BinderCover = {}, CardDetailPanel = {}, GymBadgePanel = {}, JourneyBackdrop = {}, CardShowcase = {}, ThemeArtwork = {}, GYM_ROAD = []; return')
const collection=binder=>({version:2,cards:[],binders:[binder],activeBinderId:binder.id})
function fixture(){
 const component=new Function('BinderEditor','CardRegistration','CardReferenceEditor','CollectionTracker','coverStyle','BOOKMARK_COLORS','parseCollectionBackup','MAX_BACKUP_BYTES','STORAGE_KEY','readCollection','newBinder','setInterval','collectionBackupMetadata','restoreCollectionImages','accountState',script)({}, {}, {}, {},coverStyle,BOOKMARK_COLORS,parseCollectionBackup,MAX_BACKUP_BYTES,STORAGE_KEY,readCollection,newBinder,()=>1,collectionBackupMetadata,restoreCollectionImages,{user:{id:'bookmark-owner'}})
 const binder=newBinder('북마크 바인더'),next=newBinder('다른 바인더'),ctx={...component.data(),binders:[binder,next],activeBinderId:binder.id,notices:[],$refs:{bookmarkDialog:{open:false,showModal(){this.open=true},close(){this.open=false}},editor:{close(){}}},$nextTick:fn=>fn?.()}
 for(const [name,method] of Object.entries(component.methods))ctx[name]=method.bind(ctx)
 Object.defineProperty(ctx,'activeBinder',{get:()=>component.computed.activeBinder.call(ctx)})
 ctx.notify=message=>ctx.notices.push(message);ctx.endDrag=()=>{}
 let saved
 ctx.save=()=>{saved=JSON.stringify(collection(ctx.activeBinder));return true}
 return {component,ctx,binder,next,saved:()=>saved}
}

test('five opaque bookmark colors round trip while legacy marks normalize to rose',()=>{
 const colors={rose:'#e7a0a0',sage:'#a9c68f',sky:'#8fc8e8',lavender:'#b9a4df',yellow:'#f2c85b'}
 assert.deepEqual(BOOKMARK_COLORS,colors)
 const binder=newBinder();assert.deepEqual(binder.bookmarks,[])
 binder.bookmarks=Object.keys(colors).map((color,index)=>({page:index+1,label:color,color}))
 const value=collection(binder),raw=JSON.stringify(value)
 globalThis.localStorage={getItem:()=>raw}
 assert.deepEqual(readCollection().binders[0].bookmarks,binder.bookmarks)
 assert.deepEqual(parseCollectionBackup(raw).binders[0].bookmarks,binder.bookmarks)
 value.binders[0].bookmarks=[{page:2,label:'예전 북마크'}]
 assert.deepEqual(parseCollectionBackup(JSON.stringify(value)).binders[0].bookmarks,[{page:2,label:'예전 북마크',color:'rose'}])
 delete value.binders[0].bookmarks
 assert.deepEqual(parseCollectionBackup(JSON.stringify(value)).binders[0].bookmarks,[])
})

test('invalid duplicate or out of range bookmark data is rejected without overwriting the original',()=>{
 const invalid=[null,{},[{page:0,label:'bad'}],[{page:7,label:'bad'}],[{page:1.5,label:'bad'}],[{page:1,label:''}],[{page:1,label:'x'.repeat(33)}],[{page:1,label:'bad\nlabel'}],[{page:1,label:'a'},{page:1,label:'b'}],[{page:1,label:'a',color:'orange'}],[{page:1,label:'a',color:'rose',extra:true}]]
 for(const bookmarks of invalid){
  const binder=newBinder();binder.bookmarks=bookmarks;const raw=JSON.stringify(collection(binder));let writes=0
  globalThis.localStorage={getItem:()=>raw,setItem:()=>writes++}
  assert.throws(()=>readCollection(),/컬렉션/)
  assert.throws(()=>parseCollectionBackup(raw),/백업/)
  assert.equal(writes,0)
 }
})

test('saving and renaming a colored bookmark affects only its physical page and binder',()=>{
 const {ctx,next,saved}=fixture();ctx.bookPosition=1
 ctx.openBookmark(4);assert.equal(ctx.bookmarkForm.page,4)
 assert.equal(ctx.bookmarkForm.color,'rose')
 ctx.bookmarkForm.label='  좋아하는 카드  ';ctx.bookmarkForm.color='sky';assert.equal(ctx.saveBookmark(),true)
 assert.deepEqual(ctx.activeBinder.bookmarks,[{page:4,label:'좋아하는 카드',color:'sky'}]);assert.deepEqual(next.bookmarks,[])
 assert.equal(JSON.parse(saved()).binders[0].bookmarks[0].page,4)
 ctx.openBookmark(4);assert.equal(ctx.bookmarkForm.color,'sky');ctx.bookmarkForm.label='';ctx.saveBookmark()
 assert.deepEqual(ctx.activeBinder.bookmarks,[{page:4,label:'4쪽',color:'sky'}])
 ctx.openBookmark(2);ctx.bookmarkForm.label='앞쪽';ctx.saveBookmark()
 assert.deepEqual(ctx.activeBinder.bookmarks.map(mark=>mark.page),[2,4])
 assert.equal(ctx.activeBinder.bookmarks[0].color,'rose')
 ctx.removeBookmark(4);assert.deepEqual(ctx.activeBinder.bookmarks,[{page:2,label:'앞쪽',color:'rose'}])
})

test('bookmark jump opens the exact page spread from covers and cancels a previous turn',()=>{
 const {ctx}=fixture();ctx.activeBinder.bookmarks=[{page:4,label:'오른쪽'},{page:5,label:'왼쪽'}]
 for(const [page,spread] of [[4,1],[5,2]]){
  ctx.bookPosition=-1;ctx.pageTurn={binderId:ctx.activeBinderId,to:0}
  assert.equal(ctx.goToBookmark(page),true)
  assert.equal(ctx.pageTurn,null);assert.equal(ctx.bookPosition,spread);assert.equal(ctx.activeBinder.spread,spread);assert.equal(ctx.bookmarkTargetPage,page)
 }
 assert.equal(ctx.goToBookmark(99),false);assert.equal(ctx.bookPosition,2)
})

function scrollFixture({width=315,scrollWidth=544,scrollLeft=0,visualTranslation=0}={}){
 const value=fixture(),stage={clientWidth:width,clientLeft:2,scrollWidth,scrollLeft,scrollTop:75,getBoundingClientRect:()=>({left:28,right:32+width})}
 const book={offsetLeft:12,clientLeft:6,offsetParent:stage}
 const focused=[],visual={translation:visualTranslation}
 const targets=[0,254].map((offset,index)=>({
  offsetLeft:offset,offsetWidth:254,offsetParent:book,
  focus:options=>focused.push({page:index+1,options}),closest:()=>stage,
  getBoundingClientRect:()=>({left:48+offset-stage.scrollLeft+visual.translation,right:48+offset+254-stage.scrollLeft+visual.translation})
 }))
 value.ctx.activeBinder.bookmarks=[{page:1,label:'왼쪽'},{page:2,label:'오른쪽'}]
 value.ctx.$el={querySelector:selector=>targets[selector==='[data-page-number="1"]'?0:1]}
 return {...value,stage,targets,focused,visual}
}

test('bookmark reveals the right page inside the horizontal book viewport without vertical scrolling',()=>{
 const {ctx,stage,targets,focused}=scrollFixture()
 assert.equal(ctx.goToBookmark(2),true)
 assert.equal(stage.scrollLeft,211)
 assert.deepEqual(targets[1].getBoundingClientRect(),{left:91,right:345})
 assert.equal(stage.scrollTop,75)
 assert.deepEqual(focused,[{page:2,options:{preventScroll:true}}])
})

test('bookmark reveals the left page after panning right and does not move an already visible page',()=>{
 const {ctx,stage,targets}=scrollFixture({scrollLeft:229})
 assert.equal(ctx.goToBookmark(1),true)
 assert.equal(stage.scrollLeft,18)
 assert.deepEqual(targets[0].getBoundingClientRect(),{left:30,right:284})
 ctx.goToBookmark(1)
 assert.equal(stage.scrollLeft,18)
 assert.equal(stage.scrollTop,75)
})

test('desktop bookmark focus does not change a book viewport that has no horizontal overflow',()=>{
 const {ctx,stage,focused}=scrollFixture({width:700,scrollWidth:700})
 ctx.goToBookmark(2)
 assert.equal(stage.scrollLeft,0)
 assert.equal(stage.scrollTop,75)
 assert.deepEqual(focused,[{page:2,options:{preventScroll:true}}])
})

test('bookmark reveal uses settled layout while a cover transform still moves the visual bounds',()=>{
 const {ctx,stage,targets,visual}=scrollFixture({visualTranslation:-73})
 assert.deepEqual(targets[1].getBoundingClientRect(),{left:229,right:483})
 ctx.goToBookmark(2)
 assert.equal(stage.scrollLeft,211)
 assert.equal(stage.scrollTop,75)
 visual.translation=0
 assert.deepEqual(targets[1].getBoundingClientRect(),{left:91,right:345})
})

test('bookmark focus does not scroll when the target layout chain leaves its book stage',()=>{
 const {ctx,stage,targets,focused}=scrollFixture()
 targets[1].offsetParent={offsetLeft:12,clientLeft:6,offsetParent:null}
 ctx.goToBookmark(2)
 assert.equal(stage.scrollLeft,0)
 assert.deepEqual(focused,[{page:2,options:{preventScroll:true}}])
})

test('a stale bookmark callback cannot move another binder or supersede the latest page choice',()=>{
 const {ctx,next,stage,focused}=scrollFixture(),callbacks=[]
 ctx.$nextTick=callback=>callbacks.push(callback)
 ctx.goToBookmark(2)
 ctx.activeBinderId=next.id
 callbacks.shift()()
 assert.equal(stage.scrollLeft,0);assert.deepEqual(focused,[])
 ctx.activeBinderId=ctx.binders[0].id
 ctx.goToBookmark(2);ctx.goToBookmark(1)
 callbacks.shift()()
 assert.equal(stage.scrollLeft,0);assert.deepEqual(focused,[])
 callbacks.shift()()
 assert.deepEqual(focused,[{page:1,options:{preventScroll:true}}])
 assert.equal(stage.scrollLeft,0)
})

test('failed saves and stale bookmark dialogs preserve the previous labels and current page',()=>{
 const {ctx,next}=fixture();ctx.activeBinder.bookmarks=[{page:2,label:'남길 라벨'}];ctx.bookPosition=0
 ctx.openBookmark(2);ctx.bookmarkForm.label='저장 실패';ctx.save=()=>false
 assert.equal(ctx.saveBookmark(),false);assert.deepEqual(ctx.activeBinder.bookmarks,[{page:2,label:'남길 라벨'}]);assert.equal(ctx.$refs.bookmarkDialog.open,true)
 assert.equal(ctx.removeBookmark(2),false);assert.equal(ctx.activeBinder.bookmarks.length,1)
 assert.equal(ctx.goToBookmark(2),false);assert.equal(ctx.bookPosition,0)
 ctx.activeBinderId=next.id;ctx.save=()=>true
 assert.equal(ctx.saveBookmark(),false);assert.deepEqual(ctx.activeBinder.bookmarks,[])
 ctx.activeBinder.bookmarks=[{page:2,label:'다른 바인더의 북마크'}]
 assert.equal(ctx.removeBookmark(2),false)
 assert.deepEqual(ctx.activeBinder.bookmarks,[{page:2,label:'다른 바인더의 북마크'}])
})

test('shrinking pages explicitly confirms removal of only bookmarks outside the remaining pages',()=>{
 const {ctx}=fixture();ctx.activeBinder.bookmarks=[{page:2,label:'보존'},{page:5,label:'사라질 쪽'}]
 ctx.bookmarkTargetPage=5
 let prompts=0;globalThis.confirm=message=>{prompts++;assert.match(message,/북마크/);return false}
 const value={id:ctx.activeBinderId,name:ctx.activeBinder.name,pageCount:4,theme:ctx.activeBinder.theme}
 ctx.saveBinder(value);assert.equal(ctx.activeBinder.pages.length,6);assert.equal(ctx.activeBinder.bookmarks.length,2);assert.equal(ctx.bookmarkTargetPage,5)
 globalThis.confirm=()=>true;ctx.saveBinder(value)
 assert.equal(ctx.activeBinder.pages.length,4);assert.deepEqual(ctx.activeBinder.bookmarks,[{page:2,label:'보존'}]);assert.equal(prompts,1)
 assert.equal(ctx.bookmarkTargetPage,null);ctx.openBookmark();assert.equal(ctx.bookmarkForm.page,1)
 delete globalThis.confirm
})

test('restoring a shorter backup resets an obsolete target only after a successful write',async()=>{
 const {ctx}=fixture();ctx.activeBinder.bookmarks=[{page:5,label:'현재 선택'}];ctx.bookmarkTargetPage=5
 let raw=JSON.stringify(collection(ctx.activeBinder))
 const old=newBinder('짧은 옛 백업');old.id=ctx.activeBinderId;old.pages=old.pages.slice(0,2)
 const backup=JSON.stringify(collection(old)),event=()=>({target:{value:'backup.json',files:[{size:new Blob([backup]).size,text:async()=>backup}]}})
 globalThis.localStorage={getItem:()=>raw,setItem:(_key,value)=>{raw=value}}
 globalThis.confirm=()=>false;await ctx.restoreCollection(event())
 assert.equal(ctx.bookmarkTargetPage,5);assert.equal(ctx.activeBinder.pages.length,6)
 globalThis.confirm=()=>true;globalThis.localStorage.setItem=()=>{throw Error('quota')};await ctx.restoreCollection(event())
 assert.equal(ctx.bookmarkTargetPage,5);assert.equal(ctx.activeBinder.pages.length,6)
 globalThis.localStorage.setItem=(_key,value)=>{raw=value};await ctx.restoreCollection(event())
 assert.equal(ctx.bookmarkTargetPage,null);assert.equal(ctx.activeBinder.pages.length,2)
 ctx.openBookmark();assert.equal(ctx.bookmarkForm.page,1)
 delete globalThis.confirm
})

test('bookmark controls coexist with the complete binder template',()=>{
 assert.deepEqual(parsed.errors,[])
 assert.deepEqual(compileTemplate({source:parsed.descriptor.template.content,filename:'PocketbookView.vue',id:'bookmarks'}).errors,[])
})

test('drawer retains registered copies with per-binder state and adaptive page sizes',()=>{
 const {component,ctx,binder,next}=fixture()
 for(const name of ['drawerCards','placedCardIds','filteredCards','drawerPageCount','drawerPageCards'])Object.defineProperty(ctx,name,{get:()=>component.computed[name].call(ctx)})
 ctx.cards=Array.from({length:11},(_,i)=>({id:'copy-'+i,name:'같은 이름',registeredBinderId:binder.id}))
 binder.pages[0][0]='copy-0'
 next.pages[0][0]='copy-1'
 assert.equal(ctx.drawerPageCount,3)
 assert.equal(ctx.drawerPageCards.length,4)
 ctx.drawerPage=2
 assert.deepEqual(ctx.drawerPageCards.map(card=>card.id),['copy-4','copy-5','copy-6','copy-7'])
 assert(ctx.placedCardIds.has('copy-0'))
 assert(!ctx.placedCardIds.has('copy-1'))
 const nextState=component.computed.placedCardIds.call({activeBinder:next})
 assert(nextState.has('copy-1'))
 assert(!nextState.has('copy-0'))
 ctx.search='없는 이름'
 component.watch.search.call(ctx)
 assert.equal(ctx.drawerPage,1)
 assert.deepEqual(ctx.drawerPageCards,[])
 ctx.drawerPage=2
 component.watch.drawerPageCount.call(ctx,1)
 assert.equal(ctx.drawerPage,1)
})

test('drawer shortcut uses the first visible empty pocket and returns only the selected copy',()=>{
 const {component,ctx,binder}=fixture()
 for(const name of ['drawerCards','placedCardIds','cardById','pocketCount','spreadCount','selectedPocket'])Object.defineProperty(ctx,name,{get:()=>component.computed[name].call(ctx)})
 ctx.cards=[{id:'first',name:'같은 이름',registeredBinderId:binder.id},{id:'second',name:'같은 이름',registeredBinderId:binder.id}]
 binder.pages[0][0]='first'
 ctx.selectedId='second'
 ctx.moveSelectedCard()
 assert.equal(binder.pages[0][1],null)
 ctx.bookPosition=0
 ctx.moveSelectedCard()
 assert.deepEqual(binder.pages[0].slice(0,2),['first','second'])
 assert.equal(ctx.drawerCards.length,2)
 assert(ctx.placedCardIds.has('second'))
 ctx.moveSelectedCard()
 assert.deepEqual(binder.pages[0].slice(0,2),['first',null])
 assert.deepEqual(ctx.drawerCards.map(card=>card.id),['first','second'])
 assert(!ctx.placedCardIds.has('second'))
 for(const page of binder.pages.slice(0,2))page.fill('first')
 ctx.placeFromDrawer('second')
 assert.equal(ctx.notices.at(-1),'이 페이지에 빈 포켓이 없습니다.')
 assert.deepEqual(ctx.drawerCards.map(card=>card.id),['first','second'])
 assert(!ctx.placedCardIds.has('second'))
})

test('drawer adapts to available height, retains the visible card range and disconnects on unmount',async()=>{
 const {component,ctx,binder}=fixture()
 const previousObserver=globalThis.ResizeObserver,previousDocument=globalThis.document
 const observers=[]
 globalThis.ResizeObserver=class {
  constructor(callback){this.callback=callback;this.targets=[];this.disconnected=false;observers.push(this)}
  observe(target){this.targets.push(target)}
  disconnect(){this.disconnected=true}
 }
 globalThis.document={title:'',querySelector:()=>null}
 const library={}
 ctx.$refs.drawerLibrary=library
 const saved=collection(binder)
 saved.cards=Array.from({length:17},(_,i)=>({id:'card-'+i,name:'카드 '+i,registeredBinderId:binder.id}))
 ctx.collectionAdapter={getItem:()=>JSON.stringify(saved)}
 for(const name of ['drawerCards','placedCardIds','filteredCards','drawerPageCount','drawerPageCards'])Object.defineProperty(ctx,name,{get:()=>component.computed[name].call(ctx)})
 try {
  await component.mounted.call(ctx)
  const observer=observers.find(value=>value.targets.includes(library))
  assert.ok(observer)
  for(const [height,size] of [[200,4],[464,6],[622,8],[1200,8],[100,4]]) {
   observer.callback([{contentRect:{height}}])
   assert.equal(ctx.drawerPageSize,size)
   assert.equal(ctx.drawerPageCards.length,size)
   assert.equal(ctx.drawerPageCount,Math.ceil(17/size))
  }
  ctx.drawerPage=4
  const first=ctx.drawerPageCards[0].id
  observer.callback([{contentRect:{height:622}}])
  assert.equal(ctx.drawerPage,2)
  assert.ok(ctx.drawerPageCards.some(card=>card.id===first))
  ctx.cards=ctx.cards.slice(0,3)
  component.watch.drawerPageCount.call(ctx,ctx.drawerPageCount)
  assert.equal(ctx.drawerPage,1)
  assert.equal(ctx.drawerPageCards.length,3)
  component.beforeUnmount.call(ctx)
  assert.ok(observers.every(value=>value.disconnected))
 } finally {
  globalThis.ResizeObserver=previousObserver
  globalThis.document=previousDocument
 }
})
