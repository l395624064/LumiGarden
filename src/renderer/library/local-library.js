'use strict';

const localLibraryUi = (() => {
  const root = $('localLibrary');
  const batch = 60;
  const names = new Intl.Collator('zh-CN', {numeric:true,sensitivity:'base'});
  const dates = new Intl.DateTimeFormat('zh-CN', {
    year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false
  });
  const number = n => (Number(n)||0).toLocaleString('zh-CN');
  const fold = s => String(s||'').normalize('NFKC').toLowerCase().replaceAll('\\','/');
  let ui, observer, busy='', cancelling=false, generation=0, revision=0;
  let records=[], matches=[], shown=0, frame=0, confirmation;

  function control(id,label,action,cls,ico) {
    const b=btn(label,action,cls,ico);
    b.id=id;
    return b;
  }
  function marker(name) {
    const graphic=icon(name);
    graphic.setAttribute('aria-hidden','true');
    return graphic;
  }
  function fileSize(value) {
    if (!Number.isFinite(value)||value<0) return '—';
    const unit=Math.min(4,Math.floor(Math.log2(Math.max(1,value))/10));
    const size=value/1024**unit;
    return size.toLocaleString('zh-CN',{maximumFractionDigits:1})+' '+['B','KB','MB','GB','TB'][unit];
  }

  const choice=node('dialog','local-choice');
  choice.id='localChoice';
  choice.setAttribute('aria-labelledby','localChoiceTitle');
  const heading=node('div','row'),title=node('h2','','打开本地库');
  title.id='localChoiceTitle';
  const dismiss=control('localChoiceClose','',()=>choice.close(),'','close');
  dismiss.setAttribute('aria-label','关闭');
  heading.append(title,dismiss);
  function mode(id,label,description,ico,fn) {
    const option=control(id,'',()=>{choice.close();fn();},'local-option');
    const symbol=node('span','local-symbol'),copy=node('span','local-option-copy');
    symbol.append(marker(ico));
    copy.append(node('strong','',label),node('span','',description));
    option.append(symbol,copy,marker('right'));
    return option;
  }
  const direct=mode('localChoiceAdd','直接打开','选择一个 HTML 文件，加入本地存储并立即打开。','play',add);
  const scan=mode('localChoiceScan','扫描导入','扫描所选磁盘或文件夹中的 HTML 文件，包含子文件夹，自动跳过重复项。','folder',()=>run('scan'));
  choice.append(heading,direct,scan);
  choice.onclose=()=>resizeBrowser();
  document.body.append(choice);
  function choose() {
    if (busy) {
      if (busy==='scan'||busy==='refresh') select('localLibrary');
      return;
    }
    if (!choice.open) {
      choice.showModal();
      direct.focus();
      resizeBrowser();
    }
  }

  function build() {
    if (ui) return;
    const page=node('div','local-content');
    const bar=node('div','local-head'),caption=node('div','local-caption'),count=node('span','local-count');
    count.id='localCount';
    caption.append(node('h1','','本地存储'),count);
    const tools=node('div','local-tools');
    const addButton=control('localAdd','直接打开',add,'primary','plus');
    const scanButton=control('localScan','扫描导入',()=>run('scan'),'outline','folder');
    const refresh=control('localRefresh','检查文件',()=>run('refresh'),'','refresh');
    refresh.title='检查文件是否仍在原位置，并更新修改时间和大小';
    tools.append(refresh,scanButton,addButton);
    bar.append(caption,tools);

    const progressPanel=node('div','local-progress');
    progressPanel.id='localProgress';
    progressPanel.hidden=true;
    const details=node('div','local-progress-info'),phase=node('strong'),stats=node('span');
    details.append(phase,stats);
    details.setAttribute('role','status');
    const cancel=control('localCancel','取消',stop,'outline');
    const meter=node('progress');
    meter.setAttribute('aria-label','本地文件检查进度');
    progressPanel.append(details,cancel,meter);
    const status=node('div','local-status');
    status.id='localStatus';status.hidden=true;
    status.setAttribute('role','status');

    const filters=node('div','local-filters'),field=node('label','local-searchbox');
    const search=node('input');
    search.type='search';search.id='localSearch';search.autocomplete='off';search.spellcheck=false;
    search.placeholder='搜索文件名或路径';
    search.setAttribute('aria-label',search.placeholder);
    search.oninput=()=>{
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>filter(false));
    };
    field.append(marker('search'),search);
    const sort=node('select');sort.id='localSort';sort.setAttribute('aria-label','文件排序');
    for (const [key,label] of [['','默认顺序'],['mtime','最近修改'],['name','文件名'],['size','文件大小']]) sort.add(new Option(label,key));
    sort.onchange=()=>filter(false);
    filters.append(field,sort);
    const list=node('ul','local-list');
    list.id='localList';list.setAttribute('aria-label','已登记的 HTML 文件');
    const empty=node('div','local-empty');
    const more=control('localMore','加载更多',()=>appendRows(batch),'local-more','down');
    more.hidden=true;
    page.append(bar,node('p','hint','仅记录 HTML 文件的位置。移除记录会保留磁盘上的原文件。'),
      progressPanel,status,filters,list,empty,more);
    root.replaceChildren(page);
    ui={list,count,search,sort,filters,empty,more,refresh,addButton,scanButton,progressPanel,phase,stats,cancel,status,meter};
    observer=new IntersectionObserver(events=>{
      if (ui?.more===more && view==='localLibrary' && !more.hidden && events.some(e=>e.isIntersecting&&e.boundingClientRect.height))
        appendRows(batch);
    },{root,rootMargin:'300px 0px'});
    observer.observe(more);
    setBusy(busy);
  }
  function message(text='',failed=false) {
    if (!ui) return;
    const status=ui.status;
    status.hidden=!text;
    status.classList.toggle('is-error',failed);
    status.replaceChildren();
    if (text) status.append(marker(failed?'error':'complete'),node('span','',text));
  }
  function failure(error) {
    if (ui&&view==='localLibrary') message(errorText(error),true);
    else toast('本地文件操作失败，请检查文件位置和访问权限。');
  }
  function setBusy(op) {
    busy=op;
    if (!ui) return;
    ui.addButton.disabled=ui.scanButton.disabled=!!busy;
    ui.refresh.disabled=!!busy||!records.length;
    ui.progressPanel.hidden=busy!=='scan'&&busy!=='refresh';
    ui.empty.hidden=!!matches.length||!ui.progressPanel.hidden;
    for (const b of ui.list.querySelectorAll('.local-remove,.local-private')) b.disabled=!!busy;
  }
  function fileRow(item) {
    const row=node('li','local-row');
    row.classList.toggle('is-missing',!!item.missing);
    const badge=node('span','local-file','HTML');
    badge.setAttribute('aria-hidden','true');
    const info=node('div','local-info'),line=node('div','local-filename');
    const name=item.missing?node('strong','',item.name):btn(item.name,()=>open.click(),'local-title');
    name.title=item.name;
    line.append(name);
    if (item.missing) line.append(node('span','local-missing','文件失效'));
    const path=node('span','local-path',item.path);
    path.title=item.path;
    info.append(line,path);
    const metadata=node('div','local-metadata');
    metadata.append(node('span','',fileSize(item.size)),node('time','',item.mtime?dates.format(item.mtime):'—'));
    const actions=node('div','local-actions');
    const open=btn('打开',async()=>{
      if (open.disabled||busy==='private') return;
      const ticket=generation;
      open.disabled=true;
      try { await openLocalRecord(item.id); }
      catch (e) {
        if (ticket===generation) {
          failure(e);
          // Opening checks the file again and can mark a stale path missing.
          if (view==='localLibrary') void show();
        }
      }
      finally { if (ticket===generation) open.disabled=false; }
    },'local-open','play');
    open.disabled=!!item.missing;
    open.title=item.missing?'文件恢复后，点击「检查文件」更新状态':'打开 HTML 文件';
    open.setAttribute('aria-label','打开 '+item.name);
    const privacy=btn('',()=>markPrivate(item),'local-private','lock');
    privacy.setAttribute('aria-pressed',String(item.private===true));
    privacy.setAttribute('aria-label','私人文件 · '+item.name);
    privacy.title=item.private?'已标记为私人文件，点击取消':'标记为私人文件';
    privacy.disabled=!!busy;
    const remove=btn('移除',()=>confirmRemove(item.id,row,remove),'local-remove');
    remove.title='仅移除本地库中的登记记录';
    remove.setAttribute('aria-label','移除 '+item.name);
    remove.disabled=!!busy;
    actions.append(privacy,open,remove);
    row.append(badge,info,metadata,actions);
    return row;
  }
  function appendRows(amount) {
    const fragment=document.createDocumentFragment();
    const end=Math.min(matches.length,shown+amount);
    while (shown<end) fragment.append(fileRow(matches[shown++]));
    ui.list.append(fragment);
    ui.more.hidden=shown>=matches.length;
    if (!ui.more.hidden) ui.more.replaceChildren(marker('down'),'加载更多 · '+number(shown)+' / '+number(matches.length));
  }
  function filter(preserve) {
    if (!ui) return;
    confirmation=null;
    const terms=fold(ui.search.value).trim().split(/\s+/).filter(Boolean);
    matches=terms.length?records.filter(item=>terms.every(term=>item.search.includes(term))):records.slice();
    const sort=ui.sort.value;
    if (sort==='name') matches.sort((a,b)=>names.compare(a.name,b.name));
    else if (sort) matches.sort((a,b)=>(b[sort]||0)-(a[sort]||0));
    ui.count.textContent=(terms.length?number(matches.length)+' / ':'')+number(records.length)+' 个文件';
    ui.refresh.disabled=!!busy||!records.length;
    ui.filters.hidden=!records.length;
    ui.list.hidden=!matches.length;
    ui.list.replaceChildren();
    ui.empty.hidden=!!matches.length||!ui.progressPanel.hidden;
    if (!matches.length) {
      const blank=!records.length;
      const folder=node('div','local-empty-icon');
      folder.append(marker(blank?'folder':'search'));
      ui.empty.replaceChildren(folder,node('h2','',blank?'还没有导入 HTML 页面':'没有匹配的文件'),
        node('p','hint',blank?'直接打开一个文件，或扫描磁盘和文件夹批量导入。':'试试文件名的一部分，或输入所在文件夹的名称。'));
      if (!blank) ui.empty.append(btn('清除搜索',()=>{ui.search.value='';filter(false);ui.search.focus();},'outline'));
    }
    const limit=preserve?Math.max(shown,batch):batch;
    shown=0;
    appendRows(limit);
  }
  function replaceRecords(list) {
    const seen=new Set();
    records=[];
    for (const item of list) {
      if (privacyHidden&&item.private) continue;
      const key=/^(?:[a-z]:|\\\\)/i.test(item.path)?item.path.toLowerCase().replaceAll('/','\\'):item.path;
      if (seen.has(key)) continue;
      seen.add(key);
      records.push({...item,search:fold(item.name+' '+item.path)});
    }
    filter(true);
  }
  async function markPrivate(item) {
    if (busy) return;
    const ticket=generation;
    setBusy('private');
    try {
      const list=await api.localLibrary({op:'private',id:item.id,value:!item.private});
      if (ticket!==generation) return;
      ++revision;
      ui.list.removeAttribute('aria-busy');
      replaceRecords(list);
      message(item.private?'已取消私人标记。':privacyHidden?'已标记为私人文件并隐藏。':'已标记为私人文件。');
    } catch (e) {
      if (ticket===generation) failure(e);
    } finally {if (ticket===generation) setBusy('');}
  }
  async function show() {
    build();
    const request=++revision;
    ui.list.setAttribute('aria-busy','true');
    if (!records.length) {
      ui.filters.hidden=ui.list.hidden=true;
      ui.empty.textContent='正在读取本地文件列表…';
    }
    try {
      const list=await api.localLibrary({op:'list'});
      if (!ui||request!==revision) return;
      replaceRecords(list);
      return true;
    } catch (e) {
      if (request!==revision) return;
      ui.empty.textContent='';
      failure(e);
    } finally {
      if (request===revision) ui.list.removeAttribute('aria-busy');
    }
  }

  function confirmRemove(id,row,button) {
    if (busy) return;
    confirmation?.remove();
    const prompt=confirmation=node('div','local-confirm');
    const close=()=>{prompt.remove();confirmation=null;button.focus();};
    const cancel=btn('取消',close);
    const remove=btn('确认移除',async()=>{
      if (busy) return;
      const ticket=generation;
      cancel.disabled=remove.disabled=true;
      setBusy('remove');
      try {
        await api.localLibrary({op:'remove',id});
        if (ticket!==generation) return;
        ++revision;
        ui.list.removeAttribute('aria-busy');
        records=records.filter(item=>item.id!==id);
        if (!records.length) ui.search.value='';
        filter(true);
        message('记录已移除，原文件仍保留在磁盘上。');
      } catch (e) {
        if (ticket===generation) {close();failure(e);}
      } finally {if (ticket===generation) setBusy('');}
    },'danger local-confirm-remove');
    prompt.onkeydown=e=>{if (!busy&&e.key==='Escape') close();};
    prompt.append(node('span','','仅移除这条记录，保留磁盘上的原文件。'),cancel,remove);
    row.append(prompt);
    cancel.focus();
  }
  async function add() {
    if (busy) return;
    const ticket=generation;
    setBusy('add');
    try {
      const item=await api.localLibrary({op:'add'});
      if (!item||ticket!==generation) return;
      if (ui) {
        message();
        ui.search.value='';
      }
      await openLocalRecord(item.id);
    } catch (e) {
      if (ticket===generation) {
        failure(e);
        if (view==='localLibrary') void show();
      }
    }
    finally {if (ticket===generation) setBusy('');}
  }
  function progress(info={}) {
    if (!ui||busy!=='scan'&&busy!=='refresh') return;
    ui.phase.textContent=cancelling?'正在取消…':busy==='scan'?'正在扫描…':'正在检查文件…';
    const stats=busy==='scan'?['已检查 '+number(info.visited)+' 个文件夹','发现 '+number(info.found)+' 个 HTML 文件']:
      ['已检查 '+number(info.found)+' 个文件'];
    if (busy==='refresh'&&records.length) {
      ui.meter.max=records.length;
      ui.meter.value=info.found||0;
    } else ui.meter.removeAttribute('value');
    if (info.errors) stats.push(number(info.errors)+' 个无法读取');
    ui.stats.textContent=stats.join(' · ');
    ui.cancel.disabled=cancelling;
  }
  async function stop() {
    if (cancelling||busy!=='scan'&&busy!=='refresh') return;
    const ticket=generation;
    cancelling=true;
    ui.cancel.disabled=true;
    ui.phase.textContent='正在取消…';
    try {await api.localLibrary({op:'cancel'});}
    catch (e) {
      if (ticket===generation&&busy) {
        cancelling=false;ui.cancel.disabled=false;failure(e);
      }
    }
  }
  async function run(op) {
    if (busy) return;
    const ticket=generation;
    if (op==='scan') select('localLibrary');
    build();
    root.scrollTop=0;
    confirmation?.remove();confirmation=null;
    cancelling=false;
    message();
    setBusy(op);
    progress();
    try {
      const result=await api.localLibrary({op});
      if (ticket!==generation||!result) return;
      const title=op==='scan'?'扫描':'检查';
      const summary=[title+(result.cancelled?'已取消':'完成')];
      if (op==='scan') summary.push('新增 '+number(result.added)+' 个');
      if (result.updated||op==='refresh') summary.push('更新 '+number(result.updated)+' 个');
      if (result.skipped) summary.push('跳过 '+number(result.skipped)+' 个');
      if (result.missing) summary.push('失效 '+number(result.missing)+' 个');
      const unreadable=result.errors-(result.missing||0);
      if (unreadable>0) summary.push('无法读取 '+number(unreadable)+' 个');
      if (op==='scan'&&result.added) ui.search.value='';
      if (await show()&&ticket===generation) {
        message(summary.join(' · '),!!result.errors);
        if (view!=='localLibrary') toast('本地文件'+summary[0]+'，请返回本地存储查看结果。');
      }
    } catch (e) {if (ticket===generation) failure(e);}
    finally {if (ticket===generation) {cancelling=false;setBusy('');}}
  }
  function clear() {
    // Both file pickers and scans can finish after a lock notification.
    ++generation;
    ++revision;
    if (busy==='scan'||busy==='refresh') api.localLibrary({op:'cancel'}).catch(()=>{});
    if (choice.open) choice.close();
    cancelAnimationFrame(frame);
    observer?.disconnect();
    if (ui) {
      ui.search.value='';
      ui.list.replaceChildren();
      ui.status.replaceChildren();
    }
    root.replaceChildren();
    root.scrollTop=0;
    records=[];matches=[];shown=0;
    confirmation=observer=ui=null;
    busy='';cancelling=false;
  }
  return {show,choose,clear,progress};
})();
