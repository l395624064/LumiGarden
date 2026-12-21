// A cutaway night watch room. Coordinates are in metres. The open sides
// face +Z and +X, with the display glass just in front of the walnut rack.
export function monitor({T,scene,screen,box:makeBox,ball,cyl:makeCylinder,group,glow,wood,batch}){
  const room=group(scene);
  room.name='听松 · 夜间值守室';
  const pi=Math.PI, tau=pi*2;
  let seed=7163;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const paint=(color,roughness=.68,metalness=.08)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const lit=color=>new T.MeshBasicMaterial({color});
  // Unit geometry keeps the miscellaneous rods, planks and instrument parts
  // in the same instance batches even when each one has a different length.
  function box(parent,finish,w,h,d,x,y,z,r=0){
    if(r)return makeBox(parent,finish,w,h,d,x,y,z,r);
    const mesh=makeBox(parent,finish,1,1,1,x,y,z);
    mesh.scale.set(w,h,d);return mesh;
  }
  function cyl(parent,finish,top,base,h,x,y,z,n=16){
    if(top!==base)return makeCylinder(parent,finish,top,base,h,x,y,z,n);
    const mesh=makeCylinder(parent,finish,1,1,1,x,y,z,n);
    mesh.scale.set(top,h,top);return mesh;
  }
  const walnut=wood(0x84442b),chestnut=wood(0x562b23),rose=wood(0xa15732),ebony=wood(0x311e20);
  const gold=paint(0xcf9052,.39,.53),bronze=paint(0x955832,.45,.43),iron=paint(0x182733,.53,.4);
  const jade=paint(0x346266,.48,.2),jadeEdge=paint(0x65908e,.45,.27),ink=paint(0x0c161e);
  const slate=paint(0x354360),tile=paint(0x283856),paper=paint(0xffda9b),vermilion=paint(0xa63120);
  const amber=lit(0xffb94e),linen=lit(0xffdb90),aqua=lit(0x79f6da),glass=lit(0x294858);
  const oak=[0x6e4130,0x824833,0x78412c].map(v=>wood(v));
  const point=(color,power,radius,x,y,z)=>{
    const lamp=new T.PointLight(color,power,radius,1.6);
    lamp.position.set(x,y,z);scene.add(lamp);return lamp;
  };
  const turn=(mesh,angle)=>{mesh.rotation.z=angle;return mesh;};
  const disc=(p,m,r,d,x,y,z,n=16)=>{
    const mesh=cyl(p,m,r,r,d,x,y,z,n);mesh.rotation.x=pi/2;return mesh;
  };
  const rod=(p,m,r,a,b,segments=8)=>{
    const start=new T.Vector3(...a),end=new T.Vector3(...b),delta=end.clone().sub(start);
    const middle=start.lerp(end,.5);
    const mesh=cyl(p,m,r,r,delta.length(),middle.x,middle.y,middle.z,segments);
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
    return mesh;
  };

  scene.background=new T.Color(0x233554);
  scene.fog=new T.Fog(0x233554,10.8,23);
  scene.add(new T.HemisphereLight(0xb5dafe,0x856477,1.22));
  const moon=new T.DirectionalLight(0xa3caff,1.95);
  moon.position.set(3.8,7,4.8);
  moon.castShadow=true;
  Object.assign(moon.shadow.camera,{left:-5,right:5,bottom:-5,top:5,near:.25,far:18});
  moon.shadow.camera.updateProjectionMatrix();
  moon.shadow.mapSize.set(1024,1024);
  moon.shadow.normalBias=.009;moon.shadow.bias=-.00025;
  scene.add(moon);
  const reflected=point(0x7ce5ff,1.35,3.45,0,1.52,-.69);

  // Small contact shadows and light pools sit on the receiving surfaces.
  const pixels=new Uint8Array(64*64*4);
  for(let i=0;i<4096;i++){
    const d=Math.hypot(i%64-31.5,Math.floor(i/64)-31.5)/32;
    pixels.set([255,255,255,Math.round(255*Math.max(0,1-d*d)**3)],i*4);
  }
  const falloff=new T.DataTexture(pixels,64,64);
  falloff.magFilter=T.LinearFilter;falloff.needsUpdate=true;
  const shadow=new T.MeshBasicMaterial({map:falloff,color:0x0c0910,opacity:.65,depthWrite:false,transparent:true});
  const radiance=new T.MeshBasicMaterial({map:falloff,color:0xff9d32,opacity:.47,depthWrite:false,transparent:true,blending:T.AdditiveBlending});
  const plane=new T.PlaneGeometry(1,1);
  function pool(parent,x,y,z,w,d,mat=shadow){
    const patch=new T.Mesh(plane,mat);patch.rotation.x=-pi/2;patch.scale.set(w,d,1);
    patch.position.set(x,y,z);parent.add(patch);
  }

  // The thin gold key-fret inlays on the plinth continue around the sides.
  box(room,0x162339,50,.04,50,0,-.45,0);
  box(room,ebony,6.66,.34,5.63,0,-.21,.35,.045);
  for(const y of [-.337,-.096])box(room,gold,6.67,.014,5.65,0,y,.35);
  box(room,walnut,6.71,.084,5.69,0,-.058,.35,.022);
  for(const side of [-1,1]){
    const corner=group(room,side*3.08,-.216,3.177);
    corner.rotation.z=side<0?pi:0;
    for(const [w,h,x,y] of [[.64,.014,-.18,.048],[.014,.104,.13,0],[.21,.014,.032,-.044],
      [.014,.067,-.068,-.017],[.127,.014,-.014,.008],[.014,.035,.041,0]])
      box(corner,gold,w,h,.008,x,y,0);
    turn(box(corner,gold,.055,.055,.012,-.56,.05,0),pi/4);
  }
  for(let j=0;j<24;j++){
    const z=-2.34+j*.234;
    const joint=(j%3-1)*1.06+rand()*.11;
    for(const [l,r] of [[-3.28,joint],[joint,3.28]])
      box(room,oak[j%3],r-l-.006,.036,.229,(r+l)/2,-.018,z);
  }

  // Woven indigo carpet with a bronze geometric border and a central flower.
  const carpet=group(room,.03,.008,1.046);
  const wool=paint(0x294651,.96),thread=paint(0xb47a48,.92),trim=paint(0x6e4036,.92);
  box(carpet,trim,3.94,.015,2.32,0,0,0,.007);
  box(carpet,wool,3.86,.014,2.244,0,.005,0);
  for(const side of [-1,1]){
    for(const inset of [0,.056]){
      box(carpet,thread,3.78-inset*2,.004,.013,0,.016,side*(1.078-inset));
      box(carpet,thread,.013,.004,2.16-inset*2,side*(1.888-inset),.016,0);
    }
    for(let j=-13;j<=13;j++)box(carpet,thread,.092,.007,.016,side*1.993,.005,j*.08);
    for(const sign of [-1,1]){
      const motif=group(carpet,side*1.665,.019,sign*.852);
      motif.rotation.y=pi/4;
      for(const d of [.16,.235])for(const s of [-1,1]){
        box(motif,thread,d,.006,.011,0,0,s*d/2);
        box(motif,thread,.011,.006,d,s*d/2,0,0);
      }
    }
  }
  for(let i=0;i<8;i++){
    const petal=group(carpet,0,.018,.19);petal.rotation.y=i*pi/4;
    ball(petal,trim,.084,.005,.195,0,0,.233);
    ball(petal,thread,.031,.005,.086,0,.004,.218);
  }
  pool(room,0,-.428,.35,12.8,11.6);
  pool(room,-.21,.038,.132,1.64,1.13);
  pool(room,2.68,.005,-1.184,1.53,1.09);
  pool(room,-2.646,.005,1.536,1.34,.94);

  // Mortised posts, plaster spandrels, deep indigo ridged tile eaves.
  box(room,0x9d8b72,6.3,3.36,.14,0,1.68,-2.24);
  const post=(x,z)=>{
    box(room,chestnut,.15,3.47,.15,x,1.735,z,.012);
    for(const y of [.13,2.98,3.21]){
      box(room,walnut,.195,.09,.195,x,y,z);
      box(room,gold,.197,.012,.197,x,y+.022,z);
    }
    box(room,slate,.23,.15,.23,x,.075,z,.018);
  };
  for(const x of [-3.13,-2.12,2.12,3.13])post(x,-2.08);
  for(const z of [-.12,1.92])post(-3.13,z);
  function eaves(x,z,width,angle){
    const e=group(room,x,3.23,z);e.rotation.y=angle;
    box(e,walnut,width,.17,.21,0,-.054,0);
    box(e,gold,width,.021,.23,0,-.133,0);
    const pitch=.43;
    for(const side of [-1,1]){
      const slope=group(e,0,.235,side*.246);
      slope.rotation.x=pitch*side;
      box(slope,tile,width+.19,.07,.63,0,0,0);
      const count=Math.ceil(width/.125);
      for(let i=0;i<=count;i++){
        const px=(i/count-.5)*(width+.14);
        const y=.032+.083*Math.pow(Math.abs(2*i/count-1),9);
        const barrel=cyl(slope,slate,.043,.043,.67,px,y,0,10);
        barrel.rotation.x=pi/2;
        disc(slope,tile,.052,.033,px,y,side*.335,10);
        if(side===1&&i%2===0)disc(slope,slate,.023,.035,px,y,side*.341,8);
      }
      for(const offset of [-.16,0,.16])box(slope,slate,width+.2,.018,.025,0,.036,offset);
    }
    box(e,tile,width+.32,.139,.165,0,.395,0,.02);
    for(const side of [-1,1]){
      turn(box(e,slate,.35,.127,.185,side*(width/2+.135),.447,0,.025),side*.35);
      for(let i=0;i<3;i++)box(e,walnut,.37-i*.065,.074,.15+i*.09,side*(width/2-.27),i*.068-.24,.08);
    }
  }
  eaves(0,-2.11,6.33,0);
  eaves(-3.16,-.02,4.03,-pi/2);
  // Side windows. Multiple layers of muntins and staggered bamboo silhouettes
  // give the frosted panes depth when walking around the console.
  const windows=group(room,-3.17,0,-.09);
  windows.rotation.y=pi/2;
  const bamboo=paint(0x1d4c4e);
  for(const x of [-1,1]){
    box(windows,walnut,1.97,.68,.12,x,.34,0);
    box(windows,iron,1.85,.46,.035,x,.35,.07);
    box(windows,glass,1.91,2.47,.04,x,1.91,-.035);
    for(let j=0;j<6;j++){
      const px=x+(rand()-.5)*1.45,lean=(rand()-.5)*.38;
      rod(windows,bamboo,.012,[px,.69,.014],[px+lean,3.06,.014]);
      for(let i=0;i<5;i++){
        const y=.83+rand()*2.1,sign=rand()>.5?1:-1;
        turn(ball(windows,bamboo,.026,.144,.013,px+lean*(y-.69)/2.37+sign*.09,y,.03),sign*.96);
      }
    }
    for(let i=0;i<7;i++)box(windows,chestnut,.036,2.45,.054,x-.87+i*.29,1.91,.073);
    for(const y of [.67,.89,1.02,2.72,2.85,3.10])box(windows,chestnut,1.97,.045,.085,x,y,.092);
    for(let i=0;i<6;i++)turn(box(windows,walnut,.187,.187,.058,x-.725+i*.29,2.61,.096),pi/4);
  }
  for(const side of [-1,1]){
    const wing=group(room,side*2.62,0,-2.1);
    box(wing,iron,.92,3.12,.12,0,1.56,0);
    for(let j=-3;j<=3;j++)box(wing,walnut,.055,2.99,.105,j*.112,1.57,.085);
    for(const y of [.33,.66,1.03,2.89,3.09])box(wing,chestnut,.98,.06,.148,0,y,.128);
    for(let j=0;j<3;j++){
      const frame=group(wing,0,1.35+j*.45,.166);
      frame.rotation.z=pi/4;
      for(const sign of [-1,1]){
        box(frame,bronze,.265,.025,.038,0,sign*.12,0);
        box(frame,bronze,.025,.265,.038,sign*.12,0,0);
      }
      box(frame,gold,.067,.067,.052,0,0,.007);
    }
  }

  // Three rows of recessed glass. The raised metal inset and walnut mullions
  // stay behind the screen plane, including at oblique viewing angles.
  const rack=group(room,0,0,-1.42);
  box(rack,chestnut,4.25,2.08,.49,0,1.95,-.31,.038);
  box(rack,walnut,4.355,.137,.52,0,2.991,-.245,.02);
  for(const y of [2.951,3.028])box(rack,bronze,4.284,.007,.009,0,y,.017);
  for(const x of [-2.02,-1.04,0,1.04,2.02]){
    turn(box(rack,gold,.065,.065,.011,x,2.989,.021),pi/4);
    turn(box(rack,jade,.034,.034,.011,x,2.989,.028),pi/4);
  }
  for(const y of [.996,1.632,2.268,2.904]){
    box(rack,rose,4.19,.046,.48,0,y,-.255,.009);
    box(rack,gold,4.17,.005,.015,0,y+.011,-.01);
  }
  for(let col=-2;col<=2;col++){
    box(rack,walnut,.038,1.92,.055,col*1.04,1.95,-.027);
    box(rack,bronze,.008,1.92,.006,col*1.04,1.95,.004);
  }
  const standby=lit(0x71d9c6);
  const standbyHue=standby.color.clone();
  for(let index=0;index<12;index++){
    const x=(index%4-1.5)*1.04,y=2.586-Math.floor(index/4)*.636;
    const monitor=group(rack,x,y,0);
    box(monitor,jade,1.005,.596,.42,0,0,-.22,.018);
    box(monitor,jadeEdge,.984,.565,.022,0,.008,-.009,.009);
    box(monitor,ink,.977,.558,.023,0,.009,-.005,.009);
    const consoleY=-.282;
    for(let j=0;j<10;j++)box(monitor,ink,.009,.014,.009,.197+j*.014,consoleY,-.004);
    for(let j=0;j<2;j++)disc(monitor,gold,.011,.01,.377+j*.036,consoleY,-.003,10);
    disc(monitor,standby,.007,.01,.457,consoleY,-.003,8);
    box(monitor,bronze,.083,.011,.007,-.423,consoleY,-.004);
    screen(monitor,index,.954,.536625,0,.01,.009,'monitor');
  }
  // The pair of silk pendant lights flank the wall outside all display areas.
  function lantern(x){
    const p=group(room,x,2.462,-1.414);
    rod(p,bronze,.019,[0,.677,-.7],[0,.677,.025]);
    rod(p,iron,.009,[0,.314,0],[0,.69,0]);
    const silk=new T.MeshStandardMaterial({color:0xffbd6c,emissive:0xff852b,emissiveIntensity:1.12,roughness:.85});
    ball(p,silk,.142,.269,.142,0,0,0);
    for(let j=-5;j<=5;j++){
      const y=j*.045,r=.143*Math.sqrt(1-(y/.271)**2);
      cyl(p,bronze,r,r,.004,0,y,0,20);
    }
    for(const sign of [-1,1]){
      cyl(p,chestnut,.096,.096,.044,0,sign*.244,0);
      cyl(p,gold,.096,.096,.009,0,sign*.253,0);
    }
    ball(p,vermilion,.027,.033,.027,0,-.287,0);
    cyl(p,vermilion,.013,.027,.136,0,-.377,0);
    glow(p,0xff9335,0,0,.13,.76,.53);
    point(0xff9942,1.48,1.94,x,2.4,-1.27);
  }
  lantern(-2.283);lantern(2.283);

  // Walnut console, angled switch panels, faders, VU meters and bakelite dials.
  box(room,chestnut,4.22,.98,.52,0,.49,-1.77,.024);
  for(const s of [-1,1]){
    box(room,walnut,.88,.75,1.05,s*1.56,.375,-.982,.028);
    for(let i=0;i<3;i++){
      box(room,rose,.798,.205,.027,s*1.56,.14+i*.237,-.455,.009);
      box(room,bronze,.19,.025,.056,s*1.56,.172+i*.237,-.416,.007);
    }
  }
  box(room,walnut,4.41,.114,1.324,0,.735,-.985,.026);
  box(room,gold,4.316,.009,.012,0,.74,-.323);
  box(room,iron,4.01,.073,.423,0,.822,-1.213,.016);
  const bank=group(room,0,.855,-1.175);
  bank.rotation.x=.358;
  box(bank,jade,3.984,.082,.448,0,0,0,.024);
  for(const s of [-1,1]){
    box(bank,iron,1.244,.02,.369,s*1.28,.048,0,.009);
    for(let i=0;i<9;i++){
      const x=s*(.73+i*.081);
      box(bank,ink,.018,.009,.21,x,.061,-.003);
      box(bank,i%4?paper:vermilion,.048,.028,.04,x,.081,(rand()-.5)*.173,.006);
      box(bank,i%3?aqua:amber,.025,.007,.012,x,.065,-.14);
    }
    for(let i=0;i<3;i++){
      const x=s*(1.53+i*.123);
      cyl(bank,gold,.048,.052,.012,x,.067,-.06);
      cyl(bank,jade,.039,.043,.046,x,.095,-.06);
      box(bank,paper,.007,.004,.033,x,.12,-.066);
      box(bank,i===1?vermilion:amber,.074,.026,.067,x,.078,.086,.008);
    }
    box(bank,ink,.436,.06,.278,s*.261,.072,-.025,.014);
    box(bank,linen,.377,.011,.197,s*.261,.106,-.026);
    for(let i=0;i<13;i++){
      const x=s*.261+(i-6)*.025;
      box(bank,i>9?vermilion:iron,.005,.006,i%3?.017:.033,x,.114,-.079);
    }
    rod(bank,vermilion,.006,[s*.261,.116,.059],[s*.213,.116,-.069]);
  }
  box(room,iron,1.11,.036,.34,0,.819,-.665,.016);
  for(let j=0;j<4;j++)for(let i=0;i<14;i++){
    if(j===3&&i>3&&i<10)continue;
    box(room,i===13?vermilion:i<2?jadeEdge:paper,.061,.023,.061,(i-6.5)*.074,.848,-.779+j*.074,.004);
  }
  box(room,paper,.427,.023,.061,0,.848,-.557,.004);
  const log=group(room,-.935,.803,-.664);
  log.rotation.y=.165;
  box(log,vermilion,.431,.025,.328,0,0,0,.006);
  for(const s of [-1,1]){
    box(log,paper,.2,.012,.309,s*.104,.017,0);
    for(let i=0;i<8;i++)box(log,bronze,.15-rand()*.038,.001,.002,s*.102,.024,-.111+i*.029);
  }
  rod(log,jade,.009,[.185,.039,-.097],[.118,.039,.164]);
  const cup=group(room,.93,.793,-.58);
  cyl(cup,paper,.066,.047,.15,0,.075,0,24);
  cyl(cup,jade,.063,.055,.06,0,.081,0,24);
  cyl(cup,paper,.071,.071,.014,0,.151,0,24);
  cyl(cup,ebony,.061,.061,.005,0,.158,0,24);
  pool(room,.925,.796,-.58,.31,.248);
  pool(room,1.97,.796,-.637,.542,.414);
  pool(room,-.939,.796,-.666,.704,.489);
  pool(room,-1.728,.796,-.625,.561,.454);
  const lamp=group(room,-1.767,.796,-.625);
  lamp.scale.set(.875,.79,.875);
  cyl(lamp,bronze,.123,.135,.043,0,.022,0,24);
  rod(lamp,gold,.013,[0,.033,0],[-.123,.416,-.074]);
  rod(lamp,gold,.013,[-.123,.416,-.074],[-.079,.531,-.074]);
  disc(lamp,bronze,.035,.046,-.123,.416,-.074);
  const shade=group(lamp,-.07,.476,-.068);shade.rotation.z=.32;
  cyl(shade,jade,.073,.155,.147,0,0,0,24);
  cyl(shade,gold,.157,.157,.011,0,-.07,0,24);
  cyl(shade,linen,.151,.151,.009,0,-.079,0,24);
  glow(lamp,0xffb555,-.023,.36,-.046,.39,.48);
  point(0xffae57,.58,1.43,-1.696,1.059,-.63);

  const seat=group(room,-.21,0,.118);
  seat.rotation.y=-.18;
  for(let j=0;j<5;j++){
    const base=group(seat);base.rotation.y=tau*j/5;
    rod(base,iron,.024,[0,.152,0],[.29,.085,0]);
    disc(base,ink,.045,.066,.284,.047,0);
  }
  cyl(seat,bronze,.044,.051,.334,0,.28,0);
  box(seat,chestnut,.6,.105,.525,0,.455,0,.048);
  box(seat,jade,.563,.103,.492,0,.521,0,.049);
  for(const s of [-1,1]){
    rod(seat,walnut,.029,[s*.22,.453,.204],[s*.24,1.03,.295]);
    box(seat,walnut,.062,.065,.385,s*.307,.727,.038,.025);
    rod(seat,bronze,.018,[s*.291,.489,-.078],[s*.307,.723,-.078]);
  }
  const cushion=group(seat,0,.899,.262);
  cushion.rotation.x=.153;
  box(cushion,walnut,.598,.392,.086,0,0,0,.04);
  box(cushion,jade,.547,.335,.109,0,0,0,.051);
  for(let i=-1;i<=1;i++)disc(cushion,bronze,.012,.006,i*.105,0,.054);

  // Discrete folded leaves and branching trunks, with a deliberately
  // asymmetric canopy. A deterministic seed keeps the framing reproducible.
  const foliage=[0x315a45,0x517b43,0x729848,0x477456].map(c=>paint(c));
  for(const m of foliage){m.side=T.DoubleSide;m.vertexColors=true;}
  const blade=new T.BufferGeometry(),positions=[],indices=[],colors=[];
  for(let i=0;i<=6;i++){
    const u=i/6,r=Math.sin(u*pi)**.71;
    for(const side of [-1,0,1]){
      positions.push(side*r+.15*u*u,.29*side**2*r+.52*r-.24*u,2*u-1);
      colors.push(.52+.78*u,.64+.65*u,.48+.37*u);
    }
    if(i<6)for(const q of [3*i,3*i+1])indices.push(q,q+3,q+1,q+1,q+3,q+4);
  }
  blade.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  blade.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  blade.setIndex(indices);blade.computeVertexNormals();
  function plant(x,y,z,scale){
    const pot=group(room,x,y,z);
    pot.scale.setScalar(scale);
    cyl(pot,jade,.215,.148,.263,0,.132,0,24);
    cyl(pot,gold,.225,.224,.022,0,.255,0,24);
    cyl(pot,ebony,.204,.195,.017,0,.271,0,24);
    for(let i=0;i<9;i++){
      const a=i*2.399,len=.14+rand()*.22,h=.57+rand()*.385;
      const tip=[Math.cos(a)*len,h,Math.sin(a)*len];
      const elbow=[tip[0]*.33,.365+rand()*.122,tip[2]*.33];
      rod(pot,ebony,.013,[0,.261,0],elbow);
      rod(pot,bamboo,.009,elbow,tip);
      for(let j=0;j<13;j++){
        const k=rand(),b=a+(j%2?-1:1)*(.54+rand()*.8);
        const leaf=new T.Mesh(blade,foliage[(i+j)%4]);
        leaf.castShadow=leaf.receiveShadow=true;pot.add(leaf);
        leaf.scale.set(.038,.052,.114+.03*k);
        leaf.position.set(
          elbow[0]*(1-k)+tip[0]*k+Math.cos(b)*.082,
          elbow[1]*(1-k)+tip[1]*k+.041,
          elbow[2]*(1-k)+tip[2]*k+Math.sin(b)*.082);
        leaf.rotation.order='YXZ';leaf.rotation.y=pi/2-b;leaf.rotation.x=-.34-rand()*.49;
      }
    }
  }
  plant(1.966,.793,-.636,.53);
  plant(2.68,0,-1.184,1.62);
  plant(-2.646,0,1.536,1.326);
  const sideTable=group(room,-2.637,0,-.318);
  box(sideTable,chestnut,.562,.633,1.476,0,.317,0,.016);
  box(sideTable,rose,.638,.064,1.548,0,.66,0,.015);
  for(let j=0;j<11;j++){
    const book=box(sideTable,[jade,vermilion,walnut,slate][j%4],.357,.355+rand()*.109,.077,.118,.352,(j-5)*.102);
    book.rotation.x=(rand()-.5)*.12;
  }
  plant(-2.628,.696,.135,.713);
  // A low lip and two foot-lights complete the edges of the miniature.
  for(const s of [-1,1]){
    box(room,chestnut,.093,.088,5.42,s*3.265,.022,.33);
    const lamp=group(room,s*2.94,0,2.56);
    box(lamp,slate,.236,.107,.236,0,.054,0,.016);
    box(lamp,linen,.161,.197,.161,0,.185,0,.008);
    for(const a of [-1,1])for(const b of [-1,1])box(lamp,iron,.016,.21,.016,.08*a,.185,.08*b);
    box(lamp,bronze,.218,.034,.218,0,.295,0,.008);
    glow(lamp,0xff9d3e,0,.199,.099,.68,.49);
    pool(lamp,0,.006,0,1.46,1.46,radiance);
  }
  batch(room);
  return {
    eye:[0,1.72,2.62],target:[0,1.70,-1.42],
    farEye:[5.65,6.82,9.82],farTarget:[0,.76,.31],
    walk:[-2.23,2.23,.635,2.935],
    tick(t){
      reflected.intensity=1.32+.07*Math.sin(t*1.74)+.026*Math.sin(t*3.85);
      standby.color.copy(standbyHue).multiplyScalar(.69+.17*Math.sin(t*2));
    }
  };
}
