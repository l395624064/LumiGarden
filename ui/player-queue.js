'use strict';

// Browsing another list does not interrupt a film. Only an explicit selection
// replaces the active queue. Search narrows the visible list, not its play order.
mediaQueue=(()=>{
  const panel=$('playerQueue'),toggle=$('playerLibrary'),file=$('queueFile');
  const list=$('queueList'),filter=$('queueSearch'),status=$('queueStatus');
  const prev=$('queuePrev'),next=$('queueNext'),network=$('queueNetwork'),local=$('queueLocal');
  const batch=60;
  let loaded=false,version=0,selectedFile='',shown=0,visible=[],browse,active,index=-1;
  const fold=s=>s.normalize('NFKC').trim().toLowerCase();
  function expand(open){
    panel.hidden=!open;
    toggle.setAttribute('aria-expanded',String(open));
    resizeSitePlayer();
  }
  function transport(){
    prev.disabled=!active||index<=0;
    next.disabled=!active||index+1>=active.items.length;
    for(const el of list.children){
      const current=active===browse&&Number(el.dataset.index)===index;
      el.setAttribute('aria-current',String(current));
    }
  }
  function play(queue,n){
    const item=queue?.items[n];
    if(!item||view!=='media')return false;
    active=queue;
    index=n;
    transport();
    if(active===browse){
      const pos=visible.indexOf(index);
      if(pos>=shown)more(pos-shown+1);
      const button=list.querySelector('[data-index="'+index+'"]');
      if(button)button.scrollIntoView({block:'nearest'});
    }
    const {id}=queue,itemId=item.id,first=item.sources[0];
    if(first.page){
      if(document.fullscreenElement===$('screen'))document.exitFullscreen().catch(()=>{});
      openSitePlayer({id,itemId,uri:first.uri,title:item.title});
    }else{
      const sources=item.sources.map(s=>s.online?{...s,online:{id,itemId}}:{...s,jobId:id});
      openPlayer(first.uri,sources,true);
    }
    return true;
  }
  prev.onclick=()=>play(active,index-1);
  next.onclick=()=>play(active,index+1);

  function more(count=batch){
    const end=Math.min(shown+count,visible.length);
    const fragment=document.createDocumentFragment();
    for(;shown<end;shown++){
      const n=visible[shown],item=browse.items[n],source=item.sources[0];
      const button=btn('',()=>play(browse,n));
      button.dataset.index=n;
      button.setAttribute('aria-current',String(active===browse&&n===index));
      button.title=item.title;
      const kind=source.page?'站点':source.online?'在线':'磁力';
      button.append(node('span','queue-number',String(n+1).padStart(2,'0')),
        node('span','queue-title',item.title),node('small','',kind));
      fragment.append(button);
    }
    list.append(fragment);
  }
  list.onscroll=()=>{
    if(shown<visible.length&&list.scrollTop+list.clientHeight>=list.scrollHeight-120)more();
  };
  function render(){
    const q=fold(filter.value);
    visible=[];shown=0;
    list.replaceChildren();
    if(!browse)return;
    browse.items.forEach((row,i)=>{if(!q||fold(row.title).includes(q))visible.push(i);});
    more();
    status.textContent=!browse.items.length?(browse.fileId?'此 HTML 未找到可直接播放的影片。':'网络存储中暂无可播放的收藏。'):
      (q?'匹配 '+visible.length+' / ':'共 ')+browse.items.length+' 部'+(browse.skipped?' · '+browse.skipped+' 部暂无片源':'');
  }
  filter.oninput=render;
  async function load(isLocal,refreshFiles=false){
    loaded=true;
    const request=++version;
    browse=null;
    network.setAttribute('aria-pressed',String(!isLocal));
    local.setAttribute('aria-pressed',String(isLocal));
    filter.value='';
    filter.disabled=true;
    file.hidden=!isLocal;
    if(refreshFiles)file.disabled=true;
    status.textContent='正在读取片单…';
    render();
    try{
      if(isLocal&&refreshFiles){
        const rows=await api.localLibrary({op:'list'});
        if(request!==version)return;
        const counts=new Map();
        for(const r of rows)counts.set(r.name,(counts.get(r.name)||0)+1);
        const choices=rows.map(r=>{
          const name=counts.get(r.name)>1?r.path:r.name;
          const option=new Option(name+(r.missing?' · 已失效':''),r.id);
          option.title=r.path;
          option.disabled=!!r.missing;
          return option;
        });
        file.replaceChildren(...choices);
        const first=choices.find(o=>!o.disabled&&o.value===selectedFile)||choices.find(o=>!o.disabled);
        if(!first){
          file.hidden=true;
          status.textContent='请先在「个人影片库 → 本地存储」导入可用的 HTML 片单。';
          return;
        }
        file.value=first.value;
        file.disabled=false;
      }
      if(isLocal)selectedFile=file.value;
      const id=isLocal?selectedFile:undefined;
      const result=active&&active.fileId===id?active:await api.localLibrary({op:'playlist',id});
      if(request!==version)return;
      browse=result;
      filter.disabled=!result.items.length;
      render();
    }catch(e){if(request===version)status.textContent=errorText(e);}
  }
  network.onclick=()=>load(false);
  local.onclick=()=>load(true,true);
  file.onchange=()=>load(true);
  toggle.onclick=async()=>{
    if(!panel.hidden)return expand(false);
    const request=version;
    try{
      if(!await ensureUnlocked()||view!=='media'||request!==version)return;
      expand(true);
      if(!loaded)await load(false);
    }catch(e){toast(e);}
  };
  function detach(){
    active=null;index=-1;
    transport();
  }
  function clear(){
    if(loaded||browse||active)api.localLibrary({op:'releasePlaylist'}).catch(()=>{});
    ++version;
    browse=null;visible=[];shown=0;
    filter.value=selectedFile=status.textContent='';
    file.replaceChildren();list.replaceChildren();
    loaded=false;
    detach();
    expand(false);
  }
  clear();
  return {clear,detach,
    invalidate(){if(active)stopMainPlayer();else clear();},
    owns:id=>!!active&&active.id===id,
    grant:()=>active?{id:active.id,itemId:active.items[index].id}:undefined,
    ended:()=>$('queueAuto').checked&&play(active,index+1)};
})();
