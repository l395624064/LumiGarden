'use strict';

// Keep all players mounted. The records own only a downscaled still for the
// visible page, never a second decoder or a persistent screenshot.
window.createMusicDesk=function createMusicDesk({stage,previews,pick,toggle,mute,redraw}){
  const desk=$('musicDesk'),grid=$('musicDiscs'),search=$('musicSearch'),frame=$('musicFrame');
  const meter=$('musicMeter'),ctx=meter.getContext('2d');
  const state={preset:'flat',random:false,auto:true};
  const cards=new Map(),peaks=new Float32Array(64);
  let tracks=[],selected,muted=false,paused=false,open=false,page=0,total=1,capacity=1;
  let timer,observer,session=0,busy=0,signal,source,sequence,sampleState,level=1;
  const playButton=$('musicPlay'),muteButton=$('musicMute'),randomButton=$('musicRandom');
  const buttons=new Map();
  const enabled=()=>open&&!paused&&!selected?.paused&&!selected?.ended;
  function status(button,label,name){
    if(button.getAttribute('aria-label')===label&&button.title)return;
    button.replaceChildren(icon(name));
    button.title=label;button.setAttribute('aria-label',label);
  }
  function updateTransport(){
    const playing=enabled();
    status(playButton,playing?'暂停':'播放',playing?'pause':'play');
    status(muteButton,muted?'恢复声音':'一键静音',muted?'muted':'speaker');
    muteButton.setAttribute('aria-pressed',String(muted));
    randomButton.setAttribute('aria-pressed',String(state.random));
    const label=selected?.ended?'播放结束':playing?'正在播放':'已暂停';
    if($('musicStatus').textContent!==label)$('musicStatus').textContent=label;
    if(!playing||muted)clearMeter();
  }
  function clearMeter(){
    ctx.clearRect(0,0,meter.width,meter.height);peaks.fill(0);
  }
  function sample({state:health,bins}){
    if(!open)return;
    if(sampleState!==health){
      sampleState=health;
      desk.dataset.signal=health;
      const label=health==='unavailable'?'当前片源仅支持原声，频谱和调音暂不可用':'';
      if($('musicSignal').textContent!==label){$('musicSignal').textContent=label;redraw();}
      for(const [name,b] of buttons)b.disabled=health==='unavailable'&&name!=='flat';
      updatePresets();
    }
    if(health!=='live'||!enabled()||muted||!bins?.length){clearMeter();return;}
    const w=meter.width,h=meter.height,pitch=w/64,step=Math.max(3,Math.round(h/18));
    ctx.clearRect(0,0,w,h);
    if(!signal){
      signal=ctx.createLinearGradient(0,h,0,0);
      signal.addColorStop(0,'#32fab2');signal.addColorStop(.52,'#8dff60');signal.addColorStop(1,'#ebff71');
    }
    ctx.fillStyle=signal;
    for(let i=0;i<64;i++){
      const amp=bins[i]/255;
      const v=peaks[i]=Math.max(amp,peaks[i]*.84-.004);
      const height=Math.min(h,Math.ceil(v*h/step)*step);
      if(!height)continue;
      const x=Math.floor(i*pitch),bw=Math.max(1,Math.round(.69*pitch));
      for(let y=h;y>h-height;y-=step)ctx.fillRect(x,y-step,bw,step-1);
    }
  }
  function stopSignal(){
    if(source)musicSound.stop();
    source=sequence=sampleState=null;
    clearMeter();
  }
  function syncSignal(){
    if(!open||!selected?.current){stopSignal();return;}
    if(source===selected&&sequence===selected.current.seq)return;
    stopSignal();
    source=selected;sequence=selected.current.seq;
    const current=source,seq=sequence;
    sample({state:'waiting'});
    musicSound.start(current,state.preset,data=>{
      if(current===source&&sequence===seq)sample(data);
    });
  }
  function updatePresets(){
    for(const [name,b] of buttons)b.setAttribute('aria-pressed',String(name===(sampleState==='unavailable'?'flat':state.preset)));
  }
  for(const [key,title] of Object.entries(musicSound.presets)){
    const b=btn(title,()=>{
      state.preset=state.preset===key?'flat':key;updatePresets();
      if(source)musicSound.set(state.preset);
    });
    b.dataset.preset=key;buttons.set(key,b);
    $(['robot','phone','echo'].includes(key)?'musicFun':'musicTone').append(b);
  }
  function move(step,shuffle=false){
    if(!open||!tracks.length)return;
    const offset=shuffle&&tracks.length>1?1+Math.floor(Math.random()*(tracks.length-1)):step;
    const next=tracks[(tracks.indexOf(selected)+offset+tracks.length)%tracks.length];
    if(search.value&&!matches(next))search.value='';
    pick(next,next===selected||next.ended?0:undefined);
  }
  function ended(f){
    if(!open||selected!==f||paused)return false;
    if(!state.auto){f.ended=true;updateTransport();return false;}
    move(1,state.random);return true;
  }
  $('musicPrev').onclick=()=>move(-1);
  $('musicNext').onclick=()=>move(1,state.random);
  $('musicReplay').onclick=()=>pick(selected,0);
  randomButton.onclick=()=>{
    state.random=!state.random;updateTransport();
    if(state.random)move(1,true);
  };
  playButton.onclick=()=>enabled()?toggle(selected,true):pick(selected,selected.ended?0:undefined);
  muteButton.onclick=mute;
  function matches(f){
    return (f.title||'').toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase());
  }
  function turn(by){
    page=Math.min(total-1,Math.max(0,page+by));populate();
  }
  $('musicBack').onclick=()=>turn(-1);
  $('musicForward').onclick=()=>turn(1);
  search.oninput=()=>{page=0;populate();};
  search.onkeydown=e=>{
    if(e.key==='Escape'&&search.value){e.preventDefault();e.stopPropagation();search.value='';page=0;populate();}
  };
  let wheelTime=0;
  grid.onwheel=e=>{
    e.preventDefault();
    if(performance.now()-wheelTime<400)return;
    wheelTime=performance.now();turn((e.deltaY||e.deltaX)>0?1:-1);
  };
  function record(f){
    const b=btn('',()=>pick(f),'ktv-song');
    const unit=node('span','ktv-unit'),disc=node('span','ktv-vinyl'),name=node('strong');
    // Fixed pivot, an offset metal arm and a cartridge above the rotating print.
    const arm=document.createElementNS('http://www.w3.org/2000/svg','svg');
    arm.setAttribute('class','ktv-arm');arm.setAttribute('viewBox','0 0 100 100');arm.setAttribute('aria-hidden','true');
    arm.innerHTML='<path d="M91 13v42q0 5-4 9L74 77" fill="none" stroke="#8498ad" stroke-width="3"/><path d="M90.5 13v42q0 5-4 9L74 77" fill="none" stroke="#e0e9f3" stroke-width="1.5"/><circle cx="91" cy="13" r="6" fill="#242c3f" stroke="#b8cbe1" stroke-width="1.3"/><circle cx="91" cy="13" r="2.5" fill="currentColor"/><path d="M80 66l5 5-10 10-5-5z" fill="currentColor"/>';
    disc.style.animationDelay=(-((Number(f.id)||tracks.indexOf(f))*3.57)%23)+'s';
    unit.append(disc,arm);b.append(unit,name);
    return {b,disc,name,f,attempt:0,due:0};
  }
  function populate(reveal=false){
    if(!open)return;
    const rows=tracks.filter(matches);
    const cols=Math.max(2,Math.min(5,Math.floor(grid.clientWidth/(158*level))));
    const lines=Math.max(1,Math.min(4,Math.floor(grid.clientHeight/(148*level))));
    grid.style.setProperty('--cols',cols);grid.style.setProperty('--rows',lines);
    const next=cols*lines;
    if((reveal||capacity!==next)&&rows.includes(selected))page=Math.floor(rows.indexOf(selected)/next);
    capacity=next;
    total=Math.max(1,Math.ceil(rows.length/capacity));page=Math.min(page,total-1);
    const visible=rows.slice(page*capacity,(page+1)*capacity);
    for(const [id,c] of cards)if(!visible.includes(c.f)){c.b.remove();cards.delete(id);}
    grid.querySelector('.ktv-empty')?.remove();
    visible.forEach((f,i)=>{
      let c=cards.get(f.id);
      if(!c){c=record(f);cards.set(f.id,c);}
      if(c.title!==f.title||c.queue!==f.queueIndex){
        c.name.textContent=c.title=c.b.title=f.title;c.queue=f.queueIndex;
        c.disc.replaceChildren();c.attempt=c.due=0;
      }
      c.b.setAttribute('aria-pressed',String(f===selected));
      if(grid.children[i]!==c.b)grid.insertBefore(c.b,grid.children[i]||null);
    });
    if(!visible.length)grid.append(node('p','ktv-empty','没有匹配的片名'));
    $('musicPage').textContent=(rows.length?page+1:0)+' / '+(rows.length?total:0);
    $('musicCount').textContent=rows.length+' 首';
    $('musicBack').disabled=page===0;$('musicForward').disabled=page+1>=total;
    sampleCovers();
  }
  async function photograph(c){
    const {f,queue,title}=c,seq=f.current.seq,key=session;
    c.pending=true;busy++;
    try{
      const still=f.web?await previews.decode(await api.captureFrame({id:f.id,seq}),cards.size):previews.take(f,cards.size);
      if(key===session&&cards.get(f.id)===c&&f.current?.seq===seq&&title===f.title&&queue===f.queueIndex&&still?.canvas)
        c.disc.replaceChildren(still.canvas);
    }catch{/* A loading or protected guest keeps the record label. */}
    finally{
      busy--;c.pending=false;c.due=Date.now()+Math.min(10000,200*2**Math.min(6,c.attempt++));
      if(open)queueMicrotask(sampleCovers);
    }
  }
  function sampleCovers(){
    if(!open)return;
    clearTimeout(timer);
    let wait=Infinity;
    const now=Date.now();
    for(const c of cards.values()){
      if(c.disc.firstChild||c.pending||!c.f.current)continue;
      if(c.due<=now&&busy<2){void photograph(c);continue;}
      wait=Math.min(wait,Math.max(100,c.due-now));
    }
    if(Number.isFinite(wait))timer=setTimeout(sampleCovers,wait);
  }
  function position(){
    const rect=frame.getBoundingClientRect(),bounds=stage.getBoundingClientRect();
    const x=rect.left-bounds.left,y=rect.top-bounds.top,w=rect.width,h=rect.height;
    const width=Math.round(w*.73),height=Math.round(Math.min(78,h*.21));
    const ratio=Math.min(2,devicePixelRatio);
    if(meter.width!==Math.round(width*ratio)||meter.height!==Math.round(height*ratio)){
      meter.width=Math.round(width*ratio);meter.height=Math.round(height*ratio);signal=null;
    }
    Object.assign(meter.style,{left:x+(w-width)/2+'px',top:y+h-height-Math.min(h*.25,52)+'px',width:width+'px',height:height+'px'});
    return {x,y,w,h,opacity:1,z:5};
  }
  function sync(all,f,hold,silent,scale){
    if(!f)return close();
    const reveal=selected!==f;
    tracks=all;selected=f;paused=hold;muted=silent;level=scale;
    if(!open){
      desk.hidden=meter.hidden=false;open=true;
      observer=new ResizeObserver(()=>{populate();redraw();});observer.observe(frame);observer.observe(grid);
    }
    $('musicTitle').textContent=$('musicTitle').title=f.title;
    if(reveal&&!matches(f))search.value='';
    populate(reveal);updateTransport();syncSignal();
  }
  function close(){
    if(!open)return;
    open=false;session++;clearTimeout(timer);observer.disconnect();
    stopSignal();
    desk.hidden=meter.hidden=true;grid.replaceChildren();cards.clear();
    tracks=[];selected=null;page=0;search.value='';
  }
  return {sync,position,close,ended,get auto(){return state.auto;},set auto(v){state.auto=v;}};
};
