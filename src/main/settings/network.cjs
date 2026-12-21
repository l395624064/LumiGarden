'use strict';
const os=require('node:os');
const {randomUUID}=require('node:crypto');
const {performance}=require('node:perf_hooks');
const {qualityKbps}=require('../playback/watch.cjs');
const {setTimeout:pause}=require('node:timers/promises');

const coresFor480=.8;
const clamp=(min,n,max)=>Math.min(max,Math.max(min,n));
const percent=value=>{
  if(!Number.isInteger(value)||value<10||value>100)throw Error('占用比例应为 10% 到 100%');
  return value;
};
function cpuTimes(){
  return os.cpus().reduce((r,{times})=>{
    r.idle+=times.idle;r.total+=Object.values(times).reduce((a,b)=>a+b,0);return r;
  },{total:0,idle:0});
}
// Only resource-dependent values belong to a preset. Preserve personal
// decisions (especially external programs and one-shot intros) at application
// time, even when the user has changed them since opening the report.
function withPreferences(plan,current={}){
  return {...plan,
    quickOpen:current.quickOpen!==false,
    showGuide:current.showGuide!==false,roomGuide:current.roomGuide!==false,roomFullscreen:current.roomFullscreen!==false,
    wallRandom:current.wallRandom===true,randomStart:current.randomStart===true,jumpEnabled:current.jumpEnabled===true,
    preferences:{similarLimit:plan.preferences.similarLimit,magnetAction:current.preferences?.magnetAction||'thunder'}};
}
function recommendations({down,up,latency,busy,cores,bandwidth,cpu},current){
  percent(bandwidth);percent(cpu);
  if(![down,up,latency,cores].every(v=>Number.isFinite(v)&&v>0)||!Number.isFinite(busy)||busy<0||busy>100)
    throw Error('测速结果不完整，请重试');
  // Budgets are percentage points of measured bandwidth and available cores.
  // The two opt-in higher-quality plans may exceed the original sliders.
  const plans=[
    {name:'极致速度',targetBandwidth:bandwidth,targetCpu:cpu,speed:true},
    {name:'音画平衡',targetBandwidth:bandwidth,targetCpu:cpu},
    {name:'画质优先',targetBandwidth:Math.min(100,bandwidth+10),targetCpu:Math.min(100,cpu+10),premium:true},
    {name:'极致画质',targetBandwidth:100,targetCpu:100,premium:true,maximum:true}
  ];
  return plans.map(({name,targetBandwidth,targetCpu,speed,premium,maximum})=>{
    const downloadKbps=clamp(1,Math.floor(down*targetBandwidth*10),10000000);
    const uploadKbps=clamp(1,Math.floor(up*targetBandwidth*10),10000000);
    const capacity=Math.min(targetCpu,100-busy)*cores/100;
    const mbps=downloadKbps/1000;
    // Reserve enough for the main viewer, then estimate the number of
    // low-resolution previews using the remaining CPU and download budget.
    // The speed preset uses the full selected budget for startup and
    // buffering. Extra capacity never promotes its main screen above 360p.
    const fullHD=!speed&&cores>=12&&capacity>=6&&down>=50&&downloadKbps>=20000&&latency<=120;
    const [quality,mainCores]=speed?['360',.45]:
      fullHD?['1080',2.6]:
      capacity>=1.6&&downloadKbps>=qualityKbps[720]?['720',1.6]:
      capacity>=coresFor480&&downloadKbps>=qualityKbps[480]?['480',coresFor480]:['360',.45];
    const mainKbps=qualityKbps[quality];
    const previews=Math.floor(Math.min((downloadKbps-mainKbps)/qualityKbps[360],(capacity-mainCores)/.4));
    const limit=clamp(1,1+previews,speed?5:fullHD?12:100);
    const startCount=Math.min(limit,5);
    // Keep a share of resources for playback. In quality-focused plans,
    // extra bandwidth goes to the primary player before expanding searches.
    const headroom=premium?Math.max(mbps*.25,mbps-mainKbps/1000):mbps;
    const workers=clamp(1,Math.floor(Math.min(capacity,headroom/2)),3);
    const pageBatch=clamp(1,Math.floor(Math.min(headroom/3,workers*1.5)),speed?1:5);
    const pageInterval=clamp(1,Math.ceil((speed?1:3)/workers+latency/400+(busy>=80?2:0)+(maximum?2:premium?1:0)),15);
    // On slow connections a page of detail requests can take longer than
    // reading the result list. Carry the remainder forward instead of
    // starting a full batch for each site.
    const perPage=speed?(mbps<1.5?10:20):mbps<1.5?16:mbps<3?24:40;
    const scanLimit=pageBatch*perPage;
    const sourceAttempts=speed||busy>=85?2:latency>=250&&mbps>=1.8?4:3;
    const similarLimit=Math.min(100,Math.ceil(scanLimit/5));
    const slow=workers===1||latency>=300;
    const wallMinSeconds=speed?15:slow?10:5;
    return withPreferences({
      quality,focusQuality:fullHD?'1080':quality==='360'?'480':'720',limit,startCount,pageBatch,sourceAttempts,
      wallLimit:clamp(10,limit*15,250),wallMinSeconds,wallMaxSeconds:wallMinSeconds*3,
      jumpMinutes:speed?10:slow?6:3,jumpPercent:speed?10:slow?20:33,
      preferences:{similarLimit},
      network:{name,downloadKbps,uploadKbps,pageInterval,workers,scanLimit,bandwidth,cpu,targetBandwidth,targetCpu,...(fullHD&&{fullHD})}
    },current);
  });
}
// No user files, search history, cookies or per-site sessions enter a probe.
async function measure({bandwidth,cpu,down,up}){
  if(![down,up].every(x=>Number.isFinite(x)&&x>0&&x<=100000))throw Error('请填写有效的上下行带宽');
  const sample=()=>os.cpus().reduce((s,c)=>[s[0]+c.times.idle,s[1]+Object.values(c.times).reduce((a,b)=>a+b,0)],[0,0]);
  const before=sample();
  await new Promise(resolve=>setTimeout(resolve,350));
  const after=sample();
  const busy=Math.max(0,Math.round(100*(1-(after[0]-before[0])/Math.max(1,after[1]-before[1]))));
  return {down,up,cores:os.cpus().length,latency:0,busy,bandwidth,cpu};
}
function networkTools(probe=measure,preferences=()=>({})){
  let pending,report;
  return {
    async measure({bandwidth,cpu,down,up}){
      if(pending)throw Error('网速检测正在进行');
      const current=new AbortController();
      pending=current;report=null;
      try{
        const stats=await probe({down,up,bandwidth:percent(bandwidth),cpu:percent(cpu)},current.signal);
        current.signal.throwIfAborted();
        report={token:randomUUID(),stats,plans:recommendations(stats,preferences())};
        // Even the unrestricted plan cannot reach 480p. Explain which
        // measured resources fell short, independently of the sliders.
        const limited=report.plans.slice(2).every(p=>p.quality==='360');
        const limits=limited?{
          bandwidth:stats.down*1000<qualityKbps[480],
          cpu:(100-stats.busy)*stats.cores/100<coresFor480
        }:null;
        return {...report,minimumKbps:qualityKbps[360],limits};
      }finally{pending=null;}
    },
    cancel(){pending?.abort(Error('已取消检测'));},
    choose({op,token,index}={}){
      if(op==='reset'){
        report=null;pending?.abort(Error('已取消检测'));
        return withPreferences({network:null,quality:'720',focusQuality:'720',pageBatch:3,sourceAttempts:3,limit:15,startCount:5,
          wallLimit:100,wallMinSeconds:5,wallMaxSeconds:15,jumpMinutes:3,jumpPercent:33,
          preferences:{similarLimit:24}},preferences());
      }
      if(op!=='apply'||!report||report.token!==token||!Number.isInteger(index)||!report.plans[index])
        throw Error('该方案已失效，请重新检测');
      return withPreferences(report.plans[index],preferences());
    }
  };
}
module.exports={networkTools,recommendations,measure};
