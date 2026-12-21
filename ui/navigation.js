'use strict';
// Use one real button per feature. Moving it retains its handler, label and unread state.
const navigation=(()=>{
  const names={showBoard:'豆瓣热榜',showMix:'随心看',openPlaylists:'片单库'};
  const ids=Object.keys(names),key='lumigarden.navigation.v1';
  const core=$('core'),bar=$('bar'),home=$('homeShortcuts'),panel=$('navigationPanel');
  const more=$('navMore'),overflow=$('navOverflow'),slots=new Map();
  const tools=[...core.children].slice(2);
  let prefs={},ready=false;
  try{prefs=JSON.parse(localStorage.getItem(key))||{};}catch{}
  const pinned=new Set(ids.filter(id=>Array.isArray(prefs.pinned)&&prefs.pinned.includes(id)));
  const visits=Object.fromEntries(ids.map(id=>[id,[1,2,3].includes(prefs.visits?.[id])?prefs.visits[id]:0]));
  function save(){
    try{localStorage.setItem(key,JSON.stringify({pinned:[...pinned],visits}));}
    catch{toast('导航已调整，但无法保存到本机。');}
  }
  function updateActive(){
    if(!ready)return;
    const charts=view==='charts',mix=view==='media'&&$('media').hasAttribute('data-mix');
    const selected=charts?'showBoard':mix?($('mixPage').classList.contains('is-library')?'openPlaylists':'showMix'):'';
    for(const id of ids){
      const active=selected===id&&pinned.has(id);
      $(id).classList.toggle('active',active);
      if(active)$(id).setAttribute('aria-current','page');
      else $(id).removeAttribute('aria-current');
    }
    if(selected){
      const parent=charts?core.querySelector('[data-view=home]'):$('openPlayer');
      parent.classList.toggle('active',!pinned.has(selected)&&charts);
      if(mix)core.querySelector('[data-view=home]').classList.toggle('active',!pinned.has(selected));
    }
    more.classList.toggle('active',!!overflow.querySelector('.active'));
  }
  function menu(open,focus=false){
    if(overflow.hidden===!open)return;
    overflow.hidden=!open;
    more.setAttribute('aria-expanded',String(open));
    if(view==='browser')resizeBrowser();
    if(view==='media')resizeSitePlayer();
    if(open){
      const bound=more.getBoundingClientRect();
      overflow.style.right=Math.max(10,Math.round(innerWidth-bound.right))+'px';
      if(focus)overflow.querySelector('button')?.focus();
      storeArrival.follow();
    }
  }
  function fit(){
    if(!ready)return;
    const old=[...overflow.children],focus=document.activeElement;
    menu(false);
    more.remove();overflow.remove();
    for(const item of old)core.append(item);
    // Restore first, then move only trailing tools. Reserve a readable core at minimum width.
    const reserve=innerWidth<=980&&pinned.size>=2?Math.min(3,pinned.size):0;
    const over=()=>bar.scrollWidth>bar.clientWidth+1||
      $('utilities').getBoundingClientRect().right>innerWidth-parseFloat(getComputedStyle(bar).paddingRight)+1;
    if(reserve||over()){
      core.append(more,overflow);
      for(const item of tools.slice().reverse()){
        if(overflow.childElementCount>=reserve&&!over())break;
        overflow.prepend(item);
      }
    }
    updateActive();
    if(focus===more||overflow.contains(focus))(more.isConnected?more:tools.at(-1)).focus({preventScroll:true});
    if(old.length!==overflow.childElementCount)storeUi.refreshBadges();
    storeArrival.retarget();
  }
  function layout(){
    for(const id of ids){
      const slot=slots.get(id),anchor=slot.lastElementChild,top=pinned.has(id);
      anchor.title=top?'移回搜索首页':'固定到顶部导航';
      anchor.setAttribute('aria-label',anchor.title+' · '+names[id]);
      anchor.setAttribute('aria-pressed',String(top));
      slot.classList.toggle('nav-fixed',top);
      if(top)$('showFavorites').before(slot);else home.insertBefore(slot,$('manageNavigation'));
    }
    for(const b of panel.querySelectorAll('[data-nav-place]')){
      b.setAttribute('aria-pressed',String((b.dataset.place==='top')===pinned.has(b.dataset.navPlace)));
    }
    $('navReset').disabled=!pinned.size;
    $('navSummary').textContent=pinned.size?'已固定 '+pinned.size+' 项，首页保留 '+(ids.length-pinned.size)+' 项':'三个入口都在搜索首页';
    storeUi.refreshBadges();
    fit();
    moduleNavigation();
  }
  function change(id,top,fromPin=false){
    if(id&&pinned.has(id)===top)return;
    if(id){if(top)pinned.add(id);else pinned.delete(id);visits[id]=3;}
    else {pinned.clear();for(const k of ids)visits[k]=3;}
    layout();save();
    if(!id)return;
    const el=$(id);
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      slots.get(id).animate([{boxShadow:'0 0 0 1px var(--accent)',background:'var(--deep)'},{boxShadow:'0 0 0 6px transparent'}],{duration:560});
    }
    if(fromPin){
      if(el.getClientRects().length)el.focus({preventScroll:true});
      toast('「'+names[id]+'」'+(top?'已固定到个人影片库左侧':'已移回搜索首页'));
    }
  }
  function setup(){
    names.showBoard=boardLabel||names.showBoard;
    for(const id of ids){
      const slot=node('div','nav-slot'),el=$(id);
      const pin=btn('',()=>change(id,!pinned.has(id),true),'nav-pin','pin');
      pin.dataset.navPin=id;slot.append(el,pin);slots.set(id,slot);
      el.addEventListener('click',()=>{
        if(!pinned.has(id)&&visits[id]<3){
          visits[id]++;save();
          if(visits[id]===3)toast('常用「'+names[id]+'」？点击首页入口旁的图钉，就能固定到顶部。');
        }
      });
      const row=node('div','nav-option'),label=node('strong','',names[id]);
      label.prepend(icon(el.querySelector('i').dataset.icon));
      const group=node('div','nav-choice');group.setAttribute('role','group');
      group.setAttribute('aria-label',names[id]+'的入口位置');
      for(const [place,text] of [['top','顶部导航'],['home','搜索首页']]){
        const b=btn(text,()=>change(id,place==='top'),'',place==='top'?'pin':'search');
        b.dataset.navPlace=id;b.dataset.place=place;
        group.append(b);
      }
      row.append(label,group);$('navChoices').append(row);
    }
    $('navReset').onclick=()=>change(null,false);
    $('manageNavigation').onclick=()=>openSettingsPanel('navigationPanel');
    more.onclick=e=>menu(overflow.hidden,!e.detail);
    more.onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();menu(true,true);}};
    document.addEventListener('keydown',e=>{
      if(!overflow.hidden&&e.key==='Escape'){
        e.preventDefault();e.stopPropagation();menu(false);more.focus();
      }
    },true);
    const outside=e=>{if(!overflow.hidden&&!more.contains(e.target)&&!overflow.contains(e.target))menu(false);};
    document.addEventListener('pointerdown',outside,true);
    document.addEventListener('focusin',outside);
    overflow.addEventListener('click',e=>{if(e.target.closest('button'))menu(false);});
    window.addEventListener('blur',()=>menu(false));
    ready=true;
    layout();
    window.addEventListener('resize',fit);
    new ResizeObserver(fit).observe($('showFavorites'));
    document.fonts.ready.then(fit);
  }
  return {setup,updateActive,pinned:id=>pinned.has(id),closeMenu:()=>menu(false)};
})();

