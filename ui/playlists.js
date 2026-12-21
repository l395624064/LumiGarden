'use strict';
// Stars, read state and sort choices belong to this local library, not the
// shared archive. Every change uses a playlist ID, never an item position.
const playlistUi=(()=>{
  const key='lumigarden.playlists.v1';
  const channelBar=$('mixChannels'),tools=$('playlistTools'),sort=$('playlistOrder');
  const filters=[...tools.querySelectorAll('[data-filter]')];
  const collator=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
  let lists=[],selected='',onSelect,layout,filtered=false;
  let settings;
  try{settings=JSON.parse(localStorage.getItem(key));}catch{}
  const stars=new Set(Array.isArray(settings?.stars)?settings.stars:[]);
  const times=new Map(Array.isArray(settings?.times)?settings.times.filter(r=>Array.isArray(r)&&Number.isFinite(r[1])):[]);
  if(['time','quantity','name'].includes(settings?.order))sort.value=settings.order;
  const persist=()=>{
    try{localStorage.setItem(key,JSON.stringify({stars:[...stars],times:[...times],order:sort.value}));}
    catch{toast('片单偏好未能保存到本机');}
  };
  function update({playlists,results}){
    if(!Array.isArray(playlists))return;
    lists=playlists.map(({id,name,items})=>({id,name,count:items.length}));
    const installed=new Set((results||[]).filter(r=>r.type==='playlists'&&r.status==='installed').flatMap(r=>r.playlistIds||[]));
    const now=Date.now();
    for(const [i,{id}] of lists.entries()){
      if(installed.has(id)||!times.has(id))times.set(id,now-i);
    }
    const ids=new Set(lists.map(p=>p.id));
    for(const id of times.keys())if(!ids.has(id)){times.delete(id);stars.delete(id);}
    if(lists.length)storeUi.ordered('playlists',lists);
    persist();
  }
  function ordered(){
    const title=(a,b)=>collator.compare(a.name,b.name);
    const byTime=(a,b)=>times.get(b.id)-times.get(a.id)||title(a,b);
    const compare=sort.value==='name'?title:sort.value==='quantity'?(a,b)=>b.count-a.count||byTime(a,b):byTime;
    // Unread items must stay ahead of the sorted list until explicitly opened.
    return storeUi.ordered('playlists',lists.slice().sort(compare)).filter(p=>!filtered||stars.has(p.id));
  }
  function refresh(reset=false,force=false){
    const rows=ordered();
    const next=(!reset&&rows.find(p=>p.id===selected))||rows[0];
    const changed=(next?.id||'')!==selected;
    selected=next?.id||'';
    for(const b of filters)b.setAttribute('aria-pressed',String(filtered===(b.dataset.filter==='starred')));
    const fragment=document.createDocumentFragment();
    let active;
    for(const p of rows){
      const line=node('div','playlist-tab');
      const button=btn('',()=>{
        // The initial preview is automatic. Only a deliberate click reads an entry.
        const same=selected===p.id;
        selected=p.id;
        refresh(false,false);
        if(!same)onSelect(p);
      },'mix-tab playlist-name');
      button.append(node('span','playlist-label',p.name),node('small','',p.count));
      button.dataset.id=p.id;
      button.setAttribute('aria-pressed',String(p.id===selected));
      button.title=p.name+' · '+p.count+' 部';
      button.setAttribute('aria-label',button.title);
      storeUi.mark(button,'playlists',p.id);
      const starred=stars.has(p.id);
      const star=btn('',()=>{
        if(starred)stars.delete(p.id);else stars.add(p.id);
        persist();refresh();
        [...channelBar.querySelectorAll('.playlist-star')].find(b=>b.dataset.id===p.id)?.focus({preventScroll:true});
      },'playlist-star','star');
      star.dataset.id=p.id;
      star.title=(starred?'取消星标':'添加星标')+' · '+p.name;
      star.setAttribute('aria-label',star.title);
      star.setAttribute('aria-pressed',String(starred));
      line.append(button,star);fragment.append(line);
      if(p.id===selected)active=line;
    }
    channelBar.replaceChildren(fragment);
    layout(active);
    if(changed||force)onSelect(next);
  }
  function open(select,position){
    onSelect=select;layout=position;
    filtered=false;selected='';
    storeUi.visitPlaylists();
    refresh(true,true);
  }
  function close(){onSelect=layout=null;selected='';}
  sort.onchange=()=>{persist();refresh();};
  for(const b of filters)b.onclick=()=>{filtered=b.dataset.filter==='starred';refresh();};
  $('playlistExport').onclick=()=>exchange.exportDialog('playlists');
  $('playlistShop').onclick=()=>{select('store');storeUi.open('playlists');};
  $('openPlaylists').onclick=()=>mixView.open(true);
  function empty(){
    const message=filtered&&lists.length?'还没有星标片单':'片单库还是空的';
    const tip=filtered&&lists.length?'回到全部，点击片单名旁的星标即可收藏。':'在扩展中心导入片单 ZIP。';
    const link=filtered&&lists.length?btn('查看全部',()=>filters[0].click(),'primary'):btn('获取片单',()=>$('playlistShop').click(),'primary');
    const area=$('mixNotice');
    area.hidden=false;
    area.classList.remove('waiting');
    area.replaceChildren(icon('playlist'),node('strong','',message),node('p','',tip),link);
    if(!lists.length)area.append(btn('导入扩展',()=>select('store'),'outline'));
  }
  return {update,open,close,empty,reload:()=>refresh(false,true)};
})();
