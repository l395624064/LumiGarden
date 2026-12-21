'use strict';
// Untrusted metadata is text only. Derive the actual destination from the app.
function assetDetails(type,asset,expanded=false){
  const panel=node('details','asset-credits');
  panel.open=expanded;
  const head=node('summary');
  const creators=asset.authors.map(person=>person.name).join('、');
  head.append(node('b','','v'+asset.releaseVersion),node('span','','署名　'+creators));
  const table=node('dl');
  const line=(key,value)=>table.append(node('dt','',key),node('dd','',value));
  line('用途',asset.summary);
  line('打开位置',storeArrival.path(type));
  line('功能',asset.features.join(' · '));
  line('适用范围',asset.usage);
  line('使用条件',asset.requirements.join(' · '));
  line('作者',asset.authors.map(person=>[person.name,person.role,person.homepage].filter(Boolean).join('  /  ')).join('\n'));
  if(asset.tags?.length)line('标签',asset.tags.join(' · '));
  line('包标识',asset.packageId+'　·　需要 LumiGarden '+asset.minAppVersion+' 或更高版本');
  panel.append(head,table,node('small','','署名由作者填写，身份以商城认证为准。'));
  return panel;
}
const exchange=(()=>{
  const labels={sites:'网站库',scenes:'沉浸式观影',skins:'皮肤',playlists:'片单库',charts:'豆瓣热榜卡包',favorites:'网络收藏'};
  const states={new:'新增',same:'重复',conflict:'冲突'};
  function dialog(title,id){
    const el=node('dialog','exchange'),head=node('div','row'),area=node('div','exchange-list');
    el.id=id;
    const h=node('h2','',title);h.id=id+'Title';
    const dismiss=btn('',()=>el.close(),'','close');dismiss.setAttribute('aria-label','关闭');
    head.append(h,dismiss);el.setAttribute('aria-labelledby',h.id);
    const note=node('p','hint'),footer=node('div','row'),status=node('span','hint');
    status.setAttribute('role','status');footer.append(status);el.append(head,note,area,footer);
    document.body.append(el);el.onclose=()=>el.remove();
    return {el,area,note,footer,status};
  }
  function row(name,note){
    const info=node('span','exchange-item');
    info.append(node('strong','',name),node('small','',note));
    return info;
  }
  async function exportDialog(type){
    try{
      const items=await api.exportPackage({op:'list',type});
      if(!items.length)return toast('暂无可导出的'+labels[type]);
      const {el,note,area,footer,status}=dialog('导出'+labels[type],'exportPicker');
      el.dataset.kind=type;
      note.textContent=type==='favorites'?'包含网络链接与提取码。未设置密码时，任何人都能读取。':
        type==='sites'?'仅包含网站和采集方案，不导出登录会话和本机记录。':
        type==='charts'?'仅导出已安装的热榜卡包，保留影片顺序和资料。图片在打开时读取，不包含视频。':
        type==='playlists'?'ZIP 含片单名称、作品链接及展示信息，不含视频、星标或登录凭据。请只分享可公开的作品。':
        type==='skins'?'仅导出皮肤配置和包内图像。':'场景预设需要适配的模型，未安装三维组件时使用固定机位。';
      const filters=node('div','row'),input=node('input');input.type='search';input.placeholder='筛选名称';input.setAttribute('aria-label','筛选导出项');
      const checks=[],selected=()=>checks.filter(b=>b.checked).map(b=>b.value);
      const sync=()=>{
        const n=selected().length;
        status.textContent='已选 '+n+' / '+items.length;
        subset.disabled=!n;
      };
      const all=btn('一键导出全部',()=>save(true),'outline'),subset=btn('导出所选',()=>save(false),'primary');
      all.id='exportEvery';subset.id='exportMarked';footer.append(all,subset);
      const mark=on=>{checks.forEach(b=>{if(!b.parentElement.hidden)b.checked=on;});sync();};
      filters.append(input,btn('全选当前',()=>mark(true)),btn('清空当前',()=>mark(false)));
      const secure=node('label','row'),box=node('input'),pass=node('input'),verify=node('input');
      box.type='checkbox';box.id='zipSetPassword';secure.append(box,'设置 ZIP 密码');
      const fields=node('div','row');
      for(const field of [pass,verify]){field.type='password';field.autocomplete='new-password';field.maxLength=256;}
      pass.placeholder='输入密码';verify.placeholder='再次输入密码';
      pass.setAttribute('aria-label','ZIP 密码');verify.setAttribute('aria-label','确认 ZIP 密码');
      fields.append(pass,verify,node('small','hint','AES-256 · 文件名可见，密码无法找回。跨软件使用建议选英文、数字和符号。'));
      fields.hidden=true;
      box.onchange=()=>{fields.hidden=!box.checked;pass.value=verify.value='';if(box.checked)pass.focus();};
      el.addEventListener('close',()=>{pass.value=verify.value='';});
      area.before(filters,secure,fields);
      for(const item of items){
        const label=node('label','exchange-entry'),box=node('input');
        box.type='checkbox';box.value=item.id;box.onchange=sync;checks.push(box);
        label.append(box,row(item.name,(item.private?'私人 · ':'')+item.note));area.append(label);
      }
      input.oninput=()=>{const term=input.value.trim().toLowerCase();for(const label of area.children)label.hidden=!label.textContent.toLowerCase().includes(term);};
      async function save(every){
        const ids=every?items.map(e=>e.id):selected();
        if(box.checked&&(!pass.value||pass.value!==verify.value)){status.textContent='请输入两次相同的非空密码';return;}
        if(!box.checked&&(type==='favorites'&&protection.enabled||items.some(it=>it.private&&ids.includes(it.id)))&&
           !confirm('导出文件没有密码保护。确认导出这 '+ids.length+' 项？'))return;
        subset.disabled=all.disabled=true;
        try{
          if(await api.exportPackage({type,ids,...(box.checked&&{password:pass.value})})){el.close();toast('已导出 '+ids.length+' 项');}
        }catch(e){status.textContent=errorText(e);faultReports.offer(status,faultReports.zip(e,'LG-ZIP-002'),status.textContent);return;}
        finally{all.disabled=false;subset.disabled=!selected().length;}
      }
      sync();el.showModal();
    }catch(e){faultReports.problem(errorText(e),'LG-ZIP-002');}
  }
  function review({token,items,errors,assets=[]},storeItem,card){
    const {el,note,area,footer,status}=dialog('核对扩展包','packageReview');
    if(items.some(i=>i.type==='favorites'))el.dataset.kind='favorites';
    const count=k=>items.filter(i=>i.status===k).length;
    note.textContent='新增 '+count('new')+'　重复 '+count('same')+'　冲突 '+count('conflict')+'　无效 '+errors.length+'　·　确认前不会写入';
    for(const fail of errors){
      const info=row(fail.name,fail.message);
      faultReports.offer(info,faultReports.zip(fail.message),fail.message);area.append(info);
    }
    const controls=[],byIndex=new Map(assets.map(pkg=>[pkg.index,pkg]));
    for(const item of items){
      const pkg=byIndex.get(item.index);
      if(pkg)area.append(assetDetails(pkg.type,pkg.asset,assets.length===1));
      const entry=node('div','exchange-entry'),tag=node('span','exchange-tag',states[item.status]);
      tag.dataset.kind=item.status;
      const select=node('select');
      if(item.status==='new'){
        select.add(new Option('添加','add'));select.add(new Option('跳过','keep'));
      }else{
        select.add(new Option('保留原版','keep'));select.add(new Option('覆盖','replace'));
      }
      select.setAttribute('aria-label',item.name+'导入方式');
      controls.push(select);
      const old=item.original&&item.original!==item.name?' · 原名 '+item.original:'';
      const delta=item.changes.length?' · 差异 '+item.changes.map(k=>k==='adapter'?'网站适配（保留现有网站设置）':k==='feed'?'动态榜单配置':['playlists','charts'].includes(item.type)?({name:item.type==='charts'?'榜单名':'片单名',items:'作品列表'})[k]||k:k).join('、'):'';
      entry.append(tag,row(item.name,labels[item.type]+' · '+item.note+' · '+item.package+old+delta),select);
      area.append(entry);
    }
    let positions=[];
    const cancel=btn('取消',()=>el.close()),apply=btn('确认导入',()=>{
      // The review rows disappear before the main process writes the package.
      if(!card)positions=controls.map(control=>storeArrival.point(control.closest('.exchange-entry'),area));
      el.close('apply');
    },'primary');
    apply.id='reviewApply';
    if(items.length){
      status.textContent='已有项默认保留原版';
      footer.append(cancel,apply);
    }else footer.append(btn('关闭',()=>el.close('apply'),'outline'));
    return new Promise(resolve=>{
      el.addEventListener('close',async()=>{
        try{
          const result=await api.reviewPackages({token,cancel:el.returnValue!=='apply',choices:controls.map(c=>c.value)});
          if(result){
            const arrivals=storeUi.installed(result);
            playlistUi.update(result);
            if(arrivals.some(r=>r.type==='charts'))chartView.update(result);
            installedPackages(result,!storeItem&&view==='store');
            if(arrivals.some(r=>r.type==='favorites')){
              const page=pages.get('favorites');
              if(page?.items){page.scroll=0;refreshLibraryCards(page);}
            }
            storeArrival.announce(arrivals,card,positions);
            if(view!=='store')toast(result.results.map(r=>r.message).join(' · '));
          }
          resolve(result);
        }catch(e){faultReports.problem(errorText(e),'LG-ZIP-003');resolve(null);}
      },{once:true});
      el.showModal();
    });
  }
  function openGallery(){
    select('store');
    storeUi.open('scenes');
  }
  const sceneBatch=btn('批量导出',()=>exportDialog('scenes'),'outline');
  sceneBatch.id='sceneBatch';
  $('roomHeader').append(sceneBatch);
  function clearProtected(){
    for(const d of document.querySelectorAll('dialog.exchange[data-kind="favorites"][open]'))d.close();
  }
  async function unlockOrReview(result){
    if(!result?.unlock)return review(result);
    const {el,footer,note,status,area}=dialog(result.legacy?'打开旧版加密备份':'输入 ZIP 密码','unlockBackup');
    note.textContent=result.filename+' · 密码仅用于本次解密，随后核对扩展内容。';
    const field=node('input');field.type='password';field.autocomplete='off';field.placeholder='输入密码';field.setAttribute('aria-label','解压密码');field.maxLength=256;
    area.replaceWith(field);
    const {promise,resolve,reject}=Promise.withResolvers();
    let sent=false,done=false;
    el.addEventListener('close',()=>{
      field.value='';
      if(!done)api.packages({unlock:result.unlock,cancel:true}).catch(()=>{}).finally(()=>resolve(null));
    });
    const open=btn('解密并检查',async()=>{
      if(sent)return;
      if(!field.value){status.textContent='请输入密码';field.focus();return;}
      sent=true;open.disabled=true;status.textContent='正在验证…';
      let checked;
      try{
        checked=await api.packages({unlock:result.unlock,password:field.value});
      }catch(e){
        status.textContent=errorText(e);sent=false;open.disabled=false;field.focus();return;
      }finally{field.value='';}
      if(!el.open){
        if(checked?.unlock)await api.packages({unlock:checked.unlock,cancel:true}).catch(()=>{});
        else if(checked?.token)await api.reviewPackages({token:checked.token,cancel:true}).catch(()=>{});
        return;
      }
      done=true;el.close();el.remove();
      if(checked)unlockOrReview(checked).then(resolve,reject);
      else resolve(null);
    },'primary');
    field.onkeydown=e=>{if(e.key==='Enter')open.click();};
    footer.append(btn('取消',()=>el.close(),'outline'),open);el.showModal();field.focus();
    return promise;
  }
  return {exportDialog,review,unlockOrReview,openGallery,clearProtected};
})();

(()=>{
  const area=$('creditPanel');
  area.append(node('h2','','鸣谢'),node('p','hint','感谢参与创作、测试与反馈的朋友。'));
})();
