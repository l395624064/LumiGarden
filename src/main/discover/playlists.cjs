'use strict';
// This file also ships in the standalone creation Skill. Keep it dependency-free.
// Only data is shared. A package cannot install adapters, run scripts, or set
// the user's starred/unread state or local ordering.
const unsafe=/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u;
const secrets=/(?:^|[?&#;\s])(?:[\w.-]*token|auth(?:orization)?|auth_key|api[-_]?key|secret|session(?:_?id)?|sid|sessdata|cookie|password|passwd|pwd|ticket|sig(?:n(?:ature)?)?|x-(?:amz|cos|goog)-[\w-]+|q-sign-[\w-]+|w_rid|wssecret)\s*=/i;
function clean(v,max,label){
  if(typeof v!=='string'||!v.trim()||v.length>max||unsafe.test(v))throw Error('片单'+label+'应为 1 至 '+max+' 个纯文本字符');
  return v.trim();
}
function fields(row,names){
  if(!row||Array.isArray(row)||typeof row!=='object'||Object.keys(row).some(key=>!names.includes(key)))
    throw Error('片单或作品的字段不符合片单规范');
}
function playlistURL(value){
  const text=clean(value,4096,'地址');
  const invalid=()=>Error('片单只支持不含登录信息的公网 HTTP(S) 网址');
  if(!/^https?:\/\/[^/]/i.test(text)||text.includes('\\')||!URL.canParse(text))throw invalid();
  const url=new URL(text);
  if(url.username||url.password||url.href.length>4096)throw invalid();
  // Hostnames only. The WHATWG parser also normalizes alternate IPv4 forms.
  const host=url.hostname.replace(/\.$/,'');
  if(!/^(?:[a-z0-9-]{1,63}\.)+[a-z][a-z0-9-]{0,62}$/i.test(host)||
      /\.(?:local|localhost|internal|lan|home|localdomain|home\.arpa|onion)$/i.test(host))throw invalid();
  let query=url.search+url.hash;
  for(let i=0;i<3;i++){
    if(secrets.test(query))throw invalid();
    if(!query.includes('%'))break;
    query=query.replace(/%([a-f0-9]{2})/gi,(_,code)=>String.fromCharCode(parseInt(code,16)));
  }
  return url.href;
}
function playlistHeader({id,name}){
  if(typeof id!=='string'||!/^[a-z0-9][a-z0-9-]{0,79}$/i.test(id))throw Error('片单 ID 必须以字母或数字开头，仅可使用字母、数字和短横线，最长 80 个字符');
  return {id,name:clean(name,100,'名称')};
}
function validatePlaylists(rows){
  if(!Array.isArray(rows)||!rows.length)throw Error('片单库不能为空');
  let count=0;
  return rows.map(row=>{
    fields(row,['id','name','items']);
    const {id,name}=playlistHeader(row);
    if(!Array.isArray(row.items)||!row.items.length)throw Error('片单至少需要一部作品');
    count+=row.items.length;
    if(count>30000)throw Error('每个片单包最多 30000 部作品，请拆分导入');
    const seen=new Set();
    const items=row.items.map(item=>{
      fields(item,['url','title','cover','author','duration']);
      const url=playlistURL(item.url);
      if(seen.has(url))throw Error('同一片单有重复的作品网址，请先去重');
      seen.add(url);
      const cleanItem={url,title:clean(item.title,500,'作品名称')};
      if(item.cover!==undefined)cleanItem.cover=playlistURL(item.cover);
      if(item.author!==undefined)cleanItem.author=clean(item.author,120,'作者');
      if(item.duration!==undefined){
        if(!Number.isFinite(item.duration)||item.duration<0||item.duration>31536000)throw Error('片单时长须为 0 至 31536000 秒');
        cleanItem.duration=item.duration;
      }
      return cleanItem;
    });
    return {id,name,items};
  });
}
module.exports={validatePlaylists,playlistURL,playlistHeader};

