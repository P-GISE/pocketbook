const {createHash}=require('node:crypto')
const {setTimeout:sleep}=require('node:timers/promises')
const manifest=require('./foilcity-expanded-map.json')
const origin='https://foilcitycards.com',source='foilcity-expanded',ttl=300000,maxAge=48*3600000
const digest=x=>createHash('sha256').update(x).digest('hex')
function decode(s){return s.replace(/&(?:amp|quot|apos|lt|gt|nbsp|eacute);|&#(?:x[0-9a-f]+|[0-9]+);/gi,x=>{const map={'&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>','&nbsp;':' ','&eacute;':'é'};if(map[x])return map[x];if(x.startsWith('&#'))return String.fromCodePoint(x[2].toLowerCase()==='x'?parseInt(x.slice(3,-1),16):Number(x.slice(2,-1)));return x})}
const text=s=>decode(s.replace(/<[^>]+>/g,'')).trim()
function attr(tag,name){const m=tag.match(new RegExp('(?:\\s|^)'+name+'=(["\\\'])([\\s\\S]*?)\\1'));return m?decode(m[2]):null}
function integer(x,zero=false){if(!Number.isSafeInteger(x)||x<(zero?0:1)||x>99999999)throw Error('Invalid FoilCity integer amount or stock');return x}
function money(n){return '$'+String(Math.floor(n/100)).replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+String(n%100).padStart(2,'0')+' CDN'}
const typographyPairs={
 'tcgdex:en:bw11-100':['Black Kyurem EX','Black Kyurem-EX'],
 'tcgdex:en:bw11-44':['Kyurem EX','Kyurem-EX'],
 'tcgdex:en:bw11-52':['Zekrom EX','Zekrom-EX'],
 'tcgdex:en:bw4-94':['Shaymin EX','Shaymin-EX'],
 'tcgdex:en:bw6-71':['Terrakion EX','Terrakion-EX'],
 'tcgdex:en:bw6-85':['Rayquaza EX','Rayquaza-EX'],
 'tcgdex:en:swsh9-169':['Cynthia’s Ambition',"Cynthia's Ambition"]
}
const additionalTypographyPairs={
 'tcgdex:en:me02.5-237':['Hop’s Trevenant',"Hop's Trevenant",'237/217','35cd210a9bb065aadde3ddb256f359c6315c59b31f36a646ce37fd1f44807a1d'],
 'tcgdex:en:me02.5-239':['Team Rocket’s Dugtrio',"Team Rocket's Dugtrio",'239/217','40532272ce925a82aeb1fb4dc0efe98f0f1ef0ea98591c04a593b8c1a89d0789'],
 'tcgdex:en:me02.5-249':['Larry’s Staraptor',"Larry's Staraptor",'249/217','1b2ca7d17c4da4a6cfb27a38f53539806b1415ad7d330ff78374efac9e3e03d2'],
 'tcgdex:en:me02.5-286':['N’s Zoroark ex',"N's Zoroark ex",'286/217','fa9163a9d5c385dcd1e08f474e8266d6d8dd56e57dad7b5ea26329e72325dd58'],
 'tcgdex:en:me04-120':['AZ’s Tranquility',"AZ's Tranquility",'120/086','dda62f4cb7fc6e5d8e61663104d967c54ad24f36a92288354dc60298bb04ff87']
}
function reviewedTypography(r){
 const l=r.languageProof,t=r.literalTypographyReview,additional=additionalTypographyPairs[r.catalogKey]
 if(!t)return !additional&&l.printedName===r.name&&l.printedCollectorNumber===r.printedNumber+'/'+r.printedTotal
 const pair=typographyPairs[r.catalogKey]||additional,printed=r.catalogKey==='tcgdex:en:bw4-94'?'094/99':r.printedNumber+'/'+r.printedTotal
 if(additional&&(printed!==additional[2]||l.imageSha256!==additional[3]))return false
 return !!pair&&pair[0]===l.printedName&&pair[1]===r.name&&l.printedCollectorNumber===printed&&t.review==='foilcity-physical-literal-20261130'&&
 t.printedName===l.printedName&&t.canonicalName===r.name&&t.printedNumber===printed&&t.catalogNumber===r.printedNumber+'/'+r.printedTotal&&t.imageSha256===l.imageSha256
}
function reviewedSetTitle(r){
 if(!r.sourceTitle.endsWith('(Pokémon 151)'))return !r.literalSetAliasReview
 const t=r.literalSetAliasReview
 return ['tcgdex:en:sv03.5-181','tcgdex:en:sv03.5-199'].includes(r.catalogKey)&&r.setCode==='sv03.5'&&r.setName==='151'&&r.printedTotal==='165'&&
 t?.review==='foilcity-sv03.5-151-20261130'&&t.sourceTitleSet==='Pokémon 151'&&t.sourceDetailSet==='151'&&t.primarySet==='151'&&t.printedTotal==='165'&&/^[a-f0-9]{64}$/.test(t.sourceHTMLSha256)
}
const sourceTitleReviews={
 'tcgdex:en:swsh7-169':{title:'Flareon V (Full Art) - 169/203 (Evolving Skies)',name:'Flareon V',setCode:'swsh7',setName:'Evolving Skies',printed:'169/203',productId:8334,url:'https://foilcitycards.com/products/flareon-v-full-art-169-203-evolving-skies/',imageSha256:'41d3362de3a41f047a06743776784b165a9220a4036daaf69baf2d6c39f22eee'},
 'tcgdex:en:sv08.5-159':{title:'Sandy Shock EX - 159/131 (Prismatic Evolutions)',name:'Sandy Shocks ex',setCode:'sv08.5',setName:'Prismatic Evolutions',printed:'159/131',productId:9690,url:'https://foilcitycards.com/products/sandy-shock-ex-159-131-prismatic-evolutions/',imageSha256:'e55bb27689f2a41078304b2ee8762fdb0da65c978df2a553716db7d90c076ec8'}
}
function reviewedSourceTitle(r){
 const expected=sourceTitleReviews[r.catalogKey],t=r.literalSourceTitleReview
 if(!expected)return !t
 return !!t&&t.review==='foilcity-source-title-finite-20261130'&&r.sourceTitle===expected.title&&r.name===expected.name&&r.setCode===expected.setCode&&r.setName===expected.setName&&
 r.printedNumber+'/'+r.printedTotal===expected.printed&&r.productId===expected.productId&&r.sourceURL===expected.url&&r.languageProof.imageSha256===expected.imageSha256&&
 t.sourceTitle===expected.title&&t.canonicalName===expected.name&&t.printedNumber===expected.printed&&t.imageSha256===expected.imageSha256
}
const specialFoilReviews={
 'tcgdex:en:sv08-249':{"name":"Counter Gain","setCode":"sv08","setName":"Surging Sparks","printed":"249/191","foil":"gold","foilLiteral":"\"gold\"","productId":6731,"url":"https://foilcitycards.com/products/counter-gain-249-191/","title":"Counter Gain - 249/191 (Surging Sparks)","imageUrl":"https://foilcitycards.com/site/assets/files/6731/593856_in_1000x1000.600x0.jpg","imageSha256":"bfa14f318a09db894f2780b7a15de613eb0b314b1ce1cd9bbe88a47d540d9037","cardSha256":"af52e807707e23d70f3206a9fc644b3d0c932d8b91fca454ebc32c712e3936d9","setSha256":"f56b6bdc59d21898ad2d44325c424564c4496cecb7c2e1270afc8768167b5a32","htmlSha256":"c5c580384282a59c684ee625b242e302926ec855322a458354205cc432a53bca"},
 'tcgdex:en:sv08-250':{"name":"Gravity Mountain","setCode":"sv08","setName":"Surging Sparks","printed":"250/191","foil":"gold","foilLiteral":"\"gold\"","productId":13764,"url":"https://foilcitycards.com/products/gravity-mountain-250-191-surging-sparks/","title":"Gravity Mountain - 250/191 (Surging Sparks)","imageUrl":"https://foilcitycards.com/site/assets/files/13764/593857_in_1000x1000.600x0.jpg","imageSha256":"8b5fe78b0d64121851af2ee639f067a296afa5b8b85d1743708b50fe63edd2f9","cardSha256":"62e343671fe7d9d522257654086ef455a95f8abf4a04c822242b86de3e7e0044","setSha256":"f56b6bdc59d21898ad2d44325c424564c4496cecb7c2e1270afc8768167b5a32","htmlSha256":"4d7c3ef2501d93d6b0f903d27042602138bf859fe9a5264e231fd8412c146a35"},
 'tcgdex:en:sv08.5-178':{"name":"Walking Wake ex","setCode":"sv08.5","setName":"Prismatic Evolutions","printed":"178/131","foil":"gold","foilLiteral":"\"gold\"","productId":8161,"url":"https://foilcitycards.com/products/walking-wake-ex-178-131-prismatic-evolutions/","title":"Walking Wake EX - 178/131 (Prismatic Evolutions)","imageUrl":"https://foilcitycards.com/site/assets/files/8161/1600_-_2026-09-23t122316_660.600x0.jpg","imageSha256":"f545a503b235ab4c89ee56e603b5e61bd486591f19f2740fd60373359ce9cd3d","cardSha256":"a6ae71cfb29d3e955dcac074784073784005f4f0bc1da1efd879aabcda9bc5f3","setSha256":"3b8b43caf30872f188b5d8bd01c9ea520141f281de5f7fe044c4ec66419f2931","htmlSha256":"7938eea5c00313b2ef9f763b3612207876628cca9f2be34685d78a69d5b10a68"},
 'tcgdex:en:swsh12-207':{"name":"Serena","setCode":"swsh12","setName":"Silver Tempest","printed":"207/195","foil":"rainbow","foilLiteral":"'rainbow'","productId":6682,"url":"https://foilcitycards.com/products/serena-207-195/","title":"Serena - 207/195 (Silver Tempest)","imageUrl":"https://foilcitycards.com/site/assets/files/6682/1600_-_2026-09-11t143519_234.600x0.jpg","imageSha256":"3c0e1826f123c08b8331e6068e411e4f59ef8bd62a66ff4e26c6a43c49602365","cardSha256":"00b6465186ef113e52a9200a6dd861daa29ac9df2e207678f7479afdea7e5b01","setSha256":"5006fe1dc425069add3821c0954f2f60ea137e011d43ce76d64a0fcaac1bb410","htmlSha256":"6706b4bd178240ed729347668783cf2e81c9fce3e9539d6793ff10b9274feaf2"},
 'tcgdex:en:swsh2-195':{"name":"Inteleon VMAX","setCode":"swsh2","setName":"Rebel Clash","printed":"195/192","foil":"rainbow","foilLiteral":"'rainbow'","productId":13541,"url":"https://foilcitycards.com/products/inteleon-vmax-secret-195-192-rebel-clash/","title":"Inteleon VMAX - 195/192 (Rebel Clash)","imageUrl":"https://foilcitycards.com/site/assets/files/13541/1600_53.600x0.jpg","imageSha256":"e080262c2b1091928f5ccc91e5c381ea70c125b396316bac69ebdae50b727b3a","cardSha256":"f67cbc8ce8e04f75c3158420cd6c7a44db472b4ac0f789f29bdabcd4b7a86888","setSha256":"ba70618ebe73201abd02861728e87b10a3d64b377502af9d7992332afc21fb45","htmlSha256":"de5daa89de8163c177cccb443c9f228153c9528cdbb48481bbdac7a54299b75f"},
 'tcgdex:en:swsh9-174':{"name":"Charizard VSTAR","setCode":"swsh9","setName":"Brilliant Stars","printed":"174/172","foil":"rainbow","foilLiteral":"'rainbow'","productId":13260,"url":"https://foilcitycards.com/products/charizard-vstar-174-172-brilliant-stars/","title":"Charizard VSTAR - 174/172 (Brilliant Stars)","imageUrl":"https://foilcitycards.com/site/assets/files/13260/263893_in_1000x1000.600x0.jpg","imageSha256":"7c7eca31147f4bc4649180e178dc4b3dc2c90134b9a2ff3cbb275e43622a6133","cardSha256":"24d384c84768f6f3df2cb6815cb64eeb5fc0adc8663b0138f7b8a7385fe174ef","setSha256":"98afa18dd5e197023b6ab8854ebf887d487afe1f3e571c050bc7eb1d0d527dc0","htmlSha256":"215c4f90ac333fbd294c5bc8d02670409422cf7d2d6e0952fb28b6e38a0fd660"},
 'tcgdex:en:swsh9-175':{"name":"Whimsicott VSTAR","setCode":"swsh9","setName":"Brilliant Stars","printed":"175/172","foil":"rainbow","foilLiteral":"'rainbow'","productId":13987,"url":"https://foilcitycards.com/products/whimsicott-vstar-175-172-brilliant-stars/","title":"Whimsicott VSTAR - 175/172 (Brilliant Stars)","imageUrl":"https://foilcitycards.com/site/assets/files/13987/1600_70.600x0.jpg","imageSha256":"8fd8090790a39ff26d52a06b4e841fe286a70d2ef341ff97e79d56cf1b75720f","cardSha256":"4aa62d00e7a982a9764ed89d6b661064d5835e9bf9df2966e177f890a0ab0f7e","setSha256":"98afa18dd5e197023b6ab8854ebf887d487afe1f3e571c050bc7eb1d0d527dc0","htmlSha256":"ce311b4cac87f48637400893f14c2ce7b6620bc19507fb9d92bbd4724bbe813d"},
}
function reviewedSpecialFoil(r){
 const e=specialFoilReviews[r.catalogKey],t=r.specialFoilReview,p=r.primary,l=r.languageProof,v=p?.variantEntries?.[0]
 return !!e&&!!t&&t.review==='foilcity-special-foil-20261130'&&t.foil===e.foil&&t.declaredFoil===e.foil&&
 r.name===e.name&&r.setCode===e.setCode&&r.setName===e.setName&&r.printedNumber+'/'+r.printedTotal===e.printed&&
 r.productId===e.productId&&r.sourceURL===e.url&&r.sourceTitle===e.title&&l?.imageAlt===e.title&&l?.imageUrl===e.imageUrl&&
 l.imageSha256===e.imageSha256&&t.imageSha256===e.imageSha256&&p?.sourceSha256===e.cardSha256&&t.sourceCardSha256===e.cardSha256&&
 p?.set?.sha256===e.setSha256&&t.sourceSetSha256===e.setSha256&&t.sourceHTMLSha256===e.htmlSha256&&t.printedName===e.name&&t.printedNumber===e.printed&&
 p.variantModel==='typed-array'&&Array.isArray(p.variantEntries)&&p.variantEntries.length===1&&v.type==='holo'&&v.foilLiteral===e.foilLiteral&&
 v.size===null&&v.stampLiteral===null&&v.subtypeLiteral===null&&Object.keys(v).every(k=>['type','size','stampLiteral','foilLiteral','subtypeLiteral','propertyKeys'].includes(k))&&
 Array.isArray(v.propertyKeys)&&v.propertyKeys.length===3&&['type','foil','thirdParty'].every(k=>v.propertyKeys.includes(k))
}
// Exact official-image reviews retain their original stamped or legacy variant metadata.
const finitePrintingDigests={
 'tcgdex:en:30th-133':'3dcced84a2fa85315f200577efe3608f3902d29bb06add961636a004068c995f',
 'tcgdex:en:30th-136':'b3df7d90fe2fea7b576013187584a637ef81d9c735437f4cae45c72f9221747c',
 'tcgdex:en:30th-145':'07851b649c7b1b1dca95b52f8edbfbb514eb7150c977dd7cd2568d2cd0598301',
 'tcgdex:en:g1-17':'5b24524149c76070a78ab06a4835d89a6ea90fb585d19f61f3adf8ca93461159',
 'tcgdex:en:g1-18':'7155f2c47118991f45640e43454a68d2fd94eb5103fa10eba708acb7b3655c2f',
 'tcgdex:en:sm10-1':'d02cdc05612549181818df3fcf99956ce47347c7f7d035728c0ebc35126e366e',
 'tcgdex:en:sm10-120':'51c5b2478660105c91eb3fd31ff60b634bced6b697b6d7fdd23edd96b591ad9c',
 'tcgdex:en:sm10-130':'56fd5e0dae7bdcf30b2c3dd61ffc7d2a3f089b070131e095cf270b5cd5aca655',
 'tcgdex:en:sm10-20':'1a475f535e96d7f01c368b46421874b364d9262966f453e851a1f2007ae95d72',
 'tcgdex:en:sm10-61':'b92438bc7692da5c1872bd1519fa735161bb8444857c8d2ac9487c1792e211b5',
 'tcgdex:en:sm10-82':'ca08d31de111d6583afb74f9e0666bc8bca7c8465f6b849293e95a83496e23ce',
 'tcgdex:en:sm12-158':'f292522f0a665651ac9cb5052aa067c31bcec9f4ff28c767e5ab0c6f5b167953',
 'tcgdex:en:sm12-210':'01a1dc091b21987628c5a6944543eb49ba28fccddb8196775d533dc9dc8008d2',
 'tcgdex:en:sm12-22':'537259cefda8ade18940bba303565ee969aa3ffeb679c100f661915801d5651e',
 'tcgdex:en:sm4-74':'ee8e3b2e7153a7a5df8425e42c981c9e531780f50005689f57571eb5a871f88d',
 'tcgdex:en:sm7.5-65':'b9dba62cd89991cb256ef7380bf57807ad0f8464f3c90f567661d72742fea34e',
 'tcgdex:en:sm8-130':'c2c2bd4c0566564a9d60e3bfbc4841df059a6ab204dbf205511979a74ed29db3',
 'tcgdex:en:sm9-1':'d8e93c8c687fa2687e1568cca04db53a65b832312bb4a440726df15a4187cff8',
 'tcgdex:en:sm9-53':'301566acd914f1081e6b9ce17a21eaf3e735b336a7ca0d5e960454fa446e863a',
 'tcgdex:en:xy11-78':'780869b01d1c814ed0762721e47ac84c618d5b4a7250984768853ead9ecfc663',
 'tcgdex:en:xy12-104':'6d0385b31b7dfd8e1365c4353d4b964882cbdc514a63e6a2c976768caf8b605d',
 'tcgdex:en:xy9-122':'464e0a61fda82077fb4bff1f58424abd155108ece6bdb7100eddf2c64205e6e4',
 'tcgdex:en:30th-129':'6cf88c6e4cf6ba41abca45c3bc22e47187e35a79ee872a81f130b075b626f3f3',
 'tcgdex:en:30th-132':'6b9ca8dfedf01df6246652e9787837d5d20d439de74b182276bef09da5f054c7',
 'tcgdex:en:30th-140':'b3f3daea54622fc1d422d8ab223e7032ae3e363c8a5a6852212e722e5a4da90b',
 'tcgdex:en:30th-141':'32942770590737e0c287dc5c9db8609110e773317e5a5808cf4764c28a9f4b79',
 'tcgdex:en:swsh3.5-23':'fc08a330e15209319640194935d66f77b3e3fc44495925d4c8f842a5bde848eb'
}
function validRef(r){
 const p=r?.primary,l=r?.languageProof
 if(finitePrintingDigests[r?.catalogKey]||r?.finitePrintingReview)return !!finitePrintingDigests[r?.catalogKey]&&digest(JSON.stringify(r))===finitePrintingDigests[r.catalogKey]
 return r?.language==='en'&&/^tcgdex:en:[\w.-]+$/.test(r.catalogKey)&&r.catalogKey==='tcgdex:en:'+p?.id&&p?.setId===r.setCode&&p?.nativeLiteralNameEn===r.name&&p?.set?.nameEn===r.setName&&
 Number(r.printedNumber)===Number(p?.localId)&&Number(r.printedTotal)===Number(p?.set?.officialCountLiteral)&&
 r.finish==='h'&&((specialFoilReviews[r.catalogKey]||r.specialFoilReview)?reviewedSpecialFoil(r):Array.isArray(p?.variantEntries)&&p.variantEntries.filter(v=>v.type==='holo').length===1&&
 (p.variantEntries.length===1||/\(Holofoil\)/i.test(r.sourceTitle))&&p.variantEntries.every(v=>Array.isArray(v.propertyKeys)&&v.propertyKeys.every(k=>['type','thirdParty','size'].includes(k))&&!v.stampLiteral&&!v.foilLiteral&&!v.subtypeLiteral&&[null,'standard'].includes(v.size)))&&
 Number.isSafeInteger(r.productId)&&r.productId>0&&Number.isSafeInteger(r.conditionId)&&r.conditionId>0&&r.condition==='NM - Near Mint'&&
 /^https:\/\/foilcitycards[.]com\/products\/[-a-z0-9]+\/$/.test(r.sourceURL)&&
 l?.status==='verified_match'&&l.language==='English'&&Number(l.productId)===r.productId&&l.productUrl===r.sourceURL&&l.merchantTitle===r.sourceTitle&&l.productTitleMatchedToImageAlt===true&&
 reviewedTypography(r)&&reviewedSetTitle(r)&&reviewedSourceTitle(r)&&/^https:\/\/foilcitycards[.]com\/site\/assets\/files\/[0-9]+\/[-\w.]+$/.test(l.imageUrl)&&/^[a-f0-9]{64}$/.test(l.imageSha256)&&/^[a-f0-9]{64}$/.test(p.sourceSha256)
}
function publishedConditionPrice(html,condition){
 const shipping=/\$12[.]00 shipping anywhere in Canada &mdash; free on orders of \$300 or more/.exec(html)
 if(!shipping)throw Error('Changed FoilCity Canada shipping policy')
 const data=[...html.matchAll(/const conditionsData\s*=\s*(\[[^\r\n]+\]);/g)]
 if(data.length!==1)throw Error('Missing FoilCity condition data')
 const conditions=JSON.parse(data[0][1])
 if(!Array.isArray(conditions))throw Error('Invalid FoilCity condition data')
 const nm=conditions.filter(v=>v.ref_value==='nm')
 if(nm.length!==1||nm[0].id!==condition?.id||nm[0].label!==condition?.label||condition.ref_value!=='nm')throw Error('Changed or missing exact FoilCity NM condition')
 const v=nm[0]
 for(const k of ['price','stock','price_display','sale_price','sale_display'])if(k in condition&&condition[k]!==v[k])throw Error('Changed supplied FoilCity condition price')
 const stock=integer(v.stock,true)
 const buttons=[...html.matchAll(/<button\b[^>]*class=["'][^"']*\bfcc-cond-btn\b[^"']*["'][^>]*>([\s\S]*?)<\/button>/gi)].filter(m=>Number(attr(m[0],'data-condition-id'))===condition.id)
 if(buttons.length!==1)throw Error('Missing visible FoilCity NM condition')
 const button=buttons[0][0],body=text(buttons[0][1])
 if(attr(button,'data-label')!==condition.label||attr(button,'data-stock')!==String(stock)||!body.includes('NM'))throw Error('FoilCity visible/source amount or stock conflict')
 const opening=button.match(/^<button\b[^>]*>/i)[0],classes=(attr(opening,'class')||'').split(/\s+/)
 const disabled=/\sdisabled(?:\s|=|>)/i.test(opening),unavailable=classes.includes('fcc-cond-unavailable'),outOfStock=/\bOut of stock\b/i.test(body)
 if(stock===0&&(disabled||unavailable||outOfStock)){
  if(!disabled||!unavailable||!outOfStock)throw Error('Conflicting FoilCity unavailable state')
  return {stock:0,priceMinor:null,basePriceMinor:null,salePriceMinor:null,shippingMinor:null,shippingBasis:'verified_unavailable',policySha256:null}
 }
 if(stock>0&&(disabled||unavailable||outOfStock))throw Error('Conflicting FoilCity positive stock state')
 const base=integer(v.price)
 if(v.price_display!==money(base))throw Error('FoilCity source currency/base price conflict')
 let price=base,sale=null
 if(v.sale_price!==undefined&&v.sale_price!==null){
  sale=integer(v.sale_price);if(sale>=base||v.sale_display!==money(sale))throw Error('Conflicting FoilCity explicit sale')
  price=sale
 }else if(v.sale_display)throw Error('Unproven FoilCity sale')
 if(attr(button,'data-label')!==condition.label||attr(button,'data-price')!==String(base)||attr(button,'data-stock')!==String(stock)||attr(button,'data-price-display')!==money(base)||
 !body.includes('NM')||!body.includes(money(price))||(sale?attr(button,'data-sale-display')!==money(sale):!!attr(button,'data-sale-display')))throw Error('FoilCity visible/source amount or stock conflict')

 const shippingMinor=price<30000&&base>=30000?null:price>=30000?0:1200
 const shippingBasis=shippingMinor===null?'sale_threshold_basis_unconfirmed':'published_canada_shipping'
 return {priceMinor:price,basePriceMinor:base,salePriceMinor:sale,stock,shippingMinor,shippingBasis,policySha256:digest(shipping[0])}
}
function parseProduct(r,html,observedAt){
 if(!validRef(r)||typeof html!=='string'||!Number.isFinite(observedAt))throw Error('Invalid FoilCity reference or observation')
 const h1=[...html.matchAll(/<h5\b[^>]*class=["\'][^"\']*fw-700[^"\']*mb-10px[^"\']*["\'][^>]*>([\s\S]*?)<\/h5>/gi)].map(m=>text(m[1]))
 if(h1.length!==1||h1[0]!==r.sourceTitle)throw Error('Changed FoilCity product title')
 const ids=[...html.matchAll(/const productId\s*=\s*([0-9]+)\s*;/g)]
 const productButtons=[...html.matchAll(/<button\b[^>]*\bid=["']fcc-add-to-cart-btn["'][^>]*>/gi)]
 if(ids.length!==1||Number(ids[0][1])!==r.productId||productButtons.length!==1||Number(attr(productButtons[0][0],'data-product-id'))!==r.productId)throw Error('Changed FoilCity product identity')
 const image=[...html.matchAll(/<img\b[^>]*>/gi)].some(m=>{const u=attr(m[0],'src');return (u?.startsWith('/')?origin+u:u)===r.languageProof.imageUrl&&attr(m[0],'alt')===r.sourceTitle})
 if(!image)throw Error('Changed reviewed FoilCity English scan')
 const details=new Map([...html.matchAll(/<dt>([^<]+)<\/dt>\s*<dd>([\s\S]*?)<\/dd>/gi)].map(m=>[text(m[1]),text(m[2])]))
 if(details.get('Game')!=='Pokémon'||details.get('Set')!==(r.finitePrintingReview?.sourceDetailSetLiteral||r.setName))throw Error('Changed FoilCity game or set')
 const facts=publishedConditionPrice(html,{id:r.conditionId,label:r.condition,ref_value:'nm'})
 const {priceMinor:price,basePriceMinor:base,salePriceMinor:sale,stock,shippingMinor,shippingBasis}=facts
 if(stock===0)return []
 const foil=r.specialFoilReview?.foil,seller='Foil City Cards · NM'+(foil==='gold'?' · 골드 홀로':foil==='rainbow'?' · 레인보우 홀로':'')
 return [{key:r.catalogKey,country:'CA',grade:'raw',seller,...(foil?{foil}:{}),url:r.sourceURL,currency:'CAD',priceMinor:price,shippingMinor,shippingBasis,available:true,
  source,productId:r.productId,conditionId:r.conditionId,condition:r.condition,finish:r.finish,stock,basePriceMinor:base,salePriceMinor:sale,
  observedAt:new Date(observedAt).toISOString(),expiresAt:observedAt+ttl,sourceHtmlSha256:digest(html),imageSha256:r.languageProof.imageSha256,
  policyUrl:r.sourceURL,policySha256:facts.policySha256,taxInclusion:'unknown',taxInclusiveTotalVerified:false,
  notice:(shippingMinor===null?'캐나다 배송비 미확인':'캐나다 배송비 포함')+' · 세금 포함 여부 미확인 · 판매처 NM 상태 · 자동 공개 할인가만 적용 · 주문 전 재고 재확인'}]
}
function createProvider(options={}){
 const pinned=options.manifest||manifest,clock=options.clock||Date.now,pause=options.sleep||sleep,fetcher=options.fetchBounded||((...args)=>require('./upstream').fetchBounded(...args)),getPool=options.getPool||(()=>require('./db').getPool())
 if(pinned.version!=='foilcity-en-primary-20261130'||pinned.primaryCommit!=='f4c5c759a18d154fba6de71d96c49a56eac73602'||!Array.isArray(pinned.references)||!pinned.references.length)throw Error('Invalid FoilCity manifest')
 const byKey=new Map(),ids=new Set()
 for(const r of pinned.references){if(!validRef(r)||byKey.has(r.catalogKey)||ids.has(r.productId))throw Error('Invalid duplicate FoilCity map');byKey.set(r.catalogKey,r);ids.add(r.productId)}
 const budget=options.lookupBudgetMs??9000
 if(!Number.isSafeInteger(budget)||budget<1||budget>9000)throw Error('Invalid FoilCity lookup budget')
 const cache=new Map(),flights=new Map()
 let queue=Promise.resolve(),lastStart=null,refreshFlight
 function canonicalHTML(url,background=false){
  if(!/^https:\/\/foilcitycards[.]com\/products\/[-a-z0-9]+\/$/.test(url))return Promise.reject(Error('Invalid FoilCity canonical product URL'))
  const request=queue.then(async()=>{
   const wait=lastStart===null?0:lastStart+5100-clock();if(wait>0)await pause(wait);lastStart=clock()
   const response=await fetcher(url,{timeoutMs:background?15000:4500,maxBytes:1048576,contentType:/^text\/html\b/i,headers:{'User-Agent':'Pocketbook/1.0 (bounded public price refresh)'}})
   if(!Buffer.isBuffer(response.bytes)||response.bytes.length>1048576)throw Error('Invalid FoilCity HTML size')
   return response
  })
  queue=request.then(()=>{},()=>{});return request
 }
 function load(r,background=false){
  const cached=cache.get(r.catalogKey);if(cached&&cached.until>clock()+budget)return Promise.resolve(cached)
  if(!flights.has(r.catalogKey)){
   const job=canonicalHTML(r.sourceURL,background).then(response=>{
    const observedAt=clock(),rows=parseProduct(r,response.bytes.toString('utf8'),observedAt),snapshot={rows,observedAt,until:observedAt+ttl}
    cache.set(r.catalogKey,snapshot);return snapshot
   }).catch(error=>{
    cache.delete(r.catalogKey)
    if(!error.code||typeof error.code==='number')throw Object.assign(new Error(error.message,{cause:error}),{code:'FOILCITY_PRODUCT_'+r.productId})
    throw error
   }).finally(()=>flights.delete(r.catalogKey))
   flights.set(r.catalogKey,job)
  }
  return flights.get(r.catalogKey)
 }
 async function offers({key,country,grade}){
  if(country!=='CA'||grade!=='raw'||!byKey.has(key))return []
  let timer
  try{const snapshot=await Promise.race([load(byKey.get(key)),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),budget)})]);return snapshot?snapshot.rows.filter(r=>r.expiresAt>clock()):[]}catch{return []}finally{clearTimeout(timer)}
 }
 async function replace(rows,observedAt){
  const c=await getPool().getConnection()
  try{
   await c.beginTransaction();await c.execute('SELECT pg_advisory_xact_lock(183562708, 30)')
   const [[latest]]=await c.execute("SELECT GREATEST((SELECT MAX(observed_at) FROM market_foilcity_purchase_offers),(SELECT observed_at FROM market_foilcity_refresh_state WHERE source='foilcity-expanded')) AS observed")
   if(latest?.observed&&new Date(latest.observed).getTime()>observedAt){await c.rollback();return false}
   await c.execute("DELETE FROM market_foilcity_purchase_offers WHERE source='foilcity-expanded'")
   for(const r of rows)await c.execute('INSERT INTO market_foilcity_purchase_offers (source,market_key,product_id,condition_id,product_url,country,grade,condition_label,seller,currency,price_minor,base_price_minor,sale_price_minor,shipping_minor,shipping_basis,stock,observed_at,expires_at,html_sha256,image_sha256,policy_sha256,tax_inclusion) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[source,r.key,r.productId,r.conditionId,r.url,'CA','raw',r.condition,'Foil City Cards · NM','CAD',r.priceMinor,r.basePriceMinor,r.salePriceMinor,r.shippingMinor,r.shippingBasis,r.stock,r.observedAt,new Date(Date.parse(r.observedAt)+maxAge).toISOString(),r.sourceHtmlSha256,r.imageSha256,r.policySha256,'unknown'])
   await c.execute("INSERT INTO market_foilcity_refresh_state(source,observed_at) VALUES('foilcity-expanded',?) ON CONFLICT(source) DO UPDATE SET observed_at=EXCLUDED.observed_at",[new Date(observedAt).toISOString()])
   await c.commit();return true
  }catch(error){await c.rollback();throw error}finally{c.release()}
 }
 function refreshOffers(now=clock()){
  if(!Number.isFinite(now)||now>clock()+300000||clock()-now>maxAge)return Promise.reject(Error('Invalid FoilCity refresh time'))
  if(!refreshFlight)refreshFlight=(async()=>{
   const rows=[];for(const r of byKey.values())rows.push(...(await load(r,true)).rows)
   const replaced=await replace(rows,clock())
   // The completed daily batch outlives the interactive cache; reuse its validated delivery totals.
   const historyObservations=replaced?rows.filter(r=>Number.isSafeInteger(r.priceMinor)&&r.priceMinor>0&&Number.isSafeInteger(r.shippingMinor)&&r.shippingMinor>=0).map(r=>({
    params:{key:r.key,country:r.country,grade:r.grade},kind:'purchase',offer:{currency:r.currency,seller:r.seller,url:r.url,amountMinor:r.priceMinor+r.shippingMinor}
   })):[]
   return {source,rows:rows.length,keyCount:new Set(rows.map(r=>r.key)).size,products:byKey.size,replaced,historyObservations}
  })().finally(()=>{refreshFlight=undefined})
  return refreshFlight
 }
 return {offers,refreshOffers,canonicalHTML,has:key=>byKey.has(key),keys:()=>[...byKey.keys()]}
}
module.exports={...createProvider(),createProvider,parseProduct,publishedConditionPrice,validRef,manifest}
