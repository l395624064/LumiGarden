'use strict';

// Run the same decision in the editor and the search process. Keep the saved
// templates intact so switching back to manual restores the original profile.
const siteRules = (() => {
  const base = 'cards rows online links hidden lazy clean'.split(' ');
  const standard = 'cards rows catalog online links hidden lazy clean'.split(' ');
  const native = 'official cards lazy clean'.split(' ');
  const same = (a,b) => a.length===b.length && b.every(k=>a.includes(k));
  const supports = p => !p.templates.some(t=>t==='archive'||t==='peertube');
  function automatic(site,p) {
    if(!supports(p))return false;
    if(typeof p.autoRules==='boolean')return p.autoRules;
    // Match only unchanged factory presets, never a similarly named custom rule.
    if(p.include?.length||p.exclude?.length||Object.values(p.selectors||{}).some(Boolean))return false;
    if(p.name==='官方视频 · 站内搜索' && same(p.templates,native))
      return p.wait===1500 && (!p.search||p.search===site.adapter?.search);
    return p.name==='自动识别' && !p.search && (p.wait??1000)===1000 &&
      (same(p.templates,base)||same(p.templates,standard));
  }
  function resolve(site,p) {
    if(!automatic(site,p))return p;
    const flags = new Set(p.templates);
    for(const key of standard)if(key!=='catalog'||(!p.search&&!flags.has('official')))flags.add(key);
    return {...p,autoRules:true,templates:[...flags]};
  }
  return {standard,automatic,supports,resolve};
})();
if(typeof module!=='undefined')module.exports=siteRules;
