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
  const hosted=theater===true&&globalThis.__lgHostedVideo?.();
  if(hosted==='gate')return cmd==='mixEnded'?{gate:true}:false;
  if(hosted)media.push(hosted);
  if(cmd==='pause'){
    for(const el of media)if(!el.paused)el.pause();
    if(!theater)return true;
  }
  if(theater){
    const blocked='dialog[open],[aria-modal=true],[role=dialog],[role=alertdialog],input[type=password],'+
      '[data-sitekey],[data-paywall],.login-mask,.login-panel,.login-required,.age-gate,.captcha,.consent';
    if([...document.querySelectorAll(blocked)].some(el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true})&&
        !(theater===true&&globalThis.__lgIsPlayerPanel?.(el))))
      return cmd==='mixEnded'?{gate:true}:false;
    if(cmd==='theaterStall'){
      // Even in a nested player, the outer page can own the access prompt.
      const stop='.paywall,.trial,.trial-tip,.preview-tip,.ad-countdown,.ad-playing,.video-ad,[data-members-only],'+
        '[data-age-gate],[data-consent],[data-captcha],.age-check,.age-verification,.vip-only,.pay-mask,.subscribe-overlay,[data-trial],[data-paywall],[data-preview],[data-login-required],'+
        '[class*="ad-skip"],[class*="skip_offset"],[class*="vast_video"],.vip-mask,.login-overlay,.captcha-container';
      if([...document.querySelectorAll(stop)].some(el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true})))return false;
    }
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
  // A centred 4:3 stage can be narrower than the generic viewport
  // threshold. Keep controls on the exact media the player started,
  // never a replacement, an inset preview or a second video.
  const cuedFrame=el=>{
    if(theater!=='nested'||globalThis.__lgCuedFrameVideo!==el||
       media.length!==1||el.error||el.mediaKeys||el.srcObject||el.readyState<1||
       !el.closest('.player,.video-player,[data-player]'))return false;
    const r=el.getBoundingClientRect();
    return r.width>=innerWidth*.70&&r.width<=innerWidth+2&&
      r.height>=innerHeight*.94&&r.height<=innerHeight+2&&
      Math.abs(r.left+r.right-innerWidth)<=4&&Math.abs(r.top+r.bottom-innerHeight)<=4;
  };
  const video=media.filter(el=>el.tagName==='VIDEO'&&(theater!==true||el.hasAttribute('data-lg-primary'))&&
    el.clientWidth>120&&el.clientHeight>70&&
    (!theater||!el.closest('aside,nav,[hidden],.ad,.ads,[data-ad],.recommend,.preview,.video-preview')&&
      (!el.closest('[aria-hidden=true]')||
        // A player can describe the visible image through its accessible
        // controls. Only allow the sole viewport-sized video in its frame.
        (theater==='nested'||theater===true&&el.played.length&&el.matches('[aria-hidden=true]')&&
           (el===globalThis.__lgCuedWork||el.closest('.stage,[class$="_stage"],[class$="-stage"]')))&&(el.clientWidth>=innerWidth*.82&&el.clientHeight>=innerHeight*.72||cuedFrame(el))&&
        !el.closest('a,form,[inert],.promo,.teaser,.trailer,[data-sponsored],.ad-player,[data-advertisement],.trial,.paywall')&&
        !media.some(other=>other!==el&&other.tagName==='VIDEO'&&other.clientWidth>120&&other.clientHeight>70)))&&
    el.checkVisibility({checkVisibilityCSS:true,checkOpacity:true}))
    .sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];
  if(cmd==='mixEnded')return {ended,width:video?.videoWidth,height:video?.videoHeight};
  const dialog=document.querySelector('[role=dialog]:not([hidden])');
  // A closed player menu can retain a full-size layout box. The theater
  // gate above already checks every CSS-visible dialog, including nested
  // frames. Non-theater playback keeps its original conservative guard.
  if(!video||!theater&&dialog?.getClientRects().length)return false;
  if(cmd==='theaterStall'){
    // Require an attempted, public start with no metadata, not a slow buffer,
    // an explicit pause, an ad, a trial, or a handoff to protected media.
    if(video.loop||video.mediaKeys||video.srcObject||video.played.length||video.buffered.length||
      video.ended||video.currentTime||video.readyState||video.videoWidth||video.videoHeight||
      video.closest('.ad-player,.promo,.trailer,[data-trailer],.trial,.paywall,[data-paywall],[data-sponsored]'))return false;
    const error=[2,3,4].includes(video.error?.code);
    const empty=theater==='nested'&&!video.currentSrc&&video.networkState===0&&
      !video.getAttribute('src')&&!video.querySelector('source[src]')&&video.getAttribute('preload')!=='none';
    // Some HLS widgets create an empty blob and keep it paused after the
    // manifest transport fails. Passive pause alone must never switch lines.
    const interrupted=theater==='nested'&&value?.failed===true&&video.networkState===2&&
      video.currentSrc.startsWith('blob:')&&video.preload!=='none'&&
      !video.closest('[data-drm],[data-encrypted],.drm-player,.preview-player,.preroll-player,[class*="creative-player" i]');
    if(!error&&!empty&&!interrupted&&(video.paused||!video.currentSrc||video.networkState!==2))return false;
    if(theater==='nested'&&(document.readyState==='loading'||video.clientWidth<innerWidth*.55||
        video.clientHeight<innerHeight*.45||media.filter(el=>el.tagName==='VIDEO'&&el.clientWidth>=240&&
          el.clientHeight>=130&&el.checkVisibility({opacityProperty:true,visibilityProperty:true})).length!==1))return false;
    if((value?.round??value)===0){
      video.__lgWaitingSource=video.currentSrc;
      return true;
    }
    return Object.hasOwn(video,'__lgWaitingSource')&&video.__lgWaitingSource===video.currentSrc;
  }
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
    // play() on an empty, cued element can leave it permanently pending
    // and keep the site's own Play action from attaching the first track.
    if(theater==='nested'&&!video.currentSrc&&!video.src&&!video.srcObject&&video.networkState===0&&
        !video.querySelector('source[src]')&&document.querySelector('button[class*="play" i],button[data-action="play"]'))return true;
  }
  if(cmd==='focus'||cmd==='play')video.play().then(()=>{if(value===true)video.muted=false;}).catch(()=>{});
  else if(cmd==='listen'){if(theater&&!video.volume)video.volume=1;video.muted=false;}
  else if(cmd==='seek'&&Number.isFinite(video.duration)&&value<=video.duration)video.currentTime=value;
  return true;
}

// Use only the site's published player, keeping its scripts and controls
// together. No URLs, tokens or page content leave the isolated world.
// Flowplayer can report "paused" on an untouched splash before any media
// exists. Only start its own visible transport button in the active theater.
function startSplash(embedded=false){
  if(globalThis.__lgRevealed||document.readyState==='loading'||
    document.querySelector('video,audio,[data-drm]'))return false;
  const visible=el=>el.clientWidth>0&&el.clientHeight>0&&el.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const blocked='dialog[open],[aria-modal=true],[role=dialog],[role=alertdialog],input[type=password],'+
    '[data-sitekey],[data-paywall],[data-age-gate],[data-consent],.login-mask,.login-panel,.login-required,.age-gate,.captcha,.consent,'+
    '.paywall,.trial,.trial-tip,.ad-countdown,.video-ad,.ad-playing,.is-ad,.vip-mask,.captcha-container';
  if([...document.querySelectorAll(blocked)].some(visible))return false;
  const buttons=[...document.querySelectorAll('.is-splash.is-paused .fp-player .fp-controls .fp-play:not([href])')].filter(visible);
  if(buttons.length!==1)return false;
  const button=buttons[0],box=button.closest('.fp-player');
  if(!box||box.clientWidth<Math.max(320,innerWidth*.65)||box.clientHeight<Math.max(180,innerHeight*.55)||
    button.textContent.trim()||button.closest('a[href],form,[inert],[hidden],[aria-hidden=true],[disabled],[aria-disabled=true],'+
    '[target],[download],[data-url],[data-href],aside,nav,footer,.ad,.ads,[data-ad],[data-sponsored],.preview,.trailer,'+
    '.recommend,.related,.subscribe,.vip,.is-playing,.is-error,.is-loading,.is-finished,.is-seeking'))return false;
  if(embedded){
    if(document.readyState!=='complete'||document.querySelector('iframe,object,embed')||
      button.closest('[data-login-required],.age-check,.age-verification,.subscribe-overlay,[data-trial]')||
      /login|verify|subscribe|buy|download|登录|验证|下载|购买|开通/i.test([button.ariaLabel,button.title].join(' ')))return false;
    const r=button.getBoundingClientRect();
    if(!button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))return false;
  }
  globalThis.__lgRevealed=location.href;
  button.click();
  return true;
}

