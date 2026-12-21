'use strict';

// Public catalogue enrichment only. All hosts come from the packaged adapters.
// No search terms, titles, cookies or referrers from user pages leave the app.
const source=require('../search/site-config.cjs').services.board;
const external=require('../../config/board-links.json');
const text=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\s]+/g,' ').trim().slice(0,150):'';
const list=v=>Array.isArray(v)?v:[];
const unique=values=>[...new Set(values.filter(Boolean))];
const formats={
  imdb:/^tt\d{7,12}$/,
  rt:/^(?:m|tv)\/[\w-]+(?:\/s\d+)?$/,
  mc:/^(?:movie|tv)\/[\w-]+(?:\/season-\d+)?$/,
  lb:/^[\w-]+$/
};

function publicRequest(url,options){
  const {session}=require('electron');
  return session.fromPartition('public-boards',{cache:false}).fetch(url,options);
}

// The shelf coalesces requests per film and caches the resolved data.
// Limit simultaneous public requests even during rapid scrolling.
const waiting=[];
let open=0;
function limit(task){
  return new Promise((resolve,reject)=>{
    function next(){
      open++;
      task().then(resolve,reject).finally(()=>{open--;waiting.shift()?.();});
    }
    if(open<4)next();else waiting.push(next);
  });
}
function get(request,url,signal,format='json'){
  return limit(async()=>{
    signal?.throwIfAborted();
    const timeout=AbortSignal.timeout(format==='wiki'?6000:5000);
    const combined=signal?AbortSignal.any([signal,timeout]):timeout;
    const headers=format==='wiki'?{Accept:'application/sparql-results+json','User-Agent':external.agent}:
      {Accept:format==='html'?'text/html':'application/json',Referer:source.origin+'/'};
    const res=await request(url,{method:'GET',credentials:'omit',redirect:'error',headers,signal:combined});
    if(res.status!==200||res.redirected||!res.body){
      await res.body?.cancel?.().catch(()=>{});
      return null;
    }
    const parts=[];
    let size=0;
    for await(const chunk of res.body){
      combined.throwIfAborted();
      if((size+=chunk.length)>1024*1024)return null;
      parts.push(chunk);
    }
    const body=Buffer.concat(parts).toString('utf8');
    return format==='html'?body:JSON.parse(body);
  }).catch(()=>{signal?.throwIfAborted();return null;});
}

