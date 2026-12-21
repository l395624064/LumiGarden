// Each activity owns only objects inside the current world. No second renderer,
// video stream, image downloads or independent animation loop.
const {cos,sin,PI}=Math;
function el(parent,tag,cls,text){
  const n=document.createElement(tag);
  n.className='activity-'+cls;
  if(text)n.textContent=text;
  parent.append(n);
  return n;
}
function caption({T,texture},root,w,h,x,y,z,draw){
  const map=texture(512,(c,n)=>{c.canvas.height=Math.round(n*h/w);draw(c,n,c.canvas.height)});
  map.anisotropy=2;
  const label=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  label.position.set(x,y,z);root.add(label);return label;
}
function seatChoice({T,action,scene,box,group,host,move,frame,head,foot,show,exit}){
  const trigger=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,transparent:true,opacity:0});
  const buttons=el(frame,'div','seats');
  const choose=side=>{
    const label=side<0?'左侧靠窗':side>0?'右侧靠窗':'观景台';
    // The eye remains above the backrest and moves in the same carriage coordinates.
    move(side*1.17,side?1.32:1.38,side?1.31:2.65,side*.165,side?.048:0);
    if(side){
      host.dataset.seated=side<0?'left':'right';
      show();head.textContent='晴海线  /  '+label;
      foot.textContent='拖动环顾 · Esc 返回观景台';
      for(const button of buttons.children)button.setAttribute('aria-pressed',String(+button.dataset.side===side));
    }else{delete host.dataset.seated;exit();}
    return side?'已入座 · '+label:'已回到观景台';
  };
  for(const side of [-1,1]){
    const root=group(scene,side*1.173,.646,1.235);
    box(root,trigger,.965,.764,.69,0,0,0);
    action(root,side<0?'左侧入座':'右侧入座',()=>choose(side));
    const b=el(buttons,'button','switch',side<0?'左座':'右座');
    b.dataset.side=String(side);b.onclick=()=>choose(side);
  }
  return {leave(){choose(0)},reset(){delete host.dataset.seated;exit()}};
}

