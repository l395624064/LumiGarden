'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {validateSites}=require('./library.cjs');
const {officialSite}=require('../search/platforms.cjs');
const {activateSites,trustedAdapter}=require('../search/site-config.cjs');

const snapshotName=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.json$/;
const maxSnapshot=8*1024*1024;
const searchKey=opts=>JSON.stringify([...['keyword','site','field','genre','region','priority','dedupe','max','limitScope'].map(k=>opts[k]??''),opts.similar?.url||'']);

function siteStore(root,ids){
  const current=path.join(root,'sites.json'),previous=path.join(root,'sites.previous.json');
  const installed=path.join(root,'sites.defaults.txt');
  const host=site=>new URL(site.url).hostname.replace(/^www\./,'').replace(/\.$/,'');
  // A user may already have saved a search or playback subdomain. Keep all
  // their entries unchanged and only compare known official aliases here.
  const siteKey=name=>{
    const platform=officialSite('https://'+name);
    return platform?'official:'+platform:name;
  };
  function parse(file){
    const records=JSON.parse(fs.readFileSync(file,'utf8'));
    // A retired adapter must not trigger recovery of an unrelated library.
    // Invalid claims in an incoming ZIP are still rejected by validateSites.
    if(Array.isArray(records))for(const row of records)if(row&&'object'===typeof row){
      try{trustedAdapter(row);}catch{delete row.adapter;}
    }
    return validateSites(records,ids);
  }
  function save(input){
    const sites=validateSites(input,ids);
    fs.writeFileSync(current+'.tmp',JSON.stringify(sites));
    if(fs.existsSync(current)){
      fs.copyFileSync(current,previous+'.tmp');
      fs.renameSync(previous+'.tmp',previous);
    }
    fs.renameSync(current+'.tmp',current);
    return activateSites(sites);
  }
  // Seed only a genuinely new library. Changes to the adapter catalog or
  // installer presets must never mutate an existing library (including []).
  function initialize(defaults){
    const seen=new Set(),initial=[];
    if(!fs.existsSync(installed)){
      for(const site of defaults){
        const key=siteKey(host(site));
        if(seen.has(key))continue;
        seen.add(key);
        initial.push(site);
      }
    }
    const sites=save(initial);
    if(initial.length)fs.writeFileSync(installed,initial.map(host).join('\n'),{flag:'wx'});
    return {sites,siteRecovery:''};
  }
  function load(defaults=[]){
    if(fs.existsSync(current)){
      let sites;
      try{sites=parse(current);}
      catch(e){
        if(e.code)throw e;
        fs.renameSync(current,current+'.invalid-'+Date.now());
      }
      if(sites)return {sites:activateSites(sites),siteRecovery:''};
    }else if(!fs.existsSync(previous)){
      return initialize(defaults);
    }
    let restored;
    try{restored=parse(previous);}
    catch(e){
      if(e.code && e.code!=='ENOENT')throw e;
      return {sites:save([]),siteRecovery:'网站库文件异常，已保留原文件，请从网站库导入配置'};
    }
    return {sites:save(restored),siteRecovery:'网站库文件异常，已恢复上次保存的配置'};
  }
  return {load,save};
}

