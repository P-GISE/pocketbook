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
async function cropUprightCard(buffer){
    const {cv}=await loadCv()
    const {data,info}=await sharp(buffer,{limitInputPixels:20000000}).rotate()
        .resize(480,640,{fit:'inside',withoutEnlargement:true}).greyscale().raw().toBuffer({resolveWithObject:true})
    const {width,height}=info
    const gray=cv.matFromArray(height,width,cv.CV_8UC1,data)
    const mask=new cv.Mat(),hierarchy=new cv.Mat(),contours=new cv.MatVector()
    let best
    try{
        cv.threshold(gray,mask,0,255,cv.THRESH_BINARY_INV|cv.THRESH_OTSU)
        cv.findContours(mask,contours,hierarchy,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE)
        for(let i=0;i<contours.size();i++){
            const contour=contours.get(i)
            try{
                const rect=cv.boundingRect(contour),area=rect.width*rect.height
                const ratio=rect.width/rect.height
                if(rect.x<4||rect.y<4||rect.x+rect.width>width-4||rect.y+rect.height>height-4||
                    ratio<.68||ratio>.78||area<width*height*.25||
                    Math.abs(cv.contourArea(contour))<area*.85)continue
                if(!best||area>best.width*best.height)best=rect
            }finally{contour.delete()}
        }
    }finally{gray.delete();mask.delete();hierarchy.delete();contours.delete()}
    if(!best)return null
    return sharp(buffer,{limitInputPixels:20000000}).rotate()
        .resize(width,height,{fit:'fill'}).extract({left:best.x,top:best.y,width:best.width,height:best.height})
        .png().toBuffer()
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