function fortune(tools){
  const {T,scene,cyl,group,ball,box,wood,glow,batch,action,head,foot,show,exit,host}=tools;
  const root=group(scene,2.13,.173,.205),bench=group(root);
  root.rotation.y=-.088;
  const gold=new T.MeshStandardMaterial({color:0xe49847,roughness:.4,metalness:.39,emissive:0x4b2711});
  const amber=new T.MeshBasicMaterial({color:0xffc067}),red=wood(0xab2714),cedar=wood(0x65291c),onyx=wood(0x321820);
  // An old offering box with corner nails, carved feet and a slatted lid.
  box(bench,cedar,.454,.325,.312,0,.207,0,.008);
  for(const s of [-1,1]){
    for(const front of [-1,1]){
      box(bench,onyx,.051,.407,.057,.213*s,.213,.146*front,.006);
      box(bench,gold,.054,.026,.064,.213*s,.042,.146*front);
    }
    for(let j=0;j<5;j++)ball(bench,gold,.008,.008,.005,.211*s,.088+j*.065,.18);
  }
  for(const y of [.069,.344,.42]){
    box(bench,onyx,.52,.033,.364,0,y,0,.008);
    box(bench,gold,.513,.005,.364,0,y+.015,0);
  }
  for(let i=-5;i<=5;i++)box(bench,red,.026,.014,.342,i*.044,.447,0,.003);
  caption(tools,bench,.329,.21,0,.209,.162,(c,w,h)=>{
    c.fillStyle='#842419';c.fillRect(0,0,w,h);
    c.strokeStyle='#ffd288';c.lineWidth=5;c.strokeRect(10,10,w-20,h-20);
    c.fillStyle='#ffdb97';c.font='bold 128px serif';c.textAlign='center';c.fillText('御神签',w/2,190);
    c.font='bold 32px serif';c.fillText('祈  ·  晴  ·  纳  ·  福',w/2,267);
  });
  const pot=group(root,0,.463,.012),shell=group(pot);
  cyl(shell,red,.12,.105,.245,0,.124,0,12);
  cyl(shell,onyx,.105,.105,.004,0,.248,0,16);
  for(const y of [.021,.04,.194,.233])cyl(shell,gold,.109+y*.065,.108+y*.065,.012,0,y,0,12);
  const bamboo=wood(0xeab06d),pale=wood(0xf6d090);
  for(let i=1;i<32;i++){
    const a=i*2.4,r=.016*Math.sqrt(i);
    const wand=group(shell,r*cos(a),.217,r*sin(a));
    wand.rotation.set(r*2.78*sin(a),a,-r*2.78*cos(a));
    const h=.313+.058*cos(i*7.7);
    box(wand,i%2?pale:bamboo,.019,h,.012,0,0,0,.002);
    box(wand,red,.019,h*.127,.013,0,h*.447,0);
  }
  // Woven cord, enamel wishes and small lamps, mounted to the lower sash.
  const garland=group(scene,-.36,.652,-.012);
  const height=x=>-.105+.105*(x/1.948)**2;
  for(let i=0;i<28;i++){
    const x=(i-13.5)*.139;
    box(garland,gold,.142,.008,.008,x,height(x),0).rotation.z=x*.055;
    if(i%2){
      const y=height(x);
      cyl(garland,onyx,.017,.017,.035,x,y-.017,0);
      ball(garland,amber,.02,.026,.02,x,y-.045,0);
    }
  }
  for(const s of [-1,1]){
    ball(garland,gold,.039,.039,.029,1.946*s,0,-.01);
    for(let i=0;i<4;i++){
      const x=s*(.59+i*.341);
      const charm=group(garland,x,height(x),.016);
      charm.rotation.z=s*.115*cos(2*i+s);
      const h=.12+.014*sin(i+2*s);
      box(charm,red,.022,h,.014,0,-h*.5,0);
      box(charm,cedar,.182,.151,.025,0,-h-.048,.006,.009);
      box(charm,i%2?bamboo:pale,.163,.132,.013,0,-h-.048,.019,.004);
      ball(charm,gold,.013,.013,.007,0,-h+.003,.03);
      box(charm,red,.068,.068,.007,0,-h-.055,.032).rotation.z=PI/4;
      ball(charm,gold,.018,.018,.006,0,-h-.055,.038);
    }
  }
  box(garland,onyx,.824,.245,.074,0,-.229,.04,.018);
  box(garland,gold,.795,.216,.044,0,-.229,.068,.012);
  caption(tools,garland,.77,.195,0,-.229,.091,(c,w,h)=>{
    c.fillStyle='#702619';c.fillRect(0,0,w,h);
    c.fillStyle='#ffe2a6';c.textAlign='center';c.font='bold 82px serif';
    c.fillText('✦ 今夜放映 ✦',w/2,93);
  });
  batch(garland);batch(bench);batch(shell);
  const stick=group(pot,0,.22,.004);
  box(stick,pale,.037,.42,.018,0,0,0,.003);
  box(stick,red,.038,.082,.02,0,.164,0);
  const sparkle=glow(stick,0xffae3b,0,.18,.012,.242,0);
  const picks=[['大吉','风来檐下，等候的消息正穿过雨巷。'],['中吉','留一把伞给同路人，回程会多一段故事。'],['小吉','把今天的一件小事做完，明天会更轻松。'],['晴签','雨过天青，适合出门看一场电影。'],['花签','慢走几步，墙角有花为你开。'],['月签','旧事不妨留白，今夜有一盏灯等你。']];
  let active=-1,last=-1;
  function draw(){
    if(active>=0&&active<1.09)return '签筒正在摇动';
    active=0;show();head.textContent='雨巷橱窗  /  摇签中';foot.textContent='听一会儿雨，等一支签';
    delete host.dataset.fortune;
    return '光影杂货铺 · 求一支幸运签';
  }
  action(root,'抽幸运签',draw);
  el(tools.frame,'button','again','再抽一签').onclick=draw;
  return {tick(dt){
    if(active<0)return;
    const t=active+=dt;
    pot.rotation.z=.186*Math.sin(30*t)*(1-T.MathUtils.smoothstep(t,.32,.84));
    const up=T.MathUtils.smoothstep(t,.68,1.084);
    stick.position.y=.22+.211*up;sparkle.material.opacity=.33*up;
    if(t>=1.09){
      active=-1;last=(last+1+Math.floor(Math.random()*(last<0?picks.length:picks.length-1)))%picks.length;
      const [title,text]=picks[last];head.textContent='第 '+(last+1)+' 签   ·   '+title;
      foot.textContent=text;host.dataset.fortune=title;
    }
  },leave(){active=-1;pot.rotation.z=0;stick.position.y=.22;sparkle.material.opacity=0;delete host.dataset.fortune;exit();}};
}

