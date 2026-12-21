'use strict';
// Only the trusted local header loads this preload. The remote view has none.
const {ipcRenderer}=require('electron');
window.addEventListener('DOMContentLoaded',()=>{
  const el=id=>document.getElementById(id);
  for(const op of ['home','refresh','done'])el(op).onclick=()=>ipcRenderer.send('login-window-action',op);
  ipcRenderer.on('login-window-state',(_,data)=>{
    document.body.dataset.state=data.state;
    el('origin').textContent=el('origin').title=data.origin;
    el('hint').textContent=data.hint;
    el('detail').textContent=data.detail||'正在连接登录页面…';
    el('done').disabled=!data.canFinish;
    el('done').textContent=data.state==='confirmed'?'完成并返回':'登录完成';
  });
});
