'use strict';

const {services}=require('./site-config.cjs');
const config=services.archive;
const host=config?.origin;
const archiveConfig=typeof host==='string' && /^https:\/\/(?:[a-z0-9-]+\.)+[a-z]+$/.test(host) &&
  /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]+$/.test(config.licenseHost) &&
  /^\/(?:[\w-]+\/)*[\w-]+(?:\.\w+)?$/.test(config.searchPath) &&
  [config.detailsPath,config.coverPath,config.metadataPath,config.downloadPath,config.itemsPath]
    .every(path=>/^\/(?:[\w-]+\/)+$/.test(path)) &&
  Array.isArray(config.cdnPrefixes) && config.cdnPrefixes.every(prefix=>/^[a-z]{1,12}$/.test(prefix)) ? config : null;
const fields=['identifier','title','creator','date','runtime','subject','coverage','mediatype','licenseurl','btih'];
const scope='mediatype:movies AND licenseurl:*'+archiveConfig?.licenseHost+'* AND btih:* AND '+
  '(format:"MPEG4" OR format:"h.264" OR format:"512Kb MPEG4" OR format:"Matroska" OR format:"WebM" OR format:"MPEG2" OR format:"Ogg Video")';
// The search engine indexes licenseurl as a string. Validate the exact domain and
// license family again before accepting any record from that broad index match.
function licensed(value){
  const match=/^https?:\/\/(?:www\.)?([^/]+)\/(?:licenses\/(?:by(?:-nc)?(?:-nd|-sa)?\/[1-4]\.[05]|publicdomain)|publicdomain\/(?:zero|mark)\/1\.0)(?:\/[a-z-]{2,10})?\/?$/i.exec(value);
  return match?.[1].toLowerCase()===archiveConfig.licenseHost;
}
const list=value=>[value].flat().filter(v=>typeof v==='string')
  .map(v=>v.replace(/\s+/g,' ').trim().slice(0,512)).filter(Boolean).slice(0,80);
const first=value=>list(value)[0]||'';

function movie(doc,profile){
  if(doc?.mediatype!=='movies'||!list(doc.licenseurl).some(licensed))return;
  const id=doc.identifier,title=first(doc.title),hash=doc.btih;
  if(!title||typeof id!=='string'||!/^[\w-][\w.-]{0,99}$/.test(id)||
     typeof hash!=='string'||!/^[a-f0-9]{40}$/i.test(hash))return;
  const actors=list(doc.creator),tags=list(doc.subject);
  const uri='magnet:?xt=urn:btih:'+hash.toLowerCase()+'&dn='+encodeURIComponent(title.toWellFormed());
  const label=[title,...actors,...tags,uri].join(' ').toLowerCase();
  const hit=terms=>terms?.some(term=>label.includes(term.toLowerCase()));
  const accept=!hit(profile.exclude)&&(!profile.include?.length||hit(profile.include));
  return {
    title,code:'',url:host+archiveConfig.detailsPath+id,cover:host+archiveConfig.coverPath+id,images:[],
    actors,author:actors[0]||'',tags,series:'',region:first(doc.coverage),duration:first(doc.runtime),
    date:first(doc.date).match(/^\d{4}(?:-\d\d-\d\d)?/)?.[0]||'',
    magnets:accept?[{name:title,uri,size:0}]:[]
  };
}

async function readArchive({url,origin,mode,signal,fetchJSON,profile={},keyword,recent=false}){
  if(!archiveConfig)throw Error('尚未安装有效的公开影片索引配置');
  const target=new URL(url);
  if(mode!=='list'||origin!==host||target.origin!==host||target.username||target.password||
     target.pathname!==archiveConfig.searchPath)throw Error('公开影片索引只支持本站高级搜索接口');
  const input=target.searchParams;
  const page=Math.max(1,Math.min(1000,parseInt(input.get('page'),10)||1));
  const rows=Math.max(1,Math.min(50,parseInt(input.get('rows'),10)||20));
  const term=String(keyword??input.get('q')??'').trim().slice(0,200);
  // Only use plain text in quoted field values. Never forward arbitrary Solr
  // expressions, filters, callbacks, destinations or field names from a profile.
  const phrase=term.replace(/["\\\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim();
  if(!phrase&&!recent)return {items:[],next:''};
  const match=['title','creator','subject'].map(field=>field+':"'+phrase+'"').join(' OR ');
  const query=new URLSearchParams({q:recent?scope:scope+' AND ('+match+')',rows,page,output:'json'});
  for(const field of fields)query.append('fl[]',field);
  if(recent)query.append('fl[]','publicdate');
  query.append('sort[]',recent?'publicdate desc':'downloads desc');
  query.append('sort[]','identifier asc');
  const endpoint=host+archiveConfig.searchPath+'?';
  const data=await fetchJSON(endpoint+query,signal);
  const result=data?.response;
  if(data?.error||!Array.isArray(result?.docs)||!Number.isSafeInteger(result.numFound)||
     !Number.isSafeInteger(result.start))throw Error('公开影片索引未返回有效的搜索结果');
  const items=result.docs.slice(0,rows).map(doc=>{
    const item=movie(doc,profile);
    if(recent&&item)item.updatedAt=first(doc.publicdate).slice(0,10);
    return item;
  }).filter(Boolean);
  const more=result.docs.length>0&&result.start+result.docs.length<result.numFound&&page<1000;
  const next=more?endpoint+new URLSearchParams({q:term,rows,page:page+1,output:'json'}):'';
  return {items,next};
}
module.exports={readArchive,archiveConfig};
