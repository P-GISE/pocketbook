const { DatabaseSync } = require('node:sqlite')
const { createHash } = require('node:crypto')
const { delimiter } = require('node:path')
const { readFileSync } = require('node:fs')
const { FEATURE_VERSION, fingerprint, similarity } = require('./image-features')
const { VERSION, edgeDescriptor, compareEdges, loadCv } = require('./card-edges')
const { checkAbort } = require('./request-abort')

const validKey = /^(?:tcgdex:ja:[A-Za-z0-9_-]{1,120}|tcgdex:en:[A-Za-z0-9_.!%-]{1,120}|(?:pokemon-korea|official-printing):ko:[A-Za-z0-9_-]+(?: [A-Za-z0-9_-]+)?)$/
const paths = value => value?.split(delimiter).filter(Boolean) || []
const visualFiles = new Map()
const imagePaths = new Map()
const visualRowBytes = 4 + 64 + 1152

function packedVisuals(path) {
    if (!visualFiles.has(path)) {
        try {
            const bytes = readFileSync(path + '.visual-v1')
            visualFiles.set(path, bytes.length % visualRowBytes === 0 ? bytes : null)
        } catch (error) {
            if (error.code !== 'ENOENT') throw error
            visualFiles.set(path, null)
        }
    }
    return visualFiles.get(path)
}

for (const path of paths(process.env.POCKETBOOK_COMPACT_INDEX)) {
    try { packedVisuals(path) } catch { visualFiles.set(path, null) }
}

function* visualMatches(bytes, color, signal, relaxed=false) {
    const minimum=relaxed?.70:.88
    const maxDistance=relaxed?48:19
    for (let offset = 0; offset < bytes.length; offset += visualRowBytes) {
        checkAbort(signal)
        const hashOffset = offset + 4
        let distance=0
        for(let i=0;i<64&&distance<=maxDistance;i++)distance+=color.hash[i]!==bytes[hashOffset+i]?1:0
        if(distance>maxDistance)continue
        const structure=(1-distance/64)*.4
        const limit=1152*(255*(1-(minimum-structure)/.6))**2
        let sum=0
        for(let i=0;i<1152&&sum<=limit;i++)sum+=(color.rgb[i]-bytes[hashOffset+64+i])**2
        if(sum<=limit){
            const visualScore=(1-Math.sqrt(sum/1152)/255)*.6+structure
            if(visualScore>=minimum)yield [bytes.readUInt32LE(offset),visualScore]
        }
    }
}

async function compareKoreanPrintings(buffer, {signal, readColor, readEdges}) {
    const color=await readColor()
    const candidates=[]
    const dbs=new Map()
    try{
        for(const path of paths(process.env.POCKETBOOK_COMPACT_INDEX)){
            const bytes=packedVisuals(path)
            if(!bytes)continue
            for(const [rowid,visualScore] of visualMatches(bytes,color,signal,true))candidates.push({path,rowid,visualScore})
        }
        const groups=new Map()
        for(const hit of candidates.sort((a,b)=>b.visualScore-a.visualScore).slice(0,80)){
            if(!dbs.has(hit.path))dbs.set(hit.path,new DatabaseSync(hit.path,{readOnly:true}))
            const card=dbs.get(hit.path).prepare(`SELECT provider,language,external_id,name,set_code,printed_number,printed_total,
                image_url,edge_bits FROM verified_photo WHERE rowid=? AND language='ko'`).get(hit.rowid)
            if(card?.name&&card.printed_number&&card.printed_total){
                if(!groups.has(card.name))groups.set(card.name,[])
                groups.get(card.name).push({...hit,card})
            }
        }
        const rivals=[...groups.values()].filter(group=>new Set(group.map(({card})=>card.set_code)).size>1).flat()
        if(rivals.length<2||rivals.length>16)return null
        const {pixels,createCorrelation}=require('./printing-comparison')
        const correlation=createCorrelation((await loadCv()).cv)
        const photo=await pixels(buffer)
        const scores=[]
        for(const hit of rivals){
            checkAbort(signal)
            const {card}=hit,id=[card.provider,card.language,card.external_id].join(':')
            const ref=getCompactImage(id,hit.path)
            if(!ref)continue
            const printing=await pixels(ref.bytes)
            if(correlation(photo,printing,[75,105,200,150],15,12,3)<.52 ||
                correlation(photo,printing,[40,16,155,29],12,9,2)<.40)continue
            const number=correlation(photo,printing,[273,474,43,16],8,7)
            const badge=correlation(photo,printing,[314,472,22,18],8,7)
            scores.push({...hit,id,number,badge,score:(number+badge)/2})
        }
        scores.sort((a,b)=>b.score-a.score)
        const [best,next]=scores
        // shortcut: this footer layout applies to older Korean printings with distinct set badges.
        if(!best||!next||next.card.name!==best.card.name||best.number<.5||best.badge<.55||best.score-next.score<.12)return null
        const {card,id,visualScore}=best
        const edges=await readEdges()
        const edgeScore=compareEdges(edges.bits)(card.edge_bits)
        if(edgeScore<.60||!validKey.test(id))return null
        return {indexCards:[{id,name:card.name,language:'ko',setCode:card.set_code,number:card.printed_number,
            setTotal:card.printed_total,source:card.image_url,image:'/api/cards/catalog/compact-image/'+encodeURIComponent(id),
            prices:[],person:'Pokémon',visualScore,edgeScore,matchScore:best.score,needsReview:true}],
            candidates:[],ocr:{},method:'printing+edges',queryEdge:edges.png.toString('base64'),evidenceLimited:true}
    }finally{for(const db of dbs.values())db.close()}
}

