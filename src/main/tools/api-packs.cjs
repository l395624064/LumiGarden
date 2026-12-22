'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
function ensure(ok,message){if(!ok)throw Error(message)}
function bounded(file,max){const st=fs.lstatSync(file);ensure(st.isFile()&&st.size<=max,'记录异常');return fs.readFileSync(file)}
function vault(dir,file,fallback){
 const base=path.join(dir,'tools-v1'),target=path.join(base,file+'.json');
 function valid(){return fs.lstatSync(base,{throwIfNoEntry:false})?.isDirectory();}
 function read(){
  if(!fs.existsSync(target))return structuredClone(fallback);
  ensure(valid(),'工具目录不可用');
  return JSON.parse(bounded(target,48*1024*1024));
 }
 function save(data){
  fs.mkdirSync(base,{recursive:true,mode:0o700});ensure(valid(),'工具目录不可用');
  const tmp=target+'.'+crypto.randomUUID()+'.tmp';
  const raw=JSON.stringify(data);
  ensure(Buffer.byteLength(raw)<48*1024*1024,'工具记录过大');
  fs.writeFileSync(tmp,raw,{flag:'wx',mode:0o600});
  try{fs.renameSync(tmp,target);}finally{fs.rmSync(tmp,{force:true});}
 }
 return {read,save};
}
function createPacks(){return {manage:()=>[],services:()=>[],revision:()=>0}}
module.exports={vault,createPacks};
