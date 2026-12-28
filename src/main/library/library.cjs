'use strict';
const { randomUUID } = require('node:crypto');
const {services,registeredAlias,trustedAdapter}=require('../search/site-config.cjs');
const {platformConfig,officialSite,officialSearch,withinSite}=require('../search/platforms.cjs');
const {loginSite}=require('../browser/login-config.cjs');

function web(value, base) {
  try {
    const u = new URL(value, base);
    if (/^https?:$/.test(u.protocol) && !u.username && !u.password) return u.href;
  } catch {}
  return '';
}
function words(list) {
  return [...new Set((Array.isArray(list) ? list : String(list || '').split(/[,，\n]/))
    .map(x => String(x || '').trim()).filter(Boolean))];
}
const normalize = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s_\-·.]+/g, '');
function magnetId(uri) {
  if (!/^magnet:\?/i.test(uri)) return '';
  const hash = /(?:[?&]xt=urn:btih:)([\da-f]{40}|[a-z2-7]{32})(?=&|$)/i.exec(uri)?.[1];
  if (!hash) return '';
  if (hash.length === 40) return hash.toLowerCase();
  const bits = [...hash.toUpperCase()].map(c => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')).join('');
  return bits.match(/.{8}/g).map(x => parseInt(x,2).toString(16).padStart(2,'0')).join('');
}
function validArchive(origin){
  return services.archive.origin===origin||services.archive.digest===require('../extensions/extension-package.cjs').fingerprint(origin);
}
function validateSites(input, ids) {
  if (!Array.isArray(input)) throw Error('网站库格式无效');
  return input.map(s => {
    const url = web(s.url);
    const name = String(s.name || '').trim();
    if (!url || !name || !s.profiles?.length) throw Error('请填写网站名称、完整网址和采集方案');
    const adapter=trustedAdapter(s);
    const profiles = s.profiles.map(p => {
      const search = String(p.search || '').trim();
      if (search && (!search.includes('{q}') || (!withinSite(new URL(url).origin,web(search,url))&&!registeredAlias(url,web(search,url)))))
        throw Error(name+' 的搜索地址应包含 {q} 且属于同一网站，例如 /search?q={q}');
      const recent = String(p.recent || '').trim();
      if (recent && (recent.length>4096 || recent.includes('{q}') || !web(recent,url) ||
          new URL(recent,url).origin!==new URL(url).origin))
        throw Error(name+' 的最近更新地址应属于同一网站且不含 {q}，例如 /latest');
      const templates = words(p.templates).filter(id=>ids.includes(id));
      if (!templates.length) throw Error('请至少选择一个采集模板');
      const api=templates.filter(t=>t==='archive'||t==='peertube');
      if(api.length>1)throw Error('同一采集方案只能选择一个接口');
      if(api.length&&!search)throw Error('接口方案需要搜索地址，请使用内置方案');
      if(api.length&&new URL(search,url).origin!==new URL(url).origin)throw Error('接口地址应属于同一网站');
      if(api.includes('archive')&&services.archive&&!validArchive(new URL(url).origin))throw Error('请使用已配置的开放影片索引地址');
      return {
        id: String(p.id || randomUUID()), name: String(p.name || '默认方案').trim(), enabled:p.enabled!==false,
        search, recent, templates, include:words(p.include), exclude:words(p.exclude),
        ...(typeof p.autoRules==='boolean'&&{autoRules:p.autoRules}),
        selectors:Object.fromEntries(['card','link','title','image','next','magnet'].map(k=>[k,String(p.selectors?.[k]||'').trim()])),
        wait:Math.min(15000,Math.max(0,Number(p.wait??1000)||0))
      };
    });
    const group=typeof s.group==='string'?s.group.trim().replace(/\s+/g,' ').slice(0,32):'';
    // A profile can predate the optional adapter. Retain its known login
    // endpoint without allowing a navigation or a probe during validation.
    const login=web(s.loginUrl,url);
    const base=registeredAlias(url,login,true)?new URL(login).origin:url;
    const loginUrl=s.loginUrl?loginSite(base,s.loginUrl).loginUrl:'';
    return {id:String(s.id||randomUUID()), name, url, enabled:s.enabled!==false, profiles,...(group&&{group}),...(adapter&&{adapter}),
      ...(s.private===true&&{private:true}),...(loginUrl&&{loginUrl})};
  });
}
function requestUrl(site, p, keyword, recent=false) {
  if(recent&&!p.templates?.some(id=>id==='archive'||id==='peertube'))return p.recent?web(p.recent,site.url):site.url;
  const search=p.search||officialSearch(officialSite(site.url));
  if(search&&!withinSite(new URL(site.url).origin,web(search,site.url)))return site.url;
  return search ? web(search.replaceAll('{q}',encodeURIComponent(keyword)),site.url) : site.url;
}

// Only explicit file extensions are sent to the video player. A web page
// containing a media URL in its query string is still a page.
function streamList(streams=[]) {
  const unique=new Map();
  for(const stream of streams){
    if(typeof stream?.url!=='string'||stream.url.length>8192||!/^(?:page|video|hls)$/.test(stream.type))continue;
    const url=web(stream.url);
    if(!url)continue;
    const path=new URL(url).pathname;
    const type=/\.m3u8$/i.test(path)?'hls':/\.(mp4|webm|m4v|mkv)$/i.test(path)?'video':'page';
    if(type==='page'&&stream.type!=='page')continue;
    const name=String(stream.name||'').trim().slice(0,100)||(type==='page'?'播放页':type==='hls'?'HLS':'视频');
    const existing=unique.get(url);
    if(existing){
      if(type==='page'&&stream.embedded===true)existing.embedded=true;
      const episode=/第\s*\d+\s*[集话話期回]|\b(?:ep|episode)\.?\s*\d+\b/i;
      if(episode.test(name)&&!episode.test(existing.name))existing.name=name;
      continue;
    }
    unique.set(url,{url,name,type,...(type==='page'&&stream.embedded===true&&{embedded:true})});
    if(unique.size===120)break;
  }
  return [...unique.values()].sort((a,b)=>(a.type==='page')-(b.type==='page'));
}
function merge(a,b) {
  for (const k of ['title','code','region','date','duration','series','cover','url']) if(!a[k]) a[k]=b[k]||'';
  if(typeof b.author==='string'&&b.author.trim()&&(!a.author||b.author===a.author)){
    a.author=b.author;
    if(b.authorId && !a.authorId){
      a.authorId=b.authorId;
      if(web(b.authorUrl))a.authorUrl=b.authorUrl;
    }
  }
  if(b.updatedAt&&(!a.updatedAt||Date.parse(b.updatedAt)>Date.parse(a.updatedAt)))a.updatedAt=b.updatedAt;
  for (const k of ['tags','actors','images']) a[k]=words([...(a[k]||[]),...(b[k]||[])]);
  if(b.contentTypes?.length)a.contentTypes=words([...(a.contentTypes||[]),...b.contentTypes]).filter(v=>['视频','漫画','小说'].includes(v));
  if(b.torrents?.length)a.torrents=words([...(a.torrents||[]),...b.torrents]).filter(v=>web(v)&&v.length<=8192).slice(0,100);
  if(b.accessNote)a.accessNote=b.accessNote;
  if(b.warnings?.length&&a.warnings!==b.warnings)a.warnings=[...(a.warnings||[]),...b.warnings];
  a.thumbnails={...a.thumbnails,...b.thumbnails};
  a.alternateCovers=[...new Set([...(a.alternateCovers||[]),b.cover,...(b.alternateCovers||[])])]
    .filter(u=>u && u!==a.cover && web(u)).slice(0,4);
  a.images=a.images.filter(u=>u!==a.cover&&u!==a.thumbnails[a.cover]).slice(0,80);
  a.streams=streamList([...(a.streams||[]),...(b.streams||[])]);
  a.shares||=[];
  for(const s of b.shares||[]){
    if(!web(s.url)||s.url.length>8192)continue;
    const old=a.shares.find(v=>v.url===s.url);
    if(!old && a.shares.length<100)a.shares.push({...s});
    else if(old && !old.code && s.code)old.code=s.code;
  }
  for (const src of b.sources||[]) if(!a.sources.some(s=>s.url===src.url && s.name===src.name)) a.sources.push(src);
  const seen=new Map(a.magnets.map(m=>[magnetId(m.uri),m]));
  for(const m of b.magnets||[]) {
    const hash=magnetId(m.uri);
    if(!hash) continue;
    const old=seen.get(hash);
    if(!old) { const copy={...m};a.magnets.push(copy);seen.set(hash,copy); }
    else {
      if(!old.size&&m.size)old.size=m.size;
      // A second listing of the same BTIH can supply additional trackers.
      // Player transport validation still applies to each address at playback.
      if(old.uri!==m.uri&&/[?&]tr=/i.test(m.uri)){
        const trackers=new Set(new URLSearchParams(old.uri.slice(8)).getAll('tr'));
        for(const tr of new URLSearchParams(m.uri.slice(8)).getAll('tr')){
          if(trackers.size>=20)break;
          if(!tr||trackers.has(tr))continue;
          const suffix='&tr='+encodeURIComponent(tr);
          if(old.uri.length+suffix.length<=8192){old.uri+=suffix;trackers.add(tr);}
        }
      }
    }
  }
  return a;
}
// Allow punctuation and a small omitted phrase in a title, but never turn a
// product number or an actor name into an approximate match.
function approximate(value,key) {
  if(key.length<3 || /\d/.test(key))return false;
  for(let start=value.indexOf(key[0]);start!==-1;start=value.indexOf(key[0],start+1)){
    let pos=start+1, i=1;
    // No more than two skipped characters in the entire match.
    while(i<key.length && pos<value.length && pos-start-i<=2) {
      if(value[pos]===key[i])i++;
      pos++;
    }
    if(i===key.length)return true;
  }
  return false;
}
// Smaller ranks win. Infinity means data does not yet match all the terms.
// Build the query once per results batch, not inside the sort comparator.
function relevance(opts) {
  const compact=s=>s.replace(/\p{P}/gu,'');
  const terms=String(opts.recent?'':opts.keyword||'').split(/\s+/).map(normalize).filter(Boolean);
  const phrase=terms.join(''),plain=compact(phrase);
  const genre=normalize(opts.genre),region=normalize(opts.region);
  const allow=field=>!opts.field||opts.field==='all'||opts.field===field;
  const title=allow('title');
  return (item,group=[item])=>{
    const titles=group.map(i=>normalize(i.title));
    const tags=(item.tags||[]).map(normalize);
    if(genre&&![...tags,...titles].some(s=>s.includes(genre)))return Infinity;
    if(region&&![...group.map(i=>normalize(i.region)),...tags,...titles].some(s=>s.includes(region)))return Infinity;
    if(!terms.length)return 0;
    const names=title?titles.map(compact):[];
    const codes=title?group.map(i=>normalize(i.code)):[];
    if((plain&&names.includes(plain))||codes.includes(phrase))return 0;
    if((plain&&names.some(s=>s.startsWith(plain)))||codes.some(s=>s.startsWith(phrase)))return 1;
    if((plain&&names.some(s=>s.includes(plain)))||codes.some(s=>s.includes(phrase)))return 2;

    const actors=allow('actor')?(item.actors||[]).map(normalize):[];
    const authors=allow('author')?group.map(i=>normalize(i.author)).filter(Boolean):[];
    const series=allow('series')?group.map(i=>normalize(i.series)):[];
    function score(term){
      const word=compact(term);
      if(title){
        if((word&&names.some(s=>s.includes(word)))||codes.some(s=>s.includes(term)))return 3;
        if(names.some(s=>approximate(s,word)))return 4;
      }
      if(actors.includes(term)||authors.includes(term))return 5;
      if(actors.some(s=>s.includes(term))||authors.some(s=>s.includes(term)))return 6;
      if(series.includes(term))return 7;
      if(series.some(s=>s.includes(term)))return 8;
      if(allow('genre')&&tags.some(s=>s.includes(term)))return 9;
      return Infinity;
    }
    // Resolve mixed searches by the weakest term first, then the other hits.
    let worst=0,total=0;
    for(const term of terms){
      const n=score(term);
      if(n===Infinity){
        // Official search can match subtitles or cast absent from a card.
        // Keep such results behind local hits in the general search only.
        if((!opts.field||opts.field==='all')&&!opts.similar&&group.some(i=>i.searchHit))return Number.MAX_SAFE_INTEGER;
        return n;
      }
      worst=Math.max(worst,n);total+=n;
    }
    return worst*10*terms.length+total;
  };
}
function matches(item, opts, group) {
  return relevance(opts)(item,group)!==Infinity;
}
function pageKey(url) {
  const u=new URL(url);
  // Signatures and timestamps can rotate on every search. Use the work's
  // identity to group results, retaining the complete original URL for clicks.
  const platform=platformConfig(officialSite(u));
  if(platform?.signedLink?.path===u.pathname&&platform.home===u.origin){
    const ids=platform.signedLink.ids.map(k=>[k,u.searchParams.get(k)||'']);
    if(ids.some(([,id])=>id&&id!=='0')&&ids.every(([,id])=>/^[\w+\/=-]{0,128}$/.test(id))){
      const query=new URLSearchParams(ids);
      query.sort();
      return u.origin+u.pathname+'?'+query;
    }
  }
  if(!/^#[!/]/.test(u.hash))u.hash='';
  for(const name of [...u.searchParams.keys()])if(/^utm_/i.test(name))u.searchParams.delete(name);
  u.searchParams.sort();
  return u.href;
}
function grouped(items,identities) {
  // A late result can join two existing groups through its code and BTIH.
  // Resolve the connected components before merging, retaining first-seen order.
  const owner=new Map(), parent=items.map((_,i)=>i);
  function root(i) {
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}
    return i;
  }
  items.forEach((item,index)=>{
    let keys=identities?.get(item);
    if(!keys){
      keys=item.magnets.map(m=>magnetId(m.uri)).filter(Boolean);
      for(const stream of streamList(item.streams))keys.push('stream:'+pageKey(stream.url));
      const code=normalize(item.code);
      // A restriction belongs to its own source. Matching a catalogue code
      // alone must not lock an independent player returned by another site.
      // Exact page, stream and magnet identities still preserve restrictions.
      if(code && code!=='未知番号')keys.push((item.accessNote?'restricted-code:':'code:')+code);
      if(!item.directRow&&web(item.url))keys.push('page:'+pageKey(item.url));
      // Completed rows from the search cursor keep their page, streams and
      // restrictions. Index small identities only; groups themselves must be
      // rebuilt so that a late source can still join two existing results.
      if(identities&&item.done&&keys.length<=6&&keys.every(k=>k.length<=512))
        identities.set(item,keys);
    }
    for(const key of keys) {
      if(!owner.has(key))owner.set(key,index);
      else {
        const a=root(owner.get(key)),b=root(index);
        parent[Math.max(a,b)]=Math.min(a,b);
      }
    }
  });
  const groups=new Map();
  items.forEach((item,i)=>{
    const key=root(i);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(item);
  });
  return groups.values();
}
function prioritize(items,opts={},scores) {
  const priority=typeof opts==='string'?opts:opts.priority;
  if(opts.recent||priority==='recent') {
    const date=i=>{const time=Date.parse(opts.recent&&i.updatedAt||i.date);return Number.isFinite(time)?time:-Infinity;};
    items.sort((a,b)=>date(b)-date(a));
  } else if(priority==='small') {
    const min=i=>Math.min(Infinity,...i.magnets.map(m=>m.size||Infinity));
    items.sort((a,b)=>min(a)-min(b));
  } else if((!priority||priority==='auto')&&!opts.similar&&opts.keyword){
    if(!scores){
      // A list can omit actors and tags. Prefer known matches when the
      // budget is tight, leaving unknowns in the queue for detail reads.
      const rank=relevance({field:opts.field,keyword:opts.keyword});
      scores=new Map(items.map(item=>[item,rank(item)]));
    }
    items.sort((a,b)=>{
      const x=scores.get(a),y=scores.get(b);
      return x===y?0:x-y;
    });
  }
}
function collect(items,opts,partial=false,identities) {
  const filtered=[],rank=relevance(opts),scores=new Map();
  const candidates=partial?items:items.filter(i=>i.done);
  for(const group of opts.dedupe?grouped(candidates,identities):candidates.map(i=>[i])) {
    const out={...group[0],tags:[],actors:[],images:[],magnets:[],shares:[],streams:[],sources:[],done:group.every(i=>i.done)};
    for(const item of group)merge(out,item);
    if(group.length>1){
      // Keep the stable card ID and its full provenance, but an unplayable
      // catalogue entry is not the referring page of another site's stream.
      if(!out.accessNote&&!group[0].streams?.length){
        const owner=group.find(i=>i.streams?.length&&web(i.url)&&!i.accessNote);
        if(owner){
          out.url=owner.url;
          out.directRow=!!owner.directRow;
          if(owner.official)out.official=owner.official;
          else delete out.official;
          if(owner.duration)out.duration=owner.duration;
        }
      }
      const owners=new Map();
      for(const item of group)for(const tag of item.tags||[]){
        const siteId=item.sources?.[0]?.siteId;
        if(siteId&&!owners.has(tag))owners.set(tag,siteId);
      }
      if(owners.size)out.tagOrigins=Object.fromEntries(owners);
    }
    const score=rank(out,group);
    if((partial&&!out.done)||score!==Infinity){
      if(opts.includeRank&&Number.isFinite(score))out.matchRank=score;
      scores.set(out,score);
      filtered.push(out);
    }
  }
  prioritize(filtered,opts,scores);
  return filtered.slice(0,opts.max);
}
module.exports={web,words,magnetId,validateSites,requestUrl,streamList,merge,matches,collect,prioritize,pageKey};
