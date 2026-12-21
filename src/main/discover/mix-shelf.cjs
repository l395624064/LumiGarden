'use strict';
const {randomUUID}=require('node:crypto');
const {runSearch}=require('../search/search.cjs');
const {inspectPage}=require('../search/crawler.cjs');
const {web}=require('../library/library.cjs');
const {pageContext}=require('../search/platforms.cjs');

// Only public, inert navigation targets are used. The DOM is read in an
// isolated world. Never execute the site's click handlers to discover URLs.
async function readChannels(wait){
  const nav='nav,[role=navigation],[role=tablist],[role=menu],.nav,.menu,.tabs,header';
  const directory='[class*="channel" i],[class*="categor" i],[class*="genre" i],[class*="nav-list" i],[class*="nav-item" i],[class*="nav-links" i],[class*="tab-list" i],[class*="tab-item" i],[class*="catalog" i]';
  const excluded='footer,form,article,dialog,[role=dialog],[role=banner] .ads,.ad,.ads,[data-ad],[data-sponsored],[rel~=sponsored],[hidden],[inert],[aria-hidden=true],[aria-disabled=true],[download],[disabled]';
  const ignore=/首页|主页|登录|账号|退出|注销|设置|个人|历史|会员|注册|下载|客服|帮助|充值|投稿|开通|广告|推广|客户端|应用|签到|收藏|购物|反馈|管理|观看记录|消息|搜索|上传|订单|注意|邀请|活动中心|游戏中心|社区中心|创作中心|排行榜规则|^(?:更多|展开|全部|收起|活动|直播间|动态|换一换|下一页|上一页)$|log\s*(in|out)|^home$|account|register|sign\s*(in|out|up)|subscribe/i;
  const route=/^\/(?:channels?|category|genres?|tags?|list|vodtype|browse|catalog|zones?|section|categories)(?:[./_-]|$)/i;
  function collect(){
    const nodes=document.querySelectorAll('a[href],[role=tab][data-url],[role=tab][data-href],button[data-href]');
    const groups=new Map(),fallback=[];
    for(let i=0;i<Math.min(nodes.length,1500);i++){
      const a=nodes[i],href=(a.getAttribute('href')||a.dataset.href||a.dataset.url||'').trim();
      if(!href||href.startsWith('#')||href.length>2048||a.closest(excluded))continue;
      let url;
      try{url=new URL(href,document.baseURI);}catch{continue;}
      if(url.origin!==location.origin||url.password||url.username||url.pathname===location.pathname&&url.search===location.search)continue;
      const group=a.parentElement?.closest(directory);
      const semantic=a.closest(nav);
      if(!group&&!a.matches(directory)&&!semantic&&!route.test(url.pathname))continue;
      if(!a.getClientRects().length||!a.checkVisibility({visibilityProperty:true,opacityProperty:true}))continue;
      const label=(a.innerText||a.title||a.getAttribute('aria-label')||'').trim().replace(/\s+/g,' ');
      if(!label||label.length>18||ignore.test(label)||/^[\d\s.]+$/.test(label))continue;
      // An equal-sized grid of short channel links carries stronger evidence
      // than the nearby account, promotions, tools or profile navigation.
      const key=group||a.parentElement;
      const candidate=[label,url.href];
      if(group||a.matches(directory)){
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push(candidate);
      }else if(fallback.length<64)fallback.push(candidate);
    }
    const menus=[...groups.values()].sort((a,b)=>b.length-a.length);
    const main=menus[0]?.length||0;
    if(main>=6)return menus.filter(list=>list.length>=Math.min(5,main/2)).flat().slice(0,64);
    return [...menus.flat(),...fallback].slice(0,64);
  }
  let list=collect();
  // Video cards can finish loading before their category navigation.
  if(wait&&list.length<2){
    for(let i=0;i<6&&list.length<2;i++){
      await new Promise(resolve=>setTimeout(resolve,180));
      list=collect();
    }
  }
  return list;
}
function safeAddress(url,base){
  const valid=web(url,base);
  if(!valid||valid.length>2048)return '';
  const u=new URL(valid);
  if(u.origin!==new URL(base).origin||u.username||u.password)return '';
  if(/(?:\/|[?&=])(?:log[-_]?out|sign[-_]?out|login|register|user|profile|pay|payments?|subscribe|checkout|billing|auth|share|download|redirect|delete|remove|unsubscribe|jump|purchase|settings|account|search|api|ads?|go)(?:\/|[?&=.#_-]|$)/i.test(decodeURIComponentSafe(u.pathname+u.search)))return '';
  if([...u.searchParams.keys()].some(k=>/redirect|token|return|url|sign|callback|action|logout|ticket|session|auth|password/i.test(k)))return '';
  u.hash='';
  return u.href;
}
function decodeURIComponentSafe(s){try{return decodeURIComponent(s);}catch{return s;}}
function createShelf({jobs,controllers,availableSites,browser,push,searchOrigins,approved}){
  let menu;
  function remember(label,addr){
    const u=safeAddress(addr,menu.home);
    if(!u||menu.workPath?.test(new URL(u).pathname)||menu.entries.some(e=>e.url===u||e.name===label)||menu.entries.length>=32)return;
    menu.entries.push({key:randomUUID(),name:label,url:u});
  }
  return async function browse({id,siteId,channel}){
    if(typeof id!=='string'||!/^mix-[a-f0-9-]{36}$/.test(id)||jobs.has(id))throw Error('请重新打开随心看');
    const site=availableSites().find(v=>v.id===siteId&&v.enabled&&v.profiles.some(p=>p.enabled));
    if(!site)throw Error('请先在网站库启用该站点');
    if(!channel){
      const {platform}=pageContext(site.url);
      menu={siteId,home:site.url,workPath:platform&&new RegExp(platform.work,platform.workFlags),entries:[{name:'首页',url:site.url,key:''}]};
      for(const p of site.profiles)if(p.enabled&&p.recent)remember('最近更新',p.recent);
    }
    const local=menu;
    const entry=local?.siteId===siteId&&local.home===site.url&&local.entries.find(e=>e.key===channel);
    if(!entry)throw Error('频道已更新，请返回首页重新读取');
    const controller=new AbortController(),job={id,opts:{site:siteId,mix:true,keyword:'随心看'},items:[],statuses:[],scanned:0,final:false};
    jobs.set(id,job);controllers.set(id,controller);searchOrigins.set(id,[site.url]);
    const active=()=>local===menu&&jobs.get(id)===job&&!controller.signal.aborted;
    const send=(s,final=false)=>{
      if(!active())return;
      const items=(s.items||[]).map(item=>{
        // Never promote the shelf itself to the active player.
        const streams=item.streams?.filter(s=>s.type!=='page'||s.url!==local.home&&s.url!==entry.url);
        return streams?.length===item.streams?.length?item:{...item,streams};
      }).filter(i=>!i.contentTypes?.length||i.contentTypes.includes('视频')||i.streams?.length)
        .filter(i=>i.streams?.length||i.url!==local.home&&i.url!==entry.url)
        .sort((a,b)=>Number(a.id.slice(1))-Number(b.id.slice(1)));
      push(job,{...s,items,final,hasMore:false,channels:local.entries.map(({key,name})=>({key,name}))});
    };
    send({items:[]});
    try{
      const profiles=site.profiles.map(p=>({...p,recent:entry.url,mixShelf:true}));
      let wait=true;
      const makePage=(origin,signal,api)=>{
        const tab=browser.makePage(origin,signal,api,()=>approved(origin));
        if(api||channel)return tab;
        const call=tab.call.bind(tab);
        tab.call=async(fn,v,options)=>{
          const result=await call(fn,v,options);
          if(fn===inspectPage&&v?.mode==='list'&&!result?.blocked&&active()){
            const hydrate=wait;wait=false;
            const links=await call(readChannels,hydrate).catch(()=>[]);
            if(active()&&Array.isArray(links))for(const [label,url] of links)remember(label,url);
          }
          return result;
        };
        return tab;
      };
      // Keep a single catalogue page in the site's native order. Progressive
      // updates expose covers while detail pages resolve in the background.
      const data=await runSearch({sites:[{...site,profiles}],signal:controller.signal,makePage,
        opts:{keyword:'',field:'all',recent:true,max:60,pageBatch:1,dedupe:true},
        workers:2,attempts:1,cursor:{},update:s=>send(s)});
      send(data,true);
    }catch(e){
      if(active())send({items:job.items,error:e.message},true);
    }finally{controllers.delete(id);searchOrigins.delete(id);}
  };
}
module.exports={createShelf,safeAddress};

