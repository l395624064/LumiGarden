// The clouds, pass and ruined bridge are painted scenery at infinity. Close
// buildings travel past the side glass, independently of the seated pilot.
function dusk({T,scene,art}){
  const sky=new T.Mesh(new T.SphereGeometry(163,48,32),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,toneMapped:false,
    uniforms:{image:{value:art}},
    vertexShader:`
      varying vec3 look;
      void main(){
        look=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      uniform sampler2D image;
      varying vec3 look;
      vec3 pigment(vec2 pixel){
        return texture2D(image,vec2(pixel.x/1672.,1.-pixel.y/941.)).rgb;
      }
      void main(){
        vec3 v=normalize(look);
        float a=atan(v.x,-v.z),turn=abs(a);
        float slope=v.y/max(.01,length(v.xz));
        float f=470.5/tan(radians(31.));
        // Register the mountain pass against the front canopy at 62 degrees.
        // Fold only non-window margins; never include mullions or HUD marks.
        float x=f*tan(min(.69,turn));
        float y=470.5-f*slope/max(.75,cos(a));
        float edge=438.-44.*smoothstep(20.,118.,abs(y-266.));
        float u=edge-abs(edge-x);
        vec3 valley=pigment(vec2(836.+sign(a)*u,clamp(y,178.,381.)));
        // The side windows use their own skyline. Carry the cloud belt into
        // the peripheral field without repeating the solar disc.
        float sideY=470.5-f*slope/.703;
        float sideX=8.+abs(140.-mod(140.+(turn-.815)*830.,280.));
        float beyond=8.+abs(140.-mod(140.+(turn-.815)*520.,280.));
        float row=clamp(sideY,202.,363.);
        vec3 flanks=pigment(vec2(a<0.?sideX:1672.-sideX,row));
        vec3 ridge=pigment(vec2(a>0.?beyond:1672.-beyond,row));
        flanks=mix(flanks,ridge,smoothstep(.774,.854,turn));
        // When facing abeam, let the nearby streets silhouette against an
        // unbroken ridge instead of mirroring a row of identical towers.
        float peaks=688.+abs(mod(turn*570.+step(a,0.)*112.,522.)-261.);
        vec3 mountains=pigment(vec2(peaks,clamp(207.+(row-202.)*.88+6.*sin(a*12.),206.,354.)));
        flanks=mix(flanks,mountains,smoothstep(.99,1.1,turn));
        vec2 cloudUV=vec2(461.+abs(mod(a*551.+813.,1448.)-724.),218.+40.*sin(slope*9.+a));
        vec3 haze=pigment(cloudUV);
        vec3 overhead=mix(.37*haze+vec3(.024,.031,.1),vec3(.009,.014,.046),smoothstep(.35,.9,slope));
        vec3 low=mix(vec3(.075,.104,.192),vec3(.012,.019,.045),smoothstep(368.,593.,y));
        valley=mix(overhead,valley,smoothstep(178.,193.,y));
        valley=mix(valley,low,smoothstep(378.,397.,y));
        flanks=mix(overhead,flanks,smoothstep(202.,245.,sideY));
        flanks=mix(flanks,low,smoothstep(344.,377.,sideY));
        vec3 twilight=mix(valley,flanks,smoothstep(.50,.64,turn));
        gl_FragColor=vec4(twilight,1.);
        #include <colorspace_fragment>
      }
    `
  }));
  sky.position.y=2;sky.renderOrder=-100;scene.add(sky);
}

