'use strict';
const {randomUUID}=require('node:crypto');
const musicSound=require('../../shared/music-sound.js');
const {embedSource}=require('./embed-source.cjs');
const {withinSite}=require('../search/platforms.cjs');
const {web}=require('../library/library.cjs');
const {protectView,playerLinks}=require('../browser/popup-guard.cjs');

// Run only fixed playback operations in an isolated world. The page retains
// its player, prompts and access checks. No media URLs or page data are read.
// Inspect only the current player's own quality menu. Keep the site in
// charge of entitlements, source selection, buffering and authentication.
function chooseWebQuality(video,request){
  const {height:target,manual=false,restore}=request;
  if(restore&&!video.hasAttribute('data-lg-resumed')){
    if(video.readyState<1)return false;
    video.setAttribute('data-lg-resumed','');
    if(restore.time>0&&restore.time<video.duration)video.currentTime=restore.time;
    if(restore.rate>=.25&&restore.rate<=4)video.playbackRate=restore.rate;
    if(restore.volume>=0&&restore.volume<=1)video.volume=restore.volume;
    if(restore.paused)video.pause();
    else if(video.paused)void video.play().catch(()=>{});
  }
  const selector='select[data-quality],select[class*="quality" i],select[aria-label*="画质"],select[aria-label*="清晰度"],'+
    '[class*="quality-menu" i],[class*="quality-list" i],[data-quality-menu],[role="listbox"][aria-label*="画质"]';
  let menu,options;
  for(let el=video.parentElement,n=0;el&&n<10;el=el.parentElement,n++){
    if(el.querySelectorAll('video').length>1)break;
    for(const node of el.querySelectorAll(selector)){
      if(node.closest('a[href],form,aside,nav,[data-ad],[data-sponsored],.ad,.ads,.recommend,.preview'))continue;
      const list=node.querySelectorAll(node.tagName==='SELECT'?'option':'li,[role="option"],[role="menuitemradio"],button,[data-quality]');
      if(list.length&&list.length<=32){menu=node;options=[...list];break;}
    }
    if(menu||el.matches('[data-lg-screen],.video-js,.player,#player,body'))break;
  }
  if(!menu)return false;
  if(!menu.hasAttribute('data-lg-quality-watch')){
    menu.setAttribute('data-lg-quality-watch','');
    const changed=e=>{if(e.isTrusted)video.setAttribute('data-lg-manual-quality','');};
    menu.addEventListener('click',changed,true);
    menu.addEventListener('change',changed,true);
  }
  if(request.override&&video.hasAttribute('data-lg-manual-quality')){
    video.removeAttribute('data-lg-manual-quality');
    video.removeAttribute('data-lg-applied');
  }
  if(video.hasAttribute('data-lg-manual-quality'))return true;
  const entries=[];
  const badge='[class*="vip" i],[class*="premium" i],[class*="login" i],[class*="locked" i],[class*="disabled" i],[data-locked=true],[data-paywall]';
  for(const node of options){
    const text=(node.textContent||'').trim();
    if(!text||text.length>42||node.disabled||node.closest('[disabled],[aria-disabled=true],a,form')||
       node.querySelector('a,form,input,button')||node.matches(badge)||node.querySelector(badge)||
       /会员|登录|付费|解锁|购买|专享|VIP|premium|sign in|upgrade/i.test(text))continue;
    const auto=/^(自动|auto)/i.test(text);
    const height=auto?0:Number(text.match(/(?:^|\D)(144|240|360|480|540|576|720|1080|1440|2160)\s*[pP]/)?.[1]);
    if(auto||height)entries.push({node,height});
  }
  // Only report entitlement restrictions when that same target actually has
  // an explicit lock and no public variant. Do not expose site labels.
  const restricted=request.report&&!entries.some(e=>e.height===target)&&options.some(el=>{
    const text=el.textContent.trim();
    return text.length<=42&&Number(text.match(/(?:^|\D)(480|1080)\s*p/i)?.[1])===target&&
      (/会员|登录|付费|解锁|购买|专享|VIP|premium|sign in|upgrade/i.test(text)||
       [el,...el.querySelectorAll(badge)].some(n=>n.matches('[class*="vip" i],[class*="premium" i],[class*="login" i],[data-paywall]')));
  });
  const done=ok=>request.report?{ok,restricted}:ok;
  const selected=entries.find(({node})=>node.selected||node.matches('[aria-checked=true],[aria-selected=true],.selected,.active,[class*="-active"]'));
  const applied=video.getAttribute('data-lg-applied');
  const height=Math.min(video.videoHeight,video.videoWidth);
  if(!height&&target)return false;
  // Keep the smallest fallback below HD available for sites with no 360p
  // variant. Never promote an unselectable 2K-only stream by guessing a URL.
  const choices=entries.filter(e=>e.height>0&&e.height<=Math.min(1080,target)).sort((a,b)=>b.height-a.height);
  const next=manual?entries.find(e=>e.height===target):
    target?choices[0]||(height>target&&entries.filter(e=>e.height>target&&e.height<=720&&e.height<height).sort((a,b)=>a.height-b.height)[0]):
    applied&&entries.find(e=>e.height===Number(video.getAttribute('data-lg-prior')));
  if(!next)return done(!target||height>=target||!!applied||!!selected?.height);
  if(manual)video.setAttribute('data-lg-manual-quality','');
  if(target&&!manual){
    if(!applied)video.setAttribute('data-lg-prior',String(selected?.height||0));
    // On a repeated request do not restart playback, but permit a lower
    // target when returning to the background even while a change settles.
    if(+applied===next.height)return done(true);
    video.setAttribute('data-lg-applied',String(next.height));
  }else{
    video.removeAttribute('data-lg-applied');
    video.removeAttribute('data-lg-prior');
  }
  if(next===selected)return done(true);
  if(menu.tagName==='SELECT'){
    menu.selectedIndex=next.node.index;
    for(const type of ['input','change'])menu.dispatchEvent(new Event(type,{bubbles:true}));
  }else{
    // An automatic selection must never leave the embedded player. Some
    // sites pause before requesting a popup. Recover only the same video.
    if(!manual&&window===window.top){
      const running=!video.paused&&!video.ended;
      globalThis.__lgAutoQuality={until:performance.now()+800,resume(){
        if(running&&video.isConnected&&video.paused&&!video.ended&&!video.hasAttribute('data-lg-manual-quality'))
          void video.play().catch(()=>{});
      }};
    }
    next.node.click();
  }
  return done(true);
}

