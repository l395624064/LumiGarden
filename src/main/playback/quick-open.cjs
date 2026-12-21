'use strict';
const {setTimeout:sleep}=require('node:timers/promises');
const {showSources,theaterSources,matchWithRetries,sameWork}=require('./watch.cjs');

// Only borrow already collected online players from this result set. Never
// run a title search for a failed magnet or save borrowed streams on a card.
function withBackup(item,rows=[]){
  if(!item.magnets?.length||item.episodeSelected||item.accessNote||
    theaterSources(item).some(s=>s.online||s.page&&!s.magnetDetail||s.episode!=null))return {item};
  for(const row of rows){
    if(!row||row.id===item.id||!row.streams?.length||row.accessNote||row.episodeSelected||
      !!row.private!==!!item.private||!sameWork(item,row))continue;
    const sources=theaterSources(row);
    if(sources.some(s=>s.episode!=null))continue;
    const backup=sources.filter(s=>s.online||s.page&&row.streams.some(t=>t.type==='page'&&t.url===s.uri));
    if(!backup.length)continue;
    // Include both origins in the open window's privacy re-check, without
    // modifying either job item or substituting the other film's detail URL.
    const origins=i=>i.sources?.length?i.sources:[{siteId:i.siteId,url:i.url,private:i.private}];
    return {item:{...item,sources:[...origins(item),...origins(row)]},
      backup:backup.map(s=>({...s,originalPage:false}))};
  }
  return {item};
}

// Reserve the selected screen synchronously before opening any companions.
// Repeated clicks are intentionally independent, even for the same card.
const {web,magnetId,pageKey}=require('../library/library.cjs');
const previews=new WeakMap();
function openCards({job,personal,item,others,floats,watch,findSource,begin}){
  // An unrelated shuffle window should neither suppress the tour nor be
  // closed at its end. Reserve only the windows opened by this click.
  const existing=new Set(floats.windows.keys());
  const initial=watch.get().showGuide!==false&&!existing.has(previews.get(floats));
  const limit=initial?Math.min(watch.get().startCount,watch.get().limit-existing.size):1;
  const chosen=[item];
  if(initial){
    const seen=new Set([item.id]);
    const unresolved=[];
    for(const row of others){
      if(chosen.length>=limit)break;
      if(!row||seen.has(row.id))continue;
      seen.add(row.id);
      if(showSources(row).length)chosen.push(row);
      else if(findSource&&row.done!==false&&unresolved.length<limit)unresolved.push(row);
    }
    chosen.push(...unresolved.slice(0,limit-chosen.length));
  }
  const opened=chosen.map(row=>floats.open({job,...withBackup(row,others),personal,keepOpen:row===item,
    lookup:findSource&&!row.episodeSelected&&
    (async signal=>{
      const source=await findSource(row,signal);
      return source&&{...source,id:row.id};
    })}));
  if(initial){
    const ids=[...floats.windows.keys()].filter(id=>!existing.has(id));
    if(ids.length){previews.set(floats,ids[0]);begin(ids);}
  }
  return Promise.allSettled(opened).then(results=>{
    if(results[0].status==='rejected')throw results[0].reason;
    return results.filter(r=>r.status==='fulfilled').length;
  });
}

// Titles alone do not identify a work. Use the same canonical addresses as
// the result merger, including for open windows in other search tabs.
function identities(job,item){
  const keys=[JSON.stringify([job,item.id])];
  if(!item.directRow&&web(item.url))keys.push('url:'+pageKey(item.url));
  for(const stream of item.streams||[])if(web(stream.url))keys.push('url:'+pageKey(stream.url));
  for(const m of item.magnets||[]){const key=magnetId(m.uri);if(key)keys.push('bt:'+key);}
  if(item.code&&item.code!=='未知番号')keys.push('code:'+String(item.code).trim().toUpperCase());
  return keys;
}
// Renderer input is just the ordered card IDs. Resolve every item, setting
// and open-window count from the main process before opening a player.
// The main process owns the pending batch. Ignore stale replies after a
// cancelled search, a renderer reload or a second dialog.
function createCapacityPrompt(emit){
  let pending=null,serial=0;
  function cancel(){pending?.finish(false);}
  function ask({limit,count,signal}){
    cancel();
    if(signal?.aborted)return Promise.resolve({response:0});
    return new Promise(resolve=>{
      const id=++serial;
      function finish(allow,skip){
        if(pending?.id!==id)return;
        pending=null;signal?.removeEventListener('abort',cancel);
        resolve({response:allow===true?1:0,checkboxChecked:allow===true&&skip===true});
        emit('quickCapacity',{id,dismiss:true});
      }
      pending={id,finish};
      signal?.addEventListener('abort',cancel,{once:true});
      emit('quickCapacity',{id,limit,count});
    });
  }
  function decide(value){
    if(pending&&pending.id===value?.id)pending.finish(value.allow,value.skip);
  }
  return {ask,cancel,decide};
}

