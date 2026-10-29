const {abortable,checkAbort}=require('./request-abort')

// Share one refresh; cancel its DB query when every waiting request has left.
module.exports=function descriptorCache(load,now=Date.now){
    let cached,expires=0,flight
    return async signal=>{
        checkAbort(signal)
        if(cached&&now()<expires)return cached
        if(!flight){
            const job={controller:new AbortController(),users:0,done:false}
            job.promise=load(job.controller.signal).then(rows=>{cached=rows;expires=now()+60000;return rows}).finally(()=>{job.done=true;if(flight===job)flight=null})
            flight=job
        }
        const job=flight
        job.users++
        try{return await abortable(job.promise,signal)}
        finally{
            job.users--
            if(!job.users&&!job.done){if(flight===job)flight=null;job.controller.abort()}
        }
    }
}
