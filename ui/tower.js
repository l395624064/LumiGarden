import {moths} from './tower-moths.js';
import {alley} from './tower-alley.js';
import {tubeBank} from './tower-sets.js';

const eye=[0,2.08,6.35],target=[0,2.08,0];
const tau=Math.PI*2;

export function tower(tools){
  const {T,scene,shop,box,cyl,group,glow,batch,texture}=tools;
  const art=new T.Texture(shop);
  art.colorSpace=T.SRGBColorSpace;art.needsUpdate=true;
  art.anisotropy=Math.min(8,tools.renderer.capabilities.getMaxAnisotropy());
  const street=alley({...tools,art}),flock=moths(tools);
  const bank=group(scene),yard=group(scene);
  tubeBank({...tools,art},bank,street.toggle,flock.toggle);
  const ebony=0x17131f,dull=0x55404a;
  const wire=new T.MeshStandardMaterial({color:0x15101d,roughness:.48});
  const v=(...xyz)=>new T.Vector3(...xyz);
  function cable(points,r=.013){
    const curve=new T.CatmullRomCurve3(points.map(p=>v(...p)));
    yard.add(new T.Mesh(new T.TubeGeometry(curve,28,r,6,false),wire));
  }
  // An equipment turntable with stepped cable trunks between the four tiers.
  for(const [rad,y,h,count] of [[1.72,.059,.118,8],[1.532,.952,.048,8],[1.196,2.355,.05,8],[.715,3.395,.054,8]]){
    const disc=cyl(yard,dull,rad,rad,h,0,y,0,count);
    disc.rotation.y=Math.PI/count;
    cyl(yard,ebony,rad*.994,rad*.994,.018,0,y-.008,0,count).rotation.y=disc.rotation.y;
  }
  for(const [rad,y,h] of [[1.15,.54,.84],[.795,1.656,1.352],[.572,2.876,.978]]){
    cyl(yard,ebony,rad,rad,h,0,y,0,16);
  }
  const radial=(a,r,y)=>[Math.sin(a)*r,y,Math.cos(a)*r];
  for(let i=0;i<8;i++){
    const a=i*tau/8+tau/16;
    const locker=group(yard,...radial(a,1.468,.534));locker.rotation.y=a;
    box(locker,dull,.103,.78,.18,0,0,0,.018);
    for(const side of [-1,1]){
      const b=a+side*.026;
      cable([radial(b,1.49,.93),radial(a,1.65,.69),radial(b,1.68,.13),
        radial(a,1.85,.021),radial(a+.175*side,2.27,.018),radial(a+.49*side,2.21,.022),
        radial(a+.74*side,1.57,.074)],.012+.003*(i%3));
    }
    if(i%2===0){
      const c=a+tau/16;
      const support=group(yard,...radial(c,1.39,1.65));support.rotation.y=c;
      box(support,ebony,.25,1.36,.19,0,0,0,.014);
      for(let n=0;n<12;n++)box(support,dull,.2,.024,.028,0,.55-n*.071,.103,.006);
      cable([radial(c,1.3,2.34),radial(c,1.57,2.26),radial(c-.018,1.63,1.79),radial(c+.039,1.62,1.17),radial(c,1.46,.96)],.019);
    }
  }
  // Retractable aerials on the top set.
  cyl(yard,ebony,.074,.105,.065,0,4.203,.212,18);
  for(const side of [-1,1]){
    const pole=group(yard,side*.038,4.214,.212);pole.rotation.z=side*.89;
    cyl(pole,0xa68b7f,.008,.016,.466,0,.233,0,8);
    cyl(pole,0xe9b08e,.005,.008,.156,0,.538,0,8);
    box(pole,ebony,.026,.038,.026,0,.617,0,.01);
  }
  // A low octagonal cordon never crosses the main screens, from any angle.
  const warning=texture(512,(c,n)=>{
    c.canvas.height=80;c.fillStyle='#ffc12e';c.fillRect(0,0,n,80);
    c.fillStyle='#261519';c.font='italic 900 56px Arial';c.textAlign='center';
    c.fillText('KEEP OUT',256,60);
    for(let x=0;x<n;x+=22)for(const y of [0,70]){
      c.beginPath();c.moveTo(x,y);c.lineTo(x+11,y);c.lineTo(x+4,y+10);c.lineTo(x-7,y+10);c.fill();
    }
  });
  warning.wrapS=T.RepeatWrapping;
  const ribbon=new T.MeshBasicMaterial({map:warning,color:0xf0bf96,side:T.DoubleSide});
  function tape(a,b,sag){
    const A=v(...a),B=v(...b),len=A.distanceTo(B);
    const g=new T.PlaneGeometry(1,1,24,1),{position,uv}=g.attributes;
    for(let i=0;i<position.count;i++){
      const f=uv.getX(i),p=A.clone().lerp(B,f);
      position.setXYZ(i,p.x,p.y+.083*(uv.getY(i)-.5)-sag*4*f*(1-f),p.z);
      uv.setX(i,f*len/.547);
    }
    yard.add(new T.Mesh(g,ribbon));
  }
  for(let i=0;i<8;i++){
    const a=(i+.5)*tau/8,b=a+tau/8;
    const [x,,z]=radial(a,2.46,0);
    cyl(yard,ebony,.121,.156,.065,x,.034,z);
    cyl(yard,dull,.026,.04,.489,x,.281,z);
    for(const y of [.17,.439,.494])cyl(yard,0xb68948,.042,.042,.028,x,y,z);
    tape(radial(a,2.46,.48),radial(b,2.46,.157),.08);
    tape(radial(a,2.46,.2),radial(b,2.46,.42),.038);
  }
  const halo=glow(scene,0xff7649,-2.9,3.62,1.28,2.03,.14);
  batch(yard);batch(bank);
  return {art,eye,target,farEye:[0,2.84,6.55],farTarget:target,aspect:1672/941,
    orbit:{min:3.19,max:6.55},
    tick(t){street.tick(t);flock.tick(t);halo.material.opacity=.12+.02*Math.sin(t*1.58);}};
}
