'use strict';
const {BrowserWindow,WebContentsView,session}=require('electron');
const {renderedCovers,readPosters}=require('../search/images.cjs');
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {buildPage,imageType}=require('../library/export.cjs');
const {desktopData}=require('../library/local-playlist.cjs');
const {web,magnetId}=require('../library/library.cjs');
const {makePageFactory}=require('../search/search.cjs');
const {withinSite}=require('../search/platforms.cjs');
const {protectView,popupRequest,frameBudget}=require('./popup-guard.cjs');

function localPath(file){
  return typeof file==='string'&&path.isAbsolute(file)&&!/^[/\\]{2}/.test(file)&&
    (process.platform!=='win32'||/^[a-z]:[\\/][^:]*$/i.test(file))&&!file.includes('\0');
}
function inside(folder,file){
  const relative=path.relative(folder,file);
  return !!relative&&!path.isAbsolute(relative)&&relative!=='..'&&!relative.startsWith('..'+path.sep);
}
async function readLimited(file,max){
  const handle=await fs.open(file,'r');
  try{
    const stat=await handle.stat();
    if(!stat.isFile()||stat.size>max)throw Error('文件不可读或过大');
    return await handle.readFile();
  }finally{await handle.close();}
}

// A CSP in an imported file is not proof of authorship. Derive a new hash
// only from the packaged component and parsed data. Preserve the document,
// including its original styles and header, even for older Waterfall builds.
async function desktopScript(html){
  const data=desktopData(html);
  if(!data)return null;
  const {rows,start,end,offline}=data;
  const page=await buildPage('',rows,offline,0);
  const script=page.slice(page.indexOf('<script>'),page.lastIndexOf('</script>')+9);
  const hash=page.match(/script-src '(sha256-[\w+/=]+)'/)[1];
  if(html.slice(start,end).replace(/\r\n?/g,'\n')!==script){
    const before=html.slice(0,start).replace(/(<meta http-equiv="Content-Security-Policy" content="[^"]*script-src ')sha256-[\w+/=]+'/i,
      (_,prefix)=>prefix+hash+"'");
    html=before+script+html.slice(end);
  }
  return {html,hash,offline};
}

