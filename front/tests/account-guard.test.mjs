import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRouter,createMemoryHistory} from 'vue-router'
const code=await readFile(new URL('../src/lib/account-guard.js',import.meta.url),'utf8')
const {createAccountGuard}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
function setup(){
    const state={user:null,error:''}
    let serverUser=null,offline=false
    const routes=['/','/cards','/catalog','/mypage','/login','/signup'].map(path=>({path,name:path==='/'?'home':path.slice(1),component:{render:()=>null},meta:{requiresAuth:!['/login','/signup'].includes(path)}}))
    const router=createRouter({history:createMemoryHistory(),routes})
    router.beforeEach(createAccountGuard({state,refresh:async()=>{state.user=serverUser;state.error=offline?'offline':''}}))
    return {router,state,login:()=>{serverUser={id:'one'}},logout:()=>{serverUser=null},offline:()=>{offline=true}}
}
test('logged-out direct navigation to every private page is redirected to login',async()=>{
    for(const path of ['/','/cards','/catalog','/mypage']){
        const f=setup();await f.router.push(path)
        assert.equal(f.router.currentRoute.value.path,'/login')
        assert.equal(f.router.currentRoute.value.query.redirect,path)
    }
})
test('a valid session opens the cardbook and logged-in guest screens return home',async()=>{
    const f=setup();f.login();await f.router.push('/cards')
    assert.equal(f.router.currentRoute.value.path,'/cards')
    await f.router.push('/login');assert.equal(f.router.currentRoute.value.path,'/')
    await f.router.push('/signup');assert.equal(f.router.currentRoute.value.path,'/')
})
test('a revoked session or session-check failure cannot reuse cached authentication',async()=>{
    const f=setup();f.login();await f.router.push('/')
    f.logout();await f.router.push('/catalog');assert.equal(f.router.currentRoute.value.path,'/login')
    const g=setup();g.login();await g.router.push('/');g.offline()
    await g.router.push('/mypage');assert.equal(g.router.currentRoute.value.path,'/login')
})
