'use strict';
const { setTimeout: sleep } = require('node:timers/promises');
const os=require('node:os');
const { inspectPage,findChannel,findSearchEntry,advertisedSearch,submitSearch,advanceOfficialPage,revealPlayer,actionPagination } = require('./crawler.cjs');
const {platformConfig,pageContext,officialSite,withinSite,searchPage}=require('./platforms.cjs');
const diagnostics=require('../../shared/report.js');
const siteRules=require('../../shared/site-rules.js');
const { web,requestUrl,streamList,collect,merge,magnetId,prioritize,matches,pageKey } = require('../library/library.cjs');

const {episodeOf}=require('../playback/watch.cjs');
const oneShotPageLimit=60;
// Two result tabs can run at once. Share the heavy renderer budget across them.
let busy=0,largeBatches=0,nextSample=0,pressureUntil=0,coolingUntil=0;
const waiters=[];
// A cursor never leaves the main process. Keep only deduplication keys of
// settled rows. Closing or replacing a search releases its index with it.
const identityIndexes=new WeakMap();
const MiB=1024*1024;
function constrained(){
  // Working set includes other pages and playback. Back off without evicting
  // a live player or touching the user's cache. Sample more frequently in a mass search.
  if(os.freemem()<Math.max(1536*MiB,Math.min(3072*MiB,os.totalmem()/10)))return true;
  if(!process.versions.electron||process.type!=='browser')return false;
  const now=Date.now();
  if(now>=nextSample){
    nextSample=now+(largeBatches?500:1000);
    let used=0,privateKB=0;
    for(const p of require('electron').app.getAppMetrics()){
      used+=p.memory?.workingSetSize||0;
      privateKB+=p.memory?.privateBytes||0;
    }
    // Reduce new admissions first. Keep the existing continuation budget
    // and let an in-flight page finish even if a heavy page briefly mounts.
    if(largeBatches&&(privateKB>=640*1024||used>=1536*1024))coolingUntil=now+2500;
    if(used>=2048*1024||process.memoryUsage().heapUsed>=384*MiB)pressureUntil=now+6000;
  }
  return now<pressureUntil;
}
function pump(){
  const cap=constrained()||(largeBatches&&Date.now()<coolingUntil)?1:largeBatches?2:3;
  while(busy<cap&&waiters.length){
    const next=waiters.shift();
    busy++;
    next();
  }
}
async function withPageSlot(signal,read){
  if(signal.aborted)return;
  const acquired=await new Promise(resolve=>{
    function start(){signal.removeEventListener('abort',cancel);resolve(true);}
    function cancel(){const i=waiters.indexOf(start);if(i>=0)waiters.splice(i,1);resolve(false);}
    signal.addEventListener('abort',cancel,{once:true});
    waiters.push(start);
    pump();
  });
  if(!acquired)return;
  try{if(!signal.aborted)await read();}
  finally{busy--;pump();}
}
const hasResource=item=>item.torrents?.length||item.contentTypes?.some(v=>v==='小说'||v==='漫画')||item.streams?.length||item.shares?.length||item.magnets?.some(m=>magnetId(m.uri));
class AccessError extends Error {}
const loginMessage='请先在内置浏览器中登录该网站，再重新搜索';
const loginError=()=>Object.assign(new AccessError(loginMessage),{loginRequired:true});

// Only check visible login prompts, not ordinary login links or hidden dialogs.
function loginPage(){
  const title=[document.title,document.querySelector('h1,[role=heading]')?.textContent]
    .map(v=>String(v||'').trim().slice(0,120));
  const gate=title.some(v=>/^(?:(?:请|請|用户|用戶|会员|會員|账户|账号|帳號|请先|請先)?(?:登录|登入|登錄)|(?:please\s+)?(?:log\s*in|sign\s*in)\b|ログイン)/i.test(v));
  const loginUrl=/(?:^|\/)(?:login|signin|log-in|sign-in)(?:[./]|$)/i.test(location.pathname);
  const visible=el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
  const passwords=[...document.querySelectorAll('input[type=password]')].filter(visible);
  for(const input of passwords){
    const dialog=input.closest?.('dialog[open],[role=dialog],[aria-modal=true],.modal.show,.login-modal');
    if(!dialog||!visible(dialog)||input.autocomplete==='new-password')continue;
    const heading=dialog.querySelector('h1,h2,h3,[role=heading],.modal-title')?.textContent||dialog.innerText?.split('\n')[0]||'';
    if(/^(?:(?:请先|請先|账号|账户|用户|会员)?(?:登录|登入|登錄)|(?:please\s+)?(?:sign|log)\s*in\b)/i.test(heading.trim()))return true;
  }
  const password=passwords.length;
  if(((gate || loginUrl) && password) || (gate && loginUrl))return true;
  const text=(document.body?.innerText||'').trim().slice(0,250);
  return /^(?:请先登录|請先登[入錄]|登录后(?:查看|访问|才能)|請登入後|you must (?:sign|log) in|please (?:log|sign) in to (?:continue|view|access))/i.test(text);
}
const gone=err=>[404,410].includes(err.status)||/\bHTTP\s+(404|410)\b/i.test(err.message);

function preferPlayer(item,extra){
  // Don't let a full list of preview pictures consume the real gallery budget.
  if(extra.images?.length)item.images=[...new Set([...extra.images,...item.images])]
    .filter(u=>u&&u!==item.cover&&u!==item.thumbnails?.[item.cover]).slice(0,80);
  if(extra.streams?.length&&!item.streams.some(s=>/第\s*\d+\s*[集话話期回]|\b(?:ep|episode)\.?\s*\d+\b/i.test(s.name)))
    item.streams=streamList([...extra.streams,...item.streams]);
}

