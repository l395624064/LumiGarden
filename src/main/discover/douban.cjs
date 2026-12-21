'use strict';

// The renderer supplies only a configured board ID, never a URL or query.
const source=require('../search/site-config.cjs').services.board;
const domain=value=>typeof value==='string' && /^(?:[a-z0-9-]+\.)+[a-z]+$/.test(value);
const origin=value=>typeof value==='string' && value.startsWith('https://') && domain(value.slice(8));
const path=value=>typeof value==='string' && /^\/(?:[\w-]+\/)+$/.test(value);
const ready=origin(source?.origin) && origin(source.apiOrigin) && domain(source.posterDomain) &&
  path(source.apiPath) && path(source.itemPath) && path(source.posterPath) &&
  [source.moviePath,source.tvPath].every(p=>typeof p==='string' && /^\/[\w-]+(?:\/[\w-]+)*\/?$/.test(p)) &&
  Array.isArray(source.filters);
const filters=ready?source.filters.filter(row=>Array.isArray(row)&&row.length===4&&
  row.every(v=>typeof v==='string'&&v.length>0&&v.length<=100)&&/^[a-z0-9_-]+$/.test(row[0])):[];
const collections=ready&&path(source.collectionPath)&&Array.isArray(source.collections)
  ? source.collections.filter(row=>row&&[row.key,row.id].every(k=>typeof k==='string'&&/^[a-z0-9_]{1,64}$/.test(k))&&
    typeof row.name==='string'&&row.name.trim()&&row.name.length<=100&&typeof row.path==='string'&&
    (row.path==='/'||/^\/[\w-]+(?:\/[\w-]+)*\/?$/.test(row.path))&&
    (row.count===null||Number.isSafeInteger(row.count)&&row.count>0&&row.count<=250))
  : [];
const boards=filters.map(([id,name,category])=>({
  id,name,count:10,capped:true,url:source.origin+(category==='tv'||category==='show'?source.tvPath:source.moviePath)
})).concat(collections.map(({id,name,path,count})=>({id,name,count,url:source.origin+path})));
const clean=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim().slice(0,512):'';
const words=text=>text.split(' ').filter(Boolean);

function poster(url){
  if(typeof url!=='string'||url.length>512)return '';
  const match=url.match(/^https:\/\/img\d*\.([^/]+)(\/.*)$/i);
  if(!match||match[1].toLowerCase()!==source.posterDomain||!match[2].startsWith(source.posterPath))return '';
  return /^[\w-]+\/public\/p\d+\.(?:jpg|jpeg|png|webp)$/i.test(match[2].slice(source.posterPath.length))?url:'';
}

function card(raw,rank,kind='movie'){
  const id=raw?.id,title=clean(raw?.title);
  if(!title||!['string','number'].includes(typeof id)||!/^[1-9]\d{0,14}$/.test(id))return;
  const url=source.origin+source.itemPath+id+'/';
  const cover=poster(raw.pic?.large)||poster(raw.pic?.normal)||poster(raw.cover?.url)||poster(raw.cover_url),small=poster(raw.pic?.normal);
  const {value,count}=raw.rating||{};
  const rating=Number.isFinite(value)&&value>0&&value<=10?value:null;
  // card_subtitle is "year / regions / genres / directors / actors".
  // Leave ambiguous short credits alone instead of mistaking a director for a cast member.
  const subtitle=clean(raw.card_subtitle)||([clean(raw.year),clean(raw.info)].filter(Boolean).join(' / '));
  const fields=subtitle.split(/\s+\/\s+/);
  const [year,region='',genres='',,cast='']=/^\d{4}$/.test(fields[0])?fields:[];
  return {
    id:source.prefix+id,title,url,rank,subjectType:raw.type==='tv'?'tv':kind,rating,ratingCount:Number.isSafeInteger(count)&&count>0?count:0,
    date:year||'',region,tags:words(genres),actors:words(cast),series:'',duration:'',code:'',
    cover,alternateCovers:small&&small!==cover?[small]:[],
    images:Array.isArray(raw.photos)?[...new Set(raw.photos.slice(0,8).map(poster).filter(p=>p&&p!==cover&&p!==small))]:[],
    magnets:[],shares:[],
    sources:[{name:clean(source.name)||'影片榜单',url}],done:true
  };
}

function publicRequest(url,{method,credentials,redirect,headers,signal}){
  return new Promise((resolve,reject)=>{
    const {net,session}=require('electron');
    const req=net.request({url,method,credentials,redirect,headers,
      session:session.fromPartition('public-boards',{cache:false})});
    const abort=()=>{reject(signal.reason);req.abort();};
    signal.addEventListener('abort',abort,{once:true});
    req.once('close',()=>signal.removeEventListener('abort',abort));
    req.once('error',reject);
    req.once('response',res=>resolve({status:res.statusCode,body:res}));
    req.end();
  });
}

