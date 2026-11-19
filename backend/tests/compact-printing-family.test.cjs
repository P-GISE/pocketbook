const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createHash}=require('node:crypto')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')

function fixture({count=2,art=.9,mutate=()=>{}}={}){
 const rows=Array.from({length:count},(_,i)=>{const thumbnail=Buffer.from([i+1]);return {rowid:i+1,provider:'tcgdex',language:'ja',external_id:'set-'+i,name:'same name',set_code:'set'+i,printed_number:String(i+1),printed_total:'100',image_url:'https://assets.tcgdex.net/ja/set/'+i+'/high.webp',edge_bits:Buffer.alloc(1),thumbnail,thumbnail_sha256:sha(thumbnail),source_sha256:String(i+1).padStart(64,'0')}})
 mutate(rows)
 const packed=Buffer.alloc(count*(4+64+1152));for(let i=0;i<count;i++)packed.writeUInt32LE(i+1,i*(4+64+1152))
 const module={exports:{}},filename=path.join(__dirname,'../lib/compact-photo-index.js')
 const mocks={
  'node:sqlite':{DatabaseSync:class{prepare(sql){return {get:(...args)=>sql.includes('WHERE rowid=')?rows.find(row=>row.rowid===args[0]):rows.find(row=>!row.missing&&[row.provider,row.language,row.external_id].join(':')===args.join(':'))}}close(){}}},
  'node:fs':{readFileSync:()=>packed},
  './image-features':{fingerprint:async()=>({hash:Array(64).fill(0),rgb:Array(1152).fill(0)})},
  './card-edges':{loadCv:async()=>({cv:{}}),edgeDescriptor:async()=>({bits:Buffer.alloc(1),png:Buffer.alloc(1)}),compareEdges:()=>()=>.7},
  './request-abort':{checkAbort:()=>{}},
  './printing-comparison':{pixels:async bytes=>bytes,createCorrelation:()=>((photo,reference,region)=>photo[0]!==99?art:region[0]===40?.8:region[0]===22?.7:.65)}
 }
 vm.runInNewContext(fs.readFileSync(filename,'utf8'),{require:name=>mocks[name]||require(name),module,exports:module.exports,Buffer,process:{env:{POCKETBOOK_COMPACT_INDEX:'/fixture.sqlite'}}},{filename})
 return {compare:module.exports.comparePhotographedPrinting,rows}
}

test('a regional tie reports source-bound family evidence without returning recognition',async()=>{
 const {compare,rows}=fixture(),input=Buffer.from([99]),reports=[]
 assert.equal(await compare(input,{onFamilyCandidates:value=>reports.push(value)}),null)
 assert.equal(reports.length,1)
 assert.equal(reports[0].photoHash,sha(input))
 assert.deepEqual(JSON.parse(JSON.stringify(reports[0].candidates)),rows.map(row=>({id:[row.provider,row.language,row.external_id].join(':'),sourceHash:row.source_sha256,thumbnailHash:row.thumbnail_sha256})))
 assert.equal(await compare(input,{}),null,'Existing callers still receive no recognition for the tie')
})

test('a tie cannot report a family with different artwork, labels, languages or invalid source bindings',async()=>{
 for(const options of [
  {art:.59},
  {mutate:rows=>{rows[1].name='different name'}},
  {mutate:rows=>{rows[1].language='en'}},
  {mutate:rows=>{rows[1].source_sha256='invalid'}},
  {mutate:rows=>{rows[1].source_sha256=Buffer.from('b'.repeat(64))}},
  {mutate:rows=>{rows[1].source_sha256=rows[0].source_sha256}},
  {count:3,mutate:rows=>{rows[2].missing=true}},
  {count:3,mutate:rows=>{rows[2].thumbnail_sha256='a'.repeat(64)}},
  {count:9}
 ]){
  const {compare}=fixture(options),reports=[]
  assert.equal(await compare(Buffer.from([99]),{onFamilyCandidates:value=>reports.push(value)}),null)
  assert.equal(reports.length,0)
 }
})

test('an unambiguous regional result retains its existing result shape without family evidence',async()=>{
 const {compare}=fixture({count:1}),reports=[]
 const result=await compare(Buffer.from([99]),{onFamilyCandidates:value=>reports.push(value)})
 assert.equal(result.indexCards[0].id,'tcgdex:ja:set-0');assert.equal(reports.length,0)
})

test('the captured Oddish POST exposes both verified regional rivals only as family evidence',{
 skip:!process.env.POCKETBOOK_QA_PAYLOADS||!process.env.POCKETBOOK_COMPACT_INDEX
},async t=>{
 const input=fs.readFileSync(path.join(process.env.POCKETBOOK_QA_PAYLOADS,'ja-oddish.webp.png')),reports=[]
 const result=await require('../lib/compact-photo-index').comparePhotographedPrinting(input,{onFamilyCandidates:value=>reports.push(value)})
 assert.equal(result,null);assert.equal(reports.length,1)
 assert.equal(reports[0].photoHash,sha(input))
 assert.deepEqual(reports[0].candidates.map(row=>row.id).sort(),['tcgdex:ja:SV2a-043','tcgdex:ja:SV4a-001'])
 assert.ok(reports[0].candidates.every(row=>/^[a-f0-9]{64}$/.test(row.sourceHash)&&/^[a-f0-9]{64}$/.test(row.thumbnailHash)))
 t.diagnostic(JSON.stringify(reports[0]))
})
