const express = require('express')
const fs = require('node:fs/promises')
const path = require('node:path')

module.exports = function staticAssets(directory) {
    const root = path.resolve(directory)
    function headers(encoding) {
        return function (res, filename, stat) {
            const original = encoding ? filename.slice(0, -3) : filename
            const relative = path.relative(root, original).split(path.sep).join('/')
            const pinned = /^assets\/[^/]+-[\w-]{8,}\.[\w.]+$/.test(relative) || /^vendor\/opencv-\d+\.\d+\.\d+\.js$/.test(relative)
            res.setHeader('Cache-Control', original.endsWith('.html') ? 'no-cache' : pinned ? 'public, max-age=31536000, immutable' : 'public, max-age=3600')
            if (encoding) {
                res.type(path.extname(original))
                res.setHeader('Content-Encoding', encoding)
                res.setHeader('ETag', `W/"${encoding}-${stat.size.toString(16)}-${stat.mtimeMs.toString(16)}"`)
            }
        }
    }
    const identity = express.static(root, { redirect: false, setHeaders: headers() })
    const compressed = {
        br: express.static(root, { redirect: false, setHeaders: headers('br') }),
        gzip: express.static(root, { redirect: false, setHeaders: headers('gzip') })
    }
    return async function (req, res, next) {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next()
        res.vary('Accept-Encoding')
        let pathname
        try { pathname = decodeURIComponent(req.path) } catch { return identity(req, res, next) }
        const filename = path.resolve(root, '.' + pathname)
        if (!filename.startsWith(root + path.sep) || pathname.includes('\\') || pathname.includes('\0') || pathname.split('/').includes('..')) return identity(req, res, next)
        try {
            if (!(await fs.stat(filename)).isFile()) return identity(req, res, next)
            const available = []
            if (!req.headers.range) {
                for (const [encoding, suffix] of [['br', '.br'], ['gzip', '.gz']]) {
                    try { if ((await fs.stat(filename + suffix)).isFile()) available.push(encoding) }
                    catch (error) { if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error }
                }
            }
            available.push('identity')
            const encoding = req.headers['accept-encoding'] ? req.acceptsEncodings(...available) : 'identity'
            if (!encoding) return res.status(406).end()
            if (encoding === 'identity') return identity(req, res, next)
            const url = req.url
            const query = url.indexOf('?')
            const suffix = encoding === 'br' ? '.br' : '.gz'
            req.url = query < 0 ? url + suffix : url.slice(0, query) + suffix + url.slice(query)
            compressed[encoding](req, res, error => {
                req.url = url
                next(error)
            })
        } catch (error) {
            if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return identity(req, res, next)
            next(error)
        }
    }
}
