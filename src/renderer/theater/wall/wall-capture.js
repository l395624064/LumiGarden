'use strict';

// One timer across all screens. Native playback reuses the frame on display;
// only site players and opt-in random shots need bounded asynchronous work.
window.createWallCapture=function createWallCapture({screens,wall,previews,controls,request,config={}}){
  const lanes=new Map(),starts=[];
  let stopped=true,closed=false,epoch=0,timer,turn=0,inFlight=0,since=0;
  const valid=lane=>!closed&&lanes.get(lane.f.id)===lane&&lane.f.current?.seq===lane.seq;
  const control=(lane,cmd,value)=>controls(lane.f.id,cmd,value,lane.seq);
  let min,max,random,limit,projected=null,filling=false;
  function interval(){
    if(!filling)return 1000*(min+Math.random()*(max-min));
    // Aim for about ten seconds to fill the viewport. A slow or blocked
    // guest must not slow down the other lanes. Never make a short custom
    // interval longer during warm-up.
    let active=0;
    for(const lane of lanes.values())if(valid(lane)&&!lane.f.paused&&lane.miss<3)active++;
    const lanesReady=Math.max(1,active);
    const average=10000*lanesReady/Math.max(1,wall.firstScreen()-lanesReady);
    const ms=Math.min(1350,Math.max(590,average))*(.85+.3*Math.random());
    return Math.min(min*1000,ms);
  }
  function checkFill(now,added){
    const next=wall.size<wall.firstScreen();
    if(next===filling)return;
    filling=next;
    // Re-arm all clocks together when the last empty slot is filled or
    // more room appears, even if a normal interval had just begun.
    for(const lane of lanes.values()){
      if(lane!==added&&!lane.first&&!lane.pending&&!lane.miss)lane.due=now+interval();
    }
  }
  function configure(next){
    const {wallMinSeconds=5,wallMaxSeconds=15,wallRandom=false,wallLimit=100}=next;
    limit=wallLimit;
    if(min===wallMinSeconds&&max===wallMaxSeconds&&random===wallRandom){
      if(!stopped&&filling!==(wall.size<wall.firstScreen()))schedule();
      return;
    }
    min=wallMinSeconds;max=wallMaxSeconds;random=wallRandom;
    for(const lane of lanes.values()){
      if(lane.pending)control(lane,'cancelFrames');
      if(!lane.first)lane.due=(stopped?since:performance.now())+interval();
    }
    epoch++;schedule();
  }
  function reset(f){
    const lane=lanes.get(f.id);
    if(lane?.pending)control(lane,'cancelFrames');
    lanes.delete(f.id);
  }
  function ready(f){
    if(!f.current||closed)return;
    const lane={f,seq:f.current.seq,first:true,at:null,miss:0,due:0,title:f.title,queueIndex:f.queueIndex};
    lanes.set(f.id,lane);
    if(!stopped)schedule();
  }
  function randomTime(lane){
    const span=Math.max(.01,lane.f.current.duration-.12);
    const gap=Math.min(span*.17,15);
    const lower=Math.max(0,Math.min(span,lane.at-gap));
    const upper=Math.max(0,Math.min(span,lane.at+gap));
    const offset=Math.random()*(lower+span-upper);
    return offset<lower?offset:upper+(offset-lower);
  }
  function retry(lane){
    lane.due=performance.now()+Math.min(4000,140*2**Math.min(lane.miss++,5));
  }
  function add(lane,frame){
    if(!frame||!Number.isFinite(frame.seconds)||frame.seconds<0){
      release(frame);retry(lane);return;
    }
    const now=performance.now();
    lane.miss=0;
    if(frame.seconds===lane.at){release(frame);lane.due=now+interval();return;}
    lane.first=false;lane.at=frame.seconds;
    const seekable=lane.f.web?lane.seekable:!!lane.f.current.duration||!!lane.f.localSeek;
    wall.add({...frame,id:lane.f.id,title:lane.title,queueIndex:lane.queueIndex,seekable},filling);
    checkFill(now,lane);
    lane.due=now+interval();
  }
  function release(frame){
    if(frame?.canvas)frame.canvas.width=frame.canvas.height=0;
  }
  async function grab(lane){
    const {f,seq}=lane,token=epoch;
    lane.pending=true;inFlight++;
    try{
      const seek=random&&!lane.first&&projected!==f;
      const result=await request(f.web?{id:f.id,seq,randomize:seek}:
        {id:f.id,seq,seconds:randomTime(lane),motion:false});
      if(token!==epoch||!valid(lane)||f.paused)return;
      if(f.web&&Number.isFinite(result?.seconds)){
        if(lane.first)lane.origin=result.seconds;
        lane.seekable=result.seekable;
        if(seek&&result.seekable)lane.jumped=true;
      }
      const frame=result&&await previews.decode(result,limit);
      if(token!==epoch||!valid(lane)||f.paused){release(frame);return;}
      add(lane,frame);
    }catch{
      if(token===epoch&&valid(lane))retry(lane);
    }finally{
      lane.pending=false;inFlight--;
      schedule();
    }
  }
  function schedule(ms=0){
    if(stopped||closed)return;
    clearTimeout(timer);
    timer=setTimeout(pump,ms);
  }
  function pump(){
    if(closed||stopped)return;
    if(document.hidden||document.querySelector('dialog[open]'))return schedule(300);
    const now=performance.now(),first=turn;
    checkFill(now);
    while(starts.length&&now-starts[0]>=1000)starts.shift();
    let wait=450,blocked=0,draws=0;
    for(let i=0;i<screens.length;i++){
      const index=(first+i)%screens.length,f=screens[index],lane=lanes.get(f.id);
      if(!lane||!valid(lane)||lane.pending||f.paused)continue;
      if(lane.miss>=3)blocked++;
      if(lane.due<=now){
        if(f.web||(!lane.first&&random&&projected!==f&&f.current.duration)){
          if(inFlight>=4)continue;
          // Even fast IPC replies must not trigger a burst of 100 guest
          // captures or random FFmpeg decodes in the same animation frame.
          if(starts.length>=8){wait=Math.min(wait,starts[0]+1000-now);continue;}
          starts.push(now);
          turn=(index+1)%screens.length;
          grab(lane);continue;
        }
        // Let the renderer paint between batches at very high decoder counts.
        if(draws++>=12){wait=16;break;}
        try{add(lane,previews.take(f,limit));}catch{retry(lane);}
      }
      wait=Math.min(wait,lane.due-now);
    }
    const waiting=screens.length-lanes.size;
    const delay=(min===max?min:min+'–'+max)+' 秒';
    const hint=(filling?'加速填充':(random?'随机跳转':'边播边截')+' · 每 '+delay+' 一张')+
      (blocked?' · '+blocked+' 路重试中':waiting?' · '+waiting+' 路等待片源':'');
    wall.status(hint,true);
    schedule(Math.max(10,wait));
  }
  function sync(pause,stopShots=false){
    if(closed)return;
    const next=pause||stopShots;
    if(stopped===next){if(stopped)wall.status(pause?'已暂停播放和截图':'已暂停截图 · 视频继续播放');return;}
    stopped=next;clearTimeout(timer);++epoch;
    const now=performance.now();
    if(stopped){
      since=now;
      for(const lane of lanes.values())if(lane.pending&&valid(lane))control(lane,'cancelFrames');
      wall.status(pause?'已暂停播放和截图':'已暂停截图 · 视频继续播放');
    }else{
      for(const lane of lanes.values())if(!lane.first)lane.due+=now-since;
      pump();
    }
  }
  function project(f){
    // Random sampling must neither jump the main picture nor restore a stale timestamp.
    projected=f;
    const lane=lanes.get(f?.id);
    if(!lane)return;
    if(lane.pending)control(lane,'cancelFrames');
    lane.jumped=false;lane.origin=undefined;
  }
  function destroy(){
    closed=true;clearTimeout(timer);++epoch;
    for(const lane of lanes.values()){
      if(lane.f.current?.seq!==lane.seq)continue;
      if(lane.pending)control(lane,'cancelFrames');
      if(lane.jumped&&Number.isFinite(lane.origin))control(lane,'seek',lane.origin);
    }
    lanes.clear();
  }
  configure(config);
  for(const f of screens)ready(f);
  return {ready,reset,sync,destroy,configure,project};
};
