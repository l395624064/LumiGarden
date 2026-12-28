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

test('slow mass searches stream first details while the tail keeps its list slots',async t=>{
  const f=scenario(36,3);
  let tick=Date.now();
  t.mock.method(Date,'now',()=>tick);
  t.mock.method(require('node:os'),'freemem',()=>8*1024**3);
  const make=f.args.makePage;
  f.args.makePage=(origin)=>{
    const p=make(origin),read=p.call;
    p.call=async(fn,opt)=>{
      if(opt.mode==='list')tick+=1500;
      return read(fn,opt);
    };
    return p;
  };
  const result=await runSearch(f.args);
  const order=f.log.map(x=>x[0]).join('');
  assert(order.indexOf('D')>=1&&order.indexOf('D')<order.lastIndexOf('L'));
  assert.equal(f.log.filter(x=>x[0]==='L').length,36);
  assert.equal(new Set(f.log.filter(x=>x[0]==='D').slice(0,36)).size,36);
  assert(result.statuses.every(x=>x.read>=1));
  assert.equal(f.tracker.live,0);assert(f.tracker.peak<=2);
});

test('auto catalogues re-read a late mount, hydrate only matches and avoid replaying settled empty lists',async()=>{
  const f=scenario(12,1);
  for(const s of f.sites.slice(0,2))Object.assign(s.profiles[0],{
    search:'',autoRules:true,templates:'cards rows catalog online links hidden lazy clean'.split(' ')
  });
  const make=f.args.makePage,reads=[0,0],hydrated=[];
  f.args.attempts=3;
  f.args.makePage=origin=>{
    const p=make(origin),read=p.call,id=+new URL(origin).hostname.split('.')[0].slice(1);
    if(id>1)return p;
    p.call=async(fn,opt,extra)=>{
      if(fn.name!=='inspectPage')return false;
      if(opt.mode!=='list')return read(fn,opt);
      assert.equal(extra?.deferCovers,true);
      reads[id]++;
      const list=await read(fn,opt);
      for(const [i,item]of list.items.entries())if(id===0||reads[id]<2||i)item.title='其他';
      return {...list,completeCovers:async wanted=>hydrated.push(wanted.length)};
    };
    p.readySoon=async kind=>kind==='settled';
    p.waitForMount=async()=>id===1;
    return p;
  };
  const out=await runSearch(f.args);
  assert.equal(out.statuses[0].settledEmpty,true);assert.equal(out.statuses[0].read,0);
  assert.equal(out.statuses[1].online,1);assert(out.statuses[1].catalogUsed);
  assert.deepEqual(reads,[1,2]);assert.deepEqual(hydrated,[1]);
  assert.equal(f.tracker.live,0);
});

test('two hydrated misses cool down only auto lists; empty shells still get their last retry',async()=>{
  const f=scenario(12,1),make=f.args.makePage,reads=[0,0,0,0];
  f.args.attempts=3;
  for(const s of f.sites.slice(0,4))Object.assign(s.profiles[0],{
    search:'',autoRules:true,templates:'cards rows catalog online links hidden lazy clean'.split(' ')
  });
  f.args.makePage=origin=>{
    const p=make(origin),call=p.call,id=+new URL(origin).hostname.split('.')[0].slice(1);
    if(id>3)return p;
    p.call=async(fn,opt)=>{
      if(fn.name!=='inspectPage')return false;
      if(opt.mode!=='list')return call(fn,opt);
      reads[id]++;
      if(id===1&&reads[id]<=2)return {items:[],next:''};
      if(id===3&&reads[id]===1)throw Error('network');
      const list=await call(fn,opt);
      if(id===0||id===2&&reads[id]<2||id===3&&reads[id]===2)for(const i of list.items)i.title='其他';
      return list;
    };
    p.readySoon=async()=>false;
    return p;
  };
  const result=await runSearch(f.args);
  assert.deepEqual(reads,[2,3,2,3]);
  assert.equal(result.statuses[0].settledEmpty,true);
  for(const index of [1,2,3])assert.equal(result.statuses[index].online,1);
  assert.equal(f.tracker.live,0);
});

test('a text-only index must never expose a non-video row during or after probing',async()=>{
  const f=scenario(1,3),make=f.args.makePage;
  f.args.makePage=origin=>{
    const p=make(origin),read=p.call;
    p.call=async(fn,opt)=>{
      if(opt.mode==='list'){
        const list=await read(fn,opt);
        list.items.forEach(x=>x.videoProbe=true);
        return list;
      }
      if(p.url().endsWith('/0'))return {items:[{title:'普通文章',images:['/still.jpg']}]};
      if(p.url().endsWith('/1'))return {items:[{accessNote:'需登录',stream:[]}]};
      return read(fn,opt);
    };
    return p;
  };
  f.args.update=r=>assert(r.items.every(x=>x.streams.length));
  const out=await runSearch(f.args);
  assert.equal(out.items.length,1);assert(out.items[0].url.endsWith('/2'));
  assert(!out.items[0].videoProbe);
});

test('two unchanged submissions to the same auto form retire only a redundant third try in large batches',async()=>{
  const f=scenario(12,1),make=f.args.makePage,tries=Array(6).fill(0);
  f.args.attempts=3;
  for(const s of f.sites.slice(0,tries.length))Object.assign(s.profiles[0],{
    search:'',autoRules:true,templates:'cards rows catalog online links hidden lazy clean'.split(' ')
  });
  f.sites[3].profiles[0].selectors={title:'h2'};
  f.sites[4].profiles[0].autoRules=false;
  f.args.makePage=origin=>{
    const p=make(origin),call=p.call,id=+new URL(origin).hostname.split('.')[0].slice(1);
    if(id>=tries.length)return p;
    let sent=false;
    p.settled=async()=>{};
    p.call=async(fn,opt)=>{
      if(fn.name==='submitSearch'){
        sent=true;tries[id]++;
        if(id===2&&tries[id]===1)throw Error('network');
        if(id===5)await p.load(origin+'/form/'+tries[id]);
        return true;
      }
      if(fn.name!=='inspectPage')return false;
      if(opt.mode!=='list')return call(fn,opt);
      const list=await call(fn,opt);
      if(!sent){
        for(const i of list.items)i.title='其他';
        return list;
      }
      if(id===1&&tries[id]===2||id===2&&tries[id]===3)return list;
      return {items:[],next:'',unchanged:true};
    };
    return p;
  };
  const result=await runSearch(f.args);
  assert.deepEqual(tries,[2,2,3,3,3,3]);
  assert.equal(result.statuses[0].settledEmpty,true);
  assert.match(result.statuses[0].lastError,/提交后搜索结果未更新/);
  for(const i of [1,2])assert.equal(result.statuses[i].online,1);
  assert.equal(f.tracker.live,0);
});
