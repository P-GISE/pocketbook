export function loadScript(asset, ready) {
    return new Promise((resolve, reject) => {
        if (!/^sha384-[A-Za-z0-9+/]{64}$/.test(asset.integrity)) return reject(Error('분석 도구 무결성 정보가 없습니다.'))
        if (ready()) return resolve()
        let script = document.querySelector(`script[src="${asset.src}"]`)
        if (script && (script.integrity !== asset.integrity || script.crossOrigin !== 'anonymous'))
            return reject(Error('분석 도구 무결성을 확인하지 못했습니다.'))
        if (!script) {
            script = document.createElement('script')
            script.src = asset.src
            script.integrity = asset.integrity
            script.crossOrigin = 'anonymous'
            document.head.append(script)
        }
        const clean = () => { clearInterval(interval); clearTimeout(timer) }
        const interval = setInterval(() => {
            if (ready()) { clean(); resolve() }
        }, 150)
        const timer = setTimeout(() => {
            clean()
            script.remove()
            reject(Error('분석 도구 로딩 시간이 초과되었습니다.'))
        }, 45000)
        script.addEventListener('error', () => {
            clean()
            script.remove()
            reject(Error('분석 도구를 불러오지 못했습니다.'))
        }, { once: true })
    })
}
