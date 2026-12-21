import {shopKit,shopInterior} from './rain-shop.js';
import {rainWeather} from './rain-weather.js';
import {rainLane} from './rain-lane.js';

const {sin,cos,PI}=Math;
function eaves({T,scene,at,project,lit,box,group,cyl,wood,batch}){
  const roof=group(scene),beam=wood(0x573122);
  box(roof,beam,7.27,.095,1.42,-.16,3.154,-.327);
  for(let i=-14;i<=14;i++){
    box(roof,beam,.079,.072,1.47,i*.235-.145,3.157,-.18).rotation.x=.109;
    if(i%3===0){
      const strut=box(roof,beam,.104,.401,.114,i*.235-.145,3.038,-.097);
      strut.rotation.x=.83;
    }
  }
  // A contoured tiled slope with curved overlap and separate ridge caps.
  const ink=new T.MeshStandardMaterial({color:0x243049,roughness:.29,metalness:.15});
  const geo=new T.PlaneGeometry(1,1,23*12,45);
  const v=geo.attributes.position;
  for(let i=0;i<v.count;i++){
    const s=v.getX(i)+.5,f=v.getY(i)+.5;
    const crest=(1+cos(2*PI*23*s))*.5;
    const lift=.24*Math.pow(Math.abs(2*s-1),7);
    const x=-3.819+7.433*s,y=3.154+lift+1.79*f+.091*crest+.025*((f*9)%1);
    const z=.574-2.59*f+.056*crest;
    v.setXYZ(i,x,y,z);
  }
  geo.computeVertexNormals();
  const tiles=new T.Mesh(geo,ink);roof.add(tiles);
  const lip=new T.Mesh(geo,lit);roof.add(lip);
  project(lip);
  const lp=lip.geometry.attributes.position;
  for(let i=0;i<lp.count;i++){
    const height=lip.geometry.attributes.uv.getY(i);
    lp.setY(i,lp.getY(i)+(height<1?.009:-.012));
  }
  for(let i=0;i<=23;i++){
    const x=-3.819+7.433*i/23,up=.24*Math.pow(Math.abs(i/11.5-1),7);
    const cap=cyl(roof,lit,.066,.064,.093,x,3.185+up,.609,18);
    cap.rotation.x=PI/2;project(cap);
  }
  batch(roof);
}

