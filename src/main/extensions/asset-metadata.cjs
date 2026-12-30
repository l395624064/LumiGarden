'use strict';

// Hosts determine the destination. A bundle cannot define an executable action,
// identify itself as an approved publisher or choose where an import navigates.
const destinations = Object.freeze({
  scenes:'沉浸式观影 → 场景列表', skins:'换肤 → 皮肤列表', sites:'网站库 → 个人网站',
  playlists:'搜索 → 片单库', charts:'搜索 → 豆瓣热榜'
});
const fields = ['name','packageId','releaseVersion','minAppVersion','properties'];
const minimum = '2.0.0-beta.52';

function only(obj,allowed,label) {
  if(!obj || typeof obj!=='object' || Array.isArray(obj) ||
      ![Object.prototype,null].includes(Object.getPrototypeOf(obj)) ||
      Object.keys(obj).some(k=>!allowed.includes(k)))throw Error(label+' 包含不支持的字段或格式');
}
function text(v,max,label) {
  if(typeof v!=='string'||v.length>max*2||!v.trim()||[...v].length>max||!v.isWellFormed()||
     /[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069<>]/u.test(v))
    throw Error(label+' 应为 1 到 '+max+' 字的单行纯文本');
  if(/(?:[\w.+-]+@[\w.-]+\.[a-z]+|[a-z]:[\\/]|\\\\[^\\ ]+\\|\/(?:users|home)\/|(?:微信|电话|联系方式|手机号|邮箱|QQ)\s*[：:]|(?:https?|file|javascript|data):)/i.test(v)||
      require('./movie-package.cjs').sensitive(v))throw Error(label+' 请勿填写联系方式、网址、私人路径或登录信息');
  return v.trim().normalize('NFC');
}
function list(rows,count,length,label) {
  if(!Array.isArray(rows)||!rows.length||rows.length>count)throw Error(label+' 需要 1 到 '+count+' 项');
  return Array.from(rows,(v,i)=>text(v,length,label+' 第 '+(i+1)+' 项'));
}
function author(value,i) {
  const label='作者第 '+(i+1)+' 项';
  only(value,['name','role','homepage'],label);
  const entry={name:text(value.name,80,label+'署名')};
  if('role' in value)entry.role=text(value.role,80,label+'分工');
  if('homepage' in value){
    const address=value.homepage;
    try {
      if(typeof address!=='string'||address.length>1024||!/^https:\/\//i.test(address)||
        /[\s<>"?#]/.test(address)||require('./movie-package.cjs').sensitive(address))throw Error();
      entry.homepage=require('../playback/stream-source.cjs').mediaURL(address).href;
      if(entry.homepage.length>1024)throw Error();
    }catch{throw Error(label+'主页应为公开 HTTPS 地址，请去掉账号凭据、查询参数和片段');}
  }
  return entry;
}
function clientVersion({version,lumiPatch}) {
  return /^\d+\.\d+\.\d+-beta\.\d+$/.test(version)&&Number.isInteger(lumiPatch)&&lumiPatch>0&&lumiPatch<=999
    ? version+'.'+lumiPatch : version;
}
function version(value,label,allowPatch=false) {
  if(allowPatch&&typeof value==='string'&&/-beta\.\d+\.[1-9]\d{0,2}$/.test(value)){
    version(value.slice(0,value.lastIndexOf('.')),'框架');
    return value;
  }
  if(typeof value!=='string'||value.length>64||
     !/^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}(?:-(?:alpha|beta|rc)\.(?:0|[1-9]\d{0,8}))?$/.test(value))
    throw Error(label+' 版本号无效，例如 1.0.0 或 2.0.0-beta.52');
  return value;
}
function metadata(type,meta) {
  if(!Object.hasOwn(destinations,type))throw Error('只接受五类商城资产，不支持私人备份或工具包');
  only(meta,fields,'打包信息');
  const {packageId,properties:p}=meta;
  if(typeof packageId!=='string'||!/^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/.test(packageId)||packageId.length>96)
    throw Error('packageId 应为稳定的英文小写编号，字母开头，可用数字及点、短横线或下划线分段，最长 96 字');
  const name=text(meta.name,100,'资产名');
  const releaseVersion=version(meta.releaseVersion,'资产');
  const minAppVersion=version(meta.minAppVersion,'最低软件版本',true);
  const [core,stage]=minAppVersion.split('-');
  if(Number(core.split('.')[0])<2 || (core==='2.0.0' && stage &&
    (stage.startsWith('alpha.') || (stage.startsWith('beta.') && Number(stage.split('.')[1])<52))))
    throw Error('四文件包最低支持 LumiGarden '+minimum);
  only(p,['authors','summary','features','usage','requirements','tags'],'properties');
  if(!Array.isArray(p.authors)||!p.authors.length||p.authors.length>64)throw Error('authors 需要 1 到 64 位公开署名');
  const properties={
    authors:Array.from(p.authors,author), summary:text(p.summary,240,'一句话简介'),
    features:list(p.features,24,240,'具体功能'), usage:text(p.usage,320,'适用位置'),
    requirements:list(p.requirements,24,240,'使用条件'),
    ...('tags' in p?{tags:list(p.tags,16,32,'标签')}:{})
  };
  return {name,packageId,releaseVersion,minAppVersion,properties};
}

function readme(type,{name,packageId,releaseVersion,minAppVersion,properties:p}) {
  const md=value=>value.replace(/[\\*_\x60\[\]~!|]/g,'\\$&');
  const lines=rows=>rows.map(v=>'- '+md(v));
  return ['# '+md(name),'',md(p.summary),'',
    '## 创作署名','',...p.authors.map(a=>'- '+md(a.name)+(a.role?' · '+md(a.role):'')+
      (a.homepage?' · <'+a.homepage+'>':'')),'',
    '## 具体功能','',...lines(p.features),'',
    '## 适用位置','',md(p.usage),'',
    '## 使用条件','','- LumiGarden '+minAppVersion+' 或更新版本',...lines(p.requirements),'',
    '## 如何使用','','在「扩展中心 → 导入扩展」选择原始 ZIP，确认预检结果并处理冲突。完成后请前往「'+destinations[type]+'」。','',
    '资产编号 '+md(packageId)+' · 版本 '+releaseVersion,''].join('\n');
}

module.exports={metadata,readme,destinations,minimum,clientVersion};

