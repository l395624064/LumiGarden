'use strict';
const {officialSite,officialSearch,withinSite,platformConfig}=require('../search/platforms.cjs');

// The renderer sees only selectors for this one site. The platform binding
// comes from trusted configuration, never from a document or a login URL.
function loginProbe(platform){
  const config=platformConfig(platform);
  if(!config)return;
  const {entry,prompt,account,pointerHeader}=config.login||{};
  return {hosts:config.hosts,entry,prompt,account,pointerHeader};
}

const local=host=>['localhost','127.0.0.1','[::1]'].includes(host);

function loginNavigation(value){
  try{
    const u=new URL(value);
    return !u.username&&!u.password&&(u.protocol==='https:'||u.protocol==='http:'&&local(u.hostname));
  }catch{return false;}
}

function loginSite(value,custom=''){
  if(typeof value!=='string'||!URL.canParse(value))throw Error('请先填写完整的网站地址');
  const site=new URL(value);
  if(!/^https?:$/.test(site.protocol)||site.username||site.password)throw Error('请输入不含账号密码的网站地址');
  const origin=site.origin;
  if(site.protocol==='http:'&&!local(site.hostname))site.protocol='https:';
  const platform=officialSite(site);
  const config=platformConfig(platform);
  const key=config?.home||site.origin;
  const origins=new Set([origin,site.origin,key]);
  if(config){
    origins.add(new URL(officialSearch(platform)).origin);
    for(const host of config.authHosts||[]){
      if(typeof host==='string'&&/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(host))origins.add('https://'+host);
    }
  }
  const same=value=>loginNavigation(value)&&(withinSite(key,value)||origins.has(new URL(value).origin));
  // Only store user-provided navigation settings. Never reuse a visited
  // callback URL, which could contain authorization codes or session tokens.
  const loginUrl=String(custom||'').trim();
  let target=platform?key+'/':site.origin+site.pathname;
  if(loginUrl){
    if(loginUrl.length>2048||/[\x00-\x1f\\]/.test(loginUrl)||!URL.canParse(loginUrl,site))
      throw Error('请填写登录入口网址或相对路径');
    const u=new URL(loginUrl,site);
    if(!same(u))throw Error('登录地址须使用本站 HTTPS 网址或相对路径');
    const params=u.search+u.hash;
    if(params && (params.length>180||/%|token|password|passwd|ticket|session|cookie|secret|callback|redirect|[?&#](?:code|state|key|auth|sign|sid|pwd)=/i.test(params)))
      throw Error('请填写固定登录入口，去掉临时登录参数');
    target=u.href;
  }
  return {origin,key,platform,loginUrl,target,origins:[...origins],same};
}
module.exports={loginSite,loginNavigation,loginProbe};
