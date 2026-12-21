import {cockpitKit,focal} from './cockpit-kit.js';
import {monitors} from './cockpit-display.js';
import {pilot} from './cockpit-pilot.js';
import {canopy,consoleSkin} from './cockpit-canopy.js';
import {city} from './cockpit-city.js';
import {sortie,lastShutter} from './cockpit-sortie.js';

const eye=[0,2,0],target=[0,2,-3];
export const seatLimits=Object.freeze({yaw:105*Math.PI/180,pitch:0});

export function cockpit(tools){
  const kit=cockpitKit(tools);
  const {T,scene}=kit;
  scene.background=new T.Color(0x494c68);
  scene.add(new T.HemisphereLight(0xdcdffe,0x6e5257,1.64));
  for(const [x,y,z,tint,strength] of [[5,4,-8,0xffad70,2.5],[-4,2,3,0xabc1f5,1.15]]){
    const light=new T.DirectionalLight(tint,strength);
    light.position.set(x,y,z);scene.add(light);
  }
  const state={pace:1,scan:false,dim:false};
  kit.speed=()=>{
    state.pace=(state.pace+1)%3;
    return ['暂停行进','巡航速度','加速行进'][state.pace];
  };
  kit.scan=()=>{
    state.scan=!state.scan;
    return state.scan?'正在扫描地形':'已关闭扫描';
  };
  kit.tint=()=>{
    state.dim=!state.dim;
    return state.dim?'舷窗已切换为冷色':'舷窗已恢复原色';
  };
  const outside=city(kit);
  kit.lining=consoleSkin(kit);
  const rack=monitors({...kit,skin:kit.lining});
  const hands=pilot(kit);
  const shell=canopy(kit);
  const consoleTick=instruments(kit,state);
  const visor=windshield(kit,state);
  return {
    art:kit.art,eye,target,farEye:eye,farTarget:target,aspect:1672/941,seat:seatLimits,
    snapshot:rack.snapshot,
    tick(t){
      outside(t,state.pace);
      hands.tick?.(t);shell?.tick?.(t);
      consoleTick(t);visor.tick(t);
    },
    opening(faces){
      return ignition(kit,faces,hands,rack,visor);
    }
  };
}

