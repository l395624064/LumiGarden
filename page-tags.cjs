'use strict';

const { officialSite, platformConfig } = require('./platforms.cjs');

// A platform host also serves search, sign-in, and redirect pages. Fetch
// only public work paths, without forwarding account or tracking parameters.
function work(value) {
  if (typeof value !== 'string' || value.length > 8192) return;
  const platform = officialSite(value);
  const config = platformConfig(platform);
  if (!config?.work || !Array.isArray(config.workHosts)) return;
  const page = new URL(value);
  if (page.protocol !== 'https:' || !config.workHosts.includes(page.hostname)) return;
  try {
    if (!new RegExp(config.work, config.workFlags || '').test(page.pathname)) return;
  } catch { return; }
  const { partParam, partPath } = config;
  const part = partParam && page.searchParams.get(partParam);
  page.search = page.hash = '';
  if (partPath && page.pathname.startsWith(partPath)) {
    // The canonical trailing slash avoids a redirect on pages from search.
    if (!page.pathname.endsWith('/')) page.pathname += '/';
    if (/^[1-9]\d{0,4}$/.test(part)) page.searchParams.set(partParam, part);
  }
  return { platform, config, href: page.href };
}

function siteLabel(page, value) {
  const name = value.normalize('NFKC').toLowerCase();
  return [page.platform, page.config.name].some(label => label?.normalize('NFKC').toLowerCase() === name);
}

function authorLink(raw, origin) {
  if (!origin || typeof raw !== 'string' || !/^(?:https?:)?\/\//i.test(raw)) return;
  try {
    const link = new URL(raw, origin);
    if (link.username || link.password || link.port) return;
    link.protocol = 'https:';
    const id = link.pathname.match(/^\/([1-9]\d{0,19})(?:\/|$)/)?.[1];
    if (link.origin === origin && id) return { authorId:id, authorUrl:origin+'/'+id };
  } catch { /* Ignore invalid profile links, keeping the displayed name. */ }
}

function decode(value) {
  const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
  return value.replace(/&(amp|quot|apos|lt|gt|nbsp|#\d{1,7}|#x[\da-f]{1,6});/gi, (_, name) => {
    if (name[0] !== '#') return entities[name.toLowerCase()];
    const n = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '';
  });
}
function attributes(tag) {
  const attrs = Object.create(null);
  for (const m of tag.matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/g))
    attrs[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4]);
  return attrs;
}

function authorCredit(value, page) {
  for (const row of [value].flat()) {
    const raw = typeof row === 'string' ? row : row?.name;
    if (typeof raw !== 'string') continue;
    const author = raw.replace(/\s+/g, ' ').trim().replace(/^@\s*/, '');
    if (!author || author.length > 100 || !/[\p{L}\p{N}]/u.test(author) ||
        /(?:https?:\/\/|[<>\u0000-\u001f]|^(?:作者|UP\s*主|未知|匿名|关注|已关注|unknown)$)/i.test(author) || siteLabel(page, author)) continue;
    return { author, ...authorLink(row.url, page.config.authorOrigin) };
  }
}

