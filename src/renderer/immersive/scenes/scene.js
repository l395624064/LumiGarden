import * as T from '../../vendor/three/three.module.min.js';
import {RoundedBoxGeometry} from '../../vendor/three/RoundedBoxGeometry.js';
import {snow} from './snow.js';
import {office} from './office.js';
import {monitor} from './monitor.js';
import {rain} from './rain/rain.js';
import {tubeGeometry,tubeMaterial,fitTube,phosphorZ} from './rain/rain-crt.js';
import {tower} from './tower/tower.js';
import {train} from './train/train.js';
import {cockpit} from './cockpit/cockpit.js';
import {studio} from './studio.js';
import {createOpening} from './scene-intro.js';

import {scenePlay} from './scene-play.js';
export {webScreens};

function kit(scene,screen,compact=false){
  const surfaces=new Map(), shapes=new Map();
  const material=color=>{
    if(color?.isMaterial)return color;
    if(!surfaces.has(color))surfaces.set(color,new T.MeshStandardMaterial({color,roughness:.73}));
    return surfaces.get(color);
  };
  function place(parent,node,x=0,y=0,z=0){
    node.position.set(x,y,z);parent.add(node);return node;
  }
  function mesh(parent,color,key,make,x,y,z){
    if(!shapes.has(key))shapes.set(key,make());
    const m=new T.Mesh(shapes.get(key),material(color));
    m.castShadow=m.receiveShadow=!m.material.transparent&&!m.material.isMeshBasicMaterial;
    return place(parent,m,x,y,z);
  }
  function box(parent,color,w,h,d,x,y,z,r=0){
    return mesh(parent,color,['b',w,h,d,r].join(),()=>r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),x,y,z);
  }
  function cyl(parent,color,rt,rb,h,x,y,z,segments=16){
    return mesh(parent,color,['c',rt,rb,h,segments].join(),()=>new T.CylinderGeometry(rt,rb,h,segments),x,y,z);
  }
  function ball(parent,color,a,b,c,x,y,z){
    const m=mesh(parent,color,'sphere',()=>new T.SphereGeometry(1,14,10),x,y,z);
    m.scale.set(a,b,c);return m;
  }
  const group=(p,x=0,y=0,z=0)=>place(p,new T.Group(),x,y,z);
  const texture=(n,paint)=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=n;
    paint(canvas.getContext('2d'),n);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;return map;
  };
  let grain,flare;
  function wood(color){
    const key='wood'+color;
    if(!grain)grain=texture(256,(ctx,n)=>{
      const img=ctx.createImageData(n,n);
      for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++,i+=4){
        const u=x*Math.PI*2/n, v=y*Math.PI*2/n;
        const g=v*31+2*Math.sin(u+v*3)+.4*Math.sin(u*2-v*4);
        const a=235+9*Math.sin(g)+6*Math.sin(2*g)+6*Math.cos(54*v)+Math.random()*7;
        img.data.set([a,a,a,255],i);
      }
      ctx.putImageData(img,0,0);
    });
    if(!surfaces.has(key))surfaces.set(key,new T.MeshStandardMaterial({color,map:grain,roughness:.56,bumpMap:grain,bumpScale:.004}));
    return surfaces.get(key);
  }
  function glow(p,color,x,y,z,size,opacity=.5){
    if(!flare)flare=texture(128,(ctx,n)=>{
      const g=ctx.createRadialGradient(64,64,0,64,64,64);
      for(const [r,v] of [[0,1],[.18,.54],[.47,.18],[1,0]])g.addColorStop(r,'rgba(255,255,255,'+v+')');
      ctx.fillStyle=g;ctx.fillRect(0,0,n,n);
    });
    const sprite=new T.Sprite(new T.SpriteMaterial({map:flare,color,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity}));
    sprite.scale.set(size,size,1);return place(p,sprite,x,y,z);
  }
  function batch(root){
    root.updateWorldMatrix(true,true);
    const batches=new Map(),inverse=root.matrixWorld.clone().invert();
    function visit(node){
      if(node.userData.moving||!node.visible)return;
      if(node.isMesh&&!node.isInstancedMesh&&!node.children.length&&!Array.isArray(node.material)&&!node.material.transparent){
        const key=[node.geometry.uuid,node.material.uuid,node.castShadow,node.receiveShadow].join();
        if(!batches.has(key))batches.set(key,[]);
        batches.get(key).push(node);
      }else node.children.forEach(visit);
    }
    visit(root);
    if(compact)mergeStatic(T,root,inverse,batches);
    for(const list of batches.values()){
      if(list.length<3)continue;
      const m=list[0], inst=new T.InstancedMesh(m.geometry,m.material,list.length);
      inst.castShadow=m.castShadow;inst.receiveShadow=m.receiveShadow;
      list.forEach((o,i)=>{inst.setMatrixAt(i,new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld));o.removeFromParent();});
      root.add(inst);
    }
  }
  return {T,scene,screen,box,cyl,ball,group,glow,wood,batch,texture};
}

