var active = 0
var MAX_CONCURRENT = 4

async function fetchBounded(url, options) {
    if (active >= MAX_CONCURRENT) {
        var busy = Error('Upstream capacity reached')
        busy.status = 429
        throw busy
    }
    active++
    var controller = new AbortController()
    var timer = setTimeout(() => controller.abort(), options.timeoutMs)
    var abort = () => controller.abort()
    var response, reader, complete = false
    if (options.signal) {
        if (options.signal.aborted) controller.abort()
        options.signal.addEventListener('abort', abort, { once: true })
    }
    try {
        response = await fetch(url, { method: options.method, body: options.body, headers: options.headers, redirect: 'error', signal: controller.signal })
        var type = response.headers.get('content-type') || ''
        var length = response.headers.get('content-length')
        if (!response.ok) throw Object.assign(Error('Invalid upstream response'),{upstreamStatus:response.status})
        if (options.contentType && !options.contentType.test(type)) throw Error('Invalid upstream response')
        if (length && /^\d+$/.test(length) && Number(length) > options.maxBytes) throw Error('Upstream body too large')
        if (!response.body) throw Error('Missing upstream body')
        reader = response.body.getReader()
        var chunks = [], size = 0
        while (true) {
            var next = await reader.read()
            if (next.done) { complete = true; break }
            size += next.value.byteLength
            if (size > options.maxBytes) throw Error('Upstream body too large')
            chunks.push(next.value)
        }
        return { bytes: Buffer.concat(chunks, size), type: type }
    } finally {
        controller.abort()
        clearTimeout(timer)
        if (options.signal) options.signal.removeEventListener('abort', abort)
        if (!complete) {
            if (reader) reader.cancel().catch(() => {})
            else if (response && response.body) response.body.cancel().catch(() => {})
        }
        if (reader) reader.releaseLock()
        active--
    }
}

async function forResponse(res, operation) {
    var controller = new AbortController()
    var abort = () => controller.abort()
    res.once('close', abort)
    try { return await operation(controller.signal) }
    finally { res.removeListener('close', abort) }
}

module.exports = { fetchBounded: fetchBounded, forResponse: forResponse }
