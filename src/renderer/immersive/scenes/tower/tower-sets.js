// The origin of each cabinet is its front centre. Four tiers share eleven
// channels; opposite large receivers share one of the two lead channels.
export function receivers(){
  const sets=[];
  const add=(channel,angle,y,r,w,h,skew,finish,variant)=>{
    const a=angle*Math.PI/180;
    sets.push({channel,x:r*Math.sin(a),y,z:r*Math.cos(a),yaw:a+skew,w,h,finish,variant});
  };
  const lacquer=[0xb52d28,0x9c232a,0x214255,0xd44830,0x893137,0x882529,0xc63724,0x253a4b];
  for(let i=0;i<8;i++)add(i+1,45*i,.537,1.64+(i%2?.024:0),1.29,.79,
    [.034,.035,-.056,.053,-.026,.028,.068,-.03][i],lacquer[i],i%3);
  for(let i=0;i<4;i++)add(i%2?10:0,90*i,1.656,1.291,2.20,1.36,[0,-.051,.037,.058][i],
    [0xb91c22,0xca392e,0x902328,0xa52f23][i],i%3);
  for(let i=0;i<4;i++)add([9,5,9,1][i],90*i-38,2.875,.976,1.68,.998,
    [-.038,.07,-.014,.045][i],[0xa12024,0xcd3925,0x263946,0xa12b31][i],(i+2)%3);
  add(6,-14,3.795,.469,1.24,.758,.12,0xcd3127,1);
  return sets;
}