// Within groups explicitly offered for batching, combine the unmatched small
// static pieces by material. Keep animation targets and pickable objects separate.
function mergeStatic(T,root,inverse,groups){
  const draws=new Map();
  for(const group of groups.values()){
    if(group.length>=3)continue;
    for(const o of group){
      const g=o.geometry;
      if(o.userData.blocksScreen||o.renderOrder||o.isSkinnedMesh||o.morphTargetInfluences||
        Object.keys(g.attributes).sort().join()!=='normal,position,uv'||
        g.attributes.position.count>4000||g.drawRange.count!==Infinity||o.matrixWorld.determinant()<=0)continue;
      const key=[o.material.uuid,o.castShadow,o.receiveShadow].join();
      if(!draws.has(key))draws.set(key,[]);
      draws.get(key).push(o);
    }
  }
  const matrix=new T.Matrix4(),normal=new T.Matrix3(),v=new T.Vector3();
  for(const list of draws.values()){
    if(list.length<2)continue;
    let count=0;
    for(const o of list)count+=o.geometry.attributes.position.count;
    const points=new Float32Array(3*count),normals=new Float32Array(3*count),uvs=new Float32Array(2*count),tri=[];
    let offset=0;
    for(const o of list){
      matrix.multiplyMatrices(inverse,o.matrixWorld);normal.getNormalMatrix(matrix);
      const {position,normal:n,uv}=o.geometry.attributes;
      for(let j=0;j<position.count;j++){
        v.fromBufferAttribute(position,j).applyMatrix4(matrix).toArray(points,3*(offset+j));
        v.fromBufferAttribute(n,j).applyNormalMatrix(normal).toArray(normals,3*(offset+j));
        uvs[2*(offset+j)]=uv.getX(j);uvs[2*(offset+j)+1]=uv.getY(j);
      }
      const index=o.geometry.index;
      for(let j=0;j<(index?.count??position.count);j++)tri.push(offset+(index?index.getX(j):j));
      offset+=position.count;o.removeFromParent();
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(points,3));
    g.setAttribute('normal',new T.BufferAttribute(normals,3));
    g.setAttribute('uv',new T.BufferAttribute(uvs,2));
    g.setIndex(tri);
    const m=new T.Mesh(g,list[0].material);
    m.castShadow=list[0].castShadow;m.receiveShadow=list[0].receiveShadow;
    root.add(m);
  }
}

