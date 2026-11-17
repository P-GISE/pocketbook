const fs=require('node:fs')
const path=require('node:path')
const sharp=require('sharp')
const {loadCv,cropUprightCard}=require('./card-edges')
const {getCompactImage}=require('./compact-photo-index')
const {pixels,artHash,correlation,createCorrelation}=require('./printing-comparison')
const {checkAbort}=require('./request-abort')

const indexPath=path.join(__dirname,'card-keypoints-index')
const bits=20,tables=8,stride=65536
function bitCount(value){
    value-=(value>>>1)&0x55555555
    value=(value&0x33333333)+((value>>>2)&0x33333333)
    return (((value+(value>>>4))&0x0f0f0f0f)*0x01010101)>>>24
}
let index
function descriptorKey(bytes,offset,table){
    let value=0
    for(let bit=0;bit<bits;bit++){
        const position=(table*31+bit*11)%256
        value=value*2+((bytes[offset+(position>>3)]>>(position&7))&1)
    }
    return value
}
function readIndex(){
    if(index!==undefined)return index
    if(!fs.existsSync(path.join(indexPath,'cards.json')))return index=null
    const cards=JSON.parse(fs.readFileSync(path.join(indexPath,'cards.json'),'utf8'))
    if(cards.length>=stride)throw Error('Keypoint index exceeds card identifier capacity')
    const read=(file,Type)=>{
        const bytes=fs.readFileSync(path.join(indexPath,file))
        if(bytes.length%Type.BYTES_PER_ELEMENT)throw Error('Invalid keypoint index')
        return new Type(bytes.buffer,bytes.byteOffset,bytes.byteLength/Type.BYTES_PER_ELEMENT)
    }
    const descriptors=fs.readFileSync(path.join(indexPath,'descriptors.bin')),owners=read('owners.bin',Uint16Array)
    const coordinates=read('coordinates.bin',Float32Array)
    if(descriptors.length!==owners.length*32||coordinates.length!==owners.length*2)throw Error('Invalid keypoint descriptors')
    const buckets=Array.from({length:tables},(_,table)=>{
        const offsets=read(table+'.offsets',Uint32Array),entries=read(table+'.entries',Uint32Array)
        if(offsets.length!==(1<<bits)+1||entries.length!==owners.length||offsets[offsets.length-1]!==entries.length)throw Error('Invalid keypoint buckets')
        return {offsets,entries}
    })
    const ranges=new Map()
    for(let i=0;i<owners.length;i++){
        const range=ranges.get(owners[i])
        if(range){if(range.end!==i)throw Error('Noncontiguous keypoint descriptors');range.end=i+1}
        else ranges.set(owners[i],{start:i,end:i+1})
    }
    return index={cards,buckets,descriptors:new Uint32Array(descriptors.buffer,descriptors.byteOffset,descriptors.byteLength/4),owners,ranges,coordinates}
}
async function describe(buffer,cv,orb,reference=false,width=360){
    const image=sharp(buffer,{limitInputPixels:20000000}).rotate()
    const resized=reference?image.resize(360,504,{fit:'fill'}):image.resize(width,Math.round(width*4/3),{fit:'inside',withoutEnlargement:true})
    const {data,info}=await resized.removeAlpha().greyscale().raw().toBuffer({resolveWithObject:true})
    const matrix=cv.matFromArray(info.height,info.width,cv.CV_8UC1,data)
    const keypoints=new cv.KeyPointVector(),descriptors=new cv.Mat(),mask=new cv.Mat()
    try{orb.detectAndCompute(matrix,mask,keypoints,descriptors);return {image:matrix,keypoints,descriptors}}
    catch(error){matrix.delete();keypoints.delete();descriptors.delete();throw error}
    finally{mask.delete()}
}
function shortlist(descriptors,lookup){
    const votes=new Float64Array(lookup.cards.length)
    const words=new Uint32Array(descriptors.data.buffer,descriptors.data.byteOffset,descriptors.data.byteLength/4)
    for(let row=0;row<descriptors.rows;row++){
      const matches=new Map(),seen=new Set(),offset=row*32
      for(let table=0;table<tables;table++){
        const {offsets,entries}=lookup.buckets[table],key=descriptorKey(descriptors.data,offset,table)
          for(const probe of [key,key^1,key^32,key^1024,key^32768]){
            const low=offsets[probe],end=offsets[probe+1]
            if(end-low>160)continue
            for(let i=low;i<end;i++){
                const descriptor=entries[i]
                if(seen.has(descriptor))continue
                seen.add(descriptor)
                let distance=0
                for(let b=0;b<8&&distance<=55;b++)distance+=bitCount(words[row*8+b]^lookup.descriptors[descriptor*8+b])
                if(distance>55)continue
                const owner=lookup.owners[descriptor]
                matches.set(owner,Math.min(matches.get(owner)??256,distance))
            }
          }
      }
      for(const [owner,distance] of matches)votes[owner]+=(56-distance)/56
    }
    const minimum=Math.max(1,Math.max(...votes)/4)
    return Array.from(votes,(score,i)=>({score,i})).filter(x=>x.score>=minimum)
        .sort((a,b)=>b.score-a.score).slice(0,64).map(({i})=>({...lookup.cards[i],index:i}))
}
async function compareKeypoints(buffer,{signal,measure,quick=false}={}){
    let phase=performance.now()
    const report=name=>{const now=performance.now();measure?.('keypoints-'+name,now-phase);phase=now}
    const lookup=readIndex()
    report('load')
    if(!lookup)return null
    const {cv}=await loadCv(),orb=new cv.ORB(900),matcher=new cv.BFMatcher(cv.NORM_HAMMING,false)
    const correlation=createCorrelation(cv)
    const queries=[]
    let quickQuery,boundaryQuery
    const results=[]
    try{
        const boundary=await cropUprightCard(buffer,{nested:true,edges:true})
        for(const [image,width] of [[buffer,360],[buffer,600],...(boundary?[[boundary,600]]:[])]){
            const query=await describe(image,cv,orb,false,width)
            if(image===buffer&&queries.some(other=>other.image.cols===query.image.cols&&other.image.rows===query.image.rows)){
                query.image.delete();query.keypoints.delete();query.descriptors.delete()
            }else{
                queries.push(query)
                if(image===buffer)quickQuery=query
                else boundaryQuery=query
            }
        }
        report('describe-query')
        const cards=new Map()
        for(const query of queries)for(const card of shortlist(query.descriptors,lookup)){
            if(!cards.has(card.id))cards.set(card.id,{card,queries:[]})
            cards.get(card.id).queries.push(query)
        }
        report('lookup')
        const ranked=[]
        for(const {card,queries:matchingQueries} of cards.values()){
            checkAbort(signal)
            const {start,end}=lookup.ranges.get(card.index)
            const bytes=new Uint8Array(lookup.descriptors.buffer,lookup.descriptors.byteOffset+start*32,(end-start)*32)
            const reference=cv.matFromArray(end-start,32,cv.CV_8UC1,bytes)
            let count=0,bestQuery
            try{for(const query of quick?matchingQueries.filter(query=>query===quickQuery||query===boundaryQuery):matchingQueries){
                const matches=new cv.DMatchVector(),distinct=new Map()
                try{
                    // Query the small reference here; the final match retains the ratio test.
                    matcher.match(reference,query.descriptors,matches)
                    for(let i=0;i<matches.size();i++){
                        const match=matches.get(i)
                        if(match.distance<=55&&match.distance<(distinct.get(match.trainIdx)?.distance??256))distinct.set(match.trainIdx,match)
                    }
                    if(distinct.size<4)continue
                    const from=[],to=[]
                    for(const match of distinct.values()){
                        const point=query.keypoints.get(match.trainIdx).pt,i=start+match.queryIdx
                        from.push(point.x,point.y);to.push(lookup.coordinates[i*2],lookup.coordinates[i*2+1])
                    }
                    const source=cv.matFromArray(distinct.size,1,cv.CV_32FC2,from),target=cv.matFromArray(distinct.size,1,cv.CV_32FC2,to),mask=new cv.Mat()
                    let transform
                    try{
                        transform=cv.findHomography(source,target,cv.RANSAC,2,mask,100,.99)
                        if(transform.empty())continue
                        let inliers=0,art=0
                        for(let i=0;i<mask.data.length;i++)if(mask.data[i]){
                            inliers++
                            if(to[i*2+1]>card.height*.2&&to[i*2+1]<card.height*.6)art++
                        }
                        if(inliers>=4&&art>=1){
                            const support=inliers*inliers+art
                            if(support>count){count=support;bestQuery=query}
                        }
                    }finally{source.delete();target.delete();mask.delete();transform?.delete()}
                }finally{matches.delete()}
            }}finally{reference.delete()}
            if(count>=4)ranked.push({card,count,bestQuery})
        }
        report('rank')
        const references=new Map()
        const referenceFor=async card=>{
            if(references.has(card.id))return references.get(card.id)
            const shard=process.env.POCKETBOOK_COMPACT_INDEX?.split(path.delimiter).find(file=>path.basename(file)===card.shard)
            const image=getCompactImage(card.id,shard)
            let reference=null
            if(image&&image.hash===card.thumbnailHash){
                const data=await pixels(image.bytes)
                // The old RGB-channel hash also had 64 bits, so its shape cannot establish compatibility.
                const hash=card.artHashVersion===1?card.artHash:await artHash(data)
                reference={image,pixels:data,hash}
            }
            references.set(card.id,reference)
            return reference
        }
        for(const {card,bestQuery} of ranked.sort((a,b)=>b.count-a.count).slice(0,quick?2:16)){
            checkAbort(signal)
            const parent=await referenceFor(card)
            if(!parent)continue
            const {image}=parent
            const ref=await describe(image.bytes,cv,orb,true)
            try{
              for(const query of quick?[bestQuery]:queries){
                const matches=new cv.DMatchVectorVector()
                try{
                matcher.knnMatch(query.descriptors,ref.descriptors,matches,2)
                const from=[],to=[],distinct=new Map()
                for(let i=0;i<matches.size();i++){
                    const pair=matches.get(i)
                    try{if(pair.size()===2){
                        const first=pair.get(0),second=pair.get(1)
                        if(first.distance<.72*second.distance){
                            if(first.distance<(distinct.get(first.trainIdx)?.distance??256))distinct.set(first.trainIdx,first)
                        }
                    }}finally{pair.delete()}
                }
                for(const match of distinct.values()){
                    const a=query.keypoints.get(match.queryIdx).pt,b=ref.keypoints.get(match.trainIdx).pt
                    from.push(a.x,a.y);to.push(b.x,b.y)
                }
                if(from.length<40)continue
                const source=cv.matFromArray(from.length/2,1,cv.CV_32FC2,from)
                const target=cv.matFromArray(to.length/2,1,cv.CV_32FC2,to),inliers=new cv.Mat(),aligned=new cv.Mat()
                let transform
                try{
                    transform=cv.findHomography(source,target,cv.RANSAC,3*ref.image.cols/360,inliers)
                    if(transform.empty())continue
                    const count=Array.from(inliers.data).reduce((sum,v)=>sum+v,0)
                    if(count<20||count/(from.length/2)<.55)continue
                    const support=[]
                    for(let i=0;i<inliers.data.length;i++)if(inliers.data[i])support.push(to[i*2],to[i*2+1])
                    if(!supportedProjection(cv,transform,support,ref.image.cols,ref.image.rows,query.image.cols,query.image.rows))continue
                    for(let i=0;i<3;i++)transform.data64F[i]*=360/ref.image.cols
                    for(let i=3;i<6;i++)transform.data64F[i]*=504/ref.image.rows
                    const inputMask=cv.Mat.ones(query.image.rows,query.image.cols,cv.CV_8UC1),coverage=new cv.Mat()
                    try{
                        cv.warpPerspective(inputMask,coverage,transform,new cv.Size(360,504),cv.INTER_NEAREST)
                        if([[40,16,155,29],[22,466,310,22]].some(([x,y,w,h])=>{
                            let visible=0
                            for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)visible+=coverage.data[j*360+i]>0?1:0
                            return visible<w*h*.95
                        }))continue
                    }finally{inputMask.delete();coverage.delete()}
                    cv.warpPerspective(query.image,aligned,transform,new cv.Size(360,504))
                    const photo=Buffer.from(aligned.data)
                    if(correlation(photo,parent.pixels,[62,105,220,150],4,4,6)<.25)continue
                    if(quick&&printingScore(photo,parent.pixels,correlation)===null)continue
                    const posed=[]
                    for(const {card:printingCard} of cards.values()){
                        checkAbort(signal)
                        if(printingCard.name!==card.name&&printingCard.artHashVersion===1&&parent.hash.reduce((n,bit,i)=>n+(bit!==printingCard.artHash[i]),0)>24)continue
                        const candidate=await referenceFor(printingCard)
                        if(!candidate)continue
                        if(printingCard.name!==card.name&&parent.hash.reduce((n,bit,i)=>n+(bit!==candidate.hash[i]),0)>24)continue
                        const reference=candidate.pixels
                        if(correlation(photo,reference,[62,105,220,150],4,4,6)<.2)continue
                        const score=printingScore(photo,reference,correlation)
                        if(score!==null)posed.push({card:printingCard,count,photo,reference,score})
                    }
                    results.push(...posed)
                    const selected=recognitionFor(posed)
                    if(selected)return selected
                }finally{source.delete();target.delete();inliers.delete();aligned.delete();transform?.delete()}
                }finally{matches.delete()}
              }
            }finally{ref.image.delete();ref.keypoints.delete();ref.descriptors.delete()}
        }
    }finally{
        report('printing')
        orb.delete();matcher.delete()
        for(const query of queries){query.image.delete();query.keypoints.delete();query.descriptors.delete()}
    }
    checkAbort(signal)
    return recognitionFor(results)
}
function printingScore(photo,reference,correlation){
    const art=correlation(photo,reference,[62,105,220,150],4,4,3)
    if(art<.25)return null
    const title=correlation(photo,reference,[40,16,155,29],15,12,2)
    if(title<.5)return null
    const wideFooter=correlation(photo,reference,[22,466,310,22],15,12,2)
    const printing=correlation(photo,reference,[22,466,115,25],8,8,2)
    if(art<.4&&(title<.65||wideFooter<.5))return null
    // shortcut: foil glare needs stronger title/art evidence when the long footer is weak; widen with labeled photos.
    if(wideFooter<.28&&!(wideFooter>=.18&&printing>=.45&&title>=.65&&art>=.55))return null
    return .4*title+.35*Math.max(wideFooter,.6*printing)+.25*art
}
function supportedProjection(cv,transform,points,width,height,photoWidth,photoHeight){
    const xs=points.filter((_,i)=>i%2===0),ys=points.filter((_,i)=>i%2===1)
    if(Math.max(...xs)-Math.min(...xs)<width*.25||Math.max(...ys)-Math.min(...ys)<height*.2)return false
    if(ys.filter(y=>y>height*.2&&y<height*.6).length<4)return false
    const source=cv.matFromArray(points.length/2,1,cv.CV_32FC2,points),hull=new cv.Mat(),inverse=new cv.Mat()
    const corners=cv.matFromArray(4,1,cv.CV_32FC2,[0,0,width-1,0,width-1,height-1,0,height-1]),projected=new cv.Mat()
    try{
        cv.convexHull(source,hull)
        if(Math.abs(cv.contourArea(hull))<width*height*.01||!cv.invert(transform,inverse))return false
        cv.perspectiveTransform(corners,projected,inverse)
        if(!cv.isContourConvex(projected))return false
        const p=projected.data32F
        for(let i=0;i<8;i+=2)if(!Number.isFinite(p[i])||!Number.isFinite(p[i+1])||
            p[i]<-photoWidth*.1||p[i]>photoWidth*1.1||p[i+1]<-photoHeight*.1||p[i+1]>photoHeight*1.1)return false
        return Math.abs(cv.contourArea(projected))>=photoWidth*photoHeight*.01
    }finally{source.delete();hull.delete();inverse.delete();corners.delete();projected.delete()}
}
function recognitionFor(results){
    const distinct=new Map()
    for(const result of results)if(result.score>(distinct.get(result.card.id)?.score??0))distinct.set(result.card.id,result)
    const ordered=[...distinct.values()].sort((a,b)=>b.score-a.score)
    let [best,next]=ordered
    if(!best)return null
    if(next&&best.score-next.score<.07){
        const close=ordered.filter(result=>best.score-result.score<.07)
        if(!close.every(result=>result.card.name===best.card.name&&result.card.language===best.card.language))return null
        if(close.every(result=>result.card.number!==null)&&new Set(close.map(result=>result.card.number+'/'+result.card.setTotal)).size!==close.length)return null
        const choices=[]
        for(const region of [[22,466,115,25],[270,466,65,25]]){
            const scores=close.map(result=>({result,score:correlation(result.photo,result.reference,region,8,8)})).sort((a,b)=>b.score-a.score)
            if(scores[0].score>=.65&&scores[0].score-scores[1].score>=.10&&
                correlation(scores[0].result.reference,scores[1].result.reference,region,8,8)<.9)choices.push(scores[0].result)
        }
        if(!choices.length||choices.some(result=>result.card.id!==choices[0].card.id))return null
        best=choices[0]
    }
    const {thumbnailHash,index:cardIndex,width,height,shard,artHash,artHashVersion,...card}=best.card
    return {indexCards:[{...card,image:'/api/cards/catalog/compact-image/'+encodeURIComponent(card.id),
        prices:[],person:'Pokémon',needsReview:true,matchScore:best.score}],candidates:[],ocr:{},
        method:'printing+edges',evidenceLimited:true}
}
function preloadKeypoints(){try{return readIndex()}catch{index=null;return null}}
module.exports={compareKeypoints,descriptorKey,preloadKeypoints}
