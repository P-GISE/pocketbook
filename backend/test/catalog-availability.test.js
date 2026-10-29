const {test}=require('node:test')
const assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')

test('invalid optional database configuration does not prevent health and returns catalog 503',()=>{
    const result=spawnSync(process.execPath,['-e',`
        const assert=require('node:assert/strict');
        const app=require('./app');
        const server=app.listen(0,'127.0.0.1',async()=>{
            try {
                const base='http://127.0.0.1:'+server.address().port;
                assert.equal((await fetch(base+'/api/health')).status,200);
                assert.equal((await fetch(base+'/api/cards/catalog/status')).status,503);
            } catch(error) { console.error(error);process.exitCode=1 }
            finally { server.closeAllConnections();server.close();await require('./lib/db').close() }
        });
    `],{cwd:require('node:path').join(__dirname,'..'),env:{...process.env,NODE_ENV:'test',DB_NAME:'invalid-name'},encoding:'utf8',timeout:8000})
    assert.equal(result.status,0,result.stdout+result.stderr)
})

test('production catalog page and bundled vision assets work without a database server',()=>{
    const result=spawnSync(process.execPath,['-e',`
        const assert=require('node:assert/strict');
        const app=require('./app');
        const server=app.listen(0,'127.0.0.1',async()=>{
            try {
                const base='http://127.0.0.1:'+server.address().port;
                const page=await fetch(base+'/catalog');
                assert.equal(page.status,200);assert.match(await page.text(),/id="app"/);
                assert.equal((await fetch(base+'/api/health')).status,200);
                assert.equal((await fetch(base+'/api/cards/catalog/status')).status,503);
                for(const asset of ['/vendor/opencv-4.13.0.js','/onnx/ort-wasm-simd-threaded.wasm','/onnx/ort-wasm-simd-threaded.mjs','/models/photocard-detector/riftbound_regions.onnx','/models/tcg-card-detector/card_pose_480.onnx']) {
                    const response=await fetch(base+asset);
                    assert.equal(response.status,200,asset);assert.ok((await response.arrayBuffer()).byteLength>1000,asset);
                }
                const buffer=await require('sharp')({create:{width:256,height:360,channels:3,background:'#fff'}}).png().toBuffer();
                const descriptor=await require('./lib/card-edges').edgeDescriptor(buffer);
                assert.equal(descriptor.bits.length,2880);assert.ok(descriptor.bits.every(value=>value===0));
            } catch(error) { console.error(error);process.exitCode=1 }
            finally { server.closeAllConnections();server.close();await require('./lib/db').close() }
        });
    `],{cwd:require('node:path').join(__dirname,'..'),env:{...process.env,NODE_ENV:'production',DB_HOST:'127.0.0.1',DB_PORT:'1',DB_NAME:'cardbook'},encoding:'utf8',timeout:8000})
    assert.equal(result.status,0,result.stdout+result.stderr)
})

test('database initialization rejects an unsafe name before opening a connection',()=>{
    const result=spawnSync(process.execPath,['-e',`
        const assert=require('node:assert/strict');
        const db=require('./lib/db');
        db.mysql.createConnection=async()=>{throw Error('Unexpected database connection')};
        assert.rejects(require('./scripts/init-db.cjs').initialize(),{code:'DB_INVALID_CONFIG'})
            .catch(error=>{console.error(error);process.exitCode=1});
    `],{cwd:require('node:path').join(__dirname,'..'),env:{...process.env,DB_NAME:'unsafe\u0060;DROP DATABASE cardbook;--'},encoding:'utf8',timeout:8000})
    assert.equal(result.status,0,result.stdout+result.stderr)
})
