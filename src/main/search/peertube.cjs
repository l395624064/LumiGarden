'use strict';

const {web,magnetId}=require('../library/library.cjs');
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const list=v=>Array.isArray(v)?v:[];
const text=v=>typeof v==='string'?v.trim().slice(0,512):'';

function duration(seconds){
  if(!Number.isSafeInteger(seconds)||seconds<=0)return '';
  const parts=[Math.floor(seconds/60)%60,seconds%60];
  if(seconds>=3600)parts.unshift(Math.floor(seconds/3600));
  return parts.map(n=>String(n).padStart(2,'0')).join(':');
}

// A PeerTube instance can publish direct files, HLS files, both or neither.
// Never infer a magnet from a torrent URL or from a stream identifier.
function magnets(video,profile){
  const enabled=new Set(profile.templates), found=new Map();
  const include=list(profile.include).map(s=>text(s).toLowerCase()).filter(Boolean);
  const exclude=list(profile.exclude).map(s=>text(s).toLowerCase()).filter(Boolean);
  const files=[...list(video.files),...list(video.streamingPlaylists).flatMap(p=>list(p?.files))];
  for(const file of files){
    const uri=file?.magnetUri;
    if(file?.hasVideo===false||file?.resolution?.id===0||typeof uri!=='string'||uri.length>8192||/[\s#]/.test(uri))continue;
    const hash=magnetId(uri);
    if(!hash||found.has(hash))continue;
    const label=text(file.resolution?.label);
    const name=[label,text(video.name)].filter(Boolean).join(' · ');
    const haystack=(name+' '+uri).toLowerCase();
    if(exclude.some(v=>haystack.includes(v))||include.length&&!include.some(v=>haystack.includes(v)))continue;
    if(enabled.has('clean')&&/(?:样片|預告片|预告片|\b(?:sample|trailer|preview)\b)/i.test(name))continue;
    if(enabled.has('hd')&&!(Number(file.resolution?.id)>=720||/(?:720|1080|1440|2160|4320)p|\b(?:[248]k|uhd|hd)\b/i.test(label)))continue;
    if(enabled.has('sub')&&!/字幕|中文|中字|\b(?:chs|cht|sub(?:bed|s)?)\b/i.test(name))continue;
    found.set(hash,{uri,name,size:Number.isSafeInteger(file.size)&&file.size>0?file.size:0});
  }
  const entries=[...found.values()];
  return enabled.has('largest')?entries.sort((a,b)=>b.size-a.size).slice(0,1):entries;
}

function record(video,origin,profile,detail){
  if(typeof video?.uuid!=='string'||!uuid.test(video.uuid)||!text(video.name)||video.isLocal===false||video.isLive)return null;
  const local=value=>{
    const href=text(value)&&web(value,origin);
    return href&&new URL(href).origin===origin?href:'';
  };
  if(video.url&&!local(video.url))return null;
  const pictures=[video.previewPath,video.thumbnailPath,...list(video.thumbnails).map(t=>t?.fileUrl)];
  const cover=pictures.map(local).find(Boolean)||'';
  const thumb=local(video.thumbnailPath);
  const thumbnails=cover&&thumb&&cover!==thumb?{[cover]:thumb}:{};
  const author=text(video.channel?.displayName)||text(video.account?.displayName)||text(video.channel?.name)||text(video.account?.name);
  const tags=[video.category?.label,...list(video.tags)].map(text).filter(Boolean);
  const date=text(video.originallyPublishedAt||video.publishedAt).match(/^\d{4}-\d{2}-\d{2}/)?.[0]||'';
  const url=origin+'/videos/watch/'+video.uuid;
  // A public watch page can work even when the operator disables torrents.
  // Require the verified detail and a video track. Never persist temporary
  // media links or infer playback from a listing, poster or audio-only file.
  const playable=detail && list(profile.templates).includes('online') &&
    video.isLocal===true && video.state?.id===1 && video.privacy?.id===1 &&
    !video.blacklisted && !video.requiresPassword && !video.passwordProtected &&
    video.duration>0 && [...list(video.files),...list(video.streamingPlaylists).flatMap(p=>list(p?.files))]
      .some(file=>file?.hasVideo!==false && Number.isSafeInteger(file?.resolution?.id) && file.resolution.id>0);
  return {title:text(video.name),author,code:'',cover,thumbnails,url,
    ...(playable&&{streams:[{url,type:'page',name:'播放页'}]}),
    images:[],actors:[],tags:[...new Set(tags)].slice(0,80),region:'',series:'',date,
    duration:duration(video.duration),magnets:detail?magnets(video,profile):[]};
}

async function readPeerTube({url,origin,mode,signal,fetchJSON,profile={},recent=false}){
  signal?.throwIfAborted();
  if(!web(url)||new URL(url).origin!==origin)throw Error('PeerTube 地址超出本站');
  const endpoint=new URL(url);
  if(mode==='detail'){
    const id=endpoint.pathname.match(/^\/(?:videos\/watch|w)\/([^/]+)\/?$/)?.[1];
    if(!uuid.test(id))throw Error('PeerTube 视频地址无效');
    const video=await fetchJSON(origin+'/api/v1/videos/'+id,signal);
    const entry=record(video,origin,profile,true);
    if(!entry||video.uuid!==id)throw Error('PeerTube 详情与列表不符');
    return {items:[entry],next:''};
  }
  const params=endpoint.searchParams,term=params.get('search')?.trim();
  if(recent){
    endpoint.pathname='/api/v1/videos';
    const start=params.get('start')||'0';
    endpoint.search='?count=12&sort=-publishedAt&nsfw=false';
    params.set('start',start);
  }else if(endpoint.pathname!=='/api/v1/search/videos'||!term)throw Error('请配置 PeerTube 搜索地址');
  // PeerTube can interpret a URL as a request to import a remote object.
  if(/^https?:\/\//i.test(term))throw Error('PeerTube 只支持输入关键词');
  if(!recent)params.set('search',term);
  params.set('isLocal','true');
  if(!recent)params.set('searchTarget','local');
  const start=Number(params.get('start')||0),count=Number(params.get('count')||12);
  if(!Number.isSafeInteger(start)||start<0||!Number.isInteger(count)||count<1||count>100)throw Error('PeerTube 分页参数无效');
  params.set('count',String(count));
  const response=await fetchJSON(endpoint.href,signal);
  if(!Array.isArray(response?.data)||!Number.isSafeInteger(response.total)||response.total<0)throw Error('PeerTube 搜索结果格式异常');
  const items=response.data.slice(0,count).map(v=>{
    const item=record(v,origin,profile,false);
    if(recent&&item)item.updatedAt=text(v.publishedAt).slice(0,10);
    return item;
  }).filter(Boolean);
  const offset=start+response.data.length;
  params.set('start',String(offset));
  return {items,next:offset>start&&offset<response.total?endpoint.href:''};
}

module.exports={readPeerTube};
