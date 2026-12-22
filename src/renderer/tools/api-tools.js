'use strict';
window.apiToolsUI=(()=>{
 const call=(op,data={})=>api.apiTools({op,...data});
 const action=(label,fn,cls='outline')=>btn(label,async e=>{
  const b=e.currentTarget;if(b.disabled)return;b.disabled=true;
  try{await fn(e)}catch(err){toast(err)}finally{b.disabled=false}
 },cls);
 function group(titles,initial,change){
  const div=node('div','lg-segment');
  const update=i=>[...div.children].forEach((b,n)=>b.setAttribute('aria-pressed',String(i===n)));
  titles.forEach((title,i)=>div.append(btn(title,()=>{update(i);change(i)})));update(initial);return div;
 }
 const popup=(title,body,approve,extra)=>{
  const modal=node('dialog','lg-dialog'),foot=node('div','row');
  modal.append(node('h2','',title),node('p','',body));if(extra)modal.append(extra);
  foot.append(btn('取消',()=>modal.close(),'outline'),btn(approve,()=>modal.close('ok'),'primary'));
  modal.append(foot);document.body.append(modal);modal.showModal();
  return new Promise(resolve=>{modal.onclose=()=>{modal.remove();resolve(modal.returnValue==='ok')}});
 };
 let packs=[],renderMarket=()=>{},epoch=0,syncFailed=false;
 function packageCounts(){
  return {total:packs.length,pending:packs.filter(p=>!p.installed||p.upgrade).length,
   updates:packs.filter(p=>p.upgrade).length,listed:packs.filter(p=>!p.unlisted).length,syncFailed};
 }
 async function catalog(sync=false){
  const ticket=++epoch;
  try{
   let rows=await call(sync?'sync':'list');
   if(ticket===epoch){packs=rows;if(sync)syncFailed=false}
  }catch(err){
   if(sync){syncFailed=true;toast('API 目录同步失败，保留本地版本')}
   if(!packs.length&&sync)await catalog();
  }
  return packs;
 }
 const seenKey=id=>'lumigarden.api.authorizedPanel.v1.'+id;
 const viewed=new Set(),arrivals=new Set(),pending=new Set();
 let panel;
 function seen(p){
  if(viewed.has(p.id))return true;
  try{return localStorage.getItem(seenKey(p.id))===p.installedVersion}catch{return false}
 }
 async function manage(op,q){
  const next=await call(op,q);epoch++;packs=next;
  if(['install','remove','rollback'].includes(op)){
   viewed.delete(q.id);
   try{localStorage.removeItem(seenKey(q.id))}catch{}
   if(op==='install')arrivals.add(q.id);else arrivals.delete(q.id);
   panel=null;
  }
  renderMarket(op==='install'?q.id:undefined);
  for(const [el,load] of bindings){if(!el.isConnected)bindings.delete(el);else load()}
 }
 function waiting(button,s){
  button.setAttribute('aria-busy','true');button.disabled=true;
  button.textContent=s.method==='tool'?'下载校验中…':'启用中…';
 }
 async function configure(p,s,button){
  const q={id:p.id,token:s.token};
  if(s.granted)return manage('revoke',q);
  const box=node('div','lg-fields'),key=node('input'),limit=node('input');
  let note=s.method==='tool'?'从官方地址下载约 22.58 MiB 的 yt-dlp。通过校验后，本机会将符合规则的公开链接交给工具访问原网站。':
   s.method==='index'?'在本机匹配图片指纹。加载匹配到的缩略图时会访问对应资料来源。':
   p.purpose==='download'?'仅在前序服务未命中时按规则提交当前公开作品链接。':
   p.purpose==='text-search'?'提交搜索文字或提取的场景词。':'会把重新编码的单张图片发送至该服务。';
  if(s.needsKey){
   key.type='password';key.autocomplete='off';key.placeholder='个人 API Key，仅在本机保存';box.append(key);
  }
  if(s.method==='snap'){
   note+=' 成功解析消耗个人点数，授权后可在后台自动尝试。限制按请求次数计算，失败也占用本地次数。';
   limit.type='number';limit.min=1;limit.max=50;limit.value=1;box.append(node('span','','最多允许请求次数'),limit);
  }
  const confirm=await popup('启用 '+s.name,note+'\n'+[s.origin,s.uploadOrigin].filter(Boolean).join(' · '),'同意并启用',box);
  if(!confirm)return;
  if(s.needsKey){if(!key.value.trim())throw Error('请输入密钥');await call('key',{...q,value:key.value.trim()});key.value=''}
  pending.add(s.token);
  waiting(button,s);
  try{await manage('grant',{...q,confirmed:true,limit:Number(limit.value)})}
  catch(err){
   pending.delete(s.token);
   if(button.isConnected){button.textContent='授权';button.removeAttribute('aria-busy')}
   else if(panel?.id===p.id)renderMarket();
   throw err;
  }
  pending.delete(s.token);
 }
 function market(grid,filter,showAll,redraw){
  renderMarket=redraw;
  if(!['all','apis'].includes(filter)){panel=null;return}
  if(filter==='apis'&&!packs.length)grid.append(node('p','lg-note','暂无 API 目录，请点击本地扩展旁的刷新按钮。'));
  for(const p of packs){
   if(filter==='all'&&!showAll&&p.installed&&!p.upgrade)continue;
   const card=node('article','store-card lg-package'),body=node('div','store-info'),bar=node('div','row'),cover=node('div','store-art');
   card.dataset.item=p.id;card.dataset.type='apis';cover.dataset.art='api';
   const img=node('img');img.alt=p.name;
   if(p.coverHash)call('cover',{id:p.id,hash:p.coverHash}).then(src=>{img.src=src;cover.classList.add('is-loaded')}).catch(()=>{img.remove()});
   const count=p.services.filter(s=>s.granted).length;
   cover.append(img);body.append(node('h3','',p.name),node('p','',p.description),
    node('small','lg-note','v'+(p.installedVersion||p.version)+' · '+size(p.size)+(p.installed?' · 已授权 '+count+' / '+p.services.length:'')));
   if(!p.installed||p.upgrade)bar.append(action(p.installed?'更新':'免费安装',async()=>{
    if(await popup(p.name,'安装经签名校验的规则。每项服务均需单独启用，工具组件按需下载。','确认安装')){
     await manage('install',{id:p.id,packageHash:p.sha256,confirmed:true});toast('安装完成，请选择并启用服务');
    }
   },'primary'));
   if(p.installed){
    bar.append(action(p.enabled?'停用包':'启用包',()=>manage('toggle',{id:p.id})));
    if(p.previous)bar.append(action('回退',()=>manage('rollback',{id:p.id})));
    bar.append(action('卸载',async()=>{if(await popup('卸载 '+p.name,'删除本包和授权。已下载影片会保留。','卸载'))await manage('remove',{id:p.id})}));
    const auth=btn('用户授权',()=>{
     viewed.add(p.id);
     try{localStorage.setItem(seenKey(p.id),p.installedVersion)}catch{}
     grid.querySelector('.lg-auth-close')?.click();
     panel={id:p.id,filter:0,scroll:0};
     auth.classList.remove('lg-fresh');auth.querySelector('.lg-new')?.remove();
     const box=grantPanel(p,count,body,auth);card.append(box);
     box.querySelector('.lg-auth-close').focus({preventScroll:true});
    },'primary lg-auth');
    if(!seen(p)){
     auth.classList.add('lg-fresh');
     const badge=node('span','lg-new','NEW');
     if(arrivals.delete(p.id))badge.classList.add('lg-fly');
     auth.append(badge);
    }
    bar.append(auth);
    if(panel?.id===p.id)card.append(grantPanel(p,count,body,auth));
   }
   body.append(bar);card.append(cover,body);grid.append(card);
  }
 }
 function grantPanel(p,count,body,auth){
  const current=panel,box=node('section','lg-panel'),head=node('div','lg-panel-head'),rows=node('div','lg-services');
  body.inert=true;box.setAttribute('aria-label',p.name+' · 用户授权');
  function close(){panel=null;body.inert=false;box.remove();auth.focus({preventScroll:true})}
  const exit=btn('',close,'outline lg-auth-close','close');exit.setAttribute('aria-label','关闭用户授权');
  head.append(node('h3','','用户授权'),exit);
  box.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();close()}};
  const tabs=group(['全部 '+p.services.length,'已授权 '+count,'未授权 '+(p.services.length-count)],current.filter,i=>{
   current.filter=i;current.scroll=0;drawRows();
  });
  box.append(head,node('small','lg-note',p.name+(p.enabled?' · 仅启用你信任的服务':' · 请先启用包')),tabs,rows);
  rows.onscroll=()=>{current.scroll=rows.scrollTop};
  function drawRows(){
   rows.replaceChildren();
   for(const s of p.services){
    if(current.filter===1&&!s.granted||current.filter===2&&s.granted)continue;
    const row=node('div','lg-grant'),left=node('div');
    const detail=s.method==='snap'&&s.granted?'剩余 '+s.remaining+' 次':s.method==='tool'?'本机工具 · 按需下载':s.method==='index'?'本机指纹匹配':s.origin;
    left.append(node('span','',s.name),node('small','lg-note',detail));
    if(s.home)left.append(btn('打开官网 ↗',()=>openUrl(s.home)));
    const right=action(s.granted?'停用':'授权',()=>configure(p,s,right),s.granted?'outline':'primary');
    right.disabled=!p.enabled;
    if(pending.has(s.token)&&!s.granted)waiting(right,s);
    row.append(left,right);rows.append(row);
   }
   if(!rows.childElementCount)rows.append(node('p','lg-note','当前没有对应服务'));
   if(current.scroll)requestAnimationFrame(()=>{rows.scrollTop=current.scroll});
  }
  drawRows();return box;
 }
 const ready=catalog();
 const bindings=new Map(),byCard=new WeakMap();
 const observe=new IntersectionObserver(entries=>{
  for(const e of entries)if(e.isIntersecting){
   observe.unobserve(e.target);byCard.get(e.target)?.visible();
  }
 });
 function attach(card,job,item,controls){
  const previous=byCard.get(card);
  previous?.dispose();
  if(['小说','漫画','novel','comic'].includes(item.kind))return;
  const wrap=node('div','lg-save');controls.append(wrap);
  const button=btn('',()=>start(options[0]),'lg-download');
  const menu=node('div','lg-download-menu');menu.hidden=true;
  const toggle=btn('',()=>expand(menu.hidden),'lg-options','up');
  toggle.title='选择下载来源、清晰度和格式';toggle.setAttribute('aria-label',toggle.title);
  toggle.setAttribute('aria-expanded','false');toggle.hidden=true;
  wrap.append(button,toggle,menu);
  let rev=0,options=[],episode,starting=false,loaded=false;
  function expand(open){
   menu.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
  }
  wrap.onfocusout=e=>{if(!wrap.contains(e.relatedTarget))expand(false)};
  wrap.onkeydown=e=>{if(e.key==='Escape'&&!menu.hidden){e.stopPropagation();expand(false);toggle.focus()}};
  function state(value,tip){
   wrap.dataset.state=value;
   button.disabled=value!=='ready';
   button.setAttribute('aria-busy',String(value==='checking'));
   button.setAttribute('aria-label',tip);
   button.title=wrap.title=tip;
   button.replaceChildren(icon(value==='checking'?'saveChecking':'saveVideo'));
  }
  async function start(s){
   if(!s||starting||!options.includes(s))return;
   const n=rev;
   starting=true;button.disabled=toggle.disabled=true;expand(false);
   try{await call('start',{id:s.id});toast('已加入个人影片库 · 下载')}
   catch(err){toast(err);if(n===rev)load(true)}
   finally{starting=false;if(n===rev){button.disabled=false;toggle.disabled=false}}
  }
  async function load(priority=false){
   const n=++rev;
   expand(false);toggle.hidden=true;toggle.disabled=false;menu.replaceChildren();options=[];
   state('checking','正在查询下载资源');
   await ready;
   if(n!==rev)return;
   if(!wrap.isConnected){loaded=false;bindings.delete(wrap);return}
   loaded=true;
   if(item.private)return state('blocked','隐私内容不提供下载');
   if(!item.url)return state('blocked','当前作品没有可用链接');
   if(!episode&&card.querySelector('.wf-episodes'))return state('blocked','请先选择要下载的分集');
   try{
    const rows=await call('lookup',{job,itemId:item.id,episode,priority});
    if(n!==rev)return;
    if(!rows.length){
     return state('blocked','暂无可下载的直链');
    }
    options=rows;
    const label=s=>[s.service,s.quality,s.format].filter(Boolean).join(' · ');
    state('ready','下载 · '+label(options[0]));
    if(options.length>1){
     for(const s of options)menu.append(action(label(s),()=>start(s)));
     toggle.hidden=false;
    }
   }catch{if(n===rev)state('blocked','下载查询失败，请检查网络和服务授权')}
  }
  function select(e){episode=e.detail;load(true)}
  function mount(){
   if(bindings.has(wrap))return;
   loaded=false;bindings.set(wrap,load);observe.observe(card);
   setTimeout(()=>{
    if(byCard.get(card)?.dispose!==dispose)return;
    observe.unobserve(card);
    if(!loaded&&bindings.has(wrap))load();
   },220);
  }
  function unmount(){
   rev++;bindings.delete(wrap);observe.unobserve(card);
  }
  function dispose(){
   unmount();
   card.removeEventListener('lg-unmounted',unmount);
   card.removeEventListener('lg-episode',select);card.removeEventListener('lg-mounted',mount);
  }
  card.addEventListener('lg-unmounted',unmount);
  card.addEventListener('lg-episode',select);
  card.addEventListener('lg-mounted',mount);
  byCard.set(card,{visible:()=>{if(!loaded)load(true)},dispose});
  state('checking','正在查询下载资源');
  mount();
 }
 const input=$('keyword'),container=$('searchForm'),filtersRow=container.querySelector('.filters');
 const hint=input.placeholder,values=['','',''];let mode=0,sample;
 const picker=node('input');picker.type='file';picker.accept='image/png,image/jpeg,image/webp';picker.hidden=true;
 const browse=btn('选择图片',()=>picker.click(),'outline'),mini=node('img','lg-mini');
 mini.alt='待搜索图片';mini.hidden=browse.hidden=true;
 input.before(mini,browse,picker);
 function changeMode(i){
  values[mode]=input.value;mode=i;input.value=values[i];filtersRow.hidden=!!i;
  input.readOnly=i===1;input.required=i!==1;browse.hidden=i!==1;mini.hidden=i!==1||!sample;
  input.placeholder=[hint,'拖入、粘贴或选择图片','输入片名、演员、剧情、外貌、穿着或动作'][i];
  if(i!==1)input.focus();
 }
 const modes=group(['默认','以图搜图','文字搜图'],0,changeMode);$('visualTabs').append(modes);$('visualTabs').hidden=false;
 function chooseFile(file){
  if(!file||!picker.accept.split(',').includes(file.type)||file.size>5*1024*1024)return toast('请选择 5 MiB 内的 JPEG、PNG 或 WebP');
  sample=file;input.value=file.name;if(mini.src)URL.revokeObjectURL(mini.src);
  mini.src=URL.createObjectURL(file);mini.hidden=false;
 }
 picker.onchange=()=>{chooseFile(picker.files[0]);picker.value=''};
 input.addEventListener('click',()=>{if(mode===1)picker.click()});
 document.addEventListener('paste',e=>{if(mode!==1||view!=='home'||!e.clipboardData.files.length)return;e.preventDefault();chooseFile(e.clipboardData.files[0])},true);
 for(const type of ['dragover','drop'])container.addEventListener(type,e=>{
  if(mode!==1)return;e.stopPropagation();e.preventDefault();if(type==='drop')chooseFile(e.dataTransfer.files[0])
 },true);
 function submit(){
  if(!mode)return false;
  const keyword=input.value.trim();
  if(mode===1&&!sample)toast('请选择图片');else if(!keyword||keyword.length>200)toast('请填写 200 字以内的描述');
  else search({keyword,visual:mode===1?'image-search':'text-search',file:mode===1?sample:null});
  return true;
 }
 const related=keyword=>search({keyword,field:'all',priority:'auto',site:'',dedupe:true,max:watchConfig.network?.scanLimit||120,limitScope:'site'});
 const categories=['综合','演员','影视','新闻'];
 async function results(p,root){
  let selected=0,all=[];
  p.flow={destroy:()=>{all=[]},setMagnetLabel(){},setFavorites(){},viewportIds(){return []},getSource(){return ''}};
  pages.set(p.id,p);p.items=[];p.symbol.textContent='◈';p.state.textContent='搜索中';
  const head=node('div','lg-result-head row'),count=node('span'),grid=node('div','lg-grid');
  const source=node('select'),order=node('select');source.add(new Option('全部来源',''));
  order.add(new Option('相关度优先',''));order.add(new Option('名称排序','title'));
  head.append(group(categories,0,i=>{selected=i;paint()}),count,source,order);
  root.append(head,grid);source.onchange=order.onchange=paint;
  select('result',p.id);
  function paint(){
   const rows=all.filter(r=>(!selected||r.category===categories[selected])&&(!source.value||source.value===r.sources[0].name));
   if(order.value)rows.sort((a,b)=>a.title.localeCompare(b.title,'zh'));
   grid.replaceChildren();count.textContent=rows.length+' 张图片';
   if(!rows.length)grid.append(node('p','lg-note',selected===3?'当前结果中没有带报道出处的新闻。':'未找到匹配图片'));
   for(const item of rows){
    const card=node('article','lg-tile'),image=node('img'),top=node('div','lg-visual'),desc=node('div','lg-details');
    image.loading='lazy';image.alt=item.title;image.src='mhimg://tools/'+item.id;
    top.append(image,btn('搜相关',()=>related(item.title),'outline','search'));
    desc.append(node('small','lg-note',item.sources[0].name+' · '+(item.category||'图片')),node('h3','',item.title));
    if(item.actors.length)desc.append(node('p','','参演 · '+item.actors.join(' / ')));
    if(item.sceneQuery)desc.append(node('small','lg-note','检索线索 · '+item.sceneQuery));
    if(item.license||item.credit)desc.append(node('p','lg-note',[item.credit,item.license,item.author].filter(Boolean).join(' · ')));
    for(const term of [...new Set([...item.actors,...item.tags])].slice(0,9))desc.append(btn(term,()=>related(term),'lg-tag'));
    if(item.url)desc.append(btn('来源 ↗',()=>openUrl(item.url),'lg-tag'));
    card.append(top,desc);grid.append(card);
   }
  }
  try{
   const bytes=p.opts.file?new Uint8Array(await p.opts.file.arrayBuffer()):undefined;
   delete p.opts.file;
   if(!pages.has(p.id))return;
   const r=await call('photo',{mode:p.opts.visual,bytes,text:p.title});
   if(!pages.has(p.id))return;
   all=r.items;p.total=all.length;p.count.textContent=all.length+' 张';
   for(const name of new Set(all.map(a=>a.sources[0].name)))source.add(new Option(name,name));
   p.state.textContent=r.failed?'部分异常':'已完成';
   if(!r.count&&!all.length)p.status.textContent='暂无本机匹配。';
   else if(r.failed)p.status.textContent=r.failed+' 项服务未响应，已保留可用结果。';
   paint();
  }catch(e){p.state.textContent='未完成';p.status.textContent=errorText(e)}
 }
 const size=n=>!n?'—':n<1048576?(n/1024).toFixed(1)+' KiB':(n/1048576).toFixed(1)+' MiB';
 const stamp=n=>n?new Date(n).toLocaleString('zh-CN',{hour12:false}):'—';
 const settingsBox=$('downloadPreferences'),folder=node('span','lg-note'),original=node('input');original.type='checkbox';
 const saveDir=action('更改目录',async()=>setSettings(await call('choose')));
 const originalLabel=node('label');originalLabel.append(original,'保存原片，不应用小窗旋转');
 settingsBox.append(node('strong','','视频下载目录'),folder,saveDir,originalLabel);settingsBox.hidden=false;
 function setSettings(s){folder.textContent=s.folder;original.checked=s.keepOriginal}
 original.onchange=()=>call('prefs',{keepOriginal:original.checked}).then(setSettings).catch(toast);
 let refresh,serial=0;
 const dl=$('downloads'),bar=node('div','lg-dl-toolbar row'),list=node('div');dl.append(bar,list);
 $('downloadStorage').onclick=async()=>{if(await ensureUnlocked())select('downloads')};
 const prefs=q=>call('prefs',q).then(()=>draw(true)).catch(toast);
 async function draw(rebuild=false){
  clearTimeout(refresh);const seq=++serial;
  try{
   const {items,settings:s}=await call('tasks');
   if(seq!==serial||view!=='downloads')return;
   if(rebuild){
    const field=node('select');field.setAttribute('aria-label','下载排序');
    for(const [k,v] of Object.entries({started:'下载时间',finished:'完成时间',title:'文件名',total:'文件大小',site:'来源站',progress:'进度'}))field.add(new Option(v,k));
    field.value=s.sort;field.onchange=()=>prefs({sort:field.value});
    bar.replaceChildren(node('h2','','下载'),group(['卡片','列表'],s.mode==='list'?1:0,n=>prefs({mode:n?'list':'cards'})),field,btn(s.asc?'↑ 升序':'↓ 降序',()=>prefs({asc:!s.asc}),'outline'),action('打开下载目录',()=>call('folder')));
   }
   const value=r=>s.sort==='title'&&r.file?r.file.split(/[\\/]/).pop():r[s.sort];
   items.sort((a,b)=>{
    const x=value(a),y=value(b),missing=v=>v==null||v===''||s.sort==='total'&&!v;
    if(missing(x)||missing(y))return Number(missing(x))-Number(missing(y))||b.started-a.started;
    return (s.asc?1:-1)*(typeof x==='number'?x-y:String(x).localeCompare(y,'zh',{numeric:true}))||b.started-a.started;
   });
   list.className=s.mode==='list'?'lg-lines':'lg-grid';
   const existing=new Map([...list.children].map(c=>[c.dataset.id,c]));
   if(!items.length){list.replaceChildren(node('p','lg-note','暂无下载。可从搜索结果的影片卡片开始下载。'));return}
   for(const [i,r] of items.entries()){
    let row=existing.get(r.id);existing.delete(r.id);
    if(!row){row=node('article','lg-tile');row.dataset.id=r.id}
    const v=JSON.stringify([s.mode,r.state,r.error,r.progress,r.speed,r.received]);
    if(row.dataset.v!==v){
     row.dataset.v=v;const desc=node('div','lg-details'),buttons=node('div','row'),pct=node('progress');
     const label={running:'下载中',waiting:'排队中',rotating:'正在处理',done:'已完成',failed:'下载失败'}[r.state];
     pct.max=100;pct.value=r.progress;
     desc.append(node('strong','',r.title),node('small','lg-note',r.site+' · '+stamp(r.started)),pct,node('small','lg-note',[label,r.progress+'%',size(r.total),r.speed?size(r.speed)+'/s':'',r.warning||r.error].filter(Boolean).join(' · ')));
     const opts={id:r.id};
     if(r.state==='done')buttons.append(action('播放',async()=>{await call('play',opts);openPlayer();playLocalSelection()},'primary'),action('定位',()=>call('folder',opts)));
     buttons.append(action('详情',async()=>{
      const fields=node('div','lg-fields');
      for(const [k,val] of [['来源站',r.site],['下载服务',r.service],['下载时间',stamp(r.started)],['完成时间',stamp(r.finished)],['作品链接',r.source],['原始下载链接',r.original],['文件',r.file]])if(val)fields.append(node('div','',k+'　'+val));
      if(await popup(r.title,'下载详情','复制原始链接',fields)){await navigator.clipboard.writeText(await call('link',opts));toast('已复制')}
     }));
     row.replaceChildren();
     if(s.mode==='cards'&&r.state==='done'){
      const img=node('img');img.src='mhimg://tools/'+r.id+'?download=1';img.loading='lazy';img.alt=r.title;row.append(img)
     }
     row.append(desc,buttons)
    }
    if(list.children[i]!==row)list.insertBefore(row,list.children[i]||null)
   }
   existing.forEach(el=>el.remove());
   if(items.some(r=>!['done','failed'].includes(r.state)))refresh=setTimeout(()=>draw(),850)
  }catch(e){if(view==='downloads')toast(e)}
 }
 function rotation(f){
  const {root,video}=f,panel=node('div','lg-turn'),hint=node('span');
  let angle=0,timer,key;
  function tuck(){panel.classList.add('fold')}
  function reveal(){panel.classList.remove('fold');clearTimeout(timer);timer=setTimeout(tuck,5000)}
  function rotate(delta){
   angle=delta?(angle+delta+360)%360:0;
   root.style.setProperty('--lg-angle',angle+'deg');root.classList.toggle('lg-portrait',angle%180!==0);
   api.screenControl({id:f.id,cmd:'rotate',value:angle}).catch(toast);reveal()
  }
  for(const [text,d] of [['左转',-90],['右转',90],['复位',0]])panel.append(btn(text,()=>rotate(d)));
  const fold=btn('›',()=>panel.classList.contains('fold')?reveal():tuck());fold.title='收起或展开旋转工具';panel.append(fold,hint);
  panel.onpointerenter=panel.onfocusin=reveal;panel.onpointerleave=()=>{clearTimeout(timer);timer=setTimeout(tuck,5000)};
  for(const k of ['pointerdown','dblclick','click'])panel.addEventListener(k,e=>e.stopPropagation());
  let likelyPortrait=false;
  function orientation(){
   const portrait=video.videoHeight>video.videoWidth;
   const sideways=likelyPortrait&&video.videoWidth>video.videoHeight;
   hint.textContent=portrait?'竖屏':sideways?'试转向':'';
   hint.title=sideways?'作品标为竖屏，但视频为横向。若画面侧倒，请试试左转或右转。':'';
  }
  video.addEventListener('loadedmetadata',orientation);
  f.rotateInfo=data=>{
   if(key&&key!==data.rotationKey){angle=0;root.style.setProperty('--lg-angle','0deg');root.classList.remove('lg-portrait')}
   key=data.rotationKey;likelyPortrait=/竖屏|直拍|纵向|portrait|vertical|9[:：]16/i.test(data.title||'');orientation();
  };
  root.append(panel);reveal();
  const sizing=new ResizeObserver(([entry])=>{
   root.style.setProperty('--lg-height',entry.contentRect.height+'px');
   root.style.setProperty('--lg-width',entry.contentRect.width+'px');
  });sizing.observe(root)
 }
 function lock(){serial++;clearTimeout(refresh);list.replaceChildren();document.querySelectorAll('.lg-dialog').forEach(d=>d.close());for(const [id,p] of pages)if(p.opts.visual)closePage(id);if(view==='downloads')select('home')}
 return {market,catalog,packageCounts,attach,rotation,results,submit,lock,view(next){
  clearTimeout(refresh);if(next==='settings')call('settings').then(setSettings).catch(toast);
  if(next==='downloads')draw(true);
 }};
})();
