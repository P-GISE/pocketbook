const {test}=require('node:test')
const assert=require('node:assert/strict')
const {extractCardEvidence,compareCardEvidence}=require('../lib/card-text-evidence')
const read=(title='',footer='',body='',confidence=90)=>extractCardEvidence({title,footer,body,titleConfidence:confidence,footerConfidence:confidence,bodyConfidence:confidence})

test('HP requires an adjacent HP label and an independently reliable title',()=>{
 assert.equal(read('리자몽 VSTAR HP 280').hp,280)
 assert.equal(read('リザードン HP280').hp,280)
 assert.equal(read('Charizard 280 HP').hp,280)
 assert.equal(read('Charizard 280','015/100','HP 320').hp,null)
 assert.equal(read('HP 280 HP 310').hp,null)
 assert.equal(extractCardEvidence({title:'HP280',confidence:99,footerConfidence:95}).hp,null)
 assert.equal(read('HP280','','',40).hp,null)
})
test('printed fractions and adjacent set codes compare without provider aliases',()=>{
 const ko=read('HP280','s9 F 015/100 RRR'),en=read('HP280','TEF EN 015/100')
 assert.equal(ko.number,'15');assert.equal(ko.total,'100');assert.equal(ko.set,'S9');assert.equal(en.set,'TEF')
 assert.equal(compareCardEvidence(ko,en).setConflict,true)
 assert.equal(compareCardEvidence(en,read('HP280','TEF EN 015/100')).setMatch,true)
 assert.equal(compareCardEvidence(ko,read('HP280','s9 F 016/100')).numberConflict,true)
 assert.equal(compareCardEvidence(ko,read('HP280','s9 F 015/023')).numberConflict,true)
 assert.equal(compareCardEvidence(ko,read('HP280','s9 F 016/100','',20)).numberConflict,false)
 assert.equal(read('','2022 Pokemon 015/100').set,null)
 assert.equal(read('','s9 015/100 016/100').number,null)
})
test('body evidence is bounded, multilingual and excludes shared boilerplate',()=>{
 for(const text of ['폭렬파이어 130\n스타블레이즈 320','ばくれつファイヤー 130\nスターブレイズ 320','Explosive Fire 130\nStar Blaze 320']){
  assert.equal(compareCardEvidence(read('','',text),read('','',text)).bodyMatch,true)
 }
 const common='Flip a coin. If heads, this attack does 30 more damage.\nYour opponent’s Active Pokémon is now Burned.\n이 포켓몬에게 붙어 있는 에너지를 버린다.\nこのポケモンについているエネルギーをトラッシュする。'
 assert.equal(compareCardEvidence(read('','',common),read('','',common)).bodyMatch,false)
 for(const text of ['Tackle\nScratch\nGrowl','몸통박치기\n울음소리','たいあたり\nひっかく'])assert.equal(compareCardEvidence(read('','',text),read('','',text)).bodyMatch,false)
 assert.equal(compareCardEvidence(read('','', 'Explosive Fire'),read('','','Explosive Fire')).bodyMatch,false)
 assert.ok(read('','','Distinctive Move\n'.repeat(10000)).bodyTokens.length<=32)
 assert.equal(compareCardEvidence(read('','','Explosive Fire\nStar Blaze'),read('','','Explosive Fire\nStar Blaze',30)).bodyMatch,false)
})

test('Japanese description words above the printed fraction cannot become a set conflict',()=>{
 const footer='Illus. 00000\nか ぐ わ し い to Hot 相手 を Boe\n\nいばら の ムチ で 涼し < 打ち つけ る 。\n\n回 002/071 U'
 const query=read('',footer),reference=read('','SV5K G 002/071 U')
 assert.equal(query.set,null);assert.equal(query.number,'2');assert.equal(query.total,'71')
 assert.equal(compareCardEvidence(query,reference).numberMatch,true);assert.equal(compareCardEvidence(query,reference).setConflict,false)
})

test('illustrator names and descriptive text are not printed set metadata',()=>{
 for(const footer of ['Illus. Soyo Ota\n002/071 U','かぐわしい to Hot 相手 を Boe 002/071 U'])assert.equal(read('',footer).set,null)
})

test('same-line printing metadata keeps regulation marks, language tags and set identity',()=>{
 for(const [footer,set] of [['G SV5K 002/071 U','SV5K'],['s9 F 015/100 RRR','S9'],['TEF EN 015/100','TEF'],['M3 061/080 RR','M3'],['swsh9 061/172','SWSH9'],['回 SV5K G 002/071 U','SV5K'],['BRS EN 001/172','BRS']])assert.equal(read('',footer).set,set)
 assert.equal(compareCardEvidence(read('','M3 061/080'),read('','M4 061/080')).setConflict,true)
})
test('missing evidence remains neutral and matching HP never removes a printed conflict',()=>{
 const result=compareCardEvidence(read('HP280','s9 015/100'),read('HP280','s9 016/100'))
 assert.equal(result.hpMatch,true);assert.equal(result.numberConflict,true)
 assert.deepEqual(compareCardEvidence(read(),read()),{hpMatch:false,bodyMatch:false,numberMatch:false,setMatch:false,numberConflict:false,setConflict:false})
})
