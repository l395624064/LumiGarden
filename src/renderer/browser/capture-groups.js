'use strict';
// The webpage is a native WebContentsView. Keep the floating tools beside
// its measured bounds so even a full-bleed player cannot obscure the buttons.
(()=>{
  const browser=$('browser'),area=$('browserArea');
  const split=node('div');split.id='captureSplit';
  area.before(split);
  const rail=node('aside'),panel=node('aside'),actions=node('div');
  rail.id='captureRail';rail.setAttribute('aria-label','片单库采集');
  actions.id='captureActions';actions.hidden=true;
  panel.id='capturePanel';panel.hidden=true;panel.setAttribute('aria-labelledby','captureHeading');
  split.append(area,panel,rail);
  let page='',groups=[],selected='',busy=false,epoch=0,creatingFrom='';
  const button=(id,label,ico,fn,cls='')=>{
    const b=btn('',fn,cls,ico);b.id=id;b.title=label;b.append(node('span','',label));
    return b;
  };
  const menu=button('captureMenu','片单库采集','stack',()=>{
    if(!actions.hidden)return closeAll();
    actions.hidden=false;
    menu.setAttribute('aria-expanded','true');
  });
  menu.setAttribute('aria-controls',actions.id);menu.setAttribute('aria-expanded','false');
  menu.append(icon('down'));
  const controls={
    add:button('captureAdd','采集','plus',()=>open('add')),
    manage:button('captureManage','管理','folder',()=>open('manage')),
    create:button('captureNew','建组','cards',()=>open('create'))
  };
  rail.append(menu,actions);
  for(const b of Object.values(controls)){
    actions.append(b);
    b.setAttribute('aria-controls',panel.id);b.setAttribute('aria-pressed','false');
  }
  const title=node('h2');title.id='captureHeading';
  const close=btn('',()=>hide(),'','close');
  close.title='收起侧栏';close.setAttribute('aria-label',close.title);
  const header=node('header','row');header.append(title,close);
  const body=node('div','capture-body'),feedback=node('div','capture-feedback');
  feedback.setAttribute('role','status');panel.append(header,body,feedback);
  function notify(message='',error=false){
    feedback.textContent=message;
    feedback.classList.toggle('capture-error',error);
  }
  function refresh(){
    const visible=privacyHidden===false&&!browser.hidden;
    if(!visible)closeAll();
    rail.hidden=!visible;
  }
  // Hiding private material or leaving the browser discards all renderer
  // copies. The main process also rejects access while privacy mode is on.
  new MutationObserver(refresh).observe($('togglePrivacy'),{attributeFilter:['aria-pressed']});
  new MutationObserver(refresh).observe(browser,{attributeFilter:['hidden']});
  refresh();
  function hide(){
    ++epoch;
    panel.hidden=true;page='';busy=false;body.inert=false;groups=[];
    body.replaceChildren();notify();
    for(const b of Object.values(controls))b.setAttribute('aria-pressed','false');
  }
  function closeAll(){
    hide();actions.hidden=true;menu.setAttribute('aria-expanded','false');
    selected=creatingFrom='';
  }
  window.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||browser.hidden||actions.hidden||document.querySelector('dialog[open]'))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(panel.hidden)closeAll();else hide();
    menu.focus();
  },true);
  function display(key){
    page=key;
    panel.hidden=false;
    for(const [k,b] of Object.entries(controls))b.setAttribute('aria-pressed',String(k===key));
    title.textContent={add:'采集到组',manage:'管理采集组',create:'新建采集组'}[key];
    notify();
  }
  async function open(key){
    if(page===key)return hide();
    if(key==='create')creatingFrom=page;
    hide();display(key);
    if(key==='create'){render();return;}
    await run({op:'list'});
  }
  async function run(request,message=''){
    if(busy)return;
    const stamp=epoch;
    const offset=body.querySelector('#captureList')?.scrollTop||0;
    busy=true;body.inert=true;notify(request.op==='list'?'读取采集组…':'正在保存…');
    try{
      const result=await api.captureGroups(request);
      if(stamp!==epoch)return;
      groups=result.groups;
      if(request.op==='create'){
        selected=groups[0].id;
        display(creatingFrom==='manage'?'manage':'add');
      }
      if(!groups.some(g=>g.id===selected))selected=groups[0]?.id||'';
      render();
      if(request.op!=='create'&&request.op!=='delete'&&body.querySelector('#captureList'))
        body.querySelector('#captureList').scrollTop=offset;
      notify(message);
    }catch(error){
      if(stamp===epoch)notify(errorText(error),true);
    }finally{
      if(stamp===epoch){busy=false;body.inert=false;}
    }
  }
  function newGroup(){
    const form=node('form','capture-create');
    const input=node('input');input.id='captureName';input.maxLength=48;
    input.placeholder='例如  ·  旅行与纪录片';input.autocomplete='off';input.required=true;
    const label=node('label','','组名');label.htmlFor=input.id;
    const create=button('captureCreate','确认','complete',null,'primary');create.type='submit';
    form.append(label,input,create);
    form.onsubmit=event=>{event.preventDefault();run({op:'create',name:input.value},'已建组，点组名即可采集当前页');};
    body.append(form);
    input.focus({preventScroll:true});
  }
  function render(){
    body.replaceChildren();
    if(page==='create')return newGroup();
    const addGroup=btn('新建组',()=>open('create'),'outline','plus');
    if(!groups.length){
      body.append(node('p','capture-help','还没有采集组。先建组，再添加作者页或作品页。'),addGroup);
      return;
    }
    const list=node('div');list.id='captureList';
    if(page==='add'){
      body.append(node('p','capture-help','点一个组名，加入浏览器当前页。仅保存公开页面信息。'),list,addGroup);
      for(const group of groups){
        const b=btn('',()=>run({op:'add',id:group.id,expected:browserUrl},'已加入「'+group.name+'」'),'capture-target','folder');
        b.dataset.group=group.id;
        b.title='采集至「'+group.name+'」';
        b.append(node('span','',group.name),node('small','',group.items.length+' 页'),icon('plus'));
        list.append(b);
      }
      return;
    }
    const group=groups.find(g=>g.id===selected);
    const picker=node('select');picker.id='capturePicker';picker.setAttribute('aria-label','选择采集组');
    for(const g of groups)picker.append(new Option(g.name+' · '+g.items.length+' 页',g.id));
    picker.value=selected;
    picker.onchange=()=>{selected=picker.value;notify();render();};
    const pickRow=node('div','row');pickRow.append(picker,addGroup);
    const tools=node('div','row capture-tools');
    const remove=btn('删组',()=>confirm(tools,'删除「'+group.name+'」及其中 '+group.items.length+' 页？',
      ()=>run({op:'delete',id:group.id},'已删除采集组')),'danger');
    const prompt='使用 LumiGarden 片单库 Skill 读取本机浏览器采集组「'+group.name+'」（组 ID '+group.id+'），将组内作者的公开作品和单个视频合并导出成一个片单库 ZIP。';
    const copy=btn('复制给 AI',async()=>{
      const stamp=epoch;
      try{
        await navigator.clipboard.writeText(prompt);
        if(stamp===epoch)notify('已复制指令，可粘贴给安装了片单库 Skill 的本机 AI。');
      }catch{
        if(stamp!==epoch)return;
        const text=node('textarea');text.readOnly=true;text.value=prompt;
        text.setAttribute('aria-label','复制给 AI 的指令');
        feedback.replaceChildren(text);text.focus();text.select();
      }
    },'outline','papers');
    copy.disabled=!group.items.length;copy.title='复制读取本组的指令，不上传网页或账户资料';
    tools.append(copy,remove);
    body.append(pickRow,tools,list);
    if(!group.items.length)list.append(node('p','capture-help','这个组还没有页面。打开作者页或作品页后，点右边的「采集」。'));
    for(const item of group.items){
      const row=node('article','capture-entry');
      const caption=node('strong','',item.title);caption.title=item.title;
      const address=node('small','',item.url);address.title=item.url;
      const line=node('div','row');
      const move=node('select');move.className='capture-move';
      move.setAttribute('aria-label','移动「'+item.title+'」至其他组');
      move.append(new Option(groups.length===1?'暂无其他组':'移至其他组…',''));
      for(const g of groups)if(g.id!==group.id)move.append(new Option(g.name,g.id));
      move.disabled=groups.length===1;
      move.onchange=()=>{
        const to=move.value;
        move.value='';
        if(to)run({op:'move',id:group.id,to,url:item.url},'已移至「'+groups.find(g=>g.id===to).name+'」');
      };
      line.append(move,btn('移除',()=>confirm(line,'从当前组移除此页？',
        ()=>run({op:'remove',id:group.id,url:item.url},'已移除该页')),'danger capture-remove'));
      row.append(caption,address,line);list.append(row);
    }
  }
  function confirm(row,text,yes){
    const before=[...row.children];
    const label=node('span','capture-confirm',text);
    row.replaceChildren(label,btn('确认',yes,'danger'),btn('取消',()=>row.replaceChildren(...before)));
  }
})();

