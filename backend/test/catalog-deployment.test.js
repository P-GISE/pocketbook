const assert = require('node:assert/strict')
const { test } = require('node:test')
const { once } = require('node:events')

process.env.NODE_ENV = 'production'
delete process.env.DB_HOST
const app = require('../app')

test('catalog history route is served and an unconfigured database fails without breaking the site', async () => {
    const server = app.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const base = `http://127.0.0.1:${server.address().port}`
    try {
        const page = await fetch(base + '/catalog')
        assert.equal(page.status, 200)
        assert.match(page.headers.get('content-type'), /text\/html/)
        const status = await fetch(base + '/api/cards/catalog/status')
        assert.equal(status.status, 503)
        assert.match(status.headers.get('content-type'), /application\/json/)
        const invalidImage = await fetch(base + '/api/cards/catalog/match', {
            method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}'
        })
        assert.equal(invalidImage.status, 400)
        assert.equal((await fetch(base + '/api/health')).status, 200)
    } finally { await new Promise(resolve => server.close(resolve)) }
})