// The upper bank is vertical. The switch trays slope down toward the pilot;
// each switch cap, guard, meter and throttle sits above its own mounting plate.
function instruments(kit,state){
  const {T,scene,group,at,panel,project,lining:skin,box,cyl,batch,action}=kit;
  const dash=group(scene),needles=[],status=[];
  const metal=new T.MeshStandardMaterial({color:0x22212a,metalness:.36,roughness:.58});
  const ink=new T.MeshBasicMaterial({color:0x080a11,side:T.DoubleSide});
  const light=c=>new T.MeshBasicMaterial({color:c,toneMapped:false});
  const brass=light(0xffcb79),cyan=light(0x7edbff),lime=light(0xb4ff73);
  const depth=y=>2.015-Math.max(0,y-650)*.0022;
  function pad(ring,offset=0,mat=skin){
    return panel(dash,ring.map(([x,y])=>[x,y,depth(y)-offset]),mat,.055);
  }
  function tile(x,y,w,h,lift=.02){
    return pad([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],lift);
  }
  // Broad shield and recess under the knees. The front has no view past
  // the shell, even at full downward pitch.
  box(dash,ink,4.3,1.18,.8,0,.58,-1.95);
  // Recessed gasket closes the notch between the right lever and tray.
  panel(dash,[[1278,856,1.3],[1286,791,1.3],[1340,791,1.3],[1350,856,1.3]],skin,.03);
  box(dash,metal,3.28,.72,.58,0,.84,-1.95,.052);
  panel(dash,[[329,516,2.84],[386,473,2.84],[1286,473,2.84],[1343,516,2.84],
    [1403,870,2.84],[253,870,2.84]],ink,0);
  pad([[382,581],[1289,581],[1335,717],[1293,848],[1002,855],[946,909],[735,909],[628,853],[382,850],[336,717]]);
  for(const [x,y,w,h] of [[559,589,555,67],[425,660,250,71],[1009,660,238,71],[714,660,251,50],
    [416,731,216,50],[1030,731,216,50],[390,777,246,62],[1034,777,248,62]]){
    tile(x,y,w,h,.016);
  }
  for(const x of [640,972]){
    pad([[x,681],[x+16,661],[x+68,661],[x+74,682],[x+74,857],[x+62,873],[x+7,869],[x,854]],.05);
    tile(x+7,681,57,63,.07);
    tile(x+8,810,53,43,.067);
  }
  // Individually pitched rocker switches and the two sliding levers.
  for(const [x,y,n,w,h] of [[446,675,4,19,22],[444,700,4,19,22],[1139,674,4,19,22],
    [1141,699,4,19,22],[399,787,7,19,38],[1119,787,7,19,38],[729,650,3,14,38],[824,643,4,13,18]]){
    for(let j=0;j<n;j++){
      const a=x+j*w;
      pad([[a+4,y],[a+w,y],[a+w-4,y+h],[a,y+h]],.036+(j%3)*.003);
    }
  }
  const red=pad([[737,644],[744,637],[769,637],[775,658],[735,659]],.071);
  const glass=tile(976,673,53,64,.082);
  action(glass,'舷窗染色',kit.tint);
  action(red,'地形扫描',kit.scan);
  for(const x of [592,1014]){
    const lever=pad([[x,738],[x+54,738],[x+64,753],[x+61,775],[x+53,788],[x+3,788],[x-4,770]],.087);
    action(lever,x<800?'行进速度':'舷窗染色',x<800?kit.speed:kit.tint);
  }
  // Reference dials retain their enamel faces. The needles and LEDs
  // respond to the walking mechanism, independently of the films.
  function dial(u,v,r,colour,base){
    const d=depth(v)-.053,p=at(u,v,d),radius=d*r/focal;
    const meter=cyl(dash,metal,radius,radius,.02,p.x,p.y,p.z,40);
    meter.rotation.x=Math.PI/2;
    meter.material=skin;project(meter);
    const pointer=group(dash,p.x,p.y,p.z+.016);
    pointer.userData.moving=true;
    box(pointer,colour,.003,radius*.77,.002,0,radius*.36,0);
    cyl(pointer,metal,.009,.009,.008,0,0,.002).rotation.x=Math.PI/2;
    needles.push({pointer,base});
    return meter;
  }
  action(dial(1009,623,32,brass,-1.1),'行进速度',kit.speed);
  dial(1152,630,28,lime,.46);
  dial(1098,665,13,cyan,-.67);
  // A miniature moving navigation scope on the centre column.
  pad([[784,738],[807,710],[871,710],[893,735],[893,908],[845,934],[793,908]],.092);
  for(const [x,y,w] of [[732,733,37],[732,751,37],[909,735,35],[909,752,35],[792,615,8],
    [805,616,8],[819,616,8],[924,641,11],[995,685,24],[558,738,27],[549,597,14]]){
    const d=depth(y)-.12,p=at(x+w/2,y,d);
    const led=box(dash,status.length%3?brass:lime,w*d/focal,.005,.003,p.x,p.y,p.z);
    led.userData.moving=true;status.push(led);
  }
  const scope=tile(815,729,53,183,.103);
  action(scope,'地形扫描',kit.scan);
  const dot=box(dash,cyan,.038,.002,.003,0,0,0);
  dot.userData.moving=true;
  batch(dash);
  return t=>{
    needles.forEach(({pointer,base},i)=>{
      pointer.rotation.z=base+.25*(1-state.pace)+.052*Math.sin(3*t+i)*state.pace;
    });
    status.forEach((led,i)=>{
      led.visible=i===8?state.dim:Math.sin(i*5.1+t*(1.6+i%4))>-.53;
    });
    const y=742+((t*(state.scan?57:14))%136);
    dot.position.copy(at(843,y,depth(y)-.122));
  };
}

