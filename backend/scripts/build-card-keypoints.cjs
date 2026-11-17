const fs=require('node:fs')
const path=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const sharp=require('sharp')
const {loadCv}=require('../lib/card-edges')
const {descriptorKey}=require('../lib/card-keypoints')
const root=process.argv[2],part=process.argv[3]
if(!root||!path.isAbsolute(root))throw Error('Absolute output directory required')
async function main(){
    fs.mkdirSync(root,{recursive:true})
    if(part==='merge'){
        const groups=[0,1].map(n=>JSON.parse(fs.readFileSync(path.join(root,'cards-'+n+'.json'),'utf8')))
        const cards=groups.flat().sort((a,b)=>a.index-b.index)
        if(cards.length>=65536||cards.some((card,i)=>card.index!==i))throw Error('Incomplete card keypoint inventory')
        const descriptors=[0,1].map(n=>fs.readFileSync(path.join(root,'descriptors-'+n+'.bin')))
        const count=descriptors.reduce((sum,b)=>sum+b.length/36,0)
        if(!Number.isInteger(count)||count>=8388608)throw Error('Incomplete or oversized descriptors')
        const packed=Buffer.alloc(count*32),owners=new Uint16Array(count)
        let descriptor=0
        for(const bytes of descriptors)for(let offset=0;offset<bytes.length;offset+=36){
            const owner=bytes.readUInt32LE(offset)
            if(owner>=cards.length)throw Error('Invalid descriptor owner')
            owners[descriptor]=owner
            packed.set(bytes.subarray(offset+4,offset+36),descriptor++*32)
        }
        fs.writeFileSync(path.join(root,'descriptors.bin'),packed)
        fs.writeFileSync(path.join(root,'owners.bin'),Buffer.from(owners.buffer))
        const coordinates=Buffer.concat([0,1].map(n=>fs.readFileSync(path.join(root,'coordinates-'+n+'.bin'))))
        if(coordinates.length!==count*8)throw Error('Incomplete keypoint coordinates')
        fs.writeFileSync(path.join(root,'coordinates.bin'),coordinates)
        for(let table=0;table<8;table++){
            const sorted=new Float64Array(count)
            for(let i=0;i<count;i++)sorted[i]=descriptorKey(packed,i*32,table)*8388608+i
            sorted.sort()
            const offsets=new Uint32Array((1<<20)+1),entries=new Uint32Array(count)
            for(let i=0;i<count;i++){
                const key=Math.floor(sorted[i]/8388608)
                offsets[key+1]++
                entries[i]=sorted[i]%8388608
            }
            for(let i=1;i<offsets.length;i++)offsets[i]+=offsets[i-1]
            fs.writeFileSync(path.join(root,table+'.offsets'),Buffer.from(offsets.buffer))
            fs.writeFileSync(path.join(root,table+'.entries'),Buffer.from(entries.buffer))
        }
        fs.writeFileSync(path.join(root,'cards.json'),JSON.stringify(cards.map(({index,...card})=>card)))
        console.log(JSON.stringify({cards:cards.length,descriptors:count}))
        return
    }
    if(!['0','1'].includes(part))throw Error('Worker partition required')
    const files=process.env.POCKETBOOK_COMPACT_INDEX?.split(path.delimiter).filter(Boolean)
    if(!files?.length)throw Error('Compact index paths required')
    const {cv}=await loadCv(),orb=new cv.ORB(256),cards=[]
    const output=fs.openSync(path.join(root,'descriptors-'+part+'.bin'),'w')
    const positions=fs.openSync(path.join(root,'coordinates-'+part+'.bin'),'w')
    let index=0
    try{
        for(let shard=0;shard<files.length;shard++){
            const db=new DatabaseSync(files[shard],{readOnly:true})
            try{
                const rows=db.prepare(`SELECT provider,language,external_id,name,set_code,printed_number,printed_total,
                    image_url,thumbnail,thumbnail_sha256 FROM verified_photo ORDER BY rowid`)
                for(const row of rows.iterate()){
                    const cardIndex=index++
                    if(cardIndex%2!==Number(part))continue
                    const bytes=Buffer.from(row.thumbnail)
                    if(require('node:crypto').createHash('sha256').update(bytes).digest('hex')!==row.thumbnail_sha256)throw Error('Thumbnail checksum mismatch')
                    const {data,info}=await sharp(bytes).resize(360,504,{fit:'inside',withoutEnlargement:true})
                        .removeAlpha().greyscale().raw().toBuffer({resolveWithObject:true})
                    const image=cv.matFromArray(info.height,info.width,cv.CV_8UC1,data),mask=new cv.Mat()
                    const keypoints=new cv.KeyPointVector(),descriptors=new cv.Mat()
                    try{
                        orb.detectAndCompute(image,mask,keypoints,descriptors)
                        const strongest=Array.from({length:keypoints.size()},(_,i)=>i)
                            .sort((a,b)=>keypoints.get(b).response-keypoints.get(a).response).slice(0,80)
                        for(const i of strongest){
                            const record=Buffer.alloc(36)
                            record.writeUInt32LE(cardIndex)
                            record.set(descriptors.data.subarray(i*32,i*32+32),4)
                            fs.writeSync(output,record)
                            const point=keypoints.get(i).pt,coordinates=Buffer.alloc(8)
                            coordinates.writeFloatLE(point.x);coordinates.writeFloatLE(point.y,4)
                            fs.writeSync(positions,coordinates)
                        }
                    }finally{image.delete();mask.delete();keypoints.delete();descriptors.delete()}
                    const full=await require('../lib/printing-comparison').pixels(bytes)
                    const artHash=await require('../lib/printing-comparison').artHash(full)
                    cards.push({index:cardIndex,id:[row.provider,row.language,row.external_id].join(':'),shard:path.basename(files[shard]),
                        language:row.language,name:row.name,setCode:row.set_code,number:row.printed_number,
                        setTotal:row.printed_total,source:row.image_url,thumbnailHash:row.thumbnail_sha256,
                        width:info.width,height:info.height,artHash,artHashVersion:1})
                    if(cards.length%1000===0)console.log(JSON.stringify({part,cards:cards.length}))
                }
            }finally{db.close()}
        }
    }finally{orb.delete();fs.closeSync(output);fs.closeSync(positions)}
    fs.writeFileSync(path.join(root,'cards-'+part+'.json'),JSON.stringify(cards))
    console.log(JSON.stringify({part,complete:cards.length}))
}
main().catch(error=>{console.error(error.message);process.exitCode=1})
