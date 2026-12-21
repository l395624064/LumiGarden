'use strict';

// The wall owns the animation clock. Bake long trails and luminous glyphs
// once so the running cost is a few texture copies per visible column.
window.createWallRain = function createWallRain(canvas) {
  const doc=canvas.ownerDocument,win=doc.defaultView;
  const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
  const ctx=canvas.getContext('2d',{alpha:true});
  const atlas=doc.createElement('canvas');
  const pitch=24,strip=40,rows=32,variants=28;
  const glyphs='01234567890110100110ABCDEFHIKLMNRTVXZ=+/*<>:アイウエオカキクケコサシスセソタチツテトナニネノハヒフヘホマミムメモヤユヨラリルレロワン';
  const random=n=>Math.floor(Math.random()*n);
  atlas.width=strip*variants;
  atlas.height=pitch*(rows+1);
  const ink=atlas.getContext('2d');
  if(!ctx||!ink)return {draw(){},destroy(){}};
  ink.textAlign='center';
  ink.textBaseline='middle';
  ink.font='bold 20px Consolas, "Yu Gothic UI", "Microsoft YaHei UI", monospace';
  for(let i=0;i<variants;i++){
    const x=i*strip+strip/2;
    const y=rows*pitch;
    const glow=ink.createRadialGradient(x,y,0,x,y,strip/2);
    glow.addColorStop(0,'#4bffaf80');
    glow.addColorStop(1,'#04f68a00');
    ink.fillStyle=glow;
    ink.fillRect(x-strip/2,y-strip/2,strip,strip);
    for(let j=0;j<rows;j++){
      if(j>3 && Math.random()<.09)continue;
      ink.fillStyle=j===0?'#defff0':j===1?'#74ffbb':j<5?'#24ff96':'#08dc72';
      ink.globalAlpha=j<2?1:(1-j/rows)**1.35*(.46+.54*Math.random());
      ink.fillText(glyphs[random(glyphs.length)],x,y-j*pitch);
    }
    ink.globalAlpha=1;
  }

  // A populated initial phase gives an immediate field of code, even before
  // the first screenshot arrives. Keep phases stable across window resizes.
  const lanes=Array.from({length:128},(_,i)=>{
    const depth=Math.random();
    return {phase:(i*.618034+Math.random()*.26)%1,seed:random(variants),
      size:.77+depth*.34,alpha:.22+depth**2*.63,
      length:rows+5+random(24),pace:3+depth*4+Math.random()*2};
  });
  let last=-Infinity,w=0,h=0,dpr=0,closed=false;
  function draw(now,width,height,rate=1){
    if(closed||width<1||height<1)return;
    const ratio=Math.min(win.devicePixelRatio||1,1.5,Math.sqrt(1920000/(width*height)));
    const resize=width!==w||height!==h||ratio!==dpr;
    const elapsed=now-last;
    const still=reduced.matches||rate<=0;
    if(!resize&&(still||elapsed<1000/24-1))return;
    if(resize){
      w=width;h=height;dpr=ratio;
      canvas.width=Math.ceil(w*dpr);
      canvas.height=Math.ceil(h*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);
    }
    const dt=still||!Number.isFinite(last)?0:Math.min(100,elapsed)*rate/1000;
    last=now;
    ctx.clearRect(0,0,w,h);
    const gap=Math.max(15,w/lanes.length,h/78);
    for(let i=0;i*gap<w;i++){
      const lane=lanes[i],unit=gap*lane.size;
      lane.phase+=dt*lane.pace/lane.length;
      const cycle=Math.floor(lane.phase);
      const head=(lane.phase-cycle)*lane.length;
      const x=(i+.5)*gap,sw=strip*unit/pitch;
      ctx.globalAlpha=lane.alpha;
      for(let n=0;head+n*lane.length<h/unit+rows+1;n++){
        const y=(head+n*lane.length)*unit;
        const source=(lane.seed+(cycle-n+variants)*11)%variants;
        // The leading symbol changes as a near stream advances. Reuse a
        // different strip's tip instead of rasterising fresh type every tick.
        const liveTip=lane.alpha>.4&&y>-unit&&y<h+unit;
        const body=liveTip?rows-.5:rows+1;
        ctx.drawImage(atlas,source*strip,0,strip,body*pitch,
          x-sw/2,y-rows*unit,sw,body*unit);
        if(liveTip){
          const tip=(source+Math.floor(lane.phase*lane.length*.75))%variants;
          ctx.drawImage(atlas,tip*strip,body*pitch,strip,pitch*1.5,
            x-sw/2,y-unit/2,sw,unit*1.5);
        }
      }
    }
    ctx.globalAlpha=1;
  }
  function destroy(){
    closed=true;
    canvas.width=canvas.height=atlas.width=atlas.height=0;
  }
  return {draw,destroy};
};
