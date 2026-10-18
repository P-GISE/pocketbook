// TensorFlow는 기존 npm 패키지를 재사용하고, 무거운 모델은 필요할 때만 읽습니다.
let mobileModel, cvPromise

function loadScript(url, ready) {
    return new Promise((resolve, reject) => {
        if (ready()) return resolve()
        let script = document.querySelector(`script[src="${url}"]`)
        if (!script) {
            script = document.createElement('script')
            script.src = url
            document.head.append(script)
        }
        const interval = setInterval(() => {
            if (ready()) {
                clearInterval(interval)
                clearTimeout(timer)
                resolve()
            }
        }, 150)
        const timer = setTimeout(() => {
            clearInterval(interval)
            reject(Error('분석 도구 로딩 시간이 초과되었습니다.'))
        }, 45000)
        script.addEventListener(
            'error',
            () => {
                clearInterval(interval)
                clearTimeout(timer)
                reject(Error('분석 도구를 불러오지 못했습니다.'))
            },
            { once: true }
        )
    })
}

export async function rankImages(photo, items, isCurrent = () => true) {
    const tf = await import('@tensorflow/tfjs')
    await tf.ready()

    if (!mobileModel)
        mobileModel = (async () => {
            window.tf = tf
            await loadScript(
                'https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet@2.1.1/dist/mobilenet.min.js',
                () => !!window.mobilenet
            )
            return window.mobilenet.load({ version: 2, alpha: 0.5 })
        })().catch(e => {
            mobileModel = null
            throw e
        })

    const model = await mobileModel
    if (!isCurrent()) return []
    const vector = tf.tidy(() => model.infer(photo, true).squeeze())

    try {
        for (const item of items) {
            if (!isCurrent()) return []
            try {
                const image = new Image()
                image.src = item.thumb
                await image.decode()
                item.score = tf.tidy(() => {
                    const v = model.infer(image, true).squeeze()
                    return tf
                        .sum(tf.mul(vector, v))
                        .div(tf.norm(vector).mul(tf.norm(v)))
                        .dataSync()[0]
                })
            } catch {
                item.score = null
            }
        }
        return items.sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
    } finally {
        vector.dispose()
    }
}

export async function straightenCard(input) {
    if (!cvPromise)
        cvPromise = (async () => {
            await loadScript('https://docs.opencv.org/4.x/opencv.js', () => !!window.cv)
            if (window.cv instanceof Promise) window.cv = await window.cv
            await loadScript('https://docs.opencv.org/4.x/opencv.js', () => !!window.cv?.Mat)
            return { cv: window.cv } // Emscripten의 thenable 객체를 직접 반환하지 않습니다.
        })().catch(e => {
            cvPromise = null
            throw e
        })
    const { cv } = await cvPromise,
        mats = []
    try {
        const src = cv.imread(input),
            gray = new cv.Mat(),
            edge = new cv.Mat(),
            contours = new cv.MatVector(),
            hierarchy = new cv.Mat()
        mats.push(src, gray, edge, contours, hierarchy)
        cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY)
        cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0)
        cv.Canny(gray, edge, 45, 140)
        cv.findContours(edge, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)
        let best = null,
            area = 0
        for (let i = 0; i < contours.size(); i++) {
            const c = contours.get(i),
                a = new cv.Mat()
            try {
                cv.approxPolyDP(c, a, 0.025 * cv.arcLength(c, true), true)
                const size = Math.abs(cv.contourArea(a)),
                    r = cv.boundingRect(a)
                if (
                    a.rows === 4 &&
                    cv.isContourConvex(a) &&
                    size > input.width * input.height * 0.12 &&
                    size > area &&
                    r.width / r.height > 0.35 &&
                    r.width / r.height < 1.7
                ) {
                    area = size
                    best = Array.from({ length: 4 }, (_, k) => ({
                        x: a.data32S[k * 2],
                        y: a.data32S[k * 2 + 1]
                    }))
                }
            } finally {
                c.delete()
                a.delete()
            }
        }
        if (!best) throw Error('뚜렷한 카드 테두리를 찾지 못했습니다. 직접 영역을 선택해 주세요.')
        const cx = best.reduce((s, p) => s + p.x, 0) / 4,
            cy = best.reduce((s, p) => s + p.y, 0) / 4
        best.sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx))
        const first = best.reduce((n, p, i) => (p.x + p.y < best[n].x + best[n].y ? i : n), 0)
        best = best.slice(first).concat(best.slice(0, first))
        const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
        let w = Math.max(dist(best[0], best[1]), dist(best[2], best[3])),
            h = Math.max(dist(best[1], best[2]), dist(best[3], best[0]))
        const scale = Math.min(1, 450 / w, 600 / h)
        w = Math.round(w * scale)
        h = Math.round(h * scale)
        const from = cv.matFromArray(
                4,
                1,
                cv.CV_32FC2,
                best.flatMap(p => [p.x, p.y])
            ),
            to = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, w - 1, 0, w - 1, h - 1, 0, h - 1]),
            transform = cv.getPerspectiveTransform(from, to),
            out = new cv.Mat()
        mats.push(from, to, transform, out)
        cv.warpPerspective(src, out, transform, new cv.Size(w, h))
        const canvas = document.createElement('canvas')
        cv.imshow(canvas, out)
        return canvas
    } finally {
        mats.forEach(m => m.delete())
    }
}
