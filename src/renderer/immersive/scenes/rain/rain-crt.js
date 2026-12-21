// Coordinates are relative to the cabinet front, in units of the glass height.
// One continuous aperture profile drives the casting, gasket and curved tube.
const divisions=32;
export const phosphorZ=-.043;

function squircle(x,y){
  const scale=Math.max(Math.abs(x),Math.abs(y))/(x**8+y**8)**.125||1;
  return [x*scale,y*scale];
}
function depth(x,y){return -.012-.038*(x*x+y*y);}

export function tubeGeometry(T,w,h){
  const geometry=new T.PlaneGeometry(w,h,divisions,divisions);
  const {position,uv}=geometry.attributes;
  for(let i=0;i<position.count;i++){
    const [x,y]=squircle(uv.getX(i)*2-1,uv.getY(i)*2-1);
    position.setXYZ(i,x*w*.5,y*h*.5,h*depth(x,y));
    uv.setXY(i,.5+.5*x,.5+.5*y);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// A pierced fascia rather than an image of the complete TV behind a video.
// The rolled metal lip, dark well and soft seal descend inside the case.
// The last two rings physically overlap the glass edge, hiding its cut line.
export function cabinet({T,shop,at,trim,iron,oak,slab},index,{shell,glass,z}){
  const [l,t,r,b]=shell,[a,c,d,e]=glass;
  const lo=at(a,c,z),hi=at(d,e,z);
  const w=hi.x-lo.x,h=lo.y-hi.y,x=(lo.x+hi.x)*.5,y=(lo.y+hi.y)*.5;
  const body=index===4?oak:iron;
  const back=.112*h;
  slab(shell,z-back,.63-back,body,.026);
  const positions=[],colors=[],uv=[],indices=[];
  const loop=divisions*4;
  const lip=index===1||index===2?0xe6bb83:0xc1905c;
  const palette=[0xffffff,0xffffff,0x593c2c,lip,0x765548,0x322729,0x151315,0x453b33,0x181619,0x080809]
    .map(c=>new T.Color(c));
  for(let j=0;j<loop;j++){
    const s=2*(j%divisions)/divisions-1;
    const [u,v]=[[1,s],[-s,1],[-1,-s],[s,-1]][Math.floor(j/divisions)];
    const [nx,ny]=squircle(u,v);
    const sx=l+(1+u)*(r-l)/2,sy=t+(1-v)*(b-t)/2;
    const point=at(sx,sy,z);
    const wall=h*depth(nx,ny);
    const row=(px,py,pz,i,tx,ty)=>{
      positions.push(px,py,pz);
      uv.push(tx/1672,1-ty/941);
      const light=i<2?1:Math.max(.24,.83+(i===3||i===7?ny:-ny)*.54-.14*nx);
      const color=palette[i];
      colors.push(light*color.r,light*color.g,light*color.b);
    };
    row(point.x,point.y,z,0,sx,sy);
    // Sample outside the original painted screen, even at the rounded corners.
    const edge=(i,pad,dz)=>row(x+nx*(w*.5+pad*h),y+ny*(.5+pad)*h,z+dz,i,
      (a+d)*.5+nx*((d-a)*.5+.05*(e-c)),(c+e)*.5-ny*.55*(e-c));
    edge(1,.044,0);
    edge(2,.044,0);
    edge(3,.037,.007*h);
    edge(4,.031,.004*h);
    edge(5,.012,-.017*h);
    edge(6,.002,wall+.018*h);
    edge(7,-.006,wall+.014*h);
    edge(8,-.015,wall+.009*h);
    edge(9,-.015,wall-.007*h);
  }
  const rows=palette.length;
  function strip(i){
    for(let j=0;j<loop;j++){
      const m=j*rows+i,n=((j+1)%loop)*rows+i;
      indices.push(m,n,n+1,m,n+1,m+1);
    }
  }
  strip(0);
  const split=indices.length;
  for(let i=2;i<rows-1;i++)strip(i);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.addGroup(0,split,0);g.addGroup(split,indices.length-split,1);
  const seal=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const bezel=new T.Mesh(g,[trim,seal]);
  bezel.userData.blocksScreen=true;
  shop.add(bezel);
  // Close all four returns to the back box without any slab across the bore.
  const A=at(l,t,z),B=at(r,b,z);
  const C=at(l,t,z-back-.03),D=at(r,b,z-back-.03);
  const outer=[A,[B.x,A.y,z],B,[A.x,B.y,z],C,[D.x,C.y,C.z],D,[C.x,D.y,C.z]];
  const side=new T.BufferGeometry();
  side.setAttribute('position',new T.Float32BufferAttribute(outer.flatMap(p=>p.isVector3?p.toArray():p),3));
  side.setIndex([0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]);
  side.computeVertexNormals();
  const casing=new T.Mesh(side,body);
  casing.userData.blocksScreen=true;
  shop.add(casing);
  return {x,y,z,w,h};
}

export function fitTube(aspect,sourceAspect){
  const ratio=aspect/sourceAspect;
  return [Math.min(1,1/ratio),Math.min(1,ratio)];
}

// Use a single depth-writing surface: no coplanar black backing or separate
// scan-line film. Web guests remain isolated below the WebGL canvas. Only
// the light transmitted through a visible part of the tube reveals the guest.
export function tubeMaterial(T,w,h,map,config,preview){
  const [a,b,c,d]=preview?.glass||[0,0,0,0];
  const uniforms={
    image:{value:preview?.art||map||null},
    mode:{value:preview?1:0}, // off, painted shop preview, video, web
    atlas:{value:new T.Vector4((a+5)/1672,1-(d-5)/941,(c-a-10)/1672,(d-b-10)/941)},
    extent:{value:new T.Vector2(w,h)},fit:{value:new T.Vector2(1,1)},
    focalPlane:{value:phosphorZ*h},gain:{value:config.screenBrightness},
    finish:{value:config.overlay?1:0}
  };
  return new T.ShaderMaterial({
    uniforms,blending:T.NoBlending,
    vertexShader:`
      varying vec3 eye,localPoint;
      varying vec2 tube;
      void main(){
        // A rotated CRT needs the viewer in its own coordinate system.
        eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-position;
        localPoint=position;
        tube=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      uniform sampler2D image;
      uniform int mode;
      uniform vec2 extent,fit;
      uniform vec4 atlas;
      uniform float gain,finish,focalPlane;
      varying vec3 eye,localPoint;
      varying vec2 tube;
      void main(){
        vec2 p=tube;
        vec2 v=abs(p);
        float edge=pow(pow(v.x,8.)+pow(v.y,8.),.125);
        // A thin contact shadow under the seal and a wider, softer falloff.
        float shade=(1.-.43*smoothstep(.84,.985,edge))*(1.-.52*smoothstep(.935,.983,edge));
        vec3 view=normalize(eye);
        vec3 n=normalize(vec3(.152*p*extent.y/extent,1.));
        vec3 ray=reflect(-view,n);
        float grazing=1.-clamp(dot(n,view),0.,1.);
        vec2 pixel=p;
        if(mode==3){
          // Intersect the sightline with the real, flat DOM plane behind the
          // crowned glass. Its CSS transform uses this exact same depth.
          pixel=2.*(localPoint.xy+eye.xy*((focalPlane-localPoint.z)/max(.001,eye.z)))/extent;
        }else{
          pixel*=.984+.016*dot(p,p);
        }
        vec2 q=pixel/fit;
        vec2 feather=max(fwidth(q)*.72,vec2(.004));
        vec2 visible=1.-smoothstep(1.-feather,1.+feather,abs(q));
        float windowLight=visible.x*visible.y;
        vec3 base=vec3(.004,.007,.011);
        float transmittance=0.;
        if(mode==1){
          base=texture2D(image,atlas.xy+atlas.zw*(.5+.5*p)).rgb;
        }else if(mode==2){
          // Like Three's DECODE_VIDEO_TEXTURE path, decode video only once.
          vec3 rgb=sRGBTransferEOTF(texture2D(image,clamp(.5+.5*q,0.,1.))).rgb;
          if(windowLight<1.){
            // Faint phosphor spill into letterbox bars, without stretching the frame.
            vec2 end=clamp(.49*q+.5,.045,.955);
            vec2 axis=abs(q.x)>1.?vec2(.0,.09):vec2(.09,.0);
            vec3 bleed=texture2D(image,end+axis).rgb+texture2D(image,end-axis).rgb;
            base+=.014*bleed*bleed*exp(-6.*(max(abs(q.x),abs(q.y))-1.));
          }
          base=mix(base,rgb*gain,windowLight);
        }else if(mode==3){
          transmittance=windowLight*sqrt(shade)*(.987-.16*grazing);
          base*=1.-windowLight;
        }
        // Broad cool sky and small warm lantern glints. The highlight moves
        // over the tube during a walk and is deliberately weak on axis.
        vec2 r=ray.xy;
        float sky=smoothstep(.095,.33,r.y+.08*r.x)*(.25+.75*smoothstep(.25,.98,edge));
        float streak=exp(-pow(abs(r.y+.052*r.x-.284)*49.,2.)) * exp(-6.*r.x*r.x);
        float rim=smoothstep(.78,.974,edge)*(.26+.74*abs(p.x));
        vec2 glint=(vec2(abs(r.x),r.y)-vec2(.228,.238))*vec2(29.,14.);
        float lamp=exp(-dot(glint,glint));
        float glintLine=exp(-pow(abs(edge-.929)*80.,2.))*smoothstep(.48,.92,p.y-.5*p.x);
        vec3 shine=vec3(.34,.61,.91)*(.032*sky+.047*streak+.015*rim+.046*grazing*grazing)
                  +vec3(1.,.69,.4)*(lamp*.103+.073*glintLine);
        float scan=1.-finish*.034*(.5+.5*cos(p.y*376.99))*(1.-smoothstep(.004,.012,fwidth(p.y)));
        gl_FragColor=vec4((base*scan+shine*(.48+.52*finish))*shade,1.);
        #include <colorspace_fragment>
        // The compositor expects premultiplied sRGB. Leave the guest's centre
        // clear, preserving the same lip and reflected light at oblique angles.
        gl_FragColor.a=1.-transmittance;
        gl_FragColor.rgb=min(gl_FragColor.rgb,vec3(gl_FragColor.a));
      }
    `
  });
}
