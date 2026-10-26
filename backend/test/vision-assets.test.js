const assert = require('node:assert/strict')
const { test } = require('node:test')
const fs = require('node:fs/promises')
const path = require('node:path')

test('vision scripts require pinned integrity before adding executable script elements', async () => {
    const source = await fs.readFile(path.join(__dirname, '../../front/src/lib/vision-loader.js'), 'utf8')
    const loader = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))
    const assets = require('../../front/src/lib/vision-assets.json')
    let ready = false
    global.document = {
        querySelector() { return null },
        createElement() { return { addEventListener() {}, remove() {} } },
        head: { append(script) {
            assert.equal(script.src, assets.opencv.src)
            assert.equal(script.integrity, assets.opencv.integrity)
            assert.equal(script.crossOrigin, 'anonymous')
            ready = true
        } }
    }
    try {
        await loader.loadScript(assets.opencv, () => ready)
        assert.equal(assets.opencv.source, 'https://docs.opencv.org/4.13.0/opencv.js')
        assert.match(assets.opencv.src, /^\/vendor\/opencv-4\.13\.0\.js$/)
        global.document.querySelector = () => ({ integrity: 'wrong', crossOrigin: 'anonymous' })
        await assert.rejects(loader.loadScript(assets.mobilenet, () => false), /무결성/)
        await assert.rejects(loader.loadScript({ src: 'https://example.invalid/unpinned.js' }, () => false), /무결성/)
    } finally { delete global.document }
})
