'use strict';
let protection,updateSource,appVersion,promptOpen,updateBusy=false;
const panelButtons=[...document.querySelectorAll('[data-panel]')];
let requestedPanel,netMeasured=false,netIntroSeen=false;
function networkFlag(key,write=false){
  try{
    const id='lumigarden.network.'+key;
    if(write)localStorage.setItem(id,'1');
    return localStorage.getItem(id)==='1';
  }catch{return false;}
}
function showNetworkHint(){
  for(const id of ['netMeasure','stageAutoConfig'])$(id).classList.toggle('net-highlight',!netMeasured);
}
function panel(id){
  stopPlanEffects();
  for(const b of panelButtons){
    const show=b.dataset.panel===id;
    b.setAttribute('aria-pressed',String(show));$(b.dataset.panel).hidden=!show;
  }
  if(id==='networkPanel'){
    if(!netIntroSeen){netIntroSeen=true;networkFlag('introduced',true);}
    showNetworkConfig();
    $('networkPanel').scrollTop=0;
  }
  if(id==='settingsForm')reviewPlanChanges();
  if(id!=='securityForm')resetSecurity();
}
function openSettingsPanel(id){
  if(view==='settings')return panel(id);
  requestedPanel=id;
  try{select('settings');}finally{requestedPanel=null;}
}
function openGeneralSettings(){openSettingsPanel('settingsForm');}
function openNetworkSettings(){openSettingsPanel('networkPanel');}
$('stageAutoConfig').onclick=openNetworkSettings;
for(const button of panelButtons)button.onclick=()=>panel(button.dataset.panel);
for(const [id,op] of [['savePortable','export'],['loadPortable','import']]){
  $(id).title='仅通用和播放偏好，不含账户、网站、登录状态、路径和测速记录';
  $(id).onclick=async()=>{
    try{
      const out=await api.portableSettings(op);
      if(!out)return;
      if(op==='import'){
        watchConfig=out.watch;settings=out.settings;
        fillGeneralSettings();$('quality').value=watchConfig.quality;
        $('roomFullscreen').checked=watchConfig.roomFullscreen;
        syncQuickOpen();theater.resize();
        for(const p of pages.values())p.flow.setMagnetLabel(magnetLabels[settings.magnetAction]);
      }
      toast(op==='import'?'已导入偏好':'已导出已保存的偏好');
    }catch(e){toast(errorText(e));}
  };
}
function setupPreferences(init){
  appVersion=init.version;updateSource=init.updates;
  netIntroSeen=networkFlag('introduced');
  netMeasured=!!init.watch?.network||networkFlag('measured');
  if(netMeasured)networkFlag('measured',true);
  showNetworkHint();
  if(netMeasured)$('netMeasure').querySelector('span').textContent='重新估算';
  $('buildVersion').textContent='v'+appVersion;
  renderProtection(init.protection);
}
function openPreferences(){
  panel(requestedPanel||(!netIntroSeen&&!netMeasured?'networkPanel':'settingsForm'));
  api.protection().then(state=>{
    if(state.enabled!==protection.enabled||state.locked!==protection.locked||state.expiresAt!==protection.expiresAt)renderProtection(state);
  });
}
let lastNetTest,netBusy=false,netSequence=0;
const netFields=['netBandwidth','netCpu'];
let netAdvice;
function netSpeed(kbps){
  return kbps<1000?Math.round(kbps)+' Kbps':(kbps/1000).toFixed(2)+' Mbps';
}
function displayBudgets(){
  for(const field of netFields)$(field+'Value').textContent=$(field).value+'%';
  const note=$('netAdvice');
  note.hidden=!netAdvice;
  if(!netAdvice){note.textContent='';delete note.dataset.level;return;}
  const adjustable=netFields.filter(id=>$(id).valueAsNumber<100).map(id=>id==='netCpu'?' CPU ':'带宽').join('和');
  const limited=!adjustable&&netAdvice.full;
  note.dataset.level=limited?'limited':'suggest';
  if(limited){
    const {bandwidth,cpu}=netAdvice.limits;
    const cause=bandwidth&&cpu?'当前带宽和 CPU 可用算力':bandwidth?'当前带宽':'当前 CPU 可用算力';
    note.textContent='两项上限均已调至 100%，最高仍为 360p。'+cause+'不足，限制了播放体验。'
      +(bandwidth&&cpu?'请检查网络并关闭高负载应用。':bandwidth?'请检查网络或减少其他下载。':'请关闭高负载应用后重测。');
  }else{
    note.textContent='「画质优先」和「极致画质」都只有 360p。'+(adjustable?
      '建议提高'+adjustable+'的占用上限后重新估算。':'两项已调至 100%，请重新估算确认画质。');
  }
}
function showNetworkConfig(){
  if(!watchConfig)return;
  const config=watchConfig.network;
  $('netActive').textContent=[config?.name||'默认',watchConfig.quality==='auto'?'自适应':watchConfig.quality+'p',
    '最多 '+watchConfig.limit+' 路','每批 '+watchConfig.pageBatch+' 页',...(config?['间隔 '+config.pageInterval+' 秒']:[])].join(' · ');
  if(!$('networkPanel').dataset.initialized){
    $('netBandwidth').value=config?.bandwidth||60;$('netCpu').value=config?.cpu||50;
    $('networkPanel').dataset.initialized='1';
  }
  displayBudgets();
  if(lastNetTest){
    // People can fine-tune individual fields after applying a plan.
    // Do not mark a stale suggestion as applied when they return.
    lastNetTest.plans.forEach((plan,i)=>{
      const card=$('netPlans').children[i];
      const selected=Object.entries(plan.network).every(([k,v])=>config?.[k]===v)
        && plan.preferences.similarLimit===settings.similarLimit
        && Object.entries(plan).every(([k,v])=>(typeof v!=='number'&&k!=='quality'&&k!=='focusQuality')||watchConfig[k]===v);
      card.classList.toggle('selected',selected);
      card.querySelector('button').textContent=selected?'已应用':'一键使用';
    });
  }
}
const generalTab=panelButtons.find(b=>b.dataset.panel==='settingsForm');
const netReducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let pendingPlanChanges=[],stopPlanReview;
function planFields(watch,prefs){
  return {similarLimit:prefs.similarLimit,stagePageBatch:watch.pageBatch,floatLimit:watch.limit,
    startCount:watch.startCount,sourceAttempts:watch.sourceAttempts,floatQuality:watch.quality,
    focusQuality:watch.focusQuality,wallLimit:watch.wallLimit};
}
function stopPlanEffects(){
  stopPlanReview?.();
  for(const spark of $('settings').querySelectorAll('.net-spark'))spark.remove();
  generalTab.classList.remove('net-arrived');
}
$('settings').addEventListener('close',stopPlanEffects);
generalTab.addEventListener('animationend',()=>generalTab.classList.remove('net-arrived'));
function flyPlanToGeneral(button){
  if(netReducedMotion.matches||view!=='settings'||$('networkPanel').hidden)return;
  const start=button.getBoundingClientRect(),end=generalTab.getBoundingClientRect();
  const x=start.left+start.width/2,y=start.top+start.height/2;
  const tx=end.left+end.width/2,ty=end.top+end.height/2;
  for(let i=0;i<6;i++){
    const spark=node('i',i%2?'net-spark gold':'net-spark');
    spark.setAttribute('aria-hidden','true');
    const bend=x+((i*5)%7-3)*24;
    spark.style.offsetPath='path("M '+x+' '+y+' Q '+bend+' '+(ty+12*i)+' '+tx+' '+ty+'")';
    spark.style.animationDelay=i*75+'ms';
    spark.addEventListener('animationend',()=>{
      spark.remove();
      if(!$('settings').querySelector('.net-spark'))generalTab.classList.add('net-arrived');
    },{once:true});
    $('settings').append(spark);
  }
}
function reviewPlanChanges(){
  if(!pendingPlanChanges.length)return;
  const labels=pendingPlanChanges.map(id=>$(id).closest('label'));
  pendingPlanChanges=[];
  for(const label of labels)label.classList.add('net-changed');
  const body=$('settingsForm').querySelector('.settings-body');
  body.scrollTop=0;
  const top=body.getBoundingClientRect().top;
  const last=Math.max(...labels.map(label=>label.getBoundingClientRect().bottom-top));
  const distance=Math.min(body.scrollHeight-body.clientHeight,Math.max(0,last-body.clientHeight*.68));
  const duration=Math.min(3800,1400+distance*3);
  let frame;
  const events=new AbortController();
  stopPlanReview=()=>{
    events.abort();
    cancelAnimationFrame(frame);
    for(const label of labels)label.classList.remove('net-changed');
    stopPlanReview=null;
  };
  for(const event of ['wheel','pointerdown','keydown']){
    $('settingsForm').addEventListener(event,stopPlanReview,{signal:events.signal,passive:true});
  }
  const start=performance.now();
  function scroll(now){
    const elapsed=now-start;
    const t=netReducedMotion.matches?1:Math.min(1,Math.max(0,(elapsed-260)/(duration-600)));
    body.scrollTop=distance*t*t*(3-2*t);
    if(elapsed<duration)frame=requestAnimationFrame(scroll);
    else stopPlanReview();
  }
  frame=requestAnimationFrame(scroll);
}
function clearPlans(){
  lastNetTest=null;
  $('netPlans').replaceChildren();$('netStats').replaceChildren();
}
function netState(busy,text,error=false,measuring=false){
  netBusy=busy;
  for(const key of [...netFields,'netMeasure','netReset'])$(key).disabled=busy;
  for(const b of $('netPlans').querySelectorAll('button'))b.disabled=busy;
  $('netCancel').hidden=!measuring;
  $('netMeasure').setAttribute('aria-busy',String(measuring));
  $('netMeasure').querySelector('span').textContent=measuring?'测速中':netMeasured?'重新估算':'开始测速';
  $('netStatus').classList.toggle('error',error);$('netStatus').textContent=text;
}
async function saveNetworkPlan(index,button){
  if(netBusy)return;
  const reset=index===undefined;
  const before=planFields(watchConfig,settings);
  stopPlanEffects();
  netState(true,'正在保存…');
  try{
    const result=await api.network(reset?{op:'reset'}:{op:'apply',token:lastNetTest.token,index});
    watchConfig=result.watch;settings=result.settings;
    fillGeneralSettings();
    $('max').value=watchConfig.network?.scanLimit||120;
    $('quality').value=reset?'auto':watchConfig.quality;
    $('roomFullscreen').checked=watchConfig.roomFullscreen;
    syncQuickOpen();theater.resize();
    for(const p of pages.values())p.flow.setMagnetLabel(magnetLabels[settings.magnetAction]);
    if(reset){
      pendingPlanChanges=[];netAdvice=null;
      clearPlans();delete $('networkPanel').dataset.initialized;$('networkPanel').scrollTop=0;
    }else{
      const after=planFields(watchConfig,settings);
      pendingPlanChanges=Object.keys(before).filter(id=>before[id]!==after[id]);
    }
    showNetworkConfig();
    netState(false,reset?'已恢复资源相关的默认设置，个人偏好已保留。':'已应用「'+watchConfig.network.name+'」。'
      +(pendingPlanChanges.length?'点「常规」查看改动。':'')+'新检索和新播放将使用这套设置，当前窗口不会被关闭。');
    if(!reset){
      flyPlanToGeneral(button);
      if(view==='settings'&&!$('settingsForm').hidden)reviewPlanChanges();
    }
  }catch(e){netState(false,errorText(e),true);}
}
function showPlans(report){
  const s=report.stats;
  netAdvice=report.limits?{limits:report.limits,full:s.bandwidth===100&&s.cpu===100}:null;
  for(const [key,value] of [['输入下载',netSpeed(s.down*1000)],['输入上传',netSpeed(s.up*1000)],['往返延迟',s.latency+' ms'],['CPU 使用率',s.busy+'%']]){
    const stat=node('div','net-stat');stat.append(node('small','hint',key),node('strong','',value));$('netStats').append(stat);
  }
  const flag=value=>value?'开':'关';
  function addRows(parent,fields){
    for(const [key,value] of fields){
      const row=node('div','net-row');row.append(node('span','hint',key),node('b','',value));parent.append(row);
    }
  }
  report.plans.forEach((plan,index)=>{
    const {quality,pageBatch,limit,network:n,preferences:p}=plan;
    const el=node('article','net-plan'),head=node('header','net-row');
    head.append(node('h3','',n.name),node('small','',['流畅优先','推荐','可略超上限','忽略上限'][index]));
    if(index===1)el.classList.add('recommended');
    const key=node('div','net-quality');
    key.append(node('strong','',quality+'p'),node('span','hint','最多 '+limit+' 路'));
    el.append(head,key);
    addRows(el,[['放大目标',plan.focusQuality+'p'],['每批检索',pageBatch+' 页 / '+n.scanLimit+' 条'],['采集间隔',n.pageInterval+' 秒'],['并行站点',n.workers+' 个']]);
    const apply=btn('一键使用',()=>saveNetworkPlan(index,apply),'outline');
    apply.setAttribute('aria-label','应用'+n.name+'方案');
    const more=node('details');
    const summary=node('summary','','更多设置');
    // Open corresponding rows together for side-by-side comparison.
    summary.onclick=e=>{
      e.preventDefault();
      const open=!more.open;
      for(const details of $('netPlans').querySelectorAll('details'))details.open=open;
    };
    more.append(summary);
    addRows(more,[['带宽 / CPU',n.targetBandwidth+'% / '+n.targetCpu+'%'],['下行',netSpeed(n.downloadKbps)],['上行',netSpeed(n.uploadKbps)],
      ['查找与换源',plan.sourceAttempts+' 次'],['搜相似',p.similarLimit+' 条'],['演示窗口',plan.startCount+' 路'],
      ['截图保留',plan.wallLimit+' 张'],['截图间隔',plan.wallMinSeconds+'–'+plan.wallMaxSeconds+' 秒'],['定时跳转',plan.jumpMinutes+' 分 / '+plan.jumpPercent+'%']]);
    more.append(node('small','hint','以下保留原选择'));
    addRows(more,[['磁链',magnetLabels[p.magnetAction]],['一键弹出',plan.quickOpen?'当前可见，再点下一批':'关'],
      ['剧场预演',flag(plan.showGuide)],['沉浸预演',flag(plan.roomGuide)],['沉浸全屏',flag(plan.roomFullscreen)],
      ['随机起播',flag(plan.randomStart)],['定时跳转',flag(plan.jumpEnabled)],['随机截图',flag(plan.wallRandom)]]);
    el.append(apply,more);
    if(n.downloadKbps<report.minimumKbps){
      el.append(node('small','net-shortfall','带宽不足，360p 也可能缓冲'));
    }
    $('netPlans').append(el);
  });
}
for(const key of netFields)$(key).oninput=()=>{displayBudgets();clearPlans();netState(false,'调整后请重新估算。');};
$('netMeasure').onclick=async()=>{
  if(netBusy)return;
  const seq=++netSequence;
  clearPlans();netState(true,'正在估算…',false,true);
  try{
    const result=await api.network({op:'measure',down:$('localDown').valueAsNumber,up:$('localUp').valueAsNumber,bandwidth:$('netBandwidth').valueAsNumber,cpu:$('netCpu').valueAsNumber});
    if(seq!==netSequence)return;
    showPlans(result);lastNetTest=result;showNetworkConfig();
    netMeasured=true;networkFlag('measured',true);showNetworkHint();
    netState(false,'估算完成。极致速度优先用 360p，音画平衡按预设上限分配。画质优先最多增加 10 个百分点，极致画质按实测资源分配。');
    if(view==='settings'&&!$('networkPanel').hidden){
      if(netAdvice)$('networkPanel').scrollTop=0;
      else $('netPlans').scrollIntoView({block:'nearest'});
    }
  }catch(e){if(seq===netSequence)netState(false,errorText(e),true);}
};
$('netReset').onclick=()=>saveNetworkPlan();
$('netCancel').onclick=async()=>{
  ++netSequence;
  try{await api.network({op:'cancel'});netState(false,'已取消测速。');}
  catch(e){netState(false,errorText(e),true);}
};
function resetSecurity(){
  $('securityForm').reset();$('securityError').textContent='';
  $('unlockHours').value=protection.hours;
}
function renderProtection(value){
  if(value.locked)window.apiToolsUI?.lock();
  protection=value;
  const {enabled,locked,hours,expiresAt,persistent}=value;
  $('showFavorites').querySelector('i').replaceChildren(icon(locked?'lock':'star'));
  $('showFavorites').title=locked?'输入密码以解锁个人影片库':'个人影片库';
  $('securityState').textContent=locked?'个人影片库已锁定':enabled?'个人影片库已解锁':'尚未开启密码保护';
  $('securityDetail').textContent=locked?'输入密码后保持解锁 '+hours+' 小时。':
    enabled?'解锁至 '+dateLabel(expiresAt)+(persistent?' · 重启后仍有效':' · 仅本次运行有效'):'开启后，查看或更改收藏需要先解锁。';
  $('lockNow').hidden=locked||!enabled;
  $('oldLine').hidden=!enabled;
  $('oldPassword').required=enabled&&!locked;
  $('newPassword').required=$('repeatPassword').required=!enabled;
  $('newPassword').placeholder=enabled?'只改时长时留空':'8 至 128 个字符';
  $('disableLock').hidden=locked||!enabled;
  $('securityFields').hidden=locked;
  $('saveProtection').textContent=locked?'解锁后管理':enabled?'保存并锁定':'启用密码保护';
  resetSecurity();
}
function libraryLocked(state){
  storeUi.clearLibrary();
  localLibraryUi.clear();
  if(view==='localLibrary'||(view==='browser'&&browserUrl.startsWith('file:')))returnToSearch();
  if(currentId==='favorites'&&view==='media')returnToSearch();
  closePage('favorites');
  showFavoriteCount(0);
  for(const page of pages.values())page.flow.setFavorites([]);
  renderProtection(state);
}
function showSecurityError(message){
  const field=$('securityError');
  field.textContent=message;
  field.scrollIntoView({block:'nearest'});
}
async function lockLibrary(){
  try{await api.lock();toast('个人影片库已锁定');}
  catch(e){showSecurityError(errorText(e));toast(e);}
}
$('lockNow').onclick=lockLibrary;
async function ensureUnlocked(){
  const state=await api.protection();
  if(!state.locked)return true;
  if(promptOpen)return promptOpen;
  const dialog=$('unlockDialog');
  $('unlockMessage').textContent='本次解锁有效期为 '+state.hours+' 小时。可随时在设置中锁定。';
  $('unlockError').textContent='';dialog.returnValue='';
  promptOpen=new Promise(resolve=>{
    dialog.onclose=()=>{
      $('unlockForm').reset();promptOpen=null;resizeBrowser();
      resolve(dialog.returnValue==='ok');
    };
  });
  dialog.showModal();resizeBrowser();$('unlockPassword').focus();
  return promptOpen;
}
$('unlockForm').onsubmit=async e=>{
  e.preventDefault();
  if($('unlockSubmit').disabled)return;
  const dialog=$('unlockDialog'),cancel=dialog.querySelector('[data-close]');
  $('unlockSubmit').disabled=cancel.disabled=true;
  dialog.oncancel=e=>e.preventDefault();
  $('unlockError').textContent='正在验证…';
  try{
    const result=await api.unlock($('unlockPassword').value);
    renderProtection(result);dialog.close('ok');
  }catch(err){
    $('unlockError').textContent=errorText(err);
    $('unlockPassword').value='';$('unlockPassword').focus();
  }finally{$('unlockSubmit').disabled=cancel.disabled=false;dialog.oncancel=null;}
};
async function changeProtection(action){
  if(protection.locked)return ensureUnlocked();
  const password=$('newPassword').value;
  if(action!=='disable'&&password!==$('repeatPassword').value){
    showSecurityError('两次输入的密码不一致');return;
  }
  if(action==='disable'&&!confirm('停用后会在本机恢复明文收藏文件和可直接打开的 HTML。确认停用？'))return;
  $('securityError').textContent='正在保存…';
  const controls=[...$('securityForm').querySelectorAll('input,button')];
  controls.forEach(c=>c.disabled=true);
  try{
    renderProtection(await api.protect({action,oldPassword:$('oldPassword').value,
      newPassword:password,hours:Number($('unlockHours').value)}));
  }catch(e){showSecurityError(errorText(e));}
  finally{controls.forEach(c=>c.disabled=false);}
}
$('securityForm').onsubmit=e=>{
  e.preventDefault();changeProtection(protection.enabled?'modify':'enable');
};
$('disableLock').onclick=()=>{
  if($('oldPassword').reportValidity())changeProtection('disable');
};

