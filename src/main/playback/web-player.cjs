'use strict';
const {WebContentsView}=require('electron');
const {embedSource}=require('./embed-source.cjs');
const {web}=require('../library/library.cjs');
const {roomEnded,frameControl,theaterStyle,theaterSurface}=require('./show-web.cjs');
const {withinSite}=require('../search/platforms.cjs');
const {protectView}=require('../browser/popup-guard.cjs');

// Serialized into an isolated world. Use the site's own controls and playback
// policy. Do not read media URLs, modify overlays, or click through prompts.
function focusVideo(){
  if(document.querySelector('[role=dialog]:not([hidden])')?.getClientRects().length)return false;
  const video=[...document.querySelectorAll('video')].filter(v=>v.clientWidth>=260&&v.clientHeight>=140&&
    v.checkVisibility({checkVisibilityCSS:true,checkOpacity:true}))
    .sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];
  if(!video)return false;
  video.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
  if(video.paused&&!video.ended&&video.currentTime===0)video.play().catch(()=>{});
  return true;
}


// The shelf uses one site player. Keep its native toolbar and prompts intact,
// including when the selected player is hosted inside a nested frame.
function shadowPlayback(autoplay){
  // Some standalone players render the whole video surface in open web components.
  // Never interact with a login overlay or trigger a generic page button.
  const gate='dialog[open],[aria-modal=true],[role=dialog],[role=alertdialog],input[type=password],[data-sitekey],[data-paywall],.login-mask,.login-panel,.login-required,.age-gate,.captcha,.consent';
  const visible=e=>e.checkVisibility({opacityProperty:true,visibilityProperty:true});
  if(document.querySelector('video')||document.getElementsByTagName('*').length>1600)return;
  const roots=[document],found=[];
  let remaining=2500;
  for(const root of roots){
    if([...root.querySelectorAll(gate)].some(visible))return;
    const children=root.querySelectorAll('*');
    if((remaining-=children.length)<0||roots.length>24)return;
    for(const e of children){
      if(!e.shadowRoot&&e.tagName!=='VIDEO')continue;
      if(e.closest('aside,nav,[hidden],.ad,.ads,[data-ad],[data-sponsored],.preview,.recommend,a[href]'))continue;
      if(e.shadowRoot)roots.push(e.shadowRoot);
      if(e.tagName==='VIDEO'&&visible(e)&&e.clientWidth>=innerWidth*.64&&e.clientHeight>=innerHeight*.5&&!e.loop)found.push(e);
    }
  }
  if(found.length!==1)return;
  const v=found[0];
  if(autoplay&&v.paused&&!v.ended&&v.currentTime===0&&!v.error&&(v.currentSrc||v.src||v.srcObject))v.play().catch(()=>{});
  return {width:v.videoWidth,height:v.videoHeight,ended:v.ended&&v.currentTime>0,loading:v.paused&&!v.currentTime};
}
function setupMix(wc,active,callbacks){
  let closed=false,interacted=false,surface=false,gate=false,qualityTicket=0;
  let probeTimer,viewTimer,qualityTimer,endTimer,style;
  const valid=()=>!closed&&active()&&!wc.isDestroyed();
  const execute=async(cmd,value)=>{
    if(!valid())return;
    try{return (await frameControl(wc,cmd,value,true,valid))?.result;}
    catch{} // The site may still be mounting or replacing a frame.
  };
  function stop(){
    closed=true;
    for(const timer of [probeTimer,viewTimer,qualityTimer,endTimer])clearTimeout(timer);
  }
  function interact(){
    interacted=true;
    clearTimeout(viewTimer);
  }
  let width,height,restricted=false,last='';
  function actual(){
    if(!width||!height)return;
    const key=[width,height,restricted,callbacks.target()].join('/');
    if(last===key)return;
    last=key;
    callbacks.actual(width,height,restricted);
  }
  function quality(target,override=false){
    if(!surface||!valid())return;
    clearTimeout(qualityTimer);
    const ticket=++qualityTicket;
    let attempt=0;
    restricted=false;
    async function apply(){
      if(ticket!==qualityTicket||!valid())return;
      const result=await execute('theaterQuality',{height:target,override,report:true});
      if(ticket!==qualityTicket||!valid())return;
      restricted=result?.restricted===true;
      actual();
      if(result!==true&&result?.ok!==true&&++attempt<12)qualityTimer=setTimeout(apply,650);
    }
    void apply();
  }
  let views=0;
  async function pageView(){
    if(!valid()||!surface||interacted||await execute('theaterView',views>=4)===true)return;
    if(valid()&&surface&&!interacted&&++views<16)viewTimer=setTimeout(pageView,350);
  }
  let needsFocus=true;
  async function checkEnd(){
    const info=await execute('mixEnded');
    if(!valid())return;
    if(info?.gate===true){
      // A prompt may mount after the initial player. Give the site back its
      // own layout while the user is signing in.
      surface=false;
      ++qualityTicket;
      if(style)await wc.removeInsertedCSS(style).catch(()=>{});
      if(!valid())return;
      if(!gate)callbacks.gate();
      gate=true;
      probeTimer=setTimeout(probe,1500);
      return;
    }
    if(info?.ended===true&&!wc.isLoadingMainFrame())return callbacks.ended();
    const validSize=n=>Number.isInteger(n)&&n>0&&n<=16384;
    if(validSize(info?.width)&&validSize(info?.height)){
      width=info.width;height=info.height;
      actual();
    }
    if(needsFocus&&!interacted)needsFocus=await execute('focus',false)!==true;
    if(valid())endTimer=setTimeout(checkEnd,1000);
  }
  let probes=0;
  const code='('+theaterSurface.toString()+')(true)';
  async function probe(){
    if(!valid())return;
    let found;
    try{found=await wc.executeJavaScriptInIsolatedWorld(1006,[{code}]);}catch{}
    if(!valid())return;
    if(found==='gate'){
      if(!gate)callbacks.gate();
      gate=true;
    }
    if(found==='player'){
      surface=true;
      try{style=await wc.insertCSS(theaterStyle,{cssOrigin:'user'});}catch{}
      if(!valid())return;
      callbacks.show();
      void checkEnd();
      void pageView();
      quality(callbacks.target());
      return;
    }
    if(found!=='gate'&&found!=='error'){
      const shadow=await wc.executeJavaScriptInIsolatedWorld(1006,[{code:'('+shadowPlayback.toString()+')('+(!interacted&&probes<18)+')'}]).catch(()=>null);
      if(!valid())return;
      if(shadow){
        gate=false;
        if(!surface){surface=true;callbacks.show();}
        width=shadow.width;height=shadow.height;actual();
        if(shadow.ended&&!wc.isLoadingMainFrame())return callbacks.ended();
        ++probes;
        probeTimer=setTimeout(probe,shadow.loading?650:1250);
        return;
      }
    }
    ++probes;
    if(!gate&&!interacted&&(found==='error'||probes===18)&&callbacks.fallback())return;
    if(probes<32||gate)probeTimer=setTimeout(probe,gate||probes>18?1500:450);
  }
  void probe();
  return {stop,interact,quality};
}

