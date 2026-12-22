'use strict';
const theater=(()=>{
  const box=$('theater'),stage=$('stage'),tools=$('floatTools'),wallHost=$('shotPage');
  const backdrop=$('stageBackdrop'),beam=$('projectionBeam');
  const backgrounds={dim:'暗场',clear:'原景'};
  const effects=createTheaterEffects($('stageFx'));
  const effectToggle=$('effectToggle'),effectChoices=$('effectChoices');
  const layoutsOnly={free:'自由',grid:'平铺',globe:'星球',danmaku:'弹幕',focus:'专注',music:'音乐'};
  const names={...layoutsOnly,wall:'截图墙'};
  const options={freeGap:6,gridGap:10,spinDelay:4,zoomWidth:65,focusSize:100};
  const soundPrefs={};
  for(const key of ['free','grid']){
    options[key+'SoundSeconds']=10;
    soundPrefs[key]={all:recall(key+'AllSound')==='yes',rotate:recall(key+'RotateSound')!=='no'};
  }
  let activated=false;
  function recall(key) {try{return localStorage.getItem('lumigarden.theater.'+key);}catch{return null;}}
  function remember(key,value) {try{localStorage.setItem('lumigarden.theater.'+key,value);}catch{}}
  activated=recall('activated')==='yes';
  for(const key in options){
    const n=Number(recall(key)??NaN);
    if(Number.isInteger(n)&&n>=Number($(key).min)&&n<=Number($(key).max))options[key]=n;
  }
  const content=document.querySelector('main'),sort=$('scramble'),choices=$('sortChoices');
  const motion=matchMedia('(prefers-reduced-motion: no-preference)');
  let folding=0;
  // The header and module tabs remain active. Inert also removes invisible
  // card links, inputs and scroll containers from keyboard navigation.
  function syncShield(){
    const locked=!box.hidden&&!stage.hidden&&(box.dataset.backdrop!=='clear'||box.dataset.mode==='wall'||box.dataset.mode==='music');
    box.toggleAttribute('data-shield',locked);
    if(content.inert!==locked)content.inert=locked;
  }
  function describeCycle(button,label,items,key){
    const keys=Object.keys(items),i=keys.indexOf(key);
    const next=keys[(i+1)%keys.length],previous=keys[(i+keys.length-1)%keys.length];
    button.lastElementChild.textContent=items[key];
    button.title=label+' · '+items[key]+'，点击切换到'+items[next]+'，Shift + 点击切换到'+items[previous];
    button.setAttribute('aria-label',button.title);
    button.dataset.next=next;
    button.dataset.previous=previous;
  }
  function cycle(button,step){
    const go=back=>step(back?button.dataset.previous:button.dataset.next);
    button.onclick=e=>go(e.shiftKey);
    button.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();go(e.key==='ArrowLeft');
    };
  }
  function applyBackdrop(value){
    const key=Object.hasOwn(backgrounds,value)?value:'dim';
    box.dataset.backdrop=key;
    describeCycle($('cycleEffect'),'背景模式',backgrounds,key);
    for(const b of backdrop.children)b.setAttribute('aria-pressed',String(b.dataset.effect===key));
    syncShield();
  }
  function selectBackdrop(key){
    closeChoices();
    applyBackdrop(key);remember('background',key);
  }
  for(const b of backdrop.children)b.onclick=()=>selectBackdrop(b.dataset.effect);
  cycle($('cycleEffect'),selectBackdrop);
  function applyEffect(button){
    const key=box.dataset.fx=button.dataset.fx;
    for(const b of effectChoices.children)b.setAttribute('aria-pressed',String(b===button));
    effectToggle.classList.toggle('active',key!=='none');
    effectToggle.title='背景特效 · '+button.textContent+'，点击选择特效';
    effectToggle.setAttribute('aria-label',effectToggle.title);
  }
  // The old default and explicit "blur" both become dim with wet glass.
  // Remember the two parts separately so changing just one survives a restart.
  const savedBase=recall('background'),savedFx=recall('effect');
  const initialFx=[...effectChoices.children].find(b=>b.dataset.fx===savedFx)
    ||effectChoices.querySelector(Object.hasOwn(backgrounds,savedBase)?'[data-fx=none]':'[data-fx=mist]');
  applyEffect(initialFx);
  applyBackdrop(savedBase);
  if(!Object.hasOwn(backgrounds,savedBase))remember('background',box.dataset.backdrop);
  if(savedFx!==box.dataset.fx)remember('effect',box.dataset.fx);

  // Older releases saved the direction of travel. Keep the same physical
  // starting edge for existing users, with a separate key for the new meaning.
  const legacyEdge={left:'right',right:'left',up:'down',down:'up',random:'random'};
  let direction=recall('edge')||legacyEdge[recall('direction')]||'right';
  const freeOrder=()=>mode==='free'&&!wall;
  function updateSort(){
    const free=freeOrder();
    const current=[...choices.children].find(b=>b.dataset.order===direction)||choices.querySelector('[data-order="right"]');
    direction=current.dataset.order;
    for(const b of choices.children)b.setAttribute('aria-pressed',String(b===current));
    const active=free?current:choices.querySelector('[data-order="random"]');
    if(sort.firstElementChild.dataset.icon!==active.firstElementChild.dataset.icon)
      sort.firstElementChild.replaceWith(active.firstElementChild.cloneNode(true));
    $('sortName').textContent=active.textContent;
    sort.lastElementChild.hidden=!free;
    sort.title=free?'窗口排序 · '+current.title+'，点击选择方向':wall?'随机排列左侧视频小窗':'随机排列视频小窗';
    sort.setAttribute('aria-label',free?'窗口排序 · '+current.textContent:sort.title);
    if(free){
      sort.setAttribute('aria-controls',choices.id);
      sort.setAttribute('aria-expanded',String(!choices.hidden));
    }else{
      sort.removeAttribute('aria-controls');
      sort.removeAttribute('aria-expanded');
    }
  }
  const mainBar=$('stageConsole'),monitor=$('stageMonitor');
  const rail=$('closeRail'),handle=$('closeHandle'),hint=rail.querySelector('.rail-hint'),status=rail.querySelector('.rail-status');
  let sliding=null,clearing=false,dockWidth=0;
  // The picker widths are invariant across modes. Measure the
  // expanded toolbar only when the available width or launch group changes.
  function fitDock(){
    if(box.hidden||tools.classList.contains('compact')){cancelSlide();dockWidth=0;return;}
    const width=box.clientWidth;
    if(width!==dockWidth){
      cancelSlide();
      dockWidth=width;
      tools.classList.remove('split','condensed');
      const available=width-14;
      const natural=el=>el.scrollWidth+el.offsetWidth-el.clientWidth;
      if(natural(mainBar)+natural(monitor)>available){
        tools.classList.add('split');
        tools.classList.toggle('condensed',natural(mainBar)>available);
      }
      box.style.setProperty('--dock-space',tools.offsetHeight+44+'px');
      box.style.setProperty('--dock-half',tools.offsetWidth/2+'px');
    }
    placeChoices();
  }
  function setTravel(x){
    rail.style.setProperty('--travel',x+'px');
    hint.style.opacity=Math.max(0,1-x/19);
    const ready=!!sliding&&x===sliding.max;
    rail.classList.toggle('armed',ready);
    status.textContent=ready?'松开关闭':'';
  }
  function cancelSlide(){
    if(!sliding)return;
    const {pointer,frame}=sliding;
    sliding=null;
    cancelAnimationFrame(frame);
    if(pointer!=null&&handle.hasPointerCapture(pointer))handle.releasePointerCapture(pointer);
    rail.classList.remove('moving','armed');
    setTravel(0);
  }
  function beginSlide(pointer,start){
    if(sliding||clearing||!slots.size||!rail.offsetWidth||tools.classList.contains('split'))return;
    closeChoices();closeOptions();
    // Starting from the left is mandatory even during a previous snap-back.
    rail.classList.add('moving');
    sliding={pointer,start,max:rail.clientWidth-handle.offsetWidth-2*handle.offsetLeft};
    setTravel(0);
    return true;
  }
  handle.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||!beginSlide(e.pointerId,e.clientX))return;
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
  };
  handle.onpointermove=e=>{
    if(sliding?.pointer===e.pointerId)setTravel(cap(e.clientX-sliding.start,0,sliding.max));
  };
  handle.onpointerup=e=>{
    if(sliding?.pointer!==e.pointerId)return;
    handle.onpointermove(e);
    const r=rail.getBoundingClientRect();
    if(e.clientY<r.top-12||e.clientY>r.bottom+12)return cancelSlide();
    finishSlide();
  };
  handle.onlostpointercapture=handle.onpointercancel=e=>{if(sliding?.pointer===e.pointerId)cancelSlide();};
  handle.onkeydown=e=>{
    if(e.key!=='ArrowRight')return;
    e.preventDefault();
    if(e.repeat||!beginSlide(null,performance.now()))return;
    function advance(t){
      if(sliding?.pointer!==null)return;
      const p=cap((t-sliding.start)/850,0,1);
      setTravel(p*sliding.max);
      if(p<1)sliding.frame=requestAnimationFrame(advance);
    }
    sliding.frame=requestAnimationFrame(advance);
  };
  handle.onkeyup=e=>{if(e.key==='ArrowRight'&&sliding?.pointer===null)finishSlide();};
  handle.onblur=()=>{if(sliding?.pointer===null)cancelSlide();};
  window.addEventListener('blur',cancelSlide);
  function finishSlide(){
    if(!rail.classList.contains('armed')||!slots.size||obscured())return cancelSlide();
    cancelAnimationFrame(sliding.frame);
    sliding=null;
    void clearScreens();
  }
  const delayClose=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function clearScreens(){
    clearing=true;
    handle.disabled=true;
    rail.classList.remove('moving','armed');
    rail.classList.add('busy');
    box.classList.add('clearing');
    status.textContent='收起中';
    const animations=[];
    try{
      const r=handle.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      // Keep live webviews mounted. The native close-all path also cancels
      // queued quick-open work and disposes hidden and off-screen players.
      if(motion.matches){
        const p=$('screens').getBoundingClientRect();
        const frames=[...slots.values()].map(f=>f.root).filter(root=>root.checkVisibility({visibilityProperty:true}));
        const gap=Math.min(64,850/Math.max(1,frames.length-1));
        const target='translate3d(calc('+(x-p.left)+'px - 50%),calc('+(y-p.top)+'px - 50%),0) scale(.025) rotate(10deg)';
        for(const [i,root] of frames.entries()){
          animations.push(root.animate([{transform:getComputedStyle(root).transform,opacity:root.style.opacity||1},{transform:target,opacity:0}],
            {duration:510,delay:i*gap,fill:'both',easing:'cubic-bezier(.55,.03,.68,.72)'}));
        }
        await Promise.race([Promise.allSettled(animations.map(a=>a.finished)),delayClose(1600)]);
      }
      await api.closeFloats();
      rail.classList.replace('busy','done');
      status.textContent='已关闭';
      if(motion.matches){
        handle.animate([0,-13,11,-8,5,0].map(a=>({rotate:a+'deg'})),{duration:330});
        for(const [i,dx] of [-35,-19,0,21,34].entries()){
          const star=node('span','close-spark','✦');
          star.setAttribute('aria-hidden','true');
          star.style.left=x-8+'px';star.style.top=y-9+'px';
          box.append(star);
          star.animate([{opacity:0,transform:'scale(.2)'},{opacity:1,offset:.25},
            {opacity:0,transform:'translate('+dx+'px,'+(-65+Math.abs(dx)*.76)+'px) rotate(95deg) scale(.6)'}],
            {duration:440,delay:i*29,fill:'both',easing:'ease-out'});
        }
      }
      await delayClose(motion.matches?565:200);
    }catch(err){toast('关闭小窗失败 · '+err.message);}
    finally{
      for(const a of animations)a.cancel();
      box.querySelectorAll('.close-spark').forEach(el=>el.remove());
      box.classList.remove('clearing');
      rail.classList.remove('busy','done');
      clearing=false;
      setTravel(0);
      resize();
    }
  }
  let picker=null;
  function placeChoices(){
    if(!picker)return;
    const {button,list}=picker;
    const r=button.getBoundingClientRect(),width=list.offsetWidth;
    const bounds=box.getBoundingClientRect();
    list.style.left=Math.max(6,Math.min(r.left-bounds.left+(r.width-width)/2,box.clientWidth-width-6))+'px';
    list.style.bottom=bounds.bottom-tools.getBoundingClientRect().top+9+'px';
  }
  function closeChoices(restoreFocus=false){
    if(!picker)return;
    const {button,list}=picker;
    picker=null;
    list.hidden=true;
    button.setAttribute('aria-expanded','false');
    if(restoreFocus)button.focus({preventScroll:true});
  }
  function toggleChoices(button,list){
    if(picker?.button===button)return closeChoices(true);
    closeOptions();closeChoices();
    if(list===effectChoices)effects.previews(list);
    picker={button,list};
    list.hidden=false;
    button.setAttribute('aria-expanded','true');
    placeChoices();
    list.querySelector('[aria-pressed=true]').focus({preventScroll:true});
  }
  function shuffle(ids){
    const result=ids.slice();
    for(let i=result.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [result[i],result[j]]=[result[j],result[i]];
    }
    if(ids.length>1&&result.every((id,i)=>id===ids[i]))result.push(result.shift());
    return result;
  }
  function randomize(){
    if(!slots.size)return;
    if(wall)return wall.shuffle(shuffle);
    restoreLens();
    order=shuffle(order);
    if(mode==='globe')layouts.scatter();
    if(mode==='danmaku')seconds+=2+Math.random()*6;
    const next=mode==='focus'&&order.length>1?order.find(id=>id!==focus):focus;
    layout(mode,next);
  }
  sort.onclick=()=>{
    if(!freeOrder()){closeChoices();closeOptions();randomize();return;}
    toggleChoices(sort,choices);
  };
  effectToggle.onclick=()=>toggleChoices(effectToggle,effectChoices);
  for(const button of [sort,effectToggle])button.onkeydown=e=>{
    if(e.key!=='ArrowUp'||button.getAttribute('aria-expanded')!=='false')return;
    e.preventDefault();button.click();
  };
  for(const b of effectChoices.children)b.onclick=()=>{
    applyEffect(b);remember('effect',b.dataset.fx);
    closeChoices(true);syncEffects();
  };
  $('stageConsole').addEventListener('scroll',placeChoices);
  tools.addEventListener('animationend',placeChoices);
  window.addEventListener('resize',placeChoices);
  for(const list of [choices,effectChoices])list.onkeydown=e=>{
    const move={ArrowLeft:-1,ArrowRight:1}[e.key];
    if(!move)return;
    e.preventDefault();
    const buttons=[...list.children];
    buttons[(buttons.indexOf(e.target)+move+buttons.length)%buttons.length].focus();
  };
  for(const b of choices.children)b.onclick=()=>{
    if(!freeOrder())return;
    direction=b.dataset.order;
    remember('edge',direction);
    closeChoices(true);updateSort();
    if(direction==='random')randomize();
    else if(slots.size)layout('free');
  };
  const slots=new Map(),layouts=createLayouts($('world')),previews=createPreviewHistory();
  const cap=(v,l,h)=>Math.max(l,Math.min(h,v));
  const controls=(id,cmd,value,seq)=>api.screenControl({id,cmd,value,seq});
  let order=[],mode='free',scale=1,focus=null,paused=false,hidden=false,raf=0,seconds=0,prev=0;
  let drag=null,layer=150,wall=null,rate=1,suspended=false;
  let capturing=true,capture=null;
  let lens=null,spinTimer=0,blockTap=false,away=false;
  let music=null;
  function pickSong(f,at){
    if(!f||mode!=='music'||wall||!slots.has(f.id))return;
    focus=f.id;if(f.web&&f.ended){f.ended=false;at=0;}
    // The new track may still be parked. Release it before seeking.
    if(f.musicHold){f.musicHold=false;syncPlayback(f);}
    playProjected(f,at);resize();scheduleTune(0);
  }
  function inMusic(){return mode==='music'&&!wall&&!obscured()&&slots.size>0;}
  // Park the other tracks once they have a decoded frame for their sleeve.
  // This is independent of a user's pause and never survives leaving the desk.
  function parkSong(f){
    const hold=!!(mode==='music'&&!wall&&focus!==f.id&&f.current&&f.playing);
    if(hold===!!f.musicHold)return;
    f.musicHold=hold;syncPlayback(f);
  }
  function updateMusic(){
    if(mode==='music'||music)for(const f of slots.values())parkSong(f);
    if(!inMusic()){music?.close();return;}
    if(!slots.has(focus))focus=order[0];
    if(!music)music=createMusicDesk({stage,previews,pick:pickSong,toggle:pauseOne,mute:toggleStageMute,redraw:schedule});
    music.auto=recall('musicAuto')!=='no';
    music.sync(order.map(id=>slots.get(id)),slots.get(focus),paused,stageMuted,scale);
  }
  const activePage=()=>view==='result'&&pages.has(currentId);
  const obscured=()=>hidden||suspended||!activePage();
  let stageMuted=false,soundLeave;
  const sound=createTheaterSound(()=>({
    slots,mode:wall?'wall':mode,main:lens?.f.id??(!wall&&['focus','music'].includes(mode)?focus:null),
    stopped:stageMuted||paused||obscured(),...soundPrefs[mode],seconds:options[mode+'SoundSeconds']
  }),route=>{
    // Silence outgoing local media before a guest can be made audible.
    if(route.kind!=='all')for(const f of slots.values())if(f.id!==route.id)f.video.muted=true;
    api.screenControl({cmd:'soundRoute',value:route});
  });
  function syncAudio(f){
    f.video.muted=stageMuted||obscured()||f.muted;
    f.audio.disabled=f.volume.disabled=stageMuted;
    f.audio.textContent=stageMuted?'已静音':f.muted?'开声':'静音';
    f.audio.classList.toggle('audible',!stageMuted&&!f.muted);
    f.audio.title=stageMuted?'请先点击剧场的「全恢复」':f.muted?'开启此画面的声音':'静音此画面';
  }
  function toggleStageMute(){
    if(!slots.size)return;
    stageMuted=!stageMuted;
    for(const f of slots.values())syncAudio(f);
    renderTransport();
    updateMusic();
    api.screenControl({cmd:'stageMute',value:stageMuted});
    sound.sync();
  }
  let tour=null;
  const prefs=$('showOptions');
  const panel=()=>wall||obscured();
  function syncEffects(){
    effects.sync(slots.size&&!panel()?box.dataset.fx:'none',paused);
  }
  const routeBadge=$('routeBadge'),routeHint=routeBadge.title;
  let primary=null,nextTune;
  function updatePrimary(){
    const active=slots.size&&!obscured()&&(!wall||lens)&&!paused&&!tour&&!document.hidden;
    const id=active?lens?.f.id??mainScreen(slots,mode==='music'?'focus':mode,focus,stage.clientWidth,stage.clientHeight,primary):null;
    if(primary!==id){
      slots.get(primary)?.root.removeAttribute('data-primary');
      slots.get(id)?.root.setAttribute('data-primary','true');
      primary=id;
    }
    const main=slots.get(id),streams=[];
    const focused=id!=null&&(lens?.f.id===id||(mode==='focus'||mode==='music')&&id===focus);
    let queued=0;
    for(const f of slots.values()){
      if(f.queued)queued++;
      if(active&&f.current&&!f.web&&!f.paused){
        const health=streamHealth(f);
        if(focused&&f===main&&!f.seeking&&f.video.readyState>=2)
          health.position=(f.current.start||0)+f.video.currentTime;
        streams.push(health);
      }
    }
    const status=main?'主画面 · '+main.title+' · '+(main.web?(main.webHeight?main.webHeight+'p · 原站画质':'原站画质'):main.queued?'等待启动':
      main.effective?'最高 '+main.effective+'p':'准备中'):'按画面位置、带宽和播放流畅度分配画质';
    routeBadge.title=routeHint+'\n'+status+(queued?' · '+queued+' 路排队':'');
    if(slots.size)api.tuneScreens({primary,focused,streams,network:navigator.connection?.downlink}).catch(()=>{});
  }
  function scheduleTune(delay=200){
    clearTimeout(nextTune);
    if(!slots.size){primary=null;routeBadge.title=routeHint;return;}
    nextTune=setTimeout(()=>{updatePrimary();scheduleTune(2400);},delay);
  }
  function finishFold(){
    clearTimeout(folding);folding=0;
    box.classList.remove('folding');
  }
  function fold(value){
    restoreLens();
    finishFold();
    hidden=value;
    if(value)for(const f of slots.values())f.root.classList.remove('picked');
    if(value&&motion.matches&&!box.hidden){
      // Pause audio now. Keep the same mounted players visible only long
      // enough for the exit animation, then collapse the full control bar.
      box.classList.add('folding');
      folding=setTimeout(()=>{finishFold();resize();},230);
    }
    resize();
  }
  function resize(){
    const visible=activePage()&&!suspended;
    if(folding&&(!hidden||!visible))finishFold();
    if(!visible&&(lens||retreat))restoreLens();
    const inactive=obscured();
    sound.sync();
    if(inactive!==away){
      away=inactive;
      for(const f of slots.values())syncPlayback(f);
    }
    box.hidden=!activated||!visible;
    stage.hidden=(inactive&&!folding)||!slots.size;
    tools.hidden=box.hidden;
    tools.classList.toggle('idle',!slots.size);
    tools.classList.toggle('compact',hidden&&!folding);
    $('pauseAll').disabled=$('stageMute').disabled=!slots.size;
    syncQuickOpen();
    if(inactive)closeOptions();
    if(inactive||wall){closeChoices();finishDrag();}
    $('hall').title=hidden?'显示光影剧场':'隐藏并暂停、静音所有画面';
    $('floatCount').textContent=slots.size;
    const limit=watchConfig?.limit||15;
    $('floatCount').dataset.limit=limit;
    $('floatCount').classList.toggle('over-limit',slots.size>limit);
    $('hall').setAttribute('aria-expanded',String(!hidden));
    routeBadge.setAttribute('aria-label','当前 '+slots.size+' 路，'+(slots.size>limit?'已超过':'')+'建议上限 '+limit+' 路');
    renderTransport();
    $('wallMode').setAttribute('aria-pressed',String(!!wall));
    updateSort();
    handle.disabled=clearing||!slots.size;
    if(!slots.size)cancelSlide();
    box.dataset.mode=wall?'wall':mode;
    describeCycle($('cycleLayout'),'布局',slots.size?names:layoutsOnly,box.dataset.mode);
    wallHost.hidden=!wall||inactive&&!folding;
    syncShield();
    syncEffects();
    fitDock();
    configureWall();updateMusic();
    if(!prefs.hidden)modeOptions();
    for(const b of tools.querySelectorAll('[data-layout]'))b.setAttribute('aria-pressed',String(!wall&&b.dataset.layout===mode));
    if(raf)cancelAnimationFrame(raf);
    raf=0;draw(performance.now());scheduleTune();
  }
  function schedule(){
    if(!raf&&slots.size&&!panel())raf=requestAnimationFrame(draw);
  }
  // Give each moving screen its own elapsed time. A hovered screen retains
  // its lane position while the remaining screens keep their normal velocity.
  function holdLane(f){
    if(mode==='danmaku'&&!lens&&!retreat&&!panel()&&f.heldAt==null){
      f.heldAt=seconds;
      f.root.classList.add('held');
      schedule();
    }
  }
  function releaseLane(f){
    if(f.heldAt==null)return;
    f.lag+=seconds-f.heldAt;
    f.heldAt=null;
    f.root.classList.remove('held');
    schedule();
  }
  function resetSpin(){
    clearTimeout(spinTimer);spinTimer=0;
    delete stage.dataset.hold;
  }
  function holdSpin(){
    resetSpin();
    stage.dataset.hold='true';
    spinTimer=setTimeout(()=>{resetSpin();prev=0;schedule();},options.spinDelay*1000);
  }
  let retreat=null;
  const hoverZoom={free:recall('freeHoverZoom')!=='no',grid:recall('gridHoverZoom')!=='no'};
  const hover=createTheaterHover({
    current:()=>lens,returning:()=>!!retreat,
    canOpen:f=>hoverZoom[mode]&&!panel()&&!lens&&!retreat&&!drag&&!tour&&!paused&&
      !picker&&prefs.hidden&&slots.get(f.id)===f&&!!f.current&&!f.root.classList.contains('web-full'),
    open:(f,x,y)=>enlarge(f,undefined,undefined,{x,y}),
    close:()=>restoreLens(true),
    onEnter:root=>{
      const f=slots.get(Number(root.dataset.screen))??slots.get(root.dataset.screen);
      if(f){clearTimeout(soundLeave);sound.enter(f.id);}
    }
  });
  function finishRetreat(){
    if(!retreat)return;
    const {f,cancel}=retreat;
    retreat=null;
    cancel?.();delete stage.dataset.returning;
    releaseLane(f);
    prev=0;schedule();
  }
  function restoreLens(animate=false){
    if(retreat&&!animate)finishRetreat();
    hover.reset(!!lens);
    if(!lens)return;
    const {f,ghost,cancel,kind}=lens;
    const from=animate&&f.root.getBoundingClientRect();
    lens=null;
    sound.sync();
    ghost?.remove();cancel?.();
    if(animate){
      retreat={f,random:kind==='danmaku'};
      stage.dataset.returning=kind;
      f.root.dataset.flight='out';
    }else releaseLane(f);
    stage.removeAttribute('data-enlarged');
    beam.hidden=true;
    f.root.classList.remove('enlarged');
    f.restore.hidden=true;
    if(wall){
      capture?.project(null);
      wall.project(null);
    }
    prev=0;resize();scheduleTune(0);
    if(animate&&retreat){
      const trip=retreat;
      trip.cancel=animateProjector(stage,f.root,from,'out',kind,finishRetreat);
    }
  }
  // Rejoin at a random phase in this lane. Prefer an unobstructed landing
  // over a tile already on screen and leave the other lanes' clocks intact.
  function rejoinLane(w,h,clocks){
    const f=retreat.f,i=order.indexOf(f.id);
    retreat.random=false;
    if(i<0)return;
    const base=clocks[i];
    let best=base,score=-Infinity;
    for(let n=0;n<16;n++){
      clocks[i]=base+1+Math.random()*21;
      const frames=layouts.draw(mode,order.length,w,h,scale,0,seconds,order,{gap:options.danmakuGap,clocks,direction});
      const tile=frames[i];
      let room=Math.min(tile.x,w-tile.x-tile.w);
      for(const other of frames){
        if(other===tile||other.y+other.h<=tile.y||other.y>=tile.y+tile.h)continue;
        room=Math.min(room,Math.max(other.x-tile.x-tile.w,tile.x-other.x-other.w));
      }
      if(room>score){score=room;best=clocks[i];}
      if(room>=8)break;
    }
    f.lag-=best-base;clocks[i]=best;
  }
  function playProjected(f,at,queueIndex){
    sound.sync();
    // Pause-all also marks each individual lane. Resume this selection only.
    paused=false;
    f.paused=false;f.toggle.textContent='Ⅱ';
    if(Number.isInteger(queueIndex)&&queueIndex!==f.queueIndex){
      controls(f.id,'replayShot',{queueIndex,at});return;
    }
    if(f.ended){controls(f.id,'retry');return;}
    if(!f.current)return;
    if(Number.isFinite(at)){
      if(f.web||f.current.duration){
        controls(f.id,'seek',at,f.current.seq);
        if(!f.web)return;
      }else if(f.localSeek)f.video.currentTime=Math.max(0,at-f.current.start);
    }
    syncPlayback(f);
  }
  function enlarge(f,at,queueIndex,auto=null){
    if(lens||retreat||obscured()||(!wall&&(!f.rect||(!auto&&!['globe','danmaku'].includes(mode)))))return;
    hover.reset();clearTimeout(soundLeave);
    const from=f.root.getBoundingClientRect();
    const planet=!wall&&mode==='globe';
    const current=lens={f,from,auto,kind:wall?'wall':mode};
    stage.dataset.enlarged=wall?'wall':mode;
    if(wall){
      capture?.project(f);
      wall.project(f);
    }else if(planet){
      resetSpin();
      // Keep a small still on the sphere. The real player stays mounted and
      // takes over the projection, so site players never have to navigate.
      const ghost=current.ghost=node('div','projected-origin');
      ghost.setAttribute('aria-hidden','true');
      $('screens').append(ghost);
      paint(ghost.style,f.rect);
      void ghost.offsetWidth;
      if(f.web){
        const seq=f.current.seq;
        api.captureFrame({id:f.id,seq}).then(frame=>{
          if(current!==lens||!frame?.url||f.current?.seq!==seq)return;
          const img=node('img');img.src=frame.url;ghost.append(img);
        }).catch(()=>{});
      }else if(f.video.readyState>=2){
        const still=node('canvas');still.width=320;still.height=180;
        still.getContext('2d').drawImage(f.video,0,0,320,180);
        ghost.append(still);
      }
      beam.hidden=false;
    }else if(!auto&&f.heldAt==null)f.heldAt=seconds;
    f.root.classList.add('enlarged');
    f.restore.hidden=false;
    f.restore.title=auto?'缩回原位':wall?'回到截图墙':planet?'回到星球':'回到弹幕';
    f.restore.setAttribute('aria-label',f.restore.title);
    playProjected(f,at,queueIndex);
    resize();scheduleTune(0);
    if(auto){
      const r=current.to=f.root.getBoundingClientRect();
      current.arrived=auto.x>=r.left&&auto.x<r.right&&auto.y>=r.top&&auto.y<r.bottom;
    }
    current.cancel=animateProjector(stage,f.root,from,'in',current.kind);
  }
  function projectionPose(r,w,h,k){
    const cx=w*.79+(r.x+r.w/2-w/2)*k,cy=h/2+(r.y+r.h/2-h/2)*k;
    return {...r,x:cx-r.w/2,y:cy-r.h/2,matrix:r.matrix.map(v=>v*k)};
  }
  function paint(s,r){
    s.visibility=r.opacity>0?'':'hidden';
    s.transform=r.matrix?'matrix('+[...r.matrix,r.x,r.y].join(',')+')':'translate3d('+r.x+'px,'+r.y+'px,0)';
    s.width=r.w+'px';s.height=r.h+'px';s.zIndex=r.z;s.opacity=r.opacity;
  }
  function updateOrder(){
    if(mode==='free'&&direction!=='random')order=[...slots.keys()];
  }
  function finishDrag(){
    if(!drag||drag.spin)return;
    const {root,pointer}=drag;
    drag=null;
    root.classList.remove('sizing');
    root.style.cursor='';
    if(root.hasPointerCapture(pointer))root.releasePointerCapture(pointer);
  }
  window.addEventListener('blur',finishDrag);
  function handleDrag(f,e){
    const {start,edge,x,y,width,height}=drag;
    const dx=e.clientX-x,dy=e.clientY-y;
    if(!edge){
      f.xy={...f.xy,x:start.x+dx,y:start.y+dy};
      return;
    }
    // Anchor the opposite edges. A densely packed tile may already be
    // smaller than the usable minimum, so never snap it larger on contact.
    const minW=Math.min(160,start.w),minH=Math.min(96,start.h);
    let left=start.x,right=left+start.w,top=start.y,bottom=top+start.h;
    if(edge.includes('w'))left=cap(left+dx,0,right-minW);
    if(edge.includes('e'))right=cap(right+dx,left+minW,width);
    if(edge.includes('n'))top=cap(top+dy,0,bottom-minH);
    if(edge.includes('s'))bottom=cap(bottom+dy,top+minH,height);
    // Keep the global size slider effective after manual adjustment.
    f.xy={x:left,y:top,w:(right-left)/scale,h:(bottom-top)/scale};
  }
  function clearPlacement(){
    finishDrag();
    for(const f of slots.values()){f.xy=null;f.layer=null;}
  }
  function draw(t){
    const rafFrame=!!raf;
    raf=0;
    if(clearing||!slots.size||panel())return;
    const w=stage.clientWidth,h=stage.clientHeight;
    if(!w||!h)return;
    if(drag&&!drag.spin&&(drag.width!==w||drag.height!==h))finishDrag();
    if(mode==='music'){
      const view=music.position();
      for(const f of slots.values()){
        const current=f.id===focus;
        const r=current?view:{x:0,y:0,w:320,h:180,opacity:0,z:0};
        f.root.classList.remove('satellite','compactVideo','spotlight');
        f.root.classList.toggle('music-main',current);
        f.root.inert=!current;
        f.rect=r;paint(f.root.style,r);
      }
      return;
    }
    const spin=mode==='globe'&&!drag?.spin&&!lens&&!retreat&&!spinTimer;
    // Bound animation work across many simultaneous decoders. Keep the
    // simulation clock in real time and paint interactive changes immediately.
    if(rafFrame&&prev&&slots.size>=8&&!drag&&!lens&&!retreat&&!paused&&(spin||mode==='danmaku')&&t-prev<30){schedule();return;}
    if(!paused&&(spin||mode==='danmaku'))seconds+=Math.min(80,t-(prev||t))/1000*rate;
    prev=t;
    const clocks=mode==='danmaku'?order.map(id=>{
      const f=slots.get(id);
      return (f.heldAt??seconds)-f.lag;
    }):null;
    if(retreat?.random&&clocks)rejoinLane(w,h,clocks);
    const rects=layouts.draw(mode,order.length,w,h,mode==='focus'?scale*options.focusSize/100:scale,
      Math.max(0,order.indexOf(focus)),seconds,order,{gap:options[mode+'Gap'],clocks,direction});
    const k=Math.min(.8,w*.395/Math.min(w,h));
    if(mode==='globe'&&lens){
      stage.style.setProperty('--earth-scale',k);
      stage.style.setProperty('--earth-shift',w*.29+'px');
    }
    let visible=0;
    order.forEach((id,i)=>{
      const f=slots.get(id);
      let r=rects[i];
      if(mode==='free'){
        r={...r,z:f.layer||r.z};
        if(f.xy?.w){r.w=Math.min(w,f.xy.w*scale);r.h=Math.min(h,f.xy.h*scale);}
        if(f.xy){r.x=cap(f.xy.x,0,w-r.w);r.y=cap(f.xy.y,0,h-r.h);}
      }
      if(r.opacity>0)visible++;
      if(lens){
        const planet=mode==='globe';
        if(planet)r=projectionPose(r,w,h,k);
        if(f===lens.f){
          if(planet){
            paint(lens.ghost.style,r);
            beam.style.setProperty('--origin-x',(r.x+r.w/2)+'px');
            beam.style.setProperty('--origin-y',(r.y+r.h/2)+'px');
          }
          const width=lens.auto?Math.min(w*.96,h*.96*16/9,Math.max(w*.70,lens.from.width*1.12)):
            Math.min(w*(planet?.535:options.zoomWidth/100),h*.87*16/9);
          r={w:width,h:width*9/16,x:(planet?w*.295:w/2)-width/2,y:(h-width*9/16)/2,opacity:1,z:2002};
          if(planet){
            beam.style.setProperty('--edge',(r.x+r.w)+'px');
            beam.style.setProperty('--high',r.y+'px');
            beam.style.setProperty('--low',(r.y+r.h)+'px');
          }
        }
      }
      if(f.heldAt!=null&&lens?.f!==f)r={...r,z:1500};
      paint(f.root.style,r);
      f.root.classList.toggle('spotlight',mode==='focus'&&id===focus);
      f.root.classList.toggle('compactVideo',r.w<250||r.h<152);
      f.root.classList.toggle('satellite',mode==='focus'&&id!==focus);
      f.rect=r;
    });
    if(mode==='globe'){
      const label='正面 '+visible+' / '+order.length;
      if($('frontCount').textContent!==label)$('frontCount').textContent=label;
    }
    if(!paused&&(spin||mode==='danmaku'))schedule();
  }
  function layout(value,picked){
    finishDrag();
    restoreLens();
    closeChoices();
    resetSpin();
    for(const f of slots.values())releaseLane(f);
    blockTap=false;
    if(view==='browser')select(pages.has(currentId)?'result':'home',currentId);
    if(wall)leaveWall();
    if(mode==='music'&&value!=='music')for(const f of slots.values()){
      f.root.classList.remove('music-main');f.root.inert=false;
    }
    mode=value;hidden=false;drag=null;prev=0;
    if(mode==='focus'){
      focus=picked??order[Math.floor(Math.random()*order.length)];
      sound.sync();
    }
    if(mode==='music'){
      layouts.destroy();
      const f=slots.get(picked)??slots.get(focus)??[...slots.values()].find(x=>!x.muted)??slots.get(order[0]);
      if(f){focus=f.id;playProjected(f);}
    }
    if(mode==='free'){layouts.scatter();clearPlacement();}
    updateOrder();
    resize();
  }
  function choose(f){
    layout('focus',f.id);
    f.root.classList.remove('picked');void f.root.offsetWidth;f.root.classList.add('picked');
  }
  function syncPlayback(f) {
    const covered=obscured(),hold=covered||f.paused||paused||!!f.musicHold;
    f.video.muted=stageMuted||covered||f.muted;
    if(!f.current)return;
    if(f.web){
      f.web.transportChanged();
      controls(f.id,'wallMute',covered,f.current.seq);
    }
    api.screenControl({id:f.id,cmd:'pause',value:hold,seq:f.current.seq,
      canResume:!!f.web&&f.paused&&!covered&&!paused});
    if(hold){clearTimeout(f.stall);f.video.pause();}
    else play(f);
  }
  function pauseOne(f,value){
    f.paused=value;f.toggle.textContent=value?'▶':'Ⅱ';
    syncPlayback(f);sound.sync();
    if(inMusic()&&focus===f.id)updateMusic();
  }
  function pauseAll(value){
    paused=value;
    for(const f of slots.values())pauseOne(f,value);
    resize();
  }
  function play(f){
    if(!f.current||f.web||obscured()||f.paused||paused||f.musicHold)return;
    const seq=f.current.seq;
    f.video.play().catch(e=>{
      if(seq===f.current?.seq&&!f.paused&&!obscured()&&e.name!=='AbortError')controls(f.id,'error',null,seq);
    });
  }
  function message(f,text,failed=false){
    f.notice.hidden=!text;f.label.textContent=text||'';f.retry.hidden=!failed;
    f.label.title=f.label.textContent;
    f.systemMagnet.hidden=!failed||!f.magnet||text==='播放结束';
  }
  function reset(f){
    f.web?.destroy();f.web=null;
    f.ended=false;f.current=null;f.playing=false;f.sample=null;f.seeking=false;f.localSeek=false;clearTimeout(f.stall);
    f.video.pause();f.video.removeAttribute('src');f.video.load();f.timing.textContent='';
    f.seek.disabled=true;f.seek.min=0;f.seek.value=0;f.sliders.hidden=true;
  }
  function timeline(f,pos,duration,min=0){
    if(f.seeking)return;
    f.seek.disabled=!(duration>min);
    f.seek.min=min;f.seek.max=duration||1;f.seek.value=pos;
    f.timing.textContent=stamp(pos)+(duration?' / '+stamp(duration):'');
    f.seek.title=duration?f.timing.textContent:'当前片源不支持拖动';
    f.seek.setAttribute('aria-valuetext',f.timing.textContent);
  }
  function create(id,{title,personal}){
    if(slots.has(id))return;
    if(!activated){activated=true;remember('activated','yes');}
    restoreLens();
    if(wall)leaveWall();
    const root=node('section','projector'),video=node('video'),header=node('header'),bar=node('footer');
    video.playsInline=true;video.preload='auto';video.muted=true;video.crossOrigin='anonymous';
    root.dataset.screen=id;
    const command=(cmd,value,seq)=>controls(id,cmd,value,seq);
    const f={id,title,root,personal,video,paused,muted:true,seq:0,last:0,lag:0};
    f.name=node('strong','',title);
    f.kind=node('b','','放映中');
    const center=btn('',()=>mode==='globe'||mode==='danmaku'?enlarge(f):choose(f),'','expand');
    center.classList.add('screen-expand');center.title='放大播放';
    center.setAttribute('aria-label',center.title);
    const restore=f.restore=btn('',()=>{if(lens?.f===f)restoreLens(true);},'screen-restore','contract');
    restore.append(node('span','','缩回'));restore.hidden=true;
    const close=f.close=btn('',()=>command('close'),'screen-close','close');
    close.title='关闭此视频';close.setAttribute('aria-label',close.title);
    header.append(f.kind,f.name,center,restore,close);
    f.notice=node('div','screenMessage');f.label=node('span','','连接片源…');
    f.retry=btn('重试',()=>command('retry'));f.retry.hidden=true;
    f.systemMagnet=createMagnetOpener(()=>f.magnet&&slots.get(f.id)===f?{screen:f.id}:null);
    f.notice.append(f.label,f.retry,f.systemMagnet);
    f.toggle=btn(paused?'▶':'Ⅱ',()=>{
      if(paused){paused=false;resize();}
      pauseOne(f,!f.paused);
    });f.toggle.title='播放或暂停';
    f.toggle.setAttribute('aria-label','播放或暂停');
    f.audio=btn('开声',()=>command('mute'));
    f.source=btn('换源',()=>command('source'),'screen-source');f.next=btn('下一部',()=>command('next'));
    f.original=btn('原页播放',()=>command('original'),'screen-original');
    f.original.title='在此小窗打开影片原页播放';
    f.source.hidden=f.original.hidden=f.next.hidden=true;
    close.before(f.source,f.original);
    f.timing=node('span','filmTime');
    f.quality=$('floatQuality').cloneNode(true);f.quality.removeAttribute('id');f.quality.title='本画面画质';
    f.quality.onchange=()=>command('quality',f.quality.value);
    f.seek=node('input','film-seek');f.seek.type='range';f.seek.min=0;f.seek.step=0.1;f.seek.disabled=true;f.seek.value=0;
    f.seek.setAttribute('aria-label','跳转播放时间');
    f.seek.oninput=()=>{f.seeking=true;f.timing.textContent=stamp(f.seek.value);};
    f.seek.onpointercancel=f.seek.onblur=()=>{f.seeking=false;};
    f.seek.onchange=()=>{
      f.seeking=false;
      if(!f.current||f.seek.disabled)return;
      if(f.localSeek)video.currentTime=f.seek.valueAsNumber-f.current.start;
      else command('seek',f.seek.valueAsNumber,f.current.seq);
    };
    f.volume=node('input','film-volume');f.volume.type='range';
    f.volume.min=0;f.volume.max=1;f.volume.step=.01;f.volume.value=0;
    f.volume.setAttribute('aria-label','画面音量');f.volume.title='调整音量并让此画面出声';
    f.volume.oninput=()=>{
      if(!f.current||stageMuted)return;
      const level=f.volume.valueAsNumber;
      if(f.web)return f.web.volume(level);
      if(level>0)video.volume=level;
      if(f.muted===(level>0))command(level?'listen':'mute');
    };
    f.sliders=node('div','film-sliders');f.sliders.hidden=true;
    f.sliders.append(f.seek,f.timing,node('span','volume-symbol','音量'),f.volume);
    f.progress=p=>{
      f.sliders.hidden=!p;
      if(!p)return;
      timeline(f,p.time,p.duration,p.start);
      if(!f.volume.matches(':active'))f.volume.value=f.muted?0:p.volume;
      if(inMusic()&&focus===id){
        if(p.ended&&!f.ended&&!paused){f.ended=true;if(music.ended(f))return;}
        if(!p.ended)f.ended=false;
      }
      if(p.ended&&lens?.f===f&&!paused&&!obscured()){
        // Natural completion only. A pause in the site's own controls stays paused.
        if(!lens.replaying){
          lens.replaying=true;
          controls(f.id,'seek',0,f.current.seq);
          pauseOne(f,false);
        }
        return;
      }
      if(lens?.f===f&&!p.ended)lens.replaying=false;
      if(!paused&&!obscured()&&!f.musicHold&&f.paused!==p.paused){
        f.paused=p.paused;f.toggle.textContent=p.paused?'▶':'Ⅱ';sound.sync();
        if(inMusic()&&focus===id)updateMusic();
      }
    };
    f.toggle.classList.add('quick-action');f.audio.classList.add('quick-action');
    bar.append(f.toggle,f.audio,f.sliders,f.next,f.quality);
    root.append(video,header,f.notice,bar);
    window.apiToolsUI?.rotation(f);
    for(const edge of ['n','e','s','w','nw','ne','sw','se']){
      const grip=node('i','resize-edge');
      grip.dataset.edge=edge;
      grip.title='拖动调整画面大小';
      root.append(grip);
    }
    root.onpointerenter=e=>{holdLane(f);hover.enter(f,e);};
    root.onpointerleave=e=>{
      if(lens?.f!==f&&retreat?.f!==f)releaseLane(f);
      if(!hover.leave(f,e))return;
      // Crossing a narrow gutter or a webview boundary should not briefly
      // open every audio gate between two hovered windows.
      clearTimeout(soundLeave);soundLeave=setTimeout(()=>sound.leave(id),55);
    };
    root.addEventListener('click',e=>{
      if(wall||e.target.closest('button,select,input'))return;
      if(mode==='globe'&&blockTap){blockTap=false;e.preventDefault();e.stopImmediatePropagation();return;}
      if(!lens&&(mode==='danmaku'||mode==='globe')&&!e.target.closest('button,select,input')){
        e.preventDefault();e.stopImmediatePropagation();enlarge(f);return;
      }
      if(mode==='focus'&&focus!==id){e.preventDefault();e.stopImmediatePropagation();choose(f);}
    },true);
    root.onpointerdown=e=>{
      if(lens||retreat||!freeOrder()||obscured()||drag||e.button!==0||!f.rect||e.target.closest('button,select,input'))return;
      const edge=e.target.dataset.edge;
      if(edge){
        e.preventDefault();
        root.classList.add('sizing');
        root.style.cursor=edge+'-resize';
      }
      f.layer=++layer;root.setPointerCapture(e.pointerId);
      drag={id,root,pointer:e.pointerId,edge,start:f.rect,x:e.clientX,y:e.clientY,
        width:stage.clientWidth,height:stage.clientHeight};
      schedule();
    };
    root.onpointermove=e=>{
      hover.offer(f,e);
      if(drag?.id!==id||drag.pointer!==e.pointerId)return;
      handleDrag(f,e);schedule();
    };
    root.onpointerup=root.onpointercancel=root.onlostpointercapture=e=>{
      if(drag?.id===id&&drag.pointer===e.pointerId)finishDrag();
    };
    video.ondblclick=()=>{if(!lens)choose(f);};
    video.onplaying=()=>{
      if(!f.current)return;
      if(obscured()||paused||f.paused){video.pause();return;}
      f.playing=true;sound.sync();
      clearTimeout(f.stall);message(f,'');command('playing',null,f.current.seq);parkSong(f);
    };
    video.onwaiting=()=>{
      if(!f.current||video.paused)return;
      const seq=f.current.seq;
      message(f,'正在缓冲…');clearTimeout(f.stall);
      f.stall=setTimeout(()=>{if(seq===f.current?.seq&&!video.paused&&!obscured())command('error',null,seq);},25000);
    };
    video.onended=()=>{
      const cur=f.current;
      if(!cur||f.web||!video.ended||video.currentSrc!==cur.url)return;
      if(cur.duration&&cur.start+video.currentTime+3<cur.duration)return command('error',null,cur.seq);
      if(inMusic()&&focus===id&&music.auto&&slots.size>1){
        command('ended',null,cur.seq);music.ended(f);return;
      }
      if(lens?.f===f||inMusic()&&focus===id&&music.auto){
        if(cur.duration)return command('seek',0,cur.seq);
        video.currentTime=0;play(f);return;
      }
      // Short clips must not turn into an end card halfway through the tour.
      if(cur.duration&&(tour?.includes(id)||wall&&f.next.hidden))return command('seek',0,cur.seq);
      command('ended',null,cur.seq);
    };
    video.onerror=()=>{if(f.current&&video.error&&f.current.url===video.currentSrc)command('error',null,f.current.seq);};
    video.onloadedmetadata=video.ondurationchange=video.ontimeupdate=()=>{
      if(!f.current||f.web||f.seeking)return;
      const pos=video.currentTime+f.current.start;
      // Direct files can expose an HTML seek range even when the engine
      // could not probe duration. Transcoded streams still seek via restart.
      f.localSeek=!f.current.duration&&Number.isFinite(video.duration)&&video.seekable.length>0;
      timeline(f,pos,f.localSeek?f.current.start+video.seekable.end(video.seekable.length-1):f.current.duration,
        f.localSeek?f.current.start+video.seekable.start(0):0);
      if(Date.now()-f.last>850){command('position',pos,f.current.seq);f.last=Date.now();}
    };
    syncAudio(f);
    slots.set(id,f);order.push(id);$('screens').append(root);
    if(mode==='free'&&direction==='random'&&slots.size>=5)clearPlacement();
    updateOrder();
    if(!suspended)hidden=false;
    if((mode==='focus'||mode==='music')&&!focus)focus=id;
    resize();
  }
  function receive({id,event,data}){
    if(event==='create')return create(id,data);
    const f=slots.get(id);if(!f)return;
    if(event==='close'){
      if(drag?.id===id)finishDrag();
      if(tour?.[0]===id)endTour(false);
      if(lens?.f===f||retreat?.f===f)restoreLens();
      reset(f);f.root.remove();slots.delete(id);order=order.filter(k=>k!==id);
      if(focus===id){focus=order[0];if(!clearing&&mode==='music'&&focus!=null&&!paused&&!obscured())pickSong(slots.get(focus));}
      if(mode==='free'&&direction==='random'&&slots.size>=4)clearPlacement();
      if(!slots.size){
        for(const page of pages.values()){page.quickCursor=null;page.quickEpoch=Symbol();}
        stageMuted=false;
        showIntro.finish();paused=false;hidden=false;focus=null;mode='free';resetSpin();layouts.destroy();
      }
      updateOrder();
      if(wall)leaveWall();
      resize();return;
    }
    if(event==='webStatus'&&data.seq===f.current?.seq)f.web?.surface(data);
    if(event==='webResumed'&&f.web&&data===f.current?.seq&&!paused&&!obscured()){
      f.paused=false;f.toggle.textContent='Ⅱ';sound.sync();
    }
    if(event==='guestPlaying'&&data===f.current?.seq&&f.web){f.playing=true;sound.sync();parkSong(f);}
    if(event==='soundPreference'){
      f.quiet=data;
      if(f.quiet)sound.sync();else sound.prefer(id);
    }
    if(event==='info'){
      f.rotateInfo?.(data);
      f.name.textContent=f.title=data.title;f.name.title=data.title+' · '+(data.name||'');
      f.source.hidden=data.count<2&&!data.original;
      f.source.title=data.original?'返回常规片源':'片源 '+data.index+' / '+data.count;
      f.original.hidden=!data.canOriginal||!!data.original;
      f.queueIndex=data.queueIndex;f.next.hidden=!data.shuffle;f.next.title='随机下一部 · '+data.available+' 部';
      if(!f.web)f.kind.textContent=data.original?'原页':data.shuffle?'随心看':data.kind;
      f.originalMagnet=!!data.originalMagnet;
      f.magnet=data.kind==='磁力'||f.originalMagnet;
      if(!f.magnet)f.systemMagnet.hidden=true;
      f.effective=data.effective;f.queued=!!data.queued;
      f.quality.value=data.adaptive?'auto':data.quality;
      f.quality.options[0].textContent=data.adaptive&&data.effective?'自动 '+data.effective+'p':'自适应';
    }
    if(event==='mute'||event==='info'){
      f.muted=event==='mute'?data:data.muted;
      syncAudio(f);
      if(!f.web)f.volume.value=f.muted?0:f.video.volume;
    }
    if(event==='reset'){reset(f);capture?.reset(f);}
    if(event==='loading')message(f,data||'正在连接…');
    if(event==='failed'){
      reset(f);f.ended=data==='播放结束';sound.sync();message(f,data,true);
      if(f.ended&&lens?.f===f&&!paused&&!obscured())controls(f.id,'retry');
    }
    if(event==='web'){
      f.current=data;
      f.web=showWeb.mount(f,id,data.seq,data);
      if(wall)capture?.ready(f);
      // A source switch may have started while hidden and finished after returning.
      if(data.wallMuted||obscured()||paused||f.paused)syncPlayback(f);
    }
    if(event==='video'){
      f.current=data;f.seeking=false;message(f,'正在缓冲…');
      f.sliders.hidden=false;timeline(f,data.start,data.duration);
      f.video.src=data.url;
      if(wall){capture?.ready(f);message(f,'');}
      if(obscured()||paused||f.paused){syncPlayback(f);message(f,'');}
      else play(f);
    }
    if(inMusic()&&['reset','failed','info','web','video','webResumed'].includes(event))updateMusic();
  }
  function leaveWall(){
    restoreLens();
    capture?.destroy();capture=null;
    wall?.destroy();wall=null;wallHost.hidden=true;wallHost.replaceChildren();
    for(const f of slots.values())if(f.current)syncPlayback(f);
    resize();
  }
  function configureWall(){
    wall?.configure({scale,rate,max:watchConfig.wallLimit,paused:paused||obscured()});
    capture?.configure(watchConfig);startCapture();
  }
  function startCapture(){
    capture?.sync(paused||obscured(),!capturing);
  }
  function openWall(){
    if(wall)return;
    if(!slots.size){openOptions('wall');return;}
    if(mode==='music')layout('free');
    restoreLens();
    finishDrag();drag=null;blockTap=false;
    resetSpin();
    for(const f of slots.values())releaseLane(f);
    if(view==='browser')select(pages.has(currentId)?'result':'home',currentId);
    hidden=false;capturing=true;
    wallHost.hidden=false;
    const screens=order.map(id=>slots.get(id));
    for(const f of screens)clearTimeout(f.stall);
    wall=createWall(wallHost,{onPick:enlarge,onBack:leaveWall,
      screens,limit:watchConfig.wallLimit,
      onCapture:enabled=>{capturing=enabled;startCapture();}});
    resize();
    wall.measure();
    capture=createWallCapture({screens,wall,previews,controls,request:api.captureFrame,config:watchConfig});
    startCapture();
  }
  function openQuick(){
    if(!slots.size)return;
    if(wall)leaveWall();
    if(paused)pauseAll(false);
    layout('free');
  }
  function closeOptions(){
    prefs.hidden=true;$('playOptions').setAttribute('aria-expanded','false');
  }
  function soundOptions(key){
    if(!soundPrefs[key])return;
    const all=$(key+'AllSound'),rotate=$(key+'RotateSound');
    rotate.disabled=all.disabled||all.checked;
    $(key+'SoundSeconds').disabled=rotate.disabled||!rotate.checked;
    all.closest('[data-for]').querySelector('p').textContent='悬停时只听当前窗口，移开后'+
      (all.checked?'恢复全部声音。':rotate.checked?'在播放中的窗口之间随机轮换。':'继续听最后选中的窗口。');
  }
  for(const key in soundPrefs){
    $(key+'AllSound').onchange=$(key+'RotateSound').onchange=()=>soundOptions(key);
  }
  function modeOptions(current=wall?'wall':mode){
    prefs.dataset.for=current;
    $('modeLabel').textContent=names[current]+' · 专属设置';
    const speed={globe:'星球自转速度',danmaku:'弹幕移动速度',wall:'截图墙滚动速度'}[current];
    $('speedLabel').hidden=!speed;
    $('speedLabel').firstElementChild.textContent=speed||'';
    for(const section of prefs.querySelectorAll('[data-for]')){
      section.hidden=section.dataset.for!==current;
      for(const input of section.querySelectorAll('input'))input.disabled=section.hidden;
    }
    soundOptions(current);
    $('jumpNow').disabled=!!wall||paused||!slots.size;
  }
  function openOptions(current){
    closeChoices();
    $('motionSpeed').value=String(rate);
    for(const key in options)$(key).value=options[key];
    for(const key in soundPrefs){
      $(key+'HoverZoom').checked=hoverZoom[key];
      $(key+'AllSound').checked=soundPrefs[key].all;
      $(key+'RotateSound').checked=soundPrefs[key].rotate;
    }
    $('musicAuto').checked=recall('musicAuto')!=='no';
    $('stageWallLimit').value=watchConfig.wallLimit;
    $('wallMinSeconds').value=watchConfig.wallMinSeconds;
    $('wallMaxSeconds').value=watchConfig.wallMaxSeconds;
    $('wallRandom').checked=watchConfig.wallRandom;
    $('wallMaxSeconds').setCustomValidity('');
    modeOptions(current);
    for(const k of ['randomStart','jumpEnabled'])$(k).checked=watchConfig[k];
    for(const k of ['jumpMinutes','jumpPercent'])$(k).value=watchConfig[k];
    prefs.hidden=false;$('playOptions').setAttribute('aria-expanded','true');
  }
  $('playOptions').onclick=()=>prefs.hidden?openOptions():closeOptions();
  $('wallMinSeconds').oninput=$('wallMaxSeconds').oninput=()=>{
    $('wallMaxSeconds').setCustomValidity($('wallMinSeconds').valueAsNumber>$('wallMaxSeconds').valueAsNumber?'最长间隔应大于或等于最短间隔':'');
  };
  $('dismissOptions').onclick=closeOptions;
  $('allOptions').onclick=()=>{closeOptions();openGeneralSettings();};
  $('stageAutoConfig').addEventListener('click',closeOptions);
  async function saveOptions(){
    if(prefs.dataset.for==='music')remember('musicAuto',$('musicAuto').checked?'yes':'no');
    const changes=prefs.dataset.for==='wall'?{
      wallLimit:$('stageWallLimit').valueAsNumber,wallRandom:$('wallRandom').checked,
      wallMinSeconds:$('wallMinSeconds').valueAsNumber,wallMaxSeconds:$('wallMaxSeconds').valueAsNumber
    }:{};
    watchConfig=await api.watchSettings({...changes,randomStart:$('randomStart').checked,jumpEnabled:$('jumpEnabled').checked,
      jumpMinutes:$('jumpMinutes').valueAsNumber,jumpPercent:$('jumpPercent').valueAsNumber});
    for(const key in options)if(!$(key).disabled){
      options[key]=$(key).valueAsNumber;
      remember(key,options[key]);
    }
    if(!$('speedLabel').hidden){
      rate=Number($('motionSpeed').value);
      remember('motionSpeed',rate);
    }
    const modeKey=prefs.dataset.for;
    if(soundPrefs[modeKey]){
      const all=$(modeKey+'AllSound').checked,rotate=$(modeKey+'RotateSound').checked;
      hoverZoom[modeKey]=$(modeKey+'HoverZoom').checked;
      remember(modeKey+'HoverZoom',hoverZoom[modeKey]?'yes':'no');
      soundPrefs[modeKey]={all,rotate};
      remember(modeKey+'AllSound',all?'yes':'no');remember(modeKey+'RotateSound',rotate?'yes':'no');
    }
    closeOptions();resize();
  }
  prefs.onsubmit=async e=>{e.preventDefault();await saveOptions();toast('玩法设置已保存');};
  $('jumpNow').onclick=async()=>{
    if(!prefs.reportValidity())return;
    await saveOptions();
    const n=await api.jumpNow();
    toast(n?'已选取 '+n+' 路随机跳转':'暂无正在播放且可定位的画面');
  };
  document.addEventListener('pointerdown',e=>{
    if(picker&&!picker.list.contains(e.target)&&!picker.button.contains(e.target))closeChoices();
    if(!prefs.hidden&&!prefs.contains(e.target)&&!$('playOptions').contains(e.target))closeOptions();
  });
  $('settings').addEventListener('close',configureWall);
  box.addEventListener('click',e=>{
    if(retreat)return;
    if(lens&&e.target===box)return restoreLens(true);
    if(hidden||!slots.size||wall||mode==='music'||box.dataset.backdrop==='clear')return;
    if(e.target!==stage&&e.target!==box&&e.target!==$('world'))return;
    if(blockTap&&mode==='globe'){blockTap=false;return;}
    fold(true);
  });
  stage.addEventListener('click',e=>{
    if(!lens||lens.f.root.contains(e.target))return;
    e.preventDefault();e.stopImmediatePropagation();restoreLens(true);
  },true);
  stage.onpointerdown=e=>{
    if(lens||retreat)return;
    blockTap=false;
    if(mode!=='globe'||e.button!==0||e.target.closest('button,input,select'))return;
    resetSpin();
    drag={spin:true,pointer:e.pointerId,x:e.clientX,start:e.clientX};
    e.target.setPointerCapture(e.pointerId);
  };
  stage.onpointermove=e=>{
    if(!drag?.spin||drag.pointer!==e.pointerId)return;
    if(!blockTap&&Math.abs(e.clientX-drag.start)<4)return;
    blockTap=true;
    layouts.turn((e.clientX-drag.x)*Math.PI/Math.max(1,Math.min(stage.clientWidth,stage.clientHeight)*.67));
    drag.x=e.clientX;schedule();
  };
  stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=e=>{
    if(drag?.spin&&drag.pointer===e.pointerId){drag=null;prev=0;if(blockTap)holdSpin();schedule();}
  };
  function endTour(focusPicked=true,keepGroup=false){
    if(!tour)return;
    const [primary,...guests]=tour;
    tour=null;showIntro.finish();
    // Switching modules, a failed lookup or closing during startup must
    // leave the invitation pending. A finished tour or deliberate skip counts.
    if(focusPicked||keepGroup){
      watchConfig.showGuide=false;
      api.watchSettings({showGuide:false}).catch(toast);
    }
    if(keepGroup)return;
    if(wall)leaveWall();
    for(const id of guests)if(slots.has(id))controls(id,'close');
    if(focusPicked&&slots.has(primary)){
      const f=slots.get(primary),cur=f.current;
      choose(f);
      if(cur?.duration&&cur.duration-cur.start-f.video.currentTime<5)controls(primary,'seek',0,cur.seq);
    }
    else layout('free');
  }
  function demonstrate(ids){
    if(!slots.has(ids[0]))return;
    if(wall)leaveWall();
    hidden=false;
    if(paused)pauseAll(false);
    layout('free');
    tour=ids;
    showIntro.start({
      step:next=>{
        if(tour!==ids)return;
        if(next==='wall')openWall();
        else layout(next,next==='focus'?ids[0]:undefined);
      },
      done:()=>{if(tour===ids)endTour();}
    });
  }
  // Choosing a mode or manipulating the stage takes over immediately.
  for(const event of ['pointerdown','click'])box.addEventListener(event,e=>{
    if(tour&&!e.target.closest('#skipShow'))endTour(false,true);
  },true);
  $('bar').addEventListener('click',()=>endTour(false),true);
  tools.querySelectorAll('[data-layout]').forEach(b=>b.onclick=()=>layout(b.dataset.layout));
  function transportIcon(button,active,glyph,label,hint=''){
    if(button.firstElementChild.dataset.icon!==glyph){
      button.firstElementChild.dataset.icon=glyph;
      button.firstElementChild.replaceChildren(icon(glyph));
    }
    button.title=label+hint;
    button.setAttribute('aria-label',label);
    button.setAttribute('aria-pressed',String(active));
  }
  function renderTransport(){
    transportIcon($('pauseAll'),paused,paused?'play':'pause',paused?'全继续':'全暂停');
    transportIcon($('stageMute'),stageMuted,stageMuted?'muted':'speaker',stageMuted?'全恢复':'全静音',
      stageMuted?'，恢复各画面之前的声音设置':'，保留各自音量');
  }
  cycle($('cycleLayout'),key=>key==='wall'?openWall():layout(key));
  $('hall').onclick=()=>fold(!hidden);
  $('stageMute').onclick=()=>toggleStageMute();
  $('pauseAll').onclick=()=>pauseAll(!paused);
  $('sizeAll').oninput=e=>{finishDrag();scale=e.target.value/100;$('sizeValue').value=e.target.value+'%';configureWall();updateMusic();schedule();};
  if([.5,1,1.5,2].includes(Number(recall('motionSpeed'))))rate=Number(recall('motionSpeed'));
  $('wallMode').onclick=openWall;
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!box.hidden&&!hidden&&!document.querySelector('dialog[open]')){
      if(sliding)return cancelSlide();
      if(clearing)return;
      if(drag&&!drag.spin)return finishDrag();
      if(picker)return closeChoices(true);
      if(lens)return restoreLens(true);
      if(tour)return endTour();
      if(!prefs.hidden)closeOptions();else if(wall)leaveWall();else if(mode!=='free')layout('free');
    }
  });
  function suspend(){
    suspended=true;
    resize();
    return ()=>{suspended=false;resize();};
  }
  updateSort();
  const dockObserver=new ResizeObserver(fitDock);
  dockObserver.observe(box);
  new ResizeObserver(()=>{dockWidth=0;fitDock();}).observe($('stageLaunch'));
  new ResizeObserver(schedule).observe(stage);
  function followPlayerLink({id,seq,url}){
    const f=slots.get(id);
    if(!f?.web||f.current?.seq!==seq||panel()||!/^https?:\/\//i.test(url))return;
    // Switching views suspends the same mounted windows. Coming back restores
    // the previous search, layout, selected film and playback positions.
    openUrl(url);
  }
  return {receive,resize,suspend,openQuick,demonstrate,followPlayerLink,leaveWall:()=>{endTour(false);restoreLens();if(wall)leaveWall();}};
})();
