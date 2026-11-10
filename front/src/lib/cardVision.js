import { loadScript } from './vision-loader.js'
import visionAssets from './vision-assets.json'

// TensorFlow는 기존 npm 패키지를 재사용하고, 무거운 모델은 필요할 때만 읽습니다.
let mobileModel, cvPromise, cornerDetectionBusy = false

function visionDeadline(message, isCurrent, signal, milliseconds = 15000) {
    const controller = new AbortController()
    let rejectDeadline
    const expired = new Promise((_, reject) => { rejectDeadline = reject })
    const cancel = () => {
        rejectDeadline(signal.reason)
        controller.abort()
    }
    const timer = setTimeout(() => {
        rejectDeadline(Object.assign(Error(message), { code: 'VISION_TIMEOUT' }))
        controller.abort()
    }, milliseconds)
    signal?.addEventListener('abort', cancel, { once: true })
    return {
        signal: controller.signal,
        current: () => !controller.signal.aborted && isCurrent(),
        wait: promise => Promise.race([promise, expired]),
        finish() {
            clearTimeout(timer)
            signal?.removeEventListener('abort', cancel)
            controller.abort()
        }
    }
}

export async function rankImages(photo, items, isCurrent = () => true, signal) {
    if(signal?.aborted || !isCurrent())return []
    let deadline = visionDeadline('이미지 비교 준비 시간이 초과되었습니다. 잠시 후 다시 시도하거나 카드 정보를 수동으로 입력해주세요.', isCurrent, signal, 45000)
    const current = () => deadline.current()
    try {
        const tf = await deadline.wait(import('@tensorflow/tfjs'))
        if(!current())return []
        await deadline.wait(tf.ready())
        if(!current())return []

        if (!mobileModel)
            mobileModel = (async () => {
                window.tf = tf
                await loadScript(
                    visionAssets.mobilenet,
                    () => !!window.mobilenet
                )
                return window.mobilenet.load({ version: 2, alpha: 0.5 })
            })().catch(e => {
                mobileModel = null
                throw e
            })

        const model = await deadline.wait(mobileModel)
        if (!current()) return []
        deadline.finish()
        deadline = visionDeadline('이미지 비교 시간이 초과되었습니다. 잠시 후 다시 시도하거나 카드 정보를 수동으로 입력해주세요.', isCurrent, signal)
        const vector = tf.tidy(() => model.infer(photo, true).squeeze())

        try {
            let next = 0
            const completed = []
            // Overlap slow image downloads without sending every candidate at once.
            const compare = async () => {
                while (next < items.length) {
                    if (!current()) return []
                    const item = items[next++]
                    let url
                    try {
                        const response=await deadline.wait(fetch(item.thumb,{signal:deadline.signal}))
                        if(!response.ok)throw Error('후보 이미지를 읽지 못했습니다.')
                        const blob=await deadline.wait(response.blob())
                        if(!current())return []
                        url=URL.createObjectURL(blob)
                        const image = new Image()
                        image.src = url
                        await deadline.wait(image.decode())
                        if(!current())return []
                        item.score = tf.tidy(() => {
                            const v = model.infer(image, true).squeeze()
                            return tf
                                .sum(tf.mul(vector, v))
                                .div(tf.norm(vector).mul(tf.norm(v)))
                                .dataSync()[0]
                        })
                        if (Number.isFinite(item.score)) completed.push(item)
                    } catch (error) {
                        if(error?.code==='VISION_TIMEOUT')throw error
                        if(!current())return []
                        item.score = null
                    } finally {if(url)URL.revokeObjectURL(url)}
                }
            }
            try { await Promise.all(Array.from({ length: Math.min(3, items.length) }, compare)) }
            catch (error) {
                if(signal?.aborted || !isCurrent())return []
                if(error?.code!=='VISION_TIMEOUT' || !completed.length)throw error
                return Object.assign(completed.sort((a,b)=>b.score-a.score),{comparisonIncomplete:true})
            }
            if (!current()) return []
            return items.sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
        } finally {
            vector.dispose()
        }
    } catch (error) {
        if(signal?.aborted || !isCurrent())return []
        throw error
    } finally {
        deadline.finish()
    }
}

export async function prepareCardDetection() {
    if (!cvPromise)
        cvPromise = (async () => {
            const source = visionAssets.opencv
            await loadScript(source, () => !!window.cv)
            if (window.cv instanceof Promise) window.cv = await window.cv
            await loadScript(source, () => !!window.cv?.Mat)
            return { cv: window.cv } // Emscripten의 thenable 객체를 직접 반환하지 않습니다.
        })().catch(e => {
            cvPromise = null
            throw e
        })
    return cvPromise
}

