// Small procedural sounds, scheduled by the audio clock. There are no audio
// downloads, per-frame sample generation or additional media players.
const between=(a,b)=>a+(b-a)*Math.random();
const gaps={rain:[3,9],tower:[9,23],train:[5,12],cockpit:[10,23],office:[6,15],monitor:[7,19],snow:[7,17],studio:[12,26]};

export function soundStage(c,model){
  const master=c.createGain();
  master.gain.value=0;
  master.connect(c.destination);
  const buffer=c.createBuffer(1,c.sampleRate*3,c.sampleRate);
  const samples=buffer.getChannelData(0);
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;

  function source(hz,kind){
    if(kind==='noise'){
      const src=c.createBufferSource(),filter=c.createBiquadFilter();
      src.buffer=buffer;src.loop=true;
      filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=.75;
      src.connect(filter);
      return [src,filter];
    }
    const src=c.createOscillator();src.type=kind;src.frequency.value=hz;
    return [src,src];
  }
  function note(at,kind,hz,volume,decay,pan,attack=.005,end=hz){
    const [src,node]=source(hz,kind);
    const gain=c.createGain(),side=c.createStereoPanner();
    side.pan.value=pan;
    node.connect(gain).connect(side).connect(master);
    if(end!==hz){
      node.frequency.setValueAtTime(hz,at);
      node.frequency.exponentialRampToValueAtTime(end,at+decay);
    }
    gain.gain.setValueAtTime(0,at);
    gain.gain.linearRampToValueAtTime(volume,at+attack);
    gain.gain.exponentialRampToValueAtTime(.00001,at+decay);
    if(kind==='noise')src.start(at,between(0,2.99));else src.start(at);
    src.stop(at+decay+.01);
    src.onended=()=>{src.disconnect();node.disconnect();gain.disconnect();side.disconnect();};
  }
  function bed(kind,hz,amp){
    const [src,node]=source(hz,kind),gain=c.createGain();
    gain.gain.value=amp;
    node.connect(gain).connect(master);
    src.start();
    return gain.gain;
  }
  // Low room tone. Motion and rainfall are driven by the same state as the visuals.
  const rumble=model==='train'?bed('noise',132,.088):null;
  const rain=model==='rain'?bed('noise',2180,0):null;
  if(model==='cockpit'){bed('sine',58,.013);bed('noise',210,.048);}
  if(model==='tower'){bed('sine',100,.006);bed('noise',470,.011);}
  if(model==='snow'||model==='office'||model==='monitor'||model==='studio')bed('noise',306,.023);
  const ramp=(param,value,t,tau)=>param.setTargetAtTime(value,t,tau);
  let speed=1,wet=1,blast=Math.random()<.5;
  function event(at){
    const p=between(-.76,.76);
    if(model==='tower'){
      // Intermittent tube discharge, then the last short spit of static.
      const hz=between(1200,2950),len=between(.28,.85);
      note(at,'noise',hz,.083,len,p,.022,760);
      note(at,'sawtooth',100,.024,len,p,.007,87);
      for(let d=0;d<len;d+=between(.028,.18))
        note(at+d,'noise',between(1600,4800),between(.046,.124),between(.034,.14),p,.002);
    }else if(model==='cockpit'){
      // Cabin insulation rolls off the attack. Short bursts and distant
      // low reports have different envelopes and reflected tails.
      if(blast){
        note(at,'noise',202,.4,2.8,p,.04,56);
        note(at,'sine',76,.086,1.75,p,.032,31);
        note(at+.22,'noise',138,.17,2.9,-p,.14,72);
      }else{
        const count=Math.floor(between(3,6));
        for(let i=0;i<count;i++){
          const t=at+i*.138+between(0,.018);
          note(t,'noise',between(470,830),.145,.32,p,.009,190);
          note(t,'sine',129,.037,.23,p,.009,65);
          note(t+.18,'noise',358,.047,.66,-p,.035,145);
        }
      }
      blast=!blast;
    }else if(model==='rain'){
      if(!wet)return;
      for(let i=0;i<between(1,4);i++){
        const t=at+i*.23+between(0,.09),f=between(680,1240);
        note(t,'noise',2650,.036,.095,p,.002);
        note(t,'sine',f,.023,.134,p,.007,f*1.78);
      }
    }else if(model==='train'){
      if(speed<.24)return;
      for(const d of [0,.145,.62,.765]){
        note(at+d/speed,'noise',238,.128*speed,.36,p,.012,104);
        note(at+d/speed,'sine',92,.022*speed,.21,p,.012,53);
      }
    }else if(model==='office'){
      for(let i=0;i<5;i++)note(at+i*.13+between(0,.065),'noise',between(890,1900),.08,.1,p);
    }else if(model==='monitor'){
      note(at,'noise',795,.085,.11,p);
      note(at+.045,'sine',754,.023,.164,p);
    }else if(model==='studio'){
      note(at,'noise',284,.033,3.1,p,.8,472);
    }else if(model==='snow'){
      note(at,'noise',338,.065,3.3,p,.8,620);
      note(at+.15,'noise',487,.034,3,-p,.74,367);
    }
  }
  return {
    event,
    volume(n,t=c.currentTime){ramp(master.gain,n/100,t,.025);},
    rainfall(n,t=c.currentTime){wet=n;if(rain)ramp(rain,.045*Math.sqrt(n),t,.32);},
    movement(n,t=c.currentTime){speed=n;if(rumble)ramp(rumble,.088*n,t,.16);},
    station(cue,t=c.currentTime){
      if(cue==='arrive')note(t,'noise',1820,.046,.86,.34,.08,589);
      else note(t,'noise',960,.045,.54,-.34,.05,396);
    }
  };
}

// One transport for the whole room, independent of film audio focus. Closing
// it drops pending sounds as well, so none can leak across themes or pauses.
export function createAmbience(config,initial){
  const model=config.model==='studio'?(config.weather==='none'?'studio':config.weather):config.model;
  let level=initial,context,stage,timer,paused=true,disposed=false;
  let wet=config.weather==='rain'?config.weatherIntensity??1:0,speed=1;
  function stop(){
    clearTimeout(timer);
    if(context)context.close().catch(()=>{});
    stage=context=null;
  }
  function schedule(first=false){
    const range=gaps[model];
    if(!range)return;
    timer=setTimeout(()=>{
      if(!stage)return;
      stage.event(context.currentTime+.025);
      schedule();
    },1000*(first?between(3,6):between(...range)));
  }
  function update(){
    if(disposed||!level||paused||document.hidden){stop();return;}
    if(!context){
      try{
        context=new AudioContext();
        stage=soundStage(context,model);
        stage.rainfall(wet);stage.movement(speed);
        schedule(true);
      }catch{stop();return;}
    }
    stage.volume(level);
    if(context.state==='suspended')context.resume().catch(()=>{});
  }
  document.addEventListener('visibilitychange',update);
  return {
    get level(){return level;},
    volume(value){level=value;update();this.onVolume?.(level);},
    pause(value){if(paused!==value){paused=value;update();}},
    rainfall(n){wet=n;stage?.rainfall(n);},
    movement(n,cue){
      if(Math.abs(n-speed)>.015||n!==speed&&(n===0||n===1)){speed=n;stage?.movement(n);}
      if(cue)stage?.station(cue);
    },
    destroy(){
      disposed=true;
      document.removeEventListener('visibilitychange',update);
      stop();
    }
  };
}
