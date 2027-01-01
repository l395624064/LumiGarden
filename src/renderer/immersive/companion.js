'use strict';
const room=(()=>{
  const page=$('companion'),stage=$('roomStage'),panel=$('roomPanel'),picker=$('roomPicker'),hud=$('roomHud');
  const mode=$('roomMode'),timer=$('roomTimer'),minutes=$('roomMinutes');
  const countdown=$('roomCountdown'),next=$('roomNext');
  const webButton=$('roomWeb'),remote=$('roomRemote'),badge=$('roomBadge');
  const emptyDialog=$('roomEmptyDialog');
  const faults=roomFaults(hud,$('roomHint'));
  let editing=null,reading=false,ambience=null,controls=null,focused=-1;
  const remoteTitle=node('strong','','观影遥控器');
  const remoteHelp=node('small','','换场景 · 调声音');
  const remoteLabel=node('span');
  remoteLabel.append(remoteTitle,remoteHelp);remote.append(remoteLabel);
  const volume=$('roomVolume');
  function mix(value){
    volume.value=value;
    $('roomLevel').value=value?value+'%':'静音';
    ambience?.volume(value);
  }
  volume.oninput=()=>{mix(volume.valueAsNumber);reveal();};
  volume.onchange=async()=>{
    const value=volume.valueAsNumber;
    watchConfig.roomVolume=value;
    try{await api.watchSettings({roomVolume:value});}catch(error){toast(errorText(error));}
  };
  const themes=new Map();
  let artwork={},pendingThemes=null;
  const models=new Set(['rain','cockpit','train','tower','snow','monitor','office','studio']);
  const actions=$('roomActions'),interact=$('roomInteract'),hover=$('roomHover');
  const players=new Map();
  let style='rain',epoch=0,playing=false,paused=false,scene=null,free=false,sound=0,idle=0,returnState=null;
  let refreshTimer=0,listRequest=0;
  let plan=null,combine=false,advancing=false,clock=0,deadline=0,remaining=0;
  let entrance=null,previewing=false,fullscreen=false;
  const canEnter=()=>typeof createRoomTunnel==='function'&&document.documentElement.dataset.skipRoomIntro!=='true';
  const command=(id,cmd,value,seq)=>api.companionControl({id,cmd,value,seq});
  const current=()=>themes.get(style);
  const capacity=()=>Math.min(current().screens,watchConfig.limit);
  const streams=()=>Math.min(plan.itemIds.length,capacity());
  function update(){
    if(playing){
      if(plan&&plan.capacity!==streams())switchScene();
      return;
    }
    displaySources();
    const n=rows.length;
    const slots=capacity(),overflow=Math.max(0,n-slots);
    const program=programFor();
    $('roomStart').disabled=reading;
    const waiting=mode.value==='loop'&&!timer.checked?' 部待手动换组':' 部候播';
    const note=overflow?overflow+waiting:current().model==='tower'&&document.documentElement.dataset.scenes!=='flat'?'三维电视塔 · 17 台电视共享 '+Math.min(n,slots)+' 路片源':n<current().screens?(program?'其余放映位使用试映短片':'优先安排正向主屏，空屏保留'):'所有屏幕均有影片';
    const p=pages.get(source);
    const empty=reading?'正在读取片单…':source==='theater'?'光影剧场还没有可播放的小窗。可先在搜索结果或网络存储中打开影片。':
      !p?'从搜索结果或个人影片库中选择影片。':
      p.collecting?'正在采集，找到片源后会自动加入片单。':!p.visible.length&&p.total?'当前筛选没有结果，请返回页签调整筛选。':
      p.visible.length?'当前结果中没有视频直链、磁力链接或站点播放器。':'这份片单尚无影片，请切换片单或重新搜索。';
    const help=rows.some(row=>row.web)?(program?' · 选择网页放映位即可操作原页':' · 网页如需手动播放，请点「操作网页」'):'';
    $('roomHint').textContent=!n?(program&&!reading?'可直接体验，也可以进入后选择本地影片。含惊吓和闪光，建议先调低音量。':reading?empty:empty+' 也可直接进入场景。'):
      '片单 '+n+' 部 · 同时播放 '+Math.min(n,slots)+' 部 · '+note+help;
    $('roomSearch').hidden=!!n||reading;
  }
  function planOptions(){
    const timed=mode.value==='timed';
    timer.disabled=timed;
    timer.checked=timed||combine;
    minutes.disabled=!timer.checked;
    const tips={
      sequence:'每个屏幕播完后，按片单顺序接映下一部未播放的影片。',
      loop:'每个屏幕循环播放当前影片。',
      timed:'每组循环播放，到时间后所有屏幕一起换到下一组。'
    };
    $('roomModeNote').textContent=tips[mode.value]+(!timed&&timer.checked?' 到时间后整组切换。':'');
    update();
  }
  mode.onchange=planOptions;
  timer.onchange=()=>{combine=timer.checked;planOptions();};
  const shelf=$('themes'),prevPage=$('roomPrevPage'),nextPage=$('roomNextPage');
  const overflow=()=>shelf.scrollWidth-shelf.clientWidth;
  function syncShelf(){
    const max=overflow();
    prevPage.hidden=nextPage.hidden=max<=1;
    prevPage.disabled=shelf.scrollLeft<1;
    nextPage.disabled=shelf.scrollLeft>=max-1;
  }
  const slideTo=left=>shelf.scrollTo({left,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
  function turnPage(direction){
    const step=shelf.clientWidth+parseFloat(getComputedStyle(shelf).columnGap);
    slideTo(shelf.scrollLeft+direction*step);
  }
  prevPage.onclick=()=>turnPage(-1);
  nextPage.onclick=()=>turnPage(1);
  shelf.onscroll=syncShelf;
  new ResizeObserver(syncShelf).observe(shelf);
  // The selector shares space with source cards, playback options and the
  // action bar. Measure that chrome instead of assuming a fixed screen height.
  function fitShelf(){
    const card=shelf.firstElementChild;
    if(!card||!shelf.clientWidth||!page.clientHeight)return;
    const width=shelf.clientWidth,count=shelf.childElementCount;
    const room=page.clientHeight-(picker.offsetHeight-shelf.offsetHeight)-4;
    const css=getComputedStyle(shelf);
    const xGap=parseFloat(css.columnGap),yGap=parseFloat(css.rowGap);
    const caption=card.offsetHeight-card.firstElementChild.offsetHeight;
    const minWidth=Math.min(296,Math.max(194,145+page.clientHeight*.085));
    const maxCols=Math.max(2,Math.floor((width+xGap)/(minWidth+xGap)));
    // Prefer two rows for an expanded collection. A taller window can show
    // more rows without shrinking the previews or hiding any of the controls.
    const minHeight=caption+.43*((width+xGap)/maxCols-xGap);
    const maxRows=Math.max(2,Math.floor((room+yGap)/(minHeight+yGap)));
    const rows=Math.min(maxRows,Math.max(count>4?2:1,Math.ceil(count/maxCols)));
    const cols=Math.max(2,Math.min(maxCols,Math.ceil(count/rows)));
    const height=Math.max(62,Math.floor((room+yGap)/rows-yGap-caption));
    const changed=css.getPropertyValue('--cols').trim()!==String(cols)||css.getPropertyValue('--rows').trim()!==String(rows);
    shelf.style.setProperty('--cols',cols);
    shelf.style.setProperty('--rows',rows);
    shelf.style.setProperty('--frame-cap',height+'px');
    if(changed)(shelf.querySelector('.store-fresh')||shelf.querySelector('[aria-pressed=true]'))?.scrollIntoView({block:'nearest',inline:'nearest'});
    syncShelf();
  }
  const refit=new ResizeObserver(fitShelf);
  for(const visible of [page,...picker.children])if(visible.id!=='roomShelf')refit.observe(visible);
  shelf.onkeydown=e=>{
    if(e.key!=='PageDown'&&e.key!=='PageUp')return;
    e.preventDefault();
    turnPage(e.key==='PageDown'?1:-1);
  };
  // Horizontal trackpad and touch scrolling use native snapping. Translate
  // mouse-wheel notches only while there is another column in that direction.
  shelf.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.shiftKey||e.deltaX||!e.deltaY||overflow()<=1)return;
    const step=Math.sign(e.deltaY);
    if(step<0?prevPage.disabled:nextPage.disabled)return;
    e.preventDefault();
    const col=shelf.firstElementChild.offsetWidth+parseFloat(getComputedStyle(shelf).columnGap);
    slideTo(shelf.scrollLeft+col*step);
  },{passive:false});
  let drag=null,suppressClick=false;
  shelf.onpointerdown=e=>{
    suppressClick=false;
    if(e.button===0&&e.pointerType==='mouse')drag={id:e.pointerId,x:e.clientX,left:shelf.scrollLeft};
  };
  shelf.onpointermove=e=>{
    if(!drag||e.pointerId!==drag.id||!e.buttons||overflow()<=1)return;
    const delta=e.clientX-drag.x;
    if(!suppressClick){
      if(Math.abs(delta)<6)return;
      suppressClick=true;shelf.setPointerCapture(e.pointerId);shelf.classList.add('dragging');
    }
    shelf.scrollLeft=drag.left-delta;
  };
  shelf.onlostpointercapture=shelf.onpointercancel=shelf.onpointerup=()=>{
    drag=null;shelf.classList.remove('dragging');
  };
  shelf.addEventListener('click',e=>{
    if(suppressClick&&e.detail){e.preventDefault();e.stopPropagation();}
    suppressClick=false;
  },true);
  function theme(name){
    if(!themes.has(name))return;
    if(style!==name)faults.clear();
    style=name;$('roomTheme').value=style;
    for(const b of $('themes').children){
      b.setAttribute('aria-pressed',String(b.dataset.theme===name));
      if(!page.hidden&&!picker.hidden&&b.dataset.theme===name)b.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    if(!playing)update();
  }
  // The gallery already ships small calibrated covers for offline browsing.
  // Official texture atlases are not usable as flat preview frames.
  const poster=(config,bank=artwork)=>bank[config.id]?.preview||
    (config.id==='lg-original-'+config.model?roomCover(config):bank[config.id]?.texture||roomCover(config));
  const plated=new Set(['rain','cockpit','train','tower']);
  const builtInAtlas=model=>'images/scene-'+model+(model==='tower'?'.jpg':'.png');
  const atlas=(config,bank=artwork)=>bank[config.id]?.texture||builtInAtlas(config.model);
  async function decoded(src){
    const image=new Image();
    image.src=src;
    await image.decode();
    return image;
  }
  async function refreshArt(config,old,bank){
    const target=scene,flat=stage.dataset.engine==='flat';
    if(!target||(!flat&&!plated.has(config.model)))return;
    const src=flat?poster:atlas,url=src(config,bank);
    if(src(config,old)===url)return;
    try{
      const image=await decoded(url);
      if(src(config,artwork)===url&&scene===target){
        target.replaceArtwork(image);
        faults.clear('LG-3D-004');
      }
    }catch{
      if(src(config,artwork)===url&&scene===target){
        tell('贴图解码失败，继续使用当前画面');
        faults.show('LG-3D-004',config.model,true);
      }
    }
  }
  function setScenes(configs,bank,switching=false){
    const before=current();
    // A structural change (e.g. a smaller screen count) could otherwise tear
    // down an active playlist. Apply it at the next scene change or exit.
    if(bank&&playing&&!switching&&JSON.stringify(before)!==JSON.stringify(configs.find(row=>row.id===style))){
      pendingThemes=[configs,bank];
      if(!previewing)tell('场景配置已更新，切换场景或返回选景时生效');
      return;
    }
    const old=artwork;
    artwork=bank||{};
    pendingThemes=null;
    themes.clear();
    const choices=$('themes'),menu=$('roomTheme');
    choices.replaceChildren();menu.replaceChildren();
    for(const config of storeUi.ordered('scenes',configs)){
      const {id,name,model,screens}=config;
      if(!models.has(model)||themes.has(id))continue;
      themes.set(id,config);
      const button=btn('',()=>theme(id));
      button.dataset.theme=id;
      storeUi.mark(button,'scenes',id);
      const view={front:'正面',left:'左侧',right:'右侧',overview:'全景'}[config.camera];
      const spatial=document.documentElement.dataset.scenes!=='flat';
      const orbit=spatial&&model==='tower';
      const count=screens+(orbit?' 路':' 屏');
      const activeReel=programFor(config);
      const detail=activeReel?(activeReel.kind==='hall'?'第一人称 · 循环探索':'座椅视角 · 约 5 分钟'):
        artwork[id]?.reel?'固定机位 · 互动需三维组件':view+'机位 · '+config.fov+'° 视角';
      button.title=name+' · '+count+' · '+detail;
      const preview=node('span','room-preview'),image=node('img');
      // The 2D renderer still needs its original calibrated screen apertures.
      const rendered=spatial&&!artwork[id]&&['tower','train'].includes(model);
      image.onerror=()=>{image.onerror=null;image.src=roomCover(config);};
      image.src=rendered?'images/scene-'+model+'-view.'+(model==='train'?'png':'jpg'):poster(config);
      image.alt='';image.loading='lazy';
      preview.style.backgroundColor=config.light;
      preview.style.filter='brightness('+config.brightness+')';
      preview.append(image);
      const weather=config.weatherIntensity&&config.weather!=='none'?(config.weather==='rain'?'雨':'雪'):'';
      if(model==='studio')preview.append(node('span','room-variant',activeReel?'互动 · v1.0':spatial?'原创 3D':'固定机位'));
      else if(id!==model)preview.append(node('span','room-variant',weather?'自定义 · '+weather:'自定义'));
      const title=node('strong','',name);
      if(orbit&&id===model)preview.append(node('span','room-variant','360° 绕塔'));
      button.append(preview,title,node('small','',count),node('span','room-view-note',detail));
      choices.append(button);menu.add(new Option(name,id));
    }
    theme(themes.has(style)?style:themes.keys().next().value);
    fitShelf();
    if(playing&&!switching){
      if(!bank&&!previewing&&JSON.stringify(before)!==JSON.stringify(current()))switchScene();
      else refreshArt(current(),old,artwork);
    }
  }
  const sourceGroup=$('roomSources'),fromSearch=$('roomFromSearch'),fromTheater=$('roomTheater'),library=$('roomLibrary');
  const changePage=$('roomSwitch'),pageMenu=$('roomPages');
  let source='',searchId='',rows=[],theaterCount=0,snapshotId=0;
  const menuPages=()=>[...pages].filter(([id,p])=>!p.concealed&&!p.personal&&id!=='favorites')
    .sort(([,a],[,b])=>(b.visited||0)-(a.visited||0));
  const protectedLibrary=()=>typeof protection!=='undefined'&&protection.locked;
  function closePages(){
    pageMenu.hidden=true;
    changePage.setAttribute('aria-expanded','false');
  }
  function displaySources(){
    const searchPage=pages.get(searchId),favorites=pages.get('favorites');
    const count=(id,raw)=>source===id&&!reading?rows.length:raw;
    const label=(button,id,total,note)=>{
      button.setAttribute('aria-pressed',String(!!id&&source===id));
      button.querySelector('small').textContent=id&&source===id&&reading?'正在读取片单…':total+' 部 · '+note;
    };
    const searchTitle=searchPage?.title||'搜索页';
    sourceGroup.dataset.source=source;
    sourceGroup.dataset.count=rows.length;
    sourceGroup.dataset.web=rows.filter(r=>r.web).length;
    label(fromTheater,'theater',count('theater',theaterCount),'已打开的小窗');
    fromSearch.querySelector('strong').textContent=searchTitle;
    fromSearch.title=searchTitle;
    fromSearch.disabled=!searchId;
    changePage.disabled=menuPages().length<2;
    label(fromSearch,searchId,count(searchId,searchPage?.visible.length||0),searchId?'搜索结果':'暂无搜索页');
    label(library,'favorites',count('favorites',favorites?.visible.length||Number($('favoriteCount').textContent)||0),'网络存储');
    if(protectedLibrary())library.querySelector('small').textContent='解锁后查看 · 网络存储';
  }
  function pickSearch(id){
    closePages();
    searchId=id;
    chooseSource(id);
  }
  changePage.onclick=()=>{
    if(!pageMenu.hidden)return closePages();
    pageMenu.replaceChildren();
    for(const [id,p] of menuPages()){
      const option=btn('',()=>{pickSearch(id);fromSearch.focus({preventScroll:true});});
      option.append(node('span','',p.title),node('small','',p.visible.length+' 部'));
      option.dataset.page=id;
      option.title=p.title;
      option.setAttribute('aria-pressed',String(id===searchId));
      pageMenu.append(option);
    }
    const selected=pageMenu.querySelector('[aria-pressed=true]');
    changePage.setAttribute('aria-expanded','true');
    pageMenu.hidden=false;
    selected?.focus({preventScroll:true});
    selected?.scrollIntoView({block:'nearest'});
  };
  pageMenu.onkeydown=e=>{
    if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
    e.preventDefault();
    const button=e.key==='ArrowUp'?e.target.previousElementSibling:e.key==='ArrowDown'?e.target.nextElementSibling:
      e.key==='Home'?pageMenu.firstChild:pageMenu.lastChild;
    button?.focus();
  };
  function dismissPages(e){
    if(!pageMenu.hidden&&!pageMenu.contains(e.target)&&!changePage.contains(e.target))closePages();
  }
  document.addEventListener('pointerdown',dismissPages);
  document.addEventListener('focusin',dismissPages);
  fromTheater.onclick=()=>chooseSource('theater');
  fromSearch.onclick=()=>pickSearch(searchId);
  function chooseSource(id){
    closePages();
    source=id;
    list();
  }
  // Never use search result IDs across tabs. Theater rows refer to the
  // suspended windows and the main process resolves their current items.
  const openWindows=()=>api.companion({action:'list',id:'theater',itemIds:[]});
  async function refreshTheaterCount(){
    const ticket=++snapshotId;
    if(source==='theater'||page.hidden||playing)return;
    const windows=await openWindows().catch(()=>[]);
    if(ticket!==snapshotId||page.hidden||playing||source==='theater')return;
    theaterCount=windows.length;displaySources();
  }
  async function list(keep=false){
    clearTimeout(refreshTimer);refreshTimer=0;
    const id=source,op=keep?epoch:++epoch,request=++listRequest;
    const outdated=()=>op!==epoch||request!==listRequest||playing;
    if(!keep){rows=[];reading=!!id;update();}
    if(!id)return;
    try{
      const nextRows=id==='theater'?await openWindows():
        await api.companion({action:'list',id,itemIds:pages.get(id)?.visible||[]});
      if(outdated())return;
      rows=nextRows;
      if(id==='theater')theaterCount=rows.length;
      reading=false;update();
    }catch(e){if(!outdated()){rows=[];reading=false;update();$('roomHint').textContent=errorText(e);}}
  }
  function refresh(id){
    if(page.hidden||playing)return;
    if(!pages.has(searchId)||pages.get(searchId).concealed){
      closePages();
      searchId=roomSourceId(pages);
      if(searchId==='favorites')searchId='';
      if(source!=='theater'&&source!=='favorites')return chooseSource(searchId);
    }
    if(source===id&&!refreshTimer)refreshTimer=setTimeout(()=>list(true),350);
    else if(id===searchId||id==='favorites')displaySources();
  }
  function showPicker(requested){
    picker.hidden=false;hud.hidden=true;
    searchId=roomSourceId(pages,requested);
    if(!searchId||searchId==='favorites')searchId=roomSourceId(pages);
    if(!searchId||searchId==='favorites')searchId='';
    const id=requested==='theater'?'theater':roomSourceId(pages,requested)||'theater';
    chooseSource(id);
    theme(style);planOptions();fitShelf();refreshTheaterCount();
  }
  function enter(){
    returnState=theater.suspend();
    const fresh=shelf.querySelector('.store-fresh');
    if(!fresh&&canEnter()&&watchConfig.roomGuide!==false&&themes.has('rain'))return previewRain();
    showPicker();
    fresh?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function setFullscreen(value){
    if(fullscreen===value)return;
    fullscreen=value;
    page.toggleAttribute('data-room-fullscreen',value);
    api.roomFullscreen?.(value).catch(toast);
  }
  function beginEntrance(){
    faults.clear();
    entrance?.destroy();
    entrance=null;
    if(programFor()){setFullscreen(watchConfig.roomFullscreen!==false);return}
    if(!canEnter())return;
    setFullscreen(watchConfig.roomFullscreen!==false);
    const cover=$('themes').querySelector('[aria-pressed=true] img');
    entrance=createRoomTunnel(page,stage,current(),previewing,skipEntrance,()=>back(),cover?.getAttribute('src')||poster(current()));
    syncPlayback();
  }
  function skipEntrance(){
    if(previewing)return finishPreview();
    if(entrance?.skipped)return back();
    entrance?.skip();
  }
  async function finishPreview(error,code){
    if(!previewing)return;
    const model=current().model;
    stop();
    showPicker();
    if(error){
      if(error.name!=='AbortError'){
        $('roomHint').textContent=errorText(error);
        faults.show(code||'LG-3D-003',model);
      }
      return;
    }
    if(code)faults.show(code,model);
    // Explicit skip counts as seen. Leaving the module during loading does not.
    watchConfig.roomGuide=false;
    try{await api.watchSettings({roomGuide:false});}catch(e){toast(e);}
  }
  async function previewRain(){
    const op=++epoch;
    previewing=playing=true;
    page.dataset.preview='';
    stage.hidden=false;
    picker.hidden=hud.hidden=true;
    theme('rain');
    try{
      // No playlist, guest webviews, or external media are needed for a tour.
      beginEntrance();
      const warning=await mount(op);
      if(op===epoch)finishPreview(null,warning);
    }catch(error){if(op===epoch)finishPreview(error);}
  }
  function leave(){
    stop();
    closePages();pageMenu.replaceChildren();
    rows=[];theaterCount=0;source=searchId='';++snapshotId;
    sourceGroup.dataset.count='0';sourceGroup.dataset.source='';
    returnState?.();returnState=null;
  }
  function privacyChanged(){
    if(page.hidden||previewing)return;
    if(playing&&(players.size||scene?.interactive||!plan?.itemIds.length))return;
    stop();showPicker(source);
  }
  // Pointer movement can reveal hints, but only the remote opens the panel.
  function setPanel(open){
    panel.hidden=!open;
    remote.setAttribute('aria-expanded',String(open));
    remoteTitle.textContent=open?'收起遥控器':'观影遥控器';
    remote.title=remoteTitle.textContent+' · '+remoteHelp.textContent;
    remote.setAttribute('aria-label',remote.title);
    if(open){
      if(focused>=0)scene?.unfocus();
    }else{
      if(!actions.hidden)showActions(false);
      badge.classList.remove('notice');
      hover.hidden=true;
    }
    reveal();
  }
  remote.onclick=()=>setPanel(panel.hidden);
  function notice(){
    badge.classList.add('notice');
    reveal();
  }
  function reveal(){
    if(!playing)return;
    hud.classList.remove('quiet');
    clearTimeout(idle);
    idle=setTimeout(()=>{
      badge.classList.remove('notice');
      if(panel.matches(':hover,:focus-within')||actions.matches(':hover,:focus-within'))return;
      hover.hidden=true;hud.classList.add('quiet');
    },3000);
  }
  function showActions(show){
    actions.hidden=!show;
    interact.setAttribute('aria-expanded',String(show));
    reveal();
  }
  interact.onclick=()=>showActions(actions.hidden);
  actions.onfocusin=actions.onpointerleave=panel.onpointerleave=reveal;
  function tell(message){
    badge.textContent=current().name+'   ·   '+message;
    notice();
  }
  function hint(text,x=0,y=0){
    hover.hidden=!text;
    if(text){
      hover.textContent=text;
      const rect=page.getBoundingClientRect();
      hover.style.transform='translate('+Math.max(8,Math.min(x-rect.left+15,rect.width-hover.offsetWidth-8))+'px,'+
        Math.max(8,Math.min(y-rect.top+15,rect.height-hover.offsetHeight-8))+'px)';
    }
  }
  function listen(i){
    const rows=active();
    const f=rows[i];if(!f)return;
    if(focused>=0&&i!==focused)scene?.unfocus();
    if(editing&&editing!==f)editWeb(null);
    sound=i;command(f.id,'listen');
    badge.textContent=current().name+'   ·   '+f.title;
    notice();
  }
  const active=()=>[...players.values()].slice(0,capacity());
  function focusChanged(i){
    focused=i;
    if(i<0){
      controls?.close();
    }else{
      setPanel(false);
      listen(i);
      controls?.open(i);
    }
    reveal();
  }
  function editWeb(f){
    editing?.video.roomSurface?.classList.remove('editing');
    editing=f;
    if(f){
      scene?.unfocus();
      walk(false);showActions(false);
      listen(active().indexOf(f));
      f.video.roomSurface.classList.add('editing');
    }
    webButton.setAttribute('aria-pressed',String(!!f));
    webButton.textContent=f?'返回观影':'操作网页';
    syncCamera();
    reveal();
  }
  webButton.onclick=()=>{
    const rows=active();
    editWeb(editing?null:rows[sound]?.web?rows[sound]:rows.find(f=>f.web));
  };
  // Keep the precise remaining duration across pauses. Drawing a countdown
  // once per second must not change the interval after a slow video frame.
  function freezeClock(){
    clearTimeout(clock);
    if(deadline)remaining=Math.max(0,deadline-performance.now());
    deadline=0;
  }
  function runClock(reset=false){
    freezeClock();
    if(reset)remaining=plan.minutes*60000;
    countdown.hidden=!plan.minutes;
    if(!plan.minutes)return;
    if(!paused&&!advancing)deadline=performance.now()+remaining;
    function tick(){
      const left=deadline?Math.max(0,deadline-performance.now()):remaining;
      const seconds=Math.ceil(left/1000);
      countdown.textContent='换组 '+[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
      if(!deadline)return;
      if(!left){advance();return;}
      clock=setTimeout(tick,left-(seconds-1)*1000+1);
    }
    tick();
  }
  async function advance(){
    if(!playing||advancing||!plan?.itemIds.length)return;
    const session=plan;
    advancing=next.disabled=true;
    freezeClock();
    try{
      await api.companion({action:'advance'});
    }catch(e){
      if(plan===session){badge.textContent=errorText(e);notice();}
    }finally{
      if(plan===session){
        advancing=next.disabled=false;
        runClock(true);
      }
    }
  }
  next.onclick=advance;
  function syncPlayback(){
    scene?.pause?.(paused||!!entrance);
    ambience?.pause(paused||!!entrance);
    if(scene?.interactive){scene.sync();return}
    const rows=active();
    if(rows.length&&sound>=rows.length)listen(0);
    for(const f of players.values()){
      if(!f.seq)continue;
      const hold=paused||!!f.paused||!!entrance||!!programFor()||!rows.includes(f);
      if(f.held===hold)continue;
      f.held=hold;command(f.id,'pause',hold,f.seq);
      if(f.web)continue;
      if(hold)f.video.pause();
      else {
        const seq=f.seq;
        f.video.play().catch(e=>{if(playing&&e.name!=='AbortError')command(f.id,'error',null,seq);});
      }
    }
  }
  function syncCamera(){
    scene?.lock(!!(editing||entrance||previewing||modal()));
  }
  function walk(value){
    if(value&&editing)editWeb(null);
    const orbit=current()?.model==='tower',pilot=current()?.model==='cockpit',seated=pilot||['train','studio'].includes(current()?.model);
    const fixed=stage.dataset.engine==='flat',button=$('roomWalk');
    free=value&&!seated&&!fixed;
    scene?.walk?.(free);
    const guide=pilot?'驾驶位固定 · 左右拖动或按 ← → 转头':seated?'观景座固定 · 拖动或按方向键环顾':'拖动或按方向键环顾 · 在遥控器里开启'+(orbit?'绕塔':'走动');
    const steps=orbit?'拖动或按 A / D 绕塔 · 滚轮或 W / S 调距离':'WASD 走动 · 拖动转头 · Shift 快走';
    button.hidden=fixed||seated;
    button.replaceChildren(icon(free?'globe':'lock'),(free?'停止':'开启')+(orbit?'绕塔':'走动'));
    $('roomReset').textContent=seated?'视角复位':'回到原位';
    $('walkHint').textContent=(fixed?'固定机位':free?steps:guide)+(players.size?' · 点击屏幕专注观看':'');
    button.setAttribute('aria-pressed',String(free));
    button.title=free?'停止移动，仍可原地环顾':steps;
    remoteHelp.textContent=fixed?'切换场景 · 声音':seated?'视角复位 · 声音':orbit?'绕塔 · 场景 · 声音':'走动 · 场景 · 声音';
    remote.title=remoteTitle.textContent+' · '+remoteHelp.textContent;
    remote.setAttribute('aria-label',remote.title);
  }
  function unmount(){
    actions.replaceChildren();actions.hidden=interact.hidden=hover.hidden=true;
    interact.setAttribute('aria-expanded','false');
    if(editing)editWeb(null);
    scene?.destroy();scene=null;
    controls?.destroy();controls=null;focused=-1;
    ambience?.destroy();ambience=null;
    // Detaching a webview would destroy its live guest on camera changes.
    for(const el of stage.querySelectorAll('.room-surface'))el.style.visibility='hidden';
    delete stage.dataset.model;delete stage.dataset.scene;delete stage.dataset.engine;
  }
  async function mount(op){
    unmount();
    $('walkHint').hidden=true;reveal();
    syncPlayback();
    const program=programFor();
    if(program)return launchProgram(op,program);
    const videos=active().map(p=>p.video);
    if(!videos.length&&plan?.itemIds.length)throw Error('片单中没有可播放的影片');
    // Let the preview compositor submit a frame before loading a heavy model.
    if(entrance&&!entrance.skipped)await new Promise(resolve=>setTimeout(resolve,60));
    if(op!==epoch)return;
    // Choosing an installation without the optional 3D module is normal.
    // A missing module or atlas in a full installation is a recoverable fault.
    let warning;
    const missing=()=>{warning='LG-3D-004';return null;};
    const [mod,audio]=await Promise.all([
      document.documentElement.dataset.scenes==='flat'?null:import('./scenes/scene.js').catch(missing),
      previewing?null:import('./ambience.js').catch(missing)
    ]);
    if(op!==epoch)return;
    // Decode only the selected model's artwork behind the entrance.
    const config=current(),cockpit=config.model==='cockpit';
    let shop,horizon,spatial=!!mod;
    if(mod&&plated.has(config.model)){
      if(config.model==='train')horizon=await decoded('images/train-bay.png').catch(missing);
      let src;
      do{
        src=atlas(config);
        for(const url of new Set([src,builtInAtlas(config.model),'images/preview-train.png'])){
          shop=await decoded(url).catch(missing);
          if(op!==epoch)return;
          if(shop)break;
        }
      }while(op===epoch&&src!==atlas(config));
      spatial=!!shop;
    }
    mix(watchConfig.roomVolume??40);
    ambience=audio?.createAmbience(config,volume.valueAsNumber);
    const renderFailed=()=>{
      if(op!==epoch||!playing)return;
      const reason=Error('三维渲染中断，请重新进入场景。');
      if(previewing)finishPreview(reason,'LG-3D-002');
      else back(reason,'LG-3D-002');
    };
    if(spatial){
      const canvas=document.createElement('canvas');
      try{
        const context=canvas.getContext('webgl2',{alpha:plated.has(config.model)||config.model==='studio',antialias:true,powerPreference:'high-performance'});
        if(!context)throw Error('WebGL 2 不可用');
        scene=mod.createScene(stage,config,videos,focusChanged,canvas,context,{tell,hint,shop,horizon,ambience,renderFailed,
          windows:cockpit?cockpitWindows:config.model==='tower'?towerWindows:rainWindows,preview:previewing,intro:!!entrance&&!entrance.skipped});
        scene.pause?.(paused||!!entrance);
        for(const a of scene.actions)actions.append(btn(a.label,()=>{
          showActions(false);
          if(['抽幸运签','射击训练','左侧入座','右侧入座','壁画相机'].includes(a.label))setPanel(false);
          a.run();
        }));
        interact.hidden=!actions.childElementCount;
      }catch{
        scene?.destroy();scene=null;canvas.remove();actions.replaceChildren();interact.hidden=true;
        warning='LG-3D-001';
      }
    }
    const reduced=!scene;
    if(reduced)scene=flatScene(stage,config,videos,focusChanged,artwork[config.id]?poster(config):null);
    stage.dataset.model=config.model;
    stage.dataset.scene=config.id;
    stage.dataset.engine=reduced?'flat':'three';
    walk(false);
    ambience?.pause(paused||!!entrance);
    $('roomWalk').disabled=$('roomReset').disabled=reduced;
    $('roomReset').hidden=reduced;
    $('roomBadge').textContent=config.name+(reduced?' · 固定机位':interact.hidden?'':' · 可直接点击场景物件');
    if(entrance){
      await entrance.reveal(scene);
      if(op!==epoch)return;
      entrance.destroy();entrance=null;
      syncPlayback();
      reveal();
    }
    if(!previewing){
      controls=window.createRoomControls?.({stage,hud,close:()=>scene?.unfocus(),listen,active,command,reveal,
        editWeb,isPaused:()=>paused,resumeAll:()=>{if(paused)togglePause();},syncPlayback});
      $('walkHint').hidden=false;
      syncCamera();
      if(warning)faults.show(warning,config.model,true);
      reveal();
    }
    return warning;
  }
  // Only the two catalog programs verified by the main process can use the
  // bundled renderer. A normal studio and its entire player path are unchanged.
  function programFor(config=current()){
    const reel=config&&artwork[config.id]?.reel;
    return config?.model==='studio'&&reel&&document.documentElement.dataset.scenes!=='flat'?reel:null;
  }
  async function launchProgram(op,program){
    // Select by the installed, verified media revision. A client update
    // alone must not replace an installed scene or change a reopened save.
    const renderer=program.kind==='hall'&&program.revision===2
      ?import('./programs/letter-hall.js'):import('./programs/night-reel.js');
    const [module,projection]=await Promise.all([renderer,import('./scenes/scene.js')]);
    if(op!==epoch||!playing)return;
    const config=current();
    let chosen=null;
    stage.dataset.model=config.model;stage.dataset.scene=config.id;stage.dataset.engine='reel';
    hud.hidden=true;
    scene=module.openMidnight(stage,program,{
      exit:()=>{if(playing&&op===epoch)back()},
      fullscreen:()=>setFullscreen(!fullscreen),
      hasNext:!!plan&&plan.itemIds.length>players.size,advance,
      project:projection.webScreens,
      players:active,
      web:f=>{if(f.web)editWeb(f)},
      route(front,enabled,blocked,level=0,watch=false){
        if(op!==epoch||!playing)return;
        if(editing){enabled=new Set([editing]);front=editing;blocked=false}
        if(front!==chosen){
          if(front){
            sound=active().indexOf(front);
            command(front.id,'listen').catch(toast);
          }else if(chosen?.web&&!chosen.video.muted){
            command(chosen.id,'mute').catch(toast);
          }
          chosen=front;
        }
        for(const f of players.values()){
          const v=f.video,hold=blocked||!enabled.has(f)||!!f.paused;
          if(!watch||front!==f||hold)v.muted=f!==front||hold||!level;
          if(level&&!watch)v.volume=level;
          if(!f.seq||hold===f.held)continue;
          f.held=hold;command(f.id,'pause',hold,f.seq).catch(toast);
          if(f.web)continue;
          if(hold)v.pause();
          else {
            const seq=f.seq;
            v.play().catch(e=>{if(op===epoch&&f.seq===seq&&e.name!=='AbortError')command(f.id,'error',null,seq)});
          }
        }
      }
    });
    scene.sync();
    $('roomBadge').textContent=config.name;
  }

  async function loadPlayers(){
    const op=++epoch;
    freezeClock();
    unmount();
    players.forEach(remove);
    sound=0;advancing=false;
    plan={...plan,capacity:streams()};
    countdown.hidden=true;
    panel.querySelectorAll('button:not(#roomExit),select').forEach(b=>b.disabled=true);
    reveal();
    $('roomBadge').textContent='正在布置场景…';
    try{
      beginEntrance();
      // An empty visit has no queue. Don't start a player or turn a failed
      // media session into a successful empty visit.
      if(plan.itemIds.length){
        const count=await api.companion({action:'start',...plan});
        for(let i=0;op===epoch&&i<100&&players.size<count;i++)await new Promise(resolve=>setTimeout(resolve,15));
        if(op!==epoch)return;
        if(!count||players.size<count)throw Error('影片播放位未就绪，请重新进入场景。');
      }
      await mount(op);
      if(op!==epoch)return;
      $('roomTheme').disabled=$('roomPause').disabled=$('roomSound').disabled=webButton.disabled=interact.disabled=next.disabled=false;
      $('roomSound').hidden=!players.size;
      next.hidden=plan.itemIds.length<=players.size;
      runClock(true);
      if(!plan.itemIds.length&&!watchConfig.roomEmptySeen){
        watchConfig.roomEmptySeen=true;
        api.watchSettings({roomEmptySeen:true}).catch(e=>toast(errorText(e)));
      }
    }catch(e){if(op===epoch)back(e);}
  }
  function pauseLabel(){
    $('roomPause').textContent=(paused?'继续':'暂停')+(plan.itemIds.length?'播放':'场景');
  }
  async function start(explore=false){
    if(page.hidden||picker.hidden||reading||playing||emptyDialog.open||!current())return;
    // Keep an explicit empty choice even if a running search finishes
    // behind the modal. A later visit uses the refreshed list normally.
    const id=source,itemIds=explore?[]:rows.map(row=>row.id);
    if(!itemIds.length&&!explore&&!watchConfig.roomEmptySeen){
      $('roomEmptyText').textContent='可以先进入「'+current().name+'」体验场景。'+(programFor()?
        '空位会播放试映短片，你也可以在场景内选择本地影片。':'放映位会保持空置，想看影片时可以返回选片。');
      emptyDialog.showModal();
      return;
    }
    const timed=itemIds.length>0&&timer.checked;
    if(timed&&!minutes.reportValidity())return;
    clearTimeout(refreshTimer);refreshTimer=0;
    plan={id,itemIds,mode:mode.value,minutes:timed?minutes.valueAsNumber:0};
    playing=true;paused=false;
    setPanel(false);
    hud.hidden=stage.hidden=false;picker.hidden=true;
    pauseLabel();
    await loadPlayers();
  }
  function resetPlayer(f){
    f.seq=null;
    if(f.web){
      if(editing===f)editWeb(null);
      f.web.destroy();f.web=null;
      f.video.roomSurface.remove();delete f.video.roomSurface;
      webButton.hidden=!active().some(row=>row.web);
    }
    f.video.pause();f.video.removeAttribute('src');f.video.load();
  }
  function remove(f){
    if(active()[focused]===f)scene?.unfocus();
    resetPlayer(f);
    players.delete(f.id);
    controls?.update?.();
  }
  function stop(){
    if(emptyDialog.open)emptyDialog.close();
    faults.clear();
    ++epoch;clearTimeout(refreshTimer);refreshTimer=0;
    if(!playing)return;
    playing=false;clearTimeout(idle);hud.hidden=stage.hidden=true;
    setPanel(false);
    const hadQueue=!!plan?.itemIds.length;
    freezeClock();plan=null;countdown.hidden=true;
    entrance?.destroy();entrance=null;
    setFullscreen(false);
    unmount();
    $('roomBadge').textContent='';
    players.forEach(remove);
    if(hadQueue)api.companion({action:'stop'}).catch(toast);
    previewing=false;delete page.dataset.preview;
    if(pendingThemes)setScenes(...pendingThemes);
  }
  function back(error,code='LG-3D-003'){
    const model=current()?.model;
    stop();picker.hidden=false;
    update();
    if(error&&error.name!=='AbortError'){
      $('roomHint').textContent=errorText(error);
      faults.show(code,model);
    }
    else refresh(source);
    $('roomStart').focus({preventScroll:true});
  }
  function receive({event,id,data}){
    if(!playing||previewing||!plan?.itemIds.length)return;
    if(event==='create'){
      const v=document.createElement('video');
      v.playsInline=true;v.muted=true;v.crossOrigin='anonymous';
      const f={id,title:data.title,video:v};
      players.set(id,f);
      v.onplaying=()=>{if(f.seq)command(id,'playing',null,f.seq);};
      v.onended=()=>{if(f.seq)command(id,'ended',null,f.seq);};
      v.onerror=()=>{if(f.seq&&v.currentSrc)command(id,'error',null,f.seq);};
      return;
    }
    const f=players.get(id);if(!f)return;
    if(event==='info'){
      f.video.muted=data.muted;
      if(data.title&&data.title!==f.title){
        f.title=data.title;
        if(active()[sound]===f)$('roomBadge').textContent=current().name+'   ·   '+f.title;
      }
    }
    if(event==='mute')f.video.muted=data;
    if(event==='video'){
      f.start=data.start||0;f.duration=data.duration||0;
      f.seq=data.seq;f.video.src=data.url;f.held=undefined;syncPlayback();controls?.update?.();
    }
    if(event==='web'){
      f.start=f.duration=0;
      const surface=f.video.roomSurface=node('div','room-surface');
      const footer=node('footer');
      footer.append(btn('返回观影',()=>editWeb(null)));
      surface.append(footer);stage.append(surface);
      f.web=showWeb.mount(f,id,data.seq,data,true);
      webButton.hidden=false;
      f.seq=data.seq;f.held=undefined;syncPlayback();controls?.update?.();
    }
    if(event==='reset')resetPlayer(f);
    if(event==='failed'){badge.textContent=f.title+' · '+data;notice();}
    if(event==='close')remove(f);
    if(scene?.interactive&&['close','reset','failed'].includes(event))scene.sync();
  }
  library.onclick=async()=>{
    const op=epoch;
    if(!await ensureUnlocked()||op!==epoch)return;
    if(!pages.has('favorites'))await search({keyword:'个人影片库',personal:true,background:true});
    if(op===epoch&&pages.has('favorites'))chooseSource('favorites');
  };
  $('roomSearch').onclick=()=>select('home');
  $('roomExit').onclick=()=>back();
  $('roomStart').onclick=()=>start();
  $('roomReselect').onclick=()=>emptyDialog.close();
  $('roomExplore').onclick=()=>{
    if(!emptyDialog.open)return;
    emptyDialog.close();
    start(true);
  };
  $('roomWalk').onclick=()=>walk(!free);
  $('roomReset').onclick=()=>{scene?.reset();walk(false);};
  async function switchScene(){
    if(!plan)return;
    if(plan.capacity!==streams())return loadPlayers();
    const op=++epoch;
    freezeClock();
    try{
      beginEntrance();
      await mount(op);
      if(op===epoch)runClock();
    }
    catch(error){if(op===epoch)back(error);}
  }
  $('roomTheme').onchange=async e=>{
    const id=e.target.value;
    if(pendingThemes)setScenes(...pendingThemes,true);
    theme(id);e.target.blur();
    setPanel(false);
    await switchScene();
  };
  function togglePause(){
    paused=!paused;pauseLabel();
    syncPlayback();
    runClock();
    controls?.update?.();
  }
  $('roomPause').onclick=togglePause;
  $('roomSound').onclick=()=>{if(players.size)listen((sound+1)%active().length);};
  panel.onfocusin=reveal;
  page.onpointermove=()=>{if(!panel.hidden||free||!hover.hidden)reveal();};
  // Settings and player dialogs now open above this page. Keep their keyboard
  // input separate from the first-person camera and the suspended theater.
  const modal=()=>!!document.querySelector('dialog[open]');
  const focusGuard=new MutationObserver(events=>{
    if(events.some(e=>e.type==='attributes'||[...e.addedNodes,...e.removedNodes].some(el=>el.matches?.('dialog'))))syncCamera();
  });
  for(const el of document.querySelectorAll('dialog'))focusGuard.observe(el,{attributeFilter:['open']});
  // Report dialogs are attached on demand and removed again on close.
  focusGuard.observe(document.body,{childList:true});
  window.addEventListener('keydown',e=>{
    if(page.hidden||e.key!=='Escape'||modal()||scene?.interactive&&!editing)return;
    e.stopPropagation();
    if(!pageMenu.hidden){closePages();changePage.focus({preventScroll:true});}
    else if(entrance)skipEntrance();
    else if(editing)editWeb(null);
    else if(focused>=0)scene?.unfocus();
    else if(!actions.hidden)showActions(false);
    else if(scene?.leaveActivity?.())return;
    else if(!panel.hidden){setPanel(false);remote.focus({preventScroll:true});}
    else if(playing)back();
  },true);
  function locked(){
    if(page.hidden||playing&&plan&&!plan.itemIds.length)return;
    if(source==='favorites'||source==='theater'&&rows.some(row=>row.personal)){stop();showPicker();}
    else if(!playing){displaySources();refreshTheaterCount();}
  }
  return {enter,leave,update,refresh,setScenes,receive,locked,privacyChanged,pose:()=>scene?.pose?.(),thumbnail:()=>scene?.thumbnail?.(),info:()=>active().map(f=>[f.title,f.video.readyState,f.video.currentTime])};
})();

// Preserve the last search even when the user visits Home, websites or
// Favorites before entering the room. Closed/private pages cannot win.
function roomSourceId(pages,requested){
  if(pages.has(requested)&&!pages.get(requested).concealed)return requested;
  let recent,library;
  for(const [id,p] of pages){
    if(p.concealed)continue;
    if(p.personal||id==='favorites'){library=id;continue;}
    if(!recent||(p.visited||0)>=(pages.get(recent).visited||0))recent=id;
  }
  return recent||library;
}

// A passive entry point, independent of transient hints and the remote.
// Only the fixed identifiers are handed off, and only after a click.
function roomFaults(hud,hint){
  const labels={'LG-3D-001':'三维初始化失败，已使用固定机位','LG-3D-002':'画面渲染中断',
    'LG-3D-003':'进入场景失败','LG-3D-004':'部分场景资源未能加载'};
  const bar=node('div','room-fault'),message=node('span');
  const send=btn('本地报告',null,'','error'),dismiss=btn('',()=>clear(),'','close');
  bar.id='roomFault';bar.setAttribute('role','status');
  send.id='roomFaultReport';
  dismiss.setAttribute('aria-label','关闭场景异常提示');
  bar.append(message,send,dismiss);
  function clear(code){
    if(code&&code!==bar.dataset.code)return;
    send.onclick=null;bar.remove();
  }
  function show(code,model,playing=false){
    if(!Object.hasOwn(labels,code))return;
    const scene=['rain','tower','train','cockpit'].includes(model)?model:'';
    bar.dataset.code=code;
    message.textContent=labels[code]+' · '+code;
    send.onclick=()=>window.faultReports?.open(code,scene);
    if(playing)hud.append(bar);
    else hint.before(bar);
  }
  return {show,clear};
}

// Express the crop in fractions of the original view. Both renderers use
// the same eased framing, leaving room for the casing and playback controls.
function roomLens(stage,bounds,apply,onFocus){
  const home={x:0,y:0,scale:1};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let selected=null,frame=home,transition=null;
  function draw(now){
    if(!transition)return;
    const {from,to,start}=transition;
    const t=reduced?1:Math.max(0,Math.min(1,(now-start)/460));
    const s=t*t*(3-2*t);
    const lerp=k=>from[k]+(to[k]-from[k])*s;
    frame=t===1?to:{x:lerp('x'),y:lerp('y'),scale:lerp('scale')};
    if(t===1)transition=null;
    apply(frame);
  }
  function target(){
    if(!selected)return home;
    const {x,y,w,h}=bounds(selected);
    const scale=Math.max(.1,Math.min(7,.57/w,.58/h));
    return {x:.5-x*scale,y:.455-y*scale,scale};
  }
  function choose(screen,source){
    if(!selected&&!screen)return;
    selected=screen===selected?null:screen;
    if(selected)stage.dataset.focused=String(source);
    else delete stage.dataset.focused;
    transition={from:frame,to:target(),start:performance.now()};
    onFocus(selected?source:-1);
    if(transition)draw(transition.start);
  }
  function resize(){
    transition=null;
    apply(frame=target());
  }
  function destroy(){
    if(selected)onFocus(-1);
    delete stage.dataset.focused;
    selected=transition=null;
  }
  return {choose,draw,resize,destroy,selected:()=>selected,busy:()=>!!(selected||transition)};
}

// The six original CRTs in the shop atlas (1672 x 941), in playlist slot order.
// Both renderers align to the same glass and casing. Slots 4 and 1 face front.
const rainWindows=[
  {shell:[278,301,457,425],glass:[303,316,423,408],z:-.261},
  {shell:[820,349,1154,577],glass:[834,366,1097,563],z:-.148},
  {shell:[1166,303,1309,423],glass:[1179,317,1278,406],z:-.263},
  {shell:[268,445,450,580],glass:[285,460,412,565],z:-.214},
  {shell:[468,351,802,576],glass:[483,366,749,562],z:-.135},
  {shell:[1173,439,1322,583],glass:[1185,454,1296,566],z:-.222}
];

// Sample regions for the fixed fallback poster and in-cabinet preview only.
// Physical cabinet locations live in tower-sets.js.
const towerWindows=[
  {shell:[[637,373],[1020,381],[1029,623],[638,647]],glass:[655,392,946,615],z:.53,roll:-.006},
  {shell:[[750,96],[936,101],[950,226],[738,226]],glass:[757,111,894,216],z:.03,roll:.013},
  {shell:[[583,247],[770,230],[761,369],[571,389]],glass:[589,248,726,366],z:.231,roll:-.062},
  {shell:[[844,232],[1053,245],[1083,381],[831,368]],glass:[868,245,1022,360],z:.221,roll:.047},
  {shell:[[438,451],[609,430],[598,598],[430,607]],glass:[448,453,568,584],z:.31,roll:-.05},
  {shell:[[1045,446],[1219,464],[1227,609],[1033,613]],glass:[1053,464,1193,598],z:.342,roll:.06},
  {shell:[[356,620],[577,609],[556,796],[348,796]],glass:[366,629,525,772],z:.448,roll:-.033},
  {shell:[[577,682],[694,678],[689,797],[569,799]],glass:[589,691,677,768],z:.65,roll:-.013},
  {shell:[[723,679],[869,661],[871,799],[715,801]],glass:[736,681,835,772],z:.655,roll:.015},
  {shell:[[883,625],[1106,623],[1118,792],[875,800]],glass:[898,640,1065,777],z:.63,roll:-.006},
  {shell:[[1140,614],[1340,628],[1359,793],[1133,788]],glass:[1156,633,1314,767],z:.475,roll:.045}
];

// Projected aperture outlines from the cockpit calibration frame. The sloping
// corners clear the armoured brow and the two grip guards in the foreground.
const cockpitWindows=[
  {rect:[567,427,834,570],rim:[[570,449],[586,427],[833,427],[833,569],[568,569]]},
  {rect:[840,427,1107,570],rim:[[841,427],[1083,427],[1098,448],[1106,569],[841,569]]},
  {rect:[413,436,525,501],rim:[[424,436],[525,447],[517,501],[413,490]],slope:.10},
  {rect:[411,508,525,571],rim:[[415,508],[519,515],[525,571],[438,567],[425,552],[411,548]],slope:.06},
  {rect:[1145,436,1256,501],rim:[[1145,447],[1245,436],[1256,490],[1152,501]],slope:-.10},
  {rect:[1147,508,1261,571],rim:[[1150,515],[1258,508],[1261,549],[1251,552],[1237,568],[1147,571]],slope:-.06}
];

// A small illustration for user-authored sets without a preview image.
// No extra asset or 3D component is required on the base installation.
function roomCover(config){
  if(config.model!=='studio')return 'images/preview-train.png';
  const background=config.studio.background;
  const dots=Array.from({length:config.screens},(_,i)=>
    '<circle cx="'+(160+(i-(config.screens-1)/2)*12)+'" cy="153" r="2.4" fill="#8deed9"/>').join('');
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">'+
    '<defs><linearGradient id="sky" x2=".2" y2="1"><stop stop-color="#274684"/><stop offset="1" stop-color="#74eedd"/></linearGradient></defs>'+
    '<rect width="320" height="180" fill="'+background+'"/><path d="M0 0L77 33H243L320 0V180H0Z" fill="#091524" opacity=".65"/>'+
    '<path d="M0 15L60 39V118L0 148M320 15L260 39V118L320 148" fill="url(#sky)" opacity=".32"/>'+
    '<rect x="77" y="33" width="166" height="94" rx="6" fill="url(#sky)"/>'+
    '<circle cx="196" cy="66" r="13" fill="#fff0c5"/><path d="M77 105L117 72L169 108L217 83L243 100V127H77Z" fill="#254d65"/>'+
    '<path d="M77 114L124 103L164 116L203 103L243 109V127H77Z" fill="#14313f"/>'+dots+'</svg>');
}

// The no-WebGL fallback keeps real playback, but only the fixed camera.
function flatScene(stage,config,videos,onFocus,poster){
  const style=config.model,slots=roomScreenSlots(config,videos);
  const screens={
    train:[[642,27,1030,175],[331,68,595,175],[1077,68,1341,175],[833,710,1031,827]],
    tower:towerWindows.map(({glass})=>glass),
    cockpit:cockpitWindows.map(({rect})=>rect),
    rain:rainWindows.map(({glass})=>glass),
    snow:[[302,200,565,410],[723,205,995,410],[1168,204,1449,410],[301,513,564,716],[732,515,1002,718],[1184,508,1476,724]],
    office:[[103,358,461,564],[476,358,829,563],[844,358,1196,563],[1212,358,1570,563]],
    monitor:[[28,263],[283,518],[537,773]].flatMap(([t,b])=>[[23,420],[437,827],[845,1236],[1253,1649]].map(([l,r])=>[l,t,r,b]))
  };
  const backdrop=node('div','fixedRoom '+style);
  backdrop.dataset.screenSlots=slots.join(',');
  const tube=style==='rain'||style==='tower';
  const calibrated=tube||style==='cockpit'||style==='train';
  const cinema=!screens[style]||!calibrated&&document.documentElement.dataset.scenes==='flat';
  if(cinema){
    backdrop.classList.add('cinema');
    const columns=config.screens>4?3:config.screens===1?1:2;
    backdrop.style.gridTemplateColumns='repeat('+columns+','+(85/columns)+'%)';
    screens[style]=slots.map(()=>[0,0,640,360]);
  }
  const base=roomCover(config);
  const replaceArtwork=image=>{backdrop.style.backgroundImage='url("'+image.src+'")';};
  replaceArtwork({src:poster||base});
  backdrop.style.backgroundColor=config.light;
  backdrop.style.filter='brightness('+config.brightness+')';
  backdrop.dataset.overlay=String(config.overlay);
  backdrop.style.setProperty('--screen-gain',String(config.screenBrightness/config.brightness));
  stage.append(backdrop);
  const views=[];
  screens[style].forEach(([x,y,r,b],i)=>{
    const canvas=node('canvas');
    canvas.width=r-x;canvas.height=b-y;
    if(!cinema)canvas.style.cssText='left:'+x/16.72+'%;top:'+y/9.41+'%;width:'+(r-x)/16.72+'%;height:'+(b-y)/9.41+'%';
    const source=slots[i]??-1;
    if(style==='cockpit'){
      const poly=cockpitWindows[i].rim.map(([u,v])=>100*(u-x)/(r-x)+'% '+100*(v-y)/(b-y)+'%');
      canvas.style.clipPath='polygon('+poly.join(',')+')';
    }
    if(style==='train'&&i===3)canvas.style.transform='rotate(3deg) skewX(-10deg)';
    if(tube){
      if(!videos.length)return;
      // Use the opening of the rendered case, including its black bezel.
      const well=node('div','tube-well');
      well.style.cssText=canvas.style.cssText;
      if(style==='tower')well.style.transform='rotate('+towerWindows[i].roll+'rad)';
      canvas.removeAttribute('style');
      well.append(canvas);backdrop.append(well);
    }else backdrop.append(canvas);
    if(source<0){
      canvas.className='screen-off';
      return;
    }
    canvas.title='点击专注观看，再次点击返回';
    canvas.onclick=e=>{e.stopPropagation();lens.choose(canvas,source);};
    views.push({canvas,video:videos[source],width:canvas.width,height:canvas.height});
  });
  function paint(canvas,video){
    if(video.roomSurface){
      const rect=canvas.getBoundingClientRect(),box=stage.getBoundingClientRect();
      if(style==='cockpit'){
        video.roomSurface.style.setProperty('--visor-cut',canvas.style.clipPath);
      }
      const scale=Math.min(rect.width/960,rect.height/540)*(tube?.975:1);
      const x=rect.x-box.x+(rect.width-960*scale)/2,y=rect.y-box.y+(rect.height-540*scale)/2;
      Object.assign(video.roomSurface.style,{visibility:'visible',zIndex:'1',transform:'translate('+x+'px,'+y+'px) scale('+scale+')'});
      return;
    }
    if(video.readyState>=2){
      const ctx=canvas.getContext('2d');
      if(!calibrated)return ctx.drawImage(video,0,0,canvas.width,canvas.height);
      const scale=Math.min(canvas.width/video.videoWidth,canvas.height/video.videoHeight);
      const w=video.videoWidth*scale,h=video.videoHeight*scale;
      ctx.fillStyle='#101722';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(video,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
    }
  }
  const draw=setInterval(()=>views.forEach(({canvas,video})=>paint(canvas,video)),66);
  let frame;
  backdrop.style.transformOrigin='0 0';
  const lens=roomLens(stage,canvas=>{
    const view=backdrop.getBoundingClientRect(),rect=canvas.getBoundingClientRect();
    return {x:(rect.left-view.left+rect.width/2)/view.width,y:(rect.top-view.top+rect.height/2)/view.height,
      w:rect.width/view.width,h:rect.height/view.height};
  },({x,y,scale})=>{
    backdrop.style.transform=scale===1&&!x&&!y?'':'translate('+x*100+'%,'+y*100+'%) scale('+scale+')';
    for(const {canvas,video} of views)if(video.roomSurface)paint(canvas,video);
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(lens.draw);
  },index=>{
    // Redraw the enlarged display at viewing resolution without allocating
    // a high-resolution buffer for every small screen in the fallback.
    for(const {canvas,video,width,height} of views){
      const scale=canvas===lens.selected()?Math.max(1,Math.min(1920/width,1080/height,
        stage.clientWidth*.57*devicePixelRatio/width,stage.clientHeight*.58*devicePixelRatio/height)):1;
      if(canvas.width!==Math.round(width*scale)){
        canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
        paint(canvas,video);
      }
    }
    onFocus(index);
  });
  const unfocus=()=>lens.choose(null);
  backdrop.onclick=unfocus;
  let weather;
  if(!cinema&&config.weather!=='none'&&config.weatherIntensity){
    const canvas=node('canvas','weather');
    canvas.width=1672;canvas.height=941;backdrop.append(canvas);
    weather=createWeather(canvas,{type:config.weather,intensity:config.weatherIntensity,...(style==='snow'&&{
      glass:[225,92,1386,663],sill:[[164,820],[227,750],[440,782],[960,790],[1500,774],[1672,824]],
      ground:[[0,932],[230,912],[559,933],[823,890],[1140,928],[1530,914],[1672,933]]
    })});
  }
  return {lock(){},reset:unfocus,unfocus,replaceArtwork,destroy(){
    clearInterval(draw);cancelAnimationFrame(frame);lens.destroy();weather?.destroy();backdrop.remove();
  }};
}

// Shared by the 3D renderer and the fixed-camera fallback. Shuffle the
// mapping once on entry, never the active playlist or its audio index.
function roomScreenSlots(config,videos){
  const slots=Array.from({length:config.screens},(_,i)=>i<videos.length?i:-1);
  // Keep the audible video on a front-facing display. Randomize the remaining placements.
  const lead={rain:[4,1],cockpit:[0,1],train:[0],tower:[0,10,9,1,5,8,2,6],studio:[0]}[config.model];
  if(lead&&videos.length){
    const front=lead.filter(i=>i<slots.length);
    if(!front.length)front.push(0);
    if(config.model!=='tower'&&videos.length===1&&front.length===2&&Math.random()<.5)front.reverse();
    const rest=slots.map((_,i)=>i).filter(i=>!front.includes(i));
    if(videos.length<slots.length)for(let i=rest.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [rest[i],rest[j]]=[rest[j],rest[i]];
    }
    slots.fill(-1);
    const order=front.concat(rest);
    order.slice(0,videos.length).forEach((slot,index)=>slots[slot]=index);
    return slots;
  }
  if(videos.length&&videos.length<slots.length){
    for(let i=slots.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [slots[i],slots[j]]=[slots[j],slots[i]];
    }
  }
  return slots;
}
