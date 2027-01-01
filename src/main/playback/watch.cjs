'use strict';
const fs=require('node:fs'),path=require('node:path');
const {setTimeout:sleep}=require('node:timers/promises');
const {magnetId,web}=require('../library/library.cjs');
const qualities=['auto','360','480','720','1080'];
// Planning estimates for both presets and adaptive playback, in kbit/s.
const qualityKbps=Object.freeze({360:750,480:1800,720:4000,1080:8000});
function watchPrefs(root){
  const file=path.join(root,'watch.json');
  function bounded(value,min,max,fallback){
    const n=typeof value==='string'&&value.trim()?Number(value):value;
    return Math.min(max,Math.max(min,Number.isInteger(n)?n:fallback));
  }
  function clean(v={}){
    // Migrate existing recommendations without increasing any saved rate
    // limits. Only the two old automatic speed tiers need a new quality.
    const legacySpeed=v?.network?.name==='省流';
    const quality=legacySpeed&&['360','480'].includes(v.quality)?'360':
      qualities.includes(v?.quality)?v.quality:'720';
    // Only a saved speed-test plan owns the limit. Ignore obsolete manual values.
    const requested=v?.network && typeof v.network==='object'?Number(v.limit):0;
    const limit=Number.isInteger(requested)&&requested>0?Math.min(100,requested):15;
    const wallMinSeconds=bounded(v?.wallMinSeconds,1,600,5);
    const wallMaxSeconds=Math.max(wallMinSeconds,bounded(v?.wallMaxSeconds,1,600,15));
    const net=v?.network;
    const network=net&&typeof net==='object'?{
      downloadKbps:bounded(net.downloadKbps,1,10000000,1000),uploadKbps:bounded(net.uploadKbps,1,10000000,256),
      pageInterval:bounded(net.pageInterval,1,60,3),workers:bounded(net.workers,1,3,1),
      scanLimit:bounded(net.scanLimit,1,500,120),
      bandwidth:bounded(net.bandwidth,10,100,60),cpu:bounded(net.cpu,10,100,50),
      targetBandwidth:bounded(net.targetBandwidth,1,100,bounded(net.bandwidth,10,100,60)),
      targetCpu:bounded(net.targetCpu,1,100,bounded(net.cpu,10,100,50)),
      name:legacySpeed?'极致速度':net.name==='均衡'?'音画平衡':String(net.name||'').slice(0,15)
    }:null;
    if(network&&net.fullHD===true&&network.downloadKbps>=20000)network.fullHD=true;
    const focusQuality=String(v?.focusQuality)==='480'?'480':String(v?.focusQuality)==='1080'&&network?.fullHD?'1080':'720';
    return {quality:quality==='1080'&&!network?.fullHD?'720':quality,focusQuality,limit,sourceAttempts:bounded(v?.sourceAttempts,1,5,3),...(network&&{network}),pageBatch:bounded(v?.pageBatch,1,10,3),roomFullscreen:v?.roomFullscreen!==false,roomGuide:v?.roomGuide!==false,
      roomVolume:bounded(v?.roomVolume,0,100,40),
      wallLimit:bounded(v?.wallLimit,10,500,100),wallMinSeconds,wallMaxSeconds,wallRandom:v?.wallRandom===true,
      randomStart:v?.randomStart===true,jumpEnabled:v?.jumpEnabled===true,
      jumpMinutes:bounded(v?.jumpMinutes,1,120,3),jumpPercent:bounded(v?.jumpPercent,1,100,33),
      startCount:bounded(v?.startCount,1,limit,5),showGuide:v?.showGuide!==false,
      quickOpen:v?.quickOpen===undefined||v.quickOpen===true,
      ...(v?.skipQuickWarning===true&&{skipQuickWarning:true}),
      ...(v?.roomEmptySeen===true&&{roomEmptySeen:true}),
      genre:String(v?.genre||'').trim().slice(0,40),
      sources:Array.isArray(v?.sources)?[...new Set(v.sources.filter(s=>typeof s==='string'))]:[]};
  }
  let value;
  try{
    const saved=JSON.parse(fs.readFileSync(file,'utf8'));
    // Earlier builds consumed the first run before painting a single frame.
    // Give the revised opening one run, then respect completion or opt-out.
    value=clean(saved?.introRevision>=2?saved:{...saved,showGuide:true});
  }catch{value=clean();}
  return {get:()=>value,set(raw){
    const next=clean({...value,...raw});
    fs.writeFileSync(file+'.tmp',JSON.stringify({...next,introRevision:2}));fs.renameSync(file+'.tmp',file);
    return value=next;
  }};
}
// Pick uniformly from 5–80% of the timeline. For a jump, remove a window
// around the current position instead of retrying until a random draw fits.
function randomPosition(duration,position,random=Math.random){
  if(!Number.isFinite(duration)||duration<=0)return 0;
  const low=.05*duration,high=.8*duration;
  if(!Number.isFinite(position))return low+(high-low)*random();
  const distance=Math.min(.12*duration,Math.max(15,.05*duration));
  const before=Math.max(0,Math.min(high,position-distance)-low);
  const after=Math.max(0,high-Math.max(low,position+distance));
  const offset=random()*(before+after);
  return offset<before?low+offset:high-(offset-before);
}
function targetQuality(quality,count,load=0,{primary=false,focused=false,fullHD=false,memory=0,network,waiting,drop=0,buffer}={}){
  if(quality!=='auto')return qualities.includes(quality)?quality:'720';
  // network is an estimate in Mbps, not the current data rate of a paused
  // player. Unknown values leave the decision to buffer health and CPU.
  const available=Number.isFinite(network)&&network>0?network:Infinity;
  const weak=waiting||drop>.1||buffer<.6;
  if(primary){
    if(load>=.97||memory>=.95||available<1.2||drop>.25)return '360';
    if(load>=.88||memory>=.90||available<3.5||weak)return '480';
    // An explicitly focused window has priority over incidental centre
    // placement. Do not upshift a buffering or overloaded decoder.
    if(!fullHD||!Number.isFinite(available)||count>12)return '720';
    if(focused&&load<.64&&memory<.80&&available>=12&&!(buffer<2)&&drop<.035)return '1080';
    return load<.60&&memory<.78&&available>=12+Math.min(30,count-1)*.5&&
      !(buffer<2)&&drop<.035?'1080':'720';
  }
  const share=available/Math.max(1,count);
  return count>=3||load>=.82||memory>=.85||weak||share<1.8?'360':'480';
}
// The saved speed test supplies an explicit high-end capability. Unknown
// bandwidth, a former 1080p default or a saved 2K value cannot grant it.
// A per-window manual selection is handled separately by the caller.
function planQuality({quality,network,focusQuality='720'},count,load,health={}){
  const budget=network?.downloadKbps;
  const fullHD=network?.fullHD===true&&budget>=20000;
  const max=fullHD?1080:720;
  const focusCap=focusQuality==='480'?480:focusQuality==='1080'?max:720;
  const live=Number.isFinite(health.network)&&health.network>0?health.network*1000:Infinity;
  // Chromium coarsens downlink at 10 Mbps. Use the measured budget when
  // the estimate is pinned at that ceiling, but still honor actual drops.
  const available=budget>0?Math.min(budget,live===10000?Infinity:live):live;
  const target=+targetQuality('auto',count,load,{...health,fullHD,network:available/1000});
  const preset=qualities.includes(quality)&&quality!=='auto'?Math.min(+quality,max):max;
  const fit=kbps=>kbps>=qualityKbps[1080]?1080:kbps>=qualityKbps[720]?720:kbps>=qualityKbps[480]?480:360;
  const previews=Math.max(0,count-1);
  const mainCap=health.focused?focusCap:budget>0?preset:Math.min(720,Math.max(480,preset));
  // NetworkInformation.downlink is a rounded browser hint. Prior to a
  // measured plan it can lower the main target via targetQuality, but
  // must not be charged a second time as a hard multi-stream budget.
  if(!(budget>0))return String(Math.min(target,health.primary?mainCap:Math.min(preset,480)));
  const main=Math.min(mainCap,fit(available-previews*qualityKbps[360]));
  const cap=health.primary?main:Math.min(preset,480,fit((available-qualityKbps[main])/Math.max(1,previews)));
  return String(Math.min(target,cap));
}
function sourcesFor(item,quality='720'){
  const found=new Map();
  for(const s of item.streams||[]){
    const uri=web(s.url);
    if(!uri||!['hls','video'].includes(s.type))continue;
    found.set(uri,{uri,online:true,name:s.name||'在线视频',size:0});
  }
  for(const m of item.magnets||[]){
    const hash=magnetId(m.uri);
    if(hash&&!found.has(hash))found.set(hash,{uri:m.uri,name:m.name||'磁力链接',size:Number(m.size)||0,online:false});
  }
  const score=s=>{
    const label=s.name+' '+s.uri.slice(0,512);
    const size=Number(label.match(/(?:^|\D)(360|480|540|720|1080|1440|2160|4320)[pP]?(?!\d)/)?.[1])
      ||(/\b4k\b/i.test(label)?2160:0);
    const short=/预告|花絮|样片|片花|\b(sample|trailer|teaser)\b/i.test(s.name);
    return (short?20000:0)+(s.online?0:5000)+(size?Math.abs(size-Number(quality||720)):550);
  };
  return [...found.values()].sort((a,b)=>score(a)-score(b)||(a.size||Infinity)-(b.size||Infinity));
}
// Both the theater and immersive screens can host a site player. Never
// pass a webpage to the native decoder or to the random playback bag.
function showSources(item,quality,installed=true){
  const direct=sourcesFor(item,quality);
  const pages=(item.streams||[]).filter(s=>s.type==='page'&&web(s.url))
    .map(s=>({uri:web(s.url),name:s.name||'站点播放器',page:true}));
  if(!pages.length)return direct;
  // An explicit same-origin embed can handle a site's own HLS variants.
  // Never construct a player URL or send a page to the local decoder.
  const origin=web(item.url)&&new URL(item.url).origin;
  const embed=pages.find(s=>{
    const u=new URL(s.uri);
    return u.origin===origin&&/\/embed(?:[/.]|$)/i.test(u.pathname);
  });
  if(embed)pages.unshift(...pages.splice(pages.indexOf(embed),1));
  if(!installed)return pages;
  // At the lowest setting, the native HLS player can honor the cap.
  // Keep the site player in the fallback list for unsupported formats.
  if(quality!=='360'&&embed&&direct[0]?.online&&/\.m3u8$/i.test(new URL(direct[0].uri).pathname))
    return [embed,...direct,...pages.slice(1)];
  return [...direct,...pages];
}
const sourceAttempts=options=>Number.isInteger(options?.sourceAttempts)
  ? Math.max(1,Math.min(5,options.sourceAttempts)):3;
