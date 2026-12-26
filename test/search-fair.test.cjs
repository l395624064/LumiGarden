'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {runSearch}=require('../src/main/search/search.cjs');
const {validateSites}=require('../src/main/library/library.cjs');
function scenario(count=24,max=120,limitScope='site',tracker={live:0,peak:0}){
  const sites=validateSites(Array.from({length:count},(_,i)=>({name:'s'+i,url:'https://s'+i+'.invalid',profiles:[{search:'/s?q={q}',wait:0,templates:['links']}]})),['links']);
  const flow={tracker,log:[],ctrl:new AbortController(),sites,fail:new Set()};
  flow.args={sites,opts:{keyword:'样本',max,limitScope,priority:'auto',dedupe:true,pageBatch:3},cursor:{},signal:flow.ctrl.signal,update(){},retryMs:0,workers:3,
    makePage(origin){
      tracker.peak=Math.max(tracker.peak,++tracker.live);
      let url;
      const id=Number(new URL(origin).hostname.split('.')[0].slice(1));
      return {url:()=>url,close(){--tracker.live},async load(u){url=u;await new Promise(r=>setImmediate(r));},
        async call(fn,opt){
          const list=opt.mode==='list';
          flow.log.push((list?'L':'D')+id);
          if(list&&flow.empty?.has(id))return {items:[],next:''};
          if(list&&flow.fail.delete(id))throw Error('network');
          if(!list)return {items:[{streams:[{url:url+'.mp4',type:'video'}]}]};
          const start=url.endsWith('next')?12:0;
          const items=Array.from({length:12},(_,i)=>({title:'样本 '+id+' '+(i+start),url:origin+'/video/'+(i+start),tags:[],actors:[],magnets:[],images:[]}));
          return {items,next:start?'':origin+'/next'};
        }};
    }};
  return flow;
}
test('24 sites get one list turn before detail work; no repeated list or lost rows',async()=>{
  const f=scenario();let result=await runSearch(f.args);
  assert.equal(new Set(f.log.slice(0,24).filter(x=>x.startsWith('L'))).size,24);
  assert(result.statuses.every(x=>x.read>=1&&x.read<=4));
  assert(result.scanned<=96);assert(result.hasMore);
  const first=result.items.map(x=>x.id);
  let batches=1;
  while(result.hasMore&&batches++<26)result=await runSearch(f.args);
  assert.equal(result.items.length,576);assert.equal(result.hasMore,undefined);
  assert.equal(new Set(result.items.map(x=>x.url)).size,576);
  assert.deepEqual(result.items.slice(0,first.length).map(x=>x.id),first);
  assert.equal(f.log.filter(x=>x.startsWith('L')).length,48);
  assert(f.tracker.peak<=3);assert.equal(f.tracker.live,0);
});
test('small shared caps rotate across all sites including site-order sorting',async()=>{
  const f=scenario(20,3,'all');f.args.opts.priority='site';
  for(let i=0;i<7;i++)assert.equal((await runSearch(f.args)).scanned,3*(i+1));
  assert.equal(new Set(f.log.filter(x=>x.startsWith('L'))).size,20);
});
test('two tabs share capacity and release on cancel',async()=>{
  const t={live:0,peak:0},a=scenario(23,10,'site',t),b=scenario(26,10,'site',t);
  const result=Promise.all([runSearch(a.args),runSearch(b.args)]);
  setImmediate(()=>a.ctrl.abort());
  const [x,y]=await result;
  assert(x.stopped);assert(y.statuses.every(s=>s.read));assert(t.peak<=3);assert.equal(t.live,0);
});
test('retry goes behind the last untouched site, rail filter advances only selected site',async()=>{
  const f=scenario(21);f.args.attempts=3;f.fail.add(0);
  const r=await runSearch(f.args);
  assert(f.log.lastIndexOf('L0')>f.log.indexOf('L20'));assert(r.statuses.every(s=>s.read));
  const counts=r.statuses.map(s=>s.read);assert.equal(f.tracker.live,0);
  const next=await runSearch({...f.args,resumeSite:f.sites[2].id});
  assert(next.statuses[2].read>counts[2]&&next.statuses[2].read<=counts[2]+8);assert(next.statuses.every((s,i)=>i===2||s.read===counts[i]));
});
test('profiles rotate without giving one site extra slots',async()=>{
  const f=scenario(8,1);const s=f.sites[0];s.profiles.push({...s.profiles[0],search:'/alt?q={q}'});
  await runSearch(f.args);
  const r=await runSearch(f.args);
  assert.deepEqual(r.statuses.slice(0,2).map(s=>s.read),[1,1]);assert.equal(r.scanned,16);
});
test('under memory pressure both tabs share one slot and resume when memory recovers',async t=>{
  const os=require('node:os');
  let free=512;
  t.mock.method(os,'freemem',()=>free*1024*1024);
  const tracker={live:0,peak:0},a=scenario(24,120,'site',tracker),b=scenario(16,120,'site',tracker);
  const results=await Promise.all([runSearch(a.args),runSearch(b.args)]);
  assert.equal(tracker.peak,1);assert.equal(tracker.live,0);
  for(const r of results){
    assert.equal(r.scanned,32);assert(r.hasMore);
    assert(r.statuses.every(s=>s.read>0));
  }
  free=4096;
  const r=await runSearch(a.args);
  assert.equal(r.scanned,128);assert.equal(tracker.peak,2);assert.equal(tracker.live,0);
});