function dripChain({T,scene,group,cyl,ball,action,at,batch,texture,config,ambience},weather){
  const bronze=new T.MeshStandardMaterial({color:0x957044,metalness:.52,roughness:.4});
  const chain=group(scene,3.394,0,.307);
  const bowlMat=new T.MeshStandardMaterial({roughness:.49,map:texture(256,(c,n)=>{
    c.fillStyle='#69594b';c.fillRect(0,0,n,n);
    for(let i=0;i<11000;i++){
      c.fillStyle=i%2?'#1a162738':'#cac5bd51';
      c.fillRect((i*6769.13)%n,(i*i*1.143)%n,i%4+1,i%3+1);
    }
  })});
  const rim=[[0,.014],[.233,.014],[.298,.073],[.341,.197],[.353,.388],[.346,.462],[.287,.462],[.272,.277],[0,.266]];
  const stone=new T.Mesh(new T.LatheGeometry(rim.map(p=>new T.Vector2(...p)),48),bowlMat);
  bowlMat.bumpMap=bowlMat.map;bowlMat.bumpScale=.007;
  chain.add(stone);
  const water=new T.MeshStandardMaterial({color:0x283c52,roughness:.105,metalness:.3});
  cyl(chain,water,.291,.291,.018,0,.412,0,44);
  const copper=new T.MeshBasicMaterial({color:0xeea74e});
  for(let i=0;i<10;i++){
    const y=.731+i*.258;
    const cup=cyl(chain,bronze,.083,.028,.077,0,y,0,8);
    cup.rotation.y=i*.81;
    cyl(chain,copper,.077,.08,.004,0,y+.037,0,10);
    for(let k=0;k<3;k++){
      const ring=new T.Mesh(new T.TorusGeometry(.023,.0045,5,12),bronze);
      ring.position.y=y+.06+k*.062;ring.scale.y=1.83;ring.rotation.y=i*.617+.87*k;
      chain.add(ring);
    }
  }
  batch(chain);
  const dropMat=new T.MeshBasicMaterial({color:0xbee9ff,transparent:true,opacity:.71});
  const beads=Array.from({length:22},()=>ball(chain,dropMat,.005,.014,.005,0,.43,0));
  const rings=Array.from({length:3},()=>{
    const ring=new T.Mesh(new T.RingGeometry(.94,1,38),dropMat);
    ring.rotation.x=-PI/2;ring.position.y=.428;chain.add(ring);return ring;
  });
  let pouring=config.weather==='rain'&&config.weatherIntensity>0;
  action(chain,'调节雨量',()=>{
    const result=weather.cycle();pouring=weather.active();ambience?.rainfall(weather.amount());return result;
  });
  return t=>{
    for(let i=0;i<beads.length;i++){
      const age=(t*2.22+i*.373)%1;
      const piece=beads[i];piece.visible=pouring;
      const r=.092*age;
      if(i<12)piece.position.set(r*cos(i*5),.432+.067*sin(age*PI),r*sin(i*5));
      else piece.position.set(.01*sin(i),.727-.297*age*age,.015*cos(i));
    }
    rings.forEach((ring,i)=>{ring.visible=pouring;ring.scale.setScalar(((t*1.15+i/3)%1)*.246);});
  };
}