// The caller only returns a match if it resolves to a usable source. Keep
// the same cancellation signal for the entire card, including the backoff.
async function matchWithRetries(options,signal,lookup){
  const limit=sourceAttempts(options);
  for(let n=1;n<=limit;n++){
    if(n>1)await sleep(250*(n-1),null,{signal});
    signal.throwIfAborted();
    try{
      const result=await lookup(n,limit);
      signal.throwIfAborted();
      if(result)return result;
    }catch(error){
      if(signal.aborted||n===limit)throw error;
    }
  }
}
function episodeOf(s){
  const label=String(s.name||'').normalize('NFKC').trim();
  const episode=label.match(/(?:第\s*|^)(\d{1,4})\s*[集话話期回]/)||
    label.match(/\b(?:episode|ep|s\d{1,2}e)\.?\s*[-:#]?\s*(\d{1,4})\b/i)||
    (s.page||s.type==='page')&&!/^(?:240|360|480|540|720|1080|1440|2160|4320)$/.test(label)&&label.match(/^(\d{1,4})$/);
  if(episode)return Number(episode[1]);
}
function selectEpisode(item,source){
  const episode=episodeOf(source);
  // Keep the corresponding player when the grid chose an extracted file.
  // A user-selected page must never resolve to another page or a magnet.
  const pages=source.type==='page'||episode==null?[]:
    item.streams.filter(s=>s.type==='page'&&episodeOf(s)===episode);
  return {...item,episodeSelected:true,streams:[source,...pages],magnets:[],
    url:source.type==='page'?source.url:pages[0]?.url||item.url,
    title:[item.title||item.code,source.name].filter(Boolean).join(' · ')};
}
// A cached play page can contain its neighbours even when the page itself
// was not saved as a stream. Compare only like-for-like routes. A separate
// embed or another provider can have an entirely different ID namespace.
function conflictingPlayer(page,other){
  if(other.origin!==page.origin)return false;
  const path=page.pathname.replace(/\/$/,''),target=other.pathname.replace(/\/$/,'');
  if(path===target){
    for(const key of ['v','id','vid','video','p','ep','episode']){
      const a=page.searchParams.get(key),b=other.searchParams.get(key);
      if(a&&b&&a!==b)return true;
    }
    return false;
  }
  const route=/^(.*\/(?:vodplay|vplay|watch|play)\/)([^/]+)$/i;
  const a=route.exec(path),b=route.exec(target);
  if(!a||!b||a[1]!==b[1])return false;
  // Numeric work-line-episode routes can name two mirrors of the same part.
  const parts=/^(\d+)[_-]\d+[_-](\d+)(?:\.html?)?$/i;
  const x=parts.exec(a[2]),y=parts.exec(b[2]);
  return !x||!y||x[1]!==y[1]||x[2]!==y[2];
}
// The theater can show the original film as a last resort. Never open the
// search page of a direct row or take a selected episode to a different page.
function theaterSources(item,quality,installed=true){
  let sources=showSources(item,quality,installed);
  // A selection only changes priority. It never adds a URL to this list.
  if(item.magnetSelected){
    const i=sources.findIndex(s=>s.uri===item.magnetSelected);
    if(i>0)sources.unshift(...sources.splice(i,1));
  }
  for(const s of sources){
    const number=episodeOf(s);
    if(number!=null)s.episode=number;
  }
  const page=web(item.url),u=page&&new URL(page);
  if(u)sources=sources.filter(s=>!s.page||s.episode!=null||s.uri===page||!conflictingPlayer(u,new URL(s.uri)));
  const index=sources.findIndex(s=>s.page&&s.uri===page);
  if(!u||item.directRow&&!(item.official&&index>=0)||item.accessNote||u.pathname==='/'||
      /(?:^|[./_-])(?:search|find|query|results?|categories|category|lists?|index|login|logout|signin|register|auth|profile|verify|captcha|redirect|download|channels?|genres?|tags?|rankings?|popular|latest|browse|accounts?|users?|authors?|artists?|albums?|collections?|filters?)(?:[./_-]|$)/i.test(u.pathname)||
      [...u.searchParams.keys()].some(key=>/^(?:q|s|search|query|keyword|kw|wd|redirect|next|url|target|goto|return|page|sort|tag|category|filter)$/i.test(key)))return sources;
  if(item.episodeSelected||sources.some(s=>s.episode!=null)){
    if(index>=0&&sources.length===1)sources[index].originalPage=true;
    return sources;
  }
  if(index>=0){
    sources[index].originalPage=true;
    // Reserve the last slot for explicit raw-page viewing. When the only
    // source is itself a web player, its normal view still starts first.
    sources.push(...sources.splice(index,1));
  }else if(!item.localId&&!/\.(?:mp4|m4v|webm|mkv|m3u8|ts|m4s|mpd|zip|torrent|pdf|exe|js|css|json)$/i.test(u.pathname)){
    // Some cards link directly to a player whose iframe is built only
    // after navigation. Do not require a second URL to open that player.
    const player=/\/(?:vodplay|vplay|watch|play|player|embed)(?:[/_-][\w%]|[0-9])/i.test(u.pathname)||
      /\/(?:vodplay|vplay|watch|play|player|embed)(?:\.php)?$/i.test(u.pathname)&&
      ['id','v','vid','video'].some(key=>u.searchParams.get(key));
    const hasStream=sources.some(s=>s.online||s.page);
    // A magnet catalog can also have real movie detail pages. Treat these
    // as viewable pages, never as evidence of a working online player.
    // Some detail routes consist solely of the catalog number. Require an
    // exact match to this card's own code, not just any number in the path.
    const leaf=u.pathname.split('/').filter(Boolean).at(-1)?.replace(/\.html?$/i,'');
    const codeRoute=/^[a-z]{2,10}(?:-[a-z]{1,5})?[-_]?\d{2,7}$/i.test(leaf)&&
      clean(leaf)===clean(item.code||item.title);
    const movieDetail=codeRoute||/\/(?:videos?|movies?|films?|voddetail|episodes?)(?:[/_-][\w%][^/]*|\d[^/]*)\/?$/i.test(u.pathname)||
      /\/(?:movies?|videos?|films?|voddetail)(?:\.php)?$/i.test(u.pathname)&&
      ['id','v','vid','video'].some(key=>u.searchParams.get(key));
    const magnetDetail=!hasStream&&sources.length>0&&!player&&
      (movieDetail||item.contentTypes?.includes('视频')&&/\/(?:detail|item|work)[/_-][\w%][^/]*\/?$/i.test(u.pathname))&&
      (!item.contentTypes?.length||item.contentTypes.includes('视频'));
    if(magnetDetail)sources.push({uri:page,name:'影片详情页',page:true,originalPage:true,magnetDetail:true});
    else if(player||hasStream&&(item.contentTypes?.includes('视频')||
        /(?:^|[./_-])(?:videos?|movies?|films?|detail|voddetail|episode|show|item|work)(?:[./_-]|\d)/i.test(u.pathname)))
      sources.push({uri:page,name:player?'站点播放器':'影片页',page:true,originalPage:true});
  }
  return sources;
}
const clean=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\s._:：·《》\-—]/g,'');
function sameWork(a,b){
  if(a.code&&b.code)return clean(a.code)===clean(b.code);
  if(!a.title||clean(a.title)!==clean(b.title))return false;
  const year=s=>String(s||'').match(/(?:19|20)\d\d/)?.[0];
  return !year(a.date)||!year(b.date)||year(a.date)===year(b.date);
}
const aliases={'电影':['电影','movie','film'],'电视剧':['电视剧','连续剧','剧集','美剧','国产剧','韩剧','日剧','剧场','season','series'],'综艺':['综艺','真人秀','脱口秀','variety'],'动画':['动画','动漫','animation','anime'],'纪录片':['纪录片','纪实','documentary'],'喜剧':['喜剧','comedy'],'科幻':['科幻','sci-fi','science fiction'],'动作':['动作','action'],'爱情':['爱情','romance'],'恐怖':['恐怖','horror']};
function genreMatch(item,genre){
  if(!genre)return true;
  const text=clean([...(item.tags||[]),item.title,item.series,item.category].join(' '));
  return (aliases[genre]||[genre]).some(v=>text.includes(clean(v)));
}
function recentState(state,genre){
  const items=state.items.filter(i=>genreMatch(i,genre));
  return {...state,items};
}
// A shuffled bag, with failed items removed until the user explicitly retries.
function randomQueue(random=Math.random){
  const known=new Map(),failed=new Set(),played=new Set(),keys=[];
  let last,index;
  const key=i=>i.directRow?i.url+'\n'+i.title:i.url||i.id;
  function add(items){
    for(const i of items)if(i.done&&sourcesFor(i).length){
      const id=key(i);
      if(!known.has(id))keys.push(id);
      known.set(id,i);
    }
  }
  function pick(){
    let pool=keys.filter(id=>!failed.has(id)&&!played.has(id));
    if(!pool.length){
      played.clear();
      pool=keys.filter(id=>!failed.has(id));
      if(pool.length>1)pool=pool.filter(id=>id!==last);
    }
    if(!pool.length)return null;
    return select(keys.indexOf(pool[Math.floor(random()*pool.length)]));
  }
  // Stable across newly discovered entries and shuffle rounds. A screenshot
  // can only select an item that was already accepted into this same queue.
  function select(position){
    if(!Number.isInteger(position)||position<0||position>=keys.length)return null;
    index=position;last=keys[index];failed.delete(last);
    played.add(last);return known.get(last);
  }
  return {add,pick,select,get index(){return index;},fail(){if(last)failed.add(last);},retry(){failed.clear();played.clear();},get count(){return known.size-failed.size;}};
}
module.exports={episodeOf,selectEpisode,watchPrefs,targetQuality,planQuality,qualityKbps,sourcesFor,showSources,theaterSources,sourceAttempts,matchWithRetries,sameWork,randomQueue,randomPosition,genreMatch,recentState,qualities};
