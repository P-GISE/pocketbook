import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const source=await readFile(new URL('../src/views/AccountView.vue',import.meta.url),'utf8')
const script=source.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm,'').replace('export default','return')
for(const mode of ['signup','login'])test(mode==='signup'?'signup completion opens login without authenticating':'login always opens the cardbook even when a different redirect exists',async()=>{
    const calls=[],users=[]
    const api={register:async()=>({user:{id:'new'}}),login:async()=>({user:{id:'new'}})}
    const component=new Function('accountClient','accountState','refreshAccount','setAccount',script)(api,{},()=>{},user=>users.push(user))
    const context={...component.methods,mode,email:'one@example.com',nickname:'이름',password:'long-test-password',passwordConfirm:'long-test-password',alive:true,
        $route:{query:{redirect:'/mypage'}},$router:{push:async path=>calls.push(path),replace:async path=>calls.push(path)},run(operation){this.pending=operation()}}
    context.submitAuth();await context.pending
    assert.deepEqual(calls,[mode==='signup'?'/login':'/'])
    assert.deepEqual(users,[mode==='signup'?null:{id:'new'}])
    if(mode==='signup')assert.match(context.notice,/회원가입/)
})
