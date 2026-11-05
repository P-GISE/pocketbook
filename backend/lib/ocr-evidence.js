const eastAsian=value=>/[\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(String(value||''))
const logoOnly=value=>/^(?:vstar|vmax|vunion|mega|tagteam)$/i.test(String(value).replace(/[^\p{L}]/gu,''))
function scripts(value){
    const text=String(value||'').normalize('NFKC')
    return [/\p{Script=Hangul}/gu,/[\p{Script=Hiragana}\p{Script=Katakana}]/gu,/\p{Script=Han}/gu].map(pattern=>(text.match(pattern)||[]).length)
}
function hasKoreanFooter(ocr){
    const [hangul,kana,han]=scripts(ocr.footer)
    return hangul>=8&&hangul>=3*(kana+han)
}
function usableTitleHint(ocr){
    const title=String(ocr.title||'').normalize('NFKC'),hint=String(ocr.titleHint||'').normalize('NFKC')
    if(logoOnly(hint))return ''
    if(!eastAsian(title)||eastAsian(hint))return hint
    const latin=hint.trim().toLowerCase().replace(/\s+/g,' '),words=latin.match(/[a-z][a-z'’.-]*/g)||[]
    const echoed=' '+(title.match(/[a-z][a-z'’.-]*/gi)||[]).join(' ').toLowerCase()+' '
    // One stray CJK glyph must not hide a Latin name independently read twice.
    return scripts(title).every(count=>count<2)&&scripts(ocr.footer).reduce((a,b)=>a+b,0)<8&&latin.length>=4&&latin===words.join(' ')&&echoed.includes(' '+latin+' ')?hint:''
}
module.exports={eastAsian,logoOnly,hasKoreanFooter,usableTitleHint}
