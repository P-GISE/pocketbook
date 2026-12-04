#!/usr/bin/env node
const fs=require('node:fs/promises'),{constants}=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto')
const {calibrate}=require('../lib/grading-calibration')
const check=(ok,code)=>{if(!ok)throw Error(code)}
async function safePath(filename){
 const absolute=path.resolve(filename);let current=path.parse(absolute).root
 for(const part of absolute.slice(current.length).split(path.sep).filter(Boolean)){current=path.join(current,part);check(!(await fs.lstat(current)).isSymbolicLink(),'symlink_not_allowed')}
 return absolute
}
async function main(args=process.argv.slice(2)){
 if(args.length!==2){console.error('Usage: calibrate-card-grading.cjs INPUT_JSON NEW_REPORT_JSON');return 1}
 try{
  const input=await safePath(args[0]),entry=await fs.lstat(input)
  check(entry.isFile()&&entry.nlink===1&&entry.size>0&&entry.size<=8*1024*1024,'invalid_input_file')
  const handle=await fs.open(input,constants.O_RDONLY|(constants.O_NOFOLLOW||0)|(constants.O_NONBLOCK||0));let raw
  try{
   const before=await handle.stat();check(before.isFile()&&before.nlink===1&&before.ino===entry.ino&&before.dev===entry.dev&&before.size===entry.size,'input_changed')
   raw=Buffer.alloc(entry.size)
   for(let offset=0;offset<raw.length;){const {bytesRead}=await handle.read(raw,offset,raw.length-offset,offset);check(bytesRead>0,'input_changed');offset+=bytesRead}
   const after=await handle.stat(),named=await fs.lstat(input)
   check(before.mtimeMs===entry.mtimeMs&&after.nlink===1&&after.size===entry.size&&after.mtimeMs===entry.mtimeMs&&!named.isSymbolicLink()&&named.nlink===1&&named.ino===entry.ino&&named.dev===entry.dev&&named.size===entry.size&&named.mtimeMs===entry.mtimeMs,'input_changed')
  }finally{await handle.close()}
  const report={...calibrate(JSON.parse(raw.toString('utf8'))),inputSha256:createHash('sha256').update(raw).digest('hex'),createdAt:new Date().toISOString()}
  const output=path.resolve(args[1]);await safePath(path.dirname(output))
  const destination=await fs.open(output,'wx',0o600)
  try{await destination.writeFile(JSON.stringify(report,null,2)+'\n');await destination.sync()}finally{await destination.close()}
  console.log(JSON.stringify({written:true,inputSha256:report.inputSha256,dataKind:report.dataKind,publicationReady:false}));return 0
 }catch(error){console.error(JSON.stringify({written:false,error:error instanceof SyntaxError?'invalid_json':/^[a-z][a-z0-9_]{0,79}$/.test(error.message||'')?error.message:'calibration_failed'}));return 1}
}
if(require.main===module)main().then(code=>{process.exitCode=code})
module.exports={main}
