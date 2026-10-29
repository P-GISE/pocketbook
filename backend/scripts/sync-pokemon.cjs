const {syncCatalog}=require('../lib/catalog-sync')
const {close}=require('../lib/db')
const watch=process.argv.includes('--watch')
let stopping=false
async function run(){
    try {const selected=process.argv.find(a=>a.startsWith('--cards='));const result=await syncCatalog(selected?{cardIds:selected.slice(8).split(',')}:{});console.log(JSON.stringify(result));if(result.failed&&!watch)process.exitCode=1}
    catch(error){console.error(`동기화 실패: ${error.code||error.message}`);if(!watch)process.exitCode=1}
    finally {await close()}
    if(watch&&!stopping)setTimeout(run,Math.max(1,Number(process.env.TCG_SYNC_HOURS)||24)*3600000)
}
process.on('SIGINT',()=>{stopping=true;process.exit(0)})
run()
