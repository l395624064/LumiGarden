'use strict';

const {web}=require('../library/library.cjs');
const {imageType}=require('../library/export.cjs');
const {setImmediate:yieldTurn}=require('node:timers/promises');
const MiB=1024*1024;

// Keep bytes, not decoded bitmaps. No extra disk cache of personal searches.
function memoryCache(maxBytes) {
  const entries=new Map();
  let bytes=0;
  function remove(key){
    const entry=entries.get(key);
    if(entry){entries.delete(key);bytes-=entry.image.data.length;}
    return entry;
  }
  return {
    clear(){entries.clear();bytes=0;},
    get(key){
      const entry=remove(key);
      if(!entry||entry.expires<=Date.now())return;
      entries.set(key,entry);
      bytes+=entry.image.data.length;
      return entry.image;
    },
    set(key,image){
      if(image.data.length>maxBytes)return;
      remove(key);
      entries.set(key,{image,expires:Date.now()+15*60*1000});
      bytes+=image.data.length;
      while(bytes>maxBytes||entries.size>512)remove(entries.keys().next().value);
    }
  };
}

// Avoid decoding oversized network images into a bitmap in Electron's main process.
// Other Chromium formats can be displayed directly without conversion.
function dimensions({data,type}){
  if(type==='png'&&data.length>=24)return [data.readUInt32BE(16),data.readUInt32BE(20)];
  if(type==='gif'&&data.length>=10)return [data.readUInt16LE(6),data.readUInt16LE(8)];
  if(type==='webp'&&data.length>=30){
    const codec=data.toString('ascii',12,16);
    if(codec==='VP8X')return [data.readUIntLE(24,3)+1,data.readUIntLE(27,3)+1];
    if(codec==='VP8 ')return [data.readUInt16LE(26)&0x3fff,data.readUInt16LE(28)&0x3fff];
    if(codec==='VP8L'){
      const bits=data.readUInt32LE(21);
      return [(bits&0x3fff)+1,((bits>>>14)&0x3fff)+1];
    }
  }
  if(type!=='jpg')return;
  for(let offset=2;offset+9<data.length;){
    if(data[offset++]!==0xff)break;
    const marker=data[offset++];
    if(marker===0xda||marker===0xd9)break;
    const length=data.readUInt16BE(offset);
    if(length<2||offset+length>data.length)break;
    if([0xc0,0xc1,0xc2].includes(marker)&&length>=8){
      return [data.readUInt16BE(offset+5),data.readUInt16BE(offset+3)];
    }
    offset+=length;
  }
}

function placeholderURL(address){
  return /\/(?:gr[ae]y|lazyload|no[_-]?(?:image|pic|poster)|1x1|placeholder|loading|spinner|blank|spacer|transparent)(?:[-_@]\d+x?)?\.(?:gif|png|jpe?g|webp|avif)$/i.test(new URL(address).pathname);
}

// Valid GIF/PNG bytes can still be a lazy loader's pixel, including on old
// cards stored before the website's placeholder filename was recognised.
function placeholderImage(image){
  const [w,h]=dimensions(image)||[];
  if(!w||!h)return false;
  if(w<=8||h<=8)return true;
  // Only test small, highly compressible, native-decodable candidates. Require
  // a single neutral gray value across the entire image, not a gray average.
  if(!process.versions.electron||!['jpg','png'].includes(image.type)||w*h>1_000_000||image.data.length>16384)return false;
  const bitmap=require('electron').nativeImage.createFromBuffer(image.data);
  if(bitmap.isEmpty())return true;
  const pixels=bitmap.toBitmap(),gray=pixels[0];
  if(gray<120||gray>245||pixels[3]!==255)return false;
  for(let i=0;i<pixels.length;i+=4){
    if(pixels[i]!==gray||pixels[i+1]!==gray||pixels[i+2]!==gray||pixels[i+3]!==255)return false;
  }
  return true;
}

