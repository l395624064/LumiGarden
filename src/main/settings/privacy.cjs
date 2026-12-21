'use strict';

function domain(url){
  if(typeof url!=='string'||!URL.canParse(url))return '';
  return new URL(url).hostname.replace(/^www\./,'').replace(/\.$/,'');
}
// Resolve by stable ID first. Older snapshots can contain only a detail URL.
// Keep the original flag if the corresponding site has since been removed.
function sourceSite(source,sites){
  const id=source.siteId||source.loginSiteId;
  if(id){
    const exact=sites.find(site=>site.id===id);
    if(exact)return exact;
    if(source.private)return;
  }
  const name=source.site||source.name,host=domain(source.url||source.origin);
  const same=sites.filter(site=>{
    const base=domain(site.url);
    return base&&(base===host||host.endsWith('.'+base));
  });
  return same.find(site=>site.name===name)||same.find(site=>site.private)||same[0]||
    (!host&&!id&&name?sites.find(site=>site.name===name):undefined);
}
function mark(row,value){
  if(!!row.private===!!value)return row;
  const result={...row};
  if(value)result.private=true;
  else delete result.private;
  return result;
}
function tagItem(item,sites){
  const sources=item.sources||[];
  if(!sources.length){
    const site=sourceSite(item,sites);
    return site?mark(item,site.private):item;
  }
  let changed=false,known=false;
  const tagged=sources.map(source=>{
    const site=sourceSite(source,sites);
    if(!site)return source;
    known=true;
    const next=mark(source,site.private);
    changed||=next!==source;
    return next;
  });
  const hidden=tagged.some(s=>s.private)||(!known&&item.private);
  return mark(changed?{...item,sources:tagged}:item,hidden);
}
module.exports={tagItem,sourceSite};
