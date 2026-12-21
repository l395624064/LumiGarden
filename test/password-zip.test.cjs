'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {ZipReader,ZipWriter,Uint8ArrayReader,Uint8ArrayWriter}=require('@zip.js/zip.js');
const {protectZip,unlockZip,createZipImport}=require('../src/main/settings/password-zip.cjs');
const {inspectZip,readMember}=require('../src/main/extensions/extension-package.cjs');
const {sampleConfig,buildPackage,readExtension}=require('../src/main/extensions/extensions.cjs');
const {createTransfer}=require('../src/main/settings/transfer.cjs');
const {seal}=require('../src/main/settings/backup.cjs');
const sample=()=>buildPackage(sampleConfig('skins')).bytes;
const input=b=>new Uint8ArrayReader(b),output=()=>new Uint8ArrayWriter();
const options={useWebWorkers:false};
test('导出通用 ZIP AES-256，无需应用格式即可逐项解压，中文密码可读',async()=>{
  const password='自选密码123',bytes=sample(),encrypted=await protectZip(bytes,password);
  assert.equal(encrypted.readUInt32LE(),0x04034b50);
  assert.notDeepEqual(encrypted,await protectZip(bytes,password));
  const r=new ZipReader(input(encrypted),options);
  try{
    const list=await r.getEntries();
    assert.deepEqual(list.map(e=>e.filename),['manifest.json','skins.json']);
    for(const e of list){
      assert.ok(e.encrypted&&!e.zipCrypto);
      assert.equal(e.extraFieldAES.strength,3);
      const raw=await e.getData(output(),{password,checkAuthenticationCode:true});
      assert.deepEqual(Buffer.from(raw),readMember(inspectZip(bytes).get(e.filename)));
    }
  }finally{await r.close();}
  assert.deepEqual(readExtension(await unlockZip(encrypted,password)),readExtension(bytes));
  await assert.rejects(protectZip(bytes,''),/密码/);
  await assert.rejects(unlockZip(encrypted,'wrong'),/密码/);
  const damaged=Buffer.from(encrypted);
  const entry=[...inspectZip(damaged,true).values()][0];
  entry.data[entry.data.length-1]^=1;
  await assert.rejects(unlockZip(damaged,password),/损坏/);
});
test('带密码的外部 Store、Deflate 和传统 ZIP 也走相同目录检查',async()=>{
  const bytes=sample();
  for(const [zipCrypto,level] of [[true,0],[true,6],[false,0],[false,6]]){
    const writer=new ZipWriter(output(),{...options,level,password:'1234',zipCrypto});
    for(const e of inspectZip(bytes).values())await writer.add(e.name,input(readMember(e)));
    const file=Buffer.from(await writer.close());
    assert.equal(readExtension(await unlockZip(file,'1234')).id,readExtension(bytes).id);
    await assert.rejects(unlockZip(file,'0000'),/密码|损坏/);
    const malformed=Buffer.from(file);
    malformed[30]=0x2f;
    await assert.rejects(unlockZip(malformed,'1234'));
  }
});
test('明文、多个密码与旧版备份混合导入，错误重试、取消、预检均不写入',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lg-test-zip-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  const bytes=sample(),paths=[];
  for(const [name,file] of [['normal.zip',bytes],['first.zip',await protectZip(bytes,'one')],
    ['second.zip',await protectZip(bytes,'two')],['backup.lgbackup',await seal(bytes,'old test pass')],
    ['broken.zip',Buffer.from('invalid')]]){
    const p=path.join(dir,name);
    paths.push(p);fs.writeFileSync(p,file);
  }
  let writes=0;
  const tr=createTransfer({pool:{list:()=>({skins:[],extensions:[]}),reviewed(){writes++;}},getSites:()=>[],getFavorites:()=>null});
  const imp=createZipImport(tr.stage);
  const aborted=imp.start(paths);
  assert.equal(await imp.unlock({...aborted,cancel:true}),null);
  await assert.rejects(imp.unlock({...aborted,password:'one'}));
  const a=imp.start(paths);
  assert.equal(a.filename,'first.zip');
  assert.equal(JSON.stringify(a).includes(dir),false);
  await assert.rejects(imp.unlock({...a,password:'bad'}),/密码/);
  const b=await imp.unlock({...a,password:'one'});
  assert.equal(b.filename,'second.zip');
  await assert.rejects(imp.unlock({...a,password:'one'}));
  const c=await imp.unlock({...b,password:'two'});
  assert.equal(c.legacy,true);
  const review=await imp.unlock({...c,password:'old test pass'});
  assert.equal(review.items.length,4);
  assert.deepEqual(review.errors.map(e=>e.name),['broken.zip']);
  await tr.confirm({token:review.token,cancel:true});
  const sitesOnly=imp.start([paths[1]],'sites');
  const denied=await imp.unlock({...sitesOnly,password:'one'});
  assert.equal(denied.items.length,0);
  assert.equal(denied.errors.length,1);
  tr.clear();
  assert.equal(writes,0);
});
