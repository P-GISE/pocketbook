const clean=(value,limit)=>String(value||'').slice(0,limit).normalize('NFKC')
const reliable=(value,minimum)=>Number.isFinite(value)&&value>=minimum&&value<=100
function extractCardEvidence(ocr={}){
    const title=reliable(ocr.titleConfidence,70)?clean(ocr.title,500):''
    const footer=reliable(ocr.footerConfidence,70)?clean(ocr.footer,500):''
    const hpValues=[...new Set([...title.matchAll(/\bHP\s*(\d{2,3})\b|\b(\d{2,3})\s*HP\b/gi)].map(match=>Number(match[1]||match[2])))]
    const fractions=[...footer.matchAll(/\b(\d{1,3})\s*\/\s*(\d{2,3})\b/g)].filter(match=>Number(match[2])>0)
    const unique=[...new Set(fractions.map(match=>Number(match[1])+'/'+Number(match[2])))]
    const [number=null,total=null]=unique.length===1?unique[0].split('/'):[]
    let set=null
    if(number!==null){
        // Only the fraction's metadata line can identify a set, not nearby body or illustrator text.
        const prefix=footer.slice(0,fractions[0].index).split(/\r?\n/).at(-1)
        const words=prefix.trim().split(/\s+/).filter(word=>word&&!/^(?:[a-z]|en|jp|ja|ko|kr|\p{Script=Han})$/iu.test(word))
        const last=words.length===1?words[0]:''
        if(/^(?:[a-z]{1,4}\d[a-z0-9-]{0,5}|[a-z]{1,4}-[a-z]{1,2})$/i.test(last)||/^[A-Z]{2,4}$/.test(last))set=last.toUpperCase()
    }
    const bodyTokens=[]
    if(reliable(ocr.bodyConfidence,75)){
        // Common effect instructions cannot corroborate card identity independently of its attacks.
        for(const line of clean(ocr.body,2000).split(/[\r\n]+/)){
            const token=line.toLowerCase().replace(/[^\p{L}]/gu,'')
            if(/^(?:tackle|scratch|growl|bite|pound|quickattack|몸통박치기|울음소리|たいあたり|ひっかく|なきごえ)$/u.test(token))continue
            if(token.length<4||token.length>64||/(?:this|your|opponent|damage|coin|pok[eé]mon|energy|이포켓몬|상대|에너지|데미지|동전|この|相手|エネルギー|ダメージ|コイン)/iu.test(token))continue
            if(!bodyTokens.includes(token))bodyTokens.push(token)
            if(bodyTokens.length===32)break
        }
    }
    return {hp:hpValues.length===1?hpValues[0]:null,number,total,set,bodyTokens}
}
function compareCardEvidence(query,reference){
    const numbers=query.number!==null&&reference.number!==null&&query.total!==null&&reference.total!==null
    const sets=query.set!==null&&reference.set!==null
    const numberMatch=numbers&&query.number===reference.number&&query.total===reference.total
    return {
        hpMatch:query.hp!==null&&reference.hp!==null&&query.hp===reference.hp,
        bodyMatch:query.bodyTokens.filter(token=>reference.bodyTokens.includes(token)).length>=2,
        numberMatch,setMatch:sets&&query.set===reference.set,
        numberConflict:numbers&&!numberMatch,setConflict:sets&&query.set!==reference.set,
    }
}
module.exports={extractCardEvidence,compareCardEvidence}
