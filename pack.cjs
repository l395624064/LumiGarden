'use strict';
// Local build. Resolve dependencies only from the local lock, never a publisher's folder.
const fs=require('node:fs'),path=require('node:path');
const lock=require('./package-lock.json');
const out=path.resolve(__dirname,'dist','LumiGarden-Source');
if(fs.existsSync(out))throw Error('输出目录已存在，请先移走旧构建');
const app=path.join(out,'resources','app');
const runtime=path.join(__dirname,'node_modules','electron','dist');
fs.cpSync(runtime,out,{recursive:true,filter:f=>path.relative(runtime,f)!=='resources'});
fs.renameSync(path.join(out,'electron.exe'),path.join(out,'LumiGarden-Source.exe'));
fs.mkdirSync(app,{recursive:true});
const inventory=require('./runtime-files.json');
for(const name of inventory){
  if(!/^(?:ui|[\w-]+\.(?:json|cjs))$/.test(name))throw Error('无效文件名');
  fs.cpSync(path.join(__dirname,name),path.join(app,name),{recursive:true});
}
for(const [rel,entry] of Object.entries(lock.packages)){
  if(!rel||entry.dev)continue;
  if(!/^(?:node_modules\/(?:@[\w.-]+\/)?[\w.-]+)(?:\/node_modules\/(?:@[\w.-]+\/)?[\w.-]+)*$/.test(rel)||rel.split('/').some(s=>s==='.'||s==='..')||entry.link)throw Error('无效依赖路径');
  const dir=path.join(__dirname,rel);
  if(entry.optional&&!fs.existsSync(dir))continue;
  if(JSON.parse(fs.readFileSync(path.join(dir,'package.json'))).version!==entry.version)throw Error('依赖版本不匹配 '+rel);
  fs.cpSync(dir,path.join(app,rel),{recursive:true,filter:f=>path.basename(f)!=='node_modules'});
}
for(const key of ['LICENSE','THIRD-PARTY.md'])fs.copyFileSync(path.join(__dirname,key),path.join(out,key));
console.log(out);
