const assert=require('node:assert/strict')
const {performance}=require('node:perf_hooks')
const fs=require('node:fs')
const {getPool,close,dialect}=require('../lib/db')
const {query}=require('../lib/request-abort')
const {closeOcr}=require('../lib/card-ocr')
const app=require('../app')

;(async()=>{
    const server=app.listen(0,'127.0.0.1')
    await new Promise(resolve=>server.on('listening',resolve))
    try{
        const referenceKey='tcgdex:en:base1-4'
        const [[reference]]=await getPool().query(`SELECT i.image_data FROM card_images i
            JOIN card_source_links l ON l.card_id=i.card_id JOIN data_sources s ON s.id=l.source_id
            WHERE s.code=? AND l.language_code=? AND l.external_card_id=?`,referenceKey.split(':'))
        assert.ok(reference,'Requires the imported English Base Set reference')
        const fallback=fs.readFileSync(require('node:path').join(__dirname,'../.catalog-qa/charizard-user.jpg'))
        for(const [mode,image]of [['ocr',reference.image_data],['fallbackCold',fallback],['fallbackWarm',fallback]]){
            const start=performance.now()
            const response=await fetch(`http://127.0.0.1:${server.address().port}/api/cards/catalog/match`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:'data:image/webp;base64,'+image.toString('base64')})})
            const result=await response.json()
            assert.equal(response.status,200)
            assert.ok(result.cards.length)
            if(mode==='ocr'){assert.equal(result.cards[0].id,referenceKey);assert.ok(result.recognition.indexedCards<1000)}
            console.log(JSON.stringify({mode,ms:Math.round(performance.now()-start),top:result.cards[0].id,compared:result.recognition.indexedCards}))
        }
        let threadId,started
        const ready=new Promise(resolve=>{started=resolve})
        const postgres=dialect==='postgres'
        const pool={async getConnection(){
            const connection=await getPool().getConnection()
            try{
                threadId=postgres?(await connection.query('SELECT pg_backend_pid() AS pid'))[0][0].pid:connection.threadId
                started()
                return connection
            }catch(error){connection.release();started();throw error}
        }}
        const controller=new AbortController()
        const pending=query(pool,postgres?'SELECT pg_sleep(10)':'SELECT SLEEP(10)',[],controller.signal)
        await ready
        const timer=setTimeout(()=>controller.abort(),100)
        try{await assert.rejects(pending,{name:'AbortError'})}finally{clearTimeout(timer)}
        if(postgres){
            const [[active]]=await getPool().query("SELECT count(*) AS count FROM pg_stat_activity WHERE pid=? AND state='active'",[threadId])
            assert.equal(active.count,0,'Cancelled SQL must stop on PostgreSQL')
        }else{
            const [processes]=await getPool().query('SHOW PROCESSLIST')
            assert.ok(!processes.some(p=>p.Id===threadId&&p.Command!=='Sleep'),'Cancelled SQL must stop on MySQL')
        }
        console.log(`Cancelled ${dialect} query stopped`)
    }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
})().catch(error=>{console.error(error.stack);process.exitCode=1}).finally(async()=>{await closeOcr();await close()})
