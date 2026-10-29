require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true })
const mysql = require('mysql2/promise')
const database = process.env.DB_NAME || 'cardbook'
const options = {
    host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '',
    charset: 'utf8mb4', timezone: 'Z', connectTimeout: 5000
}
let pool
function validateDatabase() {
    if (!/^[A-Za-z0-9_]+$/.test(database)) throw Object.assign(Error('Invalid database configuration'), { code: 'DB_INVALID_CONFIG' })
}
function getPool() {
    validateDatabase()
    if (process.env.NODE_ENV === 'production' && !process.env.DB_HOST) {
        const error = Error('운영 카드 DB 연결 설정이 필요합니다.')
        error.code = 'DB_NOT_CONFIGURED'
        throw error
    }
    if(!pool){
        pool=mysql.createPool({ ...options, database, connectionLimit: 5 })
        pool.on('connection',connection=>connection.query("SET time_zone = '+00:00'"))
    }
    return pool
}
async function close() { if (pool) { await pool.end(); pool = null } }
module.exports = { getPool, close, options, database, mysql, validateDatabase }
