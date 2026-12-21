'use strict';

// Static packs contain public catalogue identifiers. Live packs carry only
// bounded selectors, never a request URL, headers or executable code.
const source=require('../search/site-config.cjs').services.board;
const unsafe=/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]|\/\/|(?:javascript|data|file|vbscript):/iu;
function text(value,length,label){
  if(typeof value!=='string'||!value.trim()||value.length>length||unsafe.test(value))
    throw Error('榜单'+label+'应为 1 至 '+length+' 个纯文本字符');
  return value.trim();
}
function fields(value,allowed){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!allowed.includes(k)))
    throw Error('卡包或影片字段不符合榜单规范');
}
function chartHeader({id,name}={}){
  if(typeof id!=='string'||!/^chart-[a-z0-9][a-z0-9-]{0,73}$/.test(id))
    throw Error('榜单 ID 必须以 chart- 开头，只能包含小写字母、数字和短横线，最长 80 位');
  return {id,name:text(name,100,'名称')};
}
function photo(value){
  // Shard number followed by the relative catalogue path, no query strings.
  if(typeof value!=='string'||!/^\d{1,2}\/[\w-]{1,40}\/public\/p[1-9]\d{0,17}\.(?:jpg|jpeg|png|webp)$/.test(value))
    throw Error('榜单海报和剧照只支持有效的图床编号与相对图片路径');
  return value;
}
function photoURL(ref){
  if(!ref||!source.posterDomain||!source.posterPath)return '';
  const [shard,...path]=ref.split('/');
  return 'https://img'+shard+'.'+source.posterDomain+source.posterPath+path.join('/');
}
function list(values,limit,parse){
  if(!Array.isArray(values)||values.length>limit)throw Error('榜单影片列表字段最多允许 '+limit+' 项');
  return [...new Set(Array.from(values,parse))];
}
function validateItem(raw,seen){
  fields(raw,['id','title','subjectType','date','region','rating','ratingCount','tags','actors','cover','images']);
  const {id}=raw;
  if(typeof id!=='string'||!/^[1-9]\d{0,14}$/.test(id))throw Error('榜单影片编号应为纯数字字符串');
  if(seen.has(id))throw Error('同一榜单内不能重复收录相同影片');
  seen.add(id);
  const item={id,title:text(raw.title,250,'片名')};
  if(raw.subjectType!==undefined){
    if(!['movie','tv'].includes(raw.subjectType))throw Error('榜单影片类型应为 movie 或 tv');
    item.subjectType=raw.subjectType;
  }
  if(raw.date!==undefined){
    if(typeof raw.date!=='string'||!/^\d{4}$/.test(raw.date))throw Error('榜单年份应为四位数字');
    item.date=raw.date;
  }
  if(raw.region!==undefined)item.region=text(raw.region,120,'地区');
  if(raw.rating!==undefined&&raw.rating!==null){
    if(!Number.isFinite(raw.rating)||raw.rating<=0||raw.rating>10)throw Error('榜单评分应大于 0 且不超过 10');
    item.rating=raw.rating;
  }
  if(raw.ratingCount!==undefined){
    if(!Number.isSafeInteger(raw.ratingCount)||raw.ratingCount<0)throw Error('榜单评分人数无效');
    item.ratingCount=raw.ratingCount;
  }
  if(raw.tags!==undefined)item.tags=list(raw.tags,24,v=>text(v,50,'标签'));
  if(raw.actors!==undefined)item.actors=list(raw.actors,40,v=>text(v,100,'演员'));
  if(raw.cover!==undefined)item.cover=photo(raw.cover);
  if(raw.images!==undefined)item.images=list(raw.images,8,photo);
  return item;
}
function validateFeed(feed){
  if(feed?.kind==='collection'){
    fields(feed,['kind','key','count']);
    const {key,count}=feed;
    if(typeof key!=='string'||!/^[a-z0-9_]{1,64}$/.test(key)||
      !(count===null||(Number.isSafeInteger(count)&&count>=1&&count<=250)))
      throw Error('动态榜单编号或数量不符合规范');
    return {kind:'collection',key,count};
  }
  if(feed?.kind==='filter'){
    fields(feed,['kind','category','type']);
    const {category,type}=feed;
    if(![category,type].every(s=>typeof s==='string'&&/^[a-z0-9_\p{Script=Han}]{1,64}$/u.test(s)))
      throw Error('动态榜单分类不符合规范');
    return {kind:'filter',category,type};
  }
  throw Error('不支持的动态榜单类型');
}
function validateCharts(rows){
  if(!Array.isArray(rows))throw Error('请提供榜单卡包数组');
  const ids=new Set();
  return Array.from(rows,row=>{
    const dynamic=row!=null&&Object.hasOwn(row,'feed');
    fields(row,['id','name',dynamic?'feed':'items']);
    const {id,name}=chartHeader(row);
    if(ids.has(id))throw Error('同一批榜单不能使用重复的 ID');
    ids.add(id);
    if(dynamic)return {id,name,feed:validateFeed(row.feed)};
    if(!Array.isArray(row.items)||!row.items.length||row.items.length>250)
      throw Error('每个榜单卡包应包含 1 至 250 部作品');
    const seen=new Set();
    return {id,name,items:Array.from(row.items,raw=>validateItem(raw,seen))};
  });
}
function readPack(row,preview=false){
  const [pack]=validateCharts([row]);
  if(pack.feed)throw Error('动态榜单需要联网读取');
  const total=pack.items.length;
  const items=pack.items.slice(0,preview?3:total).map((item,index)=>{
    const url=source.origin&&source.itemPath?source.origin+source.itemPath+item.id+'/':'';
    return {
      id:source.prefix+item.id,title:item.title,url,rank:index+1,subjectType:item.subjectType||'movie',
      rating:item.rating??null,ratingCount:item.ratingCount??0,
      date:item.date||'',region:item.region||'',tags:item.tags||[],actors:item.actors||[],
      series:'',duration:'',code:'',cover:photoURL(item.cover),alternateCovers:[],
      images:(item.images||[]).map(photoURL).filter(Boolean),magnets:[],shares:[],
      sources:[{name:source.name,url}],done:true
    };
  });
  return {id:pack.id,title:pack.name,url:'',total,items,fetchedAt:Date.now()};
}
module.exports={validateCharts,chartHeader,readPack};
