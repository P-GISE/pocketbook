const path=require('node:path')
const sharp=require('sharp')
const WIDTH=128,HEIGHT=180,VERSION='opencv-canny-128x180-v1'
let cvPromise
function loadCv(){
    if(!cvPromise)cvPromise=new Promise((resolve,reject)=>{
        const cv=require(path.join(__dirname, '../../front', process.env.NODE_ENV === 'production' ? 'dist' : 'public', 'vendor/opencv-4.13.0.js'))
        const start=Date.now()
        const check=()=>{if(cv.Mat)return resolve({cv});if(Date.now()-start>30000)return reject(Error('OpenCV initialization timed out'));setTimeout(check,25)}
        check()
    }).catch(error=>{cvPromise=null;throw error})
    return cvPromise
}
async function edgeDescriptor(buffer){
    const [{cv},gray]=await Promise.all([loadCv(),sharp(buffer,{limitInputPixels:20000000}).rotate().flatten({background:'#fff'}).resize(WIDTH,HEIGHT,{fit:'fill'}).grayscale().raw().toBuffer()])
    const src=cv.matFromArray(HEIGHT,WIDTH,cv.CV_8UC1,gray),blur=new cv.Mat(),edge=new cv.Mat()
    let pixels
    try{cv.GaussianBlur(src,blur,new cv.Size(3,3),0);cv.Canny(blur,edge,35,100);pixels=Buffer.from(edge.data)}finally{src.delete();blur.delete();edge.delete()}
    const bits=Buffer.alloc(Math.ceil(WIDTH*HEIGHT/8))
    for(let i=0;i<pixels.length;i++)if(pixels[i])bits[i>>3]|=1<<(i&7)
    const png=await sharp(pixels,{raw:{width:WIDTH,height:HEIGHT,channels:1}}).png().toBuffer()
    return {bits,png}
}
async function cropUprightCard(buffer,{nested=false,edges=false,yellow=false}={}){
    const {cv}=await loadCv()
    const {data,info}=await sharp(buffer,{limitInputPixels:20000000}).rotate()
        .resize(480,640,{fit:'inside',withoutEnlargement:true}).greyscale().raw().toBuffer({resolveWithObject:true})
    const {width,height}=info
    if(yellow)return cropYellowBorder(buffer,width,height,cv)
    const gray=cv.matFromArray(height,width,cv.CV_8UC1,data)
    const mask=new cv.Mat(),hierarchy=new cv.Mat(),contours=new cv.MatVector()
    let best
    try{
        if(edges){
            cv.GaussianBlur(gray,mask,new cv.Size(3,3),0)
            cv.Canny(mask,mask,30,100)
            const kernel=cv.Mat.ones(3,3,cv.CV_8U)
            try{cv.morphologyEx(mask,mask,cv.MORPH_CLOSE,kernel)}finally{kernel.delete()}
        }else cv.threshold(gray,mask,0,255,cv.THRESH_BINARY_INV|cv.THRESH_OTSU)
        cv.findContours(mask,contours,hierarchy,nested?cv.RETR_LIST:cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE)
        for(let i=0;i<contours.size();i++){
            const contour=contours.get(i)
            try{
                const rect=cv.boundingRect(contour),area=rect.width*rect.height
                const ratio=rect.width/rect.height
                const ink=Math.abs(cv.contourArea(contour))/area
                const frame=rect.width>width*.85&&rect.height>height*.85
                if(rect.x<4||rect.y<4||rect.x+rect.width>width-4||rect.y+rect.height>height-4||
                    ratio<.68||ratio>.78||area<width*height*.25||
                    (!edges&&ink<(nested?(frame ? .05 : .60):.85)))continue
                if(!best||area>best.width*best.height)best=rect
            }finally{contour.delete()}
        }
    }finally{gray.delete();mask.delete();hierarchy.delete();contours.delete()}
    if(!best)return nested?cropYellowBorder(buffer,width,height,cv):null
    if(edges){
        const {autoOrient}=await sharp(buffer,{limitInputPixels:20000000}).metadata()
        const left=Math.floor(best.x*autoOrient.width/width),top=Math.floor(best.y*autoOrient.height/height)
        return sharp(buffer,{limitInputPixels:20000000}).rotate().extract({left,top,
            width:Math.min(autoOrient.width-left,Math.round(best.width*autoOrient.width/width)),
            height:Math.min(autoOrient.height-top,Math.round(best.height*autoOrient.height/height))}).png().toBuffer()
    }
    return sharp(buffer,{limitInputPixels:20000000}).rotate()
        .resize(width,height,{fit:'fill'}).extract({left:best.x,top:best.y,width:best.width,height:best.height})
        .png().toBuffer()
}