// Continuous rolled edge. The inner rings run under the curved tube's
// boundary. A ray through the image never sees a plate in front of it.
function moulding(T,w,h){
  const verts=[],col=[],idx=[],count=96;
  const profile=[
    [1.122,-.098,0x1e0e16],[1.122,-.014,0x5e4443],[1.106,.006,0xe5bd8e],
    [1.092,.012,0xffdac3],[1.081,.009,0x753d32],[1.064,.009,0x201b2a],
    [1.035,-.001,0x50404b],[1.01,-.022,0x332331],[.987,-.042,0x15101a],
    [.979,-.073,0x090c14],[.98,-.105,0x090b11]
  ];
  for(const [scale,d,tint] of profile){
    const color=new T.Color(tint);
    for(let i=0;i<count;i++){
      const a=2*Math.PI*i/count,x=Math.cos(a),y=Math.sin(a);
      const s=scale*.5/(x**8+y**8)**.125;
      verts.push(w*s*x,h*s*y,h*d);
      const v=.72+.27*y-.13*x;
      col.push(color.r*v,color.g*v,color.b*v);
      if(verts.length>count*3){
        const k=verts.length/3-1,n=k+(i===count-1?1-count:1);
        idx.push(k-count,n-count,n,k-count,n,k);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.setIndex(idx);g.computeVertexNormals();
  return g;
}

function decals({T,texture}){
  const panel=texture(512,(ctx,w)=>{
    ctx.canvas.height=1024;
    ctx.fillStyle='#281e29';ctx.fillRect(0,0,w,1024);
    for(let i=0;i<32;i++){
      const y=i*32;
      ctx.fillStyle='#070812';ctx.fillRect(0,y,w,15);
      ctx.fillStyle='#65515a';ctx.fillRect(0,y+15,w,4);
      ctx.fillStyle='#3d303c';ctx.fillRect(0,y+19,w,5);
    }
    for(let i=0;i<2;i++){
      ctx.beginPath();ctx.arc(256,262+i*500,219,0,Math.PI*2);ctx.fillStyle='#06051666';ctx.fill();
    }
    for(let i=12;i<w;i+=48){ctx.fillStyle='#1a0f1c96';ctx.fillRect(i,0,9,1024);}
    for(const x of [0,499]){ctx.fillStyle='#977252';ctx.fillRect(x,0,12,1024);}
  });
  const number=texture(256,(ctx,w)=>{
    ctx.fillStyle='#100f19';ctx.fillRect(0,0,w,w);
    ctx.textAlign='center';ctx.fillStyle='#ebd1b8';ctx.font='bold 22px monospace';
    for(let i=0;i<48;i++){
      ctx.save();ctx.translate(128,128);ctx.rotate((i-22)*Math.PI/24);
      ctx.fillRect(-1,-123,3,i%4?6:11);
      if(i%4===0)ctx.fillText(i/4+1,0,-89);
      ctx.restore();
    }
  });
  const label=texture(384,(ctx,w)=>{
    ctx.canvas.height=68;ctx.fillStyle='#1e1c2a';ctx.fillRect(0,0,w,68);
    ctx.fillStyle='#edd2b2';ctx.font='italic 900 48px Arial';ctx.fillText('LUMI',14,52);
    ctx.fillStyle='#ff6942';ctx.fillRect(154,10,4,48);
    ctx.fillStyle='#ddceb8';ctx.font='bold 20px monospace';ctx.fillText('COLOR TELEVISION',176,29);
    ctx.fillText('LG • STEREO   86',176,54);
  });
  const sticker=texture(512,(ctx,n)=>{
    ctx.canvas.height=232;
    ctx.fillStyle='#e5c38a';ctx.fillRect(0,0,n,232);
    ctx.fillStyle='#1e1823';ctx.fillRect(9,10,n-18,79);
    ctx.fillStyle='#f2ba64';ctx.font='900 67px Arial';ctx.fillText('⚠  CAUTION',30,74);
    ctx.font='bold 26px monospace';ctx.fillStyle='#171625';ctx.fillText('HIGH VOLTAGE   /   CRT-79',25,125);
    for(let i=24;i<485;i+=8)ctx.fillRect(i,147,2+i%7,64);
  });
  const material=map=>new T.MeshBasicMaterial({map,color:0xc1aabc});
  return {grille:material(panel),dial:material(number),label:material(label),sticker:material(sticker)};
}

export function tubeBank(tools,root,adjust,particles){
  const {T,box,cyl,group,screen,action,windows,art,preview}=tools;
  const maps=decals(tools),brass=0x906654,steel=0xb2a197,coal=0x181520;
  const metal=new T.MeshStandardMaterial({color:0xede3cd,roughness:.32,metalness:.38});
  const red=new T.MeshBasicMaterial({color:0xff6134}),mint=new T.MeshBasicMaterial({color:0x88ffe1});
  const lip=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true});
  const skins=new Map();
  const quad=new T.PlaneGeometry();
  const hitArea=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,visible:false});
  const stamp=(parent,m,x,y,z,w,h,twist=0)=>{
    const f=new T.Mesh(quad,m);
    f.position.set(x,y,z);f.rotation.z=twist;f.scale.set(w,h,1);parent.add(f);return f;
  };
  for(const [id,s] of receivers().entries()){
    const {x,y,z,w,h,finish,variant,channel}=s;
    const body=group(root,x,y,z);
    body.name='CRT '+(id+1);body.rotation.y=s.yaw;
    const ox=-.087*w,sw=w*.702,sh=h*.775;
    // A wide face casting and progressively narrower returns behind it
    // leave room for its neighbours at each corner of the stack.
    const casing=box(body,finish,w,h,.187*h,0,0,-.174*h,.046*h);
    casing.userData.blocksScreen=true;casing.userData.moving=true;
    const bevel=box(body,0x341d26,w*.981,h*.967,.03*h,0,0,-.26*h,.014*h);
    bevel.userData.blocksScreen=true;bevel.userData.moving=true;
    box(body,finish,w*.931,h*.952,.11*h,0,0,-.323*h,.034*h);
    box(body,coal,w*.805,h*.899,.204*h,0,0,-.466*h,.044*h);
    box(body,0x302536,w*.615,h*.727,.27*h,0,0,-.665*h,.071*h);
    box(body,coal,w*.431,h*.545,.099*h,0,0,-.836*h,.035*h);
    for(const side of [-1,1]){
      const sidePanel=group(body,side*w*.404,0,-.458*h);
      sidePanel.rotation.y=side*Math.PI/2;
      stamp(sidePanel,maps.grille,0,.06*h,0,.184*h,.62*h);
      stamp(sidePanel,maps.sticker,0,-.326*h,0,.164*h,.074*h);
      box(body,0x170e18,.051*h,.834*h,.025*h,side*.475*w,0,-.075*h,.008*h);
    }
    // If there is no second feature, the side pair can also see the lead.
    const index=channel===10&&!preview&&!(tools.slots[10]>=0)?0:channel;
    const opt=preview&&windows[index]?{glass:windows[index].glass,art}:undefined;
    screen(body,index,sw,sh,ox,.009*h,0,opt);
    if(id===16){
      const cover=group(body,0,.01,-.89*h);cover.rotation.y=Math.PI;
      box(cover,0x2a1b27,.64,.52,.054,0,0,0,.024);
      stamp(cover,maps.sticker,.018,-.067,.032,.29,.13);
      stamp(cover,maps.grille,0,.13,.033,.51,.153);
      for(const col of [-1,1])for(const row of [-1,1])
        cyl(cover,steel,.009,.009,.007,col*.281,.212*row,.03,8).rotation.x=Math.PI/2;
    }
    if(!skins.has(w))skins.set(w,moulding(T,sw,sh));
    const seal=new T.Mesh(skins.get(w),lip);
    seal.position.set(ox,.009*h,0);
    seal.userData.blocksScreen=true;seal.userData.moving=true;body.add(seal);
    const ctrl=group(body,.394*w,0,-.068*h);
    ctrl.scale.setScalar(h);
    box(ctrl,variant===0?brass:coal,.255,.89,.042,0,0,0,.019);
    box(ctrl,variant===2?0x625050:0x322b34,.235,.855,.033,0,0,.017,.014);
    const flip=variant===1?-1:1;
    stamp(ctrl,maps.grille,0,-flip*.171,.035,.211,.402);
    function dial(y,r,angle,label,run){
      const knob=group(ctrl,0,y,.035);
      knob.scale.setScalar(r);
      const dialLayer=(material,r,l,z)=>{
        const o=cyl(knob,material,r,r,l,0,0,z,36);
        o.rotation.x=Math.PI*.5;
      };
      dialLayer(coal,1.06,.16,0);
      stamp(knob,maps.dial,0,0,.084,1.94,1.94);
      dialLayer(steel,.68,.2,.185);
      dialLayer(0x332834,.58,.15,.32);
      dialLayer(metal,.5,.07,.43);
      const handle=box(knob,coal,.21,1.12,.15,0,0,.52,.06);
      handle.rotation.z=angle;
      const pin=box(knob,steel,.09,1,.041,0,0,.609,.017);
      pin.rotation.z=angle;
      // The metal stack is static and can join the shared draw. Only the
      // pointers rotate. Raycast one cylinder instead of seven meshes per dial.
      handle.userData.moving=pin.userData.moving=true;
      const knobHit=cyl(knob,hitArea,1.09,1.09,.82,0,0,.31,12);
      knobHit.rotation.x=Math.PI/2;
      action(knobHit,label,()=>{handle.rotation.z+=.74;pin.rotation.z=handle.rotation.z;return run();});
    }
    dial(flip*.303,.105,-.71+id*.45,'调节环境亮度',adjust);
    dial(flip*.096,.076,.64+id*.7,'飞蛾与光尘',particles);
    for(let j=0;j<4;j++)box(ctrl,j===0?red:j===1?mint:metal,.031,.018,.017,-.08+j*.052,-flip*.396,.041,.003);
    stamp(body,maps.label,ox,-.456*h,-.078*h,.372*h,.054*h);
    for(const sign of [-1,1]){
      box(body,coal,.171*w,.048,.256*h,sign*.312*w,-h*.499,-.179*h,.012);
      box(body,metal,.115*w,.009,.037*h,sign*.31*w,-.482*h,-.062*h);
      for(const v of [-1,1]){
        const screw=cyl(body,steel,.011,.011,.006,sign*.462*w,.441*v*h,-.077*h,8);
        screw.rotation.x=Math.PI/2;
      }
    }
  }
}