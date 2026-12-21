'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {buildPage}=require('./export.cjs');
const {magnetId,web}=require('./library.cjs');
const {pageKey}=require('../search/search.cjs');
const {createVault,isEnvelope}=require('../settings/vault.cjs');
const {tagItem}=require('../settings/privacy.cjs');

const title='个人影片库';
const list=x=>Array.isArray(x)?x:[];
function keys(item){
  const result=new Set();
  for(const m of list(item.magnets)){
    const hash=magnetId(m.uri);
    if(hash)result.add('bt:'+hash);
  }
  // A direct row in a resource table can share its page URL with many films.
  // A URL alone is not a unique identity for such rows.
  const suffix=item.directRow?'\n'+item.title:'';
  for(const url of [item.url,...list(item.sources).map(s=>s.url)]){
    if(web(url))result.add('url:'+pageKey(url)+suffix);
  }
  const code=typeof item.code==='string'?item.code.toUpperCase().replace(/[\s_-]/g,''):'';
  if(code&&code!=='未知番号')result.add('code:'+code);
  return result;
}

async function atomic(file,contents){
  const temp=file+'.'+randomUUID()+'.tmp';
  try{
    await fs.writeFile(temp,contents,{flag:'wx'});
    await fs.rename(temp,file);
  }catch(err){
    await fs.unlink(temp).catch(()=>{});
    throw err;
  }
}

