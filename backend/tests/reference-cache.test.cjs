const test=require('node:test')
const assert=require('node:assert/strict')
const sharp=require('sharp')
const db=require('../lib/db')
const live=require('../lib/live-catalog')
const recognition=require('../lib/recognition')

test('a reviewed fallback image must match its independent official source digest',async t=>{
 const crypto=require('node:crypto'),{downloadReference}=require('../lib/reference-cache')
 const bytes=await sharp({create:{width:16,height:24,channels:3,background:'green'}}).png().toBuffer()
 t.mock.method(global,'fetch',async()=>new Response(bytes,{headers:{'content-type':'image/png'}}))
 const card={id:'pokemon-korea:ko:BS2022002015',sourceImageUrl:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/S/S9/S9_015.png?w=512',metadataFallback:true,verifiedImageSha256:'0'.repeat(64)}
 await assert.rejects(downloadReference(card),/검증/)
 card.verifiedImageSha256=crypto.createHash('sha256').update(bytes).digest('hex');assert.equal((await downloadReference(card)).bytes.length,bytes.length)
})

test('a Japanese publisher reference requires its reviewed namespace and exact source hash',async t=>{
 const crypto=require('node:crypto'),{downloadReference}=require('../lib/reference-cache')
 const bytes=await sharp({create:{width:16,height:24,channels:3,background:'green'}}).jpeg().toBuffer()
 t.mock.method(global,'fetch',async()=>new Response(bytes,{headers:{'content-type':'image/jpeg'}}))
 const card={id:'tcgdex:ja:S8b-113',imageProvider:'pokemon-japan',sourceImageUrl:'https://www.pokemon-card.com/assets/images/card_images/large/S8b/040262_P_DOTAKUN.jpg',metadataFallback:true,verifiedImageSha256:crypto.createHash('sha256').update(bytes).digest('hex')}
 assert.equal((await downloadReference(card)).bytes.length,bytes.length)
 await assert.rejects(downloadReference({...card,verifiedImageSha256:'0'.repeat(64)}),/검증/)
 await assert.rejects(downloadReference({...card,metadataFallback:false}),/허용/)
 await assert.rejects(downloadReference({...card,id:'tcgdex:en:swsh6-57'}),/허용/)
})

for(const [failIndex,full] of [[true,false],[false,false],[true,true],[false,true]]){
    test((failIndex?'index failure rolls back the image and identity together':'cache commits only identity, image and recognition rows')+(full?' at capacity':''),async t=>{
        const id='tcgdex:en:xy1-20'
        const card=live.present('tcgdex','en',{id:'xy1-20',localId:'20',name:'Fixture',set:{id:'xy1',name:'XY',cardCount:{official:10}},image:'https://assets.tcgdex.net/en/xy/xy1/20'})
        const bytes=await sharp({create:{width:16,height:24,channels:3,background:'green'}}).webp().toBuffer()
        const statements=[],events=[]
        let evicted=false
        const conn={
            query:async()=>[[]],
            release:()=>events.push('release'),
            beginTransaction:async()=>events.push('begin'),
            commit:async()=>events.push('commit'),
            rollback:async()=>{evicted=false;events.push('rollback')},
            execute:async(sql,args)=>{
                statements.push({sql,args})
                if(sql.startsWith('SELECT l.card_id FROM card_source_links l')) {
                    assert.equal(args.length,640)
                    assert.ok(args.includes(640))
                    assert.match(sql,/JSON_TYPE\(l.raw_payload\)/)
                    return [full?Array.from({length:128},(_,i)=>({card_id:i+700})):[]]
                }
                if(sql.startsWith('DELETE FROM')) {
                    assert.deepEqual(args,[700])
                    evicted=true
                }
                if(sql.includes('GET_LOCK'))return [[{acquired:1}]]
                if(sql.startsWith('SELECT id FROM data_sources'))return [[{id:1}]]
                if(sql.startsWith('INSERT INTO catalog_cards'))return [{insertId:222}]
                return [[]]
            }
        }
        t.mock.method(db,'getPool',()=>({getConnection:async()=>conn}))
        t.mock.method(live,'getRemoteCard',async()=>card)
        t.mock.method(global,'fetch',async()=>new Response(bytes,{headers:{'content-type':'image/webp'}}))
        const indexed=t.mock.method(recognition,'storeRecognition',async (connection,cardId,buffer)=>{
            assert.equal(connection,conn)
            assert.equal(cardId,222)
            assert.deepEqual(buffer,bytes)
            if(failIndex)throw Error('fixture index failure')
        })
        delete require.cache[require.resolve('../lib/reference-cache')]
        const {ensureReference}=require('../lib/reference-cache')
        if(failIndex)await assert.rejects(ensureReference(id),/fixture index failure/)
        else assert.equal((await ensureReference(id)).id,222)
        assert.equal(indexed.mock.callCount(),1)
        assert.equal(events.includes('commit'),!failIndex)
        assert.equal(events.includes('rollback'),failIndex)
        assert.ok(statements.some(s=>s.sql.includes('RELEASE_LOCK')))
        const link=statements.find(s=>s.sql.startsWith('INSERT INTO card_source_links'))
        assert.deepEqual(JSON.parse(link.args[5]),{set:{cardCount:{official:10}}})
        assert.ok(statements.every(s=>!s.sql.startsWith('INSERT INTO price_quotes')))
        assert.equal(statements.filter(s=>s.sql.startsWith('DELETE FROM')).length,full?6:0)
        assert.equal(evicted,full && !failIndex)
    })
}

test('an already indexed TCGdex Korean printing can reuse an official PNG without network',async t=>{
    const url='https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SVA/SVAM_004.png?w=512'
    const conn={release(){},query:async()=>[[{id:777,name:'나오하',set_code:'SVAM',set_name:'SVAM',card_number:'004',source_url:url,total:23}]]}
    t.mock.method(db,'getPool',()=>({getConnection:async()=>conn}))
    const upstream=t.mock.method(global,'fetch',async()=>{throw Error('unexpected fetch')})
    delete require.cache[require.resolve('../lib/reference-cache')]
    const saved=await require('../lib/reference-cache').ensureReference('tcgdex:ko:SVAM-004')
    assert.equal(saved.id,777)
    assert.equal(saved.card.imageProvider,'pokemon-korea')
    assert.equal(saved.card.sourceImageUrl,url)
    assert.equal(upstream.mock.callCount(),0)
})

test('a cached reference with a different OCR digest cannot take the verified fast path',async t=>{
 const conn={release(){},query:async()=>[[{content_hash:'a'.repeat(64)}]]}
 t.mock.method(db,'getPool',()=>({getConnection:async()=>conn}))
 delete require.cache[require.resolve('../lib/reference-cache')]
 const {ensureReference}=require('../lib/reference-cache')
 await assert.rejects(ensureReference('tcgdex:en:sv05-002',{expectedImageHash:'b'.repeat(64)}),{status:409})
})

test('reviewed Korean printing aliases permit only hash-bound official image downloads',async t=>{
 const bytes=await sharp({create:{width:50,height:70,channels:3,background:'white'}}).webp().toBuffer()
 const card={id:'official-printing:ko:SET-001',metadataFallback:true,verifiedImageSha256:require('node:crypto').createHash('sha256').update(bytes).digest('hex'),
  sourceImageUrl:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SET/SET_001.webp'}
 t.mock.method(global,'fetch',async()=>new Response(bytes,{headers:{'content-type':'image/webp'}}))
 delete require.cache[require.resolve('../lib/reference-cache')]
 const {downloadReference}=require('../lib/reference-cache')
 assert.deepEqual((await downloadReference(card)).bytes,bytes)
 for(const change of [{metadataFallback:false},{verifiedImageSha256:undefined},{id:'official-printing:ja:SET-001'},
  {sourceImageUrl:'https://evil.example/image.webp'},{verifiedImageSha256:'0'.repeat(64)}])await assert.rejects(downloadReference({...card,...change}))
})
