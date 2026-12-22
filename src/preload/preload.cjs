'use strict';
const {contextBridge,ipcRenderer,webUtils}=require('electron');

// Older plug-in indexes relied on JavaScript to create the columns in an
// otherwise single-column grid. Keep their own DOM and CSS, and implement
// the controls in this isolated world instead of executing imported code.
function restoreIndex(){
  const grid=document.querySelector('.waterfall');
  const search=document.getElementById('cardSearch'),sort=document.getElementById('sortMode');
  if(!grid||(!search&&!sort&&!document.getElementById('magnet-player-config')))return;
  const cards=[...grid.querySelectorAll('.card')];
  const viewer=document.getElementById('viewer'),preview=viewer?.querySelector('img');
  const filters=[...document.querySelectorAll('[data-filter]')];
  // The exporter stored literal Windows names, including '#' in titles and
  // '%' in filenames derived from URL segments, as relative URL strings.
  function resource(src){
    return src&&!/^(?:[a-z]+:|\/\/)/i.test(src)&&/\/\d+_/.test(src)
      ?src.replace(/%/g,'%25').replace(/#/g,'%23'):src;
  }
  for(const image of grid.querySelectorAll('img[src]')){
    const src=image.getAttribute('src');
    if(src!==resource(src))image.setAttribute('src',resource(src));
  }
  const player=document.getElementById('playerMode');
  if(player){
    player.replaceChildren(new Option('内置播放器','internal',true,true));
    player.disabled=true;
  }
  let active='',columns=0,timer;
  function compare(a,b){
    const [mode,direction]=(sort?.value||'default').split('-');
    const desc=direction==='desc';
    const key=mode==='release'?'release':(mode==='size'||mode==='duration')?mode+(desc?'Max':'Min'):'';
    const av=Number(a.dataset[key])||0,bv=Number(b.dataset[key])||0;
    if(key==='release'&&!!av!==!!bv)return av?-1:1;
    return (desc?bv-av:av-bv)||Number(a.dataset.order)-Number(b.dataset.order);
  }
  function render(resize=false){
    const count=Math.max(1,Math.floor(((grid.clientWidth||document.documentElement.clientWidth)+16)/316));
    if(resize&&columns===count)return;
    columns=count;
    const terms=(search?.value||'').toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const matches=cards.filter(card=>{
      if(active&&!(card.dataset.tags||'').split('|').includes(active))return false;
      const text=(card.dataset.search||card.textContent).toLocaleLowerCase();
      return terms.every(term=>text.includes(term));
    }).sort(compare);
    const lanes=Array.from({length:count},()=>{
      const column=document.createElement('div');
      column.className='waterfall-column';
      return column;
    });
    matches.forEach((card,i)=>lanes[i%count].append(card));
    grid.style.gridTemplateColumns='repeat('+count+',minmax(0,1fr))';
    grid.replaceChildren(...lanes);
  }
  search?.addEventListener('input',()=>render());
  sort?.addEventListener('change',()=>render());
  for(const filter of filters)filter.addEventListener('click',()=>{
    active=filter.dataset.filter;
    for(const button of filters)button.classList.toggle('active',button===filter);
    render();
  });
  grid.addEventListener('click',event=>{
    const src=event.target.closest?.('[data-large]')?.dataset.large;
    if(src&&preview){
      preview.src=resource(src);
      viewer.classList.add('open');
    }
    const button=event.target.closest?.('button[data-copy]');
    if(!event.isTrusted||!button?.dataset.copy)return;
    const field=document.createElement('textarea');
    field.value=button.dataset.copy;
    field.style.cssText='position:fixed;opacity:0;left:0;top:0';
    document.body.append(field);
    field.select();
    let copied=false;
    try{copied=document.execCommand('copy');}finally{field.remove();}
    button.textContent=copied?'已复制':'复制失败';
    setTimeout(()=>{button.textContent='复制';},1200);
  });
  viewer?.addEventListener('click',()=>viewer.classList.remove('open'));
  window.addEventListener('keydown',event=>{if(event.key==='Escape')viewer?.classList.remove('open');});
  window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(()=>render(true),120);});
  render();
}

