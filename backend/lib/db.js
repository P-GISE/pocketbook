require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true })
const mysql = require('mysql2/promise')
const dialect = process.env.DB_DIALECT || (process.env.DB_HOST === 'pocketbook-catalog-postgres' ? 'postgres' : 'mysql')
const database = process.env.DB_NAME || 'cardbook'
const options = {
    host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || (dialect === 'postgres' ? 5432 : 3306)),
    user: process.env.DB_USER || (dialect === 'postgres' ? 'postgres' : 'root'), password: process.env.DB_PASSWORD || '',
    charset: 'utf8mb4', timezone: 'Z', connectTimeout: 5000
}
let pool
function validateDatabase() {
    if (!['mysql', 'postgres'].includes(dialect) || !/^[A-Za-z0-9_]+$/.test(database)) throw Object.assign(Error('Invalid database configuration'), { code: 'DB_INVALID_CONFIG' })
}

function createPostgresPool(settings = options, name = database) {
    const pg = require('pg')
    const { host, port = 5432, user, password, connectTimeout = 5000 } = settings
    const config = { host, port, user, password, database: name, connectionTimeoutMillis: connectTimeout, options: '-c timezone=UTC' }
    const types = { getTypeParser(oid, format) {
        if (oid === 20 && (!format || format === 'text')) return value => {
            const number = Number(value)
            return Number.isSafeInteger(number) ? number : value
        }
        return pg.types.getTypeParser(oid, format)
    } }
    const pgPool = new pg.Pool({ ...config, types, max: 5 })
    pgPool.on('error', error => console.error('PostgreSQL idle connection error', error.code || 'UNKNOWN'))
    const executeOn = client => async (sql, args = []) => {
        let index = 0
        // App SQL uses ? for values; preserve quoted strings and identifiers.
        const text = sql.replace(/'(?:''|[^'])*'|"(?:""|[^"])*"|\?/g, token => token === '?' ? '$' + ++index : token)
        const result = await client.query(text, args)
        if (['INSERT', 'UPDATE', 'DELETE'].includes(result.command)) {
            return [{ affectedRows: result.rowCount, insertId: result.rows[0]?.id }, result.fields]
        }
        return [result.rows, result.fields]
    }
    const execute = executeOn(pgPool)
    return {
        execute, query: execute, end: () => pgPool.end(),
        async getConnection() {
            const client = await pgPool.connect()
            const execute = executeOn(client)
            let released = false
            function release(discard = false) {
                if (released) return
                released = true
                client.release(discard)
            }
            return {
                execute, query: execute, release, destroy: () => release(true),
                beginTransaction: () => client.query('BEGIN'),
                commit: () => client.query('COMMIT'),
                rollback: () => client.query('ROLLBACK'),
                async cancelQuery() {
                    const control = new pg.Client({ ...config, query_timeout: connectTimeout })
                    try {
                        await control.connect()
                        await control.query('SELECT pg_cancel_backend($1)', [client.processID])
                    } finally { await control.end() }
                }
            }
        }
    }
}
function getPool() {
    validateDatabase()
    if (process.env.NODE_ENV === 'production' && !process.env.DB_HOST) {
        const error = Error('운영 카드 DB 연결 설정이 필요합니다.')
        error.code = 'DB_NOT_CONFIGURED'
        throw error
    }
    if(!pool){
        if (dialect === 'postgres') pool = createPostgresPool()
        else {
            pool=mysql.createPool({ ...options, database, connectionLimit: 5 })
            pool.on('connection',connection=>connection.query("SET time_zone = '+00:00'"))
        }
    }
    return pool
}
async function close() { if (pool) { await pool.end(); pool = null } }
module.exports = { getPool, close, options, database, dialect, mysql, validateDatabase, createPostgresPool }
