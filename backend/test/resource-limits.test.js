const assert = require('node:assert/strict')
const { test } = require('node:test')
const { once } = require('node:events')
const app = require('../app')

test('upstream bodies are cancelled while receiving oversized image and search results', { timeout: 10000 }, async () => {
    const server = app.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const request = global.fetch
    const base = `http://127.0.0.1:${server.address().port}`
    let pulls = 0, cancelled = false
    try {
        global.fetch = async () => new Response(new ReadableStream({
            pull(controller) {
                pulls++
                if (pulls <= 5) controller.enqueue(new Uint8Array(1024 * 1024))
                else controller.close()
            },
            cancel() { cancelled = true }
        }), { headers: { 'content-type': 'image/png' } })
        const image = await request(base + '/api/cards/image?url=' + encodeURIComponent('https://tse1.mm.bing.net/th?id=synthetic'))
        assert.equal(image.status, 502)
        assert.equal(cancelled, true)
        assert.ok(pulls <= 5)
        global.fetch = async () => new Response('x'.repeat(2 * 1024 * 1024 + 1))
        const html = await request(base + '/api/cards/search?q=synthetic-card')
        assert.equal(html.status, 502)
    } finally {
        global.fetch = request
        await new Promise(resolve => server.close(resolve))
    }
})

test('parallel upstream work is capped rather than queued without a bound', { timeout: 10000 }, async () => {
    const server = app.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const request = global.fetch
    const base = `http://127.0.0.1:${server.address().port}`
    let started = 0
    const release = []
    const pending = []
    try {
        global.fetch = () => { started++; return new Promise(resolve => release.push(() => resolve(new Response('synthetic', { headers: { 'content-type': 'image/png' } })))) }
        for (let i = 0; i < 4; i++) pending.push(request(base + '/api/cards/image?url=' + encodeURIComponent('https://tse1.mm.bing.net/th?id=' + i)))
        while (started < 4) await new Promise(resolve => setTimeout(resolve, 5))
        const fifth = request(base + '/api/cards/image?url=' + encodeURIComponent('https://tse1.mm.bing.net/th?id=fifth'))
        pending.push(fifth)
        const response = await Promise.race([fifth, new Promise(resolve => setTimeout(() => resolve(null), 1000))])
        assert.ok(response, 'fifth request must be rejected promptly')
        assert.equal(response.status, 429)
        assert.equal(started, 4)
    } finally {
        for (const finish of release) finish()
        await Promise.allSettled(pending)
        global.fetch = request
        await new Promise(resolve => server.close(resolve))
    }
})