// If a standalone player failed and we returned to the work page, the same
// embedded player may be waiting for its transport button. Inspect only the
// one frame in the foreground. Never ask it for addresses or page content.
function splashFrame(nested=false){
  const visible=el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true})&&el.getClientRects().length;
  const gates='dialog[open],[aria-modal=true],[role=dialog],[role=alertdialog],input[type=password],'+
    '[data-sitekey],[data-paywall],[data-age-gate],[data-consent],[data-login-required],[data-drm],'+
    '.login-mask,.login-panel,.login-required,.age-gate,.captcha,.consent,.paywall,.trial,.trial-tip,'+
    '.ad-countdown,.video-ad,.ad-playing,.is-ad,.vip-mask,.captcha-container,.pay-mask,.subscribe-overlay';
  if(document.readyState==='loading'||[...document.querySelectorAll(gates)].some(visible))return -1;
  const frames=document.querySelectorAll(nested?'iframe[data-lg-primary]':'iframe[data-lg-primary][allowfullscreen]');
  if(frames.length!==1)return -1;
  const frame=frames[0];
  if(!visible(frame)||frame.clientWidth<Math.max(320,innerWidth*.65)||frame.clientHeight<Math.max(180,innerHeight*.55)||
      frame.closest('nav,aside,form,a,[inert],[hidden],[aria-hidden=true],[data-ad],.ad,.ads,.promo,.preview,.recommend,.trailer,[data-sponsored]'))return -1;
  const r=frame.getBoundingClientRect();
  if(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)!==frame)return -1;
  if(nested && frame.matches('[class*="oembed" i]')){
    // Navigate one level inside a same-origin embed shell, only if the
    // parent and child point at the same visible, full-size player.
    const doc=frame.contentDocument;
    if(!doc || doc.location.origin!==location.origin ||
       !/(?:^|\/)oembed(?:\/|\.|$)/i.test(doc.location.pathname) ||
       doc.querySelector('video,audio,embed,object') || doc.querySelectorAll('iframe').length!==1 ||
       [...doc.querySelectorAll(gates)].some(visible))return -1;
    const inner=doc.querySelector('iframe[allowfullscreen]');
    if(!inner||!visible(inner)||inner.hasAttribute('srcdoc')||!inner.src||
       inner.clientWidth<frame.clientWidth*.8||inner.clientHeight<frame.clientHeight*.8||
       inner.closest('form,a,aside,nav,[hidden],[inert],[aria-hidden=true],.ad,.ads,.promo,.preview,.recommend,.trailer,[data-ad],[data-sponsored]'))return -1;
    const u=new URL(inner.src),box=inner.getBoundingClientRect();
    if(u.protocol!=='https:'||u.password||u.username||!/\/(?:embed|player)\/[\w-]+/.test(u.pathname)||
       doc.elementFromPoint(box.left+box.width/2,box.top+box.height/2)!==inner)return -1;
    inner.setAttribute('data-lg-primary','');
    for(let i=0;i<window.frames.length;i++)if(window.frames[i]===frame.contentWindow)return [i,0];
    return -1;
  }
  if(nested&&!frame.hasAttribute('allowfullscreen'))return -1;
  for(let i=0;i<window.frames.length;i++)if(window.frames[i]===frame.contentWindow)return i;
  return -1;
}
// Some embedded players deliberately leave their <video> empty until a
// single central Play control is activated. Never start a second track,
// undo a pause or interact with consent, access controls or advertisements.
// A dedicated embed can put its native controls and media in one open
// custom element. Inspect only the visible centre of a full-window embed.
// The isolated world retains the actual node; site-supplied attributes
// alone cannot nominate an alternative stream or a second player.
function startHostedVideo(){
  if(globalThis.__lgRevealed||document.readyState!=='complete'||
      document.querySelector('video,audio,iframe,object,embed'))return false;
  const x=innerWidth/2,y=innerHeight/2,host=document.elementFromPoint(x,y);
  if(!host?.localName.includes('-')||!host.matches('.embed,.video-player,[data-player]')||
      !host.shadowRoot||host.shadowRoot.mode!=='open')return false;
  const root=host.shadowRoot,video=root.querySelector('video');
  const full=el=>el&&el.clientWidth>=Math.max(240,innerWidth*.94)&&el.clientHeight>=Math.max(130,innerHeight*.94)&&
    el.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const unsafe='a,form,nav,aside,footer,[inert],[hidden],[aria-hidden=true],[aria-disabled=true],[disabled],'+
    '.ad,.ads,[data-ad],[data-sponsored],[data-trailer],.promo,.preview,.trailer,.recommend,.teaser,[data-encrypted],[data-drm]';
  const stop='dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true],input[type=password],'+
    '[data-sitekey],[data-privacy],[data-paywall],[data-trial],[data-age-gate],[data-consent],[data-captcha],'+
    '.login-required,.login-mask,.login-panel,.age-gate,.captcha,.consent,.paywall,.trial,.trial-tip,.ad-playing,'+
    '.ad-countdown,.video-ad,.jw-flag-ads,.jw-flag-ad-playing,.preroll-player,.video-preroll,[data-members-only]';
  const blocked=tree=>[...tree.querySelectorAll(stop)].some(el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true}));
  const current=()=>{
    if(!host.isConnected||!video?.isConnected||video.getRootNode()!==root||!full(host)||!full(video)||
       video.loop||video.mediaKeys||video.srcObject||video.closest(unsafe)||host.closest(unsafe)||
       root.querySelectorAll('video,audio,iframe,object,embed').length!==1||
       document.querySelector('video,audio,iframe,object,embed'))return null;
    return blocked(document)||blocked(root)?'gate':video;
  };
  if(!video||current()!==video||!video.paused||video.ended||video.currentTime||video.played.length||video.error)return false;
  const buttons=[...root.querySelectorAll('button,[role=button]')].filter(b=>{
    if(b.closest(unsafe)||b.matches('[aria-haspopup],[aria-expanded],[aria-pressed=true],[data-url],[data-href],[formaction]')||
       b.querySelector('a,button,input,iframe,[role=button]')||!b.checkVisibility({opacityProperty:true,visibilityProperty:true}))return false;
    const labels=[b.ariaLabel,b.title,b.innerText].map(s=>s?.trim()).filter(Boolean);
    const r=b.getBoundingClientRect();
    return labels.length&&labels.every(s=>/^(?:play(?: video)?|播放(?:视频)?)$/i.test(s))&&
      r.width>=32&&r.height>=32&&r.width<=x*.75&&r.height<=y*.9&&b.contains(root.elementFromPoint(x,y));
  });
  if(buttons.length!==1)return false;
  globalThis.__lgRevealed=location.href;
  globalThis.__lgHostedVideo=current;
  buttons[0].click();
  return true;
}
function startCuedVideo(workPage=false){
  if(globalThis.__lgRevealed||document.readyState!=='complete'||
     document.querySelector('object,embed,[data-drm],[data-encrypted=true]'))return false;
  const visible=e=>e.clientWidth>0&&e.clientHeight>0&&e.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const gate='iframe,dialog[open],[aria-modal=true],[role=dialog],[role=alertdialog],input[type=password],'+
    '[data-sitekey],[data-paywall],[data-trial],[data-age-gate],[data-consent],[data-captcha],[data-login-required],'+
    '.login-mask,.login-panel,.login-required,.age-gate,.captcha,.consent,.paywall,.trial,.trial-tip,.ad-countdown,'+
    '.video-ad,.ad-playing,.is-ad,.vip-mask,.captcha-container,.pay-mask,.subscribe-overlay';
  if([...document.querySelectorAll(gate)].some(visible))return false;
  const excluded=gate+',a[href],form,aside,nav,footer,[disabled],[aria-disabled=true],[inert],[aria-hidden=true],[hidden],'+
    '[target],[download],[data-url],[data-href],[data-ad],[data-sponsored],.ad,.ads,.promo,.preview,.trailer,.recommend,.related';
  const videos=[...document.querySelectorAll('video')];
  // Some players keep separate, initially empty audio and video elements.
  // aria-hidden on the media element is common while its *visible* button
  // describes the poster. Never relax the button or its ancestors.
  const audio=[...document.querySelectorAll('audio')];
  const mediaExclusions=excluded.replace(',[aria-hidden=true]','');
  // An embedded player may prepare its own empty MediaSource before
  // displaying the transport. Use only the visible, named start button.
  // Never call play on a hidden element, or resume a previously played one.
  if(!workPage&&!audio.length&&videos.length===1&&window!==window.top&&innerWidth>=300&&innerHeight>=160){
    const v=videos[0],box=v.closest('.player,.video-player,[data-player]');
    // Older lecture footage is often 4:3. Measure the control from
    // the actual video edge, requiring a centred, full-height stage.
    const stage=box?.getBoundingClientRect();
    if(box&&box.querySelectorAll('button[data-play-button]').length===1&&visible(box)&&
       stage.width>=innerWidth*.70&&stage.height>=innerHeight*.94&&stage.width<=innerWidth+2&&stage.height<=innerHeight+2&&
       Math.abs(stage.left+stage.right-innerWidth)<=4&&Math.abs(stage.top+stage.bottom-innerHeight)<=4&&
       Math.abs(v.clientWidth-stage.width)<4&&Math.abs(v.clientHeight-stage.height)<4&&v.paused&&
       !v.played.length&&!v.currentTime&&!v.ended&&!v.loop&&!v.srcObject&&!v.error&&!v.mediaKeys&&
       !v.readyState&&v.networkState===2&&v.src.startsWith('blob:')&&v.currentSrc===v.src&&
       !v.closest(mediaExclusions)&&!document.querySelector('[data-members-only],.ad-player,.preroll-player,.age-check')){
      const controls=[...box.querySelectorAll('button[type=button][data-play-button]')].filter(b=>{
        if(b.form||!visible(b)||b.closest(excluded)||b.matches('[aria-pressed],[aria-haspopup],[aria-expanded],[formaction]')||
           b.querySelector('a,input,iframe,button,[role=button]')||b.ariaLabel||b.title)return false;
        const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
        return /^(?:播放|play)$/i.test(b.innerText.trim())&&
          x>=stage.left&&x<stage.left+stage.width*.18&&y>stage.top+stage.height*.8&&y<stage.bottom&&
          r.width>=30&&r.width<innerWidth*.28&&r.height>=24&&r.height<innerHeight*.25&&
          b.contains(document.elementFromPoint(x,y));
      });
      if(controls.length===1){
        globalThis.__lgRevealed=location.href;
        globalThis.__lgCuedFrameVideo=v;
        controls[0].click();
        return true;
      }
    }
  }
  if(audio.length&&(videos.length!==2||audio.length>2||audio.some(a=>visible(a)||a.controls||a.autoplay)))return false;
  // A public media catalogue can omit all sharing metadata. In that case
  // use the exact URL label, visible heading and document title together.
  // Require the same named control in this player's own main region.
  const normalizeWork=s=>(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const stageTitle=workPage&&videos.length===1&&!audio.length&&(()=>{
    const v=videos[0];
    if(window!==window.top||location.protocol!=='https:'||location.search||location.hash||
       !/^\/media\/[^/]+\/[\w-]{6,50}\/?$/i.test(location.pathname)||!v.matches('[aria-hidden=true]')||
       !v.closest('main,article,[role=main]')||!v.closest('[class*="player" i],[id*="player" i]')||
       v.parentElement.closest('[aria-hidden=true],header,.teaser,.trial,.preroll-player,[data-preview]')||
       document.querySelector('meta[property^="og:"],iframe,form[action*="login" i],.restricted,[data-advertisement]'))return '';
    let slug='';
    try{slug=normalizeWork(decodeURIComponent(location.pathname.split('/')[2]));}catch{return '';}
    const landmark='main,article,[role=main]';
    const primary=!!document.querySelector('h1');
    const h=[...document.querySelectorAll(primary?'h1':'h2')].filter(h=>visible(h)&&!h.closest(excluded)&&
      (primary||h.closest(landmark)&&h.closest(landmark)===v.closest(landmark)&&
        !h.closest('a,button,form,header,.related,.recommend,.card,.video-card,.preview')&&normalizeWork(h.innerText)===slug));
    if(h.length!==1)return '';
    const label=normalizeWork(h[0].innerText);
    return label.length>=6&&label===slug&&normalizeWork(document.title).startsWith(label)?label:'';
  })();
  // A public work can preload a first frame while waiting for the exact
  // named start control below. This exception is for one silent, untouched
  // MediaSource on the published work page, never for arbitrary media.
  const prepared=workPage && videos.length===1 && !audio.length && (()=>{
    const v=videos[0],rect=v.getBoundingClientRect();
    if(location.protocol!=='https:'||!v.matches('[aria-hidden=true]')||!visible(v)||
       !v.currentSrc.startsWith('blob:'+location.origin+'/')||v.readyState<2||v.videoWidth<1||v.videoHeight<1||
       !Number.isFinite(v.duration)||v.duration<60||v.controls||v.autoplay||
       !v.closest('main,article,[role=main]')||v.parentElement.closest('[aria-hidden=true],header,.teaser,.trial,.preroll-player,[data-preview]')||
       rect.left<0||rect.top<0||rect.right>innerWidth+2||rect.height>innerHeight+2||rect.top>innerHeight-rect.height*.4||
       document.querySelector('iframe,[data-advertisement],.ad-playing,.trial-tip,.pay-mask'))return false;
    // A named catalogue player can preload its first frame without
    // social metadata. Its slug, page title and heading already match.
    // The button below must still advertise that exact name in this stage.
    if(stageTitle)return true;
    const norm=s=>(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
    const title=norm(document.querySelector('meta[property="og:title"]')?.content);
    return title.length>=5&&!!document.querySelector('meta[property="og:video"][content],meta[property="og:video:secure_url"][content]')&&
      [...document.querySelectorAll('h1,h2')].some(h=>visible(h)&&!h.closest(excluded)&&norm(h.innerText)===title);
  })();
  if(!videos.length||videos.length>2||[...videos,...audio].some(v=>!v.paused||v.played.length||v.ended||v.currentTime||
      !prepared&&(v.src||v.currentSrc||v.querySelector('source[src]')||v.networkState||v.readyState)||
      v.srcObject||v.mediaKeys||v.error||v.loop||v.closest(mediaExclusions)||v.closest('[aria-hidden=true]')&&!visible(v)))return false;
  const surfaces=videos.filter(v=>v.clientWidth>=Math.max(300,innerWidth*.7)&&v.clientHeight>=Math.max(160,innerHeight*.65));
  if(surfaces.length!==1||videos.some(v=>v!==surfaces[0]&&(visible(v)||!v.closest('.video-js,[data-player]')?.contains(surfaces[0]))))return false;
  const surface=surfaces[0].getBoundingClientRect();
  // Some poster decks park their empty video exactly one slide above
  // the viewport. Only the sole, full-frame slot can use the visible
  // poster's centre. Partially scrolled or small players stay ineligible.
  const parked=videos.length===1&&Math.abs(surface.left)<2&&Math.abs(surface.bottom)<2&&
    Math.abs(surface.width-innerWidth)<2&&Math.abs(surface.height-innerHeight)<2;
  const area=parked?{left:0,top:0,width:innerWidth,height:innerHeight}:surface;
  const align=prepared && area.bottom>innerHeight+area.height*.2;
  const hits=[...document.querySelectorAll('button[class*="play" i],button[data-action="play"]')].filter(b=>{
    if(!visible(b)||b.form||b.hasAttribute('formaction')||b.closest(excluded)||
       b.matches('[aria-haspopup],[aria-expanded],[aria-pressed=true]')||
       b.querySelector('a,button,iframe,input,[role=button]'))return false;
    const labels=[b.ariaLabel,b.title,b.innerText].map(s=>s?.trim()).filter(Boolean);
    if(workPage){
      // A full-window public lecture may use an accessible title rather
      // than a bare Play button. Match the exact advertised work, never
      // a suggestion or an unlabelled play action elsewhere on the page.
      const normalize=s=>(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
      const name=stageTitle||normalize(document.querySelector('meta[property="og:title"]')?.content);
      const cue=normalize(b.ariaLabel)
      const region=surfaces[0].closest('main,article,[role=main]')
      // A lecture player may announce "Play title: <work>" or "Play entry".
      // Require the exact advertised action and the matching visible heading.
      const action=/^play(?:\s+|\s*[:,.-]\s*)(entry|title)\b/i.exec(b.ariaLabel||'')
      const entry=!stageTitle && action && cue==='play'+action[1].toLowerCase()+name &&
        name.length>=6 && location.protocol==='https:' && region?.contains(b) &&
        document.querySelectorAll('h1').length===1 && [...region.querySelectorAll('h1')].some(h=>
          visible(h)&&!h.closest(excluded)&&normalize(h.innerText)===name) &&
        !!document.querySelector('meta[property="og:video"],meta[property="og:video:secure_url"]')
      if(videos.length!==1||!/^\/(?:media|video|videos)\//i.test(location.pathname)||!visible(surfaces[0])||
         !b.matches('[class*="pre-playback-play-button" i]')||!/^play\b/i.test(b.ariaLabel||'')||
         (stageTitle?!surfaces[0].closest('main,article,[role=main]').contains(b):
           !document.querySelector('meta[property="og:type"][content^="video"]'))||name.length<4||
         (!entry&&cue!=='play'+name)||!normalize(document.title).includes(name)||
         /subscribe|sign in|register|trailer|preview|advert|download|buy|payment|purchase|试[播看]|会员|广告|预告|付费|登录|验证|购买|下载/i.test(labels.join(' ')))return false;
    }else if(!labels.length||!labels.every(s=>/^(?:play(?: video)?|播放(?:视频)?|播放影片|开始播放)$/i.test(s)))return false;
    const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    return r.width>=36&&r.height>=36&&r.width<=area.width*.45&&r.height<=area.height*.55&&
      Math.abs(x-area.left-area.width/2)<area.width*.15&&Math.abs(y-area.top-area.height/2)<area.height*.16&&
      (align || b.contains(document.elementFromPoint(x,y)));
  });
  if(hits.length!==1)return false;
  // A tall masthead may leave the centre below the fold. Align only a
  // verified, partially visible work once. Re-read the whole document and
  // hit-test the new control position before attempting any interaction.
  if(align){
    const root=surfaces[0].closest('main,article,[role=main]');
    const front=document.elementFromPoint(area.left+area.width/2,(area.top+innerHeight)/2);
    if(globalThis.__lgAlignedWork || !front || !root?.contains(front) || !root.contains(hits[0]) ||
       front.closest(excluded)&&front!==surfaces[0])return false;
    globalThis.__lgAlignedWork=location.href;
    surfaces[0].scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    return startCuedVideo(true);
  }
  globalThis.__lgRevealed=location.href;
  if(workPage)globalThis.__lgCuedWork=surfaces[0];
  if(stageTitle)globalThis.__lgCuedTitle=stageTitle;
  hits[0].click();
  if((prepared||stageTitle) && area.bottom>innerHeight)surfaces[0].scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  return true;
}
async function startCuedEmbed(wc,active){
  if(!active())return false;
  const path=await wc.executeJavaScriptInIsolatedWorld(1006,[{code:'('+splashFrame.toString()+')(true)'}]);
  const chain=Array.isArray(path)?path:[path];
  if(!active()||chain.length<1||chain.length>2)return false;
  let child=wc.mainFrame;
  for(const i of chain){
    if(!Number.isSafeInteger(i)||i<0)return false;
    child=child.frames[i];
    if(!child||child.detached||!child.url.startsWith('https://'))return false;
  }
  return await child.executeJavaScript('('+startCuedVideo.toString()+')()')===true;
}

async function startReturnedEmbed(wc,previous,active){
  if(!active()||!previous||!previous.startsWith('https://'))return false;
  const i=await wc.executeJavaScriptInIsolatedWorld(1006,[{code:'('+splashFrame.toString()+')()'}]);
  if(!active()||!Number.isSafeInteger(i)||i<0)return false;
  const child=wc.mainFrame.frames[i];
  if(!child||child.detached||child.url!==previous)return false;
  return await child.executeJavaScript('('+startSplash.toString()+')(true)')===true;
}

// Some public players show the selected route before creating their video.
// Activate only that already-selected button. Let the page itself handle
// loading and any native fallback. Never read URLs, choose a different
// episode, dismiss a prompt or follow a link.
function startSelectedLine(){
  if(globalThis.__lgRevealed||document.readyState==='loading'||
      document.querySelector('video,audio,[data-drm]'))return false;
  const visible=el=>el.clientWidth>0&&el.clientHeight>0&&el.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const stop='dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true],input[type=password],'+
    '[data-sitekey],[data-paywall],[data-consent],[data-captcha],[data-age-gate],[data-login-required],'+
    '.login-panel,.login-mask,.login-required,.age-gate,.age-verification,.consent,.captcha,.captcha-container,'+
    '.paywall,.pay-mask,.vip-mask,.trial,.trial-tip,.ad-playing,.is-ad,.ad-countdown,.video-ad,.subscribe-overlay';
  if([...document.querySelectorAll(stop)].some(visible)||
     [...document.querySelectorAll('iframe')].some(f=>visible(f)&&f.clientWidth>80&&f.clientHeight>60))return false;
  const unsafe='a,form,nav,aside,footer,[inert],[hidden],[aria-hidden=true],[disabled],[aria-disabled=true],'+
    '[download],[target],[data-href],[data-url],[formaction],.ad,.ads,[data-ad],[data-sponsored],'+
    '.related,.trailer,.preview,.recommend,.promo,.vip,.subscribe,.paywall';
  const stages=[...document.querySelectorAll('.player-stage,.video-stage,[data-player-stage]')].filter(el=>
    visible(el)&&el.clientWidth>=Math.max(innerWidth*.62,240)&&el.clientHeight>=Math.max(innerHeight*.45,130)&&
    !el.closest(unsafe));
  if(stages.length!==1)return false;
  const stage=stages[0],scope=stage.parentElement;
  if(!scope||scope===document.body||scope===document.documentElement||scope.clientHeight>innerHeight*1.6||
      !stage.querySelector('.player-hero,.player-poster,.video-poster,[data-poster]')||
      /付费|限免|会员|訂閱|订阅|权限|验证|请登录|扫码|解锁|试看|购买|地区限制|禁止访问|captcha|login|access denied|forbidden|subscribe|sign in/i.test(stage.innerText))return false;
  const buttons=[...scope.querySelectorAll('button[type=button]')].filter(b=>visible(b)&&
    /^(?:线路|線路|播放源|片源|server|source)\s*[a-z0-9一二三四五六七八九十甲乙丙]{1,5}(?:\s|$)/i.test(b.innerText.trim()));
  if(buttons.length<2||buttons.length>12||buttons.some(b=>b.parentElement!==buttons[0].parentElement||
    b.form||b.closest(unsafe)||b.innerText.length>40||b.querySelector('a,form,input,[role=button]')||
    /[\u4e00-\u9fff]/.test(b.innerText.replace(/线路|線路|播放源|片源|毫秒|高清|超清|蓝光|流畅|標清|标清|自动|已选|当前|推荐|[一二三四五六七八九十甲乙丙]/g,''))||
    /vip|payment|premium|download|sign in|login|subscribe|trial|episode|解锁|切换集|购买|付费|下载|验证|登录|会员/i.test([b.title,b.ariaLabel,b.innerText].join(' '))))return false;
  const marked=buttons.filter(b=>b.matches('[aria-selected=true],[aria-pressed=true],.is-selected,.selected,.is-active'));
  if(marked.length!==1)return false;
  const button=marked[0],rect=button.getBoundingClientRect();
  if(!button.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)))return false;
  globalThis.__lgRevealed=location.href;
  button.click();
  return true;
}


// A hidden player can already be mounted behind a "play video" poster.
// Only the site's own, unobstructed same-document control can open it.
// Remember the exact dialog and media in the isolated world so a different
// prompt, media replacement or registration form always stops automation.
// Operate the original, labelled Play control of a single public work.
// Do not derive the iframe address or load a different media source.
function startWorkPoster(mounted=false){
  if(globalThis.__lgRevealed||document.readyState==='loading'||
     document.querySelector('audio,object,embed,video[data-drm],[data-encrypted=true]'))return false;
  const visible=el=>el.clientWidth>0&&el.clientHeight>0&&el.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const access='[data-sitekey],[data-paywall],[data-trial],[data-age-gate],[data-consent],[data-captcha],[data-login-required],'+
    '.login-mask,.login-panel,.login-required,.age-gate,.captcha,.consent,.paywall,.trial,.trial-tip,.ad-countdown,'+
    '.video-ad,.ad-playing,.is-ad,.vip-mask,.captcha-container,.pay-mask,.subscribe-overlay,input[type=password],[data-drm]';
  const blocked=access+',dialog[open],[aria-modal=true],[role=dialog],[role=alertdialog]';
  if([...document.querySelectorAll(blocked)].some(visible))return false;
  const forbidden='a,aside,nav,footer,form,[disabled],[aria-disabled=true],[inert],[aria-hidden=true],[hidden],'+
    '[target],[download],[data-url],[data-href],[data-ad],[data-sponsored],.ad,.ads,.promo,.preview,.trailer,.recommend,.related';
  const work='[data-video-id][data-video-service]';
  const artwork='main [data-role][class*="video" i][class*="cover" i]:has(button[data-video-function][data-id])';
  const all=[...document.querySelectorAll('#video-holder,[data-video-holder],.player-layout-video.player-state-idle,article'+work+','+artwork)]
    .filter(e=>visible(e)&&!e.closest(forbidden+','+blocked)&&e.clientWidth>=320&&e.clientHeight>=180);
  if(all.length!==1)return false;
  const box=all[0],videos=[...document.querySelectorAll('video')];
  if(mounted&&(!box.querySelector('video[data-lg-primary]')||visible(videos[0])||!box.querySelector('.lazy-load-container')))return false;
  if(videos.length>1||videos.some(v=>!box.contains(v)||v.loop||v.mediaKeys||v.error||v.ended||v.currentTime||
      v.played.length||v.srcObject||v.closest('.ad,.ads,.promo,.trailer,[data-ad],[data-drm]')))return false;
  const normalize=s=>(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const risk=/login|verify|subscribe|sign (?:up|in)|register|trailer|preview|advert|download|buy|payment|purchase|试[播看]|会员|广告|预告|付费|登录|验证|购买|下载/i;
  const caption=normalize(document.title),heading=normalize(document.querySelector('h1')?.textContent);
  const ownTitle=t=>{
    const target=normalize(t).replace(/^(?:play|watch)(?:video|film|movie)?/,'');
    return /^(?:play|watch)\b/i.test(t)&&target.length>=3&&(target===heading||caption.includes(target));
  };
  const film=box.matches('article'+work),idle=box.matches('.player-layout-video.player-state-idle');
  if(idle&&box.querySelector('.player-top-catcher:is([inert],[aria-disabled=true],[disabled])'))return false;
  const poster=box.matches(artwork);
  if(poster&&(videos.length||!heading||!caption.includes(heading)||!box.querySelector('img,picture')||
     box.clientWidth<400||box.clientHeight<220||box.querySelectorAll('button').length!==1||
     !/(?:^|\/)(?:videos?|watch|play)\//i.test(location.pathname)))return false;
  const buttons=[...box.querySelectorAll(poster?'button[data-video-function][data-id][title]':film?'button[class*="play" i][aria-label]':idle?'.player-play button':
    '.lazy-load-container button[class*="play" i],.player-poster button[data-action=play]')].filter(b=>{
    if(!visible(b)||b.form||b.closest(forbidden+','+blocked)||b.hasAttribute('formaction')||
       b.matches('[aria-haspopup],[aria-expanded],[aria-pressed=true]')||b.querySelector('input,a,iframe,button,[role=button]'))return false;
    const labels=[b.ariaLabel,b.title,b.innerText].map(t=>t?.trim()).filter(Boolean);
    if(!labels.length||risk.test(labels.join(' ')))return false;
    if(idle)return videos.length===1&&box.querySelector('.player-mask.interactive')&&
      /^(?:play|lecture|lancer la lecture|démarrer la lecture|播放)(?:\b|$)/i.test(b.ariaLabel||'')&&
      b.clientWidth>=36&&b.clientHeight>=32;
    return b.clientWidth>=48&&b.clientHeight>=48&&labels.every(t=>/^(?:play(?: video)?|播放(?:视频)?)$/i.test(t)||ownTitle(t))&&
      (poster?/^(?:play(?: video)?|播放(?:视频)?)$/i.test(b.title.trim()):film?labels.some(ownTitle):videos.length===1&&!!heading);
  });
  if(buttons.length!==1)return false;
  const button=buttons[0],rect=button.getBoundingClientRect();
  const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
  if(y<0||y>=innerHeight){
    box.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
    return false;
  }
  const front=document.elementFromPoint(x,y);
  let trigger=button;
  if(!button.contains(front)){
    // Some idle players delegate the whole surface to a transparent
    // click catcher. Use the front element itself, never click behind it.
    if(!idle||!front?.matches('div.player-top-catcher')||!box.contains(front)||
       front.childElementCount||front.textContent.trim()||front.closest(forbidden.replace(',[aria-hidden=true]','')+','+blocked)||
       front.parentElement?.closest('[aria-hidden=true]')||getComputedStyle(front).pointerEvents==='none'||
       front.clientWidth<box.clientWidth*.9||front.clientHeight<box.clientHeight*.8||
       !front.contains(document.elementFromPoint(box.getBoundingClientRect().left+box.clientWidth/2,
         box.getBoundingClientRect().top+box.clientHeight/2)))return false;
    trigger=front;
  }
  if(film){
    const panels=document.querySelectorAll('[role=dialog][class*="player" i],.film-player[aria-modal=true]');
    if(panels.length!==1||document.querySelector('video,iframe')||visible(panels[0]))return false;
    const panel=panels[0];
    const basic=el=>el===panel&&el.isConnected&&!el.matches(access)&&
      !el.querySelector(access+',form,input:not([type=range]),[contenteditable=true],a[target]')&&
      !risk.test([el.ariaLabel,el.title,el.innerText?.slice(0,600)].join(' '));
    if(!basic(panel))return false;
    // The public frame may mount a tick after its dialog becomes
    // visible. Wait only for this initially empty, exact panel. A
    // different prompt, text or form still stops all automatic actions.
    const until=performance.now()+6500;
    globalThis.__lgPendingPlayerPanel=el=>performance.now()<until&&basic(el)&&
      !el.matches('[role=alertdialog]')&&!el.innerText?.trim()&&
      !el.querySelector('iframe,video,a,form,input,object,embed,[role=dialog]');
    globalThis.__lgIsPlayerPanel=el=>basic(el)&&el.querySelectorAll('video,iframe').length===1&&
      !!el.querySelector('video,iframe[allowfullscreen]');
  }
  globalThis.__lgRevealed=location.href;
  trigger.click();
  return true;
}

function startPosterPlayer(){
  if(globalThis.__lgRevealed||document.readyState==='loading')return false;
  const videos=document.querySelectorAll('video');
  if(videos.length!==1||document.querySelector('audio,[data-drm]'))return false;
  const video=videos[0];
  const visible=el=>el.getClientRects().length&&el.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const gates='[data-login-required],[data-paywall],[data-sitekey],[data-consent],[data-captcha],[data-trial],'+
    '[data-age-gate],.login-mask,.login-panel,.login-required,.subscription,.subscribe-overlay,.verify-panel,'+
    '.age-gate,.age-verification,.captcha,.consent,.paywall,.trial,.video-ad,.ad-playing,.vip-mask,.ad-countdown,input[type=password]';
  const unsafe='nav,aside,footer,form,[data-ad],.ad,.ads,[data-sponsored],.trailer,.preview,.related,.promo,'+
    '.recommend,[data-url],[data-href],[target],[download],[disabled],[aria-disabled=true]';
  if(video.error||!video.paused||video.currentTime||video.ended||video.loop||video.mediaKeys||video.srcObject||
     visible(video)||!video.closest('.video-js,.video-player,.player,[data-player]')||
     !video.currentSrc&&!video.src&&!video.querySelector('source[src]')||
     video.closest(unsafe)||[...document.querySelectorAll(gates+',dialog[open],[aria-modal=true],[role=dialog],[role=alertdialog]')].some(visible))return false;
  const risky=/登录|付费|验证|会员|试看|解锁|订阅|注册|下载|广告|扫码|购买|subscribe|login|sign (in|up)|verify|buy|payment|trial|download|trailer|preview|access denied/i;
  const buttons=[...document.querySelectorAll('a[href^="#"][aria-controls][data-open-modal],button[type=button][aria-controls][aria-haspopup=dialog]')].filter(b=>{
    if(!visible(b)||b.closest(unsafe+',[hidden],[inert],[aria-hidden=true]')||b.form||b.hasAttribute('formaction')||
        b.querySelector('a,input,iframe,[role=button]')||b.clientWidth<48||b.clientHeight<28)return false;
    const r=b.getBoundingClientRect();
    if(!b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))return false;
    const labels=[b.innerText,b.ariaLabel,b.title].map(s=>s?.trim()).filter(Boolean);
    return labels.length&&labels.every(s=>/^(?:open video player|play video|watch video|打开播放器|播放视频|播放影片|立即播放)$/i.test(s));
  });
  if(buttons.length!==1)return false;
  const b=buttons[0],id=b.getAttribute('aria-controls');
  if(!/^[\w-]{1,90}$/.test(id)||b.matches('a')&&(b.getAttribute('href')!=='#'+id||
     b.href!==location.href.split('#')[0]+'#'+id))return false;
  const panel=document.getElementById(id);
  if(!panel||!panel.matches('dialog,[role=dialog]')||!panel.contains(video)||visible(panel))return false;
  const valid=el=>el===panel&&panel.isConnected&&panel.contains(video)&&
    !panel.matches(gates)&&!panel.querySelector(gates+',form,iframe,input:not([type=range]),[contenteditable=true],[data-drm]')&&
    !risky.test([panel.ariaLabel,panel.title,panel.innerText?.slice(0,600)].join(' '));
  if(!valid(panel))return false;
  globalThis.__lgRevealed=location.href;
  globalThis.__lgIsPlayerPanel=valid;
  b.click();
  return true;
}

// Do not abort an active first media request merely because a player hides
// its video until metadata arrives. This is only a bounded wait, never a hit.
function loadingFirstVideo(){
  if(globalThis.__lgRevealed!==location.href||document.readyState==='loading')return false;
  const videos=[...document.querySelectorAll('video')];
  if(videos.length!==1)return false;
  const v=videos[0],container=v.closest('.fp-player,.player-stage,.video-stage,[data-player-stage]');
  if(!container||v.error||v.paused||v.ended||v.loop||v.readyState!==0||v.networkState!==2||
    !/^https:\/\//i.test(v.currentSrc)||v.clientWidth<Math.max(320,innerWidth*.65)||
    v.clientHeight<Math.max(180,innerHeight*.55)||!container.checkVisibility({opacityProperty:true,visibilityProperty:true})||
    v.closest('a,nav,aside,footer,[hidden],[inert],[aria-hidden=true],[data-ad],.ad,.ads,.is-ad,.video-ad,.promo,.preview,.trailer,.trial'))return false;
  return ![...document.querySelectorAll('dialog[open],[role=dialog],[aria-modal=true],[data-login-required],[data-drm],'+
    '[data-captcha],[data-consent],[data-paywall],.age-gate,.trial-tip,.captcha,.vip-mask,.paywall,.ad-countdown')]
    .some(el=>el.checkVisibility({visibilityProperty:true,opacityProperty:true})&&el.getClientRects().length);
}

function theaterSurface(strictGates=false,mirror=false){
  const visible=el=>el.clientWidth>0&&el.clientHeight>0&&
    el.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const gates='dialog[open],[aria-modal=true],[role=dialog],[role=alertdialog],input[type=password],'+
    '[data-sitekey],[data-paywall],.login-mask,.login-panel,.login-required,.age-gate,.captcha,.consent';
  const prompts=[...document.querySelectorAll(gates)].filter(el=>strictGates?
    el.checkVisibility({opacityProperty:true,visibilityProperty:true}):visible(el));
  if(prompts.length===1&&!strictGates&&globalThis.__lgPendingPlayerPanel?.(prompts[0]))return 'wait';
  if(prompts.some(el=>strictGates||!globalThis.__lgIsPlayerPanel?.(el)))return 'gate';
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
  // Some lecture players expose their controls to assistive technology
  // but tag the rendered picture as decorative. Require a published video,
  // a matching heading and an already playing, single visible player.
  function publishedWork(v){
    const box=v.closest(playerBox),rect=v.getBoundingClientRect();
    // Starting the verified work may reveal a narrow transport strip.
    // Allow only that small reflow on the same, already advancing element.
    const bottomSlack=v===globalThis.__lgCuedWork?Math.min(12,rect.height*.03):2;
    const normalize=s=>(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
    // Public catalogues can start the feature before we see a start button.
    // Only recognize a playing feature when the title, heading and slug agree.
    const trustedHeading=!document.querySelector('meta[property^="og:"]')&&(
      v===globalThis.__lgCuedWork && globalThis.__lgRevealed===location.href && globalThis.__lgCuedTitle ||
      (()=>{
        if(window!==window.top||location.protocol!=='https:'||location.search||location.hash||
           !/^\/media\/[^/]+\/[\w-]{6,50}\/?$/i.test(location.pathname)||
           document.querySelector('form[action*="login" i],.restricted,[data-advertisement]'))return '';
        let slug='';
        try{slug=normalize(decodeURIComponent(location.pathname.split('/')[2]));}catch{return '';}
        const landmark='main,article,[role=main]';
        const primary=!!document.querySelector('h1');
        const names=[...document.querySelectorAll(primary?'h1':'h2')].filter(h=>visible(h)&&!h.closest(exclude)&&
          (primary||h.closest(landmark)&&h.closest(landmark)===v.closest(landmark)&&
            !h.closest('a,button,form,header,.related,.recommend,.card,.video-card,.preview')&&normalize(h.innerText)===slug));
        if(names.length!==1||!names[0].closest(landmark))return '';
        const label=normalize(names[0].innerText);
        return label.length>=6&&label===slug&&normalize(document.title).startsWith(label)?label:'';
      })());
    if(!box||box===v||!visible(box)||!box.closest('main,article,[role=main]')||
       v.parentElement.closest('[aria-hidden=true],header,footer,[data-trial],[data-preview],[data-paywall],.preroll-player,.video-ad,.ad-playing')||
       v.paused||v.ended||!v.currentTime||!v.videoWidth||!v.videoHeight||v.duration<60||
       v.clientWidth<Math.max(360,innerWidth*.45)||v.clientHeight<Math.max(180,innerHeight*.35)||
       Math.abs(box.clientWidth-v.clientWidth)>v.clientWidth*.15||Math.abs(box.clientHeight-v.clientHeight)>v.clientHeight*.3||
       rect.left<0||rect.top<0||rect.right>innerWidth+2||
       document.querySelector('iframe,audio,[data-age-gate],[data-consent],[data-captcha],.ad-playing,.trial-tip,.pay-mask')||
       !trustedHeading&&(!document.querySelector('meta[property="og:type"][content^="video" i]')||
       !document.querySelector('meta[property="og:video"][content],meta[property="og:video:secure_url"][content]')))return false;
    const name=trustedHeading||normalize(document.querySelector('meta[property="og:title"]')?.content);
    if(!(name.length>=5&&normalize(document.title).includes(name)&&
       [...document.querySelectorAll('h1,h2')].some(el=>visible(el)&&!el.closest(exclude)&&normalize(el.innerText)===name)))return false;
    if(rect.bottom<=innerHeight+bottomSlack)return true;
    // An auto-started feature may sit just below a short masthead. Align
    // once from the page top, never on a later user scroll. Keep the same
    // full-view requirement after layout, including for fixed players.
    if(!trustedHeading||globalThis.__lgAlignedWork||scrollY||rect.width<innerWidth*.8||
       rect.height>innerHeight||rect.height<innerHeight*.7||rect.bottom-innerHeight>rect.height*.15||
       !box.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)))return false;
    globalThis.__lgAlignedWork=location.href;
    v.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    const aligned=v.getBoundingClientRect();
    return aligned.left>=0&&aligned.top>=0&&aligned.right<=innerWidth+2&&aligned.bottom<=innerHeight+bottomSlack&&
      box.contains(document.elementFromPoint(aligned.left+aligned.width/2,aligned.top+aligned.height/2));
  }
  let declared;
  const candidates=[...document.querySelectorAll('video,iframe[src]')].filter(el=>{
    if(!visible(el)||el.clientWidth<240||el.clientHeight<130)return false;
    if(el.closest(exclude)){
      // Fully visible feature with accessibility delegated to a separate
      // controls layer. Require actual progress on one large, non-looping
      // video. Never start a hidden element or promote a preview.
      if(el.tagName!=='VIDEO'||!el.matches('[aria-hidden=true]')||!el.played.length||el.readyState<2||
         !Number.isFinite(el.duration)||el.duration<15||el.loop||el.error||el.mediaKeys||el.srcObject||
         document.querySelectorAll('video').length!==1||
         el.closest(exclude.replace(',[aria-hidden=true]','')+',a,form,[inert],.promo,.teaser,.trial,.paywall,[data-drm],[data-advertisement]'))return false;
      if(el.clientWidth<innerWidth*.82||el.clientHeight<innerHeight*.72||
         el!==globalThis.__lgCuedWork&&!el.closest('.stage,[class$="_stage"],[class$="-stage"]')){
        if(!publishedWork(el))return false;
        declared=el;
      }
    }
    // Before activation a media element may briefly have dimensions, but
    // styling it as the screen would hide its own native loader control.
    if(el.tagName==='VIDEO'&&!el.played.length&&el.closest('#video-holder,[data-video-holder]')&&
       [...el.closest('#video-holder,[data-video-holder]').querySelectorAll('.lazy-load-container button[class*="play" i]')].some(visible))return false;
    if(el.tagName==='VIDEO')return !el.loop||el.controls||!!el.closest(playerBox)||
      el.clientWidth>=innerWidth*.94&&el.clientHeight>=innerHeight*.94;
    try{
      if(el.getAttribute?.('src')?.trim()==='')return false;
      const u=new URL(el.src);
      if(u.protocol==='https:'&&!u.username&&!u.password&&!el.hasAttribute('srcdoc')&&
          el.closest('article,main,[role=main]')&&el.clientWidth>=400&&el.clientHeight>=220&&
          el.clientWidth/el.clientHeight>=1.1&&el.clientWidth/el.clientHeight<=2.6&&
          !el.closest('dialog,form,header,footer,[data-trailer],[inert],.teaser,.promo,.ad-slot')){
        // A single same-origin oEmbed shell is the public player for
        // this article. Never decode an embedded URL from its parameters.
        if(u.origin===location.origin&&/(?:^|\/)oembed(?:\/|\.|$)/i.test(u.pathname)&&
            el.matches('[class*="oembed" i]')&&el.closest('.video,[class*="media--video" i],[class*="-media-video" i],[data-video]')&&
            document.querySelectorAll('iframe[class*="oembed" i]').length===1)return true;
        if(el.hasAttribute('allowfullscreen')&&/(?:^|\/)videos?\/[\w-]{3,}\/?$/i.test(u.pathname)&&
            el.closest('.flex-video,.responsive-video,.video-embed,[itemprop=video]')&&
            document.querySelectorAll('main iframe[allowfullscreen],article iframe[allowfullscreen],[role=main] iframe[allowfullscreen]').length===1)return true;
      }
      return /^https?:$/.test(u.protocol)&&!u.username&&!u.password&&(
        /(?:^|[./_-])(?:player|embed|play|vplay|vodplay)(?:[./_-]|$)/i.test(u.pathname)||
        el.hasAttribute('allowfullscreen')&&(el.closest(playerBox)||overlapsPlayer(el)));
    }catch{return false;}
  }).sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight);
  const el=candidates[0];
  // Give a lone, unstarted <source> placeholder a bounded time to
  // become the real player before applying theater styles to the node.
  // Only a single successor in that same slot can inherit this selection.
  if(!strictGates&&!mirror){
    let pending=globalThis.__lgInitialVideo;
    if(!pending&&el?.tagName==='VIDEO'&&candidates.length===1&&el.parentElement?.childElementCount===1&&
       el.parentElement!==document.body&&!el.closest(playerBox)&&!el.getAttribute('src')&&
       !el.played.length&&!el.srcObject&&!el.mediaKeys&&(el.currentSrc||el.querySelector('source[src]'))){
      pending=globalThis.__lgInitialVideo={node:new WeakRef(el),slot:new WeakRef(el.parentElement),page:location.href,left:4};
    }
    if(pending){
      if(location.href!==pending.page)globalThis.__lgInitialVideo=null;
      else{
        if(!el||candidates.length!==1||el.tagName!=='VIDEO'||!pending.slot.deref()?.contains(el))return 'wait';
        const original=pending.node.deref();
        if(el!==original){
          if(original?.isConnected||!el.closest(playerBox)||el.closest('.promo,.teaser,[data-trailer],[data-paywall],.preroll-player,.video-ad'))return 'wait';
        }else if(!el.played.length&&!el.closest(playerBox)&&pending.left-->0)return 'wait';
        globalThis.__lgInitialVideo=null;
      }
    }
  }
  if(!el){
    const video=globalThis.__lgHostedVideo?.();
    if(video==='gate')return 'gate';
    if(!video)return 'wait';
    if(video.error)return 'error';
    if(video.readyState<1||!video.played.length)return 'wait';
    video.setAttribute('data-lg-primary','');
    return 'player';
  }
  if(el.tagName==='VIDEO'){
    if(el.error){
      if(mirror)el.setAttribute('data-lg-primary','');
      return 'error';
    }
    if(!el.readyState&&!el.currentSrc&&!el.src&&!el.srcObject&&!el.querySelector('source[src]'))return 'wait';
    if(el.parentElement===document.body&&document.body&&!el.closest(playerBox))el.controls=true;
  }
  el.setAttribute('data-lg-primary','');
  if(el===declared)globalThis.__lgCuedWork=el;
  // Some players replace a bootstrap or pre-roll video element in place.
  // Only take over a single successor inside the same retained player shell.
  // Do not search the rest of the page, advance an episode or resume playback.
  globalThis.__lgRebindPrimary=null;
  // Bound the window to the persistent player, not a temporary pre-roll
  // layer. Keep the original controls in that box while the site swaps its
  // video node. A selected line can likewise replace the entire inner wrap.
  const inside=el.closest(playerBox);
  const promo='[class*="creative-player" i],.preroll-player,.video-preroll';
  let layer=el.tagName==='VIDEO'&&el.closest(promo);
  // Creative players can nest their own wrappers. The first matching
  // parent may still be removed together with the advertisement.
  while(layer){
    const outer=layer.parentElement?.closest(promo);
    if(!outer||outer===layer)break;
    layer=outer;
  }
  const retained=el.tagName==='VIDEO'&&(layer?.parentElement?.closest(playerBox)||
    el.closest('.player-stage,.video-stage,[data-player-stage]'));
  const box=retained&&retained!==document.body&&retained!==document.documentElement&&
    visible(retained)&&!retained.closest(exclude)&&
    retained.clientWidth<=el.clientWidth*1.15&&retained.clientHeight<=el.clientHeight*1.3?retained:inside;
  const shell=el.tagName==='VIDEO'&&box;
  if(shell&&shell!==el&&shell!==document.body&&shell!==document.documentElement){
    let primary=el;
    globalThis.__lgRebindPrimary=()=>{
      if(!shell.isConnected||!visible(shell)||primary.isConnected&&visible(primary))return;
      if([...document.querySelectorAll(gates)].some(visible))return;
      const videos=[...shell.querySelectorAll('video')].filter(v=>visible(v)&&v.clientWidth>=240&&v.clientHeight>=130&&
        !v.error&&!v.loop&&!v.closest(exclude+','+promo+',.video-ad,.ad-playing,[data-trailer],.trial,.teaser,.promo')&&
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
async function frameControl(guest,cmd,value,theater,active,playlistStatus){
  const picker=cmd==='theaterQuality'?','+chooseWebQuality.toString():
    cmd==='mixEnded'?','+roomEnded.toString():
    cmd==='theaterView'?','+preferPageView.toString():
    cmd==='theaterMusic'?','+musicSound.createMixer.toString():'';
  const script=(scope,arg=value)=>'('+mediaCommand.toString()+')('+JSON.stringify(cmd)+','+JSON.stringify(arg)+','+JSON.stringify(scope)+picker+')';
  const code=cmd==='ended'?'('+roomEnded.toString()+')()':
    script(theater);
  let result=await guest.executeJavaScriptInIsolatedWorld(1006,[{code}]);
  let parent=guest.mainFrame;
  for(let depth=0;theater&&Number.isInteger(result?.frame)&&depth<3;depth++){
    if(!active())return false;
    if(cmd==='theaterStall'&&depth>0)return false;
    const child=parent.frames[result.frame];
    if(!child||child.detached||!/^https?:/.test(child.url))return false;
    // WebFrameMain only provides the page world. Send fixed commands
    // and accept strictly bounded primitive fields back from the guest.
    const status=cmd==='theaterStall'&&playlistStatus?.(child);
    if(status==='denied')return false;
    result=await child.executeJavaScript(script('nested',status==='failed'?{round:value,failed:true}:value));
    if(!active()||child.detached)return false;
    parent=child;
  }
  return {result,parent};
}

function createShowWeb({win,session,emit,playlistStatus}){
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
    clearTimeout(r.focusTimer);clearTimeout(r.surfaceTimer);clearTimeout(r.embedTimer);clearTimeout(r.expires);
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
  function open({id,seq,uri,muted=true,stageMuted=false,paused=false,personal=false,local=false,original=false,hasMirror=false,returnedPlayer=null,focusQuality=0,onEnded,onSiteControl,onSurface}){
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
    if(r.onSurface&&!local&&!original&&!paused&&returnedPlayer)r.returnedPlayer=returnedPlayer;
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
    const result=(state,message)=>r.onSurface({state,message,src:r.src,original:r.url===r.uri,
      ...(state==='missing'&&r.interacted?{interacted:true}:{})});
    const code='('+theaterSurface.toString()+')(false,'+!!r.hasMirror+')';
    const reveal='('+require('../search/crawler.cjs').revealPlayer.toString()+')({playback:true})||('+startSplash.toString()+')()';
    const selectedLine='('+startSelectedLine.toString()+')()||('+startPosterPlayer.toString()+')()||('+startWorkPoster.toString()+')()||('+startCuedVideo.toString()+')(true)||('+startHostedVideo.toString()+')()';
    let left=12,passive=12,extensions=0,reported='',revealed=false;
    // A mounted video is not proof that the first frame arrived. Check only a
    // verified multi-line slot and only after native <source> retries finish.
    const canSwitch=()=>valid()&&r.hasMirror&&!reported&&!r.paused&&!r.gestureUntil&&
      !r.local&&r.ready&&r.url===r.uri&&wc.getURL()===r.uri;
    function watchMirror(){
      if(!canSwitch())return;
      let frame,late=false;
      async function sample(n){
        if(!canSwitch())return;
        // Unrelated frames also fire media-started-playing. Only a primary
        // iframe can qualify on its own playback evidence despite that event.
        const out=await frameControl(wc,'theaterStall',n,true,canSwitch,playlistStatus).catch(()=>null);
        if(!canSwitch()||!out||out.parent?.detached||n&&frame!==out.parent)return;
        if(out.result!==true){
          // The initial observation can see an intro. Recheck only if its
          // exact frame subsequently reports a failed playlist, once.
          const child=out.parent;
          if(!n&&!late&&playlistStatus&&child&&child!==wc.mainFrame){
            late=true;
            r.surfaceTimer=setTimeout(()=>{
              if(canSwitch()&&!child.detached&&playlistStatus(child)==='failed')void sample(0);
            },8000);
          }
          return;
        }
        frame=out.parent;
        const nested=frame!==wc.mainFrame;
        if(!nested&&r.played)return;
        if(n<2)r.surfaceTimer=setTimeout(()=>void sample(n+1),10000);
        else r.onSurface({state:'startupFailed',nested,message:'当前集播放器长时间未收到视频'});
      }
      r.surfaceTimer=setTimeout(()=>void sample(0),6000);
    }
    // Leave slow work pages and prompts interactive. Once visible, only
    // observe them. Never re-click a button, dismiss a gate, or reload a
    // failed embed on a loop. Media start can still wake a late mount.
    function standby(state,message){
      if(!valid())return;
      if(state==='missing'&&!r.interacted&&!r.paused&&r.url!==r.uri&&embedSource(r.uri)===r.url){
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
        // A poster can load after the frame. Recheck its readiness once,
        // start at most once and cancel on interaction or navigation.
        if(!r.local&&!r.paused&&!r.played){
          const previous=r.returnedPlayer;
          r.returnedPlayer=null;
          const active=()=>valid()&&r.ready&&!r.paused&&!r.gestureUntil&&!r.interacted&&!r.played&&
            r.url===r.uri&&wc.getURL()===r.uri;
          const start=async()=>{
            if(previous&&await startReturnedEmbed(wc,previous,active))return;
            const play=async()=>{
              if(!active())return false;
              // A loader can replace an initially visible video after
              // theater layout. Only its own selected video is eligible.
              const loader='document.querySelector("video[data-lg-primary]")&&('+startWorkPoster.toString()+')(true)';
              if(await wc.executeJavaScriptInIsolatedWorld(1006,[{code:loader}])===true)return true;
              return startCuedEmbed(wc,active);
            };
            if(!await play()&&active())r.embedTimer=setTimeout(()=>void play().catch(()=>{}),3100);
          };
          if(active())r.embedTimer=setTimeout(()=>void start().catch(()=>{}),previous?1600:2600);
        }
        if(!r.paused&&!r.local){
          const check=async n=>{
            if(!valid()||r.paused||r.gestureUntil)return;
            if(await control(r,'theaterStartup',n)&&valid()&&n<2)
              r.surfaceTimer=setTimeout(()=>void check(n+1),12000);
            else watchMirror();
          };
          void check(0);
        }
        const resume=r.resumeQuality;
        r.resumeQuality=null;
        if(resume||r.focusQuality)prioritize(r,resume?.height||r.focusQuality,resume);
        return result('player','');
      }
      if(reported==='gate')return standby('gate');
      if(state==='error'&&r.hasMirror){
        if(canSwitch()&&!r.played&&await control(r,'theaterStall',0)&&canSwitch()&&!r.played)
          return result('startupFailed','当前集的播放器无法载入视频');
        return standby('error','播放器无法载入视频');
      }
      if(state==='error')return standby('missing','播放器无法载入视频');
      // A guest emits media-started-playing for sidebar frames too. Let the
      // primary document check its own player and published start control.
      if(state==='wait'&&left===10&&!revealed&&!r.paused&&!r.gestureUntil&&!r.interacted){
        try{revealed=await wc.executeJavaScriptInIsolatedWorld(1006,[{code:reveal}])===true;}catch{}
        if(!valid())return;
        // Some splash screens keep their video invisible until the media
        // request completes. Give that request time instead of reloading it.
        if(revealed)left=58;
      }
      if(state==='wait'&&(left===7||left===3)&&!revealed&&!r.local&&
          !r.paused&&!r.gestureUntil&&!r.interacted&&r.url===r.uri&&wc.getURL()===r.uri){
        // A discarded preview can have emitted media-started-playing.
        // Only a single, untouched, empty lecture player whose public
        // title and play label agree may still start after that event.
        const cue=r.played?'('+startCuedVideo.toString()+')(true)':selectedLine;
        try{revealed=await wc.executeJavaScriptInIsolatedWorld(1006,[{code:cue}])===true;}catch{}
        if(!valid())return;
        if(revealed)left=58;
      }
      if(--left<=0){
        const waitingForMedia=()=>revealed&&extensions<4&&!r.hasMirror&&!r.local&&!r.paused&&!r.played&&
          !r.interacted&&!r.gestureUntil&&r.url===r.uri&&wc.getURL()===r.uri;
        if(waitingForMedia()){
          const code='('+loadingFirstVideo.toString()+')()';
          const pending=await wc.executeJavaScriptInIsolatedWorld(1006,[{code}]).catch(()=>false);
          if(!valid())return;
          // Four short extensions at most. Re-evaluate errors and user
          // actions between them, without clicking or starting a new request.
          if(pending===true&&waitingForMedia()){extensions++;left=12;}
        }
        if(left<=0)return standby('missing','未找到独立播放器');
      }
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
        clearTimeout(r.surfaceTimer);clearTimeout(r.focusTimer);clearTimeout(r.embedTimer);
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
          if(input.type==='mouseDown'){r.hasMirror=false;r.interacted=true;}
          if(input.type==='mouseDown'&&input.button==='left')interact();
        });
        wc.on('before-input-event',(_event,input)=>{
          if(input.type==='keyDown'){r.hasMirror=false;r.interacted=true;}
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
    if(cmd==='mode'||cmd==='retry')return open({...r,hasMirror:false,original:cmd==='mode'?value===true:r.url===r.uri});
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
    if(cmd==='seek'||cmd==='pause'&&value){
      r.hasMirror=false;r.interacted=true;r.capturing?.cancel();
    }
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
module.exports={createShowWeb,startHostedVideo,startWorkPoster,startPosterPlayer,startSplash,startCuedVideo,startCuedEmbed,loadingFirstVideo,startReturnedEmbed,startSelectedLine,roomEnded,frameControl,theaterStyle,theaterSurface};
