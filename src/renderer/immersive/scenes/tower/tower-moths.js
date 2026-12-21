// Rear wall coordinates are measured on the 1672 × 941 key frame. Use them
// only to locate the flight paths; all wings and motes live in world space.
const metre=z=>(5.8-z)/1135.92;
const {sin,cos,PI}=Math;

function sunDust(T){
  let seed=741;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const points=[],drift=[];
  for(let i=0;i<310;i++){
    const z=.86+rnd()*.73,k=metre(z);
    const u=261+283*rnd(),v=97+(u-261)*.72+(rnd()+rnd()-1)*51;
    const radius=.84+2.5*rnd()**3;
    points.push((u-836)*k,1.61+(470.5-v)*k,z);
    drift.push(rnd(),.049+.088*rnd(),radius,.17+.46*rnd());
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('drift',new T.Float32BufferAttribute(drift,4));
  return new T.Points(geo,new T.ShaderMaterial({
    uniforms:{time:{value:0},density:{value:1}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec4 drift;
      uniform float time,density;
      varying float light;
      void main(){
        float t=time*drift.y+drift.x;
        float phase=6.2831853*t;
        vec3 p=position;
        p.x+=.066*sin(phase)+.021*cos(phase*2.3+position.x);
        p.z+=.046*cos(phase*1.31);
        p.y+=.24*(.5-fract(t))+.037*sin(phase*1.7+position.z*8.);
        // Fade in and out as each grain traverses a narrow cut of light.
        float edge=sin(fract(t)*3.14159265);
        light=drift.w*edge*edge*(.68+.32*sin(phase*2.87+position.y*4.));
        vec4 v=modelViewMatrix*vec4(p,1.);
        gl_PointSize=max(1.,drift.z*density*4.6/(-v.z));
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying float light;
      void main(){
        vec2 xy=gl_PointCoord*2.-1.;
        float falloff=1.-smoothstep(.0,1.,dot(xy,xy));
        gl_FragColor=vec4(1.,.35,.057,light*falloff);
        #include <colorspace_fragment>
      }`
  }));
}

function mothGeometry(T){
  const vertices=[],tints=[],wing=[];
  const color=new T.Color();
  function fan(side,hinge,tone,...rim){
    color.set(tone);
    for(let i=1;i<rim.length-1;i++)for(const [x,y,z=0] of [rim[0],rim[i],rim[i+1]]){
      vertices.push(side*x,y,z);
      tints.push(color.r,color.g,color.b);
      wing.push(side*hinge);
    }
  }
  for(const s of [-1,1]){
    // A scalloped hindwing sits behind the swept forewing. The narrow
    // border, band and eyespot share its hinge, including on the upstroke.
    fan(s,.74,0xbd7750,[.03,.0],[.56,-.14],[.52,-.41],[.38,-.53],[.19,-.55],[.06,-.37]);
    fan(s,.74,0xf5c98a,[.09,-.29,.01],[.52,-.29,.01],[.39,-.44,.01],[.19,-.46,.01]);
    fan(s,1,0x945743,[.04,.19],[.63,.44],[1,.52],[.91,.13],[.71,-.16],[.44,-.28],[.06,-.08]);
    fan(s,1,0xffdc9e,[.04,.19,.013],[.63,.44,.013],[1,.52,.013],[.81,.12,.013],[.62,-.07,.013],[.12,-.05,.013]);
    fan(s,1,0xbc7347,[.34,.33,.02],[.49,.39,.02],[.63,-.07,.02],[.5,-.06,.02]);
    fan(s,1,0x62392e,[.62,.24,.02],[.73,.33,.02],[.81,.25,.02],[.72,.16,.02]);
    fan(s,0,0xc99367,[.02,.23],[.08,.21],[.27,.57]);
    fan(s,0,0x583531,[0,-.56,.03],[.097,.03,.02],[.064,.3,.02],[0,.34,.1]);
    fan(s,0,0xad704f,[0,-.56,.03],[0,.34,.1],[-.04,.16,.08]);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('tint',new T.Float32BufferAttribute(tints,3));
  geo.setAttribute('wing',new T.Float32BufferAttribute(wing,1));
  return geo;
}

export function moths({T,scene,renderer}){
  // Envelopes leave a gap around the entire bank of CRTs at the seated view.
  const routes=[
    [386,188,102,70,1.32,.056,1.14],
    [369,404,63,66,.99,.042,.82],
    [1243,318,124,80,1.41,.047,.95],
    [1382,516,87,77,1.12,.042,1.05]
  ];
  const dust=sunDust(T),flock=new T.InstancedMesh(mothGeometry(T),new T.ShaderMaterial({
    uniforms:{time:dust.material.uniforms.time},side:T.DoubleSide,
    vertexShader:`
      uniform float time;
      attribute vec3 tint;
      attribute float wing;
      varying vec3 shade;
      void main(){
        float i=float(gl_InstanceID);
        float beat=time*(57.+i*4.8)+1.32*sin(time*5.+i)+i*2.8;
        float fold=.37+1.02*sin(beat-.32*(1.-abs(wing)));
        float a=fold*wing;
        vec3 p=position;
        p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz;
        vec3 glow=i<1.5?vec3(1.,.83,.63):vec3(.51,.59,.78);
        shade=tint*glow*(.78+.22*cos(a+.48));
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 shade;
      void main(){
        gl_FragColor=vec4(shade,1.);
        #include <colorspace_fragment>
      }`
  }),routes.length);
  const root=new T.Group(),body=new T.Object3D(),heading=[];
  root.userData.moving=true;
  flock.frustumCulled=false;
  root.add(dust,flock);scene.add(root);
  let last=0;
  function tick(t){
    if(!root.visible)return;
    const dt=Math.max(0,t-last);last=t;
    dust.material.uniforms.time.value=t;
    dust.material.uniforms.density.value=(renderer?.domElement.height||941)/941;
    routes.forEach(([x,y,rx,ry,depth,size,rate],i)=>{
      const a=t*rate+i*3.71,b=a*2.33+i,c=a*4.13;
      const u=x+rx*(.67*sin(a)+.24*sin(b)+.07*cos(c));
      const v=y+ry*(.58*cos(a*1.51)+.3*cos(b)+.09*sin(c));
      const z=depth+.12*cos(a*.84)+.033*sin(c),k=metre(z);
      body.position.set((u-836)*k,1.61+(470.5-v)*k,z);
      const du=rx*(.67*cos(a)+.24*2.33*cos(b)-.07*4.13*sin(c));
      const dv=ry*(-.58*1.51*sin(a*1.51)-.3*2.33*sin(b)+.09*4.13*cos(c));
      const target=Math.atan2(-du,-dv),previous=heading[i]??target;
      const turn=target-previous;
      heading[i]=previous+Math.atan2(sin(turn),cos(turn))*(1-Math.exp(-9*dt));
      body.rotation.set(.27+.28*sin(b),.47*sin(a*1.7),heading[i],'ZXY');
      body.scale.setScalar(size);body.updateMatrix();flock.setMatrixAt(i,body.matrix);
    });
    flock.instanceMatrix.needsUpdate=true;
  }
  tick(0);
  return {tick,toggle(){
    root.visible=!root.visible;
    return root.visible?'飞蛾与光尘已开启':'飞蛾与光尘已关闭';
  }};
}
