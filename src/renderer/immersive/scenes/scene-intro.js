// [fraction of the shot, eye xyz, point of interest xyz]. The final pose is
// always taken from the actual seat, including presets supplied by extensions.
const shots={
  rain:[6100,
    [0,-1.65,1.52,3.93,-2.04,3.04,.45],
    [.21,-1.74,1.50,3.91,-2.48,4.05,1.30],
    [.29,-1.81,1.49,3.87,-2.51,4.07,1.28],
    [.58,-1.85,1.60,2.62,-.83,1.67,-.12],
    [.72,-1.47,1.58,2.51,-.51,1.59,-.12]],
  // The pilot only turns their head. Every shot uses the same seat.
  cockpit:[7800,
    [0,0,2,0,0,2,-2.1],
    [.18,0,2,0,.32,2,-2.1],
    [.42,0,2,0,-1.13,2,-2.1],
    [.54,0,2,0,-1.04,2,-2.1],
    [.74,0,2,0,1.11,2,-2.1],
    [.78,0,2,0,1.12,2,-2.1]],
  train:[5100,
    [0,0,1.38,2.65,2.1,1.36,1.67],
    [.18,0,1.38,2.65,1.84,1.39,.88],
    [.53,0,1.38,2.65,-.24,1.12,0],
    [.67,0,1.38,2.65,-.26,1.16,0]],
  tower:[5900,
    [0,-5.89,1.67,.74,0,2.52,0],
    [.32,-5.12,1.92,3.23,0,2.31,0],
    [.68,-2.67,2.27,5.52,0,2.14,0]],
  snow:[4000,
    [0,-1.7,1.64,3.71,-.37,2.88,.6],
    [.39,-.2,1.65,3.84,.57,2.82,.65],
    [.68,.22,1.46,3.99,1.23,1.51,.41]],
  office:[4000,
    [0,-.97,1.56,2.24,-1.73,1.44,.45],
    [.38,-.43,1.62,2.63,-.99,1.33,.38],
    [.69,.19,1.72,3.2,1.39,1.38,.47]],
  monitor:[4000,
    [0,-1.27,1.59,1.56,-3.17,1.9,-.09],
    [.33,-.96,1.53,1.99,-1.37,1.1,-.73],
    [.69,-.22,1.74,2.24,.93,1.98,-1.42]]
};

export function createOpening(tools,config,model,faces,home){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(config.model==='studio'){
    // Pan from the author's seat. Moving a stock camera through a custom
    // scene can land inside a screen or on the other side of a wall.
    return {duration:reduced?1:1450,sample(t){
      const pose=home.slice();
      if(!reduced)pose[3]+=.18*(1-tools.T.MathUtils.smoothstep(t,0,1));
      return pose;
    },finish(){}};
  }
  const [duration,...keys]=shots[config.model];
  const steps=keys.map(([time,x,y,z,a,b,c])=>[
    time,x,y,z,Math.atan2(x-a,z-c),Math.atan2(b-y,Math.hypot(a-x,c-z))
  ]);
  steps.push([1,...home]);
  const ease=tools.T.MathUtils.smoothstep;
  const overview=config.camera==='overview'&&model.eye!==model.farEye;
  // The cutaway camera is outside a building. A reverse dolly to this preset
  // would go through a ceiling, so pan across the miniature from above.
  if(overview)for(const step of steps){
    step.splice(1,5,...home);
    step[4]+=.19*Math.cos(Math.PI*step[0]*1.3)*(1-step[0]);
    step[5]-=.07*(1-step[0]);
  }
  const effect=model.opening?.(faces);
  function sample(t){
    effect?.frame(t);
    let i=1;
    while(i<steps.length-1&&steps[i][0]<t)i++;
    const a=steps[i-1],b=steps[i],f=ease(t,a[0],b[0]);
    return home.map((end,j)=>{
      const x=a[j+1],d=b[j+1]-x;
      const value=x+f*(j===3?Math.atan2(Math.sin(d),Math.cos(d)):d);
      return reduced?end+.23*(value-end):value;
    });
  }
  return {duration:reduced?duration*.62:duration,sample,finish(){effect?.finish();}};
}

