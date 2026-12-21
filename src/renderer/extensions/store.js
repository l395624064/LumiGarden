'use strict';
// Only the desktop process resolves downloads. This view receives public
// metadata. Creative skills are saved externally and never staged for import.
const storeUi=(()=>{
  const names={scenes:'沉浸式场景',skins:'皮肤',sites:'网站库',playlists:'片单库',charts:'豆瓣热榜',skills:'创作 Skill'};
  const storageKey='lumigarden.market.unread.v1',pending={scenes:[],skins:[],sites:[],playlists:[],charts:[],favorites:[]};
  let playlistNotice=false;
  // Do not put the user's private library IDs in browser storage.
  const durable=['scenes','skins','sites','playlists','charts'];
  try{
    const stored=JSON.parse(localStorage.getItem(storageKey));
    playlistNotice=stored?.playlistNotice===true;
    for(const type of durable){
      if(Array.isArray(stored?.[type]))pending[type]=stored[type].filter(id=>typeof id==='string'&&id.length<=128);
    }
  }catch{}
  const visible={},notices=new Map();
  function badge(type){
    const count=pending[type].filter(id=>visible[type]?.has(id)).length;
    const show=count&&(type!=='playlists'||playlistNotice);
    notices.set(type,show?count:0);
    if(!show)storeArrival.cancel(type);
    refreshBadges();
  }
  const painted=new Set();
  function refreshBadges(){
    const labels=new Map();
    for(const [type,count] of notices){
      if(!count)continue;
      for(const target of storeArrival.targets(type)){
        if(!labels.has(target))labels.set(target,[]);
        labels.get(target).push(storeArrival.path(type)+' · '+count+' 项新增内容');
      }
    }
    for(const target of painted)if(!labels.has(target)){
      target.querySelector(':scope > .store-new')?.remove();painted.delete(target);
    }
    for(const [target,lines] of labels){
      let label=target.querySelector(':scope > .store-new');
      if(!label){label=node('span','store-new','NEW');target.append(label);}
      painted.add(target);
      label.title=lines.join('，');
      label.setAttribute('aria-label',label.title);
    }
  }
  function save(){
    const data=Object.fromEntries(durable.map(type=>[type,pending[type]]));
    try{localStorage.setItem(storageKey,JSON.stringify({...data,playlistNotice}));}catch{}
  }
  function installed(result){
    const rows=[],groups=new Map();
    for(const [index,item] of result.results.entries()){
      const {type,resourceIds}=item;
      if(item.status!=='installed'||!Object.hasOwn(pending,type)||!resourceIds?.length)continue;
      rows.push({type,index,source:item.itemIndices?.[0]});
      if(!groups.has(type))groups.set(type,[]);
      groups.get(type).push(...resourceIds);
    }
    for(const [type,ids] of groups){
      pending[type]=[...new Set([...ids,...pending[type]])];
      if(type==='playlists')playlistNotice=true;
      if(type==='favorites'){
        visible.favorites=new Set(pending.favorites);
        badge(type);
      }
    }
    if(groups.size)save();
    return rows;
  }
  function clearLibrary(){
    for(const row of document.querySelectorAll('.store-fresh[data-store-type="favorites"]')){
      row.classList.remove('store-fresh');
      delete row.dataset.storeType;delete row.dataset.storeId;
    }
    pending.favorites=[];
    visible.favorites=new Set();
    badge('favorites');
  }
  function visitPlaylists(){
    if(playlistNotice){playlistNotice=false;save();badge('playlists');}
  }
  function ordered(type,list,key=row=>row.id){
    const rows=Array.from(list),order=new Map(pending[type].map((id,i)=>[id,i]));
    visible[type]=new Set(rows.map(key));badge(type);
    if(!order.size)return rows;
    return rows.sort((a,b)=>(order.get(key(a))??Infinity)-(order.get(key(b))??Infinity));
  }
  function read(type,id){
    if(!pending[type].includes(id))return;
    pending[type]=pending[type].filter(v=>v!==id);
    if(type!=='favorites')save();
    badge(type);
    for(const row of document.querySelectorAll('.store-fresh')){
      if(row.dataset.storeType!==type||row.dataset.storeId!==id)continue;
      if(type==='playlists'||type==='charts'){
        row.querySelector('.store-new')?.remove();
        row.setAttribute('aria-label',type==='charts'?'展开'+row.querySelector('.chart-pack-name').textContent:row.title);
      }
      row.classList.remove('store-fresh');
      delete row.dataset.storeType;delete row.dataset.storeId;
    }
  }
  function mark(row,type,id){
    if(!pending[type].includes(id)||row.dataset.storeId===id)return;
    row.classList.add('store-fresh');
    if(type==='playlists'||type==='charts'){
      row.append(node('span','store-new','NEW'));
      row.setAttribute('aria-label','新增 · '+(row.getAttribute('aria-label')||row.title));
    }
    row.dataset.storeType=type;row.dataset.storeId=id;
    if(type!=='charts')row.addEventListener('click',()=>read(type,id),{once:true,capture:true});
  }

  $('roomTheme').addEventListener('change',event=>read('scenes',event.target.value));
  function open(){}
  function repairSite(){return importPackages();}
  function checkUpdates(){}
  function upgrade(){}
  return {open,ordered,mark,repairSite,checkUpdates,upgrade,read,installed,clearLibrary,visitPlaylists,refreshBadges,isNew:(type,id)=>pending[type].includes(id)};
})();
