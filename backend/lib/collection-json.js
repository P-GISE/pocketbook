function collectionJson(value,maxBytes){
 const chunks=[],ancestors=new Set()
 let bytes=0,nodes=0
 const invalid=()=>Object.assign(Error('컬렉션 형식이 올바르지 않습니다.'),{status:400})
 function append(token){
  bytes+=Buffer.byteLength(token)
  if(bytes>maxBytes)throw Object.assign(Error('사진을 포함한 컬렉션은 100MB 이하로 저장해주세요.'),{status:413})
  chunks.push(token.replace(/[^\x00-\x7f]/g,char=>'\\u'+char.charCodeAt(0).toString(16).padStart(4,'0')))
 }
 function write(item,depth=0){
  if(++nodes>250000||depth>20)throw invalid()
  if(!item||typeof item!=='object'){
   const token=JSON.stringify(item)
   if(token===undefined)throw invalid()
   append(token);return
  }
  if(ancestors.has(item))throw invalid()
  ancestors.add(item)
  if(Array.isArray(item)){
   append('[')
   for(let i=0;i<item.length;i++){if(i)append(',');write(item[i]===undefined?null:item[i],depth+1)}
   append(']')
  }else{
   append('{');let first=true
   for(const key of Object.keys(item)){
    if(item[key]===undefined)continue
    if(!first)append(',');first=false
    append(JSON.stringify(key));append(':');write(item[key],depth+1)
   }
   append('}')
  }
  ancestors.delete(item)
 }
 write(value)
 return chunks.join('')
}
module.exports={collectionJson}
