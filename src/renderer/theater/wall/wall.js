'use strict';

// Still canvases live only in this wall. Playback stays mounted in the theater.
window.createWall = function createWall(host, {onPick, onBack, screens, limit, onCapture}) {
  const controller = new AbortController();
  const listen = (node, event, fn) => node.addEventListener(event, fn, {signal:controller.signal});
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sources = new Map(), cards = [], flights = new Map(), pending = [];
  const element = (tag, name, parent, text) => {
    const el = document.createElement(tag);
    el.className = 'mh-wall-' + name;
    if (text) el.textContent = text;
    parent.append(el);
    return el;
  };
  function icon(parent, d) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg'), path = document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    path.setAttribute('d',d);
    svg.append(path);
    parent.append(svg);
  }
  function clock(seconds) {
    const n = Math.floor(seconds);
    const pad = x => String(x).padStart(2,'0');
    return (n >= 3600 ? Math.floor(n/3600)+':' : '') + pad(Math.floor(n/60)%60) + ':' + pad(n%60);
  }
  host.replaceChildren();
  host.classList.add('mh-wall');
  const bar = element('header','bar',host);
  const back = element('button','back',bar);
  back.type = 'button';
  icon(back,'M20 12H4m7-7-7 7 7 7');
  back.append('返回');
  element('h2','title',bar,'截图墙');
  const stats = element('span','stats',bar,'0 张');
  const note = element('p','status',bar);
  note.setAttribute('role','status');
  const toggle = element('button','more',bar,'暂停截图');
  const body = element('div','body',host);
  const sidebar = element('aside','rail',body);
  const top = element('div','rail-title',sidebar,'放映画面');
  element('span','rail-count',top,screens.length+' 路');
  const dock = element('div','dock',sidebar);
  const viewport = element('div','viewport',body);
  const rainCanvas=element('canvas','rain',viewport);
  rainCanvas.setAttribute('aria-hidden','true');
  const grid = element('div','grid',viewport);
  const empty = element('div','empty',viewport);
  icon(empty,'M3 9V5q0-2 2-2h4m6 0h4q2 0 2 2v4m0 6v4q0 2-2 2h-4m-6 0H5q-2 0-2-2v-4M9 8l7 4-7 4Z');
  element('span','waiting',empty,'等待首张截图');
  let projected=null;
  let stopped=false,suspended=false,speed=1;
  listen(back,'click',onBack);
  listen(toggle,'click',()=>{
    stopped=!stopped;
    toggle.textContent=stopped?'继续截图':'暂停截图';
    onCapture(!stopped);
  });

  // Keep every decoder mounted, including late arrivals. Moving a projector
  // can disconnect its webview, so align it to the dock using geometry only.
  for (const f of screens) {
    const item=element('button','source',dock);
    item.dataset.screen=f.id;
    f.root.inert=true;
    const line=element('span','caption',item);
    element('span','film',line,f.title);
    const time=element('span','clock',line,'待取帧');
    const source={f,item,time};
    sources.set(f.id,source);
    item.title=f.title;
    item.onclick=()=>pick(source,undefined,f.queueIndex);
  }
  function pick(source,seconds,queueIndex=source.queueIndex){
    if(projected||controller.signal.aborted)return;
    const {f}=source;
    if(!Number.isInteger(queueIndex)&&(!f.current&&!f.ended||source.title&&source.title!==f.title)){
      status('该路影片已切换，请等待新截图');
      return;
    }
    onPick(f,seconds,queueIndex);
  }
  function project(f){
    projected=f;
    host.classList.toggle('wall-picking',!!f);
    for(const source of sources.values()){
      source.f.root.inert=source.f!==f;
      source.f.root.classList.toggle('wall-picked',source.f===f);
    }
    if(f)hovered=focused=null;
    measure();
  }
  function sizeDock(){
    const n=sources.size, w=dock.clientWidth, h=dock.clientHeight;
    let width=0, columns=1;
    const gap=n>28?3:9;
    dock.style.gap=gap+'px';
    for(let i=1;i<=Math.min(n>28?8:3,n);i++){
      const rows=Math.ceil(n/i);
      const size=Math.min((w+gap)/i-gap,((h+gap)/rows-gap)*16/9);
      if(size>width){width=size;columns=i;}
    }
    dock.style.gridTemplateColumns='repeat('+columns+','+Math.max(1,Math.floor(width))+'px)';
  }

  // Every column is a closed track. An extra slot lets a screenshot travel
  // past the bottom and re-enter at the top without a duplicate in the DOM.
  const stage=host.parentNode.querySelector('#stage');
  const rain=window.createWallRain(rainCanvas);
  let width=0,height=0,originX=0,originY=0,step=0;
  let columns=[],slots=[],running=false;
  let previous=0,frame=0,measureFrame=0,holdUntil=0,hovered=null,focused=null;
  let scale=1,capacity=limit,serial=0,nextFlight=0;
  function layout(){
    const gap=Math.max(10,Math.min(20,Math.round(width/72)));
    let across=Math.max(1,Math.round((width-gap)/(248*scale+gap)));
    const laneWidth=()=>(width-gap)/across-gap;
    const rows=()=>Math.max(1,Math.round(height/(laneWidth()*.57+gap)));
    while(across>1&&limit/across<Math.max(3,1+rows()*.65))across--;
    const w=laneWidth(),visible=rows();
    capacity=Math.min(limit,across*(visible+1));
    const oldColumns=columns;hovered=null;
    columns=[];slots=[];
    for(let i=0;i<across;i++){
      const length=Math.floor(capacity/across)+(i<capacity%across?1:0);
      const pitch=(height+gap/2)/(length-1-(length>2 ? .12 : 0));
      const col={span:pitch*length,speed:[.91,1.13,.78,1.04,.85][i%5],travel:oldColumns[i]?.travel||0};
      columns.push(col);
      // Slight variations in frame height and phase break up long straight
      // seams. The sum is exactly the wrap length for this column.
      let base=pitch*((i*.37+.02)%1);
      for(let j=0;j<length;j++){
        const stride=pitch*(1+(length>2 ? .11*Math.sin(2*Math.PI*j/length+i):0));
        slots.push({col,x:gap+i*(w+gap),base,w,h:Math.max(1,stride-gap),row:j});
        base+=stride;
      }
    }
    slots.sort((a,b)=>a.row-b.row||a.x-b.x);
    while(cards.length>capacity)evict(cards[0]);
    for(const card of cards)place(card,landingSlot());
    statsLine();
  }
  function topOf(s,travel=s.col.travel){
    const end=s.h+2;
    return ((s.base+travel*s.col.speed+end)%s.col.span+s.col.span)%s.col.span-end;
  }
  function visibility(s){
    const y=topOf(s,s.col.travel+22*speed);
    return Math.max(0,Math.min(height,y+s.h)-Math.max(0,y))/s.h;
  }
  function place(card,slot){
    slot.card=card;
    card.slot=slot;
    card.tile.style.width=slot.w+'px';
    card.tile.style.height=slot.h+'px';
    move(card);
  }
  function move(card){
    const s=card.slot;
    card.tile.style.transform='translate3d('+s.x+'px,'+topOf(s)+'px,0)';
  }
  function landingSlot(){
    let best,ratio=-1;
    for(const slot of slots){
      if(slot.card)continue;
      const value=visibility(slot);
      if(value>.82)return slot;
      if(value>ratio){ratio=value;best=slot;}
    }
    return best;
  }
  // FIFO order lives in cards, independent of the current visual order. If
  // the oldest cell has already rolled out of sight, trade locations so the
  // new image still lands on screen, without discarding a younger image.
  function reserve(){
    if(cards.length>=capacity)evict(cards[0]);
    const slot=landingSlot();
    if(visibility(slot)>.55)return slot;
    const candidate=cards.find(c=>!flights.has(c)&&c.slot.col!==hovered&&c.slot.col!==focused?.slot.col&&visibility(c.slot)>.85);
    if(!candidate)return slot;
    const visible=candidate.slot;
    visible.card=null;
    place(candidate,slot);
    return visible;
  }
  function statsLine(){
    stats.textContent=cards.length+' / '+capacity+' 张';
    stats.title='已截取 '+serial+' 张，满屏后先替换最早的一张。设置上限 '+limit+' 张';
    viewport.dataset.capacity=capacity;
    viewport.dataset.filled=String(cards.length>=capacity);
  }
  function free(canvas){
    if(canvas)canvas.width=canvas.height=0;
  }
  function land(card){
    const flight=flights.get(card);
    if(!flight)return;
    flights.delete(card);
    flight.source.f.root.classList.remove('wall-sent');
    free(flight.copy);flight.copy.remove();
    card.button.classList.remove('arriving');
    card.button.classList.add('landed');
  }
  function evict(card){
    land(card);
    if(focused===card)focused=null;
    card.slot.card=null;
    free(card.canvas);
    card.tile.remove();
    cards.splice(cards.indexOf(card),1);
  }
  function renderFlights(now){
    for(const [card,flight] of flights){
      if(now<flight.due)continue;
      const {copy,source,duration}=flight;
      if(!copy.isConnected){
        flight.start=now;
        host.parentNode.append(copy);
        source.item.dataset.launched='true';
        source.f.root.classList.add('wall-sent');
        if(!running){running=true;viewport.dataset.flow='running';}
      }
      const u=Math.min(1,(now-flight.start)/duration);
      const a=source.bounds,b=card.slot;
      if(u>=1){
        land(card);
        continue;
      }
      const t=u*u*(3-2*u),arc=reduced.matches?0:Math.sin(u*Math.PI);
      const x=a.x+(originX+b.x-a.x)*t;
      const y=a.y+(originY+topOf(b)-a.y)*t-arc*28;
      const w=a.w+(b.w-a.w)*t,h=a.h+(b.h-a.h)*t;
      copy.style.transform='translate3d('+x+'px,'+y+'px,0) rotate('+(-2*arc)+'deg) scale('+w/256+','+h/144+')';
    }
  }
  function tick(now){
    frame=0;
    if(suspended||document.hidden||!width||!height||controller.signal.aborted)return;
    const dt=Math.min(70,Math.max(0,now-previous));
    previous=now;
    rain.draw(now,width,height,speed);
    if(running&&now>=holdUntil){
      // Each lane owns its distance so a held lane resumes without catching up.
      const held=hovered,key=focused?.slot.col;
      for(const col of columns)if(col!==held&&col!==key)col.travel+=dt*(reduced.matches ? .012 : .036)*speed;
      for(const card of cards)if(card.slot.col!==held&&card.slot.col!==key)move(card);
    }
    renderFlights(now);
    while(pending.length&&available()){
      const {data,fast}=pending.shift();
      insert(data,fast);
    }
    frame=requestAnimationFrame(tick);
  }
  function resume(){
    if(frame||suspended||document.hidden||controller.signal.aborted)return;
    previous=performance.now();
    frame=requestAnimationFrame(tick);
  }
  function measure(){
    if(!viewport.clientWidth||!viewport.clientHeight||controller.signal.aborted)return;
    sizeDock();
    const ref=stage.getBoundingClientRect(),area=viewport.getBoundingClientRect();
    originX=area.left-ref.left;originY=area.top-ref.top;
    for(const source of sources.values()){
      const {item,f}=source;
      const r=item.getBoundingClientRect(),x=r.left-ref.left,y=r.top-ref.top;
      source.bounds={x,y,w:r.width,h:r.height};
      const main=f===projected;
      const w=main?Math.min(ref.width*.72,ref.height*1.36):r.width;
      const h=main?w*9/16:r.height;
      const left=main?(ref.width-w)/2:x,top=main?(ref.height-h)/2:y;
      Object.assign(f.root.style,{width:w+'px',height:h+'px',
        transform:'translate3d('+left+'px,'+top+'px,0)',visibility:'visible',opacity:'1'});
      f.root.classList.remove('satellite','spotlight','compactVideo');
    }
    const key=[area.width,area.height,scale,limit].join('/');
    if(step!==key){
      step=key;width=area.width;height=area.height;
      layout();
    }
    resume();
  }
  const observer=new ResizeObserver(()=>{
    if(!measureFrame)measureFrame=requestAnimationFrame(()=>{measureFrame=0;measure();});
  });
  for(const el of [dock,viewport])observer.observe(el);
  listen(viewport,'wheel',e=>{
    if(!running||suspended)return;
    e.preventDefault();
    const delta=Math.max(-height,Math.min(height,e.deltaY*(e.deltaMode===1?16:1)));
    for(const col of columns)col.travel-=delta;
    for(const card of cards)move(card);
    holdUntil=performance.now()+1250;
  });
  const cardAt=target=>{
    const tile=target.closest('.mh-wall-tile');
    return tile&&cards.find(c=>c.tile===tile);
  };
  // Hold the lane itself so a FIFO replacement cannot restart the lane under the pointer.
  listen(grid,'pointerdown',e=>{hovered=cardAt(e.target)?.slot.col;});
  listen(window,'blur',()=>{hovered=null;});
  listen(grid,'focusin',e=>{if(e.target.matches(':focus-visible'))focused=cardAt(e.target);});
  listen(grid,'focusout',()=>{focused=null;});
  listen(grid,'pointermove',e=>{
    // A moving tile passing under a stationary cursor must not stop the wall.
    if(e.isTrusted&&!e.movementX&&!e.movementY)return;
    hovered=cardAt(e.target)?.slot.col;
  });
  listen(grid,'pointerleave',()=>{hovered=null;});
  listen(document,'visibilitychange',resume);
  function available(){
    return slots.length>0&&flights.size<12&&(cards.length<capacity||!flights.has(cards[0]));
  }
  function add(data,fast=false){
    const source=sources.get(data.id);
    if(!data.canvas||!source||controller.signal.aborted){free(data.canvas);return;}
    if(source.title!==data.title){
      // A shuffle lane may move on. Its old screenshots keep their original
      // queue index for replay and expire only when they reach the FIFO head.
      for(let i=pending.length-1;i>=0;i--)if(pending[i].data.id===data.id)free(pending.splice(i,1)[0].data.canvas);
      source.title=data.title;
      source.item.querySelector('.mh-wall-film').textContent=data.title;
    }
    source.queueIndex=data.queueIndex;
    // Coalesce only unsent frames of the same live channel. Never hold a
    // backlog of raw video frames when many decoders finish at once.
    if(pending.length||!available()){
      const old=pending.findIndex(p=>p.data.id===data.id);
      if(old!==-1)free(pending.splice(old,1)[0].data.canvas);
      pending.push({data,fast});resume();return;
    }
    return insert(data,fast);
  }
  function insert(data,fast){
    const {id,seconds,title,canvas}=data,source=sources.get(id);
    const slot=reserve();
    const tile=element('div','tile',grid);
    const button=element('button','frame',tile);
    const at=data.seekable===false?undefined:seconds;
    button.type='button';
    button.title=title+(at===undefined?' · 该片源暂不支持定位，点击放大播放':' · 从 '+clock(seconds)+' 播放');
    button.dataset.screen=id;
    button.dataset.serial=++serial;
    button.dataset.at=seconds;
    button.setAttribute('aria-label',button.title);
    canvas.className='mh-wall-image';button.append(canvas);
    const play=element('span','play',button);
    icon(play,'M7 4l13 8-13 8Z');
    const caption=element('span','caption',button);
    element('span','film',caption,title);
    element('span','clock',caption,clock(seconds));
    source.at=at;
    source.time.textContent=clock(seconds);
    source.item.title=button.title;
    source.item.dataset.captured='true';
    button.onclick=()=>pick(source,at,data.queueIndex);
    const card={id,tile,button,canvas};
    place(card,slot);
    cards.push(card);
    empty.hidden=true;
    statsLine();
    const now=performance.now(),due=Math.min(now+420,Math.max(now,nextFlight));
    nextFlight=due+65;
    const copy=document.createElement('canvas');
    copy.width=canvas.width;copy.height=canvas.height;
    copy.className='mh-wall-flying';
    copy.dataset.screen=id;copy.dataset.serial=serial;
    const ctx=copy.getContext('2d',{alpha:false});
    if(ctx&&source.bounds){
      ctx.drawImage(canvas,0,0);
      button.classList.add('arriving');
      const duration=reduced.matches?180:fast?530:610;
      flights.set(card,{copy,source,due,duration});
    }else{
      free(copy);running=true;viewport.dataset.flow='running';
    }
    resume();
    return button;
  }
  function shuffle(permuted){
    if(projected)return;
    dock.append(...permuted([...dock.children]));
    measure();
  }
  function configure({scale:zoom,rate,max,paused}){
    scale=zoom;speed=rate;limit=max;suspended=paused;
    if(suspended){cancelAnimationFrame(frame);frame=0;}
    measure();
  }
  function status(text,busy=false){
    if(note.textContent===text)return;
    note.textContent=text;note.title=text;
    note.classList.toggle('is-busy',busy);
  }
  function destroy(){
    if(controller.signal.aborted)return;
    controller.abort();observer.disconnect();cancelAnimationFrame(frame);cancelAnimationFrame(measureFrame);
    rain.destroy();
    for(const {f} of sources.values()){
      f.root.inert=false;
      f.root.classList.remove('wall-sent');
    }
    for(const card of flights.keys())land(card);
    for(const card of cards)free(card.canvas);
    for(const p of pending)free(p.data.canvas);
    sources.clear();cards.length=pending.length=slots.length=0;
    host.classList.remove('wall-picking');
    host.replaceChildren();host.classList.remove('mh-wall');
  }
  return {add,configure,status,destroy,project,firstScreen:()=>capacity,measure,shuffle,get size(){return cards.length;}};

};
