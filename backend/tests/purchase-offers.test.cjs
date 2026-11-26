const {test}=require('node:test'),assert=require('node:assert/strict')
const {lowestOffers,purchaseOffers,fullcompOffers,fullcompCollectionOffers}=require('../lib/purchase-offers')

test('Fullcomp collection verifies exact printing, available stock and domestic shipping bands',()=>{
    const key='tcgdex:ja:M6a-160'
    const [{handle,name}]=require('../lib/fullcomp-m6a-market.json')[key]
    const product={handle,title:name,variants:[
        {id:1,title:'中古B',available:false,price:'100'},
        {id:2,title:'中古B',available:true,price:'1344'},
        {id:3,title:'中古A',available:true,price:'5000'},
        {id:4,title:'中古A',available:true,price:'0'}
    ]}
    const rows=fullcompCollectionOffers([product],1000).get(key)
    assert.deepEqual(rows.map(row=>[row.priceMinor,row.shippingMinor]),[[1344,250],[5000,0]])
    assert.deepEqual(fullcompCollectionOffers([{...product,title:name.replace('/103','/100')}],1000).get(key),[])
})
const {mkdtemp,writeFile,rename,rm}=require('node:fs/promises')
const {tmpdir}=require('node:os'),{join}=require('node:path')

test('verified catalog feed updates after an atomic replacement and isolates printings',async()=>{
    const directory=await mkdtemp(join(tmpdir(),'pocketbook-offers-'))
    const path=join(directory,'offers.json')
    const previous=process.env.POCKETBOOK_VERIFIED_OFFERS_FILE
    process.env.POCKETBOOK_VERIFIED_OFFERS_FILE=path
    const query={key:'tcgdex:en:base1-63',country:'US',grade:'raw'}
    const offer={...query,currency:'USD',seller:'Example',url:'https://example.com/item',
        priceMinor:400,shippingMinor:100,available:true,expiresAt:Date.now()+60000}
    try{
        await writeFile(path,JSON.stringify([offer,{...offer,key:'tcgdex:ja:base1-63',priceMinor:1}]))
        assert.equal((await purchaseOffers(query)).totals[0].amountMinor,500)
        const replacement=join(directory,'next.json')
        await writeFile(replacement,JSON.stringify([{...offer,priceMinor:800}]))
        await rename(replacement,path)
        assert.equal((await purchaseOffers(query)).totals[0].amountMinor,900)
        await writeFile(path,'invalid')
        assert.equal((await purchaseOffers(query)).status,'unavailable')
    }finally{
        if(previous===undefined)delete process.env.POCKETBOOK_VERIFIED_OFFERS_FILE
        else process.env.POCKETBOOK_VERIFIED_OFFERS_FILE=previous
        await rm(directory,{recursive:true,force:true})
    }
})

test('compares shipping totals only for an exact purchasable printing and destination',()=>{
    const row={key:'pokemon-korea:ko:BS2023001092m',country:'US',grade:'psa-10',
        currency:'USD',seller:'Example',url:'https://example.com/listing',available:true,
        expiresAt:2000,priceMinor:500,shippingMinor:200}
    const result=lowestOffers([row,{...row,priceMinor:600,shippingMinor:0},
        {...row,priceMinor:1,shippingMinor:null},{...row,key:row.key.slice(0,-1),priceMinor:1},
        {...row,country:'KR',priceMinor:1},{...row,grade:'raw',priceMinor:1},
        {...row,expiresAt:1000,priceMinor:1},{...row,available:false,priceMinor:1},
        {...row,url:'javascript:alert(1)',priceMinor:1},{...row,currency:'EUR'}],
    {...row,now:1000})
    assert.deepEqual(result.totals.map(x=>[x.currency,x.amountMinor]),[['USD',600],['EUR',700]])
    assert.deepEqual(result.shippingUnknown.map(x=>x.amountMinor),[1])
})

test('Fullcomp uses the exact print, in-stock condition and Japan shipping',()=>{
    const name='[M6a]ピカチュウ&ゼクロムGX【No Mark】160/103'
    const offers={availability:'http://schema.org/InStock',priceCurrency:'JPY',price:'1344',
        url:'https://shopping.fullcomp.jp/products/pdwdfh2dwb80?variant=67987366805598'}
    const page=product=>'<script type="application/ld+json">'+JSON.stringify(product)+'</script>'
    const product={'@type':'ProductGroup',name,hasVariant:[{name:name+' - 中古B',offers},
        {name:name+' - 中古A',offers:{...offers,availability:'http://schema.org/OutOfStock'}},
        {name:name.replace('160','159')+' - 中古A',offers}]}
    const rows=fullcompOffers(page(product),1000)
    const query={key:'tcgdex:ja:M6a-160',grade:'raw',country:'JP',now:1000}
    assert.equal(rows.length,1)
    assert.equal(lowestOffers(rows,query).totals[0].amountMinor,1594)
    assert.deepEqual(lowestOffers(rows,{...query,country:'KR'}).totals,[])
    assert.throws(()=>fullcompOffers(page({...product,name:name.replace('160','159')}),1000))
})

test('KREAM product links bind the exact raw finish and do not become priced offers',async()=>{
    const key='pokemon-korea:ko:BS2023001092'
    const read=(key,grade='raw')=>purchaseOffers({key,country:'US',grade})
    const raw=await read(key),mirror=await read(key+'m')
    assert.equal(raw.productLinks[0].url,'https://kream.co.kr/products/805318')
    assert.equal(mirror.productLinks[0].url,'https://kream.co.kr/products/805317')
    assert.ok(raw.totals.every(offer=>offer.url!==raw.productLinks[0].url||offer.shippingMinor!==null))
    assert.deepEqual((await read(key,'psa-10')).productLinks,[])
    assert.deepEqual((await read('pokemon-korea:ko:BS2024019152m')).productLinks,[])
})
