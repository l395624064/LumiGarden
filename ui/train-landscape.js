// The coach stays at the origin, looking aft, along -Z. The sleepers, wires
// and platforms share one travelling coordinate and one curve, including
// their reflections. All distances in metres, all times in seconds.
import {route} from './train-service.js';

const {PI,sin,cos}=Math;
const {speed}=route,ocean=-1.117;
// An integral span count per stop leaves both side windows clear of masts.
const span=route.spacing/Math.round(route.spacing/26);
const phase=span-(route.first+5.9)%span;
function stationOffset(distance,s){
  // At entry the previous station still recedes from the observation car.
  if(s<0&&distance+21<140)return distance+21;
  const stop=route.first+(s<0?route.spacing:0),cycle=2*route.spacing;
  return (distance-stop+66+cycle)%cycle-64;
}
// Share the same bounded curve across steel, sleepers, signboards, trees and
// water. At the horizon it approaches a tangent instead of turning broadside.
const curve=`
  float offsetAt(float z){
    float d=max(-z,0.);
    return d*(.042+bend*d*inversesqrt(1.+.000051*d*d));
  }
`;
// The aerial perspective samples the background along the same ray as the
// geometry. Recycling a distant span then replaces it with *its own* horizon.
const coastColor=`
  uniform sampler2D coast;
  uniform float travel;
  vec3 horizonAt(vec3 ray){
    vec3 r=normalize(ray);
    float yaw=atan(r.x,-r.z);
    float u=.51+.58*yaw+.016*sin(.055*travel);
    float v=.342+1.46*r.y;
    // Shift the sea-cliff silhouette at the panorama returns. The sections
    // seen through the two side windows should recede at different rates.
    float side=smoothstep(.0,.27,max(-u,u-1.));
    float du=side*(.026*sin(19.*u)-.023);
    float dv=side*(v-.342)*(.26+.16*sin(u*25.));
    vec3 bay=texture2D(coast,vec2(1.-abs(mod(u+du,2.)-1.),v+dv)).rgb;
    return mix(bay,vec3(.39,.72,.968),side*.15);
  }
`;
function sky({scene,T,texture,horizon},travel,random){
  if(horizon?.width){
    // The coast crosses the horizon of a cylindrical cyclorama, at infinity
    // relative to the catenaries. Fold only beyond the side windows.
    const coast=new T.Texture(horizon);coast.colorSpace=T.SRGBColorSpace;
    coast.needsUpdate=true;
    const panorama=new T.Mesh(new T.SphereGeometry(302,72,28),new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,uniforms:{travel,coast:{value:coast}},
      vertexShader:`
        varying vec3 ray;
        void main(){
          ray=position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec3 ray;
        ${coastColor}
        void main(){
          gl_FragColor=vec4(horizonAt(ray),1.);
          #include <colorspace_fragment>
        }`
    }));
    panorama.position.set(0,1.38,2.65);panorama.renderOrder=-20;scene.add(panorama);
    return coast;
  }
  // Painted cloud banks on the *inside* of the sky dome. A few big billows
  // produce the silhouette; smaller groups break up the bright upper edges.
  const clouds=texture(3072,c=>{
    c.canvas.height=448;
    const puff=(x,y,r,h,paint)=>{
      c.fillStyle=paint;c.beginPath();c.ellipse(x,y,r,h,0,0,PI*2);c.fill();
    };
    function cloud(x,base,w,h){
      const row=[];
      for(let i=-6;i<=6;i++){
        const u=i/6,f=(1-u*u)*.7+.21,r=w*random(.07,.16);
        const y=h*f*random(.36,.87);
        row.push([x+u*w*.43,base-y*.51,r,(y+.07*h)*.63]);
      }
      const grad=c.createLinearGradient(0,base-h,0,base+h*.12);
      grad.addColorStop(0,'#fffdf3');grad.addColorStop(.42,'#ffffff');
      grad.addColorStop(.79,'#e1f1ff');grad.addColorStop(1,'#b0ceec');
      for(const [a,b,r,v] of row){
        puff(a,b,r,v,grad);
        for(let n=0;n<17;n++){
          const t=random(0,PI*2),s=random(.055,.26);
          puff(a+cos(t)*r*.87,b+sin(t)*v*.83,r*s,.8*v*s,grad);
        }
      }
      for(let n=0;n<12;n++)puff(x+random(-.48,.48)*w,base+h*random(.08,.18),w*random(.08,.22),h*random(.013,.044),'#d7eeffaf');
      c.globalAlpha=.52;
      for(const [a,b,r,v] of row)puff(a+r*.06,b+v*.4,r*.69,v*.55,grad);
      c.globalAlpha=1;
    }
    for(let i=0;i<125;i++)cloud(random(40,3032),random(367,414),random(25,98),random(6,27));
    for(let i=0;i<30;i++){
      const x=random(120,2950);
      if(Math.abs(x-1536)>275)cloud(x,random(151,367),random(86,230),random(32,128));
    }
    cloud(1340,365,135,61);cloud(1618,353,142,48);cloud(1465,315,114,63);
    cloud(1796,377,93,37);cloud(1737,300,224,127);
  });
  clouds.wrapS=T.RepeatWrapping;
  const material=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{clock:travel,clouds:{value:clouds}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D clouds;
      uniform float clock;
      varying vec3 ray;
      void main(){
        vec3 v=normalize(ray);
        vec2 uv=vec2(.5+atan(v.x,-v.z)*.15915494+.00044*clock,.03+v.y*1.24);
        uv.y+=.0012*sin(uv.x*354.+uv.y*87.)+.00053*sin(uv.x*1090.+uv.y*178.);
        vec4 cumulus=texture2D(clouds,uv);
        vec3 zenith=mix(vec3(.015,.309,.84),vec3(.003,.068,.38),smoothstep(.04,.6,v.y));
        vec3 sky=mix(vec3(.48,.814,.99),zenith,smoothstep(-.05,.11,v.y));
        sky=mix(sky,cumulus.rgb,cumulus.a*smoothstep(.0,.09,v.y));
        float sun=max(0.,dot(v,normalize(vec3(-.64,.37,-1.))));
        sky+=vec3(.88,.68,.42)*(.23*pow(sun,15.)+.44*pow(sun,110.)+2.*pow(sun,1360.));
        gl_FragColor=vec4(mix(vec3(.01,.174,.416),sky,smoothstep(-.08,0.,v.y)),1.);
        #include <colorspace_fragment>
      }`
  });
  const sky=new T.Mesh(new T.SphereGeometry(308,56,24),material);
  sky.position.set(0,1.38,2.65);sky.renderOrder=-20;scene.add(sky);
}

// All stanchions and sleepers in each moving block are GPU instances. The
// transform is applied to every vertex (including cable endpoints), so adjacent
// spans stay continuous on a bend. Baked palette + a two-tone sunlight ramp.
function scenery({scene,T},bend,clock,travel,coast){
  const cube=new T.BoxGeometry(),rod=new T.CylinderGeometry(1,1,1,7,1,true);
  const wood=new T.CylinderGeometry(.91,1,1,12),joint=new T.SphereGeometry(1,10,6);
  const up=new T.Vector3(0,1,0),unit=new T.Object3D(),color=new T.Color();
  const shaders=new Map();
  function paint(station,mirror){
    const id=Number(station)+2*Number(mirror);
    if(!shaders.has(id))shaders.set(id,new T.ShaderMaterial({
      uniforms:{bend,clock,travel,coast:{value:coast}},defines:{ISLAND:Number(station),MIRROR:Number(mirror),BAY:Number(!!coast)},
      side:mirror?T.BackSide:T.FrontSide,
      vertexShader:`
        uniform float bend;
        varying vec3 paint,world;
        varying float mist;
        ${curve}
        void main(){
          vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
          vec3 n=normalize(mat3(modelMatrix*instanceMatrix)*normal);
          p.x+=offsetAt(p.z);
          n.z-=n.x*(offsetAt(p.z+.5)-offsetAt(p.z-.5));
          #if ISLAND == 1
            mist=smoothstep(68.,137.,-modelMatrix[3].z);
          #else
            mist=smoothstep(69.,247.,-p.z);
          #endif
          float sun=smoothstep(-.13,.38,dot(n,vec3(-.61,.74,-.27)));
          paint=instanceColor*(vec3(.46,.57,.77)+.21*n.y+vec3(.63,.55,.42)*sun);
          #if MIRROR == 1
            p.y=2.*${ocean}-p.y;
          #endif
          world=p.xyz;
          gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader:`
        varying vec3 paint,world;
        varying float mist;
        uniform float clock;
        ${coastColor}
        void main(){
          if(mist>.99999) discard;
          vec3 shade=paint;
          float d=length(world-cameraPosition);
          #if MIRROR == 1
            if(world.y>${ocean}) discard;
            float stripe=sin(world.y*47.+clock*3.8)+.43*sin(world.y*116.+clock+world.x*3.4);
            if(stripe<-.48) discard;
            shade=mix(shade,vec3(.013,.164,.42),.35);
          #endif
          float haze=smoothstep(15.,197.,d);
          shade=mix(shade,vec3(.39,.72,.968),haze*.75);
          #if BAY == 1
            if(mist>0.)shade=mix(shade,horizonAt(world-cameraPosition),mist);
          #else
            shade=mix(shade,vec3(.42,.74,.965),mist);
          #endif
          gl_FragColor=vec4(shade,1.);
          #include <colorspace_fragment>
        }`
    }));
    return shaders.get(id);
  }
  return function block(station=false){
    const group=new T.Group(),parts=new Map();
    group.userData.moving=true;scene.add(group);
    function add(geometry,hex){
      unit.updateMatrix();
      if(!parts.has(geometry))parts.set(geometry,[]);
      parts.get(geometry).push([unit.matrix.clone(),color.set(hex).clone()]);
    }
    function box(hex,x,y,z,w,h,d,rz=0,ry=0,rx=0){
      // Preserve the dock edge on a bend. A single long quad would chord
      // across the spline while the tiled floor continued along it.
      if(station&&d>4&&!ry&&!rx){
        const n=Math.ceil(d/4),step=d/n;
        for(let j=0;j<n;j++)box(hex,x,y,z+(j-(n-1)*.5)*step,w,h,step,rz);
        return;
      }
      unit.position.set(x,y,z);unit.rotation.set(rx,ry,rz);unit.scale.set(w,h,d);add(cube,hex);
    }
    function line(hex,r,x,y,z,x1,y1,z1,branch=false){
      if(station&&Math.abs(z1-z)>4&&!branch){
        const mx=(x+x1)*.5,my=(y+y1)*.5,mz=(z+z1)*.5;
        line(hex,r,x,y,z,mx,my,mz);line(hex,r,mx,my,mz,x1,y1,z1);
        return;
      }
      const v=new T.Vector3(x1-x,y1-y,z1-z);
      unit.position.set((x+x1)/2,(y+y1)/2,(z+z1)/2);unit.scale.set(r,v.length(),r);
      unit.quaternion.setFromUnitVectors(up,v.normalize());
      if(branch){
        add(wood,hex);
        unit.position.set(x1,y1,z1);unit.scale.setScalar(.927*r);add(joint,hex);
      }else add(rod,hex);
    }
    function finish(mirror=false){
      for(const [geometry,items] of parts){
        const inst=new T.InstancedMesh(geometry,paint(station,false),items.length);
        for(let i=0;i<items.length;i++){
          inst.setMatrixAt(i,items[i][0]);inst.setColorAt(i,items[i][1]);
        }
        inst.frustumCulled=false;group.add(inst);
        if(mirror){
          const reflection=new T.InstancedMesh(geometry,paint(station,true),items.length);
          reflection.instanceMatrix=inst.instanceMatrix;reflection.instanceColor=inst.instanceColor;
          reflection.frustumCulled=false;group.add(reflection);
        }
      }
      parts.clear();
      return group;
    }
    return {box,line,finish};
  };
}

