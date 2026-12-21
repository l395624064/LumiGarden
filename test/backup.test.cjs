'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {seal,unseal}=require('../src/main/settings/backup.cjs');
const {configFor,buildPackage}=require('../src/main/extensions/extensions.cjs');
const {createTransfer}=require('../src/main/settings/transfer.cjs');
const {portable}=require('../src/main/settings/portable-settings.cjs');
test('私人备份不重用随机数，拒绝口令错误、截断和篡改，解密后使用同一预检',async()=>{
  const entry=require('../src/main/extensions/skin-config.cjs').template;
  const {bytes}=buildPackage(configFor('skins',[entry]));
  const password='local test only';
  const first=await seal(bytes,password);
  assert.notDeepEqual(first,await seal(bytes,password));
  assert.deepEqual(await unseal(first,password),bytes);
  await assert.rejects(unseal(first,'wrong password'));
  await assert.rejects(unseal(first.subarray(1),password));
  const changed=Buffer.from(first);changed[36]^=1;
  await assert.rejects(unseal(changed,password));
  let writes=0;
  const tr=createTransfer({pool:{list:()=>({skins:[],extensions:[]}),reviewed(){writes++;}},getSites:()=>[],getFavorites:()=>null});
  const report=tr.stage([await unseal(first,password)]);
  assert.deepEqual(report.errors,[]);assert.equal(report.items[0].status,'new');assert.equal(writes,0);
  await tr.confirm({token:report.token,cancel:true});assert.equal(writes,0);
});
test('跨版本偏好不包含历史、凭据、隐私开关、设备标识或测速数据',()=>{
  const x=portable({similarLimit:4,privacyHidden:false,cookie:'private',magnetAction:'copy'},
    {quality:'480',sources:['private'],network:{cpu:23},genre:'private',token:'private',roomVolume:31});
  assert.deepEqual(x,{format:'LG-settings-v1',general:{magnetAction:'copy',similarLimit:4},playback:{quality:'480',roomVolume:31}});
});