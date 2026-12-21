'use strict';
const {officialSite}=require('./platforms.cjs');
const {pageKey}=require('../library/library.cjs');

// Only enrich already identified video pages, never links supplied by the UI.
// The queue and short-lived negative cache are independent of search completion.
function tagQueue(read){
  const pending=new Map(),cache=new Map(),busy=new Set();
  function target(item){
    if(!item?.url||!item.streams?.some(s=>s.type==='page'&&s.url===item.url))return;
    const site=officialSite(item.url);
    if(site&&item.url.startsWith('https://'))return {site,url:item.url,key:pageKey(item.url)};
  }
  function cached(key){
    const entry=cache.get(key);
    if(entry?.until>Date.now())return entry.tags;
    cache.delete(key);
  }
  function apply(item,tags){
    if(!tags?.length)return item;
    const merged=[...new Set([...(item.tags||[]),...tags])];
    return merged.length===item.tags?.length?item:{...item,tags:merged};
  }
  function hydrate(item){
    const info=target(item);
    return info?apply(item,cached(info.key)):item;
  }
  async function load(task){
    const {site,url,key,controller}=task;
    busy.add(site);
    let tags=[];
    try{
      const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(10000)]);
      const result=await read({url,signal});
      if(!signal.aborted)tags=[...new Set(result.filter(t=>typeof t==='string'&&t.length<=70&&t.trim()))].slice(0,30);
    }catch{/* Optional metadata should never hide or fail a result. */}
    finally{
      if(!controller.signal.aborted){
        if(cache.size>=600)cache.delete(cache.keys().next().value);
        cache.set(key,{tags,until:Date.now()+(tags.length?900000:60000)});
      }
      if(pending.get(key)===task)pending.delete(key);
      task.resolve(tags);
      busy.delete(site);
      pump();
    }
  }
  function pump(){
    for(const task of pending.values()){
      if(busy.size>=2)break;
      if(!busy.has(task.site))void load(task);
    }
  }
  async function near(job,itemId){
    const item=job?.items.find(row=>row.id===itemId);
    const info=target(item);
    if(!info)return [];
    let tags=cached(info.key);
    if(!tags){
      let task=pending.get(info.key);
      if(!task){
        task={...info,users:new Set(),controller:new AbortController(),...Promise.withResolvers()};
        pending.set(info.key,task);
      }
      task.users.add(job.id);
      pump();
      tags=await task.promise;
    }
    const index=job.items.findIndex(row=>row.id===itemId&&row.url===item.url);
    if(index<0)return [];
    job.items[index]=apply(job.items[index],tags);
    return tags;
  }
  function cancel(id){
    for(const [key,task] of pending){
      task.users.delete(id);
      if(id!==undefined&&task.users.size)continue;
      pending.delete(key);
      task.controller.abort();
      task.resolve([]);
    }
    if(id===undefined||id==='favorites')cache.clear();
  }
  return {near,hydrate,cancel};
}
module.exports={tagQueue};
