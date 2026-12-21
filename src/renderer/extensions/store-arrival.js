'use strict';
// A store card may be recreated as soon as the review promise settles.
// Keep screen coordinates, never a reference to a card for the whole flight.
const storeArrival=(()=>{
  const routes={
    scenes:{tab:$('openCompanion'),name:'沉浸式观影'},
    sites:{tab:document.querySelector('#core [data-view="sites"]'),name:'网站库'},
    skins:{tab:$('openSkins'),name:'换肤'},
    charts:{tab:document.querySelector('#core [data-view="home"]'),next:$('showBoard'),name:'搜索',via:'豆瓣热榜'},
    playlists:{tab:document.querySelector('#core [data-view="home"]'),next:$('openPlaylists'),name:'搜索',via:'片单库'},
    favorites:{tab:$('showFavorites'),next:$('networkStorage'),name:'个人影片库',via:'网络存储'}
  };
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const waiting=new Set(),active=new Map();
  const more=$('navMore'),overflow=$('navOverflow');
  function route(type){
    const dest=routes[type];
    if(dest.next&&dest.next.closest('#core'))return {tab:dest.next,name:dest.via};
    if(overflow.contains(dest.tab))return {tab:more,name:'更多',next:dest.tab,via:dest.name};
    return dest;
  }
  const path=type=>{const {name,via}=route(type);return [name,via].filter(Boolean).join(' → ');};
  const targets=type=>{const {tab,next}=route(type);return [tab,next].filter(Boolean);};
  // Recompute outstanding guidance on pin, unpin or overflow changes. A completed
  // single-hop trip must not leave an old badge or replay on unrelated pages.
  const firstHop=new Map();
  function retarget(){
    for(const el of document.querySelectorAll('[data-installed-route]')){
      el.textContent=path(el.dataset.installedRoute);
    }
    for(const type of Object.keys(routes)){
      const {tab,next,via}=route(type),old=firstHop.get(type);
      firstHop.set(type,tab);
      const live=[...(active.get(type)||[])],fx=live[0];
      const resized=fx&&(fx.viewportWidth!==innerWidth||fx.viewportHeight!==innerHeight);
      const target=next&&!waiting.has(type)&&point(next)?next:tab;
      const to=badgePoint(target);
      const flights=live.filter(n=>n.classList.contains('store-flight'));
      const moved=to&&flights.some(n=>Math.hypot(n.destination.x-to.x,n.destination.y-to.y)>2);
      if(old===tab&&!resized&&!moved)continue;
      // A pin or window resize can move an unread entry during its flight.
      // Continue from the rendered position, never replay a finished animation.
      const origins=flights.map(n=>point(n)).filter(Boolean);
      const hasNew=!!(next||tab).querySelector(':scope > .store-new');
      cancel(type);
      if(!hasNew)continue;
      if(next&&target===tab)waiting.add(type);
      if(!to||!origins.length||motion.matches)continue;
      origins.forEach((from,i)=>fly(type,from,to,60*i));
      landed(type,target,770,target===tab?via:null);
    }
    follow();
  }
  function point(el,clip){
    if(!el?.isConnected)return;
    const b=el.getBoundingClientRect(),r=clip?.getBoundingClientRect();
    const x=Math.max(0,b.left,r?.left??0),y=Math.max(0,b.top,r?.top??0);
    const end=Math.min(innerWidth,b.right,r?.right??innerWidth),bottom=Math.min(innerHeight,b.bottom,r?.bottom??innerHeight);
    if(end>x&&bottom>y)return {x:(x+end)/2,y:(y+bottom)/2};
  }
  const badgePoint=el=>point(el?.querySelector(':scope > .store-new'))||point(el);
  function stop(type){
    for(const obj of active.get(type)||[])obj.remove();
    active.delete(type);
  }
  function cancel(type){
    stop(type);
    waiting.delete(type);
  }
  function effect(type,cls,text,frames,delay,duration){
    const fx=node('span','store-motion '+cls,text);
    fx.dataset.route=type;
    fx.viewportWidth=innerWidth;fx.viewportHeight=innerHeight;
    fx.setAttribute('aria-hidden','true');
    document.body.append(fx);
    if(!active.has(type))active.set(type,new Set());
    const set=active.get(type);
    set.add(fx);
    const animation=fx.animate(frames,{duration,delay,fill:'both'});
    function clear(){fx.remove();set.delete(fx);}
    animation.onfinish=animation.oncancel=clear;
    return fx;
  }
  function transform(x,y,s,angle=0){
    return 'translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%) scale('+s+') rotate('+angle+'deg)';
  }
  function fly(type,from,to,delay=0){
    const dx=to.x-from.x,dy=to.y-from.y;
    const direction=dx>=0?1:-1;
    const arc=Math.min(96,Math.abs(dx)*.22+Math.abs(dy)*.11);
    const peak=Math.min(36,Math.max(0,from.y-28));
    const frames=[
      {offset:0,transform:transform(from.x,from.y,.3,-9),opacity:0},
      {offset:.16,transform:transform(from.x,from.y-peak,1.18,4),opacity:1},
      {offset:.24,transform:transform(from.x,from.y-peak,1),opacity:1}
    ];
    for(let n=1;n<=20;n++){
      const t=n/20,progress=t*t*(3-2*t);
      const bow=4*progress*(1-progress);
      const x=from.x+dx*progress+direction*arc*bow*.35;
      const y=from.y+dy*progress-peak*(1-progress)+(dy>0?1:-1)*arc*bow;
      frames.push({offset:.24+.76*t,transform:transform(Math.max(24,Math.min(innerWidth-24,x)),Math.max(13,y),1-progress*.31,-7*direction*bow),opacity:n===20?0:1});
    }
    effect(type,'store-flight','NEW',frames,delay,840).destination=to;
    for(let i=1;i<=3;i++){
      effect(type,'store-spark','',frames.map(f=>({...f,opacity:f.offset<.25?0:f.opacity*(1-i*.19)})),delay+27*i,840);
    }
  }
  function landed(type,el,delay,via){
    const to=badgePoint(el);
    if(!to)return;
    const frame=(scale,opacity)=>({transform:transform(to.x,to.y,scale),opacity});
    if(!motion.matches)effect(type,'store-ring','',[frame(.45,0),frame(.95,1),frame(2.25,0)],delay,460);
    if(!via)return;
    const b=el.getBoundingClientRect(),x=Math.max(60,Math.min(innerWidth-60,b.left+b.width/2+(type==='favorites'?16:-8)));
    const y=b.bottom+14+(type==='charts'&&route('playlists').next?.querySelector('.store-new')?30:0);
    const pos=(d,opacity)=>({transform:transform(x,y+d,1),opacity});
    effect(type,'store-route','↳  '+via,[pos(motion.matches?0:-6,0),{...pos(0,1),offset:.12},{...pos(0,1),offset:.82},pos(0,0)],delay,2200);
  }
  // First land on a visible main tab. Only finish the trip to the child
  // when its page is actually open. Never switch screens on the user's behalf.
  function follow(){
    let delay=0;
    for(const type of waiting){
      const {tab,next}=route(type);
      const from=badgePoint(tab),to=badgePoint(next);
      if(!to||!from||!next.querySelector('.store-new'))continue;
      waiting.delete(type);
      stop(type);
      if(!motion.matches)fly(type,from,to,delay);
      landed(type,next,motion.matches?0:770+delay);
      delay+=220;
    }
  }
  function announce(rows,card,positions){
    const groups=new Map();
    const report=$('extensionReport'),list=report.querySelector('.extension-results');
    for(const {type,index,source} of rows){
      if(!route(type).tab.querySelector(':scope > .store-new'))continue;
      if(!groups.has(type))groups.set(type,[]);
      const origins=groups.get(type);
      const local=report.hidden?null:list.children[index];
      const origin=point(card,$('store'))||point(local,list)||positions[source];
      if(origin&&(!card||!origins.length))origins.push(origin);
    }
    let stagger=0;
    for(const [type,origins] of groups){
      stop(type);
      const {tab,next,via}=route(type),to=badgePoint(tab);
      if(next)waiting.add(type);
      if(!to)continue;
      if(!origins.length)origins.push(point($('extensionDrop'))||point($('openStore')));
      let delay=stagger;
      // One animation per visible package, never one per movie in a large ZIP.
      if(!motion.matches)for(const origin of origins.slice(0,8)){
        if(!origin)continue;
        fly(type,origin,to,delay);delay+=70;
      }
      landed(type,tab,motion.matches?0:delay+700,via);
      stagger+=95;
    }
    follow();
  }
  return {path,targets,point,announce,follow,cancel,retarget};
})();

