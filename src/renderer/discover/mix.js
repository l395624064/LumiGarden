'use strict';
// The shelf borrows the full player, including its native guest view. Never
// recreate a player on a layout change or for a background poster.
const mixView=(()=>{
  const page=$('mixPage'),strip=$('mixStrip'),layout=$('playerLayout');
  let id='',site='',channel='',rows=[],selected='',started='',complete=false,following=false,compact=false;
  const covers=new Map();
  let library=false;
  const channels=$('mixChannels'),back=$('mixChannelBefore'),forward=$('mixChannelAfter');
  const policies=[...$('mixPolicy').querySelectorAll('[data-target]')];
  let target='1080',previousQuality;
  function refreshPolicy(){
    for(const b of policies)b.setAttribute('aria-pressed',String(b.dataset.target===target));
  }
  function qualityActual({actualWidth,actualHeight,qualityRestricted}){
    if(!active()||sitePlayback?.id!==id)return;
    const readout=$('mixDecoded');
    const dimensions=actualWidth?actualWidth+'×'+actualHeight:actualHeight+'p';
    const restricted=qualityRestricted&&Math.min(actualWidth||actualHeight,actualHeight)<target;
    readout.hidden=false;
    readout.textContent=dimensions+(restricted?' · '+target+'p 需登录或会员':'');
    readout.classList.toggle('limited',!!restricted);
    readout.title='原站实际画面 '+dimensions+'，目标 '+target+'p';
  }
  function setPolicy(value){
    if(!active()||!['1080','480'].includes(value))return;
    if(target===value&&$('quality').value===value)return;
    target=value;
    refreshPolicy();
    $('quality').value=target;
    // Keep the same web guest. A quality change must not navigate or replay it.
    if(sitePlayback?.id===id){
      sitePlayback.quality=target;
      $('mixDecoded').hidden=true;
      const token=sitePlayback.token;
      api.webPlayer({op:'quality',token,quality:target}).catch(err=>{
        if(sitePlayback?.token===token)toast(err);
      });
    }else if(playback?.online?.id===id){
      const desired=rows[index()]?.mixDirect?.[target];
      const choice=mediaSources.findIndex(s=>s.uri===desired);
      if(choice>=0&&desired!==playback.uri)switchSource(choice);
      else $('quality').onchange();
    }
  }
  for(const b of policies)b.onclick=()=>setPolicy(b.dataset.target);
  let menuWidth=0;
  function channelControls(){
    const parent=channels.parentElement;
    if(!parent.clientWidth)return;
    menuWidth=parent.clientWidth;
    const visible=channels.scrollWidth>menuWidth+1;
    back.hidden=forward.hidden=!visible;
    const edge=channels.scrollWidth-channels.clientWidth;
    back.disabled=channels.scrollLeft<2;
    forward.disabled=channels.scrollLeft>=edge-2;
    channels.classList.toggle('fade-before',visible&&!back.disabled);
    channels.classList.toggle('fade-after',visible&&!forward.disabled);
  }
  for(const [b,d] of [[back,-1],[forward,1]])b.onclick=()=>{
    channels.scrollBy({left:d*Math.round(channels.clientWidth*.8),behavior:document.hidden?'instant':'smooth'});
    channelControls();
  };
  channels.onscroll=channelControls;
  new ResizeObserver(()=>{
    if(menuWidth===channels.parentElement.clientWidth)return;
    channelControls();
    const activeTab=channels.querySelector('.mix-tab[aria-pressed=true]');
    center(library?activeTab?.parentElement:activeTab,'instant');
    channelControls();
  }).observe(channels.parentElement);
  channels.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)||e.altKey||e.ctrlKey)return;
    e.stopPropagation();e.preventDefault();
    if(library){
      const buttons=[...channels.querySelectorAll('.playlist-name')];
      const n=buttons.indexOf(e.target.closest('.playlist-tab')?.firstChild);
      const b=e.key==='Home'?buttons[0]:e.key==='End'?buttons.at(-1):buttons[n+(e.key==='ArrowLeft'?-1:1)];
      if(b){b.focus({preventScroll:true});center(b.parentElement);}
      return;
    }
    const tab=e.key==='Home'?channels.firstElementChild:e.key==='End'?channels.lastElementChild:
      e.key==='ArrowLeft'?e.target.previousElementSibling:e.target.nextElementSibling;
    if(tab){tab.focus({preventScroll:true});center(tab);}
  });
  const active=()=>!!id&&!media.hidden&&media.hasAttribute('data-mix');
  const index=()=>rows.findIndex(row=>row.id===selected);
  const playable=row=>row?.streams?.filter(s=>['video','hls','page'].includes(s.type))||[];
  function showNotice(value,busy=false){
    const n=$('mixNotice');
    n.hidden=!value;
    n.replaceChildren();
    if(value)n.append(icon(busy?'loading':'empty'),node('span','',value));
    n.classList.toggle('waiting',busy);
    layout.hidden=!!value;
  }
  function poster(row){
    const b=btn('',()=>pick(row.id),'mix-cover');
    b.dataset.row=row.id;
    b.title=row.title;
    b.setAttribute('aria-label','播放 '+row.title);
    const fallback=node('span','mix-fallback',library?'':row.title);
    if(library){
      const hue=[...row.title].reduce((v,c)=>(31*v+c.codePointAt(0))%112,0)+158;
      fallback.style.setProperty('--cover-hue',hue);
      fallback.append(icon('playlist'));
    }
    b.append(fallback);
    if(row.cover){
      const img=node('img');img.alt='';img.loading=covers.size<12?'eager':'lazy';img.decoding='async';
      img.src='mhimg://asset/?size=cover&url='+encodeURIComponent(row.cover);
      img.onerror=()=>img.remove();
      b.append(img);
    }
    b.append(node('span','mix-cover-name',row.title));
    return b;
  }
  function center(target,behavior='smooth'){
    const parent=target?.parentElement;
    if(!parent)return;
    parent.scrollTo({left:parent.scrollLeft+target.getBoundingClientRect().left-parent.getBoundingClientRect().left-(parent.clientWidth-target.offsetWidth)/2,behavior});
  }
  function renderQueue(changed=false){
    const i=index(),current=rows[i],next=rows[i+1];
    const alive=new Set(rows.map(r=>r.id));
    for(const [key,{el}] of covers)if(!alive.has(key)){el.remove();covers.delete(key);}
    rows.forEach((row,n)=>{
      let card=covers.get(row.id);
      if(!card||card.url!==row.cover||card.title!==row.title){
        card?.el.remove();
        card={el:poster(row),url:row.cover,title:row.title};
        card.el.prepend(node('span','mix-num',String(n+1).padStart(2,'0')));
        covers.set(row.id,card);
      }
      if(strip.children[n]!==card.el)strip.insertBefore(card.el,strip.children[n]||null);
      const label=String(n+1).padStart(2,'0');
      if(card.el.firstElementChild.textContent!==label)card.el.firstElementChild.textContent=label;
      if(card.el.getAttribute('aria-current')!==String(i===n))card.el.setAttribute('aria-current',String(i===n));
    });
    if(changed)center(covers.get(selected)?.el);
    const wings=$('mixWings');
    const sides=rows.length<=1?[]:rows.length===2?[1]:[-1,1];
    const perimeter=sides.map(d=>rows[(i+d+rows.length)%rows.length]);
    const signature=JSON.stringify(perimeter.map(r=>[r.id,r.cover,r.title]));
    if(signature!==wings.dataset.ids){
      wings.dataset.ids=signature;
      wings.replaceChildren(...perimeter.map((row,n)=>{
        const el=poster(row);el.classList.add(sides[n]<0?'prev':'next');return el;
      }));
    }
    $('mixTitle').textContent=current?.title||'';
    $('mixTitle').title=current?.title||'';
    $('mixMeta').textContent=[ library?current?.site:$('mixSource').selectedOptions[0]?.text,current?.author,current?.date,current?.duration,...(current?.tags||[]).slice(0,3)].filter(Boolean).join('  ·  ');
    $('mixCount').textContent=(i>=0?i+1:0)+' / '+rows.length+' 部'+(complete?'':'　·　正在读取');
    $('mixUpNext').textContent=next?'接下来播放　'+next.title:current&&complete?'已是片单最后一部':current?'正在读取后续影片':'';
    $('mixPrev').disabled=$('mixNext').disabled=rows.length<2;
    $('mixDetails').hidden=!current;
    updateArrows();
  }
  function updateArrows(){
    $('mixBefore').disabled=strip.scrollLeft<2;
    $('mixAfter').disabled=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-2;
  }
  function notifyBlocked(row){
    const msg=row.needsLogin?'请登录后刷新片单':row.accessNote||'未找到可用的视频入口';
    const retry=btn('下一部',()=>move(1),'outline','arrow');
    showNotice(msg);
    if(rows.length>1)$('mixNotice').append(retry);
  }
  function start(){
    const row=rows[index()];
    if(!row||started===row.id)return;
    const options=playable(row);
    // A provisional card may gain its embedded player when the detail resolves.
    if(!complete&&!row.done&&!row.playerPage){
      showNotice('正在解析当前影片…',true);
      return;
    }
    if(!options.length){
      if(following){if(!advance())notifyBlocked(row);}
      else notifyBlocked(row);
      return;
    }
    started=row.id;
    following=false;
    showNotice('');
    $('quality').value=target;
    const direct=options.filter(s=>s.type!=='page').map(s=>({uri:s.url,name:s.name||row.title,online:{id,itemId:row.id}}));
    const webpage=options.find(s=>s.type==='page'&&s.url===row.playerPage);
    if(webpage||!direct.length){
      openSitePlayer({id,itemId:row.id,uri:(webpage||options[0]).url,title:row.title,quality:target});
    }else{
      const preferred=direct.find(s=>s.uri===row.mixDirect?.[target]);
      openPlayer((preferred||direct[0]).uri,direct);
    }
  }
  function pick(key,auto=false){
    if(!active()||!rows.some(e=>e.id===key))return;
    if(key===selected&&started===key&&!auto&&!movie.ended&&notice.dataset.state!=='error')return;
    if(started)stopMainPlayer();
    selected=key;started='';following=auto;
    renderQueue(true);start();
  }
  function move(step){
    if(rows.length)pick(rows[(index()+step+rows.length)%rows.length].id);
  }
  function advance(){
    if(!active())return false;
    const next=rows.slice(index()+1).find(r=>playable(r).length||!complete&&!r.done);
    if(next){pick(next.id,true);return true;}
    following=!complete;
    if(complete)$('mixUpNext').textContent='片单播放完毕';
    return following;
  }
  function update(data){
    if(!active()||data.id!==id)return;
    if(data.concealed){backFromUtility();return;}
    const tabs=$('mixChannels');
    const entries=library?[]:data.channels||[];
    if(entries.length&&tabs.dataset.keys!==JSON.stringify(entries)){
      tabs.dataset.keys=JSON.stringify(entries);
      tabs.replaceChildren(...entries.map(({key,name})=>{
        const b=btn(name,()=>browse(key),'mix-tab');
        b.setAttribute('aria-pressed',String(key===channel));
        return b;
      }));
      channelControls();
      center(tabs.querySelector('[aria-pressed=true]'),'instant');
      channelControls();
    }
    complete=!!data.final;
    rows=data.items;
    const first=rows.length&&!rows.some(r=>r.id===selected);
    if(first){
      const candidate=rows.find(r=>playable(r).length||!complete&&!r.done)||rows[0];
      pick(candidate.id,true);
      return;
    }
    renderQueue();
    if(!rows.length){
      const status=data.statuses.find(s=>s.loginRequired||s.verifyUrl||s.errors);
      const issue=status?.loginRequired?'需要登录，请在网站库登录后刷新':status?.verifyUrl?'需要验证，请在内置浏览器完成后刷新':data.error||status?.message||'此频道暂无可用视频，请切换频道或网站';
      showNotice(complete?issue:'正在读取网站片单…',!complete);
    }else if(following&&started)advance();
    else if(!started)start();
  }
  function release(){
    if(!id)return;
    const old=id;id='';
    void api.closeResult(old).catch(()=>{});
    rows=[];selected=started='';following=complete=false;
    covers.clear();strip.replaceChildren();$('mixWings').replaceChildren();delete $('mixWings').dataset.ids;
  }
  function browse(key=''){
    if(id)stopMainPlayer();
    release();
    id='mix-'+crypto.randomUUID();
    const current=id;
    site=$('mixSource').value;channel=key;
    const tabs=$('mixChannels');
    if(!key){tabs.replaceChildren();delete tabs.dataset.keys;channelControls();}
    const entries=JSON.parse(tabs.dataset.keys||'[]');
    $('mixChannelTitle').textContent=entries.find(e=>e.key===channel)?.name||'首页推荐';
    for(const [i,b] of [...tabs.children].entries())b.setAttribute('aria-pressed',String(entries[i].key===key));
    center(tabs.querySelector('[aria-pressed=true]'),document.hidden?'instant':'smooth');
    channelControls();
    showNotice('正在读取网站片单…',true);renderQueue();
    api.mixShelf({id,siteId:site,channel:key}).catch(e=>{
      if(current===id)update({id,items:[],statuses:[],final:true,error:errorText(e)});
    });
  }
  function layoutMode(value){
    compact=value;
    page.classList.toggle('compact',value);
    $('mixCompact').setAttribute('aria-pressed',String(value));
    $('mixCompact').replaceChildren(icon(value?'cards':'pip'),value?'标准':'精简');
    $('mixCompact').title=value?'恢复标准布局':'进入精简模式';
    resizeSitePlayer();
    center(covers.get(selected)?.el,'instant');
  }
  function webFallback(request){
    const row=rows[index()];
    if(!library||!active()||request.online?.id!==id||row?.id!==request.online.itemId||!row.streams.some(s=>s.type==='page'&&s.url===request.uri))return false;
    openSitePlayer({id,itemId:row.id,uri:request.uri,title:row.title,quality:target});
    return true;
  }
  function playList(entry){
    if(id)stopMainPlayer();
    release();
    complete=true;
    renderQueue();
    $('mixChannelTitle').textContent=entry?.name||'';
    $('mixChannelTitle').title=entry?.name||'';
    $('mixReload').disabled=!entry;
    if(!entry){layout.hidden=true;playlistUi.empty();return;}
    const current=id='mix-'+crypto.randomUUID();
    showNotice('正在读取片单…',true);
    api.playlistShelf({id,playlist:entry.id}).catch(error=>{if(current===id)showNotice(errorText(error));});
  }
  function open(asLibrary=false){
    const list=visibleSites().filter(s=>s.enabled&&s.profiles.some(p=>p.enabled));
    if(!asLibrary&&!list.length){select('sites');return toast('请先启用网站与采集方案');}
    if(view==='media'){
      if(media.hasAttribute('data-mix')&&library===asLibrary)return;
      if(media.hasAttribute('data-mix'))leaveShelf();
      else stopMainPlayer();
    }
    select('media');
    library=asLibrary;
    page.classList.toggle('is-library',library);
    for(const name of ['playlistTools','playlistShop','playlistExport'])$(name).hidden=!library;
    $('mixSource').hidden=library;
    $('mixHeading').textContent=library?'片单库':'随心看';
    page.setAttribute('aria-label',$('mixHeading').textContent);
    $('mixPolicy').setAttribute('aria-label',$('mixHeading').textContent+'播放偏好');
    channels.setAttribute('aria-label',library?'切换片单':'切换网站频道');
    $('mixReload').disabled=false;
    $('mixChannelTitle').title='';
    for(const [b,label] of [[back,'向左浏览'],[forward,'向右浏览']]){
      b.title=label+(library?'片单':'频道');b.setAttribute('aria-label',b.title);
    }
    previousQuality=$('quality').value;
    target='1080';refreshPolicy();
    media.dataset.mix='';
    media.append(page);
    $('mixDetails').before(layout);
    page.hidden=false;
    navigation.updateActive();
    if(library){
      layoutMode(compact);
      playlistUi.open(playList,el=>{channelControls();center(el,'instant');channelControls();});
      return;
    }
    $('mixSource').replaceChildren(...list.map(s=>new Option(s.name,s.id)));
    $('mixSource').value=list.find(s=>s.id===$('scope').value)?.id||list.find(s=>s.id===site)?.id||list[0].id;
    layoutMode(compact);
    browse();
  }
  function close(){
    release();
    if(library)playlistUi.close();
    library=false;
    page.hidden=true;layout.hidden=false;
    media.firstElementChild.after(layout);
    $('mixSource').replaceChildren();$('mixChannels').replaceChildren();delete $('mixChannels').dataset.keys;
    for(const key of ['mixTitle','mixMeta','mixUpNext','mixChannelTitle','mixNotice'])$(key).replaceChildren();
    $('mixTitle').title='';
    if(previousQuality!==undefined)$('quality').value=previousQuality;
    previousQuality=undefined;
    delete media.dataset.mix;
  }
  new MutationObserver(()=>{if(media.hidden&&media.hasAttribute('data-mix'))close();}).observe(media,{attributes:true,attributeFilter:['hidden']});
  $('mixSource').onchange=()=>browse();
  $('mixReload').onclick=()=>library?playlistUi.reload():browse(channel);
  $('mixBack').onclick=backFromUtility;
  $('mixCompact').onclick=()=>layoutMode(!compact);
  $('mixFull').onclick=()=>{if(sitePlayback)layoutMode(true);else $('fullscreen').click();};
  $('mixPrev').onclick=()=>move(-1);
  $('mixNext').onclick=()=>move(1);
  for(const [button,d] of [['mixBefore',-1],['mixAfter',1]])$(button).onclick=()=>strip.scrollBy({left:d*strip.clientWidth*.85,behavior:'smooth'});
  for(const el of [strip,$('mixChannels')])el.addEventListener('wheel',e=>{
    if(!e.deltaY||el.clientWidth>=el.scrollWidth)return;
    el.scrollLeft+=e.deltaY;e.preventDefault();
  },{passive:false});
  strip.onscroll=updateArrows;
  new ResizeObserver(updateArrows).observe(strip);
  page.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key)||e.target.closest('select,input,#screen,.mix-categories,#mixPolicy')||e.altKey||e.ctrlKey)return;
    e.stopPropagation();e.preventDefault();move(e.key==='ArrowRight'?1:-1);
  });
  return {open,close,update,advance,qualityActual,webFallback};
})();