// Only use the site's own in-page viewing modes. A plain fullscreen
// control would take over the application instead of just this guest.
function preferPageView(video,allowWide){
  if(document.fullscreenElement)return true;
  if(video.readyState<1)return false;
  const page=/(?:网页|页面|網頁|頁面)全(?:屏|螢幕|幕)|(?:web|page|browser)[\s_-]*full[\s_-]*screen|full[\s_-]*screen[\s_-]*(?:web|page)/i;
  const wide=/宽屏|寬屏|寬螢幕|影院模式|剧场模式|wide[\s_-]*(?:screen|mode)|theat(?:er|re)[\s_-]*mode/i;
  const skip='a,form,aside,nav,dialog,[hidden],[disabled],[aria-disabled=true],.ad,.ads,[data-ad],[data-sponsored],.recommend';
  const selector='button,[role=button],[title],[aria-label],[data-title],[data-tooltip],[data-tip],'+
    '[class*="full" i],[class*="wide" i],[class*="web-screen" i]';
  const player='[data-player],[data-lg-screen],[class*="player" i],[id*="player" i],.plyr,.play-box,.video-js';
  const toolbar=player+',[role=toolbar],[class*="control" i],[class*="ctrl" i]';
  const options={},seen=new Set();
  let probe;
  for(let box=video.parentElement,n=0;box&&box!==document.body&&n<10;n++,box=box.parentElement){
    if(box.querySelectorAll('video').length>1)break;
    // A separate toolbar may be mounted next to the video wrapper.
    const inside=box.matches(player);
    for(const el of box.querySelectorAll(selector)){
      if(seen.has(el)||!inside&&!el.closest(toolbar))continue;
      seen.add(el);
      if(!(el instanceof HTMLElement)||el.closest(skip)||!el.getClientRects().length||el.contains(video))continue;
      const label=['title','aria-label','data-title','data-tooltip','data-tip'].map(k=>el.getAttribute(k)||'').join(' ')+
        ' '+(el.textContent.length<32?el.textContent:'');
      const name=el.className;
      if(/(?:系统全屏|全屏播放|退出全屏|native[-_ ]?fullscreen|F11)/i.test(label))continue;
      const kind=page.test(label)||page.test(name)||/web[-_]?screen/i.test(name)?'page':
        wide.test(label)||wide.test(name)||/(?:btn|ctrl)[_-]wide\b/i.test(name)?'wide':'';
      if(!kind&&/video[-_]?full(?:btn|button)(?:_|\b)/i.test(name)&&!label.trim())probe=el;
      if(!kind||options[kind])continue;
      options[kind]={el,active:el.getAttribute('aria-pressed')==='true'||el.getAttribute('aria-checked')==='true'||
        /退出|取消|恢复|返回|exit|leave|disable/i.test(label)||/(^|[\s_-])(active|selected|entered)(\s|$)/i.test(name)};
    }
    if(options.page||probe||box.matches('.player,#player,[data-lg-screen]'))break;
  }
  // Some icon-only buttons expose the distinction in a tooltip on hover.
  // Never click a "video full" icon on the strength of its name alone.
  if(!options.page&&probe&&window===window.top){
    const tips=()=>[...document.querySelectorAll('[role=tooltip],[class*="tip" i]')].filter(el=>
      !el.childElementCount&&el.textContent.length<24&&page.test(el.textContent)&&el.getClientRects().length);
    const hover=globalThis.__lgPageHover;
    if(!hover||hover.probe!==probe){
      globalThis.__lgPageHover={probe,existing:new Set(tips()),until:performance.now()+1600};
      probe.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));
      probe.dispatchEvent(new MouseEvent('mouseenter'));
      return false;
    }
    if(!hover.checked){
      const tip=tips().find(el=>!hover.existing.has(el));
      if(tip)options.page={el:probe,active:/退出|取消|exit/i.test(tip.textContent)};
      if(!tip&&performance.now()<hover.until)return false;
      probe.dispatchEvent(new MouseEvent('mouseout',{bubbles:true}));
      probe.dispatchEvent(new MouseEvent('mouseleave'));
      hover.checked=true;
      hover.existing.clear();
    }
  }
  const choice=options.page||(allowWide&&options.wide);
  if(!choice)return false;
  if(window===window.top)delete globalThis.__lgPageHover;
  if(!choice.active)choice.el.click();
  return true;
}

function mediaCommand(cmd,value,theater,selectOption){
  const media=[...document.querySelectorAll('video,audio')];
  if(cmd==='pause'){
    for(const el of media)if(!el.paused)el.pause();
    if(!theater)return true;
  }
  if(theater){
    const blocked='dialog[open],[aria-modal=true],[role=dialog],[role=alertdialog],input[type=password],'+
      '[data-sitekey],[data-paywall],.login-mask,.login-panel,.login-required,.age-gate,.captcha,.consent';
    if([...document.querySelectorAll(blocked)].some(el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true})))
      return cmd==='mixEnded'?{gate:true}:false;
    if(theater===true)globalThis.__lgRebindPrimary?.();
    // Route only through the selected player frame. Do not enumerate ad
    // frames looking for media, extract URLs, or read a child document.
    const frame=theater===true?document.querySelector('iframe[data-lg-primary]'):
      !media.some(el=>el.tagName==='VIDEO'&&el.clientWidth>120&&el.clientHeight>70)&&
      document.querySelector('.player iframe[allowfullscreen],#player iframe[allowfullscreen],iframe[src*="/embed/"],iframe[src*="/player/"]');
    if(frame?.contentWindow&&frame.checkVisibility({opacityProperty:true,visibilityProperty:true})){
      if(frame.clientWidth<240||frame.clientHeight<130||frame.closest('aside,nav,.ad,.ads,[data-sponsored],.recommend'))return false;
      for(let i=0;i<window.frames.length;i++)if(window.frames[i]===frame.contentWindow)return {frame:i};
      return false;
    }
  }
  const ended=cmd==='mixEnded'&&selectOption(theater===true?'primary':'nested');
  const video=media.filter(el=>el.tagName==='VIDEO'&&(theater!==true||el.hasAttribute('data-lg-primary'))&&
    el.clientWidth>120&&el.clientHeight>70&&
    (!theater||!el.closest('aside,nav,[hidden],[aria-hidden=true],.ad,.ads,[data-ad],.recommend,.preview,.video-preview'))&&
    el.checkVisibility({checkVisibilityCSS:true,checkOpacity:true}))
    .sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];
  if(cmd==='mixEnded')return {ended,width:video?.videoWidth,height:video?.videoHeight};
  if(!video||document.querySelector('[role=dialog]:not([hidden])')?.getClientRects().length)return false;
  // A native <source> can hang indefinitely before metadata. Chromium only
  // advances to the next format after an explicit error. Stay on this exact
  // public player and never pass its addresses back to the main process.
  if(cmd==='theaterStartup'){
    if(theater!==true||video.readyState||video.currentTime||video.ended||video.error||
      video.mediaKeys||video.srcObject||video.played.length||!video.currentSrc||
      video.closest('.ad-player,.trial,.paywall,[data-paywall],[data-sponsored]'))return false;
    if(value===0){
      const urls=[];
      for(const source of video.querySelectorAll(':scope > source[src]')){
        if(!source.getAttribute('src')?.trim()||source.media&&!matchMedia(source.media).matches||
          source.type&&!video.canPlayType(source.type))continue;
        const u=new URL(source.src);
        if(u.protocol==='https:'&&!u.username&&!u.password&&!urls.includes(u.href))urls.push(u.href);
      }
      if(urls.length<2||!urls.includes(video.currentSrc))return false;
      video.__lgStartup={current:video.currentSrc,alternates:urls.filter(u=>u!==video.currentSrc).slice(0,2)};
      return true;
    }
    const attempt=video.__lgStartup;
    if(!attempt||attempt.current!==video.currentSrc||video.paused||video.buffered.length||
      video.networkState!==2||!attempt.alternates.length)return false;
    const next=attempt.alternates.shift();
    if(![...video.querySelectorAll(':scope > source[src]')].some(s=>s.src===next))return false;
    attempt.current=next;
    video.src=next;
    video.play().catch(()=>{});
    return attempt.alternates.length>0;
  }
  if(cmd==='theaterMusic'){
    globalThis.__lgMusicMixer??=selectOption();
    return globalThis.__lgMusicMixer.sample(video,value);
  }
  if(cmd==='theaterQuality'||cmd==='theaterView')return selectOption(video,value);
  if(cmd==='theaterProgress'||cmd==='theaterVolume'){
    if(video.error||video.readyState<1)return false;
    if(cmd==='theaterVolume'){
      if(value>0)video.volume=value;
      video.muted=value===0;
      return true;
    }
    const ranges=video.seekable;
    const seekable=Number.isFinite(video.duration)&&ranges?.length>0;
    const start=seekable?ranges.start(0):0;
    const duration=seekable?Math.min(video.duration,ranges.end(ranges.length-1)):0;
    // Some players put the controls several wrappers above the video,
    // alongside the visual layers. Stop at the current player boundary.
    let native=!!video.controls;
    for(let el=video.parentElement,n=0;!native&&el&&n<9;el=el.parentElement,n++){
      const controls=el.querySelector('.vjs-control-bar,.plyr__controls,.dplayer-controller,.art-controls,.xgplayer-controls,'+
        '[class*="control-bar"],[class*="control-wrap"],[class*="player-controls"],[class*="ctrl-playbackrate"],[data-player-controls]');
      if(controls&&!controls.closest('nav,aside,.ad,.ads,.recommend,.preview'))native=true;
      if(el.matches?.('[data-lg-screen],.player,#player,body'))break;
    }
    const height=Math.min(video.videoHeight,video.videoWidth)||0;
    return {time:video.currentTime,start,duration,height,volume:video.muted?0:video.volume,paused:video.paused,ended:video.ended&&!video.loop,native};
  }
  if(cmd==='roomProgress'){
    return {time:Number.isFinite(video.currentTime)?video.currentTime:0,
      duration:Number.isFinite(video.duration)?video.duration:0,
      volume:video.muted?0:video.volume,paused:video.paused};
  }
  if(cmd==='roomVolume'){
    video.volume=value;
    video.muted=value===0;
    return true;
  }
  if(cmd==='focus'){
    video.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
    if(!video.paused&&value===true)video.muted=false;
    if(!video.paused||video.ended||video.currentTime!==0)return true;
  }
  if(cmd==='focus'||cmd==='play')video.play().then(()=>{if(value===true)video.muted=false;}).catch(()=>{});
  else if(cmd==='listen'){if(theater&&!video.volume)video.volume=1;video.muted=false;}
  else if(cmd==='seek'&&Number.isFinite(video.duration)&&value<=video.duration)video.currentTime=value;
  return true;
}