// Recover a rectangular outline from four separate border segments. A finger
// or reflection can break a contour without removing all evidence of a side.
export function cardFromLineSegments(segments, width, height) {
    const vertical = [], horizontal = []
    for (const [x1, y1, x2, y2] of segments) {
        const dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1)
        const line = { x1, y1, x2, y2, length: Math.hypot(dx, dy) }
        if (dy >= height * 0.18 && dx <= dy * 0.25) vertical.push(line)
        if (dx >= width * 0.18 && dy <= dx * 0.25) horizontal.push(line)
    }
    // Limit pair combinations and keep the strongest border evidence.
    const strongest = list => list.sort((a, b) => b.length - a.length).slice(0, 12)
    const vs = strongest(vertical), hs = strongest(horizontal)
    const overlap = (a, b, low, high) => Math.max(0, Math.min(Math.max(a, b), high) - Math.max(Math.min(a, b), low))
    let best = null, largest = 0
    for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) {
        const a = vs[i], b = vs[j]
        const left = Math.min((a.x1 + a.x2) / 2, (b.x1 + b.x2) / 2)
        const right = Math.max((a.x1 + a.x2) / 2, (b.x1 + b.x2) / 2)
        if (right - left < width * 0.35) continue
        for (let k = 0; k < hs.length; k++) for (let l = k + 1; l < hs.length; l++) {
            const c = hs[k], d = hs[l]
            const top = Math.min((c.y1 + c.y2) / 2, (d.y1 + d.y2) / 2)
            const bottom = Math.max((c.y1 + c.y2) / 2, (d.y1 + d.y2) / 2)
            const w = right - left, h = bottom - top, area = w * h / (width * height)
            if (area < 0.22 || area > 0.9 || area <= largest || w / h < 0.45 || w / h > 2.2) continue
            if (left < width * 0.02 || right > width * 0.98 || top < height * 0.02 || bottom > height * 0.98) continue
            if (Math.abs((left + right) / 2 / width - 0.5) > 0.18 || Math.abs((top + bottom) / 2 / height - 0.5) > 0.18) continue
            if ([a, b].some(line => overlap(line.y1, line.y2, top, bottom) < h * 0.35)) continue
            if ([c, d].some(line => overlap(line.x1, line.x2, left, right) < w * 0.35)) continue
            largest = area
            best = [{ x: left / width, y: top / height }, { x: right / width, y: top / height }, { x: right / width, y: bottom / height }, { x: left / width, y: bottom / height }]
        }
    }
    return best
}

// Coordinates are normalized to the visible 3:4 camera frame.
export function detectCameraCard(cv, input, diagnostics = null) {
    if (diagnostics) {
        diagnostics.contours = 0
        diagnostics.quadrilaterals = 0
        diagnostics.rejected = { size: 0, ratio: 0, bounds: 0, center: 0, shape: 0 }
    }
    const mats = []
    try {
        const src = cv.imread(input)
        mats.push(src)
        const gray = new cv.Mat(), edge = new cv.Mat()
        const contours = new cv.MatVector(), hierarchy = new cv.Mat()
        mats.push(gray, edge, contours, hierarchy)
        cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY)
        cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0)
        cv.Canny(gray, edge, 45, 140)
        // Join small breaks caused by reflections and rounded card corners.
        const kernel = cv.Mat.ones(3, 3, cv.CV_8U)
        mats.push(kernel)
        cv.morphologyEx(edge, edge, cv.MORPH_CLOSE, kernel)
        if (diagnostics?.edgeCanvas) cv.imshow(diagnostics.edgeCanvas, edge)
        // Ignore nested contours such as faces, clothes and text inside a card.
        cv.findContours(edge, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)
        if (diagnostics) diagnostics.contours = contours.size()
        let best = null, largest = 0
        for (let i = 0; i < contours.size(); i++) {
            const contour = contours.get(i), polygon = new cv.Mat()
            try {
                // Require an actual four-sided contour, rather than constructing
                // a convex hull around unrelated image details.
                cv.approxPolyDP(contour, polygon, 0.025 * cv.arcLength(contour, true), true)
                if (polygon.rows !== 4 || !cv.isContourConvex(polygon)) continue
                if (diagnostics) diagnostics.quadrilaterals++
                const points = Array.from({ length: 4 }, (_, k) => ({
                    x: polygon.data32S[k * 2] / input.width,
                    y: polygon.data32S[k * 2 + 1] / input.height
                }))
                const area = Math.abs(cv.contourArea(polygon)) / (input.width * input.height)
                const xs = points.map(p => p.x), ys = points.map(p => p.y)
                const left = Math.min(...xs), right = Math.max(...xs)
                const top = Math.min(...ys), bottom = Math.max(...ys)
                const ratio = ((right - left) * input.width) / ((bottom - top) * input.height)
                // Guide: width 78%, card aspect 0.715, centered in a 3:4 view.
                const reject = reason => { if (diagnostics) diagnostics.rejected[reason]++ }
                if (area < 0.15 || area > 0.9) { reject('size'); continue }
                if (ratio < 0.4 || ratio > 2.5) { reject('ratio'); continue }
                if (left < 0.02 || right > 0.98 || top < 0.02 || bottom > 0.98) { reject('bounds'); continue }
                if (Math.abs((left + right) / 2 - 0.5) > 0.22 || Math.abs((top + bottom) / 2 - 0.5) > 0.22) { reject('center'); continue }
                if (area / ((right - left) * (bottom - top)) < 0.7) { reject('shape'); continue }
                if (area <= largest) continue
                largest = area
                // A bounding box has stable ordering even when corner heights swap.
                best = [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }]
            } finally {
                contour.delete()
                polygon.delete()
            }
        }
        if (!best && cv.HoughLinesP) {
            const lines = new cv.Mat()
            mats.push(lines)
            cv.HoughLinesP(edge, lines, 1, Math.PI / 180, 28, input.width * 0.18, input.width * 0.08)
            const segments = []
            for (let i = 0; i < lines.rows; i++) segments.push(Array.from(lines.data32S.slice(i * 4, i * 4 + 4)))
            best = cardFromLineSegments(segments, input.width, input.height)
        }
        return best
    } finally {
        mats.forEach(mat => mat.delete())
    }
}

