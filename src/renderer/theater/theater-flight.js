'use strict';

// Project the original player in place. Reparenting an Electron webview
// would destroy the guest and interrupt playback.
function animateProjector(stage,root,origin,phase,kind,done){
  const clear=()=>{delete root.dataset.flight;};
  if(!matchMedia('(prefers-reduced-motion: no-preference)').matches||!origin.width||!origin.height){
    clear();done?.();return;
  }
  const space=stage.getBoundingClientRect();
  const width=parseFloat(root.style.width),height=parseFloat(root.style.height);
  if(!width||!height){clear();done?.();return;}
  const dx=origin.left-space.left+(origin.width-width)/2;
  const dy=origin.top-space.top+(origin.height-height)/2;
  const start='translate3d('+dx+'px,'+dy+'px,0) scale('+origin.width/width+','+origin.height/height+')';
  const planet=kind==='globe',enter=phase==='in';
  root.dataset.flight=phase;
  const animation=root.animate([
    {transform:start,filter:planet&&enter?'brightness(2.4)':'none'},
    {transform:root.style.transform,filter:'none'}
  ],{duration:planet?(enter?540:450):(enter?320:300),easing:'cubic-bezier(.22,.82,.22,1)'});
  animation.onfinish=()=>{clear();done?.();};
  return ()=>{
    animation.onfinish=null;
    animation.cancel();
    clear();
  };
}

function createTheaterHover({canOpen,open,close,current,returning,onEnter}){
  let candidate=null,waiting,closing,locked=false;
  const within=(r,x,y)=>x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom;
  const excluded=el=>!el||el.closest('.resize-edge,button,input,select,header,footer,.screenMessage,.web-quick,.web-full');
  function cancel(){
    clearTimeout(waiting);
    candidate=null;
  }
  function reset(block=false){
    cancel();clearTimeout(closing);
    locked=block;
  }
  function offer(f,e){
    if(locked||returning()||current()||e.pointerType==='touch'||e.buttons||!canOpen(f))return;
    if(excluded(e.target)){cancel();return;}
    if(candidate?.f===f){candidate.x=e.clientX;candidate.y=e.clientY;return;}
    cancel();
    candidate={f,x:e.clientX,y:e.clientY};
    waiting=setTimeout(()=>{
      const {x,y}=candidate;
      candidate=null;
      const target=document.elementFromPoint(x,y);
      if(f.root.contains(target)&&!excluded(target)&&canOpen(f))open(f,x,y);
    },450);
  }
  function scheduleClose(main,delay){
    clearTimeout(closing);
    closing=setTimeout(()=>{if(main===current())close();},delay);
  }
  function track(e){
    if(returning())return;
    // Enter/leave also fire when a player moves underneath a stationary
    // mouse. Require fresh pointer motion after a return before rearming.
    if(locked&&e.type==='pointermove'){
      locked=false;
      const root=e.target.closest?.('.projector');
      if(root)onEnter(root);
    }
    const main=current();
    if(!main?.auto||e.buttons||e.pointerType==='touch'||main.f.root.classList.contains('web-full'))return;
    const {clientX:x,clientY:y}=e;
    if(within(main.to,x,y)){
      main.arrived=true;clearTimeout(closing);return;
    }
    // While still on the source tile give the viewer time to follow the
    // player. Crossing the gap should not collapse it under the pointer.
    if(!main.arrived&&within(main.from,x,y)){clearTimeout(closing);return;}
    if(!main.arrived){
      const bounds=main.to;
      const distance=Math.hypot(Math.max(0,bounds.left-x,x-bounds.right),Math.max(0,bounds.top-y,y-bounds.bottom));
      const approaching=distance<=(main.distance??Infinity);
      main.distance=distance;
      scheduleClose(main,approaching?500:110);
    }else scheduleClose(main,100);
  }
  function exit(){
    cancel();
    const main=current();
    if(main?.auto&&!main.f.root.classList.contains('web-full'))scheduleClose(main,110);
  }
  document.addEventListener('pointermove',track,true);
  document.addEventListener('pointerup',track,true);
  document.addEventListener('pointerdown',cancel,true);
  document.documentElement.addEventListener('pointerleave',exit);
  window.addEventListener('blur',exit);
  return {
    reset,offer,
    enter(f,e){
      if(current()?.f===f&&current().auto)track(e);
      if(!locked&&!returning()&&!current()){
        onEnter(f.root);
        offer(f,e);
      }
    },
    leave(f,e){
      if(candidate?.f===f)cancel();
      if(current()?.f===f&&current().auto)track(e);
      return !locked&&!returning()&&!current();
    }
  };
}
