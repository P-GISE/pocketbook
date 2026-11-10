export function validateCardCorners(points, width, height) {
    if (!points || points.length !== 4 || points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1)) return false
    const cross = points.map((p, i) => {
        const b = points[(i + 1) % 4], c = points[(i + 2) % 4]
        return (b.x - p.x) * (c.y - b.y) - (b.y - p.y) * (c.x - b.x)
    })
    if (!cross.every(value => value > 0.001)) return false
    return points.every((p, i) => Math.hypot((p.x - points[(i + 1) % 4].x) * width, (p.y - points[(i + 1) % 4].y) * height) >= 10)
}

export function orderCardCorners(points) {
    const center = points.reduce((p,q)=>({x:p.x+q.x/4,y:p.y+q.y/4}),{x:0,y:0})
    const ordered = points.map(p=>({...p})).sort((a,b)=>Math.atan2(a.y-center.y,a.x-center.x)-Math.atan2(b.y-center.y,b.x-center.x))
    const first = ordered.reduce((n,p,i)=>p.x+p.y<ordered[n].x+ordered[n].y?i:n,0)
    return ordered.slice(first).concat(ordered.slice(0,first))
}

// A four-sided patch inside the artwork is not necessarily the physical card.
// Require sustained colour separation across each proposed outside edge.
export function hasCardBorderEvidence(rgba, width, height, points) {
    if (!validateCardCorners(points,width,height)) return false
    const pixel=(x,y)=>{
        x=Math.round(x);y=Math.round(y)
        if(x<0||y<0||x>=width||y>=height)return null
        const i=(y*width+x)*4
        return [rgba[i],rgba[i+1],rgba[i+2]]
    }
    const offset=Math.max(2,Math.min(width,height)*0.006)
    return points.every((p,k)=>{
        const q=points[(k+1)%4],ax=p.x*(width-1),ay=p.y*(height-1),dx=(q.x-p.x)*(width-1),dy=(q.y-p.y)*(height-1),length=Math.hypot(dx,dy)
        let supported=0
        for(let j=0;j<32;j++) {
            const t=.12+.76*j/31,x=ax+dx*t,y=ay+dy*t
            // Allow a few pixels of corner-model/rounded-edge error.
            let contrast=0
            for(const shift of [-offset,0,offset]) {
                const a=pixel(x-dy/length*(shift+offset),y+dx/length*(shift+offset))
                const b=pixel(x-dy/length*(shift-offset),y+dx/length*(shift-offset))
                if(a&&b)contrast=Math.max(contrast,Math.hypot(...a.map((v,c)=>v-b[c])))
            }
            if(contrast>=35)supported++
        }
        return supported>=19
    })
}