function createQuickOpen({jobs,floats,watch,favorites,findSource,confirmOverflow}){
  let active,acceptedLimit;
  // Ask only after resolving and deduplicating a playable item. The renderer
  // supplies IDs only and cannot grant itself permission to exceed the plan.
  async function approve(limit,count,signal){
    const answer=await confirmOverflow({
      limit,count,signal
    });
    return answer.response===1?answer:false;
  }
  function cancel(id){
    if(active&&(id===undefined||active.id===id))active.controller.abort();
  }
  async function run({id,itemIds}={}){
    const config=watch.get();
    if(!config.quickOpen)throw Error('请先在设置中启用一键弹出');
    if(id==='favorites')favorites.requireOpen();
    if(active)throw Error('正在弹出影片，请稍候');
    const job=jobs.get(id);
    if(!job||!Array.isArray(itemIds))throw Error('结果页已关闭，请重新打开');
    const rows=new Map(job.items.map(item=>[item.id,item]));
    const ids=new Set(itemIds.filter(key=>rows.has(key)));
    if(floats.windows.size<=config.limit)acceptedLimit=undefined;
    const controller=new AbortController();
    active={id,controller};
    const running=()=>!controller.signal.aborted&&jobs.get(id)===job&&watch.get().quickOpen;
    const openKeys=()=>new Set([...floats.windows.values()].flatMap(f=>
      f.closed||!f.item?[]:identities(f.job,f.item)));
    const seen=new Set();
    let opened=0,already=0,declined=false,lookups=0;
    try{
      const ready=[],unresolved=[],initial=openKeys();
      for(const key of ids){
        const item=rows.get(key),keys=identities(id,item);
        if(keys.some(k=>seen.has(k)))continue;
        keys.forEach(k=>seen.add(k));
        if(keys.some(k=>initial.has(k))||showSources(item).length)ready.push(item);
        else if(item.done!==false&&item.title)unresolved.push(item);
      }
      // Only the admission rate is bounded. Never trim the viewport or evict
      // an existing player to satisfy a suggested speed-test limit.
      batches:for(const queue of [ready,unresolved]){
        const matching=queue===unresolved;
        const deadline=matching?AbortSignal.any([controller.signal,AbortSignal.timeout(job.opts?.board?45000:24000)]):controller.signal;
        for(let i=0;i<queue.length&&running()&&!deadline.aborted;){
          if(job.personal)favorites.requireOpen();
          const batch=queue.slice(i,i+2);
          i+=batch.length;
          const found=await Promise.all(batch.map(async item=>{
            if(!matching)return item;
            lookups++;
            try{
              return await matchWithRetries(config,deadline,async()=>{
                const source=await findSource(item,AbortSignal.any([deadline,AbortSignal.timeout(10000)]));
                if(source&&showSources(source).length)return {...source,id:item.id};
              });
            }catch{/* A failed match should not block another eligible card. */}
          }));
          if(!running())break;
          for(const item of found){
            if(!item||!running())continue;
            if(job.personal)favorites.requireOpen();
            const current=openKeys();
            if(identities(id,item).some(k=>current.has(k))){already++;continue;}
            const limit=watch.get().limit;
            const overflow=floats.windows.size>=limit;
            if(overflow&&acceptedLimit!==limit&&!watch.get().skipQuickWarning){
              const answer=await approve(limit,floats.windows.size,controller.signal);
              if(!running())break batches;
              if(!answer){declined=true;break batches;}
              if(job.personal)favorites.requireOpen();
              if(answer.checkboxChecked)watch.set({skipQuickWarning:true});
              acceptedLimit=limit;
              const latest=openKeys();
              if(identities(id,item).some(k=>latest.has(k))){already++;continue;}
            }
            await floats.open({job:id,item,personal:!!job.personal,quickOverflow:overflow});
            opened++;
          }
          if(!matching&&i<queue.length)
            await sleep(100,null,{signal:controller.signal}).catch(()=>{});
        }
      }
      return {opened,already,declined,lookups,full:floats.windows.size>=watch.get().limit,cancelled:!running()};
    }finally{active=null;}
  }
  return {run,cancel};
}
module.exports={createQuickOpen,openCards,createCapacityPrompt};
