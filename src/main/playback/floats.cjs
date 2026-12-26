'use strict';
const os=require('node:os');
const {preferSitePlayer}=require('./stream-source.cjs');
const {createPlayer}=require('./player.cjs');
const {sourcesFor,showSources,theaterSources,planQuality,randomQueue,randomPosition,qualities,
  sourceAttempts,matchWithRetries}=require('./watch.cjs');
function cpu(){
  const totals={idle:0,total:0};
  for(const core of os.cpus()){
    totals.idle+=core.times.idle;
    totals.total+=Object.values(core.times).reduce((x,y)=>x+y,0);
  }
  return totals;
}
// Only consider an alternate published line for the exact same work and
// part. Don't infer anything from generic detail addresses or query strings.
function samePartMirror(a,b){
  const parts=u=>!u.search&&!u.hash&&u.pathname.match(/^(.*\/(?:vodplay|vplay|watch|play)\/)(\d+)[_-](\d+)[_-](\d+)(\.html?)?$/i);
  if(!a.page||!b.page||!a.uri||!b.uri)return false;
  const left=new URL(a.uri),right=new URL(b.uri);
  if(left.origin!==right.origin)return false;
  const x=parts(left),y=parts(right);
  return !!(x&&y&&x[1]===y[1]&&x[2]===y[2]&&+x[3]!==+y[3]&&x[4]===y[4]&&+x[4]>0&&x[5]===y[5]&&
    (a.episode==null||a.episode===Number(x[4]))&&(b.episode==null||b.episode===Number(y[4])));
}
function createFloats({emit,prefs,playerOptions,webScreens,hidden=false,random=Math.random,makePlayer=createPlayer}){
  const windows=new Map(),queue=new Set(),starting=new Set();
  // Master mute only gates output. Keep each screen's own audio route intact.
  let stageMuted=false;
  let soundRoute=null;
  let serial=0,previous=cpu(),load=0,shuttingDown=false;
  // Reserving a window is cheap. Creating its webContents, probing a torrent
  // and launching decoders are admitted separately, in small waves.
  const capacity=Math.min(100,Math.max(10,Math.floor(os.totalmem()/(256*1024**2))));
  let primary=null,memory=0,network,lastMetrics=0,round=0,draining=false,pressure=0;
  let focusId=null,focusPending=false,focusSetting;
  let suppliedCpu=false,suppliedMemory=false,suspended=false;
  let jumpTimer,jumpPeriod=0;
  function cancelJump(f){
    clearTimeout(f.jump);
    f.jump=null;
  }
  function eligible(f){
    return !shuttingDown&&!f.closed&&!f.idle&&f.ready&&!f.paused&&!f.grabbing&&!f.jump&&f.result?.seekable;
  }
  function jump(automatic){
    const pool=[...windows.values()].filter(eligible);
    if(!pool.length)return 0;
    const count=Math.max(1,Math.round(pool.length*(prefs.get().jumpPercent??33)/100));
    for(let i=0;i<count;i++){
      const [f]=pool.splice(Math.floor(random()*pool.length),1);
      const seq=f.seq;
      const seek=()=>{
        f.jump=null;
        if(f.seq===seq&&eligible(f))play(f,randomPosition(f.result.duration,f.position,random));
      };
      // Space out decoder restarts. Closing, pausing, or manually seeking a
      // selected screen before its turn must take priority over this action.
      if(!i)seek();
      else {
        f.automaticJump=automatic;
        f.jump=setTimeout(seek,i*240);
        f.jump.unref();
      }
    }
    return count;
  }
  function inform(){
    const config=prefs.get();
    const period=!shuttingDown&&windows.size&&config.jumpEnabled ? config.jumpMinutes*60000 : 0;
    if(period!==jumpPeriod){
      clearInterval(jumpTimer);
      for(const f of windows.values())if(f.automaticJump)cancelJump(f);
      jumpPeriod=period;
      if(period)jumpTimer=setInterval(()=>jump(true),period).unref();
    }
    emit('floating',{count:windows.size,limit:config.limit});
  }
  function send(f,event,data){
    if(!f.closed)emit('screen',{id:f.id,event,data});
  }
  const adaptive=f=>!f.manual;
  function qualityOf(f,total){
    if(f.manual)return f.quality;
    const count=total??[...windows.values()].filter(w=>!w.paused&&(!w.idle||w===f)).length;
    return planQuality(prefs.get(),Math.max(1,count),load,
      {...f.health,primary:f.id===primary,focused:focusId!==null,memory,network});
  }
  // Keep secondary guest players out of unbounded site "auto", including
  // after a projection closes. Never remount a page to force an option.
  const webTarget=(f,count)=>Math.min(+qualityOf(f,count),f.id===focusId?1080:480);
  function updateGuests(prev,changed){
    const total=[...windows.values()].filter(f=>!f.paused&&!f.idle).length;
    for(const f of windows.values()){
      if(!f.web||f.closed||f.paused||f.idle)continue;
      const target=webTarget(f,total);
      if(f.webHeight===target){f.nextHeight=null;continue;}
      // Require two matching readings before changing for a noisy CPU or
      // bandwidth estimate. Explicit entry and exit take precedence.
      if(!(changed&&(f.id===prev||f.id===focusId))&&f.nextHeight!==target){
        f.nextHeight=target;continue;
      }
      f.nextHeight=null;f.webHeight=target;
      webScreens.action({id:f.id,seq:f.seq,cmd:'theaterQuality',value:target});
    }
  }
  const resolveSources=(f,item=f.item)=>{
    const resolve=!webScreens||f.bag?sourcesFor:webScreens.theater?theaterSources:showSources;
    return resolve(item,qualityOf(f),playerOptions?.installed);
  };
  const theater=f=>webScreens?.theater&&!f.bag;
  const hasOriginal=f=>!!f.sources.at(-1)?.originalPage;
  const regularCount=f=>f.sources.length-Number(hasOriginal(f)&&f.sources.length>1);
  // Close the old gates first, then open the requested outputs. The selected
  // screen is independent of per-window opt-outs and the master mute.
  function setSound(f,enabled,fromSite=false){
    if(f.muted===!enabled)return;
    f.muted=!enabled;
    if(f.web){
      const muted=f.muted||!!f.wallMuted;
      webScreens.action({id:f.id,seq:f.seq,cmd:'mute',value:muted,fromSite:fromSite||!!f.guestSound});
      if(!muted&&!stageMuted&&f.ready&&f.audioReady)f.guestSound=true;
    }
    send(f,'mute',f.muted);
  }
  function startGuestSound(f){
    if(!soundRoute||!f.web||!f.ready||!f.audioReady||f.guestSound||f.muted||f.wallMuted||stageMuted)return;
    f.guestSound=true;
    webScreens.action({id:f.id,seq:f.seq,cmd:'mute',value:false});
  }
  function routeSound(value){
    if(!windows.size||!['all','one','locked'].includes(value?.kind))return;
    const id=windows.has(value.id)?value.id:null;
    soundRoute={kind:value.kind,id};
    const wanted=f=>!f.quiet&&(value.kind==='all'||f.id===id);
    for(const f of windows.values())if(!wanted(f))setSound(f,false);
    for(const f of windows.values())if(wanted(f))setSound(f,true);
  }
  function audio(f,enabled,fromSite=false){
    if(stageMuted||soundRoute?.kind==='locked'&&soundRoute.id!==f.id||fromSite&&f.quiet)return;
    if(soundRoute){
      f.quiet=!enabled;
      if(enabled&&soundRoute.kind==='one')soundRoute.id=f.id;
    }
    if(enabled&&soundRoute?.kind!=='all')for(const other of windows.values())if(other!==f)setSound(other,false,fromSite);
    if(enabled&&!fromSite)f.guestSound=false;
    setSound(f,enabled,fromSite);
    if(soundRoute)send(f,'soundPreference',!enabled);
  }
  function info(f){
    const web=f.sources[f.index]?.page;
    send(f,'info',{rotationKey:f.item.url,title:f.item.title,index:f.original?1:f.index+1,count:f.inspect?f.sources.length:regularCount(f),
      canOriginal:hasOriginal(f)&&!f.original,original:!!f.original,originalMagnet:!!f.originalMagnet,
      quality:f.quality,effective:web?null:f.effective,shuffle:!!f.bag,queueIndex:f.bag?.index,muted:f.muted,available:f.bag?.count,
      primary:f.id===primary,adaptive:!web&&adaptive(f),queued:queue.has(f),queue:f.queueNote||'',
      name:f.sources[f.index]?.name,kind:!f.sources.length?'待匹配':web?'网页':f.sources[f.index].online?'在线':'磁力'});
  }
  function report(f,s){
    if(f.closed||f.idle||f.web||s.url&&s.url!==f.result?.url)return;
    if(s.error){failed(f,f.seq,s.message);return;}
    if(!f.result)send(f,'loading',f.attempt>1&&s.message
      ? '第 '+f.attempt+' 次尝试 · '+s.message:s.message);
  }
  function clear(f){
    queue.delete(f);starting.delete(f);clearTimeout(f.releaseTimer);f.queueNote='';
    if(f.web){webScreens.close(f.id);f.web=false;}
    cancelJump(f);
    clearTimeout(f.delay);clearTimeout(f.deadline);
  }
  function recovery(f){
    const current=f.sources[f.index],next=f.sources[f.index+1];
    if(!theater(f))return next&&current.episode===next.episode?{index:f.index+1}:null;
    if(f.original||f.inspect||f.mirrored)return null;
    const limit=sourceAttempts(prefs.get());
    // If a direct transport cannot serve this media, first isolate the
    // site's own player in the same window. Keep explicit original-page
    // viewing as a separate action. Never cross episode boundaries.
    const lastPage=()=>{
      if(!hasOriginal(f))return null;
      const index=f.sources.length-1;
      if(index===f.index||f.sources[index].episode!==current.episode)return null;
      // Even a final fallback can have an official embed or a late player.
      // Reserve raw page mode for the explicit original-page command.
      // A fallback can re-embed the very player just tried standalone.
      // Keep that exact job-owned page private to the theater. No manual
      // selection, alternate episode, or untried address is eligible.
      const returnedPlayer=current.page&&!current.originalPage&&!f.manualPage&&!f.item.accessNote&&
        !f.item.episodeSelected&&f.job!=='local-file'?current.uri:null;
      return {index,inspect:true,attempt:f.attempt,returnedPlayer};
    };
    if(f.attempt>=limit)return lastPage();
    const count=regularCount(f);
    // Stay within the current episode. After a failed swarm, prefer a
    // different transport over waiting on another copy of the same DHT.
    const choices=[];
    for(let offset=1;offset<=count;offset++){
      const i=(f.index+offset)%count;
      if(current.page&&f.sources[i].uri===current.uri)continue;
      if(f.sources[i].episode===current.episode&&!f.rejected.has(f.sources[i].uri))choices.push(i);
    }
    if(!choices.length)return lastPage();
    let index=choices[0];
    if(current.online&&f.rejected.has(current.uri)){
      index=choices.find(i=>f.sources[i].page)??index;
      if(!f.sources[index].page&&hasOriginal(f)&&!f.sources[index].online)return lastPage();
    }
    if(!current.online&&!current.page)
      index=choices.find(i=>f.sources[i].online||f.sources[i].page)??index;
    return {index,attempt:f.attempt+1,limit};
  }
  function failed(f,seq,message,code){
    if(f.closed||seq!==f.seq||f.idle)return;
    if(f.sources[f.index]?.online&&preferSitePlayer(code))
      f.rejected.add(f.sources[f.index].uri);
    const plan=recovery(f);
    ++f.seq;clear(f);f.idle=true;
    f.player.stop().catch(()=>{});
    send(f,'reset');
    drain();
    if(plan){
      const action=plan.inspect?'识别原站播放器':plan.index===f.index?'重试':'换源';
      const count=plan.limit?'（'+plan.attempt+'/'+plan.limit+'）':'';
      send(f,'loading','当前片源不可用，正在'+action+count+'…');
      f.delay=setTimeout(()=>{
        f.index=plan.index;
        play(f,f.result?f.position:f.requestedStart,message||'当前片源不可用',plan);
      },300);
      return;
    }
    if(f.bag){
      f.bag.fail();
      if(f.bag.count){
        send(f,'loading','本片不可用，正在换一部…');
        f.delay=setTimeout(()=>next(f),750);return;
      }
      f.waiting=!f.complete;
      if(f.waiting){send(f,'loading','等待其他影片…');return;}
    }
    const source=f.sources[f.index];
    const note=theater(f)&&!source.online&&!source.page&&!hasOriginal(f)
      ? '。未识别到可播放的原页，可换磁链或用系统客户端打开':'';
    send(f,'failed',f.bag?'这批片源均暂不可用，可重试或调整范围':String(message||'播放失败')+note);
  }
  function release(f){
    clearTimeout(f.releaseTimer);
    if(starting.delete(f))drain();
  }
  const full=()=>load>=.94||memory>=.93;
  function drain(){
    if(draining||shuttingDown||!queue.size)return;
    draining=true;
    try{
      let live=[...windows.values()].filter(f=>!queue.has(f)&&!f.idle).length;
      const batch=load>.84||memory>.86?1:load>.7||memory>.8?2:4;
      const ordered=[...queue].sort((a,b)=>Number(b.id===primary)-Number(a.id===primary));
      for(const f of ordered){
        const reason=f.paused?'已暂停，等待继续':
          live>=capacity||full()&&live>0&&f.id!==primary?'负载较高，等待可用播放位':
          starting.size>=(live>=4&&f.id!==primary&&f.requestedStart===undefined?Math.min(2,batch):batch)?'正分批启动，等待播放':'';
        if(reason){
          if(f.queueNote!==reason){
            f.queueNote=reason;info(f);send(f,'loading',reason);
          }
          continue;
        }
        queue.delete(f);starting.add(f);live++;f.queueNote='';
        launch(f);
      }
    }finally{draining=false;}
  }
  function play(f,start,fallback,plan){
    if(f.closed)return;
    const hadSession=!f.web&&!f.idle&&!queue.has(f);
    clear(f);
    ++f.seq;
    f.idle=false;f.ready=false;f.result=null;f.waiting=false;f.paused=false;
    if(!plan||plan.original||plan.manualPage)f.rejected.clear();
    f.mirrored=!!plan?.mirror;
    f.returnedPlayer=plan?.inspect?plan.returnedPlayer:null;
    f.manualPage=!!plan?.manualPage;
    f.original=!!plan?.original;f.inspect=!!plan?.inspect;f.attempt=plan?.attempt||1;
    f.originalMagnet=(f.original||f.inspect)&&f.sources[f.index].magnetDetail
      ? f.sources.find(s=>!s.page&&!s.online):null;
    f.requestedStart=start;f.position=start??0;f.samples=0;f.positioned=false;f.fallback=fallback;
    send(f,'reset');
    const switchingToPage=hadSession&&f.sources[f.index]?.page;
    if(switchingToPage)f.player.stop().catch(()=>{});
    queue.add(f);drain();
    if(hadSession&&!switchingToPage&&queue.has(f))f.player.stop().catch(()=>{});
  }
  async function launch(f){
    const seq=f.seq,start=f.requestedStart;
    f.effective=qualityOf(f);
    info(f);send(f,'loading',f.inspect?'正在识别原站播放器…':f.attempt>1?'正在连接片源（'+f.attempt+'/'+sourceAttempts(prefs.get())+'）…':'正在连接片源…');
    const source=f.sources[f.index];
    if(source.page){
      f.web=true;f.guestSound=false;f.webHeight=webTarget(f);f.nextHeight=null;
      // Route only to a listed page for this very work and part. A play shortcut
      // can omit the episode label, so compare the published route as well.
      const mirror=theater(f)&&!f.original&&!f.inspect&&!f.manualPage&&!f.mirrored&&
        !f.item.accessNote&&!f.item.episodeSelected&&f.job!=='local-file'&&
        f.attempt<sourceAttempts(prefs.get())?
        f.sources.findIndex(s=>samePartMirror(source,s)&&!f.rejected.has(s.uri)):-1;
      // Autoplay can precede the original player being mounted. Wait for
      // both signals before lifting its initial media-element mute.
      f.audioReady=f.original||!webScreens.theater;
      try{
        const data=webScreens.open({id:f.id,seq,uri:source.uri,muted:f.muted||!!f.wallMuted,stageMuted,paused:f.paused,
          personal:f.personal,local:f.job==='local-file',focusQuality:f.webHeight,
          hasMirror:mirror>=0,returnedPlayer:f.returnedPlayer,
          original:f.original,onSurface:f.original?undefined:status=>{
            if(f.closed||f.seq!==seq||!f.web)return;
            if(status.state==='startupFailed'){
              if(mirror<0||f.paused||f.ready&&!status.nested||f.position>0||f.attempt>=sourceAttempts(prefs.get()))return;
              f.index=mirror;
              play(f,undefined,status.message,{attempt:f.attempt+1,mirror:true});
              return;
            }
            if(status.state==='missing'&&!status.interacted&&!f.paused&&!source.originalPage&&recovery(f)){
              failed(f,seq,status.message);
              return;
            }
            if(status.state==='player'){f.audioReady=true;startGuestSound(f);}
            send(f,'webStatus',{...status,seq});
          },
          onSiteControl:action=>{
            if(f.closed||f.seq!==seq||!f.web||f.wallMuted)return;
            // Hand audio routing to the clicked site without changing the site's own volume.
            if(action==='activate'&&f.muted)audio(f,true,true);
            if(action==='resume'){f.paused=false;send(f,'webResumed',seq);}
          }});
        f.releaseTimer=setTimeout(()=>release(f),1200).unref();
        send(f,'web',{...data,seq,reason:f.fallback,original:f.original,wallMuted:!!f.wallMuted});
      }catch(err){failed(f,seq,err.message);}
      return;
    }
    // The player bounds discovery, metadata and index reads separately. A
    // single deadline starting here used to discard slow but working swarms.
    if(source.online)f.deadline=setTimeout(()=>failed(f,seq,'连接超时，可尝试其他片源'),22000);
    try{
      const item=f.item;
      const result=await f.player.play({uri:source.uri,online:source.online,start,quality:f.effective,
        economy:f.id!==primary&&(windows.size>=3||load>.72),
        randomStart:start===undefined&&prefs.get().randomStart===true,
        siteUrls:[item.url,...(item.sources||[]).map(s=>s.url)].filter(Boolean)});
      if(seq!==f.seq||f.closed)return;
      f.result=result;f.position=result.start;
      if(!source.online&&!f.paused)f.deadline=setTimeout(()=>failed(f,seq,'首帧缓冲超时，可尝试其他片源'),45000);
      f.releaseTimer=setTimeout(()=>release(f),2500).unref();
      send(f,'video',{url:result.url,start:result.start,duration:result.seekable?result.duration:0,seq});
    }catch(err){failed(f,seq,err.message,err.code);}
  }
  function next(f){
    if(f.closed||!f.bag)return;
    const item=f.bag.pick();
    if(!item)return;
    f.item=item;f.index=0;f.sources=sourcesFor(item,qualityOf(f));play(f);
  }
  function feed(id,items,complete){
    for(const f of windows.values())if(f.job===id&&f.bag){
      f.bag.add(items);f.complete=complete;
      if(f.waiting&&f.bag.count)next(f);
      else if(f.waiting&&complete){f.waiting=false;send(f,'failed','未找到其他可播放的影片');}
      else if(f.sources)info(f);
    }
  }
  function dispose(f){
    if(f.closed)return f.stopped;
    f.closed=true;++f.seq;clear(f);
    windows.delete(f.id);
    if(!windows.size){stageMuted=false;soundRoute=null;}
    f.lookup?.abort();
    emit('screen',{id:f.id,event:'close'});
    f.stopped=f.player.stop().catch(()=>{});inform();
    if(primary===f.id)primary=null;
    if(focusId===f.id){focusId=null;focusPending=false;}
    drain();
    return f.stopped;
  }
  async function open({job,item,personal=false,items,complete=true,lookup,keepOpen=false,backup,quickOverflow=false}){
    if(shuttingDown||(!quickOverflow&&windows.size>=prefs.get().limit))throw Error('已达到放映上限，可关闭小窗或在网速配置中应用测速方案');
    const bag=items?randomQueue(random):null;
    if(bag){bag.add(items);item=bag.pick();}
    if(!item)throw Error('还没有可自动播放的片源');
    const f={id:++serial,job,item,personal,bag,complete,seq:0,index:0,quality:prefs.get().quality,
      muted:soundRoute?.kind==='all'?false:windows.size>0||hidden,closed:false,idle:true,position:0,rejected:new Set()};
    const cacheMiB=Math.max(32,Math.min(192,Math.floor(3072/prefs.get().limit)));
    f.player=makePlayer({random,...playerOptions,cacheBytes:cacheMiB*1024**2,onStatus:s=>report(f,s)});
    windows.set(f.id,f);inform();
    send(f,'create',{title:item.title,personal:f.personal});
    return connect(f,lookup,keepOpen,backup);
  }
  async function connect(f,lookup,keepOpen,backup){
    if(f.closed||f.lookup)return;
    try{
      f.sources=resolveSources(f);
      if(theater(f)&&backup?.length)f.sources.splice(regularCount(f),0,...backup);
      f.effective=qualityOf(f);info(f);
      if(!f.sources.length&&lookup){
        f.lookup=new AbortController();
        const {signal}=f.lookup;
        await matchWithRetries(prefs.get(),signal,async(n,limit)=>{
          send(f,'loading','正在网站库匹配同名片源（'+n+'/'+limit+'）…');
          const match=await lookup(signal);
          if(!match||signal.aborted)return;
          const sources=resolveSources(f,match);
          if(!sources.length)return;
          f.item=match;f.sources=sources;
          return true;
        });
        if(f.closed)return;
      }
      if(!f.sources.length)throw Error('未匹配到可播放的同名片源，可查看卡片左下角的资源信息');
      f.retryLookup=null;
      play(f);
    }catch(e){
      if(f.closed)return;
      // Only the explicitly selected card owns a persistent slot. Disposing
      // it here would also end the tour and close all its companions.
      if(!keepOpen){await dispose(f);throw e;}
      f.retryLookup=lookup;
      send(f,'failed',e?.message||'片源匹配失败，请重试');
    }finally{f.lookup=null;}
  }
  function replace(id,item){
    const f=windows.get(id);
    if(!item||!f||f.closed||f.bag)return;
    if(f.item!==item){
      f.item=item;f.index=0;f.sources=resolveSources(f);
    }
    play(f,0);
  }
  function command({id,cmd,value,seq,canResume}){
    if(cmd==='soundRoute')return routeSound(value);
    if(cmd==='stageMute'&&typeof value==='boolean'&&windows.size){
      stageMuted=value;
      for(const f of windows.values())if(f.web){
        webScreens.action({id:f.id,seq:f.seq,cmd,value});
        if(!stageMuted)startGuestSound(f);
      }
      return;
    }
    const f=windows.get(id);
    if(!f||f.closed)return;
    if(cmd==='close')return void dispose(f);
    if(cmd==='mute')return audio(f,f.muted);
    if(cmd==='listen')return audio(f,true);
    if(seq!=null&&f.seq!==seq)return;
    if(!f.sources?.length){
      if(cmd==='retry')return connect(f,f.retryLookup,true);
      return;
    }
    switch(cmd){
      case 'cancelFrames':
        if(f.web)webScreens.action({id,seq:f.seq,cmd});
        else f.player.cancelFrames();
        break;
      case 'wallMute':
        f.wallMuted=!!value;
        if(f.web)webScreens.action({id,seq:f.seq,cmd:'mute',value:f.muted||f.wallMuted,fromSite:true});
        if(!f.wallMuted)startGuestSound(f);
        break;
      case 'playing':
        clearTimeout(f.deadline);
        if(!f.ready&&f.web&&soundRoute)send(f,'guestPlaying',f.seq);
        f.ready=true;startGuestSound(f);release(f);break;
      case 'pause':
        f.paused=!!value;
        if(f.paused){cancelJump(f);if(f.result)clearTimeout(f.deadline);}
        if(queue.has(f)){drain();break;}
        if(f.web)webScreens.action({id,seq:f.seq,cmd:'pause',value:f.paused,canResume:canResume===true});
        else {
          f.player.pause(f.paused);
          if(!f.paused&&focusPending&&f.id===focusId)promoteFocus(f);
        }
        break;
      case 'position':
        if(Number.isFinite(value)&&value>=0){
          f.position=value;f.positioned=true;
          if(focusPending&&f.id===focusId)promoteFocus(f);
        }
        break;
      case 'seek':
        if(f.web)webScreens.action({id,seq:f.seq,cmd:'seek',value});
        else if(f.result?.seekable&&Number.isFinite(value)&&value>=0&&value<=f.result.duration)play(f,value);
        break;
      case 'replayShot':{
        const item=f.bag?.select(value?.queueIndex);
        if(!item)break;
        if(item!==f.item){
          f.item=item;f.index=0;f.sources=resolveSources(f);
        }
        play(f,Number.isFinite(value.at)&&value.at>=0?value.at:0);
        break;
      }
      case 'webError':
        if(f.web&&seq===f.seq&&recovery(f))failed(f,seq,'站点播放器加载失败');
        break;
      case 'error':failed(f,f.seq,'无法解码或片源中断');break;
      case 'ended':
        if(f.web||f.idle||!f.ready&&!f.bag)break;
        if(f.bag)next(f);
        else {f.idle=true;f.position=0;clear(f);f.player.stop().catch(()=>{});send(f,'failed','播放结束');drain();}
        break;
      case 'retry':f.bag?.retry();f.index=0;play(f,f.position);break;
      case 'original':
        if(hasOriginal(f)&&!f.original){
          f.index=f.sources.length-1;
          play(f,f.position,undefined,{original:true});
        }
        break;
      case 'source':f.index=f.original||f.inspect?0:(f.index+1)%regularCount(f);play(f,f.position,undefined,{manualPage:true});break;
      case 'next':next(f);break;
      case 'quality':
        if(!qualities.includes(value)||f.sources[f.index]?.page)break;
        f.manual=value!=='auto';f.quality=value;
        if(!queue.has(f)&&qualityOf(f)!==f.effective)play(f,f.position);else info(f);
        break;
    }
  }
  let grabbing=0;
  async function capture({id,seq,seconds,motion=false,batch=1,randomize=false}){
    const f=windows.get(id);
    if(f?.web&&!f.closed&&seq===f.seq)return webScreens.preview({id,seq,randomize:randomize===true});
    if(!f||f.seq!==seq||!f.result||f.closed||!Number.isFinite(seconds)||seconds<0||seconds>=f.result.duration)
      throw Error('画面已切换或片源不可定位');
    if(grabbing>=4||f.grabbing)throw Error('正在截取其他画面');
    grabbing++;f.grabbing=true;
    try{
      const frame=await f.player.frame(seconds,motion===true,batch);
      if(f.seq!==seq||f.closed)throw Error('画面已切换');
      return frame;
    }finally{grabbing--;f.grabbing=false;}
  }
  // Some cards carry one file per rendition. Reopening the 360p file at a
  // higher encoder cap cannot add detail. Only consider explicitly labelled
  // variants of the same episode on the same origin; do not replace a
  // manually selected or recovered source.
  function higherVariant(f,target){
    const current=f.sources[f.index];
    if(!current?.online||f.index!==0||f.attempt>1||f.sources.length<2)return f.index;
    const resolution=/(?<!\d)(360|480|540|720|1080)p(?!\d)/i;
    const height=Number(String(current.name).match(resolution)?.[1]);
    if(!height||height>=target)return f.index;
    const label=String(current.name).replace(resolution,'').trim();
    let best=height,index=f.index;
    for(const [i,s] of f.sources.entries()){
      if(!s.online||s.episode!==current.episode)continue;
      const h=Number(String(s.name).match(resolution)?.[1]);
      if(!h||h<=best||h>target||String(s.name).replace(resolution,'').trim()!==label)continue;
      if(new URL(s.uri).origin!==new URL(current.uri).origin)continue;
      index=i;best=h;
    }
    return index;
  }
  function promoteFocus(f){
    if(!eligible(f)||!f.positioned||f.wallMuted||!adaptive(f)||f.result.duration-f.position<2)return;
    const target=qualityOf(f);
    if(+target<480||starting.size>=2)return;
    focusPending=false;
    const index=higherVariant(f,+target);
    if(index===f.index&&(+target<=+f.effective||!f.result.alternateQuality&&
      f.result.sourceHeight>0&&f.result.sourceHeight<=+f.effective))return;
    f.index=index;
    f.lastSwitch=round;
    play(f,f.position);
  }
  // Metrics never supply URLs. Treat the renderer's observations as
  // optional hints and expire them when reporting stops.
  function tune(data={}){
    if(!data||shuttingDown)return;
    const unit=n=>Number.isFinite(n)&&n>=0&&n<=1;
    suppliedCpu=unit(data.cpu);suppliedMemory=unit(data.memory);
    if(suppliedCpu)load=data.cpu;
    if(suppliedMemory)memory=data.memory;
    network=Number.isFinite(data.network)&&data.network>0?data.network:undefined;
    lastMetrics=Date.now();
    const prev=primary,previousFocus=focusId;
    primary=windows.has(data.primary)?data.primary:null;
    focusId=data.focused===true?primary:null;
    suspended=!primary&&Array.isArray(data.streams)&&!data.streams.length;
    for(const f of windows.values())f.health=null;
    for(const row of Array.isArray(data.streams)?data.streams.slice(0,windows.size):[]){
      const f=windows.get(row?.id);
      if(!f||f.web||row.seq!=null&&f.seq!==row.seq)continue;
      f.health={waiting:row.waiting===true,drop:unit(row.drop)?row.drop:0,
        buffer:Number.isFinite(row.buffer)&&row.buffer>=0?row.buffer:undefined};
      if(f.id===focusId&&row.seq===f.seq&&Number.isFinite(row.position)&&
          row.position>=0&&row.position<f.result?.duration&&Math.abs(f.position-row.position)<2){
        f.position=row.position;f.positioned=true;
      }
    }
    if(prev!==primary)for(const id of [prev,primary]){
      const f=windows.get(id);
      if(f){f.samples=0;if(f.sources)info(f);}
    }
    const requested=prefs.get().focusQuality;
    const changed=previousFocus!==focusId||focusId!==null&&focusSetting!==requested;
    if(changed){
      focusSetting=requested;
      focusPending=focusId!==null;
    }
    updateGuests(previousFocus,changed);
    if(focusPending)promoteFocus(windows.get(focusId));
    drain();
  }
  function park(f){
    const at=f.position;
    clear(f);++f.seq;f.ready=false;f.result=null;f.requestedStart=at;
    f.player.stop().catch(()=>{});send(f,'reset');queue.add(f);
  }
  // Hysteresis avoids repeatedly restarting a decoder when CPU use hovers near a threshold.
  const adjust=setInterval(()=>{
    if(!windows.size)return;
    round++;
    const current=cpu(),delta=current.total-previous.total;
    // A timer can fire twice in one OS accounting tick after resume.
    // A zero-length sample gives no information about processor pressure.
    const busy=delta>0?Math.max(0,Math.min(1,1-(current.idle-previous.idle)/delta)):load;
    previous=current;
    const stale=!lastMetrics||Date.now()-lastMetrics>10000;
    if(stale||!suppliedCpu)load=load*0.5+busy*0.5;
    if(stale||!suppliedMemory)memory=1-os.freemem()/os.totalmem();
    if(stale){
      network=undefined;
      for(const f of windows.values())f.health=null;
    }
    if(suspended)return drain();
    const rows=[...windows.values()].sort((a,b)=>Number(b.id===primary)-Number(a.id===primary));
    const live=rows.filter(f=>!f.idle&&!queue.has(f));
    pressure=full()?pressure+1:0;
    // A long overload releases one recoverable background decoder at a
    // time. Never discard an authenticated webview or a live stream.
    if((pressure>=3&&live.length>2)||(queue.has(windows.get(primary))&&live.length>=capacity)){
      const victim=live.find(f=>f.id!==primary&&f.muted&&!f.manual&&eligible(f)&&f.positioned);
      if(victim){park(victim);pressure=0;}
    }
    drain();
    const active=rows.filter(f=>!f.paused&&!f.idle).length;
    for(const f of rows){
      if(!adaptive(f)||!eligible(f)||!f.positioned||f.wallMuted||f.result.duration-f.position<8)continue;
      const target=qualityOf(f,active);
      const h=f.result.sourceHeight;
      if(target===f.effective||!f.result.alternateQuality&&h&&h<=Math.min(+target,+f.effective)){
        f.samples=0;continue;
      }
      if(f.pending!==target){f.pending=target;f.samples=1;continue;}
      const down=Number(target)<Number(f.effective);
      if(++f.samples<(down||primary===f.id?2:5)||round-f.lastSwitch<(down?2:6))continue;
      if((queue.size&&f.id!==primary)||starting.size>=2||full()&&f.id!==primary)continue;
      f.lastSwitch=round;play(f,f.position);break;
    }
  },3000);adjust.unref();
  async function closeAll(onlyPrivate=false){
    draining=true;
    const pending=[...windows.values()].filter(f=>!onlyPrivate||f.personal).map(dispose);
    draining=false;drain();
    return Promise.allSettled(pending);
  }
  return {open,replace,feed,command,capture,closeAll,windows,inform,tune,jumpNow:()=>jump(false),
    async shutdown(){shuttingDown=true;clearInterval(adjust);clearInterval(jumpTimer);await closeAll();}};
}
module.exports={createFloats};