function downsize(image,size){
  if(!['jpg','png'].includes(image.type))return image;
  const [width,height]=dimensions(image)||[];
  if(!width||!height||width*height>12_000_000||Math.max(width,height)>8192)return image;
  const [w,h,quality]=size==='thumb'?[160,120,70]:[480,720,78];
  const scale=Math.min(w/width,h/height,1);
  if(scale===1&&image.data.length<48*1024)return image;
  const bitmap=require('electron').nativeImage.createFromBuffer(image.data);
  if(bitmap.isEmpty())throw Error('图片解码失败');
  const resized=scale===1?bitmap:bitmap.resize({
    width:Math.max(1,Math.round(width*scale)),
    height:Math.max(1,Math.round(height*scale)),quality:'good'
  });
  const data=resized.toJPEG(quality);
  return data.length&&data.length<image.data.length?{type:'jpg',data}:image;
}

// The site's own renderer may replace a lazy URL with a local blob.
// Read only the decoded poster attached to the exact result link. Never
// screenshot the page or read pixels from video, frames or tainted canvases.
async function readPosters({list,links,addresses=false}){
  const result=[],wanted=new Map(links.map((u,i)=>[u,i]));
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const deadline=Date.now()+(addresses?5800:6500);
  let lastHit=0;
  const scrolled=new WeakSet();
  let remaining=6*1024*1024;
  while(wanted.size&&Date.now()<deadline&&remaining>0){
    if(location.href!==list||[...document.querySelectorAll('input[type=password],dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true],.age-gate,[data-sitekey],form#challenge-form,[data-paywall]')]
        .some(el=>el.getClientRects().length&&el.checkVisibility({checkVisibilityCSS:true,checkOpacity:true})))return [];
    let next;
    for(const img of document.images){
      const a=img.closest('a[href]');
      if(!a||!wanted.has(a.href)||!img.isConnected||img.clientWidth<60||img.clientHeight<40||
         a.closest('nav,footer,aside,.ad,.ads,[data-ad],[data-sponsored],[data-paywall],.recommendations,.related,[aria-hidden=true]'))continue;
      if(!img.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))continue;
      const src=img.currentSrc||img.src;
      if(addresses){
        if(/^https?:\/\//i.test(src)&&img.complete&&img.naturalWidth>=60&&img.naturalHeight>=40){
          result.push([wanted.get(a.href),src]);
          lastHit=Date.now();
          wanted.delete(a.href);
        }else if(!scrolled.has(img))next??=img;
        continue;
      }
      if(!src.startsWith('blob:'+location.origin+'/')&&!/^data:image\/(?:png|jpe?g|webp|avif);/i.test(src)){
        if(!scrolled.has(img)&&(img.dataset.src||img.loading==='lazy'))next??=img;
        continue;
      }
      const {naturalWidth:w,naturalHeight:h}=img;
      if(!img.complete||w<60||h<40||w*h>20_000_000){
        if(!scrolled.has(img)&&(img.dataset.src||img.loading==='lazy'))next??=img;
        continue;
      }
      try{
        const canvas=document.createElement('canvas');
        const scale=Math.min(720/w,960/h,1);
        canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
        canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
        const data=canvas.toDataURL('image/jpeg',.85).split(',')[1];
        if(!data||data.length>512*1024||data.length>remaining)continue;
        remaining-=data.length;
        result.push([wanted.get(a.href),data]);
        wanted.delete(a.href);
      }catch{/* Cross-origin or unsupported image. Leave it out. */}
    }
    if(addresses&&lastHit&&!next&&Date.now()-lastHit>2400)break;
    if(wanted.size){
      if(next)scrolled.add(next);
      next?.scrollIntoView({block:'center',behavior:'instant'});
      await wait(250);
    }
  }
  return result;
}

