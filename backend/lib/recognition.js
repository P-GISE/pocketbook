const {getPool}=require('./db')
const {postgres,now:sqlNow,upsert,officialTotal}=require('./catalog-sql')
const {edgeDescriptor,compareEdges,VERSION}=require('./card-edges')
const {fingerprint,similarity}=require('./image-features')
const {readCardText}=require('./card-ocr')
const {exBadgeEvidence}=require('./card-badges')
const {checkAbort,query:dbQuery}=require('./request-abort')
const descriptorCache=require('./recognition-cache')
const {eastAsian,logoOnly,usableTitleHint}=require('./ocr-evidence')
const parse=value=>typeof value==='string'?JSON.parse(value):value
const normalize=text=>String(text||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'')
const withoutHp=text=>text.replace(/\b\d+\s*HP\b|\bHP\s*\d+\b/gi,'')
function ocrTitle(ocr){
    const title=String(ocr.title||'').normalize('NFKC'),hint=usableTitleHint(ocr)
    return hint?hint+'\n'+title:title
}
function editDistance(a,b){let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=next}return row[b.length]}
function textEvidence(ocr,card){
    const name=normalize(card.name),titleText=ocrTitle(ocr),title=normalize(titleText),cjk=eastAsian(name)
    const exactLine=titleText.split('\n').some(line=>normalize(withoutHp(line))===name)
    let nameScore=(cjk&&name.length>0&&exactLine)?1:name.length>=(cjk?2:4)&&title.includes(name)?(exactLine?1:.85):0
    const words=titleText.toLowerCase().match(/[a-z]+/g)||[]
    if(!cjk&&name.length>=5)for(const word of words)if(word!==name&&Math.abs(word.length-name.length)<=2)nameScore=Math.max(nameScore,(1-editDistance(name,word)/Math.max(name.length,word.length))*.95)
    let fuzzyName=false
    if(nameScore<.78&&/^[\p{Script=Katakana}ー]{5,}$/u.test(name))for(const line of titleText.split('\n')){
        const candidate=normalize(withoutHp(line))
        if(/^[\p{Script=Katakana}\p{Script=Han}ー]+$/u.test(candidate)&&Math.abs(candidate.length-name.length)<=1&&editDistance(name,candidate)===1){nameScore=.8;fuzzyName=true;break}
    }
    let badgeBackedName=false
    if(nameScore<.85&&card.badgeEvidence?.label==='ex'&&name.endsWith('ex')){
        const stem=name.slice(0,-2)
        if(stem.length>=4&&title.includes(stem)){nameScore=.85;badgeBackedName=true}
    }
    if(nameScore<.78)nameScore=0
    const fractions=ocrFractions(ocr)
    const numberMatch=fractions.some(m=>Number(m[1])===Number(card.number)&&Number(m[2])===Number(card.total))
    const numberConflict=fractions.length>0&&!numberMatch
    const lines=titleText.split('\n').map(line=>normalize(withoutHp(line))).filter(Boolean)
    const label=lines[0]||'',generic=logoOnly(label)||/^(?:basic|trainer|trainers|stage[12]|기본|진화|[12]진화|たね|進化|[12]進化|トレーナーズ)$/iu.test(label)
    const nameConflict=Number.isFinite(ocr.titleConfidence)&&ocr.titleConfidence>=85&&ocr.titleConfidence<=100&&lines.length===1&&label.length>=(eastAsian(label)?2:4)&&!generic&&nameScore===0
    return {nameScore,fuzzyName,badgeBackedName,numberMatch,numberConflict,nameConflict,score:Math.max(0,Math.min(1,Math.max(nameScore*.8+(numberMatch ? .2 : 0),numberMatch ? .75 : 0)-(numberConflict ? .35 : 0)))}
}
async function storeRecognition(connection,id,image,imageHash){
    const edges=await edgeDescriptor(image)
    await connection.execute('INSERT INTO card_recognition_features(card_id,image_hash,feature_version,edge_bits,edge_png,generated_at) VALUES(?,?,?,?,?,'+sqlNow+')'+upsert(['card_id'],['image_hash','feature_version','edge_bits','edge_png','generated_at']),[id,imageHash,VERSION,edges.bits,edges.png])
}
async function rebuildFeatures(){
    const [images]=await getPool().execute('SELECT i.card_id,i.image_data,i.content_hash FROM card_images i LEFT JOIN card_recognition_features f ON f.card_id=i.card_id WHERE f.card_id IS NULL OR f.image_hash<>i.content_hash OR f.feature_version<>?',[VERSION])
    let completed=0
    for(const image of images){await storeRecognition(getPool(),image.card_id,image.image_data,image.content_hash);completed++;console.log(`Indexed edges ${image.card_id}`)}
    return completed
}
function createRecognizer({pool,readText=readCardText,now=Date.now}={}){
    const query=(sql,args,signal)=>dbQuery(pool||getPool(),sql,args,signal)
    const select=`SELECT c.id,c.official_name AS name,c.set_code AS ${postgres?'"setCode"':'setCode'},c.language_code AS language,c.card_number AS number,i.fingerprint,${officialTotal} AS total FROM catalog_cards c JOIN card_images i ON i.card_id=c.id JOIN card_recognition_features f ON f.card_id=c.id AND f.image_hash=i.content_hash AND f.feature_version=? LEFT JOIN card_source_links l ON l.card_id=c.id`
    const prepare=rows=>Array.from(new Map(rows.map(card=>[card.id,{...card,fingerprint:compact(parse(card.fingerprint))}])).values())
    const descriptors=descriptorCache(async signal=>{
        // One sequential read, without repeatedly sorting all remaining JSON descriptors.
        const [rows]=await query(`${select} /* full catalog */`,[VERSION],signal)
        checkAbort(signal)
        return prepare(rows)
    },now)
    return async function recognizeCard(buffer,{skipOcr=false,signal,ocr:providedOcr,language,referenceCardId,readFeatures}={}){
        checkAbort(signal)
        if(referenceCardId!==undefined&&(!Number.isSafeInteger(referenceCardId)||referenceCardId<1))throw Object.assign(Error('카드 식별자가 올바르지 않습니다.'),{status:400})
        let ocr=providedOcr||{title:'',footer:'',confidence:0},ocrError=null
        if(!providedOcr&&!skipOcr)try{ocr=await readText(buffer,{signal})}catch(error){checkAbort(signal);ocrError='글자를 읽지 못해 MobileNet 이미지 비교용 후보를 찾았습니다.'}
        checkAbort(signal)
        const [queryFingerprint,edges]=await (readFeatures?readFeatures():Promise.all([fingerprint(buffer),edgeDescriptor(buffer)]))
        const compareQueryEdges=compareEdges(edges.bits)
        checkAbort(signal)
        const hints=ocrHints(ocr)
        let rows=[]
        if(referenceCardId!==undefined){
            const [candidates]=await dbQuery(pool||getPool(),`${select} WHERE c.id=?`,[VERSION,referenceCardId],signal)
            rows=prepare(candidates).filter(card=>!language||card.language===language)
        }else if(hints.names.length||hints.numbers.length){
            const where=[],args=[VERSION]
            if(hints.names.length){where.push(postgres?'c.official_name = ANY(?::text[])':'c.official_name IN (?)');args.push(hints.names)}
            if(hints.numbers.length){where.push(postgres?'c.card_number = ANY(?::text[])':'c.card_number IN (?)');args.push(hints.numbers)}
            const [candidates]=await dbQuery(pool||getPool(),`${select} WHERE (${where.join(' OR ')})`,args,signal)
            rows=prepare(candidates).filter(card=>!language||card.language===language)
        }
        let scored=await score(rows)
        if(postgres&&referenceCardId===undefined&&!scored.some(confidentOcrCandidate)){
            const fractions=ocrFractions(ocr)
            if(fractions.length===1&&hints.names.length){
                const [,number,total]=fractions[0]
                try{
                    const [matches]=await query(`${select}
                        JOIN data_sources s ON s.id=l.source_id
                        JOIN pocketbook_ocr.reference_text r ON r.provider=s.code
                            AND r.language=l.language_code AND r.external_id=l.external_card_id
                        WHERE r.language=c.language_code AND lower(r.set_code)=lower(c.set_code)
                            AND r.name_key=ANY(?::text[]) AND ltrim(r.printed_number::text,'0')=?
                            AND ltrim(split_part(r.printed_total,'.',1),'0')=?
                            AND r.printed_total ~ '^[0-9]+([.]0+)?$'
                            AND ltrim(c.card_number,'0')=ltrim(coalesce(r.listing_number::text,r.printed_number::text),'0')
                            AND (?::text IS NULL OR r.language=?)
                        LIMIT 2`,[VERSION,hints.names.map(normalize),String(Number(number)),String(Number(total)),language??null,language??null],signal)
                    if(matches.length===1){
                        const reference=prepare(matches).map(card=>({...card,number:Number(number),total:Number(total)}))
                        const referenceScores=await score(reference)
                        if(referenceScores.some(confidentOcrCandidate)){
                            rows=reference
                            scored=referenceScores
                        }
                    }
                }catch{checkAbort(signal)}
            }
        }
        // Require visual corroboration; unreliable OCR must retain the full visual fallback.
        if(referenceCardId===undefined&&!scored.some(confidentOcrCandidate)){
            rows=(await descriptors(signal)).filter(card=>!language||card.language===language)
            scored=await score(rows)
        }
        const visualTop=[...scored].sort((a,b)=>(b.edgeScore*.75+b.visualScore*.25)-(a.edgeScore*.75+a.visualScore*.25)||a.id-b.id)[0]
        const card=visualTop&&rows.find(row=>row.id===visualTop.id)
        if(card?.setCode==='SV5K'&&Number(card.number)===100&&['ko','ja'].includes(card.language)&&normalize(card.name).endsWith('ex')&&visualTop.visualScore>=.95&&visualTop.edgeScore>=.9){
            const [[reference]]=await dbQuery(pool||getPool(),'SELECT image_data FROM card_images WHERE card_id=?',[card.id],signal)
            if(Buffer.isBuffer(reference?.image_data)){
                const badgeEvidence=await exBadgeEvidence(buffer,reference.image_data,{signal})
                if(badgeEvidence){
                    const evidence=textEvidence(ocr,{...card,badgeEvidence})
                    Object.assign(visualTop,{badgeEvidence,evidence,ocrScore:evidence.score})
                }
            }
        }
        const useText=scored.some(confidentOcrCandidate)
        for(const c of scored)c.matchScore=useText?c.ocrScore*.65+c.edgeScore*.22+c.visualScore*.13:c.edgeScore*.75+c.visualScore*.25
        scored.sort((a,b)=>b.matchScore-a.matchScore||a.id-b.id)
        checkAbort(signal)
        // Non-OCR results are only a shortlist; MobileNet determines their final order.
        const candidates=useText?scored.filter(confidentOcrCandidate).slice(0,5):scored.slice(0,32)
        return {candidates,ocr,method:useText?'ocr+edges':'image-candidates',ocrError,queryEdge:edges.png.toString('base64'),indexedCards:rows.length}

        async function score(cards){
            const batch=[]
            for(let i=0;i<cards.length;i++){
                if(i%256===0){await new Promise(resolve=>setImmediate(resolve));checkAbort(signal)}
                const card=cards[i],evidence=textEvidence(ocr,card)
                batch.push({id:card.id,visualScore:similarity(queryFingerprint,card.fingerprint),ocrScore:evidence.score,evidence})
            }
            const visual=[...batch].sort((a,b)=>b.visualScore-a.visualScore||a.id-b.id).slice(0,128)
            const text=batch.filter(c=>c.ocrScore>0).sort((a,b)=>b.ocrScore-a.ocrScore||b.visualScore-a.visualScore||a.id-b.id).slice(0,128)
            const scored=Array.from(new Map(visual.concat(text).map(c=>[c.id,c])).values())
            if(scored.length){
                const [features]=await dbQuery(pool||getPool(),'SELECT card_id,edge_bits FROM card_recognition_features WHERE '+(postgres?'card_id = ANY(?::bigint[])':'card_id IN (?)'),[scored.map(c=>c.id)],signal)
                const bits=new Map(features.map(f=>[f.card_id,f.edge_bits]))
                for(const c of scored){await new Promise(resolve=>setImmediate(resolve));checkAbort(signal);c.edgeScore=bits.has(c.id)?compareQueryEdges(bits.get(c.id)):0}
            }
            return scored
        }
    }
}
function confidentOcrCandidate(card){
    const {nameScore,fuzzyName,badgeBackedName,numberMatch,numberConflict,nameConflict,setConflict}=card.evidence
    if(numberConflict||nameConflict||setConflict)return false
    if(fuzzyName||badgeBackedName)return card.visualScore>=.95&&card.edgeScore>=.9
    if(nameScore>=.78&&numberMatch)return card.visualScore>=.6&&card.edgeScore>=.3
    if(nameScore>=.78)return card.visualScore>=.75&&card.edgeScore>=.5
    return numberMatch&&card.visualScore>=.9&&card.edgeScore>=.75
}
function compact(feature){return {rgb:Uint8Array.from(feature.rgb),hash:Uint8Array.from(feature.hash)}}
function ocrHints(ocr){
    const names=new Set(),numbers=new Set()
    for(const line of ocrTitle(ocr).split('\n')){
        const words=withoutHp(line).match(/\p{L}[\p{L}\p{M}'’.-]*/gu)||[]
        for(let start=0;start<words.length;start++)for(let size=1;size<=4&&start+size<=words.length;size++){
            const name=words.slice(start,start+size).join(' ')
            if(eastAsian(name)){names.add(name);names.add(name.replace(/\s/g,''))}
            else if(name.length>=4)names.add(name)
        }
    }
    for(const fraction of String(ocr.footer||'').normalize('NFKC').matchAll(/\b(\d{1,3})\s*\/\s*(\d{2,3})\b/g)){
        const value=String(Number(fraction[1]));numbers.add(value);numbers.add(value.padStart(2,'0'));numbers.add(value.padStart(3,'0'))
    }
    return {names:[...names].slice(0,128),numbers:[...numbers]}
}
function ocrFractions(ocr){
    if(ocr.footerConfidence!==undefined&&(!Number.isFinite(ocr.footerConfidence)||ocr.footerConfidence<70))return []
    return Array.from(String(ocr.footer||'').normalize('NFKC').matchAll(/\b(\d{1,3})\s*\/\s*(\d{2,3})\b/g))
}
const recognizeCard=createRecognizer()
module.exports={textEvidence,ocrHints,recognizeCard,createRecognizer,rebuildFeatures,storeRecognition}
