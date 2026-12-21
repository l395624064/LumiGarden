'use strict';
const {magnetId,streamList}=require('../library/library.cjs');
const {mediaURL}=require('../playback/stream-source.cjs');
const {keys}=require('../library/favorites.cjs');
// Export only public card data. No cookies, local IDs, cached images, player
// tickets, authorization headers, history, search settings or file paths.
const credential=/(?:^|[?&#;\s])(?:[\w.-]*token|auth(?:orization)?|auth_key|api[-_]?key|secret|session(?:_?id)?|sid|sessdata|cookie|password|passwd|pwd|ticket|sig(?:n(?:ature)?)?|x-(?:amz|cos|goog)-[\w-]+|q-sign-[\w-]+|w_rid|wssecret)\s*=/i;
function sensitive(value){
  // Check OAuth fragments, signed URLs and encoded callback parameters too.
  for(let i=0;i<3;++i){
    if(credential.test(value))return true;
    if(!value.includes('%'))break;
    value=value.replace(/%([\da-f]{2})/ig,(_,code)=>String.fromCharCode(parseInt(code,16)));
  }
  return false;
}
function url(value){
  if(typeof value!=='string'||value.length>8192||/[\\\x00-\x1f]/.test(value))return '';
  try{
    const u=new URL(value);
    if(u.username||u.password||sensitive(u.search+u.hash))return '';
    // Reuse the player's local-address checks without dropping public
    // custom ports or hash-based routes used for page identity.
    mediaURL(u.protocol+'//'+u.hostname);
    return u.href;
  }catch{return '';}
}
function text(v,n=200){
  if(typeof v!=='string'||sensitive(v)||/(?:\b(?:file:|[a-z]:[\\/])|\\\\[^\\\s]+\\|\/(?:Users|home)\/[^/]+\/)/i.test(v))return '';
  return v.trim().slice(0,n);
}
const list=v=>Array.isArray(v)?v:[];
function movie(item){
  if(!item||!text(item.title))throw Error('影片缺少片名');
  const row={title:text(item.title,512),url:url(item.url),cover:url(item.cover)};
  for(const k of ['code','series','region','date','year','author','duration','site','genre','description']){
    if(text(item[k]))row[k]=text(item[k],k==='description'?4096:200);
    else if(Number.isFinite(item[k])&&['year','duration'].includes(k))row[k]=item[k];
  }
  if(item.directRow===true)row.directRow=true;
  for(const k of ['tags','actors'])row[k]=list(item[k]).map(v=>text(v)).filter(Boolean);
  for(const k of ['images','alternateCovers'])row[k]=list(item[k]).map(url).filter(Boolean);
  row.sources=list(item.sources).filter(s=>url(s?.url)&&!s.derivedPrivateSource)
    .map(s=>({url:url(s.url),name:text(s.name||s.site)}));
  row.streams=streamList(list(item.streams).filter(s=>url(s?.url)).map(s=>({url:s.url,type:s.type,name:text(s.name,100)})));
  row.shares=list(item.shares).filter(s=>url(s?.url)).map(s=>({url:url(s.url),provider:text(s.provider),code:text(s.code,64)}));
  row.magnets=list(item.magnets).filter(m=>typeof m?.uri==='string'&&magnetId(m.uri)).map(m=>({
    uri:'magnet:?xt=urn:btih:'+magnetId(m.uri),name:text(m.name,255),size:Number.isFinite(m.size)?m.size:0
  }));
  if(!keys(row).size)throw Error('影片缺少可分享的来源或编号，无法导出');
  return row;
}
module.exports={movie,sensitive};
