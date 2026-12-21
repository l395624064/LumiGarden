'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {setTimeout:sleep}=require('node:timers/promises');
const {loginSite,loginProbe}=require('./login-config.cjs');
const {inspectLogin}=require('./login-page.cjs');
const {createLoginWindow}=require('./login-window.cjs');

// Reuse the site's Chromium partition and the same security/traffic limits as
// search. Only a status string crosses the isolated-world boundary. Never
// navigate to a login callback, inspect cookies or press a sign-in button.
async function verifySession(site,makePage,signal){
  const tab=makePage(site.key,signal);
  try{
    await tab.load(site.key+'/');
    let previous='';
    // Allow a client-rendered header to restore its session before treating
    // a temporary "登录" placeholder as evidence of expiry.
    for(const delay of [400,650,850,1050]){
      await sleep(delay,null,{signal});
      let result;
      try{result=await tab.call(inspectLogin,{site:loginProbe(site.platform),audit:true,open:false});}
      catch(e){
        if(!e.loginRequired)throw e;
        result='prompt';
      }
      if(result==='blocked')return 'error';
      if(result==='signed-in')return 'confirmed';
      if(result==='signed-out'||result==='prompt'){
        if(previous==='guest'&&delay>=850)return 'guest';
        previous='guest';
      }else previous='';
    }
    return 'unknown';
  }finally{tab.close();}
}

// Persist only prior observations. A pre-upgrade acknowledgement and even a
// prior successful check are never proof of a live session on the next launch.
function siteLogins({parent,session,makePage,dir,hidden,emit,beforeClear}){
  const file=path.join(dir,'site-login-state.json');
  const records=new Map(),states=new Map(),seen=new Map(),pending=new Map(),clearing=new Set();
  const queue=[];
  let running=0,active,finishing=Promise.resolve(),closing=false;
  try{
    for(const [url,r] of Object.entries(JSON.parse(fs.readFileSync(file,'utf8')))){
      if(Number.isFinite(r?.updatedAt)&&URL.canParse(url)&&new URL(url).origin===url)
        records.set(url,{updatedAt:r.updatedAt,verified:r.verified===true,expired:r.expired===true});
    }
  }catch{}
  function persist(){
    try{
      fs.writeFileSync(file+'.tmp',JSON.stringify(Object.fromEntries(records)));
      fs.renameSync(file+'.tmp',file);
    }catch{emit('notice','未能保存登录时间，请在原站确认登录状态');}
  }
  function status(key){
    if(active?.site.key===key)return {state:'open'};
    if(pending.has(key))return {state:'checking'};
    const item=records.get(key);
    return states.get(key)||{state:item?.expired?'expired':'unknown',updatedAt:item?.updatedAt};
  }
  function publish(site){
    if(closing)return;
    for(const url of seen.get(site.key)||[site.origin])
      emit('siteLogin',{url,...status(site.key)});
  }
  function observe(site,state){
    const now=Date.now(),key=site.key,old=records.get(key);
    if(state==='confirmed'){
      records.set(key,{updatedAt:now,verified:true,expired:false});
      persist();
    }else if(state==='guest'&&(old?.verified||old?.expired)){
      state='expired';
      if(!old.expired){old.expired=true;persist();}
    }
    states.set(key,{state,checkedAt:now,updatedAt:records.get(key)?.updatedAt});
    publish(site);
  }
  function cancel(key){
    const job=pending.get(key);
    if(!job)return;
    pending.delete(key);
    job.controller.abort();
    job.resolve(status(key));
  }
  function drain(){
    while(!closing&&running<2&&queue.length){
      const job=queue.shift(),{site,controller}=job;
      if(controller.signal.aborted)continue;
      running++;
      const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(13000)]);
      verifySession(site,makePage,signal)
        .catch(e=>e.loginRequired?'guest':'error')
        .then(state=>{
          if(pending.get(site.key)!==job)return;
          pending.delete(site.key);
          observe(site,state);
          job.resolve(status(site.key));
        }).finally(()=>{running--;drain();});
    }
  }
  function check(site){
    const {key}=site;
    if(closing||active?.site.key===key||clearing.has(key))return status(key);
    if(pending.has(key))return pending.get(key).promise;
    const job={site,controller:new AbortController()};
    job.promise=new Promise(resolve=>{job.resolve=resolve;});
    pending.set(key,job);
    queue.push(job);
    publish(site);
    drain();
    return job.promise;
  }
  async function flush(){
    session.flushStorageData();
    await session.cookies.flushStore();
  }
  async function finish(site,{manual,confirmed,failed}){
    active=null;
    try{
      await flush();
      if(confirmed){
        observe(site,'confirmed');
        if(!closing)emit('notice','网站已确认登录，重新搜索可更新结果。');
      }else if(failed){
        observe(site,'error');
      }else if(manual||records.has(site.key)){
        if(!records.has(site.key)){
          records.set(site.key,{updatedAt:Date.now(),verified:false,expired:false});
          persist();
        }
        states.delete(site.key);
        if(!closing)check(site);
      }else publish(site);
    }catch{
      observe(site,'error');
      if(!closing)emit('notice','未能保存网站会话，请在原站检查登录状态');
    }
  }
  async function action({op,url,loginUrl}){
    const site=loginSite(url,op==='open'?loginUrl:'');
    const {key}=site;
    if(!seen.has(key))seen.set(key,new Set());
    seen.get(key).add(site.origin);
    await finishing;
    if(closing)throw Error('软件正在退出');
    if(op==='status'||op==='check')return status(key);
    if(clearing.has(key))throw Error('正在清理登录数据');
    if(op==='refresh')return check(site);
    if(op==='open'){
      if(active){
        active.handle.focus();
        if(active.site.key!==key)throw Error('请先完成当前网站的登录');
      }else{
        cancel(key);
        const handle=createLoginWindow({site,parent,session,hidden,onClose:result=>{finishing=finish(site,result);}});
        active={site,handle};
        publish(site);
      }
    }else if(op==='clear'){
      if(active)throw Error('请先关闭登录窗口');
      clearing.add(key);
      cancel(key);
      try{
        beforeClear(site);
        await session.clearData({origins:site.origins,originMatchingMode:'origin-in-all-contexts',
          dataTypes:['cookies','localStorage','indexedDB','serviceWorkers','cache','fileSystems','webSQL']});
        await flush();
        records.delete(key);
        states.set(key,{state:'unknown',checkedAt:Date.now()});
        persist();publish(site);
      }catch(e){
        observe(site,'error');throw e;
      }finally{clearing.delete(key);}
    }else throw Error('未知登录操作');
    return status(key);
  }
  function loginRequired(url,startedAt){
    const site=loginSite(url),key=site.key;
    // Ignore a slow search begun before a newer observation or a clear.
    if(closing||clearing.has(key)||active?.site.key===key||
      (records.get(key)?.updatedAt||0)>startedAt||(states.get(key)?.checkedAt||0)>startedAt)return;
    cancel(key);
    observe(site,'guest');
  }
  function closePrivate(urls){
    for(const url of urls){
      const {key}=loginSite(url);
      cancel(key);
      if(active?.site.key===key)active.handle.close();
    }
  }
  return {action,loginRequired,closePrivate,async shutdown(){
    closing=true;
    for(const key of pending.keys())cancel(key);
    active?.handle.close();
    await finishing;
    await flush();
  }};
}
module.exports={siteLogins};
