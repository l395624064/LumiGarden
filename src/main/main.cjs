'use strict';
const {app,BrowserWindow,ipcMain,dialog,shell,protocol,Menu,Tray,clipboard,session,safeStorage,powerMonitor}=require('electron');
const fs=require('node:fs'),path=require('node:path');
const command=process.argv.findIndex(s=>s==='--lg'||s==='--mh');
if(command!==-1){
  let code=0;
  try{console.log(require('./cli.cjs').runCli(process.argv.slice(command+1)));}
  catch(e){console.error(e.message);code=1;}
  app.exit(code);
  return;
}
const {extensionStore,buildPackage,configFor}=require('./extensions/extensions.cjs');
const {manualSections}=require('./manual.cjs');
const {pathToFileURL}=require('node:url');
const {browserHost}=require('./browser/browser.cjs');
const {createWebPlayer}=require('./playback/web-player.cjs');
const {mixPlayer}=require('./playback/embed-source.cjs');
const {tagQueue}=require('./search/tag-queue.cjs');
const {readPageTags,readPageAuthor}=require('./search/page-tags.cjs');
const {createShowWeb}=require('./playback/show-web.cjs');
const {openCards,createQuickOpen,createCapacityPrompt}=require('./playback/quick-open.cjs');
const {siteLogins}=require('./browser/site-login.cjs');
const {templates}=require('./search/crawler.cjs');
const {validateSites,magnetId,streamList}=require('./library/library.cjs');
const {createImages}=require('./search/images.cjs');
const {preferences,copyMagnet}=require('./settings/preferences.cjs');
const {openFavorites}=require('./library/favorites.cjs');
const {readLocalPlaylist}=require('./library/local-playlist.cjs');
const {createPlayerQueue}=require('./playback/player-queue.cjs');
const {createLocalLibrary}=require('./library/local-library.cjs');
const {runSimilar}=require('./search/similar.cjs');
const {runSearch}=require('./search/search.cjs');
const {exportLibrary}=require('./library/export.cjs');
const {createPlayer,loadTorrent}=require('./playback/player.cjs');
const {playbackInput}=require('./search/links.cjs');
const {publicRequest}=require('./playback/video-source.cjs');
const {createFloats}=require('./playback/floats.cjs');
const {watchPrefs,selectEpisode,sourcesFor,showSources,recentState,sameWork}=require('./playback/watch.cjs');
const {roomQueue,roomWindows}=require('./playback/room-queue.cjs');
const {tagItem,sourceSite}=require('./settings/privacy.cjs');
const boardLabel=require('./search/site-config.cjs').services.board.label;
const {boards:registeredBoards,readBoard}=require('./discover/douban.cjs');
const {siteStore,recentSearches,mergeBackup,exportSelection}=require('./library/records.cjs');

const smoke=false;
const check=process.argv.includes('--verify-runtime');
if(smoke&&!process.argv.includes('--scene-test'))app.disableHardwareAcceleration();
if(smoke&&process.argv.includes('--scene-test'))app.commandLine.appendSwitch('enable-unsafe-swiftshader');
if(smoke||check)app.setPath('userData',fs.mkdtempSync(path.join(app.getPath('temp'),'mh-smoke-')));
else {
  app.setPath('userData',path.join(app.getPath('appData'),'LumiGarden-Source'));
}
const dataDir=app.getPath('userData');
fs.mkdirSync(dataDir,{recursive:true});
protocol.registerSchemesAsPrivileged([{scheme:'mhimg',privileges:{standard:true,secure:true}}]);
const {defaults,samples}=require('./search/defaults.cjs');
const ids=templates.map(t=>t.id);
const store=siteStore(dataDir,ids);
let ui=path.join(__dirname, '../renderer/index.html');
const base=global.lumiHost?.base||path.resolve(__dirname,'../..');
const pkg=require(path.join(base,'package.json'));
const {version:frameworkVersion,lumiPatch=0}=require('../../package.json');
const currentVersion=frameworkVersion+(lumiPatch?'.'+String(lumiPatch).padStart(3,'0'):'');
let win,tray,browser,logins,player,images,exporting,selectedFile,floats,companion,tags,tagSession,webPlayer,webScreens,shuttingDown=false;
// Personal declarations never enter settings, site packages or search history.
const declarations=new Set();
const watch=watchPrefs(dataDir);
let lastPlayerMagnet='';
const jobs=new Map(),controllers=new Map(),outputs=new Set(),waiting=[],searchOrigins=new Map();
// Pagination state contains raw profile objects and unconsumed rows. Keep it
// in the main process only, for the lifetime of each live results tab.
const continuations=new WeakMap();
const prefs=preferences(dataDir);
const network=require('./settings/network.cjs').networkTools(undefined,
  ()=>({...watch.get(),preferences:prefs.get()}));
