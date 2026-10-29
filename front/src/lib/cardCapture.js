// The same centered 3:4 crop must be used for detection and the saved photo.
export function drawCameraFrame(video, canvas) {
    if (!video.videoWidth || !video.videoHeight) return false
    const width = Math.min(video.videoWidth, video.videoHeight * 3 / 4)
    const height = width * 4 / 3
    canvas.getContext('2d').drawImage(video,
        (video.videoWidth - width) / 2, (video.videoHeight - height) / 2,
        width, height, 0, 0, canvas.width, canvas.height)
    return true
}

export function cropCardFrame(frame, output, points) {
    if (!points || points.length !== 4 || points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return false
    const clamp = value => Math.max(0, Math.min(1, value))
    const left = Math.floor(clamp(Math.min(...points.map(p => p.x))) * frame.width)
    const top = Math.floor(clamp(Math.min(...points.map(p => p.y))) * frame.height)
    const right = Math.ceil(clamp(Math.max(...points.map(p => p.x))) * frame.width)
    const bottom = Math.ceil(clamp(Math.max(...points.map(p => p.y))) * frame.height)
    if (right <= left || bottom <= top) return false
    output.width = right - left
    output.height = bottom - top
    output.getContext('2d').drawImage(frame, left, top, output.width, output.height, 0, 0, output.width, output.height)
    return true
}

export function createCaptureTracker({ movementTolerance = 0.08, lossTolerance = 600 } = {}) {
    let anchor = null, since = 0, lastSeen = 0, samples = 0, captured = false
    return {
        update(points, now) {
            if (captured) return { progress: 1, capture: false }
            if (!points) {
                if (!anchor || now - lastSeen > lossTolerance) {
                    anchor = null
                    samples = 0
                    return { progress: 0, capture: false }
                }
                return { progress: Math.min(1, (lastSeen - since) / 800), capture: false }
            }
            if (!anchor || now - lastSeen > lossTolerance || points.some((p, i) => Math.hypot(p.x - anchor[i].x, p.y - anchor[i].y) > movementTolerance)) {
                anchor = points
                since = now
                samples = 0
            }
            lastSeen = now
            samples++
            const progress = Math.min(1, (now - since) / 800)
            captured = progress === 1 && samples >= 5
            return { progress, capture: captured }
        }
    }
}
