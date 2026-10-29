const fs=require('node:fs')
const sharp=require('sharp')
const assert=require('node:assert/strict')
const {getPool,close}=require('../lib/db')
const {recognizeCard}=require('../lib/recognition')
const {closeOcr}=require('../lib/card-ocr')
;(async()=>{
    fs.mkdirSync('.catalog-qa',{recursive:true})
    const results=[]
    const [[counts]]=await getPool().query('SELECT COUNT(*) AS count FROM card_recognition_features');assert.ok(Number(counts.count)>=102)
    for(const id of [4,2,10]){
        const [[row]]=await getPool().execute('SELECT c.official_name,i.image_data FROM catalog_cards c JOIN card_images i ON c.id=i.card_id WHERE c.id=?',[id])
        const result=await recognizeCard(row.image_data)
        assert.equal(result.candidates[0].id,id)
        assert.equal(result.method,'ocr+edges')
        results.push({input:row.official_name,method:result.method,ocr:result.ocr,top:result.candidates[0]})
        if(id===4){
            const normalized=await sharp(row.image_data).resize(900,1260,{fit:'fill'}).composite([{input:Buffer.from('<svg width="900" height="1260"><rect width="900" height="260" fill="white"/><rect y="1070" width="900" height="190" fill="white"/></svg>')}]).jpeg().toBuffer()
            fs.writeFileSync('.catalog-qa/charizard-no-title.jpg',normalized)
            const fallback=await recognizeCard(normalized)
            assert.equal(fallback.method,'image-candidates');assert.ok(fallback.candidates.some(c=>c.id===4))
            results.push({input:'Charizard name/number masked',method:fallback.method,ocr:fallback.ocr,top:fallback.candidates[0]})
        }
    }
    if(fs.existsSync('.catalog-qa/charizard-user.jpg')){
        const actual=await recognizeCard(fs.readFileSync('.catalog-qa/charizard-user.jpg'))
        assert.equal(actual.candidates[0].id,4)
        results.push({input:'user screenshot',method:actual.method,ocr:actual.ocr,top:actual.candidates[0]})
    }
    fs.writeFileSync('.catalog-qa/recognition-results.json',JSON.stringify(results,null,2))
    console.log(JSON.stringify(results))
})().catch(e=>{console.error(e.stack);process.exitCode=1}).finally(async()=>{await closeOcr();await close()})
