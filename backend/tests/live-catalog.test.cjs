const test = require('node:test')
const assert = require('node:assert/strict')
const { searchCards, getRemoteCard } = require('../lib/live-catalog')

test('modern Japanese set and printed number constrain the live provider request',async t=>{
 let params
 t.mock.method(global,'fetch',async request=>{params=new URL(request).searchParams;return Response.json([])})
 await searchCards({q:'M3',number:'061',language:'ja',limit:2})
 assert.equal(params.get('set.id'),'eq:M3');assert.equal(params.get('name'),null);assert.match(params.get('localId'),/061/)
})

test('official Korean detail accepts its trusted WebP rendition',async t=>{
 const korean=require('../lib/korean-live-provider')
 t.mock.method(korean,'getKorean',async()=>({id:'BS2026002061',name:'나옹 ex',localId:'061',set:{id:'M3',cardCount:{official:80}},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/MEGA/M3/M3_061.webp?w=512'}))
 const card=await getRemoteCard('pokemon-korea:ko:BS2026002061',{refresh:true})
 assert.match(card.sourceImageUrl,/M3_061\.webp/)
})

test('search requests only a bounded provider page and returns remote identities', async t => {
    let url
    t.mock.method(global, 'fetch', async request => {
        url = new URL(request)
        return Response.json([{id:'xy1-9',localId:'9',name:'Catalog Fixture',image:'https://assets.tcgdex.net/en/xy/xy1/9'}])
    })
    const result = await searchCards({q:'Catalog Fixture',language:'en',limit:2})
    assert.equal(url.hostname, 'api.tcgdex.net')
    assert.equal(url.searchParams.get('name'), 'like:Catalog Fixture')
    assert.ok(Number(url.searchParams.get('pagination:itemsPerPage')) <= 3)
    assert.equal(result.cards[0].id, 'tcgdex:en:xy1-9')
    assert.deepEqual(result.cards[0].prices, [])
    assert.equal(result.partial, false)
})

test('malformed upstream payload fails and unsupported keys never reach fetch', async t => {
    let calls = 0
    t.mock.method(global,'fetch', async () => { calls++; return Response.json({invalid:true}) })
    await assert.rejects(getRemoteCard('tcgdex:en:../../x'), {status:400})
    assert.equal(calls, 0)
    await assert.rejects(searchCards({q:'invalidfixture',language:'en'}), {status:502})
})

test('all-language lookup keeps successful cards and reports the failed source', async t => {
    t.mock.method(global,'fetch',async request=>{
        const language = new URL(request).pathname.split('/')[2]
        if(language === 'ja') return new Response('unavailable',{status:503})
        return Response.json([{id:'base1-4',localId:'4',name:'Partial Fixture',image:'https://assets.tcgdex.net/'+language+'/base/base1/4'}])
    })
    const result = await searchCards({q:'Partial Fixture',limit:10})
    assert.deepEqual(result.cards.map(card=>card.language),['ko','en'])
    assert.equal(result.partial,true)
    assert.deepEqual(result.errors,[{language:'ja',source:'tcgdex'}])
})

test('detail cannot redirect image requests to a different host or credentials', async t => {
    t.mock.method(global,'fetch',async ()=>Response.json({
        id:'xy1-10',localId:'10',name:'Bad fixture',image:'https://assets.tcgdex.net.evil.invalid/en/xy/xy1/10'
    }))
    await assert.rejects(getRemoteCard('tcgdex:en:xy1-10'),{status:502})
})

test('OCR title and footer constrain the same live provider request',async t=>{
    let params
    t.mock.method(global,'fetch',async request=>{
        params=new URL(request).searchParams
        return Response.json([])
    })
    await searchCards({q:'ニャオハ',number:'004',language:'ja',limit:8})
    assert.equal(params.get('name'),'like:ニャオハ')
    assert.equal(params.get('localId'),'eq:4|04|004')
})

test('digital sets with and without pictures do not consume a physical page slot',async t=>{
    t.mock.method(global,'fetch',async request=>{
        const url=new URL(request)
        if(url.pathname.endsWith('/sets/B1'))return Response.json({id:'B1',serie:{id:'tcgp'}})
        if(url.searchParams.get('pagination:page')==='1')return Response.json([
            {id:'A1-1',localId:'1',name:'Digital A',image:'https://assets.tcgdex.net/en/tcgp/A1/1'},
            {id:'B1-1',localId:'1',name:'Digital B'}
        ])
        return Response.json([{id:'sv1-1',localId:'1',name:'Physical',image:'https://assets.tcgdex.net/en/sv/sv1/1'}])
    })
    const result=await searchCards({q:'Physical fixture',limit:1,language:'en'})
    assert.deepEqual(result.cards.map(c=>c.id),['tcgdex:en:sv1-1'])
    assert.equal(result.hasMore,false)
})

test('quarantined Korean printings do not resolve or mix an incorrect name with official art',async t=>{
    const fetch=t.mock.method(global,'fetch',async()=>{throw Error('unexpected network request')})
    for(const n of ['090','091','092'])await assert.rejects(getRemoteCard('tcgdex:ko:SV5K-'+n),{status:409})
    assert.equal(fetch.mock.callCount(),0)
})

test('a Korean TCGdex detail retains its identity when a verified official printing supplies the photo',async t=>{
    const korean=require('../lib/korean-live-provider')
    const original={id:'SVAM-004',localId:'004',name:'나오하',set:{id:'SVAM',serie:{id:'sv'}}}
    const official={id:'BS2023002004',localId:'004',name:'나오하',set:{id:'SVAM'},image:'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages/SV/SVA/SVAM_004.png?w=512'}
    t.mock.method(global,'fetch',async()=>Response.json(original))
    t.mock.method(korean,'getKoreanMatch',async fields=>{
        assert.deepEqual(fields,{setCode:'SVAM',number:'004',name:'나오하'})
        return official
    })
    const card=await getRemoteCard('tcgdex:ko:SVAM-004')
    assert.equal(card.id,'tcgdex:ko:SVAM-004')
    assert.equal(card.imageProvider,'pokemon-korea')
    assert.equal(card.sourceImageUrl,official.image)
})