function strait({T,scene,texture},bend,clock,travel,piers,random){
  const ripples=texture(256,c=>{
    const im=c.createImageData(256,256);
    for(let i=0;i<im.data.length;i+=4){
      im.data[i]=random(0,256);im.data[i+1]=random(0,256);im.data[i+2]=random(0,256);im.data[i+3]=255;
    }
    c.putImageData(im,0,0);
  });
  ripples.wrapS=ripples.wrapT=T.RepeatWrapping;
  ripples.colorSpace=T.NoColorSpace;
  // Concentrate the water mesh around the rail bed. The wave crests briefly
  // cover the top of the rails, without displacing any part of the train.
  const plane=new T.PlaneGeometry(2,2,96,104),p=plane.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getY(i);
    p.setXYZ(i,8*x+246*x**3,12*z+242*z**3,0);
  }
  const sea=new T.Mesh(plane,new T.ShaderMaterial({
    uniforms:{clock,bend,travel,piers,ripples:{value:ripples}},transparent:true,depthWrite:true,
    vertexShader:`
      varying vec3 world;
      uniform float clock,travel;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        float along=p.z+travel*${speed};
        float swell=sin(p.x*1.72+along*.8-clock*.92)*.039+sin(.71*p.x-1.56*along+clock*1.22)*.022;
        p.y+=swell*(1.-smoothstep(12.,52.,length(p.xz)));
        world=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      uniform float clock,bend,travel;
      ${curve}
      uniform sampler2D ripples;
      uniform vec2 piers;
      varying vec3 world;
      void main(){
        vec3 ray=world-cameraPosition;
        float dist=length(ray),farFade=smoothstep(24.,197.,dist);
        float track=world.x-offsetAt(world.z);
        vec2 q=vec2(world.x,world.z+travel*${speed});
        vec2 flow=vec2(.5,-.21)*clock;
        vec3 a=texture2D(ripples,(q*vec2(.65,.93)+flow)/256.).rgb;
        vec2 p=q+vec2(.31,.17)*(a.xy-.5);
        vec3 b=texture2D(ripples,(p*vec2(2.,4.5)-flow*1.5)/256.).rgb;
        vec3 c=texture2D(ripples,(p*vec2(6.,13.)+flow*3.)/256.).rgb;
        vec3 r=.27*a+.38*b+.35*c;
        r.xy+=smoothstep(-.04,.055,world.y-(${ocean}))*.095-.046;
        float water=abs(track)+.92*(a.r-.5)+.56*(b.g-.5);
        float shallows=(1.-smoothstep(1.6,5.7,water))*(.74+.56*a.g);
        vec3 deep=mix(vec3(.001,.042,.24),vec3(.007,.28,.68),smoothstep(.23,.71,r.x));
        vec3 clear=mix(vec3(.0,.46,.74),vec3(.04,.948,.982),smoothstep(.28,.9,r.g));
        vec3 col=mix(deep,clear,shallows);
        float caustic=abs(texture2D(ripples,(q*4.+.22*a.xy+flow*.08)/256.).g-.5);
        float stone=smoothstep(.24,.68,texture2D(ripples,(q*8.+.5*a.xy)/256.).b);
        col=mix(col,vec3(.016,.207,.356)*(.57+stone),1.-smoothstep(1.2,1.87,water));
        col+=vec3(.01,.28,.18)*shallows*(1.-smoothstep(.011,.063,caustic));
        // Turbulence follows the train rather than the texture coordinates,
        // so the light breaking water fans out behind the carriage.
        float wake=water-1.63-.047*max(0.,-world.z);
        float foam=1.-smoothstep(.03,.54+min(1.,dist*.035),abs(wake));
        foam*=smoothstep(.42,.71,.66*c.z+.34*b.r)*(1.-smoothstep(2.,42.,dist));
        float post=length(vec2(abs(track)-3.42,mod(q.y+${(phase+span*.5).toFixed(7)},${span.toFixed(7)})-${(span*.5).toFixed(7)}));
        float pool=1.-smoothstep(.34,1.65,post);
        foam=max(foam,(1.-smoothstep(.016,.21,abs(post-.46)))*smoothstep(.22,.68,b.r));
        col=mix(col,vec3(.015,.171,.328),pool*.61);
        // The sheltered water under the concrete lip turns darker; ripples
        // break on the pier edge even while the train itself is at rest.
        float zPier=world.z+(track<0.?piers.x:piers.y);
        float quay=length(max(abs(vec2(abs(track)-7.53,zPier))-vec2(2.76,11.),vec2(0.)));
        float shade=1.-smoothstep(.05,2.2,quay);
        float wash=1.-smoothstep(.05,.28,quay+.13*(b.r-.5));
        foam=max(foam,wash*smoothstep(.27,.72,.44*b.z+.56*c.b)*.74);
        col=mix(col,vec3(.004,.121,.217),shade*.79);
        float streak=normalize(ray).x+.26;
        float glint=exp(-streak*streak*14.);
        float light=smoothstep(.70-glint*.14,.791-.12*glint,.47*c.x+.34*b.y+.19*a.z);
        col+=vec3(.26,.48,.59)*foam+vec3(1.,.99,.914)*(light*(.36+.48*glint)*(1.-.85*shade)+.014*glint);
        col=mix(col,vec3(.013,.242,.585),farFade);
        float alpha=mix(.88,.48,1.-smoothstep(1.08,2.17,water));
        alpha+=.13*light+.14*foam;
        gl_FragColor=vec4(col,mix(alpha,.98,farFade)*(1.-smoothstep(55.,150.,dist)));
        #include <colorspace_fragment>
      }`
  }));
  sea.rotation.x=-PI/2;sea.position.y=ocean;sea.renderOrder=-5;scene.add(sea);
}

