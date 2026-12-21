'use strict';

// The canvas is the size of the photograph. Simulate in a 900px-high space
// so the same scene has the same apparent wind and snowfall at any resolution.
window.createWeather = function createWeather(canvas, {glass, ground, sill, type='snow', intensity=1} = {}) {
  const doc = canvas.ownerDocument, win = doc.defaultView;
  const ctx = canvas.getContext('2d', {alpha:true});
  const {sin,cos,min,max,random} = Math;
  const unit = canvas.height / 900 || 1, W = canvas.width / unit, H = 900;
  const [gx,gy,gw,gh] = (glass || [0,0,0,0]).map(v => v / unit);
  const rand = (a,b) => a + (b-a) * random();
  const phase = () => random() * Math.PI * 2;
  const clamp = n => min(1,max(0,n));
  const mix = (a,b,f) => a + (b-a) * f;
  const inGlass = (x,y) => x>gx && x<gx+gw && y>gy && y<gy+gh;
  let time = 0;

  // Rasterise soft edges and specular highlights once. Painting a frame only
  // needs small texture copies, without per-particle gradients or blur filters.
  function sprite(paint) {
    const img = doc.createElement('canvas');
    img.width = img.height = 48;
    const g = img.getContext('2d');
    g.translate(24,24);
    paint(g);
    return img;
  }
  function glow(g,x,y,r,core,rim) {
    const fill = g.createRadialGradient(x,y,0,x,y,r);
    fill.addColorStop(0,core);
    fill.addColorStop(.56,rim);
    fill.addColorStop(1,'rgba(210,237,255,0)');
    g.fillStyle = fill;
    g.fillRect(x-r,y-r,2*r,2*r);
  }
  const dust = sprite(g=>glow(g,0,0,24,'#fff','#daebfbd0'));
  const haze = sprite(g=>glow(g,0,0,24,'#f5fcfff5','#d0e5f175'));
  const flakes = Array.from({length:5},()=>sprite(g=>{
    glow(g,0,0,19,'#fff','#daedfdad');
    for(let i=0;i<9;i++) {
      const a = phase(), d = rand(3,13);
      glow(g,cos(a)*d,sin(a)*d*.68,rand(5,11),'#fff','#e6f4ffca');
    }
  }));
  const tuft = sprite(g=>{
    const fill = g.createLinearGradient(0,-15,0,15);
    fill.addColorStop(0,'#ffffff');
    fill.addColorStop(.52,'#e4f3ff');
    fill.addColorStop(.84,'#aecae0c0');
    fill.addColorStop(1,'#8ca3c000');
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(-24,12);
    g.quadraticCurveTo(-19,-8,-11,-6);
    g.bezierCurveTo(-8,-20,5,-20,10,-7);
    g.quadraticCurveTo(19,-8,24,14);
    g.lineTo(-24,14);
    g.fill();
  });
  const bead = sprite(g=>{
    const fill = g.createRadialGradient(2,12,1,0,0,20);
    fill.addColorStop(0,'#ebfbffb8');
    fill.addColorStop(.42,'#d5eafa24');
    fill.addColorStop(.83,'#1323328a');
    fill.addColorStop(1,'#bcdce58c');
    g.fillStyle = fill;
    g.beginPath();
    g.arc(0,0,20,0,Math.PI*2);
    g.fill();
    glow(g,-7,-10,8,'#fff','#ffffffd9');
    glow(g,6,13,5,'#fff','#e8f9ffd8');
  });
  function image(img,x,y,w,h,alpha) {
    ctx.globalAlpha=alpha;
    ctx.drawImage(img,x-w/2,y-h/2,w,h);
  }

  // A shallow height field follows each supplied polyline. Flakes compact
  // into nearby cells rather than building an ever-growing list of sprites.
  const puffs = [], drops = [];
  function ridge(points,cap) {
    if(!points || points.length<2)return null;
    const path = points.map(([x,y])=>[x/unit,y/unit]).sort((a,b)=>a[0]-b[0]);
    const left=path[0][0], right=path.at(-1)[0];
    if(right<=left)return null;
    const n=Math.ceil((right-left)/5), dx=(right-left)/n;
    const heights=new Float32Array(n+1), base=new Float32Array(n+1);
    for(let i=0,j=1;i<=n;i++) {
      const x = left+i*dx;
      while(j<path.length-1 && x>path[j][0])j++;
      const [x0,y0]=path[j-1], [x1,y1]=path[j];
      base[i]=mix(y0,y1,(x-x0)/(x1-x0||1));
      if(random()<.16)heights[i]=rand(.55,1.9);
    }
    function level(x) {
      if(x<left || x>right)return Infinity;
      const t=(x-left)/dx, i=min(n-1,Math.floor(t));
      return mix(base[i]-heights[i],base[i+1]-heights[i+1],t-i);
    }
    function land(x,amount) {
      const cell=Math.round((x-left)/dx), y=level(x);
      if(!Number.isFinite(y))return;
      for(let i=max(0,cell-1);i<=min(n,cell+1);i++)
        heights[i]=min(cap,heights[i]+amount*(i===cell?1:.28));
      if(amount>.7 && puffs.length<22)puffs.push({x,y,age:0,r:amount,drift:rand(-2,2)});
    }
    function paint(dt) {
      const settle=Math.exp(-dt/85);
      for(let i=0;i<=n;i++) {
        const height=heights[i]*=settle;
        if(height<.14)continue;
        image(tuft,left+i*dx,base[i]-height*.42,dx*1.6+height,1+height*1.8,min(.74,height*.55));
      }
    }
    return {level,land,paint};
  }
  const street=ridge(ground,4.8), ledge=ridge(sill,4);
  function impacts(dt) {
    street?.paint(dt);
    ledge?.paint(dt);
    for(let i=puffs.length-1;i>=0;i--) {
      const p=puffs[i], f=(p.age+=dt)/.48;
      if(f>=1){puffs.splice(i,1);continue;}
      const drift=p.drift*f, height=4*f*(1-f)*p.r;
      image(haze,p.x+drift,p.y-height,5+8*f,3+4*f,.52*(1-f));
      image(dust,p.x+drift-5*f,p.y-1.7*height,2,2,.7*(1-f));
      image(dust,p.x+drift+4*f,p.y-1.3*height,1.6,1.6,.8*(1-f));
    }
  }

  function stick(x,y,diameter,age=0) {
    drops.push({x,y,origin:y,d:diameter,age,hold:rand(2,7),life:rand(12,21),
      speed:rand(4,12),phase:phase(),vx:rand(-.5,.5)});
  }
  if(gw>0 && gh>0) {
    for(let i=0;i<5;i++)
      stick(gx+gw*rand(.04,.96),gy+gh*rand(.07,.83),rand(2.5,5.4),rand(0,9));
  }
  function glassDrops(dt) {
    if(!drops.length)return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(gx,gy,gw,gh);
    ctx.clip();
    for(let i=drops.length-1;i>=0;i--) {
      const b=drops[i], t=(b.age+=dt)-b.hold;
      const melt=clamp((t+1)*.37), fade=clamp((b.life-b.age)/3);
      if(t>0) {
        const run=clamp(t*.66)*(.64+.36*sin(t*1.9+b.phase));
        b.y+=dt*b.speed*run;
        b.x+=dt*(b.vx+.75*sin(t*2.4+b.phase))*run;
      }
      if(b.y>=gy+gh || b.age>=b.life || b.y>=(ledge?.level(b.x)??Infinity)) {
        if(b.age<b.life && ledge && Math.abs(ledge.level(b.x)-b.y)<4)ledge.land(b.x,.45);
        drops.splice(i,1);
        continue;
      }
      const d=b.d;
      const tail=min(15,b.y-b.origin);
      if(tail>1) {
        image(haze,b.x,b.y-tail/2,d*.56,tail,.18*fade);
        image(bead,b.x+.3,b.y-tail,d*.42,d*.55,.42*fade);
      }
      image(bead,b.x,b.y,d,d*(1+.28*melt),(.58+.16*sin(time*1.5+b.phase))*fade);
      if(melt<1)image(flakes[i%flakes.length],b.x,b.y-d*.22,1.55*d,1.25*d,.85*(1-melt));
    }
    ctx.restore();
  }

  const layers = [
    // Density per 1600px of width, diameter, fall speed, opacity.
    [285,1.55,3.3,23,43,.27,.61],
    [145,3.5,7.4,43,79,.49,.89],
    [35,8,16,82,156,.17,.48]
  ];
  const snow=[];
  function spawn(p,seed=false) {
    const [ ,d0,d1,v0,v1,a0,a1]=layers[p.layer];
    p.x=rand(-12,W+12);
    p.d=rand(d0,d1);
    p.speed=rand(v0,v1);
    p.alpha=rand(a0,a1);
    p.a=phase();p.wave=phase();
    p.spin=rand(-1.4,1.4);
    p.flutter=rand(.75,1.85);
    p.vx=rand(-4,12);
    p.img=p.layer===0?dust:p.layer===2?haze:flakes[Math.floor(random()*flakes.length)];
    p.atSill=!!ledge && p.layer!==2 && random()<.43;
    p.atGround=!!street && (p.layer!==2 || random()<.3);
    const bottom=seed?min(H,p.atGround?street.level(p.x):H,p.atSill?ledge.level(p.x):H):0;
    p.y=seed?rand(-8,bottom):-p.d;
    return p;
  }
  layers.forEach(([count],layer)=>{
    const total=Math.round(count*min(1.6,W/1600)*intensity);
    for(let i=0;i<total;i++)snow.push(spawn({layer},true));
  });

  function render(dt) {
    time+=dt;
    ctx.setTransform(unit,0,0,unit,0,0);
    ctx.clearRect(0,0,W,H);
    impacts(dt);
    glassDrops(dt);
    const wind=8+13*sin(time*.31)+6*sin(time*.79+1.3);
    for(const p of snow) {
      if(type==='rain'){
        const speed=p.speed*9;
        p.y+=dt*speed;p.x+=dt*speed*.105;
        if(p.y>H+28||p.x>W+30){spawn(p);continue;}
        const length=speed*.027;
        ctx.globalAlpha=p.alpha*.57;ctx.strokeStyle='#d3eaff';ctx.lineWidth=.7+p.layer*.25;
        ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-length*.105,p.y-length);ctx.stroke();
        continue;
      }
      const lastY=p.y;
      p.wave+=p.flutter*dt;
      p.a+=p.spin*dt;
      const eddy=6*sin(p.y*.013-p.x*.003+time*.74)+9*sin(p.wave);
      p.vx+=((wind+eddy)*p.speed/54-p.vx)*min(1,dt*2.5);
      p.x+=dt*p.vx;
      p.y+=dt*p.speed*(.94+.1*cos(p.wave)+.04*sin(p.a));
      if(p.x>W+16)p.x=-16;
      if(p.x< -16)p.x=W+16;
      const surface=(p.atSill && lastY<=ledge.level(p.x) && p.y>=ledge.level(p.x))?ledge:
        p.atGround && p.y>=street.level(p.x)?street:null;
      if(surface) {
        surface.land(p.x,min(1.9,p.d*.19));
        spawn(p);continue;
      }
      if(p.y>H+p.d){spawn(p);continue;}
      const glassHit=inGlass(p.x,p.y);
      if(glassHit && p.layer===1 && drops.length<8 && random()<dt*.008) {
        stick(p.x,p.y,p.d*.87);
        spawn(p);continue;
      }
      const alpha=p.alpha*(.89+.11*cos(p.a*2))*(glassHit?.78:1);
      if(p.layer===1) {
        const c=cos(p.a)*unit,s=sin(p.a)*unit;
        ctx.setTransform(c,s,-s,c,p.x*unit,p.y*unit);
        image(p.img,0,0,p.d,p.d*(.8+.16*sin(p.wave)),alpha);
      } else {
        if(p.layer===2)ctx.setTransform(unit,0,0,unit,0,0);
        image(p.img,p.x,p.y,p.d,p.d*1.08,alpha);
      }
    }
    ctx.setTransform(1,0,0,1,0,0);
    ctx.globalAlpha=1;
  }

  let raf=0, last, paused=false, destroyed=false;
  function animate(now) {
    if(last===undefined)last=now;
    const elapsed=now-last;
    if(elapsed>=1000/30-1) {
      last=now;
      render(min(.075,elapsed/1000));
    }
    raf=win.requestAnimationFrame(animate);
  }
  function sync() {
    if(destroyed)return;
    if(paused || doc.hidden) {
      win.cancelAnimationFrame(raf);
      raf=0;last=undefined;
    } else if(!raf)raf=win.requestAnimationFrame(animate);
  }
  doc.addEventListener('visibilitychange',sync);
  render(0);
  sync();
  return {
    pause(value) { paused=!!value;sync(); },
    destroy() {
      if(destroyed)return;
      destroyed=true;
      doc.removeEventListener('visibilitychange',sync);
      win.cancelAnimationFrame(raf);
      ctx.clearRect(0,0,canvas.width,canvas.height);
      snow.length=drops.length=puffs.length=0;
    }
  };
};
