import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const source=await readFile(new URL('../src/lib/cardScan.js',import.meta.url),'utf8')
const {findUploadCardOutline}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)

function outlineCv(later=false){
    let live=0,mode=0
    class Mat {constructor(){live++}delete(){live--}static ones(){return new Mat()}}
    class MatVector extends Mat {size(){return this.items.length}get(i){return {...this.items[i],delete(){}}}}
    const shapes=[{left:.05,right:.95,top:.05,bottom:.95,area:.81},{left:.2,right:.8,top:.2,bottom:.8,area:.36}]
    const cv={Mat,MatVector,Size:class{constructor(width,height){Object.assign(this,{width,height})}},
        imread:()=>new Mat(),resize:(src,out,size)=>Object.assign(out,{cols:size.width,rows:size.height}),
        cvtColor(){},GaussianBlur(){},morphologyEx(){},Canny(){mode=4},
        threshold:(gray,binary,value,max,kind)=>{mode=kind},adaptiveThreshold:()=>{mode=3},
        findContours:(binary,contours)=>{contours.items=later&&mode!==3?[shapes[0]]:shapes},
        contourArea:shape=>shape.area*857*1200,arcLength:()=>1000,isContourConvex:()=>true,
        approxPolyDP:(shape,polygon)=>Object.assign(polygon,{rows:4,area:shape.area,data32S:[shape.left*856,shape.top*1199,shape.right*856,shape.top*1199,shape.right*856,shape.bottom*1199,shape.left*856,shape.bottom*1199]}),
        THRESH_BINARY:1,THRESH_BINARY_INV:2,THRESH_OTSU:0}
    return {cv,live:()=>live}
}

test('a larger invalid outline cannot hide a smaller verified card',()=>{
    const f=outlineCv()
    const result=findUploadCardOutline(f.cv,{width:900,height:1260},points=>points[0].x>.1)
    assert.ok(result&&Math.abs(result[0].x-.2)<.01)
    assert.equal(f.live(),0)
})

test('invalid threshold candidates do not prevent later adaptive detection',()=>{
    const f=outlineCv(true)
    const result=findUploadCardOutline(f.cv,{width:900,height:1260},points=>points[0].x>.1)
    assert.ok(result&&Math.abs(result[0].x-.2)<.01)
    assert.equal(f.live(),0)
})
