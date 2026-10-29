const fs = require('node:fs/promises')
const path = require('node:path')
const { createHash } = require('node:crypto')
const asset = require('../src/lib/vision-assets.json').opencv
const destination = path.join(__dirname, '../public', asset.src)
const integrity = bytes => 'sha384-' + createHash('sha384').update(bytes).digest('base64')

async function prepare() {
    try { if (integrity(await fs.readFile(destination)) === asset.integrity) return }
    catch (error) { if (error.code !== 'ENOENT') throw error }
    const response = await fetch(asset.source, { redirect: 'error', signal: AbortSignal.timeout(30000) })
    if (!response.ok) throw Error('Pinned OpenCV download failed')
    const chunks = []
    let size = 0
    for await (const chunk of response.body) {
        size += chunk.byteLength
        if (size > 12 * 1024 * 1024) throw Error('Pinned OpenCV download exceeds limit')
        chunks.push(chunk)
    }
    const bytes = Buffer.concat(chunks, size)
    if (integrity(bytes) !== asset.integrity) throw Error('Pinned OpenCV integrity mismatch; review the upstream artifact before changing its pin')
    await fs.mkdir(path.dirname(destination), { recursive: true })
    await fs.writeFile(destination, bytes)
}

prepare().catch(error => { console.error(error.message); process.exitCode = 1 })
