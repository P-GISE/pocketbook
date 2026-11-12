const {setTimeout: delay}=require('node:timers/promises')
const {dialect}=require('./db')
const postgres=dialect==='postgres'
const now=postgres?'CURRENT_TIMESTAMP':'UTC_TIMESTAMP()'
const returningId=postgres?' RETURNING id':''
const officialTotal=postgres?"l.raw_payload #> '{set,cardCount,official}'":"JSON_EXTRACT(l.raw_payload,'$.set.cardCount.official')"

function upsert(keys,columns){
    const assignments=columns.map(column=>column+'='+(postgres?'EXCLUDED.'+column:'VALUES('+column+')'))
    return (postgres?' ON CONFLICT ('+keys.join(',')+') DO UPDATE SET ':' ON DUPLICATE KEY UPDATE ')+assignments.join(',')
}

async function acquireCatalogLock(connection,seconds,name='cardbook-catalog-sync'){
    if(!postgres){
        const [[row]]=await connection.execute('SELECT GET_LOCK(?,?) AS acquired',[name,seconds])
        return Number(row.acquired)===1
    }
    const deadline=performance.now()+seconds*1000
    do{
        const [[row]]=await connection.query('SELECT pg_try_advisory_lock(hashtext(?)::bigint) AS acquired',[name])
        if(row.acquired)return true
        const remaining=deadline-performance.now()
        if(remaining<=0)return false
        await delay(Math.min(remaining,50))
    }while(performance.now()<deadline)
    return false
}

function releaseCatalogLock(connection,name='cardbook-catalog-sync'){
    return connection.execute(postgres
        ?'SELECT pg_advisory_unlock(hashtext(?)::bigint)'
        :'SELECT RELEASE_LOCK(?)',[name])
}

module.exports={postgres,now,returningId,officialTotal,upsert,acquireCatalogLock,releaseCatalogLock}
