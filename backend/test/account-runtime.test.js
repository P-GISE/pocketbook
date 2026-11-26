const {test}=require('node:test')
const assert=require('node:assert/strict')
const {runtimeOptions}=require('../routes/accounts')
const express=require('express')
const {once}=require('node:events')
const {createAccountRouter}=require('../routes/accounts')
async function serve(t,router){
    const app=express();app.use(router);const server=app.listen(0,'127.0.0.1');await once(server,'listening')
    t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))})
    return 'http://127.0.0.1:'+server.address().port
}
test('production accounts require an explicit exact HTTPS origin and Secure session cookies',()=>{
    for(const origin of [undefined,'http://localhost:8080','https://example.com/','https://example.com/path','https://user:pass@example.com','null'])assert.throws(()=>runtimeOptions({NODE_ENV:'production',ACCOUNT_ORIGIN:origin}),e=>e.status===503)
    assert.deepEqual(runtimeOptions({NODE_ENV:'production',ACCOUNT_ORIGIN:'https://pocketbook.pigs0516.com'}),{origins:['https://pocketbook.pigs0516.com'],secure:true})
    assert.deepEqual(runtimeOptions({NODE_ENV:'development'}),{origins:['http://localhost:8080','http://127.0.0.1:8080'],secure:false})
})
test('proxy visitors have independent email limits and forged forwarded headers cannot reset a login budget',async t=>{
    const store={register:async()=>({id:'new'}),logout:async()=>{}}
    const base=await serve(t,createAccountRouter({store,origins:['https://pocketbook.pigs0516.com'],limit:1}))
    const request=(email,forwarded='1.2.3.4',path='/register',cookie='')=>fetch(base+path,{method:'POST',headers:{Origin:'https://pocketbook.pigs0516.com','Content-Type':'application/json','X-Pocketbook-Request':'1','X-Forwarded-For':forwarded,cookie},body:JSON.stringify({email})})
    assert.equal((await request('one@example.com')).status,201)
    assert.equal((await request('two@example.com')).status,201)
    assert.equal((await request('one@example.com','5.6.7.8')).status,429)
    assert.equal((await request('ONE@example.com','5.6.7.8','/REGISTER/','pocketbook_session='+'b'.repeat(64))).status,429)
    assert.equal((await request('one@example.com','5.6.7.8','/LOGIN/','pocketbook_session='+'c'.repeat(64))).status,429)
})
test('production login sets a Secure HttpOnly cookie and refuses development origins',async t=>{
    const store={login:async()=>({user:{id:'one'},token:'a'.repeat(64)})}
    const base=await serve(t,createAccountRouter({store,...runtimeOptions({NODE_ENV:'production',ACCOUNT_ORIGIN:'https://pocketbook.pigs0516.com'})}))
    const request=origin=>fetch(base+'/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Pocketbook-Request':'1'},body:'{"email":"one@example.com"}'})
    const response=await request('https://pocketbook.pigs0516.com')
    assert.equal(response.status,200);assert.match(response.headers.get('set-cookie'),/HttpOnly; SameSite=Lax; Max-Age=604800; Secure/)
    assert.equal((await request('http://localhost:8080')).status,403)
})
test('collection limits belong to the authenticated owner rather than the shared proxy',async t=>{
    const {createCollectionRouter}=require('../routes/personal-collections')
    const router=createCollectionRouter({accounts:{session:async token=>({id:token})},collections:{read:async ownerId=>({ownerId})},origins:[],tokenForRequest:req=>req.headers.cookie,limit:2})
    const base=await serve(t,router),request=owner=>fetch(base,{headers:{cookie:owner,'X-Pocketbook-Account':owner}})
    assert.equal((await request('one')).status,200);assert.equal((await request('one')).status,200)
    assert.equal((await request('one')).status,429);assert.equal((await request('two')).status,200)
})

test('account rotation cannot monopolize a long global window',async t=>{
    let time=0
    const store={register:async()=>({id:'new'}),logout:async()=>{}}
    const base=await serve(t,createAccountRouter({store,origins:['https://pocketbook.pigs0516.com'],now:()=>time}))
    const request=email=>fetch(base+'/register',{method:'POST',headers:{Origin:'https://pocketbook.pigs0516.com','Content-Type':'application/json','X-Pocketbook-Request':'1'},body:JSON.stringify({email})})
    for(let i=0;i<20;i++)assert.equal((await request('user'+i+'@example.com')).status,201)
    assert.equal((await request('fresh@example.com')).status,429)
    time=1000
    assert.equal((await request('fresh@example.com')).status,201)
})