async function localDocument(page){
  const {file,interactive}=page;
  // The document may have been replaced since the index last checked it.
  if(path.relative(file,await fs.realpath(file)))throw Error('本地页面路径已变更');
  const bytes=await readLimited(file,64*1024*1024);
  const headers={'Content-Type':'text/html','Cache-Control':'no-store','Referrer-Policy':'no-referrer',
    'X-Content-Type-Options':'nosniff','X-DNS-Prefetch-Control':'off'};
  const policy="default-src 'none'; style-src file: 'unsafe-inline'; font-src file: data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; frame-src 'none'; worker-src 'none'; ";
  if(interactive){
    page.type='interactive';
    headers['Content-Security-Policy']=policy+"sandbox allow-scripts allow-same-origin; img-src file: data: blob:; script-src file: 'unsafe-inline'";
    return new Response(bytes,{headers});
  }
  const html=bytes.toString('utf8');
  const desktop=await desktopScript(html);
  if(desktop){
    page.type='desktop';
    headers['Content-Security-Policy']=policy+"img-src "+(desktop.offline?'file: data:':'http: https:')+"; script-src '"+desktop.hash+"'";
    return new Response(desktop.html===html?bytes:desktop.html,{headers});
  }
  // Old plug-in exports are static cards. The sandboxed preload implements
  // their original layout and controls without trusting any inline scripts.
  const legacy=/class=["']waterfall["']/i.test(html)&&/id=["'](?:cardSearch|sortMode|magnet-player-config)["']/i.test(html);
  page.type=legacy?'legacy':'static';
  headers['Content-Security-Policy']=policy+"img-src file: data:"+(legacy?' http: https:':'');
  return new Response(bytes,{headers});
}

// Both the requested path and the resolved target must stay under the
// selected file's directory, including on Windows with directory junctions.
function librarySession(page){
  const {file,href,interactive}=page;
  const local=session.fromPartition('library-'+randomUUID(),{cache:false});
  const folder=path.dirname(file);
  local.setPermissionRequestHandler((_wc,_permission,done)=>done(false));
  local.setPermissionCheckHandler(()=>false);
  local.on('will-download',event=>event.preventDefault());
  if(interactive){
    local.enableNetworkEmulation({offline:true});
    local.webRequest.onBeforeRequest((req,done)=>done({cancel:!/^(?:file|blob|data):/.test(req.url)}));
  }
  local.protocol.handle('file',async req=>{
    try{
      if(req.method!=='GET')return Response.error();
      if(req.url===href)return await localDocument(page);
      const url=new URL(req.url);
      if(url.hostname)return Response.error();
      const target=fileURLToPath(url);
      if(!localPath(target)||!inside(folder,target))return Response.error();
      const ext=path.extname(target).toLowerCase();
      const css=ext==='.css',script=interactive&&/^\.m?js$/.test(ext),font=/^\.woff2?$/.test(ext);
      const pluginImage=page.type==='legacy'&&/^\d+_/.test(path.basename(target));
      if(!css&&!script&&!font&&!pluginImage&&!/^\.(?:jpe?g|png|webp|gif|bmp|avif)$/.test(ext))return Response.error();
      const real=await fs.realpath(target);
      if(!localPath(real)||!inside(folder,real)||path.extname(real).toLowerCase()!==ext)return Response.error();
      const bytes=await readLimited(real,(css?2:script?8:25)*1024*1024);
      const image=imageType(bytes);
      const type=css?'text/css':script?'text/javascript':font?'font/'+ext.slice(1):image&&'image/'+(image==='jpg'?'jpeg':image);
      if(!type)return Response.error();
      return new Response(bytes,{headers:{'Content-Type':type,
        'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
    }catch{return Response.error();}
  });
  return local;
}

// A shared browser session can outlive many windows and search batches.
// One permanent guard suffices even while an older host is winding down.
const guardedSessions=new WeakSet();
function browserHost(win,emit,allowPlayerFullscreen=()=>false) {
  const ses=session.fromPartition('persist:sites');
  const permission=(wc,kind)=>kind==='fullscreen'&&allowPlayerFullscreen(wc)===true;
  ses.setPermissionRequestHandler((wc,kind,cb)=>cb(permission(wc,kind)));
  ses.setPermissionCheckHandler(permission);
  if(!guardedSessions.has(ses)){
    ses.on('will-download',e=>e.preventDefault());
    guardedSessions.add(ses);
  }
  const loaded=new Set();
  const crawlers=new Map();
  const detailOrigins=new Map();
  const previewIds=new Map(),previewQueue=new Set();
  // Share two hidden renderers across searches and visible cover retries.
  // A busy preview slot must not silently drop a whole page of lazy covers.
  const renderList=(request,signal)=>new Promise(resolve=>{
    function start(){
      if(!closed&&!signal.aborted&&previewIds.size>=2){
        previewQueue.add(start);
        signal.addEventListener('abort',start,{once:true});
        return;
      }
      previewQueue.delete(start);
      signal.removeEventListener('abort',start);
      if(closed||signal.aborted)return resolve([]);
      resolve(renderPreview(request,signal).finally(()=>{
        if(!closed)previewQueue.values().next().value?.();
      }));
    }
    start();
  });
  const renderPreview=({list,links,addresses=false},signal)=>new Promise(resolve=>{
    const height=addresses?Math.min(2600,Math.max(1024,Math.ceil(links.length/3)*320+640)):1024;
    const preview=new BrowserWindow({show:false,width:1366,height,skipTaskbar:true,
      webPreferences:{session:ses,sandbox:true,nodeIntegration:false,contextIsolation:true,webSecurity:true,
        webviewTag:false,disableDialogs:true,backgroundThrottling:false,navigateOnDragDrop:false}});
    const wc=preview.webContents,id=wc.id;
    previewIds.set(id,cancel);
    let loadGrace,stopped=false;
    const timer=setTimeout(()=>finish(),14500);
    function cancel(){finish();}
    function finish(rows=[]){
      if(!previewIds.delete(id))return;
      clearTimeout(loadGrace);clearTimeout(timer);signal.removeEventListener('abort',cancel);
      if(!preview.isDestroyed())preview.destroy();
      resolve(rows);
    }
    signal.addEventListener('abort',cancel,{once:true});
    wc.setAudioMuted(true);
    protectView(wc);
    wc.on('will-attach-webview',e=>e.preventDefault());
    wc.on('will-navigate',e=>e.preventDefault());
    wc.on('will-redirect',e=>{if(e.isMainFrame!==false)e.preventDefault();});
    wc.once('render-process-gone',cancel);
    wc.once('destroyed',cancel);
    wc.once('did-navigate',(_e,url,status)=>{if(status!==200||url!==list)cancel();});
    wc.once('dom-ready',async()=>{
      if(wc.getURL()!==list)return cancel();
      // A slow optional resource can keep executeJavaScript waiting for
      // load even after the poster grid has been mounted.
      if(addresses&&wc.isLoadingMainFrame()){
        await new Promise(done=>{
          wc.once('did-stop-loading',done);
          wc.once('destroyed',done);
          loadGrace=setTimeout(done,5600);
        });
        if(wc.isDestroyed()||wc.getURL()!==list)return cancel();
        if(wc.isLoadingMainFrame()){stopped=true;wc.stop();}
      }
      try{
        const code='('+readPosters.toString()+')('+JSON.stringify({list,links,addresses})+')';
        const rows=await wc.executeJavaScriptInIsolatedWorld(1004,[{code}]);
        if(!wc.isDestroyed()&&wc.getURL()===list)finish(rows);else cancel();
      }catch{cancel();}
    });
    wc.loadURL(list).catch(()=>{if(!stopped)cancel();});
  });
  const posters=renderedCovers(renderList);
  // Keep only the current document URL, status and retry guidance. Never store
  // response bodies, cookies or the headers of the interactive site browser.
  // Only a nested video frame's own failed public manifest can explain
  // an empty MSE slot. Store a short-lived signal, never its address, headers
  // or content. A successful retry clears it, an access error vetoes it.
  const playlists=new WeakMap();
  function playlistStatus(frame){
    const entry=playlists.get(frame);
    return entry==='denied'?'denied':entry>Date.now()?'failed':'';
  }
  function notePlaylist(req){
    if(req.resourceType!=='xhr'&&req.resourceType!=='media'||req.method!=='GET'||
      !/^https:\/\/[^?#]+\.m3u8(?:[?#]|$)/i.test(req.url))return;
    try{
      const f=req.frame;
      if(!f||f.detached||!f.parent||req.webContents?.getType()!=='webview')return;
      if([401,402,403,407,429,451].includes(req.statusCode))playlists.set(f,'denied');
      else if(playlistStatus(f)!=='denied'){
        if(/^net::ERR_(?:HTTP2_PROTOCOL_ERROR|CONNECTION_(?:CLOSED|RESET|TIMED_OUT)|NAME_NOT_RESOLVED|TIMED_OUT)$/.test(req.error))
          playlists.set(f,Date.now()+60000);
        else if(req.statusCode>=200&&req.statusCode<300)playlists.delete(f);
      }
    }catch{} // The frame may be detached during an event.
  }
  ses.webRequest.onErrorOccurred?.(notePlaylist);
  ses.webRequest.onResponseStarted(req=>{
    notePlaylist(req);
    if(req.resourceType!=='mainFrame'||!crawlers.has(req.webContentsId))return;
    let response=req.method==='GET'&&req.statusCode===200?{url:req.url,status:200}:null;
    if(req.method==='GET'&&[502,503,504].includes(req.statusCode)){
      const headers=req.responseHeaders||{};
      const header=name=>Object.entries(headers).find(([k])=>k.toLowerCase()===name)?.[1]?.[0];
      if(!header('cf-mitigated')&&!header('www-authenticate'))
        response={url:req.url,status:req.statusCode,retryAfter:header('retry-after')};
    }
    crawlers.set(req.webContentsId,response);
  });
  // Share session cookies, but defer image downloads to the visible cards.
  const overBudget=frameBudget();
  ses.webRequest.onBeforeRequest((req,done)=>{
    const background=crawlers.has(req.webContentsId);
    // Hidden detail pages can trigger cascades of third-party script loaders.
    // Keep first-party endpoints, CDN player libraries and JSONP metadata.
    // This is a resource filter, not an origin or permission check.
    const origin=detailOrigins.get(req.webContentsId);
    const foreignLoader=!!origin&&req.resourceType==='script'&&!withinSite(origin,req.url)&&
      !/^https?:\/\/[^?#]+\.m?js(?:[?#]|$)/i.test(req.url)&&
      !/^https:\/\/[^#]*[?&](?:cb|callback|jsonp)=[\w$.]+(?:[&#]|$)/i.test(req.url);
    done({cancel:foreignLoader||popupRequest(req)||overBudget(req,background,!origin&&crawlers.size>1)||background&&['image','media','font'].includes(req.resourceType)||
      previewIds.has(req.webContentsId)&&['media','font','subFrame'].includes(req.resourceType)});
  });
  let current=null, bounds=null, closed=false, localPage=null;
  function createView(origin,local,interactive=false) {
    const view=new WebContentsView({webPreferences:{session:local||ses,sandbox:true,contextIsolation:true,nodeIntegration:false,
      // Suppress image loads before the network layer. A cancelled request can
      // trigger onerror and cause lazy galleries to erase the real cover URL.
      images:!origin,backgroundThrottling:!origin,webSecurity:true,webviewTag:false,navigateOnDragDrop:false,
      disableDialogs:!local||interactive,
      ...(origin?{}:{preload:path.join(__dirname, '../../preload/preload.cjs'),additionalArguments:[interactive?'--interactive-library':'--external-tab']})}});
    const wc=view.webContents;
    if(interactive){
      wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
      wc.on('will-frame-navigate',e=>e.preventDefault());
    }
    if(local)wc.once('destroyed',()=>{
      local.protocol.unhandle('file');
      local.clearStorageData().catch(()=>{});
    });
    if(origin){
      // Detached views otherwise use a zero-width/mobile layout, which can
      // hide the only search form behind a collapsed navigation bar.
      view.setBounds({x:0,y:0,width:1366,height:768});
      const id=wc.id;
      crawlers.set(id,null);
      wc.once('destroyed',()=>{crawlers.delete(id);detailOrigins.delete(id);});
    }
    // Detached crawler views must stay alive through navigation and DOM reads.
    loaded.add(view);
    wc.on('destroyed',()=>loaded.delete(view));
    wc.setAudioMuted(!!origin);
    if(!local)protectView(wc,!origin);
    else wc.setWindowOpenHandler(({url})=>{
      // Static local files have no site scripts and use a separate session.
      // Once the view loads an external page it can no longer replace itself
      // with an arbitrary script-triggered popup.
      if(!interactive&&wc.getURL().startsWith('file:')&&web(url))setImmediate(()=>{
        if(current===view&&!wc.isDestroyed()&&wc.getURL().startsWith('file:'))wc.loadURL(url).catch(()=>{});
      });
      return {action:'deny'};
    });
    function guard(e,url) {
      url=typeof url==='string'?url:e.url;
      if(interactive||!web(url)||(origin&&!withinSite(origin,url))) e.preventDefault();
    }
    wc.on('will-navigate',guard);
    wc.on('will-redirect',guard);
    wc.on('will-attach-webview',e=>e.preventDefault());
    wc.on('will-prevent-unload',e=>e.preventDefault());
    return view;
  }
  function localType(){
    const wc=current?.webContents;
    return localPage&&wc&&!wc.isDestroyed()&&wc.getURL().split(/[?#]/)[0]===localPage.href?localPage.type:'';
  }
  function report(message='') {
    const wc=current?.webContents;
    if (!wc||wc.isDestroyed())return;
    const type=localType();
    emit('browser',{url:wc.getURL(),title:wc.getTitle(),back:wc.navigationHistory.canGoBack(),forward:wc.navigationHistory.canGoForward(),loading:wc.isLoadingMainFrame(),localType:type,localInteractive:type==='interactive',message});
  }
  function detach(clear=false){
    if(!current)return;
    const view=current;
    current=null;localPage=null;
    win.contentView.removeChildView(view);
    if(!view.webContents.isDestroyed())view.webContents.close({waitForBeforeUnload:false});
    if(clear){bounds=null;emit('browserCleared');}
  }
  function ensureView(file,interactive=false){
    if(closed)throw Error('浏览器已关闭');
    if(current&&!file)return current.webContents;
    if(current)detach();
    localPage=file?{file,href:pathToFileURL(file).href,interactive,type:''}:null;
    current=createView(null,file?librarySession(localPage):null,interactive);
    const wc=current.webContents;
    current.setVisible(false);
    win.contentView.addChildView(current);
    wc.on('before-input-event',(event,key)=>{
      if(key.type!=='keyDown'||!key.control||key.alt||key.shift)return;
      const action={KeyL:'address',KeyK:'search'}[key.code];
      if(!action)return;
      event.preventDefault();win.webContents.focus();emit('focus',action);
    });
    for(const ev of ['did-navigate','did-navigate-in-page','page-title-updated','did-stop-loading','did-start-loading'])wc.on(ev,()=>{if(current?.webContents===wc)report();});
    wc.on('did-fail-load',(_,code,text,url,top)=>{if(current?.webContents===wc&&top&&code!==-3) report(file?'本地页面加载失败':text);});
    if(bounds)show(bounds);
    return wc;
  }
  function show(rect){
    current.webContents.setAudioMuted(false);
    current.setBounds(Object.fromEntries(['x','y','width','height'].map(k=>[k,Math.max(0,Math.round(rect[k]))])));
    current.setVisible(true);
  }
  function display(rect){
    if(closed)return;
    bounds=rect;
    if(!rect){current?.setVisible(false);current?.webContents?.setAudioMuted(true);return;}
    if(current)show(rect);
    else ensureView();
  }
  async function navigate(raw) {
    const u=web(raw);
    if(!u)throw Error('请输入完整的 http 或 https 地址');
    if(localPage)detach();
    const wc=ensureView();
    try{await wc.loadURL(u);}catch(e){if(current?.webContents===wc&&e.errno!==-3)report(e.message);}
  }
  async function action({op,value}){
    if(op==='display')return display(value);
    if(op==='go')return navigate(value);
    if(op==='openFile')throw Error('请从个人影片库打开已登记的 HTML');
    if(op==='local'||op==='localInteractive'){
      const toggle=op==='localInteractive';
      if(toggle&&(typeof value!=='boolean'||!['static','interactive'].includes(localType())))
        throw Error('请先打开本地 HTML 页面');
      const file=toggle?localPage.file:value;
      if(!localPath(file)||!/\.html?$/i.test(file))throw Error('请选择本地 HTML 文件');
      if(toggle&&localPage.interactive===value)return localPage.href;
      const wc=ensureView(path.resolve(file),toggle&&value),href=localPage.href;
      try{
        await wc.loadURL(href);
        if(current?.webContents!==wc||wc.isDestroyed())throw Error();
        return href;
      }catch{
        if(current?.webContents===wc)detach(true);
        throw Error('本地页面未能打开，请检查文件是否存在或重新选择');
      }
    }
    if(op==='close'){detach();bounds=null;return;}
    const wc=current?.webContents;
    if(!wc||wc.isDestroyed())return;
    if(op==='back'&&wc.navigationHistory.canGoBack())wc.navigationHistory.goBack();
    if(op==='forward'&&wc.navigationHistory.canGoForward())wc.navigationHistory.goForward();
    if(op==='reload')wc.reload();
    if(op==='stop')wc.stop();
  }
  async function image(url,item,signal) {
    if(!web(url))throw Error('图片地址无效');
    const referrer=web(item.url);
    const response=await ses.fetch(url,{signal:AbortSignal.any([AbortSignal.timeout(18000),...(signal?[signal]:[])]),
      ...(referrer?{referrer,referrerPolicy:'strict-origin-when-cross-origin'}:{}),credentials:'include'});
    if(!response.ok)throw Object.assign(Error('图片请求失败 '+response.status),{status:response.status});
    let size=0;
    const chunks=[];
    for await (const chunk of response.body){
      if((size+=chunk.length)>25*1024*1024)throw Error('单张图片超过 25 MB');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
  const renderPage=makePageFactory(createView,wc=>crawlers.get(wc.id),posters.remember,renderList,
    (wc,origin)=>{if(!wc.isDestroyed()&&crawlers.has(wc.id))detailOrigins.set(wc.id,origin);});
  function makePage(origin,signal,api,approved){
    if(!api)return renderPage(origin,signal,approved);
    // Public JSON endpoints run without a renderer, cookies or cross-site redirects.
    return {close(){},async fetchJSON(url){
      if(!web(url)||new URL(url).origin!==origin)throw Error('接口地址超出本站');
      const response=await ses.fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(20000)]),
        credentials:'omit',redirect:'error',headers:{Accept:'application/json'}});
      if(!response.ok){
        await response.body?.cancel();
        const error=Error('接口访问失败 · HTTP '+response.status);
        error.status=response.status;
        throw error;
      }
      const chunks=[];
      let size=0;
      for await(const chunk of response.body){
        if((size+=chunk.length)>4*1024*1024)throw Error('接口响应超过 4 MB');
        chunks.push(chunk);
      }
      try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
      catch{throw Error('接口未返回 JSON，请检查站点或采集方案');}
    }};
  }
  return {action,makePage,image,posters,playlistStatus,siteSession:ses,
    closeSite(site){
      const wc=current?.webContents;
      if(!wc||wc.isDestroyed())return;
      const currentUrl=wc.getURL();
      if(!site.same(currentUrl)&&!(web(currentUrl)&&site.origins.includes(new URL(currentUrl).origin)))return;
      detach(true);
    },
    captureCurrent(){
      const wc=current?.webContents;
      if(!bounds||localPage||!wc||wc.isDestroyed()||!web(wc.getURL()))throw Error('请在内置浏览器中打开作者页或作品页');
      if(wc.isLoadingMainFrame())throw Error('页面正在加载，请稍后采集');
      return {url:wc.getURL(),title:wc.getTitle()};
    },
    isVisibleFile(e){
      return !!bounds&&!!localPage&&!localPage.interactive&&e.sender===current?.webContents&&e.senderFrame===e.sender.mainFrame&&
        e.senderFrame.url.split(/[?#]/)[0]===localPage.href;
    },
    forgetLocal(file){
      const wc=current?.webContents;
      if(!wc||wc.isDestroyed())return;
      const address=pathToFileURL(file).href.toLowerCase();
      if(localPage?.href.toLowerCase()===address||wc.navigationHistory.getAllEntries().some(row=>row.url.split(/[?#]/)[0].toLowerCase()===address))
        detach(true);
    },
    forgetLibraries(){
      const wc=current?.webContents;
      if(localPage||(wc&&!wc.isDestroyed()&&wc.navigationHistory.getAllEntries().some(r=>r.url.startsWith('file:'))))
        detach(true);
    },
    externalMagnet(e,uri,others){
      if(!bounds||localPage?.interactive||e.sender!==current?.webContents||e.senderFrame!==e.sender.mainFrame||
          typeof uri!=='string'||uri.length>24576||!/^(?:magnet(?::|%3a)(?:\?|%3f)|thunder:\/\/)/i.test(uri))return;
      const magnets=e.senderFrame.url.startsWith('file:')&&Array.isArray(others)
        ?others.filter(m=>typeof m?.uri==='string'&&magnetId(m.uri)):[];
      emit('magnet',{uri,magnets});
    },
    destroy(){
      closed=true;posters.clear();current=null;bounds=null;
      for(const start of previewQueue)start();
      for(const cancel of previewIds.values())cancel();
      for(const {webContents:wc} of loaded)if(wc&&!wc.isDestroyed())wc.close({waitForBeforeUnload:false});
    }
  };
}
module.exports={browserHost};
