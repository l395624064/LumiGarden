'use strict';
const $=id=>document.getElementById(id);
const api=window.lumiGarden||window.hunter;
const paths={
  pin:'M7 3h10m-9 0 1 8-4 4h14l-4-4 1-8M12 15v7',
  moreNav:'M3 11h2v2H3zM11 11h2v2h-2zM19 11h2v2h-2z',
  playlistExport:'M12 3v12m-5-5 5 5 5-5M4 14v6h16v-6',
  saveVideo:'M12 3v12m-4-4 4 4 4-4M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3',
  saveChecking:'M21 12a9 9 0 1 1-9-9',
  playlist:'M3 5h18M3 10h12M3 15h7M3 20h7m4-7 7 4-7 4Z',
  magnet:'M5 3h5v10a2 2 0 0 0 4 0V3h5v10a7 7 0 0 1-14 0zM5 8h5m4 0h5',
  seed:'M12 21V9M7 14l5-5 5 5M4 8V3h16v5M5 21h14',
  papers:'M6 3h10l4 4v12H6zM3 7v15h13M10 11h6m-6 4h6',
  cards:'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z',
  eye:'M2 12Q12 -4 22 12Q12 28 2 12M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  hiddenEye:'M3 3l18 18M9 5q7-2 13 7l-3 4M5 8l-3 4q6 9 14 6M10 10a3 3 0 0 0 4 4',
  skin:'M8 3 2 6l3 6 3-1v10h8V11l3 1 3-6-6-3a4 4 0 0 1-8 0Z',
  store:'M3 4h18l1 6a3 3 0 0 1-5 2 3.5 3.5 0 0 1-5 0 3.5 3.5 0 0 1-5 0 3 3 0 0 1-5-2L3 4M4 13v8h16v-8M9 21v-5h6v5',
  blocks:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM17.5 14v7M14 17.5h7',
  companion:'M2 20V9l10-7 10 7v11H2ZM7 20V10h10v10M12 10v10M7 15h10',
  mixHd:'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM6 9v6m4-6v6m-4-3h4m4-3h1a3 3 0 0 1 0 6h-1z',
  mixSpeed:'M3 18a10 10 0 1 1 18 0H3ZM5 11l2 1m5-6v2m0 7 5-6m-6 6h2',
  mix:'M3 6h3c5 0 6 12 11 12h4m-3-3 3 3-3 3M3 18h3c2 0 3-1.5 4-3m4-6c1-2 2-3 4-3h3m-3-3 3 3-3 3',
  chart:'M4 20v-8h4v8H4Zm6 0V4h4v16h-4Zm6 0V9h4v11h-4Z',
  pip:'M21 10V5H3v14h7m3-6h8v6h-8z',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  star:'M12 2.5l2.9 6 6.6.96-4.77 4.65 1.13 6.58L12 17.58 6.14 20.7l1.13-6.58L2.5 9.46l6.6-.96Z',
  settings:'M3 6h4m4 0h10M3 18h10m4 0h4M9 4a2 2 0 1 0 0 4a2 2 0 1 0 0-4M15 16a2 2 0 1 0 0 4a2 2 0 1 0 0-4',
  loading:'M21 12a9 9 0 1 1-9-9',
  complete:'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M8 12l3 3 5-6',
  empty:'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M8 12h8',
  error:'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 7v6m0 3v.2',
  queued:'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 6v6l4 2',
  home:'M2 11l10-9 10 9M5 10v11h5v-7h4v7h5V10',
  search:'M18 18l4 4M19 10.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  stack:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  speaker:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14',
  muted:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
  play:'M6 4v16l14-8z',pause:'M8 5v14m8-14v14',folder:'M3 6V4h7l3 3h8v13H3zM3 10h18',
  right:'M9 5l7 7-7 7',left:'M15 5l-7 7 7 7',plus:'M12 4v16M4 12h16',
  arrow:'M3 12h18m-7-7 7 7-7 7',close:'M5 5l14 14M19 5 5 19',
  refresh:'M20 5v6h-6M4 19v-6h6M20 11a8 8 0 0 0-15-3m-1 5a8 8 0 0 0 15 3',
  contract:'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6',
  expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',up:'M5 15l7-7 7 7',down:'M5 9l7 7 7-7'
};
function icon(name){
  const el=document.createElementNS('http://www.w3.org/2000/svg','svg');
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:17,height:17,fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linejoin':'round','stroke-linecap':'round'}))el.setAttribute(k,v);
  const p=document.createElementNS(el.namespaceURI,'path');p.setAttribute('d',paths[name]);el.append(p);return el;
}
for(const i of document.querySelectorAll('[data-icon]'))i.append(icon(i.dataset.icon));
function node(tag,cls,text){
  const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;
}
function btn(label,fn,cls,ico){
  const b=node('button',cls,label);b.type='button';if(ico)b.prepend(icon(ico));b.onclick=fn;return b;
}
let toastTimer;
const errorText=e=>String(e?.message||e).replace(/^Error invoking remote method '[^']+': (?:Error: )?/,'');
function toast(msg){
  $('toast').textContent=errorText(msg);$('toast').hidden=false;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').hidden=true,4500);
}
window.addEventListener('unhandledrejection',e=>{toast(e.reason);console.warn(e.reason);});
let sites=[],templates=[],view='home',currentId='',browserUrl='',loading=false,settings;
let privacyHidden=false;
const visibleSites=()=>privacyHidden?sites.filter(site=>!site.private):sites;
function refreshPrivacy(){
  const button=$('togglePrivacy');
  button.replaceChildren(icon(privacyHidden?'hiddenEye':'eye'));
  button.setAttribute('aria-pressed',String(privacyHidden));
  button.title=privacyHidden?'私人内容已隐藏，点击显示':'隐藏私人网站、影片和本地文件';
  for(const opt of $('sitePresets').options)if(opt.value!==''){
    const preset=builtIns[Number(opt.value)];
    opt.hidden=opt.disabled=!!(privacyHidden&&preset&&sites.some(s=>s.private&&hostKey(s.url)===hostKey(preset.url)));
  }
}
$('togglePrivacy').onclick=async()=>{
  const button=$('togglePrivacy');button.disabled=true;
  try{
    const hidden=!privacyHidden;
    if(hidden){
      theater.leaveWall();
      $('toast').hidden=true;
    }
    privacyHidden=await api.privacy(hidden);
    if(privacyHidden)storeUi.clearLibrary();
    $('moveGroupName').value='';
    refreshPrivacy();renderSites();
    localLibraryUi.clear();
    if(view==='localLibrary')await localLibraryUi.show();
    if(view==='companion')room.privacyChanged();
    moduleNavigation();
  }catch(e){toast(e);}
  finally{button.disabled=false;}
};
const pages=new Map();
let lastSearchId='',librarySection='network';
// Search navigation can reset on the home page. Keep viewing order on
// the open pages only, so no search history is persisted by the room.
let searchVisit=0;
let showFailed=false;
const lastInGroup={normal:'',failed:''};
const magnetLabels={thunder:'复制并用迅雷打开',system:'复制并用系统打开',copy:'仅复制'};
function showQuickPreferences(){
  $('quickOptions').hidden=!$('quickOpenEnabled').checked;
  const count=$('startCount');
  count.max=watchConfig.limit;
  if(count.valueAsNumber>watchConfig.limit)count.value=watchConfig.limit;
}
$('quickOpenEnabled').onchange=showQuickPreferences;
$('startCount').oninput=()=>{$('showGuide').checked=true;};
$('roomFullscreen').onchange=async e=>{
  const value=e.target.checked;
  watchConfig.roomFullscreen=value;
  try{watchConfig=await api.watchSettings({roomFullscreen:value});}
  catch(error){$('roomFullscreen').checked=watchConfig.roomFullscreen=!value;toast(errorText(error));}
};
function fillGeneralSettings(){
  $('stagePageBatch').value=watchConfig.pageBatch;
  $('floatLimit').value=watchConfig.limit;$('floatQuality').value=watchConfig.quality;$('sourceAttempts').value=watchConfig.sourceAttempts;
  $('focusQuality').value=watchConfig.focusQuality;
  for(const id of ['floatQuality','focusQuality']){
    const hd=$(id).querySelector('option[value="1080"]');
    hd.disabled=!watchConfig.network?.fullHD;
    hd.textContent=hd.disabled?'1080p · 需高配测速':'1080p';
  }
  $('startCount').value=watchConfig.startCount;
  $('showGuide').checked=watchConfig.showGuide;
  $('settingsRoomFullscreen').checked=watchConfig.roomFullscreen;
  $('roomGuide').checked=watchConfig.roomGuide;
  $('wallLimit').value=watchConfig.wallLimit;$('quickOpenEnabled').checked=watchConfig.quickOpen;
  showQuickPreferences();
  $('closeToTray').checked=settings.closeToTray!==false;
  $('magnetAction').value=settings.magnetAction;$('similarLimit').value=settings.similarLimit;
}
function showPreferences(){
  fillGeneralSettings();openPreferences();
}
$('settingsForm').onsubmit=async e=>{
  e.preventDefault();
  settings=await api.settings({closeToTray:$('closeToTray').checked,magnetAction:$('magnetAction').value,similarLimit:Number($('similarLimit').value)});
  watchConfig=await api.watchSettings({pageBatch:$('stagePageBatch').valueAsNumber,quality:$('floatQuality').value,sourceAttempts:$('sourceAttempts').valueAsNumber,
    focusQuality:$('focusQuality').value,
    wallLimit:Number($('wallLimit').value),startCount:$('startCount').valueAsNumber,showGuide:$('showGuide').checked,quickOpen:$('quickOpenEnabled').checked,
    roomFullscreen:$('settingsRoomFullscreen').checked,roomGuide:$('roomGuide').checked});
  $('roomFullscreen').checked=watchConfig.roomFullscreen;
  syncQuickOpen();theater.resize();
  if(view==='companion')room.update();
  for(const page of pages.values())page.flow.setMagnetLabel(magnetLabels[settings.magnetAction]);
  if(view==='settings')backFromUtility();
  toast('设置已保存');
};
const browse=(op,value)=>api.browser({op,value});
function resizeBrowser(){
  const show=view==='browser' && browserUrl && !document.querySelector('dialog[open],#navOverflow:not([hidden])');
  const {x,y,width,height}=$('browserArea').getBoundingClientRect();
  return browse('display',show?{x,y,width,height}:null);
}
new ResizeObserver(resizeBrowser).observe($('browserArea'));
function syncTabGroup(){
  const tabs=[...pages.values()].filter(p=>!p.personal&&!p.concealed);
  const failed=tabs.filter(p=>p.failed).length;
  const grouped=tabs.length>1&&failed>0;
  if(!grouped)showFailed=false;
  for(const p of tabs)p.tab.hidden=grouped&&!!p.failed!==showFailed;
  $('tabGroup').hidden=!grouped;
  $('newSearch').hidden=showFailed;
  $('tabGroup').classList.toggle('normal',showFailed);
  const label=showFailed?'正常页签组':'异常页签组';
  const count=showFailed?tabs.length-failed:failed;
  $('tabGroupLabel').textContent=label;
  $('tabGroupCount').textContent=count;
  $('tabGroup').title=showFailed?'返回普通搜索页签':'查看因异常而没有结果的搜索页签';
  $('tabGroup').setAttribute('aria-label',label+'，'+count+' 个页签');
  const preferred=lastInGroup[showFailed?'failed':'normal'];
  const available=id=>pages.has(id)&&!pages.get(id).personal&&!pages.get(id).tab.hidden;
  return available(preferred)?preferred:[...pages.keys()].findLast(available);
}
$('tabGroup').onclick=()=>{
  if($('tabGroup').hidden)return;
  showFailed=!showFailed;
  const target=syncTabGroup();
  if(target)select('result',target);
  else select('home');
};
function moduleNavigation(){
  syncTabGroup();
  const network=view==='result'&&currentId==='favorites';
  document.documentElement.dataset.currentView=network?'favorites':view;
  const local=view==='localLibrary',downloads=view==='downloads';
  $('downloadStorage').setAttribute('aria-pressed',String(downloads));
  const searching=view==='charts'||view==='home'||view==='result'&&!network;
  $('chartTab')?.classList.toggle('selected',view==='charts');
  const chartTab=$('chartTab');
  if(chartTab)chartTab.hidden=navigation.pinned('showBoard')&&view!=='charts';
  const tabsVisible=searching&&(chartTab&&!chartTab.hidden||[...pages.values()].some(p=>!p.personal&&!p.concealed));
  $('searchPages').hidden=$('tabs').hidden=!tabsVisible;
  $('newSearch').setAttribute('aria-pressed',String(view==='home'));
  $('libraryNav').hidden=!network&&!local&&!downloads;
  $('networkStorage').setAttribute('aria-pressed',String(network));
  $('localStorageButton').setAttribute('aria-pressed',String(local));
  $('lockLocal').hidden=(!local&&!downloads)||!protection.enabled;
  $('showFavorites').classList.toggle('active',network||local||downloads);
  for(const button of document.querySelectorAll('#bar nav [data-view]')){
    const active=button.dataset.view==='home'?searching:button.dataset.view===view;
    button.classList.toggle('active',active);
  }
  navigation.updateActive();
}
// Keep the last content page as the return destination when switching utilities.
let contentPage={name:'home'};
const isUtility=name=>name==='media'||name==='settings'||name==='skins';
function backFromUtility(){
  if(!isUtility(view))return;
  const {name,id}=contentPage;
  if(name==='result'&&(!pages.has(id)||pages.get(id).concealed)||
      protection.locked&&(name==='downloads'||name==='localLibrary'||name==='result'&&id==='favorites'))return returnToSearch();
  select(name,id);
}
// Search links use a temporary browser visit. Keep that origin even when
// the user follows links, reloads or edits the address during this visit.
let searchBrowser=false;
function select(next,id){
  navigation.closeMenu();
  if(view===next&&isUtility(next))return;
  const previous=view;
  if(next!=='browser')clearVerification();
  if(view==='browser'&&next!=='browser'&&searchBrowser){
    resetBrowser();
    void browse('close').catch(toast);
  }
  if(isUtility(next)&&!isUtility(view))contentPage={name:view,id:view==='result'?currentId:undefined};
  if(view==='media')stopMainPlayer();
  if(view==='settings')resetSecurity();
  if(view==='skins')skinUi.leave();
  if(view==='charts'&&next!==view)chartView.pause();
  const enteringRoom=next==='companion'&&view!==next;
  if(view==='companion'&&view!==next)room.leave();
  if(view==='result'&&pages.has(currentId))pages.get(currentId).scroll=$('result').scrollTop;
  if(next!==view||id&&currentId!==id)theater.leaveWall();
  view=next;
  window.apiToolsUI?.view(next);
  if(id)currentId=id;
  if(view==='result'&&currentId!=='favorites'){
    lastSearchId=currentId;
    const selected=pages.get(currentId);
    if(selected&&!selected.concealed)selected.visited=++searchVisit;
    showFailed=!!pages.get(currentId)?.failed&&!$('tabGroup').hidden;
    lastInGroup[showFailed?'failed':'normal']=currentId;
  }
  if(view==='home'){lastSearchId='';showFailed=false;}
  if(view==='result'&&currentId==='favorites')librarySection='network';
  if(view==='localLibrary')librarySection='local';
  for(const section of document.querySelectorAll('.view'))section.hidden=section.id!==view;
  if(previous==='settings')$('settings').dispatchEvent(new Event('close'));
  if(next==='settings')showPreferences();
  if(next==='skins')skinUi.open();
  if(isUtility(next)){$(next).scrollTop=0;$(next).focus({preventScroll:true});}
  moduleNavigation();
  theater.resize();
  for(const [key,p] of pages){p.wrap.hidden=key!==currentId;p.tab.classList.toggle('selected',view==='result'&&key===currentId);}
  if(view==='result'){
    $('result').scrollTop=pages.get(currentId)?.scroll||0;
    const activePage=pages.get(currentId);
    activePage?.rail?.sync();
    if(activePage){activePage.scrollDirty=false;activePage.lastTop=$('result').scrollTop;scheduleContinuation(activePage);}
    pages.get(currentId)?.tab.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  resizeBrowser();
  if(enteringRoom)room.enter();
  if(view==='localLibrary')localLibraryUi.show();
  if(view==='store')storeUi.open();
  if(view==='charts')chartView.resume();
  storeArrival.follow();
  if(view==='home')$('keyword').focus();
  if(view==='browser')$('address').focus();
}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>select(b.dataset.view));
$('newSearch').onclick=()=>select('home');
function returnToSearch(){
  const visible=syncTabGroup();
  if(pages.get(lastSearchId)?.tab.hidden)lastSearchId=visible||'';
  if(lastSearchId&&pages.has(lastSearchId))select('result',lastSearchId);
  else select('home');
}
document.querySelector('#bar [data-view="home"]').onclick=()=>{
  if(!$('searchPages').hidden||document.querySelector('#core [data-view="home"] .store-new'))select('home');
  else returnToSearch();
};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.dataset.close==='settings'?backFromUtility():$(b.dataset.close).close());
$('manageSites').onclick=()=>select('sites');
function showFavoriteCount(count){
  $('favoriteCount').hidden=!count;
  $('favoriteCount').title='网络存储 · 已收藏 '+count+' 部';
  $('favoriteCount').textContent=count;
}
async function showNetworkLibrary(){
  if(!await ensureUnlocked())return;
  if(pages.has('favorites'))select('result','favorites');
  else search({keyword:'个人影片库',personal:true});
}
async function showLocalLibrary(){
  if(await ensureUnlocked())select('localLibrary');
}
$('showFavorites').onclick=()=>librarySection==='local'&&!$('networkStorage').querySelector('.store-new')?showLocalLibrary():showNetworkLibrary();
$('networkStorage').onclick=showNetworkLibrary;
$('localStorageButton').onclick=$('backLocalLibrary').onclick=showLocalLibrary;
$('lockLocal').onclick=()=>lockLibrary();
$('forget').onclick=async()=>{
  if(confirm('清空最近搜索和已保存的搜索结果？已导出的文件仍会保留。'))showHistory(await api.forget());
};
const dateLabel=timestamp=>new Date(timestamp).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
function fillQuery(opts){
  $('limitScope').value=opts.limitScope||'site';
  for(const key of ['keyword','genre','region','field','priority','max'])if(opts[key]!=null)$(key).value=opts[key];
  $('dedupe').checked=opts.dedupe!==false;
  $('scope').value=opts.site||'';
  const available=$('scope').selectedIndex!==-1;
  if(!available)$('scope').selectedIndex=0;
  syncScope();
  return available;
}
function showHistory(rows){
  $('recent').hidden=!rows.length;
  $('history').replaceChildren(...rows.map(row=>{
    const wrap=node('div','record');
    const open=btn('',()=>{
      // An old default of 60 was shared by every site. Refresh old snapshots
      // with the new defaults while keeping explicit limits and trial modes.
      const opts=row.opts.limitScope||row.opts.similar?row.opts:
        {...row.opts,limitScope:'site',max:row.opts.max===60?120:row.opts.max};
      const available=fillQuery(opts);
      if(!row.cached)return $('keyword').focus();
      const found=[...pages].find(([,p])=>p.historyId===row.id);
      if(found)return select('result',found[0]);
      search(opts,null,row.id);
      if(!available)toast('原站点已停用或删除，当前展示上次结果');
    });
    const site=row.opts.site?sites.find(s=>s.id===row.opts.site)?.name||'原网站':'全部网站';
    const filters=[site,row.opts.genre,row.opts.region].filter(Boolean).join(' · ');
    open.title=[row.keyword,filters,dateLabel(row.at),row.cached?'打开上次结果':'恢复搜索条件'].join(' · ');
    open.append(node('span','',(row.opts.similar?'相似 · ':'')+row.keyword),node('small','',row.cached?row.count+' 部':'仅条件'));
    const remove=btn('',async()=>showHistory(await api.forget(row.id)),'remove','close');
    remove.title='删除本条记录和结果';
    wrap.append(open,remove);return wrap;
  }));
}
const resourceLink=value=>/^(?:magnet(?::|%3a)(?:\?|%3f)|thunder:\/\/|ed2k:\/\/|ftp:\/\/)/i.test(value);
function clearVerification(){
  const retry=$('verificationRetry');
  retry.hidden=true;
  retry.onclick=null;
}
function verifySearch(page,issue){
  const url=issue.verifyUrl;
  if(!/^https?:\/\//i.test(url)||!URL.canParse(url)||page.concealed)return;
  openUrl(url);
  const retry=$('verificationRetry');
  retry.hidden=false;
  retry.onclick=()=>{
    clearVerification();
    if(!page.wrap.isConnected||page.concealed)return toast('原搜索已关闭，请重新搜索');
    retrySource(page,issue.siteId).catch(toast);
  };
}
function openUrl(url){
  clearVerification();
  if(resourceLink(url))return openPlayer(url);
  if(!/^https?:\/\//i.test(url))url='https://'+url;
  try{browserUrl=new URL(url).href;}catch{return toast('网址无效');}
  if(view!=='browser')searchBrowser=view==='home'||view==='result'||view==='charts';
  $('address').value=browserUrl;select('browser');browse('go',browserUrl);
}
$('addressBar').onsubmit=e=>{
  e.preventDefault();
  const url=$('address').value.trim();
  if(/^file:/i.test(url)){
    if(url===browserUrl)return browse('reload');
    return toast('请从本地存储打开已登记的文件');
  }
  if(url)openUrl(url);
};
for(const op of ['back','forward','reload'])$(op).onclick=()=>browse(op==='reload'&&loading?'stop':op);
function localBrowserTools(type){
  const local=browserUrl.startsWith('file:'),active=type==='interactive',button=$('localMode');
  $('backLocalLibrary').hidden=!local;
  $('saveBrowserSite').hidden=local;
  button.hidden=!local||!(active||type==='static');
  button.setAttribute('aria-pressed',String(active));
  button.textContent=active?'关闭本地交互':'启用本地交互';
  button.title=active?'重新加载页面，停用自带脚本':'仅对可信文件启用。允许页面运行本地脚本，禁止联网。重新打开文件后自动关闭。';
}
$('localMode').onclick=async()=>{
  const button=$('localMode');
  button.disabled=true;
  try{await browse('localInteractive',button.getAttribute('aria-pressed')!=='true');}
  finally{button.disabled=false;}
};
function resetBrowser(){
  searchBrowser=false;
  clearVerification();
  browserUrl='';$('address').value='';loading=false;
  localBrowserTools();
  $('reload').replaceChildren(icon('refresh'));$('back').disabled=$('forward').disabled=true;
  if(view==='browser')$('address').focus();
}
$('browserHome').onclick=async()=>{
  await browse('close');resetBrowser();
};
$('openLibrary').onclick=async()=>{
  if(await ensureUnlocked())localLibraryUi.choose();
};
async function openLocalRecord(id){
  const address=await api.localLibrary({op:'open',id});
  if(!address||protection.locked)return;
  searchBrowser=false;
  browserUrl=address;
  $('address').value=address;
  $('backLocalLibrary').hidden=false;
  librarySection='local';
  select('browser');
}
$('saveBrowserSite').onclick=()=>{
  if(!/^https?:/.test(browserUrl))return toast('请先打开一个网站');
  const u=new URL(browserUrl);openSitePreset({name:u.hostname,url:u.origin+'/'});
};
function updateBrowser(s){
  if(!browserUrl&&view!=='browser')return;
  loading=s.loading;
  $('back').disabled=!s.back;$('forward').disabled=!s.forward;
  $('reload').replaceChildren(icon(loading?'close':'refresh'));
  if(s.url&&s.url!=='about:blank'){
    const changed=browserUrl!==s.url;
    browserUrl=s.url;
    localBrowserTools(s.localType);
    if(changed||document.activeElement!==$('address'))$('address').value=browserUrl;
    resizeBrowser();
  }
  if(s.message)toast(s.message);
}
function renderSources(){
  const enabled=visibleSites().filter(s=>s.enabled&&s.profiles.some(p=>p.enabled));
  $('activeCount').textContent=enabled.length+' 个网站已启用';
  const last=$('scope').value;
  $('scope').replaceChildren(new Option('全部网站',''),...enabled.map(s=>new Option(s.name,s.id)));
  if(enabled.some(s=>s.id===last))$('scope').value=last;
  $('sourceList').replaceChildren();$('browserHint').replaceChildren(node('h2','','常用网站'));
  for(const s of enabled){
    const b=btn(s.name,()=>{$('scope').value=$('scope').value===s.id?'':s.id;syncScope();$('keyword').focus();},'source');
    b.dataset.site=s.id;b.prepend(node('span','initial',s.name[0]));b.append(node('small','',s.profiles.filter(p=>p.enabled).length+' 套方案'));
    $('sourceList').append(b);
  }
  for(const s of visibleSites())$('browserHint').append(btn(s.name,()=>openUrl(s.url),'source'));
  $('sourceList').append(btn('添加网站',()=>editSite(-1),'outline','plus'));
  syncScope();
}
function syncScope(){document.querySelectorAll('.source[data-site]').forEach(b=>b.classList.toggle('active',b.dataset.site===$('scope').value));}
$('scope').onchange=syncScope;
function filters(){
  const opts={site:$('scope').value,dedupe:$('dedupe').checked,max:Number($('max').value),limitScope:$('limitScope').value};
  for(const key of ['keyword','field','priority','region','genre'])opts[key]=$(key).value.trim();
  return opts;
}
$('searchForm').onsubmit=e=>{
  e.preventDefault();if(window.apiToolsUI?.submit())return;const opts=filters();
  if(!opts.keyword)return;
  if(resourceLink(opts.keyword)||/^https?:\/\/[^?#]+\.(?:mp4|webm|m4v|mkv|m3u8)(?:[?#]|$)/i.test(opts.keyword))return openPlayer(opts.keyword);
  if(opts.keyword.length>200)return toast('搜索词最多 200 个字符，播放链接请粘贴到播放器');
  search(opts);
};
function closePage(id){
  const p=pages.get(id);if(!p)return;
  clearTimeout(p.tagTimer);
  clearTimeout(p.continueTimer);
  closeSource(id);p.rail?.destroy();
  p.flow.destroy();p.wrap.remove();p.tab.remove();pages.delete(id);api.closeResult(id);
  if(lastSearchId===id)lastSearchId=syncTabGroup()||'';
  if(view==='result'&&currentId===id)returnToSearch();
  else{
    if(currentId===id)currentId=lastSearchId;
    moduleNavigation();
  }
}
function searchTag(page,item,term,allSites){
  const query={keyword:term,field:'all',site:'',priority:'auto',dedupe:true,tagSearch:true,
    limitScope:page.opts.limitScope||'site',max:page.opts.limitScope?page.opts.max:watchConfig.network?.scanLimit||120};
  if(!allSites){
    if(page.profile)return search(query,page.profile);
    const owner=Object.hasOwn(item.tagOrigins||{},term)?item.tagOrigins[term]:null;
    const source=item.sources?.find(s=>owner&&s.siteId===owner)||item.sources?.[0];
    const href=source?.url||item.url;
    const sameOrigin=s=>URL.canParse(href)&&hostKey(s.url)===hostKey(href);
    const site=sites.find(s=>s.id===source?.siteId)||sites.find(s=>s.name===source?.name&&sameOrigin(s))||sites.find(sameOrigin);
    if(!site?.enabled||!site.profiles.some(p=>p.enabled))return toast('来源站未启用或不在网站库中，请启用该站或切换到“所有站”');
    query.site=site.id;
  }
  search(query);
}
async function nearCard(page,id,item){
  if(!item.streams?.some(s=>s.type==='page'&&s.url===item.url)||pages.get(id)!==page)return;
  const key=item.id+'\n'+item.url;
  if(page.tagRequests.has(key))return;
  page.tagRequests.add(key);
  let tags;
  try{tags=await api.pageTags({id,itemId:item.id});}catch{return;}
  if(!tags?.length||pages.get(id)!==page)return;
  const index=page.items?.findIndex(r=>r.id===item.id&&r.url===item.url)??-1;
  if(index<0)return;
  const row=page.items[index];
  page.items[index]={...row,tags:[...new Set([...(row.tags||[]),...tags])]};
  page.tagTimer??=setTimeout(()=>{
    page.tagTimer=null;
    page.flow.update(page.items);
  },100);
}
function setProgress(p,data){
  const count=data.items.length;
  const errors=data.statuses.some(s=>s.errors>0||s.lastError||s.warnings?.length||s.verifyUrl);
  const state=data.queued?'queued':!data.final?'loading':data.stopped?'stopped':data.error?'error':
    errors?(count?'partial':'error'):count?'complete':'empty';
  const names={loading:'采集中',complete:data.hasMore?'可继续':'已完成',empty:data.hasMore?'可继续':'无结果',partial:'部分异常',error:'异常',stopped:'已停止',queued:'排队中'};
  if(p.tab.dataset.state!==state){
    p.tab.dataset.state=state;
    p.symbol.replaceChildren(icon(({partial:'error',stopped:'pause'})[state]||state));
    p.state.textContent=names[state];
  }
  p.count.textContent='· '+count;
  const pagesRead=data.statuses.reduce((n,s)=>n+(s.pages||0),0);
  p.choose.title=p.title+' · '+names[state]+' · '+count+' 张卡片'+(p.personal?'':' · 已读 '+pagesRead+' 页');
  p.choose.setAttribute('aria-label',p.choose.title);
  const failed=state==='error'&&count===0;
  if(!p.personal&&failed!==!!p.failed){
    p.failed=failed;
    if(p.keepSelected&&view==='result'&&currentId===data.id)showFailed=failed;
    const target=syncTabGroup();
    if(failed)lastInGroup.failed=data.id;
    if(pages.get(lastSearchId)?.tab.hidden)lastSearchId=target||'';
    if(view==='result'&&pages.get(currentId)?.tab.hidden)returnToSearch();
  }
}
function similarSeed(item){
  const {title,code,series,actors,tags,region,url}=item;
  const hashes=item.magnets.map(m=>m.uri.match(/xt=urn:btih:([a-z0-9]+)/i)?.[1]?.toLowerCase()).filter(Boolean);
  return {title,code,series,actors,tags,region,url,hashes,sourceUrls:item.sources.map(s=>s.url)};
}
async function search(opts,profile,historyId){
  const personal=!!opts.personal;
  if(!opts.visual&&!personal&&!opts.board&&!historyId&&!profile&&!visibleSites().some(s=>s.enabled&&(!opts.site||s.id===opts.site)&&s.profiles.some(p=>p.enabled))){select('sites');return toast('请先启用原网站和采集方案');}
  const id=personal?'favorites':crypto.randomUUID();
  const tab=node('div','tab'),wrap=node('div','results'),head=node('div','row'),status=node('div','status'),root=node('div');
  const scopeLabel=profile?.name||(opts.site?sites.find(site=>site.id===opts.site)?.name||'来源站':'所有站');
  const title=opts.similar?'相似 · '+opts.keyword:opts.tagSearch?opts.keyword+' · '+scopeLabel:opts.keyword;
  const choose=btn('',()=>select('result',id)),symbol=node('span','tab-symbol'),count=node('span','tab-count'),state=node('span','tab-state');
  state.setAttribute('role','status');
  choose.append(symbol,node('span','tab-title',title),count,state);
  const x=btn('',()=>closePage(id),'','close');x.title='关闭结果页';tab.append(choose,x);
  if(!personal)$('tabs').append(tab);
  const stop=btn('停止',()=>{stop.disabled=true;stop.textContent='正在停止';api.cancel(id);},'outline');
  stop.hidden=!!historyId||personal;
  const retry=personal?(protection.enabled?btn('立即锁定',lockLibrary,'outline','lock'):btn('查看 HTML 文件',()=>api.revealLibrary(),'outline','folder')):
    btn(opts.board?'刷新榜单':opts.recent?'更改范围':historyId?'联网刷新':'重新搜索',()=>{
      if(opts.recent)return openMix();
      if(opts.board)closePage(id);
      search(opts,profile);
    },'outline','refresh');
  const light=btn('导出预览 HTML',()=>savePage(id,false),'outline');
  const offline=btn('导出离线库',()=>savePage(id,true),'primary');
  light.title='仅保存一个 HTML，图片和资源使用在线链接';
  offline.title='下载图片和图文资料到本机，视频仍通过磁力链接播放';
  retry.hidden=light.hidden=offline.hidden=true;
  async function resume(){
    if(more.disabled||more.hidden||page.collecting||page.waitFrom)return;
    const siteId=page.flow.getSource();
    page.waitFrom={siteId,count:page.visible.length};
    page.scrollDirty=false;
    more.disabled=bottom.disabled=true;
    bottom.textContent='正在加载后续作品…';
    let complete=false;
    try{
      await api.loadMore(siteId?{id,siteId}:id);
      complete=true;
    }catch(error){
      page.waitFrom=null;
      page.emptyBatches=3;
      toast(error);
      return false;
    }finally{
      more.disabled=bottom.disabled=false;
      bottom.textContent='继续加载';
      if(complete)scheduleContinuation(page);
    }
  }
  const more=btn('继续加载',resume,'outline continue-search','plus');
  const bottom=btn('继续加载',resume,'outline continue-search');
  bottom.setAttribute('aria-live','polite');
  more.hidden=bottom.hidden=true;
  more.title=bottom.title='沿用已读进度，本批'+(opts.limitScope==='site'?'每站最多':'全站合计')+'再扫描 '+opts.max+' 部';
  const warn=btn('异常报告',()=>showWarnings(page.report,issue=>verifySearch(page,issue)),'report-warning','error');
  warn.hidden=true;
  const totals=node('strong','result-summary');
  totals.hidden=true;
  const heading=node('h1','',title);
  if(!personal&&!opts.board&&!opts.recent)heading.classList.add('search-keyword');
  head.append(heading,totals,stop,warn,more,retry,light,offline);
  if(personal)retry.after(btn('批量导出',()=>exchange.exportDialog('favorites'),'outline','down'));
  wrap.append(head,status,root,bottom);$('result').append(wrap);
  const page={id,tab,wrap,status,stop,more,bottom,retry,light,offline,choose,historyId,visible:[],total:0,symbol,title,count,state,personal,opts,profile};
  page.warn=warn;page.totals=totals;page.resume=resume;
  if(opts.visual){
    for(const b of [stop,more,retry,light,offline,warn,bottom])b.hidden=true;
    return window.apiToolsUI.results(page,root);
  }
  decorateFeed(page,head,id);
  page.tagRequests=new Set();
  setProgress(page,{items:[],statuses:[]});
  page.flow=Waterfall.mount(root,{
    searchResults:!personal&&!opts.board&&!opts.recent,
    onFilterChange:()=>{page.quickCursor=null;page.quickEpoch=Symbol();},
    decorate:personal?(card,item)=>storeUi.mark(card,'favorites',item.id):undefined,
    personal,sortLabel:personal?'最近收藏':opts.board?'榜单顺序':opts.recent?'最近更新':opts.similar?'相似度优先':opts.priority==='auto'?'相关度优先':'默认排序',
    downloads:!personal?(card,item,controls)=>window.apiToolsUI?.attach(card,id,item,controls):undefined,
    onScreen:(item,source)=>api.float({id,itemId:item.id,itemIds:page.visible,episodeUrl:source?.url,magnetUri:source?.uri}),
    onTag:(item,term,all)=>searchTag(page,item,term,all),
    onNear:item=>nearCard(page,id,item),
    onAuthor:async(item,author)=>{
      if(!author){
        toast('正在读取作者信息…');
        author=await api.pageAuthor({id,itemId:item.id});
        if(pages.get(id)!==page)return;
      }
      if(!author)return toast('来源页未标明作者，暂时无法按作者检索');
      searchTag(page,item,author,false);
    },
    onFavorite:async(item,liked)=>{
      if(!await ensureUnlocked())return;
      await api.favorite({id,itemId:item.id,liked});
      toast(liked?'已收藏到个人影片库':'已取消收藏');
    },
    onOpen:openUrl,
    magnetLabel:magnetLabels[settings.magnetAction],onMagnet:uri=>api.copyMagnet({id,uri}),
    onSimilar:item=>search({keyword:item.title,similar:similarSeed(item),site:opts.site||'',field:'all',dedupe:true,
      priority:'auto',max:settings.similarLimit},profile),
    onSourceChange:(siteId,name)=>{
      page.rail?.selectSource(siteId,name);
      if(page.flow)syncContinuation(page);
    },
    onVisibleChange:ids=>{
      page.visible=ids;
      if(page.tailIds)page.tailCount=ids.reduce((n,id)=>n+Number(page.tailIds.has(id)),0);
      scheduleContinuation(page);
      if(view==='companion')room.refresh(id);
      updateQuickButton(page);
      light.disabled=offline.disabled=!ids.length;
      const suffix=ids.length!==page.total?' ('+ids.length+')':'';
      light.textContent='导出预览 HTML'+suffix;
      offline.textContent='导出离线库'+suffix;
    },
    onSearch:term=>{const query={site:opts.site||'',field:'all',keyword:term,max:opts.max||watchConfig.network?.scanLimit||120,limitScope:opts.limitScope||'site',priority:'auto',dedupe:true};fillQuery(query);search(query,profile);},
    imageUrl:(u,size='cover')=>'mhimg://asset/?size='+size+'&url='+encodeURIComponent(u)
  });
  if(!personal)page.rail=mountSourceRail(root,page);
  pages.set(id,page);
  if(personal&&opts.background)wrap.hidden=true;
  else select('result',id);
  try{
    if(personal)await api.library();
    else if(opts.board)await api.board({id,board:opts.board});
    else if(historyId)await api.restore({id,historyId});
    else await api.search({id,opts,profile});
  }catch(e){
    result({id,opts,final:true,items:[],statuses:[],scanned:0,error:errorText(e)});
    toast(e);
  }
}
// Local rendering and remote paging have separate cursors. Revisit demand
// after layout, IPC completion and batch updates, even if scrollTop is pinned.
function syncContinuation(p){
  const site=p.flow?.getSource()||'';
  const available=p.hasMore&&(!site||p.nextSites.has(site));
  p.more.hidden=!available;
  p.bottom.hidden=!available&&!p.waitFrom;
  if(p.scope!==site){
    p.scope=site;
    p.scrollDirty=false;
    p.emptyBatches=0;
  }
}
function scheduleContinuation(p){
  if(p?.opts?.visual)return;
  if(!p||p.continueTimer||p.personal||p.historyId||p.concealed||p.wrap.hidden||
     view!=='result'||pages.get(currentId)!==p)return;
  p.continueTimer=setTimeout(()=>{
    p.continueTimer=0;
    const viewport=$('result');
    if(view!=='result'||pages.get(currentId)!==p||p.wrap.hidden||p.concealed||
       !viewport.clientHeight||p.collecting||p.more.disabled||p.more.hidden)return;
    const remaining=viewport.scrollHeight-viewport.clientHeight-viewport.scrollTop;
    const short=viewport.scrollHeight<=viewport.clientHeight+2;
    const pinned=viewport.scrollTop>0&&remaining<=2;
    if((!p.scrollDirty&&!short&&!pinned)||p.emptyBatches>=3||(!p.visible.length&&p.total))return;
    const near=remaining<=Math.max(110,viewport.clientHeight*.3);
    if(near&&p.flow.revealPending()){
      scheduleContinuation(p);
      return;
    }
    if(near||p.flow.reachedTail(p.tailCount))void p.resume();
  },75);
}
$('result').addEventListener('scroll',()=>{
  const p=pages.get(currentId),top=$('result').scrollTop;
  if(view!=='result'||!p||p.wrap.hidden)return;
  p.rail?.sync();
  if(top>(p.lastTop||0))p.scrollDirty=true;
  p.lastTop=top;
  scheduleContinuation(p);
},{passive:true});
function requestScroll(direction){
  const p=pages.get(currentId);
  if(!p||view!=='result'||p.wrap.hidden)return;
  p.scrollDirty=direction>0;
  if(p.scrollDirty){
    if(p.emptyBatches>=3)p.emptyBatches=0;
    scheduleContinuation(p);
  }
}
$('result').addEventListener('wheel',event=>{
  if(event.ctrlKey||event.defaultPrevented||!event.deltaY||Math.abs(event.deltaX)>Math.abs(event.deltaY))return;
  requestScroll(event.deltaY);
},{passive:true});
document.addEventListener('keydown',event=>{
  if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||
     event.target.closest?.('input,textarea,select,button,dialog,[contenteditable="true"]')||document.querySelector('dialog[open]'))return;
  if(['End','PageDown','ArrowDown',' '].includes(event.key))requestScroll(event.shiftKey?-1:1);
  if(['Home','PageUp','ArrowUp'].includes(event.key))requestScroll(-1);
});

// Keep one stable scroll container per search tab. Updates replace only the
// changed counts, so scrolling and keyboard focus survive incremental results.
function mountSourceRail(root,page){
  const rail=node('div','source-rail'),strip=node('div','source-strip');
  rail.hidden=true;
  strip.setAttribute('role','group');strip.setAttribute('aria-label','已抓取的网站');
  const buttons=[-1,1].map(direction=>{
    const button=btn('',()=>{
      const step=strip.firstElementChild?.offsetWidth+5||110;
      const count=Math.max(1,Math.floor((strip.clientWidth+1)/step));
      const page=step*count,offset=strip.scrollLeft/page;
      const index=direction<0?Math.ceil(offset)-1:Math.floor(offset)+1;
      strip.scrollLeft=Math.max(0,index)*page;
      refresh();
    },'rail-nav',direction<0?'left':'right');
    button.title=direction<0?'上一组网站':'下一组网站';
    button.setAttribute('aria-label',button.title);
    return button;
  });
  const refresh=()=>{
    const available=strip.clientWidth+1;
    const columns=Math.max(1,Math.floor(available/107));
    const width=Math.min(122,Math.floor(available/columns)-5)+'px';
    if(strip.clientWidth&&strip.style.getPropertyValue('--source-width')!==width)
      strip.style.setProperty('--source-width',width);
    buttons[0].disabled=strip.scrollLeft<1;
    buttons[1].disabled=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-1;
  };
  strip.onscroll=refresh;
  strip.addEventListener('wheel',event=>{
    if(!event.deltaY||event.ctrlKey||Math.abs(event.deltaX)>Math.abs(event.deltaY))return;
    if(buttons[event.deltaY<0?0:1].disabled)return;
    event.preventDefault();
    strip.scrollLeft+=event.deltaY*(event.deltaMode?32:1);
  },{passive:false});
  const host=root.querySelector('.wf-root'),viewport=$('result');
  const cells=new Map();
  let selectedId,selectedName='';
  // Keep the sticky controls reachable even when a filter matches just one card.
  function sync(){
    if(page.wrap.hidden||viewport.hidden)return;
    const minHeight=selectedName?viewport.clientHeight+'px':'';
    if(host.style.getPropertyValue('--source-height')!==minHeight)host.style.setProperty('--source-height',minHeight);
    const hidden=!cells.size||host.getBoundingClientRect().top>viewport.getBoundingClientRect().top+1;
    if(rail.hidden!==hidden)rail.hidden=hidden;
  }
  function selectSource(siteId,name){
    if(selectedId===siteId&&selectedName===name)return;
    selectedId=siteId;selectedName=name;
    for(const [key,cell] of cells)
      cell.setAttribute('aria-pressed',String(selectedId?selectedId===key:cell.dataset.name===selectedName));
    sync();
  }
  const observer=new ResizeObserver(()=>{sync();if(!rail.hidden)refresh();scheduleContinuation(page);});
  observer.observe(host);
  observer.observe(strip);
  observer.observe(page.status);
  observer.observe(page.wrap.firstElementChild);
  observer.observe(viewport);
  rail.append(buttons[0],strip,buttons[1]);
  const controls=root.querySelector('.wf-search-tools');
  if(controls)controls.prepend(rail);
  else root.querySelector('.wf-count').after(rail);
  return {
    sync,selectSource,
    destroy:()=>observer.disconnect(),
    update(entries){
      const keys=new Set(entries.map(e=>e.key));
      for(const [key,cell] of cells)if(!keys.has(key)){cell.remove();cells.delete(key);}
      entries.forEach(({key,s,failed},index)=>{
        let cell=cells.get(key);
        if(!cell){
          cell=btn('',()=>{
            if(cell.getAttribute('aria-pressed')==='true')page.flow.setSource(null,'');
            else page.flow.setSource(s.siteId,cell.dataset.name);
          },'source-cell');
          cell.dataset.site=key;
          cells.set(key,cell);
        }
        if(strip.children[index]!==cell)strip.insertBefore(cell,strip.children[index]||null);
        cell.dataset.name=s.site;
        cell.setAttribute('aria-pressed',String(selectedId?selectedId===key:s.site===selectedName));
        cell.classList.toggle('problem',!!failed);
        const pages=s.pages+'/'+(s.totalPages||'–');
        cell.title=s.site+' · 检索 '+pages+' 页 · 抓取 '+s.read+' 条'+(s.searchClosed?' · 仅首页匹配':'')+' · 点击筛选，再次点击取消';
        cell.setAttribute('aria-label',cell.title);
        if(cell.dataset.summary!==cell.title){
          cell.dataset.summary=cell.title;
          cell.replaceChildren(node('strong','',s.site),node('span','',pages+' 页'),node('span','',s.read+' 条'));
        }
      });
      sync();
      if(!rail.hidden)refresh();
    }
  };
}
function actionMask(s){
  const mask=node('span','source-mask');
  const task=node('span','gate-task',sourceRequirement(s));task.prepend(icon('error'));
  mask.append(node('span','gate-site',s.site),task);return mask;
}
function presentSource(p,el,s){
  const dialog=$('sourceDialog');
  dialog.dataset.job=p.id;
  $('sourceHeading').textContent=sourceRequirement(s);
  $('sourceBody').replaceChildren(el);
  for(const b of el.querySelectorAll('.source-action')){
    if(!b.textContent)b.append(b.title);
  }
  $('sourceBody').append(node('p','hint',p.canRetrySite?
    '完成操作后重试本站，其他网站的结果会保留。':'完成操作后可重新搜索本站。'));
  dialog.showModal();
}
function closeSource(id){
  const dialog=$('sourceDialog');
  if(dialog.dataset.job===id&&dialog.open)dialog.close();
}
$('sourceDialog').onclose=()=>$('sourceBody').replaceChildren();
$('sourceDone').onclick=()=>$('sourceDialog').close();
async function retrySource(page,siteId){
  if(!page.wrap.isConnected||page.concealed)return toast('原搜索已关闭，请重新搜索');
  closeSource(page.id);
  if(view!=='result'||currentId!==page.id)select('result',page.id);
  if(page.canRetrySite&&siteId){
    page.keepSelected=true;
    try{await api.retryWebsite({id:page.id,siteId});}finally{page.keepSelected=false;}
    return;
  }
  // Restored history and one-off test profiles have no running cursor.
  const opts={...page.opts,...(!page.profile&&siteId&&{site:siteId,sources:[siteId]})};
  await search(opts,page.profile);
}
function siteGroups(statuses){
  const bySite=new Map();
  for(const s of statuses){
    const id=s.siteId||s.site;
    let entry=bySite.get(id);
    if(!entry){entry={...s,read:0,errors:0,pages:0,online:0,magnets:0,torrents:0,messages:[],warnings:[]};bySite.set(id,entry);}
    for(const key of ['read','errors','pages','online','magnets','torrents'])entry[key]+=s[key]||0;
    for(const key of ['verifyUrl','ageOrigin','searchUrl','loginSiteId','loginRequired','lastError','searchClosed'])entry[key]||=s[key];
    entry.attempt=Math.max(entry.attempt||1,s.attempt||1);
    entry.warnings.push(...(s.warnings||[]));
    entry.messages.push([s.name,s.message].filter(Boolean).join(' · '));
    if(entry.messages.length>1)entry.totalPages=entry.totalPages&&s.totalPages?entry.totalPages+s.totalPages:0;
  }
  return [...bySite.values()];
}
function refreshLibraryCards(page){
  page.items=storeUi.ordered('favorites',page.items);
  page.flow.update(page.items);
}
function result(data){
  if(data.opts?.mix)return mixView.update(data);
  const p=pages.get(data.id);if(!p)return;
  const changed=!!p.concealed!==!!data.concealed;
  p.concealed=!!data.concealed;
  if(p.concealed){p.tab.hidden=true;closeSource(data.id);}
  p.canRetrySite=data.canRetrySite;
  const finished=data.final;
  const issues=p.personal?[]:searchReport.issues(data);
  p.warn.hidden=!issues.length;
  if(issues.length){
    const opts=p.opts,fields={all:'综合',title:'片名',actor:'演员',series:'系列',tag:'标签'};
    const condition=[p.profile?.name||sites.find(s=>s.id===opts.site)?.name||(opts.board?'榜单':opts.recent?'近期更新':'已启用网站'),
      fields[opts.field]||opts.field,opts.genre,opts.region,opts.max&&(opts.limitScope==='site'?'每站':'合计')+opts.max+' 部',
      opts.dedupe?'去重':'',data.savedAt?'历史结果':''].filter(Boolean).join(' · ');
    p.report={issues,version:'v'+appVersion,time:new Date(data.savedAt||Date.now()).toLocaleString('zh-CN'),
      keyword:searchReport.clean(opts.keyword),condition:searchReport.clean(condition),total:data.items.length,scanned:data.scanned};
    p.warn.title=issues[0].code+' · 查看本机报告，未开启上传';
  }else p.report=null;
  p.hasMore=finished&&data.hasMore&&!data.stopped;
  p.nextSites=new Set(p.hasMore?data.statuses.filter(s=>s.hasMore!==false).map(s=>s.siteId):[]);
  syncContinuation(p);
  p.stop.hidden=finished;p.retry.hidden=!finished;p.light.hidden=p.offline.hidden=!finished||!data.items.length;
  setProgress(p,data);
  const magnets=data.items.reduce((n,i)=>n+i.magnets.length,0);
  const shares=data.items.reduce((n,i)=>n+(i.shares?.length||0),0);
  const summary=data.error||(p.personal?'已收藏 '+data.items.length+' 部  ·  '+(protection.enabled?'已加密保存':'自动保存到本机'):
    (data.savedAt?'上次结果 · '+dateLabel(data.savedAt):data.stopped?'已停止':data.queued?'排队中':data.hasMore?'本批完成':finished?'采集结束':'正在采集')+'  ·  扫描 '+data.scanned+' 部')+'  ·  磁链 '+magnets+'  ·  网盘 '+shares;
  const regular=!p.personal&&!p.opts.recent&&!p.opts.board;
  p.status.replaceChildren();
  if(regular){
    const online=data.items.filter(i=>i.streams?.length).length;
    const seeds=data.items.reduce((total,i)=>total+(i.torrents?.length||0),0);
    p.totals.hidden=false;
    p.totals.classList.toggle('error',!!data.error);
    p.totals.textContent=summary+(data.error?'':'  ·  在线 '+online+'  ·  种子 '+seeds);
  }else{
    p.status.append(node('strong',data.error?'error':'',summary));
    feedStatus(p,data);
  }
  const grid=node('div','source-grid');
  const catalog=[];
  const sourcesById=new Map(visibleSites().map(site=>[site.id,site]));
  const entries=siteGroups(data.statuses).map(s=>{
    const needsAction=finished&&!data.stopped&&!!(s.ageOrigin||s.verifyUrl||s.loginSiteId||s.loginRequired||s.warnings.some(w=>/^WARN-(LOGIN|VERIFY|ACTION)$/.test(w.code)));
    const failed=needsAction||finished&&!data.stopped&&!!(s.errors||s.warnings.length||s.lastError||!s.read&&!/上限|继续加载/.test(s.message));
    return {key:s.siteId||s.site,s,failed,needsAction};
  }).sort((a,b)=>Number(b.failed)-Number(a.failed));
  for(const {key,s,failed,needsAction} of entries){
    if(s.searchClosed&&s.read)catalog.push(s.site);
    const source=p.profile||sourcesById.get(s.siteId);
    const details=()=>sourceDetails(p,data,s,source,failed,needsAction);
    const item=details();
    item.dataset.site=key;
    if(needsAction){
      s.confirmedLogin=loginCache.get(loginOrigin(source?.url||s.origin))?.state==='confirmed';
      for(const child of item.children)child.inert=true;
      const gate=btn('',()=>presentSource(p,details(),s),'source-gate');
      gate.title=s.site+' · '+sourceRequirement(s);
      gate.setAttribute('aria-label',gate.title);
      gate.append(actionMask(s));
      item.append(gate);
    }
    grid.append(item);
  }
  function sourceDetails(p,data,s,source,failed,needsAction){
    const el=node('div','source-result'+(failed?' problem':''));
    const home=source?.url||s.origin;
    const name=/^https?:\/\//i.test(home||'')?btn(s.site+' ↗',()=>{closeSource(p.id);openUrl(home);},'source-link'):node('strong','source-link',s.site);
    name.title=home||s.site;
    const nums=node('div','source-counts');
    for(const [symbol,label,value] of [['play','在线',s.online],['magnet','磁力',s.magnets],['seed','种子',s.torrents],
        ['papers','检索页数',s.pages+'/'+(s.totalPages||'–')],['cards','抓取条目',s.read]]){
      const metric=node('span','',value);metric.prepend(icon(symbol));
      metric.title=label+' '+value;metric.setAttribute('aria-label',metric.title);nums.append(metric);
    }
    const line=node('div','source-state');
    const problem=s.ageOrigin?'请确认原站的年龄声明':s.warnings[0]?.detail||s.lastError||
      (s.loginSiteId?'登录后重试本站':s.message||'未识别到资源');
    const label=node('span','source-detail',failed?problem:data.stopped?'已停止':
      finished?(s.searchClosed?'原站搜索关闭，仅按首页标题匹配':'正常')+(s.attempt>1?' · 第 '+s.attempt+' 次':''):s.message||'检索中');
    label.title=s.messages.join('\n')+(failed?'\n'+problem:'');
    line.append(label);
    function action(title,iconName,handler,style=''){
      const button=btn('',()=>{
        if(!style.includes('result-login'))closeSource(p.id);
        return handler();
      },'source-action '+style,iconName);
      button.title=title;button.setAttribute('aria-label',title);
      line.append(button);return button;
    }
    if(finished&&!data.stopped&&source&&(s.loginSiteId||s.loginRequired||s.warnings.some(w=>w.code==='WARN-LOGIN'))){
      const login=action('登录原站','lock',()=>manageSiteLogin(source,'open',login),'check-site result-login');
    }
    if(finished&&!data.stopped&&s.verifyUrl)
      action(s.warnings.some(w=>w.code==='WARN-HTTP-403')?'检查原站':s.warnings.some(w=>w.code==='WARN-ACTION')?'前往原站操作':'前往验证','globe',()=>verifySearch(p,s),'check-site result-verify');
    else if(failed&&/^https:\/\//.test(s.searchUrl||''))
      action('打开原站搜索页','globe',()=>verifySearch(p,{...s,verifyUrl:s.searchUrl}),'check-site');
    if(failed||needsAction){
      if(!p.opts.board){
        async function retryOne(confirmAge){
          retry.disabled=true;
          if(declare)declare.disabled=true;
          try{
            if(confirmAge&&!await api.declareAge({id:data.id,siteId:s.siteId}))return;
            await retrySource(p,s.siteId);
          }catch(e){toast(e);}finally{
            retry.disabled=false;
            if(declare)declare.disabled=false;
          }
        }
        const declare=s.ageOrigin&&!data.savedAt&&s.siteId?btn('本人确认',()=>retryOne(true),'source-action source-declare'):null;
        if(declare){
          declare.title='查看 '+s.ageOrigin+' 的年龄声明，仅本人可确认';
          line.append(declare);
        }
        const retry=action('仅重试此网站','refresh',()=>retryOne(false),'source-retry');
      }else action('重新读取榜单','refresh',()=>p.retry.click());
      const details=searchReport.issues({...data,statuses:data.statuses.filter(row=>s.siteId?row.siteId===s.siteId:row.site===s.site)});
      action('查看本站报错详情','error',()=>showWarnings({...p.report,issues:details,
        keyword:searchReport.clean(p.opts.keyword),version:'v'+appVersion,
        condition:p.report?.condition||s.site,time:p.report?.time||new Date().toLocaleString('zh-CN'),
        total:data.items.length,scanned:data.scanned},issue=>verifySearch(p,issue)),'source-alert');
    }else if(source)action('前往网站库编辑「'+s.site+'」','settings',()=>jumpToSite(s.siteId,p.profile),'source-edit');
    el.append(name,nums,line);return el;
  }
  if(grid.childElementCount)p.status.append(grid);
  p.rail?.update(entries.filter(({s})=>s.read>0));
  if(catalog.length)p.status.append(node('span','hint',catalog.join('、')+' 的站内搜索已关闭，仅显示首页匹配的标题。'));
  p.tailIds=null;
  if(p.hasMore){
    const last=new Map(data.statuses.filter(s=>s.hasMore!==false).map(s=>[s.siteId,s.pages]));
    p.tailIds=new Set(data.items.filter(i=>i.sourcePage&&i.sourcePage===last.get(i.sources?.[0]?.siteId)).map(i=>i.id));
  }
  p.total=data.items.length;
  p.collecting=!finished;
  p.items=data.items;
  p.flow.setFavorites(data.favoriteIds||[]);
  if(p.personal)refreshLibraryCards(p);
  else p.flow.update(data.items);
  if(finished){
    if(p.waitFrom){
      const {siteId,count}=p.waitFrom;
      p.waitFrom=null;
      if(siteId===p.scope&&p.visible.length<=count){
        // Duplicate or filtered batches can leave the scroll position pinned.
        p.emptyBatches=(p.emptyBatches||0)+1;
        p.scrollDirty=true;
      }else p.emptyBatches=0;
      syncContinuation(p);
    }
    p.tailCount=p.tailIds?p.visible.reduce((n,id)=>n+Number(p.tailIds.has(id)),0):0;
    scheduleContinuation(p);
  }
  if(finished&&view==='companion')room.refresh(data.id);
  if(changed){
    if(p.concealed&&view==='result'&&currentId===data.id)returnToSearch();
    else moduleNavigation();
  }
}
let savedPath='';
async function savePage(id,offline){
  if(id==='favorites'&&protection.enabled&&!confirm('导出的文件不受收藏密码保护，任何能读取文件的人都可以查看。继续导出？'))return;
  const d=$('exportDialog');savedPath='';
  $('progress').removeAttribute('value');$('progress').hidden=false;$('reveal').hidden=true;
  $('cancelExport').textContent='取消';$('exportText').textContent='选择保存位置…';d.showModal();
  try{
    const r=await api.export({id,offline,itemIds:pages.get(id).visible});if(!r)return d.close();
    savedPath=r.path;$('reveal').hidden=false;
    $('exportText').textContent=(r.failed?r.failed+' 张图片未能保存，详见 library.json。':'导出完成。')+r.path;
  }catch(e){$('exportText').textContent=errorText(e);}
  finally{$('progress').hidden=true;$('cancelExport').textContent='关闭';}
}
$('exportDialog').oncancel=()=>api.abortExport();
$('cancelExport').onclick=()=>{if(!$('progress').hidden)api.abortExport();else $('exportDialog').close();};
$('reveal').onclick=()=>api.reveal(savedPath);
api.listen((key,data)=>{
  if(key==='quickCapacity')return quickCapacity(data);
  if(key==='siteLogin')updateSiteLogin(data);
  if(key==='localProgress')localLibraryUi.progress(data);
  if(key==='companion')room.receive(data);
  if(key==='screen')theater.receive(data);
  if(key==='theaterLink')theater.followPlayerLink(data);
  if(key==='showIntro')theater.demonstrate(data);
  if(key==='returnToTheater')select(pages.has(currentId)?'result':'home');
  if(key==='playlistCleared'||key==='libraryLocked')mediaQueue?.invalidate();
  if(key==='libraryLocked'){exchange.clearProtected();libraryLocked(data);room.locked();}
  if(key==='notice')toast(data);
  if(key==='focus'){
    if(data==='address')$('address').select();
    else {select('home');$('keyword').select();}
  }
  if(key==='browser')updateBrowser(data);
  if(key==='browserCleared')resetBrowser();
  if(key==='result')result(data);
  if(key==='favorites'){
    showFavoriteCount(data.count);
    for(const [id,ids] of data.pages)pages.get(id)?.flow.setFavorites(ids);
  }
  if(key==='history')showHistory(data);
  if(key==='magnet')openPlayer(data.uri,data.magnets);
  if(key==='playback')playbackStatus(data);
  if(key==='webPlayer')sitePlayerStatus(data);
  if(key==='export'){
    $('progress').max=data.total||1;$('progress').value=data.done;
    $('exportText').textContent='保存图片 '+data.done+' / '+data.total+'　失败 '+data.failed;
  }
});
window.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]'))return;
  if(e.key==='Escape'&&isUtility(view)&&!document.fullscreenElement){e.preventDefault();return backFromUtility();}
  if(e.ctrlKey&&e.key==='l'){e.preventDefault();select('browser');$('address').select();}
  if(e.ctrlKey&&e.key==='k'){e.preventDefault();select('home');$('keyword').select();}
});
window.addEventListener('DOMContentLoaded',async()=>{
  const init=await api.init();sites=init.sites;templates=init.templates;settings=init.settings;
  $('brandVersion').textContent='v'+init.version;
  const modules=init.components;
  if(modules){
    document.documentElement.dataset.scenes=modules.art?'full':'flat';
    if($('componentStatus'))$('componentStatus').textContent=(modules.player?'本地播放引擎已安装':'播放引擎未安装，仅支持网页播放')+
      '　·　三维场景'+(modules.art?'已安装':'未安装');
    const missing=[!modules.player&&'本地播放引擎',!modules.art&&'三维场景'].filter(Boolean);
    if(missing.length){
      $('roomComponents').textContent=(modules.art?'':'当前为固定机位。')+(modules.player?'':'当前仅支持网页播放器。')+
        '退出后可用分包安装器添加「'+missing.join('」「')+'」。';
      $('roomComponents').hidden=false;
    }
  }
  privacyHidden=!!init.privacyHidden;
  setupPreferences(init);
  setupDiscovery(init);
  navigation.setup();
  if(watchConfig.network?.scanLimit)$('max').value=watchConfig.network.scanLimit;
  if(watchConfig.network)$('quality').value=watchConfig.quality;
  showNetworkConfig();
  $('roomFullscreen').checked=watchConfig.roomFullscreen;
  room.setScenes(init.scenes,init.sceneArt);
  extensionUi.setup(init);
  playlistUi.update(init);
  skinUi.setup(init);
  petUi.update(init);
  document.documentElement.dataset.currentView='home';
  if(init.extensionError)toast(init.extensionError);
  setupSitePresets(init.defaults,init.samples);refreshPrivacy();showFavoriteCount(init.favoriteCount);
  theater.resize();
  renderSites();showHistory(init.history);$('keyword').focus();document.body.dataset.ready='true';
  if(init.siteRecovery){select('sites');toast(init.siteRecovery);}
});
