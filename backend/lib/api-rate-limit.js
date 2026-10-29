var net = require('node:net')

function createRateLimit(options = {}) {
    var now = options.now || Date.now
    var proxies = new Set((options.trustedProxyAddresses || process.env.POCKETBOOK_TRUSTED_PROXY_ADDRESSES || '').split(',').map(s => s.trim()).filter(Boolean))
    var clients = new Map()
    var global = { count: 0, until: 0 }
    return function (req, res, next) {
        var time = now()
        var peer = (req.socket.remoteAddress || 'unknown').replace(/^::ffff:/, '')
        var forwarded = req.headers['cf-connecting-ip']
        var client = proxies.has(peer) && typeof forwarded === 'string' && net.isIP(forwarded) ? forwarded : peer
        if (global.until <= time) global = { count: 0, until: time + 60_000 }
        global.count++
        var entry = clients.get(client)
        if (!entry || entry.until <= time) {
            if (clients.size >= 4096) for (var [key, value] of clients) if (value.until <= time) clients.delete(key)
            if (clients.size >= 4096 && !clients.has(client)) return reject(res, 60)
            entry = { count: 0, until: time + 60_000 }
            clients.set(client, entry)
        }
        entry.count++
        if (global.count > 300 || entry.count > 60) {
            var until = Math.max(global.count > 300 ? global.until : 0, entry.count > 60 ? entry.until : 0)
            return reject(res, Math.ceil((until - time) / 1000))
        }
        next()
    }
}

function reject(res, seconds) {
    res.set('Retry-After', String(Math.max(1, seconds))).status(429).json({ error: '요청이 많습니다. 잠시 후 다시 시도해 주세요.' })
}

module.exports = createRateLimit
