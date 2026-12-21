'use strict';
// Charts use a single, non-playable search tab. Opening the entry point always
// starts at the shelf. Returning through the tab keeps the reader's position.
const chartView=(()=>{
  const host=$('charts'),shelf=node('div','chart-shelf'),grid=node('div','chart-grid');
  const head=node('header','chart-head'),title=node('h1'),status=node('span','chart-status');
  const back=btn('全部榜单',()=>showShelf(),'chart-back','left');
  const reload=btn('刷新',()=>current?deal(current,null,true):showShelf(true),'outline','refresh');
  const leave=btn('返回搜索',()=>select('home'),'','left');
  const panel=node('div','chart-panel');
  const cardMap=new Map(),previewed=new Map();
  let current=null,offset=0,turn=0,scroll=0,observer,refreshPreviews=false;
  const preferred=['hot','weekly','top250','showing','soon','high','latest','hidden','movie','tv','show'];
  const priority=id=>preferred.includes(id)?preferred.indexOf(id):preferred.length;
  const poster=(url,kind='thumb')=>'mhimg://chart/?size='+kind+'&url='+encodeURIComponent(url);
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  const valid=stamp=>stamp===turn&&view==='charts';
  const image=(url,kind,cls)=>{
    const img=node('img',cls);img.alt='';img.decoding='async';img.loading='lazy';
    img.onerror=()=>img.remove();
    if(url)img.src=poster(url,kind);
    return img;
  };
  status.setAttribute('role','status');
  back.id='chartBack';reload.id='chartRefresh';
  const shop=btn('本地扩展',()=>{select('store');storeUi.open('charts');},'outline','store');
  const batch=btn('批量导出',()=>exchange.exportDialog('charts'),'outline','playlistExport');
  batch.id='chartBatch';shop.id='chartShop';
  head.append(back,title,status,batch,shop,reload,leave);
  panel.append(head,shelf,grid);
  host.append(panel);
  // The starter is supplied by the application. Every additional pack comes
  // from the reviewed extension library, including live feed descriptors.
  let starter=false,added=[],available=[];
  function update(data){
    if('starterLite' in data)starter=data.starterLite===true;
    if(Array.isArray(data.charts))added=data.charts.map(({id,name,items,feed})=>{
      const capped=feed?.kind==='filter';
      return {id,name,count:feed?(capped?10:feed.count):items.length,capped,local:true};
    });
    const live=boardList.filter(b=>!starter||b.id===preferred[0]).sort((a,b)=>priority(a.id)-priority(b.id));
    available=storeUi.ordered('charts',[...added,...live]);
    if(current?.local||current&&!available.some(b=>b.id===current.id)||available.some(b=>storeUi.isNew('charts',b.id))){
      current=null;offset=scroll=0;grid.replaceChildren();
    }
    shelf.replaceChildren();cardMap.clear();previewed.clear();
    if(view==='charts')resume();
  }
  function open(){
    if(!$('chartTab')){
      const tab=node('div','tab'),choose=btn(boardLabel,()=>select('charts'),'','chart');
      const close=btn('',()=>{
        tab.remove();current=null;offset=0;scroll=0;
        grid.replaceChildren();shelf.replaceChildren();cardMap.clear();previewed.clear();
        if(view==='charts')select('home');else moduleNavigation();
      },'','close');
      close.id='chartClose';close.title='关闭'+boardLabel;close.setAttribute('aria-label',close.title);
      tab.id='chartTab';tab.append(choose,close);$('tabs').append(tab);
    }
    offset=scroll=0;
    current=null;grid.replaceChildren();
    select('charts');
  }
  function pause(){
    turn++;
    observer?.disconnect();observer=null;
    scroll=host.scrollTop;
    void api.chart({op:'stop'}).catch(()=>{});
  }
  function resume(){
    $('chartTab')?.scrollIntoView({block:'nearest',inline:'nearest'});
    if(!current)return showShelf();
    if(!grid.querySelector('.chart-film'))return deal(current);
    host.scrollTop=scroll;
    loadVisible(++turn);
  }
  function header(name,text){
    title.textContent=name;status.textContent=text;
    back.hidden=!current;leave.hidden=!!current;
    shop.hidden=!window.LGOfficial||!!current;batch.hidden=!!current||!added.length;
    grid.hidden=!current;shelf.hidden=!!current;
  }
  function makePack(board,index){
    const pack=btn('',()=>deal(board,pack),'chart-pack');
    pack.dataset.board=board.id;
    pack.dataset.tone=index%8;
    pack.setAttribute('aria-label','展开'+board.name);
    const body=node('span','chart-pack-body'),meta=node('span','chart-pack-meta');
    const count=node('span','chart-count',board.count?(board.capped?'精选前 ':'共 ')+board.count+' 部':'榜单');
    meta.append(count,icon('right'));
    body.append(meta,node('strong','chart-pack-name',board.name),node('span','chart-leaders'));
    pack.append(body);shelf.append(pack);cardMap.set(board.id,pack);
    storeUi.mark(pack,'charts',board.id);
    skeleton(pack);
  }
  function skeleton(pack){
    pack.setAttribute('aria-busy','true');
    const list=pack.querySelector('.chart-leaders');list.replaceChildren();
    for(let i=0;i<3;i++)list.append(node('span','chart-pending'));
  }
  function fillPack(board,data){
    const pack=cardMap.get(board.id);
    const list=pack.querySelector('.chart-leaders');
    list.replaceChildren();pack.removeAttribute('aria-busy');
    pack.querySelector('.chart-art')?.remove();
    const lead=data.items.find(i=>i.cover);
    pack.removeAttribute('title');
    if(lead)pack.prepend(image(lead.images?.[0]||lead.cover,'cover','chart-art'));
    const total=data.total||board.count;
    pack.querySelector('.chart-count').textContent=total?(board.capped?'精选前 ':'共 ')+total+' 部':'榜单';
    for(const item of data.items.slice(0,3)){
      const row=node('span','chart-leader'),thumb=node('span','chart-thumb');
      if(item.cover)thumb.append(image(item.cover));
      const text=node('span','chart-leader-info'),rating=node('span','chart-rating');
      if(item.rating){
        const stars=node('span','chart-stars','★★★★★');
        stars.style.setProperty('--rating',item.rating*10+'%');stars.setAttribute('aria-hidden','true');
        rating.append(stars,item.rating.toFixed(1));
      }else rating.append(node('span','chart-unrated','暂无评分'));
      text.append(node('b','',item.title),rating);
      row.append(node('span','chart-pos',item.rank),thumb,text);list.append(row);
    }
    previewed.set(board.id,Date.now());
  }
  function showShelf(refresh=false){
    if(current)pause();
    const stamp=++turn,previous=current;
    current=null;grid.replaceChildren();
    const list=available;
    header(boardLabel,list.length+' 个榜单');
    if(!shelf.childElementCount)list.forEach(makePack);
    if(!list.length)status.textContent=window.LGOfficial?'未安装有效的榜单配置':'请从扩展中心导入本地榜单卡包';
    if(refresh){previewed.clear();refreshPreviews=true;}
    host.scrollTop=previous?offset:refresh?host.scrollTop:scroll;
    if(previous)cardMap.get(previous.id)?.focus({preventScroll:true});
    const queue=list.filter(b=>Date.now()-(previewed.get(b.id)||0)>600000);
    async function take(){
      while(valid(stamp)&&queue.length){
        const board=queue.shift(),pack=cardMap.get(board.id);
        if(!previewed.has(board.id))skeleton(pack);
        try{
          const data=await api.chart({op:'preview',board:board.id,refresh:refreshPreviews});
          if(!valid(stamp)||!data)return;
          fillPack(board,data);
        }catch(e){
          if(!valid(stamp))return;
          pack.removeAttribute('aria-busy');pack.title=errorText(e);
          if(!previewed.has(board.id)){
            const note=node('span','chart-unavailable','预览暂不可用，点击重新读取');
            note.prepend(icon('refresh'));pack.querySelector('.chart-leaders').replaceChildren(note);
          }
        }
      }
    }
    void Promise.all([take(),take(),take()]).then(()=>{if(valid(stamp))refreshPreviews=false;});
  }
  function dealAnimation(origin){
    if(reduced())return;
    const box=host.getBoundingClientRect(),cards=[...grid.querySelectorAll('.chart-film')];
    const from=origin||{x:box.left+box.width/2,y:box.top+120};
    const shown=[];
    for(const card of cards){
      const b=card.getBoundingClientRect();if(b.top>=box.bottom+15)break;
      shown.push({card,b});
    }
    for(const [i,{card,b}] of shown.entries()){
      const dx=from.x-b.left-b.width/2,dy=from.y-b.top-b.height/2;
      const angle=(i%5-2)*3-6;
      card.animate([
        {transform:'translate('+dx+'px,'+dy+'px) rotate('+angle+'deg) scale(.30)',opacity:0},
        {offset:.16,opacity:1},
        {offset:.82,transform:'translate(0,-3px) rotate(0) scale(1.012)',opacity:1},
        {transform:'none',opacity:1}
      ],{duration:440,delay:i*Math.min(66,590/shown.length),easing:'cubic-bezier(.2,.72,.19,1)',fill:'backwards'});
    }
  }
  async function deal(board,pack,refresh=false){
    const rect=pack?.getBoundingClientRect();
    const from=rect&&{x:rect.left+rect.width/2,y:rect.top+rect.height/2};
    if(!current)offset=host.scrollTop;
    pause();
    const stamp=++turn;
    current=board;host.scrollTop=0;
    header(board.name,'正在展开榜单…');
    const wait=node('div','chart-wait chart-opening'),deck=node('div','chart-deck');
    const preview=cardMap.get(board.id);
    const covers=[...preview.querySelectorAll('.chart-thumb img')];
    for(let i=0;i<3;i++){
      const sheet=node('span');
      if(covers[i])sheet.append(covers[i].cloneNode());
      else sheet.append(icon('chart'));
      deck.append(sheet);
    }
    wait.append(deck,node('span','','正在展开「'+board.name+'」'));
    grid.replaceChildren(wait);back.focus({preventScroll:true});
    if(from&&!reduced()){
      const b=deck.getBoundingClientRect();
      const start='translate('+(from.x-b.left-b.width/2)+'px,'+(from.y-b.top-b.height/2)+'px) scale(.73)';
      deck.animate([{transform:start},{transform:'none'}],{duration:285,easing:'ease-out'});
    }
    try{
      const data=await api.chart({op:'open',board:board.id,refresh});
      if(!valid(stamp)||!data)return;
      const items=data.items;
      if(items.length)storeUi.read('charts',board.id);
      fillPack(board,{...data,total:data.total||items.length});
      status.textContent=(board.capped?'精选前 ':'')+items.length+' 部'+(data.partial?' · 榜单未完全载入':'');
      const box=deck.getBoundingClientRect();
      grid.replaceChildren(...items.map(makeFilm));
      dealAnimation({x:box.left+box.width/2,y:box.top+box.height/2});
      loadVisible(stamp,refresh);
    }catch(e){
      if(!valid(stamp))return;
      status.textContent='榜单读取失败';
      const note=node('div','chart-wait');
      note.append(node('span','',errorText(e)),btn('重试',()=>deal(board,null,true),'outline','refresh'));
      grid.replaceChildren(note);
    }
  }
  function makeFilm(item){
    const card=node('article','chart-film'),media=node('div','chart-poster');
    card.dataset.id=item.id;card.dataset.state='pending';
    const main=node('div','chart-info'),rank=node('div','chart-rank');
    const similar=btn('搜相似',()=>search({keyword:item.title,field:'title',priority:'auto',dedupe:true,
      limitScope:'site',max:Number($('max').value)||120}),'chart-similar','search');
    similar.title='在已启用的网站中搜索「'+item.title+'」';
    const holder=node('span','chart-blank',item.title);
    media.append(holder);
    if(item.cover)media.append(image(item.cover,'cover','chart-cover'));
    media.append(similar,node('div','chart-stills'));
    rank.append(node('strong','','NO. '+item.rank),node('span','chart-rating',item.rating?'★ '+item.rating.toFixed(1):'暂无评分'),
      node('span','chart-origin',[item.date,item.region].filter(Boolean).join(' · ')));
    const awards=node('div','chart-awards');
    awards.append(node('strong','','获奖与提名'),node('div','chart-prizes','正在读取…'));
    const meta=node('p','chart-meta', [...(item.actors||[]).slice(0,3),...(item.tags||[]).slice(0,3)].join(' · '));
    main.append(rank,node('h3','',item.title),meta,awards,node('div','chart-links'));
    card.append(media,main);
    renderLinks(card,item,[]);
    card.entry=item;
    if(item.images?.length)fillStills(media,item.cover,item.images);
    return card;
  }
  function renderLinks(card,item,links){
    const list=card.querySelector('.chart-links');
    list.replaceChildren();
    for(const {name,url} of [{name:'豆瓣',url:item.url},...links]){
      if(!name||!/^https:\/\//i.test(url))continue;
      const link=btn(name+' ↗',()=>openUrl(url),'chart-link');
      link.title=url;list.append(link);
    }
  }
  function fillFilm(card,details){
    const item=card.entry,media=card.querySelector('.chart-poster'),prizes=card.querySelector('.chart-prizes');
    const {links=[],images=[],awards=[]}=details;
    renderLinks(card,item,links);
    const src=item.cover||details.cover;
    if(!media.querySelector('.chart-cover')&&src)media.append(image(src,'cover','chart-cover'));
    if(!item.date||!item.region)card.querySelector('.chart-origin').textContent=[item.date||details.date,item.region||details.region].filter(Boolean).join(' · ');
    const group=(primary,fallback)=>(primary?.length?primary:fallback||[]).slice(0,3);
    card.querySelector('.chart-meta').textContent=[...group(item.actors,details.actors),...group(item.tags,details.tags)].join(' · ');
    prizes.replaceChildren();
    if(!awards.length)prizes.textContent='暂无可核实的奖项记录';
    for(const award of awards.slice(0,2))prizes.append(node('p','',award));
    if(awards.length>2){
      const more=node('details'),label=node('summary','','另有 '+(awards.length-2)+' 项');
      more.append(label,...awards.slice(2).map(a=>node('p','',a)));prizes.append(more);
    }
    if(!item.images?.length)fillStills(media,src,images);
  }
  function fillStills(media,src,images){
    const strip=media.querySelector('.chart-stills');
    const show=url=>{
      const target=media.querySelector('.chart-cover');
      if(target&&url)target.src=poster(url,'cover');
      else if(url)media.append(image(url,'cover','chart-cover'));
    };
    strip.replaceChildren();
    for(const [i,url] of [...new Set(images)].slice(0,4).entries()){
      const tile=btn('',()=>show(url),'chart-still'),small=image(url);
      tile.title='预览剧照 '+(i+1);tile.setAttribute('aria-label',tile.title);
      small.onerror=()=>tile.remove();tile.append(small);strip.append(tile);
      tile.onpointerenter=()=>show(url);tile.onfocus=()=>show(url);
    }
    strip.onpointerleave=()=>show(src);
    strip.onfocusout=()=>show(src);
  }
  function loadVisible(stamp,refresh=false){
    const queue=new Set(),board=current.id;
    let inProgress=0;
    function pump(){
      while(valid(stamp)&&queue.size&&inProgress<6){
        const card=queue.values().next().value;queue.delete(card);
        if(card.dataset.state==='ready')continue;
        observer.unobserve(card);
        inProgress++;
        api.chart({op:'details',board,itemId:card.dataset.id,refresh}).then(data=>{
          if(!valid(stamp)||!data)return;
          fillFilm(card,data);card.dataset.state='ready';
        }).catch(e=>{
          if(!valid(stamp))return;
          const note=card.querySelector('.chart-prizes');
          note.replaceChildren(node('span','','资料暂不可用'),btn('重试',()=>{
            note.textContent='正在读取…';queue.add(card);pump();
          },'chart-link'));
          note.title=errorText(e);
        }).finally(()=>{inProgress--;pump();});
      }
    }
    observer=new IntersectionObserver(rows=>{
      if(!valid(stamp))return;
      for(const {target,isIntersecting} of rows){
        if(isIntersecting)queue.add(target);else queue.delete(target);
      }
      pump();
    },{root:host,rootMargin:'140px 0px'});
    for(const card of grid.children)if(card.dataset.state!=='ready')observer.observe(card);
  }
  host.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    if(current)showShelf();else select('home');
  });
  return {open,pause,resume,update};
})();

