// The calibration frame is the eye of the seated pilot, facing -Z.
// Keep texture coordinates fixed in object space even when a switch moves.
const WIDTH=1672,HEIGHT=941;
export const focal=HEIGHT*.5/Math.tan(31*Math.PI/180);

export function cockpitKit(tools,{lens=focal,height=2,originZ=0}={}){
  const {T,shop,renderer}=tools;
  const art=new T.Texture(shop);
  art.colorSpace=T.SRGBColorSpace;
  art.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  art.needsUpdate=true;
  function at(u,v,d){
    return new T.Vector3((u-WIDTH*.5)*d/lens,height+(HEIGHT*.5-v)*d/lens,originZ-d);
  }
  const skin=new T.MeshBasicMaterial({map:art,side:T.DoubleSide,fog:false});
  // Homogeneous interpolation keeps a calibrated highlight straight over
  // angled panels. Plain UV interpolation would bend at triangle boundaries.
  skin.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float atlasDepth; varying vec3 atlasUV;\n'+
      shader.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\n atlasUV=vec3(vMapUv,1.)*max(.0001,atlasDepth);');
    shader.fragmentShader='varying vec3 atlasUV;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>','diffuseColor*=texture2DProj(map,atlasUV);');
  };
  skin.color.set(tools.config.light).multiplyScalar(tools.config.brightness);
  const edge=new T.MeshStandardMaterial({color:0x191921,metalness:.42,roughness:.58,side:T.DoubleSide});

  function project(mesh){
    mesh.updateWorldMatrix(true,false);
    const g=mesh.geometry=mesh.geometry.clone(),p=g.attributes.position;
    const uv=[],depth=[],v=new T.Vector3();
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
      const d=Math.max(.001,originZ-v.z);
      uv.push(.5+v.x*lens/d/WIDTH,.5+(v.y-height)*lens/d/HEIGHT);
      depth.push(d);
    }
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('atlasDepth',new T.Float32BufferAttribute(depth,1));
    return mesh;
  }
  function panel(parent,points,material=skin,thickness=.035,holes=[]){
    const loops=[points,...holes].map(ring=>ring.filter(([u,v],i)=>
      i===0||u!==ring[0][0]||v!==ring[0][1]));
    const plan=loops.map(ring=>ring.map(([u,v])=>new T.Vector2(u,v)));
    const triangles=T.ShapeUtils.triangulateShape(plan[0],plan.slice(1));
    const xyz=[],uv=[],depth=[],sides=[],index=[];
    parent.updateWorldMatrix(true,false);
    const inverse=parent.matrixWorld.clone().invert();
    for(const ring of loops){
      for(let i=0;i<ring.length;i++){
        const [u,v,d]=ring[i];
        xyz.push(...at(u,v,d).applyMatrix4(inverse).toArray());
        uv.push(u/WIDTH,1-v/HEIGHT);depth.push(d);
        if(!thickness)continue;
        const [a,b,c]=ring[(i+1)%ring.length],j=sides.length/3;
        for(const pos of [[u,v,d],[a,b,c],[u,v,d+thickness],[a,b,c+thickness]]){
          sides.push(...at(...pos).applyMatrix4(inverse).toArray());
        }
        index.push(j,j+1,j+2,j+1,j+3,j+2);
      }
    }
    function surface(coords,indices,mat){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(coords,3));
      g.setIndex(indices);
      g.computeVertexNormals();
      return new T.Mesh(g,mat);
    }
    const face=surface(xyz,triangles.flat(),material);
    face.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    face.geometry.setAttribute('atlasDepth',new T.Float32BufferAttribute(depth,1));
    if(thickness)face.add(surface(sides,index,edge));
    parent.add(face);
    return face;
  }
  return {...tools,art,at,skin,project,panel};
}
