'use strict';
const fs=require('node:fs'),path=require('node:path');
const {magnetId}=require('../library/library.cjs');

function normalize(input,previousTray=true){
  const mode=input?.magnetAction;
  const count=Number(input?.similarLimit);
  return {
    ...(input?.privacyHidden===true&&{privacyHidden:true}),
    closeToTray:typeof input?.closeToTray==='boolean'?input.closeToTray:previousTray,
    magnetAction:['thunder','system','copy'].includes(mode)?mode:'thunder',
    similarLimit:Number.isInteger(count)&&count>0?Math.min(count,100):24
  };
}

function preferences(dir){
  const file=path.join(dir,'preferences.json');
  let settings,tray;
  try{settings=normalize(JSON.parse(fs.readFileSync(file,'utf8')));}
  catch{settings=normalize();}
  return {get:()=>settings,
    bindTray(options){
      tray=windowTray(options);
      tray.sync(settings.closeToTray);
      return tray;
    },
    set(value){
      const next=normalize(value,settings.closeToTray);
      fs.writeFileSync(file+'.tmp',JSON.stringify(next));
      fs.renameSync(file+'.tmp',file);
      settings=next;tray?.sync(next.closeToTray);return next;
    }
  };
}

// Keep a native tray alive only while the preference is enabled. On a
// desktop without a notification area, closing must never strand the app.
function windowTray({app,win,Tray,Menu,icon}){
  let handle,exiting=false;
  function dispose(){
    const old=handle;handle=null;
    if(old&&!old.isDestroyed())old.destroy();
  }
  function beginExit(){exiting=true;dispose();}
  function restore(){
    if(exiting||win.isDestroyed())return;
    if(win.isMinimized())win.restore();
    win.show();win.focus();
  }
  function sync(enabled){
    if(!enabled||exiting){dispose();return;}
    if(handle&&!handle.isDestroyed())return;
    try{
      handle=new Tray(icon);
      handle.setToolTip('光影箱庭 · LumiGarden');
      handle.setContextMenu(Menu.buildFromTemplate([
        {label:'显示主窗口',click:restore},
        {type:'separator'},
        {label:'退出 LumiGarden',click(){beginExit();app.quit();}}
      ]));
      handle.on('double-click',restore);
    }catch{dispose();}
  }
  app.on('before-quit',beginExit);
  win.on('query-session-end',beginExit);
  win.once('closed',()=>{
    beginExit();
    app.removeListener('before-quit',beginExit);
  });
  return {sync,restore,beginExit,hide(){
    if(exiting||!handle||handle.isDestroyed())return false;
    win.hide();return true;
  }};
}

// Called only by the local desktop UI for the exact link of a known card.
async function copyMagnet(uri,mode,{clipboard,app,shell}){
  if(typeof uri!=='string'||uri.length>8192||/[\u0000-\u001f\u007f"<>]/.test(uri)||!magnetId(uri))
    throw Error('无效的磁力链接');
  clipboard.writeText(uri);
  if(mode==='copy')return '已复制磁力链接';
  const thunder=mode==='thunder';
  const target=thunder?'thunder://'+Buffer.from('AA'+uri+'ZZ','utf8').toString('base64'):uri;
  const client=thunder?'迅雷':'系统默认应用';
  try{
    if(!app.getApplicationNameForProtocol(thunder?'thunder://':'magnet:'))return '磁链已复制，未检测到'+client+'，可手动粘贴';
    await shell.openExternal(target);
    return '磁链已复制，已请求打开'+client;
  }catch{return '磁链已复制，未能打开'+client+'，可手动粘贴';}
}
module.exports={preferences,copyMagnet};
