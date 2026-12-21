'use strict';

// Audio follows the selected screen, independently of the quality scheduler.
// A single timer is shared by all windows. Repaints and incoming frames must
// not postpone a rotation, or switch it early while a pointer is resting.
function createTheaterSound(read,apply,{random=Math.random,set=setTimeout,clear=clearTimeout}={}){
  let timer,deadlineKey='',last=null,owner=null,pointer=null,previousMode=null,seeded=false;
  let projected=null,released=null;
  const pick=ids=>ids[Math.floor(random()*ids.length)]??null;
  function cancel(){
    clear(timer);timer=undefined;deadlineKey='';
  }
  function update(turn=false){
    const {slots,mode,main,stopped,all=false,rotate=true,seconds=10}=read();
    if(!slots.size){
      cancel();owner=pointer=last=previousMode=projected=released=null;seeded=false;return;
    }
    if(previousMode!==mode){seeded=false;previousMode=mode;projected=released=null;}
    const interactive=mode==='free'||mode==='grid';
    const selected=slots.has(main)?main:null;
    if(!interactive||selected!=null||!slots.has(pointer))pointer=null;
    // A mouse entry during enlargement belongs to the animation, not the
    // restored tile. Track the actual lens separately from hover locks.
    if(selected!=null)released=null;
    else if(projected!=null&&(interactive||['globe','danmaku','wall'].includes(mode))){
      released=projected;pointer=null;
      if(!interactive||rotate)owner=null;
    }
    projected=selected;
    const target=selected??(interactive?pointer:null);
    let kind='one',nextKey='';
    if(target!=null){
      kind='locked';
      owner=target;seeded=true;released=null;
    }else if(interactive&&all){
      kind='all';seeded=false;released=null;
    }else if(!interactive&&released!=null){
      // Keep all gates closed across late frame reports and pause/resume.
      // An unlocked null owner still allows an explicit unmute.
      owner=null;
    }else if(!stopped){
      const eligible=[];
      for(const [id,f] of slots){
        if(!f.paused&&!f.quiet&&!f.ended&&f.current&&f.playing)eligible.push(id);
      }
      // The first ready frame usually belongs to the oldest window. Make
      // one real random selection when more than one source is available.
      if(interactive&&rotate&&released!=null&&!turn){
        // Wait for another ready screen if all alternatives are currently
        // buffering. The previous main may rejoin at the next timed turn.
        if(!eligible.includes(owner)||owner===released)owner=pick(eligible.filter(id=>id!==released));
        seeded=true;
      }else if(interactive&&rotate&&!seeded&&eligible.length>1){
        owner=pick(eligible);seeded=true;
      }else if(!eligible.includes(owner)){
        if(eligible.length)owner=pick(eligible);
        else if(!slots.has(owner))owner=slots.keys().next().value;
      }else if(turn&&eligible.length>1){
        owner=pick(eligible.filter(id=>id!==owner));
      }
      if(turn||!rotate)released=null;
      if(interactive&&rotate&&eligible.length>1)nextKey=mode+'-'+owner+'-'+seconds;
    }
    if(nextKey!==deadlineKey){
      cancel();
      if(nextKey){
        deadlineKey=nextKey;
        timer=set(()=>{deadlineKey='';timer=undefined;update(true);},seconds*1000);
      }
    }
    const id=kind==='all'?null:owner;
    if(last?.kind===kind&&last.id===id)return;
    last={kind,id};
    apply(last);
  }
  function enter(id){pointer=id;update();}
  function leave(id){if(pointer===id||projected!=null){pointer=null;update();}}
  function prefer(id){owner=id;released=null;seeded=true;update();}
  return {sync:()=>update(),enter,leave,prefer};
}
if(typeof module!=='undefined')module.exports={createTheaterSound};
