const {rebuildFeatures}=require('../lib/recognition')
const {close}=require('../lib/db')
rebuildFeatures().then(count=>console.log(JSON.stringify({indexed:count}))).catch(e=>{console.error(e.code||e.message);process.exitCode=1}).finally(close)
