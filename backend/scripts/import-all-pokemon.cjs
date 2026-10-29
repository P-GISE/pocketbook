const fs=require('node:fs/promises')
const path=require('node:path')
const {getPool,close}=require('../lib/db')
const {download,syncCatalog}=require('../lib/catalog-sync')
const LANGUAGES=['en','ko','ja','fr','de','es','it','pt','zh-tw','zh-cn','th','id','nl','pl','ru']
const RESERVE_BYTES=4*1024**3
async function initializeImport(){
    const sql=await fs.readFile(path.join(__dirname,'../sql/002-import.sql'),'utf8')
    for(const statement of sql.split(';').map(s=>s.trim()).filter(Boolean))await getPool().query(statement)
    const [[column]]=await getPool().query("SELECT COUNT(*) AS count FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='catalog_import_sets' AND column_name='missing_images'")
    if(!column.count)await getPool().query('ALTER TABLE catalog_import_sets ADD COLUMN missing_images INT NOT NULL DEFAULT 0')
}
async function state(status,language=null,set=null,message=null){
    await getPool().execute('INSERT INTO catalog_import_worker(id,status,language_code,set_code,message,updated_at) VALUES(1,?,?,?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE status=VALUES(status),language_code=VALUES(language_code),set_code=VALUES(set_code),message=VALUES(message),updated_at=UTC_TIMESTAMP()',[status,language,set,message])
}
async function checkSpace(){
    const disk=await fs.statfs(__dirname)
    if(disk.bavail*disk.bsize<RESERVE_BYTES){const e=Error('여유 공간이 4GB 미만이어서 수집을 일시 정지했습니다. 공간 확보 후 같은 명령으로 재개할 수 있습니다.');e.code='IMPORT_PAUSED';throw e}
}
async function main(){
    await initializeImport()
    const lock=await getPool().getConnection()
    const [[owned]]=await lock.query("SELECT GET_LOCK('cardbook-full-import',0) AS acquired")
    if(!owned.acquired){lock.release();throw Error('전체 수집 작업이 이미 실행 중입니다.')}
    try{
        await state('discovering')
        let discoveryFailed=false
        for(const language of LANGUAGES){
            try{
                const sets=await download(`https://api.tcgdex.net/v2/${language}/sets`)
                if(!Array.isArray(sets))throw Error('Invalid set list')
                for(const set of sets)await getPool().execute("INSERT INTO catalog_import_sets(language_code,set_code,set_name,expected_cards) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE status=IF(expected_cards<>VALUES(expected_cards),'pending',status),set_name=VALUES(set_name),expected_cards=VALUES(expected_cards)",[language,set.id,set.name,set.cardCount?.total||0])
                console.log(`${language}: ${sets.length} sets queued`)
            }catch(e){discoveryFailed=true;console.error(`${language}: ${e.message}`)}
        }
        // A crashed process leaves a running set. Card-level saved records are reused on resume.
        await getPool().query("UPDATE catalog_import_sets SET status='pending' WHERE status='running'")
        for(let pass=0;pass<3;pass++){
            const [sets]=await getPool().query(`SELECT * FROM catalog_import_sets WHERE status IN ('pending','partial') ORDER BY FIELD(language_code,${LANGUAGES.map(()=>'?').join(',')}),set_code`,LANGUAGES)
            if(!sets.length)break
            for(const set of sets){
                await checkSpace()
                const args=[set.language_code,set.set_code]
                await state('running',...args)
                await getPool().execute("UPDATE catalog_import_sets SET status='running',attempts=attempts+1,updated_at=UTC_TIMESTAMP() WHERE language_code=? AND set_code=?",args)
                try{
                    const update=async(stats)=>{
                        await getPool().execute('UPDATE catalog_import_sets SET saved_cards=?,failed_cards=?,missing_images=?,errors=?,updated_at=UTC_TIMESTAMP() WHERE language_code=? AND set_code=?',[stats.added+stats.updated+stats.unchanged-stats.missingImages,stats.failed,stats.missingImages,JSON.stringify(stats.errors),...args])
                        await state('running',...args)
                    }
                    const result=await syncCatalog({language:set.language_code,sets:[set.set_code],limit:0,skipExisting:true,onProgress:update,beforeCard:checkSpace})
                    await getPool().execute('UPDATE catalog_import_sets SET status=?,updated_at=UTC_TIMESTAMP() WHERE language_code=? AND set_code=?',[result.failed?'partial':'complete',...args])
                    console.log(`${args.join('/')}: ${JSON.stringify(result)}`)
                }catch(e){
                    await getPool().execute("UPDATE catalog_import_sets SET status='partial',errors=?,updated_at=UTC_TIMESTAMP() WHERE language_code=? AND set_code=?",[JSON.stringify([{error:e.message}]),...args])
                    if(e.code==='IMPORT_PAUSED')throw e
                    console.error(`${args.join('/')}: ${e.message}`)
                }
            }
        }
        const [[remaining]]=await getPool().query("SELECT COUNT(*) AS count FROM catalog_import_sets WHERE status<>'complete'")
        await state(remaining.count||discoveryFailed?'partial':'complete',null,null,discoveryFailed?'일부 언어의 목록 조회에 실패했습니다. 재실행하면 다시 확인합니다.':null)
    }catch(e){await state(e.code==='IMPORT_PAUSED'?'paused':'failed',null,null,e.message);throw e}
    finally{await lock.query("SELECT RELEASE_LOCK('cardbook-full-import')");lock.release()}
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1}).finally(close)
module.exports={initializeImport,LANGUAGES,checkSpace}