// Each lit display is bound to a single playback index for the scene's lifetime.
// The thin front panel carries the phosphor pattern or the camera readout.
const webWidth=960,webHeight=540;
// The first visit never reads a personal playlist. Render a different hour
// of the same mountain lake on each CRT with a small animated canvas texture.
function previewChannel(index){
  const canvas=document.createElement('canvas');
  canvas.width=320;canvas.height=180;
  const c=canvas.getContext('2d',{alpha:false});
  const palette=[
    ['#272254','#ec71b2','#ffe5b4'],['#081549','#329ba9','#d1fff3'],
    ['#403072','#ff9a70','#fff7ce'],['#14234c','#9794fb','#fffbd3'],
    ['#172961','#32bace','#aeffdd'],['#4f2556','#f66b74','#ffd580']
  ][index%6];
  const sky=c.createLinearGradient(0,0,0,180);
  [0,.58,1].forEach((p,i)=>sky.addColorStop(p,palette[i===1?1:0]));
  let last=-1;
  canvas.paint=now=>{
    const frame=Math.floor(now/90);
    if(frame===last)return false;
    last=frame;
    const t=now/1000+index*16, sun=146+Math.cos(index*4)*44;
    c.fillStyle=sky;c.fillRect(0,0,320,180);
    c.fillStyle=palette[2];
    for(let i=0;i<48;i++)c.fillRect((i*131+index*37)%320,(i*i*53)%82,1.3,1.3);
    c.shadowBlur=25;c.shadowColor=palette[2];c.beginPath();c.arc(sun,64,27,0,Math.PI*2);c.fill();c.shadowBlur=0;
    for(let layer=0;layer<3;layer++){
      c.beginPath();c.moveTo(0,105);
      for(let x=0;x<=320;x+=2){
        const p=x+t*(layer+1)*3;
        c.lineTo(x,78+layer*9-24*Math.abs(x-sun)/150+Math.cos(p/26+layer)*8+Math.sin(p/8)*3+Math.sin(p*.8));
      }
      c.lineTo(320,105);c.fillStyle=['#504779','#263560','#0a2039'][layer];c.fill();
    }
    c.fillStyle=palette[2];
    for(let j=0;j<26;j++){
      const x=sun+Math.cos(j*8+t*2)*(6+j*.7),w=9+(1+Math.sin(j*2+t))*11;
      c.fillRect(x-w*.5,106+j*2.7,w,1.4);
    }
    return true;
  };
  canvas.paint(performance.now());
  return canvas;
}
function displays(videos,config,slots){
  const style=config.model,inset=style==='cockpit'||style==='train'||style==='studio';
  const maps=videos.slice(0,config.screens).map(v=>{
    const tex=v.paint?new T.CanvasTexture(v):new T.VideoTexture(v);
    tex.colorSpace=T.SRGBColorSpace;
    return tex;
  });
  const stamps=[],faces=[];
  function screen(p,index,w,h,x,y,z,preview){
    const g=new T.Group();g.userData.moving=true;g.position.set(x,y,z);p.add(g);
    const source=slots[index]??-1;
    if(style==='rain'||style==='tower'){
      const face=new T.Mesh(tubeGeometry(T,w,h),tubeMaterial(T,w,h,maps[source],config,preview));
      Object.assign(face.userData,{source,tube:true,composited:true});
      faces.push(face);g.add(face);
      return g;
    }
    const surface=new T.PlaneGeometry(w,h,style==='snow'?18:1,style==='snow'?12:1);
    if(style==='snow'){
      const attr=surface.attributes.position;
      for(let i=0;i<attr.count;i++)attr.setZ(i,.012*(1-(attr.getX(i)/w)**2*4)*(1-(attr.getY(i)/h)**2*4));
    }
    const face=new T.Mesh(surface,source<0
      ?new T.MeshStandardMaterial({color:0x08121a,roughness:.29,metalness:.18})
      :new T.MeshBasicMaterial({map:maps[source],toneMapped:false,side:T.FrontSide}));
    face.userData.source=source;
    if(inset&&source>=0){
      // The glass and pilot are rendered in front of isolated guest players.
      // A depth-writing aperture lets only the visible pixels through.
      face.userData.composited=true;
      const portal=face.userData.portal={value:0};
      face.material.onBeforeCompile=shader=>{
        shader.uniforms.portal=portal;
        shader.fragmentShader='uniform float portal;\n'+shader.fragmentShader.replace(
          '#include <opaque_fragment>','#include <opaque_fragment>\n gl_FragColor*=1.-portal;');
      };
    }
    faces.push(face);g.add(face);
    if(inset){
      const back=new T.Mesh(surface,new T.MeshBasicMaterial({color:0x04070a}));
      back.position.z=-.0008;g.add(back);
    }
    if(source<0)return g;
    face.material.color.setScalar(config.screenBrightness);
    if(!config.overlay||inset)return g;
    const c=document.createElement('canvas');c.width=480;c.height=270;
    const context=c.getContext('2d');
    const texture=new T.CanvasTexture(c);
    texture.colorSpace=T.SRGBColorSpace;
    const filter=new T.Mesh(surface,new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}));
    filter.position.z=.001;g.add(filter);
    function paint(now){
      const ctx=context;
      ctx.clearRect(0,0,480,270);
      const shade=ctx.createRadialGradient(240,135,80,240,135,276);
      shade.addColorStop(0,'#090a1500');shade.addColorStop(1,style==='office'?'#130f1c38':'#020712a1');
      ctx.fillStyle=shade;ctx.fillRect(0,0,480,270);
      ctx.fillStyle=style==='monitor'?'#01171652':'#1010212b';
      if(style!=='office'&&style!=='cockpit')for(let row=0;row<270;row+=3)ctx.fillRect(0,row,480,1);
      if(style==='monitor'){
        ctx.fillStyle='#237e7928';ctx.fillRect(0,0,480,270);
        ctx.font='bold 17px monospace';ctx.shadowColor='#020b0f';ctx.shadowBlur=4;
        ctx.fillStyle='#defff1';ctx.fillText('CAM '+String(index+1).padStart(2,'0'),17,28);
        ctx.fillText(now,273,253);
        ctx.fillText('REC',420,28);
        ctx.fillStyle='#ff655c';ctx.beginPath();ctx.arc(408,22,5,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
        ctx.fillStyle='#ebfff504';for(let i=0;i<300;i++)ctx.fillRect(Math.random()*480,Math.random()*270,3,2);
      }else{
        const light=ctx.createLinearGradient(0,0,120,220);
        light.addColorStop(0,'#fffff73a');light.addColorStop(.6,'#e5f4ff09');light.addColorStop(.61,'#0000');
        ctx.fillStyle=light;ctx.fillRect(0,0,480,270);
      }
      texture.needsUpdate=true;
    }
    paint('');
    if(style==='monitor')stamps.push(paint);
    return g;
  }
  let stamp=-1;
  return {screen,faces,tick(){
    // A CRT keeps its physical size. Fit the input inside its phosphor instead.
    for(const face of faces){
      const i=face.userData.source;
      if(i<0)continue;
      const v=videos[i],tex=maps[i];
      if(face.userData.portal)face.userData.portal.value=v.roomSurface?1:0;
      if(v.paint){if(v.paint(performance.now()))tex.needsUpdate=true;continue;}
      const vw=v.roomSurface?webWidth:v.videoWidth,vh=v.roomSurface?webHeight:v.videoHeight;
      // A stream may have delivered its first frame before the new room
      // attached, including when switching scenes while paused.
      if(!v.roomSurface&&v.readyState>=2&&vw&&vh&&tex.version===0)tex.needsUpdate=true;
      const {width,height}=face.geometry.parameters;
      if(face.userData.tube){
        const {mode,fit}=face.material.uniforms;
        mode.value=v.roomSurface?3:v.readyState>=2&&vw&&vh?2:0;
        if(mode.value&&face.userData.aspect!==vw/vh){
          face.userData.aspect=vw/vh;
          fit.value.set(...fitTube(width/height,vw/vh));
        }
        continue;
      }
      if(!vw||!vh)continue;
      const ratio=width*vh/(height*vw);
      if(v.roomSurface||inset){
        face.scale.set(Math.min(1,1/ratio),Math.min(1,ratio),1);
        continue;
      }
      face.scale.set(1,1,1);
      tex.repeat.set(Math.min(1,ratio),Math.min(1,1/ratio));
      tex.offset.set((1-tex.repeat.x)*.5,(1-tex.repeat.y)*.5);
    }
    const now=new Date();
    if(!stamps.length||stamp===now.getSeconds())return;
    stamp=now.getSeconds();
    const label=now.toLocaleDateString('sv-SE')+' '+now.toTimeString().slice(0,8);
    stamps.forEach(paint=>paint(label));
  }};
}