export function cropModelCard(cv, frame, output, points) {
    const left = Math.max(0, Math.floor(Math.min(...points.map(p => p.x)) * frame.width))
    const top = Math.max(0, Math.floor(Math.min(...points.map(p => p.y)) * frame.height))
    const right = Math.min(frame.width, Math.ceil(Math.max(...points.map(p => p.x)) * frame.width))
    const bottom = Math.min(frame.height, Math.ceil(Math.max(...points.map(p => p.y)) * frame.height))
    if (right <= left || bottom <= top) throw Error('검출된 카드 영역이 올바르지 않습니다.')
    const image = cv.imread(frame)
    let region
    try {
        region = image.roi(new cv.Rect(left, top, right - left, bottom - top))
        cv.imshow(output, region)
    } finally {
        region?.delete()
        image.delete()
    }
}

export async function straightenCard(input, isCurrent = () => true) {
    if(!isCurrent())return input
    const deadline=visionDeadline('사진 보정 준비 시간이 초과되었습니다. 원본으로 계속하거나 잠시 후 다시 시도해주세요.',isCurrent)
    try {
        const [{ cv }, { findUploadCardOutline, warpCardRegion, hasCardBorderEvidence }] = await deadline.wait(Promise.all([
            prepareCardDetection(),
            import('./cardScan')
        ]))
        if(!deadline.current())return input
        const context=input.getContext('2d',{willReadFrequently:true})
        const pixels=context.getImageData(0,0,input.width,input.height).data
        const valid=points=>{
            if(!points||!hasCardBorderEvidence(pixels,input.width,input.height,points))return false
            const side=(a,b)=>Math.hypot((points[a].x-points[b].x)*input.width,(points[a].y-points[b].y)*input.height)
            // A landscape illustration inside an upright card must not replace the whole card.
            return input.width>=input.height || side(0,1)+side(2,3)<side(1,2)+side(3,0)
        }
        let corners = findUploadCardOutline(cv, input, valid)
        if (!valid(corners)) {
            corners=null
            try {
                const {prepareCardCornerModel}=await deadline.wait(import('./cardCornerModel'))
                if(!deadline.current())return input
                const model=await deadline.wait(prepareCardCornerModel())
                if(!deadline.current())return input
                if(cornerDetectionBusy)throw Object.assign(Error('이전 사진의 모서리 분석이 진행 중입니다. 원본으로 계속하거나 잠시 후 다시 시도해주세요.'),{code:'VISION_BUSY'})
                cornerDetectionBusy=true
                // A timed-out WASM inference still runs; decline retries until its resources are released.
                const detection=await deadline.wait(model.detect(input).finally(()=>{cornerDetectionBusy=false}))
                if(!deadline.current())return input
                if(valid(detection?.points))corners=detection.points
            } catch(error) {
                if(error?.code==='VISION_TIMEOUT'||error?.code==='VISION_BUSY')throw error
            }
        }
        if (!corners) throw Error('카드 바깥의 네 테두리를 확인하지 못했어요. 전체 이미지에서 「모서리 조절」로 네 꼭짓점을 맞춰주세요. 카드가 가려졌거나 사진 밖으로 잘렸다면 다시 촬영해주세요.')
        const output = document.createElement('canvas')
        warpCardRegion(cv, input, output, corners, { enhance: true })
        return output
    } finally {deadline.finish()}
}

export async function correctCardCorners(input, corners) {
    const [{cv},{warpCardRegion}]=await Promise.all([prepareCardDetection(),import('./cardScan')])
    const output=document.createElement('canvas')
    warpCardRegion(cv,input,output,corners,{ enhance: true })
    return output
}