async function compareCompactIndex(buffer, { signal, databasePath = process.env.POCKETBOOK_COMPACT_INDEX,
    readColor = () => fingerprint(buffer), readEdges = () => edgeDescriptor(buffer) } = {}) {
    if (!databasePath) return null
    checkAbort(signal)
    const color = await readColor()
    const shortlist = []
    for (const path of paths(databasePath)) {
        const db = new DatabaseSync(path, { readOnly: true })
        try {
            const features = db.prepare(`SELECT provider,language,external_id,name,set_code,printed_number,printed_total,
                image_url,edge_bits FROM verified_photo WHERE rowid=?`)
            const packed = packedVisuals(path)
            if (packed) {
                for (const [rowid, visualScore] of visualMatches(packed, color, signal)) {
                    const card = features.get(rowid)
                    if (card) shortlist.push({ card, visualScore, path })
                    if (shortlist.length > 32) return null
                }
                continue
            }
            const hashes = db.prepare(`SELECT rowid, hash FROM verified_photo
                WHERE fingerprint_version=? AND edge_version=?`)
            const colors = db.prepare('SELECT rgb,hash FROM verified_photo WHERE rowid=?')
            const similarHashes = []
            for (const row of hashes.iterate(FEATURE_VERSION, VERSION)) {
                checkAbort(signal)
                if (row.hash.length !== 64) continue
                let distance = 0
                for (let i = 0; i < 64 && distance <= 19; i++) distance += color.hash[i] !== row.hash[i] ? 1 : 0
                if (distance <= 19) similarHashes.push(row.rowid)
            }
            // Read nearby rows together and load edge data only for visual matches.
            similarHashes.sort((a, b) => a - b)
            for (const rowid of similarHashes) {
                checkAbort(signal)
                const visualScore = similarity(color, colors.get(rowid))
                if (visualScore >= .88) shortlist.push({ card: features.get(rowid), visualScore, path })
                if (shortlist.length > 32) return null
            }
        } finally {
            db.close()
        }
    }
    if (!shortlist.length) return null
    const edges = await readEdges()
    const compareQueryEdges = compareEdges(edges.bits)
    const ranked = shortlist.map(({ card, visualScore, path }) => {
        const edgeScore = compareQueryEdges(card.edge_bits)
        return { card, visualScore, edgeScore, matchScore: .75 * edgeScore + .25 * visualScore, path }
    }).sort((a, b) => b.matchScore - a.matchScore)
    const { pixels, createCorrelation } = require('./printing-comparison')
    const correlation=createCorrelation((await loadCv()).cv)
    const photo = await pixels(buffer)
    let [match] = ranked
    const rivals = ranked.slice(1).filter(other => {
        if (match.card.language !== other.card.language && match.edgeScore >= .94 && match.edgeScore - other.edgeScore >= .05) return false
        return match.visualScore - other.visualScore < .02 || match.edgeScore - other.edgeScore < .025
    })
    if (rivals.length) {
        match = await distinguishPrinting(photo, [match,...rivals], signal)
    }
    if (!match?.card.name || match.visualScore < .92 || match.edgeScore < .9) return null
    const { card, visualScore, edgeScore, matchScore } = match
    const id = [card.provider, card.language, card.external_id].join(':')
    if (!validKey.test(id)) return null
    checkAbort(signal)
    const reference = getCompactImage(id, match.path)
    // shortcut: the title window rejects shared artwork across printings; uncertain photos use OCR.
    if (!reference || correlation(photo, await pixels(reference.bytes), [40, 16, 155, 29], 15, 12) < .42) return null
    return {
        indexCards: [{ id, name: card.name, language: card.language, setCode: card.set_code,
            number: card.printed_number, setTotal: card.printed_total, source: card.image_url,
            image: '/api/cards/catalog/compact-image/' + encodeURIComponent(id), prices: [], person: 'Pokémon',
            visualScore, edgeScore, matchScore, needsReview: true }],
        candidates: [], ocr: {}, method: 'image-candidates',
        queryEdge: edges.png.toString('base64'), indexedCards: shortlist.length, evidenceLimited: true,
    }
}

