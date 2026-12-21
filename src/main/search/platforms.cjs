'use strict';

// A registered hostname grants only the roles listed in the local binding.
const {platforms,hosts:keys,shares}=require('./site-config.cjs');
const platformConfig=id=>Object.hasOwn(platforms,id)?platforms[id]:undefined;
function pageContext(address){
  return {platform:platformConfig(officialSite(address)),shares};
}
function officialSite(value) {
  try {
    const u = new URL(value);
    if (/^https?:$/.test(u.protocol) && !u.username && !u.password && !u.port) return keys.get(u.hostname)||'';
  } catch {}
  return '';
}
function officialSearch(key) {
  return Object.hasOwn(platforms,key) ? platforms[key].search : '';
}
function withinSite(origin, value) {
  try {
    const target = new URL(value);
    if (target.username || target.password || !/^https?:$/.test(target.protocol)) return false;
    if (target.origin===origin) return true;
    const key=officialSite(origin);
    return !!key && target.protocol==='https:' && officialSite(target)===key;
  } catch { return false; }
}
// Only results from a search for this exact query receive the platform's
// ranking fallback. A redirect to the home feed must never qualify.
function searchPage(value, keyword) {
  const platform=officialSite(value);
  if(!platform || !keyword)return false;
  const url=new URL(value);
  const match=raw=>raw?.trim().normalize('NFKC').toLowerCase()===keyword.trim().normalize('NFKC').toLowerCase();
  const config=platformConfig(platform);
  const template=new URL(config.search.replace('{q}','QUERY'));
  if(!new RegExp(config.resultPath||config.searchPath).test(url.pathname))return false;
  if(config.param)return url.hostname===template.hostname&&match(url.searchParams.get(config.param));
  const prefix=template.pathname.split('QUERY')[0];
  if(!url.pathname.startsWith(prefix))return false;
  try{return match(decodeURIComponent(url.pathname.slice(prefix.length).replace(/\/$/,'')));}
  catch{return false;}
}
module.exports={platformConfig,pageContext,officialSite,officialSearch,withinSite,searchPage};
