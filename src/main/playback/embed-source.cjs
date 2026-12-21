'use strict';
const {officialSite,platformConfig}=require('../search/platforms.cjs');

// Convert a known work page into the platform's own external player. Never
// pass through signed parameters, account data, tracking or redirect URLs.
function embedSource(pageUrl) {
  if (typeof pageUrl !== 'string' || pageUrl.length > 8192 ||
      !/^https?:\/\//i.test(pageUrl) || /[\\\u0000-\u0020]/.test(pageUrl)) return '';
  let page;
  try { page = new URL(pageUrl); } catch { return ''; }
  if (page.username || page.password || page.port) return '';
  const config = platformConfig(officialSite(page));
  const embed = config?.embed;
  if (!Array.isArray(embed?.identifiers) || !config.workHosts?.includes(page.hostname)) return '';
  try {
    const player = new URL(embed.url);
    if (player.protocol !== 'https:' || player.port || player.username || player.password ||
        player.search || player.hash || page.pathname.length > 512) return '';
    for (const {pattern, param, prefix = '', integer} of embed.identifiers) {
      const match = new RegExp(pattern, 'i').exec(page.pathname);
      if (!match?.[1] || match[0] !== page.pathname || !/^[\w-]{1,100}$/.test(match[1])) continue;
      if (integer && !Number.isSafeInteger(Number(match[1]))) return '';
      player.searchParams.set(param, prefix + match[1]);
      const parts = config.partParam ? page.searchParams.getAll(config.partParam) : [];
      if (parts.length > 1 || (parts.length && !/^[1-9]\d{0,4}$/.test(parts[0]))) return '';
      if (parts.length) player.searchParams.set(config.partParam, parts[0]);
      for (const [key, value] of Object.entries(embed.params || {})) player.searchParams.set(key, value);
      return player.href;
    }
  } catch { /* Invalid or unsupported binding. Keep the original work page. */ }
  return '';
}

// Keep the original URI for job validation. Only the web player resolves it
// to the site-owned embed, so an explicit switch back can still work.
function mixPlayer(row) {
  const pages=(row.streams||[]).filter(s=>s.type==='page');
  const registered=pages.find(s=>embedSource(s.url));
  if(registered)return registered.url;
  const explicit=pages.find(s=>{
    try{
      const u=new URL(s.url);
      if(!/^https?:$/.test(u.protocol)||u.username||u.password)return false;
      return s.embedded===true||
        (u.origin===new URL(row.url).origin&&/\/embed(?:[/.]|$)/i.test(u.pathname));
    }catch{return false;}
  });
  return explicit?.url||'';
}

module.exports = { embedSource, mixPlayer };
