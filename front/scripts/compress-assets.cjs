const fs = require('node:fs/promises')
const path = require('node:path')
const zlib = require('node:zlib')
const { promisify } = require('node:util')

const brotli = promisify(zlib.brotliCompress)
const gzip = promisify(zlib.gzip)

async function compressAssets(directory) {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
        const filename = path.join(directory, entry.name)
        if (entry.isDirectory()) {
            await compressAssets(filename)
        } else if (entry.isFile() && /\.(?:m?js|css|json|wasm|onnx)$/.test(entry.name)) {
            const original = await fs.readFile(filename)
            for (const [suffix, compress] of [['.br', data => brotli(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } })], ['.gz', data => gzip(data, { level: 6 })]]) {
                const encoded = original.length >= 1024 ? await compress(original) : null
                if (encoded && encoded.length < original.length) await fs.writeFile(filename + suffix, encoded)
                else await fs.rm(filename + suffix, { force: true })
            }
        }
    }
}

module.exports = { compressAssets }
if (require.main === module) {
    compressAssets(path.join(__dirname, '../dist')).catch(error => {
        console.error(error)
        process.exitCode = 1
    })
}
