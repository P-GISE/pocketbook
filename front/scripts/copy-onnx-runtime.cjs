const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const source = path.join(root, 'node_modules/onnxruntime-web/dist')
const destination = path.join(root, 'public/onnx')
fs.mkdirSync(destination, { recursive: true })
for (const name of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
    fs.copyFileSync(path.join(source, name), path.join(destination, name))
}
console.log('Local ONNX WebAssembly runtime ready')
