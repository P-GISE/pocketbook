const sharp=require('sharp')
const {loadCv,cropUprightCard}=require('./card-edges')
async function printingMarks(buffer){
    const {cv}=await loadCv()
    const {data,info}=await sharp(buffer,{limitInputPixels:20000000}).resize(360,504,{fit:'fill'})
        .extract({left:260,top:180,width:95,height:110}).toColourspace('srgb').removeAlpha().raw().toBuffer({resolveWithObject:true})
    const maskData=new Uint8Array(info.width*info.height)
    for(let i=0;i<maskData.length;i++){
        const r=data[i*3],g=data[i*3+1],b=data[i*3+2]
        maskData[i]=r>100&&g>30&&r>g*1.3&&r>b*1.3?255:0
    }
    const mask=cv.matFromArray(info.height,info.width,cv.CV_8UC1,maskData),kernel=cv.Mat.ones(3,3,cv.CV_8U)
    const contours=new cv.MatVector(),hierarchy=new cv.Mat(),boxes=[]
    try{
        cv.morphologyEx(mask,mask,cv.MORPH_CLOSE,kernel)
        cv.findContours(mask,contours,hierarchy,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE)
        for(let i=0;i<contours.size();i++){
            const contour=contours.get(i)
            try{
                const area=Math.abs(cv.contourArea(contour)),box=cv.boundingRect(contour),ratio=box.width/box.height
                if(area<40||area>info.width*info.height*.7||box.width<8||box.height<8||ratio<.4||ratio>2)continue
                if(box.width>info.width*.85&&box.height>info.height*.85)continue
                boxes.push(box)
            }finally{contour.delete()}
        }
        return {mask:Uint8Array.from(mask.data),boxes,width:info.width,height:info.height}
    }finally{mask.delete();kernel.delete();contours.delete();hierarchy.delete()}
}
async function photographedCard({buffer,width,height,matrix}){
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>20000000||
        !Array.isArray(matrix)||matrix.length!==9||!matrix.every(Number.isFinite))throw Error('Invalid printing pose')
    const {cv}=await loadCv()
    const data=await sharp(buffer,{limitInputPixels:20000000}).rotate().resize(width,height,{fit:'fill'})
        .toColourspace('srgb').removeAlpha().raw().toBuffer()
    const source=cv.matFromArray(height,width,cv.CV_8UC3,data),transform=cv.matFromArray(3,3,cv.CV_64F,matrix),aligned=new cv.Mat()
    try{
        cv.warpPerspective(source,aligned,transform,new cv.Size(360,504))
        return await sharp(Buffer.from(aligned.data),{raw:{width:360,height:504,channels:3}}).png().toBuffer()
    }finally{source.delete();transform.delete();aligned.delete()}
}
async function hasUnexplainedPrintingMark(photo,reference,{pose}={}){
    if(pose)photo=await photographedCard(pose)
    let source=await cropUprightCard(photo,{yellow:true})
    if(!source){
        const padded=await sharp(photo).extend({top:12,bottom:12,left:12,right:12,background:'#fff'}).png().toBuffer()
        source=await cropUprightCard(padded,{yellow:true})
    }
    photo=source||photo
    const padded=await sharp(reference).extend({top:12,bottom:12,left:12,right:12,background:'#fff'}).png().toBuffer()
    const frame=await cropUprightCard(padded,{yellow:true})||reference
    const [observed,expected]=await Promise.all([printingMarks(photo),printingMarks(frame)])
    // shortcut: this checks the orange mark area used by 2022 pumpkin stamps; other mark families need labeled coverage.
    return observed.boxes.some(box=>{
        let present=0,known=0
        for(let y=Math.max(0,box.y-4);y<Math.min(observed.height,box.y+box.height+4);y++)
            for(let x=Math.max(0,box.x-4);x<Math.min(observed.width,box.x+box.width+4);x++){
                present+=observed.mask[y*observed.width+x]?1:0
                known+=expected.mask[y*observed.width+x]?1:0
            }
        return present>=80&&known<present*.15
    })
}
module.exports={hasUnexplainedPrintingMark}
