const {test:nodeTest,before,after} = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const {once} = require('node:events')
const fs = require('node:fs')
const mysql = require('mysql2/promise')
const crypto = require('node:crypto')

const path = require('node:path')
const {createAccountStore} = require('../lib/account-store')
const {createAccountRouter} = require('../routes/accounts')
const password = 'a-strong-local-password-2026'

const adminFile=process.env.POCKETBOOK_TEST_MYSQL_ADMIN || path.join(__dirname,'../../.tools/mysql-local/admin.json')
const postgresAdmin=process.env.POCKETBOOK_TEST_POSTGRES_ADMIN
const enabled=Boolean(postgresAdmin)||fs.existsSync(adminFile)
const test=enabled?nodeTest:nodeTest.skip
let pool,admin,schema,settings,created=false,postgres
before(async()=>{
    if(!enabled)return
    if(postgresAdmin){
        postgres=await require('./postgres-fixture').postgresFixture(postgresAdmin)
        pool=postgres.pool
        return
    }
    settings=JSON.parse(fs.readFileSync(adminFile,'utf8'))
    schema='pocketbook_test_'+crypto.randomBytes(8).toString('hex')
    admin=await mysql.createConnection(settings)
    await admin.query('CREATE DATABASE `'+schema+'` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci')
    created=true
    pool=mysql.createPool({...settings,database:schema,connectionLimit:5})
    const sql=fs.readFileSync(path.join(__dirname,'../sql/003-accounts.sql'),'utf8')
    for(const statement of sql.split(';').map(s=>s.trim()).filter(Boolean))await pool.query(statement)
})
after(async()=>{
    if(postgres)return postgres.close()
    if(pool)await pool.end()
    if(admin){
        if(created&&/^pocketbook_test_[0-9a-f]{16}$/.test(schema))await admin.query('DROP DATABASE `'+schema+'`')
        await admin.end()
    }
})

nodeTest('PostgreSQL binds quoted values and cancels an in-flight query', {skip:!postgresAdmin},async()=>{
    const {query}=require('../lib/request-abort')
    const [[bound]]=await pool.execute("SELECT '?' AS literal, ?::text AS bound",["test '?'"])
    assert.deepEqual(bound,{literal:'?',bound:"test '?'"})
    const connection=await pool.getConnection()
    const [[{pid}]]=await connection.execute('SELECT pg_backend_pid() AS pid')
    const controller=new AbortController()
    const reason=Error('test abort')
    const started=query({getConnection:async()=>connection},'SELECT pg_sleep(20)',[],controller.signal)
    const rejected=assert.rejects(started,error=>error===reason)
    const active=async()=>Boolean((await pool.execute("SELECT 1 FROM pg_stat_activity WHERE pid=? AND state='active'",[pid]))[0].length)
    const pause=()=>new Promise(resolve=>setTimeout(resolve,25))
    try {
        for(let attempt=0;attempt<80&&!await active();attempt++)await pause()
        assert.equal(await active(),true)
    } finally {
        controller.abort(reason)
        await rejected
    }
    for(let attempt=0;attempt<80&&await active();attempt++)await pause()
    assert.equal(await active(),false)
})


async function fixture(t, options={}) {
    let time = Date.now()
    const now = () => time
    await pool.execute('DELETE FROM app_users')
    const store = createAccountStore({pool,now})
    const app = express()
    app.use('/api/auth',createAccountRouter({store,now,origins:['http://localhost:8080'],...options}))
    const server = app.listen(0,'127.0.0.1')
    await once(server,'listening')
    const base = 'http://127.0.0.1:'+server.address().port+'/api/auth'
    t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))})
    const call = async (url,body,cookie='',method=body===undefined?'GET':'POST',origin='http://localhost:8080') => {
        const response = await fetch(base+url,{method,headers:{origin,'Content-Type':'application/json','X-Pocketbook-Request':'1',cookie},body:body===undefined?undefined:JSON.stringify(body)})
        return {status:response.status,headers:response.headers,cookie:response.headers.get('set-cookie')?.split(';')[0],data:response.status===204?null:await response.json()}
    }
    const signup = async (email='one@example.com') => {
        const registered=await call('/register',{email,nickname:'카드 수집가',password})
        if(registered.status!==201)return registered
        const login=await call('/login',{email,password})
        return {...registered,cookie:login.cookie}
    }
    return {call,signup,store,advance:ms=>{time+=ms}}
}

