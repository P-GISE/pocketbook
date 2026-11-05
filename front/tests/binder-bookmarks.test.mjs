import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {parse,compileTemplate}=require('@vue/compiler-sfc')
const source=await readFile(new URL('../src/lib/pocketbook.js',import.meta.url),'utf8')
const {newBinder,readCollection,parseCollectionBackup,STORAGE_KEY,MAX_BACKUP_BYTES,coverStyle}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
const viewSource=await readFile(new URL('../src/views/PocketbookView.vue',import.meta.url),'utf8')
const parsed=parse(viewSource)
const script=parsed.descriptor.script.content.replace(/^import[\s\S]*?from\s+['"][^'"]+['"]\s*/gm,'').replace('export default','return')
const collection=binder=>({version:2,cards:[],binders:[binder],activeBinderId:binder.id})
function fixture(){
 const component=new Function('BinderEditor','CardRegistration','CardReferenceEditor','CollectionTracker','coverStyle','parseCollectionBackup','MAX_BACKUP_BYTES','STORAGE_KEY',script)({}, {}, {}, {},coverStyle,parseCollectionBackup,MAX_BACKUP_BYTES,STORAGE_KEY)
 const binder=newBinder('북마크 바인더'),next=newBinder('다른 바인더'),ctx={...component.data(),binders:[binder,next],activeBinderId:binder.id,notices:[],$refs:{bookmarkDialog:{open:false,showModal(){this.open=true},close(){this.open=false}},editor:{close(){}}},$nextTick:fn=>fn()}
 for(const [name,method] of Object.entries(component.methods))ctx[name]=method.bind(ctx)
 Object.defineProperty(ctx,'activeBinder',{get:()=>component.computed.activeBinder.call(ctx)})
 ctx.notify=message=>ctx.notices.push(message);ctx.endDrag=()=>{}
 let saved
 ctx.save=()=>{saved=JSON.stringify(collection(ctx.activeBinder));return true}
 return {component,ctx,binder,next,saved:()=>saved}
}

test('page bookmarks round trip through storage and v2 backups while old binders gain an empty list',()=>{
 const binder=newBinder();assert.deepEqual(binder.bookmarks,[])
 binder.bookmarks=[{page:2,label:'반짝이는 카드'},{page:5,label:'5쪽'}]
 const value=collection(binder),raw=JSON.stringify(value)
 globalThis.localStorage={getItem:()=>raw}
 assert.deepEqual(readCollection().binders[0].bookmarks,binder.bookmarks)
 assert.deepEqual(parseCollectionBackup(raw).binders[0].bookmarks,binder.bookmarks)
 delete value.binders[0].bookmarks
 assert.deepEqual(parseCollectionBackup(JSON.stringify(value)).binders[0].bookmarks,[])
})

test('invalid duplicate or out of range bookmark data is rejected without overwriting the original',()=>{
 const invalid=[null,{},[{page:0,label:'bad'}],[{page:7,label:'bad'}],[{page:1.5,label:'bad'}],[{page:1,label:''}],[{page:1,label:'x'.repeat(33)}],[{page:1,label:'bad\nlabel'}],[{page:1,label:'a'},{page:1,label:'b'}],[{page:1,label:'a',extra:true}]]
 for(const bookmarks of invalid){
  const binder=newBinder();binder.bookmarks=bookmarks;const raw=JSON.stringify(collection(binder));let writes=0
  globalThis.localStorage={getItem:()=>raw,setItem:()=>writes++}
  assert.throws(()=>readCollection(),/컬렉션/)
  assert.throws(()=>parseCollectionBackup(raw),/백업/)
  assert.equal(writes,0)
 }
})

test('saving and renaming a bookmark affects only its physical page and binder',()=>{
 const {ctx,next,saved}=fixture();ctx.bookPosition=1
 ctx.openBookmark(4);assert.equal(ctx.bookmarkForm.page,4)
 ctx.bookmarkForm.label='  좋아하는 카드  ';assert.equal(ctx.saveBookmark(),true)
 assert.deepEqual(ctx.activeBinder.bookmarks,[{page:4,label:'좋아하는 카드'}]);assert.deepEqual(next.bookmarks,[])
 assert.equal(JSON.parse(saved()).binders[0].bookmarks[0].page,4)
 ctx.openBookmark(4);ctx.bookmarkForm.label='';ctx.saveBookmark()
 assert.deepEqual(ctx.activeBinder.bookmarks,[{page:4,label:'4쪽'}])
 ctx.openBookmark(2);ctx.bookmarkForm.label='앞쪽';ctx.saveBookmark()
 assert.deepEqual(ctx.activeBinder.bookmarks.map(mark=>mark.page),[2,4])
 ctx.removeBookmark(4);assert.deepEqual(ctx.activeBinder.bookmarks,[{page:2,label:'앞쪽'}])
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
