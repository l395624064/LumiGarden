'use strict';
const presets=[
  ['自动识别', '', siteRules.standard.join(' '),1000],
  ['影视卡片', '/search/{q}', 'cards links hidden lazy clean',1400],
  ['博客 / 文章', '/?s={q}', 'cards rows links hidden lazy clean',700],
  ['表格 / 论坛', '', 'rows links hidden clean',1200],
  ['动态页面深度扫描', '', 'cards rows links hidden lazy deep clean',2800],
  ['PeerTube 本站视频','/api/v1/search/videos?search={q}&count=12&searchTarget=local&isLocal=true&nsfw=false','peertube',0],
  ['在线观看 · 视频与播放页','','cards online links hidden lazy clean',800],
  ['官方视频 · 站内搜索','','official cards lazy clean',1500],
];
let editing=-1;
let builtIns=[],exampleTerms={};
function hostKey(address){
  if(!URL.canParse(address))return '';
  const host=new URL(address).hostname.replace(/^www\./,'');
  for(const site of builtIns){
    if(site.profiles.some(p=>p.search&&URL.canParse(p.search,site.url)&&
        new URL(p.search,site.url).hostname.replace(/^www\./,'')===host))return new URL(site.url).hostname.replace(/^www\./,'');
  }
  return host;
}
function setupSitePresets(defaults,samples){
  builtIns=defaults;exampleTerms=samples;
  const select=$('sitePresets');
  select.hidden=!builtIns.length;
  builtIns.forEach((site,i)=>select.add(new Option(site.name,i)));
  select.onchange=()=>{
    if(select.value==='')return;
    openSitePreset(builtIns[Number(select.value)]);
    select.value='';
  };
}
function openSitePreset(site){
  const host=hostKey(site.url);
  const existing=sites.findIndex(s=>hostKey(s.url)===host);
  if(privacyHidden&&sites[existing]?.private)return toast('隐藏私人内容时无法编辑此配置。');
  const preset=builtIns.find(s=>hostKey(s.url)===host);
  if(existing<0)return editSite(-1,preset||site);
  editSite(existing);
  if(preset && !sites[existing].profiles.some(p=>p.name===preset.profiles[0].name||
      preset.profiles[0].templates.includes('official')&&(!p.search||p.search===preset.profiles[0].search))){
    $('siteAdvanced').open=true;
    addProfile(preset.profiles[0]);
    $('editorError').textContent='已在原方案后追加内置方案，保存后生效。';
    $('profiles').lastChild.scrollIntoView({block:'nearest'});
  }
}
function installedPackages(result,showReport=false){
  if(result.results?.some(r=>r.type==='sites'&&r.status==='installed'))$('siteGroupFilter').value='';
  sites=result.sites;renderSites();
  room.setScenes(result.scenes,result.sceneArt);
  skinUi.update(result);
  extensionUi.update(result.extensions);
  if(showReport)extensionUi.report(result.results);
}
async function importPackages(files){
  const result=await (files?api.dropPackages(files):api.packages());
  if(result)await exchange.unlockOrReview(result);
}
$('backupSites').onclick=async()=>{
  await exchange.exportDialog('sites');
};
$('importSites').onclick=async()=>{
  let result;
  try{result=await api.importSites();}catch(e){faultReports.problem(errorText(e),'LG-ZIP-001');return;}
  if(!result)return;
  if(result.token||result.unlock){await exchange.unlockOrReview(result);return;}
  if(result.added)$('siteGroupFilter').value='';
  sites=result.sites;renderSites();
  toast('新增 '+result.added+' 个网站、'+result.profiles+' 套方案，跳过 '+result.skipped+' 套重复配置'+
    (result.loginUrls?'，补充 '+result.loginUrls+' 个登录地址':''));
};
async function storeSites(next){
  sites=await api.saveSites(next);renderSites();
  window.refreshPrivacy?.();
}

