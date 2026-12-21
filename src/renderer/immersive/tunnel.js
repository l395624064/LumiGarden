'use strict';

// This layer stays independent of Three.js. Moving one compositor layer lets
// the mirrored corridor keep running while the first scene compiles shaders.
function createRoomTunnel(page,stage,config,preview,onSkip,onCancel,poster){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tunnel=node('div'),mirrors=node('div','room-mirrors'),rail=node('div','room-rail');
  tunnel.id='roomTunnel';
  tunnel.style.setProperty('--vista','url("'+(poster||'images/preview-train.png')+'")');
  mirrors.setAttribute('aria-hidden','true');
  for(let i=0;i<6;i++){
    const frame=node('div','room-reflection');
    frame.style.transform='translateZ('+(-540*i)+'px)';
    for(const side of ['top','bottom','left','right'])frame.append(node('div',side));
    rail.append(frame);
  }
  mirrors.append(rail);
  const gleam=node('div','room-gleam');
  for(let i=0;i<32;i++){
    const line=node('i');
    line.style.transform='rotate('+(i*137.508)+'deg)';
    line.style.setProperty('--delay',-(i*107%890)+'ms');
    gleam.append(line);
  }
  const title=node('div','room-threshold');
  title.setAttribute('role','status');
  title.append(node('strong','',config.name),node('span','',preview?'沉浸式观影预览':'正在布置场景'));
  tunnel.append(mirrors,gleam,title);
  const tools=node('div','room-entry-tools');
  const skipButton=btn(preview?'跳过预览':'跳过动画',onSkip);
  skipButton.id='roomSkipIntro';
  skipButton.append(node('kbd','','Esc'));
  if(!preview)tools.append(btn('返回选景',onCancel));
  tools.append(skipButton);
  page.dataset.entrance='loading';
  stage.inert=true;
  page.append(tunnel,tools);
  skipButton.focus({preventScroll:true});

  const started=performance.now();
  let skipped=false,closed=false,timer,resolveTimer,animation,scene,frame;
  function wait(ms){
    if(skipped||ms<=0)return;
    return new Promise(resolve=>{
      resolveTimer=resolve;
      timer=setTimeout(resolve,ms);
    });
  }
  function skip(){
    if(skipped)return;
    skipped=true;
    clearTimeout(timer);
    if(frame)cancelAnimationFrame(frame);
    resolveTimer?.();
    animation?.cancel();
    scene?.skipIntro?.();
    skipButton.hidden=true;
  }
  function destroy(){
    if(closed)return;
    closed=true;
    skip();
    stage.inert=false;
    tunnel.remove();tools.remove();
    delete page.dataset.entrance;
  }
  async function reveal(target){
    scene=target;
    if(skipped){scene.skipIntro?.();return;}
    // Retain the tunnel until both the model and its first frame are ready.
    await new Promise(resolve=>{
      resolveTimer=resolve;
      frame=requestAnimationFrame(resolve);
    });
    await wait(Math.max(40,(reduced?240:1370)-(performance.now()-started)));
    if(skipped)return;
    page.dataset.entrance='zoom';
    const frames=reduced?[{opacity:0},{opacity:1}]:[
      {opacity:0,transform:'scale(.035)'},
      {opacity:1,transform:'scale(.09)',offset:.24},
      {opacity:1,transform:'scale(.35)',offset:.52},
      {opacity:1,transform:'scale(.94)',offset:.83},
      {opacity:1,transform:'scale(1)'}
    ];
    animation=stage.animate(frames,{duration:reduced?180:780,easing:'ease-in-out'});
    try{await animation.finished;}catch(error){if(!skipped)throw error;}
    if(skipped)return;
    page.dataset.entrance='camera';
    tunnel.remove();
    if(scene.playIntro){
      await scene.playIntro();
      if(preview)await wait(reduced?520:2100);
    }
    else if(preview)await wait(reduced?1200:3100);
  }
  return {skip,destroy,reveal,get skipped(){return skipped;}};
}
