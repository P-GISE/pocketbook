const sharp=require('sharp')
const {createHash}=require('node:crypto')
const {checkPhotos}=require('./grading-photo-check')
const RULE_VERSION='PB-AI-OBS-1'
const DIMENSIONS=[['centering','중앙 정렬'],['corners','모서리'],['edges','테두리'],['surface','표면']]
const LABELS=['손상 관찰 없음','가벼운 손상','뚜렷한 손상','심한 손상']
const fail=(status,message)=>Object.assign(Error(message),{status})
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
function rules(){return {ruleVersion:RULE_VERSION,mode:'self-hosted-ai',automatic:true,provisional:true,validation:'not_validated',reviewer:false,reviewAvailable:false,dimensions:DIMENSIONS.map(([id,label])=>({id,label,levels:LABELS.map((name,value)=>({value,label:name}))})),grades:[],method:'self-hosted-visual-observations',notice:'자체 서버 AI의 실험적 사진 관찰입니다. 전문 감정·진품 인증이 아니며 검증된 등급과 시세는 아직 제공하지 않습니다.'}}
function text(value,max=1000,required=true){
 if(typeof value!=='string'||value.length>max||!value.isWellFormed()||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)||(required&&!value.trim()))throw fail(400,'입력한 내용의 길이와 형식을 확인해주세요.')
 return value.trim()
}
function exact(input,keys){if(!input||Array.isArray(input)||typeof input!=='object'||Object.keys(input).some(k=>!keys.includes(k)))throw fail(400,'요청 항목을 확인해주세요.')}
async function sanitized(dataUrl,maxBytes=2*1024*1024){
 const match=typeof dataUrl==='string'&&/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl)
 if(!match||match[2].length>Math.ceil(maxBytes/3)*4||match[2].length%4)throw fail(400,`${maxBytes/(1024*1024)} MB 이하의 JPEG·PNG·WebP 사진을 선택해주세요.`)
 const bytes=Buffer.from(match[2],'base64')
 if(!bytes.length||bytes.length>maxBytes||bytes.toString('base64')!==match[2])throw fail(400,'사진 내용을 확인해주세요.')
 try{
  const pipeline=sharp(bytes,{limitInputPixels:20000000,failOn:'warning'}).timeout({seconds:10}),meta=await pipeline.metadata()
  if(meta.format!==match[1]||(meta.pages||1)!==1)throw Error('format')
  const result=await pipeline.rotate().resize({width:1200,height:1200,fit:'inside',withoutEnlargement:true}).webp({quality:85}).toBuffer({resolveWithObject:true})
  if(result.data.length>1048576)throw fail(413,'사진을 저장할 수 있는 크기를 초과했어요.')
  return {dataUrl:'data:image/webp;base64,'+result.data.toString('base64'),sha256:hash(result.data),sourceSha256:hash(bytes),width:result.info.width,height:result.info.height}
 }catch(error){if(error.status)throw error;throw fail(400,'사진 전체를 읽을 수 없어요. 원본 사진을 다시 선택해주세요.')}
}
async function preparePhotos(photos){
 const result=await checkPhotos({photos})
 if(result.missingViews.length||result.checks.some(c=>c.issues.length))throw fail(400,'서로 다른 네 면의 사진을 준비해주세요. 짧은 변은 600 px 이상이어야 해요.')
 const stored=[]
 for(const photo of photos)stored.push({view:photo.view,...await sanitized(photo.dataUrl,15*1024*1024)})
 if(new Set(stored.map(p=>p.sha256)).size!==4)throw fail(400,'서로 다른 네 면의 사진을 준비해주세요.')
 if(Buffer.byteLength(JSON.stringify(stored))>2*1024*1024)throw fail(413,'저장할 사진의 전체 크기를 줄여주세요.')
 return stored
}
const prepareReceipt=sanitized
module.exports={RULE_VERSION,rules,preparePhotos,prepareReceipt,text,exact,fail,hash}
