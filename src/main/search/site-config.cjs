'use strict';
// Package metadata is untrusted. Only a canonical adapter approved in the
// signed application catalog may expand the search, player and login boundary.
const fs=require('node:fs'),path=require('node:path');
const {fingerprint}=require('../extensions/extension-package.cjs');
const {trust=[],services={},shares=[]}=require('../../config/site-adapters.json');
const hosts=new Map(),platforms=Object.create(null);
const byHost=new Map();
for(const item of trust)for(const host of item.hosts){
  if(byHost.has(host))throw Error('站点登记冲突');
  byHost.set(host,item);
}
function binding(value){
  if(!URL.canParse(value))return;
  const u=new URL(value);
  if(/^https?:$/.test(u.protocol)&&!u.port&&!u.username&&!u.password)return byHost.get(fingerprint(u.hostname));
}
// Legacy profiles can refer to a registerable alias (different search/login
// host). Validation may preserve those values. This is NOT used for navigation.
function registeredAlias(address,value,login=false){
  const ref=binding(address);
  if(!ref||!URL.canParse(value))return false;
  const u=new URL(value);
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&
    (binding(u)===ref||login&&ref.login.includes(fingerprint(u.hostname)));
}
function trustedAdapter(row){
  if(!Object.hasOwn(row,'adapter'))return;
  const p=row.adapter,ref=binding(row.url);
  if(!ref||!p||!ref.versions.includes(fingerprint(p))||!p.hosts.includes(new URL(row.url).hostname))
    throw Error('站点适配未登记、与网址不符或已被修改，请重新获取可信扩展');
  return p;
}
function loadPreset(){
  const file=path.join(__dirname,'../../config/site-default.json');
  if(!fs.existsSync(file))return;
  const config=JSON.parse(fs.readFileSync(file,'utf8'));
  if(config.format!=='lumigarden-sites'||config.version!==1||!Array.isArray(config.sites)||config.sites.length>1)
    throw Error('初始网站包无效');
  const row=config.sites[0];
  if(row&&!trustedAdapter(row))throw Error('初始网站缺少适配');
  return row;
}
const preset=loadPreset();
// Keep the Map and object references stable for imported platform helpers.
// Previews never activate adapters. Only committed rows and the separate
// first-run package can change the live registry.
function activateSites(rows){
  const next=new Map();
  for(const row of preset?[...rows,preset]:rows){
    const p=trustedAdapter(row);
    if(p)next.set(p.id,structuredClone(p));
  }
  hosts.clear();
  for(const id of Object.keys(platforms))delete platforms[id];
  for(const [id,p] of next){
    platforms[id]=p;
    for(const host of p.hosts)hosts.set(host,id);
  }
  return rows.map(row=>{
    const ref=binding(row.url);
    return ref&&!hosts.has(new URL(row.url).hostname)?{...row,missingAdapter:ref.item}:row;
  });
}
activateSites([]);
module.exports={platforms,hosts,services,shares,preset,activateSites,binding,registeredAlias,trustedAdapter};
