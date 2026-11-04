const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const http = require('node:http')
const zlib = require('node:zlib')
const crypto = require('node:crypto')
const express = require('express')
const staticAssets = require('../lib/static-assets')
const { compressAssets } = require('../../front/scripts/compress-assets.cjs')

async function fixture(t) {
    const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'pocketbook-assets-'))
    t.after(() => fs.rm(temporary, { recursive: true, force: true }))
    const root = path.join(temporary, 'public')
    await fs.mkdir(root)
    await fs.writeFile(path.join(temporary, 'outside.js'), 'outside-root-secret')
    await fs.writeFile(path.join(temporary, 'outside.js.br'), zlib.brotliCompressSync('outside-root-secret'))
    const body = Buffer.from('const card = "사진 도구 Japanese English";\n'.repeat(400))
    for (const name of ['assets/photo-AbCd1234.js', 'vendor/opencv-4.13.0.js', 'onnx/runtime.wasm', 'models/card.onnx', 'assets/unversioned.js', 'index.html']) {
        await fs.mkdir(path.dirname(path.join(root, name)), { recursive: true })
        await fs.writeFile(path.join(root, name), body)
    }
    const random = crypto.randomBytes(8192)
    await fs.writeFile(path.join(root, 'random.wasm'), random)
    await fs.writeFile(path.join(root, 'small.js'), 'ok')
    await compressAssets(root)
    const app = express()
    app.use(staticAssets(root))
    app.use((req, res) => res.status(404).send('missing'))
    const server = app.listen(0, '127.0.0.1')
    await new Promise(resolve => server.once('listening', resolve))
    t.after(() => new Promise(resolve => server.close(resolve)))
    function request(url, headers = {}, method = 'GET') {
        return new Promise((resolve, reject) => {
            const req = http.request({ hostname: '127.0.0.1', port: server.address().port, path: url, method, headers }, res => {
                const chunks = []
                res.on('data', chunk => chunks.push(chunk))
                res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }))
            })
            req.on('error', reject)
            req.end()
        })
    }
    return { root, body, random, request }
}

test('build compression preserves originals/SRI and HTTP representations decode to identical bytes', async t => {
    const { root, body, random, request } = await fixture(t)
    const original = await fs.readFile(path.join(root, 'assets/photo-AbCd1234.js'))
    assert.equal(crypto.createHash('sha384').update(original).digest('base64'), crypto.createHash('sha384').update(body).digest('base64'))
    for (const [encoding, decode] of [['br', zlib.brotliDecompressSync], ['gzip', zlib.gunzipSync]]) {
        for (const name of ['/assets/photo-AbCd1234.js?build=1', '/onnx/runtime.wasm', '/models/card.onnx']) {
            const res = await request(name, { 'Accept-Encoding': encoding })
            assert.equal(res.status, 200)
            assert.equal(res.headers['content-encoding'], encoding)
            assert.match(res.headers.vary, /Accept-Encoding/i)
            assert.deepEqual(decode(res.body), body)
            assert.ok(res.body.length < body.length)
        }
    }
    for (const name of ['random.wasm.br', 'random.wasm.gz', 'small.js.br', 'index.html.br']) {
        await assert.rejects(fs.access(path.join(root, name)), { code: 'ENOENT' })
    }
    assert.deepEqual((await request('/random.wasm', { 'Accept-Encoding': 'br,gzip' })).body, random)
})

test('encoding quality, absent support, fallback, and content types are respected', async t => {
    const { root, body, request } = await fixture(t)
    for (const [header, encoding] of [[undefined, undefined], ['identity', undefined], ['br;q=0,gzip;q=0', undefined], ['br;q=0,gzip', 'gzip'], ['br;q=.2,gzip;q=.8', 'gzip'], ['gzip;q=.2,identity;q=1', undefined], ['br,gzip', 'br'], ['*;q=1,br;q=0', 'gzip']]) {
        const res = await request('/assets/photo-AbCd1234.js', header ? { 'Accept-Encoding': header } : {})
        assert.equal(res.headers['content-encoding'], encoding, String(header))
        assert.match(res.headers['content-type'], /javascript/)
        if (!encoding) assert.deepEqual(res.body, body)
    }
    await fs.unlink(path.join(root, 'assets/photo-AbCd1234.js.br'))
    assert.equal((await request('/assets/photo-AbCd1234.js', { 'Accept-Encoding': 'br,gzip' })).headers['content-encoding'], 'gzip')
    const unacceptable = await request('/assets/photo-AbCd1234.js', { 'Accept-Encoding': 'br;q=0,gzip;q=0,identity;q=0' })
    assert.equal(unacceptable.status, 406)
    assert.equal(unacceptable.headers['content-encoding'], undefined)
})

test('cache policy distinguishes HTML, mutable models, and pinned static files', async t => {
    const { request } = await fixture(t)
    for (const name of ['/', '/index.html']) assert.equal((await request(name)).headers['cache-control'], 'no-cache')
    for (const name of ['/assets/photo-AbCd1234.js', '/vendor/opencv-4.13.0.js']) {
        assert.equal((await request(name, { 'Accept-Encoding': 'br' })).headers['cache-control'], 'public, max-age=31536000, immutable')
    }
    for (const name of ['/onnx/runtime.wasm', '/models/card.onnx', '/assets/unversioned.js']) {
        assert.equal((await request(name)).headers['cache-control'], 'public, max-age=3600')
    }
})

test('HEAD, representation ETags/304, identity ranges, and unsafe or missing paths remain correct', async t => {
    const { body, request } = await fixture(t)
    const url = '/assets/photo-AbCd1234.js'
    const br = await request(url, { 'Accept-Encoding': 'br' })
    const gzip = await request(url, { 'Accept-Encoding': 'gzip' })
    const identity = await request(url)
    assert.notEqual(br.headers.etag, gzip.headers.etag)
    assert.notEqual(br.headers.etag, identity.headers.etag)
    const head = await request(url, { 'Accept-Encoding': 'br' }, 'HEAD')
    assert.equal(head.status, 200)
    assert.equal(head.body.length, 0)
    assert.equal(head.headers['content-length'], br.headers['content-length'])
    assert.equal(head.headers.etag, br.headers.etag)
    const cached = await request(url, { 'Accept-Encoding': 'br', 'If-None-Match': br.headers.etag })
    assert.equal(cached.status, 304)
    assert.equal(cached.body.length, 0)
    assert.equal((await request(url, { 'Accept-Encoding': 'gzip', 'If-None-Match': br.headers.etag })).status, 200)
    const range = await request(url, { 'Accept-Encoding': 'br,gzip', Range: 'bytes=0-9' })
    assert.equal(range.status, 206)
    assert.equal(range.headers['content-encoding'], undefined)
    assert.deepEqual(range.body, body.subarray(0, 10))
    for (const name of ['/missing.js', '/%2e%2e/outside.js', '/%2e%2e%2foutside.js', '/..%5coutside.js', '/bad%00.js', '/bad%ZZ.js']) {
        const res = await request(name, { 'Accept-Encoding': 'br,gzip' })
        assert.ok(res.status >= 400, name)
        assert.equal(res.headers['content-encoding'], undefined, name)
    }
})