async function runSearch({sites,opts,signal,makePage,update,acceptCandidate,cursor,retrySite,resumeSite,attempts=1,retryMs=900,workers=3,pageInterval=0}) {
  if(opts.recent)opts={...opts,keyword:'',priority:'recent'};
  const taskFor=(site,p)=>({site,p:opts.recent?p:siteRules.resolve(site,p),seen:new Set(),visited:new Set(),
    url:requestUrl(site,p,opts.keyword,opts.recent),pending:[],rows:[],emptyPages:0});
  const fresh=cursor?.tasks&&!retrySite?[]:sites.filter(s=>s.enabled && (!opts.site||s.id===opts.site)&&(!retrySite||s.id===retrySite))
    .flatMap(site=>site.profiles.filter(p=>p.enabled).map(p=>taskFor(site,p)));
  const prior=cursor?.tasks||[];
  const previous=prior.find(t=>t.site.id===retrySite);
  const replacement=retrySite?fresh.filter(t=>t.site.id===retrySite):[];
  const tasks=retrySite?prior.flatMap(t=>t.site.id!==retrySite?[t]:t===previous?replacement:[]):cursor?.tasks||fresh;
  if (!tasks.length) throw Error('请先启用网站和至少一个采集方案');
  const backups=new Map();
  for(const t of replacement){
    const old=prior.find(r=>r.site.id===retrySite&&r.site.url===t.site.url&&
      !!r.site.private===!!t.site.private&&JSON.stringify(r.p)===JSON.stringify(t.p));
    if(old?.rows.length)backups.set(t,old);
  }
  const initialStatus=({site,p,url})=>({site:site.name,name:p.name,pages:0,read:0,errors:0,message:'排队中',
    siteId:site.id,origin:diagnostics.address(url||site.url),...(site.private&&{private:true}),
    ...(!opts.recent&&searchPage(url,opts.keyword)&&{searchUrl:url})});
  const previousStatus=new Map(prior.map((t,n)=>[t,cursor.statuses?.[n]]));
  const statuses=tasks.map(t=>previousStatus.get(t)||initialStatus(t));
  // A denied, non-work poster must not monopolise every *fresh* lookup.
  // Never store this in the cursor, the UI, or the website configuration.
  const posterRetries=new WeakMap();
  const catalogMisses=new WeakSet();
  const staleForms=new WeakMap();
  const concurrency=Math.max(1,Math.min(3,workers));
  // Search URLs can differ yet lead to the same detail. Only share reads
  // between equivalent parsers, and only for the lifetime of this search.
  const parsers=new Map();
  for(const task of tasks){
    const {site,p}=task;
    const key=JSON.stringify([new URL(site.url).origin,[...p.templates].sort(),p.autoRules,p.selectors,p.wait,p.include,p.exclude]);
    const peer=parsers.get(key);
    if(peer)task.cache=peer.cache??=new Map();
    else parsers.set(key,task);
  }
  let scheduled, serial=cursor?.scanned||0;
  const perSite=opts.limitScope==='site';
  const siteCount=new Set(tasks.map(t=>t.site.id)).size;
  const bounded=cursor&&siteCount>=4;
  const broad=bounded&&!retrySite&&!resumeSite;
  const groups=new Map();
  tasks.forEach((task,n)=>{
    const key=perSite?task.site:null;
    if(!groups.has(key))groups.set(key,[]);
    // A rail filter advances its own profiles only. Leave the others' pending
    // rows and continuation flags intact for when the filter is cleared.
    const eligible=retrySite?task.site.id===retrySite:!cursor?.tasks||task.resume&&(!resumeSite||task.site.id===resumeSite);
    if(eligible)groups.get(key).push(n);
  });
  // The scan budget is enforced before fetching details. Don't truncate the
  // merged feed to the size of a single site or a single continuation.
  const batch={...opts,includeRank:!!cursor,max:serial+opts.max*groups.size};
  // Ties keep the configured site order, not the order HTTP responses happened to arrive.
  const rows=()=>tasks.flatMap(t=>t.rows);
  // The page allowance survives scheduler rounds, but is renewed on continuation.
  const pageBatch=cursor?Math.min(10,Math.max(1,Math.trunc(opts.pageBatch)||3)):oneShotPageLimit;
  const deferred=new Set();
  tasks.forEach((t,n)=>{t.batchEnd=statuses[n].pages+(bounded?(t.pending.length?0:1):pageBatch);});
  // Keep batches already seen in the waterfall above new results. In
  // particular, an earlier site in the queue may resume after a later one.
  const priorOrder=new Map((cursor?.order||[]).map((id,index)=>[id,index]));
  let identities;
  if(bounded&&opts.dedupe){
    if(constrained())identityIndexes.delete(cursor);
    else{
      identities=identityIndexes.get(cursor)||new WeakMap();
      identityIndexes.set(cursor,identities);
    }
  }
  const state=(final=false)=>{
    const items=collect(!final&&backups.size?tasks.flatMap(t=>(backups.get(t)||t).rows):rows(),batch,!final,identities);
    if(priorOrder.size)items.sort((a,b)=>(priorOrder.get(a.id)??priorOrder.size)-(priorOrder.get(b.id)??priorOrder.size));
    const perProfile=statuses.map((s,n)=>{
      if(!final&&tasks[n].trying)s={...s,errors:0,warnings:[],lastError:'',message:tasks[n].trying>1?'第 '+tasks[n].trying+' 次尝试 · '+s.message:s.message};
      let online=0,magnets,torrents;
      for(const r of tasks[n].rows){
        if(r.streams?.length)online++;
        if(r.magnets?.length)for(const m of r.magnets){
          const key=magnetId(m.uri);
          if(key)(magnets??=new Set()).add(key);
        }
        if(r.torrents?.length)for(const url of r.torrents)(torrents??=new Set()).add(url);
      }
      return {...s,online,magnets:magnets?.size||0,torrents:torrents?.size||0};
    });
    return {items,statuses:perProfile,scanned:tasks.reduce((n,t)=>n+t.seen.size,0),final};
  };
  const notify=()=>{
    if(!scheduled) scheduled=setTimeout(()=>{scheduled=null;if(!signal.aborted)update(state());},
      bounded?Math.min(1800,400+serial*2):220);
  };
  async function scan(task,status,limit,listOnly=false) {
    const {site,p,seen,visited}=task;
    const origin=new URL(site.url).origin;
    const platform=officialSite(origin);
    const check=url=>withinSite(origin,url);
    // A channel index can carry a dated TV series while the site's
    // general search returns only articles. Use one existing detail slot
    // for a matching episode, provided two distinct issues agree on both
    // the programme name and the dates printed in their own work URLs.
    const bulletinProbes=new WeakSet();
    function bulletin(rows,ids){
      if(opts.similar||!opts.keyword?.trim()||opts.field&&!['all','title'].includes(opts.field))return;
      const series=new Map();
      for(const row of rows){
        if(row.accessNote||row.needsLogin||row.streams?.length||row.shares?.length||
           row.magnets?.length||row.torrents?.length||!check(row.url)||ids.has(pageKey(row.url))||
           !matches(row,{keyword:opts.keyword,field:'title'}))continue;
        const name=String(row.title||'').trim().normalize('NFKC')
          .match(/^(.{0,50}(?:电视新闻|電視新聞|视频新闻|視頻新聞|新闻联播|新聞聯播|电视周刊|TV News))\s*[（(·|:-]?\s*(20\d\d)年(\d\d?)月(\d\d?)日[）)]?$/i);
        const u=new URL(row.url);
        if(u.origin!==origin||u.search||u.hash||u.username||u.password)continue;
        // A dated video column can coexist with article-only site search.
        // Two separate, explicitly marked clips must belong to one column.
        // Only one detail can occupy the existing verification budget.
        if(!name){
          if(!row.videoProbe||!headlineVideo(row))continue;
          const stamp=u.pathname.match(/^(.*\/)(20\d{2}(?:0[1-9]|1[0-2]))\/[a-z]\2(0[1-9]|[12]\d|3[01])_\d{4,15}\.s?html?$/i);
          if(!stamp)continue;
          const key='column\n'+stamp[1],date=stamp[2]+stamp[3];
          if(!series.has(key))series.set(key,{date,row});
          const first=series.get(key);
          if(first.date!==date&&first.row.title!==row.title){
            const probe={...first.row,videoProbe:true};
            bulletinProbes.add(probe);
            return probe;
          }
          continue;
        }
        const path=u.pathname.match(/^(.*\/)(20\d\d)[/-](0[1-9]|1[0-2])[/-](0[1-9]|[12]\d|3[01])\/[\w-]*\d{4,}[\w-]*\.s?html?$/i);
        if(!path||path[2]!==name[2]||+path[3]!==+name[3]||+path[4]!==+name[4])continue;
        const group=name[1]+'\n'+path[1],date=path.slice(2).join('');
        if(!series.has(group))series.set(group,{date,row});
        const first=series.get(group);
        if(first.date!==date){
          const probe={...first.row,videoProbe:true};
          bulletinProbes.add(probe);
          return probe;
        }
      }
    }
    const looksLikeWork=row=>{
      if(!row.cover||row.needsLogin||row.accessNote||!check(row.url))return false;
      const u=new URL(row.url);
      return u.origin===origin&&!u.search&&!u.hash&&
        /\/(?:videos?|watch|play)\/(?:[\w-]+\/)*[\w-]{3,}(?:\.s?html?)?\/?$/i.test(u.pathname)&&
        !/\/(?:index|page|archive|list|search|tags?|category|channel|topics?|profiles?|users?|redirect)(?:[./_-]|$)/i.test(u.pathname);
    };
    // A public feed can mix articles with explicitly labelled videos.
    // Use the label only to choose which matching detail to inspect first.
    // The detail must still supply its own player.
    const headlineVideo=row=>{
      if(!row.cover||row.needsLogin||row.accessNote)return false;
      const title=String(row.title||'').trim().normalize('NFKC');
      const prefix=/^(?:【(?:短?[视視][频頻]|video)】|\[(?:短?[视視][频頻]|video)\]|(?:短?[视視][频頻]|video)\s*[|丨:·])\s*/i.exec(title);
      if(!prefix||!check(row.url))return false;
      const body=title.slice(prefix[0].length);
      if(body.length<3||!matches({title:body},{keyword:opts.keyword,field:'title'}))return false;
      const u=new URL(row.url);
      return !u.search&&!u.hash&&/\d{5,}/.test(u.pathname)&&
        !/\/(?:index|search|tags?|list|category|channel|topics?|redirect|users?|login|author)(?:[./_-]|$)/i.test(u.pathname);
    };
    let url=task.url;
    task.resume=false;
    const views=[];
    const config=platformConfig(platform);
    const identity=url=>{
      if(!config?.keepQuery||!config.scrollResults)return pageKey(url);
      const work=new URL(url);
      return config.workHosts.includes(work.hostname)&&new RegExp(config.work,config.workFlags).test(work.pathname)
        ?work.origin+work.pathname.replace(/\/$/,''):pageKey(url);
    };
    const cardKeys=record=>record.items.map(row=>identity(row.url)).join('\n');
    let previousCards='',renderedPage=0,attemptUrl=url,phase='站内检索',retries=0;
    // Replay only an explicitly safe list GET within the attempt budget.
    async function checkList(browser){
      const maxRetries=Math.max(1,Math.min(3,attempts)-1);
      while(true){
        try{browser.checkResponse?.();return;}
        catch(err){
          if(![502,503,504].includes(err.status))throw err;
          const plan=retries<maxRetries&&await browser.retryPlan?.();
          if(!plan){
            if(retries)err.message+='（已重试 '+retries+' 次）';
            throw err;
          }
          status.message=phase+'暂时不可用，稍后第 '+(++retries)+' 次重试';notify();
          await sleep(plan.delay,null,{signal});
          if(browser.url()!==plan.url)throw err;
          attemptUrl=plan.url;
          await browser.load(plan.url,!!platform&&!opts.recent&&searchPage(plan.url,opts.keyword));
        }
      }
    }
    const api=p.templates.find(t=>t==='archive'||t==='peertube');
    function checkResources(item){
      if(!hasResource(item)&&!item.warnings?.length)
        diagnostics.record(status,item,'资源识别',item.accessNote||'条目中未识别到可用资源',item.url);
    }
    function noteVerification(err,address){
      if(err.ageOrigin===origin)status.ageOrigin=origin;
      if(api||!(err.ageOrigin||err.status===403||/验证|需用户选择|请在原站操作|captcha|HTTP 403/i.test(err.message)))return;
      const candidate=diagnostics.address(err.pageUrl||address);
      // Persist neither search parameters nor a credential-bearing redirect.
      if(candidate&&check(candidate)&&!candidate.includes('…')&&!/\/(?:logout|signout|delete|remove)(?:[./_-]|$)/i.test(new URL(candidate).pathname))
        status.verifyUrl=status.searchUrl&&diagnostics.address(status.searchUrl)===candidate?status.searchUrl:candidate;
      else status.verifyUrl=new URL(site.url).origin+'/';
    }
    function needsLogin(expired=false){
      if(api)return;
      status.loginSiteId=site.id;
      if(expired)status.loginRequired=true;
    }
    const page=i=>views[i] ||= makePage(origin,signal,api);
    try {
      while (task.pending.length || url) {
        signal.throwIfAborted();
        if(!task.pending.length&&status.pages>=task.batchEnd){
          if(cursor){task.resume=true;deferred.add(task);}
          break;
        }
        if(seen.size>=limit){task.resume=true;break;}
        async function settleContent(tab,kind,ms){
          if(platform||ms!==1000||!tab.readySoon||p.selectors?.card||p.selectors?.link)return sleep(ms,null,{signal});
          const start=Date.now();
          await sleep(100,null,{signal});
          try{if(await tab.readySoon(kind))return;}
          catch{signal.throwIfAborted();} // Normal inspection still checks all gates.
          await sleep(Math.max(0,ms-(Date.now()-start)),null,{signal});
        }
        const read=async (tab,mode,address,parent,offset=0,channel)=>{
          if(api){
            const adapter=api==='archive'?require('./archive.cjs').readArchive:require('./peertube.cjs').readPeerTube;
            return adapter({origin,mode,url:address,keyword:opts.keyword,recent:!!opts.recent,signal,profile:p,fetchJSON:tab.fetchJSON});
          }
          tab.checkResponse?.();
          const options={...p,mode,keyword:opts.keyword,recent:!!opts.recent,parent,...(channel&&{channel})};
          const inspect=()=>tab.call(inspectPage,options,{deferCovers:mode==='list'});
          let record;
          const early=!platform&&mode!=='list'&&p.wait===1000;
          if(early){
            // Probe already rendered media before waiting the default full second.
            // Incomplete, locked or still hydrating pages keep the original wait.
            const started=Date.now();
            await sleep(140,null,{signal});
            try{
              const initial=await inspect();
              const row=initial?.items?.[0];
              if(!initial?.blocked&&!row?.accessNote&&!row?.needsLogin&&
                 (row?.magnets?.some(m=>magnetId(m.uri))||row?.streams?.some(s=>s.type==='video'||s.type==='hls')||
                  row?.streams?.some(s=>s.type==='page')&&await tab.readySoon?.('player')))record=initial;
            }catch(err){if(err instanceof AccessError&&!err.loginRequired)throw err;signal.throwIfAborted();}
            if(!record)await sleep(Math.max(0,p.wait-(Date.now()-started)),null,{signal});
          }else if(p.wait)await settleContent(tab,mode,p.wait);
          try{record??=await inspect();}
          catch(err){
            if(!err.loginRequired)throw err;
            // Client-side sites often restore a session after the first paint.
          }
          if((record?.searchClosed||record?.entryNotice||record?.transientError)&&!record.blocked&&!record.items.length)return record;
          if(record?.searchClosed&&!record.blocked)return record;
          const result=record?.items[0];
          const loginPrompt=/登录|登入/.test(record?.blocked||'')&&!/验证|限制/.test(record.blocked);
          const needsRetry=mode==='list'?!result:mode==='detail'&&
            !result?.magnets?.length&&!result?.shares?.length&&!result?.streams?.length&&!result?.related?.length&&!result?.accessNote;
          if(!record||loginPrompt||result?.needsLogin||(!record.blocked&&needsRetry)){
            await sleep(Math.max(800,p.wait),null,{signal});
            record=await inspect();
          }
          // Some live channels keep their only video invisible until its
          // source is attached. Re-inspect that document without navigating
          // again. Never treat the placeholder itself as a playable row.
          for(let poll=0;poll<10&&channel&&record.pendingPlayer&&!record.blocked&&
              !record.items.length&&tab.url()===channel;poll++){
            await sleep(500,null,{signal});
            if(tab.url()!==channel)break;
            record=await inspect();
          }
          // Some routed searches show only their header or two navigation
          // tiles first. Wait in this document once, without resubmitting.
          const queryTerm=mode==='list'&&!platform&&!opts.recent&&!p.mixShelf&&p.autoRules&&
            !Object.values(p.selectors||{}).some(Boolean)&&opts.keyword?.trim();
          const sparseQuery=queryTerm&&record.items.length<=2&&!record.items.some(r=>r.streams?.length||
            r.magnets?.length||r.shares?.length||r.searchHit||matches(r,opts));
          if(mode==='list'&&!record.pendingPlayer&&(!platform||!opts.recent||p.mixShelf)&&!record.noMatches&&!record.blocked&&
             !record.searchClosed&&(!record.items.length||sparseQuery)&&
             await tab.waitForMount?.(platform?'official':'results',queryTerm||''))record=await inspect();
          if(platform&&!opts.recent&&mode==='list'&&!record.blocked&&!record.searchClosed&&!record.noMatches&&!record.items.length&&
              !p.selectors?.card&&!p.selectors?.link&&searchPage(tab.url(),opts.keyword)&&tab.posters){
            let retry;
            if(!offset&&!seen.size&&attempts>1){
              const old=posterRetries.get(task),round=task.trying||1;
              retry={round,misses:old?.round===round-1?old.misses:[]};
              posterRetries.set(task,retry);
            }
            const rows=await tab.posters(opts.keyword,Math.min(8,limit-seen.size),offset,retry);
            status.posterReads=(status.posterReads||0)+1;
            status.posterHits=(status.posterHits||0)+rows.length;
            // A poster can mount a login dialog or finish hydrating into regular links.
            if(!rows.length&&!offset&&searchPage(tab.url(),opts.keyword))record=await inspect();
            else record.items=rows;
            if(rows.length&&rows.nextOffset>offset)record.posterOffset=rows.nextOffset;
          }
          if(!platform&&!record.blocked&&mode==='list'&&!record.next&&record.items.length&&tab.pager){
            const nav=await tab.pager();
            if(nav)Object.assign(record,nav);
          }
          // Automatic profiles can inspect a sparse detail a second time
          // without loading another URL. Respect custom rules and access gates.
          const sparse=record.items[0];
          if(mode==='detail'&&!platform&&!record.blocked&&sparse&&!sparse.accessNote&&!sparse.needsLogin&&
              !sparse.streams?.length&&!sparse.magnets?.length&&!sparse.shares?.length&&!sparse.related?.length&&
              !opts.recent&&p.autoRules===true&&!Object.values(p.selectors||{}).some(Boolean)&&!p.templates.includes('deep')){
            const extra=await tab.call(inspectPage,{...options,templates:[...p.templates,'deep']});
            if(extra.blocked||extra.items[0])record=extra;
          }
          const first=record.items[0];
          if(!platform&&!record.blocked&&mode!=='list'&&first&&!first.accessNote&&!first.needsLogin&&
              !first.related?.length&&!first.streams?.some(s=>s.type!=='page'||s.url!==tab.url())&&
              p.templates.includes('online')&&await tab.reveal?.()){
            // One in-page transition only. A redirect or fresh access prompt
            // must pass the same response and visibility checks again.
            await sleep(p.wait,null,{signal});
            const next=await inspect();
            if(next.blocked||next.items[0]?.accessNote)record=next;
            else if(next.items[0]){
              const target=next.items[0];
              if(target.streams?.length||target.related?.length){
                merge(first,target);
                first.related=target.related||[];
                preferPlayer(first,target);
              }
            }
          }
          if(/登录|登入/.test(record.blocked||'')&&!/验证|限制/.test(record.blocked))throw loginError();
          if(record.blocked) throw new AccessError(record.blocked);
          if(record.items.some(row=>row.needsLogin))needsLogin();
          return record;
        };
        function entry(index,mode,address,item){
          const parent=!api?{title:item.title,url:item.url}:undefined;
          // The two independent readings (index, then detail) must agree
          // on the same timed work before preferring an in-page iframe.
          if(parent&&mode==='detail'&&/^(?:\d{1,2}:)?\d{1,3}:[0-5]\d$/.test(item.duration||''))
            parent.duration=item.duration;
          const load=async()=>{
            const tab=page(index);
            if(!api){tab.prepareDetail?.();await tab.load(address);}
            return (await read(tab,mode,address,parent)).items[0];
          };
          if(!task.cache)return load();
          const key=JSON.stringify([mode,pageKey(address),parent?.title,parent?.duration]);
          // An indefinitely scrolling tab must not retain every resolved
          // detail, its gallery and failed promises in addition to its rows.
          let found=task.cache.get(key);
          if(found)task.cache.delete(key);
          else found=load();
          task.cache.set(key,found);
          if(task.cache.size>48)task.cache.delete(task.cache.keys().next().value);
          return found;
        }
        let completeCovers;
        if(!task.pending.length){
          if(!check(url)) throw Error('分页链接超出本站');
          if(pageInterval&&task.lastListAt){
            const left=task.lastListAt+pageInterval*1000-Date.now();
            if(left>0){
              status.message='等待下一页 · '+Math.ceil(left/1000)+' 秒';notify();
              await sleep(left,null,{signal});
            }
          }
          task.lastListAt=Date.now();
          const action=task.nextAction;
          const key=pageKey(url)+(action?'#result-page-'+action.page:'');
          if(visited.has(key)){status.message='分页重复，已停止翻页';return;}
          visited.add(key);
          status.message='正在读取第 '+(++status.pages)+' 页';notify();
          const browser=page(0);
          let catalog,data,channel,homeAddress,hasTitles=false;
          const autoSearch=!opts.recent&&!api&&!platform&&!p.search&&status.pages===1;
          phase=status.pages>1?'翻页':opts.recent?'最近更新':autoSearch?'网站首页':'站内检索';
          attemptUrl=url;
          if(!api&&(!action||!renderedPage)){
            await browser.load(url,!!platform&&!opts.recent&&(!action||action.scroll||action.posters)&&searchPage(url,opts.keyword));
            await checkList(browser);
          }
          if(autoSearch){
            await settleContent(browser,'input',Math.max(350,p.wait));
            let backup;
            const submit=async()=>{
              // Save the advertised route before a form navigation can discard
              // the current document. Never synthesize a route from the host.
              backup=await browser.searchAlternative?.(opts.keyword)||backup;
              const scoped=p.autoRules&&web(browser.url())&&p.templates.includes('online')&&!Object.values(p.selectors||{}).some(Boolean)&&
                /(?:^|\/)videos?\/?$/i.test(new URL(browser.url()).pathname);
              return browser.call(submitSearch,scoped?{keyword:opts.keyword,videoSection:true}:opts.keyword);
            };
            const recover=async()=>{
              if(!backup||!web(backup)||new URL(backup).origin!==origin||
                 visited.has(pageKey(backup))||pageKey(backup)===pageKey(browser.url()))return false;
              phase='备用搜索入口';attemptUrl=backup;
              visited.add(pageKey(backup));
              await browser.load(backup);
              await checkList(browser);
              data=await read(browser,'list',backup);
              return true;
            };
            const readHome=async()=>{
              homeAddress=browser.url();
              const home=await browser.call(inspectPage,{...p,mode:'list',keyword:opts.keyword},{deferCovers:true});
              if(home.blocked)throw new AccessError(home.blocked);
              if(home.entryNotice)throw Error('原站为地址发布页，请检查网站配置中的入口');
              hasTitles=home.items.length>=2;
              const matching=home.items.filter(row=>matches(row,{keyword:opts.keyword,field:'title'}) ||
                (!opts.field||opts.field==='all'||opts.field==='genre')&&row.tags?.some(tag=>
                  tag===opts.keyword.trim()||p.autoRules&&opts.keyword.trim().length>=2&&
                  tag.toLowerCase().split(/[\s&,·/]+/u).includes(opts.keyword.trim().toLowerCase())));
              // Don't launch a second, image-enabled page to render posters
              // that will be discarded before submitting the actual search.
              if(matching.length)await home.completeCovers?.(matching);
              return matching;
            };
            if(p.templates.includes('catalog')){
              catalog=await readHome();
              if(!hasTitles&&!catalog.length&&p.autoRules&&p.templates.includes('online')&&
                 !Object.values(p.selectors||{}).some(Boolean)&&await browser.waitForMount?.('catalog')&&
                 browser.url()===homeAddress)catalog=await readHome();
              if(p.autoRules && !Object.values(p.selectors||{}).some(Boolean) &&
                 (!opts.field || ['all','genre'].includes(opts.field))){
                const entry=await browser.call(findChannel,opts.keyword);
                if(typeof entry==='string' && web(entry) && new URL(entry).origin===origin)channel=entry;
              }
            }
            phase='搜索入口';
            attemptUrl=browser.url();
            let submitted=await submit();
            // Permit one library landing page followed by an explicit search
            // link. Never chain portal links or submit the same form twice.
            for(let hop=0;!submitted&&hop<2;hop++){
              const entry=await browser.call(findSearchEntry,{searchOnly:hop>0});
              if(entry?.entryNotice)throw Error('原站为地址发布页，请检查网站配置中的入口');
              if(typeof entry!=='string'||!web(entry)||new URL(entry).origin!==origin||
                 visited.has(pageKey(entry))||entry===browser.url())break;
              visited.add(pageKey(entry));
              attemptUrl=entry;
              await browser.load(entry);
              await checkList(browser);
              await settleContent(browser,'input',Math.max(350,p.wait));
              attemptUrl=browser.url();
              submitted=await submit();
            }
            // Hydration can mount a search input or verification dialog late.
            if(!submitted&&!catalog?.length){
              await sleep(600,null,{signal});
              const late=await browser.waitForMount?.('input');
              submitted=await submit();
              // An SPA may insert the titles after the initial shell. Reuse
              // only that same document and never submit a third time.
              if(late && !submitted && catalog && !catalog.length && browser.url()===homeAddress &&
                 p.autoRules&&!Object.values(p.selectors||{}).some(Boolean))catalog=await readHome();
            }
            if(submitted){
              phase='搜索结果页';
              await browser.settled(true);
              attemptUrl=browser.url();
              try{await checkList(browser);}
              catch(err){
                // Some servers use 404 for a successful query with zero hits.
                // Never replay the form or turn an explicit miss into a broken URL.
                if(err.status===404&&await browser.emptySearchResult?.()){
                  status.emptyQuery404=true;
                  data={items:[],next:''};
                }else if(!gone(err)||!backup||!await browser.safeMissingPage?.()||!await recover())throw err;
              }
              if(!data){
                data=await read(browser,'list',attemptUrl);
                if(!data.searchClosed&&!data.entryNotice&&!data.transientError&&!data.items.length&&!data.next)await recover();
              }
            }
            else if(!await recover()){
              if(catalog)data={items:[],next:''};
              else throw Error('找不到搜索框，请设置搜索地址');
            }
          }
          if(action?.posters){
            // More posters in the already verified result grid. The offset
            // identifies the next visible work, not a fabricated link.
            data=await read(browser,'list',url,null,action.offset);
          }else if(action?.scroll){
            // An infinite feed often replaces older cards (virtualization).
            // Replay the public list after a released batch, never a token or
            // a private API cursor. Revalidate every result after scrolling.
            if(!renderedPage){
              const restored=await read(browser,'list',url);
              previousCards=cardKeys(restored);renderedPage=1;
            }
            while(renderedPage<action.page){
              signal.throwIfAborted();
              if(!searchPage(browser.url(),opts.keyword)||!await browser.scrollResults(previousCards.split('\n').slice(-32))){
                data={items:[],next:''};break;
              }
              data=await read(browser,'list',url);
              const before=new Set(previousCards.split('\n'));
              const changed=()=>data.items.some(row=>!before.has(identity(row.url)));
              for(let poll=0;poll<3&&!changed();poll++){
                await sleep(420,null,{signal});
                data=await browser.call(inspectPage,{...p,mode:'list',keyword:opts.keyword,recent:false});
                if(data.blocked){
                  if(/登录|登入/.test(data.blocked)&&!/验证|限制/.test(data.blocked))throw loginError();
                  throw new AccessError(data.blocked);
                }
              }
              if(!changed()){data={items:[],next:''};break;}
              previousCards=cardKeys(data);
              renderedPage++;
            }
          }else if(action){
            // Some search pages change a visible result list in place. Only replay
            // pagination if a manual continuation released the original tab.
            if(!renderedPage){
              const restored=await read(browser,'list',url);
              renderedPage=restored.currentPage;
              previousCards=cardKeys(restored);
            }
            if(!renderedPage||renderedPage>action.page)throw Error('无法恢复原站分页');
            while(renderedPage<action.page){
              signal.throwIfAborted();
              const target=renderedPage+1;
              if(!(action.generic?await browser.pager(target):await browser.call(advanceOfficialPage,{page:target})))throw Error('原站下一页按钮不可用');
              data=await read(browser,'list',url);
              // Some pagers update the selected number before their cards.
              const unchanged=()=>action.numeric&&(!data.items.length||cardKeys(data)===previousCards);
              for(let poll=0;poll<2&&(data.currentPage!==target||unchanged());poll++){
                await sleep(650,null,{signal});
                data=await read(browser,'list',url);
              }
              if(data.currentPage!==target||unchanged())throw Error('原站分页未切换，已保留之前的结果');
              previousCards=cardKeys(data);
              renderedPage=target;
            }
          }
          data??=await read(browser,'list',url);
          if(data.transientError&&!data.items.length&&!data.noMatches&&!data.searchClosed){
            // A successful HTTP response may contain only a failed JS widget.
            // Repeat only a confirmed same-origin GET on the very first page,
            // never an interactive submission, verification or pagination.
            status.transient=true;
            if(!retries&&!autoSearch&&!api&&!action&&!opts.recent&&status.pages===1&&
                (p.search||platform)&&browser.canRepeatSearch?.(url)){
              status.message='搜索结果暂时加载失败，正在重试';notify();
              await sleep(retryMs,null,{signal});
              if(browser.canRepeatSearch(url)){
                retries++;
                await browser.load(url,!!platform&&searchPage(url,opts.keyword));
                browser.checkResponse?.();
                data=await read(browser,'list',url);
              }
            }
            if(data.transientError&&!data.items.length){
              status.searchFailed=true;
              throw Error('原站搜索结果加载失败，请稍后重试');
            }
          }
          if(data.noMatches)status.noMatches=true;
          if(data.entryNotice)throw Error('原站为地址发布页，请检查网站配置中的入口');
          if(data.searchClosed){
            status.searchClosed=true;
            if(!autoSearch)throw Error('原站已关闭站内搜索');
            if(!catalog){
              phase='首页标题匹配';
              attemptUrl=site.url;
              await browser.load(site.url);
              await checkList(browser);
              if(p.wait)await sleep(p.wait,null,{signal});
              const home=await browser.call(inspectPage,{...p,mode:'list',keyword:opts.keyword});
              if(home.blocked)throw new AccessError(home.blocked);
              catalog=home.items.filter(row=>matches(row,{keyword:opts.keyword,field:'title'}));
            }
            if(!catalog.length)throw Error('原站已关闭搜索，首页未匹配到相关标题');
            data={items:catalog,next:''};
            task.fallback=true;
          }
          // A navigation rail can mount after the search box on a busy SPA.
          // Inspect the original document again only when it is still visible.
          if(!channel&&autoSearch&&catalog&&p.autoRules&&!data.items.length&&!data.next&&
             !status.emptyQuery404&&!data.noMatches&&!data.searchClosed&&browser.url()===site.url&&
             (!opts.field||['all','genre'].includes(opts.field))&&!Object.values(p.selectors||{}).some(Boolean)){
            const late=await browser.call(findChannel,opts.keyword);
            if(typeof late==='string'&&web(late)&&new URL(late).origin===origin)channel=late;
          }
          // A public catalogue may list numbered collections, without a
          // usable search form. Follow at most one clearly repeated group.
          if(!channel&&autoSearch&&p.autoRules&&catalog?.length>=2&&!data.items.length&&!data.next&&
             !status.emptyQuery404&&!data.noMatches&&!data.searchClosed&&!task.supplement&&
             (!opts.field||opts.field==='all')&&!Object.values(p.selectors||{}).some(Boolean)&&
             !catalog.some(row=>row.streams?.length||row.accessNote||row.needsLogin)){
            const collections=new Map();
            for(const row of catalog){
              if(!web(row.url)||!matches(row,{field:'title',keyword:opts.keyword}))continue;
              const u=new URL(row.url);
              if(u.origin!==origin||u.hash||u.username||u.password||
                 !/^\?(?:c|cat|collection|series|channel|playlist)=\d{1,12}$/i.test(u.search)||
                 /(?:^|[/_.-])(?:log(?:in|out)|redirect|jump|download|go|delete|subscribe|auth|admin|account|cart|action)(?:[/_.-]|$)/i.test(u.pathname))continue;
              const group=u.pathname+'?'+u.search.split('=')[0];
              const first=collections.get(group);
              if(first&&first!==u.href){channel=first;break;}
              collections.set(group,u.href);
            }
          }
          if(channel && !status.emptyQuery404 && !data.noMatches && !data.searchClosed && !data.next &&
             !data.items.length && !visited.has(pageKey(channel)) && !catalog.some(row=>row.streams?.length)){
            phase='本站频道';attemptUrl=channel;
            visited.add(pageKey(channel));
            await browser.load(channel);
            await checkList(browser);
            // Directory URLs are often canonicalised with one trailing
            // slash. Nothing else, including the collection ID, may change.
            const landed=browser.url();
            const directory=value=>value.split('?')[0].replace(/\/$/,'');
            if(landed===channel||web(landed)&&new URL(landed).origin===origin&&
               !new URL(landed).hash&&!new URL(channel).hash&&new URL(landed).search===new URL(channel).search&&directory(landed)===directory(channel)){
              const section=await read(browser,'list',landed,null,0,landed);
              if(section.items.length){
                data=section;
                task.channel=true;
                task.fallback=true;
              }
            }
          }
          // Keep independent, matching clips as separate results. Never
          // attach a clip to a different work or substitute it for a film.
          if(catalog?.length && p.autoRules && data.items.length && !data.items.some(r=>r.streams?.length) &&
             !status.emptyQuery404 && !data.noMatches && !data.searchClosed && !task.channel){
            const ids=new Set(data.items.map(row=>pageKey(row.url)));
            const supplement=!platform&&!p.search&&!Object.values(p.selectors||{}).some(Boolean)&&
              (!opts.priority||opts.priority==='auto')&&!data.items.some(looksLikeWork);
            const clips=catalog.filter(row=>matches(row,{keyword:opts.keyword,field:'title'})&&!ids.has(pageKey(row.url))&&
              (row.streams?.some(s=>s.type==='page'&&s.url===row.url)||supplement&&looksLikeWork(row)));
            if(supplement&&!clips.length&&p.templates.includes('online')){
              const fallback=bulletin(catalog,ids);
              if(fallback)clips.push(fallback);
            }
            if(clips.length){
              // The page reader can reuse its list across a retry. Keep the
              // temporary verification candidates local to this pass.
              data={...data,items:data.items.concat(clips)};
              task.fallback=true;
              task.supplement=true;
            }
          }
          const scroll=!!(config?.scrollResults&&data.scrollable&&!data.next&&!data.nextAction&&!opts.recent&&
            !p.selectors?.card&&!p.selectors?.link&&browser.scrollResults&&searchPage(browser.url(),opts.keyword));
          renderedPage=scroll||data.posterOffset?status.pages:data.currentPage||0;
          if(renderedPage)previousCards=cardKeys(data);
          if(Number.isSafeInteger(data.totalPages)&&data.totalPages>0)status.totalPages=data.totalPages;
          if(platform&&!api&&!opts.recent&&searchPage(url,opts.keyword)&&!searchPage(browser.url(),opts.keyword))
            throw new AccessError('未进入搜索结果页，请在内置浏览器中检查登录或验证提示');
          const emptyAutoList=!data.items.length&&broad&&siteCount>=12&&autoSearch&&p.autoRules&&catalog&&!catalog.length&&!data.next&&
            !channel&&!data.noMatches&&!status.transient&&!status.errors&&!data.searchClosed&&
            !status.loginSiteId&&!status.verifyUrl&&!status.warnings?.length&&
            !Object.values(p.selectors||{}).some(Boolean);
          if(data.unchanged&&!catalog?.length){
            // The original document and its visible link signature survived
            // two fresh submissions. Preserve the warning and manual retry.
            const form=browser.url();
            if(emptyAutoList&&form&&web(form)&&new URL(form).origin===origin){
              if(task.trying===1)staleForms.set(task,form);
              else if(task.trying===2&&staleForms.get(task)===form)status.settledEmpty=true;
            }
            throw Error('提交后搜索结果未更新，请检查搜索框或设置搜索地址');
          }
          if(catalog?.length && !data.items.length){
            task.fallback=true;
            data.items=catalog;
            data.next='';
          }
          if(!data.items.length&&!(api&&data.next)){
            // No new address, no service error and a settled, populated
            // catalogue: reloading that auto-detected homepage three times
            // only stalls the tail of a large search. Manual retry stays live.
            if(emptyAutoList){
              // A hydrated app may never become static. If it has twice
              // returned a real list without a match, don't submit a third
              // identical query. Empty shells and errors keep their retries.
              const repeated=hasTitles&&task.trying===2&&catalogMisses.has(task);
              if(repeated||await browser.readySoon?.('settled'))status.settledEmpty=true;
              else if(hasTitles&&task.trying===1)catalogMisses.add(task);
            }
            // A probe at the end of an infinite rail is not an extra page.
            if(action?.scroll||action?.posters)status.pages--;
            break;
          }
          task.listUrl=api?url:browser.url();
          task.officialResults=!!platform && !opts.recent && searchPage(task.listUrl,opts.keyword);
          visited.add(pageKey(task.listUrl));
          status.candidates=(status.candidates||0)+data.items.length;
          task.pending=data.items.slice();
          completeCovers=data.completeCovers;
          prioritize(task.pending,opts);
          // Resolve known matching players before similar catalogue-only
          // entries within a limited detail budget. Final sort is unchanged.
          if(p.autoRules && !platform && !opts.recent && !p.search && (!opts.priority||opts.priority==='auto')){
            const priority=new Map();
            const markedFeed=task.fallback&&!task.supplement&&!opts.similar&&
              (!opts.field||opts.field==='all'||opts.field==='title')&&opts.keyword?.trim()&&
              !Object.values(p.selectors||{}).some(Boolean);
            for(const row of task.pending){
              if(row.streams?.length&&matches(row,opts))priority.set(row,3);
              else if((row.videoProbe&&row.duration||task.supplement&&looksLikeWork(row))&&matches(row,opts))priority.set(row,2);
              else if(bulletinProbes.has(row)||markedFeed&&row.videoProbe&&matches(row,opts))priority.set(row,2);
              else if(markedFeed&&headlineVideo(row))priority.set(row,1);
            }
            if(priority.size)task.pending.sort((a,b)=>(priority.get(b)||0)-(priority.get(a)||0));
          }
          task.nextAction=data.posterOffset?{page:renderedPage+1,posters:true,offset:data.posterOffset}:
            scroll?{page:renderedPage+1,scroll:true}:
            !platform&&data.nextAction?.generic&&data.nextAction.page===renderedPage+1?data.nextAction:
            platformConfig(platform)?.numericPager&&renderedPage>0&&data.nextAction?.numeric&&data.nextAction.page===renderedPage+1?data.nextAction:
            platformConfig(platform)?.actionPager&&renderedPage>0&&data.nextAction?.page===renderedPage+1&&
            renderedPage<data.totalPages?{page:renderedPage+1}:null;
          task.url=url=task.nextAction?task.listUrl:data.next;
        }
        // Persist plain rows, never a live tab, while other sites get their
        // first chance. Direct lists need no second renderer or detail pass.
        if(bounded&&(views[0]||listOnly)&&task.pending.some(r=>api!=='archive'&&(r.url!==task.listUrl||r.related?.length)&&
          !(platform&&r.official===platform&&r.streams?.some(s=>s.type==='page'&&s.url===r.url)))){
          if(completeCovers)await completeCovers();
          if(listOnly){
            task.resume=true;
            status.message='已读取列表，等待补全详情';
            return;
          }
          completeCovers=null;
          await views[0].close();
          delete views[0];
        }
        const work=[],before=seen.size;
        const previewRows=completeCovers?new Map():null;
        while(task.pending.length && seen.size<limit) {
          const raw=task.pending.shift();
          if(!check(raw.url)) continue;
          raw.streams=streamList(raw.streams);
          const official=!!platform&&raw.official===platform&&raw.streams.some(s=>s.type==='page'&&s.url===raw.url);
          const direct=official||api==='archive'||raw.url===task.listUrl;
          const key=direct&&raw.magnets.length?magnetId(raw.magnets[0].uri)||raw.magnets[0].uri:
            direct&&raw.shares?.length?raw.shares[0].url:
            direct&&raw.torrents?.length?raw.torrents[0]:
            direct&&raw.streams.length?'stream:'+(official?identity(raw.url):pageKey(raw.streams[0].url)):pageKey(raw.url);
          if(seen.has(key)) continue;
          if(acceptCandidate&&!acceptCandidate(raw,direct))continue;
          seen.add(key);
          const probe=raw.videoProbe===true;
          delete raw.videoProbe;
          const readRelated=direct&&!official&&!api&&raw.related?.some(check);
          const item={...raw,sourcePage:status.pages,id:'r'+(++serial),sources:[{siteId:site.id,name:site.name,url:raw.url,...(site.private&&{private:true})}],done:direct&&!readRelated,
            ...(direct&&!api&&{directRow:true}),...(official&&task.officialResults&&{searchHit:true})};
          // Deferred text-only hits must not briefly expose a news article
          // as a video, even when the user cancels mid-search.
          if(!probe)task.rows.push(item);
          if(!raw.cover)previewRows?.set(raw,item);
          if(!item.done)work.push({item,direct,probe});
          else {checkResources(item);status.read++;}
        }
        // Some sites manufacture a new cursor for the same last page.
        if(seen.size>before)task.emptyPages=0;
        else if(++task.emptyPages>=2){status.message='连续两页无新增，已停止翻页';return;}
        status.message=work.length?'正在补全详情':'正在整理搜索结果';notify();
        let i=0;
        let blocked='';
        async function details(index) {
          while(i<work.length && !blocked) {
            signal.throwIfAborted();
            const {item,direct,probe}=work[i++];
            let failedUrl=item.url,stage='详情页';
            try {
              const related=new Map();
              function follow(row,depth){
                if(depth>2||row.accessNote)return;
                for(const link of row.related||[]){
                  if(!check(link))continue;
                  const key=pageKey(link);
                  if(key===pageKey(item.url)||visited.has(key)||seen.has(key)||related.has(key))continue;
                  related.set(key,{link,depth});
                }
              }
              follow(item,1);
              if(!direct){
                const d=await entry(index,'detail',item.url,item);
                if(!d)throw Error('未识别到详情内容');
                if(d.cover&&d.cover!==item.cover){
                  if(item.cover)item.alternateCovers=[item.cover,...(item.alternateCovers||[])];
                  item.cover=d.cover;
                }
                if(d.title && !d.accessNote&&d.title.length>item.title.length&&!p.templates.includes('online'))item.title=d.title;
                if(d.accessNote&&typeof d.needsLogin==='boolean'){
                  item.magnets=[];item.shares=[];item.streams=[];item.related=[];
                  if(d.needsLogin)needsLogin();
                }
                merge(item,d);
                preferPlayer(item,d);
                // A timed probe with a confirmed player *on its own page*
                // is complete. A site's Resources menu is not an alternate
                // episode and must not supersede this verified address.
                const onPage=probe&&item.duration&&d.streams?.length===1&&
                  d.streams[0].type==='page'&&d.streams[0].url===item.url;
                if(onPage)related.clear();
                else follow(d,1);
              }
              if(!api && !item.accessNote && related.size){
                notify();
                // Breadth first. A matched resources list may point at its
                // player, but never crawl open-ended chains or other films.
                let remaining=3;
                for(const [key,{link,depth}] of related){
                  signal.throwIfAborted();
                  if(visited.has(key))continue;
                  if(!remaining--)break;
                  visited.add(key);
                  try{
                    failedUrl=link;stage='关联资源页';
                    const extra=await entry(index,'related',link,item);
                    if(!extra)continue;
                    if(extra.accessNote){
                      // A sole, confirmed player can publish its restriction one
                      // page later. Never let a gallery or unrelated link suppress
                      // another source, or advertise a restricted preview.
                      if(typeof extra.needsLogin==='boolean'&&item.streams.length===1&&
                         item.streams[0].type==='page'&&pageKey(item.streams[0].url)===key&&
                         !item.magnets.length&&!item.shares?.length&&!item.torrents?.length){
                        item.streams=[];item.accessNote=extra.accessNote;item.needsLogin=extra.needsLogin;
                        if(extra.needsLogin)needsLogin();
                        break;
                      }
                      continue;
                    }
                    // A file discovered inside a numbered player can be called
                    // just "HLS". Match the actual page we inspected, never the
                    // first episode in the list or an unrelated detail page.
                    const parent=item.streams.find(s=>s.type==='page'&&pageKey(s.url)===key);
                    const episode=parent&&episodeOf(parent);
                    if(episode!=null&&extra.streams?.length){
                      extra.streams=extra.streams.map(s=>s.type==='page'||episodeOf(s)!=null?s:
                        {...s,name:'第 '+episode+' 集 · '+(s.name||s.type)});
                    }
                    merge(item,{cover:extra.cover,images:[extra.cover,...(extra.images||[])].filter(Boolean),
                      thumbnails:extra.thumbnails,shares:extra.shares,magnets:extra.magnets,streams:extra.streams,
                      torrents:extra.torrents,contentTypes:extra.contentTypes});
                    preferPlayer(item,extra);
                    follow(extra,depth+1);
                  }catch(err){
                    if(signal.aborted||err instanceof AccessError)throw err;
                    diagnostics.record(status,item,stage,err,link);
                    status.errors++;status.lastError='关联资源页 · '+err.message;
                  }
                }
              }
            } catch(err) {
              if(signal.aborted) throw err;
              noteVerification(err,failedUrl);
              diagnostics.record(status,item,stage,err,err.pageUrl||failedUrl);
              status.errors++;status.lastError=err.message;
              if(err.loginRequired){
                needsLogin();
                if(!direct){item.magnets=[];item.shares=[];item.streams=[];item.related=[];}
              }
              if(!hasResource(item)){
                if(!probe&&gone(err)&&!item.searchHit)task.rows.splice(task.rows.indexOf(item),1);
                else item.accessNote=err.loginRequired?'请在原站登录后重新搜索':'详情读取失败，请稍后重试';
              }
              if(err instanceof AccessError||[401,403,429].includes(err.status))blocked=err.message;
            }
            checkResources(item);item.done=true;status.read++;notify();
          }
        }
        const parallel=bounded?1:tasks.length===1||retrySite?3:2;
        // Start only the accepted page's preview. Keep the original rows alive
        // until both jobs finish, including rows deferred to the next batch.
        const reads=Array.from({length:Math.min(concurrency,parallel,work.length)},(_,n)=>details(n+1));
        if(completeCovers)reads.push(completeCovers().then(()=>{
          signal.throwIfAborted();
          let changed=false;
          for(const [raw,item] of previewRows){
            if(!raw.cover||item.cover===raw.cover)continue;
            if(!item.cover)item.cover=raw.cover;
            else item.alternateCovers=[...new Set([raw.cover,...(item.alternateCovers||[])])].slice(0,4);
            changed=true;
          }
          if(changed)notify();
        }));
        await Promise.all(reads);
        for(const {item,probe} of work)if(probe&&item.done&&item.streams.length&&!item.accessNote)task.rows.push(item);
        if(blocked){status.message=blocked;return;}
      }
      status.message=task.resume?'已读本批':(!cursor&&url&&status.pages>=oneShotPageLimit?'已到 '+oneShotPageLimit+' 页':seen.size?'已完成':status.searchUrl?'未读取到公开作品，请检查原站搜索页':'未找到条目');
      if(status.emptyQuery404&&!seen.size)status.message='原站未找到匹配结果，请换用片名或编号重试';
      if(task.fallback){
        status.catalogUsed=true;
        status.message+=task.channel?' · 已按本站同名频道补搜':task.supplement?' · 已补充首页同名视频':status.searchClosed?' · 站内搜索已关闭，仅按首页标题匹配':' · 站内无结果，已按首页片名补搜';
      }
    } catch(err) {
      if(signal.aborted)status.message='已停止';
      else {
        if(err.loginRequired||err.status===401)needsLogin(status.pages===1&&!status.read);
        else if(/登录|登入/.test(err.message))needsLogin();
        noteVerification(err,attemptUrl);
        const reason=status.pages>1?'分页地址已失效':opts.recent?'最近更新入口未找到，请检查采集方案中的最近更新地址':
          phase==='搜索结果页'||phase==='备用搜索入口'?'搜索结果页未找到，可换用片名或编号重试':'搜索入口未找到，请检查采集方案中的搜索地址';
        status.message=gone(err)?reason+'（'+err.message+'）':err.message;
        diagnostics.record(status,null,phase,err,err.pageUrl||attemptUrl||task.listUrl||site.url);
        status.errors++;status.lastError=status.message;
      }
    } finally {
      await Promise.all(views.map(v=>v.close()));notify();
    }
  }
  async function scanWithRecovery(task,n,limit,firstPass=false,start=1){
    // Retry only a fresh, empty acquisition. Keep the same allowance and
    // discard per-attempt caches so old failures cannot masquerade as new reads.
    const count=start===1&&(task.seen.size||statuses[n].pages)?1:Math.min(3,attempts);
    const initial=initialStatus(task);
    let best;
    try{
      for(let round=start;round<=count;round++){
        if(round>1){
          statuses[n]={...initial,attempt:round,message:'稍后重试'};
          task.trying=round;
          notify();
          try{await sleep(retryMs*(round-1),null,{signal});}catch(err){if(signal.aborted)break;throw err;}
          const end=task.batchEnd;
          deferred.delete(task);
          for(const key of Object.keys(task))if(!['site','p','turns'].includes(key))delete task[key];
          Object.assign(task,taskFor(task.site,task.p),{batchEnd:end});
        }
        task.trying=round;
        await scan(task,statuses[n],limit,firstPass);
        if(firstPass&&task.resume&&task.pending.length&&task.seen.size<limit){
          // A slow player / related-page chain on site A must not consume
          // every detail slot before the other sites get their first turn.
          const firstLimit=Math.min(limit,task.seen.size+1);
          detailsQueue.push(async()=>{
            await scanWithRecovery(task,n,firstLimit);
            if(!signal.aborted&&task.resume&&task.pending.length&&task.seen.size<limit)
              remainingQueue.push(()=>scanWithRecovery(task,n,limit));
          });
          return;
        }
        const s=statuses[n];
        if(round>1)s.attempt=round;
        if(signal.aborted||task.rows.some(hasResource))return;
        if(!best||task.rows.length>=best.task.rows.length)best={task:{...task},s};
        // Access restrictions, unsafe form replay and explicit server retry
        // policies must not be treated as transient empty search results.
        if(s.settledEmpty||s.noMatches||s.emptyQuery404||s.searchClosed||s.searchFailed||s.verifyUrl||s.loginSiteId||s.warnings?.some(w=>/^WARN-(?:HTTP-4|HTTP-50[234]|LOGIN|VERIFY|RATE|CONFIG|DIRECTORY)/.test(w.code))||
           task.rows.some(i=>i.accessNote&&/登录|验证|付费|会员|权限/.test(i.accessNote))||
           tasks.some(t=>t!==task&&t.site===task.site&&t.rows.some(hasResource)))break;
        if(firstPass&&round<count&&!task.seen.size){
          retryQueue.push(()=>scanWithRecovery(task,n,limit,false,2));
          return;
        }
      }
      if(best&&task.rows.length<best.task.rows.length){
        const last=statuses[n];Object.assign(task,best.task);
        statuses[n]={...best.s,attempt:last.attempt,ageOrigin:last.ageOrigin,verifyUrl:last.verifyUrl||best.s.verifyUrl,
          warnings:last.warnings||best.s.warnings,lastError:last.lastError||best.s.lastError};
      }
    }finally{delete task.trying;}
  }
  const detailsQueue=[],remainingQueue=[],retryQueue=[];
  async function fairBatch(){
    // Keep presentation order independent of dispatch. A site with several
    // profiles gets one turn, rotating profiles on subsequent scrolls.
    const sitesReady=new Map();
    for(const n of [...groups.values()].flat()){
      const t=tasks[n];
      t.resume=true;
      const other=sitesReady.get(t.site.id);
      if(other===undefined||(t.turns||0)<(tasks[other].turns||0))sitesReady.set(t.site.id,n);
    }
    const order=[...sitesReady.keys()];
    const pivot=order.indexOf(cursor.nextSite);
    if(pivot>0)order.push(...order.splice(0,pivot));
    const size=perSite?order.length:Math.min(order.length,opts.max);
    if(!size)return;
    const budget=Math.min(constrained()?32:96,perSite?size*opts.max:opts.max);
    const each=Math.max(1,Math.min(8,Math.floor(budget/size)));
    const starts=new Map();
    const first=order.slice(0,size).map((id,i)=>{
      const n=sitesReady.get(id),t=tasks[n];
      starts.set(n,t.seen.size);
      const extra=each<8&&i<budget-each*size?1:0;
      return ()=>{
        t.turns=(t.turns||0)+1;
        return scanWithRecovery(t,n,t.seen.size+each+extra,true);
      };
    });
    // Rotate which sites receive indivisible remainders too.
    cursor.nextSite=order[size<order.length?size:budget%size];
    // Fast batches still dispatch every list before details. On a slow
    // batch, spend at most one slot on an already queued first result every
    // few list turns. Other slots keep visiting untouched sites. A second
    // detail, page or retry must still wait for the whole first round.
    const progressive=siteCount>=12 && concurrency>1 && !cursor.scanned;
    let lastPreview=Date.now(),turns=0,previewBusy=false;
    async function drainPhase(phase){
      async function worker(){
        while(!signal.aborted){
          const early=phase===first && progressive && phase.length && detailsQueue.length &&
            !previewBusy && turns>=3 && Date.now()-lastPreview>=2200 && !constrained() && Date.now()>=coolingUntil;
          const job=early?detailsQueue.shift():phase.shift()||(phase===first&&detailsQueue.shift());
          if(!job)break;
          if(early){
            previewBusy=true;
            turns=0;
            lastPreview=Date.now();
            try{await withPageSlot(signal,job);}
            finally{previewBusy=false;}
          }else{
            if(phase===first)turns++;
            await withPageSlot(signal,job);
          }
        }
      }
      await Promise.all(Array.from({length:Math.min(phase.length,concurrency)},worker));
    }
    await drainPhase(first);
    // No renderer is retained between turns. Always use the original absolute
    // limit so a restarted task cannot consume another site's allowance.
    await drainPhase(remainingQueue);
    // Share unused quota among already loaded lists. Don't navigate another
    // page, restart a blocked site or spend a second per-site allowance.
    const extra=new Map();
    let left=Math.min(budget,constrained()?32:96);
    for(const [n,start] of starts)left-=tasks[n].seen.size-start;
    while(left>0&&!signal.aborted){
      const before=left;
      for(const [n,start] of starts){
        const t=tasks[n],s=statuses[n],more=extra.get(n)||0;
        if(!t.resume||deferred.has(t)||s.verifyUrl||s.loginSiteId||s.errors||
            more>=t.pending.length||t.seen.size-start+more>=Math.min(8,opts.max))continue;
        extra.set(n,more+1);
        if(!--left)break;
      }
      if(before===left)break;
    }
    await drainPhase([...extra].map(([n,more])=>()=>scanWithRecovery(tasks[n],n,tasks[n].seen.size+more)));
    await drainPhase(retryQueue);
  }
  try {
    update(state());
    // Each website gets one budget shared by its enabled profiles. Shared
    // mode uses the same scheduler with a single group for all websites.
    async function drain(queue) {
      let slots=bounded?Math.min(opts.max,constrained()?4:8):opts.max;
      while(queue.length&&slots>0&&!signal.aborted){
        const count=opts.priority==='site'?1:Math.min(slots,queue.length);
        const round=queue.splice(0,count);
        let next=0,used=0;
        async function worker(){
          while(next<round.length&&!signal.aborted){
            const k=next++,n=round[k],task=tasks[n],before=task.seen.size;
            const allowance=Math.floor(slots/count)+(k<slots%count?1:0);
            await scanWithRecovery(task,n,before+allowance);
            used+=task.seen.size-before;
          }
        }
        await Promise.all(Array.from({length:perSite?1:Math.min(concurrency,count)},worker));
        slots-=used;
        queue.push(...round.filter(n=>tasks[n].resume&&!deferred.has(tasks[n])));
      }
      for(const n of queue)tasks[n].resume=!signal.aborted;
    }
    const queues=[...groups.values()].filter(q=>q.length);
    // Official result lists need no detail reads. Schedule them early so
    // slow per-film lookups don't delay the first batch of playable cards.
    if(perSite&&opts.priority!=='site')queues.sort((a,b)=>Number(!!officialSite(tasks[b[0]].site.url))-Number(!!officialSite(tasks[a[0]].site.url)));
    async function runGroup(){
      while(queues.length&&!signal.aborted)await drain(queues.shift());
    }
    if(bounded){
      if(siteCount>=12)largeBatches++;
      try{
        if(broad)await fairBatch();
        else await withPageSlot(signal,runGroup);
      }
      finally{if(siteCount>=12)largeBatches--;}
    }
    else await Promise.all(Array.from({length:Math.min(opts.priority==='site'?1:concurrency,queues.length)},runGroup));
  } finally {clearTimeout(scheduled);}
  for(const [task,old] of backups){
    if(!signal.aborted&&task.rows.some(hasResource))continue;
    const n=tasks.indexOf(task),failed=statuses[n],original=cursor.statuses[prior.indexOf(old)];
    tasks[n]=old;
    statuses[n]={...original,errors:failed.errors||1,warnings:failed.warnings||[],
      ageOrigin:failed.ageOrigin,verifyUrl:failed.verifyUrl,loginSiteId:failed.loginSiteId,attempt:failed.attempt,
      message:'刷新未取得资源，已保留原结果',lastError:failed.lastError||failed.message};
  }
  // The list may already have usable posters and links before detail reads
  // complete. Keep those on stop/access failure; drop untouched placeholders.
  for(const item of rows())if(!item.done && (item.cover||item.images.length||hasResource(item)))item.done=true;
  const more=!!cursor&&!signal.aborted&&tasks.some(t=>t.resume);
  if(cursor&&!signal.aborted){
    // Keep just the data needed for later scrolls; settled parser promises
    // must not pin the last renderer or duplicate the full history.
    for(const task of tasks)if(!task.resume)delete task.cache;
    Object.assign(cursor,{tasks,statuses,scanned:serial});
  }
  const result=state(true);
  if(cursor&&!signal.aborted)cursor.order=result.items.map(item=>item.id);
  // Format copies only. The in-memory cursor must retain raw counters,
  // unconsumed rows and next-page URLs, never localized progress strings.
  result.statuses=result.statuses.map((status,n)=>{
    const x={...status,hasMore:more&&!!tasks[n].resume};
    if(signal.aborted&&(!x.pages||tasks[n].resume))x.message='已停止';
    else if(tasks[n].resume)x.message=more?'可继续加载':'达到上限';
    if(x.lastError && x.message!==x.lastError)x.message+=' · 详情读取失败（'+x.lastError+'）';
    if(x.attempt>1)x.message+=' · 已尝试 '+x.attempt+' 次';
    return x;
  });
  return {...result,stopped:signal.aborted,...(more&&{hasMore:true})};
}

