const {test}=require('node:test'),assert=require('node:assert/strict')
const {loadCv}=require('../lib/card-edges')
const {correlation,createCorrelation}=require('../lib/printing-comparison')

test('native gradient matching preserves every offset and sampling phase',async()=>{
    const {cv}=await loadCv(),native=createCorrelation(cv)
    const photo=Buffer.alloc(360*504),reference=Buffer.alloc(photo.length)
    let seed=1234567
    for(let i=0;i<photo.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;photo[i]=seed>>>24}
    for(let y=0;y<504;y++)for(let x=0;x<360;x++)reference[y*360+x]=photo[Math.max(0,y-3)*360+Math.min(359,x+2)]
    for(const [region,h,v,step] of [
        [[40,16,155,29],15,12,2],[[22,466,310,22],15,12,2],
        [[62,105,220,150],4,4,3],[[62,105,220,150],4,4,6],
        [[270,466,65,25],8,8,1],[[22,466,115,25],8,8,2]
    ]){
        const expected=correlation(photo,reference,region,h,v,step),actual=native(photo,reference,region,h,v,step)
        assert(Math.abs(expected-actual)<.00002,JSON.stringify({region,step,expected,actual}))
    }
    const blank=Buffer.alloc(photo.length,127)
    assert.equal(native(blank,reference,[40,16,155,29]),0)
    assert.equal(native(photo,blank,[40,16,155,29]),0)
})
test('artwork hash compares neighboring grayscale pixels, not repeated RGB channels',async()=>{
    const {artHash}=require('../lib/printing-comparison')
    const gradient=Buffer.alloc(360*504)
    for(let i=0;i<gradient.length;i++)gradient[i]=255-Math.floor((i%360)/2)
    assert.deepEqual(await artHash(gradient),Array(64).fill(1))
    assert.deepEqual(await artHash(gradient.map(v=>255-v)),Array(64).fill(0))
})

test('footer matching keeps valid asymmetric offsets beside the image edge',async()=>{
    const {cv}=await loadCv(),reference=Buffer.alloc(360*544),photo=Buffer.alloc(reference.length)
    let seed=919
    for(let i=0;i<reference.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;reference[i]=seed>>>24}
    for(let y=0;y<535;y++)for(let x=0;x<349;x++)photo[y*360+x]=reference[(y+9)*360+x+11]
    const region=[325,500,28,15]
    assert(Math.abs(correlation(reference,photo,region,20,20)-1)<.00002)
    assert(Math.abs(createCorrelation(cv)(reference,photo,region,20,20)-1)<.00002)
})

test('footer matching cannot borrow pixels across the right edge into the next row',async()=>{
    const {cv}=await loadCv(),reference=Buffer.alloc(360*544),photo=Buffer.alloc(reference.length)
    let seed=919
    for(let i=0;i<reference.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;reference[i]=seed>>>24}
    reference.copy(photo,12,0,reference.length-12)
    const region=[325,500,28,15]
    assert(correlation(reference,photo,region,20,20)<.35)
    assert(createCorrelation(cv)(reference,photo,region,20,20)<.35)
})