function extract(html, page, authorOnly) {
  const explicit = [], genres = [];
  let credit;
  // Never execute page scripts or take a recommendation from a nested list.
  const markup = html.replace(/<!--[\s\S]*?(?:-->|$)|<(script|style|template|noscript|textarea)\b([^>]*)>([\s\S]*?)(?:<\/\1\s*>|$)/gi,
    (_, name, attrs, body) => {
      if (name?.toLowerCase() === 'script' && attrs.length < 4096 && body.length < 128 * 1024 &&
          attributes(attrs).type === 'application/ld+json') {
        try {
          const data = JSON.parse(body);
          const roots = [data?.['@graph'] || data].flat();
          for (const obj of roots) {
            if (!['VideoObject', 'Movie', 'TVEpisode', 'TVSeries'].includes(obj?.['@type'])) continue;
            const href = obj.url || obj.mainEntityOfPage?.['@id'] || obj.mainEntityOfPage || obj['@id'];
            if (work(href)?.href !== page.href) continue;
            if (authorOnly) credit ||= authorCredit(obj.author, page) || authorCredit(obj.creator, page);
            for (const genre of [obj.genre].flat()) if (typeof genre === 'string') genres.push(genre);
          }
        } catch { /* Incomplete or non-JSON structured data. */ }
      }
      return ' ';
    });
  const head = markup.split(/<\/head\s*>|<body\b/i, 1)[0];
  if (/<title\b[^>]*>\s*(?:安全验证|人机验证|请先登录|登录|访问受限|access denied)/i.test(head)) return [];
  if (credit) return credit;
  for (const [meta] of head.matchAll(/<meta\b[^>]{1,2048}>/gi)) {
    const attrs = attributes(meta);
    const key = (attrs.property || attrs.name || '').toLowerCase();
    if (authorOnly && /^(?:author|article:author|video:author|og:video:author|creator)$/.test(key)) {
      credit = authorCredit(attrs.content, page);
      if (credit) return credit;
    }
    // Generic keywords often include the title and every channel on the site.
    if (attrs.content && /^(?:video:tag|og:video:tag|article:tag)$/.test(key)) explicit.push(attrs.content);
  }
  if (authorOnly) return {};
  const section = page.config.tagSection;
  if (section && [section.container, section.label, section.value].every(s =>
      typeof s === 'string' && /^[\w-]+(?: [\w-]+)*$/.test(s) && s.length <= 96)) {
    // Only accept simple CSS class names. No regular expression, script or
    // arbitrary markup supplied by a configuration is evaluated here.
    const container = section.container.split(' ').join('\\s+');
    const anchor = markup.search(new RegExp(String.raw`<div\b[^>]{0,512}\bclass=["'][^"']*\b${container}\b`, 'i'));
    if (anchor >= 0) {
      const intro = markup.slice(anchor, anchor + 8192).match(/^[\s\S]*?<\/div>\s*(?=<\/div>)/i)?.[0] || '';
      const label = new RegExp(String.raw`<span\b[^>]*\bclass=["']${section.label}["'][^>]*>\s*类型\s*[:：]?\s*</span>((?:(?!<div\b)[\s\S])*?)</div>`, 'i');
      const values = new RegExp(String.raw`<a\b[^>]*\bclass=["']${section.value}\b[^>]*>([^<]{1,100})</a>`, 'gi');
      const row = label.exec(intro);
      if (row) for (const m of row[1].matchAll(values)) explicit.push(decode(m[1]));
    }
  }
  const tags = new Map();
  for (const raw of explicit.length ? explicit : genres) {
    for (const token of raw.split(/[,，、;；|]/)) {
      const label = token.replace(/\s+/g, ' ').trim().replace(/^#(.+?)#?$/, '$1').trim();
      if (label.length > 40 || !/[\p{L}\p{N}]/u.test(label) || /[<>\u0000-\u001f]|https?:|www\.|在线观看|立即播放|广告推广|^发现《/i.test(label) ||
          /^(?:广告|推广|推荐|相关推荐|热门推荐|猜你喜欢|更多|首页|高清视频|VIP|会员)$/i.test(label) || siteLabel(page, label)) continue;
      const key = label.normalize('NFKC').toLowerCase();
      if (!tags.has(key)) tags.set(key, label);
      if (tags.size >= 24) return [...tags.values()];
    }
  }
  return [...tags.values()];
}

async function readPageMetadata({ url, signal, session }, authorOnly) {
  const page = work(url);
  if (!page || !session?.fetch || signal?.aborted) return [];
  const timeout = AbortSignal.timeout(9000);
  const stop = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    const response = await session.fetch(page.href, {
      credentials: 'omit', redirect: 'error', cache: 'no-store', signal: stop,
      headers: { Accept: 'text/html,application/xhtml+xml' },
    });
    if (response.status !== 200 || response.redirected || (response.url && response.url !== page.href) ||
        !/^(?:text\/html|application\/xhtml\+xml)(?:\s*;|$)/i.test(response.headers.get('content-type'))) {
      await response.body?.cancel();
      return [];
    }
    // Most work tags occur in the document head. A labelled type row
    // needs a larger slice of the body. Never load scripts, images or media.
    const limit = !authorOnly && page.config.tagSection ? 512 * 1024 : 96 * 1024;
    const chunks = [];
    let length = 0, checkedHead = false;
    for await (const chunk of response.body) {
      if (stop.aborted) return [];
      const part = chunk.subarray(0, limit - length);
      length += part.length;
      chunks.push(part);
      if (length >= limit) break;
      if (!authorOnly && page.config.headTagsOnly && !checkedHead && length >= 16 * 1024) {
        checkedHead = true;
        // The official page puts all video:tag entries before its JSON-LD.
        // Release the network stream once this complete block is available.
        const head = Buffer.concat(chunks, length).toString('utf8');
        if (/video:tag[\s\S]*?<script\b[^>]*application\/ld\+json/i.test(head)) break;
      }
    }
    return stop.aborted ? [] : extract(Buffer.concat(chunks, length).toString('utf8'), page, authorOnly);
  } catch { return []; }
}

const readPageTags = args => readPageMetadata(args, false);
async function readPageAuthor(args) {
  const data = await readPageMetadata(args, true);
  return data?.author ? data : {};
}
module.exports = { readPageTags, readPageAuthor };
