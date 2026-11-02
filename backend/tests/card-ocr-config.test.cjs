const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')

function fixture(env={}){
    const calls=[],files=[],module={exports:{}},chain={}
    for(const method of ['rotate','flatten','resize','grayscale','normalize','sharpen','png'])chain[method]=()=>chain
    chain.toBuffer=async()=>Buffer.from('normalized')
    const worker={setParameters:async()=>{},recognize:async()=>({data:{text:'Card',confidence:90}}),terminate:async()=>{}}
    const requireMock=name=>name==='sharp'?()=>chain:name==='tesseract.js'?{PSM:{SPARSE_TEXT:11},createWorker:async(...args)=>{calls.push(args);return worker}}:name==='node:fs'?{constants:fs.constants,accessSync:file=>files.push(file)}:require(name==='./request-abort'?'../lib/request-abort':name)
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../lib/card-ocr.js'),'utf8'),{require:requireMock,module,exports:module.exports,Buffer,process:{env},__dirname:path.join(__dirname,'../lib')})
    return {...module.exports,calls,files}
}

test('default English OCR keeps the bundled gzip language pack',async()=>{
    const ocr=fixture()
    try{await ocr.readCardText(Buffer.from('image'));assert.equal(ocr.calls[0][0],'eng');assert.match(ocr.calls[0][2].langPath,/@tesseract\.js-data[/\\]eng[/\\]4\.0\.0_best_int$/);assert.notEqual(ocr.calls[0][2].gzip,false)}finally{await ocr.closeOcr()}
})

test('multilingual OCR uses one worker with explicitly local uncompressed models',async()=>{
    const modelPath=path.resolve('ocr-models'),ocr=fixture({OCR_LANGUAGES:'eng+kor+jpn',OCR_LANG_PATH:modelPath})
    try{
        await Promise.all([ocr.readCardText(Buffer.from('one')),ocr.readCardText(Buffer.from('two'))])
        assert.equal(ocr.calls.length,1)
        assert.equal(ocr.calls[0][0],'eng+kor+jpn')
        assert.equal(ocr.calls[0][2].langPath,modelPath)
        assert.equal(ocr.calls[0][2].gzip,false)
        assert.equal(ocr.calls[0][2].cacheMethod,'none')
        assert.deepEqual(ocr.files.map(file=>path.basename(file)),['eng.traineddata','kor.traineddata','jpn.traineddata'])
    }finally{await ocr.closeOcr()}
})

test('unsupported languages and remote or relative model paths never initialize OCR',async()=>{
    for(const env of [{OCR_LANGUAGES:'chi_sim',OCR_LANG_PATH:path.resolve('models')},{OCR_LANGUAGES:'eng+kor'},{OCR_LANGUAGES:'eng+kor',OCR_LANG_PATH:'https://example.com/models'},{OCR_LANGUAGES:'eng+kor',OCR_LANG_PATH:'./models'},{OCR_LANGUAGES:'eng+eng',OCR_LANG_PATH:path.resolve('models')}]){
        const ocr=fixture(env)
        await assert.rejects(ocr.readCardText(Buffer.from('image')),/OCR/)
        assert.equal(ocr.calls.length,0)
        await ocr.closeOcr()
    }
})
