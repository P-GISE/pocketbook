const path=require('node:path')
const sharp=require('sharp')
const WIDTH=128,HEIGHT=180,VERSION='opencv-canny-128x180-v1'
let cvPromise
function loadCv(){
    if(!cvPromise)cvPromise=new Promise((resolve,reject)=>{
        const cv=require(path.join(__dirname, process.env.NODE_ENV === 'production'
            ? '../../front/dist/opencv/opencv.js' : '../../front/public/opencv/opencv.js'))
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
function unpack(bits){const result=new Uint8Array(WIDTH*HEIGHT);for(let i=0;i<result.length;i++)result[i]=(bits[i>>3]>>(i&7))&1;return result}
function distanceMap(mask){
    const d=new Float32Array(mask.length)
    for(let i=0;i<d.length;i++)d[i]=mask[i]?0:1000
    for(let y=0;y<HEIGHT;y++)for(let x=0;x<WIDTH;x++){const i=y*WIDTH+x;if(x)d[i]=Math.min(d[i],d[i-1]+1);if(y)d[i]=Math.min(d[i],d[i-WIDTH]+1)}
    for(let y=HEIGHT-1;y>=0;y--)for(let x=WIDTH-1;x>=0;x--){const i=y*WIDTH+x;if(x<WIDTH-1)d[i]=Math.min(d[i],d[i+1]+1);if(y<HEIGHT-1)d[i]=Math.min(d[i],d[i+WIDTH]+1)}
    return d
}
function edgeSimilarity(aBits,bBits){
    if(aBits.length!==2880||bBits.length!==2880)return 0
    const a=unpack(aBits),b=unpack(bBits),ad=distanceMap(a),bd=distanceMap(b)
    const region=(top,bottom)=>{
        let sa=0,sb=0,na=0,nb=0
        for(let y=top;y<bottom;y++)for(let x=7;x<WIDTH-7;x++){const i=y*WIDTH+x;if(a[i]){na++;sa+=Math.exp(-bd[i]/1.5)}if(b[i]){nb++;sb+=Math.exp(-ad[i]/1.5)}}
        if(na<12||nb<12)return 0
        return (sa/na+sb/nb)/2
    }
    // Artwork is more discriminative than the nearly identical printed frame.
    return .65*region(35,105)+.35*region(8,HEIGHT-8)
}
module.exports={edgeDescriptor,edgeSimilarity,VERSION,WIDTH,HEIGHT}
