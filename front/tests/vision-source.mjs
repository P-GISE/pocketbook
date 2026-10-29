import {readFile} from 'node:fs/promises'
export async function visionSource() {
    const loader=await readFile(new URL('../src/lib/vision-loader.js',import.meta.url),'utf8')
    const assets=await readFile(new URL('../src/lib/vision-assets.json',import.meta.url),'utf8')
    return (await readFile(new URL('../src/lib/cardVision.js',import.meta.url),'utf8'))
        .replace("'./vision-loader.js'",JSON.stringify('data:text/javascript;base64,'+Buffer.from(loader).toString('base64')))
        .replace("import visionAssets from './vision-assets.json'",'const visionAssets = '+assets)
}
