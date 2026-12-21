'use strict';

const {magnetId}=require('../library/library.cjs');
const {mediaURL}=require('../playback/stream-source.cjs');

function thunderTarget(uri) {
  const invalid=()=>Error('迅雷链接不完整或格式错误，请重新复制完整的 thunder:// 地址');
  let encoded=uri.slice(10).split(/[?#]/,1)[0];
  try{encoded=decodeURIComponent(encoded);}catch{throw invalid();}
  if(!/^[a-z0-9+/_-]+={0,2}$/i.test(encoded) || encoded.length%4===1)throw invalid();
  const bytes=Buffer.from(encoded,'base64');
  if(bytes.subarray(0,2).toString()!=='AA'||bytes.subarray(-2).toString()!=='ZZ')throw invalid();
  for(const encoding of ['utf-8','gb18030']){
    try{return new TextDecoder(encoding,{fatal:true}).decode(bytes.subarray(2,-2)).trim();}
    catch{}
  }
  throw invalid();
}

// Decode only the envelope. Tracker parameters remain data, never commands
// or requests. The player applies its own tracker allowlist before discovery.
function playbackInput(value) {
  if(typeof value!=='string'||value.length>24576)throw Error('播放链接无效或过长');
  let uri=value.trim();
  const thunder=/^thunder:\/\//i.test(uri);
  if(thunder)uri=thunderTarget(uri);
  if(/^magnet(?:%3a|:)%3f/i.test(uri)){
    try{uri=decodeURIComponent(uri);}catch{throw Error('磁力链接编码错误，请重新复制');}
  }
  if(!uri||uri.length>16384||/[\x00-\x1f\x7f"<>\\]/.test(uri))throw Error('播放链接无效，请重新复制');
  if(/^magnet:\?/i.test(uri)){
    uri=uri.replace(/&(?:amp|#38|#x26);/gi,'&').split('#',1)[0];
    const params=new URLSearchParams(uri.slice(8));
    let hash='';
    for(const [key,value] of params){
      if(/^xt$/i.test(key)&&/^urn:btih:/i.test(value)){
        hash=magnetId('magnet:?xt='+value);
        if(hash)break;
      }
    }
    if(!hash){
      if([...params].some(([k,v])=>/^xt$/i.test(k)&&/^urn:btmh:/i.test(v)))
        throw Error('此磁链只有 BT v2 标识，请改用含 BTIH 的版本或在下载客户端打开');
      throw Error('磁力链接缺少有效的 BTIH，请重新复制完整链接');
    }
    const extra=new URLSearchParams();
    for(const [key,value] of params)if(!/^xt$/i.test(key))extra.append(key.toLowerCase(),value);
    return {uri:'magnet:?xt=urn:btih:'+hash+(extra.size?'&'+extra:''),online:false};
  }
  if(/^https?:\/\//i.test(uri)){
    const url=mediaURL(uri);
    if(/\.(?:mp4|m4v|webm|mkv|m3u8)$/i.test(url.pathname))return {uri:url.href,online:true};
    const {transfer}=require('./site-config.cjs').services;
    if(transfer.hosts.includes(url.hostname))throw Error('这是'+transfer.label+'分享页，请在内置浏览器中打开并按原站提示观看');
  }
  if(thunder||/^(ftp|ed2k):/i.test(uri))throw Error('该任务没有磁力或视频直链，请先用迅雷下载，再选择「本地视频」播放');
  throw Error('请输入磁力、迅雷链接或公开的 MP4、M4V、WebM、MKV、M3U8 视频直链');
}
module.exports={playbackInput};
