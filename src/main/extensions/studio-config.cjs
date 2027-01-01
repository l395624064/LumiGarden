'use strict';
// No paths or executable payloads. Validate before exposing the data to WebGL.
function validateStudio(input,fail){
  const check=(ok,msg)=>{if(!ok)fail('studio '+msg);};
  function object(v,keys){
    check(v&&typeof v==='object'&&!Array.isArray(v)&&[null,Object.prototype].includes(Object.getPrototypeOf(v)),'需要普通对象');
    for(const k of Reflect.ownKeys(v)){
      const d=Object.getOwnPropertyDescriptor(v,k);
      check(keys.includes(k)&&d.enumerable&&Object.hasOwn(d,'value'),'含有不支持的字段或属性');
    }
  }
  function list(v,min,max,name){
    check(Array.isArray(v)&&v.length>=min&&v.length<=max,name+' 数量须为 '+min+' 至 '+max);
    for(let i=0;i<v.length;i++)check(Object.hasOwn(Object.getOwnPropertyDescriptor(v,i)||{},'value'),name+' 数据无效');
    return v;
  }
  function num(v,a,b,name){
    check(Number.isFinite(v)&&v>=a&&v<=b,name+' 必须在 '+a+' 至 '+b+' 之间');
    return v;
  }
  function vector(v,key,min=-20,max=20){
    return list(v,3,3,key).map(n=>num(n,min,max,key));
  }
  function color(v){
    check(typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v),'颜色使用 #RRGGBB');
    return v.toLowerCase();
  }
  function binary(s,stride,max){
    check(typeof s==='string'&&s.length>0&&s.length<=Math.ceil(stride*max/3)*4,'网格为空或超过限制');
    const data=Buffer.from(s,'base64');
    check(data.length%stride===0&&data.toString('base64')===s,'网格编码或长度有误');
    return data;
  }
  object(input,['eye','target','background','screens','objects','meshes']);
  const eye=vector(input.eye,'eye'),target=vector(input.target,'target');
  check(Math.hypot(eye[0]-target[0],eye[2]-target[2])>=.1,'视线水平距离不足');
  const background=color(input.background===undefined?'#19223a':input.background);
  const screens=list(input.screens,1,6,'屏幕').map(s=>{
    object(s,['at','width','yaw']);
    return {at:vector(s.at,'at'),width:num(s.width,.1,16,'屏宽'),yaw:num(s.yaw===undefined?0:s.yaw,-360,360,'yaw')};
  });
  const primary=screens[0],r=primary.yaw*Math.PI/180;
  const dx=eye[0]-primary.at[0],dz=eye[2]-primary.at[2];
  check(dx*Math.sin(r)+dz*Math.cos(r)>.05,'主屏背对观众或过近，请调整位置或 yaw');
  check(dx*(eye[0]-target[0])+dz*(eye[2]-target[2])>0,'主屏须在起始视角前方');
  let verts=0,faces=0,instances=0,moving=0,frameBytes=0;
  const counts=[];
  const meshes=list(input.meshes===undefined?[]:input.meshes,0,32,'网格').map(m=>{
    object(m,['positions','indices','colors','motion']);
    const xyz=binary(m.positions,12,30000-verts),idx=binary(m.indices,6,30000-faces);
    const count=xyz.length/12;
    check(count>=3&&binary(m.colors,3,count).length===count*3,'顶点或颜色数不符');
    for(let i=0;i<xyz.length;i+=4)num(xyz.readFloatLE(i),-.501,.501,'归一化坐标');
    for(let i=0;i<idx.length;i+=2)check(idx.readUInt16LE(i)<count,'三角形索引越界');
    verts+=count;faces+=idx.length/6;counts.push(idx.length/6);
    const mesh={positions:m.positions,indices:m.indices,colors:m.colors};
    if(Object.hasOwn(m,'motion')){
      object(m.motion,['fps','frames']);
      const fps=num(m.motion.fps,1,30,'动作帧率');
      const frames=list(m.motion.frames,2,120,'动作帧');
      moving+=count;frameBytes+=frames.length*xyz.length;
      check(moving<=12000&&frameBytes<=8*1024*1024,'动作超过 12000 顶点或 8 MiB');
      check(frames[0]===m.positions,'首帧与基础坐标不符');
      mesh.motion={fps,frames:frames.map(frame=>{
        const data=binary(frame,12,count);
        check(data.length===xyz.length,'动作顶点数与模型不符');
        for(let i=0;i<data.length;i+=4)num(data.readFloatLE(i),-.501,.501,'动作坐标');
        return frame;
      })};
    }
    return mesh;
  });
  const used=new Set();
  const objects=list(input.objects,1,200,'物体').map(o=>{
    object(o,['at','size','color','rotation','shape','mesh']);
    check(['box','cylinder','sphere','mesh'].includes(o.shape),'不支持的物体形状');
    const obj={shape:o.shape,at:vector(o.at,'at'),size:vector(o.size,'size',.001,40),
      color:color(o.color===undefined?'#ffffff':o.color),rotation:vector(o.rotation===undefined?[0,0,0]:o.rotation,'rotation',-360,360)};
    if(o.shape==='mesh'){
      check(Number.isInteger(o.mesh)&&o.mesh>=0&&o.mesh<meshes.length,'物体引用的网格不存在');
      used.add(o.mesh);
      obj.mesh=o.mesh;instances+=counts[o.mesh];
      check(instances<=30000,'网格实例合计超过 30000 个三角面');
    }else check(!Object.hasOwn(o,'mesh'),'仅 mesh 物体可引用网格');
    return obj;
  });
  check(used.size===meshes.length,'有未使用的网格');
  return {eye,target,background,screens,objects,meshes};
}

