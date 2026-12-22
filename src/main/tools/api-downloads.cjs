'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {promisify}=require('node:util');
const exec=promisify(require('node:child_process').execFile);
const {pipeline}=require('node:stream/promises');
const {Transform}=require('node:stream');
const {vault}=require('./api-packs.cjs');
const {publicLink,transport}=require('./api-network.cjs');
const uuid=crypto.randomUUID;
const fail=(ok,why)=>{if(!ok)throw Error(why);};
const degrees=a=>[0,90,180,270].includes(a)?a:0;
const clean=s=>String(s||'').normalize('NFC').replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]/gu,' ').trim().slice(0,85).replace(/[. ]+$/,'').replace(/^(aux|com\d|lpt\d|nul|prn|con)(\.|$)/i,'_$&')||'影片';
const localInputs=['-protocol_whitelist','file,pipe','-format_whitelist','mov,matroska,webm,avi,flv,mpeg,mpegts'];
async function mediaInfo(file,binary,signal){
 const {stdout}=await exec(binary('ffprobe'),['-v','error',...localInputs,'-show_entries','format=duration:stream=codec_type,width,height:stream_side_data=rotation','-of','json',file],{windowsHide:true,timeout:30000,signal});
 const doc=JSON.parse(stdout),video=doc.streams.find(s=>s.codec_type==='video');
 fail(video&&doc.streams.some(s=>s.codec_type==='audio')&&Number(doc.format.duration)>0,'不是完整的音视频文件');
 const rotation=Number(video.side_data_list?.find(x=>x.rotation!=null)?.rotation||0);
 const swap=Math.abs(rotation)%180===90;
 return {width:swap?video.height:video.width,height:swap?video.width:video.height,rotation,duration:Number(doc.format.duration)};
}
async function turn(file,target,angle,binary,signal){
 const filter={90:'transpose=clock',180:'hflip,vflip',270:'transpose=cclock'}[angle];
 fail(filter,'旋转角度无效');
 // FFmpeg applies the source display matrix first. Only the additional user rotation is encoded.
 await exec(binary('ffmpeg'),['-nostdin','-n','-v','error',...localInputs,'-i',file,'-map','0:v:0','-map','0:a:0','-map_metadata','-1',
 '-vf',filter+',pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-threads','2','-preset','veryfast','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart',target],{windowsHide:true,signal});
}
async function still(file,binary,signal){
 const {stdout}=await exec(binary('ffmpeg'),['-nostdin','-v','error',...localInputs,'-i',file,'-frames:v','1','-vf','scale=480:-2','-f','image2pipe','-vcodec','mjpeg','pipe:1'],{encoding:'buffer',timeout:25000,windowsHide:true,signal,maxBuffer:1024*1024});
 return stdout;
}
function downloads({dir,defaultDir,binary,choose,requireOpen,request=transport,seal,unseal,visible=()=>true}){
 const db=vault(dir,'downloads',{entries:[],settings:{folder:'',keepOriginal:false,mode:'cards',sort:'started',asc:false}});
 let state;
 const queue=[],active=new Map(),closed=()=>new Error('任务已中断');
 function init(){
  if(state)return;
  state=db.read();
  for(const row of state.entries)if(['waiting','running','rotating'].includes(row.state)){
    row.state='failed';row.error='上次下载中断，请从原卡片重新下载';
  }
 }
 const settings=()=>({...state.settings,folder:state.settings.folder||defaultDir});
 const store=()=>db.save(state);
 async function folder(name){
  fail(path.isAbsolute(name)&&!/^[/\\]{2}/.test(name),'请选择本机下载目录');
  await fs.promises.mkdir(name,{recursive:true});
  fail((await fs.promises.lstat(name)).isDirectory(),'请选择有效文件夹');
  return fs.promises.realpath(name);
 }
 async function preferences(q){
  init();
  if(q.op==='choose'){
    const target=await choose(settings().folder);if(!target)return settings();
    const resolved=await folder(target);
    await fs.promises.access(resolved,fs.constants.W_OK);state.settings.folder=resolved;
  }else if(q.op==='prefs'){
    if(typeof q.keepOriginal==='boolean')state.settings.keepOriginal=q.keepOriginal;
    if(['cards','list'].includes(q.mode))state.settings.mode=q.mode;
    if(['started','finished','title','total','site','progress'].includes(q.sort))state.settings.sort=q.sort;
    if(typeof q.asc==='boolean')state.settings.asc=q.asc;
  }else return settings();
  store();return settings();
 }
 const safeLink=u=>publicLink(u,true)||publicLink(u)?.split('?')[0]||'';
 async function start(choice,angle){
  init();requireOpen();
  fail(!state.entries.some(x=>x.source===choice.page&&['waiting','running','rotating'].includes(x.state)),'该影片正在下载');
  fail(queue.length<30,'下载队列已满');
  const folderPath=await folder(settings().folder);
  requireOpen();
  fail(!state.entries.some(x=>x.source===choice.page&&['waiting','running','rotating'].includes(x.state)),'该影片正在下载');
  const id=uuid(),title=clean(choice.title),original=publicLink(choice.url);
  fail(original&&['mp4','webm','mov','mkv','m4v'].includes(choice.format),'此下载链接无效');
  const record={id,title,site:choice.site,source:choice.page,service:choice.service,quality:choice.quality,private:!!choice.private,
   original:safeLink(original),angle:settings().keepOriginal?0:degrees(angle),format:choice.format,started:Date.now(),
   state:'waiting',received:0,total:0,speed:0,progress:0};
  if(record.original!==original&&seal)record.sealed=seal(original);
  state.entries.unshift(record);store();queue.push({record,folderPath,original,proxyDomains:choice.proxyDomains,audioUrl:choice.audioUrl,referer:choice.referer,headers:choice.headers});pump();return id;
 }
 async function fetchFile(job,signal){
  const {record:r,original,folderPath}=job;
  const part=path.join(folderPath,'.'+r.id+'.part'),converted=part+'.mp4';
  let temp=part;
  try{
   r.state='running';
   async function fetchTrack(url,target){
   const before=r.received;
   const res=await request(url,{signal,redirects:3,headers:job.headers||(job.referer?{referer:job.referer}:{}),proxyDomains:job.proxyDomains});
   const size=Number(res.headers?.['content-length']||0),cap=32*1024**3;
   if(size>cap||/text|html|json|mpegurl/i.test(res.headers?.['content-type']||'')){
    res.destroy();throw Error('下载服务未返回完整视频');
   }
   r.total+=size||0;let at=Date.now(),prev=before;
   const progress=new Transform({transform(chunk,encoding,next){
    r.received+=chunk.length;
    if(r.received>cap)return next(Error('文件过大'));
    const now=Date.now();
    if(now-at>=300){r.speed=Math.round((r.received-prev)*1000/(now-at));at=now;prev=r.received;}
    r.progress=size?Math.min(99,(before?70:0)+Math.floor((job.audioUrl?(before?30:70):100)*(r.received-before)/size)):0;next(null,chunk);
   }});
   await pipeline(res,progress,fs.createWriteStream(target,{flags:'wx',mode:0o600}),{signal});
   fail(r.received>before&&(!size||size===r.received-before),'文件下载不完整');
   }
   if(job.audioUrl){
    await fetchTrack(original,part+'.v');
    await fetchTrack(job.audioUrl,part+'.a');
    await exec(binary('ffmpeg'),['-nostdin','-n','-v','error',...localInputs,'-i',part+'.v',...localInputs,'-i',part+'.a','-map','0:v:0','-map','1:a:0','-map_metadata','-1','-c','copy','-movflags','+faststart','-f','mp4',part],{signal,timeout:120000,windowsHide:true});
   }else await fetchTrack(original,part);
   const info=await mediaInfo(part,binary,signal);
   r.state='rotating';r.speed=0;
   if(r.angle){
    try{
     await turn(part,converted,r.angle,binary,signal);
     const checked=await mediaInfo(converted,binary,signal);
     fail(Math.abs(info.duration-checked.duration)<2,'时长异常');temp=converted;r.format='mp4';
    }catch{signal.throwIfAborted();r.warning='转向失败，已保存原片';r.angle=0;}
   }
   const preview=await still(temp,binary,signal).catch(()=>null);
   if(preview?.length){const cache=path.join(dir,'tools-v1','covers');fs.mkdirSync(cache,{recursive:true});fs.writeFileSync(path.join(cache,r.id+'.jpg'),preview,{flag:'wx',mode:0o600});}
   signal.throwIfAborted();
   for(let i=0;i<999;i++){
    const target=path.join(folderPath,r.title+(r.angle?'_转正':'')+(i?' ('+i+')':'')+'.'+r.format);
    try{fs.linkSync(temp,target);r.file=target;break;}
    catch(e){if(e.code==='EEXIST')continue;
     if(!['EXDEV','ENOSYS','ENOTSUP','EPERM','EINVAL'].includes(e.code))throw e;
     try{await fs.promises.copyFile(temp,target,fs.constants.COPYFILE_EXCL);r.file=target;break;}catch(err){if(err.code!=='EEXIST')throw err;}
    }
   }
   fail(r.file,'文件已存在');
   r.total=r.received=fs.statSync(r.file).size;r.progress=100;r.finished=Date.now();r.state='done';
  }catch(e){r.state='failed';r.error=signal.aborted?'下载中断':/完整|过大/.test(e.message)&&e.message.length<40?e.message:'下载或媒体校验失败，请检查链接与保存目录';}
  finally{for(const f of [part,converted,part+'.a',part+'.v'])try{fs.unlinkSync(f);}catch{}}
 }
 function pump(){
  while(queue.length&&active.size<2){
   const job=queue.shift(),c=new AbortController();active.set(job,c);
   fetchFile(job,c.signal).finally(()=>{active.delete(job);try{store();}catch{}pump();});
  }
 }
 function list(){
  init();requireOpen();
  return {settings:settings(),items:state.entries.filter(visible).map(({sealed,...r})=>r)};
 }
 function get(id){
  init();requireOpen();const row=state.entries.find(r=>r.id===id&&visible(r));
  fail(row,'任务不存在');return row;
 }
 function file(id){
  const row=get(id);fail(row.state==='done'&&row.file&&/\.(mp4|mkv|mov|webm|m4v)$/i.test(row.file)&&fs.lstatSync(row.file,{throwIfNoEntry:false})?.isFile(),'文件已移动或删除');return row.file;
 }
 function cover(id){
  const r=get(id);if(!/^[a-f0-9-]{36}$/.test(r.id))return;
  try{return fs.readFileSync(path.join(dir,'tools-v1','covers',r.id+'.jpg'));}catch{}
 }
 function original(id){const r=get(id);if(!r.sealed)return r.original;return unseal(r.sealed);}
 return {start,list,preferences,file,cover,original,folder:()=>folder(settings().folder),
  idle:()=>!active.size&&!queue.length,stop(){queue.length=0;for(const c of active.values())c.abort(closed());}};
}
module.exports={downloads,mediaInfo,turn,still};
