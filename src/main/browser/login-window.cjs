'use strict';
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {BrowserWindow,WebContentsView,ipcMain,screen}=require('electron');
const {loginNavigation,loginProbe}=require('./login-config.cjs');
const {inspectLogin}=require('./login-page.cjs');

const header=path.join(__dirname, '../../renderer/login.html');
const safePreferences={sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,webviewTag:false};
const hints={
  loading:'请核对域名后在原站登录。登录有效期由网站决定。',
  waiting:'请在下方打开网站登录入口。点「登录完成」后会再次核实登录状态。',
  prompt:'请在原站完成登录。需要长期使用时，可勾选网站提供的记住登录选项。',
  confirmed:'网站显示已登录，回到软件重新搜索即可使用本次会话。',
  external:'正在其他网站进行登录，请先核对域名。完成后返回原站。',
  error:'未能打开页面，请刷新或检查网站设置中的登录地址。'
};

function createLoginWindow({parent,session,site,hidden,onClose}){
  const area=screen.getDisplayMatching(parent.getBounds()).workArea;
  const dialog=new BrowserWindow({
    parent,modal:true,show:false,autoHideMenuBar:true,backgroundColor:'#101214',
    width:Math.min(1140,area.width),height:Math.min(820,area.height),minWidth:650,minHeight:460,
    icon:path.join(__dirname, '../../renderer/images/icon.png'),title:'网站登录 · 光影箱庭 LumiGarden',
    webPreferences:{...safePreferences,preload:path.join(__dirname, '../../preload/login-preload.cjs')}
  });
  const shell=dialog.webContents;
  shell.on('will-navigate',e=>e.preventDefault());
  shell.setWindowOpenHandler(()=>({action:'deny'}));
  const prefs={...safePreferences,session,backgroundThrottling:false,navigateOnDragDrop:false};
  const view=new WebContentsView({webPreferences:prefs});
  const wc=view.webContents;
  wc.setAudioMuted(true);
  dialog.contentView.addChildView(view);
  view.setVisible(false);
  const resize=()=>{
    const [width,height]=dialog.getContentSize();
    view.setBounds({x:0,y:80,width,height:Math.max(1,height-80)});
  };
  resize();dialog.on('resize',resize);
  let state='loading',address=site.target,ready=false,closed=false,child=null;
  let generation=0,probeTimer,attempted=false,deadline=0,manual=false;
  function show(next,detail=''){
    if(closed||shell.isDestroyed())return;
    state=next;
    const origin=new URL(address).origin;
    shell.send('login-window-state',{state,origin,hint:hints[state],detail,
      canFinish:ready&&site.same(address)&&state!=='error'});
  }
  function fail(){
    if(closed)return;
    ready=false;view.setVisible(false);
    clearTimeout(probeTimer);
    show('error','登录页面暂时无法访问。请检查网络或返回网站入口重试。');
  }
  function guard(contents){
    function check(e,url){
      if(e.isMainFrame===false)return;
      if(!loginNavigation(typeof url==='string'?url:e.url))e.preventDefault();
    }
    contents.on('will-navigate',check);
    contents.on('will-redirect',check);
    contents.on('will-attach-webview',e=>e.preventDefault());
    contents.on('will-prevent-unload',e=>e.preventDefault());
    contents.on('enter-html-full-screen',()=>{
      contents.executeJavaScriptInIsolatedWorld(1022,[{code:'if(document.fullscreenElement)document.exitFullscreen()'}]).catch(()=>{});
    });
  }
  guard(wc);
  // Allow one provider window for official sign-in flows that depend on
  // window.opener. Neither the site nor its provider gets desktop IPC.
  wc.setWindowOpenHandler(({url})=>{
    if(closed||child||!loginNavigation(url))return {action:'deny'};
    return {action:'allow',overrideBrowserWindowOptions:{
      parent:dialog,modal:true,show:false,frame:true,fullscreen:false,alwaysOnTop:false,
      width:720,height:680,autoHideMenuBar:true,title:new URL(url).origin,webPreferences:prefs
    }};
  });
  wc.on('did-create-window',popup=>{
    child=popup;
    const web=popup.webContents;
    guard(web);
    web.setWindowOpenHandler(()=>({action:'deny'}));
    web.on('page-title-updated',event=>event.preventDefault());
    web.on('did-navigate',(_,url)=>{if(loginNavigation(url))popup.setTitle(new URL(url).origin);});
    popup.once('closed',()=>{child=null;});
    if(!hidden)popup.show();
  });
  // Remain passive after opening one login entry. Only a small state label
  // crosses the isolated-world boundary, never form values, storage or cookies.
  async function probe(id){
    if(closed||generation!==id||!ready||!site.same(address))return;
    const open=!attempted&&!site.loginUrl&&Date.now()<deadline;
    const code='('+inspectLogin.toString()+')('+JSON.stringify({site:loginProbe(site.platform),open})+')';
    let result;
    try{result=await wc.executeJavaScriptInIsolatedWorld(1022,[{code}]);}catch{}
    if(closed||generation!==id||!ready)return;
    if(['opened','prompt','signed-in'].includes(result))attempted=true;
    const next=result==='signed-in'?'confirmed':result==='opened'||result==='prompt'?'prompt':'waiting';
    if(next!==state)show(next);
    probeTimer=setTimeout(()=>probe(id),!attempted&&Date.now()<deadline?500:1600);
  }
  function start(url){
    ready=false;generation++;clearTimeout(probeTimer);
    if(loginNavigation(url))address=url;
    view.setVisible(false);
    show('loading');
  }
  wc.on('did-start-navigation',(_event,url,inPlace,main)=>{
    if(main&&!inPlace)start(url);
  });
  wc.on('did-navigate',(_event,url,status)=>{
    if(status>=400||!loginNavigation(url))return fail();
    address=url;
    ready=true;
    view.setVisible(true);
    show(site.same(url)?'loading':'external');
  });
  wc.on('dom-ready',()=>{
    if(!ready||closed||!site.same(address))return;
    deadline=Date.now()+14000;
    const id=++generation;
    probeTimer=setTimeout(()=>probe(id),650);
  });
  wc.on('did-fail-load',(_,code,_description,_url,main)=>{if(main&&code!==-3)fail();});
  wc.on('render-process-gone',fail);
  const load=()=>{
    attempted=false;start(site.target);
    wc.loadURL(site.target).catch(e=>{if(!closed&&e.errno!==-3)fail();});
  };
  function action(e,op){
    if(closed||e.sender!==shell||e.senderFrame!==shell.mainFrame||e.senderFrame.url!==pathToFileURL(header).href)return;
    if(op==='done'&&ready&&site.same(address)){
      manual=true;dialog.close();
    }else if(op==='home'||op==='refresh'&&!ready)load();
    else if(op==='refresh')wc.reload();
  }
  ipcMain.on('login-window-action',action);
  dialog.once('closed',()=>{
    closed=true;clearTimeout(probeTimer);
    ipcMain.removeListener('login-window-action',action);
    if(child&&!child.isDestroyed())child.destroy();
    if(!wc.isDestroyed())wc.close({waitForBeforeUnload:false});
    onClose({manual,confirmed:state==='confirmed',failed:state==='error'});
  });
  dialog.loadFile(header).then(()=>{
    if(closed)return;
    if(!hidden)dialog.show();
    load();
  }).catch(()=>{if(!closed)dialog.destroy();});
  return {close:()=>{if(!closed)dialog.destroy();},focus:()=>{if(!closed&&!hidden)(child||dialog).focus();}};
}
module.exports={createLoginWindow};