// Keep the site player in its own DOM surface. Project CSS pixels through
// the same world and camera matrices as the mesh, including the perspective
// divide. No pixels from the web player enter the WebGL canvas.
function webScreens(faces,videos,camera){
  const viewport=new T.Matrix4(),matrix=new T.Matrix4(),frustum=new T.Frustum();
  const normal=new T.Vector3(),center=new T.Vector3();
  const bounds=new T.Box3(new T.Vector3(),new T.Vector3(webWidth,webHeight,0));
  const previous=new WeakMap(),visible=[],best=new Map();
  const panels=faces.map(face=>{
    face.updateWorldMatrix(true,false);
    const {width:w,height:h}=face.geometry.parameters;
    const tube=face.userData.tube;
    const [sx,sy]=tube?fitTube(w/h,webWidth/webHeight):[1,1];
    const local=new T.Matrix4().makeScale(w*sx/webWidth,-h*sy/webHeight,1)
      .setPosition(-w*sx/2,h*sy/2,tube?h*phosphorZ:0);
    return {face,local};
  });
  function resize(w,h){
    viewport.set(w/2,0,0,w/2, 0,-h/2,0,h/2, 0,0,1,0, 0,0,0,1);
  }
  function project({face,local},surface){
    matrix.multiplyMatrices(camera.matrixWorldInverse,face.matrixWorld);
    center.setFromMatrixPosition(matrix);
    if(normal.setFromMatrixColumn(matrix,2).dot(center)>=0)return false;
    matrix.multiply(local).premultiply(camera.projectionMatrix);
    const e=matrix.elements;
    // Never send a quad crossing the eye plane to Chromium's compositor.
    if(e[15]+Math.min(0,e[3]*webWidth)+Math.min(0,e[7]*webHeight)<=camera.near||
      !frustum.setFromProjectionMatrix(matrix).intersectsBox(bounds))return false;
    matrix.premultiply(viewport);
    // Use CSS stacking for depth, retaining the projected x, y and w.
    e[2]=e[6]=e[8]=e[9]=e[11]=e[14]=0;e[10]=1;
    const last=previous.get(surface);
    if(!last?.equals(matrix)){
      surface.style.transform='matrix3d('+e.join(',')+')';
      if(last)last.copy(matrix);else previous.set(surface,matrix.clone());
    }
    visible.push({face,surface,depth:-center.z});
    return true;
  }
  // Only one native webview exists per source. Route it to the most
  // face-on receiver in view, and seal its inactive copies before rendering.
  function draw(preferred){
    best.clear();
    for(const {face,surface} of visible){
      if(surface!==videos[face.userData.source]?.roomSurface)surface.style.visibility='hidden';
    }
    visible.length=0;
    for(const panel of panels){
      const {face}=panel,surface=videos[face.userData.source]?.roomSurface;
      if(!surface)continue;
      if(face.userData.tube)face.material.uniforms.mode.value=0;
      if(!best.has(surface))best.set(surface,null);
      matrix.multiplyMatrices(camera.matrixWorldInverse,face.matrixWorld);
      center.setFromMatrixPosition(matrix);
      const score=face===preferred?2:-normal.setFromMatrixColumn(matrix,2).normalize().dot(center.normalize());
      if(score<=0||score<=(best.get(surface)?.score??0))continue;
      if(!frustum.setFromProjectionMatrix(matrix.multiply(panel.local).premultiply(camera.projectionMatrix)).intersectsBox(bounds))continue;
      best.set(surface,{panel,score});
    }
    for(const [surface,winner] of best){
      const active=winner&&project(winner.panel,surface);
      if(active&&winner.panel.face.userData.tube)winner.panel.face.material.uniforms.mode.value=3;
      const visibility=active?'visible':'hidden';
      if(surface.style.visibility!==visibility)surface.style.visibility=visibility;
    }
    visible.sort((a,b)=>b.depth-a.depth);
    visible.forEach(({surface},i)=>{
      if(surface.style.zIndex!==String(i+1))surface.style.zIndex=String(i+1);
    });
  }
  function pick(ray){
    // Composited guests use ordinary depth-tested picking below.
    // Other rooms still project web screens above the entire canvas.
    for(let i=visible.length-1;i>=0;i--){
      const {face}=visible[i];
      if(!face.userData.composited&&ray.intersectObject(face,false).length)return face;
    }
  }
  return {resize,draw,pick};
}

