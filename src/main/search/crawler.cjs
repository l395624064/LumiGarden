'use strict'

const templates = [
  ['cards', '影视卡片', '海报墙、图文列表、作品详情和结构化影片资料', '列表', true],
  ['rows', '表格与论坛', '资源表格、论坛主题、搜索结果行和纯文字列表', '列表', true],
  ['catalog', '首页补搜', '站内表单无结果时，按片名匹配首页目录，只读取命中的详情', '列表', false],
  ['film', '中文影片资料', '提取片名、主演、类型、产地和上映日期，忽略下载站后缀和站点编号', '抓取', false],
  ['online', '在线观看', '识别公开的 MP4、M4V、MKV、WebM、HLS、影片结构化资料和普通播放页，区分视频与网页', '抓取', false],
  ['official', '官方视频站', '使用已配置的站点适配读取公开搜索结果的标题、封面和播放页', '抓取', false],
  ['archive', '开放影片索引', '按外部适配读取公开影片资料和磁链', '接口', false],
  ['peertube', 'PeerTube', '使用本站公开的视频搜索和详情接口', '接口', false],
  ['links', '链接与正文', '磁力链接、网盘分享与提取码、纯文本和下载地址', '抓取', true],
  ['hidden', '隐藏属性', '复制按钮、隐藏输入框、data 属性和点击参数', '抓取', true],
  ['lazy', '懒加载图片', '延迟加载、高清图片、响应式图片和背景图', '抓取', true],
  ['deep', '深度扫描', '额外检查页面脚本、CSS 内容、模板和开放的 Shadow DOM', '抓取', false],
  ['clean', '排除干扰', '排除广告区域、预告、样片和可执行文件', '排除', true],
  ['hd', '仅高清', '仅保留标注 HD、720p、1080p、2K、4K 等清晰度的磁链', '命中', false],
  ['sub', '仅字幕', '仅保留标注字幕、中文、繁简、SUB 或 CHS 等的磁链', '命中', false],
  ['largest', '只留最大', '每部作品保留已知体积最大的一条，均未知时保留首条', '命中', false]
].map(([id, label, description, group, enabled]) => ({ id, label, description, group, default: enabled }))

// Page helpers are serialized independently into the browser's isolated world.
// Only read an explicitly published, exact category on the same site.
// A category is never a synthetic search URL, nor a login or redirect.
function findChannel(keyword) {
  const term = String(keyword || '').trim()
  if (!/^(?:电影|電影|电视剧|電視劇|纪录片|紀錄片|综艺|綜藝|短剧|短劇|动漫|動漫|动画|動畫|体育|體育|音乐|音樂|影视|影視|少儿|少兒|movies|films|series|animation|documentaries)$/i.test(term)) return ''
  for (const a of document.querySelectorAll('a[href]:not([download])')) {
    if (a.textContent.trim() !== term || !a.getClientRects().length ||
        !a.checkVisibility({opacityProperty:true,visibilityProperty:true}) ||
        a.closest('form,dialog,footer,[role=dialog],[hidden],[inert],[aria-hidden=true],[rel~=sponsored],.ad,.ads,[data-ad],.paywall')) continue
    let u
    try { u = new URL(a.getAttribute('href'),document.baseURI) } catch { continue }
    const section = /^\/(?:[a-z][\w-]{1,20}\/){1,2}index\.s?html?$/i.test(u.pathname) &&
      a.closest('ul,ol,nav,[role=navigation]') && /电影|电视剧|体育|综艺|动漫|纪录片/.test(a.closest('ul,ol,nav,[role=navigation]').innerText.replace(term,''))
    // Some category rails attach short attribution fields to every entry.
    // Require the published local navigation link, never a redirect or token.
    const query = [...u.searchParams]
    const nav = query.length && a.closest('nav,ul,ol,[role=navigation]')
    if (query.length && (!nav || query.length > 4 || new Set(query.map(([k])=>k)).size !== query.length ||
        !/电影|电视剧|体育|综艺|动漫|纪录片/.test(nav.innerText.replace(term,'')) ||
        query.some(([k,v])=>!/^(?:_?source_?|from|ref|lastp|utm_source|utm_medium)$/i.test(k) || !/^[a-z0-9_-]{1,32}$/i.test(v)))) continue
    if (u.origin !== location.origin || u.username || u.password || u.hash ||
        !/^https?:$/.test(u.protocol) || u.href === location.href ||
        !/^\/(?:[\w-]{1,40}\/){0,3}(?:[\w-]{1,40}(?:\.s?html?)?)?\/?$/i.test(u.pathname) ||
        (!section && !/^\/(?:movies?|films?|tv|series|drama|cartoon|anime|music|sports?|channels?|shows?|categories|category|topics?|video|list|vodtype|documentary|variety)(?:[/.]|$)/i.test(u.pathname)) ||
        /\/(?:redirect|go|out|logout|login|user|account|buy|join|delete|download|payment)(?:[/.]|$)/i.test(u.pathname)) continue
    return u.href
  }
  return ''
}

function findSearchEntry({searchOnly=false}={}) {
  if (document.querySelector('#challenge-running,#challenge-stage,form#challenge-form')) return ''
  for (const a of document.querySelectorAll('a[href]:not([download])')) {
    if (a.closest('[rel~=sponsored],.ad,.ads,[data-ad-slot],[aria-hidden=true]')) continue
    let target
    try { target = new URL(a.getAttribute('href'), document.baseURI) } catch { continue }
    if (target.origin !== location.origin || !/^https?:$/.test(target.protocol) ||
        target.username || target.password || target.href === location.href ||
        (target.search && !/^\?(?:q|s|wd|kw|keyword|query)=$/i.test(target.search))) continue
    const route = target.hash ? /^#!?(\/(?:search|find|query|lookup)\/?)$/i.exec(target.hash)?.[1] : target.pathname
    if (!route || !/\/(?:search|sousuo|find|lookup|query|so)(?:\/index)?(?:\.(?:html?|php|aspx?))?\/?$/i.test(route)) continue
    if (!/搜索|搜寻|搜尋|检索|檢索|查询|search|検索|검색/i.test([a.className, a.textContent, a.title, a.getAttribute('aria-label')].join(' '))) continue
    if (a.getClientRects().length && a.checkVisibility({opacityProperty:true,visibilityProperty:true})) return target.href
  }
  // If there is no usable entrance or following it returned to the same
  // landing page, let the user handle its age form. Never submit the form.
  const noEntry = () => !document.querySelector('article,video,.video-card,.video-item') &&
    document.querySelector('dialog.age-gate form[method=post],dialog[data-age-gate] form[method=post]')
    ? {loginRequired:'age'} : ''
  // Address bulletins advertise mirrors, not a searchable local catalogue.
  if (!searchOnly && !document.querySelector('input:not([type=hidden]),textarea,video,.video-card,.video-item,[role=search],[data-player],.age-gate,dialog,[role=dialog]') &&
      [...document.querySelectorAll('h1,h2,h3')].some(h=>h.getClientRects().length &&
        /(?:最新地址|最新網址|最新网址|永久地址|永久网址|永久網址|域名发布|域名發布)/.test(h.innerText)) &&
      /(?:线路|線路|域名|备用地址|備用地址|地址发布|地址發布)/.test(document.body.innerText) &&
      ![...document.links].some(a=>a.origin===location.origin && a.pathname!==location.pathname && a.getClientRects().length)) return {entryNotice:true}
  if (searchOnly) return noEntry()
  // A portal can have a single, clearly advertised local library entrance.
  // Only follow a repeated, visible navigation link, never a mirror or a gate.
  if (![...document.querySelectorAll('form,input:not([type=hidden]),video,article,[data-paywall],dialog,[role=dialog],.age-gate')]
      .some(d=>d.getClientRects().length && d.checkVisibility({opacityProperty:true,visibilityProperty:true}))) {
    const entries = new Map()
    for (const a of document.querySelectorAll('a[href]:not([download])')) {
      if (a.closest('[rel~=sponsored],.ad,.ads,[data-ad],[data-ad-slot],[aria-hidden=true]') ||
          a.closest('dialog,footer,form,[inert]')) continue
      let u
      try { u = new URL(a.href,location.href) } catch { continue }
      if (u.origin !== location.origin || u.username || u.password || u.search || u.hash ||
          u.pathname === location.pathname || !/^\/(?:watch|videos?|library|browse|catalog)(?:\.html?)?\/?$/i.test(u.pathname) ||
          !/观看|觀看|影片|视频|視頻|片库|片庫|watch|browse|videos/i.test(a.textContent)) continue
      const entry=entries.get(u.href)||{count:0,visible:false}
      entry.count++
      entry.visible ||= !!a.getClientRects().length && a.checkVisibility({opacityProperty:true,visibilityProperty:true})
      entries.set(u.href,entry)
    }
    if (entries.size===1) {
      const [[href,entry]]=entries
      if (entry.count>=2 && entry.visible) return href
    }
  }
  return noEntry()
}

// Follow only a search URL the site actually publishes. A SearchAction
// declares a template. For ordinary hot-search links require two different
// visible terms, each exactly matching its value on the same local route.
function advertisedSearch(keyword) {
  const term = String(keyword || '').trim()
  if (!term || term.length > 256) return ''
  // Ignore stale schema on an address bulletin. Never follow a mirror.
  if (!document.querySelector('input:not([type=hidden]),textarea,video,.video-card,.video-item,[role=search],[data-player],.age-gate,dialog,[role=dialog]') &&
      [...document.querySelectorAll('h1,h2,h3')].some(h=>h.getClientRects().length &&
        /(?:最新地址|最新網址|最新网址|永久地址|永久网址|永久網址|域名发布|域名發布)/.test(h.innerText)) &&
      /(?:线路|線路|域名|备用地址|備用地址|地址发布|地址發布)/.test(document.body.innerText) &&
      ![...document.links].some(a=>a.origin===location.origin && a.pathname!==location.pathname && a.getClientRects().length)) return ''
  const route = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:search|query|find|lookup|sousuo|vodsearch)(?:\.(?:php|html?|aspx?))?\/?$/i
  function substitute(raw, value) {
    let u
    try { u = new URL(raw,document.baseURI) } catch { return '' }
    if (u.origin !== location.origin || !/^https?:$/.test(u.protocol) || u.username || u.password || u.hash) return ''
    const query = [...u.searchParams]
    if (query.length) {
      const keys = query.filter(([k]) => /^(?:q|s|wd|kw|keywords?|query|term|search|word)$/i.test(k))
      if (keys.length !== 1 || query.length > 5 || query.some(([k,v]) => k !== keys[0][0] &&
          (!/^(?:type|category|lang|sort|order|page)$/i.test(k) || !/^[\w-]{0,32}$/.test(v)))) return ''
      const [name, input] = keys[0]
      if (input !== value ||
          !(route.test(u.pathname) || u.pathname === '/' && /^(?:q|s|search)$/i.test(name))) return ''
      u.searchParams.set(name, term)
    } else {
      const path = u.pathname.replace(/\/$/, ''), base = path.slice(0,path.lastIndexOf('/')+1)
      if (!route.test(base) || /[\\/?#%]|^\.\.?$/.test(term)) return ''
      try {
        if (decodeURIComponent(path.slice(base.length)) !== value) return ''
        u.pathname = base + encodeURIComponent(term) + (u.pathname.endsWith('/') ? '/' : '')
      } catch { return '' }
    }
    return u.href
  }
  for (const node of [...document.querySelectorAll('script[type="application/ld+json"]')].slice(0,16)) {
    if (node.textContent.length > 262144) continue
    let data
    try { data = JSON.parse(node.textContent) } catch { continue }
    for (const site of [data].flat().flatMap(v => v?.['@graph'] || v)) {
      if (site?.['@type'] !== 'WebSite') continue
      for (const action of [site.potentialAction].flat()) {
        if (action?.['@type'] !== 'SearchAction' || (action.httpMethod || 'GET') !== 'GET') continue
        const target = action.target
        if ((target?.httpMethod || 'GET') !== 'GET') continue
        const raw = typeof target === 'string' ? target : target?.urlTemplate
        const marker = typeof raw === 'string' && raw.match(/\{(?:search_term_string|searchTerms|query)\}/i)?.[0]
        const result = marker && substitute(raw,marker)
        if (result) return result
      }
    }
  }
  // Some headers collapse the public site-search box using CSS. Read a
  // declared, unambiguous GET route only; never submit hidden form state.
  if (!document.querySelector('dialog[open],[aria-modal=true],[data-sitekey],.captcha,.age-gate,.paywall')) {
    const actions = new Set()
    for (const form of document.querySelectorAll('header form[role=search][action],header form.search-form[action],[role=banner] form[role=search][action],form.search-form[action]:has(input[type=text][name=q])')) {
      if (form.method!=='get' || !form.getAttribute('action')?.trim() ||
          form.closest('[hidden],[aria-hidden=true],[inert],.ad,.ads,[data-ad],dialog,[role=dialog]') ||
          form.matches('[onsubmit],[data-url],[data-href]') ||
          form.querySelector('[formaction],[formmethod],[type=hidden],[type=password],[onclick]')) continue
      const fields=[...form.elements].filter(el=>el.name)
      const input=fields[0]
      const textOnly=fields.length===1&&input.type==='text'&&input.name==='q'&&form.matches('.search-form')&&
        !document.querySelector('input[type=password]')&&
        ![...document.querySelectorAll('.consent,[role=dialog],[data-consent]')].some(el=>
          el.checkVisibility({opacityProperty:true,visibilityProperty:true}))&&
        !input.checkVisibility({opacityProperty:true,visibilityProperty:true})&&
        form.querySelector('[type=submit]')&&/search|find|query/i.test(input.id+' '+input.className+' '+input.placeholder)
      if (fields.length!==1 || !textOnly&&input.type!=='search' || !/^(q|s|query|keyword|term)$/i.test(input.name) ||
          !form.contains(input) || input.value || input.disabled || input.readOnly ||
          input.closest('[hidden],[inert],[aria-hidden=true]') || !textOnly&&input.getClientRects().length) continue
      try {
        const u=new URL(form.action)
        if (u.origin!==location.origin || u.search || u.hash || u.username || u.password ||
            !(route.test(u.pathname) || u.pathname==='/' && input.name==='s')) continue
        u.searchParams.set(input.name,term)
        actions.add(u.href)
      } catch {}
    }
    if (actions.size===1) return [...actions][0]
  }
  const routes = new Map()
  for (const a of [...document.querySelectorAll('a[href*="search" i],a[href*="query" i],a[href*="find" i],a[href*="sousuo" i]')].slice(0,128)) {
    if (a.closest('dialog,form,[role=dialog],[download],[inert],.ad,.ads,[data-ad],[data-sponsored],[rel~=sponsored],[aria-hidden=true]') ||
        !a.getClientRects().length || !a.checkVisibility({visibilityProperty:true,opacityProperty:true})) continue
    const word = a.textContent.trim()
    if (!word || word.length > 64) continue
    const result = substitute(a.href,word)
    if (!result) continue
    if (routes.has(result) && routes.get(result) !== word) return result
    routes.set(result,word)
  }
  return ''
}

async function submitSearch(keyword, expanded = false) {
  const videoSection=typeof keyword==='object'&&keyword?.videoSection===true
  const term = String((videoSection?keyword.keyword:keyword)||'').trim()
  if (!term) return false
  if (document.querySelector('#challenge-running,#challenge-stage,form#challenge-form') ||
      /^(?:just a moment|attention required|verify you are human|请稍候…|請稍候…|人机验证|访问验证|请完成安全验证)/i.test(document.title.trim()))
    return {loginRequired:'verification'}
  const visible = el => {
    const style = getComputedStyle(el)
    return !el.disabled && !el.readOnly && el.getClientRects().length &&
      style.visibility !== 'hidden' && style.opacity !== '0'
  }
  const looksLikeSearch = /search|query|keyword|\b(?:suche[n]?|recherche[r]?|buscar|ricerca|zoeken|pesquisa[r]?|szukaj)\b|检索|檢索|搜索|搜寻|搜尋|查询|关键词|关键字|關鍵字|検索|キーワード|검색/i
  const targets = []
  // Responsive headers can collapse their search box to a single icon.
  // Only consider an explicit local GET form with a visible submit control.
  function compactSearch(form, el) {
    if (!form || form.method !== 'get' || !form.hasAttribute('action') ||
        !el.name || el.type !== 'search' || el.disabled || el.readOnly ||
        form.closest('[inert],[aria-hidden=true],.ad,.ads,[data-ad-slot]')) return false
    const endpoint = new URL(form.getAttribute('action'), document.baseURI)
    if (endpoint.origin !== location.origin || endpoint.username || endpoint.password ||
        !/^https?:$/.test(endpoint.protocol) || endpoint.search || endpoint.hash ||
        !/search|find|lookup|query|sousuo/i.test(endpoint.pathname+' '+form.getAttribute('role'))) return false
    const controls = [...form.elements]
    return controls.every(c => c === el || c.disabled || !c.name && /^(button|submit|reset)$/.test(c.type)) &&
      controls.some(c => c.type === 'submit' && !c.hasAttribute('formaction') &&
        !c.hasAttribute('formmethod') && visible(c))
  }
  for (const el of document.querySelectorAll('input,textarea,[contenteditable="true"]')) {
    if (el.tagName === 'INPUT' && !['text', 'search'].includes(el.type)) continue
    const form = el.form || el.closest('form')
    if (form?.querySelector('input[type=password]') || el.closest('.ad,.ads,[data-ad],[data-ad-slot],[inert],[aria-hidden=true]')) continue
    if (form?.hasAttribute('action')) {
      try { if (new URL(form.getAttribute('action'), document.baseURI).origin !== location.origin) continue }
      catch { continue }
    }
    const compact = !visible(el)
    if (compact && !compactSearch(form, el)) continue
    const context = el.parentElement?.closest('[role=search],[class*="search" i],[id*="search" i]')
    const single = !form && context && !context.matches('body,main,html') &&
      context.querySelectorAll('input:not([type=hidden]),textarea,[contenteditable="true"]').length === 1
    const hints = [el.name, el.id, el.placeholder, el.className, el.getAttribute('aria-label'), form?.id,
      form?.className, form?.getAttribute('action'), form?.getAttribute('role')].join(' ')
    const endpoint = form?.getAttribute('action')?.split(/[?#]/)[0] || ''
    // The global field can search people or channels. Prefer an explicitly
    // labelled work search in the catalogue, including localized forms.
    const label = [el.placeholder, el.getAttribute('aria-label'), el.title].join(' ')
    const works = /作品|影片|电影|電影|视频|視頻|片名|書名|书名|動画|タイトル|\b(?:videos?|titles?|films?|movies?|works?)\b/i
    const specific = form?.method === 'get' && looksLikeSearch.test(hints) && works.test(label)
    const score = (specific ? 10 : 0) +
      (/(?:^|\/)(?:search|find|query|sousuo)(?:[./_-]|$)/i.test(endpoint) ? 5 : 0) +
      (el.closest('header,[role=search]') && looksLikeSearch.test(hints) ? 1 : 0) +
      (el.type === 'search' ? 4 : 0) + (looksLikeSearch.test(hints) ? 2 : 0) +
      (/^(q|s|wd|kw|k)$/i.test(el.name) ? 1 : 0) +
      (single && el.tagName === 'INPUT' && (context.matches('[role=search]') ||
        /(?:^|[\s_-])search(?:[-_ ]?(?:box|bar|input|field|wrap|form))?(?:$|[\s_-])/i.test(context.className+' '+context.id)) ? 2 : 0)
    if (score) targets.push({ el, form, compact, score: compact ? 0 : score })
  }
  const target = targets.sort((a, b) => b.score - a.score)[0]
  if (!target && expanded !== true) {
    // Header switches can reveal a search box, but never opt into an
    // agreement, age declaration, subscription or other account choice.
    let reveal = [...document.querySelectorAll('button,[role=button],[role=switch][aria-checked=false]')].find(btn =>
      !btn.closest('[role=dialog],dialog,[aria-modal=true],.age-gate,[data-consent],.consent,[data-paywall]') &&
      !btn.matches('[aria-expanded=true],[aria-checked=true],[aria-disabled=true]') &&
      !btn.form && !btn.closest('a,form,.ad,.ads,[data-ad],[data-ad-slot],[inert],[aria-hidden=true]') &&
      !btn.hasAttribute('formaction') && visible(btn) &&
      [btn.textContent,btn.title,btn.getAttribute('aria-label')].some(v =>
        /^(?:打开|展開|展开|開啟|进入|進入|显示|顯示|切换至|open |show )?(?:(?:站内|站內)?(?:搜索|搜寻|搜尋|检索|檢索)(?:视频|視頻|影片|電影|电影|作品|内容|內容|框)?|検索|검색|suche[n]?|recherche[r]?|buscar|ricerca|zoeken|pesquisa[r]?|szukaj|search(?: videos?| films?| movies?| titles?)?)$/i.test(v?.trim())))
    // Some headers render the magnifier as a plain control next to a
    // collapsed search input. Only expand one locally paired, visible
    // toggle. Never submit its form or open a link on its behalf.
    if (!reveal) {
      const controls = []
      const scope = 'header,[role=banner],[role=search],.header,.site-header'
      const reject = 'form,a,label,dialog,[role=dialog],[role=menu],[role=switch],[data-href],[data-url],[onclick],[hidden],[inert],[aria-disabled=true],[aria-hidden=true],[aria-expanded=true],[aria-modal=true],.ad,.ads,[data-ad],[data-ad-slot],[data-consent],.consent,.age-gate,[data-paywall]'
      for (const btn of document.querySelectorAll(':is(header,[role=banner],[role=search],.header,.site-header) :is(div,span,button,i)[class*="search" i]')) {
        if (!/(?:^|\s)(?:search[-_](?:btn|button|open|toggle|icon)|(?:btn|toggle|open|icon)[-_]search)(?:\s|$)/i.test(btn.getAttribute('class')) ||
            btn.closest(reject) || !btn.closest(scope) || !visible(btn) || btn.form ||
            btn.querySelector('a,input,button,form,textarea,[role=button],[data-url],[onclick]') ||
            !/^(?:搜索|搜尋|检索|検索|search|suche|recherche|buscar)?$/i.test(btn.textContent.trim()) ||
            [btn.title,btn.getAttribute('aria-label')].some(v=>v && !/^(?:打开|展开|open )?(?:搜索|搜尋|检索|検索|search|suche|recherche|buscar)$/i.test(v.trim()))) continue
        const area=btn.closest(scope)
        const boxes=[...area.querySelectorAll('input:not([type=hidden]),textarea,[contenteditable=true]')]
        const field=boxes[0]
        if (boxes.length!==1 || !['text','search'].includes(field.type) || field.disabled || field.readOnly ||
            visible(field) || field.form || field.closest('dialog,[role=dialog],.ad,.ads,[data-ad],[inert]') ||
            !(field.type==='search' || looksLikeSearch.test([field.name,field.id,field.placeholder,field.parentElement?.className,field.ariaLabel].join(' ')))) continue
        if (btn.matches('[aria-controls]') && !document.getElementById(btn.getAttribute('aria-controls'))?.contains(field)) continue
        controls.push(btn)
        if (controls.length>1) break
      }
      if (controls.length===1) reveal=controls[0]
    }
    if (reveal && globalThis.__lgSearchOpened !== reveal) {
      globalThis.__lgSearchOpened = reveal
      reveal.click()
      // Some routed pages mount the input only after an async chunk loads.
      // Wait for this one activation instead of toggling it closed again.
      for (let n=0;n<25;n++) {
        await new Promise(resolve => setTimeout(resolve,100))
        if ([...document.querySelectorAll('dialog[open],.age-gate,[data-age-gate],[data-sitekey],form#challenge-form')]
          .some(box=>visible(box)&&!box.querySelector('input[type=search]'))) return false
        const outcome = await submitSearch(keyword,true)
        if (outcome) return outcome
      }
    }
  }
  if (!target) return false
  const { el, form, compact } = target
  // Detect failed JS submissions before reusing the home page as results.
  // The main frame's isolated world is discarded on a normal navigation.
  function signature() {
    // SPA results can be appended after a long list of filter links, or
    // published as data attributes. Do not use autocomplete as evidence.
    const links = [...document.querySelectorAll('a[href],a[data-href],[data-url],[data-link]')].filter(a =>
      !a.closest('header,nav,footer,aside,form,[role=listbox],.autocomplete,.suggestions,.ad,.ads,[data-ad],.recommend,.related') &&
      a.getClientRects().length)
    const sample = links.length > 500 ? [...links.slice(0,250),...links.slice(-250)] : links
    return sample.map(a => [a.getAttribute('href') || a.dataset.href || a.dataset.url || a.dataset.link,
      a.textContent.trim().slice(0,80),a.title || a.querySelector('img')?.alt || ''].join('\t')).join('\n')
  }
  const initial = signature(), before = location.href
  globalThis.__lgSearchUnchanged = key => !!initial && term === key && before === location.href && initial === signature()
  el.focus()
  if (el.isContentEditable) el.textContent = term
  else {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, term)
  }
  el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: term }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
  const scope = form || el.parentElement.closest('.input-group,[role=search],.search,.search-box,[class*="search" i],[id*="search" i]') || el.parentElement
  const buttons = [...scope.querySelectorAll('button,input[type=submit],[role=button]')].filter(btn =>
    btn !== globalThis.__lgSearchOpened && visible(btn) && !btn.hasAttribute('formaction') && !btn.closest('a,.ads,.ad,[data-ad],[inert],[aria-disabled=true],[aria-hidden=true]') &&
    !/取消|关闭|重置|清空|清除|历史|记录|登录|cancel|clear|reset|close|history|sign-in|login/i.test([btn.textContent,btn.title,btn.ariaLabel,btn.className].join(' ')) &&
    (!btn.form || btn.form === form) && !/^(reset|file)$/.test(btn.type))
  let button = buttons.find(btn =>
    looksLikeSearch.test([btn.textContent, btn.value, btn.title, btn.getAttribute('aria-label'), btn.className,
      btn.querySelector('svg,i,span')?.getAttribute('class')].join(' '))) ||
    (!form && buttons.length === 1 && !buttons[0].textContent.trim() &&
      (scope.matches('.input-group,[role=search],.search,.search-box') ||
        buttons[0].matches('[type=submit]') && !scope.matches('body,html,main') && !buttons[0].title && !buttons[0].ariaLabel) &&
      scope.querySelectorAll('input').length === 1 && (el.type === 'search' || looksLikeSearch.test(el.id+' '+el.placeholder)) && buttons[0])
  // Some SPA search boxes bind only a click handler to an adjacent icon.
  // Require a single unambiguous local control; never click links or submit
  // an unrelated form when the scope or purpose is unclear.
  // An unlabeled header input may use a neighboring search glyph.
  const headerSearch = scope.closest('header,[role=banner]') && scope === el.parentElement &&
    /(?:^|[-_\s])search(?:$|[-_\s])/i.test(scope.className+' '+scope.id)
  if (!form && !button && !buttons.length && !scope.matches('body,html,main') &&
      scope.querySelectorAll('input,textarea,[contenteditable=true]').length === 1 &&
      (headerSearch || el.type === 'search' || looksLikeSearch.test([el.name,el.placeholder,el.id].join(' ')))) {
    const icons = [...scope.querySelectorAll('div,span,i')].filter(icon =>
      icon !== globalThis.__lgSearchOpened && visible(icon) && !icon.contains(el) &&
      !icon.closest('a,form,button,label,[role=button],[role=dialog],dialog,[role=switch],[aria-hidden=true],[aria-disabled=true],[aria-expanded],.ad,.ads,[data-ad],[inert]') &&
      (/(?:^|\s)(?:search[-_]?(?:button|btn|submit|icon)|(?:button|btn|submit|icon)[-_]?search)(?:$|\s)/i.test(
        [icon.id,icon.getAttribute('class')].join(' ')) ||
        headerSearch && /(?:^|\s)icon[-_](?:nav|header|top)[-_]search(?:$|\s)/i.test(icon.getAttribute('class'))) &&
      (!icon.textContent.trim() || /^(?:搜索|搜尋|检索|檢索|検索|검색|search)$/i.test(icon.textContent.trim())))
    if (icons.length === 1) button = icons[0]
  }
  // If a public video channel advertises its own video/photo radio group,
  // keep that channel on a same-origin GET. Never click concealed controls,
  // opt into a new setting or override a non-default choice.
  if(videoSection&&!compact&&form?.method==='get'&&form.hasAttribute('action')&&
     /(?:^|\/)videos?\/?$/i.test(location.pathname)&&el.type==='search'&&/^(s|q|query)$/i.test(el.name)&&
     form.matches('[role=search],.search-form')&&form.closest('header,[role=banner],main')&&
     !form.querySelector('[formaction],[formmethod],[type=hidden],[type=password],[onclick],[onchange],[required]:not(input[type=search])')&&
     !form.matches('[onsubmit],[onchange],[data-url]')){
    const endpoint=new URL(form.action)
    const fields=[...form.elements],group=fields.filter(e=>e.type==='radio')
    const kind=e=>e.value.toLowerCase().match(/^([a-z0-9]{1,18}[-_])?(videos?|photos?|images?)([-_][a-z0-9]{1,18})?$/)
    const video=group.filter(e=>kind(e)?.[2]?.startsWith('video'))
    const submit=fields.filter(e=>e.type==='submit'&&visible(e))
    const other=group.find(e=>/^(?:photos?|images?)$/.test(kind(e)?.[2]))
    const format=e=>{const [,before,,after]=kind(e);return (before||'')+'*'+(after||'')}
    if(endpoint.origin===location.origin&&!endpoint.search&&!endpoint.hash&&!endpoint.username&&!endpoint.password&&
       /^\/(?:search\/?)?$/.test(endpoint.pathname)&&submit.length===1&&group.length===3&&video.length===1&&
       other&&format(other)===format(video[0])&&group.some(e=>e.checked&&/^(?:all|)$/.test(e.value))&&
       group.every(e=>/^(?:post_type|media_type|type)$/.test(e.name)&&e.name===video[0].name&&
          !e.disabled&&!e.closest('[inert],[aria-disabled=true],[hidden],.consent,dialog,[role=dialog]'))&&
       fields.every(e=>form.contains(e)&&(e===el||group.includes(e)||!e.name&&/^(button|submit)$/.test(e.type)))){
      video[0].checked=true
      button=submit[0]
    }
  }
  // Let executeJavaScript return before form navigation tears down the page.
  setTimeout(() => {
    if (!el.isConnected || location.href !== before) return
    if (form) form.target = '_self'
    if (button?.isConnected && !compact) { if (form) button.formTarget = '_self'; button.click() }
    else if (form) HTMLFormElement.prototype.requestSubmit.call(form)
    else for (const type of ['keydown', 'keypress', 'keyup']) {
      el.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, charCode: type === 'keypress' ? 13 : 0, bubbles: true }))
    }
  }, 30)
  return true
}

