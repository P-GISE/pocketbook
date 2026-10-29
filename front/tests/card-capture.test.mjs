import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const moduleText = await readFile(new URL('../src/lib/cardCapture.js', import.meta.url), 'utf8')
const { createCaptureTracker, drawCameraFrame, cropCardFrame } = await import(`data:text/javascript;base64,${Buffer.from(moduleText).toString('base64')}`)
const visionText = await readFile(new URL('../src/lib/cardVision.js', import.meta.url), 'utf8')
const { detectCameraCard, cardFromLineSegments } = await import(`data:text/javascript;base64,${Buffer.from(visionText).toString('base64')}`)
const card = [{ x: .11, y: .09 }, { x: .89, y: .09 }, { x: .89, y: .91 }, { x: .11, y: .91 }]

test('saved photo contains only the detected card bounds at the captured resolution', () => {
    let args
    const frame = { width: 900, height: 1200 }
    const output = { getContext: () => ({ drawImage: (...value) => { args = value } }) }
    const points = [{x:.1,y:.2},{x:.9,y:.2},{x:.9,y:.8},{x:.1,y:.8}]
    assert.equal(cropCardFrame(frame, output, points), true)
    assert.equal(output.width, 720)
    assert.equal(output.height, 720)
    assert.deepEqual(args.slice(1), [90, 240, 720, 720, 0, 0, 720, 720])
    assert.equal(cropCardFrame(frame, output, null), false)
    assert.equal(cropCardFrame(frame, output, Array(4).fill({x:.2,y:.2})), false)
})

test('four disconnected card border segments qualify without a closed contour', () => {
    const borders = [[40, 100, 40, 350], [320, 120, 320, 400], [85, 44, 270, 44], [80, 436, 285, 436]]
    const detected = cardFromLineSegments(borders, 360, 480)
    assert.ok(detected)
    assert.equal(detected[0].x, 40 / 360)
    assert.equal(detected[2].y, 436 / 480)
    assert.equal(cardFromLineSegments(borders.slice(0, 3), 360, 480), null, 'Three sides are insufficient')
    assert.equal(cardFromLineSegments([], 360, 480), null)
})

test('small artwork lines and frame-border lines do not trigger the fallback', () => {
    assert.equal(cardFromLineSegments([[150, 180, 150, 290], [210, 180, 210, 290], [150, 180, 210, 180], [150, 290, 210, 290]], 360, 480), null)
    assert.equal(cardFromLineSegments([[0, 0, 0, 480], [360, 0, 360, 480], [0, 0, 360, 0], [0, 480, 360, 480]], 360, 480), null)
})

test('stable card captures once after 800ms and at least five observations', () => {
    const tracker = createCaptureTracker()
    for (let now = 0; now < 800; now += 120) assert.equal(tracker.update(card, now).capture, false)
    assert.equal(tracker.update(card, 840).capture, true)
    assert.equal(tracker.update(card, 960).capture, false)
})

test('absent and continuously moving cards never trigger capture', () => {
    const absent = createCaptureTracker(), moving = createCaptureTracker()
    for (let now = 0; now < 3000; now += 120) {
        assert.equal(absent.update(null, now).capture, false)
        const shift = (now / 120) % 2 ? .1 : 0
        assert.equal(moving.update(card.map(p => ({ ...p, x: p.x + shift })), now).capture, false)
    }
})

test('short detection gap is tolerated but a long loss resets stability', () => {
    const tracker = createCaptureTracker()
    for (let now = 0; now <= 600; now += 120) tracker.update(card, now)
    assert.equal(tracker.update(null, 720).capture, false)
    assert.equal(tracker.update(card, 840).capture, true)
    const lost = createCaptureTracker()
    lost.update(card, 0)
    lost.update(card, 120)
    assert.equal(lost.update(null, 800).progress, 0)
    assert.equal(lost.update(card, 900).progress, 0)
})

test('normal hand jitter and a brief detection loss preserve the capture gauge',()=>{
    const tracker=createCaptureTracker()
    tracker.update(card,0)
    tracker.update(card,120)
    const moved=card.map(p=>({...p,x:p.x+.06,y:p.y+.02}))
    assert.ok(tracker.update(moved,360).progress>.4)
    assert.ok(tracker.update(null,600).progress>0)
    assert.equal(tracker.update(moved,720).capture,false)
    assert.equal(tracker.update(moved,840).capture,true)
})

test('slow or suspended frames cannot trigger an immediate capture', () => {
    const tracker = createCaptureTracker()
    tracker.update(card, 0)
    assert.equal(tracker.update(card, 1000).capture, false)
    assert.equal(tracker.update(card, 1000).progress, 0)
})

test('landscape camera is center-cropped to exactly the visible portrait frame', () => {
    let args
    const video = { videoWidth: 1920, videoHeight: 1080 }
    const canvas = { width: 900, height: 1200, getContext: () => ({ drawImage: (...value) => { args = value } }) }
    assert.equal(drawCameraFrame(video, canvas), true)
    assert.deepEqual(args.slice(1), [555, 0, 810, 1080, 0, 0, 900, 1200])
    assert.equal(drawCameraFrame({ videoWidth: 0, videoHeight: 0 }, canvas), false)
})

test('diagnostics report guide-sized candidate and reject oversized frame without leaking Mats', () => {
    let live = 0, contourPoints = [40, 44, 320, 44, 320, 436, 40, 436]
    class Mat {
        constructor() { live++ }
        delete() { live-- }
        static ones() { return new Mat() }
    }
    class MatVector extends Mat {
        size() { return 1 }
        get() { const m = new Mat(); m.points = contourPoints; return m }
    }
    const cv = {
        Mat, MatVector, RETR_EXTERNAL: 10, RETR_LIST: 11, Size: class {}, imread: () => new Mat(),
        cvtColor() {}, GaussianBlur() {}, Canny() {}, morphologyEx() {},
        findContours(edge, contours, hierarchy, mode) { assert.equal(mode, 10, 'Only outer contours should be retrieved') },
        imshow() {},
        convexHull(c, h) { h.points = c.points },
        approxPolyDP(c, p) { p.rows = 4; p.data32S = c.points },
        arcLength: () => 1, isContourConvex: () => true,
        contourArea(p) {
            const a = p.data32S
            return (a[2] - a[0]) * (a[5] - a[1])
        }
    }
    const diagnostics = { edgeCanvas: {} }
    assert.ok(detectCameraCard(cv, { width: 360, height: 480 }, diagnostics))
    assert.equal(diagnostics.contours, 1)
    assert.equal(diagnostics.quadrilaterals, 1)
    assert.equal(diagnostics.rejected.size, 0)
    assert.equal(live, 0)
    // A landscape rectangle also qualifies; card artwork and identity are irrelevant.
    contourPoints = [40, 160, 320, 160, 320, 320, 40, 320]
    assert.ok(detectCameraCard(cv, { width: 360, height: 480 }, diagnostics))
    assert.equal(live, 0)
    contourPoints = [0, 0, 360, 0, 360, 480, 0, 480]
    assert.equal(detectCameraCard(cv, { width: 360, height: 480 }, diagnostics), null)
    assert.equal(diagnostics.rejected.size, 1)
    assert.equal(live, 0)
})
