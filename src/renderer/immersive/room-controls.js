'use strict';
// Keep the HUD separate from the projected surfaces. Only poll the selected
// screen; changing the shot, the playlist or the source voids in-flight reads.
window.createRoomControls=({hud,close,active,command,editWeb,isPaused,resumeAll,syncPlayback})=>{
  const bar=node('section'),name=node('strong'),time=node('output'),volumeLabel=node('output');
  bar.id='roomTransport';bar.hidden=true;
  bar.setAttribute('aria-label','专注播放控制');
  const range=(id,label,max,step)=>{
    const input=node('input');
    input.id=id;input.type='range';input.min=0;input.max=max;input.step=step;input.value=0;
    input.setAttribute('aria-label',label);
    return input;
  };
  const seek=range('roomSeek','当前影片进度',1,.1),volume=range('roomGain','当前影片音量',100,1);
  const stamp=sec=>{
    const n=Math.max(0,Math.floor(sec))||0;
    return (n>=3600?Math.floor(n/3600)+':':'')+String(Math.floor(n/60)%60).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  };
  const toggle=btn('暂停',()=>{
    if(!slot)return;
    if(isPaused()){slot.paused=false;resumeAll();}
    else{
      slot.paused=!(slot.paused||site?.paused);
      slot.held=undefined;
      if(site)site.paused=slot.paused;
    }
    syncPlayback();paint();
  });
  toggle.id='roomToggle';
  const web=btn('站点控制',()=>{if(slot?.web)editWeb(slot);});
  web.title='打开站点自己的播放器控件';
  const back=btn('退出专注',close,'outline');
  back.id='roomUnfocus';back.title='退出专注（Esc）';
  const head=node('div','row'),row=node('div','row');
  const speaker=btn('音量',()=>{if(slot)setGain(+volume.value?0:(slot.lastGain||65));});
  speaker.title='静音或恢复音量';
  head.append(name,web,back);row.append(toggle,seek,time,speaker,volume,volumeLabel);
  bar.append(head,row);hud.append(bar);
  let slot,source,site,pending,interval,dragging=false,gaining=false,epoch=0,probeAt=0;
  function setGain(n){
    if(!slot)return;
    if(n)slot.lastGain=n;
    volume.value=n;
    volumeLabel.textContent=n+'%';
    if(slot.web){
      if(site)site.volume=n/100;
      probeAt=performance.now()+350;
      command(slot.id,'roomVolume',n/100,slot.seq).catch(()=>{});
    }else slot.video.volume=n/100;
  }
  function paint(){
    if(!slot)return;
    const online=!!slot.web,media=online?site:slot.video;
    const duration=online?site?.duration:slot.duration;
    const t=online?site?.time:slot.video.currentTime+(slot.start||0);
    name.textContent=slot.title;name.title=slot.title;
    web.hidden=!online;
    toggle.disabled=!slot.seq||!media;
    toggle.textContent=isPaused()||slot.paused||site?.paused?'播放':'暂停';
    volume.disabled=speaker.disabled=toggle.disabled;
    if(!gaining){
      const pct=Math.round((media?.volume??1)*100);
      volume.value=pct;volumeLabel.textContent=pct+'%';
    }
    seek.disabled=!slot.seq||!Number.isFinite(duration)||duration<=0;
    if(!dragging){
      seek.max=seek.disabled?1:duration;
      seek.value=seek.disabled?0:t||0;
      time.textContent=seek.disabled?(!slot.seq?'加载中':online&&!site?'请用站点控制':'不可快进'):stamp(t)+' / '+stamp(duration);
    }
  }
  function update(){
    if(!slot)return;
    if(!active().includes(slot)){close();return;}
    if(source!==slot.seq){
      source=slot.seq;site=null;pending=null;epoch++;probeAt=0;dragging=gaining=false;
    }
    paint();
    if(!slot.web||!source||pending||performance.now()<probeAt)return;
    const token=epoch;
    pending=command(slot.id,'roomProgress',null,source).then(state=>{
      if(token!==epoch||!slot||slot.seq!==source||gaining||performance.now()<probeAt)return;
      site=state&&typeof state.time==='number'?state:null;paint();
    }).catch(()=>{if(token===epoch){site=null;paint();}}).finally(()=>{if(token===epoch)pending=null;});
    probeAt=0;
  }
  seek.oninput=()=>{dragging=true;time.textContent=stamp(+seek.value)+' / '+stamp(+seek.max);};
  seek.onchange=()=>{
    dragging=false;
    if(slot?.seq&&slot.seq===source&&!seek.disabled){
      const at=Math.min(+seek.value,Math.max(0,+seek.max-.1));
      if(site){site.time=at;probeAt=performance.now()+450;}
      command(slot.id,'seek',at,slot.seq).catch(toast);
    }
  };
  seek.onpointercancel=seek.onblur=()=>{dragging=false;};
  volume.oninput=()=>{gaining=true;setGain(+volume.value);};
  volume.onpointercancel=volume.onchange=volume.onblur=()=>{gaining=false;};
  function hide(){
    epoch++;clearInterval(interval);bar.hidden=true;
    source=site=pending=slot=null;dragging=gaining=false;name.textContent=name.title='';
  }
  return {open(index){
    hide();slot=active()[index];if(!slot)return;
    bar.hidden=false;update();interval=setInterval(update,400);
  },update,close:hide,destroy(){hide();bar.remove();}};
};
