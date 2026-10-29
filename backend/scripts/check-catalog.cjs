const assert=require('node:assert/strict')
const {getPool,close}=require('../lib/db')
const app=require('../app')
const {closeOcr}=require('../lib/card-ocr')
;(async()=>{
    const server=app.listen(0,'127.0.0.1')
    await new Promise(resolve=>server.once('listening',resolve))
    const base=`http://127.0.0.1:${server.address().port}/api/cards/catalog`
    try {
        const status=await fetch(base+'/status').then(r=>r.json());assert.ok(status.cards>0)
        const {cards}=await fetch(base+'?limit=3').then(r=>r.json());assert.equal(cards.length,3)
        const first=cards[0],response=await fetch(`http://127.0.0.1:${server.address().port}${first.image}`)
        assert.equal(response.headers.get('content-type'),'image/webp')
        const image=Buffer.from(await response.arrayBuffer());assert.ok(image.length>1000)
        const match=await fetch(base+'/match',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:'data:image/webp;base64,'+image.toString('base64')})}).then(r=>r.json())
        assert.equal(match.cards[0].id,first.id);assert.ok(match.cards[0].visualScore>.99)
        const malformed=await fetch(base+'/match',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:'bad'})});assert.equal(malformed.status,400)
        const [[sizes]]=await getPool().query('SELECT COUNT(*) AS images,SUM(OCTET_LENGTH(image_data)) AS bytes FROM card_images')
        console.log(JSON.stringify({cards:status.cards,images:Number(sizes.images),imageBytes:Number(sizes.bytes),matchedCard:first.name,score:match.cards[0].visualScore}))
    }finally{await new Promise(resolve=>server.close(resolve));await closeOcr();await close()}
})().catch(error=>{console.error(error.message);process.exitCode=1})
