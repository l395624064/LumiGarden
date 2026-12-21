// A short air engagement beyond the windscreen. All motion is a function of
// the opening clock, so replay and skipping do not leave timers or emitters.
export const lastShutter=.42;
const seconds=7.8;

// Faceted fuselage, two canted tails, swept wings and an amber canopy. The
// aircraft's long axis points along +X. All three share the same geometry.
function interceptor(T){
  const xyz=[],rgb=[];
  function panel(tint,a,b,c,d){
    const color=new T.Color(tint);
    for(const p of d?[a,b,c,a,c,d]:[a,b,c]){
      xyz.push(...p);rgb.push(color.r,color.g,color.b);
    }
  }
  const ink=0x151629,skirt=0x34374b,steel=0x676581,sun=0xeb9568;
  // Sections run from the tail nozzles to the radome.
  const hull=[[-2.65,.19,.37],[-1.35,.32,.55],[.45,.34,.43],[1.81,.18,.22],[3.28,.01,.015]];
  for(const s of [-1,1]){
    for(let i=0;i<hull.length-1;i++){
      const [x,h,w]=hull[i],[a,b,c]=hull[i+1];
      panel(i===3?skirt:steel,[x,h,0],[a,b,0],[a,.03,s*c],[x,.03,s*w]);
      panel(ink,[x,.03,s*w],[a,.03,s*c],[a,-b,0],[x,-h,0]);
    }
    panel(0x282139,[.07,.29,s*.23],[.72,.62,0],[1.12,.59,0],[1.94,.17,s*.12]);
    panel(0xffc089,[.72,.62,0],[1.12,.59,0],[1.86,.22,s*.12],[1.06,.46,s*.13]);
    panel(skirt,[1.02,.11,0],[-1.38,.04,2.38*s],[-1.99,.01,2.45*s],[-1.54,.02,0]);
    panel(ink,[-.25,.08,1.18*s],[-1.39,.04,2.38*s],[-1.8,.04,2.38*s],[-.68,.08,1.18*s]);
    panel(sun,[1.02,.12,0],[-1.39,.05,2.38*s],[-1.52,.05,2.38*s],[.72,.12,0]);
    panel(skirt,[-1.34,0,.2*s],[-2.4,0,1.39*s],[-2.8,0,1.29*s],[-2.61,0,.2*s]);
    panel(ink,[-1.4,.15,.34*s],[-2.28,1.14,.66*s],[-2.65,1.12,.66*s],[-2.39,.08,.37*s]);
    panel(sun,[-2.12,.98,.61*s],[-2.28,1.14,.66*s],[-2.65,1.12,.66*s],[-2.61,.98,.61*s]);
    panel(ink,[.52,.08,.45*s],[.34,-.24,.45*s],[-2.65,-.17,.32*s],[-2.65,.15,.32*s]);
    panel(0x61cfff,[-2.64,.12,.25*s],[-2.64,-.12,.25*s],[-3.96,0,.25*s]);
    panel(0xf6ffff,[-2.66,.08,.26*s],[-2.66,-.08,.26*s],[-3.43,0,.26*s]);
  }
  const body=new T.BufferGeometry();
  body.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  body.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  return new T.Mesh(body,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
}

// Expand hot lobes in world space, then lift and cool them into windblown
// smoke. Shared noise coordinates let the fire roll across adjoining lobes.
function fire({T,group,glow},root,origin,radius,random,reduced){
  const cloud=group(root,...origin.toArray());
  cloud.scale.setScalar(radius*(reduced?.76:1));
  const age={value:0};
  const billows=new T.InstancedMesh(new T.IcosahedronGeometry(1,3),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{age},
    vertexShader:`
      varying vec3 p;
      varying vec3 n;
      void main(){
        n=normal;
        p=(instanceMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float age;
      varying vec3 p;
      varying vec3 n;
      float hash(vec3 v){
        v=fract(v*.1031);
        v+=dot(v,v.yxz+33.33);
        return fract((v.x+v.y)*v.z);
      }
      float noise(vec3 v){
        vec3 i=floor(v),f=fract(v); f=f*f*(3.-2.*f);
        vec3 x=vec3(1,0,0),y=x.zxy,z=x.yzx;
        return mix(mix(mix(hash(i),hash(i+x),f.x),mix(hash(i+y),hash(i+y+x),f.x),f.y),
                   mix(mix(hash(i+z),hash(i+z+x),f.x),mix(hash(i+y+z),hash(i+x+y+z),f.x),f.y),f.z);
      }
      void main(){
        vec3 uv=p*4.-vec3(.74,2.68,-.7)*age;
        float grain=.55*noise(uv)+.3*noise(uv*2.23)+.15*noise(uv*5.4);
        float heat=1.34+1.6*(grain-.5)-.86*age-.55*length(p)-.14*n.y;
        vec3 ash=mix(vec3(.018,.014,.034),vec3(.21,.146,.178),grain*.74+.24*n.y);
        vec3 hot=mix(ash,vec3(1.,.103,.007),smoothstep(.27,.68,heat));
        hot=mix(hot,vec3(1.,.63,.043),smoothstep(.6,.92,heat));
        hot=mix(hot,vec3(1.,.98,.66),smoothstep(.9,1.2,heat));
        float opacity=(1.-smoothstep(.88,1.68,age))*smoothstep(.07,.38,grain);
        opacity*=mix(1.,.5*smoothstep(.24,.65,grain),smoothstep(.46,1.08,age));
        gl_FragColor=vec4(hot,opacity);
        #include <colorspace_fragment>
      }`
  }),16);
  billows.frustumCulled=false;
  cloud.add(billows);
  const dummy=new T.Object3D();
  const lobes=Array.from({length:billows.count},(_,i)=>{
    const a=i*2.4,r=i?.28+random()*.37:0;
    return [r*Math.cos(a),r*Math.sin(a),random()*.55-.28,i?.22+.27*random():.61];
  });
  const halo=glow(cloud,0xff5e1c,0,0,1.15,5,0);
  const flare=glow(cloud,0xffe795,0,0,1.24,1,0);
  // Ballistic ejecta: at each sample draw the exact displacement over the
  // shutter interval. Gravitational acceleration bends their trails down.
  const sparks=new T.InstancedMesh(new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({color:0xffbc53,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),58);
  sparks.frustumCulled=false;
  cloud.add(sparks);
  const chips=Array.from({length:sparks.count},(_,i)=>{
    const a=i*2.4,v=1.7+4.8*random();
    return [v*Math.cos(a),v*Math.sin(a)+.96,random()*4-1.65,.009+random()*.017];
  });
  const up=new T.Vector3(0,1,0),velocity=new T.Vector3();
  const ease=T.MathUtils.smoothstep;
  return t=>{
    cloud.visible=t>=0&&t<1.68;
    if(!cloud.visible)return;
    age.value=t;
    const stretch=(1-Math.exp(-6*t)),size=.07+stretch+.17*t;
    cloud.position.copy(origin);
    cloud.position.x+=radius*.54*t;
    cloud.position.y+=radius*.37*t*t;
    dummy.quaternion.identity();
    lobes.forEach(([x,y,z,w],i)=>{
      dummy.position.set(x*stretch,y*stretch+.1*Math.sin(i+t*3)*t,z*stretch);
      dummy.scale.setScalar(size*w);
      dummy.updateMatrix();billows.setMatrixAt(i,dummy.matrix);
    });
    billows.instanceMatrix.needsUpdate=true;
    halo.material.opacity=(reduced?.19:.84)*(1-ease(t,.04,.95));
    flare.material.opacity=reduced?0:1-ease(t,.06,.41);
    flare.scale.set(6,1.06,1);
    sparks.visible=!reduced&&t<.98;
    if(!sparks.visible)return;
    const speed=Math.exp(-1.95*t),span=(1-speed)/1.95,g=9.81/radius;
    sparks.material.opacity=1-ease(t,.19,.98);
    chips.forEach(([x,y,z,w],i)=>{
      dummy.position.set(x*span,y*span-.5*g*t*t,z*span);
      velocity.set(x*speed,y*speed-g*t,z*speed);
      dummy.scale.set(w,.02+.045*velocity.length(),w);
      dummy.quaternion.setFromUnitVectors(up,velocity.normalize());
      dummy.updateMatrix();sparks.setMatrixAt(i,dummy.matrix);
    });
    sparks.instanceMatrix.needsUpdate=true;
  };
}