// Built-in interactive scenes can supply a fixed set of binary media. Nothing
// here is a path, a shader, a selector or a module address. Check published bytes
// before a decoder can see them. Keep v1 media pinned even after a new revision.
const reelLibrary={
  hall:{id:'lg-original-letterhall',screens:3,files:14,digest:'5c4924c9a19890602b481fa1edfa54a7669630385d0b6955d4fa2cc2b6e352fa'},
  ride:{id:'lg-original-tideride',screens:6,files:17,digest:'f1970b2790dc11b9dbe7395e16b9b5ebe51a19432f1b0ae0b7f0923884f41ee7'}
};
// Letter Hall 1.2 keeps the three programme slots and adds four baked
// curtain tracks. The larger media budget only applies to this exact set.
const hallReturn={...reelLibrary.hall,files:18,limit:4000684,
  digest:'1c4bfd429a5a8a29b2888e999778d631dfddd44ccc40d71ed137b98999d1ceb1'};
function validateReel(scene,reel){
  const fail=()=>{throw Error('互动场景的媒体版本、屏幕或资源校验不匹配，请重新取得原包');};
  const plain=o=>!!o&&[null,Object.prototype].includes(Object.getPrototypeOf(o))&&
    Reflect.ownKeys(o).every(k=>typeof k==='string'&&Object.prototype.propertyIsEnumerable.call(o,k)&&
      Object.hasOwn(Object.getOwnPropertyDescriptor(o,k),'value'));
  if(!plain(reel)||Object.keys(reel).sort().join(',')!=='data,kind,revision'||
     typeof reel.kind!=='string'||!Object.hasOwn(reelLibrary,reel.kind))fail();
  const preset=reel.revision===1?reelLibrary[reel.kind]:
    reel.kind==='hall'&&reel.revision===2?hallReturn:null;
  if(!preset)fail();
  const data=reel.data;
  if(scene.id!==preset.id||scene.model!=='studio'||scene.screens!==preset.screens||!plain(data)||
     Object.keys(data).length!==preset.files)fail();
  let bytes=0;
  const files=Object.keys(data).sort().map(k=>{
    if(!/^[a-z][a-z0-9]{0,15}$/.test(k)||typeof data[k]!=='string'||(bytes+=data[k].length)>(preset.limit||3*1024*1024))fail();
    return [k,data[k]];
  });
  if(require('node:crypto').createHash('sha256').update(JSON.stringify(files)).digest('hex')!==preset.digest)fail();
  return {kind:reel.kind,revision:reel.revision,data:Object.fromEntries(files)};
}
module.exports={validateStudio,validateReel};
