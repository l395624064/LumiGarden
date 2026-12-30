// Local renderer for the two signed v1.0 programs. This bridge owns the
// document fragment, animation, input and audio, but never owns queue players.
import * as THREE from '../../vendor/three/three.module.min.js';
import {RoundedBoxGeometry} from '../../vendor/three/RoundedBoxGeometry.js';


const T={...THREE,RoundedBoxGeometry};
export function openMidnight(stage,program,room) {
 const {kind:entry,data}=program;
 if(program.revision!==1||!['hall','ride'].includes(entry))throw Error('此互动场景需要新的三维组件');
 const root=globalThis.document,host=root.createElement('div');
 host.className='room-program';
 const shadow=host.attachShadow({mode:'open'});
 // Only the versioned local shell is markup. Never interpolate resource fields.
 shadow.innerHTML=markup;
 stage.append(host);
 const body=shadow.getElementById('presentation');
 const box=()=>stage.getBoundingClientRect();
 let innerWidth=Math.max(stage.clientWidth,2),innerHeight=Math.max(stage.clientHeight,2);
 let disposed=false,locked=false,held=false,frameId=0,projection=null,lastPanel=null;
 const stop=new AbortController(),signal=stop.signal,timers=new Set(),urls=new Set();
 const view=(obj,name,fn,opts={})=>obj.addEventListener(name,fn,{...opts,signal});
 const requestAnimationFrame=fn=>(frameId=globalThis.requestAnimationFrame(t=>{if(!disposed)fn(t)}));
 function setTimeout(fn,ms){
  const id=globalThis.setTimeout(()=>{timers.delete(id);if(!disposed)fn()},ms);
  timers.add(id);return id
 }
 function clearTimeout(id){timers.delete(id);globalThis.clearTimeout(id)}
 function file(s){
  const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const url=URL.createObjectURL(new Blob([bytes],{type:'video/webm'}));urls.add(url);return url
 }
 const FILM=[0,1,2].map(i=>file(data['film'+i])),ART={},TAPE={};
 for(const [key,value] of Object.entries(data)){
  if(['hall','family','sky','ride'].includes(key))ART[key]='data:image/webp;base64,'+value;
  else if(!key.startsWith('film'))TAPE[key]=value;
 }
 const window={
  AudioContext:globalThis.AudioContext,
  addEventListener(name,fn,opts){
   view(['resize','blur'].includes(name)?globalThis:shadow,name,fn,opts)
  }
 };
 const document={
  body,getElementById:id=>shadow.getElementById(id),createElement:tag=>root.createElement(tag),
  querySelector:s=>shadow.querySelector(s),querySelectorAll:s=>shadow.querySelectorAll(s),
  get hidden(){return disposed||locked||held||root.hidden},
  get pointerLockElement(){return shadow.pointerLockElement||null},
  exitPointerLock:()=>root.exitPointerLock(),
  addEventListener(name,fn,opts){
   if(name==='keydown'||name==='keyup'){
    view(globalThis,name,e=>{
     if(disposed||locked||held||e.cancelBubble||root.querySelector('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey)return;
     const target=e.composedPath()[0];
     // Preserve actual input targets inside a shadow root, including sliders.
     if(e.code==='Escape'){e.preventDefault();e.stopPropagation()}
     if(e.code!=='Escape'&&target?.matches?.('input,textarea,select'))return;
     fn(e);
    },{capture:true});
   }else view(name==='click'?shadow:root,name,fn,opts)
  }
 };
 // The companion owns this webview. Project the live DOM surface with the
 // same matrices used by the desktop rooms. No site pixels are read back.
 function hideGuests(){
  for(const row of room.players())if(row.video.roomSurface)row.video.roomSurface.style.visibility='hidden'
 }
 function drawGuests(planes){
  if(!live||busy||screenMode>=0||dialog||document.hidden||!planes.length){hideGuests();return}
  if(!room.players().some(row=>row.video.roomSurface))return;
  if(lastPanel!==planes[0]||!projection){
   lastPanel=planes[0];
   const faces=planes.map(({m,id})=>{m.userData.source=id;return m});
   const players=Array.from({length:Media.count()},(_,i)=>({get roomSurface(){
    const f=Media.source(i);
    return f?.external?f.v.roomSurface:null
   }}));
   projection=room.project(faces,players,live.cam);
  }
  projection.resize(innerWidth,innerHeight);
  projection.draw();
 }
 // The rest of this function is compiled from the same scene sources as
 // the reviewed offline HTML. No code, URL or import is read from the ZIP.


// ---- core ----
const $=id=>document.getElementById(id),PI=Math.PI,TAU=PI*2,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,V=(...v)=>new T.Vector3(...v),deg=PI/180,rand=(a=0,b=1)=>a+(b-a)*Math.random(),smooth=t=>clamp(t)**2*(3-2*clamp(t)),damp=(a,b,k,d)=>mix(a,b,1-Math.exp(-k*d)),mod=(a,b)=>(a%b+b)%b;
const rng=n=>()=>((n=(Math.imul(1664525,n)+1013904223)>>>0)/4294967296);
const textSafe=k=>String(k).replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]));
const glyphs={
 files:'M3 5h6l2 2h10v13H3z M3 10h18 M7 14h5',timer:'M12 4a9 9 0 1 0 .1 0M12 8v5l3 2 M9 2h6',more:'M3.5 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0M11 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0M18.5 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0',
 heart:'M2 12h5l3-7 4 14 3-7h5',
 film:'M3 4h18v16H3zM7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4',arrow:'M5 12h14m-6-6 6 6-6 6',left:'M19 12H5m6-6-6 6 6 6',sliders:'M3 7h4m5 0h9M3 17h10m5 0h3M7 7a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0M13 17a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0',full:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',play:'M6 4v16l14-8Z',pause:'M8 5v14M16 5v14',pad:'M7 6h10c5 0 7 19 0 12l-2-2H9l-2 2C0 25 2 6 7 6ZM6 11h4m-2-2v4m7-1h.2m2-2h.2',alert:'M12 3 2 20h20L12 3ZM12 9v4m0 3v.3',book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1Zm0 0v14',torch:'M10 2l7 7-3 3-3 .8-7 7-3-3 7-7 .6-4Z M13 1l6 6m2-4 1-1M8 12l2 2',compass:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM16 8l-2.5 5.5L8 16l2.5-5.5Z',watch:'M2 4h20v14H2zM9 21h6m-5-13v6l5-3Z',sound:'M3 9h4l5-5v16l-5-5H3Zm13-1a6 6 0 0 1 0 8m3-11a11 11 0 0 1 0 14',mute:'M3 9h4l5-5v16l-5-5H3Zm13 1 5 5m0-5-5 5',help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM9.5 9a2.5 2.5 0 1 1 4 2L12 13m0 3v.3',hand:'M5 14 9 18V5a1.5 1.5 0 0 1 3 0v8-5a1.5 1.5 0 0 1 3 0v5-4a1.5 1.5 0 0 1 3 0v5-3a1.5 1.5 0 0 1 3 0v5c0 8-9 8-12 5l-6-6q-1-3 2-1Z',exit:'M4 12h16M4 12l6-6M4 12l6 6m6-15h5v18h-5',seat:'M6 14 4 5q2-3 4-1l3 9h7a2 2 0 0 1 0 4H8l-2-3ZM9 17v4m8-4v4',close:'M5 5l14 14M19 5 5 19',eye:'M2 12q10-15 20 0-10 15-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',reset:'M3 9q6-11 15-4a9 9 0 1 1-14 10M3 4v5h5',plus:'M5 12h14M12 5v14',pen:'M4 21l1-5L17 4q4-2 4 3L9 19Z',home:'M3 11 12 3l9 8m-16-1v11h14V10M10 21v-7h4v7'
};
const svg=d=>'<svg viewBox="0 0 24 24" fill="'+(d==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(d==='pause'?'3.2':'1.65')+'" stroke-linejoin="round" stroke-linecap="round"><path d="'+glyphs[d]+'"/></svg>',ico=d=>'<i data-i="'+d+'">'+svg(d)+'</i>';
document.querySelectorAll('[data-i]').forEach(el=>el.innerHTML=svg(el.dataset.i));
const put=(key,s)=>{const el=$(key);if(el.textContent!==s)el.textContent=s};
const storage={get(k,def){try{return JSON.parse(localStorage.getItem('lg.midnight.1.'+k))??def}catch{return def}},set(k,v){try{localStorage.setItem('lg.midnight.1.'+k,JSON.stringify(v));return true}catch{return false}}};
const pref=Object.assign({fx:46,movie:65,scare:2,brightness:100,quality:'auto',comfort:matchMedia('(prefers-reduced-motion:reduce)').matches,caption:true,sensitivity:95,repeat:true},storage.get('prefs',{}));
const savePref=()=>storage.set('prefs',pref),locks=new Set(),stick={x:0,y:0},has=k=>Number(locks.has(k));
let kind='hall',live=null,renderer=null,screenMode=-1,dialog='',closing=null,splash=true,lastInput=0,frame=0,drag=null,idle=false,autoScale=1,busy=false,flagAudio=false,painted=false,noticeTimer,cueTime=0,freeing=false;
const isLobby=()=>!$('lobby').hidden;
const active=()=>!!live&&!dialog&&screenMode<0&&!busy&&!document.hidden;
const cue=(s,d=3)=>{put('cue',s);$('cue').hidden=!s;cueTime=d};
const say=(s,d=2600)=>{clearTimeout(noticeTimer);put('toast',s);$('toast').hidden=false;noticeTimer=setTimeout(()=>$('toast').hidden=true,d)};
const chapter=(part,goal,clue)=>{put('part',kind==='hall'&&live?.cycle?'循环 '+formatNum(live.cycle)+'　 ·　'+part:part);put('goal',goal);put('clue',clue||'')};
const actionHint=(msg,lit=false)=>{$('prompt').hidden=!msg;put('verb',msg||'');$('reticle').classList.toggle('lit',lit)};
const resetInput=()=>{locks.clear();drag=null;stick.x=stick.y=0;$('joystick').firstElementChild.style.transform='';};
const retake=()=>{lastInput=performance.now();if(!$('idleGuide').hidden)$('idleGuide').hidden=true;if(idle){idle=false;$('playHud').classList.remove('idle');$('focus').classList.remove('idle')}};
const stopLock=()=>{if(document.pointerLockElement){freeing=true;document.exitPointerLock()}};
const panel=()=> $('panel');
function dismiss(call=true){
 if(!dialog)return;
 const fn=closing;dialog='';closing=null;$('shade').hidden=true;panel().replaceChildren();resetInput();retake();
 if(call&&fn)fn(); if(active())$('stage').focus({preventScroll:true});
}
function showPanel({id,title,cap='',html='',buttons=[],back=null,fixed=false,wide=false}){
 resetInput();stopLock();$('idleGuide').hidden=true;$('dock').hidden=true;$('moreTools').setAttribute('aria-expanded','false');dialog=id;closing=back;
 const el=panel();el.className=wide?'wide':'';
 $('shade').hidden=false;$('shade').setAttribute('aria-label',title);
 el.innerHTML=(fixed?'':'<button class="x" title="关闭">'+ico('close')+'</button>')+'<span class="cap">'+cap+'</span><h2>'+title+'</h2>'+html;
 if(!fixed)el.querySelector('.x').onclick=()=>dismiss();
 if(buttons.length){
  const foot=document.createElement('div');foot.className='actions';
  for(const [label,fn,cls='outline'] of buttons){
   const b=document.createElement('button');b.className=cls;b.textContent=label;foot.append(b);
   b.onclick=()=>{if(fn){dismiss(false);fn()}else dismiss()};
  }
  el.append(foot);
 }
 el.scrollTop=0;
}
const solutionFocus=()=>{if(dialog&&!panel().querySelector('.x'))return;dismiss()};
const formatNum=n=>String(n).padStart(2,'0');
const aimScene=(w,h)=>{if(!live)return;live.cam.aspect=w/h;live.cam.fov=Math.max(live.fov||66,Math.min(93,2*Math.atan(Math.tan((live.fov||66)*deg/2)*1.25*w**-1*h)/deg));live.cam.updateProjectionMatrix()};
function adjust(){
 if(!renderer)return;
 const w=Math.max(2,innerWidth),h=Math.max(2,innerHeight);
 const scale=({high:1.4,medium:1,low:.68,auto:autoScale})[pref.quality]||1;
 renderer.setPixelRatio(Math.min(devicePixelRatio*scale,1.8,Math.sqrt(2200000*scale*scale/(w*h))));
 renderer.setSize(w,h,false);renderer.shadowMap.enabled=pref.quality!=='low';
 renderer.toneMappingExposure=pref.brightness/100;
 aimScene(w,h);
}
function createRenderer(){
 if(renderer)return;
 const canvas=$('stage');
 const gl=canvas.getContext('webgl2',{antialias:true,powerPreference:'high-performance',alpha:false,stencil:false});
 if(!gl)throw Error('WebGL 2 不可用，请使用已开启硬件加速的新版浏览器。');
 renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true});
 renderer.shadowMap.type=T.PCFShadowMap;
 renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.debug.onShaderError=(gl,p,v,f)=>{console.error('[shader]',gl.getProgramInfoLog(p),gl.getShaderInfoLog(v),gl.getShaderInfoLog(f));};
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();say('三维上下文中断，正在尝试恢复…')});
 canvas.addEventListener('webglcontextrestored',()=>{adjust();say('画面已恢复')});
}
const now=()=>performance.now()/1000;
function useTexture(canvas){
 const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
}
function paint(w,h,fn){
 const el=document.createElement('canvas');el.width=w;el.height=h;
 fn(el.getContext('2d'),w,h);return useTexture(el)
}
const mapImage=(file)=>{const tex=new T.TextureLoader().load(ART[file]);tex.colorSpace=T.SRGBColorSpace;return tex};
const prngLight=(t,s=0)=>Math.sin(t*4.3+s)*.06+Math.sin(t*13.85+s)*.04+Math.cos(t*7.4)*.03;
function gradient(ctx,w,h,colors,across=false){const g=ctx.createLinearGradient(0,0,across?w:0,across?0:h);colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));ctx.fillStyle=g;ctx.fillRect(0,0,w,h)}
function grain(ctx,w,h,str=10,seed=140){
 const d=ctx.getImageData(0,0,w,h),r=rng(seed);
 for(let i=0;i<d.data.length;i+=4){const v=str*(r()+r()-1);for(let k=0;k<3;k++)d.data[i+k]+=v}ctx.putImageData(d,0,0)
}
function repeat(tex,a,b){tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(a,b);return tex}
function disposeTree(node){
 const g=new Set(),m=new Set(),tex=new Set();
 node.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.isLight)o.shadow?.dispose();if(o.geometry&&!o.isSprite)g.add(o.geometry);if(o.material)for(const x of (Array.isArray(o.material)?o.material:[o.material]))m.add(x)});
 for(const x of m){for(const v of Object.values(x))if(v?.isTexture&&!v.userData.keep)tex.add(v);x.dispose()}
 tex.forEach(t=>t.dispose());g.forEach(t=>t.dispose())
}

;

// ---- resonance ----
// Late fields are generated from timed wall returns and a progressively
// darker stereo diffuse tail. The direct HRTF path never passes through this
// graph. Early reflections of individual sources travel on separate delays.
const FIELD_ROOMS={
 timber:{seed:186,length:1.153,lead:.016,body:.72,top:.34,damp:.146,send:.242,taps:[.0181,.0273,.0341,.0488,.082]},
 void:{seed:982,length:2.637,lead:.077,body:2.638,top:1.01,damp:.09,send:.373,taps:[.083,.129,.251,.284,.373,.411]},
 brine:{seed:341,length:1.976,lead:.033,body:1.745,top:.28,damp:.036,send:.302,taps:[.037,.063,.098,.133,.23]},
 coast:{seed:613,length:1.166,lead:.051,body:1.008,top:.544,damp:.19,send:.178,taps:[.057,.121,.167]},
 nave:{seed:342,length:2.723,lead:.022,body:2.674,top:1.24,damp:.12,send:.372,taps:[.031,.049,.102,.118,.151,.202]}
};
class LateField{
 constructor(host){
  this.host=host;this.ctx=host.ctx;this.input=this.ctx.createGain();this.buffers=new Map;this.units=[];
  this.dry=host.dry;this.dry.connect(this.input);
  this.kind='';this.mixes={};this.dryBed=1
 }
 impulse(name){
  if(this.buffers.has(name))return this.buffers.get(name);
  const f=FIELD_ROOMS[name],sr=this.ctx.sampleRate,ir=this.ctx.createBuffer(2,Math.ceil(sr*f.length),sr);
  const rv=rng(f.seed),high=Math.exp(-6.908/(f.top*sr)),low=Math.exp(-6.908/(f.body*sr));
  for(let ch=0;ch<2;ch++){
   const a=ir.getChannelData(ch);let x=0,k=1,h=1,g=0;
   for(let i=Math.floor(f.lead*sr);i<a.length;i++){
    const white=rv()*2-1,fall=1-Math.min(1,k);
    x+=(white-x)*f.damp;
    g+=.0021*(1-g);
    const v=(x*.84*k+(white-x)*.151*h)*g;
    a[i]=v*(.844+.07*fall);
    k*=low;h*=high
   }
   // Offset each wall on the opposite side, never the direct attack.
   f.taps.forEach((at,j)=>{
    const alpha=((j+ch)%2?1:-1),m=Math.floor((at+.0014*alpha+rv()*.00031)*sr);
    for(let i=0;i<24;i++)a[m+i]+=alpha*.887*(.459+rv()*.541)*Math.exp(-.27*i)/(j+1)
   })
  }
  this.buffers.set(name,ir);return ir
 }
 enter(hall){
  this.clear();this.kind=hall?'hall':'sea';
  for(const name of (hall?['timber','void']:['brine','coast','nave'])){
   const unit=this.ctx.createConvolver(),amount=this.ctx.createGain();
   amount.gain.value=0;unit.buffer=this.impulse(name);
   this.input.connect(amount).connect(unit).connect(this.host.out);
   this.units.push({name,unit,amount});this.mixes[name]=0
  }
 }
 mix(scene,t){
  let next={},dry=1;
  if(this.kind==='hall'){
   const portal=scene.passage?.stage;
   const v=portal==='dark'||portal==='in'?1:portal?.53:0;
   const far=scene.pos.z<-8.93?.25:0;
   const factor=scene.silver?.visit==='gallery'?.118:0;
   next={timber:1-.848*v-far,void:v+far+(v?0:factor)};dry=1-.1*v;
  }else{
   const d=scene.d,wet=smooth((1-scene.cam.position.y)/6);
   const crossing=Math.max(riseFall(d,10,17,30,67),riseFall(d,187,263,334,442),riseFall(d,1968,2010,2111,2155),
    riseFall(d,2669,2764,2929,3081),riseFall(d,3117,3196,3281,3322),riseFall(d,4036,4103,4284,4391),scene.phase==='ticket'?.69:0);
   next={coast:(1-wet)*(1-.85*crossing),brine:wet*(1-.761*crossing),nave:crossing};
   // A short partial vacuum before a close pass makes room for the attack.
   dry=1-(scene.islands?.horrors?.hush||0)
  }
  this.dryBed=dry;
  for(const {name,amount}of this.units){
   const v=clamp(next[name]||0);
   if(Math.abs(this.mixes[name]-v)<.004)continue;
   this.mixes[name]=v;
   amount.gain.setTargetAtTime(FIELD_ROOMS[name].send*v,t,.172)
  }
 }
 clear(){
  this.input.disconnect();
  for(const {amount,unit}of this.units){
   amount.disconnect();unit.disconnect()
  }
  this.units=[];this.mixes={};this.kind='';this.dryBed=1
 }
}

// The damped paper actually changes pitch as the fold recovers from a gust.
// Use one fixed number of acoustic emitters even after a hundred passages.
function rustlingRoom(field,a,time,up){
 const air=a.air;if(!air||!a.peels?.length)return;
 const strength=clamp((air.power||0)*.557+(air.thrust||0)*.416);
 const here=a.cam.position,rumple=field.rumple||=( {point:V(),focus:V(),index:0,tip:0} );
 const sample=rumple.point;
 let distance=Infinity,pick;
 for(const p of a.peels){
  if(!p.obj.visible)continue;p.obj.getWorldPosition(sample);
  const z=sample.distanceToSquared(here);
  if(z<distance){distance=z;pick=p}
 }
 if(pick){
  const angle=pick.flap[pick.flap.length-1];
  const flutter=Math.min(.737,Math.abs(rumple.tip-angle)*3.12);rumple.tip=angle;
  pick.obj.getWorldPosition(rumple.focus);
  field.bed('fold',rumple.focus,{freq:1790,open:8188,wet:.48,Q:.886,radius:1.84},(.002+strength*(.015+flutter*.1))*up,.81+flutter*.16,1472+2565*flutter+399*Math.sin(time*3))
 }
 if(a.power?.lit||field.beds.has('tallow')){
  const feed=a.power?.lit?up*(.012+.008*Math.sin(time*14.07)**2+.014*strength):0;
  field.bed('tallow',p=>a.cam.localToWorld(p.set(.327,-.241,-.32)),{radius:.682,freq:2912,Q:.666,wet:.126,simple:true},feed,.68+strength*.27,1661+974*strength)
 }
}

;

// ---- sound ----
// Environmental sound effects synthesized locally on the audio clock. No music or network samples.
class Foley{
 constructor(){this.muted=false;this.loops=new Map;this.bank=new Map;this.last=-4;this.events=[]}
 resume(){
  try{if(!this.ctx)this.init();if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{})}catch{}
 }
 init(){
  const c=this.ctx=new (window.AudioContext||window.webkitAudioContext)();
  const out=this.out=c.createGain(),lim=c.createDynamicsCompressor();
  out.gain.value=0;lim.threshold.value=-15;lim.knee.value=12;lim.ratio.value=9;lim.attack.value=.005;lim.release.value=.24;
  out.connect(lim).connect(c.destination);this.meter=lim;
  this.dry=c.createGain();this.dry.connect(out);
  const noise=c.createBuffer(1,c.sampleRate*4,c.sampleRate),r=rng(6461);
  const a=noise.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=r()*2-1;
  this.noise=noise;
  this.space=new LateField(this);this.echo=this.space.input;this.field=new EchoWorld(this);
 }
 make(wave,hz,pan,q=1){
  const c=this.ctx,o=wave==='noise'?c.createBufferSource():c.createOscillator(),f=c.createBiquadFilter(),g=c.createGain(),p=c.createStereoPanner();
  if(wave==='noise'){o.buffer=this.noise;o.loop=true;f.type='bandpass';f.frequency.value=hz;f.Q.value=q;o.connect(f).connect(g)}
  else{o.type=wave;o.frequency.value=hz;o.connect(g)}
  p.pan.value=this.route?0:clamp(pan,-1,1);g.connect(p).connect(this.route||this.dry);
  return {o,g:g.gain,f:wave==='noise'?f.frequency:o.frequency,p:p.pan}
 }
 hit(wave,hz,end,dur,vol,delay=0,pan=0,attack=.009,q=.8){
  if(!this.ctx||!live||this.muted)return;
const c=this.ctx,start=c.currentTime+delay,b=this.make(wave,hz,pan,q);
  b.f.setValueAtTime(hz,start);b.f.exponentialRampToValueAtTime(end,start+dur);
  b.g.setValueAtTime(.00001,start);b.g.linearRampToValueAtTime(vol,start+Math.min(attack,dur*.5));b.g.exponentialRampToValueAtTime(.00001,start+dur);
  if(wave==='noise')b.o.start(start,rand(0,2));else b.o.start(start);
  b.o.stop(start+dur+.01);this.events.push(b.o);b.o.onended=()=>{const i=this.events.indexOf(b.o);if(i>=0)this.events.splice(i,1)}
 }
 bed(id,w,hz,v,q=.75,pan=0){
  if(!this.ctx)return;
  let b=this.loops.get(id);const c=this.ctx;
  if(!b){b=this.make(w,hz,pan,q);b.g.value=0;b.o.start();this.loops.set(id,b)}
  b.g.setTargetAtTime(v,c.currentTime,.16);b.f.setTargetAtTime(hz,c.currentTime,.2);b.p.setTargetAtTime(pan,c.currentTime,.35)
 }
 update(){
  if(!this.ctx)return;const t=this.ctx.currentTime;
  const hidden=document.hidden||screenMode>=0||dialog==='pause';
  if(this.parked!==hidden){
   this.parked=hidden;
   if(hidden&&this.ctx.state==='running')this.ctx.suspend().catch(()=>{});
   if(!hidden&&live)this.resume()
  }
  if(!hidden&&live&&!busy&&this.field)this.field.update(t);
  if(t-this.last<.048&&!hidden)return;this.last=t;
  const silence=this.muted||!live||screenMode>=0||busy||document.hidden;
  const playing=!silence&&Media.source(Media.main());
  const film=playing&&!playing.demo&&!playing.v.paused&&!playing.v.muted&&playing.v.volume>.001;
  const g=silence?0:(pref.fx/100)*(this.field?.telling?.94:dialog?.38:film?.54:1);
  this.out.gain.setTargetAtTime(g,t,.07);
 }
 at(id,anchor,k=1,opt={}){
  if(!this.ctx||!live||this.muted)return;
  if(!this.field||!anchor)return this.play(id,0,k);
  return this.field.fire(id,anchor,k,opt)
 }
 clear(){
  this.field?.clear();
  for(const b of this.loops.values())try{b.o.stop()}catch{}this.loops.clear();
  for(const e of this.events)try{e.stop()}catch{}this.events.length=0;this.last=-4;
  if(this.ctx)this.out.gain.setTargetAtTime(0,this.ctx.currentTime,.015)
 }
 // Unpitched animal calls: a pair of irregular, pressure-driven vocal folds,
 // friction, air and changing resonance. No recorded animal/song samples.
 larynx(type){
  if(this.bank.has(type))return this.bank.get(type);
  const c=this.ctx,R=17500,S=type==='shell',A=type==='wing',r=rng(S?328:A?92771:4208);
  const buffer=c.createBuffer(1,R*(S?3.84:A?4.78:5.24),R),v=buffer.getChannelData(0);
  let f=0,f2=0,pulse=1,hum=0,noise=0,waver=0,drift=0,st=0;
  function throat(hz,damping){
   const q=Math.exp(-TAU*damping/R),g=2*q*Math.cos(TAU*hz/R);
   let z=0,y=0;return x=>{const h=g*y-q*q*z+(1-q)*x;z=y;y=h;return h}
  }
  const low=throat(A?195:S?296:121,A?49:26),high=throat(A?670:S?1120:396,A?101:S?151:86);
  const rasp=throat(A?1410:S?1840:805,198);
  const base=A?71:S?112:43,nu=A?1.43:S?2.16:.71;
  for(let i=0;i<v.length;i++){
   const t=i/R,u=i/v.length;
   const n=2*r()-1;noise+=.041*(n-noise);hum+=.008*(n-hum);
   waver+=.00084*(n-waver);drift+=.00019*(n-drift);
   const ribs=.5+.5*Math.sin(nu*TAU*t+2.5*u+Math.sin(t*7.32)*.41);
   const strike=A?smooth((u-.12)*4)*(1-smooth((u-.36)*1.86)):S?ribs:1-u;
   const bend=(A?.72:S?.86:.71)+.53*strike+.07*ribs+1.28*waver+1.47*drift;
   f+=base*bend/R*pulse;
   f2+=base*(S?1.49:A?.504:.61)*(bend+.26*hum+.053*Math.cos(t*17.3))/R;
   if(f>=1){f--;pulse=.94+.125*r()}if(f2>=1)f2--;
   const mouth=clamp(.81+2.72*drift+.16*ribs,.43,.96);
   let flow=f<mouth?Math.sin(f*PI/mouth):0;
   flow=flow*flow*(.81+.49*noise)+.46*Math.sin(f2*TAU+hum);
   let drive=(flow-st)*R/base+.86*noise;st=flow;
   const color=.33*low(drive)+1.12*high(drive+n*.81)+(.45+1.71*ribs)*rasp(.68*n+drive*.56);
   const blow=smooth(u*6)*(1-smooth((u-.47)/.53))*(S?.31+.71*ribs:.83+.15*ribs+.56*hum);
   const air=hum*1.17+noise*.36;
   v[i]=.68*Math.tanh(color*.084)*blow+air*smooth(15*u)*(1-smooth(u))*.39
  }
  this.bank.set(type,buffer);return buffer
 }
 voice(type,k){
  const c=this.ctx,src=c.createBufferSource(),gain=c.createGain(),air=c.createBiquadFilter(),s=c.currentTime;
  const isWing=type==='wing',isShell=type==='shell';
  src.buffer=this.larynx(type);
  const hz=isWing?3200:isShell?3010:1790,r=rand(.92,1.064);
  src.playbackRate.setValueAtTime(r*(isWing?1.15:1),s);
  src.playbackRate.linearRampToValueAtTime(r*.922,s+src.buffer.duration*.68);
  air.frequency.setValueAtTime(hz*.4,s);air.frequency.linearRampToValueAtTime(hz,s+rand(.61,1.53));
  air.frequency.exponentialRampToValueAtTime(490,s+src.buffer.duration);
  gain.gain.value=k*(isShell?.345:isWing?.39:.326);
  src.connect(air).connect(gain).connect(this.route||this.dry);src.start();
  this.events.push(src);src.onended=()=>{const i=this.events.indexOf(src);if(i>=0)this.events.splice(i,1)}
 }
 play(id,x=0,k=1){
  if(!this.ctx||!live||this.muted)return;
  if(!this.route&&this.field&&this.field.spot(id,x,k))return;
  if(pref.scare<2&&['crack','slam','crash','scare','thunder','slap','call','knock','ring','snap','rattle'].includes(id))k*=pref.scare===0?.24:.64;
  const H=(wave,z,y,d,g,start=0,pan=x,a,q)=>this.hit(wave,z,y,d,k*g,start,pan,a,q);
  const N=(z,y,d,g,s=0,p=x,q=.9,a=.006)=>H('noise',z,y,d,g,s,p,a,q);
  const P=(z,y,d,g,s=0,p=x,a=.006)=>H('sine',z,y,d,g,s,p,a);
  const tap=(t=0)=>{N(2600,180,.12,.16,t);P(240,63,.26,.095,t)};
  switch(id){
   case 'step':{const l=rand(0,1);N(110+30*l,53,.32,.43);N(1730,430,.23,.105,.049);P(88+10*l,42,.33,.11);if(l>.67)N(436,316,.64,.11,.12,x,15,.032);break}
   case 'wade':
    N(4436,612,.32,.1,0,x,.92,.016);N(260,108,.56,.57,0,x,2,.1);
    for(let i=0;i<5;i++)P(rand(380,740),rand(700,1160),.061,.028,rand(0,.18));break;
   case 'rocker':{
    const a=rand(.89,1.08);N(286*a,184*a,.811,.28,0,x,4,.111);
    N(686*a,364*a,.575,.165,.08,x,12,.135);P(146*a,132*a,.46,.036,.041,x,.12);
    for(let i=0;i<7;i++)N(1240*a,817*a,.066,.088,.187+.026*i+.0018*i*i,x,5);break
   }
   case 'bridle':N(1372,798,.347,.215,0,x,12,.083);N(334,172,.263,.171,.148,x,6);P(251,177,.126,.034,.116);P(1907,1811,.223,.015,.146);break;
   case 'latex':N(289,140,.209,.18,.033,x,7,.03);N(1266,1891,.163,.136,.01,x,4,.047);P(486,899,.114,.029,.056);break;
   case 'leaf':
    for(let i=0;i<27;i++){
     N(rand(2121,5187),571,.096,.053,i*.024+rand(.0,.016),x,4.1,.015);
     if(i%4===1)N(733,382,.133,.051,i*.031+.022,x,8.6)
    }
    break;
   case 'scuttle':for(let i=0;i<23;i++){N(rand(1877,3102),854,.056,.094,i*.041+rand(.001,.011),x,5);if(i%4===0)P(477,235,.042,.026,i*.041)}break;
   case 'flutter':for(let i=0;i<11;i++){N(rand(950,1830),650,.107,.087,i*.048+rand(.001,.009),x,3,.032);N(3764,2243,.047,.064,.016+i*.048,x,4)}break;
   case 'slither':for(let i=0;i<31;i++){N(rand(774,4500),950,.094,.074,i*.039,x,4.2,.015);if(i%7===0)P(234+i*3,793+i,.069,.009,i*.038)}break;
   case 'drip':P(587,1244,.145,.049);P(1430,1755,.07,.018,.039);N(2001,627,.08,.16);break;
   case 'slap':N(105,57,.72,.77);N(2714,830,.115,.21);P(407,133,.27,.14);P(982,881,.79,.056,.017);N(1930,176,.53,.082,.146);break;
   case 'rattle':
    for(let i=0;i<8;i++){const t=.037*i+.009*i*i;N(3967,2393,.1,.12,t);P(1676-i*8,1068,.154,.022,t);N(332,221,.143,.28,t)}break;
   case 'switch':tap();N(5210,1450,.075,.17,.066);break;
   case 'page':for(let i=0;i<8;i++)N(rand(1300,3500),650,.18,.085,i*.04,x,1.6,.025);break;
   case 'dial':for(let i=0;i<8;i++){N(2145,840,.08,.2,i*.075);P(672,286,.07,.039,i*.075)}break;
   case 'ring':{
    // Two cast bells, a common hammer, a different decay on each partial.
    for(let i=0;i<11;i++){
     const f=(i%2?1218:964)+rand(-10,10),s=.0775*i+rand(.003,.009),v=rand(.83,1.04);
     P(f,f*.998,.42,v*.102,s);P(2.289*f,2.286*f,.214,.061*v,s);
     P(3.61*f,3.598*f,.19,.047*v,s+.002);N(4800,811,.08,.167,s,x,1.85);
     N(292,53,.1,.2,s+.029)
    }break
   }
   case 'clock':N(1850,405,.09,.12);P(912,686,.073,.026);break;
   case 'lock':tap();tap(.21);N(267,53,.32,.44,.22);N(1784,240,.45,.12,.08,x,18);break;
   case 'hinge':N(630,127,1.86,.22,.03,x,11,.25);H('triangle',294,89,1.35,.046,.09,x,.13);N(302,72,1.3,.39,0,x,3,.43);break;
   case 'slam':P(144,26,1.3,.52);N(255,37,1.45,1.3);N(1980,237,.34,.34);N(181,68,.43,.55,.18);break;
   case 'crack':for(let i=0;i<26;i++)N(rand(450,7450),1790,rand(.2,1.1),.081,i*.019,rand(-.6,.6),7);break;
   case 'knock':for(const v of [0,.23,.71]){P(156,61,.38,.205,v);N(375,94,.4,.66,v);N(2100,458,.21,.072,v)}break;
   case 'breath':N(490,1110,1.62,.15,0,x,1.9,.55);N(1270,540,2.2,.122,1,x,1.7,.35);break;
   case 'whisper':for(let i=0;i<10;i++){const pan=clamp(x+i*.16,-1,1);N(rand(650,1600),580,.45,.14,.12*i,pan,3,.07);N(4400,2200,.42,.05,.12*i,pan,5,.06)}break;
   case 'pulse':P(88,35,.34,.27);P(64,30,.47,.22,.18);break;
   case 'hiss':N(500,3520,1.75,.18,0,x,.5,.42);break;
   case 'scare':
    H('triangle',146,26,.99,.33);P(109,31,1.48,.53);
    for(let i=0;i<5;i++)N(1030+i*359,140+i*99,.79+i*.19,.25,i*.013,rand(-.6,.6),7);
    N(105,612,1.44,.69);N(2310,73,.37,.253);break;
   case 'signal':N(550,393,1.6,.24,0,x,20,.1);P(791,746,1.95,.043);P(786,740,1.18,.07);break;
   case 'ticket':tap();N(2135,380,.25,.22,.06);tap(.147);break;
   case 'rail':N(282,106,.18,.24);N(1940,868,.089,.069,.031);P(128,43,.14,.082);break;
   case 'horn':for(let i=0;i<3;i++){const z=115+i*3;H('triangle',z,z*.72,4.2,.08,.05*i,x,.45)}N(368,85,5,.48,.05,x,4,.58);break;
   case 'splash':N(77,327,2.45,1.12,0,x,.6,.14);N(2970,550,2.56,.33,.05,x,1.2,.35);N(285,55,3,.85,.21,x,1.7,.08);break;
   case 'thunder':N(382,46,2.7,.79);N(130,47,5,1.24,.09,x,1,.27);N(89,47,3.4,1.2,.88,-x,.7,.51);break;
   case 'sonar':P(674,623,1.9,.044);P(589,612,1.4,.025,.05);break;
   case 'bubble':P(260,712,.24,.04);P(210,510,.39,.031,.093);break;
   case 'call':{
    const which=live.d<500?'deep':live.d<860?'shell':'wing';
    this.voice(which,k);
    if(which==='shell'){
     for(let j=0,s=.113;j<6;j++,s+=rand(.089,.242)){
      N(1970,560,.151,.14,s,x,1.27,.003);N(493,72,.32,.38,s+.042,x,1.8,.01)
     }
    }
    N(154,48,4.86,.83,.06,x,2.6,.92);N(410,122,3.67,.33,.21,x,5,.71);break
   }
  }
 }
}
const fx=new Foley();

;

// ---- acoustic ----
// The acoustic simulation lives on the AudioContext clock. Positions are in metres,
// transformed into the listener's local basis before spatialization, including roll.
class EchoWorld{
 constructor(host){
  this.fx=host;this.c=host.ctx;this.tubes=new Set();this.beds=new Map();
  this.tape={};this.cache={};this.inv=new T.Quaternion();this.rng=rng(43026);
  this.next=-1;this.story=null;this.air=null;this.same=null;this.hall=false;
  for(const [k,s] of Object.entries(TAPE)){
   const b=Uint8Array.from(atob(s),ch=>ch.charCodeAt(0));
   this.c.decodeAudioData(b.buffer).then(wav=>this.tape[k]=k==='keel'||k==='window'?this.join(wav):wav).catch(()=>{})
  }
 }
 // Redistribute the ends of long field recordings under a constant-power crossfade.
 join(w){
  const samples=w.getChannelData(0),edge=Math.round(.96*w.sampleRate),n=w.length-edge;
  const clip=this.c.createBuffer(1,n,w.sampleRate),x=clip.getChannelData(0);x.set(samples.subarray(edge));
  for(let i=0;i<edge;i++){
   const t=i/edge*PI/2;
   x[n-edge+i]=samples[n+i]*Math.cos(t)+samples[i]*Math.sin(t)
  }
  return clip
 }
 get telling(){return !!this.story}
 get remaining(){return this.story?Math.max(0,this.story.end-this.c.currentTime):0}
 gain(k){const g=this.c.createGain();g.gain.value=k;return g}
 tune(p,v,t,dt=.028,first=false){if(first)p.value=v;else p.setTargetAtTime(v,t,dt)}
 filter(hz,type='lowpass',q=.66){const f=this.c.createBiquadFilter();f.type=type;f.frequency.value=hz;f.Q.value=q;return f}
 start(scene){
  if(this.same===scene)return;
  if(this.same)this.clear();
  this.same=scene;this.hall=!!scene.phoneBay;
  this.fx.space.enter(this.hall);
  if(!this.hall)for(const t of ['deep','shell','wing'])this.fx.larynx(t);
  this.rains=this.hall?scene.windows.map(w=>w.getWorldPosition(V())):[];
  this.nextDrop=this.c.currentTime+.5;this.rumple=null;
  this.arrival=this.c.currentTime;
  this.inv.copy(scene.cam.quaternion).invert()
 }
 source(anchor,options={},secs=2.5){
  const c=this.c,now=c.currentTime;
  if(!this.same&&live)this.start(live);
  const g=this.gain(1),air=this.filter(15250),direct=this.gain(0),ear=c.createPanner();
  ear.panningModel=options.simple?'equalpower':'HRTF';ear.distanceModel='inverse';
  ear.refDistance=1;ear.rolloffFactor=0;ear.maxDistance=2048;
  // Early reflection on an opposing surface reaches the other ear slightly later.
  const bounce=c.createStereoPanner(),delay=c.createDelay(.22),send=this.gain(0),tail=this.gain(0);
  g.connect(air).connect(direct).connect(ear).connect(this.fx.out);
  air.connect(delay).connect(this.filter(this.hall?3450:1790)).connect(send).connect(bounce).connect(this.fx.out);
  air.connect(tail).connect(this.fx.echo);
  const p={anchor,options,direct,g,air,ear,bounce,delay,send,tail,at:now,end:now+secs,pos:V(),vec:V(),destroy:()=>{
   try{g.disconnect();air.disconnect();ear.disconnect();bounce.disconnect();tail.disconnect();p.source?.stop()}catch{}
   this.tubes.delete(p)
  }};
  this.tubes.add(p);this.updateOne(p,now,true);return p
 }
 // The inner corner of the L-shaped landing is an acoustic portal. Blocking the
 // source bends localization toward it, removes treble and leaves a longer tail.
 updateOne(p,t,first){
  const a=this.same,C=a.cam,x=C.position,o=p.options;
  if(typeof p.anchor==='function'){const v=p.anchor(p.pos,t-p.at);if(v&&v!==p.pos)p.pos.copy(v)}
  else p.pos.copy(p.anchor);
  if(!Number.isFinite(p.pos.x+p.pos.y+p.pos.z))return;
  const r=p.vec.subVectors(p.pos,x);let d=Math.max(.1,r.length()),occlusion=0;
  if(this.hall){
   const sign=this.same.wing?.sign||1,s=p.pos,u=x.x*sign<2?x:s,v=x.x*sign<2?s:x;
   if(u.z> -5.01&&v.x*sign>1.95&&u.x*sign<1.95&&v.z<=-5.01){
    const cut=(1.95-u.x*sign)/Math.max(.15,(v.x-u.x)*sign),h=u.z+cut*(v.z-u.z);
    occlusion=smooth((h+5.45)/1.78);
    if(occlusion>0){
     const pt=V(1.52*sign,1.72,-5.37);d=mix(d,pt.distanceTo(s)+pt.distanceTo(x),occlusion);
     r.lerp(pt.sub(x),occlusion*.955)
    }
   }
  }
  if(this.hall&&((x.z<-8.85)!==(p.pos.z<-8.85))&&(Math.abs(x.x)>4||Math.abs(p.pos.x)>4)){
   const C=this.same.darkroom.entry.x,doorway=V(C,1.55,-8.71),offset=doorway.clone().sub(x),bend=clamp((Math.abs(x.x-C)+Math.abs(p.pos.x-C)-.46)*.21,.12,.97);
   occlusion=Math.max(occlusion,bend);d=mix(d,offset.length()+doorway.distanceTo(p.pos),bend);r.lerp(offset,bend)
  }
  r.applyQuaternion(this.inv);
  if(r.lengthSq()<.00001)r.set(0,0,-1);else r.normalize();
  const ref=o.radius||2.55,dist=Math.max(0,d-ref*.47),gain=(o.power??1)/(1+dist*.86/ref);
  const behind=smooth((r.z+.05)/.92),sea=this.hall?0:smooth((-x.y+1)/6);
  const low=mix(o.open||16500,o.closed||3100,sea);
  const cut=Math.max(500,low/(1+(.052*dist/(ref*.43))+.59*behind+8.8*occlusion));
  const set=(param,v,z)=>this.tune(param,v,t,z,first);
  set(p.ear.positionX,r.x*1.6,.013);set(p.ear.positionY,r.y*1.6,.013);set(p.ear.positionZ,r.z*1.6,.013);
  set(p.air.frequency,cut,.05);set(p.direct.gain,gain*(1-.12*behind)*(1-occlusion*.66),.036);
  set(p.bounce.pan,clamp(-r.x*.87-.13*Math.sin(p.pos.z),-.94,.94),.018);
  if(first)p.delay.delayTime.value=(this.hall?.012:.036)+clamp(d/348,0,.044)+this.rng()*.009;
  const wet=o.wet??1,stone=this.hall?1:.26+.37*sea;
  set(p.send.gain,wet*stone*gain*(.138+.088*occlusion),.04);
  set(p.tail.gain,wet*stone*Math.sqrt(gain)*(.61+.6*occlusion+.13*behind),.05);
  if(p.rate&&p.doppler)flybyPitch(this,p,t,d);
  p.block=occlusion;p.distance=d
 }
 fire(id,anchor,k,options={}){
  const a=this.fx;
  let sec=options.sec||({thunder:5.34,horn:5.33,call:6.28,hinge:2.23,splash:3.2,scare:2.2,breath:3.8,whisper:2,crack:1.62,rail:.37,step:.8,clock:.4,ring:1.49,drip:.42,knock:1.42,slap:1.3,dial:1.2}[id]||2);
  const node=this.source(anchor,options,sec);
  const prev=a.route;a.route=node.g;try{a.play(id,0,k)}finally{a.route=prev}
  return node
 }
 point(name){return this.same.tasks.find(o=>o.id===name)?.point}
 track(car,x,y,z){
  const a=this.same;return p=>a.cars[car].localToWorld(p.set(x,y,z))
 }
 spot(id,x,k){
  const a=live;if(!a?.cam)return false;this.start(a);
  const emit=(anchor,vol=k,opt={})=>{this.fire(id,anchor,vol,opt);return true};
  if(this.hall){
   const obj={ring:'phone',dial:'phone',clock:'clock',signal:'radio',hiss:'radio',rattle:'14',slap:'window',crack:'photo'}[id];
   if(obj)return emit(this.point(obj),k*(id==='ring'?1.48:1),{radius:id==='ring'?7:4.8,wet:id==='ring'?.53:1});
   if(id==='knock')return emit(this.point(x<-.72?'13':Math.abs(x)<.24?'exit':'14'),k,{radius:6});
   if(id==='hinge'||id==='slam')return emit(this.point(a.passage?'exit':x<-.66?'13':a.age<1?'desk':'14'),k,{radius:6});
   if(id==='thunder')return emit(V(3,8,-15),k*1.15,{radius:18,wet:1.48,open:5800});
   if(id==='drip')return emit(V(x>0?1.5:-1.5,.2,a.pos.z-1.24),k,{simple:true});
   if(id==='breath'||id==='whisper'||id==='scare'){
    const start=a.cam.position.clone().add(V(x*.97,0,.62).applyQuaternion(a.cam.quaternion));
    const anchor=(p,dt)=>{
     if(a.ghost.root.visible&&a.visitor&&dt>0){
      start.copy(a.ghost.root.position);start.y+=a.visitor.kind==='ceiling'?-1.38:1.67
     }
     return p.copy(start)
    };
    return emit(anchor,k,{radius:5,wet:1.22})
   }
  }else{
   if(id==='rail')return emit(this.track(0,x*.84,.09,.62),k,{simple:true,radius:4.6,wet:.35});
   if(id==='horn')return emit(V(-4,18,36),k,{radius:26,wet:1.72});
   if(id==='knock'||id==='pulse')return emit(this.track(2,x*.8,1.06,.6),k*1.27,{radius:6,wet:.85});
   if(id==='thunder')return emit(a.cam.position.clone().add(V(59*x,44,32)),k,{radius:96,wet:2.5});
   if(id==='sonar')return emit(a.cam.position.clone().add(V(x*19,-7,-6)),k,{radius:27,wet:1.5});
   if(id==='bubble'){
    const pos=a.cam.position.clone().add(V(x*2.4,-1.3,-1.9).applyQuaternion(a.cam.quaternion));
    return emit((p,t)=>{p.copy(pos);p.y+=t*5},k,{radius:3,sec:.6,simple:true})
   }
   if(id==='call'){
    const submerged=a.d<860,host=submerged?(a.d<500?a.beasts.deep.head:a.beasts.bell.root):a.beasts.sky.root;
    return emit(p=>host.localToWorld(p.set(0,submerged?-3:4,submerged?22:14)),k,{radius:97,wet:1.22})
   }
  }
  return false
 }
 once(key,anchor,options={}){
  let p=this.beds.get(key);
  if(!p){
   const file=this.tape[options.file];if(options.file&&!file)return;
   p=this.source(anchor,options,Infinity);
   const src=p.source=this.c.createBufferSource();
   src.buffer=file||this.fx.noise;src.loop=true;
   p.band=this.filter(options.freq||626,'bandpass',options.Q||.75);
   p.mix=this.gain(0);
   if(file)src.connect(p.mix);else src.connect(p.band).connect(p.mix);
   p.mix.connect(p.g);src.start(0,this.rng()*src.buffer.duration);this.beds.set(key,p)
  }
  return p
 }
 bed(key,anchor,options,vol,rate=1,hz){
  const p=this.once(key,anchor,options);if(!p)return;
  const now=this.c.currentTime;
  const stage=this.hall?1:this.fx.space.dryBed;
  p.mix.gain.setTargetAtTime(vol*stage,now,stage<.82?.061:.14);p.source.playbackRate.setTargetAtTime(rate,now,.31);
  if(hz)p.band.frequency.setTargetAtTime(hz,now,.137)
 }
 room(t){
  const a=this.same,up=a.passage?.stage==='dark'?.078:a.dawn?.47:1,storm=up*(.87+.19*Math.sin(.445*t)+.14*Math.cos(.192*t)+Math.max(a.skyBreak,a.garden?.shock||0)*.57);
  for(let i=0;i<this.rains.length;i++){
   const pos=this.rains[i];
   this.bed('pane'+i,pos,{freq:2084,radius:2.83,simple:i>1,open:13562},storm*(i===2?.049:.033),.76+i*.08,2240+403*Math.sin(t*.52+i))
  }
  this.bed('frameLeft',this.point('window'),{file:'window',radius:3.33,wet:.8},1.071*storm,.938+.032*Math.cos(t*.125));
  this.bed('frameRight',this.rains[0],{file:'window',radius:1.65,simple:true},.61*storm,1.17);
  this.bed('draft',this.point('exit'),{freq:282,radius:5,Q:2.1},storm*.116,1,244+82*Math.cos(.6*t)+34*Math.sin(.99*t));
  this.bed('tube',this.point('paper'),{radius:1.72,freq:6316,Q:.708,wet:.12,simple:true},.011*up);
  this.bed('base',V(-1.38,.23,3.44),{radius:1.5,freq:85,Q:5.2,wet:2,simple:true},.171*(.94+.2*Math.cos(t*1.14)),.8,93+4*Math.sin(.65*t));
  this.bed('tuner',this.point('radio'),{radius:2.07,freq:1922,Q:.615,wet:.33},(a.lap===5?.031:.0068)*up);
  rustlingRoom(this,a,t,up);
  if(t>=this.nextDrop&&!this.story&&active()){
   this.nextDrop=t+rand(2.2,a.lap>=4?5.6:8.43);
   const pos=this.rains[Math.floor(this.rng()*this.rains.length)]?.clone();
   if(pos){pos.y=.073;this.fire('drip',pos,.6,{radius:4.37,simple:true})}
  }
 }
 coast(t){
  const a=this.same,k=clamp(a.v/21),depth=smooth((1-a.cam.position.y)/5),rolling=a.paused||a.phase!=='travel'?0:k;
  this.bed('wake',this.track(0,1.15,.25,-.93),{file:'keel',radius:5,wet:.4,closed:4468},depth*(.31+.42*k),.81+.25*k);
  this.bed('pressure',this.track(2,-2.4,2.3,1.1),{file:'keel',radius:6.45,simple:true},depth*.35,.648);
  for(const sign of [-1,1]){
   this.bed('axle'+sign,this.track(sign===1?0:2,.58*sign,.16,-.12),{simple:true,Q:3.14,wet:.29,radius:2.92},rolling*.38,.93+sign*.116,135+177*k+sign*14.3);
   this.bed('sides'+sign,this.track(1,1.26*sign,1.8,sign*1.12),{radius:6,Q:.82,simple:true,wet:.35},(.031+.081*rolling)*(1-depth*.86),.85+sign*.138,607+848*rolling+135*sign*Math.sin(t))
  }
  // The wind bends around the ends of a moving gap in the sky.
  const creature=a.beasts.sky.root,over=smooth((a.d-947)/81)*(1-smooth((a.d-1231)/101));
  if(over>0||this.beds.has('wing')){
   const flap=.04+.96*Math.pow(.5+.5*Math.sin(a.t*1.27+.8),4);
   this.bed('wing',p=>creature.localToWorld(p.set(-43,9,-4)),{Q:.83,wet:1.71,radius:92},over*flap*.52,.74,145+91*flap);
   this.bed('wing2',p=>creature.localToWorld(p.set(48,7,9)),{Q:.58,wet:1.45,radius:92},over*.4*flap,1.23,204+80*flap)
  }
 }
 record(page){
  const c=this.c,a=live;if(!a?.phoneBay||![1,5].includes(page))return;
  this.start(a);this.stopRecord();
  const radio=page===5,b=this.tape.watch,now=c.currentTime,dt=.52;
  const captions=radio?[
   [.31,2.72,'长汐公馆，收到。'],[2.94,7.33,'那个……你先把门关上。'],
   [8.68,10.72,'名单我又核对了一遍。'],[10.94,13.45,'留守人数……'],[13.45,14.91,'零。']
  ]:[[.12,2.18,'听筒里，勺子磕在暖气管上。'],[2.26,4.34,'走廊深处，传来相同的节奏。'],[4.88,7.19,'哥，别挂。我们还在里面。']];
  const len=radio?14.94:7.3,s=this.story={start:now+dt,end:now+dt+len,page,captions,nodes:[]};
  if(this.fx.muted||!pref.fx)return;
  const anchor=this.point(radio?'radio':'phone');
  const out=this.source(anchor,{open:radio?7240:3620,wet:.43,radius:4.9},len+dt+.1);
  s.nodes.push(out);
  if(radio&&b){
   const tape=this.c.createBufferSource();tape.buffer=b;
   const high=this.filter(182,'highpass',.71),presence=this.filter(1642,'peaking',.72);
   presence.gain.value=1.65;
   const mid=this.filter(5590,'lowpass',.74),gain=this.gain(1.91);
   tape.connect(high).connect(presence).connect(mid).connect(gain).connect(out.g);tape.start(s.start);
   out.source=tape
  }
  const hiss=c.createBufferSource();hiss.buffer=this.fx.noise;hiss.loop=true;
  const amp=this.gain(0),flt=this.filter(radio?2628:1361,'bandpass',.62);
  hiss.connect(flt).connect(amp).connect(out.g);
  amp.gain.setValueAtTime(0,now);amp.gain.linearRampToValueAtTime(.11,now+.12);
  amp.gain.exponentialRampToValueAtTime(radio?.013:.023,s.start+.12);
  amp.gain.setValueAtTime(radio?.012:.018,s.end-.55);amp.gain.linearRampToValueAtTime(.065,s.end-.27);
  amp.gain.linearRampToValueAtTime(0,s.end-.02);hiss.start();hiss.stop(s.end);s.hiss=hiss;
  const taps=(node,base,k)=>{
   const old=this.fx.route;this.fx.route=node.g;
   try{for(const d of [.21,.45,1.26])for(const [hz,gain,tail] of [[415,.069,.55],[1123,.068,.39],[1660,.027,.65],[2957,.018,.28],[98,.117,.24]]){
    const f=hz*rand(.994,1.004);this.fx.hit('sine',f,f*.98,tail,k*gain,dt+base+d,0,.004);
    if(hz===415)this.fx.hit('noise',3003,241,.113,.256*k,dt+base+d)
   }}finally{this.fx.route=old}
  };
  if(!radio){
   taps(out,.17,.91);
   const end=this.source(this.point('14'),{wet:1.87,radius:17,power:1.67},5.41);s.nodes.push(end);taps(end,2.34,1.13)
  }else{
   const end=this.source(this.point('14'),{wet:1.4,radius:4.8,power:.73},6.47);
   s.nodes.push(end);taps(end,3.48,.44)
  }
 }
 secretVoice(anchor){
  const c=this.c;this.start(live);this.stopRecord();
  const now=c.currentTime,at=now+.148,end=at+14.67;
  const captions=[[.41,3.21,'嘘……别敲。听得见。'],[3.57,5.62,'记一下总机的号码……'],[5.62,8.55,'四，一，七，六。'],[9.04,11.52,'四一七六。'],[11.7,14.31,'你……别让他接。']];
  const s=this.story={start:at,end,page:'number',captions,nodes:[]};
  const v=this.tape.wall;
  if(!v||this.fx.muted||!pref.fx)return;
  // Keep the original pauses. A very short reflection comes from inside the
  // unlit room; only the last breath has a second, slightly delayed image.
  const out=this.source(anchor,{open:11190,wet:.59,radius:3.1,power:1.38},15.8);s.nodes.push(out);
  const src=c.createBufferSource();src.buffer=v;out.source=src;
  const low=this.filter(102,'highpass',.61),air=this.filter(7460),mid=this.filter(1966,'peaking',.77);
  mid.gain.value=1.4;
  src.connect(low).connect(mid).connect(air).connect(this.gain(1.42)).connect(out.g);
  const secondary=this.source(anchor.clone().add(V(-.51,.16,.58)),{open:3942,wet:1.19,radius:2.38,power:1.03},15.7);s.nodes.push(secondary);
  const delay=c.createDelay(.42),blend=this.gain(.062);delay.delayTime.value=.158;
  blend.gain.setValueAtTime(.062,at+10.49);blend.gain.linearRampToValueAtTime(.231,at+12.19);
  src.connect(delay).connect(this.filter(3021)).connect(blend).connect(secondary.g);
  src.start(at)
 }
 copper(anchor){
  const c=this.c;this.start(live);this.stopRecord();
  const now=c.currentTime+.31,parts=['..---','--...'],captions=[],taps=[];
  let span=0;
  for(const group of parts){
   const head=span;let code='';
   for(const symbol of group){
    const d=symbol==='.'?.133:.415;
    taps.push({at:span,len:d});code+=symbol==='.'?'·':'—';
    span+=d+.182
   }
   captions.push([head,span+.59,'〔 铜管　'+code+' 〕']);span+=.69
  }
  this.story={start:now,end:now+span+.28,page:'morse',captions,nodes:[],taps};
  if(this.fx.muted||!pref.fx)return;
  const out=this.source(anchor,{open:6120,radius:4.3,wet:.48},span+.89);this.story.nodes.push(out);
  for(const {at,len} of taps){
   const start=now+at;
   for(const [pitch,vol] of [[673,.108],[1322,.029],[1884,.021]]){
    const note=c.createOscillator(),amp=this.gain(0);note.frequency.value=pitch+rand(-2.1,2.1);
    amp.gain.setValueAtTime(0,start);amp.gain.linearRampToValueAtTime(vol,start+.008);
    amp.gain.exponentialRampToValueAtTime(.67*vol,start+len-.012);
    amp.gain.exponentialRampToValueAtTime(.00003,start+len+.083);
    note.connect(amp).connect(out.g);note.start(start);note.stop(start+len+.112)
   }
   const strike=c.createBufferSource(),g=this.gain(0);
   strike.buffer=this.fx.noise;
   g.gain.setValueAtTime(.26,start);g.gain.exponentialRampToValueAtTime(.0001,start+.089);
   strike.connect(this.filter(2830,'bandpass',1.2)).connect(g).connect(out.g);
   strike.start(start,rand(0,1.75),.103)
  }
 }
 stopRecord(){
  if(this.story){
   for(const p of this.story.nodes)p.destroy();
   try{this.story.hiss?.stop()}catch{}
   this.story=null
  }
  if($('copperScope'))$('copperScope').classList.remove('live');
  if($('transcript')){$('transcript').hidden=true;$('transcript').textContent=''}
 }
 update(t){
  if(this.next>t)return;this.next=t+.022;
  this.start(live);this.inv.copy(live.cam.quaternion).invert();
  if(t>=(this.nextBed||0)){
   this.fx.space.mix(this.same,t);
   if(this.hall)this.room(t);else this.coast(t);
   this.nextBed=t+.105
  }
  if(this.story&&t>this.story.end)this.stopRecord();
  const story=this.story,span=$('traceVoice'),overlay=$('transcript');
  let line='';
  if(story&&story.page==='number'&&t>=story.start+7.81&&live?.casebook&&!live.casebook.listened){live.casebook.listened=true;live.checkpoint()}
  if(story&&story.page==='morse'&&t>story.end-.72&&live?.casebook&&!live.casebook.heardMorse){live.casebook.heardMorse=true;live.checkpoint()}
  if(story&&(pref.caption||this.fx.muted||!pref.fx||story.page==='number'&&!this.tape.wall)){
   const since=t-story.start;
   line=story.captions.find(e=>e[0]<=since&&e[1]>=since)?.[2]||''
  }
  if(span&&span.textContent!==line)span.textContent=line;
  if(story?.page==='morse'&&$('copperScope')){
   const z=t-story.start;
   $('copperScope').classList.toggle('live',story.taps.some(v=>z>=v.at&&z<v.at+v.len))
  }
  const phrase=!dialog?line:'';
  if(overlay&&overlay.textContent!==phrase){overlay.textContent=phrase;overlay.hidden=!phrase}
  for(const p of this.tubes)if(p.end<=t)p.destroy();else this.updateOne(p,t,false)
 }
 clear(){
  this.stopRecord();for(const p of this.tubes)p.destroy();this.fx.space.clear();
  this.beds.clear();this.same=null;this.next=-1;this.nextBed=-1
 }
}

;

// ---- throats ----
// All incident sounds come from scene-space emitters. The original takes
// are one-shots. Only the room and the keel recordings crossfade in a loop.
// Measure both bass and onsets in the actual recording. Doppler shifts
// advance these tracks together with the audio even on slow machines.
const tideShapes=new WeakMap();
function tideAnalysis(buffer){
 if(tideShapes.has(buffer))return tideShapes.get(buffer);
 const src=buffer.getChannelData(0),hz=buffer.sampleRate,step=Math.max(1,Math.round(hz*.016));
 const n=Math.ceil(src.length/step),rms=new Float32Array(n),impulse=new Float32Array(n);
 let lo=0,slow=0,average=0,peak=0,crest=0;
 const lp=1-Math.exp(-TAU*166/hz);
 for(let i=0;i<n;i++){
  let energy=0;
  for(let j=i*step,j1=Math.min(j+step,src.length);j<j1;j++){
   const x=src[j];lo+=(x-lo)*lp;energy+=lo*lo+.205*x*x
  }
  const e=Math.sqrt(energy/step),attack=Math.max(0,e-average*1.36);
  average+=.072*(e-average);slow+=(e>slow?.317:.059)*(e-slow);
  impulse[i]=Math.max((impulse[i-1]||0)*.862,attack);
  rms[i]=slow;peak=Math.max(peak,slow);crest=Math.max(crest,attack)
 }
 for(let i=0;i<n;i++){rms[i]/=peak||1;impulse[i]/=crest||1}
 const shape={rms,impulse,ratio:hz/step};tideShapes.set(buffer,shape);return shape
}
function fieldTake(field,key,anchor,vol=1,options={}){
 if(!field||field.fx.muted||!pref.fx||!live)return;
 const c=field.c,track=field.tape[key];if(!track)return;
 const speed=options.rate||1,shift=options.skip||0;
 const attenuate=options.open??(key==='attic'?6700:8790);
 const node=field.source(anchor,{...options,open:attenuate},(track.duration-shift)/speed*1.35+1.09);
 const source=node.source=c.createBufferSource();source.buffer=track;
 source.playbackRate.value=speed;node.tape=key;
 // Preserve the air hiss, reed chatter and dry jaw attacks above the huge
 // subharmonic. A band-limited, short late reflection gives size without
 // smearing the first wavefront or losing the origin when the rider turns.
 const surface=field.filter(options.low||94,'lowshelf',.81);surface.gain.value=options.bass??1.7;
 const note=field.filter(options.grit||336,'peaking',.95);note.gain.value=options.presence??2.4;
 const out=field.gain(vol);
 source.connect(surface).connect(note).connect(out).connect(node.g);
 if(options.wall){
  const wall=c.createDelay(.78);wall.delayTime.value=options.wall;
  const b=field.gain(.231);
  out.connect(wall).connect(field.filter(1331,'lowpass')).connect(b).connect(node.g)
 }
 const at=c.currentTime+Math.min(.53,node.distance/(live.phoneBay?342:live.cam.position.y<0?1450:343));
 node.rate=speed;node.speedAt=c.currentTime;node.headTime=at;node.cursor=shift;node.lastDistance=node.distance;node.start=at;
 node.doppler=options.doppler??1;
 node.onFilm=options.run;
 node.input=out;
 source.start(at,shift);
 source.onended=()=>{node.end=Math.min(node.end,c.currentTime+.875)};
 return node
}
function flybyPitch(field,p,t,d){
 const dt=t-p.speedAt;
 if(dt<.018)return;
 if(t>p.headTime){p.cursor+=(t-p.headTime)*p.source.playbackRate.value;p.headTime=t}
 const velocity=(d-p.lastDistance)/dt;
 p.speedAt=t;p.lastDistance=d;
 // Pitch varies smoothly with radial speed. Keep backward/head snaps out.
 const soundSpeed=field.hall?342:field.same.cam.position.y<0?1430:343;
 const next=p.rate*clamp(1/(1+clamp(velocity*p.doppler,-.19*soundSpeed,.236*soundSpeed)/soundSpeed),.823,1.19);
 p.source.playbackRate.setTargetAtTime(next,t,.091)
}
function atticFootsteps(a,e){
 // These steps cross *above* the visitor. Story sounds have priority.
 if(!['nightSchool','ceilingLuggage','lowRoof','frozen','telegraph','lateSteps'].includes(e.id)||fx.field?.telling)return;
 const org=a.pos.clone(),side=a.wing.sign;
 e.foot=fieldTake(fx.field,'attic',(p,t)=>{
  const along=clamp(t/7);
  p.set(org.x+side*mix(-1.71,1.4,along),3.7,org.z+mix(-3.16,1.58,along))
 },1.76,{radius:5.2,rate:e.id==='lowRoof'?.686:.814,open:3599,bass:3.3,presence:4.5,wall:.093,wet:1.63})
}
class CreatureChoir{
 constructor(l,world){
  this.l=l;this.world=world;this.list=[];this.live=new Set();
  const add=(d,key,label,xyz,volume=1,rate=1,radius=74,mass=1,wall=.341)=>{
   this.list.push({d,key,label,xyz,volume,rate,radius,mass,wall})
  };
  // Anticipations often start a turn before the body is revealed.
  add(178,'shards','behind',[4,1,-6],.66,.771,6,.49);
  add(253,'brass','ahead',[-34,-8,64],.527,.486,66,.36);
  add(828,'swarm','above',[-9,4,7],.719,.72,12,.364);
  add(1568,'brass','clock',[-1,-2,0],.671,.916,46,.216);
  add(1679,'brass','clock2',[0,0,0],.491,.574,57,.416);
  add(1976,'railghost','train',[0,0,0],.92,.869,29,.58);
  add(2089,'shards','behind',[-2,1.32,-9],.66,.716,12,.58);
  add(2305,'collapse','ahead',[29,-6,51],.739,.865,47,.638);
  add(2586,'shards','behind',[1,-5,-1],.682,.366,7,.711);
  add(2701,'collapse','ahead',[-26,-7,23],.816,.727,32,.667);
  add(2810,'swarm','behind',[13,5,-6],.632,.538,16,.381);
  add(3080,'brass','ahead',[-7,-8,74],.424,1.12,57,.33);
  add(3202,'shards','behind',[-6,0,-3],.86,.383,9,.658);
  add(3576,'swarm','above',[0,8,12],.778,.847,17,.556);
  add(3751,'brass','titan',[32,5,31],.874,.569,98,.773,.516);
  add(3938,'collapse','titan',[0,-30,1],1.29,.682,103,.873);
  add(4061,'brass','clock3',[0,-2,-4],.612,.817,46,.457);
  add(4193,'railghost','return',[0,0,0],1.29,.627,33,.72);
  add(4333,'shards','above',[0,4,2],.521,.839,4.79,.43);
  add(74,'plated','above',[-55,52,9],.43,.872,47,.159);
  add(253,'pelagic','watcher',[0,1,27],.94,.795,118,.62);
  add(369,'atlas','watcher',[-8,-1,29],.51,.853,90,.371);
  add(396,'maw','watcher',[0,-5,23],1.14,.66,58,.923);
  add(487,'hull','bell',[2,3,6],1.19,.619,76,.626);
  add(561,'pelagic','bell',[0,1,8],.93,1.19,68,.761);
  add(643,'maw','behind',[-6,4,-7],.831,.784,8,.76);
  add(774,'atlas','ahead',[19,36,87],.44,.91,84,.352);
  add(932,'skyjaw','manta',[-29,1,22],.624,.648,113,.431);
  add(1030,'plated','manta',[54,1,1],1.21,.83,98,.773);
  add(1104,'atlas','manta',[0,-3,36],.72,.807,111,.813);
  add(1169,'skyjaw','manta',[3,-4,38],.666,.724,97,.87);
  add(1210,'plated','manta',[-55,3,12],1.45,.696,95,1);
  add(1367,'hull','behind',[.821,-1.15,-5.6],.837,1.069,12,.717);
  add(1543,'atlas','above',[.85,107,-2],.714,1.36,109,.348);
  add(1660,'plated','eclipse',[-71,5,11],1.019,.68,114,.791);
  add(1754,'skyjaw','eclipse',[0,0,17],.749,.515,142,.935);
  add(1850,'plated','eclipse',[72,-7,-12],1.56,.91,104,1);
  add(1913,'atlas','eclipse',[0,-8,9],.613,.979,60,.718);
  add(2013,'hull','train',[0,-1,0],1.217,.798,38,.783);
  add(2127,'maw','above',[3,7,15],.646,.87,17,.712);
  add(2257,'pelagic','eel',[18,1,-2],.77,.886,141,.74);
  add(2356,'hull','ahead',[-26,-4,67],1.356,.569,77,.739);
  add(2429,'maw','eel',[0,-2,14],1.16,.539,71,.935);
  add(2526,'maw','eel',[-6,4,5],1.045,.816,57,.899);
  add(2654,'hull','behind',[21,-9,-12],.96,.637,46,.667);
  add(2778,'pelagic','ahead',[-14,-44,96],.72,1.452,118,.52);
  add(2887,'atlas','medusa',[0,12,-8],.776,1.118,106,.775);
  add(3039,'pelagic','medusa',[6,-6,7],.711,.922,117,.79);
  add(3124,'hull','throat',[0,-4,-9],1.405,.621,116,.869);
  add(3195,'maw','throat',[-7,3,2],1.35,.63,77,1);
  add(3262,'pelagic','throat',[9,2,-21],1.12,.798,62,.951);
  add(3369,'maw','behind',[14,-9,-1],.873,.81,36,.699);
  add(3476,'atlas','titan',[1,28,8],1.066,.853,213,.874,.541);
  add(3630,'hull','titan',[16,-6,4],1.415,.59,146,.727);
  add(3727,'atlas','titan',[-1,17,15],1.013,.689,184,1,.547);
  add(3835,'skyjaw','titan',[1,11,21],.714,.53,121,.861);
  add(3990,'plated','above',[27,58,4],1.105,.655,78,.783);
  add(4109,'hull','above',[-13,45,-24],.955,.732,68,.681);
  add(4224,'skyjaw','return',[0,1,13],.964,.658,82,.961);
  add(4284,'plated','return',[-19,1,-8],1.161,.688,71,.895);
  add(4370,'pelagic','behind',[18,1,-69],.433,.944,63,.347);
  this.list.sort((a,b)=>a.d-b.d);
  this.reset()
 }
 reset(){
  for(const n of this.live)n.destroy();this.live.clear();this.index=0;this.hit=0;
  this.pressure=0;this.last=-1;this.count=0
 }
 emit(c){
  const l=this.l,d=l.d,F=fx.field;
  if(!F||!pref.scare||F.telling)return;
  const b=l.beasts;
  const obj=({watcher:b.deep.head,manta:b.sky.root,bell:b.bell.root})[c.label]||this.world.emitters[c.label];
  const [x,y,z]=c.xyz;
  const base=l.line.center(d),station=base.p.clone().addScaledVector(base.r,x).addScaledVector(base.u,y).addScaledVector(base.f,z);
  const anchor=obj?(p=>obj.localToWorld(p.set(x,y,z))):station;
  const wet=c.key==='atlas'?2.113:c.key==='maw'?1.137:1.482;
  const k=pref.scare===1?.44:1;
  const n=fieldTake(F,c.key,anchor,k*c.volume,{radius:c.radius,rate:c.rate,wall:c.wall,wet,run:this,closed:c.key==='maw'?5760:3300,doppler:1.237});
  if(!n)return;
  this.count++;n.mass=c.mass*k;n.kind=c.key;n.shape=tideAnalysis(n.source.buffer);
  this.live.add(n)
 }
 update(dt){
  const l=this.l;
  if(!live||busy)return;
  if(l.phase!=='travel'||l.paused){
   if(!this.parked){
    for(const id of ['resonantSteel','subPressure'])fx.loops.get(id)?.g.setTargetAtTime(0,fx.ctx.currentTime,.12);
    this.parked=true
   }
   this.hit*=Math.exp(-dt*9);this.pressure*=Math.exp(-dt*5);
   return
  }
  this.parked=false;
  while(this.index<this.list.length&&this.list[this.index].d<=l.d){
   const c=this.list[this.index++];if(l.d-c.d<5)this.emit(c)
  }
  const now=fx.ctx?.currentTime||0;
  let pressure=0,beat=0;
  for(const n of this.live){
   if(now>n.end||!fx.field?.tubes.has(n)){this.live.delete(n);continue}
   if(now<n.start)continue;
   const j=Math.floor(n.cursor*n.shape.ratio);
   if(j<0||j>=n.shape.rms.length)continue;
   const k=n.mass/(1+.6*Math.max(0,n.distance/n.options.radius-.45));
   const level=n.shape.rms[j],shock=n.shape.impulse[j];
   pressure+=k*(.91*level+.17*shock);
   beat+=k*(.883*shock+.31*level*level)
  }
  this.pressure=clamp(pressure);this.hit=clamp(beat);
  if(!pref.comfort&&pref.scare>1)l.shudder=Math.max(l.shudder,.32*this.hit);
  if(now-this.last>.081){
   this.last=now;
   fx.bed('resonantSteel','noise',75+38*this.hit,.16*this.pressure,3.6);
   fx.bed('subPressure','sine',37+9*Math.sin(l.t*.73),.034*this.pressure+.022*this.hit)
  }
 }
}

;

// ---- screen ----
const Media=(()=>{
 let main=0,from=0,returnTo='';
 const slots=Array(6).fill(null),demos=[],planes=[],labels=['雾港灯塔','蓝湾来客','薄暮行舟'];
 const count=()=>kind==='hall'?3:6;
 const label=i=>kind==='hall'?['客厅老电视','走廊海景画','尽头的金框'][i]:'第 '+(1+(i>>1))+' 排 · '+(i%2?'右':'左')+'座背屏';
 function make(src,title,demo){
  const v=document.createElement('video');v.playsInline=true;v.preload='auto';v.muted=true;v.loop=true;v.volume=pref.movie/100;
  const map=new T.VideoTexture(v);map.colorSpace=T.SRGBColorSpace;map.userData.keep=true;
  const item={v,title,demo,map,url:src,error:false,stopped:false};
  v.onerror=()=>{
   if(item.dropped)return;
   item.error=true;bind();
   if(screenMode>=0&&$('cinema').contains(v)){leaveWatch(false);openMovies()}
   else if(dialog==='movies')openMovies();
   say(demo?'浏览器未能解码试映片':'该影片不能播放，已恢复试映。请换用可解码的 MP4 或 WebM 文件。',4600);sync()
  };
  v.addEventListener('loadedmetadata',bind);v.src=src;
  return item;
 }
 function play(item){
  if(!item||item.stopped||item.error||document.hidden)return;
  const v=item.v;
  v.play().catch(e=>{
   if(e.name!=='NotAllowedError'||v.muted||item.dropped)return;
   v.muted=true;v.play().catch(()=>{});say('浏览器暂时限制了自动播放声音。',3700)
  })
 }
// Additional slots for the current playlist. Keep the original <video> and
// queue state across replacements, focus changes, endings and timed groups.
 const borrowed=new Map();
 function external(i){
  const owner=room.players()[i];if(!owner)return null;
  const v=owner.video;
  let item=borrowed.get(v);
  if(!item){
   const map=new T.VideoTexture(v);map.colorSpace=T.SRGBColorSpace;map.userData.keep=true;
   item={v,map,external:true,owner,get title(){return owner.title||'当前片单'}};
   view(v,'loadedmetadata',bind);
   borrowed.set(v,item)
  }
  return item
 }
 function updateQueue(){
  if(!demos.length){room.route(null,new Set(),true);return}
  const current=room.players();
  for(const [v,item] of borrowed)if(!current.includes(item.owner)){
   item.map.dispose();borrowed.delete(v);
  }
  if(screenMode>=0){
   const f=source(screenMode);
   if(f.v.roomSurface||!$('cinema').contains(f.v))leaveWatch(false);
   else put('watching',label(screenMode)+'　/　'+f.title)
  }
  bind();sync();
  if(dialog==='movies')openMovies()
 }
 function dispose(){
  for(let i=0;i<slots.length;i++)release(i);
  for(const f of demos){
   f.dropped=true;f.map.dispose();f.v.pause();f.v.removeAttribute('src');f.v.load()
  }
  for(const item of borrowed.values()){item.map.dispose();item.v.remove()}
  borrowed.clear();demos.length=0;planes.length=0
 }
 function project(){drawGuests(planes)}

 function ensure(){
  if(!demos.length)for(let i=0;i<3;i++)demos.push(make(FILM[i],labels[i],true));
 }
 const source=i=>slots[i]&&!slots[i].error?slots[i]:external(i)||demos[i%3];
 function sync(){
  if(!demos.length)return;
  const playing=new Set;
  if(!document.hidden){
   if(screenMode>=0)playing.add(source(screenMode));
   else if(live&&!busy&&dialog!=='pause'&&dialog!=='ending'&&dialog!=='prefs')for(let i=0;i<count();i++)playing.add(source(i))
  }
  const front=source(screenMode>=0?screenMode:main);
  const queue=new Set();
  for(const item of playing)if(item.external)queue.add(item.owner);
  room.route(front.external&&playing.has(front)&&!dialog&&pref.movie>0?front.owner:null,queue,document.hidden,pref.movie/100,screenMode>=0);
  for(const f of [...demos,...slots]){
   if(!f)continue;
   if(!playing.has(f)){f.v.muted=true;f.v.pause();continue}
   if(screenMode<0||f!==front){
    f.v.muted=!!(f!==front||dialog||!pref.movie||f.demo);
    f.v.volume=pref.movie/100;
   }
   if(f.v.paused)play(f)
  }
 }
 function bind(){for(const {m,id} of planes){
  const item=source(id);if(!item)continue;
  const mat=m.material,v=item.v;
  if(mat.map!==item.map){mat.map=item.map;mat.needsUpdate=true}
  const ratio=(v.videoWidth/v.videoHeight||16/9)/(16/9);
  m.scale.set(Math.min(1,ratio),Math.min(1,1/ratio),1)
 }}
 function screen(ctx,parent,id,w,x,y,z,ry=0,rx=0){
  ensure();const el=ctx.group(parent,x,y,z);el.rotation.set(rx,ry,0,'YXZ');
  const base=ctx.face(el,ctx.basic(0x030405),w,w*9/16,0,0,-.006);
  const m=ctx.face(el,new T.MeshBasicMaterial({color:0xf1f7ff,map:source(id).map,toneMapped:false,fog:false}),w,w*9/16,0,0,0);
  clearFilm(m.material);el.userData.dynamic=true;planes.push({m,id});if(!ctx.filmGlow)ctx.filmGlow=filmBounce(ctx,planes);bind();ctx.pick([base,m],{type:'screen',id,rad:30,disabled:()=>!!ctx.darkroom?.isIn(ctx.pos),label:()=>label(id)+' · 观影',run:()=>watch(id)});return el
 }
 function begin(){ensure();main=clamp(main,0,count()-1);retake();bind();sync()}
 function clear(){planes.length=0;for(const f of [...demos,...slots])if(f){f.v.pause();f.v.muted=true}}
 function release(i){
  const old=slots[i];if(!old)return;old.dropped=true;old.map.dispose();old.v.pause();old.v.removeAttribute('src');old.v.load();URL.revokeObjectURL(old.url);slots[i]=null
 }
 function takeFiles(files){
  let items=Array.from(files).filter(f=>/^video\//i.test(f.type)||/\.(webm|m4v|mp4|ogv|mov|mkv)$/i.test(f.name));
  if(!items.length)return say('请选择视频文件');
  ensure();const total=Math.min(items.length,count());
  if(screenMode>=0)leaveWatch(false);
  for(let j=0;j<total;j++){
   const id=(from+j)%count(),file=items[j];release(id);slots[id]=make(URL.createObjectURL(file),file.name,false)
  }
  main=from;bind();sync();
  const stay=returnTo;returnTo='';
  if(stay==='focus')watch(from);
  else if(dialog==='movies'||isLobby())openMovies();
  else say('已放入 '+total+' 部影片 · '+label(main));
  if(items.length>total)say('本场可放 '+count()+' 部影片，已取前 '+total+' 部')
 }
 function choose(i){from=i;returnTo=screenMode>=0?'focus':'';$('local').value='';$('local').click()}
 function watch(i){
  live?.casebook?.breakWatch();
  ensure();resetInput();stopLock();retake();if(dialog)dismiss(false);
  if(screenMode>=0){const previous=source(screenMode);previous.v.controls=false;previous.v.muted=true}
  main=screenMode=mod(i,count());const f=source(main);
  if(f?.external&&f.v.roomSurface){
   screenMode=-1;$('cinema').replaceChildren();$('focus').hidden=true;$('playHud').hidden=false;
   sync();room.web(f.owner);return
  }
  if(!f||f.error){screenMode=-1;$('cinema').replaceChildren();$('focus').hidden=true;$('playHud').hidden=false;say('暂无法播放，请更换本地影片');return openMovies()}
  $('focus').hidden=false;$('playHud').hidden=true;put('watching',label(main)+'　/　'+f.title);
  $('cinema').replaceChildren(f.v);f.stopped=false;f.v.controls=false;f.v.volume=pref.movie/100;f.v.muted=!(pref.movie>0)||f.demo;
  sync();play(f);fx.update();
 }
 function leaveWatch(ret=true){
  live?.casebook?.breakWatch();
  if(screenMode<0)return;
  const f=source(screenMode),v=$('cinema').querySelector('video');
  if(v){if(!f.demo&&v===f.v){pref.movie=Math.round((v.muted?0:v.volume)*100);savePref()}v.controls=false;v.muted=true;if(v===f.v)f.stopped=v.paused}
  screenMode=-1;$('focus').hidden=true;$('cinema').replaceChildren();$('playHud').hidden=false;
  retake();resetInput();sync();if(ret&&!live)openMovies()
 }
 function openMovies(){
  ensure();
  main=clamp(main,0,count()-1);const num=count(),rows=Array.from({length:num},(_,i)=>{
   const file=slots[i],current=file||source(i);
   return '<div class="slot '+(i===main?'on':'')+'"><h3>'+label(i)+'</h3><small title="'+textSafe(current.title)+'">'+(file?file.error?'格式不支持 · ':'本地 · ':current.external?(current.v.roomSurface?'网页 · ':'片单 · '):'试映 · ')+textSafe(current.title)+'</small><div class="line"><button data-pick="'+i+'" class="outline">'+ico('plus')+(file?'更换':'选片')+'</button><button data-see="'+i+'">'+ico('play')+'观看</button>'+(file?'<button title="恢复原片" data-reset="'+i+'" class="reset">'+ico('reset')+'</button>':'')+'</div></div>';
  }).join('');
  showPanel({id:'movies',title:kind==='hall'?'公馆放映位':'座椅放映位',cap:'私人放映　/　'+num+' 屏',wide:true,
   html:'<div class="droparea"><button id="pickAll">'+ico('film')+'批量选片</button><span>可直接拖入视频，按顺序放入各屏。文件仅在本机播放，离开场景后释放。</span></div><div class="shelf">'+rows+'</div><p class="tip">点击「观看」可专注播放。返回场景后，仅最后选择的影片出声。'+(kind==='ride'?'车头屏幕同步第一排座背。':'')+' 支持浏览器可解码的 MP4、WebM 等。</p>',
   buttons:[['完成',null,'primary']]});
  $('pickAll').onclick=()=>choose(0);panel().querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>choose(+b.dataset.pick));
  panel().querySelectorAll('[data-see]').forEach(b=>b.onclick=()=>watch(+b.dataset.see));
  panel().querySelectorAll('[data-reset]').forEach(b=>b.onclick=()=>{release(+b.dataset.reset);bind();sync();openMovies()})
 }
 function setMain(i){main=clamp(i,0,count()-1);const f=source(main);if(f)f.stopped=false;sync()}
 $('local').onchange=()=>takeFiles($('local').files);
 window.addEventListener('dragover',e=>{e.preventDefault();if(!busy)document.body.classList.add('drop')});
 window.addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('drop')});
 window.addEventListener('drop',e=>{e.preventDefault();document.body.classList.remove('drop');if(busy||dialog&&dialog!=='movies')return;from=screenMode>=0?screenMode:0;returnTo=screenMode>=0?'focus':'';takeFiles(e.dataTransfer.files)});
 return {dispose,project,updateQueue,begin,clear,sync,screen,openMovies,label,point:id=>planes.find(x=>x.id===id)?.m.getWorldPosition(V())||V(),watch,leaveWatch,choose,setMain,source,ensure,main:()=>clamp(main,0,count()-1),count};
})();

// One pooled light samples the nearest playing screen at 3 Hz. No image, name,
// sample or media URL is retained by the page after closing the local session.
function filmBounce(owner,planes){
 const lamp=owner.set(new T.PointLight(0xffdebc,0,3.15,1.44)),goal=new T.Color();
 const sample=document.createElement('canvas');sample.width=12;sample.height=7;
 const draw=sample.getContext('2d',{alpha:false,willReadFrequently:true}),location=V(),axis=V(),point=V();
 let prev=null,gain=0,stamp=-8;
 return {update(dt){
   if(!planes.length||pref.quality==='low'){lamp.intensity=0;return}
   let next=null,best=kind==='hall'?45:20;
   for(const screen of planes){
    const o=screen.m;
    o.getWorldPosition(location);axis.copy(owner.cam.position).sub(location);
    const d=axis.lengthSq();
    if(d<best&&axis.dot(o.getWorldDirection(point))>0){next=screen;best=d}
   }
   if(next){
    const o=next.m;
    o.getWorldPosition(point);point.addScaledVector(o.getWorldDirection(axis),kind==='hall'?.43:.22);
    lamp.position.copy(point);
    const v=Media.source(next.id).v;
    if(draw&&v.readyState>=2&&(prev!==v||owner.t>stamp+.334)){
     stamp=owner.t;prev=v;
     try{
      draw.drawImage(v,0,0,12,7);
      const bits=draw.getImageData(0,0,12,7).data;
      let r=0,g=0,b=0;
      for(let j=0;j<bits.length;j+=4){r+=bits[j];g+=bits[j+1];b+=bits[j+2]}
      const light=Math.max(1,r,g,b);
      goal.setRGB(.07+.91*(r/light)**1.65,.084+.887*(g/light)**1.65,.13+.86*(b/light)**1.65);
      gain=(.1+.87*Math.min(1,light/14222))*(kind==='hall'?1.22:.28)
     }catch{gain=0}
    }
   }
   lamp.color.lerp(goal,clamp(1-Math.exp(-dt*3.8)));
   lamp.intensity=damp(lamp.intensity,next?gain:0,4.8,dt)
 }}
}

;

// ---- space ----
// Shared scene primitives. Static scenery is flattened by material in local chunks.
// In-world film surfaces remain live meshes with their own ray targets.
class Space{
 constructor(fov,far){
  this.scene=new T.Scene();this.cam=new T.PerspectiveCamera(fov,innerWidth/innerHeight,.035,far);this.fov=fov;this.scene.add(this.cam);this.cam.rotation.order='YXZ';
  this.t=0;this.age=0;this.geo=new Map;this.paints=new Map;this.objs=[];this.beam=new T.Raycaster();this.target=null;this.pads=[];this.stat=0;
  this.bloom=paint(128,128,(c,w,h)=>{let g=c.createRadialGradient(64,64,0,64,64,64);for(const [r,a]of [[0,1],[.08,.81],[.24,.32],[.57,.07],[1,0]])g.addColorStop(r,'rgba(255,255,255,'+a+')');c.fillStyle=g;c.fillRect(0,0,w,h)});
  this.soft=paint(128,128,(c,w,h)=>{const g=c.createRadialGradient(64,64,1,64,64,64);g.addColorStop(0,'#ffffff');g.addColorStop(.6,'#ffffff66');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,w,h)});
 }
 set(node,par,x=0,y=0,z=0){(par||this.scene).add(node);node.position.set(x,y,z);return node}
 group(par,x,y,z,ry=0){const g=this.set(new T.Group(),par,x,y,z);g.rotation.y=ry;return g}
 moving(p){p.userData.dynamic=true;return p}
 mat(k,fn){if(!this.paints.has(k))this.paints.set(k,fn());return this.paints.get(k)}
 basic(c,fog=true){return this.mat('b'+c+fog,()=>new T.MeshBasicMaterial({color:c,fog,toneMapped:false}))}
 solid(c,r=.74,m=0){if(c?.isMaterial)return c;return this.mat('s'+c+r+':'+m,()=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m}))}
 lite(c){if(c?.isMaterial)return c;return this.mat('l'+c,()=>new T.MeshLambertMaterial({color:c}))}
 cache(k,fn){if(!this.geo.has(k))this.geo.set(k,fn());return this.geo.get(k)}
 mesh(parent,mat,geo,x,y,z,sh=false){
  const m=new T.Mesh(geo,this.solid(mat));m.castShadow=sh;m.receiveShadow=!m.material.isMeshBasicMaterial;return this.set(m,parent,x,y,z)
 }
 box(p,c,w,h,d,x=0,y=0,z=0,r=0){
  if(r>0)return this.mesh(p,c,this.cache([w,h,d,r].join('_'),()=>new T.RoundedBoxGeometry(w,h,d,1,r)),x,y,z,true);
  const n=this.mesh(p,c,this.cache('q',()=>new T.BoxGeometry()),x,y,z,true);n.scale.set(w,h,d);return n
 }
 cyl(p,c,r,rb,h,x=0,y=0,z=0,n=16,open=false){
  return this.mesh(p,c,this.cache('k'+[r,rb,h,n,open].join(),()=>new T.CylinderGeometry(r,rb,h,n,1,open)),x,y,z,true)
 }
 ball(p,c,x,y,z,a,b=a,d=a,n=16){
  const m=this.mesh(p,c,this.cache('o'+n,()=>new T.SphereGeometry(1,n,Math.max(5,Math.round(n*.64)))),x,y,z,true);
  m.scale.set(a,b,d);return m
 }
 ring(p,c,x,y,z,r,w,n=28){
  return this.mesh(p,c,this.cache('r'+[r,w,n].join(),()=>new T.TorusGeometry(r,w,7,n)),x,y,z,true)
 }
 face(p,m,w,h,x=0,y=0,z=0,ry=0){
  const a=this.mesh(p,m,this.cache('p'+[w,h].join(),()=>new T.PlaneGeometry(w,h)),x,y,z);
  a.rotation.y=ry;return a
 }
 path(p,c,points,w,n=points.length*3,rad=7,loop=false){
  const cr=new T.CatmullRomCurve3(points.map(a=>a.isVector3?a:V(...a)),loop);
  return this.mesh(p,c,new T.TubeGeometry(cr,n,w,rad,loop),0,0,0,true)
 }
 rod(p,c,a,b,w,n=8){
  const start=V(...a),end=V(...b),mid=start.clone().lerp(end,.5),dir=end.sub(start);
  const m=this.cyl(p,c,w,w,dir.length(),mid.x,mid.y,mid.z,n);m.quaternion.setFromUnitVectors(V(0,1,0),dir.normalize());return m
 }
 glow(p,c,x,y,z,w,h=w,o=.65){
  const m=new T.SpriteMaterial({color:c,transparent:true,map:this.bloom,depthWrite:false,blending:T.AdditiveBlending,opacity:o,toneMapped:false});
  const el=this.set(new T.Sprite(m),p,x,y,z);el.scale.set(w,h,1);return el
 }
 ao(p,x,y,z,w,h,alpha=.7,wall=false){
  const m=this.mat('ao'+alpha,()=>new T.MeshBasicMaterial({map:this.soft,color:0x000000,transparent:true,depthWrite:false,opacity:alpha}));
  const d=this.face(p,m,w,h,x,y,z);if(!wall)d.rotation.x=-PI/2;return d
 }
 label(p,x,y,z,w,h,str,color='#f1d196',bg='#231e16',font='serif',size=.53){
  let lines=str.split('|');
  const a=this.mat('text'+str+w+h+bg+color,()=>{let map=paint(512,Math.max(48,Math.round(512*h/w)),(g,s,t)=>{
   g.fillStyle=bg;g.fillRect(0,0,s,t);g.textAlign='center';g.textBaseline='middle';g.fillStyle=color;g.font='bold '+(t*size/lines.length)+'px '+font;
   lines.forEach((l,i)=>g.fillText(l,s/2,t*(i+.5)/lines.length,s*.91))
  });return new T.MeshBasicMaterial({map,transparent:true,alphaTest:.07,toneMapped:false})});
  return this.face(p,a,w,h,x,y,z)
 }
 pick(nodes,obj){
  for(const n of nodes){this.moving(n);n.userData.hit=obj;this.objs.push(n)}
  return obj
 }
 hitArea(p,x,y,z,w,h,d,obj){
  const m=this.box(p,this.basic(0),w,h,d,x,y,z);m.visible=false;m.userData.pickOnly=true;this.pick([m],obj);return m
 }
 ray(x=0,y=0,far=75){
  this.cam.updateMatrixWorld();this.beam.setFromCamera(new T.Vector2(x,y),this.cam);this.beam.far=far;
  for(const hit of this.beam.intersectObjects(this.objs,false)){
   const node=hit.object,h=node.userData.hit;
   if(h.disabled?.()||hit.distance>h.rad||h.canSee&&!h.canSee(hit))continue;
   if(!node.userData.pickOnly&&!node.visible)continue;
   return {h,point:hit.point,distance:hit.distance}
  }
  return null
 }
 lookTarget(){const r=this.ray();this.target=r?.h;actionHint(this.target?this.target.label():'',!!this.target)}
 use(h=this.target){if(h){h.run();return true}return false}
 click(x,y){const r=this.ray(x,y);if(r)this.use(r.h)}
 batch(parent){
  parent.updateWorldMatrix(true,true);
  const inv=parent.matrixWorld.clone().invert(),groups=new Map,transform=new T.Matrix4(),nm=new T.Matrix3(),pos=V(),normal=V();
  const collect=o=>{
   if(o.userData.dynamic||!o.visible||o.isInstancedMesh)return;
   if(o.isMesh&&!o.material.transparent&&!o.isSkinnedMesh&&!o.children.length&&o.geometry.attributes.uv&&!o.geometry.attributes.color&&!o.material.isShaderMaterial){
    const id=o.material.uuid+o.castShadow;
    if(!groups.has(id))groups.set(id,[]);groups.get(id).push(o)
   }else for(const child of o.children)collect(child)
  };
  parent.children.forEach(collect);
  for(const list of groups.values()){
   if(list.length<2)continue;
   const data={positions:[],normals:[],uv:[],idx:[]};
   for(const o of list){
    transform.multiplyMatrices(inv,o.matrixWorld);nm.getNormalMatrix(transform);const a=o.geometry.attributes,j=o.geometry.index,off=data.positions.length/3;
    for(let k=0;k<a.position.count;k++){
     pos.fromBufferAttribute(a.position,k).applyMatrix4(transform);normal.fromBufferAttribute(a.normal,k).applyNormalMatrix(nm);
     data.positions.push(pos.x,pos.y,pos.z);data.normals.push(normal.x,normal.y,normal.z);data.uv.push(a.uv.getX(k),a.uv.getY(k))
    }
    for(let k=0;k<(j?j.count:a.position.count);k++)data.idx.push(off+(j?j.getX(k):k));
    o.removeFromParent()
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(data.positions,3));g.setAttribute('normal',new T.Float32BufferAttribute(data.normals,3));g.setAttribute('uv',new T.Float32BufferAttribute(data.uv,2));g.setIndex(data.idx);g.computeBoundingSphere();
   const mesh=this.mesh(parent,list[0].material,g,0,0,0,list[0].castShadow);mesh.receiveShadow=list[0].receiveShadow;
  }
 }
 instances(p,geo,mat,n,fn){
  const obj=new T.InstancedMesh(geo,this.solid(mat),n),g=new T.Object3D();p.add(obj);obj.receiveShadow=true;
  for(let i=0;i<n;i++){g.position.set(0,0,0);g.rotation.set(0,0,0);g.scale.set(1,1,1);const col=fn(g,i);g.updateMatrix();obj.setMatrixAt(i,g.matrix);if(col!=null)obj.setColorAt(i,new T.Color(col))}
  obj.computeBoundingSphere();return obj
 }
 dust(p,n,dims,color,size,opacity=.62,lit=false){
  const g=new T.BufferGeometry(),pos=new Float32Array(n*3),r=rng(254);
  for(let i=0;i<pos.length;i++)pos[i]=(r()-.5)*dims[i%3];
  g.setAttribute('position',new T.BufferAttribute(pos,3));
  return this.set(new T.Points(g,new T.PointsMaterial({map:this.soft,size,color,depthWrite:false,transparent:true,opacity,blending:T.AdditiveBlending,toneMapped:lit})),p)
 }
 setView(dt){
  this.scene.updateMatrixWorld();if(this.t-this.stat>.095){this.stat=this.t;this.lookTarget()}
 }
 close(){
  this.target=null;this.objs=[];disposeTree(this.scene);this.geo.forEach(m=>m.dispose());
  this.paints.forEach(m=>{if(m.map&&!m.map.userData.keep)m.map.dispose();m.dispose()});this.soft.dispose();this.bloom.dispose();this.scene.clear();
 }
}
const faceForward=V(0,0,-1),up=V(0,1,0);
function makeInterference(size=384){
 return paint(size,size,(c,w,h)=>{
  const r=rng(7377),a=c.createImageData(w,h);
  for(let n=0;n<w*h;n++){
   const b=100+Math.cos(Math.floor(n/w)*.033)*24+118*r();a.data.set([b,b,b,255],4*n)
  }c.putImageData(a,0,0)
 })
}

;

// ---- gloaming ----
// Lighting score for both halves of the ride. One pair of moving emitters
// follows the nearest performer. Nothing is attached to the passenger's HUD.
const riseFall=(x,a,b,c,d)=>smooth((x-a)/(b-a))*(1-smooth((x-c)/(d-c)));
const stellarDome=`
 uniform vec4 tideSky;
 uniform vec3 starDir;
 float constellation(vec2 p){
  vec2 k=floor(p);float seed=fract(52.982*fract(dot(k,vec2(.06711056,.00583715))));
  return smoothstep(.974,.999,seed)*(1.-smoothstep(.03,.231,length(fract(p)-.5)));
 }
 vec3 eventHorizon(vec3 col,vec3 ray,float v){
  float dark=tideSky.x,ash=tideSky.y,dawn=tideSky.z,aurora=tideSky.w;
  float altitude=max(ray.y,.0),h=exp(-2.78*altitude);
  vec3 tint=mix(vec3(.053,.182,.29),vec3(.007,.015,.041),dark);
  vec3 haze=mix(vec3(.058,.131,.191),vec3(.38,.119,.046),ash*.85)+vec3(.241,.051,.017)*dawn;
  vec3 shade=col*(mix(vec3(.431,.614,.742),vec3(.116,.196,.271),dark)+ash*vec3(.32,.031,.012));
  vec3 tuned=shade+tint*max(.0,1.-h)+haze*h*h*(.39+ash*.54);
  float rad=length(ray-starDir);
  if(ash>.001||aurora>.001){
   vec2 uv=ray.xz/max(.178,.93+ray.y);
   float n=constellation(uv*189.)+.35*constellation(uv*311.);
   float k=textureLod(foam,uv*1.561+vec2(t*.0017,-t*.002),2.).r;
   tuned+=vec3(.86,.941,1.)*n*max(aurora,ash)*smoothstep(.03,.29,altitude)*clamp(.92-col.g*2.,0.,1.);
   if(ash>.0){
    float scale=.19+.009*sin(t*.24);float rim=abs(rad-scale);
    vec3 corona=vec3(1.,.325,.112)*(.152/(.64+34.*rim)+.54*exp(-33.*rim)*(.48+k))+
         vec3(1.,.722,.259)*exp(-346.*rim)*3.;
    vec3 against=tuned*.086+vec3(.013,.006,.014);
    tuned=mix(tuned,against,ash*(1.-smoothstep(scale-.018,scale+.001,rad)))+ash*corona;
   }
   if(aurora>.001){
    float veil=sin(ray.x*7.1+ray.z*4.2+t*.11)*.063;
    float dd=abs(altitude-.331-veil-.118*(k-.5));
    float ribbon=textureLod(foam,vec2(ray.x*.84+ray.z*.143+t*.011,ray.y*.111),1.).b;
    vec3 polar=mix(vec3(.087,.198,.346),vec3(.06,.574,.484),ribbon)*exp(-dd*9.)*(.33+.921*k);
    vec3 sister=normalize(starDir+vec3(-.278,.16,.127));
    float other=length(ray-sister);
    vec3 sun=vec3(.796,.914,1.)*((1.-smoothstep(.128,.129,rad))*(.64+.43*k)+.283*exp(-rad*7.));
    sun+=vec3(1.,.45,.112)*((1.-smoothstep(.055,.056,other))+.37*exp(-other*16.));
    tuned+=aurora*(polar+.86*sun);
   }
  }
  return mix(col,tuned,smoothstep(.0,.76,dark+ash+dawn+aurora));
 }`;
// Analytic integration along a bounded camera ray for aureoles, local
// suspended particles and contact shadows. Linear colour, before bloom.
const incidentFS=`
 uniform vec4 furnace,occluder,pressureRay;
 uniform vec3 furnaceColour;
 vec3 travellingLight(vec3 rgb,vec3 eye,vec3 ray,float z,float random){
   float radial=furnace.w;
   float len=length(ray);vec3 dir=ray/len;
   float endZ=min(z,316.)*len;
   vec3 endPoint=eye+dir*endZ;
   if(radial>.01){
    vec3 offset=furnace.xyz-eye;
    float nearT=dot(dir,offset);
    vec3 sep=offset-dir*clamp(nearT,0.,endZ);
    float d2=dot(sep,sep);
    float density=exp(-1.8*d2/(radial*radial));
    float light=smoothstep(-.72,.86,(endZ-nearT)/radial)*smoothstep(-.61,.44,nearT/radial);
    float grain=textureLod(focusGrid,(furnace.xz-sep.xz+sep.y*.313)*.012+time*.0027,2.2).x;
    rgb+=furnaceColour*density*light*(.072+.076*grain);
    float dist=distance(furnace.xyz,endPoint);
    float fall=1.-smoothstep(.0,radial*1.22,dist);
    rgb+=furnaceColour*fall*fall*(.049+.17*grain)*min(1.,3.1*length(rgb));
   }
   if(occluder.w>.01){
    vec3 rel=endPoint-occluder.xyz;
    float shadow=1.-smoothstep(.68,1.19,length(rel.xz+rel.y*vec2(.236,-.106))/(occluder.w+.001));
    float onGround=smoothstep(.2,1.,-rel.y/occluder.w)*(1.-smoothstep(1.7,3.4,abs(rel.y/occluder.w)));
    rgb*=1.-.576*shadow*onGround;
   }
   if(pressureRay.x>.01){
    // A pair of moving, depth-clipped light paths crosses the car roof.
    float reach=min(58.,endZ);
    float lenFog=0.;
    for(int k=0;k<5;k++){
     vec3 u=eye+dir*(reach*(float(k)+random)*.2);
     vec2 xy=u.xz-vec2(.39,.239)*u.y;
     float shade=textureLod(focusGrid,xy*.018+vec2(.0,.009)*time,1.922).g;
     float shaft=.5+.5*sin(dot(xy,vec2(.634,.329))+shade*2.37+time*.226);
     lenFog+=pow(shaft,8.)*shade*shade*.2;
    }
    rgb+=(.071+max(.04,pressureRay.y))*mix(vec3(.08,.385,.53),furnaceColour,.58)*lenFog*min(1.,reach/39.)*pressureRay.x;
   }
   return rgb;
 }
 vec3 mirrorHall(vec3 rgb,vec3 eye,vec3 ray,float d){
   // Pendants cast a faint, mobile lace of brass onto the worn wallpaper.
   vec3 p=eye+ray*min(d,24.);vec3 mp=p;mp.x*=wingSide;
   vec2 line=vec2(length(mp.xz-vec2(.0,4.51)),mp.y);
   float nearby=exp(-.531*line.x);
   float band=cos(atan(mp.z-4.51,mp.x)*13.+.481*sin(time*1.27)+mp.y*2.47);
   float gild=smoothstep(.58,.96,band)*nearby*max(0.,1.-line.y*.229)*pressureRay.z;
   rgb+=rgb*vec3(.29,.173,.048)*gild;
   if(pressureRay.w>0.){
    float part=moonBeam(mp*vec3(wingSide,1.,1.));
    float wave=textureLod(focusGrid,(mp.xy+vec2(.11,.037)*mp.z)*.282+time*.023,1.31).b;
    rgb+=vec3(.056,.131,.182)*wave*part*pressureRay.w;
   }
   return rgb;
 }`;
class TidelineLighting{
 constructor(l){
  this.l=l;this.world=l.scene;this.sky=l.sky;
  this.cTint=new T.Color();this.pool=new T.Color();
  this.furnace=new T.Vector4();this.shade=new T.Vector4();this.breath=new T.Vector4();this.radiance=V();
  this.home=l.sky.light.position.clone();
  this.back=l.set(new T.DirectionalLight(0xfcb478,.36));this.back.target=l.group();
  this.source=l.line.center(1916).p.add(V(-32,33,-40));this.far=l.line.center(3920).p.add(V(151,114,53));
  this.stage=[[0,0xffdcc1,0xb4dae6,0x394252],[225,0x89c4dd,0x235c72,0x113041],[516,0x83c7c7,0x277080,0x063e51],
   [920,0x94c9e4,0x669dd2,0x395065],[1298,0x8dabb7,0x52607c,0x243b52],
   [1613,0xfed092,0x7b6399,0x4d3649],[1816,0xffb790,0x6a4456,0x582c36],
   [2042,0xa5a8ff,0x6b709b,0x253045],[2268,0x75c1db,0x316987,0x0b3342],
   [2478,0x5cdccc,0x31646d,0x05353c],[2734,0xfd9874,0x634854,0x24181e],
   [2964,0x85f8fb,0x7357a1,0x141b46],[3060,0xa4c3ff,0x6a6a9d,0x181f45],
   [3218,0xde7e6c,0x512139,0x240e18],[3291,0xffb278,0x942947,0x321018],
   [3460,0xbaf4f1,0x267386,0x053348],[3714,0xcaf4ff,0x687cbd,0x142642],
   [4022,0xfaba89,0x74ada8,0x2e3957],[4239,0xa5d3fc,0x7b799d,0x2a223e],[4490,0xffddb0,0xb2d3eb,0x3c5670]
  ].map(([d,a,b,c])=>[d,new T.Color(a),new T.Color(b),new T.Color(c)])
 }
 key(g,x,y,z,col,rad,watt,width=0){
  const l=this.l,point=l.tidalBlue,hot=l.tidalGold;
  g.localToWorld(point.position.set(x,y,z));g.localToWorld(hot.position.set(-x*.473,-y*.35,z*.219+3));
  point.intensity=watt;point.distance=rad*2.7;point.color.setHex(col);
  hot.color.setHex(0xf29058);hot.distance=rad*2.13;hot.intensity=watt*.37;
  this.furnace.set(point.position.x,point.position.y,point.position.z,rad);
  this.radiance.set(point.color.r,point.color.g,point.color.b).multiplyScalar(Math.min(1.31,watt/510));
  if(width>0){
   const p=g.getWorldPosition(V());this.shade.set(p.x,p.y,p.z,width)
  }
 }
 cast(l,choir){
  const d=l.d,t=l.t,a=this.sky,values=a.values,cam=l.cam.position;
  const {light,fill}=a;
  const surge=choir.hit,hum=choir.pressure;
  const red=riseFall(d,1505,1808,1940,2093),after=riseFall(d,3450,3670,4125,4333),
   dark=.727*riseFall(d,1523,1652,2185,2227)+.86*riseFall(d,3480,3651,4320,4459)+.33*riseFall(d,902,1067,1427,1560),
   jaw=riseFall(d,3080,3170,3314,3394),mist=riseFall(d,2586,2694,3111,3175);
  values.tideSky.value.set(dark,red,smooth((d-4128)/159)*(1-smooth((d-4296)/173)),after);
  values.starDir.value.copy(d<2800?this.source:this.far).sub(cam).normalize();
  const k=this.stage.findIndex(x=>x[0]>=d);
  const i=k<0?this.stage.length-1:Math.max(k,1),p=this.stage[i-1],q=this.stage[i];
  const blend=smooth((d-p[0])/(q[0]-p[0]));
  const mood=Math.max(.136,red,after,smooth((d-1292)/281));
  light.color.lerp(this.cTint.lerpColors(p[1],q[1],blend),mood);
  fill.color.lerp(this.cTint.lerpColors(p[2],q[2],blend),mood);
  this.pool.lerpColors(p[3],q[3],blend);
  a.scene.fog.color.lerp(this.pool,mood*.918);values.scatter.value.lerp(this.pool,mood*.911);
  a.scene.fog.density+=.00161*mist+.008*jaw+.00084*after;
  light.intensity*=Math.max(.232,1-.41*dark-.62*jaw-.21*hum-.174*mist);
  fill.intensity*=Math.max(.28,1-.211*hum-.519*jaw-.26*dark);
  light.position.copy(this.home).applyAxisAngle(up,.21*Math.sin(t*.26)+red*.82-after*1.83);
  this.world.environmentIntensity=.436-.22*jaw-.094*hum-.117*dark;
  this.back.position.copy(cam).add(V(41,36,49).applyAxisAngle(up,d*.0038));
  this.back.target.position.copy(cam);this.back.color.copy(light.color).lerp(this.cTint.setHex(0xcdf4ff),.239);
  this.back.intensity=.261+.716*mist+.875*after+1.49*red+.384*surge;
  a.headlamp.intensity+=jaw*182+dark*46+mist*27;
  a.headlamp.color.setHex(jaw>.15?0xffc692:0x81e7e3);
  this.breath.set(Math.max(jaw*.612,mist*.741,after*.951,red,dark,.218),hum,surge,0);
  this.shade.w=this.furnace.w=0;this.radiance.set(.182,.493,.768);
  if(d>1458&&d<4480){l.tidalBlue.intensity=l.tidalGold.intensity=0}
  else{
   l.tidalBlue.distance=75;l.tidalGold.distance=34;l.tidalBlue.color.setHex(0x36ddf6);l.tidalGold.color.setHex(0xfea247)
  }
  if(d>258&&d<476)this.key(l.beasts.deep.head,15,11,28,0x33e2fe,19.88,595,29);
  if(d>966&&d<1312){
   const L=l.beasts.sky.root.position;
   this.shade.set(L.x,L.y,L.z,56);
   this.furnace.set(L.x,L.y-12,L.z+23,14.54);this.radiance.set(.079,.514,.724)
  }
 }
}

;

// ---- window-lace ----
// One flow field drives both the wet face and refraction of the room seen
// through it. Heads pause while beads merge. The wick narrows as it drains.
const cascadeGLSL=`
vec3 rainLine(vec2 p,float t,float seed){
 vec2 lanes=p*vec2(19.421,1.352)+vec2(seed,seed*.321);
 float index=floor(lanes.x);
 float rn=fract(sin(index*1751.723+seed)*4234.16);
 float speed=.071+rn*.174;
 float a=t*speed+rn*13.;
 float pass=a+.0221*sin(28.*a+9.72*rn)+.0143*sin(11.*a+rn);
 float y=fract(lanes.y+pass);
 float ring=smoothstep(.417,.479,rn);
 float branch=.068*sin(13.*p.y+44.*rn)+.027*sin(61.*p.y+rn)+.016*cos(113.*p.y);
 float x=fract(lanes.x)-.5-branch;
 vec2 head=vec2(x*8.74,(y-.051)*83.);
 float cap=1.-smoothstep(.56,1.027,length(head));
 float strand=exp(-abs(x)*44.)*smoothstep(.034,.076,y)*(1.-smoothstep(.121,.603,y));
 float trace=exp(-abs(x)*15.)*smoothstep(.027,.064,y)*(1.-smoothstep(.311,.92,y));
 float core=(strand*.31+cap*.907)*ring;
 return vec3((x*cap*.14+.00212*strand*sign(x))*ring,head.y*cap*.011*ring,core+trace*.062);
}
`;
// A live transmission atlas sits just outside the four casements. Every
// receiver (including airborne dust) samples the same silhouettes as the
// glass, so a crossing limb moves continuously from ceiling to wainscot.
function rainGarden(a){
 const sheet=paint(512,512,(c,w,h)=>{c.fillStyle='white';c.fillRect(0,0,w,h)});
 sheet.colorSpace=T.NoColorSpace;sheet.generateMipmaps=false;sheet.minFilter=T.LinearFilter;sheet.anisotropy=1;
 const ctx=sheet.image.getContext('2d'),plane=a.windows.map(()=>new T.Vector4());
 const control=new T.Vector4(0,1,0,0);
 const branches=[];
 // A branch casting five smaller twigs has a different sweep at each depth.
 for(let n=0;n<8;n++){
  const c=document.createElement('canvas');c.width=c.height=344;
  const g=c.getContext('2d'),rand=rng(476+438*n);
  g.lineCap='round';
  function branch(x,y,a,d,len){
   if(d>5)return;
   const xx=x+Math.sin(a)*len,yy=y-Math.cos(a)*len;
   g.strokeStyle='rgba(0,0,0,'+(.95-.053*d)+')';g.lineWidth=11*Math.pow(.598,d);
   g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+.61*(xx-x)+7*rand(),y+.42*(yy-y),xx,yy);g.stroke();
   if(d>=3&&n%2==1){
    for(let j=0;j<4;j++){
     g.fillStyle='#030509b6';g.beginPath();g.ellipse(xx+(rand()-.5)*16,yy+(rand()-.5)*17,2+rand()*3,6+rand()*6,a-.818+rand()*1.788,0,TAU);g.fill()
    }
   }
   for(let k of [-1,1])branch(xx,yy,a+k*(.172+.673*rand()),d+1,len*(.521+.438*rand()))
  }
  branch(7,290,.332+.64*rand(),0,113+rand()*20);
  branch(20,221,1.396-.473*rand(),0,97);
  branches.push(c)
 }
 // A fork is drawn into the green channel of the transmission atlas. Red
 // stays the leaf mask. The light on the floor and the millisecond flash
 // at the glass are evaluated from this same event on the scene clock.
 const bolts=[];
 for(let i=0;i<4;i++){
  const c=document.createElement('canvas');c.width=c.height=256;
  const g=c.getContext('2d'),rand=rng(8313+145*i);
  g.lineJoin='round';g.lineCap='round';
  function discharge(x,y,drift,weight,depth){
   let f=6+Math.floor(rand()*7)+(depth===0?26:0);
   for(let k=0;k<f;k++){
    const px=x,py=y;
    x+=drift+rand()*14-7;y+=1+rand()*5.8;
    if(rand()<.24&&depth<2)discharge(x,y,(rand()-.5)*11,weight*.532,depth+1);
    g.beginPath();g.moveTo(px,py);g.lineTo(x,y);
    g.lineWidth=weight*(1-.67*k/f);
    g.strokeStyle='#ff00ff';g.shadowColor='#ff00ff87';g.shadowBlur=1.53;g.stroke()
   }
  }
  discharge(66+125*rand(),-2,(rand()-.5)*3.5,1.56,0);
  bolts.push(c)
 }
 const room=a.windows;
 const pos=V(),front=V();
 for(let i=0;i<room.length;i++){
  const pane=room[i],moon=pane.userData.moon,mat=moon.material=moon.material.clone();
  mat.onBeforeCompile=sh=>{
   sh.uniforms.stormPaint={value:sheet};
   sh.uniforms.stormControl={value:control};
   sh.uniforms.quadrant={value:new T.Vector2(i%2,1-(i>>1))};
   sh.fragmentShader=cascadeGLSL+'uniform sampler2D stormPaint; uniform vec2 quadrant; uniform vec4 stormControl;\n'+sh.fragmentShader.replace('#include <map_fragment>',`
    vec3 buff=rainLine(vMapUv,stormControl.x,1.17);
    vec2 uvRain=clamp(vMapUv+buff.xy,vec2(.004),vec2(.996));
    diffuseColor*=texture2D(map,uvRain);
    diffuseColor.rgb+=vec3(.018,.041,.062)*buff.z;
    vec2 leaves=texture2D(stormPaint,(uvRain+quadrant)*.5).rg;
    float peep=leaves.r;
    float lightning=max(0.,leaves.r-leaves.g);
    float flash=stormControl.z;
    float tide=.41+.59*sin(uvRain.x*47.+stormControl.x+sin(uvRain.y*15.));
    diffuseColor.rgb*= (.046+.954*peep)*(.94+flash*2.64);
    diffuseColor.rgb+=vec3(1.174,1.53,2.07)*lightning*stormControl.w;
    diffuseColor.rgb+=peep*(vec3(.012,.038,.059)*(.42+tide*.34+flash*.92));
   `)
  };
  mat.customProgramCacheKey=()=>'LG/rain-garden/2'
 }
 const moonwalk={sheet,plane,control,occ:-1,stamp:-1,visit:0,active:-1,seen:new Set(),shock:0,gate:false,
  reframe(){
   this.visit=a.cycle;this.occ=a.t+(a.cycle<4?6:2);this.active=-1;this.seen.clear();this.gate=false;this.shock=0;
   const seed=rng((a.wing.seed||7)^(a.cycle*43171));
   this.chance=room.map((w,i)=>seed()<(a.cycle===2?.23:a.cycle===3?.42:.71));
   for(const [i,p]of room.entries()){
    p.getWorldPosition(pos);p.getWorldDirection(front);
    plane[i].set(pos.x+.144*front.x,pos.z+.144*front.z,front.x,front.z)
   }
   this.stamp=-2;this.thunder=rng((a.wing.seed||13)^Math.imul(a.cycle,23581));
   this.boltAt=a.t+11+this.thunder()*13;this.after=-1;this.struck=-1
  },
  step(t){
   if(this.visit!==a.cycle)this.reframe();
   const q=this,ahead=a.cycle>1&&!a.passage&&!a.dawn&&pref.scare>0&&a.casebook?.playing;
   if(ahead&&q.active<0&&t-q.occ>4.2){
    for(let i=0;i<plane.length;i++){
     const v=plane[i],dist=Math.hypot(v.x-a.pos.x,v.y-a.pos.z);
     if(!this.chance[i]||q.seen.has(i)||dist<1.1||dist>4.81)continue;
     q.seen.add(i);q.active=i;q.occ=t;q.gate=false;break
    }
   }
   const time=t-q.occ;
   if(q.active>=0&&(!ahead||time>5.371))q.active=-1;
   const whistle=q.active<0?0:riseFall(time,1.832,1.971,2.021,2.43)+.261*riseFall(time,2.31,2.531,2.711,3.063);
   if(whistle>.03&&!q.gate){
    q.gate=true;
    const p=room[q.active].getWorldPosition(V());
    if(!fx.field?.telling&&pref.scare>1){
     fx.at('knock',p,.582,{radius:6.237,wet:1.27,sec:2.1});fx.at('breath',p,.457,{radius:4.1,wet:1.642,sec:3.42})
    }
   }
   let breaker=0;
   const dry=a.passage||a.dawn||!a.casebook?.playing||fx.field?.telling||!pref.scare;
   if(!dry&&t>=q.boltAt){
    q.boltAt=t+19+q.thunder()*26;
    q.bank=q.thunder()<.59?3:q.thunder()*3|0;
    q.struck=t;q.after=t+.52+q.thunder()*1.27
   }
   if(q.struck>=0&&!dry)breaker=riseFall(t-q.struck,0,.146,.21,.968)*(pref.comfort?.093:pref.scare>1?.68:.344);
   if(q.after>=0&&t>q.after){
    q.after=-1;
    if(!dry){
     const p=plane[q.bank];
     fx.at('thunder',V(p.x-9.6*p.z,5.8,p.y-9.6*p.w),pref.comfort?.221:.464,{radius:17,open:4208,wet:1.77,sec:5.48})
    }
   }
   const sky=Math.max(a.skyBreak||0,breaker,whistle*(pref.comfort?.05:pref.scare>1?.67:.23));
   q.shock=sky;control.set(t,clamp(a.cycle/7),pref.comfort?sky*.32:sky,breaker);
   if(t-q.stamp<(q.active>=0?.034:.084))return;
   q.stamp=t;
   ctx.fillStyle='#fff';ctx.fillRect(0,0,512,512);
   for(let i=0;i<4;i++){
    ctx.save();ctx.translate((i%2)*256,(i>>1)*256);ctx.beginPath();ctx.rect(0,0,256,256);ctx.clip();
    if(i===q.bank&&breaker>0)ctx.drawImage(bolts[i],0,0);
    for(let j=0;j<2;j++){
     const phase=i*2.761+t*(j?.431:.372)+.426*j;
     const gust=7.11*Math.sin(phase)+1.913*Math.cos(t*2.733+i)+Math.pow(Math.sin(t*.63+1.315*i),6)*8.4;
     ctx.save();
     ctx.translate(j?281:0,0);ctx.scale(j?-1:1,1);
     ctx.globalAlpha=j?.723:.394;
     ctx.translate(-51+gust,j?-62:-11);ctx.rotate((j?-.146:.391)+.057*Math.sin(phase));
     ctx.drawImage(branches[2*i+j],0,0,307,331);ctx.restore()
    }
    if(i===q.active){
     const v=riseFall(time,.29,1.92,3.326,5.263),hand=riseFall(time,.618,1.891,3.129,3.682);
     ctx.save();ctx.translate(mix(-93,137,smooth(time/1.985))+203*smooth((time-3.1)/2.248),113+7*Math.sin(time*1.269));
     ctx.rotate(.25*Math.sin(time*1.432)+hand*.374);
     ctx.globalAlpha=.951*v;ctx.fillStyle='#010408';ctx.strokeStyle='#010408';
     ctx.beginPath();ctx.ellipse(0,0,32.44,45.77,0,0,TAU);ctx.fill();
     ctx.beginPath();ctx.moveTo(-26,8);ctx.lineTo(-48,72);ctx.quadraticCurveTo(-92,86,-96,229);ctx.lineTo(84,220);ctx.quadraticCurveTo(91,77,37,64);ctx.lineTo(27,13);ctx.closePath();ctx.fill();
     ctx.lineCap='round';
     for(let n=-6;n<=6;n++){
      ctx.lineWidth=3+Math.cos(6*n);ctx.beginPath();ctx.moveTo(4.1*n,-4);ctx.quadraticCurveTo(7.63*n,51.91,6*n+8.26*Math.sin(n+t),108+12.91*Math.cos(n*8));ctx.stroke()
     }
     ctx.translate(57.84,121-hand*115);ctx.rotate(-.987+.48*hand);
     ctx.beginPath();ctx.ellipse(0,0,18,23,0,0,TAU);ctx.fill();
     ctx.lineWidth=16;ctx.beginPath();ctx.moveTo(0,12);ctx.lineTo(-12,80);ctx.stroke();
     for(let n=-2;n<=2;n++){
      ctx.lineWidth=5.27;ctx.beginPath();ctx.moveTo(6*n,-10);
      ctx.lineTo(9*n,-37+3*Math.abs(n));ctx.lineTo(14*n,-60+7*Math.abs(n)+Math.sin(7*t+n)*1.81);ctx.stroke()
     }
     ctx.restore()
    }
    ctx.restore()
   }
   sheet.needsUpdate=true
  },
  close(){sheet.dispose()}
 };
 return moonwalk
}
;

// ---- nocturne ----
// The velvet, woven leather, wood polish and chased metal share the same fine-scale
// surface vocabulary, with different wear masks and reflected light for each object.
function workshop(a){
 const r=rng(811);
 const knots=paint(512,512,(c,w,h)=>{
  c.fillStyle='#c0c4c6';c.fillRect(0,0,w,h);
  for(let i=0;i<4600;i++){
   let x=r()*w,y=r()*h,u=r()*.34-.17,v=12+26*r(),g=c.createLinearGradient(x,y,x+v,y+u*v);
   g.addColorStop(0,'#1c190200');g.addColorStop(.54,i%4?'#584f4949':'#f2f7de99');g.addColorStop(1,'#45270a00');
   c.lineWidth=.32+r()*.88;c.strokeStyle=g;c.beginPath();c.moveTo(x,y);c.lineTo(x+v,y+u*v);c.stroke()
  }
  for(let i=0;i<88;i++){
   let x=r()*w,y=r()*h,d=.41+17*r()**4,g=c.createRadialGradient(x,y,.24,x,y,d);
   g.addColorStop(0,'#6b4732bd');g.addColorStop(.99,'#8a544000');c.fillStyle=g;c.fillRect(x-d,y-d,d*2,d*2)
  }
  grain(c,w,h,44)
 });
 const leather=paint(512,512,(c,w,h)=>{
  c.fillStyle='#b8b1a2';c.fillRect(0,0,w,h);
  for(let i=0;i<6700;i++){
   let x=r()*w,y=r()*h,v=1.27+5.56*r(),g=c.createLinearGradient(x,y-v,x+2,y+v);
   g.addColorStop(0,'#f3ebd755');g.addColorStop(.75,'#46333121');g.addColorStop(1,'#1e140e75');
   c.fillStyle=g;c.beginPath();c.ellipse(x,y,v*1.07,v*.769,r()-.5,0,TAU);c.fill()
  }
  for(let i=0;i<102;i++){
   const angle=(r()-.5)*.6,x=w*r(),y=h*r();c.save();c.translate(x,y);c.rotate(angle);
   c.lineWidth=1+r()*1.04;c.strokeStyle=i%2?'#6a50372d':'#e5eee629';c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(51,8,138*r()+63,1);c.stroke();c.restore()
  }
  grain(c,w,h,31)
 });
 const m=(col,tex,roughness,metalness,bumpScale,extra={})=>new T.MeshStandardMaterial({color:col,map:tex,bumpMap:tex,bumpScale,roughness,roughnessMap:tex,metalness,...extra});
 const mat=(name,col,rough,met,h=.018)=>a.mat('metal:'+name,()=>m(col,knots,rough,met,h));
 const hide=(name,col,rough=.77,level=.024)=>a.mat('hide:'+name,()=>m(col,leather,rough,.035,level));
 const cloth=paint(384,768,(c,w,h)=>{
  c.fillStyle='#c68871';c.fillRect(0,0,w,h);
  for(let x=0;x<w;x++){c.fillStyle='rgba(23,0,0,'+(.051*Math.cos(x)+.107*r())+')';c.fillRect(x,0,1,h)}
  for(let y=1;y<h;y+=3){c.fillStyle='#30231e4a';c.fillRect(0,y,w,1)}
  for(let x=0;x<w;x+=42)for(let y=0;y<h;y+=72){
   c.beginPath();c.moveTo(x, y-28);c.bezierCurveTo(x-23,y+3,x-13,y-2,x,y+29);
   c.bezierCurveTo(x+15,y-2,x+22,y+3,x,y-28);c.strokeStyle='#f7de8052';c.lineWidth=1.8;c.stroke()
  }
  grain(c,w,h,42)
 });
 const fabric=m(0x703f3b,cloth,.94,.013,.028,{side:T.DoubleSide});
 return {mat,hide,knots,leather,fabric,dispose(){for(const t of [knots,leather,cloth])t.dispose();fabric.dispose()}}
}
function softBoxes(inside){
 const map=paint(768,384,(c,w,h)=>{
  gradient(c,w,h,inside?['#433426','#110e10','#252225','#392a23','#0d121d']:['#214f6a','#b8e5ef','#29444e','#0f333e','#08202c']);
  const r=rng(311);
  for(let i=0;i<26;i++){
   const x=r()*w,y=h*(.144+.42*r()),dx=4+43*r(),dy=11+43*r();
   c.shadowColor=inside?'#ff984c':'#ccf3ff';c.shadowBlur=17;
   c.fillStyle=inside?i%4?'#fcc481':'#a8ebff':'#b8ecff';
   c.fillRect(x,y,dx,dy)
  }
 });
 map.mapping=T.EquirectangularReflectionMapping;return map
}
// Project through the actual four transoms in world space, including the
// mirrored wing. Shadows outside, in the beam and on the floor are registered.
const paneGLSL=`
 float bars(float x,float stride,float size){
   return min(abs(x),abs(abs(x)-stride))-size;
 }
 uniform sampler2D stormPaint;
 uniform vec4 gardenPlanes[4],stormControl;
 float moonHole(vec3 q,float wide,vec2 quad){
   float reach=q.z;
   if(reach<.0||reach>6.63)return 0.;
   vec2 p=q.xy+vec2(.268,.596)*reach;
   if(abs(p.x)>1.128||abs(p.y)>1.331)return 0.;
   float side=mix(.767,.98,wide);
   float height=mix(.856,1.251,wide);
   float blur=.016+.013*reach;
   float edge=min(side-abs(p.x),height-abs(p.y));
   if(wide>.0&&p.y>.56)edge=min(edge,.99-length((p-vec2(0.,.56))*vec2(1.,1.386)));
   float x=bars(p.x,.54*side,.034);
   float y=abs(abs(p.y)-height*.364)-.029;
   float mask=smoothstep(-blur,.03+blur,edge)*smoothstep(-blur,blur,min(x,y));
   vec2 sw=(p/mix(vec2(.78,.889),vec2(1.01,1.27),wide))*.5+.5;
   float wind=textureLod(stormPaint,(quad+clamp(sw,vec2(.013),vec2(.987)))*.5,0.).r;
   return mask*(.045+.955*wind)*exp(-reach*.199);
 }
 uniform float wingSide;
 vec3 gardenSpace(vec3 p,vec4 h){
   vec2 offset=p.xz-h.xy;
   return vec3(dot(offset,vec2(h.w,-h.z)),p.y-1.988,dot(offset,h.zw));
 }
 vec4 paneEntry(vec3 p){
   vec4 entry=vec4(.268,.596,-1.,0.);
   if(p.z < -3.27){
    float front=moonHole(gardenSpace(p,gardenPlanes[3]),1.,vec2(1.,0.));
    float side=.73*moonHole(gardenSpace(p,gardenPlanes[2]),0.,vec2(0.,0.));
    if(side>front)entry.xyz=vec3(-wingSide,.596,-.268*wingSide);
    entry.w=front+side;
   }else{
    bool nearDoor=p.z>4.28;
    vec4 h=nearDoor?gardenPlanes[0]:gardenPlanes[1];
    entry.xyz=vec3(-h.z,.596,-.268*h.z);
    entry.w=.83*moonHole(gardenSpace(p,h),0.,nearDoor?vec2(0.,1.):vec2(1.,1.));
   }
   return entry;
 }
 float moonBeam(vec3 p){return paneEntry(p).w;}
`;
function panes(a){
 const gleam={value:1};a.direction={value:1};a.garden=rainGarden(a);
 const patch=(m)=>{
  if(!m.isMeshStandardMaterial||m.userData.paned)return;
  m.userData.paned=true;
  m.onBeforeCompile=sh=>{
   sh.uniforms.paneLuminance=gleam;sh.uniforms.wingSide=a.direction;
   sh.uniforms.stormPaint={value:a.garden.sheet};
   sh.uniforms.gardenPlanes={value:a.garden.plane};sh.uniforms.stormControl={value:a.garden.control};
   sh.vertexShader='varying vec3 oldHousePoint;\n'+sh.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    vec4 gardenVertex=vec4(transformed,1.);
     #ifdef USE_INSTANCING
      gardenVertex=instanceMatrix*gardenVertex;
     #endif
     oldHousePoint=(modelMatrix*gardenVertex).xyz;`);
   sh.fragmentShader='uniform float paneLuminance;varying vec3 oldHousePoint;\n'+paneGLSL+sh.fragmentShader.replace('#include <opaque_fragment>',`
    vec4 stamp=paneEntry(oldHousePoint);
    float daylight=stamp.w*paneLuminance;
    vec3 beamVec=normalize(stamp.xyz);
    float incidence=clamp(dot(normal,mat3(viewMatrix)*beamVec),.07,1.);
    outgoingLight+=daylight*incidence*(diffuseColor.rgb*vec3(.919,2.289,3.352)+vec3(.0065,.018,.034));
    #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=>'paneOvercast'
 };
 a.scene.traverse(n=>{if(n.material&&!Array.isArray(n.material))patch(n.material)});
 return gleam
}

// Rain on a separate glass surface. The reflected lamps move with the eye point.
function stormGlass(a){
 const r=rng(81304);
 const map=paint(512,512,(c,w,h)=>{
  c.fillStyle='#808000';c.fillRect(0,0,w,h);
  for(let i=0;i<2077;i++){
   const x=r()*w,y=r()*h,s=.3+r()**3*3.4;
   const g=c.createRadialGradient(x,y-.4*s,0,x,y,s*1.54);
   g.addColorStop(0,'#7583fe');g.addColorStop(.46,'#34dc85');g.addColorStop(.702,'#eb5388');g.addColorStop(1,'#808000');
   c.save();c.translate(x,y);c.scale(1,1.292);c.translate(-x,-y);
   c.fillStyle=g;c.fillRect(x-2*s,y-2*s,4*s,4*s);c.restore()
  }
 });
 map.colorSpace=T.NoColorSpace;repeat(map,1,1);
 const ref=new T.ShaderMaterial({uniforms:{map:{value:map},room:{value:a.env},t:{value:0}},transparent:true,depthWrite:false,side:T.DoubleSide,vertexShader:`
  varying vec2 v;varying vec3 dir;varying vec3 nm;
  void main(){v=uv;dir=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;nm=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,fragmentShader:`
  ${cascadeGLSL}
  uniform sampler2D map,room;uniform float t;varying vec2 v;varying vec3 dir;varying vec3 nm;
  void main(){
   vec3 slow=texture2D(map,v*vec2(1.,.79)+vec2(.0,t*.0122)).rgb;
   vec3 fast=texture2D(map,v*vec2(.81,.52)+vec2(.11,.397+t*.231)).rgb;
   float q=step(slow.b,fast.b*.88);
   vec3 d=mix(slow,fast,q);
   // Long thin cohesive rivulets gather stationary droplets at the head.
   vec3 flow=rainLine(v,t,1.17);
   float apron=(1.-smoothstep(.012,.267,v.y))*(.44+.31*sin(151.*v.y+4.*sin(v.x*42.)));
   d.b=clamp(d.b+flow.z+.111*apron,0.,1.);
   d.xy+=flow.xy*28.+vec2(.127,-.246)*flow.z;
   vec3 n=normalize(nm+vec3(d.x-.5,d.y-.5,d.x-.5)*d.b*.89);
   vec3 f=normalize(dir);
   vec3 r=reflect(f,n);
   float fres=1.-abs(dot(n,f));
   vec3 a=texture2D(room,vec2(.5+atan(r.x,-r.z)*.159,.5+asin(clamp(r.y,-1.,1.))*.31)).rgb;
   vec3 bulb=a*.484+vec3(.067,.159,.225)+vec3(.81,.901,1.)*smoothstep(.52,.98,d.b);
   gl_FragColor=vec4(bulb,min(.736,.162+fres*.29+d.b*.514));
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }
 `});
 a.windows.forEach((window,k)=>{
  const arc=k===3,w=arc?2.01:1.548,h=arc?2.54:1.778;
  a.face(window,ref,w,h,0,0,.085);
  const brass=a.p.brass;
  for(let sign of [-1,1]){
   const y=-.424;
   a.rod(window,brass,[sign*(w/2-.062),y,.369],[sign*(w/2+.22),y+.094,.192],.016);
   a.ball(window,brass,sign*(w/2-.07),y,.385,.032)
  }
 });
 return {tick(t){ref.uniforms.t.value=t},dispose(){map.dispose()}}
}
function houseAnimation(a){
 const mica=stormGlass(a),r=rng(9141),m=a.p;
 // Raised metal escutcheons, keys, chain and hardware.
 let chains=[];
 for(const d of a.doors){
  const door=d.knob;
  for(let i of [-1,1])for(let j of [-1,1]){
   a.ball(door,m.gilt,i*.213,1.8+.064*j,.15,.008,.008,.016,9);
   a.ball(door,m.iron,.55+.031*i,1.04+.112*j,.114,.006)
  }
  for(let i of [1.07,.969]){
   a.ring(door,m.gilt,.55,i,.12,i===1.07?.039:.017,.004,16);
   if(i<1)a.ball(door,m.ink,.55,.968,.12,.011,.023,.007)
  }
  if(d.key!=='exit'){
   const knocker=a.group(door,0,1.5,.166);chains.push(knocker);
   a.ball(door,m.iron,0,1.52,.122,.074,.114,.033);
   a.path(door,m.gilt,[[-.057,1.53,.12],[0,1.525,.19],[.057,1.53,.12]],.012,8,7);
   a.ring(knocker,m.gilt,0,-.074,0,.077,.014,22);
   a.ball(knocker,m.brass,0,-.155,.001,.023,.028,.024)
  }
  a.batch(door)
 }
 const desk=a.group(a.deskBay,.76,.827,.155,-.268);
 for(let i=0;i<3;i++){
  const book=a.group(desk,-i*.015,.04+i*.052,0,i*.09);
  a.box(book,m.linen,.33,.043,.216);
  for(let side of [-1,1])a.box(book,i===1?m.wood:m.ink,.348,.009,.228,0,.022*side,0,.0021);
  a.box(book,m.stain,.344,.056,.031,0,0,.123,.008);
  for(let j of [-.129,-.112,.129,.112])a.box(book,m.brass,.005,.049,.022,j,0,.132)
 }
 a.batch(desk);
 // Loose sheets lift from the floor on late visits.
 const scraps=a.group();const page=paint(128,184,(c,w,h)=>{
  c.fillStyle='#e6c892';c.fillRect(0,0,w,h);
  for(let j=0;j<14;j++){c.fillStyle='#6e5549';c.fillRect(23,25+7*j,41+r()*46,1)}
  c.fillStyle='#9e3329';c.fillRect(82,138,17,18);grain(c,w,h,22)
 });
 const scrapsMat=new T.MeshStandardMaterial({map:page,roughness:.93,side:T.DoubleSide});
 const sheet=new T.PlaneGeometry(.159,.24,5,6),sp=sheet.attributes.position;
 for(let i=0;i<sp.count;i++)sp.setZ(i,Math.sin(sp.getX(i)*40+sp.getY(i)*16)*.009);
 sheet.computeVertexNormals();
 const paper=Array.from({length:17},(_,i)=>{
  const o=a.mesh(scraps,scrapsMat,sheet);
  return {o,x:(r()-.5)*2.88,y:.076+.002*i,z:r()*13-6.5,ro:r()*TAU,seed:r()*TAU}
 });
 // Soft lamp pools and the tiny reflected image of the CRT.
 a.ambientBulb=a.set(new T.PointLight(0xfbb265,.88,2.62,1.92),a.deskBay,.996,1.274,.605);
 const tvBounce=a.set(new T.PointLight(0x9cc3cf,.428,2.24,1.68),a.deskBay,-.476,1.319,.951);
 a.beams=panes(a);
 a.air=airMovement(a);
 const flame=paint(128,128,(c,w,h)=>{c.fillStyle='black';c.fillRect(0,0,w,h);const g=c.createRadialGradient(64,64,0,64,64,60);g.addColorStop(0,'#fffcec');g.addColorStop(.35,'#efc68d');g.addColorStop(1,'#000');c.fillStyle=g;c.fillRect(0,0,w,h)});
 a.ambientBulb.userData.lamp=true;
 const pooled=new T.MeshBasicMaterial({color:0xffb968,map:flame,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.15});
 a.face(a.deskBay,pooled,.768,.521,1.02,.823,.426).rotation.x=-PI/2;
 const damped={x:0,z:0,vx:0,vz:0,ang:0,pitch:0,kick:0};
 const glowTone=new T.Color();
 return {update(h,dt){
   const t=h.t;
   mica.tick(t);h.garden.step(t);
   const night=(.8+.155*Math.sin(.544*t)+.063*Math.sin(.18*t))* (h.lap===3?.79:1);
   h.beams.value=(h.dawn?1.89:night)+h.garden.shock*(pref.comfort?.19:1.79);
   h.ambientBulb.intensity=(h.dawn?1.081:h.lap===3?.219:.75)*(1+prngLight(t,.95));
   const i=Math.min(.98,.5+.33*Math.sin(.6*t)+.092*Math.cos(2*t));
   glowTone.setRGB(.29+i*.466,.56,.798-i*.42);tvBounce.color.copy(glowTone);
   tvBounce.intensity=.286+.047*Math.cos(t*26.53)+.04*Math.sin(t*8);
   const trigger=(h.passage?Math.max(.01,Math.sin(h.passage.t*PI/1.77)):0)+h.jolt*.69;
   h.air.advance(dt,trigger);
   chains.forEach((chain,j)=>{chain.rotation.x=-.031-Math.max(0,h.jolt*Math.sin(t*18+j)*.69)-Math.pow(Math.sin(t*1.21+j)*.49,8)});
   scraps.visible=h.lap>1;
   if(scraps.visible)for(const p of paper){
    let wave=Math.max(0,Math.sin(t*.91+p.seed)*.971);
    let fly=(h.lap>=4?.54:.186)*wave**5*(pref.comfort?.31:1)+trigger*.23;
    p.o.position.set(p.x+fly*Math.cos(p.seed+t),p.y+fly,p.z+Math.sin(t*1.44+p.seed)*fly*.98);
    p.o.rotation.set(-1.571+fly*2.8,p.ro*fly,p.ro+fly*.7)
   }
   // The torch follows the wrist with angular inertia, damped under comfort mode.
   const d=damped;
   if(dt>0&&dt<.08&&!pref.comfort){
    if(h.age<.2||h.passage){d.x=d.z=d.vx=d.vz=0}
    else{
     d.vx+=clamp(h.heading-d.ang,-.14,.14)*2.16-d.x*dt*107;
     d.vz+=clamp(h.pitch-d.pitch,-.14,.14)*1.88-d.z*dt*101;
     d.vx*=Math.exp(-dt*12.3);d.vz*=Math.exp(-dt*13.7);
     d.x=clamp(d.x+d.vx*dt,-.106,.106);d.z=clamp(d.z+d.vz*dt,-.097,.097)
    }
   }else d.x=d.z=0;
   d.ang=h.heading;d.pitch=h.pitch;
   h.torch.target.position.x+=d.x*6.87;h.torch.target.position.y-=d.z*5.87;
   h.torchRig.rotation.y=.32-d.x*1.34;h.torchRig.rotation.x=.14-d.z;
   h.torchRig.position.x+=d.x*.21;h.torchRig.position.y-=d.z*.17
  },
  dispose(){a.garden.close();mica.dispose();a.torch.map?.dispose();a.kit.dispose();a.env.dispose()}
 }
}

;

// ---- photon ----
// The refraction map is made by splatting a periodic set of incident rays through
// a wavy normal field. The density of the refracted photons forms the caustic.
function refractionDensity(){
 const n=256,r=rng(1173311),grid=new Float32Array(n*n*4),view=new Uint8Array(grid.length);
 for(let phase=0;phase<3;phase++){
  const waves=[];
  for(let k=0;k<13;k++){
   const a=TAU*r(),f=2+k*.59,ax=Math.round(f*Math.cos(a)),ay=Math.round(f*Math.sin(a));
   const axis=Math.hypot(ax,ay);
   waves.push([TAU*ax/n,TAU*ay/n,ax/axis,ay/axis,(phase===0?2.56:1.95)*Math.pow(.919,k),r()*TAU])
  }
  for(let iy=0;iy<2*n;iy++)for(let ix=0;ix<2*n;ix++){
   const x=ix*.5,y=iy*.5;let u=x+n,v=y+n;
   for(let k=0;k<waves.length;k++){
    const w=waves[k],p=w[4]*Math.cos(w[0]*x+w[1]*y+w[5]);u+=p*w[2];v+=p*w[3]
   }
   const fx=u%1,fy=v%1,ax=Math.floor(u)%n,ay=Math.floor(v)%n,bx=(ax+1)%n,by=(ay+1)%n;
   grid[(ax+ay*n)*4+phase]+=(1-fx)*(1-fy);grid[(ax+by*n)*4+phase]+=(1-fx)*fy;
   grid[(bx+ay*n)*4+phase]+=fx*(1-fy);grid[(bx+by*n)*4+phase]+=fx*fy
  }
 }
 for(let i=0;i<grid.length;i++)view[i]=i%4===3?255:Math.round(255*(1-Math.exp(-grid[i]*.099)));
 const tex=new T.DataTexture(view,n,n,T.RGBAFormat);
 tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.needsUpdate=true;return tex
}
// One-bounce screen-space diffuse fill and horizon obscurance.
// Interleave two rings to integrate nearby lamp pools and the moving CRT spill.
const irradianceFS=`
 varying vec2 v;
 uniform sampler2D image,dep;
 uniform vec2 pixel;
 uniform vec4 lens;
 uniform float slope,house,sea;
 float depthZ(vec2 uv){
  float z=texture2D(dep,uv).r;
  return lens.x*lens.y/(lens.y+(lens.x-lens.y)*z);
 }
 vec3 viewXYZ(vec2 uv,float z){
  return vec3((uv*2.-1.)*vec2(lens.w,1.)*slope,-1.)*z;
 }
 vec3 smallest(vec3 a,vec3 b){return dot(a,a)<dot(b,b)?a:b;}
 vec3 neighbour(vec2 p){return viewXYZ(p,depthZ(p));}
 void main(){
  float z=depthZ(v);
  if(z>mix(64.,18.,house)){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  vec2 px=vec2(pixel.x,0.)*1.5,py=vec2(0.,pixel.y)*1.5;
  vec3 center=viewXYZ(v,z);
  vec3 tx=smallest(neighbour(v+px)-center,center-neighbour(v-px));
  vec3 ty=smallest(neighbour(v+py)-center,center-neighbour(v-py));
  vec3 n=normalize(cross(tx,ty)+vec3(0.,0.,1e-11));
  float radius=clamp(z*.31,.143,mix(1.33,.64,house));
  float texel=radius/(slope*z*2.);
  vec2 stepUV=vec2(1./lens.w,1.)*texel;
  float pattern=fract(dot(floor(gl_FragCoord.xy),vec2(.25,.5)));
  vec2 dir=vec2(cos(pattern*2.51),sin(pattern*2.51));float ao=0.;
  vec3 gather=vec3(0.);
  for(int i=0;i<14;i++){
   dir=mat2(-.737368,.67549,-.67549,-.737368)*dir;
   float tap=(float(i)+.5)/14.;
   vec2 uv=v+dir*stepUV*(.041+.95*tap*tap);
   if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)continue;
   float dz=depthZ(uv);vec3 b=viewXYZ(uv,dz)-center;
   float d2=dot(b,b)+.00000004;
   float w=max(dot(b,n)*inversesqrt(d2)-.084,0.)*max(0.,1.-d2/(radius*radius));
   ao+=w;
   // Limit very hot filaments, so a bright speck cannot light a room alone.
   vec3 value=min(vec3(1.84),texture2D(image,uv).rgb);
   gather+=w*value*(.33+tap);
  }
  float a=clamp(1.-.165*ao,.45,1.);
  gl_FragColor=vec4(gather*mix(.038,.065,house),a);
 }`;
const photonFS=`
 uniform sampler2D transport,focusGrid;
 uniform vec3 handOrigin,handTarget;
 uniform vec4 torchPower;
 uniform float storm,passing;
 vec3 returnLight(vec3 rgb,vec2 p,float z){
  vec2 r=pixel*1.43;
  vec4 reading=texture2D(transport,p)*2.;float total=2.;
  for(int j=0;j<4;j++){
   vec2 tap=p+r*vec2(j<2?-1.:1.,(j==1||j==3)?-1.:1.);
   float w=1.-smoothstep(.004,.041,abs(zFrom(tap)-z)/max(.2,z));
   total+=w;reading+=texture2D(transport,tap)*w;
  }
  reading/=total;
  vec3 reflectance=clamp(sqrt(max(rgb,vec3(.0001)))*1.5,vec3(.075),vec3(.77));
  return rgb*reading.a+reflectance*reading.rgb*min(1.,1.-smoothstep(5.,28.,z));
 }
 // The flashlight lens and the eye are about 20 cm apart. Integrating along the
 // visual ray gives a real cone in the mist, clipped by the first blocking surface.
 vec3 dustBeam(vec3 eye,vec3 ray,float depth,float off){
  float limit=min(11.,depth);
  float sum=0.,moon=0.;
  for(int j=0;j<14;j++){
   float u=(float(j)+off)/14.;
   float dst=u*u*limit;float w=(.75+u*1.1)*limit/14.;
   vec3 p=eye+ray*dst;
   vec2 hazeST=p.xz*.086+vec2(1.,-.751)*p.y*.063+vec2(.0038,-.0072)*time;
   vec2 mote=textureLod(focusGrid,hazeST,1.66).rg;
   float haze=.73+.7*min(1.,mote.g+.59*mote.r);
   moon+=moonBeam(p)*haze*2.*u*limit/14.;
   vec3 delta=p-handOrigin;
   float fall=dot(delta,handTarget);
   float dist2=dot(delta,delta);
   float profile=fall*inversesqrt(max(.001,dist2));
   float inCone=smoothstep(.916,.965,profile);
   float ring=smoothstep(.907,.943,profile)*(1.-smoothstep(.943,.987,profile));
   float through=smoothstep(.03,.46,fall)*(1.-smoothstep(torchPower.y*.925,torchPower.y+.14,fall));
   sum+=through*(inCone+.6*ring)*w*haze/(1.+dist2*.68);
  }
  return vec3(.011,.033,.063)*nightLight*moon+vec3(.0135,.0106,.006)*sum*torchPower.x;
 }
 vec3 brine(vec3 rgb,vec3 eye,vec3 ray,float depth,float jitter){
  float len=min(depth,98.);
  vec3 p=eye+ray*min(95.,depth);
  float above=1.-smoothstep(-1.,.21,p.y);
  vec2 current=p.xz+vec2(.43,.17)*p.y;
  vec2 warp=textureLod(focusGrid,current*.019+time*.0035,2.).rg-.292;
  vec3 a=textureLod(focusGrid,current*.143+warp*.077+vec2(.038,.015)*time,clamp(log2(depth*.093),0.,5.)).rgb;
  vec3 b=textureLod(focusGrid,current*.112-warp.yx*.053+vec2(-.022,.031)*time+.29,clamp(log2(depth*.068),0.,5.)).brg;
  float ribbon=smoothstep(.37,.86,dot(a*b,vec3(.57,.79,.53)))+.42*max(max(a.x,b.y)-.56,0.);
  vec3 n=cross(dFdx(p),dFdy(p));
  n=n*inversesqrt(max(1.e-10,dot(n,n)));
  float surface=.17+.83*max(dot(n,normalize(vec3(.43,.76,.17))),0.);
  float path=above*(1.-smoothstep(11.,70.,depth))*surface;
  float fall=exp(.017*min(0.,p.y));
  rgb+=vec3(.35,.92,1.13)*(rgb*1.48+vec3(.051))*path*fall*ribbon*1.68;
  float column=0.;
  for(int j=0;j<9;j++){
   vec3 r=eye+ray*((float(j)+jitter)*len/9.);
   vec2 tap=r.xz-vec2(.287,.158)*r.y;
   vec3 ca=textureLod(focusGrid,tap*.0125+vec2(.002,.004)*time,2.68).rgb;
   float density=smoothstep(.268,.469,dot(ca,vec3(.68,.18,.14)));
   column+=density*exp(.022*clamp(r.y,-96.,0.))*(1.-smoothstep(-2.,1.,r.y))*.11111;
  }
  float g=pow(max(dot(normalize(ray),normalize(vec3(.342,.871,.28))),.0),3.);
  rgb+=vec3(.071,.318,.39)*column*(1.-exp(-.042*len))*(.51+g*1.52);
  return rgb;
 }
 vec3 stormRays(vec3 rgb,vec3 eye,vec3 ray,float depth){
  vec3 dir=normalize(ray);vec3 sun=normalize(vec3(-.244,.537,-.828));
  float k=max(0.,dot(sun,dir));
  float mist=1.-exp(-.0031*min(depth,202.)*length(ray));
  vec3 t=eye+ray*max(.1,min(depth*.66,116.));
  vec2 block=t.xz-t.y*sun.xz/sun.y;
  vec3 cloud=textureLod(focusGrid,block*.0053+vec2(time*.0021,0.),3.58).rgb;
  float l=smoothstep(.247,.389,cloud.y*.82+cloud.z*.18);
  float edge=(.22+.78*l)*pow(k,.86)*(.24+.76*pow(k,14.));
  rgb+=vec3(.127,.234,.336)*mist*edge*(1.-.89*passing+storm*1.26);
  // Integrate the lighthouse beam against the nearest visible surface. The
  // cone feathers at both ends, even when the passenger passes through it.
  vec3 source=vec3(-26.,33.686,-31.),axis=vec3(sin(time*.52),.009,cos(time*.52));
  vec3 a=eye-source;
  float ab=dot(axis,dir);
  float where=(ab*dot(a,dir)-dot(a,axis))/max(.0001,1.-ab*ab);
  float off=clamp(where,0.,196.);
  vec3 rel=a-axis*off;
  float s=-dot(rel,dir);
  float along=clamp(s,0.,depth*length(ray));
  float dist=length(rel+dir*along);
  float radius=1.43+off*.106;
  float density=exp(-dist*dist*2.84/(radius*radius));
  float weight=(1.-smoothstep(22.,192.,off))*(1.-smoothstep(.52,1.,dist/radius));
  float spread=(.84-.55*smoothstep(2.,88.,off))*(.4+1.-ab*.82);
  rgb+=vec3(.995,.668,.33)*weight*density*spread*.44*smoothstep(.05,3.,along);
  rgb+=vec3(1.,.726,.39)*pow(max(0.,dot(dir,normalize(-a))),242.)*.16*smoothstep(length(a)-3.,length(a),depth*length(ray));
  return rgb;
 }
`;

// A local travelling shadow volume keeps cast shadows under wheels and restraint
// arms. The very distant city and sky never need to hit this map.
function carriageShadow(a){
 const L=a.sky.light,sm=L.shadow,src=V(-.244,.537,-.828).normalize();
 L.castShadow=true;sm.mapSize.set(1024,1024);
 Object.assign(sm.camera,{near:.2,far:64,left:-9,right:9,top:9,bottom:-9});sm.camera.updateProjectionMatrix();
 sm.bias=-.0001;sm.normalBias=.019;sm.radius=2.15;
 sm.intensity=.71;a.scene.add(L.target);
 const pivot=V();
 return ()=>{
  pivot.copy(a.cars[1].position);pivot.y+=.91;
  // Stabilize sub-pixel shadow shimmer on the seat panels.
  pivot.set(Math.round(pivot.x*64)/64,Math.round(pivot.y*64)/64,Math.round(pivot.z*64)/64);
  const star=a.sky.values.starDir.value,sky=a.sky.values.tideSky.value;
  const incident=clamp(.94*Math.max(sky.w,sky.y))*(1-a.sky.marine);
  src.set(-.244,.537,-.828).normalize().lerp(star,incident);
  src.y=Math.max(.265,src.y);src.normalize();
  L.target.position.copy(pivot);
  L.position.copy(pivot).addScaledVector(src,31.2);
  sm.intensity=mix(.71,.43,a.sky.marine)
 }
}

;

// ---- facets ----
// Small static sets can share a local index: props can be moved and mirrored
// freely. Moving cloth is intersected directly, without a stale spatial tree.
function facetProbe(){
 const cache=new WeakMap(),inv=new T.Matrix4(),ray=new T.Ray(),worldPoint=V(),x=V(),y=V(),z=V(),p=V(),edge=V(),s=V(),r=V();
 const uv=new T.Vector2(),px=new T.Vector2(),normal=V();
 const hit={object:null,point:V(),face:{normal},distance:0,uv};
 let near=0,far=0,pointCount=0;
 function index(g){
  const v=g.attributes.position,ix=g.index?.array,triangles=(ix?.length||v.count)/3;
  if(!g.boundingBox)g.computeBoundingBox();
  if(triangles<90||v.usage===T.DynamicDrawUsage)return {bounds:g.boundingBox,count:triangles};
  // Median splits on centroids. Bounds refer to local object space.
  const list=[],centres=new Float32Array(3*triangles);
  for(let j=0;j<triangles;j++){
   const base=3*j;
   x.fromBufferAttribute(v,ix?ix[base]:base);
   y.fromBufferAttribute(v,ix?ix[base+1]:base+1);
   z.fromBufferAttribute(v,ix?ix[base+2]:base+2);
   x.add(y).add(z).multiplyScalar(1/3).toArray(centres,base);
   list.push(j)
  }
  function split(seq){
   const bounds=new T.Box3();
   for(let j of seq){
    for(let k=j*3;k<j*3+3;k++)bounds.expandByPoint(p.fromBufferAttribute(v,ix?ix[k]:k))
   }
   if(seq.length<=22)return {bounds,seq,count:seq.length};
   bounds.getSize(p);
   const axis=p.x>p.y?(p.x>p.z?0:2):(p.y>p.z?1:2);
   seq.sort((a,b)=>centres[3*a+axis]-centres[3*b+axis]);
   const mid=seq.length>>1;
   return {bounds,l:split(seq.slice(0,mid)),r:split(seq.slice(mid))}
  }
  return split(list)
 }
 function visit(o,node,v,ix,u,side){
  if(!ray.intersectsBox(node.bounds))return;
  if(node.l){visit(o,node.l,v,ix,u,side);visit(o,node.r,v,ix,u,side);return}
  for(let i=0;i<node.count;i++){
   const j=3*(node.seq?node.seq[i]:i),a=ix?ix[j]:j,b=ix?ix[j+1]:j+1,c=ix?ix[j+2]:j+2;
   x.fromBufferAttribute(v,a);y.fromBufferAttribute(v,b);z.fromBufferAttribute(v,c);
   if(!(side===T.BackSide?ray.intersectTriangle(z,y,x,true,p):ray.intersectTriangle(x,y,z,side!==T.DoubleSide,p)))continue;
   worldPoint.copy(p).applyMatrix4(o.matrixWorld);
   const d=worldPoint.distanceTo(s);
   if(d<near||d>=far)continue;
   far=d;
   hit.distance=d;hit.point.copy(worldPoint);hit.object=o;
   normal.subVectors(y,x).cross(edge.subVectors(z,x)).normalize();
   if(u){
    T.Triangle.getBarycoord(p,x,y,z,r);
    uv.fromBufferAttribute(u,a).multiplyScalar(r.x);
    uv.addScaledVector(px.fromBufferAttribute(u,b),r.y);
    uv.addScaledVector(px.fromBufferAttribute(u,c),r.z);
    hit.uv=uv
   }else hit.uv=null;
  }
 }
 const entries=[];
 return {
  prepare(objects){
   pointCount=0;
   for(const o of objects){
    const g=o.geometry;
    if(!g?.attributes?.position||o.isSkinnedMesh)continue;
    if(!cache.has(g))cache.set(g,index(g));
    const entry=entries[pointCount]||(entries[pointCount]={matrix:new T.Matrix4(),sphere:new T.Sphere()});
    entry.o=o;entry.data=cache.get(g);entry.matrix.copy(o.matrixWorld).invert();
    if(g.attributes.position.usage===T.DynamicDrawUsage)g.computeBoundingBox();
    entry.sphere.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
    pointCount++
   }
  },
  first(world){
   hit.object=null;near=world.near;far=world.far;s.copy(world.ray.origin);
   for(let i=0;i<pointCount;i++){
    const e=entries[i];
    if(!world.ray.intersectsSphere(e.sphere)||e.sphere.center.distanceTo(s)-e.sphere.radius>far)continue;
    const o=e.o,g=o.geometry;
    ray.copy(world.ray).applyMatrix4(e.matrix);
    visit(o,e.data,g.attributes.position,g.index?.array,g.attributes.uv,o.material.side)
   }
   return hit.object?hit:null
  }
 }
}

;

// ---- indirect ----
// A low-frequency first reflection for the handheld torch. This runs on
// actual, visible geometry including shuffled rooms. It keeps working when
// the illuminated texel leaves the camera frustum. Film samples use a
// separate, local-only path; no image readback from imported media here.
function handRadiance(a){
 const bounce=a.set(new T.PointLight(0xffdbaf,0,3.91,1.78));
 const surface=V(),dir=V(),start=V(),side=V(),high=V(),aim=V(),p=V(),goal=V(),normal=V(),center=V();
 const fixture=new T.Color(0xffedca),tint=new T.Color(),returning=new T.Color(),sample=new T.Color();
 const ray=new T.Raycaster(),work=new T.Sphere(),uv=new T.Vector2(),matrix=new T.Matrix3();
 const taps=[[0,0,2.76]];
 for(let i=0;i<6;i++)taps.push([.207*Math.cos(TAU*i/6),.207*Math.sin(TAU*i/6),1]);
 let then=-5,next=-1,energy=0,prev=-1;
 const colors=new WeakMap(),surfaces=[],probe=facetProbe(),paper=document.createElement('canvas');paper.width=paper.height=32;
 const brush=paper.getContext('2d',{willReadFrequently:true});
 function tintAt(out,data){
  const mat=data.object.material,tex=mat.map;
  out.copy(mat.color);
  if(!tex||!tex.image||!data.uv||!brush||tex.isVideoTexture||tex.isDataTexture)return;
  if(!colors.has(tex)){
   try{
    brush.clearRect(0,0,32,32);brush.drawImage(tex.image,0,0,32,32);
    colors.set(tex,brush.getImageData(0,0,32,32).data)
   }catch{colors.set(tex,null)}
  }
  const picture=colors.get(tex);if(!picture)return;
  uv.copy(data.uv);tex.transformUv(uv);
  const u=Math.min(31,Math.max(0,Math.floor(32*uv.x))),v=Math.min(31,Math.max(0,Math.floor(32*uv.y)));
  const i=(u+32*v)*4;
  sample.setRGB(picture[i]/255,picture[i+1]/255,picture[i+2]/255).convertSRGBToLinear();
  out.multiply(sample)
 }
 const memo=a.reflector={origin:start,direction:dir,length:2,spill:bounce,kind:'air',sampleCount:0,focus:center,sampling:0};
 function choose(node){
  if(!node.visible||node.isCamera||node===a.torchRig)return;
  const m=node.material;
  if(node.isMesh&&!node.isInstancedMesh&&m?.color&&!m.transparent&&!m.map?.isVideoTexture){
   const geo=node.geometry;
   if(!geo.boundingSphere)geo.computeBoundingSphere();
   work.copy(geo.boundingSphere).applyMatrix4(node.matrixWorld);
   const dist=work.center.distanceTo(start);
   if(dist<13.4+work.radius&&work.radius>.055&&ray.ray.distanceSqToPoint(work.center)<(work.radius+.25*dist)**2)surfaces.push(node)
  }
  for(const kid of node.children)choose(kid)
 }
 function trace(){
  const ts=performance.now();
  ray.near=.08;ray.far=13.4;
  side.crossVectors(dir,up).normalize();high.crossVectors(side,dir);
  surfaces.length=0;ray.set(start,dir);
  for(const node of a.scene.children)choose(node);
  probe.prepare(surfaces);
  memo.length=14;memo.kind='air';memo.sampleCount=0;energy=0;
  returning.setRGB(0,0,0);surface.setScalar(0);
  const film=a.drowned.visible||a.puddle.pooling;
  let mass=0;
  for(let i=0;i<taps.length;i++){
   const [u,v,bias]=taps[i];aim.copy(dir).addScaledVector(side,u).addScaledVector(high,v).normalize();
   ray.set(start,aim);
   const h=probe.first(ray);
   let d=h?.distance||14;
   let wet=false,metal=0;
   if(film&&aim.y<-.02){
    const t=(a.puddle.height-start.y)/aim.y;
    if(t>.03&&t<d){
     ray.ray.at(t,p);
     const x=p.x*a.wing.sign,z=p.z;
     if(a.puddle.wet(p.x,p.z)&&((Math.abs(x)<1.935&&z> -8.87&&z<9.98)||(x>1.932&&x<11.527&&Math.abs(z+6.95)<1.935))){d=t;wet=true}
    }
   }
   if(d>13.4)continue;
   if(wet){
    normal.set(0,1,0);tint.setRGB(.075,.31,.51)
   }else{
    const mat=h.object.material;
    normal.copy(h.face.normal).applyNormalMatrix(matrix.getNormalMatrix(h.object.matrixWorld));
    if(normal.dot(aim)>0)normal.negate();
    metal=mat.metalness||0;
    tintAt(tint,h);
    if(mat.isMeshBasicMaterial&&mat.map)tint.lerp(sample.setRGB(.164,.44,.63),.36)
   }
   if(i===0){
    memo.length=d;center.copy(p);if(!wet)center.copy(h.point);
    const m=h?.object.material;
    memo.kind=wet?'water':metal>.44?'metal':m===a.p.rug?'rug':m===a.p.boards?'boards':m===a.p.paper?'paper':m===a.p.wood||m===a.p.stain?'wood':m?.isMeshBasicMaterial?'glass':'plaster'
   }
   const falloff=(1-smooth((Math.abs(memo.length-d)-.28)/Math.max(.772,.52*memo.length)));
   const weight=bias*(i&&memo.length<13.4?falloff:1)*(.2+.8*Math.abs(normal.dot(aim)));
   const albedo=Math.max(tint.r,tint.g,tint.b,.009);
   const returned=weight*(.22+.98*Math.sqrt(albedo))*(1-.47*metal)*(wet?1.25:1);
   energy+=returned/(1+.166*d*d);
   tint.multiplyScalar(1/albedo).lerp(fixture,wet?.103:.247).multiply(fixture);
   returning.r+=tint.r*returned;returning.g+=tint.g*returned;returning.b+=tint.b*returned;
   if(!wet)p.copy(h.point);
   p.addScaledVector(normal,Math.min(.281,d*.204)).addScaledVector(aim,-Math.min(.321,d*.22));
   surface.addScaledVector(p,returned);
   mass+=returned;memo.sampleCount++
  }
  if(mass>.002){
   returning.multiplyScalar(1/mass);
   goal.copy(surface).multiplyScalar(1/mass);
   if(goal.distanceToSquared(bounce.position)>1.68){bounce.position.copy(goal);bounce.intensity=0}
  }else{energy=0;returning.copy(bounce.color)}
  memo.sampling=performance.now()-ts
 }
 return ()=>{
  const dt=clamp(a.t-then,0,.082);then=a.t;
  a.torch.getWorldPosition(start);a.torch.target.getWorldPosition(dir).sub(start).normalize();
  if(a.passage?.stage==='dark'||a.passage?.stage==='in'&&a.passage.t<.41||!a.lamp||a.torch.intensity<.01){
   energy=0;next=-1;memo.sampleCount=0;memo.kind='air';memo.length=0
  }else if(a.t>=next||prev!==a.cycle){
   next=a.t+(pref.quality==='low'?.092:pref.quality==='auto'&&autoScale<.82?.066:.036);
   prev=a.cycle;
   a.scene.updateMatrixWorld();
   trace()
  }
  bounce.position.lerp(goal,1-Math.exp(-21*dt));bounce.color.lerp(returning,1-Math.exp(-14*dt));
  bounce.intensity=damp(bounce.intensity,Math.min(2.24,energy*a.torch.intensity*.00598),17,dt);
  if(!energy&&a.passage)bounce.intensity=0
 }
}

;

// ---- optics ----
// Single-frame HDR pipeline. Soft occlusion, a depth-sensitive photographic lens,
// off-axis motion and two bloom scales. Film surfaces opt out of the grade and blur.
function dropField(){
 const q=paint(512,512,(c,w,h)=>{
  c.fillStyle='#808000';c.fillRect(0,0,w,h);
  const r=rng(39061);
  for(let j=0;j<350;j++){
   const x=r()*w,y=r()*h,rr=.61+12*r()**4,yy=rr*(1.12+r()*.7);
   if(x<rr||x>w-rr||y<yy||y>h-yy)continue;
   c.save();c.translate(x,y);c.rotate(.18*r()-.09);c.scale(rr,yy);
   const rad=c.createRadialGradient(0,-.33,.027,0,.17,1.22);
   for(let [t,col] of [[0,'#6b0ffe'],[.53,'#598af9'],[.72,'#1aecaa'],[.801,'#ffc88e'],[.93,'#90809a'],[1,'#808000']])rad.addColorStop(t,col);
   c.fillStyle=rad;c.beginPath();c.arc(0,0,1,0,TAU);c.fill();c.restore()
  }
 });
 q.colorSpace=T.NoColorSpace;return repeat(q,1,1)
}
function clearFilm(m){
 m.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>','#include <opaque_fragment>\ngl_FragColor.a=0.0;')};
 m.customProgramCacheKey=()=>'privateScreen';return m
}
class SilverLens{
 constructor(engine){
  this.gl=engine;this.camera=new T.Camera();this.quad=new T.PlaneGeometry(2,2);
  this.canHDR=engine.extensions.has('EXT_color_buffer_float');
  const type=this.canHDR?T.HalfFloatType:T.UnsignedByteType;
  const depth=new T.DepthTexture(1,1,T.UnsignedIntType);
  this.main=new T.WebGLRenderTarget(1,1,{type,depthTexture:depth,depthBuffer:true});
  this.target=(s=1)=>new T.WebGLRenderTarget(s,s,{type,depthBuffer:false,stencilBuffer:false});
  this.half=this.target();this.blur=this.target();this.wide=this.target();
  this.size=new T.Vector2();
  const vs=`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`;
  const pass=(fs,u,tone=false)=>{
   const mat=new T.ShaderMaterial({uniforms:u,vertexShader:vs,fragmentShader:fs,depthTest:false,depthWrite:false,toneMapped:tone});
   const mesh=new T.Mesh(this.quad,mat);mesh.frustumCulled=false;return mesh
  };
  const box=`
   varying vec2 v;
   uniform vec2 px;
   uniform sampler2D image;
   uniform float gate;
   void main(){
    vec3 c=texture2D(image,v).rgb*.227027;
    c+=(texture2D(image,v+px*1.384615).rgb+texture2D(image,v-px*1.384615).rgb)*.316216;
    c+=(texture2D(image,v+px*3.230769).rgb+texture2D(image,v-px*3.230769).rgb)*.0702703;
    float lum=dot(c,vec3(.3,.55,.15));
    c=min(c,vec3(4.5))*mix(1.,smoothstep(.13,.9,lum),gate);
    gl_FragColor=vec4(c,1.);
   }`;
  this.reduce=pass(box,{image:{value:null},gate:{value:0},px:{value:new T.Vector2()}});
  this.drops=dropField();
  this.u={
   image:{value:this.main.texture},dep:{value:depth},texBloom:{value:this.blur.texture},texWide:{value:this.wide.texture},rainMap:{value:this.drops},
   world:{value:new T.Matrix4()},slope:{value:0},nightLight:{value:0},wingSide:{value:1},stormPaint:{value:null},gardenPlanes:{value:Array.from({length:4},()=>new T.Vector4())},stormControl:{value:new T.Vector4()},pixel:{value:new T.Vector2()},lens:{value:new T.Vector4()},time:{value:0},sea:{value:0},house:{value:0},rush:{value:0},splash:{value:0},luma:{value:1},
   furnace:{value:new T.Vector4(0,0,0,0)},furnaceColour:{value:V()},occluder:{value:new T.Vector4(0,0,0,0)},pressureRay:{value:new T.Vector4(0,0,0,0)},
   nightWarp:{value:new T.Vector4()},nightPulse:{value:new T.Vector4()},disquiet:{value:0},filmNoise:{value:1},dof:{value:0},grade:{value:1},fast:{value:0}
  };
  this.returned=this.target();this.refract=refractionDensity();
  this.diffusion=pass(irradianceFS,{image:this.u.image,dep:this.u.dep,pixel:this.u.pixel,lens:this.u.lens,slope:this.u.slope,house:this.u.house,sea:this.u.sea});
  Object.assign(this.u,{transport:{value:this.returned.texture},focusGrid:{value:this.refract},handOrigin:{value:V()},handTarget:{value:V()},torchPower:{value:new T.Vector4()},storm:{value:0},passing:{value:0}});
  this.colour=pass(`
    varying vec2 v;
    uniform sampler2D image,texBloom,texWide,dep,rainMap;
    uniform mat4 world;
    uniform float slope,nightLight;
    ${paneGLSL}
    uniform vec2 pixel;
    uniform vec4 lens,nightWarp,nightPulse;
    uniform float disquiet,time,sea,house,rush,splash,luma,filmNoise,dof,grade,fast;
    float gray(vec3 s){return dot(s,vec3(.25,.6,.15));}
    float zFrom(vec2 p){float d=texture2D(dep,p).r;return (lens.x*lens.y)/(lens.y+(lens.x-lens.y)*d);}
    float noise(vec2 uv){vec3 q=fract(vec3(uv.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    ${photonFS}
    ${incidentFS}
    float contact(vec2 uv,float z){
     float dist=min(z*.089,mix(.43,.169,house));
     float radius=clamp(1.24*dist/max(z,.14),.0016,.032);
     vec2 dx=vec2(radius/lens.w,radius);
     vec2 spin=vec2(.82,.574);
     float acc=0.;
     for(int i=0;i<6;i++){
      float s=(float(i)+1.)/6.;
      float d=z-zFrom(uv+dx*spin*s);
      float scale=max(.00001,dist*s);
      acc+=smoothstep(.038,.53,d/scale)*(1.-smoothstep(1.15,4.,d/scale));
      spin=mat2(-.737368,.67549,-.67549,-.737368)*spin;
     }
     return max(.52,1.-.116*acc);
    }
    void main(){
     vec2 dir=v-.5;float rad=dot(dir,dir)*2.;
     vec2 base=v;
     if(house>.5){
      float theta=nightWarp.x*rad;
      base=.5+mat2(cos(theta),-sin(theta),sin(theta),cos(theta))*dir;
      base+=vec2(sin(v.y*44.+time*1.77),.68*cos(time*2.4+v.x*33.))*nightWarp.y*(.43+rad);
      if(nightWarp.z>.002){
       vec2 shard=floor(vec2(6.,4.)*v);
       float cut=step(.5,fract(v.x*7.-v.y*5.));
       base+=(vec2(noise(shard+cut),noise(shard+4.))-.5)*.061*nightWarp.z*rad;
      }
      base=clamp(base,vec2(.001),vec2(.999));
     }
     float veil=0.;float edge=0.;
     if(splash>.003){
      vec2 rainUV=v*vec2(lens.w,1.)*.75;
      vec3 drop=texture2D(rainMap,rainUV+vec2(time*.005,.135*time-.114*splash)).rgb;
      vec3 mist=texture2D(rainMap,rainUV*1.43+vec2(.3,time*.047)).rgb;
      vec2 ng=(drop.rg-.5)*drop.b+.379*(mist.rg-.5)*mist.b;
      base+=splash*ng*.038;
      edge=splash*pow(abs(ng.y*2.),2.)*.353;
      veil=splash*(drop.b*.11+mist.b*.067);
     }
     vec4 col=texture2D(image,base);float gate=1.-smoothstep(.08,.49,col.a);
     vec3 rgb=col.rgb;float d=zFrom(base);
     vec3 center=rgb;
     // Select a soft edge tangent, suppress isolated bright pixels during movement.
     vec3 n=texture2D(image,base+vec2(0.,pixel.y)).rgb;
     vec3 s=texture2D(image,base-vec2(0.,pixel.y)).rgb;
     vec3 w=texture2D(image,base-vec2(pixel.x,0.)).rgb;
     vec3 e=texture2D(image,base+vec2(pixel.x,0.)).rgb;
     vec2 diff=vec2(gray(n)-gray(s),gray(w)-gray(e));
     float contrast=length(diff);
     vec2 tangent=diff/(contrast+.0001)*pixel*.86;
     vec3 aa=(texture2D(image,base-tangent).rgb+texture2D(image,base+tangent).rgb)*.5;
     rgb=mix(rgb,(aa*.8+(n+s+w+e)*.05),.66*smoothstep(.03,.37,contrast));
     float blur=clamp(dof*abs(1./max(.05,d)-1./max(.05,lens.z)),0.,1.);
     float shift=rush*rad;
     if(blur>.041||shift>.134){
      vec2 offs=pixel*blur*3.11;
      vec2 drift=dir*shift*.035;
      vec3 c0=texture2D(image,base+offs+drift).rgb;
      c0+=texture2D(image,base-offs+drift*.5).rgb;
      c0+=texture2D(image,base+vec2(offs.x,-offs.y)+drift*.25).rgb;
      c0+=texture2D(image,base+vec2(-offs.x,offs.y)+drift*.71).rgb;
      rgb=mix(rgb,c0*.25,min(.77,.84*blur+.56*shift));
     }
     if(fast<.5&&gate<.98){
      vec3 eye=world[3].xyz;
      vec3 ray=mat3(world)*vec3((base*2.-1.)*vec2(lens.w,1.)*slope,-1.);
      float off=noise(gl_FragCoord.xy);
      if(d<21.0)rgb=returnLight(rgb,base,d);
      if(house>.5)rgb=mirrorHall(rgb,eye,ray,d)+dustBeam(eye,ray,d,off);
      else {
       if(sea>.01)rgb=mix(rgb,brine(rgb,eye,ray,d,off),sea);
       if(sea<.99)rgb=mix(rgb,stormRays(rgb,eye,ray,d),1.-sea);
       rgb=travellingLight(rgb,eye,ray,d,off);
      }
     }
     vec3 mainBloom=texture2D(texBloom,base).rgb;
     vec3 streak=texture2D(texWide,base).rgb;
     vec3 shine=(mainBloom*.114+streak*.18)*mix(.86,1.23,house);
     rgb+=shine+edge*vec3(.6,.76,.84)+veil*vec3(.18,.35,.45);
     if(disquiet>.013 && gate<.5){
      vec2 axis=v-.5;
      float rim=smoothstep(.13,.59,length(axis));
      float power=disquiet*rim*(.55+.21*sin(time*2.9)+.24*sin(v.y*20.+time*1.83));
      vec2 echo=axis*power*.066+vec2(power*.014*cos(time*3.7+v.y*19.),0.);
      vec3 shift=texture2D(image,clamp(base-echo,.0,1.)).rgb;
      vec3 offset=texture2D(image,clamp(base+echo*.82,.0,1.)).rgb;
      rgb=mix(rgb,vec3(shift.r,(shift.g+rgb.g)*.5,offset.b),disquiet*rim*.71);
      rgb*=1.-.29*power;
     }
     if(house>.5){
      if(nightWarp.w>.001)rgb+=texture2D(image,clamp(base+vec2(.061*cos(time*1.6),.009),0.,1.)).rgb*nightWarp.w;
      rgb*=1.-nightPulse.x*smoothstep(.015,.75,rad);
      rgb=mix(rgb,vec3(gray(rgb)),nightPulse.y);
      rgb=mix(rgb,rgb*vec3(.37,1.28,1.51)+vec3(.0015,.015,.017),nightPulse.z);
      rgb+=nightPulse.w*vec3(.032,.004,.0)*rad;
     }
     vec3 lit=rgb;
     vec3 cool=mix(vec3(.63,.993,1.19),vec3(.69,.84,.97),house);
     vec3 warm=mix(vec3(1.071,1.031,1.045),vec3(1.134,1.045,.941),house);
     vec3 dye=mix(cool,warm,smoothstep(.008,.28,gray(lit)));
     rgb=mix(lit,lit*dye,.56*grade);
     rgb=mix(vec3(gray(rgb)),rgb,1.+.066*grade);
     rgb+=mix(vec3(.001,.003,.006),vec3(.003,.0028,.0025),house);
     gl_FragColor=vec4(max(vec3(0.),rgb*luma),1.);
     #include <tonemapping_fragment>
     gl_FragColor.rgb=mix(gl_FragColor.rgb,center,gate);
     #include <colorspace_fragment>
     float grain=noise(gl_FragCoord.xy+floor(time*23.))-.5;
     gl_FragColor.rgb+=grain*filmNoise*.018*(1.-gate);
   }`,this.u,true);
  this.focus=3;this.last=0;this.w=0;this.h=0;this.stats={}
 }
 resize(w,h){
  if(w===this.w&&h===this.h)return;
  this.w=w;this.h=h;this.main.setSize(w,h);
  this.half.setSize(Math.ceil(w/3),Math.ceil(h/3));this.blur.setSize(Math.ceil(w/3),Math.ceil(h/3));
  this.returned.setSize(Math.ceil(w/2),Math.ceil(h/2));this.wide.setSize(Math.ceil(w/8),Math.ceil(h/8));this.u.pixel.value.set(1/w,1/h)
 }
 render(s){
  const c=s.cam,gl=this.gl,scene=s.scene,m=this.u,comfy=pref.comfort;
  if(pref.quality==='low'||!this.canHDR){gl.render(scene,c);return}
  gl.getDrawingBufferSize(this.size);this.resize(this.size.x,this.size.y);
  const old=gl.info.autoReset;gl.info.autoReset=false;gl.info.reset();
  gl.setRenderTarget(this.main);gl.render(scene,c);
  const blur=(src,dst,x,y,gate=0)=>{
   const un=this.reduce.material.uniforms;un.image.value=src.texture;un.gate.value=gate;un.px.value.set(x/src.width,y/src.height);
   gl.setRenderTarget(dst);gl.render(this.reduce,this.camera)
  };
  blur(this.main,this.half,2.18,.07,1);blur(this.half,this.blur,.0,1.08);blur(this.blur,this.wide,2.16,2.26);
  const hall=kind==='hall',dt=clamp(s.t-this.last,0,.081);this.last=s.t;
  let close=hall&&(s.target||s.visitor?.kind==='lunge'),focus=hall?(s.visitor?.kind==='lunge'?.48:s.target?.point?.distanceTo(s.cam.position)||4.1):4;
  this.focus=damp(this.focus,focus,close?12:5,dt);
  m.world.value.copy(c.matrixWorld);m.slope.value=Math.tan(c.fov*deg*.5);m.nightLight.value=s.passage?.stage==='dark'?0:s.beams?.value||0;m.wingSide.value=hall?s.wing.sign:1;
  m.lens.value.set(c.near,c.far,this.focus,c.aspect);m.time.value=s.t;m.house.value=hall?1:0;
  if(hall){
   m.stormPaint.value=s.garden.sheet;m.gardenPlanes.value=s.garden.plane;m.stormControl.value.copy(s.garden.control);
   m.nightWarp.value.copy(s.omen.warp);m.nightPulse.value.copy(s.omen.pulse);
   m.pressureRay.value.set(0,0,Math.min(1.29,s.beacon.intensity*.22),s.passage?0:clamp(s.beams.value*.63+.45*s.skyBreak));
  }else if(s.islands){
   m.stormPaint.value=null;
   const y=s.islands.lights;
   m.furnace.value.copy(y.furnace);m.furnaceColour.value.copy(y.radiance);m.occluder.value.copy(y.shade);m.pressureRay.value.copy(y.breath)
  }
  m.rush.value=comfy?0:hall?s.jolt*.69:!s.paused?clamp((s.v-12)/22)*.71:0;
  m.disquiet.value=s.report?.hallucination||0;
  m.filmNoise.value=comfy?.25:1;m.sea.value=hall?0:s.sky.marine;
  m.dof.value=!hall||comfy?0:close?.86:.151;
  m.luma.value=1.;m.splash.value=hall||comfy?0:s.lensWater||0;
  m.fast.value=pref.quality==='auto'&&autoScale<.74?1:0;
  if(m.fast.value===0){
   if(hall){
    if(!s.bounce)s.bounce=handRadiance(s);
    m.handOrigin.value.copy(s.reflector.origin);m.handTarget.value.copy(s.reflector.direction);
    m.torchPower.value.set(s.torch.intensity/59,s.reflector.length,0,0)
   }else{
    m.storm.value=s.flash;m.passing.value=.78*smooth((s.d-1131)/61)*(1-smooth((s.d-1251)/41))
   }
   gl.setRenderTarget(this.returned);gl.render(this.diffusion,this.camera)
  }
  gl.setRenderTarget(null);gl.render(this.colour,this.camera);
  gl.info.autoReset=old
 }
 close(){
  for(const v of [this.returned,this.diffusion.material,this.refract,this.main,this.half,this.blur,this.wide,this.drops,this.quad,this.colour.material,this.reduce.material])v.dispose();
 }
}
let lensFX;
function projectWorld(){
 if(!lensFX)lensFX=new SilverLens(renderer);
 if(!live.bounce)live.bounce=kind==='hall'?handRadiance(live):carriageShadow(live);
 live.bounce();live.airborne?.refresh();live.silver?.reflect(renderer);live.puddle?.reflect(renderer);lensFX.render(live)
}

;

// ---- wick ----
// The torch, cell stores and match case belong to the run, not to any
// particular arrangement of the corridor. Only active field time uses charge.
function serviceDraw(a,p,width,x,y){
 const m=a.p,slot=a.moving(a.group(p,x,y,.699));
 a.box(slot,m.wood,width-.085,.15,.07);
 a.box(slot,m.stain,width-.142,.103,.04,0,0,.046);
 a.ball(slot,m.gilt,0,0,.095,.031,.031,.028,10);
 for(const side of [-1,1]){
  a.box(slot,m.wood,.033,.118,.388,side*(width/2-.077),0,-.221);
  a.ball(slot,m.gilt,side*(width/2-.138),0,.063,.01,.01,.006,9)
 }
 a.box(slot,m.ink,width-.136,.021,.395,0,-.048,-.226);
 a.ring(slot,m.brass,0,0,.067,.047,.007,15);
 a.label(slot,-width*.234,.005,.068,.099,.054,'＋  −','#e9d5ab','#322117');
 a.batch(slot);
 a.lockers.push({slot,p,open:false,amount:0,base:.699,inside:width*.5-.0935})
}
function oldCell(a,p,dark){
 const g=a.moving(a.group(p,dark?.276:.01,dark?-.105:0,-.165,-.18)),m=a.p;
 const ink=a.solid(0x304246,.42,.548),band=a.solid(0xb57b31,.519,.378);
 for(let z of [-.039,.039]){
  const stick=a.group(g,0,0,z);stick.rotation.z=PI/2;
  a.cyl(stick,ink,.029,.029,.145,0,0,0,15);
  a.cyl(stick,band,.0293,.0293,.044,0,.051,0,15);
  for(let d of [-1,1])a.cyl(stick,m.gilt,.029,.029,.005,0,.073*d,0,13);
  a.cyl(stick,m.gilt,.012,.012,.012,0,.077,0,12);
  a.label(g,.012,.029,z,.088,.029,'VOLTA','#ffe8ab','#1c2d2e','serif',.633).rotation.x=-PI/2
 }
 a.batch(g);return g
}
function votive(a,p,x,y,z,h,withCup){
 const g=a.group(p,x,y,z),m=a.p;
 const material=a.mat('ivory tallow',()=>new T.MeshStandardMaterial({color:0xe1c794,roughness:.587,emissive:0xff983b,emissiveIntensity:.071}));
 const wax=a.cyl(g,material,.025,.027,h,0,h*.5,0,27);
 const r=rng(131+h*27489|0);
 for(let i=0;i<11;i++){
  const q=i*2.362,v=r()*.020+.006;
  a.ball(g,material,.025*Math.cos(q),h-v+.0008,.025*Math.sin(q),.0034,v,.0034,7)
 }
 a.cyl(g,m.ink,.0022,.0026,.013,0,h+.004,0,7);
 if(withCup){
  a.cyl(g,m.gilt,.044,.038,.033,0,.008,0,22);
  a.cyl(g,m.brass,.021,.018,.122,0,-.058,0,19);
  a.cyl(g,m.gilt,.077,.034,.018,0,-.02,0,28);
  a.ring(g,m.brass,.047,-.081,0,.027,.005,18)
 }
 a.batch(g);
 return g
}
function waxLight(a){
 const body=a.group(a.cam),stem=votive(a,body,0,0,0,.114,true);
 const flame=a.group(body,0,.126,0),vert=new T.SphereGeometry(1,20,15);
 const geo=vert.attributes.position;
 for(let i=0;i<geo.count;i++){
  const v=geo.getY(i),w=.83-v*.52;
  geo.setXYZ(i,geo.getX(i)*w,v+1,geo.getZ(i)*w)
 }
 const skin=new T.ShaderMaterial({transparent:true,blending:T.AdditiveBlending,depthWrite:false,
  vertexShader:`varying vec2 loc;void main(){loc=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 loc;void main(){
   float k=loc.y;
   vec3 c=mix(vec3(.137,.343,1.),vec3(2.42,1.82,.695),smoothstep(.012,.347,k));
   c=mix(c,vec3(1.94,.246,.021),smoothstep(.37,.947,k));
   gl_FragColor=vec4(c,1.-smoothstep(.56,.97,k));
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`});
 const light=a.mesh(flame,skin,vert);light.scale.set(.006,.014,.006);
 const flare=a.glow(flame,0xff7b14,0,.009,.006,.235,.235,.571);
 const heat=a.glow(flame,0xffbd46,0,-.013,.019,.083,.12,.63);
 body.traverse(o=>{o.castShadow=false;o.receiveShadow=false});
 body.visible=false;
 return {body,paint(dt,t,wind,seconds,contrast,swing){
  const flareRate=1+.089*Math.cos(t*31.68)+.085*Math.sin(t*16.2)*Math.cos(7.1*t);
  const lean=.036*Math.cos(t*22.3)+.169*wind*Math.sin(t*2.31)+swing;
  body.position.set(Math.min(.158,.123*a.cam.aspect),-.204-.037*(1-clamp(seconds/88))+.005*Math.sin(t*1.6),-.341);
  body.rotation.z=.051+.038*Math.cos(t*2.5);
  flame.rotation.z=damp(flame.rotation.z,lean,9,dt);
  flame.rotation.x=.088+.073*Math.sin(t*4.7)+wind*.133;
  flame.scale.y=damp(flame.scale.y,flareRate+.25*contrast,26,dt);
  flare.material.opacity=.47*flareRate+.132*contrast;heat.material.opacity=.696*flareRate;
  return (2.655+1.525*contrast)*flareRate
 }}
}
class FieldLight{
 constructor(a,state){
  this.a=a;this.capacity=190;
  const valid=(v,def,n)=>Number.isFinite(v)?clamp(v,0,n):def;
  this.charge=valid(state?.charge,this.capacity,this.capacity);
  this.spares=valid(state?.spares,0,2)|0;this.wanted=state?.wanted!==false;
  this.wax=valid(state?.wax,0,140);this.lit=!!state?.lit&&this.wax>0;
  this.fatigue=1;this.gale=0;this.blink=0;this.clock=0;this.hold=0;this.wait=1;
  this.waxModel=waxLight(a);this.faint=0;this.oldYaw=a.heading;this.visited=state?.visit||0;
  this.claimed=(state?.taken||0)&511;
  this.cleared=!!state?.match;this.table();
  this.drawers=a.lockers.map(({slot},id)=>{
   const t=this.sensor('cell'+id,slot,[0,0,.08],[id===1?.803:.573,.201,.177],()=>this.open(id),()=>a.lockers[id].open?'合上抽屉':'拉开铜扣抽屉');
   return {node:oldCell(a,slot,false),t}
  });
  for(const d of a.darkroom.drawers)this.drawers.push({node:oldCell(a,d.b,true),d});
  this.dtLoad=0
 }
 sensor(id,host,origin,dim,use,label){
  const a=this.a;
  const f={id,stand:V(),point:V(),type:'supply',rad:2.715,label,run:()=>{
    if(f.disabled()||!a.casebook.deduct(.19))return;
    use()
   },disabled:()=>!!a.passage||!a.casebook.playing||a.darkroom.isIn(a.pos)||(id==='matches'&&!this.box.visible)};
  f.canSee=hit=>a.wing.sight(hit.point);
  f.hit=a.hitArea(host,...origin,...dim,f);a.tasks.push(f);return f
 }
 table(){
  const a=this.a,m=a.p;
  const table=a.moving(a.group(a.startBay,1.252,0,.343));
  a.box(table,m.wood,.76,.074,.532,0,.776,0,.018);
  a.box(table,m.brass,.761,.012,.536,0,.767,0);
  a.box(table,m.ink,.69,.145,.461,0,.682,0);
  for(let i of [-1,1])for(let j of [-1,1]){
   a.cyl(table,m.stain,.042,.025,.641,.308*i,.333,.197*j,11);
   a.cyl(table,m.brass,.034,.034,.042,.308*i,.057,.197*j,11)
  }
  a.cyl(table,m.brass,.175,.166,.023,0,.823,0,32);
  a.label(table,0,.689,.236,.364,.081,'停 電 備 用','#dbbf86','#34261b');
  a.batch(table);this.tableNode=table;
  const pack=this.box=a.moving(a.group(table,0,.833,0));
  this.candles=[];
  for(let i=0;i<3;i++)this.candles.push(votive(a,pack,(i-1)*.066,0,.013*Math.sin(i*3.4),[.123,.166,.082][i],false));
  const matches=a.group(pack,.193,0,.074,-.391);
  a.box(matches,m.linen,.106,.038,.074,0,0,0,.004);
  a.box(matches,m.mat,.097,.019,.077,0,0,0);
  a.label(matches,0,.021,0,.095,.062,'火柴','#eac898','#853925','serif',.476).rotation.x=-PI/2;
  for(let j=0;j<3;j++){
   const item=a.group(matches,-.037+j*.041,0,.086,j*.517);
   a.box(item,m.linen,.005,.006,.082);a.ball(item,m.mat,0,0,.041,.005,.005,.008,7)
  }
  a.batch(matches);
  this.alert=a.glow(pack,0xffb362,0,.075,.081,.729,.52,.46);
  this.t=this.sensor('matches',table,[0,.927,0],[.761,.37,.489],()=>this.ignite(),()=>'划燃火柴，拿起蜡烛')
 }
 pack(){return {charge:this.charge,spares:this.spares,wax:this.wax,lit:this.lit,wanted:this.wanted,visit:this.visited,taken:this.claimed,match:this.cleared}}
 enter(){
  const a=this.a;
  if(this.visited!==a.cycle){this.claimed=0;this.cleared=false;this.visited=a.cycle}
  const g=rng((a.wing.seed^Math.imul(975281,a.cycle))>>>0);
  this.hallIndex=Math.floor(g()*a.lockers.length);
  this.darkIndex=a.lockers.length+Math.floor(g()*6);
  this.count=1+Math.floor(g()*3);
  const order=g()>.5?1:-1;
  this.box.position.x=order*g()*.07;
  this.candles.forEach((o,i)=>o.visible=i<this.count);
  this.fresh=96+g()*37;
  this.pending=null;
  a.lockers.forEach(l=>{l.open=false;l.amount=0;l.slot.position.z=l.base});
  this.drawers.forEach(({node,t},i)=>{
   const mark=i===this.hallIndex||i===this.darkIndex;
   node.visible=mark&&!(this.claimed&(1<<i));
   
  });
  this.placeAll();this.refresh();this.switch(this.wanted,false)
 }
 placeAll(){
  const a=this.a;
  a.lockers.forEach((l,i)=>this.place(this.drawers[i].t,l.p,l.slot.position.x));
  this.place(this.t,a.startBay,1.144)
 }
 place(t,p,x){
  const a=this.a;t.hit.getWorldPosition(t.point);p.localToWorld(t.stand.set(x,0,1.64));
  if(!a.wing.fits(t.stand))p.localToWorld(t.stand.set(0,0,1.64))
 }
 open(i){
  const a=this.a,locker=a.lockers[i];
  const pull=!locker.open;
  for(const q of a.lockers)q.open=false;
  locker.open=pull;this.pending=pull?i:null;
  fx.at(pull?'hinge':'lock',this.drawers[i].t.point,.43,{radius:3.49,wet:.89})
 }
 collect(i){
  const item=this.drawers[i];if(!item?.node.visible)return false;
  const a=this.a;
  if(this.charge<=.12*this.capacity){
   this.charge=this.capacity;this.lit=false;this.wanted=true;this.switch(true,false);
   cue('换上电池，灯丝亮了起来。',2.47)
  }else if(this.spares<2){
   this.spares++;cue('一组旧电池　·　备用 '+this.spares,2.58)
  }else{cue('口袋已满　·　电池留在这里。',2.4);return true}
  item.node.visible=false;this.claimed|=1<<i;fx.play('lock',.22,.562);
  this.refresh();a.checkpoint();return true
 }
 refresh(){
  this.box.visible=!this.spares&&this.charge<this.capacity*.173&&this.wax<15;

  if(this.wax>0&&this.wax>=15)this.cleared=true;
  this.render()
 }
 ignite(){
  if(!this.box.visible)return;
  this.wax=this.fresh;this.cleared=true;this.strike=.5;this.lit=true;this.wanted=true;
  this.switch(true,false);this.box.visible=false;
  this.matchSound();this.render();this.a.checkpoint();
  cue('一根蜡烛　·　火柴放进了口袋。',2.8)
 }
 matchSound(){fx.at('hiss',this.a.cam.position.clone(),.3,{radius:1.46,sec:.421,open:7664});fx.play('page',-.41,.379)}
 toggle(){
  if(this.lit||this.a.lamp)this.switch(false);
  else this.switch(true);
  this.a.checkpoint()
 }
 switch(on,sound=true){
  const a=this.a;
  this.wanted=on;
  const candle=on&&this.wax>0&&(!this.charge||this.lit||this.cleared&&this.charge<.173*this.capacity);
  this.lit=!!candle;a.lamp=on&&!candle&&this.charge>0;
  if(sound){
   if(candle){this.matchSound();this.strike=.45}
   else fx.play('switch',.4);
   if(on&&!a.lamp&&!this.lit&&!a.passage)cue('灯丝没有亮。入口桌上有蜡烛和火柴。',3.87)
  }
  a.glass.visible=a.lamp;a.ghostText.visible=!a.lamp&&a.lap>=3;this.render()
 }
 render(){
  const a=this.a,lit=this.lit,charge=Math.ceil(this.charge/this.capacity*100);
  const txt=lit?'烛火 '+Math.ceil(this.wax)+'s':(this.charge>0?'电量 '+charge+'%':this.wax>0?'余蜡 '+Math.ceil(this.wax)+'s':'电量耗尽');
  const line=$('fieldCharge');
  if(line.textContent!==txt)line.textContent=txt;
  line.classList.toggle('dying',!lit&&charge<=20||lit&&this.wax<16);
  const more=this.spares?'备用 ×'+this.spares:'';
  if($('spareCells').textContent!==more)put('spareCells',more);
  const tool=$('torch'),on=a.lamp||lit;
  tool.classList.toggle('active',on);
  const tag=tool.querySelector('span'),next=lit?'烛火':a.lamp?'手电开':this.wax&&!this.charge?'烛火灭':!charge?'无电':'手电关';
  if(tag.textContent!==next)tag.textContent=next
 }
 drain(dt){
  const a=this.a;
  if(!a.casebook.playing||a.passage||dialog||screenMode>=0||document.hidden||watching||a.casebook.lastWatcher||busy)return;
  if(a.lamp){
   this.charge=Math.max(0,this.charge-dt);
   if(!this.charge){
    if(this.spares){
     this.charge=this.capacity;this.spares--;this.switch(true,false);fx.play('lock',.27,.62);cue('用掉一组备用电池。',2.51)
    }else{
     this.switch(true,false);
     if(!this.lit)cue('手电熄灭。入口桌上有火柴和蜡烛。',4.5);
    }
    a.checkpoint()
   }
  }else if(this.lit){
   this.wax=Math.max(0,this.wax-dt);
   if(!this.wax){
    this.lit=false;this.switch(this.wanted,false);
    if(!a.lamp)cue('烛火熄灭。入口桌上还有蜡烛。',3.71);
    a.checkpoint()
   }
  }
  this.refresh()
 }
 step(t,dt,shadow){
  const a=this.a,held=a.passage&&(a.passage.stage==='dark'||a.passage.stage==='in'&&!a.passage.lit);
  const ratio=this.charge/this.capacity,k=1-smooth(ratio/.365);
  this.wait-=dt;
  if(this.wait<=0){
   this.wait=(.159+Math.random()*.618)*(1+5.4*(1-k));this.faint=k*k*(.52+.458*Math.random());
   this.hold=.086+.149*Math.random();
  }
  this.hold=Math.max(0,this.hold-dt);
  const flick=smooth(this.hold/.07)*this.faint*(pref.comfort?.14:1);
  const level=(.132+.868*smooth(ratio/.475))*(1-flick);
  const candle=this.lit&&!held;
  a.torchRig.visible=!held&&!candle;this.waxModel.body.visible=candle;
  a.glass.material.opacity=.46*level;
  // A close reflector stops down the torch aperture. Follow the sampled
  // surface with separate contraction and recovery rates; do not turn small
  // airborne particles or a single missing ray into an exposure pulse.
  const sample=a.reflector,range=sample?.sampleCount&&sample.length>.001?sample.length:5;
  const lightGate=.074+.926*Math.pow(clamp(range/2.833),1.412);
  this.iris=damp(this.iris??1,lightGate,lightGate<(this.iris??1)?17.71:6.32,dt);
  a.torch.intensity=a.lamp&&!held?59*level*this.iris*(1-shadow*.94)*(1-a.beaconBeforeDark*.79):0;
  a.dustRay.material.opacity=(1-shadow)*.23*level;
  a.wash.color.setHex(candle?0xff993f:0xffedc7);
  if(candle){
   const swing=clamp((a.heading-this.oldYaw)*5,-.39,.39);
   this.strike=Math.max(0,(this.strike||0)-dt);
   a.wash.position.set(.129,-.074,-.402);a.wash.distance=5.4;
   a.wash.intensity=this.waxModel.paint(dt,t,a.air.power,this.wax,this.strike*2,swing)*(pref.comfort?.94:1)
  }else{
   a.wash.position.set(-.12,.01,-.09);a.wash.distance=4.5;a.wash.intensity=held?0:a.lamp?.57*level:.088
  }
  this.oldYaw=a.heading;
  if(this.box.visible)this.alert.material.opacity=.5+.226*Math.cos(t*3.6);
  for(let i=0;i<a.lockers.length;i++){
   const f=a.lockers[i];
   if(!f.open&&f.amount===0)continue;
   f.amount=damp(f.amount,f.open?1:0,6.54,dt);
   if(!f.open&&f.amount<.002)f.amount=0;
   if(f.open&&f.amount>.974)f.amount=1;
   f.slot.position.z=f.base+.355*smooth(f.amount);
   f.slot.rotation.x=-.026*smooth(f.amount);
   f.slot.updateMatrixWorld(true);
   const sensor=this.drawers[i].t;sensor.hit.getWorldPosition(sensor.point);
   if(f.amount>.947&&this.pending===i){
    this.pending=null;
    if(!this.collect(i)&&!a.colony.list.includes('larvae'))cue('抽屉里只有灰尘。',1.91)
   }
  }
 }
}

;

// ---- draught ----
// All soft furnishings share one moving wind field. World-space collisions are
// projected in the window frame, so hinges and rearranged walls need no special cases.
function hangingVelvet(a,pane,w,h,sign){
 const nx=16,ny=24,pitch=.135,row=14,head=row*pitch-.41;
 const cloth=new T.PlaneGeometry(1,1,nx,ny),pos=cloth.attributes.position;
 const x0=sign*(w*.5+.091),r=rng(7613+a.swags.length*133);
 const rod=a.p.brass;
 if(sign===1){
  a.rod(pane,rod,[-w/2-.423,head+.041,.412],[w/2+.423,head+.041,.412],.019);
  for(let s of [-1,1]){
   a.ball(pane,a.p.gilt,s*(w/2+.421),head+.041,.412,.044,.036,.036,10);
   a.rod(pane,rod,[s*(w/2+.267),head+.04,.064],[s*(w/2+.267),head+.04,.41],.02)
  }
 }
 for(let i=0;i<=nx;i++){
  const u=i/nx-.5;
  const alter=.008*r();
  for(let j=0;j<=ny;j++){
   const k=i+j*(nx+1),y=head-pitch*j;
   const arc=y+.41,slack=1-Math.exp(-arc*arc*3.54);
   const flare=smooth((j-row-2)/7);
   const x=u*(.274+.436*slack+.042*flare)+sign*(.056-.182*smooth((arc-.05)/1.86)-.123*flare);
   const phi=u*TAU*4+.23*Math.sin(arc*4.78+i*.13)+sign*arc*.51;
   const z=.304+.106*slack+(.018+.034*slack)*Math.cos(phi)+flare*(.063+.016*Math.cos(8*x));
   pos.setXYZ(k,x,y+(j===ny?alter+.022*Math.sin(phi)*Math.sin(phi):0),z)
  }
  if(i%4===0)a.ring(pane,rod,x0+pos.getX(i),head+.025,pos.getZ(i),.043,.006,10).rotation.y=PI*.5
 }
 cloth.computeVertexNormals();
 const mesh=a.moving(a.mesh(pane,a.kit.fabric,cloth,x0,0,0,true));
 mesh.frustumCulled=false;
 pos.setUsage(T.DynamicDrawUsage);
 const initial=pos.array.slice(),pins=new Float32Array(pos.count);
 const weave=[],push=(i,j,strength)=>{
  if(pins[i]+pins[j]===0)return;
  const dx=pos.getX(i)-pos.getX(j),dy=pos.getY(i)-pos.getY(j),dz=pos.getZ(i)-pos.getZ(j);
  weave.push(3*i,3*j,Math.hypot(dx,dy,dz),strength*pins[i]/(pins[i]+pins[j]),strength*pins[j]/(pins[i]+pins[j]))
 };
 for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
  const k=i+j*(nx+1);
  pins[k]=Math.min(1,j*.78,Math.abs(j-row)*.74);
  if(i)push(k-1,k,.86);
  if(j)push(k-nx-1,k,.89);
  if(j&&i&&i%2===j%2)push(k-nx-2,k,.39);
  if(j&&i<nx&&i%2!==j%2)push(k-nx,k,.39);
  if(i>=2)push(k-2,k,.32);
  if(j>=2)push(k-2*(nx+1),k,.217)
 }
 for(let d of [-.015,0,.015]){
  const b=[];
  for(let i=0;i<=20;i++){
   const angle=-.61+4.31*i/20;
   b.push([x0+.055*sign+.181*Math.cos(angle),-.392+d-.022*Math.sin(angle),.272+.106*Math.sin(angle)])
  }
  a.path(pane,d?rod:a.p.gilt,b,.009,28,5)
 }
 const tassel=a.moving(a.group(pane,x0-sign*.079,-.414,.382));
 a.ball(tassel,rod,0,-.032,0,.025,.03,.025,9);
 for(let k of [-1,1]){
  a.path(tassel,rod,[[0,-.021,0],[.018*k,-.068,.003],[.039*k,-.138+.023*k,.016]],.006,6,4);
  a.cyl(tassel,rod,.016,.024,.04,.039*k,-.141+.023*k,.016,7);
  a.cyl(tassel,a.p.stain,.021,.04,.099,.039*k,-.207+.023*k,.016,12)
 }
 a.batch(tassel);
 const rules=new Float32Array(weave),old=initial.slice(),eye=V(),prev=V(),inv=new T.Matrix4(),phase=r()*5.93;
 let hasFrame=false,speed=0;
 function update(t,wind,impact,iterations=3){
  inv.copy(mesh.matrixWorld).invert();
  eye.copy(a.pos).applyMatrix4(inv);
  const step=hasFrame?Math.min(.122,eye.distanceTo(prev)):0;
  prev.copy(eye);hasFrame=true;
  const vv=pos.array;
  let k=0;
  const gust=wind*(1+.27*Math.sin(phase+1.47*t));
  const eddy=step*19+impact;
  for(let j=0;j<=ny;j++){
   const y=initial[k+1],q=clamp(Math.abs(j-row)*.16)*clamp(j*.138);
   const ph=t*3.39+y*3.4+phase;
   const g=(.69+.41*Math.sin(ph)+.286*Math.cos(phase+y*5.2-t*1.82));
   const baseX=-(.00086+.0019*gust)*sign+.00243*gust*Math.sin(ph);
   const baseZ=.00172+(.0035+.0034*g)*gust;
   for(let i=0;i<=nx;i++,k+=3){
    if(!pins[k/3])continue;
    const x=vv[k],y0=vv[k+1],z=vv[k+2];
    const w1=(1-.45*i*sign/nx+.21*sign)*q;
    const dx=eye.x-x,dz=eye.z-z;
    const near=Math.max(0,1-(dx*dx+dz*dz)*2.1)*eddy;
    const xForce=baseX*w1-.013*dx*near;
    const zForce=(baseZ+.00089*Math.sin(i*.278+ph))*w1-.023*dz*near;
    // Inertial integration followed by stretch, diagonal and bending projections.
    vv[k]=x+(x-old[k])*.935+.053*(initial[k]-x)+xForce;
    vv[k+1]=y0+(y0-old[k+1])*.907+.072*(initial[k+1]-y0)-.00154+zForce*q*.185;
    vv[k+2]=z+(z-old[k+2])*.937+.044*(initial[k+2]-z)+zForce;
    old[k]=x;old[k+1]=y0;old[k+2]=z;
   }
  }
  for(let it=0;it<iterations;it++){
   for(let s=0;s<rules.length;s+=5){
    const a=rules[s]|0,b=rules[s+1]|0;
    const dx=vv[b]-vv[a],dy=vv[b+1]-vv[a+1],dz=vv[b+2]-vv[a+2];
    const v=1-rules[s+2]/Math.sqrt(dx*dx+dy*dy+dz*dz+1e-10),m=rules[s+3]*v,n=rules[s+4]*v;
    vv[a]+=dx*m;vv[a+1]+=dy*m;vv[a+2]+=dz*m;
    vv[b]-=dx*n;vv[b+1]-=dy*n;vv[b+2]-=dz*n
   }
   const sill=-h*.5;
   for(let i=0;i<vv.length;i+=3){
    if(!pins[i/3])continue;
    // Preserve the order of the pleats in their own frame. Restrict the loose
    // hem around both the sill and the front edge of the adjacent curtain.
    const x=vv[i]=clamp(vv[i],-.535,.535),y=vv[i+1]=Math.max(-1.896,vv[i+1]);
    const low=.264+.128*(1-smooth((Math.abs(y-sill)-.105)/.193));
    const dx=eye.x-x;
    let high=Math.min(.845,1.828-Math.abs(x+x0));
    if(Math.abs(dx)<.246&&eye.z>0&&eye.z<1.213)high=Math.min(high,eye.z-Math.sqrt(.246*.246-dx*dx));
    const next=clamp(vv[i+2],low,Math.max(low,high));
    if(vv[i+2]!==next)old[i+2]=next;
    vv[i+2]=next
   }
  }
  speed+=.154*(vv[3*(ny*(nx+1)+10)+2]-.44-speed);
  tassel.rotation.z=-sign*speed*.75+Math.sin(t*5+phase)*wind*.033;
  tassel.rotation.x=-Math.max(0,.002+speed*1.34);
 }
 function flush(){pos.needsUpdate=true;cloth.computeVertexNormals();cloth.computeBoundingSphere()}
 a.swags.push([mesh,initial,sign,{update,flush,eye,pins,w,h,row,nx,ny,tassel}])
}

// Rolled carpet selvedges form a continuous surface. Each damaged section
// has mass and spring memory: only the part pressed underfoot flattens.
function layRunner(a,parent,len,z){
 const width=1.58,L=len-.066,rows=Math.ceil(L/.122),cols=24;
 const cloth=new T.PlaneGeometry(width,L,cols,rows);
 const rug=a.moving(a.mesh(parent,a.p.rug,cloth,0,.014,z,true));rug.rotation.x=-PI/2;
 const pos=cloth.attributes.position,rest=pos.array.slice(),sel=[];
 const eye=V();pos.setUsage(T.DynamicDrawUsage);
 const folds=(len>10?
 [[-1,3.02,.29,.29],[1,6.472,.36,.47],[-1,9.58,.25,.53],[1,12.01,.31,.69],[-1,15.58,.298,.77],[1,17.37,.25,.41]]:
 [[-1,2.83,.36,.53],[1,5.741,.38,.42],[-1,7.53,.29,.397]]).map(([s,at,wid,band])=>({s,at,wid,band,level:.91,v:0}));
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i),u=L*.5-y;
  const inset=.5*width-Math.abs(x);
  if(inset>.4)continue;
  const l=folds.find(f=>Math.sign(x)===f.s&&Math.abs(u-f.at)<f.band);
  if(l&&inset<l.wid){
   const curve=1+2.12*smooth(1-Math.abs(u-l.at)/l.band);
   sel.push({x,y,i,u,l,curve,inset})
  }
 }
 // Loose broken warp ends track the moving outer edge.
 const r=rng(1486),loops=sel.filter(v=>v.inset<.001),thread=[];
 for(const knot of loops)for(let i=0;i<12;i++)thread.push({k:knot,z:r()*.061-.027,dx:.01+r()*.052,y:(r()-.5)*.013});
 const fibers=new T.BufferGeometry(),arr=new Float32Array(thread.length*6);
 const cursor=new T.BufferAttribute(arr,3).setUsage(T.DynamicDrawUsage);
 fibers.setAttribute('position',cursor);
 const lint=new T.LineSegments(fibers,new T.LineBasicMaterial({color:0xc78758,opacity:.43,depthWrite:false,transparent:true}));
 lint.frustumCulled=false;rug.add(lint);
 function step(dt,t,wind){
  eye.copy(a.pos);rug.worldToLocal(eye);
  for(const f of folds){
   const impact=1-smooth((Math.hypot(f.s*(.76-f.wid*.27)-eye.x,L*.5-f.at-eye.y)-.083)/(.318+f.band*.47));
   const target=(1-.974*impact)*(.895+.049*Math.sin(t*1.68+f.at)+.043*wind)*(a.drowned?.visible?.34:1);
   f.v+=(target-f.level)*(impact>.38?379:76)*dt;
   f.v*=Math.exp(-dt*12.26);f.level=clamp(f.level+f.v*dt,0,1.04);
  }
  for(const {x,y,i,u,l,curve,inset}of sel){
   let phi=curve*l.level*smooth(1-Math.abs(u-l.at)/(l.band+.001));
   const arc=(l.wid-inset)/l.wid,rad=phi*arc;
   const off=phi<.001?0:l.wid*(arc-Math.sin(rad)/phi);
   const ht=phi<.001?0:l.wid*(1-Math.cos(rad))/phi;
   pos.setXYZ(i,x-l.s*off,y,ht*.729);
  }
  let n=0;
  for(const item of thread){
   const {k,z,dx,y}=item,idx=k.i,xx=pos.getX(idx),zz=pos.getY(idx),h=pos.getZ(idx),factor=h/.118;
   cursor.setXYZ(n++,xx,zz+z,h);
   cursor.setXYZ(n++,xx+k.l.s*dx*(1-factor*1.27),zz+z+y,Math.max(-.008,h+dx*Math.sin(factor*2)+.009*Math.sin(t*2.1+zz*7)*factor))
  }
  cursor.needsUpdate=true;pos.needsUpdate=true;cloth.computeVertexNormals();cloth.computeBoundingSphere()
 }
 a.runners.push({step,rug,folds});
}
// Tear a narrow flap from the existing print, line up the print's UVs and
// expose damp plaster behind it. Neighbouring folds limit the rate of curl.
function unglue(a,parent,w,center,top,width,height,seed){
 const r=rng(seed),nx=7,ny=25;
 const obj=a.moving(a.group(parent,center,top,.007));
 const sheet=new T.PlaneGeometry(1,1,nx,ny),pos=sheet.attributes.position,uv=sheet.attributes.uv;
 const xy=[];
 for(let j=0;j<=ny;j++){
  const v=j/ny;
  let tear=(r()-.5)*.039*v,shift=v*.058*Math.sin(v*5+seed);
  for(let i=0;i<=nx;i++){
   const n=j*(nx+1)+i,t=i/nx,y=v*height-(.021+.098*r()+.094*t)*smooth((v-.745)/.255);
   const x=shift+(t-.5)*width*(1-.622*v*v*v)+tear;
   uv.setXY(n,.5+(x+center)/(w+.002),.5+(top-y-2.28)/2.71);
   pos.setXYZ(n,x,-y,0);xy.push([x,y,v])
  }
 }
 sheet.computeVertexNormals();
 const patch=sheet.clone();
 const gum=a.mat('silt',()=>{
  const file=paint(256,512,(c,w,h)=>{
   gradient(c,w,h,['#2e261c','#847a65','#ac9971','#685635']);
   const rr=rng(1437);
   for(let i=0;i<99;i++){
    const x=w*rr(),y=h*rr();c.fillStyle=i%2?'#19130d33':'#ead6a942';
    c.fillRect(x,y,1+rr()*6,rr()*h*.241);
   }
   grain(c,w,h,91,145)
  });
  return new T.MeshStandardMaterial({map:file,bumpMap:file,bumpScale:.019,roughness:.96})
 });
 let coords=patch.attributes.uv;
 for(let i=0;i<coords.count;i++)coords.setXY(i,(i%(nx+1))/nx,1-Math.floor(i/(nx+1))/ny);
 a.mesh(obj,gum,patch);
 const side=a.mat('paper-edge',()=>{const m=a.p.paper.clone();m.side=T.DoubleSide;return m});
 const strip=a.mesh(obj,side,sheet,0,0,.004,true);pos.setUsage(T.DynamicDrawUsage);
 const flap=new Float32Array(ny+1),velocity=new Float32Array(ny+1);
 const phase=TAU*r(),scale=.41+r()*.62;
 for(let j=0;j<=ny;j++)flap[j]=Math.pow(j/ny,1.92)*.88;
 const bits=new T.BufferGeometry(),dust=new Float32Array((ny+1)*12);
 const f=new T.BufferAttribute(dust,3).setUsage(T.DynamicDrawUsage);bits.setAttribute('position',f);
 const threads=new T.LineSegments(bits,new T.LineBasicMaterial({color:0xcaae7d,transparent:true,opacity:.482,depthWrite:false}));threads.frustumCulled=false;strip.add(threads);
 const p=V();
 function update(dt,t,wind){
  p.copy(a.pos);obj.worldToLocal(p);
  let wake=clamp(1-Math.hypot(p.x,p.z)/1.58)*a.look;
  for(let j=1;j<=ny;j++){
   const v=j/ny;
   const gust=.64*Math.sin(t*3.64+phase-3.21*v)+.348*Math.sin(t*5.22+v*4.03+phase);
   const equilibrium=.12*v+(.858*scale+.314*gust)*v*v+v*(wind+.786*wake)*(.36+.265*gust);
   velocity[j]+=dt*(63*(equilibrium-flap[j])+127*(flap[j-1]+flap[Math.min(j+1,ny)]-2*flap[j]));
   velocity[j]*=Math.exp(-dt*6.482);
  }
  let py=0,pz=.003,idx=0;
  for(let j=0;j<=ny;j++){
   flap[j]=clamp(flap[j]+velocity[j]*dt,0,1.947);
   const v=j/ny,s=Math.sin(flap[j]),c=Math.cos(flap[j]);
   const len=j?height/ny:0;
   py-=len*c;pz+=len*s;
   for(let i=0;i<=nx;i++){
    const k=j*(nx+1)+i,[x,y]=xy[k];
    const dz=y-v*height,taper=v*(i/nx-.5)*.021*Math.sin(phase+t*3+v*3);
    const z=Math.max(.001,pz+s*dz+taper);
    pos.setXYZ(k,x+taper*.29,py-c*dz,z);
    if(i===0||i===nx){
     f.setXYZ(idx++,pos.getX(k),pos.getY(k),z+.001);
     f.setXYZ(idx++,x+(i?1:-1)*.004,py-c*dz-.009-.007*Math.sin(k),z+.003)
    }
   }
  }
  pos.needsUpdate=true;f.needsUpdate=true;sheet.computeVertexNormals();sheet.computeBoundingSphere()
 }
 a.peels.push({update,obj,strip,flap})
}
function airMovement(a){
 let time=0,residue=0,last=-1;
 const loc=V();
 const air={power:.55,front:0,flow:0,thrust:0,steps:0,awake:0};
 function pass(dt,t,bump){
  const weather=a.garden.shock||0,force=clamp(a.draft||0);
  air.front=damp(air.front,weather,19,dt);
  air.flow=.5+.5*Math.sin(t*1.18-.47*Math.cos(t*.34));
  const wind=.114+(.46+.331*Math.sin(t*.57)**2)*air.flow+1.18*air.front+.918*bump+force*(1.61+.647*Math.sin(t*2.37));
  air.power=damp(air.power,wind,5.6,dt);air.thrust=bump;
  air.steps++;
  for(let i=0;i<a.swags.length;i++){
   const [mesh,,,drape]=a.swags[i];
   loc.setFromMatrixPosition(mesh.matrixWorld);
   const r=(loc.x-a.pos.x)**2+(loc.z-a.pos.z)**2;
   if(r<23||((air.steps+(i>>1))%(r<84?2:5))===0||air.start){
    drape.update(t,air.power*(.778+.19*Math.sin(.511*t+i*.991)),bump,r<18?3:1);
    drape.dirty=true
   }
  }
  for(let j=0;j<a.peels.length;j++){
   const p=a.peels[j];
   if(!air.start&&loc.setFromMatrixPosition(p.obj.matrixWorld).distanceToSquared(a.cam.position)>18&&(air.steps+j)%3!==0)continue;
   p.update(dt,t,air.power)
  }
  if(air.steps%2===0||air.start)for(const r of a.runners)r.step(dt*2,t,air.power);
  a.cot?.step(dt,t,air.power);air.start=false
 }
 air.advance=(dt,bump)=>{
  if(last!==a.cycle){
   last=a.cycle;a.scene.updateMatrixWorld(true);residue=.021;air.start=true
  }
  residue=Math.min(.046,residue+dt);
  if(residue<.02)return;
  const start=performance.now();
  while(residue>=.02){residue-=.02;time+=.02;pass(.02,time,bump)}
  for(let [, , ,sheet]of a.swags)if(sheet.dirty){sheet.flush();sheet.dirty=false}
  air.cost=performance.now()-start;
 };
 return air
}

;

// ---- house ----
// L-shaped gallery, two perpendicular 3.9 m corridors, hand-made procedural finishes.
function houseSurfaces(g){
 const r=rng(86546);
 const medallion=(c,x,y,size,count,color,line=1)=>{
  c.save();c.translate(x,y);c.scale(size,size);c.strokeStyle=color;c.lineWidth=line/size;
  for(let j=0;j<count;j++){
   c.rotate(TAU/count);c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-.08,-.22,-.4,-.65,0,-1);c.bezierCurveTo(.4,-.65,.08,-.22,0,0);c.stroke()
  }c.restore()
 };
 const oak=paint(512,512,(c,w,h)=>{
  gradient(c,w,h,['#754b33','#8f5634','#5b3621','#75442c']);
  for(let j=0;j<1900;j++){let y=r()*h;c.lineWidth=.45+2*r();c.beginPath();c.moveTo(0,y);c.bezierCurveTo(105,y+6*Math.sin(y*.14),225,y+9*Math.cos(y*.21),512,y);c.strokeStyle=j%4?'rgba(28,12,2,.09)':'rgba(250,179,111,.16)';c.stroke()}
  for(let j=0;j<18;j++){let y=r()*h;c.strokeStyle='#2d0f0380';c.beginPath();c.ellipse(w*r(),y,31*r(),3*r(),0,0,TAU);c.stroke()}grain(c,w,h,19)
 });
 const floor=paint(1024,1024,(c,w,h)=>{
  c.fillStyle='#2c1813';c.fillRect(0,0,w,h);c.save();c.translate(512,512);c.rotate(PI/4);
  for(let i=-25;i<25;i++)for(let k=-4;k<=4;k++)for(let a=0;a<2;a++){
   c.save();c.translate(i*45+k*360,i*45-k*360);
   if(a){c.translate(180,45);c.rotate(-PI/2)}
   c.drawImage(oak.image,.8,.8,178.5,43.5);
   c.fillStyle='rgba(12,4,0,'+(r()*.62)+')';c.fillRect(0,0,180,45);
   c.strokeStyle='#d9ae7e6a';c.strokeRect(1,1,178,43);c.restore()
  }c.restore();grain(c,w,h,13)
 });
 const wall=paint(768,1024,(c,w,h)=>{
  gradient(c,w,h,['#443f28','#6e714b','#85815d','#65603f','#383022']);
  for(let i=0;i<=6;i++)for(let j=-1;j<9;j++){
   const x=i*128,y=j*128+(i%2)*64;medallion(c,x,y,60,4,'#302f1ed9',3);medallion(c,x,y,45,8,'#bcb68e99',2);
   medallion(c,x,y,27,6,'#282d1ac0',2);c.strokeStyle='#393819a0';c.lineWidth=2;c.strokeRect(x-5,y-5,10,10)
  }
  for(let i=0;i<124;i++){const x=r()*w,y=r()**2*h,wh=20+r()*136,g=c.createRadialGradient(x,y,1,x,y,wh);g.addColorStop(0,'#24150240');g.addColorStop(1,'#1a190000');c.fillStyle=g;c.fillRect(x-wh,y-wh,wh*2,wh*2)}
  for(let j=0;j<130;j++){let x=r()*w;c.fillStyle='#241e0d35';c.fillRect(x,0,1+r()*5,h*r()**3)}grain(c,w,h,36)
 });
 const ceiling=paint(512,512,(c,w,h)=>{
  c.fillStyle='#b8aa8d';c.fillRect(0,0,w,h);
  for(let n=0;n<12;n++){let x=r()*w,y=r()*h;for(let j=0;j<64;j++){c.strokeStyle='#3a291c66';c.lineWidth=r()*1.5;c.beginPath();c.moveTo(x,y);x+=r()*8-3;y+=r()*13-5;c.lineTo(x,y);c.stroke()}}
  grain(c,w,h,30)
 });
 const carpet=paint(512,1536,(c,w,h)=>{
  c.fillStyle='#642223';c.fillRect(0,0,w,h);
  for(const [i,col] of [[3,'#be8e56'],[7,'#4d2422'],[10,'#c8a771'],[15,'#302a27'],[42,'#ceaf73'],[47,'#403732'],[52,'#bb8b63'],[55,'#852829']]){
   c.fillStyle=col;c.fillRect(i,0,w-2*i,h)
  }
  for(let i=0;i<48;i++)for(const x of [28,484])medallion(c,x,32*i+16,14,6,'#d3a473',1.6);
  for(let j=0;j<=4;j++){const y=j*384;
   medallion(c,256,y,182,8,'#3b2621',9);medallion(c,256,y,174,16,'#ac7d4d',2);medallion(c,256,y,102,12,'#debd81',4);medallion(c,256,y,53,6,'#312e24',13);
   for(const x of [98,414])for(let k=0;k<4;k++)medallion(c,x,y+96*k+41,38,8,'#bd9155',2)
  }
  for(let j=0;j<h;j+=3){c.fillStyle='#25091048';c.fillRect(0,j,w,1.25)}grain(c,w,h,46)
 });
 const finish=(color,map,roughness,bumpScale=0,metalness=0)=>new T.MeshStandardMaterial({color,map,roughness,metalness,...(bumpScale?{bumpMap:map,bumpScale}:{})});
 return {
  wood:finish(0xd8b48a,oak,.43,.023),stain:finish(0x997057,oak,.54,.019),ink:finish(0x574236,oak,.59,.018),
  paper:finish(0xeee7cd,wall,.94,.006),roof:finish(0xe6e4da,ceiling,.93),
  brass:g.kit.mat('antique',0xe0b875,.62,.63),gilt:g.kit.mat('bright',0xffd697,.498,.54),iron:g.kit.mat('burnt',0x53494b,.72,.63),
  mat:g.solid(0x2c1818,.86),linen:g.solid(0xb7ae92,.98),
  rug:finish(0xf6dbc3,repeat(carpet,1,3),.91,.029),boards:finish(0xf5eae0,repeat(floor,1,4),.26,.043),
  label:g.basic(0xffd99b),opal:g.basic(0xffd798),soft:g.basic(0xe19b54),
  hot:new T.MeshStandardMaterial({emissive:0xffba58,emissiveIntensity:1.9,color:0xd8873e,roughness:.84})
 }
}
class MansionArchitecture extends Space{
 constructor(){
  super(64,76);
  this.scene.background=new T.Color(0x03090e);this.scene.fog=new T.FogExp2(0x10242f,.064);
  this.kit=workshop(this);this.env=softBoxes(true);this.scene.environment=this.env;this.scene.environmentIntensity=.26;this.p=houseSurfaces(this);this.rand=rng(367);this.shell=this.group();this.decor=this.group();
  this.scene.add(new T.HemisphereLight(0xbaccdf,0x9b6759,.44));
  this.noon=this.set(new T.PointLight(0x7bc7fd,19,9,1.7),null,-.36,2.25,-7.35);
  this.beacon=this.set(new T.PointLight(0xffa462,6.8,7,1.56),null,.2,2.45,4.45);
  this.wallLamp=this.set(new T.PointLight(0xffa550,5.7,6,1.48),null,7.66,2.04,-6.5);
  this.panels=[];this.guides=[];this.bulbs=[];this.swags=[];this.doors=[];this.windows=[];this.bobs=[];
  this.lockers=[];this.peels=[];this.runners=[];this.p.rug.side=T.DoubleSide;this.makeHall();this.props();this.makeTorch();
  for(const pane of this.panels){this.moving(pane);this.batch(pane)}
  this.moving(this.east);this.batch(this.east);this.batch(this.shell);this.batch(this.decor);this.scene.updateMatrixWorld()
 }
 roomPlane(p,w,len,z){
  const s=this.p;
  const deck=this.face(p,s.boards,w,len,0,0,z);deck.rotation.x=-PI/2;
  if(p===this.shell)this.planks=this.moving(deck);
  this.face(p,s.roof,w,len,0,3.63,z).rotation.x=PI/2;
  layRunner(this,p,len,z);
  for(let i of [-1,1]){
   this.box(p,s.ink,.13,.11,len,i*(w/2-.32),3.57,z);
   this.box(p,s.brass,.022,.027,len,i*(w/2-.43),3.61,z)
  }
 }
 makeHall(){
  const p=this.p,base=this.shell;
  this.roomPlane(base,3.9,18.9,.55);
  this.east=this.group(base,1.95,0,-6.95,-PI/2);
  this.roomPlane(this.east,3.9,9.6,-4.8);
  this.face(base,p.rug,1.57,1.28,1.36,.016,-6.95,-PI/2).rotation.order='YXZ';
  const corner=base.children.at(-1);corner.rotation.x=-PI/2;this.elbowRug=this.moving(corner);
  const features=[['panel','window'],['door','desk'],['phone','panel'],['portrait','window'],['clock','film']];
  for(let i=0;i<5;i++)for(let k=0;k<2;k++)this.wall(base,3,features[i][k],k?1.95:-1.95,8.5-3*i,k?-PI/2:PI/2);
  this.wall(base,3.9,'start',0,10,PI);this.wall(base,3.9,'window',-1.95,-6.95,PI/2);this.wall(base,3.9,'arched',0,-8.9,0);
  for(let i=0;i<3;i++)for(let k=0;k<2;k++)this.wall(this.east,3.2,[['painting','bench'],['secret','safe'],['lamp','radio']][i][k],k?1.95:-1.95,-1.6-i*3.2,k?-PI/2:PI/2);
  this.wall(this.east,3.9,'exit',0,-9.6,0);
  for(const z of [7.1,1.1,-4.96])this.column(base,0,z);
  this.column(this.east,0,-3.2);this.column(this.east,0,-6.4);
  for(const z of [4.9,-1.6,-6.95])this.chandelier(base,0,z);
  this.chandelier(this.east,0,-4.88);
  for(let i=0;i<4;i++)this.bobs.push(this.dust(this.scene,84,[3.6,3.4,5],0xf8dfb6,.016,.52,false));
  [[0,6],[0,-2],[0,-7],[6,-7]].forEach(([x,z],i)=>this.bobs[i].position.set(x,1.8,z));
 }
 wall(parent,w,f,x,z,ry){
  const m=this.group(parent,x,0,z,ry),p=this.p;
  this[f+'Bay']=m;
  m.userData.room=f;m.userData.width=w;this.panels.push(m);
  const wx=w/2;
  if(['secret','exit','start'].includes(f)){
   for(const side of [-1,1]){
    const k=(w-1.441)*.5,x=side*(w-k)/2;
    this.face(m,p.paper,k+.003,2.77,x,2.28,0);
    this.box(m,p.ink,k,.99,.128,x,.495,.04);
    for(const [y,h,d,m0] of [[.12,.166,.146,p.stain],[.91,.13,.17,p.wood],[1.01,.041,.185,p.brass]])this.box(m,m0,k,h,d,x,y,d*.45);
    for(const u of [-.218,.218]){
     this.box(m,p.stain,.392,.633,.088,x+u,.51,.122);
     this.box(m,p.wood,.313,.543,.066,x+u,.51,.144)
    }
   }
   this.box(m,p.paper,w,1.088,.194,0,3.093,.004);
   this.box(m,p.ink,w,.17,.16,0,3.55,.079);
   this.box(m,p.brass,w,.028,.182,0,3.46,.087)
  }else{
  this.face(m,p.paper,w+.002,2.71,0,2.28,0);
  this.box(m,p.ink,w,.99,.065,0,.495,.026);
  for(let k=0;k<5;k++){
   let wid=w/5,u=wid*(k-2);
   this.box(m,p.stain,wid-.062,.713,.04,u,.455,.085);
   this.box(m,p.wood,wid-.13,.621,.02,u,.462,.105);
   this.box(m,p.stain,wid-.16,.586,.028,u,.459,.121)
  }
  for(let [h,d,y,c]of [[.13,.18,.065,p.ink],[.035,.16,.16,p.stain],[.15,.13,.93,p.wood],[.032,.18,.985,p.brass],[.07,.207,1.038,p.wood],[.16,.12,3.52,p.stain],[.08,.24,3.59,p.wood],[.042,.17,3.43,p.brass],[.035,.13,3.38,p.ink]])this.box(m,c,w,h,d,0,y,d*.45);
  }
  if(f==='panel'&&this.panels.length!==6){
   unglue(this,m,w,-.916,3.225,.309,.921,1315+this.panels.length);
   unglue(this,m,w,-.705,2.533,.091,.534,838+this.panels.length);
   unglue(this,m,w,1.013,1.93,.226,.605,1083+this.panels.length)
  }else if(f==='desk'||f==='safe'||f==='radio'||f==='bench'||f==='door'||f==='lamp'||f==='portrait'){
   const left=['lamp','door','bench','radio'].includes(f);
   unglue(this,m,w,(left?-1:1)*(w*.5-.292),f==='radio'?2.33:3.263,.333,f==='desk'?.53:.812,4159+this.panels.length)
  }
  if(['start','door','secret','exit'].includes(f))this.door(m,f);
  else if(f==='arched'||f==='window')this.window(m,f==='arched');
  else if(f==='panel'&&this.panels.length!==6||f==='lamp'||f==='bench')this.sconce(m,0,2.32);
  if(f==='phone'||f==='clock'||f==='secret')for(const i of [-1,1])this.sconce(m,i*(wx-.31),2.34);
 }
 pillar(m,x){
  const p=this.p;this.box(m,p.ink,.218,3.62,.3,x,1.81,0);
  for(let [h,w,y,c]of [[.37,.3,.185,p.stain],[.095,.337,.4,p.wood],[.036,.32,.48,p.brass],[.09,.29,2.72,p.brass],[.1,.32,2.82,p.wood],[.3,.34,3.45,p.stain]])this.box(m,c,w,h,w*1.1,x,y,0);
  for(let i of [-1,1])for(const v of [-1,0,1])this.cyl(m,p.wood,.017,.017,2.23,x+.058*v,1.59,.15*i,8);
 }
 column(p,x,z){
  const g=this.group(p,x,0,z),c=this.p.stain;
  for(const i of [-1,1])this.pillar(g,i*1.74);
  this.box(g,c,3.9,.21,.32,0,3.5,0);
  for(const side of [-1,1]){
   const q=[];for(let j=0;j<=16;j++){let t=PI*j/16;q.push([1.72*Math.cos(t),2.81+.61*Math.sin(t),side*.105])}
   this.path(g,c,q,.096,24);this.path(g,this.p.brass,q.map(([x,y,z])=>[x,y-.096,z]),.016,24)
  }
 }
 chandelier(p,x,z){
  const a=this.group(p,x,3.59,z),m=this.p;
  this.cyl(a,m.stain,.35,.32,.069,0,-.023,0,26);
  this.cyl(a,m.brass,.162,.113,.098,0,-.092,0);this.cyl(a,m.iron,.011,.011,.4,0,-.307,0);
  const b=this.moving(this.group(a,0,-.25,0));b.userData.baseDrop=-.25;this.bulbs.push(b);
  this.cyl(b,m.brass,.057,.22,.1,0,-.254,0,10);
  const lamp=m.hot.clone();b.userData.lens=lamp;
  this.ball(b,lamp,0,-.407,0,.198,.187,.198,16);
  for(let i=0;i<6;i++){const arm=this.group(b,0,0,0,TAU*i/6);this.path(arm,m.iron,[[.18,-.313,0],[.208,-.41,0],[.094,-.56,0],[0,-.604,0]],.012,9)}
  this.ball(b,m.brass,0,-.598,0,.053,.079,.053);b.userData.bloom=this.glow(b,0xff9b3e,0,-.39,0,2,2,.51);this.batch(b)
 }
 sconce(p,x,y){
  const a=this.group(p,x,y,.04),c=this.p;
  this.ball(a,c.brass,0,0,.065,.08,.18,.05);this.rod(a,c.brass,[0,-.068,.07],[0,0,.21],.018);
  this.cyl(a,c.hot,.069,.138,.195,0,.09,.221,12);
  this.cyl(a,c.brass,.142,.14,.019,0,0,.22,14);this.glow(a,0xffb267,0,.07,.306,1.08,1.42,.41);
  this.wallGlow(a,0,.02,-.023,.95,1.73,0xffac52,.46)
 }
 wallGlow(p,x,y,z,w,h,c,a){
  return this.face(p,this.mat('lamp'+c+a,()=>new T.MeshBasicMaterial({color:c,transparent:true,map:this.soft,opacity:a,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})),w,h,x,y,z)
 }
 surround(p,w,h,x,y,z,b=.082,wood=false){
  const g=this.group(p,x,y,z),m=this.p;
  for(const [i,c,t]of [[.02,wood?m.wood:m.brass,.065],[.55,wood?m.ink:m.stain,.046],[.9,wood?m.stain:m.gilt,.027]]){
   for(const sign of [-1,1]){
    const s=i===.02?1:.26;
    this.box(g,c,b*s,h+2*b*(1+i),t,(w/2+b*(.5+i))*sign,0,i*.06);
    this.box(g,c,w+2*b*(1+i),b*s,t,0,(h/2+b*(.5+i))*sign,i*.06)
   }
  }return g
 }
 door(m,key){
  const p=this.p,g=this.group(m,0,0,.181),h=2.55,w=1.42;
  if(key==='door')this.box(g,p.ink,w+.15,h+.08,.04,0,h/2,.025);
  else for(const side of [-1,1])this.box(g,p.ink,.091,h+.08,.36,side*.762,h/2,-.092);
  this.surround(g,w,h,0,h/2,.074,.122,true);
  this.box(g,p.wood,w+.56,.14,.31,0,h+.25,.032);this.box(g,p.brass,w+.52,.03,.25,0,h+.16,.08);
  const leaf=this.moving(this.group(g,-w/2,0,.085)),b=this.group(leaf,w/2,0,0);
  this.box(b,p.stain,w-.016,h,.07,0,h/2,0);
  for(const x of [-.31,.31])for(const [y,hc]of [[.48,.7],[1.41,.72],[2.15,.42]]){
   this.box(b,p.ink,.524,hc,.03,x,y,.04);this.box(b,p.wood,.47,hc-.057,.042,x,y,.05);this.box(b,scarredWood(this,x,y>1),.42,hc-.122,.029,x,y,.07)
  }
  this.box(b,p.brass,.096,.32,.03,.55,1.03,.094);this.ball(b,p.gilt,.55,1.07,.18,.065,.065,.088);
  this.box(b,p.iron,.38,.09,.034,0,.944,.083);
  this.box(b,p.brass,.49,.226,.08,0,1.8,.098);
  this.label(b,0,1.8,.144,.448,.189,({exit:'出  口',door:'1 3',start:'值 班 室',secret:'1 4'})[key],'#f0d19b','#271d18');
  this.ring(b,p.brass,0,1.521,.105,.038,.007,12);
  if(key==='start'){
    this.entranceDoor=leaf;
    // The returning player sees the back of the very same hinged leaf.
    const back=this.group(b,0,0,-.024,PI);
    for(let x of [-.305,.305])for(let [y,h]of [[.493,.746],[1.664,1.36]]){
     this.box(back,p.ink,.547,h,.056,x,y,.039,.015);
     this.box(back,p.wood,.487,h-.054,.073,x,y,.046,.011);
     this.box(back,p.stain,.434,h-.123,.069,x,y,.062,.016);
     for(let k of [-1,1])this.box(back,p.brass,.008,h-.112,.005,x+k*.221,y,.093)
    }
    this.box(back,p.brass,.082,.292,.036,-.558,1.108,.11);
    this.ball(back,p.gilt,-.558,1.127,.197,.059,.061,.084);
    this.cyl(back,p.ink,.079,.078,.037,0,1.544,.091,24).rotation.x=PI/2;
    this.ring(back,p.gilt,0,1.533,.124,.068,.011);
    this.ring(back,p.brass,0,1.446,.136,.089,.014);
    this.box(back,p.ink,.446,.11,.032,0,.91,.106);
    this.box(back,this.basic(0xf3c578),.38,.014,.012,0,.921,.125)
   }
   this.doors.push({key,leaf,knob:b});this.batch(leaf);
  this.ao(g,0,.012,.12,2.8,.95);
  if(key==='exit'){this.exitDoor=leaf;this.exitLight=new T.MeshBasicMaterial({color:0x000000,fog:false,toneMapped:false});this.exitPlane=this.face(g,this.exitLight,w,h-.03,0,1.27,.047);this.exitPlane.visible=false;this.moving(this.exitPlane)}
 }
 window(parent,arched){
  const a=this.group(parent,0,1.988,.037),m=this.p,w=arched?2.02:1.56,h=arched?2.54:1.778;
  const moonglass=this.mat('moon'+arched,()=>{
   const t=paint(512,640,(c,w,h)=>{
    const r=rng(1736);
    gradient(c,w,h,['#091326','#41647e','#99c3cd','#5589a4','#11263c']);
    for(let i=0;i<100;i++){
     const x=r()*w,y=r()*h*.64,z=r()*123;let g=c.createRadialGradient(x,y,0,x,y,z);
     g.addColorStop(0,'rgba(5,24,48,'+(r()*.8)+')');g.addColorStop(1,'rgba(7,42,55,0)');c.fillStyle=g;c.fillRect(x-z,y-z,2*z,2*z)
    }
    if(arched){
     let g=c.createRadialGradient(322,160,27,322,160,145);g.addColorStop(0,'#c1ffff93');g.addColorStop(1,'#54829b01');c.fillStyle=g;c.fillRect(0,0,w,390);
     c.fillStyle='#d7f7f6';c.beginPath();c.arc(322,160,34,0,TAU);c.fill()
    }
    c.fillStyle='#092233';c.beginPath();c.moveTo(0,414);for(let i=0;i<53;i++)c.lineTo(i*10,368-60*Math.cos(i*.15)-r()*31);c.lineTo(w,442);c.lineTo(0,442);c.fill();
    if(arched){c.fillStyle='#0b2434';c.fillRect(381,284,11,141);c.fillRect(376,290,22,8);c.fillStyle='#ffedbc';c.fillRect(381,275,11,13)}
    for(let i=0;i<124;i++){c.fillStyle=r()<.6?'#a2e4f566':'#ffe8b442';c.fillRect(r()*w,340+r()*55,1+r()*3,2)}
    for(let i=0;i<158;i++){c.fillStyle='#aae9ee3a';c.fillRect(315+(r()+r()-1)*145,453+175*r(),r()*34,1+2*r())}
    grain(c,w,h,24)
   });return new T.MeshBasicMaterial({map:t,color:arched?0xafd1da:0x7291a8})
  });
  a.userData.moon=this.moving(this.face(a,moonglass,w,h,0,0,.057));
  const streaks=this.mat('drops',()=>{
   let map=paint(256,512,(c,w,h)=>{const r=rng(1005);for(let i=0;i<173;i++){let x=r()*w,y=r()*h;c.fillStyle='#a8c9da58';c.fillRect(x,y,.9,r()*50);c.fillRect(x,y,1.6,3)}});
   repeat(map,1.2,1.2);return new T.MeshBasicMaterial({map,transparent:true,opacity:.42,depthWrite:false})
  });
  this.face(a,streaks,w,h,0,0,.078);this.rainTex=streaks.map;
  this.surround(a,w,h,0,0,.126,.082,true);
  this.box(a,m.ink,.055,h,.042,0,0,.172);
  for(let k of [-1,1]){this.box(a,m.stain,.031,h,.042,k*w*.27,0,.178);this.box(a,m.ink,w,.054,.05,0,.18*h*k,.17)}
  this.box(a,m.wood,w+.4,.105,.44,0,-h/2-.01,.144);
  if(arched){
   for(let j of [-1,1]){let pts=[];for(let i=0;i<=9;i++)pts.push([j*w/2*Math.cos(i*PI/18),.56+.72*Math.sin(i*PI/18),.21]);this.path(a,m.stain,pts,.065,18)}
  }
  for(const sign of [-1,1])hangingVelvet(this,a,w,h,sign);
  this.wallGlow(a,0,0,.251,w*1.88,2.78,0x5c9ac2,.17);
  this.windows.push(a)
 }
 cabinet(p,w=1.4,h=.82,dx=0){
  const m=this.p;
  for(const i of [-1,1])for(const j of [-1,1]){
   let x=dx+i*(w/2-.15),z=.38+j*.21;
   this.cyl(p,m.stain,.057,.044,.28,x,.15,z,12);
   this.ball(p,m.wood,x,.19,z,.077,.068,.077,9);
  }
  this.box(p,m.stain,w-.05,h-.26,.62,dx,.48,.37);
  for(let i=0;i<3;i++){
   const y=h-.145-i*.172;
   for(let j of [-1,1]){
    let x=dx+j*(w/4-.027);
    if(i===0&&j===-1){serviceDraw(this,p,w/2,x,y);continue}
    this.box(p,m.wood,w/2-.085,.15,.07,x,y,.698);
    this.box(p,m.stain,w/2-.142,.103,.04,x,y,.745);
    this.ball(p,m.gilt,x,y,.792,.031,.031,.028,10)
   }
  }
  this.box(p,m.wood,w,.09,.77,dx,h-.045,.382,.015);
  this.box(p,m.brass,w,.012,.769,dx,h-.075,.385);
  this.ao(p,dx,.017,.46,w*1.7,1.25,.81)
 }
 lamp(p,x,y,z){
  const m=this.p,g=this.group(p,x,y,z);
  this.cyl(g,m.brass,.1,.152,.04,0,.026,0,22);this.cyl(g,m.gilt,.022,.028,.45,0,.25,0);
  for(const y of [.08,.37,.52])this.ball(g,m.brass,0,y,0,.042,.075,.042);
  this.cyl(g,m.opal,.101,.204,.233,0,.495,0,26);
  for(let i=0;i<20;i++){let t=TAU*i/20;this.rod(g,m.soft,[.105*Math.sin(t),.606,.105*Math.cos(t)],[.205*Math.sin(t),.38,.205*Math.cos(t)],.003,4)}
  this.glow(g,0xffbc64,0,.49,.069,.91,1.16,.56)
 }
 rotary(p){
  const m=this.p;this.cabinet(p,1.46);
  const ph=this.group(p,0,.838,.47);
  this.ao(p,0,.828,.5,1,.55,.9);this.box(ph,m.iron,.474,.126,.34,0,.043,0,.039);
  const wheel=this.group(ph,0,.16,.044);wheel.rotation.x=-1.025;
  this.cyl(wheel,m.iron,.147,.195,.13,0,0,-.073,24).rotation.x=PI/2;
  this.ring(wheel,m.brass,0,0,0,.125,.016);this.ring(wheel,m.gilt,0,0,.005,.07,.006);
  for(let i=0;i<10;i++){const v=i*.519+.66;this.ring(wheel,m.brass,Math.sin(v)*.094,Math.cos(v)*.094,.014,.019,.004,9)}
  this.label(wheel,0,0,.022,.099,.061,' 14 ','#30261c','#d6c8a8');
  const receiver=this.moving(this.group(ph,0,.274,-.082));
  this.path(receiver,m.iron,[[-.235,-.02,0],[-.172,.027,0],[0,.043,0],[.172,.027,0],[.235,-.02,0]],.032,18,12);
  for(const x of [-1,1]){
   this.cyl(receiver,m.iron,.062,.088,.091,.207*x,-.024,0,24).rotation.z=x*.23;
   this.cyl(receiver,m.brass,.085,.063,.023,.219*x,-.069,0,24);
   this.cyl(ph,m.iron,.015,.023,.15,.132*x,.201,-.102,10)
  }
  let line=[];for(let i=0;i<210;i++){let u=i/209;line.push([-.211-.206*Math.sin(u*PI)+.022*Math.sin(u*126),.263-u*.214,.015+.043*Math.cos(u*126)-.104*u])}
  this.path(ph,m.iron,line,.006,233,5);this.phone=receiver;this.batch(receiver);
  for(let j=0;j<3;j++)this.box(p,j%2?0x322522:0x634333,.21,.039,.31,.475,.85+j*.044,.38).rotation.y=Math.sin(j)*.36;
  this.wallGlow(p,0,1.4,.19,1.93,2.4,0xb2733f,.28);
 }
 television(p){
  const m=this.p;this.cabinet(p,2.64);this.lamp(p,1.023,.82,.43);
  const tv=this.group(p,-.33,1.29,.417,.12);
  this.ao(p,-.35,.825,.403,1.94,.81,.84);
  this.box(tv,m.wood,1.45,.87,.59,0,0,0,.071);
  this.box(tv,m.iron,1.391,.794,.068,0,0,.286,.043);
  this.box(tv,0x0a1012,1.137,.696,.079,-.098,0,.312,.071);
  this.surround(tv,1.018,.573,-.098,0,.349,.023,false);
  Media.screen(this,tv,0,1.02,-.098,0,.368);
  for(let j=0;j<2;j++){
   this.ring(tv,m.brass,.56,.231-.176*j,.323,.077,.006,18);
   this.cyl(tv,m.iron,.071,.076,.052,.56,.231-.176*j,.345,16).rotation.x=PI/2;
   this.box(tv,m.gilt,.011,.061,.009,.56,.242-.176*j,.378).rotation.z=.35-j*.92
  }
  for(let i=0;i<9;i++)this.box(tv,m.brass,.149,.007,.018,.56,-.099-i*.021,.321);
  this.ball(tv,this.basic(0xe33d16),.606,-.319,.337,.013);
  for(let k of [-1,1]){
   this.rod(tv,m.iron,[0,.42,0],[k*.39,.807,.03],.009);
   this.box(tv,m.ink,.17,.054,.3,k*.488,-.44,0)
  }
  const paper=this.moving(this.group(p,.677,.842,.566,-.29));this.box(paper,0xdfce9a,.43,.018,.236);
  for(let k of [-1,1])this.rod(paper,0x705443,[k*.203,.012,-.111],[0,.012,.032],.002);
  this.cyl(paper,0x8c2019,.042,.043,.012,0,.021,.029);this.letter=paper;
  this.label(p,.674,.847,.712,.194,.06,'陆 闻  收','#352820','#f1dba9').rotation.x=-PI/2;
  this.wallGlow(p,1.002,1.396,.14,1.56,2.36,0xffb452,.5)
 }
 clockCase(p){
  const m=this.p,g=this.group(p,0,0,.36);
  this.box(g,m.stain,.59,2.29,.418,0,1.16,0,.03);
  this.box(g,m.ink,.661,.34,.52,0,.18,.03,.034);
  this.box(g,m.wood,.701,.069,.568,0,.362,.02,.009);
  this.box(g,m.ink,.46,1.06,.04,0,.984,.219);
  const rod=this.moving(this.group(g,0,1.465,.277));this.cyl(rod,m.brass,.013,.013,.71,0,-.35,0);
  this.cyl(rod,m.brass,.112,.112,.049,0,-.704,0,24).rotation.x=PI/2;
  this.pendulum=rod;
  for(const side of [-1,1]){
   this.cyl(g,m.wood,.047,.047,1.16,.265*side,.97,.22);
   for(const y of [.479,1.44])this.cyl(g,m.brass,.053,.053,.064,.265*side,y,.22)
  }
  this.box(g,m.wood,.78,.79,.56,0,1.952,.034,.043);
  this.box(g,m.brass,.81,.024,.577,0,2.331,.035);
  this.ball(g,m.stain,0,2.32,0,.346,.196,.211);
  this.ball(g,m.brass,0,2.533,0,.052,.098,.052);
  this.ring(g,m.gilt,0,1.943,.329,.334,.031,36);
  const dial=paint(512,512,(c,w,h)=>{
   c.translate(256,256);c.fillStyle='#cfbb93';c.beginPath();c.arc(0,0,249,0,TAU);c.fill();
   for(let i=0;i<60;i++){c.rotate(TAU/60);c.fillStyle='#4d3621';c.fillRect(-2,-235,4,(i+1)%5?8:20)}
   c.fillStyle='#231a12';c.textAlign='center';c.textBaseline='middle';c.font='bold 43px Georgia';for(let i=1;i<=12;i++)c.fillText(i,Math.sin(i*PI/6)*181,-Math.cos(i*PI/6)*181)
  });
  this.face(g,new T.MeshStandardMaterial({map:dial,alphaTest:.45,roughness:.67}),.675,.675,0,1.943,.343);
  this.hands=this.moving(this.group(g,0,1.943,.356));for(const l of [.164,.248]){
   const ax=this.group(this.hands);this.box(ax,m.iron,.017,l,.012,0,l/2,0);this.ball(ax,m.brass,0,0,.013,.029)
  }
  this.hands.children[0].rotation.z=-PI*.5;this.hands.children[1].rotation.z=-PI/6
 }
 portrait(m){
  const g=this.familyRoot=this.moving(this.group(m,0,1.975,.044));this.surround(g,1.074,1.364,0,0,.023,.105);
  const portrait=mapImage('family');
  this.portraitPaper=new T.MeshStandardMaterial({map:portrait,emissiveMap:portrait,emissive:0xc7dbea,emissiveIntensity:.217,roughness:.73});
  this.face(g,this.portraitPaper,1.071,1.361,0,0,.022);
  this.label(g,0,-.88,.05,.55,.113,'长 汐 · 1 9 8 7','#c2a275','#302118');
  this.scratches=this.moving(this.group(g,0,0,.061));
  for(let i=0;i<14;i++){
   let x=this.rand()*.97-.49;this.path(this.scratches,0x392824,[[x,.51,.02],[x-.08,.31,.009],[x-.124,-.176-this.rand()*.49,0]],.004+this.rand()*.004,6,4)
  }
  this.ghostText=this.moving(this.label(g,.07,-.317,.079,.474,.14,'一  四  零','#d0fff4','#00000000','KaiTi, STKaiti, serif',.76));this.ghostText.rotation.z=-.146;this.ghostText.visible=false;this.batch(g)
 }
 props(){
  const m=this.p;
  this.television(this.deskBay);this.rotary(this.phoneBay);this.clockCase(this.clockBay);this.portrait(this.portraitBay);
  for(const [p,i] of [[this.filmBay,1],[this.paintingBay,2]]){
   this.surround(p,1.9,1.06875,0,1.94,.082,.113);
   this.box(p,m.ink,2.05,1.16,.05,0,1.94,.036);
   for(const j of [-1,1])for(const k of [-1,1]){this.ball(p,m.brass,j*1.052,1.94+k*.634,.116,.086,.083,.033);this.ring(p,m.gilt,j*1.052,1.94+k*.634,.142,.056,.009,11)}
   Media.screen(this,p,i,1.904,0,1.94,.079);
   this.label(p,0,1.137,.18,.54,.105,i===1?'灯塔的来客':'潮 汐 表','#ead0a3','#3f2717');
   this.box(p,m.brass,1.37,.071,.09,0,2.848,.33);
   for(let d of [-1,1])this.rod(p,m.iron,[d*.48,2.848,.33],[d*.48,2.932,.01],.016);
   this.box(p,m.opal,1.31,.011,.063,0,2.809,.321)
  }
  const bench=this.benchBay;this.box(bench,m.stain,2,.14,.535,0,.421,.44,.027);this.box(bench,m.mat,1.886,.142,.5,0,.55,.44,.065);
  for(let x of [-.814,.814])for(let z of [.23,.63])this.cyl(bench,m.wood,.058,.04,.45,x,.231,z,8);
  this.ao(bench,0,.018,.425,2.73,1.3);
  const trunk=this.group(this.safeBay,0,0,.584,.08);this.ao(trunk,0,.014,0,2,1.44);
  this.box(trunk,0x392c24,1.27,.594,.778,0,.331,0,.052);
  const lid=this.moving(this.group(trunk,0,.639,-.384));this.box(lid,m.wood,1.28,.18,.789,0,.09,.384,.053);this.lid=lid;
  for(let x of [-.519,.519]){
   this.box(trunk,m.brass,.063,.549,.796,x,.32,0);
   this.box(lid,m.brass,.066,.186,.794,x,.094,.384)
  }
  this.box(trunk,m.gilt,.18,.141,.058,0,.54,.41);this.ring(trunk,m.iron,0,.63,.444,.076,.016);
  this.label(trunk,0,.298,.399,.36,.14,'潮汐档案','#f0d49c','#251f18');
  this.cabinet(this.radioBay,1.57);
  const radio=this.group(this.radioBay,0,1.077,.43,-.12);
  this.box(radio,m.wood,.893,.538,.33,0,0,0,.053);
  this.box(radio,m.ink,.78,.353,.036,0,.031,.167);
  for(let i=0;i<15;i++)this.box(radio,m.brass,.008,.3,.031,-.33+i*.024,.043,.189);
  this.label(radio,.186,.112,.202,.293,.095,'FM    87 . 9','#311908','#e8a766');
  for(let x of [.109,.263])this.cyl(radio,m.iron,.054,.056,.072,x,-.046,.219,18).rotation.x=PI/2;
  this.rod(radio,m.brass,[-.318,.25,-.05],[.14,.922,-.05],.006);
  // Tide marks and stains progressively appear with the story.
  this.drowned=this.moving(this.group());this.drowned.visible=false;
  const marks=paint(512,256,(g,w,h)=>{
   const r=rng(391);
   for(let n=0;n<100;n++){let x=r()*w;g.fillStyle='#292022bc';g.fillRect(x,26+r()*11,1+8*r(),173*r())}
   for(let j=0;j<390;j++){g.fillStyle='#282113aa';g.fillRect(w*r(),17+r()*21,35*r(),r()*3)}
  });
  const mat=new T.MeshBasicMaterial({color:0x82584b,transparent:true,depthWrite:false,map:marks,opacity:.92});
  for(let i=0;i<10;i++)this.face(this.drowned,mat,2.86,1.2,i%2?1.909:-1.909,1.676,8.5-3*Math.floor(i/2),i%2?-PI/2:PI/2);

  this.envelopes=this.moving(this.group());const rng0=this.rand;
  for(let i=0;i<84;i++){
   const n=this.group(this.envelopes,(rng0()-.5)*2.23,.065+i*.00018,-6.2+13.22*rng0(),rng0()*PI);
   this.box(n,i%3?0xb8aa86:0xb0a78b,.27,.001,.168);
   this.cyl(n,0x692326,.019,.019,.002,0,.002,-.01,7)
  }
  this.batch(this.envelopes)
 }
 makeTorch(){
  const torch=this.group(this.cam),m=this.p;
  this.torchRig=torch;torch.scale.setScalar(.83);torch.rotation.order='YXZ';torch.rotation.x=.14;torch.rotation.y=.32;
  const metal=(c,r=.4,k=.34)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:k,emissive:c,emissiveIntensity:.13});
  const handle=this.kit.mat('gun',0x545252,.73,.51),bronze=m.brass,steel=this.kit.mat('flash',0x66716f,.67,.63);
  const shell=this.group(torch);shell.rotation.x=-PI/2;
  this.cyl(shell,handle,.032,.028,.289,0,0,0,24);this.cyl(shell,steel,.059,.032,.083,0,.135,0,26);
  this.cyl(shell,handle,.06,.06,.056,0,.201,0,30);
  for(const y of [.169,.22,.226,.095])this.cyl(shell,bronze,y>.12?.061:.035,y>.12?.061:.035,.006,0,y,0,26);
  for(let k=0;k<21;k++)this.cyl(shell,handle,.033,.033,.0022,0,k*.004,0);
  this.box(shell,bronze,.021,.038,.008,0,.068,.033,.003);
  this.box(shell,steel,.018,.018,.008,0,.073,.038,.002);
  // Empty space behind the grip is deliberately kept out of the camera.
  torch.traverse(el=>{el.castShadow=false;el.receiveShadow=false});
  this.torch=new T.SpotLight(0xfff1ce,39,18,.399,.41,1.47);
  this.set(this.torch,this.cam,.195,-.145,-.397);this.set(this.torch.target,this.cam,-.04,.029,-5.3);this.torch.castShadow=true;
  this.torch.map=paint(512,512,(c,w,h)=>{
   const r=rng(475),g=c.createRadialGradient(248,250,1,256,256,248);
   for(const [v,col] of [[0,'#fffdf9'],[.19,'#fafafa'],[.38,'#d7d4cc'],[.49,'#9b978b'],[.53,'#b0ac9d'],[.58,'#858789'],[.601,'#898476'],[.719,'#94948b'],[.76,'#77746d'],[.81,'#98897a'],[.83,'#888681'],[1,'#202022']])g.addColorStop(v,col);
   c.fillStyle=g;c.fillRect(0,0,w,h);
   for(let k=0;k<900;k++){c.fillStyle='rgba(27,20,16,'+r()*.096+')';c.beginPath();c.arc(w*r(),h*r(),r()*5,0,TAU);c.fill()}
  });
  this.torch.shadow.mapSize.set(1024,1024);this.torch.shadow.bias=-.00024;this.torch.shadow.normalBias=.01;this.torch.shadow.radius=2;
  this.torch.shadow.camera.near=.08;this.torch.shadow.camera.far=19;
  this.wash=this.set(new T.PointLight(0xffedc7,.82,4.5,1.33),this.cam,-.12,.01,-.09);
  this.glass=this.glow(torch,0xffe7a8,0,0,-.257,.19,.19,.46);
  this.lightDust=this.dust(this.cam,216,[2,1.65,2.77],0xffe6c6,.008,.36);this.lightDust.position.z=-2.13;
  this.dustRay=this.mesh(this.cam,new T.MeshBasicMaterial({transparent:true,map:paint(64,512,(c,w,h)=>{
   gradient(c,w,h,['#fffef900','#ffecca03','#ffefc714','#fff5e81b','#fffef900'])
  }),depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}),new T.CylinderGeometry(.031,.928,3.88,48,1,true));
  this.dustRay.position.set(.05,-.092,-2.38);this.dustRay.rotation.set(PI/2-.039,.043,0);this.dustRay.receiveShadow=false
 }
}

;

// ---- tidefloor ----
// The water in the house has its own camera. Its near plane lies on the waterline.
// A small target is sufficient since the reflected image is broken by surface waves.
function floodedHall(a){
 const rt=new T.WebGLRenderTarget(496,272,{minFilter:T.LinearFilter,magFilter:T.LinearFilter});
 const cam=new T.PerspectiveCamera(),plane=new T.Plane(),normal=V(0,1,0),look=V(),film=new T.Matrix4();
 const clip=new T.Vector4(),corner=new T.Vector4();let Y=.061;
 const rings=Array.from({length:9},()=>new T.Vector4(0,0,-100,.13));
 let active=0,next=0,last=-9,textureReady=false;
 const u={marsh:{value:new T.Vector4()},marshNoise:{value:a.shadeField.cloud},supply:{value:rt.texture},screen:{value:film},time:{value:0},ripple:{value:rings},useMap:{value:0},
  wingSide:a.direction,moonlight:a.beams,gardenPlanes:{value:a.garden.plane},
  stormControl:{value:a.garden.control},stormPaint:{value:a.garden.sheet}};
 const m=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,
  vertexShader:`
   varying vec3 loc;
   varying vec4 over;
   uniform mat4 screen;
   void main(){
    vec4 p=modelMatrix*vec4(position,1.);
    loc=p.xyz;
    over=screen*p;
    gl_Position=projectionMatrix*viewMatrix*p;
   }`,
  fragmentShader:paneGLSL+`
   uniform float moonlight;
   varying vec3 loc;
   varying vec4 over;
   uniform sampler2D supply,marshNoise;
   uniform vec4 marsh;
   uniform float time;
   uniform vec4 ripple[9];
   uniform float useMap;
   void main(){
    vec3 eye=normalize(cameraPosition-loc);
    float grazing=pow(1.-clamp(eye.y,0.,1.),2.55);
    vec2 p=loc.xz;
    float eddy=0.,border=0.,grain=0.;
    if(marsh.x>0.){
      vec2 v=vec2(p.x*wingSide,p.y);
      vec2 v0=v-vec2(marsh.y,4.47);
      vec2 v1=v-vec2(-.48-marsh.y,-2.94);
      vec2 v2=v-vec2(7.29,-6.83+marsh.y);
      vec3 region=vec3(length(v0*vec2(.71,.46)),length(v1*vec2(.833,.611)),length(v2*vec2(.435,.821)));
      vec2 shift=texture2D(marshNoise,v*.12+.047).bb-.5;
      vec2 qi=(p+.348*shift)*.36;
      vec3 pattern=texture2D(marshNoise,qi+vec2(.014,-.029)*marsh.z).gbr;
      grain=pattern.g;
      float a=min(region.x,min(region.y,region.z))+.491*shift.x+.123*(pattern.g-.5);
      float edge=a-marsh.x;
      eddy=1.-smoothstep(-.082,.013,edge);
      border=exp(-77.*abs(edge+.055))*.54+.51*exp(-42.*abs(edge+.010));
      if(marsh.w<.5&&eddy<.001)discard;
      if(eddy>.007)eddy*=smoothstep(.001,.21,marsh.x);
    }
    vec2 flow=vec2(sin(p.x*12.+p.y*8.+time*1.1)+sin(p.y*22.+time*.86),
     cos(p.x*6.-p.y*9.-time*2.17)+sin(p.y*11.+p.x*15.+time*1.3))*.0019;
    float lip=0.;
    for(int j=0;j<9;j++){
     float t=time-ripple[j].z;
     if(t>=0.&&t<2.4){
      vec2 v=p-ripple[j].xy;
      float d=length(v);
      float crest=d-t*.59;
      float envelope=smoothstep(.001,.063,t)*exp(-abs(crest)*13.-1.46*t)*ripple[j].w;
      float w=cos(crest*70.);
      flow+=v/max(.012,d)*envelope*w*.039;
      lip+=pow(.5+.5*w,5.)*envelope;
     }
    }
    vec2 uv=.5+.5*over.xy/max(.001,over.w);
    float inside=smoothstep(.0,.074,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)))*useMap;
    uv+=flow;
    vec3 ref=texture2D(supply,clamp(uv,.001,.999)).rgb;
    vec3 bottom=vec3(.011,.041,.042);
    vec3 color=mix(bottom,mix(bottom,ref*vec3(.81,.94,.98),.81),inside);
    float depth=length(cameraPosition-loc);
    float daylight=moonlight*moonBeam(loc+vec3(flow.x*8.7,0.,flow.y*8.7));
    float glitter=pow(min(1.,length(flow)*185.),4.);
    color+=vec3(.043,.128,.227)*daylight*(.22+.8*lip+.54*glitter);
    color+=vec3(.18,.36,.41)*lip*(1.-smoothstep(1.,8.,depth));
    color=mix(color,vec3(.012,.024,.036),smoothstep(7.,21.,depth));
    color=mix(color,vec3(.0014,.025,.014)+vec3(.091,.426,.292)*ref*inside
     +vec3(.012,.162,.074)*(border+.21*grain+.68*lip+glitter*.15)+daylight*vec3(.026,.17,.121),eddy);
    float alpha=mix(.19+.54*grazing+.13*lip,.82+grazing*.134,eddy);
    if(marsh.x>0.&&marsh.w<.5)alpha*=eddy;
    gl_FragColor=vec4(color,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
 const slab=a.group(a.drowned);
 a.face(slab,m,3.87,18.84,0,Y,.555).rotation.x=-PI/2;
 a.eastPool=a.face(slab,m,9.62,3.88,6.742,Y,-6.95);a.eastPool.rotation.x=-PI/2;
 function emit(x,z,s=1){
  rings[active].set(x,z,a.t,s);
  active=(active+1)%rings.length
 }
 return {emit,plane:u,
  get pooling(){return u.marsh.value.x>0},
  wet(x,z){
   if(a.drowned.visible)return true;
   const k=u.marsh.value;
   if(!k.x)return false;
   x*=a.wing.sign;
   return Math.min(Math.hypot((x-k.y)*.71,(z-4.47)*.46),Math.hypot((x+.48+k.y)*.833,(z+2.94)*.611),Math.hypot((x-7.29)*.435,(z+6.83-k.y)*.821))<k.x+.034
  },
  pool(strength,shift,t){
   u.marsh.value.set(Math.max(.00001,strength),shift,t,a.drowned.visible?1:0);
   if(a.drowned.visible&&slab.parent!==a.drowned)a.drowned.add(slab);
   if(!a.drowned.visible&&slab.parent!==a.scene)a.scene.add(slab);
   slab.position.y=a.drowned.visible?Y-.061:-.028
  },
  unpool(){
   if(!u.marsh.value.x)return;
   if(slab.parent!==a.drowned)a.drowned.add(slab);
   u.marsh.value.set(0,0,0,0);slab.position.y=Y-.061
  },
  get height(){return !a.drowned.visible&&u.marsh.value.x>0?.033:Y},level(height=.061){Y=height;slab.position.y=Y-.061},
  tick(){
   const t=a.t;
   u.time.value=t;
   if(!a.drowned.visible&&!u.marsh.value.x||t<next)return;
   next=t+.42+.36*a.rand();
   const n=a.pos;
   const s=a.wing.sign;
   let x=n.x*s>1.8?n.x+(.41+1.74*a.rand())*s:(a.rand()-.5)*2;
   let z=n.x*s>1.8?-7.44+a.rand():n.z-2-a.rand()*1.64;
   if(!this.wet(x,z)){x=u.marsh.value.y*s+.35*Math.cos(t);z=4.43+.42*Math.sin(t)}
   if(!this.wet(x,z))return;
   emit(x,z,.64);
   if(a.rand()<.26&&!fx.field?.telling)fx.at('drip',V(x,Y,z),.384,{radius:4.24,wet:1.19})
  },
  reflect(gl){
   const chips=a.silver?.shards.visible;
   if((!a.drowned.visible&&!u.marsh.value.x||!slab.visible)&&!chips)return;
   const line=a.drowned.visible?Y:u.marsh.value.x?.033:.03;
   if(pref.quality==='low'||autoScale<.68){u.useMap.value=0;return}
   const origin=a.cam,t=a.t;
   if(textureReady&&t-last<(pref.quality==='auto'&&autoScale<.87?.054:.023)&&!busy){u.useMap.value=1;return}
   if(!busy&&origin.rotation.x>.72){u.useMap.value=0;return}
   last=t;origin.updateWorldMatrix(true,false);cam.position.copy(origin.position);cam.position.y=line*2-origin.position.y;
   origin.getWorldDirection(look);look.y*=-1;
   cam.up.set(0,1,0).applyQuaternion(origin.quaternion);cam.up.y*=-1;cam.lookAt(look.add(cam.position));cam.updateMatrixWorld(true);
   cam.near=origin.near;cam.far=origin.far;cam.projectionMatrix.copy(origin.projectionMatrix);
   const p=cam.projectionMatrix.elements;
   plane.set(normal,-line-.003).applyMatrix4(cam.matrixWorldInverse);
   clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
   corner.set((Math.sign(clip.x)+p[8])/p[0],(Math.sign(clip.y)+p[9])/p[5],-1,(1+p[10])/p[14]);
   const d=clip.dot(corner);
   if(Math.abs(d)<.0001){u.useMap.value=0;return}
   clip.multiplyScalar(2/d);p[2]=clip.x;p[6]=clip.y;p[10]=clip.z+1;p[14]=clip.w;
   cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
   film.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
   const oldTarget=gl.getRenderTarget(),shadow=gl.shadowMap.autoUpdate;
   const absent=[slab,a.silver.shards,a.power.waxModel.body,a.torchRig,a.pin,a.dot,a.streak,a.dustRay,a.lightDust],prev=absent.map(o=>o.visible);
   gl.shadowMap.autoUpdate=false;absent.forEach(o=>o.visible=false);
   try{
    gl.setRenderTarget(rt);gl.render(a.scene,cam);textureReady=true;u.useMap.value=1
   }finally{
    gl.setRenderTarget(oldTarget);gl.shadowMap.autoUpdate=shadow;
    absent.forEach((o,i)=>o.visible=prev[i])
   }
  },
  dispose(){rt.dispose()}
 }
}

;

// ---- silver ----
// Each cluster is one plane, with a single off-axis capture, even when
// the wall is covered in small mirrors. Water and splinters share one camera.
function silverVisit(seed,turn){
 if(turn<3)return 'single';
 const i=turn-3,r=rng(seed^Math.imul(1+(i>>2),0x5ac83f21));
 const which=['gallery','splinters','threshold'];
 for(let n=2;n>0;n--){const j=Math.floor(r()*(n+1));[which[j],which[n]]=[which[n],which[j]]}
 return which[i%4]||'single'
}
function lookingGlass(a){
 const plate=a.panels[5],p=a.p;
 const glass=reflectingPlane(a,plate,0,2.115,.146,.41,.772);
 const doorstep=a.doors.find(d=>d.key==='exit').knob;
 const portal=reflectingPlane(a,doorstep,0,1.276,.093,.688,1.239);
 const wall=glass.plane,leaf=portal.plane,choir=a.group(wall);
 const bodies=[glass,portal];
 let count=0;
 function frame(family,x,y,w,h,oval=true,slope=0,special=false){
  const W=w/2,H=h/2,body=a.group(family,x,y,0);body.rotation.z=slope;
  const isDoor=family===leaf;
  const o=isDoor?portal:glass;
  const id=count++;
  const ref=new T.ShaderMaterial({
   uniforms:{...o.uniforms,grime:{value:a.shadeField.cloud},id:{value:id},ellipse:{value:+oval},
     dip:{value:special||isDoor?0:Math.sin(id*141.557)*.039}},
   vertexShader:`
   varying vec2 mouse;varying vec3 loc,normalW;
   varying vec4 eye;
   uniform mat4 screen;
   void main(){
    mouse=uv*2.-1.;
    vec4 point=modelMatrix*vec4(position,1.);
    loc=point.xyz;normalW=normalize(mat3(modelMatrix)*normal);
    gl_Position=projectionMatrix*viewMatrix*point;
    eye=screen*point;
   }`,
   fragmentShader:`
    varying vec2 mouse;varying vec3 loc,normalW; varying vec4 eye;
    uniform sampler2D image,grime;
    uniform float id,ellipse,dip,available,torch;
    uniform vec3 source,axis;
    void main(){
     vec2 p=mouse;
     vec2 cell=p*vec2(.28,.446)+id*.4;
     vec3 salt=texture2D(grime,cell).rgb;
     vec2 wave=texture2D(grime,cell*.55).rg-.5;
     float r=mix(max(abs(p.x),abs(p.y)),length(p),ellipse);
     float crust=smoothstep(.79,1.03,r+.25*(salt.b-.53));
     float oxide=smoothstep(.491,.825,crust+.38*(salt.r-.52)+.22*wave.g);
     float rim=smoothstep(.957,.991,r);
     vec3 V=normalize(cameraPosition-loc);
     vec3 L=loc-source;
     float incidence=clamp(dot(V,normalW),0.,1.);
     float light=smoothstep(.873,.997,dot(normalize(L),axis))*torch*5.6/(3.+dot(L,L));
     vec2 sampleAt=eye.xy*.5/max(.001,eye.w)+.5;
     vec2 u=sampleAt+vec2(dip,-.71*dip)+.006*wave+(.001+.009*rim+.002*crust)*p*r;
     vec2 lo=min(u,1.-u);
     float valid=smoothstep(0.,.008,min(lo.x,lo.y))*available;
     vec3 surface=vec3(.012,.023,.031);
     vec3 incoming=texture2D(image,clamp(u,.001,.999)).rgb;
     vec3 blur=.5*(texture2D(image,clamp(u+vec2(.0024,.0016),.001,.999)).rgb+texture2D(image,clamp(u-vec2(.0024,.0016),.001,.999)).rgb);
     vec3 patina=vec3(.091,.071,.036)*(.4+light)*salt.g;
     vec3 base=mix(surface,mix(incoming,blur,.137+.23*crust)*vec3(.88,.958,.98),valid);
     base=base*(.933-.27*rim-.25*crust)+surface*(.45+.46*wave.r+pow(1.-incidence,3.));
     float streak=smoothstep(.6,.9,texture2D(grime,p*vec2(2.03,.076)+id).g);
     vec3 quartz=vec3(.89,.974,1.)*(.008+.027*pow(salt.g,3.)+.037*streak)*light;
     vec3 glow=vec3(1.,.873,.647)*pow(max(0.,dot(reflect(normalize(L),normalW),V)),110.)*light;
     float bevel=max(dot(vec2(-.72,.98),p),0.)*.44+.18;
     base=mix(base,patina,oxide*.965)+quartz+glow*.78*(1.-.61*crust);
     base+=vec3(.58,.809,.817)*rim*bevel*(.18+light*.53);
     gl_FragColor=vec4(base,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`
  });
  const geo=oval?a.cache("silver",()=>new T.CircleGeometry(1,72)):a.cache("sheet",()=>new T.PlaneGeometry(2,2));
  const face=a.mesh(body,ref,geo);
  face.scale.set(W,H,1);
  face.receiveShadow=false;
  const unit={x,y,W,H,sin:Math.sin(slope),cos:Math.cos(slope),oval,body};
  o.panes.push(unit);
  const metal=id%3===1?p.gilt:p.brass;
  if(oval){
   const n=special?56:26,Tw=special?.047:.022;
   function piping(extra,depth,radius,m,flutes=0){
    const arc=[];
    for(let i=0;i<n;i++){
     const f=i*TAU/n,sw=extra+flutes*Math.cos(f*14);
     arc.push([(W+sw)*Math.sin(f),(H+sw)*Math.cos(f),depth])
    }
    a.path(body,m,arc,radius,n+5,6,true)
   }
   piping(Tw*.41,-.028,Tw*1.13,p.stain);piping(Tw*.51,.004,Tw*.62,metal);
   piping(Tw*1.42,-.024,.008,p.gilt,special?.013:0);
   piping(.003,.014,.005,p.gilt);
   if(special){
    for(let k=0;k<52;k++){
     const t=k/52*TAU;
     a.ball(body,p.gilt,(W+.045)*Math.cos(t),(H+.045)*Math.sin(t),.016,.009,.009,.008,6)
    }
    for(const k of [-1,1]){
     const crest=a.group(body,0,k*(H+.048),.008);crest.rotation.z=k<0?PI:0;
     for(const s of [-1,1]){
      const plume=[];
      for(let n=0;n<=32;n++){
       const f=n/32,ang=f*TAU*1.18;
       const rx=(.128-.107*f),ry=(.101-.089*f);
       plume.push([s*(.136-rx*Math.cos(ang)),.031+ry*Math.sin(ang),.018+.004*Math.sin(ang*3)])
      }
      a.path(crest,p.brass,plume,.0126,38);
      for(let k=0;k<6;k++){
       const feather=a.ball(crest,k%2?p.brass:p.gilt,s*(.017+k*.044),.115-.027*k,.001,.021,.056,.013,10);
       feather.rotation.z=-s*(.37+.12*k)
      }
     }
     a.ball(crest,p.stain,0,.054,.021,.046,.071,.018,15);
     a.ball(crest,p.gilt,0,.054,.037,.024,.042,.013,15)
    }
   }
  }else{
   for(const i of [-1,1]){
    a.box(body,p.ink,w+.049,.028,.054,0,(H+.013)*i,-.014);
    a.box(body,p.ink,.028,h+.008,.054,(W+.014)*i,0,-.014);
    for(let j of [0,1]){
     const d=.004+j*.02,mt=j?p.brass:metal;
     a.box(body,mt,w+2*d,.007,.009,0,(H+d)*i,.014);
     a.box(body,mt,.007,h+2*d,.009,(W+d)*i,0,.014)
    }
    for(const k of [-1,1])a.ball(body,p.gilt,i*(W+.011),k*(H+.007),.022,.011,.015,.009,7)
   }
   if(!isDoor){
    a.path(body,p.brass,[[-.76*W,H+.019,-.027],[0,H+.144,-.065],[.76*W,H+.019,-.027]],.0024,4,5);
    a.ball(body,p.iron,0,H+.144,-.064,.011,.011,.009)
   }
  }
  return body
 }
 frame(wall,0,0,.834,1.466,true,0,true);
 // The three glass generations keep their original hinges and mount points.
 for(let s of [-1,1]){
  frame(choir,s*.956,.83,.664,.546,s>0,.068*s);
  frame(choir,s*.774,.137,.432,.657,s<0,.017*s);
  frame(choir,s*1.197,-.013,.226,.748,s>0,-.032*s);
  frame(choir,s*.923,-.689,.76,.497,s<0,.049*s);
  frame(choir,s*.429,1.033,.21,.218,true);
 }
 frame(leaf,0,0,1.331,2.426,false,0,true);
 a.batch(choir);a.moving(choir);a.batch(wall);a.batch(leaf);
 const shards=fallenSilver(a);
 const reflected=lostLight(a,wall,0,-.162,1.947,1.261,2.921,1.126,45.7,1);
 reflected.g.visible=false;
 const spill=a.set(new T.SpotLight(0xbbdff3,0,6.1,.554,.94,1.85));
 a.scene.add(spill.target);
 const center=V(),aim=V(),across=V(),proj=new T.Matrix4(),frustum=new T.Frustum();
 const keep={shards,choir,leaf,wall,portal,glass,spill,visit:'single',
  enter(k=silverVisit(a.wing.seed,a.cycle)){
   if(!pref.scare)k='single';
   this.visit=k;choir.visible=k==='gallery';leaf.visible=k==='threshold';shards.visible=k==='splinters';
   glass.hw=choir.visible?1.322:.437;glass.hh=choir.visible?1.129:.752;
   shards.position.set(0,.008,0);shards.rotation.y=a.wing.sign<0?PI:0;
   const stacks=a.wing.mode===1;
   if(stacks){a.scene.add(wall);wall.position.set(a.wing.sign*.084,1.986,3.668);wall.rotation.y=0}
   else{plate.add(wall);wall.position.set(0,2.115,.146);wall.rotation.y=0}
   shards.position.z=stacks?4.925:2.597;shards.position.x=(stacks?.034:.42)*a.wing.sign;
   for(const entry of bodies){entry.last=-10;entry.uniforms.available.value=0;entry.visible=false}
   this.chime=0;this.onset=Infinity
  },
  observes(world,radius=0){
   if(a.passage||a.darkroom.isIn(a.pos))return false;
   return bodies.some(o=>o.sees(world,radius))
  },
  step(dt){
   if(!pref.scare&&this.visit!=='single')this.enter('single');
   if(shards.visible){
    shards.position.y=(a.drowned.visible||a.puddle.wet(shards.position.x,shards.position.z)?a.puddle.height:.02)+.006;
    if(!a.passage&&a.look>.23&&a.t>this.chime&&Math.abs(a.pos.z-shards.position.z)<1.393){
     const loc=a.pos.clone();loc.y=.05;
     fx.at('lock',loc,.272,{radius:3,sec:.2,open:8120,wet:1.67});this.chime=a.t+.51
    }
   }
   const cam=a.cam;cam.updateWorldMatrix(true,false);proj.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
   frustum.setFromProjectionMatrix(proj);
   for(const entry of bodies)entry.orient(frustum);
   if(choir.visible&&glass.visible&&a.pos.distanceTo(glass.position)<4.132&&this.onset===Infinity){
    this.onset=a.t+.926;
    fx.at('whisper',glass.position.clone(),.317,{open:2631,radius:3.6,wet:1.72})
   }
   const sec=a.t-this.onset;
   reflected.uniforms.strength.value=1.05*smooth(sec/.942)*smooth((5.53-sec)/1.12);
   reflected.g.position.x=.397*Math.cos(sec>0?sec*.963:0);
   reflected.g.rotation.y=.31*Math.sin(a.t);
  },
  reflect(gl){
   const ray=a.reflector;
   if(shards.visible){
    a.silverFlash.value.copy(ray.origin);a.silverDir.value.copy(ray.direction);a.silverPower.value=a.torch.intensity/64
   }
   let energy=0;
   for(const entry of bodies){
    const u=entry.uniforms;
    u.torch.value=a.torch.intensity/56;u.source.value.copy(ray.origin);u.axis.value.copy(ray.direction);
    if(!entry.visible||a.passage?.stage==='dark')continue;
    const hit=entry.hit(ray);
    if(hit&&ray.length>.04){
     center.copy(hit);aim.copy(ray.direction).reflect(entry.normal);
     across.copy(center).addScaledVector(aim,3.37);
     spill.position.copy(center).addScaledVector(aim,.058);spill.target.position.copy(across);
     energy=clamp(a.torch.intensity*.273,0,17)*Math.abs(ray.direction.dot(entry.normal))
    }
   }
   spill.intensity=mix(spill.intensity,energy,.382);
   if(a.passage)spill.intensity=0;
   for(const entry of bodies){
    if(!entry.visible||a.passage?.stage==='dark')continue;
    const ghost=entry===glass&&choir.visible&&reflected.uniforms.strength.value>.001;
    reflected.g.visible=ghost;
    try{entry.draw(gl,bodies,reflected.g)}finally{reflected.g.visible=false}
   }
  },
  dispose(){for(const mirror of bodies)mirror.dispose()}
 };
 return keep
}

function reflectingPlane(a,base,x,y,z,hw,hh){
 const plane=a.group(base,x,y,z),cam=new T.PerspectiveCamera();
 const rt=new T.WebGLRenderTarget(568,594,{minFilter:T.LinearFilter,magFilter:T.LinearFilter});
 const film=new T.Matrix4(),inv=new T.Matrix4(),position=V(),normal=V(),virtual=V(),scratch=V(),test=V(),proj=V(),knot=V();
 const cut=new T.Plane(),clip=new T.Vector4(),corner=new T.Vector4(),viewBounds=new T.Sphere();
 let dist=0;
 const uniforms={screen:{value:film},image:{value:rt.texture},available:{value:0},source:{value:V()},axis:{value:V()},torch:{value:0}};
 const self={plane,hw,hh,panes:[],position,normal,uniforms,visible:false,virtual,cam,last:-1,paints:0,
  orient(frustum){
   self.visible=false;
   if(!plane.visible||a.darkroom.isIn(a.pos)||a.passage?.stage==='dark')return;
   plane.updateWorldMatrix(true,false);
   position.setFromMatrixPosition(plane.matrixWorld);inv.copy(plane.matrixWorld).invert();
   normal.set(0,0,1).transformDirection(plane.matrixWorld);
   const eye=a.cam.position;
   dist=scratch.subVectors(eye,position).dot(normal);
   if(dist<.021||position.distanceToSquared(eye)>232)return;
   viewBounds.center.copy(position);viewBounds.radius=Math.hypot(self.hw,self.hh);
   if(!frustum.intersectsSphere(viewBounds))return;
   virtual.copy(eye).addScaledVector(normal,-2*dist);
   self.visible=true
  },
  inside(v,pad=0){
   test.copy(v).applyMatrix4(inv);
   if(Math.abs(test.x)>self.hw+pad||Math.abs(test.y)>self.hh+pad)return false;
   for(const w of self.panes){
    if(w.body.parent!==plane&&!w.body.parent.visible)continue;
    const dx=test.x-w.x,dy=test.y-w.y;
    const X=(dx*w.cos+dy*w.sin)/(w.W+pad),Y=(dy*w.cos-dx*w.sin)/(w.H+pad);
    if(w.oval?X*X+Y*Y<=1:Math.abs(X)<=1&&Math.abs(Y)<=1)return true
   }
   return false
  },
  hit(ray){
   const u=ray.direction.dot(normal);
   if(u>=-.03)return null;
   const reach=scratch.subVectors(position,ray.origin).dot(normal)/u;
   if(reach<0||reach>ray.length+.191)return null;
   scratch.copy(ray.origin).addScaledVector(ray.direction,reach);
   return self.inside(scratch,.016)?scratch:null
  },
  sees(world,radius){
   if(!self.visible)return false;
   const delta=scratch.subVectors(world,position).dot(normal);
   if(delta<=0)return false;
   const at=dist/(delta+dist);
   knot.lerpVectors(virtual,world,at);proj.copy(knot).project(a.cam);
   const margin=radius/Math.max(.5,virtual.distanceTo(world))*1.893;
   return Math.abs(proj.x)<=1+margin&&Math.abs(proj.y)<=1+margin&&proj.z<1&&
    self.inside(knot,radius*at)&&a.wing.sight(world)
  },
  draw(gl,entries){
   const origin=a.cam,low=pref.quality==='low'||pref.quality==='auto'&&autoScale<.74;
   const interval=low?.084:dist>4.2?.067:pref.quality==='auto'&&autoScale<.95?.036:.015;
   if(a.t-self.last<interval&&uniforms.available.value)return;
   const width=low?346:pref.quality==='high'?904:566;
   if(rt.width!==width)rt.setSize(width,Math.round(width*(self.hw>.56&&self.hh>1.216?1.437:1.026)));
   cam.position.copy(virtual);
   origin.getWorldDirection(scratch).reflect(normal);
   cam.up.set(0,1,0).applyQuaternion(origin.quaternion).reflect(normal);
   cam.lookAt(scratch.add(virtual));cam.updateMatrixWorld(true);
   cam.near=origin.near;cam.far=origin.far;cam.projectionMatrix.copy(origin.projectionMatrix);
   // Crop to the frame in NDC before clipping against the mirror. Keep the
   // aperture, camera motion and all projections aligned at grazing angles.
   let left=2,right=-2,bottom=2,top=-2;
   for(let i=0;i<4;i++){
    const v=scratch.set((i&1?1:-1)*self.hw,(i&2?1:-1)*self.hh,0).applyMatrix4(plane.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
    if(v.z>-.04){left=bottom=-1;top=right=1;break}
    v.applyMatrix4(cam.projectionMatrix);
    left=Math.min(left,v.x);right=Math.max(right,v.x);bottom=Math.min(bottom,v.y);top=Math.max(top,v.y)
   }
   const mx=.037+.096*(right-left),my=.037+.096*(top-bottom);
   if(left>1.025||right< -1.025||top< -1.025||bottom>1.025)return;
   left=Math.max(-1.19,left-mx);right=Math.min(1.19,right+mx);
   bottom=Math.max(-1.19,bottom-my);top=Math.min(1.19,top+my);
   if(right-left<.002||top-bottom<.002)return;
   const p=cam.projectionMatrix.elements;
   p[0]*=2/(right-left);p[5]*=2/(top-bottom);p[8]=(2*p[8]+right+left)/(right-left);p[9]=(2*p[9]+top+bottom)/(top-bottom);
   cut.setFromNormalAndCoplanarPoint(normal,position);
   cut.constant-=.014;cut.applyMatrix4(cam.matrixWorldInverse);
   clip.set(cut.normal.x,cut.normal.y,cut.normal.z,cut.constant);
   corner.set((Math.sign(clip.x)+p[8])/p[0],(Math.sign(clip.y)+p[9])/p[5],-1,(1+p[10])/p[14]);
   const d=clip.dot(corner);
   if(Math.abs(d)<.0001)return;
   clip.multiplyScalar(2/d);p[2]=clip.x;p[6]=clip.y;p[10]=clip.z+1;p[14]=clip.w;
   cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
   film.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
   const old=gl.getRenderTarget(),shadow=gl.shadowMap.autoUpdate;
   const absent=[a.power.waxModel.body,a.torchRig,a.pin,a.dot,a.streak,a.dustRay,a.lightDust,a.silver.shards];
   // Meshes stop at the plane. A reflection-only plume may live on the mount.
   for(const other of entries)for(const it of other.panes)absent.push(it.body);
   const show=absent.map(v=>v.visible);
   gl.shadowMap.autoUpdate=false;absent.forEach(v=>v.visible=false);
   try{
    gl.setRenderTarget(rt);gl.render(a.scene,cam);
    uniforms.available.value=1;self.last=a.t;self.paints++
   }finally{
    gl.setRenderTarget(old);gl.shadowMap.autoUpdate=shadow;
    absent.forEach((o,i)=>o.visible=show[i])
   }
  },
  dispose(){rt.dispose()}
 };
 return self
}

function fallenSilver(a){
 const r=rng(84189),pieces=a.group(),pos=[],coords=[],random=[];
 // A radial fracture scatters outward from a nearly whole small mirror.
 function scatter(tri,fish,drift){
  const x=(tri[0][0]+tri[1][0]+tri[2][0])/3,z=(tri[0][1]+tri[1][1]+tri[2][1])/3;
  const tilt=r()*TAU,theta=fish*(r()-.5),c=Math.cos(theta),s=Math.sin(theta);
  const dx=drift*Math.cos(tilt),dz=drift*Math.sin(tilt),skew=(r()-.5)*.286;
  const speck=r(),base=.001+r()*.006;
  for(let j=0;j<3;j++){
   const u=(tri[j][0]-x)*.965,v=(tri[j][1]-z)*.965;
   pos.push(x+u*c-v*s+dx,base+Math.max(0,skew*u),z+v*c+u*s+dz);
   coords.push(+(j===0),+(j===1));random.push(speck,tilt,skew)
  }
 }

 const sectors=19,ring=[];
 for(let i=0;i<sectors;i++){
  const d=(i+r()*.46)*TAU/sectors,D=Math.cos(d),E=Math.sin(d),s=.126+r()*.145;
  ring.push([[.03+s*D,-.077+s*E],[.03+(.334+.137*r())*D,-.077+(.362+.123*r())*E]])
 }
 for(let i=0;i<sectors;i++){
  const [u,v]=ring[i],[k,l]=ring[(i+1)%sectors];
  scatter([[.03,-.077],u,k],.14,.017);
  scatter([u,k,v],.16,.009);
  if(r()<.868)scatter([k,l,v],.384,.012+r()*.033)
 }
 for(let i=0;i<184;i++){
  let x=r()*1.837-1.332,z=r()*2.774-1.346;
  if(x*x+z*z<.249)x-=.747;
  const edge=.007+.139*Math.pow(r(),2.21);
  scatter([[x,z],[x-.57*edge,z+edge*.578],[x+edge*r(),z+edge*1.552]],6.28,.12*r())
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
 geo.setAttribute('tilt',new T.Float32BufferAttribute(random,3));geo.computeVertexNormals();
 const {supply,screen,useMap}=a.puddle.plane;
 const mat=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,uniforms:{supply,screen,useMap,
    lamp:a.silverFlash={value:V()},direction:a.silverDir={value:V()},power:a.silverPower={value:0}},
  vertexShader:`
   attribute vec3 tilt;varying vec3 cell,world,noise;varying vec4 upright;uniform mat4 screen;
   void main(){
    vec4 pos=modelMatrix*vec4(position,1.);
    world=pos.xyz;noise=tilt;cell=vec3(uv,1.-uv.x-uv.y);
    upright=screen*pos;gl_Position=projectionMatrix*viewMatrix*pos;
   }`,fragmentShader:`
   varying vec3 cell,world,noise;varying vec4 upright;
   uniform sampler2D supply;uniform float useMap,power;uniform vec3 lamp,direction;
   void main(){
    vec2 at=upright.xy/max(.01,upright.w)*.5+.5+vec2(sin(noise.y),cos(noise.y))*noise.z*.83;
    vec3 eye=normalize(cameraPosition-world),r=normalize(vec3(noise.z,1.,noise.x*.212-.121));
    vec3 around=vec3(.024,.048,.063)*(.33+noise.x);
    vec3 reflected=texture2D(supply,clamp(at,.01,.99)).rgb;
    vec3 b=world-lamp;
    float strength=power*smoothstep(.856,.997,dot(normalize(b),direction))*3.4/(1.+dot(b,b));
    float flake=pow(max(0.,dot(reflect(normalize(b),r),eye)),82.)*strength;
    float gleam=pow(max(0.,dot(reflect(normalize(vec3(.713,-.871,1.02)),r),eye)),84.);
    vec3 pix=cell/max(fwidth(cell),vec3(.00002));
    float edge=1.-smoothstep(.09,1.17,min(pix.x,min(pix.y,pix.z)));
    float grazing=pow(1.-abs(dot(r,eye)),2.);
    vec3 col=mix(around,reflected*vec3(.82,.997,1.),useMap*.84);
    col+=around*(.25+.54*strength+.92*grazing);
    col+=vec3(.54,.865,.983)*(edge*(.057+.34*strength+.1*grazing+.084*noise.x)+.97*gleam);
    col+=vec3(1.,.823,.513)*(1.43*flake+pow(noise.x,7.)*.36*strength);
    gl_FragColor=vec4(col,min(1.,.48+.31*noise.x+.52*edge+gleam+flake));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
 a.mesh(pieces,mat,geo).receiveShadow=false;
 pieces.visible=false;return pieces
}

;

// ---- keepsakes ----
// Two different generations, one household. The rockers roll about the
// runner's contact point, with a damped angular response and no idle motor.
function bowedRunner(a,parent,x,r,L,wide,wood){
 const shape=new T.Shape(),z0=-L/2,tangent=z=>r-Math.sqrt(r*r-z*z);
 shape.moveTo(z0,tangent(z0));
 for(let j=1;j<=24;j++){
  const z=z0+L*j/24;shape.lineTo(z,tangent(z))
 }
 for(let j=24;j>=0;j--){
  const z=z0+L*j/24;shape.lineTo(z,tangent(z)+.037+.014*Math.cos(PI*z/L))
 }
 shape.closePath();
 const geo=new T.ExtrudeGeometry(shape,{depth:wide,bevelEnabled:true,bevelSize:.006,bevelThickness:.005,bevelSegments:3,curveSegments:16});
 const body=a.mesh(parent,wood,geo,x+wide*.5,.01,0,true);body.rotation.y=-PI/2;
 for(let k of [-1,1]){
  const row=[];
  for(let i=0;i<18;i++){
   let z=(i/17-.5)*L*.953;row.push([x+(wide*.5+.006)*k,.025+tangent(z),z])
  }
  a.path(parent,a.p.brass,row,.0023,21,4)
 }
}
function teaChair(a){
 const p=a.p,home=a.group(a.lampBay,.065,0,.757,-1.149),body=a.group(home);
 const maple=p.stain,tarnish=p.brass;
 const knit=paint(512,256,(c,w,h)=>{
  c.fillStyle='#644138';c.fillRect(0,0,w,h);
  for(let i=0;i<8;i++)for(let k=0;k<2;k++){
   c.fillStyle=k?'#1d373443':'#9c714558';
   if(k)c.fillRect(i*64,0,32,h);else c.fillRect(0,i*32,w,16)
  }
  for(let i=0;i<8;i++){
   for(let j of [-4,0,16]){
    c.fillStyle=j===0?'#eed5a586':'#2e1e1586';c.fillRect(0,i*32+j,w,2);c.fillRect(i*64+j,0,3,h)
   }
  }
  grain(c,w,h,53,862)
 });
 const throwMat=new T.MeshStandardMaterial({map:knit,bumpMap:knit,bumpScale:.004,roughness:.974,side:T.DoubleSide});
 for(let side of [-1,1]){
  bowedRunner(a,body,.29*side,1.459,1.235,.056,p.wood);
  // turned legs and treadle
  for(let end of [-1,1]){
   let x=.292*side,z=.237*end;
   a.path(body,maple,[[x,.064,z],[x,.193,z-.027*end],[x,.241,z-.043*end],[x,.473,z+.037*end],[x,.58,z],[x,.685,z]],.025,18,9);
   for(let [y,k] of [[.139,-.011],[.195,-.023],[.363,-.004],[.512,.028],[.573,.008],[.668,0]]){
    a.ball(body,p.wood,x,y,z+end*k,.035,.018,.036,11);
    a.cyl(body,tarnish,.033,.033,.006,x,y+.009,z+end*k,12)
   }
  }
  a.path(body,p.wood,[[.285*side,.443,-.21],[.3*side,.709,-.309],[.31*side,1.04,-.457],[.322*side,1.322,-.51]],.031,20,10);
  a.ball(body,p.stain,.322*side,1.342,-.51,.05,.073,.05,13);
  a.ball(body,p.gilt,.322*side,1.407,-.51,.019,.023,.019,10);
  const arm=[];
  for(let i=0;i<=20;i++){
   const t=i/20;
   arm.push([(.324-.013*t+.016*Math.sin(t*PI))*side,.695+.023*Math.cos(t*5)-.049*Math.pow(t,12),-.353+.689*t])
  }
  a.path(body,p.wood,arm,.042,21,12);
  a.path(body,p.gilt,arm.map(([x,y,z])=>[x+.04*side,y,z]),.0024,22,4);
  a.ball(body,p.stain,.311*side,.65,.337,.045,.047,.053,12);
  a.rod(body,maple,[-.289,.234,.197*side],[.289,.234,.197*side],.021,12)
 }
 a.box(body,maple,.636,.079,.622,0,.438,.019,.038);
 a.box(body,p.mat,.594,.091,.594,0,.503,.019,.045);
 for(let i=-4;i<=4;i++){
  let x=i*.061;
  a.path(body,p.wood,[[x,.487,-.231],[x,.764,-.371],[x,1.087,-.486],[x,1.25,-.513]],i===0?.021:.013,14,8);
  for(let k=0;k<2;k++)a.ball(body,p.stain,x,k?1.049:.739,k?-.478:-.36,.023,.049,.023,9)
 }
 const top=a.box(body,maple,.667,.137,.094,0,1.236,-.501,.027);
 top.rotation.x=-.215;
 for(let i=-1;i<2;i++){
  let line=[];for(let j=0;j<19;j++){
   const x=j/18-.5;line.push([x*.549,1.236+.0255*Math.cos(x*TAU)+i*.013,-.449])
  }
  a.path(body,i===0?p.brass:p.wood,line,.007,23,5)
 }
 a.ball(body,tarnish,0,1.233,-.448,.044,.039,.017);
 // Folds bend over the arm rail. A plaited fringe hangs free on the outside.
 const veil=new T.PlaneGeometry(1,1,43,37);
 const grad=veil.attributes.position,edge=[];
 for(let j=0;j<=37;j++)for(let i=0;i<=43;i++){
  const u=i/43,v=j/37;
  const x=-.25-.173*smooth((v-.193)/.57)-.026*v;
  const y=.543+.236*smooth(v/.411)-.463*smooth((v-.485)/.515);
  const fold=.0137*Math.cos(26*u+1.73*v)+.007*Math.cos(54*u-v);
  const f=V(x+fold*(v>.5?.94:.24),y+.033*Math.sin(4.301*u+v)+fold*.79,-.22+.415*u-.031*v);
  grad.setXYZ(j*44+i,...f.toArray());
  if(j===37)edge.push(f)
 }
 veil.computeVertexNormals();const cloth=a.mesh(body,throwMat,veil,0,0,0,true);cloth.frustumCulled=false;
 for(let i=0;i<edge.length;i++){
  const b=edge[i];a.path(body,i%3?p.linen:maple,[b,b.clone().add(V(.002,-.037,.003)),b.clone().add(V(.006,-.059-.008*Math.sin(i),.007*Math.sin(i)))],.0028,4,4)
 }
 const book=a.group(body,.072,.558,.086,-.163);
 for(const s of [-1,1]){
  const page=a.group(book);page.rotation.z=s*.093;
  a.box(page,p.ink,.164,.012,.202,.082*s,.001,0);
  a.box(page,p.linen,.153,.023,.193,.081*s,.017,0,.004);
  for(let j=0;j<14;j++)a.box(page,p.wood,j%5?.113:.068,.001,.0016,.079*s,.029,-.061+j*.01);
  a.ring(book,p.gilt,.046*s,.052,.013,.037,.0024,24).rotation.x=PI*.5;
  a.path(book,p.brass,[[.083*s,.053,.014],[.079*s,.074,-.074],[.062*s,.062,-.115]],.0021,7,5);
 }
 a.path(book,p.gilt,[[-.009,.051,.013],[0,.058,.006],[.009,.051,.013]],.0022,10,5);
 a.ao(home,0,.021,.022,1.31,1.97,.82);a.batch(body);
 return {home,body,r:1.459,peak:.129,rate:3.562,point:V(),kind:'wood'}
}
function pony(a){
 const p=a.p,home=a.group(a.panels[5],-.046,0,.577,PI*.535),body=a.group(home);
 const red=a.solid(0x8e241d,.48,.039),cream=p.linen.clone(),inky=a.solid(0x221519,.34);
 cream.color.setHex(0x907451);cream.map=p.stain.map;cream.bumpMap=cream.map;cream.bumpScale=.012;cream.roughness=.84;
 const timber=p.wood,hair=p.stain;
 const amber=a.solid(0xa55e2c,.471);
 // The neck and head are a thick cut board with bevelled, hand-worn edges.
 const profile=new T.Shape();
 profile.moveTo(-.13,.465);profile.bezierCurveTo(-.045,.59,-.015,.888,.12,.923);
 profile.lineTo(.137,.965);profile.lineTo(.153,.922);profile.lineTo(.205,.952);profile.lineTo(.212,.897);
 profile.bezierCurveTo(.246,.847,.282,.843,.377,.76);
 profile.bezierCurveTo(.443,.684,.373,.631,.317,.659);
 profile.bezierCurveTo(.225,.724,.163,.684,.161,.636);
 profile.lineTo(.184,.491);profile.lineTo(-.13,.465);
 const cut=new T.ExtrudeGeometry(profile,{depth:.096,bevelSize:.011,bevelThickness:.012,bevelSegments:4,curveSegments:17});
 const head=a.mesh(body,cream,cut,.055,0,.142,true);head.rotation.y=-PI/2;
 a.ball(body,cream,0,.454,-.006,.135,.151,.351,27);
 for(let k of [-1,1]){
  const s=k*.172;
  bowedRunner(a,body,s,1.274,1.158,.051,red);
  for(const end of [-1,1]){
   const hoof=a.group(body,s*.79,.147,end*.246);
   const leg=a.group(hoof);leg.rotation.x=-.23*end;leg.rotation.z=.063*k;
   a.box(leg,cream,.073,.351,.096,0,.135,0,.025);
   a.box(leg,red,.079,.069,.099,0,.027,0,.013);
   a.box(leg,p.brass,.082,.014,.099,0,.073,0,.004);
   a.ball(body,cream,k*.077,.427,end*.195,.074,.125,.098,17)
  }
  a.box(body,timber,.406,.037,.149,0,.095,k*.238,.012);
  a.ball(body,red,s*.675,.471,0,.032,.117,.166,15);
  a.ball(body,p.gilt,s*.814,.489,.036,.011,.032,.032,12);
  a.ball(body,inky,.065*k,.823,.365,.019,.021,.021,15);
  a.ball(body,p.gilt,.078*k,.829,.371,.007,.007,.008,8);
  a.ball(body,inky,k*.063,.729,.491,.006,.008,.014,9);
  a.path(body,red,[[k*.064,.886,.311],[k*.07,.777,.362],[k*.067,.679,.457]],.0091,14,6);
  a.path(body,p.brass,[[k*.061,.712,.486],[k*.172,.572,.11],[k*.089,.611,-.032]],.0051,14,5);
  a.ring(body,p.gilt,k*.072,.711,.477,.021,.004,13).rotation.y=PI/2;
  for(let j=0;j<8;j++){
   a.ball(body,j%2?hair:amber,.042*k,.881-j*.041,.245-.135*Math.sin(j*.177),.035,.064,.068,12).rotation.x=.376;
   a.ball(body,p.gilt,s,.108+.009*Math.cos(j),.342-j*.097,.013,.013,.014,9)
  }
 }
 a.rod(body,timber,[-.234,.754,.277],[.234,.754,.277],.019,13);
 a.ball(body,hair,0,.59,-.024,.152,.053,.188,21);
 a.ball(body,red,0,.611,-.024,.148,.059,.186,21);
 for(let i=0;i<13;i++){
  const dx=.034*Math.cos(i*1.291),dt=Math.sin(i*1.72)*.063;
  a.path(body,i%3?hair:amber,[[dx,.486,-.288],[dx+.014,.514,-.392],[dx,.361,-.419],[dx+dt,.219+dt,-.468]],.013,17,6)
 }
 a.ao(home,0,.021,-.024,1.06,1.64,.71);a.batch(body);
 return {home,body,r:1.274,peak:.181,rate:4.496,point:V(),kind:'toy'}
}

function handedDown(a){
 const old=teaChair(a),young=pony(a),pair=[old,young],floating=parlourToys(a);
 function setHome(){
  // The opaque stacks take the full width. The horse moves to the
  // corner beneath the other sconce, rather than poking through a bookcase.
  if(a.wing.mode===1){
   a.scene.add(young.home);young.home.position.set(-.335*a.wing.sign,0,4.281);young.home.rotation.y=1.411*a.wing.sign
  }else{
   a.panels[5].add(young.home);young.home.position.set(-.046,0,.638);young.home.rotation.y=PI*.535
  }
 }
 return {old,young,floating,
  enter(){
   setHome();
   const r=rng(a.wing.seed^Math.imul(3885579,a.cycle));
   for(const item of pair){
    item.home.getWorldPosition(item.point);item.angle=item.velocity=item.sounded=0;
    item.current=0;item.trigger=1.7+r()*3.2;item.wasNear=false;item.started=false;item.paused=false;
    item.direction=r()<.52?-1:1;item.next=-3;item.body.rotation.x=0;item.body.position.set(0,0,0)
   }
   floating.enter()
  },
  step(dt){
   if(a.passage||a.dawn||!a.casebook.playing)return;
   for(const item of pair){
    const toy=item===young,near=item.point.distanceTo(a.pos)<(toy?3.68:3.974);
    if(near&&pref.scare&&a.cycle>1&&a.age>1.132){
     item.trigger-=dt;
     if(item.trigger<0||!item.wasNear){
      item.velocity+=item.peak*item.rate*item.direction*(a.cycle===2?.38:.961);
      item.trigger=6.859+3.18*Math.sin(a.t*2.33);item.direction*=-1;item.started=true
     }
    }
    item.wasNear=near;
    if(!item.started)continue;
    // Semi-implicit substeps prevent an unstable runner on slower GPUs.
    const last=item.velocity,n=Math.max(1,Math.ceil(dt*100)),h=dt/n;
    for(let j=0;j<n;j++){
     item.velocity+=(-(item.rate**2)*Math.sin(item.angle)-.88*item.velocity)*h;
     item.angle=clamp(item.angle+item.velocity*h,-item.peak,item.peak)
    }
    if(Math.abs(item.angle)<.00032&&Math.abs(item.velocity)<.00091){item.started=false;item.angle=0}
    const r=item.r,w=item.angle;
    item.body.rotation.x=w;
    item.body.position.set(0,r*(1-Math.cos(w)),r*(w-Math.sin(w)));
    if(last*item.velocity<0&&Math.abs(w)>.017&&a.t>item.next&&near&&pref.scare&&!fx.field?.telling){
     fx.at(toy?'bridle':'rocker',item.point.clone(),(.18+.662*Math.abs(w/item.peak))*(pref.comfort?.57:1),{radius:4.7,sec:1.11,wet:1.23});
     item.sounded++;item.next=a.t+.366
    }
   }
   floating.tick(dt)
  }
 }
}

;

// ---- balloons ----
// The ground balloons are one set of colliding, buoyant objects. The dog
// observes the same walls, but motion is forbidden if any part can be seen.
function parlourToys(a){
 const root=a.group(),dog=a.group(root),mould=a.group(dog),party=a.group(root);
 const helper=new T.Object3D(),scratch=V(),drift=V(),move=V(),qA=V(),qB=V(),goal=V(),past=V(),lease=V();
 const red=0xbf2524;
 const latex=new T.MeshStandardMaterial({color:0xffffff,metalness:.139,roughness:.252});
 latex.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 angle=reflect(-normalize(vViewPosition),normal);
   float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.3);
   float strip=smoothstep(.897,.992,dot(angle,normalize(vec3(-.7,.73,.236))));
   float soft=pow(max(0.,dot(angle,normalize(vec3(.47,.83,-.18)))),19.);
   float pane=step(.084,abs(angle.y-.7))*step(.071,abs(angle.x+.62));
   vec3 cake=diffuseColor.rgb;
   outgoingLight+=cake*(.055+.36*edge+.043*angle.y)+vec3(.22,.13,.067)*edge*.7;
   outgoingLight+=vec3(.546,.754,.91)*strip*(.078+.331*pane)+vec3(.779,.582,.29)*soft*.393;
   #include <opaque_fragment>
  `)
 };
 const wrap=latex.clone();wrap.onBeforeCompile=latex.onBeforeCompile;wrap.color.setHex(0xc31c25);wrap.roughness=.218;
 // Thin stretched connectors pinch where the inflated sections meet.
 const tube=(one,two,girth)=>{
  const A=V(...one),B=V(...two),mid=A.clone().lerp(B,.5),axis=B.clone().sub(A);
  const g=a.group(mould,mid.x,mid.y,mid.z);
  g.quaternion.setFromUnitVectors(up,axis.clone().normalize());
  const l=axis.length();
  const capsule=new T.CapsuleGeometry(girth,Math.max(.002,l-girth*1.78),6,16);
  a.mesh(g,wrap,capsule,0,0,0,true);
  a.cyl(g,wrap,.014,.014,l+.028,0,0,0,8)
 };
 const neck=[0,.114,.112],hip=[0,.106,-.137],poll=[0,.275,.203];
 tube(hip,neck,.054);tube(neck,poll,.058);
 for(let i of [-1,1]){
  tube(hip,[i*.066,-.11,-.134],.049);tube(neck,[i*.067,-.107,.126],.05);
  tube(poll,[i*.063,.429,.136],.049)
 }
 tube(poll,[0,.258,.371],.065);tube(hip,[0,.26,-.233],.038);
 a.ball(mould,wrap,0,.259,.376,.022,.022,.015,14);
 a.cyl(mould,wrap,.027,.009,.028,0,.258,.397,13,true).rotation.x=PI/2;
 a.ball(mould,wrap,0,.275,-.238,.022,.027,.022,12);
 a.path(mould,a.p.brass,[[0,.068,0],[.012,-.124,.009],[-.024,-.287,.049],[.014,-.569,-.031],[.048,-.781,.051]],.0023,34,4);
 a.batch(mould);
 const dogShade=a.ao(root,0,.018,0,.91,1.165,.537);
 const egg=new T.SphereGeometry(1,22,15),node=egg.attributes.position;
 for(let i=0;i<node.count;i++){
  const v=node.getY(i),f=.977+.147*v-.084*v*v;
  node.setXYZ(i,node.getX(i)*f,1.184*v-.195*(1-v*v),node.getZ(i)*f)
 }
 egg.computeVertexNormals();
 const hues=[0x923636,0x579188,0x874737,0xe2ba67,0x558098,0xebe7cd,0xaf3434,0x762d45];
 const max=38,units=Array.from({length:max},(_,i)=>({p:V(),v:V(),k:i*.6912,rad:0,theta:0,rot:0,bend:0}));
 const bubbles=a.instances(party,egg,latex,max,(o,i)=>hues[(i*3)%hues.length]);
 const lips=a.instances(party,new T.CylinderGeometry(.032,.094,.152,9,1,true),latex,max,(o,i)=>hues[(i*3)%hues.length]);
 const mat=new T.MeshBasicMaterial({map:a.soft,depthWrite:false,transparent:true,opacity:.634,color:0x030103});
 const shadows=a.instances(party,new T.PlaneGeometry(),mat,max,()=>null);
 for(let inst of [bubbles,lips,shadows]){inst.frustumCulled=false;inst.instanceMatrix.setUsage(T.DynamicDrawUsage)}
 let total=0,phase=0,prev=0,isVisible=false,near=0,clock=0,limit=0,spin=0,steps=0,level=0,chirp=0,click=0;
 let trail=[],idx=0;
 const blocked=(p,r)=>{
  if(!a.wing.fits(p,r))return true;
  // oak bench, the radio and the trunk are set back into the skirting.
  const u=a.wing.sign*p.x;
  return u>2.17&&p.z> -6.216-r&&u>5.44&&u<7.96
 };
 const ballPos=(o,i,sign,random)=>{
  o.rad=.088+.12*random();o.theta=random()*TAU;o.bend=random()*TAU;
  const v=o.p;
  for(let m=0;m<80;m++){
   v.x=sign*(random()-.5)*2.267;
   v.z=i%4===0?9.053-16.83*random():8.162-random()*7.211;
   if(i%5===1){v.x=sign*(1.4+random()*8.41);v.z=-6.98+1.729*(random()-.5)}
   if(!blocked(v,o.rad*.596)&&!units.slice(0,i).some(t=>t.p.distanceTo(v)<(o.rad+t.rad)*.951))break
  }
  v.y=0;o.v.set(.038*Math.cos(o.k),0,.021*Math.sin(o.k));o.rot=0
 };
 function paint(dt){
  for(let i=0;i<total;i++){
   const o=units[i],u=o.p,g=o.rad;
   const y=(a.drowned.visible||a.puddle.wet(u.x,u.z)?a.puddle.height:.019)+.004;
   helper.position.set(u.x,y+g*.931+(.003*level+.0017)*Math.sin(o.bend+phase)+o.rot,u.z);
   helper.rotation.set(1.261+.087*Math.cos(o.k+phase*1.31)+o.bend*.033,o.theta,-.091+.064*Math.sin(o.k+phase*1.642),'YXZ');
   helper.scale.setScalar(g);helper.updateMatrix();bubbles.setMatrixAt(i,helper.matrix);
   helper.translateY(-1.194*g);helper.updateMatrix();lips.setMatrixAt(i,helper.matrix);
   helper.position.set(u.x,y,u.z);helper.scale.set(g*3.319,g*3.622,1);helper.rotation.set(-PI/2,0,0);helper.updateMatrix();shadows.setMatrixAt(i,helper.matrix)
  }
  for(const p of [bubbles,lips,shadows]){p.count=total;p.instanceMatrix.needsUpdate=true}
 }
 function push(u,v,r){
  qA.copy(u);qA.x+=v.x;
  if(blocked(qA,r))v.x*=-.36;else u.x=qA.x;
  qA.copy(u);qA.z+=v.z;
  if(blocked(qA,r))v.z*=-.36;else u.z=qA.z
 }
 function slide(st){
  const damp=Math.exp(-st*1.85);
  for(let i=0;i<total;i++){
   const o=units[i],p=o.p,g=o.rad,v=o.v;
   v.multiplyScalar(damp);o.rot*=Math.exp(-st*4.152);
   const gust=st*(.046+.022*Math.sin(phase*1.014+o.k));
   v.x+=gust*Math.cos(o.k+phase*.52);v.z+=gust*Math.sin(o.k+phase*.472);
   const dist=p.distanceTo(a.pos),sp=.346+o.rad;
   if(dist<sp&&dist>.0002){
    qA.subVectors(p,a.pos).multiplyScalar(1/dist);
    const mass=Math.max(.136,1-dist/sp)+a.look*.72;
    v.addScaledVector(qA,mass);v.clampLength(0,1.49);
    if(a.look>.31){o.rot=.037;if(a.t>click){click=a.t+.63;fx.at('latex',p.clone(),.442,{sec:.518,radius:2.7})}}
   }
   for(let j=0;j<i;j++){
    const u=units[j],gap=g+u.rad;
    const d=p.distanceToSquared(u.p);if(d>=gap*gap||d<.00001)continue;
    const R=Math.sqrt(d);qA.subVectors(p,u.p).multiplyScalar((gap-R)*.46/R);
    v.addScaledVector(qA,7.15);u.v.addScaledVector(qA,-7.15)
   }
   const speed=v.length();
   if(speed>.071)o.theta+=Math.sin(Math.atan2(v.x,v.z)-o.theta)*st*3.84;
   o.bend=mod(o.bend+st*speed/g,TAU);
   qB.copy(v).multiplyScalar(st);push(p,qB,g*.598);v.copy(qB).multiplyScalar(1/st)
  }
 }
 function observed(p=dog.position){
  if(!dog.visible||a.darkroom.isIn(a.pos))return false;
  qA.copy(p);qA.y+=.108;
  const r=.41;
  scratch.copy(qA).applyMatrix4(a.cam.matrixWorldInverse);
  const span=-scratch.z,angle=Math.tan(a.cam.fov*deg*.5);
  if(span>-.327&&Math.abs(scratch.y)<angle*span+r*1.22&&
     Math.abs(scratch.x)<angle*a.cam.aspect*span+r*1.22&&a.wing.sight(qA))return true;
  return a.silver.observes(qA,r)
 }
 function stalk(dt){
  const p=dog.position,dist=Math.hypot(a.pos.x-p.x,a.pos.z-p.z);
  // Test both ends of a step. In particular a pan must not reveal the last
  // few centimetres of movement as it crosses the edge of the image.
  isVisible=observed();
  if(isVisible||a.darkroom.isIn(a.pos)||a.age<2.966)return;
  prev+=dt;
  if(dist<1.316)return;
  scratch.copy(p);scratch.y=0;
  if(prev>limit||idx>=trail.length){
   trail=a.wing.route(scratch,a.pos);
   idx=0;prev=0;limit=.52;
   if(!trail.length)limit=1.11
  }
  while(idx<trail.length&&scratch.distanceTo(trail[idx])<.115)idx++;
  if(idx>=trail.length)return;
  goal.copy(trail[idx]);goal.y=0;
  drift.subVectors(goal,scratch);
  const radius=Math.hypot(goal.x-p.x,goal.z-p.z);
  const ds=Math.min(dt*(dist>4?1.227:.683),radius);
  drift.setLength(ds);
  past.copy(p);move.set(p.x,0,p.z);push(move,drift,.027);
  move.y=1.043+.13*Math.sin(phase*.871);
  if(observed(move))return;
  p.copy(move);dog.rotation.y=Math.atan2(a.pos.x-p.x,a.pos.z-p.z)+.362*Math.cos(phase);
  dog.rotation.z=.067*Math.cos(phase);
  steps+=Math.hypot(p.x-past.x,p.z-past.z);
  dogShade.position.set(p.x,(a.drowned.visible?a.puddle.height:.021)+.006,p.z);
  if(a.t>chirp&&dist<5.8&&!fx.field?.telling){
   fx.at('latex',p.clone(),.411,{radius:3.88,wet:1.132,sec:.6});chirp=a.t+1.53
  }
 }
 return {root,dog,units,party,observed,get steps(){return steps},get count(){return total},get seen(){return isVisible},
  enter(override){
   const turn=a.cycle,r=rng(a.wing.seed^Math.imul(0x13e7c2d7,turn));
   const first=3+Math.floor(rng(a.wing.seed^0xd24de69a)()*2);
   const show=override!=null?override:!!pref.scare&&(turn===first||turn>4&&turn%3===1||turn>6&&r()>.68);
   root.visible=show;dog.visible=dogShade.visible=party.visible=show;
   total=show?Math.min(max,25+Math.floor(14*r())):0;
   steps=chirp=phase=clock=limit=prev=idx=click=0;trail=[];isVisible=false;
   if(!show)return;
   const sign=a.wing.sign;
   for(let i=0;i<total;i++)ballPos(units[i],i,sign,r);
   dog.position.copy(a.wing.reversed?V(6.84*sign,1.043,-6.87):V(-.276*sign,1.043,5.16));
   dog.rotation.set(.045,(a.wing.reversed?1.22*sign:.762),-.082);
   dogShade.position.set(dog.position.x,(a.drowned.visible?a.puddle.height:.021)+.004,dog.position.z);paint(0)
  },
  tick(dt){
   if(!root.visible)return;
   if(!pref.scare){root.visible=false;return}
   dt=clamp(dt,0,.073);phase+=dt;
   const n=Math.ceil(dt/.023);
   for(let j=0;j<n;j++)slide(dt/n);
   paint(dt);stalk(dt)
  }
 }
}

;

// ---- spindle ----
// A small thread under the main web. Its top edge is attached in web
// coordinates. The bob hangs in world gravity, even in a reflected room.
function webKeeper(a,bundle,index){
 const {hub,w,h}=bundle;
 const stem=a.group(hub,.113*w,.074*h,.142),sling=a.group(stem),body=a.group(sling);
 const silk=new T.Line(new T.BufferGeometry().setFromPoints([V(),V(0,-1,0)]),
  new T.LineBasicMaterial({color:0xcccabd,transparent:true,opacity:.476,depthWrite:false}));
 stem.add(silk);
 const wet=a.solid(0x211917,.264,.137),heel=a.solid(0x775540,.503,.103),ochre=a.solid(0x9a7039,.64),rim=a.solid(0x171019,.522);
 const bodyPaint=a.group(body);
 a.ball(bodyPaint,wet,0,.023,0,.022,.031,.018,16);
 a.ball(bodyPaint,rim,0,-.014,.002,.015,.016,.013,12);
 for(const s of [-1,1]){
  a.ball(bodyPaint,heel,s*.011,-.027,.004,.005,.007,.004,8);
  for(let i=0;i<3;i++){
   const x=(.001+.0017*i);
   a.ball(bodyPaint,ochre,s*(.009+.0024*Math.sin(i*2)),.024+i*.009,.013-.001*i,x*.66,.0041,.0031,7);
   a.ball(bodyPaint,i===1?a.basic(0xe0cfa1):wet,s*(.004+.003*i),-.021+i*.0017,.014-.0012*i,.00146,.00126,.00111,7)
  }
 }
 a.batch(bodyPaint);
 const legs=[];
 for(const s of [-1,1])for(let j=0;j<4;j++){
   const limb=a.group(body,s*.009,-.019+.007*j,0);
   const y=[-.056,-.025,.029,.056][j],k=[.062,.048,.051,.065][j];
   const knee=[s*(k-.014),y*.53,-.015],joint=[s*k,y,-.032],tip=[s*(k+.004),y*1.32,-.041];
   a.rod(limb,wet,[0,0,0],knee,.00253,7);
   a.rod(limb,heel,knee,joint,.00184,6);a.rod(limb,rim,joint,tip,.00114,6);
   a.ball(limb,wet,...knee,.00367,.00374,.00381,6);
   a.batch(limb);legs.push({limb,s,j})
 }
 let height=0,tension=0,afraid=0,wait=0,pulse=0;
 const eye=V(),dir=V(),target=V(),p=V(),vector=V(),down=V(0,-1,0),twist=new T.Quaternion();
 const keeper={
  stem,get height(){return height},get fear(){return afraid},
  reset(){height=tension=afraid=wait=pulse=0;stem.visible=false},
  update(dt,t,depth){
   if(a.cycle<3||a.passage){stem.visible=false;return}
   stem.position.z=depth+.026;stem.getWorldPosition(eye);
   const d=eye.distanceTo(a.cam.position);
   if(d>6.12){stem.visible=false;return}
   stem.visible=true;
   a.cam.getWorldDirection(dir);sling.getWorldPosition(target);
   const gaze=a.lamp&&dir.dot(target.sub(a.cam.position).normalize())>.971&&d<3.377;
   afraid=damp(afraid,gaze?1:0,4,dt);
   if(afraid>.733){wait=1.847;pulse=.263}
   wait=Math.max(0,wait-dt);pulse=Math.max(0,pulse-dt);
   const drift=.75+.24*Math.sin(.73*t+index*2.05);
   const reach=smooth((5.57-d)/2.37)*(.591+.23*(index===0?1:.3));
   const fully=.017+reach*drift*(wait<=0?1:.064);
   const rate=wait>0?14:3.8;
   const z=height-fully,dx=tension+rate*z,decay=Math.exp(-rate*dt);
   height=clamp(fully+(z+dx*dt)*decay,0,.938);tension=(tension-rate*dx*dt)*decay;
   // Damped pendulum follows the shared draft, with a small tug when climbing.
   const force=a.air?.power||.37;
   p.set(.127*force*Math.cos(2.5*t+index),-1,.082*Math.sin(3.32*t)+.069*pulse).normalize();
   stem.getWorldQuaternion(twist).invert();vector.copy(p).applyQuaternion(twist);
   silk.scale.y=height;silk.quaternion.setFromUnitVectors(down,vector);
   sling.position.copy(vector).multiplyScalar(height);
   body.rotation.set(-.07+.184*Math.cos(2.42*t),.798*Math.cos(t*.84+index),.127*Math.sin(1.84*t));
   body.scale.setScalar(index===0?1.24:.813);
   for(const {limb,s,j}of legs){
    const grip=Math.min(.3,.047+.271*Math.abs(tension));
    limb.rotation.z=s*(grip*Math.sin(t*(pulse?32:10.7)+j*2.673+s)+.18*pulse);
    limb.rotation.y=s*.183*Math.cos(t*6.27-j*2.4+s)
   }
  }
 };
 return keeper
}

// Ferns emerge from wet seams, then fold their pinnae together under a
// sustained beam of light. Each bed has two instanced meshes, updated nearby.
function wallBracken(a){
 const all=[],r=rng(164932);
 const leaf=veilGrid(9,4,(t,v)=>{
   const x=t-.001,h=Math.sin(PI*(t*.956+.028))**.642,side=(v-.5)*2;
   return [x,side*h*.185+.056*t*t,(.104-.099*side*side)*h+.061*t*t+.012*Math.sin(t*18)]
 });
 const colors=[],p=leaf.attributes.position,u=leaf.attributes.uv;
 for(let i=0;i<p.count;i++){
   const axis=1-Math.abs(u.getY(i)*2-1),k=u.getX(i);
   const venation=(axis>.97?.47:.032)+.161*Math.abs(Math.cos(13*k+1.37*axis));
   colors.push(.173+.492*k+venation,.463+.392*k+venation,.231+.287*k+venation*.7)
 }
 leaf.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const shaft=new T.CylinderGeometry(.006,.007,1,5),bark=a.solid(0x4c6e42,.72);
 const frond=new T.MeshStandardMaterial({vertexColors:true,color:0x97c157,side:T.DoubleSide,roughness:.398,metalness:.087,emissive:0x041006});
 const point=V(),sight=V(),aim=V(),base=V(),out=V(),q=V(),v=new T.Object3D();
 let last=0,press=0;
 const count=8,segments=13;
 for(const [i,panel]of [a.panels[0],a.panels[5],a.lampBay].entries()){
  const g=a.moving(a.group(panel,i===2?.917:-.733,.989,.116));
  const stems=a.instances(g,shaft,bark,count*segments,()=>{}),blades=a.instances(g,leaf,frond,count*segments*2,()=>{});
  const geometry=new T.BufferGeometry(),sp=new Float32Array(36*3);
  geometry.setAttribute('position',new T.BufferAttribute(sp,3));
  const pollen=a.set(new T.Points(geometry,new T.PointsMaterial({size:.024,map:a.bloom,color:0xb7fa79,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.82})),g);
  for(const k of [stems,blades,pollen]){k.frustumCulled=false;k.receiveShadow=false}
  const fans=Array.from({length:count},(_,k)=>({
   offset:(r()-.5)*.24,rho:1.336*(2*k/(count-1)-1),t:r()*6.283,size:.407+.387*r(),sag:.841+.337*r()
  }));
  all.push({g,fans,stems,blades,sp,pollen,heat:0,bloom:0,hit:0,eye:V()})
 }
 function reset(){
  for(const b of all){b.g.visible=false;b.heat=0;b.hit=0;b.bloom=0}
  last=press=0
 }
 function update(dt){
  const t=a.t;
  if(!a.season.active||!pref.scare||a.passage||a.dawn||!['tendrils','meres'].includes(a.season.id)){
   if(last)reset();
   return
  }
  if(t-last<.033&&t>=last)return;
  dt=clamp(t-last,.013,.087);last=t;
  a.cam.getWorldDirection(aim);
  for(const [i,b]of all.entries()){
   const {g,stems,fans,blades,pollen,sp}=b;
   const opening=smooth((a.season.clock-1.43-i*.741)/3.49);
   g.getWorldPosition(b.eye);point.copy(b.eye);point.y+=.347;
   const distance=point.distanceTo(a.cam.position);
   g.visible=opening>.014&&distance<7.78;
   if(!g.visible)continue;
   const incidence=sight.subVectors(point,a.cam.position).normalize().dot(aim);
   const lit=a.lamp?smooth((incidence-.919)/.069)*(1-smooth((distance-2.181)/1.462)):0;
   const before=b.heat;
   b.heat=damp(b.heat,lit,lit>b.heat?4.167:1.18,dt);
   if(b.heat>.492&&before<=.492){
    if(t>press&&!fx.field?.telling){fx.at('leaf',b.eye.clone(),.514,{radius:2.8,wet:.659,sec:1.87});press=t+2.398}
    b.hit=t
   }
   b.bloom=opening;
   const w=a.air?.power||0,breath=Math.sin(.726*t+i*.91);
   v.scale.set(1,1,1);
   for(let k=0;k<count;k++){
    const fan=fans[k],seed=fan.t,extent=fan.size*opening,
      curl=b.heat*(1+.24*Math.sin(seed)),len=extent/segments,roll=fan.rho+.042*w*Math.sin(t*1.76+seed);
    base.set(fan.offset,0,0);
    for(let j=0;j<segments;j++){
     const u0=(j+.5)/segments;
     const phi=roll*(.78+.38*u0)+.081*Math.sin(3*u0+t*.943+seed);
     const fall=.036+u0**2*(.942+fan.sag*.269-.42*curl)+.056*breath;
     out.set(len*Math.sin(phi)*Math.cos(fall),len*Math.cos(phi)*Math.cos(fall),len*Math.sin(fall));
     v.position.copy(base).addScaledVector(out,.5);v.scale.set(opening,len*1.024,opening);
     v.quaternion.setFromUnitVectors(up,q.copy(out).normalize());v.updateMatrix();stems.setMatrixAt(k*segments+j,v.matrix);
     for(const s of [-1,1]){
      const scale=Math.pow(Math.max(0,Math.sin(PI*u0)),.629)*extent*(.126+.076*(1-u0));
      v.position.copy(base).addScaledVector(out,s>0?.73:.393);
      v.rotation.set(fall+.132*Math.sin(1.871*t+seed),-s*(.062+curl*1.152),-phi+(s<0?PI-.311:.311)+s*curl*.462,'ZXY');
      v.scale.setScalar(Math.max(.0001,scale));
      v.updateMatrix();blades.setMatrixAt(k*2*segments+2*j+(s===1?1:0),v.matrix)
     }
     base.add(out)
    }
   }
   stems.instanceMatrix.needsUpdate=blades.instanceMatrix.needsUpdate=true;
   const phase=b.hit&&t-b.hit<2.421?t-b.hit:9;
   pollen.material.opacity=(.418+.341*breath)*(1-b.heat*.627)+.713*(1-smooth(phase/2.421));
   for(let k=0;k<36;k++){
    const f=k*6.6271,u=(k*.618+t*.197)%1;
    const puff=phase<2.421?Math.sin(phase*PI/2.421):0;
    sp[k*3]=Math.sin(f+t*.381+u)*(.38+.26*u+.19*puff);
    sp[k*3+1]=.17+u*.848+puff*.313+Math.sin(f*4+.53*t)*.087;
    sp[k*3+2]=.134+.147*(1+Math.cos(f*3.41-t*.714))+.22*puff
   }
   pollen.geometry.attributes.position.needsUpdate=true
  }
 }
 reset();return {update,reset,all}
}

;

// ---- tenants ----
// Quiet changes at hand height, independent of the hall's story triggers.
// The first tour belongs to an ordinary household. No jump cut to a swarm.
function infestation(seed,n){
 if(n<2)return [];
 const j=Math.floor((n-2)/4),i=(n-2)%4;
 function draw(round){
  const deck=['silk','mouse','moth','larvae'];
  const r=rng(seed^Math.imul(0x6152f5d,round+1));
  for(let k=3;k>0;k--){
   const take=Math.floor(r()*(k+1));[deck[take],deck[k]]=[deck[k],deck[take]]
  }
  if(!round){
   const first=r()>.5?'silk':'mouse',index=deck.indexOf(first);
   [deck[index],deck[0]]=[deck[0],deck[index]]
  }
  return deck
 }
 const deck=draw(j);
 // Swap only the first slots; the last slot stays stable on resume.
 if(j>0&&deck[0]===draw(j-1)[3])[deck[0],deck[1]]=[deck[1],deck[0]];
 const pair=j>0&&(i===1||i===2)&&rng(seed^Math.imul(n,0x7835185))()>.42;
 return pair?[deck[i],deck[(i+2)%4]]:[deck[i]]
}
function tenantsOf(a){
 const stock={silk:spiderSilk,mouse:underfoot,moth:nightMoths,larvae:paperWorms},cache=new Map();
 const colony={
  list:[],cache,
  enter(chosen=infestation(a.wing.seed,a.cycle)){
   colony.grove?.reset();
   for(const z of cache.values()){z.g.visible=false;z.hide?.()}
   colony.list=pref.scare?chosen:[];
   for(const k of colony.list){
    if(!cache.has(k))cache.set(k,stock[k](a));
    const item=cache.get(k),seed=rng(a.wing.seed^Math.imul(a.cycle,4113796));
    item.g.visible=true;item.enter?.(seed)
   }
  },
  advance(dt){
   if(!a.casebook.playing)return;
   if(a.season.active&&['tendrils','meres'].includes(a.season.id)&&!colony.grove)colony.grove=wallBracken(a);
   colony.grove?.update(dt);
   if(!colony.list.length)return;
   if(!pref.scare||a.dawn){colony.enter([]);return}
   for(const k of colony.list)cache.get(k).tick(dt)
  }
 };
 return colony
}
function spiderSilk(a){
 const g=a.group(),bundles=[],seed=rng(1071189);
 // A broken, eccentric orb web, stretched between the skirting, lintels
 // and frame. Its anchors stay still, its centre responds to the draft.
 function warp(c,w,h,i){
  const r=rng(2789+1161*i);
  c.lineCap='round';c.lineJoin='round';
  const nodes=[],x0=w*(.28+r()*.35),y0=h*(.24+r()*.29);
  function strand(x,y,X,Y,tension,opacity,width){
   c.strokeStyle='rgba(243,239,225,'+opacity+')';c.lineWidth=width;
   c.beginPath();c.moveTo(x,y);c.quadraticCurveTo((x+X)*.5+(r()-.5)*.19*tension,(y+Y)*.5+tension,X,Y);c.stroke()
  }
  for(let j=0;j<24;j++){
   let t=(j+.192+r()*.432)*TAU/24,dx=Math.cos(t),dy=Math.sin(t);
   let L=Math.min((dx<0?-x0:w-x0)/dx,(dy<0?-y0:h-y0)/dy);
   nodes.push([x0+dx*L,y0+dy*L]);
   strand(x0,y0,x0+dx*L,y0+dy*L,r()*16,.455+.417*r(),1.457+r())
  }
  const at=(j,n)=>{
   const edge=nodes[(j+24)%24],q=n*(.914+.081*Math.cos(j+.973*n));
   return [x0+(edge[0]-x0)*q,y0+(edge[1]-y0)*q]
  };
  let q=.024;
  for(let k=0;k<25;k++){
   q+=.023+r()*.037;
   const split=r()*24;
   for(let j=0;j<24;j++){
    if(Math.abs(j-split)<2.147||r()<.049)continue;
    const [x,y]=at(j,q),[X,Y]=at(j+1,q);
    strand(x,y,X,Y,q*(13+r()*23),.211+.441*r(),.891+.915*r());
    if(r()>.863){
     c.fillStyle='#fafaecc4';c.beginPath();c.arc(x,y,1+r()*1.264,0,TAU);c.fill()
    }
   }
  }
  for(let i=0;i<265;i++){
   const x=w*r(),y=h*r();
   if(Math.abs(w*.5-x)<w*.297&&Math.abs(h*.5-y)<h*.363)continue;
   strand(x,y,x+w*(r()-.5)*.394,y+h*(r()-.5)*.313,r()*19,.131+r()*.52,.727+r())
  }
 }
 const mats=[0,1,2].map((k)=>{
  const tex=paint(1024,768,(c,w,h)=>warp(c,w,h,k));
  const mat=new T.MeshStandardMaterial({map:tex,transparent:true,side:T.DoubleSide,color:0x9eb2bc,emissive:0x20272e,
     roughness:.384,metalness:.081,depthWrite:false,alphaTest:.009});
  mat.forceSinglePass=true;return mat
 });
 const wet=new T.MeshStandardMaterial({color:0xc4cabe,emissive:0x18262d,roughness:.114,metalness:.238});
 for(let k=0;k<19;k++){
  const main=k<5,hub=a.group(g),w=main?1.627+.528*seed():.37+.916*seed(),h=w*(.731+seed()*.316);
  const shape=new T.PlaneGeometry(w,h,23,16),pts=shape.attributes.position;
  const web=a.mesh(hub,mats[k%3],shape);web.receiveShadow=false;
  const rosary=a.instances(hub,new T.SphereGeometry(1,7,4),wet,main?29:9,(o,j)=>{
   const x=(seed()-.5)*.862*w,y=.322*h*(.53*Math.cos(j*.253)+.43*Math.cos(j*1.525));
   const size=(.0015+seed()*.0037)*Math.min(w,1.58);
   o.scale.set(size*.843,size*1.26,size);
   o.position.set(x,y,.026+.15*(1-4*x*x/w/w)*(1-4*y*y/h/h))
  });
  let bias=seed();
  bundles.push({hub,web,shape,pts,rosary,main,bias,w,h})
 }
 const scratches=[a.panels[0],a.portraitBay,a.doorBay,a.radioBay,a.phoneBay,a.startBay,a.benchBay,a.lampBay,a.deskBay];
 const keepers=[0,2,4].map(i=>webKeeper(a,bundles[i],i));
 keepers.forEach((w,i)=>bundles[[0,2,4][i]].keeper=w);
 return {g,bundles,keepers,
  enter(r){
   keepers.forEach(w=>w.reset());
   for(let i=0;i<bundles.length;i++){
    const {hub,w,h,main}=bundles[i],side=i%2?1:-1;
    const bay=scratches[main?i:(i-5)%scratches.length];bay.updateWorldMatrix(true,false);
    hub.matrixAutoUpdate=true;
    const high=i<=13?3.463:1.566;
    const u=(bay.userData.width*.48-w*.495);
    hub.position.set(u*side,high-h*.518,main?.231:.126);hub.rotation.set(.036,side*.179,side*(r()-.5)*.11);
    hub.updateMatrix();hub.matrix.premultiply(bay.matrixWorld);hub.matrixAutoUpdate=false;hub.matrixWorldNeedsUpdate=true;
    hub.visible=a.cycle>2||i===0||i===6||i===9
   }
  },
  tick(dt){
   const t=a.t;
   for(const {pts,bias,shape,hub,rosary,w,h,keeper}of bundles){
    if(!hub.visible)continue;
    const power=a.air?.power||.36;
    const depth=.103+.047*power+.046*power*Math.sin(t*1.77+bias*12.1);
    rosary.scale.z=depth/.15;keeper?.update(dt,t,depth);
    for(let i=0;i<pts.count;i++){
     const u=pts.getX(i)/w,v=pts.getY(i)/h;
     const f=(1-4*u*u)*(1-4*v*v);
     pts.setZ(i,.008+f*(depth+.026*Math.cos(9.07*u+13.1*v+t*1.85)))
    }
    pts.needsUpdate=true
   }
  }
 }
}

function nightMoths(a){
 const r=rng(896713);
 const g=a.group(),texture=paint(384,384,(c,w,h)=>{
  const grad=c.createRadialGradient(15,218,7,199,148,245);
  grad.addColorStop(0,'#584337');grad.addColorStop(.41,'#cec5ae');grad.addColorStop(.79,'#f0deb3');grad.addColorStop(.95,'#715944');grad.addColorStop(1,'#40322d');
  c.fillStyle=grad;c.beginPath();c.moveTo(2,211);c.quadraticCurveTo(168,39,371,12);
  c.bezierCurveTo(388,115,313,263,257,252);c.bezierCurveTo(274,358,73,403,2,251);c.fill();
  c.clip();
  for(let j=0;j<17;j++){
   c.beginPath();c.moveTo(12,218);c.quadraticCurveTo(122,92+j*17,402-j*9,16+j*28);
   c.strokeStyle=j%3?'#57382747':'#3c332493';c.lineWidth=2+j%3;c.stroke()
  }
  for(let j=0;j<8;j++){
   c.beginPath();c.moveTo(371-j*10,2);for(let k=0;k<32;k++)c.lineTo(367-j*10-k*k*.243-10*Math.sin(k*3),k*13);
   c.strokeStyle='#50321c78';c.lineWidth=j%3?3:8;c.stroke()
  }
  for(const [x,y,l]of [[237,143,42],[137,281,27]])for(let i=0;i<4;i++){
   c.fillStyle=['#725035','#cea15b','#221625','#f2cd7b'][i];c.beginPath();
   c.arc(x+2*i,y-2*i,l*[1,.836,.637,.136][i],0,TAU);c.fill()
  }
  grain(c,w,h,59,75182)
 });
 const membrane=new T.MeshStandardMaterial({map:texture,roughness:.727,alphaTest:.347,color:0xcdc29b,side:T.DoubleSide,emissive:0x1b1310});
 const wing=new T.PlaneGeometry(1,1.046,6,7);wing.translate(.49,.035,0);
 const body=new T.SphereGeometry(1,8,6);
 const n=42,creature=new T.InstancedMesh(body,a.solid(0x30201a,.68),n);
 const pair=new T.InstancedMesh(wing,membrane,n*2);
 for(const obj of [pair,creature]){
  g.add(obj);obj.frustumCulled=false;obj.instanceMatrix.setUsage(T.DynamicDrawUsage);
  obj.castShadow=true;obj.receiveShadow=true
 }
 const model=new T.Object3D(),leaf=new T.Object3D(),tmp=new T.Matrix4();
 const moths=Array.from({length:n},(_,i)=>({theta:r()*TAU,s:.019+r()*.03,rate:1.264+2.081*r(),t:r()*211,high:.09+.436*r(),
   dist:.078+.24*r(),lit:i%4===0,base:r()*.33,freq:41+r()*52,side:i%2?1:-1}));
 const goal=V(),pos=V(),dir=V(),spot=V();
 let approach=0,moment=0,knob=null,joining=0;
 return {g,get state(){return [approach,joining,knob]},enter(){
  knob=a.doors.find(o=>o.key==='exit').knob;knob.add(g);
  g.position.set(.537,1.067,.212);approach=moment=joining=0
 },
 tick(dt){
  g.getWorldPosition(pos);
  if(pos.distanceToSquared(a.cam.position)>57.66){g.visible=false;return}
  g.visible=true;
  const t=a.t;
  const sq=pos.distanceTo(a.cam.position);
  const axis=dir.subVectors(pos,a.cam.position).normalize();
  a.cam.getWorldDirection(goal);
  const point=a.lamp&&sq<3.652&&axis.dot(goal)>.886;
  const flame=a.power.lit&&sq<2.476&&!a.passage;
  g.worldToLocal(spot.copy(a.cam.position).addScaledVector(goal,Math.max(.84,sq-.622)));
  if(flame){a.wash.getWorldPosition(spot);g.worldToLocal(spot);spot.y+=.163}
  approach=damp(approach,sq<1.36||a.passage?1:0,5,dt);
  joining=damp(joining,point?.86:flame?.725:0,3.6,dt);
  if(!fx.field?.telling&&a.t>moment&&sq<3.71){
   moment=a.t+1.12+1.81*(1-joining);
   fx.at("flutter",pos.clone(),.532+.167*joining,{radius:3.8,open:8127,sec:.87,wet:1.124})
  }
  let j=0;
  for(let o of moths){
   const d=t*o.rate*o.side+o.t;
   const mid=(.26+.74*(.5+.5*Math.cos(d*.568+o.theta)));
   const r=o.dist*(.65+mid)+.641*approach;
   const x=r*Math.cos(d)+.077*Math.sin(d*1.39);
   const y=.064+o.high*(.61+mid)*Math.sin(d*1.171)+.645*approach+.083*Math.cos(d);
   const z=.027+o.base*(1+.797*Math.sin(d*1.816));
   const f=o.lit?joining:0;
   model.position.set(x+f*clamp(spot.x,-.521,.21),y+f*clamp(spot.y,.1,.893),z+f*clamp(spot.z,.061,.682));
   model.position.z=Math.min(model.position.z,Math.max(.056,sq-.32));
   if(model.position.x> .128&&model.position.z<.172)model.position.x=.128;
   if(!o.lit&&mid<.34&&approach<.016){
    model.position.set(Math.min(.07,x),y,-.095+.057*smooth((mid-.26)/.08))
   }
   // Keep the flock in front of the brass handle.
   const dx=model.position.x-.013,dy=model.position.y-.003;
   const h2=(.074+o.s*.47)**2-dx*dx-dy*dy;
   if(h2>0)model.position.z=Math.max(model.position.z,-.032+1.33*Math.sqrt(h2));
   model.rotation.set(.232*Math.sin(d*2),.496*Math.cos(d),-o.side*d+o.theta);
   model.scale.setScalar(o.s);
   model.updateMatrix();leaf.rotation.set(0,0,0);leaf.scale.set(.105,.53,.133);leaf.updateMatrix();
   creature.setMatrixAt(j,tmp.multiplyMatrices(model.matrix,leaf.matrix));
   for(let h=0;h<2;h++){
    const turn=.728+.619*Math.sin(t*o.freq+o.theta);
    leaf.rotation.set(.086,(h===0?-turn:PI+turn),0);leaf.scale.setScalar(1);leaf.updateMatrix();
    pair.setMatrixAt(2*j+h,tmp.multiplyMatrices(model.matrix,leaf.matrix))
   }
   j++
  }
  pair.instanceMatrix.needsUpdate=creature.instanceMatrix.needsUpdate=true
 }}
}
function paperWorms(a){
 const g=a.group(),r=rng(131158),sets=[];
 const n=51,links=10,unit=new T.Object3D(),sample=V(),v=V(),last=V(),beam=V(),dir=V(),origin=V();
 const palette=[0x967d58,0xb29a77,0xada27f,0xc7aa76,0xa58572];
 const cuticle=new T.MeshStandardMaterial({color:0xffffff,roughness:.334,metalness:.06});
 for(let k=0;k<2;k++){
  const tray=a.group(g);
  const mesh=a.instances(tray,new T.SphereGeometry(1,8,5),cuticle,n*links,(q,i)=>i%links===links-1?0x341a14:palette[Math.floor(i/links)%palette.length]);
  mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  let records=[];
  for(let i=0;i<n;i++)records.push({s:r(),z:r()*.119-.24,pos:r(),h:.005+r()*.006,arc:r()*5.88,
   w:r()*4.326,speed:4.49+r()*4.951,rr:r()*.003+.0037});
  sets.push({tray,mesh,records,buried:false,locker:null})
 }
 let lastLit=-1,which=[];
 return {g,sets,get drawers(){return which},hide(){for(let item of sets)item.tray.visible=false},
  enter(){
   which=a.lockers.map((l,i)=>i).filter(i=>i!==a.power.hallIndex);
   lastLit=-1;
   sets.forEach((item,k)=>{
    const i=which[k],l=a.lockers[i];
    item.buried=false;item.locker=l;l.slot.add(item.tray);item.tray.visible=false;
    for(let o of item.records){o.x=(o.pos-.5)*(l.inside*2-.074);o.startle=0}
   })
  },
  tick(dt){
   for(let item of sets){
    const l=item.locker;item.tray.visible=l.amount>.263;
    if(!item.tray.visible){item.buried=false;continue}
    if(l.amount>.779&&!item.buried&&a.t>lastLit){
     item.buried=true;lastLit=a.t+1.96;
     fx.at('slither',l.slot.getWorldPosition(sample).clone(),.682,{radius:2.76,wet:.781,sec:1.78})
    }
    // Find the beam in the moving drawer. Larvae retreat towards its dark recess.
    a.cam.getWorldPosition(origin);a.cam.getWorldDirection(dir);
    beam.copy(dir).add(origin);l.slot.worldToLocal(beam);
    l.slot.worldToLocal(origin);dir.subVectors(beam,origin);
    const depth=dir.y<-.028?(-.029-origin.y)/dir.y:-1;
    beam.copy(origin).addScaledVector(dir,depth);
    const aiming=a.lamp&&depth>0&&depth<2.54&&beam.z<.12&&beam.z>-.5&&Math.abs(beam.x)<l.inside+.106;
    let count=0;
    for(const o of item.records){
     const urge=aiming?1-smooth(Math.hypot(beam.x-o.x,beam.z-o.z)/.319):0;
     o.startle=damp(o.startle,urge,urge>o.startle?4+o.s*4:.83,dt);
     const t=a.t*o.speed+o.arc,alpha=o.arc+.28*Math.sin(.27*t+o.w),X=Math.cos(alpha),Z=Math.sin(alpha);
     const start=.026*Math.sin(t*.316)+.038*Math.sin(o.w+o.arc);
     for(let i=0;i<links;i++){
      const f=i/(links-1),q=t-f*4.9;
      const off=(f-.5)*o.h*6.88+.002*Math.sin(q)+start;
      const wave=.0106*Math.sin(q*.896)+.006*Math.cos(t*.557);
      const limit=l.inside-.017;
      const x=o.x+X*off+Z*wave,y=-.026+.011*o.s+.014*Math.max(0,Math.sin(q+.46))*Math.sin(f*PI);
      const z=o.z+Z*off-X*wave-o.startle*(.05+.043*o.s);
      // Reflect travel at the sides instead of flattening body segments.
      unit.position.set(Math.abs(x)>limit?Math.sign(x)*(2*limit-Math.abs(x)):x,y,
       z<-.307?-.614-z:z>-.064?-.128-z:z);
      const w=(.664+.396*Math.sin(PI*f))*o.rr;
      unit.scale.set(w,w,1.361*w);
      if(i){v.subVectors(unit.position,last);unit.rotation.set(-Math.atan2(v.y,Math.hypot(v.x,v.z)),Math.atan2(v.x,v.z),0,'YXZ')}
      last.copy(unit.position);unit.updateMatrix();item.mesh.setMatrixAt(count++,unit.matrix)
     }
    }
    item.mesh.instanceMatrix.needsUpdate=true
   }
  }
 }
}

function underfoot(a){
 const g=a.group(),m=a.group(g),head=a.group(m,0,.056,.105),legs=[],tail=[];
 const fiber=paint(256,128,(c,w,h)=>{
  const r=rng(4917);gradient(c,w,h,['#322826','#5b4439','#aa9076']);
  for(let i=0;i<3911;i++){
   const x=r()*w,y=r()*h;
   c.strokeStyle=r()<.5?'#cab28a3d':'#23140c47';
   c.beginPath();c.moveTo(x,y);c.lineTo(x+1+.05*y,y+2+r()*7);c.stroke()
  }
 });
 const fur=new T.MeshStandardMaterial({color:0x977054,map:fiber,bumpMap:fiber,bumpScale:.0017,roughness:.89});
 const pink=a.solid(0x985f4b,.687),ear=a.solid(0x59412d,.819),dark=a.solid(0x211811,.361);
 a.ball(m,fur,0,.061,-.014,.058,.056,.139,18);
 a.ball(m,fur,0,.064,-.074,.073,.062,.081,17);
 a.ball(head,fur,0,.003,.024,.047,.043,.058,16);
 a.ball(head,fur,0,-.007,.074,.029,.026,.033,13);
 a.ball(head,pink,0,-.012,.105,.012,.011,.008,11);
 for(const k of [-1,1]){
  const lobe=a.group(head,.034*k,.033,0,k*.657);
  a.ball(lobe,ear,0,0,0,.022,.025,.009,12);a.ball(lobe,pink,0,.001,.004,.017,.019,.006,11);
  a.ball(head,dark,.034*k,.012,.049,.009,.01,.008,10);
  a.ball(head,a.basic(0xfedca6),.038*k,.015,.055,.0015);
  for(let j=-1;j<=1;j++)a.path(head,a.p.linen,[[.014*k,0,.074],[.041*k,.007*j,.082],[.074*k,.017*j,.09+.018*j]],.00054,6,4);
  for(let end of [-1,1]){
   const paw=a.group(m,.039*k,.046,.069*end);
   a.ball(paw,ear,0,-.018,0,.013,.036,.019);a.ball(paw,pink,0,-.043,.016,.012,.01,.031);
   legs.push({paw,phase:end*k})
  }
 }
 for(let i=0;i<17;i++){
  const d=.0092-.000461*i;
  tail.push(a.ball(g,i%3?pink:ear,0,0,0,d,d,.014,7))
 }
 const shade=a.ao(g,0,.002,0,.22,.396,.803);
 let t=0,at=0,side=1,wave=0,fired=false,splashed=false;
 const course=[[-1.835,0,5.74],[1.835,0,5.68]],v=V();
 const where=(u,into)=>{
  const m=smooth(u);
  const x=mix(course[0][0],course[1][0],m)*side;
  const z=at+.34*Math.sin(m*PI)-.019*Math.sin(m*11);
  into.set(x,(a.drowned.visible||a.puddle.wet(x,z)?a.puddle.height:.018)+.005,z);
  return into
 };
 const runner={g,get time(){return t},get z(){return at},get started(){return fired},
  enter(r){
   at=a.wing.reversed?-.369:5.514;
   side=r()<.5?1:-1;t=wave=0;fired=g.visible=splashed=false
  },
  begin(){
   if(fired)return;
   t=0;wave=0;g.visible=fired=true;
   fx.at('scuttle',(p,s)=>where(s/.974,p),.642,{open:8157,wet:1.3,sec:1.187,radius:4.81})
  },
  tick(dt){
   if(!fired){
    const dist=Math.hypot(a.pos.z-at,a.pos.x);
    if(a.age>1.74&&dist<3.224&&dist>1.274&&a.look>.18&&!a.passage&&!fx.field?.telling)runner.begin();
    if(!fired)return
   }
   if(!g.visible)return;
   t+=dt;const u=t/.974;
   if(u>1.017){g.visible=false;return}
   const hit=where(u,g.position),h=where(Math.min(1,u+.024),v),x=h.x-hit.x,z=h.z-hit.z;
   g.rotation.y=Math.atan2(x,z);if(u>.958)g.rotation.y=PI*.5*side;
   if(t>=wave&&a.puddle.wet(hit.x,hit.z)){
    wave=t+.118;a.puddle.emit(hit.x,hit.z,.374);
    if(!splashed){splashed=true;fx.at('wade',hit.clone(),.239,{sec:.633,wet:1.38,radius:3.63})}
   }
   const pace=Math.sin(u*PI),beats=Math.cos(t*42);
   m.position.y=.008+.014*pace*Math.abs(beats);
   m.rotation.x=beats*.18*pace;head.rotation.y=.13*Math.cos(t*34);
   for(const {paw,phase}of legs){
    paw.rotation.x=phase*beats*.963;paw.position.y=.047+.013*phase*Math.sin(t*42)
   }
   for(let i=0;i<tail.length;i++){
    const f=i/16,z=-.132-.294*f;
    tail[i].position.set(.077*f*Math.sin(t*13-f*4),.016+.06*((1-f)**4)+.019*f*Math.sin(PI*f),z)
   }
   const scl=.093+.907*smooth(u/.182)*smooth((1.016-u)/.126);
   g.scale.setScalar(scl)
  }
 };
 return runner
}

;

// ---- relics ----
// Wear has a direction. The brass handles, switch plates and latch counters
// receive more damage than the middle of a board. Colour and height are
// painted separately so gouges cast side light instead of glowing in the dark.
function scarredWood(a,side,upper){
 const index=2*(side>0)+Number(upper);
 return a.mat('carved-'+index,()=>{
  const r=rng(59602+3265*index),base=a.p.stain.map.image;
  const lines=[];
  for(let j=0;j<185;j++){
   const x=r()*512,y=r()*768;
   lines.push({x,y,w:.31+r()*1.27,dx:(r()-.5)*27,dy:2+r()**4*(30+120*r())})
  }
  for(let j=0;j<9;j++){
   const id=j%5;
   lines.push({x:side>0?302+id*23+r()*12:27+id*23+r()*9,y:193+(.55+.421*(id-2)**2)*24+r()*38,w:1.1+r()*3.45,dx:-106+16*r(),dy:(112+139*r())*(.55+.44*Math.sin(id/4*PI))})
  }
  const patina=(c,w,h,depth)=>{
   if(depth){c.fillStyle='#999';c.fillRect(0,0,w,h)}
   else c.drawImage(base,0,0,w,h);
   for(let i=0;i<lines.length;i++){
    const {x,y,w:line,dx,dy}=lines[i];
    const mark=i>=185;
    for(let j of [0,1,2]){
     const offset=[1.9,-1.7,0][j]*line*.51;
     c.beginPath();c.moveTo(x+offset,y);
     c.bezierCurveTo(x+offset+dx*.043,y+dy*.32,x+offset+dx*.774,y+dy*.75,x+offset+dx,y+dy);
     c.lineWidth=line*(j===0?.77:j===1?1.23:.938);
     c.strokeStyle=depth?['#d4d4d4','#696969','#161616'][j]:['#dfad72','#4b2515','#ad7f50'][j];
     c.globalAlpha=(mark&&upper?.92:mark?.25:.14);c.stroke()
    }
   }
   c.globalAlpha=1;
   for(let j=0;j<1700;j++){
    let x=r()*w,y=r()*h;
    if(j%2===1){x=w*(side>0?.994:.006)+w*(r()-.5)*.067}
    const q=r()**5;
    c.fillStyle=depth?'#77665a8b':j%4?'#37150555':'#deb37b7a';
    c.fillRect(x,y,.5+q*3,1+q*4*r())
   }
   grain(c,w,h,depth?11:27,1892+index)
  };
  const color=paint(512,768,(c,w,h)=>patina(c,w,h,false));
  const relief=paint(512,768,(c,w,h)=>patina(c,w,h,true));relief.colorSpace=T.NoColorSpace;
  return new T.MeshStandardMaterial({map:color,bumpMap:relief,bumpScale:.009,color:0xaf8060,roughness:.558,roughnessMap:relief})
 })
}
function dropCloth(a){
 const p=a.p,r=rng(70704),end=a.group(a.darkroom.root,1.647,0,-2.214);
 const grime=paint(512,512,(c,w,h)=>{
  c.fillStyle='#675743';c.fillRect(0,0,w,h);
  for(let j=0;j<218;j++){
   let x=r()*w,y=r()*h,R=3+r()**2*91;
   const g=c.createRadialGradient(x,y,0,x,y,R);
   g.addColorStop(0,j%3?'#6834106e':'#44321d99');g.addColorStop(.738,'#72400f24');g.addColorStop(1,'#3d3d1900');
   c.fillStyle=g;c.fillRect(x-R,y-R,2*R,2*R)
  }
  grain(c,w,h,78,1135)
 });
 const metal=new T.MeshStandardMaterial({color:0xc0a788,roughness:.531,metalness:.577,bumpMap:grime,bumpScale:.009,map:grime});
 const weave=paint(768,1024,(c,w,h)=>{
  c.fillStyle='#b5ac8d';c.fillRect(0,0,w,h);
  for(let j=0;j<335;j++){
   c.fillStyle=j%2?'#cfc5af3c':'#937a6744';c.fillRect(0,j*3,w,1)
  }
  for(let j=0;j<83;j++){
   c.fillStyle=j%4?'#4552573a':'#72584444';c.fillRect(j*9,0,j%4?1:2.7,h)
  }
  for(let i=0;i<138;i++){
   let x=r()*w,y=r()*h,R=12+r()*91;
   const g=c.createRadialGradient(x,y,0,x,y,R);
   g.addColorStop(0,i%3?'#b09b6343':'#54382055');g.addColorStop(.689,'#a4795028');g.addColorStop(1,'#ad805400');
   c.fillStyle=g;c.fillRect(x-R,y-R,R*2,R*2)
  }
  c.fillStyle='#60463352';for(let j=0;j<805;j++)c.fillRect(r()*w,r()*h,.32+r()*2,1+r()*3);
  grain(c,w,h,41,3117)
 });
 const linen=new T.MeshStandardMaterial({color:0xbfb9a2,map:weave,roughness:.913,bumpMap:weave,bumpScale:.0038,side:T.DoubleSide});
 const ticking=linen.clone();ticking.color.setHex(0x5c716b);
 const ironed=a.group(end);
 for(let s of [-1,1]){
  const z=s*1.053;
  a.path(ironed,metal,[[-.436,.031,z],[-.436,.721,z],[-.398,.89,z],[-.213,1.01,z],[0,1.044,z],[.213,1.01,z],[.398,.89,z],[.436,.721,z],[.436,.031,z]],.023,57);
  for(let x of [-.434,.434]){
   a.ball(ironed,p.brass,x,.861,z,.041,.049,.042,12);
   a.cyl(ironed,metal,.027,.036,.061,x,.045,z);
   a.ball(ironed,p.iron,x,.02,z,.032,.03,.035,9);
   a.ball(ironed,metal,x,.342,z,.031,.052,.031,8)
  }
  for(let j=-4;j<=4;j++){
   let x=j*.084;
   a.cyl(ironed,metal,.009,.009,.52-.077*(j*j/16),x,.77-.039*(j*j/16),z,8);
   a.ball(ironed,j%2?metal:p.brass,x,.793,z,.021,.047,.021,9)
  }
  a.rod(ironed,metal,[-.436,.704,z],[.436,.704,z],.014);
  a.box(ironed,metal,.047,.083,2.078,s*.418,.377,0,.012)
 }
 for(let j=0;j<21;j++){
  let z=.0964*(j-10);
  a.box(ironed,p.stain,.875,.023,.062,0,.411,z,.005)
 }
 a.box(ironed,ticking,.837,.186,2.013,0,.528,0,.062);
 for(let side of [-1,1]){
  for(let j=0;j<44;j++)a.box(ironed,p.linen,.008,.003,.026,side*.42,.576,j*.0435-.946);
  a.rod(ironed,linen,[side*.422,.51,-.932],[side*.422,.51,.932],.0055)
 }
 const pillow=new T.SphereGeometry(1,44,19),pts=pillow.attributes.position;
 for(let i=0;i<pts.count;i++){
  let x=pts.getX(i),y=pts.getY(i),z=pts.getZ(i);
  const w=Math.cos(x*17+z*14)*.012;
  const shape=t=>Math.sign(t)*Math.pow(Math.abs(t),.636);
  pts.setXYZ(i,shape(x)*.393,.118*shape(y)-.076*Math.exp(-11*x*x-7*z*z)+.004*Math.sin(z*18)+w*(1-y*y),shape(z)*.231)
 }
 pillow.computeVertexNormals();
 const pad=a.mesh(ironed,linen,pillow,0,.737,-.694,true);pad.rotation.set(-.051,-.089,.011);
 for(let s of [-1,1]){
  const band=[];
  for(let j=0;j<26;j++){
   let x=j/25-.5,z=s*.224*Math.pow(Math.max(0,1-(x*2)**4),.23);
   band.push([x*.755,.732+.009*Math.cos(x*23),z-.684])
  }
  a.path(ironed,p.linen,band,.005,31,5)
 }
 a.ao(ironed,.012,.026,.007,1.77,3.38,.829);
 a.batch(ironed);
 // The sheet bends over the edge of the mattress. Only the unsupported
 // cloth is free to flap. The iron bars keep the hanging side off the bed.
 const nx=59,nz=77;
 const geo=new T.PlaneGeometry(1,1,nx,nz),point=geo.attributes.position,attr=geo.attributes.uv;
 const quilt=a.mesh(end,linen,geo,0,0,0,true),folds=[];
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
  const u=i/nx,v=j/nz,k=j*(nx+1)+i,b=Math.max(0,(u-.694)/.306);
  const ridge=.019*Math.cos(v*28+2*u+.657*Math.sin(u*6.5))+.011*Math.cos(55*v+u*6.78)+.009*Math.sin(u*31-13*v);
  const y=.697+.187*Math.exp(-((v-.131)**2)*190)*(.573+.343*Math.sin(18*u))+.038*Math.sin(u*14.137-v*6)*Math.sin(v*PI)+ridge;
  const step=.847*Math.min(1.,u/.694);
  const x=.383-step;
  const z=-.462+v*1.382+.049*Math.sin(u*7.23)*Math.cos(v*4.74);
  const yy=Math.max(.643,y)-.341*b-.071*b*Math.sin(13.6*v)-.047*b*u;
  const xx=x-b*(.021+.121*Math.sin(v*3.013))-(1.-Math.cos(2.1*b))*.021;
  const base=xx-.035*smooth((u-.592)/.218);
  point.setXYZ(k,base,yy,z);if(b>0)folds.push({k,b,v,x:base,y:yy,z,r:ridge*1.26})
 }
 geo.computeVertexNormals();geo.computeBoundingSphere();quilt.frustumCulled=false;
 const grey=new T.PointsMaterial({size:.0069,color:0xc5b794,transparent:true,opacity:.376,map:a.soft,depthWrite:false});
 const lint=[];
 for(let i=0;i<1777;i++){
  const z=r()*1.883-.951,l=-.422-.006*r();lint.push(l,.574-.057*r()**3,z);
  if(i%2===0)lint.push(-.461+.057*r(),.416,.776*r()-.35)
 }
 const fuzz=new T.BufferGeometry();fuzz.setAttribute('position',new T.Float32BufferAttribute(lint,3));
 end.add(new T.Points(fuzz,grey));
 const smudge=paint(1024,256,(c,w,h)=>{
  c.fillStyle='#c7b78c17';c.fillRect(0,0,w,h);
  for(let j=0;j<22162;j++){
   let y=r()*h;
   c.fillStyle=j%3?'#f2e4be66':'#7e724a8a';c.fillRect(w*r(),y,1+r()**2*1.37,1+r()*1.89)
  }
  c.save();c.globalCompositeOperation='destination-out';
  c.strokeStyle='#000';c.lineWidth=35;c.lineCap='round';
  c.beginPath();c.moveTo(85,174);c.bezierCurveTo(240,217,179,39,391,69);c.bezierCurveTo(705,144,592,204,687,157);c.stroke();c.restore()
 });
 const powder=new T.MeshStandardMaterial({map:smudge,color:0xaaa28d,roughness:.973,transparent:true,opacity:.852,depthWrite:false});
 for(const [b,w]of [[a.radioBay,1.48],[a.phoneBay,1.42],[a.deskBay,2.59]]){
  a.face(b,powder,w,.657,0,.822,.397).rotation.x=-PI/2
 }
 let steps=0;
 return {end,quilt,folds,
  step(dt,t,wind){
   if((++steps%2===0)||Math.abs(a.pos.x-end.parent.position.x)>3.44||a.pos.z> -7.12)return;
   for(const f of folds){
    const amp=.014+.083*wind;
    const action=.511+.432*Math.sin(3.81*t+f.v*8.49+f.b);
    point.setXYZ(f.k,Math.min(-.482,f.x-f.r-amp*f.b*action),f.y+.107*amp*f.b*action,f.z+.008*f.b*Math.sin(17*f.v+2.671*t))
   }
   point.needsUpdate=true;geo.computeVertexNormals()
  }
 }
}

function driftingDust(a){
 const r=rng(348722);
 // The dominant motes live in the room. The beam sweeps across them,
 // including when the player just pans, or switches to the weak candle.
 const n=3202,initial=new Float32Array(n*3),noise=new Float32Array(n*3);
 for(let k=0;k<n;k++){
  const i=k*3;
  if(k<1659){
   initial[i]=r()*3.578-1.789;initial[i+2]=9.452-r()*17.844
  }else if(k<2620){
   initial[i]=1.91+r()*9.406;initial[i+2]=-5.311-r()*3.324
  }else if(k<2910){
   initial[i]=6.751+(r()-.5)*3.31;initial[i+2]=-9.247-r()*3.83
  }else{
   initial[i]=-2.27-r()*4.21;initial[i+2]=6.31-r()*7.834
  }
  initial[i+1]=.153+r()*3.253;
  noise[i]=r()*41;noise[i+1]=r()**3;noise[i+2]=.017+r()*.039
 }
 const field=new T.BufferGeometry();
 field.setAttribute('position',new T.BufferAttribute(initial,3));field.setAttribute('s',new T.BufferAttribute(noise,3));
 const u={axis:{value:V()},start:{value:V()},clock:{value:0},air:{value:.5},power:{value:0},reach:{value:1},viewportH:{value:620},
   moon:a.beams,wingSide:a.direction,gardenPlanes:{value:a.garden.plane},stormControl:{value:a.garden.control},stormPaint:{value:a.garden.sheet}};
 const material=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:paneGLSL+`
   uniform vec3 axis,start;
   uniform float clock,air,power,reach,viewportH,moon;
   attribute vec3 s;
   varying vec3 beam;varying float alpha;
   void main(){
    float t=clock;
    vec3 p=position;
    p.x*=wingSide;
    p.x+=.112*sin(s.x+t*.52)*(.781+.61*air);
    p.z+=.137*cos(1.972*s.x+.681*t)+air*.063;
    p.y=.218+mod(p.y+.119*sin(s.x*4.+.614*t)-s.z*t,3.131);
    vec3 delta=p-start;
    float d=length(delta);
    float hum=smoothstep(.926,.982,dot(normalize(delta),axis));
    float cone=power*hum*(1.-smoothstep(reach-.245,reach+.192,d))/(.373+d*d*.256);
    vec4 q=viewMatrix*vec4(p,1.);
    float sky=paneEntry(p).w*moon;
    float near=1.-smoothstep(3.8,10.,-q.z);
    float pulse=.59+.32*sin(s.x*13.-2.232*t)+.083*cos(s.x-t*6.81);
    beam=vec3(1.06,.747,.412)*(.063+cone*1.934)+vec3(.38,.927,1.599)*sky;
    beam+=vec3(.038,.027,.017);
    alpha=near*pulse*(.222+.777*s.y)*smoothstep(.153,.493,-q.z);
    gl_Position=projectionMatrix*q;
    gl_PointSize=clamp((.0037+.013*s.y)*viewportH/max(.45,-q.z),1.04,11.);
   }`,fragmentShader:`
   varying vec3 beam;varying float alpha;
   void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float r=dot(p,p);
    float falloff=(.63*exp(-6.7*r)+.37*exp(-3.4*r))*(1.-smoothstep(.91,1.,r));
    gl_FragColor=vec4(beam,alpha*falloff);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
 const dust=new T.Points(field,material);a.scene.add(dust);dust.frustumCulled=false;
 return {dust,u,refresh(){
  for(const old of a.bobs)old.visible=false;
  a.lightDust.visible=false;
  const lamp=a.reflector;
  dust.visible=!a.passage&&!a.dawn;
  if(!dust.visible||!lamp)return;
  u.start.value.copy(lamp.origin);u.axis.value.copy(lamp.direction);
  u.clock.value=a.t;u.power.value=a.torch.intensity/52;u.air.value=a.air.power;
  u.reach.value=lamp.length;u.viewportH.value=renderer.domElement.height
 }}
}

;

// ---- unseen ----
// Negative volumes: a changing column of shade with moving interference at its
// rim. No faces, limbs or body underneath the scattering. Render into the world
// so that railings, walls and chairs obscure the near layers of a manifestation.
function lostLight(a,parent,x,y,z,dx,dy,dz,seed,variant=0){
 if(!a.shadeField)a.shadeField={cloud:saltNoise(),time:{value:0}};
 const uniforms={smoke:{value:a.shadeField.cloud},mill:a.shadeField.time,salt:{value:seed},
  strength:{value:1},urgency:{value:0},kind:{value:variant}};
 const fog=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.FrontSide,
 vertexShader:`varying vec3 eye,p;
 void main(){
  p=position;
  eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
 fragmentShader:`uniform sampler2D smoke;
 varying vec3 eye,p;
 uniform float salt,mill,strength,urgency,kind;
 void main(){
  vec3 ray=normalize(p-eye);
  float t=mill*(.72+urgency*.724)+salt*.17;
  vec3 hi=abs(ray);
  vec3 remaining=(vec3(.501)-sign(ray)*p)/max(hi,vec3(.0001));
  float delta=min(1.32,min(min(remaining.x,remaining.y),remaining.z))*.1;
  vec2 seed=vec2(salt*.07,salt*.21);
  vec3 q=p+.54*delta*ray,colour=vec3(0.);
  float alpha=0.,front=0.;
  vec3 hue=mix(vec3(.13,.74,.778),vec3(.568,.91,.687),.5+.5*sin(salt*3.6));
  if(kind>1.5)hue=vec3(.777,.196,.058);
  for(int i=0;i<10;i++){
   vec3 u=2.*q;
   float keep=1.-smoothstep(.686,1.,max(max(abs(u.x),abs(u.y)),abs(u.z)));
   float tilt=(.133+.172*urgency)*sin(t*2.+q.y*6.94+u.z);
   u.x+=tilt+.115*sin(5.*u.y-t*1.5);
   float v=sin(u.y*3.+u.x*5.+t)*.051;
   vec2 xy=vec2(u.x*.125+q.z*.117+v,u.y*.115-.096*t);
   vec3 n0=texture2D(smoke,seed+xy).rgb;
   vec3 n1=texture2D(smoke,seed*.641+xy*vec2(2.3,1.)+.148*n0.xz+vec2(.016*t,-.039*t)).rgb;
   vec3 w=u;
   w.x+=.49*(n0.b-.5);
   w.z+=.4*(n1.b-.5);
   float curve=length(w*vec3(1.67,.797,1.113));
   float d=curve+.57*(n0.b-.43)+.49*(n1.b-.54);
   float rim=exp(-23.*abs(d-.64));
   float spine=smoothstep(.45,.96,n1.b+.35*rim);
   float vigour=.223+.128*urgency+.073*sin(t*2.11+u.y*19.);
   float internal=exp(-abs((u.x+n0.r*.143)+.145*cos(u.y*3.+q.z+t*2.2))*58.)*spine;
   float mass=(1.-smoothstep(.36,.943,d))*(.48+.53*n1.b);
   float soot=mass+rim*.191;
   vec3 filament=hue*((.37+urgency*.327)*rim*rim*(.3+spine)+.172*rim*n0.g+internal*.917);
   if(kind>.5&&kind<1.5)filament*=.29;
   vec3 tint=vec3(.0013,.003,.007)+filament;
   colour+=tint*delta*keep*(1.-alpha)*2.74;
   alpha+=(1.-alpha)*clamp(soot*keep*delta*(5.+14.*vigour),0.,.78);
   front+=internal*keep*delta;
   q+=ray*delta;
  }
  float a=clamp(alpha*strength,0.,.991);
  if(a<.002)discard;
  gl_FragColor=vec4(colour/max(.154,alpha),a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`});
 const g=a.group(parent,x,y,z);
 const mesh=a.mesh(g,fog,a.cache('lg-spectrum-box',()=>new T.BoxGeometry(1,1,1)));
 mesh.receiveShadow=false;mesh.scale.set(dx,dy,dz);
 // Back-facing shell only when inside a volume is avoided by fading the
 // source on approach. The rush has a much thinner depth than the corridor.
 mesh.renderOrder=1;
 return {g,mesh,uniforms}
}
function makeMourner(a){
 const root=a.group();root.visible=false;
 const deep=lostLight(a,root,0,1.292,0,1.965,3.161,.839,31.15,0);
 const trail=lostLight(a,root,.15,1.199,-.215,2.29,2.891,1.23,35.55,1);
 const shade=a.ao(root,0,.027,0,2.54,1.547,.932);
 const n=237,r=rng(24008),v=new Float32Array(3*n);
 for(let i=0;i<n;i++){v[i*3]=r();v[i*3+1]=r();v[i*3+2]=r()}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(v,3));
 const motes=new T.ShaderMaterial({uniforms:{mill:a.shadeField.time,pulse:{value:0},strength:deep.uniforms.strength},
   transparent:true,blending:T.AdditiveBlending,depthWrite:false,
   vertexShader:`uniform float mill,pulse;varying float lum;
    void main(){
      float s=fract(position.x+mill*(.173+.096*position.y));
      float ang=s*4.1+position.z*6.28+mill*.72;
      float r=(.29+.471*position.y)*(1.118-s*.47);
      vec3 q=vec3(cos(ang)*r,(2.53+position.z*.26)*s,sin(ang)*r*.78);
      q.xy+=.116*vec2(sin(q.y*3.+mill),cos(2.7*mill+ang*3.));
      vec4 cc=modelViewMatrix*vec4(q,1.);
      gl_Position=projectionMatrix*cc;
      lum=sin(3.14159*s)*(.15+.85*position.y*position.y)*(.51+.49*sin(ang*5.+mill));
      gl_PointSize=clamp((4.+6.*pulse)*position.z/max(.32,-cc.z),.85,12.);
    }`,
   fragmentShader:`varying float lum;uniform float strength;
    void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(.31,.921,.822,lum*exp(-d*d*18.)*strength);
     #include <colorspace_fragment>
    }`});
 const points=a.set(new T.Points(geo,motes),root);points.frustumCulled=false;
 return {root,detail(t,u,rush,dt){
   const k=smooth(u*9)*(1-smooth((u-.72)/.28));
   const flash=rush?Math.pow(Math.sin(PI*u),3):.076;
   deep.uniforms.strength.value=k;deep.uniforms.urgency.value=flash;
   trail.uniforms.strength.value=.81*k;
   deep.g.rotation.z=.152*Math.sin(t*3.574);
   trail.g.position.x=.39*Math.sin(u*PI*2.4);
   motes.uniforms.pulse.value=flash;shade.visible=!rush;
  }}
}

;

// ---- apparition ----
function houseCues(a){
 const r=rng(93004),m=a.p;
 const seal=paint(256,416,(c,w,h)=>{
  c.lineCap='round';c.lineJoin='round';
  function stroke(path,size,col){
   c.lineWidth=size;c.strokeStyle=col;c.beginPath();
   path.forEach(([x,y],i)=>{if(i)c.lineTo(x,y);else c.moveTo(x,y)});c.stroke()
  }
  for(let k=0;k<2;k++){
   let color=k?'#191d23f7':'#102e416b',s=k?0:11;
   c.shadowColor=color;c.shadowBlur=k?2:13;
   stroke([[128,388],[112,231],[128,165]],75+s,color);
   stroke([[89,206],[155,199],[145,235],[103,243]],49+s,color);
   for(const [x,y,X,Y,t] of [[87,175,41,68,18],[115,172,90,26,19],[143,159,139,15,18],[163,180,198,57,16],[161,240,238,158,23]]){
    stroke([[x,y],[(X+x)*.5,(y+Y)*.5+6],[X,Y]],t+s,color)
   }
  }
  c.shadowBlur=0;c.globalCompositeOperation='destination-out';
  for(let i=0;i<5300;i++){c.fillStyle=i%3?'#0002':'#0008';c.fillRect(w*r(),h*r(),1+r()*1.2,1+r()*5)}
  let f=c.createLinearGradient(0,262,0,h);f.addColorStop(0,'#0000');f.addColorStop(1,'#000');c.fillStyle=f;c.fillRect(0,260,w,h)
 });
 const panes=[];
 for(let i=0;i<9;i++){
  let mat=new T.MeshBasicMaterial({map:seal,transparent:true,opacity:0,depthWrite:false,fog:true});
  let big=i===0||i===1,sz=big?.46:.211+r()*.18;
  const hand=a.face(a.windows.at(-1),mat,sz,sz*1.625,0,0,.112+i*.0004);
  hand.visible=false;hand.renderOrder=1;
  panes.push({hand,x:i===0?-.304:i===1?.28:(i-5)*.244,y:i===0?.074:i===1?.062:-.25-r()*.54,w:i%2?-1:1})
 }
 const closet=a.doors.find(o=>o.key==='door'),fourteen=a.doors.find(o=>o.key==='secret');
 const leak=lostLight(a,closet.knob,.666,1.341,.132,.328,2.531,.186,61.7,0).g;
 const crack=a.group(a.doorBay,.672,1.54,.241);
 a.ball(crack,a.basic(0x050508),0,0,0,.041,.071,.007);
 a.ball(crack,a.basic(0xebd9a1),.012,.018,.018,.006,.009,.004);
 const links=[];
 for(let j=0;j<13;j++)links.push(a.ring(a.doorBay,m.brass,0,0,0,.019,.0048,12));
 const ink=a.solid(0x4a3122);a.box(a.doorBay,ink,.061,.127,.049,.917,1.356,.337,.006);
 const pageParent=a.group(),pages=[];
 for(let i=0;i<19;i++){
  const node=a.group(pageParent),sides=11;
  const paper=new T.PlaneGeometry(.241,.168,sides,2);
  const pt=paper.attributes.position;
  for(let k=0;k<pt.count;k++)pt.setZ(k,.009*Math.sin(pt.getX(k)*22)+.006*Math.sin(pt.getY(k)*28));
  paper.computeVertexNormals();
  const scr=a.mat('leaves',()=>new T.MeshStandardMaterial({map:paint(256,178,(c,w,h)=>{
   gradient(c,w,h,['#846c51','#cdbd99','#d9cba7','#b3a27e']);
   c.strokeStyle='#633f268a';
   for(let y=31;y<159;y+=14)for(let i=24;i<227;i+=4){c.beginPath();c.moveTo(i,y);c.lineTo(i+4,y-10*r());c.stroke()}
   c.fillStyle='#932817';c.fillRect(197,109,27,29);grain(c,w,h,52,806)
  }),side:T.DoubleSide,roughness:.86}));
  a.mesh(node,scr,paper);
  pages.push({node,x:1.49*(r()*2-1),z:6.24-i*.59,d:1.31*r(),v:r()+.5})
 }
 const hidden=()=>{leak.visible=crack.visible=pageParent.visible=false;panes.forEach(x=>x.hand.visible=false)};
 const data={w:-16,d:-8,h:-8,g:-34,q:-89},notes=[];
 const start=(n,when,t,cb)=>a.trigger('cinema'+n,when,()=>{data[n]=t;cb()});
 function reset(){
  hidden();Object.keys(data).forEach(n=>data[n]=-50);closet.leaf.rotation.y=fourteen.leaf.rotation.y=0;
  notes.length=0
 }
 reset();
 return {reset,
  force(on){leak.visible=pageParent.visible=crack.visible=on;panes.forEach(o=>{o.hand.visible=on});if(!on)reset()},
  update(){
   const t=a.t,p=a.status(),l=a.lap,ch=a.wing.plan.chance,dist=node=>node.getWorldPosition(V()).distanceTo(a.pos),sharp=pref.scare===2&&!a.dawn&&!a.passage;
   if(sharp){
    start('d',a.cycle>1&&ch.d&&dist(a.doorBay)<5.14,t,()=>fx.play('hinge',-.81,.65));
    start('w',ch.w&&dist(a.archedBay)<5.8,t,()=>{fx.play('slap',-.24,.93);a.skyBreak=1;a.jolt=.38});
    start('h',ch.h&&dist(a.doorBay)<3.57,t,()=>{fx.play('rattle',-.81,.9);a.jolt=.22});
    start('q',a.cycle>1&&ch.q&&p>4.11,t,()=>{fx.play('page',.62,.7);fx.play('hinge',.3,.5)});
    start('g',a.cycle>1&&ch.g&&p>6.61,t,()=>fx.play('switch',-.83,.8))
   }
   const w=t-data.w,d=t-data.d,h=t-data.h,g=t-data.g,q=t-data.q;
   if(sharp&&w> .225&&w<2.8&&!notes[0]){notes[0]=true;fx.play('slap',.34,.87)}
   if(sharp&&d>2.346&&d<5&&!notes[1]){notes[1]=true;a.jolt=.43;a.flick=.28;fx.play('slam',-.72,.68)}
   if(sharp&&g<3.54){
    const k=clamp(4.998*(g-.32))*clamp(1.31*(3.07-g));a.beaconBeforeDark=k;
    if(g>1.08&&g<2&&!notes[2]){notes[2]=true;fx.play('pulse');fx.play('breath',-.66);a.scare('ceiling',.63)}
   }else a.beaconBeforeDark=0;
   panes.forEach(({hand,x,y,w:dir},i)=>{
    const time=w-(i<2?.232*i:.39+i*.078),hold=l===5?4.22:2.42;
    hand.visible=sharp&&time>=0&&time<hold&&(l>=3||i<2);
    if(!hand.visible)return;
    const u=clamp(time/hold),entry=smooth(time/.091),slip=u*u;
    hand.position.x=x+.043*Math.sin(4*u+i);hand.position.y=y-.61*(1-entry)-slip*(.51+x*.22);
    hand.rotation.z=x*.52+dir*.079*Math.sin(3*time);hand.scale.x=dir;
    hand.material.opacity=(1-smooth((u-.61)/.37))*(i>=2?.84:.98)
   });
   const n=sharp&&d>=0&&d<=2.52?smooth(d/1.46)*(1-smooth((d-2.27)/.18)):0;
   leak.visible=n>.3;crack.visible=n>.45;closet.leaf.rotation.y=-.216*n;
   if(sharp&&h<1)fourteen.leaf.rotation.y=-.071*Math.sin(16*h)**2*(1-h);else fourteen.leaf.rotation.y=0;
   for(let i=0;i<links.length;i++){
    const s=i/(links.length-1),u=s*(1-s)*4;
    const x=.524+.393*s-n*.021*(1-s),y=1.356-.142*u*(1-.94*n);
    const node=links[i];node.position.set(x,y,.37+n*.25*(1-s)+.053*u*Math.sin(16*d)*n);
    node.rotation.set(i%2?1.01:.23,n*.44,Math.atan(2.488*(s-.5)),'ZXY');node.scale.set(1.64,.76,1)
   }
   pageParent.visible=l===5||sharp&&l===4&&q<6.51;
   if(pageParent.visible)pages.forEach(({node,x,z,d,v},i)=>{
    const t0=q-d-(6-z)*.221,flight=sharp?smooth(t0/.97)*(1-smooth((t0-1.68)/1.91)):0;
    node.position.set(x+flight*.187*Math.sin(t*3.1+i),.096+i*.0005+flight*(1.11+v+.268*Math.sin(t*3+i)),z+flight*(1.28-t0*.73));
    node.rotation.set(-PI/2+flight*(.23+v*t0*3),.03+flight*Math.sin(t*4.3+i)*.76,i*.35+flight*v*t0*1.44)
   })
  }
 }
}

;

// ---- aftergrowth ----
// A second, slow thread in the house. One environmental change per visit,
// decoupled from the evidence, footsteps and short haunt events. The first
// deck opens with two signs of damp; the next four visits carry the stranger
// changes. Later decks can start with any of the six.
const SEASONS=[
 ['meres','留在地毯里的水潭'],['tendrils','越过墙纸的藤蔓'],['watchers','天花板的注视'],
 ['redTide','墙内的红潮'],['blossoms','倒悬的花期'],['enamel','撒在地上的牙齿']
];
function seasonFor(seed,turn){
 if(turn<2)return null;
 const j=turn-2,deck=Math.floor(j/6);
 function layout(d){
  const r=rng(seed^Math.imul(912931,d+1)),order=SEASONS.map(x=>x[0]);
  const mixZone=(lo,hi)=>{for(let i=hi;i>lo;i--){const q=lo+Math.floor(r()*(i-lo+1));[order[i],order[q]]=[order[q],order[i]]}};
  if(!d){mixZone(0,1);mixZone(2,5)}else mixZone(0,5);
  return order
 }
 const arr=layout(deck);
 if(deck>0&&arr[0]===layout(deck-1)[5])[arr[0],arr[1]]=[arr[1],arr[0]];
 return arr[j%6]
}
function strangeSeason(a){
 const built=new Map();
 const glow=a.set(new T.PointLight(0x52c3a2,0,3.74,1.69));
 const create={tendrils:willowHouse,watchers:eyesOnPlaster,redTide:inkOnSilk,blossoms:funeralGarden,enamel:rattleTeeth};
 let age=0,active=null,last=-1,next=0;
 const role={
  id:null,get clock(){return age},get active(){return active},
  reset(){
   if(active)active.stop?.();
   for(const item of built.values())item.g.visible=false;
   active=null;last=-1;next=0;age=0;glow.intensity=0;
   a.puddle.unpool()
  },
  enter(id=seasonFor(a.wing.seed,a.cycle)){
   role.reset();role.id=id;
   role.rate=(a.cycle<3?.42:a.cycle===3?.71:1);
   const r=rng(a.wing.seed^Math.imul(2591803,a.cycle));
   role.shift=r()*.674-.337;
   role.reverse=a.wing.reversed;
   role.delay=a.cycle===2?9.52:a.cycle===3?6.912:4.57+r()*2.23;
   role.walk=a.cycle===2?7.17:a.cycle===3?5.57:2.46+r()*1.34;
   role.phase=r()*3.461
  },
  tick(dt){
   const k=role.id;
   if(!k||a.passage||a.dawn||!a.casebook.playing||!pref.scare){
    if(active)role.reset();return
   }
   if(!active){
    if(a.darkroom.isIn(a.pos)||a.age<1.864||a.age<role.delay&&a.omen.dist<role.walk)return;
    if(!built.has(k)){
     const g=a.group();const now=k==='meres'?stillWater:create[k];
     built.set(k,Object.assign(now(a,g,role),{g}))
    }
    active=built.get(k);active.g.visible=true;active.begin?.();
   }
   age+=dt*(pref.comfort?.837:1);
   const now=age;
   if(now-last<(pref.quality==='low'?.053:.028))return;
   const elapsed=last<0?.03:Math.min(.12,now-last);last=now;
   glow.intensity=0;
   const emit=(kind,pos,gain,period,opts={})=>{
    if(now<next||fx.field?.telling||a.darkroom.isIn(a.pos))return;
    next=now+period;
    fx.at(kind,pos.clone(),gain*(pref.comfort?.57:1),{radius:5.8,wet:1.37,...opts})
   };
   active.paint(now,elapsed,role.rate,emit,glow)
  }
 };
 return role
}
function stillWater(a,g,role){
 const p=V();
 return {
  stop(){a.puddle.unpool()},
  paint(t,dt,k,emit,glow){
   const q=smooth(t/7.92)*(.57+.43*k),s=a.wing.sign;
   const x=role.shift;
   a.puddle.pool(q,x,t);
   p.set(s*x,.048,4.47+.42*Math.sin(t*.171));
   if(role.reverse)p.set(s*7.29,.048,-6.83+x);
   if(t>3.2)emit('bubble',p,.523,3.05+.31*Math.cos(t));
   glow.position.copy(p);glow.position.y=.411;glow.distance=3.29;
   glow.color.setHex(0x248255);glow.intensity=q*(1.21+.42*Math.sin(t*2.21))
  }
 }
}

;

// ---- nursery ----
// Fresh shoots grow along local coordinates of the actual wallpaper. Each
// little branch is appended to a growing index buffer; leaf venation, midrib
// and spring-back share a single draw for each patch.
function willowHouse(a,root,role){
 const r=rng(91323),wreath=[];
 const bark=a.kit.mat('wax-tendril',0x48542b,.65,.087);
 const map=paint(256,384,(c,w,h)=>{
  gradient(c,w,h,['#b9bd6b','#78955e','#649172','#355144']);
  for(let k=0;k<32;k++){
   const y=h-8-k*13;
   for(let s of [-1,1]){
    c.beginPath();c.moveTo(128,y);c.quadraticCurveTo(128+s*76,y-24,128+s*142,y-83);
    c.lineWidth=k%5===2?2.51:.8;c.strokeStyle=k%5===2?'#f8ee998e':'#d6edbe54';c.stroke()
   }
  }
  c.fillStyle='#efe2bccc';c.fillRect(125,0,5,h);
  for(let j=0;j<95;j++){
   c.fillStyle=j%2?'#20160281':'#3223148e';
   c.beginPath();c.ellipse(w*r(),h*r(),r()*5,r()*7,r()*4,0,TAU);c.fill()
  }
  grain(c,w,h,26,210)
 });
 const leafMat=new T.MeshStandardMaterial({side:T.DoubleSide,color:0xe9f4cd,map,bumpMap:map,bumpScale:.013,roughness:.398,metalness:.09,emissive:0x112819,emissiveIntensity:.24});
 const leaf=new T.PlaneGeometry(1,1,5,10),pt=leaf.attributes.position;
 for(let i=0;i<pt.count;i++){
  const u=pt.getX(i),v=pt.getY(i)+.5;
  const k=Math.pow(Math.max(0,Math.sin(v*PI)),.73)*(.861-.46*v);
  pt.setXYZ(i,u*k,v,.134*Math.sin(v*PI)-.237*Math.abs(u)*k+.19*v*v+.058*Math.sin(v*15.77)*u)
 }
 leaf.computeVertexNormals();
 const temp=new T.Object3D();
 for(const pane of a.panels){
  const f=pane.userData.room;
  if(!['panel','phone','lamp','safe','bench','desk','radio','door'].includes(f))continue;
  const g=a.group(root),w=pane.userData.width;
  const verts=[],normal=[],uv=[],arcs=[],buds=[];
  function tendril(x,y,theta,len,depth,start,thick){
   const n=Math.max(4,Math.round(len*19)),barkDir=r()*5,wind=r()*3.45;
   let last=0;
   for(let j=0;j<=n;j++){
    const u=j/n;
    const width=thick*(1.024-u*.971);
    const t=start+u*len*(1.671+.66*depth);
    const dir=theta+.44*Math.sin(4.371*u+barkDir)+.243*Math.sin(u*len*11.7+wind);
    if(j){x+=Math.sin(dir)*len/n;y+=Math.cos(dir)*len/n}
    if(Math.abs(x)>w*.5-.05||y<1.087||y>3.362)break;
    const z=.027+.009*Math.cos(u*len*11+wind)+.014*depth;
    if(j&&j%3===1){
     const side=j%2?1:-1;
     buds.push({t:t+.012,p:V(x,y,z),rz:-dir+side*(.51+r()*.89),ry:r()-.5,phase:r()*TAU,
      rx:.27+r()*.61,sz:(depth?.105:.151)*(.51+r()*.754)})
    }
    const vi=verts.length/3;
    for(let j=0;j<=6;j++){
     const a=j*TAU/6,xx=Math.cos(dir)*Math.cos(a),yy=-Math.sin(dir)*Math.cos(a),zz=Math.sin(a);
     verts.push(x+width*xx,y+width*yy,z+width*zz);normal.push(xx,yy,zz);uv.push(j/6,u);
     if(vi&&last&&j<6){
      const a=last+j-1,b=vi+j;
      arcs.push({t,idx:[a,b,a+1,b,b+1,a+1]})
     }
    }
    last=vi+1;
    if(depth<2&&j>1&&j<n-2&&j%(depth?10:6)===0){
     const q=r()<.5?1:-1;
     tendril(x,y,dir+q*(.682+r()*.553),len*(.34+r()*.191),depth+1,t,width*.77)
    }
   }
  }
  const side=f==='door'||f==='lamp'||f==='bench'?-1:1;
  tendril(side*(w*.5-.227),3.346,PI+side*.35,2.412,0,.215+r()*1.5,.025);
  tendril(-side*(w*.5-.173),1.094,side*.297,2.38,0,r()*1.66,.023);
  if(!['desk','door'].includes(f))tendril(.283-r()*.57,3.348,PI+.294,2.73,0,r()*1.62,.027);
  const strokes=new T.BufferGeometry();
  for(const [name,v,n]of [['position',verts,3],['normal',normal,3],['uv',uv,2]])strokes.setAttribute(name,new T.Float32BufferAttribute(v,n));
  arcs.sort((a,b)=>a.t-b.t);strokes.setIndex(arcs.flatMap(x=>x.idx));strokes.computeBoundingSphere();
  const stem=a.mesh(g,bark,strokes,0,0,0,true);
  const budsMesh=new T.InstancedMesh(leaf,leafMat,buds.length);g.add(budsMesh);
  budsMesh.castShadow=budsMesh.receiveShadow=true;budsMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  budsMesh.frustumCulled=false;
  for(let k=0;k<buds.length;k++)budsMesh.setColorAt(k,new T.Color().setRGB(.438+r()*.91,.64+r()*.79,.51+r()*.61));
  wreath.push({pane,g,arcs,strokes,buds,budsMesh,stem})
 }
 const vp=V(),anchor=V();
 return {wreath,
  begin(){
   for(const p of wreath){
    p.upper=0;p.g.matrixAutoUpdate=false;p.g.matrix.copy(p.pane.matrixWorld);
    p.g.matrixWorldNeedsUpdate=true;p.g.visible=p.pane.visible;
    p.strokes.setDrawRange(0,0);p.budsMesh.count=0
   }
  },
  paint(t,dt,k,emit,glow){
   let nearest=Infinity;
   const age=t*(.934+role.shift*.281);
   for(const p of wreath){
    vp.setFromMatrixPosition(p.g.matrix);
    let dist=vp.distanceTo(a.cam.position);
    p.g.visible=dist<14;if(!p.g.visible||dist>6&&Math.floor(t*24)%3>0)continue;
    if(dist<nearest){nearest=dist;anchor.copy(vp);anchor.y=1.93}
    const wave=t*.78+vp.z*.468;
    const time=age-.11*dist+.31*Math.cos(role.phase+vp.z);
    while(p.upper<p.arcs.length&&time>=p.arcs[p.upper].t)p.upper++;
    p.strokes.setDrawRange(0,p.upper*6);
    const plant=p.budsMesh;
    plant.count=0;
    for(let b of p.buds){
     const x=smooth((time-b.t)/1.439);
     if(x<.019)continue;
     const s=b.sz*x*(.65+.35*k);
     temp.position.copy(b.p);
     temp.scale.set(.84*s,s,s);temp.rotation.set(b.rx+.184*Math.sin(b.phase+wave)*a.air.power,b.ry+.546*(1-x),b.rz+.06*Math.sin(3*wave+b.phase),'ZXY');
     temp.updateMatrix();plant.setMatrixAt(plant.count++,temp.matrix)
    }
    plant.instanceMatrix.needsUpdate=true
   }
   if(nearest<5)emit('page',anchor,.32,1.67+.381*Math.cos(t),{open:3154});
   if(t<17&&nearest<4){
    glow.position.copy(anchor).lerp(a.cam.position,.39);glow.position.y=2.45;
    glow.color.setHex(0x97ee83);glow.distance=2.544;
    glow.intensity=.653*smooth(t/3)*(1-smooth((t-12)/5))
   }
  }
 }
}
// Hairline cracks surround each iris. The pupil tracks the viewer through the
// aperture while the edge of the lid stays level with the local ceiling.
function eyesOnPlaster(a,g,role){
 const r=rng(8771),marks=[],origin=V(),toward=V();
 const geometry=a.cache('ceiling-eyes',()=>new T.PlaneGeometry(2,2,16,16));
 const fleck=geometry.attributes.position;
 if(!geometry.userData.sculpted){
  for(let j=0;j<fleck.count;j++){
   const x=fleck.getX(j),y=fleck.getY(j);fleck.setZ(j,.238*Math.pow(clamp(1-1.977*x*x-y*y*4),1.38))
  }
  geometry.computeVertexNormals();geometry.userData.sculpted=true
 }
 const iris=a.mat('ceiling-iris',()=>new T.MeshBasicMaterial({map:irisTexture()})).map;
 const base=new T.ShaderMaterial({uniforms:{textureIris:{value:iris},salt:{value:a.shadeField.cloud},motion:{value:new T.Vector4()},light:{value:0}},
  depthWrite:false,transparent:true,
  vertexShader:`varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform sampler2D textureIris,salt;
   uniform vec4 motion;
   uniform float light;
   varying vec2 v;
   void main(){
    vec2 p=vec2(v.x,v.y*1.184);
    vec3 n=texture2D(salt,v*.416).rgb;
    float crack=texture2D(salt,v*.896+vec2(.74,.92)).b;
    float d=length(p)+.17*n.b;
    float slope=pow(abs(p.x)/.656,1.82);
    float close=.391*pow(max(.01,1.-slope),.73)*motion.z;
    float lid=max(abs(p.y+p.x*.064)-close,abs(p.x)-.654);
    float inside=1.-smoothstep(-.002,.016,lid);
    float wrinkles=cos((lid+.041*crack)*92.)*.5+.5;
    float dry=exp(-abs(n.b-.424)*104.);
    float tears=(.381+dry*.619)*smoothstep(.193,.543,d)*(1.-smoothstep(.57,1.07,d));
    float pupil=length(p-motion.xy);
    float circle=1.-smoothstep(.299,.315,pupil);
    vec2 q=(p-motion.xy)*1.612+.5;
    vec3 iris=texture2D(textureIris,clamp(q,.001,.999)).rgb;
    float s=pow(max(0.,1.-length(p)*1.29),.78);
    vec3 blood=vec3(.381,.161,.096)*s*(.422+.61*n.g);
    blood*=1.-dry*.57;
    float edge=smoothstep(-.143,.022,lid);
    vec3 detail=mix(blood,iris*(.384+.556*s),circle);
    vec3 hem=vec3(.117,.044,.032)*(.6+n.b)*(.387+.691*wrinkles)*(1.-edge*.66);
    vec3 color=mix(hem,detail*(1.-edge*.747),inside);
    color+=vec3(1.51,1.15,.797)*inside*exp(-665.*dot(p-motion.xy*.231-vec2(-.125,.125),p-motion.xy*.231-vec2(-.125,.125)));
    color+=exp(-abs(lid-.018)*179.)*vec3(.216,.092,.036)*max(.0,.51+p.y)*motion.z;
    color*=.68+light*.497;
    float alpha=max(tears,1.-smoothstep(.075,.203,lid))*(1.-smoothstep(.743,1.039,d))*motion.w;
    if(alpha<.003)discard;
    gl_FragColor=vec4(color,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
 for(let i=0;i<27;i++){
  const u=i%3-1,k=Math.floor(i/3);
  const size=i%3===1?.63+r()*.371:.174+r()*.338;
  const m=base.clone();m.uniforms.textureIris.value=iris;m.uniforms.salt.value=a.shadeField.cloud;
  const o=a.mesh(g,m,geometry,u*(.91+.178*r()),3.603,8.57-1.773*k+r()*.442);
  o.rotation.order='YXZ';o.rotation.x=PI/2;o.rotation.y=TAU*r();
  marks.push({o,m,size,seed:r()*TAU,delay:1.074*(k%4)+r()*2.623})
 }
 base.dispose();
 return {marks,paint(t,dt,k,emit,glow){
  let best=100;
  for(const mark of marks){
   const {o,m,size,seed,delay}=mark;
   let time=t-delay;
   origin.copy(o.position);let distance=origin.distanceTo(a.cam.position);
   o.visible=time>.001&&distance<12;
   if(!o.visible)continue;
   if(distance<best){best=distance;toward.copy(origin)}
   const entering=smooth(time/1.22);
   o.scale.setScalar(Math.max(.003,size*entering));
   const look=o.worldToLocal(origin.copy(a.cam.position)).normalize();
   const blink=clamp(Math.abs(mod(.66*t+seed,2.5)-1.25)*10.9,.038,1);
   m.uniforms.motion.value.set(.204*look.x,.142*look.y,blink*entering*(.89+.11*Math.sin(seed+t*1.64)),entering);
   m.uniforms.light.value=a.torch.intensity/59
  }
  if(best<5)emit('switch',toward,.262,1.693+.43*Math.cos(t),{open:2386});
  if(best<6){
   glow.position.copy(toward);glow.position.y=3.18;glow.color.setHex(0xff9055);
   glow.distance=1.774;glow.intensity=.42+.379*Math.sin(t)
  }
 }}
}

// Each runnel is seeded at a seam in the plaster. The moving front advances
// in pulses, wets the moulding and then deposits a second, thinner stain below.
function inkOnSilk(a,root,role){
 const r=rng(600102),wells=[];
 const edge=new T.PlaneGeometry(1,1,1,117),pos=edge.attributes.position;
 for(let j=0;j<pos.count;j++){
  let u=pos.getY(j)+.5;
  const h=.006+u*3.441;
  let rise=h>1.083?.011:h>1.032?.201:h>.892?.198:h>.21?.16:.192;
  pos.setXYZ(j,pos.getX(j),h,rise)
 }
 edge.computeVertexNormals();
 const uniforms={salt:{value:a.shadeField.cloud},clock:{value:0},watt:{value:0},flame:{value:V()},aim:{value:V()},where:{value:.1}};
 const fluid=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,vertexShader:`
  varying vec2 xy;varying vec3 pt,nm;
  void main(){
   xy=uv;pt=(modelMatrix*vec4(position,1.)).xyz;nm=normalize(mat3(modelMatrix)*vec3(0.,0.,1.));
   gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
  }`,
  fragmentShader:`varying vec2 xy; varying vec3 pt,nm;
  uniform sampler2D salt;uniform float clock,watt,where;uniform vec3 flame,aim;
  float rand(float x){return fract(sin(x*62.198+where*2.011)*12731.118);}
  void main(){
   vec3 n=texture2D(salt,xy*.523+where*.769).rgb;
   vec3 b=texture2D(salt,xy*1.18+where*.191).rgb;
   vec2 v=vec2(xy.x,1.-xy.y);
   float grain=texture2D(salt,xy*vec2(2.51,.542)+where*.376).b;
   float pooling=0.,core=0.,size=0.,wet=0.,lip=0.;
   for(int k=0;k<2;k++){
    float s=float(k);
    float z=(v.x+(grain-.5)*.010+.0031*sin(v.y*27.+where)+.003*sin(v.x*47.)+.083*s)*(31.-s*18.);
    float lane=floor(z);
    float f=rand(lane+106.71*s),g=rand(lane-37.-46.*s);
    float center=.233+.49*f;
    float off=(fract(z)-center)+.039*cos(v.y*49.+lane);
    float speed=.055+.096*rand(lane+138.);
    float t=max(.0,clock-where*.37-4.16*g);
    float cap=.078+.286*g+.062*sin(v.x*6.37+where);
    float life=max(.0,speed*t+.031*sin(t*3.+f*13.));
    float wetY=v.y-cap;
    float front=life-wetY;
    float root=1.-smoothstep(.32,.44,abs(off));
    float turning=step(.267+.214*s,f)*smoothstep(.0,.041,t);
    float thick=(.021+.122*f*f+.028*g)*(1.-.48*smoothstep(.05,.65,wetY))*(.79+.49*n.g);
    float streak=(1.-smoothstep(.64,1.06,abs(off)/thick))*smoothstep(-.044,.012,wetY)*smoothstep(-.009,.004,front);
    float tip=length(vec2(off/(thick*1.314),front/(.006+.009*f)));
    float tear=(1.-smoothstep(.69,1.,tip))*turning;
    float stain=root*smoothstep(-.033,.009,wetY+.13*(n.b-.44))*(1.-smoothstep(.0,.265,wetY))*(.52+.43*b.b);
    float old=exp(-abs(off)*5.467)*smoothstep(-.013,.011,front)*smoothstep(-.008,.054,wetY);
    core=max(core,turning*max(streak,tear));size=max(size,turning*(old*.7+stain));
    lip+=turning*(exp(-abs(off-.51*thick)*149.)*streak*.29+tear*tear*.54);
    wet=max(wet,turning*(1.-smoothstep(.0,.33,abs(front)))*root);
    pooling+=turning*root*smoothstep(.55,1.04,life)*exp(-abs(wetY-.67)*54.);
   }
   vec3 toCamera=normalize(cameraPosition-pt);
   vec3 toTorch=normalize(flame-pt);
   float q=pow(max(0.,dot(-toTorch,aim)),24.)*watt;
   float light=.43+1.274*q+1.9*clamp(1.-distance(pt,cameraPosition)/3.,0.,1.);
   float coverage=max(size*.718,core*.973);
   float border=smoothstep(.0,.054,min(v.x,1.-v.x));
   float amount=max(coverage,.54*pooling)*border;
   if(amount<.008)discard;
   vec3 hue=mix(vec3(.086,.0048,.003),vec3(.292,.004,.009),wet*.67+core*.25);
   vec3 color=hue*light*(.52+.33*n.b);
   vec3 surface=normalize(nm+(b-.5)*.242);
   float sheen=pow(clamp(dot(surface,normalize(toTorch+toCamera)),0.,1.),13.);
   color+=vec3(.51,.22,.158)*lip*(.274+2.*sheen)*(.269+q);
   gl_FragColor=vec4(color,min(1.,amount));
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`});
 for(const pane of a.panels){
  const f=pane.userData.room;
  if(['arched','window','start','exit','secret','door'].includes(f))continue;
  const g=a.group(root),m=fluid.clone();
  for(let k of ['salt','clock','watt','flame','aim'])m.uniforms[k]=uniforms[k];
  m.uniforms.where.value=r()*9;
  const plane=a.mesh(g,m,edge);plane.scale.x=pane.userData.width-.14;
  const patch=paint(256,128,(c,w,h)=>{
   const ink=c.createRadialGradient(124,64,8,124,64,111);ink.addColorStop(0,'#7c0d0aff');ink.addColorStop(.647,'#570603dc');ink.addColorStop(1,'#22070200');
   c.fillStyle=ink;c.beginPath();
   for(let j=0;j<123;j++){
    const f=j*TAU/123,s=1+.13*Math.sin(f*7)+.17*r()+.11*Math.cos(f*5);
    c.lineTo(128+95*s*Math.cos(f),61+42*s*Math.sin(f))
   }
   c.closePath();c.fill();
   for(let i=0;i<76;i++){c.fillStyle='#440c09b7';c.beginPath();c.arc(w*r(),h*r(),.4+3*r(),0,TAU);c.fill()}
  });
  const liquid=new T.MeshStandardMaterial({map:patch,roughness:.138,metalness:.19,transparent:true,depthWrite:false});
  const pool=a.face(g,liquid,1.13,1.208,f==='panel'?0:-.919,.026,.466);pool.rotation.x=-PI/2;
  const drops=a.instances(g,a.cache('ooze-drop',()=>new T.SphereGeometry(.013,7,6)),a.solid(0x860909,.174,.19),11,()=>null);
  drops.frustumCulled=false;drops.instanceMatrix.setUsage(T.DynamicDrawUsage);
  wells.push({pane,g,plane,pool,drops,phase:r()*3})
 }
 fluid.dispose();
 const now=V(),near=V(),one=new T.Object3D();
 return {wells,
  begin(){
   for(const {pane,g}of wells){g.matrix.copy(pane.matrixWorld);g.matrixAutoUpdate=false;g.matrixWorldNeedsUpdate=true}
  },paint(t,dt,k,emit,glow){
   uniforms.clock.value=t;uniforms.watt.value=a.torch.intensity/59;
   a.torch.getWorldPosition(uniforms.flame.value);
   a.torch.target.getWorldPosition(uniforms.aim.value).sub(uniforms.flame.value).normalize();
   let d=Infinity;
   for(const item of wells){
    const {g,pane,pool,drops,phase}=item;
    const e=now.setFromMatrixPosition(g.matrix).distanceTo(a.cam.position);
    g.visible=pane.visible&&e<11.49;
    if(!g.visible)continue;
    if(e<d){near.copy(now);near.y=1.1;d=e}
    const fill=smooth((t-5.693-phase)/10.31);
    pool.visible=fill>.001;
    const high=a.drowned.visible?a.puddle.height:.014;
    pool.position.y=high+.018;pool.scale.set(.61*fill,.83*fill,1);
    drops.visible=t>4.71+phase&&e<6.77;
    if(drops.visible){
     for(let i=0;i<11;i++){
      const v=mod((t-phase)*(.44+.074*i)+i*4.33,1.529);
      one.position.set(-1.12+i*.23,.991-.94*v*v,.233+.033*v);
      one.scale.set(.516,1.3+v*.53,.516);one.updateMatrix();drops.setMatrixAt(i,one.matrix)
     }
     drops.instanceMatrix.needsUpdate=true
    }
   }
   if(d<5.8&&t>3.765)emit('drip',near,.433,1.122+.492*Math.cos(t*.541))
  }
 }
}

;

// ---- fall ----
// Short-lived ceiling gardens. Each petal follows the stalk while opening,
// then switches to a falling trajectory. The landed petals stay for this visit.
function funeralGarden(a,root,role){
 const rnd=rng(967341),stems=[],points=[],dot=new T.Object3D(),glint=V();
 const tx=paint(120,256,(c,w,h)=>{
  gradient(c,w,h,['#3f020d','#c11019','#ef2837','#be0e1c','#591112','#ecd296']);
  const rnd=rng(877);
  for(let i=0;i<63;i++){
   c.beginPath();c.moveTo(60,256);c.quadraticCurveTo(60+(rnd()-.5)*144,126,i*2,-3);
   c.lineWidth=.4+rnd()*1.27;c.strokeStyle=i%3?'#f6bd9a5b':'#4714075e';c.stroke()
  }
  c.fillStyle='#ffb68259';c.fillRect(58,0,4,h);grain(c,w,h,31,71)
 });
 const mat=new T.MeshStandardMaterial({side:T.DoubleSide,map:tx,bumpMap:tx,bumpScale:.011,roughness:.367,emissive:0xbb0b12,emissiveIntensity:.224});
 const web=new T.PlaneGeometry(1,1,5,12),pt=web.attributes.position;
 for(let j=0;j<pt.count;j++){
  const u=pt.getX(j),v=pt.getY(j)+.5;
  const span=(.048+.511*Math.pow(Math.sin(PI*v),.739))*(1.-.248*Math.sin(v*16.5));
  pt.setXYZ(j,u*span,-v*.91,.265*Math.sin(PI*v)-.143*v*v+.055*Math.sin(v*9)*u-.091*Math.abs(u)*span)
 }
 web.computeVertexNormals();
 const wiry=a.solid(0x401411,.523),red=a.solid(0x651426,.614),burnt=a.solid(0xe98a28,.357,.17);
 const sprays=Array.from({length:3},(_,j)=>{
  const bloom=new T.BufferGeometry(),pp=[],uv=[],ix=[];
  for(let i=0;i<11;i++){
   const theta=i*TAU/11,s=.47+.391*rnd();
   const curve=new T.CatmullRomCurve3([V(0,0,0),V(.273*Math.cos(theta),-.4,.273*Math.sin(theta)),V(.76*Math.cos(theta),-.607+s*.216,.76*Math.sin(theta)),V(Math.cos(theta)*s*1.56,-.66+rnd()*.513,Math.sin(theta)*s*1.56)]);
   const rod=new T.TubeGeometry(curve,9,.009,3,false);
   const n=pp.length/3;
   pp.push(...rod.attributes.position.array);uv.push(...rod.attributes.uv.array);
   for(const q of rod.index.array)ix.push(q+n);
   rod.dispose()
  }
  bloom.setIndex(ix);bloom.setAttribute('position',new T.Float32BufferAttribute(pp,3));bloom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));bloom.computeVertexNormals();return bloom
 });
 const floor=a.group(root);
 const redLight=a.mat('filaments',()=>new T.MeshStandardMaterial({color:0xff8b41,emissive:0xf05218,emissiveIntensity:.321,roughness:.66,side:T.DoubleSide}));
 for(let i=0;i<49;i++){
  const g=a.group(root),side=i%2?1:-1;
  const fx=side*(.27+.71*rnd()),z=8.142-i*.334+rnd()*.25;
  const size=(.172+.144*rnd())*(i%3===1?1.19:.861),drop=.251+rnd()*.598,lean=-.097+.192*rnd(),bend=rnd()*.152;
  a.path(g,wiry,[[0,0,0],[-lean,-drop*.21,bend*.41],[lean*.26,-drop*.681,-bend],[lean,-drop,0]],.014,11,6);
  a.ball(g,red,lean,-drop,0,.044,.041,.044,8);
  for(let j=0;j<5;j++){
   const cap=a.ball(g,burnt,lean+.026*Math.cos(j*TAU/5),-drop-.023,.026*Math.sin(j*TAU/5),.007,.019,.007,7);
   cap.rotation.z=.411*Math.cos(j)
  }
  const threads=a.mesh(g,redLight,sprays[i%3],lean,-drop,0);
  const born=.522*(i%11)+2.127*rnd();
  const item={g,threads,x:fx,y:3.631,z,size,drop,lean,born,phase:rnd()*TAU,old:rnd()*4.845+born+3.86};
  stems.push(item);
  for(let j=0;j<11;j++){
   const angle=j*TAU/11+rnd()*.29,age=item.old+rnd()*2.713;
   const stretch=.671+rnd()*.543;
   points.push({item,angle,age,rot:rnd()*TAU,stretch,lag:rnd()*.681,dist:.246+rnd()*.659,spin:1+rnd()*2.74,
    y:.035+.003*rnd(),speed:1.673+rnd()*.981,tilt:j%2?.675:1.376});
  }
 }
 const petals=new T.InstancedMesh(web,mat,points.length);floor.add(petals);petals.castShadow=true;petals.receiveShadow=true;petals.frustumCulled=false;
 petals.instanceMatrix.setUsage(T.DynamicDrawUsage);
 const colour=new T.Color();
 let placed=0,shaken=0;
 function place(p){
  const seed=p.item;
  const anchor=seed.g.position;
  const flight=p.age+.224;
  const sway=.062*Math.sin(seed.phase+1.677*flight);
  const x0=anchor.x+seed.lean+Math.sin(sway)*seed.drop;
  const y0=anchor.y-seed.drop;
  const z0=anchor.z;
  p.start=V(x0,y0,z0);
  p.into=V(clamp(x0+Math.sin(p.angle)*p.dist,-1.224,1.224),p.y,z0+Math.cos(p.angle)*p.dist*.693)
 }
 const tintA=new T.Color(.68,.51,.647),tintB=new T.Color(.318,.292,.217);
 return {stems,points,get settled(){return placed},get moving(){return shaken},
  begin(){
   for(const s of stems){
    const sign=a.wing.sign;
    const x=clamp(s.x+role.shift*.572,-1.14,1.14)*sign;
    s.g.position.set(x,s.y,s.z);
    if(role.reverse&&stems.indexOf(s)%3===1)s.g.position.set((3.228+(8.212-s.z)*.458)*sign,s.y,-6.912+s.x);
   }
   for(const p of points){
    place(p);
    if(p.item.g.position.x*a.wing.sign>2)p.into.x=p.start.x+.53*Math.sin(p.angle);
    p.touched=0
   }
  },
  paint(t,dt,k,emit,glow){
   let near=Infinity,focus=null;
   placed=0;shaken=0;
   for(const s of stems){
    const age=t-s.born;
    const reach=smooth(age/1.95),loss=1-smooth((t-s.old)/4.576);
    s.g.visible=age>.021;
    if(!s.g.visible)continue;
    s.g.rotation.z=.062*Math.sin(s.phase+1.677*t);
    s.g.scale.y=reach;
    s.threads.scale.setScalar(Math.max(.001,s.size*.863*smooth((age-1.026)/1.526)*loss));
    const d=s.g.position.distanceToSquared(a.cam.position);
    if(d<near&&loss>.053){near=d;focus=s}
   }
   const level=a.drowned.visible?a.puddle.height+.013:0;
   let index=0;
   for(const p of points){
    const s=p.item,age=t-s.born-p.lag;
    if(age<.05)continue;
    const size=s.size*p.stretch,release=t-p.age,rot=p.angle;
    if(release<0){
     const bud=smooth(age/1.544),open=smooth((age-1.046)/1.231);
     const at=s.g.position,wind=s.g.rotation.z;
     dot.position.set(at.x+s.lean+Math.sin(wind)*s.drop*s.g.scale.y,at.y-s.drop*s.g.scale.y,at.z);
     dot.rotation.set(-(.176+open*p.tilt)*(1-.413*smooth((release+1.266)/1.266)),rot+.16*Math.sin(t*1.5+rot),.071*Math.sin(rot*3.1),'YXZ');
     dot.scale.setScalar(Math.max(.0006,size*bud))
    }else{
     const u=clamp(release/p.speed);
     const falling=Math.pow(u,1.32);
     const gust=Math.sin(PI*u);
     dot.position.lerpVectors(p.start,p.into,smooth(u));dot.position.y=mix(p.start.y,p.y+level,falling);
     if(u<1){
      dot.position.x+=.321*Math.cos(8.12*u+p.angle)*gust;
      dot.position.z+=.22*Math.sin(6.58*u+p.angle)*gust;
      dot.position.y+=.072*gust*Math.sin(8*u+p.rot);shaken++
     }else{
      placed++;
      const d=dot.position.distanceToSquared(a.pos);
      if(d<.158&&a.look>.36&&p.touched<=0){
       p.touched=.72;
       const dir=Math.atan2(p.into.z-a.pos.z,p.into.x-a.pos.x);p.dir=dir
      }
      if(p.touched>0){
       p.touched=Math.max(0,p.touched-dt);
       p.into.x+=.183*Math.cos(p.dir)*dt;p.into.z+=.184*Math.sin(p.dir)*dt;
       dot.position.y+=.072*Math.sin(PI*p.touched/.72)
      }
      if(level>0)dot.position.y+=.005*Math.cos(p.angle+t)
     }
     dot.rotation.set(PI*.5+Math.sin(p.spin*TAU*u)*gust*1.687,p.rot+Math.cos(u*14)*gust+.093*level*t,Math.sin(p.rot+17*u)*gust*1.75,'YXZ');
     dot.scale.set(size*.68,size*.83,size*mix(1,.166,smooth((u-.75)/.25)))
    }
    const mature=smooth((release+1.3)/3.21);
    colour.copy(tintA).lerp(tintB,mature).multiplyScalar(1.314+.227*Math.sin(p.rot));
    petals.setColorAt(index,colour);dot.updateMatrix();petals.setMatrixAt(index++,dot.matrix)
   }
   petals.count=index;petals.instanceMatrix.needsUpdate=true;
   if(petals.instanceColor)petals.instanceColor.needsUpdate=true;
   if(focus&&near<32){
    glint.copy(focus.g.position);glint.y-=.95;
    emit('page',glint,t<7?.274:.471,t<7?2.717:.952);
    glow.position.copy(glint);glow.color.setHex(0xeb1735);glow.distance=3.132;
    glow.intensity=2.367*smooth(t/2)*(1-smooth((t-7.9)/8.5))
   }
  }
 }
}
// Split enamel roots and ridges are real geometry. Gravity and the first
// two bounces are integrated with fixed time steps, followed by foot contact.
function rattleTeeth(a,g,role){
 const r=rng(130411);
 function molar(pointed){
  const pos=[],idx=[],uv=[];
  const arc=(xc,zc,n,rows)=>{
   let q=pos.length/3;
   for(let j=0;j<rows.length;j++){
    const [h,rad,d,lean]=rows[j];
    for(let i=0;i<=n;i++){
     const t=i*TAU/n,b=Math.cos(t),c=Math.sin(t),w=1+.068*Math.cos(t*4)+.04*Math.sin(t*2);
     pos.push(xc+lean+rad*b*w,h+(h>.16?.102*Math.sin(4*t)*rad:0),zc+d*c*w);
     uv.push(i/n,h*.69+.532);
     if(i<n&&j+1<rows.length){
      const f=q+j*(n+1)+i;
      idx.push(f,f+n+1,f+1,f+1,f+n+1,f+n+2)
     }
    }
   }
  };
  arc(0,0,12,[[-.11,.01,.01,0],[-.04,.23,.192,0],[.13,.287,.211,0],[.326,.317,.22,-.001],[.431,pointed?.178:.284,.192,.025],[.49,pointed?.042:.198,.112,.028],[pointed?.515:.452,.001,.001,.052]]);
  for(let x of [-1,1])arc(x*.113,0,7,[[-.54,.003,.003,x*.118],[-.42,.057,.061,x*.066],[-.212,.091,.083,x*.027],[-.01,.128,.166,0],[.093,.077,.083,0]]);
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();return geo
 }
 const old=paint(64,128,(c,w,h)=>{gradient(c,w,h,['#fffedc','#d0b484','#fff5cb','#cdac74','#69412a','#43251b']);grain(c,w,h,38,431)});
 const bone=new T.MeshStandardMaterial({map:old,roughness:.247,bumpMap:old,bumpScale:.004,emissive:0x5f482f,emissiveIntensity:.115});
 const sets=[0,1].map((k)=>new T.InstancedMesh(molar(k),bone,102));
 for(const part of sets){part.castShadow=part.receiveShadow=true;part.frustumCulled=false;part.instanceMatrix.setUsage(T.DynamicDrawUsage);g.add(part)}
 const fallen=Array.from({length:204},(_,j)=>({n:j,pos:V(),speed:V(),size:(j%7?.044:.086)+.036*r(),
     x:r()*2.19-1.095,z:8.12-15.281*r(),t:6.64*r(),spin:r()*TAU,w:r()*TAU,turn:r()<.5?-1:1}));
 const sample=new T.Object3D(),foot=V();
 let strikes=0;
 return {fallen,get strikes(){return strikes},
  begin(){
   strikes=0;
   for(let p of fallen){
    p.pos.set(p.x,3.366,p.z);
    if(role.reverse&&p.n%3===1)p.pos.set((3.731+(p.z+6.804)*.392)*a.wing.sign,3.311,-6.976+p.x);
    p.speed.set(.042*Math.sin(p.w),0,.113*Math.sin(p.spin));p.tumble=0;p.rest=false;p.next=0
   }
  },paint(t,dt,k,emit,glow){
   const st=dt/Math.ceil(dt/.017);
   let best=7.45,anchor=null;
   for(const mesh of sets)mesh.count=0;
   for(const p of fallen){
    const sec=t-p.t*.877-(p.n%2)*.96;
    if(sec<0)continue;
    const v=p.speed,x=p.pos,dist=Math.hypot(x.x-a.pos.x,x.z-a.pos.z);
    if(p.rest&&t>p.next&&dist<.384&&a.look>.314){
     const ratio=Math.atan2(x.z-a.pos.z,x.x-a.pos.x);
     v.set(Math.cos(ratio)*1.491,.6+.26*Math.cos(p.w),Math.sin(ratio)*1.412);p.rest=false;p.next=t+.71
    }
    const height=(a.drowned.visible?a.puddle.height:.018)+p.size*.235;
    for(let j=0;j<Math.ceil(dt/.017)&&!p.rest;j++){
     v.y-=9.781*st;x.addScaledVector(v,st);
     p.tumble+=st*(6+Math.abs(v.y)*2.1);
     if(x.y<height){
      strikes++;
      if(dist<best&&v.y<-1.31){best=dist;anchor=x}
      x.y=height;v.y*=-.311;
      v.x=.718*v.x+.178*Math.cos(p.tumble+p.spin);v.z=.718*v.z+.174*Math.sin(p.w+p.tumble);
      if(v.y<.199)p.rest=true
     }
    }
    if(p.rest)x.y=height;
    sample.position.copy(x);sample.rotation.set(p.rest?p.turn*PI/2:p.tumble,p.w+p.tumble*.233,p.rest?.072:p.spin+p.tumble*.544,'YXZ');
    sample.scale.setScalar(p.size*smooth(sec/.214));sample.updateMatrix();
    const mesh=sets[p.n%2];mesh.setMatrixAt(mesh.count++,sample.matrix)
   }
   for(const m of sets)m.instanceMatrix.needsUpdate=true;
   if(anchor)emit('lock',anchor,.285,.106,{open:7817,wet:1.061,sec:.261});
  }
 }
}

;

// ---- darkroom ----
// The sixth bay is a real opening between the east gallery and a photographic lab.
// The drawers, the back of the door, a passenger ledger and the drying line are
// rendered from either side of the threshold. No teleport at the threshold.
function redRoom(a){
 let C=6.75;const front=-8.90,back=-13.57,root=a.group(null,C,0,front),p=a.p;
 const oak=p.ink,cu=p.brass,black=a.solid(0x17151a,.86),kraft=a.solid(0xc1a471,.94),wet=a.solid(0x32423e,.18,.35);
 const rng0=rng(3817),seat=a.doors.find(x=>x.key==='secret');
 const paintW=p.paper.clone();paintW.color.setHex(0x594640);const soot=p.roof.clone();soot.color.setHex(0x312629);
 const shade=p.boards.clone();shade.color.setHex(0x69462f);
 const green=a.solid(0x283a39,.67,.21),iron=p.iron;
 const n=4.67,w=4.47;
 a.face(root,shade,w,n,0,0,-n*.5).rotation.x=-PI/2;
 a.face(root,soot,w,n,0,3.59,-n*.5).rotation.x=PI/2;
 a.face(root,paintW,w,3.66,0,1.811,-n);
 for(const i of [-1,1]){
  a.face(root,paintW,n,3.69,i*w/2,1.81,-n/2,-i*PI/2);
  a.face(root,paintW,(w-1.43)/2,3.67,i*(w+1.43)/4,1.81,-.012,PI);
  a.box(root,oak,.145,3.7,n,.0+i*(w/2+.08),1.82,-n*.5);
  a.box(root,oak,.145,.162,n,i*(w/2-.033),.085,-n*.5);
  a.box(root,cu,.167,.019,n,i*(w/2-.037),.179,-n*.5);
  a.box(root,oak,.109,2.63,.19,i*.758,1.318,.011);
  a.box(root,p.stain,.168,.171,n,i*1.23,3.45,-n/2)
 }
 a.box(root,oak,w,1.13,.14,0,3.11,-.064);a.box(root,cu,1.711,.058,.176,0,2.584,0);
 a.box(root,p.stain,1.44,.03,.52,0,.015,.144);
 a.face(seat.knob,a.solid(0x301c17),1.401,2.539,0,1.275,-.037,PI);
 a.ball(seat.knob,cu,.547,1.061,-.139,.062,.067,.081);
 a.box(seat.knob,cu,.091,.281,.032,.55,1.037,-.071);
 const rack=a.group(root,0,0,-4.24);
 a.box(rack,oak,2.61,2.124,.67,0,1.086,0,.035);
 a.box(rack,black,2.441,1.937,.029,0,1.08,.345);
 for(let y of [.11,.739,1.376,2.023,2.124])a.box(rack,p.wood,2.687,.079,.847,0,y,.035,.015);
 for(let x of [-1.247,0,1.247]){
  a.box(rack,oak,.109,2.064,.816,x,1.032,.041,.012);
  a.box(rack,cu,.023,1.947,.027,x,1.068,.446)
 }
 const drawers=[],labels=['人事','领用','退信','账册','底片','清运'];
 for(let row=0;row<3;row++)for(let col=0;col<2;col++){
  const id=row*2+col,x=col?.621:-.621,y=1.701-row*.631,b=a.moving(a.group(rack,x,y,.4));
  a.box(b,oak,1.111,.539,.091,0,0,0,.015);
  a.box(b,p.stain,1.042,.459,.048,0,0,.053,.012);
  a.box(b,cu,.344,.157,.018,0,.072,.086,.009);
  a.label(b,0,.072,.102,.312,.128,labels[id],'#231c16','#bea47d','serif',.653);
  for(const side of [-1,1]){
   a.ball(b,cu,side*.127,-.078,.104,.033,.042,.031,10);
   a.box(b,p.wood,.053,.36,.686,.519*side,-.043,-.348);
   a.ball(b,iron,side*.434,.111,.082,.012,.012,.012,9)
  }
  a.path(b,p.gilt,[[-.127,-.085,.097],[-.124,-.092,.158],[0,-.12,.17],[.124,-.092,.158],[.127,-.085,.097]],.013,12);
  a.box(b,p.ink,1.046,.055,.661,0,-.207,-.362);
  for(let j=0;j<13;j++){
   const d=a.group(b,rng0()*.59-.294,-.146+rng0()*.193,-.313+(rng0()-.5)*.166,(rng0()-.5)*.261);
   a.box(d,j%4?kraft:green,.291,.043,.339);
   a.box(d,oak,.025,.05,.345,-.117,0,0)
  }
  a.batch(b);drawers.push({id,b,open:false,label:labels[id],z:.4,velocity:0});
 }
 // A row of medicine bottles catches the spill of a photographic safelight.
 const table=a.group(root,-1.886,0,-2.664,PI/2);
 a.box(table,oak,2.79,.891,.64,0,.448,0,.024);a.box(table,wet,2.887,.114,.715,0,.923,0,.025);
 for(let i=0;i<14;i++){
  const h=.17+.249*rng0(),x=i*.18-1.18,z=.283*rng0()-.15;
  const glass=i%2?green:iron;
  a.cyl(table,glass,.074,.064,h,x,.984+.5*h,z,10);
  a.cyl(table,kraft,.0748,.0731,h*.34,x,1.006+.42*h,z,12);
  a.cyl(table,glass,.033,.072,.047,x,1.003+h,z,12);
  a.cyl(table,cu,.037,.036,.042,x,1.039+h,z,10)
 }
 for(let i of [-1,1]){
  const d=1.316*i;a.cyl(root,iron,.044,.044,3.52,d,1.737,-4.502);
  for(let y of [.3,1.6,2.7,3.1])a.cyl(root,cu,.065,.065,.129,d,y,-4.504);
  a.path(root,cu,[[d,2.79,-4.504],[d*1.35,2.79,-4.504],[d*1.58,2.53,-4.22],[d*1.58,2.54,-.28]],.031,23)
 }
 const line=a.group(root,1.63,2.41,-2.31,-PI/2);
 a.path(line,iron,[[-2.23,.18,0],[0,0,0],[2.22,.18,0]],.011,17);
 const papers=[];
 for(let i=0;i<9;i++){
  const x=.442*(i-4),y=.041*x*x,b=a.moving(a.group(line,x,y,0,rng0()*.348-.17));
  a.box(b,kraft,.36,.458,.012,0,-.211,0);
  a.face(b,a.portraitPaper,.318,.37,0,-.204,.008);a.box(b,p.wood,.033,.097,.038,0,0,0);
  papers.push(b)
 }
 const bulb=a.moving(a.group(root,.59,3.45,-3.219));
 const glow=a.basic(0xfd4830);
 a.cyl(bulb,iron,.017,.017,.698,0,-.334,0,8);
 a.cyl(bulb,oak,.06,.211,.152,0,-.717,0);
 a.ball(bulb,glow,0,-.814,0,.057,.074,.057);const haze=a.glow(bulb,0xff3b15,0,-.881,.013,1.748,1.532,.59);
 const red=a.face(rack,a.mat('bleed',()=>new T.MeshBasicMaterial({color:0xe43117,transparent:true,map:a.soft,opacity:.12,depthWrite:false,blending:T.AdditiveBlending})),3.91,1.81,.35,2.11,.575);
 const vapour=lostLight(a,root,-1.33,1.439,-3.337,1.466,3.23,.769,74.2,2).g;
 const papersOnFloor=a.group(root,0,.009,-2.55);
 for(let i=0;i<21;i++){
  const x=rng0()*3.53-1.7,z=rng0()*3.62-1.71;
  const b=a.group(papersOnFloor,x,i*.001,z,rng0()*5);
  a.box(b,i%4?kraft:p.mat,.217,.002,.312);if(i%3===0)a.box(b,green,.19,.006,.259)
 }
 const pins=[],whisper=a.group(a.doorBay,1.126,1.39,.055);
 for(let i of [-1,1])a.box(whisper,cu,i>0?.219:.251,i>0?.395:.422,.064,0,0,.065*i);
 a.box(whisper,oak,.199,.36,.037,0,0,.117);
 for(let i=0;i<9;i++)a.box(whisper,p.gilt,.17,.018,.03,0,(4-i)*.034,.132,.004);
 const receiver=a.group(a.benchBay,1.228,1.704,.076);
 for(let i=0;i<3;i++){
  const x=.079*(i-1);a.cyl(receiver,iron,.029,.029,3.304,x,0,.08,11);
  for(let h of [-1.14,-.43,.165,.91])a.cyl(receiver,cu,.036,.036,.082,x,h,.08,9)
 }
 const gasket=a.ring(receiver,cu,0,-.24,.128,.114,.021);a.cyl(receiver,oak,.019,.019,.284,0,-.245,.128).rotation.x=PI/2;
 for(let i=0;i<6;i++){const g=a.group(receiver,0,-.24,.137);g.rotation.z=TAU*i/6;a.box(g,cu,.014,.115,.026,0,.058,0)}
 a.batch(receiver);a.batch(whisper);a.batch(root);
 const motes=a.dust(root,188,[3.73,3.3,4.21],0xbaa286,.012,.39,false);motes.position.set(.0,1.89,-2.27);
 const entry=V(C,0,-7.36),centre=V(C,0,-10.62),threshold=V(C,0,-9.94);
 const isIn=v=>v.z<-8.42&&Math.abs(v.x)>4;
 const lab={root,entry,centre,isIn,drawers,labels,aperture:0,door:seat.leaf,crossed:false,peak:0,unlatched:false,
  align(s){C=6.75*s;root.position.x=entry.x=centre.x=threshold.x=C},
  reset(){
   this.aperture=0;this.peak=0;this.crossed=false;this.unlatched=false;this.door.rotation.y=0;
   this.next=rand(8,31);
   for(const b of drawers){b.open=false;b.velocity=0;b.z=b.b.position.z=.4}
  },
  open(forced=false){
   this.peak=rand(15,24);this.next=rand(46,74);this.unlatched=true;
   fx.at('hinge',V(C,1.341,-8.67),.91,{radius:7,wet:.81});
   if(!forced&&pref.caption)cue('〔 转角尽头，一扇房门自己开了 〕',2.9)
  },
  enter(){
   if(!this.unlatched)this.open(true);
   a.wayTo(this.centre,{point:V(C,1.38,-13.026)});
   cue('门后是一间暗房。',4)
  },
  bound(v){
   if(!this.unlatched||this.aperture<.71)return false;
   const inside=isIn(a.pos);
   if(v.z>-8.11||Math.abs(v.x)<4)return false;
   if(v.z>-10.12){
    if(!inside&&Math.abs(v.x-C)>.449)return false;
    v.x=clamp(v.x,C-.41,C+.475)
   }else{
    if(!inside)return false;
    v.z=clamp(v.z,-12.099,-10.112);v.x=clamp(v.x,C-1.046,C+.93)
   }
   v.y=0;return true
  },
  update(dt,dossier){
   const inside=isIn(a.pos),nextDoor=Math.abs(a.pos.x-C)<1.45&&a.pos.z<-7.83;
   if(!this.unlatched&&a.lap>=1&&!a.dawn&&(this.next-=dt)<=0&&a.pos.x*a.wing.sign>1.5)this.open();
   if(this.unlatched&&!inside&&!nextDoor&&!a.autoWalk&&(this.peak-=dt)<=0){
    this.unlatched=false;fx.at('hinge',V(C,1.341,-8.67),.59,{radius:5})
   }
   this.aperture=damp(this.aperture,this.unlatched||inside?1:0,3.8,dt);
   if(this.aperture>.001)this.door.rotation.y=1.63*smooth(this.aperture);
   if(inside&&!this.crossed){
    this.crossed=true;this.peak=18;
    if(!a.saveBits.includes('14')){a.saveBits.push('14');a.checkpoint()}
    fx.at('knock',V(C-.55,1.27,-12.9),.68,{radius:4});cue('十四号房　/　暗房',3)
   }else if(this.crossed&&!inside){this.crossed=false;this.peak=Math.max(6,this.peak);a.updateGoal()}
   root.visible=this.aperture>.001||inside||a.pos.x*a.wing.sign>3.3;
   const shadow=smooth((-a.pos.z-8.35)*.59)*(Math.abs(a.pos.x)>4?1:0);
   if(root.visible){
    for(const b of drawers){
     const h=Math.min(dt,.043);
     b.velocity+=((b.open?1.002:.4)-b.z)*h*122-b.velocity*h*16;
     b.b.position.z=b.z+=b.velocity*h
    }
    vapour.visible=pref.scare>0&&a.pos.z>-10.42&&!a.dawn;
    motes.rotation.y=Math.sin(a.t*.22)*.067;
    bulb.rotation.z=.069*Math.sin(a.t*2.61);
    red.material.opacity=haze.material.opacity*.161;
    haze.material.opacity=.53+.125*Math.sin(a.t*.8);
    papers.forEach((g,i)=>g.rotation.x=.137*Math.sin(a.t*1.42+i*.72))
   }
   a.wallLamp.position.set((7.66-.29*shadow)*a.wing.sign,2.04+.52*shadow,-6.5-5.62*shadow);
   a.wallLamp.color.setRGB(mix(.99,.91,shadow),mix(.38,.032,shadow),mix(.09,.006,shadow));a.wallLamp.intensity*=1-shadow*.73;
   a.scene.environmentIntensity=.26-.233*shadow;a.wash.intensity*=1-.87*shadow;
   a.noon.intensity*=1-.99*shadow;
   if(inside){a.pin.visible=a.dot.visible=a.streak.visible=false}
  }
 };
 return lab
}

;

// ---- dossier ----
// Evidence is stored as identifiers. Only progress is written to localStorage.
const FILES={
 portrait:['撕开的合照','拼图','相框里三个人的身旁还有一只手。磨损的袖扣上刻了一个「闻」字。','旧合照的下沿有道裂缝。试着寻找相纸的碎片。'],
 spectrum:['玻璃上的指印','分光','洗印照片时，有人从底片上抹掉了穿制服的值班人。指印留在玻璃内侧。','海窗上夹着一块彩色玻璃。试着用不同的光看它。'],
 morse:['管道里的 27','译码','铜管传出二十七号台的呼号。有人从水下接通了早已注销的总机。','听听转角的暖气管。短声是点，长声是划。'],
 number:['总机接线单','听辨','墙后的低语留下了四位号码。拨通后，出纸口吐出一张纸条。「末次来电 · 二十七号台。」','十三号房门边的铜格栅里有人。记住号码，再去拨电话。'],
 voucher:['盖了章的底单','搜查','一张安置费底单。死者一栏裹着湿棉线，收款时间比求救早了二十分钟。','转角处偶尔敞开的十四号房。黑暗中有一排抽屉。'],
 witness:['底片里的值班人','推论','磨损的袖扣和相纸内侧的指印叠在一起。被刮掉的人是陆闻，也是当天唯一接触过底片的人。','有些痕迹只在照片上留下，有些在玻璃上。'],
 ringing:['来电发生在停机后','推论','总机记录与铜管呼号来自同一个地方。空房录音覆盖了真正的第二次求救。','把听见的两件事摆到一起。'],
 verdict:['伪造的撤离名单','推论','这笔钱在第二次求救前就被领走了。陆闻听完了那一通电话，才按下抹音键。','对一下那通被抹掉的电话和签收时间。']
};
const COMBOS=[['portrait','spectrum','witness'],['morse','number','ringing'],['ringing','voucher','verdict']];
const stampTime=t=>formatNum(Math.floor(Math.max(0,Math.ceil(t))/60))+':'+formatNum(Math.max(0,Math.ceil(t))%60);
const CLOCKED=new Set(['torn','glass','codes','dialer','phone','radio','clock','lock','board','benchSignal','grille']);
class Investigation{
 constructor(a,state){
  this.a=a;this.clock=14*60;
  const s=state?.dossier||{},num=(n,def,max)=>Number.isFinite(n)?clamp(n,0,max):def;
  this.life=num(s.life,100,100);this.elapsed=num(s.elapsed,0,this.clock);this.finished=false;
  const safe=arr=>new Set((Array.isArray(arr)?arr:[]).filter(k=>typeof k==='string'&&Object.hasOwn(FILES,k)));
  this.saved=[...safe(s.bag)];this.seen=safe(s.seen);this.listened=s.listened===true;this.heardMorse=s.morse===true;
  this.order=this.makeTiles(s.order);this.spectrum=new Set((Array.isArray(s.bands)?s.bands:[]).filter(k=>[0,1,2].includes(k)));
  this.compared=[];this.cabinet=Number.isInteger(s.key)&&s.key>=0&&s.key<6?s.key:Math.floor(rand(0,6));
  this.opened=(s.opened||0)&63;this.rest=null;this.lastVideo=-1;
  this.nextRest=this.elapsed+rand(19,32);this.nextSave=this.elapsed+4;
  this.lastWatcher=null;this.nextPipe=0;this.nextVoice=0;this.totalRest=num(s.totalRest,0,999);
  this.cab=a.darkroom;this.nodes={};this.bind();this.view(true);this.render()
 }
 makeTiles(t){
  if(Array.isArray(t)&&t.length===9&&t.slice().sort().join('')==='012345678'&&t.every(Number.isInteger))return t.slice();
  const b=[0,1,2,3,4,5,6,7,8];for(let i=8;i>0;i--){const j=Math.floor(rand(0,i+1));[b[i],b[j]]=[b[j],b[i]]}
  if(b.every((p,i)=>p===i))b.reverse();return b
 }
 get price(){const span=this.elapsed/this.clock;return 1+.94*span+1.27*span*span}
 get playing(){return !this.finished&&!this.a.dawn}
 get letters(){return this.a.lap+Number(this.a.found)}
 get hits(){return this.letters+this.a.saveBits.length+this.saved.length}
 pack(){return {life:this.life,elapsed:this.elapsed,bag:this.saved,seen:[...this.seen],listened:this.listened,morse:this.heardMorse,order:this.order,bands:[...this.spectrum],key:this.cabinet,opened:this.opened,totalRest:this.totalRest}}
 view(flag){
  $('investigation').hidden=!flag;$('openFiles').hidden=!flag;
  $('restHint').hidden=!flag||!this.rest;
  if(!flag){$('restWatch').hidden=true;$('budget').hidden=true}
 }
 render(){
  if(!this.playing)return;
  const k=Math.ceil(this.life),remain=this.clock-this.elapsed;
  put('nightLeft',stampTime(remain));put('breathValue',k+'');put('clueTotal','案卷 '+this.hits);
  const line=$('lifeLine'),cost=this.price.toFixed(2);
  if(line.dataset.value!==String(k)){line.dataset.value=k;line.style.setProperty('--amount',k+'%')}
  line.classList.toggle('strained',k<=25||remain<=90);
  put('wear','×'+cost);
  if(dialog&&CLOCKED.has(dialog))put('budget',stampTime(remain)+'　/　体力 '+k+'　/　消耗 ×'+cost)
 }
 deduct(base){
  if(!this.playing)return true;
  this.life=clamp(this.life-base*this.price,0,100);
  if(this.life<=0){this.settle('体力耗尽');return false}
  this.render();return true
 }
 time(delta){
  if(!this.playing||busy||document.hidden)return;
  $('budget').hidden=!CLOCKED.has(dialog);
  if(screenMode>=0){this.movie(delta,screenMode);return}
  if(dialog&&!CLOCKED.has(dialog)){if(this.lastWatcher)this.breakWatch();return}
  if(this.a.passage)return;
  this.a.power?.drain(delta);
  this.elapsed+=delta;
  if(this.elapsed>=this.clock){this.elapsed=this.clock;this.settle('天亮了');return}
  if(!this.deduct(.008*delta))return;
  if(this.elapsed>this.nextSave){this.nextSave=this.elapsed+5;this.a.checkpoint()}
  if(!this.rest&&this.elapsed>=this.nextRest&&this.life<94)this.invite();
  if(this.rest&&this.elapsed>=this.rest.expire){
   this.rest=null;this.nextRest=this.elapsed+rand(16,29);$('restHint').hidden=true;this.breakWatch()
  }
  if(this.rest){
   const e=this.rest;
   const obj=!dialog&&this.a.target?.type==='screen'?this.a.target.id:-1;
   if(obj>=0||this.lastWatcher)this.movie(delta,obj);
   if(this.rest)put('restCountdown',Math.max(0,Math.ceil(e.expire-this.elapsed))+'s')
  }
 }
 invite(){
  if(!this.playing||this.rest)return;
  const choice=[0,1,2].filter(i=>i!==this.lastVideo);
  const id=this.lastVideo=choice[Math.floor(rand(0,choice.length))];
  const seconds=Math.floor(rand(5,10)),label=Media.label(id);
  this.rest={id,seconds,label,elapsed:0,expire:this.elapsed+rand(44,62),bonus:Math.floor(rand(13,25))};
  put('restScreen',label);put('restHow','回神 · 连续 '+seconds+' 秒');put('restCountdown','');
  $('restHint').hidden=false;this.breakWatch();
  if(!dialog)fx.at('signal',Media.point(id),.47,{radius:7,sec:2.6})
 }
 breakWatch(){
  if(this.rest)this.rest.elapsed=0;this.lastWatcher=null;
  $('restWatch').hidden=true;$('restArc').style.transform='scaleX(0)'
 }
 movie(dt,id){
  const r=this.rest;if(!r)return;
  const focused=screenMode>=0,node=$('restWatch');
  const v=Media.source(r.id).v,t=v.currentTime;
  const valid=id===r.id&&!document.hidden&&v.readyState>=2&&!v.paused&&!v.ended&&!v.seeking&&!v.error&&v.playbackRate>0;
  const prev=this.lastWatcher;
  const d=prev&&prev.v===v?t-prev.t:0;
  const loop=v.loop&&prev&&prev.v===v&&d<0&&v.duration+d<.42;
  if(!valid||!prev||prev.v!==v||!loop&&(d<-.08||d>Math.max(.29,dt*v.playbackRate*2.2))){
   this.breakWatch()
  }else if(loop||d>0){
   // Credit only time actually viewed. A pause, file swap or seek breaks the hold.
   r.elapsed+=Math.min(.14,dt+prev.silent)
  }else if(prev.silent+dt>.23)this.breakWatch();
  if(valid)this.lastWatcher={v,t,silent:d===0&&this.lastWatcher?(prev?.silent||0)+dt:0};
  const progress=clamp(r.elapsed/r.seconds);
  $('restArc').style.transform='scaleX('+progress+')';node.hidden=!focused;
  if(focused){
   put('restFocusText',(id!==r.id?'回神 · '+r.label:valid?'凝神观看':'等待播放')+'　'+r.elapsed.toFixed(1)+' / '+r.seconds+' 秒');
   $('restFocusBar').style.transform='scaleX('+progress+')'
  }
  if(progress>=1){
   this.rest=null;this.breakWatch();const before=Math.ceil(this.life);
   this.life=Math.min(100,this.life+r.bonus);this.totalRest++;
   $('restHint').hidden=true;this.nextRest=this.elapsed+rand(51,92);this.render();
   this.a.checkpoint();say('呼吸渐渐平稳　·　恢复 '+(Math.ceil(this.life)-before)+' 点体力',3400)
  }
 }
 restore(){if(this.rest&&active())Media.watch(this.rest.id)}
 movement(distance,run){return !distance||this.deduct(distance*(run?.334:.188))}
 record(k){
  if(!this.playing||this.saved.includes(k))return false;
  this.saved.push(k);this.seen.add(k);this.a.checkpoint();this.render();fx.play('page',.21,.85);return true
 }
 inspectFile(k){
  if(!this.playing)return;
  const added=this.record(k),[title,type,text]=FILES[k];
  showPanel({id:'evidence',cap:(added?'新线索 +5':'已归档')+'　/　'+type,title,html:'<div class="paper">'+text+'</div><p class="tip">案卷里有 '+this.saved.length+' 份物证与推论。两条相关的线索可以拼出新的结论。</p>',buttons:[['翻开案卷',()=>this.board()],['收好',null,'primary']]})
 }
 score(){
  const letter=this.letters*8,side=this.a.saveBits.length*4,proof=this.saved.filter(k=>!COMBOS.some(c=>c[2]===k)).length*5;
  const link=this.saved.length*5-proof,total=letter+side+proof+link;
  return {letter,side,proof,link,total,mark:total>=95?'S':total>=80?'A':total>=60?'B':total>=40?'C':'D'}
 }
 result(){
  const {letter,side,proof,link,total,mark}=this.score();
  const record=Math.max(Number(storage.get('bestFiles',0))||0,total);storage.set('bestFiles',record);
  const items=LETTERS.slice(0,this.letters).map(l=>'残页 · '+l.title)
   .concat(this.a.saveBits.map(x=>({'13':'门后车票','14':'暖气管','desk':'值班簿'})[x]),this.saved.map(k=>FILES[k][0]));
  return '<section class="caseResult"><div class="scoreGrid"><div class="rankMark">'+mark+'</div><div class="totalNum"><strong>'+total+'</strong> / 100<small>本机最高 '+record+'</small></div><div class="statTime">调查 '+stampTime(Math.floor(this.elapsed))+'<small>取证 '+this.hits+' / 17　回神 '+this.totalRest+' 次</small></div></div>'+
   '<div class="fileScores">'+[['信件',letter,48],['旁证',side,12],['物证',proof,25],['推论',link,15]].map(([label,n,max])=>'<div>'+label+'<br><b>'+n+'</b> / '+max+'</div>').join('')+'</div>'+
   '<details class="fileDetail"><summary>本次线索清单　·　'+items.length+' 份</summary><p>'+(items.join('　/　')||'仅留下了一卷空白底片。')+'</p><small>每封残页 8 分，每份旁证 4 分，隐藏物证和推论各 5 分。</small></details></section>'
 }
 settle(reason){
  if(!this.playing)return;
  this.finished=true;this.view(false);this.a.autoWalk=null;this.a.turnAim=null;this.a.timeouts=[];this.a.passage=null;
  this.a.ghost.root.visible=false;this.a.visitor=null;this.a.jolt=0;this.a.flick=0;fx.field?.stopRecord();
  $('flash').style.opacity='0';$('shutter').style.opacity='0';cue('');actionHint('');
  storage.set('saved',null);
  const text=this.letters===6?'六张信纸已收齐。天光从封口照了进来，信封上没有收件人。':this.hits?'你把查到的东西裹进外套。公馆的门开了。有人会读完这些记录。':'窗外有邮车经过。没有人敲门。';
  showPanel({id:'caseEnd',cap:'长汐公馆　/　'+reason,fixed:true,wide:true,title:'调查结算',html:this.result()+'<p>'+text+'</p>',buttons:[['返回选场',goHome],['留在公馆',()=>this.free()],['再访公馆',()=>{goHome();start(true)},'primary']]});
  panel().classList.add('recordPanel')
 }
 free(){
  const a=this.a;
  this.finished=true;this.view(false);a.fade=0;a.dawn=true;a.wing.atMovie();
  a.pin.visible=a.dot.visible=a.streak.visible=false;a.setLamp(false,false);a.ghost.root.visible=false;a.visitor=null;
  a.exitDoor.rotation.y=0;a.exitPlane.visible=false;a.timeouts=[];$('shutter').style.opacity=0;
  chapter('长汐公馆　/　放映时间','自由观影','')
 }
 bind(){
  const a=this.a,c=this.cab;
  const add=(id,where,size,stand,tag,go,when=()=>true,rad=2.71)=>{
   const t={id,rad,type:'action',point:where.clone(),stand,label:()=>tag,run:()=>{
    if(!this.playing||a.passage||!when())return;
    a.turnAim=null;a.autoWalk=null;
    if(this.deduct(.53))go()
   },disabled:()=>!when()||!this.playing};
   a.hitArea(a.scene,...where.toArray(),...size,t);
   this.nodes[id]=t;a.tasks.push(t);return t
  };
  const loc=(parent,x,y,z)=>parent.localToWorld(V(x,y,z));
  add('whisper',loc(a.doorBay,1.12,1.374,.19),[.37,.91,.674],V(-.43,0,4.31),'铜格栅',()=>this.grille(),()=>!a.dawn);
  add('pipes',loc(a.benchBay,1.217,1.599,.24),[.63,2.7,.57],V(2.93,0,-7.06),'铜管',()=>this.codes(),()=>!c.isIn(a.pos));
  add('glass',loc(a.archedBay,.798,1.32,.472),[.54,.712,.243],V(.39,0,-7.01),'棱镜',()=>this.glass(),()=>!c.isIn(a.pos));
  const glass=a.group(a.archedBay,.798,1.314,.408);
  const m=a.p;for(let i=0;i<3;i++){
   const col=[0x70cad5,0xe4d992,0xe5876b][i],g=a.group(glass,0,.061*(i-1),0);
   a.box(g,m.brass,.32,.033,.142,0,0,0,.008);a.box(g,a.basic(col),.22,.015,.026,0,.014,.073);
   if(!i){a.box(g,m.wood,.39,.112,.196,0,-.076,0,.02);a.rod(g,m.brass,[.11,-.063,-.026],[.11,-.063,-.44],.028)}
  }
  const prism=a.cyl(glass,a.solid(0x80b7cd,.12,.75),.086,.154,.181,0,.173,0,3);
  a.ring(glass,m.gilt,0,.156,0,.16,.014);a.glow(glass,0x72bbef,0,.188,.04,.506,.506,.46);
  a.batch(glass);
  add('photoBits',loc(a.portraitBay,-.651,1.15,.186),[.49,.733,.654],V(-.313,0,-.022),'相纸碎片',()=>this.tiles());
  const q=a.group(a.portraitBay,-.638,1.151,.192,-.05);
  for(let i=0;i<5;i++){
   const g=a.group(q,.021*i,0,.013*i);g.rotation.z=.36-.18*i;
   a.box(g,m.linen,.219,.244,.011);a.face(g,a.portraitPaper,.187,.2,0,.009,.008)
  }
  a.ball(q,m.brass,.021,.054,.095,.029,.029,.016);
  add('switchboard',loc(a.phoneBay,.555,1.07,.652),[.261,.38,.43],V(-.402,0,1.99),'总机',()=>this.dial(),()=>this.seen.has('number'));
  const tag=a.group(a.phoneBay,.613,1.087,.643,-.14);
  a.box(tag,m.ink,.225,.162,.167,0,0,0,.013);a.label(tag,0,.005,.089,.19,.102,'总  机');
  for(const g of c.drawers){
   const center=g.b.getWorldPosition(V());center.z+=.098;
   g.t=add('drawer'+g.id,center,[1.147,.59,.482],V(center.x,0,-11.21),g.label,()=>this.rummage(g),()=>c.isIn(a.pos),3.18)
  }
  add('doorIn',V(6.75,1.316,-8.868),[1.49,2.584,.17],V(6.75,0,-10.611),'走廊',()=>this.exitRoom(),()=>c.isIn(a.pos),4.81);
  for(const node of a.tasks){
   if(this.nodes[node.id])continue;
   node.disabled=()=>c.isIn(a.pos)
  }
 }
 exitRoom(){this.a.wayTo(this.cab.entry,{point:V(this.a.wing.sign*9.61,1.4,-6.92)})}
 find(key){
  const a=this.a,c=this.cab;
  const ids={number:this.seen.has('number')?'switchboard':'whisper',spectrum:'glass',portrait:'photoBits',morse:'pipes',voucher:'14'};
  const tag=ids[key];
  if(key==='voucher'&&c.isIn(a.pos)){a.wayTo(c.centre,{point:V(c.entry.x,1.324,-13.05)});return}
  const target=this.nodes[tag]||a.tasks.find(o=>o.id===tag);
  if(!target)return;
  if(key==='voucher'&&!c.unlatched&&a.lap>0)c.open(true);
  a.wayTo(target.stand,target);cue(FILES[key][3],3.9)
 }
 rummage(g){
  if(!this.playing||this.busyDrawer)return;
  const a=this.a;
  if(g.open){g.open=false;fx.at('lock',g.t.point,.49);return}
  for(const d of this.cab.drawers)d.open=false;
  this.busyDrawer=g;g.open=true;
  fx.at('hinge',g.t.point,.37);fx.at('lock',g.t.point,.56);
  const fresh=!(this.opened&(1<<g.id));
  this.opened|=1<<g.id;a.checkpoint();
  const text=['登记表的每个名字，都被仔细地剪了下来。','用剩的十四枚钥匙。全都锈在了一起。','水把邮票泡成了细小的蓝色纤维。','账页被一条红线缝住。线头还在向抽屉深处缩。','六个空胶卷，一只还在滴水的信封。','一张字条。「只运财物，不运人。」'];
  a.later(.435,()=>{
   if(this.busyDrawer!==g)return;
   this.busyDrawer=null;
   a.power.collect(a.lockers.length+g.id);
   if(g.id===this.cabinet){this.inspectFile('voucher');return}
   if(fresh&&a.lamp&&[1,4].includes(g.id))a.scare('loom',.63);
   a.read('十四号房 · '+g.label,text[g.id])
  })
 }
 update(dt){
  const a=this.a,c=this.cab;
  c.update(dt,this);if(!this.playing||!dt||a.passage)return;
  if(c.isIn(a.pos)){
   if(!this.wasInside){chapter('房号 14　 /　暗房','显影室', '');this.wasInside=true}
  }else this.wasInside=false;
  if(!fx.field?.telling&&!dialog&&a.lap>=1){
   const wall=this.nodes.whisper;
   if(a.pos.distanceTo(wall.stand)<1.17&&this.elapsed>this.nextVoice&&!this.saved.includes('number')){
    this.nextVoice=this.elapsed+71;this.listen(true)
   }else if(a.pos.distanceTo(this.nodes.pipes.stand)<1.71&&this.elapsed>this.nextPipe&&!this.saved.includes('morse')){
    this.nextPipe=this.elapsed+38;this.codeSound(false)
   }
  }
  if(this.seen.has('number')&&fx.field?.story?.page==='number'&&fx.field.c.currentTime>fx.field.story.start+8)this.listened=true
 }
 onEntry(){
  this.wasInside=false;this.busyDrawer=null;this.cab.reset();
  if(this.a.lap>0&&Math.random()<.42)this.cab.next=.2
 }
 close(){
  if(this.playing&&this.elapsed>0)this.a.checkpoint();
  this.view(false);this.breakWatch()
 }
}

;

// ---- mysteries ----
const MYSTERY_ICONS={portrait:'film',spectrum:'sliders',morse:'sound',number:'compass',voucher:'book',witness:'eye',ringing:'sound',verdict:'pen'};
Object.assign(Investigation.prototype,{
 extra(label,fn){
  const bar=panel().querySelector('.actions');if(!bar)return;
  const el=document.createElement('button');el.className='outline';el.textContent=label;
  el.onclick=()=>{dismiss(false);fn()};bar.prepend(el)
 },
 board(){
  if(!this.playing)return;
  const inventory=Object.keys(FILES);
  const tiles=inventory.map((id,i)=>{
   const [title,type]=FILES[id],known=this.saved.includes(id),traced=this.seen.has(id),derived=i>4;
   return '<button data-file="'+id+'" class="indexCard '+(known?'earned':traced?'trace':'')+'">'+ico(MYSTERY_ICONS[id])+'<small>'+formatNum(i+1)+' · '+type+'</small><strong>'+(known?title:derived?'待推断':traced?'待破解':'未发现')+'</strong></button>'
  }).join('');
  this.compared=[];
  const score=this.score();
  showPanel({id:'board',title:'调查案卷',wide:true,cap:'长汐公馆　/　取证 '+this.hits+' · 17　/　'+score.total+' 分',html:
   '<div class="ledger"><span>家书　'+this.letters+' / 6</span><span>旁证　'+this.a.saveBits.length+' / 3</span><span>物证　'+score.proof/5+' / 5</span><span>推论　'+score.link/5+' / 3</span></div>'+
   '<div class="evidenceList">'+tiles+'</div>'+
   '<div id="joint"><b id="caseA">线索 A</b><span>＋</span><b id="caseB">线索 B</b><button class="primary" id="infer" disabled>组合推断</button></div>'+
   '<div id="caseInfo">第二份名单被水浸透了。纸上有不止一种墨水。</div><div id="trail"></div>',
   buttons:[['查看家书',()=>this.a.pocket()],['收好案卷',null,'primary']]});
  panel().classList.add('evidenceBoard');
  const repaint=()=>{
   const pair=this.compared;
   put('caseA',pair[0]?FILES[pair[0]][0]:'线索 A');put('caseB',pair[1]?FILES[pair[1]][0]:'线索 B');
   $('infer').disabled=pair.length!==2;
   for(const el of panel().querySelectorAll('[data-file]')){
    const i=pair.indexOf(el.dataset.file);
    el.setAttribute('aria-pressed',String(i!==-1));el.dataset.match=i===0?'A':i===1?'B':''
   }
  };
  const track=(label,fn)=>{
   const button=document.createElement('button');button.className='outline thin';button.textContent=label;
   button.onclick=fn;$('trail').append(button)
  };
  panel().querySelectorAll('[data-file]').forEach(el=>el.onclick=()=>{
   const id=el.dataset.file;
   $('trail').replaceChildren();
   if(this.saved.includes(id)){
    if(this.compared.includes(id))this.compared=this.compared.filter(k=>k!==id);
    else this.compared=[...this.compared.slice(-1),id];
    put('caseInfo',FILES[id][2]);fx.play('page',.19,.46);repaint()
   }else{
    put('caseInfo',FILES[id][3]);
    if(id==='number'&&this.seen.has(id)){
     // Passing by the vent can start the voice before the number is clear.
     track('回到格栅',()=>{dismiss(false);this.returnToVent()});
     track('去总机',()=>{dismiss(false);this.find(id)})
    }else if(inventory.indexOf(id)<5)track('前往查看',()=>{dismiss(false);this.find(id)});
    if(this.seen.has(id)&&['portrait','spectrum','morse'].includes(id)){
     const fn={portrait:'tiles',spectrum:'glass',morse:'codes'}[id];track('取出现场记录',()=>this[fn]())
    }
   }
  });
  $('infer').onclick=()=>{
   if(this.compared.length!==2||!this.deduct(.36))return;
   const rec=COMBOS.find(x=>this.compared.includes(x[0])&&this.compared.includes(x[1]));
   if(!rec){put('caseInfo','两条记录的时间、人物和地点都对不上。');fx.play('lock',.06,.36);return}
   if(this.saved.includes(rec[2])){put('caseInfo',FILES[rec[2]][2]);return}
   const ui=$('joint');ui.classList.add('join');$('infer').disabled=true;
   fx.play('signal',.11,.42);this.record(rec[2]);const old=$('caseA');
   setTimeout(()=>{
    if(!old.isConnected||!this.playing)return;
    const [title,,text]=FILES[rec[2]];
    showPanel({id:'discovery',title,cap:'组合推断　/　新线索 +5',html:'<div class="ledgerLink">'+this.compared.map(k=>FILES[k][0]).join('　＋　')+'</div><div class="paper">'+text+'</div>',buttons:[['回到案卷',()=>this.board()],['收好',null,'primary']]})
   },480)
  };
  repaint()
 },
 mark(k){this.seen.add(k);this.a.checkpoint()},
 tiles(){
  if(this.saved.includes('portrait'))return this.inspectFile('portrait');
  this.mark('portrait');
  showPanel({id:'torn',title:'合照的背面',cap:'检材 01　/　银盐相纸',html:
   '<div class="tornWrap"><div id="tornPrint"></div><div class="printMeta"><span id="inPlace" aria-live="polite"></span><p>相纸浸透了海水。把边缘接回去，看看少了谁。</p><p class="tip">点选两块相纸互换，或拖动交换。</p><button id="ghostPrint" class="outline">看底片</button></div></div>',
   buttons:[['收起碎片']]});
  panel().classList.add('pieceTable');
  const grid=$('tornPrint');let first=-1,dragStart=null,finished=false;
  const pieces=this.order.map((j,i)=>{
   const el=document.createElement('button');el.className='piece';el.type='button';el.setAttribute('aria-label','相纸 '+(i+1));
   el.style.backgroundImage='url("'+ART.family+'")';grid.append(el);
   el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);dragStart={i,x:e.clientX,y:e.clientY}};
   el.onpointermove=e=>{
    if(!dragStart||dragStart.i!==i||!el.hasPointerCapture(e.pointerId))return;
    const x=e.clientX-dragStart.x,y=e.clientY-dragStart.y;
    if(Math.hypot(x,y)>8){el.style.transform='translate('+x+'px,'+y+'px) rotate(-3deg)';el.classList.add('lifted')}
   };
   const cancel=()=>{el.style.transform='';el.classList.remove('lifted');dragStart=null};
   el.onpointercancel=cancel;
   el.onpointerup=e=>{
    const t=dragStart;cancel();if(!t||t.i!==i)return;
    const b=grid.getBoundingClientRect(),rx=(e.clientX-b.x)/b.width,ry=(e.clientY-b.y)/b.height;
    if(rx>=0&&rx<1&&ry>=0&&ry<1){
     const k=Math.floor(ry*3)*3+Math.floor(rx*3);
     if(k!==i){first=i;select(k)}else select(i)
    }
   };
   el.onclick=e=>{if(e.detail===0)select(i)};
   return el
  });
  const display=()=>{
   const total=this.order.filter((v,i)=>v===i).length;
   put('inPlace',total+' / 9　归位');
   for(const [i,el] of pieces.entries()){
    const j=this.order[i];
    el.style.backgroundPosition=j%3*50+'% '+Math.floor(j/3)*50+'%';
    el.classList.toggle('seated',i===j);el.setAttribute('aria-pressed',String(i===first))
   }
   if(total===9&&!finished){
    finished=true;grid.classList.add('restored');fx.play('signal',-.163,.48);
    setTimeout(()=>{if(grid.isConnected&&this.playing)this.inspectFile('portrait')},1130)
   }
  };
  const select=i=>{
   if(finished)return;
   if(first<0)first=i;
   else{
    if(first!==i){
     if(!this.deduct(.116))return;
     const a=this.order;[a[first],a[i]]=[a[i],a[first]];this.a.checkpoint()
    }
    first=-1
   }
   fx.play('page',i%3*.25-.25,.46);display()
  };
  $('ghostPrint').onclick=()=>{
   grid.classList.toggle('negative');
   put('ghostPrint',grid.classList.contains('negative')?'看相纸':'看底片')
  };
  display()
 },
 glass(){
  if(this.saved.includes('spectrum'))return this.inspectFile('spectrum');
  this.mark('spectrum');
  const hue=[456,534,641],marks=['陆','值','班'];
  showPanel({id:'glass',title:'玻璃上的余光',cap:'检材 02　/　分光镜',html:
  '<div class="photoLight"><canvas id="spectrogram" width="780" height="346"></canvas><div id="cutoff"></div></div>'+
  '<div class="wavelength"><b id="filmNm"></b><span id="spectrumIndex"></span><button id="expose" class="outline">曝光</button></div>'+
  '<input id="bands" aria-label="波长" type="range" min="400" max="700" value="507" step="1"><div class="bandRuler"><span>400 nm</span><span>500</span><span>600</span><span>700</span></div>'+
  '<p id="spectrumNote" class="tip">只有在三个很窄的色带里，指印下的字才会显现。</p>',buttons:[['收起镜片']]});
  const cv=$('spectrogram'),c=cv.getContext('2d');
  const draw=()=>{
   const x=+$('bands').value,peak=hue.map(h=>Math.exp(-Math.pow((x-h)/14,2))),wave=peak.indexOf(Math.max(...peak)),f=peak[wave];
   const light='hsl('+((700-x)*.831)+',83%,69%)',seed=rng(5552);
   c.fillStyle='#0a1014';c.fillRect(0,0,780,346);
   c.strokeStyle=light;c.lineWidth=1;
   for(let i=0;i<390;i++){
    c.globalAlpha=.06+.04*seed();const u=seed()*780,y=seed()*346;
    c.beginPath();c.moveTo(u,y);c.lineTo(u+seed()*34,y-1);c.stroke()
   }
   for(let j=0;j<3;j++){
    const n=peak[j],ink=this.spectrum.has(j);
    c.save();c.translate(134+j*255,146);c.rotate(j*.328-.28);
    c.strokeStyle=ink?'#c5c3a5':light;
    c.globalAlpha=.099+.26*n;
    c.lineWidth=1.7;
    for(let i=0;i<30;i++){
     c.beginPath();
     for(let k=0;k<=60;k++){
      const t=(k/60)*5.87-.2;
      const r=9+2.966*i+.538*Math.cos(t*10+i);
      const q=Math.cos(t)*(.882+.163*Math.sin(t*1.31))*r-7*Math.sin(2*t),y=1.224*r*Math.sin(t)+Math.cos(3*t)*8;
      k?c.lineTo(q,y):c.moveTo(q,y)
     }
     c.stroke()
    }
    c.textAlign='center';c.globalAlpha=ink?.898:Math.pow(n,1.31);c.fillStyle=ink?'#eadfc8':light;
    c.font='bold 91px SimSun,serif';c.shadowBlur=9+26*(1-n);c.shadowColor=light;c.fillText(marks[j],0,35);
    c.restore();
    c.globalAlpha=.947;c.fillStyle=ink?'#88e4cd':light;c.textAlign='center';c.font='bold 23px Consolas';
    c.fillText(ink?hue[j]+' nm   ✓':'– – –',134+j*255,316)
   }
   c.globalAlpha=.86;c.fillStyle=light;c.fillRect((x-400)/300*778,0,2,346);c.globalAlpha=1;
   put('filmNm',x+' nm');put('spectrumIndex',this.spectrum.size+' / 3');
   $('expose').classList.toggle('onBtn',f>.55);
   return [f,wave]
  };
  $('bands').oninput=draw;
  $('expose').onclick=()=>{
   if(!this.deduct(.211))return;
   const [f,w]=draw();
   if(f<.55){put('spectrumNote','玻璃上只有一层雾。');fx.play('lock',0,.36);return}
   const fresh=!this.spectrum.has(w);this.spectrum.add(w);this.a.checkpoint();
   put('spectrumNote',fresh?'纸上显出一个「'+marks[w]+'」字。':'这一道指印已经显影。');fx.play('switch',.31,.71);
   if(this.spectrum.size===3)return this.inspectFile('spectrum');draw()
  };draw()
 },
 listen(passive=false){
  this.mark('number');this.nextVoice=this.elapsed+75;
  fx.resume();fx.field?.secretVoice(this.nodes.whisper.point);
  if(!fx.field?.story){this.listened=true;if(!passive)put('traceVoice','记一下总机的号码……四，一，七，六。')}
 },
 returnToVent(){const t=this.nodes.whisper;this.a.wayTo(t.stand,t)},
 grille(){
  showPanel({id:'grille',cap:'十三号房　/　通风格栅',title:'有人在墙的另一边',html:
   '<p>那个人在离墙很近的地方说话。声音像是从几分钟前传来的。</p><div class="tape"><button class="outline" id="playWall">'+ico('sound')+'重听</button><span id="traceVoice"></span></div><p class="tip">格栅背后接着总机柜的铜线。</p>',
   buttons:[['去总机',()=>this.find('number')],['离开',null,'primary']]});
  $('playWall').onclick=()=>this.listen();this.listen()
 },
 dial(){
  if(this.saved.includes('number'))return this.inspectFile('number');
  this.inputCode('dialer','接通总机','转角处的值班机　/　四位内线','听筒里只有两次敲击，接线盘的灯亮了。','4176',()=>{
   fx.field?.stopRecord();fx.at('knock',this.a.setup[1].point,.81);
   this.inspectFile('number')
  });
  this.extra('回到格栅',()=>this.returnToVent())
 },
 codeSound(manual){
  this.mark('morse');this.nextPipe=this.elapsed+61;
  fx.resume();fx.field?.copper(this.nodes.pipes.point);
  if(!fx.field?.story){this.heardMorse=true;if(manual)put('traceVoice','··———　——···')}
 },
 codes(){
  if(this.saved.includes('morse'))return this.inspectFile('morse');
  const tape='<div class="tape"><button class="outline" id="repeatPipe">'+ico('sound')+'再听</button><b id="copperScope"></b><span id="traceVoice"></span></div>'+
   '<div class="telegraph">'+Array.from({length:10},(_,i)=>'<span><strong>'+i+'</strong>'+(i===0?'—————':i<=5?'·'.repeat(i)+'—'.repeat(5-i):'—'.repeat(i-5)+'·'.repeat(10-i))+'</span>').join('')+'</div>';
  this.inputCode('codes','有节奏的回声','长凳旁的铜管　/　两位台号','短促为点，延长为划。每五声是一个数字。','27',()=>{fx.field?.stopRecord();this.inspectFile('morse')},tape);
  $('repeatPipe').onclick=()=>this.codeSound(true);this.codeSound(true)
 },
 inputCode(id,title,cap,line,answer,done,top=''){
  const n=answer.length;
  let html='<p>'+line+'</p>'+top+'<div class="keyline"><input id="switchNumber" class="codeInput" aria-label="'+n+' 位号码" autocomplete="off" inputmode="numeric" maxlength="'+n+'" placeholder="'+'·'.repeat(n)+'"><button id="verifyCode" class="primary">'+(n===2?'译出':'呼叫')+'</button></div>';
  if(n===4)html+='<div class="digits">'+[1,2,3,4,5,6,7,8,9,'×',0,'←'].map(x=>'<button data-digit="'+x+'">'+x+'</button>').join('')+'</div>';
  showPanel({id,title,cap,html:html+'<p id="lineState" class="tip" role="status"></p>',buttons:[['返回']]});
  const el=$('switchNumber');
  if(matchMedia('(pointer:fine)').matches)el.focus();
  el.oninput=()=>{el.value=el.value.replace(/[^0-9]/g,'').slice(0,n)};
  el.onkeydown=e=>{if(e.key==='Enter')$('verifyCode').click()};
  panel().querySelectorAll('[data-digit]').forEach(b=>b.onclick=()=>{
   const d=b.dataset.digit;
   el.value=d==='×'?'':d==='←'?el.value.slice(0,-1):(el.value+d).slice(0,n);
   fx.play('switch',.04,.51)
  });
  $('verifyCode').onclick=()=>{
   if(!this.deduct(.325))return;
   if(el.value===answer){fx.play('signal',.1,.49);done();return}
   fx.play('lock',-.21,.53);el.select();put('lineState',n===2?'两组节奏没有对上。':'线路空着。墙里的人还记得号码。')
  }
 }
});

;

// ---- gallery ----
// A physical side wing occupies the three middle bays when the floor changes.
// The same signs and video textures remain readable in both handed layouts.
function annexOfLetters(a){
 const p=a.p,g=a.group(),variants=[],signs=[],r=rng(23876);
 const paper=a.solid(0xcab593,.8),ash=a.solid(0x373b35,.68,.12),black=a.solid(0x151c1a,.59,.26);
 const leather=[0x521f1c,0x193334,0x233539,0x612519,0x372425,0x483730].map(c=>a.lite(c));
 const canvas=(parent,w,h,x,y,z,ry,title)=>{
  const frame=a.group(parent,x,y,z,ry);
  a.box(frame,p.wood,w+.12,h+.13,.085);a.box(frame,p.gilt,w+.048,h+.053,.089);
  const page=paint(256,256,(c,v,b)=>{
   c.fillStyle='#40342c';c.fillRect(0,0,v,b);c.strokeStyle='#c7975b';c.lineWidth=2;
   c.strokeRect(7,8,242,240);c.strokeRect(12,13,232,230);
   c.font='600 35px serif';c.textAlign='center';c.fillStyle='#eac889';c.fillText(title,128,124,222);
   c.font='16px serif';c.fillText('長 汐  •  一 九 八 七',128,173,195);grain(c,v,b,24)
  });
  a.face(frame,new T.MeshStandardMaterial({map:page,roughness:.83}),w,h,0,0,.05);
  a.moving(frame);a.batch(frame);signs.push(frame);return frame
 };
 const wall=(par,x,z,ry)=>{
  const bay=a.group(par,x,0,z,ry);
  a.face(bay,p.paper,4.82,3.64,0,1.82,0);
  a.box(bay,p.stain,4.84,.92,.115,0,.46,.045);
  for(const x of [-2.25,-1.5,-.75,0,.75,1.5,2.25]){
   a.box(bay,p.wood,.55,.69,.04,x,.46,.119);a.box(bay,p.ink,.485,.612,.022,x,.46,.149)
  }
  for(const [y,h]of[[.09,.18],[.968,.114],[1.025,.024],[3.49,.192],[3.353,.032]])a.box(bay,h<.05?p.brass:p.ink,4.8,h,.182,0,y,.084);
  for(const x of [-2.18,2.18])a.pillar(bay,x);
  a.sconce(bay,-1.5,2.23);a.sconce(bay,1.5,2.23);return bay
 };
 const floor=a.group(g,-4.35,0,2.5);
 a.roomPlane(floor,4.8,9.02,0);
 for(let z of [-4.5,4.5]){
  const board=wall(floor,0,z,z<0?0:PI);
  canvas(board,.886,.834,0,1.97,.086,0,z<0?'总务科':'寄存处')
 }
 for(const z of [-3,0,3]){
  a.box(floor,p.wood,4.86,.217,.154,0,3.42,z);
  a.box(floor,p.gilt,4.86,.021,.161,0,3.311,z);
  for(const dx of [-1,1])a.rod(floor,p.stain,[dx*2.26,2.63,z],[dx*1.58,3.4,z],.06,6)
 }
 const skirt=(parent,z,dir=1)=>{
  const rug=a.face(parent,p.rug,4.2,1.37,-2.18,.013,z);
  rug.rotation.order='YXZ';rug.rotation.x=-PI/2;rug.rotation.y=dir*PI/2
 };
 skirt(g,5.5);skirt(g,-.5);
 const bulbs=[];
 for(const z of [-.54,5.54]){
  const root=a.group(g,-4.35,3.55,z),shade=a.group(root,0,-.24,0);
  a.cyl(shade,p.iron,.025,.025,.65,0,-.012,0,6);
  a.cyl(shade,p.ink,.083,.312,.29,0,-.413,0,12);
  a.cyl(shade,p.brass,.326,.326,.038,0,-.551,0);
  a.ball(shade,p.hot,0,-.563,0,.161,.097,.161,12);a.glow(shade,0xfba650,0,-.666,0,2.01,2.01,.415);
  a.moving(root);a.batch(root);bulbs.push(root)
 }
 // Raised cards, graded spines, empty slots and brass shelf labels.
 function bookcase(par,x,z,w,h,ry,seed){
  const b=a.group(par,x,0,z,ry);
  a.box(b,p.ink,w,h,.335,0,h/2,0);
  const n=Math.floor(h/.41),pitch=(h-.135)/n;
  for(let i=0;i<=n;i++){
   a.box(b,p.wood,w+.041,.048,.523,0,.08+pitch*i,.04);
   a.box(b,p.brass,w,.006,.015,0,.081+pitch*i,.304);
   if(i===n)break;
   let left=-w/2+.086;
   while(left<w/2-.149){
    const count=.053+.108*r(),x=left+count*.5,y=pitch*i+.11;
    if(r()>.092){
     const tall=pitch*(.555+.32*r()),hue=leather[Math.floor(r()*leather.length)];
     a.box(b,hue,count-.006,tall,.173,x,y+tall*.5,.217);
     if(r()>.35){
      a.box(b,p.brass,count-.009,.007,.014,x,y+.049,.304);
      a.box(b,paper,count*.63,.041,.009,x,y+.13,.307)
     }
    }
    left+=count+.005
   }
  }
  for(const i of [-1,1])a.box(b,p.stain,.065,h+.015,.55,i*(w-.065)/2,h/2,.021);
  a.box(b,p.wood,w+.11,.092,.623,0,h,.014);a.ao(b,0,.027,.07,w*1.35,1.55);
  a.label(b,0,h-.088,.331,.376,.123,'卷 宗  '+seed)
 }
 const stacks=a.group(g);
 for(const side of [-1,1])for(const k of [0,1])bookcase(stacks,-1.743+2.43*k,2.5+side*.76,2.413,k?3.55:3.23,side===1?0:PI,13+k+(side+1));
 a.box(stacks,ash,4.9,3.57,1.39,-.51,1.79,2.5);
 for(let i=0;i<9;i++) {
  const rail=a.group(stacks,-2.96,1.046,2.5+.141*(i-4),-PI/2);
  a.box(rail,p.iron,.053,2.5,.096);a.box(rail,p.brass,.048,.213,.098,0,.55,0)
 }
 canvas(stacks,.688,.692,-3.11,1.763,2.5,-PI/2,'封 存');
 const cage=a.group(g,-2.234,0,2.5);
 // A twin-aisle room with a suspended old service lift.
 const ironGate=(parent,w,h,x,y,z,ry)=>{
  const b=a.group(parent,x,y,z,ry);
  for(let j=0;j<3;j++)a.box(b,black,w,.048,.082,0,j===2?h:.2+j*.93,0);
  let n=Math.round(w/.16);
  for(let j=0;j<=n;j++){
   const dx=-w/2+w*j/n;
   a.cyl(b,black,.016,.018,h,dx,h/2,0,6);a.cyl(b,p.brass,.024,.026,.046,dx,1.12,0,6);
   if(j%2===1)a.ring(b,p.brass,dx-.079,1.36,0,.082,.011,12)
  }
  for(let j=-1;j<=1;j+=2){a.box(b,p.iron,.113,h,.094,j*w/2,h/2,0);a.ball(b,p.brass,j*w/2,h,0,.074,.091,.075,10)}
 };
 for(let j of [-1,1]){
  ironGate(cage,2.3,3.4,0,0,2.06*j,0);
  ironGate(cage,4.12,3.4,1.15*j,0,0,PI/2);
  for(const k of [-1,1])a.box(cage,p.stain,.195,3.63,.193,j*1.17,1.817,k*2.06);
 }
 a.box(cage,p.ink,2.4,.14,4.36,0,.072,0);
 for(let i=0;i<5;i++){
  a.box(cage,p.brass,.085,.32,3.73,-.91+i*.45,.317,0);
  a.box(cage,p.iron,.15,.069,3.76,-.91+i*.45,.508,0)
 }
 const cabin=a.moving(a.group(cage));
 for(const x of [-.78,.78])for(const z of [-1.45,1.45])a.cyl(cabin,ash,.018,.018,3.39,x,2.22,z,6);
 a.box(cabin,p.stain,1.977,.113,3.533,0,.647,0);
 for(let y of [.75,1.85,2.47])a.box(cabin,p.brass,1.928,.058,3.54,0,y,0);
 for(const x of [-.911,.911])for(const z of [-1.634,1.634])a.box(cabin,ash,.097,1.81,.091,x,1.637,z);
 for(let i=0;i<28;i++){
  let c=a.group(cabin,r()*1.19-.59,.756+.094*Math.floor(i/5),r()*1.99-.992,r()*.3);
  a.box(c,i%3?p.wood:ash,.55,.15,.35);a.box(c,paper,.21,.002,.13,0,.076,0)
 }
 a.ball(cabin,p.hot,0,2.316,.6,.095,.11,.092);a.glow(cabin,0xff853e,0,2.146,.72,1.922,1.922,.5);
 a.batch(cabin);
 for(const j of [-1,1])canvas(cage,.463,.372,0,1.706,2.13*j,j===1?0:PI,'停 用');
 const switchback=a.group(g);
 for(const j of [-1,1]){
  const barrier=a.group(switchback,j<0?-4.242:-.602,0,j<0?4.01:.99);
  ironGate(barrier,5.06,3.47,0,0,0,0);
  a.box(barrier,p.stain,5.13,.816,.142,0,.412,0);
  for(let k=0;k<8;k++){
   const dx=-2.211+.634*k; a.box(barrier,p.wood,.526,.68,.186,dx,.435,0);
   a.box(barrier,ash,.46,.564,.189,dx,.435,0)
  }
  for(const side of [-1,1])canvas(barrier,.728,.618,.82*j,1.903,.148*side,side===1?0:PI,'静 肃');
  for(const k of [-1,1])a.rod(barrier,p.brass,[-2.33,k===1?1.37:2.88,.044],[2.33,k===1?2.88:1.37,.044],.016,6)
 }
 variants.push(null,stacks,cage,switchback);
 for(const parent of variants.slice(1)){a.moving(parent);a.batch(parent)}
 a.batch(g);
 return {g,variants,cabin,bulbs,
  set(s,mode){
   g.visible=mode>0;g.scale.x=s;
   // Mirrored geometry is local to the old partition. Keep signs readable.
   variants.forEach((p,i)=>{if(p)p.visible=i===mode});
   for(const t of signs)t.scale.x=s
  },
  tick(dt,t){
   if(!g.visible)return;
   cabin.position.y=.12+.157*Math.sin(.459*t)+.027*Math.cos(2.168*t);
   bulbs.forEach((lamp,i)=>lamp.rotation.z=.066*Math.sin(t*1.51+i)+.039*Math.sin(t*.58-i))
  }
 }
}

;

// ---- revolving ----
// A visit has its own address, independent of how many letters were recovered.
// Daily objects can disappear. Anything carrying evidence is always moved intact
// together with its pick volume, audio anchor, screen and approach point.
class TurningHouse{
 constructor(a,state){
  this.a=a;this.sign=1;this.mode=0;this.reversed=false;
  a.cycle=Number.isSafeInteger(state?.cycle)&&state.cycle>0?state.cycle:a.lap+1;
  this.seed=Number.isInteger(state?.floorKey)?state.floorKey:(Math.random()*4294967296)>>>0;
  this.annex=annexOfLetters(a);a.scene.updateMatrixWorld(true);
  const aux={whisper:a.doorBay,pipes:a.benchBay,glass:a.archedBay,photoBits:a.portraitBay,switchboard:a.phoneBay};
  this.points=a.tasks.map(f=>{
   const sensor=a.objs.find(o=>o.userData.hit===f);
   const bay=aux[f.id]||(f.id==='doorIn'||f.id.startsWith('drawer')?a.darkroom.root:sensor.parent);
   if(sensor.parent!==bay)bay.attach(sensor);
   const approach=bay.worldToLocal(f.stand.clone());
   f.normal=V();
   f.canSee=()=>this.sight(f.point);
   return {f,bay,sensor,approach}
  });
  this.dressing=this.looseItems();
  a.shell.add(a.exitBay);
  this.block=[];this.paths=[]
 }
 looseItems(){
  const a=this.a,p=a.p;
  const rows=[];
  // Brass and black leather luggage, numbered to match the register.
  for(let j=0;j<3;j++){
   const g=a.group(a.shell),width=.64+j*.074,h=.346+j*.063,leather=a.solid([0x35221e,0x482916,0x24191b][j],.6);
   a.box(g,leather,width,h,.347,0,h*.5,0,.044);
   for(let k of [-1,1]){
    a.box(g,p.wood,.051,h+.009,.36,k*width*.321,h*.5,0,.005);
    a.box(g,p.brass,.056,.066,.015,k*width*.321,h*.652,.188,.004);
    for(let cy of [.031,h-.031])a.box(g,p.brass,.065,.057,.062,k*(width*.5-.035),cy,.152,.008)
   }
   a.box(g,p.ink,width-.018,.012,.359,0,h*.686,0);
   a.path(g,p.brass,[[-.09,h,.02],[-.085,h+.066,.02],[.085,h+.066,.02],[.09,h,.02]],.013,12);
   a.label(g,0,h*.405,.179,.17,.102,'0 '+(9+j),'#321e15','#c8b284');
   a.ao(g,0,.012,0,1.38,.69);a.batch(g);rows.push(g)
  }
  // A travelling coat rack casts a different silhouette on each visit.
  const peg=a.group(a.shell);
  for(const k of [-1,1]){
   a.path(peg,p.wood,[[0,.275,0],[.14*k,.235,0],[.273*k,.068,0],[.32*k,.027,0]],.035,10);
   for(let i of [-1,1]){
    a.path(peg,p.brass,[[0,1.495,0],[.162*k,1.601,.064*i],[.181*k,1.824,.144*i],[.277*k,1.905,.175*i]],.014,12);
    a.ball(peg,p.wood,.277*k,1.905,.175*i,.032)
   }
  }
  a.cyl(peg,p.stain,.027,.047,1.892,0,1.025,0);
  a.ball(peg,p.brass,0,1.988,0,.048,.073,.048);
  for(let v of [.12,.54,1.42,1.968])a.cyl(peg,p.brass,.052,.046,.069,0,v,0);
  a.ao(peg,0,.011,0,1.15,.76);a.batch(peg);rows.push(peg);
  return rows
 }
 design(cycle){
  const g=rng(this.seed^Math.imul(0x9e3779b1,cycle)),choose=n=>Math.floor(g()*n);
  const first=cycle===1,mild=cycle<=2;
  // Pull from shuffled sets. Avoid streaks of identical floors and exits.
  const index=cycle-4,slot=(n,seed)=>Math.floor(rng(this.seed^seed^Math.imul(0x79ea331b,Math.floor(index/n)))()*n);
  const reversed=cycle>=4&&index%3===slot(3,0xd4ae7231);
  const sign=cycle<=3?1:index%2===slot(2,0x84217ca)?-1:1;
  const deck=[1,2,3],shuffle=rng(this.seed^Math.imul(Math.floor(index/4),82549357));
  for(let n=2;n>0;n--){const k=Math.floor(shuffle()*(n+1));[deck[n],deck[k]]=[deck[k],deck[n]]}
  const mode=cycle<4?0:index%4===1?0:deck[[0,-1,1,2][index%4]];
  const source=[2,3,4,6,8,9],order=source.slice();
  if(cycle===3){const k=choose(4);[order[k],order[k+1]]=[order[k+1],order[k]]}
  if(cycle>=4){
   for(let j=5;j>0;j--){let n=choose(j);[order[j],order[n]]=[order[n],order[j]]}
   // Each parity has a different annex occupant, even if the seed repeats.
   const mandatory=[4,6,2,8,3,9][index%6],i=order.indexOf(mandatory);
   [order[0],order[i]]=[order[i],order[0]]
  }
  const deckEvents=['knock','pass','loom','footfall','thunder','breath','ring','lunge','ceiling','flicker','lock','whisper'];
  const events=[];let next=mild?27:cycle===3?12.5:4.5+g()*1.32;
  if(cycle===3)deckEvents.splice(7,2);
  while(next<25&&deckEvents.length){
   const pick=choose(deckEvents.length);
   events.push({at:next,what:deckEvents.splice(pick,1)[0],side:g()-.5});
   next+=3+g()*2.36
  }
  return {sign,reversed,mode,source,order,events,g,
   hidden:first?-1:(cycle-2)%4,second:cycle<4?-1:g()<.46?choose(4):-1,
   chance:{d:cycle>=3&&g()<.55,w:cycle>=3&&g()<.7,h:cycle>=3&&g()<.68,q:cycle>=4&&g()<.6,g:cycle>=4&&g()<.39},
   soak:cycle>=3&&(this.a.lap>1?g()<.82:g()<.28),hue:choose(4)}
 }
 apply(){
  const a=this.a,plan=this.design(a.cycle),{sign:s,mode,reversed,source,order,g}=plan;
  this.sign=s;this.mode=mode;this.reversed=reversed;this.plan=plan;
  this.annex.set(s,mode);
  a.east.position.x=1.95*s;a.east.rotation.y=-s*PI/2;
  a.noon.position.x=-.36*s;a.wallLamp.position.x=7.66*s;a.bobs[3].position.x=s*6;
  if(a.direction)a.direction.value=s;
  if(a.eastPool)a.eastPool.position.x=6.742*s;
  if(a.elbowRug)a.elbowRug.position.x=1.36*s;
  a.darkroom.align(s);
  a.panels.forEach((pane,i)=>{
   if(i<10){
    const j=source.indexOf(i),k=j<0?i:order[j],side=(k%2?1:-1)*s;
    const dist=mode&&[2,4,6].includes(k)?6.75:1.95;
    pane.position.set(side*dist,0,8.5-3*Math.floor(k/2));pane.rotation.y=-side*PI/2
   }else if(i===11){
    pane.position.x=-1.95*s;pane.rotation.y=s*PI/2
   }else if(i>=13&&i<=18){
    let side=i%2?-1:1;
    pane.position.x=side*s*1.95;pane.rotation.y=-side*s*PI/2
   }
  });
  for(const bay of [a.startBay,a.exitBay]){
   const back=(bay===a.startBay)!==reversed;
   bay.position.set(back?0:s*11.55,0,back?10:-6.95);bay.rotation.y=back?PI:-PI/2*s
  }
  a.pos.copy(a.startBay.localToWorld(V(a.cycle===1?.21:0,0,1.2)));
  a.heading=this.forward()+(a.cycle===1?-.142:0);
  a.drowned.visible=plan.soak;
  for(const w of a.drowned.children){
   if(!w.isMesh)continue;
   w.visible=!(mode&&w.position.x*s<0&&w.position.z>=-1.9&&w.position.z<=7);
  }
  a.envelopes.visible=a.lap===5||a.cycle>=3&&g()<.48;
  a.footsteps.visible=a.lap>=4||a.cycle>=3&&g()<.47;
  a.footsteps.rotation.y=reversed?PI:0;a.footsteps.position.x=(g()-.5)*.51;
  a.beacon.color.setHex(a.cycle<3?0xffa462:[0xf6975a,0xffb699,0x86afb8,0xff9067][plan.hue]);
  a.noon.color.setHex(a.cycle<3?0x7bc7fd:[0x81afe4,0x7edadd,0xafadf7,0x89bfd7][plan.hue]);
  a.bulbs.forEach((b,i)=>{b.visible=a.cycle<=2||i!==(a.cycle+1)%4});
  const loose=[[-1.51,8.801],[1.53,7.89],[1.46,1.419],[-1.55,7.81]];
  this.dressing.forEach((item,j)=>{
   const [x,z]=loose[(j+a.cycle-1)%4];item.visible=j!==plan.hidden&&j!==plan.second;
   item.position.set(x*s,0,z+g()*.142);item.rotation.y=-Math.sign(x)*s*(1.36+g()*.4)
  });
  a.scene.updateMatrixWorld(true);
  this.bounds();
  for(const {f,bay,sensor,approach}of this.points){
   sensor.getWorldPosition(f.point);bay.getWorldDirection(f.normal);
   f.stand.copy(bay.localToWorld(approach.clone()));f.stand.y=0;
   if(bay!==a.darkroom.root&&!this.fits(f.stand)){
    f.stand.copy(bay.localToWorld(V(0,0,1.655)))
   }
  }
  a.power?.placeAll();
  if(fx.field?.same===a)a.windows.forEach((w,i)=>w.getWorldPosition(fx.field.rains[i]));
  a.casebook.breakWatch();a.stat=-1;a.noiseAt=a.t+5+g()*7
 }
 forward(){return this.reversed?PI*.5*this.sign:0}
 atMovie(){
  const a=this.a,v=a.setup[0];
  a.pos.copy(v.stand);a.heading=Math.atan2(v.normal.x,v.normal.z);a.pitch=-.17;
  a.turnAim=null;a.autoWalk=null
 }
 bounds(){
  this.block=[[],[[-3.42,2,1.08,3.91]],[[-3.856,-.604,.016,4.98]],[[-6.8,-1.314,3.658,4.367],[-3.525,2,.635,1.354]]][this.mode];
  this.furniture=[[8.85,10.72,-8.98,-7.437]];
  if(this.mode===1)this.furniture.push([-1.134,.448,3.7,4.732]);
  else this.furniture.push([.856,1.96,1.743,3.269]);
  for(const [b,half,depth]of [[this.a.deskBay,1.31,1.157],[this.a.phoneBay,1,1.096],[this.a.clockBay,.68,.965]]){
   const u=b.position.x*this.sign,k=Math.sign(u);
   this.furniture.push([Math.min(u,u-depth*k),Math.max(u,u-depth*k),b.position.z-half,b.position.z+half])
  }
  const xyz=[[0,8.51],[0,5.53],[0,2.51],[0,-.57],[0,-3.4],[0,-6.95],[2.53,-6.95],[6.75,-6.95],[9.93,-6.95]];
  if(this.mode)for(let z of [5.53,2.5,-.44])for(const u of [-1.12,-3.97,-4.59,-5.07])xyz.push([u,z]);
  this.paths=xyz.map(([x,z])=>V(this.sign*x,0,z)).filter(v=>this.fits(v));
  this.net=this.paths.map((v,i)=>this.paths.map((w,j)=>i!==j&&this.line(v,w,.206)?v.distanceTo(w):Infinity))
 }
 fits(v,pad=0){
  const u=this.sign*v.x,z=v.z;
  if(!(u>=-1.29+pad&&u<=1.29-pad&&z>-8.145+pad&&z<9.15-pad||
    u>=1.18-pad&&u<=10.73-pad&&z>-8.145+pad&&z<((u>5.53&&u<7.94)?-6.29:-5.963)-pad||
    this.mode&&u>=-6.062+pad&&u<=-1.12+pad&&z>=-1.52+pad&&z<=6.498-pad))return false;
  const clear=([x1,x2,z1,z2])=>u<=x1-pad||u>=x2+pad||z<=z1-pad||z>=z2+pad;
  return this.block.every(clear)&&this.furniture.every(clear)
 }
 sight(to){
  const start=this.a.pos,s=this.sign;
  if(!this.block.length)return true;
  const steps=Math.ceil(start.distanceTo(to)*9);
  for(let i=1;i<steps;i++){
   const x=mix(start.x,to.x,i/steps)*s,z=mix(start.z,to.z,i/steps);
   for(let [l,r,b,t]of this.block)if(x>l+.286&&x<r-.286&&z>b+.263&&z<t-.263)return false
  }
  return true
 }
 line(a,b,extra=0){
  const v=V(),n=Math.ceil(a.distanceTo(b)*12);
  for(let i=1;i<n;i++)if(!this.fits(v.lerpVectors(a,b,i/n),extra))return false;
  return true
 }
 route(from,to){
  const a=this.a,c=a.darkroom,head=[],tail=[];let x=from,y=to;
  if(c.isIn(x)&&c.isIn(y))return [to.clone()];
  if(c.isIn(x)){head.push(c.centre.clone(),V(c.entry.x,0,-9.95),c.entry.clone());x=c.entry}
  if(c.isIn(y)){tail.push(V(c.entry.x,0,-9.95),c.centre.clone(),to.clone());y=c.entry}
  const pts=this.paths.concat([x,y]),n=pts.length,last=n-1,start=n-2;
  const prev=pts.map(()=>-1),dist=pts.map(()=>Infinity),used=new Set;
  dist[start]=0;
  for(let j=0;j<n;j++){
   let k=-1;for(let i=0;i<n;i++)if(!used.has(i)&&(k<0||dist[i]<dist[k]))k=i;
   if(k<0||dist[k]===Infinity||k===last)break;
   used.add(k);
   for(let i=0;i<n;i++)if(i!==k&&!used.has(i)){
    const d=i<start&&k<start?this.net[k][i]:this.line(pts[k],pts[i])?pts[k].distanceTo(pts[i]):Infinity;
    if(dist[i]>dist[k]+d){prev[i]=k;dist[i]=dist[k]+d}
   }
  }
  if(!isFinite(dist[last]))return [];
  const way=[];for(let i=last;i!==start;i=prev[i])way.unshift(pts[i].clone());
  return head.concat(way,tail)
 }
 bound(v,old){
  v.y=0;
  if(this.a.darkroom.bound(v)||this.fits(v))return v;
  const {x,z}=v;if(!old)old=this.a.pos;
  v.copy(old);v.x=x;
  if(!this.fits(v)){v.x=old.x;v.z=z;if(!this.fits(v))v.z=old.z}
  return v
 }
 events(p){
  const a=this.a;
  for(const e of this.plan.events){
   if(e.at>p||e.used)continue;e.used=true;
   if(a.visitor||fx.field?.telling)continue;
   if(['lunge','loom','pass','ceiling'].includes(e.what))a.scare(e.what,.66+Math.abs(e.side)*.43);
   else if(e.what==='footfall'){
    const v=a.pos.clone().addScaledVector(V(Math.sin(a.heading),0,Math.cos(a.heading)),2.1);
    fx.at('step',v,.72);a.later(.371,()=>fx.at('step',v.lerp(a.pos,.44),.86))
   }else if(e.what==='ring')fx.at('ring',a.setup[1].point,.77);
   else if(e.what==='flicker'){a.flick=.771;fx.play('switch')}
   else{if(e.what==='thunder')a.skyBreak=1;fx.play(e.what,e.side*1.8,.73)}
  }
 }
}

;

// ---- threshold ----
// The second door is physically the back of the next floor's entrance.
// The player has control in the negative Z half-space of that door.
class NoLanding {
 constructor(a){
  this.a=a;
  const g=this.room=a.group(a.startBay),night=a.basic(0x000000,false),ink=a.solid(0x201916,.52,.32),gilt=a.p.brass;
  for(let i of [-1,1]){
   a.box(g,night,24,18,.12,12.71*i,2,-.116);
   a.box(g,ink,.127,2.68,.23,i*.767,1.34,-.097);
   a.box(g,gilt,.021,2.65,.029,i*.713,1.329,-.223);
   a.box(g,ink,.16,.25,.253,i*.78,.125,-.107);
   a.box(g,gilt,.157,.029,.253,i*.78,.248,-.112);
   for(let y of [.64,1.944,2.446])a.cyl(g,gilt,.018,.018,.166,i*.702,y,-.225,12);
   for(let k=1;k<=3;k++)a.box(g,ink,.018,2.56,.074,(.75+.023*k)*i,1.34,-.204);
   a.box(g,night,.18,18,30,i*9.37,2,-8)
  }
  a.box(g,night,24,14,.22,0,9.53,-.125);
  a.box(g,night,24,1,30,0,-.53,-10);a.box(g,night,24,.2,30,0,8,-8);a.box(g,night,24,22,.2,0,0,-13);
  a.box(g,ink,1.71,.162,.236,0,2.612,-.12);a.box(g,gilt,1.656,.022,.074,0,2.56,-.227);
  a.box(g,ink,1.833,.084,.285,0,2.72,-.125);
  a.box(g,gilt,1.47,.044,.49,0,.022,.022);
  const trim=a.basic(0xf3ad60,false);
  for(let x of [-.699,.699])a.box(g,trim,.012,2.547,.012,x,1.278,.174);
  a.box(g,trim,1.41,.01,.019,0,2.542,.161);
  a.box(g,a.basic(0xffe5b7,false),1.405,.019,.012,0,.061,.039);
  const shade=paint(512,1024,(c,w,h)=>{
   const r=rng(412);
   for(let i=0;i<h;i++){
    const q=i/h,g=c.createLinearGradient(0,0,w,0),e=(r()-.5)*q*.061;
    for(const [s,v]of [[0,0],[.21,0],[.313,.12],[.35,.84],[.37,.5],[.5,.53],[.63,.42],[.655,.93],[.682,.18],[.79,0],[1,0]]){
     g.addColorStop(clamp(s+e),'rgba(255,181,109,'+clamp(v*(1-q)**2*(r()*.9+.19))+')')
    }
    c.fillStyle=g;c.fillRect(0,i,w,1)
   }
  });
  this.reflection=a.face(g,new T.MeshBasicMaterial({map:shade,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false,side:T.DoubleSide}),4.24,5.51,0,.014,-2.751,PI);
  this.reflection.rotation.order='YXZ';this.reflection.rotation.x=-PI/2;
  this.sheen=a.glow(g,0xffab53,0,.081,-.233,3.6,.485,.96);this.sheen.rotation.y=PI;
  this.tinder=a.dust(g,116,[1.89,2.7,1.38],0xc89e63,.011,.41,false);
  this.tinder.position.set(0,1.22,-.89);
  this.halo=a.glow(g,0xcd7734,0,1.3,.083,3.92,4.94,.13);this.halo.rotation.y=PI;
  // Constant light count prevents a shader compile when the first door opens.
  this.bulb=a.set(new T.PointLight(0xffbe7b,0,3.44,1.61),a.startBay,.29,1.83,-1.114);
  this.light=a.set(new T.PointLight(0xffd594,0,3.9,1.57),a.startBay,.0,.32,-.498);
  g.visible=false
 }
 start(ending){
  const a=this.a;if(a.passage)return;
  a.turnAim=null;a.autoWalk=null;a.target=null;a.visitor=null;a.timeouts=[];a.ghost.root.visible=false;
  a.passage={stage:'out',angle:a.exitDoor.rotation.y,t:0,ending,from:a.pos.clone(),yaw:a.heading,look:a.pitch};
  a.exitPlane.visible=true;a.pin.visible=a.dot.visible=a.streak.visible=false;
  a.casebook.breakWatch();a.jolt=a.flick=a.skyBreak=0;actionHint('');cue('');fx.field?.stopRecord();
  fx.play('lock',.2,.6);fx.at('hinge',a.leave.point.clone(),.94,{radius:4});
  if(ending===1)fx.play('crack',.3,.4)
 }
 beginBlack(p){
  const a=this.a;
  if(p.ending!==null){a.ending(p.ending);return}
  if(a.found&&a.lap<5){a.lap++;a.found=false}
  a.cycle++;a.startLap(false);
  a.passage=p;Object.assign(p,{stage:'dark',t:0,z:-6.33,x:0,startYaw:a.wing.forward(),request:false,mark:false,travel:0});
  a.pin.visible=a.dot.visible=a.streak.visible=false;a.lamp=false;a.glass.visible=false;a.torchRig.visible=false;
  a.entranceDoor.rotation.y=0;a.pos.copy(a.startBay.localToWorld(V(0,0,p.z)));a.walk=0;a.look=0;a.pitch=-.069;a.heading=p.startYaw;
  this.room.visible=true;a.checkpoint();
  chapter('门槛','无灯之地','');
  fx.at('knock',a.tasks.find(x=>x.id==='desk').point,.62,{radius:8})
 }
 moveToDoor(){if(this.a.passage?.stage==='dark')this.a.passage.request=true}
 turn(dx,dy){
  const a=this.a,p=a.passage;if(p?.stage!=='dark')return;
  a.heading=p.startYaw+clamp(a.heading+dx-p.startYaw,-.47,.47);a.pitch=clamp(a.pitch+dy,-.39,.325)
 }
 step(p,d){
  const a=this.a;
  a.walk+=d*5.18;p.travel+=d;
  if(p.travel>.61){p.travel-=.61;fx.play('step',Math.sin(a.walk)*.38,.7);fx.play('wade',.19,.21)}
 }
 update(dt){
  const a=this.a,p=a.passage;if(!p)return;
  const t=p.t+=dt;
  if(p.stage==='out'){
   const v=clamp(t/1.91),f=smooth(v/.58);
   a.exitDoor.rotation.y=mix(p.angle||0,1.604,smooth((v-.071)/.56));
   a.pos.copy(p.from).lerp(a.exitBay.localToWorld(V(.09,0,.157)),smooth((v-.197)/.728));
   a.heading=p.yaw+(mod(a.exitBay.rotation.y-p.yaw+PI,TAU)-PI)*f;a.pitch=mix(p.look,-.052,f);
   a.fade=smooth((v-.567)/.347);
   if(v===1)this.beginBlack(p);
   return
  }
  const opening=p.stage==='in';
  const light=opening?1:smooth((t-.165)/.783);
  this.tinder.position.y=1.314+Math.sin(a.t*.71)*.115;this.tinder.rotation.y=.14*Math.sin(a.t*.6);
  this.bulb.intensity=4.22*light*(1+.056*Math.cos(a.t*2.54))*(opening?1-smooth((t-.42)/1.38):1);
  this.light.intensity=light*(opening?.74+3.7*Math.sin(clamp(t/1.94)*PI):.74);
  this.reflection.material.opacity=light*(opening?.82:.48+.073*Math.sin(a.t*1.96));
  if(!opening){
   a.fade=1-light;
   const manual=has('KeyW')-has('KeyS')-stick.y,side=has('KeyD')-has('KeyA')+stick.x;
   if(manual<0)p.request=false;
   let forward=manual||Number(p.request);
   const before=p.z;
   if(t>.52){
    p.z=clamp(p.z+dt*2.401*forward,-7,-1.09);p.x=clamp(p.x-dt*side*1.41,-.596,.596);
    p.x*=1-.13*smooth((p.z+3.46)/2.31);
   }
   const d=Math.abs(p.z-before);a.look=damp(a.look,d>.0001?.91:0,8,dt);this.step(p,d);
   if(d>0){a.pitch=damp(a.pitch,-.079,2,dt);a.heading=damp(a.heading,p.startYaw,2.4,dt)}
   a.pos.copy(a.startBay.localToWorld(V(p.x,0,p.z)));
   if(!p.mark&&p.z>-3.05){p.mark=true;fx.play('lock',-.037,.62)}
   if(p.z>=-1.1){
    Object.assign(p,{stage:'in',t:0,yaw:a.heading,look:a.pitch});fx.at('hinge',a.tasks.find(x=>x.id==='desk').point,.83,{radius:3.5})
   }
   return
  }
  const k=smooth((t-.51)/1.504),close=smooth((t-1.867)/.613);
  a.entranceDoor.rotation.y=-1.604*smooth(t/1.07)*(1-close);
  const z=mix(p.z,2.185,k);this.step(p,Math.abs(z-(p.prevZ??p.z)));p.prevZ=z;
  a.pos.copy(a.startBay.localToWorld(V(mix(p.x,.126,k),0,z)));
  a.look=.617*Math.sin(k*PI);a.heading=mix(p.yaw,p.startYaw,smooth(t/.688));a.pitch=mix(p.look,-.061,smooth(t/.711));
  if(t>1.28&&!p.lit){p.lit=true;a.torchRig.visible=true;a.setLamp(a.power.wanted,false)}
  if(t>=2.45){
   this.room.visible=false;this.bulb.intensity=this.light.intensity=0;
   a.entranceDoor.rotation.y=0;a.passage=null;a.age=0;a.fade=0;
   a.updateGoal();a.stat=-1;a.noiseAt=a.t+5+a.rand()*5;
   fx.at('slam',a.tasks.find(v=>v.id==='desk').point,.861,{radius:3.6});
   if(pref.caption)cue(['〔 墙的那边，家具被拖动 〕','〔 身后的门闩自己扣上了 〕','〔 又响了一遍两点十七分的钟 〕'][a.cycle%3],2.51)
  }
 }
}

;

// ---- omens ----
// A run keeps its floor key in the save. Omens are drawn without replacement
// inside a tier until its deck runs out. No repeated configurations or recolours
// count as new omens. Floor plans, improvised scares and side investigations
// are independent layers, not part of the deck.
const DISTURBANCES=[
 [
  ['reverseClock','倒走的分针'],['offHook','悬空听筒'],['rainBack','逆流的窗雨'],
  ['draft','忽然鼓起的帷幕'],['lateSteps','慢半拍的脚步'],['relay','隔墙敲门接力'],
  ['deadAir','逐台串音'],['moths','追灯飞蛾'],['sag','铜灯垂落'],
  ['latch','试探门闩'],['mail','无人投递'],['rug','倒退的地毯'],
  ['faint','奔跑时失去电力'],['procession','窗外的队伍'],['rocker','空摇椅']
 ],[
  ['liftCases','行李失重'],['unfiled','卷宗飞散'],['scratch','照片上长出的墨痕'],
  ['prints','消失在面前的水脚印'],['writing','门缝下的字迹'],['keyFall','钥匙雨帘'],
  ['reverseFamily','翻转的合照'],['brassChoir','铜管传声'],['indoorRain','只在走廊下雨'],
  ['lastLight','依次熄灭的吊灯'],['starPane','窗外没有海'],['rise','淹没脚踝'],
  ['mourning','衣架上的荧光'],['box','档案箱的呼吸'],['frost','凝雾上的手印']
 ],[
  ['powerCut','全馆停电'],['beacon','旋转的警报灯'],['patient','背过身才靠近的阴影'],
  ['grasp','地板下的幽光'],['seeker','另一支手电'],['ceilingLuggage','天花板的行李架'],
  ['nightSchool','倒挂的座席'],['portcullis','突然坠落的铁闸'],['blink','隔墙窥视'],
  ['teeth','屋脊长出牙齿'],['pulse','心跳遮蔽视野'],['upwell','倒流的水柱'],
  ['edict','满墙的退信'],['telegraph','墙壁长出电线'],['frozen','钟摆停住时世界失色']
 ],[
  ['endless','没有尽头的长廊'],['well','脚下的深井'],['crossed','我的左手变成右手'],
  ['twist','漩涡视野'],['small','孩童的视线'],['elastic','距离在呼吸'],
  ['drown','没顶的水面'],['splinter','棱镜破裂'],['echo','视野分离'],
  ['tilt','失去水平线'],['fingers','门后的空洞'],['sentinels','列队的残影'],
  ['confession','朝着你的画像'],['hive','一片眼睛睁开'],['lowRoof','压下来的天花板']
 ]
];
const OMEN_INDEX=new Map(DISTURBANCES.flatMap((group,k)=>group.map(([id,label])=>[id,{id,label,tier:k+1}])));
function floorDraw(seed,cycle,comfort){
 const dealt=[];
 if(cycle<=1)return dealt;
 const pack=(tier,number)=>{
  const cards=DISTURBANCES[tier-1].filter(([name])=>!comfort||!['crossed','twist','elastic','tilt','splinter','echo'].includes(name));
  const first=Math.floor(number/cards.length);
  const r=rng((seed^Math.imul(0xb519a42f,tier)^Math.imul(first,1010098033))>>>0);
  for(let j=cards.length-1;j>0;j--){const m=Math.floor(r()*(j+1));[cards[m],cards[j]]=[cards[j],cards[m]]}
  return cards[number%cards.length][0]
 };
 const put=(id,sec,metres)=>dealt.push({id,tier:OMEN_INDEX.get(id).tier,sec,metres,t:-1});
 const r=rng(seed^Math.imul(cycle,1236733));
 // Early anomalies appear only after the player has had time to recognise the place.
 put(pack(1,cycle-2),cycle===2?5.75:2.8+r()*2.1,cycle===2?4.5:1.52+r()*1.23);
 if(cycle>=3)put(pack(2,cycle-3),7.8+r()*2.1,4.32+r()*1.45);
 if(cycle>=4)put(pack(3,cycle-4),11+r()*2.1,7.32+r()*1.55);
 if(cycle>=5)put(pack(4,cycle-5),14.68+r()*2.6,11.08+r()*1.3);
 return dealt
}

;

// ---- shadows ----
// Physical props for the house's unreliable recollections. Only active props are
// constructed, then reused. Models are in metres and local to their parent frame.
class Witnesses {
 constructor(a){
  this.a=a;this.p=a.p;this.stash=new Map;
  this.vellum=a.solid(0xdda86f,.79);
  this.tarnish=a.solid(0x473d33,.52,.27);
  this.pitch=a.solid(0x100f14,.8);
  this.skin=a.solid(0x92745f,.59);
  this.bone=a.solid(0xc6b698,.64);
  this.grease=a.solid(0x1e1312,.29);
  this.r=rng(2938051)
 }
 prop(tag,parent,fn){
  let set=this.stash.get(tag);
  if(!set){
   const root=this.a.group(parent);set={root,...fn(root)};this.stash.set(tag,set)
  }
  set.root.visible=true;return set
 }
 hide(){for(const {root}of this.stash.values())root.visible=false}
 plume(parent,x,y,z,sz=1){
  const p=this.a.group(parent,x,y,z);
  p.scale.setScalar(sz);
  const column=lostLight(this.a,p,0,.165,0,.53,1.436,.457,this.r()*117,0);
  const eddy=lostLight(this.a,p,.09,.041,-.066,.84,1.11,.487,this.r()*117,1);
  return {p,column,eddy}
 }
 shroud(parent,x,y,z,s=1,bright=true){
  const a=this.a,field=a.group(parent,x,y,z);
  field.scale.setScalar(s);
  const drift=lostLight(a,field,0,1.281,0,1.67,3.064,1.1,64.732*this.r(),bright?0:1);
  a.ao(field,0,.026,0,1.46,1.233,.68);
  return {field,mist:drift.g}
 }
 chair(parent){
  const a=this.a,p=a.p;
  for(let u of [-1,1]){
   for(let v of [-1,1])a.rod(parent,p.wood,[u*.249,.166,.255*v],[u*.221,.513,.207*v],.024);
   a.rod(parent,p.stain,[u*.218,.536,-.216],[u*.225,1.18,-.315],.029);
   a.rod(parent,p.brass,[u*.228,.704,-.31],[u*.233,.704,.224],.022);
   a.rod(parent,p.brass,[u*.229,.69,.185],[u*.229,.456,.186],.022);
   a.path(parent,p.wood,[[.24*u,.213,-.598],[.24*u,.076,-.22],[.24*u,.059,.14],[.24*u,.187,.5]],.039,18,7)
  }
  a.box(parent,p.wood,.541,.066,.538,0,.46,0,.017);a.box(parent,p.mat,.496,.069,.481,0,.512,.014,.032);
  for(let j=0;j<7;j++)a.rod(parent,p.stain,[-.175+j*.058,.566,-.223],[-.175+j*.058,1.136,-.312],.01,7);
  a.box(parent,p.wood,.62,.095,.066,0,1.123,-.312,.026);
  a.ao(parent,0,.027,0,.973,1.031);a.batch(parent)
 }
 chairRow(root){
  const a=this.a;
  this.chair(root);
  return {at:t=>{root.position.set((-.987*a.wing.sign),.016,8.185);root.rotation.set(.236*Math.sin(t*2.46),2.731*a.wing.sign,0)}}
 }
 // All the glass effects live behind the existing curved drapes.
 paperTexture(tag,w,h,paintFn){
  const map=paint(w,h,paintFn);
  return this.a.mat(tag,()=>new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity:1,side:T.DoubleSide}))
 }
 faces(root){
  const a=this.a,ink=this.paperTexture('lost-passengers',512,512,(c,w,h)=>{
   c.filter='blur(5px)';c.fillStyle='#060e14ee';
   for(let i=0;i<3;i++){
    const x=[105,244,432][i],y=[156,103,229][i];
    c.beginPath();c.ellipse(x,y,38,57,.07+i*.12,0,TAU);c.fill();
    c.beginPath();c.moveTo(x-62,y+46);c.quadraticCurveTo(x,y+19,x+62,y+46);
    c.lineTo(x+89,h);c.lineTo(x-96,h);c.fill()
   }
  });
  const w=a.face(root,ink,1.887,1.54,0,-.051,.072);
  return {w}
 }
 fingerMarks(root){
  const r=this.r;
  const m=this.paperTexture('condensation',512,512,(c,w,h)=>{
   c.filter='blur(7px)';
   for(let i=0;i<156;i++){c.fillStyle='rgba(147,198,206,'+.14*r()+')';c.beginPath();c.arc(r()*w,r()*h,17+r()*69,0,TAU);c.fill()}
   c.globalCompositeOperation='destination-out';c.filter='blur(2px)';c.fillStyle='#000c';
   for(let [x,y,s,ro]of [[104,162,.81,-.32],[275,327,.9,.24],[367,100,.74,.25]]){
    c.save();c.translate(x,y);c.rotate(ro);c.scale(s,s);
    c.beginPath();c.ellipse(0,0,40,53,0,0,TAU);c.fill();
    for(let j=0;j<5;j++){
     const y0=[-23,-61,-76,-61,-54][j],xx=[-43,-28,-6,15,34][j];
     c.beginPath();c.ellipse(xx,y0,9,j===0?24:41,j===0?-.61:.147*(j-2.5),0,TAU);c.fill()
    }
    for(let j=0;j<7;j++)c.fillRect(r()*49-26,13,r()*4+1,53+r()*149);
    c.restore()
   }
  });
  this.a.face(root,m,1.857,2.271,0,0,.097);return {m}
 }
 // Ink never covers an interactive screen or any digits in a lock.
 scratch(root){
  const a=this.a,r=this.r,mat=this.paperTexture('scrawled',512,640,(c,w,h)=>{
   c.strokeStyle='#1c0e09e3';c.lineCap='round';
   for(let x of [149,257,372]){
    for(let i=0;i<45;i++){
     c.lineWidth=1.42+6*r();
     const y=(x===257?239:285)+35*r();
     c.beginPath();c.moveTo(x-45-r()*29,y+27*r());c.lineTo(x+47+r()*24,y-39*r());c.stroke()
    }
    for(let i=0;i<5;i++)c.fillRect(x-27+49*r(),x===257?245:286,1.5+2*r(),39+91*r());
   }
  });
  a.face(root,mat,1.065,1.329,0,0,.049);return {mat}
 }
 plaque(root,words,style=0){
  const a=this.a,m=this.paperTexture('uneasy'+style,768,512,(c,w,h)=>{
   c.textAlign='center';c.textBaseline='middle';
   c.font='900 122px KaiTi,STKaiti,serif';let r=rng(5603);
   for(let i=0;i<words.length;i++){
    c.save();c.translate(104+(i%4)*179,150+Math.floor(i/4)*216);c.rotate((r()-.5)*.23);
    c.fillStyle=style?'#d2a477':'#ad2019';c.fillText(words[i],0,0);
    for(let j=0;j<5;j++){c.fillStyle=style?'#d7bb8780':'#57100bad';c.fillRect(r()*55-39,34,2+r()*3,r()*65)}
    c.restore()
   }
   grain(c,w,h,22)
  });
  a.face(root,m,.836,.527,0,.483,.411);return {m}
 }
 drawShadow(tag,parent){
  const a=this.a;
  if(tag==='procession')return this.prop(tag,parent,g=>this.faces(g));
  if(tag==='frost')return this.prop(tag,parent,g=>this.fingerMarks(g));
  if(tag==='scratch')return this.prop(tag,parent,g=>this.scratch(g));
  if(tag==='writing')return this.prop(tag,parent,g=>this.plaque(g,'从未离开'));
  if(tag==='rocker')return this.prop(tag,parent,g=>this.chairRow(g))
 }
} 

class WeatherInside extends Witnesses{
 // A single instanced cloud handles paper, water and insect flights.
 cloud(tag,g){
  const a=this.a,p=a.p,r=this.r;
  const n={moths:118,indoorRain:1280,upwell:426,unfiled:81}[tag],paper=tag==='unfiled',bug=tag==='moths';
  const field=Array.from({length:n},()=>[r(),r(),r(),r()]);
  const mats=paper?[this.vellum]:bug?[a.lite(0x9f8157),this.pitch]:[a.basic(tag==='indoorRain'?0x507187:0x88c1b7)];
  const shape=paper?new T.BoxGeometry(.147,.211,.001):bug?new T.SphereGeometry(.0127,5,4):new T.SphereGeometry(1,4,3);
  const o=new T.Object3D();
  const arr=mats.map((m,i)=>{
   const inst=new T.InstancedMesh(shape,m,n);
   inst.frustumCulled=false;inst.instanceMatrix.setUsage(T.DynamicDrawUsage);
   g.add(inst);return inst
  });
  return {draw(t,amount){
   for(const [j,layer]of arr.entries()){
    for(let k=0;k<n;k++){
     const [u,v,s,f]=field[k],omega=TAU*f;
     let x,y,z,scale;
     if(paper){
      x=1.29*Math.cos(omega+t*.89+s*5);
      z=mod(v*18-t*1.48,18)-8;
      y=mod(u*3.5+t*(.39+s*.65),3.5);
      o.scale.setScalar(amount);o.rotation.set(t+omega,t*.9+v*6,t*s)
     }else if(bug){
      const phase=t*(1.22+s*2.46)+omega,yaw=j===0?-1:1;
      x=Math.sin(phase)*(.16+.68*f)+yaw*.016;
      z=Math.sin(t*2.71+phase)*.52;
      y=Math.cos(phase*.84)*.28+.19*Math.cos(t*2+v*22);
      o.scale.set(1.83*amount,.21*amount,1.24*amount);o.rotation.set(t+omega,phase,yaw*Math.sin(32*t+v*13)*1.091)
     }else if(tag==='upwell'){
      const phase=omega+t*2.16;y=mod(t*(.65+s)+u*3.6,3.6);
      x=(.27+v*.4)*Math.sin(phase);z=(.31+s*.41)*Math.cos(phase);
      o.scale.setScalar(amount*(.005+v*.016));o.rotation.set(0,0,0)
     }else{
      x=(v-.5)*3.442;z=f*16.252-7.477;y=mod(u*3.55-t*(3.99+s),3.55);
      o.scale.set(.00159*amount,.033*(1+v)*amount,.00156*amount)
     }
     o.position.set(x,y,z);o.updateMatrix();layer.setMatrixAt(k,o.matrix)
    }
    layer.instanceMatrix.needsUpdate=true
   }
  }}
 }
 keys(root){
  const p=this.p,a=this.a;
  const chain=[];
  for(let k=0;k<19;k++){
   const v=a.group(root,-1.76+k*.196,0,0),d=.16+this.r()*1.416;
   a.cyl(v,p.iron,.0039,.0039,d,0,-d*.5,0,5);
   a.ring(v,p.gilt,0,-d-.027,0,.047,.008,15);
   a.cyl(v,p.brass,.009,.009,.147,0,-d-.141,0,7);
   for(let i=0;i<3;i++)a.box(v,p.brass,i===1?.022:.046,.018,.014,.017,-d-.171-i*.019,0);
   a.batch(v);chain.push(v)
  }
  return {chain}
 }
 mail(root){
  const a=this.a;
  for(let k=0;k<3;k++){
   const note=a.group(root,k*.115-.11,k*.009,k*.003,.183*(k-1));
   a.box(note,k===0?this.vellum:a.p.linen,.352,.008,.188);
   for(let s of [-1,1])a.rod(note,this.tarnish,[s*.172,.006,-.091],[0,.006,.033],.002);
   a.cyl(note,0x8b261b,.03,.03,.014,0,.007,.013,9)
  }
  a.batch(root)
 }
 traces(root){
  const a=this.a;
  const ink=a.solid(0x270e0f,.14,.24),list=[];
  for(let i=0;i<19;i++){
   const g=a.group(root,(i%2?1:-1)*.142+.274*Math.sin(i*.647),.023,7.88-i*.71);
   a.ball(g,ink,0,0,-.017,.052,.004,.093,10);a.ball(g,ink,0,0,.117,.043,.004,.045,9);
   for(let k=0;k<4;k++)a.ball(g,ink,-.041+k*.028,.001,-.123-.014*Math.sin(k),.013,.004,.022,7);
   a.batch(g);list.push(g)
  }
  return {list}
 }
 cosmos(g){
  const a=this.a,r=this.r;
  const portal=this.paperTexture('star-window',384,512,(c,w,h)=>{
   gradient(c,w,h,['#00010b','#071223','#272743','#485564','#081b31']);
   for(let i=0;i<1580;i++){
    c.fillStyle='rgba(182,226,244,'+(.14+r()*.83)+')';
    c.fillRect(r()*w,r()*h,.42+r()*1.8,.41+r()*1.6)
   }
   const grad=c.createRadialGradient(154,171,42,154,171,137);
   grad.addColorStop(0,'#ffb66bc9');grad.addColorStop(.23,'#ddb47677');grad.addColorStop(1,'#bb826b00');
   c.fillStyle=grad;c.fillRect(0,0,w,h);
   c.fillStyle='#040509';c.beginPath();c.arc(159,169,54,0,TAU);c.fill()
  });
  a.face(g,portal,1.99,2.45,0,0,.071);return {portal}
 }
 weather(tag,parent){
  return this.prop(tag,parent,g=>{
   switch(tag){
    case 'keyFall':return this.keys(g);
    case 'mail':return this.mail(g);
    case 'prints':return this.traces(g);
    case 'starPane':return this.cosmos(g);
    default:return this.cloud(tag,g)
   }
  })
 }
}

;

// ---- abyssHall ----
// Architectural hauntings. These are local models, never images of rooms.
class UnbuiltWing extends WeatherInside {
 corridor(g){
  const a=this.a,p=a.p;
  a.box(g,a.basic(0x010305,false),4.5,5,.18,0,1.412,-61.24);
  a.face(g,p.boards,3.39,61,0,0,-30.36).rotation.x=-PI/2;
  a.face(g,p.roof,3.39,61,0,3.28,-30.36).rotation.x=PI/2;
  for(const k of [-1,1])a.face(g,p.paper,61.17,3.31,1.65*k,1.644,-30.371,-k*PI/2);
  const pool=paint(128,128,(c,w,h)=>{const gr=c.createRadialGradient(64,64,2,64,64,64);gr.addColorStop(0,'#ffd58c99');gr.addColorStop(1,'#ce632100');c.fillStyle=gr;c.fillRect(0,0,w,h)});
  const mat=new T.MeshBasicMaterial({map:pool,depthWrite:false,transparent:true,blending:T.AdditiveBlending});
  const line=a.group(g);
  for(let i=0;i<21;i++){
   const z=-3*i;
   a.box(line,p.stain,3.29,.2,.22,0,3.18,z);
   for(let s of [-1,1]){
    a.box(line,p.stain,.216,3.19,.223,s*1.55,1.57,z);
    a.box(line,p.wood,.1,.88,2.9,s*1.535,.445,z-1.456);
    a.box(line,p.brass,.128,.039,2.91,s*1.528,.907,z-1.452);
    a.box(line,p.ink,.21,2.35,1.235,s*1.588,1.181,z-1.511);
    a.box(line,p.brass,.261,.128,.369,s*1.576,1.781,z-1.48)
   }
   a.cyl(line,p.iron,.013,.013,.471,0,3.022,z,7);
   a.cyl(line,this.pitch,.095,.263,.21,0,2.762,z,10);
   a.ball(line,a.basic(0xffbc6e),0,2.618,z,.121,.143,.121,9);
   a.glow(line,0xee9948,0,2.537,z,2.521,1.34,.42);
   a.face(line,mat,2,4,0,.037,z-1).rotation.x=-PI/2
  }
  a.face(g,p.rug,1.14,61,0,.018,-30.399).rotation.x=-PI/2;
  a.batch(line);return {line}
 }
 well(g){
  const a=this.a,p=a.p,wall=a.lite(0x0b171d);
  for(let j of [-1,1]){
   a.box(g,wall,.31,44,19,2.02*j,-22,.51);a.box(g,wall,4.44,44,.212,0,-22,.54+9.37*j);
   for(let i=0;i<9;i++){
    const y=-2.51-i*3.44;
    a.box(g,p.iron,3.93,.135,.121,0,y,-4.46);
    a.box(g,p.iron,.25,.173,18.88,1.81*j,y,.551);
    for(let k=0;k<6;k++){
     let z=8.5-3*k;
     a.box(g,p.stain,.15,2.56,1.34,1.819*j,y+1.36,z);
     a.box(g,a.basic(i%2?0xffb562:0x76baca),.21,.388,1.051,1.798*j,y+1.936,z);
     for(let h of [-1,1])a.box(g,p.iron,.27,.424,.065,1.79*j,y+1.936,z+h*.156)
    }
   }
   for(let k=0;k<9;k++)a.box(g,p.iron,.043,43,.031,1.187*j,-21.7,8.5-2.13*k);
   a.box(g,p.brass,.051,.051,18.88,j*.79,.025,.55)
  }
  a.box(g,p.wood,1.57,.162,18.92,0,-.079,.55);
  for(let i=0;i<29;i++)a.box(g,p.iron,3.71,.087,.104,0,-.135,-8.75+i*.668);
  a.batch(g);
  const dust=a.dust(g,317,[3.77,14,18],0xbfceb9,.023,.61,false);dust.position.y=-7;
  return {dust}
 }
 cage(g){
  const a=this.a,p=a.p;
  for(let i=-11;i<=11;i++){
   a.cyl(g,p.iron,.023,.027,3.53,i*.172,1.824,0,7);
   a.cyl(g,p.gilt,.047,.047,.143,i*.172,.154,0,7)
  }
  for(let y of [.322,2.76,3.1])a.box(g,p.stain,3.864,.131,.128,0,y,0);
  for(let j of [-1,1])a.rod(g,p.brass,[-1.83,1.65+j*1.23,0],[1.83,1.65-j*1.23,0],.024);
  a.label(g,0,1.61,.081,.83,.301,'封   闭');a.batch(g)
 }
 droppingRoof(g){
  const a=this.a,p=a.p;
  a.box(g,p.ink,3.83,.29,14,0,.193,0);
  for(let i=0;i<8;i++){
   const z=-6.18+1.752*i;
   a.box(g,p.wood,3.803,.127,.141,0,.006,z);
   for(const side of [-1,1]){
    a.box(g,p.brass,.054,.078,1.764,side*1.28,.011,z+.88);
    a.cyl(g,p.iron,.066,.066,.682,side*1.68,.396,z)
   }
   a.box(g,p.stain,1.68,.145,1.42,0,.079,z+.76);
   a.box(g,p.gilt,.121,.113,.271,0,-.008,z+.76)
  }
  a.batch(g)
 }
 lightsOut(g){
  const a=this.a,p=a.p;
  const doll=this.shroud(g,0,0,-.372,1.074);
  a.box(g,p.iron,1.33,.041,1.637,0,.052,0);
  for(const j of [-1,1])a.path(g,p.brass,[[j*.652,.062,.737],[j*.652,.63,.63],[j*.439,1.24,.37]],.034,12);
  return doll
 }
 lobbyEyes(g,num=9){
  const m={ink:this.pitch,armor:this.pitch,flesh:this.grease,tan:this.skin},a=this.a;
  const eyes=[];
  for(let i=0;i<num;i++){
   const angle=TAU*i/num;
   const x=num===1?0:Math.sin(angle)*.97,y=num===1?0:Math.cos(angle)*1.22;
   eyes.push(abyssEye(a,m,g,x,y,0,num===1?.206:.113+i*.011,0,.194*Math.sin(angle*4)))
  }
  return {eyes}
 }
 letterWall(g){
  const a=this.a,p=a.p,r=this.r;
  for(let j of [-1,1])for(let i=0;i<53;i++){
   const sheet=a.group(g,j*1.807,.931+r()*1.8,8.34-r()*12.67,-j*PI/2);
   sheet.rotation.z=.66*(r()-.5);
   a.box(sheet,i%2===0?p.linen:this.vellum,.264,.35,.015,0,0,.028);
   a.box(sheet,p.ink,.12,.007,.019,0,-.11,.038);
   const seal=a.cyl(sheet,0x761422,.027,.024,.019,-.063,.106,.037,9);seal.rotation.x=PI/2;
   for(let k=0;k<7;k++)a.box(sheet,p.ink,.13+r()*.06,.003,.026,0,.055-k*.017,.038)
  }
  a.batch(g)
 }
 cables(g){
  const p=this.p,a=this.a,r=this.r;
  for(let j of [-1,1])for(let k=0;k<7;k++){
   const c=a.group(g,j*1.746,2.87,8.381-2.53*k);
   a.box(c,p.stain,.133,.56,.099);
   for(let i=0;i<4;i++){
    const h=i*.111; a.ball(c,p.linen,-j*.096,h-.201,0,.068,.058,.078,8);
    a.path(c,this.pitch,[[-j*.154,h-.201,0],[-j*(.14+r()*.4),h-.823-r()*.51,-1.32],[-j*.154,h-.201,-2.53]],.012,17,4)
   }
  }
  a.batch(g)
 }
 jury(g){
  const figs=[];
  for(let j of [-1,1])for(let k=0;k<4;k++){
   const u=this.shroud(g,j*(1.07+(k%2)*.12),0,7.23-k*3.7,.85+k*.064,false);
   u.field.rotation.y=-j*PI/2;figs.push(u)
  }
  return {figs}
 }
 triptych(g){
  const p=this.p,a=this.a,faces=[];
  for(let j of [-1,1])for(let k=0;k<6;k++){
   const base=a.group(g,1.645*j,2.418,8.5-3.0*k,-j*Math.PI/2);
   a.box(base,p.stain,.692,.855,.097);a.box(base,p.gilt,.651,.809,.114);
   a.face(base,a.portraitPaper,.593,.752,0,0,.059);
   a.ball(base,p.brass,0,-.449,.041,.047,.049,.047,8);a.batch(base);
   faces.push({base,angle:-j*Math.PI/2})
  }
  return {faces}
 }
 pier(tag,parent){
  return this.prop(tag,parent,g=>{
   if(tag==='well')return this.well(g);
   if(tag==='endless')return this.corridor(g);
   if(tag==='lowRoof')return this.droppingRoof(g);
   if(tag==='edict')return this.letterWall(g);
   if(tag==='telegraph')return this.cables(g);
   if(tag==='portcullis')return this.cage(g);
   if(tag==='blink'||tag==='hive')return this.lobbyEyes(g,tag==='blink'?1:12);
   if(tag==='sentinels')return this.jury(g);
   if(tag==='confession')return this.triptych(g);
   if(tag==='fingers')return this.plume(g,0,0,0,2.71);
   if(tag==='patient'||tag==='mourning')return this.shroud(g,0,0,0,tag==='patient'?1.07:.926,tag==='patient');
   if(tag==='grasp'){
    const vapours=Array.from({length:9},(_,i)=>this.plume(g,(i%2?1:-1)*(.71+this.r()*.413),0,6.825-i*1.315,.87+this.r()));
    return {vapours}
   }
   if(tag==='teeth'){
    const p=this.p,a=this.a,r=this.r;
    for(let i=0;i<28;i++)for(const t of [-1,1]){
     const x=t*(.881+r()*.643),z=-5.767+i*.508;
     a.ball(g,this.grease,x,0,z,.43,.262,.38,8);
     filament(a,g,this.bone,[[x,0,z,.136],[x*.964,-.49,z+.067,.147],[x*.818,-.935-r()*.426,z+.15,.005]],11,7)
    }
    a.batch(g)
   }
   if(tag==='nightSchool')for(let i=0;i<5;i++){
    const c=this.a.group(g,(i%2?-1:1)*.779,3.57,6.863-2.31*i,i*.815);
    this.chair(c);c.rotation.z=PI
   }
  })
 }
}

;

// ---- disquiet ----
// Late effects are layered on top of real positions. Passages, film viewing,
// the end state and the optional lab stay readable, even on the darkest trip.
class EchoHouse{
 constructor(a){
  this.a=a;this.models=new UnbuiltWing(a);this.warp=new T.Vector4();this.pulse=new T.Vector4();
  this.originalFog=a.scene.fog.color.clone();this.originalFov=a.fov;
  this.houseLamps=[];this.firstPerson=[];this.heat=a.p.hot.color.clone();this.warm=a.p.hot.emissive.clone();
  this.radio=a.setup[5];this.curtains=a.swags.map(([x])=>[x,x.position.clone()]);
  this.doorknob=a.doors.find(x=>x.key==='exit').knob;
  this.ambiguous=this.a.set(new T.SpotLight(0xffcc77,0,9,.423,.326,1.1),null,0,2,0);
  a.scene.add(this.ambiguous.target);
  this.baseLight=a.scene.children.find(o=>o.isHemisphereLight);
  this.balance=this.baseLight.intensity;
  a.scene.traverse(n=>{
   if(n.material?.blending===T.AdditiveBlending&&n.material?.color?.r>n.material.color?.b&&n!==a.glass&&n!==a.pin&&n!==a.streak)this.houseLamps.push([n,n.visible])
  });
  this.source=a.phone.position.clone();this.closed=a.lid.rotation.x;
  this.pedal=a.pendulum.position.clone();
  this.void=false;this.hand=1;this.events=[];this.dist=0
 }
 reset(){
  const a=this.a;this.hand=1;this.age=this.dist=0;this.clean=true;for(const e of this.events)e.foot?.destroy();this.events=[];
  this.models.hide();this.warp.set(0,0,0,0);this.pulse.set(0,0,0,0);
  a.puddle.level();a.planks.visible=true;a.planks.position.y=0;if(!a.passage&&!a.dawn)a.exitDoor.rotation.y=0;this.baseLight.intensity=this.balance;this.ambiguous.intensity=0;
  a.scene.fog.color.copy(this.originalFog);a.scene.fog.density=.064;
  a.p.hot.color.copy(this.heat);a.p.hot.emissive.copy(this.warm);
  a.p.rug.map.offset.y=0;a.draft=0;
  for(const [lamp,on]of this.houseLamps)lamp.visible=on;
  for(const [obj,p] of this.curtains)obj.position.copy(p);
  a.lid.rotation.x=a.lap>4||a.lap===4&&a.found?-1.14:this.closed;a.familyRoot.rotation.z=0;a.phone.position.copy(this.source);a.phone.rotation.z=0;this.doorknob.rotation.z=0;for(const [i,v]of (this.levels||[]).entries())a.bulbs[i].visible=v;
  for(const [i,o]of a.bulbs.entries()){o.position.y=-.25;o.rotation.x=0;o.visible=this.levels?.[i]??true;o.userData.unlit=false;o.userData.lens.color.copy(this.heat)}
  for(const [i,o]of a.wing.dressing.entries()){o.position.y=0;o.rotation.x=o.rotation.z=0}
  a.bobs.forEach(o=>{o.visible=true});
  if(a.fov!==this.originalFov){a.fov=this.originalFov;if(live===a)aimScene(innerWidth,innerHeight)}
  this.edgeSeen=false;this.counted=0;this.pending=[];this.release=0
 }
 deal(){
  const a=this.a;
  this.events=floorDraw(a.wing.seed,a.cycle,!!pref.comfort);
  this.baseLamp=a.beacon.color.clone();this.baseMoon=a.noon.color.clone();
  this.start=a.pos.clone();this.hadWater=a.drowned.visible;
  this.levels=a.bulbs.map(b=>b.visible);this.cases=a.wing.dressing.map(o=>o.position.clone());
  this.initClock=a.hands.children.map(h=>h.rotation.z);
  this.doomeyes=false;this.lastNoise=-1;this.hand=1
 }
 onStep(){
  const a=this.a;if(a.passage||a.dawn||a.darkroom.isIn(a.pos))return;
  if(this.bootstep){
   const p=a.pos.clone().addScaledVector(V(Math.sin(a.heading),0,Math.cos(a.heading)),1.513);
   this.pending.push({p,t:a.t+.31})
  }
 }
 revert(){
  const a=this.a;
  const hand=this.initClock;
  a.hands.children.forEach((h,i)=>h.rotation.z=hand[i]);
  a.beacon.color.copy(this.baseLamp);a.noon.color.copy(this.baseMoon);
  a.drowned.visible=this.hadWater;
  this.reset()
 }
 update(dt){
  const a=this.a;
  this.warp.set(0,0,0,0);this.pulse.set(0,0,0,0);this.hand=1;this.bootstep=false;this.ambiguous.intensity=0;
  if(a.passage||a.dawn||a.casebook.finished){
   if(!this.clean)this.revert();
   return
  }
  if(!this.events.length)return;
  this.age+=dt;
  const darkroom=a.darkroom.isIn(a.pos),t=this.age;
  this.dist=Math.max(this.dist,a.status(),a.walk/5.32);
  for(const entry of this.pending){
   if(a.t>=entry.t){fx.at('step',entry.p,.74,{radius:3.91,wet:1.24});entry.used=true}
  }
  if(this.pending.length)this.pending=this.pending.filter(e=>!e.used);
  if(!pref.scare){
   if(!this.clean)this.revert();
   return
  }
  for(const e of this.events){
   if(e.tier>2&&pref.scare<2)continue;
   if(e.t<0&&!darkroom&&t>1.632&&t>this.release&&(t>e.sec||this.dist>=e.metres)){
    e.t=t;this.clean=false;this.counted++;
    this.release=t+.925;
    this.sound(e);
   }
   if(e.t<0)continue;
   const x=t-e.t,w=smooth(x/(e.tier===1?2.1:1.481));
   this.effect(e,x,w,darkroom,dt)
  }
 }
 sound(e){
  const a=this.a;
  if(fx.field?.telling)return;
  atticFootsteps(a,e);
  const detail={
   splinter:['shards',.693,.88,0],well:['collapse',.682,.597,1],hive:['swarm',.731,1.23,2],
   teeth:['brass',.587,.648,3],grasp:['hull',.594,.61,1],brassChoir:['brass',.518,.955,0]
  }[e.id];
  if(detail&&pref.scare>1&&!pref.comfort){
   const [k,v,rate,where]=detail;
   const org=a.pos.clone(),sign=a.wing.sign;
   e.foot=fieldTake(fx.field,k,(p,s)=>{
    const u=clamp(s/5.25);
    if(where===0)a.windows[3].getWorldPosition(p);
    if(where===1)p.set(org.x-.52,-2-3*u,org.z-.88);
    if(where===2)p.set(org.x+sign*1.7*Math.cos(5*u),1.6+Math.sin(4*u),org.z+mix(-3,1.84,u));
    if(where===3)p.set(org.x+sign*1.64,1.26,org.z-1.1+3*u)
   },v,{radius:where?6:12,rate,open:5710,wet:1.645,wall:.127})
  }
  const key={
   reverseClock:['clock',2],offHook:['ring',1],rainBack:['drip',1],draft:['whisper',3],deadAir:['hiss',5],
   moths:['page',0],sag:['hinge',0],latch:['lock',6],mail:['page',6],faint:['switch',0],rocker:['hinge',3],
   liftCases:['rattle',0],unfiled:['page',0],scratch:['crack',3],writing:['page',6],keyFall:['rattle',3],
   reverseFamily:['hinge',3],brassChoir:['knock',6],indoorRain:['drip',2],lastLight:['switch',6],starPane:['signal',5],
   rise:['wade',3],mourning:['step',3],box:['rattle',4],frost:['breath',2],powerCut:['lock',6],beacon:['signal',5],
   patient:['breath',1],grasp:['wade',3],seeker:['switch',1],ceilingLuggage:['slam',3],nightSchool:['hinge',2],portcullis:['rattle',6],
   blink:['switch',3],teeth:['crack',2],pulse:['pulse',1],upwell:['bubble',3],edict:['page',3],telegraph:['hiss',1],
   frozen:['clock',2],endless:['hinge',6],well:['crack',0],crossed:['switch',3],twist:['whisper',1],small:['breath',1],
   elastic:['pulse',2],drown:['wade',0],splinter:['crack',3],echo:['step',3],tilt:['rattle',6],fingers:['slam',6],
   sentinels:['step',1],confession:['whisper',3],hive:['breath',6],lowRoof:['hinge',3]
  }[e.id];
  if(key)fx.at(key[0],(a.setup[key[1]]||a.leave).point,.66,{radius:10,wet:.94})
 }
 effect(e,t,w,cab,dt){
  const a=this.a,m=this.models,tag=e.id,c=a.cam,heavy=pref.comfort||pref.scare<2||cab;
  const active=1-smooth((t-14.5)/1.873),s=a.wing.sign;
  const beat=(name,period,anchor,value=.64)=>{
   if(t<(e.next||0)||fx.field?.telling)return;
   fx.at(name,anchor,value,{radius:4.63,wet:1.18});e.next=t+period
  };
  switch(tag){
   case 'reverseClock':{
    a.hands.children.forEach((v,i)=>v.rotation.z=this.initClock[i]+t*(i?1.732:.145));
    beat('clock',.434,a.setup[2].point,.73);break
   }
   case 'offHook':{
    a.phone.position.y=this.source.y+w*(.354+.056*Math.sin(t*2.71));
    a.phone.rotation.z=w*(.477+.277*Math.sin(t*1.608));beat('ring',6.2,a.setup[1].point,.43);break
   }
   case 'rainBack':a.rainTex.offset.y=a.t*.22-.67*t;break;
   case 'draft':a.draft=w;break;
   case 'lateSteps':this.bootstep=true;break;
   case 'relay':{
    const sequence=['13','14','desk','exit'],i=Math.floor(t/2.11)%4;
    beat('knock',2.109,a.tasks.find(o=>o.id===sequence[i]).point,.85);break
   }
   case 'deadAir':{
    const id=Math.floor(t/2.18)%3,src=[1,5,0][id];
    beat(['dial','hiss','signal'][id],2.166,a.setup[src].point,.75);break
   }
   case 'moths':{
    const q=m.weather(tag);q.root.position.copy(a.bulbs[0].getWorldPosition(V()));q.root.position.y-=.61;q.draw(t,w);break
   }
   case 'sag':a.bulbs.forEach((lamp,i)=>{const wave=1-Math.cos(t*1.282+i*2.96);lamp.position.y=lamp.userData.baseDrop-w*wave*.427;lamp.rotation.x=.317*Math.sin(.867*t+i)});break;
   case 'latch':{
    a.exitDoor.rotation.y=.018*Math.sin(t*31)*Math.max(0,Math.cos(t*1.8));beat('lock',3.42,a.leave.point,.99);break
   }
   case 'mail':{
    const q=m.weather(tag,a.exitBay);const x=clamp(t/2.19);
    q.root.position.set(.109,.907*(1-x*x)+.031,.19+.663*x);q.root.rotation.x=.724*Math.sin(x*PI);break
   }
   case 'rug':a.p.rug.map.offset.y=mod(-a.walk*.0257-t*.115,1);break;
   case 'faint':{
    const pulse=clamp(a.look*.946);if(a.lamp){
     a.torch.intensity*=1-w*pulse*(.6+.39*Math.cos(9.1*t));a.wash.intensity*=1-.68*w*pulse;
     if(pulse>.632)beat('switch',2.347,a.pos,.293)
    }break
   }
   case 'procession':{
    const q=m.drawShadow(tag,a.windows.at(-1));q.w.position.x=.097*Math.sin(t*.87);q.w.material.opacity=(.61+.314*Math.cos(t*1.2))*w;break
   }
   case 'rocker':m.drawShadow(tag).at(t);beat('hinge',3.66,V(-1.12*s,.3,8),.49);break;
   case 'liftCases':a.wing.dressing.slice(0,3).forEach((o,i)=>{
    o.position.y=w*(1.056+.337*Math.sin(t*1.3+i*2.224));o.rotation.z=w*.411*Math.cos(t+i*2)
   });break;
   case 'unfiled':m.weather(tag).draw(t,w);beat('page',2.746,a.setup[0].point,.53);break;
   case 'scratch':{
    const q=m.drawShadow(tag,a.familyRoot);q.mat.opacity=w;q.root.scale.x=.26+.74*w;break
   }
   case 'prints':{
    const q=m.weather(tag);q.root.position.y=a.drowned.visible?.067:0;
    q.list.forEach((o,i)=>{const u=mod(t-i*.354,8.19);o.visible=u<3.8;o.scale.setScalar(.38+.62*smooth(u/.177)*(1-smooth((u-2.47)/1.32)))});
    const k=Math.floor(t/.354)%19;beat('wade',.354,q.list[k].getWorldPosition(V()),.616);break
   }
   case 'writing':{
    const q=m.drawShadow(tag,a.exitBay);q.root.position.y=.831;q.m.opacity=w;break
   }
   case 'keyFall':{
    const q=m.weather(tag);q.root.position.set(0,3.5+(1-w)*2,1.728);
    q.chain.forEach((o,i)=>{o.rotation.z=.157*Math.sin(2.7*t+i*.338);o.rotation.y=.913*Math.cos(t*1.44+i)});
    beat('rattle',3.71,V(0,2,1.728),.63);break
   }
   case 'reverseFamily':a.familyRoot.rotation.z=PI*w;break;
   case 'brassChoir':{
    const src=[a.casebook.nodes.pipes,a.casebook.nodes.whisper,a.setup[2]][Math.floor(t*1.33)%3];
    beat('rattle',.742,src.point,.78);break
   }
   case 'indoorRain':m.weather(tag).draw(t,w);beat('drip',.44,V(a.pos.x+.74,1.92,a.pos.z),.66);break;
   case 'lastLight':a.bulbs.forEach((o,i)=>{
    const k=a.wing.reversed?3-i:i;
    if(o.visible&&!o.userData.unlit&&t>k*1.95+.43){o.userData.unlit=true;o.userData.lens.emissiveIntensity=0;o.userData.bloom.material.opacity=0;fx.at('switch',o.getWorldPosition(V()),.817,{radius:6})}
   });a.beacon.intensity*=1-.859*smooth(t/6);a.wallLamp.intensity*=1-.774*smooth(t/7);break;
   case 'starPane':m.weather(tag,a.windows.at(-1)).portal.opacity=w;break;
   case 'rise':a.drowned.visible=true;a.puddle.level(.061+smooth(t/6)*.246+.024*Math.sin(t*1.422));break;
   case 'mourning':{
    const q=m.pier(tag);q.root.position.set(-1.2*s,.082,7.972);q.root.rotation.y=PI*.884*s;
    q.mist.rotation.z=.354*w;q.root.scale.y=w;beat('breath',5.1,q.mist.getWorldPosition(V()),.94);break
   }
   case 'box':{
    if(a.lap===5||a.lap===4&&a.found)break;
    a.lid.rotation.x=-.441*w*(.5+.5*Math.sin(t*3.24));beat('hinge',1.94,a.setup[4].point,.62);break
   }
   case 'frost':m.drawShadow(tag,a.windows.at(-1)).m.opacity=w;break;
   default:this.further(e,t,w,cab,heavy,active,s,beat,dt)
  }
 }
 further(e,t,w,cab,heavy,active,s,beat,dt){
  const a=this.a,m=this.models,tag=e.id,c=a.cam,light=this.ambiguous;
  const q=w*active;
  const gaze=(o,angle=0)=>{
   const v=o.getWorldPosition(V()),dx=c.position.x-v.x,dz=c.position.z-v.z;
   return angle+mod(Math.atan2(dx,dz)-angle+PI,TAU)-PI
  };
  const eddy=(arm,k)=>{
   arm.p.rotation.x=.29+.241*Math.cos(t*1.82+k);
   arm.p.rotation.z=.277*Math.sin(t*2.176+k);
   arm.column.g.rotation.z=.241*Math.sin(t*3.14+k);arm.eddy.g.position.x=.18*Math.sin(t*2.441+k)
  };
  switch(tag){
   case 'powerCut':{
    const z=cab?0:smooth(t/.98);
    a.beacon.intensity*=1-z;a.wallLamp.intensity*=1-z;a.noon.intensity*=1-.8*z;
    a.p.hot.emissiveIntensity*=1-z;a.p.hot.color.copy(this.heat).multiplyScalar(1-.987*z);
    if(a.beams)a.beams.value*=1-.819*z;
    this.baseLight.intensity=this.balance*(1-.85*z);a.scene.environmentIntensity*=1-.82*z;
    for(const [o,on]of this.houseLamps)o.visible=on&&z<.65;
    for(const b of a.bulbs){
     b.userData.lens.emissiveIntensity*=1-z;
     b.userData.lens.color.copy(a.p.hot.color);
     b.userData.bloom.material.opacity*=1-z
    }
    beat('drip',3.14,a.tasks.find(v=>v.id==='window').point,.89);break
   }
   case 'beacon':{
    light.position.set(.23,2.7,1.73);light.color.setHex(0xff3014);light.angle=.338;
    light.target.position.set(3.639*Math.sin(t*1.638),1.629,1.73+5.4*Math.cos(t*1.638));
    light.intensity=cab?0:w*72;
    a.beacon.color.lerpColors(this.baseLamp,light.color,w);a.beacon.intensity*=1-.683*w;
    a.p.hot.emissive.lerpColors(this.warm,light.color,w);
    beat('signal',5.26,light.position,.33);break
   }
   case 'patient':{
    const subject=m.pier(tag),h=subject.root;
    if(!e.born){
     const v=V(Math.sin(a.heading),0,Math.cos(a.heading));
     h.position.copy(a.pos).addScaledVector(v,5.341);
     h.position.z=clamp(h.position.z,-7.19,8.34);
     h.position.x=h.position.z< -5.39?s*clamp(h.position.x*s,0,10.6):clamp(h.position.x,-.631,.631);
     e.born=true
    }
    const diff=h.position.clone().sub(a.pos),r=diff.length();
    const facing=diff.normalize().dot(c.getWorldDirection(V()));
    const creep=!cab&&r>1.43&&(facing<.062||!a.wing.sight(h.position));
    if(creep){
     if(!e.goal||e.goal.distanceTo(h.position)<.129||t>e.rethink){e.goal=a.wing.route(h.position,a.pos)[0]||a.pos;e.rethink=t+.177}
     const goal=e.goal;
     const step=goal.clone().sub(h.position);step.y=0;
     h.position.addScaledVector(step.normalize(),Math.min(1.375*dt,h.position.distanceTo(goal)));
     beat('step',.62,h.position.clone(),.65)
    }else if(r<3.3)beat('breath',3.27,h.position,.86);
    h.visible=!cab&&r>.913;h.rotation.y=gaze(h);
    h.scale.setScalar(.981*w*smooth((r-.91)/.42));subject.mist.rotation.z=.38+.041*Math.sin(5*t);break
   }
   case 'grasp':{
    m.pier(tag).vapours.forEach((arm,i)=>{
     eddy(arm,i);arm.p.position.y=mix(-.83,.26+.19*Math.sin(t*1.626+i),smooth(t*1.51-i*.166))
    });
    beat('wade',2.43,V(.55,0,3.42),.64);break
   }
   case 'seeker':{
    light.color.setHex(0xece1aa);light.position.set(-.89*s,1.507+.221*Math.sin(t*1.657),-3.2+Math.sin(.387*t)*3.32);
    light.angle=.183;
    const u=smooth(.5+.58*Math.sin(.938*t));
    light.target.position.set(2.98*s*Math.sin(1.473*t),.81+Math.cos(t*1.2),5.96).lerp(c.position,u);
    light.intensity=cab?0:w*96;
    const orb=m.prop(tag,null,g=>{a.glow(g,0xffecba,0,0,0,.638,.589,.84);a.ball(g,a.basic(0xfff5b5),0,0,0,.042)});
    orb.root.position.copy(light.position);orb.root.scale.setScalar(w*(.33+u));orb.root.visible=!cab;
    beat('step',1.05,light.position,.64);break
   }
   case 'ceilingLuggage':a.wing.dressing.slice(0,3).forEach((item,i)=>{
    const k=smooth((t-i*.3)/1.57);
    item.rotation.z=PI*k;item.position.y=k*3.451
   });break;
   case 'nightSchool':{
    const v=m.pier(tag);v.root.position.y=(1-w)*1.17;v.root.rotation.z=.046*Math.sin(1.43*t);
    beat('hinge',2.28,V(.67,3,4.44),.54);break
   }
   case 'portcullis':{
    const gate=m.pier(tag).root;
    if(e.z==null)e.z=clamp(a.pos.z+(a.wing.reversed?1:-1)*3.58,-4.077,7.55);
    gate.position.z=e.z;
    if(Math.abs(a.pos.z-e.z)<1.93&&e.release==null)e.release=t;
    const down=clamp((t-.63)/.268),up=smooth((t-Math.min(e.release??8,8))/.314);
    gate.position.y=3.555*(1-down*down*(1-up));gate.visible=up<1;
    if(!e.slam&&down===1&&up<1){fx.at('slam',gate.position,.86,{radius:5});e.slam=true;if(!heavy)a.jolt=.43}
    break
   }
   case 'blink':{
    const b=m.pier(tag,a.doorBay);
    b.root.position.set(.011,1.51,.446);b.root.scale.setScalar(.899*w);b.eyes[0].tick(t,1);break
   }
   case 'teeth':{
    const v=m.pier(tag);v.root.position.y=3.584;v.root.scale.y=w*(.874+.142*Math.sin(2.92*t));break
   }
   case 'pulse':{
    const theta=mod(t,.884),pump=(Math.exp(-theta*9)+.54*Math.exp(-Math.abs(theta-.272)*14))*q;
    this.pulse.x=pump*(heavy?.24:.775);this.pulse.w=pump*(heavy?.28:1);
    if(q>0)beat('pulse',.884,a.pos,.81*q);break
   }
   case 'upwell':{
    const column=m.weather(tag);column.root.position.set(.54*s,0,-6.42);column.draw(t,w);
    beat('bubble',1.28,column.root.position,.71);break
   }
   case 'edict':m.pier(tag).root.scale.x=1.237-w*.237;beat('page',3.82,a.setup[0].point,.521);break;
   case 'telegraph':{
    const wires=m.pier(tag).root;wires.position.y=(1-w)*1.473;wires.scale.x=1+.023*Math.sin(t*4.91);beat('hiss',4.71,V(.78,2.671,1),.39);break
   }
   case 'frozen':{
    const cold=smooth(1.7*Math.sin(.441*t));
    this.pulse.y=cab?0:cold;
    a.pendulum.rotation.z=mix(a.pendulum.rotation.z,.086,cold);
    if(cold<.012)beat('clock',.56,a.setup[2].point,.71);break
   }
   case 'endless':{
    const passage=m.pier(tag,a.exitBay);
    passage.line.position.z=mod(3.1-t*1.429,3)-.372;
    passage.root.position.z=-.094;
    a.exitDoor.rotation.y=w*1.533;
    a.scene.fog.density=.064-w*.024;
    beat('step',.51,a.exitBay.localToWorld(V(0,.2,-2.1-mod(t*1.3,7))),.786);break
   }
   case 'well':{
    const pit=m.pier(tag);
    const y=smooth((t-.238)/1.26);
    a.drowned.visible=false;a.planks.visible=y<.008;
    a.planks.position.y=-29*y;
    pit.dust.position.y=-7.8+Math.sin(.61*t);pit.dust.rotation.y=.05*Math.sin(t*.15);
    a.scene.fog.density=.052;
    beat('drip',1.212,V(-.7,-5.6,a.pos.z-.422),.914);break
   }
   case 'crossed':{
    const j=heavy?0:smooth(t/.524)*(1-smooth((t-10.816)/.655));
    this.hand=j>.5?-1:1;a.torchRig.rotation.z-=j*.387;
    this.pulse.z=.372*j;this.pulse.x=.143*j;break
   }
   case 'twist':if(!heavy)this.warp.x=(.428+.259*Math.sin(t*1.238))*q;break;
   case 'small':{
    const y=heavy?.209:.78;
    c.position.y-=q*y;
    a.torchRig.rotation.z-=q*.081;break
   }
   case 'elastic':{
    const aim=this.originalFov+(heavy?0:q*(12.8*Math.sin(t*1.363)-6.31));
    if(aim!==a.fov){a.fov=aim;aimScene(innerWidth,innerHeight)}break
   }
   case 'drown':{
    const u=heavy?0:smooth((t-1)/4.432)*(1-smooth((t-10.33)/3.408));
    const height=.061+u*2.389+.036*Math.sin(t*2.1);
    a.drowned.visible=true;a.puddle.level(height);
    const under=smooth((height-c.position.y+.15)*3.52);this.warp.y=under*.024;this.pulse.z=under;
    a.noon.intensity+=under*9;
    if(u>.618)beat('bubble',.682,V(-.33,1.68,a.pos.z),.926);break
   }
   case 'splinter':if(!heavy)this.warp.z=q;break;
   case 'echo':if(!heavy)this.warp.w=q*(.241+.11*Math.sin(t*.936));break;
   case 'tilt':if(!heavy)c.rotateZ(q*(.232*s+.047*Math.sin(t*2.269)));break;
   case 'fingers':{
    const arm=m.pier(tag,a.exitBay);eddy(arm,0);
    const v=smooth((a.leave.point.distanceTo(a.pos)-2.41)/.86);
    arm.root.position.set(.182,.91*w-1.62*(1-w),.654);arm.root.scale.setScalar(.83*v);
    arm.root.visible=v>.023;
    beat('rattle',1.653,a.leave.point,.7*v);break
   }
   case 'sentinels':{
    const banks=m.pier(tag).figs;
    banks.forEach(({field,mist},i)=>{
     const j=smooth(t-i*.264);
     field.position.y=-2.28*(1-j);
     mist.rotation.y=clamp(gaze(field,field.rotation.y)-field.rotation.y,-1.475,1.475);
     mist.rotation.z=.269*Math.sin(i*6.59+t*.654)
    });
    beat('step',2.911,banks[Math.floor(t*.34)%banks.length].field.position,.62);break
   }
   case 'confession':m.pier(tag).faces.forEach(({base,angle},k)=>{
    const look=clamp(gaze(base,angle)-angle,-.895,.895);
    base.rotation.y=damp(base.rotation.y,angle+w*look,2.96,dt);
    base.rotation.z=.072*Math.sin(t*(k%2?.77:.456)+k*1.51)
   });break;
   case 'hive':{
    const brood=m.pier(tag,a.archedBay);
    brood.root.position.set(0,1.926,.342);
    brood.eyes.forEach((eye,i)=>{eye.tick(t,i);eye.base.visible=t>i*.124;eye.base.rotation.z=.296*Math.sin(t+i)});
    beat('breath',4.528,brood.root.getWorldPosition(V()),.692);break
   }
   case 'lowRoof':{
    const roof=m.pier(tag);
    roof.root.position.y=3.664-smooth(t/3.251)*(1.29+.127*Math.sin(t*1.271));
    roof.root.rotation.x=.013*Math.sin(t*1.651);
    a.bulbs.forEach((o,i)=>{o.visible=this.levels[i]&&w<.74});
    beat('hinge',3.26,V(.129,roof.root.position.y,a.pos.z),.976);break
   }
  }
 }
}

;

// ---- haunt ----
// "Return to Sender": state is a checkpoint and clue flags only. No paths or file names saved.
const LETTERS=[
 {title:'退件',seek:'桌边的红蜡封',goal:'读一读没有邮票的信',clue:'老电视旁有你的名字。',name:'拆开旧信封',text:'哥，台风上岛的晚上，值班室来了两份撤离名单。\n你把写满名字的那份压在电话下面，带走了另一份。\n你说等车回来就接我们。'},
 {title:'分机',seek:'旋盘电话',goal:'接通被拔掉的分机',clue:'听一听哪面墙上的黑色电话在响。试试那间消失的客房。',name:'拿起听筒',text:'十四号房没有窗。我们用勺子敲暖气管，隔壁也跟着敲。\n凌晨两点十七分，走廊的大钟停了。听筒里传来了你叫我别出声的声音。'},
 {title:'停摆',seek:'落地钟',goal:'把钟拨回停摆的那一分钟',clue:'第二张信纸记下了时间。沿走廊找一找还在摇摆的钟。',name:'拨动钟针',text:'抽水泵是你亲手关的。后来他们找不到地下室的钥匙，也找不到值班人。\n我们三个拍过一张相片。把光熄掉，看看父亲给那只箱子写下的号码。'},
 {title:'底片',seek:'褪色合照',goal:'让合照显出原来的字迹',clue:'三个人的合照怕光。用 F 关掉手电筒。',name:'检查合照',text:'父亲把钥匙锁在档案箱里。号码是一、四、零。\n那天你带走的空白名单，后来成了官方的清点记录。长汐公馆，留守人数为零。'},
 {title:'底账',seek:'黄铜锁箱',goal:'打开转角处的档案箱',clue:'沿海窗那一翼寻找皮箱。合照上的数字就是密码。',name:'查看铜锁',text:'箱子里有十四封封好的信，和一笔安置费的收据。领款人那一栏，写着你的名字。\n收音机还能收到当晚的值班录音。调到八十七点九。'},
 {title:'落款',seek:'木壳收音机',goal:'找到当晚的最后一段录音',clue:'在海窗尽头的门边调收音机。频率写在第五张纸上。',name:'调节收音机',text:'你听见的第一个敲门声，是我。第二个，是其他人。第三个，是你在岸上模仿我们，录给搜救队的那卷空房间。\n哥，今天轮到你签收这封信了。\n\n　　陆汐　　一九八七年九月十七日'}
];
const FATES=[
 ['寄达','你把底账和回信一起塞进门缝。门外亮起一条细线，雨水漫上你的鞋。\n清晨，十四户人家的门口都多了一只湿漉漉的信封。署名一栏，是你的笔迹。\n\n值班室从此只剩一张空椅。'],
 ['原址退回','你烧掉了最后一页。火舌沿着纸边跑了一圈，没能烧断那一声敲门。\n公馆的门开了。接班的人和你长得一模一样。他把信交给你，让你再清点一次。'],
 ['第十五个人','你把自己的名字补进名单，打开广播，逐个读出被划掉的十四个名字。\n有人回答了最后一声“到”。阁楼的灯一盏盏亮起。\n\n天亮时，邮车在山脚停了十五次。']
];
class NightHouse extends MansionArchitecture{
 constructor(state){
  super();
  this.pos=V(0,0,8.83);this.heading=-.12;this.pitch=-.051;this.look=0;this.walk=0;this.jolt=0;this.lamp=true;this.autoWalk=null;
  this.step=0;this.prevBeat=0;this.hold=0;this.noiseAt=7;this.skitter=0;this.flick=0;this.triggers=new Set;this.timeouts=[];this.stopping=false;
  this.tasks=[];this.ghost=makeMourner(this);this.steps=[];this.dawn=false;this.darkroom=redRoom(this);this.cot=dropCloth(this);this.setupTargets();this.craft=houseAnimation(this);this.puddle=floodedHall(this);this.drama=houseCues(this);this.airborne=driftingDust(this);
  this.saveBits=Array.isArray(state?.extras)?[...new Set(state.extras.filter(k=>['13','14','desk'].includes(k)))]:[];
  this.seen=storage.get('fates',[]);
  this.lap=state?.lap||0;this.found=!!state?.found;this.casebook=new Investigation(this,state);this.wing=new TurningHouse(this,state);this.crossing=new NoLanding(this);this.power=new FieldLight(this,state?.supply);this.omen=new EchoHouse(this);this.season=strangeSeason(this);this.silver=lookingGlass(this);this.heirlooms=handedDown(this);this.colony=tenantsOf(this);this.startLap(false);
 }
 async warm(render){
   const group=[this.drowned,this.envelopes,this.footsteps,this.ghost.root,this.scratches,this.ghostText],restore=group.map(m=>m.visible);
   this.cam.position.set(0,1.625,8.2);this.cam.rotation.y=0;this.ghost.root.position.set(0,0,6.66);
   this.drama.force(true);group.forEach(m=>m.visible=true);await render('照亮走廊深处');
   this.cam.position.set(-.35,1.67,-6.76);this.cam.rotation.y=-PI/2;await render('接通值班室电源');
   this.drama.force(false);group.forEach((m,i)=>m.visible=restore[i]);this.ghost.root.position.set(0,0,0)
 }
 begins(){this.updateGoal();fx.play('lock',-.36,.75);this.setLamp(this.power.wanted,false)}
 setupTargets(){
  const spot=(id,parent,v,size,stand,label,action)=>{
   const f={id,rad:3.28,stand:V(stand[0],0,stand[1]),label:()=>label(),run:()=>{if(!this.passage)this.inspect(id,action)},type:'action'};
   const node=this.hitArea(parent,...v,...size,f);f.point=node.getWorldPosition(V());this.tasks.push(f);return f
  };
  this.setup=[
   spot('paper',this.deskBay,[.739,.937,.623],[.74,.35,.64],[.22,5.46],()=>this.lap?'检查信封':'拆开红蜡封'),
   spot('phone',this.phoneBay,[0,1.06,.465],[.98,.64,.72],[-.36,2.54],()=>this.lap===1?'拨分机号码':'拿起听筒'),
   spot('clock',this.clockBay,[0,1.47,.39],[.92,2.22,.56],[-.25,-3.51],()=>this.lap===2?'调整钟针':'检查落地钟'),
   spot('photo',this.portraitBay,[0,1.958,.125],[1.3,1.605,.26],[-.29,-.5],()=>'检查旧合照'),
   spot('trunk',this.safeBay,[0,.47,.58],[1.4,1,.993],[6.72,-6.77],()=>this.lap===4?'转动密码锁':'查看档案箱'),
   spot('radio',this.radioBay,[0,1.138,.483],[1.12,.922,.716],[9.81,-6.91],()=>this.lap===5?'调节电台':'收听广播')
  ];
  this.leave=spot('exit',this.exitBay,[0,1.32,.403],[1.66,2.774,.236],[10.12,-6.95],()=>this.found?this.lap===5?'在门下投递':'穿过走廊尽头的门':'转动门把手');
  spot('13',this.doorBay,[0,1.238,.354],[1.51,2.535,.22],[0,5.5],()=>'敲响十三号房');
  spot('14',this.secretBay,[0,1.238,.354],[1.51,2.535,.22],[6.72,-6.94],()=>'听十四号房的动静');
  spot('desk',this.startBay,[0,1.33,.384],[1.54,2.61,.24],[0,8.2],()=>'查看值班室的登记簿');
  spot('bench',this.benchBay,[0,.429,.431],[1.95,.71,.62],[3.55,-6.99],()=>'摸索长凳底部');
  spot('window',this.archedBay,[0,1.78,.24],[2.18,2.41,.38],[0,-6.73],()=>'看向海上');
  this.pin=this.glow(null,0xffcb77,0,1,0,.32,.32,.99);
  this.dot=this.ball(this.scene,this.basic(0xfdeab3),0,0,0,.022,.022,.022,10);
  this.dot.castShadow=false;this.streak=this.glow(null,0x96e5ec,0,1,0,1,.12,.75);
  this.footsteps=this.group();this.footsteps.visible=false;
  for(let j=0;j<24;j++){
   const g=this.group(this.footsteps,.19*Math.sin(j*.35)+.11*(j%2?1:-1),.098,6-j*.54,j%2?-.19:.14);
   this.ball(g,0x301a19,0,0,.029,.046,.003,.065);this.ball(g,0x301a19,0,0,-.096,.061,.004,.093);
  }
  this.batch(this.footsteps)
 }
 checkpoint(){if(this.casebook?.playing)storage.set('saved',{lap:this.lap,cycle:this.cycle,floorKey:this.wing.seed,found:this.found,extras:this.saveBits,dossier:this.casebook.pack(),supply:this.power.pack()})}
 get objective(){return this.found?this.leave:this.setup[this.lap]}
 updateGoal(){
  const v=LETTERS[this.lap],count=this.lap+Number(this.found);
  chapter('信件 '+formatNum(this.lap+1)+'　 /　'+v.title,this.found?this.lap===5?'决定这封信的去向':'走到尽头，推开出口':v.goal,this.found?this.wing.reversed?'走廊的另一头曾经是入口。':'面向海窗，向'+(this.wing.sign<0?'左':'右')+'转。':v.clue);
  put('collection',count+' / 6');this.letter.visible=!this.found&&this.lap===0;
  this.ghostText.visible=!this.lamp&&this.lap>=3;this.lid.rotation.x=this.lap>4||this.lap===4&&this.found?-1.14:0;
  this.pin.visible=this.dot.visible=true;
  let t=this.objective,offset=t.normal.clone().multiplyScalar(({paper:.086,photo:.164,phone:.264,clock:.21,exit:.119})[t.id]||.28);
  offset.y=t.id==='paper'?.082:t.id==='exit'?.22:.31;
  this.pin.position.copy(t.point).add(offset);this.dot.position.copy(this.pin.position);
  this.streak.position.copy(this.pin.position)
 }
 startLap(play){
  this.omen.reset();fx.field?.stopRecord();this.age=0;this.triggers.clear();this.walk=0;this.step=0;this.passage=null;this.noiseAt=6;this.timeouts=[];
  this.heading=-.142;this.pitch=-.075;this.pos.set(-.21,0,8.83);this.autoWalk=null;this.flick=0;this.follow=false;
  this.ghost.root.visible=false;this.visitor=null;this.exitDoor.rotation.y=0;this.exitPlane.visible=false;
  this.drowned.visible=this.lap>=2;this.scratches.visible=this.lap>=3;this.footsteps.visible=this.lap>=4;this.envelopes.visible=this.lap>=5;
  this.hands.children[0].rotation.z=this.lap>=3||this.lap===2&&this.found?-TAU*(2+17/60)/12:-PI*.5;
  this.hands.children[1].rotation.z=this.lap>=3||this.lap===2&&this.found?-TAU*17/60:-PI/6;
  this.wing.apply();this.power.enter();this.omen.deal();this.season.enter();this.silver.enter();this.heirlooms.enter();this.colony.enter();this.casebook.onEntry();this.updateGoal();this.skyBreak=0;this.whirl=0;this.drama.reset();
  if(play){this.fade=.74;fx.play('slam',-.5,.64);cue('门在背后合拢。地毯还是湿的。',3.7)}
 }
 status(){
  const z=this.pos.z,x=this.pos.x*this.wing.sign;
  const d=x>1.1?15.78+x:8.83-z;return this.wing.reversed?26.53-d:d
 }
 trigger(key,test,f){if(!test||this.triggers.has(key))return;this.triggers.add(key);f()}
 setLamp(value,noise=true){this.power.switch(value,noise)}
 later(sec,fn){this.timeouts.push([this.t+sec,fn])}
 command(k){
  if(this.passage){if(['act','hint','forward'].includes(k))this.crossing.moveToDoor();return}
  if(k==='board'&&this.casebook.playing)return this.casebook.board();
  if(k==='hint'){if(this.dawn)cue('公馆安静了下来。');else this.guide()}
  if(k==='act'&&!this.use())this.nearby();
  if(k==='journal')this.journal();
  if(k==='torch'&&this.casebook.deduct(.088))this.power.toggle();
  if(k==='forward')this.turnTo((this.pos.x*this.wing.sign>1?-this.wing.sign*PI/2:0)+(this.wing.reversed?PI:0),-.071)
 }
 guide(){
  const t=this.objective;
  this.wayTo(t.stand,t);cue('正在走向'+(this.found?'出口':LETTERS[this.lap].seek),2.8)
 }
 wayTo(end,focus=null){
  const way=this.wing.route(this.pos,end);
  this.autoWalk=way.length?{way,focus}:null;this.turnAim=null
 }
 turnTo(yaw,pitch){this.turnAim={yaw,pitch}}
 turn(dx,dy){if(this.passage){this.crossing.turn(dx,dy);return}this.turnAim=null;this.autoWalk=null;this.heading+=dx*this.omen.hand;this.pitch=clamp(this.pitch+dy,-1.29,1.27)}
 nearby(){
  const here=this.cam.position,items=[this.objective,...this.tasks].filter(x=>!x.disabled?.()&&here.distanceTo(x.point)<2.6&&this.wing.sight(x.point));
  if(items.length)this.use(items.sort((a,b)=>a===this.objective?-1:b===this.objective?1:a.point.distanceTo(here)-b.point.distanceTo(here))[0]);
  else cue('只有雨声。')
 }
 click(x,y){
  if(this.passage){this.crossing.moveToDoor();return}
  const r=this.ray(x,y);if(r)return this.use(r.h);
  const path=this.beam.ray,d=-this.cam.position.y/path.direction.y;
  if(d>0&&d<24){const p=path.at(d,V());p.y=0;
   if(this.wing.fits(p)||this.darkroom.unlatched&&Math.abs(p.x-this.darkroom.entry.x)<.97&&p.z>=-12&&p.z<-8.42){this.wayTo(p);return}}
  const obj=this.tasks.filter(o=>!o.disabled?.()).map(v=>[v.point.clone().project(this.cam),v]).filter(([p])=>p.z<1&&p.z>-1&&Math.hypot(p.x-x,p.y-y)<.19).sort(([u],[v])=>Math.hypot(u.x-x,u.y-y)-Math.hypot(v.x-x,v.y-y))[0];
  if(obj){this.wayTo(obj[1].stand,obj[1]);return}
 }
 bound(v,old){return this.wing.bound(v,old)}
 move(dt){
  if(this.passage)return;
  const side=(has('KeyD')-has('KeyA')+stick.x)*this.omen.hand,fw=has('KeyW')-has('KeyS')-stick.y;
  let dir=V(),speed=has('ShiftLeft')||has('ShiftRight')?3.82:2.24;
  if(fw||side){this.autoWalk=null;this.turnAim=null;dir.set(side,0,-fw).applyAxisAngle(up,this.heading);if(dir.length()>1)dir.normalize()}
  if(this.autoWalk){
   const a=this.autoWalk,p=a.way[0];dir.subVectors(p,this.pos);
   if(dir.length()<.129){this.pos.copy(p);a.way.shift();dir.set(0,0,0);if(!a.way.length){
    if(a.focus){const d=a.focus.point.clone().sub(this.cam.position);this.turnTo(Math.atan2(-d.x,-d.z),Math.atan2(d.y,Math.hypot(d.x,d.z)))}
    this.autoWalk=null
   }}
   else {dir.normalize();speed=2.72;this.turnTo(Math.atan2(-dir.x,-dir.z),-.097)}
  }
  if(this.turnAim){
   const q=this.turnAim,ang=mod(q.yaw-this.heading+PI,TAU)-PI;this.heading+=ang*(1-Math.exp(-dt*6));
   this.pitch=damp(this.pitch,q.pitch,6,dt);if(Math.abs(ang)+Math.abs(q.pitch-this.pitch)<.008)this.turnAim=null
  }
  const b=this.pos.clone();this.pos.addScaledVector(dir,speed*dt);this.bound(this.pos,b);
  const step=this.pos.distanceTo(b);if(!this.casebook.movement(step,speed>3))return;this.walk+=step*5.32;this.step+=step;
  this.look=damp(this.look,step>.002?1:0,10,dt);
  if(this.step>.63){this.omen.onStep();this.step=0;fx.play('step',Math.sin(this.walk)*.37,.72);if(this.puddle.wet(this.pos.x,this.pos.z)){this.puddle.emit(this.pos.x+Math.sign(Math.sin(this.walk))*.1,this.pos.z);fx.play('wade',-.35,.6)}}
 }
 pocket(f,after=null){
  const n=this.lap+Number(this.found);if(!n){showPanel({id:'journal',cap:'信件　/　00　·　06',title:'空信袋',html:'<p>老电视柜上有一封信。纸虽然湿透，封口处的蜡印还是温的。</p>',buttons:[['带路',()=>this.guide()],['收起',null,'primary']]});return}
  const page=f===undefined?n-1:clamp(f,0,n-1);
  if(fx.field?.story&&fx.field.story.page!==page)fx.field.stopRecord();
  const soundLog=page===1||page===5?'<div class="tape"><button id="replayTrace" class="outline">'+ico('sound')+(page===5?'重听广播':'重听敲击')+'</button><span id="traceVoice" aria-live="polite"></span></div>':'';
  const frag=Array.from({length:6},(_,j)=>'<button class="'+(j===page?'on':'')+'" data-frag="'+j+'" '+(j>=n?'disabled':'')+'>'+formatNum(j+1)+'</button>').join('');
  showPanel({id:'journal',title:'致陆闻 · '+LETTERS[page].title,cap:'信件　/　'+formatNum(n)+'　·　06',html:'<div class="frags">'+frag+'</div><div class="paper">'+LETTERS[page].text+'<span class="seal">长汐邮局</span></div>'+soundLog+'<p class="tip">旁证 '+this.saveBits.length+' / 3　'+['值班簿','十三号房','十四号房'].map((x,i)=>this.saveBits.includes(['desk','13','14'][i])?'✓ '+x:'○ '+x).join('　')+'</p>',buttons:[...(n===6?[['拼合全文',()=>{after?.();this.completeLetter()}]]:[]),['收好信纸',after||null,'primary']],back:after});
  if($('replayTrace'))$('replayTrace').onclick=()=>{fx.resume();fx.field?.record(page)};
  for(const b of panel().querySelectorAll('[data-frag]'))b.onclick=()=>{fx.play('page');this.pocket(+b.dataset.frag,after)}
 }
 journal(){this.pocket()}
 completeLetter(){
  showPanel({id:'letter',title:'没有地址的家书',cap:'六张残页　/　已拼合',wide:true,html:'<div class="paper">'+LETTERS.map(x=>x.text).join('\n\n')+'</div>',buttons:[['合上',null,'primary']]});
 }
 finish(){
  const got=this.saveBits.length===3;
  const choices=['寄出信和底账','焚毁最后一页','向全岛广播名单'];
  showPanel({id:'decision',title:'门外有人来取信了',cap:'长汐公馆　/　签收',html:'<p>左手是信封，右手是煤油灯。收音机的指针停在了那一夜。</p>'+choices.map((t,i)=>'<button class="outline long" data-result="'+i+'" '+(i===2&&!got?'disabled':'')+'>'+t+(i===2&&!got?' · 尚缺旁证':ico('arrow'))+'</button>').join('')+'<p class="tip">值班室、十三号房与十四号房，各有一份旁证。你已找到 '+this.saveBits.length+' 份。</p>',buttons:[['再想想'],['再走一圈',()=>this.pass()],['重读信件',()=>this.completeLetter(),'primary']]});
  panel().querySelectorAll('[data-result]').forEach(b=>b.onclick=()=>{dismiss();this.pass(+b.dataset.result)})
 }
 ending(id){
  if(!this.seen.includes(id))this.seen.push(id);storage.set('fates',this.seen);storage.set('saved',null);
  this.passage=null;this.exitDoor.rotation.y=1.65;this.dawn=true;this.casebook.view(false);
  $('shutter').style.opacity='.48';
  showPanel({id:'ending',wide:true,title:FATES[id][0],cap:'回信公馆　/　结局 '+formatNum(id+1)+'　·　已发现 '+this.seen.length+'/3',fixed:true,html:this.casebook.result()+'<div class="paper">'+FATES[id][1]+'</div><p>你可以回到门前补找旁证，或留下来安静看一场电影。</p>',buttons:[['返回选场',goHome],['留在公馆',()=>{this.fade=0;this.dawn=true;this.setLamp(false,false);$('shutter').style.opacity=0;chapter('长汐公馆　/　放映时间','自由观影','点击电视与画框，或按 T 观看。');this.pin.visible=this.dot.visible=this.streak.visible=false;this.ghost.root.visible=false;this.visitor=null;this.timeouts=[];this.wing.atMovie();this.exitDoor.rotation.y=0;this.exitPlane.visible=false;this.seenEnd=true}],['回到门前',()=>{this.pos.copy(this.leave.stand);this.fade=.7;this.dawn=false;this.casebook.view(true);this.exitDoor.rotation.y=0;this.exitPlane.visible=false;this.checkpoint();this.updateGoal()},'primary']]})
 }
 pass(ending=null){this.crossing.start(ending)}
 take(){
  const lap=this.lap;if(this.found||this.passage)return;
  this.found=true;fx.play('page');this.checkpoint();this.updateGoal();this.autoWalk=null;
  const after=()=>{
   this.later(.16+Math.min(18,fx.field?.remaining||0),()=>{
    if(this.cycle<3){fx.at(this.cycle===1?'knock':'ring',this.cycle===1?this.leave.point:this.setup[1].point,.53);return}
    if(lap===3)this.setLamp(true,false);
    if(this.wing.plan.g()<.42){this.scare(['pass','loom','lunge','ceiling'][Math.floor(this.wing.plan.g()*4)],.79);return}
    if(lap===0){fx.play('knock',-.9);this.scare('pass',.45)}
    if(lap===1){fx.play('ring',-.55);this.scare('lunge',.86)}
    if(lap===2){fx.play('signal',0,.6);this.scare('loom',.71)}
    if(lap===3){fx.play('crack',.15,.6);this.scare('lunge',.93);this.setLamp(true,false)}
    if(lap===4){this.scare('pass',.95);fx.play('slam',-.8,.78)}
    if(lap===5)this.scare('lunge',1)
   })
  };
  this.pocket(lap,after);if(lap===1||lap===5)fx.field?.record(lap)
 }
 read(title,line){showPanel({title,cap:'长汐公馆　/　现场记录',id:'inspect',html:'<p>'+line+'</p>',buttons:[['放下',null,'primary']]})}
 note(k,title,line){
  const add=['desk','13','14'].includes(k)&&!this.saveBits.includes(k);
  if(add){this.saveBits.push(k);if(!this.dawn)this.checkpoint();line+='<br><br>已记下旁证　'+this.saveBits.length+' / 3'}
  this.read(title,line)
 }
 puzzle(type,title,line,opts,idx){
  showPanel({id:type,cap:'回信公馆　/　'+LETTERS[this.lap].title,title,html:'<p>'+line+'</p>'+opts.map((s,i)=>'<button data-answer="'+i+'" class="outline long">'+s+ico('arrow')+'</button>').join('')+'<p id="response" role="status" class="tip"></p>',buttons:[['返回'],['查阅信件',()=>this.pocket()]]});
  if(type==='phone'&&this.casebook.seen.has('number'))this.casebook.extra('总机拨号',()=>this.casebook.dial());
  panel().querySelectorAll('[data-answer]').forEach(b=>b.onclick=()=>{
   if(!this.casebook.deduct(.37))return;
   if(type==='clock'){const v=[[3,5],[2,17],[2,27]][+b.dataset.answer];this.hands.children[0].rotation.z=-TAU*(v[0]+v[1]/60)/12;this.hands.children[1].rotation.z=-TAU*v[1]/60}
   if(+b.dataset.answer===idx){dismiss(false);fx.play(type==='phone'?'dial':'signal');this.take()}
   else{fx.play(type==='radio'?'hiss':'lock');put('response',({phone:'只有空房间的回音。有人从走廊尽头喊着「十四」。',clock:'钟摆卡住了。听筒里的纸条上写着另一个时间。',radio:'只有沙沙声，看看档案箱里的信。'})[type])}
  })
 }
 inspect(id){
  this.autoWalk=null;this.turnAim=null;
  if(this.dawn&&id!=='exit')return;
  if(!this.casebook.deduct(id==='exit'?.92:.62))return;
  if(id==='exit'){
   if(this.dawn)return goHome();
   return this.found&&this.lap===5?this.finish():this.pass()
  }
  if(id==='13'||id==='14'){
   fx.at('knock',this.tasks.find(o=>o.id===id).point,.9,{radius:4});this.trigger('door'+id,this.cycle>=3,()=>this.later(.53,()=>this.scare(id==='14'?'lunge':'pass',.67)));
   if(id==='13')return this.note(id,'十三号房 · 门背','门牌下压着一张车票背面。「陆闻，你走之前，把十四号房的门从外面锁上了。」')
   if(this.lap>0&&!this.darkroom.unlatched&&this.saveBits.includes('14'))this.darkroom.open(true);
   this.note(id,'十四号房 · 暖气管','很长的一阵敲击。门下推出一张小纸片。「这里没有电话线。你接到过谁的电话？」');
   if(this.darkroom.unlatched)this.casebook.extra('暗房门开着',()=>this.darkroom.enter());
   return
  }
  if(id==='desk'){fx.play('lock');return this.note(id,'值班室 · 抄送联','撤离登记簿被夹在门里。收容十四人。经办人陆闻。原件的签名被黑墨水重重涂掉了。')}
  if(id==='bench'){fx.play('page');this.read('木长凳','长凳背面刻着一串字。「十四个人睡在公馆，只有一个人上了车。你把灯关掉，就能看见他。」');return this.casebook.extra('听暖气管',()=>this.casebook.codes())}
  if(id==='window'){this.skyBreak=1;fx.play('thunder');if(this.cycle>=3)this.later(.16,()=>this.scare('loom',.78));this.read('窗外的岛','窗玻璃上有几道很深的划痕。海平面比上次来的时候高了。灯塔一个人也没有。');return this.casebook.extra('查看彩色玻璃',()=>this.casebook.glass())}
  const index=this.setup.findIndex(o=>o.id===id);
  if(id==='phone'&&this.casebook.seen.has('number')&&!(index===this.lap&&!this.found))return this.casebook.dial();
  if(id==='photo'&&!(index===this.lap&&!this.found)&&!this.casebook.saved.includes('portrait'))return this.casebook.tiles();
  if(index!==this.lap||this.found){
   if(id==='photo'&&this.lap>=3&&!this.lamp){this.read('相片背面','一 · 四 · 零。三个数字烧穿了相纸。');return}
   if(id==='phone')fx.at('breath',this.setup[1].point,.9);
   if(id==='radio')fx.play('hiss');
   if(index<this.lap||index===this.lap&&this.found){
    if(index===1||index===5)fx.field?.record(index);
    return this.pocket(index)
   }
   return this.read(LETTERS[index].seek,['空荡荡的柜面。','线路断了。没有拨号音。','钟指着三点零五。秒针正向后走。','照片里有三个人。一个人的眼睛被墨水涂掉了。','一只生锈的三位数密码锁。','旋钮拧不动。机身里好像有什么在抓挠。'][index])
  }
  if(!index)return this.take();
  if(index===1){fx.play('dial');return this.puzzle('phone','拨一个房间号','听筒里传来一阵敲管子的声音。值班记录里少了哪一间房？',['分机  12','分机  13','分机  14'],2)}
  if(index===2)return this.puzzle('clock','停在第几分钟？','长针下压着半张信纸，拨到正确的时刻，它才会松开。',['03 : 05','02 : 17','02 : 27'],1);
  if(index===3){if(this.lamp){cue('光太刺眼，字迹被反光盖住了。',4);return}return this.take()}
  if(index===4){
   showPanel({id:'lock',title:'档案箱 · 铜锁',cap:'密封于一九八七年',html:'<p>转动三枚生锈的号码轮。第四页有一串褪色的数字。</p><div class="keyline"><input class="codeInput" inputmode="numeric" autocomplete="off" maxlength="3" placeholder="000" aria-label="三位数密码"><button class="outline" id="unlock">拨开锁扣</button></div><p class="tip" id="response" role="status"></p>',buttons:[['返回'],['查阅信件',()=>this.pocket()]]});
   const el=panel().querySelector('input');el.focus();el.oninput=()=>el.value=el.value.replace(/\D/g,'');el.onkeydown=e=>{if(e.key==='Enter')$('unlock').click()};
   $('unlock').onclick=()=>{if(!this.casebook.deduct(.41))return;fx.play('lock');if(el.value==='140'){dismiss();this.take()}else{el.select();put('response','锁没有开。再读一遍合照里的信。')}};return
  }
  this.puzzle('radio','寻找值班频率','转动木壳收音机的调谐轮。',['FM　81.7','FM　87.9','FM　99.1'],1)
 }
 settingsChanged(){if(pref.scare===0){this.ghost.root.visible=false;this.visitor=null;this.flick=this.jolt=0;$('flash').style.opacity=0}}
 scare(kind,strength=1){
  if(!pref.scare||this.passage||this.dawn)return;
  if(this.visitor&&kind!=='lunge'&&kind!=='ceiling')return;
  if(pref.scare===1){kind='pass';strength*=.46}
  const axis=V(-Math.sin(this.heading),0,-Math.cos(this.heading)),side=V(-axis.z,0,axis.x);
  let start=this.pos.clone(),sign=this.rand()<.5?1:-1;
  if(kind!=='lunge'&&(this.bound(start.clone().addScaledVector(axis,3)).distanceTo(start)<2.3)){
   const s=this.wing.sign,u=this.pos.x*s;
   start=this.pos.clone();axis.set(u>2?s:0,0,u>2?0:-1);
   if(u>6.8||this.pos.z<-4.9&&u<=2)axis.negate();
   side.set(-axis.z,0,axis.x);
  }
  this.visitor={kind,start,axis,side,sign,begin:this.t,life:kind==='pass'?1.19:kind==='lunge'?1.04:2.49,strength};
  this.flick=kind==='pass'?.39:.8;
  if(kind==='lunge'||kind==='ceiling'){this.jolt=strength;fx.play('scare',0,.86*strength)}
  else fx.play(kind==='loom'?'breath':'whisper',kind==='pass'?-sign*.77:0,strength)
 }
 apparition(dt=.016){
  const v=this.visitor;if(!v)return;
  const {kind,axis,side}=v,u=(this.t-v.begin)/v.life,g=this.ghost,r=g.root;
  if(u>=1||this.passage||this.dawn){this.visitor=null;r.visible=false;return}
  r.visible=true;
  const rush=kind==='lunge',long=kind==='loom';r.rotation.x=r.rotation.z=0;
  let scale=long?1.36:1;
  if(kind==='ceiling'){
   const q=smooth((u-.08)/.59),d=4.25-3.39*q;
   r.position.copy(v.start).addScaledVector(axis,d).addScaledVector(side,-.36+.42*q);r.position.y=3.57+.23*Math.cos(u*TAU);
   r.rotation.y=Math.atan2(-axis.x,-axis.z);r.rotation.z=PI;
   scale=.976*(1-smooth((u-.81)/.19));if(u>.47&&u<.68)this.flick=0
  }else if(rush){
   const q=smooth(u/.43),d=3.5-2.866*q+smooth((u-.71)/.29)*1.97;
   const forward=faceForward.clone().applyQuaternion(this.cam.quaternion);
   r.position.copy(this.cam.position).addScaledVector(forward,d);r.position.y-=1.3;r.position.addScaledVector(axis,-.091);
   r.rotation.y=Math.atan2(-forward.x,-forward.z);if(u>.26&&u<.66)this.flick=0
  }else{
   r.position.copy(v.start).addScaledVector(axis,long?3.3-u*1.6:3.8).addScaledVector(side,long?Math.sin(u*3.42)*.28:(u-.5)*4.76*v.sign);
   r.rotation.y=Math.atan2(-axis.x,-axis.z)+(long?0:v.sign*.67);
   scale*=Math.max(.04,1-smooth((u-.84)/.16));
  }
  g.detail(this.t,u,rush,dt);r.scale.setScalar(scale);
 }
 storyEvents(){
  if(this.dawn||this.passage)return;
  const l=this.lap,p=this.status(),t=this.t;
  this.wing.events(p);
  if(this.cycle<=2&&t>=this.noiseAt){this.noiseAt=t+rand(9,15);fx.at('drip',this.setup[2].point,.6,{radius:4.8})}
  if(l===1&&!this.found&&this.age>1.2&&mod(this.age,5.2)<.126)this.trigger('ring'+Math.floor(this.age/5.2),true,()=>fx.play('ring',-.75,.57));
  if(!fx.field?.telling&&t>this.noiseAt){
   this.noiseAt=t+rand(7,14);
   const q=this.rand();
   if(q<.3){this.skyBreak=1;fx.play('thunder',.63,.45)}
   else if(q<.52){
    const p=this.pos.clone().add(V(.36,.1,2.11).applyAxisAngle(V(0,1,0),this.heading));
    for(let i=0;i<3;i++)this.later(.47*i,()=>fx.at('step',p.clone().lerp(this.pos,.21*i),.75))
   }else if(q<.79)fx.at('whisper',this.setup[1].point,.92,{radius:6});
   else fx.play('knock',rand(-1,1),.49);
   if(pref.caption)cue(q<.3?'〔 远雷滚过海面 〕':q<.52?'〔 另一双鞋踩上了地毯 〕':q<.79?'〔 听筒里的气声 〕':'〔 木门后有人在敲 〕',2.2)
  }
 }
 close(){this.silver?.dispose();this.shadeField?.cloud.dispose();this.casebook.close();$('reticle').style.visibility=$('prompt').style.visibility='';this.puddle.dispose();this.craft.dispose();super.close()}
 tick(dt){
  this.fade=Math.max(0,(this.fade||0)-dt*1.16);
  if(this.passage)this.crossing.update(dt);else this.move(dt);
  this.wing.annex.tick(dt,this.t);
  const t=this.t,l=this.lap;if(this.casebook.finished&&!this.dawn)return;
  for(const entry of this.timeouts.slice())if(t>=entry[0]){this.timeouts.splice(this.timeouts.indexOf(entry),1);entry[1]()}
  const wobble=pref.comfort?0:1;
  this.jolt=Math.max(0,this.jolt-dt*1.36);this.flick=Math.max(0,this.flick-dt);this.skyBreak=Math.max(0,this.skyBreak-dt*1.5);
  const sway=Math.sin(this.walk)*this.look*wobble;
  this.cam.position.set(this.pos.x,1.613+.032*sway+.006*Math.sin(t*1.23),this.pos.z);
  this.cam.rotation.set(this.pitch+.031*this.jolt*Math.sin(t*61)*wobble,this.heading,.009*sway+.034*this.jolt*Math.sin(31*t)*wobble,'YXZ');
  const h=this.cam.aspect;this.torchRig.position.set(Math.min(.218,h*.176)+.006*sway,-.213+.005*Math.sin(t*1.69)-.009*sway,-.248);
  this.torchRig.rotation.z=.018*Math.sin(t*2)+.044*sway;
  this.torch.target.position.set(-.09+.083*sway,.016+.024*Math.cos(t*1.76),-5);
  this.puddle.tick();this.craft.update(this,dt);this.storyEvents();this.drama.update();this.apparition(dt);
   const startled=['lunge','ceiling'].includes(this.visitor?.kind)&&!this.passage;
   $('reticle').style.visibility=$('prompt').style.visibility=startled||this.passage?'hidden':'';
  const shadow=this.flick>0&&!pref.comfort&&pref.scare?smooth(Math.cos(this.flick*12.8)*1.2+.27)*.87:0;
  const blackout=(l===3?.57:1)*(1-shadow)*(1-.924*this.beaconBeforeDark);
  this.beacon.intensity=(this.dawn?10.8:4.96-l*.57)*(1+prngLight(t))*blackout;
  this.wallLamp.intensity=(this.dawn?6:3.8+.72*Math.sin(t*2.4))*(1-shadow*.8);
  this.power.step(t,dt,shadow);
  this.lightDust.visible=this.dustRay.visible=this.lamp;
  this.lightDust.rotation.z=t*.1;this.lightDust.position.y=.1*Math.sin(t*.27);
  this.noon.intensity=(this.dawn?36:11.8)+Math.max(this.skyBreak,this.garden.shock)*(pref.comfort?5:24);
  this.p.hot.emissiveIntensity=2.25*(1-.96*shadow)*(1-.936*this.beaconBeforeDark);
  this.portraitPaper.emissiveIntensity=this.ghostText.visible?.544:.217;
  this.pin.material.opacity=.57+.31*Math.sin(t*3.12);
  this.streak.material.opacity=.35+.22*Math.sin(t*3.12);
  this.phone.rotation.x=l===1&&!this.found?.1*Math.sin(t*23)*Math.max(0,Math.cos(t*1.21)):0;
  this.pendulum.rotation.z=l>=3||l===2&&this.found?.147:.146*Math.sin(t*2.6);
  for(let i=0;i<this.bulbs.length;i++){
   const bulb=this.bulbs[i],lamp=bulb.userData;
   lamp.lens.emissiveIntensity=lamp.unlit?0:this.p.hot.emissiveIntensity*(1+.074*Math.sin(t*3.687+2*i));
   lamp.bloom.material.opacity=lamp.unlit?0:.517*(1-shadow)*(1-.87*this.beaconBeforeDark);
   this.bulbs[i].rotation.z=Math.sin(t*1.93+i*1.34)*(.014+l*.009+this.jolt*.17);
   const b=this.bobs[i];b.rotation.y=.16*Math.sin(t*.11+i*5.5);b.position.y=1.71+.18*Math.sin(i+t*.36)
  }
  this.rainTex.offset.y=t*.166;
  $('flash').style.opacity=pref.comfort?0:this.skyBreak*.144;
  $('shutter').style.opacity=dialog==='ending'?.48:this.fade;
  if(this.t-this.prevBeat>.14){
   this.prevBeat=t;fx.bed('wind','noise',226+63*Math.sin(t*.27),.057);fx.bed('wire','sine',48+.63*Math.sin(t),.014);
   fx.bed('rain','noise',1794,.006+.011*clamp(1-Math.abs(this.pos.z+6.6)/7),1,0);
   if(t>=this.hold){this.hold=t+1;
    const vol=.48*clamp(1-this.pos.distanceTo(this.setup[2].stand)/7);if(vol>.06&&l<3)fx.play('clock',-.63,vol);
    if(l>2&&!this.dawn)fx.play('pulse',0,.31)}
  }
  this.casebook.update(dt);this.omen.update(dt);this.season.tick(dt);this.silver.step(dt);this.heirlooms.step(dt);this.colony.advance(dt);this.shadeField.time.value=t;
  this.scene.updateMatrixWorld();
  if(!this.passage&&t-this.stat>.083){
   this.stat=t;
   const r=this.ray();
   const near=this.objective,ad=near.point.distanceTo(this.cam.position),v=near.point.clone().project(this.cam);
   this.target=r?.h?.type==='supply'?r.h:!this.darkroom.isIn(this.pos)&&this.wing.sight(near.point)&&ad<2.8&&v.z<1&&v.z>0&&Math.abs(v.x)<.64&&Math.abs(v.y)<.82&&!this.dawn?near:r?.h;
   actionHint(this.target?this.target.label():'',!!this.target)
  }
 }
}

function agedIvory(){
 const map=paint(512,384,(g,w,h)=>{
  const r=rng(402);
  gradient(g,w,h,['#625751','#a7a192','#b6b4a0','#969381','#978378','#514031']);
  for(let j=0;j<600;j++){
   const x=r()*w,y=r()*h,b=2+r()*33,c=g.createRadialGradient(x,y,0,x,y,b);
   c.addColorStop(0,j%3?'#5c3b2c2d':'#d0dad533');c.addColorStop(1,'#35252100');
   g.fillStyle=c;g.fillRect(x-b,y-b,b*2,b*2)
  }
  for(let j=0;j<86;j++){
   let x=r()*w,y=r()*h,dx=r()*5-2.5,dy=r()*8-4;
   g.strokeStyle=j%3?'#39272496':'#5c4543b3';g.lineWidth=r()*1.04+.31;g.beginPath();g.moveTo(x,y);
   for(let n=0;n<22;n++){x+=dx+r()*5-2.5;y+=dy+r()*4-2;g.lineTo(x,y);if(r()<.11){g.lineTo(x+7*r(),y+6*r());g.moveTo(x,y)}}
   g.stroke()
  }
  grain(g,w,h,33,547)
 });
 return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.00096,roughness:.79,metalness:.02})
}

;

// ---- junctions ----
// Each switch has two permanently built rails. The odometer is measured on
// the rail, while cues use chainage on the centre line so all routes rejoin.
const SWITCHES=[
 [55,177,14.1,7.5,'雾灯栈桥','逐浪坡'],
 [478,598,15.7,-7.6,'鲸骨花园','回声矿脉'],
 [899,1004,13.59,8.71,'云顶航标','风眼回廊'],
 [1316,1495,18,-9.45,'沉钟外港','风暴灯阵'],
 [1627,1773,18.4,10.7,'引雷浮桥','上弦灯廊'],
 [2133,2297,16,10.8,'落水井','白沫水道'],
 [2653,2816,19,-13.4,'寒泉礁','黑烟海床'],
 [3368,3519,16.5,12.1,'鳍骨峡','溯光井'],
 [4007,4154,15.4,-7.9,'沉星岛','风铎长桥']
];
function switchLeg(line,start,end,side,width,rise){
 const n=Math.ceil((end-start)*3.92),p=[],stations=[],q=[],meter=[0],s=end-start;
 for(let i=0;i<=n;i++){
  const u=i/n,h=line.center(start+u*s);
  const push=new T.Vector3(h.r.x,0,h.r.z).normalize();
  // C2 easing at the frogs, including the downward displacement.
  const ψ=Math.sin(PI*u)**2.62;
  const lateral=width*side*ψ*(1+.087*Math.sin(u*TAU));
  const y= -side*rise*ψ+2.41*side*Math.sin(u*TAU)*ψ;
  const v=h.p.clone().addScaledVector(push,lateral);
  v.y+=y;stations.push(v);p.push(h);
  if(i>0)meter.push(meter.at(-1)+stations[i].distanceTo(stations[i-1]))
 }
 const diff=i=>stations[Math.min(n,i+1)].clone().sub(stations[Math.max(0,i-1)]).normalize();
 for(let i=0;i<=n;i++){
  const orig=p[i],f=diff(i),r=V().crossVectors(f,up).normalize();
  const a=clamp(i-14,0,n),b=clamp(i+14,0,n),curve=diff(b).sub(diff(a)).dot(r);
  const v=smooth(Math.min(i,n-i)/(n*.163)),angle=mix(orig.roll,.71*Math.atan(1.985*curve),v);
  const bank=r.applyAxisAngle(f,angle),u=V().crossVectors(bank,f).normalize();
  const attitude=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(bank,u,f.clone().negate()));
  q.push(i===0||i===n?orig.q.clone():attitude)
 }
 const sample=x=>{
  const u=clamp((x-start)/s)*n,j=Math.min(n-1,Math.floor(u));return [j,u-j]
 };
 const at=x=>{
  const [i,t]=sample(x),pt=stations[i].clone().lerp(stations[i+1],t),face=q[i].clone().slerp(q[i+1],t);
  const f=V(0,0,-1).applyQuaternion(face),r=V(1,0,0).applyQuaternion(face),u=V(0,1,0).applyQuaternion(face);
  return {p:pt,f,r,u,q:face,roll:Math.asin(clamp(-r.y,-1,1))}
 };
 const stationToM=x=>{const [i,t]=sample(x);return mix(meter[i],meter[i+1],t)};
 const mToStation=m=>{
  let lo=0,hi=n;
  while(lo+1<hi){let i=(lo+hi)>>1;if(meter[i]<=m)lo=i;else hi=i}
  return start+s*(lo+(m-meter[lo])/(meter[hi]-meter[lo]))/n
 };
 return {at,stationToM,mToStation,side,length:meter[n]}
}
function cutRails(line){
 const ranges=[];let last=0;
 const append=(from,to,leg=null)=>{
  const n=Math.ceil((to-from)/138);
  for(let i=0;i<n;i++)ranges.push({from:mix(from,to,i/n),to:mix(from,to,(i+1)/n),leg})
 };
 line.pointsOfChoice=SWITCHES.map(([from,to,width,rise,left,right],id)=>{
  const a=switchLeg(line,from,to,-1,width,rise),b=switchLeg(line,from,to,1,width,rise);
  append(last,from);append(from,to,a);append(from,to,b);last=to;
  return {id,from,to,legs:[a,b],names:[left,right],side:0,choice:null,signals:[]}
 });
 append(last,line.total);return ranges
}
function ironSwitch(a,line,point){
 const {from,legs}=point;
 const brass=a.kit.mat('routeFixture',0x977448,.53,.45),iron=a.solid(0x26383f,.53,.47);
 const edge=['#9ceacb','#fac98e'],cover=a.group();
 for(let side=0;side<2;side++){
  const option=legs[side],sign=option.side;
  const lamp=new T.MeshBasicMaterial({color:edge[side]});
  const post=a.group(cover);line.place(post,from-1,sign*2.68,-.078);
  a.box(post,iron,.111,3.11,.125,0,1.45,-.06,.02);
  a.box(post,brass,1.77,.666,.095,0,2.7,-.02,.044);
  a.box(post,iron,1.71,.6,.061,0,2.7,.028,.026);
  a.label(post,0,2.72,.07,1.633,.441,point.names[side],edge[side],'#0b1d20','"Microsoft YaHei",sans-serif',.672);
  for(let j=0;j<4;j++)a.box(post,lamp,.041,.087,.042,(j-1.5)*.12,2.27,0);
  a.cyl(post,brass,.226,.163,.087,0,3.08,0,18);
  a.ball(post,lamp,0,3.298,0,.131,.214,.131,14);
  const hint=a.glow(post,edge[side],0,3.27,0,1.97,2.11,.71);
  point.signals.push({lamp,hint,sign});
  const count=Math.round(option.length/8);
  for(let i=1;i<count;i++){
   const frame=option.at(option.mToStation(i*option.length/count)),tile=a.group(cover);
   tile.position.copy(frame.p);tile.quaternion.copy(frame.q);
   for(const dir of [-1,1])a.box(tile,lamp,.06,.041,.73,dir*.768,.036,0);
   // A different physical landmark on each alternative.
   if(i%3===2&&i/count>.238&&i/count<.762){
    const portal=a.group(tile,0,.12,0);
    if((point.id+side)%2===0){
     const bearing=a.group(portal,0,2.06,0,(i%4-1)*.017);
     const ring=a.ring(bearing,brass,0,0,0,4.49,.178,52);ring.rotation.z=.14*i;
     a.ring(bearing,lamp,0,0,.138,4.41,.05,52);
     for(let l=0;l<10;l++){
      const rivet=a.group(bearing);rivet.rotation.z=TAU*l/10;
      a.box(rivet,iron,.43,.29,.434,0,4.53,0,.035);
      a.box(rivet,lamp,.221,.073,.463,0,4.53,0)
     }
    }else{
     for(let dir of [-1,1]){
      const wall=a.group(portal,dir*3.96,-.74,0);
      a.rod(wall,iron,[-2.967*dir,.54,0],[.044,.5,0],.13);
      a.rod(wall,brass,[0,-1.02,0],[0,4.71,0],.14);
      a.cyl(wall,lamp,.115,.192,2.412,0,4.12,0,9);
      a.cyl(wall,brass,.022,.301,1.08,0,5.861,0,7);
      for(let j of [1,3,4.81])a.cyl(wall,iron,.332,.326,.13,0,j,0,10)
     }
    }
   }
  }
 }
 a.batch(cover);return cover
}

;

// ---- distant ----
// Submit only the visible rock instances. The far mesh shares the original
// vertices, normals and UVs with a stride of two. A narrow transition band
// keeps the surface from switching repeatedly on a bend.
function indexCoast(l,rocks,n,rows){
 const geo=rocks.geometry,low=geo.clone(),index=[];
 for(let y=0;y<rows;y+=2)for(let x=0;x<n;x+=2){
  const a=y*(n+1)+x,b=Math.min(rows,y+2)*(n+1)+x;
  index.push(a,b,a+2,a+2,b,b+2)
 }
 low.setIndex(index);
 const coarse=new T.InstancedMesh(low,rocks.material,rocks.count);
 coarse.receiveShadow=true;rocks.parent.add(coarse);
 const transforms=[];
 if(!geo.boundingSphere)geo.computeBoundingSphere();
 rocks.updateWorldMatrix(true,false);
 for(let i=0;i<rocks.count;i++){
  const mat=new T.Matrix4(),rgb=new T.Color();
  rocks.getMatrixAt(i,mat);rocks.getColorAt(i,rgb);
  const orb=geo.boundingSphere.clone().applyMatrix4(mat).applyMatrix4(rocks.matrixWorld);
  orb.radius+=.73;
  transforms.push({mat,rgb,orb,near:false});
 }
 coarse.count=0;coarse.visible=false;
 for(const node of [rocks,coarse]){
  node.setColorAt(0,transforms[0].rgb);
  node.frustumCulled=false;node.instanceMatrix.setUsage(T.DynamicDrawUsage);node.instanceColor.setUsage(T.DynamicDrawUsage)
 }
 const k=l.shoreline||(l.shoreline={matrix:new T.Matrix4(),view:new T.Frustum(),rows:[]});
 k.rows.push({transforms,rocks,coarse})
}
function adjustCoast(l){
 const k=l.shoreline;if(!k||!l.mount?.coastal.root.visible)return;
 const camera=l.cam;camera.updateMatrixWorld();
 k.view.setFromProjectionMatrix(k.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
 for(const {transforms,rocks,coarse}of k.rows){
  rocks.count=coarse.count=0;
  for(const rec of transforms){
   const e=rec.orb;
   if(!k.view.intersectsSphere(e))continue;
   const d2=e.center.distanceToSquared(camera.position);
   rec.near=d2<Math.pow((pref.quality==='high'?136:96)+e.radius*(rec.near?2.25:1.94),2);
   const mesh=rec.near?rocks:coarse;
   mesh.setMatrixAt(mesh.count,rec.mat);mesh.setColorAt(mesh.count,rec.rgb);mesh.count++
  }
  for(const o of [rocks,coarse]){
   o.visible=o.count>0;
   if(!o.visible)continue;
   o.instanceMatrix.needsUpdate=true;o.instanceColor.needsUpdate=true
  }
 }
}
// At distance the inside edge of a link falls below a pixel. Keep the
// visible catenary and outline, swap to a small linked mesh or a bronze
// twisted cord. A clapper, cable anchor and the nearby chain stay physical.
function cableBudget(l,mesh,start,delta,w,hang){
 const near=mesh.geometry,mid=l.cache('chain-mid',()=>new T.TorusGeometry(1,.296,3,7));
 const points=[];
 for(let j=0;j<=8;j++){
  let t=j/8,p=start.clone().addScaledVector(delta,t);
  p.y-=hang*Math.sin(t*PI);points.push(p)
 }
 const cord=l.mesh(mesh.parent,mesh.material,new T.TubeGeometry(new T.CatmullRomCurve3(points),12,.482*w,5,false));
 cord.visible=false;
 const end=start.clone().add(delta);
 const k=l.chains||(l.chains={x:V(),y:V(),eye:V(),nearest:V(),edge:new T.Line3(),links:[]});
 k.links.push({mesh,near,mid,cord,start,end,w,hang});
}
function adjustChains(l){
 const set=l.chains;if(!set)return;
 const {x,y,eye,nearest,edge}=set;
 eye.copy(l.cam.position);
 const focal=innerHeight*.5/Math.tan(l.cam.fov*PI/360)*(pref.quality==='high'?1.1:pref.quality==='low'?.71:1);
 for(const node of set.links){
  const {mesh,near,mid,cord,start,end,w,hang}=node;
  let parent=mesh.parent;
  while(parent&&parent.visible)parent=parent.parent;
  if(parent)continue;
  x.copy(start).applyMatrix4(mesh.matrixWorld);y.copy(end).applyMatrix4(mesh.matrixWorld);
  edge.set(x,y).closestPointToPoint(eye,true,nearest);
  const pixels=w*focal/Math.max(1.,eye.distanceTo(nearest)-hang);
  mesh.visible=pixels>(mesh.visible?2.63:3.06);
  cord.visible=!mesh.visible;
  mesh.geometry=pixels>(mesh.geometry===near?7.15:8.14)?near:mid
 }
}

;

// ---- rail ----
// Tide Line. The train and both rails sample the very same distance and bank field.
// Distances are metres; the station centre is chainage zero.
class TideLine{
 constructor(){
  const knots=[
   [0,14,40],[0,14,15],[0,18,-8],[0,42,-55],[0,45,-76],
   [0,35.5,-94],[-3,2,-123],[-9,-32,-157],[-7,-45,-186],[14,-46,-219],
   [45,-36,-251],[80,-34,-285],[96,-46,-310],[98,-74,-347],[131,-77,-399],
   [182,-59,-419],[230,-40,-386],[264,-29,-340],[302,-53,-315],[328,-40,-289],
   [337,9,-250],[338,64,-192],[314,88,-140],[282,81,-86],[268,61,-46],
   [226,79,10],[205,65,58],[199,34,118],[172,20,167],[116,26,190],
   [83,53,159],[63,44,122],[22,44,115],[-25,58,154],
   [-91,92,207],[-156,135,218],[-221,154,198],[-263,143,147],
   [-301,88,100],[-366,53,84],[-433,36,111],[-490,-24,170],
   [-533,-79,230],[-586,-117,255],[-656,-122,227],[-697,-93,137],
   [-674,-65,42],[-607,-68,19],[-539,-97,-21],[-506,-137,-91],
   [-556,-152,-163],[-621,-118,-204],[-645,-65,-289],[-612,-40,-373],
   [-551,-51,-399],[-472,-35,-377],[-426,20,-327],[-413,82,-251],
   [-418,118,-160],[-348,106,-124],[-286,77,-70],[-293,104,20],
   [-253,92,64],[-183,52,85],[-133,42,133],[-81,24,163],[-30,19,137],[0,14,84]
  ];
  this.curve=new T.CatmullRomCurve3(knots.map(k=>V(...k)),true);
  this.curve.arcLengthDivisions=24576;
  this.total=this.curve.getLength();
  const len=this.curve.getLengths();
  this.knot=knots.map((o,i)=>len[Math.round((len.length-1)*i/knots.length)]);
  this.samples=Math.ceil(this.total*2.6);
  const forward=s=>this.curve.getTangentAt(mod(s/this.total,1));
  this.points=Array.from({length:this.samples},(_,i)=>{
   const d=i/this.samples*this.total,f=forward(d),b=V().crossVectors(f,up).normalize(),tr=forward(d+7).sub(forward(d-7)).dot(b);
   const roll=Math.atan(tr*2.2)*.81*smooth(d/18)*smooth((this.total-d)/22);
   const r=b.applyAxisAngle(f,roll),u=V().crossVectors(r,f);
   const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(r,u,f.clone().negate()));
   return {p:this.curve.getPointAt(i/this.samples),f,r,u,q,roll}
  });
  this.ranges=cutRails(this)
 }
 leg(d){
  return this.building||this.pointsOfChoice.find(p=>d>=p.from&&d<=p.to)?.choice
 }
 at(d){return this.leg(d)?.at(d)||this.center(d)}
 // Map a world-distance on a chosen leg through both turnouts. This keeps
 // spacing constant even when the front and rear bogies straddle a frog.
 metres(d){
  let sum=0;
  for(const j of this.pointsOfChoice){
   if(!j.choice||d<j.from)continue;
   if(d<=j.to)return sum+j.from+j.choice.stationToM(d);
   sum+=j.choice.length-(j.to-j.from)
  }
  return d+sum
 }
 advance(d,by){
  let m=this.metres(d)+by;
  for(const j of this.pointsOfChoice){
   if(!j.choice||m<j.from)continue;
   if(m<=j.from+j.choice.length)return j.choice.mToStation(m-j.from);
   m-=j.choice.length-(j.to-j.from)
  }
  return m
 }
 center(d){
  const j=mod(d/this.total,1)*this.samples,i=Math.floor(j)%this.samples,t=j-Math.floor(j),a=this.points[i],b=this.points[(i+1)%this.samples];
  const lerp=k=>a[k].clone().lerp(b[k],t);
  return {p:lerp('p'),f:lerp('f'),r:lerp('r'),u:lerp('u'),q:a.q.clone().slerp(b.q,t),roll:mix(a.roll,b.roll,t)}
 }
 place(o,s,x=0,y=0){const h=this.at(s);o.position.copy(h.p).addScaledVector(h.r,x).addScaledVector(h.u,y);o.quaternion.copy(h.q);return o}
 rail(from,to,x,y,radius,n=6){
  const steps=Math.ceil((to-from)/1.14),pos=[],norm=[],uv=[],idx=[];
  for(let i=0;i<=steps;i++){
   const h=this.at(mix(from,to,i/steps)),p=h.p.addScaledVector(h.r,x).addScaledVector(h.u,y);
   for(let j=0;j<n;j++){
    const dir=h.r.clone().multiplyScalar(Math.cos(j*TAU/n)).addScaledVector(h.u,Math.sin(j*TAU/n));
    const v=p.clone().addScaledVector(dir,radius);pos.push(v.x,v.y,v.z);norm.push(dir.x,dir.y,dir.z);uv.push(j/n,i/steps);
    if(i<steps){const a=i*n+j,b=i*n+(j+1)%n;idx.push(a,a+n,b,a+n,b+n,b)}
   }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeBoundingSphere();return g
 }
}
// Rails are static. Share one matrix update per cluster for the lifetime
// of the ride. Lamp enamel and turn signals stay live through materials.
function freezeRail(line,group,centre,radius,type){
 group.updateWorldMatrix(true,true);
 group.updateMatrixWorld=()=>{};
 line.views.push({group,centre,radius,type})
}
function cullRails(l){
 const p=l.cam.position,under=smooth((-p.y+3)/17);
 const reach=mix(528,201,under),detail=mix(193,108,under);
 for(const v of l.line.views){
  const d2=p.distanceToSquared(v.centre);
  const on=d2<(v.radius+reach)**2;
  v.group.visible=on;
  if(!on||v.type!=='rail')continue;
  for(const c of v.group.children)if(c.isInstancedMesh&&c.geometry.parameters?.height<=1.1&&!c.userData.footing){
   c.visible=d2<(v.radius+detail)**2
  }
 }
}
function layTrack(a,line){
 line.views=[];
 const iron=a.kit.mat('ironrail',0x426069,.813,.46),steel=a.kit.mat('steelRail',0xeab681,.513,.56),red=a.kit.mat('rust',0x8f4934,.89,.31),light=a.basic(0xffb15d),luminous=a.basic(0x80e9e7);
 const box=a.cache('q',()=>new T.BoxGeometry()),cyl=a.cache('column',()=>new T.CylinderGeometry(1,1,1,8));
 for(const {from:start,to:stop,leg} of line.ranges){
  line.building=leg;
  const len=stop-start,j=Math.floor((start+stop)*.5/129),cluster=a.group();
  const point=leg&&line.pointsOfChoice.find(o=>o.legs.includes(leg));
  for(let side of [-1,1])a.mesh(cluster,steel,line.rail(start,stop,side*.891,0,.078,8));
  a.mesh(cluster,iron,line.rail(start,stop,0,-.44,.236,7));
  const num=Math.ceil(len/1.17);
  a.instances(cluster,box,red,num,(o,i)=>{line.place(o,start+len*i/num,0,-.148);o.scale.set(2.16,.19,.165)});
  a.instances(cluster,box,j>0&&j<8||j>=18&&j<28?luminous:light,Math.ceil(num/5)*2,(o,i)=>{
   line.place(o,start+len*(i>>1)*5/num,(i%2?1:-1)*.99,.027);o.scale.set(.108,.06,.37)
  });
  const a0=point?Math.max(start,point.from+(point.to-point.from)*.204):start;
  const a1=point?Math.min(stop,point.from+(point.to-point.from)*.796):stop;
  const lcount=Math.ceil((a1-a0)/9.4)*2;
  const lamp=a.mat('signal'+(j>0&&j<8),()=>new T.MeshBasicMaterial({color:j>0&&j<8?0x9effec:0xff633e}));
  const mark=(o,i,y)=>line.place(o,a0+(i>>1)*(a1-a0)*2/lcount,i%2?1.17:-1.17,y);
  a.instances(cluster,cyl,iron,lcount,(o,i)=>{mark(o,i,.063);o.scale.set(.06,.433,.06)});
  a.instances(cluster,cyl,lamp,lcount,(o,i)=>{mark(o,i,.381);o.scale.set(.091,.186,.091)});
  a.instances(cluster,cyl,red,lcount,(o,i)=>{mark(o,i,.483);o.scale.set(.112,.066,.112)});
  a.instances(cluster,box,iron,lcount,(o,i)=>{line.place(o,a0+(i>>1)*(a1-a0)*2/lcount,i%2?1.062:-1.062,-.153);o.scale.set(.383,.122,.226)});
  if(j===0||j===12||j>=34){
   for(let side of [-1,1])a.mesh(cluster,iron,line.rail(start,stop,.38*side,-.077,.052));
   a.instances(cluster,box,iron,num,(o,i)=>{line.place(o,start+len*(i+.5)/num,0,-.061);o.scale.set(.86,.071,.084)})
  }
  const pillars=[];
  for(let k=10;k<len;k+=22){
   const h=line.at(start+k);
   if(point&&(start+k<a0||start+k>a1))continue;
   if(h.p.y<-11||h.p.z>15&&h.p.z<68&&Math.abs(h.p.x)<5)continue;
   pillars.push(h)
  }
  if(pillars.length){
   const poles=a.instances(cluster,cyl,iron,pillars.length*2,(o,i)=>{
    const h=pillars[i>>1],top=h.p.clone().addScaledVector(h.u,-.37),d=top.y+34;
    const bottom=top.clone().addScaledVector(h.r,(i%2?1:-1)*(.065*d+1.8));bottom.y=-34;
    o.position.copy(top).lerp(bottom,.5);const dir=top.sub(bottom);o.scale.set(.344,dir.length(),.344);o.quaternion.setFromUnitVectors(up,dir.normalize())
   });
   poles.userData.footing=true
  }
  freezeRail(line,cluster,line.at((start+stop)*.5).p,(stop-start)*.57+8,'rail')
 }
 line.building=null;
 for(const point of line.pointsOfChoice){
  const plate=ironSwitch(a,line,point);freezeRail(line,plate,line.center((point.from+point.to)*.5).p,.63*(point.to-point.from)+16,'switch')
 }
}
function trainBody(a){
 const iron=a.kit.mat('coal',0x223740,.79,.53),rail=a.kit.mat('rail',0x947755,.76,.76),brass=a.kit.mat('gold',0xcaa157,.733,.665),red=a.kit.hide('oxblood',0x724031,.939,.013),enamel=a.kit.hide('teal',0x154251,.86,.013),edge=a.basic(0xfbce77),teal=a.basic(0x80ebda),black=a.lite(0x050f12);
 const pad=a.kit.hide('pad',0x352e2e,.894,.021);
 const tan=a.kit.hide('caramel',0x7f553c,.91,.0132);
 const seam=a.solid(0xb39964,.73),bright=a.solid(0xf4c889,.39,.611);
 a.bars=[];a.rings=[];a.gear=[];
 a.cars=[];a.seatPlates=[];
 for(let j=0;j<3;j++){
  const car=a.group();a.cars.push(car);
  a.box(car,iron,1.45,.147,1.84,0,.207,0,.021);
  a.box(car,enamel,2.14,.24,1.522,0,.317,0,.097);
  a.box(car,iron,2.127,.138,1.536,0,.429,0,.032);
  a.box(car,brass,2.025,.034,1.575,0,.343,0,.012);
  for(let i=0;i<2;i++){
   const side=i?1:-1,x=side*.515,n=j*2+i;
   for(const z of [-.48,.48]){
    const wheel=a.moving(a.group(car,.891*side,.15,z));a.gear.push(wheel);
    a.cyl(wheel,iron,.136,.136,.214,0,0,0,18).rotation.z=PI/2;
    a.cyl(wheel,brass,.084,.084,.216,.03*side,0,0,12).rotation.z=PI/2;
    for(let k=0;k<5;k++){let g=a.group(wheel);g.rotation.x=k*TAU/5;a.box(g,brass,.022,.108,.019,.111*side,.051,0)}
    a.batch(wheel);
   }
   a.box(car,pad,.799,.149,.718,x,.588,.111,.07);
   const bay=a.group(car,x,.576,.427);bay.rotation.x=.08;
   a.box(bay,iron,.895,.851,.247,0,.409,0,.092);
   a.box(bay,enamel,.862,.811,.058,0,.414,.122,.029);
   a.box(bay,pad,.737,.814,.182,0,.427,-.109,.071);
   a.box(bay,red,.775,.163,.25,0,.765,-.031,.066);
   for(let s of [-1,1]){
    a.box(bay,rail,.026,.738,.045,s*.399,.394,.151,.012);
    for(let k of [.069,.753])a.ball(bay,brass,s*.386,k,.174,.019,.019,.011,8);
   }
   // Brass edge piping, welt cords, two runs of real stitching, screws and guards.
   for(let s of [-1,1]){
    const arc=[[s*.446,.101,.109],[s*.445,.695,.114],[s*.418,.784,.122],[s*.346,.815,.123],[0,.815,.123]];
    a.path(bay,brass,arc,.009,15,6);
    a.path(bay,tan,[[s*.388,.689,-.124],[s*.377,.826,-.115],[s*.311,.847,.024],[0,.847,.032]],.0125,17,6);
    for(let u of [.085,.748]){
     a.ring(bay,rail,s*.385,u,.181,.024,.006,10);
     a.box(bay,black,.026,.004,.006,s*.385,u,.19).rotation.z=s*.79;
    }
    for(let i=0;i<14;i++)a.box(bay,seam,.0117,.0024,.004,.074*s+.0196*i*s,.789,.156);
    for(let i=0;i<5;i++){
     a.box(bay,brass,.046,.006,.006,s*.31,.082+i*.024,.158);
     a.box(bay,black,.049,.008,.002,s*.31,.093+i*.024,.157)
    }
    a.box(bay,tan,.083,.32,.067,s*.409,.25,.103,.03);
    a.box(bay,rail,.022,.22,.028,s*.423,.208,.147,.011);
    a.cyl(bay,rail,.039,.039,.161,s*.407,.132,.088,12).rotation.x=PI/2;
    a.ball(bay,brass,.314*s,.19,.159,.018,.018,.012,10)
   }
   a.box(bay,iron,.782,.49,.037,0,.48,.153,.013);
   a.box(bay,brass,.746,.449,.059,0,.481,.164,.029);
   a.box(bay,black,.721,.428,.048,0,.482,.188,.021);
   Media.screen(a,bay,n,.678,0,.482,.214);
   a.box(bay,j%2?teal:edge,.086,.019,.024,0,.748,.163);
   a.box(bay,brass,.45,.114,.011,0,.158,.163,.004);
   a.box(bay,rail,.171,.047,.028,0,.748,.145,.014);
   for(let ii=0;ii<22;ii++)a.box(bay,bright,.008,.004,.006,(ii-10.5)*.0184,.09,.157);
   a.label(bay,0,.157,.17,.422,.095,'TIDE    /    0'+(n+1),'#ffe0a0','#141e20','monospace',.59);
   a.seatPlates.push(bay);
   const sidePanel=a.group(car,side*1.017,.445,0);
   a.box(sidePanel,enamel,.118,.454,1.404,0,.154,0,.055);
   a.box(sidePanel,brass,.141,.043,1.384,0,.36,0,.016);
   a.path(sidePanel,rail,[[0,.28,.618],[0,.462,.53],[0,.461,-.363],[0,.314,-.58]],.043,17,8);
   a.box(sidePanel,teal,.137,.019,.57,0,.238,.03);
   // Lap restraint and crossbar.
   const bar=a.moving(a.group(car,x,.566,-.158));a.bars.push(bar);
   for(let s of [-1,1]){
    a.rod(bar,rail,[s*.338,0,0],[s*.35,.258,-.269],.032,9);
    a.cyl(bar,brass,.069,.069,.063,s*.414,.258,-.269,16).rotation.z=PI/2;
    a.ball(bar,brass,s*.35,0,0,.051);
    a.cyl(bar,iron,.073,.073,.056,s*.245,.258,-.269,24).rotation.z=PI/2
   }
   a.cyl(bar,iron,.062,.062,.83,0,.258,-.269,17).rotation.z=PI/2;
   a.cyl(bar,pad,.066,.066,.584,0,.258,-.269,18).rotation.z=PI/2;
   a.batch(bar);
   if(!j){
    for(let s of [-1,1]){
     a.rod(car,rail,[x+s*.317,.422,-.586],[x+s*.335,.939,-1.171],.037,9);
     a.rod(car,iron,[x+s*.292,.39,-.74],[x+s*.267,.828,-1.12],.048)
    }
    const dash=a.group(car,x,.79,-1.201);dash.rotation.x=-.17;
    a.box(dash,enamel,.959,.464,.12,0,.235,0,.059);
    a.box(dash,iron,.61,.365,.076,0,.28,.095,.036);
    a.box(dash,brass,.583,.343,.048,0,.28,.119,.022);
    Media.screen(a,dash,n,.534,0,.28,.146);
    a.box(dash,teal,.057,.066,.045,side*.39,.323,.065,.013);
    a.ball(dash,edge,side*.389,.199,.088,.029,.029,.016);
    a.path(dash,brass,[[-.433,.371,0],[-.389,.506,0],[.391,.506,0],[.433,.371,0]],.024,12,6);
   }
  }
  a.batch(car)
 }
}

;

// ---- water ----
// Animated sea, reflected sky and subsurface light. The ocean is a double-sided,
// camera-centred grid. All waves stay in world coordinates as the train moves.
function saltNoise(){
 const w=256,arr=new Float32Array(w*w),r=rng(7217);
 for(let a=0;a<6;a++){
  const s=1<<(a+3),rnd=Float32Array.from({length:s*s},()=>r()-.5),b=1.1/(1.55**a);
  for(let y=0;y<w;y++)for(let x=0;x<w;x++){
   const i=x*s/w,j=y*s/w,m=i|0,n=j|0,mx=(m+1)%s,ny=(n+1)%s;
   const fx=smooth(i-m),fy=smooth(j-n);
   arr[y*w+x]+=mix(mix(rnd[n*s+m],rnd[n*s+mx],fx),mix(rnd[ny*s+m],rnd[ny*s+mx],fx),fy)*b
  }
 }
 const rgb=new Uint8Array(w*w*4);
 for(let y=0;y<w;y++)for(let x=0;x<w;x++){
  const k=x+y*w;
  rgb[k*4]=clamp(.5+(arr[y*w+(x+1)%w]-arr[y*w+(x+w-1)%w])*.92)*255;
  rgb[k*4+1]=clamp(.5+(arr[(y+1)%w*w+x]-arr[(y+w-1)%w*w+x])*.92)*255;
  rgb[k*4+2]=clamp(.5+arr[k]*.48)*255;rgb[k*4+3]=255
 }
 const tex=new T.DataTexture(rgb,w,w,T.RGBAFormat);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.minFilter=T.LinearMipMapLinearFilter;tex.magFilter=T.LinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;return tex
}
class TideWeather{
 constructor(a){
  this.scene=a.scene;
  const sky=this.sky=mapImage('sky');sky.wrapS=T.RepeatWrapping;
  const rip=this.rip=saltNoise();
  this.light=a.set(new T.DirectionalLight(0xffd9ae,2),null,-36,96,-140);
  this.fill=a.set(new T.HemisphereLight(0xabdeff,0x325066,1.5),null);
  this.glimmer=a.set(new T.PointLight(0xffcb87,4,9,1.57),a.cam,.31,.38,-.205);
  this.headlamp=a.set(new T.SpotLight(0x81e7e3,54,53,.439,.89,1.39),a.cam,-.312,.19,-.41);
  this.headlamp.target=a.group(null);this.scene.attach(this.headlamp);this.shadow=a.basic(0x1d4248);
  this.scene.fog=new T.FogExp2(0x729197,.0036);
  this.skyTint=new T.Color(0x446073);this.deepTint=new T.Color(0x073044);this.lightTint=new T.Color(0x116a7e);
  const values=this.values={tideSky:{value:new T.Vector4(0,0,0,0)},starDir:{value:V(0,1,0)},coastline:{value:null},skyMap:{value:sky},foam:{value:rip},t:{value:0},deep:{value:0},flash:{value:0},scatter:{value:new T.Color(0x053343)}};
  const shared=`
   varying vec3 ws;
   uniform float t;
   uniform float deep;
   uniform float flash;
   uniform sampler2D skyMap,coastline;
   uniform sampler2D foam;
   uniform vec3 scatter;
   float sat(float x){return clamp(x,0.,1.);}
   ${stellarDome}
   vec3 clouds(vec3 d){
    float u=atan(d.x,-d.z)*.159154943+.5;
    float v=asin(clamp(d.y,-.999,.999))*.372+.505;
    // Keep derivatives continuous across the antimeridian of the dome.
    float s=clamp(u,.001,.999);
    vec3 col=textureLod(skyMap,vec2(s,v),.12).rgb;
    float seam=1.-smoothstep(.0,.044,min(s,1.-s));
    if(seam>0.)col=mix(col,textureLod(skyMap,vec2(1.-s,v),.12).rgb,.5*seam);
    col=mix(col,vec3(.007,.047,.082),smoothstep(.92,.999,d.y)*.76);
    float band=smoothstep(.47,.64,v)*(1.-smoothstep(.81,.99,v));
    return eventHorizon(col,d,v) + vec3(.34,.68,.88)*flash*band;
   }
  `;
  const dome=new T.ShaderMaterial({uniforms:values,side:T.BackSide,depthWrite:false,
   vertexShader:`varying vec3 ws;
   void main(){ws=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:shared+`
    void main(){
     vec3 ray=normalize(ws-cameraPosition);
     vec3 sub=scatter*(.4+.56*smoothstep(-.417,.058,ray.y))+vec3(.024,.232,.262)*pow(max(0.,ray.y),1.35);
     vec3 air=clouds(ray);
     gl_FragColor=vec4(mix(air,sub,deep),1.);
     #include <colorspace_fragment>
    }
   `});
  this.dome=a.mesh(null,dome,new T.SphereGeometry(815,44,25));
  this.dome.renderOrder=-6;
  const water=new T.ShaderMaterial({side:T.DoubleSide,uniforms:values,vertexShader:`
   varying vec3 ws;
   varying vec3 wn;
   varying float crest;
   uniform float t;
   void wave(vec2 dir, float k, float amp, float v, inout vec3 p,inout vec2 dg){
    float a=k*dot(p.xz,dir)+t*v;
    p.y+=amp*sin(a);dg+=dir*(amp*k*cos(a));
   }
   void main(){
    vec3 p=(modelMatrix*vec4(position,1.)).xyz;
    vec2 g=vec2(0.);
    wave(vec2(.37,1.),.17,1.65,1.1,p,g);
    wave(vec2(-.75,.57),.37,.75,1.76,p,g);
    wave(vec2(-1.1,.26),.66,.24,-1.45,p,g);
    wave(vec2(.23,.66),1.5,.12,2.36,p,g);
    wn=vec3(-g.x,1.,-g.y);
    crest=p.y;
    ws=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
   fragmentShader:shared+`
   varying vec3 wn;
   varying float crest;
   void main(){
    vec3 toEye=cameraPosition-ws;
    float d=length(toEye);
    vec3 V=normalize(toEye);
    vec2 coord=ws.xz;
    vec3 bump1=texture2D(foam,coord*.029+t*vec2(.041,.022)).rgb;
    vec3 bump2=texture2D(foam,coord*.096-t*vec2(.046,.056)).rgb;
    vec3 bump3=texture2D(foam,coord*.005+t*vec2(.005,.003)).rgb;
    vec2 slope=bump1.rg+bump2.rg+bump3.rg-1.5;
    vec3 N=normalize(wn+vec3(slope.x,0.,slope.y)*.76);
    vec3 ref=reflect(-V,N);
    float fres=pow(1.-sat(abs(dot(N,V))),3.);
    vec3 L=normalize(vec3(.14,.4,-.83));
    float sun=pow(sat(dot(ref,L)),120.);
    float fog=smoothstep(65.,688.,d);
    float surf=smoothstep(.79,1.69,crest*.26+.86*bump1.b+.59*bump2.b+.342*bump3.b-.54);
    vec3 col=mix(vec3(.002,.026,.04),vec3(.004,.121,.122),sat(crest*.21+.44*dot(N,L)));
    col=mix(col,clouds(vec3(ref.x,max(.02,ref.y),ref.z)),.205+.8*fres);
    col+=vec3(.76,.89,.99)*sun*1.5+vec3(.125,.212,.239)*surf*surf;
    vec2 atlas=(coord*.5+vec2(238.,366.)+slope*2.)/640.;
    float bank=texture2D(coastline,atlas).r;
    float curl=sin(14.*bank+t*1.32+2.67*bump1.b);
    float white=smoothstep(.42,1.63,bank*.78+.56*bump1.b+.48*bump2.b+.15*curl);
    float coast=bank*white*(1.-smoothstep(83.,314.,d));
    col*=1.-bank*.42;
    col+=vec3(.39,.57,.63)*coast+.009*bump1.b;
    col=mix(col,vec3(.111,.177,.222),fog);
    vec3 lightShaft=vec3(.073,.58,.58)*pow(sat(.38+dot(N,L)*.49+bump1.b*.33),3.)*sat(-V.y*1.8);
    vec3 underside=mix(scatter*.96,vec3(.015,.17,.23)+lightShaft,exp(-d*.016));
    gl_FragColor=vec4(mix(col,underside,deep),1.);
    #include <tonemapping_fragment>
    // Match the dome after mapping highlights on the surface. Otherwise
    // the two exposure curves reveal the finite size of the waves.
    vec3 afar=scatter*(.4+.56*smoothstep(-.417,.058,-V.y))+vec3(.024,.232,.262)*pow(max(0.,-V.y),1.35);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,afar,deep*smoothstep(112.,594.,d));
    #include <colorspace_fragment>
   }`});
  const ocean=new T.PlaneGeometry(2,2,202,202);ocean.rotateX(-PI/2);
  const attr=ocean.attributes.position;
  const spread=x=>x*(51+x*x*661);
  for(let i=0;i<attr.count;i++){attr.setX(i,spread(attr.getX(i)));attr.setZ(i,spread(attr.getZ(i)))}
  this.surface=a.mesh(null,water,ocean);this.surface.frustumCulled=false;
  const n=1750,geom=new T.BufferGeometry(),r=rng(256),pos=new Float32Array(n*3);
  for(let j=0;j<pos.length;j++)pos[j]=(r()-.5)*46;
  geom.setAttribute('position',new T.BufferAttribute(pos,3));
  const motes=new T.ShaderMaterial({uniforms:values,blending:T.AdditiveBlending,transparent:true,depthWrite:false,
   vertexShader:`uniform float t;uniform float deep;varying float br;
    void main(){
     vec3 p=position;
     float seed=sin(p.x*133.3);
     p.y+=t*mix(-1.52,.52,deep)*(seed*.34+1.);
     p.x+=sin(t*.46+p.z)*.32;
     vec3 off=mod(p-cameraPosition+23.,46.)-23.;
     vec4 mv=viewMatrix*vec4(cameraPosition+off,1.);
     float d=length(off);
     br=smoothstep(0.,1.3,d)*(1.-smoothstep(5.,23.,d))*(.24+.6*deep);
     gl_Position=projectionMatrix*mv;gl_PointSize=clamp(26.*(1.+seed*.65)/max(.1,d),1.25,14.);
    }`,
   fragmentShader:`varying float br;
    void main(){
     float q=length(gl_PointCoord-.5);
     gl_FragColor=vec4(.56,.86,1.,br*(1.-smoothstep(.0,.49,q)));
    }`});
  this.motes=a.set(new T.Points(geom,motes));this.motes.frustumCulled=false;
  this.foamBurst=a.dust(a.cam,360,[5.6,6.4,5.2],0xc1faff,.178,.7);
  this.foamBurst.position.z=-2.85;this.foamBurst.visible=false;
  this.marine=0;this.onDeck=false;
 }
 update(p,t,y,flash,burst){
  const fade=smooth((2.8-y)/6.6),deep=smooth((-y-1)/53);
  this.marine=fade;this.dome.position.copy(p);this.surface.position.set(p.x,0,p.z);
  const vars=this.values;
  vars.t.value=t;vars.deep.value=fade;vars.flash.value=flash;
  const col=vars.scatter.value;col.copy(this.lightTint).lerp(this.deepTint,deep);
  this.scene.fog.color.copy(this.skyTint).lerp(col,fade);
  this.scene.fog.density=mix(.00342,.0072+deep*.0026,fade);
  this.light.intensity=mix(2.243,1.517,fade)+flash*5.6;this.light.color.setHex(fade>.5?0x98edfa:0xffe3cd);
  this.fill.intensity=1.55+flash*.9+.19*fade;this.fill.color.setHex(fade>.5?0x70d3e2:0xc7effb);
  this.headlamp.intensity=16+fade*191;this.glimmer.intensity=1.06;
  this.foamBurst.visible=burst>.012;
  if(this.foamBurst.visible){this.foamBurst.position.z=-4.7+4.6*(1-burst);this.foamBurst.rotation.z=t*.53;this.foamBurst.material.opacity=burst*.79}
 }
 close(){this.sky.dispose();this.rip.dispose();this.values.coastline.value?.dispose()}
}

// Forks have world coordinates and fade with depth. The squall is advected in
// world space; the train crosses it rather than carrying a sheet of rain.
function makeSquall(a){
 const r=rng(691),field=new T.Group(),ion=a.basic(0xd6fcff,false);
 // Only these arcs use the bright unlit material.
 const arcMat=new T.MeshBasicMaterial({transparent:true,color:0xb4edff,depthWrite:false,blending:T.AdditiveBlending,opacity:0});
 function strike(x,y,z,dx,dy,dz,len,radius,n,main=true){
  const p=V(x,y,z),end=V(dx,dy,dz),knots=[];
  for(let i=0;i<=n;i++){
   const t=i/n,base=p.clone().lerp(end,t),off=len*Math.sin(PI*t);
   const X=base.x+off*(.46*Math.sin(13*t)+.39*Math.cos(27*t)+r()-.5),Z=base.z+(r()-.5)*off,Y=base.y+r()*off*.16;
   knots.push([X,Y,Z,radius*(1.12-.91*t)]);
   if(main&&i%5===3&&i<n*.77){
    const ex=X+(r()>.5?1:-1)*(7+r()*29);
    strike(X,Y,Z,ex,Y-24-r()*54,Z+r()*23-11,5,radius*.49,14,false)
   }
  }
  filament(a,field,ion,knots,n*2,4)
 }
 strike(-21,154,0,7,-.8,0,16,.796,56);a.batch(field);
 field.traverse(o=>{if(o.isMesh)o.material=arcMat});a.scene.add(field);
 const flash=a.glow(field,0x82cbff,-9,109,2,177,173,.54);
 field.visible=false;
 const drops=new T.BufferGeometry(),xyz=[],seeds=[];
 for(let i=0;i<954;i++){
  const x=r()*39,y=r()*39,z=r()*39,k=r();
  xyz.push(x,y,z,x,y,z);seeds.push(k,0,k,1)
 }
 drops.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
 drops.setAttribute('torque',new T.Float32BufferAttribute(seeds,2));
 const u={gale:{value:0},tick:{value:0},wind:{value:V()}};
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:u,
  vertexShader:`
   uniform float gale, tick;
   uniform vec3 wind;
   varying float amount;
   attribute vec2 torque;
   void main(){
    vec3 velocity=vec3(-8.1,-32.1,2.87)*(.7+torque.x*.58);
    vec3 x=position+velocity*tick;
    vec3 d=mod(x-cameraPosition+19.5,39.)-19.5;
    float radius=length(d);
    d+=torque.y*(velocity-wind)*.014;
    amount=.172*gale*smoothstep(1.75,4.3,radius)*(1.-smoothstep(7.,19.5,radius))*(1.-torque.y);
    gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+d,1.);
   }`,
  fragmentShader:`varying float amount;void main(){gl_FragColor=vec4(.49,.74,.85,amount);}`});
 const rain=new T.LineSegments(drops,mat);a.scene.add(rain);rain.frustumCulled=false;
 let last=0,serial=0;const heading=V();
 return {update(l,flashValue){
  const s=l.d,t=l.t,sky=l.sky,sea=sky.marine,camera=l.cam;
  const cloud=riseFall(s,1260,1372,1566,1640)+.82*riseFall(s,1980,2060,2230,2291)+.75*riseFall(s,3537,3654,3890,3958)+riseFall(s,4148,4232,4346,4446),deep=smooth((s-340)/80)*(1-smooth((s-426)/83));
  const darken=.78*smooth((s-1131)/61)*(1-smooth((s-1251)/41));
  sky.light.intensity*=1-.77*darken-.24*cloud-.21*deep;
  sky.fill.intensity*=1-.41*darken-.19*cloud;
  sky.scene.fog.density+=cloud*.0012;
  if(flashValue>last&&last<.041){
   const strikeAt=l.line.at(s+23);
   heading.copy(strikeAt.f);heading.y=0;heading.normalize();
   field.position.copy(camera.position).addScaledVector(heading,223).addScaledVector(strikeAt.r,(++serial%2?1:-1)*(73+r()*46));
   field.position.y=0;field.rotation.y=Math.atan2(heading.x,heading.z)
  }
  last=flashValue;field.visible=flashValue>.246&&sea<.2&&pref.scare===2&&!pref.comfort;
  if(field.visible){
   arcMat.opacity=smooth((flashValue-.246)/.42);flash.material.opacity=.49*arcMat.opacity
  }
  const gale=cloud*(pref.comfort?.39:1);rain.visible=gale>.006;
  u.gale.value=gale;u.tick.value=t;
  if(rain.visible){
   const heading=l.line.at(s).f;
   u.wind.value.copy(heading).multiplyScalar(l.paused?0:l.v);
   l.lensWater=Math.max(l.lensWater,.193*cloud)
  }
 }}
}

;

// ---- headlands ----
// Basalt headlands and surf. Erosion follows vertical fault lines and horizontal
// bands of sediment. Only the emerged faces need the high resolution geometry.
function fissures(){
 const size=384,r=rng(846),out=new Float32Array(size*size),stripes=new Float32Array(size*size),W=new Uint8Array(size*size*4);
 function noise(nx,ny,weight,warp=false){
  const field=new Float32Array(nx*ny);for(let i=0;i<field.length;i++)field[i]=r();
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const k=x+size*y,u=nx*(x/size+(warp?out[k]*.17:0))+2*nx,v=ny*(y/size-.088*out[k])+2*ny;
   const a=Math.floor(u),b=Math.floor(v),c=smooth(u-a),d=smooth(v-b);
   const at=i=>mix(field[(i%ny)*nx+a%nx],field[(i%ny)*nx+(a+1)%nx],c);
   const n=mix(at(b),at(b+1),d);
   if(warp)stripes[k]+=weight*Math.pow(1-Math.abs(n*2-1),2.2);
   else out[k]+=weight*n
  }
 }
 for(const p of [[4,3,.38],[11,8,.31],[26,16,.19],[65,33,.11],[172,117,.08],[7,39,.38,true],[23,6,.35,true],[69,18,.26,true],[103,58,.18,true]])noise(...p);
 for(let i=0;i<out.length;i++){
  const k=4*i,a=out[i],b=stripes[i];
  const v=clamp(.115+.85*a+.224*b+.116*(r()-.5)-smooth((b-.57)*5)*.23);
  W[k]=v*168+a*43;W[k+1]=v*198+a*23;W[k+2]=v*219+16;W[k+3]=255
 }
 const tex=new T.DataTexture(W,size,size);tex.needsUpdate=true;tex.minFilter=T.LinearMipMapLinearFilter||T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
 tex.generateMipmaps=true;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.colorSpace=T.SRGBColorSpace;return tex
}
function headlands(a,group,items){
 const tex=fissures(),r=rng(155);
 const basalt=new T.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:.23,roughness:.719,metalness:.114,color:0x89a5b1,vertexColors:true});
 const shallow=new Uint8Array(640*640);
 function shoal(x,z,rx,rz,angle){
  const size=Math.max(rx,rz)*1.09+12,s=Math.sin(angle),c=Math.cos(angle);
  for(let v=Math.max(0,Math.floor((z-size)/2+366));v<=Math.min(639,(z+size)/2+366);v++){
   for(let u=Math.max(0,Math.floor((x-size)/2+238));u<=Math.min(639,(x+size)/2+238);u++){
    const dx=(u-238)*2-x,dz=(v-366)*2-z;
    const d=Math.hypot((dx*c-dz*s)/rx,(dz*c+dx*s)/rz);
    const edge=clamp(1.02-(d-.64)*Math.min(2.4,rx/9.6));shallow[v*640+u]=Math.max(shallow[v*640+u],Math.round(edge*255))
   }
  }
 }
 for(let [x,_,z,w,h,d] of items)if(h>3)shoal(x,z,w*.91,d*.91,0);
 shoal(-26,-32,19,22,.5);
 const tide=new T.DataTexture(shallow,640,640,T.RedFormat);
 tide.needsUpdate=true;tide.magFilter=T.LinearFilter;tide.minFilter=T.LinearFilter;a.sky.values.coastline.value=tide;
 for(let i=0;i<5;i++){
  const atlas=items.filter((x,j)=>j%5===i);
  const n=32,m=17,pos=[],col=[],coord=[],idx=[];
  const lean=(r()-.5)*.81,shear=.32*r(),phase=r()*24;
  for(let y=0;y<=m;y++){
   const e=(y/m)**1.08,rad=(1-e**2.08)**.56;const tier=Math.sin(e*14+phase);
   for(let j=0;j<=n;j++){
    const u=(j%n)*TAU/n,theta=u+e*.03*Math.sin(phase+u),v=Math.cos(theta),w=Math.sin(theta);
    const side=.12*Math.sin(theta*4+phase)+.08*Math.cos(theta*9+e)+.036*Math.cos(theta*16-phase+e*2)+.053*tier;
    const vein=Math.cos(theta*6+e*2.3+phase);const s=rad*(.944+side+.026*vein);
    const k=(1-.5*shear*e)*s;
    const x=v*k+lean*e,z=w*k+shear*e;
    const h=(-.31+1.3*e)*(1.01+.08*k*Math.cos(u*4+2*phase)+.15*x)+.05*Math.sin(3*z+9*x+phase)*k;
    const light=(.61+.43*e)*(.82+.1*vein+.064*tier);
    pos.push(x,h,z);col.push(light*.96,light,light*1.06);coord.push(j/n*3.65+.14*x,e*.932);
    if(j<n&&y<m){const q=j+y*(n+1);idx.push(q,q+n+1,q+1,q+1,q+n+1,q+n+2)}
   }
  }
  const geo=new T.BufferGeometry();
  for(const [k,d,s] of [['position',pos,3],['color',col,3],['uv',coord,2]])geo.setAttribute(k,new T.Float32BufferAttribute(d,s));
  geo.setIndex(idx);geo.computeVertexNormals();
  const normals=geo.attributes.normal;
  for(let y=0;y<=m;y++){
   let j=y*(n+1);const mixN=V().fromBufferAttribute(normals,j).add(V().fromBufferAttribute(normals,j+n)).normalize();
   normals.setXYZ(j,mixN.x,mixN.y,mixN.z);normals.setXYZ(j+n,mixN.x,mixN.y,mixN.z)
  }
  const rocks=a.instances(group,geo,basalt,atlas.length,(g,j)=>{
   const [x,y,z,rx,h,rz]=atlas[j];g.position.set(x,y,z);g.scale.set(rx,h,rz);
   g.rotation.set(.086*(r()-.5),r()*6.28,.055*r());const b=.72+.47*r();return new T.Color(b,b,b)
  });
  indexCoast(a,rocks,n,m)
 }
}
// Rails on the lantern balcony, weather vanes, lightning conductors and a flock
// that scatters inland as the car passes the beacon.
function lantern(a,tower,root,iron,light){
 const gold=a.solid(0xb79053,.44,.68),r=rng(732);
 for(const y of [30.13,30.43,31.3,34.57]){
  a.ring(tower,iron,0,y,0,4.78,.063,48).rotation.x=PI/2
 }
 for(let i=0;i<32;i++){
  const p=a.group(tower,0,30.09,0,i*TAU/32);
  a.cyl(p,i%4===0?gold:iron,.054,.061,1.32,0,.59,4.77,7);
  if(i%4===0){
   a.rod(p,iron,[0,-1.72,3.33],[0,.027,4.83],.088);
   a.ball(p,gold,0,1.34,4.77,.124);
   a.cyl(p,gold,.049,.133,2.01,0,5.48,4.67,6)
  }
 }
 for(let i=0;i<6;i++){
  const p=a.group(tower,0,10.5+i*2.83,0,-.34+i*.83),rad=5.62-i*.256;
  a.box(p,iron,1.53,2.77,.43,0,0,rad-.164,.15);
  a.box(p,i%3===0?iron:light,1.14,2.43,.147,0,0,rad+.056);
  a.box(p,gold,1.26,.107,.086,0,.38,rad+.142);a.box(p,gold,.097,2.51,.086,0,0,rad+.142)
 }
 const flock=a.moving(a.group(root,-18,25,-35)),stick=a.solid(0x11171e,.98,.02);
 const span=new T.BufferGeometry();
 span.setAttribute('position',new T.Float32BufferAttribute([0,0,0,.34,.086,-.12,.96,.09,.23,.42,.109,.133,.11,0,.143],3));
 span.setIndex([0,1,4,4,1,3,3,1,2]);span.computeVertexNormals();stick.side=T.DoubleSide;
 const wings=a.instances(flock,span,stick,42,()=>{});wings.frustumCulled=false;
 const bone=new T.Object3D(),members=[];
 for(let j=0;j<21;j++)members.push([r()*6.28,13+r()*16,3+r()*11, .74+r()*.82]);
 return l=>{
  flock.visible=l.d<240||l.d>1573;
  if(!flock.visible)return;
  const kick=smooth((l.d-26)/47)*(1-smooth((l.d-111)/63));
  for(let i=0;i<members.length;i++){
   const [off,rad,h,k]=members[i],ang=-off+.23*l.t*(1+i*.008),turn=Math.sin(l.t*5.9*k+off);
   bone.position.set((rad+kick*15)*Math.cos(ang),h+Math.sin(ang*3)*2+kick*12,(rad+6)*Math.sin(ang));
   for(let side=0;side<2;side++){
    bone.rotation.set(0,-ang+PI, (side?-1:1)*(.072+turn*.39+.13*kick),'YXZ');
    bone.scale.set((side?-1:1)*k,k,k);
    bone.updateMatrix();wings.setMatrixAt(2*i+side,bone.matrix)
   }
  }
  wings.instanceMatrix.needsUpdate=true
 }
}

;

// ---- abyss ----
// Wrought-iron ticket hall, glass roof, rain-slick platforms and illuminated wayfinding.
function makeStation(a){
 const root=a.group(null,0,14,40);const r=rng(232);
 const brass=a.solid(0xa36c3a,.39,.54),iron=a.solid(0x173438,.6,.3),steel=a.solid(0x364951,.37,.4),
 dark=a.lite(0x0a151b),trim=a.basic(0xffbd6c),lamp=a.basic(0xffdda6),red=a.basic(0xfa4732);
 const floor=new T.MeshStandardMaterial({map:repeat(paint(512,512,(g,w,h)=>{
  g.fillStyle='#091013';g.fillRect(0,0,w,h);
  for(let j=0;j<8;j++)for(let k=0;k<4;k++){
   g.fillStyle='hsl(31 17% '+(18+r()*9)+'%)';g.fillRect(k*128+1,j*64+1,126,62);
   g.fillStyle='#b4b09131';g.fillRect(k*128+1,j*64+2,126,2);
   for(let b=0;b<55;b++){g.fillStyle=r()<.5?'#74746431':'#19181238';g.fillRect(k*128+2+r()*99,j*64+1+r()*62,r()*24,1)}
  }grain(g,w,h,21)
 }),2,11),roughness:.39,metalness:.1});
 const roof=new T.MeshStandardMaterial({color:0x184049,metalness:.21,roughness:.36,side:T.DoubleSide});
 const glassRoof=new T.MeshPhysicalMaterial({side:T.DoubleSide,color:0x1a7982,transparent:true,opacity:.27,roughness:.3,depthWrite:false});
 for(let side of [-1,1]){
  const x=side*3.39;
  a.box(root,steel,4.25,1.43,25,x,-.435,0);
  a.face(root,floor,4.23,25,x,.298,0).rotation.x=-PI/2;
  a.box(root,brass,.26,.09,25,side*1.427,.266,0);
  a.box(root,trim,.024,.06,25,side*1.526,.282,0);
  a.box(root,dark,.42,.34,25,side*5.29,.405,0);
  for(let i=0;i<32;i++)a.box(root,brass,.104,.013,.367,side*1.787,.309,-12+i*.77);
  for(let j=-2;j<=2;j++){
   const z=j*5;
   const g=a.group(root,side*5,0,z);
   for(const h of [.72,1.54,3.8,4.5])a.box(g,iron,.116,.128,5.09,0,h,0);
   for(let i=0;i<12;i++)a.box(g,brass,.048,.77,.026,0,1.11,-2.36+i*.434);
   a.box(g,iron,.178,2.27,.132,0,2.6,0);
   a.box(g,steel,.068,2.27,.068,0,2.6,-1.23);a.box(g,steel,.068,2.27,.068,0,2.6,1.23);
   a.rod(g,iron,[0,3.84,-2.5],[0,5.37,2.5],.056);
   a.rod(g,iron,[0,3.84,2.5],[0,5.37,-2.5],.056);
   if(j%2===0){
    a.box(g,iron,.58,.64,3.77,-side*.08,3,0,.063);
    a.label(g,-side*.383,3,.001,3.38,.478,'成 天　·　夜 航 线','#ffd797','#092127','serif',.606).rotation.y=-PI*.5*side
   }
   if(j!==1){
    const bench=a.group(root,side*3.823,0,z,-side*PI/2);
    for(let i=0;i<3;i++){
     a.box(bench,0x633720,2.59,.102,.173,0,.744,.15-i*.19,.018);
     a.box(bench,0x633720,2.59,.127,.081,0,.93+i*.168,-.26,.02)
    }
    for(let d of [-1,1]){
     a.box(bench,iron,.084,.95,.072,d*1.124,.814,-.205);
     a.box(bench,iron,.082,.49,.08,d*1.124,.516,.16)
    }
   }
  }
 }
 for(let k=0;k<=5;k++){
  const z=k*5-12.5,g=a.group(root,0,0,z);
  for(let s of [-1,1]){
   const x=4.78*s;
   a.cyl(g,iron,.148,.194,5.05,x,2.59,0,12);
   for(const y of [.39,.91,4.1,4.48,4.61,4.89])a.cyl(g,brass,.229,.221,.105,x,y,0,12);
   a.path(g,iron,[[x,3.04,0],[x-s*.4,4.24,0],[x-s*1.51,5.09,0],[0,5.51,0]],.098,20,6);
   a.rod(g,iron,[x,3.28,0],[x*.5,6.8,0],.08,8);
   a.rod(g,brass,[x,4.2,0],[0,6.71,0],.041,8);
   const lantern=a.group(g,2.68*s,3.86,0);
   a.cyl(lantern,iron,.06,.06,1.94,0,1.19,0);
   a.cyl(lantern,brass,.104,.34,.29,0,.32,0,10);
   a.ball(lantern,lamp,0,0,0,.206,.292,.206,12);
   a.glow(lantern,0xffae58,0,.03,0,2.7,2.9,.81);
  }
  for(const [w,y] of [[.182,4.93],[.125,5.33]])a.box(g,iron,9.58,w,w,0,y,0);
  for(let i=-6;i<=6;i++){
   const x=i*.692,h=1.93*(1-(x/4.6)**2);
   a.box(g,iron,.064,h,.061,x,5.375+h/2,0);
   a.box(g,brass,.173,.173,.089,x,5.137,0).rotation.z=.785
  }
  const roofPoints=[];
  for(let i=0;i<=16;i++){
   const angle=i*PI/16,t=4.815*Math.cos(angle),u=5.17+2.16*Math.sin(angle);
   roofPoints.push([t,u,0]);if(!k)a.box(g,iron,.073,.083,25,t,u,12.5)
  }
  a.path(g,iron,roofPoints,.103,23,7)
 }
 const cap=new T.CylinderGeometry(1,1,25,24,1,true,0,PI);
 const top=a.mesh(root,glassRoof,cap,0,5.18,0);
 top.quaternion.setFromEuler(new T.Euler(PI/2,0,PI/2,'ZXY'));top.scale.set(2.17,1,4.805);
 for(let s of [-1,1]){
  a.box(root,roof,1.585,.162,25,s*4.924,5.069,0);
  const beacon=a.group(root,s*1.47,.34,-11.74);
  a.cyl(beacon,iron,.094,.116,1.74,0,.86,0);
  a.cyl(beacon,brass,.205,.197,.145,0,1.625,0);
  a.cyl(beacon,red,.143,.152,.308,0,1.847,0);a.ball(beacon,red,0,2,0,.138,.104,.138);
  a.glow(beacon,0xff4c16,0,1.86,.16,1.1,1.42,.85)
 }
 const sign=a.group(root,0,3.975,-7.53);
 a.box(sign,brass,4,.92,.144);a.box(sign,dark,3.912,.85,.16);
 a.label(sign,0,0,.1,3.79,.792,'成　天　列　车   /   07','#ffde9c','#101b1d','serif',.514);
 for(let s of [-1,1])a.cyl(sign,brass,.032,.032,.88,1.471*s,.738,0);
 const clock=a.group(root,0,4.142,2.47);
 a.ring(clock,brass,0,0,0,.571,.054);a.cyl(clock,iron,.569,.569,.138,0,0,0,44).rotation.x=PI/2;
 for(let j=0;j<12;j++){
  const g=a.group(clock);g.rotation.z=-j*TAU/12;a.box(g,trim,.033,.073,.027,0,.446,.095)
 }
 for(let [len,dir] of [[.34,.032],[.431,.313]]){const g=a.group(clock);g.rotation.z=dir;a.box(g,lamp,.029,len,.056,0,len/2,.115)}
 a.batch(root);
 return root
}

function stainedStone(){
 const map=paint(512,512,(g,w,h)=>{
  const r=rng(341);g.fillStyle='#18323b';g.fillRect(0,0,w,h);
  for(let k=0;k<14;k++)for(let j=-1;j<7;j++){
   let x=(j+(k%2)*.5)*w/6,y=k*h/14;
   g.fillStyle='hsl('+(177+19*r())+' 17% '+(29+17*r())+'%)';g.fillRect(x+1,y+1,w/6-2,h/14-2);
   for(let v=0;v<75;v++){g.fillStyle=r()<.5?'#d5ffff14':'#091a1933';g.fillRect(x+r()*w/6,y+r()*h/14,7*r(),r()*4)}
  }
  for(let k=0;k<450;k++){g.fillStyle='#082c2447';g.fillRect(r()*w,r()*h,r()*7,r()*76)}grain(g,w,h,33);
 });
 return new T.MeshStandardMaterial({map:repeat(map,2,3),bumpMap:map,bumpScale:.012,roughness:.89})
}
function bellSanctum(a,line){
 const root=a.group(),iron=a.lite(0x12343a),patina=a.solid(0x22716c,.58,.3),stone=stainedStone(),
 beige=a.lite(0x867661),light=a.basic(0x37f7d1),amber=a.basic(0xffcc77),dark=a.lite(0x12222c);
 const r=rng(7352);
 for(let side of [-1,1]){
  for(let j=0;j<9;j++){
   const frame=a.group(root);line.place(frame,line.knot[7]+j*11.66,0,1.66);
   if(side===-1){
    const rock=a.group(frame,side*19,-30,0);
    a.cyl(rock,stone,6.25,8.12,26,0,0,0,7);
    a.cyl(rock,iron,.07,6.99,23,0,24,0,7)
   }
   for(let k=0;k<2;k++){
    const x=side*(4.57+.55*k),g=a.group(frame,x,0,0);
    a.cyl(g,stone,.498,.771,14,0,-3.71,0,10);
    for(let h of [-1.13,-.55,2.562,3.121])a.box(g,patina,1.25,.347,1.31,0,h,0);
    a.cyl(g,beige,.352,.715,1.57,0,4.08,0,7);
    if(!k&&side===1&&j%4===1){
     a.cyl(g,dark,.39,.52,8,0,6.5,0,8);a.cyl(g,patina,.03,1.44,4,0,12.5,0,8)
    }
   }
   const form=a.group(frame);
   const arr=[[4.47*side,-1,0],[4.46*side,2.8,0],[3.55*side,4.44,0],[0,6.53,0]];
   a.path(form,stone,arr,.416,13,8);
   a.path(form,patina,[[4.4*side,1.3,.63],[3.52*side,4.254,.63],[0,6.44,.63]],.145,10);
   for(let k=0;k<3;k++){
    const x=(.664+k*.82)*side;
    a.cyl(form,iron,.083,.083,1.377,x,5.4-k*.524,.038,6);
    a.ball(form,light,x,4.72-k*.524,.084,.107,.284,.107,7)
   }
   a.box(form,patina,.95,.218,.32,side*4.14,.28,0);a.box(form,dark,.39,.921,.94,side*3.75,.372,0);
   a.box(form,amber,.517,.144,1,side*3.71,.39,0)
  }
 }
 const tower=a.group(root);line.place(tower,line.knot[8]+7.5);tower.rotateZ(-.048);
 for(let s of [-1,1]){
  a.box(tower,stone,4.1,38,7.4,s*6.55,-10,0);
  a.box(tower,patina,5,.84,7.7,s*6.74,3.755,0);
  for(let n of [0,1,2])a.box(tower,iron,.27,7.64,.22,s*(5.3+n),4.24,3.821)
 }
 a.box(tower,stone,17.55,9.41,7.7,0,12,0);
 a.box(tower,iron,18.53,.82,8,0,16.38,0);
 a.box(tower,iron,18.03,.51,7.98,0,7.39,0);
 a.cyl(tower,patina,2.49,8.3,10,0,21,0,4).rotation.y=.78;
 a.cyl(tower,dark,0,2.3,14.4,0,32.5,0,8);
 for(const s of [-1,1]){
  a.cyl(tower,patina,0,2.39,10.6,s*7.714,21,.21,7);
  const dial=a.group(tower,0,11.72,s*3.95,s>0?0:PI);
  a.cyl(dial,dark,3.89,3.89,.38,0,0,0,44).rotation.x=PI/2;
  for(const u of [3.1,3.6,3.79])a.ring(dial,u===3.1?light:beige,0,0,.25,u,.113,48);
  for(let i=0;i<60;i++){
   const bar=a.group(dial);bar.rotation.z=TAU*i/60;
   a.box(bar,i%5?beige:amber,i%5?.055:.142,i%5?.205:.606,.1,0,2.69,.296)
  }
  for(let y of [-1.196,-1.78]){const hand=a.group(dial);hand.rotation.z=y;a.box(hand,amber,.126,2.054,.147,0,.847,.396)}
  a.ball(dial,light,0,0,.47,.24)
 }
 for(let i=0;i<17;i++){
  const g=a.group(root);
  line.place(g,mix(line.knot[15],line.knot[20],.017+i/17),0,1.33);
  g.rotateZ(.69*i);
  if(i%4===1){
   a.ring(g,stone,0,0,0,7.466,.659,24);
   a.ring(g,patina,0,0,.62,7.36,.18,24)
  }
  if(i%4!==1){
   a.ring(g,patina,0,0,.285,7.339,.457,36);
   a.ring(g,iron,0,0,.644,7.294,.15,36);
   a.ring(g,beige,0,0,.497,6.865,.093,36)
  }
  if(i>6&&i<=13){
   a.ring(g,iron,0,0,0,6.82,.527,24);
   a.ring(g,light,0,0,.37,6.434,.083,36);
  }
  for(let j=0;j<10;j++){
   const arc=a.group(g);arc.rotation.z=j*TAU/10;
   if(i%4===1){
    a.box(arc,patina,1.7,2.21,1.6,0,7.55,0);a.box(arc,light,.73,.77,.23,0,7.48,1).rotation.z=.785
   }
   const branch=a.group(arc,0,7.28,.48);
   branch.rotation.z=.184+.134*Math.cos(j*4.7+i*3);
   const len=2+4.46*r();
   a.cyl(branch,iron,.051,.698,len,0,len/2,0,9);
   a.cyl(branch,patina,.577,.759,.962,0,.5,0,9);
   a.cyl(branch,beige,.568,.59,.129,0,1.051,0,9);
   if(j%2===1)a.ball(branch,light,0,.218,.744,.137,.137,.102,6);
   if(j%2===0)a.cyl(branch,beige,.13,.541,1.551,0,-.773,.144,7)
  }
 }
 a.batch(root);return root
}
function coast(a){
 const root=a.group(),iron=a.solid(0x1d373e,.61,.45),cliff=a.lite(0x35484b),light=a.basic(0xffcc79),red=a.basic(0xff452a);
 const stone=stainedStone(),r=rng(991);
 const tower=a.group(root,-26,1,-31);
 for(let i=0;i<36;i++){
  const u=r()*TAU,x=Math.cos(u)*r()*29,z=Math.sin(u)*r()*29-4;
  a.cyl(tower,cliff,1.61+r()*5.54,4.841+r()*4,6+r()*9,x,-1,z,7).rotation.z=r()*.29
 }
 a.cyl(tower,stone,3.61,6.28,26,0,17,0,23);
 a.cyl(tower,0x83402e,4.64,4.92,3,0,19,0,23);
 a.cyl(tower,0x83402e,3.95,4.26,3,0,25,0,23);
 for(let y of [7,29.44,30.59,34.842])a.cyl(tower,iron,4.42,4.671,.597,0,y,0,21);
 for(let j=0;j<16;j++){
  const m=a.group(tower,0,0,0,j*TAU/16);
  a.cyl(m,iron,.13,.147,4.4,0,32.671,3.281);
  if(j%3===1)a.box(m,light,.75,1.66,.32,0,14.56,5.31)
 }
 a.cyl(tower,iron,.582,5.34,4.08,0,37.13,0,16);a.cyl(tower,iron,.084,.273,5.9,0,40,0);
 a.ball(tower,red,0,43,0,.259,.267,.268);
 a.cyl(tower,light,2.77,2.77,4.1,0,32.8,0,21);a.glow(tower,0xffb051,0,33,0,39,42,.87);
 const beam=a.moving(a.group(tower,0,32.686,0));
 const wings=lantern(a,tower,root,iron,light);
 for(let i=0;i<3;i++){
  const pos=[[-16,32,11],[24,54,-22],[29,21,-82]][i],g=a.group(root,pos[0],0,pos[2]);
  const h=pos[1];a.cyl(g,iron,.412,1.45,h,0,h/2,0,11);
  a.box(g,iron,12,.62,.649,0,h-5.4,0);
  for(let n of [-1,1]){
   a.rod(g,iron,[0,h-9,0],[5.92*n,h-5.4,0],.156);
   a.path(g,iron,[[0,h,0],[6*n,h-5.03,0],[10*n,h-17,-2.534],[14*n,0,-2]],.057,14);
   a.ball(g,red,n*6,h-5,0,.22);a.glow(g,0xff4b21,n*6,h-5,0,4,3,.73)
  }
  a.ball(g,red,0,h,0,.354);a.glow(g,0xff4b21,0,h,0,6,4,.85)
 }
 const ridges=[];
 for(let n=0;n<92;n++){
  const ang=n*2.399,d=385+169*r(),h=14+43*r()**1.42,rx=50+r()*87;
  ridges.push([144+d*Math.sin(ang),-4,-92+d*Math.cos(ang),rx,h,rx*.93])
 }
 for(let n=0;n<39;n++){
  const ang=n*2.4,d=12+21*r(),h=7+r()**1.31*23,rx=12+18*r();
  ridges.push([107+d*Math.sin(ang),-6,35+d*Math.cos(ang),rx,h,rx*.84])
 }
 for(let t of [[34,-33],[268,-241],[-58,-128],[384,-188],[81,-193],[144,248],[36,223],[-89,125],[278,159]]){
  for(let n=0;n<11;n++){
   const ang=n*2.4,d=15*r(),h=5+r()**1.77*27,rx=8+r()*14;
   ridges.push([t[0]+d*Math.sin(ang),-3,t[1]+d*Math.cos(ang),rx,h,rx*.91])
  }
 }
 headlands(a,root,ridges);
 for(let i=0;i<14;i++){
  const g=a.group(root,103+Math.sin(i*1.668)*26,0,35+Math.cos(i*1.258)*16,r()*PI);
  const h=15+r()*33;
  a.cyl(g,stone,2.1,5.79,h,0,h/2,0,8);a.cyl(g,iron,3.941,3.239,1.232,0,h,0,8);
  a.cyl(g,iron,.105,4.44,14,0,h+7,0,8);
  for(let k=0;k<8;k++){const e=a.group(g,0,0,0,k*TAU/8);a.box(e,k%2?red:light,.698,3,.201,0,h-3.54,2.26)}
 }
 a.batch(root);return {root,beam,wings}
}

function TideDecor(a,line){
 const station=makeStation(a),ancient=bellSanctum(a,line),coastal=coast(a),bottom=tidalPlain(a,line);
 return {coastal,ancient,station,bottom,update(l){
  const p=l.cam.position,d=l.d;
  station.visible=p.distanceToSquared(station.position)<220*220;
  ancient.visible=p.y<4&&l.d<1421;coastal.root.visible=p.y>-5;
  bottom.group.visible=p.y<4&&l.d<1421;if(bottom.group.visible)bottom.update(l.t);coastal.beam.rotation.y=l.t*.52;coastal.wings(l)
 }}
}


function seaCliffs(a,group,items,hue){
 const rng0=rng(566),geom=new T.IcosahedronGeometry(1,hue===187?2:1),p=geom.attributes.position;
 const tex=paint(512,512,(g,w,h)=>{
  for(let k=0;k<w;k++){
   g.fillStyle='hsl('+hue+' 22% '+(28+13*rng0()+5*Math.sin(k*.1))+'%)';g.fillRect(k,0,1,h)
  }
  for(let i=0;i<6500;i++){
   const x=rng0()*w,y=h*rng0();g.fillStyle=i%2?'#e1d7a72b':'#0a10186f';
   g.fillRect(x,y,rng0()*9,rng0()*46)
  }
  for(let k=0;k<160;k++){g.fillStyle='#00000048';g.fillRect(0,rng0()*h,w,rng0()*3)}
  grain(g,w,h,32)
 });
 for(let j=0;j<p.count;j++){
  let x=p.getX(j),y=p.getY(j),z=p.getZ(j),sc=1+.095*Math.sin(x*31+z*14)+.078*Math.cos(y*31+x*19)*Math.cos(x*28+z);
  const top=(1-Math.max(0,y)*.19)*sc;
  p.setXYZ(j,x*top+.16*y,sc*y*(.98-.177*x)+.128*Math.sin(y*7+x*23),z*top);
 }
 geom.computeVertexNormals();
 const surf=new T.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:.12,color:hue===187?0x9bb2ac:0x6a8d95,roughness:.615,metalness:.163});
 return a.instances(group,geom,surf,items.length,(o,i)=>{
  const [x,y,z,w,h,d]=items[i];o.position.set(x,y,z);o.rotation.set((rng0()-.5)*.22,i,.21*rng0());o.scale.set(w,h,d);return new T.Color().setHSL(.523,.144,.63+.273*rng0())
 })
}
function tidalPlain(a,line){
 const under=a.group(),r=rng(193);
 const floorGeo=new T.PlaneGeometry(803,706,112,112);floorGeo.rotateX(-PI/2);
 const v=floorGeo.attributes.position;
 for(let i=0;i<v.count;i++){
  const x=v.getX(i),z=v.getZ(i),q=Math.sin(.082*x+.07*z)*2.55+6.87*Math.cos(.08*z-.067*x)+3.33*r();
  v.setY(i,q)
 }
 floorGeo.computeVertexNormals();const stone=stainedStone();stone.map.repeat.set(23,24);stone.color.setHex(0x1c656d);
 a.mesh(under,stone,floorGeo,131,-121,-300);
 const dark=a.lite(0x072a31),rocks=[],coral=[];
 const p=new T.Vector3();
 const guard=Array.from({length:204},(_,i)=>line.at(152+i*3.84).p);
 for(const leg of line.pointsOfChoice[1].legs)for(let i=0;i<leg.length;i+=2.5)guard.push(leg.at(leg.mToStation(i)).p);
 for(let n=0;n<720;n++){
  const b=line.at(mix(171,875,r())),dir=V(b.f.z,0,-b.f.x).normalize(),d=(r()>.5?-1:1)*(13+71*r());
  p.copy(b.p).addScaledVector(dir,d);
  const h=clamp(20+r()*53,5,93),w=3+8*r();
  if(guard.some(o=>o.y<-105+h*1.31&&(p.x-o.x)**2+(p.z-o.z)**2<(w*1.32+h*.17+4.44)**2))continue;
  rocks.push([p.x,-114,p.z,w,h,w*.84]);
  if(n%2===0)coral.push({rock:rocks.length-1,w,h})
 }
 const clusters=seaCliffs(a,under,rocks,194);
 reefFans(a,under,clusters,coral);
 const pillars=[];
 for(let i=0;i<140;i++){
  let h=line.at(177+r()*681),pt=h.p.clone().addScaledVector(h.r,(r()-.5)*125);
  if(pt.distanceTo(h.p)<8)continue;
  let y=Math.min(-12,pt.y-9.51-r()*15);
  pillars.push([pt.x,y,pt.z,2+r()*3.52,(r()-.5)*.046]);
 }
 a.instances(under,new T.CylinderGeometry(1,1.35,1,7),dark,pillars.length,(o,i)=>{
  const [x,y,z,sz,rot]=pillars[i];o.position.set(x,(-121+y)/2,z);o.scale.set(sz,y+121,sz);o.rotation.z=rot
 });
 a.instances(under,new T.CylinderGeometry(1,1,1,7),a.basic(0x3cdbc9),pillars.length,(o,i)=>{
  const [x,y,z,sz,rot]=pillars[i];o.position.set(x-Math.sin(rot)*(121+y)*.5,y-.356,z);o.scale.set(sz*1.04,.166,sz*1.04);o.rotation.z=rot
 });
 const light=paint(256,256,(g,w,h)=>{
  for(let k=0;k<256;k++){
   let x=r()*w,g0=g.createLinearGradient(x,0,x,h);
   const v=Math.min(.29,r()*.14).toFixed(2);
   g0.addColorStop(0,'#00000000');g0.addColorStop(.29,'rgba(77,223,245,'+v+')');
   g0.addColorStop(.57,'rgba(145,241,248,'+v*.47+')');g0.addColorStop(1,'#00000000');g.fillStyle=g0;g.fillRect(x,0,1+r()*11,h)
  }
 });
 const mat=new T.MeshBasicMaterial({color:0x8eeefa,map:light,opacity:.113,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide});
 for(let j=0;j<31;j++){
  const h=line.at(230+18.72*j);
  const c=a.cyl(under,mat,5+r()*6,17+r()*6,126,h.p.x+(r()-.5)*76,-42,h.p.z+(r()-.5)*60,13,true);
  c.rotation.z=.285
 }
 const medusae=a.group(under),moods=[];
 const jellyMat=new T.MeshStandardMaterial({color:0xc3fff6,emissive:0x058889,side:T.DoubleSide,transparent:true,opacity:.64,depthWrite:false});
 const cap=new T.SphereGeometry(1,18,8,0,TAU,0,1.61);
 for(let i=0;i<25;i++){
  const h=line.at(i<16?472+i*12.7:214+i*8.7),s=r()<.5?1:-1,pt=h.p.addScaledVector(h.r,s*(5.7+17*r()));
  const bell=a.group(medusae,pt.x,pt.y+(r()-.5)*22,pt.z),sz=.534+r()**2*1.55;
  const top=a.mesh(bell,jellyMat,cap,0,0,0);
  a.ball(bell,a.basic(0x80f8ee),0,.269,0,.41,.45,.41,9);
  a.ring(bell,a.basic(0x8cfff1),0,0,0,.946,.037,16).rotation.x=-PI/2;
  for(let j=0;j<7;j++){
   const u=j*TAU/7,x=.57*Math.cos(u),z=.54*Math.sin(u);
   a.path(bell,a.basic(j%2?0x3e9499:0x499daa),[[x,0,z],[x*1.1,-1,z*.73],[x*.57,-1.82,z*.95],[x*.85,-2.45-r()*2,z]],.021,11,4)
  }
  a.batch(bell);moods.push({bell,base:bell.position.y,sz,top})
 }
 const shoals=[];
 const fishTail=new T.MeshBasicMaterial({color:0x093642,side:T.DoubleSide});
 const fishBody=new T.MeshPhongMaterial({color:0x6893a3,specular:0xbed5da,shininess:13});
 for(let k=0;k<10;k++){
  const h=line.at(224+k*66),center=h.p.clone().addScaledVector(h.r,(k%2?-1:1)*(12+r()*18));
  const shoal=a.group(under,center.x,center.y+5,center.z,.7*k);
  const cloud=Array.from({length:67},()=>[r()*22-11,6*r()-3,8*r()-4,r()*.401+.35]);
  for(let j=0;j<2;j++)a.instances(shoal,j?new T.ConeGeometry(1,1,3):new T.SphereGeometry(1,7,4),j?fishTail:fishBody,cloud.length,(o,i)=>{
   let [x,y,z,len]=cloud[i];o.position.set(x-(j?len:0),y,z);
   if(j){o.rotation.z=-PI*.5;o.scale.set(.51*len,.728*len,.071*len)}else o.scale.set(len,len*.32,len*.236)
  });
  shoals.push({shoal,center})
 }
 return {group:under,update(t){
  for(let [i,f] of moods.entries()){
   f.bell.position.y=f.base+2*Math.sin(t*.53+i);f.bell.scale.setScalar(f.sz);f.bell.rotation.z=.24*Math.cos(i*4+t*.81);
   f.top.scale.y=.9+.19*Math.sin(t*2.1+i)
  }
  for(let [i,f] of shoals.entries()){
   const ph=i*1.01-t*.22;
   f.shoal.position.copy(f.center).add(V(-16*Math.sin(ph),3*Math.sin(t*.52+i),16*Math.cos(ph)));
   const far=f.shoal.position.distanceToSquared(a.cam.position);
   const rise=1-smooth((Math.sqrt(far)-17)/25);
   f.shoal.position.y+=rise*25.81;
   f.shoal.rotation.y=-ph+rise*.467;f.shoal.rotation.z=rise*.224
  }
 }}
}

// Derive a real attachment point for each coral fan from the transformed basalt
// crown. The previous approximation followed its axis and could leave gaps.
function reefFans(a,under,rocks,coral){
 const parent=new T.Group(),r=rng(48253),mx=new T.Matrix4(),pos=rocks.geometry.attributes.position;
 let v=0;
 for(let i=1;i<pos.count;i++)if(pos.getY(i)>pos.getY(v))v=i;
 const tip=V().fromBufferAttribute(pos,v),origin=V();
 const mat=new T.MeshBasicMaterial({vertexColors:true});
 const branch=(p,q,u,z)=>filament(a,parent,mat,[[...p,u],[...q,z]],1,4);
 branch([0,-.21,0],[.021,.936,.021],.084,.023);
 for(let s of [-1,1])for(let i=0;i<5;i++){
  let y=.129*i+.172,x=s*(.441-i*.067),z=r()*.096-.047;
  const mid=[x*.79,y+.144,z],end=[x,y+.356,z+.046];
  branch([0,y,0],mid,.044,.032);branch(mid,end,.034,.011);
  for(let j=0;j<2;j++){
   const o=mid.map((n,k)=>mix(n,end[k],j*.45));
   branch(o,[o[0]+s*(j?.112:-.066),o[1]+.15,o[2]-.06],.024,.009)
  }
 }
 a.batch(parent);
 const geo=parent.children.find(x=>x.isMesh).geometry,front=geo.attributes.position,colors=new Float32Array(front.count*3);
 for(let j=0;j<front.count;j++){
  const y=smooth(front.getY(j)/1.08);
  colors.set([.12+y*.71,.12+y*.99,.142+y*1.1],j*3)
 }
 geo.setAttribute('color',new T.BufferAttribute(colors,3));
 a.instances(under,geo,mat,coral.length,(o,i)=>{
  const {rock,h,w}=coral[i];
  rocks.getMatrixAt(rock,mx);origin.copy(tip).applyMatrix4(mx);
  const k=.67+2.81*r()+w*.26;
  o.position.copy(origin);o.position.y-=.1;o.rotation.set((r()-.5)*.416,TAU*r(),(r()-.5)*.49);o.scale.set(k,k*1.31,k*.703);
  return new T.Color().setHSL(i%7===0?.067:.456+r()*.09,.767,.47+r()*.22)
 })
}

;

// ---- ghostwater ----
// The passengers see light displaced by something too large to resolve.
// A participating volume is sampled along the eye ray in its local frame.
// It keeps parallax from the rear seat; there is deliberately no surface,
// skeleton, skin, head, or collision geometry behind it.
function brume(l,parent,variant,xyz,dimensions,cold,warm,seed,factor=1){
 const phase=l.gulf||= {time:{value:0},strength:{value:0},quake:{value:0},flicker:{value:1}};
 const u={cloud:{value:l.sky.rip},age:phase.time,signal:phase.strength,shock:phase.quake,
  vivid:phase.flicker,weight:{value:factor},seed:{value:seed},mode:{value:variant},
  mist:{value:new T.Color(cold)},seam:{value:new T.Color(warm)}};
 const material=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,side:T.FrontSide,
  vertexShader:`
   varying vec3 at,eye;
   varying float dist;
   void main(){
    eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
    at=position*2.;eye*=2.;
    vec4 p=modelViewMatrix*vec4(position,1.);
    dist=length(p.xyz);
    gl_Position=projectionMatrix*p;
   }`,fragmentShader:`
   varying vec3 at,eye;
   varying float dist;
   uniform sampler2D cloud;
   uniform float age,seed,weight,mode,signal,shock,vivid;
   uniform vec3 mist,seam;
   float band(float a,float size){return exp2(-abs(a)*size);}
   void main(){
    vec3 ray=normalize(at-eye);
    vec3 reach=(vec3(1.0001)-sign(ray)*at)/max(vec3(.00001),abs(ray));
    float depth=min(min(reach.y,reach.x),reach.z);
    float dl=min(depth,3.22)/13.;
    float time=age*.48+seed*.46;
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    vec3 pos=at+ray*dl*(.173+.57*noise);
    float mass=0.;vec3 col=vec3(0.);
    // Dark atmosphere, streak flow, broken outlines, free-running eddies.
    float sing=.14+.127*cos(time*2.23)+signal*.52+shock*.566;
    float size=1.+.041*sin(seed+.98*time)+.043*signal;
    float separation=smoothstep(.82,1.5,max(max(abs(eye.x),abs(eye.y)),abs(eye.z)));
    float nearFade=smoothstep(.13,.816,dist);
    float farFade=1.-smoothstep(201.,391.,dist);
    for(int j=0;j<13;j++){
     float fall=1.-smoothstep(.691,.999,max(max(abs(pos.x),abs(pos.y)),abs(pos.z)));
     vec3 q=pos*size;
     float c=cos(seed+q.z*.66+time*.198),s=sin(seed+q.z*.66+time*.198);
     vec2 sw=mat2(c,-s,s,c)*q.xy;
     vec2 st=vec2(.217*sw.x+.104*q.z,.162*sw.y-.127*q.z)+seed*.418+vec2(.023,-.039)*time;
     vec3 tide=texture2D(cloud,st).rgb;
     vec2 wind=vec2(.08*sin(q.y*5.+time),.16*cos(q.x*2.+time*.6));
     vec2 uv=q.xy+vec2(q.z*.61,-q.z*.47)+wind+.226*(tide.bg-.5);
     vec3 f=texture2D(cloud,uv*vec2(.783,.334)+.071*seed+vec2(-.036,.141)*time).rgb;
     float swirl=(tide.b-.5)*.61+(f.b-.5)*.32;
     q.x+=.331*(tide.b-.462);q.y+=.221*(f.b-.498);
     float flow=sin(q.x*7.772+q.z*4.+time);
     float view=0.,haze=0.,current=0.,distal=1.;
     if(mode<.5){
      // The submerged fault. A stripe of cold water folds over the rails.
      q.y-=.171*flow+.169*sin(time+q.x*3.);q.z+=.22*cos(q.x*3.+time);
      view=length(q*vec3(.813,1.184,1.114))-.671;
      current=band(q.y+.071*sin(9.*q.x+time)+.16*swirl,29.);
     }else if(mode<1.5){
      // A horizontal cut in the night sky. Never a solid wing.
      q.y+=.19*cos(4.778*q.x+time*1.19)+.126*flow+.12*q.x;
      view=length(q.yz*vec2(1.394,.718))-.57+.451*abs(q.x);
      current=band(.027+q.y+.307*swirl+.041*sin(21.*q.x),77.);
      distal=.69+.31*cos(q.x*81.+q.z*13.+sin(5.*q.x+time)*4.);
     }else if(mode<2.5){
      // A hollow lens. Particles orbit an empty centre.
      float disc=length(q.xy*vec2(1.02,.957));float spin=atan(q.y,q.x);
      float circle=.533+.056*cos(5.*spin+q.z*3.11-time*.69);
      view=length(vec2(disc-circle,q.z*.65))-.235;
      current=band(disc-.47+.045*sin(16.*spin+time+q.z),37.);
      haze=1.-smoothstep(.08,.61,length(q*vec3(1.19,1.19,.819)));
      distal=.43+.61*pow(.5+.5*cos(spin*28.+time*3.+8.*q.z),2.);
     }else if(mode<3.5){
      // An inverted aurora reflected in the depths.
      q.y+=.34*cos(q.x*2.71+q.z*2.018+time*.31);
      float wave=q.x+.25*q.z+.111*sin(4.21*q.y+time);
      view=length(q.xy*vec2(.956,1.22))-.589+.37*abs(q.z);
      current=band(sin(18.5*wave+swirl+time*.71)*.18,31.)*smoothstep(-.594,.33,q.y);
      distal=.26+.71*smoothstep(.235,.683,tide.b);
     }else if(mode<4.5){
      // Rising plumes of unlit air at the platform and on the roof line.
      q.x+=.122*sin(7.*q.y+time*2.)-.175*q.y;
      q.z+=.139*cos(8.5*q.y-time);
      view=length(q.xz*vec2(1.29,1.111))-.58+.287*abs(q.y);
      current=band(q.x+q.y*.253+.172*swirl,41.)*max(0.,1.-abs(q.y));
     }else{
      // A vast break in the weather. Dark rain eats the skyline from above.
      float climb=.28*q.y+.18*cos(6.01*q.x+time*.713);
      view=length(q.xz*vec2(.91,.882))-.43-climb;
      current=band(sin(q.x*37.618+5.*swirl-.99*q.y)*.47,37.)*(.42+.51*tide.g);
      distal=mix(.31,1.,smoothstep(-.731,.432,q.y));
     }
     float fog=view+.68*swirl;
     float core=1.-smoothstep(-.171,.209,fog);
     float plume=band(fog+.026,12.);
     float feather=band(fog+.11*(f.b-.5),56.)*pow(.31+.62*tide.r,2.);
     float glitter=band(view+.21*swirl,34.)*(.12+.93*smoothstep(.39,.84,f.b));
     float bright=distal*(.317+sing*.311)*plume*plume+(feather*.794+current*core*.448+glitter*.553)*vivid;
     float density=(core*(.76+.466*tide.b)+.218*plume+.91*haze)*fall;
     vec3 light=vec3(.0017,.0042,.0073)*density;
     light+=mist*(.52*bright+.134*plume*core*distal)+seam*(pow(max(0.,bright),3.)*.78+current*(.127+.372*shock)*core);
     // front-to-back Beer attenuation
     col+=(1.-mass)*light*dl*2.22*fall;
     mass+=(1.-mass)*(1.-exp(-density*dl*(2.78+.936*sing)));
     pos+=ray*dl;
     if(mass>.979)break;
    }
    if(mass<.006)discard;
    gl_FragColor=vec4(col/max(.142,mass),clamp(weight*mass*nearFade*separation*farFade,0.,.994));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
 const field=l.mesh(parent,material,l.cache('vacuum',()=>new T.BoxGeometry(1,1,1)),...xyz);
 field.scale.set(...dimensions);field.castShadow=field.receiveShadow=false;
 field.renderOrder=2;
 field.userData.mistOnly=true;return {field,u}
}
// Luminous current lines. Curves rise out of the volume at different depths;
// the eddy travels along the length before it dissolves into fog.
function aurora(l,group,pos,size,color,id=3,count=36,vertical=false){
 const fixed=rng(877314+Math.floor(613*id)),verts=[],address=[],seed=[];
 for(let i=0;i<count;i++){
  let a=fixed()*6.283,b=fixed()*2-1,c=fixed(),d=fixed();
  for(let j=0;j<46;j++)for(let k=0;k<2;k++){
   const h=(j+k)/46;address.push(h,a,b,d);seed.push(c);
   const t=(h-.5)*1.91,z=.16*Math.sin(t*5+a)+b*.451;
   const y=.267*b+.254*Math.sin(t*(2+c)+a*.36)+d*.014;
   if(vertical)verts.push(y,-t,z);else verts.push(t,y,z)
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('trail',new T.Float32BufferAttribute(address,4));geo.setAttribute('speed',new T.Float32BufferAttribute(seed,1));
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  uniforms:{clock:l.gulf.time,salt:{value:id},hue:{value:new T.Color(color)},upwards:{value:Number(vertical)},pressure:l.gulf.strength,strength:{value:1},mist:{value:l.sky.rip}},
  vertexShader:`
   uniform float clock,salt,upwards,pressure;
   uniform sampler2D mist;attribute vec4 trail;attribute float speed;
   varying float light;
   void main(){
    float t=clock*(.51+.17*speed)+salt;
    vec3 p=position;float u=trail.x;
    vec2 n=texture2D(mist,vec2(.46*u-t*.077,speed*.081+trail.z*.003+salt*.127)).br;
    float loop=sin(9.4*u-t*1.34+trail.z);
    float climb=sin(3.*u+trail.z*1.17+t*.676);
    vec3 curl=vec3((.266*loop+.17*climb)*(u+.188)+.043*sin(33.*u-t),.164*sin(6.*u+t+trail.z)+.232*climb-.22*abs(2.*u-1.),.097*sin(t+u*9.31+trail.y));
    p+=curl*vec3(.42+.91*upwards,1.-.79*upwards,1.)+vec3(n.x-.5,n.y-.5,n.x-.5)*vec3(.126,.169,.2);
    float fade=pow(max(0.,sin(u*3.141593)),.58);
    float lane=pow(.5+.5*sin(u*6.283*2.6-t*1.9+trail.y),11.);
    light=fade*(.066+.573*lane)*(.16+trail.w*trail.w)*(.37+1.21*n.x+.78*pressure);
    vec4 view=modelViewMatrix*vec4(p,1.);
    light*=smoothstep(.544,2.43,length(view.xyz))*(1.-smoothstep(172.,317.,length(view.xyz)));
    gl_Position=projectionMatrix*view;
   }`,fragmentShader:`
    uniform vec3 hue;uniform float strength;varying float light;
    void main(){
     gl_FragColor=vec4(hue,light*strength);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`});
 const ribbons=l.set(new T.LineSegments(geo,mat),group,...pos);
 ribbons.scale.set(...size);ribbons.renderOrder=3;return ribbons
}

// A hollow eddy around a moving coordinate. All parts remain at measurable
// world positions; the reticle projects the same nodes the lights occupy.
function ghostMark(l,parent,name,pt,radius,hue,type=1,salt=.46){
 const node=l.group(parent,...pt);
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,
  uniforms:{age:l.gulf.time,gain:l.gulf.strength,tidal:l.gulf.quake,hue:{value:new T.Color(hue)},sigil:{value:type},
    id:{value:salt},pattern:{value:l.sky.rip},strength:{value:1}},
  vertexShader:`
   varying vec3 eye,front;
   void main(){front=position;eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
   uniform float age,sigil,id,gain,tidal,strength;
   uniform vec3 hue;uniform sampler2D pattern;varying vec3 eye,front;
   void main(){
    vec3 ray=normalize(front-eye);
    vec3 near=eye-ray*dot(eye,ray);
    float dist=length(near);
    if(dist>.994)discard;
    float t=age*.84+id*6.;
    // normal to the ray gives a volumetric halo, not a camera-aligned plane
    vec3 horizon=normalize(cross(ray,vec3(.151,1.,.049)));
    vec3 top=cross(horizon,ray);
    vec2 p=vec2(dot(horizon,near),dot(top,near));
    float a=atan(p.y,p.x);
    float n=texture2D(pattern,p*vec2(.752,.31)+vec2(id,-.133*t)).b;
    float v=texture2D(pattern,vec2(sin(a),cos(a))*.41+vec2(.617+.13*dist,.091*t)).b;
    float d=dist+.062*(n-.491)+.086*(v-.5);
    float line=.52+.047*cos(t*2.-a*3.)+.042*sin(6.*a+t*2.);
    float emission=0.,alpha=0.,c=0.;
    if(sigil<.5){
     float f=abs(d-line);
     emission=exp(-13.*f)*(.384+3.31*v*v)+.86*exp(-69.*f)+.752*exp(-29.*abs(d-.276));
     alpha=1.-smoothstep(.399,.799,d);
     c=pow(max(0.,sin(a*57.+n*21.+t*1.9)),6.)*smoothstep(.26,.482,d)*(1.-smoothstep(.461,.791,d));
     emission+=c*1.27;
    }else if(sigil<1.5){
     float slit=abs(p.x-.057*sin(6.*p.y+t)+.076*(n-.5))+.197*abs(p.y);
     emission=2.046*exp(-9.48*slit)+.49*exp(-57.*abs(dist-.279-.073*v))+.437*exp(-4.*dist);
     alpha=1.-smoothstep(.06,.761,d);
     c=exp(-114.*slit);
    }else if(sigil<2.5){
     float e=d-.051*sin(11.*a+t)*sin(d*7.-t);
     emission=.218*exp(-29.*abs(dist-.68))+.37*exp(-43.*abs(e-.436))+2.83*exp(-6.*d);
     c=1.-smoothstep(.01,.196,d);
     alpha=1.-smoothstep(.13,.637,d);
    }else if(sigil<3.5){
     // A long rip ending in two bright corners. Parallel bands drift apart.
     float taper=max(.0,1.-p.x*p.x*1.32);
     float b=p.y+.156*p.x-.044*sin(t*1.24+7.*p.x)+.087*(n-.5);
     float h=abs(b)-taper*taper*(.207+.043*sin(t*1.37)+.053*v);
     float wind=abs(b+.019*cos(17.*p.x-t*1.53)+.133*(n-.5));
     alpha=(1.-smoothstep(-.13,.142,h))*taper;
     emission=(exp(-13.*abs(h))*.823+exp(-64.*abs(h))*.737+exp(-43.*abs(h+.113-.061*v))*.561)*taper;
     emission+=exp(-11.*wind)*.618*pow(1.-clamp(abs(p.x),0.,1.),2.);
     c=exp(-103.*wind)*taper+pow(max(0.,cos(81.*p.x+8.*v-2.*t)),6.)*.641*exp(-18.*abs(h));
    }else if(sigil<4.5){
     // Droplets of cold light hang on loosely wound eddies.
     vec2 z=p*vec2(1.008,1.19)+.104*(n-.5);
     float s=sin(a*3.+length(z)*13.-.79*t+5.37*v)*.5+.5;
     float arc=abs(length(z)-.52-.261*s);
     float knot=.23+.061*sin(7.*a+dist*21.+t);
     alpha=.71*exp2(-3.01*length(z));
     emission=(.761*pow(s,8.)+.415*pow(s,2.))*exp(-3.61*d)+.831*exp(-36.*abs(length(z)-knot))+.283*exp(-31.*arc);
     c=pow(s,11.)*exp(-4.*d)+.468*exp(-61.*abs(length(z)-knot));
    }else if(sigil<5.5){
     // The chime vibrates vertically through an almost black sheet.
     float x=p.x+sin(t+p.y*6.)*.046+.062*(n-.5);
     float stream=fract(x*16.+t*.127),range=abs(x)-.498+.072*v;
     float stagger=.62+.38*sin(floor(x*16.+t*.127)*96.36+2.);
     float peak=abs(p.y+.15-.2*cos(x*4.26))-.574*stagger;
     float k=1.-smoothstep(-.04,.083,max(peak,range));
     float string=exp(-9.*abs(stream-.5))*k;
     c=string*(.523+.478*cos(9.27*p.y-1.29*t+v))*.747;
     emission=string*(.386+1.18*stagger)+.711*exp(-5.68*abs(x))*exp(-3.46*abs(peak))+.36*k*exp(-32.*abs(peak));
     alpha=.627*exp(-4.*abs(x))*(1.-smoothstep(.311,.811,abs(p.y)))+.24*k;
    }else{
     // Folded phosphor fans bend open with the pressure wave.
     float spread=.8*(.746+.18*sin(t*.61));
     float fold=abs(p.x)+.107*(n-.5),tri=abs(p.y+.084-.051*sin(t*.41))+.466*fold;
     float edge=abs(tri-.391*spread+.047*sin(t+11.*fold));
     float rays=pow(max(0.,cos(24.*a-v*2.+5.*dist-t*.53)),6.);
     emission=exp(-31.*edge)*(.471+.55*v)+.651*exp(-7.1*d)+rays*.726*(1.-smoothstep(.34,.56,tri));
     alpha=(1.-smoothstep(.214,.426,tri))*.614;
     c=exp(-89.*edge)+rays*.321*exp(-4.*abs(tri-.217));
    }
    float flare=.27+gain*.39+.44*tidal;
    vec3 color=hue*emission*(.456+.44*v+flare)+vec3(1.,.846,.657)*c*(.97+.4*tidal);
    color+=vec3(.002,.006,.009);
    float opacity=clamp(.86*alpha+.54*emission,0.,1.)*smoothstep(1.,1.741,length(eye))*(1.-smoothstep(.831,.981,dist));
    gl_FragColor=vec4(color,opacity*strength);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
 const fire=l.mesh(node,mat,l.cache('unlit-space',()=>new T.SphereGeometry(1,24,17)));
 fire.scale.setScalar(radius);fire.receiveShadow=false;fire.renderOrder=4;fire.userData.mistOnly=true;
 const mark={name,node,local:V(),mat};return mark
}
function smokeScatter(l,parent,xyz,ranges,tint,count,id=1637){
 const n=count,pos=new Float32Array(n*3),run=new Float32Array(n*2),r=rng(id);
 for(let i=0;i<n;i++){
  const d=.19+.809*r(),ang=r()*TAU;
  pos[i*3]=d*Math.cos(ang);
  pos[i*3+1]=d*Math.sin(ang)*(.273+.651*r());
  pos[i*3+2]=1.73*(r()-.5);
  run[i*2]=r();run[i*2+1]=31*r()
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('phase',new T.BufferAttribute(run,2));
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  uniforms:{seconds:l.gulf.time,pressure:l.gulf.strength,dye:{value:new T.Color(tint)},soften:l.gulf.flicker},
  vertexShader:`
   uniform float seconds,pressure;
   attribute vec2 phase;
   varying float flick;
   void main(){
    float t=seconds*(.166+.211*phase.x)+phase.y;
    float k=sin(t+position.y*.61);float w=cos(t+position.y*.61);
    vec3 p=position+vec3(.083*cos(t*1.11),.09*sin(1.514*t),.172*cos(t+position.x));
    p.xy=mat2(k,w,-w,k)*p.xy;
    vec4 v=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*v;
    gl_PointSize=clamp((46.+phase.x*212.)/max(1.,-v.z),1.16,7.3);
    flick=.063+(.43+.614*pressure)*pow(max(0.,cos(t*4.4+phase.y)),4.);
    flick*=smoothstep(.971,4.12,-v.z)*(1.-smoothstep(156.,289.,-v.z));
   }`,
  fragmentShader:`
   uniform vec3 dye;varying float flick;uniform float soften;
   void main(){
    float s=length(gl_PointCoord*2.-1.);
    gl_FragColor=vec4(dye,(1.-smoothstep(.231,.963,s))*flick*soften);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
 const sparks=l.set(new T.Points(geo,mat),parent,...xyz);sparks.scale.set(...ranges);sparks.renderOrder=5;return sparks
}

;

// ---- shoal ----
// Pulses in cold water, and additional lights when the observer loses SAN.
function singingBell(l){
 const root=l.group();
 brume(l,root,2,[0,3,-4],[72,66,42],0x236b70,0x83ffcb,6.18,1);
 brume(l,root,3,[2,-7,1],[39,58,38],0x18334c,0x72cde3,21.3,.668);
 aurora(l,root,[0,-13,6],[27,43,11],0x51d3b6,4.34,57,true);
 smokeScatter(l,root,[0,2,11],[25,30,11],0x99ffd2,421,1376);
 const marks=[
  ghostMark(l,root,'深水暖灯',[0,7.04,20],4.27,0xffaf62,2),
  ghostMark(l,root,'琥珀漩涡',[-4.87,1.46,13.87],8.24,0xeab656,4),
  ghostMark(l,root,'螺旋尾光',[11.6,2.1,2.81],4.917,0x81f8cf,1)
 ];
 const shadows=Array.from({length:3},(_,i)=>{
  const node=l.group(),vapour=brume(l,node,i===0?1:4,[0,0,0],[78,64,34],0x378992,0x99fadc,i+3,.79);
  return {node,vapour,amount:0}
 });
 return {root,marks,shadows,update(l,t){
  const d=l.d,sea=l.cam.position.y<1,u=smooth((d-482)/179);
  root.visible=sea&&d>327&&d<796;
  if(root.visible){
   root.position.set(201-18*u,-42+3.1*Math.sin(.589*t)+14.8*u,-453+6.7*Math.cos(.316*t));
   root.rotation.set(.16-.069*Math.sin(t*.415),-1.137+u*1.47,.213*Math.sin(.348*t),'YXZ');
   root.scale.y=1+.048*Math.sin(t*.59)
  }
  const v=l.report,j=l.cam.position,cleared=d<153||d>1580;
  for(const [i,k] of shadows.entries()){
   const stress=!cleared&&v?.on&&pref.scare?v.disorder:0;
   k.amount=damp(k.amount,smooth((stress-.235-i*.207)/.225),1.6,l.realDt||0);
   k.node.visible=k.amount>.006;if(!k.node.visible)continue;
   const A=.072*t+1.572+i*2.247,dist=sea?51+i*2.91:89+i*21;
   const h=mix(sea?7:17,sea?27:57,(Math.sin(.34*t+i)+1)*.5);
   k.node.position.set(j.x+dist*Math.sin(A),sea?Math.min(-20,j.y+h):Math.max(46,j.y+h),j.z+dist*Math.cos(A));
   k.node.rotation.set(.229,-2.83+A,.14*Math.sin(A*2.4+i),'YXZ');
   k.node.scale.setScalar((sea?.887:1.903)*(1+i*.174));k.vapour.u.weight.value=k.amount*.558
  }
 }}
}

;

// ---- beasts ----
// Structural splines, corals and the hallucinated wall lights of the hall.
function filament(a,group,m,knots,n=28,v=9,squash=1,flute=0){
 const curve=new T.CatmullRomCurve3(knots.map(k=>V(...k.slice(0,3))));
 const vec=[],uv=[],idx=[],ns=curve.computeFrenetFrames(n,false);
 let length=[0],total=0;
 for(let j=1;j<knots.length;j++){total+=curve.points[j].distanceTo(curve.points[j-1]);length.push(total)}
 for(let j=0;j<=n;j++){
  const t=j/n,C=curve.getPointAt(t),A=ns.normals[j],B=ns.binormals[j],s=t*total;
  let q=0;
  while(q<knots.length-2&&length[q+1]<s)q++;
  const rad=mix(knots[q][3],knots[q+1][3],clamp((s-length[q])/(length[q+1]-length[q]||1)));
  for(let k=0;k<=v;k++){
   const ang=k/v*TAU,rr=rad*(1+flute*(.057*Math.sin(j*1.32)+.093*Math.cos(ang*5.0+j*.11)));
   const p=C.clone().addScaledVector(A,Math.cos(ang)*rr).addScaledVector(B,Math.sin(ang)*rr*squash);
   vec.push(p.x,p.y,p.z);uv.push(k/v,t);
   const i=j*(v+1)+k;
   if(k<v&&j<n)idx.push(i,i+1,i+v+1,i+v+1,i+1,i+v+2)
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(vec,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);
 geo.computeVertexNormals();
 const norm=geo.attributes.normal;
 for(let i=0;i<=n;i++){
  const j=i*(v+1),s=V().fromBufferAttribute(norm,j).add(V().fromBufferAttribute(norm,j+v)).normalize();
  for(const t of [j,j+v])norm.setXYZ(t,s.x,s.y,s.z)
 }
 return a.mesh(group,m,geo)
}
function irisTexture(){
 return paint(512,512,(c,w,h)=>{
  const r=rng(3775);
  c.translate(w/2,h/2);let grd=c.createRadialGradient(0,0,7,0,0,255);
  for(let [x,col] of [[0,'#8d3108'],[.45,'#ffe895'],[.64,'#ffb132'],[.88,'#974521'],[1,'#341610']])grd.addColorStop(x,col);
  c.fillStyle=grd;c.fillRect(-256,-256,512,512);
  for(let n=0;n<1320;n++){
   c.rotate(TAU/1320);c.strokeStyle=n%2?'rgba(66,35,4,'+r()*.59+')':'rgba(255,253,182,'+r()*.68+')';c.lineWidth=r()*3.84+.46;c.beginPath();c.moveTo(49+r()*121,0);c.quadraticCurveTo(162,7*r(),179+79*r(),2.44);c.stroke()
  }
  c.beginPath();c.moveTo(0,-209);c.bezierCurveTo(-69,-54,-43,104,0,209);c.bezierCurveTo(43,93,69,-54,0,-209);c.closePath();
  c.shadowColor='#361907';c.shadowBlur=28;c.fillStyle='#080908';c.fill();c.shadowBlur=0;
  c.fillStyle='#fcf9da9d';c.beginPath();c.ellipse(59,-126,53,16,-.36,0,TAU);c.fill();
  c.beginPath();c.arc(16,-107,9,0,TAU);c.fill();c.beginPath();c.arc(112,-83,13,0,TAU);c.fill();
  grain(c,w,h,27)
 })
}
function abyssEye(a,m,parent,x,y,z,rad,yaw=0,bank=0,tilt=0){
 const base=a.group(parent,x,y,z,yaw);a.moving(base);base.rotation.order='YXZ';base.rotation.z=bank;base.rotation.x=tilt;base.scale.setScalar(rad);
 const opening=a.group(base),skin=a.group(base),pupil=a.group(opening);
 a.ball(opening,m.ink,0,0,-.198,1.47,1.019,.594,31);
 const roughWhite=a.solid(0x503221,.29,.1);a.ball(opening,roughWhite,0,0,-.086,1.196,.953,.556,36);
 const mat=a.mat('optical',()=>new T.MeshBasicMaterial({map:irisTexture(),color:0xffefda}));
 const disc=new T.RingGeometry(.001,.862,72,15);
 const dp=disc.attributes.position;
 for(let i=0;i<dp.count;i++){const px=dp.getX(i),py=dp.getY(i);dp.setZ(i,.597-.362*(px*px+py*py))}
 disc.computeVertexNormals();
 a.mesh(pupil,mat,disc);
 a.glow(opening,0xff9d33,0,.14,.665,3.2,2.78,.18);
 for(let s of [-1,1])for(let j=0;j<3;j++){
  const points=[];
  for(let i=0;i<=14;i++){
   const u=(i-7)/7,k=Math.sin(i*PI/14)**.674;
   points.push([1.57*u+s*.047*j,s*(.071+k*(.765+j*.246))+u*.079,.26+.075*k-.23*j-.37*u*u,(.02+.212*k)*(j===0?.67:1.11)])
  }
  filament(a,skin,j===1?m.armor:j===2?m.flesh:m.tan,points,30,9,.78,.52)
 }
 a.batch(skin);
 return {base,opening,pupil,skin,focus:V(),blink:0,
  tick(time,n){
   this.focus.copy(a.cam.position);base.worldToLocal(this.focus).normalize();
   const v=this.focus;const o=opening.scale.y=clamp(Math.abs((time*.29+n*.188)%3-1.5)*23,.029,1);
   pupil.position.set(clamp(v.x,-.8,.8)*.154,clamp(v.y,-.76,.76)*.087,0);
   skin.scale.y=.256+.744*o
  }}
}
// Unseen presences in open water. The train never collides with their fog.
function TideBeasts(l){
 l.tidalBlue=l.set(new T.PointLight(0x36ddf6,0,75,1.31));
 l.tidalGold=l.set(new T.PointLight(0xfea247,0,34,1.38));
 const head=l.group(),skyline=l.group();
 brume(l,head,0,[0,2,-3],[117,75,65],0x297f81,0xb1f6c9,2.717,1.06);
 brume(l,head,4,[-18,7,-15],[51,124,42],0x339a96,0x65e7f0,7.293,.65);
 aurora(l,head,[0,9,18],[56,19,12],0x78e5e1,1.2,72);
 smokeScatter(l,head,[0,2,12],[42,27,33],0x93e6dc,721);
 const deep={head,marks:[
    ghostMark(l,head,'井心的金环',[0,5.8,26.87],9.71,0xffb35d,0),
    ghostMark(l,head,'绿光断层',[-15.72,2.08,17.12],3.419,0x74ffbd,1),
    ghostMark(l,head,'偏离的漩眼',[13.14,7.66,20.77],5.661,0xe2efa9,4,2)
 ]};
 brume(l,skyline,1,[0,0,-7],[278,114,126],0x3d648b,0xccedff,1.82,1.103);
 brume(l,skyline,1,[0,4,22],[176,93,32],0xbe5927,0xefbd6d,13.91,.697);
 aurora(l,skyline,[0,-6,30],[148,36,17],0xf9ab53,3.81,133);
 aurora(l,skyline,[0,9,2],[145,53,18],0x76cbff,2.642,84);
 smokeScatter(l,skyline,[0,5,31],[123,35,15],0xfee09b,1138,613);
 const sky={root:skyline,marks:[
   ghostMark(l,skyline,'天顶的光缝',[14.82,16,28],7.341,0x97d9ff,1),
   ghostMark(l,skyline,'裂隙中心',[0,6.12,34.67],24.17,0xffb141,3),
   ghostMark(l,skyline,'反向星尘',[-17.39,10.18,23.01],4.972,0x65eaff,2),
   ghostMark(l,skyline,'余烬流',[-10.33,-2.301,35.01],6.76,0xebb165,5),
   ghostMark(l,skyline,'边缘的冷光',[9.6,-5.94,36.746],5.82,0x74d9ff,6),
   ghostMark(l,skyline,'金色裂口',[0,-7.14,36.57],6.262,0xff9e67,1)
 ]};
 const bell=singingBell(l),m={tide:l.gulf.time};
 return {m,deep,sky,bell,update(a){
   const t=a.t,d=a.d;
   m.tide.value=t;
   l.gulf.flicker.value=pref.comfort?.636:1;
   l.gulf.strength.value=clamp(l.islands?.choir.pressure||0);
   l.gulf.quake.value=clamp(l.islands?.choir.hit||0);
   head.visible=a.cam.position.y<7&&d>174&&d<650;
   if(head.visible){
    const dive=smooth((d-441)/69);
    head.position.set(134+31*dive,-44+Math.sin(t*.672)*1.42-98*dive,-340+32*dive);
    head.rotation.set(.023+Math.cos(t*.315)*.092+.36*smooth((d-401)/71),-.786-.674*smooth((d-394)/103),Math.sin(t*.321)*.063);
    head.localToWorld(l.tidalBlue.position.set(15,11,28))
   }
   l.tidalBlue.intensity=head.visible?423+157*Math.sin(t*.73):0;
   skyline.visible=a.cam.position.y>=0&&d>751&&d<1634;
   if(skyline.visible){
    const arc=smooth((d-1139)/88),turn=smooth((d-1201)/94);
    skyline.position.set(222-arc*6.14+13*Math.sin(t*.126),81.9+arc*28.42+13.3*smooth((d-922)/113)*(1-smooth((d-1147)/45))+Math.sin(t*.693)*2.611,64+12*Math.sin(t*.1)-turn*19.2);
    skyline.rotation.set(.031+.096*Math.sin(t*.256)+turn*.137,2.671+.19*Math.sin(t*.21)+turn*.41,.11*Math.cos(t*.41),'YXZ');
    skyline.localToWorld(l.tidalGold.position.set(-7,10,45))
   }
   l.tidalGold.intensity=skyline.visible?268+82*Math.sin(t*.7):0;
   bell.update(l,t)
 }}
}

;

// ---- pilgrims ----
// All landmarks are projected from world-space nodes, like the glow on the water.
function locateAlong(l,d,x=0,y=0,slope=false,parent){
 const h=l.line.center(d),o=l.group(parent);
 o.position.copy(h.p);
 if(slope)o.quaternion.copy(h.q);
 else o.rotation.y=Math.atan2(-h.f.x,-h.f.z);
 o.translateX(x);o.translateY(y);
 return o
}
function veilGrid(nx,ny,get,loop=false){
 const geometry=new T.BufferGeometry(),p=[],uv=[],idx=[];
 for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
  const u=i/nx,v=j/ny;
  p.push(...get(u,v));uv.push(u,v);
  if(i===nx||j===ny)continue;
  const a=j*(nx+1)+i,b=a+nx+1;
  idx.push(a,a+1,b,b,a+1,b+1)
 }
 geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setIndex(idx);geometry.computeVertexNormals();
 if(loop){
  const normal=geometry.attributes.normal;
  for(let j=0;j<=ny;j++){
   const i=j*(nx+1),z=V().fromBufferAttribute(normal,i).add(V().fromBufferAttribute(normal,i+nx)).normalize();
   normal.setXYZ(i,z.x,z.y,z.z);normal.setXYZ(i+nx,z.x,z.y,z.z)
  }
 }
 return geometry
}
function eclipseWarden(world){
 const l=world.l,pivot=locateAlong(l,1938),head=l.group(pivot,0,24,0);
 const shadow=brume(l,head,2,[0,1,-7],[119,117,52],0xa8300d,0xfee499,3.539,1.33);
 const corona=brume(l,head,1,[1,4,-13],[212,83,43],0x9c2609,0xffbb46,10.78,.93);
 aurora(l,head,[0,4,7],[79,29,16],0xff9d31,9.47,88);
 const stream=aurora(l,head,[0,2,8],[11,54,11],0xff7025,17.2,58,true);
 smokeScatter(l,head,[0,6,10],[82,51,18],0xffad57,1534,652);
 l.glow(head,0xff7a2e,0,2,-16,143,143,.281);
 world.encounter(pivot,'eclipse',head,[1511,2182],1796,1900,'食日者',[
   ghostMark(l,head,'日食内环',[0,2,16.336],14.47,0xff9c39,0),
   ghostMark(l,head,'暗面的余晖',[-12.2,2,12.5],4.63,0xff8242,2,3.41),
   ghostMark(l,head,'冕光裂隙',[8,17,7],6.71,0xffd774,1)
 ],(l,t,d)=>{
  const dive=riseFall(d,1750,1874,1892,1970),pass=smooth((d-1889)/102);
  const phase=t*1.062;
  head.position.set(3.59*Math.cos(t*.38)+pass*43,54+4.63*Math.sin(phase)-dive*29+pass*38,pass*17-4);
  head.rotation.set(.28+pass*.26,.307-.724*pass,.093*Math.sin(t*.61),'YXZ');
  stream.rotation.z=t*.108;
  corona.field.rotation.z=.1*Math.sin(t*.51)+.41*pass;
  shadow.u.weight.value=1.034+.37*dive;
  if(d>=1511&&d<2010)world.lights.key(head,-8,16,33,0xff9a5a,23,1050+463*dive,54)
 })
}

;

// ---- brine ----
// The wake crosses the tracks before the extinguished lights return.
function keelEater(world){
 const l=world.l,pivot=locateAlong(l,2544),head=l.group(pivot,23,9,-1);
 const slash=brume(l,head,1,[-3,3,-5],[116,48,48],0x226f62,0xa3f8cf,13.18,1.05);
 const fold=brume(l,head,0,[-4,4,0],[59,39,46],0x183746,0x5cbf8a,83.7,1.321);
 const trail=aurora(l,head,[-4,2,12],[52,11,9],0x66ebbf,3.08,71);
 smokeScatter(l,head,[-2,1,14],[27,17,16],0x89eacd,561,728);
 world.encounter(pivot,'eel',head,[2204,2678],2382,2509,'缝船潮',[
  ghostMark(l,head,'裂开的潮沟',[-6,5.42,16],9.371,0x63faba,3),
  ghostMark(l,head,'引航孤灯',[-3.19,3.94,17.342],3.07,0xffac4d,2),
  ghostMark(l,head,'断裂光痕',[-7.795,1.28,19.56],5.35,0x75f9be,1)
 ],(l,t,d)=>{
  const snap=riseFall(d,2441,2480,2493,2517),away=smooth((d-2480)/74);
  const flare=1-smooth((d-2430)/36);
  head.position.set(22.8+away*18-snap*11,11.91+2.3*Math.sin(t*.79)+snap*2.11+flare*13,-5+9*snap+away*13);
  head.rotation.set(.13+.045*Math.sin(t*1.36),-.832+.521*snap-.68*away,.138*Math.cos(t*.892),'YXZ');
  trail.rotation.z=.035*Math.sin(t)+.34*snap;
  slash.field.rotation.z=-.103-.32*snap;
  fold.field.scale.y=31+4*Math.sin(.791*t)+12*snap;
  if(d<2635)world.lights.key(head,-12,18,26,0x7be8cf,22,918+309*snap,19)
 })
}

// A field of drifting cold light catches on the remains of the spires.
function glassQueen(world){
 const l=world.l,star=locateAlong(l,3069),crown=l.group(star,0,37);
 const shell=brume(l,crown,3,[0,3,-9],[125,87,75],0x5a4ab6,0xb1ccff,5.662,1.14);
 const column=brume(l,crown,4,[-1,-15,-7],[57,122,42],0x223775,0x6ee9e7,9.43,.784);
 aurora(l,crown,[0,2,16],[64,14,15],0xd592ff,7.923,93);
 const veil=aurora(l,crown,[0,-22,14],[49,39,18],0x8ab7fa,12.36,113,true);
 smokeScatter(l,crown,[0,-14,9],[46,38,22],0x8fb9ff,1144,1033);
 const halo=l.glow(crown,0x45b6fa,0,-4,1,108,95,.411);
 world.encounter(star,'medusa',crown,[2746,3264],2898,3027,'渡灯流云',[
   ghostMark(l,crown,'下沉的蓝星',[0,-17.1,3.1],5.375,0x95caff,2),
   ghostMark(l,crown,'偏紫的折光',[0,-7.68,13],10.52,0xbe8efc,6),
   ghostMark(l,crown,'穹顶光纹',[-8,6,32],9.31,0x95fcf1,1)
 ],(l,t,d)=>{
  const k=Math.sin(t*1.51),sweep=smooth((d-2994)/91),draw=smooth((d-2983)/81);
  crown.scale.set(1+k*.074,1-.118*k,1+k*.074);
  crown.position.set(-14.94-21*sweep-31*draw+6*Math.sin(.426*t),29.742+32*sweep+13*draw+3.381*Math.cos(.667*t),3.27*Math.sin(t*.437));
  crown.rotation.set(.256+.423*sweep,.472-sweep*.437,.172*Math.cos(t*.29),'YXZ');
  veil.rotation.z=.162*Math.cos(.627*t);
  shell.field.rotation.y=.177*k;
  column.u.weight.value=.66+.12*k;
  halo.material.opacity=.386+.14*k*k;
  if(d>2817&&d<3136)world.lights.key(crown,0,-17.4,19.93,0x77a9ff,41.5,1174+532*k,33)
 })
}

// A single rail runs through a chain of hollow, red whirlpools. Their bright
// cores are offset well above the actual safety envelope of the carriage.
function narrowHost(world){
 const l=world.l,spine=l.group(),face=locateAlong(l,3259,0,3,true,spine);
 const gyre=brume(l,face,2,[0,9,-3],[104,86,38],0xa62218,0xff7827,7.681,1.146);
 const lintel=brume(l,face,0,[0,21,-11],[112,42,51],0x500b16,0xf8611e,17.248,1.079);
 const feelers=[];
 const surge=aurora(l,face,[0,17,9],[37,18,12],0xf97f36,3.855,63);
 smokeScatter(l,face,[0,6,-8],[36,30,28],0xf77b4c,1307,3465);
 for(let i=0;i<12;i++){
  const ripple=locateAlong(l,3257+i*5.68,0,2,true,spine);
  const wave=aurora(l,ripple,[0,8,-1.8],[11,4,3],i%3?0xff8548:0x98fbff,12.011+i,12);
  wave.rotation.z=.15*Math.sin(i);
  if(i%3===1){
   const burn=brume(l,ripple,2,[0,0,0],[28,24,7],0x9b250d,0xff7631,12.39+i,.763);
   burn.field.rotation.z=i*2.64
  }
  feelers.push(ripple)
 }
 world.encounter(spine,'throat',face,[2991,3487],3127,3228,'归墟之口',[
  ghostMark(l,face,'暗涡火心',[0,10.28,19],15.457,0xf4602e,4),
  ghostMark(l,face,'上升的赤潮',[0,26.17,5.56],7.321,0xfd9b3d,1),
  ghostMark(l,face,'散开的余火',[-13,16,7],4.674,0xf98a58,2)
 ],(l,t,d)=>{
  const gape=riseFall(d,3155,3225,3256,3271);
  gyre.u.weight.value=(1.243-.215*gape)*(1-smooth((d-3233)/11));
  lintel.field.scale.y=49-gape*16;
  surge.rotation.z=.122*Math.sin(t*.68)+.35*gape;
  for(const [i,ring]of feelers.entries()){
   ring.scale.x=ring.scale.y=.994+.061*Math.sin(t*3.37-i*.824);
   ring.visible=d>3112+i*5&&d<3271+i*5.68
  }
  if(d>=3126&&d<3394){
   if(d<3245)world.lights.key(face,-11,11,26,0xff6742,34,1386,29);
   else world.lights.key(feelers[clamp(Math.floor((d-3257)/5.68)+1,0,11)],4,4,1,0xff542d,12.7,259+91*Math.sin(3.43*t))
  }
 })
}

;

// ---- carrillon ----
// Suspended foundry bells. The visitor sees the split lip and swinging
// clapper even from below the tracks. This casting is also used on the islands.
function bronzeFoundry(l,g,x,y,z,size,lit=false){
 const bell=l.group(g,x,y,z);
 bell.scale.setScalar(size);
 const dark=l.kit.mat('castBell',0x91704a,.421,.676),bronze=l.kit.mat('etchedBell',0xd6af71,.377,.665);
 const profile=[[.051,.2],[.24,.123],[.421,.077],[.534,-.011],[.611,-.24],[.67,-.671],[.813,-1.092],[.95,-1.26],[1.058,-1.32],[1.068,-1.419],[.914,-1.428],[.782,-1.238],[.571,-.766],[.453,-.238],[.15,-.053],[.018,-.059]];
 const casting=l.cache('bell-metal',()=>new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),42,.064,TAU-.081));
 l.mesh(bell,dark,casting);
 for(const [r,y]of [[.494,.013],[.606,-.131],[.647,-.403],[.701,-.762],[.935,-1.224],[1.057,-1.363]]){
  l.ring(bell,bronze,0,y,0,r,.031,26).rotation.x=PI/2
 }
 const hanger=l.ring(bell,bronze,0,.325,0,.246,.053);hanger.scale.x=.746;
 for(let k=0;k<10;k++){
  const rib=l.group(bell);rib.rotation.y=TAU*k/10;
  l.box(rib,bronze,.042,.315,.047,0,-.549,.678);
  l.ball(rib,lit?l.basic(0xe98d2e):bronze,0,-.576,.696,.067,.081,.041,5)
 }
 const clapper=l.group(bell);l.moving(clapper);
 l.cyl(clapper,dark,.062,.059,1.49,0,-.761,0,8);
 l.ball(clapper,lit?l.basic(0xffce83):dark,0,-1.519,0,.217,.271,.214,11);
 if(lit)l.glow(clapper,0xffc53a,0,-1.533,0,2.14,2.281,.577);
 l.batch(bell);return {bell,clapper}
}
function cableLinks(l,p,from,to,w,hang=0){
 const start=V(...from),delta=V(...to).sub(start),n=Math.round(delta.length()/(w*2.13));
 const geo=l.cache('link-metal',()=>new T.TorusGeometry(1,.29,5,10));
 const each=l.kit.mat('cable-link',0x716557,.471,.66);
 const links=l.instances(p,geo,each,n,(o,i)=>{
  const t=(i+.5)/n;
  o.position.copy(start).addScaledVector(delta,t);o.position.y-=hang*Math.sin(PI*t);
  const flow=delta.clone();flow.y-=hang*PI*Math.cos(PI*t);
  o.quaternion.setFromUnitVectors(up,flow.normalize());o.rotateY(PI*.5*(i%2));
  o.scale.set(.655*w,1.327*w,w)
 });
 cableBudget(l,links,start,delta,w,hang);
 return links
}
// The ship's bells are suspended from a patch of missing sky. Nothing holds
// the chains at the top; their shadows and the approaching sound carry scale.
function burdenedSky(world){
 const l=world.l,r=rng(987168),root=l.group(null,-321,0,-82,-2.256);
 const hood=l.group(root,0,128,0),bells=[];
 const shroud=brume(l,hood,5,[0,-22,-16],[192,226,82],0x22487f,0x66e1e3,2.247,1.17);
 const event=brume(l,hood,2,[0,6,11],[145,130,44],0x19455f,0x82b8e9,13.76,1.056);
 aurora(l,hood,[0,-19,13],[73,93,28],0x9deafa,4.572,144,true);
 aurora(l,hood,[0,14,19],[143,24,17],0xf3ca83,3.155,51);
 smokeScatter(l,hood,[1,4,18],[104,79,36],0x97dafa,1693,13135);
 for(let i=-6;i<=6;i++){
   const x=i*11.25+r()*4,h=i===0?-22:r()*48-46,z=i===0?24:-19+r()*28.3;
   const size=i===0?8.31:1.536+3.05*r();
   const cluster=l.group(hood,x,h,z);cluster.rotation.y=.71*i;
   const casting=bronzeFoundry(l,cluster,0,0,0,size,i===0||i===3||i===-5);
   cableLinks(l,cluster,[0,.572*size,0],[0,64-h,0],size*.138);
   bells.push(casting)
 }
 world.encounter(root,'titan',hood,[3461,4126],3677,3819,'失落钟海',[
  ghostMark(l,hood,'云中的钟摆',[0,12.02,28.41],31.328,0x6cdff2,5),
  ghostMark(l,hood,'钟下的灯',[0,-32,29],7.23,0xfad280,2),
  ghostMark(l,hood,'失重的裂隙',[9.24,2.172,27.52],7.46,0x76e6ff,6)
 ],(l,t,d)=>{
  const reach=riseFall(d,3680,3804,3820,3921);
  const withdraw=smooth((d-3751)/170);
  const sink=smooth((d-3910)/172);
  root.position.set(-316-39*withdraw-26*sink,-137*sink,-63+37*withdraw-32*sink);
  root.rotation.y=-2.66+1.853*smooth((d-3786)/229);
  hood.rotation.set(.102+reach*.36,.135*Math.cos(.552*t)-.186*reach,.092*Math.sin(t*.33),'YXZ');
  hood.position.y=126.6+2.33*Math.sin(t*.67)-reach*2.5;
  shroud.field.scale.y=223+reach*19;event.field.rotation.z=-.083*t;
  bells.forEach(({bell,clapper},i)=>{
   bell.rotation.z=.164*Math.sin(t*1.644+i*1.276);clapper.rotation.z=.45*Math.sin(t*1.644+i*1.276-.87)
  });
  if(d>3502&&d<4024)world.lights.key(hood,-16,24,53,0x91e4ff,42.118,2097+reach*1106,62)
 })
}

;

// ---- pendula ----
// The roofs of the city face downwards. Sidelight, mouldings and inset
// windows are modelled at separate depths so the silhouettes read at speed.
function foundrySurfaces(l){
 const r=rng(6175);
 const copper=l.kit.mat('verdigris',0x36737a,.576,.62),dark=l.kit.mat('pier',0x26242c,.715,.434),rail=l.kit.mat('cage',0x596574,.659,.582);
 const limestone=l.kit.mat('travertine',0x908175,.783,.06),trim=l.kit.mat('wreath',0xcf9552,.418,.57);
 const lamp=l.basic(0xffbd68),torch=l.basic(0x74e1d0),off=l.basic(0x221c29);
 const stained=paint(512,768,(c,w,h)=>{
  gradient(c,w,h,['#463644','#251e2d','#765647','#2e272d']);
  for(let i=0;i<600;i++){
   c.fillStyle=i%3?'#c9846029':'#15121655';
   c.fillRect(r()*w,r()*h,1+r()*3,4+r()*32)
  }
  for(let n=0;n<4;n++){
   const cx=w*(n+.5)/4;
   c.save();c.translate(cx,0);
   for(let k=0;k<3;k++){
    c.save();c.translate(0,k*256);
    const dark=r()>.72;
    c.fillStyle='#130f14';c.beginPath();c.arc(0,111,47,PI,TAU);c.lineTo(47,227);c.lineTo(-47,227);c.closePath();c.fill();
    c.lineWidth=6;c.strokeStyle='#936341';c.stroke();
    c.fillStyle=dark?'#314851':'#e98a39';c.fillRect(-35,101,70,114);
    c.beginPath();c.arc(0,103,35,PI,TAU);c.fill();
    if(!dark){c.fillStyle='#ffeca7';c.fillRect(-32,145,64,66)}
    c.lineWidth=6;c.strokeStyle='#32222a';c.strokeRect(-35,114,70,102);c.fillStyle='#191719';
    for(const x of [-13,13])c.fillRect(x-3,73,6,144);
    c.fillRect(-35,169,70,6);
    c.strokeStyle='#9c7c5e';c.strokeRect(-49,227,98,9);c.fillStyle='#342831';c.fillRect(-64,237,128,14);
    c.restore()
   }
   c.restore()
  }grain(c,w,h,38)
 });
 const windows=new T.MeshStandardMaterial({map:stained,roughness:.476,bumpMap:stained,bumpScale:.196,emissive:0xffb775,emissiveMap:stained,emissiveIntensity:.821});
 const dial=paint(512,512,(c,w,h)=>{
  c.fillStyle='#251312';c.fillRect(0,0,w,h);
  const halo=c.createRadialGradient(257,251,1,256,256,252);
  for(const [v,j]of [[0,'#d5944a'],[.63,'#ffdb8a'],[.86,'#e59b41'],[1,'#694020']])halo.addColorStop(v,j);
  c.fillStyle=halo;c.translate(256,256);c.beginPath();c.arc(0,0,252,0,TAU);c.fill();
  c.strokeStyle='#5f3722';c.fillStyle='#30171a';c.font='bold 45px Georgia,serif';c.textAlign='center';c.textBaseline='middle';
  for(const radius of [31,52,132,161,206,228,239]){
   c.lineWidth=radius===161?7:2;c.beginPath();c.arc(0,0,radius,0,TAU);c.stroke()
  }
  for(let i=0;i<60;i++){
   if(i%5===0)c.fillText(['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'][i/5],0,-185);
   c.fillRect(-2,-225,4,i%5===0?19:8);c.rotate(TAU/60)
  }
  for(const ang of [.273,-2.517]){
   c.save();c.rotate(ang);c.fillRect(-5,-203,10,228);c.beginPath();c.ellipse(0,-115,12,34,0,0,TAU);c.fill();c.restore()
  }
  c.fillStyle='#613528';c.beginPath();c.arc(0,0,16,0,TAU);c.fill();grain(c,w,h,27)
 });
 const clock=l.mat('round-dial',()=>new T.MeshBasicMaterial({map:dial}));
 return {copper,dark,rail,limestone,trim,lamp,torch,off,windows,clock}
}
function townSpire(l,g,h,clock,aged=false){
 const {copper,dark,rail,limestone,trim,windows,lamp}=h;
 const roof=l.group(g),stone=aged?rail:limestone;
 l.box(g,stone,9,24,9,0,12,0);
 for(let k=0;k<4;k++){
  const side=l.group(g);side.rotation.y=k*PI*.5;
  l.face(side,windows,7.39,12.63,0,7.87,4.522);
  for(const s of [-1,1]){
   l.box(side,dark,.63,25,.47,s*4.1,12.52,4.57);
   l.box(side,stone,.39,22.712,.571,s*4.09,12.52,4.691);
   l.cyl(side,copper,.06,.813,6.771,4.34*s,28.43,4.31,5)
  }
  if(clock){
   l.ball(side,rail,0,19.71,4.68,3.464,3.464,.45,14);
   const disc=l.mesh(side,h.clock,l.cache('clock-face',()=>new T.CircleGeometry(2.901,41)),0,19.71,5.146);
   l.ring(side,trim,0,19.71,5.136,3.01,.235,32)
  }else l.face(side,windows,6.88,8.24,0,19.364,4.532)
 }
 for(const y of [0,1.27,14.48,15.13,23.91,24.56]){
  l.box(g,dark,10.36,.673,10.35,0,y,0);
  l.box(g,trim,10.615,.172,10.61,0,y+.24,0)
 }
 l.cyl(roof,copper,2.13,7.337,5.563,0,27.68,0,4).rotation.y=PI/4;
 l.cyl(roof,dark,2.8,3.33,4.415,0,32.165,0,8);
 l.cyl(roof,trim,3.26,3.46,.368,0,34.39,0,8);
 for(let i=0;i<8;i++){
  const beam=l.group(g);beam.rotation.y=TAU*i/8;
  l.box(beam,lamp,.887,2.014,.432,0,32.256,2.918)
 }
 l.cyl(g,copper,.17,3.74,10.137,0,39.572,0,8);
 l.cyl(g,trim,.026,.138,6.821,0,45.29,0,7);
 l.ball(g,lamp,0,44.743,0,.423,.482,.419,8)
}
function hungCity(world){
 const l=world.l,h=world.stone,m=world.m,r=rng(81238),area=l.group(),folds=l.group(area),clockwork=[];
 const knots=[1542,1587,1636,1682,1724,1769,1805];
 for(let i=0;i<knots.length;i++)for(let side of [-1,1]){
  const d=knots[i]+7*r(),x=side*(40+7*r()+Math.sin(i)*4);
  const floor=locateAlong(l,d,x,61+r()*12,false,folds);
  floor.rotation.z=PI;floor.rotation.y+=side*.08;
  floor.scale.setScalar(.935+.886*r());
  townSpire(l,floor,h,i%2===0||side===1,true);
  l.box(floor,h.dark,15.15,5.311,14.56,0,-2.646,0);
  const beam=l.group(floor,0,0,0);
  for(let k=0;k<3;k++){
   const tower=l.group(beam,side*(-13-k*10),k*2.34-5,(r()-.5)*22);
   tower.scale.set(.75,.58+r()*.517,.738);townSpire(l,tower,h,false);
   l.box(tower,h.dark,22.25,5.3,18,0,-2.04,0)
  }
  const cable1=locateAlong(l,d,x,88,false,area);
  cableLinks(l,cable1,[0,0,0],[-side*6,102,6],1.271);
  const lower=locateAlong(l,d,x*.763,38,false,area);
  const pend=l.group(lower);
  l.cyl(pend,h.trim,.263,.256,35.81,0,-17,0,7);
  const p=bronzeFoundry(l,pend,0,-36.84,0,4.122,i%3===1);
  l.box(pend,h.dark,6.2,1.31,1,0,-35.56,0);
  clockwork.push({pend,p,i,side});
  const posts=locateAlong(l,d,x,0,false,folds);
  l.cyl(posts,h.rail,2.085,2.568,197,0,161,0,8);
  if(i>=2&&i<6){
   // Hoops float above the crossing. The paths below remain independent.
   for(let j=0;j<3;j++){
    const disc=l.ring(posts,j===1?h.lamp:h.trim,side*-1,24.66+j*1.98,0,21.721-j*1.633,j===1?.081:.332,41);
    disc.rotation.x=PI*.49;disc.rotation.y=.084
   }
  }
 }
 world.emitters.clock=clockwork[3].p.bell;world.emitters.clock2=clockwork[9].p.bell;
 const lifts=l.group(area);
 for(let i=0;i<4;i++){
  const n=locateAlong(l,1586+i*49,0,0,true,lifts);
  l.path(n,h.rail,[[-49,31,0],[-30,41,0],[0,49,0],[30,41,0],[51,31,0]],.845,34);
  for(let sign of [-1,1]){
   l.path(n,h.trim,[[45*sign,37,0],[35*sign,30,0],[32*sign,6,0],[27*sign,-26,0]],.37,24);
   l.box(n,h.dark,3.61,39,3.41,28*sign,-13,0)
  }
 }
 l.batch(lifts);l.batch(folds);
 const sand=l.dust(area,810,[185,110,196],0xff972e,.17,.61);sand.position.copy(l.line.center(1680).p);
 world.register(area,1250,2104,(l,t,d)=>{
  for(const {pend,p,i,side}of clockwork){
   pend.rotation.z=side*.216*Math.sin(t*.684+i);p.clapper.rotation.z=side*.47*Math.sin(t*1.7+i)
  }
  sand.rotation.y=.157*t;
  if(d>1449&&d<1687)world.lights.key(clockwork[d<1571?2:6].p.bell,0,-2.64,3.11,0xffc571,27.1,926.81)
 })
}

;

// ---- lastcall ----
// On the platform the clocks have stopped at 23:57. There is no audible
// voice on the other train. Bogies run on their own suspended rail.
function anotherCar(l,h,r,cab){
 const g=l.group(),ink=l.basic(0x080a10),ochre=l.kit.mat('oldTram',0x884528,.493,.411),fog=l.basic(0xff8540);
 const enamel=l.kit.mat('enamel',0x92a89d,.379,.534);
 l.box(g,h.dark,3.46,.451,7.72,0,.56,0,.17);
 l.box(g,ochre,3.33,1.26,7.534,0,1.311,0,.12);
 l.box(g,enamel,3.416,.51,7.614,0,3.328,0,.211);
 l.box(g,h.dark,2.33,.43,6.447,0,3.582,0);
 l.box(g,h.dark,3.21,1.711,7.37,0,2.244,0,.11);
 for(const s of [-1,1]){
  for(let j=-2;j<=2;j++){
   const z=j*1.439;
   l.box(g,ochre,.156,1.357,1.371,s*1.617,2.474,z);
   l.box(g,j%2===0?fog:h.lamp,.131,1.156,1.175,s*1.643,2.504,z);
   let px=1.723*s;
    // The blinds are drawn at different heights, every car empty.
    const drop=.19+r()*.733;
    l.box(g,ink,.04,drop,1.139,px,3.078-drop*.5,z);
    l.box(g,h.copper,.062,.041,1.179,px,3.078-drop,z);
    l.box(g,h.trim,.07,1.172,.038,px,2.501,z+.12)
   l.box(g,h.trim,.062,.038,1.351,s*1.757,2.831,z)
  }
  l.box(g,h.trim,.08,.128,7.529,s*1.659,1.72,0);
  for(const z of [2.633,-2.633]){
   const a=l.cyl(g,h.dark,.451,.451,.416,s*.973,.468,z,12);a.rotation.z=PI*.5;
   l.box(g,h.dark,.23,.315,1.49,s*1.254,.45,z);
   for(let i=0;i<3;i++)l.box(g,h.dark,.11,.064,.88,s*1.649,1.17+.114*i,z)
  }
 }
 if(cab){
  l.box(g,ochre,3.337,2.167,.61,0,1.891,3.594,.18);
  for(const s of [-1,1]){
   l.box(g,h.trim,1.313,1.343,.29,s*.738,2.321,3.818,.115);
   l.box(g,ink,1.192,1.221,.277,s*.738,2.321,3.853,.08);
   l.box(g,h.copper,1.127,.76,.151,s*.738,2.138,3.939,.06);
   l.ball(g,ink,s*.763,2.183,4.02,.479,.57,.07,13);
   for(const x of [-.12,.12])l.ball(g,h.lamp,s*.763+x,2.239,4.096,.047,.05,.024,7);
   l.ball(g,h.rail,1.054*s,1.328,3.93,.402,.398,.31,14);
   l.ball(g,h.lamp,1.054*s,1.328,4.135,.236,.236,.157,12);
   l.glow(g,0xffd46a,1.054*s,1.333,4.357,6.272,5.483,.85);
   l.glow(g,0xffb449,1.054*s,1.333,4.459,13.6,.628,.47)
  }
  for(let z=-4;z<=4;z++)l.box(g,h.dark,1.42-.046*Math.abs(z),.041,.111,0,1.26+z*.092,3.92);
  l.rod(g,h.rail,[-1.411,.63,3.871],[1.411,.63,3.871],.174);
  l.ball(g,h.lamp,0,3.29,3.99,.821,.219,.078,12);
  l.label(g,0,3.284,4.084,1.28,.294,'终点　无回','#ffd486','#361319','serif',.766)
 }
 l.batch(g);return g
}
// Left luggage and a sudden draft of very cold air in an empty station.
function abandonedLuggage(l,h,g,r){
 const timber=l.kit.mat('portmanteau',0x71351d,.699,.138),strap=l.kit.mat('caseStrap',0x37261f,.824,.116);
 g.rotation.y+=(r()-.5)*2.06;
 const H=.37+.19*r(),w=.581+.256*r();
 l.box(g,r()>.56?timber:h.dark,w,H,.239,0,H*.5,0,.041);
 l.box(g,h.copper,w+.005,.015,.246,0,H*.311,0,.005);
 for(const side of [-1,1]){
  l.box(g,strap,.049,H+.019,.252,w*.29*side,H*.5,0,.011);
  l.box(g,h.copper,.056,.089,.019,w*.29*side,H*.461,.134);
  l.box(g,h.copper,.036,.088,.036,.111*side,H+.038,0)
 }
 l.box(g,strap,.229,.028,.038,0,H+.068,0,.012)
}
function lostStation(world){
 const l=world.l,h=world.stone,r=rng(10622);
 const cab=anotherCar(l,h,r,true),module=anotherCar(l,h,r,false);
 const waiting=l.group(),island=l.group(waiting),centre=2059,glances=[];
 for(let j=-7;j<=8;j++){
  const d=centre+j*7.169;
  const stage=locateAlong(l,d,0,0,true,island);
  for(const s of [-1,1]){
   let x=s*5.067;
   l.box(stage,h.dark,6.333,.612,8.036,x,-.286,0);
   l.box(stage,h.trim,.21,.056,7.86,2.276*s,.059,0);
   l.box(stage,h.rail,.369,10.533,.338,x,5.178,0);
   l.box(stage,h.rail,.469,10.517,.272,s*7.531,5.09,.739);
   l.box(stage,h.dark,2.859,18.532,.521,s*6.531,-9.843,0);
   for(const y of [.32,6.686,7.483])l.box(stage,h.copper,.71,.316,.612,x,y,0);
   l.rod(stage,h.rail,[x,4.266,0],[s*2.578,9.885,0],.133);
   l.path(stage,h.copper,[[x,4.216,0],[s*4.538,7,0],[s*2.11,9.821,0],[0,10.444,0]],.147,11);
   if(j%3===0){
    l.box(stage,h.off,2.453,1.135,.177,x*.83,4.46,-.131);
    l.label(stage,x*.83,4.46,0,2.293,1.031,j===0?'23:57':'盲时站','#ffdf9a','#231512','serif',.641);
    l.rod(stage,h.rail,[x*.8,4.74,0],[x*.8,7.91,0],.062)
   }else{
    l.box(stage,h.dark,.892,.533,.53,x,3.818,.29);
    l.box(stage,h.lamp,.437,.442,.48,x,3.682,.51);
    l.glow(stage,0xffb85e,x,3.688,.904,3.757,3.563,.483)
   }
   if(j>-6&&j<7){
    l.face(stage,h.windows,7.55,6.76,s*7.43,3.558,-1.4,-s*PI*.5);
    const n=1+Math.floor(r()*2);
    for(let i=0;i<n;i++){
     const valise=l.group(stage,s*(2.934+1.15*r()),.045,(r()-.5)*2.1+(i?1.47:-1.47));
     valise.scale.setScalar(.83+r()*.47);
     valise.rotation.y=-s*1.284;
     abandonedLuggage(l,h,valise,r)
    }
    if((j+s+1)%3===0){
     const flicker=l.moving(l.group(stage,s*(3.67+.23*r()),1.91,1.384));
     const smoke=brume(l,flicker,4,[0,0,0],[2.47,4.659,1.85],0x1a4346,0x8bbfb5,57+j,.81);
     const strip=aurora(l,flicker,[0,.28,0],[.87,1.41,.378],0xe4fffc,3.19+j,27,true);
     flicker.rotation.y=-s*.897;glances.push({flicker,smoke,strip,side:s,d})
    }
   }
  }
  l.box(stage,h.dark,16.48,.647,.634,0,10.35,0);
  for(const x of [-3.16,3.16])l.box(stage,h.copper,6.54,.17,8.31,x,10.613,0)
 }
 l.batch(island);
 const papers=l.dust(waiting,980,[86,62,97],0xffebc1,.114,.714);
 papers.position.copy(l.line.center(centre).p);
 world.register(waiting,1772,2261,(l,t,d)=>{papers.rotation.x=.218*t;
  for(const a of glances){
   const blow=riseFall(d-a.d,-23,-3,2,11);
   a.flicker.position.x=a.side*(3.67+.19*Math.cos(t+a.d)+.83*blow);
   a.flicker.rotation.z=a.side*(-.024-.542*blow);
   a.strip.rotation.x=.269*Math.sin(t*1.54+a.d)+.807*blow;
   a.smoke.u.weight.value=.686+.121*Math.sin(t*1.875+a.d)-.47*blow;
   a.strip.material.uniforms.strength.value=.397+blow*.48
  }});
 function visit(mid,start,end,inv){
  const line=l.line,area=l.group(),beam=l.group(area),cars=[cab.clone(),module.clone(),module.clone(),module.clone(),module.clone(),module.clone()];
  const shift=inv?0:-4.93,upper=inv?8.127:.018;
  for(const s of [-1,1]){
   const axis=(d,x=0,y=0)=>{const move=line.center(d);return move.p.clone().addScaledVector(move.r,shift+s*(.984+x)).addScaledVector(move.u,upper+y)};
   const knots=Array.from({length:53},(_,k)=>axis(mix(start,end,k/52)));
   l.path(beam,h.rail,knots,.128,159,6);
   for(let i=0;i<53;i+=2){
    if(s===1)l.rod(beam,h.dark,knots[i].toArray(),axis(mix(start,end,i/52),-2.108).toArray(),.126);
    const p=axis(mix(start,end,i/52),.411,inv?1.63:-1.05);
    l.rod(beam,h.trim,p.toArray(),knots[i].toArray(),.067)
   }
  }
  l.batch(beam);
  for(const o of cars)area.add(o);
  world.emitters[inv?'train':'return']=cars[0];
  world.register(area,start-198,end+136,(l,t,d)=>{
   const x=mid-(d-mid)*(inv?.877:1.072);
   for(const [i,g] of cars.entries()){
    const at=x+i*7.86;
    const k=riseFall(at,start-13,start+21,end-24,end+13);
    g.visible=k>.005;
    const a=line.center(clamp(at,start-13,end+13));
    g.position.copy(a.p).addScaledVector(a.r,shift-(inv?0:24*(1-k))).addScaledVector(a.u,upper+(inv?35:16)*(1-k));
    g.quaternion.copy(a.q);
    if(inv)g.rotateZ(PI);
    g.rotateZ(.032*Math.sin(t*11.38+i));
   }
   if(cars[0].visible&&Math.abs(mid-d)<65){
    world.lights.key(cars[0],1.04,1.32,4.58,0xffc58a,11.8,196.22)
   }
  })
 }
 visit(2064,1960,2133,true);visit(4288,4158,4407,false);
 cab.removeFromParent();module.removeFromParent()
}


;

// ---- cenotaph ----
// Splintered pylons and bells anchored to islands drifting above the bay.
function floatingReef(world){
 const l=world.l,h=world.stone,r=rng(612353),area=l.group(),drift=[],hail=[];
 const anchor=locateAlong(l,4086,0,0,false,area);
 const silt=l.dust(anchor,2071,[311,199,235],0xf4bf98,.169,.67);
 for(let i=0;i<12;i++){
  const side=i%2?1:-1,d=3962+Math.floor(i/2)*52.7+r()*23;
  const x=side*(45.14+r()*19.561),y=15+Math.sin(i*2)*17-r()*33;
  const point=locateAlong(l,d,x,y,false,area),g=l.group(point),main=l.group(g);
  const offsets=[[0,-13,0,17.14,18.3,18.68],[.297,-27,-.8,13.3,14.531,13.04]];
  for(let j=0;j<25;j++){
   const k=j*2.3993,t=r()*13.5;
   offsets.push([Math.cos(k)*t,-7.361-r()*6.089,Math.sin(k)*t,3.75+r()*2.93,5.153+5.37*r(),2.184+r()*5.536])
  }
  seaCliffs(l,main,offsets,203);
  for(let n=0;n<16;n++){
   const a=n*2.397;
   const k=l.group(main,Math.sin(a)*11.354,-11,Math.cos(a)*10.683);
   k.rotation.set((r()-.5)*.153,0,(r()-.5)*.33);
   l.cyl(k,n%4?h.rail:h.copper,3.117,.275,22.81+12*r(),0,-12.653,0,7)
  }
  const toes=l.group(main);toes.rotation.y=-.816;toes.scale.setScalar(.723+r()*.565);
  if(i%3!==1)townSpire(l,toes,h,i%2===0);
  else{
   for(let k=0;k<3;k++){
    const a=l.group(toes,(k-1)*6.685,-1.51+r()*3,k===1?-2:1);
    a.rotation.z=(k-1)*-.051;a.scale.setScalar(.595+r()*.242);townSpire(l,a,h,false)
   }
  }
  for(const s of [-1,1]){
   l.cyl(main,h.dark,2.146,2.967,18,8.346*s,5.3,-5*s,6);
   l.cyl(main,h.copper,.05,2.538,11.161,8.346*s,19.736,-5*s,6);
   l.ring(main,h.trim,s*7.13,1.618,s*7.12,2.084,.286).rotation.y=PI/4;
   cableLinks(l,g,[s*7.13,1.618,s*7.12],[s*12.3,147,s*18.674],.829,2.311)
  }
  const n=side*-.4,pend=l.group(g,n*35,7,-6.311);
  l.rod(main,h.rail,[0,9,-.5],[n*41,7,-7.37],.348);
  l.rod(main,h.trim,[0,.054,-.5],[n*34,7,-6.311],.215);
  l.cyl(pend,h.trim,.21,.196,14.12,0,-7.008,0,8);
  const brass=bronzeFoundry(l,pend,0,-16.111,0,3.856,i%2===0);
  l.batch(main);drift.push({g,pend,brass,side,d,i});
  if(i===5)world.emitters.clock3=brass.bell;
  hail.push(d)
 }
 for(let i=0;i<6;i++){
  const from=locateAlong(l,hail[i*2],0,0,true,area);
  for(const s of [-1,1]){
   const off=s*(43+6*r());
   cableLinks(l,from,[off,-18,0],[off*1.1,103,0],.672);
   cableLinks(l,from,[off,68,0],[0,57,0],.715,6.13);
   const orb=l.group(from,off*.561,53,0);
   l.ball(orb,h.lamp,0,0,0,1,1,1,9);
   l.glow(orb,0xffbc4e,0,0,0,16,16,.82)
  }
 }
 world.register(area,3679,4411,(l,t,d)=>{
  for(const {g,pend,brass,side,i}of drift){
   g.position.y=7.88*Math.sin(.34*t+2.717*i);
   g.rotation.z=.067*Math.sin(t*.277+i);
   pend.rotation.z=side*.182*Math.sin(t*1.1+i)+g.rotation.z;
   brass.clapper.rotation.x=.52*Math.sin(t*1.63+i*2.047)
  }
  silt.rotation.x=.033*t;
  if(d>4026&&d<4191){
   const i=clamp(Math.round((d-3962)/26.7),0,11);
   world.lights.key(drift[i].brass.bell,0,-1.32,0,0xffb765,39.52,1163.7)
  }
 })
}
;

// ---- shipyard ----
// A cold strata floor, fractured hulls and geothermal smokers. All the
// local stations below are measured in metres along the same spline.
function riftShelf(world){
 const l=world.l,h=world.stone,r=rng(9031),area=l.group(),pillars=[],flakes=[];
 const rock=l.kit.mat('rift',0x274550,.74,.183);
 const shelf=veilGrid(148,107,(u,v)=>{
  const x=-824+558*u,z=372-877*v,tail=-218+14*Math.sin(x*.023)+9*Math.sin(z*.027)+3*Math.sin((z+x)*.097);
  return [x,tail+r()*7.41,z]
 });
 l.mesh(area,rock,shelf);
 // Keep the rocky wall below the entire swept volume of the train.
 for(let i=0;i<86;i++)for(let s of [-1,1]){
  const d=2265+13.12*i,edge=l.line.center(d),p=edge.p.clone();
  const right=V(edge.r.x,0,edge.r.z).normalize();
  const far=71+r()*69,down=i%9===0?53+r()*72:32+r()*47;
  p.addScaledVector(right,s*far);
  const high=Math.min(-54,edge.p.y+down),mound=Math.max(23,(high+235)*.44);
  pillars.push([p.x,-217+mound,p.z,10+r()*14,mound+1.2,11+r()*11]);
  const onTrack=l.line.center(d+5),q=onTrack.p.clone().addScaledVector(right,s*(19+r()*38));
  for(let n=0;n<2;n++){
   const size=5+r()*8;
   flakes.push([q.x+9*r(),Math.min(-155,onTrack.p.y-48)-r()*17,q.z+r()*25,size,14.168+r()*7,8.16]);
  }
 }
 seaCliffs(l,area,pillars,197);seaCliffs(l,area,flakes,190);
 world.register(area,2112,3643);
}
function strickenKeel(world){
 const l=world.l,h=world.stone,r=rng(3618),area=l.group(),ship=l.group(area);
 const tar=l.kit.mat('oakPitch',0x322c28,.583,.263),rust=l.kit.mat('ballast',0x7b4033,.644,.418),black=h.dark;
 const pearl=l.basic(0x63daae);
 function shell(g,heat,mass=1){
  const cage=l.group(g);
  cage.scale.setScalar(mass);
  // A broken fore half, tapering to a ram. Rusted ribs still hold the
  // lower strakes, while the upper planks fan out after impact.
  function hull(s,i,y,t=0){
   const a=i/18,u=1-.7*Math.pow(a,2.28),v=.31+.84*Math.pow(y,.639);
   return [s*(u*v*13.2+.14*t),mix(-9,10,y)+3.96*Math.pow(a,2.188),34-i*3.83-4*y*a]
  }
  for(const side of [-1,1]){
   for(let i=0;i<=18;i++){
    const span=r()>.84?.621:.998;
    const layer=Array.from({length:5},(_,v)=>hull(side,i,span*v/4));
    l.path(cage,i===12?rust:tar,layer,.511,9,6);
    if(span>.9)l.rod(cage,h.rail,layer[4],hull(side,i,1.099),.196,6)
   }
   for(let row=0;row<9;row++){
    const first=row<4?0:Math.floor(r()*8.56);
    const last=row<5?18:14+r()*4.03;
    const planks=veilGrid(20,2,(u,v)=>hull(side,mix(first,last,u),(row+.944*v)*.103,1));
    let m=[h.copper,rust,tar][(row+1)%3];m.side=T.DoubleSide;
    l.mesh(cage,m,planks)
   }
   for(let j=0;j<14;j++){
    let [x,y,z]=hull(side,j+1.81,.682,3);
    l.ball(cage,black,x,y,z,.28,.928,.896,10);
    l.ball(cage,j%3?pearl:h.off,x+side*.183,y,z,.17,.813,.795,9);
    const round=l.ring(cage,h.trim,x+side*.302,y,z,.913,.08,14);round.rotation.y=side*PI*.533;
    if(j%7===2)l.glow(cage,0x73ffdf,x+side*.49,y,z,4.711,3.72,.528)
   }
   const post=[0,39,-7];
   for(const i of [0,6,11,15,18]){
    const start=hull(side,i,.957);
    l.path(cage,h.rail,[start,[start[0]*.4,21,start[2]*.458],post],.11,12,5)
   }
   l.rod(cage,h.rail,[0,16,4],[12*side,35,-7],.158)
  }
  l.box(cage,tar,6.1,1.271,74.319,0,-9.17,-2);
  l.cyl(cage,rust,.32,.847,49.16,0,15,-7,13);
  l.box(cage,h.rail,30,.47,.477,0,32,-7);
  for(let i=0;i<17;i++){
   const length=22.434-r()*17;
   const sail=veilGrid(3,9,(u,v)=>{
    const a=(u+i-8.5)*1.67;
    return [a+v*(a*.156-1.468),32-v*length-2.14*Math.sin(u*PI)*v,-7+Math.sin(v*PI)*3.71+2.78*v+Math.cos(a*.783)*v]
   });
   tar.side=T.DoubleSide;l.mesh(cage,tar,sail)
  }
  for(let i=0;i<6;i++){
   const z=25-i*6;
   l.rod(cage,black,[-11,5,z],[10.61,5,z],.32,6)
  }
  l.ball(cage,heat?pearl:h.lamp,0,40,-7,.72,1.4,.72,9);
  l.glow(cage,heat?0x61ffde:0xffce79,0,40.6,-7.34,17.637,13.171,.671);
  cableLinks(l,cage,[0,10,-34],[0,-28,-41],.621,2.81)
 }
 const ends=[
  [2324,-42,-11,.159,-.42,1.08],[2356,35,-14,-.276,.346,.834],
  [2412,-39,-3,.124,-.315,.941],[2534,-44,-17,.276,-.28,.875],
  [2597,-43,-14,.067,-.561,1.137],[2614,44,-12,-.11,.514,.737]
 ];
 for(const [d,x,y,yaw,roll,s]of ends){
  const shipEnd=locateAlong(l,d,x,y,false,ship);
  shipEnd.rotation.order='YXZ';shipEnd.rotateY(yaw);shipEnd.rotateZ(roll);
  shell(shipEnd,x>0,s)
 }
 // The ribs of a wreck under construction, not an anatomical silhouette.
 for(const [c,side]of [[2366,1],[2549,-1]]){
  for(let j=0;j<12;j++){
   const a=locateAlong(l,c+j*4.367,0,0,true,ship);
   const s=j%2?side:-side,x=s*(11+2*Math.sin(PI*j/11));
   const tilt=l.group(a,x,-11,0);
   tilt.rotation.z=s*(-.061+.049*Math.sin(2.32*j));
   l.box(tilt,rust,.416,26,1.218,0,11,0);
   l.box(tilt,tar,.741,26,.213,0,11,-.489);
   l.box(tilt,h.copper,5.2,.331,.634,-s*2.59,23.8,0);
   l.rod(tilt,rust,[0,18,0],[-s*4.788,23.824,0],.171);
   for(let n=0;n<7;n++){
    l.box(tilt,rust,1.063,.411,1.389,0,3.104*n,0);
    l.ball(tilt,pearl,-.25*s,3.104*n+.61,.599,.144,.151,.163,5)
   }
  }
 }
 l.batch(ship);
 const shatter=locateAlong(l,2374,0,0,true,area),planks=l.group(shatter),floaters=[];
 for(let i=0;i<24;i++){
  const debris=l.group(planks,(i%2?1:-1)*(8+r()*10),8-r()*16,r()*38-20);
  l.box(debris,i%2?tar:rust,.263,.363+r()*.34,1+r()*6);
  debris.rotation.set(r()*PI,2.98*r(),r()*PI);
  floaters.push({debris,y:debris.position.y,x:debris.position.x})
 }
 world.register(area,2089,2866,(l,t,d)=>{
  let i=0;
  for(const {debris,y,x}of floaters){
   const u=riseFall(d,2301,2356,2386,2435),beat=u*u;
   debris.position.y=y+2.6*Math.sin(i+1.17*t)+beat*1.776;
   debris.position.x=x*(1-.284*beat);debris.rotation.x=.233*t+3*i+1.14*beat;
   i++
  }
 })
}

;

// ---- blacksmoke ----
// Hot liquid, black convection plumes and mineral sparks. The same
// particle geometry is drawn with a coarser radius and a slower cycle for
// the plume. Depth testing leaves room for the train and the animal in it.
function blackSmokers(world){
 const l=world.l,m=world.m,h=world.stone,r=rng(281725);
 const sulphur=l.kit.mat('sulphur',0x5e4745,.623,.248),glint=l.basic(0xff8c36);
 const area=l.group(),vents=l.group(area),pipes=[];
 const crack=new T.ShaderMaterial({uniforms:{time:m.tide},side:T.DoubleSide,
  vertexShader:`varying vec2 tex;varying float range;
   void main(){tex=uv;vec4 p=modelViewMatrix*vec4(position,1.);range=-p.z;gl_Position=projectionMatrix*p;}`,
  fragmentShader:`varying vec2 tex;varying float range;uniform float time;
   void main(){
    float v=tex.y*23.+4.*sin(19.*tex.x+time*.74)+3.*sin(32.*tex.y-2.1*time);
    float s=sin(v*.37+tex.x*43.+2.5*sin(17.*tex.y+tex.x*38.))+.48*sin((v-tex.x*5.21)*5.);
    float u=smoothstep(1.053,1.35,s)*(.63+.37*sin(v));
    vec3 sc=vec3(.023,.009,.012)+mix(vec3(.12,.017,.006),vec3(1.,.458,.081),u)*(.38+.71*tex.y);
    gl_FragColor=vec4(mix(vec3(.021,.015,.028),sc,1.-smoothstep(39.,131.,range)),1.);
   }`});
 const active=[2627,2655,2693,2707,2726,2740,2763,2783,2797,2811,2831,2856];
 for(let i=0;i<active.length;i++){
  const d=active[i],sx=i%2?1:-1;
  const g=locateAlong(l,d,sx*(28+6*r()),sx>0?-11-r()*11:2-r()*8,false,vents);
  const count=sx>0?6:3;
  for(let j=0;j<count;j++){
   const k=j*2.3993,gap=j===0?0:5.13+4.11*r(),origin=l.group(g,Math.cos(k)*gap, j===0?0:-r()*12, Math.sin(k)*gap);
   let w=1+r()*2.51;
   const mat=j===0||j%3===0?crack:sulphur;
   origin.rotation.z= -sx*.046+.248*(r()-.5);
   l.cyl(origin,sulphur,1.364*w,5.6*w,129,0,-72,0,7);
   const body=veilGrid(14,9,(u,v)=>{
    const a=u*TAU,sz=w*(1.542-.537*v+.14*Math.sin(4*a+3*v)+.067*Math.cos(7*a+2*v));
    return [sz*Math.sin(a)+.51*Math.cos(5*v),9*(v-1)+.47*v*Math.cos(3*a),sz*Math.cos(a)+.66*v*v]
   },true);
   l.mesh(origin,mat,body);
   for(let i2=0;i2<4;i2++){
    const a=TAU*i2/4+.12*r();
    const post=l.cyl(origin,sulphur,.32*w,.637*w,7+r()*5,1.3*w*Math.cos(a),-7,1.3*w*Math.sin(a),6);
    post.rotation.z=.124*Math.sin(a)
   }
   l.cyl(origin,j===0?glint:h.dark,w*.88,w,.119,0,-.1,0,10);
   for(let n=0;n<5;n++){
    const a=n*2.4;
    l.cyl(origin,sulphur,.286*w,.487*w,.469+1.3*r(),w*Math.cos(a),-.45,w*Math.sin(a),5)
   }
   if(!j){
    l.glow(origin,0xff5819,0,.416,0,19,14,.856);
    const obj=l.group(origin,0,.46,0);obj.updateWorldMatrix(true,false);
    pipes.push({d,pos:obj.getWorldPosition(V()),obj,sx,i})
   }
  }
 }
 l.batch(vents);
 const spray=(light,per)=>{
  const base=[],attributes=[];
  for(const p of pipes)for(let i=0;i<per;i++){
   base.push(...p.pos.toArray());
   attributes.push(r(),r(),r()*TAU,r())
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(base,3));
  geo.setAttribute('seed',new T.Float32BufferAttribute(attributes,4));
  const mat=new T.ShaderMaterial({
   uniforms:{t:m.tide},
   defines:{CINDER:light?1:0},transparent:true,depthWrite:false,blending:light?T.AdditiveBlending:T.NormalBlending,
   vertexShader:`attribute vec4 seed;uniform float t;varying vec4 color;
    void main(){
     float age=fract(seed.x+t*(.046+.085*seed.w)+float(CINDER)*t*.047);
     vec3 w=position;
     float r=(.778+5.31*age)*(seed.y+.327);
     w.y+=age*(39.+14.*seed.w);
     w.x+=r*sin(seed.z+5.*age)+age*3.*sin(.3*t+seed.w*3.);
     w.z+=r*cos(seed.z+4.*age);
     vec4 view=modelViewMatrix*vec4(w,1.);
     gl_Position=projectionMatrix*view;
     float s=(1.-smoothstep(61.,129.,-view.z))*(1.-smoothstep(.338,1.,age));
     if(CINDER==1){
      gl_PointSize=clamp((43.+124.*seed.y)/max(-view.z,1.),1.,15.);
      color=vec4(mix(vec3(.85,.133,.029),vec3(1.,.69,.24),seed.y),s);
     }else{
      float rad=1.812+14.9*age+2.336*seed.y;
      gl_PointSize=clamp(681.*rad/max(-view.z,1.),3.,246.);
      float warm=(1.-smoothstep(.012,.27,age))*(.48+.32*seed.x);
      vec3 tint=mix(vec3(.008,.009,.02),vec3(.721,.087,.012),warm);
      color=vec4(tint,s*(.207+seed.y*.26)*smoothstep(.001,.081,age));
     }
    }`,
   fragmentShader:`varying vec4 color;
    void main(){
     vec2 st=gl_PointCoord*2.-1.;float sq=dot(st,st);
     if(sq>1.)discard;
     float k=(1.-sq);
     if(CINDER==0)k*=.77+.16*sin(14.*st.x+2.*sin(11.*st.y))+.08*sin(st.y*31.);
     gl_FragColor=vec4(color.rgb,color.a*k*k);
    }`
  });
  const node=l.set(new T.Points(geo,mat),area);node.frustumCulled=false;node.renderOrder=light?2:1
 };
 spray(true,135);spray(false,41);
 world.register(area,2458,3041,(l,t,d)=>{
  if(d<2580||d>2888)return;
  const pipe=pipes.reduce((a,b)=>Math.abs(a.d-d-13)<Math.abs(b.d-d-13)?a:b);
  const a=pipe.sx>0;
  world.lights.key(pipe.obj,0,3.15,.84,a?0xff7a26:0x81dfed,28,1355+126*Math.sin(t*5.3)+l.islands.choir.hit*475);
 })
}

;

// ---- lucern ----
// Ruins in the brine. Rib springers, lancet windows and vaults follow the
// curvature of the track, which is not parallel to the ocean floor.
function glassBasilica(world){
 const l=world.l,h=world.stone,r=rng(74522),area=l.group(),nave=l.group(area);
 const spar=l.kit.mat('calcite',0x8796ab,.433,.263),obsidian=l.kit.mat('ebony',0x272d47,.328,.531);
 const silver=l.kit.mat('pewter',0xb2b2a7,.268,.72),violet=l.basic(0xad8ffd);
 const glass=paint(384,768,(c,w,h)=>{
  c.fillStyle='#152039';c.fillRect(0,0,w,h);c.save();c.translate(w/2,482);
  for(let j=-2;j<3;j++){
   c.save();c.translate(j*69,0);
   for(let i=-12;i<7;i++){
    c.fillStyle=['#a67adb','#5a56dd','#00b0cf','#154b73','#e6bbee'][Math.floor(5*r())];
    c.beginPath();c.moveTo(-31,i*40);c.lineTo(0,i*40-39);c.lineTo(31,i*40);c.lineTo(0,i*40+39);c.closePath();c.fill();
    c.strokeStyle='#122448';c.lineWidth=4;c.stroke()
   }
   c.restore()
  }
  c.restore();c.translate(w/2,249);c.fillStyle='#0b1229';c.beginPath();c.arc(0,0,178,0,TAU);c.fill();
  for(let i=0;i<16;i++){
   c.rotate(TAU/16);c.lineWidth=4;c.strokeStyle='#456491';c.fillStyle=i%2?'#a67dfd':'#72e4f2';
   c.beginPath();c.ellipse(0,95,16,74,0,0,TAU);c.fill();c.stroke();
   c.fillStyle='#463d93';c.beginPath();c.ellipse(0,106,11,45,0,0,TAU);c.fill()
  }
  c.fillStyle='#ffecc4';c.beginPath();c.arc(0,0,29,0,TAU);c.fill();
  c.resetTransform();grain(c,w,h,44)
 });
 const stained=new T.MeshStandardMaterial({map:glass,emissive:0xafeef3,emissiveMap:glass,emissiveIntensity:.68,roughness:.284,metalness:.44,side:T.DoubleSide});
 const halos=[];
 for(let i=0;i<14;i++){
  const d=2849+18.33*i;
  const col=locateAlong(l,d,0,0,true,nave);
  for(const s of [-1,1]){
   const x=s*(i<5?14.413:25.772),y=r()*2;
   const rise=i>=5&&s===-1?9+r()*11:20+10*r();
   const wall=l.group(col,x,0,0);
   wall.rotation.z=-s*.042*r();
   l.cyl(wall,obsidian,1.916,3.413,76+rise,0,(rise-76)*.5,0,8);
   for(const k of [0,1,2,3,4,5]){
    const a=k*TAU/6;
    l.cyl(wall,k%2?spar:h.copper,.368,.97,48+rise,Math.sin(a)*2.16,(rise-48)*.5,Math.cos(a)*2.16,6)
   }
   for(let up of [rise-2,rise-3.22,9.344,-8,-9.3,-18])l.cyl(wall,h.trim,2.741,2.868,.496,0,up,0,9);
   for(let n=-1;n<=1;n++)l.cyl(wall,n===0?h.copper:spar,.051,n===0?2.095:.74,n===0?16:9,n*2.37,rise+(n===0?7.41:1.273),0,6);
   l.ball(wall,i%2?h.torch:violet,0,rise+15.33,0,.421,.681,.473,9);
   if(i%2===0){
    l.face(wall,stained,10.733,21.151,-s*1.043,y+2.5,-8.459,-s*PI*.5);
    for(let j=0;j<3;j++)l.path(wall,silver,
     [[-s*1.4,4,-2-j],[-s*1.62,12,-4-j],[-s*1.75,16-2*j,-8.6],[-s*1.56,12,-13+j],[-s*1.4,4,-15+j]],.181,16,5);
    l.glow(wall,i%4?0xb28df7:0x7ad9fa,-s*2.54,5.15,-8.6,13.81,21.931,.438)
   }
   if(i<5||i>12){
    const node=l.group(col,0,0,0);
    for(let d0 of [-1,0,1]){
     const z=d0*.631;
     l.path(node,d0?silver:spar,[[x,3,z],[x*.948,12,z],[x*.694,19,z],[x*.399,23.416,z],[0,27.556,z]],d0?.267:.928,17,7);
    }
    l.box(node,h.copper,Math.abs(x)+.54,.658,.951,x*.5,19.416,-9.13);
    for(let k=0;k<4;k++)l.cyl(node,obsidian,.161,.213,10.643,x*(.218+.184*k),23,-8.71,7)
   }
  }
  if(i<4||i>11){
   const rose=l.group(col,0,15.387,-3);
   for(const k of [5.6,5.163,2.417])l.ring(rose,k===5.163?h.torch:h.trim,0,0,0,k,.183,33);
   for(let j=0;j<12;j++){
    const petal=l.group(rose);petal.rotation.z=TAU*j/12;
    l.ring(petal,h.copper,0,3.865,0,.882,.134,9).scale.y=1.866;
    l.ball(petal,j%2?violet:h.torch,0,3.71,0,.187,.571,.131,6)
   }
   l.glow(rose,0xb79dea,0,0,.751,21.411,15.361,.361);halos.push(rose)
  }
 }
 l.batch(nave);
 // A large school, drawn in three calls. Each blown-glass bell is elastic;
 // tendrils lag the contraction instead of scaling with the whole object.
 const free=locateAlong(l,2987,0,0,false,area);
 const seeds=Array.from({length:164},(_,i)=>{
  const angle=2.4*i;
  const size=.53+2.193*r(),p=l.line.center(2865+242*r());
  const place=p.p.clone().addScaledVector(p.r,(10+47*r())*(i%2?-1:1));
  place.y+=r()*52-22;
  return {place,size,angle}
 });
 const geo=veilGrid(17,8,(a,b)=>{
  const k=Math.sin(b*1.92+.003)*(.961+.059*Math.cos(a*TAU*8));
  return [Math.cos(TAU*a)*k,Math.cos(b*1.92),Math.sin(TAU*a)*k]
 },true);
 const lamps=new T.ShaderMaterial({
  uniforms:{time:world.m.tide},side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`varying vec2 v;varying float angle,depth;uniform float time;
   void main(){
    v=uv;vec3 p=position;angle=instanceMatrix[3].x*.76;
    float pulse=sin(time*2.7+angle);
    p.xz*=1.+.089*pulse;p.y*=1.-.21*pulse;
    vec4 world=instanceMatrix*vec4(p,1.);
    world.y+=1.43*pulse+sin(time+angle*1.76);
    vec4 mv=modelViewMatrix*world;gl_Position=projectionMatrix*mv;depth=-mv.z;
   }`,
  fragmentShader:`varying vec2 v;varying float angle,depth;
   void main(){
    float row=pow(.5+.5*cos(v.x*50.265),8.);
    vec3 hue=mix(vec3(.36,.14,.87),vec3(.21,.89,.99),.5+.5*cos(angle));
    float glow=.19+.377*row+.46*pow(v.y,4.)+.39*pow(1.-v.y,5.);
    gl_FragColor=vec4(hue*(.377+glow),glow*(1.-smoothstep(54.,155.,depth)));
   }`
 });
 const bells=l.instances(area,geo,lamps,seeds.length,(o,i)=>{
  o.position.copy(seeds[i].place);o.scale.setScalar(seeds[i].size);o.rotation.z=seeds[i].angle*.0006
 });
 const filaments=[],colors=[];
 for(let i=0;i<seeds.length;i++){
  const {place,size,angle}=seeds[i];
  for(let j=0;j<4;j++)for(let v=0;v<7;v++)for(let k=v;k<=v+1;k++){
   const s=k/7;
   filaments.push(place.x+size*(Math.sin(j*1.571)*.63+s*.333),place.y-size*(.16+s*(1.67+.53*Math.sin(j+angle))),place.z+size*(Math.cos(j*1.571)*.61+s*.28));
   colors.push(place.x*.76,s,angle)
  }
 }
 const thin=new T.BufferGeometry();
 thin.setAttribute('position',new T.Float32BufferAttribute(filaments,3));thin.setAttribute('state',new T.Float32BufferAttribute(colors,3));
 const lines=new T.ShaderMaterial({uniforms:{time:world.m.tide},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   vertexShader:`uniform float time;varying float f;attribute vec3 state;
    void main(){
     vec3 p=position;
     p.x+=state.y*.4*sin(state.z+time*2.7-3.1*state.y);
     p.y+=1.43*sin(time*2.7+state.x-.39*state.y)+sin(time+state.x*1.76);
     vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
     f=(1.-state.y*.77)*(1.-smoothstep(25.,116.,-mv.z))*.328;
    }`,
   fragmentShader:`varying float f;void main(){gl_FragColor=vec4(.49,.611,.918,f);}`});
 const tentacles=l.set(new T.LineSegments(thin,lines),area);
 const drift=l.group(free);l.dust(drift,2464,[212,135,229],0xbdafff,.111,.75);
 world.register(area,2630,3349,(l,t,d)=>{
  drift.rotation.y=t*.026;
  tentacles.position.x=bells.position.x=1.463*Math.sin(t*.63);
  tentacles.position.z=bells.position.z=1.194*Math.cos(t*.41);
  for(let j=0;j<halos.length;j++)halos[j].children.forEach(s=>{if(s.isSprite)s.material.opacity=.33+.19*Math.sin(t*1.293+j)});
  if(d>2821&&d<2883)world.lights.key(halos[1],0,-2.931,2.071,0x9386fc,23.21,532.81)
 })
}

// A rib cage splitting above the two possible ascents. Bone surfaces have
// a real porous silhouette. Their interior hairline crack is bioluminescent.
function gatesAbove(world){
 const l=world.l,h=world.stone,r=rng(212625),area=l.group(),arc=l.group(area);
 const p=l.line.pointsOfChoice[7],lamps=[];
 const glass=l.kit.mat('coldGlass',0x1b4846,.331,.571);
 for(const leg of p.legs){
  for(let i=0;i<15;i++){
   const u=.214+i*.041,s=leg.side;
   const a=l.group(arc),f=leg.at(leg.mToStation(leg.length*u));
   a.position.copy(f.p);a.quaternion.copy(f.q);
   const c=s===1?17:11,k=.79+.114*Math.sin(i*.86);
   const x=13.62*s*k;
   l.box(a,glass,1.192,28+c,1.378,x,c*.5-14,0,.079);
   l.box(a,h.copper,1.53,2.81,1.662,x,c-2.28,0,.17);
   l.box(a,h.copper,.198,c+5,.777,x-.63*s,(c-5)*.5,0);
   for(const j of [0,1,2])l.box(a,h.lamp,1.57,.174,1.7,x,c-j*.421-.931,0);
   if(i%3>0){
    const span=4.37+r()*5;
    const a0=l.group(a,x,c-.631,0);a0.rotation.z=s*(.112-r()*.433);
    l.box(a0,glass,span,.551,.712,-s*span*.5,0,0);
    l.box(a0,h.copper,span,.119,.821,-s*span*.5,-.26,0);
    l.rod(a0,h.copper,[0,-4.91,0],[-s*3.94,0,0],.112);
    if(i%2===1)bronzeFoundry(l,a0,-s*span,-.564,0,1.13)
   }
   const g=l.group(a,x-s*.92,c*.42,0);lamps.push(g);
   for(let j=0;j<3;j++)l.box(g,h.torch,.23,.268+j*.16,1.22,0,j*.622,0);
   if(!(i%3))l.glow(g,s===1?0xd5f69b:0xaaeeff,-s,0,0,9.344,13,.362)
  }
 }
 l.batch(arc);
 for(const leg of p.legs){
   const f=leg.at(leg.mToStation(leg.length*.498)),wind=l.group(area);
   wind.position.copy(f.p);wind.quaternion.copy(f.q);
   const curtain=aurora(l,wind,[leg.side*12,6,0],[59,15,11],leg.side===1?0xd6fcbd:0x68ecec,7.228+leg.side,111);
   curtain.rotation.y=PI*.5;
 }
 const surf=locateAlong(l,3526,0,0,true,area);
 const spray=l.dust(surf,2608,[114,146,132],0xd7f5fb,.197,.604);
 world.register(area,3172,3789,(l,t,d)=>{
  spray.rotation.y=.118*t;spray.position.y=6*Math.sin(t*2.014);
  if(d>3363&&d<3502){
   const j=(p.side===1?15:0)+clamp(Math.round(((d-3368)/151-.184)*24.392),0,14);
   world.lights.key(lamps[j],0,.41,1.37,p.side===1?0xebdb94:0x81dcee,17.4,412)
  }
 })
}

;

// ---- outriders ----
// A pressure transient passing through the headlight. At no point is there
// an opaque figure or a sprite moving towards the viewer.
function voidSurge(w,mode){
 const l=w.l,root=l.group();
 const trait=[
  {pattern:2,box:[11.25,9.112,6],cold:0x165959,hue:0xff5423,far:0x99ffec},
  {pattern:4,box:[6.84,8.73,4.91],cold:0x456281,hue:0xc7cbff,far:0x9ddddc},
  {pattern:1,box:[18,7.33,5.42],cold:0x2b2733,hue:0xffaf48,far:0xffd38c}
 ][mode];
 const {pattern,box,cold,hue,far}=trait;
 const current=brume(l,root,pattern,[0,.42,0],box,cold,hue,1.68+mode,1.234);
 const tail=aurora(l,root,[0,0,.022],[box[0]*.57,box[1]*.57,1.02],far,6.582+mode,mode===1?84:44,mode===1);
 const heart=ghostMark(l,root,'残迹',[0,0,1.66],mode===0?2.12:mode===1?.851:1.657,hue,mode===1?5:mode===0?0:3,mode+.829);
 smokeScatter(l,root,[0,0,0],[box[0]*.44,box[1]*.452,1.64],far,186,78+mode);
 return {root,snap(t,k){
  const dim=pref.comfort?.64:1;
  tail.rotation.z=mode===1?.416*Math.cos(t*1.067)+.268*k:-.221-.21*k;
  current.u.weight.value=(.811+.54*k)*dim;
  current.field.rotation.z=.37*Math.sin(t*.851)+k*.328;
  heart.node.rotation.z=mode===1?-.53:t*.371;
  heart.node.scale.setScalar(.623+.511*k);
  heart.mat.uniforms.strength.value=(.477+.528*k)*dim;
  tail.material.uniforms.strength.value=(.361+.635*k)*dim
 }}
}
const closeIncidents=[
 [178,'wing',-1],[687,'maw',1],[830,'wing',1],
 [1286,'wing',-1],[1547,'veil',1],[1937,'wing',1],
 [2104,'veil',-1],[2314,'maw',-1],[2581,'maw',1],
 [2837,'veil',-1],[3092,'maw',1],[3331,'veil',-1],
 [3577,'wing',-1],[3937,'veil',1],[4186,'wing',1],[4366,'veil',-1]
];
function veiledWitnesses(world){
 const l=world.l,group=l.group();
 const copies=Array.from({length:5},(_,i)=>{
   const v=l.group();brume(l,v,i%2?4:2,[0,0,0],i%2?[22,57,15]:[38,33,17],0x315661,0x75cec7,7.935+i,.855);
   ghostMark(l,v,'遗光',[0,1,4],i%2?3.179:6.431,i%2?0xd5fbfe:0xffc786,3+(i%4),6.33+i);
   return v
 });
 group.add(...copies);group.visible=false;
 return {group,copies,update(t,d,stress){
  group.visible=stress>.15;
  if(!group.visible)return;
  for(const [i,node] of copies.entries()){
   const surge=riseFall(stress,.142+i*.144,.274+i*.145,1.25,1.5);
   node.visible=surge>.013;
   if(!node.visible)continue;
   const a=t*.078+2.19*i,y=6*Math.sin(a*1.63),side=i%2?-1:1;
   const anchor=l.line.at(l.line.advance(d,(i%3===0?69:37)+19*Math.cos(a)));
   const off=(31+14*Math.sin(a*1.6))*side;
   node.position.copy(anchor.p).addScaledVector(anchor.r,off);
   node.position.y=l.cam.position.y>0?Math.max(17,anchor.p.y)+15+y+5*i:Math.min(-16,anchor.p.y+y-5*i);
   node.scale.setScalar((.682+.16*i)*(.741+.54*surge)*surge);
   node.lookAt(l.cam.position);
   node.rotateZ(-side*(.118+.238*Math.sin(a*1.713)))
  }
 }}
}
class UnderPressure{
 constructor(world){
  this.world=world;
  this.sightings={maw:voidSurge(world,0),veil:voidSurge(world,1),wing:voidSurge(world,2)};
  this.phantoms=veiledWitnesses(world);
  const l=world.l;
  this.rapid=l.group();
  aurora(l,this.rapid,[0,1,-12],[28,8,17],0xffba63,31.7,31);
  smokeScatter(l,this.rapid,[0,-2,-6],[15,4,11],0xff9f5a,439,316);
  this.reset()
 }
 reset(){
  this.hush=0;this.count=0;this.revealed=new Set();this.shockAt=-999;
  for(const k of Object.values(this.sightings))k.root.visible=false;
  this.phantoms.group.visible=this.rapid.visible=false;
  this.sighting=null;
  this.encounters=closeIncidents.map(([d,type,s],i)=>({d,type,s,season:1,mirror:Math.random()<.22?-1:1,i}));
  for(const [d,type,s]of [[276,'veil',1],[754,'maw',1],[1426,'veil',-1],[1711,'wing',1],[2217,'maw',-1],[2733,'veil',1],[3048,'maw',1],[3486,'wing',-1],[4094,'veil',1],[4429,'wing',1]]){
   this.encounters.push({d,type,s,season:2,mirror:1,i:d})
  }
  this.encounters.sort((a,b)=>a.d-b.d)
 }
 update(l,dt){
  const {t,d,report:b}=l;
  for(const k of Object.values(this.sightings))k.root.visible=false;
  this.rapid.visible=false;this.sighting=null;this.hush=0;
  const playing=l.phase==='travel'&&pref.scare>0;
  const stress=playing&&b?.on?b.hallucination:0;
  this.phantoms.update(t,d,d>1436&&d<4451?stress:0);
  if(!playing||b?.fork||b?.job||b?.holdCourse>l.age+.04)return;
  const c=this.encounters.find(u=>d>=u.d-24&&d<=u.d+19);
  if(!c||(c.season>1&&stress<.325)||pref.scare<2&&c.type==='veil')return;
  const delta=d-c.d,side=c.s*c.mirror;
  const soft=pref.comfort||pref.scare<2;
  this.hush=soft?0:.683*riseFall(delta,-24,-16,-9.2,-3.47);
  const k=riseFall(delta,-10.7,-2.1,1.06,8.87),fade=riseFall(delta,-24,-15,11,19);
  const a=this.sightings[c.type],g=a.root,h=l.line.at(l.line.advance(d,1.17));
  const v=c.type==='veil',f=c.type==='wing',jet=f||c.i===7;
  const sweep=jet?smooth((delta+6.8)/11.6):0;
  const close=(soft?.633:1)*fade,scale=(v?.905:f?1.67:1.198)*close;
  const sideX=side*(jet?mix(8.3,-8.3,sweep):(v?6.64-5.47*k:10.783-9.714*k));
  const altitude=jet?4.397-1.193*k:v?2.81-.45*k:3.18-.97*k;
  const far=jet?8.61:v?5.3:7.12;
  const offset=far+(1-k)*(delta<0?21:-14)+(soft?7:0);
  g.position.copy(h.p).addScaledVector(h.f,offset).addScaledVector(h.r,sideX).addScaledVector(h.u,altitude+(jet?5.1*(1-k):.47*Math.sin(t*2.61)));
  g.quaternion.copy(h.q);
  g.rotateY(-(sideX*.05+(jet?.597*side:0)));g.rotateZ((jet?.246:.166)*side+.072*Math.cos(t*3.411));g.rotateX(jet?.31:.149);
  g.scale.setScalar(scale);
  g.visible=scale>.019;
  if(!g.visible)return;
  a.snap(t,k);
  this.sighting=c.type;
  if(f){
   this.rapid.visible=true;this.rapid.position.copy(g.position);this.rapid.quaternion.copy(g.quaternion);
   this.rapid.scale.setScalar(fade)
  }
  if(!l.paused&&!busy&&delta>-10.5&&!this.revealed.has(c.i)){
   this.revealed.add(c.i);this.count++;
   // The object is reused for later passes. Freeze this source at its final
   // trajectory once it has left so the tail cannot jump to another place.
   let old=g.getWorldPosition(V()),at=g;
   const anchor=p=>{if(at.visible&&Math.abs(l.d-c.d)<20)at.getWorldPosition(old);p.copy(old)};
   const variant=v?'shards':f?'swarm':'maw';
   const n=fieldTake(fx.field,variant,anchor,(soft?.271:.623)*(v?.741:1),{radius:8.7,wet:1.068,wall:v?.168:.283,rate:(v?.633:f?.811:1.073)+.049*Math.cos(t),skip:(v?.188:f?1.159:.472),doppler:1.14});
   if(n){n.shape=tideAnalysis(n.source.buffer);n.mass=soft?.11:.72;n.kind=variant;this.world.choir.live.add(n)}
  }
  const go=k*(soft?.174:1);
  if(go>.081&&g.visible){
   this.world.lights.key(g,v?1.11:-2.39,v?.327:1.116,v?2.56:3.29,v?0xd6d0f7:f?0xf99241:0x54dcd5,v?3.42:5.4,go*(v?13.621:43.37),v?1.8:3.189)
  }
  if(!soft&&!l.paused&&delta>-.4&&delta<3&&d-this.shockAt>12){
   this.shockAt=d;l.shudder=Math.max(l.shudder,.556);
   if(f&&c.season===1)l.flash=Math.max(l.flash,.291);
   fx.play(v?'knock':f?'rattle':'pulse',.39*side,.496+stress*.139)
  }
 }
}

;

// ---- outreach ----
// Each district and each echo has an independent acoustic anchor and
// visibility interval. The odometer of either branch leads back to the same
// place. Retiring a district never restarts a film or disposes a seat.
class FurtherSea{
 constructor(l){
  this.l=l;this.m=l.beasts.m;this.encounters=[];this.banks=[];this.emitters={};
  this.stone=foundrySurfaces(l);this.lights=new TidelineLighting(l);this.choir=new CreatureChoir(l,this);
  eclipseWarden(this);keelEater(this);glassQueen(this);narrowHost(this);burdenedSky(this);hungCity(this);lostStation(this);floatingReef(this);riftShelf(this);strickenKeel(this);blackSmokers(this);glassBasilica(this);gatesAbove(this);
  this.horrors=new UnderPressure(this);
  this.reset()
 }
 register(group,lower,upper,step){
  // Matrix propagation in three.js is independent of visibility. Offscreen
  // scenery is only touched when it re-enters the composition. localToWorld
  // still computes an offscreen anchor independently for the sound field.
  const update=group.updateMatrixWorld;
  group.updateMatrixWorld=function(force){if(this.visible)update.call(this,force)};
  group.visible=false;this.banks.push({group,lower,upper,step});return group
 }
 encounter(group,tag,node,[lower,upper],from,to,name,marks,step){
  this.emitters[tag]=node;this.encounters.push({tag,name,from,to,marks,node});
  this.register(group,lower,upper,step)
 }
 reset(){
  this.choir.reset();this.past=-1;this.seen=new Set();
  this.horrors?.reset();
  for(const set of this.banks)set.group.visible=false
 }
 update(l,dt){
  const d=l.d,t=l.t;
  this.choir.update(dt);
  this.lights.cast(l,this.choir);
  for(const g of this.banks){
   g.group.visible=d>=g.lower&&d<=g.upper;
   if(g.group.visible&&g.step)g.step(l,t,d,dt)
  }
  this.horrors?.update(l,dt);this.past=d
 }
 track(d){
  const key=this.encounters.find(j=>d>=j.from-57&&d<=j.to+37);
  if(!key)return;
  return {value:riseFall(d,key.from-57,key.from+3,key.to-16,key.to+37),point:key.marks[0].node.localToWorld(key.marks[0].local.clone())}
 }
 close(){this.choir.reset()}
}
;

// ---- lifeline ----
// Draw in CSS pixels. Both live ends consume towards the centre of the window.
class LivingFuse{
 constructor(){
  this.el=$('lifeline');this.c=this.el.getContext('2d',{alpha:true});
  this.sparks=[];this.r=rng(7009);this.elapsed=0
 }
 clear(){this.sparks.length=0;this.elapsed=0}
 draw(fraction,dt){
  const el=this.el,c=this.c,w=innerWidth,h=134,ratio=clamp(devicePixelRatio,1,1.8),x=w/2;
  const n=Math.round(w*ratio),m=Math.round(h*ratio);
  if(el.width!==n||el.height!==m){el.width=n;el.height=m}
  c.setTransform(n/w,0,0,m/h,0,0);c.clearRect(0,0,w,h);c.save();c.translate(x,h/2);
  const t=this.elapsed+=dt,len=Math.max(.1,fraction*x);
  c.fillStyle='#ca27214a';c.fillRect(-x,-.54,w,1.08);
  c.save();c.beginPath();c.rect(-len,-55,len*2,110);c.clip();
  c.beginPath();c.moveTo(-len,0);
  // A single ECG pulse flashes through the filament. Its distance marks real time.
  const beat=1.139-.496*(1-fraction),centre=(mod(t/beat,1)-.5)*x*2.26;
  for(let [dx,y] of [[-52,0],[-41,-3],[-28,0],[-17,0],[-11,5],[-2,-24],[5,14],[11,-2],[15,0],[22,0],[29,-4],[40,0],[51,0]])c.lineTo(centre+dx,pref.comfort?y*.36:y);
  c.lineTo(len,0);
  c.lineCap='round';c.lineJoin='round';
  for(let [v,col]of [[19,'#ea1c1411'],[10,'#fe130f40'],[5.5,'#fd181cbb'],[2.71,'#ff3325'],[1.23,'#ffd8ae']]){
   c.strokeStyle=col;c.lineWidth=v;c.stroke()
  }
  c.restore();
  c.globalCompositeOperation='lighter';
  for(const s of [-1,1]){
   const x=s*len;
   const gradient=c.createRadialGradient(x,0,0,x,0,39);
   for(const [u,g]of [[0,'#ffffb9'],[.1,'#ffaa56'],[.27,'#ff3b125f'],[1,'#ff100200']])gradient.addColorStop(u,g);
   c.fillStyle=gradient;c.fillRect(x-41,-41,82,82);c.fillStyle='#fff2cc';
   c.fillRect(x-2.9,-2.1,5.8,4.2);c.fillRect(x-.55,-8,1.1,16);c.fillRect(x-10,-.6,20,1.2);
   if(dt>0)for(let i=0;i<(pref.comfort?1:2);i++)this.sparks.push({
    x,y:this.r()*6-3,vx:s*(55+109*this.r()),vy:57-207*this.r(),life:.097+.262*this.r(),age:0,hot:this.r()>.66})
  }
  for(let i=this.sparks.length-1;i>=0;i--){
   const p=this.sparks[i];p.age+=dt;
   if(p.age>p.life){this.sparks.splice(i,1);continue}
   c.globalAlpha=clamp(1-p.age/p.life);c.strokeStyle=p.hot?'#ffb03e':'#ff4111';c.lineWidth=p.hot?1.7:1;
   c.beginPath();c.moveTo(p.x,p.y);p.x+=dt*p.vx;p.y+=p.vy*dt;p.vy+=dt*100;
   c.lineTo(p.x+.021*p.vx,p.y+.021*p.vy);c.stroke()
  }
  c.restore()
 }
}
// Labels accept clicks as well as diagonal swipes. Keep a gesture consumed after
// selecting a track, so the same finger never opens a screen or moves the view.
for(const [id,sign] of [['westButton',-1],['eastButton',1]]){
 const button=$(id);
 let hold=null;
 button.onpointerdown=e=>{
  if(!active()||!live?.report?.fork)return;
  hold={id:e.pointerId,x:e.clientX,y:e.clientY};button.setPointerCapture(e.pointerId)
 };
 const move=e=>{
  if(hold&&e.pointerId===hold.id&&active()){
   live.report?.swipe(e.clientX-hold.x,e.clientY-hold.y,hold);
   hold.x=e.clientX;hold.y=e.clientY
  }
 };
 button.onpointermove=move;button.onpointercancel=()=>{hold=null};
 button.onpointerup=e=>{move(e);if(hold&&!hold.used&&active())live.report?.pick(sign);hold=null};
 button.onclick=e=>{if(!e.detail&&active())live.report?.pick(sign)}
}

;

// ---- survey ----
// Observation only. A target is a local coordinate carried by the moving fog.
const watchList=(l)=>{
 const {deep,sky,bell}=l.beasts;
 const set=(lead,end,creature,parts)=>({
  lead,end,creature,parts,part:parts[Math.floor(Math.random()*parts.length)],
  required:Math.floor(rand(15,25))/10,started:false,done:false,finished:false,run:0,best:0,drop:0,visible:false,score:0
 });
 return [
  set(374,448,'沉井看守',deep.marks),
  set(534,646,'提灯回声',bell.marks),
  set(1034,1132,'天幕之主',sky.marks.slice(0,3)),
  set(1154,1277,'天幕之主',sky.marks.slice(3)),
  ...(l.islands?.encounters||[]).map(e=>set(e.from,e.to,e.name,e.marks))
 ]
};
class Survey{
 constructor(l){
  this.l=l;this.on=true;this.ndc=V();this.focus=V();this.guide=new T.Quaternion();this.q=new T.Quaternion();
  this.fuse=new LivingFuse();this.reset()
 }
 reset(){
  this.holdCourse=0;this.san=100;this.disorder=0;this.hallucination=0;this.tasks=watchList(this.l);
  this.fork=null;this.job=null;this.forkBlend=0;this.once=false;this.level=1;this.nextBeat=0;
  this.compass=null;this.settled=false;this.arriveTime=0;this.seconds=0;
  for(const p of this.l.line.pointsOfChoice){
   p.choice=null;p.side=0;p.onTime=false;p.seconds=0;
   for(const [j,o] of p.signals.entries()){o.lamp.color.set(j?'#fac98e':'#9ceacb');o.hint.material.opacity=.63}
  }
  this.hud(false);this.meter()
 }
 hud(visible){
  $('survey').hidden=!visible;$('sanStrip').hidden=!visible;
  $('splitTime').hidden=!this.fork||!visible;$('gazeInfo').hidden=!this.job||!visible;
  $('gazeDot').hidden=!this.job||!visible;
  $('playHud').classList.toggle('crossing',!!this.fork&&visible)
 }
 meter(){
  const count=this.tasks.filter(x=>x.done).length;
  put('sanValue',String(Math.round(this.san)));put('rollCount',count+' / '+this.tasks.length);
  $('sanStrip').style.setProperty('--amount',this.san+'%');
  $('sanStrip').classList.toggle('strained',this.san<=44)
 }
 change(n){
  const was=this.san;this.san=clamp(was+n,0,100);this.meter();
  const el=$('sanDelta'),step=this.san-was;
  if(step){el.textContent=(step>0?'+':'−')+Math.abs(step);el.style.color=step>0?'#94f7d4':'#ffb391';el.getAnimations?.().forEach(a=>a.cancel());el.animate?.([{transform:'translateY(0px)',opacity:1},{transform:'translateY(-6px)',opacity:1,offset:.54},{transform:'translateY(-14px)',opacity:0}],{duration:1590,fill:'both'})}
 }
 alert(j){
  this.l.resetOutlook();this.compass=null;this.fuse.clear();closeTray();
  const seconds=pref.comfort?6.1:4.8;
  this.fork={p:j,remain:seconds,seconds};
  this.hud(true);retake();cue('');
  put('junctionNo','分岔 '+formatNum(j.id+1));
  put('routeWest',j.names[0]);put('routeEast',j.names[1]);
  fx.play('ticket',0,.92);fx.play('sonar',0,.43)
 }
 pick(sign,automatic=false){
  if(!this.fork||this.l.paused||!active())return;
  const {p,remain,seconds}=this.fork;
  p.choice=p.legs[sign===-1?0:1];p.side=sign;p.onTime=!automatic;p.seconds=seconds-remain;
  const which=p.names[sign===-1?0:1];
  for(const marker of p.signals){
   marker.lamp.color.set(marker.sign===sign?(sign===1?'#ffcd81':'#83ffdb'):'#425058');marker.hint.material.opacity=marker.sign===sign?.98:.04
  }
  this.fork=null;this.hud(true);retake();
  this.holdCourse=this.l.age+1.52;
  this.compass=p;this.level=Math.max(.53,this.level);
  this.l.shudder=.16;
  if(automatic){this.change(-17);fx.play('pulse',sign*.4,.79)}
  fx.play('lock',sign*.63,.66);
  cue(automatic?'错过道岔，转入「'+which+'」　理智 −17':(sign<0?'← 左线　':'右线 →　')+which,2.5)
 }
 swipe(dx,dy,d){
  if(d?.used)return true;
  if(!this.fork)return false;
  if(this.l.paused)return true;
  if(!d&&document.pointerLockElement)d=this.fork;
  if(!d)return true;
  d.sx=(d.sx||0)+dx;d.sy=(d.sy||0)+dy;
  const threshold=clamp(innerWidth*.017,12,26);
  if(Math.abs(d.sx)>=threshold&&Math.abs(d.sx)>=Math.abs(d.sy)*.28){
   d.used=true;d.total=1e5;this.pick(Math.sign(d.sx))
  }
  return true
 }
 point(j=this.job){
  if(!j)return null;
  const part=j.part;
  return part.node.localToWorld(this.focus.copy(part.local))
 }
 request(t){
  t.started=true;this.job=t;this.change(-13);this.hud(true);
  cue('');retake();
  put('gazeIndex','注视 '+formatNum(this.tasks.indexOf(t)+1)+'　/　'+t.creature);put('gazePart',t.part.name);
  fx.at('sonar',this.point().clone(),.74,{radius:87,wet:.78,sec:2.8})
 }
 finish(j,success){
  j.finished=true;j.done=success;j.best=Math.max(j.best,j.run);
  j.score=success?1:Math.min(.5,j.best/j.required*.5);
  this.job=null;
  if(success){
   const recovered=100-this.san;this.change(20);fx.play('ticket',.13,.92);fx.play('switch',-.11,.56);
   cue('注视完成　'+j.part.name+'　理智 +'+Math.min(20,recovered),2.4)
  }else{
   this.change(-7);cue(j.creature+' 已远去　理智 −7',2.3)
  }
  this.hud(true);this.meter()
 }
 before(dt){
  const l=this.l;l.realDt=l.paused?0:dt;
  if(l.phase==='travel')this.seconds+=l.realDt;
  if(!this.on||l.phase!=='travel')return dt;
  if(!this.once){this.hud(true);this.once=true}
  if(l.paused)return dt;
  if(!this.fork){
   const j=l.line.pointsOfChoice.find(p=>!p.choice&&l.d>=p.from-13&&l.d<p.from);
   if(j)this.alert(j)
  }
  if(this.fork){
   const f=this.fork;
   f.remain=Math.max(0,f.remain-dt);
   this.fuse.draw(f.remain/f.seconds,dt);put('forkCounter',f.remain.toFixed(1));
   if(f.remain<=0)this.pick(Math.random()<.5?-1:1,true)
  }
  this.level=damp(this.level,this.fork?.067:1,this.fork?9:4.72,dt);
  if(this.fork)this.level=Math.min(this.level,Math.max(.002,(this.fork.p.from-l.d-1.3)/((this.fork.remain+.22)*Math.max(1,l.v+2))));
  if(!this.fork&&!this.job){
   const j=this.tasks.find(j=>!j.started&&l.d>=j.lead&&l.d<j.end);
   if(j)this.request(j)
  }
  if(this.job&&l.d>=this.job.end)this.finish(this.job,false);
  this.disorder=damp(this.disorder,Math.pow(1-this.san*.01,1.38),1.6,dt);
  this.hallucination=pref.comfort||!pref.scare?0:this.disorder*pref.scare*.5*(this.fork?.24:1);
  if(l.age>=this.nextBeat&&this.disorder>.282&&pref.scare){
   fx.play('pulse',Math.sin(l.t*.3)*.34,.35+.4*this.disorder);this.nextBeat=l.age+1.78-this.disorder*1.04
  }
  return Math.max(dt*.002,dt*this.level)
 }
 frame(dt){
  const l=this.l,c=l.cam;
  if(!this.on||l.phase!=='travel')return;
  const gone=this.fork||l.age<this.holdCourse;
  this.forkBlend=damp(this.forkBlend,gone?1:0,gone?7.5:3.24,dt);
  const w=this.forkBlend;
  if(w>.001){
   const h=l.line.at(l.d),target=this.compass?.choice;
   const look=target&&l.d<this.compass.to?target.at(Math.min(l.d+38,this.compass.to)):l.line.center(l.d+38);
   c.position.lerp(h.p.clone().addScaledVector(h.u,3.52).addScaledVector(h.f,1.75),w);
   this.guide.setFromRotationMatrix(new T.Matrix4().lookAt(c.position,look.p,up));
   c.quaternion.slerp(this.guide,w)
  }
  const noise=this.hallucination,t=l.t;
  if(noise>.01&&!l.paused)c.quaternion.multiply(this.q.setFromEuler(new T.Euler(
   noise*(.018*Math.sin(3*t)+.006*Math.sin(19.9*t)),
   noise*(.017*Math.cos(2.42*t)+.005*Math.cos(12*t)),noise*.056*Math.sin(2.917*t),'YXZ')));
 }
 evaluate(dt){
  const j=this.job;
  if(!this.on||!j||this.fork||this.l.phase!=='travel'||this.settled)return;
  const l=this.l,p=this.ndc,c=l.cam;
  c.updateMatrixWorld();p.copy(this.point()).project(c);
  const w=innerWidth,h=innerHeight,px=w*.5,py=h*.5;
  const pin=$('gazeDot'),active=p.z>0&&p.z<1&&Math.abs(p.x)<=1&&Math.abs(p.y)<=1;
  const dx=p.x*px*(p.z>1?-1:1),dy=-p.y*py*(p.z>1?-1:1);
  let scale=active?1:1/Math.max(Math.abs(dx)/(px-32),Math.abs(dy)/(py-40),.001);
  const x=clamp(px+dx*scale,12,w-12),y=clamp(py+dy*scale,12,h-12);
  pin.style.transform='translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0)';
  pin.classList.toggle('edge',!active);pin.style.setProperty('--arrow',Math.atan2(dy,dx)+'rad');
  $('gazeInfo').classList.toggle('locked',active);
  if(dt>0){
   if(active){j.run+=dt;j.drop=0;j.best=Math.max(j.best,j.run)}
   else if((j.drop+=dt)>.21)j.run=0
  }
  j.visible=active;
  $('gazeArc').setAttribute('stroke-dasharray',(100*clamp(j.run/j.required)).toFixed(2)+' 100');
  $('gazeRemain').style.transform='scaleX('+clamp((j.end-l.d)/(j.end-j.lead))+')';
  put('gazeTime',Math.min(j.required,j.run).toFixed(1)+' / '+j.required.toFixed(1)+' 秒');
  if(j.run>=j.required)this.finish(j,true)
 }
 total(){
  const points=this.l.line.pointsOfChoice;
  const watched=Math.round(this.tasks.reduce((sum,x)=>sum+x.score,0)*72/this.tasks.length);
  const route=Math.round(points.filter(p=>p.onTime).length*18/points.length);
  const mind=Math.round(this.san*.1),score=watched+route+mind;
  const grade=score>=93?'S':score>=80?'A':score>=63?'B':score>=37?'C':'D';
  return {watched,route,mind,grade,score,count:this.tasks.filter(j=>j.done).length}
 }
 score(){
  const l=this.l;
  this.fork=null;this.job=null;this.settled=true;this.hud(false);this.hallucination=0;
  const {watched,route,mind,grade,score,count}=this.total(),best=Math.max(score,Number(storage.get('sightRecord',0))||0);
  storage.set('sightRecord',best);
  const sheet=this.tasks.map((j,i)=>'<article class="'+(j.done?'':'lost')+'"><b>'+formatNum(i+1)+'　'+j.creature+'</b><em>'+(j.done?'已看清':'错过')+'</em><strong>'+j.part.name+'</strong><small>'+Math.min(j.required,j.best).toFixed(1)+' / '+j.required.toFixed(1)+'s</small></article>').join('');
  const log=l.line.pointsOfChoice.map(j=>'<span class="'+(j.onTime?'':'missed')+'">'+(j.side<0?'↖ ':'↗ ')+j.names[j.side===-1?0:1]+'<small>'+(j.onTime?j.seconds.toFixed(1)+' s':'自动分流')+'</small></span>').join('');
  showPanel({id:'arrival',cap:'成天列车　/　雾笛码头　/　第 '+formatNum(l.runs)+' 趟',wide:true,title:'夜航记录',html:'<div class="scoreGrid"><div class="rankMark">'+grade+'</div><div class="totalNum"><strong>'+score+'</strong> / 100<small>本机最高 '+best+'</small></div><div class="divvy"><span>注视 '+watched+' / 72</span><span>选路 '+route+' / 18</span><span>理智 '+mind+' / 10</span></div></div><div class="sheetTitle">目击记录　'+count+' / '+this.tasks.length+' <small>最长连续注视 / 所需时长</small></div><div class="sightLog">'+sheet+'</div><div class="sheetTitle">航线记录 <small>'+Math.floor(this.seconds/60)+' 分 '+formatNum(Math.floor(this.seconds%60))+' 秒　·　剩余理智 '+this.san+'</small></div><div class="routeLog">'+log+'</div><p class="tip">看清指定部位可得满额分数。未完成的目标按连续注视时间计分，最多得一半。每次及时选路得 2 分。</p>',buttons:[['返回选场',goHome],['留在车里'],['再坐一圈',()=>l.restart(),'primary']]});
  panel().classList.add('verdict')
 }
 close(){this.hud(false);this.tasks=[];this.fuse.clear()}
}

;

// ---- ride ----
// Ocean ride. Physics uses path-length coordinates; the horizon is independent of the viewer's gaze.
const SAILS=[
 [0,'雾笛码头','末班列车即将启程。'],
 [2,'第七号引桥','云的背面，似乎有什么在游动。'],
 [4,'越过禁航线','前方是没有浮标的海面。'],
 [7,'沉没的钟楼','这片海里还亮着一座城。'],
 [10,'海沟守望者','别把那盏灯当作出口。'],
 [14,'无声回流','有些东西一直跟在车后。'],
 [17,'潮汐之门','穿过石环，列车将向上爬升。'],
 [20,'海天倒置','高处也有潮水。'],
 [22,'垂天之痕','云层被一道弧光慢慢割开。'],
 [26,'天幕下的暗流','听，它在头顶换气。'],
 [29,'归航风暴','下一道闪电里能看到灯塔。'],
 [32,'逆悬城','没有地基的楼群。'],
 [35,'食日潮','一片白色的阴影吞掉了天空。'],
 [38,'盲时车站','离站的时刻和到站的时刻完全相同。'],
 [40,'第二次入水','浪花里飘着一张车票。'],
 [42,'鲸落船坞','所有船都只剩下一半。'],
 [45,'黑烟林','深海喷口还在吐息。'],
 [48,'透明圣堂','这里没有一只钟会响。'],
 [51,'归墟','下一道隧道会呼吸。'],
 [54,'折光湾','轨道两侧，光像潮水一样升起。'],
 [57,'失落钟海','那些钟声沿着铁链沉入海底。'],
 [60,'沉星群岛','天上垂下了铁链。'],
 [63,'没有回程的车','车窗亮着，车里没有人。'],
 [66,'雾笛码头','末班车回到了原点。']
];
class OceanRide extends Space{
 constructor(){
  super(68,1020);this.line=new TideLine();this.phase='ticket';
  this.d=0;this.v=0;this.runs=0;this.paused=false;this.seat=2;this.view=0;this.yaw=0;this.pitch=0;
  this.worldTime=0;this.phaseTime=0;this.inertia={side:0,heave:0,z:0,vr:0,vy:0,vz:0};this.driveRoll=0;this.launch=false;this.sceneBeat=-1;this.nextTrack=0;this.nextSonar=2.7;this.nextSteam=0;
  this.lensWater=0;this.flash=0;this.burst=0;this.lastStage=-1;this.mileage=0;this.cycling=0;this.nextImpact=0;this.shudder=0;
  this.kit=workshop(this);this.env=softBoxes(false);this.scene.environment=this.env;this.scene.environmentIntensity=.473;
  this.sky=new TideWeather(this);this.mount=TideDecor(this,this.line);
  layTrack(this,this.line);trainBody(this);this.beasts=TideBeasts(this);this.squall=makeSquall(this);this.islands=new FurtherSea(this);this.report=new Survey(this);
  this.seenAt=0;this.resetOutlook();
  this.nearRail=this.line.at(0);this.traffic=[];this.quat=new T.Quaternion();this.rotate=new T.Euler(0,0,0,'YXZ');
  this.poseAtStop();this.welcome()
 }
 async warm(render){
  const y=this.yaw,p=this.pitch;
  try{
   this.phase='travel';this.view=1;this.paused=true;
   for(let [d,legend] of [[266,'正在穿过钟楼'],[385,'正在唤醒海沟'],[1175,'正在展开天幕'],[1469,'正在校对返航航向'],[1811,'正在折叠天光'],[2424,'正在解开沉船缆索'],[2739,'正在探测热泉'],[2967,'正在点亮圣堂'],[3241,'正在校正内壁'],[3774,'正在悬挂铜钟']]){
    this.d=d;this.camStep(0);
    this.squall.update(this,d===1469?.77:0);
    this.mount.update(this);this.beasts.update(this);this.sky.update(this.cam.position,0,this.cam.position.y,0,0);
    this.islands.update(this,0);cullRails(this);await render(legend)
   }
  }finally{
   this.d=0;this.islands.reset();this.lensWater=0;this.view=0;this.paused=false;this.phase='ticket';this.yaw=y;this.pitch=p;this.poseAtStop();this.welcome()
  }
 }
 begins(){
  fx.play('horn',-.6,.38);this.ticket()
 }
 poseAtStop(){this.cam.position.set(3.14,16.29,45.35);this.cam.lookAt(-1.55,15.01,40.32)}
 welcome(){
  chapter('成天列车　 /　夜航线','雾笛码头','请出示你的登车凭证。');
  this.readout();this.relabel()
 }
 ticket(){
  const stamp=()=>{
   if(this.checked)return;
   this.checked=true;this.report.on=$('expedition')?.checked??this.report.on;fx.play('ticket');$('passStub')?.classList.add('punched');
   const next=()=>{if(live!==this||this.phase!=='ticket')return;this.phase='seats';this.phaseTime=0;this.seats(true)};
   if(dialog==='ticket')setTimeout(next,470);else next()
  };
  showPanel({id:'ticket',cap:'潮汐铁路　/　23 : 57',title:'雾笛码头',fixed:true,
   html:'<p>请拿好车票。海平面以下，不要回应车厢外的敲击声。</p><button id="passStub" class="ticket"><span>成天列车<br><small>深潜 · 返航</small></span><b>TIDE<br>№ 014</b></button><p class="tip">夜航约五分钟，穿过九道岔口。</p><label class="rideCheck"><input type="checkbox" id="expedition" checked>注视挑战 · 在岔口选路，到站后查看评分</label><label class="rideCheck"><input type="checkbox" id="easyRide" '+(pref.comfort?'checked':'')+'>舒适模式 · 减速并稳定视角</label>',
   buttons:[['返回选场',goHome],['检票进站',stamp,'primary']]});
  panel().classList.add('ridePanel');$('passStub').onclick=stamp;
  $('expedition').onchange=()=>{this.report.on=$('expedition').checked};
  $('easyRide').onchange=()=>{pref.comfort=$('easyRide').checked;savePref()};
  const ok=panel().querySelector('.primary');
  ok.onclick=()=>{ok.disabled=true;stamp()}
 }
 seats(first=false){
  let pick=this.seat;
  const apply=()=>{
   this.seat=pick;this.view=0;this.resetOutlook();this.relabel();
   Media.setMain(this.seat<2?this.seat:this.seat-2);
   if(first){this.phase='depart';this.phaseTime=0;this.lastStage=-1;this.paused=false;this.shudder=.26;fx.play('lock',.26);cue('安全压杆已锁定',3.8);this.origin=this.cam.position.clone();this.originQ=this.cam.quaternion.clone();this.relabel()}
   else{this.flash=0;this.shudder=0;fx.play('switch');cue(this.placeLabel(),2.1)}
  };
  const rows=Array.from({length:3},(_,i)=>'<div class="rowOfSeats"><span>'+(i+1)+' 排</span>'+[0,1].map(m=>'<button data-place="'+(2*i+m)+'">'+ico('seat')+String(i+1)+(m?' B　右':' A　左')+'</button>').join('')+'</div>').join('');
  showPanel({id:'seats',cap:'成天列车　/　'+(first?'已检票':'车厢内'),title:first?'请选择座位':'换个位置',fixed:first,
   html:'<p>前排视野开阔，中后排能看到更多座背屏。</p><div class="carRoof">↑　车头</div>'+rows+'<p class="tip" id="seatText"></p>',
   buttons:[[first?'返回选场':'取消',first?goHome:null],[first?'落座出发':'确认换座',apply,'primary']]});
  panel().classList.add('ridePanel');
  const mark=()=>{
   panel().querySelectorAll('[data-place]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.place===pick)));
   put('seatText','已选 '+this.placeLabel(pick)+' · 途中按 C 可以换座。')
  };
  panel().querySelectorAll('[data-place]').forEach(b=>b.onclick=()=>{pick=+b.dataset.place;mark();fx.play('switch',0,.49)});
  mark()
 }
 placeLabel(i=this.seat){return (1+(i>>1))+' 排'+(i%2?'右座':'左座')}
 resetOutlook(){this.scripted=true;this.yaw=0;this.pitch=0;this.heading=0;this.lean=0}
 relabel(){
  put('rowNow',this.placeLabel());put('povNow',['坐席','车头','车尾'][this.view]);
  const b=document.querySelector('#dock [data-do=motion]');b.innerHTML=ico(this.paused?'play':'pause')+'<span>'+(this.paused?'继续':'悬停')+'</span>';b.title=(this.paused?'继续运行':'空中悬停')+'　空格'
 }
 readout(){
  put('depth',(this.cam.position.y<0?'水下 ':'海拔 ')+Math.abs(Math.round(this.cam.position.y))+' m　 ');
  put('speed',Math.round(this.paused?0:this.v*3.6)+' km/h');
  $('rideMeters').querySelector('b').style.width=clamp(this.d/this.line.total)*100+'%';
 }
 stop(){
  this.phase='arrival';this.d=this.line.total;this.v=0;this.runs++;this.paused=true;
  fx.play('lock');this.readout();this.relabel();
  if(this.report.on)return this.report.score();
  showPanel({id:'arrival',title:'列车已经靠站',cap:'夜航线　/　'+formatNum(this.runs)+' 圈',html:'<p>车票背面多了一行潮湿的小字。</p><div class="paper">“如果海面是天空的倒影，那趟倒悬的列车上，坐着谁？”</div><p>你可以继续在车内观影，或者跟随下一班列车出发。</p>',
   buttons:[['返回选场',goHome],['留在车里'],['再坐一圈',()=>this.restart(),'primary']]})
 }
 restart(){
  this.islands.reset();this.report.reset();
  this.phase='depart';this.d=0;this.nextTrack=0;this.phaseTime=1.65;this.paused=false;this.nextImpact=0;this.lastStage=-1;this.launch=false;this.v=0;this.flash=this.lensWater=this.shudder=0;
  this.origin=null;this.resetOutlook();this.relabel();fx.play('horn',.6,.53)
 }
 command(k){
  if(this.report.fork&&['act','seat','pov','forward'].includes(k))return;
  if(k==='seat')return this.seats();
  if(k==='pov'){this.view=(this.view+1)%3;this.resetOutlook();this.relabel();cue(['坐席视角','车头 · 前方开阔视野','车尾 · 全车厢'][this.view],2)}
  if(k==='motion'){
   if(this.phase==='arrival')return this.restart();
   this.paused=!this.paused;this.relabel();fx.play('switch',0,.69);
   cue(this.paused?'轨道已悬停 · 影片继续播放':'列车继续运行',2.2)
  }
  if(k==='act'&&!this.use())Media.watch(Media.main());
  if(k==='forward')this.resetOutlook()
 }
 turn(dx,dy){
  if(this.report.fork)return;
  if(this.scripted){this.yaw=this.heading;this.pitch=this.lean;this.scripted=false}
  this.yaw+=dx;this.pitch=clamp(this.pitch+dy,-1.21,1.32)}
 integrate(dt){
  if(this.paused||this.phase!=='depart'&&this.phase!=='travel')return;
  this.phaseTime+=dt;
  if(this.phase==='depart'){
   if(this.phaseTime<1.83)return;
   this.phase='travel';this.origin=null;fx.play('horn',-.45,.58)
  }
  const k=this.line.knot,left=this.line.total-this.d,s=this.d;
  const track=this.line.at(this.d+1),slope=track.f.y;
  const comfort=pref.comfort?.7:1;
  let base=s<k[4]?7.7:s<k[9]?19:s<k[14]?11.46:s<k[17]?15:s<k[21]?13:s<k[26]?12.38:s<k[33]?19:s<k[37]?14.6:s<k[42]?20.1:s<k[46]?13.7:s<k[49]?17.6:s<k[51]?12.9:s<k[56]?17.2:s<k[59]?15.2:s<k[63]?18.4:16.1;
  if(left<83)base=6.7;
  let a=clamp((base*comfort-this.v)*1.04,-2.94,3.45)-8.6*slope;
  if(this.v<base*comfort&&slope>0)a=Math.max(a,1.75);
  const max=(s<k[4]?10:s<k[9]?31:s<k[14]?17:s<k[21]?24:29)*comfort;
  if(this.v>max)a=Math.min(-3.7,a);
  if(s>=k[8]&&s<k[11]&&this.v>base*comfort)a=-4;
  if(left<86&&this.v>7.2*comfort)a=-3.45;
  this.v=clamp(this.v+a*dt,.36,Math.sqrt(left*3.13));
  if(!this.report.on)for(const p of this.line.pointsOfChoice)if(!p.choice&&this.d>=p.from-32)p.choice=p.legs[Math.floor(Math.random()*2)];
  this.d=this.line.advance(this.d,this.v*dt);
  if(left<.072||this.d>=this.line.total)return this.stop();
  if(this.d>this.nextTrack){
   this.nextTrack=this.d+(this.v>17?3.64:2.22);
   fx.play('rail',this.d%2<1?.55:-.55,.27+this.v*.013)
  }
 }
 handleCues(){
  if(this.phase==='ticket'||this.phase==='seats')return;
  const s=this.d,k=this.line.knot;
  let stage=0;for(let i=0;i<SAILS.length;i++)if(s>=k[SAILS[i][0]])stage=i;
  if(stage!==this.lastStage){
   this.lastStage=stage;
   const [idx,title,legend]=SAILS[stage];
   chapter('潮汐铁路　 /　'+formatNum(stage+1),title,pref.caption?legend:'');
   if(idx===2||idx===29){this.flash=.83;fx.play('thunder',-.67,.68)}
   if(pref.scare&&(idx===10||idx===22||idx===26)){fx.play('call',idx===10?.26:-.34,.496)}
   if(idx===17||idx===7)fx.play('sonar',-.37);
   if(idx===66)fx.play('horn',-.54,.47)
  }
  const keys=[[6.047,'splash','浪声压过了铁轨'],[11.4,'call','水下的呼吸'],[13.16,'pulse','背后传来第二声心跳'],[14.08,'call','近处有什么咬碎了壳'],[15.44,'knock','有人敲了敲后排的压杆'],[19.778,'splash','海水与天空倒了过来'],[24.12,'call','风声贴着车顶掠过'],[26.52,'thunder','头顶有庞然大物经过'],[30.34,'thunder','云后传来雷声'],[32.88,'whisper','后排有人报出站名'],[35.17,'pulse','头顶的云暗了下来'],[37.81,'thunder','天幕在震动'],[39.25,'horn','另一辆末班车'],[40.62,'splash','车厢急坠入海'],[42.14,'knock','船板后传来爪子刮擦的声音'],[44.44,'pulse','水下传来第二声心跳'],[46.448,'bubble','热浪从脚下翻涌'],[48.51,'sonar','深处有光在闪'],[50.68,'signal','有人在深海按响门铃'],[52.3,'knock','石壁发出吞咽声'],[54.39,'whisper','有人喊出了你的名字'],[55.688,'splash','风把海水吹向了天空'],[58.51,'thunder','岛屿在移动'],[60.07,'horn','远方有人在呼唤'],[62.47,'rattle','铁链在撞击车顶'],[64.96,'pulse','灯塔又出现了']];
  const ix=this.nextImpact;
  if(ix<keys.length){
   const [x,t,msg]=keys[ix],i=Math.floor(x);
   if(s>=mix(k[i],k[i+1],x-i)){
    this.nextImpact++;
    if(t==='splash'){this.burst=1;this.shudder=.44;this.lensWater=1}
    if(t==='thunder'){this.shudder=.39;this.flash=.77}
    if(t!=='knock'&&t!=='pulse'||pref.scare){
     fx.play(t,ix%2?.57:-.6,t==='knock'?.52:t==='call'?.573:.88);if(pref.caption)cue('〔 '+msg+' 〕',2.6)
    }
   }
  }
 }
 suspension(dt,h,d,steady,back,nose){
  const st=this.inertia;
  const forward=this.line.at(d+1.4).f.sub(this.line.at(d-1.4).f);
  // Centripetal acceleration in the passenger's frame, residual after cant.
  const force=forward.multiplyScalar(this.paused?0:this.v*this.v/2.8).addScaledVector(up,9.81);
  const lean=clamp(-.0047*force.dot(h.r),-.064,.064);
  const heave=clamp(.0043*(9.81-force.dot(h.u)),-.075,.052);
  const shift=clamp(-.003*force.dot(h.f),-.049,.047);
  const w=steady||back||nose?0:1,sub=Math.max(1,Math.ceil(dt*100));
  for(let i=0;i<sub;i++){
   const x=dt/sub;
   st.vr+=((w*lean-st.side)*65-10.7*st.vr)*x;
   st.vy+=((w*heave-st.heave)*81-12.1*st.vy)*x;
   st.vz+=((w*shift-st.z)*73-10.94*st.vz)*x;
   st.side+=st.vr*x;st.heave+=st.vy*x;st.z+=st.vz*x
  }
 }
 framing(dt,back,nose,lat,pos,comfort){
  const d=this.d,basePitch=back?-.236:nose?-.037:-.123,baseYaw=back||nose?0:lat*.479;
  let x=this.yaw,y=this.pitch;
  if(this.scripted){
   const ramp=(a,b,c,e)=>smooth((d-a)/(b-a))*(1-smooth((d-c)/(e-c)));
   const eye=ramp(318,375,420,469),bell=ramp(483,532,618,671),aerial=ramp(978,1041,1216,1312);
   const outside=this.islands.track(d);
   const w=(eye+bell+aerial+(outside?.value||0))*(back?.57:1)*(comfort?.41:1);
   if(w>.0001){
    const poi=eye>0?this.beasts.deep.head:bell>0?this.beasts.bell.root:this.beasts.sky.root;
    const v=(outside?outside.point:poi.localToWorld(bell>0?V(.174,4.36,14.468):V(0,eye>0?3.7:-2.83,eye>0?19:26))).sub(pos).normalize().applyQuaternion(this.quat.clone().invert());
    const yaw=clamp(Math.atan2(-v.x,-v.z),-.77,.77),pp=clamp(Math.asin(clamp(v.y,-1,1))-.106,-.29,1.16);
    x=(yaw-baseYaw)*w*.88;y=(pp-basePitch)*w*.91
   }
  }
  this.heading=damp(this.heading,x,this.scripted?2.35:15,dt);this.lean=damp(this.lean,y,this.scripted?2.75:15,dt);
  return [this.heading+baseYaw,this.lean+basePitch]
 }
 camStep(dt){
  const stride=1.687;
  const open=this.phase==='ticket'||this.phase==='seats'?1:this.phase==='depart'?1-smooth((this.phaseTime-.96)/.61):this.phase==='arrival'?1:0;
  for(const bar of this.bars)bar.rotation.x=.69*open-.089;
  if(this.phase==='depart'&&this.phaseTime>1.54&&!this.launch){this.launch=true;fx.play('lock',.044,.67)}
  if(this.phase==='arrival')this.launch=false;
  for(const wheel of this.gear)wheel.rotation.x=-this.line.metres(this.d)/.139;
  for(let i=0;i<3;i++)this.line.place(this.cars[i],this.line.advance(this.d,-i*stride));
  if(this.phase==='ticket'||this.phase==='seats')return;
  const comfort=pref.comfort,back=this.view===2,nose=this.view===1;
  const base=this.line.advance(this.d,-(this.seat>>1)*stride);
  const h=this.line.at(back?this.line.advance(this.d,-stride*2-2.3):nose?this.line.advance(this.d,1.19):base);
  const vib=this.paused||comfort?0:Math.min(this.v*.00048,.012);
  const lat=(this.seat%2?1:-1)*.362;
  let pos=h.p.clone().addScaledVector(h.u,(back?2.29:nose?1.52:1.614)+vib*Math.sin(this.t*67)).addScaledVector(h.r,back||nose?0:lat);
  if(!nose&&!back)pos.addScaledVector(h.f,-.173);
  const yaw=Math.atan2(-h.f.x,-h.f.z),pitch=Math.asin(clamp(h.f.y,-1,1));
  this.suspension(dt,h,base,comfort,back,nose);
  const jolt=comfort?0:this.shudder*.027;
  const incline=pitch*(comfort?.78:1);
  const o=this.rotate.set(incline,yaw,comfort?0:-h.roll,'YXZ');
  this.quat.setFromEuler(o);
  const look=this.framing(dt,back,nose,lat,pos,comfort);
  const eyePitch=look[1]+vib*.15*Math.cos(this.t*24)+this.inertia.z*.34;
  if(!back&&!nose)pos.addScaledVector(h.r,this.inertia.side).addScaledVector(h.u,this.inertia.heave).addScaledVector(h.f,this.inertia.z);
  this.quat.multiply(new T.Quaternion().setFromEuler(o.set(eyePitch,look[0],jolt*Math.sin(this.t*34)-this.inertia.side*.34,'YXZ')));
  this.cam.position.copy(pos);this.cam.quaternion.copy(this.quat);
  if(this.origin&&this.phase==='depart'){
   const alpha=1-smooth(this.phaseTime/1.35);
   this.cam.position.lerp(this.origin,alpha);this.cam.quaternion.slerp(this.originQ,alpha)
  }
 }
 sounds(dt){
  if(this.t-this.sceneBeat<.122)return;
  this.sceneBeat=this.t;
  const sea=this.sky.marine,k=this.paused?0:clamp(this.v/28),t=this.t;
  fx.bed('motor','noise',51+k*75,.022+.218*k,1.12);
  fx.bed('spray','noise',2848,.022*smooth((this.d-1252)/122)*(1-smooth((this.d-1550)/85)),.87,-.4);
  fx.bed('rolling','sine',31+k*26,.024+.039*k);
  fx.bed('air','noise',217+566*k,(.044+.154*k)*(1-.76*sea));
  fx.bed('current','noise',314+29*Math.cos(t*.58),(.1+.13*k)*sea,1.44,.23*Math.sin(t*.45));
  fx.bed('pressure','sine',42+Math.sin(t*.742),sea*.056,.88,-.21);
  if(t>this.nextSonar&&sea>.7){this.nextSonar=t+8.24;fx.play('sonar',.63,.36)}
  if(t>this.nextSteam&&sea>.41){this.nextSteam=t+rand(.39,2.63);fx.play('bubble',rand(-.77,.72),.66)}
 }
 settingsChanged(){this.lastStage=-1}
 tick(dt){
  this.integrate(dt);this.handleCues();this.camStep(dt);
  this.report.frame(dt&&this.realDt||0);
  this.lensWater=Math.max(0,this.lensWater-dt*.31);
  this.shudder=Math.max(0,this.shudder-dt*.72);this.flash=Math.max(0,this.flash-dt*1.61);
  this.burst=Math.max(0,this.burst-dt*.61);
  const flash=pref.comfort||!pref.scare?0:this.flash;
  const front=this.line.at(this.d+1.25);
  this.sky.headlamp.position.copy(front.p).addScaledVector(front.u,1.34);
  this.sky.headlamp.target.position.copy(this.line.at(this.d+15).p);
  this.sky.update(this.cam.position,this.t,this.cam.position.y,flash,this.burst);
  this.mount.update(this);this.beasts.update(this);this.squall.update(this,flash);this.islands.update(this,dt);
  cullRails(this);this.sounds(dt);this.readout();
  this.setView(dt);adjustCoast(this);adjustChains(this);this.report.evaluate(dt&&this.realDt||0)
 }
 close(){this.islands.close();this.report.close();this.kit.dispose();this.env.dispose();this.sky.close();super.close()}
}

;

// ---- corners ----
// Every persistent instrument belongs to one of two corners. There is no
// contextual button at the reticle. Opening help explicitly never spends a hint.
$('statusStack').append($('mission'),$('rideMeters'),$('sanStrip'),$('investigation'));
$('eventStack').append($('gazeInfo'),$('restHint'),$('transcript'),$('cue'),$('idleGuide'));
let tipsUsed=0,checkAt=0,watching=null;
function closeTray(){
 $('dock').hidden=true;$('moreTools').setAttribute('aria-expanded','false')
}
function toggleTray(){
 const hidden=!$('dock').hidden;$('dock').hidden=hidden;
 $('moreTools').setAttribute('aria-expanded',String(!hidden));
 if(!hidden){stopLock();resetInput()}
}
function liveGuide(t){
 if(t<checkAt)return;
 checkAt=t+112;
 if(!active()||!$('dock').hidden||(live?.passage&&live.passage.stage!=='dark')||live?.autoWalk||locks.size||drag||stick.x||stick.y){
  if(!$('idleGuide').hidden)$('idleGuide').hidden=true;lastGuideTime=t;return
 }
 if(!live||live.dawn||live.paused||live.phase==='arrival'||live.report?.fork||tipsUsed>=2||t-Math.max(lastGuideTime,lastInput)<25000||!$('idleGuide').hidden)return;
 tipsUsed++;
 const isTouch=matchMedia('(pointer:coarse)').matches;
 let line=kind==='hall'?(live.target?'点击发亮的物件或按 E 调查。':'点击地面走近物件，拖动画面环顾。'):'拖动画面环顾，左右滑动选择轨道。';
 if(kind==='ride'&&live.report?.job)line='环顾四周，让圆形标记留在画面里。';
 if(kind==='hall'&&tipsUsed===2)line=isTouch?'右上角的工具菜单里可以选择「指路」。':'按 H 可以走向下一件物证，按 Q 查阅案卷。';
 if(kind==='ride'&&tipsUsed===2)line='右上角可以查看玩法，也能从工具菜单切换影片。';
 if(live?.passage?.stage==='dark')line='向门走近，或点一下门。';
 put('idleGuide',line);$('idleGuide').hidden=false
}
let lastGuideTime=performance.now();
for(const ev of ['pointerdown','wheel','keydown','touchstart'])window.addEventListener(ev,e=>{
 retake();
 if(!$('dock').hidden&&e.target.closest&&!e.target.closest('#dock,#moreTools')&&ev!=='keydown')closeTray()
},{capture:true,passive:true});
window.addEventListener('blur',()=>{retake();resetInput();live?.casebook?.breakWatch()});
$('restHint').onclick=()=>live?.casebook?.restore();
$('cinSeek').oninput=e=>{
 if(screenMode<0)return;
 const v=Media.source(screenMode).v;
 if(Number.isFinite(v.duration))v.currentTime=v.duration*e.target.value/1e3;
 live?.casebook?.breakWatch()
};
$('cinVolume').oninput=e=>{
 if(screenMode<0)return;
 const item=Media.source(screenMode);
 if(item.demo)return;
 item.v.volume=+e.target.value/100;item.v.muted=!item.v.volume;pref.movie=+e.target.value;savePref()
};
function cinemaControls(play){
 if(screenMode<0)return;
 const f=Media.source(screenMode),v=f.v;
 if(play){v.paused?v.play().catch(()=>{}):v.pause();live?.casebook?.breakWatch()}
 else if(!f.demo)v.muted=!v.muted;
 retake();cinemaProgress()
}
function cinemaProgress(){
 if(screenMode<0){watching=null;return}
 const item=Media.source(screenMode),v=item.v;
 if(watching!==v){watching=v;live?.casebook?.breakWatch()}
 $('cinSeek').value=v.duration?Math.round(v.currentTime/v.duration*1e3):0;
 $('cinAudio').disabled=$('cinVolume').disabled=item.demo;
 $('cinVolume').value=v.muted?0:Math.round(v.volume*100);
 for(const [button,key] of [['cinPlay',v.paused?'play':'pause'],['cinAudio',v.muted?'mute':'sound']]){
  if($(button).dataset.key!==key){$(button).innerHTML=ico(key);$(button).dataset.key=key}
 }
}
$('cinema').onclick=()=>cinemaControls(true);

;

// ---- ui ----
const films={
 hall:{name:'回信公馆',no:'01',tags:'洋馆探秘　 /　循环叙事　 /　3 处放映位',line:'公馆已空了三十年，电话还在响。<br>有人把一封没寄出去的信，藏在了这条走廊里。',start:'踏入公馆'},
 ride:{name:'成天列车',no:'02',tags:'云霄飞车　 /　深海异闻　 /　6 块座背屏',line:'末班车驶入淹没的钟楼，再冲向云层。<br>海面之下，和天空之上，有东西在等这一班车。',start:'持票进站'}
};
function storySaved(){
 const r=storage.get('saved',null);return r&&Number.isInteger(r.lap)&&r.lap>=0&&r.lap<6&&(r.lap||r.cycle>1||r.found||r.extras?.length||r.dossier?.bag?.length||r.dossier?.elapsed>8)?r:null
}
function selectScene(k){
 if(k!==entry)return;
 if(busy||live)return;
 kind=k;document.body.dataset.scene=k;
 const m=films[k],hasSave=k==='hall'&&storySaved();
 put('filmTitle',m.name);put('actNo','互动放映');put('genre',m.tags);put('startLab',hasSave?'继续调查':m.start);$('synopsis').innerHTML=m.line;
 document.querySelector('[data-do=again]').hidden=!hasSave;
 document.querySelectorAll('.choice').forEach((b,i)=>b.setAttribute('aria-pressed',String((k==='ride')===!!i)));
 $('lobby').classList.remove('change');
}
function settings(){
 const a=(id,label,min,max,suffix='%')=>'<label class="control"><span>'+label+'</span><input id="s-'+id+'" type="range" min="'+min+'" max="'+max+'" value="'+pref[id]+'"><output id="n-'+id+'">'+pref[id]+suffix+'</output></label>';
 const b=(id,label,items)=>'<label class="control"><span>'+label+'</span><select id="s-'+id+'">'+items.map(([v,n])=>'<option '+(pref[id]===v?'selected ':'')+'value="'+v+'">'+n+'</option>').join('')+'</select></label>';
 const sw=(id,label)=>'<label class="control"><span>'+label+'</span><input type="checkbox" id="s-'+id+'" '+(pref[id]?'checked':'')+'></label>';
 showPanel({id:'prefs',title:'体验设置',cap:'声音与画面',html:
 b('scare','惊吓强度',[[2,'完整体验'],[1,'减弱惊吓'],[0,'关闭突袭']])+
 sw('comfort','舒适模式 · 减少摇晃、倾斜与闪光')+
 sw('caption','显示声源和环境提示')+
 '<div class="sep"></div>'+a('fx','场景音量',0,100)+a('movie','影片音量',0,100)+
 '<div class="sep"></div>'+a('brightness','画面亮度',65,170)+a('sensitivity','转向灵敏度',36,170)+b('quality','画质',[['auto','自动调节'],['low','省资源'],['medium','标准'],['high','精细']])+
 '<p class="tip">关闭突袭后仍保留幽暗环境和巨影。舒适模式会同步放缓飞车。设置保存在本机。</p>',
 buttons:[['完成',null,'primary']]});
 for(const key of Object.keys(pref)){
  const el=$('s-'+key);if(!el)continue;
  el.oninput=()=>{
   pref[key]=el.type==='checkbox'?el.checked:key==='quality'?el.value:Number(el.value);
   if($('n-'+key))put('n-'+key,pref[key]+'%');savePref();
   if(key==='fx'){fx.muted=false;refreshFx()}
   if(key==='brightness'||key==='quality'){if(key==='quality')autoScale=1;adjust();painted=false}
   if(key==='scare'||key==='comfort')live?.settingsChanged?.()
  }
 }
}
function controls(){
 const pairs=kind==='hall'?[['调查案卷、拼图与线索组合','Q'],['行走与加快脚步','W A S D','Shift'],['环顾','按住鼠标拖动','方向键'],['调查、取物或开门','点击物品','E'],['照明与灯光线索','F'],['信件和下一步提示','J','H'],['跟随鼠标转头','L','Esc 释放']]:
 [['注视异物','标记留在画面内'], ['慢速道岔选路','左右滑动','← →'],['环顾座舱','按住鼠标拖动','方向键'],['选择座位','C'],['切换坐席、车头、车尾','V'],['悬停、继续','空格'],['恢复朝前','R']];
 pairs.push(['切换影片与专注观影','M','T'],['环境音静音 / 全屏','B','G'],['暂停、返回','P','Esc']);
 showPanel({id:'help',cap:'操作手册　/　'+films[kind].name,title:kind==='hall'?'在走廊里调查':'在列车上观影',
 html:'<p>'+(kind==='hall'?'破晓前有 14 分钟。每圈最多找到一页家书。错过可以下圈再找。移动与调查会消耗体力，时间越久，消耗越大。亮起「回神」时，连续看指定影片可恢复体力。读信、专注观影和暂停时停表，解谜时继续。走近发亮的物件，听声音，找到写着「出口」的门。在黑暗中走向下一扇门。点击地面也能行走。触屏可用左侧摇杆，右侧拖动环顾。':'检票后先选座。座背屏位于前排，车头也设有放映屏。点击任意屏幕或从选片面板进入专注观影。左右滑动决定路线。圆环会标出需要注视的部位。把它留在画面内就会计时，无需对准中央。移出画面时沿箭头回望。持续注视可恢复 20 点理智，错过道岔扣 17 点。理智低时可能会看见别的东西。舒适模式可减少摇晃。')+'</p>'+pairs.map(([label,...keys])=>'<div class="helpRow"><span>'+label+'</span><div>'+keys.map(k=>'<kbd>'+k+'</kbd>').join(' ')+'</div></div>').join('')+'<p class="tip">专注观影会暂停场景进程。右上角可随时调整强度、亮度和音量。</p>',buttons:[['体验设置',settings],['知道了',null,'primary']]})
}
function askAgain(){
 showPanel({id:'reset',title:'回到第一次来访？',cap:'回信公馆',html:'<p>开始新的一轮调查会替换当前信件进度。已发现的结局会保留。</p>',buttons:[['保留进度'],['重新开始',()=>{storage.set('saved',null);selectScene('hall');start(true)},'primary']]})
}
function pauseGame(){
 if(!live||busy||screenMode>=0)return;
 if(dialog==='pause'){dismiss();return}
 if(dialog)return;
 resetInput();showPanel({id:'pause',cap:'午夜双映　/　暂停',title:films[kind].name,html:
 '<p>'+(kind==='hall'?'本机保留信件、证物、时间和体力。再次进入时从本圈走廊开始。':'返回选场后将重新检票。可切换座位，或开启舒适模式再出发。')+'</p>'+
 '<button data-do="prefs" class="outline long">'+ico('sliders')+'体验设置'+ico('arrow')+'</button><button data-do="help" class="outline long">'+ico('pad')+'查看操作'+ico('arrow')+'</button><button class="outline long" data-do="movies">'+ico('film')+'影片与放映位'+ico('arrow')+'</button>',
 buttons:[['返回选场',goHome],['继续',null,'primary']]})
}
function refreshFx(){
 const el=document.querySelector('[data-do=mute]');el.innerHTML=ico(fx.muted||!pref.fx?'mute':'sound');el.title=fx.muted?'开启场景音效  B':'场景音效静音  B'
}
function goHome(){room.exit()}
function resetAfterFault(){
 busy=false;$('busy').hidden=true;dismiss(false);stopLock();resetInput();
 if(screenMode>=0)Media.leaveWatch(false);
 $('world').hidden=true;$('lobby').hidden=false;
 if(live){live.close();live=null}fx.clear();Media.clear();lensFX?.close();lensFX=null;renderer?.renderLists.dispose();
 $('flash').style.opacity=0;$('shutter').style.opacity=0;actionHint('');cue('');selectScene(kind)
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function start(fresh=false){
 if(busy||live)return;
 busy=true;resetInput();fx.resume();Media.ensure();
 put('busyName',films[kind].name);put('busyLine',kind==='hall'?'正在开启旧宅电路':'正在校准潮汐轨道');$('busy').hidden=false;
 await delay(75);
 try{
  createRenderer();autoScale=1;
  live=kind==='hall'?new NightHouse(fresh?null:storySaved()):new OceanRide();
  adjust();$('world').hidden=false;$('lobby').hidden=true;closeTray();lastGuideTime=performance.now();refreshFx();retake();Media.begin();
  put('busyLine',kind==='hall'?'正在调试光线与放映机':'正在点亮海底灯塔与车站');await delay(45);
  const s=live;renderer.setSize(248,143,false);
  await s.warm?.(async msg=>{put('busyLine',msg);await delay(32);projectWorld();await delay(28)});
  adjust();live.tick(0);projectWorld();
  await delay(100);$('busy').hidden=true;busy=false;live.begins();Media.sync();lastFrame=performance.now();meter=0;total=0;painted=false;
 }catch(err){
  if(disposed)return;console.error(err);resetAfterFault();showPanel({id:'failed',cap:'启动检查',title:'无法开启三维画面',html:'<p>'+textSafe(err.message)+'</p><p>请确认三维组件已安装，并启用硬件加速后重新进入。</p>',buttons:[['返回'],['选择影片',Media.openMovies,'primary']]})
 }
}
async function full(){
 try{room.fullscreen()}catch{say('当前窗口不支持全屏，可以在浏览器中打开体验文件')}
}
function gameAct(name){
 retake();fx.resume();
 if(name==='exitRoom')return goHome();
 if(name==='advance')return room.advance();
 if(name==='moreTools')return toggleTray();
 closeTray();
 if(name==='cinPlay'||name==='cinAudio')return cinemaControls(name==='cinPlay');
 if(name==='start')return start();
 if(name==='again')return askAgain();
 if(name==='selectHall'||name==='selectRide')return selectScene(name==='selectHall'?'hall':'ride');
 if(name==='full')return full();
 if(name==='movies')return Media.openMovies();
 if(name==='prefs')return settings();
 if(name==='help')return controls();
 if(name==='pause')return pauseGame();
 if(name==='mute'){fx.muted=!fx.muted;if(!pref.fx){pref.fx=38;savePref();fx.muted=false}refreshFx();say(fx.muted?'已关闭场景音效':'已开启场景音效');return}
 if(name==='backWatch')return Media.leaveWatch();
 if(name==='prev'||name==='next')return Media.watch(screenMode+(name==='prev'?-1:1));
 if(name==='swap')return Media.choose(screenMode);
 if(!active())return;
 if(name==='watch')return Media.watch(live.target?.type==='screen'?live.target.id:Media.main());
 live.command(name)
}
document.addEventListener('click',e=>{const b=e.target.closest('button[data-do]');if(b)gameAct(b.dataset.do)});
$('shade').onclick=e=>{if(e.target===$('shade'))solutionFocus()};
const keyMap={KeyQ:'board',KeyM:'movies',KeyB:'mute',KeyG:'full',KeyP:'pause',KeyH:'hint',KeyT:'watch',KeyF:'torch',KeyJ:'journal',KeyE:'act',KeyC:'seat',KeyV:'pov',KeyR:'forward',Slash:'help',Space:'motion'};
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||busy)return;
 if(e.code==='Escape'){
  if(!dialog&&screenMode<0&&!live)return goHome();
  if(!$('dock').hidden)closeTray();else if(dialog)solutionFocus();else if(screenMode>=0)Media.leaveWatch();else if(live&&document.pointerLockElement)stopLock();else pauseGame();return
 }
 if(dialog||e.composedPath()[0]?.matches?.('input,select,textarea'))return;
 if(e.code==='Enter'&&e.composedPath()[0]?.tagName==='BUTTON')return;
 if(screenMode>=0){if(e.code==='Space'&&!e.repeat&&!e.composedPath()[0]?.matches?.('button')){e.preventDefault();cinemaControls(true)}if(e.code==='KeyT'&&!e.repeat)Media.leaveWatch();return}
 if(isLobby()){
  if(e.code==='ArrowLeft'||e.code==='ArrowRight')selectScene(kind==='hall'?'ride':'hall');
  else if(e.code==='Enter'&&!e.repeat)start();return
 }
 if(!live)return;retake();
 if(live.report?.fork&&['ArrowLeft','ArrowRight'].includes(e.code)){
  e.preventDefault();if(!e.repeat)live.report.pick(e.code==='ArrowLeft'?-1:1);return
 }
 if(e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault();locks.add(e.code);
 if(e.repeat)return;
 if(e.code==='KeyL'){if(document.pointerLockElement)stopLock();else try{$('stage').requestPointerLock()?.catch(()=>say('当前窗口禁止捕获鼠标，请拖动画面环顾'))}catch{say('请拖动画面环顾')}return}
 const code=keyMap[e.code];if(code){e.preventDefault();gameAct(code)}
});
document.addEventListener('keyup',e=>locks.delete(e.code));
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement){if(!freeing)retake();freeing=false;resetInput()}});
const mousePos=e=>{const b=box();return [2*(e.clientX-b.left)/innerWidth-1,1-2*(e.clientY-b.top)/innerHeight]};
$('stage').addEventListener('pointerdown',e=>{
 if(!active())return;
 if(e.button!==0&&e.button!==2)return;
 retake();fx.resume();drag={id:e.pointerId,x:e.clientX,y:e.clientY,b:e.button,total:0};
 if(!document.pointerLockElement)$('stage').setPointerCapture(e.pointerId)
});
$('stage').addEventListener('pointerup',e=>{
 if(active()&&drag&&drag.id===e.pointerId&&live.report?.fork&&!document.pointerLockElement)live.report.swipe(e.clientX-drag.x,e.clientY-drag.y,drag);
 if(active()&&drag&&drag.id===e.pointerId&&drag.total<7&&!live.report?.fork&&!drag.used){
  if(drag.b===2)live.command(kind==='hall'?'torch':'forward');
  else if(document.pointerLockElement)live.command('act');else live.click(...mousePos(e));
 }
 drag=null
});
$('stage').addEventListener('pointercancel',()=>drag=null);
$('stage').oncontextmenu=e=>e.preventDefault();
window.addEventListener('pointermove',e=>{
 retake();if(!active())return;
 const captured=document.pointerLockElement;
 if(!captured&&(!drag||drag.id!==e.pointerId))return;
 const dx=captured?e.movementX:e.clientX-drag.x,dy=captured?e.movementY:e.clientY-drag.y;
 if(drag){drag.x=e.clientX;drag.y=e.clientY;drag.total+=Math.abs(dx)+Math.abs(dy)}
 if(live.report?.swipe(dx,dy,drag))return;
 if(Math.abs(dx)+Math.abs(dy)>900)return;
 const f=pref.sensitivity*.01*(captured?.0024:2.65/Math.max(Math.min(innerWidth,innerHeight*1.72),460));
 live.turn(-dx*f,-dy*f)
});

const stickEl=$('joystick');
let stickId;
stickEl.onpointerdown=e=>{stickId=e.pointerId;stickEl.setPointerCapture(stickId);stickEl.onpointermove(e)};
stickEl.onpointermove=e=>{
 if(!active()||stickId!==e.pointerId)return;
 const b=stickEl.getBoundingClientRect(),x=e.clientX-b.x-b.width/2,y=e.clientY-b.y-b.height/2,r=Math.max(33,Math.hypot(x,y));stick.x=x/r;stick.y=y/r;stickEl.firstElementChild.style.transform='translate('+stick.x*27+'px,'+stick.y*27+'px)'
};
stickEl.onpointerup=stickEl.onpointercancel=()=>{stickId=null;stick.x=stick.y=0;stickEl.firstElementChild.style.transform=''};
window.addEventListener('blur',resetInput);
document.addEventListener('visibilitychange',()=>{resetInput();Media.sync();fx.update();lastFrame=performance.now()});
window.addEventListener('resize',()=>{adjust();painted=false});
let lastFrame=performance.now(),meter=0,total=0,activity='',countdown=0;
function loop(ms){
 requestAnimationFrame(loop);
 const delta=(ms-lastFrame)/1000;lastFrame=ms;
 fx.update();
 const s=dialog+':'+screenMode+':'+!!live+':'+busy;
 if(s!==activity){activity=s;Media.sync();painted=false}
 if(!idle&&ms-lastInput>4700){idle=true;$('playHud').classList.add('idle');$('focus').classList.add('idle')}
 if(!live||busy||document.hidden){if(lastPanel)hideGuests();return}
 if(screenMode>=0||watching)cinemaProgress();
 live.casebook?.time(clamp(delta,0,1.25));liveGuide(ms);
 if(screenMode>=0||dialog&&painted){if(lastPanel)hideGuests();return}
 const dt=dialog?0:clamp(delta,0,.082);
 if(cueTime>0){cueTime-=dt;if(cueTime<=0)$('cue').hidden=true}
 if(dt){
  const xa=has('ArrowLeft')-has('ArrowRight'),ya=has('ArrowUp')-has('ArrowDown');if(xa||ya)live.turn(dt*xa*1.72,dt*ya*1.29);
  const step=live.report?.before(dt)??dt;live.t+=step;live.age+=dt;live.tick(step);live.filmGlow?.update(dt)
 }
 projectWorld();Media.project();frame++;painted=true;
 if(!dt||pref.quality!=='auto')return;
 meter++;total+=delta;
 if(total>=3.5){
  const fps=meter/total,l=autoScale;
  if(fps<32&&autoScale>.6)autoScale=Math.max(.6,l-.12);
  if(fps>55&&autoScale<1)autoScale=Math.min(1,l+.05);
  if(l!==autoScale)adjust();meter=total=0
 }
}
$(entry+'Art').style.backgroundImage='url("'+ART[entry]+'")';
 $('nextRoomGroup').hidden=!room.hasNext;


;

// Host lifetime
 const resize=new ResizeObserver(()=>{
  const w=Math.max(stage.clientWidth,2),h=Math.max(stage.clientHeight,2);
  if(disposed||w===innerWidth&&h===innerHeight)return;
  innerWidth=w;innerHeight=h;adjust();painted=false;
 });
 resize.observe(stage);
 function wake(){
  resetInput();stopLock();lastFrame=performance.now();painted=false;
  Media.sync();fx.update()
 }
 function destroy(){
  if(disposed)return;
  disposed=true;stop.abort();resize.disconnect();
  globalThis.cancelAnimationFrame(frameId);
  for(const id of timers)globalThis.clearTimeout(id);
  timers.clear();stopLock();hideGuests();projection=null;lastPanel=null;
  try{if(live)live.close()}finally{
   live=null;
   fx.clear();fx.ctx?.close().catch(()=>{});
   Media.dispose();lensFX?.close();lensFX=null;
   renderer?.dispose();renderer?.forceContextLoss();renderer=null;
   for(const url of urls)URL.revokeObjectURL(url);
   urls.clear();host.remove()
  }
 }
 try{
  selectScene(entry);retake();requestAnimationFrame(loop);
  $('startLab').closest('button').focus({preventScroll:true});
 }catch(e){destroy();throw e}
 return {interactive:true,destroy,unfocus(){if(screenMode>=0)Media.leaveWatch(false)},
  pause(value){if(held!==!!value){held=!!value;wake()}},
  lock(value){if(locked!==!!value){locked=!!value;wake()}},
  sync(){if(!disposed)Media.updateQueue()},
  pose:()=>live?.cam?.position?.toArray()
 };
}

const markup="<style>*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}.screening{width:100%;height:100%;overscroll-behavior:none}.screening{margin:0;overflow:hidden;background:#061011;color:#f3f4eb;--mint:#80edd1;--ink:#0c191a;--line:#bcd6da32;--dim:#b8c4c2;--gold:#edc48d;--song:\"Songti SC\",\"Source Han Serif SC\",\"SimSun\",serif;font:14px/1.65 \"Microsoft YaHei UI\",\"PingFang SC\",system-ui,sans-serif;user-select:none}button,input,select{font:inherit;color:inherit}button{display:inline-flex;justify-content:center;align-items:center;gap:9px;white-space:nowrap;border:1px solid transparent;cursor:pointer;background:transparent;border-radius:8px;padding:8px 14px;min-height:36px;transition:background-color .16s,border-color .16s,color .16s,transform .2s}button:hover{background:#ffffff14;color:#fff}button:active{transform:translateY(1px)}button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--mint);outline-offset:3px}button:disabled{opacity:.45;pointer-events:none}i[data-i]{width:19px;height:19px;flex-shrink:0;display:inline-flex;align-items:center}svg{width:100%;height:100%;overflow:visible}.primary{font-weight:bold;background:var(--mint);color:#08342b;border-color:#c4ffec4f;box-shadow:0 6px 32px #3dc58717}.primary:hover{color:#081f1c;background:#afffe6}.outline{border-color:var(--line);background:#0d181b85}.outline:hover{border-color:#a9ffed8a}.tools{display:flex;align-items:center;gap:4px}.tools button{min-width:38px;min-height:38px;padding:7px 10px}.glass{background:linear-gradient(120deg,#121d20de,#0a1016ce);border:1px solid var(--line);box-shadow:0 8px 40px #0003;backdrop-filter:blur(16px);border-radius:12px;padding:5px}header,.pitch,.films,footer{position:absolute;left:var(--mx);right:var(--mx)}#lobby,#world,.art,#veil,#stage,#shade,#focus,#busy,#flash,#shutter,#haze,#playHud{position:fixed;inset:0;width:100%;height:100%}#lobby{--mx:clamp(28px,6cqw,140px);isolation:isolate;overflow:hidden;background:#071012}header{display:flex;align-items:center;gap:25px;top:4cqh}.art{background-size:cover;background-position:58% 50%;transition:opacity .65s;z-index:-2;opacity:0}.screening[data-scene=hall] #hallArt,.screening[data-scene=ride] #rideArt{opacity:1}#veil{z-index:-1;background:linear-gradient(90deg,#040b0df7 0%,#051011cc 25%,#0308096a 48%,transparent 74%),linear-gradient(0deg,#030a0df5,#030a0d7c 18%,transparent 39%,transparent 75%,#030a0da6)}header .tools{margin-left:auto;gap:8px}header .tools button{background:#07141678;backdrop-filter:blur(14px);border-color:var(--line)}.brand{display:flex;align-items:center;gap:12px;font-size:20px;letter-spacing:1.5px;font-weight:700;line-height:1.25}.brand svg{width:43px;height:43px}.brand small{display:block;color:var(--mint);font:600 10.5px/1.5 Arial,sans-serif;letter-spacing:1.78px;margin-top:3px}.division{border-left:1px solid #e0fffc44;padding-left:24px;color:#e1ede6ba;letter-spacing:.22em}.pitch{top:44%;transform:translateY(-50%);right:auto;max-width:min(90cqw,570px)}.kicker{display:flex;color:var(--gold);align-items:center;gap:17px;font-weight:600;letter-spacing:.35em}.kicker span{font:600 11px/1.4 Consolas,monospace;letter-spacing:.12em}.kicker i{width:9px;height:9px;transform:rotate(45deg);box-shadow:0 0 14px #e8b87387;background:#ffd29a}.kicker b{width:44px;height:1px;background:#fedcaf6e}h1{font:700 clamp(54px,min(7.2cqw,11.5cqh),132px)/1.18 var(--song);letter-spacing:.09em;margin:.23em 0 .22em;text-shadow:0 4px 34px #0009;color:#fff8e9}#genre{color:#ace1d3;letter-spacing:.12em;font-size:14px}#synopsis{margin:clamp(18px,3cqh,38px) 0;color:#d5d9d3;line-height:2;letter-spacing:.08em;font-size:clamp(14px,1.13cqw,19px);text-shadow:0 2px 10px #000}.actions{display:flex;gap:12px;flex-wrap:wrap;align-items:center}.pitch .actions button{min-height:48px;font-size:16px;padding-inline:22px}.pitch .primary{min-width:162px}.films{display:flex;gap:16px;bottom:10.6cqh}.choice{background:#0c171bc7;backdrop-filter:blur(14px);border-color:var(--line);border-radius:12px;padding:8px;gap:16px;text-align:left;width:clamp(230px,21cqw,324px);justify-content:flex-start}.poster{border-radius:6px;width:39%;aspect-ratio:1.53;background-position:72% center;background-size:cover}.choice strong{display:block;font:700 20px/1.4 var(--song);letter-spacing:.04em}.choice small{color:#acb8b6;letter-spacing:.05em;font-size:11px}.choice>i{margin-left:auto;margin-right:7px;color:#98b0a9}.choice[aria-pressed=true]{background:#193331ce;border-color:#82f1d6c2;box-shadow:inset 0 0 0 1px #6de8c329}.choice[aria-pressed=true] small,.choice[aria-pressed=true]>i{color:var(--mint)}footer{bottom:3.4cqh;font-size:12px;display:flex;align-items:center;gap:9px;color:#b7c1bd}footer i[data-i]{height:15px;width:15px}footer button{color:#e0bd8f;padding:0 4px;min-height:22px;text-decoration:underline;text-underline-offset:4px}.credit{margin-left:auto;color:#dfe5e388;letter-spacing:.17em;font-size:11px}\n#stage{touch-action:none;outline:none;display:block}#playHud,#haze,#flash,#shutter{pointer-events:none}#playHud button{pointer-events:auto}#haze{background:radial-gradient(ellipse 75% 78% at center,transparent 44%,#02080830 72%,#000a);mix-blend-mode:multiply}#shutter{opacity:0;background:#030708}#flash{opacity:0;background:#b2ecf0;mix-blend-mode:screen}#mission{position:absolute;top:3.7cqh;left:3cqw;display:flex;flex-direction:column;gap:3px;text-shadow:0 1px 8px #000,0 0 24px #000;max-width:50%}#mission:before{content:\"\";position:absolute;inset:-50px -90px -35px -50px;z-index:-1;background:radial-gradient(ellipse at 32% 24%,#0009,transparent 67%)}#part{letter-spacing:.2em;font-size:12px;color:var(--gold)}#goal{font-size:clamp(17px,1.45cqw,25px);font-family:var(--song);letter-spacing:.08em}#clue{font-size:12px;color:#dbebea;max-width:350px;transition:opacity .5s}#toptools{position:absolute;right:2.5cqw;top:3.3cqh}#dock{position:absolute;bottom:max(3.6cqh,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);transition:opacity .3s}#dock em{height:17px;border-left:1px solid var(--line);margin:0 3px}#playHud.idle #dock,#playHud.idle #toptools{opacity:.32}#playHud.idle #dock:hover,#playHud.idle #toptools:hover,#playHud.idle .tools:focus-within{opacity:1}#playHud.idle #clue{opacity:.2}#reticle{width:5px;height:5px;background:#fff9dfcc;box-shadow:0 0 0 1px #0005,0 0 8px #000;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);border-radius:50%;transition:transform .17s}#reticle.lit{box-shadow:0 0 0 1px #0009,0 0 0 2px var(--mint),0 0 0 4px #0005;background:var(--mint);transform:translate(-50%,-50%) scale(1.4)}#prompt{position:absolute;left:50%;top:58%;transform:translate(-50%,0);background:#081213e8;border:1px solid #ceffe460;box-shadow:0 6px 30px #0006;border-radius:24px;padding:6px 16px 6px 8px;letter-spacing:.05em;color:#f3fff6;z-index:2}kbd{display:inline-block;border:1px solid #b9d1cf42;border-radius:6px;background:#61727133;font:600 12px/23px Consolas,monospace;min-width:26px;text-align:center;padding:1px 6px;margin:2px;color:#e7e9df}#prompt kbd{border-radius:50%;color:#072722;background:var(--mint);height:26px}#cue,#toast{position:absolute;left:50%;transform:translateX(-50%);bottom:18cqh;font-size:15px;max-width:min(88cqw,640px);color:#faf3e1;text-align:center;background:#091114db;border:1px solid var(--line);padding:8px 20px;border-radius:10px;letter-spacing:.04em;width:max-content}#toast{bottom:10cqh;z-index:40;font-size:14px;background:#1a3233;box-shadow:0 6px 60px #0008;color:#cffff2}#rideMeters{position:absolute;bottom:4cqh;left:3cqw;padding:9px 14px;background:#0912169c;border-radius:8px;font:13px/1.5 Consolas,\"Microsoft YaHei\",monospace}#speed{margin-left:14px;color:var(--mint)}#rideMeters div{background:#cfeff538;height:2px;margin-top:6px}#rideMeters b{display:block;background:var(--mint);height:100%}#joystick,#bigAction{display:none}#shade,#busy{display:grid;place-items:center;background:#03090886;backdrop-filter:blur(9px);padding:14px;z-index:12}#panel{padding:24px 27px 25px;position:relative;width:min(480px,96cqw);max-height:94cqh;overflow:auto;overscroll-behavior:contain;border:1px solid var(--line);border-radius:18px;background:linear-gradient(120deg,#192529,#0c141a 86%);box-shadow:0 25px 125px #000a;scrollbar-color:#56696b transparent;scrollbar-width:thin;animation:raise .2s ease both}#panel.wide{width:min(690px,96cqw)}#panel .x{position:absolute;top:15px;right:14px;padding:8px;z-index:1}#panel h2{font:700 26px/1.3 var(--song);letter-spacing:.03em;margin:4px 0 15px}#panel .cap{display:block;font-size:11px;color:var(--mint);letter-spacing:.18em;margin:0 27px 6px 0}#panel p{color:#c7d0cd;line-height:1.85;margin:10px 0}#panel small{color:var(--dim)}#panel .actions{margin-top:23px;justify-content:flex-end;gap:8px}#panel button.primary{padding-inline:20px}#panel button.long{width:100%;margin-top:10px;text-align:left;justify-content:space-between;gap:12px;white-space:normal}.sep{margin:16px 0;border-top:1px solid var(--line)}.control{display:flex;gap:9px;align-items:center;justify-content:space-between;padding:10px 0}.control span{flex:1}.control input[type=range]{width:42%;accent-color:var(--mint)}.control output{min-width:37px;color:var(--mint);text-align:right}input[type=checkbox]{accent-color:var(--mint);width:18px;height:18px}select{max-width:50%;border-radius:8px;color:#ddf1ed;background:#0a1216;border:1px solid var(--line);padding:7px 12px}#panel .tip{font-size:12px;color:#adbfbb}.helpRow{display:flex;align-items:center;padding:7px 0;border-bottom:1px solid #b7d5cd17;gap:13px;justify-content:space-between}.helpRow span{color:#cedcd7}.shelf{display:grid;grid-template-columns:1fr 1fr;gap:10px}.slot{background:#0b1418;overflow:hidden;border:1px solid var(--line);border-radius:10px;padding:12px}.slot.on{border-color:#77e4c194}.slot h3{font-size:14px;margin:0 0 2px}.slot small{display:block;text-overflow:ellipsis;white-space:nowrap;overflow:hidden;font-size:12px}.slot .line{display:flex;gap:5px;margin-top:8px;align-items:center}.slot button{font-size:12px;padding:4px 8px;min-height:30px}.slot .line button:first-child{color:var(--mint)}.slot .line .reset{margin-left:auto}.slot button i{width:14px;height:14px}.droparea{border:1px dashed #7aceb55e;border-radius:9px;padding:12px;margin-bottom:14px;display:flex;align-items:center;gap:14px;color:#b8cac6;background:#2c796717}.droparea button{color:var(--mint);border-color:#6198876b}.droparea span{font-size:12px}.screening.drop:after{content:\"松开放入影片\";position:fixed;inset:8px;display:grid;place-items:center;z-index:90;background:#02211ed9;color:var(--mint);border:1px dashed;border-radius:12px;font-size:24px;pointer-events:none}\n#focus{background:#010305;z-index:10;display:flex;justify-content:center;align-items:center}#cinema{position:absolute;inset:0}#cinema video{width:100%;height:100%;object-fit:contain;display:block}.cinTop,#watchNav{position:absolute;display:flex;align-items:center;justify-content:space-between;gap:9px;background:linear-gradient(180deg,#000c,transparent);padding:24px;inset:0 0 auto;transition:opacity .22s}.cinTop span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cinTop button,#watchNav button{background:#0b171ad9;border-color:var(--line)}#watchNav{top:auto;bottom:70px;left:50%;right:auto;transform:translateX(-50%);padding:0;background:none}#focus.idle .cinTop,#focus.idle #watchNav{opacity:0;pointer-events:none}#busy{background:#050c0eeb;text-align:center;z-index:30}#busy strong{font:700 28px/1.65 var(--song);letter-spacing:.15em;display:block}#busy i{display:block;margin:0 auto 20px;width:36px;height:36px;border:2px solid var(--line);border-top-color:var(--mint);border-radius:100%;animation:spin 1s linear infinite}#busy span{color:#a9c2bb;font-size:13px}.paper{background:#e8dbbb;color:#312719;border-radius:3px;padding:23px 27px 28px;box-shadow:inset 0 0 60px #86541e59;font:17px/2 var(--song);white-space:pre-line;transform:rotate(-.45deg);position:relative;margin:18px 0}.paper strong{color:#8f3223}.paper .seal{color:#a02a20;font:bold 12px/1.3 var(--song);border:2px solid;position:absolute;right:19px;bottom:16px;transform:rotate(-11deg);padding:4px 6px}.frags{display:flex;gap:6px;margin:9px 0}.frags button{padding:6px 9px;flex:1;border:1px solid var(--line);background:#101719}.frags button.on,.onBtn{color:var(--mint);background:#69dbb81f;border-color:#69dbb853}.rowOfSeats{display:grid;grid-template-columns:50px 1fr 1fr;gap:8px;align-items:center;margin-top:8px}.rowOfSeats button{border-color:var(--line);min-height:42px}.rowOfSeats button[aria-pressed=true]{background:var(--mint);color:#052525}.ticket{position:relative;display:flex;align-items:center;justify-content:space-between;width:100%;max-width:100%;background:#e1d1aa;color:#40301c;border:0;margin:20px auto;padding:17px 23px;text-align:left;white-space:normal;overflow:hidden}.ticket:before{content:\"\";position:absolute;left:69%;inset-block:0;border-left:2px dashed #21170c40}.ticket span{font-family:var(--song);font-size:20px;font-weight:700;letter-spacing:.12em}.ticket b{font:700 13px/1.8 Consolas;letter-spacing:.15em}.ticket:hover{background:#f5e9ca;color:#342113}.ticket.punched:after{content:\"已检\";display:block;position:absolute;border:3px double #9c382b;border-radius:50%;color:#9c382b;line-height:56px;width:54px;top:6px;left:37%;text-align:center;font-weight:bold;transform:rotate(-22deg)}.codeInput{font:22px Consolas;letter-spacing:.3em;border:1px solid #a3937155;background:#0a1316;color:var(--gold);padding:8px;max-width:112px;text-align:center;border-radius:6px}#dock button.active{color:var(--mint)}.keyline{width:100%;display:flex;justify-content:space-between;align-items:center;gap:10px}.keyline span{white-space:normal;font-size:12px;color:var(--dim)}[hidden],.screening[data-scene=hall] .rideOnly,.screening[data-scene=ride] .houseOnly{display:none!important}@keyframes raise{from{opacity:0;transform:translateY(8px)}}@keyframes spin{to{transform:rotate(360deg)}}@media(max-width:930px){#rideMeters{bottom:100px;left:18px}#toptools .tools span,.credit{display:none}.choice{width:238px}.films{gap:10px}.pitch{top:45%}#mission{max-width:49%}}@media(pointer:coarse),(max-width:740px){#joystick{position:absolute;bottom:16cqh;left:5cqw;width:94px;height:94px;display:grid;place-items:center;border-radius:50%;background:#0916177d;border:1px solid #cce3ed59;pointer-events:auto;touch-action:none}#joystick>div{width:40px;height:40px;border-radius:50%;background:#acf0df60;border:1px solid #fff7}#bigAction{display:grid;place-items:center;position:absolute;bottom:18cqh;right:6cqw;width:62px;height:62px;min-width:0;border-radius:50%}#bigAction i{width:25px;height:25px}#cue{bottom:32cqh}#prompt{top:56%}#playHud.idle #dock,#playHud.idle #toptools{opacity:.85}}\n@media(max-width:740px){#lobby{--mx:5cqw}.pitch{top:49%}header .tools button span,.division,#toptools span,#dock span,footer i[data-i]{display:none}.brand{font-size:16px;gap:7px}.brand small{font-size:8px}.brand svg{width:34px;height:34px}header .tools{gap:4px}.tools button{padding:6px;min-height:32px;min-width:32px}.films{gap:8px;bottom:11cqh}.choice{padding:6px;gap:8px;flex:1;min-width:0}.choice small{font-size:9px;letter-spacing:0}.choice strong{font-size:16px}.choice i[data-i]{display:none}.choice .poster{aspect-ratio:1/1}.pitch h1{font-size:clamp(39px,11cqw,65px)}#genre{font-size:12px}.pitch .actions{gap:7px}.pitch .actions button{font-size:14px;padding:8px 11px;min-height:40px;min-width:0}#synopsis{letter-spacing:0;font-size:13px}.art{background-position:66% center}#veil{background:linear-gradient(0deg,#061011ee,#07101166 65%,#0710115c),linear-gradient(90deg,#010a0dc9,transparent 75%)}footer{font-size:10px;gap:5px}#panel{padding:20px}#mission{top:14px;max-width:48%}#toptools{top:15px}#part{font-size:10px;letter-spacing:.08em}#goal{font-size:16px}#clue{font-size:11px}#watchNav button{padding:5px 10px}.paper{font-size:16px;padding:16px 16px 32px}.shelf{grid-template-columns:1fr}#rideMeters{font-size:11px;bottom:82px}#dock{bottom:16px}}@media(max-height:600px){header{top:14px}footer{bottom:7px}.films{bottom:41px}.choice{height:60px;width:206px;padding:6px}.choice .poster{height:100%;width:34%}.choice strong{font-size:16px}.choice small{font-size:10px}.pitch{top:43%}.pitch h1{font-size:46px;margin:7px 0}#synopsis{font-size:13px;margin:11px 0;line-height:1.6}.pitch .actions button{min-height:38px;font-size:13px;padding:6px 15px;min-width:0}#dock{bottom:9px}#mission{top:12px}#toptools{top:12px}#cue{bottom:25cqh}}@media(max-height:452px){.pitch{top:47%}.pitch .kicker,#synopsis,.credit{display:none}.pitch h1{font-size:36px}.pitch .actions{margin-top:10px}.choice{height:45px;width:172px}.choice small{display:none}#rideMeters{bottom:7px}#joystick{bottom:9cqh}#clue{display:none}.films{bottom:32px}footer{bottom:4px}}@media(prefers-reduced-motion:reduce){*{animation-duration:0s!important;transition:none!important}}\n.rideCheck{display:flex;gap:9px;align-items:center;color:#dee5dd;cursor:pointer;margin-top:17px;font-size:14px}\n.rideCheck input{accent-color:var(--mint);width:17px;height:17px}.ticket small{font:500 12px/1.7 var(--sans);letter-spacing:.19em}.carRoof{text-align:center;margin:9px auto 12px;font-size:12px;letter-spacing:.19em;color:var(--mint)}\n#depth{margin-right:1ch}#speed{font-weight:bold;color:var(--mint)}\n@media(min-width:845px){\n #shade:has(.ridePanel){place-items:center start;backdrop-filter:none;background:linear-gradient(90deg,#020a0fd9,#030f1362 38%,transparent 71%);padding-left:6cqw}\n #panel.ridePanel{width:min(385px,43cqw);background:linear-gradient(157deg,#123439ef,#09181aeb);backdrop-filter:blur(16px)}\n}\n\n@media(pointer:fine){.screening[data-scene=ride] #playHud.idle #dock{opacity:0;transform:translate(-50%,14px);pointer-events:none}.screening[data-scene=ride] #playHud.idle #dock button{pointer-events:none}}\n\n#panel .ticket small{color:#634c29;font-size:12px;font-family:inherit;font-weight:500;letter-spacing:.18em}\n.screening:has(#shade:not([hidden]) #panel.ridePanel) #playHud{visibility:hidden}\n\n/* The actionable prompt sits clear of the projection and the centre reticle. */\n#prompt{top:auto;bottom:clamp(80px,13.7cqh,142px)}\n#prompt:not([hidden])+#cue{top:auto;bottom:clamp(133px,21cqh,199px)}\n#playHud.idle #prompt,#playHud.idle #reticle{opacity:.13}\n#playHud.idle #prompt:hover,#playHud.idle #prompt:focus-visible{opacity:1}\n#playHud #prompt,#playHud #reticle{transition:opacity .3s ease}\n@media(max-width:680px){#prompt{bottom:152px}#prompt:not([hidden])+#cue{bottom:209px}}\n@media(max-height:540px){#prompt{bottom:64px;font-size:12px;padding:4px 11px 4px 6px}#prompt:not([hidden])+#cue{bottom:110px}}\n\n.tape{display:flex;align-items:center;gap:14px;min-height:54px;margin-top:12px;color:var(--ivory,#eee5ce);font:14px/1.6 \"Microsoft YaHei\",sans-serif}\n#replayTrace{flex-shrink:0;min-height:36px;padding:6px 10px;font-size:13px;color:#f9d4a4;border-color:#8e7255;background:#ccb08c0a}\n#transcript{position:absolute;bottom:31%;left:50%;transform:translateX(-50%);font-size:clamp(14px,1.15cqw,20px);line-height:1.55;width:max-content;max-width:92%;text-align:center;padding:.35em .84em;background:#020609bf;border-radius:5px;color:#fff5e5;text-shadow:0 2px 5px #000}\n#playHud:has(#transcript:not([hidden])) #cue{visibility:hidden}\n@media(max-width:600px){#transcript{bottom:37%}.tape{font-size:13px}}\n\n/* Instruments: engraving cream, aged brass, instrument green */\n#sanStrip,.resourceLine{position:absolute;display:flex;align-items:center;gap:7px;right:3cqw;top:calc(3.7cqh + 54px);padding:6px 12px;border:1px solid #b2e3d325;border-radius:10px;background:linear-gradient(100deg,#06171bec,#0a1a1eb3);font:12px/1.45 Consolas,monospace;color:#e5f1eb;box-shadow:0 2px 18px #0003;--strip:var(--mint)}\n#sanStrip svg,.resourceLine svg{width:17px;height:17px;color:var(--strip)}\n#sanStrip>strong{color:var(--strip);min-width:21px}\n#sanStrip>div,.resourceLine>div{height:6px;width:74px;position:relative;border-radius:1px;background:#ffffff1d;margin-right:6px;mask:repeating-linear-gradient(to right,#000 0 calc(10% - 1px),transparent calc(10% - 1px) 10%)}\n#sanStrip>div:after,.resourceLine>div:after{content:\"\";display:block;background:var(--strip);height:100%;width:var(--amount);transition:width .45s}\n#sanStrip.strained,.resourceLine.strained{--strip:#ff977b}\n#sanDelta{position:absolute;right:74px;top:85%;font-size:15px;font-weight:bold;text-shadow:0 1px 5px #000}\n.sheetTitle,.scoreGrid,.divvy,.routeLog{display:flex;align-items:center;justify-content:space-between;gap:10px}\n#panel.verdict{width:min(834px,96cqw);background:linear-gradient(145deg,#1a3436,#0a1b20 61%,#141e23)}\n.scoreGrid{justify-content:flex-start;gap:20px;margin-top:16px;padding:13px 18px;border-block:1px solid #c9ede327;background:linear-gradient(90deg,#062326,#15272c);border-radius:11px}\n.rankMark{color:#f5d29a;border-radius:50%;width:64px;height:64px;display:grid;place-items:center;flex:none;box-shadow:0 0 0 1px #efcb8877,inset 0 0 0 4px #122328,inset 0 0 0 5px #efcb8859;font:italic bold 44px/1 Georgia,serif}\n.totalNum{font-size:13px;color:#aac2be;white-space:nowrap}\n.totalNum strong{font:600 32px/1.15 Georgia;color:#e7f4e6}\n.totalNum small,.sheetTitle small,.routeLog small{display:block;font-size:12px;color:#9eb9b8;font-family:inherit;font-weight:400}\n.divvy{margin-left:auto;color:#c9e3db;font-size:13px;gap:min(2cqw,26px)}\n.sheetTitle{margin:20px 0 9px;font-weight:600;font-size:15px;color:#ebf4ed}\n.routeLog>span{font-size:13px;border-radius:8px;background:#173432;padding:7px 10px;color:var(--mint)}\n.routeLog .missed{background:#302921;color:#f5be8e}\n/* Diegetic gazing, anchored to a moving anatomical landmark. */\n#gazeDot{top:0;left:0;color:#ffdfaa;position:absolute;z-index:2;pointer-events:none;width:46px;height:46px;margin:-23px 0 0 -23px;filter:drop-shadow(0 1px 4px #041421);will-change:transform}\n#gazeDot>svg{width:100%;height:100%;stroke:currentColor;fill:none;stroke-width:1.7;position:absolute;transform:rotate(-90deg)}\n#gazeDot>svg circle:first-child{stroke:#ffe7bfac;stroke-width:1.15}\n#gazeDot>svg circle+circle{stroke-width:3;stroke:var(--mint);stroke-linecap:round;filter:drop-shadow(0 0 4px #47eab2)}\n#gazeDot>div{position:absolute;inset:41%;border-radius:50%;border:1px solid #04191d88;background:#fffcde;box-shadow:0 0 0 4px #08202e52,0 0 14px #ffa64a}\n#gazeDot.edge>svg{opacity:.35}\n#gazeDot.edge>div{display:none}\n#gazeDot.edge>i{position:absolute;top:38%;left:33%;width:32%;height:24%;background:#ffe8b5;clip-path:polygon(0 0,100% 50%,0 100%,20% 50%);transform:rotate(var(--arrow));filter:drop-shadow(0 0 5px orange)}\n#gazeInfo{position:relative;display:flex;align-items:center;pointer-events:none}\n#gazeInfo small{color:#afd6d3}\n#gazeTime{color:#ffdfb0;font:12px/1.2 Consolas,monospace;padding-left:9px}\n#gazeRemain{position:absolute;bottom:0;left:0;right:0;height:2px;transform-origin:left;background:linear-gradient(90deg,#eeae71,var(--mint))}\n#gazeInfo.locked>i{box-shadow:inset 0 0 0 1px #65e7c776,0 0 14px #49eff427}\n#playHud:is(.crossing,:has(#gazeInfo:not([hidden]))) :is(#prompt,#reticle){visibility:hidden}\n#playHud.crossing #eventStack{opacity:0}\n#playHud.crossing #dock [data-do]:not([data-do=motion]){pointer-events:none;opacity:.45}\n#splitTime{position:absolute;inset:0;pointer-events:none;text-shadow:0 1px 6px #000b;overflow:hidden;isolation:isolate}\n#splitTime:before{content:\"\";position:absolute;inset:0;background:radial-gradient(ellipse 89% 67% at center,#32060200 31%,#39060940 70%,#20010390),linear-gradient(0deg,#02050900 41%,#11060e66 53%,#09030900 71%);animation:nightBell .35s ease-out both}\n@keyframes nightBell{from{opacity:0}to{opacity:1}}\n#lifeline{position:absolute;inset:50% 0 auto;width:100%;height:134px;transform:translateY(-50%);mix-blend-mode:screen}\n.splitPrompt{position:absolute;width:min(93%,1040px);left:50%;bottom:calc(50% + 16px);transform:translateX(-50%);display:grid;align-items:end;gap:10px;grid-template-columns:1fr minmax(88px,auto) 1fr}\n.splitPrompt>div{display:grid;justify-items:center;gap:1px;color:#ffedcd;text-shadow:0 2px 5px #000,0 0 12px #be1d0f}\n#forkCounter{font:italic 600 clamp(27px,3cqw,44px)/1.05 Georgia;font-variant-numeric:tabular-nums}\n#junctionNo{font-size:11px;letter-spacing:.16em}\n#splitTime .splitPrompt button{appearance:none;gap:14px;border:0;border-radius:0;display:flex;align-items:center;justify-content:flex-start;color:#ffefd2;padding:11px 15px;text-shadow:0 2px 4px #0009;text-align:left;touch-action:none;background:linear-gradient(90deg,#290d12cf,#280c1112 85%,transparent);transition:filter .16s}\n#splitTime .splitPrompt #eastButton{justify-content:flex-end;text-align:right;background:linear-gradient(-90deg,#290d12cf,#280c1112 85%,transparent)}\n#splitTime button:hover,#splitTime button:focus-visible{filter:brightness(1.35)}\n.splitPrompt button span{display:grid;gap:1px}\n.splitPrompt button small{color:#ffb396;font-weight:600;font-size:clamp(12px,1.2cqw,16px);letter-spacing:.13em}\n.splitPrompt button strong{font:700 clamp(17px,1.9cqw,28px)/1.32 var(--song);letter-spacing:.08em}\n#splitTime .splitPrompt svg{width:clamp(25px,3.4cqw,46px);height:auto;stroke-width:1.34;filter:drop-shadow(0 0 6px #f84927);color:#ffd6af;animation:slip 1s ease-in-out infinite both}\n#westButton{--shift:-6px}#eastButton{--shift:6px}\n@keyframes slip{0%,100%{transform:translateX(0)}50%{transform:translateX(var(--shift))}}\n.sightLog,.routeLog{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}\n.sightLog article{display:grid;grid-template-columns:1fr auto;gap:4px 5px;background:#13292c;border-left:2px solid #70d2be;border-radius:4px 9px 9px 4px;padding:8px 10px}\n.sightLog b,.sightLog small,.routeLog small{font-size:11px;font-weight:400;color:#accecc}\n.sightLog small{font-family:Consolas,monospace;font-variant-numeric:tabular-nums}\n.sightLog em{color:var(--mint);font-style:normal;font-size:12px}\n.sightLog .lost{border-color:#985c41;background:#2a2423}\n.sightLog .lost em{color:#e9ae8b}\n.sightLog strong{font-family:var(--song);font-size:14px}\n.routeLog>span{display:flex;justify-content:space-between;align-items:center}\n@media(max-width:760px){\n #sanStrip,.resourceLine{right:12px;top:62px;gap:5px}\n #sanStrip>div{width:40px}\n .divvy{display:grid;gap:2px;font-size:12px}\n .scoreGrid{gap:11px;padding:9px}\n .rankMark{width:41px;height:41px;font-size:28px}\n .sheetTitle{margin:12px 0 7px}\n .sheetTitle small{font-size:10px}\n .totalNum strong{font-size:23px}\n #panel.verdict{padding:19px}\n .sightLog,.routeLog{grid-template-columns:repeat(2,minmax(0,1fr))}\n .sightLog article{padding:7px 6px}\n .splitPrompt{gap:1px;grid-template-columns:1fr 20% 1fr;width:97%}\n #splitTime .splitPrompt button{padding:6px;gap:5px}\n .splitPrompt button strong{font-size:clamp(13px,4.1cqw,18px);letter-spacing:.02em}\n #junctionNo{letter-spacing:0}\n #gazeDot{width:36px;height:36px;margin:-18px 0 0 -18px}\n}\n@media(max-width:390px){.routeLog>span{display:grid;gap:1px}.sightLog{grid-template-columns:1fr}}\n@media(max-height:550px){\n #sanStrip,.resourceLine{top:54px}\n .splitPrompt{bottom:calc(50% + 6px)}\n}\n@media(prefers-reduced-motion:reduce){#splitTime .splitPrompt svg{animation:none}}\n\n/* Light rim over dark plates, cold shadow over a luminous pupil. */\n#gazeDot{filter:drop-shadow(0 0 2px #03090fec) drop-shadow(0 1px 5px #001621db)}\n#gazeDot>svg{inset:0;overflow:visible}#gazeDot>svg circle:first-child{stroke:#fff6d9;stroke-width:1.6}\n#gazeDot::before,#gazeDot::after{content:\"\";position:absolute;pointer-events:none;border-radius:50%}\n#gazeDot::after{inset:-4px;border:1px solid #fff2c298;box-shadow:0 0 0 1px #0b1a21aa,inset 0 0 0 1px #0b1a21aa}\n#gazeDot::before{inset:-16px;background:radial-gradient(circle,transparent 24%,#07121e80 46%,#76eacc14 49%,transparent 69%);animation:watchBeat 1.62s ease-in-out infinite}\n#gazeDot.edge::after{inset:2px}#gazeDot.edge::before{inset:3px;background:#111b26d1}\n@keyframes watchBeat{0%,100%{opacity:.66;transform:scale(.88)}45%{opacity:1;transform:scale(1.091)}}\n@media (prefers-reduced-motion:reduce){#gazeDot::before{animation:none}}\n\n/* The centre stays free of text, controls and prompts throughout both rides. */\n#playHud{--mx:clamp(14px,2.65cqw,58px);--my:max(16px,3.36cqh,env(safe-area-inset-top))}\n#playHud #toptools{right:var(--mx);top:var(--my);padding:3px;background:#071518a6;border:1px solid #b8edeb27;border-radius:11px;box-shadow:0 4px 25px #030b0c24;backdrop-filter:blur(9px);gap:1px;pointer-events:auto;z-index:5}\n#playHud #toptools button{padding:7px 9px;min-height:34px;min-width:34px;font-size:12px;gap:6px}\n#playHud #toptools svg{width:17px;height:17px}\n#toptools #torch.active{color:var(--mint)}\n#toptools #moreTools[aria-expanded=true]{background:#31585a}\n#playHud.idle #toptools{opacity:.54}\n#playHud #toptools:hover{opacity:1}\n.screening[data-scene] #playHud:is(.idle,:not(.idle)) #dock{\n display:grid;grid-template-columns:1fr 1fr;top:calc(var(--my) + 52px);right:var(--mx);bottom:auto;left:auto;width:222px;padding:6px;\n background:#071719eb;backdrop-filter:blur(15px);border:1px solid #b2e6dd40;box-shadow:0 8px 45px #0006;\n transform:none;opacity:1;pointer-events:auto;z-index:10\n}\n.screening[data-scene] #playHud:is(.idle,:not(.idle)) #dock[hidden]{display:none!important}\n#playHud #dock :is(button,button span){display:flex;justify-content:flex-start;pointer-events:auto!important}\n#playHud #dock button{padding:6px 10px;gap:7px;font-size:13px;min-height:38px}\n#playHud #dock em,#dock button.rideOnly:is(.screening[data-scene=hall] *),#dock button.houseOnly:is(.screening[data-scene=ride] *){display:none!important}\n#playHud #dock button[data-do=full]:after{content:'全屏'}\n#playHud #dock button[data-do=mute]:after{content:'环境音'}\n#playHud #prompt,#bigAction,#playHud #mission #clue{display:none!important}\n#playHud #reticle{opacity:.21;width:4px;height:4px}\n#playHud #reticle.lit{opacity:.88}\n#playHud #statusStack,#playHud #eventStack{position:absolute;display:flex;flex-direction:column;gap:7px;align-items:flex-start}\n#playHud #statusStack{bottom:max(18px,3.9cqh,env(safe-area-inset-bottom));left:var(--mx);max-width:min(315px,42cqw);text-shadow:0 1px 6px #020509}\n#statusStack:before{content:'';position:absolute;inset:-35px -55px -10cqh -5cqw;background:radial-gradient(ellipse at 24% 65%,#04080bc4,transparent 69%);z-index:-1}\n#playHud #mission{position:relative;inset:auto;gap:2px;max-width:100%}\n#mission:before{display:none}\n#mission #part{letter-spacing:.11em;font-size:11px;color:#eacc9f}\n#mission #goal{font:600 clamp(17px,1.56cqw,26px)/1.25 var(--song)}\n#statusStack :is(#rideMeters,#sanStrip,.resourceLine){position:relative;inset:auto;gap:6px;box-shadow:none;padding:0;border:0;background:none;font:12px/1.42 Consolas,\"Microsoft YaHei\",sans-serif;letter-spacing:.02em}\n#statusStack #rideMeters{width:100%;min-width:166px}\n#statusStack #rideMeters div{margin-top:6px}\n#statusStack .resourceLine>div{width:65px;margin:0}\n#investigation em{border-left:1px solid #ffeece45;height:13px;margin:0 2px}\n#investigation #wear{opacity:.74;font-size:11px}\n#statusStack #nightLeft{color:#ebd7b3}\n#statusStack #sanDelta{top:24%;right:47%}\n#playHud #eventStack{top:calc(var(--my) + 52px);right:var(--mx);width:min(316px,39cqw);align-items:flex-end}\n#playHud:has(#dock:not([hidden])) #eventStack{visibility:hidden}\n#eventStack :is(#cue,#transcript,#gazeInfo,#restHint,#idleGuide){position:relative;inset:auto;transform:none;max-width:100%;text-align:left;line-height:1.55}\n#eventStack :is(#cue,#transcript,#idleGuide){width:fit-content;font-size:13px;box-shadow:0 5px 26px #0003;padding:7px 12px;background:#031216b8;border:1px solid #c5efdd27;border-radius:9px;letter-spacing:.03em}\n#eventStack #transcript{color:#fbe3c3;font-size:14px}\n#eventStack #idleGuide{color:var(--mint);border-color:#8be9d156}\n#eventStack #gazeInfo,#eventStack #restHint{background:linear-gradient(104deg,#07191fef,#0d2223cf);max-width:100%;white-space:normal;gap:10px;padding:10px 14px;box-shadow:none;color:white;border:1px solid #a7ded34d;border-radius:10px;overflow:hidden}\n#eventStack #gazeInfo>i,#restHint>i{display:grid;place-items:center;border-radius:50%;width:33px;height:33px;background:#224342;flex:none;color:var(--mint)}\n#eventStack #gazeInfo>i svg,#restHint>i svg{width:18px;height:18px}\n#eventStack #gazeInfo small,#restHint small{display:block;letter-spacing:.04em;font-size:11px}\n#eventStack #gazeInfo strong{font-size:15px}\n#eventStack #restHint{display:flex;gap:10px;font-size:13px}\n#restHint em{font:13px Consolas;color:#b8dfd3}\n#restHint small{color:#abd3c8}\n#restArc,#restFocusBar{display:block;position:absolute;inset:auto 0 0;height:3px;background:var(--mint);transform:scaleX(0);transform-origin:left}\n#restWatch,#budget{position:absolute;inset:auto auto max(22px,4cqh) max(15px,2.7cqw);background:#071617d9;padding:9px 14px;border-radius:9px;color:var(--mint);font-size:13px;overflow:hidden;border:1px solid var(--line)}\n#budget{pointer-events:none;white-space:nowrap}\n#toast{inset:16px 18px auto auto;max-width:min(355px,75cqw);transform:none;text-align:left;font-size:13px}\n#focus .cinTop{right:22px;left:auto;top:19px;width:max-content;max-width:84cqw;border-radius:9px;padding:4px 4px 4px 12px;background:#0009;display:flex;justify-content:flex-end;font-size:12px}\n#focus .cinTop button{flex:none}\n#focus #watchNav{position:absolute;inset:76px 22px auto auto;width:min(332px,83cqw);display:grid;grid-template-columns:36px 1fr 36px 68px;gap:5px;box-shadow:0 3px 18px #0003;border-radius:10px;background:#061018d9;padding:7px;transform:none}\n#focus #watchNav button{padding:4px 7px;font-size:12px;min-height:33px;white-space:nowrap}\n#focus #watchNav button[data-do=prev]{grid-column:1 / 3}\n#focus #watchNav button[data-do=swap]{grid-column:3 / 5;grid-row:2}\n#focus #watchNav button[data-do=next]{grid-column:2 / 3;grid-row:2}\n#focus #watchNav button[data-do=prev]{grid-column:1 / 2;font-size:0;gap:0}\n#watchNav input{min-width:0;width:100%;accent-color:var(--mint)}\n#watchNav input:disabled,#watchNav button:disabled{opacity:.39}\n#focus.idle #watchNav{display:none}\n#playHud #joystick{opacity:0;bottom:3cqh;left:3cqw}\n#playHud #joystick:active{opacity:.81}\n#playHud:has(#joystick:active) #statusStack{opacity:0}\n@media(max-width:850px){\n #playHud #toptools span{display:none}\n #playHud #toptools button{min-width:34px;min-height:32px;padding:6px}\n #playHud #eventStack{top:calc(var(--my) + 46px);width:min(286px,calc(100% - 2 * var(--mx)))}\n #playHud #statusStack{max-width:65cqw}\n #statusStack .resourceLine>div{width:42px}\n #investigation #wear{font-size:10px}\n #mission #part{font-size:10px}\n #mission #goal{font-size:15px}\n #eventStack #gazeInfo>i{display:none}\n #eventStack #gazeInfo :is(small,strong){font-size:12px}\n #budget{background:transparent;border:0;padding:0;left:15px;bottom:5px;font-size:11px}\n #shade:has(#budget:not([hidden])) #panel{max-height:calc(100cqh - 66px)}\n}\n@media(max-height:540px){\n #playHud{--my:10px}\n #playHud #toptools span{display:none}\n #playHud #statusStack{bottom:11px;gap:3px}\n #statusStack :is(#rideMeters,.resourceLine,#sanStrip){font-size:11px}\n #mission #goal{font-size:14px}\n #mission #part{font-size:9px;letter-spacing:.06em}\n #eventStack #gazeInfo,#eventStack #restHint{padding:6px 9px}\n #playHud #eventStack{width:min(265px,40cqw)}\n #eventStack #gazeInfo>i{display:none}\n}\n\n#statusStack #powerLine{color:#e7cf9e;font:11px/1.42 Consolas,\"Microsoft YaHei\",sans-serif;margin:1px 0 3px;min-height:15px}\n#statusStack #powerLine svg{width:12px;height:12px}\n#fieldCharge.dying{color:#ffa27c}\n#spareCells{font-size:10px;opacity:.79}\n/* Evidence, archival paper and optical instruments */\n#panel:is(.recordPanel,.pieceTable,.evidenceBoard){width:min(688px,95cqw);background:radial-gradient(ellipse at 90% 6%,#392b1e73,transparent 55%),linear-gradient(132deg,#1c2a2d,#101a21 75%);border-color:#e7d0a644}\n#panel :is(.caseResult,.tornWrap,.ledger,.photoLight){margin-top:15px}\n.caseResult .scoreGrid{padding:10px 14px;gap:18px}\n.statTime{margin-left:auto;text-align:right;font-size:14px;color:#e9ddc5}\n.statTime small{display:block;color:var(--dim);margin-top:4px}\n.fileScores,.ledger,.evidenceList{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin:12px 0}\n.fileScores>div,.ledger>span{border:1px solid #e5cfac1d;background:#0713159c;border-radius:9px;color:#b9c4b9;font-size:12px;padding:7px 12px}\n.fileScores b{font:600 20px/1.2 Georgia;color:#dfffe5}\n.fileDetail{font-size:13px;color:#c3d7ce;margin-top:8px;padding-bottom:3px}\n.fileDetail summary{cursor:pointer;color:var(--mint)}\n#panel .fileDetail p{font-size:13px;margin:5px 0}\n.evidenceList .indexCard{position:relative;flex-direction:column;display:flex;align-items:flex-start;justify-content:center;gap:3px;border:1px dashed #c0d3c52e;font-size:13px;font-weight:400;padding:11px 13px;color:#9eb1ad;background:repeating-linear-gradient(124deg,#122024 0 3px,#132124 3px 7px);border-radius:10px}\n.indexCard i{opacity:.75}\n.indexCard small{font-size:11px;color:#94a8a4}\n.indexCard strong{display:block;text-align:left;line-height:1.32;white-space:normal;font-weight:500}\n.evidenceList .indexCard.earned{color:#f2e8cb;border:1px solid #e7c79359;background:linear-gradient(147deg,#352d24,#201f1d)}\n.indexCard.earned i{color:#ffdaa8}\n.evidenceList .indexCard.trace{color:#9cdecf;border-color:#87dbbc78;background:#102826}\n.evidenceList .indexCard:is([aria-pressed=true],:hover){border:1px solid var(--mint);box-shadow:0 0 0 1px #94efd3a8;color:#ceffec}\n.indexCard[aria-pressed=true]:after{content:attr(data-match);position:absolute;top:8px;right:8px;display:grid;place-items:center;width:22px;height:22px;font:700 13px Consolas;border-radius:50%;background:var(--mint);color:#133330}\n#joint,.ledgerLink{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;padding:11px 10px;background:#031316b0;border-radius:10px;margin:14px 0 9px;color:#cfdfcf}\n#joint b{font-size:13px;color:#ede5c9;text-align:center;font-weight:500;flex:1;min-width:54px}\n#joint button{min-width:88px}\n#joint.join b:first-child{animation:relate .45s ease both}\n#joint.join b:nth-child(3){animation:relateOther .45s ease both}\n@keyframes relate{to{transform:translateX(52%) rotate(4deg);opacity:.2}}\n@keyframes relateOther{to{transform:translateX(-52%) rotate(-5deg);opacity:.2}}\n#caseInfo{font-size:14px;color:#d3d9cf;line-height:1.7;padding:5px 0;min-height:34px}\n#trail{display:flex;align-items:center;gap:9px}\n#trail .thin{font-size:12px;padding:6px 11px;min-height:auto}\n.tornWrap{display:grid;grid-template-columns:minmax(0,min(61%,calc(74cqh - 132px))) minmax(0,1fr);gap:19px;align-items:center}\n#panel #tornPrint{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px;background:#181715;padding:8px;border-radius:9px;border:1px solid #ba91603b;box-shadow:inset 0 0 28px #0005;touch-action:none}\n#tornPrint .piece{display:block;width:100%;aspect-ratio:1122/1402;padding:0;background-size:300% 300%;background-repeat:no-repeat;box-shadow:inset 0 0 10px #230e0294;border:0;min-height:0;border-radius:2px;position:relative;touch-action:none;cursor:grab}\n#tornPrint .piece[aria-pressed=true]{outline:2px solid var(--mint);z-index:2}\n#tornPrint .piece.lifted{pointer-events:none;cursor:grabbing;z-index:5;opacity:.84}\n#tornPrint .piece.seated:after{content:\"\";position:absolute;right:7px;bottom:6px;width:6px;height:6px;border-radius:50%;background:var(--mint);box-shadow:0 0 5px #052b1e}\n#tornPrint.negative .piece{filter:invert(1) grayscale(1)}\n#panel #tornPrint.restored{gap:0}\n#tornPrint.restored .piece{box-shadow:none;border-radius:0}\n#tornPrint.restored .piece:after{display:none}\n.printMeta>span,.wavelength b{color:var(--mint);font:16px Consolas,\"Microsoft YaHei\",sans-serif}\n.photoLight{overflow:hidden;border:1px solid var(--line);border-radius:11px}\n#spectrogram{width:100%;display:block}\n.wavelength,.bandRuler{display:flex;align-items:center;justify-content:space-between;gap:11px;color:#c0d5ce;margin-top:12px;font-size:13px}\n.bandRuler{font-family:Consolas;margin-top:0}\n#panel #bands{height:13px;background:linear-gradient(90deg,#8562d3,#5887d4,#65bad7,#8ed4a2,#ddd478,#c4915b,#cb4e46);border-radius:4px;width:100%;margin:15px 0 0;-webkit-appearance:none;appearance:none;cursor:pointer;accent-color:#fff;touch-action:none}\n#bands::-webkit-slider-thumb{appearance:none;background:#fff9;box-shadow:0 0 6px #000;border:2px solid white;border-radius:2px;height:24px;width:8px}\n#copperScope{display:block;flex:none;border-radius:50%;width:16px;height:16px;background:#85614877;border:2px solid #e1bc831c}\n#copperScope.live{background:#f1bd64;box-shadow:0 0 18px #ecba71cc}\n.telegraph{display:grid;grid-template-columns:repeat(2,1fr);gap:5px;margin:13px 0 19px;padding:9px 12px;background:#101719;border-radius:9px}\n.telegraph span{font:500 13px/1.64 Consolas,\"Microsoft YaHei\",sans-serif;text-align:left;letter-spacing:.09em;color:#ebd9b3}\n.telegraph strong{margin-right:10px;color:var(--mint)}\n#panel #switchNumber{max-width:158px;font-size:24px}\n.digits{display:grid;grid-template-columns:repeat(3,1fr);margin:13px auto;width:min(256px,82cqw);gap:7px}\n.digits button{font:600 18px/1.16 Georgia;background:#0e1919;color:#f4ddb8;border:1px solid #d4b5814b}\n.digits button:hover{background:#332e23}\n@media(max-width:690px){\n .evidenceList{grid-template-columns:repeat(2,minmax(0,1fr))}\n .evidenceList .indexCard{padding:6px 12px;flex-direction:row;align-items:center;justify-content:flex-start;gap:8px}\n .indexCard small{display:none}\n .indexCard[aria-pressed=true]:after{inset:0 0 auto auto;width:17px;height:17px;font-size:10px}\n .ledger span,.fileScores>div{padding:5px;font-size:10px}\n #joint{gap:3px;padding:4px}#joint b{font-size:11px}\n .tornWrap{display:block}\n #tornPrint{width:min(71cqw,52cqh,299px);margin:auto}\n .printMeta{margin-top:12px}\n #panel .printMeta p{margin:6px 0}\n .fileScores,.ledger,.evidenceList{gap:5px}\n .caseResult .scoreGrid{gap:8px}\n .statTime{font-size:12px}\n .telegraph span{font-size:10px}\n #panel .actions{flex-wrap:wrap}\n}\n@media(max-height:550px){\n #tornPrint{width:min(54cqh,40cqw)}\n .tornWrap{display:flex}\n .printMeta{width:45%}\n}\n\n:host{display:contents}.screening{position:absolute;inset:0;pointer-events:auto}.brand button{padding:8px}.brand button i{display:grid;place-items:center}.brand button i svg{width:20px;height:20px}.screening #playHud{z-index:9}.screening #lobby{z-index:8}.screening #dock{max-height:80cqh;overflow-y:auto}.screening [hidden]{display:none!important}</style><div id=\"presentation\" class=\"screening\">\n<main id=\"world\" hidden>\n  <canvas id=\"stage\" tabindex=\"-1\" aria-label=\"三维场景\"></canvas>\n  <div id=\"haze\"></div><div id=\"shutter\"></div><div id=\"flash\"></div>\n  <div id=\"playHud\">\n    <div id=\"mission\"><small id=\"part\"></small><strong id=\"goal\"></strong><span id=\"clue\"></span></div>\n    <div id=\"toptools\" class=\"glass tools\">\n      <button data-do=\"torch\" id=\"torch\" class=\"houseOnly\" title=\"切换随身照明  F\"><i data-i=\"torch\"></i><span>手电</span></button>\n      <button data-do=\"board\" class=\"houseOnly\" id=\"openFiles\" title=\"调查案卷  Q\"><i data-i=\"files\"></i><span id=\"clueTotal\"></span></button>\n      <button data-do=\"journal\" class=\"houseOnly\" title=\"信件与线索  J\"><i data-i=\"book\"></i><span id=\"collection\">0 / 6</span></button>\n      <button data-do=\"seat\" class=\"rideOnly\" title=\"切换座位  C\"><i data-i=\"seat\"></i><span id=\"rowNow\"></span></button>\n      <button id=\"moreTools\" data-do=\"moreTools\" aria-haspopup=\"true\" aria-expanded=\"false\" title=\"影片与工具\"><i data-i=\"more\"></i></button>\n      <button data-do=\"help\" title=\"操作提示  ?\" aria-label=\"操作提示\"><i data-i=\"help\"></i></button>\n      <button data-do=\"pause\" title=\"暂停与返回  P\"><i data-i=\"pause\"></i></button>\n    </div>\n    <div id=\"survey\" hidden>\n     <div id=\"sanStrip\" hidden><i data-i=\"heart\"></i><b>SAN</b><strong id=\"sanValue\">100</strong><div></div><span id=\"sanDelta\"></span><i data-i=\"eye\"></i><b id=\"rollCount\">0 / 9</b></div>\n     <div id=\"gazeDot\" hidden aria-hidden=\"true\">\n       <svg viewBox=\"0 0 52 52\"><circle cx=\"26\" cy=\"26\" r=\"20\"/><circle cx=\"26\" cy=\"26\" r=\"20\" id=\"gazeArc\" pathLength=\"100\" stroke-dasharray=\"0 100\"/><path d=\"M26 1v7M26 44v7M1 26h7M44 26h7\"/></svg>\n       <div></div><i></i>\n     </div>\n     <aside id=\"gazeInfo\" hidden aria-live=\"polite\">\n       <i data-i=\"eye\"></i><span><small id=\"gazeIndex\"></small><strong id=\"gazePart\"></strong><b id=\"gazeTime\"></b></span><em id=\"gazeRemain\"></em>\n     </aside>\n     <div id=\"splitTime\" hidden>\n       <canvas id=\"lifeline\" aria-hidden=\"true\"></canvas>\n       <div class=\"splitPrompt\">\n        <button id=\"westButton\" aria-label=\"选择左线\"><i data-i=\"left\"></i><span><small>向左滑动</small><strong id=\"routeWest\"></strong></span></button>\n        <div><small id=\"junctionNo\"></small><b id=\"forkCounter\"></b></div>\n        <button id=\"eastButton\" aria-label=\"选择右线\"><span><small>向右滑动</small><strong id=\"routeEast\"></strong></span><i data-i=\"arrow\"></i></button>\n       </div>\n     </div>\n    </div>\n    <div id=\"statusStack\">\n      <div id=\"idleGuide\" hidden></div>\n      <div id=\"investigation\" hidden>\n       <div class=\"resourceLine\" id=\"powerLine\"><i data-i=\"torch\"></i><span id=\"fieldCharge\">电量 100%</span><span id=\"spareCells\"></span></div>\n       <div class=\"resourceLine\" id=\"lifeLine\"><i data-i=\"heart\"></i><span>体力</span><b id=\"breathValue\"></b><div></div><span id=\"wear\"></span><em></em><i data-i=\"timer\"></i><strong id=\"nightLeft\"></strong></div>\n      </div>\n    </div>\n    <div id=\"eventStack\">\n      <button id=\"restHint\" hidden><i data-i=\"watch\"></i><span><b id=\"restScreen\"></b><small id=\"restHow\"></small></span><em id=\"restCountdown\"></em><span id=\"restArc\"></span></button>\n    </div>\n    <div id=\"reticle\"></div>\n    <button id=\"prompt\" data-do=\"act\" hidden><span id=\"verb\"></span></button>\n    <div id=\"cue\" hidden></div><div id=\"transcript\" hidden></div>\n    <div id=\"rideMeters\" class=\"rideOnly\"><span id=\"depth\"></span><span id=\"speed\"></span><div><b></b></div></div>\n    <div id=\"joystick\" class=\"houseOnly\"><div></div></div>\n    <div id=\"dock\" class=\"tools glass\" hidden>\n     <button data-do=\"advance\" id=\"nextRoomGroup\" title=\"片单下一组\"><i data-i=\"arrow\"></i><span>下一组</span></button>\n      <button data-do=\"movies\" title=\"管理各个视频位  M\"><i data-i=\"film\"></i><span>选片</span></button>\n      <button data-do=\"prefs\" title=\"声音、画面与操作\"><i data-i=\"sliders\"></i><span>设置</span></button>\n      \n      <button data-do=\"hint\" class=\"houseOnly\" title=\"指引下一个目标  H\"><i data-i=\"compass\"></i><span>指路</span></button>\n      \n      <button data-do=\"motion\" class=\"rideOnly\" title=\"停靠或继续  空格\"><i data-i=\"pause\"></i><span>悬停</span></button>\n      <button data-do=\"pov\" class=\"rideOnly\" title=\"切换视角  V\"><i data-i=\"eye\"></i><span id=\"povNow\">坐席</span></button>\n      <em></em>\n      <button data-do=\"watch\" title=\"专注观看  T\"><i data-i=\"watch\"></i><span>观影</span></button>\n      <button data-do=\"mute\" title=\"场景音效静音  B\"><i data-i=\"sound\"></i></button>\n      <button data-do=\"full\" title=\"全屏  G\"><i data-i=\"full\"></i></button>\n      \n    </div>\n    <button id=\"bigAction\" class=\"houseOnly glass\" data-do=\"act\" title=\"调查或操作\"><i data-i=\"hand\"></i></button>\n  </div>\n</main>\n<section id=\"lobby\">\n  <div id=\"hallArt\" class=\"art\"></div><div id=\"rideArt\" class=\"art\"></div>\n  <div id=\"veil\"></div>\n  <header><div class=\"brand\"><button data-do=\"exitRoom\" title=\"返回选场\" aria-label=\"返回选场\"><i data-i=\"left\"></i></button><div>光影箱庭<small>LUMIGARDEN</small></div></div><span class=\"division\">沉浸式观影</span>\n    <div class=\"tools\"><button data-do=\"movies\" title=\"选择本地影片\"><i data-i=\"film\"></i><span>选择影片</span></button><button data-do=\"prefs\" title=\"体验设置\"><i data-i=\"sliders\"></i></button><button data-do=\"full\" title=\"全屏\"><i data-i=\"full\"></i></button></div>\n  </header>\n  <div class=\"pitch\">\n    <div class=\"kicker\"><i></i>午夜双映　v1.0 <b></b><span id=\"actNo\">01 / 02</span></div>\n    <h1 id=\"filmTitle\">回信公馆</h1>\n    <div id=\"genre\"></div>\n    <p id=\"synopsis\"></p>\n    <div class=\"actions\">\n      <button class=\"primary\" data-do=\"start\"><i data-i=\"play\"></i><span id=\"startLab\">踏入公馆</span></button>\n      <button data-do=\"again\" class=\"outline\" hidden>重新开始</button>\n      <button data-do=\"help\" class=\"outline\"><i data-i=\"pad\"></i>玩法</button>\n    </div>\n  </div>\n  <footer><i data-i=\"alert\"></i><span>含突然惊吓、短暂亮光与俯冲镜头</span><button data-do=\"prefs\">调低强度</button><span class=\"credit\">LUMIGARDEN　/　午夜放映室</span></footer>\n</section>\n<section role=\"dialog\" aria-modal=\"true\" id=\"shade\" hidden><div id=\"panel\"></div><span id=\"budget\" hidden></span></section>\n<section id=\"focus\" hidden><div id=\"cinema\"></div>\n  <div class=\"cinTop\"><span id=\"watching\"></span><button data-do=\"backWatch\"><i data-i=\"exit\"></i>返回场景</button></div>\n  <div id=\"restWatch\" hidden><span id=\"restFocusText\"></span><div id=\"restFocusBar\"></div></div>\n  <div id=\"watchNav\"><button data-do=\"cinPlay\" title=\"播放或暂停\" id=\"cinPlay\"><i data-i=\"pause\"></i></button><input id=\"cinSeek\" type=\"range\" min=\"0\" max=\"1000\" value=\"0\" aria-label=\"影片进度\"><button data-do=\"cinAudio\" title=\"影片声音\" id=\"cinAudio\"><i data-i=\"sound\"></i></button><input id=\"cinVolume\" type=\"range\" min=\"0\" max=\"100\" value=\"65\" aria-label=\"影片音量\"><button data-do=\"prev\"><i data-i=\"left\"></i>上一屏</button><button data-do=\"swap\"><i data-i=\"film\"></i>更换影片</button><button data-do=\"next\">下一屏<i data-i=\"arrow\"></i></button></div>\n</section>\n<section id=\"busy\" hidden><div><i></i><strong id=\"busyName\"></strong><span id=\"busyLine\">正在布置放映空间</span></div></section>\n<div id=\"toast\" aria-live=\"polite\" hidden></div>\n<input id=\"local\" type=\"file\" multiple accept=\"video/*,.mp4,.webm,.ogv,.m4v,.mov\" hidden>\n</div>";
