// 青石街。The picture is registered to the original shop, never to the
// moving viewer. Outside its footprint the same pavement continues in 3D.
export function rainWeather({T,scene,config,renderer,camera,art,group,texture}){
  const street=group(scene,0,0,0);
  street.name='雨巷 · 湿青石';
  street.userData.moving=true;
  let seed=0x2ce752,disposed=false;
  const rand=(a,b)=>a+(b-a)*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  let amount=config.weather==='rain'?Math.max(0,Math.min(2,config.weatherIntensity??1)):0;

  // A filtered two-channel random field for variations in the stone grain,
  // broken edges, shallow pools and the small motion between wave fronts.
  const noise=texture(256,(g,n)=>{
    const image=g.createImageData(n,n);
    for(let i=0;i<image.data.length;i+=4){
      image.data[i]=rand(0,256);image.data[i+1]=rand(0,256);image.data[i+3]=255;
    }
    g.putImageData(image,0,0);
  });
  noise.colorSpace=T.NoColorSpace;
  noise.wrapS=noise.wrapT=T.RepeatWrapping;
  const target=new T.WebGLRenderTarget(1,1,{depthBuffer:true,generateMipmaps:false});
  target.texture.name='雨巷 · 水面倒影';
  const mirror=new T.PerspectiveCamera();
  const reflected=new T.Matrix4(),view=new T.Matrix4(),lastView=new T.Matrix4();
  const normal=new T.Vector3(0,1,0),plane=new T.Plane(),clip=new T.Vector4(),corner=new T.Vector4();
  const aim=new T.Vector3(),buffer=new T.Vector2();
  let last=-Infinity,lastArt=-1;
  const uniforms={
    painting:{value:art},grain:{value:noise},surface:{value:target.texture},
    reflected:{value:reflected},clock:{value:0},rain:{value:amount},
    artReady:{value:0},canReflect:{value:0}
  };
  const pavement=new T.Mesh(new T.PlaneGeometry(80,70),new T.ShaderMaterial({
    uniforms,toneMapped:false,
    vertexShader:`
      varying vec3 world;
      void main(){
        vec4 w=modelMatrix*vec4(position,1.);
        world=w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }
    `,
    fragmentShader:`
      uniform sampler2D painting,grain,surface;
      uniform mat4 reflected;
      uniform float clock,rain,artReady,canReflect;
      varying vec3 world;
      vec2 field(vec2 p){return texture2D(grain,p/256.).rg-.5;}
      float hash(vec2 p){
        vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      // Each drop sends out two tapering crests. Calculating the radius on
      // the ground keeps the circles foreshortened from any seat.
      vec3 waves(vec2 p){
        vec2 grid=p*2.04;
        vec2 cell=floor(grid);
        float key=hash(cell);
        vec2 q=fract(grid)-.5-.31*vec2(key-.5,hash(cell+78.3)-.5);
        float age=fract(clock*(.72+key*.65)+hash(cell+32.7));
        float r=length(q);
        float d=r-.34*age;
        float width=.008+min(.025,fwidth(r)*.64);
        float peak=1.-smoothstep(0.,width,abs(d));
        peak+=.52*(1.-smoothstep(0.,width,abs(d+.057)));
        float life=(1.-smoothstep(.33,.96,age))*smoothstep(.0,.1,age);
        life*=smoothstep(.0,.25,rain*.82-key*.61);
        return vec3(q/max(.01,r)*peak,peak)*life;
      }
      void main(){
        vec2 p=world.xz;
        vec3 toEye=normalize(cameraPosition-world);
        float nearWeight=1.-smoothstep(6.,18.,distance(cameraPosition,world));
        float glancing=1.-clamp(toEye.y,0.,1.);
        vec2 clouds=field(p*2.31)+field(p*8.67)*.45;
        vec2 grit=field(p*116.);
        vec2 warped=p+.019*clouds+.005*grit;
        // Hand-set paving stones. Vary each course independently, keeping
        // mortar narrow and anti-aliased at the far end of the lane.
        float row=(warped.y-.29)/.485;
        float pitch=.79+.26*hash(vec2(floor(row),18.));
        float col=warped.x/pitch+hash(vec2(8.,floor(row)));
        vec2 edge=.5-abs(fract(vec2(col,row))-.5);
        float joint=min(edge.x*pitch,edge.y*.485);
        float aa=clamp(length(fwidth(p))*.37,.001,.036);
        float block=smoothstep(.004-aa,.018+aa,joint);
        float lip=smoothstep(.008,.017,joint)*(1.-smoothstep(.017,.031,joint));
        float stone=hash(floor(vec2(col,row)));
        float pool=smoothstep(-.48,.46,clouds.x+.27*(stone-.5)+.16*grit.x);
        vec3 base=mix(vec3(.024,.031,.051),vec3(.065,.085,.126),stone);
        base*=1.+.39*clouds.y+.33*grit.x;
        base*=mix(.31,1.,block)+.22*lip;
        base*=.74+.26*smoothstep(-.14,.62,p.y);
        vec3 ring=waves(p)*nearWeight;
        vec2 flow=field(p*vec2(19.,52.)+clock*vec2(.31,-.95));
        vec2 motion=(flow*.46+grit*.36)*min(1.3,rain)+ring.xy*1.45;
        vec2 scatter=(clouds*.46+grit*.48+motion)*vec2(.009,.025);
        vec4 projected=reflected*vec4(world,1.);
        vec2 uv=.5+.5*projected.xy/max(.001,projected.w);
        vec2 gap=min(uv,1.-uv);
        float valid=canReflect*smoothstep(.0,.045,min(gap.x,gap.y))*step(.01,projected.w);
        vec2 tc=clamp(uv+scatter,.002,.998);
        vec2 blur=vec2(.0011,.0045)*(1.4-.63*pool);
        vec3 light=(2.*texture2D(surface,tc).rgb+texture2D(surface,tc+blur).rgb+
                    texture2D(surface,tc-blur).rgb)*.25;
        float gloss=(.22+.36*pool+.29*glancing*glancing)*(.13+.87*block);
        vec3 wet=mix(base,min(light,vec3(.89)),gloss*valid);
        // The source is sRGB. Three decodes it on sample, as for the other
        // shop surfaces. Only the bottom strip contains ground artwork.
        float depth=5.8-p.y;
        vec2 px=vec2(836.,470.5)+1164.55*vec2(p.x,1.55)/max(.1,depth);
        float inside=min(px.x,1672.-px.x);
        // Leave enough of the strip for the wider vertical FOV in a
        // window. Fold the margins back over themselves during a walk,
        // gradually revealing the physical joints instead of a grey rim.
        float weight=artReady*smoothstep(-320.,-24.,inside)*smoothstep(794.,810.,px.y)
                    *(1.-smoothstep(986.,1220.,px.y))*step(.1,depth);
        vec2 st=vec2(px.x,(px.y-804.)*.754)+motion*vec2(1.8,2.65);
        float margin=max(smoothstep(.0,160.,-inside),smoothstep(965.,1130.,px.y));
        st+=margin*(clouds*vec2(29.,11.)+grit*vec2(5.,3.));
        vec2 source=vec2(1671.5-abs(1671.5-abs(st.x)),940.5-abs(136.-abs(st.y)));
        source=clamp(source,vec2(.5,804.5),vec2(1671.5,940.5));
        vec3 painted=texture2D(painting,vec2(source.x/1672.,1.-source.y/941.)).rgb;
        painted*=1.-margin*(.14+.45*(1.-block));
        vec3 color=mix(wet,mix(painted,light,(.048+.17*pool)*valid),weight);
        color+=ring.z*(.029+.061*pool)*(vec3(.54,.72,1.)+min(color*2.,vec3(1.)));
        float haze=smoothstep(10.,33.,distance(cameraPosition,world));
        gl_FragColor=vec4(mix(color,vec3(.042,.081,.153),haze*.79),1.);
        #include <colorspace_fragment>
      }
    `
  }));
  pavement.rotation.x=-Math.PI/2;
  street.add(pavement);

  // Obliquely clip the mirrored camera at the paving. The street group is
  // hidden as a unit so neither the water nor the rain renders into itself.
  function reflection(t,eye){
    eye.updateWorldMatrix(true,false);
    view.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
    const changed=!view.equals(lastView)||lastArt!==art.version;
    // Moving: at most 14 Hz. Seated: occasional updates for lights and TVs.
    // Wave motion remains independent of the reflection pass.
    if(t>=last&&t-last<(changed?.071:1.12))return;
    renderer.getDrawingBufferSize(buffer);
    if(!buffer.x||!buffer.y)return;
    const scale=Math.min(1,640/buffer.x,400/buffer.y);
    target.setSize(Math.max(1,Math.round(buffer.x*scale)),Math.max(1,Math.round(buffer.y*scale)));
    mirror.position.setFromMatrixPosition(eye.matrixWorld);
    mirror.position.y*=-1;
    eye.getWorldDirection(aim);aim.y*=-1;
    mirror.up.setFromMatrixColumn(eye.matrixWorld,1);mirror.up.y*=-1;
    mirror.lookAt(aim.add(mirror.position));
    mirror.near=eye.near;mirror.far=eye.far;mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(eye.projectionMatrix);
    plane.set(normal,-.002).applyMatrix4(mirror.matrixWorldInverse);
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
    const e=mirror.projectionMatrix.elements;
    // Overscan the reflection so surface ripples at the visible edges can
    // sample outside the main camera's frustum, even as the viewer turns.
    e[0]*=.86;e[5]*=.86;
    corner.set((Math.sign(clip.x)+e[8])/e[0],(Math.sign(clip.y)+e[9])/e[5],-1,(1+e[10])/e[14]);
    const dot=clip.dot(corner);
    if(dot<.0001){uniforms.canReflect.value=0;return;}
    clip.multiplyScalar(2/dot);
    e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w;
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    reflected.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    const old=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
    const shadows=renderer.shadowMap.autoUpdate,shown=street.visible;
    try{
      street.visible=false;
      renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(target);
      if(!renderer.autoClear)renderer.clear();
      renderer.render(scene,mirror);
      lastView.copy(view);last=t;lastArt=art.version;
      uniforms.canReflect.value=1;
    }finally{
      renderer.setRenderTarget(old,face,level);
      renderer.shadowMap.autoUpdate=shadows;street.visible=shown;
    }
  }

  // Street, alley and canopy rain, with a soft gap in front of the TVs.
  const drops=Array.from({length:1870},(_,i)=>i%4===0?[
    rand(-5.4,3.5),rand(0,5.75),rand(-2.7,3.78),rand(3.7,6.1),rand(.014,.029)
  ]:[
    i%5?rand(-5.6,5.6):rand(3.42,7.3),rand(0,5.75),
    i%5?rand(.92,5.1):rand(-7.2,1.22),rand(3.15,5.74),rand(.006,.021)
  ]);
  const lines=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(drops.length*6),3).setUsage(T.DynamicDrawUsage);
  const colors=new T.BufferAttribute(new Float32Array(drops.length*6),3);
  for(let i=0;i<drops.length;i++){
    const a=rand(.36,.94);
    colors.setXYZ(2*i,.61*a,.79*a,a);colors.setXYZ(2*i+1,.01,.017,.034);
  }
  lines.setAttribute('position',pos);lines.setAttribute('color',colors);
  const drizzle=new T.LineSegments(lines,new T.LineBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }));
  drizzle.frustumCulled=false;
  street.add(drizzle);
  function fall(t,eye){
    const sky=T.MathUtils.smoothstep(-eye.matrixWorld.elements[9],.13,.65);
    const count=Math.round(Math.min(drops.length,amount*(1047+sky*520)));
    drizzle.visible=count>0;
    if(!count)return;
    drizzle.material.opacity=.082+.073*amount+.14*sky;
    const breeze=Math.sin(t*1.26)*.025;
    for(let i=0;i<count;i++){
      const [x0,start,z,speed,size]=drops[i];
      const high=i%4===0;
      const y=(start+5.75-t*speed%5.75)%5.75+(high?2.94:0);
      const x=x0+(breeze-.052)*y+.058*Math.sin(.73*t+z);
      const depth=5.8-z;
      const clear=Math.max(Math.abs(x+.1)/depth-.46,Math.abs(y-1.63)/depth-.142);
      const length=size*speed*T.MathUtils.smoothstep(clear,-.006,.095)*
        (high?T.MathUtils.smoothstep(y,2.94,3.7):1);
      pos.setXYZ(i*2,x,y,z);
      pos.setXYZ(i*2+1,x+(breeze-.052)*length,y+length,z);
    }
    pos.needsUpdate=true;lines.setDrawRange(0,count*2);
  }

  const petal=texture(64,g=>{
    const blush=g.createLinearGradient(8,4,56,60);
    blush.addColorStop(0,'#fff2dc');blush.addColorStop(.46,'#f6afa8');blush.addColorStop(1,'#ba5062');
    g.fillStyle=blush;
    g.beginPath();g.moveTo(31,59);g.bezierCurveTo(8,45,1,3,21,5);
    g.quadraticCurveTo(29,6,31,13);g.bezierCurveTo(54,-16,66,30,31,59);g.fill();
    g.strokeStyle='#fff1c177';g.lineWidth=1.6;
    g.beginPath();g.moveTo(30,55);g.quadraticCurveTo(25,32,32,16);g.stroke();
  });
  const petals=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    map:petal,side:T.DoubleSide,transparent:true,depthWrite:false,alphaTest:.09
  }),5);
  petals.instanceMatrix.setUsage(T.DynamicDrawUsage);petals.frustumCulled=false;
  const dummy=new T.Object3D();
  street.add(petals);
  function blossom(t){
    for(let i=0;i<petals.count;i++){
      const age=(t/17+i*.413)%1,f=Math.min(1,age*2.12);
      const z=1.05+(i%3)*.34+.24*Math.sin(f*4+i);
      const x=-2.99+.26*Math.cos(i*4)+f*.94+.12*Math.sin(9*f+i);
      const flutter=1-T.MathUtils.smoothstep(f,.94,1);
      dummy.position.set(x,3.69*(1-f)+.006,z);
      dummy.rotation.set(-Math.PI/2+flutter*(1.18+.72*Math.sin(f*21+i)),flutter*Math.sin(f*28+i),f*16+i);
      const width=(.039+.004*i)*(1-T.MathUtils.smoothstep(age,.84,.997));
      dummy.scale.set(width*.87,width,1);dummy.updateMatrix();
      petals.setMatrixAt(i,dummy.matrix);
    }
    petals.instanceMatrix.needsUpdate=true;
  }
  function cycle(){
    amount=amount===0?.42:amount<.7?1:amount<1.3?1.63:0;
    return amount===0?'雨停了，石板上还留着积水':amount<.7?'细雨':amount<1.3?'绵绵小雨':'急雨';
  }
  function tick(t,eye=camera){
    if(disposed)return;
    uniforms.clock.value=t;uniforms.rain.value=amount;
    uniforms.artReady.value=art.image?.width?1:0;
    reflection(t,eye);fall(t,eye);blossom(t);
  }
  function dispose(){
    if(disposed)return;
    disposed=true;street.removeFromParent();
    for(const o of [pavement,drizzle,petals]){o.geometry.dispose();o.material.dispose();}
    petals.dispose();target.dispose();noise.dispose();petal.dispose();
  }
  return {tick,cycle,dispose,amount:()=>amount,active:()=>amount>0};
}
