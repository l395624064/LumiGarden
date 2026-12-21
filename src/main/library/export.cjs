'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');

function safeName(value, fallback) {
  let name = Array.from(String(value || '').normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '_')
    .trim()).slice(0, 48).join('').replace(/[. ]+$/g, '');
  if (/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(name)) name = '_' + name;
  return name || fallback;
}

function imageType(data) {
  // Reject error pages, login prompts and active HTML/SVG even if a server labels them as images.
  if (!Buffer.isBuffer(data) || data.length < 12) return null;
  const magic = data.toString('hex', 0, 8);
  if (magic.startsWith('ffd8ff')) return 'jpg';
  if (magic === '89504e470d0a1a0a') return 'png';
  if (/^GIF8[79]a/.test(data.toString('latin1', 0, 6))) return 'gif';
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (/^ftyp(?:avif|avis)/.test(data.toString('latin1', 4, 12))) return 'avif';
  if (magic.startsWith('424d') && data.length >= 54) return 'bmp';
  return null;
}

function htmlText(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function buildPage(title, items, offline, failed) {
  const [style, component] = await Promise.all([
    fs.readFile(path.join(__dirname, '../../renderer/library/waterfall.css'), 'utf8'),
    fs.readFile(path.join(__dirname, '../../renderer/library/waterfall.js'), 'utf8')
  ]);
  const json = JSON.stringify(items).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, c => c === '\u2028' ? '\\u2028' : '\\u2029');
  const script = (component + '\nWaterfall.mount(document.getElementById("library"), {offline:' +
    offline + '}).update(' + json + ');').replace(/\r\n?/g, '\n');
  const hash = createHash('sha256').update(script).digest('base64');
  const label = offline ? '离线资源库' : '在线图片预览';
  const note = failed ? '<p>有 ' + failed + ' 张图片未能下载，详情见 library.json。</p>' : '';
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${offline ? "'self' file:" : 'https: http:'}; style-src 'unsafe-inline'; script-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'">
<title>${htmlText(title)} · 光影箱庭 LumiGarden</title>
<style>
body{margin:0;padding:clamp(16px,2.5vw,40px);background:#101214;color:#edf1f3;font:14px/1.5 system-ui,"Microsoft YaHei UI",sans-serif}
header{display:flex;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:20px}
h1{margin:0;margin-right:auto;font-size:22px;overflow-wrap:anywhere}
header span{color:#96a3ae;font-size:12px}header b{color:#55d9bc}header p{flex-basis:100%;margin:0;font-size:12px;color:#edcd86}
.wf-root .wf-toolbar{position:sticky;top:0;z-index:1;background:#101214f5;padding:10px 0;backdrop-filter:blur(8px)}
${style}
</style>
</head>
<body>
<header><h1>${htmlText(title)}</h1><span><b>光影箱庭 LumiGarden</b>　/　${label}</span>${note}</header>
<main id="library"><noscript>请开启 JavaScript 以浏览资源。</noscript></main>
<script>${script}</script>
</body></html>`;
}

// Atomic reservation keeps exports with the same title (including simultaneous ones) separate.
async function reserve(dir, title, offline) {
  const stem = safeName(title, '资源库');
  for (let n = 1; ; n++) {
    const name = stem + (n === 1 ? '' : ' (' + n + ')') + (offline ? '' : '.html');
    const dest = path.join(dir, name);
    try {
      if (offline) await fs.mkdir(dest);
      else await (await fs.open(dest, 'wx')).close();
      return dest;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
}

function makeRecord(item, index) {
  const prefix = String(index + 1).padStart(4, '0');
  const folder = prefix + '-' + safeName(item.code || item.title, '未命名');
  const urls = [...new Set([item.cover, ...(item.images || [])].filter(Boolean))];
  return { item, folder, urls, images: new Map(), failures: [] };
}

async function exportLibrary({ dir, title, items, offline = false, fetchImage, onProgress, signal }) {
  offline = offline === true;
  if (!Array.isArray(items) || !items.length) throw new Error('没有可导出的作品');
  if (offline && typeof fetchImage !== 'function') throw new Error('缺少图片下载器');
  signal?.throwIfAborted();
  const dest = await reserve(dir, title, offline);
  const target = offline ? path.join(dest, 'index.html') : dest;
  let done = 0, failed = 0, total = 1;
  const notify = () => onProgress?.({ done, total, failed });
  const createdFiles = [];
  const createdDirs = [];
  async function write(filename, data) {
    signal?.throwIfAborted();
    const handle = await fs.open(filename, 'wx');
    createdFiles.push(filename);
    try { await handle.writeFile(data, { signal }); }
    finally { await handle.close(); }
  }
  try {
    if (!offline) {
      const page = await buildPage(title, items, false, 0);
      await fs.writeFile(target, page, { signal });
      done = 1;
      notify();
      return { path: target, failed, done, total };
    }

    const records = items.map(makeRecord);
    const jobs = [];
    for (const record of records) {
      signal?.throwIfAborted();
      const folder = path.join(dest, record.folder);
      await fs.mkdir(folder);
      createdDirs.push(folder);
      record.urls.forEach((url, index) => jobs.push({ record, url, index }));
    }
    total = jobs.length;
    notify();
    let cursor = 0;
    let fatalError;
    async function worker() {
      while (cursor < jobs.length && !fatalError) {
        signal?.throwIfAborted();
        const { record, url, index } = jobs[cursor++];
        let data, extension;
        try {
          if (!/^https?:\/\//i.test(url)) throw new Error('不支持的图片地址');
          data = await fetchImage(url, record.item);
          extension = imageType(data);
          if (!extension) throw new Error('没有收到可用图片');
        } catch (error) {
          signal?.throwIfAborted();
          record.failures.push({ url, reason: error.message || '图片下载失败' });
          failed++;
        }
        if (extension) {
          const filename = String(index + 1).padStart(3, '0') + '.' + extension;
          await write(path.join(dest, record.folder, filename), data);
          record.images.set(url, './' + encodeURIComponent(record.folder) + '/' + filename);
        }
        done++;
        notify();
      }
    }
    // Wait for outstanding writes to finish before removing a cancelled export.
    await Promise.all(Array.from({ length: Math.min(4, total) }, () =>
      worker().catch(error => { fatalError ??= error; })));
    if (fatalError) throw fatalError;
    const pages = [], saved = [];
    for (const { item, folder, images, failures } of records) {
      const local = {
        ...item,
        thumbnails: {},
        alternateCovers: [],
        cover: images.get(item.cover) || '',
        images: [...new Set(item.images || [])].map(url => images.get(url)).filter(Boolean)
      };
      const metadata = {
        ...item, folder, localImages: Object.fromEntries(images), failedImages: failures
      };
      const magnets = (item.magnets || []).map(m => m.uri).filter(uri => /^magnet:\?/i.test(uri));
      await write(path.join(dest, folder, 'info.json'), JSON.stringify(metadata, null, 2));
      await write(path.join(dest, folder, 'magnet.txt'), magnets.join('\r\n'));
      const shares=(item.shares||[]).filter(s=>/^https?:\/\//i.test(s.url));
      if(shares.length)await write(path.join(dest,folder,'网盘.txt'),shares.map(s=>
        [s.provider,s.url,s.code?'提取码 '+s.code:''].filter(Boolean).join('  ')).join('\r\n'));
      saved.push(metadata);
      pages.push(local);
    }
    const library = {
      schema: 'magnet-hunter-desktop', schemaVersion: 1, title, updatedAt: new Date().toISOString(),
      imageCount: done - failed, failed, items: saved
    };
    await write(path.join(dest, 'library.json'), JSON.stringify(library, null, 2));
    await write(target, await buildPage(title, pages, true, failed));
    return { path: target, failed, done, total };
  } catch (error) {
    // Only remove paths exclusively created by this run; never recursively delete a selected folder.
    for (const file of createdFiles) await fs.unlink(file).catch(() => {});
    for (const folder of createdDirs) await fs.rmdir(folder).catch(() => {});
    if (offline) await fs.rmdir(dest).catch(() => {});
    else await fs.unlink(dest).catch(() => {});
    throw error;
  }
}

module.exports = { exportLibrary, imageType, buildPage };