// Use only the site's published player, keeping its scripts and controls
// together. No URLs, tokens or page content leave the isolated world.
function theaterSurface(strictGates=false){
  const visible=el=>el.clientWidth>0&&el.clientHeight>0&&
    el.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const gates='dialog[open],[aria-modal=true],[role=dialog],[role=alertdialog],input[type=password],'+
    '[data-sitekey],[data-paywall],.login-mask,.login-panel,.login-required,.age-gate,.captcha,.consent';
  if([...document.querySelectorAll(gates)].some(el=>strictGates?el.checkVisibility({opacityProperty:true,visibilityProperty:true}):visible(el)))return 'gate';
  const exclude='aside,nav,[hidden],[aria-hidden=true],.ad,.ads,[data-ad],[data-sponsored],'+
    '[data-ad-slot],.ad-player,iframe[title="advertisement" i],.recommend,.related-videos,.trailer,'+
    '.preview,.up-next,.thumbnails,.thumbnail,.video-card,.video-item,.video-preview,.thumb-preview,a[href]';
  const playerBox='.player,#player,.video-player,.play-box,.video-js,.plyr,.dplayer,.artplayer-app,.xgplayer,'+
    '[data-player],[class$="player" i],[id$="player" i],'+
    '[class*="player-wrapper" i],[class*="video-wrapper" i],[class*="player_wrapper" i],[class*="video_wrapper" i]';
  // A site can put its fullscreen iframe on top of an empty player shell
  // instead of inside it. Match geometry, never extract a nested redirect.
  function overlapsPlayer(el){
    const a=el.getBoundingClientRect();
    return [...document.querySelectorAll(playerBox)].some(box=>{
      if(!visible(box)||box.closest(exclude))return false;
      const b=box.getBoundingClientRect();
      const w=Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left));
      const h=Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
      return w*h>.7*Math.max(a.width*a.height,b.width*b.height);
    });
  }
  const candidates=[...document.querySelectorAll('video,iframe[src]')].filter(el=>{
    if(!visible(el)||el.clientWidth<240||el.clientHeight<130||el.closest(exclude))return false;
    if(el.tagName==='VIDEO')return !el.loop||el.controls||!!el.closest(playerBox)||
      el.clientWidth>=innerWidth*.94&&el.clientHeight>=innerHeight*.94;
    try{
      if(el.getAttribute?.('src')?.trim()==='')return false;
      const u=new URL(el.src);
      return /^https?:$/.test(u.protocol)&&!u.username&&!u.password&&(
        /(?:^|[./_-])(?:player|embed|play|vplay|vodplay)(?:[./_-]|$)/i.test(u.pathname)||
        el.hasAttribute('allowfullscreen')&&(el.closest(playerBox)||overlapsPlayer(el)));
    }catch{return false;}
  }).sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight);
  const el=candidates[0];
  if(!el)return 'wait';
  if(el.tagName==='VIDEO'){
    if(el.error)return 'error';
    if(!el.readyState&&!el.currentSrc&&!el.src&&!el.srcObject&&!el.querySelector('source[src]'))return 'wait';
    if(el.parentElement===document.body&&document.body&&!el.closest(playerBox))el.controls=true;
  }
  el.setAttribute('data-lg-primary','');
  // Some players replace a bootstrap or pre-roll video element in place.
  // Only take over a single successor inside the same retained player shell.
  // Do not search the rest of the page, advance an episode or resume playback.
  globalThis.__lgRebindPrimary=null;
  const shell=el.tagName==='VIDEO'&&el.closest(playerBox);
  if(shell&&shell!==el&&shell!==document.body&&shell!==document.documentElement){
    let primary=el;
    globalThis.__lgRebindPrimary=()=>{
      if(!shell.isConnected||!visible(shell)||primary.isConnected&&visible(primary))return;
      if([...document.querySelectorAll(gates)].some(visible))return;
      const videos=[...shell.querySelectorAll('video')].filter(v=>visible(v)&&v.clientWidth>=240&&v.clientHeight>=130&&
        !v.error&&!v.loop&&!v.closest(exclude+',.video-ad,.ad-playing,[data-trailer],.trial,.teaser,.promo')&&
        (v.readyState||v.currentSrc||v.src||v.srcObject||v.querySelector('source[src]')));
      if(videos.length!==1)return;
      const successor=videos[0];
      if(primary.hasAttribute('data-lg-screen')){
        primary.removeAttribute('data-lg-screen');
        successor.setAttribute('data-lg-screen','');
        successor.controls=true;
      }
      primary.removeAttribute('data-lg-primary');
      successor.setAttribute('data-lg-primary','');
      primary=successor;
    };
  }
  // A stand-alone embed is already framed correctly. Avoid changing the
  // layout of that player, including its overlays and fullscreen controls.
  const rect=el.getBoundingClientRect();
  if(rect.width>=innerWidth*.94&&rect.height>=innerHeight*.94&&
     Math.abs(rect.left)<12&&Math.abs(rect.top)<12)return 'player';
  const box=el.closest(playerBox);
  const container=box&&box.clientWidth<=el.clientWidth*1.15&&box.clientHeight<=el.clientHeight*1.3?box:el;
  for(let parent=container.parentElement;parent;parent=parent.parentElement)parent.setAttribute('data-lg-frame','');
  container.setAttribute('data-lg-screen','');
  if(container===el&&el.tagName==='VIDEO')el.controls=true;
  return 'player';
}
const theaterStyle=`
  html[data-lg-frame],body[data-lg-frame]{
    overflow:hidden!important; background:#080b10!important; margin:0!important;
  }
  [data-lg-frame]{
    transform:none!important; filter:none!important; perspective:none!important; contain:none!important;
  }
  [data-lg-screen]{
    position:fixed!important; inset:0!important; width:100vw!important; height:100vh!important;
    max-width:none!important; max-height:none!important; margin:0!important; padding:0!important;
    background:#080b10!important; border:0!important; z-index:10!important;
  }
  video[data-lg-screen],[data-lg-screen] video,[data-lg-screen] iframe{
    width:100%!important; height:100%!important; object-fit:contain!important;
  }`;

