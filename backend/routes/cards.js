// Pocketbook 검색 전용 라우터. 기존 /api/image 생성·수정 API와 분리합니다.
var express = require('express')
var router = express.Router()
var search = require('../lib/card-search')
var upstream = require('../lib/upstream')

router.get('/search', async function (req, res) {
    var query = typeof req.query.q === 'string' ? req.query.q.trim() : ''
    if (query.length < 2 || query.length > 180) {
        return res.status(400).json({ error: '검색어를 2~180자로 입력하세요.' })
    }
    try {
        var results = await upstream.forResponse(res, signal => search.findImages(query, signal))
        res.set('Cache-Control', 'no-store').json({
            results: results,
            provider: 'Bing 이미지 검색',
            message: results.length
                ? '같은 카드인지 직접 확인하세요.'
                : '검색 후보를 찾지 못했습니다. 검색어를 바꿔보세요.'
        })
    } catch (error) {
        if (res.destroyed) return
        if (error.status === 429) res.set('Retry-After', '1')
        res.status(error.status === 429 ? 429 : 502).json({
            error: '웹 이미지 검색에 연결하지 못했습니다. 잠시 후 다시 시도하세요.'
        })
    }
})

router.get('/image', async function (req, res) {
    var url
    try {
        url = new URL(req.query.url)
        if (
            url.protocol !== 'https:' ||
            !/^ts(e)?[1-4]\.mm\.bing\.net$/.test(url.hostname) ||
            url.port ||
            url.username ||
            url.password ||
            url.pathname !== '/th'
        )
            throw Error()
    } catch (error) {
        return res.status(400).json({ error: '지원하지 않는 이미지 주소입니다.' })
    }
    try {
        var image = await upstream.forResponse(res, signal => upstream.fetchBounded(url.href, {
            timeoutMs: 10000, maxBytes: 3 * 1024 * 1024,
            contentType: /^image\/(jpeg|png|webp)(?:;|$)/i, signal: signal
        }))
        res.set({
            'Content-Type': image.type,
            'Cache-Control': 'private, max-age=3600',
            'X-Content-Type-Options': 'nosniff'
        }).send(image.bytes)
    } catch (error) {
        if (res.destroyed) return
        if (error.status === 429) res.set('Retry-After', '1')
        res.status(error.status === 429 ? 429 : 502).json({ error: '후보 이미지를 불러오지 못했습니다.' })
    }
})

module.exports = router