async function openFavorites(root,{safeStorage,now=Date.now,onLock=()=>{},visible=()=>true}={}){
  const folder=path.join(root,'favorites');
  await fs.mkdir(folder,{recursive:true});
  const file=path.join(folder,'movies.json'),html=path.join(folder,title+'.html');
  const vault=createVault({safeStorage,sessionFile:path.join(folder,'session.bin'),now});
  let rows=[],warning='',unreadable=false,timer,wasOpen=false;
  function validated(data){
    if(!Array.isArray(data)||!data.every(i=>i&&typeof i.id==='string'&&typeof i.title==='string'&&
      ['magnets','images','sources'].every(k=>Array.isArray(i[k]))&&
      i.magnets.every(m=>m&&typeof m==='object')&&i.sources.every(s=>s&&typeof s==='object')))
      throw Error('收藏数据损坏');
    return data;
  }
  try{
    const data=JSON.parse(await fs.readFile(file,'utf8'));
    rows=validated(isEnvelope(data)?(await vault.open(data))??[]:data);
  }catch(error){
    if(error.code!=='ENOENT'){
      // Leave both the data and the last working HTML untouched.
      unreadable=true;warning='无法读取个人影片库，已保留原文件。';
    }
  }

  const index=new Map();
  function rebuild(){
    index.clear();
    for(const row of rows)for(const key of keys(row))index.set(key,row);
  }
  rebuild();
  function status(){
    let state;
    try{state=vault.status();}
    catch(e){warning=e.message;state=vault.status();}
    if(state.locked){
      const notify=wasOpen;
      wasOpen=false;clearTimeout(timer);timer=null;
      rows=[];index.clear();
      if(notify)onLock(state);
    }else if(state.enabled){
      wasOpen=true;
      if(!timer){
        timer=setTimeout(()=>{timer=null;status();},Math.max(1,state.expiresAt-now()));
        timer.unref();
      }
    }
    return state;
  }
  status();
  function requireOpen(){
    if(unreadable)throw Error(warning);
    if(status().locked)throw Error('个人影片库已锁定，请先输入密码');
  }
  function find(item){
    for(const key of keys(item))if(index.has(key))return index.get(key);
  }
  let queue=Promise.resolve();
  function serial(task){
    const next=queue.then(task);
    queue=next.catch(()=>{});
    return next;
  }
  async function render(){
    if(status().enabled)throw Error('已启用密码保护，不生成明文 HTML。解锁后可手动导出。');
    if(unreadable){await fs.access(html);return html;}
    await atomic(html,await buildPage(title,rows.filter(visible),false,0));
    return html;
  }
  async function refreshHTML(){
    try{await render();warning='';}
    catch{warning='收藏已保存，但 HTML 暂未更新。点击「查看 HTML 文件」可重试。';}
  }
  function refreshPreview(){
    return serial(async()=>{
      if(unreadable||status().enabled)return false;
      await render();
      warning='';
      return true;
    });
  }
  async function commit(next){
    requireOpen();
    const pending=status().enabled?vault.prepare(next):null;
    try{await atomic(file,JSON.stringify(pending?.data??next));}
    catch(e){pending?.discard();throw e;}
    pending?.commit();
    if(status().locked)return;
    rows=next;rebuild();
    if(!pending)await refreshHTML();
  }
  function retag(sites){
    return serial(async()=>{
      if(unreadable||status().locked)return false;
      const next=rows.map(row=>tagItem(row,sites));
      if(next.every((row,i)=>row===rows[i]))return false;
      await commit(next);
      return true;
    });
  }
  function unlock(password){
    return serial(async()=>{
      if(unreadable)throw Error(warning);
      if(!status().locked)return status();
      try{rows=validated(await vault.unlock(password));rebuild();}
      catch(e){if(!vault.status().locked)vault.lock();status();throw e;}
      return status();
    });
  }
  function lock(){
    return serial(()=>{
      try{if(status().enabled)vault.lock();}
      finally{status();}
      return status();
    });
  }
  async function removePreviews(){
    for(const name of await fs.readdir(folder)){
      if(name===path.basename(html)||/^(?:movies\.json|个人影片库\.html)\.[\da-f-]{36}\.tmp$/i.test(name))
        await fs.unlink(path.join(folder,name));
    }
  }
  function protect({oldPassword,newPassword,hours,action}){
    return serial(async()=>{
      requireOpen();
      const enabled=status().enabled;
      if(!['enable','modify','disable'].includes(action)||enabled===(action==='enable'))throw Error('请重新确认收藏保护状态');
      const password=action==='disable'?'':action==='modify'&&newPassword===''?oldPassword:newPassword;
      if(!password&&action!=='disable')throw Error('请填写新密码');
      const pending=await vault.change(oldPassword,password,hours,rows);
      try{
        if(password)await removePreviews();
        requireOpen();
        await atomic(file,JSON.stringify(pending.data));
      }catch(e){
        pending.discard();
        if(!enabled)await refreshHTML();
        throw e;
      }
      clearTimeout(timer);timer=null;warning='';
      wasOpen=!!password;
      try{pending.commit({locked:true});}finally{status();}
      if(!password)await refreshHTML();
      return status();
    });
  }
  function saveRow(item,old){
    // A late detail response may omit an earlier private source, or carry
    // stale flags. Only an explicit site rescan should clear private status.
    const sources=[...list(item.sources)];
    for(const prior of list(old?.sources)){
      const i=sources.findIndex(s=>s.url===prior.url&&(!s.siteId||!prior.siteId||s.siteId===prior.siteId));
      if(i<0)sources.push(prior);
      else sources[i]={...prior,...sources[i],private:prior.private===true||sources[i].private===true};
    }
    return {...item,id:old?.id||randomUUID(),savedAt:old?.savedAt||Date.now(),
      sources,private:item.private===true||old?.private===true||sources.some(s=>s.private===true),
      incomplete:item.done===false,done:true};
  }
  // One vault write for the whole reviewed selection. Preserve existing IDs
  // and never let an imported record unmark private sources.
  function importBatch(items,expected){
    return serial(async()=>{
      requireOpen();
      if(rows!==expected)throw Error('收藏已变化，请重新检测');
      if(!items.length)return;
      const replace=new Map(),added=[],claimed=new Set();
      const byId=new Map(rows.map(r=>[r.id,r]));
      if(byId.size!==rows.length)throw Error('本地收藏标识重复，请先核对影片库');
      for(const {item,existingId} of items){
        const old=byId.get(existingId);
        if(existingId!==undefined&&(!old||replace.has(existingId)))throw Error('收藏已变化，请重新检测');
        if(!visible(item)||old&&!visible(old))throw Error('无法导入隐藏内容');
        // Keep any local privacy provenance. A ZIP never contains a local
        // site ID and must not be able to silently unmark an existing source.
        const retained=old?.sources.filter(s=>s.private)||[];
        if(old?.private&&!retained.length&&web(old.url))retained.push({url:old.url,private:true,derivedPrivateSource:true});
        const saved=saveRow(item,old&&{...old,sources:retained});
        const ids=keys(saved);
        if(!ids.size)throw Error('找不到可保存的作品标识');
        for(const id of ids){
          if(claimed.has(id)||index.has(id)&&index.get(id)!==old)throw Error('影片匹配关系已变化，请重新检测');
          claimed.add(id);
        }
        if(old)replace.set(existingId,saved);
        else added.push(saved);
      }
      await commit(added.concat(rows.map(row=>replace.get(row.id)||row)));
    });
  }
  function set(item,liked){
    const snapshot=structuredClone(item);
    return serial(async()=>{
      requireOpen();
      if(!keys(snapshot).size)throw Error('找不到可保存的作品标识');
      const old=find(snapshot);
      if(!!old===liked)return false;
      await commit(liked?[saveRow(snapshot),...rows]:rows.filter(row=>row!==old));
      return true;
    });
  }
  function finish(items){
    return serial(async()=>{
      if(unreadable||status().locked||!rows.some(row=>row.incomplete))return false;
      const updates=new Map();
      for(const item of items){
        if(!item.done)continue;
        const old=find(item);
        if(old?.incomplete)updates.set(old,saveRow(item,old));
      }
      if(!updates.size)return false;
      await commit(rows.map(row=>updates.get(row)||row));
      return true;
    });
  }
  return {
    title,set,finish,importBatch,retag,refreshPreview,html:()=>serial(render),flush:()=>queue,
    status,protect,lock,unlock,requireOpen,
    list:()=>status().locked?[]:rows,warning:()=>warning,
    marked:items=>status().locked?[]:items.filter(item=>{
      const row=find(item);
      return row&&visible(row);
    }).map(item=>item.id)
  };
}
module.exports={openFavorites,keys};