function metadata(body){
  const table=new Map();
  if(typeof body==='string')for(const match of body.matchAll(/<td>\s*([^<]{1,12})<\/td>\s*<td>([^<]{1,4096})<\/td>/gi)){
    table.set(match[1].trim(),match[2].trim().replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"'));
  }
  const entries=name=>unique((table.get(name)||'').split('/').map(text)).slice(0,16);
  const imdb=table.get('IMDb');
  return {imdb:formats.imdb.test(imdb)?imdb:'',actors:entries('主演'),tags:entries('类型'),region:entries('地区').join(' ')};
}

function safePhoto(url){
  if(typeof url!=='string'||url.length>512)return '';
  const parts=/^https:\/\/(img\d*|qnmob\d+-sign)\.([^/]+)(\/.*)$/i.exec(url);
  if(!parts||parts[2].toLowerCase()!==source.posterDomain||!parts[3].startsWith(source.posterPath))return '';
  const tail=parts[3].slice(source.posterPath.length);
  // Preserve the thumbnail URL exactly as supplied, including short-lived CDN parameters.
  if(parts[1].endsWith('-sign'))return /^large\/public\/p\d+\.(?:jpg|png|webp)\?sa_cv=[\da-f]{32}&sa_ct=[\da-f]{8}&imageView2\/(?:[\w-]+\/){1,16}[\w-]+$/i.test(tail)?url:'';
  return /^[\w-]+\/public\/p\d+\.(?:jpg|jpeg|png|webp)$/i.test(tail)?url:'';
}
function stills(data,kind,id){
  return list(data?.photos).slice(0,20)
    .filter(p=>!p?.owner_uri||String(p.owner_uri).endsWith('/'+kind+'/'+id))
    .map(p=>p?.image?.normal||p?.image?.large)
    .filter(pic=>pic&&pic.width>=pic.height&&pic.width>120)
    .map(pic=>safePhoto(pic.url));
}
function awards(data){
  const wins=[],nominations=[];
  for(const event of list(data?.awards).slice(0,50)){
    const ceremony=text(event?.ceremony?.title);
    if(!ceremony)continue;
    for(const category of list(event.categories).slice(0,60)){
      const name=text(category?.category?.title);
      if(!name||typeof category.is_won!=='boolean')continue;
      (category.is_won?wins:nominations).push((category.is_won?'获奖 · ':'提名 · ')+ceremony+' · '+name);
    }
  }
  return unique([...wins,...nominations]);
}

// Resolve exact entity identifiers only. Never build a site slug from the title.
// Group nearby cards into one Wikidata query. The renderer never supplies SPARQL.
function queryFor(rows){
  const known=[],unknown=[];
  for(const {id,imdb} of rows){
    if(imdb)known.push('("'+id+'" "'+imdb+'")');
    else unknown.push('"'+id+'"');
  }
  const clauses=[];
  if(known.length)clauses.push('{ VALUES (?id ?imdb) { '+known.join(' ')+' } ?item wdt:P345 ?imdb. }');
  if(unknown.length)clauses.push('{ VALUES ?id { '+unknown.join(' ')+' } ?item wdt:P4529 ?id. OPTIONAL { ?item wdt:P345 ?imdb. } }');
  return 'SELECT ?id ?item ?imdb ?rt ?mc ?lb ?how ?zh ?en WHERE { '+clauses.join(' UNION ')+
    ' OPTIONAL { ?item wdt:P1258 ?rt. } OPTIONAL { ?item wdt:P1712 ?mc. } OPTIONAL { ?item wdt:P6127 ?lb. }'+
    ' OPTIONAL { VALUES ?how { wdt:P166 wdt:P1411 } ?item ?how ?award.'+
    ' OPTIONAL { ?award rdfs:label ?zh. FILTER(lang(?zh)="zh") }'+
    ' OPTIONAL { ?award rdfs:label ?en. FILTER(lang(?en)="en") } } } LIMIT 800';
}
const batches=new Set();
function related(id,imdb,signal,request){
  return new Promise((resolve,reject)=>{
    let group=[...batches].find(b=>b.signal===signal&&b.request===request&&b.rows.length<10);
    if(!group){
      group={request,signal,rows:[]};
      batches.add(group);
      setTimeout(async()=>{
        batches.delete(group);
        try{
          const query=queryFor(group.rows);
          const data=await get(request,external.query+'?'+new URLSearchParams({format:'json',query}),signal,'wiki');
          const entries=list(data?.results?.bindings);
          for(const row of group.rows)row.resolve(entries.filter(r=>r?.id?.value===row.id));
        }catch(error){for(const row of group.rows)row.reject(error);}
      },120);
    }
    group.rows.push({id,imdb,resolve,reject});
  });
}
function references(rows,imdb){
  const entities=unique(rows.map(row=>row.item?.value));
  if(entities.length!==1||rows.some(r=>r.item?.value!==entities[0]||(imdb&&r.imdb?.value!==imdb)))rows=[];
  const links=[],wins=[],nominations=[];
  for(const [key,format] of Object.entries(formats)){
    const values=key==='imdb'&&imdb?[imdb]:unique(rows.map(r=>r[key]?.value));
    if(values.length!==1||typeof values[0]!=='string'||values[0].length>180||!format.test(values[0]))continue;
    const {base,name,suffix=''}=external.sites[key];
    links.push({name,url:base+values[0]+suffix});
  }
  for(const row of rows){
    const name=text(row.zh?.value)||text(row.en?.value);
    if(!name)continue;
    if(text(row.how?.value).endsWith('/P166'))wins.push('获奖 · '+name);
    if(text(row.how?.value).endsWith('/P1411'))nominations.push('提名 · '+name);
  }
  return {links,awards:unique([...wins,...nominations])};
}

async function readDetails({item,signal,request=publicRequest}){
  signal?.throwIfAborted();
  const id=typeof item?.id==='string'&&item.id.startsWith(source.prefix)?item.id.slice(source.prefix.length):'';
  if(!/^[1-9]\d{0,14}$/.test(id))throw Error('无效的榜单作品编号');
  if(!source.apiOrigin||!source.origin||!external.info)return {images:[],awards:[],links:[]};
  const kind=item.subjectType==='tv'?'tv':'movie';
  const base=source.apiOrigin+external.apiPath+kind+'/'+id;
  const existing=unique(list(item.images).map(safePhoto));
  const info=get(request,external.info+id+'/desc',signal,'html').then(metadata);
  const [desc,photos,prizes,refs]=await Promise.all([
    info,
    existing.length?null:get(request,base+'/photos?start=0&count=12',signal),
    get(request,base+'/awards?start=0&count=50',signal),
    info.then(async({imdb})=>references(await related(id,imdb,signal,request),imdb))
  ]);
  signal?.throwIfAborted();
  const honors=awards(prizes);
  const result={images:unique([...existing,...stills(photos,kind,id)]).slice(0,6),
    links:refs.links,awards:honors.length?honors:refs.awards};
  for(const key of ['actors','tags','region'])if(!item[key]?.length&&desc[key].length)result[key]=desc[key];
  return result;
}
module.exports={readDetails};