test('registration creates an account without logging in; login alone issues a private session',async t=>{
    const f=await fixture(t)
    const result=await f.call('/register',{email:' ONE@example.com ',nickname:'카드 수집가',password})
    assert.equal(result.status,201)
    assert.equal(result.data.user.email,'one@example.com')
    assert.equal(result.data.user.password,undefined)
    assert.equal(Number((await pool.query('SELECT count(*) AS n FROM app_sessions'))[0][0].n),0)
    assert.equal((await f.call('/me',undefined,result.cookie)).data.user,null)
    const rows=(await pool.query('SELECT password_hash FROM app_users'))[0]
    assert.match(rows[0].password_hash,/^scrypt\$/)
    assert.ok(!rows[0].password_hash.includes(password))
    const login=await f.call('/login',{email:'one@example.com',password})
    assert.equal(login.status,200)
    assert.match(login.headers.get('set-cookie'),/HttpOnly/)
    assert.match(login.headers.get('set-cookie'),/SameSite=Lax/)
    assert.equal((await f.call('/me',undefined,login.cookie)).data.user.id,result.data.user.id)
    const sessions=(await pool.query('SELECT token_hash FROM app_sessions'))[0]
    assert.notEqual(sessions[0].token_hash,login.cookie.split('=')[1])
    assert.match(result.headers.get('cache-control'),/no-store/)
})

test('registration validates credentials and rejects case-insensitive duplicates',async t=>{
    const f=await fixture(t)
    assert.equal((await f.call('/register',{email:'bad',password,nickname:'이름'})).status,400)
    assert.equal((await f.call('/register',{email:'one@example.com',password:'short',nickname:'이름'})).status,400)
    assert.equal((await f.call('/register',{email:'one@example.com',password,nickname:' '.repeat(2)})).status,400)
    assert.equal((await f.signup()).status,201)
    assert.equal((await f.signup('ONE@EXAMPLE.COM')).status,409)
})

test('login errors are generic and logout invalidates the session',async t=>{
    const f=await fixture(t)
    await f.signup()
    const wrong=await f.call('/login',{email:'one@example.com',password:'wrong-password'})
    const absent=await f.call('/login',{email:'missing@example.com',password:'wrong-password'})
    assert.equal(wrong.status,401)
    assert.deepEqual(wrong.data,absent.data)
    const login=await f.call('/login',{email:'one@example.com',password})
    assert.equal(login.status,200)
    assert.equal((await f.call('/logout',{},login.cookie)).status,204)
    assert.equal((await f.call('/me',undefined,login.cookie)).data.user,null)
})

test('profile updates are owner-only and email changes require the current password',async t=>{
    const f=await fixture(t)
    const one=await f.signup()
    const two=await f.signup('two@example.com')
    assert.equal((await f.call('/me',{nickname:'침입'},'', 'PATCH')).status,401)
    assert.equal((await f.call('/me',{email:'new@example.com',nickname:'수정'},one.cookie,'PATCH')).status,401)
    const updated=await f.call('/me',{email:'new@example.com',nickname:'새 닉네임',currentPassword:password,userId:two.data.user.id},one.cookie,'PATCH')
    assert.equal(updated.status,200)
    assert.equal(updated.data.user.id,one.data.user.id)
    assert.equal(updated.data.user.email,'new@example.com')
    assert.equal((await f.call('/me',undefined,two.cookie)).data.user.email,'two@example.com')
    assert.equal((await f.call('/me',{email:'two@example.com',currentPassword:password},updated.cookie,'PATCH')).status,409)
})

test('password changes reject incorrect passwords, rotate sessions and invalidate previous logins',async t=>{
    const f=await fixture(t)
    const one=await f.signup()
    const second=await f.call('/login',{email:'one@example.com',password})
    assert.equal((await f.call('/password',{currentPassword:'incorrect',newPassword:password+'new'},one.cookie)).status,401)
    const changed=await f.call('/password',{currentPassword:password,newPassword:password+'new'},one.cookie)
    assert.equal(changed.status,200)
    assert.notEqual(changed.cookie,one.cookie)
    assert.equal((await f.call('/me',undefined,one.cookie)).data.user,null)
    assert.equal((await f.call('/me',undefined,second.cookie)).data.user,null)
    assert.equal((await f.call('/me',undefined,changed.cookie)).data.user.id,one.data.user.id)
    assert.equal((await f.call('/login',{email:'one@example.com',password})).status,401)
    assert.equal((await f.call('/login',{email:'one@example.com',password:password+'new'})).status,200)
})

