'use strict';
const crypto=require('node:crypto');
const {promisify}=require('node:util');
const derive=promisify(crypto.scrypt);
const magic=Buffer.from('LGBACK01');
const max=48*1048576;
async function withKey(pass,salt,run){
  if(typeof pass!=='string'||pass.length<8||pass.length>256)throw Error('请输入 8 到 256 位备份口令');
  const key=await derive(pass,salt,32,{N:32768,r:8,p:1,maxmem:67108864});
  try{return run(key);}finally{key.fill(0);}
}
// Fixed header. Never accept cost parameters from an untrusted file.
async function seal(bytes,pass){
  if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>max)throw Error('备份大小无效');
  const salt=crypto.randomBytes(16),iv=crypto.randomBytes(12);
  const header=Buffer.concat([magic,salt,iv]);
  return withKey(pass,salt,key=>{
    const enc=crypto.createCipheriv('aes-256-gcm',key,iv);
    enc.setAAD(header);
    return Buffer.concat([header,enc.update(bytes),enc.final(),enc.getAuthTag()]);
  });
}
async function unseal(file,pass){
  if(!Buffer.isBuffer(file)||file.length<=52||file.length>max+52||!file.subarray(0,8).equals(magic))throw Error('不是支持的加密备份');
  return withKey(pass,file.subarray(8,24),key=>{
    const dec=crypto.createDecipheriv('aes-256-gcm',key,file.subarray(24,36));
    dec.setAAD(file.subarray(0,36));
    dec.setAuthTag(file.subarray(-16));
    let buf;
    try{buf=dec.update(file.subarray(36,-16));dec.final();return buf;}
    catch{buf?.fill(0);throw Error('口令不正确或备份已损坏，未写入任何内容');}
  });
}
module.exports={seal,unseal,max};
