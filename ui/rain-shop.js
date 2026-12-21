import {cabinet} from './rain-crt.js';

// Calibration of the hand-painted shop surfaces to the default viewing position.
// Each solid has its own depth; UVs remain attached to it when the viewer walks.
export function shopKit(tools){
  const {T,shop}=tools;
  const art=new T.Texture(shop);art.colorSpace=T.SRGBColorSpace;
  art.anisotropy=Math.min(4,tools.renderer.capabilities.getMaxAnisotropy());
  art.needsUpdate=true;
  const lit=new T.MeshBasicMaterial({map:art,side:T.DoubleSide});
  const focal=470.5/Math.tan(22*Math.PI/180);
  function at(u,v,z){
    const scale=(5.8-z)/focal;
    return new T.Vector3((u-836)*scale,1.55+(470.5-v)*scale,z);
  }
  function project(mesh){
    mesh.updateWorldMatrix(true,false);
    mesh.geometry=mesh.geometry.clone();
    const {position,uv}=mesh.geometry.attributes,p=new T.Vector3();
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
      const s=focal/(5.8-p.z);
      uv.setXY(i,(836+s*p.x)/1672,(470.5+s*(p.y-1.55))/941);
    }
    uv.needsUpdate=true;
    return mesh;
  }
  return {...tools,art,lit,at,project};
}