function createWebPlayer({win,session,emit}){
  let current;
  function dispose(){
    if(!current)return;
    current.shelf?.stop();
    const {view,timeout,focusTimer,endTimer}=current;
    current=null;
    clearTimeout(timeout);
    clearTimeout(focusTimer);
    clearTimeout(endTimer);
    win.contentView.removeChildView(view);
    if(!view.webContents.isDestroyed())view.webContents.close({waitForBeforeUnload:false});
  }
  function close(id){
    if(!current||id!==undefined&&id!==current.id)return;
    const {token}=current;
    dispose();
    emit('webPlayer',{token,closed:true});
  }
  function resize(rect){
    current.rect=rect;
    current.covered=rect===null;
    if(current.covered||current.ready)current.view.setVisible(!current.covered);
    const [w,h]=win.getContentSize();
    if(!rect||!['x','y','width','height'].every(k=>Number.isFinite(rect[k])))return;
    const x=Math.max(0,Math.round(rect.x)),y=Math.max(0,Math.round(rect.y));
    const width=Math.min(w-x,Math.round(rect.width)),height=Math.min(h-y,Math.round(rect.height));
    if(width>0&&height>0)current.view.setBounds({x,y,width,height});
  }
  function open({id,token,uri,original,rect,quality},watchEnd,mix){
    dispose();
    const embed=embedSource(uri);
    const url=original||!embed?uri:embed;
    const origin=new URL(url).origin;
    const view=new WebContentsView({webPreferences:{session,contextIsolation:true,nodeIntegration:false,sandbox:true,
      webSecurity:true,backgroundThrottling:false,webviewTag:false,navigateOnDragDrop:false,disableDialogs:true}});
    const wc=view.webContents;
    const state=current={id,token,uri,view,mix,target:quality==='480'?480:1080};
    const report=(message,error=false)=>{
      if(current===state)emit('webPlayer',{token,message,error,canSwitch:!!embed,embedded:url===embed,host:new URL(url).host});
    };
    function fallback(){
      // Only return from a configured embed to its registered work page.
      if(!mix||current!==state||url!==embed||state.started||state.protected||state.interacted)return false;
      open({id,token,uri,original:true,rect:state.rect,quality:String(state.target)},watchEnd,true);
      return true;
    }
    function fail(reason,canFallback=false){
      if(current!==state)return;
      if(canFallback&&fallback())return;
      report(reason,true);
      dispose();
    }
    win.contentView.addChildView(view);
    view.setBackgroundColor('#090b0e');
    view.setVisible(false);
    resize(rect);
    protectView(wc,false,!mix?undefined:()=>{
      // Some embeds pause and open a new window on a quality change.
      // Deny the popup and resume only the same previously playing video.
      if(current!==state||wc.isDestroyed())return;
      const code='(()=>{const q=globalThis.__lgAutoQuality;delete globalThis.__lgAutoQuality;if(q&&q.until>=performance.now())q.resume();})()';
      void wc.executeJavaScriptInIsolatedWorld(1006,[{code}]).catch(()=>{});
    });
    if(mix){
      const touch=()=>{state.interacted=true;state.shelf?.interact();};
      wc.on('before-mouse-event',(_event,e)=>{if(e.type==='mouseDown')touch();});
      wc.on('before-input-event',(_event,e)=>{if(e.type==='keyDown')touch();});
      wc.on('did-navigate',()=>{state.shelf?.stop();clearTimeout(state.focusTimer);});
    }
    wc.on('will-attach-webview',event=>event.preventDefault());
    wc.on('will-prevent-unload',event=>event.preventDefault());
    function guard(event,address){
      if(event.isMainFrame===false)return;
      const next=web(event.url||address);
      if(!next||!withinSite(origin,next)){
        event.preventDefault();
        report('已阻止离开播放站点。如需登录，请前往网站库。');
      }
    }
    wc.on('will-navigate',guard);
    wc.on('will-redirect',guard);
    wc.on('before-input-event',(event,key)=>{
      if(key.type==='keyDown'&&key.key==='Escape'&&!win.isFullScreen()&&current===state){
        event.preventDefault();close();
      }
    });
    wc.on('render-process-gone',()=>fail('站点播放器已退出，请重试'));
    wc.on('did-navigate',(_event,_url,status)=>{
      if(status>=400)fail('站点播放器加载失败 · HTTP '+status,status===404||status===410||status>=500);
    });
    wc.on('media-started-playing',()=>{
      state.started=true;
      report('正在播放');
    });
    wc.on('media-paused',()=>{if(state.started)report('播放已暂停或结束');});
    if(mix)wc.on('dom-ready',()=>{
      if(current!==state)return;
      clearTimeout(state.timeout);
      function show(){
        if(current!==state||wc.isDestroyed())return;
        state.ready=true;
        view.setVisible(!state.covered);
      }
      state.focusTimer=setTimeout(show,2200);
      state.shelf=setupMix(wc,()=>current===state,{
        show,fallback,target:()=>state.target,
        actual(actualWidth,actualHeight,qualityRestricted){emit('webPlayer',{token,actualWidth,actualHeight,qualityRestricted});},
        gate(){state.protected=true;show();report('请在原站完成登录或验证');},
        ended(){emit('webPlayer',{token,ended:true});}
      });
      if(!state.started)report('已载入站点播放器，如未自动播放请点击画面');
    });
    else wc.once('dom-ready',()=>{
      if(current!==state)return;
      clearTimeout(state.timeout);
      state.ready=true;
      view.setVisible(!state.covered);
      if(!state.started)report('已载入站点播放器，如未自动播放请点击画面');
      if(watchEnd){
        // Site pause events also fire during buffering and tab changes.
        // Only a confirmed ended event from the primary video advances.
        async function checkEnd(){
          if(current!==state||wc.isDestroyed())return;
          let ended=false;
          try{ended=await wc.executeJavaScriptInIsolatedWorld(1006,[{code:'('+roomEnded.toString()+')()'}]);}catch{}
          if(current!==state||wc.isDestroyed())return;
          if(ended===true&&!wc.isLoadingMainFrame())emit('webPlayer',{token,ended:true});
          else state.endTimer=setTimeout(checkEnd,1500);
        }
        void checkEnd();
      }
      if(url===embed)return;
      let left=10;
      const focus=async()=>{
        if(current!==state||wc.isDestroyed())return;
        try{
          if(await wc.executeJavaScriptInIsolatedWorld(1004,[{code:'('+focusVideo.toString()+')()'}]))return;
        }catch{}
        if(current===state&&--left>0)state.focusTimer=setTimeout(focus,650);
      };
      void focus();
    });
    state.timeout=setTimeout(()=>fail('连接站点超时，请稍后重试',true),25000);
    report('正在连接站点播放器…');
    wc.loadURL(url).catch(err=>{
      if(err.errno!==-3)fail('站点播放器加载失败 · '+(err.code||'网络异常'),/^ERR_(?:TIMED_OUT|CONNECTION_RESET|NAME_NOT_RESOLVED)$/.test(err.code));
    });
  }
  function action(arg,job,watchEnd=false){
    const {op,token,uri,itemId}=arg;
    if(op==='open'){
      const row=job?.items.find(item=>item.id===itemId);
      if(!web(uri)||!row?.streams?.some(s=>s.type==='page'&&s.url===uri))throw Error('该播放页已失效，请重新选择');
      open(arg,watchEnd,job?.opts?.mix===true);
    }else if(current?.token===token&&current){
      if(op==='close')dispose();
      else if(op==='resize')resize(arg.rect);
      else if(op==='quality'&&current.mix&&['1080','480'].includes(arg.quality)){
        const height=Number(arg.quality);
        if(current.target===height)return;
        current.target=height;
        current.shelf?.quality(height,true);
      }
    }
  }
  return {action,close,closeSite:site=>{if(current&&site.same(current.uri))close();}};
}
module.exports={createWebPlayer};