// Four physical enamel stencils on the chamfer walls of the alley. Their
// projected centers drive the viewfinder, so zoom and orbit always agree.
function murals(tools){
  const {T,scene,group,action,head,foot,show,exit,host,camera,canvas,frame}=tools;
  const labels=['猛虎 · 夜行','落日 · 19:07','调频 · 失真','电台 · 双声道'];
  const colors=['#ff8147','#ffd252','#c396ff','#39e6ca'];
  const markers=[],album=new Set(),point=new T.Vector3();
  const dots=el(frame,'div','album');
  const tag=el(host,'div','viewfinder');tag.hidden=true;
  const chip=el(tag,'span','code');
  let current=-1;
  for(let i=0;i<4;i++){
    const angle=i*PI*.5+PI*.25;
    const pivot=group(scene);pivot.rotation.y=angle;
    const sign=group(pivot,(i===0?-1:1)*1.01,2.26,-8.147);
    sign.rotation.z=(i%2?1:-1)*.125;
    const stamp=caption(tools,sign,.706,.706,0,0,0,(c,n)=>{
      c.translate(256,256);c.fillStyle='#211828';c.strokeStyle=colors[i];c.lineWidth=16;
      c.beginPath();c.arc(0,0,223,0,2*PI);c.fill();c.stroke();
      c.fillStyle=colors[i];
      for(let k=0;k<12;k++){
        c.rotate(PI/6);c.fillRect(-6,-220,12,36);
        if(k%3===0)c.fillRect(3,-236,72,13);
      }
      c.font='italic 900 142px monospace';c.textAlign='center';c.fillText('0'+(i+1),0,27);
      c.font='bold 49px monospace';c.fillText(['TIGER','DUSK','TAPE','RADIO'][i],0,104);
    });
    const dot=el(dots,'span','slot','0'+(i+1));
    markers.push({dot,stamp});
    action(stamp,'壁画相机',()=>{if(!host.dataset.activity)return start();return capture(i);});
  }
  // Spent tapes, exposed hubs and handwritten colour strips at the cordon.
  const reels=group(scene),{box,cyl,batch}=tools;
  const shell=new T.MeshStandardMaterial({color:0x292738,roughness:.59,metalness:.23});
  const hub=new T.MeshBasicMaterial({color:0xb18b74});
  const labelColors=[0xf2ad41,0xff5846,0x5eb2b1];
  for(let k=0;k<6;k++){
    const strand=group(reels,2.78*sin(PI/6+k*PI/3),0,2.78*cos(PI/6+k*PI/3));
    strand.rotation.y=k*PI/3+PI/6;
    for(let i=0;i<3+k%3;i++){
      const tape=group(strand,.037*sin(i+k),.021+i*.042,.02*cos(i*5));
      tape.rotation.y=.5*sin(k+2*i);
      box(tape,shell,.29,.041,.157,0,0,0,.004);
      box(tape,labelColors[(k+i)%3],.222,.019,.002,-.009,0,.079);
      box(tape,shell,.04,.021,.004,-.08,0,.079);
      for(const s of [-1,1]){
        cyl(tape,hub,.045,.045,.007,.078*s,.019,0);
        cyl(tape,shell,.025,.025,.008,.078*s,.021,0);
        cyl(tape,hub,.011,.011,.008,.078*s,.022,0,9);
      }
    }
  }
  batch(reels);
  function start(){
    show();canvas.dataset.album=String(album.size);
    tag.hidden=true;current=-1;
    head.textContent='街角采集   /   '+album.size+' · 4';
    foot.textContent='转头寻找墙上的编号 · 点击取景框或按空格拍摄';
    return '佩戴相机 · 收集四处墙绘';
  }
  function capture(i){
    if(i<0)return '先让墙上的编号进入取景框';
    album.add(i);markers[i].dot.classList.add('collected');
    canvas.dataset.album=String(album.size);
    head.textContent=album.size===4?'全收集   /   落日档案':'街角采集   /   '+album.size+' · 4';
    foot.textContent='收录「'+labels[i]+'」'+(album.size===4?' · 四处墙绘已集齐':' · 转头寻找下一处');
    tag.animate([{opacity:1,background:'#fff9'},{opacity:1,background:'transparent'}],{duration:260});
    return '已收录 · '+labels[i];
  }
  return {tick(){
    let nearest=-1,error=Infinity,x,y;
    markers.forEach(({stamp},i)=>{
      stamp.getWorldPosition(point).project(camera);
      if(Math.abs(point.z)>1||Math.abs(point.x)>.92||Math.abs(point.y)>.8)return;
      // In orbit the tower can hide a marker. Test its horizontal clearance
      // with the line segment joining the viewer and the mural.
      const a=camera.matrixWorld.elements,b=stamp.matrixWorld.elements;
      const dx=b[12]-a[12],dz=b[14]-a[14];
      const f=T.MathUtils.clamp(-(a[12]*dx+a[14]*dz)/(dx*dx+dz*dz),0,1);
      if(Math.hypot(a[12]+f*dx,a[14]+f*dz)<1.75)return;
      const d=Math.abs(point.x)+Math.abs(point.y)*.25+(album.has(i)?1:0);
      if(d<error){nearest=i;error=d;x=point.x;y=point.y;}
    });
    current=nearest;tag.hidden=current<0;
    if(tag.hidden)return;
    tag.style.left=(50+50*x)+'%';tag.style.top=(50-50*y)+'%';
    chip.textContent=album.has(current)?'已录入':'SCAN / 0'+(current+1);
  },trigger(e){
    if(current<0)return false;
    if(e){const b=tag.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)return false;}
    capture(current);return true;
  },leave(){tag.hidden=true;exit();},dispose(){tag.remove()}};
}