function retryDelay(value,now=Date.now()){
  if(value==null)return 1200;
  const ms=/^\d+$/.test(value)?Number(value)*1000:Date.parse(value)-now;
  // Never shorten a server's requested pause. Long waits are left to the user.
  return Number.isFinite(ms)&&ms<=5000 ? Math.max(1000,ms) : null;
}
// Serialized into the isolated world. A fast path only changes *when* to
// inspect a static document. It never supplies links or bypasses inspection.
async function readyContent(kind){
  const visible=e=>e.getClientRects().length&&e.checkVisibility({visibilityProperty:true,opacityProperty:true});
  const sample=()=>{
    if(document.readyState==='loading'||document.querySelector('#root,#app,#__next,#__nuxt,[data-v-app],[data-reactroot]')||
       [...document.querySelectorAll('dialog[open],[role=dialog],[aria-modal=true],.login-mask,.age-gate,.captcha,.paywall,[data-consent],[aria-busy=true],.skeleton,.spinner,.loading:not(img)')].some(visible))return '';
    if(kind==='settled'){
      // A blank shell or spinner may still be about to mount. A complete,
      // populated document needs two identical samples before cooling down.
      if(document.readyState!=='complete'||!document.body||document.body.innerText.trim().length<100)return false;
      const sample=[];
      for(const a of document.links){
        if(!a.href.startsWith(location.origin+'/')||a.href===location.href||
           a.closest('nav,header,aside,footer,form,[hidden],.ad,.recommend,.suggestions')||!visible(a))continue;
        sample.push(a.href.slice(0,384)+'|'+a.textContent.trim().slice(0,64));
        if(sample.length===12)break;
      }
      return new Set(sample).size>=3?JSON.stringify([location.href,document.links.length,sample]):'';
    }
    if(kind==='input'){
      const input=[...document.querySelectorAll('form input[type=search],form input[name=q],form input[name=s],form input[name=wd],form input[name=keyword]')]
        .find(e=>e.form?.method==='get'&&!e.disabled&&!e.readOnly&&e.type!=='hidden'&&visible(e)&&
          !e.form.querySelector('input[type=password]')&&e.form.action.startsWith(location.origin+'/')&&
          (e.type==='search'||e.form.matches('[role=search]')||/search|find|query/i.test(e.form.action)));
      return input&&input.form.action+'|'+input.name;
    }
    if(kind==='player'){
      const media=[...document.querySelectorAll('video[controls],iframe[allowfullscreen][src],iframe[allow*="fullscreen"][src]')]
        .find(e=>e.offsetWidth>=280&&e.offsetHeight>=155&&visible(e)&&!e.closest('aside,nav,footer,.ad,[data-ad],.preview')&&
          (e.tagName==='VIDEO'?e.readyState>=1:/^https?:/.test(e.src)));
      return media&&(media.currentSrc||media.src);
    }
    const links=new Set();
    for(const a of document.querySelectorAll('main a[href],article a[href],.results a[href],.search-list a[href],.video-item a[href],.module-item a[href],.movie-item a[href],.video-card a[href],.movie-card a[href]')){
      if(a.origin===location.origin&&a.href!==location.href&&a.querySelector('img,picture')&&visible(a)&&
          !a.closest('nav,footer,aside,header,[hidden],[inert],[aria-hidden=true],.ad,[data-ad],.related,.recommend'))links.add(a.href);
      if(links.size>=30)break;
    }
    return links.size>=3?JSON.stringify([...links]):'';
  };
  const first=sample();
  if(!first)return false;
  await new Promise(resolve=>setTimeout(resolve,140));
  return first===sample();
}