async function cropYellowBorder(buffer,width,height,cv){
    const rgb=await sharp(buffer,{limitInputPixels:20000000}).rotate().resize(width,height,{fit:'fill'})
        .toColourspace('srgb').removeAlpha().raw().toBuffer()
    const yellow=new Uint8Array(width*height)
    for(let i=0;i<yellow.length;i++){
        const r=rgb[i*3],g=rgb[i*3+1],b=rgb[i*3+2]
        yellow[i]=r>100&&r>b+40&&g>b+30?255:0
    }
    const mask=cv.matFromArray(height,width,cv.CV_8UC1,yellow)
    const contours=new cv.MatVector(),hierarchy=new cv.Mat(),quad=new cv.Mat(),hull=new cv.Mat(),warped=new cv.Mat()
    let points,largest=width*height*.25
    try{
        cv.findContours(mask,contours,hierarchy,cv.RETR_LIST,cv.CHAIN_APPROX_SIMPLE)
        for(let i=0;i<contours.size();i++){
            const contour=contours.get(i)
            try{
                cv.convexHull(contour,hull)
                const area=Math.abs(cv.contourArea(hull)),box=cv.boundingRect(hull)
                const touchesEdge=box.x<3||box.y<3||box.x+box.width>width-3||box.y+box.height>height-3
                if(area<=largest||box.width/box.height<.65||box.width/box.height>.8||
                    (touchesEdge&&box.width*box.height<width*height*.9))continue
                cv.approxPolyDP(hull,quad,.02*cv.arcLength(hull,true),true)
                if(quad.rows!==4||!cv.isContourConvex(quad))continue
                const corners=Array.from({length:4},(_,j)=>[quad.data32S[j*2],quad.data32S[j*2+1]]).sort((a,b)=>a[1]-b[1])
                const top=corners.slice(0,2).sort((a,b)=>a[0]-b[0]),bottom=corners.slice(2).sort((a,b)=>a[0]-b[0])
                points=[top[0],top[1],bottom[1],bottom[0]].flat()
                largest=area
            }finally{contour.delete()}
        }
        if(!points)return null
        const full=await sharp(buffer,{limitInputPixels:20000000}).rotate().toColourspace('srgb').removeAlpha().raw().toBuffer({resolveWithObject:true})
        const scaled=points.map((v,i)=>v*(i%2?full.info.height/height:full.info.width/width))
        const src=cv.matFromArray(full.info.height,full.info.width,cv.CV_8UC3,full.data)
        const from=cv.matFromArray(4,1,cv.CV_32FC2,scaled),to=cv.matFromArray(4,1,cv.CV_32FC2,[0,0,359,0,359,503,0,503])
        let transform
        try{
            transform=cv.getPerspectiveTransform(from,to)
            cv.warpPerspective(src,warped,transform,new cv.Size(360,504))
            return await sharp(Buffer.from(warped.data),{raw:{width:360,height:504,channels:3}}).png().toBuffer()
        }finally{src.delete();from.delete();to.delete();transform?.delete()}
    }finally{[mask,contours,hierarchy,quad,hull,warped].forEach(mat=>mat.delete())}
}
function unpack(bits){const result=new Uint8Array(WIDTH*HEIGHT);for(let i=0;i<result.length;i++)result[i]=(bits[i>>3]>>(i&7))&1;return result}
function distanceMap(mask){
    const d=new Float32Array(mask.length)
    for(let i=0;i<d.length;i++)d[i]=mask[i]?0:1000
    for(let y=0;y<HEIGHT;y++)for(let x=0;x<WIDTH;x++){const i=y*WIDTH+x;if(x)d[i]=Math.min(d[i],d[i-1]+1);if(y)d[i]=Math.min(d[i],d[i-WIDTH]+1)}
    for(let y=HEIGHT-1;y>=0;y--)for(let x=WIDTH-1;x>=0;x--){const i=y*WIDTH+x;if(x<WIDTH-1)d[i]=Math.min(d[i],d[i+1]+1);if(y<HEIGHT-1)d[i]=Math.min(d[i],d[i+WIDTH]+1)}
    return d
}
const edgeWeights=Float64Array.from({length:1001},(_,distance)=>Math.exp(-distance/1.5))
function compareEdges(aBits){
    if(aBits.length!==2880)return ()=>0
    const a=unpack(aBits),ad=distanceMap(a)
    return bBits=>{
        if(bBits.length!==2880)return 0
        const b=unpack(bBits),bd=distanceMap(b)
        const region=(top,bottom)=>{
            let sa=0,sb=0,na=0,nb=0
            for(let y=top;y<bottom;y++)for(let x=7;x<WIDTH-7;x++){const i=y*WIDTH+x;if(a[i]){na++;sa+=edgeWeights[bd[i]]}if(b[i]){nb++;sb+=edgeWeights[ad[i]]}}
            if(na<12||nb<12)return 0
            return (sa/na+sb/nb)/2
        }
        // Artwork is more discriminative than the nearly identical printed frame.
        return .65*region(35,105)+.35*region(8,HEIGHT-8)
    }
}
function edgeSimilarity(aBits,bBits){return compareEdges(aBits)(bBits)}
module.exports={edgeDescriptor,edgeSimilarity,compareEdges,loadCv,cropUprightCard,VERSION,WIDTH,HEIGHT}
