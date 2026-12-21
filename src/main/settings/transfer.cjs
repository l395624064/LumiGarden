'use strict';
const {randomUUID,createHash}=require('node:crypto');
const path=require('node:path');
const {packageCredits,readExtension,validateConfig,configFor}=require('../extensions/extensions.cjs');
const {fingerprint}=require('../extensions/extension-package.cjs');
const {movie,sensitive}=require('../extensions/movie-package.cjs');
const {keys}=require('../library/favorites.cjs');
const {tagItem,sourceSite}=require('./privacy.cjs');
const {exportSelection}=require('../library/records.cjs');

function snapshot(type,{pool,sites,favorites}){
  if(type==='sites')return sites;
  if(type==='favorites'){favorites.requireOpen();return favorites.list();}
  if(!['scenes','skins','playlists','charts'].includes(type))throw Error('未知类型');
  const all=pool.list();
  if(type!=='scenes')return all[type];
  return all.scenes.map(s=>({...s,...all.sceneArt?.[s.id]}));
}
function identity(type,row,local=false){
  if(type==='favorites')return [...keys(row)];
  if(type!=='sites')return [row.id];
  const u=new URL(row.url);u.hash='';
  // Only a verified adapter may match an earlier entry by a domain alias.
  // Generic user exports retain their full URL identity.
  const ref=(local||row.adapter)&&require('../search/site-config.cjs').binding(u);
  return ref?[u.href,ref.item]:[u.href];
}
function content(type,row){
  if(type==='sites'){
    const {private:local,missingAdapter,...site}=row;
    if([site.url,site.loginUrl,...site.profiles.flatMap(p=>[p.search,p.recent])].some(v=>v&&sensitive(v)))
      throw Error('网站配置包含授权参数，请先移除');
    return validateConfig(configFor(type,[site])).sites[0];
  }
  return type==='favorites'?movie(row):row;
}
function title(row){return row.title||row.name;}
function itemNote(type,row){
  if(type==='sites')return new URL(row.url).hostname+' · '+row.profiles.length+' 套方案';
  if(type==='favorites')return row.sources?.[0]?.name||row.author||'影片';
  if(type==='charts')return (row.feed?'动态榜单，联网读取':row.items.length+' 部')+' · '+row.id;
  if(type==='playlists')return row.items.length+' 部 · '+new Set(row.items.map(i=>new URL(i.url).hostname)).size+' 个来源 · '+row.id;
  if(type==='scenes')return row.id+' · '+row.screens+' 屏';
  return row.id;
}
// Local collections need not fit the JSON budget of a single exported ZIP.
function revision(rows){
  const hash=createHash('sha256');
  for(const row of rows)hash.update(JSON.stringify(row)).update('\n');
  return hash.digest('hex');
}
function tagged(row,sites){
  const item=tagItem(row,sites);
  // A package may omit the main page in sources, or contain only an
  // unrelated public source. Preserve the main site's privacy on retag.
  const site=sourceSite({url:row.url},sites);
  if(site?.private&&item.sources?.length&&!item.sources.some(s=>s.private&&s.url===row.url)){
    return {...item,private:true,sources:[...item.sources,{url:row.url,siteId:site.id,private:true,derivedPrivateSource:true}]};
  }
  return item;
}
function createTransfer({pool,getSites,getFavorites,restoreSites,visible=()=>true}){
  let pending,expiry;
  function clear(){pending=null;clearTimeout(expiry);}
  function rows(type){
    return snapshot(type,{pool,sites:getSites(),favorites:getFavorites()});
  }
  const privateItem=(type,row)=>type==='favorites'&&!row.private?tagged(row,getSites()):row;
  const allowed=(type,row)=>visible(privateItem(type,row));
  function options(type){
    return rows(type).map(row=>privateItem(type,row)).filter(visible)
      .map(row=>({id:row.id,name:title(row),note:itemNote(type,row),private:!!row.private}));
  }
  function selected(type,ids){
    const all=rows(type),current=all.filter(row=>allowed(type,row));
    if(!current.length)throw Error('暂无可导出项目');
    if(new Set(all.map(row=>row.id)).size!==all.length)throw Error('本地标识重复，请先核对所选项目');
    const picked=ids===undefined?current:exportSelection(current,ids);
    return configFor(type,picked.map(row=>content(type,row)));
  }
  // Only the main process obtains these paths from the verified catalog.
  // Bind the actual staged bytes to the expected digest even on a cache hit.
  function stageCatalog(file){
    const match=/^([a-f0-9]{64})\.zip$/.exec(path.basename(file));
    if(!match)throw Error('商城资源缓存路径无效');
    return stage([file],undefined,match[1]);
  }
  function stage(files,required,expectedHash,displayNames=[]){
    clear();
    if(!Array.isArray(files)||!files.length||files.length>64)throw Error('每批请选择 1 到 64 个 ZIP 包');
    const packages=[],report=[],baseline=new Map(),lookups=new Map(),items=[];
    let volume=0;
    // Charge failed files too, before allocating or inflating. Normalized
    // configuration size alone cannot bound invalid files or extra whitespace.
    const budget=label=>{
      let available=128*1048576;
      return size=>{
        if(size>available)throw Error('本批 ZIP '+label+'超过 128 MiB，请分批导入');
        available-=size;
      };
    };
    const limits={expectedHash,beforeRead:budget('文件总量'),beforeInflate:budget('展开总量')};
    for(const file of files){
      try{
        if(!Buffer.isBuffer(file)&&(typeof file!=='string'||!/\.zip$/i.test(file)))throw Error('请选择 ZIP 文件');
        const pkg=readExtension(file,limits),{type,name,config}=pkg;
        if(required&&required!==type)throw Error('其他类型的包请在「扩展中心」点击「导入扩展」');
        volume+=Buffer.byteLength(JSON.stringify(config));
        if(volume>96*1048576)throw Error('本批内容过大，请分批导入');
        if(!lookups.has(type)){
          const existing=rows(type);
          const lookup=new Map();
          if(new Set(existing.map(row=>row.id)).size!==existing.length)throw Error('本地标识重复，请先核对后再检测');
          for(const row of existing){
            const owner={original:row,latest:row};
            for(const id of identity(type,row,true))lookup.set(id,lookup.has(id)?null:owner);
          }
          lookups.set(type,lookup);baseline.set(type,revision(existing));
        }
        // A film may have several keys. Keep every alias bound to the
        // same owner across packages, but publish none of a rejected ZIP.
        const lookup=lookups.get(type),batch=new Map(),latest=new Map(),group=[];
        for(const row of config[type]){
          if(type==='sites')content(type,row);
          const ids=identity(type,row);
          const matches=new Set(ids.map(key=>batch.get(key)??lookup.get(key)));
          matches.delete(undefined);
          if(!ids.length||matches.has(null)||matches.size>1)throw Error('一项匹配多条记录，请拆分或修正后再试');
          const owner=matches.values().next().value||{};
          const old=latest.get(owner)||owner.latest;
          if(!allowed(type,row)||old&&!allowed(type,old))throw Error('存在被隐藏的私人内容，请先解除隐藏后再检测');
          const compare=old&&content(type,old);
          const status=!compare?'new':fingerprint(compare)===fingerprint(row)?'same':'conflict';
          if(type==='scenes'&&status==='conflict'&&require('../extensions/scene-config.cjs').defaults.some(s=>s.id===row.id))
            throw Error('请为自定义场景设置不同于内置场景的 id');
          const changes=status==='conflict'?Array.from(new Set([...Object.keys(compare),...Object.keys(row)]))
            .filter(key=>fingerprint(compare[key]??null)!==fingerprint(row[key]??null)):[];
          const index=items.length+group.length;
          group.push({index,pkg:packages.length,type,item:row,ids,owner,summary:{index,type,package:name,
            name:title(row),note:itemNote(type,row),status,original:old?title(old):'',changes}});
          for(const key of ids)batch.set(key,owner);
          latest.set(owner,row);
        }
        for(const [key,owner] of batch)lookup.set(key,owner);
        for(const [owner,row] of latest)owner.latest=row;
        items.push(...group);packages.push({...pkg,order:report.length});
        report.push({name,type,count:0,status:'duplicate',message:'保留原版，未写入'});
      }catch(e){report.push({name:typeof file==='string'?path.basename(file):displayNames[report.length]||'ZIP',status:'error',count:0,
        message:typeof e.code==='string'&&e.path?'无法读取所选 ZIP 文件':e.message});}
    }
    const token=randomUUID();
    pending={token,items,packages,baseline,report};
    expiry=setTimeout(clear,10*60000);expiry.unref();
    const assets=packages.flatMap((pkg,i)=>pkg.manifest?.version===2?
      [{index:items.find(e=>e.pkg===i).index,type:pkg.type,name:pkg.name,...packageCredits(pkg)}]:[]);
    return structuredClone({token,...(assets.length&&{assets}),items:items.map(i=>i.summary),errors:report.filter(r=>r.status==='error')});
  }
  async function confirm({token,choices,cancel}){
    if(!pending||pending.token!==token)throw Error('检测已过期，请重新选择压缩包');
    const {items,baseline,packages,report}=pending;
    clear();
    if(cancel)return null;
    if(!Array.isArray(choices)||items.length!==choices.length||
      items.some(({summary},i)=>!['keep',summary.status==='new'?'add':'replace'].includes(choices[i])))
      throw Error('请逐项确认处理方式');
    // Resolve all choices before writing any store. A skipped intermediate
    // movie cannot give a later record permission to overwrite a local one.
    const plans=new Map();
    for(const incoming of items){
      if(choices[incoming.index]==='keep')continue;
      const {type,owner,item,ids,pkg}=incoming,old=owner.original;
      if(!plans.has(type)){
        const current=rows(type);
        if(revision(current)!==baseline.get(type))throw Error('本地内容已变化，请重新检测');
        plans.set(type,{current,changes:new Map()});
      }
      const {changes}=plans.get(type);
      if(old&&!allowed(type,old)||!allowed(type,item))throw Error('无法导入隐藏内容');
      const chosen=changes.get(owner);
      const links=chosen?.links||new Set(old?identity(type,old,true):[]);
      if(links.size&&!ids.some(k=>links.has(k)))throw Error('影片匹配关系已变化，请重新检测');
      if(chosen&&fingerprint(chosen.item)===fingerprint(item))continue;
      ids.forEach(k=>links.add(k));
      changes.set(owner,{item,existingId:old?.id,pkg,links,index:incoming.index});
    }
    const installed=pool.list().extensions;
    for(const [type,{changes}] of plans){
      for(const [owner,entry] of changes){
        // Replacing a site without a group preserves its local group on disk.
        if(type==='sites'&&owner.original?.group&&!entry.item.group)
          entry.item={...entry.item,group:owner.original.group};
        const pkg=packages[entry.pkg],{asset:incoming,siteBundle}=packageCredits(pkg);
        // A confirmed replacement may adopt an identical old single-site
        // adapter into a collection. Keeping it leaves its ownership intact.
        const update=siteBundle?!installed.some(e=>e.id===pkg.id&&e.targets?.includes(
          'site-'+createHash('sha256').update(entry.item.url).digest('hex').slice(0,32))):
          incoming&&installed.some(e=>e.type===type&&e.asset?.packageId===incoming.packageId&&e.asset.releaseVersion!==incoming.releaseVersion);
        if(!update&&owner.original&&fingerprint(content(type,owner.original))===fingerprint(entry.item))changes.delete(owner);
        else if(type==='favorites')entry.item=tagged(entry.item,getSites());
      }
    }
    const writes=[];
    for(const [type,{current,changes}] of plans){
      if(!changes.size)continue;
      if(revision(rows(type))!==baseline.get(type))throw Error('本地内容已变化，请重新检测');
      const records=new Map();
      for(const e of changes.values()){
        const {id,name,order}=packages[e.pkg];
        const result=report[order];
        result.resourceIds??=[];result.itemIndices??=[];
        result.status='installed';result.count++;result.message='已写入 '+result.count+' 项';
        e.extensionId=id;
        records.set(id,{id,type,name,count:result.count,at:Date.now(),...packageCredits(packages[e.pkg])});
      }
      writes.push({type,entries:[...changes.values()],records:[...records.values()],current});
    }
    if(writes.length){
      const vault=writes.find(row=>row.type==='favorites');
      await pool.transaction(writes.map(row=>row.type),()=>{
        for(const {type,entries,records} of writes){
          if(type!=='favorites')pool.reviewed(type,entries,records);
        }
        if(vault)return getFavorites().importBatch(vault.entries,vault.current);
      },restoreSites);
    }
    // IDs for sites and favorites are local, not ZIP identities. Resolve them
    // only after commit and recheck visibility (the vault may now be locked).
    for(const [type,{changes}] of plans){
      if(!changes.size)continue;
      let saved;
      if(type==='sites'||type==='favorites'){
        saved=new Map();
        const current=type==='sites'?getSites():getFavorites().list();
        for(const row of current)for(const key of identity(type,row,true))saved.set(key,row);
      }
      for(const entry of [...changes.values()].sort((a,b)=>a.index-b.index)){
        const row=saved?items[entry.index].ids.map(key=>saved.get(key)).find(Boolean):entry.item;
        if(!row||!allowed(type,row))continue;
        const result=report[packages[entry.pkg].order];
        result.resourceIds.push(row.id);
        result.itemIndices.push(entry.index);
        if(type==='playlists')result.playlistIds=result.resourceIds;
      }
    }
    return report;
  }
  return {options,selected,stage,stageCatalog,confirm,clear};
}
module.exports={createTransfer};
