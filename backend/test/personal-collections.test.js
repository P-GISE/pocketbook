const {test:nodeTest,before,after}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const crypto=require('node:crypto')
const mysql=require('mysql2/promise')
const express=require('express')
const {once}=require('node:events')
const {createAccountStore}=require('../lib/account-store')
const {createAccountRouter}=require('../routes/accounts')
const {createCollectionStore,validateCollection}=require('../lib/personal-collections')
const adminFile=process.env.POCKETBOOK_TEST_MYSQL_ADMIN||path.join(__dirname,'../../.tools/mysql-local/admin.json')
const postgresAdmin=process.env.POCKETBOOK_TEST_POSTGRES_ADMIN
const enabled=Boolean(postgresAdmin)||fs.existsSync(adminFile),integration=enabled?nodeTest:nodeTest.skip
let pool,admin,schema,created=false,postgres
before(async()=>{
    if(!enabled)return
    if(postgresAdmin){
        postgres=await require('./postgres-fixture').postgresFixture(postgresAdmin)
        pool=postgres.pool
        return
    }
    const settings=JSON.parse(fs.readFileSync(adminFile,'utf8'))
    admin=await mysql.createConnection(settings)
    schema='pocketbook_test_'+crypto.randomBytes(8).toString('hex')
    await admin.query('CREATE DATABASE `'+schema+'` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');created=true
    pool=mysql.createPool({...settings,database:schema,connectionLimit:5})
    for(const file of ['003-accounts.sql','004-personal-collections.sql','005-community.sql','006-grading-reviews.sql'])for(const sql of fs.readFileSync(path.join(__dirname,'../sql',file),'utf8').split(';').map(s=>s.trim()).filter(Boolean))await pool.query(sql)
})
after(async()=>{if(postgres)return postgres.close();if(pool)await pool.end();if(admin){if(created&&/^pocketbook_test_[a-f0-9]{16}$/.test(schema))await admin.query('DROP DATABASE `'+schema+'`');await admin.end()}})
const password='personal-collection-test-password'
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aRZkAAAAASUVORK5CYII='
function collection(name='내 카드'){
    return {version:2,cards:[{id:'card-one',name,image,originalImage:image,memo:'내 메모'}],binders:[{id:'binder-one',name:'내 바인더',cols:3,rows:3,spread:0,theme:{cover:'#bc8f94',page:'#fcfbf7',pattern:'plain',font:'sans'},pages:[['card-one',...Array(8).fill(null)],Array(9).fill(null)]}],activeBinderId:'binder-one',wishlist:[],trackedSets:[]}
}
async function fixture(t){
    await pool.execute('DELETE FROM app_users')
    const accounts=createAccountStore({pool}),collections=createCollectionStore({pool})
    const one=await accounts.register({email:'one@example.com',nickname:'하나',password})
    const two=await accounts.register({email:'two@example.com',nickname:'둘',password})
    const tokenOne=await accounts.issueSession(one.id),tokenTwo=await accounts.issueSession(two.id)
    const app=express();app.use('/api/auth',createAccountRouter({store:accounts,collections,origins:['http://localhost:8080']}))
    const server=app.listen(0,'127.0.0.1');await once(server,'listening')
    t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))})
    const base='http://127.0.0.1:'+server.address().port+'/api/auth/collection'
    const call=async(token,owner,body,extra='',origin='http://localhost:8080')=>{
        const response=await fetch(base+extra,{method:body===undefined?'GET':'PUT',headers:{'Content-Type':'application/json',Origin:origin,'X-Pocketbook-Request':'1','X-Pocketbook-Account':owner||'',cookie:token?'pocketbook_session='+token:''},body:body===undefined?undefined:JSON.stringify(body)})
        return {status:response.status,data:await response.json(),headers:response.headers}
    }
    return {accounts,collections,one,two,tokenOne,tokenTwo,call,app,origin:new URL(base).origin}
}
if(process.env.POCKETBOOK_TEST_CHROME==='1'){
    nodeTest('Chrome opens a database-backed saved card and requests the matching catalog price',async t=>{
        assert.ok(enabled,'disposable database required')
        const {checkCard}=require('../../tests/browser/catalog-image.cjs')
        const f=await fixture(t)
        const saved=collection('회귀 검사 카드')
        saved.cards[0].referenceImage='/api/cards/catalog/618/image#preview'
        const response=await f.call(f.tokenOne,f.one.id,{revision:0,collection:saved})
        assert.equal(response.status,200)
        const dist=path.resolve(__dirname,'../../front/dist')
        f.app.use(express.static(dist))
        f.app.get('/cards',(_req,res)=>res.sendFile(path.join(dist,'index.html')))
        // The session, collection API and saved card are real. Only the market
        // provider is replaced to keep the test independent of external prices.
        f.app.get('/api/cards/catalog/618/prices',(_req,res)=>res.json({prices:[]}))
        await checkCard(f.origin,f.tokenOne,saved.cards[0].name)
    })
}
nodeTest('collection validation rejects broken references, dangerous images and oversized documents',()=>{
    assert.doesNotThrow(()=>validateCollection(collection()))
    for(const invalid of ['\0','\uD800']){
        const malformed=collection()
        malformed.binders[0].theme.cover=invalid
        assert.throws(()=>validateCollection(malformed),{status:400})
    }
    const broken=collection();broken.binders[0].pages[0][0]='not-owned'
    assert.throws(()=>validateCollection(broken),error=>error.status===400)
    const bad=collection();bad.cards[0].image='javascript:alert(1)'
    assert.throws(()=>validateCollection(bad),error=>error.status===400)
    const large=collection();large.cards[0].image='data:image/png;base64,'+'A'.repeat(101*1024*1024)
    assert.throws(()=>validateCollection(large),error=>error.status===413)
    const duplicate=collection();duplicate.cards.push({...duplicate.cards[0]})
    assert.throws(()=>validateCollection(duplicate),error=>error.status===400)
    const marked=collection();marked.binders[0].bookmarks=[{page:2,label:'좋아하는 카드'}]
    assert.doesNotThrow(()=>validateCollection(marked))
    const bookmark=marked.binders[0].bookmarks[0]
    for(const color of ['rose','sage','sky','lavender','yellow']){
        bookmark.color=color
        assert.deepEqual(JSON.parse(validateCollection(marked)).binders[0].bookmarks,[bookmark])
    }
    for(const color of [null,'orange','constructor',123]){
        bookmark.color=color
        assert.throws(()=>validateCollection(marked),{status:400})
    }
    bookmark.color='sky'
    bookmark.extra=true
    assert.throws(()=>validateCollection(marked),{status:400})
    delete bookmark.extra
    marked.binders[0].bookmarks[0].page=3
    assert.throws(()=>validateCollection(marked),error=>error.status===400)
})
integration('personal cards, photos and binder placements persist only for the authenticated owner',async t=>{
    const f=await fixture(t)
    assert.deepEqual((await f.call(f.tokenOne,f.one.id)).data,{ownerId:f.one.id,revision:0,collection:null})
    const saved=await f.call(f.tokenOne,f.one.id,{revision:0,collection:collection('하나 카드'),userId:f.two.id})
    assert.equal(saved.status,200);assert.equal(saved.data.revision,1)
    const read=await f.call(f.tokenOne,f.one.id)
    assert.deepEqual(read.data.collection,collection('하나 카드'))
    assert.match(read.headers.get('cache-control'),/no-store/)
    assert.equal((await f.call(f.tokenTwo,f.two.id)).data.collection,null)
    assert.equal((await f.call(f.tokenTwo,f.two.id,undefined,'?userId='+f.one.id)).data.collection,null)
    assert.equal((await f.call(f.tokenTwo,f.one.id)).status,409)
    assert.equal((await f.call(f.tokenTwo,f.one.id,{revision:1,collection:collection('침입')})).status,409)
    assert.equal((await f.call(f.tokenOne,f.one.id)).data.collection.cards[0].name,'하나 카드')
})
integration('anonymous, revoked and foreign-origin requests cannot read or overwrite collections',async t=>{
    const f=await fixture(t)
    assert.equal((await f.call('',f.one.id)).status,401)
    assert.equal((await f.call(f.tokenOne,f.one.id,{revision:0,collection:collection()},'','https://foreign.example')).status,403)
    await f.accounts.logout(f.tokenOne)
    assert.equal((await f.call(f.tokenOne,f.one.id)).status,401)
    await assert.rejects(f.collections.write(f.one.id,f.tokenOne,0,collection()),error=>error.status===401)
})
integration('concurrent revisions reject stale writes and preserve the committed photo collection',async t=>{
    const f=await fixture(t)
    const writes=['first','second'].map(name=>({revision:0,collection:collection(name)}))
    const save=body=>f.call(f.tokenOne,f.one.id,body)
    const results=await Promise.all(writes.map(save))
    const busy=results.findIndex(r=>r.status===503)
    if(busy!==-1){
        assert.equal(results[busy].headers.get('retry-after'),'1')
        assert.equal(results[1-busy].status,200)
        await new Promise(resolve=>setTimeout(resolve,1000))
        results[busy]=await save(writes[busy])
    }
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
    const winner=results.findIndex(r=>r.status===200)===0?'first':'second'
    const read=await f.call(f.tokenOne,f.one.id)
    assert.equal(read.data.collection.cards[0].name,winner)
    assert.equal(read.data.collection.cards[0].image,image)
    assert.equal((await f.call(f.tokenOne,f.one.id,{revision:0,collection:collection('stale')})).status,409)
    assert.equal((await f.call(f.tokenOne,f.one.id,{revision:1,collection:collection('updated')})).data.revision,2)
    assert.equal((await f.call(f.tokenOne,f.one.id)).data.collection.cards[0].name,'updated')
})
integration('account deletion cascades only its own collection',async t=>{
    const f=await fixture(t)
    await f.collections.write(f.one.id,f.tokenOne,0,collection('one'))
    await f.collections.write(f.two.id,f.tokenTwo,0,collection('two'))
    await f.accounts.remove(f.one.id,password,f.one.email,f.tokenOne)
    const [rows]=await pool.query('SELECT user_id FROM user_collections')
    assert.deepEqual(rows.map(r=>r.user_id),[f.two.id])
    assert.equal((await f.call(f.tokenTwo,f.two.id)).data.collection.cards[0].name,'two')
})
