const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto')
const revision='87416418657359cb625c412a48b6e1d6d41c29bd'
const files={
 'eng.traineddata':'7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2',
 'kor.traineddata':'6b85e11d9bbf07863b97b3523b1b112844c43e713df8b66418a081fd1060b3b2',
 'jpn.traineddata':'1f5de9236d2e85f5fdf4b3c500f2d4926f8d9449f28f5394472d9e8d83b91b4d',
 LICENSE:'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30'
}
async function main(){
 const target=path.join(__dirname,'../ocr-data');await fs.mkdir(target,{recursive:true})
 for(const [name,expected] of Object.entries(files)){
  const response=await fetch(`https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/${revision}/${name}`,{redirect:'error',signal:AbortSignal.timeout(30000)})
  if(!response.ok)throw Error(`OCR model HTTP ${response.status}`)
  const chunks=[];let size=0
  for await(const chunk of response.body){size+=chunk.length;if(size>12*1024*1024)throw Error('OCR model too large');chunks.push(chunk)}
  const data=Buffer.concat(chunks)
  if(crypto.createHash('sha256').update(data).digest('hex')!==expected)throw Error(`OCR model checksum mismatch: ${name}`)
  await fs.writeFile(path.join(target,name),data,{mode:0o644})
 }
}
main().catch(error=>{console.error(error.message);process.exitCode=1})