// A curved armoured blind in three independently retracting sections.
// Each joint rises behind the brow before the displays begin playback.
function windshield({T,scene,group,texture,at,config},state){
  const visor=group(scene,0,2,0),radius=5.18;
  function arc(a,b,mat){
    const mesh=new T.Mesh(new T.CylinderGeometry(radius,radius,6.6,48,1,true,Math.PI-b,b-a),mat);
    visor.add(mesh);
    return mesh;
  }
  const dark=new T.MeshBasicMaterial({
    color:0x102748,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false
  });
  arc(-2.39,2.39,dark);
  const leaf=texture(1024,(c,n)=>{
    const g=c.createLinearGradient(0,0,n,0);
    for(const [u,color] of [[0,'#0b0b15'],[.5,'#37384a'],[1,'#12111c']])g.addColorStop(u,color);
    c.fillStyle=g;c.fillRect(0,0,n,n);
    for(let y=0;y<n;y+=64){
      c.fillStyle='#11121c';c.fillRect(0,y,n,8);
      c.fillStyle='#636375';c.fillRect(0,y+8,n,2);
      c.fillStyle='#070d16';c.fillRect(0,y+44,n,1);
      for(let x=28;x<n;x+=121){
        c.fillStyle='#10121d';c.fillRect(x,y+21,6,9);
        c.fillStyle='#464252';c.fillRect(x,y+26,6,3);
      }
    }
    for(let i=0;i<16;i++){c.fillStyle='#efa554';c.fillRect(i*65,964,33,8);}
  });
  const plate=new T.MeshBasicMaterial({map:leaf,side:T.DoubleSide});
  const doors=[[-.545,.545],[-2.39,-.544],[.544,2.39]].map(([a,b])=>arc(a,b,plate));
  const lines=texture(2048,(c,n)=>{
    c.canvas.height=420;
    c.scale(n/1672,1);
    c.strokeStyle='#ffbd64';c.lineWidth=1.75;c.shadowColor='#ffb951';c.shadowBlur=8;
    c.beginPath();
    c.moveTo(214,369);c.lineTo(389,393);c.lineTo(435,400);c.lineTo(1240,400);
    c.lineTo(1283,393);c.lineTo(1458,369);c.stroke();
    for(const side of [-1,1]){
      for(let i=0;i<2;i++)c.strokeRect(836+side*(512+i*27),340,side*5,34);
      for(let i=0;i<10;i++){
        const x=836+side*(22+i*39);
        c.fillRect(x,387,1,8);
        c.strokeRect(x,387,1,i%3===0?10:4);
      }
    }
  });
  const emissive=map=>new T.MeshBasicMaterial({map,transparent:true,blending:T.AdditiveBlending,depthWrite:false});
  function plane(x,y,w,h,d,mat){
    const m=new T.Mesh(new T.PlaneGeometry(w*d/focal,h*d/focal),mat);
    m.position.copy(at(x,y,d));scene.add(m);return m;
  }
  const heading=plane(836,210,1672,420,4.08,emissive(lines));
  heading.visible=config.overlay;
  const hud=texture(1024,c=>{c.canvas.height=256;});
  hud.generateMipmaps=false;hud.minFilter=T.LinearFilter;
  const sweep=plane(836,308,912,220,3.95,emissive(hud));
  let opening=1,last=-1;
  function set(t){
    opening=t;
    doors.forEach((door,i)=>{
      const open=lastShutter-(2-i)*.05;
      door.position.y=6.9*T.MathUtils.smoothstep(t,open-.18,open);
      door.visible=t<open;
    });
  }
  set(1);
  return {set,tick(t){
    dark.opacity=state.dim?.47:0;
    dark.visible=state.dim;
    const startup=opening>.21&&opening<.94;
    sweep.visible=state.scan||startup;
    if(!sweep.visible)return;
    sweep.material.opacity=startup?.76-.61*T.MathUtils.smoothstep(opening,.32,.49)
      -.15*T.MathUtils.smoothstep(opening,.81,.94):.48;
    const frame=Math.floor(t*12);
    if(frame===last)return;
    last=frame;
    const c=hud.image.getContext('2d');
    c.clearRect(0,0,1024,256);c.fillStyle=c.strokeStyle='#b3ffed';
    c.font='bold 13px monospace';c.lineWidth=1.5;
    const y=28+frame*5%180;
    c.fillRect(130,y,764,1);
    for(const sign of [-1,1]){
      const x=sign<0?72:879;
      c.fillText(sign<0?'SYS / 01':'NAV / 02',x,68);
      for(let k=0;k<7;k++){
        const value=(Math.sin(frame*.134+k*.76+sign)+1)*39;
        c.fillText((101+value).toFixed(2),x,90+k*17);
        c.fillRect(x+54,86+k*17,3+value*.33,2);
      }
      for(let i=1;i<=7;i++)c.fillRect(512+sign*139,22+i*22,sign*(i%2===0?18:7),1.5);
    }
    c.beginPath();c.arc(512,128,68,frame*.08,frame*.08+4.8);c.stroke();
    c.fillRect(492,128,40,1);c.fillRect(512,117,1,22);
    hud.needsUpdate=true;
  }};
}

