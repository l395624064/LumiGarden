'use strict';
const fs=require('node:fs/promises');
const general=['magnetAction','similarLimit','closeToTray'];
const player=['quality','focusQuality','sourceAttempts','pageBatch','roomFullscreen','roomGuide','roomVolume','wallLimit','wallMinSeconds','wallMaxSeconds','wallRandom','randomStart','jumpEnabled','jumpMinutes','jumpPercent','startCount','quickOpen'];
function pick(obj,fields){
  return Object.fromEntries(fields.filter(k=>Object.hasOwn(obj,k)&&(
    typeof obj[k]==='boolean'||(k!=='closeToTray'&&Number.isSafeInteger(obj[k]))||
    k==='magnetAction'&&['thunder','copy','system'].includes(obj[k])||
    ['focusQuality','quality'].includes(k)&&['auto','360','480','720','1080'].includes(obj[k])
  )).map(k=>[k,obj[k]]));
}
function portable(prefs,watch){
  return {format:'LG-settings-v1',general:pick(prefs,general),playback:pick(watch,player)};
}
function settingsIO({dialog,parent,watch,prefs}){
  return async function transfer(op){
    if(op==='export'){
      const pick=await dialog.showSaveDialog(parent(),{title:'导出通用和播放偏好',defaultPath:'LumiGarden-settings.json',filters:[{name:'设置',extensions:['json']}]});
      if(pick.canceled)return;
      await fs.writeFile(pick.filePath,JSON.stringify(portable(prefs.get(),watch.get()),null,2));
      return true;
    }
    if(op!=='import')throw Error('未知设置操作');
    const pick=await dialog.showOpenDialog(parent(),{title:'导入通用和播放偏好',properties:['openFile'],filters:[{name:'设置',extensions:['json']}]});
    if(pick.canceled)return;
    const file=pick.filePaths[0],stat=await fs.lstat(file);
    if(!stat.isFile()||stat.size>16384)throw Error('无效的设置文件');
    const raw=JSON.parse(await fs.readFile(file,'utf8'));
    if(raw?.format!=='LG-settings-v1'||!raw.general||!raw.playback)throw Error('不是支持的设置文件');
    const safe=portable(raw.general,raw.playback);
    const ok=await dialog.showMessageBox(parent(),{type:'question',message:'应用所选文件中的通用和播放偏好？',detail:'保留本机的账户、登录状态、隐私、网站和测速方案。',buttons:['取消','应用'],defaultId:0,cancelId:0});
    if(ok.response!==1)return;
    const before=prefs.get();
    const settings=prefs.set({...before,...safe.general});
    try{return {settings,watch:watch.set(safe.playback)};}
    catch(e){prefs.set(before);throw e;}
  };
}
module.exports={portable,settingsIO};
