// A winter street in metres. The shop faces +Z. The window and the moving
// droplets sit in front of six separate, selectable video surfaces.
export function snow({T,scene,screen,box,wood,glow,batch,snowfall=1}) {
  const {sin,cos,PI,min,max}=Math, tau=2*PI;
  let seed=42321;
  const rand=(low=0,high=1)=>low+(high-low)*((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const pick=list=>list[Math.floor(rand()*list.length)];
  const vec=(x,y,z)=>new T.Vector3(x,y,z);
  const brown=0x67392a, oak=0x955434, claret=0x6a261d, dark=0x2f2022, gold=0xc98a4b,
    slate=0x29334a, frost=0xe1efff, ice=0xb5cee5, pine=0x244744;
  scene.background=new T.Color(0x19233e);
  scene.fog=new T.FogExp2(0x253453,.019);
  scene.add(new T.HemisphereLight(0xccdcff,0x766074,1.32));
  const moon=new T.DirectionalLight(0xaccdff,1.95);
  moon.position.set(5,10,5); moon.castShadow=true;
  Object.assign(moon.shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:.5,far:24});
  moon.shadow.camera.updateProjectionMatrix();
  moon.shadow.mapSize.set(1536,1536);
  moon.shadow.normalBias=.013;moon.shadow.bias=-.00035;
  scene.add(moon);
  function lamp(x,y,z,power,distance,color=0xffad59) {
    const light=new T.PointLight(color,power,distance,1.7);
    light.position.set(x,y,z);scene.add(light);
    return light;
  }
  const shopLight=lamp(.13,2.87,1.32,2.55,4.1,0xffbf7c);
  lamp(-2.36,1.82,1.04,4.3,3.9);
  lamp(2.02,1.99,.95,3.6,3.7);

  // Tiny screws, snow caps, roof tiles and timber joints share a handful of
  // instance buffers. Keep the displays outside these batches for ray casting.
  const matte=new T.MeshStandardMaterial({roughness:.82});
  const brass=new T.MeshStandardMaterial({metalness:.44,roughness:.34});
  const pavement=new T.MeshStandardMaterial({metalness:.15,roughness:.24});
  const unlit=new T.MeshBasicMaterial({toneMapped:false});
  const shape={
    block:new T.BoxGeometry(), dome:new T.SphereGeometry(1,10,7),
    tube:new T.CylinderGeometry(1,1,1,16), taper:new T.CylinderGeometry(.35,1,1,7),
    cone:new T.ConeGeometry(1,1,9), bead:new T.SphereGeometry(1,6,4)
  };
  const batches=new Map(),matrix=new T.Matrix4(),rot=new T.Quaternion(),up=vec(0,1,0);
  function add(kind,color,x,y,z,w,h,d,q,mat=matte) {
    const key=kind+mat.id;
    if(!batches.has(key))batches.set(key,{geom:shape[kind],mat,items:[]});
    batches.get(key).items.push([matrix.compose(vec(x,y,z),q||rot.identity(),vec(w,h,d)).clone(),new T.Color(color)]);
  }
  const turn=(x,y=0,z=0)=>rot.setFromEuler(new T.Euler(x,y,z));
  const block=(c,w,h,d,x,y,z,q,mat)=>add('block',c,x,y,z,w,h,d,q,mat);
  const oval=(c,x,y,z,a,b,d,mat)=>add('dome',c,x,y,z,a,b,d,null,mat);
  const dot=(c,x,y,z,a,b=a,d=a,mat)=>add('bead',c,x,y,z,a,b,d,null,mat);
  function rod(c,a,b,r,kind='tube',mat) {
    const dir=vec(...b).sub(vec(...a)),length=dir.length();
    const [x,y,z]=a.map((v,i)=>(v+b[i])/2);
    add(kind,c,x,y,z,r,length,r,rot.setFromUnitVectors(up,dir.normalize()),mat);
  }
  function assemble() {
    const color=new T.Color();
    for(const {geom,mat,items} of batches.values()) {
      const mesh=new T.InstancedMesh(geom,mat,items.length);
      items.forEach(([pose,tint],i)=>{mesh.setMatrixAt(i,pose);mesh.setColorAt(i,color.copy(tint));});
      mesh.receiveShadow=mat!==unlit;
      mesh.castShadow=mat===matte && geom!==shape.bead;
      scene.add(mesh);
    }
    batches.clear();
  }
  function texture(w,h,paint) {
    const c=document.createElement('canvas');
    c.width=w;c.height=h;paint(c.getContext('2d'),w,h);
    const map=new T.CanvasTexture(c);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
  }
  function plane(w,h,x,y,z,mat) {
    const face=new T.Mesh(new T.PlaneGeometry(w,h),mat);
    face.position.set(x,y,z);scene.add(face);return face;
  }
  function lettering(words,w,h,x,y,z) {
    const map=texture(words.length===1?200:1024,200,(g,W,H)=>{
      g.textAlign='center';g.textBaseline='middle';
      g.font='bold 157px KaiTi, STKaiti, SimSun, serif';
      g.shadowColor='#f78d30';g.shadowBlur=10;
      g.fillStyle='#ffe3a4';
      [...words].forEach((ch,i)=>g.fillText(ch,W*(i+.5)/words.length,H*.53));
    });
    plane(w,h,x,y,z,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  }

  // Rounded, veneered cabinets. The speakers, brass edging and both indexed
  // knobs are actual relief, so the controls remain legible from an angle.
  const walnut=wood(0x84402a), honey=wood(0xd38c4f), rose=wood(0x793326);
  const frameWood=wood(0x78422b), shelfWood=wood(0x75432e);
  const rubber=new T.MeshStandardMaterial({color:0x211a1b,roughness:.65});
  // Extrude the bezel through several rounded profiles. The outer brass lip
  // rolls into a deep graphite surround which overlaps the CRT corners.
  function bezelGeometry() {
    const pos=[],colors=[],faces=[],steps=40;
    const sections=[
      [.902,.661,.043,.11,0x734630],[.899,.657,.047,.149,0xc08951],
      [.892,.650,.049,.155,0xffd493],[.881,.639,.053,.157,0xe8af75],
      [.873,.631,.055,.151,0x43312c],[.859,.617,.065,.174,0x5c4640],
      [.845,.603,.068,.18,0x64504a],[.821,.579,.082,.177,0x31272a],
      [.805,.563,.091,.164,0x171317],[.804,.562,.092,.144,0x100f14]
    ];
    sections.forEach(([w,h,r,z,c],i)=>{
      for(let j=0;j<steps;j++) {
        const q=Math.floor(j/10),angle=(q+(j%10)/9)*PI/2;
        pos.push((q===0||q===3?1:-1)*(w/2-r)+cos(angle)*r,
          (q<2?1:-1)*(h/2-r)+sin(angle)*r,z);
        colors.push(...new T.Color(c).multiplyScalar(.91+.15*sin(angle)-.11*cos(angle)).toArray());
        if(i){
          const a=(i-1)*steps+j,b=(i-1)*steps+(j+1)%steps;
          faces.push(a,b,b+steps,a,b+steps,a+steps);
        }
      }
    });
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setIndex(faces);geometry.computeVertexNormals();
    return geometry;
  }
  const bezel=bezelGeometry();
  const rim=new T.MeshStandardMaterial({vertexColors:true,roughness:.41,metalness:.22,side:T.DoubleSide});
  const dialMap=texture(384,384,(g,W,H)=>{
    g.translate(W/2,H/2);
    g.fillStyle='#3a2420';g.beginPath();g.arc(0,0,191,0,tau);g.fill();
    g.strokeStyle='#e5ba7e';g.lineWidth=4;
    g.beginPath();g.arc(0,0,184,.68*PI,2.32*PI);g.stroke();
    g.rotate(-.8*PI);
    for(let i=0;i<=40;i++){
      g.fillStyle='#f7d9a6';g.fillRect(-2,-181,4,i%5?12:30);g.rotate(PI*.04);
    }
  });
  const dialMat=new T.MeshBasicMaterial({map:dialMap,alphaTest:.5});
  function cabinet(i) {
    const x=((i%3)-1)*1.128, y=i<3?1.904:1.098;
    const cx=x-.078, right=x+.453;
    const finish=[walnut,honey,rose,honey,rose,walnut][i];
    box(scene,finish,1.096,.739,.565,x,y,-.173,.038);
    box(scene,rubber,.879,.641,.029,cx,y+.008,.119,.014);
    const trim=new T.Mesh(bezel,rim);
    trim.position.set(cx,y+.008,0);scene.add(trim);
    screen(scene,i,.842,.594,cx,y+.008,.141,'snow');
    block(dark,.147,.637,.012,right,y+.006,.113);
    block(0x8c5231,.134,.616,.012,right,y+.006,.121);
    for(const s of [-1,1])block(gold,.003,.622,.008,right+s*.068,y+.006,.127,null,brass);
    for(const height of [.219,.068]) {
      const cy=y+height;
      plane(.136,.136,right,cy,.129,dialMat);
      rod(0xe1ab71,[right,cy,.13],[right,cy,.153],.049,'tube',brass);
      rod(dark,[right,cy,.152],[right,cy,.183],.044);
      rod(0xc08d57,[right,cy,.182],[right,cy,.186],.039,'tube',brass);
      rod(0x452923,[right,cy,.185],[right,cy,.19],.034);
      const a=rand(-2.2,2.2);
      block(0xffdfaa,.006,.031,.004,right-sin(a)*.016,cy+cos(a)*.016,.192,turn(0,0,a),unlit);
    }
    block(0x251d1b,.113,.193,.011,right,y-.1,.13);
    for(let j=0;j<16;j++)
      block(0xac7045,.11,.005,.011,right,y-.19+.012*j,.14);
    for(let j=0;j<3;j++)
      block(j===2?0xd6a567:0x352526,.029,.029,.031,right-.036+.036*j,y-.235,.139,null,brass);
    dot(0xff6328,right+.033,y-.281,.135,.007,.006,.006,unlit);
    for(const sign of [-1,1]){
      dot(0xe8ae69,right+.052*sign,y+.302,.131,.004);
      block(dark,.115,.039,.34,x+sign*.372,y-.383,-.174);
      for(let j=0;j<9;j++)block(0x311e18,.003,.174,.011,x+sign*.549,y+.108,-.341+j*.029);
    }
    block(0xb8834b,.082,.013,.004,cx,y-.344,.112,null,brass);
  }
  for(let i=0;i<6;i++)cabinet(i);

  // Recessed shop window and its interior. The floor of each shelf projects
  // forward a little, leaving room for the glass and a snow-covered sill.
  block(0x342327,3.7,2.22,.08,0,1.52,-.69);
  for(let i=-16;i<=16;i++)block(i%2?0x543022:0x472822,.105,2.17,.037,i*.109,1.55,-.632);
  for(const y of [.67,1.476,2.307]) {
    box(scene,shelfWood,3.55,.059,.843,0,y,-.192,.008);
    block(0xb77943,3.54,.012,.012,0,y+.017,.235);
  }
  for(const x of [-1.806,1.806]){
    box(scene,frameWood,.146,2.73,.94,x,1.58,-.147,.014);
    block(gold,.012,1.776,.011,x-Math.sign(x)*.043,1.516,.332,null,brass);
  }
  for(const y of [.578,2.442])
    box(scene,frameWood,3.78,.122,.324,0,y,.243,.014);
  box(scene,frameWood,3.91,.083,.462,0,.556,.291,.014);
  for(const y of [.402,.132])block(oak,3.69,.042,.115,0,y,.287);
  for(let i=-11;i<=11;i++)block(i%2?brown:0x73422d,.155,.52,.086,.161*i,.295,.234);
  for(const x of [-.944,.944]){
    block(0xffc277,1.49,.038,.055,x,2.358,.207);
    block(0xffe6ae,1.44,.025,.036,x,2.341,.234,null,unlit);
    glow(scene,0xff982d,x,2.345,.259,1,.29).scale.set(2.05,.39,1);
  }
  // Timber-framed shop. Leave an actual recess for the display instead of
  // placing the television screens on a solid front wall.
  const wall=0xc39f80, centre=-.57;
  block(wall,5.34,2.93,2.18,centre,1.602,-1.79);
  block(wall,1.38,2.84,.76,-2.55,1.573,-.324);
  block(brown,5.45,.21,3.05,centre,.102,-1.256);
  block(brown,5.44,.38,3.17,centre,2.917,-1.246);
  for(const x of [-3.225,-1.9,1.92,2.076]){
    block(brown,.146,3.07,.199,x,1.606,.194);
    block(0x5d6070,.201,.324,.245,x,.186,.2);
    for(const y of [.363,2.459,2.796])
      block(oak,.18,.072,.215,x,y,.21);
  }
  // Recessed entry with lattice glazing and twin pull rings.
  const paper=0xffb45e;
  block(dark,1.252,2.571,.17,-2.555,1.529,.077);
  for (const x of [-2.841,-2.262]) {
    block(oak,.561,2.344,.08,x,1.501,.189);
    block(0x542c22,.463,.517,.025,x,.694,.235);
    block(paper,.457,1.463,.012,x,1.802,.239,null,unlit);
    for(let i=-2;i<=2;i++)block(brown,.018,1.473,.04,x+i*.092,1.802,.257);
    for(let i=-5;i<=5;i++)block(brown,.475,.019,.042,x,1.802+.132*i,.257);
    block(claret,.33,.33,.033,x,1.80,.29,turn(0,0,PI*.25));
    lettering('福',.284,.284,x,1.8,.309);
    const lockX=x+(x< -2.55 ? .202 : -.202);
    rod(gold,[lockX,.931,.235],[lockX,.931,.298],.044,'tube',brass);
    for(let k=0;k<10;k++){
      const p=a=>[lockX+.045*sin(a),.873+.045*cos(a),.311];
      rod(gold,p(k*tau/10),p((k+1)*tau/10),.007,'tube',brass);
    }
  }
  for(let i=0;i<3;i++)block(0x686472,1.52,.103,.931-i*.245,-2.551,.064+i*.093,.435-i*.125);
  for(const x of [-3.276,2.137]) {
    for(const z of [-2.86,-1.84,-.82,.116])block(brown,.145,2.96,.148,x,1.626,z);
    for(const y of [.285,.86,2.377,2.77])block(brown,.154,.092,3.04,x,y,-1.373);
    const sign=Math.sign(x);
    block(0x6d4738,.096,2.72,2.883,x,1.559,-1.38);
    for(const z of [-2.35,-1.322,-.34]) {
      block(0xe89854,.015,1.315,.815,x+sign*.062,1.61,z,null,unlit);
      for(let i=-3;i<=3;i++){
        block(brown,.044,1.348,.023,x+sign*.076,1.61,z+i*.119);
        block(brown,.048,.027,.854,x+sign*.076,1.61+i*.199,z);
      }
    }
  }
  for(let i=0;i<7;i++)block(brown,.117,2.91,.155,-3.233+i*.89,1.563,-2.889);
  for(const y of [.202,.886,2.508,2.89])block(brown,5.42,.124,.187,centre,y,-2.897);
  block(oak,5.54,.124,.209,centre,2.538,.358);
  block(0x48271e,5.52,.095,.204,centre,3.037,.369);
  for(let j=-3;j<=3;j++){
    const x=centre+j*.866;
    for(let i=0;i<3;i++)
      block(j%2?brown:oak,.178+i*.104,.082,.236+i*.156,x,2.771+i*.086,.317+i*.078);
    for(const s of [-1,1])rod(brown,[x,2.876,.50],[x+s*.234,2.949,.68],.046);
  }
  for(let j=0;j<32;j++)
    block(j%2?0x7f4530:0x874c32,.074,.078,.528,-3.256+j*.173,2.993,.472,turn(.14));
  // Lacquered fascia with inlaid corners.
  block(gold,2.062,.497,.084,0,2.803,.596,null,brass);
  block(0x441d1b,2.018,.454,.096,0,2.803,.61);
  block(0x233739,1.928,.393,.019,0,2.803,.662);
  for(const s of [-1,1])for(const v of [-1,1]){
    block(gold,.151,.015,.014,.836*s,2.803+.151*v,.678,null,brass);
    block(gold,.014,.102,.014,.906*s,2.803+.106*v,.678,null,brass);
    dot(gold,.848*s,2.803+.091*v,.689,.024);
  }
  lettering('映雪電器',1.533,.342,0,2.803,.685);

  // Upturned eaves. Profiled, overlapping clay tiles are generated as two
  // continuous meshes. A separate uneven blanket stops above their exposed ends.
  const wide=3.242, ridgeZ=-1.528;
  function roofHeight(u,v) {
    return 3.021+.665*v+.546*v*v+(.345-.254*v)*u**8;
  }
  function roof(side,snow) {
    const nx=snow?138:276,ny=snow?20:36;
    const pos=[],idx=[],tones=[];
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++) {
      const u=2*i/nx-1, x=centre+u*wide;
      const edge=.077+.053*sin(u*14)+.031*sin(u*37)+.014*sin(u*91);
      const v=snow?edge+(1-edge)*j/ny:j/ny;
      const channel=.5+.5*cos(u*46*PI);
      const thickness=snow ? .057+.085*min(1,j/2)+.017*sin(21*u+v*4)+.018*channel+rand(-.012,.012)
        :.034*channel+.016*(1-j%3/3);
      const y=roofHeight(u,v)+thickness;
      pos.push(x,y,ridgeZ+side*(1-v)*2.333);
      const tone=snow?rand(.89,1):(.65+.21*channel+rand(-.06,.064));
      tones.push(tone,tone,tone);
      if(i&&j) {
        const a=j*(nx+1)+i,b=a-1,c=a-nx-2,d=a-nx-1;
        if(side===1)idx.push(c,d,a,c,a,b);
        else idx.push(c,a,d,c,b,a);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(tones,3));
    geometry.setIndex(idx);geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({
      color:snow?frost:0x485574,vertexColors:true,roughness:snow ? .94 : .62,side:T.DoubleSide
    }));
    mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);
    for(let i=0;i<=46;i++){
      const u=2*i/46-1, x=centre+wide*u, y=roofHeight(u,0);
      if(!snow) {
        const z=ridgeZ+side*2.345;
        rod(slate,[x,y+.01,z],[x,y+.075,z-side*.211],.058);
        rod(0x49556b,[x,y+.01,z],[x,y+.01,z+side*.018],.047);
        dot(0x8591a2,x,y+.01,z+side*.023,.019,.019,.008);
        if(i!==46)rod(dark,[x-.003,y-.046,z-side*.069],
          [x+wide/23+.003,roofHeight(u+1/23,0)-.046,z-side*.069],.074);
      } else {
        const v=.077+.053*sin(u*14)+.031*sin(u*37)+.014*sin(u*91);
        oval(frost,x,roofHeight(u,v)+.058,ridgeZ+side*(1-v)*2.333,
          rand(.105,.167),rand(.049,.083),rand(.105,.183));
        if(side===1&&rand()<.44) {
          const z=ridgeZ+2.349;
          const length=Math.abs(x)<1.1?rand(.072,.138):rand(.082,.28);
          rod(ice,[x,y+.025,z],[x,y-length,z],rand(.008,.022),'cone');
        }
      }
    }
  }
  for(const side of [-1,1]){
    roof(side,false);roof(side,true);
    for(let i=0;i<12;i++) {
      const edge=j=>[centre+side*wide,roofHeight(1,j/12)+.142,ridgeZ-2.333*(1-j/12)];
      for(const s of [-1,1]){
        const a=edge(i),b=edge(i+1);
        a[2]=ridgeZ+s*(a[2]-ridgeZ);b[2]=ridgeZ+s*(b[2]-ridgeZ);
        rod(slate,a,b,.089);
        a[1]+=.079;b[1]+=.079;
        rod(frost,a,b,.052);
      }
    }
    for(let i=0;i<16;i++){
      const x=centre+side*(i+.5)*wide/16;
      rod(slate,[x-.105,4.371,ridgeZ],[x+.105,4.371,ridgeZ],.131);
      oval(frost,x,4.49,ridgeZ,.189,.077,.102);
    }
    const x=centre+side*wide;
    oval(slate,x,4.456,ridgeZ,.148,.187,.142);
    dot(gold,x,4.647,ridgeZ,.061);
    oval(frost,x,4.693,ridgeZ,.098,.05,.094);
  }

  function lantern(x,y,z,k=1) {
    rod(dark,[x,y+.264*k,z],[x,3.006,z],.013);
    const at=(r,v,a)=>[x+cos(a)*r*k,y+v*k,z+sin(a)*r*k];
    oval(0xff8b36,x,y,z,.177*k,.235*k,.177*k,unlit);
    for(let j=-3;j<=3;j++){
      const v=j*.049, r=.178*Math.sqrt(1-(v/.235)**2);
      rod(j?0xff9b44:0xffb560,at(0,v-.019,0),at(0,v+.019,0),r*k,'tube',unlit);
    }
    for(let i=0;i<12;i++) {
      const a=i*tau/12;
      const p=j=>at(.181*cos(j*.37),.235*sin(j*.37),a);
      for(let j=-3;j<3;j++)rod(0xa64020,p(j),p(j+1),k*.0046);
    }
    for(const sign of [-1,1]){
      const h=y+sign*.228*k;
      rod(brown,[x,h-.021*k,z],[x,h+.021*k,z],.103*k);
      rod(gold,[x,h-.006*k,z],[x,h+.006*k,z],.107*k,'tube',brass);
    }
    rod(0x9b231a,[x,y-.243*k,z],[x,y-.432*k,z],.019*k);
    dot(gold,x,y-.307*k,z,.027*k);
    glow(scene,0xff7b24,x,y,z+.115*k,1.37*k,.48);
  }
  lantern(-2.003,2.151,.732);
  lantern(2.007,2.151,.732);
  lantern(-3.243,2.209,.72,.78);

  // A dark, inlaid miniature base under staggered paving stones.
  const baseZ=1.035;
  box(scene,0x20263a,10.6,.428,10.81,0,-.262,baseZ,.058);
  for(const s of [-1,1]) {
    for(const y of [-.103,-.387]) {
      block(gold,10.5,.012,.009,0,y,baseZ+s*5.406,null,brass);
      block(gold,.009,.012,10.71,s*5.301,y,baseZ,null,brass);
    }
    for(const side of [-1,1]) {
      for(const y of [-.17,-.284])block(gold,.125,.014,.009,side*5.06,y,baseZ+s*5.408,null,brass);
      for(const x of [5.003,5.117])block(gold,.014,.124,.009,side*x,-.227,baseZ+s*5.408,null,brass);
      block(gold,.774,.014,.009,side*4.618,-.227,baseZ+s*5.408,null,brass);
      dot(gold,side*4.205,-.227,baseZ+s*5.409,.028);
    }
  }
  for(let i=0;i<26;i++) {
    const z=(i-10)*.414;
    let left=-5.268;
    while(left<5.26) {
      const right=min(5.268,left+rand(.562,.933));
      const color=pick([0x41506b,0x394862,0x344159,0x465169,0x38415a]);
      if(right-left>.008)block(color,right-left-.008,.063,.403,(left+right)/2,-.029,z,null,pavement);
      left=right;
    }
  }
  // Broken warm reflections follow the paving, leaving its joints visible.
  const sheen=texture(1024,512,(g,w,h)=>{
    for(const [x,z,length] of [[-2.78,.82,2.7],[-2.02,.89,2.84],[2.04,.84,3.1],[-3.58,2,.97],[3.28,2.2,1.12]]){
      for(let i=0;i<1000;i++){
        const t=rand(), y=z+t*length;
        const u=(x+rand(-.45,.45)*rand()+.082*sin(t*10)+5.25)/10.5;
        g.fillStyle='rgba(255,165,81,'+rand(.02,.26)*(1-t)+')';
        g.fillRect(u*w,(y-.3)/4*h,rand(2,29),rand(1,6));
      }
    }
    for(let i=0;i<4600;i++){
      g.fillStyle='rgba(149,192,243,'+rand(.05,.23)+')';
      g.fillRect(rand(0,w),rand(0,h),rand(1,11),rand(.4,1.6));
    }
  });
  plane(10.5,4,0,.005,2.3,new T.MeshBasicMaterial({map:sheen,transparent:true,
    blending:T.AdditiveBlending,opacity:.69,depthWrite:false})).rotation.x=-PI/2;

  function bank(x,y,z,w,h,d) {
    oval(ice,x,y,z,w,h*.84,d);
    for(let i=0;i<10;i++) {
      const angle=rand(0,tau), r=rand(.15,.74);
      dot(i%4?frost:0xd7e8fc,x+w*cos(angle)*r,y+h*(.4-r*.27),z+d*sin(angle)*r,
        w*rand(.31,.57),h*rand(.41,.97),d*rand(.33,.58));
    }
  }
  // A continuous uneven drift curls over the wooden ledge.
  function drift(x) {
    return .056+.013*cos(x*5.4)+.013*sin(x*12)+.008*cos(x*22.6)+.006*sin(x*37)+.016*(x/1.92)**6;
  }
  {
    const pos=[],indices=[];
    for(let i=0;i<=156;i++) {
      const x=(i/78-1)*1.93, height=drift(x);
      for(let j=0;j<=12;j++) {
        const angle=-.47+j*.293;
        const y=.593+height*sin(angle)+rand(-.003,.003);
        const z=.439+(.102+.009*sin(x*17))*cos(angle)+rand(-.004,.004);
        pos.push(x,y,z);
        if(i&&j){
          const a=i*13+j;
          indices.push(a-14,a-1,a,a-14,a,a-13);
        }
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    const snowCap=new T.Mesh(geometry,new T.MeshStandardMaterial({color:frost,roughness:.97,side:T.DoubleSide}));
    snowCap.receiveShadow=true;scene.add(snowCap);
    for(let i=0;i<73;i++) {
      const x=rand(-1.91,1.91);
      dot(frost,x,.59+drift(x),.43+rand(-.04,.033),rand(.015,.057),rand(.006,.019),.032);
      if(rand()<.17)rod(ice,[x,.616,.519],[x,.438+rand(-.06,.087),.52],rand(.009,.023),'cone');
    }
  }
  for(let i=-5;i<=5;i++)bank(i*.369,.008,.453,.336,rand(.087,.174),rand(.28,.51));
  for(let i=-6;i<=6;i++) {
    bank(i*.77,.006,-3.618,.741,.23,.598);
    if(Math.abs(i)>2)bank(i*.77,.006,3.782,.748,.132,.45);
  }
  for(let i=-5;i<=5;i++)for(const sign of [-1,1])
    bank(sign*4.544,.013,i*.666,.622,rand(.18,.33),.682);
  for(let i=0;i<260;i++) {
    const x=rand(-4.33,4.33),z=rand(.77,4.25);
    if(rand()>.18 && Math.abs(x)<3.2 && z<3.6)continue;
    dot(frost,x,.013,z,rand(.019,.079),rand(.008,.026),rand(.018,.054));
  }

  function gardenLamp(x,z) {
    block(slate,.371,.11,.371,x,.056,z);
    block(brown,.252,.104,.252,x,.157,z);
    block(0xffbb69,.205,.272,.205,x,.34,z,null,unlit);
    for(const i of [-1,1])for(const j of [-1,1])
      block(dark,.028,.278,.028,x+.105*i,.346,z+.105*j);
    block(brown,.364,.053,.364,x,.501,z);
    add('cone',slate,x,.582,z,.267,.155,.267);
    bank(x,.579,z,.235,.092,.235);
    glow(scene,0xff9537,x,.351,z+.132,1.03,.58);
  }
  gardenLamp(-3.615,1.981);gardenLamp(3.281,2.185);

  // Nandina in a glazed pot, just beyond the right-hand post.
  function winterPot(x,z,k){
    rod(0x274952,[x,.421*k,z],[x,.022,z],.225*k,'taper');
    rod(0x3d6571,[x,.36*k,z],[x,.437*k,z],.24*k);
    rod(gold,[x,.365*k,z],[x,.379*k,z],.241*k,'tube',brass);
    oval(frost,x,.438*k,z,.224*k,.03*k,.224*k);
    for(let i=0;i<16;i++){
      const v=rand(.28,.814), a=i*2.4, r=rand(.12,.35);
      const p=t=>[x+k*cos(a)*r*t,(.435+t*v)*k,z+k*sin(a)*r*t];
      rod(0x535032,p(0),p(1),k*.008,'taper');
      for(let j=0;j<6;j++){
        const [px,py,pz]=p(.36+j*.129);
        const s=j%2?1:-1;
        const q=turn(.31*sin(a+j),.46*cos(a+j),s*.91);
        add('bead',pick([0x426339,0x588345,0x355540]),px+s*.05*k,py,pz,
          .028*k,.089*k,.028*k,q);
        if(rand()<.38)dot(frost,px+s*.05*k,py+.032*k,pz,.047*k,.012*k,.023*k);
      }
      const [tx,ty,tz]=p(1);
      for(let j=0;j<4;j++)dot(0xea4931,tx+rand(-.038,.04),ty+rand(-.014,.027),tz+rand(-.029,.026),.022*k);
    }
  }
  winterPot(2.137,.582,1.07);
  winterPot(-1.982,.672,.646);

  // Snow-laden evergreens with layered horizontal sprays.
  function fir(x,z,h) {
    rod(0x483532,[x,0,z],[x,h,z],h*.032,'taper');
    for(let k=0;k<7;k++) {
      const y=h*(.26+.111*k), width=h*(.214-.026*k);
      for(let j=0;j<8;j++){
        const a=j*tau/8+k*2.4, r=width*rand(.77,1.11), dx=cos(a)*r, dz=sin(a)*r;
        const end=[x+dx,y-r*.24,z+dz];
        rod(0x334742,[x,y,z],end,h*.014,'taper');
        for(const m of [.43,.82]) {
          const px=x+dx*m,pz=z+dz*m,py=y-r*.16*m;
          dot(pick([pine,0x1c3338,0x183d36]),px,py,pz,r*.4,r*.24,r*.4);
          dot(pick([ice,frost]),px,py+r*.157,pz,r*.342,r*rand(.107,.201),r*.339);
        }
      }
    }
    add('cone',frost,x,h*.984,z,h*.063,h*.179,h*.063);
    bank(x,.015,z,.59,.22,.63);
  }
  fir(-4.14,-1.19,3.316);fir(-4.457,-2.51,2.374);
  fir(3.62,-2.22,3.823);fir(4.416,-1.48,2.129);

  // A windswept plum tree frames the right end of the street.
  function plum(start,angle,elevation,len,r,level) {
    const reach=cos(elevation)*len;
    const end=[start[0]+reach*cos(angle),start[1]+len*sin(elevation),start[2]+reach*sin(angle)];
    rod(level>2?0x493331:0x4b2c2b,start,end,r,'taper');
    if(elevation<1.02 && len>.21) {
      const raised=(p,y)=>[p[0],p[1]+y,p[2]];
      rod(frost,raised(start,r),raised(end,r*.51),r*.63,'taper');
    }
    if(level>0) {
      for(const s of [-1,1])plum(end,angle+s*rand(.49,1.31),
        max(.08,min(1.39,elevation+rand(-.48,.24))),len*rand(.583,.835),r*.631,level-1);
    } else if(rand()<.85) {
      for(let i=0;i<5;i++)dot(pick([0xce4545,0xf2958b,0xe76a64]),end[0]+rand(-.064,.064),
        end[1]+rand(-.035,.075),end[2]+rand(-.048,.048),rand(.018,.034));
      dot(frost,end[0],end[1]+.071,end[2],.063,.031,.057);
    }
  }
  rod(dark,[3.88,0,.29],[3.166,1.414,.311],.175,'taper');
  for(let i=0;i<6;i++)plum([3.166,1.414,.311],i*1.065,rand(.58,1.36),rand(.644,.966),.09,4);
  bank(3.82,.025,.327,.807,.244,.663);
  for(let i=0;i<7;i++){
    const x=rand(2.54,4.84),z=rand(-.471,1.124);
    oval(slate,x,.171,z,.344,.257,.296);
    bank(x,.339,z,.313,.124,.284);
  }

  // A narrow bench on trestles, with snow on the unoccupied end.
  for(const z of [2.42,3.492])for(const x of [3.749,4.151])block(dark,.072,.412,.072,x,.216,z);
  for(let i=0;i<4;i++)block(oak,.128,.079,1.48,3.746+i*.143,.462,2.958);
  bank(3.977,.504,3.483,.253,.058,.207);

  // A view-dependent reflection on the shop's outer pane. The ray is
  // evaluated in world space, so the reflections slide as the viewer walks.
  const pane=plane(3.475,1.77,0,1.493,.324,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader: 'varying vec2 v; varying vec3 world; void main(){v=uv;world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}',
    fragmentShader: [
      'varying vec2 v; varying vec3 world;',
      'void main(){',
      'vec3 ray=normalize(cameraPosition-world);',
      'float u=ray.x+ray.y*.27;',
      'float edge=pow(1.-abs(ray.z),2.);',
      'float streak=1.-smoothstep(.006,.045,abs(u-.27));',
      'float thin=1.-smoothstep(.002,.009,abs(u-.32));',
      'float warm=exp(-20.*abs(v.y-.979))+.28*exp(-21.*abs(v.x-.025));',
      'vec3 tint=mix(vec3(.38,.62,.93),vec3(1.,.53,.19),clamp(warm*1.7,0.,1.));',
      'gl_FragColor=vec4(tint,.023+.24*edge+.079*streak+.053*thin+.14*warm);',
      '#include <colorspace_fragment>',
      '}'
    ].join('\n')
  }));
  pane.renderOrder=2;
  const stains=[];
  function wet(x,y,age=0){
    stains.push({x,y,age,start:y,hold:rand(2,8),life:rand(11,20),radius:rand(.0047,.0098),
      speed:rand(.017,.061),phase:rand(0,tau)});
  }
  for(let i=0;i<Math.min(24,Math.round(14*snowfall));i++)wet(rand(-1.67,1.67),rand(.73,2.33),rand(0,10));
  function particles(geometry,mat,count) {
    const mesh=new T.InstancedMesh(geometry,mat,count);
    mesh.renderOrder=3;mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);return mesh;
  }
  const beads=particles(shape.dome,new T.MeshPhongMaterial({color:0xaccae1,specular:0xfff8db,
    shininess:19,transparent:true,opacity:.46,depthWrite:false}),24);
  const trails=particles(shape.bead,new T.MeshBasicMaterial({color:0xbadbf6,
    transparent:true,opacity:.16,depthWrite:false}),24);
  const tufts=particles(shape.bead,new T.MeshStandardMaterial({color:0xe5f2ff,roughness:1}),128);
  const position=vec(),scale=vec(),neutral=new T.Quaternion();
  function stamp(mesh,x,y,z,w,h,d) {
    mesh.setMatrixAt(mesh.count++,matrix.compose(position.set(x,y,z),neutral,scale.set(w,h,d)));
  }
  const puffs=[];
  function glass(dt,t) {
    beads.count=trails.count=tufts.count=0;
    for(let i=stains.length-1;i>=0;i--){
      const s=stains[i];
      s.age+=dt;
      const melt=min(1,max(0,(s.age-s.hold)*.5));
      const f=s.phase+t*1.63;
      s.y-=dt*s.speed*(.65+.35*sin(f))*melt;
      s.x+=dt*.003*cos(f)*melt;
      if(s.age>s.life || s.y<.642){stains.splice(i,1);continue;}
      const r=s.radius*min(1,(s.life-s.age)*.49);
      stamp(beads,s.x,s.y,.326,r,r*(1+.5*melt),r*.59);
      const trail=min(.055,s.start-s.y);
      if(trail>.001)stamp(trails,s.x,s.y+trail/2,.325,r*.42,trail/2,.0007);
      if(melt<1) {
        const u=r*(1-melt);
        stamp(tufts,s.x,s.y+r*.49,.328,1.53*u,u,u*.65);
        stamp(tufts,s.x+u,s.y+.27*u,.329,.96*u,.66*u,.58*u);
      }
    }
    for(let i=puffs.length-1;i>=0;i--) {
      const p=puffs[i],life=(p.age+=dt)/6;
      if(life>=1){puffs.splice(i,1);continue;}
      const r=p.size*(1-life);
      stamp(tufts,p.x,p.y,p.z,1.8*r,r,r);
      if(life<.09){
        const a=life/.09;
        stamp(tufts,p.x+r*3*a,p.y+r*9*a*(1-a),p.z+.003,r*.32,r*.32,r*.31);
      }
    }
    for(const mesh of [beads,trails,tufts])mesh.instanceMatrix.needsUpdate=true;
  }

  // Real scene-space flakes, depth tested against the building. The near
  // volume under the awning is seeded separately to keep the window snowy.
  const count=Math.round(3100*snowfall),near=Math.round(1410*snowfall);
  const xyz=new Float32Array(3*count),props=new Float32Array(3*count);
  const speeds=new Float32Array(count);
  function reset(i,first=false) {
    const j=i*3,close=i<near;
    const z=close?rand(.333,4.88):rand(-4.36,6.44);
    xyz[j]=close?rand(-3.08,3.08):rand(-5.28,5.28);
    xyz[j+1]=(close&&z<1.04?3.05:close?3.98:6.7)*(first?rand():1);
    xyz[j+2]=z;
    speeds[i]=rand(.16,.418);
    props[j]=rand(.0028,.0114);props[j+1]=rand(0,tau);props[j+2]=rand(.53,.99);
  }
  for(let i=0;i<count;i++)reset(i,true);
  const geometry=new T.BufferGeometry();
  const positions=new T.BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage);
  const details=new T.BufferAttribute(props,3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',positions);geometry.setAttribute('details',details);
  const flakes=new T.Points(geometry,new T.ShaderMaterial({
    uniforms:{clock:{value:0},height:{value:820}},
    transparent:true,depthTest:true,depthWrite:false,
    vertexShader:[
      'attribute vec3 details; uniform float clock,height; varying vec3 flake;',
      'void main(){',
      'vec4 view=modelViewMatrix*vec4(position,1.);float z=max(.005,-view.z);',
      'gl_Position=projectionMatrix*view;',
      'float blur=1.-smoothstep(.42,1.4,z);',
      'gl_PointSize=clamp(details.x*height*projectionMatrix[1][1]*.5/z+blur*5.,1.,24.);',
      'flake=vec3(details.y+clock*(.64+details.x*114.),blur,details.z*smoothstep(.16,.83,z));',
      '}'
    ].join('\n'),
    fragmentShader:[
      'varying vec3 flake;',
      'void main(){',
      'vec2 p=gl_PointCoord*2.-1.;',
      'float a=atan(p.y,p.x+.00001)+flake.x;',
      'float d=length(p)+(.067*sin(a*6.)+.065*cos(a*3.))*(1.-flake.y);',
      'float alpha=flake.z*(1.-smoothstep(.39*(1.-flake.y),1.,d))*(1.-flake.y*.64);',
      'gl_FragColor=vec4(.91,.96,1.,alpha);',
      '#include <colorspace_fragment>',
      '}'
    ].join('\n')
  }));
  flakes.visible=count>0;flakes.frustumCulled=false;flakes.renderOrder=4;
  const viewport=new T.Vector2();
  flakes.onBeforeRender=renderer=>{
    flakes.material.uniforms.height.value=renderer.getDrawingBufferSize(viewport).y;
  };
  scene.add(flakes);
  let last=0;
  function tick(t) {
    const dt=max(0,min(.08,t-last));last=t;
    const wind=.051+.087*sin(t*.34)+.027*sin(t*1.08+.8);
    shopLight.intensity=2.55+.052*sin(t*.98)+.021*sin(7*t);
    let changed=false;
    for(let i=0;i<count;i++) {
      const j=i*3,phase=props[j+1],v=speeds[i];
      const x=xyz[j]+=dt*(wind+.071*cos(phase+t+xyz[j+1]*2.3))*v*3.4;
      const y=xyz[j+1]-=v*dt*(.93+.123*sin(t*1.58+phase));
      const z=xyz[j+2]+=dt*(.034*cos(phase+t*.62)-.01);
      const sill=Math.abs(x)<1.93 && z>.316 && z<.553;
      const roof=x>centre-wide && x<centre+wide && Math.abs(z-ridgeZ)<2.333;
      const top=roof?roofHeight((x-centre)/wide,1-Math.abs(z-ridgeZ)/2.333)+.11:0;
      const hit=sill ? .593+drift(x) : .012;
      const caught=i<near && z<.335 && Math.abs(x)<1.69 && y>.68 && y<2.35;
      if(caught||y<hit||(roof && y<top && (i>=near||y>3.076))||Math.abs(x)>5.33) {
        if(caught&&stains.length<24)wet(x,y);
        if(y<hit && y>hit-.065 && puffs.length<38)
          puffs.push({x,y:hit,z,age:0,size:rand(.005,.013)});
        reset(i);changed=true;
      }
    }
    positions.needsUpdate=true;
    if(changed)details.needsUpdate=true;
    flakes.material.uniforms.clock.value=t;
    glass(dt,t);
  }
  assemble();
  batch?.(scene);
  tick(0);
  return {tick,eye:[0,1.606,4.719],target:[0,1.649,.13],walk:[-5.02,5.02,.885,6.35],
    farEye:[4.25,6.95,16],farTarget:[-.51,.55,1.88]};
}