const loginStates={
  unknown:['待验证','暂无可靠的登录标志，可手动检查或在原站确认'],
  guest:['未登录','网站当前显示登录入口'],
  confirmed:['已登录','网站显示已登录，会员权限以网站为准'],
  expired:['已过期','之前验证过的登录已失效，请重新登录'],
  error:['检查异常','页面不可用或要求安全验证，请在原站确认'],
  checking:['检查中','正在向网站确认登录状态'],
  open:['登录中','请在网站窗口完成登录']
};
const loginCache=new Map(),loginChecks=new Set(),loginActions=new Set();
function loginOrigin(address){
  if(!URL.canParse(address))return '';
  const u=new URL(address);
  if(!/^https?:$/.test(u.protocol)||u.username||u.password)return '';
  if(u.protocol==='http:'&&!['localhost','127.0.0.1','[::1]'].includes(u.hostname))u.protocol='https:';
  return u.origin;
}
function paintLoginState(el,origin){
  const {state='unknown',checkedAt}=loginCache.get(origin)||{};
  const [label,hint]=loginStates[state];
  el.dataset.loginOrigin=origin;
  el.dataset.state=state;
  el.textContent=label;
  el.disabled=!origin||state==='checking'||state==='open';
  el.title=hint+(checkedAt?' · '+new Date(checkedAt).toLocaleString():'')+(el.disabled?'':' · 点击联网验证');
  el.setAttribute('aria-label',label+(el.disabled?'':'，刷新登录状态'));
}
function loginStateButton(){
  const state=node('button','site-login-state');
  state.type='button';
  state.setAttribute('aria-live','polite');
  state.onclick=()=>checkSiteLogin(state.dataset.loginOrigin,true);
  return state;
}
function updateSiteLogin(data){
  if(Array.isArray(data))return data.forEach(updateSiteLogin);
  const origin=loginOrigin(data?.url);
  if(!origin||!Object.hasOwn(loginStates,data.state))return;
  loginCache.set(origin,{state:data.state,checkedAt:data.checkedAt});
  for(const el of document.querySelectorAll('.site-login-state')){
    if(el.dataset.loginOrigin===origin)paintLoginState(el,origin);
  }
}
// Only visible rows ask for status. Reordering, toggling and opening the
// editor share a single request per origin. A later login event always wins.
async function checkSiteLogin(origin,manual=false){
  const before=loginCache.get(origin);
  const restricted=()=>sites.some(s=>s.private&&loginOrigin(s.url)===origin)||
    $('editor').open&&$('sitePrivate').getAttribute('aria-pressed')==='true'&&loginOrigin($('siteUrl').value)===origin;
  if((privacyHidden||!manual)&&restricted())return;
  if(!origin||loginChecks.has(origin)||loginActions.has(origin)||(!manual&&before?.checkedAt&&Date.now()-before.checkedAt<90000))return;
  loginChecks.add(origin);
  if(manual)updateSiteLogin({url:origin,state:'checking'});
  try{
    const result=await api.siteLogin({op:manual?'refresh':'status',url:origin+'/'});
    if(privacyHidden&&restricted())return;
    const current=loginCache.get(origin);
    if(!loginActions.has(origin)&&(current===before||current?.state==='checking'))updateSiteLogin({...result,url:origin});
    if(manual&&!loginActions.has(origin)){
      const message=new URL(origin).hostname+' · '+loginStates[result.state][0];
      if($('editor').open&&$('siteLoginState').dataset.loginOrigin===origin)
        loginNotice(message+' · '+loginStates[result.state][1],result.state==='error');
      else toast(message);
    }
  }catch{
    if(!loginActions.has(origin))updateSiteLogin({url:origin,state:'error'});
    if(manual)toast('暂时无法检查登录状态，请稍后重试');
  }
  finally{loginChecks.delete(origin);}
}
const visibleLogins=new IntersectionObserver(entries=>{
  for(const e of entries)if(e.isIntersecting&&e.target.isConnected)checkSiteLogin(e.target.dataset.loginOrigin);
},{root:$('sites')});