function trackway(block){
  const bed=block(),pitch=.78;
  for(let i=-12;i<324;i++){
    const z=-pitch*i;
    bed.box(0x7e675e,0,-1.223,z,2.64,.056,.24);
    for(const s of [-1,1]){
      bed.box(0x674240,s*.84,-1.15,z,.11,.14,pitch+.003);
      bed.box(0x496088,s*.84,-1.078,z,.117,.029,pitch+.003);
      bed.box(0xffcf95,s*.84-.043,-1.06,z,.033,.012,pitch+.003);
      if(i>72)continue;
      bed.box(0x273a52,s*.84,-1.16,z,.32,.072,.168);
      for(const m of [-1,1])bed.box(0xc29b6c,s*.84+m*.115,-1.109,z,.057,.055,.058);
    }
  }
  const ground=bed.finish(),wires=block();
  // Staggered triangle lattice, hanging insulators and two sagging feeders.
  const steel=0x3a5f81;
  for(let i=-1;i<=10;i++){
    const z=-i*span;
    for(const s of [-1,1]){
      const x=s*3.42;
      wires.box(0x687e94,x,-1.20,z,.668,.624,.598);
      wires.box(0xc9ccbd,x,-.801,z,.68,.26,.61);
      wires.box(0x788f9f,x,-.59,z,.465,.225,.465);
      wires.box(0x284863,x,-.459,z,.48,.045,.48);
      for(const side of [-1,1])wires.box(0xbbb5aa,x+side*.145,-.41,z+.145,.046,.066,.046);
      for(const m of [-1,1]){
        wires.box(0x315579,x+m*.127,2.23,z,.065,5.56,.153);
        wires.box(0xc5e6ff,x+m*.127+.019,2.23,z+.079,.023,5.54,.025);
      }
      for(let j=0;j<17;j++){
        const y=j*.32-.44;
        wires.line(0x395f87,.022,x-.11,y,z,x+.11,y+.32,z);
        wires.line(0x274971,.022,x+.11,y,z,x-.11,y+.32,z);
      }
      for(let j=0;j<6;j++)wires.box(steel,x,.03+j*.92,z,.36,.069,.25);
      wires.line(steel,.048,x,3.44,z,x*.74,4.04,z);
      wires.line(steel,.036,x,4.94,z,x*.68,4.94,z);
      wires.line(steel,.03,x,5.12,z,x*.69,4.94,z);
      wires.line(0x4c4951,.07,x*.68,4.73,z,x*.68,4.95,z);
      for(let j=0;j<10;j++){
        const f=j/10,g=(j+1)/10;
        wires.line(0x283f59,.018,x*.68,4.74-1.42*f*(1-f),z-f*span,x*.68,4.74-1.42*g*(1-g),z-g*span);
      }
    }
    for(const y of [4.03,4.47])wires.box(steel,0,y,z,6.9,.072,.081);
    for(let j=0;j<18;j++){
      const x=j*.38-3.42;
      wires.line(steel,.026,x,j%2?4.47:4.03,z,x+.38,j%2?4.03:4.47,z);
    }
    for(const s of [-1,1]){
      wires.line(0x293b64,.025,1.15*s,3.63,z,1.15*s,4.04,z);
      for(let k=0;k<6;k++)wires.line(0x204272,.053,1.15*s,3.67+k*.056,z,1.15*s,3.694+k*.056,z);
      wires.line(0x1a3c5e,.012,1.15*s,3.64,z,1.15*s,3.64,z-span);
    }
    for(let j=0;j<6;j++)wires.line(0x273b53,.018,0,3.71,z-j*span/6,0,3.71,z-(j+1)*span/6);
  }
  const gantries=wires.finish(true);
  return d=>{ground.position.z=-d%pitch;gantries.position.z=-(d+phase)%span;};
}