export function sortie(kit,reduced){
  const {scene,T,group,glow}=kit;
  const root=group(scene);
  root.name='驾驶舱 · 空中交锋';
  root.visible=false;
  let seed=1973;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const jet=interceptor(T),ease=T.MathUtils.smoothstep;
  // The leading airframe banks away, its wingman is hit to port and
  // a third aircraft crosses in the opposite direction to starboard.
  function flight(cross,speed,height,depth,bank,hit){
    const model=jet.clone();
    root.add(model);
    const exhaust=glow(model,0x4acbff,-2.95,0,0,1.7,.92);
    function locate(t){
      const pull=hit?0:ease(t,.64,.85);
      // Enter beyond the side window so no airframe pops into view when
      // the last shutter opens. Match the fly-by velocity by t=.51.
      const approach=speed>0?112*(Math.max(0,.51-t)/(.51-lastShutter))**2:0;
      model.position.set(speed*(t-cross)-approach,height-4*(t-cross)+12*pull,-depth+8*(t-cross));
    }
    let burst,bolt,target,delta;
    if(hit){
      locate(hit);
      target=model.position.clone();
      burst=fire(kit,root,target,depth*.107,random,reduced);
      bolt=new T.Mesh(new T.ConeGeometry(.065,5,6),new T.MeshBasicMaterial({color:0xffeda0}));
      delta=new T.Vector3(Math.sign(speed)*16,-9,8);
      bolt.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize());
      root.add(bolt);
      glow(bolt,0xff7337,0,1.74,0,1.53,.9);
    }
    return t=>{
      model.visible=!hit||t<hit;
      if(model.visible){
        locate(t);
        model.rotation.set(bank+.17*Math.sin(t*25),Math.atan2(-8,speed),
          -.02+(hit?0:.31*Math.sin(Math.PI*ease(t,.64,.85))),'YZX');
        exhaust.material.opacity=.76+.12*Math.sin(t*147);
      }
      if(!hit)return;
      const dt=(t-hit)*seconds;
      burst(dt);
      bolt.visible=!reduced&&dt<0&&dt>-.42;
      if(bolt.visible)bolt.position.copy(target).addScaledVector(delta,-dt/.42);
    };
  }
  const flights=[flight(.56,270,9.8,31,-.49),flight(.614,315,10.25,37,-.23,.583),
    flight(.797,-300,11.4,44,.43,.755)];
  return t=>{
    root.visible=t>lastShutter&&t<.971;
    if(root.visible)for(const frame of flights)frame(t);
  };
}
