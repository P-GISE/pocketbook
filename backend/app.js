// Cross-region API handshakes can exceed Node's 250ms address-family attempt window.
require('node:net').setDefaultAutoSelectFamilyAttemptTimeout(1000)

var express = require('express')
var logger = require('morgan')
var path = require('path')
var fs = require('fs')
var cardsRouter = require('./routes/cards')
var apiRateLimit = require('./lib/api-rate-limit')
var catalogRouter = require('./routes/catalog')
var staticAssets = require('./lib/static-assets')

var app = express()

logger.token('safe-path', req => req.path)
app.use(logger(':method :safe-path :status :response-time ms - :res[content-length]', { skip: req => /^\/(?:api\/auth\/community\/shared|shared)(?:\/|%2f)/i.test(req.originalUrl) }))
app.use('/api/auth', require('./routes/accounts').accounts)
app.use(express.json({ limit: '3mb' }))

app.get('/api/health', function (req, res) {
    res.json({ service: 'Pocketbook API', status: 'ok' })
})

app.use('/api/cards', apiRateLimit())
app.use('/api/cards/catalog', catalogRouter)
app.use('/api/cards', cardsRouter)

if (process.env.NODE_ENV === 'production') {
    var publicDir = path.join(__dirname, '../front/dist')
    fs.accessSync(path.join(publicDir, 'index.html'))
    app.use(staticAssets(publicDir))
    app.get(['/', '/cards', '/catalog', '/login', '/signup', '/mypage', '/shared/:token', '/conversations', '/conversations/:id'], function (req, res) {
        res.sendFile(path.join(publicDir, 'index.html'), { headers: { 'Cache-Control': 'no-cache', 'Referrer-Policy': 'no-referrer' } })
    })
} else {
    app.get('/', function (req, res) {
        res.json({ service: 'Pocketbook API', status: 'ok' })
    })
}

app.use(function (req, res) {
    res.status(404).json({ error: '찾을 수 없는 API입니다.' })
})

app.use(function (error, req, res, next) {
    if (res.headersSent) return next(error)
    res.status(error.status || 500).json({ error: '요청을 처리하지 못했습니다.' })
})

module.exports = app
