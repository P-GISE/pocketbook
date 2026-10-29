let modelPromise
const SIZE = 480

export function decodeCardCorners(output, threshold = 0.65) {
    if (output.dims.length !== 3 || output.dims[1] !== 17) throw Error('지원하지 않는 모서리 모델입니다.')
    const n = output.dims[2], data = output.data
    let best = null
    for (let i=0;i<n;i++) {
        const score = data[4*n+i]
        if (!Number.isFinite(score) || score<threshold || (best && score<=best.score)) continue
        const points = []
        for (let k=0;k<4;k++) {
            const x=data[(5+k*3)*n+i]/SIZE,y=data[(6+k*3)*n+i]/SIZE,visibility=data[(7+k*3)*n+i]
            if (![x,y,visibility].every(Number.isFinite) || visibility<0.75 || x<0 || x>1 || y<0 || y>1) break
            points.push({x,y})
        }
        if (points.length!==4) continue
        const turns=points.map((p,k)=>{const b=points[(k+1)%4],c=points[(k+2)%4];return (b.x-p.x)*(c.y-b.y)-(b.y-p.y)*(c.x-b.x)})
        if (!turns.every(t=>t>0.001)) continue
        const area=Math.abs(points.reduce((sum,p,k)=>sum+p.x*points[(k+1)%4].y-points[(k+1)%4].x*p.y,0))/2
        if (area<0.025 || area>0.98) continue
        best={points,score}
    }
    return best
}

export async function prepareCardCornerModel() {
    if (!modelPromise) modelPromise=(async()=>{
        const ort=await import('onnxruntime-web/wasm')
        ort.env.wasm.numThreads=1
        ort.env.wasm.wasmPaths=new URL(`${import.meta.env.BASE_URL}onnx/`,window.location.origin).href
        const session=await ort.InferenceSession.create(`${import.meta.env.BASE_URL}models/tcg-card-detector/card_pose_480.onnx`,{executionProviders:['wasm']})
        // Each inference owns its input canvas so overlapping uploads cannot mix pixels.
        return { async detect(frame) {
            const canvas=document.createElement('canvas')
            canvas.width=SIZE;canvas.height=SIZE
            const context=canvas.getContext('2d',{willReadFrequently:true})
            context.drawImage(frame,0,0,SIZE,SIZE)
            const rgba=context.getImageData(0,0,SIZE,SIZE).data,n=SIZE*SIZE,data=new Float32Array(n*3)
            for(let i=0;i<n;i++)for(let c=0;c<3;c++)data[c*n+i]=rgba[i*4+c]/255
            const tensor=new ort.Tensor('float32',data,[1,3,SIZE,SIZE])
            let outputs
            try {outputs=await session.run({[session.inputNames[0]]:tensor});return decodeCardCorners(outputs[session.outputNames[0]])}
            finally {tensor.dispose();if(outputs)Object.values(outputs).forEach(t=>t.dispose())}
        }}
    })().catch(error=>{modelPromise=null;throw error})
    return modelPromise
}
