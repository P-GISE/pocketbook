import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const source=await readFile(new URL('../src/views/AccountView.vue',import.meta.url),'utf8')
const communitySource=await readFile(new URL('../src/lib/community-api.js',import.meta.url),'utf8')
const {communityReturnPath}=await import('data:text/javascript;base64,'+Buffer.from(communitySource).toString('base64'))
const script=source.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm,'').replace('export default','const TrainerProfileCard = {}, AdventureLoading = {}, ThemePicker = {}, ThemeArtwork = {}, selectCompanions = () => [{},{},{}]; return')
function accountContext(api,user=null){
    const calls=[],users=[],state={user}
    const component=new Function('accountClient','accountState','refreshAccount','setAccount','communityReturnPath',script)(api,state,()=>{},value=>{state.user=value;users.push(value)},communityReturnPath)
    const context={...component.data(),...component.methods,mode:'mypage',
        $route:{query:{redirect:'/mypage'}},$router:{push:async path=>calls.push(path),replace:async path=>calls.push(path)},
        run(operation){this.pending=component.methods.run.call(this,operation);return this.pending}}
    return {context,calls,users,state}
}
for(const mode of ['signup','login'])test(mode==='signup'?'signup completion opens login without authenticating':'login always opens the cardbook even when a different redirect exists',async()=>{
    const api={register:async()=>({user:{id:'new'}}),login:async()=>({user:{id:'new'}})}
    const {context,calls,users}=accountContext(api)
    Object.assign(context,{mode,email:'one@example.com',nickname:'이름',password:'long-test-password',passwordConfirm:'long-test-password'})
    context.submitAuth();await context.pending
    assert.deepEqual(calls,[mode==='signup'?'/login':'/'])
    assert.deepEqual(users,[mode==='signup'?null:{id:'new'}])
    if(mode==='signup')assert.match(context.notice,/회원가입/)
})
test('login restores a selected shared card and signup preserves its return route',async()=>{
    for(const mode of ['login','signup']){
        const {context,calls}=accountContext({login:async()=>({user:{id:'new'}}),register:async()=>({user:{id:'new'}})})
        Object.assign(context,{mode,password:'test-password',passwordConfirm:'test-password'})
        context.$route.query.redirect='/shared/token?card=card-1'
        context.submitAuth();await context.pending
        assert.deepEqual(calls,[mode==='login'?'/shared/token?card=card-1':{path:'/login',query:{redirect:'/shared/token?card=card-1'}}])
    }
})

test('profile sends the entered changes and adopts the server-confirmed user',async()=>{
    const requests=[],updated={id:'owner',email:'updated@example.com',nickname:'저장된 이름'}
    const {context,state,calls}=accountContext({profile:async body=>{requests.push(body);return {user:updated}}},{id:'owner',email:'old@example.com',nickname:'기존 이름'})
    Object.assign(context,{email:'Updated@example.com',nickname:' 입력한 이름 ',profilePassword:'current-profile-password'})
    context.saveProfile();await context.pending
    assert.deepEqual(requests,[{email:'Updated@example.com',nickname:' 입력한 이름 ',currentPassword:'current-profile-password'}])
    assert.deepEqual(state.user,updated)
    assert.match(context.notice,/저장/)
    assert.equal(context.profilePassword,'')
    assert.equal(context.busy,false)
    assert.deepEqual(calls,[])
})

test('mismatched new passwords do not send a request or alter the user',()=>{
    const original={id:'owner'},requests=[]
    const {context,state}=accountContext({password:body=>requests.push(body)},original)
    Object.assign(context,{currentPassword:'current-password',newPassword:'one-new-password',newPasswordConfirm:'other-new-password'})
    context.savePassword()
    assert.deepEqual(requests,[])
    assert.match(context.error,/일치하지/)
    assert.equal(state.user,original)
    assert.equal(context.busy,false)
})