// A hand-sized branch cluster, reused at different scales and depths. Small
// individual flowers break the contour around the larger masses of petals.
function sakura({texture},rnd){
  return texture(192,c=>{
    for(let i=0;i<220;i++){
      const u=i*2.39996,r=85*Math.sqrt(rnd(0,1)),y=96+sin(u)*r;
      const x=96+cos(u)*r,sz=rnd(2.3,6.6)*(1.28-r/190);
      const v=Math.max(85,Math.min(255,275-y*.68+rnd(-45,20)));
      c.fillStyle='rgb('+v+','+v+','+(v*.76+61)+')';
      c.beginPath();
      for(let j=0;j<5;j++){
        const a=u+2*PI*j/5;
        c.moveTo(x,y);c.ellipse(x+cos(a)*sz*.6,y+sin(a)*sz*.6,sz*.77,sz*.56,a,0,2*PI);
      }
      c.fill();
    }
  });
}

function halt({T,texture},block,petals,bend,clock,rnd,s){
  const {box,line,finish}=block(true),x=7.53*s;
  // The shelter is outside the loading gauge and the overhead wire masts.
  box(0x3e6581,x,-.74,0,5.53,1.14,22);
  for(const i of [-2,0,2]){
    box(0x718491,x+i,-.81,11,.32,1.11,.33);
    box(0x19466b,x+i,-.93,11,.37,.22,.38);
  }
  // Cast concrete dock with salt stains, vent grilles and black rubber
  // fenders. Both ends use the same trim when seen during departure.
  for(const end of [-1,1]){
    const z=11*end;
    box(0x2d5568,x,-.902,z,5.61,.335,.137);
    box(0x577c81,x,-.763,z+.04*end,5.55,.041,.114);
    box(0xced5d6,x,-.388,z+.028*end,5.66,.083,.121);
    for(const q of [-1,1]){
      const u=x+1.51*q;
      box(0x263745,u,-.61,z+.147*end,.28,.78,.21);
      box(0x46566c,u,-.456,z+.147*end,.291,.126,.23);
      box(0x8296aa,u,-.78,z+.256*end,.217,.04,.018);
      for(let k=0;k<4;k++)box(0x253947,x+.58*q,-.46-.047*k,z+.094*end,.61,.028,.026);
    }
  }
  box(0xdde1d9,x,-.18,0,5.68,.24,22.13);
  box(0x507384,x-2.77*s,-.92,0,.086,.39,22.01);
  box(0x113852,x-2.811*s,-.33,0,.062,.105,22.01);
  for(let i=-5;i<=5;i++){
    const z=i*2;
    box(0x55758a,x,-.775,z,5.72,.976,.18);
    box(0x93a6af,x-2.826*s,-.49,z,.124,.29,.23);
    box(0x2a394d,x-2.859*s,-.68,z,.094,.069,.23);
    if(i%2!==0){
      box(0x3a414c,x-2.871*s,-.621,z,.18,.8,.32);
      box(0x282e43,x-2.902*s,-.621,z,.166,.8,.24);
      for(const y of [-.34,-.81])box(0xecba62,x-2.99*s,y,z,.017,.05,.19);
    }else{
      box(0x203e5b,x-2.787*s,-.552,z+.87,.113,.217,.886);
      for(let j=0;j<8;j++)box(0x486379,x-2.85*s,-.553,z+.534+j*.101,.025,.196,.027);
    }
    for(const j of [-1,1])line(0x607f88,.043,s*9.82,-.03,z+.45*j,s*9.82,.98,z+.45*j);
  }
  for(let j=0;j<3;j++)box(0x639a9e,s*9.82,.32+j*.31,0,.053,.065,20.96);
  const post=0x3d605c,brass=0xf6b44f;
  for(const z of [-9,-5,-1,3,5]){
    line(post,.11,x,-.06,z,x,2.76,z);
    line(brass,.152,x,-.04,z,x,.23,z);
    line(0x284555,.166,x,-.04,z,x,.031,z);
    line(0x40767c,.131,x,1.76,z,x,1.82,z);
    line(0xfae8c3,.12,x,.83,z,x,1.09,z);
    for(const sign of [-1,1])line(post,.054,x,1.81,z,x+sign*1.6,2.72,z);
  }
  box(0x234d58,x,2.66,-2.32,5.29,.16,15.9);
  for(let n=0;n<8;n++)box(0x527c7d,x,2.563,5.31-2.06*n,5.17,.089,.069);
  for(const q of [-1,1]){
    box(0x142942,x+q*2.48,2.497,-2.32,.19,.177,16.38);
    box(0x77b9a9,x+q*2.48,2.391,-2.32,.196,.04,16.39);
  }
  for(const side of [-1,1]){
    const roofX=x+side*1.37;
    box(0x238b6d,roofX,2.96,-2.32,2.83,.165,16.9,-side*.197);
    box(0x85eace,x+side*2.76,2.72,-2.32,.085,.084,17);
    for(let j=0;j<=25;j++)box(0x58b99a,roofX,3.053,6.08-j*.67,2.8,.046,.036,-side*.197);
    line(0xffeb9a,.026,x+side*2.51,2.411,-10.4,x+side*2.51,2.411,5.96);
  }
  for(const z of [-7,-3,1]){
    for(let j=0;j<4;j++){
      box(0xb36747,x-.39*s+.022*j*s,.543+j*.116,z,.084,.106,2.27);
      box(0xe6975f,x-.43*s+.022*j*s,.594+j*.116,z,.012,.01,2.276);
      box(0xc57b4c,x-(.503+.134*j)*s,.434,z,.126,.077,2.29);
    }
    for(const q of [-1,1]){
      const u=z+.877*q;
      box(0x263c51,x-.69*s,.211,u,.122,.372,.13);
      box(0x304353,x-.69*s,.011,u,.492,.036,.146);
      box(0x395165,x-.66*s,.369,u,.626,.062,.133);
      box(0x263c51,x-.298*s,.638,u,.061,.565,.088,.166*-s);
      for(let j=0;j<4;j++)box(0x53392b,x-.439*s+.022*j*s,.543+j*.116,u,.023,.023,.027);
    }
    for(const dz of [-1.021,0,1.021]){
      box(0x415966,x-.684*s,.645,z+dz,.449,.051,.058);
      box(0x253b52,x-.888*s,.541,z+dz,.044,.204,.057);
    }
  }
  // Yellow ticket box, rolling shutters and vanishing platform edge.
  box(0x2b5e6e,x+1.31*s,.93,-6,1.32,1.96,3.33);
  box(0xe3eddf,x+1.31*s,2,-6,1.43,.35,3.48);
  const machine=x+1.11*s;
  box(0x334d5c,machine,.914,-.343,.784,1.913,1.126);
  box(brass,machine-.078*s,.977,-.343,.764,1.739,1.129);
  box(0x1b344b,machine-.49*s,1.162,-.343,.067,1.147,1.083);
  box(0x446175,machine-.472*s,.835,-.343,.213,.06,.781);
  box(0x233649,machine-.461*s,.407,-.343,.042,.165,.586);
  box(0xfff3cf,machine-.468*s,1.801,-.343,.025,.083,1.032);
  const boardX=x-1.79*s,boardZ=4.01;
  for(const start of [-1,1]){
    line(0x173849,.019,boardX,2.273,boardZ+start*.841,boardX,2.643,boardZ+start*.841);
    line(0x173849,.025,x-1.21*s+start*.81,2.385,5.85,x-1.21*s+start*.81,2.91,5.85);
  }
  box(0x21384a,boardX,1.966,boardZ,.104,.749,2.36);
  box(0x21384a,x-1.21*s,2.089,5.79,2.253,.701,.127);
  line(0x21384a,.031,boardX,2.343,2.101,boardX,2.6,2.101);
  line(0x21384a,.296,boardX-.062*s,2.021,2.101,boardX+.081*s,2.021,2.101);
  const blooms=[],bark=0x613f53;
  for(let j=0;j<140;j++){
    const ax=rnd(-2,2),az=rnd(7,10.6),h=rnd(.13,.44);
    const leaf=h>.378?0xc3e941:h>.295?0x6ab228:h>.24?0x2c8355:0x114f40;
    blooms.push([x+ax,.128+.47*h,az,h+.19,leaf]);
  }
  box(0x30574e,x,.035,8.57,4.29,.17,3.64);
  box(0x27443c,x,.115,8.57,4.12,.06,3.49);
  for(let j=0;j<4;j++){
    box(0x3d5365,x+.64*s,1.23,-7.15+j*.77,.04,.87,.72);
    box(0x80d4cc,x+.609*s,1.23,-7.15+j*.77,.03,.76,.64);
  }
  box(0xfcc580,x+.49*s,.76,-6,.34,.073,3.27);
  for(const i of [-8,-4,0,4]){
    box(0x194453,x,2.51,i,3.51,.11,.29);
    box(0xffebad,x,2.435,i,3.39,.063,.22);
  }

  let a=x+1.79*s,b=.1,z=8.5;
  for(let j=0;j<5;j++){
    const ax=a+rnd(-.32,.34)-.29*s,bz=z+rnd(-.27,.23);
    line(bark,.36-.04*j,a,b,z,ax,b+.76,bz,true);
    if(j>0)for(let k=0;k<6;k++){
      const angle=j*2.4+k*PI/3,r=(5-j)*.58+rnd(.27,.75);
      const vx=r*cos(angle)-.97*s,vz=r*sin(angle);
      line(bark,.147-.017*j,a,b,z,a+vx*.56,b+.65,z+vz*.56,true);
      const top=b+1.895+rnd(-.08,.72);
      line(bark,.08,a+vx*.56,b+.65,z+vz*.56,a+vx,top,z+vz,true);
      for(let n=0;n<16;n++){
        const u=rnd(0,PI*2),w=rnd(.08,1.64),y=top+rnd(-.24,.61)-.14*w;
        const size=rnd(.41,1.07);
        const shade=y>top+.06?0xfff7fb:y>top-.13?0xffccf5:y>top-.39?0xff93c9:0xd76aa5;
        if(n%3===0)line(0x56384c,.014,a+vx,top,z+vz,a+vx+w*cos(u),y,z+vz+w*sin(u));
        blooms.push([a+vx+w*cos(u),y,z+vz+w*sin(u),size,shade]);
      }
    }
    a=ax;b+=.76;z=bz;
  }
  const group=finish(true);
  const flowers=new T.InstancedMesh(new T.PlaneGeometry(),new T.ShaderMaterial({
    uniforms:{petals:{value:petals},clock,bend},
    vertexShader:`
      varying vec2 st;
      varying vec3 tint;
      varying float mist;
      uniform float clock,bend;
      ${curve}
      void main(){
        mist=smoothstep(85.,140.,-modelMatrix[3].z);
        vec4 p=modelMatrix*vec4(instanceMatrix[3].xyz,1.);
        p.x+=offsetAt(p.z)+.044*sin(clock*1.6+p.y*2.8);
        vec4 v=viewMatrix*p;
        v.xy+=position.xy*instanceMatrix[0].x*vec2(1.31,.82);
        st=uv;
        tint=mix(instanceColor*1.31,vec3(.39,.72,.968),smoothstep(19.,232.,length(v.xyz)));
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec2 st;
      varying vec3 tint;
      varying float mist;
      uniform sampler2D petals;
      void main(){
        if(mist>0.&&mist>fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837)))))discard;
        vec4 px=texture2D(petals,st);
        if(px.a<.31)discard;
        gl_FragColor=vec4(tint*max(px.rgb,vec3(.41)),1.);
        #include <colorspace_fragment>
      }`
  }),blooms.length);
  flowers.frustumCulled=false;
  blooms.forEach(([xx,yy,zz,r,c],i)=>{
    flowers.setMatrixAt(i,new T.Matrix4().makeScale(r,r,r).setPosition(xx,yy,zz));
    flowers.setColorAt(i,new T.Color(c));
  });
  group.add(flowers);
  // Station names, ticket vending panels and paving use the same curved
  // coordinates as their brackets, so they never slide or stick off at bends.
  const labels=[];
  function print(map,w,h,x,y,z,angle=0,flat=false,round=false){
    const m=new T.ShaderMaterial({
      uniforms:{bend,ink:{value:map},strength:{value:1}},transparent:true,
      vertexShader:`
        uniform float bend;
        varying vec2 st;
        ${curve}
        void main(){
          vec4 p=modelMatrix*vec4(position,1.);
          p.x+=offsetAt(p.z);
          st=uv;
          gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader:`
        varying vec2 st;
        uniform sampler2D ink;
        uniform float strength;
        void main(){
          gl_FragColor=vec4(texture2D(ink,st).rgb,strength);
          #include <colorspace_fragment>
        }`
    });
    const shape=round?new T.CircleGeometry(.5*w,40):new T.PlaneGeometry(w,h,flat?6:3,flat?44:1);
    const face=new T.Mesh(shape,m);
    face.position.set(x,y,z);
    if(flat)face.rotation.x=-PI/2;else face.rotation.y=angle;
    labels.push(face);group.add(face);
  }
  const board=texture(640,c=>{
    c.canvas.height=193;
    c.fillStyle='#fffcea';c.fillRect(0,0,640,193);
    c.fillStyle='#203857';c.fillRect(0,0,640,10);c.fillRect(0,183,640,10);
    c.fillStyle=s<0?'#cc5377':'#087c7b';c.fillRect(18,21,138,126);
    c.font='bold 74px sans-serif';c.fillStyle='#fffbe5';c.fillText(s<0?'05':'06',40,111);
    c.font='bold 75px sans-serif';c.fillStyle='#10384e';c.fillText(s<0?'海 樱 岛':'白 帆 岛',205,94);
    c.font='bold 33px sans-serif';c.fillStyle='#167c77';c.fillText(s<0?'SAKURA   ISLE':'SAIL   ISLE',206,137);
    c.fillRect(18,159,592,9);c.fill(new Path2D('M599 149l25 14 -25 13Z'));
    c.fillStyle='#fab537';c.fillRect(536,20,11,125);
    c.fillStyle='#285068';c.font='bold 19px sans-serif';c.fillText('晴海线',561,60);c.fillText('L  0 1',562,95);
  });
  print(board,2.23,.67,x-1.21*s,2.089,5.86);
  print(board,2.23,.67,x-1.21*s,2.089,5.72,PI);
  print(board,2.302,.69,boardX-.057*s,1.966,boardZ,-s*PI/2);
  let lastSecond=-1;
  function paintDial(c,now){
    c.setTransform(1,0,0,1,0,0);
    c.fillStyle='#fffae5';c.fillRect(0,0,192,192);c.translate(96,96);
    c.fillStyle='#22435a';
    for(let i=0;i<60;i++){
      if(i%5)c.fillRect(-.9,-87,1.8,5);
      else c.fillRect(-2.7,-88,5.4,15);
      c.rotate(PI/30);
    }
    const second=now.getSeconds(),minute=now.getMinutes()+second/60;
    c.save();c.rotate(PI*minute/30);c.fillRect(-4,-68,8,77);c.restore();
    c.save();c.rotate(PI*(now.getHours()+minute/60)/6);c.fillRect(-6,-46,12,51);c.restore();
    c.rotate(PI*second/30);c.fillStyle='#cb4451';c.fillRect(-2,-82,4,98);
    c.beginPath();c.arc(0,0,7,0,2*PI);c.fill();
  }
  const dial=texture(192,c=>paintDial(c,new Date()));
  print(dial,.542,.542,boardX-.067*s,2.021,2.101,-s*PI/2,false,true);
  const screen=texture(384,c=>{
    c.fillStyle='#153249';c.fillRect(0,0,384,384);
    c.fillStyle='#ffeecc';c.font='bold 38px sans-serif';c.fillText('车票',20,56);
    c.font='21px sans-serif';c.fillText('TICKETS',116,55);
    c.fillStyle='#77d5d0';c.fillRect(20,78,230,196);c.fillRect(271,192,89,29);
    for(let i=0;i<7;i++){
      c.fillStyle=i%2?'#f3f5ca':'#0a938f';
      c.fillRect(35,92+i*24,125+40*(i%2),15);
    }
    c.fillStyle='#fcbe36';c.fillRect(270,109,89,56);
    c.fillStyle='#437084';c.fillRect(23,317,337,18);
  });
  print(screen,1.012,1.074,machine-.528*s,1.162,-.343,-s*PI/2);
  const deck=texture(512,c=>{
    c.canvas.height=2048;
    if(s<0){c.translate(512,0);c.scale(-1,1);}
    c.fillStyle='#b2bdce';c.fillRect(0,0,512,2048);
    c.fillStyle='#778ba2';
    for(let j=0;j<23;j++)c.fillRect(0,j*93,512,2);
    for(let j=0;j<6;j++)c.fillRect(j*93,0,1.5,2048);
    // Noon shade cast by the shelter, benches and cherry canopy.
    c.fillStyle='#233c6978';c.fill(new Path2D('M52 0H512V1395L52 1484Z'));
    c.fillStyle='#2c446873';
    for(const zz of [-7,-3,1])c.fillRect(143,zz*93+903,109,221);
    for(let j=0;j<160;j++){
      c.fillStyle='#15275d18';c.beginPath();c.ellipse(rnd(37,474),rnd(1583,2051),rnd(19,58),rnd(10,40),0,0,2*PI);c.fill();
    }
    c.fillStyle='#ffffea';c.fillRect(4,0,8,2048);
    c.fillStyle='#f7af2a';c.fillRect(19,0,34,2048);
    c.fillStyle='#ffe17b';
    for(let i=0;i<2048;i+=8)for(let j=0;j<4;j++)c.fillRect(21+j*8,i,5,5);
    for(let i=0;i<2048;i+=14){
      c.fillStyle='#37475e';c.fillRect(68,i,13,9);
      c.fillStyle='#86a0af';c.fillRect(68,i,13,2);
    }
    for(let i=0;i<240;i++){
      c.fillStyle=['#ffb1d2','#fff6fa','#f68eb5'][i%3];c.beginPath();
      c.ellipse(rnd(27,486),2048-1132*Math.pow(rnd(0,1),2),rnd(1.5,4),1.55,rnd(0,PI),0,2*PI);c.fill();
    }
  });
  deck.anisotropy=4;
  print(deck,5.66,22,x,-.031,0,0,true);
  // Small individual drifting petals pass in front of the tree on the breeze.
  const fall=new T.InstancedMesh(new T.PlaneGeometry(),new T.ShaderMaterial({
    uniforms:{clock,bend},side:T.DoubleSide,
    vertexShader:`
      uniform float clock,bend;
      varying vec2 st;
      ${curve}
      void main(){
        vec3 p=instanceMatrix[3].xyz;
        float a=p.y+clock*(.84+.18*cos(p.x));
        float f=fract(a*.13);
        p.z+=.52*sin(a*1.76)-3.16*f;
        p.x+=.64*cos(a*.85)+.57*sin(a*1.82);
        p.y=4.65*(1.-f)+.16*sin(a*1.27);
        vec4 v=modelMatrix*vec4(p,1.);
        v.x+=offsetAt(v.z);
        vec4 at=viewMatrix*v;
        float b=sin(a*4.),c=cos(a*4.);
        at.xy+=mat2(c,b,-b,c)*position.xy*vec2(.083,.038)*min(1.,min(f,1.-f)*9.);
        st=uv;
        gl_Position=projectionMatrix*at;
      }`,
    fragmentShader:`
      varying vec2 st;
      void main(){
        if(length(st-.5)>.5)discard;
        gl_FragColor=vec4(mix(vec3(.98,.25,.53),vec3(1.,.95,.96),st.x),1.);
        #include <colorspace_fragment>
      }`
  }),74);
  for(let i=0;i<fall.count;i++)fall.setMatrixAt(i,new T.Matrix4().makeTranslation(x+rnd(-2.5,2.5),rnd(0,57),rnd(5.4,12)));
  fall.frustumCulled=false;group.add(fall);
  return d=>{
    group.position.z=-d;
    group.visible=d<140&&d>-31;
    if(!group.visible)return;
    fall.visible=d<48;
    const now=Math.floor(Date.now()/1000);
    if(d<32&&now!==lastSecond){
      lastSecond=now;paintDial(dial.image.getContext('2d'),new Date(now*1000));dial.needsUpdate=true;
    }
    for(const label of labels)label.material.uniforms.strength.value=1-T.MathUtils.smoothstep(d,66,130);
  };
}

export function landscape(tools){
  let seed=33024;
  const random=(a,b)=>a+(b-a)*(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const bend={value:0},clock={value:0},travel={value:0};
  const coast=sky(tools,travel,random),block=scenery(tools,bend,clock,travel,coast);
  const piers={value:new tools.T.Vector2()};
  strait(tools,bend,clock,travel,piers,random);
  const rails=trackway(block);
  const petals=sakura(tools,random);
  const west=halt(tools,block,petals,bend,clock,random,-1),east=halt(tools,block,petals,bend,clock,random,1);
  function tick(t,worldTime=t){
    clock.value=worldTime;
    travel.value=t;
    bend.value=.00224*cos(.071*t+.36);
    const distance=t*speed;
    piers.value.set(stationOffset(distance,-1),stationOffset(distance,1));
    rails(distance);west(piers.value.x);east(piers.value.y);
  }
  tick(0);
  return tick;
}