// Upload scanner: Otsu threshold + opening + convex quadrilateral + homography.
// Reference workflow: https://github.com/webnautes/nudapeu/blob/master/1399-1
export function findUploadCardOutline(cv, frame, valid = () => true) {
    const mats = []
    try {
        const src = cv.imread(frame)
        mats.push(src)
        const small = new cv.Mat(), gray = new cv.Mat(), binary = new cv.Mat(), contours = new cv.MatVector(), hierarchy = new cv.Mat()
        mats.push(small,gray,binary,contours,hierarchy)
        const scale = Math.min(1,1200/frame.width,1200/frame.height)
        cv.resize(src,small,new cv.Size(Math.round(frame.width*scale),Math.round(frame.height*scale)),0,0,cv.INTER_AREA)
        cv.cvtColor(small,gray,cv.COLOR_RGBA2GRAY)
        cv.GaussianBlur(gray,gray,new cv.Size(3,3),0)
        const kernel = cv.Mat.ones(3,3,cv.CV_8U)
        mats.push(kernel)
        let best = null, bestScore = 0
        // Both polarities allow a light card on a dark table or the reverse.
        for (const mode of ['otsu','inverse','adaptive','edges']) {
            // Prefer the solid foreground boundary over a larger blurred edge.
            if ((mode === 'adaptive' || mode === 'edges') && best) break
            if (mode === 'otsu' || mode === 'inverse') {
                cv.threshold(gray,binary,0,255,(mode === 'otsu' ? cv.THRESH_BINARY : cv.THRESH_BINARY_INV) | cv.THRESH_OTSU)
                cv.morphologyEx(binary,binary,cv.MORPH_OPEN,kernel)
            } else if (mode === 'adaptive') {
                cv.adaptiveThreshold(gray,binary,255,cv.ADAPTIVE_THRESH_GAUSSIAN_C,cv.THRESH_BINARY,31,7)
            } else cv.Canny(gray,binary,30,100)
            cv.morphologyEx(binary,binary,cv.MORPH_CLOSE,kernel)
            cv.findContours(binary,contours,hierarchy,cv.RETR_LIST,cv.CHAIN_APPROX_SIMPLE)
            for (let i=0;i<contours.size();i++) {
                const contour = contours.get(i), polygon = new cv.Mat()
                try {
                    if (Math.abs(cv.contourArea(contour)) < small.cols*small.rows*0.025) continue
                    for (const epsilon of [0.015,0.02,0.03]) {
                        cv.approxPolyDP(contour,polygon,epsilon*cv.arcLength(contour,true),true)
                        if (polygon.rows !== 4 || !cv.isContourConvex(polygon)) continue
                        const points = orderCardCorners(Array.from({length:4},(_,k)=>({x:polygon.data32S[k*2]/(small.cols-1),y:polygon.data32S[k*2+1]/(small.rows-1)})))
                        if (!validateCardCorners(points,frame.width,frame.height)) continue
                        // A surrounding image/table boundary is not a detected card.
                        if (points.some(p=>p.x<0.003||p.x>0.997||p.y<0.003||p.y>0.997)) continue
                        const area = Math.abs(cv.contourArea(polygon))/(small.cols*small.rows)
                        if (area < 0.025 || area > 0.95) continue
                        const distance = (a,b)=>Math.hypot((a.x-b.x)*small.cols,(a.y-b.y)*small.rows)
                        const sides = points.map((p,k)=>distance(p,points[(k+1)%4]))
                        const ratio = (sides[0]+sides[2])/(sides[1]+sides[3])
                        const shortRatio = Math.min(ratio,1/ratio)
                        if (shortRatio<0.45 || shortRatio>0.9) continue
                        if (Math.min(sides[0],sides[2])/Math.max(sides[0],sides[2])<0.45 || Math.min(sides[1],sides[3])/Math.max(sides[1],sides[3])<0.45) continue
                        // An invalid larger patch must not hide a later physical-card boundary.
                        if (!valid(points)) continue
                        const score = area*(1-Math.abs(shortRatio-0.7)*0.35)
                        if (score>bestScore) {best=points;bestScore=score}
                    }
                } finally {contour.delete();polygon.delete()}
            }
        }
        return best
    } finally {mats.forEach(mat=>mat.delete())}
}

export function scoreCardOutline(points, expected, width, height) {
    if (!validateCardCorners(points, width, height)) return 0
    const distance = (a, b) => Math.hypot((a.x - b.x) * width, (a.y - b.y) * height)
    const sides = points.map((p, i) => distance(p, points[(i + 1) % 4]))
    const ratio = (sides[0] + sides[2]) / (sides[1] + sides[3])
    if (Math.min(ratio, 1 / ratio) < 0.55 || Math.min(ratio, 1 / ratio) > 0.86) return 0
    if (points.some((p, i) => {
        const a = points[(i + 3) % 4], b = points[(i + 1) % 4]
        const ax = (a.x - p.x) * width, ay = (a.y - p.y) * height
        const bx = (b.x - p.x) * width, by = (b.y - p.y) * height
        return Math.abs((ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by))) > 0.45
    })) return 0
    const bounds = list => ({ left:Math.min(...list.map(p=>p.x)), right:Math.max(...list.map(p=>p.x)), top:Math.min(...list.map(p=>p.y)), bottom:Math.max(...list.map(p=>p.y)) })
    const a = bounds(points), b = bounds(expected)
    const area = (a.right-a.left)*(a.bottom-a.top), targetArea = (b.right-b.left)*(b.bottom-b.top)
    const overlap = Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top))
    const iou = overlap/(area+targetArea-overlap)
    if (iou < 0.5 || area < targetArea*0.5 || area > targetArea*1.15) return 0
    return iou * 0.7 + Math.min(1,area/targetArea) * 0.3
}

