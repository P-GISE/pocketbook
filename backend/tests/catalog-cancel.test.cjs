const {test}=require('node:test')
const assert=require('node:assert/strict')
const http=require('node:http')
const express=require('express')
const sharp=require('sharp')

test('disconnecting after the image upload aborts the recognition signal',async()=>{
    const recognition=require('../lib/photo-catalog'),original=recognition.matchRemotePhoto
    let entered,cancelled
    const ready=new Promise(resolve=>{entered=resolve}),stopped=new Promise(resolve=>{cancelled=resolve})
    recognition.matchRemotePhoto=async(buffer,{signal})=>{
        entered()
        return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>{cancelled();reject(signal.reason)},{once:true}))
    }
    delete require.cache[require.resolve('../routes/catalog')]
    const router=require('../routes/catalog')
    recognition.matchRemotePhoto=original
    const app=express();app.use(express.json());app.use('/api/cards/catalog',router)
    const server=app.listen(0,'127.0.0.1')
    await new Promise(resolve=>server.on('listening',resolve))
    const image=await sharp({create:{width:64,height:90,channels:3,background:'white'}}).png().toBuffer()
    const request=http.request(`http://127.0.0.1:${server.address().port}/api/cards/catalog/match`,{method:'POST',headers:{'Content-Type':'application/json'}})
    request.on('error',()=>{})
    request.end(JSON.stringify({image:'data:image/png;base64,'+image.toString('base64')}))
    let timer
    try{
        await ready;request.destroy()
        const aborted=await Promise.race([stopped.then(()=>true),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),500)})])
        assert.equal(aborted,true)
    }finally{clearTimeout(timer);server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
})
