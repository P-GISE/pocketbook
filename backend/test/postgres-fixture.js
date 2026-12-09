const {randomBytes}=require('node:crypto')
const fs=require('node:fs')
const path=require('node:path')
const {createPostgresPool}=require('../lib/db')

async function postgresFixture(adminFile){
    const {Client}=require('pg')
    const settings=JSON.parse(fs.readFileSync(adminFile,'utf8'))
    if(!settings.host||!settings.user)throw Error('Explicit PostgreSQL test host and user required')
    const database='pocketbook_test_'+randomBytes(8).toString('hex')
    const admin=new Client({...settings,database:settings.database||'postgres',connectionTimeoutMillis:5000})
    await admin.connect()
    let pool,created=false
    async function close(){
        try{
            if(pool)await pool.end()
            if(created)await admin.query('DROP DATABASE '+database)
        }finally{await admin.end()}
    }
    try{
        await admin.query('CREATE DATABASE '+database)
        created=true
        const initializer=new Client({...settings,database,connectionTimeoutMillis:5000})
        try{
            await initializer.connect()
            await initializer.query(fs.readFileSync(path.join(__dirname,'../sql/postgres/001-schema.sql'),'utf8'))
            await initializer.query(fs.readFileSync(path.join(__dirname,'../sql/postgres/002-community.sql'),'utf8'))
            await initializer.query(fs.readFileSync(path.join(__dirname,'../sql/postgres/003-grading-reviews.sql'),'utf8'))
            await initializer.query(fs.readFileSync(path.join(__dirname,'../sql/postgres/034-collection-images.sql'),'utf8'))
        }finally{await initializer.end()}
        const openPool=()=>createPostgresPool(settings,database)
        pool=openPool()
        return {pool,openPool,close}
    }catch(error){await close();throw error}
}

module.exports={postgresFixture}