function garden({T,scene,group,ball,cyl,wood,lit,batch,texture}){
  const west=group(scene);
  let seed=37;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const petalGeo=new T.SphereGeometry(1,7,4);
  const bark=wood(0x382020),buds=[0xc65253,0xe88983,0xe7a19d].map(color=>
    new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.25,roughness:.56}));
  function vine(points,radius){
    const curve=new T.CatmullRomCurve3(points);
    const stem=new T.Mesh(new T.TubeGeometry(curve,18,radius,7,false),bark);
    west.add(stem);return curve;
  }
  // The tree leans in over the white wall, past the awning.
  const bough=vine([[-4.06,-.14,1.37],[-3.86,1.94,1.32],[-3.56,2.6,1.15],[-3.12,3.09,1.11],[-2.58,3.27,.97],[-2.01,3.92,.86]].map(v=>new T.Vector3(...v)),.074);
  for(let i=0;i<21;i++){
    const a=bough.getPoint(.60+i*.019);
    const b=a.clone().add(new T.Vector3(.24+rand()*.32,.16+rand()*.41,rand()*.6-.3));
    const tip=b.clone().add(new T.Vector3(.26+.37*rand(),rand()*.32-.35,.23*rand()));
    const branch=vine([a,b,tip],.009+rand()*.014);
    for(let j=0;j<9;j++){
      const p=branch.getPoint(.21+.76*rand());
      const scale=.022+rand()*.033;
      for(let k=0;k<5;k++){
        const ang=k*1.2566+j;
        const petal=ball(west,buds[(i+j+k)%3],1,1,1,p.x+scale*.59*cos(ang),p.y+scale*.59*sin(ang),p.z+.025);
        petal.geometry=petalGeo;
        petal.scale.set(scale*.62,scale*.44,scale*.24);petal.rotation.set(.69*sin(j),i*.46,ang);
      }
      ball(west,0xf9c679,.009,.009,.009,p.x,p.y,p.z+.034).geometry=petalGeo;
    }
  }
  const fern=texture(128,(c,n)=>{
    c.clearRect(0,0,n,n);
    c.strokeStyle='#acc048';c.lineWidth=2;c.beginPath();c.moveTo(64,0);c.lineTo(64,128);c.stroke();
    for(let i=0;i<17;i++)for(const s of [-1,1]){
      const y=i*7+15,x=54*s*sin(1.06+i*.116);
      c.fillStyle=i%2?'#7e9b33':'#9fb642';c.beginPath();c.moveTo(64,y);
      c.quadraticCurveTo(64+x*.54,y-14,64+x,y-20);c.quadraticCurveTo(64+x*.44,y-1,64,y+2);c.fill();
    }
  });
  const foliage=new T.MeshStandardMaterial({map:fern,alphaTest:.3,side:T.DoubleSide,roughness:.5});
  // Low glossy pennywort leaves spilling over the terracotta lip. Give
  // every leaf a fine vein pattern and wet sheen.
  const blade=new T.CircleGeometry(1,20);
  const xy=blade.attributes.position;
  for(let j=1;j<xy.count;j++){
    const x=xy.getX(j),y=xy.getY(j);
    xy.setXYZ(j,x*.91,y-.06*Math.abs(x),.145+.11*cos(5*Math.atan2(y,x)));
  }
  blade.computeVertexNormals();
  const leafMap=texture(128,(c,n)=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'#b8ce55');g.addColorStop(.23,'#73932c');g.addColorStop(.85,'#436416');g.addColorStop(1,'#88972d');
    c.fillStyle=g;c.fillRect(0,0,n,n);
    c.strokeStyle='#cee5798c';c.lineWidth=1.5;
    for(let i=0;i<10;i++){
      const a=.628*i;
      c.beginPath();c.moveTo(64,64);c.lineTo(64+61*sin(a),64+61*cos(a));c.stroke();
    }
    c.fillStyle='#eafffd90';
    for(let i=0;i<8;i++){c.beginPath();c.arc(26+rand()*76,26+rand()*76,rand()*2.7,0,PI*2);c.fill();}
  });
  const dew=new T.MeshStandardMaterial({map:leafMap,side:T.DoubleSide,roughness:.31});
  for(const [x,y,z,r,n] of [[-3.625,.012,.355,.284,18],[-3.434,.008,.76,.192,16]]){
    const pot=group(west,x,y,z);
    const glaze=n===18?lit:wood(0x7a4122);
    const form=new T.Mesh(new T.LatheGeometry([[.58,0],[.62,.18],[.97,1.09],[.99,1.44],[.85,1.78],[.78,1.82],[.82,1.96],[.68,1.96],[.63,1.4]].map(v=>new T.Vector2(v[0]*r,v[1]*r)),32),glaze);
    pot.add(form);if(glaze===lit){
      const uv=form.geometry.attributes.uv;
      for(let j=0;j<uv.count;j++){
        const u=uv.getX(j),v=uv.getY(j);
        uv.setXY(j,(83+41*sin(u*PI*6))/1672,1-(704-153*v)/941);
      }
    }
    cyl(pot,0x20140c,r*.74,r*.74,.02,0,r*1.87,0);
    if(n===16){
      for(let i=0;i<19;i++){
        const a=i*2.4,dist=.136+.17*rand();
        const tip=new T.Vector3(dist*sin(a),.4+rand()*.25,dist*cos(a));
        const start=new T.Vector3(.045*sin(a),.344,.045*cos(a));
        const mid=new T.Vector3(.48*tip.x,tip.y+.05,.48*tip.z);
        const stem=new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(start,mid,tip),6,.004,4,false),dew);
        pot.add(stem);
        for(let k=0;k<4;k++){
          const phi=a+k*1.57;
          const round=new T.Mesh(blade,dew);
          round.position.copy(tip).add(new T.Vector3(.068*sin(phi),rand()*.04,.068*cos(phi)));
          round.rotation.set(-1.28+.54*rand(),phi,0,'YXZ');
          round.scale.setScalar(.052+rand()*.045);pot.add(round);
        }
      }
      continue;
    }
    const leaf=new T.PlaneGeometry(.192,r*3.84,3,12);
    const v=leaf.attributes.position;
    for(let j=0;j<v.count;j++){
      const u=v.getY(j)/(r*3.84)+.5;
      v.setY(j,r*(2.64*u-1.28*u*u));
      v.setZ(j,r*2.24*u*u+.12*Math.abs(v.getX(j)));
    }
    leaf.computeVertexNormals();
    for(let j=0;j<n;j++){
      const frond=new T.Mesh(leaf,foliage);
      frond.position.y=r*1.86;
      frond.rotation.order='YXZ';frond.rotation.y=j*2.4;
      frond.rotation.x=.51-j*.058;
      frond.scale.setScalar(.685+rand()*.48);pot.add(frond);
    }
  }
  batch(west);
}

