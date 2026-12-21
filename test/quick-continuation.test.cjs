'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const script=fs.readFileSync(path.join(__dirname,'../src/renderer/discover/discover.js'),'utf8');
function session(){
  const pages=new Map(),calls=[],messages=[],opened=new Set();
  const viewport={scrollTop:125,hidden:true,append(){}};
  const api={async quickOpen({id,itemIds}){
    calls.push([id,...itemIds]);
    const size=opened.size;
    for(const key of itemIds)opened.add(key);
    return {opened:opened.size-size,already:itemIds.length-(opened.size-size),lookups:0};
  }};
  const ctx=vm.createContext({api,pages,view:'result',currentId:'A',theater:{openQuick(){}},
    $:()=>viewport,btn:()=>({}),toast:m=>messages.push(m),ensureUnlocked:()=>true});
  vm.runInContext(script+'\nwatchConfig={quickOpen:true};',ctx);
  function tab(id,visible,screen){
    const p={id,visible,screen,more:{hidden:true},flow:{viewportIds:()=>p.screen}};
    pages.set(id,p);
    return p;
  }
  const p=tab('A',[1,2,3,4,5,6,7,8,9],[3,4]);
  return {tab,p,ctx,api,calls,messages,opened,viewport,click:()=>ctx.quickOpenPage(ctx.currentId)};
}
test('same viewport continues in order from the middle, ends without wrap or scrolling',async()=>{
  const {click,calls,messages,viewport}=session();
  for(let i=0;i<5;i++)await click();
  assert.deepEqual(calls,[['A',3,4],['A',5,6],['A',7,8],['A',9]]);
  assert.equal(viewport.scrollTop,125);
  assert.equal(messages.at(-1),'已到当前列表末尾');
  assert.ok(!messages.some(m=>m.includes('正在放映')));
});
test('a clipped row continues, a new visible card takes priority, filters reset the cursor',async()=>{
  const {click,p,calls}=session();
  await click();
  p.screen=[4];await click();
  p.screen=[7,8];await click();
  p.quickCursor=null;p.quickEpoch=Symbol();p.visible=[8,7,6,5];p.screen=[8,7];await click();
  assert.deepEqual(calls,[['A',3,4],['A',5],['A',7,8],['A',8,7],['A',6,5]]);
});
test('search tabs keep independent progress, and a locked library is not opened',async()=>{
  const {click,ctx,tab,calls}=session();
  await click();
  const b=tab('B',[11,12],[11]);ctx.currentId='B';await click();
  ctx.currentId='A';await click();
  ctx.currentId='B';b.personal=true;ctx.ensureUnlocked=()=>false;await click();
  ctx.ensureUnlocked=()=>true;await click();
  assert.deepEqual(calls,[['A',3,4],['B',11],['A',5,6],['B',12]]);
});
test('manually opened duplicates are skipped, including fully duplicate subsequent batches',async()=>{
  const {click,calls,opened}=session();
  for(const i of [3,4,5,6])opened.add(i);
  await click();
  assert.deepEqual(calls,[['A',3,4],['A',5,6],['A',7,8]]);
});
test('continue requests at most one further page and uses new filtered results',async()=>{
  const {click,calls,p}=session();
  p.visible=[3,4];p.more.hidden=false;
  let n=0;
  p.resume=async()=>{if(++n===1)p.visible.push(7,8);};
  await click();await click();await click();
  assert.equal(n,2);
  assert.deepEqual(calls,[['A',3,4],['A',7,8]]);
});
test('a late page cannot start videos after a filter, tab or scroll change',async()=>{
  for(const change of ['filter','tab','scroll']){
    const {click,calls,p,ctx,viewport}=session();
    p.visible=[3,4];p.more.hidden=false;
    p.resume=async()=>{
      if(change==='filter')p.quickEpoch=Symbol();
      if(change==='tab')ctx.currentId='B';
      if(change==='scroll')viewport.scrollTop+=300;
      p.visible.push(8,9);
    };
    await click();await click();
    assert.deepEqual(calls,[['A',3,4]]);
  }
});
test('a batch without usable sources does not trap the next click',async()=>{
  const {api,click,messages,calls}=session();
  const run=api.quickOpen;
  api.quickOpen=async()=>({opened:0,already:0,lookups:2});
  await click();
  assert.match(messages.at(-1),/下一批/);
  api.quickOpen=run;
  await click();
  assert.deepEqual(calls,[['A',5,6]]);
  assert.equal(messages.at(-1),'已追加 2 部');
});
test('a double click cannot overlap, declining or cancelling does not consume the next group',async()=>{
  const {api,p,click,calls}=session();
  await click();
  const run=api.quickOpen;let resolve;
  api.quickOpen=()=>new Promise(r=>{resolve=r;});
  const first=click();await click();
  resolve({declined:true,opened:0});await first;
  api.quickOpen=async()=>({cancelled:true});await click();
  api.quickOpen=run;await click();
  assert.deepEqual(calls,[['A',3,4],['A',5,6]]);
  assert.ok(p.quickCursor.passed.has(6));
});
