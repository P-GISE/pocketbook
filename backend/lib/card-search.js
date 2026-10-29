function decodeEntities(text) {
    return text
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
}

function parseImages(html) {
    var results = [],
        seen = new Set()
    for (var match of html.matchAll(/\bm="([^"\n]+)"/g)) {
        try {
            var item = JSON.parse(decodeEntities(match[1]))
            if (!item.murl || !item.purl || !item.turl || seen.has(item.murl)) continue
            var thumb = new URL(item.turl),
                source = new URL(item.purl),
                original = new URL(item.murl)
            if (
                thumb.protocol !== 'https:' ||
                !/^ts(e)?[1-4]\.mm\.bing\.net$/.test(thumb.hostname) ||
                !['http:', 'https:'].includes(source.protocol) ||
                !['http:', 'https:'].includes(original.protocol)
            )
                continue
            seen.add(item.murl)
            results.push({
                title: String(item.t || item.desc || '이미지 검색 후보').slice(0, 180),
                source: source.href,
                original: original.href,
                thumb: '/api/cards/image?url=' + encodeURIComponent(thumb.href)
            })
            if (results.length === 16) break
        } catch (error) {
            /* 정상 메타데이터가 아닌 항목은 건너뜁니다. */
        }
    }
    return results
}

async function findImages(query, signal) {
    var response = await require('./upstream').fetchBounded(
        'https://www.bing.com/images/search?' + new URLSearchParams({ q: query, form: 'HDRSC3' }),
        {
            headers: {
                'User-Agent': 'Mozilla/5.0 Pocketbook/1.0',
                'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8'
            },
            timeoutMs: 15000,
            maxBytes: 2 * 1024 * 1024,
            signal: signal
        }
    )
    return parseImages(response.bytes.toString('utf8'))
}

module.exports = { findImages: findImages, parseImages: parseImages }
