'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const semver=require('semver');
const {clientVersion,metadata}=require('../src/main/extensions/asset-metadata.cjs');
const {validateReel}=require('../src/main/extensions/studio-config.cjs');
const version='2.0.0-beta.64',minAppVersion=version+'.9';
test('商城最小补丁用数字比较，格式与框架比较相互独立',()=>{
  for(const n of [0,1,8,9,10,99,100,999]){
    const id=clientVersion({version,lumiPatch:n});
    assert.equal(semver.gte(id,minAppVersion),n>=9);
  }
  for(const input of [undefined,'009',9.1,-1,1000])assert.equal(clientVersion({version,lumiPatch:input}),version);
  for(const v of ['2.0.0-beta.65','2.0.0-rc.1','2.0.0'])assert(semver.gt(clientVersion({version:v,lumiPatch:0}),minAppVersion));
});
test('四文件包仅支持在最低软件版本填写规范的框架补丁号',()=>{
 const meta={name:'试映',packageId:'lg.test',releaseVersion:'1.0.0',minAppVersion,properties:{
  authors:[{name:'LumiGarden',role:'场景制作'}],summary:'试映',features:['多屏'],usage:'观影',requirements:['三维组件']}};
 assert.deepEqual(metadata('scenes',meta),meta);
 for(const v of ['2.0.0-beta.51.9',version+'.009',version+'.0',version+'.1000',version+'.9.0','2.0.0.9','2.0.0-rc.1.9']){
  assert.throws(()=>metadata('scenes',{...meta,minAppVersion:v}));
 }
 assert.throws(()=>metadata('scenes',{...meta,releaseVersion:minAppVersion}));
});
test('回信公馆 v1.2 只在第十个累计补丁或更高版本启用',()=>{
  const min=version+'.10';
  assert(semver.lt(clientVersion({version,lumiPatch:9}),min));
  assert(semver.eq(clientVersion({version,lumiPatch:10}),min));
  const proto={id:'lg-original-letterhall',model:'studio',screens:3};
  const data=Object.fromEntries(Array.from({length:18},(_,i)=>['track'+i,'AA==']));
  const blank={kind:'hall',revision:2,data};
  for(const variant of [blank,{...blank,kind:'ride'},{...blank,revision:'2'},
    {...blank,revision:3},{...blank,script:'x'},{...blank,data:{...data,track0:'x'.repeat(4000685)}}]){
    assert.throws(()=>validateReel(proto,variant),/互动场景/);
  }
});
test('媒体绑定固定的放映位，不接受脚本、未知版本、空壳或变造的资源',()=>{
 const scene={id:'lg-original-letterhall',model:'studio',screens:3};
 const reel={kind:'hall',revision:1,data:Object.fromEntries(Array.from({length:14},(_,i)=>['a'+i,'AA==']))};
 for(const variant of [null,[],{},reel,{...reel,script:'run'},{...reel,kind:'constructor'},{...reel,revision:2},{...reel,data:{}},{...reel,data:{...reel.data,a0:'a'.repeat(3*1024*1024+1)}}]){
  assert.throws(()=>validateReel(scene,variant),/互动场景/);
 }
});