// Keep a latch in the isolated world so a site's immediate replay or end
// screen cannot erase the event before the main process checks it. Only a
// boolean crosses the boundary, never the element or a stream address.
function roomEnded(scope){
  if(globalThis.__lgRoomEnded)return globalThis.__lgRoomEnded();
  let primary,finished=false;
  function inspect(){
    if(finished)return true;
    if(document.querySelector('[role=dialog]:not([hidden])')?.getClientRects().length)return false;
    const video=[...document.querySelectorAll('video')].filter(el=>{
      if(scope==='primary'&&!el.hasAttribute('data-lg-primary'))return false;
      if(scope&&el.closest('nav,aside,.ad,.ads,.ad-player,.video-ad,.ad-playing,[data-ad],[data-sponsored],.preview,.recommend,.trailer,.trial,.teaser'))return false;
      const b=el.getBoundingClientRect();
      return b.width>120&&b.height>70&&b.right>0&&b.bottom>0&&b.left<innerWidth&&b.top<innerHeight&&
        el.checkVisibility({checkVisibilityCSS:true,checkOpacity:true});
    }).sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];
    if(!video||video.error||video.seeking||video.readyState<2)return false;
    if(!video.paused&&!video.ended)primary=video;
    finished=primary===video&&video.ended&&!video.loop&&video.played.length>0&&
      Number.isFinite(video.duration)&&video.duration>0&&video.currentTime>=video.duration-.25;
    return finished;
  }
  document.addEventListener('playing',inspect,true);
  document.addEventListener('ended',inspect,true);
  globalThis.__lgRoomEnded=inspect;
  return inspect();
}

