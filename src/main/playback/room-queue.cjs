'use strict';

// Keep pending titles separate from occupied slots. A single screen finishing
// must not interrupt the other screens, or show a title twice at once.
function roomQueue(items,capacity,mode='sequence'){
  if(!Number.isInteger(capacity)||capacity<1||!items.length)throw Error('请选择影片与播放位置');
  if(!['sequence','loop','timed'].includes(mode))throw Error('播放方式无效');
  const active=items.slice(0,capacity),waiting=items.slice(active.length);
  function ended(slot){
    if(!Number.isInteger(slot)||slot<0||slot>=active.length)return;
    if(mode==='sequence'&&waiting.length){
      waiting.push(active[slot]);
      active[slot]=waiting.shift();
    }
    return active[slot];
  }
  function advance(){
    if(waiting.length){
      waiting.push(...active);
      active.splice(0,active.length,...waiting.splice(0,active.length));
    }
    return active;
  }
  return {active,waiting,ended,advance};
}
// The same result ID may occur on different search tabs. Bind the picker
// to main-process window IDs and only accept the entries still open at start.
function roomWindows(windows,ids,allowed,locked){
  const rows=new Map();
  for(const key of new Set(ids??windows.keys())){
    const f=windows.get(key);
    if(!f?.item||f.closed||!f.sources?.length||f.personal&&locked||!allowed(f.item))continue;
    const page=f.sources[f.index];
    // A theater window may already have selected a particular episode or
    // fallen back to an original page that was not in the result's streams.
    const item=page?.page?{...f.item,magnets:[],streams:[{type:'page',url:page.uri,name:page.name}]}:f.item;
    rows.set(key,{item,personal:!!f.personal});
  }
  return rows;
}
module.exports={roomQueue,roomWindows};
