'use strict';
const {officialSite,platformConfig,withinSite,searchPage}=require('../search/platforms.cjs');

// A single embedded page can spawn dozens of out-of-process frames, even
// when the search scheduler is already down to one worker. Reserve slots
// before navigation commits. Only count different cross-origin documents.
// Weak keys avoid retaining a player or a closed search view.
function frameBudget(now=Date.now){
  const slots=new WeakMap();
  return function overBudget(req,crawler,crowdedList=false){
    if(req.resourceType!=='subFrame'&&req.resourceType!=='mainFrame')return false;
    const wc=req.webContents;
    if(!wc)return false;
    if(req.resourceType==='mainFrame'){slots.delete(wc);return false;}
    try{
      if(!crawler&&wc.getType?.()!=='webview')return false;
      const dest=new URL(req.url);
      if(!/^https?:$/.test(dest.protocol))return false;
      const origin=dest.origin;
      if(new URL(wc.getURL()).origin===origin)return false;
      let state=slots.get(wc);
      if(!state){state={hosts:new Map(),nextCheck:0};slots.set(wc,state);}
      // Limit unrelated origins in parallel background lists. Detail reads,
      // player windows, and the visible browser keep their own allowances.
      const {hosts}=state,t=now(),limit=crawler?(crowdedList?2:4):6;
      if(!hosts.has(origin)&&hosts.size>=limit){
        // Allow a player to switch providers in place after the previous
        // frame leaves. Throttle tree reads even on pages with retry loops.
        if(t<state.nextCheck)return true;
        state.nextCheck=t+1000;
        if([...hosts.values()].some(until=>until<=t)){
          const active=new Set();
          for(const f of wc.mainFrame.framesInSubtree){
            try{active.add(new URL(f.url).origin);}catch{}
          }
          for(const [key,until] of hosts)if(until<=t&&!active.has(key))hosts.delete(key);
        }
        if(hosts.size>=limit)return true;
      }
      hosts.set(origin,t+10000);
      return false;
    }catch{return false;}
  };
}

// Match the purpose of the popup, never a provider, domain or search term.
// Only apply network filtering to views we own, not the shared session's
// dedicated login windows, user images or playback manifests.
const guarded=new Set();
const popupScript=/\/(?:pop[-_]?under|click[-_]?under|ads?[-_]?popup|popup[-_]?ads?|smart[-_]?pop|ads?[-_]?click)(?:[.-](?:min|v?\d+))*\.m?js$/i;
const popupRoute=/^\/(?:pop[-_]?under|click[-_]?under|ads?[-_]?popup|popup[-_]?ads?|smart[-_]?pop|ads?[-_]?click|ads?\/(?:popup|click|redirect))(?:\/|\.(?:php|html?)$|$)/i;
function popupRequest({resourceType,webContentsId,url}){
  if(!guarded.has(webContentsId)||!['script','subFrame','mainFrame'].includes(resourceType))return false;
  try{
    const address=new URL(url);
    return /^https?:$/.test(address.protocol)&&
      (resourceType==='script'?popupScript:popupRoute).test(address.pathname);
  }catch{return false;}
}

// Hide explicit advertising overlays, including ones inserted after load.
// Leave dialogs, age/consent gates, sign-in, and embedded players intact.
const overlay=`
  .ad-popup,.ads-popup,.popup-ad,.popup-ads,.ad-overlay,.ads-overlay,.ad-modal,
  .ad-backdrop,.ad_popup,.popup_ad,.ad_overlay,.popunder,.clickunder,
  #ad-popup,#popup-ad,#ad-overlay,#adPopup,#adOverlay,#popunder,
  [data-ad-popup],[data-ad-overlay],[data-popunder],[data-clickunder],
  [role="dialog"][data-ad-slot],iframe[title="advertisement" i]`;
const protectedUI='form,input,video,audio,[role=alertdialog],[data-paywall],[data-sitekey],.age-gate,.captcha,.login,.consent';
const style=`:is(${overlay}):not(:is(${protectedUI})):not(:has(${protectedUI},iframe:not([title="advertisement" i]))){
  display:none!important; pointer-events:none!important;
}`;

