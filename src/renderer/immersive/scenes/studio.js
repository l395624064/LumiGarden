// The importer has already bounded the arrays and validated all references.
// No files, URLs, materials or executable content are loaded from the scene.
function meshGeometry(T,data,animations){
  const decode=text=>Uint8Array.fromBase64?Uint8Array.fromBase64(text):Uint8Array.from(atob(text),c=>c.charCodeAt(0));
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(decode(data.positions).buffer),3));
  geometry.setIndex(new T.BufferAttribute(new Uint16Array(decode(data.indices).buffer),1));
  const rgb=decode(data.colors),linear=new Float32Array(rgb.length),color=new T.Color();
  for(let i=0;i<rgb.length;i+=3){
    color.setRGB(rgb[i]/255,rgb[i+1]/255,rgb[i+2]/255,T.SRGBColorSpace).toArray(linear,i);
  }
  geometry.setAttribute('color',new T.BufferAttribute(linear,3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  if(data.motion){
    // Decode once per shared geometry. Both frustum culling and ray picking
    // must use bounds that contain the complete animation, including instances.
    const {fps,frames}=data.motion;
    const poses=frames.map(frame=>new Float32Array(decode(frame).buffer));
    const bounds=new T.Box3();
    for(const pose of poses)geometry.boundingBox.union(bounds.setFromArray(pose));
    geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new T.Sphere());
    const position=geometry.attributes.position.setUsage(T.DynamicDrawUsage);
    geometry.attributes.normal.setUsage(T.DynamicDrawUsage);
    const values=position.array;
    let last=-1;
    function sample(elapsed){
      const frame=elapsed*fps%poses.length;
      if(frame===last)return;
      last=frame;
      const index=Math.floor(frame),a=poses[index],b=poses[(index+1)%poses.length],t=frame-index;
      for(let i=0;i<values.length;i++)values[i]=a[i]+(b[i]-a[i])*t;
      position.needsUpdate=true;
      geometry.computeVertexNormals();
    }
    sample(0);
    animations.push(sample);
  }
  return geometry;
}

export function studio({T,scene,config,screen,box,group,batch}){
  const {background,eye,target,screens,objects,meshes}=config.studio;
  scene.background=new T.Color(background);
  const rad=T.MathUtils.degToRad;
  const shell=group(scene);
  const shapes=new Map(),materials=new Map(),animations=[];
  function geometry({shape,mesh}){
    const key=shape==='mesh'?mesh:shape;
    if(!shapes.has(key)){
      const value=shape==='box'?new T.BoxGeometry():
        shape==='cylinder'?new T.CylinderGeometry(.5,.5,1,24):
        shape==='sphere'?new T.SphereGeometry(.5,20,14):meshGeometry(T,meshes[mesh],animations);
      shapes.set(key,value);
    }
    return shapes.get(key);
  }
  for(const part of objects){
    const vertexColors=part.shape==='mesh',key=part.color+vertexColors;
    if(!materials.has(key))materials.set(key,new T.MeshStandardMaterial({
      color:part.color,roughness:.78,vertexColors,side:vertexColors?T.DoubleSide:T.FrontSide
    }));
    const obj=new T.Mesh(geometry(part),materials.get(key));
    obj.position.fromArray(part.at);
    obj.scale.fromArray(part.size);
    obj.rotation.set(...part.rotation.map(rad));
    shell.add(obj);
  }
  batch(shell);
  // Mark instances *after* batching so a covered screen cannot be selected
  // through a piece of furniture or the back of another display.
  for(const obj of shell.children)obj.userData.blocksScreen=true;
  screens.forEach(({at,width,yaw},index)=>{
    const panel=group(scene,...at),height=width*9/16;
    panel.rotation.y=rad(yaw);
    const rim=width*.012;
    const bezel=box(panel,0x172029,width+rim*2,height+rim*2,rim*2,0,0,-rim-.003,rim*.6);
    bezel.userData.blocksScreen=true;
    screen(panel,index,width,height,0,0,0);
  });

  // Light relative to the chosen viewing direction, including rooms authored
  // facing away from the default -Z axis. Never animate the light with the user.
  const sky=new T.HemisphereLight(0xe9f3ff,0xe3c9bf,1.55);
  const key=new T.DirectionalLight(0xffebcd,1.8);
  const rim=new T.DirectionalLight(0x95dfff,.9);
  const yaw=Math.atan2(eye[0]-target[0],eye[2]-target[2]),up=new T.Vector3(0,1,0);
  key.position.set(-3,5,4).applyAxisAngle(up,yaw);
  rim.position.set(3,2,-4).applyAxisAngle(up,yaw);
  scene.add(sky,key,rim);
  // Imported sets have no navigation mesh. Keep the authored seat and allow
  // unrestricted horizontal turns and focus on each live display.
  return {eye,target,farEye:eye,farTarget:target,aspect:16/9,seat:{yaw:Infinity,pitch:Math.PI/2-.001},
    tick:animations.length?elapsed=>{for(const sample of animations)sample(elapsed);}:undefined};
}
