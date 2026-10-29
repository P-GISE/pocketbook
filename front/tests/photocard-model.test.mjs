import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const code = await readFile(new URL('../src/lib/photocardModel.js', import.meta.url), 'utf8')
const { decodeCardPrediction, rgbaToModelInput } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
const geometry = { width: 900, height: 1200 }

test('model RGB channels use NCHW and /255 normalization', () => {
    const rgba = new Uint8ClampedArray(640 * 640 * 4)
    rgba.set([255, 128, 0, 255])
    const data = rgbaToModelInput(rgba)
    assert.equal(data[0], 1)
    assert.ok(Math.abs(data[640 * 640] - 128 / 255) < 1e-6)
    assert.equal(data[640 * 640 * 2], 0)
})

test('highest valid card score yields a bounding box in camera coordinates', () => {
    const prediction = { dims: [1, 5, 2], data: new Float32Array([320, 320, 320, 320, 320, 320, 480, 480, .4, .9]) }
    const result = decodeCardPrediction(prediction, geometry)
    assert.deepEqual(result.points, [{x:.25,y:.125},{x:.75,y:.125},{x:.75,y:.875},{x:.25,y:.875}])
    assert.deepEqual(result.box, { x:225, y:150, width:450, height:900 })
})

test('low-confidence, invalid and tiny predictions never trigger geometric fallback', () => {
    const prediction = values => ({ dims: [1, 5, 1], data: new Float32Array(values) })
    assert.equal(decodeCardPrediction(prediction([320,320,400,500,.3]), geometry), null)
    assert.equal(decodeCardPrediction(prediction([320,320,10,10,.99]), geometry), null)
    assert.equal(decodeCardPrediction(prediction([NaN,320,400,500,.99]), geometry), null)
    assert.equal(decodeCardPrediction(prediction([320,320,-400,500,.99]), geometry), null)
    assert.throws(() => decodeCardPrediction({dims:[1,17,1],data:[]},geometry))
})

