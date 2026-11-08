const fs = require('node:fs/promises')
const path = require('node:path')
const db = require('../lib/db')
async function initialize() {
    db.validateDatabase()
    const connection = await db.mysql.createConnection(db.options)
    try {
        await connection.query(`CREATE DATABASE IF NOT EXISTS \`${db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`)
        await connection.query(`USE \`${db.database}\``)
        for (const name of ['001-catalog.sql','002-import.sql','003-accounts.sql','004-personal-collections.sql']) {
            const sql = await fs.readFile(path.join(__dirname, '../sql', name), 'utf8')
            for (const statement of sql.split(';').map(s => s.trim()).filter(Boolean)) await connection.query(statement)
        }
        console.log(`Database ready: ${db.database}`)
    } finally { await connection.end() }
}
if (require.main === module) initialize().catch(e => { console.error(`DB 초기화 실패: ${e.code || e.message}`); process.exitCode = 1 })
module.exports = { initialize }
