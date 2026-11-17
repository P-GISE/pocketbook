const express=require('express')
const {createHmac,randomBytes}=require('node:crypto')
const {getPool}=require('../lib/db')
const {createAccountStore,SESSION_MS}=require('../lib/account-store')
const COOKIE='pocketbook_session'

function createAccountRouter({store,collections,origins,now=Date.now,limit=30,secure=false}={}) {
    const router=express.Router(),allowed=new Set(origins),attempts=new Map(),bucketSecret=randomBytes(32)
    let globalBudget={count:0,until:0}
    const token=req=>/(?:^|;\s*)pocketbook_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1]
    if(collections)router.use('/collection',require('./personal-collections').createCollectionRouter({accounts:store,collections,origins,tokenForRequest:token}))
    router.use((req,res,next)=>{res.set('Cache-Control','no-store');next()})
    router.use(express.json({limit:'16kb',strict:true}))
    router.use((req,res,next)=>{
        if(req.method==='GET')return next()
        if(!allowed.has(req.headers.origin) || req.headers['x-pocketbook-request']!=='1')return res.status(403).json({error:'허용된 화면에서 다시 요청해주세요.'})
        if(!req.is('application/json') || !req.body || Array.isArray(req.body))return res.status(400).json({error:'올바른 요청이 아닙니다.'})
        // A reverse proxy may share its socket address across all visitors.
        // Scope authentication limits by email and signed-in mutations by session.
        const identity=/^\/(?:login|register)\/?$/i.test(req.path)
            ? (typeof req.body.email==='string'?req.body.email.trim().toLowerCase().slice(0,254):'invalid')
            : (token(req)||'anonymous')
        const time=now()
        if(globalBudget.until<=time)globalBudget={count:0,until:time+1000}
        if(globalBudget.count>=100)return res.status(429).set('Retry-After','1').json({error:'요청이 많습니다. 잠시 후 다시 시도해주세요.'})
        globalBudget.count++
        const peerKey='peer:'+createHmac('sha256',bucketSecret).update(req.socket.remoteAddress||'unknown').digest().readUInt32BE(0)%65536
        const peer=attempts.get(peerKey)
        if(peer && peer.until>time && peer.count>=20)return res.status(429).set('Retry-After','1').json({error:'요청이 많습니다. 잠시 후 다시 시도해주세요.'})
        attempts.set(peerKey,peer && peer.until>time?{count:peer.count+1,until:peer.until}:{count:1,until:time+1000})
        // shortcut: fixed buckets may share quotas; use shared storage before scaling replicas.
        const ip=createHmac('sha256',bucketSecret).update((req.socket.remoteAddress||'unknown')+':'+identity).digest().readUInt32BE(0)%65536
        const existing=attempts.get(ip)
        const entry=existing && existing.until>time?existing:{count:0,until:time+15*60*1000}
        entry.count++;attempts.set(ip,entry)
        if(entry.count>limit)return res.status(429).set('Retry-After',String(Math.max(1,Math.ceil((entry.until-time)/1000)))).json({error:'요청이 많습니다. 잠시 후 다시 시도해주세요.'})
        next()
    })
    const cookie=(res,value,age=SESSION_MS/1000)=>res.set('Set-Cookie',`${COOKIE}=${value}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=${age}${secure?'; Secure':''}`)
    const respond=fn=>async(req,res,next)=>{
        try {await fn(req,res)}catch(error){if(error.status)return res.status(error.status).json({error:error.message});next(error)}
    }
    const requireUser=async req=>{
        const user=await store.session(token(req))
        if(!user)throw Object.assign(Error('로그인이 필요합니다.'),{status:401})
        return user
    }
    router.get('/me',respond(async(req,res)=>res.json({user:await store.session(token(req))})))
    router.post('/register',respond(async(req,res)=>{
        const user=await store.register(req.body)
        await store.logout(token(req));cookie(res,'',0);res.status(201).json({user})
    }))
    router.post('/login',respond(async(req,res)=>{
        const result=await store.login(req.body.email,req.body.password,token(req))
        cookie(res,result.token);res.json({user:result.user})
    }))
    router.post('/logout',respond(async(req,res)=>{await store.logout(token(req));cookie(res,'',0);res.status(204).end()}))
    router.patch('/me',respond(async(req,res)=>{
        const user=await requireUser(req),result=await store.update(user.id,req.body,token(req))
        if(result.token)cookie(res,result.token)
        res.json({user:result.user})
    }))
    router.post('/password',respond(async(req,res)=>{
        const user=await requireUser(req),updated=await store.changePassword(user.id,req.body.currentPassword,req.body.newPassword,token(req))
        cookie(res,updated.token);res.json({user:updated.user})
    }))
    router.delete('/me',respond(async(req,res)=>{
        const user=await requireUser(req)
        await store.remove(user.id,req.body.currentPassword,req.body.confirmation,token(req))
        cookie(res,'',0);res.status(204).end()
    }))
    return router
}

function runtimeOptions(env=process.env) {
    if(env.NODE_ENV!=='production')return {origins:['http://localhost:8080','http://127.0.0.1:8080'],secure:false}
    let origin
    try { const parsed=new URL(env.ACCOUNT_ORIGIN);if(parsed.protocol!=='https:'||parsed.origin!==env.ACCOUNT_ORIGIN||parsed.username||parsed.password)throw Error();origin=parsed.origin }
    catch { throw Object.assign(Error('운영 계정 Origin 설정이 필요합니다.'),{status:503}) }
    return {origins:[origin],secure:true}
}
let accountRouter
function accounts(req,res,next) {
    try {
        if(!accountRouter)accountRouter=createAccountRouter({...runtimeOptions(),store:createAccountStore({pool:getPool()}),collections:require('../lib/personal-collections').createCollectionStore({pool:getPool()})})
        return accountRouter(req,res,next)
    } catch(error) {res.set('Cache-Control','no-store');next(error)}
}
module.exports={createAccountRouter,runtimeOptions,accounts}
