// Distances along the same line as the rendered rail and islands, in metres.
export const route=Object.freeze({first:116,spacing:370,speed:7.4});
const brake=8,hold=12,launch=7;
export const firstStop=route.first/route.speed+brake/2;
export const interval=route.spacing/route.speed+(brake+launch)/2+hold;
const stops=[{name:'白帆岛',side:'右'},{name:'海樱岛',side:'左'}];

// Integral of smoothstep. Both acceleration and velocity match at the
// junctions. Use absolute distance at the station to avoid cumulative drift.
const ramp=(t,d)=>d*(t/d)**3*(1-.5*t/d);
export function journey(time){
  const n=Math.max(0,Math.floor((time-firstStop+brake)/interval));
  const t=time-firstStop-n*interval;
  const end=route.first+route.spacing*n;
  let phase,offset;
  if(t< -brake){phase='cruise';offset=t+brake/2;}
  else if(t<0){phase='braking';offset=-ramp(-t,brake);}
  else if(t<hold){phase='stopped';offset=0;}
  else if(t<hold+launch){phase='starting';offset=ramp(t-hold,launch);}
  else {phase='cruise';offset=t-hold-launch/2;}
  return {phase,distance:end+route.speed*offset,t,stop:stops[n%2],next:stops[1-n%2],index:n};
}

export function timetable(){
  let time=0,mode=0,rate=1,lastCue='';
  const modes=[1,.35,0];
  return {
    cycle(){
      mode=(mode+1)%modes.length;
      return ['列车 · 正常行驶','列车 · 慢行观景','列车 · 停车观景'][mode];
    },
    step(dt){
      // A manual observation stop only changes the simulation clock;
      // resuming still brings the carriage to the exact same platform.
      const slope=.72*Math.sign(modes[mode]-rate);
      const span=slope?Math.min(dt,(modes[mode]-rate)/slope):0;
      time+=span*(rate+.5*slope*span)+(dt-span)*modes[mode];
      rate=span<dt?modes[mode]:rate+span*slope;
      const state=journey(time);
      if(state.phase==='stopped'){
        const leaving=state.t>=hold-4.6;
        const key=state.index+(leaving?'-out':'-in');
        if(key!==lastCue){
          state.cue=leaving?'depart':'arrive';lastCue=key;
        }
      }
      return state;
    }
  };
}

// Only fixed station names go to an installed, offline Mandarin voice.
// Keep the chime and the visual nameboard if no local voice is available.
export function trainService({renderer,ambience},ticket,action){
  const clock=timetable();
  const canvas=renderer.domElement,host=canvas.parentElement;
  const banner=document.createElement('div');
  banner.className='rail-notice';banner.hidden=true;
  banner.setAttribute('role','status');
  host?.append(banner);
  const synth=window.speechSynthesis;
  let sound=true,paused=false,disposed=false,hideTimer,voiceTimer,spoken,context,last=0;
  let previous=0,level=ambience?.level??40,output;
  if(ambience)ambience.onVolume=n=>{
    level=n;
    if(!n)silence();
    else if(output)output.gain.setTargetAtTime(n/40,context.currentTime,.025);
  };
  synth?.getVoices();
  function silence(){
    clearTimeout(voiceTimer);
    if(spoken){spoken=null;synth?.cancel();}
    if(context){context.close().catch(()=>{});context=null;output=null;}
  }
  function clear(){
    silence();clearTimeout(hideTimer);banner.hidden=true;
  }
  function onHide(){if(document.hidden)clear();}
  document.addEventListener('visibilitychange',onHide);
  function announce({cue,stop,next}){
    clear();
    if(disposed||paused||document.hidden)return;
    const arrived=cue==='arrive';
    const sentence=arrived?stop.name+'站到了。站台在'+stop.side+'侧。':'列车即将出发。下一站，'+next.name+'。';
    banner.textContent=arrived?'到站  ·  '+stop.name+'    '+stop.side+'侧站台':'即将出发  ·  下一站 '+next.name;
    banner.hidden=false;
    hideTimer=setTimeout(()=>{banner.hidden=true;},4300);
    if(!sound||!level)return;
    try{
      context??=new AudioContext();
      if(context.state==='suspended')context.resume().catch(()=>{});
      output=context.createGain();
      output.gain.value=level/40;
      output.connect(context.destination);
      const notes=arrived?[659.26,880,987.77]:[987.77,880];
      notes.forEach((hz,i)=>{
        const t=context.currentTime+.19*i;
        const oscillator=context.createOscillator(),gain=context.createGain();
        oscillator.frequency.value=hz;
        gain.gain.setValueAtTime(0,t);
        gain.gain.linearRampToValueAtTime(.047,t+.014);
        gain.gain.exponentialRampToValueAtTime(.0001,t+.74);
        oscillator.connect(gain).connect(output);
        oscillator.start(t);oscillator.stop(t+.76);
      });
    }catch{/* The visual announcement works with the audio device offline. */}
    const voices=synth?.getVoices().filter(v=>v.localService&&/^(zh[-_](CN|Hans)|cmn)/i.test(v.lang))||[];
    const voice=voices.find(v=>/Yaoyao|Huihui/i.test(v.name))||voices[0];
    if(!voice)return;
    voiceTimer=setTimeout(()=>{
      if(!sound||paused||disposed||document.hidden)return;
      const line=new SpeechSynthesisUtterance(sentence);
      line.voice=voice;line.lang=voice.lang;line.rate=1.05;line.volume=level*.0095;
      line.onend=line.onerror=()=>{if(spoken===line)spoken=null;};
      spoken=line;synth.speak(line);
    },arrived?570:360);
  }
  action(ticket,'切换列车速度',()=>clock.cycle());
  action(null,'到站广播',()=>{
    sound=!sound;
    if(!sound)silence();
    return sound?'已开启到站广播':'已关闭到站广播 · 保留站名提示';
  });
  return {
    pause(value){paused=value;if(paused)clear();},
    dispose(){
      disposed=true;clear();banner.remove();
      if(ambience)delete ambience.onVolume;
      document.removeEventListener('visibilitychange',onHide);
    },
    tick(t){
      const dt=Math.max(0,t-last);last=t;
      const state=clock.step(paused?0:dt);
      if(dt>0)ambience?.movement(Math.min(1,Math.max(0,(state.distance-previous)/(route.speed*dt))),state.cue);
      previous=state.distance;
      if(state.cue)announce(state);
      if(canvas.dataset.trainPhase!==state.phase)canvas.dataset.trainPhase=state.phase;
      return state.distance/route.speed;
    }
  };
}