function recentSearches(root) {
  const folder=path.join(root,'results'),index=path.join(root,'history.json');
  fs.mkdirSync(folder,{recursive:true});
  const filename=id=>path.join(folder,id+'.json');
  let rows=[],indexDamaged=false;
  if(fs.existsSync(index)){
    try {
      const parsed=JSON.parse(fs.readFileSync(index,'utf8'));
      if(!Array.isArray(parsed))throw Error('记录格式不正确');
      rows=parsed.filter(r=>typeof r?.keyword==='string' && r.opts?.keyword===r.keyword).slice(0,10)
        .map(r=>{
          const id=typeof r.id==='string'&&snapshotName.test(r.id+'.json')?r.id:randomUUID();
          return {...r,id,cached:fs.existsSync(filename(id))};
        });
    }catch(e){
      if(e.code)throw e;
      indexDamaged=true;
      fs.renameSync(index,index+'.invalid-'+Date.now());
    }
  }
  function prune(){
    const keep=new Set(rows.map(r=>r.id+'.json'));
    for(const name of fs.readdirSync(folder)){
      if(snapshotName.test(name)&&!keep.has(name))fs.rmSync(path.join(folder,name),{force:true});
    }
  }
  function commit(next){
    fs.writeFileSync(index+'.tmp',JSON.stringify(next));
    fs.renameSync(index+'.tmp',index);
    rows=next;
    prune();
    return rows;
  }
  if(!indexDamaged)prune();
  return {
    list:()=>rows,
    forget:id=>commit(id?rows.filter(r=>r.id!==id):[]),
    async remember(job){
      const {opts,items,scanned}=job;
      // A restored snapshot has no live cursor or web session.
      const statuses=job.statuses.map(s=>s.message==='可继续加载'?{...s,message:'上次已读'}:s);
      const origins=[...new Set(items.flatMap(item=>(item.sources||[]).map(source=>source.siteId)).filter(Boolean))];
      const row={id:randomUUID(),keyword:opts.keyword,opts,at:Date.now(),count:items.length,cached:false,origins};
      const data=JSON.stringify({items,scanned,statuses});
      if(Buffer.byteLength(data)<=maxSnapshot){
        await fs.promises.writeFile(filename(row.id)+'.tmp',data,{flag:'wx'});
        fs.renameSync(filename(row.id)+'.tmp',filename(row.id));
        row.cached=true;
      }
      return commit([row,...rows.filter(r=>searchKey(r.opts)!==searchKey(opts))].slice(0,10));
    },
    async restore(id){
      const row=rows.find(r=>r.id===id);
      if(!row?.cached)throw Error('本条记录只保留了搜索条件，请重新搜索');
      try{
        const raw=await fs.promises.readFile(filename(row.id),'utf8');
        const {items,scanned,statuses}=JSON.parse(raw);
        if(!Array.isArray(items)||items.length!==row.count||!Array.isArray(statuses)
          ||!items.every(it=>it?.id&&Array.isArray(it.magnets)&&Array.isArray(it.images)))throw Error();
        return {items,scanned,statuses,opts:row.opts,final:true,savedAt:row.at};
      }catch{throw Error('上次结果已损坏或被移除，已填入原来的搜索条件');}
    }
  };
}

function mergeBackup(sites,backup,ids){
  if(!['lumigarden-sites','magnet-hunter-sites'].includes(backup?.format)||backup.version!==1||!Array.isArray(backup.sites))
    throw Error('请选择桌面版导出的网站库 JSON 文件');
  const incoming=validateSites(backup.sites,ids);
  const result=structuredClone(sites);
  const key=p=>JSON.stringify([p.search,p.recent||'',[...p.templates].sort(),[...p.include].sort(),[...p.exclude].sort(),p.selectors,p.wait,p.autoRules]);
  let added=0,profiles=0,skipped=0,loginUrls=0;
  for(const site of incoming){
    let entry=result.find(s=>s.url===site.url);
    if(!entry){
      entry={...site,id:randomUUID(),enabled:false,profiles:[]};
      result.push(entry);added++;
    }else if(site.loginUrl&&!entry.loginUrl){
      entry.loginUrl=site.loginUrl;loginUrls++;
    }
    for(const p of site.profiles){
      if(entry.profiles.some(cur=>key(cur)===key(p))){skipped++;continue;}
      let name=p.name,n=1;
      while(entry.profiles.some(cur=>cur.name===name))name=p.name+' ('+(++n)+')';
      entry.profiles.push({...p,id:randomUUID(),name});profiles++;
    }
  }
  return {sites:result,added,profiles,skipped,loginUrls};
}

function exportSelection(items,ids){
  if(!Array.isArray(ids)||!ids.length)throw Error('当前筛选没有可导出的作品');
  const byId=new Map(items.map(item=>[item.id,item]));
  const selected=Array.from(new Set(ids),id=>byId.get(id));
  if(selected.includes(undefined))throw Error('结果已变化，请重新选择导出');
  return selected;
}
module.exports={siteStore,recentSearches,mergeBackup,exportSelection};
