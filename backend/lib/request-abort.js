function checkAbort(signal){signal?.throwIfAborted()}
function abortable(promise,signal){
    if(!signal)return promise
    if(signal.aborted){Promise.resolve(promise).catch(()=>{});return Promise.reject(signal.reason)}
    return new Promise((resolve,reject)=>{
        const abort=()=>reject(signal.reason)
        signal.addEventListener('abort',abort,{once:true})
        Promise.resolve(promise).then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort))
    })
}
async function query(pool,sql,args,signal){
    checkAbort(signal)
    const connection=await pool.getConnection()
    let cancellation
    const abort=()=>{cancellation=cancelQuery(connection)}
    try{
        checkAbort(signal)
        signal?.addEventListener('abort',abort,{once:true})
        return await abortable(connection.query(sql,args),signal)
    }finally{
        signal?.removeEventListener('abort',abort)
        if(cancellation)await cancellation
        connection.release()
    }
}
async function cancelQuery(connection){
    // Disconnect alone does not interrupt server-side work (e.g. SELECT SLEEP).
    // Use a separate control connection so a saturated pool cannot block cancellation.
    let control
    try{
        if(connection.cancelQuery){
            await connection.cancelQuery()
        }else if(Number.isSafeInteger(connection.threadId)){
            const {mysql,options}=require('./db')
            control=await mysql.createConnection(options)
            await control.query(`KILL QUERY ${connection.threadId}`)
        }
    }catch{/* A completed/disconnected query may already have lost its thread. */}
    finally{connection.destroy();if(control)await control.end().catch(()=>{})}
}
module.exports={checkAbort,abortable,query}
