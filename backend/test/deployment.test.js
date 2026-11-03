const assert = require('node:assert/strict')
const { test } = require('node:test')
const fs = require('node:fs/promises')
const path = require('node:path')
const { once } = require('node:events')

process.env.NODE_ENV = 'production'
const app = require('../app')

test('production serves Vue history routes and keeps API failures JSON', async () => {
    const server = app.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const base = `http://127.0.0.1:${server.address().port}`
    try {
        for (const route of ['/', '/cards']) {
            const response = await fetch(base + route, { redirect: 'manual' })
            assert.equal(response.status, 200)
            assert.match(response.headers.get('content-type'), /text\/html/)
            assert.match(await response.text(), /id="app"/)
        }
        const health = await fetch(base + '/api/health')
        assert.equal(health.status, 200)
        assert.equal((await health.json()).status, 'ok')
        for (const route of ['/api/unknown', '/api', '/missing.js']) {
            const response = await fetch(base + route)
            assert.equal(response.status, 404)
            assert.match(response.headers.get('content-type'), /application\/json/)
        }
        const index = await (await fetch(base)).text()
        assert.match(index, /<script[^>]+type="module"/)
        assert.doesNotMatch(index, /<%=|htmlWebpackPlugin/)
        const script = index.match(/src="([^"]+\.js)"/)[1]
        const scriptResponse = await fetch(base + script)
        assert.equal(scriptResponse.status, 200)
        assert.match(scriptResponse.headers.get('content-type'), /javascript/)
        const entry = await scriptResponse.text()
        const chunks = new Set([...entry.matchAll(/\bimport\s*\(["'`]([^"'`]+\.js)["'`]/g)].map(match => match[1]))
        assert.ok(chunks.size >= 2, 'font and image analysis remain lazy-loadable')
        for (const chunk of chunks) {
            const response = await fetch(new URL(chunk, base + script))
            assert.equal(response.status, 200)
            assert.match(response.headers.get('content-type'), /javascript/)
            assert.ok((await response.arrayBuffer()).byteLength > 0)
        }
        const styles = [...index.matchAll(/href="([^"]+\.css)"/g)].map(match => match[1])
        assert.ok(styles.length > 0)
        for (const style of styles) {
            const response = await fetch(base + style)
            assert.equal(response.status, 200)
            assert.match(response.headers.get('content-type'), /text\/css/)
            assert.ok((await response.arrayBuffer()).byteLength > 0)
        }
        const reference = await fetch(base + '/cards/reference.png')
        assert.equal(reference.status, 200)
        assert.ok((await reference.arrayBuffer()).byteLength > 0)
        const vision = require('../../front/src/lib/vision-assets.json').opencv
        const opencv = await fetch(base + vision.src)
        assert.equal(opencv.status, 200)
        const hash = require('node:crypto').createHash('sha384').update(Buffer.from(await opencv.arrayBuffer())).digest('base64')
        assert.equal('sha384-' + hash, vision.integrity)
    } finally {
        await new Promise(resolve => server.close(resolve))
    }
})

test('image proxy rejects arbitrary targets without outbound requests', async () => {
    const server = app.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const base = `http://127.0.0.1:${server.address().port}`
    const request = global.fetch
    let outbound = 0
    global.fetch = async () => { outbound++; throw Error('No external calls in test') }
    try {
        for (const url of [
            'http://127.0.0.1/th', 'https://example.com/th',
            'https://tse1.mm.bing.net.evil.invalid/th', 'https://tse1.mm.bing.net:8443/th',
            'https://user:pass@tse1.mm.bing.net/th', 'https://tse1.mm.bing.net/other'
        ]) {
            const response = await request(base + '/api/cards/image?url=' + encodeURIComponent(url))
            assert.equal(response.status, 400)
        }
        assert.equal(outbound, 0)
        const badQuery = await request(base + '/api/cards/search?q=x')
        assert.equal(badQuery.status, 400)
        assert.equal(outbound, 0)
        global.fetch = async (url, options) => {
            outbound++
            assert.equal(new URL(url).hostname, 'tse1.mm.bing.net')
            assert.equal(options.redirect, 'error')
            return new Response('synthetic image', { headers: { 'content-type': 'image/png' } })
        }
        const response = await request(base + '/api/cards/image?url=' + encodeURIComponent('https://tse1.mm.bing.net/th?id=test'))
        assert.equal(response.status, 200)
        assert.equal(await response.text(), 'synthetic image')
        assert.equal(outbound, 1)
        global.fetch = async url => {
            outbound++
            assert.equal(new URL(url).hostname, 'www.bing.com')
            assert.equal(new URL(url).searchParams.get('q'), 'synthetic card')
            const item = JSON.stringify({
                murl: 'https://example.com/card.png', purl: 'https://example.com/card',
                turl: 'https://tse1.mm.bing.net/th?id=test', t: 'Synthetic card'
            }).replace(/"/g, '&quot;')
            return new Response(`<a m="${item}"></a>`)
        }
        const search = await request(base + '/api/cards/search?q=synthetic%20card')
        assert.equal(search.status, 200)
        const results = (await search.json()).results
        assert.equal(results.length, 1)
        assert.match(results[0].thumb, /^\/api\/cards\/image\?url=/)
        assert.equal(outbound, 2)
    } finally {
        global.fetch = request
        await new Promise(resolve => server.close(resolve))
    }
})

test('existing collection survives module reload without migration or overwrite', async () => {
    const source = await fs.readFile(path.join(__dirname, '../../front/src/lib/pocketbook.js'), 'utf8')
    const record = JSON.stringify({
        cards: [{ id: 'synthetic-card', name: 'Synthetic' }],
        binders: [{ id: 'synthetic-binder', cols: 3, rows: 3, pages: [['synthetic-card']] }],
        activeBinderId: 'synthetic-binder'
    })
    global.localStorage = { getItem(key) { assert.equal(key, 'pocketbook-v1'); return record } }
    try {
        for (const version of ['before', 'after']) {
            const library = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64') + '#' + version)
            const collection = library.readCollection()
            assert.equal(collection.cards[0].id, 'synthetic-card')
            assert.equal(collection.binders[0].pages[0][0], 'synthetic-card')
            assert.equal(collection.activeBinderId, 'synthetic-binder')
        }
    } finally {
        delete global.localStorage
    }
})

test('legacy single-binder data keeps card identity and placement through a save/reload', async () => {
    const source = await fs.readFile(path.join(__dirname, '../../front/src/lib/pocketbook.js'), 'utf8')
    const card = { id: 'legacy-synthetic', name: '합성 보존 카드', person: 'Synthetic', memo: '보존 확인', image: 'data:image/png;base64,c3ludGhldGlj' }
    let stored = JSON.stringify({ cards: [card], cols: 2, rows: 2, pages: [['legacy-synthetic']] })
    global.localStorage = {
        getItem(key) { assert.equal(key, 'pocketbook-v1'); return stored },
        setItem(key, value) { assert.equal(key, 'pocketbook-v1'); stored = value }
    }
    try {
        const url = 'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
        const original = await import(url + '#legacy-before-save')
        const collection = original.readCollection()
        assert.deepEqual(collection.cards, [card])
        assert.equal(collection.binders[0].pages[0][0], card.id)
        localStorage.setItem(original.STORAGE_KEY, JSON.stringify({ version: 2, ...collection }))
        const reloaded = (await import(url + '#legacy-after-save')).readCollection()
        assert.deepEqual(reloaded.cards, [card])
        assert.equal(reloaded.binders[0].id, collection.binders[0].id)
        assert.equal(reloaded.activeBinderId, collection.activeBinderId)
        assert.equal(reloaded.binders[0].pages[0][0], card.id)
    } finally { delete global.localStorage }
})

test('startup allows high-latency dual-stack API connections without disabling family selection',()=>{
    const net=require('node:net')
    assert.equal(net.getDefaultAutoSelectFamilyAttemptTimeout(),1000)
    assert.equal(net.getDefaultAutoSelectFamily(),true)
})