// Only a previously successful, same-origin GET list is eligible. Coalesce
// a page of misses and bound both the number of browsers and the byte cache.
function renderedCovers(render){
  const index=new Map(),cache=memoryCache(12*MiB);
  let tail=Promise.resolve(),generation=0,active;
  function remember(list,rows){
    if(!web(list)||list.length>8192||new URL(list).username||new URL(list).password||/\/(?:auth|login|logout|captcha|verify|challenge)(?:[./_-]|$)/i.test(new URL(list).pathname))return;
    const group={list,links:[],until:Date.now()+15*60*1000};
    for(const row of rows.slice(0,80)){
      const url=web(row.url),cover=web(row.cover);
      if(!url||!cover||url===list||row.official||row.needsLogin||row.accessNote||
        new URL(url).origin!==new URL(list).origin)continue;
      index.delete(url);
      index.set(url,{cover,group});
      group.links.push(url);
      if(index.size>1000)index.delete(index.keys().next().value);
    }
  }
  async function get(item,signal,cachedOnly=false){
    const key=web(item.url),entry=index.get(key);
    if(!entry||entry.group.until<Date.now()||signal?.aborted||
       ![item.cover,...item.alternate].includes(entry.cover))return;
    const {group}=entry,known=cache.get(key);
    if(known||cachedOnly&&!group.pending)return known;
    if(!group.pending&&!(group.retry>Date.now())){
      const epoch=generation;
      group.pending=tail=tail.then(async()=>{
        if(epoch!==generation||group.until<Date.now())return;
        active=new AbortController();
        const pictures=await render(group,active.signal);
        if(epoch!==generation)return;
        for(const [id,encoded] of pictures){
          const link=group.links[id];
          if(index.get(link)?.group!==group||typeof encoded!=='string'||encoded.length>512*1024)continue;
          const data=Buffer.from(encoded,'base64');
          if(imageType(data)==='jpg')cache.set(link,{type:'jpg',data});
        }
      }).catch(()=>{}).finally(()=>{
        active=null;group.pending=null;group.retry=Date.now()+30000;
      });
    }
    if(group.pending)await group.pending;
    signal?.throwIfAborted();
    if(index.get(key)===entry)return cache.get(key);
  }
  return {remember,get,clear(){generation++;active?.abort();index.clear();cache.clear();}};
}