function interception(tools){
  const {T,scene,action,group,box,cyl,ball,glow,head,foot,show,exit,canvas,host,move,batch}=tools;
  const fleet=group(scene),craft=[],buttons=new Set();
  fleet.visible=false;
  const cursor=el(host,'div','reticle');cursor.hidden=true;
  const dark=new T.MeshBasicMaterial({color:0x221b34}),edge=new T.MeshBasicMaterial({color:0xd78760});
  const fire=new T.MeshBasicMaterial({color:0xff4737}),light=new T.MeshBasicMaterial({color:0xffe29d});
  const paint=new T.MeshBasicMaterial({color:0x605070});
  // The red hand controls already change speed and radar. Give training a
  // recessed switch of its own between the two instrument trays.
  const trigger=group(scene,0,1.665,-1.42);
  box(trigger,dark,.268,.092,.039,0,0,0,.012);
  box(trigger,edge,.247,.077,.027,0,0,.014,.009);
  box(trigger,dark,.241,.071,.03,0,0,.016,.008);
  caption(tools,trigger,.235,.065,0,0,.033,(c,w,h)=>{
    c.fillStyle='#852817';c.fillRect(0,0,w,h);
    c.fillStyle='#ffe8aa';c.textAlign='center';c.font='bold 99px sans-serif';
    c.fillText('◎ 训练',w/2,106);
  });
  action(trigger,'射击训练',start);
  for(let i=0;i<3;i++){
    const ship=group(fleet),body=group(ship);
    // Swept wings, split rudders, a luminous intake and twin vector engines.
    ball(body,dark,.246,.114,.428,0,0,0);
    ball(body,paint,.184,.075,.237,0,.066,.09);
    ball(body,fire,.15,.05,.104,0,0,.362);
    for(const s of [-1,1]){
      const wing=group(body,s*.315,0,-.024);wing.rotation.y=s*.4;
      box(wing,dark,.497,.066,.178,0,0,0,.016);
      box(wing,edge,.473,.016,.025,0,.022,.088);
      box(wing,fire,.073,.028,.152,s*.212,.036,.008);
      const engine=cyl(body,dark,.082,.06,.423,.235*s,.026,-.104,14);engine.rotation.x=PI/2;
      ball(body,light,.062,.066,.041,.235*s,.025,.111);
      box(body,paint,.047,.24,.157,.277*s,.13,-.176).rotation.z=-.49*s;
    }
    const flash=glow(ship,0xff7535,0,0,.5,1.86,0);batch(body);
    const mark=el(host,'div','lock');mark.hidden=true;
    craft.push({ship,body,flash,mark,at:-9,x:0,y:0});
  }
  let t=0,x=.5,y=.31,score=0,chain=0,hits=0,fireAt=-1,high=0;
  const update=()=>{
    head.textContent='拦截训练  /  '+score+' 分   ·   连击 '+chain+'   ·   最佳 '+high;
    foot.textContent='鼠标瞄准 · 单击开火   /   WASD 移动准星 · 空格射击';
    canvas.dataset.score=String(score);
  };
  function start(){
    move(0,2,0,0,0,true);show();fleet.visible=true;cursor.hidden=false;
    x=.5;y=.31;t=score=chain=hits=0;fireAt=-1;buttons.clear();
    for(const c of craft)c.at=-9;
    update();return '拦截训练 · 单击敌机得分';
  }
  function aim(e){
    const b=canvas.getBoundingClientRect();
    x=(e.clientX-b.left)/b.width;y=(e.clientY-b.top)/b.height;
  }
  function shoot(e){
    if(e)aim(e);
    if(t-fireAt<.135)return true;
    fireAt=t;
    const aspect=tools.camera.aspect;
    const pick=craft.filter(o=>o.mark.hidden===false&&t-o.at>.68)
      .map(o=>({o,d:Math.hypot((o.x-x)*aspect,o.y-y)})).sort((a,b)=>a.d-b.d)[0];
    if(pick&&pick.d<.071){
      pick.o.at=t;hits++;chain++;score+=100+25*Math.min(8,chain-1);high=Math.max(score,high);
    }else chain=0;
    cursor.animate([{transform:'translate(-50%,-50%) scale(1.55)',background:'#ffdc8988'},{transform:'translate(-50%,-50%) scale(1)'}],{duration:138});
    update();return true;
  }
  return {aim,trigger:shoot,key(code,down){
    if(code==='Space'){if(down)shoot();return true;}
    if(!['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(code))return false;
    if(down)buttons.add(code);else buttons.delete(code);return true;
  },clearKeys:()=>buttons.clear(),
  tick(dt){
    t+=dt;
    const speed=.45*dt,has=(a,b)=>Number(buttons.has(a)||buttons.has(b));
    x=T.MathUtils.clamp(x+(has('KeyD','ArrowRight')-has('KeyA','ArrowLeft'))*speed,.01,.99);
    y=T.MathUtils.clamp(y+(has('KeyS','ArrowDown')-has('KeyW','ArrowUp'))*speed,.01,.99);
    cursor.style.left=x*100+'%';cursor.style.top=y*100+'%';
    const tangent=Math.tan(tools.camera.fov*PI/360),aspect=tools.camera.aspect;
    craft.forEach((o,i)=>{
      const f=t*(.39+.021*i)+i*2.13;
      o.x=.5+.197*sin(f);o.y=.294+.059*sin(f*2.54+i);
      const depth=7.1+i*.76+.6*sin(f*.8),h=depth*tangent;
      o.ship.position.set((o.x*2-1)*h*aspect,2+(1-o.y*2)*h,-depth);
      o.body.rotation.set(.04*sin(f),.34*cos(f),-.28*cos(2*f));
      o.body.scale.setScalar(Math.min(1.44,h*.232));
      o.mark.style.left=o.x*100+'%';o.mark.style.top=o.y*100+'%';
      const age=t-o.at;o.flash.material.opacity=Math.max(0,1-age*3.4);
      o.mark.hidden=!(o.body.visible=age>.68);
    });
  },leave(){
    fleet.visible=false;cursor.hidden=true;buttons.clear();
    craft.forEach(o=>o.mark.hidden=true);
    exit();
  },dispose(){cursor.remove();craft.forEach(o=>o.mark.remove())}};
}

export function scenePlay(tools){
  const make={rain:fortune,train:seatChoice,tower:murals,cockpit:interception}[tools.config.model];
  if(!make)return;
  const {host,config}=tools;
  const frame=el(host,'section','panel'),head=el(frame,'strong','head'),foot=el(frame,'span','foot');
  frame.hidden=true;frame.setAttribute('aria-live','polite');
  const exit=()=>{frame.hidden=true;delete host.dataset.activity};
  const show=()=>{tools.prepare();frame.hidden=false;host.dataset.activity=config.model;};
  const activity=make({...tools,frame,head,foot,exit,show});
  const leave=()=>{if(frame.hidden)return false;activity.leave();return true;};
  el(frame,'button','exit',config.model==='train'?'返回观景台':'退出').onclick=leave;
  return {leave,active:()=>frame.hidden?null:activity,
    reset(){if(!frame.hidden)(activity.reset||activity.leave)();},
    dispose(){activity.dispose?.();frame.remove();delete host.dataset.activity;delete host.dataset.seated;delete host.dataset.fortune;}
  };
}