export function outlineFromSegments(segments, expected, width, height) {
    const vertical = [], horizontal = []
    for (const s of segments) {
        const [x1,y1,x2,y2] = s, dx = Math.abs(x2-x1), dy = Math.abs(y2-y1)
        const line = { x1,y1,x2,y2,a:y2-y1,b:x1-x2,c:(y2-y1)*x1+(x1-x2)*y1,length:Math.hypot(dx,dy) }
        if (dy > height*0.2 && dx < dy*0.3) vertical.push(line)
        if (dx > width*0.2 && dy < dx*0.3) horizontal.push(line)
    }
    const strongest = lines => lines.sort((a,b)=>b.length-a.length).slice(0,14)
    const vs = strongest(vertical), hs = strongest(horizontal)
    const intersect = (a,b) => {
        const d = a.a*b.b-b.a*a.b
        return Math.abs(d)<1e-6 ? null : {x:(a.c*b.b-b.c*a.b)/d/width,y:(a.a*b.c-b.a*a.c)/d/height}
    }
    const supports = (line,a,b) => {
        const ax = a.x*width, ay = a.y*height, dx = (b.x-a.x)*width, dy = (b.y-a.y)*height, len2 = dx*dx+dy*dy
        if (!len2) return false
        const t1 = ((line.x1-ax)*dx+(line.y1-ay)*dy)/len2, t2 = ((line.x2-ax)*dx+(line.y2-ay)*dy)/len2
        const low = Math.min(t1,t2), high = Math.max(t1,t2)
        return low >= -0.15 && high <= 1.15 && Math.min(1,high)-Math.max(0,low) >= 0.6
    }
    let best = null, bestScore = 0
    for (let i=0;i<vs.length;i++) for (let j=i+1;j<vs.length;j++) {
        const [left,right] = [vs[i],vs[j]].sort((a,b)=>(a.x1+a.x2)-(b.x1+b.x2))
        for (let k=0;k<hs.length;k++) for (let l=k+1;l<hs.length;l++) {
            const [top,bottom] = [hs[k],hs[l]].sort((a,b)=>(a.y1+a.y2)-(b.y1+b.y2))
            const points = [intersect(left,top),intersect(right,top),intersect(right,bottom),intersect(left,bottom)]
            if (points.some(p=>!p)) continue
            const score = scoreCardOutline(points,expected,width,height)
            if (score <= bestScore) continue
            if (!supports(top,points[0],points[1]) || !supports(right,points[1],points[2]) || !supports(bottom,points[3],points[2]) || !supports(left,points[0],points[3])) continue
            best = points
            bestScore = score
        }
    }
    return best
}

