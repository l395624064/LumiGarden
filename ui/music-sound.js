'use strict';

// The same mixer runs beside a local player or in the selected guest frame.
// Keep the function self-contained. Only the preset ID goes in, and only
// the status and 64 quantized spectral levels leave the guest.
const musicSound=(()=>{
  const presets=Object.freeze({flat:'原声',pop:'流行',rock:'摇滚',jazz:'爵士',robot:'机器人',phone:'老电话',echo:'回声'});

  function createMixer(){
    const sources=new WeakMap();
    let ctx,active,expiry,blocked,selected;
    // A MediaElementAudioSource can be created only once per element.
    // Bypass the entire effect graph on leaving the mode, including echo tails.
    function bypass(){
      clearTimeout(expiry);
      if(!active)return;
      const {source,input,nodes,osc}=active;
      source.connect(ctx.destination);
      source.disconnect(input);
      osc?.stop();
      for(const n of nodes)n.disconnect();
      active=null;
    }
    function stop(){
      bypass();
      selected=null;
      blocked=null;
    }
    function usable(v){
      if(v.mediaKeys||v.srcObject||!v.currentSrc)return false;
      // A tainted media element connected to Web Audio would become silent.
      // Do not replace a website's CORS mode or reload its media.
      if(v.crossOrigin!==null)return true;
      const url=new URL(v.currentSrc);
      if(url.protocol==='data:')return true;
      if(location.origin==='null'||url.origin!==location.origin)return false;
      if(url.protocol==='blob:')return true;
      // A same-origin URL may have redirected to another origin. Check the
      // browser's origin-clean decision before making an irreversible binding.
      const check=document.createElement('canvas');
      check.width=check.height=1;
      const g=check.getContext('2d');
      g.drawImage(v,0,0,1,1);
      g.getImageData(0,0,1,1);
      return true;
    }
    function attach(v,preset){
      const input=ctx.createGain(),analyser=ctx.createAnalyser(),nodes=[input,analyser];
      analyser.fftSize=2048;
      analyser.minDecibels=-88;
      analyser.maxDecibels=-19;
      analyser.smoothingTimeConstant=.65;
      let tail=input,osc;
      function filter(type,hz,gain=0,q=.75){
        const n=ctx.createBiquadFilter();
        n.type=type;n.frequency.value=hz;n.gain.value=gain;n.Q.value=q;
        nodes.push(n);
        tail=tail.connect(n);
      }
      if(preset==='pop'){
        input.gain.value=.72;
        filter('lowshelf',125,2.5);filter('peaking',460,-2);
        filter('peaking',2700,4);filter('highshelf',8500,2);
      }else if(preset==='rock'){
        input.gain.value=.62;
        filter('lowshelf',140,6);filter('peaking',580,-3);
        filter('peaking',1900,2);filter('highshelf',5700,4);
      }else if(preset==='jazz'){
        input.gain.value=.78;
        filter('peaking',240,3);filter('peaking',1450,1.5);filter('highshelf',6700,-3);
      }else if(preset==='phone'){
        filter('highpass',530);filter('peaking',1350,5,1.3);filter('lowpass',2650);
      }else if(preset==='robot'){
        osc=ctx.createOscillator();
        osc.frequency.value=58;
        const depth=ctx.createGain();
        depth.gain.value=.78;input.gain.value=.22;
        osc.connect(depth).connect(input.gain);
        nodes.push(osc,depth);
      }else if(preset==='echo'){
        input.gain.value=.68;
        const delay=ctx.createDelay(.6),wet=ctx.createGain(),feedback=ctx.createGain();
        delay.delayTime.value=.235;feedback.gain.value=.32;wet.gain.value=.44;
        input.connect(delay).connect(feedback).connect(delay);
        delay.connect(wet).connect(analyser);
        nodes.push(delay,wet,feedback);
      }
      if(preset!=='flat'){
        const limiter=ctx.createDynamicsCompressor();
        limiter.threshold.value=-5;limiter.knee.value=4;limiter.ratio.value=8;
        limiter.attack.value=.003;limiter.release.value=.2;
        tail=tail.connect(limiter);nodes.push(limiter);
      }
      tail.connect(analyser);
      let source=sources.get(v);
      if(!source){
        source=ctx.createMediaElementSource(v);
        source.connect(ctx.destination);
        sources.set(v,source);
      }
      const samples=new Uint8Array(analyser.frequencyBinCount);
      const upper=Math.min(samples.length,Math.round(16000*analyser.fftSize/ctx.sampleRate));
      let last=1;
      const ends=Array.from({length:64},(_,i)=>last=Math.max(last+1,Math.round(8*((1+upper/8)**((i+1)/64)-1))));
      osc?.start();
      source.connect(input);
      analyser.connect(ctx.destination);
      source.disconnect(ctx.destination);
      active={v,src:v.currentSrc,preset,source,input,nodes,osc,analyser,samples,ends};
    }
    function sample(v,preset){
      if(!v||!v.isConnected||v!==selected||active&&v.currentSrc!==active.src)stop();
      if(!v||!v.isConnected)return false;
      selected=v;
      if(!v.currentSrc||v.readyState<2||v.seeking)return {state:'waiting'};
      if(blocked===v.currentSrc)return {state:'unavailable'};
      try{
        if(!active||preset!==active.preset){
          bypass();
          if(!usable(v))throw Error('unavailable');
          ctx??=new AudioContext();
          if(ctx.state!=='running'){
            void ctx.resume().catch(()=>{});
            return {state:'waiting'};
          }
          attach(v,preset);
        }
        // If the active frame becomes unreachable, don't leave a guest
        // running a selected effect in another viewing mode.
        clearTimeout(expiry);
        expiry=setTimeout(stop,1600);
        const {analyser,samples,ends}=active;
        analyser.getByteFrequencyData(samples);
        let index=1;
        const bins=ends.map(end=>{
          let peak=0;
          while(index<end)peak=Math.max(peak,samples[index++]);
          return peak;
        });
        return {state:'live',bins};
      }catch{
        bypass();
        blocked=v.currentSrc;
        return {state:'unavailable'};
      }
    }
    return {sample,stop,read:preset=>sample(selected,preset)};
  }

  // No guest-supplied strings, objects or raw media can cross this boundary.
  function result(r){
    if(r?.state==='waiting'||r?.state==='unavailable')return {state:r.state};
    if(r?.state!=='live'||!Array.isArray(r.bins)||r.bins.length!==64)return false;
    for(let i=0;i<64;i++)if(!Number.isInteger(r.bins[i])||r.bins[i]<0||r.bins[i]>255)return false;
    return {state:'live',bins:r.bins.slice()};
  }
  if(typeof module!=='undefined'&&module.exports)return {createMixer,presets,result};

  const local=createMixer(),quiet=Object.freeze(Array(64).fill(0));
  let job,preset='flat';
  function set(value){preset=Object.hasOwn(presets,value)?value:'flat';}
  function stop(){
    const old=job;
    job=null;
    local.stop();
    if(!old)return;
    clearTimeout(old.timer);
    if(old.guest)void api.showWeb({...old.guest,cmd:'theaterMusic',value:'off'}).catch(()=>{});
  }
  function start(f,value,callback){
    stop();set(value);
    const token=job={};
    async function read(){
      if(job!==token)return;
      let frame;
      const seq=f.current?.seq,choice=preset;
      try{
        if(f.web&&seq!=null){
          token.guest={id:f.id,seq};
          frame=await api.showWeb({...token.guest,cmd:'theaterMusic',value:choice});
        }else if(f.current&&!f.web)frame=local.sample(f.video,choice);
      }catch{}
      if(job!==token)return;
      if(!frame||frame.state==='waiting'){
        token.since??=performance.now();
        frame={state:performance.now()-token.since>6500?'unavailable':'waiting'};
      }else token.since=null;
      if(f.current?.seq===seq&&preset===choice)callback({state:frame.state,bins:frame.bins||quiet});
      if(job===token)token.timer=setTimeout(read,frame.state==='live'?48:frame.state==='waiting'?160:750);
    }
    void read();
  }
  return {start,set,stop,presets};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=musicSound;
