'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {clean}=require('../../shared/report.js');
const {codes}=require('./report-codes.cjs');

function createReporter({version,now=Date.now,chooseLog}){
  function preview(code){
    if(typeof code!=='string'||!Object.hasOwn(codes,code))throw Error('不支持的错误码');
    return {label:codes[code],data:JSON.stringify({version,code})};
  }
  // Only the system save dialog selects the destination.
  async function save(code,detail){
    const label=code==='LG-WEB'?'搜索异常报告':preview(code).label;
    if(typeof detail!=='string'||detail.length>2*1024*1024)throw Error('报错日志格式或大小异常');
    const time=new Date(now()).toISOString();
    const name='LumiGarden-Log-'+code+'-'+time.slice(0,19).replace(/[-:]/g,'')+'.txt';
    const {canceled,filePath}=await chooseLog({title:'保存报错日志',defaultPath:name,
      filters:[{name:'文本文件',extensions:['txt']}]});
    if(canceled)return {canceled:true};
    if(!filePath||path.extname(filePath).toLowerCase()!=='.txt')throw Error('请保存为 TXT 文件');
    const lines=['光影箱庭 · 报错日志 · v'+version,'保存时间　'+time,code+' · '+label,''];
    for(const line of detail.split(/\r\n?|\n/))lines.push(clean(line.replace(/[\x00-\x08\x0b-\x1f\x7f]/g,'')));
    await fs.writeFile(filePath,'\uFEFF'+lines.join('\r\n')+'\r\n','utf8');
    return {saved:true};
  }
  return async arg=>{
    const keys=Object.keys(arg||{}).sort().join(',');
    if(keys==='code,detail,op'&&arg.op==='save')return save(arg.code,arg.detail);
    if(keys==='code,op'&&arg.op==='preview')return preview(arg.code);
    throw Error('仅支持本地日志');
  };
}
module.exports={createReporter};
