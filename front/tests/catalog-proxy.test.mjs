import {test} from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const httpProxy=require('http-proxy')
const config=require('../vue.config.js')

test('leaving after uploading the body closes the upstream comparison through the dev proxy',async()=>{
    let entered,closed
    const ready=new Promise(resolve=>{entered=resolve}),cancelled=new Promise(resolve=>{closed=resolve})
    const backend=http.createServer((req,res)=>{req.resume();req.on('end',entered);res.on('close',closed)})
    await new Promise(resolve=>backend.listen(0,'127.0.0.1',resolve))
    const proxy=httpProxy.createProxyServer({target:`http://127.0.0.1:${backend.address().port}`})
    proxy.on('error',()=>{})
    if(config.devServer.proxy['/api'].onProxyReq)proxy.on('proxyReq',config.devServer.proxy['/api'].onProxyReq)
    const server=http.createServer((req,res)=>proxy.web(req,res))
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
    const request=http.request(`http://127.0.0.1:${server.address().port}/api/cards/catalog/match`,{method:'POST'})
    request.on('error',()=>{})
    request.end('uploaded image')
    let timer
    try{
        await ready;request.destroy()
        const stopped=await Promise.race([cancelled.then(()=>true),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),500)})])
        assert.equal(stopped,true,'proxy must cancel upstream after the complete body was sent')
    }finally{
        clearTimeout(timer);proxy.close();server.closeAllConnections();backend.closeAllConnections()
        await Promise.all([new Promise(resolve=>server.close(resolve)),new Promise(resolve=>backend.close(resolve))])
    }
})
