import {focal} from './cockpit-kit.js';

// All measurements are in the pilot's frame. A single swept sleeve spans
// shoulder, elbow and wrist. Its surface coordinates follow the fabric,
// independent of the viewing direction and of the cockpit illustration.
const gripScale=.51;
const tau=2*Math.PI;

function uniform({T,scene,group,box,ball,texture,skin}){
  const seated=group(scene);
  seated.name='驾驶员 · 飞行服';
  const point=(...v)=>new T.Vector3(...v);
  const fabric=texture(512,(c,n)=>{
    c.fillStyle='#fcf7fa';c.fillRect(0,0,n,n);
    for(let i=0;i<n;i+=3){
      c.fillStyle='#4714210d';c.fillRect(i,0,1,n);c.fillRect(0,i,n,1);
    }
    // Reinforced elbow, two diagonal seam lines and a woven identification band.
    c.fillStyle='#342738b0';
    c.fill(new Path2D('M0 0H200L196 76L164 111V309L132 336H0Z M512 0H342L347 85L380 126V322L421 365H512Z'));
    c.fillStyle='#38243a8c';
    c.fill(new Path2D('M159 110L197 75L275 67L208 80Z M169 138L248 118L205 133Z M347 86L314 74L357 77Z'));
    c.strokeStyle='#150e26a8';c.lineWidth=4;
    const seam=new Path2D('M200 0L196 76L164 111V309L132 336V512 M342 0L347 85L380 126V322L421 365V512');
    c.stroke(seam);
    c.save();c.translate(3,0);c.strokeStyle='#ffdbbebf';c.lineWidth=1;c.setLineDash([3,3]);c.stroke(seam);c.restore();
    for(const y of [46,56]){
      c.fillStyle='#1d1223d8';c.fill(new Path2D('M228 '+y+'l28 9 28 -9 v5 l-28 9 -28 -9Z'));
    }
    for(const x of [68,450]){
      c.fillStyle='#120f1c73';c.fillRect(x-3,0,6,n);
      c.fillStyle='#ffd38a77';
      for(let j=0;j<n;j+=7)c.fillRect(x+4,j,1,4);
    }
  });
  fabric.wrapT=T.RepeatWrapping;
  const cloth=new T.MeshBasicMaterial({map:fabric,vertexColors:true,side:T.DoubleSide,color:skin.color});
  const leather=new T.MeshStandardMaterial({color:0x221e2c,roughness:.65});
  const steel=new T.MeshStandardMaterial({color:0x7e7582,metalness:.27});
  const lining=new T.MeshStandardMaterial({color:0x3c1528,roughness:.94});
  const shine=new T.MeshBasicMaterial({color:0xc88766});
  const dark=new T.MeshBasicMaterial({color:0x13101c});
  const red=new T.Color(0x752541),under=new T.Color(0x2d1021),edge=new T.Color(0xd15e48);
  const rim=point(-.58,.75,-.41).normalize();
  function suit(name,curve,width,height,fold){
    const segments=44,sides=36,ring=sides+1;
    const vertices=[],colors=[],uv=[],indices=[];
    const frames=curve.computeFrenetFrames(segments,false);
    // Align the visible panel once in the seat's frame, never to the moving camera.
    const ref=Math.round(segments*.85);
    const gaze=point(0,2,0).sub(curve.getPointAt(ref/segments));
    const phase=Math.atan2(gaze.dot(frames.binormals[ref]),gaze.dot(frames.normals[ref]));
    for(let i=0;i<=segments;i++){
      const f=i/segments,c=curve.getPointAt(f);
      const n=frames.normals[i],b=frames.binormals[i];
      for(let j=0;j<=sides;j++){
        const a=(j/sides-.5)*tau+phase,x=Math.cos(a),y=Math.sin(a);
        const ripple=fold(f,a);
        const normal=n.clone().multiplyScalar(x).addScaledVector(b,y);
        const p=c.clone().addScaledVector(n,x*(width(f)+ripple)).addScaledVector(b,y*(height(f)+ripple));
        vertices.push(...p.toArray());
        const diffuse=normal.dot(rim);
        const light=T.MathUtils.smoothstep(diffuse,-.55,.89);
        const colour=under.clone().lerp(red,light*.84+.1).lerp(edge,.38*T.MathUtils.smoothstep(diffuse,.79,1));
        colour.multiplyScalar((1+ripple*48)*(.81+.19*Math.sin(f*Math.PI)));
        colors.push(...colour.toArray());uv.push(j/sides,f);
        if(i&&j){
          const k=i*ring+j;
          indices.push(k-ring-1,k-ring,k,k-ring-1,k,k-1);
        }
      }
    }
    const geo=new T.BufferGeometry();
    for(const [key,data,num] of [['position',vertices,3],['uv',uv,2],['color',colors,3]])
      geo.setAttribute(key,new T.Float32BufferAttribute(data,num));
    geo.setIndex(indices);
    const mesh=new T.Mesh(geo,cloth);mesh.name=name;seated.add(mesh);
  }
  function collar(center,axis,material,radius,len){
    const m=new T.Mesh(new T.CylinderGeometry(radius,radius,len,40),material);
    m.quaternion.setFromUnitVectors(point(0,1,0),axis);
    m.position.copy(center);seated.add(m);return m;
  }
  function webbing(start,end,w,d){
    const middle=start.clone().lerp(end,.5);
    const m=box(seated,leather,w,d,start.distanceTo(end),...middle.toArray(),.005);
    m.quaternion.setFromUnitVectors(point(0,0,1),end.clone().sub(start).normalize());
  }
  // Cushion, ribcage, lap buckle and padded wings are separate volumes.
  box(seated,dark,.84,.17,.85,0,1.275,-.06,.08);
  box(seated,leather,.57,.661,.135,0,1.477,.272,.06);
  ball(seated,lining,.237,.282,.144,0,1.535,.104);
  box(seated,steel,.139,.043,.106,0,1.52,-.214,.016);
  box(seated,leather,.126,.034,.087,0,1.54,-.212,.008);
  box(seated,lining,.08,.022,.06,0,1.556,-.212,.009);
  for(const side of [-1,1]){
    const h=side<0?'左':'右';
    const hip=point(side*.108,1.431,.035),knee=point(side*.196,1.55,-.591);
    const leg=new T.CatmullRomCurve3([hip,point(side*.163,1.49,-.282),point(side*.194,1.56,-.49),knee,
      point(side*.195,1.438,-.662),point(side*.195,1.23,-.697)]);
    suit(h+'膝',leg,t=>.139-.045*t,t=>.141-.052*t,(t,a)=>.002*Math.sin(36*t+3*Math.cos(a)));
    const legAxis=leg.getTangentAt(.52);
    const belt=collar(leg.getPointAt(.52),legAxis,leather,.13,.046);
    belt.scale.z=.98;
    for(const delta of [-.017,.017])collar(belt.position.clone().addScaledVector(legAxis,delta),legAxis,dark,.131,.003);
    webbing(point(0,1.53,-.21),point(side*.331,1.544,-.334),.074,.022);
    box(seated,leather,.122,.104,.66,side*.399,1.381,-.254,.042);
    box(seated,dark,.085,.149,.23,side*.397,1.482,-.501,.025);
    // Same grip projection as the switches. Calculate the wrist from its
    // anchor, then bring the sleeve under the glove to close the joint.
    const wrist=point((side<0?292:1388)-836,470.5-685,-focal).multiplyScalar(.963*gripScale/focal);
    wrist.y+=2;
    const elbow=point(side*.289,1.619,-.206),shoulder=point(side*.217,1.737,.099);
    const path=new T.CatmullRomCurve3([
      shoulder,point(side*.272,1.667,-.073),elbow,point(side*.316,1.696,-.323),wrist
    ]);
    const taper=t=>.078-.024*t-.013*T.MathUtils.smoothstep(t,.70,.97);
    const sleeveFold=(t,a)=>{
      const folds=54*t+2.8*Math.cos(a+.72)+2*Math.sin(16*t+a);
      const bend=Math.exp(-Math.pow((t-.52)*8,2));
      return (.0018+.0038*bend)*Math.sin(folds)+.001*Math.cos(5*a);
    };
    suit(h+'袖',path,taper,t=>taper(t)*.97,sleeveFold);
    ball(seated,lining,.081,.082,.092,...shoulder.toArray());
    const axis=path.getTangentAt(1);
    const band=(offset,r,len,mat)=>collar(wrist.clone().addScaledVector(axis,offset),axis,mat,r,len);
    band(-.012,.047,.038,leather);
    band(-.03,.048,.004,dark);
    band(.005,.048,.004,steel);
    band(.007,.047,.002,shine);
    const guard=path.getPointAt(.69),along=path.getTangentAt(.69);
    collar(guard,along,leather,.07,.036);
    collar(guard.clone().addScaledVector(along,.015),along,dark,.071,.005);
    const clasp=box(seated,steel,.031,.015,.028,guard.x-side*.019,guard.y+.051,guard.z+.044,.004);
    clasp.quaternion.setFromUnitVectors(point(0,0,1),along);
  }
}

