'use strict';

const {runSearch,pageKey}=require('./search.cjs');
const {collect,web,magnetId}=require('../library/library.cjs');

const text=value=>String(value||'').normalize('NFKC').replace(/\s+/g,' ').trim();
const norm=value=>text(value).toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const list=values=>Array.isArray(values)?values:[];
const usable=value=>norm(value).length>=2&&!/^(?:未知|暂无|无|未知番号|unknown|none|null|n\/a|电影|影片|高清|中字|[0-9]+p|[248]k)$/i.test(text(value));

// Keep the common title of seasons and sequels instead of searching for the
// exact same episode. Do not remove a lone number from a title like "1917".
function core(value){
  const title=text(value);
  const name=(title.match(/《([^》]+)》/)?.[1]||title).split(/[:：|]|\s+[-–—]\s+/)[0];
  const base=name.replace(/[(【\[].*$/u,'')
    .replace(/第[一二三四五六七八九十百\d]+[季部集话章篇].*$/u,'')
    .replace(/\b(?:(?:season|part|chapter|episode|vol\.?)\s*(?:\d+|[ivx]+)|s\d+(?:e\d+)?)\b.*/i,'')
    .replace(/(?:\s+(?:[ivx]+|\d+)|(?<=\p{Script=Han})\d+)$/iu,'').trim();
  return usable(base)?base:title;
}

function keywords(seed){
  const genre=list(seed.tags).filter(usable);
  const primary=core(seed.title);
  const prefix=text(seed.code).match(/^([a-z]{2,10})[-_ ]?\d/i)?.[1];
  const queries=[primary,core(seed.series),list(seed.actors).find(usable),
    genre.find(v=>!/^(剧情|其他|其它|drama|movie|film)$/i.test(v))||genre[0],prefix,seed.code];
  const unique=new Map();
  for(const value of queries){
    const term=text(value).slice(0,100);
    if(usable(term)&&!unique.has(norm(term)))unique.set(norm(term),term);
    if(unique.size===3)break;
  }
  return unique.size?[...unique.values()]:[primary||text(seed.code)].filter(Boolean);
}

function scorer(seed){
  const title=norm(seed.title),base=norm(core(seed.title)),series=norm(seed.series),code=norm(seed.code);
  const actors=new Set(list(seed.actors).filter(usable).map(norm));
  const tags=new Set(list(seed.tags).filter(usable).map(norm));
  const region=norm(seed.region);
  const common=(values,index)=>new Set(values.map(norm).filter(v=>index.has(v))).size;
  return item=>{
    const candidate=norm(item.title);
    let score=0;
    if(title&&candidate===title)score+=160;
    else if(base.length>=2&&candidate.includes(base))score+=80;
    if(code&&code===norm(item.code))score+=160;
    if(series&&(series===norm(item.series)||candidate.includes(series)))score+=100;
    score+=Math.min(3,common(item.actors,actors))*24;
    score+=Math.min(4,common(item.tags,tags))*10;
    if(region&&region===norm(item.region))score+=5;
    return score+(item.magnets.length?2:item.shares.length?1:0);
  };
}

function accumulate(previous,current,term){
  // runSearch reports cumulative progress for a round, so only add *completed*
  // rounds. Snapshot the mutable records before sending them to the UI.
  return current.map((row,i)=>{
    const old=previous[i];
    const merged={...row,message:term.slice(0,30)+' · '+row.message};
    if(old){
      for(const key of ['errors','pages','read'])merged[key]+=old[key];
      if(!row.lastError&&old.lastError){
        merged.lastError=old.lastError;
        merged.message+=' · '+old.lastError;
      }
    }
    return merged;
  });
}

async function runSimilar({sites,opts,signal,makePage,update}){
  const seed={...opts.similar,title:opts.similar?.title||opts.keyword};
  const terms=keywords(seed),score=scorer(seed);
  if(!terms.length)throw Error('未识别到用于搜相似的片名或资料');
  const max=Math.max(1,Math.min(500,Math.floor(Number(opts.max)||20)));
  const excluded=new Set(list(seed.hashes).map(h=>magnetId('magnet:?xt=urn:btih:'+h)).filter(Boolean));
  const originals=new Set([seed.url,...list(seed.sourceUrls)].filter(u=>web(u)).map(pageKey));
  const visited=new Set(),directHashes=new Set();
  function acceptCandidate(item,direct){
    const key=pageKey(item.url);
    if(originals.has(key)||(!direct&&visited.has(key)))return false;
    const hashes=item.magnets.map(m=>magnetId(m.uri)).filter(Boolean);
    if(hashes.length&&hashes.every(h=>excluded.has(h)||directHashes.has(h)))return false;
    if(direct)hashes.forEach(h=>directHashes.add(h));
    else visited.add(key);
    return true;
  }
  const accumulated=[];
  let scanned=0,statuses=[];
  function ranked(items){
    const merged=collect(items,{keyword:'',dedupe:true,max,priority:opts.priority},true);
    return merged.map(item=>({item,score:score(item)})).sort((a,b)=>b.score-a.score).map(r=>r.item);
  }
  for(let i=0;i<terms.length&&scanned<max&&!signal.aborted;i++){
    const term=terms[i],left=max-scanned;
    // Reserve slots for other dimensions and redistribute unspent slots.
    const limit=i===terms.length-1?left:Math.ceil(left/2);
    function rows(items){
      return items.flatMap(item=>{
        const magnets=item.magnets.filter(m=>!excluded.has(magnetId(m.uri)));
        if(item.magnets.length&&!magnets.length)return [];
        return [{...item,magnets,id:'sim'+i+'-'+item.id}];
      });
    }
    const state=await runSearch({sites,makePage,signal,acceptCandidate,
      opts:{...opts,keyword:term,field:'all',max:limit,dedupe:false},
      update:part=>update({
        items:ranked(accumulated.concat(rows(part.items))),scanned:scanned+part.scanned,
        statuses:accumulate(statuses,part.statuses,term),final:false
      })});
    accumulated.push(...rows(state.items));
    statuses=accumulate(statuses,state.statuses,term);
    scanned+=state.scanned;
  }
  return {items:ranked(accumulated),statuses,scanned,final:true,stopped:signal.aborted};
}

module.exports={runSimilar};
