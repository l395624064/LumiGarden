'use strict';

const fs=require('node:fs'),path=require('node:path');
const {randomUUID,createHash}=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const {templates}=require('../search/crawler.cjs');
const {validateSites}=require('../library/library.cjs');
const {mergeBackup}=require('../library/records.cjs');
const {validateScenes,defaults,template}=require('./scene-config.cjs');
const {encodePackage,decodePackage,parseJSON,packageName,siteBundleId}=require('./extension-package.cjs');
const {defaults:skinDefaults,template:skinTemplate,validateSkins}=require('./skin-config.cjs');
const {validatePlaylists}=require('../discover/playlists.cjs');
const types=['sites','scenes','skins','favorites','playlists','charts'];
const ids=templates.map(t=>t.id);

const example=require('../../config/template-sites.json');
const siteTemplate={
  name:'示例影库',url:example.site,enabled:false,loginUrl:'/login',
  profiles:[{name:'视频列表',enabled:true,search:'/search?q={q}',recent:'/latest',
    templates:['cards','online','lazy','clean'],wait:800,include:[],exclude:['预告','广告'],
    selectors:{card:'.video-card',link:'a[href]',title:'h3',image:'img',next:'a[rel="next"]',magnet:''}}]
};
function configFor(type,rows){
  if(!types.includes(type))throw Error('配置类型须为 sites、scenes、skins、playlists、charts 或 favorites');
  return {format:'lumigarden-'+type,version:1,[type]:rows};
}
function sampleConfig(type){
  if(type==='charts')return configFor(type,[structuredClone(require('../../config/chart-sample.json'))]);
  if(type==='playlists')return configFor(type,[{id:'demo-list',name:'示例片单',items:[{title:'示例短片',url:example.movie}]}]);
  if(type==='favorites')return configFor(type,[{title:'示例短片',url:example.movie}]);
  return structuredClone(configFor(type,[type==='sites'?siteTemplate:type==='skins'?skinTemplate:template]));
}
function fields(obj,keys){
  if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('需要 JSON 对象');
  for(const key of Object.keys(obj))if(!keys.includes(key))throw Error('不支持的配置字段 '+key.slice(0,50));
}
function strings(obj,keys){
  for(const key of keys)if(Object.hasOwn(obj,key)&&typeof obj[key]!=='string')throw Error('字段 '+key+' 应为文本');
}
function basic(obj){
  strings(obj,['id','name']);
  if(!obj.name?.trim())throw Error('名称不能为空');
  if('enabled' in obj&&typeof obj.enabled!=='boolean')throw Error('enabled 必须是布尔值');
}
function urlField(text,base){
  if(!text)return;
  let url;
  try{url=new URL(text,base);}catch{throw Error('配置网址不合法');}
  if(require('./movie-package.cjs').sensitive(text)||url.username||url.password||!/^https?:$/.test(url.protocol)||[...url.searchParams.keys()].some(key=>
    /^(?:token|access_token|refresh_token|auth|authorization|apikey|api_key|password|passwd|session|sessionid|cookie|secret|ticket)$/i.test(key)))
    throw Error('配置仅接受不含账号、口令或令牌的 HTTP(S) 地址');
}
function normalizeSites(rows){
  for(const s of rows){
    fields(s,['id','name','url','enabled','loginUrl','group','profiles','adapter']);
    basic(s);strings(s,['url','loginUrl','group']);urlField(s.url);urlField(s.loginUrl,s.url);
    if(!Array.isArray(s.profiles)||!s.profiles.length)throw Error('网站至少需要一套采集方案');
    for(const p of s.profiles){
      fields(p,['id','name','enabled','search','recent','templates','include','exclude','selectors','wait','autoRules']);
      if('autoRules' in p&&typeof p.autoRules!=='boolean')throw Error('自动补全必须是布尔值');
      basic(p);strings(p,['search','recent']);urlField(p.search,s.url);urlField(p.recent,s.url);
      if(!Array.isArray(p.templates)||!p.templates.length||p.templates.some(t=>!ids.includes(t)))
        throw Error('请使用手册中列出的采集模板 ID');
      for(const key of ['include','exclude'])if(key in p&&(!Array.isArray(p[key])||p[key].some(x=>typeof x!=='string')))
        throw Error(key+' 必须是字符串数组');
      if('wait' in p&&(!Number.isInteger(p.wait)||p.wait<0||p.wait>15000))throw Error('等待时间应为 0 到 15000 毫秒的整数');
      if('selectors' in p){
        const keys=['card','link','title','image','next','magnet'];
        fields(p.selectors,keys);strings(p.selectors,keys);
      }
    }
  }
  // Local record IDs are regenerated on merge and are never shared in a package.
  return validateSites(rows,ids).map(({id,profiles,...site})=>({...site,profiles:profiles.map(({id,...p})=>p)}));
}
function packagedScenes(rows){
  const {scenes,sceneArt}=require('./asset-library.cjs').validateSceneAssets(rows);
  return scenes.map(s=>({...s,...sceneArt[s.id]}));
}
function validateConfig(config){
  const type=types.find(t=>config?.format==='lumigarden-'+t||config?.format==='magnet-hunter-'+t);
  if(!type||config.version!==1||!Array.isArray(config[type])||!config[type].length)
    throw Error('请选择含有网站、场景、片单、热榜、影片或皮肤的版本 1 配置');
  fields(config,['format','version',type]);
  if(type==='charts')return configFor(type,require('./chart-package.cjs').validateCharts(config.charts));
  if(type==='playlists')return configFor(type,validatePlaylists(config.playlists));
  return configFor(type,type==='favorites'?config.favorites.map(require('./movie-package.cjs').movie):type==='sites'?normalizeSites(config.sites):type==='skins'?validateSkins(config.skins):packagedScenes(config.scenes));
}
function buildPackage(config,name){
  const clean=validateConfig(config);
  const type=types.find(t=>clean[t]);
  name=name|| (type==='favorites'?'网络收藏':clean[type].length===1?clean[type][0].name:type==='playlists'?'片单库':type==='charts'?'豆瓣热榜':type==='sites'?'个人网站库':type==='skins'?'皮肤':'沉浸式观影');
  const info={type,name:String(name).slice(0,100),config:clean};
  return {fileName:packageName(info),bytes:encodePackage(info)};
}
function readLimited(file,max,beforeRead){
  // Size and identity checks must apply to the same file we actually read.
  // Read at most the checked length even if another process grows the file.
  const stat=fs.lstatSync(file,{bigint:true});
  if(!stat.isFile()||!stat.size||stat.size>max)throw Error('请选择非链接的常规文件，大小不能超过 '+max/1048576+' MiB');
  const length=Number(stat.size);
  if(beforeRead)beforeRead(length);
  const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0)|(fs.constants.O_NONBLOCK||0));
  const changed='读取时文件已变化，请重新选择';
  function verify(){
    const current=fs.fstatSync(fd,{bigint:true});
    if(!current.isFile()||['dev','ino','size','mtimeNs','ctimeNs'].some(k=>stat[k]!==current[k]))throw Error(changed);
  }
  try{
    verify();
    const bytes=Buffer.allocUnsafe(length);
    for(let pos=0;pos<length;){
      const n=fs.readSync(fd,bytes,pos,length-pos,pos);
      if(!n)throw Error(changed);
      pos+=n;
    }
    verify();
    return bytes;
  }finally{fs.closeSync(fd);}
}
function readConfig(file){
  return validateConfig(parseJSON(readLimited(file,64*1048576)));
}
function savedScenes(rows){
  // Both IDs were available for user presets before these models shipped.
  // A collision must not prevent loading the rest of the extension pool.
  const ids=new Set(rows.map(row=>row?.id));
  const saved=rows.filter(row=>row?.model!=='reunion'||(row.id!=='reunion'&&row.name));
  return packagedScenes(saved.map(row=>{
    if(!['train','tower'].includes(row?.id)||row.model===row.id)return row;
    let id='custom-'+row.id;
    for(let i=2;ids.has(id);i++)id='custom-'+row.id+'-'+i;
    return {...row,id};
  }));
}
function packageCredits({manifest,properties}){
  if(manifest?.version!==2)return {};
  const {packageId,releaseVersion,minAppVersion}=manifest;
  const multi=manifest.type==='sites'&&manifest.items.length>1;
  return {asset:{packageId,releaseVersion,minAppVersion,...properties},...(multi&&{siteBundle:siteBundleId(packageId)})};
}
function readExtension(file,{beforeRead,beforeInflate,expectedHash}={}){
  const bytes=Buffer.isBuffer(file)?file:readLimited(file,48*1048576,beforeRead);
  if(Buffer.isBuffer(file))beforeRead?.(bytes.length);
  if(expectedHash!==undefined&&createHash('sha256').update(bytes).digest('hex')!==expectedHash)
    throw Error('商城资源与目录摘要不符，请重新获取');
  const pkg=decodePackage(bytes,beforeInflate);
  if(pkg.manifest?.version===2){
    const semver=global.lumiHost?require(path.join(global.lumiHost.base,'node_modules','semver')):require('semver');
    if(!semver.gte(require('./asset-metadata.cjs').clientVersion(require('../../../package.json')),pkg.manifest.minAppVersion))
      throw Error('请先升级到 LumiGarden '+pkg.manifest.minAppVersion+' 或更高版本');
  }
  if(pkg.type==='scenes'&&pkg.config.scenes.some(row=>row?.model==='reunion'))pkg.migrated=true;
  pkg.config=validateConfig(pkg.config);
  return pkg;
}
// Store a normal studio fallback in scenes. A rollback to the previous
// program can still load the complete library, and its ordinary settings writes
// retain the matching media on the owning extension record. Restore only the
// two pinned media sets, without ever shipping the media twice over IPC.
function persistedLibrary(next){
  if(!next.scenes.some(s=>s.reel))return next;
  const extensions=next.extensions.map(r=>({...r}));
  const scenes=next.scenes.map(s=>{
    if(!s.reel)return s;
    const {reel,...rest}=s;
    const owner=extensions.find(r=>r.type==='scenes'&&(r.members?.some(m=>m.id===s.id)||r.reelIds?.includes(s.id)));
    if(!owner)throw Error('未找到互动场景所属的扩展，已停止写入');
    (owner.reelMedia??={})[s.id]=reel;
    return rest;
  });
  return {...next,scenes,extensions};
}
function restoreReels(data){
  const media=new Map();
  for(const record of data.extensions){
    if(record.type!=='scenes'||!record.reelMedia)continue;
    for(const [id,value] of Object.entries(record.reelMedia)){
      if(record.members?.some(m=>m.id===id)||record.reelIds?.includes(id))media.set(id,value);
    }
    delete record.reelMedia;
  }
  return data.scenes.map(row=>{
    if(!media.has(row?.id))return row;
    // A corrupt optional clip must not make unrelated extensions unreadable.
    try{return {...row,reel:require('./studio-config.cjs').validateReel(row,media.get(row.id))};}
    catch{return row;}
  });
}
function extensionStore(dir,{getSites,saveSites,assets,starterScene,starterSkin}){
  // The development gallery exercises all rigs. A shipped installation only
  // starts with the train. Existing imports stay in the user's library.
  const included=starterScene==='train'?defaults.filter(row=>row.id==='train'):defaults;
  const file=path.join(dir,'extensions.json');
  // Each imported library has its own atomic file. Broken or newer library
  // data must never block skin changes or overwrite another library.
  function openLibrary(type,label,validate){
    const store={file:path.join(dir,type+'.json'),rows:[],extensions:[],error:'',validate};
    try{
      const data=JSON.parse(fs.readFileSync(store.file,'utf8'));
      if(!Array.isArray(data.extensions)||data.extensions.some(x=>x.type!==type||typeof x.name!=='string'||
        !Number.isSafeInteger(x.count)||!Number.isSafeInteger(x.at)||!/^[0-9a-f]{64}$/i.test(x.id)))throw Error();
      // A local library may contain multiple packages, each with its own item limit.
      const rows=data[type].map(row=>validate([row])[0]);
      if(new Set(rows.map(row=>row.id)).size!==rows.length)throw Error();
      store.rows=rows;
      store.extensions=data.extensions;
    }catch(e){if(e.code!=='ENOENT')store.error='无法读取'+label+'，已保留原文件。';}
    return store;
  }
  const playlists=openLibrary('playlists','片单库',validatePlaylists);
  const charts=openLibrary('charts','热榜库',rows=>require('./chart-package.cjs').validateCharts(rows));
  let state={extensions:[],scenes:[],skins:[],activeSkin:'default'},error='';
  try{
    const data=JSON.parse(fs.readFileSync(file,'utf8'));
    if(!Array.isArray(data.extensions)||data.extensions.some(x=>!types.includes(x.type)||typeof x.name!=='string'||
      !Number.isSafeInteger(x.count)||!Number.isSafeInteger(x.at)||!/^[\da-f]{64}$/i.test(x.id)))throw Error();
    if(!Array.isArray(data.scenes))throw Error();
    state={extensions:data.extensions,scenes:savedScenes(restoreReels(data)),skins:validateSkins(data.skins||[]),activeSkin:data.activeSkin||'default'};
  }catch(e){if(e.code!=='ENOENT')error='无法读取扩展记录，已保留原文件。';}
  const {starterDefaults,networkDefaults,hasLumiArtwork,lumi,aurora}=require('./skin-config.cjs');
  const lean=starterScene==='train',minimal=starterSkin==='default';
  const includedSkins=minimal?networkDefaults:lean?starterDefaults:skinDefaults;
  // An upgrade must retain the currently applied legacy theme. A fresh
  // install receives it only through the same reviewed flow as other themes.
  if((lean||minimal)&&state.activeSkin===aurora.id&&!state.skins.some(s=>s.id===aurora.id))state.skins.push(aurora);
  if(minimal&&hasLumiArtwork&&state.activeSkin===lumi.id&&!state.skins.some(s=>s.id===lumi.id))state.skins.push(lumi);
  // Keep local imports intact when a publisher reuses an ID. Online artwork
  // lives beside the presets, never inside the JSON exported to older clients.
  function append(local,online=[]){
    const ids=new Set(local.map(row=>row.id));
    return local.concat(online.filter(row=>!ids.has(row.id)));
  }
  function appearance(live=assets?.list()){
    const skins=append(append(includedSkins,state.skins),live?.skins);
    // Do not replace a saved preference when its old bundled artwork is absent.
    const available=skins.some(row=>row.id===state.activeSkin);
    return {skins,activeSkin:available?state.activeSkin:'default',
      ...(minimal&&{minimalSkins:true}),...(minimal&&!available&&state.activeSkin===lumi.id&&{missingSkin:lumi.name})};
  }
  function list(){
    const live=assets?.list(),art={...live?.sceneArt};
    const local=state.scenes.map(({texture,preview,reel,...s})=>{
      delete art[s.id];
      if(texture||preview||reel)art[s.id]={...(texture&&{texture}),...(preview&&{preview}),...(reel&&{reel})};
      return s;
    });
    const scenes=append([...new Map([...included,...local].map(row=>[row.id,row])).values()],live?.scenes);
    const extensions=[...playlists.extensions,...charts.extensions,...state.extensions].map(describe).sort((a,b)=>b.at-a.at);
    const result={...appearance(live),scenes,playlists:playlists.rows,charts:charts.rows,extensions,extensionError:error+playlists.error+charts.error};
    if(live){
      result.pets=live.pets;
      result.sceneArt=art;
      result.invalidAssets=live.invalidAssets;
    }
    if(!live&&Object.keys(art).length)result.sceneArt=art;
    return result;
  }
  let finalizing=false;
  function assertWritable(){
    if(finalizing)throw Error('另一批扩展正在保存，请稍后再试');
  }
  // Only the selected stores can change. Keep their exact previous bytes in
  // memory, including the site store's rotating backup. Never open the vault,
  // session files, browser directories, cookies or unselected libraries here.
  async function transaction(changed,write,restoreSites){
    assertWritable();
    const kinds=new Set(changed);
    if(!kinds.size)return;
    const files=new Set(),prior=state,priorSites=kinds.has('sites')?getSites():null;
    const libraries=[];
    for(const type of kinds){
      const store=libraryOf(type);
      if(store){
        libraries.push({store,rows:store.rows,extensions:store.extensions});
        files.add(store.file);
      }else if(type!=='favorites')files.add(file);
      if(type==='sites')for(const name of ['sites.json','sites.previous.json']){
        files.add(path.join(dir,name));files.add(path.join(dir,name+'.tmp'));
      }
    }
    const read=filePath=>{
      const stat=fs.lstatSync(filePath,{throwIfNoEntry:false});
      if(!stat)return null;
      if(!stat.isFile())throw Error('扩展库路径无效，已停止写入');
      return fs.readFileSync(filePath);
    };
    const backups=Array.from(files,filePath=>[filePath,read(filePath)]);
    try{
      // All JSON stores commit synchronously. Only the final, atomic write
      // through the favorites vault can yield to another renderer action.
      const pending=write();
      if(pending){
        finalizing=true;
        await pending;
      }
    }catch(error){
      finalizing=false;
      state=prior;
      for(const {store,rows,extensions} of libraries)Object.assign(store,{rows,extensions});
      let failed=false;
      if(priorSites&&(restoreSites||!isDeepStrictEqual(getSites(),priorSites))){
        try{(restoreSites||saveSites)(priorSites);}catch{failed=true;}
      }
      for(const [dest,bytes] of backups.reverse()){
        try{
          const current=read(dest);
          if(bytes===null){if(current!==null)fs.unlinkSync(dest);continue;}
          if(current?.equals(bytes))continue;
          const tmp=dest+'.rollback-'+randomUUID();
          try{
            fs.writeFileSync(tmp,bytes,{flag:'wx',mode:0o600});
            fs.renameSync(tmp,dest);
          }catch(e){try{fs.unlinkSync(tmp);}catch{}throw e;}
        }catch{failed=true;}
      }
      if(failed)throw Error('导入失败，部分文件未能还原。请检查磁盘空间和写入权限，再重新打开扩展中心。',{cause:error});
      throw error;
    }finally{finalizing=false;}
  }


  function persist(next,store){
    assertWritable();
    const filePath=store?.file||file;
    const tmp=filePath+'.tmp-'+randomUUID();
    try{
      fs.writeFileSync(tmp,JSON.stringify(store?next:persistedLibrary(next)),{flag:'wx'});
      fs.renameSync(tmp,filePath);
    }catch(e){try{fs.unlinkSync(tmp);}catch{}throw e;}
    if(!store)state=next;
  }
  function applySkin(id){
    if(error)throw Error(error);
    if(!appearance().skins.some(s=>s.id===id))throw Error('未找到该皮肤');
    persist({...state,activeSkin:id});
    return appearance();
  }
  // Ownership lives alongside each library's atomic JSON. A member holds just one
  // previous value, never the previous install's nested history or the raw ZIP.
  const {fingerprint}=require('./extension-package.cjs');
  const libraryOf=type=>type==='playlists'?playlists:type==='charts'?charts:null;
  function extensionRows(type){
    return type==='sites'?getSites():libraryOf(type)?.rows||state[type];
  }
  function stamp(type,row){
    if(type!=='sites')return fingerprint(row);
    // Enabling, moving or hiding a site is independent of its adapter version.
    const {enabled,private:privateSite,group,missingAdapter,...rest}=row;
    return fingerprint(row.adapter?{url:row.url,adapter:row.adapter}:rest);
  }
  function header({members,...record}){return record;}
  function describe(record){
    if(!record.members?.length)return record;
    const previous=record.members.find(m=>m.before)?.before;
    const target=record.siteBundle||(record.members.length===1?record.members[0].target:null);
    let targets;
    if(record.siteBundle){
      // Deleted or invalidated local adapters do not satisfy a store bundle.
      const current=new Map(getSites().map(site=>[site.id,site]));
      targets=record.members.filter(m=>{
        const site=current.get(m.id);
        return site&&!site.missingAdapter&&stamp('sites',site)===m.stamp;
      }).map(m=>m.target);
    }
    return {...header(record),managed:true,target,...(targets&&{targets}),canRollback:!!previous,
      previousVersion:previous?.record?.asset?.releaseVersion||''};
  }
  function switchRecords(type,records,entries,after,before){
    const current=libraryOf(type)?.extensions||state.extensions;
    const owned=new Map();
    for(const r of current)if(r.type===type)for(const m of r.members||[])owned.set(m.id,{r,m});
    const updated=new Set(),next=new Map(records.map(r=>[r.id,{...r,members:[]}]));
    for(const e of entries){
      const fresh=after.find(row=>type==='sites'?(e.existingId?row.id===e.existingId:row.url===e.item.url):row.id===e.item.id);
      const record=next.get(e.extensionId)||(records.length===1?next.values().next().value:null);
      if(!fresh||!record)throw Error('扩展安装清单不完整，请重新检测');
      const {id}=fresh,old=before.find(row=>row.id===id),prior=owned.get(id);
      const member={id,stamp:stamp(type,fresh),target:type==='sites'?'site-'+createHash('sha256').update(e.item.url).digest('hex').slice(0,32):id};
      // Existing personal sites repaired from a package remain in the library
      // after removal. Do not copy user profiles into an adapter's history.
      if(type==='sites'&&old&&fresh.adapter&&(prior?.m.repair||!prior))member.repair=true;
      if(old&&prior&&stamp(type,old)===prior.m.stamp){
        const adapterOnly=type==='sites'&&fresh.adapter;
        member.before={row:adapterOnly?{id,adapter:old.adapter}:old,adapterOnly:!!adapterOnly,
          record:header(prior.r),stamp:prior.m.stamp,target:prior.m.target,repair:prior.m.repair};
      }
      updated.add(id);record.members.push(member);
    }
    const other=[];
    for(const r of current){
      if(r.type!==type){other.push(r);continue;}
      if(!r.members){if(!next.has(r.id))other.push(r);continue;}
      const members=r.members.filter(m=>!updated.has(m.id));
      if(next.has(r.id))next.get(r.id).members.push(...members);
      else if(members.length)other.push({...r,count:members.length,members});
    }
    const result=[...next.values()].map(r=>({...r,count:r.members.length}));
    return [...result,...other];
  }
  function saveRows(type,rows,extensions){
    const store=libraryOf(type);
    if(store){
      persist({[type]:rows,extensions},store);
      Object.assign(store,{rows,extensions});
    }else if(type==='sites'){
      const prior=state;
      persist({...state,extensions});
      try{saveSites(rows);}catch(e){persist(prior);throw e;}
    }else{
      const next={...state,[type]:rows,extensions};
      if(type==='skins'&&!rows.some(row=>row.id===state.activeSkin)&&state.skins.some(row=>row.id===state.activeSkin))
        next.activeSkin='default';
      persist(next);
    }
  }
  function manage(op,id,visible=()=>true){
    if(!['remove','rollback'].includes(op)||typeof id!=='string')throw Error('未知扩展操作');
    const record=[...state.extensions,...playlists.extensions,...charts.extensions].find(r=>r.id===id);
    if(!record?.members?.length)throw Error('找不到可安全管理的扩展记录');
    const {type,members}=record,store=libraryOf(type),failure=store?store.error:error;
    if(failure)throw Error(failure);
    if(op==='rollback'&&!members.some(m=>m.before))throw Error('暂无可回退版本');
    const rows=new Map(extensionRows(type).map(row=>[row.id,row]));
    const saved=(store?.extensions||state.extensions).filter(r=>r!==record);
    const records=new Map(saved.map(r=>[r.id,r]));
    for(const m of members){
      const current=rows.get(m.id);
      if(!current||stamp(type,current)!==m.stamp||type==='sites'&&!visible(current))
        throw Error('资源已被编辑、移除或隐藏。为保护本地修改，本次未写入');
      const previous=op==='rollback'&&m.before;
      if(!previous){
        if(type==='sites'&&m.repair){
          const {adapter,...site}=current;
          rows.set(m.id,site);
        }else rows.delete(m.id);
        continue;
      }
      const {row,record:old}=previous;
      if(row.id!==m.id||old?.type!==type||!/^[0-9a-f]{64}$/.test(old.id))throw Error('历史版本记录无效');
      let restored=row;
      if(type==='sites'){
        const value=previous.adapterOnly?{...current,adapter:row.adapter}:
          {...row,enabled:current.enabled,private:!!current.private,group:current.group||''};
        if(!value.adapter)delete value.adapter;
        [restored]=validateSites([value],ids);
      }else [restored]=validateConfig(configFor(type,[row]))[type];
      if(stamp(type,restored)!==previous.stamp)throw Error('历史版本内容已改变');
      rows.set(m.id,restored);
      const remaining=records.get(old.id)?.members||[];
      records.set(old.id,{...header(old),members:[...remaining,{id:m.id,stamp:previous.stamp,
        target:previous.target,repair:previous.repair}],count:remaining.length+1});
    }
    saveRows(type,[...rows.values()],[...records.values()]);
    return type;
  }
  function reviewed(type,entries,records){
    const store=libraryOf(type),failure=store?store.error:error;
    if(failure)throw Error(failure);
    if(!entries.length)return;
    const before=extensionRows(type);
    let rows;
    if(type==='sites'){
      const sites=before.slice();
      for(const {item,existingId} of entries){
        const at=sites.findIndex(s=>s.id===existingId);
        const [incoming]=validateSites([item],ids);
        if(at<0)sites.push({...incoming,enabled:false});
        else if(incoming.adapter){
          const {missingAdapter,...saved}=sites[at];
          sites[at]={...saved,adapter:incoming.adapter};
        }
        else sites[at]={...incoming,id:sites[at].id,enabled:sites[at].enabled,...(!incoming.group&&sites[at].group&&{group:sites[at].group}),...(sites[at].private&&{private:true})};
      }
      rows=sites;
    }else{
      if(!store&&type!=='skins'&&type!=='scenes')throw Error('不支持此扩展类型');
      const current=new Map(before.map(row=>[row.id,row]));
      for(const {item} of entries)current.set(item.id,store?store.validate([item])[0]:item);
      rows=[...current.values()];
      if(!store)rows=type==='skins'?validateSkins(rows):packagedScenes(rows);
    }
    saveRows(type,rows,switchRecords(type,records,entries,rows,before));
  }


  function install(file,requiredType){
    if(error)throw Error(error);
    if(!/\.zip$/i.test(file))throw Error('请使用 LumiGarden 配置 ZIP');
    const pkg=readExtension(file),{id,type,name,config,migrated}=pkg;
    if(type==='sites'&&pkg.manifest?.version===2&&config.sites.length>1)
      throw Error('请在「扩展中心」点击「导入扩展」逐站预检网站合集');
    if(type==='charts')throw Error('请在「扩展中心」点击「导入扩展」预检热榜包');
    if(type==='playlists')throw Error('请在「扩展中心」点击「导入扩展」预检片单包');
    if(type==='favorites')throw Error('请在「扩展中心」点击「导入扩展」预检影片包');
    if(requiredType&&type!==requiredType)throw Error('场景包和皮肤包请在「扩展中心」点击「导入扩展」');
    const count=config[type].length;
    let changed=0,updatedSites,message;
    const next={...state};
    if(type==='sites'){
      const result=mergeBackup(getSites(),config,ids);
      changed=result.profiles+result.loginUrls;
      if(changed)updatedSites=result.sites;
      message='新增 '+result.added+' 个网站、'+result.profiles+' 套方案，跳过 '+result.skipped+' 套重复配置'+
        (result.loginUrls?'，补充 '+result.loginUrls+' 个登录地址':'');
    }else{
      const noun=type==='scenes'?'场景':'皮肤';
      const lookup=new Map(list()[type].map(row=>[row.id,row]));
      next[type]=state[type].slice();
      for(const entry of config[type]){
        const old=lookup.get(entry.id);
        if(old){
          if(!isDeepStrictEqual(old,entry))throw Error(noun+' ID '+entry.id+' 已被占用，请更改 ID 后重新打包');
        }else{next[type].push(entry);changed++;}
      }
      message='新增 '+changed+' 个'+noun+'，跳过 '+(count-changed)+' 个重复项';
      if(migrated)message+='，旧版四屏场景已改用晴海列车';
    }
    if(changed){
      const previous=state;
      const record={id,type,name,count,at:Date.now(),...packageCredits(pkg)};
      if(type==='scenes'&&config.scenes.some(s=>s.reel))record.reelIds=config.scenes.filter(s=>s.reel).map(s=>s.id);
      persist({...next,extensions:[record,...state.extensions.filter(e=>e.id!==id)]});
      try{if(updatedSites)saveSites(updatedSites);}
      catch(e){persist(previous);throw e;}
    }
    return {name,type,count,status:changed?'installed':'duplicate',message};
  }
  return {list,install,reviewed,manage,applySkin,transaction,assertWritable};
}
module.exports={readLimited,packageCredits,configFor,sampleConfig,validateConfig,buildPackage,readConfig,readExtension,extensionStore};