async function comparePhotographedPrinting(buffer,{signal,onFamilyCandidates}){
    const {pixels,createCorrelation}=require('./printing-comparison')
    const correlation=createCorrelation((await loadCv()).cv)
    const [color,photo,edges]=await Promise.all([fingerprint(buffer),pixels(buffer),edgeDescriptor(buffer)])
    const candidates=[]
    for(const path of paths(process.env.POCKETBOOK_COMPACT_INDEX)){
        const packed=packedVisuals(path)
        if(!packed)continue
        for(const [rowid,visualScore] of visualMatches(packed,color,signal,true)){
            if(visualScore>=.76)candidates.push({path,rowid,visualScore})
        }
    }
    const compare=compareEdges(edges.bits),scores=[],dbs=new Map()
    let familyReferencesComplete=true
    try{
        for(const hit of candidates.sort((a,b)=>b.visualScore-a.visualScore).slice(0,24)){
            checkAbort(signal)
            if(!dbs.has(hit.path))dbs.set(hit.path,new DatabaseSync(hit.path,{readOnly:true}))
            const card=dbs.get(hit.path).prepare(`SELECT provider,language,external_id,name,set_code,printed_number,printed_total,
                image_url,edge_bits FROM verified_photo WHERE rowid=?`).get(hit.rowid)
            if(!card?.name)continue
            const id=[card.provider,card.language,card.external_id].join(':'),edgeScore=compare(card.edge_bits)
            if(edgeScore<.49||!validKey.test(id))continue
            const image=getCompactImage(id,hit.path)
            if(!image){familyReferencesComplete=false;continue}
            const ref=await pixels(image.bytes)
            const title=correlation(photo,ref,[40,16,155,29],15,12,2)
            if(title<.47)continue
            const footer=correlation(photo,ref,[22,466,90,25],15,12,2)
            if(footer<.28)continue
            const art=correlation(photo,ref,[62,105,220,150],22,18,3)
            if(footer<.43&&(title<.65||art<.45))continue
            if(art>=.18){
                scores.push({card,id,edgeScore,footer,ref,sourceHash:image.sourceHash,thumbnailHash:image.hash,
                    visualScore:hit.visualScore,matchScore:.3*title+.3*footer+.2*art+.1*edgeScore+.1*hit.visualScore})
            }
        }
    }finally{for(const db of dbs.values())db.close()}
    let [best,other]=scores.sort((a,b)=>b.matchScore-a.matchScore)
    const reportFamilyCandidates=()=>{
        if(typeof onFamilyCandidates!=='function'||!familyReferencesComplete||scores.length<2||scores.length>8||
            new Set(scores.map(row=>row.id)).size!==scores.length||new Set(scores.map(row=>row.sourceHash)).size!==scores.length||
            scores.some(row=>row.card.language!==best.card.language||row.card.name!==best.card.name||
                typeof row.sourceHash!=='string'||typeof row.thumbnailHash!=='string'||
                !/^[a-f0-9]{64}$/.test(row.sourceHash)||!/^[a-f0-9]{64}$/.test(row.thumbnailHash))||
            !scores.every((row,i)=>scores.slice(i+1).every(other=>correlation(row.ref,other.ref,[62,105,220,150],4,4,3)>=.6)))return
        // This is request-bound evidence for a separate family verifier, never a recognized printing.
        onFamilyCandidates({photoHash:createHash('sha256').update(buffer).digest('hex'),
            candidates:scores.map(({id,sourceHash,thumbnailHash})=>({id,sourceHash,thumbnailHash}))})
    }
    // shortcut: this regional verification is calibrated on re-framed upright photos; uncertain finishes fall through to OCR.
    if(!best)return null
    const sameNumber=other&&best.card.language==='ko'&&other.card.language==='ko'&&
        best.card.set_code===other.card.set_code&&best.card.printed_number&&best.card.printed_number===other.card.printed_number
    const strongerFinish=sameNumber&&best.visualScore-other.visualScore>=.055&&best.footer-other.footer>=.05
    if(other&&best.matchScore-other.matchScore<.07&&!strongerFinish){
        // shortcut: these early sets place their symbol to the right of the artwork caption.
        if(!scores.every(({card})=>card.language==='en'&&card.name===best.card.name&&
            ['base1','base4','lc'].includes(card.set_code))){reportFamilyCandidates();return null}
        const choices=scores.map(candidate=>({candidate,mark:correlation(photo,candidate.ref,[326,272,22,23],8,8)}))
            .sort((a,b)=>b.mark-a.mark)
        if(choices[0].mark<.45||choices[0].mark-choices[1].mark<.09){reportFamilyCandidates();return null}
        best=choices[0].candidate
    }
    const {card,id,visualScore,edgeScore,matchScore}=best
    return {indexCards:[{id,name:card.name,language:card.language,setCode:card.set_code,number:card.printed_number,
        setTotal:card.printed_total,source:card.image_url,image:'/api/cards/catalog/compact-image/'+encodeURIComponent(id),
        prices:[],person:'Pokémon',visualScore,edgeScore,matchScore,needsReview:true}],
        candidates:[],ocr:{},method:'printing+edges',queryEdge:edges.png.toString('base64'),evidenceLimited:true}
}