// A shallow transparent umbrella above the eyes. Mounted to the camera so
// walking never leaves it behind; the reflection camera does not see it.
function umbrella({T,camera,texture,group}){
  const rim=group(camera,0,0,0);
  const film=texture(1024,(c,n)=>{
    c.clearRect(0,0,n,n);
    c.scale(1,8);
    c.fillStyle='rgba(96,126,158,.14)';
    c.strokeStyle='rgba(187,205,220,.48)';c.lineWidth=1.5;
    c.beginPath();c.moveTo(0,0);c.lineTo(1024,0);
    for(let x=n;x>=0;x--)c.lineTo(x,63+8*cos(x*PI/256));
    c.fill();c.stroke();
    for(let x=0;x<=n;x+=256){
      c.strokeStyle='#18212eaf';c.lineWidth=3.5;c.beginPath();c.moveTo(x*.97+16,0);c.lineTo(x,69);c.stroke();
    }
    for(let i=0;i<62;i++){
      const x=512+508*cos(i*8.53),y=65+8*cos(x*PI/256),s=1.83+1.1*sin(i*6.123);
      const g=c.createRadialGradient(x,y,0,x,y,2*s);
      g.addColorStop(0,'#23394c9a');g.addColorStop(.61,'#afc1d574');g.addColorStop(.87,'#eff9ffe5');g.addColorStop(1,'#5080a314');
      c.fillStyle=g;c.beginPath();c.ellipse(x,y,s,s*2.3,0,0,2*PI);c.fill();
    }
  });
  const edge=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:film,transparent:true,depthTest:false,depthWrite:false,fog:false}));
  camera.layers.enable(1);edge.layers.set(1);edge.renderOrder=90;rim.add(edge);edge.position.z=-.14;
  return (t,active)=>{
    const h=.28*Math.tan(camera.fov*PI/360);
    rim.visible=active;
    edge.scale.set(h*camera.aspect*1.05,h*.086,1);
    edge.position.y=h*(.492+.003*sin(t*.76));
    edge.rotation.z=.003*sin(1.4*t);
  };
}

export function rain(tools){
  const kit=shopKit(tools);
  const {T,scene,camera}=kit;
  scene.background=new T.Color(0x315383);scene.fog=new T.FogExp2(0x436299,.023);
  scene.add(new T.HemisphereLight(0xd8e5ff,0xd99b73,1.27));
  const moon=new T.DirectionalLight(0xffdec3,1.46);
  moon.position.set(-2,5,4);
  scene.add(moon);
  const lane=rainLane(kit),store=shopInterior(kit,tools.windows);
  eaves(kit);garden(kit);
  const weather=rainWeather(kit),chain=dripChain(kit,weather),shelter=umbrella(kit);
  const eye=[0,1.55,5.8],target=[0,1.55,0];
  return {art:kit.art,eye,target,farEye:[0,1.72,7.06],farTarget:[0,1.55,0],aspect:1672/941,
    walk:[-3.79,3.45,.85,7.25],constrain:lane.constrain,
    tick(t){
      store(t);chain(t);lane.tick(t);
      shelter(t,weather.active());weather.tick(t,camera);
    },
    dispose:weather.dispose
  };
}
