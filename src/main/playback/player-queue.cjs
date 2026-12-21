'use strict';
const {randomUUID}=require('node:crypto');
const {showSources}=require('./watch.cjs');
const {sourceSite}=require('../settings/privacy.cjs');

// Personal playlists are temporary playback grants, never search jobs. Browsing
// a second list must not break seeking, retries or auto-next on the first one.
function createPlayerQueue({requireOpen,hidden,sites,installed,quality=()=>'720'}) {
  let browsing,playing,epoch=0;
  function clear(){
    const active=playing?.id;
    epoch++;
    browsing=playing=null;
    return active;
  }
  function allowed(item){
    if(!hidden())return true;
    return !item.private && ![item,...(item.sources||[]),...(item.streams||[])]
      .some(source=>source.private||sourceSite(source,sites())?.private);
  }
  function begin(){return ++epoch;}
  function load(ticket,rows,fileId){
    requireOpen();
    if(ticket!==epoch)throw Error('片单已切换，请重新选择');
    const items=[],list=[];
    const target=quality();
    let skipped=0;
    for(const row of rows){
      if(!allowed(row))continue;
      const sources=showSources(row,target==='auto'?'720':target,installed());
      if(!sources.length){skipped++;continue;}
      const id=items.length+1;
      list.push({id,title:row.title||sources[0].name||'未命名影片',sources});
      items.push({id,streams:row.streams||[],magnets:row.magnets||[]});
    }
    browsing={id:'playlist:'+randomUUID(),fileId,items};
    return {id:browsing.id,fileId,items:list,skipped};
  }
  function get(id){
    requireOpen();
    const job=[browsing,playing].find(job=>job&&job.id===id);
    if(!job)throw Error('播放列表已失效，请重新选择');
    return job;
  }
  function activate(id){
    playing=get(id);
    return playing;
  }
  return {begin,load,get,activate,clear,detach(){playing=null;},
    contains:fileId=>[browsing,playing].some(job=>job&&job.fileId===fileId)};
}
module.exports={createPlayerQueue};
