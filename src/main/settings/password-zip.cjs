'use strict';
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {inspectZip,readMember,archive}=require('../extensions/extension-package.cjs');
const {readLimited}=require('../extensions/extensions.cjs');
const options={useWebWorkers:false,zip64:false};
const MiB=1048576;
const invalid='ZIP 密码错误或文件已损坏，请重试';

function checkPassword(password){
  if(typeof password!=='string'||!password.length||password.length>256||password.includes('\0'))
    throw Error('请输入 1 到 256 位 ZIP 密码');
}

// Standard WinZip AES-256. Do not write a plaintext intermediate ZIP.
async function protectZip(bytes,password){
  checkPassword(password);
  const entries=inspectZip(bytes);
  const {ZipWriter,Uint8ArrayWriter,Uint8ArrayReader}=require('@zip.js/zip.js');
  const writer=new ZipWriter(new Uint8ArrayWriter(),{...options,password,encryptionStrength:3,
    extendedTimestamp:false,dataDescriptor:false});
  for(const entry of entries.values()){
    const raw=readMember(entry);
    try{await writer.add(entry.name,new Uint8ArrayReader(raw),{level:entry.method===0?0:6});}
    finally{if(raw!==entry.data)raw.fill(0);}
  }
  const result=Buffer.from(await writer.close());
  const checked=inspectZip(result,true);
  if(checked.size!==entries.size||[...checked.values()].some(e=>e.info?.strength!==3))
    throw Error('未能生成 AES-256 ZIP，已取消保存');
  return result;
}

// zip.js authenticates/decrypts only. Inflate using the same bounded zlib path
// as regular packages, including exact sizes, CRC and trailing-data checks.
async function unlockZip(bytes,password){
  checkPassword(password);
  const entries=inspectZip(bytes,true);
  const {ZipReader,Uint8ArrayReader,Uint8ArrayWriter}=require('@zip.js/zip.js');
  const reader=new ZipReader(new Uint8ArrayReader(bytes),options);
  const contents=[],seen=new Set();
  try{
    for(const member of await reader.getEntries()){
      const spec=entries.get(member.filename);
      if(!spec||seen.has(spec.name)||spec.offset!==member.offset||spec.size!==member.uncompressedSize||
         spec.packed!==member.compressedSize||spec.codec!==member.compressionMethod||
         spec.encrypted!==member.encrypted||member.directory)throw Error('ZIP 文件头不一致');
      seen.add(spec.name);
      if(!spec.encrypted){contents.push([spec.name,readMember(spec)]);continue;}
      let data;
      try{
        data=Buffer.from(await member.getData(new Uint8ArrayWriter(),{
          password,passThrough:'compressed',checkAuthenticationCode:true,
          checkOverlappingEntry:true,checkLocalDirectory:true,checkLocalFilename:true
        }));
        if(data.length!==spec.payloadSize)throw Error(invalid);
        const raw=readMember({...spec,method:spec.codec,data},spec.info?.v===2);
        contents.push([spec.name,raw]);
        if(raw===data)data=null;
      }catch{throw Error(invalid);}
      finally{data?.fill(0);}
    }
    if(seen.size!==entries.size)throw Error('ZIP 文件清单不完整');
    return archive(entries.has('sites.json')?'sites':'asset',contents);
  }finally{
    for(const [,raw] of contents)raw.fill(0);
    await reader.close();
  }
}

// A challenge references the exact bytes that were checked. The renderer only
// receives a single-use token and a display name, never paths or saved passwords.
function createZipImport(stage){
  let current=null;
  function clear(){
    if(!current)return;
    clearTimeout(current.timer);
    for(const file of current.files)if(Buffer.isBuffer(file))file.fill(0);
    current=null;
  }
  function next(batch){
    const item=batch.queue[0];
    if(!item){
      try{return stage(batch.files,batch.required,undefined,batch.names);}
      finally{clear();}
    }
    clearTimeout(batch.timer);
    batch.timer=setTimeout(clear,300000);
    batch.timer.unref();
    batch.token=randomUUID();
    return {unlock:batch.token,filename:item.name,legacy:item.legacy};
  }
  function start(paths,required){
    clear();
    if(!Array.isArray(paths)||!paths.length||paths.length>64||paths.some(p=>typeof p!=='string'))
      throw Error('每批请选择 1 到 64 个扩展包');
    const batch=current={files:[],queue:[],required,remaining:128*MiB,names:paths.map(file=>path.basename(file))};
    let budget=128*MiB;
    try{
      for(const [index,file] of paths.entries()){
        const legacy=/\.lgbackup$/i.test(file);
        if(!legacy&&!/\.zip$/i.test(file)){batch.files.push(file);continue;}
        const bytes=readLimited(file,48*MiB+(legacy?52:0),size=>{
          budget-=size;
          if(budget<0)throw Error('本批 ZIP 文件总量超过 128 MiB，请分批导入');
        });
        batch.files.push(bytes);
        if(!legacy){
          let entries;
          try{entries=[...inspectZip(bytes,true).values()];}
          catch{continue;} // Stage the same invalid bytes for a named error in the normal review.
          batch.remaining-=entries.reduce((sum,e)=>sum+e.size,0);
          if(batch.remaining<0)throw Error('本批 ZIP 展开总量超过 128 MiB，请分批导入');
          if(!entries.some(e=>e.encrypted))continue;
        }
        batch.queue.push({index,name:path.basename(file),legacy});
      }
      return next(batch);
    }catch(e){clear();throw e;}
  }
  async function unlock({unlock,password,cancel}){
    const batch=current;
    if(!batch||unlock!==batch.token)throw Error('请重新选择加密文件');
    if(cancel){clear();return null;}
    if(batch.busy)throw Error('正在检查压缩包');
    batch.busy=true;
    const {index,legacy}=batch.queue[0],file=batch.files[index];
    let bytes;
    try{
      bytes=legacy?await require('./backup.cjs').unseal(file,password):await unlockZip(file,password);
      if(current!==batch)throw Error('请重新选择加密文件');
      if(legacy){
        const size=[...inspectZip(bytes).values()].reduce((sum,e)=>sum+e.size,0);
        if(size>batch.remaining)throw Error('本批 ZIP 展开总量超过 128 MiB，请分批导入');
        batch.remaining-=size;
      }
      file.fill(0);
      batch.files[index]=bytes;
      bytes=null;
      batch.queue.shift();
      return next(batch);
    }finally{batch.busy=false;bytes?.fill(0);}
  }
  return {start,unlock,clear};
}
module.exports={protectZip,unlockZip,createZipImport};
