'use strict';
// Imported manifests supply work pages or durable public files, never a
// browser session. Look up the validated playlist in the main process.
function makePlaylistJob({id,playlist},lists) {
  if(typeof id!=='string'||!/^mix-[a-f0-9-]{36}$/.test(id))throw Error('请重新打开片单库');
  const selected=lists.find(p=>p.id===playlist);
  if(!selected)throw Error('片单已更新，请重新选择');
  const items=selected.items.map(({url,title,author,cover,duration},i)=>{
    const {hostname,pathname}=new URL(url);
    const type=/\.m3u8$/i.test(pathname)?'hls':/\.(?:mp4|webm|m4v|mkv|ogv|mov)$/i.test(pathname)?'video':'page';
    return {id:'p'+i,done:true,site:hostname,url,title,author:author||'',cover:cover||'',
      duration:duration?Math.floor(duration/60)+':'+String(Math.floor(duration%60)).padStart(2,'0'):'',
      images:[],tags:[],magnets:[],streams:[{type,url,name:title},...(type==='video'?[{type:'page',url,name:title}]:[])]};
  });
  return {id,opts:{keyword:selected.name,mix:true,playlist:selected.id},items,statuses:[],final:true,scanned:items.length};
}
module.exports={makePlaylistJob};
