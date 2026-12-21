'use strict';
let boardList=[],watchConfig,boardLabel;
function setupDiscovery(init){
  boardLabel=init.boardLabel;
  $('showBoard').lastChild.textContent=boardLabel;
  boardList=init.boards;watchConfig=init.watch;chartView.update(init);
}
$('showBoard').onclick=()=>chartView.open();
function openMix(){mixView.open();}
$('showMix').onclick=openMix;
let openingPage;
// Bulk opening is available exclusively on the theater toolbar.
const quickButton=btn('',()=>quickOpenPage(currentId));
quickButton.id='quickOpen';
quickButton.hidden=true;
$('stageLaunch').append(quickButton);
function updateQuickButton(page){
  if(page===pages.get(currentId))syncQuickOpen();
}
function syncQuickOpen(){
  const page=view==='result'?pages.get(currentId):null;
  const button=quickButton,tools=$('floatTools');
  button.hidden=tools.hidden||tools.classList.contains("compact")||!watchConfig?.quickOpen||!page;
  if(button.hidden)return;
  const busy=!!openingPage;
  const scope='首次弹出当前可见影片，再点接着向后弹出，保留已有小窗';
  button.disabled=busy||!page.visible.length;
  button.title=(busy?'正在弹出':!page.visible.length?'当前没有可选影片':'一键弹出')+' · '+scope;
  button.setAttribute('aria-label',button.title+' · '+page.title);
  if(button.getAttribute('aria-busy')!==String(busy)){
    button.setAttribute('aria-busy',String(busy));
    button.replaceChildren(icon(busy?'loading':'pip'),busy?'正在弹出':'一键弹出');
  }
}
async function quickOpenPage(id){
  const page=pages.get(id);
  const current=()=>view==='result'&&currentId===id&&pages.get(id)===page&&!page.concealed&&watchConfig?.quickOpen;
  if(!page?.visible.length||!current()||openingPage)return;
  openingPage=page;
  syncQuickOpen();
  try{
    if(page.personal&&!await ensureUnlocked())return;
    if(!current())return;
    const screen=page.flow.viewportIds();
    if(!screen.length)return toast('当前视区暂无影片');
    // A new card, even after a short scroll, starts a fresh viewport batch.
    // Keep IDs instead of numeric offsets: live results can merge or reorder.
    const prior=page.quickCursor;
    let continuing=prior&&screen.every(key=>prior.screen.has(key));
    const cursor=continuing?prior:{screen:new Set(screen),passed:new Set()};
    if(!continuing){
      const end=page.visible.findLastIndex(key=>cursor.screen.has(key));
      for(let i=0;i<=end;i++)cursor.passed.add(page.visible[i]);
    }
    const epoch=page.quickEpoch;
    const valid=()=>current()&&page.quickEpoch===epoch;
    let pending=continuing?page.visible.filter(key=>!cursor.passed.has(key)):screen;
    let offset=0,loaded=false;
    while(valid()){
      if(offset>=pending.length){
        // A quick click may consume the local list before the scroll sentinel.
        // Request at most one remote batch, through the existing site filter.
        if(continuing&&!loaded&&!page.more.hidden&&!page.more.disabled&&!page.collecting&&!page.waitFrom){
          loaded=true;
          const top=$('result').scrollTop;
          toast('正在加载后续影片…');
          if(await page.resume()===false)return;
          if(!valid()||Math.abs($('result').scrollTop-top)>2)return;
          pending=page.visible.filter(key=>!cursor.passed.has(key));
          offset=0;
          if(pending.length)continue;
        }
        return toast(page.collecting||page.waitFrom?'后续影片加载中，请稍后再点':
          !page.more.hidden?'本批暂无新影片，再点可继续加载':'已到当前列表末尾');
      }
      const itemIds=pending.slice(offset,offset+screen.length);
      offset+=itemIds.length;
      const result=await api.quickOpen({id,itemIds});
      if(!result||result.cancelled||!valid())return;
      const {opened,already,declined,lookups}=result;
      if(opened||(!continuing&&already))theater.openQuick();
      // A declined warning must leave the unconfirmed portion available on retry.
      if(!declined){
        for(const key of itemIds)cursor.passed.add(key);
        page.quickCursor=cursor;
      }
      if(opened)return toast((continuing?'已追加 ':'已弹出 ')+opened+' 部'+(declined?' · 已停止继续弹出':''));
      if(declined)return;
      if(already&&!lookups){
        if(!continuing){
          continuing=true;
          pending=page.visible.filter(key=>!cursor.passed.has(key));
          offset=0;
        }
        continue;
      }
      const more=page.visible.some(key=>!cursor.passed.has(key))||!page.more.hidden;
      return toast((lookups?'未匹配到可直接播放的片源':'当前范围暂无可直接播放的片源')+(more?'，再点可继续下一批':''));
    }
  }catch(e){if(current())toast(e);}
  finally{openingPage=null;syncQuickOpen();}
}
function decorateFeed(page,head,id){
  if(page.opts.recent){
    page.shuffle=btn('随机连播',()=>api.shuffle(id),'outline','mix');
    page.shuffle.disabled=true;page.retry.before(page.shuffle);
  }
}
function feedStatus(p,data){
  const direct=i=>(i.streams||[]).some(s=>s.type!=='page');
  const online=data.items.filter(direct).length;
  if(p.opts.board){
    if(data.error)return;
    const name=data.stopped?'已停止':!data.final?'正在读取'+boardLabel+'…':
      '按'+boardLabel+'顺序显示前 '+data.items.length+' 部 · '+dateLabel(data.fetchedAt)+' 获取';
    p.status.replaceChildren(node('strong','',name));
    if(data.boardURL)p.status.append(btn('查看榜单原页 ↗',()=>openUrl(data.boardURL)));
    return;
  }
  if(online)p.status.append(node('span','','在线片源 '+online+' 部'));
  const pages=data.items.filter(i=>!direct(i)&&!i.magnets.length&&i.streams?.some(s=>s.type==='page')).length;
  if(pages)p.status.append(node('span','','站点播放器 '+pages+' 部'));
  if(p.opts.recent){
    const n=data.items.filter(i=>i.done&&(direct(i)||i.magnets.length)).length;
    p.shuffle.disabled=!n;
    if(data.final&&!n&&!data.error)p.status.prepend(node('span','error','未找到可连播的片源，试试扩大范围或清空类型。'));
    else p.status.prepend(node('span','','可连播 '+n+' 部 · '+(p.opts.genre||'全部类型')));
  }
}
function openStream(item,s,id){
  if(s.type==='page')return openSitePlayer({id,itemId:item.id,uri:s.url,title:item.title});
  const options=(item.streams||[]).filter(source=>source.type!=='page').map(v=>({uri:v.url,name:v.name||item.title,online:{id,itemId:item.id}}));
  openPlayer(s.url,[...options,...item.magnets.map(m=>({...m,jobId:id}))]);
}
