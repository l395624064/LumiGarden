'use strict';

// Shared by the collector and results UI. Only project known fields into
// reports. Never serialize a job, original request, or whole card.
const searchReport=(()=>{
  function address(value){
    try{
      const u=new URL(value);
      if(!/^https?:$/.test(u.protocol))return '';
      return u.origin+u.pathname.replace(/\/(?:[A-Za-z0-9_-]{32,}|(?:token|secret|auth|key|session)\/[^/]+)/ig,'/…');
    }catch{return '';}
  }
  function clean(value){
    return String(value||'')
      .replace(/(?:cookie|authorization|set-cookie)\s*[:=][^\r\n]*/gi,'[已隐藏凭证]')
      .replace(/(?:magnet:\?|thunder:\/\/|data:|file:\/\/)\S+/ig,'[已隐藏资源]')
      .replace(/https?:\/\/[^\s"'<>()]+/gi,address)
      .replace(/\b[A-Z]:[\\/][^\r\n]*/gi,'[已隐藏本地路径]')
      .replace(/\b(?:[\w-]*(?:token|session|signature|password|secret|api_key)|sign|key|pwd|auth)\s*[:=]\s*[^,;\s&]+/gi,'[已隐藏]')
      .replace(/\bBearer\s+\S+/gi,'[已隐藏凭证]').trim().slice(0,1600);
  }
  const hints={
    LOGIN:'在网站库确认登录状态，登录后重搜。',
    'HTTP-403':'原站拒绝了请求。点击「检查原站」查看访问条件，确认正常后回到这里重试。',
    VERIFY:'点击「前往验证」，在内置浏览器完成原站验证，再点「验证后重试」。',
    RATE:'站点限制请求频率，请稍后再试。',
    'HTTP-502':'上游服务响应异常，请稍后重试。已获取的作品仍可使用。',
    'HTTP-503':'站点服务暂时不可用。请稍后重试，或在内置浏览器确认该页是否恢复。',
    'HTTP-504':'上游服务响应超时，请稍后重试。已获取的作品仍可使用。',
    TIMEOUT:'检查网络连接、网站响应时间和等待设置。',
    NETWORK:'在内置浏览器打开来源站，检查连接和域名是否可用。',
    CLOSED:'原站已关闭搜索，当前只能按公开首页的作品标题匹配。',
    ACTION:'请通过「需要用户操作」打开原站，完成选择后重试本站。',
    DIRECTORY:'当前页仅发布地址，请由本人核对实际站点，再修改网站入口。',
    SEARCHFAIL:'原站结果加载失败，请稍后重试，不需要修改关键词。',
    ENTRY:'检查搜索地址、关键词占位符和搜索框配置。',
    CONFIG:'检查网站是否启用，以及采集模板和选择器是否合法。',
    PAGE:'检查下一页按钮或分页地址，已显示的结果可继续使用。',
    DETAIL:'检查详情链接和详情页的资源选择器。',
    RELATED:'检查详情页中的下一级资源链接。',
    EMPTY:'未取得条目。请在原站用同一关键词对照，可能确实没有匹配项，也可能列表结构已改变。',
    'NO-RESOURCE':'已读取条目，但没有识别到直链、播放页、磁力或网盘。请核对详情页和关联页模板。',
    UNKNOWN:'请核对原站是否可访问，并对照采集方案检查页面结构。'
  };
  function warning(stage,reason,url){
    const detail=clean(reason?.message||reason)||'没有更多错误说明';
    const http=Number(reason?.status)||Number(detail.match(/HTTP\s*(\d{3})/i)?.[1]);
    const kind=reason?.loginRequired||http===401||/需要登录|请先.+登录|登录后|会话过期/.test(detail)?'LOGIN':
      http===429||/频繁|限流/.test(detail)?'RATE':
      /验证|年龄声明|captcha/i.test(detail)?'VERIFY':
      /原站已关闭.*搜索/.test(detail)?'CLOSED':
      /请在原站操作|需用户选择/.test(detail)?'ACTION':
      http>=400&&http<600?'HTTP-'+http:
      /超时|timed? ?out/i.test(detail)?'TIMEOUT':
      /ERR_|网络|连接失败|fetch failed|DNS/i.test(detail)?'NETWORK':
      /原站为地址发布页/.test(detail)?'DIRECTORY':
      /原站搜索结果加载失败/.test(detail)?'SEARCHFAIL':
      /搜索框|搜索入口|搜索地址/.test(detail)?'ENTRY':
      /配置|采集方案|启用网站|选择器/.test(detail)?'CONFIG':
      /翻页|分页|下一页/.test(detail)?'PAGE':
      stage==='关联资源页'?'RELATED':stage==='详情页'?'DETAIL':
      stage==='资源识别'?'NO-RESOURCE':stage==='结果识别'?'EMPTY':'UNKNOWN';
    return {code:'WARN-'+kind,stage,detail,url:address(url),
      advice:/本人确认年龄声明/.test(detail)?'可点网站项里的「本人确认」，或前往原站自行操作。':hints[kind]||'请检查原站访问权限、链接是否失效或站点是否暂时不可用。'};
  }
  function record(status,item,stage,reason,url){
    const issue=warning(stage,reason,url);
    if(item)(item.warnings??=[]).push(issue);
    const list=status.warnings??=[];
    const prior=list.find(v=>v.code===issue.code&&v.stage===stage&&v.detail===issue.detail);
    if(prior)prior.errors++;
    else list.push({...issue,errors:1});
  }
  function issues(data){
    if(data.stopped)return [];
    const out=[];
    function add(s,w){
      out.push({...w,...(['WARN-VERIFY','WARN-HTTP-403','WARN-ACTION'].includes(w.code)&&s.verifyUrl&&{verifyUrl:s.verifyUrl,siteId:s.siteId}),site:clean(s.site),name:clean(s.name),message:clean(s.message),
        pages:s.pages||0,read:s.read||0,errors:w.errors??s.errors??1});
    }
    if(data.error)add({site:'检索任务'},warning('检索任务',data.error));
    for(const s of data.statuses||[]){
      if(s.warnings?.length){
        for(const w of s.warnings)add(s,w);
      }else if(s.errors||s.loginRequired||s.lastError){
        add(s,warning('站内检索',s.lastError||s.message,s.searchUrl||s.origin));
      }else if(data.final&&!s.read&&!/上限|继续加载/.test(s.message||'')){
        add(s,warning('结果识别',s.message,s.searchUrl||s.origin));
      }
    }
    if(!out.length&&data.final&&!data.items.length)add({site:'检索任务',errors:0},warning('结果识别','没有匹配到可显示的结果'));
    return out;
  }
  return {address,clean,record,issues,warning};
})();
if(typeof module!=='undefined')module.exports=searchReport;
