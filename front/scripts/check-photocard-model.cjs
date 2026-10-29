// Run the actual bundled model with the same preprocessing/decoder as /test.
// Optional argument: a 640x640 RGB buffer, resized from a local camera screenshot.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const ort = require('onnxruntime-web/wasm')
const root = path.resolve(__dirname, '..')

;(async () => {
    const code = fs.readFileSync(path.join(root, 'src/lib/photocardModel.js'), 'utf8')
    const { rgbaToModelInput, decodeCardPrediction } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
    ort.env.wasm.numThreads = 1
    const session = await ort.InferenceSession.create(fs.readFileSync(path.join(root, 'public/models/photocard-detector/riftbound_regions.onnx')), { executionProviders: ['wasm'] })
    const custom = process.argv[2]
    const inputs = custom ? [{ name: 'local image', rgb: fs.readFileSync(custom) }] : [0, 114, 255].map(value => ({ name: `blank ${value}`, rgb: Buffer.alloc(640 * 640 * 3, value) }))
    for (const { name, rgb } of inputs) {
        assert.equal(rgb.length, 640 * 640 * 3)
        const rgba = new Uint8ClampedArray(640 * 640 * 4)
        for (let i = 0; i < 640 * 640; i++) rgba.set([rgb[i*3], rgb[i*3+1], rgb[i*3+2], 255], i*4)
        const input = new ort.Tensor('float32', rgbaToModelInput(rgba), [1,3,640,640])
        const began = performance.now()
        const outputs = await session.run({ images: input })
        const result = decodeCardPrediction(outputs.output0, { width:360, height:480 })
        console.log(JSON.stringify({ name, ms:Math.round(performance.now()-began), result }))
        if (!custom) assert.equal(result, null, 'Blank frame must not auto-capture')
        Object.values(outputs).forEach(output => output.dispose())
        input.dispose()
    }
    await session.release()
})().catch(error => { console.error(error); process.exitCode = 1 })
