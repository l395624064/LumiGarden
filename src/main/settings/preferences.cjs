'use strict';
const fs=require('node:fs'),path=require('node:path');
const {magnetId}=require('../library/library.cjs');

function normalize(input){
  const mode=input?.magnetAction;
  const count=Number(input?.similarLimit);
  return {
    ...(input?.privacyHidden===true&&{privacyHidden:true}),
    magnetAction:['thunder','system','copy'].includes(mode)?mode:'thunder',
    similarLimit:Number.isInteger(count)&&count>0?Math.min(count,100):24
  };
}

function preferences(dir){
  const file=path.join(dir,'preferences.json');
  let settings;
  try{settings=normalize(JSON.parse(fs.readFileSync(file,'utf8')));}
  catch{settings=normalize();}
  return {get:()=>settings,set(value){
    const next=normalize(value);
    fs.writeFileSync(file+'.tmp',JSON.stringify(next));
    fs.renameSync(file+'.tmp',file);
    settings=next;return next;
  }};
}

// Called only by the local desktop UI for the exact link of a known card.
async function copyMagnet(uri,mode,{clipboard,app,shell}){
  if(typeof uri!=='string'||uri.length>8192||/[\u0000-\u001f\u007f"<>]/.test(uri)||!magnetId(uri))
    throw Error('无效的磁力链接');
  clipboard.writeText(uri);
  if(mode==='copy')return '已复制磁力链接';
  const thunder=mode==='thunder';
  const target=thunder?'thunder://'+Buffer.from('AA'+uri+'ZZ','utf8').toString('base64'):uri;
  const client=thunder?'迅雷':'系统默认应用';
  try{
    if(!app.getApplicationNameForProtocol(thunder?'thunder://':'magnet:'))return '磁链已复制，未检测到'+client+'，可手动粘贴';
    await shell.openExternal(target);
    return '磁链已复制，已请求打开'+client;
  }catch{return '磁链已复制，未能打开'+client+'，可手动粘贴';}
}
module.exports={preferences,copyMagnet};
