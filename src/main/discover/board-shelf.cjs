'use strict';
// Public chart data stays separate from source-search jobs, watch queues and history.
// A renderer is only allowed to request details of a work returned by an opened pack.
function createBoardShelf({boards,readBoard,readDetails,register,now=Date.now}){
  const ids=new Set(boards.map(b=>b.id)),packs=new Map(),extras=new Map(),pending=new Map();
  let run=new AbortController(),local=new Map();
  function installed(rows=[]){
    const next=new Map(rows.map(row=>[row.id,row]));
    // In-flight responses for removed or replaced boards must not repopulate their cache.
    if(local.size)stop();
    for(const key of local.keys())packs.delete(key);
    local=next;
  }
  const valid=(entry,ttl)=>entry&&now()-entry.time<ttl;
  function stop(){
    run.abort();
    run=new AbortController();
    pending.clear();
  }
  function once(key,load){
    if(pending.has(key))return pending.get(key);
    if(pending.size>=12)throw Error('正在读取其他榜单，请稍后重试');
    const signal=run.signal;
    const task=load(signal).catch(error=>{
      if(signal.aborted)return null;
      throw error;
    }).finally(()=>{if(pending.get(key)===task)pending.delete(key);});
    pending.set(key,task);
    return task;
  }
  async function query({op,board,itemId,refresh}={}){
    if(op==='stop'){stop();return;}
    if(!ids.has(board)&&!local.has(board))throw Error('请选择有效的榜单');
    const entry=packs.get(board);
    if(op==='details'){
      const item=!entry?.preview&&entry?.data.items.find(i=>i.id===itemId);
      if(!item)throw Error('请先打开包含这部作品的榜单');
      const old=extras.get(item.id);
      if(!refresh&&valid(old,3600_000)){
        register([old.item]);return old.data;
      }
      return once('film/'+item.id,async signal=>{
        const data=await readDetails({item,signal});
        signal.throwIfAborted();
        const updated={...item,cover:data.cover||item.cover,images:data.images||[]};
        register([updated]);
        if(extras.size>=500)extras.delete(extras.keys().next().value);
        extras.set(item.id,{data,time:now(),item:updated});
        return data;
      });
    }
    const preview=op==='preview';
    if(!preview&&op!=='open')throw Error('无效的榜单操作');
    let data;
    if(!refresh&&valid(entry,600_000)&&(preview||!entry.preview))data=entry.data;
    else data=await once(op+'/'+board,async signal=>{
      const chart=local.get(board);
      const loaded=chart&&!chart.feed?require('../extensions/chart-package.cjs').readPack(chart,preview):
        await readBoard({id:board,preview,signal,...(chart&&{chart})});
      signal.throwIfAborted();
      // A slow preview must never replace a complete, already opened board.
      if(!preview||!packs.has(board)||packs.get(board).preview)
        packs.set(board,{preview,data:loaded,time:now()});
      return loaded;
    });
    if(!data)return null;
    const items=preview?data.items.slice(0,3):data.items;
    register(items);
    return {...data,items};
  }
  return {query,installed};
}
// Only previously registered public catalogue images can reach this loader.
// Keep them out of the user's browser partition, including image cookies.
async function loadPhoto(url,item,signal){
  const source=require('../search/site-config.cjs').services.board;
  const loc=new URL(url);
  if(loc.protocol!=='https:'||loc.username||loc.password||loc.port||
     !/^(?:img\d*|qnmob\d+-sign)$/.test(loc.hostname.split('.')[0])||
     loc.hostname.slice(loc.hostname.indexOf('.')+1)!==source.posterDomain||
     !loc.pathname.startsWith(source.posterPath)||new URL(item.url).origin!==source.origin)
     throw Error('榜单图片来源不符');
  const ses=require('electron').session.fromPartition('public-boards',{cache:false});
  const res=await ses.fetch(url,{credentials:'omit',redirect:'error',
    headers:{Referer:source.origin+'/'},signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])});
  if(!res.ok||!res.body){
    await res.body?.cancel().catch(()=>{});
    throw Error('榜单图片不可用');
  }
  let total=0;
  const chunks=[];
  for await(const chunk of res.body){
    if((total+=chunk.length)>12*1024*1024)throw Error('榜单图片超过大小限制');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
module.exports={createBoardShelf,loadPhoto};