// Read-only by default. Only a wall request with a fresh ticket may seek
// the unobscured video. No page content, element or media URL is returned.
function videoArea(ticket,cropOnly=false){
  let doc=document,view=globalThis;
  const layers=[];
  const visible=el=>{
    const b=el.getBoundingClientRect();
    return b.width>0&&b.height>0&&b.right>0&&b.bottom>0&&b.left<view.innerWidth&&b.top<view.innerHeight&&
      el.checkVisibility({checkVisibilityCSS:true,checkOpacity:true,contentVisibilityAuto:true});
  };
  const sensitive='dialog[open],:popover-open,[aria-modal=true],[role=dialog],[role=alertdialog],'+
    'input[type=password],input[autocomplete=username],input[autocomplete=one-time-code],'+
    'iframe[src*="login" i],iframe[src*="passport" i],[class*="captcha" i],[class*="login-mask" i],'+
    '[class*="login-panel" i],[class*="login-modal" i],[class*="login-dialog" i],'+
    '[data-paywall],.login-required,.age-gate,.consent';
  // Follow only the selected player and same-origin child frames accessible
  // in this isolated world. Never use page-provided geometry for a crop.
  for(;;){
    const here=view.location;
    if(doc.hidden||doc.pictureInPictureElement||
      /(?:^|[/.\-_])(login|signin|passport|captcha|oauth)(?:[/.\-_]|$)/i.test(here.hostname+here.pathname)||
      [...doc.querySelectorAll(sensitive)].some(visible))return null;
    const player=doc.querySelector?.('iframe[data-lg-primary]')||
      (layers.length&&!Array.from(doc.querySelectorAll('video')).some(visible)&&
        doc.querySelector('.player iframe[allowfullscreen],#player iframe[allowfullscreen],iframe[src*="/embed/"],iframe[src*="/player/"]'));
    if(!player)break;
    if(layers.length>=3||!visible(player)||player.closest('aside,nav,.ad,.ads,[data-sponsored],.recommend'))return null;
    const child=player.contentDocument;
    if(!child?.defaultView||child.defaultView.location.origin!==here.origin)return null;
    const rect=player.getBoundingClientRect();
    const sx=rect.width/player.offsetWidth,sy=rect.height/player.offsetHeight;
    if(!(sx>0&&sy>0&&Number.isFinite(sx)&&Number.isFinite(sy)))return null;
    layers.push({doc,view,player,sx,sy,
      x:rect.left+sx*player.clientLeft,y:rect.top+sy*player.clientTop});
    doc=child;view=child.defaultView;
  }
  const primary=doc.querySelector?.('video[data-lg-primary]');
  const video=(primary?[primary]:[...doc.querySelectorAll('video')]).filter(visible)
    .sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];
  if(!video||video.readyState<2||video.seeking||video.ended||video.error||video.mediaKeys||
    !video.videoWidth||!video.videoHeight||!Number.isFinite(video.currentTime)||video.currentTime<0)return null;
  const box=video.getBoundingClientRect(),style=view.getComputedStyle(video);
  let {left,top,width,height}=box;
  // Exclude letterboxing around the default, centered HTML video picture.
  if(style.objectFit==='contain'||style.objectFit==='scale-down'){
    if(style.objectPosition!=='50% 50%')return null;
    const scale=Math.min(width/video.videoWidth,height/video.videoHeight,style.objectFit==='scale-down'?1:Infinity);
    width=video.videoWidth*scale;height=video.videoHeight*scale;
    left+=(box.width-width)/2;top+=(box.height-height)/2;
  }
  // Player pages often use 100vw/100vh and scroll the focused video by
  // the width of a scrollbar. Only capture its visible interior, never
  // page chrome or the part that lies beyond the guest viewport.
  const right=Math.min(left+width,view.innerWidth,doc.documentElement?.clientWidth||view.innerWidth);
  const bottom=Math.min(top+height,view.innerHeight,doc.documentElement?.clientHeight||view.innerHeight);
  left=Math.max(0,left);top=Math.max(0,top);
  if(right-left<width*.8||bottom-top<height*.8)return null;
  width=right-left;height=bottom-top;
  if(width<120||height<70)return null;
  // Invisible controls can still receive clicks after a player's fade-out.
  // Skip only fully invisible elements and verify the underlying target.
  function clear(document,element,pointerless=false){
    for(const u of [.04,.25,.5,.75,.96])for(const v of [.06,.3,.5,.7,.94]){
      const x=left+width*u,y=top+height*v;
      let hit=document.elementFromPoint(x,y);
      if(hit&&hit!==element&&hit.checkVisibility?.({checkOpacity:true,checkVisibilityCSS:true})===false){
        hit=document.elementsFromPoint(x,y).find(el=>el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}));
      }
      if(hit!==element&&!(pointerless&&hit===element.parentElement))return false;
    }
    return true;
  }
  // Page players often keep an invisible click target, captions or a progress
  // bar above the picture. Drawing the video itself never includes those layers.
  // Require a visible picture, even when another element accepts pointer input.
  function pictureVisible(){
    for(const [u,v] of [[.5,.5],[.25,.3],[.75,.3],[.25,.7],[.75,.7]]){
      const x=left+width*u,y=top+height*v;
      const stack=doc.elementsFromPoint(x,y);
      for(const el of stack){
        if(el===video)return true;
        // Some players disable hit testing on the video AND its wrapper.
        // Only accept the nearest hit-testable ancestor, never the page.
        if(style.pointerEvents==='none'&&el!==doc.body&&el!==doc.documentElement&&el.contains(video))return true;
        if(!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))continue;
        const css=view.getComputedStyle(el);
        if(css.backgroundImage!=='none'||css.backgroundColor!=='rgba(0, 0, 0, 0)'||
          el.matches('canvas,img,svg,iframe,video,input,dialog,form,[role=dialog]'))break;
      }
    }
    return false;
  }
  function readPicture(){
    const canvas=doc.createElement('canvas');
    try{
      const scale=Math.min(1,420/video.videoWidth,320/video.videoHeight);
      canvas.width=Math.max(1,Math.round(video.videoWidth*scale));
      canvas.height=Math.max(1,Math.round(video.videoHeight*scale));
      canvas.getContext('2d',{alpha:false}).drawImage(video,0,0,canvas.width,canvas.height);
      return canvas.toDataURL('image/jpeg',.76);
    }catch{return null;}
    finally{canvas.width=canvas.height=0;}
  }
  const canDraw=!cropOnly&&doc.createElement&&doc.elementsFromPoint&&pictureVisible();
  const url=canDraw&&!ticket?readPicture():null;
  // The compositor fallback includes everything painted in the crop. It
  // still requires a completely clear area before and after capturePage.
  if(!url&&!(ticket&&canDraw)&&!clear(doc,video,style.pointerEvents==='none'))return null;
  for(const layer of layers.reverse()){
    left=layer.x+left*layer.sx;top=layer.y+top*layer.sy;
    width*=layer.sx;height*=layer.sy;
    if(left<0||top<0||left+width>layer.view.innerWidth+1||top+height>layer.view.innerHeight+1||
      !clear(layer.doc,layer.player))return null;
  }
  const state=globalThis.__lgWall??={ids:new WeakMap(),serial:0};
  if(!state.ids.has(video))state.ids.set(video,++state.serial);
  const seconds=video.currentTime,videoId=state.ids.get(video);
  // Use only real seekable ranges. Infinite-duration broadcasts, live
  // streams and clips too short to jump keep supplying natural frames.
  const ranges=[];
  if(Number.isFinite(video.duration)&&video.duration>.5){
    const available=video.seekable;
    for(let i=0;i<available.length;i++){
      const lo=available.start(i),hi=Math.min(available.end(i),video.duration);
      const span=hi-lo;
      if(span<=.5)continue;
      const a=lo+span*.04,b=hi-span*.1,gap=Math.min(15,span*.14);
      if(seconds-gap>a)ranges.push([a,Math.min(b,seconds-gap)]);
      if(seconds+gap<b)ranges.push([Math.max(a,seconds+gap),b]);
    }
  }
  const seekable=ranges.length>0;
  if(ticket&&!seekable&&canDraw)return videoArea();
  if(!ticket||!seekable)return {left,top,width,height,seconds,seekable,videoId,documentTime:performance.timeOrigin,url};
  let offset=Math.random()*ranges.reduce((sum,[lo,hi])=>sum+hi-lo,0),target;
  for(const [lo,hi] of ranges){
    if(offset<hi-lo){target=lo+offset;break;}
    offset-=hi-lo;
  }
  if(!Number.isFinite(target))return null;
  return new Promise(resolve=>{
    let frame,paint,landed=false,decoded=false,finished=false;
    const timer=setTimeout(()=>finish(null),3500);
    function finish(result){
      if(finished)return;
      finished=true;clearTimeout(timer);
      if(state.cancel===cancel)delete state.cancel;
      video.removeEventListener('seeked',seeked);
      if(frame!=null)video.cancelVideoFrameCallback(frame);
      if(paint!=null)cancelAnimationFrame(paint);
      resolve(result);
    }
    function cancel(key){if(key===ticket)finish(null);}
    function ready(){
      if(finished||!landed||!decoded||paint!=null)return;
      // seeked can precede presentation, especially on paused webviews.
      paint=requestAnimationFrame(()=>{
        const result=videoArea();
        finish(result?.videoId===videoId&&Math.abs(result.seconds-target)<1?result:null);
      });
    }
    function seeked(){
      landed=true;
      if(!video.requestVideoFrameCallback){
        paint=requestAnimationFrame(()=>{paint=null;decoded=video.readyState>=2;ready();});
      }else ready();
    }
    function presented(_now,meta){
      if(finished)return;
      if(Math.abs(meta.mediaTime-target)<Math.min(.5,Math.abs(seconds-target)*.75)){
        decoded=true;ready();
      }else frame=video.requestVideoFrameCallback(presented);
    }
    state.cancel=cancel;
    video.addEventListener('seeked',seeked,{once:true});
    try{
      if(video.requestVideoFrameCallback)frame=video.requestVideoFrameCallback(presented);
      video.currentTime=target;
    }catch{finish(null);}
  });
}

// The theater and the single-player shelf follow the same verified frame chain.
async function frameControl(guest,cmd,value,theater,active){
  const picker=cmd==='theaterQuality'?','+chooseWebQuality.toString():
    cmd==='mixEnded'?','+roomEnded.toString():
    cmd==='theaterView'?','+preferPageView.toString():
    cmd==='theaterMusic'?','+musicSound.createMixer.toString():'';
  const script=scope=>'('+mediaCommand.toString()+')('+JSON.stringify(cmd)+','+JSON.stringify(value)+','+JSON.stringify(scope)+picker+')';
  const code=cmd==='ended'?'('+roomEnded.toString()+')()':
    script(theater);
  let result=await guest.executeJavaScriptInIsolatedWorld(1006,[{code}]);
  let parent=guest.mainFrame;
  for(let depth=0;theater&&Number.isInteger(result?.frame)&&depth<3;depth++){
    if(!active())return false;
    const child=parent.frames[result.frame];
    if(!child||child.detached||!/^https?:/.test(child.url))return false;
    // WebFrameMain only provides the page world. Send fixed commands
    // and accept strictly bounded primitive fields back from the guest.
    result=await child.executeJavaScript(script('nested'));
    if(!active()||child.detached)return false;
    parent=child;
  }
  return {result,parent};
}

