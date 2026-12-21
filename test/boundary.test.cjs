'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('独立源码不含预设服务、网站、登录状态或发布模块',()=>{
  const home=path.resolve(__dirname,'..');
  assert.equal(require('../src/main/edition.cjs').official,false);
  assert.deepEqual(require('../src/main/search/defaults.cjs').defaults,[]);
  for(const f of ['hot.cjs','updates.cjs','release-sources.json','network-services.json','scene-catalog.cjs','sites.json','wechat-group.png'])
    assert.equal(fs.existsSync(path.join(home,f)),false,f);
  const methods=fs.readFileSync(path.join(home,'src','preload','preload.cjs'),'utf8');
  assert.match(methods,/'search'/);assert.match(methods,/'play'/);
  assert.doesNotMatch(methods,/sceneGallery|checkUpdates|componentUpdates/);
  assert.ok(require('../src/main/manual.cjs').manualSections().length>5);
});
