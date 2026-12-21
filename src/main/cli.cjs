'use strict';

const fs=require('node:fs');
const path=require('node:path');
const {sampleConfig,buildPackage,readConfig,readExtension}=require('./extensions/extensions.cjs');

const help=`光影箱庭 LumiGarden 扩展工具
  "LumiGarden.exe" --lg <命令>
  node src/main/cli.cjs <命令>

  help                                 显示帮助
  manual [out.md]                      查看或保存 Markdown 使用手册
  template sites|scenes|skins|favorites|playlists|charts [out.json]  生成扩展模板
  template meta [out.json]             生成人员署名与资产用途模板
  template studio [out.json]           生成原创三维场景模板
  asset <config.json> <meta.json> <out.zip>  制作并回读校验四文件共创包，不依赖 Skill
  pack <config.json> [out.zip]         兼容备份，不保留共创署名，默认按规范命名
  inspect <input.zip> [out.json]       校验扩展包并显示名称、类型、版本、数量和配置 ID
  verify <input.zip> [out.json]        与 inspect 相同
  unpack <input.zip> [out.json]        校验扩展包并导出配置 JSON

省略文本输出路径时直接打印内容。写入文件时返回完整路径，已有文件不会覆盖。
校验检查包结构和配置内容。配置 ID 用于识别重复内容，不能证明发布者身份。`;

function checkPath(file,extension){
  if(!file||path.extname(file).toLowerCase()!==extension)throw Error('请输入 '+extension+' 文件路径');
  return path.resolve(file);
}

function save(file,data){
  try{
    fs.writeFileSync(file,data,{flag:'wx',mode:0o600});
  }catch(e){
    if(e.code==='EEXIST')e.message='输出文件已存在，请更换文件名，未覆盖 '+file;
    throw e;
  }
  return file;
}

function output(data,file,extension='.json'){
  const text=extension==='.json'?JSON.stringify(data,null,2):data;
  return file===undefined?text:save(checkPath(file,extension),text+'\n');
}

function runCli(argv=[]){
  if(!Array.isArray(argv)||argv.some(value=>typeof value!=='string'||!value.trim()))throw Error('命令参数不能为空');
  const [command='help',input,out]=argv;
  if(['help','--help','-h'].includes(command)&&argv.length<=1)return help;
  if(command==='manual'&&argv.length<=2){
    const {manualSections}=require('./manual.cjs');
    const sections=manualSections().map(({title,text})=>'## '+title+'\n\n'+text.trim());
    return output(['# 光影箱庭 LumiGarden 使用手册',...sections].join('\n\n'),input,'.md');
  }
  if(command==='asset'&&argv.length===4){
    // Manual and AI-authored drafts must meet exactly the same desktop contract.
    const config=readConfig(checkPath(input,'.json'));
    const file=checkPath(out,'.json'),stat=fs.lstatSync(file);
    if(!stat.isFile()||!stat.size||stat.size>128*1024)throw Error('打包信息须为不超过 128 KiB 的普通 JSON 文件');
    const data=fs.readFileSync(file);
    if(data.length!==stat.size)throw Error('打包信息在读取时变化，请重试');
    const {parseJSON,encodeAssetPackage,decodePackage}=require('./extensions/extension-package.cjs');
    const type=config.format.slice('lumigarden-'.length);
    const meta=require('./extensions/asset-metadata.cjs').metadata(type,parseJSON(data));
    const bytes=encodeAssetPackage({type,config,...meta});
    const checked=decodePackage(bytes);
    if(checked.type!==type||checked.manifest?.version!==2)throw Error('共创包回读失败');
    return save(checkPath(argv[3],'.zip'),bytes);
  }
  if(argv.length===2||argv.length===3){
    if(command==='template'&&input==='meta')return output({
      name:'海边放映间',packageId:'sample.cinema',releaseVersion:'1.0.0',minAppVersion:require('./extensions/asset-metadata.cjs').minimum,
      properties:{authors:[{name:'本地未署名',role:'设计'}],summary:'在海边的放映间观看影片。',
        features:['一块主屏','原地环顾'],usage:'在沉浸式观影页选择此场景。',requirements:['三维组件'],tags:['海边']}
    },out);
    if(command==='template'&&input==='studio')return output(require('./manual.cjs').studioTemplate(),out);
    if(command==='template')return output(sampleConfig(input),out);
    if(command==='pack'){
      const source=checkPath(input,'.json');
      const {fileName,bytes}=buildPackage(readConfig(source));
      return save(out===undefined?path.join(path.dirname(source),fileName):checkPath(out,'.zip'),bytes);
    }
    if(['inspect','verify','unpack'].includes(command)){
      const {type,name,config,id,manifest,properties}=readExtension(checkPath(input,'.zip'));
      if(command==='unpack')return output(config,out);
      return output({type,name,version:config.version,count:config[type].length,id,...(manifest?.version===2&&{manifest,properties})},out);
    }
  }
  throw Error('命令或参数数量有误，请使用 help 查看用法');
}

module.exports={runCli};
if(require.main===module){
  try{console.log(runCli(process.argv.slice(2)));}
  catch(e){console.error(e.message);process.exitCode=1;}
}
