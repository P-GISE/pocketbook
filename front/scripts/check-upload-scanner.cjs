// Actual OpenCV verification. Pass a downloaded OpenCV.js path as argv[2].
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const root = path.resolve(__dirname, '..')
const cv = require(path.resolve(root, process.argv[2] || 'public/vendor/opencv-4.13.0.js'))

;(async () => {
    await new Promise((resolve,reject) => {
        const timer = setInterval(() => { if (cv.Mat) { clearInterval(timer); clearTimeout(timeout); resolve() } },50)
        const timeout = setTimeout(() => { clearInterval(timer); reject(Error('OpenCV initialization timed out')) },15000)
    })
    const code = fs.readFileSync(path.join(root,'src/lib/cardScan.js'),'utf8')
    const { findUploadCardOutline, warpCardRegion, orderCardCorners } = await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
    cv.imread = frame => frame.mat.clone()
    cv.imshow = (output,mat) => { output.width=mat.cols; output.height=mat.rows; output.data=Buffer.from(mat.data) }
    for (const inverse of [false,true]) {
        const width=1200,height=1000
        const mat=new cv.Mat(height,width,cv.CV_8UC4,new cv.Scalar(inverse?225:45,inverse?220:50,inverse?215:55,255))
        const raw=[300,90,810,160,900,890,200,820]
        const quad=cv.matFromArray(4,1,cv.CV_32SC2,raw)
        const inner=cv.matFromArray(4,1,cv.CV_32SC2,[325,125,785,190,865,850,240,785])
        cv.fillConvexPoly(mat,quad,new cv.Scalar(inverse?25:245,inverse?30:245,inverse?35:245,255))
        cv.fillConvexPoly(mat,inner,new cv.Scalar(95,135,170,255))
        quad.delete();inner.delete()
        const frame={width,height,mat}
        const corners=findUploadCardOutline(cv,frame)
        assert.ok(corners,'Tilted card must be extracted on both light and dark backgrounds')
        const expected=orderCardCorners(Array.from({length:4},(_,i)=>({x:raw[i*2]/(width-1),y:raw[i*2+1]/(height-1)})))
        for(let i=0;i<4;i++) assert.ok(Math.hypot((corners[i].x-expected[i].x)*width,(corners[i].y-expected[i].y)*height)<15,'Detected corners must follow the actual card, not its bounding box')
        const output={}
        warpCardRegion(cv,frame,output,corners)
        assert.ok(output.height>700 && output.width>600,'Keep original card resolution')
        assert.equal(mat.cols,width,'Do not mutate source')
        const qa=path.join(root,'../.omo/evidence/application/upload-scanner')
        fs.mkdirSync(qa,{recursive:true})
        fs.writeFileSync(path.join(qa,`upload-${inverse?'light':'dark'}-result.rgba`),output.data)
        fs.writeFileSync(path.join(qa,`upload-${inverse?'light':'dark'}-result.json`),JSON.stringify({width:output.width,height:output.height,corners}))
        console.log(JSON.stringify({case:inverse?'dark card / light background':'light card / dark background',output:[output.width,output.height],corners}))
        mat.delete()
    }
    const mat=new cv.Mat(1000,1200,cv.CV_8UC4,new cv.Scalar(180,180,180,255))
    assert.equal(findUploadCardOutline(cv,{width:1200,height:1000,mat}),null,'Empty image must not be presented as a card')
    mat.delete()
    console.log('Actual OpenCV upload extraction, perspective warp, source preservation and blank rejection passed.')
})().catch(error=>{console.error(error);process.exitCode=1})