test('account removal requires password confirmation and deletes only that account and its sessions',async t=>{
    const f=await fixture(t)
    const one=await f.signup()
    const two=await f.signup('two@example.com')
    assert.equal((await f.call('/me',{currentPassword:'incorrect',confirmation:'one@example.com'},one.cookie,'DELETE')).status,401)
    assert.equal((await f.call('/me',{currentPassword:password,confirmation:'different@example.com'},one.cookie,'DELETE')).status,400)
    assert.equal((await f.call('/me',{currentPassword:password,confirmation:'one@example.com'},one.cookie,'DELETE')).status,204)
    assert.equal((await f.call('/me',undefined,one.cookie)).data.user,null)
    assert.equal((await f.call('/me',undefined,two.cookie)).data.user.id,two.data.user.id)
    assert.equal(Number((await pool.query('SELECT count(*) AS n FROM app_users'))[0][0].n),1)
    assert.equal(Number((await pool.execute('SELECT count(*) AS n FROM app_sessions WHERE user_id=?',[one.data.user.id]))[0][0].n),0)
})

test('mutation requests reject foreign or missing origins and invalid session tokens',async t=>{
    const f=await fixture(t)
    const body={email:'one@example.com',nickname:'이름',password}
    assert.equal((await f.call('/register',body,'','POST','https://evil.example')).status,403)
    assert.equal((await f.call('/register',body,'','POST','')).status,403)
    assert.equal((await f.call('/me',undefined,'pocketbook_session=bogus')).data.user,null)
})

test('expired sessions are refused and authentication requests have an IP limit',async t=>{
    const f=await fixture(t,{limit:3})
    const one=await f.signup()
    f.advance(8*24*60*60*1000)
    assert.equal((await f.call('/me',undefined,one.cookie)).data.user,null)
    await f.call('/login',{email:'one@example.com',password:'wrong'})
    await f.call('/login',{email:'one@example.com',password:'wrong'})
    await f.call('/login',{email:'one@example.com',password:'wrong'})
    const limited=await f.call('/login',{email:'one@example.com',password:'wrong'})
    assert.equal(limited.status,429)
    assert.ok(Number(limited.headers.get('retry-after'))>0)
})

test('Account data survives opening a new connection pool',async()=>{
    await pool.execute('DELETE FROM app_users')
    const user=await createAccountStore({pool}).register({email:'persistent@example.com',nickname:'보존',password})
    const otherPool=postgres?postgres.openPool():mysql.createPool({...settings,database:schema,connectionLimit:2})
    try{assert.equal((await createAccountStore({pool:otherPool}).authenticate('persistent@example.com',password)).id,user.id)}
    finally{await otherPool.end()}
})

test('revoked sessions cannot finish a previously started identity mutation',async t=>{
    await pool.execute('DELETE FROM app_users')
    const store=createAccountStore({pool})
    const user=await store.register({email:'race@example.com',nickname:'원래',password})
    for(const kind of ['email','password','remove']){
        const token=await store.issueSession(user.id)
        const pending=kind==='email'?store.update(user.id,{email:'changed@example.com',currentPassword:password},token)
          :kind==='password'?store.changePassword(user.id,password,password+'new',token)
          :store.remove(user.id,password,'race@example.com',token)
        await store.logout(token)
        await assert.rejects(pending,error=>error.status===401)
        assert.equal((await store.authenticate('race@example.com',password)).id,user.id)
    }
})

test('an email change during password verification invalidates the old email login',async t=>{
    await pool.execute('DELETE FROM app_users')
    const store=createAccountStore({pool})
    const user=await store.register({email:'before@example.com',nickname:'이름',password})
    const security=require('../lib/account-security')
    const real=security.passwordMatches
    let release,entered
    const waiting=new Promise(resolve=>{entered=resolve})
    const gate=new Promise(resolve=>{release=resolve})
    t.mock.method(security,'passwordMatches',async(...args)=>{entered();await gate;return real(...args)})
    const pending=store.authenticate('before@example.com',password)
    await waiting
    await pool.execute('UPDATE app_users SET email=?,auth_version=auth_version+1 WHERE id=?',['after@example.com',user.id])
    release()
    await assert.rejects(pending,error=>error.status===401)
})
