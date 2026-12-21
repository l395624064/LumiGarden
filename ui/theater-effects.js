'use strict';

// One transparent, non-interactive surface behind all players. Each scene
// paints its stationary details once and returns a much cheaper frame painter.
function createTheaterEffects(canvas){
  const doc=canvas.ownerDocument,win=doc.defaultView;
  const motion=win.matchMedia('(prefers-reduced-motion: no-preference)');
  const {sin,cos,PI}=Math;
  function surface(w,h){
    const image=doc.createElement('canvas');
    image.width=w;image.height=h;
    return image;
  }
  function stops(gradient,colors){
    for(const [position,color] of colors)gradient.addColorStop(position,color);
    return gradient;
  }
  function glow(c,x,y,w,h,color,angle=0){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(w,h);
    c.fillStyle=stops(c.createRadialGradient(0,0,0,0,0,1),[[0,color],[1,color.slice(0,7)+'00']]);
    c.fillRect(-1,-1,2,2);c.restore();
  }
  function bead(){
    const img=surface(48,48),c=img.getContext('2d');
    // A small convex lens: reflected sky above, a soft caustic below.
    c.translate(24,24);
    c.beginPath();c.arc(0,0,20,0,PI*2);
    c.fillStyle=stops(c.createLinearGradient(0,-20,0,20),[
      [0,'#b5d3e689'],[.18,'#10223585'],[.58,'#0a1a2a49'],[.87,'#a1c3d89b'],[1,'#dae9ecc9']]);
    c.fill();c.clip();
    glow(c,-7,-12,8,5,'#edf6fdea',-.47);
    glow(c,4,14,15,6,'#f3ffffc9',-.16);
    return img;
  }
  function mist(s,w,h,rnd){
    glow(s,.23*w,15,w*.69,h*.84,'#8aa9bf36');
    glow(s,.75*w,h*.8,w*.46,h*.66,'#7da5a928');
    for(let j=0;j<24;j++){
      const r=18+rnd()*68;
      glow(s,rnd()*w,(.43+rnd()*.38)*h,r,r*1.25,j%4?'#afdced24':'#ffd1a92e');
    }
    const drop=bead();
    for(let i=0;i<w*.82;i++){
      const size=1.8+rnd()**4*7.5;
      s.globalAlpha=.22+rnd()*.54;
      s.drawImage(drop,rnd()*w,rnd()*h,size,size*(.87+rnd()*.26));
    }
    s.globalAlpha=1;
    // The trail is fixed to the glass. Reveal only a short, fading wet track
    // above each bead, so the track never slides down along with the bead.
    const lanes=Math.min(16,Math.ceil(w/154));
    const drops=Array.from({length:lanes},(_,i)=>({
      i,lane:rnd(),phase:rnd(),size:8+rnd()*5,period:47+rnd()*32,
      stops:6+Math.floor(rnd()*6),
      path:Array.from({length:Math.ceil(h/32)+5},()=>rnd()*3-1.5)
    }));
    return (c,t)=>{
      for(const d of drops){
        const p=d.phase+t/d.period,cycle=Math.floor(p),u=p-cycle;
        const x=(d.i+.1+.8*((d.lane+cycle*.618)%1))*w/lanes;
        const a=d.stops*2*PI,slip=(1-cos(a*u))*.5;
        const y=(u-.97*sin(a*u)/a)*(h+80)-16;
        if(y<-10||y>h+46)continue;
        const index=Math.floor(y/32),f=y/32-index;
        const cx=x+d.path[index+2]*(1-f)+d.path[index+3]*f;
        const length=8+slip*32;
        c.beginPath();c.moveTo(cx,y);
        for(let j=index;j>=-2;j--){
          c.lineTo(x+d.path[j+2],j*32);
          if(j*32<=y-length)break;
        }
        c.lineWidth=d.size*.32;
        c.strokeStyle=stops(c.createLinearGradient(0,y-length,0,y),[[0,'#0c223400'],[1,'#0c22344b']]);
        c.stroke();
        c.lineWidth=1;
        c.strokeStyle=stops(c.createLinearGradient(0,y-length,0,y),[[0,'#bcd8e700'],[1,'#bcd8e72e']]);
        c.stroke();
        const height=d.size*(1.01+slip*.29);
        c.drawImage(drop,cx-d.size*.5,y-height*.5,d.size,height);
      }
    };
  }

  function lightDisc(color,soft){
    const img=surface(96,96),c=img.getContext('2d');
    const edge=soft?[[0,color+'f5'],[.36,color+'cd'],[.56,color+'a8'],[.71,color+'36']]:
      [[0,'#e9f1f6e8'],[.20,color+'bb'],[.41,color+'51']];
    c.fillStyle=stops(c.createRadialGradient(48,48,0,48,48,48),[...edge,[1,color+'00']]);
    c.fillRect(0,0,96,96);
    return img;
  }
  function bokeh(s,w,h,rnd){
    s.fillStyle='#0e1528';s.fillRect(0,0,w,h);
    glow(s,w*.47,h*.62,w*.87,h*.88,'#283e65d4');
    glow(s,w*.03,h*.83,w*.62,h*.61,'#5b9cc064',-.36);
    glow(s,w*.87,h*.19,w*.73,h*.53,'#4d77ad85',-.46);
    for(let j=0;j<22;j++){
      const x=rnd()*w;
      glow(s,x,h*.52+.23*h*sin(x/w*5),w*(.23+rnd()*.56),12+rnd()*80,
        j%4?'#85b7d311':'#9f98d619',-.49+rnd()*.24);
    }
    const sprites=['#e7c590','#eee5d1','#aed0db'].flatMap(color=>[lightDisc(color,false),lightDisc(color,true)]);
    const lights=[];
    for(let i=0;i<w/4.6;i++){
      const soft=i%6===0,r=soft?7+rnd()**2*43:3+rnd()**3*15;
      const color=i%7===0?2:Math.floor(i/2)%2;
      const p={disc:sprites[color*2+Number(soft)],r,phase:rnd()*2*PI,x:rnd()*(w+128),y:rnd()*(h+128),
        pace:1.3+r*.061+rnd()*1.7,brightness:soft?.14+rnd()*.37:.34+rnd()*.39};
      // Leave distant points on the sky plate. Only foreground lights need
      // depth-dependent motion, even when the viewport spans several screens.
      if(r>10||i%5===0)lights.push(p);
      else{
        s.globalAlpha=p.brightness*.76;
        s.drawImage(p.disc,p.x-64-r,h+64-p.y-r,r*2,r*2);
      }
    }
    s.globalAlpha=1;
    return (c,t)=>{
      glow(c,w*.43,h*(.56+.12*sin(t*.042)),w*.8,90,'#94c0df20',-.34+.09*cos(t*.036));
      for(const p of lights){
        const a=p.phase+t*.095,r=p.r*(1+.08*sin(a));
        const x=(p.x+t*p.pace)%(w+128)-64;
        const y=h+64-(p.y+t*p.pace*.63)%(h+128)+14*sin(a);
        c.globalAlpha=p.brightness*(.88+.12*cos(a*1.7));
        c.drawImage(p.disc,x-r,y-r,r*2,r*2);
      }
      c.globalAlpha=1;
    };
  }

  function silk(s,w,h){
    s.fillStyle='#0f1324';s.fillRect(0,0,w,h);
    glow(s,.12*w,h*.67,w*.6,h*.8,'#3873a85f');
    glow(s,.85*w,h*.35,w*.55,h*.97,'#8865904c');
    // Soft layers at half resolution avoid high-contrast hairlines and
    // flashes where the folded ribbons meet.
    const veil=surface(Math.ceil(s.canvas.width/2),Math.ceil(s.canvas.height/2));
    const v=veil.getContext('2d');
    v.scale(veil.width/w,veil.height/h);
    v.strokeStyle=stops(v.createLinearGradient(0,0,w,0),[
      [0,'#5797bd'],[.31,'#83c6c8'],[.59,'#989cd6'],[.86,'#c799b7'],[1,'#d5af9d']]);
    return (c,t)=>{
      v.clearRect(0,0,w,h);
      for(let j=0;j<3;j++){
        const a=t*(.031+j*.005)+j*2.2,b=t*.023+j*1.9;
        const left=h*(.53+.24*cos(a)),right=h*(.49+.23*sin(b));
        const crest=h*(.51+.58*sin(a)),trough=h*(.53-.63*cos(b));
        for(let i=0;i<=14;i++){
          const f=i/14-.5;
          v.beginPath();v.moveTo(-32,left+f*185);
          v.bezierCurveTo(w*(.28+f*.19),crest-f*365,w*(.7+f*.1),trough+f*430,w+32,right-f*147);
          v.lineWidth=30;
          v.globalAlpha=.025+.055*(f+.5)**2;
          v.stroke();
          if(i===0||i===14){
            v.lineWidth=4;v.globalAlpha=.15;v.stroke();
          }
        }
      }
      c.drawImage(veil,0,0,w,h);
    };
  }

  function aurora(s,w,h,rnd){
    s.fillStyle=stops(s.createLinearGradient(0,0,0,h),[[0,'#0a1023'],[.5,'#1c324b'],[.83,'#455373'],[1,'#142032']]);
    s.fillRect(0,0,w,h);
    for(let n=0;n<w*.36;n++){
      const r=.5+rnd()**3*1.7;
      s.fillStyle=n%8?'#d9e7ed69':'#edf7fbab';
      s.fillRect(rnd()*w,rnd()*h*.85,r,r);
    }
    // Bake fine vertical striations into two translucent curtains. Sliding
    // them at different speeds gives parallax with only two blits per frame.
    const curtains=['#a29dcf','#7ec9bd'].map((color,i)=>{
      const img=surface(Math.ceil(w*.8),(h+40)/2),c=img.getContext('2d');
      c.fillStyle=stops(c.createLinearGradient(0,0,0,1),[
        [0,color+'00'],[.4,color+'17'],[.75,color+'5f'],[.87,color+'aa'],[.94,color+'6c'],[1,color+'00']]);
      for(let x=0;x<img.width;x++){
        const u=x/w*14+i*3;
        const y=h*(.52+.106*cos(u)+.043*sin(2*u+.54)+.03*sin(3*u));
        const length=365+85*sin(u*2.3)+47*cos(u*8)+50*rnd();
        c.globalAlpha=(i?.56:.41)+.07*sin(u*20)+.12*rnd();
        c.setTransform(1,0,0,length*.5,x,(y-length*.9+40)*.5);
        c.fillRect(0,0,1,1);
      }
      return img;
    });
    const ridge=surface(Math.ceil(w),h),land=ridge.getContext('2d');
    for(let i=0;i<3;i++){
      land.fillStyle=['#263c5e','#132644','#060f22'][i];
      land.beginPath();land.moveTo(0,h);
      for(let x=0;x<w+6;x+=5){
        const u=x/w*9+i*7;
        land.lineTo(x,h*(.8+i*.067)+34*sin(u)+22*cos(u*2)+8*sin(u*7)+6*rnd());
      }
      land.lineTo(w,h);land.fill();
    }
    return (c,t)=>{
      c.drawImage(curtains[0],-w*(.3-.28*cos(.013*t)),13*sin(t*.031)-40,w*1.6,h+40);
      c.drawImage(curtains[1],-w*(.3+.29*sin(.016*t)),19*cos(t*.021)-40,w*1.6,h+40);
      c.drawImage(ridge,0,0);
    };
  }

  const scenes={mist,bokeh,silk,aurora};
  function renderer(target,key,h=720){
    const c=target.getContext('2d');
    if(!c)return ()=>{};
    // Use the same scene coordinates for previews, small windows and 4K.
    const base=surface(target.width,target.height),s=base.getContext('2d');
    const k=target.height/h,w=target.width/k;
    c.setTransform(k,0,0,k,0,0);s.scale(k,k);
    let seed=1049;
    const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const paint=scenes[key](s,w,h,rnd);
    return t=>{
      if(key==='mist')c.clearRect(0,0,w,h);
      c.drawImage(base,0,0,w,h);
      paint(c,t);
    };
  }
  function previews(list){
    for(const button of list.children){
      const key=button.dataset.fx;
      if(!Object.hasOwn(scenes,key)||button.querySelector('canvas'))continue;
      const thumb=surface(192,96);
      thumb.setAttribute('aria-hidden','true');
      renderer(thumb,key,key==='mist'?320:720)(0);
      button.prepend(thumb);
    }
  }

  let key='none',paused=false,draw=null,raf=0,last=0,seconds=0;
  function tick(now){
    if(now-last>=49){
      seconds+=Math.min(100,now-last)/1000;
      last=now;
      draw(seconds);
    }
    raf=win.requestAnimationFrame(tick);
  }
  function refresh(){
    if(raf)win.cancelAnimationFrame(raf);
    raf=0;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h||key==='none'){
      draw=null;
      if(canvas.width)canvas.width=canvas.height=0;
      return;
    }
    // Quantise the backing size to avoid rebuilding textures per pixel of
    // a window drag. The element itself always fills the exact viewport.
    const ratio=Math.min(1,1320/w,800/h);
    const width=Math.max(24,Math.round(w*ratio/24)*24),height=Math.max(20,Math.round(h*ratio/20)*20);
    if(!draw||canvas.width!==width||canvas.height!==height){
      canvas.width=width;canvas.height=height;
      draw=renderer(canvas,key);
      draw(seconds);
    }
    if(paused||doc.hidden||!motion.matches)return;
    last=win.performance.now();
    raf=win.requestAnimationFrame(tick);
  }
  function sync(next,still){
    if(key===next&&paused===still)return;
    if(key!==next){draw=null;key=next;seconds=0;}
    paused=still;
    canvas.hidden=key==='none';
    refresh();
  }
  new win.ResizeObserver(refresh).observe(canvas);
  doc.addEventListener('visibilitychange',refresh);
  motion.addEventListener('change',refresh);
  return {sync,previews};
}