if(process.argv.includes('--interactive-library')){
  // No application API or IPC listeners in untrusted, opt-in pages. WebRTC
  // can bypass HTTP request filtering, so remove it before any page scripts.
  contextBridge.executeInMainWorld({func:()=>{
    for(const key of ['RTCPeerConnection','webkitRTCPeerConnection','showOpenFilePicker','showDirectoryPicker','showSaveFilePicker']){
      Object.defineProperty(window,key,{value:undefined,configurable:false,writable:false});
    }
  }});
}else if(process.argv.includes('--external-tab')){
  if(location.protocol==='file:'){
    contextBridge.exposeInMainWorld('hunterTheater',true);
    document.addEventListener('DOMContentLoaded',restoreIndex,{once:true});
  }
  document.addEventListener('click',event=>{
    if(!event.isTrusted)return;
    if(location.protocol==='file:'&&event.target.closest?.('.wf-screen')){
      const card=event.target.closest('.wf-card');
      if(!card)return;
      event.preventDefault();event.stopImmediatePropagation();
      const sources=row=>[...row.querySelectorAll('a.wf-play')].slice(0,100).map(a=>({
        uri:a.getAttribute('href')?.slice(0,8192),
        name:a.closest('.wf-row')?.querySelector('.wf-filename')?.textContent?.slice(0,255)
      }));
      const title=row=>row.querySelector('.wf-title')?.textContent?.slice(0,200);
      const more=[...document.querySelectorAll('.wf-card')].filter(row=>row!==card&&row.getClientRects().length&&row.querySelector('a.wf-play'))
        .slice(0,99).map(row=>({title:title(row),links:sources(row).slice(0,5)}));
      ipcRenderer.send('local-screen',title(card),sources(card),more);
      return;
    }
    const play=location.protocol==='file:'&&event.target.closest?.('button[data-play]');
    const link=play||event.target.closest?.('a[href]');
    const uri=link?.getAttribute(play?'data-play':'href')?.trim()||'';
    if(/^(?:magnet(?::|%3a)(?:\?|%3f)|thunder:\/\/)/i.test(uri)&&uri.length<=24576){
      event.preventDefault();event.stopImmediatePropagation();
      const card=location.protocol==='file:' && link.closest(play?'.card':'.wf-card');
      const others=card?[...card.querySelectorAll(play?'button[data-play]':'a.wf-play')].slice(0,100).map(a=>({
        uri:a.getAttribute(play?'data-play':'href')?.slice(0,8192),
        name:play?a.closest('.magnet-item')?.querySelector('[data-copy]')?.title?.slice(0,255)
          :a.closest('.wf-row')?.querySelector('.wf-filename')?.textContent?.slice(0,255)
      })):[];
      ipcRenderer.send('clicked-magnet',uri,others);
    }
  },true);
} else {
  const api={
    packages:arg=>ipcRenderer.invoke('hunter:packages',arg),
    dropPackages:files=>ipcRenderer.invoke('hunter:packages',files.map(f=>webUtils.getPathForFile(f)))
  };
  for(const op of ['apiTools','reviewPackages','manageExtension','portableSettings','faultReport','skin','exportPackage','board','chart','watchSettings','network','externalMagnet','declareAge','retryWebsite','roomFullscreen','tuneScreens','float','quickOpen','quickDecision','shuffle','screenControl','jumpNow','captureFrame','closeFloats','companion','companionControl','showWeb','pageAuthor',
    'siteLogin','localLibrary','protection','protect','unlock','lock',
    'init','privacy','settings','favorite','library','revealLibrary','copyMagnet','saveSites','backupSites','importSites','browser','search','loadMore','webPlayer','pageTags','mixShelf','playlistShelf','captureGroups','restore','cancel','export','abortExport','play','selectFile','pause','stop','reveal','forget','closeResult'])
    api[op]=(value)=>ipcRenderer.invoke('hunter:'+op,value);
  api.listen=callback=>ipcRenderer.on('hunter:event',(_,key,data)=>callback(key,data));
  contextBridge.exposeInMainWorld('LGOfficial',false);
  contextBridge.exposeInMainWorld('lumiGarden',api);
  contextBridge.exposeInMainWorld('hunter',api); // Compatibility with existing desktop clients.
}
