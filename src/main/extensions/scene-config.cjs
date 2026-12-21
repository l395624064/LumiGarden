'use strict';

// A studio scene adds validated geometry and baked motion to the fixed renderer. A preset contains data only:
// no code, paths, imports, external images or shader source.
const {validateStudio}=require('./studio-config.cjs');
const models={
  studio:{name:'原创空间',screens:6,weather:'none',fov:50},
  rain:{name:'雨巷橱窗',screens:6,weather:'rain',fov:44},
  cockpit:{name:'重装行进',screens:6,weather:'none',fov:62},
  train:{name:'晴海列车',screens:4,weather:'none',fov:55},
  tower:{name:'落日禁区',screens:11,weather:'none',fov:45},
  // Presets distributed with earlier builds still refer to these rigs.
  snow:{name:'雪夜橱窗',screens:6,weather:'snow'},
  monitor:{name:'深夜监控室',screens:12,weather:'none'},
  office:{name:'窗边工作室',screens:4,weather:'none'}
};
function base(model){
  return {id:model,model,...models[model],light:'#ffffff',brightness:1,weatherIntensity:1,
    camera:'front',fov:models[model].fov||38,screenBrightness:1,overlay:true};
}
const defaults=Object.freeze(['rain','cockpit','train','tower'].map(id=>Object.freeze(base(id))));
const fields=new Set(Object.keys(defaults[0]));

function validateScenes(input){
  if(!Array.isArray(input))throw Error('场景配置必须是数组');
  const ids=new Set();
  return Array.from(input,(item,index)=>{
    const fail=message=>{throw Error('第 '+(index+1)+' 个场景，'+message);};
    if(!item||typeof item!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(item)))fail('必须是配置对象');
    for(const field of Reflect.ownKeys(item)){
      if(!fields.has(field)&&field!=='studio')fail('存在不支持的字段');
      const descriptor=Object.getOwnPropertyDescriptor(item,field);
      if(!descriptor.enumerable||!Object.hasOwn(descriptor,'value'))fail('只允许普通 JSON 字段');
    }
    // The former third rig used the same four channels. Translate only its
    // model-specific settings, keeping user presets and their IDs intact.
    const legacy=item.model==='reunion';
    const model=legacy?'train':item.model;
    const id=legacy&&item.id==='reunion'?'train':item.id;
    const {name}=item;
    if(typeof id!=='string'||!/^[a-z][a-z0-9_-]{0,39}$/.test(id)||['constructor','prototype'].includes(id))fail('id 应以小写字母开头，仅含小写字母、数字、下划线或短横线，最长 40 位');
    if(ids.has(id))fail('id 与其他场景重复');
    ids.add(id);
    if(typeof name!=='string'||!name.trim()||Array.from(name.trim()).length>36||
        /[\p{Cc}\p{Cf}<>]|(?:https?|file|data|javascript|vbscript)\s*:|[\\/]{2}/iu.test(name))fail('name 应为 1 至 36 字的纯文本名称');
    if(typeof model!=='string'||!Object.hasOwn(models,model))fail('model 须使用支持的内置场景标识');
    const config={...base(model),...item,id,name:name.trim(),model};
    if(model==='studio'){
      config.studio=validateStudio(item.studio,fail);
      if(item.screens===undefined)config.screens=config.studio.screens.length;
      if(config.screens!==config.studio.screens.length)fail('屏幕数量与布局不一致');
    }else if(Object.hasOwn(item,'studio'))fail('仅原创空间允许 studio 字段');
    if(legacy){
      if(config.name==='千禧除夕')config.name=models.train.name;
      if(config.weather==='snow')config.weather='none';
    }
    if(typeof config.light!=='string'||!/^#[a-f\d]{6}$/i.test(config.light))fail('light 请填写 #RRGGBB 格式的颜色');
    config.light=config.light.toLowerCase();
    if(!['none','snow','rain'].includes(config.weather))fail('weather 仅支持 none、snow 或 rain');
    if(!['front','left','right','overview'].includes(config.camera))fail('camera 仅支持 front、left、right 或 overview');
    if(typeof config.overlay!=='boolean')fail('overlay 必须是布尔值');
    for(const [key,min,max] of [['screens',1,models[model].screens],['brightness',.4,1.8],['weatherIntensity',0,2],
      ['fov',28,62],['screenBrightness',.4,1.5]]){
      if(!Number.isFinite(config[key])||config[key]<min||config[key]>max||(key==='screens'&&!Number.isInteger(config.screens)))
        fail(key+' 必须在 '+min+' 至 '+max+' 之间'+(key==='screens'?'且为整数':''));
    }
    // A bundled preset can carry an earlier FOV or lighting. Only the new
    // built-in defaults apply to its replacement, never overwrite them.
    if(legacy&&item.id==='reunion')return base('train');
    const builtIn=id!=='studio'&&Object.hasOwn(models,id)&&base(id);
    if(builtIn&&Object.keys(builtIn).some(k=>builtIn[k]!==config[k]))fail('请为自定义场景设置不同于内置场景的 id');
    return config;
  });
}

const [template]=validateScenes([{
  id:'snow-amber',name:'琥珀雪夜',model:'snow',screens:4,light:'#ffd3a3',brightness:1.18,
  weather:'snow',weatherIntensity:1.55,camera:'left',fov:43,screenBrightness:1.08,overlay:true
}]);
module.exports={defaults,validateScenes,template};
