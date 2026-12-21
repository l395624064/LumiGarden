import {focal} from './cockpit-kit.js';

// Individual monitor racks. The two centre panels share a stepped cowl.
// These are real apertures: the case never contains a second painted video.
export function monitors({T,scene,box,group,windows,screen,skin,at,panel,texture,config}){
  const rack=group(scene),stills=[],lamps=[];
  const metal=new T.MeshStandardMaterial({color:0x212132,metalness:.36,roughness:.52});
  const rubber=new T.MeshBasicMaterial({color:0x0a0c18,side:T.DoubleSide});
  const warm=new T.MeshBasicMaterial({color:0xffe5a4});
  const film=texture(256,(c,n)=>{
    const g=c.createLinearGradient(0,0,n*.17,n*.91);
    g.addColorStop(0,'#b9ddff23');g.addColorStop(.28,'#adc8ff04');
    g.addColorStop(.285,'#64708a00');g.addColorStop(1,'#61496d10');
    c.fillStyle=g;c.fillRect(0,0,n,n);
    for(let j=0;j<16;j++){
      c.strokeStyle='rgba(3,7,18,'+(.16*(1-j/16)**2)+')';
      c.strokeRect(j/2,j,n-j,n-2*j);
    }
  });
  const glass=new T.MeshBasicMaterial({map:film,transparent:true,depthWrite:false});
  const outline=[
    [[541,446],[577,398],[1096,398],[1130,446],[1129,582],[544,582]],
    [[340,523],[396,420],[432,409],[528,418],[558,451],[566,590],[382,609]],
    [[1115,452],[1145,418],[1240,409],[1276,419],[1334,521],[1290,609],[1107,590]]
  ];
  const rings=windows.map(({rim,rect:[l,t,r,b]},i)=>{
    const d=i<2?2.54:2.07;
    const hole=rim.map(([x,y])=>[x,y,d]);
    const inner=hole.map(([x,y])=>[x*.984+(l+r)*.008,y*.968+(t+b)*.016,d+.035]);
    for(let j=0;j<hole.length;j++){
      const k=(j+1)%hole.length;
      panel(rack,[hole[j],hole[k],inner[k],inner[j]],rubber,0).userData.blocksScreen=true;
    }
    const poster=panel(rack,inner.map(([x,y,d])=>[x,y,d+.002]),skin,0);
    poster.visible=false;stills.push(poster);
    return hole;
  });
  for(let i=0;i<3;i++){
    const depth=i?2.07:2.54;
    const slab=panel(rack,outline[i].map(([x,y])=>[x,y,depth]),skin,.11,rings.slice(i*2,i*2+2));
    slab.userData.blocksScreen=true;
  }
  for(const [i,{rect:[l,t,r,b],slope=0}] of windows.entries()){
    const side=i<2?0:i<4?-1:1;
    const d=side?2.29:2.655,cx=(l+r)/2,cy=(t+b)/2;
    const mount=group(rack);
    mount.position.copy(at(cx,cy,d));
    mount.rotation.order='ZYX';
    mount.rotation.z=-Math.atan(slope);
    mount.rotation.y=-side*.28;
    // Side panels recede toward the middle of the dashboard.
    const w=(r-l+(side?6:1))*d/focal/(side?1.08:1);
    const h=w*9/16;
    box(mount,metal,w+.014,h+.018,.085,0,0,-.052,.006);
    screen(mount,i,w,h,0,0,0);
    if(config.overlay){
      const lens=new T.Mesh(new T.PlaneGeometry(w,h),glass);
      lens.position.z=.0017;mount.add(lens);
    }
    if(i===2||i===4){
      const p=at(i===2?500:1170,425,2.067);
      const strip=box(rack,warm,.069,.004,.006,p.x,p.y,p.z);
      strip.rotation.z=-slope;
      lamps.push(strip);
    }
  }
  return {
    snapshot(flag){for(const poster of stills)poster.visible=flag;},
    lamps
  };
}
