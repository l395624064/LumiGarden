'use strict';

const extensionUi = (() => {
  const root = $('extensions');
  const manualPanel = $('manualPanel');
  const dates = new Intl.DateTimeFormat('zh-CN',{
    year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false
  });
  const number = n => Number(n||0).toLocaleString('zh-CN');
  function graphic(name) {
    const svg = icon(name);
    svg.setAttribute('aria-hidden','true');
    return svg;
  }
  function button(id,label,fn,cls,ico) {
    const b=btn(label,fn,cls,ico);
    b.id=id;
    return b;
  }
  const content=node('div','extension-content');
  const heading=node('div','row extension-heading');
  const history=node('section','extension-history');
  history.id='extensionHistory';history.hidden=true;
  const total=node('span','extension-count','0');
  const toggle=button('extensionToggle','已安装',()=>{
    history.hidden=!history.hidden;
    toggle.setAttribute('aria-expanded',String(!history.hidden));
    if(!history.hidden)renderList();
  },'outline','stack');
  toggle.setAttribute('aria-expanded','false');
  toggle.setAttribute('aria-controls',history.id);
  toggle.append(total,graphic('down'));
  heading.append(node('h1','','扩展中心'),guideButton('pack','打包手册'),toggle);
  const drop=node('div','extension-drop');
  drop.id='extensionDrop';
  drop.setAttribute('role','group');
  drop.setAttribute('aria-label','导入 ZIP 扩展包');
  const artwork=node('span','extension-art');
  artwork.setAttribute('aria-hidden','true');
  artwork.append(graphic('globe'),graphic('companion'),node('span','','ZIP'));
  const prompt=node('h2','','从本地导入');
  const hint=node('p','hint','拖入网站库、片单库、热榜卡包、网络收藏、场景或皮肤 ZIP。加密包会提示输入密码，兼容旧版 .lgbackup 备份。');
  hint.id='extensionHint';
  const pick=button('extensionImport','导入扩展',()=>install(),'primary','plus');
  pick.setAttribute('aria-describedby',hint.id);
  const spinner=graphic('loading');
  spinner.classList.add('extension-spinner');
  const description=node('div','extension-copy');
  description.append(prompt,hint);drop.append(artwork,description,pick,spinner);

  const feedback=node('div','extension-report');
  feedback.id='extensionReport';
  feedback.hidden=true;
  const reportHead=node('div','row'),summary=node('h3'),results=node('ul','extension-results');
  summary.setAttribute('role','status');
  const dismiss=button('extensionDismiss','',()=>{report([]);pick.focus();},'','close');
  dismiss.setAttribute('aria-label','关闭导入报告');
  reportHead.append(summary,dismiss);
  feedback.append(reportHead,results);

  const installed=node('div','extension-installed');
  const count=node('span','extension-count'),filter=node('div','extension-filter');
  count.id='extensionCount';
  filter.setAttribute('role','group');
  filter.setAttribute('aria-label','筛选已安装的扩展');
  installed.append(node('h2','','安装记录'),count,filter);
  if(window.LGOfficial!==false)installed.append(button('extensionUpdates','检查更新',()=>storeUi.checkUpdates(),'outline','refresh'));
  const list=node('ul','extension-list');
  list.id='extensionList';
  const empty=node('div','extension-empty');
  empty.append(graphic('stack'),node('span','','还没有安装扩展包'));
  history.append(installed,list,empty);
  content.append(heading,drop,feedback,history);
  root.append(content);

  let busy=false, packages=[], typeFilter='';
  function dragging(value) {
    drop.classList.toggle('is-dragging',value);
    prompt.textContent=busy?'正在检测扩展包…':value?'松开文件，开始检测':'从本地导入';
  }
  async function install(files) {
    if (busy||drop.inert) return;
    busy=true;
    drop.setAttribute('aria-busy','true');
    pick.disabled=true;
    dragging(false);
    try {
      if (files) await importPackages(files);
      else await importPackages();
    } catch (e) {
      report([{name:'导入扩展包',status:'error',message:errorText(e)}]);
    } finally {
      busy=false;
      drop.setAttribute('aria-busy','false');
      pick.disabled=false;
      dragging(false);
    }
  }

  // Keep a dropped file from becoming the renderer's new location. Only
  // import over this page, never through a modal or on an unrelated tab.
  const hasFiles = e => Array.from(e.dataTransfer?.types||[]).includes('Files') || !!e.dataTransfer?.files?.length;
  const accepts = e => !busy && !drop.inert && !$('store').hidden && drop.contains(e.target) && !document.querySelector('dialog[open]');
  document.addEventListener('dragover',e=>{
    if (!hasFiles(e) && !root.contains(e.target)) return;
    e.preventDefault();
    const allowed=hasFiles(e)&&accepts(e);
    if (e.dataTransfer) e.dataTransfer.dropEffect=allowed?'copy':'none';
    if (drop.classList.contains('is-dragging')!==allowed) dragging(allowed);
  });
  drop.addEventListener('dragleave',e=>{if (!drop.contains(e.relatedTarget)) dragging(false);});
  window.addEventListener('dragend',()=>dragging(false));
  document.addEventListener('drop',e=>{
    if (!hasFiles(e) && !root.contains(e.target)) return;
    e.preventDefault();
    dragging(false);
    if (!accepts(e)) return;
    const files=Array.from(e.dataTransfer?.files||[]);
    if (files.length) {
      $('store').scrollTop=0;
      install(files);
    }
  });

  const types={sites:'网站库',scenes:'场景',skins:'皮肤',playlists:'片单库',charts:'豆瓣热榜',favorites:'网络收藏'};
  function quantity(item) {
    return number(item.count)+(item.type==='skins'?' 套皮肤':item.type==='scenes'?' 个场景':item.type==='sites'?' 个网站':item.type==='playlists'?' 个片单':item.type==='charts'?' 个卡包':' 项');
  }
  function report(items=[]) {
    const totals={installed:0,duplicate:0,error:0};
    const labels={installed:'已安装',duplicate:'重复，已跳过',error:'安装失败'};
    const fragment=document.createDocumentFragment();
    for (const item of items) {
      const key=Object.hasOwn(labels,item.status)?item.status:'error';
      totals[key]++;
      const row=node('li','extension-result');
      row.dataset.status=key;
      const name=node('strong','',item.name||'未命名扩展包');
      const text=node('div','extension-detail');
      text.append(name);
      if (item.message) text.append(node('span','',item.message));
      row.append(graphic(({installed:'complete',duplicate:'empty',error:'error'})[key]),text,
        node('span','extension-outcome',labels[key]+(key==='installed'?' · '+quantity(item):'')));
      if(key==='installed'&&item.resourceIds?.length){
        const path=node('span','extension-path',storeArrival.path(item.type));
        path.dataset.installedRoute=item.type;
        text.append(path);
      }
      if(key==='error')faultReports.offer(text,faultReports.zip(item.message),item.message);
      fragment.append(row);
    }
    summary.textContent=['安装成功 '+totals.installed,'重复 '+totals.duplicate,'失败 '+totals.error].join('  ·  ');
    results.replaceChildren(fragment);
    results.scrollTop=0;
    feedback.hidden=!items.length;
    if (totals.installed && typeFilter) {typeFilter='';renderList();}
  }
  for (const [key,label] of Object.entries({'':'全部',...types})) {
    const b=btn(label,()=>{typeFilter=key;renderList();});
    b.dataset.kind=key;
    filter.append(b);
  }
  function timestamp(at) {
    const time=new Date(at);
    return Number.isFinite(time.getTime())?dates.format(time):'—';
  }
  let upgrades=new Map();
  function setUpdates(items){
    upgrades=new Map(items.map(item=>[item.upgrade,item]));
    if(!history.hidden)renderList();
  }
  function confirmAction(item,op){
    if(busy||drop.inert)return;
    const back=op==='rollback';
    const modal=node('dialog','exchange extension-confirm');
    const title=node('h2','',back?'回退扩展':'卸载扩展');
    const action=back?'回退到'+(item.previousVersion?' v'+item.previousVersion:'上个版本'):'卸载';
    const footer=node('div','row');
    const cancel=btn('取消',()=>modal.close(),'outline');
    const approve=btn('确认'+(back?'回退':'卸载'),()=>modal.close('apply'),'primary');
    footer.append(cancel,approve);
    modal.append(title,node('p','','确定要'+(back?'将':'')+'「'+item.name+'」'+(back?action:'从本机卸载')+'吗？'),
      node('p','hint',back?'将恢复上次覆盖的内容，并移除本次新增的项目。当前版本不会保留。':
        '将移除本次安装的 '+quantity(item)+' 和关联的回退记录，其他扩展和导出的文件会保留。'),footer);
    modal.setAttribute('aria-label',title.textContent);
    modal.onclose=async()=>{
      modal.remove();
      if(modal.returnValue!=='apply'||busy||drop.inert)return;
      busy=drop.inert=list.inert=true;
      try{
        const result=await api.manageExtension({op,id:item.id});
        upgrades.clear();
        playlistUi.update(result);
        if(item.type==='charts')chartView.update(result);
        installedPackages(result);
        report([]);
        toast('「'+item.name+'」已'+(back?'回退':'卸载'));
      }catch(e){toast(errorText(e));}
      finally{busy=drop.inert=list.inert=false;}
    };
    document.body.append(modal);modal.showModal();cancel.focus();
  }


  function renderList() {
    const rows=typeFilter?packages.filter(item=>item.type===typeFilter):packages;
    total.textContent=number(packages.length);
    count.textContent=number(rows.length);
    filter.hidden=new Set(packages.map(item=>item.type)).size<2;
    for (const b of filter.children) b.setAttribute('aria-pressed',String(b.dataset.kind===typeFilter));
    const fragment=document.createDocumentFragment();
    for (const item of rows) {
      const row=node('li','extension-item');
      row.dataset.type=item.type;
      const badge=node('span','extension-badge');
      badge.append(graphic(item.type==='skins'?'skin':item.type==='scenes'?'companion':item.type==='playlists'?'playlist':item.type==='charts'?'chart':'globe'));
      const info=node('div','extension-detail');
      info.append(node('strong','',item.name),node('span','',types[item.type]||'扩展包'));
      if(item.asset?.authors?.length&&Array.isArray(item.asset.features)&&Array.isArray(item.asset.requirements))
        info.append(assetDetails(item.type,item.asset));
      const time=node('time','','导入于 '+timestamp(item.at));
      row.append(badge,info,node('span','extension-quantity',quantity(item)),time);
      if(item.managed){
        const actions=node('div','extension-actions');
        const available=upgrades.get(item.id);
        if(available&&window.LGOfficial!==false)actions.append(btn('更新至 v'+available.version,()=>storeUi.upgrade(item),'primary'));
        if(item.canRollback)actions.append(btn('回退'+(item.previousVersion?' v'+item.previousVersion:''),()=>confirmAction(item,'rollback'),'outline'));
        actions.append(btn('卸载',()=>confirmAction(item,'remove'),'outline'));
        row.append(actions);
      }else info.append(node('span','','旧版安装记录 · 覆盖安装新版后可管理'));
      fragment.append(row);
    }
    list.replaceChildren(fragment);
    list.hidden=!rows.length;
    empty.hidden=!!rows.length;
  }
  function update(extensions=[]) {
    packages=extensions.slice().sort((a,b)=>new Date(b.at)-new Date(a.at));
    $('store').dispatchEvent(new Event('extensions-changed'));
    if (!packages.some(p=>p.type===typeFilter)) typeFilter='';
    renderList();
  }

  // Keep the original strings for copying, separate from highlighted text.
  let chapters=[], selected=0, visible=[];
  const tools=node('div','manual-tools');
  const field=node('div','manual-field'),search=node('input');
  search.type='search';search.id='manualSearch';search.autocomplete='off';search.spellcheck=false;
  search.placeholder='搜索目录和正文';
  search.setAttribute('aria-label',search.placeholder);
  field.append(graphic('search'),search);
  const copy=button('manualCopy','复制本节',()=>copyText('section'),'outline');
  const copyAll=button('manualCopyAll','复制全部',()=>copyText('all'),'primary','stack');
  tools.append(field,copy,copyAll);
  const layout=node('div','manual-layout'),toc=node('div','manual-toc');
  toc.id='manualToc';
  toc.setAttribute('role','navigation');
  toc.setAttribute('aria-label','手册目录');
  const article=node('article','manual-article'),manualTitle=node('h3'),text=node('pre');
  const header=node('div','manual-header');
  const sample=button('manualCopyExample','复制示例',()=>copyText('example'),'outline');
  let exampleText='';
  manualTitle.id='manualTitle';
  text.id='manualText';
  text.tabIndex=0;
  text.setAttribute('aria-labelledby',manualTitle.id);
  const packGuide=guideButton('pack','打包手册');
  const actions=node('div','row manual-actions');
  actions.append(sample,packGuide);
  header.append(manualTitle,actions);
  article.append(header,text);
  layout.append(toc,article);
  const bottom=node('div','manual-bottom'),status=node('span');
  status.id='manualStatus';status.setAttribute('role','status');
  const prev=button('manualPrevious','上一节',()=>step(-1),'','left');
  const next=button('manualNext','下一节',()=>step(1));
  next.append(graphic('right'));
  bottom.append(status,prev,next);
  manualPanel.append(tools,layout,bottom);
  function markText(value) {
    const query=search.value.trim().toLowerCase();
    const fragment=document.createDocumentFragment(),examples=[];
    let remaining=300;
    function highlight(parent,part){
      const source=part.toLowerCase();
      let start=0;
      while(query&&remaining>0){
        const i=source.indexOf(query,start);
        if(i<0)break;
        parent.append(part.slice(start,i),node('mark','',part.slice(i,i+query.length)));
        start=i+query.length;
        remaining--;
      }
      parent.append(part.slice(start));
    }
    // Keep the original Markdown in textContent. Never render author-provided HTML.
    const marker=raw=>{const span=node('span','',raw);span.hidden=true;return span;};
    let start=0;
    for(const m of value.matchAll(/^### (.+)$|^\x60{3}(\w+)\n([\s\S]*?)\n\x60{3}$/gm)){
      highlight(fragment,value.slice(start,m.index));
      if(m[1]){
        const heading=node('span','manual-heading');
        heading.setAttribute('role','heading');
        heading.setAttribute('aria-level','4');
        highlight(heading,m[1]);
        fragment.append(marker('### '),heading);
      }else{
        const block=node('code','manual-code');
        highlight(block,m[3]);
        fragment.append(marker(m[0].slice(0,m[2].length+4)),block,marker(m[0].slice(-4)));
        examples.push(m[3]);
      }
      start=m.index+m[0].length;
    }
    highlight(fragment,value.slice(start));
    exampleText=examples.length===1?examples[0]:'';
    sample.hidden=!exampleText;
    text.replaceChildren(fragment);
  }
  function selectChapter(index) {
    selected=index;
    const chapter=chapters[index];
    const position=visible.indexOf(index);
    for (const [i,b] of [...toc.children].entries()) {
      b.setAttribute('aria-current',String(i===position));
      if (i===position) b.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    packGuide.hidden=!chapter?.topic||chapter.topic==='pack';
    copy.disabled=!chapter;
    copyAll.disabled=!chapters.length;
    prev.disabled=position<=0;next.disabled=position<0||position>=visible.length-1;
    manualTitle.textContent=chapter?.title||(chapters.length?'没有匹配的章节':'使用手册');
    markText(chapter?.text||(chapters.length?'请更换关键词，或清空搜索框查看目录。':'手册暂时不可用。'));
    text.scrollTop=Math.max(0,(text.querySelector('mark')?.offsetTop||0)-20);
    status.textContent=chapter?(search.value.trim()?'匹配 ':'第 ')+(position+1)+' / '+visible.length+' 节':'';
  }
  function findChapters() {
    const q=search.value.trim().toLowerCase();
    visible=[];
    toc.replaceChildren();
    chapters.forEach(({title,text},index)=>{
      if (q&&!title.toLowerCase().includes(q)&&!text.toLowerCase().includes(q)) return;
      visible.push(index);
      const b=btn('',()=>selectChapter(index),'manual-chapter');
      b.append(node('span','',String(index+1).padStart(2,'0')),node('span','',title.replace(/^\d+\s+/,'')));
      b.setAttribute('aria-controls','manualText');
      toc.append(b);
    });
    selectChapter(visible.includes(selected)?selected:visible[0]);
  }
  function step(delta) {
    const index=visible[visible.indexOf(selected)+delta];
    if (index!=null) selectChapter(index);
  }
  search.addEventListener('input',findChapters);
  search.addEventListener('keydown',e=>{
    if (e.key==='Enter'&&visible.length) {
      e.preventDefault();
      selectChapter(visible[(visible.indexOf(selected)+(e.shiftKey?-1:1)+visible.length)%visible.length]);
    }
  });
  toc.addEventListener('keydown',e=>{
    if (!['ArrowUp','ArrowDown','Home','End'].includes(e.key)) return;
    e.preventDefault();
    if (e.key==='Home'||e.key==='End') selectChapter(e.key==='Home'?visible[0]:visible.at(-1));
    else step(e.key==='ArrowDown'?1:-1);
    toc.querySelector('[aria-current=true]')?.focus();
  });
  async function copyText(kind) {
    const all=kind==='all',example=kind==='example';
    const parts=all?chapters:[chapters[selected]];
    if (!parts[0] || (example&&!exampleText)) return;
    const value=example?exampleText:parts.map(part=>part.title+'\n\n'+part.text).join('\n\n');
    let copied=false;
    try {await navigator.clipboard.writeText(value);copied=true;}
    catch {
      // Fall back inside the active modal, since the rest of the app is inert.
      const temp=node('textarea','manual-clipboard');
      temp.value=value;
      manualPanel.append(temp);
      temp.select();
      try {copied=document.execCommand('copy');} catch {}
      temp.remove();
      (all?copyAll:example?sample:copy).focus({preventScroll:true});
    }
    status.textContent=copied?'已复制'+(all?'全部手册':example?'示例':'本节')+' · '+number(value.length)+' 字符':'复制失败，请检查剪贴板权限';
  }
  function openGuide(topic){
    // Jump to a stable topic, even if a previous search hid the chapter.
    const index=chapters.findIndex(c=>c.topic===topic);
    if(index<0)return toast('未找到对应的手册章节，请更新使用手册');
    openSettingsPanel('manualPanel');
    selected=index;search.value='';findChapters();
    text.focus({preventScroll:true});
  }
  function guideButton(topic,label='手册'){
    const b=btn(label,()=>openGuide(topic),'creator-guide','papers');
    const title={scenes:'沉浸式场景',skins:'皮肤',playlists:'片单库',sites:'网站库',charts:'豆瓣热榜卡包',pack:'扩展打包'}[topic];
    b.dataset.guide=topic;b.title='打开使用手册 · '+title;
    b.setAttribute('aria-label',b.title);
    b.setAttribute('aria-controls','manualPanel');
    return b;
  }
  function setup({extensions=[],manual=[]}={}) {
    update(extensions);
    chapters=manual;
    $('importSites').before(guideButton('sites'));
    $('roomHeader').querySelector('label').after(guideButton('scenes'));
    $('chartBatch').before(guideButton('charts'));
    $('playlistShop').before(guideButton('playlists'));
    const skin=guideButton('skins');skin.id='skinGuide';
    $('skinExport').before(skin);
    selected=0;search.value='';
    findChapters();
  }
  return {setup,update,report,setUpdates,guideButton,importing:()=>busy};
})();