export function findCardOutline(cv, frame, expected) {
    const mats = []
    try {
        const src = cv.imread(frame)
        mats.push(src)
        const small = new cv.Mat(), gray = new cv.Mat(), edge = new cv.Mat(), contours = new cv.MatVector(), hierarchy = new cv.Mat()
        mats.push(small,gray,edge,contours,hierarchy)
        const scale = Math.min(1,800/frame.height,600/frame.width)
        cv.resize(src,small,new cv.Size(Math.round(frame.width*scale),Math.round(frame.height*scale)),0,0,cv.INTER_AREA)
        cv.cvtColor(small,gray,cv.COLOR_RGBA2GRAY)
        cv.GaussianBlur(gray,gray,new cv.Size(5,5),0)
        const kernel = cv.Mat.ones(3,3,cv.CV_8U)
        mats.push(kernel)
        let best = null, bestScore = 0
        for (const [low,high] of [[20,60],[40,120],[70,180]]) {
            cv.Canny(gray,edge,low,high)
            cv.morphologyEx(edge,edge,cv.MORPH_CLOSE,kernel)
            cv.findContours(edge,contours,hierarchy,cv.RETR_LIST,cv.CHAIN_APPROX_SIMPLE)
            for (let i=0;i<contours.size();i++) {
                const contour = contours.get(i), polygon = new cv.Mat()
                try {
                    if (Math.abs(cv.contourArea(contour)) < small.cols*small.rows*0.08) continue
                    for (const epsilon of [0.015,0.025,0.035]) {
                        cv.approxPolyDP(contour,polygon,epsilon*cv.arcLength(contour,true),true)
                        if (polygon.rows !== 4 || !cv.isContourConvex(polygon)) continue
                        const points = Array.from({length:4},(_,k)=>({x:polygon.data32S[k*2]/small.cols,y:polygon.data32S[k*2+1]/small.rows}))
                        const center = points.reduce((p,q)=>({x:p.x+q.x/4,y:p.y+q.y/4}),{x:0,y:0})
                        points.sort((a,b)=>Math.atan2(a.y-center.y,a.x-center.x)-Math.atan2(b.y-center.y,b.x-center.x))
                        const first = points.reduce((n,p,k)=>p.x+p.y<points[n].x+points[n].y?k:n,0)
                        const ordered = points.slice(first).concat(points.slice(0,first))
                        const score = scoreCardOutline(ordered,expected,frame.width,frame.height)
                        if (score > bestScore) { best = ordered; bestScore = score }
                    }
                } finally { contour.delete(); polygon.delete() }
            }
            const lines = new cv.Mat()
            try {
                cv.HoughLinesP(edge,lines,1,Math.PI/180,25,small.cols*0.2,small.cols*0.06)
                const segments = Array.from({length:lines.rows},(_,i)=>Array.from(lines.data32S.slice(i*4,i*4+4)))
                const candidate = outlineFromSegments(segments,expected,small.cols,small.rows)
                const score = candidate ? scoreCardOutline(candidate,expected,frame.width,frame.height) : 0
                if (score > bestScore) { best = candidate; bestScore = score }
            } finally { lines.delete() }
        }
        return best
    } finally { mats.forEach(mat=>mat.delete()) }
}

export function warpCardRegion(cv, frame, output, points, options = {}) {
    if (!validateCardCorners(points, frame.width, frame.height)) throw Error('네 모서리가 겹치지 않도록 카드 테두리에 맞춰주세요.')
    const pixels = points.map(p => ({ x: p.x * (frame.width - 1), y: p.y * (frame.height - 1) }))
    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
    const width = Math.max(2, Math.round(Math.max(distance(pixels[0], pixels[1]), distance(pixels[3], pixels[2]))))
    const height = Math.max(2, Math.round(Math.max(distance(pixels[0], pixels[3]), distance(pixels[1], pixels[2]))))
    const mats = []
    try {
        const source = cv.imread(frame)
        mats.push(source)
        const from = cv.matFromArray(4, 1, cv.CV_32FC2, pixels.flatMap(p => [p.x, p.y]))
        mats.push(from)
        const to = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, width - 1, 0, width - 1, height - 1, 0, height - 1])
        mats.push(to)
        const transform = cv.getPerspectiveTransform(from, to)
        mats.push(transform)
        const result = new cv.Mat()
        mats.push(result)
        // Cubic resampling retains detail better during rotation than linear interpolation.
        cv.warpPerspective(source, result, transform, new cv.Size(width, height), cv.INTER_CUBIC, cv.BORDER_REPLICATE)
        if (options.enhance) {
            const blur = new cv.Mat(), sharp = new cv.Mat(), improved = new cv.Mat()
            mats.push(blur,sharp,improved)
            cv.GaussianBlur(result,blur,new cv.Size(0,0),0.8)
            cv.addWeighted(result,1.16,blur,-0.16,0,sharp)
            sharp.convertTo(improved,-1,1.04,-3)
            cv.imshow(output,improved)
        } else cv.imshow(output, result)
    } finally {
        mats.forEach(mat => mat.delete())
    }
}
