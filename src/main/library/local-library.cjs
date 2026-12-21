'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {setImmediate:yieldTurn}=require('node:timers/promises');

const windows=process.platform==='win32';
const keyFor=file=>windows?file.toLowerCase():file;
const html=file=>/\.html?$/i.test(file);
const unavailable='系统安全存储不可用，无法读取或保存本地 HTML 索引。';
const missing='文件已移动、被删除或无法访问，请检查原路径和磁盘连接。';
const invalidLink='不能通过符号链接或目录联接访问本地网页。';
const dataFolder='不能将应用的私有数据目录加入本地 HTML 库。';
const batchSize=24;

// The index is never persisted as plaintext, including during replacement.
// Electron 45 prefers the asynchronous OS key store.
async function storage(safe){
  if(!safe||['basic_text','unknown'].includes(safe.getSelectedStorageBackend?.()))throw Error(unavailable);
  if(safe.isAsyncEncryptionAvailable||safe.encryptStringAsync||safe.decryptStringAsync){
    if(!await safe.isAsyncEncryptionAvailable?.()||!safe.encryptStringAsync||!safe.decryptStringAsync)throw Error(unavailable);
    return {
      encrypt:json=>safe.encryptStringAsync(json),
      decrypt:async bytes=>(await safe.decryptStringAsync(bytes)).result
    };
  }
  if(!safe.isEncryptionAvailable?.()||!safe.encryptString||!safe.decryptString)throw Error(unavailable);
  return {encrypt:json=>safe.encryptString(json),decrypt:bytes=>safe.decryptString(bytes)};
}

function absolute(value){
  if(typeof value!=='string'||!path.isAbsolute(value)||value.includes('\0'))throw Error('请选择本机的完整路径。');
  const file=path.resolve(value);
  if(windows&&(!/^[a-z]:\\/i.test(file)||file.slice(path.parse(file).root.length).includes(':')))throw Error('请选择本地磁盘上的普通文件或文件夹。');
  return file;
}
function under(root,file){
  const rel=path.relative(root,file);
  return rel!=='..'&&!rel.startsWith('..'+path.sep)&&!path.isAbsolute(rel);
}
async function directory(folder){
  const stat=await fs.lstat(folder);
  if(stat.isSymbolicLink())throw Error(invalidLink);
  if(!stat.isDirectory())throw Error('请选择有效的文件夹。');
}
// A previously indexed parent could since have become a junction. Recheck
// each segment on explicit opens, sharing checks only within a refresh.
async function parents(folder,cache){
  const root=path.parse(folder).root;
  let current=root;
  for(const part of folder.slice(root.length).split(path.sep)){
    if(!part)continue;
    current=path.join(current,part);
    if(!cache)await directory(current);
    else{
      if(!cache.has(current))cache.set(current,directory(current));
      await cache.get(current);
    }
  }
}
async function metadata(file,old,cache){
  if(cache!==false)await parents(path.dirname(file),cache);
  const stat=await fs.lstat(file);
  if(stat.isSymbolicLink())throw Error(invalidLink);
  if(!stat.isFile())throw Error(missing);
  await fs.access(file,fs.constants.R_OK);
  const mtime=Math.trunc(stat.mtimeMs);
  if(old&&!old.missing&&old.size===stat.size&&old.mtime===mtime)return old;
  return {id:old?.id||randomUUID(),path:file,size:stat.size,mtime,missing:false,private:old?.private===true};
}
const display=row=>({...row,name:path.basename(row.path)});