function createShowWeb({win,session,emit}){
  const allowPlayerLinks=r=>!!(emit&&!r.local&&!r.onEnded&&(r.onSurface||r.onSiteControl));
  const host=win.webContents,slots=new Map(),grants=new Map(),pending=new Map();
  const alive=r=>slots.get(r.id)===r&&r.guest&&!r.guest.isDestroyed();
  // Never grant global permissions to the shared site session. Only a
  // bound theater guest following a recent physical input can go fullscreen.
  function canFullscreen(wc){
    if(!wc)return false;
    for(const r of slots.values())if(r.guest===wc&&alive(r)&&!r.onEnded&&!r.local&&r.ready&&
      (r.onSurface||r.onSiteControl)&&r.gestureUntil>Date.now())return true;
    return false;
  }
  function stopWatching(r){
    clearTimeout(r.endTimer);
    r.check=null;
  }
  async function watchEnd(r){
    if(!r.onEnded||r.ended||r.paused||!alive(r)||!r.ready||r.check)return;
    clearTimeout(r.endTimer);
    const token=r.check=Symbol();
    const ended=await control(r,'ended');
    if(r.check!==token||!alive(r))return;
    r.check=null;
    if(ended===true&&!r.guest.isLoadingMainFrame()){
      r.ended=true;
      r.onEnded();
      return;
    }
    r.endTimer=setTimeout(()=>watchEnd(r),2000);
    r.endTimer.unref();
  }
  function close(id){
    const r=slots.get(id);
    if(!r)return;
    r.capturing?.cancel();stopPageView(r);
    slots.delete(id);grants.delete(r.src);pending.delete(r.blank);
    stopWatching(r);
    clearTimeout(r.qualityTimer);
    clearTimeout(r.focusTimer);clearTimeout(r.surfaceTimer);clearTimeout(r.expires);
    if(r.guest&&!r.guest.isDestroyed()){
      r.guest.setAudioMuted(true);
      r.guest.close({waitForBeforeUnload:false});
    }
    if(r.local)r.session.clearStorageData().catch(()=>{});
  }
  function closeAll(personalOnly=false){
    for(const row of slots.values())if(!personalOnly||row.personal)close(row.id);
  }
  function closeSite(site){
    for(const row of slots.values())if(site.same(row.uri))close(row.id);
  }
  // Only the main process calls open, after matching a stream to its job.
  // Even two slots with the same URL receive distinct one-use attachments.
  function open({id,seq,uri,muted=true,stageMuted=false,paused=false,personal=false,local=false,original=false,hasMirror=false,focusQuality=0,onEnded,onSiteControl,onSurface}){
    const page=typeof uri==='string'&&uri.length<=16384&&web(uri);
    if(!page||id==null||seq==null)throw Error('网页片源已失效');
    close(id);
    const embed=embedSource(page),url=!original&&embed||page;
    const ticket=randomUUID(),partition=local?'show-local-'+randomUUID():'persist:sites';
    // Never send the attachment ticket to a website. A locally generated,
    // scriptless blank document binds the new guest to the approved slot.
    const src=url.split('#')[0]+'#show-'+ticket;
    const blank='data:text/html,%3Cbody%20bgcolor%3D%22080b10%22%3E#'+ticket;
    const r={id,seq,uri:page,url,src,blank,partition,personal,muted,stageMuted,paused,local,session,focusQuality,onEnded,onSiteControl};
    if(!onEnded&&typeof onSurface==='function'){r.onSurface=onSurface;r.hasMirror=hasMirror;}
    if(local){
      r.session=require('electron').session.fromPartition(partition,{cache:false});
      r.session.setPermissionRequestHandler((_wc,_permission,done)=>done(false));
      r.session.setPermissionCheckHandler(()=>false);
      r.session.on('will-download',e=>e.preventDefault());
    }
    slots.set(id,r);grants.set(src,r);
    r.expires=setTimeout(()=>{grants.delete(src);pending.delete(blank);},30000);
    r.expires.unref();
    return {url,src,partition,embedded:url===embed,canSwitch:!!embed,theater:!!r.onSurface};
  }
  host.on('will-attach-webview',(event,prefs,params)=>{
    const r=grants.get(params.src);
    if(!r||r.partition!==params.partition||params.preload||params.nodeintegration||
      params.nodeintegrationinsubframes||params.allowpopups||params.disablewebsecurity||
      params.webpreferences||params.httpreferrer||params.useragent){
      event.preventDefault();return;
    }
    grants.delete(r.src);pending.set(r.blank,r);
    // Start from a clean preference set, including any unknown attributes.
    for(const key of Object.keys(prefs))delete prefs[key];
    Object.assign(prefs,{partition:r.partition,session:r.session,sandbox:true,contextIsolation:true,
      nodeIntegration:false,nodeIntegrationInWorker:false,nodeIntegrationInSubFrames:false,webviewTag:false,
      webSecurity:true,allowRunningInsecureContent:false,plugins:false,navigateOnDragDrop:false,
      // Electron otherwise drops a scripted card's destination before our
      // deny handler sees it. Only approved theater slots need the callback.
      // The handler is mandatory and installed on the blank ticket document.
      disableDialogs:true,disablePopups:!allowPlayerLinks(r),devTools:false});
    params.src=r.blank;
  });
  async function control(r,cmd,value){
    if(!alive(r)||!r.ready)return false;
    const theater=r.onSurface?true:r.onSiteControl?'original':false;
    const musicTicket=r.musicTicket;
    try{
      const response=await frameControl(r.guest,cmd,value,theater,()=>alive(r)&&r.ready);
      if(!response)return false;
      const {result,parent}=response;
      if(cmd==='theaterMusic'){
        if(musicTicket!==r.musicTicket){
          // A rapid song change may stop the meter while its first
          // asynchronous read is still attaching to the guest.
          if(!r.musicTicket&&alive(r)&&r.ready)await pollMusic(r,parent,'off');
          return false;
        }
        const frame=musicSound.result(result);
        if(frame&&alive(r)&&r.ready)r.music={parent,until:Date.now()+2000};
        return frame;
      }
      if(theater&&cmd!=='theaterProgress')return result===true;
      if(cmd!=='theaterProgress'||!result)return result;
      const {time,start,duration,volume,paused,native}=result;
      if(![time,start,duration,volume].every(Number.isFinite)||time<0||start<0||duration<start||volume<0||volume>1)return false;
      return {time,start,duration,volume,paused:paused===true,ended:result.ended===true,native:native===true,
        height:Number.isInteger(result.height)&&result.height>0&&result.height<=16384?result.height:0};
    }
    catch{return false;}
  }
  // Poll just the previously selected video, and periodically recheck which
  // player is on screen. No selector scans or large scripts on each frame.
  function pollMusic(r,parent,value){
    const code=value==='off'?'globalThis.__lgMusicMixer?.stop()':'globalThis.__lgMusicMixer?.read('+JSON.stringify(value)+')';
    if(parent===r.guest.mainFrame)return r.guest.executeJavaScriptInIsolatedWorld(1006,[{code}]);
    if(parent&&!parent.detached&&/^https?:/.test(parent.url))return parent.executeJavaScript(code);
  }
  async function readMusic(r,value){
    if(typeof value!=='string'||value!=='off'&&!Object.hasOwn(musicSound.presets,value))return false;
    if(!alive(r)||!r.ready)return false;
    const cached=r.music,ticket=r.musicTicket=value==='off'?null:Symbol();
    if(value==='off')r.music=null;
    if(cached&&(value==='off'||Date.now()<cached.until)){
      try{
        const sample=musicSound.result(await pollMusic(r,cached.parent,value));
        if(value==='off'||ticket!==r.musicTicket||!alive(r))return false;
        if(sample)return sample;
      }catch{}
    }
    return value!=='off'&&ticket===r.musicTicket&&control(r,'theaterMusic',value);
  }
  function requestPageView(r){
    if(!r.onSiteControl||r.onEnded||r.local||r.url!==r.uri)return;
    const token=r.viewToken=Symbol();
    let attempt=0;
    const valid=()=>r.viewToken===token&&alive(r)&&r.ready;
    async function tryView(){
      if(!valid()||await control(r,'theaterView',attempt>=4))return;
      if(valid()&&++attempt<24)r.viewTimer=setTimeout(tryView,350);
    }
    void tryView();
  }
  function stopPageView(r){
    r.viewToken=null;
    clearTimeout(r.viewTimer);
  }
  async function keepQualityHere(r,choice,current){
    if(!r.ready||!current())return;
    if(choice?.blocked){
      emit('notice','该档位需要登录或额外权限，已保留当前播放');
      return;
    }
    // Only a registered embed can delegate to its own original player.
    // Never navigate to a popup-provided URL or change the app's active tab.
    if(!r.onSurface||r.url===r.uri||embedSource(r.uri)!==r.url)return;
    if(!choice){
      if(!r.paused){
        const code=`(()=>{const c=globalThis.__lgAutoQuality;delete globalThis.__lgAutoQuality;
          if(c&&c.until>=performance.now())c.resume();})()`;
        await r.guest.executeJavaScriptInIsolatedWorld(1006,[{code}]);
      }
      return;
    }
    if(!choice.height)return;
    r.resumeQuality={...choice,manual:true};
    r.url=r.uri;
    r.ready=false;
    r.guest.loadURL(r.uri).catch(()=>{}); // Existing guest reports load errors.
  }
  function prioritize(r,height,restore){
    clearTimeout(r.qualityTimer);
    const ticket=r.qualityTicket=Symbol();
    if(!restore?.manual)r.focusQuality=height;
    if(!r.ready||!alive(r))return;
    let retries=height<=480&&!restore?2:4;
    async function attempt(){
      if(ticket!==r.qualityTicket||!alive(r)||!r.ready)return;
      const ok=await control(r,'theaterQuality',{height,manual:restore?.manual,restore:restore&&{...restore,paused:r.paused}});
      if(!ok&&height&&ticket===r.qualityTicket&&alive(r)&&retries-- > 0)
        r.qualityTimer=setTimeout(attempt,650);
    }
    void attempt();
  }
  async function inspectSurface(r){
    const wc=r.guest,token=r.surface=Symbol();
    clearTimeout(r.surfaceTimer);
    const valid=()=>alive(r)&&r.surface===token;
    const result=(state,message)=>r.onSurface({state,message,src:r.src,original:r.url===r.uri});
    const code='('+theaterSurface.toString()+')()';
    const reveal='('+require('../search/crawler.cjs').revealPlayer.toString()+')()';
    let left=12,passive=12,reported='';
    // Leave slow work pages and prompts interactive. Once visible, only
    // observe them. Never re-click a button, dismiss a gate, or reload a
    // failed embed on a loop. Media start can still wake a late mount.
    function standby(state,message){
      if(!valid())return;
      if(state==='missing'&&r.url!==r.uri&&embedSource(r.uri)===r.url){
        r.url=r.uri;
        r.ready=false;
        wc.loadURL(r.uri).catch(()=>{}); // Only this slot's original work.
        return;
      }
      if(state!==reported){
        reported=state;
        result(state,message);
      }
      if(!valid())return;
      r.checkLate=inspect;
      if(passive-->0)r.surfaceTimer=setTimeout(inspect,1500);
    }
    async function inspect(){
      if(!valid())return;
      r.checkLate=null;
      clearTimeout(r.surfaceTimer);
      let state='wait';
      try{state=await wc.executeJavaScriptInIsolatedWorld(1006,[{code}]);}catch{}
      if(!valid())return;
      if(state==='gate')return standby('gate','站点需要确认或登录，已显示影片页面');
      if(state==='player'){
        requestPageView(r);
        if(!r.paused)void control(r,'focus',false);
        if(!r.paused&&!r.local){
          const check=async n=>{
            if(!valid()||r.paused||r.gestureUntil)return;
            if(await control(r,'theaterStartup',n)&&valid()&&n<2)
              r.surfaceTimer=setTimeout(()=>void check(n+1),12000);
          };
          void check(0);
        }
        const resume=r.resumeQuality;
        r.resumeQuality=null;
        if(resume||r.focusQuality)prioritize(r,resume?.height||r.focusQuality,resume);
        return result('player','');
      }
      if(reported==='gate')return standby('gate');
      if(state==='error')return standby('missing','播放器无法载入视频');
      if(state==='wait'&&left===10&&!r.paused){
        try{await wc.executeJavaScriptInIsolatedWorld(1006,[{code:reveal}]);}catch{}
        if(!valid())return;
      }
      if(--left<=0)return standby('missing','未找到独立播放器');
      r.surfaceTimer=setTimeout(inspect,450);
    }
    // A stalled third-party frame can block Electron's first isolated-world
    // probe even after DOM ready. Release only a stuck initial load on a
    // multi-line episode, never a playing, interactive or original page.
    let waiting=true;
    const release=r.hasMirror&&setTimeout(()=>{
      if(!waiting||!valid()||!r.ready||r.played||r.paused||r.gestureUntil||r.local||
          !wc.isLoadingMainFrame?.()||wc.getURL()!==r.uri)return;
      wc.stop();
    },10000);
    try{
      await wc.insertCSS(theaterStyle,{cssOrigin:'user'});
      await inspect();
    }catch{if(valid())result('missing','无法独立显示播放器');}
    finally{waiting=false;clearTimeout(release);}
  }
  function sound(r){
    if(alive(r))r.guest.setAudioMuted(!!(r.paused||r.muted||r.stageMuted));
  }
  host.on('did-attach-webview',(_event,wc)=>{
    let row;
    wc.setAudioMuted(true);
    protectView(wc,false,details=>row?.deniedLink?.(details).catch(()=>{}));
    wc.on('will-attach-webview',e=>e.preventDefault());
    wc.on('will-prevent-unload',e=>e.preventDefault());
    function guard(e,url){
      if(e.isMainFrame===false)return;
      const next=web(e.url||url);
      if(!row||!next||!withinSite(new URL(row.url).origin,next))e.preventDefault();
    }
    wc.on('will-navigate',guard);
    wc.on('will-redirect',guard);
    wc.once('dom-ready',()=>{
      const r=pending.get(wc.getURL());
      if(!r||wc.session!==r.session||slots.get(r.id)!==r){
        wc.close({waitForBeforeUnload:false});return;
      }
      pending.delete(r.blank);clearTimeout(r.expires);
      row=r;r.guest=wc;sound(r);
      // Keep navigation out of the player and the OS. A previous document,
      // room or a private local view must never steer the shared browser.
      if(allowPlayerLinks(r)){
        wc.on('did-navigate',()=>{r.linkToken=null;r.deniedLink=null;});
        wc.on('dom-ready',()=>{
          const token=r.linkToken=Symbol();
          const current=()=>alive(r)&&token===r.linkToken&&withinSite(new URL(r.url).origin,wc.getURL());
          if(current())r.deniedLink=playerLinks(wc,r.url,r.uri,current,
            url=>emit('theaterLink',{id:r.id,seq:r.seq,url}),choice=>keepQualityHere(r,choice,current));
        });
      }
      wc.on('did-navigate',()=>{
        stopPageView(r);r.music=r.musicTicket=null;
        if(!r.onSurface)return;
        r.surface=null;r.checkLate=null;r.ready=false;r.qualityTicket=null;clearTimeout(r.qualityTimer);
        clearTimeout(r.surfaceTimer);clearTimeout(r.focusTimer);
      });
      if(r.onEnded){
        wc.on('media-paused',()=>watchEnd(r));
        wc.on('did-navigate',()=>{r.ready=false;stopWatching(r);});
        wc.once('destroyed',()=>stopWatching(r));
      }
      // Only trusted guest input may take over a manually paused or muted
      // theater player. Background autoplay must never steal the audio route.
      if(r.onSiteControl&&!r.onEnded){
        const interact=()=>{
          if(!alive(r)||!r.ready)return;
          stopPageView(r);
          r.gestureUntil=Date.now()+1200;
          if(r.paused&&!r.canResume)return;
          if(r.canResume)r.resumeUntil=Date.now()+3000;
          if(r.muted&&!r.stageMuted)r.onSiteControl('activate');
        };
        wc.on('before-mouse-event',(_event,input)=>{
          if(input.type==='mouseDown'&&input.button==='left')interact();
        });
        wc.on('before-input-event',(_event,input)=>{
          if(input.type==='keyDown'&&['Space','Enter','KeyK','KeyM','KeyF','ArrowUp','ArrowDown'].includes(input.code))interact();
        });
      }
      wc.on('media-started-playing',()=>{
        if(!alive(r))return;
        r.played=true;
        if(r.ready&&r.checkLate)void r.checkLate();
        else if(r.ready&&r.onSurface)void wc.executeJavaScriptInIsolatedWorld(1006,[{code:'globalThis.__lgRebindPrimary?.()'}]).catch(()=>{});
        if(r.paused&&r.canResume&&Date.now()<r.resumeUntil){
          r.paused=r.canResume=false;
          sound(r);r.onSiteControl('resume');
        }
        if(r.paused)void control(r,'pause');
        else if(r.onEnded){
          if(!r.muted)void control(r,'listen');
          void watchEnd(r);
        }
      });
      wc.on('dom-ready',()=>{
        if(!alive(r))return;
        r.ready=true;
        if(r.onSurface)void inspectSurface(r);
        else requestPageView(r);
        if(r.onEnded&&r.url!==r.uri&&wc.insertCSS){
          // A few pixels of player overflow can otherwise add white strips
          // to every projected screen. The original page remains untouched.
          void wc.insertCSS('html,body{scrollbar-width:none!important}').catch(()=>{});
        }
        if(r.paused){void control(r,'pause');return;}
        if(r.onSurface)return;
        if(r.focusQuality&&r.onSiteControl&&!r.onEnded)prioritize(r,r.focusQuality);
        if(r.onEnded)void watchEnd(r);
        let left=10;
        clearTimeout(r.focusTimer);
        const focus=async()=>{
          if(!alive(r)||r.paused||await control(r,'focus',!!r.onEnded&&!r.muted))return;
          if(alive(r)&&--left>0)r.focusTimer=setTimeout(focus,650);
        };
        void focus();
      });
      wc.loadURL(r.url).catch(()=>{}); // did-fail-load is handled on the guest element.
    });
  });
  function action({id,seq,cmd,value,fromSite,canResume}){
    const r=slots.get(id);
    if(!r||r.seq!==seq)return;
    if(cmd==='mode'||cmd==='retry')return open({...r,original:cmd==='mode'?value===true:r.url===r.uri});
    if(cmd==='close')return close(id);
    if(cmd==='stageMute'){r.stageMuted=value===true;sound(r);return;}
    if(!r.onEnded&&(r.onSurface||r.onSiteControl)){
      if(cmd==='theaterQuality'&&[0,360,480,720,1080].includes(value))return prioritize(r,value);
      if(cmd==='theaterProgress')return control(r,cmd);
      if(cmd==='theaterMusic')return readMusic(r,value);
      if(cmd==='theaterVolume'&&!r.stageMuted&&Number.isFinite(value)&&value>=0&&value<=1)return control(r,cmd,value);
    }
    if(r.onEnded&&cmd==='roomProgress')return control(r,cmd);
    if(r.onEnded&&cmd==='roomVolume'&&Number.isFinite(value)&&value>=0&&value<=1)return control(r,cmd,value);
    if(cmd==='cancelFrames')return r.capturing?.cancel();
    if(cmd==='seek'||cmd==='pause'&&value)r.capturing?.cancel();
    if(cmd==='pause'){
      r.canResume=!!(value&&canResume&&r.onSiteControl&&!r.onEnded);r.resumeUntil=0;
      r.paused=!!value;sound(r);
      if(r.paused)stopWatching(r);
      void control(r,r.paused?'pause':'play',!!r.onEnded&&!r.muted);
      if(!r.paused&&r.onEnded)void watchEnd(r);
    }else if(cmd==='mute'){
      r.muted=!!value;sound(r);
      if(!r.muted&&!r.stageMuted&&!fromSite)void control(r,'listen');
    }else if(cmd==='seek'&&Number.isFinite(value)&&value>=0)void control(r,'seek',value);
  }
  let serial=0;
  async function preview({id,seq,randomize=false}={}){
    const r=slots.get(id);
    if(!r||r.seq!==seq||!r.ready||r.capturing||!alive(r))return null;
    const wc=r.guest,ticket=randomize===true?++serial:0;
    const cancelled=Promise.withResolvers();
    const token=r.capturing={cancel(){
      if(r.capturing!==token)return;
      delete r.capturing;
      cancelled.resolve(null);
      if(ticket&&alive(r)){
        const code='globalThis.__lgWall?.cancel?.('+ticket+')';
        void wc.executeJavaScriptInIsolatedWorld(1006,[{code}]).catch(()=>{});
      }
    }};
    const timer=setTimeout(token.cancel,ticket?5000:2000);
    async function capture(){
      const url=wc.getURL(),zoom=wc.getZoomFactor();
      const valid=()=>r.capturing===token&&alive(r)&&!wc.isLoadingMainFrame()&&
        wc.getURL()===url&&wc.getZoomFactor()===zoom;
      if(!valid()||!withinSite(new URL(r.url).origin,url))return null;
      const inspect=(key=0,cropOnly=false)=>wc.executeJavaScriptInIsolatedWorld(1006,
        [{code:'('+videoArea.toString()+')('+key+','+cropOnly+')'}]);
      const before=await inspect(ticket);
      if(!before||!valid())return null;
      if(before.url){
        if(!before.url.startsWith('data:image/jpeg;base64,')||before.url.length>512*1024)return null;
        return {url:before.url,seconds:before.seconds,seekable:before.seekable};
      }
      const x=Math.ceil(before.left*zoom)+1,y=Math.ceil(before.top*zoom)+1;
      const width=Math.floor((before.left+before.width)*zoom)-x-1;
      const height=Math.floor((before.top+before.height)*zoom)-y-1;
      if(width<64||height<40||width*height>8500000)return null;
      const frame=await wc.capturePage({x,y,width,height},{stayHidden:true,stayAwake:true});
      if(!valid()||!frame||frame.isEmpty())return null;
      const after=await inspect(0,true);
      if(!after||!valid()||Math.abs(after.seconds-before.seconds)>2||
        ['left','top','width','height','documentTime','videoId'].some(k=>before[k]!==after[k]))return null;
      const size=frame.getSize(),scale=Math.min(1,420/size.width,320/size.height);
      const tile=scale===1?frame:frame.resize({width:Math.round(size.width*scale),quality:'good'});
      const bytes=tile.toJPEG(76);
      return bytes.length?{url:'data:image/jpeg;base64,'+bytes.toString('base64'),seconds:before.seconds,seekable:before.seekable}:null;
    }
    try{
      return await Promise.race([capture(),cancelled.promise]);
    }catch{return null;}
    finally{clearTimeout(timer);if(r.capturing===token)delete r.capturing;}
  }
  host.on('render-process-gone',()=>closeAll());
  host.on('destroyed',()=>closeAll());
  return {open,action,close,closeAll,closeSite,preview,canFullscreen,theater:true};
}
module.exports={createShowWeb,roomEnded,frameControl,theaterStyle,theaterSurface};
