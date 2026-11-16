const { createHash } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { DatabaseSync } = require('node:sqlite')
const { fingerprint, FEATURE_VERSION } = require('../lib/image-features')
const { edgeDescriptor, VERSION } = require('../lib/card-edges')
const { referenceImage } = require('../lib/catalog-photo-index')

async function main() {
    const [, , manifest, stagingIndex, imageDirectory] = process.argv
    const rows = readFileSync(manifest, 'utf8').trim().split('\n').map(line => JSON.parse(line))
    const records = []
    for (const { provider, language, external_id, name, set_code, number, total, image_url, image_sha256 } of rows) {
        const url = referenceImage(image_url)
        if (!url || !/^[a-f0-9]{64}$/.test(image_sha256) || !/^[A-Z0-9]+$/.test(number) || !Number.isInteger(total) || total < 0) {
            throw new Error('Invalid manifest entry: ' + external_id)
        }
        const image = readFileSync(join(imageDirectory, image_sha256))
        if (image.length > 8 * 1024 * 1024 || createHash('sha256').update(image).digest('hex') !== image_sha256) {
            throw new Error('Reference SHA-256 mismatch: ' + external_id)
        }
        const color = await fingerprint(image)
        const edges = await edgeDescriptor(image)
        const nameKey = name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
        records.push([provider, language, external_id, name, nameKey, set_code, number, total, image_url,
            FEATURE_VERSION, VERSION, Buffer.from(color.rgb), Buffer.from(color.hash), edges.bits, image_sha256, image])
    }
    const db = new DatabaseSync(stagingIndex, { enableForeignKeyConstraints: true })
    try {
        db.exec('BEGIN')
        const insert = db.prepare(`INSERT OR REPLACE INTO photo_index
            (provider,language,external_id,name,name_key,set_code,printed_number,printed_total,image_url,
             fingerprint_version,edge_version,rgb,hash,edge_bits,image_sha256,image_blob)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        for (const row of records) insert.run(...row)
        db.exec('COMMIT')
        if (db.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw new Error('Invalid staging index')
        console.log(JSON.stringify({ indexed: records.length }))
    } finally {
        db.close()
    }
}

main().catch(error => {
    console.error(error.message)
    process.exitCode = 1
})
