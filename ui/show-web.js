'use strict';
const showWeb=(()=>{
  function mount(f,id,seq,data,room=false){
    const host=node('div','show-web-viewport'),status=node('div','show-web-status');
    const label=node('span'),retry=btn('重试',()=>reload('retry'));
    const mode=btn('',()=>reload(data.canSwitch?'mode':'retry',data.embedded));
    const switchButton=btn('切换原站',()=>reload('mode',true));
    const root=room?f.video.roomSurface:f.root;
    const quick=node('span','web-quick');
    let view,timeout,surface,noticeTimer,closed=false,busy=false;
    let pollTimer,polling,volumeWrite,magnetNote,syncAfter=0;
    function transportChanged(){
      // A reply sampled before the pause/play IPC must not undo that click.
      // Guest frames can take a few event turns to settle after leaving the wall.
      polling=null;
      syncAfter=performance.now()+260;
      clearTimeout(pollTimer);
      pollTimer=setTimeout(()=>refresh(true),270);
    }
    const active=()=>root.matches(':hover,:focus-within,.enlarged,.music-main')&&!root.classList.contains('satellite')&&root.getClientRects().length;
    function invalidate(){
      if(room)return;
      clearTimeout(pollTimer);polling=null;volumeWrite=null;
      f.progress(null);
      f.webHeight=0;
      root.classList.remove('web-full');
      delete root.dataset.mediaControls;
    }
    // Sample the active window only. The guest keeps its own bottom bar,
    // full-size player area, and keyboard shortcuts.
    async function refresh(initial=false){
      if(room||closed||polling||!view?.dataset.ready||initial!==true&&!active())return;
      if(performance.now()<syncAfter)return;
      clearTimeout(pollTimer);
      const ticket=polling=Symbol();
      const p=await api.showWeb({id,seq,cmd:'theaterProgress'}).catch(()=>null);
      if(ticket!==polling)return;
      polling=null;
      if(p)f.webHeight=p.height||0;
      if(p)root.dataset.mediaControls=p.native?'native':'custom';
      else delete root.dataset.mediaControls;
      if(!volumeWrite)f.progress(p);
      if(active())pollTimer=setTimeout(refresh,p?450:900);
    }
    async function volume(value){
      if(room||closed||!view?.dataset.ready)return;
      const ticket=volumeWrite=Symbol();
      const success=await api.showWeb({id,seq,cmd:'theaterVolume',value}).catch(()=>false);
      if(ticket!==volumeWrite)return;
      volumeWrite=null;
      if(success&&f.muted===(value>0))api.screenControl({id,seq,cmd:value?'listen':'mute'});
      void refresh();
    }
    status.setAttribute('role','status');
    status.append(label,switchButton,retry);
    root.classList.add('showing-web');
    if(room){
      root.prepend(host,status);
      root.querySelector('footer').append(mode);
    }else{
      // Keep transport controls in the footer. Its own row is outside the
      // guest viewport, so even the bottommost site buttons are clickable.
      quick.classList.add('quick-action');
      f.toggle.before(quick);
      quick.append(f.toggle,f.audio);
      mode.className='web-switch';
      f.close.before(mode);
      root.addEventListener('pointerenter',refresh);
      root.addEventListener('focusin',refresh);
      f.video.after(host,status);
      if(f.originalMagnet){
        magnetNote=node('div','web-magnet-note');
        const close=btn('×',()=>magnetNote.remove());
        close.title='收起提示';close.setAttribute('aria-label',close.title);
        f.systemMagnet.hidden=false;
        magnetNote.append(node('span','','只识别到磁链，可用系统客户端打开'),f.systemMagnet,close);
        root.append(magnetNote);
      }
      host.ondblclick=f.video.ondblclick;
      f.notice.hidden=true;
    }
    // Scale a usable site viewport to the moving slot. Resizing the site to
    // tiny CSS dimensions directly causes many players to switch to a poster.
    function resize(width,height){
      if(!width||!height||!view)return;
      const scale=Math.min(1,width/(data.embedded?640:1024),height/(data.embedded?360:576));
      view.style.width=Math.ceil(width/scale)+'px';
      view.style.height=Math.ceil(height/scale)+'px';
      view.style.transform='scale('+scale+')';
    }
    const observer=new ResizeObserver(([{contentRect:r}])=>resize(r.width,r.height));
    observer.observe(host);
    function report(message,failed=false){
      clearTimeout(timeout);clearTimeout(noticeTimer);
      status.classList.remove('web-fallback');
      status.hidden=!message;
      label.textContent=message;
      switchButton.hidden=!failed||!data.embedded;
      retry.hidden=!failed;
    }
    async function reload(cmd,value,reason){
      if(closed||busy)return;
      busy=true;
      report('正在连接…');
      try{
        const next=await api.showWeb({id,seq,cmd,value,room});
        if(closed)return;
        if(!next?.src)throw Error('片源已失效，请关闭并重新放映');
        connect(next,reason);
      }catch(e){if(!closed)report(errorText(e),true);}
      finally{busy=false;}
    }
    function connect(next,reason){
      invalidate();
      data=next;
      const el=node('webview','show-web');
      view=el;
      el.dataset.embedded=String(data.embedded);
      el.setAttribute('partition',data.partition);
      el.setAttribute('aria-label',f.title+' · 网站播放器');
      mode.hidden=!data.canSwitch||!room&&(data.original||data.embedded&&!f.original.hidden);
      mode.textContent=data.embedded?'原站':'嵌入';
      mode.title=data.embedded?'在小窗内切换到原站播放':'在小窗内使用官方嵌入播放器';
      report('正在连接站点播放器…');
      const current=()=>!closed&&el===view;
      const theater=data.theater&&!room;
      // Never flash the entire detail page before the media surface is known.
      if(theater)host.style.opacity='0';
      let failed=false;
      const fail=message=>{
        if(!current())return;
        failed=true;
        invalidate();
        delete el.dataset.ready;
        if(theater){
          if(data.embedded&&data.canSwitch&&!busy){
            void reload('mode',true,message);
            return;
          }
          api.screenControl({id,seq,cmd:'webError'});
        }
        report(message,true);
      };
      surface=info=>{
        if(!current()||failed||!theater||info.src!==data.src)return;
        if(info.original&&data.embedded){
          data.embedded=false;
          el.dataset.embedded='false';
          mode.textContent='嵌入';mode.title='在小窗内使用官方嵌入播放器';mode.hidden=false;
          resize(host.clientWidth,host.clientHeight);
        }
        if(info.state==='missing'&&data.embedded&&data.canSwitch){
          void reload('mode',true,info.message);
          return;
        }
        const isolated=info.state==='player';
        const why=isolated?(reason?reason+'，已切换到影片内播放器':''):
          info.state==='gate'?info.message:info.message+'，已切换到影片页，可在页面内播放';
        el.dataset.ready='true';
        void refresh(true);
        host.style.opacity='1';
        f.kind.textContent=isolated?'播放器':'影片页';
        f.kind.title=why||'站点播放器';
        if(!data.canSwitch){
          mode.hidden=info.state!=='missing';
          if(!mode.hidden){mode.textContent='重试';mode.title='重新识别播放器';}
        }
        report(why);
        if(why){
          status.classList.add('web-fallback');
          noticeTimer=setTimeout(()=>{if(current())report('');},4200);
        }
      };
      if(!room){
        el.addEventListener('enter-html-full-screen',()=>{if(current())root.classList.add('web-full');});
        el.addEventListener('leave-html-full-screen',()=>{if(current())root.classList.remove('web-full');});
      }
      el.addEventListener('dom-ready',()=>{
        if(theater||!current()||failed||!/^https?:\/\//.test(el.getURL()))return;
        el.dataset.ready='true';report('');void refresh(true);
      });
      el.addEventListener('media-started-playing',()=>{
        if(current()&&!failed&&!room){api.screenControl({id,seq,cmd:'playing'});void refresh(true);}
      });
      el.addEventListener('did-fail-load',e=>{
        if(e.isMainFrame&&e.errorCode!==-3)fail('站点加载失败 · '+(e.errorDescription||'网络异常'));
      });
      el.addEventListener('did-navigate',e=>{
        if(current())invalidate();
        if(theater&&current()&&!failed&&/^https?:/.test(e.url)){
          host.style.opacity='0';
          delete el.dataset.ready;
          report('正在识别播放器…');
          timeout=setTimeout(()=>fail('播放器识别超时'),25000);
        }
        if(e.httpResponseCode>=400)fail('站点加载失败 · HTTP '+e.httpResponseCode);
      });
      el.addEventListener('render-process-gone',()=>fail('站点播放器已退出'));
      el.addEventListener('close',()=>{if(!busy)fail('站点请求关闭播放器，可重试');});
      el.addEventListener('destroyed',()=>{if(!busy)fail('站点播放器已关闭');});
      timeout=setTimeout(()=>fail('连接超时，请检查网络或站点登录状态'),25000);
      el.setAttribute('src',data.src);
      host.replaceChildren(el);
      resize(host.clientWidth,host.clientHeight);
    }
    connect(data,data.reason);
    return {
      get view(){return view;},
      transportChanged,
      volume,
      surface:info=>surface?.(info),
      destroy(){
        closed=true;clearTimeout(timeout);clearTimeout(noticeTimer);observer.disconnect();
        host.remove();status.remove();mode.remove();
        if(!room){
          root.removeEventListener('pointerenter',refresh);
          root.removeEventListener('focusin',refresh);
          invalidate();
          quick.replaceWith(f.toggle,f.audio);
          if(magnetNote){
            f.systemMagnet.hidden=true;
            f.notice.append(f.systemMagnet);
            magnetNote.remove();
          }
        }
        root.classList.remove('showing-web');
      }
    };
  }
  return {mount};
})();
