const {test}=require('node:test')
const assert=require('node:assert/strict')
const sharp=require('sharp')
const {createRecognizer}=require('../lib/recognition')
const {fingerprint}=require('../lib/image-features')
const {edgeDescriptor}=require('../lib/card-edges')

async function fixture(){
    const image=await sharp(Buffer.from('<svg width="256" height="360"><rect width="256" height="360" fill="white"/><circle cx="100" cy="120" r="60" fill="black"/><path d="M40 220 L200 260 L50 300 Z" fill="black"/></svg>')).png().toBuffer()
    const features=await fingerprint(image),edges=await edgeDescriptor(image)
    return {image,card:{id:4,name:'Charizard',number:'4',total:102,fingerprint:features},edges}
}
function database(card,edges){
    const calls=[]
    const pool={async getConnection(){return {async query(sql,args){calls.push(sql);if(sql.includes('edge_bits'))return [[{card_id:4,edge_bits:edges.bits}]];return [[card]]},release(){},destroy(){}}}}
    return {pool,calls}
}
test('confident OCR shortlist avoids the full catalog scan',async()=>{
    const {image,card,edges}=await fixture(),{pool,calls}=database(card,edges)
    const recognize=createRecognizer({pool,readText:async()=>({title:'Charizard 120 HP',footer:'4/102',confidence:90})})
    const result=await recognize(image)
    assert.equal(result.candidates[0].id,4)
    assert.equal(result.method,'ocr+edges')
    assert.ok(calls.some(sql=>sql.includes('official_name IN')))
    assert.ok(!calls.some(sql=>sql.includes('/* full catalog */')))
})

test('a fuzzy Japanese title requires near-identical visual and edge evidence with no number conflict',async()=>{
 const {image,card,edges}=await fixture(),saved={...card,name:'トドロクツキ',number:'51',total:71}
 for(const [weakVisual,weakEdges,footer,method] of [[false,false,'','ocr+edges'],[true,false,'','image-candidates'],[false,true,'','image-candidates'],[false,false,'52/71','image-candidates']]){
  const candidate=weakVisual?{...saved,fingerprint:{...saved.fingerprint,hash:saved.fingerprint.hash.map(v=>1-v)}}:saved
  const pool={getConnection:async()=>({async query(sql){if(sql.includes('edge_bits'))return [[{card_id:4,edge_bits:weakEdges?Buffer.alloc(2880):edges.bits}]];return [[candidate]]},release(){},destroy(){}})}
  const result=await createRecognizer({pool,readText:async()=>({title:'トド 回 クツ キ',footer,confidence:91})})(image)
  assert.equal(result.method,method);assert.equal(result.candidates[0].id,4)
 }
})

test('Korean and Japanese OCR names reach the indexed shortlist without a full scan',async()=>{
    const {image,card,edges}=await fixture()
    for(const [name,title] of [['로젤리아','로 젤 리 아 HP70'],['タケルライコex','タケルライコ ex 240 HP'],['뮤','뮤 HP70']]){
        const saved={...card,name},calls=[]
        const pool={getConnection:async()=>({async query(sql,args){
            calls.push(sql)
            if(sql.includes('edge_bits'))return [[{card_id:4,edge_bits:edges.bits}]]
            if(sql.includes('/* full catalog */'))return [[saved]]
            return [args.slice(1).some(values=>values.includes(name))?[saved]:[]]
        },release(){},destroy(){}})}
        const result=await createRecognizer({pool,readText:async()=>({title,footer:'',confidence:90})})(image)
        assert.equal(result.candidates[0].id,4,name)
        assert.equal(result.method,'ocr+edges',name)
        assert.ok(!calls.some(sql=>sql.includes('/* full catalog */')),name)
    }
})
test('OCR failure falls back to cached full descriptors and refreshes after expiry',async()=>{
    const {image,card,edges}=await fixture(),{pool,calls}=database(card,edges)
    let now=0
    const recognize=createRecognizer({pool,readText:async()=>({title:'',footer:'',confidence:0}),now:()=>now})
    for(let i=0;i<2;i++)assert.equal((await recognize(image)).candidates[0].id,4)
    assert.equal(calls.filter(sql=>sql.includes('/* full catalog */')).length,1)
    now=61000
    await recognize(image)
    assert.equal(calls.filter(sql=>sql.includes('/* full catalog */')).length,2)
})
test('rescoring with the same photo features preserves visual fallback',async()=>{
    const {image,card,edges}=await fixture(),{pool,calls}=database(card,edges)
    const readFeatures=()=>[card.fingerprint,edges]
    for(let i=0;i<2;i++){
        const result=await createRecognizer({pool})(image,{skipOcr:true,readFeatures})
        assert.equal(result.method,'image-candidates')
        assert.equal(result.candidates[0].id,card.id)
    }
    assert.equal(calls.filter(sql=>sql.includes('/* full catalog */')).length,2)
})
test('aborted recognition never starts OCR or database work',async()=>{
    const controller=new AbortController();controller.abort()
    const recognize=createRecognizer({pool:{getConnection(){throw Error('must not query')}},readText(){throw Error('must not OCR')}})
    await assert.rejects(recognize(Buffer.alloc(0),{signal:controller.signal}),{name:'AbortError'})
})