function ignition(kit,faces,hands,rack,visor){
  const {T,texture}=kit;
  const flyby=sortie(kit,matchMedia('(prefers-reduced-motion: reduce)').matches);
  const map=texture(512,c=>{c.canvas.height=288;});
  map.generateMipmaps=false;map.minFilter=T.LinearFilter;
  const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
  const checks=faces.map(face=>{
    const plane=new T.Mesh(face.geometry,material);
    plane.position.z=.004;face.parent.add(plane);
    return plane;
  });
  let last=-1;
  function frame(t){
    hands.start(t);visor.set(t);flyby(t);
    for(const [i,lamp] of rack.lamps.entries())lamp.visible=t>.13+i*.1;
    checks.forEach(panel=>panel.visible=t<.98);
    const ease=T.MathUtils.smoothstep;
    material.opacity=1-ease(t,.87,.98);
    const n=Math.floor(t*90);
    if(last===n)return;
    last=n;
    const c=map.image.getContext('2d');
    c.fillStyle='#060d18';c.fillRect(0,0,512,288);
    c.fillStyle='#ffbf78';c.font='bold 22px monospace';
    c.fillText('LG-07  /  LINK',28,44);
    c.fillText(Math.round(ease(t,.09,.86)*100)+'%',410,44);
    c.fillRect(26,58,460*ease(t,.09,.86),4);
    c.strokeStyle='#32767c';c.fillStyle='#8feced';c.lineWidth=2;
    for(let j=1;j<=4;j++){
      c.beginPath();c.arc(134,169,j*23,0,Math.PI*2);c.stroke();
      const y=76+j*40;
      c.fillText(['','SYNC','GYRO','NAV','LOCK'][j],268,y);
      c.fillRect(338,y-14,8+126*ease(t,.05+j*.1,.41+j*.107),11);
    }
    c.strokeStyle='#76ffee';c.beginPath();c.moveTo(134,169);
    c.lineTo(134+92*Math.cos(n*.25),169+92*Math.sin(n*.25));c.stroke();
    map.needsUpdate=true;
  }
  return {frame,finish(){
    hands.finish();visor.set(1);flyby(1);
    rack.lamps.forEach(lamp=>lamp.visible=true);
    checks.forEach(p=>p.visible=false);
  }};
}