test('password change suppresses duplicate submission and clears secrets after success',async()=>{
    const requests=[],updated={id:'owner',email:'owner@example.com'}
    let complete
    const {context,state}=accountContext({password:body=>{requests.push(body);return new Promise(resolve=>{complete=resolve})}},{id:'owner'})
    Object.assign(context,{currentPassword:'current-password',newPassword:'new-valid-password',newPasswordConfirm:'new-valid-password',profilePassword:'another-secret',deletePassword:'another-secret'})
    context.savePassword()
    const pending=context.pending
    assert.equal(context.busy,true)
    context.savePassword()
    assert.deepEqual(requests,[{currentPassword:'current-password',newPassword:'new-valid-password'}])
    complete({user:updated});await pending
    assert.deepEqual(state.user,updated)
    assert.match(context.notice,/비밀번호를 변경/)
    for(const field of ['currentPassword','newPassword','newPasswordConfirm','profilePassword','deletePassword'])assert.equal(context[field],'')
    assert.equal(context.busy,false)
})

test('successful withdrawal sends exact confirmation then clears the account and opens signup',async()=>{
    const requests=[]
    const {context,state,calls}=accountContext({remove:async body=>requests.push(body)},{id:'owner'})
    Object.assign(context,{deletePassword:'current-password',deleteConfirmation:'owner@example.com'})
    context.deleteAccount();await context.pending
    assert.deepEqual(requests,[{currentPassword:'current-password',confirmation:'owner@example.com'}])
    assert.equal(state.user,null)
    assert.deepEqual(calls,['/signup'])
    assert.match(context.notice,/삭제/)
    assert.equal(context.deletePassword,'')
    assert.equal(context.busy,false)
})

test('profile failure preserves the signed-in user and exposes the error with secrets cleared',async()=>{
    const original={id:'owner',email:'old@example.com',nickname:'기존 이름'}
    const {context,state,calls}=accountContext({profile:async()=>{throw Error('현재 비밀번호를 확인해주세요.')}},original)
    Object.assign(context,{email:'new@example.com',nickname:'새 이름',profilePassword:'incorrect-password',notice:'이전 성공'})
    context.saveProfile();await context.pending
    assert.equal(state.user,original)
    assert.equal(context.error,'현재 비밀번호를 확인해주세요.')
    assert.equal(context.notice,'')
    assert.equal(context.profilePassword,'')
    assert.equal(context.busy,false)
    assert.deepEqual(calls,[])
})

test('rejected withdrawal keeps the account and route while allowing a clean retry',async()=>{
    const original={id:'owner',email:'owner@example.com'}
    const {context,state,calls}=accountContext({remove:async()=>{throw Error('탈퇴할 계정의 이메일을 정확히 입력해주세요.')}},original)
    Object.assign(context,{deletePassword:'current-password',deleteConfirmation:'wrong@example.com'})
    context.deleteAccount();await context.pending
    assert.equal(state.user,original)
    assert.deepEqual(calls,[])
    assert.match(context.error,/이메일을 정확히/)
    assert.equal(context.deletePassword,'')
    assert.equal(context.busy,false)
})

test('adventure overlay starts only after successful authentication and ends on routing failure',async()=>{
    let releaseRoute
    const route=new Promise((resolve,reject)=>{releaseRoute=reject})
    const {context}=accountContext({login:async()=>({user:{id:'new'}})})
    Object.assign(context,{mode:'login',email:'one@example.com',password:'long-test-password'})
    context.$router.replace=()=>route
    context.submitAuth()
    await Promise.resolve();await Promise.resolve()
    assert.equal(context.enteringCollection,true)
    releaseRoute(Error('이동 실패'))
    await context.pending
    assert.equal(context.enteringCollection,false)
    assert.equal(context.error,'이동 실패')
    const failed=accountContext({login:async()=>{throw Error('로그인 실패')}}).context
    failed.mode='login';failed.submitAuth();await failed.pending
    assert.equal(failed.enteringCollection,false)
    assert.equal(failed.error,'로그인 실패')
})