// Only wait on a SPA shell or visible loading placeholder. Poll for the
// actual input / list rather than network idleness (ad frames can run forever).
async function waitForMount(kind){
  const term=typeof kind==='object'?kind.term:'';
  if(term)kind=kind.kind;
  const visible=el=>el.getClientRects().length&&el.checkVisibility({visibilityProperty:true,opacityProperty:true});
  const busy=()=>[...document.querySelectorAll('[aria-busy=true],[role=progressbar],.skeleton,.loading,.spinner')].some(visible);
  const mounted=document.querySelector('#root,#app,#__next,#__nuxt,[data-v-app],[data-reactroot]')
  const pending=busy()
  if(kind==='catalog'){
    // A routed landing page can render the form before the feed. Do
    // not slow down populated portals or wait behind a user prompt.
    if(!mounted&&!pending)return false;
    const count=()=>document.querySelectorAll('a[href]:not(nav *,header *,aside *,footer *,form *)').length;
    const initial=count();
    if(initial>=3)return false;
    const stop='dialog[open],[aria-modal=true],[role=dialog],[role=alertdialog],input[type=password],'+
      '[data-sitekey],.captcha,.consent,.paywall,.login-mask,.age-gate,.empty-results,.no-results';
    let last=initial;
    for(let n=0;n<16;n++){
      if([...document.querySelectorAll(stop)].some(visible))return true;
      await new Promise(resolve=>setTimeout(resolve,150));
      const size=count();
      if(size>initial&&size===last&&!busy())return true;
      last=size;
    }
    return last>initial;
  }
  if(kind==='results'&&term){
    // A public, exact query can use web components or server-rendered
    // markup without a framework root. Ignore unrelated navigation links.
    const matchesQuery=[...new URLSearchParams(location.search)].some(([k,v])=>
      /^(?:q|s|wd|k|kw|keywords?|query|term|search|word)$/i.test(k)&&v.trim()===term);
    if(matchesQuery&&(mounted||pending||document.querySelector('input[type=search],script[type=module],form[role=search]'))){
      const links=()=>document.querySelectorAll('a[href]:not(header *,nav *,aside *,footer *)').length;
      const initial=links();
      if(initial<5||pending){
        const stop='dialog[open],[aria-modal=true],[role=dialog],[data-sitekey],input[type=password],'+
          '.no-results,.empty-results,[data-no-results],.login-mask,.captcha,.paywall';
        let stable=0,count=initial;
        for(let n=0;n<34;n++){
          if([...document.querySelectorAll(stop)].some(visible))return true;
          await new Promise(resolve=>setTimeout(resolve,150));
          const size=links();
          if(size>initial&&size===count&&!busy()){
            if(++stable===2)return true;
          }else stable=0;
          count=size;
        }
        return true;
      }
    }
  }
  if(kind!=='official'&&document.readyState==='complete'&&!pending&&!mounted)return false;
  // An echoed SPA query can render an empty header before rendering the
  // first result. Wait for the rail itself, never re-submit the form.
  const routed=kind==='results' && (mounted||pending) &&
    /(?:^|\/)(?:search|find|query|results?)(?:[./_-]|$)/i.test(location.pathname) &&
    [...new URLSearchParams(location.search)].some(([k,v])=>/^(?:q|s|wd|kw|keywords?|query|term|search|word)$/i.test(k)&&v.trim());
  const selector=kind==='official'?'main a[href] img,main .video-card,[class*="video-list-item" i],[class*="result" i] a[href] img,[data-play-url]':kind==='input'?'input[type=text],input[type=search],input:not([type]),[role=searchbox]':
    'main a[href] img,.search-results a[href],.result-list a[href],.video-item,.video-card,article a[href]';
  // Some results are repeated JS posters with no anchors. Two visible
  // poster/title pairs are sufficient to end the mount wait. Eligibility,
  // overlays, text, query and destination are still checked at selection.
  const first=()=>{
    const ready=[...document.querySelectorAll(selector)].find(visible);
    if(ready||kind!=='official')return ready;
    let poster;
    for(const card of document.querySelectorAll('[class*="video" i]:is([class*="list-item" i],[class*="card" i],[role=listitem])')){
      if(!visible(card)||!card.closest('[class*="search" i],[class*="result" i]')||
         !card.querySelector('[class*="title" i][title]'))continue;
      const pic=card.querySelector('[class*="poster" i]>img,[class*="cover" i]>img');
      if(!pic||!visible(pic.parentElement))continue;
      if(poster)return poster;
      poster=card;
    }
  };
  const initial=first();
  if(initial&&(kind==='input'||kind==='official'&&!busy()))return true;
  const ticks=kind==='official'?26:routed?34:15;
  const readyLinks=()=>document.querySelectorAll('main a[href],article a[href],.result-list a[href],[class*="search-result" i] a[href]').length;
  const before=routed?readyLinks():0;
  for(let i=0;i<ticks;i++){
    await new Promise(resolve=>setTimeout(resolve,150));
    const candidate=first();
    if(candidate&&candidate!==initial||[...document.querySelectorAll('dialog[open],[role=dialog],#challenge-running')].some(visible))return true;
    if(routed && (readyLinks()>before&&!busy() ||
       [...document.querySelectorAll('.no-results,.empty-results,[data-no-results]')].some(visible)))return true;
  }
  return true;
}
// Scroll only the rail that owns a previously parsed work. A navigation
// sidebar or a larger unrelated scroll area is never a candidate.
function scrollResults(keys){
  const expected=new Set(keys);
  if(!expected.size)return false;
  const links=document.querySelectorAll('a[href],[data-url],[data-href],[data-play-url],[data-link]');
  for(let n=links.length-1;n>=0;n--){
    const a=links[n];
    if(a.closest('aside,nav,header,footer,[inert],[hidden],[aria-hidden=true],.ad,[data-sponsored],[data-ad]'))continue;
    let u;
    try{u=new URL(a.getAttribute('href')||a.dataset.playUrl||a.dataset.href||a.dataset.link||a.dataset.url,location.href);}
    catch{continue;}
    if(!expected.has(u.href)&&!expected.has(u.origin+u.pathname.replace(/\/$/,'')))continue;
    const card=a.closest('[role=listitem],article,li,.video-card,.note-item,[data-e2e]')||a;
    if(!card.getClientRects().length)continue;
    if([...document.querySelectorAll('dialog[open],[aria-modal=true],.captcha,.login-mask')].some(el=>el.getClientRects().length))return false;
    card.scrollIntoView({behavior:'instant',block:'end',inline:'nearest'});
    let rail=card.parentElement;
    while(rail&&rail!==document.scrollingElement){
      if(rail.clientHeight>100&&rail.scrollHeight>rail.clientHeight+2&&
         /^(auto|scroll|overlay)$/.test(getComputedStyle(rail).overflowY))break;
      rail=rail.parentElement;
    }
    rail||=document.scrollingElement;
    if(rail)rail.scrollBy({top:Math.max(120,Math.round(rail.clientHeight*.7)),behavior:'instant'});
    return true;
  }
  return false;
}
function interruptionPage(){
  const words=(document.title+' '+(document.body?.innerText||'').slice(0,600));
  return /captcha|verify you are human|just a moment|attention required|too many requests|access denied|安全验证|访问受限|人机验证|访问频繁|请先登录|验证码/i.test(words) ||
    !!document.querySelector('input[type=password],#challenge-running,#challenge-stage,form#challenge-form,[data-sitekey]');
}
// Only inspect the committed same-origin result of a submitted search. A
// missing page with a search box, a footer, or a hidden template is not a hit.
function emptySearchNotice(){
  // A hidden dialog template must not mask a visible no-results notice.
  // This read-only classification never authorizes a retry or navigation.
  if(document.querySelector('dialog[open],.age-gate,[data-age-gate],[data-paywall]')||
     [...document.querySelectorAll('[role=dialog],[role=alertdialog],[aria-modal=true]')].some(el=>el.getClientRects().length))return false;
  const text=(document.title+' '+(document.body?.innerText||'').slice(0,8000)).normalize('NFKC');
  if(!/搜索|搜尋|检索|檢索|查[询詢]|[关關][键鍵][字词詞]|\bsearch\b/i.test(text)||
     /\b(?:404|410|not found|page missing)\b|页[面码]不存在|頁面不存在|网页不存在|網頁不存在|找不到(?:此|该|該)?[网網頁页]/i.test(text))return false;
  for(const el of document.querySelectorAll('h1,h2,h3,h4,[role=heading],.empty,.no-results,.search-empty,.alert')){
    if(el.closest('footer,nav,aside,template,[hidden],[inert],[aria-hidden=true]')||
       !el.getClientRects().length||!el.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue;
    const label=el.innerText.normalize('NFKC').trim();
    if(label.length<=120&&(/^(?:很抱歉[,!]*)?(?:[没沒]有|[暂暫]?[无無]|未找到|找不到|未搜[到索])[^。!?]{0,36}(?:[结結]果|匹配[项項])/u.test(label.replace(/\s+/g,''))||
       /^no (?:matching )?(?:search )?results?\b/i.test(label)))return true;
  }
  return false;
}
// Only a repeated list of clearly marked video posters on a verified search
// page qualifies. Never click buttons, actions, overlays, or ambiguous cards.
function selectPoster({term,index,misses}){
  const visible=el=>!!el?.getClientRects().length&&el.checkVisibility({visibilityProperty:true,opacityProperty:true});
  if([...document.querySelectorAll('dialog[open],[role=dialog],[aria-modal=true],.login-mask,.age-gate,.captcha,.paywall,[data-consent]')].some(visible))return;
  if(![...document.querySelectorAll('input[type=search],form input,[role=search] input,[class*="search" i] input')].some(el=>{
    if(!['search','text'].includes(el.type)||el.value.trim()!==term)return false;
    if(visible(el))return true;
    // Hydration can replace a server-rendered search form with a new widget.
    const page=new URL(location.href);
    return el.form?.method==='get'&&el.form.action===page.origin+page.pathname&&page.searchParams.get(el.name)===term;
  }))return;
  const controls='a,button,[role=button],form,input,iframe,video,[download],[aria-haspopup],[data-ad],[data-sponsored],[data-paywall],.ad,.ads,.advertisement,.sponsored,.ad-badge';
  const omit=controls+',nav,aside,header,footer,[hidden],[inert],[aria-hidden=true],[class*="recommend" i],[class*="related" i],[class*="history" i]';
  const candidates=[];
  for(const card of document.querySelectorAll('[class*="video" i]:is([class*="list-item" i],[class*="card" i],[role=listitem])')){
    if(!visible(card)||!card.closest('[class*="search" i],[class*="result" i]')||card.closest(omit)||card.querySelector(controls)||
       /广告|推广|会员|付费|开通|购买|验证|登录|同意|授权|赞助|sponsored/i.test(card.innerText))continue;
    const poster=card.querySelector('[class*="poster" i]:has(> img),[class*="cover" i]:has(> img)');
    const label=card.querySelector('[class*="title" i][title]');
    if(!visible(poster)||!visible(label)||!label.title.trim()||label.title.length>320)continue;
    const image=poster.querySelector('img');
    // A data URI or an empty lazy placeholder can precede the real URL.
    // Use only this very poster's declared HTTP image.
    let cover;
    for(const src of [image.currentSrc,image.getAttribute('src'),image.getAttribute('data-src'),image.getAttribute('data-original')]){
      if(!src?.trim())continue;
      try{
        const u=new URL(src,location.href);
        if(/^https?:$/.test(u.protocol)&&!u.username&&!u.password&&u.href!==location.href){cover=u;break;}
      }catch{}
    }
    if(!cover)continue;
    // Only bind an explicit duration label from this verified card.
    const duration=card.querySelector('[class*="duration" i],[class*="time-label" i]')?.innerText?.trim();
    candidates.push({poster,title:label.title.trim(),cover:cover.href,
      ...(/^(?:\d{1,2}:)?\d{1,2}:[0-5]\d$/.test(duration)&&{duration})});
    if(candidates.length>=500)break;
  }
  if(candidates.length<2||!candidates[index])return;
  // Only skip an unchanged prefix on a new attempt. A reordered list,
  // different artwork or changed title always starts from the new first row.
  let advance=0;
  while(index===0&&advance<2&&advance+1<candidates.length&&
        misses?.[advance]?.title===candidates[advance].title&&
        misses[advance].cover===candidates[advance].cover)advance++;
  index+=advance;
  const {poster,title,cover,duration}=candidates[index];
  poster.scrollIntoView({behavior:'instant',block:'center'});
  const rect=poster.getBoundingClientRect();
  if(rect.width<100||rect.height<60)return;
  if(!poster.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)))return {layoutPending:true};
  poster.click();
  return {title,cover,...(advance&&{advance}),...(duration&&{duration}),more:candidates.length>index+1};
}
const {beginSearch,beginPoster,waitPoster,takeSearch,pagePrompt}=require('../browser/popup-guard.cjs');
function makePageFactory(createView,responseFor=()=>null,rememberList,renderList,markDetail) {
  return (origin,signal,approved=()=>false)=>{
    const view=createView(origin),wc=view.webContents;
    let httpStatus=0,rejectPending,loginRedirect=false;
    let requestedSearch,secureDirectory;
    // The background browser blocks off-site redirects. A separate account
    // host should offer the site's login window, never relax that boundary.
    wc.on('will-redirect',(event,address)=>{
      const url=web(event.url||address);
      if(event.isMainFrame===false||!url||withinSite(origin,url))return;
      const target=new URL(url);
      // Do not follow a downgrade. Some search engines emit a slash-only
      // canonical redirect with the wrong scheme. Rebuild from our own GET,
      // never consuming a redirect host, parameter, token or new route.
      if(requestedSearch&&event.isMainFrame===true&&target.protocol==='http:'&&
          !requestedSearch.pathname.endsWith('/')&&target.host===requestedSearch.host&&
          target.pathname===requestedSearch.pathname+'/'&&target.search===requestedSearch.search&&
          !target.hash&&!target.username&&!target.password){
        event.preventDefault?.();
        const safe=new URL(requestedSearch);
        safe.pathname+='/';
        secureDirectory=safe.href;
      }
      if(/^(?:passport|login|signin|sso)\./i.test(target.hostname)||
        /(?:^|\/)(?:login|signin|log-in|sign-in)(?:[./]|$)/i.test(target.pathname))loginRedirect=true;
    });
    let committedAt=0;
    wc.on('did-navigate',(_event,_url,status)=>{httpStatus=status;committedAt=0;});
    wc.on('dom-ready',()=>{committedAt=Date.now();});
    let closing;
    const close=()=>{
      if(closing)return closing;
      signal.removeEventListener('abort',close);
      // A closed renderer may never answer its in-flight executeJavaScript call.
      if(signal.aborted)rejectPending?.(signal.reason);
      if(wc.isDestroyed())return;
      // Chromium disposes of the guest asynchronously. Do not lend the
      // slot to the next site until destruction, even following an abort.
      closing=new Promise(resolve=>{
        const done=()=>{clearTimeout(timer);wc.removeListener('destroyed',done);resolve();};
        const timer=setTimeout(done,1500);
        wc.once('destroyed',done);
        wc.close({waitForBeforeUnload:false});
        if(wc.isDestroyed())done();
      });
      return closing;
    };
    signal.addEventListener('abort',close,{once:true});
    const timeout=async (promise,ms)=>{
      let timer;
      const limit=new Promise((_,reject)=>{
        rejectPending=reject;
        if(signal.aborted)return reject(signal.reason);
        timer=setTimeout(()=>reject(Error('网页响应超时')),ms);
      });
      try{return await Promise.race([promise,limit]);}
      finally{clearTimeout(timer);rejectPending=null;}
    };
    function checkResponse(){
      signal.throwIfAborted();
      if(loginRedirect)throw loginError();
      if(!withinSite(origin,wc.getURL())) throw Error('网站已跳转，请更新站点地址');
      if(httpStatus===401)throw loginError();
      if(httpStatus===403||httpStatus===429)throw Object.assign(new AccessError('网站限制访问（HTTP '+httpStatus+'），请在内置浏览器中检查或稍后再试'),{status:httpStatus,pageUrl:wc.getURL()});
      if(httpStatus>=400)throw Object.assign(Error('页面加载失败 · HTTP '+httpStatus),{status:httpStatus,pageUrl:wc.getURL()});
    }
    return {
      close, checkResponse, url:()=>wc.getURL(),
      prepareDetail(){markDetail?.(wc,origin);},
      searchAlternative(keyword){return this.call(advertisedSearch,keyword);},
      readySoon(kind){return this.call(readyContent,kind);},
      waitForMount(kind,term){return this.call(waitForMount,term?{kind,term}:kind);},
      async safeMissingPage(){
        if(![404,410].includes(httpStatus)||loginRedirect||new URL(wc.getURL()).origin!==origin)return false;
        const code='('+interruptionPage.toString()+')()||('+loginPage.toString()+')()||!!document.querySelector("dialog[open],[role=dialog],.age-gate,[data-age-gate],[data-paywall]")';
        try{return await timeout(wc.executeJavaScriptInIsolatedWorld(1004,[{code}]),3000)===false;}
        catch{signal.throwIfAborted();return false;}
      },
      async emptySearchResult(){
        const address=wc.getURL();
        if(httpStatus!==404||loginRedirect||new URL(address).origin!==origin)return false;
        try{
          const code='!('+interruptionPage.toString()+')()&&!('+loginPage.toString()+')()&&('+emptySearchNotice.toString()+')()';
          const empty=await timeout(wc.executeJavaScriptInIsolatedWorld(1004,[{code}]),3000);
          return empty===true&&httpStatus===404&&!loginRedirect&&wc.getURL()===address;
        }catch{signal.throwIfAborted();return false;}
      },
      pager(target){return this.call(actionPagination,target);},
      scrollResults(keys){return this.call(scrollResults,keys);},
      async posters(term,limit,offset=0,retry){
        const source=wc.getURL(),rows=[],site=platformConfig(officialSite(source));
        let nextAt=0,end=offset+limit,skipped=0;
        for(let index=offset;index<end;index++){
          // A result widget may still be handling the previous click even
          // after its popup was denied. Keep poster windows disjoint.
          const delay=nextAt-Date.now();
          if(delay>0)await sleep(delay,null,{signal});
          signal.throwIfAborted();
          if(wc.isDestroyed()||wc.getURL()!==source||!beginPoster(wc,term))break;
          nextAt=Date.now()+1050;
          let row,url,inert;
          const outcome={},pick={term,index};
          if(!index&&retry?.misses?.length)pick.misses=retry.misses;
          try{
            row=await this.call(selectPoster,pick);
            // A sticky toolbar or a rerender can temporarily cover the hit
            // point after a scroll. No click has been made. Revalidate the
            // whole card once, never clicking through a cover or dialog.
            if(row?.layoutPending){
              takeSearch(wc);
              await sleep(180,null,{signal});
              if(wc.isDestroyed()||wc.getURL()!==source||!beginPoster(wc,term))break;
              nextAt=Date.now()+1050;
              row=await this.call(selectPoster,pick);
            }
            if(row&&!row.layoutPending)inert=await waitPoster(wc,signal);
          }finally{url=takeSearch(wc,outcome);}
          if(!row||row.layoutPending)break;
          const more=row.more;
          if(row.advance){
            index+=row.advance;end+=row.advance;
            delete row.advance;
          }
          if(retry&&index<2&&!offset&&!rows.length&&outcome.skippable&&more&&
             row.title&&row.cover&&row.cover.length<=4096&&index<=retry.misses.length){
            retry.misses=retry.misses.slice(0,index);
            retry.misses.push({title:row.title,cover:row.cover});
          }
          delete row.more;
          // One inert poster must not truncate the rail. Only advance inside
          // the validated list. Each click still checks overlays and origin.
          if(!url){
            if(!inert||!more||++skipped>2)break;
            end++;
            continue;
          }
          if(more&&index+1===end)rows.nextOffset=index+1;
          if(rows.some(r=>r.url===url))continue;
          rows.push({...row,url,official:site.id,streams:[{url,type:'page',name:site.name+'播放页'}],
            contentTypes:['视频'],images:[],magnets:[],shares:[],related:[],tags:[],actors:[],code:''});
          if(more===false)break;
        }
        return rows;
      },
      async reveal(){
        if(!await this.call(revealPlayer))return false;
        await this.settled();
        checkResponse();
        return true;
      },
      canRepeatSearch(url){
        const r=responseFor(wc);
        if(loginRedirect||httpStatus!==200||r?.status!==200||r.url!==url||wc.getURL()!==url)return false;
        const u=new URL(url);
        return u.origin===origin&&!u.username&&!u.password&&!u.hash&&
          !/\b(?:login|logout|auth|captcha|verify|challenge|token|session|key|signature|password)\b/i.test(u.pathname+u.search);
      },
      async retryPlan(){
        const response=responseFor(wc);
        if(!response||response.status!==httpStatus||![502,503,504].includes(httpStatus))return;
        const url=wc.getURL();
        if(web(response.url)!==url||new URL(url).origin!==origin||
            /\/(?:login|signin|logout|auth|captcha|verify|challenge)(?:[./_-]|$)/i.test(new URL(url).pathname))return;
        const delay=retryDelay(response.retryAfter);
        if(delay===null)return;
        const code='('+interruptionPage.toString()+')()';
        try{
          if(!await timeout(wc.executeJavaScriptInIsolatedWorld(1004,[{code}]),3000))
            return {url,delay};
        }catch{signal.throwIfAborted();}
      },
      async load(url,search=false){
        signal.throwIfAborted();
        httpStatus=0;loginRedirect=false;
        requestedSearch=search&&url.startsWith('https://')&&withinSite(origin,url)?new URL(url):null;
        secureDirectory=null;
        // A slow third-party frame can outlive a usable main document.
        // Wait for a committed same-site DOM and give hydration a grace period.
        let grace,ready;
        const dom=new Promise(resolve=>{
          ready=()=>{
            if(httpStatus>=200&&httpStatus<300&&withinSite(origin,wc.getURL()))
              grace=setTimeout(resolve,1800);
          };
          wc.once('dom-ready',ready);
        });
        try{
          await timeout(Promise.race([wc.loadURL(url),dom]),25000);
          // Stopping a script-driven search here also aborts its pending
          // results request, leaving only a "load failed" placeholder.
          // On a committed document Electron queues isolated-world calls
          // behind did-stop-loading. Release a stuck subframe after the DOM
          // grace period rather than queuing two 12 s inspection timeouts.
          if(!requestedSearch&&committedAt&&wc.isLoadingMainFrame?.())wc.stop();
        }
        catch(err){
          signal.throwIfAborted();
          // A replacement navigation can reject loadURL while Chromium is
          // still starting the next document. Calling stop() in that same
          // dispatch can terminate the entire Electron process. Leave the
          // failed load to the normal close/retry path on the next turn.
          await new Promise(resolve=>setImmediate(resolve));
          signal.throwIfAborted();
          if(loginRedirect)throw loginError();
          if(secureDirectory&&!wc.isDestroyed()&&['ERR_FAILED','ERR_ABORTED'].includes(err.code))
            return this.load(secureDirectory,true);
          throw Error('页面加载失败 · '+(err.code||err.message));
        }finally{clearTimeout(grace);wc.removeListener('dom-ready',ready);}
      },
      async settled(search=false){
        // An already committed search navigation needs no extra debounce.
        // Retain the full grace period for an in-place or popup submission.
        const started=Date.now();
        while((!search||!committedAt)&&Date.now()-started<650)await sleep(65,null,{signal});
        const result=takeSearch(wc);
        if(result&&!wc.isLoadingMainFrame())return this.load(result);
        for(let i=0;i<100 && wc.isLoadingMainFrame();i++){
          if(httpStatus>=200&&httpStatus<300&&committedAt&&Date.now()-committedAt>1800){
            checkResponse();
            wc.stop();
            return;
          }
          await sleep(200,null,{signal});
        }
        if(wc.isLoadingMainFrame())throw Error('等待站内搜索结果超时');
      },
      async call(fn,value,{deferCovers=false}={}){
        checkResponse();
        let result;
        for(let round=0;round<=3;round++){
          if(fn===submitSearch){committedAt=0;beginSearch(wc,value);}
          const address=wc.getURL();
          const context=fn===inspectPage||fn===advanceOfficialPage?','+JSON.stringify(pageContext(address)):'';
          const prompt=approved?'('+pagePrompt.toString()+')('+JSON.stringify(origin)+','+(approved()===true)+')':'false';
          const gate='('+prompt+'||('+loginPage.toString()+')())';
          const code='(g=>g?{loginRequired:g}:('+fn.toString()+')('+JSON.stringify(value)+context+'))('+gate+')';
          result=await timeout(wc.executeJavaScriptInIsolatedWorld(1004,[{code}]),12000);
          const reason=result?.loginRequired;
          if(!reason)break;
          if(fn===submitSearch)takeSearch(wc);
          if(reason==='changed'){
            if(round===3)throw new AccessError('网站提示重复出现，请在原站操作后重试');
            await this.settled();
            checkResponse();
            if(wc.getURL()!==address)throw new AccessError('提示操作后页面已跳转，请在原站操作后重试');
            continue;
          }
          if(reason==='verification')throw Object.assign(new AccessError('请在内置浏览器中完成站点验证'),{pageUrl:address});
          if(reason==='choice')throw Object.assign(new AccessError('原站需用户选择，请在原站操作后重试'),{pageUrl:address});
          if(reason==='declaration')throw Object.assign(new AccessError('需本人确认年龄声明'),{pageUrl:address,ageOrigin:origin});
          if(reason==='age')throw Object.assign(new AccessError('需要在内置浏览器中完成年龄验证'),{pageUrl:address});
          throw loginError();
        }
        if(rememberList&&fn===inspectPage&&value.mode==='list'&&!result?.blocked&&result?.items?.length&&
            value.templates?.some(t=>['cards','lazy','online'].includes(t))&&!officialSite(origin)){
          const response=responseFor(wc);
          const list=wc.getURL();
          // SPA route changes do not emit a second top-level GET. Only
          // replay an explicit same-origin search for the submitted term.
          const term=value.keyword;
          const route=new URL(list);
          const spa=term && /^\/(?:find|search|query)\/?$/i.test(route.pathname) &&
            [...route.searchParams].some(([k,v])=>/^(?:q|s|wd|keyword|kw|query)$/i.test(k)&&v===term) &&
            [...route.searchParams.keys()].every(k=>/^(?:q|s|wd|keyword|kw|query|type|page|sort|category|lang)$/i.test(k));
          const allowed=response?.status===200 && new URL(response.url).origin===origin && route.origin===origin;
          const missing=result.items.filter(row=>row.lazyPoster&&!row.cover&&web(row.url)&&
            new URL(row.url).origin===origin&&row.url!==list&&!row.accessNote).slice(0,40);
          for(const row of result.items)delete row.lazyPoster;
          if(allowed&&(response.url===list||spa)){
            if(renderList&&missing.length){
              const links=missing.map(row=>row.url);
              const hydrate=async selection=>{
                signal.throwIfAborted();
                if(wc.isDestroyed()||wc.getURL()!==list)return;
                const wanted=selection&&new Set(selection);
                const targets=wanted?missing.filter(row=>wanted.has(row)):missing;
                const found=targets.length?await renderList({list,links:wanted?targets.map(row=>row.url):links,addresses:true},signal).catch(()=>[]):[];
                signal.throwIfAborted();
                if(wc.isDestroyed()||wc.getURL()!==list)return;
                for(const [index,src] of found){
                  if(Number.isInteger(index)&&targets[index]&&typeof src==='string'&&src.length<=8192&&web(src))
                    targets[index].cover=web(src);
                }
                rememberList(list,result.items);
              };
              if(deferCovers)result.completeCovers=hydrate;
              else await hydrate();
            }else rememberList(list,result.items);
          }
        }
        return result;
      }
    };
  };
}
module.exports={runSearch,makePageFactory,pageKey,readyContent,waitForMount};
