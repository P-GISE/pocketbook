var express = require('express')
var logger = require('morgan')
var cardsRouter = require('./routes/cards')
var catalogRouter = require('./routes/catalog')

var app = express()

app.use(logger('dev'))
app.use(express.json({ limit: '3mb' }))

app.get(['/', '/api/health'], function (req, res) {
    res.json({ service: 'Pocketbook API', status: 'ok' })
})

app.use('/api/cards/catalog', catalogRouter)
app.use('/api/cards', cardsRouter)

app.use(function (req, res) {
    res.status(404).json({ error: '찾을 수 없는 API입니다.' })
})

app.use(function (error, req, res, next) {
    if (res.headersSent) return next(error)
    res.status(error.status || 500).json({ error: '요청을 처리하지 못했습니다.' })
})

module.exports = app
