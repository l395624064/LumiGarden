'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const inventory = require('../scripts/runtime-files.json');
const read = rel => fs.readFileSync(path.join(root,rel),'utf8');

test('源码、文档和工具分开，运行清单与源码树一致', () => {
  const top = fs.readdirSync(root,{withFileTypes:true}).filter(f=>f.isFile() && /\.(?:[cm]?js|css|html)$/.test(f.name));
  assert.equal(top.length,0);
  const files = fs.readdirSync(path.join(root,'src'), {recursive:true})
    .map(n=>'src/'+n.replaceAll('\\','/'))
    .filter(n=>fs.statSync(path.join(root,n)).isFile());
  assert.deepEqual(inventory, ['package.json',...files].sort());
  assert.ok(inventory.includes(require('../package.json').main));
  for (const n of files) assert.doesNotMatch(n, /(?:^|\/)(?:sites(?:\.previous)?\.json|history\.json|watch\.json|preferences\.json|extensions\.json|site-login-state\.json|playlist-capture\.json|Cookies|Local Storage|Session Storage|Partitions|\.env|network-services\.json|release-sources\.json|hot\.cjs|updates\.cjs|scene-catalog\.cjs|wechat-group\.png)(?:$|\/)/i);
});

test('模块依赖、网页入口、样式资源均在运行清单内', () => {
  for (const file of inventory) {
    if (!/\.(?:js|cjs|html|css)$/.test(file)) continue;
    const body=read(file);
    const re=file.endsWith('.html') ? /(?:src|href)="([^"]+)"/g :
      file.endsWith('.css') ? /url\(['"]?([.\w/-]+)['"]?\)/g :
      /(?:require\(\s*|import\(\s*|from\s+)['"](\.\.?\/[\w./-]+)['"]/g;
    for(const m of body.matchAll(re)){
      const target=path.posix.join(path.posix.dirname(file),m[1]);
      assert.ok(inventory.includes(target), file+' → '+target);
    }
  }
});
