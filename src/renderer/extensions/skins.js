'use strict';

const skinUi = (() => {
  const panel=$('skinPanel'), html=document.documentElement;
  const pages={
    home:'搜索首页',result:'搜索结果',favorites:'个人影片库 · 网络存储',localLibrary:'个人影片库 · 本地存储',
    browser:'浏览器起始页',sites:'网站库',extensions:'扩展中心',companion:'沉浸式观影 · 选景',settings:'设置',player:'播放器'
  };
  const borders=['cardBorder','windowBorder'];
  const imageCache=new WeakMap();
  let themes=[], activeId='', selected, rendering, previewing=false, busy=false;
  let page='home', pageChosen=false, minimal=false, missing='';

  // Skin packages contain values only. Keep CSS selectors, property names and
  // all executable behavior in this script. No paths, URLs, SVG or CSS input.
  function image(value) {
    return typeof value==='string' && value.length<=11184900 &&
      /^data:image\/(?:png|gif|webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)?value:'';
  }
  function color(value,fallback) {
    return typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value)?value:fallback;
  }
  function normalize(s) {
    const edge=(v,fallback)=>({color:color(v?.color,fallback),width:Math.max(0,Math.min(14,Math.trunc(v?.width)||0)),image:image(v?.image)});
    return {
      id:s.id,name:s.name,base:color(s.base,'#101214'),accent:color(s.accent,'#55d9bc'),
      shade:Math.min(1,Math.max(0,Number(s.shade??.65))),
      backgrounds:Object.fromEntries(Object.keys(pages).map(k=>[k,image(s.backgrounds?.[k])])),
      cardBorder:edge(s.cardBorder,'#30373e'),windowBorder:edge(s.windowBorder,'#55d9bc')
    };
  }
  function backdrop(target,uri) {
    // Keeping each image on the page that uses it also avoids restarting
    // animated GIF, WebP and PNG backgrounds on unrelated UI changes.
    if (!target || imageCache.get(target)===uri) return;
    imageCache.set(target,uri);
    target.classList.toggle('skin-backdrop',!!uri);
    if (uri) target.style.setProperty('--skin-picture','url("'+uri+'")');
    else target.style.removeProperty('--skin-picture');
  }
  function renderResult() {
    if (!rendering) return;
    backdrop($('result'),rendering.backgrounds[html.dataset.currentView==='favorites'?'favorites':'result']);
  }
  function render(s) {
    if (!s) return;
    const tinted=s.base.toLowerCase()!=='#101214'||s.accent.toLowerCase()!=='#55d9bc';
    html.toggleAttribute('data-skin-tinted',tinted);
    html.dataset.skin=s.id;
    const set=(key,value)=>{
      if (value===null) html.style.removeProperty(key);
      else html.style.setProperty(key,value);
    };
    set('--bg',tinted?s.base:null);
    set('--accent',tinted?s.accent:null);
    const [r,g,b]=s.accent.slice(1).match(/../g).map(c=>parseInt(c,16));
    set('--skin-ink',tinted?(r*.299+g*.587+b*.114>143?'#09151c':'#ffffff'):null);
    set('--skin-shade','rgba(4,8,15,'+s.shade+')');
    for (const key of Object.keys(pages)) {
      if (key==='result'||key==='favorites') continue;
      backdrop($(key==='player'?'media':key==='extensions'?'store':key),s.backgrounds[key]);
    }
    for (const key of borders) {
      const edge=s[key], name=key==='windowBorder'?'window':'card';
      html.toggleAttribute('data-skin-'+name,edge.width>0);
      set('--skin-'+name+'-width',edge.width+'px');
      set('--skin-'+name+'-color',edge.color);
      if (edge.image!==rendering?.[key].image)
        set('--skin-'+name+'-image',edge.image?'url("'+edge.image+'")':null);
    }
    rendering=s;
    renderResult();
  }
  new MutationObserver(renderResult).observe(html,{attributes:true,attributeFilter:['data-current-view']});

  const cards=$('skinCards'), tabs=$('skinPages'), demo=$('skinPreview');
  const apply=$('skinApply'), download=$('skinExport'), status=$('skinStatus');
  const labels={
    home:'首页',result:'结果',favorites:'网络库',localLibrary:'本地库',browser:'浏览器',
    sites:'网站库',extensions:'扩展中心',companion:'选景',settings:'设置',player:'播放器'
  };

  function skinCard(theme) {
    const card=btn('',()=>{
      // On entry the previous page may have no image for this particular
      // theme. Lead with its artwork until the user picks a comparison page.
      if (!pageChosen && !theme.backgrounds[page]) {
        page=Object.keys(pages).find(key=>theme.backgrounds[key])||page;
      }
      choose(theme);
    },'skin-card');
    card.dataset.skin=theme.id;
    card.title='预览「'+theme.name+'」';
    card.setAttribute('aria-controls','skinPreview');
    card.setAttribute('aria-current',String(theme.id===activeId));
    card.style.setProperty('--swatch-base',theme.base);
    card.style.setProperty('--swatch-accent',theme.accent);
    card.style.setProperty('--swatch-edge',theme.cardBorder.color);
    const picture=Object.values(theme.backgrounds).find(Boolean);
    if (picture) {
      const art=node('img');
      art.alt='';art.loading='lazy';art.decoding='async';art.src=picture;
      card.append(art);
    } else {
      // Theme packages without pictures are color schemes. Show their own
      // palette instead of suggesting that a bundled scene is included.
      const swatch=node('span','skin-swatch');
      swatch.setAttribute('aria-hidden','true');
      card.append(swatch);
    }
    const caption=node('span','skin-card-caption');
    const dots=node('span','skin-colors');
    dots.append(node('i'),node('i'),node('i'));
    caption.append(node('strong','',theme.name),dots);
    card.append(caption);
    if (theme.id===activeId) {
      const current=node('span','skin-current','使用中');
      current.prepend(icon('complete'));
      card.append(current);
    }
    storeUi.mark(card,'skins',theme.id);
    return card;
  }

  // Only local examples are used in the miniature. Never clone a live
  // library, search history, site credentials or an embedded player.
  const stills=[['train','晴海列车'],['rain','雨巷橱窗'],['tower','落日禁区'],['cockpit','重装行进']];
  function still(model) {
    const img=node('img');
    img.alt='';img.src='images/preview-train.png';
    return img;
  }
  function line(cls,...children) {
    const el=node('div',cls);
    el.append(...children);
    return el;
  }
  function samplePage(key) {
    const heading=text=>node('strong','sample-title',text);
    const action=text=>node('span','sample-action',text);
    const chip=text=>node('span','sample-chip',text);
    const source=(name,ico)=>line('sample-source',icon(ico),name);
    if (key==='home') {
      return line('sample-home',
        node('span','sample-motto','一起看见，一起成长。'),
        heading('搜索影片'),
        line('sample-row',...['全部网站','综合匹配','类型','地区','最新优先'].map(chip)),
        line('sample-search',icon('search'),node('span','','搜索演员、系列、影片风格或片名'),action('搜索')),
        node('b','','搜索来源'),
        line('sample-row',source('山海影库','globe'),source('光影档案','stack'),chip('＋ 添加网站')));
    }
    if (key==='browser') {
      return line('sample-browser',heading('常用网站'),
        line('sample-search',icon('globe'),node('span','','输入网址'),action('前往')),
        line('sample-row',source('山海影库','globe'),source('光影档案','stack')));
    }
    if (key==='player') {
      return line('sample-player',line('skin-demo-window',still('train'),icon('play')),
        line('sample-row',icon('play'),node('i','sample-seek'),icon('speaker'),icon('expand')));
    }
    const lists={
      sites:['个人网站库','添加网站',['globe','山海影库','光影档案','星空影院']],
      extensions:['扩展中心','导入扩展',['blocks','已安装','本地扩展','创作 Skill']],
      settings:['设置','保存设置',['settings','常规','网速配置','快捷键']]
    };
    if (lists[key]) {
      const [title,button,[symbol,...items]]=lists[key];
      return line('sample-list',line('sample-row',heading(title),action(button)),
        ...items.map(label=>line('sample-entry',icon(symbol),label,icon('right'))));
    }
    const titles={result:'搜索结果',favorites:'个人影片库',localLibrary:'本地存储',companion:'沉浸式观影'};
    const tools={result:'筛选',favorites:'网络存储',localLibrary:'打开本地库',companion:'进入场景'};
    const gallery=line('sample-gallery');
    for (const [model,name] of minimal?stills.slice(0,1):stills) {
      const tile=line('sample-tile',still(model),node('b','',name));
      if (key==='result'||key==='favorites') tile.classList.add('skin-demo-card');
      gallery.append(tile);
    }
    return line('sample-library',line('sample-row',heading(titles[key]),action(tools[key])),gallery);
  }

  for (const [key,label] of Object.entries(labels)) {
    const tab=btn(label,()=>{pageChosen=true;page=key;previewPage();});
    tab.dataset.page=key;
    tab.title=pages[key];
    tab.setAttribute('aria-label',pages[key]);
    tab.setAttribute('aria-controls','skinPreview');
    tabs.append(tab);
  }

  function previewPage() {
    if (!selected) return;
    if (demo.dataset.page!==page) {
      demo.dataset.page=page;
      demo.replaceChildren(samplePage(page));
    }
    for (const tab of tabs.children) tab.setAttribute('aria-pressed',String(tab.dataset.page===page));
    const caption=selected.name+' · '+pages[page];
    demo.setAttribute('aria-label',caption);
    $('skinName').textContent=selected.name;
    $('skinName').title=selected.name;
    $('skinCaption').textContent='实时预览 · '+pages[page];
    backdrop(demo,selected.backgrounds[page]);
  }
  function buttons() {
    const applied=selected.id===activeId;
    for (const card of cards.children) {
      card.disabled=busy;
      card.setAttribute('aria-pressed',String(card.dataset.skin===selected.id));
    }
    download.disabled=busy;
    apply.disabled=busy||applied;
    apply.textContent=busy?'应用中…':applied?'已应用':'应用皮肤';
    panel.setAttribute('aria-busy',String(busy));
  }
  function active() {return themes.find(s=>s.id===activeId)||themes[0];}
  function choose(theme) {
    selected=theme;
    if (!selected) return;
    render(selected);
    if (previewing) previewPage();
    buttons();
    status.hidden=!missing;
    if (missing) {
      const recover=btn('前往商城补装',()=>{select('store');storeUi.open('skins');},'outline','store');
      status.replaceChildren('已保留「'+missing+'」的选择。当前暂用原生暗色，补装后自动恢复。 ',recover);
    }
  }
  apply.onclick=async()=>{
    if (busy||!selected||selected.id===activeId) return;
    busy=true;
    buttons();
    status.hidden=true;
    try {
      update(await api.skin({op:'apply',id:selected.id}));
    } catch(e) {
      if (previewing) {
        status.textContent=errorText(e);
        status.hidden=false;
      }
    } finally {
      busy=false;
      buttons();
    }
  };
  function update({skins,activeSkin,minimalSkins,missingSkin}) {
    minimal=minimalSkins===true;
    missing=missingSkin||'';
    themes=(skins?.length?skins:[{id:'default',name:'原生暗色'}]).map(normalize);
    activeId=activeSkin||activeId||'default';
    const applied=active();
    activeId=applied.id;
    $('skinCount').textContent=themes.length+' 款可用';
    cards.replaceChildren(...storeUi.ordered('skins',themes).map(skinCard));
    choose(applied);
    if (previewing) revealCard();
  }
  function revealCard() {
    const target=cards.querySelector('.store-fresh')||cards.querySelector('[aria-pressed="true"]');
    target?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function open() {
    previewing=true;
    const current=html.dataset.currentView;
    const area=current==='media'?'player':current==='store'?'extensions':current;
    page=Object.hasOwn(pages,area)?area:'home';
    pageChosen=false;
    choose(active());
    revealCard();
  }
  function leave() {
    previewing=false;
    backdrop(demo,'');
    choose(active());
  }
  download.onclick=()=>exchange.exportDialog('skins');
  $('closeSkins').onclick=()=>backFromUtility();
  return {setup:update,update,open,leave};
})();
