// The shop is on the north edge of the court. A diagonal lane recedes past
// its east corner. All dimensions are metres, with +Y up and street level 0.
export function rainLane({T,scene,group,box,ball,cyl,wood,batch,texture,glow}){
  const {PI,sin,cos}=Math;
  let seed=8737;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const court=group(scene,0,0,0),lanterns=[];
  const lit=(color,map)=>new T.MeshBasicMaterial({color,...(map&&{map}),toneMapped:false});
  // Reuse the same unit shapes for tile courses, latticework and masonry.
  function block(parent,mat,w,h,d,x,y,z){
    const mesh=box(parent,mat,1,1,1,x,y,z);
    mesh.scale.set(w,h,d);mesh.castShadow=false;
    return mesh;
  }
  function rod(parent,mat,r,h,x,y,z){
    const mesh=cyl(parent,mat,1,1,1,x,y,z,10);
    mesh.scale.set(r,h,r);mesh.castShadow=false;
    return mesh;
  }
  const beam=wood(0x402925),oak=wood(0x74402a),iron=0x272a32;
  const brass=new T.MeshStandardMaterial({color:0xbe8440,metalness:.55,roughness:.38});
  const tile=new T.MeshStandardMaterial({color:0x2c4058,roughness:.24,metalness:.12});
  const brick=[0x4a4b53,0x53545b,0x55505a,0x63616a];
  function gradient(c,n,stops){
    const g=c.createLinearGradient(0,0,0,n);
    for(const [at,col] of stops)g.addColorStop(at,col);
    c.fillStyle=g;c.fillRect(0,0,n,n);
  }
  // A flat cloud deck avoids UV pinching and circular bands at the zenith.
  const dusk=texture(768,(c,n)=>{
    gradient(c,n,[[0,'#375c8b'],[.35,'#284975'],[.56,'#132950'],[1,'#33527c']]);
    for(let i=0;i<1550;i++){
      const radius=(i<230?35:4)+random()*(i<230?62:26);
      c.save();c.translate(n*random(),n*random());c.rotate(-.28+random()*.31);
      c.scale(1,.15+random()*.34);
      const g=c.createRadialGradient(0,0,0,0,0,radius);
      g.addColorStop(0,i%3?'#06142832':'#94c9fa39');g.addColorStop(1,'#1e407000');
      c.fillStyle=g;c.fillRect(-radius,-radius,2*radius,2*radius);c.restore();
    }
  });
  const sky=new T.Mesh(new T.PlaneGeometry(104,104),
    new T.MeshBasicMaterial({map:dusk,fog:false,depthWrite:false}));
  sky.rotation.x=PI/2;sky.position.set(0,12,2);
  sky.renderOrder=-10;court.add(sky);

  // Limewash with mineral trails beneath the eaves and climbing damp at the foot.
  const lime=texture(512,(c,n)=>{
    gradient(c,n,[[0,'#736e70'],[.17,'#ded1be'],[.64,'#cfc1b3'],[.84,'#a49b8f'],[1,'#484947']]);
    for(let i=0;i<950;i++){
      const x=n*random(),top=random()>.4,h=random()**2*178;
      const g=c.createLinearGradient(0,0,0,h+1);
      g.addColorStop(0,'#382e2560');g.addColorStop(1,'#51505400');
      c.save();c.translate(x,top?0:n);c.scale(1,top?1:-1);c.fillStyle=g;c.fillRect(0,0,1+random()*8,h);c.restore();
    }
    for(let i=0;i<14000;i++){
      c.fillStyle=i%3?'#4f393023':'#fff6d838';
      c.fillRect(n*random(),n*random(),random()*4,random()*3);
    }
    c.strokeStyle='#2e271d58';c.lineWidth=.8;
    for(let i=0;i<14;i++){
      let x=n*random(),y=n*random();
      c.beginPath();c.moveTo(x,y);
      for(let j=0;j<12;j++)c.lineTo(x+=random()*7-4,y+=random()*9-2);
      c.stroke();
    }
  });
  const plaster=new T.MeshStandardMaterial({map:lime,bumpMap:lime,bumpScale:.018,roughness:.84});
  const paper=lit(0xffffff,texture(256,(c,n)=>{
    gradient(c,n,[[0,'#543334'],[.35,'#c47840'],[.61,'#f3bd73'],[1,'#75412c']]);
    for(let i=0;i<32;i++){
      const x=n*random(),y=n*(.65+random()*.34);
      c.fillStyle='#31192249';c.fillRect(x,y,24,n-y);
    }
    for(let i=0;i<3200;i++){
      c.fillStyle='#ffdbb21b';c.fillRect(n*random(),n*random(),4,1);
    }
  }));
  const silk=lit(0xffffff,texture(128,(c,n)=>{
    gradient(c,n,[[0,'#92290a'],[.32,'#ffad4d'],[.53,'#ffea99'],[.76,'#ffa239'],[1,'#a62709']]);
    c.fillStyle='#6c2b0850';
    for(let i=0;i<n;i+=8)c.fillRect(i,0,1,n);
    for(let i=0;i<n;i+=6)c.fillRect(0,i,n,1);
  }));
  function lantern(p,x,y,z,size){
    const g=group(p,x,y,z);
    g.userData.moving=true;g.scale.setScalar(size);
    rod(g,iron,.009,.18,0,-.09,0);
    ball(g,silk,.117,.173,.117,0,-.36,0);
    for(const v of [-.19,-.53])rod(g,brass,.068,.043,0,v,0);
    rod(g,0xb23c24,.012,.135,0,-.61,0);
    const haze=glow(g,0xff974f,0,-.36,.05,1.12,.56);
    lanterns.push({g,haze,phase:random()*6});
  }
  function facade(p,x,z,angle,w,h,finish=plaster){
    const wall=group(p,x,0,z);wall.rotation.y=angle;
    block(wall,finish,w,h+.1,.32,0,h*.5-.05,-.16);
    block(wall,iron,w,.36,.08,0,.18,.025);
    for(let i=0;i<3;i++)for(let j=0;j<w/.41;j++){
      const a=-w/2+.2+j*.41-(i%2)*.205;
      if(Math.abs(a)<w/2)block(wall,brick[Math.floor(random()*4)],.40,.109,.04,a,.059+i*.118,.065);
    }
    block(wall,beam,w,.19,.21,0,h-.21,.05);
    block(wall,oak,w,.028,.31,0,h-.118,.08);
    const slope=block(wall,iron,w+.12,.10,.88,0,h+.035,.135);
    slope.rotation.x=.28;
    for(let i=0;i<Math.ceil(w/.135);i++){
      const u=-w/2+i*.135;
      rod(wall,tile,.066,.88,u,h+.09,.16).rotation.x=PI/2+.28;
      rod(wall,iron,.048,.009,u,h-.033,.585).rotation.x=PI/2+.28;
      if(i%6===0)block(wall,beam,.08,.088,.48,u,h-.19,.23).rotation.x=.16;
    }
    return wall;
  }
  function windowBay(wall,x,light){
    const frame=group(wall,x,1.57,.015);
    block(frame,beam,1.785,1.6,.084,0,0,.024);
    block(frame,light?paper:0x182837,1.66,1.47,.043,0,0,.07);
    for(let i=-6;i<=6;i++)block(frame,beam,i%3===0?.049:.022,1.47,.048,i*.135,0,.105);
    for(const y of [-.7,-.47,-.412,.38,.436,.7])block(frame,oak,1.68,.033,.057,0,y,.12);
    for(const y of [-.8,.81])block(frame,beam,1.92,.091,.235,0,y,.088);
    for(const v of [-1,1])block(frame,oak,.11,2.68,.13,v*.958,-.17,.059);
    if(light)glow(frame,0xff8f3c,0,0,.2,2.66,.16);
  }
  const west=facade(court,-4.12,3.7,PI/2,8,3.17);
  const south=facade(court,0,7.6,PI,9,3.12);
  const east=facade(court,4.56,3.9,-PI/2,7.8,4.48);
  for(const x of [-2.82,-.83,1.16])windowBay(south,x,x<1);
  windowBay(west,-2.41,false);
  windowBay(east,1.47,false);
  lantern(south,-1.86,2.9,.43,1.3);
  lantern(west,1.49,2.9,.42,1.1);

  // The recessed timber gate is left slightly open, with a warm sliver
  // behind its leaves. Its threshold and handles protrude into the court.
  const gate=group(west,.19,0,.02);
  block(gate,beam,2.06,2.69,.10,0,1.34,.02);
  block(gate,paper,.18,2.4,.02,0,1.25,.08);
  for(const hand of [-1,1]){
    const leaf=group(gate,hand*.89,0,.116);
    leaf.rotation.y=hand>0?.23:0;
    block(leaf,oak,.877,2.42,.06,-hand*.44,1.29,0);
    for(let i=0;i<8;i++)block(leaf,beam,.103,2.35,.04,-hand*(.062+.108*i),1.29,.042);
    for(const y of [.34,1.21,2.18]){
      block(leaf,oak,.867,.109,.056,-hand*.439,y,.086);
      for(let j=0;j<4;j++)ball(leaf,brass,.017,.017,.017,-hand*(.14+j*.19),y,.12);
    }
    const ring=new T.Mesh(new T.TorusGeometry(.065,.011,7,20),brass);
    ring.position.set(-hand*.728,1.14,.14);leaf.add(ring);
  }
  block(gate,brick[2],2.16,.12,.43,0,.06,.16);
  block(gate,beam,2.2,.14,.46,0,2.67,.14);

  // A small store of firewood and glazed jars in the sheltered corners.
  for(let i=0;i<5;i++)for(let j=0;j<9-i;j++){
    const x=-3.6+(j+i*.5)*.103;
    rod(court,beam,.051,.47,x,.062+i*.089,7.26).rotation.x=PI/2;
    rod(court,oak,.043,.012,x,.062+i*.089,7.023).rotation.x=PI/2;
  }
  const glaze=new T.MeshStandardMaterial({color:0x315551,metalness:.22,roughness:.15});
  for(const [x,z,r] of [[3.07,7.26,.25],[2.68,7.24,.154],[-3.8,1.49,.19]]){
    ball(court,glaze,r,r*1.26,r,x,r*1.16,z);
    rod(court,glaze,r*.68,.095,x,r*2.29,z);
    rod(court,iron,r*.59,.015,x,r*2.29+.045,z);
  }

  // With the 44° lens the far A-frame lands near (1627, 618) in the
  // 1672×941 composition. The same lane remains solid from the side.
  const alley=group(court,4.48,0,0);
  alley.rotation.y=-Math.atan(.58);
  block(court,plaster,.97,4.48,.22,4.98,2.24,.11);
  const blue=lit(0x42638e,lime),darkBlue=lit(0x233c65,lime);
  for(let i=0;i<5;i++){
    const z=-2.21-i*4.48;
    const right=facade(alley,.96,z,-PI/2,4.49,[5.8,4.2,5.1,3.8,5.9][i],blue);
    facade(alley,-.96,z,PI/2,4.49,[3.5,4.7,3.9,5.1,3.4][i],darkBlue);
    windowBay(right,.18,false);
    for(const x of [-1.85,1.85]){
      block(right,beam,.107,3.02,.108,x,1.53,.079);
      block(right,brick[2],.19,.28,.19,x,.14,.085);
    }
    const hood=group(right,0,3.43,0);
    block(hood,beam,4.37,.115,.67,0,-.07,.26).rotation.x=.2;
    for(let j=-15;j<=15;j++)
      rod(hood,tile,.069,.74,j*.144,.013,.27).rotation.x=PI/2+.2;
    if(i>1)lantern(right,-.31,3.26,.51,1.04);
  }
  facade(alley,0,-22.39,0,2.3,3.28,darkBlue);
  // Depth haze lives inside the distant street. Do not change global fog
  // or light the CRTs with extra point lights during the reflection pass.
  for(const z of [-7.98,-13.1,-18.2,-21.98]){
    const mist=new T.Mesh(new T.PlaneGeometry(1.92,7.4),
      new T.MeshBasicMaterial({color:0x234c87,transparent:true,opacity:.16,depthWrite:false}));
    mist.position.set(0,3.7,z);alley.add(mist);
  }
  const warning=lit(0xffffff,texture(512,(c,n)=>{
    gradient(c,n,[[0,'#c79449'],[.6,'#aa7a39'],[1,'#715134']]);
    c.fillStyle='#29212a';
    for(let x=-60;x<n;x+=114){
      c.beginPath();c.moveTo(x,512);c.lineTo(x+50,439);c.lineTo(x+104,439);c.lineTo(x+55,512);c.fill();
    }
    c.lineJoin='round';c.strokeStyle='#77262b';c.lineWidth=25;
    c.beginPath();c.moveTo(256,44);c.lineTo(435,291);c.lineTo(77,291);c.closePath();c.stroke();
    c.strokeStyle='#241f26';c.lineCap='round';c.lineWidth=17;
    c.beginPath();c.arc(240,137,16,0,PI*2);c.fill();
    for(const pts of [[257,164,274,209,257,257],[274,206,303,220,315,260],[260,175,225,198,212,190],[193,167,252,248]]){
      c.beginPath();for(let j=0;j<pts.length;j+=2)c.lineTo(pts[j],pts[j+1]);c.stroke();
    }
    c.beginPath();c.moveTo(151,260);c.lineTo(187,222);c.lineTo(215,241);c.lineTo(230,260);c.fill();
    c.textAlign='center';c.font='900 106px "Microsoft YaHei",sans-serif';c.fillText('道路施工',256,409);
    for(let i=0;i<3400;i++){
      c.fillStyle=i%2?'#42334335':'#fff5c82c';
      c.fillRect(n*random(),n*random(),random()*4,random()*6);
    }
    c.lineWidth=10;c.strokeRect(4,4,504,504);
  }));
  function aFrame(p,x,z,angle,scale){
    const body=group(p,x,0,z);
    body.rotation.y=angle;body.scale.setScalar(scale);
    for(const side of [-1,1]){
      const panel=group(body,0,1.16,0);
      panel.rotation.x=-side*.26;
      for(const u of [-.306,.306])block(panel,oak,.05,1.19,.057,u,-.59,0);
      for(const y of [0,-.932])block(panel,beam,.663,.056,.06,0,y,0);
      if(side===1){
        block(panel,oak,.635,.926,.05,0,-.46,.021);
        block(panel,warning,.616,.907,.005,0,-.46,.05);
        for(const u of [-.285,.285])for(const y of [-.037,-.88])ball(panel,iron,.014,.014,.012,u,y,.057);
      }
    }
    for(const u of [-.127,.127])rod(body,iron,.012,.108,u,1.208,0);
    rod(body,iron,.013,.279,0,1.257,0).rotation.z=PI/2;
  }
  aFrame(alley,.072,-7.41,.18,1);
  aFrame(court,4.07,1.89,-PI/2+.23,.79);
  const clay=[0x78362c,0x5c3430,0x904e3c,0x68413a];
  function rubble(p,x,z,w,d,n){
    // Wet disturbed soil with a broken line of lifted paving and red bricks.
    block(p,0x261f21,w,.017,d,x,.006,z);
    for(let i=0;i<n;i++){
      const side=i%2?-1:1;
      const xx=x+(random()-.5)*w,zz=z+side*d*(.35+random()*.26);
      const piece=block(p,clay[i%4],.09+.13*random(),.043+.033*random(),.092,xx,.036,zz);
      piece.rotation.set(random()*.3,random()*.8-.4,random()*.29-.14);
      const stone=ball(p,brick[i%4],.048,.023,.054,xx,.023,z+(random()-.5)*d);
      stone.rotation.y=random()*3;stone.castShadow=false;
    }
  }
  rubble(alley,0,-6.49,1.76,.44,19);
  for(const z of [1.1,3.04,5.4,6.68])rubble(court,4.14,z,.64,.52,12);
  for(let i=0;i<17;i++){
    const z=.94+i*.38;
    block(court,brick[i%4],.115,.071,.37,3.81,.039,z).rotation.z=.08*random();
    if(i%5<2)for(let j=0;j<5;j++)for(let k=0;k<3;k++)
      block(court,clay[(k+j)%4],.211,.07,.098,4.12,.038+j*.071,z+k*.1).rotation.y=.08*random();
  }
  // Stagger upper storeys across the north roof line. Shallow eave curves,
  // lit paper panes and hanging leads remain visible from the opening shot.
  const slate=lit(0x14243b),pane=lit(0xdb8c4b);
  for(const [x,z,y,w] of [[-4,-3.85,6.93,3.31],[-.72,-5.25,5.72,3.25],[2.57,-7,6.19,3.57]]){
    block(court,darkBlue,w,y,1.65,x,y/2,z-.83);
    for(let j=-1;j<=1;j++){
      const u=x+j*.92;
      block(court,slate,.78,1.15,.09,u,y-.94,z);
      if(j!==1)for(let k=-2;k<=2;k++)for(let q=-1;q<=1;q++)
        block(court,pane,.105,.29,.03,u+k*.137,y-.94+q*.34,z+.047);
    }
    for(let j=-16;j<=16;j++){
      const v=j/16,h=y+.23*v**6;
      rod(court,slate,.081,2.31,x+v*(w*.5+.2),h,z-.43).rotation.x=PI/2+.23;
    }
    block(court,slate,w+.32,.14,.52,x,y-.24,z+.15);
  }
  for(let i=0;i<2;i++){
    const path=new T.CatmullRomCurve3([new T.Vector3(-5.7,6.5+i*.13,2.81),
      new T.Vector3(-2,4.74+i*.16,.98),new T.Vector3(4.9,6.29,-2.63)]);
    court.add(new T.Mesh(new T.TubeGeometry(path,32,.009,5,false),slate));
  }
  function crown(x,y,z,length,angle,depth){
    const dx=length*sin(angle),dy=length*cos(angle);
    rod(court,slate,.009*depth*depth,length,x+dx/2,y+dy/2,z).rotation.z=-angle;
    if(depth>1)for(const sign of [-1,1])
      crown(x+dx,y+dy,z+.08*sign,length*.73,angle+sign*(.32+.4*random()),depth-1);
    else for(let i=0;i<8;i++)
      ball(court,slate,.144,.039,.053,x+dx+random()*.5-.25,y+dy+random()*.4,z).rotation.z=random()*2-1;
  }
  crown(-5.46,2.9,.48,1.56,.23,5);
  crown(3.43,3.58,-4.2,1.46,-.16,5);
  crown(11.2,4.27,-11,1.18,-.32,4);
  batch(court);
  function constrain(pos,previous){
    pos.x=Math.max(-3.79,Math.min(3.45,pos.x));
    pos.z=Math.max(.85,Math.min(7.25,pos.z));
    // Resolve the crossed face only, so walking along the wall slides past
    // the threshold rather than pushing the camera sideways at each corner.
    function keepOut(left,right,front,back){
      if(pos.x<=left||pos.x>=right||pos.z<=front||pos.z>=back)return;
      if(previous?.x<=left)pos.x=left;
      else if(previous?.x>=right)pos.x=right;
      else if(previous?.z<=front)pos.z=front;
      else if(previous?.z>=back)pos.z=back;
      else if(back>7.25)pos.z=front;
      else pos.x=right;
    }
    keepOut(1.68,2.53,0,1.04);
    keepOut(-4,-3.41,2.23,4.78);
    keepOut(-4,-3.32,0,1.98);
    keepOut(-4,-2.54,6.73,8);
    keepOut(2.32,4,6.73,8);
  }
  function tick(t){
    for(const {g,haze,phase} of lanterns){
      g.rotation.z=.044*sin(1.3*t+phase)+.012*cos(2.7*t+phase);
      haze.material.opacity=.54+.036*cos(2.3*t+phase);
    }
  }
  return {constrain,tick};
}