// The snow shop has its own snow system. The other effects share one dynamic
// buffer, depth-tested against the street or the open front of the miniature.
function precipitation(scene,{model,weather,weatherIntensity,studio}){
  if(model==='cockpit'||model==='train'||model==='tower'||model==='rain'&&weather==='rain')return;
  if(!weatherIntensity||weather==='none'||(model==='snow'&&weather==='snow'))return;
  const rain=weather==='rain',count=Math.ceil((rain?900:640)*weatherIntensity);
  const [front,back]=studio?[4.5,-4.5]:model==='snow'?[5.9,.5]:model==='office'?[3.42,2.1]:[2.4,1.35];
  const starts=Array.from({length:count},()=>({
    x:Math.random()*9-4.5,y:Math.random()*4.8,z:back+Math.random()*(front-back),
    speed:(.75+Math.random()*.5)*(rain?4.8:.34)
  }));
  const geometry=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(count*(rain?6:3)),3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',pos);
  let particles;
  if(rain){
    const colors=new T.BufferAttribute(new Float32Array(count*6),3);
    for(let i=0;i<count;i++){
      colors.setXYZ(i*2,.58,.8,1);colors.setXYZ(i*2+1,.025,.035,.05);
    }
    geometry.setAttribute('color',colors);
    particles=new T.LineSegments(geometry,new T.LineBasicMaterial({
      transparent:true,opacity:.3,vertexColors:true,depthWrite:false,blending:T.AdditiveBlending
    }));
  }else{
    const sprite=document.createElement('canvas');sprite.width=sprite.height=32;
    const ctx=sprite.getContext('2d'),gradient=ctx.createRadialGradient(16,16,1,16,16,16);
    gradient.addColorStop(0,'white');gradient.addColorStop(.46,'#f4faffee');gradient.addColorStop(1,'#e7f9ff00');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,32,32);
    particles=new T.Points(geometry,new T.PointsMaterial({map:new T.CanvasTexture(sprite),
      transparent:true,opacity:.78,size:.013,depthWrite:false}));
  }
  particles.frustumCulled=false;
  if(studio)particles.position.fromArray(studio.eye).y-=2.4;
  scene.add(particles);
  function tick(t){
    for(let i=0;i<count;i++){
      const a=starts[i],y=(a.y+4.8-(t*a.speed)%4.8)%4.8;
      const x=a.x+Math.sin(t*.8+a.z+i)*.105+(2.4-y)*(rain?.13:.18);
      if(rain){
        pos.setXYZ(i*2,x,y,a.z);pos.setXYZ(i*2+1,x-.012,y+.092,a.z);
      }else pos.setXYZ(i,x,y,a.z);
    }
    pos.needsUpdate=true;
  }
  tick(0);return tick;
}

// One failure per active renderer. Disposal aborts this listener before
// deliberately freeing the WebGL context during a scene switch.
function roomRenderGuard(canvas,signal,renderFailed){
  let failed=false;
  function fail(){
    if(failed||signal.aborted)return;
    failed=true;
    renderFailed();
  }
  canvas.addEventListener('webglcontextlost',fail,{signal});
  return callback=>value=>{
    if(failed||signal.aborted)return;
    try{callback(value);}catch{fail();}
  };
}

