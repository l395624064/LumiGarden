'use strict';

// Work in stage coordinates, without forcing a layout calculation on each
// animation frame. Hold the current choice when two candidates nearly tie.
function mainScreen(screens,mode,focus,width,height,previous){
  if(mode==='focus')return screens.has(focus)?focus:null;
  let best=null,top=0;
  for(const [id,f] of screens){
    const r=f.rect;
    if(!r||r.opacity<.5||r.w<=0||r.h<=0||f.paused)continue;
    const cx=r.x+r.w/2,cy=r.y+r.h/2;
    const distance=Math.hypot(cx/width-.5,cy/height-.5);
    const visibleWidth=Math.min(width,r.x+r.w)-Math.max(0,r.x);
    const visibleHeight=Math.min(height,r.y+r.h)-Math.max(0,r.y);
    if(visibleWidth<=0||visibleHeight<=0)continue;
    const area=visibleWidth*visibleHeight*(r.depth??1);
    const score=area/(1+5*distance*distance)*(f.muted?1:1.14)*(id===previous?1.12:1);
    if(score>top||(score===top&&r.z>screens.get(best)?.rect.z)){top=score;best=id;}
  }
  return best;
}

function streamHealth(f){
  const v=f.video;
  let drop=0,buffer=0;
  const q=v.getVideoPlaybackQuality?.();
  if(q){
    const last=f.sample;
    if(last&&q.totalVideoFrames>last.totalVideoFrames)
      drop=Math.min(1,Math.max(0,(q.droppedVideoFrames-last.droppedVideoFrames)/(q.totalVideoFrames-last.totalVideoFrames)));
    f.sample=q;
  }
  for(let i=0;i<v.buffered.length;i++){
    if(v.buffered.start(i)<=v.currentTime+.05&&v.buffered.end(i)>=v.currentTime){
      buffer=v.buffered.end(i)-v.currentTime;break;
    }
  }
  return {id:f.id,seq:f.current?.seq,drop,buffer,waiting:v.readyState<3};
}
if(typeof module!=='undefined')module.exports={mainScreen,streamHealth};