const loginHelp='留空自动识别。仅填写同站登录页地址，请勿粘贴密码、验证码或令牌。';
function loginNotice(text=loginHelp,error=false){
  const notice=$('siteLoginNotice');
  notice.textContent=text;notice.classList.toggle('error',error);
}
async function manageSiteLogin(site,op,button){
  const origin=loginOrigin(site.url);
  if(!origin||loginActions.has(origin))return;
  const domain=new URL(origin).hostname;
  if(op==='clear'&&!confirm('清除 '+domain+' 在本机保存的登录数据？\n\n同一主域下的其他网站可能也需要重新登录。其他独立网站的登录数据会保留。\n\n不会删除搜索历史或个人收藏，也不会取消会员。'))return;
  const editingHere=()=>button.closest('#editor')?.open&&$('siteLoginState').dataset.loginOrigin===origin;
  const before=loginCache.get(origin);
  button.disabled=true;loginActions.add(origin);
  if(editingHere())loginNotice();
  try{
    const result=await api.siteLogin({op,url:site.url,name:site.name,...(op==='open'&&{loginUrl:site.loginUrl||''})});
    if(loginCache.get(origin)===before)updateSiteLogin({...result,url:origin});
    if(op==='clear'&&editingHere())loginNotice('已清除此站在本机保存的登录数据。');
  }catch(e){
    if(editingHere())loginNotice(errorText(e),true);
    else toast(e);
  }finally{
    loginActions.delete(origin);
    button.disabled=!!button.closest('#editor')&&!loginOrigin($('siteUrl').value);
  }
}
let loginCheckTimer;
function refreshLoginEditor(delay=0){
  clearTimeout(loginCheckTimer);
  const origin=loginOrigin($('siteUrl').value);
  const state=$('siteLoginState');
  paintLoginState(state,origin);
  state.hidden=!origin;
  $('siteLoginOpen').disabled=$('siteLoginClear').disabled=!origin;
  loginNotice();
  if(origin)loginCheckTimer=setTimeout(()=>checkSiteLogin(origin),delay);
}
function paintPrivateSite(button,marked){
  button.setAttribute('aria-pressed',String(marked===true));
  button.title=marked?'已标记为私人网站，点击取消':'标记为私人网站';
}
function setupLoginEditor(){
  const privacy=btn('私人网站',()=>{
    paintPrivateSite(privacy,privacy.getAttribute('aria-pressed')!=='true');
    refreshLoginEditor();
  },'site-private','lock');
  privacy.id='sitePrivate';
  $('editTitle').after(privacy);
  const panel=node('div','site-login-panel');
  const label=node('label','','登录地址（选填）');label.htmlFor='siteLoginUrl';
  const heading=node('div','site-login-heading'),state=loginStateButton();
  state.id='siteLoginState';
  heading.append(label,state);
  const controls=node('div','site-login-controls');
  const address=node('input');address.id='siteLoginUrl';address.type='text';address.inputMode='url';
  address.placeholder='/login 或同站完整登录地址';address.autocomplete='off';address.spellcheck=false;
  address.setAttribute('aria-describedby','siteLoginNotice');
  address.oninput=()=>loginNotice();
  const run=(op,button)=>manageSiteLogin({
    url:$('siteUrl').value.trim(),name:siteLabel(),loginUrl:address.value.trim()
  },op,button);
  const open=btn('登录',()=>run('open',open),'site-login-open');open.id='siteLoginOpen';
  const clear=btn('清除登录',()=>run('clear',clear),'danger');clear.id='siteLoginClear';
  controls.append(address,open,clear);
  const notice=node('div','site-login-notice');notice.id='siteLoginNotice';notice.setAttribute('role','status');
  panel.append(heading,controls,notice);
  const url=$('siteUrl'),name=$('siteName'),pair=url.closest('.pair');
  pair.classList.add('site-address');
  pair.prepend(url.parentElement);
  url.placeholder='粘贴网站首页或站内搜索页网址';
  url.inputMode='url';
  name.required=false;
  name.placeholder='留空时使用网站域名';
  name.parentElement.firstChild.textContent='网站名称（选填）';
  const mode=node('div','site-mode');
  mode.id='siteMode';
  const details=node('details','site-advanced');
  details.id='siteAdvanced';
  const summary=node('summary','','高级设置');
  summary.append(node('span','','分组、登录与采集规则'));
  pair.after(mode,details);
  details.append(summary,$('siteGroup').parentElement,panel,$('addProfile').parentElement,$('profiles'));
  $('siteForm').addEventListener('invalid',event=>{
    for(let el=event.target;el&&el!==details.parentElement;el=el.parentElement)
      if(el.tagName==='DETAILS')el.open=true;
  },true);
  function normalizeAddress(){
    const raw=url.value.trim();
    if(!raw)return;
    const address=/^[^\s/?#:@]+(?:\.[^\s/?#:@]+)+(?::\d+)?(?:[/?#]|$)/.test(raw)?'https://'+raw:raw;
    if(!URL.canParse(address))return;
    const parsed=new URL(address);
    if(!/^https?:$/.test(parsed.protocol)||parsed.username||parsed.password)return;
    if(url.value!==address){
      url.value=address;
      refreshLoginEditor(400);
    }
    name.placeholder=parsed.hostname.replace(/^www\./,'');
  }
  url.addEventListener('change',normalizeAddress);
  url.addEventListener('keydown',event=>{if(event.key==='Enter')normalizeAddress();});
  url.addEventListener('input',()=>{
    name.placeholder='留空时使用网站域名';
    const value=url.value.trim();
    if(URL.canParse(value))name.placeholder=new URL(value).hostname.replace(/^www\./,'')||name.placeholder;
  });
  $('profiles').addEventListener('change',updateSiteMode);
  $('siteUrl').addEventListener('input',()=>refreshLoginEditor(400));
}
setupLoginEditor();
function siteLabel(){
  const url=$('siteUrl').value.trim();
  return $('siteName').value.trim()||(URL.canParse(url)?new URL(url).hostname.replace(/^www\./,''):'');
}
function updateSiteMode(){
  const mode=$('siteMode'),boxes=[...$('profiles').children];
  const active=boxes.filter(box=>box.valueOfProfile().enabled);
  const single=active.length===1?active[0]:null;
  const auto=active.filter(box=>box.usesAutomatic()).length;
  const title=!active.length?'未启用采集方案':auto===active.length?'自动识别':auto?'已启用 '+active.length+' 套方案':
    active.some(box=>box.canAutomate())?'保留自定义规则':'使用专用接口';
  const info=!active.length?'请在高级设置中启用采集方案。':auto===active.length?
    '优先使用站内搜索，自动识别卡片、文字列表、封面和播放页。详情缺少资源时再深入检查。':
    auto?'仅自动方案补全规则，其余方案按原设置执行。':
    active.some(box=>box.canAutomate())?'沿用已保存的设置。开启自动补全可扩大搜索范围，关闭后恢复原规则。':'由已配置的接口提供搜索结果。';
  const heading=node('div','site-mode-heading');
  heading.append(node('strong','',title));
  mode.replaceChildren(heading,node('span','',info));
  for(const box of boxes)box.showRules(box===single?heading:null);
}
function currentGroup(){
  const value=$('siteGroupFilter').value;
  return value.startsWith('g:')?value.slice(2):null;
}
function groupMembers(){
  const group=currentGroup();
  return sites.filter(s=>(!privacyHidden||!s.private)&&(group===null||group===(s.group||'')));
}
function renderGroups(){
  const select=$('siteGroupFilter'),old=select.value;
  const groups=[...new Set(visibleSites().map(s=>s.group).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh'));
  select.replaceChildren(new Option('所有分组',''),new Option('未分组','g:'),...groups.map(g=>new Option(g,'g:'+g)));
  if([...select.options].some(opt=>opt.value===old))select.value=old;
  $('siteGroups').replaceChildren(...groups.map(g=>new Option(g,g)));
  const members=groupMembers(),count=members.filter(s=>s.enabled).length;
  $('groupCounts').textContent='已选 '+count+' / '+members.length;
  $('enableGroup').disabled=count===members.length;
  $('disableGroup').disabled=$('moveGroup').disabled=!count;
  return new Set(members);
}
$('siteGroupFilter').onchange=()=>{ $('moveGroupName').value='';renderSites(); };
async function batchGroup(enabled){
  const members=new Set(groupMembers().filter(s=>enabled!==undefined||s.enabled));
  if(!members.size)return;
  const group=$('moveGroupName').value.trim().replace(/\s+/g,' ');
  if(enabled===undefined&&!group&&!confirm('将已勾选的 '+members.size+' 个网站移回未分组？'))return;
  const scroll=$('sites').scrollTop;
  try{
    await storeSites(sites.map(s=>members.has(s)?{...s,...(enabled===undefined?{group}:{enabled})}:s));
    if(enabled===undefined){
      $('moveGroupName').value='';
      $('siteGroupFilter').value='g:'+group;renderSites();
    }else $('sites').scrollTop=scroll;
  }catch(e){toast(e);}
}
$('enableGroup').onclick=()=>batchGroup(true);
$('disableGroup').onclick=()=>batchGroup(false);
$('moveGroup').onclick=()=>batchGroup();
function jumpToSite(id,draft){
  const index=sites.findIndex(s=>s.id===id);
  if(index<0&&!draft)return toast('网站已移除，请刷新搜索结果');
  if(privacyHidden&&(sites[index]?.private||draft?.private))return toast('私人网站已隐藏');
  $('siteGroupFilter').value='';select('sites');renderSites();
  [...$('siteList').children].find(row=>row.dataset.siteId===id)?.scrollIntoView({block:'center'});
  editSite(index,draft);
}
function renderSites(){
  renderSources();
  visibleLogins.disconnect();
  if(privacyHidden&&$('editor').open&&sites[editing]?.private)$('editor').close();
  const list=$('siteList');list.replaceChildren();
  const members=renderGroups();
  // Market badges track all visible sites, independently of the current group.
  const available=[...sites.keys()].filter(i=>!privacyHidden||!sites[i].private);
  const visible=storeUi.ordered('sites',available,i=>sites[i].id).filter(i=>members.has(sites[i]));
  if(!visible.length)list.append(node('p','hint',currentGroup()===null?'填写网站地址即可开始搜索。':'本组暂无网站。'));
  for(const [position,index] of visible.entries()){
    const site=sites[index];
    const row=node('div','site'),info=node('div','site-info');
    row.dataset.siteId=site.id;
    storeUi.mark(row,'sites',site.id);
    const labels=site.profiles.filter(p=>p.enabled).map(p=>p.name);
    const heading=node('div','site-login-heading'),state=loginStateButton();
    paintLoginState(state,loginOrigin(site.url));
    const title=node('strong','',site.name);title.title=site.name;
    heading.append(title,state);
    if(site.group){
      const label=node('span','site-group-label',site.group);label.title=site.group;
      heading.append(label);
    }
    const address=node('div','hint',site.url),plans=node('small','',labels.join(' · ')||'暂无启用的方案');
    address.title=site.url;plans.title=plans.textContent;
    info.append(heading,address,plans);
    if(site.missingAdapter){
      const repair=btn(window.LGOfficial?'补齐适配':'导入适配',async()=>{
        if(!window.LGOfficial)return importPackages();
        select('store');await storeUi.repairSite(site.missingAdapter);
      },'outline','down');
      repair.title='当前使用通用规则。补齐适配将保留原站配置与启用状态。';
      repair.setAttribute('aria-label',site.name+' · '+repair.textContent);
      const prompt=node('div','row');prompt.append(node('small','','缺少站点适配'),repair);info.append(prompt);
    }
    const buttons=[-1,1].map(delta=>{
      const target=visible[position+delta];
      const b=btn('',async()=>{
        // Sort in the same order the user sees, leaving hidden private slots untouched.
        const next=sites.slice(),order=visible.slice();
        order[position]=target;order[position+delta]=index;
        // A filtered group occupies only its original positions in the full library.
        available.filter(slot=>members.has(sites[slot])).forEach((slot,i)=>{next[slot]=sites[order[i]];});
        await storeSites(next);
      },'',delta===1?'down':'up');
      b.disabled=target===undefined;b.title=delta===1?'下移':'上移';return b;
    });
    const toggle=node('input');toggle.type='checkbox';toggle.checked=site.enabled;toggle.title='参与搜索';
    toggle.setAttribute('aria-label',site.name+'参与搜索');
    toggle.onchange=()=>storeSites(sites.map(s=>s===site?{...s,enabled:toggle.checked}:s));
    const actions=node('div','site-actions');
    const privacy=btn('',async()=>{
      privacy.disabled=true;
      try{
        await storeSites(sites.map(s=>s===site?{...s,private:!s.private}:s));
        if(privacyHidden&&!site.private)toast('已标记为私人网站并隐藏。');
      }catch(e){toast(e);}
      finally{privacy.disabled=false;}
    },'site-private','lock');
    paintPrivateSite(privacy,site.private);
    privacy.setAttribute('aria-label','私人网站 · '+site.name);
    const login=btn('登录',()=>manageSiteLogin(site,'open',login),'site-login-open');
    login.title='打开「'+site.name+'」的登录窗口';
    actions.append(...buttons,privacy,login,btn('浏览',()=>openUrl(site.url)),btn('编辑',()=>editSite(index),'outline'),
      btn('删除',()=>{if(confirm('从个人网站库删除「'+site.name+'」及所有方案？'))storeSites(sites.filter(s=>s!==site));},'danger'));
    row.append(toggle,node('span','initial',site.name[0]),info,actions);
    list.append(row);
    if(!site.private)visibleLogins.observe(state);
  }
}
function inputBox(parent,label,value='',placeholder='',type='text'){
  const l=node('label','',label),i=node('input');i.type=type;i.value=value;i.placeholder=placeholder;
  l.append(i);parent.append(l);return i;
}
function checkBox(parent,label,on,description){
  const l=node('label','check',label),i=node('input');i.type='checkbox';i.checked=!!on;l.prepend(i);l.title=description||'';parent.append(l);return i;
}
function addProfile(p={},site=sites[editing]||{}){
  const box=node('div','profile'),row=node('div','row');
  const enabled=checkBox(row,'启用',p.enabled!==false);
  const title=node('input');title.type='text';title.value=p.name||'自动识别';title.placeholder='方案名称';title.required=true;
  const preset=node('select');preset.title='应用预设模板';preset.add(new Option('套用预设…',''));
  presets.forEach(([name],i)=>preset.add(new Option(name,i)));
  row.append(title,preset,btn('移除',()=>{
    if($('profiles').childElementCount===1){$('editorError').textContent='每个网站需保留至少一套采集方案';return;}
    box.remove();updateSiteMode();
  },'danger'));
  box.append(row);
  const ruleSlot=node('div','profile-mode'),picksArea=node('div','manual-rules');
  box.append(ruleSlot,picksArea);
  const auto=checkBox(ruleSlot,'自动补全',false,'按网页内容补全搜索和解析规则，关闭可手动设置');
  const autoLabel=auto.parentElement;
  const toggles={},selected=new Set(p.templates||siteRules.standard);
  for(const group of new Set(templates.map(t=>t.group))){
    const picks=node('div','picks');picks.append(node('span','',group));
    for(const t of templates.filter(t=>t.group===group)){
      toggles[t.id]=checkBox(picks,t.label,selected.has(t.id),t.description);
    }
    picksArea.append(picks);
  }
  const more=node('details');more.append(node('summary','','高级规则与页面选择器'));
  const searchUrl=inputBox(more,'搜索地址 · 留空自动识别平台或站内搜索框',p.search,'例如 /search?q={q} ，{q} 代表搜索词');
  const recent=inputBox(more,'随心看 · 最近更新列表',p.recent,'例如 /latest，留空读取首页，接口方案自动获取');
  const kw=node('div','pair');
  const inc=inputBox(kw,'命中任一关键词',(p.include||[]).join(', '),'多个词用逗号分隔');
  const exc=inputBox(kw,'排除任一关键词',(p.exclude||[]).join(', '),'例如 sample, trailer');
  more.append(kw);
  const wait=inputBox(more,'页面载入后等待（毫秒）',p.wait??1000,'','number');wait.min=0;wait.max=15000;
  const selDiv=node('div','pair');more.append(selDiv);
  const selectors={};
  for(const [key,name] of Object.entries({card:'列表卡片',link:'详情入口',title:'作品标题',image:'图片',next:'下一页',magnet:'磁力范围'}))
    selectors[key]=inputBox(selDiv,name,p.selectors?.[key],'CSS 选择器，留空自动识别');
  box.append(more);
  preset.onchange=()=>{
    if(!preset.value)return;
    const [label,url,flags,ms]=presets[preset.value];
    title.value=label;searchUrl.value=url;wait.value=ms;
    for(const [id,i] of Object.entries(toggles))i.checked=flags.split(' ').includes(id);
    auto.checked=preset.value==='0'||flags.split(' ').includes('official');
    preset.value='';
  };
  const id=p.id||crypto.randomUUID();
  const rawProfile=()=>({
    id,name:title.value.trim(),enabled:enabled.checked,search:searchUrl.value.trim(),recent:recent.value.trim(),
    include:inc.value.split(/[,，]/).filter(Boolean),exclude:exc.value.split(/[,，]/).filter(Boolean),wait:Number(wait.value),
    templates:Object.keys(toggles).filter(k=>toggles[k].checked),
    selectors:Object.fromEntries(Object.entries(selectors).map(([key,i])=>[key,i.value]))
  });
  auto.checked=siteRules.automatic(site,{...rawProfile(),autoRules:p.autoRules});
  box.canAutomate=()=>siteRules.supports(rawProfile());
  box.usesAutomatic=()=>auto.checked&&box.canAutomate();
  box.showRules=heading=>{
    const available=box.canAutomate();
    (heading||ruleSlot).append(autoLabel);
    autoLabel.hidden=!available;
    ruleSlot.hidden=!!heading||!available;
    picksArea.hidden=box.usesAutomatic();
  };
  box.valueOfProfile=()=>{
    const result=rawProfile();
    if(p.templates?.length===result.templates.length&&p.templates.every(k=>result.templates.includes(k)))
      result.templates=[...p.templates];
    // Untouched profiles round-trip without writing a newer set of flags.
    if(box.canAutomate() && (typeof p.autoRules==='boolean'||auto.checked!==siteRules.automatic(site,result)))
      result.autoRules=auto.checked;
    return result;
  };
  auto.onchange=()=>{
    if(!auto.checked)$('siteAdvanced').open=true;
    updateSiteMode();
    auto.focus({preventScroll:true});
  };
  const testRow=node('div','row');testRow.style.marginTop='12px';
  const term=node('input');term.placeholder='输入关键词试搜 3 部';term.type='text';
  const address=$('siteUrl').value;
  if(URL.canParse(address))term.value=exampleTerms[new URL(address).hostname]||'';
  testRow.append(term,btn('试搜',()=>{
    if(!term.value.trim())return term.focus();
    if(!$('siteForm').reportValidity())return;
    const draft=draftSite();
    if(privacyHidden&&draft.private)return toast('隐藏私人内容时无法试搜私人网站。');
    const profile={...draft,enabled:true,profiles:[{...box.valueOfProfile(),enabled:true}]};
    $('editor').close();
    search({keyword:term.value.trim(),field:'all',max:3,priority:'site',dedupe:true},profile);
    const id=currentId;
    if(pages.has(id))pages.get(id).wrap.firstChild.append(btn('返回编辑',()=>{
      select('sites');
      editSite(sites.findIndex(site=>site.id===draft.id),draft);
    },'outline'));
  },'outline','search'));
  box.append(testRow);$('profiles').append(box);updateSiteMode();
}
function editSite(index,raw){
  editing=index;const site=raw||sites[index]||{};
  if(privacyHidden&&site.private)return toast('隐藏私人内容时无法编辑此配置。');
  paintPrivateSite($('sitePrivate'),site.private);
  $('editorError').textContent='';$('editTitle').textContent=index<0?'添加网站':'编辑网站';
  $('siteGroup').value=site.group||(index<0?currentGroup():'')||'';
  $('siteName').value=site.name||'';$('siteUrl').value=site.url||'';
  $('siteName').placeholder='留空时使用网站域名';
  $('siteAdvanced').open=false;
  $('siteLoginUrl').value=site.loginUrl||'';
  refreshLoginEditor();
  $('profiles').replaceChildren();
  for(const p of site.profiles||[{}])addProfile(p,site);
  $('editor').showModal();resizeBrowser();$('editor').scrollTop=0;$('siteUrl').focus({preventScroll:true});
}
function draftSite(){
  const original={...sites[editing]};
  if(original.adapter&&(!URL.canParse($('siteUrl').value)||!original.adapter.hosts.includes(new URL($('siteUrl').value).hostname)))delete original.adapter;
  return {...original,group:$('siteGroup').value.trim(),name:siteLabel(),url:$('siteUrl').value.trim(),loginUrl:$('siteLoginUrl').value.trim(),
    private:$('sitePrivate').getAttribute('aria-pressed')==='true',
    profiles:[...$('profiles').children].map(p=>p.valueOfProfile())};
}
$('addProfile').onclick=()=>{addProfile();$('profiles').lastChild.scrollIntoView({block:'center'});};
$('addSite').onclick=()=>editSite(-1);
$('editor').onclose=()=>{clearTimeout(loginCheckTimer);$('siteLoginUrl').value='';resizeBrowser();};
$('siteForm').onsubmit=async e=>{
  e.preventDefault();
  const next=sites.slice();next[editing<0?sites.length:editing]=draftSite();
  try{await storeSites(next);$('editor').close();toast('网站库已保存');}
  catch(e){
    const message=errorText(e);
    $('siteAdvanced').open=true;
    if(/登录/.test(message)){loginNotice(message,true);$('siteLoginUrl').focus();}
    else $('editorError').textContent=message;
  }
};
