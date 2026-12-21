'use strict';

const fs=require('node:fs/promises');
const path=require('node:path');
const {setImmediate:yieldTurn}=require('node:timers/promises');
const {magnetId,streamList}=require('./library.cjs');
const {playbackInput}=require('../search/links.cjs');
const {mediaURL}=require('../playback/stream-source.cjs');

// Shared with the isolated HTML viewer. Only the data argument produced by
// export.cjs is JSON. Neither the imported script nor its CSP is trusted.
function desktopData(html){
  const data=/\nWaterfall\.mount\(document\.getElementById\("library"\), \{offline:(true|false)\}\)\.update\((\[[^\r\n]*\])\);<\/script>/.exec(html);
  if(!data)return null;
  const start=html.lastIndexOf('<script>',data.index);
  if(start<0||/<\/script/i.test(html.slice(start,data.index)))return null;
  let rows;
  try{rows=JSON.parse(data[2]);}catch{return null;}
  if(!Array.isArray(rows))return null;
  return {rows,start,end:data.index+data[0].length,offline:data[1]==='true'};
}

const maxBytes=64*1024*1024;
const maxItems=10000;
const tooLarge='本地播放列表过大，请拆分后再试';
async function readPage(file){
  // The caller resolves an index ID. Reject a replacement file or junction,
  // and never follow a path, base URI or sidecar mentioned inside the HTML.
  if(typeof file!=='string'||!path.isAbsolute(file)||!/[.]html?$/i.test(file)||file.includes('\0')||
    /^[/\\]{2}/.test(file)||process.platform==='win32'&&!/^[a-z]:[\\/][^:]*$/i.test(file))
    throw Error('请选择已登记的本地 HTML 文件');
  const info=await fs.lstat(file);
  if(!info.isFile()||path.relative(file,await fs.realpath(file)))throw Error('本地页面路径已变更');
  const handle=await fs.open(file,'r');
  try{
    const stat=await handle.stat();
    if(!stat.isFile()||info.dev!==stat.dev||info.ino!==stat.ino)throw Error('本地页面已变更，请重新选择');
    if(stat.size>maxBytes)throw Error('本地 HTML 文件超过 64 MiB');
    const buffer=Buffer.alloc(stat.size);
    for(let offset=0;offset<buffer.length;){
      const {bytesRead}=await handle.read(buffer,offset,buffer.length-offset,offset);
      if(!bytesRead)throw Error('本地页面已变更，请重新选择');
      offset+=bytesRead;
    }
    return buffer.toString('utf8');
  }finally{await handle.close();}
}