let active=0;
let sites,history,favorites,siteRecovery='';
let localIndex,localScan,libraryEpoch=0;
let roomEpoch=0,screening=null;
// Both views can stay mounted, and both number their first slot 1. Share
// one webview admission gate, but never reuse the other view's slot.
const roomWeb={
  open:arg=>webScreens.open({...arg,id:'room:'+arg.id,onEnded:()=>{
    if(!shuttingDown)roomControl({id:arg.id,seq:arg.seq,cmd:'ended'});
  }}),
  action:arg=>webScreens.action({...arg,id:'room:'+arg.id}),
  close:id=>webScreens.close('room:'+id)
};
function roomControl(arg){
  if(arg.cmd==='roomProgress'||arg.cmd==='roomVolume'){
    const target=companion.windows.get(arg.id);
    if(!target?.web||target.seq!==arg.seq||target.closed)return false;
    if(target.personal)favorites.requireOpen();
    return roomWeb.action(arg);
  }
  if(arg.cmd!=='ended')return companion.command(arg);
  const f=companion.windows.get(arg.id);
  if(!screening||!f||f.paused||f.idle||f.seq!==arg.seq)return;
  if(screening.personal&&favorites.status().locked)return;
  companion.replace(f.id,screening.ended(screening.ids.indexOf(f.id)));
}
let privacyHidden=!!prefs.get().privacyHidden,openedLocal='';
const rawResults=new WeakMap();
const availableSites=()=>privacyHidden?sites.filter(s=>!s.private):sites;
const visible=item=>!privacyHidden||!item.private;
const visibleCount=()=>favorites.list().filter(visible).length;
function historyList(){
  const list=history.list();
  if(!privacyHidden)return list;
  const blocked=new Set(sites.filter(s=>s.private).map(s=>s.id));
  return list.filter(row=>!blocked.has(row.opts.site)&&!row.opts.similar&&
    Array.isArray(row.origins)&&!row.origins.some(id=>blocked.has(id)||!sites.some(s=>s.id===id)));
}
function project(job){
  const raw=rawResults.get(job);
  if(!raw)return;
  raw.items=raw.items.map(item=>tagItem(item,sites));
  // Privacy changes also republish snapshots. Keep tags fetched after the
  // original snapshot on the cards that remain visible.
  job.items=raw.items.filter(visible).map(tags.hydrate);
  job.statuses=privacyHidden?raw.statuses.filter(s=>!(sourceSite(s,sites)?.private??s.private)):raw.statuses;
  job.scanned=job.items.length===raw.items.length?raw.scanned:job.items.length;
  job.concealed=privacyHidden&&!job.personal&&!!(sites.some(s=>s.id===job.opts.site&&s.private)||
    raw.items.length&&!job.items.length||raw.statuses.length&&!job.statuses.length||
    job.opts.similar&&sourceSite(job.opts.similar,sites)?.private);
}
function publish(job){
  images.register(job.items);
  let items=job.items;
  if(job.opts?.mix)items=items.map(row=>{
    const playerPage=mixPlayer(row);
    if(playerPage)return {...row,playerPage};
    if(row.streams?.filter(s=>s.type==='video'||s.type==='hls').length>1){
      const preferred=q=>sourcesFor(row,q).find(s=>s.online)?.uri;
      return {...row,mixDirect:{1080:preferred('1080'),480:preferred('480')}};
    }
    return row;
  });
  emit('result',{...job,items,favoriteIds:job.personal?job.items.map(i=>i.id):favorites.marked(job.items)});
}
function closeHiddenWindows(){
  if(!privacyHidden)return;
  const privateSites=sites.filter(s=>s.private);
  const restricted=item=>item&&tagItem(item,sites).private;
  for(const [id,urls] of searchOrigins)if(urls.some(url=>sourceSite({url},sites)?.private))controllers.get(id)?.abort();
  for(const job of jobs.values()){
    const pending=continuations.get(job);
    if(!pending?.targets.some(s=>privateSites.some(p=>p.id===s.id)))continue;
    continuations.delete(job);job.hasMore=false;
  }
  for(const f of floats.windows.values()){
    if(restricted(f.item)||f.bag&&privateSites.length||f.lookup&&!f.sources?.length)
      floats.command({id:f.id,cmd:'close'});
  }
  if(screening&&[...screening.active,...screening.waiting].some(restricted)){
    ++roomEpoch;screening=null;companion.closeAll();
  }
  if(privateSites.length){
    const match={same:url=>!!sourceSite({url},sites)?.private,origins:[]};
    browser.closeSite(match);webPlayer.closeSite(match);
    logins.closePrivate(privateSites.map(s=>s.url));
  }
}
async function updatePrivacy(toggle=false){
  if(privacyHidden)clearPlayerQueue(true);
  closeHiddenWindows();
  images.purge();
  for(const job of jobs.values()){
    project(job);publish(job);
  }
  emit('history',historyList());
  const changed=await favorites.retag(sites);
  if(toggle&&!changed)await favorites.refreshPreview();
  syncFavorites();
}
const localWrites=new Set();
function saveSites(input){
  extensions.assertWritable();
  sites=store.save(input);
  return sites;
}
const assets=require('./extensions/asset-library.cjs').createAssetLibrary(dataDir);
const extensions=extensionStore(dataDir,{getSites:()=>sites,saveSites,assets,starterScene:pkg.starterScene,starterSkin:pkg.starterSkin});
const transfers=require('./settings/transfer.cjs').createTransfer({pool:extensions,getSites:()=>sites,getFavorites:()=>favorites,visible,
  restoreSites:prior=>{sites=require('./search/site-config.cjs').activateSites(prior);}});
