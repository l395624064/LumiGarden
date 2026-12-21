'use strict';
// Local build. Resolve dependencies only from the local lock, never a publisher's folder.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const lock=require('../package-lock.json');
const out=path.resolve(root,'dist','LumiGarden-Source');
if(fs.existsSync(out))throw Error('输出目录已存在，请先移走旧构建');
const app=path.join(out,'resources','app');
const runtime=path.dirname(require('electron'));
fs.cpSync(runtime,out,{recursive:true,filter:f=>path.relative(runtime,f)!=='resources'});
fs.renameSync(path.join(out,'electron.exe'),path.join(out,'LumiGarden-Source.exe'));
fs.mkdirSync(app,{recursive:true});
const inventory=require('./runtime-files.json');
for(const name of inventory){
  if(name!=='package.json' && !/^src\/(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*$/.test(name))throw Error('无效运行路径 '+name);
  const src=path.join(root,name),target=path.join(app,name);
  if(!fs.lstatSync(src).isFile())throw Error('缺失运行文件 '+name);
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.copyFileSync(src,target);
}
for(const [rel,entry] of Object.entries(lock.packages)){
  if(!rel||entry.dev)continue;
  if(!/^(?:node_modules\/(?:@[\w.-]+\/)?[\w.-]+)(?:\/node_modules\/(?:@[\w.-]+\/)?[\w.-]+)*$/.test(rel)||rel.split('/').some(s=>s==='.'||s==='..')||entry.link)throw Error('无效依赖路径');
  const dir=path.join(root,rel);
  if(entry.optional&&!fs.existsSync(dir))continue;
  if(JSON.parse(fs.readFileSync(path.join(dir,'package.json'))).version!==entry.version)throw Error('依赖版本不匹配 '+rel);
  fs.cpSync(dir,path.join(app,rel),{recursive:true,filter:f=>path.basename(f)!=='node_modules'});
}
for(const key of ['LICENSE','THIRD-PARTY.md'])fs.copyFileSync(path.join(root,key==='LICENSE'?key:'docs/'+key),path.join(out,key));
console.log(out);