// Serialized into the crawler's isolated world. Click only a visible control
// in a bounded prompt. Never follow a popup link, fill a form or synthesize
// cookies. Keep the click budget in the document, not in the calling scan.
function pagePrompt(origin,approved){
  if(!document.body?.querySelectorAll)return;
  const modal='dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true],.age-gate,[data-age-gate],.modal,.popup,.overlay,.notice-popup,.ad-popup,.ad-overlay,.popup-ad,[data-ad-popup],[data-ad-overlay],[data-consent],.consent';
  const controls='button,[role=button],input[type=button],input[type=submit],a,.close,[data-dismiss],[aria-label="关闭"]';
  const visible=el=>!el.closest('[hidden],[inert],[aria-hidden=true]')&&el.getClientRects().length&&
    el.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const clean=s=>String(s||'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
  const label=el=>clean(el.innerText||el.value||el.getAttribute('aria-label')||el.title);
  const age=/确认年龄|確認年齡|年齡確認|年齢確認|验证年龄|年[龄齡][验驗][证證]|(?:年|已|未|是否)[满滿]1[689]|(?:18|21)[岁歲歳]|ageverification|verifyyourage|areyou(?:over)?18|iam(?:over|under)?18/i;
  const adult=/^(?:我?(?:已(?:年)?|年)[满滿](?:18|十八)(?:周?[岁歲])?(?:[-—·,，]?(?:进入|進入|进入网站|進入網站))?|iam(?:over18|18orolder|18\+)(?:yearsold)?)$/;
  const younger=/^(?:我?未[满滿](?:18|十八)(?:周?[岁歲])?(?:[-—·,，]?(?:退出|离开|離開))?|iamunder18(?:yearsold)?)$/;
  const sensitive='form,input:not([type=button]),select,textarea,iframe,video,audio,[contenteditable=true],[role=checkbox],[role=switch],[data-sitekey],[data-paywall],[data-consent],.captcha,.consent,.login,.paywall';
  const terms=/协议|協議|条款|條款|隐私|隱私|同意|接受|授[权權]|支付|付费|付費|订阅|訂閱|会员|會員|登录|登入|登錄|注册|註冊|验证码|驗證碼|人机|人機|出生|身[份分][证證]|地区|地區|cookie|terms|privacy|agree|consent|captcha|subscribe|payment|signin|login|dateofbirth|verifyyouarehuman/i;
  const safe=el=>el.matches('button,input[type=button],[role=button],.close,[data-dismiss]')&&
    !el.closest('a,form,label,[download],[formaction],[formtarget],[aria-disabled=true],[aria-checked],[aria-pressed],[aria-haspopup],[rel~=sponsored]')&&
    !el.matches(':disabled,[form],[popovertarget]')&&!el.form&&getComputedStyle(el).pointerEvents!=='none';
  const state=globalThis.__lgPrompts??={clicked:new WeakSet(),count:0,declared:false};
  const act=(el,claim=false)=>{
    if(state.count>=3||state.clicked.has(el)||!safe(el)||location.origin!==origin)return;
    state.clicked.add(el);state.count++;
    if(claim)state.declared=true;
    el.click();
    return 'changed';
  };
  const boxes=new Set([...document.querySelectorAll(modal)].filter(visible));
  function blocking(box){
    if(box.matches(':modal,[aria-modal=true]'))return true;
    // A localized cookie footer or a preferences widget must not stop a
    // search. Only infer modality from a viewport-covering layer.
    const rect=box.getBoundingClientRect();
    return getComputedStyle(box).position==='fixed'&&rect.width>=innerWidth*.75&&rect.height>=innerHeight*.65&&
      box.contains(document.elementFromPoint(innerWidth/2,innerHeight/2));
  }
  // Unlabelled overlays sometimes have just two sibling buttons. Never
  // correlate footer text with an unrelated control elsewhere on the page.
  for(const el of document.querySelectorAll('button,[role=button],input[type=button],input[type=submit]')){
    if(!/18|１８|十八/.test(el.textContent||el.value||'')||!adult.test(label(el))||!visible(el)||
      el.closest('footer,nav,article,aside,'+modal))continue;
    let box=el.parentElement;
    for(let i=0;box&&i<4;i++,box=box.parentElement){
      if((box.innerText||'').length>1400)break;
      if([...box.querySelectorAll(controls)].some(b=>younger.test(label(b))&&visible(b))){
        // Include an adjacent disclosure if the controls share a button row.
        const outer=box.parentElement;
        if(outer&&outer!==document.body&&outer.innerText.length<1400&&
          (terms.test(clean(outer.innerText))||outer.querySelector(sensitive)))box=outer;
        boxes.add(box);break;
      }
    }
  }
  for(const box of boxes){
    const copy=clean(box.innerText);
    const buttons=[...box.querySelectorAll(controls)].filter(visible);
    const yes=buttons.find(b=>adult.test(label(b)));
    const no=buttons.find(b=>younger.test(label(b)));
    const ageBox=!!yes||!!no||box.matches('.age-gate,[data-age-gate]')||age.test(copy);
    const advertising=box.matches('[data-ad],.ad,.ads,.ad-popup,.ad-overlay,.popup-ad,[data-ad-popup],[data-ad-overlay]')||
      /^(?:广告|廣告|推广|推廣|advertisement)/.test(copy);
    if(!ageBox&&!advertising&&blocking(box)){
      if(/请(?:先)?完成(?:人机)?验证|請先完成驗證|verifyyouarehuman|人机验证|人機驗證/.test(copy)||
         [...box.querySelectorAll('[data-sitekey],.captcha')].some(visible))return 'verification';
      const region=/(?:选择|選擇|确认|確認)(?:您|你)?(?:的)?(?:所在)?(?:国家|國家|地区|地區|区域|區域)|(?:select|choose)(?:your)?(?:country|region|location)/i.test(copy);
      const consent=/用户协议|使用协议|用戶協議|使用条款|使用條款|隐私政策|隱私政策|cookie|termsofuse|privacypolicy|consent/i.test(copy);
      const choices=[...box.querySelectorAll('select,input[type=radio],input[type=checkbox],[role=checkbox],[role=radio],[role=switch]')].some(visible);
      if(region&&(choices||buttons.length>1)||
         consent&&(choices||buttons.some(b=>/同意|接受|拒绝|拒絕|^(?:accept|reject|agree|decline|iagree)/i.test(label(b)))))return 'choice';
    }
    const protectedBox=box.closest(sensitive)||box.querySelector(sensitive)||terms.test(copy)||
      !!document.querySelector('#challenge-running,#challenge-stage,form#challenge-form,[data-sitekey]:not([hidden])');
    if(protectedBox||copy.length>1400){
      if(ageBox)return 'age';
      continue;
    }
    if(yes&&no&&!advertising){
      if(buttons.length!==2||!safe(yes)||!safe(no)||location.protocol!=='https:'||location.origin!==origin||
         state.declared||terms.test(clean(box.parentElement?.closest(modal)?.innerText)))return 'age';
      if(!approved)return 'declaration';
      return act(yes,true)||'age';
    }
    const close=buttons.find(b=>/^(?:×|✕|✖|关闭(?:广告|公告|弹窗)?|關閉(?:廣告|公告)?|跳过(?:广告)?|略過|稍后再说|下次再说|close(?:ad)?|dismiss|skip(?:ad)?|notnow)$/.test(label(b))&&safe(b));
    if(close&&(advertising||!yes&&!no&&!box.matches('.age-gate,[data-age-gate]'))){
      const changed=act(close);
      if(changed)return changed;
    }
    if(ageBox){
      if(yes||no||box.matches('.age-gate,[data-age-gate]')||/确认年龄|確認年齡|年齡確認|年龄验证|ageverification|verifyyourage|areyou(?:over)?18/.test(copy))return 'age';
      continue;
    }
    if(buttons.length!==1||advertising)continue;
    const b=buttons[0],name=label(b);
    const notice=/^(?:公告|通知|温馨提示|溫馨提示|提示|欢迎|歡迎|notice|welcome)/.test(copy);
    if(/^(?:我知道了|知道了|继续浏览|繼續瀏覽|进入(?:本站|网站|首页|片库)|進入(?:本站|網站|首頁|片庫)|continuebrowsing|entersite|gotit)$/.test(name)||
       notice&&/^(?:进入|進入|确认|確認|确定|確定|ok|enter|continue)$/.test(name)){
      const changed=act(b);
      if(changed)return changed;
    }
  }
}

// Run in an isolated world of the interactive browser only. A real click
// on a same-site link should still follow its normal navigation, even if the
// link targets a new tab. Do not treat scripted window.open as a link click.
function sameTabLinks(hosts){
  window.addEventListener('click',event=>{
    if(!event.isTrusted||event.defaultPrevented||event.button!==0)return;
    const link=event.target.closest?.('a[href]');
    if(!(link instanceof HTMLAnchorElement)||link.hasAttribute('download')||
      link.closest('[rel~=sponsored],[data-ad-slot],[data-ad]'))return;
    const old=link.getAttribute('target');
    if((old||document.querySelector('base[target]')?.target)?.toLowerCase()!=='_blank')return;
    const url=new URL(link.href);
    if(url.username||url.password||url.origin!==location.origin&&
       !(url.protocol==='https:'&&!url.port&&hosts.includes(url.hostname)))return;
    link.target='_self';
    setTimeout(()=>{
      if(link.target!=='_self')return;
      if(old===null)link.removeAttribute('target');else link.target=old;
    },0);
  },true);
}

// A JS search can target a new window. Keep denying the window and only
// return its URL to the foreground search operation for a same-tab GET.
const pending=new WeakMap();
function beginSearch(wc,term){
  pending.set(wc,{source:wc.getURL(),term:String(term||'').trim(),until:Date.now()+3000});
}
// Like JS search forms, poster-only results may publish their destination
// through window.open. The window remains denied. Never accept arbitrary
// redirects or infer a work URL from analytics IDs.
function beginPoster(wc,term){
  const source=wc.getURL();
  if(!searchPage(source,term)||!source.startsWith('https://'))return false;
  pending.set(wc,{source,term,poster:true,until:Date.now()+900});
  return true;
}
// The click can resolve in the renderer before the window-open callback
// arrives in the main process. Wait only within the original poster deadline.
async function waitPoster(wc,signal){
  signal.throwIfAborted();
  const p=pending.get(wc);
  if(!p?.poster||p.url||wc.isDestroyed()||wc.getURL()!==p.source)return;
  const remaining=p.until-Date.now();
  if(remaining<=0)return;
  await new Promise(resolve=>{
    const timer=setTimeout(done,remaining);
    function done(){
      clearTimeout(timer);
      signal.removeEventListener('abort',done);
      wc.removeListener('destroyed',done);
      delete p.ready;
      resolve();
    }
    p.ready=done;
    wc.once('destroyed',done);
    signal.addEventListener('abort',done,{once:true});
  });
  signal.throwIfAborted();
  // Distinguish an inert tile from an attempted, rejected navigation.
  return !p.attempted&&pending.get(wc)===p&&!wc.isDestroyed()&&wc.getURL()===p.source;
}
function takeSearch(wc,outcome){
  const p=pending.get(wc);
  // Do not reuse a rejected URL or carry a click across documents. Only the
  // fact that a single, non-sensitive same-origin tile failed may be used.
  if(outcome&&p?.poster&&p.skippable&&!p.url&&!wc.isDestroyed?.()&&p.source===wc.getURL())
    outcome.skippable=true;
  pending.delete(wc);
  p?.ready?.();
  return p&&!wc.isDestroyed?.()&&p.source===wc.getURL()?p.url:undefined;
}
function rememberSearch(wc,details){
  const p=pending.get(wc);
  if(p?.poster){
    p.multiple=!!p.attempted;
    p.attempted=true;p.skippable=false;
  }
  if(!p?.term||p.url||Date.now()>p.until||details.postBody||wc.getURL()!==p.source)return;
  try{
    const u=new URL(details.url);
    if(u.origin!==new URL(p.source).origin||!/^https?:$/.test(u.protocol)||u.username||u.password||u.hash||
        u.href.length>4096||u.href===p.source)return;
    if(p.poster){
      const site=platformConfig(officialSite(p.source));
      if(!u.search&&site?.workHosts.includes(u.hostname)&&new RegExp(site.work,site.workFlags).test(u.pathname)){
        p.url=u.href;
        p.ready?.();
      }else if(!p.multiple&&u.protocol==='https:'&&site?.workHosts.includes(u.hostname)&&
          !/%|\\/.test(u.pathname)&&!/(?:login|sign[-_]?in|sign[-_]?out|logout|oauth|auth|verify|captcha|challenge|consent|account|register|subscribe|checkout|payment|paywall|\/pay\b|\/vip\b|access)/i.test(u.pathname)&&
          [...u.searchParams].every(([k,v])=>/^(?:src|source|from|ref|spm|utm_\w+|campaign|channel|ptag|share|platform|scene|t)$/i.test(k)&&/^[\w.-]{1,96}$/.test(v))){
        p.skippable=true;
      }
      return;
    }
    const path=u.pathname.split('/').slice(1).map(decodeURIComponent);
    const query=[...u.searchParams];
    if(path.length>1&&/^[a-z]{2}(?:-[a-z]{2})?$/i.test(path[0]))path.shift();
    if(!/^(?:search|find|lookup|query|sousuo|vodsearch)(?:\.(?:php|html?|aspx?))?$/i.test(path[0]))return;
    // Some search forms append category filters to a path segment.
    // Accept only passive, short filter values. Never follow a redirect target.
    const segment=path[1]||'';
    const pathMatch=segment===p.term||segment.startsWith(p.term+'&')&&
      /^(?:&(?:type|category|parent|sort|order|page)=[\w-]{0,32}){1,4}$/i.test(segment.slice(p.term.length));
    const terms=query.filter(([k])=>/^(?:q|s|wd|kw|keywords?|query|term|word)$/i.test(k));
    if(query.length>5||new Set(query.map(([k])=>k.toLowerCase())).size!==query.length||
       query.some(([key,value])=>key!==terms[0]?.[0]&&
         (!/^(?:type|category|parent|sort|order|page|lang)$/i.test(key)||!/^[\w-]{0,32}$/.test(value))))return;
    if((path.length===2||path.length===3&&path[2]==='')&&pathMatch&&!terms.length||
       (path.length===1||path.length===2&&!segment)&&terms.length===1&&terms[0][1]===p.term)
      p.url=u.href;
  }catch{}
}
// The isolated world sees the real hit target. No page message, global
// function in the site's world, or last mouse-down can authorize navigation.
function playerClick(){
  return new Promise(resolve=>{
    const abort=new AbortController(),options={capture:true,signal:abort.signal};
    const finish=url=>{abort.abort();resolve(url);};
    const click=event=>{
      if(!event.isTrusted||event.button!==0||event.defaultPrevented)return;
      globalThis.__lgCardUntil=0;
      globalThis.__lgRate=null;
      globalThis.__lgQuality=null;
      const target=event.composedPath().find(node=>node?.closest);
      if(!target||!target.checkVisibility({opacityProperty:true,visibilityProperty:true})||
         target.closest('[download],[rel~=sponsored],.ad,.ads,.advertisement,[data-ad],[data-sponsored],[data-ad-slot],[data-ad-popup],[data-ad-overlay]'))return;
      // A quality entry is a player command, never permission to open a
      // recommendation. Let the site's own change handler run in this guest.
      const menu=target.closest('[class*="quality-menu" i],[data-quality-menu],[class*="quality-list" i],[role=listbox][aria-label*="画质"]');
      if(menu){
        const choice=target.closest('li,button,a,[role=option],[role=menuitemradio],[data-quality]');
        if(target.closest('a[href]'))event.preventDefault();
        if(!choice)return;
        const videos=[...choice.ownerDocument.querySelectorAll('video')].filter(v=>v.readyState>=1&&v.clientWidth&&v.clientHeight&&v.checkVisibility());
        if(videos.length!==1)return;
        const video=videos[0],text=choice.textContent.trim();
        const locked='[disabled],[aria-disabled=true],[class*="vip" i],[class*="login" i],[data-paywall],[data-locked=true],[class*="premium" i],[class*="locked" i]';
        const blocked=choice.matches(locked)||!!choice.querySelector(locked)||/会员|登录|付费|购买|解锁|VIP|premium/i.test(text);
        const height=/^(自动|auto)/i.test(text)?0:Number(text.match(/(?:^|\D)(360|480|540|720|1080|1440|2160)\s*p/i)?.[1]);
        if(Number.isInteger(height)){
          if(!blocked)video.setAttribute('data-lg-manual-quality','');
          const playing=!video.paused;
          globalThis.__lgQuality={until:performance.now()+800,height,blocked,time:video.currentTime,volume:video.volume,rate:video.playbackRate,
            resume(){if(playing&&video.paused&&!video.ended&&video.isConnected)void video.play().catch(()=>{});}};
        }
        return;
      }
      // A few embeds translate a rate choice into a popup and pause the
      // movie. Remember only an explicit, enabled speed on the visible player.
      const option=target.closest('li,button,[role=option],[role=menuitemradio]');
      if(option&&option.closest('[class*="playbackrate" i],[class*="playback-rate" i],[class*="speed-menu" i],[data-speed-menu]')&&
         !option.closest('a,form,[aria-disabled=true],[disabled],[data-paywall],[data-locked=true],[class*="premium" i],[class*="locked" i]')){
        const match=option.textContent.trim().match(/^(\d(?:\.\d{1,2})?)\s*(?:[x×]|倍速?)$/i);
        const rate=Number(match?.[1]);
        const videos=[...option.ownerDocument.querySelectorAll('video')].filter(v=>v.readyState>=1&&v.clientWidth&&v.clientHeight&&v.checkVisibility());
        if(rate>=.25&&rate<=4&&videos.length===1){
          const video=videos[0],playing=!video.paused;
          globalThis.__lgRate={until:performance.now()+500,apply(){
            if(!video.isConnected||video.ended)return;
            video.playbackRate=rate;
            if(playing&&video.paused)void video.play().catch(()=>{});
          }};
          return;
        }
      }
      const related=target.closest('[class*="recommend" i],[class*="related" i],[class*="up-next" i],'+
        '[class*="ending-panel" i],[class*="ending-wrap" i],[class*="endcard" i],[class*="video-card" i],[data-recommendation]');
      const anchor=target.closest('a[href]');
      const href=anchor?.getAttribute('href')?.trim();
      if(!href||href.startsWith('#')||/^javascript:/i.test(href)){
        // Some recommendation cards have no href and use a click handler
        // to open the work. Only a media route may consume this one shot.
        if(related)globalThis.__lgCardUntil=performance.now()+500;
        return;
      }
      const dest=anchor.target||anchor.ownerDocument.querySelector('base[target]')?.target;
      if(!related&&(!dest||/^_self$/i.test(dest))&&anchor.origin===location.origin)return;
      if(!/^https?:\/\//i.test(anchor.href)||anchor.href.length>4096)return;
      event.preventDefault();
      finish(anchor.href);
    };
    window.addEventListener('pagehide',()=>finish(null),options);
    window.addEventListener('click',click,options);
    // Only follow the primary same-origin player, never arbitrary ad frames.
    let doc=document;
    for(let i=0;i<3;i++){
      const frame=doc.querySelector('iframe[data-lg-primary],.player iframe[allowfullscreen],#player iframe[allowfullscreen],iframe[src*="/embed/"],iframe[src*="/player/"]');
      if(!frame||frame.closest('.ad,.ads,[data-ad],[data-sponsored],aside,nav'))break;
      const child=frame.contentDocument;
      if(!child)break;
      child.addEventListener('click',click,options);
      doc=child;
    }
  });
}

// A registered embed can live on a different host than its original work.
// Its allowed first-party destinations come from the packaged binding only.
function playerLinks(wc,source,page,current,follow,quality){
  const {origin,pathname}=new URL(source);
  const site=platformConfig(officialSite(page))||
    Object.values(require('../search/site-config.cjs').platforms).find(p=>p.embed?.url===origin+pathname);
  const allowed=value=>{
    if(typeof value!=='string'||value.length>4096)return;
    let url;
    try{url=new URL(value);}catch{return;}
    if(!withinSite(origin,url)&&!(site&&withinSite(site.home,url))&&
       !(site?.authorOrigin&&site.authorOrigin===url.origin&&withinSite(url.origin,url)))return;
    if(popupRoute.test(url.pathname)||/\/(?:redirect|logout|signout|go|jump|out|download)(?:\/|\.|$)/i.test(url.pathname)||
       [...url.searchParams.keys()].some(key=>/^(?:redirect(?:_uri)?|next|url|target|goto|return|callback)$/i.test(key)))return;
    return url;
  };
  const execute=code=>wc.executeJavaScriptInIsolatedWorld(1031,[{code}]);
  async function listen(){
    const code='('+playerClick.toString()+')()';
    while(current()){
      const value=await execute(code);
      if(!current()||typeof value!=='string')return;
      const url=allowed(value);
      if(url)follow(url.href);
    }
  }
  void listen().catch(()=>{});
  return async details=>{
    if(!current()||details.postBody)return;
    const url=allowed(details.url);
    if(!url)return;
    // An href-less card cannot authorize a generic site action, a redirect
    // or a different domain. Require a known work path or a video permalink.
    const work=site?.work&&site.workHosts.includes(url.hostname)
      ?new RegExp(site.work,site.workFlags||'').test(url.pathname)
      :/\/(?:watch|play|video|movies?|episode|vodplay|vplay|film|voddetail)[/_-][\w%]/i.test(url.pathname);
    const trusted=await execute(`(()=>{
      const choice=globalThis.__lgQuality;
      if(choice&&performance.now()<=choice.until){
        globalThis.__lgQuality=null;
        choice.resume();
        return {height:choice.height,time:choice.time,blocked:choice.blocked,volume:choice.volume,rate:choice.rate};
      }
      if(!${!!work})return false;
      const until=globalThis.__lgCardUntil,rate=globalThis.__lgRate;
      globalThis.__lgCardUntil=0;
      globalThis.__lgRate=null;
      if(rate&&performance.now()<=rate.until){rate.apply();return false;}
      return performance.now()<=until;
    })()`);
    if(!current())return;
    if(trusted===true)follow(url.href);
    else if(trusted||work)await quality?.(trusted||null);
  };
}

function protectView(wc,browse=false,onDenied){
  wc.setWindowOpenHandler(details=>{
    if(onDenied)onDenied(details);
    else if(!browse)rememberSearch(wc,details);
    return {action:'deny'};
  });
  const id=wc.id;
  if(Number.isInteger(id)){
    guarded.add(id);
    wc.once('destroyed',()=>guarded.delete(id));
  }
  wc.on('dom-ready',()=>{
    if(wc.isDestroyed()||!/^https?:\/\//i.test(wc.getURL()))return;
    if(wc.insertCSS)void wc.insertCSS(style,{cssOrigin:'user'}).catch(()=>{});
    if(browse){
      const hosts=platformConfig(officialSite(wc.getURL()))?.hosts||[];
      const code='('+sameTabLinks.toString()+')('+JSON.stringify(hosts)+')';
      void wc.executeJavaScriptInIsolatedWorld(1030,[{code}]).catch(()=>{});
    }
  });
}
module.exports={pagePrompt,protectView,popupRequest,frameBudget,beginSearch,beginPoster,waitPoster,takeSearch,playerLinks};
