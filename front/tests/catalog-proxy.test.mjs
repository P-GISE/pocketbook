import {test} from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import {createServer} from 'vite'
import config from '../vite.config.mjs'

test('leaving after uploading the body closes the upstream comparison through the Vite dev proxy',async()=>{
    let entered,closed
    const ready=new Promise(resolve=>{entered=resolve}),cancelled=new Promise(resolve=>{closed=resolve})
    const backend=http.createServer((req,res)=>{req.resume();req.on('end',entered);res.on('close',closed)})
    await new Promise(resolve=>backend.listen(0,'127.0.0.1',resolve))
    const server=await createServer({...config,configFile:false,server:{...config.server,port:0,proxy:{'/api':{...config.server.proxy['/api'],target:`http://127.0.0.1:${backend.address().port}`}}}})
    await server.listen()
    const request=http.request(`http://127.0.0.1:${server.httpServer.address().port}/api/cards/catalog/match`,{method:'POST'})
    request.on('error',()=>{})
    request.end('uploaded image')
    let timer
    try{
        await ready;request.destroy()
        const stopped=await Promise.race([cancelled.then(()=>true),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),500)})])
        assert.equal(stopped,true,'proxy must cancel upstream after the complete body was sent')
    }finally{
        clearTimeout(timer);server.httpServer.closeAllConnections();backend.closeAllConnections()
        await Promise.all([server.close(),new Promise(resolve=>backend.close(resolve))])
    }
})