async function createLocalLibrary(dir,{safeStorage}={}){
  const root=absolute(dir),file=path.join(root,'local-library.bin');
  let keys,error='',files=new Map(),ids=new Map(),realRoot=root;
  const excluded=address=>under(root,address)||(realRoot!==root&&under(realRoot,address));
  function validHtml(value){
    const address=absolute(value);
    if(!html(address))throw Error('请选择 .html 或 .htm 文件。');
    if(excluded(address))throw Error(dataFolder);
    return address;
  }
  function ensure(){if(error)throw Error(error);}
  try{keys=await storage(safeStorage);}
  catch{error=unavailable;}
  if(!error)try{
    await fs.mkdir(root,{recursive:true});
    realRoot=await fs.realpath(root);
    const index=await fs.lstat(file).catch(e=>{if(e.code!=='ENOENT')throw e;});
    if(index){
      if(!index.isFile()||index.isSymbolicLink())throw Error();
      const data=JSON.parse(await keys.decrypt(await fs.readFile(file)));
      if(data?.version!==1||!Array.isArray(data.files))throw Error();
      for(const row of data.files){
        const address=validHtml(row.path),key=keyFor(address);
        if(typeof row.id!=='string'||!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(row.id)||
          ids.has(row.id)||files.has(key)||!Number.isSafeInteger(row.size)||row.size<0||
          !Number.isFinite(row.mtime)||typeof row.missing!=='boolean'||
          row.private!==undefined&&typeof row.private!=='boolean')throw Error();
        files.set(key,{id:row.id,path:address,size:row.size,mtime:row.mtime,missing:row.missing,private:row.private===true});
        ids.set(row.id,key);
      }
    }
  }catch{
    files.clear();ids.clear();
    error='无法解密或读取本地 HTML 索引，已保留原文件。请检查系统账户和文件权限。';
  }

  let pending=Promise.resolve();
  // Serialise commits, not filesystem walks. The old in-memory snapshot stays
  // available until the encrypted replacement has been written successfully.
  function commit(edit){
    const result=pending.then(async()=>{
      ensure();
      const next=edit(files);
      if(!next)return;
      const temp=file+'.tmp-'+randomUUID();
      let handle,owned=false;
      try{
        const bytes=await keys.encrypt(JSON.stringify({version:1,files:[...next.values()]}));
        if(!(bytes instanceof Uint8Array)||!bytes.length)throw Error();
        handle=await fs.open(temp,'wx',0o600);owned=true;
        await handle.writeFile(bytes);
        await handle.sync();
        await handle.close();handle=null;
        await fs.rename(temp,file);
      }catch{
        if(handle)await handle.close().catch(()=>{});
        if(owned)await fs.unlink(temp).catch(()=>{});
        throw Error('无法安全保存本地 HTML 索引，请检查磁盘空间和写入权限。');
      }
      files=next;
      ids=new Map();
      for(const [key,row] of files)ids.set(row.id,key);
    });
    pending=result.catch(()=>{});
    return result;
  }
  function list(){return Array.from(files.values(),display);}
  function isPrivate(id){return files.get(ids.get(id))?.private===true;}
  async function setPrivate(id,value){
    if(typeof value!=='boolean')throw Error('私人标记无效。');
    await commit(current=>{
      const key=ids.get(id),row=current.get(key);
      if(!row)throw Error('该网页已从本地 HTML 库移除，请重新选择。');
      if(row.private===value)return;
      return new Map(current).set(key,{...row,private:value});
    });
    return list();
  }
  async function add(value){
    ensure();
    const address=validHtml(value),key=keyFor(address);
    let row;
    try{row=await metadata(address,files.get(key));}
    catch(e){throw Error(e.message===invalidLink?invalidLink:missing);}
    await commit(current=>{
      const old=current.get(key);
      if(old&&!old.missing&&old.size===row.size&&old.mtime===row.mtime){row=old;return;}
      if(old)row={...row,id:old.id,private:old.private};
      return new Map(current).set(key,row);
    });
    return display(row);
  }
  async function remove(id){
    let removed=false;
    await commit(current=>{
      const key=ids.get(id);
      if(!key)return;
      const next=new Map(current);
      removed=next.delete(key);
      return next;
    });
    return removed;
  }
  async function resolve(id){
    ensure();
    const key=ids.get(id),old=files.get(key);
    if(!old)throw Error('该网页已从本地 HTML 库移除，请重新选择。');
    let row,reason;
    try{row=await metadata(validHtml(old.path),old);}
    catch(e){
      reason=e.message===invalidLink?invalidLink:missing;
      row=old.missing?old:{...old,missing:true};
    }
    if(old!==row)await commit(current=>current.get(key)===old?new Map(current).set(key,row):null);
    if(reason)throw Error(reason);
    if(ids.get(id)!==key)throw Error('该网页已从本地 HTML 库移除。');
    return old.path;
  }

  async function collect(folder,{signal,progress}={}){
    ensure();
    const snapshot=files,changes=new Map(),checks=new Map(),batch=[];
    const stats={visited:0,scanned:0,found:0,added:0,updated:0,skipped:0,errors:0,missing:0,cancelled:false};
    let last=0;
    function notify(force=false){
      if(!progress||(!force&&Date.now()-last<100))return;
      last=Date.now();progress({...stats});
    }
    // No file contents are read. Limit the number of concurrent lstat/access
    // operations; a scan commits all its changes in one encrypted transaction.
    async function flush(){
      if(!batch.length||signal?.aborted)return;
      const pendingFiles=batch.splice(0);
      const result=await Promise.allSettled(pendingFiles.map(address=>
        metadata(address,snapshot.get(keyFor(address)),folder?false:checks)));
      for(const [i,record] of result.entries()){
        if(signal?.aborted)break;
        const key=keyFor(pendingFiles[i]),old=snapshot.get(key);
        stats.found++;
        let row=record.value;
        if(record.status==='rejected'){
          stats.errors++;
          if(!folder){
            stats.missing++;
            if(!old.missing)row={...old,missing:true};
          }
        }
        if(row&&row!==old&&!changes.has(key)){
          changes.set(key,row);
          if(old)stats.updated++;else stats.added++;
        }else stats.skipped++;
        notify(stats.found===1);
      }
    }
    notify(true);
    if(folder&&!signal?.aborted){
      if(excluded(folder))throw Error(dataFolder);
      try{await parents(folder);}
      catch(e){throw Error(e.message===invalidLink?invalidLink:'无法访问所选目录，请检查磁盘和权限。');}
      const stack=[folder];
      while(stack.length&&!signal?.aborted){
        const at=stack.pop();
        let entries;
        try{
          await directory(at);
          entries=await fs.opendir(at,{bufferSize:128});
        }catch{
          if(at===folder)throw Error('无法读取所选目录，请检查磁盘和权限。');
          stats.errors++;notify();continue;
        }
        stats.visited++;
        try{
          for await(const entry of entries){
            if(signal?.aborted)break;
            stats.scanned++;
            if(entry.isSymbolicLink())stats.skipped++;
            else if(entry.isDirectory()){
              const child=path.join(at,entry.name);
              if(excluded(child))stats.skipped++;else stack.push(child);
            }else if(entry.isFile()&&html(entry.name)){
              batch.push(path.join(at,entry.name));
              if(!stats.found||batch.length===batchSize)await flush();
            }
            if(stats.scanned%512===0){notify();await yieldTurn();}
          }
        }catch(e){
          if(!e.code)throw e;
          stats.errors++;
        }
        notify();
      }
    }else if(!folder){
      for(const row of snapshot.values()){
        if(signal?.aborted)break;
        stats.scanned++;batch.push(row.path);
        if(batch.length===batchSize)await flush();
      }
    }
    await flush();
    stats.cancelled=!!signal?.aborted;
    if(changes.size)await commit(current=>{
      const next=new Map(current);
      let changed=false;
      for(const [key,row] of changes){
        // A concurrent manual add/remove must win over an older walk.
        if(current.get(key)!==snapshot.get(key)){
          if(snapshot.has(key))stats.updated--;else stats.added--;
          stats.skipped++;
          continue;
        }
        next.set(key,row);changed=true;
      }
      return changed?next:null;
    });
    notify(true);
    return stats;
  }
  return {error,list,add,remove,resolve,isPrivate,setPrivate,has:id=>ids.has(id),
    scan:async(folder,options)=>collect(absolute(folder),options),
    refresh:options=>collect(null,options)
  };
}
module.exports={createLocalLibrary};
