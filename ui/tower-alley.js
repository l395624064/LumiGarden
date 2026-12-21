// The four streets meet at the tower. Leave a clear 6.55 m circle around it.
// Heavy hardware sits on the wall returns, above eye level or in the corners.
export function alley({T,scene,group,glow,texture,config,shop,art}){
  const pi=Math.PI,turn=pi*2;
  let seed=8227;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const pick=a=>a[Math.floor(rand()*a.length)];
  const v=(...a)=>new T.Vector3(...a);
  const root=group(scene);
  root.name='旧放映街 · 巷道';
  const ambient=new T.HemisphereLight(0xffdfec,0x849bff,1.02);
  const sun=new T.DirectionalLight(0xff9d58,2.65);
  sun.position.set(-7,4,1.9);
  const fill=new T.DirectionalLight(0x84b4ff,1.1);
  fill.position.set(2,3,-5);
  scene.add(ambient,sun,fill);
  scene.background=new T.Color(0x221b30);

  // Static metal is instanced by profile, with independent paint on each part.
  const pools=new Map();
  const cube=new T.BoxGeometry(),round=new T.CylinderGeometry(1,1,1,16);
  const cone=new T.CylinderGeometry(.26,1,1,20);
  const metal=new T.MeshPhongMaterial({specular:0x473a48,shininess:18});
  const trim=new T.MeshBasicMaterial();
  const pivot=new T.Object3D(),matrix=new T.Matrix4(),up=v(0,1,0);
  function part(base,shape,paint,x,y,z,w,h,d,angle,mat=metal){
    pivot.position.set(x,y,z);pivot.scale.set(w,h,d);
    if(angle?.isQuaternion)pivot.quaternion.copy(angle);
    else pivot.rotation.set(...(angle||[0,0,0]));
    pivot.updateMatrix();
    const key=shape.id+'/'+mat.id;
    if(!pools.has(key))pools.set(key,{shape,mat,rows:[]});
    pools.get(key).rows.push([matrix.multiplyMatrices(base.matrixWorld,pivot.matrix).clone(),new T.Color(paint)]);
  }
  function box(p,col,x,y,z,w,h,d,angle,mat){part(p,cube,col,x,y,z,w,h,d,angle,mat);}
  function rod(p,col,a,b,r){
    const start=v(...a),end=v(...b),axis=end.clone().sub(start),len=axis.length();
    const center=start.lerp(end,.5),angle=new T.Quaternion().setFromUnitVectors(up,axis.normalize());
    part(p,round,col,center.x,center.y,center.z,r,len,r,angle);
  }
  function sub(p,x,y,z,yaw=0){
    const child=group(p,x,y,z);child.rotation.y=yaw;child.updateWorldMatrix(true,false);return child;
  }
  function plane(p,mat,x,y,z,w,h){
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),mat);
    mesh.position.set(x,y,z);p.add(mesh);return mesh;
  }
  const cablePositions=[],cableNormals=[],cableIndex=[],cableColors=[];
  function wire(p,points,r=.019,col=0x17141d){
    const path=new T.CatmullRomCurve3(points.map(a=>v(...a).applyMatrix4(p.matrixWorld)));
    const g=new T.TubeGeometry(path,Math.max(12,points.length*5),r,6,false);
    const offset=cablePositions.length/3,color=new T.Color(col);
    cablePositions.push(...g.attributes.position.array);
    cableNormals.push(...g.attributes.normal.array);
    for(const i of g.index.array)cableIndex.push(i+offset);
    for(let i=0;i<g.attributes.position.count;i++)cableColors.push(color.r,color.g,color.b);
    g.dispose();
  }
  const lit=[],lamps=[];
  const baseTint=new T.Color(config.light).multiplyScalar(config.brightness);
  function painted(params){
    const m=new T.MeshBasicMaterial(params);
    m.color.multiply(baseTint);lit.push([m,m.color.clone()]);return m;
  }
  function light(p,col,x,y,z,size,opacity){
    const s=glow(p,col,x,y,z,size,opacity);
    lamps.push([s,opacity]);return s;
  }
  function patch(c,x,y,rx,ry,rgba){
    c.save();c.translate(x,y);c.scale(rx,ry);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,rgba);g.addColorStop(1,rgba.slice(0,7)+'00');c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
  }
  function grain(c,w,h,rough){
    const pixels=c.getImageData(0,0,w,h),data=pixels.data;
    for(let i=0;i<data.length;i+=4){
      const shift=(rand()-.5)*rough;
      data[i]+=shift;data[i+1]+=shift;data[i+2]+=shift;
    }
    c.putImageData(pixels,0,0);
  }
  const brick=texture(1024,(c,n)=>{
    c.fillStyle='#0f0c19';c.fillRect(0,0,n,n);
    for(let j=0;j<32;j++){
      const y=j*32;
      for(let i=-1;i<12;i++){
        const x=(i+.5*(j%2))*n/12;
        c.fillStyle=pick(['#2a2636','#28263a','#211f30','#27243b','#242339','#222133']);
        c.fillRect(x+2,y+2,83,30);
        c.fillStyle='#63718d65';c.fillRect(x+3,y+2,79,1);
        c.fillStyle='#0d0d1d97';c.fillRect(x+3,y+29,79,2);
        for(let k=0;k<6;k++){
          c.fillStyle=pick(['#100c1750','#6442424d','#7681a334']);c.fillRect(x+rand()*81,y+rand()*31,rand()*7,rand()*4);
        }
      }
    }
    for(let i=0;i<80;i++){
      const x=rand()*n,y=rand()*n;
      patch(c,x,y,rand()*128,rand()*104,'#08061570');
      c.fillStyle=pick(['#120e2273','#4c2f3670','#89697448']);
      for(let k=0;k<6;k++)c.fillRect(x+rand()*40,y,rand()*2+1,rand()*85);
    }
    grain(c,n,n,16);
  });
  brick.wrapS=brick.wrapT=T.RepeatWrapping;brick.anisotropy=4;
  const bricks=painted({map:brick});
  function wall(p,w){
    const g=plane(p,bricks,0,4.5,0,w+.026,9).geometry;
    const uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w/4.6,uv.getY(i)*2);
    box(p,0x151422,0,.186,.046,w,.37,.09);
    box(p,0x443747,0,.372,.063,w,.034,.115);
    for(const y of [4.85,7.97]){
      box(p,0x1c1829,0,y,.114,w,.22,.29);
      box(p,0x48435a,0,y+.094,.138,w,.045,.32);
    }
  }

  // Only the two painted walls from the illustration supply UVs. Unwarp the
  // foreshortened murals onto real chamfer walls, blending back to bare brick.
  const paintMap=art||new T.Texture(shop);
  if(!art){paintMap.colorSpace=T.SRGBColorSpace;paintMap.needsUpdate=true;}
  const paint=painted({map:paintMap,vertexColors:true,transparent:true,depthWrite:false});
  function mural(p,left){
    const mesh=plane(p,paint,0,2.78,.004,4.48,4.12);
    mesh.geometry.dispose();
    const geo=mesh.geometry=new T.PlaneGeometry(4.48,4.12,24,18);
    const uvs=geo.attributes.uv,colors=[];
    const sat=a=>Math.min(1,Math.max(0,a));
    for(let i=0;i<uvs.count;i++){
      const u=uvs.getX(i),v=uvs.getY(i),near=left?1-u:u;
      const s=near/(1.42-.42*near);
      const x=left?421-235*s:1321+232*s;
      const top=left?227-92*s:215-96*s;
      const floor=left?504+39*s:494+94*s;
      uvs.setXY(i,x/1672,1-(floor+(top-floor)*v)/941);
      colors.push(1,1,1,sat(10*Math.min(v,1-v))*sat(12*Math.min(u,1-u)));
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,4));
  }

  const graphics=texture(1536,c=>{
    c.canvas.height=1024;
    const schemes=[
      ['#142533','#df6140','#e4c998','R E W I N D','倒 带 俱 乐 部'],
      ['#2f1728','#df4378','#67bccd','LOST FM','深 夜 电 波'],
      ['#173443','#3da6be','#dcd599','NO SIGNAL','信 号 中 断']
    ];
    c.textAlign='center';
    for(let i=0;i<3;i++){
      c.save();c.translate(i*512,0);
      const [bg,a,b,title,sub]=schemes[i];
      c.fillStyle=bg;c.fillRect(0,0,512,1024);
      c.fillStyle=b;c.fillRect(12,22,488,5);c.fillRect(12,988,488,7);
      c.font='900 86px sans-serif';c.fillText(sub,256,128,466);
      c.fillStyle=a;c.beginPath();c.arc(256,424,221,0,turn);c.fill();
      c.fillStyle=bg;
      for(let y=442;y<645;y+=32)c.fillRect(23,y,465,(y-387)*.072);
      if(i===0){
        for(const x of [150,346]){
          c.fillStyle=bg;c.beginPath();c.arc(x,403,90,0,turn);c.fill();
          c.strokeStyle=b;c.lineWidth=5;c.stroke();
          c.strokeStyle=a;c.lineWidth=22;c.beginPath();c.arc(x,403,38,0,turn);c.stroke();
        }
        c.fillStyle=bg;c.fillRect(146,489,205,6);
      }else if(i===1){
        for(let j=0;j<40;j++){
          const r=rand()*196;
          c.fillStyle=bg;c.fillRect(42+j*11,426-r,8,r*2);
        }
      }else{
        c.fillStyle=bg;c.fill(new Path2D('M260 225L135 445H248L164 617L384 373H271L346 225Z'));
      }
      c.fillStyle=b;c.font='italic 900 94px sans-serif';c.fillText(title,256,765,460);
      c.fillStyle=a;c.fillRect(18,806,476,30);
      c.fillStyle=b;c.font='bold 28px monospace';c.fillText('19:07   //   CHANNEL 0'+(i+1),256,895);
      for(let j=0;j<80;j++)c.fillRect(48+j*5,922,1+rand()*3,36);
      for(let j=0;j<540;j++){c.fillStyle=pick(['#120d2478','#fbcc9a4c']);c.fillRect(rand()*512,rand()*990,rand()*10,rand()*4);}
      c.restore();
    }
    grain(c,1536,1024,44);
  });
  const posters=painted({map:graphics,color:0xa99bb0});
  function poster(p,i,x,y,z,w,roll=0){
    const m=plane(p,posters,x,y,z,w,w*1.83);m.rotation.z=roll;
    const uv=m.geometry.attributes.uv;
    for(let n=0;n<uv.count;n++)uv.setX(n,(i+.005+.99*uv.getX(n))/3);
  }
  const titles=texture(1024,c=>{
    const signs=['光 影 錄 像 店','禁 止 通 行','深 夜 電 臺','旧 货 回 收'];
    const detail=['VIDEO   /   RENTAL','RESTRICTED   SECTOR','PIRATE   /   RADIO','ANALOG   SALVAGE'];
    const colors=['#ffbb6c','#f7773a','#64dde2','#e4647b'];
    for(let i=0;i<4;i++){
      c.save();c.translate(0,i*256);c.fillStyle='#110f1c';c.fillRect(0,0,1024,256);
      c.fillStyle=c.strokeStyle=c.shadowColor=colors[i];c.shadowBlur=16;
      c.textAlign='center';c.lineWidth=4;c.strokeRect(12,11,1000,232);
      c.font='bold 127px sans-serif';c.fillText(signs[i],512,154);
      c.font='bold 45px monospace';c.fillText(detail[i],512,218);
      c.restore();
    }
  });
  const signs=painted({map:titles});
  function neon(p,i,x,y,z,w){
    box(p,0x110f1c,x,y,z-.069,w+.15,w*.25+.13,.13);
    const uv=plane(p,signs,x,y,z,w,w*.25).geometry.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setY(j,(3.008-i+uv.getY(j)*.984)/4);
    const tint=[0xff7834,0xff3f13,0x19a9fc,0xfa3f76][i];
    light(p,tint,x,y,z+.12,w*1.34,.15);
  }

  const ink=0x141427,iron=0x474667,rust=0x864637,blue=0x335561,silver=0x898690;
  function drain(p,x,r){
    const z=r+.073;
    rod(p,0x363748,[x,0,z],[x,8.65,z],r);
    for(const y of [.29,1.65,3.71,4.56,6.24]){
      rod(p,ink,[x,y-.07,z],[x,y+.05,z],r+.026);
      rod(p,0x624653,[x,y-.036,z],[x,y+.027,z],r+.031);
      box(p,iron,x,y,z+r+.024,.052,.031,.044);
    }
    poster(p,Math.floor(rand()*3),x,1+rand()*2,z+r+.006,r*1.28,.21);
  }
  function service(p,x,y){
    const body=sub(p,x,y,.112);
    box(body,0x201c2b,0,0,0,.66,1.12,.25);
    box(body,0x504658,0,0,.122,.616,1.062,.07);
    for(let i=0;i<7;i++)
      box(body,ink,0,-.18-i*.043,.169,.415,.024,.021);
    for(const a of [-1,1])for(const b of [-1,1])
      box(body,silver,a*.269,b*.476,.163,.026,.026,.029);
    box(body,ink,0,.23,.157,.5,.24,.038);
    for(let i=0;i<4;i++)
      box(body,i===0?0xe88142:0x8d837f,-.165+i*.11,.235,.184,.084,.13,.025);
    box(body,0xff7a44,-.151,.047,.175,.105,.037,.02,null,trim);
    for(const a of [-1,1])wire(body,[[a*.17,-.45,.04],[a*.16,-.87,.06],[a*.49,-1.25,0],[a*.67,-y,0]],.014);
  }
  function ac(p,x,y){
    const mount=sub(p,x,y,.264);
    for(const i of [-1,1]){
      box(mount,iron,i*.58,-.58,.01,.053,.066,.69);
      rod(mount,iron,[i*.58,-.846,-.22],[i*.58,-.59,.212],.028);
    }
    box(mount,0x756a73,0,0,0,1.57,1.072,.52);
    box(mount,0x302532,0,.533,.013,1.618,.067,.564);
    box(mount,0x413340,0,-.489,.013,1.576,.057,.554);
    for(const sign of [-1,1]){
      box(mount,0x594855,sign*.751,0,.268,.018,1,.021);
      box(mount,0x9e8683,sign*.751,sign*.46,.273,.041,.043,.024);
    }
    box(mount,0x47363f,.561,0,.269,.369,1,.017);
    for(let i=0;i<13;i++)box(mount,0x7b6568,.566,.1-i*.044,.284,.318,.022,.016);
    box(mount,0x929999,.563,.284,.284,.23,.083,.022);
    box(mount,0x2c2337,.554,.284,.304,.16,.041,.022);
    const center=-.19;
    rod(mount,0x171323,[center,0,.245],[center,0,.278],.443);
    for(let i=0;i<6;i++){
      const a=i*pi/3;
      box(mount,0x303045,center+.236*Math.cos(a),.236*Math.sin(a),.289,.305,.143,.018,[0,0,a+.24]);
    }
    rod(mount,0x4a4851,[center,0,.27],[center,0,.309],.096);
    for(let i=-8;i<=8;i++){
      const a=i*.05,b=Math.sqrt(.446**2-a*a);
      rod(mount,0x716571,[center+a,-b,.324],[center+a,b,.324],.007);
      if(!(i%2))rod(mount,0x79626b,[center-b,a,.316],[center+b,a,.316],.009);
    }
    wire(mount,[[.74,.04,.124],[1,.05,.12],[1,-.383,.047],[.78,-.68,-.09],[1.2,-1.4,-.21]],.035,0x222137);
    for(let j=0;j<10;j++){
      const h=.08*rand();
      box(mount,0x6c4138,.719-rand()*.68,.532-h/2,.263,.014,h,.005);
    }
  }
  function railing(p,x1,x2,y,z,rise=0){
    const n=Math.ceil(Math.abs(x1-x2)/.31);
    for(let i=0;i<=n;i++){
      const x=x1+(x2-x1)*i/n,h=y+rise*i/n;
      rod(p,i%3?0x513441:0x9d5242,[x,h,z],[x,h+1.02,z],i%3?.014:.028);
    }
    for(const h of [.17,.88,1.04])rod(p,0x765062,[x1,y+h,z],[x2,y+rise+h,z],h<1?.018:.036);
  }
  function fireEscape(p){
    const d=1.16;
    for(const [x,w,y] of [[2.93,2.62,3.35],[-2.93,2.62,5.74]]){
      box(p,ink,x,y,d/2,w,.12,d);
      for(let i=0;i<15;i++)
        box(p,i%4?iron:rust,x-w/2+.094+i*(w-.18)/14,y-.073,d/2,.034,.047,d);
      box(p,0x734550,x,y,d,w,.16,.06);
      railing(p,x-w/2,x+w/2,y,d);
      for(const dx of [-1,1])rod(p,0x413149,[x+dx*.9,y-.82,.04],[x+dx*.9,y-.04,d-.08],.041);
    }
    const count=14;
    for(let i=0;i<count;i++){
      const x=1.507-i*3.24/count,y=3.35+i*2.39/count;
      box(p,iron,x,y,.56,.244,.072,1.08);
      box(p,rust,x,y-.03,1.113,.238,.15,.043);
    }
    for(const z of [.12,1.14])rod(p,0x4b3746,[1.65,3.23,z],[-1.63,5.641,z],.075);
    railing(p,1.62,-1.62,3.35,1.15,2.39);
    for(const z of [.102,1.156])rod(p,iron,[-4.2,5.74,z],[-4.2,6.74,z],.032);
    for(const x of [3.2,3.76])rod(p,iron,[x,.68,1.164],[x,3.36,1.164],.027);
    for(let i=0;i<10;i++)rod(p,rust,[3.2,.74+i*.277,1.164],[3.76,.74+i*.277,1.164],.024);
  }
  function shutter(p,x,i){
    const unit=sub(p,x,0,.072);
    box(unit,ink,0,1.72,-.015,4.05,3.4,.096);
    for(let k=0;k<28;k++){
      const y=.16+k*.108;
      box(unit,0x292436,0,y,.051,3.71,.097,.064);
      box(unit,0x464154,0,y+.044,.081,3.71,.013,.016);
    }
    for(const sign of [-1,1]){
      box(unit,iron,1.937*sign,1.7,.083,.121,3.31,.17);
      box(unit,ink,1.892*sign,1.7,.13,.043,3.31,.123);
      for(let k=0;k<10;k++)box(unit,0xa47832,1.937*sign,.14+k*.137,.179,.138,.052,.009,[0,0,.36]);
    }
    for(const y of [.111,3.164])box(unit,iron,0,y,.144,3.932,.089,.123);
    neon(unit,i,0,3.819,.311,3.767);
    box(unit,ink,0,3.28,.285,4.12,.068,.58);
    for(let j=0;j<4;j++)poster(unit,(i+j)%3,-1.4+.44*j,1.46+rand()*.47,.101,.402,rand()*.2-.13);
  }
  function cans(p,x,n){
    for(let i=0;i<n;i++){
      const a=rand()*pi*2,x0=x+rand()*.65-.32,z=.38+rand()*.27;
      part(p,round,pick([rust,blue,iron,0x83464f]),x0,.108,z,.052,.216,.052);
      part(p,round,silver,x0,.219,z,.053,.013,.053);
      box(p,ink,x0,.24,z,.036,.031,.038,[0,a,0]);
    }
  }
  function crate(p,x,y,z,yaw,col){
    const unit=sub(p,x,y,z,yaw);
    box(unit,ink,0,.247,0,.81,.475,.576);
    for(const h of [.036,.16,.36,.461,.507]){
      box(unit,col,0,h,0,.89,h>.5?.061:.021,.629);
    }
    for(const a of [-1,1]){
      for(let i=0;i<10;i++)box(unit,col,-.421+.0937*i,.265,a*.301,.024,.493,.033);
      for(let i=0;i<6;i++)box(unit,col,.418*a,.265,-.227+i*.091,.025,.493,.027);
    }
    box(unit,col,0,.442,.325,.32,.155,.035);
    box(unit,ink,0,.455,.349,.252,.073,.018);
  }
  function speaker(p,x,y,z,yaw){
    const unit=sub(p,x,y,z,yaw);
    box(unit,0x201a29,0,.57,0,.638,1.14,.534);
    box(unit,ink,0,.57,.261,.579,1.08,.069);
    for(const [h,r] of [[.369,.241],[.862,.15]]){
      for(const [f,c,d] of [[1,0x5a4e56,.321],[.87,ink,.337],[.65,0x332539,.35],[.31,0x51414c,.363]])
        rod(unit,c,[0,h,d-.029],[0,h,d],r*f);
    }
  }
  function traffic(p,x,z){
    const unit=sub(p,x,0,z,rand()*.42);
    box(unit,ink,0,.037,0,.51,.074,.51);
    box(unit,0xb33b2a,0,.083,0,.477,.036,.477);
    part(unit,cone,0xc54b28,0,.446,0,.22,.693,.22);
    for(const h of [.407,.62]){
      const r=.22-(h-.099)*.235;
      part(unit,round,0xd8c59e,0,h,0,r+.014,.082,r+.014);
    }
    part(unit,round,ink,0,.795,0,.047,.006,.047);
  }
  function duct(p,x,y,s){
    const unit=sub(p,x,y,.321);
    box(unit,0x524754,0,1.51,0,.685,3.04,.636);
    box(unit,0x62555b,s*.99,0,0,2.66,.64,.632);
    box(unit,0x51475c,s*2.38,-.496,0,.635,1.628,.622);
    for(let i=0;i<6;i++)box(unit,iron,s*2.38,-1.21+.102*i,.336,.593,.055,.034);
    for(let i=0;i<21;i++){
      const x=-.168+i*.112;
      box(unit,0x3d2840,s*x,.292-.019*(i%5),.321,.009,.029+.036*(i%4),.014);
    }
    for(const y of [.3,-.3]){
      box(unit,0x443041,s*1.17,y,.329,2.94,.026,.023);
      for(let i=0;i<9;i++)box(unit,0x8a6771,s*(i*.32-.16),y,.344,.029,.029,.021);
    }
    for(const h of [.33,1.57,2.85])box(unit,0x302d43,0,h,0,.764,.083,.705);
    for(const dx of [.225,1.2,2.146])box(unit,0x302d43,s*dx,0,0,.071,.717,.699);
  }
  const tape=texture(512,c=>{
    c.canvas.height=80;c.fillStyle='#ffc543';c.fillRect(0,0,512,80);
    c.fillStyle='#140f1c';c.font='italic 900 49px Arial';c.textAlign='center';c.fillText('KEEP OUT',256,58);
    for(let i=-1;i<23;i++)for(const y of [0,69]){
      c.fill(new Path2D('M'+(i*24)+' '+y+'h14l-8 11h-14Z'));
    }
    grain(c,512,80,39);
  });
  tape.wrapS=T.RepeatWrapping;
  const tapeMat=painted({map:tape,color:0xcdb08d,side:T.DoubleSide});
  function warning(p,x1,y1,x2,y2,z){
    const m=plane(p,tapeMat,(x1+x2)*.5,(y1+y2)*.5,z,Math.hypot(x2-x1,y2-y1),.151);
    m.rotation.z=Math.atan2(y2-y1,x2-x1);
    const uv=m.geometry.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setX(j,uv.getX(j)*m.geometry.parameters.width/.934);
  }

  // Use the four wall returns for large, independent motifs. No cabinet or
  // video is part of the environment mesh, even when looking from the back.
  const straight=[],corners=[];
  for(let i=0;i<4;i++){
    const side=sub(root,0,0,0,i*pi/2);
    const p=sub(side,0,0,-7.5),q=sub(side,-5.875,0,-5.875,pi/4);
    straight.push(p);corners.push(q);
    wall(p,8.5);wall(q,3.25*Math.SQRT2);
    for(const x of [-4.05,4.01])drain(p,x,.139);
    drain(p,-3.716,.081);
    for(let k=0;k<4;k++){
      const y=5.012+k*.109;
      rod(p,k%2?ink:iron,[-4.24,y,.192],[4.24,y,.192],.044);
      rod(q,k%2?ink:iron,[-2.306,y,.192],[2.306,y,.192],.044);
      const cx=-2+rand()*4;
      wire(p,[[-4.16,6+k*.179,.55],[cx,4.32+rand()*.743,.498+k*.16],[4.12,5.2+k*.09,.33]],.015+k*.004);
      wire(q,[[-2.29,5.26+k*.102,.29],[rand(),4.13+rand()*.452,.552+k*.084],[2.29,5.64+k*.22,.388]],.015+k*.005);
    }
    for(let j=0;j<2;j++){
      const dx=j?1.896:-1.896;
      box(p,iron,dx,6.815,.127,2.421,1.987,.13);
      box(p,ink,dx,6.815,.183,2.352,1.912,.121);
      const tinted=(i+j)%3===0;
      for(let u=0;u<4;u++)for(let w=0;w<3;w++){
        const col=tinted?pick([0xd87236,0xfb9841,0xdd7538,0xaf4b32]):pick([0x282636,0x2a2441,0x392a3b]);
        box(p,col,dx-.842+u*.561,6.226+w*.592,.239,.525,.542,.04,null,trim);
      }
      if(tinted)light(p,0xff6231,dx,6.818,.43,3.5,.245);
      box(p,iron,dx,5.816,.146,2.59,.096,.415);
    }
    for(const s of [-1,1]){
      drain(q,2.08*s,.097);
      drain(q,1.85*s,.061);
    }
    for(let k=0;k<3;k++){
      const x=k===0?-2:1.75;
      crate(q,x,.528*(k===2?1:0),.586,.3*rand()-.15,pick([blue,rust,0x964125,iron]));
    }
    if(i!==1)speaker(q,-.94,0,.675,.138);
    if(i!==2)speaker(q,.984,0,.675,-.237);
    if(i===2)crate(q,.942,0,.51,.23,rust);
    cans(q,.042,6);
    traffic(q,i%2?1.37:-1.43,1.168);
    const slope=[.274,-.121,.472,.219][i];
    for(const s of [-1,1])warning(q,-2.21,1.287+s*slope,2.216,1.134-s*.443,.457+s*.044);
    if(i===2)warning(q,-2.15,2.427,2.147,1.243,.591);
    service(p,-3.139,1.892);
    if(i%2===0)speaker(p,-3.54,0,.453,.181);
    crate(p,-2.575,0,.356,.047,blue);
    crate(p,3.28,0,.533,-.022,rust);
    cans(p,-2.2,5);
    for(let k=0;k<3;k++){
      const x=-3.25+k*.386;
      poster(p,(k+i)%3,x,2.947+rand()*.173,.009+k*.003,.43,.19*rand()-.1);
    }
  }
  mural(corners[0],true);mural(corners[3],false);
  for(const i of [0,3]){
    const p=corners[i];
    ac(p,i?1.231:-1.231,4.265);
    if(i)service(p,1.722,1.741);
  }
  // Hand-painted skyline made of equaliser bars and a fading record sun.
  const evening=texture(768,(c,n)=>{
    const disc=c.createLinearGradient(0,97,0,712);
    disc.addColorStop(0,'#ffdb62');disc.addColorStop(.56,'#ff6842');disc.addColorStop(1,'#db1f7a');
    c.save();c.beginPath();c.arc(384,365,316,0,turn);c.clip();
    c.fillStyle=disc;c.fillRect(35,31,698,692);
    for(let k=0;k<14;k++)c.clearRect(42,355+k*24,679,k+3);
    c.fillStyle='#312945';
    for(let j=0;j<17;j++){
      const h=42+(j*93)%135;
      c.fillRect(44+40*j,566-h,38,h+189);
      c.fillRect(63+40*j,521-h,4,48);
      if(j%2){
        c.fillStyle='#ffa851';
        for(let row=0;row<4;row++)for(let col=0;col<3;col++)c.fillRect(48+40*j+11*col,578-h+13*row,6,6);
        c.fillStyle='#312945';
      }
    }
    c.restore();c.textAlign='center';
    c.save();c.translate(372,389);c.rotate(-.13);c.transform(1,0,-.126,1,0,0);
    c.font='italic 1000 168px sans-serif';c.lineWidth=24;
    c.strokeStyle='#1b1529';c.strokeText('落日禁区',0,0,688);
    c.fillStyle='#ea3357';c.fillText('落日禁区',8,9,688);
    c.fillStyle='#fff2ce';c.fillText('落日禁区',0,0,688);
    c.font='italic 1000 37px monospace';c.fillStyle='#120f23';c.fillRect(-267,34,524,61);
    c.shadowColor=c.fillStyle='#ffac64';c.shadowBlur=7;c.fillText('S U N S E T   /   19:07',0,77,474);
    c.restore();
    c.globalCompositeOperation='destination-out';
    for(let j=0;j<28;j++)c.clearRect(0,j*28,768,3);
    for(let j=0;j<1350;j++)c.clearRect((j*191)%766,(j*563)%768,j%9,j%6);
    c.globalCompositeOperation='source-over';
    for(let i=0;i<180;i++){
      const a=i*2.415,r=344+24*Math.cos(i*3);
      c.fillStyle=i%2?'#ff5758a3':'#ffac4ea6';
      c.fillRect(384+r*Math.cos(a),371+r*Math.sin(a),2+i%4,1+i%5);
    }
  });
  for(const i of [1,2]){
    const p=corners[i];
    if(i===1){
      plane(p,painted({map:evening,color:0xe9baca,transparent:true,depthWrite:false}),0,2.409,.015,3.76,3.62);
      light(p,0xff563c,0,2.1,.078,3.54,.131);
      duct(p,-1.316,5.92,1);
    }else{
      for(let j=0;j<3;j++)poster(p,(i+j)%3,1.07*(j-1),2.319+rand()*.472,.013+j*.005,1.057,.174*rand()-.087);
    }
    if(i===2){ac(p,.87,4.18);service(p,-1.59,1.42);neon(p,i,-.842,3.952,.137,1.42);}
    else neon(p,1,-1.038,4.384,.137,1.309);
  }
  const [back,left,front,right]=straight;
  fireEscape(back);
  duct(back,-3.22,3.841,1);
  shutter(left,-.56,2);ac(left,2.435,3.63);service(left,2.344,1.646);
  duct(left,-3.246,5.928,1);
  shutter(front,.386,0);ac(front,-2.411,3.912);service(front,3.223,2.37);
  shutter(right,.11,3);duct(right,3.221,5.92,-1);service(right,3.223,1.524);
  neon(back,1,1.149,2.333,.185,2.116);
  for(let j=0;j<5;j++){
    const t=j*.114;
    wire(root,[[-7.4,7+t,-4.151+t],[-3,5.479+t,-3.2+t],[3,6.031+t,-4.006+t],[7.26,6.714+t,-4.084+t]],.019);
    wire(root,[[-7.4,7+t,4.147-t],[-3.7,6.47+t,3.771-t],[3.1,5.521+t,3.115-t],[7.28,7.024+t,3.671-t]],.016);
  }

  // Slabs, patched asphalt, coarse aggregate and a shallow pool under the TVs.
  // The wet highlights follow the sight line across the pool as one walks.
  const asphalt=texture(1024,(c,n)=>{
    c.fillStyle='#100e19';c.fillRect(0,0,n,n);
    for(let y=0;y<n;y+=128)for(let x=0;x<n;x+=256){
      const g=c.createLinearGradient(0,y,0,y+128);
      g.addColorStop(0,pick(['#373446','#2c2b41','#40394b','#2a2a42']));
      g.addColorStop(1,'#201c2a');c.fillStyle=g;c.fillRect(x+3,y+3,252,124);
      c.fillStyle='#444257';c.fillRect(x+3,y+4,248,1.5);
      c.fillStyle='#151320';c.fillRect(x+4,y+123,249,4);
      for(let k=0;k<12;k++){
        const u=x+5+rand()*247,w=y+3+rand()*124;
        c.fillStyle=pick(['#a299b349','#100a15a0','#6a524764']);
        c.fillRect(u,w,2+rand()*9,rand()*5+.5);
      }
    }
    for(let j=0;j<37;j++){
      const x=rand()*n,y=rand()*n;
      patch(c,x,y,154,110,'#14101ab2');
      c.beginPath();c.moveTo(x,y);c.strokeStyle='#110c17a0';c.lineWidth=1.4;
      for(let i=1;i<11;i++)c.lineTo(x+rand()*12+i*4,y+rand()*21+i*6);
      c.stroke();
    }
    grain(c,n,n,25);
  });
  asphalt.wrapS=asphalt.wrapT=T.RepeatWrapping;asphalt.anisotropy=4;
  const exposure={value:1};
  const road=new T.ShaderMaterial({
    uniforms:{slab:{value:asphalt},exposure,tint:{value:baseTint}},
    vertexShader:`
      varying vec3 here;
      void main(){
        here=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(here,1.);
      }`,
    fragmentShader:`
      uniform sampler2D slab;
      uniform float exposure;
      uniform vec3 tint;
      varying vec3 here;
      void main(){
        vec2 pos=here.xz;
        vec3 earth=texture2D(slab,pos*.235).rgb;
        float d=length(pos);
        vec2 ripple=texture2D(slab,pos*vec2(.83,1.42)).rg;
        float wet=smoothstep(.004,.032,earth.g*.56+ripple.g*.44);
        float gleam=pow(wet,3.);
        vec2 eye=cameraPosition.xz/max(.01,length(cameraPosition.xz));
        float across=dot(pos,vec2(eye.y,-eye.x));
        float along=dot(pos,eye);
        float fuzz=(earth.g*2.+ripple.x*6.)-.18;
        float arc=across+fuzz;
        float pool=smoothstep(1.3,2.29,d)*(1.-smoothstep(2.2,4.9,along));
        vec3 neon=vec3(.012,.15,.46)*exp(-3.*arc*arc);
        neon+=vec3(.43,.025,.101)*exp(-7.*pow(abs(arc+.82),2.));
        neon+=vec3(.15,.016,.29)*exp(-5.*pow(abs(arc-1.08),2.));
        neon*=smoothstep(.35,1.96,along)*pool;
        // The outer tubes are low, so their colours reflect to the sides
        // of the base too, where the eyes of a standing viewer see the tiles.
        float rim=d-2.04+fuzz;
        neon+=mix(vec3(.12,.008,.155),vec3(.012,.164,.373),.5+.5*sin(pos.y*6.+pos.x*3.+fuzz*3.))
          *exp(-3.*rim*rim);
        float stripe=pos.y+.57*pos.x+1.08+fuzz;
        vec3 sun=vec3(.77,.191,.046)*exp(-4.*stripe*stripe)*(1.-smoothstep(-2.45,-.77,pos.x));
        float ambient=smoothstep(1.38,1.91,d)*(1.-.84*smoothstep(5.21,7.93,d));
        vec3 color=earth*(.149+ambient*.881)+(sun+neon)*(.023+gleam*1.65)*ambient;
        gl_FragColor=vec4(color*exposure*tint,1.);
        #include <colorspace_fragment>
      }`
  });
  plane(root,road,0,-.005,0,17,17).rotation.x=-pi/2;
  // A sunset slit high in the west wall throws a broken fan of light.
  const flareTex=texture(512,(c,n)=>{
    patch(c,135,133,231,221,'#ff793770');
    for(let i=0;i<38;i++){
      const x=39+rand()*147,y=x*.695+rand()*16;
      const grad=c.createLinearGradient(x,y,x+245,y+288);
      grad.addColorStop(0,'#ffb04f2a');grad.addColorStop(1,'#ff7d3e00');c.fillStyle=grad;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+rand()*26,y);c.lineTo(x+388,y+391);c.lineTo(x+315,y+383);c.fill();
    }
    for(let i=0;i<247;i++){
      const q=rand()*190;
      c.fillStyle='#ffa65580';c.fillRect(25+rand()*161+q,64+rand()*91+q,rand()*2+.6,rand()*.96+1);
    }
  });
  const scatter=painted({map:flareTex,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide});
  plane(corners[0],scatter,.59,3.05,.87,5.17,5.03);
  light(corners[0],0xff9e51,-.61,4.19,.971,2.16,.335);
  const slit=texture(512,(c,n)=>{
    c.fillStyle='#140c1900';c.fillRect(0,0,n,n);
    patch(c,246,211,241,187,'#ff7727cb');
    c.save();c.translate(256,216);c.rotate(.489);
    for(let i=-3;i<=2;i++)for(let j=-2;j<2;j++){
      c.fillStyle='#ffc35674';c.fillRect(i*59+4,j*62+3,52,57);
    }
    c.restore();
  });
  const spill=painted({map:slit,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  plane(corners[0],spill,-.965,4.248,.083,3.183,2.771);
  const tubes=new T.BufferGeometry();
  for(const [name,data] of [['position',cablePositions],['normal',cableNormals],['color',cableColors]]){
    tubes.setAttribute(name,new T.Float32BufferAttribute(data,3));
  }
  tubes.setIndex(cableIndex);
  root.add(new T.Mesh(tubes,new T.MeshPhongMaterial({vertexColors:true,specular:0x453643})));
  for(const {shape,mat,rows} of pools.values()){
    const m=new T.InstancedMesh(shape,mat,rows.length);
    for(let i=0;i<rows.length;i++){
      m.setMatrixAt(i,rows[i][0]);m.setColorAt(i,rows[i][1]);
    }
    root.add(m);
  }
  let level=0;
  function toggle(){
    level=(level+1)%3;
    const k=exposure.value=[1,.34,1.36][level];
    sun.intensity=2.65*k;ambient.intensity=1.02*k;fill.intensity=1.1*k;
    for(const [material,color] of lit)material.color.copy(color).multiplyScalar(k);
    for(const [s,a] of lamps)s.material.opacity=a*k;
    trim.color.setScalar(k);
    return ['夕照已恢复','已调暗巷灯','已提亮巷灯'][level];
  }
  return {toggle,tick(t){
    scatter.opacity=.92+.08*Math.sin(t*.715);
  }};
}