const text=(value,n=200)=>typeof value==='string'?value.slice(0,n).replace(/[\x00-\x1f\x7f]/g,' ').trim():'';
function array(value){
  if(!Array.isArray(value))return [];
  if(value.length>1000)throw Error(tooLarge);
  return value;
}
function publicURL(value){
  if(typeof value!=='string'||value.length>8192||!/^https?:\/\//i.test(value))return '';
  try{mediaURL(value);return new URL(value).href;}catch{return '';}
}
function playable(row,id){
  if(!row||typeof row!=='object')return;
  const magnets=new Map(),links=[];
  for(const m of array(row.magnets)){
    if(typeof m?.uri!=='string')continue;
    let input;
    try{input=playbackInput(m.uri);}catch{continue;}
    const name=text(m.name);
    if(input.online){links.push({url:input.uri,type:'video',name});continue;}
    const hash=magnetId(input.uri);
    if(hash&&!magnets.has(hash))magnets.set(hash,{uri:input.uri,name,size:Number.isSafeInteger(m.size)&&m.size>0?m.size:0});
  }
  for(const s of array(row.streams)){
    const url=publicURL(s?.url);
    if(url&&typeof s.type==='string')links.push({url,type:s.type,name:text(s.name)});
  }
  const streams=streamList(links);
  if(!magnets.size&&!streams.length)return;
  const sources=new Map(),site=text(row.site,100),url=publicURL(row.url);
  function track(address,label,privateFlag){
    if(address&&!sources.has(address))sources.set(address,{url:address,site:label,private:privateFlag===true});
  }
  const origins=array(row.sources);
  for(const source of origins)track(publicURL(source?.url),text(source?.site||source?.name,100),source?.private);
  track(url,site,row.private);
  for(const stream of streams)track(stream.url,'',false);
  const title=text(row.title)||streams[0]?.name||magnets.values().next().value?.name||'影片 '+id;
  return {id,title,site,url:url||streams[0]?.url||'',streams,magnets:[...magnets.values()],sources:[...sources.values()],
    private:row.private===true||origins.some(s=>s?.private===true)};
}

function decode(value){
  const entities={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '};
  return value.replace(/&(amp|quot|apos|lt|gt|nbsp|#\d{1,7}|#x[\da-f]{1,6});/gi,(_,key)=>{
    if(key[0]!=='#')return entities[key.toLowerCase()];
    const cp=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
    return cp<=0x10ffff&&!(cp>=0xd800&&cp<=0xdfff)?String.fromCodePoint(cp):'';
  });
}
// Conservative fallback for static links and old plug-in exports. Keep
// alternate <source> elements together, ignore navigation and remote scripts.
function* staticRows(html){
  const markup=html.replace(/<!--[\s\S]*?(?:-->|$)|<(script|style|template|noscript|textarea|title)\b[^<>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,' ');
  const seen=new Set();
  let video,cardTitle='',count=0;
  for(const tag of markup.matchAll(/<(\/?)(video|source|a|iframe|button|article|div)\b([^<>]*)>/gi)){
    if(++count>150000)throw Error(tooLarge);
    const type=tag[2].toLowerCase();
    if(type==='video'&&video){yield video;video=null;}
    if(tag[1]){
      if(type==='article')cardTitle='';
      continue;
    }
    if(tag[3].length>32768)continue;
    const attrs=Object.create(null);
    for(const m of tag[3].matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/g))
      attrs[m[1].toLowerCase()]=decode(m[2]??m[3]??m[4]);
    const label=attrs['data-title']||attrs.title||attrs['aria-label'];
    if(type==='article'||type==='div'&&/(?:^|\s)(?:wf-)?card(?:\s|$)/i.test(attrs.class)){
      cardTitle=label||attrs['data-search']||'';
      continue;
    }
    const start=tag.index+tag[0].length;
    const caption=type==='a'?decode(markup.slice(start,start+200).split('<',1)[0]).trim():'';
    const title=label||caption||cardTitle;
    if(type==='video')video={title,streams:[],magnets:[]};
    const uri=(attrs['data-play']||attrs['data-play-url']||attrs['data-video-url']||
      (type==='a'?attrs.href:attrs.src||attrs['data-src'])||'').trim();
    if(!uri||uri.length>24576||seen.has(uri))continue;
    const current=video&&(type==='source'||type==='video')?video:{title,streams:[],magnets:[]};
    if(/^(?:magnet(?::|%3a)|thunder:\/\/)/i.test(uri)){
      current.magnets.push({uri,name:title});
    }else{
      const url=publicURL(uri);
      if(!url)continue;
      const pathname=new URL(url).pathname;
      if(/\.(?:jpe?g|gif|webp|png|avif|svg|css|js|txt|zip|pdf|srt|vtt)$/i.test(pathname))continue;
      if(!/\.(?:mp4|m4v|mkv|webm|m3u8)$/i.test(pathname)&&!attrs['data-play-url']&&
        !/(?:^|[/_.-])(?:video|play|player|vodplay|vplay|watch|embed|v_show)(?:[/_.-]|\d|$)/i.test(pathname))continue;
      current.streams.push({url,type:'page',name:attrs.label||title});
    }
    seen.add(uri);
    if(current!==video)yield current;
    else if(current.streams.length+current.magnets.length>120)throw Error(tooLarge);
  }
  if(video)yield video;
}

async function readLocalPlaylist(file){
  const html=await readPage(file).catch(error=>{
    if(error.code)throw Error('无法读取本地 HTML 文件，请检查原文件和访问权限');
    throw error;
  });
  const rows=desktopData(html)?.rows??staticRows(html);
  if(Array.isArray(rows)&&rows.length>100000)throw Error(tooLarge);
  const items=[];
  let checked=0,links=0;
  for(const row of rows){
    if(++checked%250===0)await yieldTurn();
    const item=playable(row,items.length+1);
    if(!item)continue;
    links+=item.magnets.length+item.streams.length+item.sources.length;
    if(items.length>=maxItems||links>100000)throw Error(tooLarge);
    items.push(item);
  }
  return items;
}
module.exports={readLocalPlaylist,desktopData};