function createImages({load,posters,concurrency=5,cacheBytes=48*MiB}){
  const allowed=new Map(),pending=new Map(),queue=[];
  const sources=memoryCache(cacheBytes),previews=memoryCache(12*MiB);
  let active=0;
  function metadata(item,raw){
    const small=web(item.thumbnails?.[raw]);
    const alternate=raw===item.cover&&Array.isArray(item.alternateCovers)
      ? item.alternateCovers.slice(0,4).map(u=>web(u)).filter(Boolean) : [];
    // The detail page can replace a list poster, but the list thumbnail
    // still belongs to that original asset. Keep it as a last resort only.
    const alternateSmall=alternate.map(u=>web(item.thumbnails?.[u])).filter(Boolean);
    return {url:item.url,cover:raw===item.cover?web(raw):'',small:small!==raw?small:'',alternate,alternateSmall};
  }
  function register(items){
    for(const item of items){
      for(const raw of [item.cover,...(item.images||[])]){
        const url=web(raw);
        if(!url)continue;
        allowed.set(url,metadata(item,raw));
      }
    }
  }
  const keyFor=(url,item)=>(web(item.url)?new URL(item.url).origin:'')+'\n'+url;
  async function run(job){
    const {controller:{signal},url,item,key}=job;
    try{
      for(const done of job.waiters)done.start();
      const data=await load(url,item,signal);
      signal.throwIfAborted();
      const type=imageType(data);
      if(!type||data.length>25*MiB)throw Error('没有收到可用图片');
      const image={type,data};
      if(placeholderImage(image))throw Error('图片是占位图');
      sources.set(key,image);
      for(const done of job.waiters)done(null,image);
    }catch(error){
      for(const done of job.waiters)done(error);
    }finally{
      if(pending.get(key)===job)pending.delete(key);
      active--;
      pump();
    }
  }
  function pump(){
    while(active<concurrency&&queue.length){
      const job=queue.shift();
      active++;
      job.running=true;
      void run(job);
    }
  }
  // An export, a thumbnail and a lightbox may all be waiting on the same bytes.
  // Cancel the download only when the last consumer has gone away.
  async function source(url,item,signal,urgent=false,budget=0){
    signal?.throwIfAborted();
    const key=keyFor(url,item),cached=sources.get(key);
    if(cached)return cached;
    let job=pending.get(key);
    if(!job){
      job={key,url,item,waiters:new Set(),controller:new AbortController()};
      pending.set(key,job);
      queue.push(job);
    }
    if(urgent&&!job.running)queue.unshift(...queue.splice(queue.indexOf(job),1));
    return new Promise((resolve,reject)=>{
      let timer;
      function done(error,value){
        clearTimeout(timer);
        signal?.removeEventListener('abort',cancel);
        if(error)reject(error);else resolve(value);
      }
      // Start the timeout only when the transfer has a slot. A slow
      // preview must not cancel another consumer's original or export.
      done.start=()=>{if(budget)timer=setTimeout(cancel,budget);};
      function cancel(){
        job.waiters.delete(done);
        done(signal?.reason || Error('封面候选超时'));
        if(job.waiters.size)return;
        pending.delete(key);
        if(job.running)job.controller.abort();
        else queue.splice(queue.indexOf(job),1);
      }
      job.waiters.add(done);
      if(job.running)done.start();
      signal?.addEventListener('abort',cancel,{once:true});
      pump();
    });
  }
  async function original(url,item,signal){
    if(!web(url))throw Error('图片地址无效');
    return (await resolve(web(url),metadata(item,url),'export',signal)).data;
  }
  async function resolve(url,item,size,signal){
    const key=keyFor(url,item),variant=size+'\n'+key;
    const preview=size==='cover'||size==='thumb';
    const cached=preview&&previews.get(variant);
    if(cached)return cached;
    if(preview&&item.cover&&posters&&!sources.get(key)){
      const rendered=await posters.get(item,signal,true);
      if(rendered){
        const result=downsize(rendered,size);
        previews.set(variant,result);
        return result;
      }
    }
    // Do not share a thumbnail as the original. Lightbox and export may use
    // it only after every known full-size poster failed.
    const first=preview&&item.small&&!sources.get(key)&&!pending.has(key);
    const candidates=[...new Set([first&&item.small,url,...item.alternate,item.small,...item.alternateSmall])]
      .filter(address=>address&&!placeholderURL(address));
    const budget=preview&&item.cover&&candidates.length>1?Math.min(5000,Math.floor(9000/(candidates.length-1))):0;
    let failure,restricted=false;
    for(const address of candidates){
      try{
        const image=await source(address,item,signal,size==='full',address===candidates.at(-1)?0:budget);
        if(!preview)return image;
        await yieldTurn();
        signal?.throwIfAborted();
        const shared=previews.get(variant);
        if(shared)return shared;
        const result=downsize(image,size);
        previews.set(variant,result);
        return result;
      }catch(error){
        signal?.throwIfAborted();
        failure=error;
        restricted ||= [401,403,429].includes(error.status);
      }
    }
    // A placeholder, a failed CDN request and undecodable bytes can all be
    // replaced by a site's own lazy loader. Only replay a registered GET list.
    if(!restricted&&item.cover&&posters){
      const rendered=await posters.get(item,signal);
      if(rendered){
        if(!preview)return rendered;
        const result=downsize(rendered,size);
        previews.set(variant,result);
        return result;
      }
    }
    throw failure||Error('未找到可用图片');
  }
  async function handle(req){
    try{
      const parsed=new URL(req.url),url=web(parsed.searchParams.get('url'));
      const item=allowed.get(url),size=parsed.searchParams.get('size')||'cover';
      if(parsed.protocol!=='mhimg:'||!item||!['full','cover','thumb'].includes(size)){
        return new Response(null,{status:404});
      }
      req.signal?.throwIfAborted();
      const image=await resolve(url,item,size,req.signal);
      return new Response(image.data,{headers:{
        'Content-Type':'image/'+(image.type==='jpg'?'jpeg':image.type),
        'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'
      }});
    }catch{return new Response(null,{status:req.signal?.aborted?499:502});}
  }
  function cached(url,row){
    const key=keyFor(url,metadata(row,url));
    return (previews.get('cover\n'+key)||previews.get('thumb\n'+key)||sources.get(key))?.data;
  }
  return {register,cached,clear:()=>allowed.clear(),purge(){posters?.clear();allowed.clear();sources.clear();previews.clear();},handle,original};
}

module.exports={createImages,renderedCovers,readPosters};
