import {test} from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import {createServer} from 'vite'
import {cancelProxyOnDisconnect} from '../scripts/proxy-cancellation.mjs'

test('leaving after uploading the body closes the upstream comparison through the dev proxy',async()=>{
    let entered,closed
    const ready=new Promise(resolve=>{entered=resolve}),cancelled=new Promise(resolve=>{closed=resolve})
    const backend=http.createServer((req,res)=>{req.resume();req.on('end',entered);res.on('close',closed)})
    await new Promise(resolve=>backend.listen(0,'127.0.0.1',resolve))
    const dev=await createServer({configFile:false,logLevel:'silent',server:{host:'127.0.0.1',port:0,proxy:{'/api':{
        target:`http://127.0.0.1:${backend.address().port}`,
        configure(proxy){proxy.on('proxyReq',cancelProxyOnDisconnect)}
    }}}})
    await dev.listen()
    const server=dev.httpServer
    const request=http.request(`http://127.0.0.1:${server.address().port}/api/cards/catalog/match`,{method:'POST'})
    request.on('error',()=>{})
    request.end('uploaded image')
    let timer
    try{
        await ready;request.destroy()
        const stopped=await Promise.race([cancelled.then(()=>true),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),500)})])
        assert.equal(stopped,true,'proxy must cancel upstream after the complete body was sent')
    }finally{
        clearTimeout(timer);server.closeAllConnections();backend.closeAllConnections()
        await Promise.all([dev.close(),new Promise(resolve=>backend.close(resolve))])
    }
})