export function shopInterior({T,scene,at,lit,art,box,cyl,group,ball,wood,screen,glow,batch,action,preview},windows){
  const shop=group(scene),{sin,cos,PI}=Math;
  const focal=470.5/Math.tan(22*PI/180);
  const oak=wood(0x713819),teak=wood(0x3a1d12),paint=wood(0x22524a);
  const brass=new T.MeshStandardMaterial({color:0xbc834b,roughness:.36,metalness:.63});
  const iron=new T.MeshStandardMaterial({color:0x231e1c,roughness:.35,metalness:.32});
  const trim=lit.clone(),bulbs=lit.clone();
  const point=(color,power,range,x,y,z)=>{
    const l=new T.PointLight(color,power,range,1.7);
    l.position.set(x,y,z);shop.add(l);return l;
  };
  // Combine all static inlaid surfaces by material, independent of the
  // separate hinged doors, solid cases, shelves and CRT glass behind them.
  const sheets=new Map();
  function surface(parent,material,cols,rows,sample){
    let buffer=sheets.get(parent);
    if(!buffer)sheets.set(parent,buffer=new Map());
    let b=buffer.get(material);
    if(!b)buffer.set(material,b={xyz:[],uv:[],indices:[]});
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const [x,y,z,u=x,v=y]=sample(i/cols,j/rows);
      const k=b.xyz.length/3;
      b.xyz.push(...at(x,y,z).toArray());b.uv.push(u/1672,1-v/941);
      if(i&&j)b.indices.push(k-cols-2,k-1,k,k-cols-2,k,k-cols-1);
    }
  }
  function panel(rect,z,mat=trim,src=rect,p=shop,curve=0){
    const [l,t,r,b]=rect,[a,c,d,e]=src;
    surface(p,mat,curve?14:1,curve?8:1,(u,v)=>[
      l+(r-l)*u,t+(b-t)*v,z+curve*16*u*v*(1-u)*(1-v),a+(d-a)*u,c+(e-c)*v
    ]);
  }
  function slab(rect,z,depth,material=teak,corner=0,p=shop){
    const [l,t,r,b]=rect,a=at(l,t,z),end=at(r,b,z);
    return box(p,material,end.x-a.x,a.y-end.y,depth,(a.x+end.x)/2,(a.y+end.y)/2,z-depth/2,corner);
  }
  function inlay(rect,z,d,material=teak,src=rect){
    slab(rect,z-.002,d,material);
    panel(rect,z,trim,src);
  }
  // Recessed service bay with staggered apothecary drawers, hand tools,
  // ceramic plug jars and the repair bench. Keep the wall behind TVs dark.
  box(shop,teak,7.34,3.38,.23,-.22,1.69,-1.93);
  for(const side of [-3.49,2.91])box(shop,oak,.18,3.31,1.93,side,1.68,-.95);
  box(shop,oak,6.65,.19,1.9,-.25,3.04,-.93);
  inlay([115,123,1429,199],-.25,.56);
  inlay([130,174,1410,344],-1.73,.16,teak,[512,183,1096,342]);
  for(const x of [165,383,605,831,1060,1285]){
    inlay([x,228,x+211,364],-1.28,.32,teak,[503,232,714,340]);
    inlay([x,344,x+216,354],-1.19,.58,oak,[512,335,769,345]);
  }
  for(const rect of [[264,190,400,349],[496,190,761,350],[761,190,1068,353],[1068,193,1192,350],[1192,196,1312,322]]){
    inlay(rect,-1.02,.41);
  }
  for(const [x,y,w,h] of [[501,283,163,60],[663,237,46,39],[715,228,81,45],[710,313,63,26],[1007,280,135,65]]){
    inlay([x,y,x+w,y+h],-.94,.15,oak);
  }
  for(let i=0;i<5;i++)for(let j=0;j<3;j++){
    const a=at(524+32*i,291+20*j,-.897);
    ball(shop,brass,.013,.009,.019,a.x,a.y,a.z);
  }
  // The pendant under the lamp shade, the looped wire and real shelving.
  for(const x of [-2.88,-1.13,.26,2.37])box(shop,teak,.045,1.3,.55,x,2.16,-1.42);
  for(const y of [.82,1.49,2.74])box(shop,oak,6.37,.038,.56,-.25,y,-1.54);
  for(let j=0;j<3;j++){
    const ring=new T.Mesh(new T.TorusGeometry(.213-j*.016,.008,7,44),teak);
    ring.position.copy(at(877+j*3,249,-.875+j*.012));shop.add(ring);
  }
  const lamp=at(968,304,-.765);
  cyl(shop,iron,.059,.192,.112,lamp.x,lamp.y+.076,lamp.z,32);
  ball(shop,new T.MeshBasicMaterial({color:0xffe7b2}),.051,.051,.051,lamp.x,lamp.y,lamp.z);
  glow(shop,0xffba55,lamp.x,lamp.y,lamp.z+.074,.72,.32);
  // Counters, separate packing crates and bottom paneling.
  for(const rect of [[239,579,466,659],[466,578,1158,659],[1158,581,1340,659]])inlay(rect,-.095,1.08,oak);
  for(let i=0;i<4;i++){
    const x=470+i*170;
    inlay([x,597,x+165,642],-.081,.091,oak);
    const a=at(x+78,612,-.057);ball(shop,brass,.065,.019,.028,a.x,a.y,a.z);
  }
  // Continue the painted wood across the uninterrupted sill.
  inlay([162,644,384,759],-.068,.255,paint,[390,645,602,754]);
  for(const [x,x2] of [[383,584],[584,763],[763,935],[935,1132],[1132,1325]]){
    inlay([x,644,x2,757],-.067,.24,paint);
    inlay([x,646,x+9,754],-.044,.042,paint);
  }
  panel([65,765,1430,801],.365,trim,[405,766,1315,799]);
  surface(shop,trim,10,4,(u,v)=>{
    const z=-.16+.527*v;
    return [67+1360*u,470.5+focal*(1.55-.173)/(5.8-z),z,424+818*u,751+17*v];
  });
  const step=box(shop,oak,6.52,.172,.97,-.39,.086,-.125);
  step.receiveShadow=true;
  // Glazed green shutters splay forwards from recessed hinges.
  for(const [l,r,nearLeft] of [[84,271,true],[1303,1418,false]]){
    const doorZ=u=>-.085+.346*(nearLeft?1-u:u);
    const door=(u,v)=>{
      const inner=nearLeft?u:1-u;
      return [l+(r-l)*u,180+47*inner+v*(590-83*inner),doorZ(u)];
    };
    surface(shop,trim,14,2,(u,v)=>door(u,v*(nearLeft?.75:1)));
    if(nearLeft)surface(shop,trim,14,2,(u,v)=>[...door(u,.75+.25*v),1311+92*u,590+146*v]);
    for(const u of [0,1]){
      const pt=at(l+u*(r-l),475,doorZ(u));
      box(shop,paint,.052,2.68,.064,pt.x,1.51,pt.z-.023);
      for(const y of [.39,1.39,2.57])cyl(shop,brass,.019,.133*.14,.12,pt.x,y,pt.z+.022);
    }
  }
  // Plaster reveals and the old enamel sign have actual thickness.
  slab([0,92,106,805],-.02,.98,0x916f5b);
  panel([0,409,106,795],-.002,lit,[1415,502,1519,693]);
  panel([0,87,101,409],-.002,lit);
  inlay([1404,92,1524,794],.018,.96,0x9f8771);
  const sign=group(scene);
  slab([1435,186,1522,501],.09,.13,brass,.035,sign);
  panel([1435,187,1522,500],.098,bulbs,undefined,sign,.008);
  // Join the support beams to the roof, closing the wall above the window.
  inlay([74,89,1541,188],.161,.64);
  for(const x of [147,332,588,680,938,1321])inlay([x,116,x+52,195],.174,.32);
  const screenLight=point(0xffbf8b,.72,2.27,-2.49,1.15,.84);
  // CRT cabinet castings. Each video, including embedded webpages, lives
  // inside its own physical bezel. The painted phosphor is only for the tour.
  for(const [i,{shell,glass,z}] of windows.entries()){
    const [l,t,r,h]=shell,c=glass[2];
    const tube=cabinet({T,shop,at,trim,iron,oak,slab},i,windows[i]);
    screen(shop,i,tube.w,tube.h,tube.x,tube.y,z,preview?{glass,art}:null);
    // Hard keys, the two tuning knobs, and the speaker grille stand proud.
    const big=i===1||i===4;
    const u=(r+c)/2-1,rad=big?13.5:7.15;
    for(let j=0;j<2;j++){
      const v=t+(big?49:25)+j*rad*2.72,p=at(u,v,z+.018);
      const k=rad*(5.8-z)/focal;
      cyl(shop,iron,k,k,.041,p.x,p.y,p.z,24).rotation.x=PI/2;
      cyl(shop,brass,k*.86,k*.86,.043,p.x,p.y,p.z,24).rotation.x=PI/2;
      cyl(shop,iron,k*.76,k*.76,.048,p.x,p.y,p.z,24).rotation.x=PI/2;
      box(shop,brass,.008,k*1.15,.01,p.x,p.y,p.z+.026).rotation.z=i*.39+j;
    }
    if(big)for(let j=0;j<14;j++){
      const p=at(u,460+4.9*j,z+.004);
      box(shop,iron,.143,.009,.01,p.x,p.y,p.z);
    }
    for(const x of [l+17,r-17]){
      const p=at(x,h,z-.06);
      box(shop,iron,.095,.057,.24,p.x,p.y-.016,p.z);
    }
    if(i===0||i===2)inlay([l-2,h,r+2,h+17],z+.003,.709,oak);
  }

  const lights=[];
  const sways=[];
  for(const [u,v] of [[455,196],[1126,196]]){
    const z=.372,p=at(u,v,z),r=.232;
    const swivel=group(scene,p.x,p.y+r+.135,z);
    const body=group(swivel,0,-r-.135,0);
    const paper=texturePaper(T,art,u);
    const silk=new T.Mesh(new T.SphereGeometry(r,36,22),paper);
    silk.scale.y=.97;body.add(silk);
    const latitude=silk.geometry.attributes.uv;
    for(let j=0;j<latitude.count;j++){
      const a=latitude.getX(j)*2*PI;
      latitude.setX(j,.5-.5*cos(a*3));
    }
    for(const side of [-1,1]){
      cyl(body,teak,.083,.083,.031,0,side*.228,0,24);
      cyl(body,brass,.088,.088,.009,0,side*.21,0,24);
    }
    cyl(body,teak,.005,.005,.157,0,.307,0);
    const rib=new T.TorusGeometry(r+.001,.0025,4,24,PI);
    for(let band=0;band<16;band++){
      const arc=new T.Mesh(rib,teak);
      arc.rotation.order='YXZ';arc.rotation.z=-PI/2;arc.rotation.y=band*PI/8;
      arc.scale.x=.97;body.add(arc);
    }
    batch(body);
    cyl(body,brass,.016,.01,.065,0,-.275,0);
    const tassel=group(body,0,-.29,0);
    for(let i=-3;i<=3;i++)cyl(tassel,0xa1300f,.004,.006,.134,i*.004,-.069,0,6).rotation.z=i*.017;
    const halo=glow(body,0xff922e,0,0,.06,1.9,.237);
    lights.push(point(0xffa458,3.05,3.69,p.x,p.y-.15,z+.268));
    sways.push({swivel,body,halo,tassel,paper});
  }
  let on=true;
  function switchLight(){
    on=!on;
    trim.color.setScalar(on?1:.33);
    bulbs.color.setScalar(on?1:.26);
    lights.forEach(l=>l.intensity=on?3.05:.17);
    sways.forEach(({paper,halo})=>{
      paper.color.setScalar(on?1:.14);halo.visible=on;
    });
    return on?'光影杂货铺 · 店灯亮了':'店灯调暗了，留一盏工作灯';
  }
  for(const {body} of sways)action(body,'切换店灯',switchLight);
  action(sign,'切换店灯',switchLight);
  for(const [parent,buffer] of sheets)for(const [material,b] of buffer){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(b.xyz,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
    g.setIndex(b.indices);parent.add(new T.Mesh(g,material));
  }
  batch(shop);
  return t=>{
    screenLight.intensity=.72+.034*sin(t*2)+.023*cos(t*3.47);
    sways.forEach(({swivel,tassel},j)=>{
      swivel.rotation.z=.014*sin(t*1.31+j);
      tassel.rotation.z=.074*cos(2.25*t+.42*j);
    });
  };
}

// Wrap the central paper strip around the lantern; angle-dependent ribs
// remain visible from both the street and the doorway.
function texturePaper(T,art,u){
  const tex=art.clone();
  tex.repeat.set(77/1672,74/941);tex.offset.set((u-38)/1672,1-233/941);
  tex.needsUpdate=true;
  return new T.MeshBasicMaterial({map:tex});
}