// Broken glazing, torn mortar and rust stains under the overhanging slabs.
// A seam-safe sheet serves the near masonry and the more distant city.
function masonry({texture,T},random){
  const map=texture(512,c=>{
    const fill=(color,...v)=>{c.fillStyle=color;c.fillRect(...v);};
    const line=(color,width,...v)=>{
      c.beginPath();c.moveTo(v[0],v[1]);
      for(let i=2;i<v.length;i+=2)c.lineTo(v[i],v[i+1]);
      c.strokeStyle=color;c.lineWidth=width;c.stroke();
    };
    fill('#8588a1',0,0,512,512);
    for(let y=0;y<512;y+=128)for(let x=0;x<512;x+=80){
      const a=x+11,b=y+21;
      fill('#232036',x,y,80,12);
      fill('#eaa284',x,y,80,3);
      fill('#494056',a-4,b-3,57,90);
      fill(random()<.045?'#ffac69':'#191a32',a,b,51,80);
      fill('#5d5c78',a+21,b,3,80);
      fill('#514f6a',a,b+26,49,2);
      fill('#dbaf9d',a-4,b+82,57,3);
      for(let i=0;i<5;i++){
        const p=a+random(-5,45);
        line(i%2?'#15162a99':'#ac9da677',random(2,7),p,b+88,p,b+random(90,164));
      }
      c.beginPath();c.moveTo(a,b);c.lineTo(a+random(14,45),b);
      c.lineTo(a+random(4,22),b+random(3,40));c.lineTo(a,b+random(19,69));
      c.fillStyle='#54587a';c.fill();
      if(random()<.42)line('#e4a177',2,a,b+46,a+random(0,25),b+62);
    }
    for(let i=0;i<8400;i++){
      const x=random(0,512),y=random(0,512);
      fill(i%3?'#24243766':'#ffe3b14c',x,y,random(1,5),random(.5,7));
      if(i%73===0)line('#1c1a30a2',2,x,y,x-8,y+8,x-3,y+12,x-11,y+31);
    }
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;
  return map;
}

// One draw per street block. A common sky fill, raking orange sunlight and
// distance mist keep the broken slab edges legible even with the cab lamp off.
function districts(kit,random){
  const {T,scene,group}=kit;
  const street=group(scene);
  street.userData.moving=true;
  const unit=new T.BoxGeometry(),surface=new T.ShaderMaterial({
    toneMapped:false,uniforms:{wall:{value:masonry(kit,random)}},
    vertexShader:`
      varying vec3 shade,location;
      varying vec2 grid,local;
      varying float facade;
      void main(){
        vec4 objectPoint=instanceMatrix*vec4(position,1.);
        vec4 w=modelMatrix*objectPoint;
        vec3 n=normalize(mat3(instanceMatrix)*normal);
        vec3 sun=normalize(vec3(.49,.59,-.85));
        vec3 light=vec3(.69,.72,.94)*(.65+.24*n.y)+vec3(2.5,1.18,.52)*max(0.,dot(n,sun));
        shade=instanceColor*light;
        location=w.xyz-cameraPosition;
        grid=vec2(abs(normal.y)>.5?objectPoint.x:(abs(normal.x)>.5?objectPoint.z:objectPoint.x),
                  abs(normal.y)>.5?objectPoint.z:objectPoint.y);
        local=uv;
        float width=abs(normal.x)>.5?length(instanceMatrix[2].xyz):length(instanceMatrix[0].xyz);
        facade=step(.64,width)*step(.87,length(instanceMatrix[1].xyz))*step(abs(n.y),.31);
        gl_Position=projectionMatrix*viewMatrix*w;
      }
    `,
    fragmentShader:`
      uniform sampler2D wall;
      varying vec3 shade,location;
      varying vec2 grid,local;
      varying float facade;
      void main(){
        vec3 worn=texture2D(wall,grid*.57).rgb;
        vec3 bays=texture2D(wall,grid*vec2(.197,.211)).rgb;
        vec3 paint=shade*mix(.7+1.26*worn,.3+4.7*bays,facade);
        vec2 pixels=min(local,1.-local)/max(fwidth(local),vec2(.00001));
        float line=1.-smoothstep(.12,1.08,min(pixels.x,pixels.y));
        float sun=smoothstep(.94,1.,local.y)+smoothstep(.956,1.,local.x);
        paint=paint*(1.-.68*line)+line*sun*vec3(.27,.114,.066)*(.26+1.4*worn.r);
        float distanceToEye=length(location);
        float veil=sin(location.x*.55+location.z*.41)*.42+sin(location.z*.29);
        float fog=1.-smoothstep(-3.,2.5,location.y+veil*.77);
        float mist=.04+.36*fog+.83*smoothstep(13.,74.,distanceToEye);
        vec3 air=mix(vec3(.055,.063,.145),vec3(.135,.169,.305),fog);
        gl_FragColor=vec4(mix(paint,air,min(mist,.98)),1.);
        #include <colorspace_fragment>
      }
    `
  });
  const pitch=21,count=10,parts=[];
  const dummy=new T.Object3D();
  const basalt=0x302d47,shale=0x454461,rust=0x894d45,sand=0x956657;
  const metal=0x1e2031,edge=0x867280,black=0x0c1026;
  function block(color,x,y,z,w,h,d,rz=0,rx=0,ry=0){
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);
    dummy.rotation.set(rx,ry,rz);dummy.updateMatrix();
    parts.push([color,dummy.matrix.clone()]);
  }
  function tower(x,z,top,s){
    // Lower walls plunge into the gap. Floors above have independently
    // fractured ends and missing panes, with the empty bays open to the sky.
    const w=random(3.5,5.1),d=random(4.9,7.7),floor=random(.94,1.23);
    const stone=random()<.5?basalt:shale;
    const shell=top-4*floor;
    block(stone,x,(shell-9)*.5,z,w,9+shell,d);
    const cols=5,rows=5,near=Math.abs(x)<27;
    const spans=Array.from({length:cols+1},()=>Math.floor(random(.1,3.5)));
    const foot=x-s*w*.5;
    for(let j=0;j<=cols;j++){
      const height=spans[j]*floor+random(.1,1.08);
      const a=foot+s*w*j/cols;
      block(stone,a,shell+height*.5,z+d*.5,.176,height,.21);
      block(rust,a,shell+height+.22,z+d*.5,.033,.57,.031,random(-.42,.42));
      for(let i=0;i<spans[j]&&j<cols;i++){
        const y=shell+i*floor;
        block(i===0?stone:edge,a+s*w/cols*.5,y,z+d*.5,w/cols+.015,.106,.184);
        if(i<spans[j+1]&&random()<.6){
          block(random()<.041?0xf3a26d:black,a+s*w/cols*.5,y+.46*floor,z+d*.5-.083,w/cols,.89*floor,.021);
        }
      }
    }
    // The driver's side wall passes closest to the viewing position.
    for(let j=0;j<=rows;j++){
      const b=z+d*(.5-j/rows),h=top-shell-random(.05,1.92);
      const width=random(.106,.207);
      block(shale,foot,shell+h*.5,b,width,h,.166);
      if(j<rows){
        block(metal,foot,shell+h+.14,b,.029,.59,.032,random(-.44,.44),random(-.48,.58));
        const tiers=random()<.55?2:3,span=d/rows;
        block(random()<.14?rust:shale,foot+s*.23,shell+floor*tiers*.5,b-span*.5,.34,tiers*floor,span);
        if(!near)continue;
        // Fragments of hanging wall, bent steel and chipped concrete caps.
        for(let k=0;k<3;k++){
          const end=shell+h+random(-.17,.032);
          block(k===0?edge:stone,foot-s*.033,end,b+random(-.08,.08),
            random(.085,.196),random(.07,.18),random(.07,.17),random(-.71,.72),random(-.84,.84));
        }
        block(rust,foot-s*.068,shell+h+.163,b+.05,.015,random(.26,.73),.022,.05,random(-.54,.28));
        if(j===1||j===3){
          block(basalt,foot+s*.025,shell+h-.19,b-span*.29,.17,.23,span*.66,.06,random(-.48,.48));
          block(metal,foot-s*.141,shell+h*.41,b,.052,h*.84,.067);
          block(sand,foot-s*.15,shell+h*.66,b-.038,.038,.124,.089);
        }
        if(random()<.5){
          const y=shell+floor*tiers-.36;
          block(black,foot-s*.012,y,b-span*.43,.096,.58,span*.61);
          block(edge,foot-s*.085,y-.3,b-span*.43,.16,.082,span*.77,0,.033);
          block(random()<.24?0xff8851:shale,foot-s*.069,y+.05,b-span*.42,.025,.42,.058,.018,.11);
        }
      }
    }
    for(let i=0;i<4;i++){
      const y=shell+i*floor,l=d*(i===0?1:random(.49,.96)),run=random(.3,.78);
      block(stone,foot+s*w*.41,y,z-d*.5+l*.5,w*.89,.14,l);
      block(i===3?sand:edge,foot-s*run*.46,y,z-d*.5+l*.5,run,.073,l);
      block(metal,foot-s*run*.46,y-.094,z-d*.5+l*.5,run,.088,l);
    }
    block(basalt,foot+s*.89,shell+floor*1.5,z-.45,.34,3*floor,d-.9);
    block(stone,foot,shell+floor*2,z-d*.5,.31,4.1*floor,.38);
    if(random()<.7)block(stone,foot-s*.52,top-.98,z-1,.177,1.91,.23,s*.67,.085);
    for(let j=0;j<8;j++){
      block(j%2?metal:rust,foot+s*random(0,w),shell+random(1.85,3.5),z-d*.5+.3,.056,random(.5,2.7),.068,random(-.4,.4));
    }
    if(!near)return;
    // A torn-away roof has two exposed ledges with a scrambled pile of tiles.
    const roof=shell+3*floor,run=d*random(.32,.72);
    block(shale,foot+s*.6,roof+.172,z-.52,1.92,.17,run,.1*s,random(-.32,.23));
    for(let i=0;i<29;i++){
      const a=random(-.8,.8),b=random(-1.56,1.52),size=random(.04,.345);
      block([edge,basalt,shale,stone,sand][i%5],foot+s*(.21+a),roof+size*.4+.38-.19*Math.abs(b),z-.43+b,
        .17+size*1.37,.081+size,size*1.63,random(-.45,.48),random(-.85,.85),random(-1.2,1.2));
    }
    const xf=foot-s*.82;
    for(let j=0;j<3;j++){
      const y=roof-j*floor;
      block(metal,xf,y-.32,z-.81,.036,.64,.035,0,-.45);
      block(edge,xf+s*.036,y-.48,z-1.43,.046,.051,1.04,0,.19);
      if(j===1){
        block(0xbd6748,xf,y+.07,z-1.3,.116,.11,1.4);
        block(0xffb56c,xf-s*.061,y+.07,z-1.3,.014,.032,.53);
      }
    }
    // Slack service lines sag unevenly between two surviving piers.
    for(let i=0;i<10;i++){
      const q=i*.1,r=q+.1,span=d*.8;
      const path=u=>top-.63-u-.92*Math.sin(u*Math.PI);
      const dy=path(r)-path(q),dz=span*.1;
      block(metal,foot-s*.201,(path(q)+path(r))*.5,z+span*(.45-q),
        .021,.022,Math.hypot(dy,dz)+.015,0,Math.atan2(dy,dz));
    }
  }
  const sections=[],dust=[];
  const plume=kit.texture(128,c=>{
    for(let i=0;i<64;i++){
      const x=random(24,104),y=random(33,95),r=random(12,24);
      const g=c.createRadialGradient(x,y,1,x,y,r);
      g.addColorStop(0,'#ffffff51');g.addColorStop(1,'#ffffff00');
      c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
    }
  });
  for(let i=0;i<count;i++){
    block(basalt,0,-9,-pitch*.5,132,.28,pitch+.01);
    for(const s of [-1,1]){
      for(let j=0;j<3;j++){
        const far=s*random(28,51);
        tower(far,-3-j*7,random(4.8,8.3),s);
      }
      // The nearest corner stays outside the pilot's eight-metre envelope.
      tower(s*random(14.3,18.4),-5,random(2.38,3.4),s);
      tower(s*random(15.6,23),-14,random(3.24,5.06),s);
      // Broken access viaducts and girders a few storeys below the seat.
      for(let j=0;j<5;j++){
        const z=-1-j*4.2,y=1.23+.38*Math.sin(z*.67+i);
        block(shale,s*11.42,y,z,3.37,.34,4.25,s*.14,.062);
        block(metal,s*10.44,y-.58,z,.28,1.03,4.18,.29*s,.062);
        block(rust,s*10.18,y-.31,z,.43,.16,3.7,.16*s,.065);
        block(basalt,s*10.63,y-.73,z,1.38,1.53,1.62,-s*.19,.16);
      }
      const pole=s*10.64;
      block(metal,pole,-2.96,-14,.079,10.7,.093,-.083*s);
      block(rust,pole+.22*s,2.36,-14,.54,.079,.1,-.08*s);
      block(sand,pole-.18*s,2.389,-14,.42,.058,.146);
      for(let k=0;k<19;k++){
        const size=random(.23,1.42);
        block(k%2?shale:basalt,s*random(10.5,13.65),random(.13,1.1),random(-20,0),
          size*1.58,size,size*1.38,random(-.62,.51),random(-.38,.38),random(-.48,.48));
      }
    }
    const strip=new T.InstancedMesh(unit,surface,parts.length);
    parts.forEach(([color,m],index)=>{
      strip.setMatrixAt(index,m);
      strip.setColorAt(index,new T.Color(color));
    });
    for(const s of [-1,1]){
      const veil=new T.Sprite(new T.SpriteMaterial({
        map:plume,color:i%3?0x9cadd1:0xc795af,transparent:true,depthWrite:false,opacity:.36
      }));
      veil.position.set(s*12,-.08,-10.4);
      veil.scale.set(13.2,4.74,1);
      strip.add(veil);dust.push({veil,phase:2*i+s});
    }
    sections.push(strip);street.add(strip);parts.length=0;
  }
  return (distance,t)=>{
    street.position.x=.047*Math.sin(distance*.94);
    street.position.y=.048*Math.sin(distance*1.88)+.008*Math.cos(distance*3.76);
    const period=count*pitch;
    for(let i=0;i<count;i++){
      const strip=sections[i];
      strip.position.z=(distance+(count-i)*pitch+128)%period-128;
      strip.visible=strip.position.z<80&&strip.position.z>-88;
    }
    for(const {veil,phase} of dust){
      veil.position.y=.67+.55*Math.cos(t*.23+phase);
      veil.material.rotation=.095*Math.sin(t*.32+phase);
      veil.material.opacity=(.37+.15*Math.cos(t*.52+phase))*
        (1-T.MathUtils.smoothstep(Math.abs(veil.parent.position.z-10.4),23,58));
    }
  };
}

function plumes({T,scene,texture,at},random){
  const map=texture(128,c=>{
    for(let i=0;i<80;i++){
      const x=random(29,99),y=random(29,99),r=random(8,29);
      const g=c.createRadialGradient(x,y,.1,x,y,r);
      g.addColorStop(0,'#ffffff58');g.addColorStop(.75,'#ffffff19');g.addColorStop(1,'#ffffff00');
      c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
    }
  });
  const smoke=[];
  for(const [u,v,d,scale] of [[620,347,74,1],[939,357,90,.56]]){
    for(let i=0;i<10;i++){
      const sprite=new T.Sprite(new T.SpriteMaterial({
        map,transparent:true,depthWrite:false,color:i%3?0x1c203b:0x62516b
      }));
      scene.add(sprite);
      smoke.push({sprite,origin:at(u,v,d),phase:i*.1,rate:scale*d/783});
    }
  }
  return t=>{
    for(const {sprite,origin,phase,rate} of smoke){
      const p=(phase+t*.052)%1;
      const x=158*p*p+3*Math.sin(p*23+t*.7);
      sprite.position.set(origin.x+x*rate,origin.y+184*p*rate,origin.z+1.7*p);
      const size=(14+111*p)*rate;
      sprite.scale.set(size,size*1.25,1);
      sprite.material.opacity=.28*Math.sin(p*Math.PI);
      sprite.material.rotation=phase*7+p*1.8;
    }
  };
}

function precipitation({T,scene,config},random){
  if(config.weather==='none'||!config.weatherIntensity)return;
  const rain=config.weather==='rain',n=Math.ceil(740*config.weatherIntensity);
  const data=Array.from({length:n},()=>{
    const a=random(-2.85,2.85),d=random(10,34);
    return [d*Math.sin(a),random(0,28),-d*Math.cos(a),random(.73,1.23)];
  });
  const geo=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(n*(rain?6:3)),3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',pos);
  const weather=rain?new T.LineSegments(geo,new T.LineBasicMaterial({
    color:0xffdfcd,transparent:true,depthWrite:false,opacity:.26
  })):new T.Points(geo,new T.PointsMaterial({
    color:0xffeadf,size:.094,transparent:true,depthWrite:false,opacity:.78
  }));
  weather.frustumCulled=false;scene.add(weather);
  return (t,distance)=>{
    for(let i=0;i<n;i++){
      const [x,y,z,v]=data[i],h=19-(y+t*v*(rain?13:1.4))%28;
      const b=z+.45*Math.sin(distance*.25+i);
      if(rain){
        pos.setXYZ(i*2,x+.043*h,h,b);
        pos.setXYZ(i*2+1,x+.043*h+.011,h+.267,b);
      }else pos.setXYZ(i,x+.27*Math.sin(t+i),h,b);
    }
    pos.needsUpdate=true;
  };
}

export function city(kit){
  let seed=30724;
  const random=(min=0,max=1)=>min+(max-min)*(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  dusk(kit);
  const travel=districts(kit,random),smoke=plumes(kit,random),weather=precipitation(kit,random);
  let last=0,distance=0;
  return (t,pace=1)=>{
    distance+=Math.min(.1,Math.max(0,t-last))*pace*1.18;
    last=t;
    travel(distance,t);smoke(t);weather?.(t,distance);
  };
}
