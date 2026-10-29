const INPUT_SIZE = 640
let detectorPromise

export function rgbaToModelInput(rgba) {
    const plane = INPUT_SIZE * INPUT_SIZE
    if (rgba.length !== plane * 4) throw Error('검출 모델 입력 크기가 올바르지 않습니다.')
    const data = new Float32Array(plane * 3)
    for (let i = 0; i < plane; i++) {
        data[i] = rgba[i * 4] / 255
        data[plane + i] = rgba[i * 4 + 1] / 255
        data[plane * 2 + i] = rgba[i * 4 + 2] / 255
    }
    return data
}

// Single-class YOLO: [1, center-x/center-y/width/height/card-score, anchors].
export function decodeCardPrediction(output, geometry, threshold = 0.55) {
    const { data, dims } = output
    if (dims.length !== 3 || dims[1] !== 5) throw Error('지원하지 않는 카드 검출 모델 출력입니다.')
    const stride = dims[2]
    const { width, height } = geometry
    let best = null
    for (let i = 0; i < stride; i++) {
        const score = data[4 * stride + i]
        if (!Number.isFinite(score) || score < threshold || (best && score <= best.score)) continue
        const cx = data[i] / INPUT_SIZE, cy = data[stride + i] / INPUT_SIZE
        const w = data[2 * stride + i] / INPUT_SIZE, h = data[3 * stride + i] / INPUT_SIZE
        if (![cx, cy, w, h].every(Number.isFinite) || w <= 0 || h <= 0) continue
        const clamp = value => Math.max(0, Math.min(1, value))
        const left = clamp(cx - w / 2), right = clamp(cx + w / 2)
        const top = clamp(cy - h / 2), bottom = clamp(cy + h / 2)
        const area = (right - left) * (bottom - top)
        if (area < 0.08 || right <= left || bottom <= top) continue
        const points = [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }]
        const box = { x: left * width, y: top * height, width: (right - left) * width, height: (bottom - top) * height }
        best = { points, score, box }
    }
    return best
}

export async function preparePhotocardModel() {
    if (!detectorPromise) detectorPromise = (async () => {
        const ort = await import('onnxruntime-web/wasm')
        ort.env.wasm.numThreads = 1
        ort.env.wasm.wasmPaths = new URL(`${import.meta.env.BASE_URL}onnx/`, window.location.origin).href
        const session = await ort.InferenceSession.create(
            `${import.meta.env.BASE_URL}models/photocard-detector/riftbound_regions.onnx`,
            { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }
        )
        const input = document.createElement('canvas')
        input.width = INPUT_SIZE
        input.height = INPUT_SIZE
        const context = input.getContext('2d', { willReadFrequently: true })
        return {
            async detect(frame) {
                // Use the same square-resize preprocessing verified by the smoke test.
                context.drawImage(frame, 0, 0, INPUT_SIZE, INPUT_SIZE)
                const tensor = new ort.Tensor('float32', rgbaToModelInput(context.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE).data), [1, 3, INPUT_SIZE, INPUT_SIZE])
                let outputs
                try {
                    outputs = await session.run({ [session.inputNames[0]]: tensor })
                    return decodeCardPrediction(outputs[session.outputNames[0]], { width: frame.width, height: frame.height })
                } finally {
                    tensor.dispose()
                    if (outputs) Object.values(outputs).forEach(value => value.dispose())
                }
            }
        }
    })().catch(error => { detectorPromise = null; throw error })
    return detectorPromise
}
