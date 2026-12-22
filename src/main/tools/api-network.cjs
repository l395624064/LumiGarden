'use strict';
const https=require('node:https'),dns=require('node:dns'),net=require('node:net');
const {createHash}=require('node:crypto');
const {setTimeout:wait}=require('node:timers/promises');
function publicLink(raw,source=false){
 try{
  if(typeof raw!=='string'||raw.length>4096)return '';
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.port||u.username||u.password||!u.hostname.includes('.')||
    net.isIP(u.hostname)||/\.(?:localhost|local|internal|lan)$/.test(u.hostname))return '';
  u.hash='';
  if(source)for(const k of [...u.searchParams.keys()]){
    if(/token|secret|password|signature|cookie|session|credential|access.?key|auth|ticket|^sig$|^key$|^x-amz-/i.test(k))return '';
    if(/^(utm_|spm|from$|ref$|tracking|share_source|fbclid)/i.test(k))u.searchParams.delete(k);
  }
  return u.href;
 }catch{return '';}
}
// Only direct HTTPS, pinned to a public IPv4 for this connection. No browser session.
function publicAddress(address){
 if(net.isIP(address)!==4)return false;
 const [a,b,c]=address.split('.').map(Number);
 return !([0,10,127].includes(a)||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||
  a===192&&(b===168||b===0||b===88&&c===99)||a===100&&b>=64&&b<=127||
  a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113);
}
function domainAllowed(name,domains=[]){
 return domains.some(h=>name===h||name.endsWith('.'+h));
}
// Only the approved pack's own HTTPS endpoint and declared CDN domains can use
// the proxy's synthetic DNS addresses. A literal address or private LAN never can.
function proxyAnswer(ip,host,domains){
 return net.isIPv4(ip)&&/^198\.(18|19)\./.test(ip)&&domainAllowed(host,domains);
}
function transport(address,{signal,body,headers={},redirects=0,proxyDomains=[]}={}){
 const url=publicLink(address);
 if(!url)throw Error('资源地址不受支持');
 return new Promise((resolve,reject)=>{
  const req=https.request(url,{method:body?'POST':'GET',agent:false,family:4,signal,
   headers:{'user-agent':'LumiGarden/2.0 Desktop',...headers,...body&&{'content-length':body.length}},
   lookup(host,opts,done){dns.lookup(host,{family:4,all:true},(error,rows)=>{
    const address=(rows?.find(r=>publicAddress(r.address))||rows?.find(r=>proxyAnswer(r.address,host,proxyDomains)))?.address;
    if(!address)return done(Error('无法访问此服务'));
    if(opts.all)return done(null,[{address,family:4}]);done(null,address,4);
   });}},res=>{
    if(redirects>0&&!body&&res.statusCode>=300&&res.statusCode<400&&res.headers.location){
     res.destroy();try{resolve(transport(new URL(res.headers.location,url).href,{signal,redirects:redirects-1,proxyDomains}));}catch{reject(Error('地址不可用'));}return;
    }
    if(res.statusCode!==200&&!(headers.range&&res.statusCode===206)){res.destroy();reject(Error('HTTP '+res.statusCode));return;}
    resolve(res);
   });
  req.setTimeout(20000,()=>req.destroy(Error('服务超时')));
  req.on('error',()=>reject(Error('服务连接失败')));req.end(body);
 });
}
async function take(res,max){
 const chunks=[];let length=0;
 for await(const part of res){length+=part.length;if(length>max)throw Error('资源过大');chunks.push(part);}
 return Buffer.concat(chunks);
}
const field=(row,key)=>key===''?row:key?.split('.').reduce((p,k)=>p!=null&&Object.hasOwn(p,k)?p[k]:undefined,row);
const str=x=>['string','number'].includes(typeof x)?String(x).replace(/<[^>]{0,250}>|[\p{Cc}]/gu,' ').trim().slice(0,160):'';
const tagsOf=(words)=>[...new Set(words.flatMap(t=>str(t).split(/[·|｜_\s,，。/【】()（）-]+/u)).filter(s=>s.length>1&&s.length<24))].slice(0,8);
function eligible(s,input){
 if(!input.url)return true;
 const normalized=publicLink(input.url,true);
 if(!normalized)return false;
 const src=new URL(normalized);
 if(s.hosts&&!s.hosts.includes(src.hostname))return false;
 if(!routeFor(s,src)||s.route?.firstOnly&&input.episode!=null&&input.episode!==1)return false;
 if(!s.routes)return true;
 if(src.search||input.episode!=null)return false;
 const parts=src.pathname.replace(/^\//,'').replace(/\/$/,'').split('/');
 const id=parts.pop();
 return s.routes.some(r=>r.host===src.hostname&&parts.join('/')===r.path&&
   id.length>=r.min&&id.length<=r.max&&(r.numeric?/^\d+$/:/^[a-zA-Z0-9_-]+$/).test(id));
}
function routeFor(s,src){
 if(!s.route)return true;
 const parts=src.pathname.split('/').filter(Boolean),p=src.searchParams.getAll(s.episodeKey||'p');
 if(parts.length!==2||parts[0]!==s.route.prefix||!parts[1].startsWith(s.route.starts)||parts[1].length!==s.route.length||!/^\w+$/.test(parts[1]))return false;
 if(p.length>1||p.length&&!/^[1-9]\d{0,4}$/.test(p[0])||s.route.firstOnly&&p.length&&p[0]!=='1')return false;
 return [...src.searchParams.keys()].every(k=>k===(s.episodeKey||'p'));
}
// Data-only vocabulary belongs to the text pack. A named title must not
// turn into a different query simply because it contains one or two nouns.
function sceneTerms(text,dictionary){
 if(!dictionary||typeof text!=='string'||text.length<8||/[《》]/.test(text))return;
 const words=dictionary.map(group=>{
  for(const [key,english] of Object.entries(group))if(key.split('|').some(term=>text.includes(term)))return english;
  return '';
 });
 if(!words[0]||!words[1]&&!words[2]||words.filter(Boolean).length<3)return;
 return {full:words.filter(Boolean).join(' '),basic:words.slice(0,3).filter(Boolean).join(' ')};
}
// The provider's API credentials must never travel to a media host or a redirected URL.
function mediaHeaders(raw){
 const headers={};
 if(raw&&typeof raw==='object')for(const [name,val] of Object.entries(raw)){
  if(!/^(?:user-agent|origin|referer|accept|accept-language)$/i.test(name)||typeof val!=='string'||val.length>1024||/[^\x20-\x7e]/.test(val))continue;
  if(val&&/^(origin|referer)$/i.test(name)&&!publicLink(val,true))continue;
  headers[name.toLowerCase()]=val;
 }
 return headers;
}
function snapOptions(rows,s){
 const result=[],seen=new Set();
 if(!Array.isArray(rows))return result;
 for(const row of rows.slice(0,8)){
  if(row?.media_type!=='video')continue;
  for(const v of [row,...Array.isArray(row.variants)?row.variants.slice(0,20):[]]){
   const url=publicLink(v?.video_url||v?.resource_url),audioUrl=publicLink(v?.audio_url);
   if(!url||seen.has(url)||v.audio_url&&!audioUrl||/\.(m3u8|mpd|ts|m4s|html?)$/i.test(new URL(url).pathname))continue;
   const format=String(v.extension||v.ext||new URL(url).pathname.match(/\.(\w{2,5})$/)?.[1]||'mp4').toLowerCase();
   if(!['mp4','webm','mov','mkv','m4v'].includes(format))continue;
   const quality=v.quality===9999?'原画':Number(v.quality)>0?Number(v.quality)+'p':'默认';
   seen.add(url);result.push({url,audioUrl:audioUrl||undefined,headers:mediaHeaders(v.headers||row.headers),format,quality,service:s.name});
  }
 }
 return result;
}
async function query(s,input,{signal,request=transport}={}){
 if(s.method==='index'){
  const matches=[];
  if(!input.fingerprint)return matches;
  for(const sample of s.samples){
   let distance=0;
   for(let i=0;i<64;i++)if(input.fingerprint[i]!==sample.hash[i])distance++;
   if(distance>9)continue;
   matches.push({distance,title:sample.title,cover:sample.cover,url:sample.url,actors:sample.cast||[],tags:tagsOf([...(sample.cast||[]),sample.title]),category:'影视',site:s.name,proxyDomains:s.thumbnails||[]});
  }
  return matches.sort((a,b)=>a.distance-b.distance).slice(0,6);
 }
 const params=new URL(s.endpoint),values={text:input.text,url:input.url,page:String(input.page||1)};
 if(input.url){
  if(!eligible(s,input))return [];
  const src=new URL(publicLink(input.url,true));
  values.url=src.href;
  if(s.route)values.url=src.origin+src.pathname+(src.searchParams.has(s.episodeKey||'p')?src.search:'');
  values.segment=src.pathname.split('/').filter(Boolean).at(-1);
  values.episode=src.searchParams.get(s.episodeKey||'p')||'1';
 }
 const send=async(url,opts)=>{
  const headers={...opts.headers};
  if(s.contact)headers['user-agent']='LumiGarden/2.0 ('+s.contact+')';
  const res=await request(url,{...opts,headers,signal,proxyDomains:[new URL(url).hostname]});
  return JSON.parse((await take(res,3*1024*1024)).toString('utf8'));
 };
 if(s.method==='upload'){
  const data=new FormData();data.set(s.fileField||'image',new Blob([input.image],{type:'image/jpeg'}),'frame.jpg');
  if(s.key)data.set(s.key,s.secret);
  const r=new Response(data);
  const uploaded=await send(s.upload,{body:Buffer.from(await r.arrayBuffer()),headers:{'content-type':r.headers.get('content-type')}});
  values.imageId=str(field(uploaded,s.uploadField));
  if(!values.imageId)throw Error('图片提交未成功');
 }
 for(const [k,v] of Object.entries(s.params||{}))params.searchParams.set(k,v.replace(/\{(\w+)\}/g,(_,key)=>values[key]??''));
 if(s.method==='snap'){if(!s.secret||!s.spend)return [];s.spend();}
 else if(s.key)params.searchParams.set(s.key,s.secret);
 const raw=await send(params.href,s.method==='snap'?{headers:{authorization:'Bearer '+s.secret,'content-type':'application/json'},body:Buffer.from(JSON.stringify({url:values.url}))}:s.method==='image'?{body:input.image,headers:{'content-type':'image/jpeg'}}:{});
 if(raw.error||s.success&&field(raw,s.success.field)!==s.success.value)throw Error('服务暂不可用');
 const rows=field(raw,s.rows);
 if(s.method==='snap')return snapOptions(rows,s);
 const extras=new Map();
 if(s.supplement&&Array.isArray(rows)&&rows.length){
  const info=new URL(s.supplement);
  for(const [k,v] of Object.entries(s.detailParams))info.searchParams.set(k,v);
  info.searchParams.set('titles',rows.slice(0,8).map(r=>r.title).join('|'));
  try{for(const p of (await send(info.href,{})).query.pages)extras.set(p.title,p)}catch{signal.throwIfAborted()}
 }
 const data=Array.isArray(rows)?rows:s.single?[rows]:rows&&typeof rows==='object'?Object.values(rows):[];
 const result=[];
 for(const row of data.slice(0,80)){
  if(!row||typeof row!=='object')continue;
  const val=k=>s.fields[k]?.split('|').map(f=>field(row,f)).find(v=>v!=null&&v!=='');
  let url=publicLink(val('url'));
  if(input.url){
   if(!url||val('episode')!=null&&String(val('episode'))!==values.episode||
    val('audio')===false||val('video')===false||val('complete')===false)continue;
   if(s.contentType&&val('contentType')!==s.contentType)continue;
   if(s.routes&&s.routes.some(r=>r.verifyId&&r.host===new URL(input.url).hostname)&&str(val('workId'))!==values.segment)continue;
   const format=(str(val('format'))||s.defaultFormat||new URL(url).pathname.split('.').pop()).toLowerCase();
   if(!['mp4','webm','mov','mkv','m4v'].includes(format)||/\.(m3u8|mpd|m4s|ts|html?)$/i.test(new URL(url).pathname))continue;
   if(s.media&&!domainAllowed(new URL(url).hostname,s.media))continue;
   result.push({url,service:s.name,quality:str(val('quality'))||'默认',format,proxyDomains:s.media||[]});
   continue;
  }
  const title=str(val('title')).replace(/^File:/,'').replace(/\.(jpg|jpeg|png|webp)$/i,'').replace(/_/g,' ');
  if(s.minScore!=null&&!(Number(val('score'))>=s.minScore))continue;
  const extra=extras.get(title);
  const picture=val('cover')||extra?.thumbnail?.source;
  const cover=publicLink(s.imageBase&&picture?s.imageBase+picture:typeof picture==='string'&&picture.startsWith('//')?'https:'+picture:picture);
  if(!url&&s.pageBase&&str(val('id')))url=publicLink(s.pageBase+encodeURIComponent(str(val('kind')))+s.separator+encodeURIComponent(str(val('id'))));
  if(!cover||!title||!url)continue;
  const tags=tagsOf([...(Array.isArray(val('tags'))?val('tags').map(t=>t?.name||t):[]),str(val('actor')),title,input.text]);
  const info=str(row.description||'')+' '+str(extra?.extract||'');
  let category=s.category||'';
  if(/\b(actor|actress|comedian)\b|演員|演员/i.test(info))category='演员';
  else if(/\b(film|series|character|movie|drama|sitcom)\b|电影|電影|电视剧|影集/i.test(info+' '+title))category='影视';
  if(/\/(news|articles?|reports?)\//i.test(new URL(url).pathname))category='新闻';
  const target=input.text?.toLowerCase().trim();
  let relevance=0;
  if(input.clue){
   const body=(title+' '+info).toLowerCase();
   const parts=target.split(' ').filter(t=>t.length>2&&t!=='film');
   const hits=parts.filter(t=>body.includes(t.replace(/s$/,''))).length;
   const movie=/\bfilm\b|movie|cinema/i.test(info);
   if(!movie&&!hits&&category!=='演员')continue;
   relevance=hits*3+(movie?2:0)+(category==='影视'?2:0);
   if(!hits&&target.includes(' film')&&!movie)continue;
   if(/^(?:list of|history of) /i.test(title))relevance-=4;
  }else if(target){
   const label=title.toLowerCase();
   relevance=label===target?20:label.startsWith(target+' (')?15:label.includes(target)?6:0;
  }
  result.push({title,cover,url,tags,category,relevance,proxyDomains:s.thumbnails||[],license:str(val('license')),credit:str(val('credit')),author:str(val('author'))||s.name,site:s.name,actors:str(val('actor'))?[str(val('actor'))]:[]});
 }
 return input.text?result.sort((a,b)=>b.relevance-a.relevance):result;
}
function clues(text,vocabulary){
 if(!vocabulary||!text||text.length<7||/[《》]/.test(text))return;
 const groups=vocabulary.map(({kind,tokens})=>({kind,terms:tokens.filter(([words])=>words.split('|').some(w=>text.includes(w))).map(t=>t[1])})).filter(g=>g.terms.length).sort((a,b)=>b.terms.length-a.terms.length);
 const terms=groups.flatMap(t=>t.terms);
 if(terms.length<3)return;
 const focus=groups[0].terms.filter(t=>!['round glasses','black hair'].includes(t));
 if(groups.length===1&&groups[0].kind==='外貌与穿着'&&focus.length>=3)return focus.slice(0,4).join(' ');
 return (groups.length>1?terms:terms.slice(0,4)).join(' ')+' film';
}
function createQueries({packs,request=transport,now=Date.now,localDownload,toolFallback,toolAvailable}){
 const jobs=new Map(),queue=[],busy=new Set(),last=new Map(),active=new Set();
 // Only the host can supply the optional tool. API pack data cannot name or launch executables.
 const local=localDownload&&{token:'local-download',interval:1000};
 const tool=toolFallback&&{token:'tool-fallback',interval:1000};
 let generation=0;
 let timer;
 function pump(){
  clearTimeout(timer);let next=Infinity;
  queue.sort((a,b)=>Number(b.priority)-Number(a.priority));
  for(const task of queue.slice()){
   if(active.size>=4)break;
   const {s}=task;if(busy.has(s.token))continue;
   const delay=(last.get(s.token)||0)+(s.interval||1000)-now();
   if(delay>0){next=Math.min(next,delay);continue;}
   queue.splice(queue.indexOf(task),1);last.set(s.token,now());
   active.add(task);busy.add(s.token);
   const signal=AbortSignal.any([task.ctrl.signal,AbortSignal.timeout(s===tool?35000:19000)]);
   const resolveTask=async()=>{
    if(s===local||s===tool){
     const result=await (s===local?localDownload:toolFallback)(task.input,{signal});
     return Array.isArray(result)?result.filter(row=>publicLink(row?.url)):[];
    }
    return query(s,task.input,{request,signal});
   };
   resolveTask().then(data=>{
    task.expires=now()+(data.length?180000:30000);task.done(data);
   },()=>{task.expires=now()+15000;task.done(null);}).finally(()=>{
     active.delete(task);busy.delete(s.token);task.input=null;
     if(!task.cache)jobs.delete(task.key);
     pump();
   });
  }
  if(Number.isFinite(next))timer=setTimeout(pump,next);
 }
 function enqueue(s,input,priority){
  const cache=!!input.url;
  const key=s.token+'-'+createHash('sha256').update(input.url?JSON.stringify([input.url,input.episode]):input.image||input.text).digest('hex');
  const known=jobs.get(key);
  if(known&&known.expires>now()){if(priority)known.priority=true;pump();return known.promise;}
  for(const [id,t] of jobs)if(t.expires<=now()||jobs.size>1200&&Number.isFinite(t.expires))jobs.delete(id);
  if(queue.length>=1200)return Promise.resolve(null);
  const task={s,key,input,cache,priority,expires:Infinity,ctrl:new AbortController()};
  task.promise=new Promise(resolve=>task.done=resolve);
  jobs.set(key,task);queue.push(task);pump();return task.promise;
 }
 async function ask(purpose,input,priority=true){
  const rev=packs.revision(),epoch=generation,allowed=packs.services(purpose);
  const services=allowed.filter(s=>s.method!=='tool'&&eligible(s,input));
  const tier=s=>s.key||s.access==='registered'?2:s.access==='metered'?1:0;
  const rows=[];
  if(purpose==='download'){
   const url=publicLink(input.url,true);
   if(!url)return {count:0,failed:0,items:[]};
   input={...input,url};
   // Never race providers for the same card. Avoid charging quotas if the optional tool works.
   const order=services.sort((a,b)=>tier(a)-tier(b)||Number(a.method==='snap')-Number(b.method==='snap'));
   if(tool&&(!toolAvailable||toolAvailable(allowed,input)))order.splice(order.filter(s=>tier(s)===0).length,0,tool);
   if(local)order.unshift(local);
   for(const s of order){
    const found=await enqueue(s,input,priority);
    if(epoch!==generation||rev!==packs.revision())throw Error('服务授权已变更');
    rows.push(found);
    if(found?.length)break;
   }
  }else{
   const terms=purpose==='text-search'&&services.map(s=>sceneTerms(input.text,s.vocabulary)).find(Boolean);
   for(const level of [-1,0,1,2]){
    if(rev!==packs.revision())throw Error('授权发生变更');
    const selected=services.filter(s=>(s.method==='index'?-1:tier(s))===level&&!(terms&&s.namedOnly&&!s.clues));
    rows.push(...await Promise.all(selected.map(async s=>{
     const term=clues(input.text,s.clues);
     if(term){
      const found=await enqueue(s,{text:term,clue:true},priority);
      return found?.map(r=>({...r,sceneQuery:term,site:r.site+' · 资料候选'}));
     }
     if(!terms||!s.scene)return enqueue(s,input,priority);
     // Never spend the quota for the same search twice on metered providers.
     const detailed=level===0&&terms.full!==terms.basic;
     const found=await enqueue(s,{text:detailed?terms.full:terms.basic},priority);
     if(rev!==packs.revision())throw Error('授权发生变更');
     const relaxed=detailed&&found&&found.length===0;
     const matches=relaxed?await enqueue(s,{text:terms.basic},priority):found;
     const used=relaxed||!detailed?terms.basic:terms.full;
     const rank=r=>used.split(' ').filter(w=>r.title.toLowerCase().includes(w)).length;
     return matches?.map(r=>({...r,relevance:rank(r)*3,sceneQuery:used,site:r.site+' · 场景参考'})).sort((a,b)=>rank(b)-rank(a));
    })));
    if(rows.some(x=>x?.length)&&!(terms&&level===0&&!rows.some(batch=>batch?.some(r=>r.sceneQuery&&r.site.endsWith('场景参考')&&r.relevance>0))))break;
   }
  }
  if(rev!==packs.revision())throw Error('服务授权已变更');
  const seen=new Set(),flat=rows.flatMap(x=>x||[]);
  if(purpose==='text-search')flat.sort((a,b)=>(b.relevance||0)-(a.relevance||0));
  return {count:rows.length,failed:rows.filter(x=>!x).length,items:flat.filter(r=>{
   const k=r.cover||r.url;if(seen.has(k))return false;seen.add(k);return true;
  })};
 }
 function reset(){
  generation++;
  for(const t of jobs.values()){t.ctrl.abort();t.done(null);}
  clearTimeout(timer);queue.length=0;jobs.clear();
 }
 return {ask,reset};
}
module.exports={eligible,sceneTerms,createQueries,query,publicLink,publicAddress,proxyAnswer,transport,take,tagsOf};
