import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const code=await readFile(new URL('../src/lib/account-client.js',import.meta.url),'utf8')
const {createAccountClient}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))

test('account requests use same-origin cookie credentials and CSRF-resistant JSON headers',async()=>{
    const calls=[]
    const client=createAccountClient(async(url,options)=>{
        calls.push({url,options});return new Response(JSON.stringify({user:{email:'one@example.com'}}),{status:200})
    })
    await client.register({email:'one@example.com',password:'test-only-password'})
    await client.profile({nickname:'이름'})
    await client.password({currentPassword:'old',newPassword:'new'})
    await client.remove({currentPassword:'old',confirmation:'one@example.com'})
    assert.deepEqual(calls.map(c=>[c.url,c.options.method]),[
        ['/api/auth/register','POST'],['/api/auth/me','PATCH'],['/api/auth/password','POST'],['/api/auth/me','DELETE']])
    for(const {options} of calls){
        assert.equal(options.credentials,'same-origin')
        assert.equal(options.headers['X-Pocketbook-Request'],'1')
        assert.equal(options.headers['Content-Type'],'application/json')
        assert.ok(options.signal)
    }
})
test('session reads bypass caches, logout handles empty responses, and errors remain errors',async()=>{
    const client=createAccountClient(async(url,options)=>{
        if(options.method==='GET'){assert.equal(options.cache,'no-store');return Response.json({user:null})}
        if(url.endsWith('/logout'))return new Response(null,{status:204})
        return Response.json({error:'現在のパスワードを確認してください。'},{status:401})
    })
    assert.deepEqual(await client.me(),{user:null})
    assert.equal(await client.logout(),null)
    await assert.rejects(client.login({}),error=>error.status===401&&error.message==='現在のパスワードを確認してください。')
})
test('network failures and non-JSON responses produce a recoverable account error',async()=>{
    await assert.rejects(createAccountClient(async()=>{throw Error('offline')}).me(),/연결/)
    await assert.rejects(createAccountClient(async()=>new Response('bad gateway',{status:502})).me(),/처리/)
})
