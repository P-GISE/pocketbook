const {test}=require('node:test')
const assert=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite')

test('catalog browsing includes metadata without inventing image or edge URLs',async(t)=>{
    const db=require('../lib/db'),original=db.getPool
    const sql=new DatabaseSync(':memory:')
    t.after(()=>sql.close())
    sql.exec(`CREATE TABLE catalog_cards(id INTEGER,official_name TEXT,language_code TEXT,set_name TEXT,set_code TEXT,card_number TEXT,rarity TEXT);
        CREATE TABLE card_images(card_id INTEGER,content_hash TEXT);
        INSERT INTO catalog_cards VALUES(1,'로젤리아','ko','와일드포스','SV5K','001',NULL),(2,'ロゼリア','ja','ワイルドフォース','SV5K','001',NULL);
        INSERT INTO card_images VALUES(2,'abc');`)
    db.getPool=()=>({
        execute:async(query,params)=>[sql.prepare(query).all(...params)],
        getConnection:async()=>({query:async()=>[[]],release(){}})
    })
    delete require.cache[require.resolve('../routes/catalog')]
    let router
    try{router=require('../routes/catalog')}finally{db.getPool=original}
    const handler=router.stack.find(layer=>layer.route?.path==='/').route.stack[0].handle
    let response
    await handler({query:{q:'로젤리아'}},{json:body=>{response=body}},error=>{throw error})
    assert.equal(response.cards.length,1)
    assert.equal(response.cards[0].name,'로젤리아')
    assert.equal(response.cards[0].image,null)
    assert.equal(response.cards[0].edgeImage,null)
    await handler({query:{}},{json:body=>{response=body}},error=>{throw error})
    assert.equal(response.cards.length,2)
    assert.equal(response.cards[1].image,'/api/cards/catalog/2/image?v=abc')
})