function getCompactImage(key, databasePath = process.env.POCKETBOOK_COMPACT_INDEX) {
    if (!databasePath || !validKey.test(key)) return null
    const files=paths(databasePath), remembered=imagePaths.get(key)
    if(files.includes(remembered))files.unshift(...files.splice(files.indexOf(remembered),1))
    for (const path of files) {
        const db = new DatabaseSync(path, { readOnly: true })
        try {
            const row = db.prepare(`SELECT thumbnail,thumbnail_sha256,image_url,source_sha256 FROM verified_photo
                WHERE provider=? AND language=? AND external_id=?`).get(...key.split(':'))
            if (!row) continue
            const bytes = Buffer.from(row.thumbnail)
            if (createHash('sha256').update(bytes).digest('hex') !== row.thumbnail_sha256) return null
            if(imagePaths.size>=128&&!imagePaths.has(key))imagePaths.delete(imagePaths.keys().next().value)
            imagePaths.set(key,path)
            return { bytes, mime: 'image/webp', hash: row.thumbnail_sha256, sourceUrl: row.image_url, sourceHash: row.source_sha256 }
        } finally {
            db.close()
        }
    }
    return null
}

async function distinguishPrinting(photo, candidates, signal) {
    const language=candidates[0].card.language
    if (candidates.length !== 2 || !['ja','ko'].includes(language) || candidates.some(({card}) => card.language !== language || !card.name)
        || candidates[0].card.set_code === candidates[1].card.set_code) return null
    const names = candidates.map(({card}) => card.name.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, ''))
    if (names[0] !== names[1]) return null
    const { pixels, createCorrelation } = require('./printing-comparison')
    const correlation=createCorrelation((await loadCv()).cv)
    const scores = []
    for (const candidate of candidates) {
        checkAbort(signal)
        const { card } = candidate
        const image = getCompactImage([card.provider, card.language, card.external_id].join(':'), candidate.path)
        if (!image) return null
        const printedRegion = correlation(photo, await pixels(image.bytes), language==='ko'?[22,468,85,20]:[22,464,120,25], 15, 12)
        scores.push({ candidate, printedRegion })
    }
    scores.sort((a,b) => b.printedRegion - a.printedRegion)
    return scores[0].printedRegion >= .62 && scores[0].printedRegion - scores[1].printedRegion >= .10
        ? scores[0].candidate : null
}

module.exports = { compareCompactIndex, compareKoreanPrintings, comparePhotographedPrinting, getCompactImage }
