'use strict';
const path=require('node:path'),crypto=require('node:crypto');
const {createPacks}=require('./api-packs.cjs');
const {publicLink,createQueries,transport,take,tagsOf,eligible}=require('./api-network.cjs');
const {downloads}=require('./api-downloads.cjs');
const {episodeOf,selectEpisode}=require('../playback/watch.cjs');
const uuid=crypto.randomUUID;
function diffKey(img){
 const pixels=img.resize({width:9,height:8,quality:'good'}).toBitmap();
 const luminance=n=>pixels[n*4]+pixels[n*4+1]*2+pixels[n*4+2];
 const samples=[];
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){
  const n=y*9+x;samples.push(luminance(n)>luminance(n+1)?1:0);
 }
 return samples;
}
function createTools({dir,store,gallery,requireOpen,local,visible,jobFor,choose,defaultDir,binary,storage,nativeImage,shell,selectFile,request=transport}){
 const actions=new Map(),thumbs=new Map(),angles=new Map();
 let generation=0,queries;
 const reset=()=>{generation++;queries?.reset();actions.clear();thumbs.clear();};
 const packs=createPacks();queries=createQueries({packs,request});
 const tasks=downloads({dir,choose,defaultDir,binary,requireOpen,request,visible,
  seal:s=>storage.isEncryptionAvailable()?storage.encryptString(s).toString('base64'):'',
  unseal:s=>storage.decryptString(Buffer.from(s,'base64'))});
 function current(q){
  if(q.job==='favorites')requireOpen();
  const job=jobFor(q.job),item=job?.items?.find(r=>r.id===q.itemId);
  if(!item||!visible(item)||item.private||job.concealed)return;
  const numbers=new Set((item.streams||[]).map(episodeOf).filter(Number.isFinite));
  if(!q.episode)return numbers.size>1?undefined:{...item,selectedNumber:[...numbers][0]};
  const source=item.streams?.find(s=>s.url===q.episode);
  if(!source||numbers.size>1&&!episodeOf(source))return;
  if(item.streams.some(s=>s.url===q.episode&&episodeOf(s)!==episodeOf(source)))return;
  const selected=selectEpisode(item,source),selectedNumber=episodeOf(source);
  if(source.type==='video')selected.url=source.url;
  else selected.streams.push(...item.streams.filter(s=>s.type==='video'&&episodeOf(s)===selectedNumber));
  return {...selected,selectedNumber};
 }
 async function lookup(q){
  const item=current(q),page=publicLink(item?.url,true),epoch=generation;
  if(!page)return []; // A disabled extension adds no controls.
  const direct=new Map();
  for(const s of [{type:'video',url:page},...item.streams||[]]){
   const url=s.type==='video'&&publicLink(s.url,true);
   if(!url||s.preview||/预告|试看|trailer|preview/i.test(s.name||''))continue;
   const ext=new URL(url).pathname.match(/\.(mp4|webm|mov|mkv|m4v)$/i);
   if(ext)direct.set(url,{url,quality:s.name||'原片',format:ext[1].toLowerCase(),service:'当前作品直链'});
  }
  const items=direct.size?[...direct.values()]:(await queries.ask('download',{url:page,episode:item.selectedNumber},q.priority===true)).items;
  if(epoch!==generation||publicLink(current(q)?.url,true)!==page)return [];
  return items.slice(0,24).map(row=>{
   const id=uuid();
   if(actions.size>=3000)actions.delete(actions.keys().next().value);
   actions.set(id,{...row,job:q.job,itemId:q.itemId,episode:q.episode,page,title:item.title||item.code,
    site:item.sources?.[0]?.name||item.site||new URL(page).hostname,private:!!item.private,until:Date.now()+180000});
   return {id,quality:row.quality,format:row.format,service:row.service};
  });
 }
 function addThumbnail(data){
  const key=uuid();
  if(thumbs.size>=1200)thumbs.delete(thumbs.keys().next().value);
  thumbs.set(key,data);
  return key;
 }
 function preview(bytes){
  if(!bytes?.length||bytes.length>8*1024*1024)throw Error('图片大小超出限制');
  const img=nativeImage.createFromBuffer(bytes);
  if(img.isEmpty())throw Error('无法读取图片');
  return img;
 }
 async function photo(q){
  const mode=q.mode,epoch=generation;
  if(!['image-search','text-search'].includes(mode))throw Error('请选择搜索方式');
  const text=String(q.text||'').trim().slice(0,200);
  let sample;
  if(mode==='image-search'){
   if(!(q.bytes instanceof Uint8Array)||q.bytes.length>5*1024*1024)throw Error('请选择有效图片');
   sample=preview(Buffer.from(q.bytes));
  }else if(!text)throw Error('请输入关键词');
  const input=sample?{image:sample.toJPEG(89),fingerprint:diffKey(sample).join('')}:{text};
  const remote=queries.ask(mode,input);
  const matches=[];
  const target=sample&&diffKey(sample);
  let localRows=[];
  try{requireOpen();localRows=local().concat(tasks.list().items.filter(x=>x.state==='done').map(r=>({
   title:r.title,site:'下载',cached:()=>tasks.cover(r.id)
  })));}catch{}
  let n=0;
  for(const row of localRows){
   if(++n%24===0)await new Promise(resolve=>setImmediate(resolve));
   if(generation!==epoch)break;
   try{
    const bytes=row.cached();if(!bytes)continue;
    let rank=0;
    if(target){
     const key=diffKey(preview(bytes));
     rank=target.reduce((s,v,i)=>s+Number(key[i]!==v),0);if(rank>17)continue;
    }else if(![row.title,row.author,...row.tags||[]].join(' ').toLowerCase().includes(text.toLowerCase()))continue;
    matches.push({rank,title:row.title,author:'本机影片库',site:row.site||'本机影片库',tags:row.tags||tagsOf([row.title]),local:bytes});
   }catch{}
  }
  const data=await remote;
  if(generation!==epoch)throw Error('服务状态已改变，请重新搜索');
  const results=[...data.items,...matches.sort((a,b)=>a.rank-b.rank).slice(0,60)];
  return {count:data.count,failed:data.failed,items:results.map(row=>{
   const id=addThumbnail(row.local||{remote:row.cover,proxyDomains:row.proxyDomains});
   return {id,category:row.category||'',title:row.title,author:row.author,license:row.license,credit:row.credit,sceneQuery:row.sceneQuery,tags:row.tags,actors:row.actors||[],url:row.url||'',cover:id,
    sources:[{name:row.site,url:row.url||''}],streams:[],magnets:[]};
  })};
 }
 async function image(req){
  try{
   const {pathname,searchParams}=new URL(req.url),id=pathname.slice(1);
   let bytes=searchParams.has('download')?tasks.cover(id):thumbs.get(id);
   if(bytes?.remote){
    const res=await request(bytes.remote,{proxyDomains:bytes.proxyDomains,signal:AbortSignal.any([req.signal,AbortSignal.timeout(10000)]),redirects:2});
    bytes=await take(res,5*1024*1024);
    if(!thumbs.has(id))throw Error();
   }else requireOpen();
   const img=preview(bytes);
   const data=(img.getSize().width>620?img.resize({width:620}):img).toJPEG(88);
   return new Response(data,{headers:{'Content-Type':'image/jpeg','Cache-Control':'private, no-store'}});
  }catch{return new Response(null,{status:404});}
 }
 async function run(q){
  if(!q||typeof q!=='object')throw Error('无效操作');
  switch(q.op){
   case 'lookup':return lookup(q);
   case 'photo':return photo(q);
   case 'tasks':return tasks.list();
   case 'prefs':case 'choose':case 'settings':return tasks.preferences(q);
   case 'folder':{
    if(q.id)return shell.showItemInFolder(tasks.file(q.id));
    await tasks.preferences(q);
    if(await shell.openPath(await tasks.folder()))throw Error('无法打开目录');return;
   }
   case 'link':return tasks.original(q.id);
   case 'play':selectFile(tasks.file(q.id));return;
   case 'start':{
    const pick=actions.get(q.id);
    if(!pick||publicLink(current(pick)?.url,true)!==pick.page)throw Error('卡片已失效，请重新查询');
    if(pick.until<Date.now()){
     const options=await lookup({...pick,priority:true});
     const next=options.find(x=>x.service===pick.service&&x.quality===pick.quality&&x.format===pick.format);
     if(!next)throw Error('原下载项已失效，请重新选择');
     return run({op:'start',id:next.id});
    }
    return tasks.start(pick,angles.get(pick.page)||0);
   }
   default:return packs.manage(q);
  }
 }
 return {run,image,reset,stop(){reset();tasks.stop();},rotate(item,angle){
   const page=publicLink(item?.url,true);if(page&&[0,90,180,270].includes(angle))angles.set(page,angle);
 }};
}
module.exports={createTools,diffKey};
