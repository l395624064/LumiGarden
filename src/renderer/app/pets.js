'use strict';

// A single, opt-in companion. It receives inert images and short lines only.
// Position and selection stay on this device and are never part of a package.
const petUi=(()=>{
  const storage='lumigarden.pet.v1';
  const choices=document.querySelector('#skinPanel .skin-choices');
  const row=node('label','skin-picker'),select=node('select');
  select.id='petSelect';
  row.append(node('span','','陪看桌宠 · 立即生效'),select);
  row.hidden=true;choices.append(row);
  const layer=node('aside'),face=btn('',greet,'pet-face');
  layer.id='gardenPet';layer.hidden=true;
  const portrait=node('img'),speech=node('span','pet-speech');
  portrait.draggable=false;portrait.alt='';
  speech.hidden=true;speech.setAttribute('role','status');
  const hide=btn('',()=>choose(''),'pet-hide','close');
  hide.title='收起桌宠，可在「换肤」中重新开启';
  hide.setAttribute('aria-label','收起桌宠');
  face.append(portrait);layer.append(face,hide,speech);
  document.body.append(layer);

  let pets=[],pet=null,timer,move=null,moved=false,index=0;
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(storage))||{};}catch{}
  let id=typeof saved.id==='string'?saved.id:'';
  let x=Number.isFinite(saved.x)?saved.x:.97,y=Number.isFinite(saved.y)?saved.y:.84;
  function persist(){
    try{localStorage.setItem(storage,JSON.stringify({id,x,y}));}catch{}
  }
  function place(left,top){
    if(!pet)return;
    const roomX=Math.max(1,innerWidth-layer.offsetWidth-16);
    const roomY=Math.max(1,innerHeight-layer.offsetHeight-88);
    const clamp=n=>Math.max(0,Math.min(1,n));
    x=clamp(left==null?x:(left-8)/roomX);
    y=clamp(top==null?y:(top-76)/roomY);
    layer.style.left=Math.round(8+x*roomX)+'px';
    layer.style.top=Math.round(76+y*roomY)+'px';
    layer.classList.toggle('pet-left',x<.5);
    layer.classList.toggle('pet-top',y<.4);
  }
  function greet(event){
    if(!pet||moved&&event?.detail)return;
    const lines=pet.lines;
    speech.textContent=lines.length?lines[index++%lines.length]:'一起看看吧！';
    speech.hidden=false;
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
      face.animate([{transform:'translateY(0)'},{transform:'translateY(-9px) rotate(-6deg)'},{transform:'translateY(0)'}],{duration:360});
    clearTimeout(timer);timer=setTimeout(()=>{speech.hidden=true;},3400);
  }
  function choose(next,save=true){
    pet=pets.find(row=>row.id===next)||null;
    id=pet?.id||'';
    select.value=id;index=0;move=null;moved=false;
    clearTimeout(timer);speech.hidden=true;
    layer.hidden=!pet;
    if(pet){
      face.title=pet.name+' · 点击互动，拖动或用方向键调整位置';
      face.setAttribute('aria-label',face.title);
      if(portrait.getAttribute('src')!==pet.image)portrait.src=pet.image;
      place();
    }else portrait.removeAttribute('src');
    if(save)persist();
  }
  select.onchange=()=>choose(select.value);
  portrait.onerror=()=>{if(pet){choose('');toast('桌宠图片无法显示，请检查资源更新。');}};
  face.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    moved=false;
    move={id:e.pointerId,x:e.clientX,y:e.clientY,left:layer.offsetLeft,top:layer.offsetTop};
    face.setPointerCapture(e.pointerId);
  };
  face.onpointermove=e=>{
    if(move?.id!==e.pointerId)return;
    const dx=e.clientX-move.x,dy=e.clientY-move.y;
    if(!moved&&Math.hypot(dx,dy)<4)return;
    moved=true;place(move.left+dx,move.top+dy);
  };
  face.onlostpointercapture=face.onpointercancel=e=>{
    if(move?.id!==e.pointerId)return;
    if(moved)persist();
    move=null;
  };
  face.onkeydown=e=>{
    const shift={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(!shift)return;
    e.preventDefault();e.stopPropagation();
    place(layer.offsetLeft+16*shift[0],layer.offsetTop+16*shift[1]);persist();
  };
  addEventListener('resize',()=>place());
  function update(data){
    if(!Array.isArray(data?.pets))return;
    pets=data.pets;
    select.replaceChildren(new Option('不显示',''),...pets.map(p=>new Option(p.name,p.id)));
    row.hidden=!pets.length;
    choices.classList.toggle('has-pets',!!pets.length);
    choose(id,!!id&&!pets.some(p=>p.id===id));
  }
  return {update};
})();