// A seated body in cab space. Turning the head leaves the sticks, hands and
// lap harness where they were. The glove seams are registered to the same eye
// as the dash; separate fingers and switch plungers move with their own UVs.
export function pilot(tools){
  const {T,scene,group,ball,at,panel,project,skin,action,speed,scan}=tools;
  uniform(tools);
  const body=group(scene),keys=[];
  body.name='驾驶座 · 双操纵杆';
  const ease=T.MathUtils.smoothstep;

  function glove(parent,u,rows){
    const xyz=[],indices=[],segments=24;
    rows.forEach(([v,left,right,d,r],i)=>{
      for(let j=0;j<segments;j++){
        const angle=j/segments*tau,x=(left+right+(right-left)*Math.sin(angle))*.5;
        const round=Math.cos(angle);
        xyz.push(...at(u(x),v,d-r*round).toArray());
        if(i){
          const a=i*segments+j,b=i*segments+(j+1)%segments;
          indices.push(a-segments,a,b,b,b-segments,a-segments);
        }
      }
    });
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geom.setIndex(indices);
    const mesh=new T.Mesh(geom,skin);
    parent.add(mesh);project(mesh);
  }

  for(const side of [-1,1]){
    const u=x=>side<0?x:1680-x;
    const shell=(parent,points,h)=>panel(parent,points.map(([x,y,d])=>[u(x),y,d]),skin,h);
    // Hinged stick housing with a raised boss and pivot bolt.
    shell(body,[
      [303,538,1.22],[345,517,1.237],[386,513,1.24],[428,553,1.215],
      [446,578,1.195],[457,581,1.194],[471,600,1.182],[476,633,1.177],
      [442,643,1.17],[420,664,1.165],[392,678,1.172],[384,713,1.19],
      [340,720,1.21],[314,656,1.203],[295,604,1.201]
    ],.076);
    shell(body,[
      [320,556,1.131],[373,547,1.131],[424,552,1.149],[442,578,1.16],
      [424,579,1.156],[422,632,1.153],[402,644,1.145],[333,640,1.14]
    ],.045);
    project(ball(body,skin,.0128,.015,.01,...at(u(446),615,1.144).toArray()));
    const grip=group(body),plunger=group(grip);
    const center=at(u(364),565,1.048);
    // The socket stays fixed. Only the switch cap travels into the socket.
    for(const [root,rings] of [
      [grip,[[570,31,29,1.115],[570,29,27,1.079],[570,0,0,1.079]]],
      [plunger,[[574,25,21,1.099],[570,26,22,1.063],[565,21,18,1.05],[565,18,16,1.046],[565,0,0,1.043]]]
    ]){
      const xyz=[],faces=[];
      rings.forEach(([v,rx,ry,d],i)=>{
        for(let j=0;j<32;j++){
          const a=tau*j/32;
          xyz.push(...at(u(364+rx*Math.cos(a)),v+ry*Math.sin(a),d).toArray());
          if(!i)continue;
          const x=32*i+j,y=32*i+(j+1)%32;
          faces.push(x-32,x,y,y,y-32,x-32);
        }
      });
      const geom=new T.BufferGeometry();
      geom.setAttribute('position',new T.Float32BufferAttribute(xyz,3));geom.setIndex(faces);
      const mesh=new T.Mesh(geom,skin);root.add(mesh);project(mesh);
    }
    const finger=group(body);
    // Finger hooked over the trigger, three folded knuckles, palm and thumb.
    glove(finger,u,[
      [528,344,351,1.119,.001],[532,330,359,1.117,.012],[538,307,370,1.106,.022],
      [546,301,375,1.10,.026],[551,299,350,1.092,.023],[560,292,334,1.087,.019],
      [579,287,323,1.091,.01]
    ]);
    for(const [x,y] of [[384,641],[378,674],[370,697]]){
      glove(body,u,[
        [y-13,x+2,x+6,1.108,.003],[y-9,x-6,x+11,1.101,.013],
        [y,x-11,x+10,1.095,.015],[y+9,x-11,x+4,1.101,.009],[y+13,x-6,x,1.107,.002]
      ]);
    }
    glove(body,u,[
      [535,309,320,1.084,.004],[541,301,332,1.083,.014],[550,291,334,1.077,.032],
      [562,277,332,1.067,.044],[581,260,331,1.047,.05],[601,246,337,1.036,.056],
      [629,243,364,1.019,.066],[648,241,368,1.01,.063],[675,236,354,.986,.058],
      [695,245,344,.97,.054]
    ]);
    glove(body,u,[
      [607,339,346,1.067,.006],[612,312,375,1.046,.02],[619,307,383,1.035,.034],
      [631,302,397,1.022,.045],[649,302,395,1.015,.04],[658,307,383,1.005,.028],
      [675,315,355,1.002,.019]
    ]);
    const press=at(u(364),571,1.069).sub(center);
    const curl=at(u(352),554,1.077).sub(at(u(355),543,1.09));
    const key={plunger,finger,press,curl,side,down:-1};
    keys.push(key);
    action(grip,side<0?'行进速度':'地形扫描',()=>{
      key.down=performance.now();
      return side<0?speed():scan();
    });
  }
  // Scale the calibrated grips about the eye, leaving their screen position
  // unchanged and seating both handles within the pilot's reach.
  body.scale.setScalar(gripScale);
  body.position.y=2*(1-gripScale);
  function move(key,f){
    key.plunger.position.copy(key.press).multiplyScalar(f);
    key.finger.position.copy(key.curl).multiplyScalar(f);
  }
  return {
    start(t){
      for(const key of keys){
        const a=key.side<0?.082:.188;
        move(key,ease(t,a,a+.04)-ease(t,a+.063,a+.104));
      }
    },
    finish(){for(const key of keys)move(key,0);},
    tick(){
      for(const key of keys)if(key.down>=0){
        const age=(performance.now()-key.down)/240;
        move(key,ease(age,0,.29)-ease(age,.44,1));
        if(age>=1)key.down=-1;
      }
    }
  };
}
