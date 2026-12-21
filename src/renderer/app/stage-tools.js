'use strict';
// Only a pending request from the main process can change an admission decision.
const quickCapacity=(()=>{
  const d=node('dialog','stage-capacity');
  d.id='quickCapacity';
  d.setAttribute('aria-labelledby','capacityTitle');
  d.setAttribute('aria-describedby','capacityDetail');
  const head=node('div','capacity-head');
  const mark=node('span','capacity-mark');
  mark.append(icon('pip'));
  const dismiss=btn('',()=>finish(false),'capacity-x','close');
  dismiss.setAttribute('aria-label','取消并关闭');
  head.append(mark,node('strong','','光影剧场'),node('span','','一键弹出'),dismiss);
  const title=node('h2','','继续打开更多视频？');
  title.id='capacityTitle';
  const stats=node('div','capacity-stats');
  const live=node('b'),limit=node('b');
  const row=(label,num)=>{
    const group=node('div');
    group.append(node('span','',label),num,node('small','','路'));
    return group;
  };
  stats.append(row('已打开',live),row('建议上限',limit));
  const detail=node('p');
  detail.id='capacityDetail';
  const foot=node('div','capacity-foot'),again=node('label'),check=node('input');
  check.type='checkbox';check.id='capacitySkip';
  again.append(check,'下次不再提醒');
  const cancel=btn('取消',()=>finish(false),'capacity-back');
  const accept=btn('继续弹出',()=>finish(true),'capacity-accept','plus');
  foot.append(again,cancel,accept);
  d.append(head,title,stats,detail,foot);
  document.body.append(d);
  let token;
  function finish(yes){
    if(!token)return;
    const id=token;token=null;
    d.close();
    api.quickDecision({id,allow:yes,skip:yes&&check.checked}).catch(toast);
  }
  d.addEventListener('cancel',e=>{e.preventDefault();finish(false);});
  d.addEventListener('close',()=>{if(!d.open&&token)finish(false);});
  return ({id,limit:cap,count,dismiss:hide})=>{
    if(hide){if(id===token){token=null;d.close();}return;}
    if(token)finish(false);
    token=id;
    live.textContent=count;limit.textContent=cap;check.checked=false;
    detail.textContent='现有小窗会保留。超过建议上限后，带宽和 CPU 占用会增加，视频可能卡顿。';
    try{d.showModal();cancel.focus({preventScroll:true});}catch{finish(false);}
  };
})();

function sourceRequirement(s){
  const has=code=>s.warnings.some(w=>w.code===code);
  const text=[s.lastError,s.message,...s.warnings.map(w=>w.detail)].filter(Boolean).join(' ');
  if(s.ageOrigin||/年龄声明|年龄验证/.test(text))return '请确认年龄';
  if(has('WARN-LOGIN')||s.loginSiteId||s.loginRequired)return s.confirmedLogin?'请核对原站登录状态':'请登录原站';
  if(has('WARN-HTTP-403'))return '请检查访问权限';
  if(has('WARN-VERIFY')||/验证码|安全验证|人机验证/.test(text))return '请完成原站验证';
  if(has('WARN-ACTION'))return '请在原站确认选项';
  return '请在原站完成操作';
}

