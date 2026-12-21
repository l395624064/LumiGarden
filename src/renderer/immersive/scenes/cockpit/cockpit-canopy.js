// The original elevation contains the seated pilot. Only the pilot model
// should carry that artwork: exposing a recess as a sleeve moves must reveal
// the fixed control well beneath it. This small secondary map is mirrored
// across the console and leaves the instruments and original atlas intact.
export function consoleSkin({skin,texture}){
  const lining=texture(512,c=>{
    c.canvas.height=448;
    c.translate(0,-512);
    const cut=new Path2D('M115 950 L144 857 Q158 822 183 792 L199 764 L209 704 '+
      'L230 674 L236 645 L242 604 L248 582 L282 543 L299 532 L328 525 '+
      'L353 524 L377 542 L374 548 L354 544 L340 552 L336 580 L344 607 '+
      'L372 608 Q399 616 400 641 L390 657 L397 676 L382 710 L356 716 '+
      'L347 745 L337 812 L330 861 L348 883 L373 933 L378 950 Z');
    const recess=c.createLinearGradient(225,541,298,945);
    for(const [p,v] of [[0,'#191821'],[.38,'#0d0e16'],[.69,'#161722'],[1,'#090b12']])recess.addColorStop(p,v);
    c.fillStyle=recess;c.fill(cut);
    c.clip(cut);
    // Ribs on the inner wall of the control well, in shadow below the stick.
    for(let i=0;i<7;i++){
      const y=734+i*28;
      c.fillStyle='#1f1e29';c.fillRect(123,y,234,3);
      c.fillStyle='#090a11';c.fillRect(123,y+3,234,8);
    }
  });
  const m=skin.clone();
  m.uniforms={lining:{value:lining}};
  m.onBeforeCompile=shader=>{
    skin.onBeforeCompile(shader);
    shader.uniforms.lining=m.uniforms.lining;
    shader.fragmentShader='uniform sampler2D lining;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`
        #include <color_fragment>
        vec2 pixel=atlasUV.xy/atlasUV.z;
        pixel=vec2(1672.*min(pixel.x,1.-pixel.x),941.*(1.-pixel.y));
        if(pixel.y>=512. && pixel.x<512.){
          vec4 base=texture2D(lining,vec2(pixel.x/512.,(960.-pixel.y)/448.));
          diffuseColor.rgb=mix(diffuseColor.rgb,base.rgb,base.a);
        }
        // Upper edges of both knees and the lap restraint in the lower trim.
        float px=1672.*atlasUV.x/atlasUV.z;
        if((pixel.y>846. && pixel.x>501. && pixel.x<608.) ||
           (px>694. && px<970. && pixel.y>min(909.,min(868.+.26*(px-694.),862.+.29*(970.-px))))){
          diffuseColor.rgb=vec3(.004,.0045,.008);
        }
      `);
  };
  return m;
}

// The canopy surrounds the fixed pilot. Its two forward forks separate the
// windscreen, quarter lights and side windows. All windows are real openings.
export function canopy({T,scene,group,box,cyl,glow,batch,action,at,panel,skin,texture,lining}){
  const structure=group(scene),shell=group(scene),lights=group(shell);
  const joints=group(shell);
  shell.name='驾驶舱 · 舱盖与侧舷';
  const hood=skin.clone();
  hood.onBeforeCompile=skin.onBeforeCompile;
  const tint=skin.color.clone();
  const alloy=texture(256,(c,n)=>{
    const g=c.createLinearGradient(0,0,62,n);
    g.addColorStop(0,'#ededff');g.addColorStop(.61,'#c2c1d0');g.addColorStop(1,'#eff2ff');
    c.fillStyle=g;c.fillRect(0,0,n,n);
    for(let i=0;i<2800;i++){
      c.fillStyle=i%3?'#37243130':'#ffffff69';
      c.fillRect((i*79.182)%n,(i*i*7.1128)%n,1+i%5,.7);
    }
    c.lineWidth=2;
    for(const [k,color] of [[1,'#161421'],[3,'#f5dabc'],[9,'#6d6874']]){
      c.strokeStyle=color;c.strokeRect(k,k,n-2*k,n-2*k);
    }
    for(const x of [18,238])for(const y of [18,238]){
      c.fillStyle='#524954';c.beginPath();c.arc(x,y,4,0,Math.PI*2);c.fill();
      c.fillStyle='#d6b8a8';c.fillRect(x-2,y+1,4,1);
    }
  });
  alloy.anisotropy=4;
  const solid=(color,roughness=.6,metalness=.31)=>new T.MeshStandardMaterial({
    color,roughness,metalness,map:alloy,emissive:0x23232e,emissiveMap:alloy
  });
  const unlit=color=>new T.MeshBasicMaterial({color,toneMapped:false});
  const ink=unlit(0x100f17),rubber=solid(0x201d26,.87,.04),plate=solid(0x37313e);
  const inset=solid(0x26232d),rim=solid(0x70574b,.45),silver=solid(0xa89282,.36,.52);
  const conduit=solid(0x322638,.48,.25),fastener=solid(0x633941),handle=solid(0x473e48);
  const amber=unlit(0xffcb85),teal=unlit(0x58b5b6),blue=unlit(0x587a94),red=unlit(0xa84c3c);
  // The window corner castings catch the sunset on their rolled edges.
  // These are outside the front elevation and have their own UVs.
  const casting=new T.MeshBasicMaterial({side:T.DoubleSide,map:texture(256,(c,n)=>{
    const g=c.createLinearGradient(0,0,n,n*.14);
    for(const [at,col] of [[0,'#100e18'],[.08,'#403946'],[.12,'#64505a'],[.15,'#3a3340'],
      [.55,'#292838'],[.81,'#282535'],[.9,'#684f49'],[.92,'#b68264'],[.94,'#493238'],[1,'#211d2b']]){
      g.addColorStop(at,col);
    }
    c.fillStyle=g;c.fillRect(0,0,n,n);
    const shade=c.createLinearGradient(0,0,0,n);
    for(const [at,col] of [[0,'#ffbb8052'],[.12,'#f29b5911'],[.4,'#44293900'],[1,'#09081591']]){
      shade.addColorStop(at,col);
    }
    c.fillStyle=shade;c.fillRect(0,0,n,n);
    for(let i=0;i<6100;i++){
      c.fillStyle=i%3?'#15111b41':'#f4b68220';
      c.fillRect(i*47.23%n,i*i*7.861%n,1+i%5,.74);
    }
  })});
  const gasket=new T.MeshBasicMaterial({color:0x100f18,side:T.DoubleSide});
  const copper=new T.MeshBasicMaterial({color:0x986552,side:T.DoubleSide});
  const edgeLight=new T.MeshBasicMaterial({color:0xffce8c,side:T.DoubleSide});
  const shadow=new T.MeshBasicMaterial({color:0x1f1d2a,side:T.DoubleSide});
  const signal=new T.MeshBasicMaterial({color:0x5acabf,side:T.DoubleSide});
  const glass=new T.MeshBasicMaterial({
    color:0x7694db,side:T.DoubleSide,transparent:true,depthWrite:false,opacity:.033
  });
  const glint=new T.MeshBasicMaterial({
    color:0xefcaac,side:T.DoubleSide,transparent:true,depthWrite:false,opacity:.105
  });
  const halo=[];
  let on=true;
  const up=new T.Vector3(0,1,0);
  // Unit castings and bolts can be instanced across both sides.
  function block(m,x,y,z,w,h,d){
    const b=box(structure,m,1,1,1,x,y,z);b.scale.set(w,h,d);return b;
  }
  function rail(m,a,b,w,d=w){
    const start=new T.Vector3(...a),end=new T.Vector3(...b);
    const mid=start.clone().lerp(end,.5);
    const bar=block(m,mid.x,mid.y,mid.z,w,start.distanceTo(end),d);
    bar.quaternion.setFromUnitVectors(up,end.sub(start).normalize());
    return bar;
  }
  function bolt(x,y,z,side=false){
    const screw=cyl(structure,silver,.012,.012,.008,x,y,z,6);
    if(side)screw.rotation.z=Math.PI*.5;
  }
  function cable(m,points,r){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    const tube=new T.Mesh(new T.TubeGeometry(curve,18,r,8,false),m);
    structure.add(tube);
  }
  function lamp(x,y,z,w,h,d){
    const fixture=box(structure,amber,w,h,d,x,y,z,.008);
    fixture.castShadow=false;
    action(fixture,'驾驶舱灯',toggleLights);
    halo.push(glow(structure,0xff984b,x*.98,y*.98,z,.62,.24));
    return fixture;
  }

  // Front overhead cross-member, inset access hatch and live reading lamps.
  // The two halves meet at the centreline without a post across the view.
  panel(lights,[[380,0,2.55],[1292,0,2.55],[1210,152,3.63],[462,152,3.63]],hood,.11);
  panel(lights,[[487,0,2.42],[1184,0,2.42],[1163,95,3.05],[1080,103,3.11],
    [591,103,3.11],[506,95,3.05]],hood,.14);
  panel(lights,[[763,78,2.88],[906,78,2.88],[919,102,2.96],[753,102,2.96]],hood,.07);
  // Fold the overhead liner back onto the crown of the pressure vessel.
  // A broad padded gasket closes the two upper corners on a tall viewport.
  panel(shell,[[-260,0,3.02],[1932,0,3.02],[2100,-270,2.12],[-428,-270,2.12]],ink,.06);
  const liner=panel(lights,[[0,0,2.03],[140,0,2.2],[446,0,2.47],[836,0,2.52],
    [1226,0,2.47],[1532,0,2.2],[1672,0,2.03],[1672,-57,1.93],[1420,-114,1.91],
    [1083,-132,1.92],[589,-132,1.92],[252,-114,1.91],[0,-57,1.93]],hood,.07);
  const lip=liner.geometry.attributes.uv;
  for(let i=0;i<lip.count;i++)lip.setY(i,2-lip.getY(i));
  // Main windscreen. Faint cold glass lets the city keep its sunset colours.
  panel(shell,[[360,248,3.76],[423,157,3.97],[1249,157,3.97],[1312,248,3.76],
    [1217,422,4.06],[455,422,4.06]],glass,0);

  for(const s of [-1,1]){
    const x=u=>s<0?u:1672-u;
    const mirror=points=>points.map(([u,v,d])=>[x(u),v,d]);
    const part=(points,m=hood,parent=shell,depth=.085)=>panel(parent,mirror(points),m,depth);
    // Sloping top sill. A second rib laps the joint at the fork.
    part([[0,0,2.03],[496,0,2.53],[521,98,3.15],[836,109,3.22],[836,166,3.79],
      [432,166,3.79],[420,171,3.75],[378,222,3.46],[347,252,3.27],[255,249,2.9],
      [257,237,2.91],[251,224,2.9],[114,98,2.34],[103,92,2.31],[90,94,2.26],
      [78,101,2.25],[0,210,2.06]],hood,lights,.16);
    part([[141,0,2.19],[305,0,2.35],[356,134,2.94],[378,201,3.2],
      [328,225,3.08],[264,154,2.87]],hood,lights);
    part([[538,114,3.14],[729,114,3.14],[718,140,3.38],[539,137,3.35]],hood,lights);
    // A forged Y-joint: two diagonal supports and a shorter inboard rib.
    part([[257,235,2.92],[326,211,3.09],[305,279,3.16],[287,286,3.11],
      [112,528,2.37],[102,567,2.32],[102,602,2.31],[0,620,2.08],
      [0,556,2.08],[28,551,2.1],[38,544,2.13],[254,251,2.9]]);
    part([[289,255,3.08],[344,228,3.32],[378,218,3.43],[368,253,3.43],
      [374,269,3.45],[449,410,3.83],[427,435,3.68],[377,426,3.54],
      [387,409,3.51],[384,395,3.5],[325,289,3.21],[312,285,3.14],[285,284,3.09]]);
    part([[299,267,2.97],[316,214,3.01],[376,205,3.21],[360,268,3.17],
      [345,281,3.09],[306,275,2.99]]);
    // Side and quarter lights are separate faceted panes with narrow reflections.
    part([[0,197,2.13],[88,84,2.38],[119,91,2.43],[269,217,3.04],
      [261,259,3.05],[42,552,2.23],[0,564,2.13]],glass,shell,0);
    part([[99,572,2.42],[106,523,2.4],[285,276,3.23],[326,279,3.35],
      [394,401,3.61],[344,500,3.52]],glass,shell,0);
    part([[88,106,2.37],[103,104,2.43],[40,191,2.24],[28,183,2.2]],glint,shell,0);
    part([[117,168,2.43],[126,168,2.46],[80,245,2.36],[68,236,2.33]],glint,shell,0);
    // Running sill and bolted side pods below the glass. The inner edges go
    // behind the stick housings and the ends meet the armrests alongside us.
    part([[0,587,2.07],[102,566,2.31],[336,490,3.42],[388,406,3.55],[423,428,3.56],
      [433,620,3.28],[366,821,2.12],[228,941,1.73],[0,941,1.46]],lining,shell,.13);
    part([[0,623,2.01],[197,584,2.4],[269,548,2.7],[266,654,2.42],
      [194,737,2.1],[0,837,1.61]],lining);
    part([[0,760,1.53],[130,684,1.76],[198,672,1.91],[236,692,1.96],
      [164,922,1.54],[136,941,1.44],[0,941,1.31]],lining);
    part([[0,811,1.39],[25,788,1.41],[101,735,1.53],[134,734,1.54],
      [165,761,1.58],[142,778,1.52],[69,829,1.39],[61,899,1.29],[0,902,1.25]],skin);
    // Taper each gusset from the forward sill to the sidewall. A return
    // below the elbow closes the bottom corner on wide displays and turns.
    function join(ring,m=casting,depth=0){
      const face=part(ring,m,joints,depth);
      if(!m.map)return;
      const us=ring.map(p=>p[0]),vs=ring.map(p=>p[1]);
      const u0=Math.min(...us),v0=Math.min(...vs);
      const w=Math.max(...us)-u0,h=Math.max(...vs)-v0;
      ring.forEach(([u,v],i)=>face.geometry.attributes.uv.setXY(i,(u-u0)/w,1-(v-v0)/h));
    }
    join([[-170,-173,1.61],[21,-171,1.83],[24,138,1.88],[1,220,1.93],[-42,230,1.89],
      [-127,203,1.74],[-166,127,1.68]],gasket,.075);
    join([[-154,-270,1.56],[13,-271,1.78],[15,108,1.81],[-19,196,1.85],
      [-94,179,1.71],[-142,115,1.62]],casting,.026);
    join([[-141,125,1.59],[7,141,1.8],[-18,213,1.84],[-52,220,1.8],[-117,199,1.68]],casting);
    join([[-96,-103,1.54],[-51,-97,1.63],[-35,97,1.72],[-48,124,1.72],[-83,114,1.65]],gasket);
    join([[-82,-98,1.52],[-69,-96,1.55],[-55,102,1.65],[-67,100,1.63]],edgeLight);
    const bulb=at(x(-64),72,1.59);
    halo.push(glow(shell,0xffaa55,bulb.x,bulb.y,bulb.z,.31,.22));
    join([[282,937,1.67],[50,936,1.3],[-121,922,1.23],[-242,974,1.24],
      [-257,1125,1.11],[288,1131,1.16]],shadow,.05);
    // A planar mounting surface has linear reciprocal depth. Keeping the
    // offsets parallel avoids the warning strip cutting through its socket.
    const plane=(v,lift=0)=>(1.845-lift)/(1+(v-553)*.00219);
    const latch=(points,m,lift,thickness=0)=>join(points.map(([u,v])=>[u,v,plane(v,lift)]),m,thickness);
    latch([[-148,563],[-97,544],[26,552],[33,640],[8,715],[26,931],
      [-19,1039],[-107,1043],[-124,815]],gasket,0,.068);
    latch([[-142,568],[-94,550],[21,558],[25,637],[4,695],[-113,708]],casting,.042,.024);
    latch([[-142,568],[-94,550],[21,558],[22,563],[-94,555],[-141,572]],copper,.056);
    latch([[-116,680],[-6,676],[2,691],[16,925],[-9,975],[-97,979],[-116,946]],casting,.081,.023);
    latch([[-92,710],[-35,706],[-24,847],[-34,870],[-87,872]],gasket,.11);
    for(let j=0;j<4;j++){
      const u=-81+j,v=734+j*25;
      latch([[u,v],[u+33,v-1],[u+34,v+9],[u+1,v+10]],j===0?copper:signal,.128);
    }
    latch([[-102,968],[20,958],[45,990],[39,1120],[-131,1128],[-138,998]],shadow,.12);
    latch([[-116,984],[35,977],[37,989],[-125,996]],gasket,.14);
    for(const [u,v,d] of [[-51,178,1.66],[-102,606,plane(606,.066)],[-16,610,plane(610,.066)],
      [-54,923,plane(923,.113)]]){
      const p=at(x(u),v,d),axis=new T.Vector3(0,2,0).sub(p).normalize();
      const fitting=cyl(joints,ink,.013,.013,.007,p.x,p.y,p.z,12);
      fitting.quaternion.setFromUnitVectors(up,axis);
      p.addScaledVector(axis,.005);
      cyl(joints,rim,.0095,.0095,.007,p.x,p.y,p.z,6).quaternion.copy(fitting.quaternion);
    }
    // Keep the lamp bloom below the painted lip.
    for(const [u,v,d] of [[274,42,2.23],[675,130,3.05],[817,91,2.84]]){
      const p=at(x(u),v,d);
      halo.push(glow(shell,0xffad59,p.x,p.y,p.z,.28,.11));
    }
  }

  // All corner panels, including their bevels, use the same local space.
  // Combine the indexed triangles by finish. Repeated bolts use instancing.
  const castings=new Map();
  for(const member of [...joints.children]){
    if(!member.geometry.attributes.atlasDepth)continue;
    member.traverse(({geometry:g,material:m})=>{
      if(!castings.has(m))castings.set(m,{position:[],normal:[],uv:[],index:[]});
      const part=castings.get(m),offset=part.position.length/3;
      for(const attr of ['position','normal','uv']){
        if(g.attributes[attr])part[attr].push(...g.attributes[attr].array);
      }
      for(const i of g.index.array)part.index.push(i+offset);
      g.dispose();
    });
    member.removeFromParent();
  }
  for(const [m,arrays] of castings){
    const g=new T.BufferGeometry();
    for(const attr of ['position','normal','uv']){
      if(arrays[attr].length)g.setAttribute(attr,new T.Float32BufferAttribute(arrays[attr],attr==='uv'?2:3));
    }
    g.setIndex(arrays.index);
    const plate=new T.Mesh(g,m);
    joints.add(plate);
    if(m===edgeLight)action(plate,'驾驶舱灯',toggleLights);
  }
  batch(joints);

  // Seat the bevels inside the structural spars. Uniformly offset the skin
  // toward the eye so the outer consoles cannot poke through inner panels.
  shell.scale.setScalar(.82);
  shell.position.y=2*(1-.82);

  // Continue past the edges of the calibration frame with a solid pressure
  // vessel. At full head turn the side window, rear bulkhead and ceiling join.
  block(ink,0,3.73,-.14,4.85,.18,5.28);
  block(ink,0,-.36,-.77,4.85,.18,6.7);
  block(inset,0,1.68,2.36,4.7,4.12,.16);
  block(ink,0,.48,-3.9,4.02,2.36,.2);
  block(ink,0,.14,-2.92,4.3,1.72,.16);
  block(inset,0,.39,-1.94,4.32,1.49,.14);
  for(let i=0;i<4;i++){
    const z=-2.02+i*1.24;
    block(inset,0,3.585,z,2.78,.082,1.225);
    block(plate,0,3.535,z,1.67,.057,1.12);
    block(ink,0,3.498,z,1.35,.028,.84);
    block(inset,0,3.484,z,1.31,.036,.8);
    for(const side of [-1,1]){
      block(rim,side*.816,3.493,z,.013,.018,1.08);
      for(const dz of [-.51,.51])bolt(side*.723,3.504,z+dz);
    }
    for(let j=-4;j<=4;j++)block(ink,j*.075,3.461,z+.22,.042,.012,.19);
    if(i%2===1){
      block(rubber,0,3.43,z-.2,.73,.08,.161);
      lamp(0,3.386,z-.2,.52,.026,.042);
    }
  }
  // Rear airlock, interlocking shoulders and service channels.
  block(ink,0,1.55,2.21,2.9,3.7,.12);
  for(const s of [-1,1]){
    block(plate,s*.456,1.55,2.12,.88,3.16,.14);
    block(rubber,s*.448,1.51,2.017,.67,2.62,.07);
    block(inset,s*.448,1.51,1.977,.62,2.58,.05);
    block(plate,s*1.72,1.52,2.166,1.53,3.85,.07);
    for(const x of [1.16,1.3,1.81,1.94])block(rubber,s*x,1.8,2.05,.063,3.72,.14);
    for(const y of [.27,.48,1.68,2.9,3.1])block(rim,s*1.56,y,2.05,.69,.028,.076);
    lamp(s*.41,2.32,1.935,.31,.036,.032);

    // The chamfer between the sidewalls and roof hides the longitudinal
    // wiring loom. Retaining bands straddle all three lines.
    rail(inset,[s*2.31,3.12,.075],[s*1.52,3.73,.075],.22,4.29);
    for(let i=0;i<3;i++){
      const x=s*(1.08+i*.078),y=3.43-i*.02;
      cable(i===1?conduit:rubber,[[x,y,-2.43],[x,y,-1.87],[x,y,1.47],
        [x,y-.08,1.77],[x,y-.32,1.87],[x,2.28,1.88]],.032);
    }
    for(const z of [-2.26,-1.9,-.52,.01,.87,1.56]){
      block(ink,s*1.158,3.398,z,.29,.148,.081);
      block(fastener,s*1.158,3.317,z,.286,.017,.038);
    }
    for(let i=0;i<4;i++){
      const z=-1.46+i*1.12;
      rail(plate,[s*2.25,3.11,z],[s*1.47,3.63,z],.15,1.09);
      rail(ink,[s*2.22,3.02,z],[s*1.42,3.56,z],.12,.11);
      if(i===0)continue; // The forward lamp is recessed in the corner casting.
      block(rubber,s*1.77,3.32,z-.277,.196,.176,.438);
      block(rim,s*1.77,3.24,z-.277,.136,.032,.37);
      block(ink,s*1.77,3.226,z-.277,.094,.021,.321);
      lamp(s*1.77,3.218,z-.277,.043,.033,.28);
    }

    // Horizontal side window belt, inclined wing light and aft jamb.
    block(ink,s*2.31,.62,-.01,.14,2.33,4.63);
    block(ink,s*2.31,3.15,.14,.14,.94,4.41);
    block(ink,s*2.31,2.22,1.07,.14,1.31,2.56);
    block(glass,s*2.286,2.23,-1.123,.022,1.03,2.15);
    for(const y of [1.75,2.714]){
      block(inset,s*2.205,y,-.998,.114,.096,1.998);
      block(rim,s*2.139,y,-.998,.015,.016,1.998);
    }
    rail(rubber,[s*2.193,1.76,-.61],[s*2.193,2.68,-1.15],.128,.134);
    rail(rim,[s*2.121,1.76,-.61],[s*2.121,2.68,-1.15],.009,.019);
    for(const [z,y] of [[-.61,1.766],[-1.15,2.685]]){
      block(inset,s*2.171,y,z,.146,.114,.24);
      for(const dz of [-.079,.079])bolt(s*2.096,y,z+dz,true);
    }
    block(plate,s*2.185,2.212,-.235,.119,1.19,.16);
    for(const z of [-1.61,-.84,-.07,.7,1.47]){
      block(inset,s*2.186,2.917,z,.175,.361,.745);
      block(rubber,s*2.088,2.94,z,.038,.246,.567);
      for(let j=-4;j<=4;j++)block(plate,s*2.058,2.94,z+j*.055,.038,.185,.032);
      for(const dz of [-.34,.34])bolt(s*2.095,2.82,z+dz,true);
    }
    block(inset,s*2.13,2.184,1.11,.244,1.06,2.56);
    for(let i=0;i<3;i++){
      const z=.212+i*.735;
      block(ink,s*1.992,2.22,z,.08,.804,.682);
      block(plate,s*1.944,2.22,z,.034,.746,.633);
      block(rubber,s*1.907,2.22,z,.058,.617,.51);
      block(inset,s*1.874,2.22,z,.04,.571,.473);
      for(let j=-2;j<=2;j++)
        block(j<1?teal:ink,s*1.846,2.391,z+j*.056,.027,.023,.044);
      for(const dy of [-.082,.082]){
        block(silver,s*1.817,2.153+dy,z,.09,.038,.164);
        for(const dz of [-.27,.27])bolt(s*1.912,2.23+dy*3.9,z+dz,true);
      }
      block(ink,s*1.76,2.153,z,.063,.183,.142);
      block(handle,s*1.718,2.153,z,.038,.173,.116);
      for(let j=-2;j<=2;j++)block(rim,s*1.694,2.153+j*.026,z,.011,.009,.091);
    }

    // Recessed button banks and the padded rail at the pilot's elbow.
    block(inset,s*2,.59,.15,.51,2.172,3.94);
    block(plate,s*1.742,.47,.38,.482,1.914,3.56);
    block(ink,s*1.482,.47,.53,.204,1.424,3.63);
    block(rubber,s*1.42,1.162,.62,.315,.163,3.01);
    block(rim,s*1.37,1.217,.62,.023,.066,3.01);
    for(let j=0;j<4;j++){
      const z=-1.14+j*.732;
      block(inset,s*1.485,1.287,z,.071,.266,.711);
      block(rubber,s*1.443,1.29,z,.021,.189,.569);
      for(let i=0;i<4;i++)block(plate,s*1.43,1.24+i*.035,z,.018,.019,.48);
      block(plate,s*1.977,1.591,z,.417,.238,.713);
      block(rubber,s*1.758,1.611,z,.072,.13,.455);
      block(ink,s*1.72,1.617,z,.014,.053,.372);
      block(j===2?amber:teal,s*1.712,1.616,z,.011,.013,.293);
      block(rubber,s*1.627,1.436,z,.214,.065,.661);
      for(let k=0;k<6;k++){
        const keyZ=z+(k-2.5)*.105;
        block(rubber,s*1.627,1.488,keyZ,.182,.067,.092);
        block(plate,s*1.627,1.526,keyZ,.146,.015,.073);
        block(k===0?red:k<=3?teal:blue,s*1.627,1.536,keyZ,.081,.006,.026);
      }
    }
  }
  batch(structure);
  // The material only belongs to the canopy; toggling the task lighting
  // cannot change the exposure of the six films or the world outside.
  function toggleLights(){
    on=!on;
    hood.color.copy(tint).multiplyScalar(on?1:.155);
    amber.color.setHex(on?0xffcb85:0x463225);
    edgeLight.color.copy(amber.color);
    halo.forEach(o=>o.visible=on);
    return on?'驾驶舱灯已开启':'驾驶舱灯已调暗';
  }
  action(lights,'驾驶舱灯',toggleLights);
}
