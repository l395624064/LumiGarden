'use strict';

// One downscaled still per shot. No continuous sampling, strip decoder, file,
// or object URL. The wall owns each canvas and releases it on eviction.
window.createPreviewHistory = function createPreviewHistory() {
  function still(source,w,h,seconds,limit){
    const max=limit>250?180:limit>120?240:320;
    const ratio=Math.min(1,max/Math.max(w,h),Math.sqrt(max*max*9/16/(w*h)));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.floor(w*ratio));
    canvas.height=Math.max(1,Math.floor(h*ratio));
    const ctx=canvas.getContext('2d',{alpha:false});
    if(!ctx)return;
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    canvas.dataset.frames='1';
    canvas.dataset.index='0';
    return {canvas,seconds};
  }
  function take(f,limit){
    const v=f.video;
    if(!f.current||f.web||v.readyState<2||!v.videoWidth||!v.videoHeight||v.seeking||v.error)return;
    const seconds=f.current.start+v.currentTime;
    if(!Number.isFinite(seconds)||seconds<0)return;
    return still(v,v.videoWidth,v.videoHeight,seconds,limit);
  }
  async function decode(frame,limit){
    if(!frame?.url?.startsWith('data:image/jpeg;base64,')||frame.url.length>1024*1024)return;
    const bytes=Uint8Array.fromBase64(frame.url.slice(frame.url.indexOf(',')+1));
    const image=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}));
    try{return still(image,image.width,image.height,frame.seconds,limit);}
    finally{image.close();}
  }
  return {take,decode};
};
