// This file is used as-is by the desktop renderer and in standalone exports.
(() => {
  'use strict';

  const list = value => Array.isArray(value) ? value : [];
  const fold = value => String(value || '').normalize('NFKC').toLocaleLowerCase().trim();
  const words = value => fold(value).split(/\s+/).filter(Boolean);
  const unique = values => [...new Set(values.filter(Boolean))];
  const isWeb = value => /^https?:\/\//i.test(value);
  const isMagnet = value => /^magnet:\?(?:[^#\s]*&)?xt=urn:btih:(?:[a-f0-9]{40}|[a-z2-7]{32})(?:&|$)/i.test(value);
  const pageSize = 16;
  let tagHelpId = 0;
  function webLink(value) {
    if (!isWeb(value)) return '';
    try {
      const url = new URL(value);
      return url.username || url.password ? '' : url.href;
    } catch { return ''; }
  }
  // Group only labelled episodes. Different qualities and embed mirrors for
  // one video should never turn into a numbered series.
  function episodeChoices(streams) {
    const episodes = new Map();
    for (const source of streams) {
      const label = fold(source.name);
      const match = label.match(/(?:第\s*|^)(\d{1,4})\s*[集话話期回]/)
        || label.match(/\b(?:episode|ep|s\d{1,2}e)\.?\s*[-:#]?\s*(\d{1,4})\b/)
        || (source.type === 'page' && !/^(?:240|360|480|540|720|1080|1440|2160|4320)$/.test(label) && label.match(/^(\d{1,4})$/));
      if (!match) continue;
      const number = Number(match[1]);
      if (!episodes.has(number)) episodes.set(number, source);
    }
    return episodes.size > 1 ? [...episodes].sort(([a], [b]) => a - b) : [];
  }
  function contentLabels(item, streams, magnets) {
    const types = unique(list(item.contentTypes)).filter(type => ['视频', '漫画', '小说'].includes(type));
    // An unclassified detail page or an unknown magnet alone doesn't confirm video.
    if (!types.length && (streams.some(s => ['video', 'hls'].includes(s.type)) ||
        magnets.some(m => /\.(mp4|mkv|avi|mov|webm|m4v|wmv|flv)$/i.test(m.name)))) types.push('视频');
    return types;
  }
  // Diagnostics are safe to copy. Actual playback and signed image links stay
  // separate, and are never exposed through this panel or its clipboard text.
  function reportAddress(raw) {
    if (typeof raw !== 'string') return '';
    const local = /^\.\/\d+-[^/\\]+\/\d+\.(?:jpe?g|png|webp|gif|avif|bmp)$/i.test(raw);
    if (local) return raw;
    let parsed;
    try { parsed = new URL(raw); } catch { return ''; }
    if (!/^https?:$/.test(parsed.protocol)) return '';
    const path = parsed.pathname
      .replace(/(?:%3f|%23|;).*/i, '')
      .replace(/\/(?:[^/]*(?:token|ticket|auth|secret|session|signature|password|accesskey|apikey)|sig|key)(?:\/|=|%3d).*/i, '/…')
      .replace(/\/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '/…');
    return parsed.origin + path;
  }
  function reportText(raw) {
    return typeof raw === 'string' ? raw.slice(0, 2048)
      .replace(/https?:\/\/[^\s<>"'，。；）]+/gi, reportAddress)
      .replace(/\b(?:cookie|authorization|bearer|[\w-]{0,48}(?:token|password|secret|signature|session(?:id)?|api_?key)|ticket|sid|sign|sig|auth|key)\s*(?:[:=]|%3d|\s)\s*.*/gi, '…')
      .replace(/[?#][^\s]*/g, '').trim().slice(0, 450) : '';
  }
  function reportFor({item, magnets, media}) {
    const streams = list(item.streams).filter(s => webLink(s?.url));
    const pages = streams.filter(s => s.type === 'page');
    const videos = streams.filter(s => s.type === 'video' || s.type === 'hls');
    const shares = list(item.shares).filter(s => webLink(s?.url));
    const torrents = unique(list(item.torrents).map(webLink));
    const types = contentLabels(item, streams, magnets);
    const reading = types.length && !types.includes('视频');
    const missing = !reading && !magnets.length && !videos.length && !pages.length && !shares.length && !torrents.length;
    const summary = '磁链 ' + magnets.length + ' · 种子 ' + torrents.length + ' · 视频直链 ' + videos.length + ' · 播放页 ' + pages.length + ' · 网盘 ' + shares.length;
    const warnings = [], codes = new Set();
    function warn(code, detail, stage = '', url = '') {
      if (codes.has(code)) return;
      codes.add(code);
      warnings.push({code, detail: reportText(detail), stage: reportText(stage), url: reportAddress(url)});
    }
    for (const row of list(item.warnings)) {
      if (!missing && ['WARN-NO-RESOURCE', 'WARN-NO-MAGNET', 'WARN-NO-STREAM'].includes(row?.code)) continue;
      if (typeof row?.code === 'string' && /^[\w-]{1,70}$/.test(row.code)) warn(row.code, row.detail, row.stage, row.url);
    }
    const notes = [reportText(item.accessNote)];
    if (missing && item.done === false) notes.push('仍在采集，当前只有作品资料。');
    else if (missing) warn('WARN-NO-RESOURCE', '仅获取到作品资料，未识别到可用片源。');
    else if (videos.length) notes.push('已识别视频直链，可使用光影播放。');
    else if (pages.length) notes.push('已识别网页播放器，可通过播放页观看。');
    else if (reading) notes.push('已识别' + types.join('/') + '，可打开作品页阅读。');
    const addresses = new Map();
    function address(label, raw) {
      const url = reportAddress(raw);
      if (url && !addresses.has(url)) addresses.set(url, label);
    }
    for (const source of list(item.sources)) {
      const site = reportText(source?.name);
      if (site && !reportAddress(source?.url)) notes.push('网站 · ' + site);
      address('网站 · ' + (site || '来源'), source?.url);
    }
    address(addresses.size ? '作品页' : '网站 · 作品页', item.url);
    for (const source of pages) address('播放页', source.url);
    for (const url of torrents) address('种子', url);
    address('封面', media.urls[0]);
    for (const url of media.alternates) address('备用封面', url);
    media.urls.slice(1).forEach((url, i) => address('图片 ' + (i + 1), url));
    return {summary, warnings, notes: unique(notes), addresses};
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = 'wf-' + cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function button(cls, text, title, action) {
    const node = el('button', cls, text);
    node.type = 'button';
    node.title = title;
    node.setAttribute('aria-label', title);
    node.addEventListener('click', action);
    return node;
  }

  function select(label, options) {
    const node = el('select', 'select');
    node.setAttribute('aria-label', label);
    node.title = label;
    for (const [value, text] of options) node.add(new Option(text, value));
    return node;
  }

  function timeValue(value) {
    const text = String(value || '').trim();
    if (/^\d+(?::\d{1,2}){1,2}$/.test(text)) {
      const parts = text.split(':').map(Number);
      if (parts.length === 2) parts.unshift(0);
      return parts[0] * 60 + parts[1] + parts[2] / 60;
    }
    const hours = text.match(/(\d+)\s*(?:小时|小時|h)/i);
    const minutes = text.match(/(\d+)\s*(?:分|m)/i);
    const seconds = text.match(/(\d+(?:\.\d+)?)\s*(?:秒|s)/i);
    return hours || minutes || seconds
      ? Number(hours?.[1] || 0) * 60 + Number(minutes?.[1] || 0) + Number(seconds?.[1] || 0) / 60
      : Number.parseFloat(text) || 0;
  }

  function sizeLabel(bytes) {
    if (!(bytes > 0)) return '大小未知';
    const unit = Math.min(4, Math.floor(Math.log(bytes) / Math.log(1024)));
    return Number((bytes / 1024 ** unit).toFixed(2)) + ' ' + ['B', 'KB', 'MB', 'GB', 'TB'][unit];
  }

  async function copy(value, node, notify) {
    let copied = false;
    try {
      await navigator.clipboard.writeText(value);
      copied = true;
    } catch {
      const input = el('textarea', 'copy-input');
      input.value = value;
      document.body.append(input);
      input.select();
      try { copied = document.execCommand('copy'); } catch { /* manual fallback below */ }
      input.remove();
      node.focus({ preventScroll: true });
    }
    if (!copied) {
      window.prompt('请手动复制', value);
      return;
    }
    notify('已复制到剪贴板');
  }

  // Standalone HTML can only compare records already saved in the file.
  function similarScore(seed) {
    const tokens = value => {
      const title = fold(value).replace(/[\p{P}\s]+/gu, '');
      return new Set(Array.from(title.matchAll(/(?=(..))/gu), m => m[1]));
    };
    const title = tokens(seed.title);
    const actors = new Set(list(seed.actors).map(fold));
    const tags = new Set(list(seed.tags).map(fold));
    return item => {
      if (seed === item) return 0;
      const other = tokens(item.title);
      const common = [...other].filter(word => title.has(word)).length;
      const overlap = common / Math.max(1, title.size + other.size - common);
      return (seed.series && fold(seed.series) === fold(item.series) ? 10 : 0) +
        (overlap >= .18 ? overlap * 8 : 0) +
        3 * Math.min(3, list(item.actors).filter(v => actors.has(fold(v))).length) +
        Math.min(5, list(item.tags).filter(v => tags.has(fold(v))).length);
    };
  }

  // Interleave equal-value groups without repeating merged cards or
  // changing the order within a source. Never let a missing value beat a real one.
  function mixResults(rows, key, descending) {
    function value(row) {
      if (key === 'relevance') return row.rank;
      if (key === 'size') return (descending ? row.max : row.min) || null;
      return key === 'date' ? row.date : row.duration || null;
    }
    const bins = new Map();
    for (const row of rows) {
      const score = value(row);
      if (!bins.has(score)) bins.set(score,new Map());
      const grouped = bins.get(score);
      const origin = row.item.sources?.[0];
      const site = origin?.siteId || origin?.name || '';
      if (!grouped.has(site)) grouped.set(site,[]);
      grouped.get(site).push(row);
    }
    const keys = [...bins.keys()].sort((x,y) => {
      if (x == null || y == null) return Number(x == null) - Number(y == null);
      return descending === (key !== 'relevance') ? y - x : x - y;
    });
    const out = [];
    let previous;
    for (const score of keys) {
      const grouped = bins.get(score);
      let active = [...grouped.keys()];
      if (active.length > 1 && previous === active[0]) active.push(active.shift());
      for (let n = 0; active.length; n++) {
        const next = [];
        for (const id of active) {
          const bucket = grouped.get(id);
          out.push(bucket[n]);
          previous = id;
          if (bucket.length > n + 1) next.push(id);
        }
        active = next;
      }
    }
    return out;
  }

  function mount(root, options = {}) {
    const host = el('section', 'root');
    const toolbar = el('div', 'toolbar');
    const count = el('strong', 'count');
    count.setAttribute('aria-live', 'polite');
    const filter = el('input', 'filter');
    filter.type = 'search';
    filter.placeholder = '筛选片名、作者、演员、系列、番号';
    filter.setAttribute('aria-label', '在当前结果中筛选');
    const tags = select('筛选标签', [['', '全部标签']]);
    const sources = select('筛选来源', [['', '全部来源']]);
    let siteFilter = null;
    const sort = select('排序', [
      ['', options.sortLabel || '默认排序'], ['date-desc', '最新发行'], ['date-asc', '最早发行'],
      ['size-desc', '体积从大到小'], ['size-asc', '体积从小到大'],
      ['duration-desc', '时长从长到短'], ['duration-asc', '时长从短到长']
    ]);
    const playable = button('playable', '仅可播放', '仅显示含有效磁力链接或在线视频的作品', () => {
      playable.setAttribute('aria-pressed', String(playable.getAttribute('aria-pressed') !== 'true'));
      applyFilters();
    });
    playable.setAttribute('aria-pressed', 'false');
    const grid = el('div', 'grid');
    const empty = el('div', 'empty');
    const notice = el('div', 'notice');
    notice.hidden = true;
    notice.setAttribute('role', 'status');
    let noticeTimer;
    function notify(message) {
      if (!message) return;
      clearTimeout(noticeTimer);
      notice.textContent = message;
      notice.hidden = false;
      noticeTimer = setTimeout(() => { notice.hidden = true; }, 2600);
    }
    let related = null;
    const back = button('back', '← 返回全部', '退出本地相似筛选', () => {
      const saved = related;
      related = null;
      limit = Math.max(limit, saved.limit);
      refresh();
      if (saved.card.isConnected) saved.card.scrollIntoView({ block: 'center' });
    });
    back.hidden = true;
    const reset = button('reset', '清除筛选', '清除筛选', () => clearFilters());
    const loadMore = button('load', '', '加载更多作品', revealMore);
    const searchResults = !!options.searchResults;
    let criterion = 'date', selectedTag = '';
    const directions = new Map();
    let tagToggle, tagPanel, topicRows = [];
    if (searchResults) {
      toolbar.classList.add('wf-search-tools');
      const row = el('div','search-row');
      const order = el('div','order');
      order.setAttribute('role','group');
      order.setAttribute('aria-label','结果排序');
      const labels = {date:'时间', relevance:'相关度', duration:'时长', size:'体积'};
      const sortButtons = new Map();
      function paintOrder() {
        for (const [key,b] of sortButtons) {
          const desc = directions.get(key);
          const label = labels[key] + (desc?'降序':'升序');
          b.setAttribute('aria-pressed',String(criterion === key));
          b.setAttribute('aria-label',label);
          b.title = criterion === key ? label + '，再次点击反向排序' : '按' + label;
          b.lastChild.textContent = desc?'↓':'↑';
        }
      }
      for (const [key,label] of Object.entries(labels)) {
        directions.set(key,true);
        const b = button('sort-key',label,label,()=>{
          if (key === criterion) directions.set(key,!directions.get(key));
          criterion = key;
          paintOrder();
          applyFilters();
        });
        b.dataset.field = key;
        b.append(el('span'));
        order.append(b);
        sortButtons.set(key,b);
      }
      paintOrder();
      tagPanel = el('div','tag-panel');
      tagPanel.hidden = true;
      tagPanel.id = 'wf-topics-' + (++tagHelpId);
      tagPanel.setAttribute('role','group');
      tagPanel.setAttribute('aria-label','标签和命中数');
      tagToggle = button('topics','标签','展开标签和命中数',()=>{
        tagPanel.hidden = !tagPanel.hidden;
        paintTopics();
      });
      tagToggle.setAttribute('aria-controls',tagPanel.id);
      toolbar.addEventListener('keydown',event=>{
        if (event.key !== 'Escape' || tagPanel.hidden) return;
        event.preventDefault();
        event.stopPropagation();
        tagPanel.hidden = true;
        paintTopics();
        tagToggle.focus({preventScroll:true});
      });
      row.append(back,count,playable,filter,tagToggle,reset,order);
      toolbar.append(row,tagPanel);
    } else toolbar.append(back, count, playable, filter, tags, sources, sort, reset);

    function paintTopics() {
      if (tagPanel.hidden) tagPanel.replaceChildren();
      updateTopics(topicRows);
    }
    const collator = new Intl.Collator('zh-CN',{numeric:true});
    function updateTopics(rows) {
      if (!tagPanel.hidden) {
        const counts = new Map();
        for (const entry of rows) for (const name of entry.tags)
          counts.set(name,(counts.get(name)||0)+1);
        if (selectedTag && !counts.has(selectedTag)) counts.set(selectedTag,0);
        const all = [...counts].sort((a,b)=>b[1]-a[1] || collator.compare(a[0],b[0]));
        all.unshift(['',rows.length]);
        const old = new Map([...tagPanel.children].map(b=>[b.dataset.topic,b]));
        let cursor = tagPanel.firstElementChild;
        for (const [name,n] of all) {
          let b = old.get(name);
          if (!b) {
            b = button('topic',name||'全部',name||'全部标签',()=>{
              selectedTag = selectedTag === name ? '' : name;
              applyFilters();
            });
            b.dataset.topic = name;
            b.append(el('span'));
          }
          old.delete(name);
          b.setAttribute('aria-pressed',String(name===selectedTag));
          b.setAttribute('aria-label',(name||'全部')+'，'+n+' 部');
          if (b.lastChild.textContent !== String(n)) b.lastChild.textContent = n;
          if (cursor === b) cursor = cursor.nextElementSibling;
          else tagPanel.insertBefore(b,cursor);
        }
        for (const b of old.values()) b.remove();
      }
      tagToggle.title = (tagPanel.hidden?'展开':'收起') + '标签和命中数';
      tagToggle.setAttribute('aria-expanded',String(!tagPanel.hidden));
      tagToggle.setAttribute('aria-pressed',String(!!selectedTag));
      tagToggle.textContent = selectedTag ? '标签 · ' + selectedTag : '标签';
      tagToggle.setAttribute('aria-label', (tagPanel.hidden?'展开':'收起') + '标签和命中数' + (selectedTag?'，已选'+selectedTag:''));
    }
    host.append(toolbar, grid, empty, loadMore, notice);
    root.replaceChildren(host);
    // Reopened exports keep their historical stylesheet. Override only the
    // obsolete overlay placement, leaving the document's other styles alone.
    if (window.hunterTheater && getComputedStyle(host).getPropertyValue('--wf-actions-layout').trim() !== 'private-footer') {
      host.append(el('style', '', [
        '.wf-root .wf-card .wf-private{position:absolute;z-index:1;top:12px;left:12px;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;color:#e4daff;background:#211b34eb}',
        '.wf-root .wf-card .wf-star ~ .wf-private{left:49px}',
        '.wf-root .wf-card .wf-screen{position:static;width:100%;min-height:36px;border-radius:8px;border:0;color:#0c2a24;background:var(--wf-accent,#55d9bc);font:600 13px system-ui;box-shadow:none}',
        '.wf-root .wf-card .wf-author{position:absolute;right:10px;top:45px;z-index:1;padding:6px 12px;border:1px solid #ebfcff38;border-radius:16px;background:#10171bd9;color:#f6faf9;font:500 12px/1.25 system-ui}',
        '.wf-root .wf-line .wf-byline{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;color:#adddd4}',
        '.wf-root .wf-controls,.wf-root .wf-info-head{display:flex;align-items:center;gap:10px;justify-content:space-between}',
        '.wf-root .wf-controls .wf-info{flex:none;border-radius:50%;width:24px;height:24px;border:1px solid #799698;color:#e4f7f6}',
        '.wf-root .wf-info-panel{position:fixed;inset:auto;z-index:12;width:min(355px,94vw);max-height:80vh;overflow:auto;background:#1b2228;color:#eaf1f3;margin:0;border:1px solid #526470;border-radius:10px;padding:13px;overflow-wrap:anywhere;font:12px/1.65 system-ui}',
        '.wf-root .wf-info-panel button{color:#9be5d6;white-space:normal;text-align:left;overflow-wrap:anywhere}',
        '.wf-root .wf-info-panel code{color:#f7cc81;margin-right:6px}'
      ].join('\n')));
    }
    const viewer = el('dialog', 'viewer');
    viewer.setAttribute('aria-label', '图片预览');
    const large = el('img', 'large');
    const retry = button('retry', '图片加载失败，点击重试', '重新加载预览图', () => showImage(0));
    const caption = el('span', 'caption');
    const previous = button('previous', '‹', '上一张', () => showImage(-1));
    const next = button('next', '›', '下一张', () => showImage(1));
    const close = button('close', '×', '关闭预览', () => viewer.close());
    const viewers = el('div', 'viewer-controls');
    viewers.append(previous, caption, next);
    viewer.append(large, retry, close, viewers);
    host.append(viewer);
    let gallery = [], position = 0;
    let entries = [], visible = [];
    let limit = pageSize, lastReported;
    let byId = new Map();

    function showImage(delta) {
      if (!gallery.length) return;
      position = (position + delta + gallery.length) % gallery.length;
      retry.hidden = true;
      viewer.classList.add('wf-loading');
      large.hidden = false;
      large.alt = '图片 ' + (position + 1);
      large.removeAttribute('src');
      large.src = imageSource(gallery[position], 'full');
      caption.textContent = (position + 1) + ' / ' + gallery.length;
      previous.hidden = next.hidden = gallery.length < 2;
      if (!viewer.open) viewer.showModal();
    }
    large.addEventListener('load', () => viewer.classList.remove('wf-loading'));
    large.addEventListener('error', () => {
      if (!viewer.open || !large.hasAttribute('src')) return;
      viewer.classList.remove('wf-loading');
      large.hidden = true;
      retry.hidden = false;
    });
    viewer.addEventListener('click', event => {
      if (event.target === viewer || event.target === large) viewer.close();
    });
    viewer.addEventListener('close', () => {
      if (viewer.open) return;
      viewer.classList.remove('wf-loading');
      gallery = [];
      large.removeAttribute('src');
    });
    viewer.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        showImage(event.key === 'ArrowLeft' ? -1 : 1);
      }
    });

    // Small grid tracks keep source and keyboard order intact as late images load.
    let layoutFrame = 0;
    const resized = new Map();
    const measure = (target,height) => {
      if (height) resized.set(target, 'span ' + Math.ceil((height + 16) / 4));
    };
    function applySpans() {
      layoutFrame = 0;
      for (const [card, span] of resized) {
        if (card.isConnected && card.style.gridRowEnd !== span) card.style.gridRowEnd = span;
      }
      resized.clear();
    }
    const observer = new ResizeObserver(changes => {
      for (const { target, borderBoxSize } of changes) {
        measure(target,borderBoxSize?.[0]?.blockSize ?? target.offsetHeight);
      }
      if (layoutFrame || !resized.size) return;
      layoutFrame = requestAnimationFrame(applySpans);
    });

    function imageList(item) {
      return unique([item.cover, ...list(item.images)]).filter(url => {
        if (isWeb(url)||options.visual&&/^[a-f0-9-]{36}$/.test(url)) return true;
        // Only allow the relative image paths produced by our offline exporter.
        return options.offline && /^\.\/\d+-[^/\\]+\/\d+\.(?:jpe?g|png|webp|gif|avif|bmp)$/i.test(url);
      });
    }

    function imageSource(url, kind) {
      return (options.visual || isWeb(url)) && options.imageUrl ? options.imageUrl(url, kind) : url;
    }

    // The desktop uses an inner scrolling view. Using the document as the
    // intersection root there would clip the prefetch margin to the view.
    const scrollRoot = root.closest('.view');
    const screen = scrollRoot?.clientHeight || window.innerHeight;
    const preload = { root: scrollRoot, rootMargin: Math.ceil(screen * .5) + 'px 0px ' + Math.ceil(screen * 1.8) + 'px' };
    const pending = new Map();
    function loadNear(events, source) {
      for (const event of events) {
        const node = event.target;
        if (!event.isIntersecting || !event.boundingClientRect.height || !node.isConnected) continue;
        const request = pending.get(node);
        source.unobserve(node);
        pending.delete(node);
        request?.load();
      }
    }
    const near = new IntersectionObserver(loadNear, preload);
    const thumbnails = new IntersectionObserver(loadNear, {root:scrollRoot,rootMargin:Math.ceil(screen * .45)+'px 0px'});
    let showing = false;
    // Metadata follows the card, independent of whether it has a cover, or
    // whether the one-shot image observer already finished on another visit.
    const nearbyItems = new WeakMap();
    const proximity = options.onNear && new IntersectionObserver(events => {
      if (!showing || !host.isConnected || !host.getClientRects().length) return;
      for (const event of events) {
        if (!event.isIntersecting || !event.boundingClientRect.height || !grid.contains(event.target)) continue;
        const item = nearbyItems.get(event.target);
        if (item) options.onNear(item);
      }
    }, { root: scrollRoot, rootMargin: Math.ceil(screen) + 'px 0px' });
    function queue(node, load, source) {
      pending.set(node, { load, source });
      if (showing) source.observe(node);
    }
    function release(node) {
      if (!node) return;
      pending.get(node)?.source.unobserve(node);
      pending.delete(node);
      node.remove();
    }

    function releaseStrip(media) {
      clearTimeout(media.retryTimer);
      if (!media.strip) return;
      for (const thumb of [...media.strip.children]) release(thumb);
      media.strip.remove();
      media.strip = null;
    }
    function extraCount(media) {
      const strip = media.strip;
      if (!strip) return;
      strip.querySelector('.wf-extra')?.remove();
      const remaining = media.urls.length - 1 - media.omitted.size - strip.childElementCount;
      if (remaining > 0) strip.lastElementChild?.append(el('span', 'extra', '+' + remaining));
    }
    function startStrip(media, start, end, attempt = 1) {
      releaseStrip(media);
      media.attempt = attempt;
      const strip = media.strip = el('div', 'strip');
      for (let i = start; i < end; i++) {
        const thumb = makeImage(media, i);
        thumb.dataset.index = i;
        strip.append(thumb);
      }
      media.frame.append(strip);
      extraCount(media);
    }
    function settleStrip(media) {
      const strip = media.strip;
      if (!strip || strip.querySelector('.wf-loading:not(.wf-missed)')) return;
      const failed = strip.querySelectorAll('.wf-missed');
      if (!failed.length) return;
      // Only a completely empty strip warrants another round. New buttons
      // re-enter the proximity queue, so hidden or scrolled-away cards wait.
      if (failed.length === strip.childElementCount && media.attempt < 3) {
        const start = Number(strip.firstElementChild.dataset.index);
        const end = start + failed.length;
        media.retryTimer = setTimeout(() => {
          if (strip === media.strip) startStrip(media, start, end, media.attempt + 1);
        }, media.attempt * 450);
        return;
      }
      for (const thumb of failed) {
        media.omitted.add(media.urls[Number(thumb.dataset.index)]);
        release(thumb);
      }
      if (!strip.childElementCount) releaseStrip(media);
      else extraCount(media);
    }

    function makeImage(media, index, title, firstRow = false) {
      let current = index;
      let preview = false;
      let alternate = 0;
      const kind = index === 0 ? 'cover' : 'thumb';
      const load = () => {
        const url = media.urls[current];
        // The desktop image service chooses its own reduced sources. In a
        // lightweight export, use the site's small image directly when present.
        const thumb = !options.imageUrl && !options.offline && webLink(media.thumbnails?.[url]);
        preview = Boolean(thumb && thumb !== url && !/\/(?:gre[yi]|gray|loading|placeholder|spacer|blank)\.(?:gif|png|jpe?g)(?:[?#]|$)/i.test(thumb));
        img.src = preview ? thumb : imageSource(url, kind);
      };
      const node = button(index === 0 ? 'cover' : 'thumb', '', '预览图片 ' + (index + 1), () => {
        if (node.classList.contains('wf-unavailable')) {
          current = index; alternate = 0;
          node.classList.remove('wf-unavailable', 'wf-fallback');
          node.classList.add('wf-loading');
          node.setAttribute('aria-label', node.title = '预览图片 ' + (index + 1));
          img.removeAttribute('src');
          load();
          return;
        }
        const urls = alternate && current === 0 ? [media.alternates[alternate-1],...media.urls.slice(1)] : media.urls;
        gallery = urls.filter((url, i) => i === current || !media.omitted.has(url));
        position = gallery.indexOf(urls[current]);
        showImage(0);
      });
      const img = el('img');
      img.alt = index ? '截图 ' + index : title;
      if (index) img.fetchPriority = 'low';
      img.decoding = 'async';
      node.classList.add('wf-loading');
      img.addEventListener('load', () => {
        if (!node.parentElement) return;
        if (!options.offline && Math.min(img.naturalWidth, img.naturalHeight) < 8) return failed();
        node.classList.remove('wf-loading');
        if (index) settleStrip(media);
      });
      img.addEventListener('error', failed);
      function failed() {
        // Give a broken cover one alternative without downloading the entire gallery.
        if (!node.parentElement) return;
        if (preview) {
          preview = false;
          img.src = media.urls[current];
          return;
        }
        if (!options.offline && !options.imageUrl && current === 0 && alternate < media.alternates.length) {
          img.src = media.alternates[alternate++];
          return;
        }
        if (index === 0 && current === 0 && media.urls[1]) {
          current = 1;
          node.classList.add('wf-fallback');
          if (node.getClientRects().length) load();
          else queue(node, load, near);
          return;
        }
        if (index) {
          node.disabled = true;
          node.classList.add('wf-missed');
          settleStrip(media);
          return;
        }
        node.classList.remove('wf-loading');
        node.classList.add('wf-unavailable');
        node.setAttribute('aria-label', node.title = '图片加载失败，点击重试');
      }
      node.append(img);
      // A native WebContentsView may not paint until it is shown. Seed its
      // first row from disk without waiting for an intersection notification.
      if (firstRow && options.offline && !isWeb(media.urls[index])) load();
      else queue(node, load, index ? thumbnails : near);
      return node;
    }

    function searchTerm(term) {
      if (options.onSearch) options.onSearch(term);
      else clearFilters(term);
    }

    let magnetLabel = options.magnetLabel || '复制并用迅雷打开';
    function setMagnetLabel(label) {
      magnetLabel = label;
      for (const {card} of byId.values()) {
        if (!card) continue;
        for (const node of card.querySelectorAll('.wf-magnet')) {
          node.textContent = node.title = label;
          node.setAttribute('aria-label', label);
          node.nextElementSibling.hidden = label === '仅复制';
        }
      }
    }

    function siteLink(cls, label, href) {
      const link = el('a', cls, label + ' ↗');
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.title = href;
      if (options.onOpen) link.addEventListener('click', event => {
        event.preventDefault();
        options.onOpen(href);
      });
      return link;
    }

    function shareRow(share) {
      const href = webLink(share?.url);
      if (!href) return;
      const row = el('div', 'share');
      const code = String(share.code ?? '').trim();
      row.append(siteLink('share-link', share.provider || new URL(href).hostname, href));
      if (code) {
        const key = button('share-code', code, '点击复制提取码 ' + code, () => copy(code, key, notify));
        row.append(el('span', 'share-label', '提取码'), key);
      }
      const combined = href + (code ? ' 提取码 ' + code : '');
      const save = button('share-copy', code ? '复制链接和码' : '复制链接', code ? '复制链接和提取码' : '复制链接',
        () => copy(combined, save, notify));
      row.append(save);
      return row;
    }

    let favorites=new Set();
    function mark(button,liked){
      button.title=liked?'取消收藏':'收藏到个人影片库';
      button.setAttribute('aria-label',button.title);
      button.setAttribute('aria-pressed',String(liked));
    }
    function setFavorites(ids){
      const old=favorites;
      favorites=new Set(ids);
      for(const id of new Set([...old,...favorites])){
        if(old.has(id)===favorites.has(id))continue;
        const star=byId.get(id)?.card?.querySelector('.wf-star');
        if(star)mark(star,favorites.has(id));
      }
    }
    function starButton(item){
      const star=button('star','', '收藏到个人影片库',async()=>{
        if(star.disabled)return;
        star.disabled=true;
        try{await options.onFavorite(item,!favorites.has(item.id));}
        catch(error){notify(error.message||'更新收藏失败');}
        finally{star.disabled=false;}
      });
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
      const path=document.createElementNS(svg.namespaceURI,'path');
      path.setAttribute('d','M12 2.5l2.9 6 6.6.96-4.77 4.65 1.13 6.58L12 17.58 6.14 20.7l1.13-6.58L2.5 9.46l6.6-.96Z');
      svg.append(path);star.append(svg);mark(star,favorites.has(item.id));
      return star;
    }
    function privateBadge(){
      const badge=el('span','private');
      badge.title='私人影片';
      badge.setAttribute('role','img');
      badge.setAttribute('aria-label',badge.title);
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
      svg.setAttribute('width','16');svg.setAttribute('height','16');
      const path=document.createElementNS(svg.namespaceURI,'path');
      path.setAttribute('d','M7 10V7a5 5 0 0 1 10 0v3M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM12 14v3');
      path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','2');
      path.setAttribute('stroke-linecap','round');path.setAttribute('fill','none');
      svg.append(path);badge.append(svg);
      return badge;
    }

    // Share one top-layer dialog across the report and the source picker.
    // Building it on demand keeps long source lists out of the card layout.
    let infoPanel, infoAnchor;
    function hideInfo(focus = false) {
      if (!infoAnchor) return;
      const anchor = infoAnchor;
      infoAnchor = null;
      anchor.setAttribute('aria-expanded', 'false');
      if (infoPanel.isConnected) infoPanel.hidePopover?.();
      infoPanel.hidden = true;
      infoPanel.replaceChildren();
      infoPanel.classList.remove('wf-magnet-picker');
      infoPanel.style.maxHeight = '';
      document.removeEventListener('pointerdown', outsideInfo, true);
      document.removeEventListener('keydown', escapeInfo, true);
      document.removeEventListener('scroll', placeInfo, true);
      window.removeEventListener('resize', placeInfo);
      if (focus && anchor.isConnected) anchor.focus({ preventScroll:true });
    }
    function outsideInfo(event) {
      if (!infoPanel.contains(event.target) && !infoAnchor.contains(event.target)) hideInfo();
    }
    function escapeInfo(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        hideInfo(true);
      }
    }
    function placeInfo(event) {
      if (event?.target === infoPanel) return;
      if (!infoAnchor?.isConnected || !infoAnchor.getClientRects().length) return hideInfo();
      const rect = infoAnchor.getBoundingClientRect();
      const viewport = scrollRoot?.getBoundingClientRect();
      const top = Math.max(8, viewport?.top || 0, toolbar.getBoundingClientRect().bottom);
      const bottom = Math.min(innerHeight - 8, viewport?.bottom ?? innerHeight);
      if (rect.bottom < top || rect.top > bottom) return hideInfo();
      if (infoPanel.classList.contains('wf-magnet-picker')) {
        const room = rect.top - top - 8;
        infoPanel.style.maxHeight = Math.min(340, room >= 130 ? room : Math.max(110, bottom - rect.bottom - 8)) + 'px';
      }
      const {width,height} = infoPanel.getBoundingClientRect();
      const above = rect.top - height - 8;
      const y = above >= top || rect.bottom + height + 8 > bottom ? above : rect.bottom + 8;
      infoPanel.style.left = Math.max(8, Math.min(innerWidth - width - 12, rect.left - 10)) + 'px';
      infoPanel.style.top = Math.max(8, Math.min(innerHeight - height - 8, Math.max(top, y))) + 'px';
    }
    function beginPanel(anchor, label) {
      if (infoAnchor === anchor) return hideInfo();
      hideInfo();
      hideTagHelp();
      if (!infoPanel) {
        infoPanel = el('section', 'info-panel');
        infoPanel.setAttribute('role', 'dialog');
        infoPanel.setAttribute('popover', 'manual');
        host.append(infoPanel);
      }
      infoAnchor = anchor;
      anchor.setAttribute('aria-expanded', 'true');
      infoPanel.setAttribute('aria-label', label);
      return true;
    }
    function showInfo(anchor, entry) {
      if (!beginPanel(anchor, '采集信息')) return;
      const {summary, warnings, notes, addresses} = reportFor(entry);
      const header = el('div', 'info-head');
      const copied = el('span', 'info-status');
      copied.setAttribute('role', 'status');
      const lines = [summary, ...notes];
      const save = button('info-copy', '复制信息', '复制采集信息和脱敏地址', () =>
        copy(lines.join('\n'), save, () => { copied.textContent = '已复制'; }));
      const close = button('info-close', '×', '关闭采集信息', () => hideInfo(true));
      header.append(el('strong', '', '采集信息'), copied, save, close);
      infoPanel.append(header, el('div', 'info-summary', summary));
      for (const note of notes) infoPanel.append(el('p', 'info-note', note));
      function urlButton(url) {
        const target = button('info-url', url, '复制脱敏地址', () =>
          copy(url, target, () => { copied.textContent = '地址已复制'; }));
        return target;
      }
      for (const warning of warnings) {
        const {code, stage, detail, url} = warning;
        const row = el('div', 'warning');
        row.append(el('code', 'warning-code', code), el('span', '', [stage,detail].filter(Boolean).join(' · ')));
        if (url) row.append(urlButton(url));
        infoPanel.append(row);
        lines.push([code,stage,detail,url].filter(Boolean).join(' · '));
      }
      if (warnings.length && window.faultReports) {
        const detail=lines.concat([...addresses].map(([url,label])=>label+' · '+url));
        window.faultReports.offer(infoPanel,warnings.map(w=>w.code),detail.join('\n'));
      }
      if (addresses.size) infoPanel.append(el('div', 'info-tip', '点击地址复制，已隐藏查询参数'));
      for (const [url,label] of addresses) {
        const row = el('div', 'info-address');
        row.append(el('span', '', label), urlButton(url));
        infoPanel.append(row);
        lines.push(label + ' · ' + url);
      }
      revealPanel(close);
    }
    function showMagnetPicker(anchor, magnets, streams, play) {
      if (!beginPanel(anchor, '选择播放链接')) return;
      infoPanel.classList.add('wf-magnet-picker');
      const header = el('div', 'info-head');
      header.append(el('strong', '', '选择播放链接 · ' + magnets.length + ' 条磁链'),
        button('info-close', '×', '关闭播放列表', () => hideInfo(true)));
      infoPanel.append(header);
      function choice(source, label, size) {
        const row = button('magnet-choice', '', '播放 ' + label + ' · ' + size, () => {
          hideInfo(true);
          play(source);
        });
        row.append(el('span', 'filename', label), el('span', 'size', size));
        infoPanel.append(row);
      }
      if (streams.length) choice(streams[0], streams[0].name || '在线播放', '在线');
      magnets.forEach((magnet, index) => choice(magnet,
        (index + 1) + ' · ' + (magnet.name || '磁力链接'), sizeLabel(magnet.size)));
      revealPanel(infoPanel.querySelector('.wf-magnet-choice'));
    }
    function revealPanel(focusNode) {
      infoPanel.hidden = false;
      infoPanel.showPopover?.();
      infoPanel.scrollTop = 0;
      document.addEventListener('pointerdown', outsideInfo, true);
      document.addEventListener('keydown', escapeInfo, true);
      document.addEventListener('scroll', placeInfo, true);
      window.addEventListener('resize', placeInfo);
      placeInfo();
      focusNode.focus({ preventScroll:true });
    }

    // A single top-layer popover per waterfall avoids clipping at card and
    // scroll-container edges. The buttons remain native keyboard controls.
    let tagHelp, helpAnchor;
    function hideTagHelp() {
      if (!helpAnchor) return;
      helpAnchor = null;
      if (tagHelp.isConnected) tagHelp.hidePopover?.();
      tagHelp.hidden = true;
      document.removeEventListener('scroll', placeTagHelp, true);
      window.removeEventListener('resize', placeTagHelp);
    }
    function placeTagHelp() {
      if (!helpAnchor?.isConnected || !helpAnchor.getClientRects().length) return hideTagHelp();
      const anchor = helpAnchor.getBoundingClientRect();
      const viewport = scrollRoot?.getBoundingClientRect();
      const top = Math.max(0, viewport?.top || 0, toolbar.getBoundingClientRect().bottom);
      const bottom = Math.min(innerHeight, viewport?.bottom ?? innerHeight);
      if (anchor.bottom < top || anchor.top > bottom) return hideTagHelp();
      const { width, height } = tagHelp.getBoundingClientRect();
      const x = anchor.left + (anchor.width - width) / 2;
      const y = anchor.top - height - 8 >= top ? anchor.top - height - 8 : anchor.bottom + 8;
      tagHelp.style.left = Math.max(8, Math.min(innerWidth - width - 12, x)) + 'px';
      tagHelp.style.top = Math.max(8, Math.min(innerHeight - height - 8, y)) + 'px';
    }
    function tagScope(entry, buttons) {
      if (!tagHelp) {
        tagHelp = el('div', 'tag-help');
        tagHelp.id = 'wf-tag-help-' + (++tagHelpId);
        tagHelp.setAttribute('role', 'tooltip');
        tagHelp.setAttribute('popover', 'manual');
        tagHelp.hidden = true;
        tagHelp.append(el('strong', '', '点击标签，在新页签搜索'),
          el('div', 'help-site', '来源站 · 只搜索这张卡片的来源网站'),
          el('div', 'help-all', '所有站 · 搜索网站库中所有已启用的网站'));
        host.append(tagHelp);
      }
      const scope = el('div', 'tag-scope');
      scope.setAttribute('role', 'group');
      scope.setAttribute('aria-label', '标签搜索范围');
      function choose(allSites) {
        entry.allSites = allSites;
        site.setAttribute('aria-pressed', String(!allSites));
        all.setAttribute('aria-pressed', String(allSites));
        for (const tag of buttons) {
          tag.title = '在新页签搜索「' + tag.textContent + '」 · ' + (allSites ? '所有站' : '来源站');
          tag.setAttribute('aria-label', tag.title);
        }
      }
      const site = button('tag-site', '来源站', '来源站', () => choose(false));
      const all = button('tag-all', '所有站', '所有站', () => choose(true));
      for (const tab of [site, all]) {
        tab.removeAttribute('title');
        tab.setAttribute('aria-describedby', tagHelp.id);
        scope.append(tab);
      }
      choose(!!entry.allSites);
      function show() {
        if (helpAnchor === scope || !scope.isConnected) return;
        hideTagHelp();
        helpAnchor = scope;
        tagHelp.hidden = false;
        tagHelp.showPopover?.();
        document.addEventListener('scroll', placeTagHelp, true);
        window.addEventListener('resize', placeTagHelp);
        placeTagHelp();
      }
      function leave() {
        if (helpAnchor === scope && !scope.matches(':hover') && !scope.querySelector(':focus-visible')) hideTagHelp();
      }
      scope.addEventListener('pointerenter', show);
      scope.addEventListener('pointerleave', leave);
      scope.addEventListener('focusin', show);
      scope.addEventListener('focusout', event => {
        if (helpAnchor === scope && !scope.contains(event.relatedTarget) && !scope.matches(':hover')) hideTagHelp();
      });
      scope.addEventListener('keydown', event => {
        if (event.key === 'Escape') hideTagHelp();
        if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
          event.preventDefault();
          choose(event.key === 'ArrowRight' || event.key === 'End');
          (entry.allSites ? all : site).focus();
        }
      });
      return scope;
    }

    // Keep masonry row spans while releasing decoded posters, secondary
    // thumbnails and event handlers well outside the working viewport.
    const owners = new WeakMap();
    const virtual = scrollRoot && options.searchResults;
    const recycle = !virtual ? null : new IntersectionObserver(events => {
      if (!showing) return;
      for (const event of events) {
        const card = event.target, entry = owners.get(card);
        if (!entry || entry.card !== card || !grid.contains(card)) continue;
        if (event.isIntersecting) {
          if (!entry.parked) continue;
          entry.parked = false;
          card.style.height = '';
          card.removeAttribute('aria-hidden');
          renderCard(entry, pageSize);
          if (options.downloads) card.dispatchEvent(new Event('lg-mounted'));
          proximity?.observe(card);
        } else if (event.boundingClientRect.height && grid.childElementCount > pageSize * 2) {
          park(entry, event.boundingClientRect.height);
        }
      }
    }, { root: scrollRoot, rootMargin: Math.ceil(screen * 2.5) + 'px 0px' });
    function drop(entry) {
      const card = entry.card;
      if (!card) return;
      recycle?.unobserve(card);
      proximity?.unobserve(card);
      observer.unobserve(card);
      resized.delete(card);
      if (options.downloads) card.dispatchEvent(new Event('lg-unmounted'));
      owners.delete(card);
      releaseStrip(entry.media);
      release(entry.media.cover);
      entry.media = {};
      entry.dirty = true;
      entry.parked = false;
      entry.card = null;
    }
    function park(entry, height) {
      const card = entry.card;
      if (!recycle || !card || !height || entry.parked || card.contains(document.activeElement) ||
          card.querySelector('details[open]') || card.contains(infoAnchor) || card.contains(helpAnchor)) return;
      // Clone just the shell. This drops card-level listeners and their
      // closures too, even for controls installed by an extension.
      const shell = card.cloneNode(false);
      shell.style.height = height + 'px';
      shell.style.gridRowEnd = 'span ' + Math.ceil((height + 16) / 4);
      shell.setAttribute('aria-hidden', 'true');
      drop(entry);
      card.replaceWith(shell);
      entry.card = shell;
      entry.parked = true;
      owners.set(shell,entry);
      recycle.observe(shell);
    }
    function renderCard(entry, order) {
      const { item, magnets } = entry;
      const card = entry.card ||= el('article', 'card');
      if (recycle) {
        owners.set(card,entry);
        if (entry.parked) return card;
      }
      options.decorate?.(card,item);
      if (!entry.dirty) return card;
      const focusedScope = options.onTag && card.querySelector('.wf-tag-scope :focus');
      if (proximity) {
        proximity.unobserve(card);
        nearbyItems.set(card, item);
      }
      if (helpAnchor && card.contains(helpAnchor)) hideTagHelp();
      if (infoAnchor && card.contains(infoAnchor)) hideInfo();
      const title = item.title || item.code || '未命名作品';
      const urls = imageList(item);
      if(options.onFavorite){
        card.querySelector('.wf-star')?.remove();
        card.append(starButton(item));
      }
      card.querySelector('.wf-private')?.remove();
      if(item.private===true)card.append(privateBadge());
      card.querySelector('.wf-similar')?.remove();
      const similar = button('similar', options.visual?'搜相关':'搜相似', options.onSimilar ? '在新标签页搜相似片源' : '查找当前库中的相似作品', () => {
        if (options.onSimilar) return options.onSimilar(item);
        related = { score: similarScore(item), card, limit };
        back.title = '返回 · 正在查看与「' + title + '」相似的作品';
        applyFilters();
      });
      card.append(similar);
      card.querySelector('.wf-author')?.remove();
      const author = typeof item.author === 'string' ? item.author.trim() : '';
      if (!options.visual && (options.onAuthor || author)) {
        const byAuthor = button('author', '搜作者', author ? '搜索「' + author + '」的作品' : '从作品页查找作者并搜索', async () => {
          if (!options.onAuthor) return clearFilters(author);
          byAuthor.disabled = true;
          try { await options.onAuthor(item, author); }
          catch (error) { notify(String(error.message || error).replace(/^.*?Error: /, '')); }
          finally { byAuthor.disabled = false; }
        });
        card.append(byAuthor);
      }
      const streams=list(item.streams).filter(s=>webLink(s?.url));
      card.querySelector('.wf-types')?.remove();
      const types = contentLabels(item, streams, magnets);
      const reading = types.length && !types.includes('视频') && !magnets.length && !streams.length;
      if (types.length) card.append(el('span', 'types', types.join('/')));
      const webOnly=!magnets.length&&streams.length>0&&streams.every(s=>s.type==='page');
      const singlePage=webOnly&&streams.length===1;
      const expanded = card.querySelector('.wf-more')?.open;
      const media = entry.media;
      const before = media.urls;
      if (!media.frame) {
        media.frame = el('div', 'media');
        card.prepend(media.frame);
      }
      media.urls = urls;
      const previousBackups=media.alternates;
      media.alternates=unique(list(item.alternateCovers).map(webLink)).slice(0,4);
      media.thumbnails = item.thumbnails;
      const retryCover = before && (before[1] !== urls[1] || String(previousBackups)!==String(media.alternates)) && media.cover.matches('.wf-unavailable, .wf-fallback');
      if (!before || before[0] !== urls[0] || retryCover) {
        release(media.cover);
        media.cover = urls.length ? makeImage(media, 0, title, order < 4) : el('div', 'no-cover', '暂无封面');
        media.frame.prepend(media.cover);
      }
      const coverImage = media.cover.querySelector('img');
      if (coverImage) coverImage.alt = title;
      // Preserve gallery order and real indices while skipping likely ads at either end.
      const start = 1 + Math.max(0, Math.ceil((urls.length - 6) / 2));
      const end = Math.min(start + 5, urls.length);
      // A metadata refresh must not restart exhausted retries or lose a
      // successful strip if the visible subset has not changed.
      const stripKey = JSON.stringify([start, ...urls.slice(start, end).map(u => [u, media.thumbnails?.[u]])]);
      if (media.stripKey !== stripKey) {
        media.stripKey = stripKey;
        media.omitted = new Set();
        if (urls.length > 1) startStrip(media, start, end);
        else releaseStrip(media);
      } else if (before?.length !== urls.length) extraCount(media);
      const meta = el('div', 'meta');
      const line = el('div', 'line');
      if(singlePage)line.append(el('span','platform',item.sources?.[0]?.name||streams[0].name||'原站'));
      if(author){
        const credit = el('span', 'byline', '@' + author);
        credit.title = author;
        line.append(credit);
      }
      if(item.rank)line.append(el('strong','rank','NO. '+item.rank));
      if(item.rank)line.append(el('span','rating',item.rating?'★ '+item.rating:'暂未评分'));
      if (item.code) line.append(el('strong', 'code', item.code));
      const duration = /^\d+$/.test(item.duration) ? item.duration + ' 分钟' : item.duration;
      const details = [item.date, duration, item.region].filter(Boolean).join(' · ');
      if (details) line.append(el('span', 'details', details));
      if (line.childNodes.length) meta.append(line);
      const name = el('h3', 'title', title);
      name.title = title;
      meta.append(name);
      const attributes = el('div', 'attributes');
      for (const term of unique([...list(item.actors), item.series])) {
        attributes.append(button('term', term, '搜索「' + term + '」', () => searchTerm(term)));
      }
      const tagButtons = [];
      for (const tag of entry.tags) {
        const choice = button('tag', tag, '筛选「' + tag + '」', () => {
          if (options.onTag) return options.onTag(item, tag, !!entry.allSites);
          tags.value = tags.value === tag ? '' : tag;
          applyFilters();
        });
        tagButtons.push(choice);
        attributes.append(choice);
      }
      if (!options.visual && options.onTag && tagButtons.length) attributes.append(tagScope(entry, tagButtons));
      if (attributes.childNodes.length) meta.append(attributes);
      const origins = el('div', 'origins');
      const links = list(item.sources).length ? item.sources : [{ url: item.url }];
      for (const source of links) {
        const href = webLink(source.url);
        if (href && !((webOnly || options.onScreen) && streams.some(s=>webLink(s.url)===href)))
          origins.append(siteLink('source', source.name || new URL(href).hostname, href));
      }
      if (origins.childNodes.length) meta.append(origins);
      card.querySelector('.wf-meta')?.remove();
      card.querySelector('.wf-actions')?.remove();
      card.append(meta);
      if (focusedScope) meta.querySelector(focusedScope.matches('.wf-tag-all') ? '.wf-tag-all' : '.wf-tag-site')?.focus({preventScroll:true});
      if(options.visual){
        entry.dirty=false;observer.observe(card);return card;
      }
      const actions = el('div', 'actions');
      const shares = list(item.shares).map(shareRow).filter(Boolean);
      async function launchScreen(source) {
        try { await options.onScreen(item, source); }
        catch (error) { notify(String(error.message || error).replace(/^.*?Error: /, '')); }
      }
      if (options.onScreen) {
        const episodes = episodeChoices(streams);
        if (episodes.length) {
          const grid = el('div', 'episodes');
          grid.setAttribute('role', 'group');
          grid.setAttribute('aria-label', '光影播放选集');
          for (const [number, source] of episodes) {
            const choice = button('episode', String(number), '光影播放「' + title + '」第 ' + number + ' 集',
              () => { card.dispatchEvent(new CustomEvent('lg-episode',{detail:source.url})); launchScreen(source); });
            choice.dataset.episode = number;
            grid.append(choice);
          }
          actions.append(grid);
        }
      } else for (const [index, source] of streams.entries()) {
        // Standalone exports and their local preload need the original anchors.
        const row=el('div','row');
        const label=source.name||(source.type==='page'?'播放页':'在线片源 '+(index+1));
        const info=el('div','file'),name=el('span','filename',label);
        name.title=label;info.append(name);
        const launch=!options.onStream?siteLink('play',source.type==='page'?'网页观看':'在线地址',source.url):
          button('play',source.type==='page'?'立即播放':'在线播放','播放 '+label,()=>options.onStream(item,source));
        if(singlePage){
          row.classList.add('wf-web');
          row.append(launch);
        }else row.append(info,launch);
        actions.append(row);
      }
      const torrents=unique(list(item.torrents).map(webLink));
      if(torrents.length&&!streams.length&&!magnets.length){
        for(const url of torrents)actions.append(siteLink('share','种子文件 ↗',url));
      }
      if (!reading && !item.rank&&!streams.length&&!magnets.length && !shares.length&&!torrents.length) {
        if (item.accessNote || item.done === false || !options.onScreen)
          actions.append(el('span', 'pending', item.accessNote || (item.done === false ? '正在获取片源…' : '暂未找到可用资源')));
      }
      const more = magnets.length > 1 ? el('details', 'more') : null;
      if (more) more.append(el('summary', '', '另有 ' + (magnets.length - 1) + ' 条链接'));
      magnets.forEach((magnet, index) => {
        const row = el('div', 'row');
        const size = el('span', 'size', sizeLabel(magnet.size));
        const label = magnet.name || ('资源 ' + (index + 1));
        const filename = el('span', 'filename', label);
        filename.title = label;
        const copyButton = button('copy', '复制磁链', '复制磁力链接', () => copy(magnet.uri, copyButton, notify));
        const info = el('div', 'file');
        info.append(filename, size);
        row.append(info);
        if (!options.onScreen) {
          const play = el('a', 'play', '播放');
          play.href = magnet.uri;
          play.title = '播放 ' + label;
          play.setAttribute('aria-label', play.title);
          if (options.onPlay) play.addEventListener('click', event => {
            event.preventDefault();
            options.onPlay(item, magnet);
          });
          row.append(play);
        }
        if (options.onMagnet) {
          const open = button('magnet', magnetLabel, magnetLabel, async () => {
            open.disabled = true;
            try { notify(await options.onMagnet(magnet.uri)); }
            catch (error) { notify(error.message || '无法打开磁链'); }
            finally { open.disabled = false; }
          });
          row.append(open);
          copyButton.hidden = magnetLabel === '仅复制';
        }
        row.append(copyButton);
        (index === 0 ? actions : more).append(row);
      });
      if (more) {
        more.open = !!expanded;
        actions.append(more);
      }
      if (shares.length) actions.append(...shares);
      const controls = el('div', 'controls');
      const info = button('info', '!', '查看采集信息', () => showInfo(info, entry));
      info.setAttribute('aria-haspopup', 'dialog');
      info.setAttribute('aria-expanded', 'false');
      controls.append(info);
      if (reading) {
        const href = webLink(item.url) || webLink(links[0]?.url);
        if (href) controls.append(siteLink('read', '打开原文', href));
      } else if (options.onScreen || (window.hunterTheater && (streams.length || magnets.length))) {
        async function play(source) {
          screen.disabled = true;
          try { await launchScreen(source); }
          finally { screen.disabled = false; }
        }
        const pick = options.onScreen && magnets.length > 1;
        const screen = button('screen', '光影播放', '光影播放「' + title + '」' + (pick ? ' · 选择链接' : ''), () => {
          // Local HTML uses the trusted click handler in preload.cjs.
          if (!options.onScreen) return;
          if (pick) showMagnetPicker(screen, magnets, streams, play);
          else play();
        });
        if (pick) {
          screen.setAttribute('aria-haspopup', 'dialog');
          screen.setAttribute('aria-expanded', 'false');
        }
        controls.append(screen);
        options.downloads?.(card,item,controls);
      }
      actions.append(controls);
      card.append(actions);
      entry.dirty = false;
      observer.observe(card);
      return card;
    }

    function clearFilters(term = '') {
      related = null;
      siteFilter = null;
      selectedTag = tags.value = sources.value = '';
      filter.value = term;
      playable.setAttribute('aria-pressed', 'false');
      applyFilters();
    }

    // A merged card can belong to several sites. Prefer IDs when available,
    // keeping older saved searches and the name-based dropdown usable.
    function setSource(siteId, name) {
      siteFilter = name ? {siteId, name} : null;
      sources.value = name || '';
      applyFilters();
    }

    function applyFilters() {
      options.onFilterChange?.();
      limit = pageSize;
      const scrolled = host.getBoundingClientRect().top < toolbar.getBoundingClientRect().top - 1;
      refresh();
      if (scrolled) host.scrollIntoView({ block: 'start' });
    }

    function refresh(notify = true) {
      const terms = words(filter.value);
      const sourceName = siteFilter?.name || sources.value;
      options.onSourceChange?.(siteFilter?.siteId, sourceName);
      const playableOnly = playable.getAttribute('aria-pressed') === 'true';
      visible = entries.filter(entry =>
        (!playableOnly || entry.magnets.length || list(entry.item.streams).some(s=>
          (['video','hls'].includes(s?.type)||(options.onScreen||options.onStream||window.hunterTheater)&&s?.type==='page')&&webLink(s.url))) &&
        (searchResults || !tags.value || entry.tags.includes(tags.value)) &&
        (!sourceName || (siteFilter?.siteId
          ? list(entry.item.sources).some(s => s.siteId ? s.siteId === siteFilter.siteId : s.name === sourceName)
          : entry.sources.includes(sourceName))) &&
        terms.every(term => entry.search.includes(term))
      );
      if (searchResults) {
        topicRows = visible;
        updateTopics(visible);
        if (selectedTag) visible = visible.filter(entry=>entry.tags.includes(selectedTag));
      }
      back.hidden = !related;
      if (related) {
        visible = visible.map(entry => ({ entry, score: related.score(entry.item) }))
          .filter(v => v.score > 0).sort((a, b) => b.score - a.score).map(v => v.entry);
      }
      if (searchResults && !related) {
        visible = mixResults(visible,criterion,directions.get(criterion));
      } else if (sort.value) {
        const [key, direction] = sort.value.split('-');
        const field = key === 'size' ? (direction === 'asc' ? 'min' : 'max') : key;
        visible.sort((a, b) => {
          const x = a[field], y = b[field];
          if (!x || !y) return Number(!x) - Number(!y);
          return direction === 'asc' ? x - y : y - x;
        });
      }
      reset.hidden = !selectedTag && !playableOnly && !tags.value && !sourceName && !terms.length;
      count.textContent = (visible.length !== entries.length ? visible.length + ' / ' : '') + entries.length + ' 部';
      empty.hidden = visible.length > 0;
      empty.textContent = related ? '当前结果中没有匹配的相似作品' : entries.length ? '没有符合筛选条件的作品' :
        options.personal ? '还没有收藏。点击影片卡片左上角的星星，即可加入个人影片库。' : '暂无搜索结果';
      renderPage();
      // Exports use the complete filtered order, including cards below the lazy-render boundary.
      if (notify && options.onVisibleChange && (!lastReported || lastReported.length !== visible.length ||
          visible.some((entry, i) => lastReported[i] !== entry))) {
        lastReported = visible;
        options.onVisibleChange(visible.map(entry => entry.item.id));
      }
    }

    function renderPage(appendOnly = false) {
      if (recycle && !showing && !host.getClientRects().length) return;
      // A local reveal appends a single slice; leave all preceding DOM
      // and observations untouched. Reconcile the full order only on changes.
      const offset = appendOnly ? grid.childElementCount : 0;
      const cards = visible.slice(offset,limit).map((entry,i)=>renderCard(entry,offset+i));
      const keep = new Set(cards);
      if (!appendOnly) for (const child of [...grid.children]) if (!keep.has(child)) {
        if (helpAnchor && child.contains(helpAnchor)) hideTagHelp();
        if (infoAnchor && child.contains(infoAnchor)) hideInfo();
        proximity?.unobserve(child);
        const detached = owners.get(child);
        if (detached) drop(detached);
        else if (options.downloads) child.dispatchEvent(new Event('lg-unmounted'));
        grid.removeChild(child);
      }
      let cursor = appendOnly ? null : grid.firstElementChild;
      for (const card of cards) {
        if (card !== cursor) {
          const returning = !card.isConnected;
          grid.insertBefore(card, cursor);
          if (returning && options.downloads) card.dispatchEvent(new Event('lg-mounted'));
        }
        else cursor = cursor.nextElementSibling;
        if (showing) {
          recycle?.observe(card);
          if (!owners.get(card)?.parked) proximity?.observe(card);
        }
      }
      const shown = offset + cards.length;
      loadMore.hidden = shown >= visible.length;
      if (!loadMore.hidden) loadMore.textContent = '加载更多 · ' + shown + ' / ' + visible.length;
    }

    function revealMore() {
      if (limit >= visible.length) return;
      limit += pageSize;
      renderPage(true);
      // Re-evaluate if a set of short cards left the sentinel in view.
      sentinel.unobserve(loadMore);
      sentinel.observe(loadMore);
    }
    // The observer can stay intersecting across a batch update. A bottom
    // gesture must still be able to reveal the next local slice.
    function revealPending() {
      if (layoutFrame) return true;
      if (limit >= visible.length) return false;
      revealMore();
      return true;
    }
    function reachedTail(count) {
      if (!count || !scrollRoot || layoutFrame || limit < visible.length) return false;
      const start = Math.max(0, visible.length - count);
      const bottom = scrollRoot.getBoundingClientRect().bottom;
      return visible.slice(start, start + 4).some(entry => {
        const box = entry.card?.getBoundingClientRect();
        return box?.height && box.top <= bottom;
      });
    }
    function viewportIds() {
      // Inspect the live viewport without rewriting spans or triggering scroll anchoring.
      const rendered = visible.slice(0, grid.childElementCount);
      const viewport = scrollRoot?.getBoundingClientRect();
      const top = Math.max(viewport?.top || 0, toolbar.getBoundingClientRect().bottom);
      const bottom = viewport?.bottom ?? window.innerHeight;
      if (bottom <= top) return [];
      return rendered.filter(entry => {
        const box = entry.card?.getBoundingClientRect();
        return box?.height && box.top < bottom && box.bottom > top;
      }).map(entry => entry.item.id);
    }
    const sentinel = new IntersectionObserver(events => {
      if (events.some(e => e.isIntersecting && e.boundingClientRect.height) && !loadMore.hidden) revealMore();
    }, preload);
    // A hidden tab starts at zero size. Disconnect while hidden and take a
    // fresh reading on reveal even if an old observer saw a zero-size target.
    const visibility = new ResizeObserver(([box]) => {
      const active = box.contentRect.width > 0;
      if (active === showing) return;
      showing = active;
      if (showing) {
        if (recycle) renderPage();
        else if (proximity) for (const card of grid.children) proximity.observe(card);
        for (const [node, request] of pending) request.source.observe(node);
        sentinel.observe(loadMore);
      } else {
        hideTagHelp();
        hideInfo();
        proximity?.disconnect();
        if (recycle) {
          for (const card of [...grid.children]) {
            const entry = owners.get(card);
            const span = Number(card.style.gridRowEnd.split(' ')[1]);
            if (entry && span > 4) park(entry,span * 4 - 16);
          }
          recycle.disconnect();
        }
        near.disconnect();
        thumbnails.disconnect();
        sentinel.disconnect();
      }
    });
    visibility.observe(host);

    function updateChoices(node, key) {
      const value = node.value;
      const counts = new Map();
      for (const entry of entries) {
        for (const tag of entry[key]) counts.set(tag, (counts.get(tag) || 0) + 1);
      }
      const options = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      const signature = JSON.stringify(options);
      if (node.dataset.choices === signature) return;
      node.dataset.choices = signature;
      node.replaceChildren(node.options[0], ...options.map(([name, n]) => new Option(name + ' (' + n + ')', name)));
      node.value = counts.has(value) ? value : '';
      node.hidden = counts.size === 0 || (key === 'sources' && counts.size === 1 && !node.value);
      if (node.hidden) node.value = '';
    }

    // IPC snapshots are plain data. Compare to the actual prior row rather
    // than retaining another potentially large JSON string for every item.
    function sameData(a,b) {
      if (a === b) return true;
      if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
      if (Array.isArray(a)) {
        if (!Array.isArray(b) || a.length !== b.length) return false;
        for (let n=0;n<a.length;n++) if (!sameData(a[n],b[n])) return false;
        return true;
      }
      if (Array.isArray(b)) return false;
      const keys = Object.keys(a);
      if (keys.length !== Object.keys(b).length) return false;
      for (const key of keys) if (!Object.hasOwn(b,key) || !sameData(a[key],b[key])) return false;
      return true;
    }
    function update(items) {
      const nextById = new Map();
      entries = list(items).map((item, i) => {
        let key = item.id ?? (item.url || i);
        if (nextById.has(key)) key = Symbol();
        let entry = byId.get(key);
        if (!entry || !sameData(entry.item,item)) {
          const magnets = list(item.magnets).filter(m => isMagnet(m?.uri))
            .sort((a, b) => (Number(b.size) || 0) - (Number(a.size) || 0));
          const sizes = magnets.map(m => Number(m.size)).filter(n => n > 0);
          const tags = unique(list(item.tags));
          const sources = unique(list(item.sources).map(s => s.name));
          const search = fold([item.title, item.author, item.code, item.series, item.region, ...list(item.actors), ...list(item.shares).map(s => s?.provider),
            ...tags, ...sources, ...magnets.map(m => m.name)].join(' '));
          if (entry?.card && recycle) owners.delete(entry.card);
          entry = {
            tags, sources, search, item, magnets, dirty: true, parked: entry?.parked,
            card: entry?.card, media: entry?.media || {}, allSites: !!entry?.allSites,
            min: sizes.length ? Math.min(...sizes) : 0, max: sizes.length ? Math.max(...sizes) : 0,
            rank: Number.isFinite(item.matchRank) ? item.matchRank : null,
            date: Number.isFinite(Date.parse(item.date || '')) ? Date.parse(item.date) : null,
            duration: timeValue(item.duration)
          };
        }
        if (recycle && entry.card) owners.set(entry.card,entry);
        nextById.set(key, entry);
        return entry;
      });
      for (const [key, entry] of byId) {
        if (entry.card && !nextById.has(key)) {
          drop(entry);
        }
      }
      byId = nextById;
      if (!searchResults) {
        updateChoices(tags, 'tags');
        updateChoices(sources, 'sources');
      }
      refresh();
    }

    sources.addEventListener('change', () => {
      siteFilter = null;
      applyFilters();
    });
    for (const node of [tags, sort]) node.addEventListener('change', applyFilters);
    filter.addEventListener('input', applyFilters);
    tags.hidden = sources.hidden = true;
    refresh(false);
    return {
      update,
      setSource,
      getSource: () => siteFilter?.siteId || '',
      viewportIds, revealPending, reachedTail,
      setMagnetLabel,
      setFavorites,
      destroy() {
        showing = false;
        hideTagHelp();
        hideInfo();
        proximity?.disconnect();
        observer.disconnect();
        cancelAnimationFrame(layoutFrame);
        resized.clear();
        sentinel.disconnect();
        near.disconnect();
        thumbnails.disconnect();
        visibility.disconnect();
        recycle?.disconnect();
        for (const entry of byId.values()) {
          if (options.downloads) entry.card?.dispatchEvent(new Event('lg-unmounted'));
          releaseStrip(entry.media);
          release(entry.media.cover);
        }
        pending.clear();
        clearTimeout(noticeTimer);
        if (viewer.open) viewer.close();
        host.remove();
        entries = visible = topicRows = [];
        lastReported = null;
        byId.clear();
      }
    };
  }

  window.Waterfall = { mount };
})();
