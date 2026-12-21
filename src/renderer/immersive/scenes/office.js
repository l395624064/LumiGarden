// A cutaway studio in a Jiangnan courtyard. World units are metres.
export function office({T,scene,screen,group,box,ball,cyl,wood,glow,batch}) {
  const {sin,cos,PI,abs}=Math, tau=PI*2;
  const v=(...a)=>new T.Vector3(...a);
  let seed=7840;
  const rnd=(lo=0,hi=1)=>lo+(hi-lo)*((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const pick=items=>items[Math.floor(rnd()*items.length)];
  const sides=[-1,1], root=group(scene);
  const walnut=wood(0x754331),cherry=wood(0x9b5435),cedar=wood(0xbb8053),ebony=wood(0x462e2a);
  const brass=new T.MeshStandardMaterial({color:0xd69e58,metalness:.42,roughness:.36});
  const iron=0x1c2932,jade=0x1e514f,porcelain=0xd1e1ce,slate=0x43556d,paper=0xf2dfbc;
  const luminous=color=>new T.MeshBasicMaterial({color,toneMapped:false});
  const silk=luminous(0xffd483),ivory=luminous(0xfff1bf),teal=luminous(0x78ffe0);
  const ground=0x1b2944;
  scene.background=new T.Color(ground);
  scene.fog=new T.Fog(0x344869,15,37);
  scene.add(new T.HemisphereLight(0xc2ddff,0xffbe98,1.28));
  const moon=new T.DirectionalLight(0xd6e6ff,1.93);
  moon.position.set(4,8,5);
  Object.assign(moon.shadow.camera,{left:-6.7,right:6.7,bottom:-6.7,top:6.7,near:.4,far:22});
  moon.shadow.camera.updateProjectionMatrix();
  moon.shadow.mapSize.set(1536,1536);
  moon.shadow.bias=-.0003;moon.shadow.normalBias=.009;moon.castShadow=true;
  scene.add(moon);
  function light(x,y,z,power,range,color=0xffb55d){
    const lamp=new T.PointLight(color,power,range,1.8);
    lamp.position.set(x,y,z);scene.add(lamp);
    return lamp;
  }
  const deskLamp=light(0,2.7,1.65,2.1,4,0xffce91);
  light(0,2.6,-2.18,3.8,4,0xffb666);
  const add=(parent,geometry,material,x,y,z)=>{
    const mesh=new T.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  };
  const up=v(0,1,0);
  function rod(parent,material,r,a,b,tip=r){
    const delta=v(...b).sub(v(...a));
    const mid=v(...a).addScaledVector(delta,.5);
    const part=cyl(parent,material,tip,r,delta.length(),mid.x,mid.y,mid.z,10);
    part.quaternion.setFromUnitVectors(up,delta.normalize());
    return part;
  }
  function ring(parent,material,r,t,x,y,z){
    return add(parent,new T.TorusGeometry(r,t,6,r>.3?64:20),material,x,y,z);
  }

  // Leaf blades, book spines, keyboard caps and other repeated ornaments
  // share vertex data and use per-instance colour even across separate props.
  const shapes={block:new T.BoxGeometry(),leaf:new T.OctahedronGeometry(1),
    pebble:new T.IcosahedronGeometry(1,0),rod:new T.CylinderGeometry(1,1,1,8)};
  const small=new Map(),pose=new T.Object3D();
  const clay=new T.MeshStandardMaterial({roughness:.86,flatShading:true});
  function detail(type,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    pose.position.set(x,y,z);pose.scale.set(w,h,d);
    pose.rotation.set(rx,ry,rz,'YXZ');pose.updateMatrix();
    if(!small.has(type))small.set(type,[]);
    small.get(type).push([pose.matrix.clone(),new T.Color(color)]);
  }
  function finishDetails(){
    for(const [type,items] of small){
      const mesh=new T.InstancedMesh(shapes[type],clay,items.length);
      items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
      mesh.receiveShadow=mesh.castShadow=true;scene.add(mesh);
    }
    small.clear();
  }

  // Recessed foot, gold wire inlay and stone edging of the display case.
  const shade=add(scene,new T.PlaneGeometry(28,28),new T.ShadowMaterial({opacity:.34}),0,-.56,.3);
  shade.rotation.x=-PI/2;shade.castShadow=false;
  box(root,ebony,8.22,.16,7.35,0,-.46,.35,.052);
  box(root,ebony,8.52,.36,7.62,0,-.26,.35,.045);
  for(const y of [-.388,-.144])box(root,brass,8.535,.012,7.635,0,y,.35);
  box(root,slate,8.55,.086,7.65,0,-.077,.35,.019);
  for(const s of sides){
    for(const [x,w] of [[4.02,.14],[3.91,.055]]){
      for(const yy of [-.036,.036])box(root,brass,w,.009,.008,x*s,-.267+yy,4.166);
      for(const xx of [-w/2,w/2])box(root,brass,.009,.08,.008,(x+xx)*s,-.267,4.166);
    }
    box(root,brass,1.15,.009,.008,3.31*s,-.267,4.166);
  }
  const planks=[cedar,cherry,wood(0xb27249),wood(0xa96945)];
  for(let n=0;n<30;n++){
    const z=-3.332+n*.254;
    box(root,pick(planks),6.68,.052,.251,0,-.026,z,.003);
    for(const s of sides)box(root,slate,.889,.061,.25,3.796*s,-.03,z,.006);
  }
  // Woven rug beneath the desks and along the reading aisle.
  box(root,0x15414a,5.21,.017,3.03,0,.009,.98,.007);
  for(const [margin,color] of [[0,0xcb9861],[.055,0xbb8d59],[.168,0x51817c]]){
    for(const s of sides){
      box(root,color,5.08-margin*2,.003,.011,0,.019,.98+s*(1.45-margin));
      box(root,color,.011,.003,2.9-margin*2,s*(2.54-margin),.019,.98);
    }
  }
  for(let i=-22;i<=22;i++)for(const s of sides)
    detail('block',i%2?0x3e8178:0xb38754,i*.106,.021,.98+s*1.34,.054,.002,.054,0,PI/4);

  // A double-curved, overlapping ceramic roof. Each tile has a concave
  // trough and rounded crest. The two runs are drawn as two indexed meshes.
  function roof(parent,length){
    const xyz=[],rgb=[],idx=[],count=Math.round(length/.14),unit=length/count;
    const lift=x=>.31*(abs(x)*2/length)**6;
    const ceramic=[0x415772,0x42536c,0x4b607a,0x354a61,0x50627d].map(c=>new T.Color(c));
    for(const s of sides)for(let row=0;row<7;row++)for(let tile=0;tile<count;tile++){
      const tint=pick(ceramic);
      const p=xyz.length/3;
      for(const k of [0,1,2]){
        const u=(row+[0,1.07,1.07][k])/7;
        for(let j=0;j<=8;j++){
          const x=(tile+j/8)*unit-length/2;
          const y=3.32+lift(x)+.62*Math.max(0,1-u)**1.68;
          xyz.push(x,y+.032*cos(j*PI/4)+(k===1?.023:0),s*(u*1.16));
          const gain=k===2?.49:.93+.07*cos(j*PI/4);
          rgb.push(tint.r*gain,tint.g*gain,tint.b*gain);
          if(k<2&&j<8){
            const a=p+k*9+j;
            idx.push(a,a+9,a+1,a+1,a+9,a+10);
          }
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(idx);g.computeVertexNormals();
    add(parent,g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.89}),0,0,0);
    for(let i=0;i<count;i++){
      const x=(i+.5)*unit-length/2;
      box(parent,walnut,unit*.52,.094,1.23,x,3.395+lift(x),.575).rotation.x=.264;
      cyl(parent,slate,.078,.078,unit*.99,x,3.95+lift(x),0,10).rotation.z=PI/2;
      cyl(parent,slate,.044,.044,.035,x,3.306+lift(x),1.175,10).rotation.x=PI/2;
    }
    for(const s of sides){
      const x=s*(length/2-.041);
      rod(parent,slate,.086,[x,4.195,0],[x+s*.115,4.365,0],.05);
    }
    box(parent,walnut,length,.15,.16,0,3.174,.794);
    box(parent,brass,length,.014,.017,0,3.172,.88);
  }
  const north=group(root,0,0,-2.67);
  roof(north,8.64);
  const west=group(root,-3.42,0,.45);
  west.rotation.y=PI/2;
  roof(west,5.95);
  function column(x,z){
    cyl(root,walnut,.093,.118,3.17,x,1.67,z,18);
    cyl(root,slate,.153,.18,.21,x,.105,z,12);
    for(const y of [.242,2.96,3.1])cyl(root,brass,.123,.123,.032,x,y,z,14);
    box(root,walnut,.38,.15,.32,x,3.09,z,.02);
    for(const s of sides)box(root,cherry,.12,.33,.1,x+s*.157,2.97,z).rotation.z=-s*.75;
  }
  for(const x of [-3.58,-1.62,1.62,3.58])column(x,-2.1);
  for(const z of [.43,2.83])column(-2.89,z);
  // Glowing paper panels behind open carved timber shutters.
  const vellum=luminous(0xe9b77d);
  function panels(parent,n,width,center=0){
    box(parent,ebony,n*width,.25,.12,center,.125,0);
    for(let i=0;i<n;i++){
      const x=(i-(n-1)/2)*width+center;
      box(parent,walnut,width-.013,3,.072,x,1.67,0);
      box(parent,cherry,width-.129,.56,.075,x,.594,.025,.014);
      box(parent,vellum,width-.098,2.10,.02,x,1.987,.052);
      for(const s of sides){
        box(parent,ebony,.027,2.13,.043,x+s*width*.21,1.987,.09);
        for(const y of [1.14,2.83]){
          box(parent,walnut,.027,.32,.045,x+s*width*.33,y,.087);
          box(parent,walnut,width*.14,.024,.042,x+s*width*.33,y,.09);
        }
      }
      for(let n=0;n<7;n++)box(parent,walnut,width-.077,n%3?.024:.046,.042,x,.949+n*.345,.09);
      box(parent,ebony,width-.08,.049,.043,x,1.987,.09).rotation.z=PI*.25;
      box(parent,ebony,width-.08,.049,.043,x,1.987,.09).rotation.z=-PI*.25;
    }
  }
  panels(west,6,.91);
  for(const s of sides){
    const shutter=group(north,2.724*s,0,0);
    shutter.rotation.y=-s*.11;
    panels(shutter,3,.78);
  }
  box(north,ebony,8.12,.12,.19,0,3.15,0);
  box(north,walnut,3.17,.46,.16,0,.23,0);
  ring(north,walnut,1.33,.079,0,1.79,.042);
  ring(north,brass,1.222,.018,0,1.79,.062);
  for(const s of sides){
    for(let k=0;k<7;k++){
      const x=1.49-k*.13, h=Math.min(1.2,1.29-Math.sqrt(Math.max(0,1.36**2-x*x)));
      box(north,walnut,.043,h,.058,x*s,3.08-h/2,.028);
      box(north,walnut,.043,h,.058,x*s,.498+h/2,.028);
    }
  }
  // Inner court bench, drawers, binders and scroll cases.
  function consoleTable(x,z,w){
    box(root,jade,w,.72,.56,x,.404,z,.026);
    box(root,walnut,w+.045,.07,.61,x,.787,z,.018);
    for(let i=0;i<4;i++){
      const xx=x+(i-1.5)*w/4;
      box(root,walnut,w/4-.017,.565,.03,xx,.418,z+.284,.008);
      box(root,cherry,w/4-.069,.517,.024,xx,.418,z+.303,.006);
      ball(root,brass,.032,.032,.028,xx,.479,z+.332);
    }
  }
  consoleTable(0,-2.06,2.44);
  const leaves=[0x60915b,0x2f7359,0x7aab56,0x4c893e,0x3c5945];
  function plant(x,y,z,size){
    const d=size;
    cyl(root,jade,.188*d,.121*d,.286*d,x,y+.143*d,z);
    cyl(root,brass,.193*d,.193*d,.025*d,x,y+.264*d,z);
    cyl(root,ebony,.167*d,.167*d,.021*d,x,y+.285*d,z);
    for(let j=0;j<34;j++){
      const a=j*2.4,r=rnd(.04,.18),h=rnd(.23,.47)-r*.71;
      detail('leaf',pick(leaves),x+r*d*sin(a),y+(.26+h*.72)*d,z+r*d*cos(a),
        .052*d,h*d,.018*d,Math.atan2(r,h)*1.62,a);
    }
  }
  function books(x,y,z,count){
    const spines=[0x833d2e,0x9d773c,0x44666c,0x603c34,0x2b4142,0xc5a57c];
    for(let i=0;i<count;i++){
      const h=rnd(.17,.277),xx=x+i*.047;
      detail('block',pick(spines),xx,y+h*.5,z,.044,h,.157);
      for(const yy of [h-.042,.034])detail('block',0xe1b776,xx,y+yy,z+.079,.04,.006,.003);
    }
  }
  books(-1.06,.823,-2.04,10);plant(.8,.82,-2.04,.91);
  for(const s of sides){
    plant(3.26*s,0,2.88,1.51);
    plant(2.31*s,0,-.68,.95);
  }

  // Pendant silk lanterns and the path lights in the front corners.
  const lanterns=[];
  for(const s of sides){
    const x=s*2.32,z=-.87,y=2.38;
    box(root,walnut,.109,.108,1.214,x,3.23,-1.36,.009);
    box(root,brass,.115,.113,.036,x,3.23,-.768);
    rod(root,walnut,.032,[x,3.43,-1.61],[x,3.285,-.969]);
    const lamp=group(root,x,y,z);
    cyl(lamp,ebony,.013,.013,.5,0,.552,0);
    ball(lamp,silk,.194,.292,.194,0,0,0);
    for(let n=-5;n<=5;n++){
      const r=.195*Math.sqrt(1-(n/6)**2);
      cyl(lamp,brass,r,r,.008,0,n*.048,0,24);
    }
    for(const sign of sides){
      cyl(lamp,ebony,.109,.11,.062,0,.294*sign,0);
      cyl(lamp,brass,.114,.114,.01,0,.27*sign,0);
    }
    ball(lamp,brass,.032,.047,.032,0,-.351,0);
    cyl(lamp,0xad3b24,.014,.037,.19,0,-.473,0,10);
    glow(lamp,0xff8935,0,0,.192,1.37,.61);
    lanterns.push(light(x,y,z,3.05,3.26));
    const marker=group(root,s*3.14,0,3.48);
    box(marker,slate,.37,.128,.37,0,.074,0,.031);
    box(marker,silk,.218,.321,.218,0,.293,0);
    for(const a of sides)for(const b of sides)
      box(marker,ebony,.027,.346,.027,a*.11,.293,b*.11);
    box(marker,ebony,.332,.054,.332,0,.473,0,.018);
    cyl(marker,slate,.074,.228,.103,0,.538,0,4).rotation.y=PI*.25;
    glow(marker,0xff973f,0,.29,.12,1,.55);
  }

  // Each pair of monitors is carried by a single adjustable brass spine.
  const width=1.30,height=width*9/16,z=.39;
  box(root,walnut,3.03,.113,1.16,0,.706,.428,.027);
  box(root,cedar,3.06,.045,1.178,0,.764,.428,.019);
  box(root,brass,3.026,.01,.018,0,.702,1.009);
  box(root,ebony,.108,1.681,.082,0,1.652,.252,.008);
  for(const s of sides)box(root,brass,.005,1.654,.006,s*.026,1.652,.295);
  box(root,brass,.052,.052,.01,0,1.675,.302).rotation.z=PI*.25;
  for(const s of sides){
    const x=s*.724;
    box(root,jade,.434,.632,.816,s*1.004,.343,.457,.028);
    for(let i=0;i<3;i++){
      box(root,walnut,.407,.17,.035,s*1.004,.181+i*.19,.869,.008);
      box(root,brass,.109,.021,.029,s*1.004,.209+i*.19,.903,.006);
    }
    box(root,iron,.457,.031,.397,x,.804,.233,.014);
    cyl(root,brass,.036,.046,1.39,x,1.515,.158);
    for(let row=0;row<2;row++){
      const y=row?1.269:2.078;
      box(root,iron,.28,.212,.163,x,y,.234,.024);
      box(root,ebony,width+.084,height+.083,.086,x,y,z-.055,.027);
      box(root,brass,width+.062,height+.061,.013,x,y,z-.017,.005);
      box(root,0x151a20,width+.052,height+.051,.011,x,y,z-.008,.004);
      box(root,teal,.037,.004,.003,x+.612,y-height/2-.014,z);
      screen(root,row*2+(s>0?1:0),width,height,x,y,z,'office');
    }
  }
  const mug=(x,y,z)=>{
    cyl(root,porcelain,.068,.055,.117,x,y+.064,z,24);
    cyl(root,0x6b381f,.058,.056,.007,x,y+.122,z,24);
    ring(root,new T.MeshStandardMaterial({color:porcelain}),.04,.009,x+.067,y+.074,z);
    cyl(root,jade,.095,.083,.012,x,y+.006,z,24);
  };
  mug(.565,.788,.768);
  plant(-.528,.787,.873,.205);
  for(const s of sides){
    const mouse=group(root,s*.877,.792,.902);
    mouse.rotation.y=-s*.96;
    ball(mouse,iron,.041,.032,.069,0,0,0);
    ball(mouse,brass,.005,.008,.016,0,.031,.021);
  }
  box(root,ebony,.454,.016,.266,0,.798,.776,.007);
  box(root,paper,.44,.019,.254,0,.811,.773,.006);
  box(root,cherry,.454,.009,.266,0,.825,.776,.004);
  rod(root,brass,.01,[-.1,.843,.801],[.128,.843,.727]);
  for(const s of sides)box(root,brass,.024,.008,.27,s*.169,.832,.776);
  // A drafting station in the rear corner completes the cutaway view.
  box(root,cedar,1.48,.076,.646,2.115,.75,-1.103,.019);
  for(const s of sides)for(const f of sides)
    box(root,walnut,.093,.714,.093,2.115+.62*s,.357,-1.103+.22*f);
  books(2.45,.788,-1.076,7);
  mug(1.62,.788,-1.041);

  // The figures are articulated at the neck and wrists. Fingers move in
  // alternating groups above physical keycaps, independently of the video.
  const people=[];
  function designer(x,z,yaw,coat,style){
    const body=group(root,x,0,z);
    body.rotation.y=yaw;
    const skin=style===1?0xe3a374:0xf1b68b,hair=[0x30212a,0x241d20,0x673428][style];
    const fabric=0x273444;
    box(body,jade,.47,.094,.46,0,.517,-.02,.041);
    box(body,jade,.433,.514,.096,0,.836,-.206,.047).rotation.x=-.106;
    cyl(body,iron,.044,.062,.327,0,.304,0);
    for(let i=0;i<5;i++){
      const dx=.274*cos(tau*i/5),dz=.274*sin(tau*i/5);
      rod(body,iron,.023,[0,.174,0],[dx,.093,dz]);
      ball(body,iron,.054,.057,.054,dx,.076,dz);
    }
    // An upright seated pose, feet below the desktop and arms reaching the keys.
    for(const s of sides){
      const r=.107*s;
      rod(body,fabric,.097,[r,.607,0],[r,.541,.34],.075);
      rod(body,fabric,.077,[r,.541,.34],[r,.136,.326],.06);
      ball(body,fabric,.078,.077,.075,r,.544,.339);
      ball(body,0x302326,.077,.06,.13,r,.089,.381);
      ball(body,paper,.078,.023,.133,r,.056,.38);
    }
    cyl(body,coat,.182,.206,.437,0,.857,.011);
    ball(body,coat,.232,.148,.177,0,1.056,.017);
    cyl(body,skin,.079,.083,.154,0,1.179,.028);
    cyl(body,paper,.105,.121,.058,0,1.148,.027);
    for(let j=0;j<4;j++)ball(body,brass,.011,.012,.009,0,1.07-j*.069,.198);
    const head=group(body,0,1.373,.073),eyes=[],hands=[];
    ball(head,skin,.187,.211,.178,0,0,.006);
    ball(head,hair,.214,.194,.201,0,.071,-.026);
    for(const s of sides){
      ball(head,skin,.046,.058,.035,.183*s,-.022,.003);
      ball(head,0xe58a6d,.033,.017,.009,.101*s,-.054,.149).rotation.y=s*.47;
      const eye=group(head,s*.072,-.015,.17);
      eye.rotation.y=s*.33;
      ball(eye,0x271b20,.013,.021,.007,0,0,0);
      ball(eye,ivory,.004,.004,.003,-.002,.006,.006);
      eyes.push(eye);
      ball(head,hair,.033,.006,.006,s*.07,.021,.17).rotation.z=-s*.14;
      if(style===1){
        ring(head,brass,.054,.004,s*.073,-.012,.189);
        rod(head,brass,.004,[s*.126,-.01,.189],[s*.191,0,.024]);
      }else{
        ball(head,brass,.015,.022,.015,s*.196,-.082,.033);
        ball(head,hair,.046,.112,.063,s*.169,.046,.062).rotation.x=-.1;
      }
    }
    if(style===1)rod(head,brass,.004,[-.019,-.006,.19],[.019,-.006,.19]);
    ball(head,skin,.015,.011,.016,0,-.048,.177);
    const smile=add(head,new T.TorusGeometry(.043,.004,5,15,1.24),
      new T.MeshStandardMaterial({color:0x793727}),0,-.045,.17);
    smile.rotation.z=-PI/2-.62;
    for(let i=-2;i<=2;i++){
      const a=i*.055;
      const fringe=ball(head,hair,.084,.068,.063,a,.127-.021*cos(i),.143-3.84*a*a);
      fringe.rotation.z=style===1?.45:.67;
      if(style===1)fringe.position.y+=.025-i*.016;
    }
    if(style!==1){
      ball(head,hair,.195,.245,.152,0,.012,-.105);
      ball(head,hair,.119,.11,.128,-.019,.234,-.119);
      rod(head,brass,.009,[-.196,.298,-.141],[.142,.19,-.141]);
      ball(head,0xb84435,.033,.033,.033,-.2,.299,-.141);
    }
    const keys=group(body,0,.802,.478);
    box(keys,iron,.412,.023,.164,0,0,0,.009);
    for(let j=0;j<4;j++)for(let i=0;i<13;i++){
      const cap=(j===0||i===0||i===12)?0x536366:porcelain;
      const lx=(i-6)*.029, lz=.478+(j-1.5)*.034;
      detail('block',cap,x+lx*cos(yaw)+lz*sin(yaw),.817,z+lz*cos(yaw)-lx*sin(yaw),.025,.012,.027,0,yaw);
    }
    for(const s of sides){
      const arm=s*.188,elbow=[arm,.858,.113],wrist=[s*.098,.86,.367];
      rod(body,coat,.084,[arm*.81,1.092,.023],elbow,.064);
      ball(body,coat,.065,.065,.067,...elbow);
      const cuff=[s*.112,.856,.333];
      rod(body,coat,.067,elbow,cuff,.047);
      rod(body,paper,.047,cuff,wrist,.044);
      const hand=group(body,...wrist);
      ball(hand,skin,.061,.028,.061,0,-.004,.049);
      for(let i=0;i<4;i++)ball(hand,skin,.013,.015,.045,(i-1.5)*.026,-.019,.097-.004*abs(i-1));
      ball(hand,skin,.02,.022,.033,-s*.05,-.012,.066);
      hands.push(hand);
    }
    for(const part of [...eyes,...hands,head]){
      batch(part);part.userData.moving=true;
    }
    people.push({head,hands,eyes,side:Math.sign(x),style});
  }
  designer(-1.712,.467,1.18,0xb85835,0);
  designer(1.712,.467,-1.18,0x356665,1);
  designer(1.983,-1.622,-.18,0xd59c49,2);

  // A flowering plum in the open side court. Branches are built in three
  // stages, so the clusters keep their depth as the viewer walks past.
  function limb(a,b,r){
    const d=v(...b).sub(v(...a)),length=d.length();
    const p=v(...a).addScaledVector(d,.5);
    detail('rod',0x523429,p.x,p.y,p.z,r,length,r,Math.acos(d.y/length),Math.atan2(d.x,d.z));
  }
  function plum(x,y,z,scale,flower){
    const point=(a,b,c)=>[x+a*scale,y+b*scale,z+c*scale];
    const trunk=[point(0,0,0),point(.13,.72,0),point(-.064,1.25,-.075),point(.019,1.8,.05)];
    for(let i=0;i<3;i++)rod(root,ebony,(.135-i*.024)*scale,trunk[i],trunk[i+1],(.111-i*.024)*scale);
    for(let j=0;j<11;j++){
      const a=j*2.4,r=rnd(.35,.93);
      const fork=point(sin(a)*r*.63,1.79+j*.076,cos(a)*r*.63);
      limb(trunk[j<3?1:j<7?2:3],fork,.037*scale);
      for(let i=-1;i<=1;i++){
        const b=a+i*.44;
        const tip=point(sin(b)*r,1.98+j*.076+rnd(0,.254),cos(b)*r);
        limb(fork,tip,.015*scale);
        for(let k=0;k<36;k++){
          const t=rnd(0,tau),d=.286*Math.sqrt(rnd());
          const px=tip[0]+scale*d*sin(t),pz=tip[2]+scale*d*cos(t);
          const py=tip[1]+scale*(rnd(.02,.19)-d*.54);
          detail('leaf',pick(leaves),px,py,pz,.044*scale,.101*scale,.015*scale,rnd(.63,1.75),t);
          if(flower&&k%3===0)detail('pebble',pick([0xffc1c3,0xf6a7ae,0xffddcc,0xcf7287]),
            px,py+.068*scale,pz,.044*scale,.033*scale,.043*scale,t);
        }
      }
    }
  }
  box(root,ebony,.773,.154,4.21,3.817,.077,.459,.022);
  box(root,slate,.096,.19,4.33,3.405,.095,.459,.015);
  box(root,slate,.096,.19,4.33,4.205,.095,.459,.015);
  for(let i=0;i<170;i++){
    const x=rnd(3.5,4.15),z=rnd(-1.614,2.528);
    detail('pebble',pick([0x678066,0x65857b,0x6a7675,0x9d947d,0x394a4b]),
      x,.16,z,rnd(.04,.132),rnd(.029,.11),rnd(.032,.139),rnd(),rnd());
    if(i%4===0)for(let k=0;k<7;k++)
      detail('leaf',pick(leaves),x,.248,z,.046,rnd(.105,.302),.016,rnd(.12,.96),k*.91);
  }
  plum(3.648,.136,.576,1.11,true);
  plum(.357,.19,-3.08,.91,false);
  // Bamboo stems and narrow leaves beside the book cabinet.
  for(let i=0;i<8;i++){
    const x=-3.146+rnd(-.105,.104),z=1.54+rnd(-.408,.408),height=rnd(1.58,2.85);
    detail('rod',0x6f9954,x,height/2,z,.022,height,.022);
    for(let j=0;j<8;j++){
      const y=height*(.16+j*.119);
      detail('rod',0x385740,x,y,z,.026,.026,.026);
      if(j<3)continue;
      const angle=rnd(0,tau),length=rnd(.152,.374);
      const px=x+length*sin(angle),pz=z+length*cos(angle);
      limb([x,y,z],[px,y+.159,pz],.007);
      for(let k=-3;k<=3;k++){
        const a=angle+k*.545;
        detail('leaf',pick(leaves),px+.092*sin(a),y+.128,pz+.092*cos(a),
          .035,.14,.006,rnd(1.42,2.31),a);
      }
    }
  }
  // Raised gold corners on the bookcase in the reading alcove.
  box(root,ebony,.429,1.458,1.392,-3.006,.743,-.978,.025);
  for(let j=0;j<4;j++){
    const y=.146+.324*j;
    box(root,cherry,.498,.054,1.44,-2.973,y,-.978,.009);
    for(let i=0;i<21;i++){
      const h=rnd(.18,.285),z=-1.59+i*.058;
      detail('block',pick([0x8a3a2d,0x765b45,0x886337,0x1e534a,0x496586]),-2.751,y+.024+h/2,z,.16,h,.054);
      detail('block',0xe2b969,-2.668,y+.048,z,.005,.006,.052);
    }
  }
  plant(-2.96,1.473,-1.242,.81);
  finishDetails();
  batch(root);
  return {
    eye:[0,1.684,3.712],target:[0,1.592,.39],
    farEye:[3.26,7.84,13.88],farTarget:[0,1.31,.25],walk:[-2.59,2.59,1.22,3.92],
    tick(t){
      people.forEach(({head,hands,eyes,side,style},i)=>{
        const a=t*.74+2.58*i;
        head.rotation.y=(style===2?.12:side*.14)+.095*sin(a);
        head.rotation.x=.113+.082*sin(1.73*a)+.014*cos(a*7);
        head.rotation.z=.032*cos(a*.78);
        const blink=Math.max(.06,Math.min(1,abs((t+i*.53)%3.76-1.2)*14));
        for(const eye of eyes)eye.scale.y=blink;
        hands.forEach((hand,k)=>{hand.rotation.x=.029+.123*sin(t*(10+i)+k*2.76+i);});
      });
      lanterns.forEach((lamp,i)=>{lamp.intensity=3.06+.063*sin(t*2.7+i);});
      deskLamp.intensity=2.08+.035*cos(t*.85);
    },
  };
}
