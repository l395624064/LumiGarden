'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {playlistURL}=require('./playlists.cjs');

// This JSON is designed to be read by a user-selected AI. Persist public
// work/author identifiers, not browsing history, tracking or access state.
const publicKey=/^(?:id|uid|mid|aid|bvid|vid|v|p|ep|part|season|episode|series|author|creator|user|channel|album|playlist|collection|post|item|video|work|movie|photo|book|cid|list|name|slug|sec_uid|modal_id|aweme_id)(?:_?id)?$/i;
const forbiddenPath=/(?:^|[\/;?&#.=_-])(?:login|logout|logon|logoff|sign[-_]?in|sign[-_]?up|sign[-_]?out|register|oauth\d*|accounts?|authenticate|auth|authorization|authorize|activation|passport|recover|reset|password|pwd|callback|token|cookies?|sessions?|captcha|verify|billing|checkout|redirect|payment|登录|注册)(?:$|[\/;?&#.=_-])/i;
const sensitive=/\b(?:bearer\b|(?:session|access|refresh|auth|id)?[_ -]?(?:token|cookie|secret|password|passwd|sessionid|key|signature|code)\s*[:=])|https?:\/\/|(?:^|\s)eyJ[\w-]+\.[\w-]+\.[\w-]+/i;
const unsafe=/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/;
const limit=8*1024*1024;

function publicPage({url,title}={}){
  const invalid=()=>{throw Error('请先打开可公开访问的作者页或作品页，登录、授权和本地页面不能采集');};
  if(typeof url!=='string'||url.length>8192||unsafe.test(url))invalid();
  let u,route,decoded;
  try{
    u=new URL(url);
    if(/^#!?\/(?!\/)/.test(u.hash))route=new URL(u.hash.replace(/^#!/,'').replace(/^#/,''),u.origin);
    decoded=decodeURIComponent(u.pathname+(route?.pathname||''));
  }catch{invalid();}
  if(unsafe.test(decoded)||forbiddenPath.test(decoded)||sensitive.test(decoded)||/%(?:[0-9a-f]{2})/i.test(decoded)||
     /eyJ[\w-]+\.[\w-]+\.[\w-]+/.test(decoded))invalid();
  // Preserve public SPA routes but strip fragments and tracking dimensions.
  if(/(?:^|[#?&/])(?:access_token|refresh_token|id_token|oauth|login|sign[-_]?in|authorize|password|code)(?:\b|=)/i.test(u.hash))invalid();
  for(const part of route?[u,route]:[u]){
    const params=[...part.searchParams];
    part.search='';
    for(const [key,val] of params){
      if(/^(?:code|(?:access|refresh|id|auth)_?token|password|ticket|oauth|redirect_uri|auth)$/i.test(key))invalid();
      if(publicKey.test(key)&&!sensitive.test(val)&&/^[\p{L}\p{N}_.~-]{1,180}$/u.test(val))part.searchParams.set(key,val);
    }
    part.searchParams.sort();
  }
  u.hash=route?(u.hash.startsWith('#!')?'!':'')+route.pathname+route.search:'';
  try{playlistURL(u.href);}catch{invalid();}
  const text=typeof title==='string'?title.replace(/\s+/g,' ').trim():'';
  if(/^(?:账号|用户|安全|会员|扫码|请先)?(?:登录|登陆|注册|身份验证|授权登录|log\s*in|sign\s*in)(?:$|[·\s\-_|—])/i.test(text))invalid();
  return {url:u.href,title:text&&!unsafe.test(text)&&!sensitive.test(text)?text.slice(0,160).replace(/[\ud800-\udbff]$/,'').trimEnd():u.hostname};
}
function groupName(value){
  const name=typeof value==='string'?value.normalize('NFC').trim():'';
  if(!name||name.length>48||unsafe.test(name)||sensitive.test(name))throw Error('请输入 1 至 48 字的组名，勿包含网址或密码');
  return name;
}
function check(data){
  if(data?.version!==1||!Array.isArray(data.groups))throw Error();
  const ids=new Set(),names=new Set();
  for(const g of data.groups){
    if(typeof g?.id!=='string'||!/^[\w-]{1,80}$/.test(g.id)||ids.has(g.id)||
      groupName(g.name)!==g.name||names.has(g.name.toLowerCase())||!Array.isArray(g.items))throw Error();
    ids.add(g.id);names.add(g.name.toLowerCase());
    const urls=new Set();
    for(const item of g.items){
      const page=publicPage(item);
      if(page.url!==item.url||page.title!==item.title||urls.has(item.url)||!Number.isSafeInteger(item.addedAt)||item.addedAt<0)throw Error();
      urls.add(item.url);
    }
  }
}
function captureGroups({dir,current,hidden=()=>false}){
  const file=path.join(dir,'playlist-capture.json');
  function read(){
    try{
      const stat=fs.lstatSync(file);
      if(!stat.isFile()||stat.size>limit)throw Error();
      const data=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
      check(data);
      return data;
    }catch(e){
      if(e.code==='ENOENT')return {version:1,groups:[]};
      throw Error('采集组文件无法读取，已保留原文件，请检查 playlist-capture.json');
    }
  }
  function save(data){
    const json=JSON.stringify(data,null,2)+'\n';
    if(Buffer.byteLength(json)>limit)throw Error('采集组已达 8 MiB，请先整理不需要的页面');
    const tmp=file+'.'+randomUUID()+'.tmp';
    try{
      fs.writeFileSync(tmp,json,{flag:'wx',mode:0o600});
      fs.renameSync(tmp,file);
    }catch{
      try{fs.unlinkSync(tmp);}catch{}
      throw Error('未能保存采集组，请检查文件写入权限或磁盘空间');
    }
  }
  return ({op,id,name,url,to,expected}={})=>{
    if(hidden())throw Error('私人内容已隐藏，显示后可管理采集组');
    const data=read();
    const {groups}=data;
    const find=key=>{
      const g=groups.find(g=>g.id===key);
      if(!g)throw Error('采集组不存在，请重新选择');
      return g;
    };
    if(op==='list')return data;
    if(op==='create'){
      const label=groupName(name);
      if(groups.some(g=>g.name.toLowerCase()===label.toLowerCase()))throw Error('已有同名采集组');
      groups.unshift({id:randomUUID(),name:label,items:[]});
    }else{
      const group=find(id);
      if(op==='delete'){
        groups.splice(groups.indexOf(group),1);
      }else if(op==='add'){
        const page=publicPage(current());
        if(expected!==undefined&&publicPage({url:expected}).url!==page.url)throw Error('当前页面已切换，请重新采集');
        if(group.items.some(i=>i.url===page.url))throw Error('这页已在该组中');
        group.items.push({...page,addedAt:Date.now()});
      }else if(op==='remove'||op==='move'){
        const i=group.items.findIndex(item=>item.url===url);
        if(i<0)throw Error('未找到此页面，请重新选择');
        if(op==='move'){
          const target=find(to);
          if(target.items.some(item=>item.url===url))throw Error('目标组已包含此页面');
          target.items.push(group.items[i]);
        }
        group.items.splice(i,1);
      }else throw Error('未知采集操作');
    }
    save(data);
    return data;
  };
}
module.exports={captureGroups,publicPage};