async function payload(response,signal){
  const {status}=response;
  if(status!==200||response.redirected||!response.body){
    response.body?.destroy?.();
    await response.body?.cancel?.().catch(()=>{});
    if([401,403,429].includes(status))throw Error('榜单访问受限，请稍后重试（HTTP '+status+'）');
    throw Error('榜单请求失败（HTTP '+status+'）');
  }
  const bytes=[];
  let total=0;
  for await(const chunk of response.body){
    signal.throwIfAborted();
    if((total+=chunk.length)>512*1024)throw Error('榜单响应过大');
    bytes.push(chunk);
  }
  const text=Buffer.concat(bytes).toString('utf8');
  if(/^\s*</.test(text))throw Error('榜单返回网页，可能需要验证，请打开榜单原页查看');
  try{return JSON.parse(text);}catch{throw Error('榜单来源未返回有效的榜单数据');}
}

async function page(url,request,signal){
  const timeout=AbortSignal.timeout(15000);
  const combined=signal?AbortSignal.any([timeout,signal]):timeout;
  combined.throwIfAborted();
  let data;
  try{
    // Only the public source origin is relevant to this cross-origin request.
    const response=await request(url,{method:'GET',credentials:'omit',redirect:'error',signal:combined,
      headers:{Accept:'application/json',Referer:source.origin+'/'}});
    data=await payload(response,combined);
    combined.throwIfAborted();
  }catch(error){
    signal?.throwIfAborted();
    if(timeout.aborted)throw Error('榜单连接超时，请稍后重试');
    if(error.message?.startsWith('榜单'))throw error;
    throw Error('无法连接榜单，请检查网络或打开榜单原页查看',{cause:error});
  }
  return data;
}

// Official collections carry explicit offsets and totals. Keep a single
// outstanding request per collection and reject partial or mixed snapshots.
async function collectionItems(row,preview,request,signal){
  const items=[],seen=new Set();
  const limit=preview?3:100;
  let total;
  do{
    const start=items.length;
    const count=Math.min(limit,(total??row.count??limit)-start);
    const url=source.apiOrigin+source.collectionPath+row.key+'/items?'+new URLSearchParams({start,count});
    const data=await page(url,request,signal);
    const rows=data?.subject_collection_items;
    if(data?.subject_collection?.id!==row.key||!Array.isArray(rows))
      throw Error('来源返回的分类与所选榜单不符，请查看榜单原页');
    if(!Number.isSafeInteger(data.total)||data.total<1||data.total>250)
      throw Error('榜单总数异常，请稍后重试或查看榜单原页');
    if(data.start!==start||data.total!==(total??row.count??data.total))
      throw Error('榜单分页或总数已变化，请刷新后重试');
    total=data.total;
    if(!rows.length||rows.length>Math.min(total-start,count))
      throw Error('榜单第 '+(start+1)+' 名起数据不完整，请刷新后重试');
    for(const raw of rows){
      const item=card(raw,items.length+1);
      if(!item||seen.has(item.id))throw Error('榜单条目缺失或重复，请刷新后重试');
      items.push(item);
      seen.add(item.id);
    }
    if(items.length>=Math.min(total,preview?3:250))break;
    if(rows.length<count)throw Error('榜单分页不完整，请刷新后重试');
  }while(items.length<total);
  return {total,items};
}

async function readBoard({id,signal,preview=false,request=publicRequest,chart}){
  // Only installed packages can supply these descriptors. Select a fixed
  // service operation and encode parameters using the same path as the starter.
  const installed=chart&&require('../extensions/chart-package.cjs').validateCharts([chart])[0];
  if(chart&&(!installed.feed||installed.id!==id))throw Error('动态榜单与已安装项目不符');
  if(!ready||(!installed&&!boards.length))throw Error('尚未安装有效的影片榜单配置');
  const board=installed||boards.find(b=>b.id===id);
  if(!board)throw Error('请选择有效的榜单');
  const base={id,title:board.name,url:installed?source.origin+'/':board.url};
  const row=installed?(board.feed.kind==='collection'?board.feed:null):collections.find(r=>r.id===id);
  if(row){
    if(!path(source.collectionPath))throw Error('尚未安装有效的影片榜单配置');
    const pack=await collectionItems(row,preview,request,signal);
    return {...base,...pack,fetchedAt:Date.now()};
  }
  const [category,type]=installed?[board.feed.category,board.feed.type]:filters.find(f=>f[0]===id).slice(2);
  const cap=installed?10:board.count;
  const endpoint=category==='tv'||category==='show'?'tv':'movie';
  const limit=preview?3:cap;
  const query=new URLSearchParams({start:0,limit,category,type});
  const url=source.apiOrigin+source.apiPath+endpoint+'?'+query;
  const data=await page(url,request,signal);
  if(!Array.isArray(data?.items))throw Error('来源未返回榜单条目，请稍后重试或查看榜单原页');
  if(data.category!==category||data.type!==type)throw Error('来源返回的分类与所选榜单不符，请查看榜单原页');
  const seen=new Set(),items=[];
  // Rank is the position in the selected feed, never a local sort by score.
  for(const [index,raw] of data.items.slice(0,limit).entries()){
    const item=card(raw,index+1,endpoint);
    if(!item||seen.has(item.id))continue;
    seen.add(item.id);
    items.push(item);
  }
  if(!items.length)throw Error('当前榜单没有可用条目');
  const total=Number.isSafeInteger(data.total)&&data.total>=items.length?Math.min(cap,data.total):cap;
  return {...base,items,total:preview?total:items.length,fetchedAt:Date.now()};
}

module.exports={boards,readBoard};