test('a wrong OCR shortlist falls back to visual search',async()=>{
    const {image,card,edges}=await fixture(),{pool,calls}=database(card,edges)
    const recognize=createRecognizer({pool,readText:async()=>({title:'Pikachu',footer:'',confidence:90})})
    const result=await recognize(image)
    assert.equal(result.candidates[0].id,4)
    assert.equal(result.method,'image-candidates')
    assert.equal(calls.filter(sql=>sql.includes('/* full catalog */')).length,1)
})

test('unreadable text provides a broad image shortlist for MobileNet without claiming OCR recognition',async()=>{
    const {image,card,edges}=await fixture()
    const cards=Array.from({length:40},(_,i)=>({...card,id:i+1}))
    const pool={getConnection:async()=>({async query(sql){if(sql.includes('edge_bits'))return [cards.map(c=>({card_id:c.id,edge_bits:edges.bits}))];return [cards]},release(){},destroy(){}})}
    const result=await createRecognizer({pool,readText:async()=>({title:'',footer:'',confidence:0})})(image)
    assert.equal(result.method,'image-candidates')
    assert.equal(result.candidates.length,32)
    assert.ok(result.candidates.every(c=>c.ocrScore===0))
})

test('a number-only match with moderate visual similarity cannot suppress the full search',async()=>{
    const {image,card,edges}=await fixture()
    const wrong={...card,id:25,name:'Pikachu',fingerprint:{...card.fingerprint,hash:card.fingerprint.hash.map(value=>1-value)}}
    let fullScans=0
    const pool={getConnection:async()=>({async query(sql){
        if(sql.includes('edge_bits'))return [[{card_id:4,edge_bits:edges.bits},{card_id:25,edge_bits:edges.bits}]]
        if(sql.includes('/* full catalog */')){fullScans++;return [[card,wrong]]}
        return [[wrong]]
    },release(){},destroy(){}})}
    const recognize=createRecognizer({pool,readText:async()=>({title:'',footer:'4/102',confidence:80})})
    const result=await recognize(image)
    assert.equal(fullScans,1)
    assert.equal(result.candidates[0].id,4)
})


test('requested language is applied before the visual shortlist cap, including cached descriptor reuse',async()=>{
    const {image,card,edges}=await fixture()
    const cards=Array.from({length:40},(_,i)=>({...card,id:i+1,language:i===39?'ja':'ko'}))
    const pool={getConnection:async()=>({async query(sql){if(sql.includes('edge_bits'))return [cards.map(c=>({card_id:c.id,edge_bits:edges.bits}))];return [cards]},release(){},destroy(){}})}
    const recognize=createRecognizer({pool,readText:async()=>({title:'',footer:'',confidence:0})})
    assert.equal((await recognize(image,{language:'ja'})).candidates[0].id,40)
    assert.equal((await recognize(image,{language:'ko'})).candidates.length,32)
    assert.equal((await recognize(image,{language:'en'})).candidates.length,0)
})

test('a selected reference is scored directly despite a full cache and confident unrelated OCR',async()=>{
    const {image,card,edges}=await fixture(),selected={...card,id:900,name:'Pikachu',language:'en',fingerprint:{...card.fingerprint,hash:card.fingerprint.hash.map(value=>1-value)}}
    const competitors=Array.from({length:40},(_,i)=>({...card,id:i+1,language:'en'}))
    for(const title of ['Charizard 120 HP','']){
        const calls=[],pool={getConnection:async()=>({async query(sql,args){
            calls.push(sql)
            if(sql.includes('edge_bits'))return [[{card_id:900,edge_bits:Buffer.alloc(2880)}]]
            if(sql.includes('WHERE c.id=?')){assert.equal(args[1],900);return [[selected]]}
            return [competitors]
        },release(){},destroy(){}})}
        const result=await createRecognizer({pool,readText:async()=>({title,footer:'4/102',confidence:90})})(image,{language:'en',referenceCardId:900})
        assert.deepEqual(result.candidates.map(c=>c.id),[900]);assert.equal(result.indexedCards,1);assert.equal(result.method,'image-candidates');assert.equal(result.candidates[0].edgeScore,0);assert(result.candidates[0].visualScore<.95)
        assert(!calls.some(sql=>sql.includes('official_name IN')||sql.includes('/* full catalog */')))
    }
})

test('missing or wrong-language selected references never fall back to another cached card',async()=>{
    const {image,card}=await fixture()
    for(const rows of [[],[{...card,language:'ja'}]]){
        const calls=[],pool={getConnection:async()=>({async query(sql,args){calls.push(sql);assert(sql.includes('WHERE c.id=?'));assert.equal(args[1],4);return [rows]},release(){},destroy(){}})}
        const result=await createRecognizer({pool,readText:async()=>({title:'Charizard',footer:'4/102'})})(image,{language:'ko',referenceCardId:4})
        assert.equal(result.candidates.length,0);assert.equal(calls.length,1)
    }
})

test('invalid or aborted explicit reference scoring never starts OCR or database work',async()=>{
    const recognize=createRecognizer({pool:{getConnection(){throw Error('must not query')}},readText(){throw Error('must not OCR')}})
    await assert.rejects(recognize(Buffer.alloc(0),{referenceCardId:'4'}),{status:400})
    const controller=new AbortController();controller.abort()
    await assert.rejects(recognize(Buffer.alloc(0),{referenceCardId:4,signal:controller.signal}),{name:'AbortError'})
})
