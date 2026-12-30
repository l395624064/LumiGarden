'use strict';

const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {validateScenes}=require('./scene-config.cjs');
const {validateSkins,imageData}=require('./skin-config.cjs');

// These packages contain only data. The update controller authenticates the
// bytes before calling install. A local cache must still pass all schema checks.
const types=['scenes','skins','pets'];
const sceneTextures={rain:'png',cockpit:'png',train:'jpeg',tower:'jpeg'};
const limit=20*1024*1024;
function supported(type){
  if(!types.includes(type))throw Error('未知的在线资源类型');
}
function object(value,allowed){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!allowed.includes(k)))
    throw Error('资源包含不支持的字段');
}
function image(value,atlas){
  if(typeof value!=='string'||!/^data:image\/(?:png|jpeg|gif|webp);base64,/.test(value)||value.length>11184900)
    throw Error('资源图片仅接受内嵌 PNG、JPEG、GIF 或 WebP，每张最大 8 MiB');
  const b=Buffer.from(value.slice(value.indexOf(',')+1),'base64');
  if(atlas==='jpeg'&&!value.startsWith('data:image/jpeg;'))throw Error('三维贴图须为 1672 × 941 的 JPEG');
  if(imageData(b,atlas==='jpeg'?{jpegSize:[1672,941]}:undefined)!==value)throw Error('图片类型或编码不符');
  if(atlas==='png'){
    if(!value.startsWith('data:image/png;')||b.readUInt32BE(16)!==1672||b.readUInt32BE(20)!==941)
      throw Error('三维贴图须为 1672 × 941 的静态 PNG');
    for(let i=8;i<b.length;i+=b.readUInt32BE(i)+12)
      if(b.toString('latin1',i+4,i+8)==='acTL')throw Error('三维贴图不能使用动图');
  }
  return value;
}
function scenes(rows){
  const sceneArt=Object.create(null);
  const configs=validateScenes(rows.map(row=>{
    if(!row||typeof row!=='object'||Array.isArray(row))throw Error('场景需要配置对象');
    const {texture,preview,reel,...config}=row;
    return config;
  }));
  configs.forEach(({id,model},n)=>{
    const {texture,preview,reel}=rows[n],art={};
    if(reel!==undefined)art.reel=require('./studio-config.cjs').validateReel(configs[n],reel);
    // Retired previews and atlas coordinates do not match the new cabin.
    // Validate old assets but keep the installed train artwork.
    if(rows[n].model==='reunion'){
      if(texture!==undefined)image(texture,'png');
      if(preview!==undefined)image(preview);
      return;
    }
    if(texture!==undefined){
      if(!Object.hasOwn(sceneTextures,model))throw Error('该模型不支持贴图替换');
      art.texture=image(texture,sceneTextures[model]);
    }
    if(preview!==undefined)art.preview=image(preview);
    if(art.preview||art.texture||art.reel)sceneArt[id]=art;
  });
  return {scenes:configs,sceneArt};
}
function pets(rows){
  const ids=new Set();
  function text(value,max){
    if(typeof value!=='string'||!value.trim()||value.length>2*max||Array.from(value.trim()).length>max||
      /[\p{Cc}\p{Cf}<>]|(?:https?|file|data|javascript|vbscript)\s*:|[\\/]{2}/iu.test(value))
      throw Error('桌宠名称或台词需要纯文本');
    return value.trim();
  }
  return rows.map(row=>{
    object(row,['id','name','image','lines']);
    const {id,name,lines=[]}=row;
    if(typeof id!=='string'||!/^[a-z][a-z0-9_-]{0,39}$/.test(id)||['constructor','prototype'].includes(id)||ids.has(id))
      throw Error('桌宠 ID 无效或重复');
    ids.add(id);
    if(!Array.isArray(lines)||lines.length>32)throw Error('桌宠最多支持 32 条台词');
    return {id,name:text(name,36),image:image(row.image),lines:lines.map(line=>text(line,48))};
  });
}
function validatePackage(type,bytes){
  supported(type);
  if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>limit)throw Error('资源包不能为空且上限为 20 MiB');
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  object(data,['format','version',type]);
  const rows=data[type];
  if(data.format!=='lumigarden-'+type||data.version!==1||!Array.isArray(rows)||rows.length>96)
    throw Error('资源类型、版本或数量不符');
  if(type==='scenes')return scenes(rows);
  return type==='skins'?{skins:validateSkins(rows)}:{pets:pets(rows)};
}

function createAssetLibrary(dir){
  const folder=path.join(dir,'hot-assets');
  const file=type=>path.join(folder,type+'.json');
  const state={scenes:[],skins:[],pets:[],sceneArt:Object.create(null)};
  const failures=new Set();
  function checkFolder(){
    if(!fs.lstatSync(folder).isDirectory())throw Error('资源缓存路径无效');
  }
  for(const type of types){
    try{
      checkFolder();
      const stat=fs.lstatSync(file(type));
      if(!stat.isFile()||stat.size>limit)throw Error('缓存文件无效');
      Object.assign(state,validatePackage(type,fs.readFileSync(file(type))));
    }catch(e){
      if(e.code!=='ENOENT')failures.add(type);
    }
  }
  function list(){return {...state,invalidAssets:[...failures]};}
  function install(type,bytes){
    const data=validatePackage(type,bytes);
    fs.mkdirSync(folder,{recursive:true});
    checkFolder();
    const dest=file(type),tmp=dest+'.tmp-'+randomUUID();
    try{
      fs.writeFileSync(tmp,bytes,{flag:'wx'});
      fs.renameSync(tmp,dest);
    }catch(e){
      try{fs.unlinkSync(tmp);}catch{}
      throw e;
    }
    Object.assign(state,data);
    failures.delete(type);
    return list();
  }
  return {list,install};
}
module.exports={createAssetLibrary,validatePackage,validateSceneAssets:scenes};