const starterLite=true;
async function savePackage(config,name,verify,password){
  const {fileName,bytes}=buildPackage(config,name);
  const secure=password!==undefined;
  const {filePath,canceled}=await dialog.showSaveDialog(win,{
    title:secure?'导出密码 ZIP':'导出扩展包',defaultPath:fileName,filters:[{name:'ZIP 压缩包',extensions:['zip']}]
  });
  try{
    if(canceled)return false;
    const output=secure?await require('./settings/password-zip.cjs').protectZip(bytes,password):bytes;
    verify?.();
    await fs.promises.writeFile(filePath,output);
    return true;
  }finally{bytes.fill(0);}
}
function exportPackage({type,id,ids,op,password}){
  if(op==='list')return transfers.options(type);
  if(id!==undefined)ids=[id];
  const config=transfers.selected(type,ids);
  const names={sites:'个人网站库',favorites:'网络收藏',scenes:'沉浸式观影',skins:'皮肤',charts:'豆瓣热榜卡包',playlists:'片单库'};
  const digest=require('./extensions/extension-package.cjs').fingerprint;
  const before=digest(config);
  return savePackage(config,id?undefined:names[type],()=>{
    if(before!==digest(transfers.selected(type,ids)))throw Error('导出范围已变化，请重新选择');
  },password);
}
function skinAction({op,id}){
  if(op==='apply')return extensions.applySkin(id);
  if(op!=='export')throw Error('未知皮肤操作');
  const skin=extensions.list().skins.find(s=>s.id===id);
  if(!skin)throw Error('未找到指定的皮肤');
  return savePackage(configFor('skins',[skin]));
}
const zipImport=require('./settings/password-zip.cjs').createZipImport(transfers.stage);
async function importPackages(paths){
  if(paths?.unlock)return zipImport.unlock(paths);
  zipImport.clear();
  if(paths===undefined){
    const {filePaths,canceled}=await dialog.showOpenDialog(win,{title:'安装扩展包',properties:['openFile','multiSelections'],
      filters:[{name:'光影箱庭扩展包',extensions:['zip','lgbackup']}]});
    if(canceled)return null;
    paths=filePaths;
  }
  return zipImport.start(paths);
}
async function reviewPackages(arg){
  const results=await transfers.confirm(arg);
  if(!results)return;
  if(results.some(r=>r.type==='charts'&&r.status==='installed'))boardShelf.installed(extensions.list().charts);
  if(results.some(r=>r.type==='sites'&&r.status==='installed'))await updatePrivacy();
  if(results.some(r=>r.type==='favorites'&&r.status==='installed'))syncFavorites();
  return {...extensions.list(),sites,results};
}
async function importSites(){
  const {filePaths,canceled}=await dialog.showOpenDialog(win,{
    title:'合并导入网站库',properties:['openFile'],filters:[{name:'网站库',extensions:['zip','lgbackup','json']}]
  });
  if(canceled)return;
  if(/\.(zip|lgbackup)$/i.test(filePaths[0])){
    return zipImport.start(filePaths,'sites');
  }
  if((await fs.promises.stat(filePaths[0])).size>5*1024*1024)throw Error('网站库文件超过 5 MB');
  let data;
  try{data=JSON.parse((await fs.promises.readFile(filePaths[0],'utf8')).replace(/^\uFEFF/,''));}
  catch{throw Error('无法读取网站库 JSON');}
  const result=mergeBackup(sites,data,ids);
  if(result.profiles||result.loginUrls)saveSites(result.sites);
  return result;
}
function emit(type,data){if(win&&!win.isDestroyed())win.webContents.send('hunter:event',type,data);}
function handle(key,fn){
  ipcMain.handle('hunter:'+key,(e,arg)=>{
    if(shuttingDown||!win||win.isDestroyed()||e.sender.isDestroyed())return;
    if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==pathToFileURL(ui).href)
      throw Error('页面无权访问');
    return fn(arg);
  });
}
function push(job,state){
  if(jobs.get(job.id)!==job)return;
  Object.assign(job,state);
  const prev=rawResults.get(job);
  rawResults.set(job,{items:state.items||prev?.items||job.items,
    statuses:state.statuses||prev?.statuses||job.statuses,scanned:state.scanned??prev?.scanned??job.scanned});
  project(job);
  if(job.opts.recent){
    floats.feed(job.id,job.items,job.final);
    if(!job.started&&!job.stopped&&job.items.filter(i=>i.done&&sourcesFor(i).length).length>=(job.final?1:3)){
      job.started=true;
      floats.open({job:job.id,items:job.items,complete:job.final}).catch(e=>emit('notice',e.message));
    }
  }
  publish(job);
}
function showLibrary(){
  favorites.requireOpen();
  const job={id:'favorites',personal:true,opts:{keyword:favorites.title},final:true,statuses:[],
    items:favorites.list(),scanned:favorites.list().length};
  jobs.set(job.id,job);
  push(job,{error:favorites.warning()});
}
function syncFavorites(){
  if(favorites.status().locked)return;
  if(jobs.has('favorites'))showLibrary();
  emit('favorites',{count:visibleCount(),
    pages:[...jobs.values()].filter(j=>!j.personal).map(j=>[j.id,favorites.marked(j.items)])});
  if(favorites.warning())emit('notice',favorites.warning());
}
function preferredSourceQuality(){
  const config=watch.get();
  return config.network&&config.quality!=='auto'?config.quality:'720';
}
const playerQueue=createPlayerQueue({
  requireOpen:()=>favorites.requireOpen(),hidden:()=>privacyHidden,
  sites:()=>sites,installed:()=>components.player,
  quality:preferredSourceQuality
});
const isPlaylist=id=>typeof id==='string'&&id.startsWith('playlist:');
function clearPlayerQueue(notify=false){
  const activeId=playerQueue.clear();
  if(notify)emit('playlistCleared');
  if(activeId){
    webPlayer?.close(activeId);
    player?.stop();
  }
}
function libraryLocked(state){
  tools003?.reset();
  clearPlayerQueue();
  transfers.clear();
  zipImport.clear();
  libraryEpoch++;
  localScan?.abort();
  localIndex=null;
  tags?.cancel('favorites');
  webPlayer?.close('favorites');
  jobs.delete('favorites');
  floats?.closeAll(true);
  ++roomEpoch;
  if(screening?.personal)screening=null;
  companion?.closeAll(true);
  if(exporting?.personal)exporting.abort();
  images?.purge();
  browser?.forgetLibraries();
  for(const job of jobs.values())images?.register(job.items);
  emit('libraryLocked',state);
}
// A renderer can request a picker or refer to an existing opaque ID. Only
// native selection or the encrypted index may supply filesystem paths.
async function localLibrary({op,id,value:flag}){
  if(op==='releasePlaylist')return clearPlayerQueue();
  const ticket=op==='playlist'?playerQueue.begin():null;
  if(op==='cancel'){localScan?.abort();return;}
  const epoch=libraryEpoch;
  function requireAccess(){
    favorites.requireOpen();
    if(epoch!==libraryEpoch||shuttingDown)throw Error('个人影片库已锁定，请重新操作');
  }
  requireAccess();
  if(op==='playlist'&&id===undefined)return playerQueue.load(ticket,favorites.list());
  if(!localIndex){
    await Promise.allSettled([...localWrites]);
    requireAccess();
    localIndex??=createLocalLibrary(dataDir,{safeStorage});
  }
  const index=await localIndex;
  requireAccess();
  if(index.error)throw Error(index.error);
  if(op==='list')return index.list().filter(visible);
  if(op==='playlist'){
    const checkFile=()=>{
      requireAccess();
      if(privacyHidden&&index.isPrivate(id))throw Error('该文件已隐藏');
      if(!index.has(id))throw Error('文件已移除，请重新选择');
    };
    checkFile();
    const file=await index.resolve(id);
    checkFile();
    const rows=await readLocalPlaylist(file);
    checkFile();
    return playerQueue.load(ticket,rows,id);
  }
  if(privacyHidden&&['private','open','remove'].includes(op)&&index.isPrivate(id))throw Error('该文件已隐藏');
  if(op==='open'){
    const checking=index.resolve(id);
    localWrites.add(checking);
    const value=await checking.finally(()=>localWrites.delete(checking));
    requireAccess();
    if(privacyHidden&&index.isPrivate(id))throw Error('该文件已隐藏');
    openedLocal=id;
    const address=await browser.action({op:'local',value});
    requireAccess();
    return address;
  }
  if(op==='add'||op==='scan'){
    const folder=op==='scan';
    const selection=await dialog.showOpenDialog(win,{
      title:folder?'选择要扫描的磁盘或文件夹':'打开 HTML 并加入本地存储',
      properties:[folder?'openDirectory':'openFile'],
      ...(!folder&&{filters:[{name:'HTML 网页',extensions:['html','htm']}]})
    });
    if(selection.canceled||!selection.filePaths.length)return null;
    requireAccess();
    id=selection.filePaths[0];
  }
  async function change(){
    if(op==='private'){
      const rows=await index.setPrivate(id,flag);
      if(privacyHidden&&flag)hideLocal(id,rows);
      return rows.filter(visible);
    }
    if(op==='add')return index.add(id);
    if(op==='remove'){
      const removed=await index.remove(id);
      if(removed&&playerQueue.contains(id))clearPlayerQueue(true);
      return removed;
    }
    if(op!=='scan'&&op!=='refresh')throw Error('未知的本地库操作');
    if(localScan)throw Error('另一个扫描任务还在运行');
    const controller=localScan=new AbortController();
    const options={signal:controller.signal,progress:info=>{
      if(epoch===libraryEpoch&&!shuttingDown)emit('localProgress',info);
    }};
    try{return await (op==='scan'?index.scan(id,options):index.refresh(options));}
    finally{localScan=null;}
  }
  const pending=change();
  localWrites.add(pending);
  try{
    const result=await pending;
    requireAccess();
    if(op==='add'&&!visible(result))throw Error('该文件已隐藏');
    return result;
  }finally{localWrites.delete(pending);}
}
function hideLocal(id,rows){
  if(playerQueue.contains(id))clearPlayerQueue(true);
  const row=rows.find(r=>r.id===id);
  if(row)browser.forgetLocal(row.path);
  for(const f of floats.windows.values())if(f.item.localId===id)floats.command({id:f.id,cmd:'close'});
}
const boards=smoke&&!starterLite?registeredBoards:registeredBoards.filter(row=>row.id==='hot');
const fixtureBoards=smoke&&!process.argv.includes('--live-boards-test');
const {loadPhoto,createBoardShelf}=require('./discover/board-shelf.cjs');
const chartImages=createImages({load:loadPhoto,concurrency:5,cacheBytes:24*1024*1024});
const boardShelf=createBoardShelf({
  boards,
  readBoard:args=>readBoard(args),
  readDetails:args=>require('./discover/board-details.cjs').readDetails(args),
  register:items=>chartImages.register(items)
});
async function loadBoard({id,board}){
  const entry=boards.find(b=>b.id===board);
  if(!entry||id==='favorites'||jobs.has(id))throw Error('榜单参数无效');
  const job={id,opts:{keyword:boardLabel+' · '+entry.name,board},items:[],statuses:[],scanned:0,final:false};
  const controller=new AbortController();
  jobs.set(id,job);controllers.set(id,controller);push(job,{});
  try{
    const data=await readBoard({id:board,signal:controller.signal,
      });
    controller.signal.throwIfAborted();
    push(job,{items:data.items.slice(0,10),boardURL:data.url,fetchedAt:data.fetchedAt,scanned:data.items.length,final:true});
  }catch(err){push(job,{final:true,stopped:controller.signal.aborted,error:controller.signal.aborted?'':err.message});}
  finally{controllers.delete(id);}
}
async function findSource(item,signal){
  const match=rows=>rows.find(i=>sameWork(item,i)&&showSources(i,undefined,components.player).length);
  const cached=match([...jobs.values()].filter(j=>!j.personal&&!j.opts.board).flatMap(j=>j.items));
  if(cached)return cached;
  const stop=new AbortController();
  let found;
  const state=await runSearch({sites:availableSites(),attempts:1,workers:watch.get().network?.workers,
    makePage:(origin,signal,api)=>browser.makePage(origin,signal,api,()=>declarations.has(origin)),
    opts:{keyword:item.title,field:'title',max:16,dedupe:true,priority:'auto'},
    signal:AbortSignal.any([signal,stop.signal,AbortSignal.timeout(30000)]),
    update:s=>{found=match(s.items);if(found)stop.abort();}});
  const selected=found||match(state.items);
  if(selected&&visible(tagItem(selected,sites)))return selected;
}
async function begin({id,opts,profile}){
  if(id==='favorites'||jobs.has(id))throw Error('结果页已存在');
  if(!opts.keyword?.trim())throw Error('请输入关键词');
  opts.keyword=opts.keyword.trim().slice(0,200);
  opts.max=Math.max(1,Math.min(500,Math.floor(Number(opts.max)||60)));
  if(opts.similar)opts.max=prefs.get().similarLimit;
  if(opts.similar||profile)delete opts.limitScope;
  let targets=availableSites();
  if(profile)targets=validateSites([profile],ids).filter(s=>visible(s)&&(!privacyHidden||!sourceSite({siteId:s.id,url:s.url},sites)?.private));
  if(opts.recent){
    const selected=Array.isArray(opts.sources)?opts.sources:[];
    targets=targets.filter(s=>selected.includes(s.id));
    if(!targets.some(s=>s.enabled))throw Error('请勾选参与随心看的站点');
    opts={recent:true,keyword:'随心看',sources:selected,genre:String(opts.genre||'').trim().slice(0,40),
      priority:'recent',field:'all',dedupe:true,max:48};
    watch.set({sources:selected,genre:opts.genre});
  }
  if(!targets.some(s=>s.enabled&&(!opts.site||s.id===opts.site)&&s.profiles.some(p=>p.enabled)))throw Error('请先在网站库中启用网站与采集方案');
  const job={id,opts,items:[],statuses:[],scanned:0,final:false};
  jobs.set(id,job);
  const cursor=(!profile&&!opts.similar&&!opts.recent)?{}:undefined;
  return runJob(job,{targets,profile,cursor});
}
function loadMore(request){
  const {id,siteId}=typeof request==='object'&&request!==null?request:{id:request};
  const job=jobs.get(id),next=continuations.get(job);
  if(!next||!job?.final||!job.hasMore||job.concealed||controllers.has(id))throw Error('无法继续本次搜索，请重新搜索');
  if(siteId&&!next.cursor.tasks.some(t=>t.site.id===siteId&&t.resume))throw Error('该网站没有更多结果');
  continuations.delete(job);
  job.final=false;job.hasMore=false;
  return runJob(job,next,undefined,siteId);
}
async function declareAge({id,siteId}){
  const job=jobs.get(id);
  const current=()=>job&&jobs.get(id)===job&&job.final&&!job.stopped&&!job.concealed&&
    job.statuses.find(s=>s.siteId===siteId&&s.ageOrigin&&s.verifyUrl);
  const status=current();
  if(!status||!status.ageOrigin.startsWith('https://')||new URL(status.verifyUrl).origin!==status.ageOrigin)
    throw Error('提示已更新，请重新搜索');
  const choice=await dialog.showMessageBox(win,{
    type:'question',title:'本站年龄声明',message:status.ageOrigin+' 询问你是否已满 18 岁',
    detail:'确认后将向该站提交“已满 18 岁”并重试。仅在本次运行、相同来源再次出现同类二选一时自动沿用。开启隐私隐藏或退出软件可清除本次授权，原站可能自行记住选择。',
    buttons:['取消','我已满 18 岁，确认并继续'],defaultId:0,cancelId:0,noLink:true
  });
  if(choice.response!==1||current()!==status)return false;
  declarations.add(status.ageOrigin);
  return true;
}
function retryWebsite({id,siteId}){
  const job=jobs.get(id),prior=continuations.get(job);
  const site=availableSites().find(s=>s.id===siteId&&s.enabled&&s.profiles.some(p=>p.enabled));
  if(!site||!job?.final||job.concealed||controllers.has(id)||!prior?.cursor?.tasks?.some(t=>t.site.id===siteId))
    throw Error('无法重试该网站，请检查网站配置后重新搜索');
  const targets=prior.targets.map(s=>s.id===siteId?site:s);
  if(privacyHidden&&targets.some(s=>s.private))throw Error('原检索含隐藏网站，请重新搜索');
  continuations.delete(job);
  Object.assign(job,{final:false,hasMore:false,error:''});
  return runJob(job,{...prior,targets},siteId);
}
async function runJob(job,context,retrySite,resumeSite){
  const {id,opts}=job,{targets,profile,cursor}=context;
  const controller=new AbortController();
  controllers.set(id,controller);
  const participating=targets.filter(s=>s.enabled&&(!opts.site||s.id===opts.site));
  searchOrigins.set(id,participating.map(s=>s.url));
  // Keep the selected tab responsive while another tab is fetching details.
  // Bound simultaneous crawlers even when many similarity searches are opened.
  if(active>=2){
    push(job,{queued:true});
    await new Promise(resolve=>{
      function resume(){
        controller.signal.removeEventListener('abort',resume);
        const index=waiting.indexOf(resume);
        if(index>=0)waiting.splice(index,1);
        resolve();
      }
      waiting.push(resume);
      controller.signal.addEventListener('abort',resume,{once:true});
    });
    job.queued=false;
  }
  if(controller.signal.aborted){
    controllers.delete(id);searchOrigins.delete(id);
    push(job,{final:true,stopped:true});return;
  }
  active++;
  try{
    const search=opts.similar?runSimilar:runSearch;
    const startedAt=Date.now();
    const filter=s=>opts.recent?recentState(s,opts.genre):s;
    const state=filter(await search({sites:targets,opts:opts.recent?{...opts,keyword:'',genre:''}:cursor?{...opts,pageBatch:watch.get().pageBatch}:opts,
      cursor,retrySite,resumeSite,attempts:opts.recent||opts.similar?1:3,
      workers:watch.get().network?.workers||3,pageInterval:watch.get().network?.pageInterval||0,
      signal:controller.signal,
      makePage:(origin,signal,api)=>browser.makePage(origin,signal,api,()=>declarations.has(origin)),
      update:s=>push(job,filter(s))}));
    if(!state.stopped)for(const status of state.statuses){
      const site=status.loginSiteId&&participating.find(s=>s.id===status.loginSiteId);
      if(site&&status.loginRequired)logins.loginRequired(site.url,startedAt);
    }
    if(!profile && !opts.recent && !state.stopped && state.items.length){
      try{await history.remember({...state,statuses:state.statuses.map(({ageOrigin,hasMore,...status})=>status),opts});emit('history',historyList());}
      catch{emit('notice','本次结果可正常使用，但未能保存到最近搜索');}
    }
    if(!state.stopped){
      try{if(await favorites.finish(state.items.map(item=>tagItem(item,sites))))syncFavorites();}
      catch{emit('notice','影片已收藏，但暂时未能更新详情');}
    }
    // The renderer may request the next batch as soon as it sees final.
    // Publish only once there is no await left before controller cleanup.
    if(controller.signal.aborted)Object.assign(state,{stopped:true,hasMore:false});
    if(cursor?.tasks&&!state.stopped)continuations.set(job,context);
    state.canRetrySite=!!cursor?.tasks&&!state.stopped;
    push(job,state);
  }catch(e){push(job,{final:true,error:e.message,stopped:controller.signal.aborted});}
  finally{controllers.delete(id);searchOrigins.delete(id);active--;waiting[0]?.();}
}
async function save({id,offline,itemIds}){
  if(id==='favorites')favorites.requireOpen();
  const job=jobs.get(id);
  if(!job?.final||!job.items.length)throw Error('等待采集完成后再导出');
  if(exporting)throw Error('已有导出任务正在运行');
  const items=exportSelection(job.items,itemIds);
  const controller=exporting=new AbortController();
  controller.personal=job.personal;
  const {signal}=controller;
  const finished=Promise.withResolvers();
  controller.finished=finished.promise;
  try{
    const {filePaths,canceled}=await dialog.showOpenDialog(win,{title:offline?'选择离线库保存位置':'选择预览 HTML 保存位置',properties:['openDirectory','createDirectory']});
    if(canceled||signal.aborted)return;
    if(job.personal)favorites.requireOpen();
    const result=await exportLibrary({dir:filePaths[0],title:job.opts.keyword,items,offline,signal,
      fetchImage:(url,it)=>images.original(url,it,signal),onProgress:data=>emit('export',data)});
    outputs.add(result.path);return result;
  } finally {exporting=null;finished.resolve();}
}
let tools003;
function binary(name){
  const p=path.join(process.resourcesPath,'bin',name+'.exe');
  return fs.existsSync(p)?p:name;
}
const components={
  player:true,
  art:fs.existsSync(path.join(__dirname, '../renderer/immersive/scenes/scene.js'))
};
function wire(){
  tools003=require('./tools/api-tools.cjs').createTools({dir:dataDir,visible,
    defaultDir:path.join(app.getPath('downloads'),'LumiGarden'),binary,storage:safeStorage,nativeImage:require('electron').nativeImage,
    requireOpen:()=>favorites.requireOpen(),jobFor:id=>jobs.get(id),shell,selectFile:file=>{selectedFile=file;},
    local:()=>favorites.list().filter(visible).flatMap(row=>[row.cover,...(row.images||[]).slice(0,5)].filter(Boolean)
      .map(url=>({...row,cached:()=>images.cached(url,row)}))),
    choose:async defaultPath=>{
      const result=await dialog.showOpenDialog(win,{defaultPath,title:'选择视频下载目录',properties:['openDirectory','createDirectory']});
      return result.canceled?null:result.filePaths[0];
    }});
  handle('apiTools',q=>tools003.run(q));
  ipcMain.on('clicked-magnet',(e,uri,others)=>browser.externalMagnet(e,uri,others));
  const startShow=ids=>emit('showIntro',ids);
  ipcMain.on('local-screen',(e,title,links,more)=>{
    if(!browser.isVisibleFile(e)||!Array.isArray(links)||shuttingDown||favorites.status().locked)return;
    function localItem({title,links},id){
      const valid=(Array.isArray(links)?links:[]).slice(0,100).filter(m=>typeof m?.uri==='string'&&m.uri.length<=8192);
      return {id,localId:openedLocal,title:String(title||'本地影片库').slice(0,200),magnets:valid.filter(m=>magnetId(m.uri)),
        streams:streamList(valid.map(m=>({type:'page',name:m.name,url:m.uri})))};
    }
    const item=localItem({title,links},-1);
    const others=Array.isArray(more)?more.slice(0,99).filter(Boolean).map(localItem):[];
    if(!showSources(item).length){emit('notice','此卡片没有可直接放映的片源');return;}
    emit('returnToTheater');
    openCards({job:'local-file',item,others,personal:true,floats,watch,begin:startShow})
      .catch(err=>emit('notice',err.message));
  });
  handle('init',()=>({...extensions.list(),manual:manualSections(),sites,templates,defaults,samples,settings:prefs.get(),privacyHidden,history:historyList(),siteRecovery,boardLabel,
    boards,starterLite,components,watch:watch.get(),floatCount:floats.windows.size,
    favoriteCount:visibleCount(),version:currentVersion,protection:favorites.status()}));
  handle('protection',()=>favorites.status());
  handle('lock',()=>favorites.lock());
  handle('unlock',async password=>{
    await favorites.unlock(password);
    await favorites.retag(sites);
    syncFavorites();
    return favorites.status();
  });
  handle('protect',async data=>{
    const state=await favorites.protect(data);
    if(!state.locked)syncFavorites();
    return state;
  });
  handle('network',async value=>{
    if(value?.op==='measure')return network.measure(value);
    if(value?.op==='cancel')return network.cancel();
    const {preferences,...changes}=network.choose(value);
    const prior=prefs.get();
    const settings=prefs.set({...prior,...preferences});
    let config;
    try{config=watch.set(changes);}
    catch(error){prefs.set(prior);throw error;}
    floats.inform();companion.inform();
    return {watch:config,settings};
  });
  handle('watchSettings',value=>{
    const changes={};
    for(const key of ['quality','focusQuality','sourceAttempts','pageBatch','wallLimit','wallMinSeconds','wallMaxSeconds','wallRandom','startCount','showGuide','roomGuide','roomEmptySeen','roomFullscreen','roomVolume','quickOpen','randomStart','jumpEnabled','jumpMinutes','jumpPercent'])
      if(value[key]!==undefined)changes[key]=value[key];
    const config=watch.set(changes);
    floats.inform();return config;
  });
  handle('screenControl',arg=>{
    if(arg.cmd==='rotate')return tools003.rotate(floats.windows.get(arg.id)?.item,arg.value);
    return floats.command(arg);
  });
  let ownsFullscreen=false;
  function roomFullscreen(enable){
    if(enable===true){
      if(!win.isFullScreen()){ownsFullscreen=true;win.setFullScreen(true);}
    }else if(ownsFullscreen){
      ownsFullscreen=false;win.setFullScreen(false);
    }
  }
  handle('roomFullscreen',roomFullscreen);
  win.webContents.on('did-start-navigation',(_,url,inPlace,main)=>{if(main&&!inPlace)roomFullscreen(false);});
  handle('tuneScreens',({primary,focused,network,streams})=>{
    if(!floats.windows.size||!Array.isArray(streams))return;
    floats.tune({primary:floats.windows.has(primary)?primary:null,focused:focused===true&&floats.windows.has(primary),
      network:Number.isFinite(network)&&network>0?network:undefined,
      streams:streams.slice(0,floats.windows.size).filter(s=>s&&floats.windows.has(s.id))});
  });
  handle('showWeb',({id,seq,cmd,value,room})=>{
    const f=(room===true?companion:floats).windows.get(id);
    if(!f?.web||f.seq!==seq)return;
    if(f.personal)favorites.requireOpen();
    if(room!==true&&['theaterProgress','theaterVolume','theaterMusic'].includes(cmd))return webScreens.action({id,seq,cmd,value});
    if(!['mode','retry'].includes(cmd))return;
    return (room===true?roomWeb:webScreens).action({id,seq,cmd,value:value===true});
  });
  handle('companionControl',roomControl);
  handle('companion',async({action,id,itemIds,capacity=12,mode})=>{
    if(action==='stop'){++roomEpoch;screening=null;await companion.closeAll();return;}
    if(action==='advance'){
      if(!screening||!screening.ids.every(key=>companion.windows.has(key)))throw Error('请重新进入场景');
      if(screening.personal)favorites.requireOpen();
      screening.advance().forEach((item,index)=>companion.replace(screening.ids[index],item));
      return screening.ids.length;
    }
    const theater=id==='theater',job=jobs.get(id);
    if(id==='favorites')favorites.requireOpen();
    if((!theater&&!job)||!Array.isArray(itemIds))throw Error('先打开一个有可播放影片的瀑布流');
    const items=[];
    let personal=!!job?.personal;
    if(theater){
      const rows=roomWindows(floats.windows,action==='list'?null:itemIds,
        item=>visible(tagItem(item,sites)),favorites.status().locked);
      for(const [key,row] of rows){
        const source=showSources(row.item,preferredSourceQuality(),components.player)[0];
        if(!source)continue;
        personal||=row.personal;
        items.push(action==='list'?{id:key,title:row.item.title,web:!!source.page,personal:row.personal}:row.item);
      }
    }else{
      const rows=new Map(job.items.map(row=>[row.id,row]));
      const matched=new Map([...floats.windows.values()]
        .filter(f=>f.job===id&&!f.bag&&!f.closed&&f.sources?.length)
        .map(f=>[f.item.id,f.item]));
      for(const key of new Set(itemIds)){
        let item=rows.get(key);
        if(!item)continue;
        // Use the original card key even if its successful alternate has another ID.
        const match=matched.get(key);
        if(match&&match!==item&&!showSources(item).length&&sameWork(item,match)&&visible(tagItem(match,sites)))item=match;
        const source=showSources(item,preferredSourceQuality(),components.player)[0];
        if(source)items.push(action==='list'?{id:key,title:item.title,web:!!source.page}:item);
      }
    }
    if(action==='list')return items;
    if(action!=='start'||!items.length)throw Error('请选择可播放的影片');
    const queue=roomQueue(items,Math.min(12,watch.get().limit,capacity),mode);
    const epoch=++roomEpoch;
    screening=null;
    await companion.closeAll();
    if(personal)favorites.requireOpen();
    if((theater?itemIds.some(key=>!floats.windows.has(key)):jobs.get(id)!==job)||epoch!==roomEpoch||shuttingDown)throw Error('片单已更新，请重新选择');
    for(const item of queue.active){
      if(epoch!==roomEpoch)return 0;
      await companion.open({job:id,item,personal});
    }
    if(epoch!==roomEpoch)return 0;
    screening={...queue,personal,ids:[...companion.windows.keys()]};
    return companion.windows.size;
  });
  handle('jumpNow',()=>floats.jumpNow());
  handle('captureFrame',arg=>floats.capture(arg));
  const capacity=createCapacityPrompt(emit);
  handle('quickDecision',capacity.decide);
  win.webContents.on('did-start-navigation',(_e,_url,inPlace,mainFrame)=>{if(mainFrame&&!inPlace)capacity.cancel();});
  win.webContents.on('render-process-gone',capacity.cancel);
  win.once('closed',capacity.cancel);
  const quick=createQuickOpen({jobs,floats,watch,favorites,findSource,
    confirmOverflow:capacity.ask});
  handle('privacy',async hidden=>{
    if(typeof hidden!=='boolean')throw Error('隐私状态无效');
    prefs.set({...prefs.get(),privacyHidden:hidden});
    privacyHidden=hidden;
    if(hidden){
      declarations.clear();
      quick.cancel();
      if(localIndex){
        const rows=(await localIndex).list();
        for(const row of rows)if(row.private)hideLocal(row.id,rows);
      }
    }
    await updatePrivacy(true);
    return privacyHidden;
  });
  handle('quickOpen',quick.run);
  handle('closeFloats',async()=>{quick.cancel();await floats.closeAll();});
  handle('shuffle',id=>{
    const job=jobs.get(id);
    if(!job?.opts.recent)throw Error('请重新打开随心看');
    job.started=true;
    return floats.open({job:id,items:job.items,complete:job.final});
  });
  handle('float',({id,itemId,itemIds,episodeUrl,magnetUri})=>{
    if(id==='favorites')favorites.requireOpen();
    const job=jobs.get(id),item=job?.items.find(i=>i.id===itemId);
    if(!item)throw Error('未找到该影片，请刷新');
    let selected=item;
    if(magnetUri!==undefined){
      const magnet=item.magnets?.find(m=>typeof magnetUri==='string'&&m.uri===magnetUri);
      if(!magnet||episodeUrl!==undefined)throw Error('该磁链已更新，请重新选择');
      selected={...item,magnetSelected:magnet.uri};
    }else if(episodeUrl!==undefined){
      // Resolve against this card's current catalog, never a renderer-supplied
      // player address. Keep the original id so the tour skips the same card.
      const source=item.streams?.find(s=>s.url===episodeUrl);
      if(!source||!['video','hls','page'].includes(source.type))throw Error('该集片源已更新，请重新选择');
      selected=selectEpisode(item,source);
    }
    const rows=new Map(job.items.map(row=>[row.id,row]));
    const others=Array.isArray(itemIds)?itemIds.map(key=>rows.get(key)):job.items;
    return openCards({job:id,item:selected,others,personal:!!job.personal,findSource,floats,watch,begin:startShow});
  });
  handle('revealLibrary',async()=>shell.showItemInFolder(await favorites.html()));
  handle('favorite',async({id,itemId,liked})=>{
    favorites.requireOpen();
    const item=jobs.get(id)?.items.find(row=>row.id===itemId);
    if(!item || typeof liked!=='boolean')throw Error('卡片已更新，请重新选择');
    if(await favorites.set(item,liked))syncFavorites();
  });
  handle('settings',value=>prefs.set({...value,privacyHidden}));
  handle('externalMagnet',({screen,uri})=>{
    if(screen!==undefined){
      const f=floats.windows.get(screen),source=(f?.original&&f.originalMagnet)||f?.sources?.[f.index];
      if(!source||source.online||source.page||!visible(f.item))throw Error('该磁链已失效，请重新选择');
      uri=source.uri;
    }else{
      const input=playbackInput(uri);
      if(!lastPlayerMagnet||input.uri!==lastPlayerMagnet)throw Error('请先在播放器载入这条磁链');
      uri=lastPlayerMagnet;
    }
    return copyMagnet(uri,'system',{clipboard,app,shell});
  });
  handle('copyMagnet',({id,uri})=>{
    if(id==='favorites')favorites.requireOpen();
    const job=isPlaylist(id)?playerQueue.get(id):jobs.get(id);
    if(!job?.items.some(i=>i.magnets.some(m=>m.uri===uri)))throw Error('当前结果中没有该磁链');
    return copyMagnet(uri,prefs.get().magnetAction,{clipboard,app,shell});
  });
  handle('saveSites',async input=>{
    const before=sites.filter(s=>s.private).map(s=>s.id);
    const saved=saveSites(input);
    if(JSON.stringify(before)!==JSON.stringify(saved.filter(s=>s.private).map(s=>s.id)))await updatePrivacy();
    return saved;
  });
  handle('siteLogin',arg=>logins.action(arg));
  handle('backupSites',()=>exportPackage({type:'sites'}));
  handle('reviewPackages',reviewPackages);
  handle('faultReport',require('./settings/fault-report.cjs').createReporter({version:currentVersion,
    chooseLog:options=>dialog.showSaveDialog(win,options)}));

  handle('packages',importPackages);
  handle('portableSettings',require('./settings/portable-settings.cjs').settingsIO({dialog,parent:()=>win,watch,prefs}));
  handle('manageExtension',async ({op,id})=>{
    const type=extensions.manage(op,id,visible);
    if(type==='charts')boardShelf.installed(extensions.list().charts);
    if(type==='sites')await updatePrivacy();
    return {...extensions.list(),sites,results:[]};
  });
  handle('exportPackage',exportPackage);
  handle('skin',skinAction);
  handle('importSites',importSites);
  handle('restore',async({id,historyId})=>{
    if(id==='favorites'||jobs.has(id))throw Error('结果页已存在');
    const state=await history.restore(historyId);
    const job={id};
    jobs.set(id,job);push(job,state);
  });
  handle('localLibrary',localLibrary);
  handle('captureGroups',require('./discover/capture-groups.cjs').captureGroups({dir:dataDir,current:()=>browser.captureCurrent(),hidden:()=>privacyHidden}));
    handle('browser',arg=>{
    if(arg.op==='localInteractive')favorites.requireOpen();
    else if(!['go','display','close','back','forward','reload','stop'].includes(arg.op))throw Error('请从本地存储打开已登记的文件');
    return browser.action(arg);
  });
  handle('webPlayer',arg=>{
    if(arg.op==='open'&&arg.id==='favorites')favorites.requireOpen();
    const personal=arg.op==='open'&&isPlaylist(arg.id);
    if(arg.op==='open'&&!personal)playerQueue.detach();
    return webPlayer.action(arg,personal?playerQueue.activate(arg.id):jobs.get(arg.id),personal||!!jobs.get(arg.id)?.opts.mix);
  });
  handle('playlistShelf',args=>{
    if(jobs.has(args.id))throw Error('该片单已打开');
    const job=require('./discover/playlist-shelf.cjs').makePlaylistJob(args,extensions.list().playlists);
    jobs.set(job.id,job);
    push(job,{});
  });
  handle('mixShelf',require('./discover/mix-shelf.cjs').createShelf({jobs,controllers,availableSites,browser,push,searchOrigins,approved:origin=>declarations.has(origin)}));
  handle('search',begin);
  handle('declareAge',declareAge);
  handle('retryWebsite',retryWebsite);
  handle('loadMore',loadMore);
  handle('pageTags',({id,itemId})=>{
    if(id==='favorites')favorites.requireOpen();
    return tags.near(jobs.get(id),itemId);
  });
  handle('pageAuthor',async({id,itemId})=>{
    if(id==='favorites')favorites.requireOpen();
    const job=jobs.get(id),item=job?.items.find(row=>row.id===itemId);
    if(!item)return '';
    if(item.author)return item.author;
    const data=await readPageAuthor({url:item.url,signal:AbortSignal.timeout(7500),session:tagSession});
    if(id==='favorites')favorites.requireOpen();
    if(jobs.get(id)!==job||!data?.author)return '';
    Object.assign(item,data);
    return item.author;
  });
  handle('cancel',id=>controllers.get(id)?.abort());
  handle('closeResult',id=>{
    tags.cancel(id);webPlayer.close(id);
    quick.cancel(id);
    controllers.get(id)?.abort();
    floats.feed(id,[],true);
    jobs.delete(id);images.clear();for(const job of jobs.values())images.register(job.items);
  });
  handle('forget',id=>{history.forget(id);return historyList();});
  handle('export',save);
  handle('abortExport',()=>exporting?.abort());
  handle('reveal',dest=>{if(outputs.has(dest))shell.showItemInFolder(dest);});
  handle('selectFile',async()=>{
    const {canceled,filePaths}=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'视频',extensions:['mp4','webm','mkv','avi','mov','ts','m4v','flv','wmv','mpg','m2ts','rmvb']}]});
    if(canceled)return;
    selectedFile=filePaths[0];return path.basename(selectedFile);
  });
  handle('play',({uri,quality,start,local,p2pOnly,online,playlist})=>{
    lastPlayerMagnet='';
    favorites.status();
    if(!playlist)playerQueue.detach();
    if(playlist){
      const job=playerQueue.activate(playlist.id);
      const row=job.items.find(item=>item.id===playlist.itemId);
      const source=row&&sourcesFor(row).find(s=>s.uri===uri);
      if(!source||local)throw Error('此片源已失效，请重新选择');
      if(source.online)return player.play({uri,online:true,quality,start});
    }
    if(online){
      const item=jobs.get(online.id)?.items.find(i=>i.id===online.itemId);
      if(!item||!sourcesFor(item).some(s=>s.online&&s.uri===uri))throw Error('此在线地址已失效，请重新选择');
      return player.play({uri,online:true,quality,start});
    }
    if(local&&!selectedFile)throw Error('请先选择文件');
    const siteUrls=new Set();
    if(!local){
      const source=playbackInput(uri);
      if(source.online)return player.play({...source,quality,start});
      uri=source.uri;
      const hash=magnetId(uri);
      if(hash)lastPlayerMagnet=uri;
      for(const job of jobs.values())for(const item of job.items){
        if(!item.magnets.some(m=>magnetId(m.uri)===hash))continue;
        siteUrls.add(item.url);
        for(const s of item.sources||[])siteUrls.add(s.url);
      }
    }
    return player.play({...(local?{filePath:selectedFile}:{uri,siteUrls:[...siteUrls],p2pOnly:!!p2pOnly}),quality,start});
  });
  handle('pause',value=>player.pause(!!value));
  handle('stop',opts=>{if(!opts?.failed)lastPlayerMagnet='';return player.stop();});
}
async function start(){
  ({sites,siteRecovery}=store.load(defaults));
  history=recentSearches(dataDir);
  favorites=await openFavorites(dataDir,{safeStorage,onLock:libraryLocked,visible});
  await favorites.retag(sites);
  powerMonitor.on('resume',()=>favorites.status());
  Menu.setApplicationMenu(null);
  const icon=path.join(__dirname, '../renderer/images/icon.png');
  win=new BrowserWindow({width:1350,height:900,minWidth:900,minHeight:630,show:false,
    backgroundColor:'#101214',title:'光影箱庭 · LumiGarden',icon,
    webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false,webviewTag:true,preload:path.join(__dirname, '../preload/preload.cjs')}});
  const wc=win.webContents;
  wc.on('will-navigate',e=>e.preventDefault());
  wc.setWindowOpenHandler(()=>({action:'deny'}));
  browser=browserHost(win,emit,wc=>webScreens?.canFullscreen(wc));
  webPlayer=createWebPlayer({win,session:browser.siteSession,emit});
  webScreens=createShowWeb({win,session:browser.siteSession,emit,playlistStatus:browser.playlistStatus});
  tagSession=session.fromPartition('public-work-tags',{cache:false});
  tags=tagQueue(args=>readPageTags({...args,session:tagSession}));
  boardShelf.installed(extensions.list().charts);
  images=createImages({load:browser.image,posters:browser.posters});
  logins=siteLogins({parent:win,session:browser.siteSession,makePage:(origin,signal)=>browser.makePage(origin,signal,null,null),dir:dataDir,hidden:smoke,emit,
    beforeClear(site){
      for(const origin of declarations)if(site.same(origin)||site.origins.includes(origin))declarations.delete(origin);
      for(const [id,urls] of searchOrigins)if(urls.some(u=>site.same(u)||site.origins.includes(new URL(u).origin)))controllers.get(id)?.abort();
      webPlayer.closeSite(site);webScreens.closeSite(site);browser.closeSite(site);images.purge();
    }});
  protocol.handle('mhimg',req=>new URL(req.url).hostname==='tools'?tools003.image(req):new URL(req.url).hostname==='chart'?chartImages.handle(req):images.handle(req));
  const mediaSession=session.fromPartition('public-media',{cache:false});
  const playerOptions={bandwidth:()=>watch.get().network||{downloadKbps:0,uploadKbps:0},installed:components.player,ffmpegPath:binary('ffmpeg'),ffprobePath:binary('ffprobe'),cacheDir:path.join(dataDir,'stream-cache'),
    request:publicRequest(mediaSession),
    };
  player=createPlayer({...playerOptions,onStatus:s=>emit('playback',s)});
  floats=createFloats({emit,prefs:watch,playerOptions,webScreens,hidden:smoke});
  companion=createFloats({emit:(type,data)=>{if(type==='screen')emit('companion',data);},
    prefs:{get:()=>({quality:watch.get().quality,limit:watch.get().limit,network:watch.get().network})},playerOptions,webScreens:roomWeb,hidden:smoke});
  wc.on('did-start-navigation',(_,url,inPlace,mainFrame)=>{if(mainFrame&&!inPlace){++roomEpoch;screening=null;clearPlayerQueue();webPlayer.close();floats.closeAll();companion.closeAll();}});
  wc.on('render-process-gone',()=>{clearPlayerQueue();webPlayer.close();});
  if(!check&&!smoke)tray=prefs.bindTray({app,win,Tray,Menu,icon});
  wire();
  win.on('close',e=>{
    e.preventDefault();
    if(shuttingDown||tray?.hide())return;
    shuttingDown=true;tray?.beginExit();tools003?.stop();
    for(const controller of controllers.values())controller.abort();
    localScan?.abort();tags.cancel();webPlayer.close();
    exporting?.abort();browser.destroy();
    Promise.allSettled([logins.shutdown(),player.stop(),floats.shutdown(),companion.shutdown(),exporting?.finished,favorites.flush(),...localWrites]).then(()=>win.destroy());
  });
  if(check)wc.on('console-message',(detail)=>{if(detail.level==='error')console.error(detail.message,detail.sourceId,detail.lineNumber)});
  await win.loadFile(ui);
  if(check){
    const {execFileSync}=require('node:child_process');
    const receipt=path.join(path.dirname(process.execPath),'.lumigarden-components.json');
    const expected=app.isPackaged&&fs.existsSync(receipt)?JSON.parse(fs.readFileSync(receipt,'utf8')).components:['player','art'];
    for(const name of expected)if(['player','art'].includes(name)&&!components[name])throw Error('缺少已安装组件 '+name);
    if(components.player){
      for(const tool of ['ffmpeg','ffprobe'])execFileSync(binary(tool),['-version'],{windowsHide:true});
      if(typeof (await loadTorrent()).default!=='function')throw Error('播放组件不完整');
    }
    if(!await wc.executeJavaScript('!!(window.lumiGarden && window.hunter && window.Waterfall && document.body.dataset.ready)'))
      throw Error('桌面版运行环境不完整');
    if(!await wc.executeJavaScript('window.LGOfficial===false && !window.lumiGarden.sceneGallery && !window.lumiGarden.checkUpdates && !document.getElementById("updatesForm") && !document.getElementById("storeCatalog") && typeof window.lumiGarden.search==="function" && typeof window.lumiGarden.play==="function"'))throw Error('源码版边界检查失败');
    if(sites.length)throw Error('空配置不应带入预置站点');
    console.log('Runtime check passed',components);
    app.exit(0);
  }

  else win.show();
}
if(!global.lumiHost && !smoke && !check && !app.requestSingleInstanceLock())app.quit();
else {
  app.on('second-instance',()=>tray?.restore());
  app.on('window-all-closed',()=>app.quit());
  app.whenReady().then(start).catch(e=>{
    if(smoke||check)console.error(e.stack);else dialog.showErrorBox('光影箱庭 · LumiGarden 启动失败',e.message);
    app.exit(1);
  });
}
