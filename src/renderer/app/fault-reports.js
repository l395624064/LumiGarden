'use strict';
window.faultReports=(()=>{
  function normalize(value,model){
    // Keep the detailed local reason, but use the deployed signer's accepted categories.
    if(value==='WARN-CLOSED')return 'LG-WEB-ENTRY';
    if(value==='WARN-ACTION')return 'LG-WEB-VERIFY';
    if(/^WARN-/.test(value))return value.replace(/^WARN-/,'LG-WEB-');
    if(/^LG-3D-00[1-4]$/.test(value)&&['rain','tower','train','cockpit'].includes(model))return value+'-'+model.toUpperCase();
    return value;
  }
  function zip(error,code='LG-ZIP-001'){
    const text=errorText(error);
    if(/(ENOSPC|EACCES|EPERM|EROFS|写入失败|磁盘空间)/i.test(text))return 'LG-ZIP-009';
    if(/过大|超出.*限制|超过|过多/.test(text))return 'LG-ZIP-008';
    if(/摘要|身份|清单|sha256/i.test(text))return 'LG-ZIP-007';
    if(/损坏|解压|CRC|压缩格式/i.test(text))return 'LG-ZIP-006';
    return code;
  }
  function download(code,detail,status){
    const save=btn('下载日志',async()=>{
      save.disabled=true;status.textContent='';
      try{
        const result=await api.faultReport({op:'save',code:typeof code==='function'?code():code,detail});
        status.textContent=result.canceled?'已取消保存':'日志已保存';
      }catch{status.textContent='保存失败，请选择可写目录并保留 .txt 后缀';}
      finally{save.disabled=false;}
    },'outline');
    save.title='保存 TXT 到本机。分享前请检查搜索词、站点等信息。';
    return save;
  }
  function offer(parent,value,detail){
    const b=btn('本地报告',()=>open(value,undefined,detail),'fault-offer','error');
    parent.append(b);
    return b;
  }
  function open(value,model,detail=''){
    if($('faultDialog'))return;
    const list=Array.isArray(value)?value:[value];
    const codes=[...new Set(list.map(v=>normalize(v,model)))];
    const el=node('dialog','exchange'),title=node('h2','','本地报告');
    title.id='faultTitle';el.id='faultDialog';el.setAttribute('aria-labelledby',title.id);
    const caption=node('p','hint','仅保存在本机，可以复制或下载日志。');
    const payload=node('pre'),label=node('strong'),status=node('span','hint'),select=node('select');
    select.hidden=codes.length<2;
    select.setAttribute('aria-label','选择错误码');
    for(const code of codes)select.add(new Option(code,code));
    const footer=node('div','row'),close=btn('取消',()=>el.close(),'outline');
    const local=node('span','hint');
    local.setAttribute('role','status');
    const save=download(()=>select.value,detail,local);
    save.id='faultDownload';
    const copy=btn('复制报告',async()=>{
      try{await navigator.clipboard.writeText(payload.textContent);status.textContent='已复制本次报告';}
      catch{status.textContent='请手动选择上面的报告文字复制';}
    },'outline');
    let busy=false,serial=0;
payload.id='faultPayload';status.setAttribute('role','status');
    select.onchange=async()=>{
      const own=++serial;
      local.textContent='';
      copy.disabled=true;payload.textContent=label.textContent=status.textContent='';
      try{
        const row=await api.faultReport({op:'preview',code:select.value});
        if(own!==serial)return;
        payload.textContent=row.data;label.textContent=row.label;
        copy.disabled=false;
      }catch{if(own===serial)status.textContent='无法生成报告，请核实错误码';}
    };
    footer.append(close,copy,save);
    el.append(title,select,label,payload,caption,status);
    if(detail)el.append(node('small','hint','本地日志另含异常明细，分享前请核对。'));
    el.append(local,footer);
    el.oncancel=e=>{if(busy)e.preventDefault();};
    el.onclose=()=>{el.remove();resizeBrowser();};
    document.body.append(el);el.showModal();select.onchange();resizeBrowser();close.focus();
  }
  function problem(message,code){
    const el=node('dialog','exchange'),footer=node('div','row');
    footer.append(btn('关闭',()=>el.close(),'outline'));offer(footer,zip(message,code),message);
    el.append(node('h2','','配置处理失败'),node('p','hint',message),footer);
    el.onclose=()=>el.remove();
    document.body.append(el);el.showModal();
  }
  return {open,offer,zip,problem,download};
})();