export function createScene(host,config,videos,onFocus,element,context,options){
  const control=new AbortController();
  const renderer=new T.WebGLRenderer({canvas:element,context,antialias:true,powerPreference:'high-performance'});
  try{
    return createView(host,config,videos,onFocus,renderer,control,options);
  }catch(error){
    control.abort();
    renderer.dispose();
    if(!context.isContextLost())renderer.forceContextLoss();
    element.remove();
    throw error;
  }
}
function createView(host,config,videos,onFocus,renderer,control,{tell,hint,shop,horizon,ambience,windows,renderFailed,intro=false,preview=false}){
  if(preview&&!['rain','tower'].includes(config.model)&&!videos.length)videos=Array.from({length:config.screens},(_,i)=>previewChannel(i));
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const canvas=renderer.domElement;host.append(canvas);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(config.fov,1,.035,config.model==='train'?350:config.model==='cockpit'?200:100);
  const slots=roomScreenSlots(config,videos);
  canvas.dataset.screenSlots=slots.join(',');
  const displays3D=displays(videos,config,slots);
  const actions=[],targets=new Map();
  function action(object,label,fn){
    if(object)object.userData.moving=true;
    const entry={label,run(){
      skipIntro();
      const result=fn();
      tell(result?.message||result||label);
    }};
    if(object)targets.set(object,entry);
    if(!actions.some(a=>a.label===label))actions.push(entry);
  }
  // Imported studio meshes keep their topology and are animated and tagged after batching.
  const tools=kit(scene,displays3D.screen,['rain','tower','train','cockpit'].includes(config.model));
  const model={rain,cockpit,train,tower,snow,office,monitor,studio}[config.model]({...tools,config,action,renderer,camera,shop,horizon,ambience,windows,preview,slots,tell,
    snowfall:config.weather==='snow'?config.weatherIntensity:0});
  const web=webScreens(displays3D.faces,videos,camera);
  const tint=new T.Color(config.light).multiplyScalar(config.brightness);
  scene.traverse(object=>{
    if(!object.isLight)return;
    object.color.multiply(tint);object.groundColor?.multiply(tint);
  });
  if(scene.background?.isColor)scene.background.multiply(tint);
  scene.fog?.color.multiply(tint);
  const weatherTick=precipitation(scene,config);
  const [xMin,xMax,zMin,zMax]=model.walk||[-2,2,1,4];
  // Walking rooms use the eye of the avatar. The TV installation instead
  // provides a circular viewing path with the tower as its point of interest.
  const walker=new T.Group();walker.add(camera);scene.add(walker);
  const seat=model.seat,orbit=model.orbit;
  let radius;
  function circle(angle,delta=0){
    yaw=angle;dynamic();
    radius=T.MathUtils.clamp(radius+delta,orbit.min,orbit.max);
    walker.position.set(radius*Math.sin(yaw),0,radius*Math.cos(yaw));
    walker.rotation.y=yaw;
  }
  const keys=new Set(),velocity=new T.Vector3(),dir=new T.Vector3(),up=new T.Vector3(0,1,0);
  const previous=new T.Vector3();
  const ray=new T.Raycaster();
  const guard=roomRenderGuard(canvas,control.signal,renderFailed);
  const listen=(el,k,f)=>el.addEventListener(k,f,{signal:control.signal});
  let locked=true,moving=false,overview=false,drag=null,yaw=0,pitch=0,step=0,last=0,raf,elapsed=0;
  let stepped=performance.now();
  let opening,sequence,destroyed=false,ride=null,activity,until=0,light=false,lastHover=0;
  function dynamic(){until=performance.now()+340;}
  function move(x,y,z,a,b,snap=false){
    clear();unfocus();
    const dest=[x,y,z,a,b];
    const start=[walker.position.x,camera.position.y,walker.position.z,yaw,pitch];
    ride={start,dest,at:performance.now()};
    if(snap||matchMedia('(prefers-reduced-motion: reduce)').matches)changeSeat(1);
  }
  function changeSeat(progress){
    const {start,dest}=ride;
    const t=T.MathUtils.smoothstep(progress,0,1);
    const [x,y,z,a,b]=dest.map((value,i)=>t===1?value:start[i]+(value-start[i])*t);
    walker.position.set(x,0,z);camera.position.y=y;
    walker.rotation.y=yaw=a;camera.rotation.x=pitch=b;
    if(t===1)ride=null;
  }
  const clear=()=>{activity?.active()?.clearKeys?.();keys.clear();velocity.set(0,0,0);drag=null;stepped=performance.now();};
  // Use an optical zoom on the picked mesh, not a second video or a moving
  // avatar. Off-axis projection keeps the framing of sloped side monitors,
  // the fixed cockpit seat and the projected guest webviews in agreement.
  const lens=roomLens(host,face=>{
    camera.clearViewOffset();
    camera.updateWorldMatrix(true,false);
    face.updateWorldMatrix(true,false);
    const view=new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,face.matrixWorld);
    const {width:w,height:h}=face.geometry.parameters;
    const box=new T.Box3();
    for(const u of [-.5,.5])for(const v of [-.5,.5]){
      const point=new T.Vector3(u*w,v*h,face.userData.tube?h*phosphorZ:0).applyMatrix4(view);
      point.z=Math.min(-camera.near,point.z);
      box.expandByPoint(point.applyMatrix4(camera.projectionMatrix));
    }
    const {min,max}=box;
    return {x:.5+(min.x+max.x)/4,y:.5-(min.y+max.y)/4,w:(max.x-min.x)/2,h:(max.y-min.y)/2};
  },({x,y,scale})=>{
    const a=camera.aspect;
    if(!x&&!y&&scale===1)camera.clearViewOffset();
    else camera.setViewOffset(a,1,-x*a/scale,-y/scale,a/scale,1/scale);
  },onFocus);
  function unfocus(){lens.choose(null);}
  activity=scenePlay({...tools,config,action,host,canvas,camera,move,
    prepare(){unfocus();clear();unhover();}
  });
  function leaveActivity(){return !!activity?.leave();}
  function lock(value){
    locked=value;clear();canvas.classList.toggle('can-look',!locked);
    canvas.dataset.look=String(!locked);
  }
  function walk(value){
    moving=!seat&&value;
    if(moving&&overview)position('front');
    if(moving&&orbit)circle(Math.atan2(walker.position.x,walker.position.z));
    clear();
    canvas.dataset.locked=String(!moving);
  }
  function position(preset){
    overview=preset==='overview';
    const [start,y,z]=overview?model.farEye:model.eye;
    const direction=preset==='left'?-1:preset==='right'?1:0;
    if(orbit){
      radius=z;circle(direction*.795);camera.position.set(0,y,0);
      camera.rotation.x=pitch=Math.atan2(model.target[1]-y,radius);
      return;
    }
    const x=seat||overview?start:T.MathUtils.clamp(start+direction*(xMax-xMin)*.19,xMin,xMax);
    walker.position.set(x,0,z);camera.position.set(0,y,0);
    const [a,b,c]=overview?model.farTarget:model.target;
    yaw=Math.atan2(x-a,z-c);pitch=seat?.pitch===0?0:Math.atan2(b-y,Math.hypot(a-x,c-z));
    if(seat)yaw-=direction*.24;
    walker.rotation.y=yaw;camera.rotation.x=pitch;
  }
  function turn(dx,dy){
    dynamic();
    if(orbit&&moving){circle(yaw+dx);dx=0;}
    yaw=seat?T.MathUtils.clamp(yaw+dx,-seat.yaw,seat.yaw):yaw+dx;
    const limit=orbit? .57 : (seat?.pitch??1.17);
    pitch=limit===0?0:T.MathUtils.clamp(pitch+dy,-limit,orbit?0:limit);
    walker.rotation.y=yaw;camera.rotation.x=pitch;
  }
  function reset(){skipIntro();unfocus();activity?.reset();ride=null;walk(false);position(config.camera);}
  function frameIntro(progress){
    const [x,y,z,a,b]=opening.sample(progress);
    if(!seat){walker.position.set(x,0,z);camera.position.set(0,y,0);}
    walker.rotation.y=yaw=a;camera.rotation.x=pitch=seat?.pitch===0?0:orbit?Math.min(0,b):b;
  }
  function prepareIntro(){
    reset();
    const home=[walker.position.x,camera.position.y,walker.position.z,yaw,pitch];
    opening??=createOpening(tools,config,model,displays3D.faces,home);
    sequence={start:null};
    canvas.dataset.intro=config.model;
    frameIntro(0);
  }
  function playIntro(){
    if(destroyed)return Promise.resolve();
    if(!sequence)prepareIntro();
    if(!sequence.promise){
      sequence.promise=new Promise(resolve=>{sequence.resolve=resolve;});
      model.beginIntro?.();
    }
    return sequence.promise;
  }
  function skipIntro(){
    if(!sequence)return;
    const {resolve}=sequence;
    sequence=null;
    opening.finish();
    delete canvas.dataset.intro;
    position(config.camera);
    resolve?.();
  }
  let width=0,height=0;
  function resolution(){
    // Reduce the scene buffer during camera motion, not the WebView surfaces.
    // Only change the drawing buffer when its target size actually changes.
    const full=Math.min(devicePixelRatio,1.65,Math.sqrt(2200000/width/height));
    const ratio=light?Math.min(full,Math.sqrt(1080000/width/height)):full;
    if(canvas.width!==Math.floor(width*ratio)||canvas.height!==Math.floor(height*ratio))
      renderer.setDrawingBufferSize(width,height,ratio);
  }
  function resize(){
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    web.resize(w,h);
    width=w;height=h;resolution();camera.aspect=w/h;
    camera.fov=2*Math.atan(Math.tan(config.fov*Math.PI/360)*Math.max(1,(model.aspect||1.65)/camera.aspect))*180/Math.PI;
    camera.updateProjectionMatrix();
    if(lens.busy())lens.resize();
  }
  resize();reset();
  if(intro)prepareIntro();
  const clickable=[...targets.keys(),...displays3D.faces];
  scene.traverse(object=>{if(object.userData.blocksScreen)clickable.push(object);});
  function screenTarget(face){
    return {label:face===lens.selected()?'返回场景':'专注观看',run(){
      clear();unhover();
      lens.choose(face,face.userData.source);
    }};
  }
  function pick(e){
    camera.updateWorldMatrix(true,false);
    const b=canvas.getBoundingClientRect();
    ray.setFromCamera({x:2*(e.clientX-b.x)/b.width-1,y:1-2*(e.clientY-b.y)/b.height},camera);
    const screen=web.pick(ray);
    if(screen)return screenTarget(screen);
    for(const hit of ray.intersectObjects(clickable,true)){
      let object=hit.object;
      if(!object.userData.composited&&videos[object.userData.source]?.roomSurface)continue;
      if(object.userData.source>=0)return screenTarget(object);
      if(object.userData.blocksScreen||object.userData.source===-1)return;
      while(object&&!targets.has(object))object=object.parent;
      if(object)return targets.get(object);
    }
  }
  function unhover(){hint('');canvas.style.cursor='';}
  listen(canvas,'pointerleave',unhover);
  listen(canvas,'pointerdown',e=>{
    if(e.button!==0||sequence||locked||ride)return;
    const mode=activity?.active();
    if(mode?.aim){mode.trigger(e);return;}
    unhover();
    drag={x:e.clientX,y:e.clientY,id:e.pointerId,moved:false};canvas.setPointerCapture(e.pointerId);
  });
  listen(canvas,'pointermove',e=>{
    if(sequence||locked||ride)return;
    const mode=activity?.active();
    if(mode?.aim){mode.aim(e);return;}
    if(!drag){
      const now=performance.now();
      if(e.isTrusted&&now-lastHover<32)return;
      lastHover=now;
      const target=pick(e);
      hint(target?.label,e.clientX,e.clientY);
      canvas.style.cursor=target?'pointer':lens.busy()?'default':'grab';
    }
    if(!drag||e.pointerId!==drag.id)return;
    const x=e.clientX-drag.x,y=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(x,y)<4)return;
    drag.moved=true;
    if(lens.busy())return;
    advance();
    turn(-x*.004,-y*.004);
    drag.x=e.clientX;drag.y=e.clientY;
  });
  listen(canvas,'pointerup',e=>{
    if(drag&&e.pointerId===drag.id&&!drag.moved){
      if(!lens.busy()&&activity?.active()?.trigger?.(e)){drag=null;return;}
      const target=pick(e);
      if(target)target.run();else unfocus();
    }
    drag=null;
  });
  listen(canvas,'lostpointercapture',()=>{drag=null;});
  listen(window,'keydown',e=>{
    if(locked||sequence||lens.busy()||e.ctrlKey||e.metaKey||e.target instanceof HTMLSelectElement||e.target instanceof HTMLInputElement)return;
    if(ride)return;
    const mode=activity?.active();
    if(mode?.key?.(e.code,true)||(e.code==='Space'&&mode?.trigger?.())){
      e.preventDefault();return;
    }
    const rotate=e.code==='ArrowLeft'||e.code==='ArrowRight'||seat?.pitch!==0&&(e.code==='ArrowUp'||e.code==='ArrowDown');
    if(rotate||moving&&['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight'].includes(e.code)){
      advance();keys.add(e.code);e.preventDefault();
    }
  });
  listen(window,'keyup',e=>{activity?.active()?.key?.(e.code,false);if(keys.has(e.code)){advance();keys.delete(e.code);}});
  listen(window,'blur',clear);
  if(orbit)listen(canvas,'wheel',e=>{
    if(locked||!moving||sequence||lens.busy()||e.ctrlKey)return;
    e.preventDefault();
    circle(yaw,T.MathUtils.clamp(e.deltaY*(e.deltaMode? .045:.0024),-.5,.5));
  });
  // Consume elapsed input at each change, so a short tap also works between
  // frames on slower GPUs. Substeps preserve the walker's easing and bounds.
  function advance(){
    const now=performance.now();
    let time=Math.min(.65,(now-stepped)*.001);stepped=now;
    if(locked||sequence||lens.busy())return;
    if(moving&&orbit){
      if(!keys.size)return;
      const t=time*(keys.has('ShiftLeft')||keys.has('ShiftRight')?2:1);
      const right=keys.has('KeyD')||keys.has('ArrowRight'),left=keys.has('KeyA')||keys.has('ArrowLeft');
      circle(yaw+(right-left)*t*.82,(keys.has('KeyS')-keys.has('KeyW'))*t*1.39);
      if(keys.has('ArrowUp')||keys.has('ArrowDown'))turn(0,(keys.has('ArrowUp')-keys.has('ArrowDown'))*t*.64);
      return;
    }
    if(keys.size)turn(time*1.32*(keys.has('ArrowLeft')-keys.has('ArrowRight')),
      time*.94*(keys.has('ArrowUp')-keys.has('ArrowDown')));
    if(!moving)return;
    if(keys.size||velocity.lengthSq()>.003)dynamic();
    while(time>0){
      const dt=Math.min(.025,time);time-=dt;
      dir.set(Number(keys.has('KeyD'))-Number(keys.has('KeyA')),0,Number(keys.has('KeyS'))-Number(keys.has('KeyW')));
      dir.normalize().multiplyScalar(keys.has('ShiftLeft')||keys.has('ShiftRight')?2.35:1.1).applyAxisAngle(up,yaw);
      velocity.lerp(dir,1-Math.exp(-13*dt));
      const pos=walker.position;
      previous.copy(pos);
      pos.addScaledVector(velocity,dt);
      pos.x=T.MathUtils.clamp(pos.x,xMin,xMax);pos.z=T.MathUtils.clamp(pos.z,zMin,zMax);
      model.constrain?.(pos,previous);
      step+=velocity.length()*dt*8;
      camera.position.y=model.eye[1]+Math.sin(step)*.009*Math.min(1,velocity.length());
      walker.rotation.y=yaw;camera.rotation.x=pitch;
    }
  }
  const ro=new ResizeObserver(guard(resize));ro.observe(host);
  const draw=guard(now=>{
    raf=requestAnimationFrame(draw);
    const fast=!!(ride||sequence||keys.size||activity?.active()?.aim||now<until);
    // A 20ms frame gate discards every other frame on a 60Hz display.
    if(document.hidden||now-last<(fast?14:20))return;
    if(width&&height&&light!==fast){light=fast;resolution();}
    const dt=Math.min(.075,(now-(last||now))*.001);last=now;elapsed+=dt;
    lens.draw(now);
    advance();
    if(ride)changeSeat((now-ride.at)/680);
    if(sequence?.promise){
      sequence.start??=now;
      const progress=(now-sequence.start)/opening.duration;
      if(progress>=1)skipIntro();else frameIntro(progress);
    }
    model.tick?.(elapsed,camera);weatherTick?.(elapsed);displays3D.tick();
    if(!sequence){
      camera.updateWorldMatrix(true,false);
      if(!locked&&!lens.busy())activity?.active()?.tick?.(dt);
      web.draw(lens.selected());
    }
    renderer.render(scene,camera);
  });
  raf=requestAnimationFrame(draw);
  function thumbnail(){
    const still=new T.PerspectiveCamera(config.fov,16/9,.05,100);
    const full=!!seat||preview&&['rain','tower'].includes(config.model);
    if(full){
      still.far=camera.far;
      still.aspect=model.aspect;still.updateProjectionMatrix();
      still.position.set(...model.eye);still.lookAt(...model.target);
    }else{
      still.position.set(...model.farEye);still.lookAt(...model.farTarget);
    }
    renderer.setPixelRatio(1);
    if(full)renderer.setSize(1672,941,false);
    else renderer.setSize(800,450,false);
    try{
      model.snapshot?.(true);
      renderer.render(scene,still);
      return canvas.toDataURL('image/jpeg',.94);
    }finally{model.snapshot?.(false);resize();}
  }
  // Calibrated models share one atlas across their materials and shader
  // uniforms. Swap just its pixels so a live update cannot reset the camera,
  // screen assignments, playback, or WebView guests.
  function replaceArtwork(image){
    if(!model.art||destroyed)return;
    const old=model.art.image;
    if(old.width!==image.width||old.height!==image.height)model.art.dispose();
    model.art.image=image;
    model.art.needsUpdate=true;
  }
  return {lock,walk,reset,unfocus,leaveActivity,replaceArtwork,thumbnail,actions,playIntro,skipIntro,pause:model.pause,pose:()=>[...walker.position.toArray(),yaw,pitch],destroy(){
    destroyed=true;control.abort();cancelAnimationFrame(raf);ro.disconnect();
    skipIntro();lens.destroy();activity?.dispose();
    model.dispose?.();
    const materials=new Set(),textures=new Set(),geometries=new Set();
    scene.traverse(m=>{
      if(m.geometry)geometries.add(m.geometry);
      for(const item of [m.material].flat())if(item)materials.add(item);
      if(m.isInstancedMesh)m.dispose();
      m.shadow?.dispose();
    });
    for(const mat of materials){
      for(const prop of Object.values(mat))if(prop?.isTexture)textures.add(prop);
      for(const uniform of Object.values(mat.uniforms||{})){
        if(uniform?.value?.isTexture)textures.add(uniform.value);
      }
      mat.dispose();
    }
    geometries.forEach(g=>g.dispose());textures.forEach(t=>t.dispose());
    const lost=renderer.getContext().isContextLost();
    renderer.dispose();if(!lost)renderer.forceContextLoss();canvas.remove();
  }};
}