function inspectPage(options = {}, {platform, shares: shareRules = []} = {}) {
  const enabled = new Set(options.templates?.length ? options.templates : ['cards', 'rows', 'links', 'hidden', 'lazy', 'clean'])
  const related = options.mode === 'related'
  const auto = options.autoRules === true && !options.recent
  const online = enabled.has('online')
  const custom = related ? {} : options.selectors || {}
  const detail = related || options.mode === 'detail'
  const clean = value => String(value || '').replace(/\s+/g, ' ').trim().slice(0, 512)
  const text = el => clean(el?.textContent)
  const unique = values => [...new Set(values.filter(Boolean))]
  const keywords = values => (Array.isArray(values) ? values : []).map(v => clean(v).toLowerCase()).filter(Boolean)
  const include = keywords(options.include), exclude = keywords(options.exclude)
  const empty = blocked => ({ items: [], next: '', blocked })
  if (/^(just a moment|attention required|verify you are human|请稍候…|請稍候…|安全验证|人机验证|访问验证|请完成安全验证|access denied|403 forbidden)/i.test(document.title.trim()) ||
      document.querySelector('#challenge-running,#challenge-stage,form#challenge-form')) {
    return empty('需要在内置浏览器中完成站点验证')
  }
  if (/^(?:access denied|denied|forbidden|访问被拒绝|禁止访问)[.!。 ]*$/i.test(document.body?.innerText?.trim() || ''))
    return empty('网站限制访问，请在内置浏览器中检查')
  if (!detail && !options.recent && options.keyword) {
    // Some engines return a short HTTP 200 notice then redirect to the
    // homepage. Treat that separately from an empty search or access gate.
    const notice = (document.body?.innerText || '').trim()
    if (!custom.card && !custom.link && !document.querySelector('input:not([type=hidden]),textarea,video,.video-card,.video-item,[role=search],[data-player],.age-gate,dialog,[role=dialog]') &&
      [...document.querySelectorAll('h1,h2,h3')].some(h=>h.getClientRects().length &&
        /(?:最新地址|最新網址|最新网址|永久地址|永久网址|永久網址|域名发布|域名發布)/.test(h.innerText)) &&
      /(?:线路|線路|域名|备用地址|備用地址|地址发布|地址發布)/.test(document.body.innerText) &&
      ![...document.links].some(a=>a.origin===location.origin && a.pathname!==location.pathname && a.getClientRects().length)) return {...empty(''),entryNotice:true}
    if (notice.length < 600 && !document.querySelector('article,video,main [data-player],form input[type=password]')) {
      const msg = notice.replace(/\s+/g,'')
      if (/(?:请|請|需要|必须|必須)(?:先)?登[录錄入].{0,12}(?:搜索|搜尋|檢索|检索)|登[录錄入][后後].{0,6}(?:搜索|搜尋|檢索|检索)|(?:signin|login)to(?:use)?search/i.test(msg))
        return empty('请先登录后使用站内搜索')
      if (/(?:搜索|搜尋|检索|檢索)(?:功能|服务|服務)?(?:已|暂时|暫時|暂|暫|被|已被)?(?:关闭|關閉|停用|禁用)|(?:关闭|關閉|停用|禁用)(?:了)?(?:站内|站內)?(?:搜索|搜尋)功能|search(?:is)?(?:currently|temporarily)?disabled/i.test(msg) &&
          !/登录|登錄|登入|注册|註冊|会员|會員|验证|驗證|权限|權限|captcha|(?:log|sign)in/i.test(msg))
        return {items:[], next:'', searchClosed:true}
    }
    // A successful HTTP response can carry only a retry notice. Inline
    // errors beside real results and login prompts must never trigger this.
    if (notice.length > 0 && notice.length <= 160 &&
        !/验证|驗證|登录|登入|登錄|注册|會員|权限|限制|captcha|access denied|sign in|log in|没有找到|无结果|暂无|no results/i.test(notice) &&
        !document.querySelector('a[href],form,input,video,article,[data-player],[role=dialog],dialog') &&
        /失败|失敗|异常|異常|错误|錯誤|failed|error/i.test(notice) &&
        /重试|重試|重新加载|重新載入|稍后再试|稍後再試|retry|try again/i.test(notice) &&
        ([...document.querySelectorAll('.error,[role=alert],[data-error],[class*="-error"]')].some(el=>
          el.getClientRects().length && el.innerText?.trim() === notice) ||
         // A short, standalone failure document need not have an error class.
         // Do not treat an empty search or a partial result rail as a failure.
         !document.querySelector('button,iframe,[role=button],.captcha,.age-gate,[data-consent],[data-sitekey],[data-paywall]') &&
         /^(?:(?:页面|数据|列表|搜索结果|网络|内容)?(?:加载|请求|获取)?失败|网络异常|网络错误)[，,。！!\s]*(?:请)?(?:稍后)?(?:重试|再试|重新加载)[。.!！\s]*$/u.test(notice)))
      return {...empty(''),transientError:true}
    if (globalThis.__lgSearchUnchanged?.(options.keyword))
      return {items: [], next:'', unchanged:true}
  }
  for (const [key, selector] of Object.entries(custom)) {
    if (selector) try { document.querySelector(selector) } catch { return empty('无效的 CSS 选择器 · ' + key) }
  }
  const first = (root, selector) => selector && (root.matches?.(selector) ? root : root.querySelector(selector))
  const all = (root, selector) => [...root.querySelectorAll(selector)]
  const unwanted = '.ad,.ads,.advert,.advertisement,.sponsored,[data-ad],[data-sponsored],[data-ad-slot],[data-ad-client],[rel~=sponsored],.banner-ad,.ad-banner'
  const otherContent = 'nav,footer,aside,.sidebar,.side-bar,.related,.related-grid,[class*="-related-grid"],.recommendations,.recommend,.similar,.avatar,.comments,.comment,#commetcontent,#comments,.logo,.navbar'
  const omit = el => enabled.has('clean') && el.closest(unwanted)
  const pageControls = '.pagination,.pager,.paging,.page-nav,.paginator,#pageNum,[class$="-pagination"],[class*="-pagination "],:is(nav,[role=navigation]):is([aria-label*="page" i],[aria-label*="pagination" i],[aria-label*="分页"],[aria-label*="分頁"])'
  const activePage = '[aria-current=page],[aria-current=true],.current,.active,.selected,.is-active,[class$="-item-active"]'
  const pager = pageControls + ',[role=navigation]'
  const imagePath = /\.(?:jpe?g|png|gif|webp|avif|bmp)(?:$|[?#])/i
  const mediaPath = /\.(?:mp4|m4v|mkv|webm|m3u8)$/i
  const datedStory = /\/(20\d{2}(?:0[1-9]|1[0-2]))\/[a-z]\1(?:0[1-9]|[12]\d|3[01])_\d{4,15}\.s?html?$/i
  const datedPost = /\/content\/post[-_]\d{4,16}\.s?html?$/i
  function url(value, site = false) {
    if (!value || /^(?:#(?![!/])|javascript:|data:)/i.test(value.trim())) return ''
    try {
      const u = new URL(value, document.baseURI)
      if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.href.length > 8192) return ''
      // An HTTPS index can still publish absolute HTTP links to its own
      // works. Upgrade only plain item paths back to this exact origin.
      if (site && auto && options.mode==='list' &&
          location.protocol==='https:' && u.protocol==='http:' && !location.port && !u.port &&
          location.hostname===u.hostname && !u.search && !u.hash && !Object.values(custom).some(Boolean) &&
          (/\/(?:video|watch|movie|film|voddetail|play)s?\/[\w/-]+(?:\.s?html?)?$/i.test(u.pathname) ||
           /\/\d{4,18}\.s?html?$/i.test(u.pathname) ||
           datedStory.test(u.pathname) || datedPost.test(u.pathname))) u.protocol='https:'
      if (site && (u.origin !== location.origin || imagePath.test(u.pathname) ||
          /\.(?:torrent|exe|zip|rar|7z|pdf|mp4|m4v|mkv|webm|m3u8|ts|mpd|m4s)$/i.test(u.pathname))) return ''
      if (!/^#[!/]/.test(u.hash)) u.hash = ''
      return u.href
    } catch { return '' }
  }
  const current = url(location.href)
  const playPath = /(?:^|[/_.-])(?:play|player|vodplay|vplay|watch|embed)(?:[/_.-]|\d|$)/i
  const playText = /(?:在线|線上|立即|马上|馬上|开始|開始|继续|繼續)(?:观看|觀看|播放|看正片)|从头看|從頭看|播放正片|播放地址|^播放$|^正片$|^第[\d零一二三四五六七八九十百]+[集话話]$|\b(?:play|watch)(?:\s+now)?\b/i
  const unrelated = otherContent + ',.recommend-list,.recommended,.recommendation,.guess-like,.related-videos,.up-next,.trailer,.preview,.ad-player,[data-recommendation],[data-advertisement],' + unwanted
  const searchRoute = /(?:^|\/)(?:search|find|query|results?|vodsearch)(?:[./_-]|$)/i
  const mediaRoute = /(?:^|[/_.-])(?:videos?|movies?|films?|vodplay|voddetail|watch|play)(?:[/_.-]|\d|$)/i
  const workRoute = u => mediaRoute.test(u.pathname) || /(?:^|[/_.-])(?:comic|manga|novel|chapter)s?(?:[/_.-]|\d|$)/i.test(u.pathname)
  const identifier = u => [...u.searchParams].find(([name,value]) =>
    /^(?:v|(?:(?:a|h|p|v|media|movie|film|video|work|view|content|item|book|post|chapter)[_-]?)?(?:id|key))$/i.test(name) && /^[\w-]{1,128}$/.test(value))?.[1]
  function browseRoute(u) {
    // "page" can be a route prefix. A nested, explicitly numbered video
    // record has a stable work id; a list or a page number still does not.
    if (!u.search && !u.hash &&
        /^\/page\/(?:[a-z][\w-]{0,48}\/){0,2}(?:info|detail|item)[-_]?\d{2,15}[_-](?:video|movie|film)s?(?:\.s?html?)?$/i.test(u.pathname) &&
        !/\/(?:redirect|login|search|page|list|catalog|category|user|tags?)\//i.test(u.pathname.slice(5))) return false
    if (searchRoute.test(u.pathname) || /\/(?:categories|category|channels?|tags?|genres?|vodtype|arttype|catalog|browse|page|list)(?:[./_-]|$)/i.test(u.pathname) ||
        /[?&](?:search|keyword|query|category|tag|genre|page)=/i.test(u.search)) return true
    if (identifier(u)) return false
    return !u.hash && (!u.search && u.pathname==='/' ||
      /^\/(?:videos?|movies?|films?|comics?|novels?|manga|watch|play|index)(?:\.(?:html?|php))?\/?$/i.test(u.pathname))
  }
  const redirect = u => /\/(?:go|redirect|login|logout|register|join|sign[-_]?up|subscribe|subscription|membership|checkout|billing|purchase|payment|upgrade|author|genres?|actors?|tags?|category|comments?|search|user|ad)(?:[./_-]|$)/i.test(u.pathname) ||
    /(?:^|[?&])(?:url|target|redirect|goto|next|return)=/i.test(u.search)
  const filmId = u => u.searchParams.get('aid') || u.searchParams.get('id') || u.searchParams.get('vid') ||
    u.pathname.match(/\/(?:vod(?:detail|play)|detail|movie|film|drama|video|watch|play|gallery|resources?|downloads?)[-_/](\d+)(?=[/_.-]|$)/i)?.[1] ||
    u.pathname.match(/(?:^|[/_-])(\d{3,})(?=[/_.-]|$)/g)?.at(-1)?.match(/\d+/)?.[0]
  const filmName = s => clean(s).normalize('NFKC').toLowerCase()
    .replace(/(?:在线观看|在线播放|立即播放|高清播放|第[\d零一二三四五六七八九十百]+[集话話]|[48]k|(?:480|720|1080|2160)p)/gi, '')
    .replace(/[^\p{L}\p{N}]/gu, '')
  function compatible(from, target, title, caption) {
    const a = filmId(from), b = filmId(target)
    if (a && b && a !== b) return false
    if (from.origin === target.origin && from.pathname === target.pathname &&
        identifier(from) && identifier(target) && identifier(from) !== identifier(target)) return false
    const named = caption.match(/《([^》]+)》/)?.[1]
    if (named && title && filmName(named) !== filmName(title.match(/《([^》]+)》/)?.[1] || title)) return false
    return true
  }
  function nextPage() {
    const pageNumber = value => Number(value.match(/[?&](?:page|pageno|p|pg)=(\d+)/i)?.[1] ||
      value.match(/\/(?:page[/-]?)?(\d+)\/?(?:[?#]|$)/i)?.[1]) || 0
    const marker = all(document,pager).map(el => text(el.querySelector(activePage))).find(v => /^\d+$/.test(v))
    const number = Number(marker) || (/[?&](?:page|pageno|p|pg)=|\/page[/-]?\d/i.test(current) ? pageNumber(current) : 0) || 1
    let numeric = ''
    for (const el of all(document, custom.next || 'a[href],link[rel~=next],:is('+pager+') :is([data-url],[data-href])')) {
      const a = el.matches('[href]') ? el : el.querySelector('a[href]') || el
      if (a.closest('.disabled,[disabled],[aria-disabled=true]') || omit(a)) continue
      const href = [a.getAttribute('href'),a.dataset.href,a.dataset.url].map(v=>url(v,true)).find(v=>v && v!==current)
      if (!href || href === current) continue
      const labels = [text(a), a.title, a.getAttribute('aria-label')].map(clean)
      const next = custom.next || a.relList?.contains('next') || a.matches('.next,.next-page,#next,.next > a') ||
        labels.some(s => /^(?:下一?页|下一?頁|次へ?|next(?: page)?|older|weiter|nächste(?: seite)?|suivant(?:e)?|siguiente|próxima|volgende|avanti|다음)\s*[»›→>]*$/i.test(s))
      if (pageNumber(href) && pageNumber(href) <= number) continue
      if (next) return href
      if (a.closest(pager) && (Number(text(a)) === number + 1 || /^[›»→>]$/.test(text(a)))) numeric ||= href
    }
    return numeric
  }
  // Page counts are display metadata only. Never turn a last-page link
  // into a navigation target, or infer the total from a sliding page window.
  function pageStats() {
    const number = value => /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 0
    const visible = el => el?.getClientRects().length && !el.closest('[hidden],[inert],[aria-hidden=true]') &&
      (!el.checkVisibility || el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))
    const totals = new Set(), pages = new Set()
    for (const root of all(document,pager)) {
      if (!visible(root) || root.closest(unwanted+',aside,.comments,.related,.recommendations,.sidebar')) continue
      const marker = root.querySelector(activePage)
      if (!root.matches(pageControls) && !root.querySelector('[aria-current=page]')) continue
      let n = visible(marker) ? number(text(marker)) : 0
      const words = []
      const walker = document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
      for (let node, i=0; i<200 && (node=walker.nextNode()); i++) {
        const token = clean(node.nodeValue)
        if (token && visible(node.parentElement)) words.push(token)
      }
      const label = words.join(' ')
      const counter = label.match(/(?:^|\s|第)\s*([1-9]\d{0,5})\s*[\/／]\s*([1-9]\d{0,5})\s*[页頁]/) ||
        label.match(/\bpage\s+([1-9]\d{0,5})\s+of\s+([1-9]\d{0,5})\b/i)
      if (counter) {
        const current = number(counter[1])
        if (n && current !== n) return {}
        n = current
        totals.add(number(counter[2]))
      }
      const total = label.match(/共\s*([1-9]\d{0,5})\s*[页頁]/)
      if (total) totals.add(number(total[1]))
      for (const count of [root.dataset.totalPages,root.dataset.pageCount]) if (number(count)) totals.add(number(count))
      for (const el of all(root,'a,button,[role=button],[rel~=last]')) {
        if (!visible(el)) continue
        const labels = [text(el),el.title,el.getAttribute('aria-label')].map(clean)
        if (el.matches('[rel~=last]') || labels.some(v=>/^(?:末[页頁]|尾[页頁]|最后一页|最後一頁|last(?: page)?)$/i.test(v))) {
          const href = url(el.getAttribute('href'),true)
          const last = number(text(el)) || number(el.dataset.page) ||
            number(href.match(/(?:[?&](?:page|pageno|pg|p)=|\/page[/-]?)(\d+)(?=[/#?&]|$)/i)?.[1])
          if (last) totals.add(last)
        }
        if (n && el.closest('[disabled],.disabled,[aria-disabled=true]') &&
            labels.some(v=>/^(?:下一?[页頁]|next(?: page)?|次へ)$/i.test(v))) totals.add(n)
      }
      if (!n) continue
      pages.add(n)
      // A single terminal number after an ellipsis is an explicit jump to
      // the end. A trailing ellipsis or another run of numbers is ambiguous.
      const seq = words.filter(v=>number(v) || /^(?:\.{3}|…+)$/.test(v))
      const last = number(seq.at(-1)), before = number(seq.at(-3))
      if (before >= n && !number(seq.at(-2)) && last > before+1 && seq.includes(String(n))) totals.add(last)
    }
    const [totalPages] = totals, [currentPage] = pages
    if (totals.size !== 1 || pages.size > 1 || currentPage > totalPages) return {}
    return {totalPages,...(currentPage && {currentPage})}
  }
  function sizeInBytes(value) {
    const m = value.replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*([KMGT])(?:i?B\b|(?=\s|$))/i)
    return m ? Math.round(Number(m[1]) * 1024 ** ('KMGT'.indexOf(m[2].toUpperCase()) + 1)) : 0
  }
  // Only accept actual share URLs, never the provider's home or an arbitrary redirect page.
  const providers = shareRules.map(({host,path,name}) => [new RegExp(host), new RegExp(path), name])
  function parseShare(value) {
    if (value.length > 4096) return
    let u
    try { u = new URL(value.startsWith('//') ? 'https:' + value : value) } catch { return }
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port) return
    const provider = providers.find(([host, path]) => host.test(u.hostname) && path.test(u.pathname + u.search + u.hash))?.[2]
    if (!provider) return
    let code = ''
    for (const [key, val] of u.searchParams) {
      if (/^(?:pwd|passcode|password|psw|accessCode)$/i.test(key) && /^[a-z0-9]{3,12}$/i.test(val)) code = val
    }
    return { url: u.href, provider, code }
  }
  function resources(root) {
    const found = new Map(), trackers = new Map()
    const shares = new Map()
    const videos = new Map()
    const deep = enabled.has('deep'), hidden = enabled.has('hidden'), links = enabled.has('links')
    if (!deep && !hidden && !links && !custom.magnet) return { magnets: [], shares: [] }
    // The password may live outside its anchor, even in a sibling span. Scan in DOM order
    // and stop at the next resource so a missing password can never borrow its neighbour's.
    let pending = null, nearby = ''
    function suffix(value) {
      if (!pending || pending.code || !value) return
      nearby += value.slice(0, 120 - nearby.length)
      const match = nearby.match(/(?:提取(?:密)?[码碼]|[访訪][问問][码碼]|分享[码碼]|取件[码碼]|(?<!解压)(?<!解壓)密[码碼]|pass(?:code|word)|pwd)\s*[:：=]?\s*([a-z0-9]{3,12})(?![a-z0-9])/i)
      if (match) pending.code = match[1]
      if (nearby.length >= 120 || match) pending = null
    }
    function readShares(value, el, isText) {
      const decoded = value.replace(/https?%3a%2f%2f[^\s"'<>]+/gi, part => {
        try { return decodeURIComponent(part) } catch { return part }
      })
      let end = 0
      for (const m of decoded.matchAll(/(?:https?:)?\/\/[a-z0-9.-]+\/[a-z0-9._~+%/:@!$&*=?#-]+/gi)) {
        if (isText) suffix(decoded.slice(end, m.index))
        end = m.index + m[0].length
        const share = parseShare(m[0].replace(/[.]+$/, ''))
        pending = null
        if (!share || shares.size >= 80) continue
        const attr = el.dataset.pwd || el.dataset.password || el.dataset.passcode || el.dataset.code
        if (!share.code && /^[a-z0-9]{3,12}$/i.test(attr || '')) share.code = attr
        const row = shares.get(share.url) || share
        row.code ||= share.code
        shares.set(row.url, row)
        pending = row
        nearby = ''
      }
      if (isText || end) suffix(decoded.slice(end))
    }
    function read(raw, el, isText = false) {
      if (!raw) return
      if (!/magnet|btih|\/\/|%2f%2f|\\\/\\\/|\\u00|\\x/i.test(raw)) {
        if (isText) suffix(raw)
        return
      }
      const decoded = raw.replace(/\\(?:u00|x)([0-9a-f]{2})/ig, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
        .replace(/\\([0-9a-f]{2})\s/ig, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
        .replace(/&amp;|&#38;|&#x26;/ig, '&').replace(/\\\//g, '/')
        .replace(/thunder:\/\/([a-z0-9+/_=%-]{12,16384})/ig, (original, payload) => {
          try {
            const bytes = Uint8Array.from(atob(decodeURIComponent(payload).replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0))
            let data
            try { data = new TextDecoder('utf-8',{fatal:true}).decode(bytes) }
            catch { data = new TextDecoder('gb18030',{fatal:true}).decode(bytes) }
            if (!/^AA[^\x00-\x1f"<>\\]+ZZ$/.test(data)) return original
            const target = data.slice(2,-2).trim()
            if (/^magnet(?::|%3a)(?:\?|%3f)/i.test(target)) return target
            if (!/^https?:\/\//i.test(target)) return original
            const href = url(target)
            if (!href) return original
            const path = new URL(href).pathname
            if (mediaPath.test(path) && videos.size < 80) {
              const name = clean(el.title || text(el) || '迅雷视频直链')
              const label = (name + ' ' + href).toLowerCase()
              if (!exclude.some(x=>label.includes(x)) && (!include.length || include.some(x=>label.includes(x))))
                videos.set(href,{url:href,name,type:/\.m3u8$/i.test(path)?'hls':'video'})
            }
            return href
          } catch { return original }
        })
        .replace(/magnet(?:%3a|:)%3f[^\s"'<>]+/ig, value => { try { return decodeURIComponent(value) } catch { return value } })
        .replace(/(?<![=\w])urn:btih:([a-f0-9]{40}|[a-z2-7]{32})\b/ig, 'magnet:?xt=urn:btih:$1')
      if (links || hidden) readShares(decoded, el, isText)
      if (!/magnet:\?/i.test(decoded)) return
      // Bracketed site labels and parentheses in a file name must not split a full href.
      const whole = /^magnet:\?/i.test(decoded) && raw === el.getAttribute('href')
      // Some copy buttons store plain names containing spaces, ']' and ')'.
      // Preserve them only inside dn, up to a known next parameter. Never
      // consume trailing prose, a second magnet, or a script delimiter.
      const scanText = whole ? decoded : decoded.replace(/([?&]dn=)([^&"'<>\x60\\\r\n]{1,4096})(?=&(?:tr|xl|xt|ws|xs|as|x\.pe)=)/ig,
        (all,key,name) => /magnet:\?/i.test(name) ? all : key + name.replace(/[\t )\]}]/g, ch => '%'+ch.charCodeAt(0).toString(16).toUpperCase().padStart(2,'0')))
      for (const match of whole ? [[decoded]] : scanText.matchAll(/magnet:\?[^\s"'<>\x60\\)\]}]+/ig)) {
        const uri = match[0].replace(/[.,;，。；]+$/, '').replace(/([?&])xt=urn(?:%3a|:)btih(?:%3a|:)/ig, '$1xt=urn:btih:')
        if (uri.length > 8192) continue
        const params = new URLSearchParams(uri.slice(8))
        const hash = [...params].find(([key, v]) => key.toLowerCase() === 'xt' &&
          /^urn:btih:(?:[a-f0-9]{40}|[a-z2-7]{32})$/i.test(v))?.[1].slice(9).toLowerCase()
        if (!hash || (found.size >= 250 && !found.has(hash))) continue
        let row = el.closest('tr,li,.magnet-item,.magnet-row,.download-item,.file-row,.item,.resource,[data-size]') ||
          (el.parentElement && !el.parentElement.matches('body,html,head') ? el.parentElement : el)
        // Multiple files can sit side by side in a single div. Never apply one file's size/labels to its siblings.
        if (row !== el && row.querySelectorAll('a[href^="magnet:" i]').length > 1) row = el
        const plain = el.matches('script,style') ? '' : text(row).replace(/magnet:\?\S+/gi, '')
        const name = clean(params.get('dn') || el.getAttribute('download') || el.title ||
          text(row.querySelector('.name,.filename,.magnet-name,a:not([href^=magnet i])')) ||
          (!el.matches('script,style') && !/^magnet:/i.test(text(el)) && text(el)))
        const label = (name + ' ' + plain).toLowerCase()
        const haystack = label + ' ' + uri.toLowerCase()
        if (exclude.some(x => haystack.includes(x)) || (include.length && !include.some(x => haystack.includes(x)))) continue
        if (enabled.has('clean') && /(?:(?<!免)[广廣]告|样片|樣片|预告片|預告片|(?:^|[^a-z])(?:sample|trailer|preview)(?:$|[^a-z])|\.(?:exe|scr|bat|cmd|msi|com|vbs|lnk)(?:$|\s))/i.test(label)) continue
        if (enabled.has('hd') && !/(?:720|1080|1440|2160|4320)[pi]|(?:^|[^a-z])(?:full.?hd|uhd|hd|[248]k)(?:[^a-z]|$)|高清|蓝光|藍光/i.test(label)) continue
        if (enabled.has('sub') && !/字幕|中文|简中|繁中|簡中|中字|(?:^|[^a-z])(?:chs|cht|sub(?:bed|s)?)(?:[^a-z]|$)/i.test(label)) continue
        const xl = Number(params.get('xl') || row.dataset.size)
        const size = Number.isSafeInteger(xl) && xl > 0 ? xl :
          sizeInBytes(row.dataset.size || text(row.querySelector('.size,[data-size]')) || plain) || sizeInBytes(name)
        const old = found.get(hash)
        for (const tr of params.getAll('tr')) {
          if (!tr) continue
          if (!trackers.has(hash)) trackers.set(hash,new Set())
          if (trackers.get(hash).size < 20) trackers.get(hash).add(tr)
        }
        found.set(hash, { uri: old && old.uri.length >= uri.length ? old.uri : uri,
          name: old?.name || name || '磁力链接', size: old?.size || size })
      }
    }
    function scan(node) {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
        acceptNode(el) {
          if (el.nodeType !== Node.ELEMENT_NODE) return NodeFilter.FILTER_ACCEPT
          if ((!deep && el.matches('script,style,template,noscript')) ||
              (enabled.has('clean') && el.matches(unwanted + ',' + otherContent))) return NodeFilter.FILTER_REJECT
          return NodeFilter.FILTER_ACCEPT
        }
      })
      for (let el = node; el; el = walker.nextNode()) {
        if (el.nodeType === Node.TEXT_NODE) {
          const parent = el.parentElement
          if (parent && (parent.matches('script,style,noscript') ? deep : links || custom.magnet)) read(el.data, parent, true)
        } else if (el.nodeType === Node.ELEMENT_NODE) {
          if (el.matches('a[href]')) {
            pending = null
            // A configured download area can publish a regular media link
            // alongside its magnet links. Keep it scoped to that exact area.
            if (detail && !resolvePlayer && links && custom.magnet && videos.size < 80 &&
                !el.closest(unrelated + ',' + protectedMedia + ',[hidden],[inert],[aria-hidden=true]') &&
                el.checkVisibility({opacityProperty:true,visibilityProperty:true}) && mediaPath.test(el.pathname)) {
              const source = onlineSources(el, current, options.parent?.title).find(s => s.type !== 'page')
              if (source) {
                const label = (source.name + ' ' + source.url).toLowerCase()
                if (!exclude.some(x=>label.includes(x)) && (!include.length || include.some(x=>label.includes(x))))
                  videos.set(source.url, source)
              }
            }
          }
          if (hidden || custom.magnet) {
            for (const attr of el.attributes) {
              if (/^data-(?:btih|info-?hash|magnet)$/.test(attr.name) && /^(?:[a-f0-9]{40}|[a-z2-7]{32})$/i.test(attr.value))
                read('magnet:?xt=urn:btih:' + attr.value, el)
              else if (attr.name !== 'href' || links || custom.magnet) read(attr.value, el)
            }
            if (el.matches('input,textarea')) read(el.value, el)
          } else if (links) read(el.getAttribute('href'), el)
          if (deep) {
            read(el.getAttribute('style'), el)
            if (el.shadowRoot) scan(el.shadowRoot)
            if (el.matches('template')) scan(el.content)
          }
        }
      }
    }
    const scopes = custom.magnet ? (root.matches?.(custom.magnet) ? [root] : all(root, custom.magnet)) : [root]
    for (const scope of scopes) {
      pending = null
      if (!scope.closest?.(unwanted + ',' + otherContent) || !enabled.has('clean')) scan(scope)
    }
    if (deep && root === document && !custom.magnet) {
      // CSS inserted with insertRule has no corresponding text node. Unreadable cross-origin sheets stay untouched.
      for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) {
        let rules
        try { rules = sheet.cssRules } catch { continue }
        for (const rule of rules) read(rule.cssText, sheet.ownerNode || document.head)
      }
    }
    // Retain the longest original URI and supplement missing trackers for
    // the same BTIH. The player still validates every tracker on playback.
    for (const [hash, pool] of trackers) {
      const best = found.get(hash)
      const existing = new Set(new URLSearchParams(best.uri.slice(8)).getAll('tr'))
      for (const tr of pool) {
        if (existing.size >= 20) break
        if (existing.has(tr)) continue
        const suffix = '&tr=' + encodeURIComponent(tr)
        if (best.uri.length + suffix.length <= 8192) {
          best.uri += suffix
          existing.add(tr)
        }
      }
    }
    const results = [...found.values()]
    const torrents = new Set()
    if (links || deep) for (const a of all(root,'a[href]')) {
      if (a.closest(unrelated)) continue
      const href = url(a.getAttribute('href'))
      if (href && /\.torrent$/i.test(new URL(href).pathname)) torrents.add(href)
      if (torrents.size >= 100) break
    }
    return {
      torrents: [...torrents],
      magnets: enabled.has('largest') ? results.sort((a, b) => b.size - a.size).slice(0, 1) : results,
      shares: [...shares.values()], videos: [...videos.values()]
    }
  }

  function image(el, thumbnails, lazyImages = enabled.has('lazy'), alternates) {
    if (!el || omit(el) || el.closest(otherContent)) return ''
    const a = el.closest('a[href]')
    const img = el.querySelector('img') || el
    const direct = a && imagePath.test(a.getAttribute('href')) ? url(a.getAttribute('href')) : ''
    const label = clean(img.getAttribute('alt') || img.getAttribute('title'))
    const dimension = prop => {
      const attr = img.getAttribute(prop) || img.style?.[prop]
      return /^\d+(?:px)?$/i.test(attr) ? parseInt(attr, 10) : 0
    }
    const w = dimension('width'), h = dimension('height')
    if (!direct && (w && w < 48 || h && h < 48 || w && h && w <= 64 && h <= 64 ||
        /^(?:[百夸阿迅天移]..?)?(?:网盘|網盤|云盘|雲盤|下载|下載)(?:链接|提取码)?$|二维码|二維碼|验证码|微信扫码|^logo$/i.test(label) ||
        img.closest('.icon,.badge,.qr-code,.qrcode,#noticeFixedBox,.share-button,.download-button') ||
        a && parseShare(a.href))) return ''
    const valid = v => {
      if (typeof v !== 'string' || !v) return ''
      const address = url(v)
      if (!address) return ''
      // A lazy image's src can be a 1×1 placeholder. Only inspect the file
      // path only, as the hostname may contain the name of an image placeholder.
      const path = new URL(address).pathname
      if (/(?:^|[/_.-])(?:logo|icon|qrcode|qr-code|avatar|favicon|placeholder|loading|spinner|pixel|blank|spacer|transparent|wechat|yunpan|wangpan|baidu|quark|xunlei)(?:[./_-]|\d|$)/i.test(path) ||
          /\/(?:gr[ae]y|lazyload|no[_-]?(?:image|pic|poster)|1x1)(?:[-_@]\d+x?)?\.(?:gif|png|jpe?g|webp|avif)$/i.test(path)) return ''
      return address
    }
    const source = valid(img.getAttribute('src') || img.getAttribute('content'))
    let best = direct, thumb = ''
    if (lazyImages) {
      const bg = node => node.style?.backgroundImage.match(/url\(["']?(.*?)["']?\)/i)?.[1]
      const variantsSource = img.closest('picture')?.querySelector('source[data-srcset],source[srcset]')
      const srcset = img.dataset.srcset || img.getAttribute('srcset') || variantsSource?.dataset.srcset || variantsSource?.getAttribute('srcset') || ''
      const variants = srcset.split(',').slice(0, 32).map(value => {
        const [path, scale] = value.trim().split(/\s+/)
        const size = parseFloat(scale) || 1
        return { src: /w$/i.test(scale) && size < 48 ? '' : valid(path), size }
      }).filter(v => v.src).sort((a, b) => a.size - b.size)
      const data = img.dataset
      const large = [data.full, data.large, data.original, data.originalSrc, data.actualsrc, data.hires, data.zoomImage, el.dataset.image, ...(auto ? [data.cover,data.poster] : [])].map(valid).find(Boolean)
      const lazy = [data.src, data.lazySrc, data.lazyload, data.echo, data.lazy, data.url, bg(img), bg(el)].map(valid).find(Boolean)
      best ||= large || variants.at(-1)?.src || lazy
      thumb = valid(data.thumb) || variants[0]?.src || lazy || source
      // src can be the only working URL after a lazy CDN link expires.
      // Keep it behind an explicit full-size image, never ahead of it.
      if (source && source !== best && source !== thumb) alternates?.push(source)
    }
    best ||= source
    if (best && thumb && thumb !== best) thumbnails[best] = thumb
    return best
  }
  // Match two published links by the series identifier, never synthesize a URL.
  const trailingId = u => u.pathname.match(/\/(\d+)(?:\.html?)?\/?$/i)?.[1]
  const episodeGroups = '.episode-grid,.episode-list,.episodes,[data-episodes],[data-episode-list]'
  const playLists = '.play-list,.playlist,.episode-list,.module-play-list,.stui-content__playlist,[data-episodes]'
  const publishedEpisodes = new Set()
  const playerBox = '.player,#player,.video-player,.play-box,[class$="player" i],[id$="player" i]'
  const tiles = '.thumbnail,.video-card,.video-item,.movie-card,.movie-item,.post:has(figure),.module-item,.module-search-item,a:has(img):has(video),.grid-item'
  // An actual player can precede a long, unrelated rail of recommendations.
  // Never promote tiny advert frames or the looping hover videos of a grid.
  // On a selected work only, older automatic card profiles can also resolve
  // an explicit player. Do not broaden their search or scrape arbitrary links.
  const resolvePlayer = online || !!(detail && enabled.has('cards') && options.parent?.url && !custom.card)
  const protectedMedia = '[data-drm],[data-paywall],[data-encrypted=true],.paywall,.login-required'
  const actionSelector = 'a[href],button,[role=button],[data-play-url],[data-video-url],[data-player-url],[data-embed-url],[data-href],[data-url],[data-link],[onclick]'
  const explicitPlay = el => el.dataset.playUrl || el.dataset.videoUrl || el.dataset.playerUrl || el.dataset.embedUrl
  const watchAction = el => [text(el),el.title,el.getAttribute('aria-label')].some(v =>
    /^(?:(?:立刻|立即|马上|馬上|在线|線上|开始|開始|继续|繼續|点击|點擊|直接)?(?:播放|观看|觀看)(?:正片|影片|视频|視頻)?|从头看|從頭看|正片|(?:play|watch)(?:now|fromstart)?)$/i.test(clean(v).replace(/[\s▶▷►⏵]/g,'')))
  // A published, same-site GET play form can be read without submitting it.
  // Do not serialize account fields, arbitrary parameters or transient tokens.
  function playForm(button) {
    const form = button.form
    if (!detail || !form || button.type !== 'submit' || form.method !== 'get' ||
        !form.hasAttribute('action') || form.hasAttribute('onsubmit') || form.hasAttribute('onchange') ||
        button.hasAttribute('onclick') || button.hasAttribute('formaction') || button.hasAttribute('formmethod')) return
    const href = url(form.getAttribute('action'), true)
    if (!href) return
    const target = new URL(href)
    if (!playPath.test(target.pathname) || target.search || target.hash || form.elements.length > 10) return
    for (const el of form.elements) {
      if (el.disabled || !el.name) continue
      if ((el !== button && !el.matches('input[type=hidden]')) ||
          !/^(?:id|v|vid|video_?id|episode_?id|episode|ep|part|sid|pid|line|quality)$/i.test(el.name) ||
          !/^[\w-]{1,64}$/.test(el.value) || target.searchParams.has(el.name)) return
      target.searchParams.set(el.name, el.value)
    }
    return target.href
  }
  function actionAddress(el) {
    const explicit = explicitPlay(el)
    if (explicit) return url(explicit)
    const href = url(el.getAttribute('href'))
    if (href || !watchAction(el)) return href
    // Read literal, same-origin navigations only. Never evaluate site code.
    const click = el.getAttribute('onclick') || ''
    const literal = click.match(/^\s*(?:window\.)?location(?:\.href)?\s*=\s*(["'])([^"'\\]+)\1\s*;?\s*$/)?.[2] ||
      click.match(/^\s*(?:window\.)?location\.(?:assign|replace)\(\s*(["'])([^"'\\]+)\1\s*\)\s*;?\s*$/)?.[2] ||
      click.match(/^\s*window\.open\(\s*(["'])([^"'\\]+)\1(?:\s*,\s*(['"])_(?:self|blank)\3)?\s*\)\s*;?\s*$/)?.[2]
    return url(el.dataset.href || el.dataset.url || el.dataset.link || el.dataset.src || literal, true) || playForm(el) ||
      [el.dataset.href,el.dataset.url,el.dataset.src].map(v=>url(v)).find(v=>v && mediaPath.test(new URL(v).pathname))
  }
  const detailAction = resolvePlayer && detail && !custom.card && all(document,actionSelector).find(el =>
    (explicitPlay(el) || watchAction(el)) && !el.closest(unrelated + ',' + tiles + ',' + protectedMedia +
      ',[disabled],[aria-disabled=true],article:has(h2 a),article:has(h3 a)') && el.getClientRects().length)
  function frameAddress(el) {
    const src = el.getAttribute('src')
    const lazy = [el.dataset.src,el.dataset.lazySrc,el.dataset.iframeSrc,el.dataset.embedSrc,el.dataset.original,el.dataset.playerUrl]
    // Ignore loading shells, but never override an already populated frame.
    return [...(/^(?:.*\/)?(?:blank|loading|placeholder)(?:\.html?)?(?:[?#].*)?$/i.test(src||'')?[]:[src]),...lazy]
      .map(v => url(v)).find(v => v && v !== current && !redirect(new URL(v)))
  }
  const publicDetail = resolvePlayer && auto && options.mode==='detail' && options.parent?.url===current &&
    !Object.values(custom).some(Boolean) && !browseRoute(new URL(current)) &&
    !document.querySelector('dialog[open],[aria-modal=true],.age-gate,[data-age-gate],.captcha-container,'+protectedMedia)
  const excludedSection = 'dialog,form,[hidden],[aria-hidden=true],[inert],.teaser,[data-trailer],.audio'
  const hiddenMedia = 'header,'+excludedSection
  const inFrame = el => el.offsetWidth>=400 && el.offsetHeight>=220 &&
    el.offsetWidth/el.offsetHeight>=1.1 && el.offsetWidth/el.offsetHeight<=2.6 &&
    !el.closest(hiddenMedia) && el.checkVisibility({opacityProperty:true,visibilityProperty:true})
  // The visible, single player may publish a URL on its host before
  // inserting <video>. No script, token generation, or data from other tiles.
  let mediaHost
  if (publicDetail) {
    const nodes=all(document,'[data-video-src],[data-videosrc],[data-hls-src],[data-mp4]')
      .filter(el=>el.matches(playerBox+',[data-player]') && inFrame(el) &&
        !el.closest(unrelated+','+tiles+',a[href],'+protectedMedia))
    if (nodes.length===1) mediaHost=nodes[0]
  }
  // A discarded trailer must not make the enclosing article playable
  // again through the generic "primary player present" fallback.
  const excludedFrame = el => publicDetail && enabled.has('clean') &&
    /预告|預告|花絮|样片|試看|试看|\b(?:trailers?|sample|preview|teaser|ads?|sponsored)\b/i.test(
      el.getAttribute('label') || el.title || el.getAttribute('aria-label') || '')
  let keepFrameOnPage = false
  const primary = resolvePlayer && detail && !custom.card && all(document,'video,iframe').find(el => {
    if (el.closest(unrelated+','+tiles+',a[href],'+protectedMedia) ||
        el.offsetWidth < 280 || el.offsetHeight < 155 || el.offsetWidth / el.offsetHeight > 3 ||
        !el.checkVisibility({opacityProperty:true, visibilityProperty:true})) return false
    if (el.matches('video')) return !el.loop || el.controls
    if (excludedFrame(el)) return false
    // Some embeds wrap a second URL in a query parameter. Never follow
    // that parameter or add the wrapper as a stream. The visible, uniquely
    // identified host frame is only evidence to open its own parent page.
    const raw = url(el.getAttribute('src'))
    const own = raw && new URL(raw)
    // Timed recordings in a numbered collection can require the work
    // page's own player context. Opening the embedded URL directly loses
    // the poster controls. Require the exact visible title, not a teaser.
    if(publicDetail&&!options.mixShelf&&own?.protocol==='https:'&&own.origin!==location.origin&&
       el.hasAttribute('allowfullscreen')&&!el.hasAttribute('srcdoc')&&inFrame(el)&&
       !redirect(own)&&/^\/(?:video|player|embed)\/[\w-]{2,160}\/?$/i.test(own.pathname)&&
       mediaRoute.test(location.pathname)&&identifier(new URL(current))&&
       /^(?:\d{1,2}:)?\d{1,3}:[0-5]\d$/.test(options.parent.duration||'')&&
       !document.querySelector('video,audio')&&all(document,'iframe[src][allowfullscreen]').filter(inFrame).length===1){
      const expected=filmName(options.parent.title)
      if(expected.length>=4&&all(document,'h1').some(h=>!h.closest(unrelated+','+hiddenMedia)&&
         h.getClientRects().length&&h.checkVisibility({opacityProperty:true,visibilityProperty:true})&&filmName(text(h))===expected)){
        keepFrameOnPage=true
        return true
      }
    }
    // Some article players use a self-contained frame whose query includes
    // another address. Accept the original document only, never the wrapper
    // or any nested URL. Require one visible, labelled player on this work.
    if (publicDetail && own?.protocol==='https:' && own.origin!==location.origin &&
        playPath.test(own.pathname) && !redirect(new URL(own.pathname,own.origin)) &&
        redirect(own) && !el.hasAttribute('srcdoc') && el.hasAttribute('allowfullscreen') && inFrame(el) &&
        el.closest(playerBox+',article,main,[role=main],[class^="detail-"],.detail') &&
        document.querySelector('h1') && !document.querySelector('video,audio') &&
        all(document,'iframe[src][allowfullscreen]').filter(inFrame).length===1) {
      keepFrameOnPage=true
      return true
    }
    if (publicDetail && own && own.origin===location.origin && own.href!==current && !redirect(new URL(own.pathname,location.origin)) &&
        inFrame(el) && el.closest('main,article,[role=main]')) {
      const wrapper=el.parentElement
      const oembed=/(?:^|\/)oembed(?:\/|\.|$)/i.test(own.pathname) && el.matches('[class*="oembed" i]') &&
        el.closest('.video,[class*="media--video" i],[class*="-media-video" i],[data-video]') &&
        document.querySelectorAll('iframe[class*="oembed" i]').length===1
      const mounted=wrapper?.matches('[class*="player" i][data-autoplay][data-width][data-height]') &&
        document.querySelectorAll('[class*="player" i][data-autoplay] > iframe').length===1
      if (oembed || mounted) { keepFrameOnPage=true; return true }
    }
    const addr = frameAddress(el)
    // A shell may create a blank player frame and populate it after load.
    // Keep the published page as the source rather than guessing its URL.
    if (!addr) return !!el.closest(playerBox) && playPath.test(location.pathname)
    // A player wrapper with an opaque cross-origin frame is evidence of an
    // in-page player only. Do not extract redirect targets as streams.
    if ((el.hasAttribute('allowfullscreen') || /\bfullscreen\b/i.test(el.allow)) &&
        (el.closest(playerBox) || el.offsetWidth >= 400 && el.offsetHeight >= 220 && el.offsetWidth / el.offsetHeight >= 1.1)) return true
    return (new URL(addr).origin === location.origin || playPath.test(new URL(addr).pathname)) &&
      (el.hasAttribute('allowfullscreen') || !!el.closest(playerBox) || playPath.test(new URL(addr).pathname))
  })
  let seriesRoot = null
  function episodeNumber(from, target) {
    const id = trailingId(from)
    if (!id || from.origin !== target.origin || from.pathname === target.pathname || redirect(target)) return
    const match = target.pathname.match(/\/(\d+)(?:\/([1-9]\d*))?(?:\.html?)?\/?$/i)
    if (match?.[1] === id) return match[2] || '1'
  }
  // Walk outwards from the title, stopping before any sibling recommendations.
  // Only promote a small work panel when an identifier or an explicit episode
  // group corroborates a same-work play link.
  function findSeriesPanel(heading, from) {
    if (!heading || !trailingId(from) || heading.closest(unrelated)) return
    const hasEpisodes = !!document.querySelector(episodeGroups)
    let fallback
    for (let node = heading.parentElement; node && node !== document.body; node = node.parentElement) {
      if (node.querySelector('article, .recommendations, .related') ||
          node.querySelectorAll('h1, article, .movie-card, .video-card').length > 1) break
      const key = Object.keys(node.dataset).find(k => /^(?:id|(?:work|movie|film|video|item|series|drama)Id)$/.test(k))
      if (!key && !hasEpisodes) continue
      const primary = all(node,'a[href]').some(a => {
        if (a.closest(unrelated) || !/播放|观看|觀看|watch|play/i.test([text(a),a.title,a.className,a.getAttribute('aria-label')].join(' '))) return false
        const path = url(a.getAttribute('href'),true)
        return path && episodeNumber(from,new URL(path))
      })
      if (primary && key) return {root:node, id:node.dataset[key]}
      if (primary) fallback ||= {root:node, id:trailingId(from)}
    }
    return fallback
  }
  // Read media explicitly published by the site, without executing player
  // scripts, walking frames or trying to derive URLs from encrypted data.
  function onlineSources(root, href, title, schema) {
    const sources = new Map()
    const embeds = new Set()
    const from = new URL(options.parent?.url || href)
    const sourceTitle = options.parent?.title || title
    function add(raw, caption, page = false, embed = false, mountedFrame = false) {
      if (typeof raw !== 'string' || !raw.trim() || sources.size >= 120) return
      const address = url(raw)
      if (!address) return
      const target = new URL(address)
      const path = target.pathname
      const direct = mediaPath.test(path)
      const name = clean(caption).slice(0, 100)
      if (direct && !compatible(from, from, sourceTitle, name)) return
      if (enabled.has('clean') && /预告|預告|花絮|样片|試看|试看|(?:^|[\s/_.-])(?:trailers?|sample|preview|ads?)(?:[\s/_.-]|$)/i.test(name + ' ' + path)) return
      if (!direct && (!page ||
          imagePath.test(path) || /\.(?:zip|rar|7z|exe|apk|pdf|torrent|ts|mpd|m4s|mkv)$/i.test(path) ||
          redirect(target) || parseShare(address) ||
          !embed && (target.origin !== from.origin || browseRoute(target)) ||
          // A mounted player can use a different ID namespace (episode vs.
          // catalogue). This exception does not apply to clickable links.
          !compatible(from, embed && (target.origin !== from.origin || mountedFrame && target.pathname !== from.pathname) ? from : target, sourceTitle, name))) return
      if (embed) embeds.add(address)
      const type = direct ? /\.m3u8$/i.test(path) ? 'hls' : 'video' : 'page'
      const format = direct ? type === 'hls' ? 'HLS' : /\.webm$/i.test(path) ? 'WebM' : path.split('.').pop().toUpperCase() : '播放页'
      // A linked poster and the actual episode button often share a URL.
      const numbered = /第\s*\d+\s*[集话話期回]|\b(?:ep|episode)\.?\s*\d+\b/i
      const existing = sources.get(address)
      if (existing && (!numbered.test(name) || numbered.test(existing.name))) return
      sources.set(address, { url: address, type, name: name || format })
    }
    if (schema) {
      for (const data of [schema, ...[schema.video].flat()].filter(Boolean)) {
        if (data.isAccessibleForFree === false || data.requiresSubscription === true) continue
        if (data['@type'] === 'VideoObject') add(data.url, data.name)
        for (const value of [data.contentUrl].flat()) add(value, data.encodingFormat || data.name)
        for (const value of [data.embedUrl].flat()) add(value, data.name, true, true)
      }
    } else {
      if (root===document && mediaHost && !primary) {
        for (const key of ['videoSrc','videosrc','hlsSrc','mp4']) {
          const target=url(mediaHost.dataset[key])
          if (target && mediaPath.test(new URL(target).pathname) && !redirect(new URL(target))) add(target,mediaHost.title)
        }
      }
      const selector = 'video,video source,source[type^="video/" i],iframe,meta[property^="og:video"],[itemprop=contentUrl],[itemprop=embedUrl],' + actionSelector
      const candidates = root.matches?.(selector) ? [root, ...all(root, selector)] : all(root, selector)
      if (root === seriesRoot)
        candidates.push(...all(document, ':is(' + episodeGroups + ') a[href]').filter(a => !root.contains(a)))
      for (const el of candidates) {
        if (el.closest(unrelated + ',picture,[disabled],[aria-disabled=true],' + protectedMedia)) continue
        if (root === document && (primary || detailAction || delayedPlayer) && el !== primary && !primary?.contains(el) &&
            (el.closest(tiles + ',article:has(h2 a),article:has(h3 a)') || primary && el.matches('video,source,iframe'))) continue
        const label = clean(el.getAttribute('label') || el.dataset.quality || el.title || el.getAttribute('aria-label') || (el.matches(actionSelector) && text(el)))
        if (el.matches('video,source')) {
          if (el.closest('video')?.closest('.video-preview,.thumb-preview') ||
              el.closest('video[loop]') && (!detail || el.closest('a[href]'))) continue
          add(el.getAttribute('src'), label)
          add(el.dataset.src, label)
          add(el.dataset.hlsSrc, label)
          add(el.dataset.videoUrl, label)
          if (el === primary) add(el.currentSrc, label)
        } else if (el.matches('[itemprop=contentUrl],[itemprop=embedUrl],meta[property^="og:video"]')) {
          if (el.matches('meta[property^="og:video"]') && !/^og:video(?::(?:url|secure_url))?$/.test(el.getAttribute('property'))) continue
          const embed = el.matches('[itemprop=embedUrl]')
          add(el.getAttribute('content') || el.getAttribute('href'), label, embed, embed)
        } else if (el.matches('iframe')) {
          if (excludedFrame(el) || (el === primary && keepFrameOnPage)) continue
          const src = frameAddress(el)
          if (src && (el === primary || playPath.test(new URL(src).pathname) || playText.test(label) || el.closest(playerBox))) {
            add(src, label || '嵌入播放器', true, true, el === primary && el.hasAttribute('allowfullscreen'))
          }
        } else {
          const value = actionAddress(el)
          if (!value) continue
          const target = new URL(value)
          // Sibling play routes with opaque slugs are frequently the previous,
          // next and recommended films. A shared path prefix is not a match.
          if (root === document && el.matches('a') && from.origin === target.origin &&
              playPath.test(from.pathname) && playPath.test(target.pathname) && from.pathname !== target.pathname &&
              !el.closest(playLists + ',' + episodeGroups) && !el.hasAttribute('data-play-url') &&
              !/^(?:第\s*\d+\s*[集话話期回]|(?:episode|ep)\.?\s*\d+)$/i.test(label) &&
              !(filmId(from) && filmId(from) === filmId(target))) continue
          if (el.matches('a') && el.closest(playLists) && from.origin===target.origin &&
              !redirect(target) && filmId(from) && filmId(from)===filmId(target) &&
              /^\d{1,4}$/.test(text(el)) && playPath.test(target.pathname)) {
            add(value,'第 '+text(el)+' 集', true)
            continue
          }
          if (el.matches('a') && from.origin === target.origin && playPath.test(target.pathname) &&
              /^第\s*\d+\s*[集话話期回]$/.test(text(el))) {
            add(value,text(el),true)
            continue
          }
          const episodeLabel = /(?:播放|观看|觀看)\s*第?\s*\d+\s*[集话話]|(?:play|watch)\s+(?:episode|ep)\s*\d+/i.test(text(el))
          if (el.matches('a') && (episodeLabel || root === seriesRoot &&
              (el.closest(episodeGroups) || /播放|观看|觀看|watch|play/i.test(label+' '+el.className)))) {
            const episode = episodeNumber(from,target)
            if (episode) {
              add(value, '第 ' + episode + ' 集', true)
              publishedEpisodes.add(value)
            }
            if (episode || !mediaPath.test(target.pathname)) continue
          }
          // A biography mentioning "watch" and the next film's launch
          // button are separate destinations, not mirrors of this work.
          if(root===document&&el.matches('a')&&el.closest('.nextfilm,.next-film,.next-video,.next-movie,.prev-film,.previous-film,[rel~=next],[rel~=prev]')&&
             !el.closest(playLists+','+episodeGroups))continue
          const playable = explicitPlay(el) || watchAction(el) || playPath.test(target.pathname) ||
            (label.length<=64||el.matches('.player,[class*="play-btn" i],[class*="watch-btn" i]'))&&playText.test(label) || el.closest('.play-list,.playlist,.play-btn,.episode-list,.module-play-list,.stui-content__playlist')
          add(value, label, !!playable, !!el.dataset.embedUrl)
        }
        if (sources.size >= 120) break
      }
    }
    if (options.mixShelf) for (const source of sources.values()) {
      if (source.type === 'page' && embeds.has(source.url)) source.embedded = true
    }
    const rank = s => s.type !== 'page' ? 0 : embeds.has(s.url) ? 1 : 2
    const sorted = [...sources.values()].sort((a,b) => rank(a)-rank(b))
    // A "play" shortcut may select a different line than the labelled episode.
    // Prefer the explicit control only for the same work AND episode. Do not
    // alter files, embedded frames, or a page already selected by the user.
    if (!schema && detail && !related && !options.mixShelf && !custom.card && sorted.length > 1 &&
        rank(sorted[0]) === 2 && !playPath.test(from.pathname)) {
      const route = source => {
        const target = new URL(source.url)
        return target.origin === from.origin && !target.search && !target.hash &&
          target.pathname.match(/^(.*\/(?:vodplay|vplay|watch|play)\/)(\d+)-\d+-(\d+)(?:\.html?)?\/?$/i)
      }
      const first = route(sorted[0])
      if (first && filmId(from) === first[2] && +first[3] > 0) {
        const index = sorted.findIndex(s => {
          const label = s.name.match(/^第\s*(\d{1,4})\s*[集话話期回]$/)
          if (!label || +label[1] !== +first[3]) return false
          const other = route(s)
          return other && other[1] === first[1] && other[2] === first[2] && +other[3] === +first[3]
        })
        if (index > 0) sorted.unshift(...sorted.splice(index,1))
      }
    }
    return sorted
  }
  function associated(root, href, title, streams) {
    if (related && !options.parent) return []
    const found = new Set()
    const path = new URL(options.parent?.url || href)
    const currentId = filmId(path)
    // Keep all episode links available on the card. Only inspect the first
    // same-site player, and only if no direct video was supplied.
    if (resolvePlayer && !streams.some(s => s.type !== 'page')) {
      const play = streams[0]
      if (play && play.url !== current && play.url !== href && url(play.url,true) && !publishedEpisodes.has(play.url)) found.add(play.url)
    }
    for (const link of all(root, 'a[href],a[data-href],[data-gallery-url]')) {
      if (found.size >= 6) break
      if (omit(link) || link.closest(unrelated + ',' + pager + ',' + protectedMedia) || root === document && link.closest(tiles)) continue
      const address = url(link.dataset.galleryUrl || link.dataset.href || link.getAttribute('href'), true)
      if (!address || address === current || address === href) continue
      const target = new URL(address)
      if (redirect(target) || browseRoute(target)) continue
      const caption = clean([text(link), link.title, link.getAttribute('aria-label'), link.querySelector('img')?.alt].join(' '))
      if (!compatible(path, target, options.parent?.title || title, caption)) continue
      const targetId = filmId(target)
      const same = currentId && targetId === currentId || title && caption.includes(title) ||
        target.pathname.startsWith(path.pathname.replace(/\/$/, '') + '/') && path.pathname !== '/'
      const media = /剧照|劇照|截图|截圖|图集|圖集|海报大图|影片图片|图片预览|更多图片|場面写真|ギャラリー|\b(?:gallery|screenshots?|stills?|photos?)\b/i
      const read = /^(?:(?:开始|開始|立即|在线|線上|继续|繼續)(?:阅读|閱讀)|阅读全文|閱讀全文|read(?: now| online)?)$/i
      const resource = /资源下载|资源页|下载页|下载地址|磁力(?:链接|下载)|磁鏈|网盘资源|全部资源|影片详情|返回影片|作品详情|\b(?:downloads?|magnets?|resources?)\b/i
      if (!related && (media.test(caption) || link.dataset.galleryUrl || read.test(text(link))) || resource.test(caption) ||
          same && /(?:^|[/_.-])(?:gallery|screenshots?|stills?|photos?|magnets?|resources?|downloads?)(?:[/_.-]|$)/i.test(target.pathname))
        found.add(address)
    }
    return [...found]
  }
  function codeFrom(value) {
    const fc2 = value.match(/FC2[-_\s]*PPV[-_\s]*(\d{5,8})/i)
    if (fc2) return 'FC2-PPV-' + fc2[1]
    const code = value.match(/(?:^|[^a-zA-Z0-9])([a-zA-Z]{2,10}(?:-[a-zA-Z]{1,5})?)[-_]?(\d{2,7})(?![a-zA-Z0-9])/)
    return code && !/^(?:avc|hdtv|xvid|part|dvd|mp|hd|bluray|movie|video|film|page|post|thread|search|detail|item|view|file)$/i.test(code[1])
      ? code[1].toUpperCase() + '-' + code[2] : ''
  }
  function filmMetadata(meta,root) {
    const node = root.querySelector('#Zoom,.movie-txt')
    if (!node) return
    const value = (node.innerText || node.textContent).slice(0,16000)
    // Two common layouts use either ◎-delimited blocks or one field per line.
    const parts = value.includes('◎') ? value.split('◎') : value.split(/\r?\n/)
    for (const part of parts) {
      const field = part.trim().match(/^((?:主\s*演|演\s*员|类\s*别|类\s*型|制片国家\s*\/\s*地区|产\s*地|地\s*区|上映日期|首播|片\s*长|单集片长))[\s:：]+([\s\S]+)/)
      if (!field) continue
      const key = field[1].replace(/\s/g,''), data = field[2].trim().slice(0,2000)
      const split = () => data.split(/\r?\n|[,，、/|]|\s{2,}/).map(clean).filter(Boolean)
      if (/^(主演|演员)$/.test(key)) meta.actors.push(...split())
      else if (/^(类别|类型)$/.test(key)) meta.tags.push(...split())
      else if (/地区|产地/.test(key)) meta.region = clean(data)
      else if (/上映|首播/.test(key)) meta.date = clean(data)
      else meta.duration = clean(data)
    }
  }
  function dateValue(value) {
    const m = clean(value).match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/)
    if (!m) return ''
    const result = m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0')
    return Number.isFinite(Date.parse(result)) ? result : ''
  }
  function authorName(raw) {
    const name = clean(raw).replace(/^(?:作者|发布者|UP\s*主|创作者|author|uploader)\s*[:：]\s*|^@\s*/i, '')
      .replace(/\s*[·•]\s*(?:\d{4}[-/.年]\d|今天|昨天|\d+\s*(?:分钟|小时|天)前).*$/, '').trim()
    if (platform && [platform.name, platform.id].some(label => label?.toLowerCase() === name.toLowerCase())) return ''
    return name.length <= 100 && /[\p{L}\p{N}]/u.test(name) &&
      !/(?:https?:\/\/|[<>]|^(?:作者|UP\s*主|未知|匿名|关注|已关注|unknown)$)/i.test(name) ? name : ''
  }
  function authorInfo(root, isDetail) {
    const site = platform?.hosts.includes(location.hostname) ? platform : null
    const selectors = [
      ...(site?.authorSelectors || []),
      '.author .name,.author-name,.uploader-name,.author-nickname',
      '[itemprop="author"] [itemprop="name"],[itemprop="creator"] [itemprop="name"],[rel~="author"],[data-author]',
      ...(isDetail ? ['meta[name="author" i],meta[property="article:author" i],.video-author,.post-author']
        : ['.author,.uploader,a[href*="/user/profile/"],a[href*="/user/"]'])
    ]
    const ignored = 'script,style,button,svg,.date,.time,.count,.like-wrapper,.stats,[hidden]' +
      (site?.authorSkip ? ',' + site.authorSkip : '')
    for (const selector of selectors) {
      for (const el of all(root, selector)) {
        if (el.closest(unrelated + ',header,[hidden],[aria-hidden=true],.user-menu')) continue
        const link = el.closest('a[href]') || el.querySelector('a[href]')
        let authorId
        if (site?.authorOrigin && link) {
          const href = url(link.getAttribute('href'))
          if (!href) continue
          const address = new URL(href)
          if (address.port || address.hostname !== new URL(site.authorOrigin).hostname) continue
          authorId = address.pathname.match(/^\/([1-9]\d{0,19})(?:\/|$)/)?.[1]
          if (!authorId) continue
        }
        const clone = el.cloneNode(true)
        for (const skip of all(clone, ignored)) skip.remove()
        const author = authorName(el.dataset.author || el.getAttribute('content') || text(clone) || el.title)
        if (author) return { author, ...(authorId && {authorId,authorUrl:site.authorOrigin + '/' + authorId}) }
      }
    }
    return {}
  }
  const channelBadge = '.channelName,.channel-name,.category-name,.genre-name,[data-genre],[itemprop=genre]'
  function metadata(root, isDetail) {
    const meta = { ...authorInfo(root, isDetail), actors: [], series: '', tags: [], region: '', date: '', duration: '' }
    const names = selector => all(root, selector).map(el => clean(el.getAttribute('content') || text(el)))
    meta.actors = names('[itemprop=actor] [itemprop=name],.actors a,.actor a,a[href*="/star/"],a[href*="/actor/"],a.actor')
    meta.tags = names('[itemprop=genre],.genre a,.tags a,.detail-tags a,.detail-tags span,.tag,a[rel=tag],a[href*="/genre/"]')
    // Only label the work itself. A global VIP shortcut or a membership
    // promotion elsewhere on a page says nothing about a film's availability.
    if (!isDetail && root !== document && !root.matches('body,html')) {
      // Confine channel badges to this work. They can sit over a poster,
      // apart from the title, and must not leak in from the page navigation.
      if (auto && online && enabled.has('catalog') && !Object.values(custom).some(Boolean) &&
          root.querySelector('img,video') && !root.closest(unrelated+',header,nav,footer,form,dialog') &&
          all(root,'a[href]').length<=3) {
        // Some editorial cards put the topic and publication date in
        // a short kicker. Only take a visible label from that same work.
        for(const badge of all(root,'.kicker,[class^="kicker-"],[class~="eyebrow"]')){
          const a=badge.closest('a[href]')
          if(!a||!a.closest('article')||!a.querySelector('h2,h3,h4')||!a.querySelector('img')||
             badge.closest(unrelated+',header,nav,button,form,[hidden],[aria-hidden=true],[inert],'+protectedMedia)||
             !badge.getClientRects().length||!badge.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue
          const addr=url(a.getAttribute('href'),true)
          if(!addr||!mediaRoute.test(new URL(addr).pathname))continue
          const label=badge.childElementCount===2&&badge.lastElementChild.matches('time')?badge.firstElementChild:badge
          if(label!==badge&&(!label.getClientRects().length||!label.checkVisibility({opacityProperty:true,visibilityProperty:true})))continue
          const raw=label===badge&&badge.childElementCount&&/\d{4}/.test(text(badge.lastElementChild))?
            clean([...badge.childNodes].filter(c=>c.nodeType===3).map(c=>c.textContent).join(' ')):text(label)
          const parts=raw.split(/\s*(?:[|·•—]|\s-\s)\s*/).filter(Boolean)
          if(parts.length>3)continue
          for(const s of parts)if(/^[\p{L}][\p{L}\s&-]{1,29}$/u.test(s)&&!/^by\s/i.test(s))meta.tags.push(s)
        }
        for (const badge of all(root,channelBadge)) {
          const name=text(badge)
          if (!/^[\p{L}\p{N}][\p{L}\p{N}\s·&-]{0,25}$/u.test(name) || badge.childElementCount ||
              badge.closest(unrelated+',button,form,header,nav,[hidden],[aria-hidden=true],[inert],'+protectedMedia) ||
              !badge.getClientRects().length || !badge.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue
          meta.tags.push(name)
        }
      }
      const badges = all(root, '.badge,.tag,.vip,.vip-label,.vip-icon,.member-badge,[class*="badge" i],'+
        '[class*="corner" i],[class*="mark" i],[data-vip],img[alt],span[title]')
      const member = /^(?:(?:SVIP|VIP|大会员|会员)(?:专属|专享|独享|可看|抢先看|限定)?|仅限会员|members?only)$/i
      if (badges.some(el => !el.closest('header,nav,button,[hidden],[aria-hidden=true]') &&
          el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) &&
          [el.getAttribute('alt'),el.title,text(el)].some(s => member.test(clean(s).replace(/\s+/g,'')))))
        meta.tags.push('会员专享')
    }
    meta.series = text(root.querySelector('.series a,a[href*="/series/"],.series'))
    meta.region = text(root.querySelector('.region,.country,[itemprop=countryOfOrigin]'))
    const date = root.querySelector('time,[itemprop=datePublished],.date,.release-date,date:last-of-type')
    meta.date = date?.getAttribute('datetime') || date?.getAttribute('content') || text(date)
    const updated = first(root, '[data-updated],.update-time,.updated,.modified,[itemprop=dateModified],meta[property="article:modified_time"]')
    const updatedAt = dateValue(updated?.getAttribute('datetime') || updated?.getAttribute('content') || updated?.dataset.updated || text(updated))
    if (updatedAt) meta.updatedAt = updatedAt
    meta.duration = text(root.querySelector('.duration,.runtime,[itemprop=duration]'))
    // Short clips can publish ISO 8601 timing as microdata beside the
    // video. Never borrow duration from a recommendation or another player.
    if(isDetail&&!meta.duration&&online&&!custom.card){
      const timing=all(root,'meta[itemprop=duration][content],time[itemprop=duration][datetime]')
        .filter(el=>!el.closest(unrelated+','+tiles+',.teaser,[data-trailer],a,aside,nav,[hidden]'))
      const tag=timing.length===1&&timing[0]
      const slot=tag&&tag.closest('[itemtype$="/VideoObject"],.video-responsive,.video-player,[itemprop=video],video')
      if(slot&&slot.querySelectorAll('video,iframe').length+Number(slot.matches('video'))===1){
        const value=tag.getAttribute('content')||tag.dateTime
        const m=/^PT(?:(\d{1,3})H)?(?:(\d{1,2})M)?(?:(\d{1,2})S)?$/i.exec(value||'')
        if(m&&(+m[2]||0)<60&&(+m[3]||0)<60&&m.slice(1).some(v=>+v>0)){
          meta.duration=(+m[1]?+m[1]+':':'')+(m[2]||'0').padStart(2,'0')+':'+(m[3]||'0').padStart(2,'0')
        }
      }
    }
    if (isDetail) {
      if (auto || enabled.has('film')) filmMetadata(meta,root)
      let timingLabels=meta.duration?1:0
      for (const row of all(root, '.info p,.info li,.meta p,.meta li,.panel-block,.detail p,main p,tr,dl > dt,[data-field]')) {
        const label = row.querySelector('.header,.label,strong,b,th,td:first-child')
        const key = row.matches('dt') ? text(row) : clean(row.dataset.field || text(label) || text(row).split(/[:：]/)[0])
        const target = row.matches('dt') ? row.nextElementSibling : row
        if (!target || !key || key.length > 24) continue
        const value = clean(text(target).replace(key, '').replace(/^[\s:：]+/, ''))
        const refs = all(target, 'a').map(text).filter(Boolean)
        const values = refs.length ? refs : value.split(/[,，、/|]/).map(clean)
        if (/^(?:作者|发布者|创作者|UP\s*主|author|creator|uploader)\s*[:：]?$/i.test(key)) meta.author ||= authorName(values[0])
        else if (/^(?:演員|演员|主演|女優|出演者?|cast|actors?|starring)/i.test(key)) meta.actors.push(...values)
        else if (/^(?:系列|シリーズ|series)/i.test(key)) meta.series = value
        else if (/^(?:類別|类别|類型|类型|分类|風格|风格|ジャンル|genres?|tags?)/i.test(key)) meta.tags.push(...values)
        else if (/^(?:地区|地區|國家|国家|产地|製作国|country|region)/i.test(key)) meta.region = value
        else if (/^(?:發行日期|发行日期|発売日|配信開始日|上映|release|date)/i.test(key)) meta.date = value
        else if (/^(?:長度|长度|片長|片长|时长|時長|収録時間|再生時間|duration|runtime)/i.test(key)) {
          meta.duration=value
          // A detail page may express its own running time as "01 m 21 s".
          // Only normalise a single, visible label. Keep manual rules intact.
          if(auto&&online&&!custom.card&&/^(?:duration|runtime)\s*[:：]?$/i.test(key)&&
             !row.closest(unrelated+','+tiles+',.teaser,[data-trailer],a,[inert],[hidden],[aria-hidden=true]')&&
             target.getClientRects().length&&target.checkVisibility({opacityProperty:true,visibilityProperty:true})){
            const unit=/^(?:(\d{1,3})\s*h\s*)?(?:(\d{1,2})\s*m\s*)?(\d{1,2})\s*s$/i.exec(value)
            if(++timingLabels===1&&unit&&(+unit[2]||0)<60&&+unit[3]<60&&unit.slice(1).some(v=>+v>0)){
              meta.duration=(+unit[1]?+unit[1]+':':'')+(unit[2]||'0').padStart(2,'0')+':'+unit[3].padStart(2,'0')
            }
          }
        }
      }
    }
    meta.tags = meta.tags.filter(tag => !meta.actors.includes(tag) && !/^(?:豆瓣|IMDb)\s*[:：评分]/i.test(tag))
    meta.actors = unique(meta.actors).slice(0, 80)
    meta.tags = unique(meta.tags).slice(0, 80)
    meta.date = dateValue(meta.date)
    return meta
  }
  const cardSelector = [
    'a.movie-box', '.movie-list .item', '.movie-list-item', '.video-item', '.video-card', '.movie-card',
    '.movie-item', '.result-item', '.search-result', '.search-item', '.post-item', '.grid-item', '.card',
    '[itemtype$="/Movie"]', '[itemtype$="/VideoObject"]', '.videos > .video', '.film-item', '.myui-vodlist > li',
    '.stui-vodlist > li', '.module-item', '.module-search-item', '.vodlist > li', '.item:has(img)', 'article',
    '.thumbnail:has(a[href] img)', '.post:has(figure a[href] img)', '.thumb-block:has(img)',
    '#movielist > li', '.movie-list > li', '.video-list > li', '.latest > li'
  ].join(',')
  const rowSelector = 'tbody tr,li.thread,.threadlist li,.torrent,.torrent-item,.result,.post-list > li,.results > li,.search-results > li,.list-group-item,.media-list > li,.entry,.topic'
  const imageSelector = 'img,[data-image],a[data-original],[style*="background-image"],[style*="background:"]'
  const posterShell = '.lazyload-placeholder,.lazy-placeholder,[data-lazy-placeholder],[aria-busy=true][class*="placeholder" i]'
  const titleSelector = '.title,.card-title,.video-name,.video-title,.movie-title,[itemprop=headline],.entry-title,.subject,.name,.filename,[itemprop=name],h1,h2,h3,h4,h5,h6'
  const linkSelector = 'a[href],a[data-href],[data-url],[data-link]'
  const detailImage = 'a.bigImage,.cover img,.detail-cover img,.poster img,.movie-cover img,[itemprop=image],img.cover,img.poster,.video-cover img,meta[property="og:image"]'
  const gallery = 'a.sample-box,.samples img,.gallery img,.screenshots img,.preview-images img,.screenshot img,.stills img,.photos img,[data-gallery] img,.video-images img,.preview-list img'
  const comicBody = '.manga-reader,.comic-reader,.manga-pages,.comic-pages,.comic-content,.manga-content,[data-comic-reader],[data-manga-reader],[itemtype$="/ComicStory"]'
  const novelBody = '.novel-content,.novel-reader,.novel-text,.chapter-text,.chapter-content,.chapter-body,.book-content,.story-content,.story-body,#chaptercontent,#chapter-content,[data-chapter-content]'
  const readingBody = novelBody + ',.reading-content,.reader-content,.read-content,.article-content,.article-body,.post-content,[itemprop=articleBody],article'
  const samples = gallery + ',.t_f img,.movie-txt img,#Zoom img,main img,#content img,:is(' + comicBody + ',' + readingBody + ') img'
  const detailHeading = 'h1,.container h3,.video-title,.movie-title,.entry-title,.post-title,#thread_subject,main h3'
  const proseNoise = unrelated + ',' + protectedMedia + ',' + tiles +
    ',.summary,.intro,.description,.synopsis,.plot,.excerpt,.abstract,.metadata,[itemprop=description],.reviews,.comment-list,header,script,style,form,figure,figcaption,button,a,h1,h2,h3,h4,[hidden],[aria-hidden=true],details:not([open])'
  function hasProse(root, video) {
    for (const body of all(root,readingBody).slice(0, 24)) {
      // A lengthy synopsis, review or recommendation rail is not a novel.
      if (body.closest(proseNoise) || video && !body.matches(novelBody) ||
          /^(?:作品|内容|剧情|影片|视频|故事|本书)?(?:简介|介紹|简述|梗概|介绍|摘要)|^(?:synopsis|description|summary)\b/i.test(text(body))) continue
      if (body.matches('article') && body.querySelector(readingBody)) continue
      const walker = document.createTreeWalker(body,NodeFilter.SHOW_TEXT)
      let length = 0
      for (let node; (node = walker.nextNode());) {
        const el = node.parentElement
        if (!node.data.trim() || el.closest(proseNoise) ||
            !el.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue
        length += node.data.replace(/\s/g,'').length
        if (length >= 500) return true
      }
    }
    return false
  }
  function largePage(img) {
    // Sizes may not exist when image loading is disabled. Never download all
    // images just to measure them, and don't count scaled-up thumbnails.
    const size = img.dataset.bytes || img.dataset.size || img.dataset.fileSize || ''
    const bytes = /^\d+$/.test(size) ? Number(size) : sizeInBytes(size)
    const w = img.naturalWidth || Number(img.dataset.width || img.getAttribute('width'))
    const h = img.naturalHeight || Number(img.dataset.height || img.getAttribute('height'))
    return bytes >= 100*1024 || w >= 400 && h >= 500
  }
  function classify(item, root, pages = 0, large = 0) {
    const video = item.streams.length > 0 || item.contentTypes?.includes('视频') ||
      item.magnets.some(m => mediaPath.test(m.name))
    const types = video ? ['视频'] : []
    if (root && (pages >= 3 || !video && large >= 5)) types.push('漫画')
    if (root && hasProse(root,video)) types.push('小说')
    item.contentTypes = types
    return item
  }
  // A logged-in page may retain the guest prompt in a hidden subtree. Only
  // inspect rendered text in the work's access panel, never a sidebar or ad.
  function accessPanel() {
    const panels = all(document, '.movie-txt,.paywall,.login-required,.login-tip,.vip-tip,.member-only,.vip-only,.access-denied,.permission-denied,[data-login-required],#downlist,#Zoom,main [role=alert]')
    function visible(el) {
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false
      // A collapsed accordion can still have a rendered child box.
      for (let p = el; p; p = p.parentElement) {
        if (!p.clientHeight && /^(hidden|clip)$/.test(getComputedStyle(p).overflowY)) return false
      }
      return true
    }
    function visibleMessage(panel) {
      const walker = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT)
      let message = ''
      for (let node; message.length < 2048 && (node = walker.nextNode());) {
        const el = node.parentElement
        if (!node.data.trim() || el.closest(unrelated + ',header,script,style,[hidden],[aria-hidden=true],details:not([open])') ||
            !visible(el)) continue
        message += ' ' + node.data
      }
      return message.trim()
    }
    function restricted(accessNote, needsLogin) {
      const title = clean(options.parent?.title) || text(first(document, custom.title || detailHeading)) || clean(document.title)
      return { title, url: options.parent?.url || location.href, cover: '', images: [], thumbnails: {}, actors: [], tags: [],
        magnets: [], shares: [], streams: [], related: [], needsLogin, accessNote }
    }
    for (const panel of panels) {
      if (!/登|权|级|员|VIP|member|subscription|log|sign/i.test(panel.textContent)) continue
      const value = visibleMessage(panel).replace(/\s+/g, '')
      // Logging in to comment or upgrading to hide ads does not gate a film.
      const login = /需要注册会员|(?:请|請|必须|需要|需|须)先?登[录錄入](?:$|[，。！!：:])/.test(value) ||
        /登[录錄入][后後]?(?:方可|才能|才可|即可|再|可)?(?:查看(?!评论)|訪問|访问|觀看|观看|播放|下載|下载|阅读|获取|解锁|可见|继续)/.test(value) ||
        /(?:please|must)(?:login|signin|beloggedin)to(?:view|access|watch|download)/i.test(value)
      const membership = /暂无权限|没权限会员|无权(?:限)?(?:访问|查看|观看|下载)|(?:权限|等级)不足|会员已(?:过期|到期)|membersonly|subscriptionrequired/i.test(value) ||
        /(?:仅限|需要)(?:VIP|高级会员|付费会员)|(?:仅限会员|会员(?:才能|方可|才可)|(?:开通|升级|续费)(?:为|至)?(?:VIP|高级)?会员后)(?:才可|才能|方可|可)?(?:访问|查看|观看|播放|下载|阅读|解锁)/i.test(value)
      if (!login && !membership) continue
      return restricted(login ? '本条需要会员登录' : '当前会员权限不足，请在原站查看', login)
    }
    // A visible sales panel in the player's place can offer only a trailer.
    // Do not promote the surrounding video route or its preview to a film.
    if (detail && resolvePlayer) {
      const overlay = playerBox + ',[data-player],.paywall,[data-paywall],[class*="video" i][class*="overlay" i],[class*="player" i][class*="overlay" i]'
      const container = '[class*="video" i][class*="container" i]'
      for (const panel of all(document, overlay + ',' + container)) {
        // A trailer button and the full-work notice may occupy sibling
        // overlays. Only combine them inside a single player-sized box.
        if (!panel.matches(overlay) && (panel.clientWidth < 240 || panel.clientHeight < 130 ||
            panel.clientHeight > panel.clientWidth * 2 || panel.querySelector('article,h1,' + tiles))) continue
        if ((primary && !panel.contains(primary)) || panel.closest(unrelated + ',' + tiles) ||
            !/[购購买買付]|\b(?:purchase|buy|rent)\b/i.test(panel.textContent) || !visible(panel)) continue
        const message = visibleMessage(panel)
        const compact = message.replace(/\s+/g, '')
        if (!/[试試][看播]|[預预]告片|preview|trailer/i.test(compact)) continue
        const full = /完整(?:版|影片|[电電]影|[视視][频頻])|正片|full(?:movie|video|film)/i
        const purchase = /[购購][买買]|付[费費]|\b(?:purchase|buy|rent)\b/i
        if (full.test(compact) && purchase.test(message) && !/免[费費]|[无無]需[购購][买買]|forfree/i.test(compact))
          return restricted('正片需付费购买，当前页面仅提供试看', false)
      }
    }
  }
  function record(root, link, href, isDetail) {
    const md = metadata(root, isDetail)
    const heading = custom.title || (isDetail ? detailHeading : titleSelector)
    const label = text(first(root, heading))
    const thumb = (isDetail && !custom.image && root.querySelector('a.bigImage')) ||
      first(root, custom.image || (isDetail ? detailImage : imageSelector))
    const thumbnails = {}
    const images = new Set()
    const pages = new Set(), large = new Set()
    const imageNoise = unrelated + ',' + protectedMedia + ',.video-card,.movie-card,.video-item,.movie-item,.thumb-preview,.ad-image,.promoted'
    const alternates = []
    let cover = isDetail && !custom.image && thumb?.closest(imageNoise) ? '' : image(thumb, thumbnails, enabled.has('lazy'), alternates)
    if (resolvePlayer && (!cover || isDetail && !custom.image)) {
      // Only the primary player may provide a second poster for this work.
      const poster = isDetail && primary ? primary : !cover && first(root, 'video[poster]')
      if (poster && root.contains(poster) && !poster.closest(isDetail ? imageNoise : unrelated)) {
        const src = url(poster.getAttribute('poster'))
        if (!cover) cover = src
        else if (src) alternates.push(src)
      }
    }
    if (isDetail && !custom.image && root === document && cover) {
      const meta = document.head?.querySelector('meta[property="og:image"]')
      if (meta && meta !== thumb) alternates.push(image(meta, thumbnails))
    }
    const selector = related ? 'img,a.sample-box,[data-image]' :
      custom.image ? custom.image + ',' + gallery : isDetail ? samples : imageSelector + ',' + gallery
    for (const el of all(root, selector)) {
      if (images.size >= (isDetail ? 500 : 80)) break
      // Linked covers for other works are not stills of this video.
      if (isDetail && !custom.image) {
        if (el.closest(imageNoise)) continue
        const target = url(el.closest('a[href]')?.getAttribute('href'))
        if (target && target !== current && !imagePath.test(new URL(target).pathname)) {
          const linked = new URL(target)
          if (linked.origin !== location.origin || browseRoute(linked) || redirect(linked) ||
              mediaRoute.test(linked.pathname) || filmId(linked) && filmId(linked) !== filmId(new URL(current))) continue
        }
      }
      const src = image(el, thumbnails)
      if (!src) continue
      if (isDetail && el.matches('img') && !el.closest('.samples,.screenshots,.stills,.photos,.preview-images,.video-images,.preview-list')) {
        if (el.closest(comicBody)) pages.add(src)
        else if (el.closest(readingBody + ',main,#content,.gallery') && largePage(el)) large.add(src)
      }
      if (!cover) cover = src
      else if (src !== cover) {
        // A poster can also appear on a second CDN with a new query string.
        // Only collapse a distinctive asset path, never a generic image endpoint.
        const path = new URL(src).pathname
        if (online && isDetail && path === new URL(cover).pathname &&
            /\/[\w-]{12,}\.(?:png|jpe?g|webp|avif)$/i.test(path)) thumbnails[cover] ||= src
        else images.add(src)
      }
    }
    const { magnets: items, shares, videos = [], torrents = [] } = resources(root)
    const caption = !isDetail && link && text(link)
    let title = clean(label || link?.getAttribute('title') || (caption && link.querySelector('video') ? caption : '') || thumb?.getAttribute('alt') ||
      (isDetail ? document.querySelector('meta[property="og:title"]')?.content || document.title : text(link)) ||
      items[0]?.name || text(root))
    if (auto || enabled.has('film')) {
      // Keep a category from the title prefix for the homepage fallback.
      // The visible title remains the work name inside the book marks.
      const category = enabled.has('catalog') && title.match(/^[^《》]{0,20}?(电影|電影|电视剧|電視劇|纪录片|紀錄片|动漫|動漫|动画片|動畫片|综艺|綜藝|短剧|短劇)\s*《[^》]+》/)
      if (category && !md.tags.includes(category[1])) md.tags.push(category[1])
      if (enabled.has('film')) title = title.match(/《([^》]+)》/)?.[1] || title
    }
    const code = enabled.has('film') ? '' : codeFrom(text(root.querySelector('.code,.product-code,.video-number,.photo-info date'))) ||
      codeFrom(title) || (!online && codeFrom(href.split(/[?#]/)[0].split('/').pop())) || codeFrom(items[0]?.name || '')
    const streams = resolvePlayer ? onlineSources(root, href, title) : []
    for (const video of videos) if (!streams.some(s=>s.url===video.url)) streams.push(video)
    const placeholder = (online || enabled.has('lazy')) && !isDetail && !cover &&
      (thumb ? !thumb.getAttribute('src') || /^(?:blob:|data:image\/)/i.test(thumb.getAttribute('src')) : !!root.querySelector(posterShell))
    const start = Math.max(0, Math.floor((images.size - 80)/2))
    const stills = [...images].slice(start,start+80)
    if (images.size > 80) {
      const keep = new Set([cover,...stills])
      for (const key of Object.keys(thumbnails)) if (!keep.has(key)) delete thumbnails[key]
    }
    const item = { title, code, cover, ...(placeholder && {lazyPoster:true}), url: href, images: stills, thumbnails, ...md, magnets: items, shares, streams, ...(torrents.length && {torrents}),
      related: associated(root, href, title, streams) }
    const backups = unique(alternates).filter(v => v !== cover && v !== thumbnails[cover])
    if (backups.length) item.alternateCovers = backups
    return classify(item,isDetail ? root : null,pages.size,large.size)
  }
  function structuredData() {
    const entries = []
    if (!online && !enabled.has('cards')) return entries
    for (const node of all(document, 'script[type="application/ld+json"]').slice(0, 40)) {
      if (node.textContent.length > 1000000 || node.closest(unrelated)) continue
      let data
      try { data = JSON.parse(node.textContent) } catch { continue }
      const graph = [data].flat().flatMap(v => v?.['@graph'] || v)
      for (const entity of graph.flatMap(v => v?.mainEntity?.itemListElement ? [v.mainEntity] : [v])) {
        const list = Array.isArray(entity?.itemListElement) ? entity.itemListElement : [entity]
        for (const row of list) {
          const entry = row?.item || row
          const type = [entry?.['@type']].flat().find(t => ['Movie','VideoObject','TVEpisode','TVSeries'].includes(t))
          if (type) entries.push({...entry,'@type':type})
          if (entries.length >= 500) return entries
        }
      }
    }
    return entries
  }
  // A foreign frame may rely on its real parent for client identification.
  // Keep that exact work page instead of navigating to a detached embed.
  // Only a unique, public, titled feature can qualify. Never construct a
  // Referer, replay query parameters or collapse alternate episodes.
  function retainEmbedHost(item) {
    if (!publicDetail || options.mixShelf || options.parent?.directRow || options.parent?.episodeSelected ||
        item.accessNote || !item.streams.length || !primary?.matches('iframe[src][allowfullscreen]') ||
        primary.matches('[sandbox],[srcdoc],[referrerpolicy="no-referrer" i],[referrerpolicy="same-origin" i]') ||
        !inFrame(primary) || primary.closest('aside,.promo,[data-preview],[data-ad],[data-sponsored],.related') ||
        document.querySelector('video,audio,[data-age-gate],[data-captcha],[data-consent],.consent,.captcha,' +
          'input[type=password],.login-mask,.login-panel,[data-trial]') ||
        all(document,'[role=dialog],[role=alertdialog]').some(el=>
          el.checkVisibility({opacityProperty:true,visibilityProperty:true})) ||
        all(document,'iframe').filter(inFrame).length !== 1) return
    const raw = url(primary.getAttribute('src'))
    const frame = raw && new URL(raw)
    if (!frame || frame.protocol !== 'https:' || frame.origin === location.origin ||
        !/^\/embed\/[\w-]{5,160}\/?$/i.test(frame.pathname) || redirect(frame) ||
        [...frame.searchParams.keys()].some(k=>/^(?:list|playlist|episode|part|page|index|id|v|video|start|end)$/i.test(k))) return
    const title = filmName(options.parent.title)
    const isVideo = !!document.querySelector('meta[property="og:type"][content^="video" i]')
    // A standalone video page can put its work title in a header.
    // Never use site navigation, linked headings or a related card.
    const exact = h=>!h.closest(unrelated+','+excludedSection+',nav,aside,a,footer,[role=navigation],'+tiles) &&
      (isVideo || !h.closest('header')) && h.getClientRects().length &&
      h.checkVisibility({opacityProperty:true,visibilityProperty:true}) && filmName(text(h))===title
    if (title.length<5 || !all(document,'h1,h2').some(exact) ||
        !filmName(document.title).includes(title) ||
        (!filmName(primary.title).includes(title) && !isVideo) ||
        /预告|片花|试看|試看|广告|\b(?:trailer|preview|teaser|ad|sponsored)\b/i.test(primary.title+' '+options.parent.title)) return
    // Even if a link failed work-ID validation, it can still indicate
    // a section switcher. Keep the chosen stream address in that case.
    const episode = /第\s*\d+\s*[集话話期回]|\b(?:ep|episode)\.?\s*\d+\b/i
    if (document.querySelector(episodeGroups) || all(document,'a[href],button,[role=button]').some(el=>
      !el.closest(unrelated+','+hiddenMedia) && episode.test((el.textContent||'').slice(0,100)+' '+(el.title||'')))) return
    // An explicit stream, another work or a named episode still wins.
    if (!item.streams.some(s=>s.url===raw) || !item.streams.every(s=>{
      if (s.type!=='page' || episode.test(s.name)) return false
      if (s.url===current || s.url===raw) return true
      const alt=new URL(s.url)
      return alt.origin===frame.origin && alt.pathname===frame.pathname &&
        [...alt.searchParams.keys()].every(k=>/^(?:autoplay|mute|controls|playsinline|rel|enablejsapi)$/i.test(k))
    })) return
    item.streams=[{type:'page',url:current,name:'播放页'}]
  }
  function enrich(item, entry) {
    if (!entry) return item
    const names = val => [val].flat().map(v => clean(v?.name || (typeof v === 'string' ? v : ''))).filter(Boolean)
    const urls = val => [val].flat().map(v => url(typeof v?.url === 'string' ? v.url : typeof v === 'string' ? v : '')).filter(Boolean)
    const images = urls(entry.image), thumb = urls(entry.thumbnailUrl)[0]
    if ((!custom.title || !item.title) && clean(entry.name)) item.title = clean(entry.name)
    if (!enabled.has('film')) item.code ||= codeFrom(item.title)
    item.cover ||= images[0] || thumb || ''
    if (thumb && images[0] && thumb !== images[0]) item.thumbnails[images[0]] = thumb
    item.images = unique([...item.images, ...images]).filter(v => v !== item.cover && v !== thumb).slice(0, 80)
    item.actors = unique(item.actors.concat(names(entry.actor))).slice(0, 80)
    const credit = names(entry.author).concat(names(entry.creator)).map(authorName).find(Boolean)
    if (credit) item.author ||= credit
    item.tags = unique(item.tags.concat(names(entry.genre))).slice(0, 80)
    item.region ||= names(entry.countryOfOrigin)[0] || ''
    item.series ||= names(entry.partOfSeries)[0] || ''
    item.date ||= dateValue(entry.datePublished || entry.uploadDate)
    item.duration ||= clean(entry.duration)
    const iso = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(item.duration)
    if (iso && iso[0].length > 2) {
      const [, h, m, s] = iso
      item.duration = (h ? h + ':' : '') + (m || '0').padStart(2, '0') + ':' + (s || '0').padStart(2, '0')
    }
    const modified = dateValue(entry.dateModified || entry.uploadDate)
    if (modified) item.updatedAt ||= modified
    if (online && !item.accessNote && entry.isAccessibleForFree !== false && entry.requiresSubscription !== true) {
      const video = [entry.video].flat().map(v => v?.['@id'] ?
        entries.find(other => other['@type'] === 'VideoObject' && other['@id'] === v['@id']) || v : v)
      const extra = onlineSources(null, item.url, item.title, {...entry,video})
      const map = new Map([...item.streams, ...extra].map(s => [s.url, s]))
      item.streams = [...map.values()].sort((a,b) => (a.type === 'page') - (b.type === 'page')).slice(0, 120)
      if (!item.streams.some(s => s.type !== 'page')) {
        const play = extra.find(s => s.url !== current && s.url !== item.url && url(s.url, true))
        if (play && !item.related.includes(play.url)) item.related.unshift(play.url)
      }
    }
    return item
  }
  // Search and playback often use different subdomains. Only accept explicit
  // work links in the public results DOM, never scripts, player URLs or feeds.
  // Match the page itself so existing auto-detect profiles benefit as well.
  function officialSearch() {
    const site = platform
    if (!site || !site.hosts.includes(location.hostname))
      // A missing binding only disables the adapter. Never infer platform
      // permissions, but still run the explicitly selected local DOM rules.
      return enabled.has('official') && !enabled.has('cards') && !enabled.has('rows') && !online && !custom.card
        ? empty('请先安装与当前网站匹配的适配配置') : null
    const searchPath = new RegExp(site.searchPath)
    const workPath = new RegExp(site.work, site.workFlags)
    const optional = value => value ? ',' + value : ''
    const page = new URL(location.href)
    const onSearch = u => searchPath.test(u.pathname) && (site.param ? !!u.searchParams.get(site.param) &&
      u.searchParams.get(site.param) === page.searchParams.get(site.param) : u.pathname === page.pathname)
    const noResults = () => {
      const modal = all(document, '[role=dialog],.login-mask,.login-modal,.login-container,.captcha-container')
        .filter(node => node.getClientRects().length).map(text).join(' ')
      const body = clean(document.body?.innerText)
      if (/安全验证|人机验证|完成验证|滑块验证|滑动验证|请验证|请进行验证|拖动滑块|输入验证码/.test([document.title, modal, body].join(' ')) ||
          body.length < 100 && /验证/.test(body) ||
          /\/(?:captcha|verify|validate)(?:[/?._-]|$)/i.test(page.pathname))
        return empty('需要在内置浏览器中完成站点验证')
      if (/登录|登入/.test(modal) || /请先登录|登录后(?:才[能可]|方可|即可|可)?(?:搜索|继续|查看|浏览|访问)|登录查看|登录探索/.test(body) ||
          body.length < 100 && /扫码登录|手机登录|登录后/.test(body) ||
          /\/(?:login|signin)(?:[/?._-]|$)/i.test(page.pathname))
        return empty('需在内置浏览器中登录' + site.name + '后搜索')
      return empty('')
    }
    const shelf = options.recent === true && options.mixShelf === true
    if ((!shelf && !onSearch(page)) || page.port) return noResults()

    // Only read additional published work links on the configured result page.
    // They still pass the same origin, path, part and signed-link checks.
    const expand = auto && enabled.has('hidden') && !custom.card && !custom.link
    if (expand) {
      const gate = noResults()
      if (gate.blocked && all(document,'[role=dialog],.login-mask,.login-modal,.login-container,.captcha-container')
        .some(n => n.getClientRects().length && /验证|登录|登入/.test(text(n)))) return gate
      if (all(document,'.no-result,.no-results,.search-empty,[data-empty-results]').some(n =>
        n.getClientRects().length && /暂无|没有找到|未找到|无相关|no results/i.test(text(n)))) return {...empty(''),noMatches:true}
    }
    const links = 'a[href],[data-href],[data-link],[data-url],[data-play-url]' +
      (expand ? ',[data-video-url],[data-detail-url],[data-watch-url],link[itemprop=url][href],meta[itemprop=url][content]' : '')
    function workUrl(a) {
      const path = url(a.getAttribute('href')) || url(a.dataset.playUrl || a.dataset.href || a.dataset.link || a.dataset.url) ||
        (expand && url(a.dataset.videoUrl || a.dataset.detailUrl || a.dataset.watchUrl ||
          (a.matches('meta[itemprop=url]') ? a.content : '')))
      if (!path) return ''
      const u = new URL(path)
      // Signed links must be published verbatim by a matching card on the
      // configured origin, with only the configured query parameters.
      const signed = site.signedLink
      if (signed && u.origin === site.home && u.pathname === signed.path) {
        if (!a.matches('a[href]') || !a.closest(signed.card) ||
            !signed.ids.some(k => u.searchParams.get(k)) ||
            [...u.searchParams.keys()].some(k => !signed.params.includes(k))) return ''
        return path
      }
      if (u.port || !site.workHosts.includes(u.hostname) || !workPath.test(u.pathname) ||
          /[?&](?:url|target|redirect|goto|next|return)=/i.test(u.search)) return ''
      u.protocol = 'https:'
      u.hash = ''
      if (!site.keepQuery) {
        const part = site.partParam && u.searchParams.get(site.partParam)
        u.search = ''
        if (site.partParam) {
          u.pathname = u.pathname.replace(/\/$/, '')
          if (/^[1-9]\d{0,4}$/.test(part) && Number(part) > 1) u.searchParams.set(site.partParam, part)
        }
      }
      return u.href
    }
    // The selected channel is itself a feed. Keep recommendations in that
    // channel, while still rejecting sidebar links, ads and unrelated pages.
    const ignore = shelf
      ? 'nav,footer,aside,header,[hidden],[aria-hidden=true],.sidebar,.related,.related-grid,.avatar,.comments,.ad-card,' + unwanted
      : unrelated + ',header,[hidden],[aria-hidden=true],.recommendation,.recommend-list,.rec-list,.related-list,' +
      '[class*="recommend-" i],[class*="-recommend" i],[data-e2e*="recommend"],.search-history,.hot-search,.ad-card' +
      optional(site.ignore)
    const titleText = value => {
      const s = clean(value).replace(/(?:已?(?:添加|加入|移出|取消)(?:到|至)?)?稍后再看/g, '').trim()
      return /^(?:播放|立即播放|在线播放|观看正片|观看全集|收藏|分享|点赞|展开|查看详情|广告|封面|视频封面|视频|图片|(?:\d+:){1,2}\d{2}|[\d.]+[万亿])$/.test(s) ? '' : s
    }
    const caption = node => {
      if (!node) return ''
      const el = node.cloneNode(true)
      for (const ui of all(el, 'script,style,button,svg,[role=button],[hidden],[aria-hidden=true],.duration,.badge,.tag,.stats,' +
        '.author,.count,.play-count' + optional(site.captionSkip))) ui.remove()
      return titleText(el.textContent)
    }
    const rowRoots = '.result-item,.search-item,.video-card,.card,article,li,[role=listitem]' +
      (expand && enabled.has('rows') ? ',' + rowSelector + ',[role=row],[itemtype$="/VideoObject"],[itemtype$="/Movie"]' : '')
    const rows = new Map(), visited = new Set()
    let lastTile
    for (const link of all(document, links)) {
      if (rows.size >= 500) break
      let href = workUrl(link)
      if (!href || link.closest(ignore)) continue
      const additional = expand && !link.matches('a[href],[data-href],[data-link],[data-url],[data-play-url]')
      if (additional &&
          (link.closest('head,template,[inert],.search-suggestions,.trending') ||
           !(link.closest(site.card) || link.closest(rowRoots) || link.closest('main,[role=main],[role=feed]')))) continue
      const root = (custom.card && link.closest(custom.card)) || link.closest(site.card) ||
        link.closest(rowRoots) || link
      if (visited.has(root) || additional && !root.getClientRects().length) continue
      visited.add(root)
      if (root.querySelector('.ad-badge,.ad-mark,[data-ad-id],[rel~=sponsored]' + optional(site.ad))) continue
      const heading = (custom.title && first(root, custom.title)) || first(root, site.title) ||
        first(root, 'h2,h3,h4,.title,.video-title,.movie-title,[itemprop=name]')
      const named = heading?.closest(links) || heading?.querySelector(links)
      if (named && !named.closest(ignore)) href = workUrl(named) || href
      const thumbnails = {}
      let cover = '', alt = ''
      const posters = 'img,video[poster],[data-image],[style*="background"]' +
        (expand ? ',[data-original],[data-lazy-src],[data-cover],[data-poster],meta[itemprop=thumbnailUrl]' : '')
      for (const node of all(root, posters)) {
        if (node.closest(ignore + ',.user,.author,[class*="avatar" i]')) continue
        cover = node.matches('video') ? url(node.getAttribute('poster')) : image(node, thumbnails, true)
        if (cover) { alt = titleText(node.getAttribute('alt')); break }
      }
      const title = titleText(heading?.getAttribute('title')) || (expand && titleText(heading?.getAttribute('content'))) || caption(heading) ||
        titleText(link.title) || titleText(link.getAttribute('aria-label')) || (expand && titleText(link.dataset.title || root.dataset.title)) || alt || caption(link) ||
        (root !== link && (cover || root.querySelector('video')) ? caption(root).slice(0,320) : '')
      if (title && root.getClientRects().length) lastTile = root
      const row = rows.get(href)
      if (row) {
        if (!row.title || heading && title && !additional) row.title = title
        if (!row.cover && cover) Object.assign(row, { cover, thumbnails })
        if (!row.author) Object.assign(row, authorInfo(root, false))
        continue
      }
      const md = metadata(root, false)
      md.duration ||= text(root.querySelector('.video-duration' + optional(site.duration)))
      md.date ||= dateValue(text(root.querySelector('.publish-time' + optional(site.date))))
      rows.set(href, { official: site.id, url: href, title, cover, thumbnails, ...md, code: '', images: [],
        streams: [{ type: 'page', url: href, name: site.name + '播放页' }], contentTypes:['视频'], magnets: [], shares: [], related: [] })
    }
    const items = [...rows.values()].filter(item => item.title)
    if (!items.length) return noResults()
    let next = nextPage()
    if (next && !onSearch(new URL(next))) next = ''
    let totalPages, currentPage, nextAction
    const numeric = site.numericPager
    if (numeric) {
      const buttons = all(document, numeric.buttons)
        .filter(b => !b.closest('[hidden],[aria-hidden=true]') && b.getClientRects().length)
      const advance = buttons.find(b => [text(b), b.getAttribute('aria-label')].some(v => /^(?:下一页|next(?: page)?)$/i.test(v)))
      const disabled = advance?.closest('[disabled],.disabled,[class*="--disabled"],[aria-disabled=true]')
      const active = buttons.find(b => b.matches(numeric.active))
      const number = b => /^\d{1,6}$/.test(text(b)) ? Number(text(b)) : 0
      const n = number(active) || Number(page.searchParams.get(numeric.page) || 1)
      // Read a last-page button only from the active pager, never from category counts.
      if (active?.closest(numeric.root) && advance && number(active)) {
        currentPage = n
        const last = buttons.filter(b => b.parentElement === active.parentElement && number(b)).at(-1)
        if (last?.nextElementSibling === advance && (disabled ? number(last) === n : number(last) > n)) totalPages = number(last)
      }
      if (disabled) next = ''
      else if (!next && advance && Number.isSafeInteger(n) && n >= 1) {
        // Some SPAs reset a direct page=N navigation to page one. Prefer
        // a verified next button so the page can derive its own offset.
        if(currentPage===n && active.parentElement===advance.parentElement && advance.matches('button') &&
            !advance.closest('a,form,[inert],[data-ad],[data-sponsored]')) nextAction={page:n+1,numeric:true}
        // Keep the URL for page previews and controls without an active number.
        if (numeric.offset) page.searchParams.delete(numeric.offset)
        page.searchParams.set(numeric.page, n + 1)
        next = page.href
      }
    }
    const action = site.actionPager
    if (action && page.origin === site.home) {
      // This pager changes the displayed cards without changing the URL.
      // Only expose a numeric target, never a script or selector from the site.
      const pager = all(document, action.root)
        .find(el => el.getClientRects().length && !el.closest('[hidden],[aria-hidden=true]'))
      const values = text(pager?.querySelector(action.counter)).match(/^([1-9]\d{0,3})\s*[\/／]\s*([1-9]\d{0,3})$/)
      if (values && Number(values[1]) <= Number(values[2])) {
        currentPage = Number(values[1])
        totalPages = Number(values[2])
        next = ''
        const advance = pager.querySelector(action.next)
        if (currentPage < totalPages && advance?.getClientRects().length &&
            !advance.closest('.disabled,[disabled],[hidden],[aria-disabled=true],[aria-hidden=true]')) {
          nextAction = { page: currentPage + 1 }
        }
      }
    }
    if (!next && !nextAction && !numeric && !action && !shelf && lastTile && site.scrollResults) {
      // A detached search view has no user to scroll it. Only continue an
      // existing, configured video feed, never scroll arbitrary home pages.
      const rail = lastTile.closest('main,[role=main],[role=feed]') || document.body
      const end = /没有更多|已到底|到底了|全部加载完|没有相关结果|no more (?:results|videos)/i.test(rail.innerText?.slice(-150))
      if (!end && !lastTile.closest('[inert]')) return {items,next:'',scrollable:true}
    }
    return { items, next, ...(totalPages && { totalPages }), ...(currentPage && { currentPage }), ...(nextAction && { nextAction }) }
  }
  if (!detail) {
    const official = officialSearch()
    if (official) return official
  } else {
    // A real access gate takes precedence over links in templates, scripts,
    // structured data, and other films recommended below the restricted one.
    const gate = accessPanel()
    if (gate) return { items: [gate], next: '' }
  }
  const entries = structuredData()
  // Some catalogues present the accessible label instead of a caption.
  // Preserve the exact name (including episode numbers) for comparison.
  const nameKey=s=>clean(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
  function spokenCaption(title){
    if(!/^go\s+to\b.+\bduration\b/i.test(title))return ''
    return nameKey(title).match(/^goto(.{4,164})duration(?:of)?\d{1,3}(?:hours?|minutes?|seconds?)(?:(?:and)?\d{1,2}(?:minutes?|seconds?)){0,2}$/)?.[1] || ''
  }
  // A full-size player can arrive after the recommendations. Only prefer
  // its own detail page when the work identity and the player agree. No
  // URL is derived from a dataset, a thumbnail, or another work.
  let delayedPlayer = false
  if (resolvePlayer && auto && options.mode==='detail' && options.parent?.url===current && options.parent?.title &&
      !Object.values(custom).some(Boolean) && !browseRoute(new URL(current)) &&
      !document.querySelector('audio,video,dialog[open],.age-gate,[data-age-gate],.captcha-container,'+protectedMedia) &&
      !all(document,'[aria-modal=true],[role=dialog],[role=alertdialog],input[type=password],[data-consent]')
        .some(el=>el.getClientRects().length && el.checkVisibility({opacityProperty:true,visibilityProperty:true}))) {
    let exact = filmName(options.parent.title)
    // A truncated listing can omit the full visible caption. Only the
    // canonical work itself can supply it, with a visible matching heading.
    const spoken=spokenCaption(options.parent.title)
    if(spoken && location.protocol==='https:' && /^\/media\/[^/]+\/[\w-]{6,50}\/?$/i.test(location.pathname) &&
      !location.search&&!location.hash && document.querySelector('meta[property="og:type"][content^="video"]')){
      const metaTitle=document.querySelector('meta[property="og:title"]')?.content
      const key=nameKey(metaTitle)
      const heads=all(document,'h1').filter(h=>h.getClientRects().length&&
        h.checkVisibility({opacityProperty:true,visibilityProperty:true})&&!h.closest(hiddenMedia+','+unrelated+',a,form,'+tiles))
      if(key.length>=6 && (spoken===key||spoken===key+'with') &&
        heads.length===1 && nameKey(heads[0].innerText)===key && nameKey(document.title).startsWith(key) &&
        ['og:url','og:video:secure_url'].every(prop=>url(document.querySelector('meta[property="'+prop+'"]')?.content,true)===current))
        exact=filmName(metaTitle)
    }
    const heading = exact && all(document, 'h1').some(el=>el.getClientRects().length && filmName(text(el))===exact)
    const shells = all(document,'#video-holder,[data-video-holder],.player-controls-hover,[data-video-service][data-video-id],'+
      'main [data-role][class*="video" i][class*="cover" i]:has(button[data-video-function][data-id])')
      .filter(el=>inFrame(el) && !el.closest(unrelated+','+tiles+',aside,a[href],'+protectedMedia))
    if(shells.length===1){
      const box=shells[0]
      delayedPlayer = !!(
        heading && mediaRoute.test(location.pathname) && box.matches('[data-role][class*="cover" i]') &&
          box.querySelector('img,picture') && all(box,'button').length===1 &&
          /^(?:play(?: video)?|播放(?:视频)?)$/i.test(box.querySelector('button')?.title?.trim()||'') ||
        heading && box.matches('#video-holder,[data-video-holder]') && document.querySelector('meta[property="og:image"]') ||
        mediaRoute.test(location.pathname) && document.querySelector('meta[property="og:type"][content^="video"]') &&
          box.closest('.media-main,[itemprop=video],main') && box.querySelector('.player-thumb') && box.querySelector('.player-ui') ||
        mediaRoute.test(location.pathname) && exact && filmName(document.title).includes(exact) &&
          box.matches('article[data-video-service][data-video-id]') && box.querySelector('button[class*="play" i][aria-label]') &&
          document.querySelector('[role=dialog][class*="player" i],.film-player[aria-modal=true]'))
    }
    // A background page defers images and media. Some public HTML
    // players render their load error instead of a video node. Retry
    // only this work in the real player, never use the embedded IDs.
    const pageTitle=filmName(document.title)
    const matchingHeadline=exact&&exact.length>=10&&all(document,'article h1,article h2,.article .title,.article h1,.content h1').some(h=>{
      const label=filmName(text(h))
      // News feeds can prefix a headline with its section. Match a
      // complete, long suffix including the requested text on the
      // current work, never a shared opening or a different episode.
      const min=Math.max(10,Math.ceil(exact.length*.6),Math.ceil(label.length*.6))
      if(label.length<min||!pageTitle.includes(label))return false
      const needle=filmName(options.keyword)
      let length=0
      while(length<Math.min(exact.length,label.length)&&exact.at(-1-length)===label.at(-1-length))length++
      const suffix=length>=min&&needle&&exact.slice(-length).includes(needle)&&
        !/第[\d零一二三四五六七八九十百]+[集话話]|\b(?:ep|episode|part)\s*\d/i.test(options.parent.title+' '+text(h))
      return (exact.includes(label)||suffix)&&
        h.getClientRects().length&&h.checkVisibility({opacityProperty:true,visibilityProperty:true})&&
        !h.closest(unrelated+',a,form,header,nav,'+tiles)
    })
    if(!delayedPlayer&&exact&&(pageTitle.includes(exact)||matchingHeadline)){
      const slots=all(document,'[data-type="video" i][data-id]:has(.jw-error .jw-icon-container)')
        .filter(el=>inFrame(el)&&el.closest('main,article,.article,.content')&&
          !el.closest(unrelated+','+tiles+',aside,form,a[href],'+protectedMedia))
      if(slots.length===1){
        const episode=s=>s.match(/第[\d零一二三四五六七八九十百]+[集话話]|\b(?:ep|episode|part)\s*\d+/i)?.[0].toLowerCase()||''
        delayedPlayer=episode(options.parent.title)===episode(document.title)
      }
      // A video application can publish a shorter canonical slug
      // before hydration. Require the same secure address, a matching
      // media ID and title. Open the original work URL only.
      const id=location.pathname.match(/^\/media\/[^/]+\/([\w-]{6,50})\/?$/i)?.[1]
      // Some public catalogues leave the native player container empty
      // until opened in a foreground view. Without sharing metadata, the
      // visible heading, title, URL label and single stage must all agree.
      // Only retry the current page. Never construct an embed URL from an ID.
      if(!delayedPlayer&&id&&location.protocol==='https:'&&!location.search&&!location.hash&&
         exact.length>=6&&pageTitle.startsWith(exact)&&(heading||!document.querySelector('h1'))&&
         !document.querySelector('meta[property^="og:"],iframe,form[action*="login" i],[data-login-required],'+
           '[data-consent],[data-captcha],[data-trial],.login-mask,.trial-tip,.restricted,.teaser,.subscribe-overlay')){
        const titleKey=s=>clean(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
        let slug=''
        try{slug=titleKey(decodeURIComponent(location.pathname.split('/')[2]))}catch{}
        // Accept a secondary heading only if the page has no primary title.
        // It must share the player's landmark and identify this exact work.
        const primaryTitle=!!document.querySelector('h1')
        const headlines=all(document,primaryTitle?'h1':'h2').filter(h=>h.getClientRects().length&&
          h.checkVisibility({opacityProperty:true,visibilityProperty:true})&&!h.closest(hiddenMedia+','+unrelated+',a,nav'))
        const stages=all(document,'main [id*="player" i][class*="player" i],article [id*="player" i][class*="player" i],'+
          '[role=main] [id*="player" i][class*="player" i]').filter(el=>inFrame(el)&&
          !el.closest(unrelated+',a,nav,button,[data-ad],[data-sponsored],.recommend,.related,.preview'))
        const title=titleKey(options.parent.title)
        const landmark='main,article,[role=main]'
        const matches=headlines.filter(h=>titleKey(h.innerText)===title &&
          (primaryTitle || h.closest(landmark) && h.closest(landmark)===stages[0]?.closest(landmark) &&
            !h.closest('button,form,.preview,.card,'+tiles)))
        if(slug===title&&matches.length===1&&(!primaryTitle||headlines.length===1)&&
           stages.length===1&&!stages[0].childElementCount&&!text(stages[0])&&
           stages[0].clientWidth>=innerWidth*.5&&stages[0].clientHeight>=innerHeight*.35)delayedPlayer=true
      }
      if(!delayedPlayer&&id&&location.protocol==='https:'&&!location.search&&!location.hash&&
          exact.length>=4&&pageTitle.includes(exact)&&!document.querySelector('form[action*="login"],iframe[src]')&&
          (!document.querySelector('h1')||heading)&&
          document.querySelector('meta[property="og:type"][content^="video"]')&&
          document.querySelector('meta[property="og:image"]')){
        const meta=key=>document.querySelector('meta[property="og:'+key+'"]')?.content||''
        const canonical=url(meta('url'),true)
        const address=canonical&&new URL(canonical)
        const title=filmName(meta('title'))
        if(address&&address.origin===location.origin&&!address.search&&!address.hash&&
           /^\/media\/[^/]+\/[\w-]+\/?$/i.test(address.pathname)&&
           address.pathname.split('/').filter(Boolean).at(-1)===id&&!redirect(address)&&
           canonical===url(meta('video:secure_url'),true)&&title.includes(exact)&&
           filmName(document.title).includes(title))delayedPlayer=true
      }
    }
  }
  const episodePath = /^\/[a-z]{1,10}\/\d{3,16}\/\d{3,16}\.s?html?$/i
  function detailRecord() {
    if (!detail) {
      const gate = accessPanel()
      if (gate) return gate
    }
    const item = record(document, null, location.href, true)
    const title = filmName(options.parent?.title || item.title)
    const entry = entries.find(v => title && filmName(v.name) === title) || (entries.length === 1 && entries[0])
    enrich(item, entry)
    retainEmbedHost(item)
    // A same-document app can mount its player only after a user gesture.
    const videoView = options.parent?.url === current && mediaRoute.test(location.pathname) && !browseRoute(new URL(current)) &&
      (filmId(new URL(current)) || identifier(new URL(current)) || /\/[^/]+\/[^/]+/.test(location.pathname)) &&
      document.querySelector('[class*="video" i][class*="container" i],.video-player,[data-player],meta[property="og:type"][content^="video"]')
    // An episode page may mount the video only when opened in the actual
    // player. Keep the published page, never infer a stream from its IDs.
    const pendingEpisode = resolvePlayer && detail && auto && !custom.card && !custom.link && options.parent?.url &&
      episodePath.test(location.pathname) && !browseRoute(new URL(current)) &&
      new URL(options.parent.url).origin === location.origin && new URL(options.parent.url).pathname === location.pathname &&
      !document.querySelector(protectedMedia + ',.age-gate,.captcha-container,dialog[open],[aria-modal=true]') &&
      all(document,'[id$="-player-wrap" i],#player-wrap,[id$="-player-container" i],#player-container').filter(el=>{
        const ratio=el.clientWidth/el.clientHeight
        return el.clientWidth>=400 && el.clientHeight>=220 && ratio>1.1 && ratio<2.6 &&
          el.checkVisibility({opacityProperty:true,visibilityProperty:true}) &&
          el.parentElement?.closest('[class*="player-video" i],[class*="video-player" i],[data-player]') &&
          !el.closest(unrelated+','+tiles+',aside,a,header,[inert],[aria-hidden=true],.teaser,[data-trailer]')
      }).length===1
    // Some full-size players start as a poster. Require recognisable
    // controls inside a single dedicated player, never a blank div, a
    // list of thumbnails or a related widget. Use the work page itself.
    const staged = publicDetail && !item.streams.length && !document.querySelector('audio,video') &&
      !!document.querySelector('h1') &&
      all(document,'.player.xgplayer:has(xg-poster),.xgplayer:has(xg-start),.video-box:has(.player-box),.video_box:has(.player-box)')
        .filter(el=>inFrame(el) && !el.closest(unrelated+','+tiles+',a[href],'+protectedMedia) &&
          (el.matches('.xgplayer') && el.querySelector('xg-start,xg-poster.xgplayer-poster') ||
           el.querySelector('.player-box .video-player') && el.querySelector('.video-play-btn img'))).length===1
    if (!item.accessNote && !item.streams.length && (primary || staged || delayedPlayer || pendingEpisode || resolvePlayer && (videoView || playPath.test(location.pathname) && !browseRoute(new URL(current)))))
      item.streams.push({url: current, name: '播放页', type: 'page'})
    if ((entry || item.streams.length) && !item.contentTypes.includes('视频')) item.contentTypes.unshift('视频')
    return item
  }
  const term = clean(options.keyword)
  const pageUrl = new URL(current)
  const queryMatches = !detail && !options.recent && !!term &&
    [...pageUrl.searchParams].some(([name,v]) => /^(?:q|s|wd|k|kw|keywords?|query|term|search|word)$/i.test(name) && clean(v) === term)
  const verifiedQuery = !detail && !options.recent && !!term &&
    (queryMatches ||
     pageUrl.pathname.split('/').some(v => {
       try { return clean(decodeURIComponent(v)) === term } catch { return false }
     })) && (queryMatches && (searchRoute.test(pageUrl.pathname) || document.querySelector('.search-results,[data-search-results],.result-list')) ||
     all(document,'h1,h2,[role=heading]').some(h => {
       const title = text(h)
       return !h.closest(unrelated) && title.length < 160 && title.includes(term) &&
         /搜索|搜尋|结果|結果|检索|検索|검색|search|results/i.test(title)
     }) || searchRoute.test(pageUrl.pathname) &&
       all(document,'input[type=search],[role=search] input,[class*="search" i] input').some(input =>
         input.getClientRects().length && clean(input.value) === term))
  // A path-based search can match a cast member or a tag absent from every
  // poster caption. Require an exact term segment after the search route,
  // a title echo, and a repeated grid of video posters. Don't promote a
  // generic home feed, a conflicting query string or adjacent recommendations.
  const posterResult = '.post:has(figure a[href] img),.video-card:has(a[href] img),.video-item:has(a[href] img)'
  // A visible, echoed query plus a repeated grid of timed video articles
  // is stronger evidence than a bare query parameter on a home feed.
  const videoGrid = 'article[class*="video" i]:has(a[href] img)'
  const echoedGrid = queryMatches && ![...pageUrl.searchParams].some(([key,v]) =>
    /^(?:q|s|wd|k|kw|keywords?|query|term|search|word)$/i.test(key) && clean(v) !== term) &&
    !/未找到|没有找到|暂无结果|没有结果|no results|nothing found/i.test(document.title+' '+text(document.querySelector('h1,.no-results,.empty-results'))) && !custom.card && !custom.link && clean(document.title).includes(term) &&
    all(document,'form input').some(e=>['search','text'].includes(e.type) && e.getClientRects().length && clean(e.value) === term) &&
    all(document,videoGrid).filter(e=>!e.closest(unrelated) && /\d{1,3}:\d\d/.test(text(e))).length >= 2
  const pathResult = !detail && !options.recent && !!term && !custom.card && !custom.link &&
    (online || enabled.has('cards')) && clean(document.title).includes(term) &&
    ![...pageUrl.searchParams].some(([k,v]) => /^(?:q|s|wd|k|kw|keywords?|query|term|search|word)$/i.test(k) && clean(v) !== term) &&
    pageUrl.pathname.split('/').some((part,i,parts) => {
      try {
        return clean(decodeURIComponent(part)) === term && parts.slice(0,i).some(segment =>
          /(?:^|[_.-])(?:search|find|query|results?|vodsearch)(?:[_.-]|$)/i.test(segment))
      } catch { return false }
    }) && all(document,posterResult).filter(el=>!el.closest(unrelated)).length >= 2
  const next = detail ? '' : nextPage()
  const items = [], seen = new Set()
  function collect(root) {
    if (items.length >= 500 || root.closest(pager + ',.breadcrumb,.breadcrumbs,body > header,.site-header,[role=banner],.nav-menu,.nav-menu-item,.menu-item,.drop-content-items,.grid-more,' + unrelated) || omit(root)) return
    const links = custom.link || linkSelector
    const anchors = root.matches(links) ? [root] : all(root, links)
    // A single outer article can contain a grid of independent works.
    // Never associate one title with every Play link in that grid.
    if(auto && online && !detail && !Object.values(custom).some(Boolean) && anchors.length>=3 &&
       !root.querySelector('video,iframe') && root.matches('article,.card,.item,.search-result')) {
      const groups=new Map()
      for(const a of anchors.slice(0,600)){
        if(!a.matches('a[href]') || !a.querySelector('img') || !a.parentElement.matches('[class*="grid" i],[role=list]') ||
           a.closest(unrelated+','+protectedMedia+',form,nav,header,footer,aside,[hidden],[aria-hidden=true],[inert],[download]') ||
           !a.getClientRects().length || !a.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue
        const address=url(a.getAttribute('href'),true)
        if(!address || address===current)continue
        const u=new URL(address)
        if(!playPath.test(u.pathname) || redirect(u) || browseRoute(u) || !clean(a.querySelector('img').alt||a.title||text(a)))continue
        let group=groups.get(a.parentElement)
        if(!group)groups.set(a.parentElement,group=new Map())
        group.set(address,a)
      }
      let split=false
      for(const group of groups.values())if(group.size>=3){
        split=true
        for(const link of group.values())collect(link)
      }
      if(split)return
    }
    const priority = a => a.matches('.title,.name,.subject,.xst,.detail,.title a,.subject a,h2 a,h3 a,h4 a,.name a') ? 2 :
      a.querySelector('img') || a.title ? 1 : 0
    let href = '', link = null
    for (const a of anchors.sort((a, b) => priority(b) - priority(a))) {
      if (omit(a) || a.closest(pager + ',' + unrelated)) continue
      const path = [a.getAttribute('href'),a.dataset.href,a.dataset.url,a.dataset.link].map(v=>url(v,true)).find(v=>v && v!==current)
      if (!path || path === next || path === current) continue
      const candidate = new URL(path)
      if (redirect(candidate) || /\/(?:signup|users|profile|star|download)(?:[/?#]|$)/i.test(candidate.pathname) ||
          !custom.link && browseRoute(candidate)) continue
      link = a
      href = path
      break
    }
    if (href && seen.has(href)) return
    if (href && !custom.card && !custom.link && !root.querySelector('img')) {
      const u = new URL(href)
      if (!u.search && !u.hash && /^\/(?:index(?:\.html?)?|(?:vodtype|arttype|label|type|channel)\/[^/]*)?\/?$/i.test(u.pathname)) return
    }
    const item = record(root, link, href || location.href, false)
    if (!item.title || (!href && !item.magnets.length && !item.shares.length && !item.streams.length && !item.torrents?.length)) return
    const key = href || item.magnets[0]?.uri || item.shares[0]?.url || item.streams[0]?.url || item.torrents?.[0]
    if (seen.has(key)) return
    if (href && (item.cover || item.lazyPoster) && !custom.card &&
        (echoedGrid && root.matches(videoGrid) && item.duration && !root.closest('.trending,.featured,.suggestions') &&
          all(root,'a[href]:has(img)').some(a=>a.href===href) ||
         verifiedQuery && (root.matches('.video-card,.video-item,[itemtype$="/VideoObject"],[itemtype$="/Movie"]') ||
         workRoute(new URL(href))) || pathResult && root.matches(posterResult) &&
          !root.closest('.suggestions,.featured,.trending,[data-sponsored]') &&
          all(root,'a[href]:has(img)').some(a=>a.href===href)))
      item.searchHit = true
    seen.add(key)
    items.push(item)
  }
  // A SPA often retains the home page title. Only accept a highlighted,
  // visible local navigation item pointing back to the current category.
  function selectedChannel() {
    return all(document,'nav a[href],[role=navigation] a[href],li a[href]').some(a => {
      if (a.textContent.trim() !== term || a.origin !== location.origin || a.pathname !== location.pathname ||
          a.username || a.password || a.hash || a.closest(unwanted+',dialog,footer,[hidden],[aria-hidden=true]') ||
          !a.getClientRects().length || !a.checkVisibility({opacityProperty:true,visibilityProperty:true})) return false
      const active = el => el && (el.matches('[aria-current=page],[aria-selected=true]') ||
        [...el.classList].some(c => /(?:^|[-_])(?:active|selected|current)$/i.test(c)))
      return (active(a) || active(a.closest('li'))) && a.search === location.search
    })
  }
  // One numerical collection and a second, per-video ID. Require a
  // matching visible heading and independently labelled timed thumbnails.
  // Never treat the collection page itself as a playable recording.
  if(options.channel===current&&auto&&online&&term&&!Object.values(custom).some(Boolean)&&
     /^\?(?:c|cat|collection|series|channel|playlist)=\d{1,12}$/i.test(pageUrl.search)){
    const rows=new Map(),[key,value]=[...pageUrl.searchParams][0]
    const visible=el=>el?.getClientRects().length&&el.checkVisibility({opacityProperty:true,visibilityProperty:true})&&
      !el.closest(unrelated+','+protectedMedia+',nav,header,footer,form,dialog,aside,[download],[inert],[hidden],[aria-hidden=true]')
    const match=el=>visible(el)&&text(el).length<=180&&filmName(text(el)).includes(filmName(term))
    if(filmName(term)&&all(document,'h1,h2,[role=heading]').some(match)){
      for(const anchor of all(document,'td .video-title a[href]').slice(0,240)){
        if(rows.size>=60)break
        if(!match(anchor)||anchor.querySelector('img')||anchor.hash||anchor.username||anchor.password)continue
        const cell=anchor.closest('td'),address=url(anchor.getAttribute('href'),true)
        const art=all(cell,'a[href]:has(img)').filter(visible)
        if(!address||art.length!==1||art[0].href!==address||rows.has(address))continue
        const u=new URL(address),id=[...u.searchParams.keys()].find(k=>/^(?:v|vid|video|id)$/i.test(k))
        if(!id||u.searchParams.size!==2||u.searchParams.get(key)!==value||!/^\d{1,16}$/.test(u.searchParams.get(id))||
           !mediaRoute.test(u.pathname)||redirect(u)||browseRoute(u))continue
        const duration=all(cell,'.length,.duration,.runtime,[class*="video-time"]').find(el=>
          visible(el)&&/^(?:\d{1,2}:)?\d{1,3}:[0-5]\d$/.test(text(el)))
        if(!duration)continue
        const row=record(art[0],art[0],address,false)
        if(!(row.cover||row.lazyPoster)||row.accessNote||row.needsLogin||row.streams.length||
           row.magnets.length||row.shares.length||row.torrents?.length)continue
        rows.set(address,{...row,title:text(anchor),duration:text(duration),videoProbe:true})
      }
    }
    return {items:rows.size>=2?[...rows.values()]:[],next:''}
  }
  if (options.channel && options.channel === current && auto && online && term && !custom.card && !custom.link &&
      (clean(document.title).includes(term) || all(document,'h1,[aria-current=page]').some(el=>text(el)===term) || selectedChannel())) {
    const rows = new Map()
    for (const a of all(document,'a[href]:has(img)')) {
      if (rows.size >= 160) break
      if (a.closest(unrelated + ',header,form,dialog,[download],[hidden],[data-advertisement],.trending,.suggestions')) continue
      const address = url(a.getAttribute('href'),true)
      if (!address || address === current || rows.has(address)) continue
      const u = new URL(address)
      // A series ID followed by a particular episode ID, not an album index.
      const part = episodePath.test(u.pathname) &&
        a.getClientRects().length && a.checkVisibility({opacityProperty:true,visibilityProperty:true}) &&
        !a.closest('[inert],[aria-hidden=true],.teaser,[data-trailer]') &&
        (a.title || a.querySelector('img').alt) && !/[?&](?:auth|access_token|session|url|redirect)=/i.test(u.search)
      if (redirect(u) || browseRoute(u) || !(part || /^\/v\/[\w-]{4,150}={0,2}(?:\.s?html?)?\/?$/i.test(u.pathname) ||
          workRoute(u) && (filmId(u) || identifier(u)))) continue
      const card = a.closest('li,article,[class*="-item"],[class*="-card"]')
      const cell = card && all(card,'a[href]:has(img)').every(b=>b.href===a.href) ? card : a
      const caption = clean(a.title || a.querySelector('img').alt ||
        all(cell,'a[href]').find(b=>b.href===a.href && text(b))?.textContent)
      if (!caption || caption.length>180 || /预告|花絮|试看|广告|推广|预约|trailer|teaser/i.test(caption)) continue
      const row = record(a,a,address,false)
      if (!row.cover && !row.lazyPoster) continue
      row.title=caption
      if (!row.tags.includes(term)) row.tags.push(term)
      rows.set(address,row)
    }
    // A live channel may itself have one mounted main player. Its title,
    // poster and page are a live entry, never used as a film's detail data.
    if (!rows.size && /^\/live\/[\w-]{1,64}\/(?:index\.s?html?)?$/i.test(location.pathname) &&
        !location.search && !location.hash && !document.querySelector('[data-paywall],.paywall,.age-gate,.trial-tip')) {
      const mounted = all(document,'video').filter(v=>!v.loop && v.clientWidth>=320 && v.clientHeight>=180 &&
        !v.closest(unrelated+',a,header,dialog,.video-ad,.ad-playing') &&
        v.closest('#player,.player,[data-player],[class*="player" i],[id*="player" i]'))
      const primary = mounted.filter(v=>v.checkVisibility({opacityProperty:true,visibilityProperty:true}) &&
        (v.currentSrc || v.src || v.srcObject || v.querySelector('source[src]')))
      const caption = clean(document.querySelector('meta[property="og:title"]')?.content || document.title)
      const cover = url(primary[0]?.getAttribute('poster')) || url(document.querySelector('meta[property="og:image"]')?.content)
      const matches=caption.includes(term) && caption.length<=140 &&
        !/预约|预告|花絮|试看|推广|宣传片|trailer|teaser/i.test(caption)
      // On a busy channel the player shell can precede the <video> or its
      // poster. Revisit this document only, never publish an empty shell.
      if (matches && !document.querySelector('dialog[open],[aria-modal=true],[data-login-required],[data-sitekey],.captcha,.ad-playing')) {
        if (mounted.length===1 && !mounted[0].error && (!primary.length || !cover))
          return {items:[],next:'',pendingPlayer:true}
        if (cover && !mounted.length && !document.querySelector('video,audio,iframe[allowfullscreen]')) {
          const shells=all(document,'#player,.player,[data-player],[id$="player" i],[class$="player" i]').filter(el=>
            el.clientWidth>=320 && el.clientHeight>=180 && el.checkVisibility({opacityProperty:true,visibilityProperty:true}) &&
            !el.closest(unrelated+',a,header,dialog,.video-ad,.ad-playing,.preview,.trailer,[inert],[aria-hidden=true]'))
          if (shells.length===1) return {items:[],next:'',pendingPlayer:true}
        }
      }
      if (primary.length===1 && cover && matches) {
        rows.set(current,{title:caption,cover,url:current,code:'',images:[],actors:[],tags:[term,'直播'],thumbnails:{},
          magnets:[],shares:[],related:[],streams:[{url:current,type:'page',name:'频道直播'}]})
      }
    }
    return {items:[...rows.values()],next:''}
  }
  const selector = custom.card || [(online || enabled.has('cards')) && cardSelector, enabled.has('rows') && rowSelector].filter(Boolean).join(',')
  function readCards(selector, scope = document) {
    if (!selector) return
    for (const root of all(scope, selector)) {
      if (!root.querySelector(selector)) collect(root)
    }
  }
  function readStructured() {
    for (const entry of entries) {
      const link = typeof entry.url === 'string' ? url(entry.url, true) : ''
      if (!entry.name || (link && seen.has(link))) continue
      const item = enrich({ url: link || location.href, images: [], thumbnails: {}, actors: [], tags: [], contentTypes:['视频'],
        magnets: [], shares: [], streams: [], related: [] }, entry)
      if (!link && !item.streams.length) continue
      const key = link || item.streams[0].url
      if (!seen.has(key)) { seen.add(key); items.push(item) }
    }
  }
  if (detail) {
    // A result can point at a second list. Read only a matching card there;
    // scanning the whole list as one detail would join different movies.
    if (options.parent?.title) {
      const expected = filmName(options.parent.title)
      const from = new URL(options.parent.url)
      const heading = text(document.querySelector('h1,.movie-title,.video-title'))
      const skip = () => ({items: [{ related: [], magnets: [], shares: [], streams: [], accessNote: '关联页未匹配同一部影片' }], next: ''})
      if (!compatible(from, new URL(current), options.parent.title, heading)) return skip()
      const titleNode = document.querySelector(custom.title || 'h1,.movie-title,.video-title')
      const series = online && !custom.card && findSeriesPanel(titleNode,from)
      if (series) {
        if (series.id !== trailingId(new URL(current)) || trailingId(from) !== series.id ||
            filmName(text(titleNode)) !== expected) return skip()
        seriesRoot = series.root
        return { items: [record(seriesRoot, null, current, true)], next: '' }
      }
      // Download pages often use the same anchor pattern for a footer list
      // of other releases. A known detail container takes precedence.
      const workId = filmId(from)
      const sameSeries = online && !custom.card && workId && all(document,'a[href]').some(a=>{
        const value = !a.closest(unrelated) && url(a.getAttribute('href'),true)
        return value && (a.closest(playLists) || heading && playText.test(text(a))) &&
          playPath.test(new URL(value).pathname) && filmId(new URL(value))===workId
      })
      const reader = all(document,comicBody + ',' + novelBody).some(el => !el.closest(proseNoise) && el.getClientRects().length)
      if (primary || mediaHost || delayedPlayer || detailAction || sameSeries || reader || document.querySelector('#Zoom,#downlist,.movie-txt,.movie .info,a.bigImage'))
        return { items: [detailRecord()], next: '' }
      // A canonical watch page can have no mounted player yet. Its article
      // may wrap the H1 and a shelf of *other* films. Reading that article as
      // a result card would pair this title with the first poster's URL.
      if (online && options.autoRules === true && !related && !options.mixShelf &&
          !Object.values(custom).some(Boolean) && options.parent.url === current &&
          playPath.test(from.pathname) && !browseRoute(from) && titleNode?.matches('h1') &&
          titleNode.closest('article,main') && !titleNode.closest(unrelated + ',a,form,' + excludedSection) &&
          titleNode.checkVisibility({opacityProperty:true,visibilityProperty:true}) &&
          document.querySelector('meta[property="og:type"][content^="video" i]') &&
          all(document,'link[rel=canonical],meta[property="og:url"]').some(e=>url(e.href || e.content,true)===current) &&
          !document.querySelector(playLists + ',' + episodeGroups)) {
        const otherPosters = all(titleNode.closest('article,main'),'a[href]:has(img)').filter(a=>
          a.origin===from.origin && a.pathname!==from.pathname && playPath.test(a.pathname))
        if (otherPosters.length >= 2) {
          // Preserve episode identifiers. A title normalizer which strips
          // episode numbers could turn a different episode into a match.
          const exact = v=>typeof v !== 'string' ? '' : clean(v).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
          const name = exact(options.parent.title)
          const videos = entries.filter(e=>e['@type']==='VideoObject' && exact(e.name)===name)
          const v = videos[0]
          const siblings = new Set(otherPosters.map(a=>a.pathname))
          const linksPoster = value=>{
            const href=typeof value==='string' && url(value,true)
            return href && siblings.has(new URL(href).pathname)
          }
          if (!name || exact(text(titleNode))!==name || videos.length!==1 ||
              v.isAccessibleForFree===false || v.requiresSubscription===true ||
              v.url && (typeof v.url!=='string' || url(v.url)!==current && v.url!==v.contentUrl) ||
              [v.embedUrl,v.contentUrl].flat().some(linksPoster) ||
              document.querySelector(protectedMedia + ',.age-gate,[data-age-gate],.captcha-container,dialog[open]') ||
              all(document,'[role=dialog],[aria-modal=true],input[type=password],[data-consent]')
                .some(el=>el.getClientRects().length && el.checkVisibility({opacityProperty:true,visibilityProperty:true}))) return skip()
          const work = record(document,null,current,true)
          // Use the declared media of this unique work only, never links
          // found while reading article metadata or nested recommendations.
          work.streams = []
          work.related = []
          enrich(work,{...v,video:[]})
          return {items:[work],next:''}
        }
      }
      const nested = custom.card || cardSelector
      if (document.querySelector(nested)) readCards(nested)
      if (online && !items.length && entries.length > 1) readStructured()
      const hit = items.find(row => expected && filmName(row.title) === expected &&
        compatible(from, new URL(row.url), options.parent.title, row.title))
      if (hit && (hit.url !== current || items.length > 1)) {
        if (hit.url !== current) hit.related = unique([hit.url, ...hit.related])
        return { items: [hit], next: '' }
      }
      if (items.length > 1 && !hit && !items.every(row => playText.test(row.title))) return skip()
    }
    return { items: [detailRecord()], next: '' }
  }
  // A video results tab can sit among hot searches, ads and other media.
  // Require URL confirmation plus a matching card or a typed result list with a matching form.
  const keywordLink = 'a[href]:is([data-keyword],[data-query],[data-search-term])'
  const videoCard = '[data-track-item-type="video"],[data-item-type="video"],[itemtype$="/VideoObject"]'
  const typedResults = all(document,'.search-results,[class$="-search-results"],[data-search-results]')
    .find(el => !el.closest(unrelated) && el.querySelector(videoCard))
  const results = typedResults ||
    document.querySelector('.result-list.is-video,.video-results,[data-results="video"]') ||
    all(document,'.search-results,.result-list,.results,[role=feed]').find(el=>el.querySelector(keywordLink))
  if (!options.recent && !custom.card && !custom.link && (online || enabled.has('cards')) &&
      results && document.querySelector('form[role=search],form input[type=search]') &&
      (results === typedResults || results.querySelector(keywordLink) || document.querySelector('.search-tabs'))) {
    const term = clean(options.keyword)
    const page = new URL(current)
    const verified = term && ([...page.searchParams.values()].some(v => clean(v) === term) ||
      page.pathname.split('/').some(v => {
        try { return clean(decodeURIComponent(v)) === term } catch { return false }
      }))
    const structured = results === typedResults
    const formTerms = all(document,'form input[type=search],form[role=search] input[name]')
      .filter(input => ['text','search'].includes(input.type)).map(input=>clean(input.value)).filter(Boolean)
    const echoedQuery = structured && formTerms.includes(term)
    const rows = structured ? videoCard : selector
    for (const card of all(results, rows)) {
      if (card.querySelector(rows)) continue
      if (card.matches('[data-nosnippet],[data-ad],[data-sponsored]') || card.closest(unrelated)) continue
      const link = card.querySelector(keywordLink)
      const echo = link && (link.dataset.keyword || link.dataset.query || link.dataset.searchTerm)
      if (!link && !card.querySelector('h2,h3,h4,.title,[class$="__title"]')) continue
      const before = items.length
      collect(card)
      if (items.length > before && (structured || echo)) {
        // Empty search boxes may be placeholders. A different non-empty
        // value is evidence that the page is showing a different query.
        const match = echo ? clean(echo) === term && url(link.getAttribute('href'), true) === items.at(-1).url :
          echoedQuery || (verifiedQuery && items.at(-1).searchHit && !formTerms.length)
        if (verified && match) items.at(-1).searchHit = true
        else delete items.at(-1).searchHit
      }
    }
    if (structured && !items.length) readCards(selector, results)
    const stats = text(document.querySelector('.search-main h2,.search-results h2')).match(/第\s*(\d+)\s*\/\s*(\d+)\s*页/)
    return { items, next: items.length ? next : '', ...(stats ? {currentPage:+stats[1], totalPages:+stats[2]} : pageStats()) }
  }
  if (!custom.card && document.querySelector('a.bigImage,.movie .info,meta[property="og:type"][content="video.movie"]')) {
    return { items: [detailRecord()], next: '' }
  }
  if (options.recent && !options.mixShelf) {
    const sections = all(document, '#latest,.latest,.latest-updates,.recent-updates,#recent,[data-section="latest"]')
    for (const header of all(document, '.stui-pannel_hd,.myui-panel_hd')) {
      if (/最新|最近更新|今日更新/.test(text(header)) && header.nextElementSibling) sections.push(header.nextElementSibling)
    }
    for (const section of sections) readCards(selector, section)
  }
  if (!items.length) readCards(selector)
  // A search result may have a duration-only thumbnail and a separate
  // heading, both linking to the same media detail. Keep them together.
  if(verifiedQuery && auto && online && !Object.values(custom).some(Boolean)){
    const selector='[class*="media-card" i],.media-result,[class$="-media-result-item" i]'
    for(const root of all(document,selector).slice(0,250)){
      if(items.length>=500 || !root.getClientRects().length || root.closest(unrelated+','+protectedMedia+
          ',[hidden],[inert],[aria-hidden=true],form,nav,header,footer,dialog') ||
          !root.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue
      const links=all(root,'a[href]')
      if(links.length!==2 || links.some(a=>a.closest(unrelated+',button,[hidden],[inert],[download]')))continue
      const poster=links.find(a=>a.querySelector('img'))
      const label=links.find(a=>a!==poster && (a.querySelector('h2,h3,h4')||a.closest('h2,h3,h4')))
      const address=poster&&url(poster.getAttribute('href'),true)
      if(!label||!address||seen.has(address)||address===current||address===next||
         url(label.getAttribute('href'),true)!==address||text(label).length<3||text(label).length>200)continue
      const u=new URL(address)
      if(redirect(u)||browseRoute(u)||!/(?:^|\/)(?:media|videos?)\/[^/]+\/[\w-]{3,}\/?$/i.test(u.pathname))continue
      const row=record(root,label,address,false)
      if(!row.title||(!row.cover&&!row.lazyPoster)||row.accessNote)continue
      row.title=text(label)
      if(!row.streams.length)row.videoProbe=true
      seen.add(address)
      items.push(row)
    }
  }
  // Card layouts often link the poster and its running time together,
  // with the caption in a sibling. Identify repeated works, not a whole
  // results container, a clock in an article or a suggested sidebar.
  if (options.autoRules === true && online && !Object.values(custom).some(Boolean) &&
      (!items.length || verifiedQuery || auto && enabled.has('catalog'))) {
    const candidates = new Map()
    const skip = unrelated + ',' + pager + ',header,dialog,form,[download],[hidden],[inert],[aria-hidden=true],.trending,.featured,.suggestions,.teaser,[data-trailer]'
    const timer = /^(?:(?:\d{1,2}):)?\d{1,3}:[0-5]\d$/
    const label = el => {
      const value = clean(el)
      return value && value.length <= 200 && !timer.test(value) &&
        !/^(?:播放|视频|封面|图片|高清|标清|预览|详情|更多|加载中|play|poster|video|thumbnail|image|watch|more|HD|UHD|[0-9]+p)$/i.test(value) ? value : ''
    }
    // Some portals put the poster, duration and heading in distinct links.
    // Keep the work URL only. Its detail page still has to supply a player.
    const displayed = el => el?.getClientRects().length &&
      el.checkVisibility({opacityProperty:true,visibilityProperty:true})
    const videoChannel = /视频|影像|点播|录像|影片|\b(?:video|film|clip)s?\b/i.test(document.title) ||
      mediaRoute.test(location.pathname)
    const marker = '.play,.play-btn,.play-icon,[class*="-play-icon" i],[class*="video-play" i],[class*="icon-play" i],[aria-label="播放"],[aria-label="play" i]'
    const captionFor = (a,u,media) => {
      if (!a.querySelector('img') || a.closest(protectedMedia) || a.querySelector('button,[role=button],iframe,video,[download],'+unwanted)) return
      // Require a stable work path and local media evidence. A date, a
      // "news" class, a shared parent grid or the search term alone isn't enough.
      const id = filmId(u) || identifier(u) || /\/[\w-]{6,160}(?:\.s?html?)?\/?$/i.test(u.pathname)
      if (!id || /\/(?:users?|profiles?|authors?|download|login|albums?|tags?|about)(?:\/|$)/i.test(u.pathname)) return
      const timed = el => all(el,'[class*="duration" i],.length,.runtime,.video-time,[data-duration]')
        .find(v=>!v.closest('time[datetime],.date,.published,[itemprop=datePublished]') && timer.test(text(v)) && displayed(v))
      const explicit = a.matches('[class*="video-title" i],[class*="video-link" i]') || a.closest('[class*="video-list" i],[class^="video-item-" i]')
      const badge = a.querySelector(marker)
      const painted = displayed(badge)
      if (badge && !painted || !(media || videoChannel || explicit || painted)) return
      const image = a.querySelector('img')
      const alt = label(image.alt) || label(a.title)
      const duration = timed(a)
      const line = first(a, titleSelector + ',p,[class*="caption" i]')
      const title = displayed(line) && label(text(line))
      if (title && (painted || explicit && (duration || videoChannel && a.querySelector('h2,h3,h4')) || media && alt === title))
        return {title,duration:text(duration)}
      // Only cross one small card, never the parent of a list or a carousel.
      let cell = a.parentElement
      for (let i=0; cell && i<3; i++,cell=cell.parentElement) {
        if (cell.matches('body,section,main,ul,ol,nav') || cell.childElementCount>7 ||
            cell.querySelector('form,button,[download],iframe,video,'+unwanted)) break
        const links = all(cell,'a[href]')
        if (links.length>3 || links.some(v=>url(v.getAttribute('href'),true)!==u.href)) break
        const partner = links.find(v=>v!==a && !v.closest(skip) && displayed(v) && label(text(v)))
        if (!partner) continue
        const caption = label(text(partner))
        const clock = timed(cell)
        // A repeated cover link paired with a same-work title can also
        // have a third metadata link. Don't read its publication clock
        // as running time; use an explicit duration or leave it blank.
        const pair = videoChannel && (
          partner.matches('[class$="-title" i],.title') && a.matches('[class$="-cover" i],.cover') ||
          cell.matches('li') && cell.querySelector('.date') && timer.test(text(cell.querySelector('.time')))
        )
        if (pair || painted || media && (caption===alt || partner.closest('h2,h3,h4,.title')) ||
            clock && (videoChannel || explicit) || videoChannel && caption===alt && cell.matches('li,article,[class*="item" i]'))
          return {title:caption,duration:text(clock)}
        break
      }
    }
    for (const a of all(document,'a[href]:has(img),a[href]:has(figure),a[href]:has([class*="duration" i])').slice(0,600)) {
      if (candidates.size >= 160) break
      const address = url(a.getAttribute('href'), true)
      if (!address || current === address || next === address || candidates.has(address) || seen.has(address) || a.closest(skip)) continue
      const u = new URL(address)
      if (redirect(u) || browseRoute(u) || /[?&](?:auth|token|access_token|session|next|return|target)=/i.test(u.search)) continue
      const media = mediaRoute.test(u.pathname) || /^\/v\/?$/i.test(u.pathname) && identifier(u)
      const shortWork = /^\/(?:[a-z]|detail|show|clip|shorts?)\/[\w-]{5,150}(?:\.s?html?)?\/?$/i.test(u.pathname)
      if (!a.getClientRects().length || !a.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue
      const tile = captionFor(a,u,media)
      if (!media && !shortWork && !tile) continue
      const duration = all(a,'time,span,em,i,div,strong,b,small').slice(0,48)
        .filter(e=>!e.matches('time[datetime]') && !e.closest('time[datetime],.date,.published,[itemprop=datePublished]'))
        .map(text).find(t=>timer.test(t))
      // A small play badge on a poster may be the only video marker.
      // Confirm the caption links to the same work in the same compact row.
      // A publication time by itself never counts as the duration of a work.
      let caption = tile?.title || ''
      if (!duration && a.querySelector('img') && a.querySelector('[class*="-play" i],[class*="play-icon" i],[aria-label="播放" i],[aria-label="play" i]')) {
        const cell = a.parentElement
        if (cell && cell.matches('li,article,[class*="item" i]') && cell.childElementCount<=6 &&
            all(cell,'a[href]').length<=5 && !cell.querySelector('form,[download]')) {
          const heading = all(cell,'h2 a[href],h3 a[href],h4 a[href],.title a[href]')
            .find(t=>t!==a && t.href===address && !t.closest(skip) && t.getClientRects().length)
          if (heading && heading.checkVisibility({opacityProperty:true,visibilityProperty:true}))
            caption=label(text(heading))
        }
      }
      // Some video tiles omit a timer. Require a real work identifier,
      // poster, named heading and playback badge in the same visible link.
      if (!duration && !caption && media && (filmId(u) || identifier(u)) && a.querySelector('img') &&
          !a.querySelector('a,form,button,[role=button],iframe,video,[download],.ad,[data-ad]')) {
        const badge = a.querySelector('[class*="videoPlay" i],[class*="video-play" i],[class*="play-icon" i],[aria-label="播放"],[aria-label="play" i]')
        const heading = a.querySelector(titleSelector + ',[class*="videoTitle" i]')
        if (badge && heading && badge !== heading && [badge,heading].every(el => el.getClientRects().length &&
            !el.closest('[hidden],[inert]') && el.checkVisibility({opacityProperty:true,visibilityProperty:true})))
          caption = label(text(heading))
      }
      if (!duration && !caption) continue
      let title = caption || label(a.title) || label(text(first(a,titleSelector + ',[class*="title" i]'))) ||
        label(a.querySelector('img')?.alt) || label(a.getAttribute('aria-label'))
      if (!title || term && !title.toLowerCase().includes(term.toLowerCase())) {
        const lines = (a.innerText || '').split(/\r?\n/).map(label).filter(Boolean)
        const matching = term && lines.find(t=>t.toLowerCase().includes(term.toLowerCase()))
        title = matching || title || lines[0]
      }
      if (!title) {
        let cell = a.parentElement
        for (let hop=0; cell && hop<3; hop++,cell=cell.parentElement) {
          if (cell.matches('body,main,section') || cell.childElementCount>9 || all(cell,'a[href]').length>5) break
          const other = all(cell,'a[href]').find(b=>b!==a && b.href===a.href && !b.closest(skip) && label(text(b)))
          if (other) { title=label(text(other)); break }
        }
      }
      if (!title || /预告|花絮|广告|推广|预约|trailer|teaser/i.test(title)) continue
      if (!tile && !media && !a.closest('[class*="video" i],[class*="news" i],[class*="item" i]') && !a.querySelector('[class*="duration" i]')) continue
      candidates.set(address,{a,title,duration:duration || tile?.duration,media})
    }
    if (candidates.size >= 2) for (const [href,{a,title,duration,media}] of candidates) {
      if (items.length >= 500) break
      const row=record(a,a,href,false)
      // Hide generic site marks. A verified, timed search hit can use
      // its own detail-page poster when the list image is a placeholder.
      if (!row.cover && !row.lazyPoster) {
        if (!(verifiedQuery && media && duration && a.querySelector('img') &&
            title.toLowerCase().includes(term.toLowerCase()))) continue
        row.lazyPoster=true
      }
      row.title=title
      if (duration) row.duration=duration
      if (verifiedQuery && media) row.searchHit=true
      items.push(row)
      seen.add(href)
    }
  }
  if ((!items.length || verifiedQuery) && (online || enabled.has('cards')) && !custom.card && !custom.link) {
    // A poster link and a separate heading often point at the same work.
    // Group them before the loose anchor fallback loses the title or cover.
    // A whole grid must never become a single record.
    const posters = imageSelector + ',' + posterShell + ',[class*="-photos"],[class*="-poster"]'
    for (const title of all(document,'a.title[href],.title a[href],h2 a[href],h3 a[href],h4 a[href],h5 a[href]')) {
      if (items.length >= 500) break
      const address = url(title.getAttribute('href'),true)
      if (!address || seen.has(address) || !text(title) || title.closest(pager + ',' + unrelated)) continue
      const target = new URL(address)
      if (!workRoute(target) && !trailingId(target) && !identifier(target)) continue
      let cell = title.parentElement
      for (let depth=0; cell && depth<3; depth++,cell=cell.parentElement) {
        if (cell.matches('body,main,section,nav,header,footer') || cell.childElementCount > 16) break
        const links = all(cell,'a[href]')
        if (links.some(a=>a.href!==title.href)) break
        if (links.some(a=>a!==title && a.querySelector(posters))) {
          collect(cell)
          break
        }
      }
    }
  }
  // A short watch URL can omit the word "video". Only take a public
  // poster within a video result tile, never a channel, user or carousel.
  if (verifiedQuery && online && !custom.card && !custom.link) {
    for (const a of all(document,'a[href]:has(img[alt])')) {
      if (items.length >= 500) break
      const href = url(a.getAttribute('href'),true)
      if (!href || seen.has(href) || !/^\/v\/[a-z0-9_-]{3,100}\/?$/i.test(new URL(href).pathname) ||
          !a.closest('[class*="video" i],li') || a.closest(unrelated + ',.trending,.featured,.suggestions') ||
          !clean(a.querySelector('img[alt]')?.alt) || !a.getClientRects().length ||
          !a.closest('[class*="video" i]') && !/\d{1,3}:\d\d/.test(text(a))) continue
      collect(a)
    }
  }
  if (verifiedQuery && (online || enabled.has('cards')) && !custom.card && !custom.link) {
    // A single grid can mix styled items with plain image links. A matching
    // search URL and a work route let us keep results matched by author or tag.
    for (const a of all(document, 'a[href]:has(img),a[href]:has(' + posterShell + ')')) {
      if (items.length >= 500) break
      const address = url(a.getAttribute('href'), true)
      if (!address || seen.has(address)) continue
      const target = new URL(address)
      if (!workRoute(target) || browseRoute(target)) continue
      const cell = a.parentElement
      const grouped = cell && !cell.matches('body,main,section') && text(cell) &&
        all(cell,'a[href]').every(b => b.href === a.href)
      // A lazy framework may not have inserted an img for offscreen
      // works yet. Require a second, matching text link in the same cell.
      if (!a.querySelector('img') && (!grouped || !all(cell,'a[href]').some(b=>b!==a && text(b)))) continue
      collect(grouped ? cell : a)
    }
  }
  if (!items.length && online && !custom.card && !custom.link) {
    // Repeated grid cells with separate poster and text links. Require a
    // media route and exactly one distinct work in each cell.
    for (const a of all(document,'a[href]:has(img)')) {
      const cell = a.parentElement
      if (!cell || cell.parentElement?.children.length < 2 || !cell.matches('[class*="cell" i],[role=gridcell],li') ||
          !/\/(?:video|movie|film|vodplay|voddetail|watch)s?(?:[./_-]|$)/i.test(new URL(a.href).pathname) ||
          !text(cell) || all(cell,'a[href]').some(b=>b.href!==a.href)) continue
      collect(cell)
    }
  }
  // Some grids use sibling anchors for the artwork and caption. A lazy
  // image can be a sibling of both, or still absent. Require repeated,
  // unambiguous work cells rather than treating the whole grid as a film.
  if ((options.recent || verifiedQuery) && !items.length && !custom.card && !custom.link &&
      (online || enabled.has('cards'))) {
    const cells = new Map()
    for (const a of all(document,'a[href]')) {
      const cell = a.parentElement
      if (!cell || cell.matches('nav,header,footer,main,body,aside,section') ||
          cell.childElementCount > 6 || cell.closest(pager + ',' + unrelated) ||
          !text(a) || text(a).length > 320 || !a.getClientRects().length) continue
      const href = url(a.getAttribute('href'),true)
      if (!href || href === current || cells.has(href)) continue
      const u = new URL(href)
      if (!workRoute(u) || !identifier(u) || browseRoute(u) || redirect(u)) continue
      const pair = all(cell,'a[href]')
      if (pair.length !== 2 || !pair.every(b=>b.href===href) ||
          !pair.some(b=>b!==a&&!text(b)) || cell.querySelector('form,iframe,video,[download]')) continue
      cells.set(href,cell)
      if (cells.size>=500) break
    }
    if (cells.size>=2) for (const root of cells.values()) collect(root)
  }
  if (!items.length && online && !custom.card && !custom.link) {
    // Unclassed tiles often have a muted hover preview next to the poster.
    for (const a of all(document,'a[href]:has(img):has(video)')) {
      if (clean(a.title || a.querySelector('img')?.alt || text(a))) collect(a)
    }
  }
  // A single work may have a separate cover and a "watch now" sibling.
  // Require one poster, the very same work ID and a local player route.
  if (verifiedQuery && auto && online && !custom.card && !custom.link && items.length) {
    const byUrl = new Map(items.map(row=>[row.url,row]))
    for (const link of all(document,'a[href]')) {
      if (!playText.test(text(link)) || link.closest(unrelated + ',' + protectedMedia + ',[download]') ||
          !link.getClientRects().length) continue
      const address = url(link.getAttribute('href'),true)
      if (!address) continue
      const target = new URL(address)
      const id = filmId(target)
      if (!id || !playPath.test(target.pathname) || redirect(target) || browseRoute(target)) continue
      let node = link.parentElement
      for (let depth=0; node && depth<3; depth++,node=node.parentElement) {
        if (node.matches('body,main,nav,section,aside,header,footer')) break
        const posters = all(node,'a[href]:has(img)')
        if (!posters.length) continue
        if (posters.length !== 1 || posters[0].closest(unrelated)) break
        const row = byUrl.get(url(posters[0].getAttribute('href'),true))
        if (row && row.searchHit && !row.accessNote && !row.streams.length && filmId(new URL(row.url)) === id &&
            compatible(new URL(row.url),target,row.title,text(link))) {
          const player = onlineSources(link,row.url,row.title).find(s=>s.url===address)
          if (player) {
            row.streams.push(player)
            row.related = unique([address,...(row.related || [])])
          }
        }
        break
      }
    }
  }
  // Poster grids sometimes share a single outer .card. A channel printed
  // inside a poster is a property of that work, not of the whole grid.
  if (auto && online && enabled.has('catalog') && term && !Object.values(custom).some(Boolean)) {
    const byUrl = new Map(items.map(row=>[row.url,row]))
    for (const badge of all(document,channelBadge)) {
      if (text(badge)!==term || badge.childElementCount || !badge.getClientRects().length ||
          !badge.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue
      const a = badge.closest('a[href]')
      if (!a || !a.querySelector('img') || !clean(a.title || a.querySelector('img').alt) ||
          a.closest(unrelated+',nav,header,footer,form,button,dialog,aside,[hidden],[inert],[download],'+protectedMedia) ||
          a.querySelector('a[href],button,iframe,video') || omit(a)) continue
      const href = url(a.getAttribute('href'),true)
      if (!href || href===current || href===next) continue
      const target = new URL(href)
      if (redirect(target) || browseRoute(target) || searchRoute.test(target.pathname) ||
          !workRoute(target) && !/\/[\w-]{5,}(?:\.s?html?)?\/?$/i.test(target.pathname)) continue
      const before = items.length
      if (!seen.has(href)) collect(a)
      if (items.length>before) {
        const row=items.at(-1)
        if (!row.streams.length) row.videoProbe=true
        byUrl.set(href,row)
      } else {
        const row=byUrl.get(href)
        if (row && metadata(a,false).tags.includes(term)) row.tags=unique([...row.tags,term])
      }
    }
  }
  // Search selectors often describe a different layout than the site home.
  // Retry only the list with the built-in selectors, retaining the same
  // templates and the configured detail parser for subsequent requests.
  if (!items.length && options.recent && (custom.card || custom.link))
    return inspectPage({...options, selectors: {}}, {platform, shares: shareRules})
  if (!items.length && online && entries.length > 1) readStructured()
  if (!items.length && (!custom.card || options.recent) && (online || enabled.has('cards') || enabled.has('rows') || custom.link)) {
    for (const anchor of all(document, custom.link || 'main a[href],.container a[href],#content a[href],.results a[href],body > a[href]')) {
      const title = clean(anchor.title || anchor.querySelector('img')?.alt || text(anchor))
      const path = anchor.getAttribute('href') || ''
      if (!custom.link && !codeFrom(title) && !/\/(?:movie|film|video|view|detail|subject|voddetail|torrent|thread|post|watch)s?[-/.?]/i.test(path) &&
          !(online && (playPath.test(path) || /\.(?:m3u8|mp4|m4v|mkv|webm)(?:[?#]|$)/i.test(path))) &&
          !(title && options.keyword && title.toLowerCase().includes(String(options.keyword).toLowerCase()))) continue
      collect(anchor)
    }
  }
  if (!items.length && !custom.card && !options.mixShelf) {
    const page = detailRecord()
    if (page.magnets.length || page.shares.length || page.streams.length || page.torrents?.length) items.push(page)
  }
  // Some grids put the link OUTSIDE the video item. Require the link
  // itself to carry the requested title, a stable work address and
  // visible video markup. It remains a probe until detail resolution.
  if (auto && online && enabled.has('catalog') && !options.mixShelf && term.length>=2 &&
      !Object.values(custom).some(Boolean) && !items.some(r=>r.streams?.length&&r.title?.toLowerCase().includes(term.toLowerCase()))) {
    const known=new Map(items.map(row=>[row.url,row]))
    const outer='a[href]:has(> .video-item,> .video-card,> [itemtype$="/VideoObject"])'
    const skip=unrelated+','+protectedMedia+','+pager+',header,nav,form,button,dialog,[aria-hidden=true],[hidden],[inert],[download]'
    for (const a of all(document,outer).slice(0,80)) {
      if (!text(a).toLowerCase().includes(term.toLowerCase()) || text(a).length>160 ||
          a.closest(skip) || a.querySelector('a[href],button,iframe,form') ||
          !a.getClientRects().length || !a.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue
      const address=url(a.getAttribute('href'),true)
      if (!address || address===current || address===next) continue
      const u=new URL(address)
      if (redirect(u)||browseRoute(u)||u.search||u.hash||!filmId(u)&&!workRoute(u)) continue
      if (!seen.has(address)) {
        const before=items.length
        collect(a)
        if(items.length>before)known.set(address,items.at(-1))
      }
      const row=known.get(address)
      if (row && !row.streams.length && !row.magnets.length && !row.shares.length && !row.torrents?.length) row.videoProbe=true
    }
  }
  // A search route may use a nonstandard query field and highlight matches
  // in a repeated list of dated text links. Treat these as hints only. A
  // plain article must not turn into a video card, even while loading.
  const textRoute = auto && online && enabled.has('catalog') && !options.mixShelf &&
    term.length>=2 && !items.length && !Object.values(custom).some(Boolean) &&
    searchRoute.test(pageUrl.pathname) && [...pageUrl.searchParams].length===1 &&
    [...pageUrl.searchParams].some(([k,v])=>/^[a-z][\w-]{0,31}$/i.test(k) && clean(v)===term) && !redirect(new URL('/'+pageUrl.search,location.origin))
  // A submitted form can render its results at a URL without a query string.
  // Only a repeated group of dated, visibly highlighted links may stand in
  // for the echoed keyword. A result still needs a player on its own page.
  const postedIndex = !detail && !options.recent && !options.search && !pageUrl.search && !pageUrl.hash &&
    searchRoute.test(pageUrl.pathname) && /搜索|搜尋|检索|検索|검색|search|results/i.test(document.title)
  const eventLabel=/发布会|会议录像|公开讲座|press conference|webinar|keynote/i
  const eventPage=auto && online && !detail && !pageUrl.search && !pageUrl.hash && !options.search &&
    !options.mixShelf && enabled.has('catalog') && !Object.values(custom).some(Boolean) && term.length>=2
  const strongEvent=eventPage && eventLabel.test(document.title) &&
    /视频直播|视频回放|直播回看|webcast|video replay/i.test(document.body?.innerText||'')
  // Some yearly archives have a generic title. Without a webcast heading
  // require three dated sibling events before queuing any details.
  const eventIndex=strongEvent || eventPage && eventLabel.test(term) && /\/index\.s?html?$/i.test(pageUrl.pathname)
  // Broadcast indexes sometimes identify videos with a play badge, or
  // provide a poster, play overlay and caption for one dated episode.
  const broadcastIndex=eventPage && clean(document.title).toLowerCase().includes(term.toLowerCase()) &&
    /电视|卫视|广电|节目|栏目|broadcast|channel|\btv\b/i.test(document.title)
  // A video channel may publish only dated links, or mix them with a
  // navigation grid. Require a repeated group of matching works. These
  // remain invisible until the same detail page has a playable source.
  if (auto && online && enabled.has('catalog') && !options.mixShelf && !options.search &&
      !pageUrl.hash && !searchRoute.test(pageUrl.pathname) &&
      term.length>=2 && !Object.values(custom).some(Boolean) &&
      (broadcastIndex || eventIndex || /视频|点播|影像|视听|視聽|vid[eé]os?/i.test(clean(document.title)) || mediaRoute.test(pageUrl.pathname)) &&
      !items.some(row=>row.streams?.length)) {
    const groups=new Map(), ignore=unrelated+','+pager+','+protectedMedia+
      ',header,form,button,dialog,[download],[hidden],[inert],[aria-hidden=true],[role=navigation],.menu,.nav,.ranking,.hot-list,.trending'
    const channel=/^(?:短?视频(?:中心|频道|专区)?|点播|影像|微视频|vid[eé]os?(?: gallery)?)(?:[\s|·_:：—-]|$)/i.test(clean(document.title))
    const visible=el=>!el.closest(ignore) && el.getClientRects().length &&
      el.checkVisibility({opacityProperty:true,visibilityProperty:true})
    const mediaBox='[class*="video" i],[id*="video" i]'
    const selector=channel?'div > span > a[href],li > a[href],a[href][title]:has(img[alt])':'a[href][title]:has(img[alt])'
    // Dated course indexes sometimes place the date, title and "view"
    // action in a single poster, or pair a channel backlink with the title.
    // Keep only visible, repeated same-origin works, never the channel link.
    const videoIndex=mediaRoute.test(pageUrl.pathname)
    const videoHeading=/视频|点播|影像|視聽|视听|vid[eé]os?/i.test(clean(document.title))
    const isoDay=/\b20\d\d[-./](?:0?[1-9]|1[0-2])[-./](?:0?[1-9]|[12]\d|3[01])\b/
    for(const cell of all(document,'ul > li,ol > li').slice(0,400)){
      const links=all(cell,'a[href]')
      if(!links.length||links.length>(broadcastIndex?3:2)||cell.parentElement.childElementCount<2||
         cell.closest(ignore)||cell.querySelector('iframe,video,form,button,[download]'))continue
      const a=links.at(-1)
      if(a.closest(ignore)||!visible(a)||!clean(a.innerText).toLowerCase().includes(term.toLowerCase()))continue
      const address=url(a.getAttribute('href'),true)
      if(!address||address===current||address===next)continue
      const u=new URL(address)
      if(u.origin!==location.origin||u.hash||redirect(u))continue
      let label=clean(a.innerText)
      // The image and caption can share a publication URL instead of a
      // section backlink. Only accept a matching dated path or a numbered
      // content route. Do not treat a standalone page parameter as a work.
      const pair=videoHeading&&links.length===2&&u.protocol==='https:'&&
        !links.some(l=>l.hash||l.hasAttribute('onclick'))&&links[0].href===a.href
      const params=pair&&u.search?[...u.searchParams]:[]
      const numbered=!!params.length && /content[\w-]{0,18}(?:\.\w{1,8})?$/i.test(u.pathname) &&
        !searchRoute.test(u.pathname) && !/\/(?:page|catalog|list|tags?|category)\//i.test(u.pathname) && u.pathname!==pageUrl.pathname &&
        params.length<=3 && new Set(params.map(([k])=>k.toLowerCase())).size===params.length &&
        /^\d{4,16}$/.test(u.searchParams.get('id')||'') && params.every(([k,v])=>
          k==='id'||(k==='page'&&v==='1')||
          /^(?:category|channel|class|column|menu|board|type|group|section|node|index|topic|sort|video|parent|site|model)_?id$/i.test(k)&&/^\d{1,12}$/.test(v))
      if(!numbered&&(u.search||browseRoute(u)))continue
      const datedPair=pair&&!u.search&&/\/(20\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))\/[a-z]\1_\d{3,18}\.s?html?$/i.test(u.pathname)
      if(numbered||datedPair){
        const poster=links[0],pic=poster.querySelector('img[src]')
        if(!pic||!visible(poster)||!visible(pic)||clean(poster.innerText)||a.querySelector('img')||
           cell.querySelector('li')||all(cell,'img').length!==1||clean(cell.innerText)!==label||
           cell.parentElement.childElementCount<3||numbered&&clean(pic.alt)!==label||
           datedPair&&(pic.clientWidth<80||pic.clientHeight<40||pic.alt&&clean(pic.alt)!==label))continue
      }else if(links.length===3){
        // Only the last anchor may carry text. The dated poster and all
        // three visible links must identify the same secure work page.
        const date=u.pathname.match(/\/(20\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))\/\d{4,15}\.s?html?$/i)?.[1]
        const pics=all(cell,'img'),pic=pics[0]
        if(!date||u.protocol!=='https:'||pics.length!==1||!visible(pic)||!links[0].contains(pic)||
           !clean(pic.alt).includes(date)||!clean(pic.alt).toLowerCase().includes(term.toLowerCase())||
           clean(cell.innerText)!==label||links.slice(0,2).some(link=>!visible(link)||clean(link.innerText)||
             url(link.getAttribute('href'),true)!==address))continue
      }else if(eventIndex && links.length===1){
        // Yearly video event calendars can use a dated directory with an
        // index file. A dated transcript alone isn't a playback result.
        const date=isoDay.exec(cell.innerText)?.[0].replace(/\D/g,'')
        const base=pageUrl.pathname.replace(/[^/]+$/,'')
        if(!date||date.length!==8||!u.pathname.startsWith(base+date)||
           !/^\d{8,22}\/index\.s?html?$/i.test(u.pathname.slice(base.length))||
           clean(a.title)!==label||!eventLabel.test(label))continue
      }else if(!isoDay.test(cell.innerText)){
        // Poster grids may have neither a date nor an alt label. Only queue
        // repeated, numbered detail pages in an explicit video channel.
        const pics=all(a,'img')
        const broadcastPoster=broadcastIndex && !!a.querySelector('[class*="video" i],[class*="play" i]')
        if((!videoHeading&&!broadcastPoster)||links.length!==1||cell.parentElement.childElementCount<3||
           pics.length!==1||!visible(pics[0])||pics[0].clientWidth<80||pics[0].clientHeight<45||
           !/\/\d{4,16}\.[sj]?html?$/i.test(u.pathname)||clean(cell.innerText)!==label||
           a.title&&clean(a.title)!==label||pics[0].alt&&clean(pics[0].alt)!==label)continue
        label=clean(label.replace(/(?:\.{3}|…+)$/,''))
      }else if(links.length===1){
        if(!videoIndex||!mediaRoute.test(u.pathname)||!/\d{2,}/.test(u.pathname.split('/').pop())||
           !a.querySelector('img')||!visible(a.querySelector('img'))||!isoDay.test(label)||
           !/(?:点击)?查看详情$/.test(label))continue
        label=clean(label.replace(isoDay,'').replace(/(?:点击)?查看详情$/,''))
      }else{
        const badge=links[0]
        if(!videoHeading||!visible(badge)||badge.closest(ignore)||!/(?:视频|点播|录像|videos?)/i.test(text(badge))||
           badge.href!==location.href||!/\/\d{3,}\.s?html?$/i.test(u.pathname)||a.querySelector('img'))continue
      }
      if(label.length<6||label.length>160||!label.toLowerCase().includes(term.toLowerCase()))continue
      const group=cell.parentElement
      if(!groups.has(group))groups.set(group,new Map())
      groups.get(group).set(address,{a:datedPair||numbered?links[0]:a,label})
    }
    const verifiedRows=new Map()
    // A video index may mix a single matching episode with unrelated works.
    // Validate the repeated layout first and filter by the query afterwards.
    // A paired, dated work page must match the visible publication day, not
    // a generic "page" navigation link. Ignore share links around the pair.
    if (videoHeading && eventPage && location.protocol==='https:') {
      const layouts=new Map()
      for(const link of all(document,'li a[title][href],div > a[href]:has([class*="date" i],[class*="time" i],time)').slice(0,400)){
        const href=url(link.getAttribute('href'),true)
        if(!href||href===current||href===next||link.hash||link.search||link.hasAttribute('onclick')||!visible(link))continue
        const u=new URL(href)
        if(redirect(u))continue
        const cell=link.closest('li')
        const box=cell || link
        const group=box.parentElement
        if(!group||group.childElementCount<3||cell&&!group.matches('ul,ol')||
          box.querySelector('iframe,form,button,video,[download]')||box.closest(ignore))continue
        let label=clean(link.innerText),a=link,kind
        const day=u.pathname.match(/^\/(20\d\d)\/((?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))\/[\w-]{0,36}\d{3,12}\/page\.s?html?$/i)
        if(day){
          // An icon-only share list may be nested inside the outer row.
          // Keep both work links on the outer row. Never use a share target.
          if(!cell||!label||clean(link.title)!==label||link.querySelector('img')||
             !all(cell,'time,.date,[class*="time" i],[class*="date" i],span').some(node=>
               node.closest('li')===cell && visible(node) && clean(node.innerText).length<=24 &&
               /(?:^|\D)(20\d\d[-./]\d\d[-./]\d\d)(?!\d)/.exec(node.innerText)?.[1].replace(/\D/g,'')===day[1]+day[2]))continue
          const peers=all(cell,'a[href]')
          const pair=peers.filter(z=>z.href===href)
          if(peers.length>8||pair.length!==2||peers.some(z=>z!==link&&clean(z.innerText)))continue
          a=pair.find(z=>z!==link)
          const pic=a?.querySelector('img[src]')
          if(!pic||a.closest('li')!==cell||!visible(a)||!visible(pic)||a.hasAttribute('onclick')||clean(a.title)!==label||
             pic.alt&&clean(pic.alt)!==label||all(a,'img').length!==1)continue
          kind='paired'
        }else{
          if(box.querySelector('li')||(!datedPost.test(u.pathname)&&!/\/\d{3,12}\/\d{4,16}\.s?html?$/i.test(u.pathname))||browseRoute(u)||
            cell&&all(cell,'a[href]').length!==1)continue
          const pic=link.querySelector('img[src]')
          if(pic){
            if(!cell||link.parentElement!==cell||!visible(pic)||all(link,'img').length!==1||
              clean(link.title)!==label||clean(cell.innerText)!==label||pic.alt&&clean(pic.alt)!==label)continue
            kind='titled'
          }else{
            const dates=all(box,'time,.date,[class*="date" i],[class*="time" i],span')
              .filter(el=>visible(el)&&/^[\s[(【]*20\d\d[./-]\d{1,2}[./-]\d{1,2}[\s\])】]*$/.test(el.innerText))
            if(dates.length!==1||!isoDay.test(dates[0].innerText))continue
            if(link.contains(dates[0]))label=clean(label.replace(clean(dates[0].innerText),''))
            if(clean(link.title)&&clean(link.title)!==label||cell&&!clean(link.title))continue
            kind=cell?'dated':'flat'
          }
        }
        if(label.length<6||label.length>160)continue
        if(!layouts.has(group))layouts.set(group,new Map())
        const kinds=layouts.get(group)
        if(!kinds.has(kind))kinds.set(kind,new Map())
        kinds.get(kind).set(href,{a,label})
      }
      for(const kinds of layouts.values())for(const rows of kinds.values()){
        if(rows.size<3)continue
        for(const [href,row] of rows)if(row.label.toLowerCase().includes(term.toLowerCase()))verifiedRows.set(href,row)
      }
    }
    if(videoHeading&&!pageUrl.search) for (const a of all(document,selector).slice(0,400)) {
      const poster=a.querySelector('img[alt]')
      const label=poster ? clean(poster.alt) : text(a)
      if (label.length<6 || label.length>160 || !label.toLowerCase().includes(term.toLowerCase()) ||
          a.querySelector('form,button,video,iframe') || !visible(a)) continue
      const address=url(a.getAttribute('href'),true)
      if (!address || address===current || address===next) continue
      const u=new URL(address)
      if (u.origin!==location.origin || u.search || u.hash || redirect(u) || browseRoute(u) ||
          !/20\d{2}[-/]?(?:0[1-9]|1[0-2])[-/]?(?:0[1-9]|[12]\d|3[01])/.test(u.pathname) ||
          !/\/[\w-]*\d{4,}[\w-]*\.s?html?$/i.test(u.pathname)) continue
      let group
      if (poster) {
        // Some channels split the poster and title into sibling links.
        // Require the same visible work name, address and repeated layout.
        const box=a.parentElement.parentElement
        if (!box || !a.closest(mediaBox) || clean(a.title)!==label || !visible(poster)) continue
        const peers=all(box,'a[href]')
        if (peers.length!==2) continue
        const caption=peers.find(el=>el!==a)
        if (!caption || !caption.closest(mediaBox) || !visible(caption) || clean(caption.innerText)!==label ||
            url(caption.getAttribute('href'),true)!==address) continue
        group=box.parentElement
      } else {
        if (!channel || clean(a.innerText)!==label) continue
        const row=a.parentElement.matches('li') ? a.parentElement : a.parentElement.parentElement
        if (!row?.parentElement || row.parentElement.childElementCount<2 || row.querySelectorAll('a[href]').length!==1) continue
        group=row.parentElement
      }
      if (!group) continue
      if (!groups.has(group)) groups.set(group,new Map())
      groups.get(group).set(address,{a,label})
    }
    const found=new Map(items.map(row=>[row.url,row]))
    const minimum=eventIndex&&!strongEvent?3:2
    for (const group of groups.values()) if (group.size>=minimum) {
      for(const [address,row] of group)verifiedRows.set(address,row)
    }
    for(const [address,{a,label}] of verifiedRows) {
      if (items.length>=500) break
      const row=found.get(address)||record(a,a,address,false)
      if (row.accessNote || row.needsLogin || row.streams.length || row.magnets.length || row.shares.length || row.torrents?.length) continue
      row.title=label
      row.videoProbe=true
      if (!found.has(address)) {items.push(row);seen.add(address);found.set(address,row)}
    }
  }
  // Text-only channel indexes are hints, not finished results. Only a
  // matching work with a verified player in its detail may reach the feed.
  if (auto && online && enabled.has('catalog') && term.length>=2 &&
      !Object.values(custom).some(Boolean) && !items.length && !options.mixShelf &&
      (postedIndex || textRoute || queryMatches || /视频|点播|影像|录像|\bvideos?\b/i.test(document.title) || mediaRoute.test(pageUrl.pathname))) {
    const hints = new Map(), groups = new Map()
    const exclude = unrelated+','+pager+','+protectedMedia+',header,form,[download],[hidden],[inert],dialog,[aria-hidden=true],.ranking,.trending,.featured,.suggestions'
    const titleLinks = 'li > a[href],li > h3 > a[href],li > h4 > a[href],li > p.title > a[href],li > div.content > a[href][title]'
    const datedItem='div.item,div.result-item,div.search-item,article.search-result,.search-result-item'
    const datedLinks=textRoute?',:is('+datedItem+') a[href]:has(em,mark,strong)':''
    // Long feeds sometimes keep every hidden page between a visible
    // section and its secondary list. Keep the inspection bound and
    // sample both ends, so buried pages cannot consume all 500 slots.
    const labels=all(document,titleLinks+datedLinks)
    const sample=labels.length<=500?labels:[...labels.slice(0,300),...labels.slice(-200)]
    for (const a of sample) {
      if (hints.size>=40) break
      const label=text(a)
      if (label.length<6 || label.length>160 || !label.toLowerCase().includes(term.toLowerCase()) ||
          a.closest(exclude) || a.querySelector('img,video,button,form') || !a.getClientRects().length ||
          !a.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue
      const row = textRoute && a.closest(datedItem)
      // Some engines echo the same emphasis tags in the plain title attribute.
      // Compare plain text only. Never insert or execute returned markup.
      const echoed = clean(a.title?.replace(/<\/?(?:mark|em|strong)>/gi,''))
      const dated = row && echoed===label &&
        all(a,'em,mark,strong').some(el=>text(el).toLowerCase()===term.toLowerCase()) &&
        all(row,'time,.date,[class*="time" i]').some(t=>/20\d\d[-./年]\d{1,2}[-./月]\d{1,2}/.test(text(t)))
      if (row && !dated) continue
      const cell=dated ? row : a.closest('li')
      if (!cell || cell.parentElement?.childElementCount<2 || cell.querySelectorAll('a[href]').length!==1 ||
          a.closest('.hot,.hot-list,.popular,.sidebar,.recommend,.related,nav,aside,footer') ||
          !dated && (textRoute && !queryMatches || queryMatches && !verifiedQuery && !a.parentElement.matches('p.title,h3,h4'))) continue
      if (postedIndex) {
        const visible = v => v.getClientRects().length && v.checkVisibility({opacityProperty:true,visibilityProperty:true}) &&
          !v.closest('[hidden],[inert],[aria-hidden=true]')
        if (a.parentElement!==cell || !cell.parentElement.matches('ul,ol') ||
            !all(a,'em,mark,strong').some(v=>visible(v) && text(v).toLowerCase()===term.toLowerCase()) ||
            !all(cell,'time,.date,[class*="time" i]').some(v=>!a.contains(v) && visible(v) &&
              /20\d\d[-./年]\d{1,2}[-./月]\d{1,2}/.test(text(v))) || clean(a.innerText)!==label) continue
      }
      const address=url(a.getAttribute('href'),true)
      if (!address || address===current || address===next || hints.has(address)) continue
      const u=new URL(address)
      if (u.search || u.hash || redirect(u) || browseRoute(u) ||
          !/\/(?:[\w-]{6,150}|\d{3,})(?:\.s?html?)?\/?$/i.test(u.pathname) ||
          !(mediaRoute.test(u.pathname) || filmId(u) || /\.s?html?$/i.test(u.pathname)) ||
          /\/(?:users?|profile|people|writer|about|download|members?|topics?)(?:\/|$)/i.test(u.pathname)) continue
      hints.set(address,cell)
      if (postedIndex) groups.set(cell.parentElement,(groups.get(cell.parentElement)||0)+1)
    }
    if (hints.size>=2) for (const [address,cell] of hints) {
      if (postedIndex && groups.get(cell.parentElement)<3) continue
      const a=cell.querySelector('a[href]')
      const row=record(a,a,address,false)
      if (postedIndex) row.title=text(a)
      if (!row.title || row.streams.length || row.magnets.length || row.shares.length || row.torrents?.length) continue
      row.videoProbe=true
      items.push(row)
    }
  }
  // A dated content archive often uses separate image and text anchors
  // without alt text. Pair them only in one list item. A date is not
  // evidence of a video. Require an actual detail hit before displaying it.
  if(!detail&&auto&&online&&term&&filmName(term)&&!Object.values(custom).some(Boolean)&&items.length<500&&
     document.querySelector('li a[href*=".htm" i]')){
    const known=new Set(items.map(row=>row.url))
    const usable=e=>e?.getClientRects().length&&e.checkVisibility({opacityProperty:true,visibilityProperty:true})&&
      !e.closest(unrelated+','+protectedMedia+',nav,header,footer,form,dialog,aside,[download],[inert],[hidden],[aria-hidden=true]')
    for(const cell of all(document,'li:has(a[href*=".htm" i] img)').slice(0,400)){
      if(items.length>=500)break
      const links=all(cell,'a[href]')
      if(links.length!==2||cell.parentElement?.childElementCount<2||cell.querySelector('li,form,button,iframe'))continue
      const poster=links.find(a=>a.querySelector('img'))
      const label=links.find(a=>a!==poster)
      if(!poster||!label||label.querySelector('img')||!datedStory.test(label.pathname))continue
      const title=text(label)
      if(title.length<6||title.length>160||!filmName(title).includes(filmName(term))||!usable(label)||!usable(poster))continue
      const address=url(label.getAttribute('href'),true)
      if(!address||known.has(address)||address===current||address===next||label.search||label.hash||
         label.href!==poster.href)continue
      const target=new URL(address)
      if(redirect(target)||browseRoute(target))continue
      const row=record(poster,poster,address,false)
      if(!row.cover&&!row.lazyPoster||row.accessNote||row.needsLogin||row.streams.length||
         row.magnets.length||row.shares.length||row.torrents?.length)continue
      items.push({...row,title,videoProbe:true})
      known.add(address)
    }
  }
  // Course libraries sometimes link the heading to a series, while the
  // thumbnail and its full-row overlay both link to the timed recording.
  // Keep each episode independent, and probe the detail before display.
  if (queryMatches && auto && online && !Object.values(custom).some(Boolean)) {
    const rows=all(document,'li.search-result-item,article.search-result-item,li[data-search-result]').slice(0,250)
    if (rows.length>1) {
      const existing=new Map(items.map(r=>[r.url,r]))
      const visible=e=>e?.getClientRects().length&&e.checkVisibility({opacityProperty:true,visibilityProperty:true})
      for(const box of rows){
        if(!visible(box)||box.closest(unrelated+','+protectedMedia+',nav,header,footer,form,dialog,aside,[inert],[hidden],[aria-hidden=true]'))continue
        const headings=all(box,'h2,h3,h4').filter(visible)
        const title=text(headings[0])
        if(headings.length!==1||title.length<3||title.length>180||!filmName(title).includes(filmName(term)))continue
        const links=all(box,'a[href]')
        if(links.length<2||links.length>4||links.some(el=>el.closest('[download],.ad,[data-ad],[data-sponsored],[inert],button')))continue
        const posters=links.filter(el=>visible(el)&&el.querySelector('img[alt]')&&/^(?:\d{1,2}:)?\d{1,3}:[0-5]\d$/.test(text(el)))
        if(posters.length!==1)continue
        const poster=posters[0],alt=filmName(poster.querySelector('img[alt]').alt)
        const href=url(poster.getAttribute('href'),true)
        if(!href||href===current||href===next||!alt.includes(filmName(title))||
           !links.some(a=>a!==poster&&visible(a)&&url(a.getAttribute('href'),true)===href))continue
        const u=new URL(href)
        if(redirect(u)||browseRoute(u)||u.search||u.hash||u.origin!==location.origin||
           /\/(?:users?|profile|people|author|download|about|login|tags?|category)(?:\/|$)/i.test(u.pathname))continue
        const row=existing.get(href)||record(poster,poster,href,false)
        if(row.accessNote||row.needsLogin||row.magnets.length||row.shares.length||row.torrents?.length)continue
        row.title=title
        row.duration=text(poster)
        if(!row.streams.length)row.videoProbe=true
        if(!existing.has(href)&&items.length<500){existing.set(href,row);items.push(row)}
      }
    }
  }
  // Accessible thumbnail names sometimes include a navigation instruction
  // and a spoken duration. Recover only the exact caption already displayed
  // for the same URL. Preserve episode numbers, manual rules and gate labels.
  if (auto && online && !detail && !Object.values(custom).some(Boolean)) {
    const labels=new Map()
    for (const item of items) {
      if (item.accessNote || item.needsLogin) continue
      const expected=spokenCaption(item.title)
      const address=expected&&url(item.url,true)
      if (address && new URL(address).origin===location.origin)
        labels.set(address,{item,expected})
    }
    if (labels.size) for (const link of all(document,'a[href]').slice(0,1500)) {
      const address=url(link.getAttribute('href'),true)
      const entry=labels.get(address)
      if (!entry || link.closest(unrelated+','+protectedMedia+',nav,form,header,[inert],[hidden],[aria-hidden=true]') ||
          !link.getClientRects().length || !link.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue
      const caption=clean(link.innerText)
      const key=nameKey(caption)
      if (key.length>=4 && caption.length<=180 && caption===text(link) &&
          (entry.expected===key || entry.expected===key+'with')) {
        entry.item.title=caption
        labels.delete(address)
        if (!labels.size) break
      }
    }
  }
  return { items, next, ...(!detail && items.length && pageStats()) }
}

// Serialized separately into an isolated Chromium world. Re-check the live
// page and visible controls after navigation, including on resumed searches.
function advanceOfficialPage({page} = {}, {platform} = {}) {
  const rule = platform?.actionPager, numeric = platform?.numericPager
  if ((!rule&&!numeric) || !Number.isSafeInteger(page) || page < 1 ||
      location.origin !== (numeric ? new URL(platform.search).origin : platform.home) ||
      !new RegExp(platform.searchPath).test(location.pathname)) return false
  const visible = el => el?.getClientRects().length && !el.closest('[hidden],[inert],[aria-hidden=true]') &&
    el.checkVisibility({checkOpacity:true, checkVisibilityCSS:true})
  if ([...document.querySelectorAll('[role=dialog],.login-mask,.login-modal,.captcha-container')].some(visible)) return false
  if (numeric) {
    const buttons=[...document.querySelectorAll(numeric.buttons)].filter(visible)
    const active=buttons.find(el=>el.matches(numeric.active)&&el.closest(numeric.root))
    const current=Number(active?.textContent.trim())
    if (!Number.isSafeInteger(current)||current<1) return false
    if (current===page) return true
    if (current+1!==page) return false
    const advance=buttons.find(el=>el.parentElement===active.parentElement&&el.matches('button')&&
      [el.textContent,el.getAttribute('aria-label')].some(v=>/^(?:下一页|next(?: page)?)$/i.test(v?.trim())))
    if (!advance||advance.closest('[disabled],.disabled,[class*="--disabled"],[aria-disabled=true],a,form,[data-ad],[data-sponsored]'))return false
    advance.click()
    return true
  }
  const pager = [...document.querySelectorAll(rule.root)].find(visible)
  const values = pager?.querySelector(rule.counter)?.textContent.trim().match(/^([1-9]\d{0,3})\s*[\/／]\s*([1-9]\d{0,3})$/)
  if (!values || Number(values[1]) > page || Number(values[2]) < page) return false
  if (Number(values[1]) === page) return true
  const next = pager.querySelector(rule.next)
  if (!next?.matches('div,button') || !visible(next) || next.closest('.disabled,[disabled],[aria-disabled=true],a,form')) return false
  next.click()
  return true
}

// Serialized into an isolated world. Only operate a page's own explicit
// playback control. Never make declarations or accept access conditions.
function revealPlayer(options) {
  const visible = el => el.getClientRects().length && !el.closest('[hidden],[inert],[aria-hidden=true]') &&
    (!el.checkVisibility || el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))
  if (globalThis.__lgRevealed === location.href ||
      [...document.querySelectorAll('dialog[open],[aria-modal=true],[role=dialog],[role=alertdialog],.age-gate,[data-age-gate],.consent,[data-sitekey],input[type=password],[data-paywall],video[src],video source[src]')].some(visible)) return false
  const matches = [...document.querySelectorAll('button,[role=button],.play-btn,.btn-play,[data-action=play]')].filter(el =>
    visible(el) && !el.form && !el.closest('form,a[href],aside,nav,footer,[disabled],[aria-disabled=true],[data-ad],.ad,.ads,[data-sponsored],.recommend,.related,.preview,.trailer,.subscribe,.vip,.paywall,[data-href],[data-url],[target]') &&
    /^(?:立即观看|立即觀看|立即播放|播放正片|播放视频|播放影片|开始播放|開始播放|从头看|從頭看|在线播放|播放|play(?: now| video)?|watch now)$/i.test(
      (el.innerText || el.getAttribute('aria-label') || el.title || '').replace(/^[\s▶►▷]+/,'').trim()))
  // Some player libraries mount their media element on the first play.
  // Only the actual playback surface may start an unlabelled button.
  if (!matches.length && options?.playback && !document.querySelector('video,audio,.login-required,.paywall,[data-drm],.captcha-container,.ad-playing')) {
    // A native disclosure can cover an already declared player. Open only
    // that one disclosure during playback, never during search. Do not
    // click a link, replay its handler or promote the frame's URL.
    const panels = [...document.querySelectorAll('details:not([open])[class*="video-player" i]')].filter(box=>{
      const summary=box.querySelector(':scope > summary')
      const frame=box.querySelector(':scope > iframe[src]')
      if(!summary || !frame || !visible(summary) || summary.offsetWidth<320 || summary.offsetHeight<180 ||
          !summary.querySelector('[class*="video-play" i],[data-action=play]') ||
          !/^(?:|\d{1,3}:\d\d(?::\d\d)?|播放(?:视频)?|play(?: video)?)$/i.test(summary.innerText.trim()) ||
          box.querySelector('a[href],button,form,input,select,textarea,[role=button],[tabindex],[onclick],[data-href],[data-url],[data-ad],[data-trailer]') ||
          box.querySelectorAll('iframe').length!==1 || frame.hasAttribute('srcdoc') ||
          !box.closest('main,article,[role=main]') ||
          box.closest('aside,nav,header,footer,form,a,dialog,.ad,.ads,[data-ad],.related,.recommend,.preview,.trailer,[data-sponsored]'))return false
      try{
        const url=new URL(frame.src)
        return url.protocol==='https:' && !url.username && !url.password && url.href!==location.href &&
          (frame.hasAttribute('allowfullscreen') || frame.matches('[class*="video" i]'))
      }catch{return false}
    })
    if (panels.length===1 && !document.querySelector('iframe:not(details iframe)')) {
      globalThis.__lgRevealed=location.href
      panels[0].open=true
      return true
    }
    const controls = [...document.querySelectorAll('.fp-player .fp-controls .fp-play:not([href])')].filter(el=>{
      const box=el.closest('.fp-player')
      return visible(el) && box.clientWidth>=320 && box.clientHeight>=180 && !el.textContent.trim() &&
        !el.closest('a[href],form,[disabled],[aria-disabled=true],[target],[download],[data-url],[data-href],aside,nav,footer,.ad,.ads,[data-ad],[data-sponsored],.preview,.trailer,.recommend,.related,.subscribe,.vip,.is-playing,.is-paused,.is-ad')
    })
    if (controls.length===1) matches.push(controls[0])
  }
  if (!matches.length || matches.length>2 || (matches.length===2 && matches[0].parentElement!==matches[1].parentElement)) return false
  globalThis.__lgRevealed = location.href
  matches[0].click()
  return true
}

// For a JS paginator require an active numeric marker, a strictly consecutive
// destination and a visible non-form control. A snapshot never clicks.
function actionPagination(target) {
  const visible = el => el?.getClientRects().length && !el.closest('[hidden],[inert],[aria-hidden=true]') &&
    (!el.checkVisibility || el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))
  if ([...document.querySelectorAll('dialog[open],[role=dialog],.age-gate,.captcha-container')].some(visible)) return false
  for (const root of document.querySelectorAll('.pagination,.pager,.paging,.page-nav,.paginator,#pageNum,[class$="-pagination"],[class*="-pagination "],:is(nav,[role=navigation]):is([aria-label*="page" i],[aria-label*="pagination" i],[aria-label*="分页"],[aria-label*="分頁"])')) {
    if (root.closest('aside,.sidebar,.comments,.recommendations,.related,.ad,.ads,[data-ad],[data-sponsored]')) continue
    const marker = root.querySelector('[aria-current=page],[aria-current=true],.current,.active,.selected,.is-active,[class$="-item-active"]')
    const n = Number(marker?.textContent.trim())
    if (!visible(marker) || !Number.isSafeInteger(n) || n < 1 || n > 10000) continue
    const next = [...root.querySelectorAll('button,[role=button]')].find(el => visible(el) &&
      !el.closest('a,form,.disabled,[disabled],[aria-disabled=true],.ad,.ads,[data-ad],[data-href],[data-url]') &&
      [el.textContent,el.getAttribute('aria-label'),el.title].some(v=>v &&
        (v.trim()===String(n+1) || /^(?:下一?[页頁]|next(?: page)?|次へ|[›»→>])\s*[›»→>]*$/i.test(v.trim()))))
    if (target===undefined) return {currentPage:n,...(next&&{nextAction:{page:n+1,generic:true}})}
    if (!next || target!==n+1) return false
    next.click()
    return true
  }
  return false
}

module.exports = { revealPlayer, actionPagination, inspectPage, findChannel, findSearchEntry, advertisedSearch, submitSearch, templates, advanceOfficialPage }
