import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source=readFileSync(new URL('../src/views/PocketbookView.vue',import.meta.url),'utf8')
const method=name=>new Function('return ({'+source.match(new RegExp('        '+name+'\\([^)]*\\) \\{[^}]*\\}'))[0]+'})')()[name]
const count=method('binderPageCount'),visible=method('visibleBinders'),change=method('changeBinderPage')
function context(n){const ctx={binders:Array.from({length:n},(_,id)=>({id})),binderPage:1,hoveredBinder:{},focusedBinder:{}};Object.defineProperty(ctx,'binderPageCount',{get:()=>count.call(ctx)});return ctx}
test('eight binders per page in creation order, with every binder shown once',()=>{
 for(const n of [0,1,8,9,16,17]){const ctx=context(n),ids=[];assert.equal(ctx.binderPageCount,Math.max(1,Math.ceil(n/8)));for(let p=1;p<=ctx.binderPageCount;p++){ctx.binderPage=p;ids.push(...visible.call(ctx).map(b=>b.id))}assert.deepEqual(ids,Array.from({length:n},(_,i)=>i))}
})
test('nine binders show eight then the remaining one',()=>{const ctx=context(9);assert.equal(visible.call(ctx).length,8);change.call(ctx,1);assert.deepEqual(visible.call(ctx).map(b=>b.id),[8])})

test('page controls stay inside bounds and dismiss cover labels',()=>{const ctx=context(9);change.call(ctx,-1);assert.equal(ctx.binderPage,1);change.call(ctx,1);assert.equal(ctx.binderPage,2);change.call(ctx,1);assert.equal(ctx.binderPage,2);assert.equal(ctx.hoveredBinder,null);assert.equal(ctx.focusedBinder,null)})
test('removing last page returns to an existing page',()=>{const ctx=context(9);ctx.binderPage=2;ctx.binders.pop();const watch=source.slice(source.indexOf('    watch: {'));const clamp=new Function('return ({'+watch.match(/        binderPageCount\(count\) \{[^}]*\}/)[0]+'})')().binderPageCount;clamp.call(ctx,ctx.binderPageCount);assert.equal(ctx.binderPage,1)})
