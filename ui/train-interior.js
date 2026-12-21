// Passenger furniture is modelled in carriage metres. A continuous bevel
// wraps each upholstered back, including the sides outside the front view.
export function furniture({T,box,cyl,texture,group,screen},shell){
  const ink=0x082942,teal=0x087784,glint=0x65d8d3,ivory=0xffeaba;
  const solid=new Map();
  function paint(color){
    if(!solid.has(color))solid.set(color,new T.MeshBasicMaterial({color}));
    return solid.get(color);
  }
  const linen=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  // Sunlight entering through the window makes a narrow bar of light on
  // both bent seat backs. Sample in carriage space, not camera space.
  linen.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 onSeat;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nonSeat=position;');
    shader.fragmentShader='varying vec3 onSeat;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      float band=abs(onSeat.x)-.42*onSeat.y+.18*onSeat.z;
      float sun=1.-smoothstep(.049,.055,abs(band-1.228));
      sun+=.82*(1.-smoothstep(.012,.017,abs(band-1.326)));
      diffuseColor.rgb*=1.+sun*.22;
      diffuseColor.rgb+=vec3(.009,.044,.036)*sun;`);
  };
  const vertices=[],colors=[],indices=[];
  // Concentric loops form the front, welt, back, pocket and brass trims.
  // The same bending function applies to every layer of a backrest.
  function mold(place,x,y,width,height,radius,steps){
    const N=16,ring=8*N;
    let previous,first;
    for(const [inset,depth,tint] of steps){
      const start=vertices.length/3;
      first??=start;
      const halfX=width*.5-inset,halfY=height*.5-inset;
      const r=Math.max(.001,radius-inset);
      for(let k=0;k<4;k++){
        const cx=k===0||k===3?halfX-r:r-halfX,cy=k<2?halfY-r:r-halfY;
        for(let i=0;i<2*N;i++){
          const angle=Math.PI*.5*(k+Math.min(1,i/N));
          const edge=Math.max(0,(i-N)/N);
          const s=x+cx*(k%2?1:1-2*edge)+r*Math.cos(angle);
          const t=y+cy*(k%2?1-2*edge:1)+r*Math.sin(angle);
          vertices.push(...place(s,t,depth));
          const color=new T.Color(tint);
          color.multiplyScalar(.89+.14*((t-y)/height+.5));
          colors.push(...color.toArray());
          if(previous!==undefined){
            const a=k*2*N+i,b=(a+1)%ring;
            indices.push(previous+a,previous+b,start+b,start+b,start+a,previous+a);
          }
        }
      }
      previous=start;
    }
    for(const [base,index] of [[first,0],[previous,steps.length-1]]){
      const center=vertices.length/3;
      vertices.push(...place(x,y,steps[index][1]));
      colors.push(...new T.Color(steps[index][2]).toArray());
      for(let j=0;j<ring;j++)indices.push(center,base+j,base+(j+1)%ring);
    }
  }
  const shadows=new T.MeshBasicMaterial({map:texture(256,(c,n)=>{
    c.shadowBlur=16;c.shadowColor='#132c5b';c.fillStyle='#243963';
    c.beginPath();c.roundRect(24,28,n-48,n-56,28);c.fill();
  }),transparent:true,opacity:.55,depthWrite:false});
  function shadow(x,z,w,d,y=.006){
    const m=new T.Mesh(new T.PlaneGeometry(w,d),shadows);
    m.rotation.x=-Math.PI/2;m.position.set(x,y,z);shell.add(m);
  }
  function tag(place,x,y,z,w,h,draw){
    const map=texture(512,c=>{
      c.canvas.height=Math.round(512*h/w);
      draw(c,512,c.canvas.height);
    });
    map.anisotropy=4;
    const geo=new T.PlaneGeometry(w,h,12,2),p=geo.attributes.position;
    for(let i=0;i<p.count;i++)p.setXYZ(i,...place(x+p.getX(i),y+p.getY(i),z));
    shell.add(new T.Mesh(geo,new T.MeshBasicMaterial({map})));
  }
  const leaflet=(c,w,h)=>{
    c.fillStyle='#fff5d9';c.fillRect(0,0,w,h);
    c.fillStyle='#87cce0';c.fillRect(14,14,w-28,h-28);
    c.fillStyle='#fff7e0';c.beginPath();c.arc(368,66,39,0,Math.PI*2);c.fill();
    c.fillStyle='#146588';c.beginPath();
    c.moveTo(15,h);c.lineTo(15,90);c.lineTo(140,47);c.lineTo(230,125);c.lineTo(290,102);
    c.lineTo(498,153);c.lineTo(498,h);c.fill();
    c.fillStyle='#fff9ea';c.font='bold 43px sans-serif';c.fillText('SEASIDE',42,138);
  };
  const pass=(c,w,h)=>{
    c.fillStyle='#f9eac0';c.fillRect(0,0,w,h);
    c.fillStyle='#f49d47';c.fillRect(0,0,w,43);
    c.fillStyle='#254565';c.font='bold 54px sans-serif';c.fillText('海岸线  /  旅途指南',35,116);
  };
  for(const side of [-1,1]){
    const axis=side*1.173;
    const base=(x,z,y)=>[axis+x,y,1.14+z];
    const back=(x,y,z)=>[axis+x,y,1.468+.15*(y-.73)-.233*x*x+z];
    shadow(axis+.038,1.18,1.33,1.058);
    box(shell,paint(ink),.796,.16,.621,axis,.08,1.156,.058);
    mold(base,0,0,.878,.707,.096,[
      [.034,.077,ink],[.009,.08,ink],[.003,.089,0x476684],[0,.095,0x1a4467],
      [0,.369,0x183a5b],[.004,.385,ink],[.035,.406,ink]
    ]);
    for(const s of [-1,1]){
      const x=axis+s*.438;
      box(shell,paint(ink),.01,.18,.414,x,.235,1.108,.005);
      box(shell,paint(0x466783),.01,.151,.397,x+s*.002,.235,1.108,.005);
      for(let i=0;i<4;i++)box(shell,paint(ink),.01,.014,.324,x+s*.005,.19+i*.03,1.108,.004);
    }
    mold(base,0,0,.956,.788,.109,[
      [.05,.365,ink],[.006,.385,ink],[0,.405,0x0c3d59],
      [0,.418,ink],[.011,.431,ivory],[.017,.434,ink],
      [.016,.461,0x067784],[.018,.478,teal],[.025,.496,0x0a9caa],
      [.031,.502,glint],[.036,.506,glint],[.057,.517,0x08959d],
      [.067,.519,0x138c97],[.074,.52,0x025f71],[.081,.522,0x2ebbc1]
    ]);
    mold(back,0,.728,.938,.548,.133,[
      [.08,-.101,teal],[.046,-.095,0x05929c],[.025,-.085,glint],
      [.012,-.067,glint],[.006,-.055,ink],[0,-.043,ink],[0,.006,0x008792],
      [.002,.027,0x13afba],[.006,.039,glint],[.012,.05,glint],
      [.016,.055,0x0396a8],[.041,.077,0x0396a8],[.049,.079,ink],[.052,.079,ink],
      [.055,.083,ivory],[.063,.084,ivory],[.065,.081,0xc99452],
      [.067,.081,ink],[.084,.086,0x087589],[.126,.089,0x0a7283]
    ]);
    // Inserted magazine and folded route card behind a sprung map pocket.
    tag(back,-.104,.733,.104,.267,.147,leaflet);
    tag(back,.122,.708,.11,.207,.158,pass);
    mold(back,0,.617,.638,.227,.04,[
      [.01,.091,ink],[0,.103,ink],[.004,.117,0x0c495f],
      [.013,.124,0x1b97a0],[.018,.127,0x03586f],[.026,.13,0x116579]
    ]);
    mold(back,0,.722,.646,.033,.016,[
      [.004,.101,ink],[0,.127,ink],[.004,.132,glint],[.008,.134,teal]
    ]);
    for(const s of [-1,1]){
      const [x,y,z]=back(s*.293,.714,.136);
      cyl(shell,paint(ink),.014,.014,.009,x,y,z,20).rotation.x=Math.PI/2;
      cyl(shell,paint(0xffce72),.01,.01,.012,x,y,z,20).rotation.x=Math.PI/2;
    }
    mold(back,-side*.053,.845,.166,.064,.013,[
      [.005,.088,ink],[0,.092,ink],[.004,.096,0xffefc5],[.008,.098,0x21415c]
    ]);
    tag(back,-side*.053,.845,.1,.144,.046,(c,w,h)=>{
      c.fillStyle='#21415c';c.fillRect(0,0,w,h);
      c.fillStyle='#fff2d6';c.font='bold 144px sans-serif';c.fillText(side<0?'01 A':'01 B',102,133);
      c.fillStyle='#ffc156';c.fillRect(18,33,48,96);
    });
    const arm=(x,z,y)=>[axis-side*.439+x,y,1.117+z];
    mold(arm,0,0,.088,.565,.043,[
      [.014,.504,ink],[0,.563,ink],[.003,.58,0x146987],[.005,.585,ivory],
      [.008,.59,ivory],[.011,.591,ink],[.014,.598,teal],[.02,.603,glint]
    ]);
  }
  const under=new T.Mesh(new T.CircleGeometry(.23,64),new T.MeshBasicMaterial({
    color:0x213660,transparent:true,opacity:.49,depthWrite:false
  }));
  under.rotation.x=-Math.PI/2;under.position.set(.027,.008,1.189);shell.add(under);
  for(const [tint,top,bottom,h,y] of [[ink,.202,.204,.021,.011],[0xb77837,.146,.196,.027,.034],
    [0xffda76,.11,.147,.017,.056],[0xad7334,.052,.112,.025,.075],
    [ink,.054,.056,.015,.095],[0xffdb7f,.044,.049,.023,.114],
    [0xf5c768,.048,.042,.024,.647],[0xab7333,.094,.048,.047,.682]]){
    cyl(shell,paint(tint),top,bottom,h,0,y,1.152,48);
  }
  // Sun-cut enamel side panels, recessed vents and a brass window sill.
  for(const side of [-1,1]){
    const sill=(m,x,y,z,w,h,d)=>box(shell,paint(m),w,h,d,side*x,y,z);
    sill(ink,1.782,.736,3.077,.091,.023,6.12);
    sill(0xe2ae52,1.78,.749,3.077,.092,.017,6.12);
    sill(ivory,1.779,.761,3.077,.089,.008,6.12);
    for(const z of [1.11,2.69,4.27,5.555]){
      sill(ink,1.798,.357,z,.01,.285,1.022);
      sill(0x0c6375,1.789,.357,z,.012,.269,1.011);
      for(let j=0;j<4;j++){
        sill(ink,1.784,.267+j*.059,z,.018,.031,.913);
        sill(0x159695,1.777,.28+j*.059,z,.018,.008,.92);
      }
      for(const s of [-1,1])sill(ink,1.801,.357,z+s*.506,.004,.285,.009);
    }
    for(const z of [1.22,2.51,3.89,5.26]){
      sill(ink,1.778,2.404,z,.071,.158,.415);
      sill(0xbab9b3,1.763,2.405,z,.071,.133,.38);
      for(let i=-4;i<=4;i++)sill(0x425d74,1.724,2.4,z+i*.038,.016,.085,.015);
    }
  }
  // Hand-glazed teacup, saucer and a standing folio. Every visible edge
  // belongs to the same object as its support, including the fourth screen.
  const cup=group(shell,-.199,.756,1.115);
  const cast=paint(0x7799b1);
  cyl(cup,cast,.106,.106,.001,-.016,.0006,.018,48).scale.z=.87;
  const gold=0xe69636,milk=0xfff4d3;
  const outline=new T.MeshBasicMaterial({color:ink,side:T.BackSide});
  cyl(cup,outline,.0645,.0485,.0495,0,.0615,0,56);
  for(const [tint,r0,r1,y0,y1] of [
    [ink,.046,.068,0,.006],[0xe1bf80,.068,.092,.006,.018],[ink,.092,.093,.018,.021],
    [teal,.091,.089,.021,.023],[gold,.085,.084,.023,.024],[milk,.08,.08,.024,.025],
    [ink,.037,.042,.025,.03],[0xddb874,.042,.045,.03,.034],
    [ink,.045,.046,.034,.038],[milk,.046,.062,.038,.086],[gold,.062,.064,.086,.091],
    [teal,.064,.066,.091,.104],[gold,.066,.066,.104,.107],[ink,.066,.066,.107,.111],
    [milk,.064,.064,.111,.112],[0xc2aa94,.059,.059,.112,.113],
    [0xa24520,.053,.053,.113,.114],[0xd96932,.048,.048,.114,.115]
  ])cyl(cup,paint(tint),r1,r0,y1-y0,0,(y1+y0)/2,0,56);
  cyl(cup,paint(0xffbf71),.012,.012,.0005,-.028,.11535,.009,24).scale.z=.3;
  for(const [finish,r,z] of [[ink,.007,0],[milk,.005,.003]]){
    const handle=new T.Mesh(new T.TorusGeometry(.022,r,8,28),paint(finish));
    handle.scale.y=1.24;handle.rotation.z=.48;handle.position.set(-.064,.072,z);cup.add(handle);
  }
  function spot(x,y,z,rx,ry,a,color){
    const leaf=new T.Mesh(new T.SphereGeometry(1,16,12),paint(color));
    leaf.scale.set(rx,ry,.003);leaf.rotation.z=a;
    leaf.position.set(x,y,z);cup.add(leaf);
  }
  for(const s of [-1,1]){
    spot(.011*s,.066,.056,.004,.01,s*.96,0x197854);
    spot(.009*s,.051,.053,.004,.008,s*2.23,0x197854);
  }
  spot(0,.074,.06,.004,.008,0,0x24916e);
  spot(0,.058,.056,.004,.004,0,gold);
  const tablet=group(shell,.159,.863,1.075);
  tablet.rotation.order='YXZ';tablet.rotation.set(-.28,-.31,0);
  tablet.userData.moving=true;
  box(tablet,paint(0x0e2436),.372,.223,.02,0,0,-.005,.009);
  box(tablet,paint(0x74829a),.368,.219,.01,0,0,.001,.005);
  box(tablet,paint(0x161c27),.365,.216,.008,0,0,.003,.004);
  box(tablet,paint(0x206495),.013,.002,.004,0,.102,.006,.001);
  const width=.342;
  screen(tablet,3,width,width*9/16,0,0,.0085);
  const stand=group(shell,.159,.756,1.075);stand.rotation.y=-.31;
  box(stand,paint(0x203851),.361,.009,.14,0,.005,-.041,.004);
  box(stand,paint(0x28405a),.348,.177,.009,0,.084,-.063,.004).rotation.x=.537;
  box(stand,cast,.39,.001,.142,-.008,.001,-.031,.0004);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  const furniture=new T.Mesh(geometry,linen);
  furniture.name='观景座 · 弧背与地图袋';
  shell.add(furniture);
}