test('large searches share a two-page cap, small searches recover after cancellation',async t=>{
  t.mock.method(require('node:os'),'freemem',()=>8*1024**3);
  const tracker={live:0,peak:0},a=scenario(24,1,'site',tracker),b=scenario(20,1,'site',tracker);
  const run=Promise.all([runSearch(a.args),runSearch(b.args)]);
  setImmediate(()=>a.ctrl.abort());
  await run;assert.equal(tracker.peak,2);assert.equal(tracker.live,0);
  await runSearch(scenario(6,1,'site',tracker).args);
  assert.equal(tracker.peak,3);assert.equal(tracker.live,0);
});

test('unused allowances fill other loaded lists without opening a second page',async t=>{
  t.mock.method(require('node:os'),'freemem',()=>8*1024**3);
  const f=scenario(24,6);f.empty=new Set(Array.from({length:10},(_,i)=>i));
  const r=await runSearch(f.args);
  assert.equal(r.scanned,84);
  assert(r.statuses.slice(10).every(s=>s.read===6&&s.pages===1));
  assert.equal(f.tracker.live,0);
});

test('automatic profile only deepens an empty detail and respects explicit selectors',async()=>{
  const f=scenario(1,1);const p=f.sites[0].profiles[0];
  p.autoRules=true;
  p.templates='cards rows catalog online links hidden lazy clean'.split(' ');
  let attempts=0;
  const create=f.args.makePage;
  f.args.makePage=(origin)=>{
    const page=create(origin),original=page.call;
    page.call=async(fn,opt)=>{
      if(opt.mode==='list')return original(fn,opt);
      if(opt.templates.includes('deep')){attempts++;return original(fn,opt);}
      return {items:[{}]};
    };
    return page;
  };
  const first=await runSearch(f.args);
  assert.equal(first.statuses[0].online,1);assert.equal(attempts,1);
  assert(Number.isFinite(first.items[0].matchRank));
  p.selectors={card:'article'};
  const second=await runSearch({...f.args,cursor:{}});
  assert.equal(attempts,1);assert.equal(second.statuses[0].online,0);
});

const rules=require('../src/shared/site-rules.js');
test('only untouched legacy presets auto-expand, preserving stored rules and external search paths',()=>{
  const site={adapter:{search:'/find?name={q}'}};
  const old={name:'官方视频 · 站内搜索',templates:['lazy','official','cards','clean'],wait:1500,search:site.adapter.search};
  const expanded=rules.resolve(site,old);
  assert.equal(expanded.search,old.search);
  assert.deepEqual([...expanded.templates].sort(),'cards clean hidden lazy links official online rows'.split(' '));
  assert.deepEqual(old.templates,['lazy','official','cards','clean']);
  const general={name:'自动识别',wait:1000,templates:'cards rows online links hidden lazy clean'.split(' ')};
  assert.deepEqual([...rules.resolve({},general).templates].sort(),[...rules.standard].sort());
  for(const changed of [{wait:1200},{name:'自定义'},{include:['a']},{exclude:['b']},{selectors:{title:'h1'}},
            {autoRules:false},{templates:[...old.templates,'hd']},{search:'/mine?q={q}'}]){
    const p={...old,...changed};
    assert.equal(rules.resolve(site,p),p);
  }
  for(const id of ['peertube','archive']){
    const p={autoRules:true,templates:[id]};
    assert.equal(rules.resolve(site,p),p);
  }
});
test('explicit preferences survive validation, automatic supplements neither erase custom filters nor add new endpoints',()=>{
  const raw={name:'test',url:'https://group.invalid',profiles:[true,false].map(autoRules=>({
    autoRules,templates:['cards','sub'],wait:500,include:['x'],exclude:['y'],search:'/q?s={q}',selectors:{title:'h2'}
  }))};
  const [site]=validateSites([raw],['cards','sub']);
  for(const [i,p] of site.profiles.entries()){
    const row=rules.resolve(site,p);
    assert.equal(row.autoRules,!i);assert.equal(row.search,p.search);
    assert.deepEqual(row.selectors,p.selectors);assert.deepEqual(row.include,p.include);assert.deepEqual(row.exclude,p.exclude);
    assert.equal(row.templates.includes('hidden'),!i);assert(row.templates.includes('sub'));
    assert.deepEqual(p.templates,['cards','sub']);
  }
});
test('search uses the enhanced profile without saving it or escalating a restricted detail',async()=>{
  const f=scenario(1,1), p=f.sites[0].profiles[0];
  p.autoRules=true;
  const saved=JSON.stringify(p), create=f.args.makePage, seen=[];
  f.args.makePage=origin=>{
    const page=create(origin),original=page.call;
    page.call=async(fn,opt)=>{
      seen.push(opt);
      if(opt.mode==='list')return original(fn,opt);
      return {items:[{accessNote:'请先登录',needsLogin:true}]};
    };
    return page;
  };
  await runSearch(f.args);
  assert(seen.some(q=>q.mode==='detail'));assert(seen.every(q=>q.templates.includes('hidden')&&!q.templates.includes('deep')));
  assert.equal(JSON.stringify(p),saved);
});

test('each site begins its first detail before the remaining cards, including continuation batches',async t=>{
  t.mock.method(require('node:os'),'freemem',()=>8*1024**3);
  const f=scenario(12,3);
  f.args.workers=1;
  for(let round=0;round<2;round++){
    f.log.length=0;
    const result=await runSearch(f.args);
    const reads=f.log.filter(s=>s.startsWith('D'));
    assert.equal(new Set(reads.slice(0,12)).size,12);
    assert.equal(reads.length,36);
    assert.equal(result.items.length,(round+1)*36);
    assert(result.items.every(x=>x.streams.length===1));
    assert.equal(f.tracker.live,0);
  }
});
