const {test}=require('node:test')
const assert=require('node:assert/strict')
const sharp=require('sharp')
const {textEvidence}=require('../lib/recognition')

test('explicit low footer confidence cannot create a number match or conflict',()=>{
 const card={name:'Pineco',number:'2',total:162}
 for(const footer of ['002/162','002/100']){
  const evidence=textEvidence({title:'Pineco',footer,footerConfidence:35},card)
  assert.equal(evidence.numberMatch,false);assert.equal(evidence.numberConflict,false)
 }
 assert.equal(textEvidence({title:'Pineco',footer:'002/100',footerConfidence:90},card).numberConflict,true)
})
test('a clear single-line different name is a conflict while low-confidence or missing titles stay neutral',()=>{
 const card={name:'Charizard',number:'4',total:102}
 assert.equal(textEvidence({title:'Pikachu HP70',titleConfidence:95,footer:''},card).nameConflict,true)
 assert.equal(textEvidence({title:'Pikachu HP70',titleConfidence:30,footer:''},card).nameConflict,false)
 assert.equal(textEvidence({title:'',titleConfidence:95,footer:''},card).nameConflict,false)
 assert.equal(textEvidence({title:'피카츄 HP70',titleConfidence:95,footer:''},{name:'나오하',number:'4',total:23}).nameConflict,true)
})
test('high-confidence generic card labels and logos cannot veto visual identity as another name',()=>{
 for(const title of ['BASIC','TRAINER','VSTAR','Stage 1','기본','진화','トレーナーズ']){
  assert.equal(textEvidence({title,titleConfidence:95,footer:''},{name:'Pineco',number:'2',total:162}).nameConflict,false,title)
 }
})

test('verified OCR title hints corroborate the name without rewriting the original evidence',()=>{
 const ocr={title:'HP70\nnoise',titleHint:'나 로 테',footer:'005/023'},card={name:'나로테',number:'5',total:23}
 const evidence=textEvidence(ocr,card)
 assert.equal(evidence.nameScore,1);assert.equal(evidence.numberMatch,true)
 assert.equal(ocr.title,'HP70\nnoise');assert.equal(ocr.titleHint,'나 로 테')
 assert.equal(textEvidence({title:'나오하',titleHint:'Charizard',footer:''},{name:'Charizard',number:'4',total:102}).nameScore,0)
 assert.equal(textEvidence({title:'',titleHint:'VSTAR',footer:''},{name:'VSTAR',number:'4',total:102}).nameScore,0)
})

test('long Katakana OCR allows one raw glyph error without rewriting the text',()=>{
 const ocr={title:'unreadable\nトド 回 クツ キ',footer:''},card={name:'トドロクツキ',number:'51',total:71}
 const evidence=textEvidence(ocr,card);assert.equal(evidence.nameScore,.8);assert.equal(evidence.fuzzyName,true);assert.equal(ocr.title,'unreadable\nトド 回 クツ キ')
 assert.equal(textEvidence({...ocr,title:'トドロクツキ'},card).fuzzyName,false)
 for(const [name,title] of [['トドロクツキ','トド回クシキ'],['ロゼリア','ロセリア'],['로젤리아','로젤리야'],['タケルライコex','タケルライコる']])assert.equal(textEvidence({title,footer:''},{...card,name}).nameScore,0)
})
const {edgeDescriptor,edgeSimilarity}=require('../lib/card-edges')
test('OCR uses the name and collector fraction, never treating arbitrary HP as card number',()=>{
    const card={name:'Charizard',number:'4',total:102}
    const exact=textEvidence({title:'Charizard 120 HP',footer:'4/102'},card)
    assert.equal(exact.nameScore,1);assert.equal(exact.numberMatch,true);assert.equal(exact.score,1)
    assert.equal(textEvidence({title:'120 HP',footer:'100'},card).score,0)
    assert.ok(textEvidence({title:'Charizard',footer:'6/102'},card).score<exact.score)
    assert.ok(textEvidence({title:'Charizard',footer:''},{...card,name:'Charmeleon'}).score<exact.score)
    assert.equal(textEvidence({title:'',footer:''},card).score,0)
})

test('OCR preserves Korean and Japanese names, including split text and composed Hangul',()=>{
    for(const [name,title] of [['로젤리아','로 젤 리 아 HP 70'],['タケルライコex','タケルライコ ex 240 HP'],['날뛰는우레 ex','날뛰는우레 ex HP240']]){
        const evidence=textEvidence({title,footer:'001/071'},{name,number:'1',total:71})
        assert.equal(evidence.nameScore,1,name)
        assert.equal(evidence.score,1,name)
    }
    assert.equal(textEvidence({title:'로젤리아'.normalize('NFD'),footer:''},{name:'로젤리아',number:'1',total:71}).nameScore,1)
    assert.equal(textEvidence({title:'タケルライコex',footer:''},{name:'날뛰는우레 ex',number:'1',total:71}).nameScore,0)
    assert.equal(textEvidence({title:'HP 70',footer:''},{name:'로젤리아',number:'1',total:71}).nameScore,0)
})

test('single-syllable Korean names require an exact title rather than a substring',()=>{
    const card={name:'뮤',number:'1',total:71}
    assert.equal(textEvidence({title:'뮤 HP70',footer:''},card).nameScore,1)
    assert.equal(textEvidence({title:'뮤츠 HP70',footer:''},card).nameScore,0)
})
test('OpenCV Canny features match identical outlines and blank frames provide no evidence',async()=>{
    const input=await sharp(Buffer.from('<svg width="256" height="360"><rect width="256" height="360" fill="white"/><circle cx="100" cy="120" r="60" fill="black"/><path d="M40 220 L200 260 L50 300 Z" fill="black"/></svg>')).png().toBuffer()
    const a=await edgeDescriptor(input)
    assert.equal(a.bits.length,2880)
    assert.equal(edgeSimilarity(a.bits,a.bits),1)
    const blank=await edgeDescriptor(await sharp({create:{width:256,height:360,channels:3,background:'#fff'}}).png().toBuffer())
    assert.equal(edgeSimilarity(a.bits,blank.bits),0)
})
