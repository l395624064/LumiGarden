'use strict';
// Shared by the client, offline summary tool and independent upload signer.
const codes={
  'LG-ZIP-001':'扩展包解析或内容校验失败',
  'LG-ZIP-002':'扩展包导出失败',
  'LG-ZIP-003':'扩展包确认或保存失败',
  'LG-ZIP-004':'场景包下载或校验失败',
  'LG-ZIP-005':'场景目录读取或校验失败',
  'LG-ZIP-006':'压缩包损坏或解压失败',
  'LG-ZIP-007':'包内身份登记或摘要校验失败',
  'LG-ZIP-008':'扩展包超过容量限制',
  'LG-ZIP-009':'文件或目录写入失败'
};
const search={
  LOGIN:'需要登录',VERIFY:'站点需要验证',RATE:'请求受限',TIMEOUT:'站点超时',NETWORK:'网络异常',
  ENTRY:'未识别搜索入口',CONFIG:'采集方案异常',PAGE:'列表翻页失败',DETAIL:'详情页抓取失败',
  RELATED:'关联页异常',EMPTY:'未解析出结果','NO-RESOURCE':'未识别到资源','NO-MAGNET':'未找到磁力',
  'NO-STREAM':'未识别到视频',UNKNOWN:'页面抓取或解析异常',HTTP:'网站响应错误'
};
for(const [k,label] of Object.entries(search))codes['LG-WEB-'+k]=label;
for(let n=400;n<600;n++)codes['LG-WEB-HTTP-'+n]='站点响应 HTTP '+n;
for(const [i,stage] of ['场景初始化失败','渲染或图形上下文异常','进入场景失败','三维资源加载失败'].entries()){
  const prefix='LG-3D-00'+(i+1);
  codes[prefix]=stage;
  for(const [model,name] of Object.entries({RAIN:'雨巷橱窗',TOWER:'落日禁区',TRAIN:'晴海列车',COCKPIT:'重装行进'}))
    codes[prefix+'-'+model]=name+' · '+stage;
}
module.exports={codes:Object.freeze(codes)};
