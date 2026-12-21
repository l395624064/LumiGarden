import {trainService} from './train-service.js';
import {furniture} from './train-interior.js';
import {landscape} from './train-landscape.js';
import {cockpitKit} from '../cockpit/cockpit-kit.js';

// The three windows are openings in the pressure shell. Transfer the painted
// elevation to the castings from the view of the passenger at the end table.
const lens=470.5/Math.tan(55*Math.PI/360),height=1.38,originZ=2.65;
const eye=[0,height,originZ],target=[0,height,0],sides=[-1,1];
function rounded(l,t,r,b,radius){
  const ring=[];
  for(let k=0;k<4;k++){
    const x=k===0||k===3?r-radius:l+radius,y=k<2?b-radius:t+radius;
    for(let i=0;i<=10;i++){
      const a=(k+i*.1)*Math.PI/2;
      ring.push([x+radius*Math.cos(a),y+radius*Math.sin(a)]);
    }
  }
  return ring;
}
export function train(tools){
  const {T,scene,group,box,cyl,glow,batch,texture,screen,action}=tools;
  const {panel,at,skin,art}=cockpitKit(tools,{lens,height,originZ});
  const cabin=group(scene),shell=group(cabin),outside=landscape(tools);
  const daylight=new T.DirectionalLight(0xfff2cd,2.05);
  daylight.position.set(-4,5,-2);
  scene.add(new T.HemisphereLight(0xfffaff,0xffe5ce,1.9),daylight);
  const paint=color=>new T.MeshBasicMaterial({color,side:T.DoubleSide,fog:false});
  const navy=paint(0x082b48),rim=paint(0x104d71),steel=paint(0x5c7e99);
  const ivory=paint(0xffefd0),cream=paint(0xefe2cb),shade=paint(0xcfc7b8);
  const green=paint(0x0c818e),mint=paint(0x86c4a9),light=paint(0x59c5aa),gold=paint(0xf3c645);
  const rectangle=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
  function pane(ring,depth,mat=skin,holes=[],thickness=0){
    const place=points=>points.map(([u,v])=>[u,v,typeof depth==='function'?depth(u,v):depth]);
    return panel(cabin,place(ring),mat,thickness,holes.map(place));
  }
  // Glazing and rubber gasket with a genuinely open centre.
  const rear=rounded(253,221,1419,724,75);
  pane(rectangle(212,203,1248,546),2.65,skin,[rear]);
  pane(rounded(237,208,1435,740,92),2.615,skin,[rear],.017);
  const glint=new T.MeshBasicMaterial({color:0xfffbd5,transparent:true,depthWrite:false,opacity:.085,side:T.DoubleSide});
  pane([[286,601],[500,222],[538,222],[302,648]],2.68,glint);
  pane([[312,709],[583,222],[596,222],[321,709]],2.68,glint);
  // The roof cassette overlaps the window bead. Each of the three machined
  // apertures masks a real video surface, including its letterbox backing.
  const screens=[[642,27,1030,175,10],[331,68,595,175,7],[1077,68,1341,175,7]];
  const cuts=screens.map(a=>rounded(...a));
  const cap=[[217,199],[217,123],[220,105],[230,81],[245,65],[266,53],[285,48],
    [440,29],[645,11],[836,4],[1027,11],[1232,29],[1387,48],[1406,53],[1427,65],
    [1442,81],[1452,105],[1455,123],[1455,199],[1450,208],[1442,211],[230,211],[222,208]];
  pane(cap,2.504,skin,cuts,.064);
  screens.forEach(([l,t,r,b,radius],i)=>{
    pane(rounded(l-10,t-10,r+10,b+10,radius+9),2.488,skin,[cuts[i]],.019);
    const d=2.515;
    screen(cabin,i,(r-l+4)*d/lens,(b-t+4)*d/lens,...at((l+r)/2,(t+b)/2,d).toArray());
  });
  // Aft bulkhead, lined roof, parquet and enamel waist rail.
  const wall=1.826;
  const tile=(m,x,v,w,h,z)=>box(shell,m,w,h,.025,x,height+(470.5-v)*originZ/lens,z);
  tile(mint,0,101,3.66,.63,-.013);
  tile(green,0,817,3.66,.43,-.014);
  tile(navy,0,749,3.66,.01,.003);
  tile(gold,0,762,3.66,.018,.003);
  tile(rim,0,878,3.66,.065,.004);
  tile(navy,0,889,3.66,.009,.021);
  tile(steel,0,920,3.67,.17,-.008);
  for(const x of [255,353,1178,1243]){
    const w=x===1243?12:60;
    pane([[x,865],[x+69,770],[x+69+w,770],[x+w,865]],2.62,light);
  }
  box(shell,mint,3.69,.05,6.45,0,2.758,3.1);
  for(let i=-16;i<=16;i++)box(shell,navy,.007,.009,6.36,i*.113,2.73,3.12);
  box(shell,green,3.76,2.82,.07,0,1.36,6.22);
  box(shell,paint(0xafbad7),3.78,.04,6.36,0,-.02,3.14);
  for(let i=-4;i<=4;i++)box(shell,steel,.006,.001,6.35,i*.406,0,3.14);
  // The sun stripes carry over from the painted bulkhead onto the floor.
  const floorShade=paint(0x738ab6);
  for(const strip of [[-.34,.23],[-.64,.052],[1.18,.14]]){
    const [x,w]=strip;
    const plate=new T.Mesh(new T.PlaneGeometry(w,4.4),floorShade);
    plate.rotation.order='YXZ';plate.rotation.set(-Math.PI/2,-.56,0);
    plate.position.set(x-1.082,.003,1.73);shell.add(plate);
  }
  // Side windows are extruded in local carriage coordinates, continuing
  // past the limits of the artwork, with a rolled reveal at either end.
  const lamps=[],bulbs=skin.clone();
  bulbs.onBeforeCompile=skin.onBeforeCompile;
  const lampTint=bulbs.color.clone();
  let on=true;
  function toggleLamps(){
    on=!on;
    bulbs.color.copy(lampTint).multiplyScalar(on?1:.54);
    for(const g of lamps)g.visible=on;
    return on?'阅读灯已点亮':'阅读灯已熄灭';
  }
  for(const s of sides){
    const side=group(shell,s*wall,0,0);
    side.rotation.y=-s*Math.PI/2;
    const stripe=(m,y,h,inset=.013)=>box(side,m,6.22,h,.025,s*3.1,y,inset);
    const ring=k=>rounded(.35-k,.848-k,5.82+k,2.13+k,.164+k);
    const path=(list,C)=>new C(list.map(([x,y])=>new T.Vector2(s*x,y)));
    function frame(shape,hole,m,offset){
      const border=path(shape,T.Shape);border.holes=[path(hole,T.Path)];
      const face=new T.Mesh(new T.ShapeGeometry(border),m);
      face.position.z=offset;side.add(face);
    }
    frame(rectangle(-.025,.59,6.26,2.19),ring(.064),ivory,0);
    for(const [inset,k,inner,m] of [[.004,.089,.076,navy],[.009,.076,.054,rim],
      [.013,.054,.027,navy],[.017,.027,.018,steel],[.022,.018,0,navy]]){
      frame(ring(k),ring(inner),m,inset);
    }
    for(const [m,y,h] of [[green,.347,.662],[navy,.676,.012],[light,.651,.033],
      [gold,.596,.019],[rim,.065,.116],[navy,.127,.008],[navy,2.312,.008],
      [shade,2.445,.237],[navy,2.562,.016],[green,2.6,.058],[light,2.641,.028]]){
      stripe(m,y,h,m===green?.005:.025);
    }
    for(const [x,y,w,h,m] of [[1.692,2.655,.32,.166,cream],[1.548,2.604,.017,.036,navy],
      [1.61,2.58,.118,.017,ivory],[1.484,2.707,.113,.056,green],[1.45,2.677,.034,.012,light]]){
      box(shell,m,w,h,6.25,s*x,y,3.11);
    }
    box(shell,navy,.01,2.75,.012,s*1.817,1.375,.007);
    const reflect=list=>list.map(([u,v])=>[s<0?u:1672-u,v]);
    const faceDepth=u=>lens*(wall-.064)/Math.abs(836-u);
    pane(reflect([[154,94],[216,136],[216,715],[154,737]]),faceDepth);
    const lamp=pane(reflect([[160,296],[160,286],[169,272],[179,265],[180,251],[187,243],
      [197,241],[207,248],[211,264],[223,269],[232,283],[233,298],[204,304],[204,339],
      [196,346],[194,357],[181,365],[170,358],[169,321],[178,314],[188,315],[188,304]]),2.266,bulbs,[],.028);
    lamps.push(glow(cabin,0xffbe38,...at(s<0?197:1475,295,2.19).toArray(),.43,.35));
    action(lamp,'切换阅读灯',toggleLamps);
  }
  // A rolled cafe table, below the reference horizon. The top is horizontal
  // in world space; the near edge is closer to the eye than the far edge.
  const tableDepth=(_,v)=>lens*.624/(v-470.5);
  // Match the width and depth of the counter ellipse at the fixed seat.
  for(const [finish,r,h,y] of [[navy,.484,.043,.729],[green,.485,.032,.729],
    [navy,.484,.003,.751],[ivory,.478,.005,.7535]]){
    cyl(shell,finish,r,r,h,-.014,y,1.093,112).scale.z=.542;
  }
  cyl(shell,navy,.048,.052,.647,0,.36,1.152,32);
  cyl(shell,paint(0xc59744),.033,.036,.647,0,.36,1.186,32);
  cyl(shell,ivory,.007,.007,.605,-.013,.369,1.219,16);
  const ticket=pane([[765,881],[781,843],[911,847],[915,884]],(x,v)=>tableDepth(x,v)-.004);
  const service=trainService(tools,ticket,action);
  furniture(tools,shell);
  const steam=texture(128,(ctx,n)=>{
    const g=ctx.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'#fffff9e6');g.addColorStop(.64,'#fff9ea52');g.addColorStop(1,'#fff5e200');
    ctx.fillStyle=g;ctx.fillRect(0,0,n,n);
  });
  const wisps=Array.from({length:12},()=>{
    const wisp=new T.Sprite(new T.SpriteMaterial({map:steam,depthWrite:false,transparent:true}));
    cabin.add(wisp);return wisp;
  });
  batch(shell);
  return {art,eye,target,farEye:eye,farTarget:target,aspect:1672/941,seat:{yaw:1.45,pitch:.35},
    pause:service.pause,dispose:service.dispose,
    tick(t){
      outside(service.tick(t),t);
      wisps.forEach((w,i)=>{
        const f=(t*.42+i/12)%1,a=f*9+t*.83;
        w.position.set(-.199+.023*Math.sin(a)*f,.873+.133*f,1.115);
        w.scale.set(.021+.042*f,.034+.032*f,1);
        w.material.opacity=.23*Math.sin(f*Math.PI);
      });
    }};
}
