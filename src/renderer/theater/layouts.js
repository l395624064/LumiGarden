// Positions use CSS pixels. The caller owns the clock, including pause and resume.
(() => {
  'use strict';
  const aspect = 16 / 9;
  const tau = Math.PI * 2;
  const { min, max, sin, cos } = Math;
  const tile = (cx, cy, width, z = 1, opacity = 1) => ({
    x: cx - width / 2, y: cy - width / aspect / 2,
    w: width, h: width / aspect, z, opacity
  });

  // The label names the starting edge. Fill each band before moving inward.
  function edgeWindows(n,w,h,gap,scale,direction) {
    const vertical = direction === 'left' || direction === 'right';
    const limit = vertical ? 5 : 6;
    const bands = Math.ceil(n/limit);
    const across = vertical ? bands : Math.min(limit,n);
    const down = vertical ? Math.min(limit,n) : bands;
    // Reserve a full first column/row at the default size. Manual zoom may
    // use its empty space, but never push an existing screen out of view.
    gap = min(gap, w*.3/(max(across,limit)+1), h*.3/(max(down,limit)+1));
    const fitX = count => (w-gap)/count-gap;
    const fitY = count => ((h-gap)/count-gap)*aspect;
    const base = min(315, max(260,w*.216), vertical ? fitY(limit) : fitX(limit));
    const width = min(base*scale,fitX(across),fitY(down));
    const height = width/aspect;
    return Array.from({length:n}, (_,i) => {
      const band = Math.floor(i/limit), index = i%limit;
      const x = gap+(vertical ? band : index)*(width+gap);
      const y = gap+(vertical ? index : band)*(height+gap);
      return {x:direction==='right' ? max(0,w-width-x) : x,
        y:direction==='down' ? max(0,h-height-y) : y,
        w:width,h:height,z:i+1,opacity:1};
    });
  }

  function smallWindows(n,w,h,gap,scale,rand) {
    const target = min(315,max(260,w*.216))*scale;
    const size = min((w-3*gap)/2,(h-3*gap)*aspect/2,target);
    const height = size/aspect;
    const corners = [0,1,2,3];
    return Array.from({length:n}, (_,i) => {
      const [corner] = corners.splice(Math.floor(rand()*corners.length),1);
      const x = (corner%2)*w/2 + gap + rand()*(w/2-size-1.5*gap);
      const y = (corner>>1)*h/2 + gap + rand()*(h/2-height-1.5*gap);
      return {x,y,w:size,h:height,z:i+1,opacity:1};
    });
  }

  // Only random placement turns into a full collage at five screens.
  function collage(n,w,h,gap,scale,seed) {
    const rand = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
    if (n < 5) return smallWindows(n,w,h,gap,scale,rand);
    const columns = rand() < .5;
    const ratio = w / (h * aspect);
    const count = max(1,min(n,Math.round(Math.sqrt(n * (columns ? ratio : 1/ratio)))));
    const sizes = Array.from({length:count}, (_,i) =>
      Math.round((i+1)*n/count) - Math.round(i*n/count));
    const jitter = () => 1 + (rand()-.5)*.22*scale;
    const rects = [];
    function divide(total,weights,visit) {
      const sum = weights.reduce((a,b) => a+b,0);
      let pos = 0;
      weights.forEach((weight,i) => {
        const end = i === weights.length-1 ? total : pos + total*weight/sum;
        visit(pos,end-pos,i);
        pos = end;
      });
    }
    divide(columns?w:h, sizes.map(size=>jitter()/size), (start,span,i) => {
      divide(columns?h:w, Array.from({length:sizes[i]},jitter), (offset,length) => {
        const width = columns?span:length, height = columns?length:span;
        const x = columns ? start : offset;
        const y = columns ? offset : start;
        const inset = min(gap,width*.18,height*.18);
        const a = (width-inset)*min(1,scale), b = (height-inset)*min(1,scale);
        rects.push({x:x+(width-a)/2,y:y+(height-b)/2,w:a,h:b,z:rects.length+1,opacity:1});
      });
    });
    for (let i=rects.length-1;i>0;i--) {
      const j = Math.floor(rand()*(i+1));
      [rects[i],rects[j]] = [rects[j],rects[i]];
    }
    return rects;
  }

  function rows(n, w, h, gap, scale, sizes) {
    const moving = !!sizes;
    const target = moving ? min(230, max(175, w * .153)) * scale : Infinity;
    // Try all lane counts. Splitting a short row between its neighbours keeps
    // the last video of an incomplete grid from sitting alone in a corner.
    let best = 0, count = 1;
    for (let r = 1; r <= n; r++) {
      const columns = Math.ceil(n / r);
      const width = min(target, (w - gap) / columns - gap, ((h - gap) / r - gap) * aspect);
      // Once the small-screen target fits, prefer more independent lanes.
      if (width > best || (moving && width === best)) { best = width; count = r; }
    }
    const width = moving ? best : best * min(1, scale*.9);
    const cells = [];
    for (let r = 0; r < count; r++) {
      const columns = Math.round(n * (r + 1) / count) - cells.length;
      const cy = h / 2 + (r - (count - 1) / 2) * (moving ? h / count : width / aspect + gap);
      for (let c = 0; c < columns; c++) {
        if (moving) {
          // Equal phase spacing on the lane reserves room for the widest
          // tile. Each wraps only after its own right edge leaves the stage.
          const stagger = ((r * .618 + .29) % 1 - .5) * .72;
          cells.push({ cy, size: width * sizes[cells.length],
            phase: (c + .5 + stagger) / columns, period: 17 + (r * 7) % 6 });
        } else {
          cells.push(tile(w / 2 + (c - (columns - 1) / 2) * (width + gap), cy, width));
        }
      }
    }
    if (!moving) return () => cells;
    return (seconds,clocks) => cells.map(({ cy, size, phase, period },i) => {
      const progress = (phase + (clocks?.[i] ?? seconds) / period) % 1;
      return tile(w + size / 2 - progress * (w + size), cy, size);
    });
  }

  function spotlight(n, w, h, gap, scale, focus) {
    const cx = w / 2, cy = h / 2, W = w - 2 * gap, H = h - 2 * gap;
    if (n === 1) return [tile(cx, cy, min(W, H * aspect) * min(scale, 1))];
    const others = n - 1;
    const horizontal = others <= 2
      ? (W > H * aspect ? 0 : others)
      : Math.round(others * W / (W + H * aspect * .67));
    const vertical = others - horizontal;
    const nx = Math.ceil(horizontal / 2), ny = Math.ceil(vertical / 2);
    // The entire left/right stack must fit between the top and bottom rows.
    const layers = ny + (nx ? 2 : 0);
    const thumb = min(min(W, H * aspect) * .19,
      nx ? (W + gap) / nx - gap : Infinity,
      ((H + gap) / layers - gap) * aspect);
    const reserved = thumb * min(1, 1 - (scale - 1) * .76);
    const main = min(W - (ny ? 2 * (reserved + gap) : 0),
      H * aspect - (nx ? 2 * (reserved + aspect * gap) : 0)) * min(1, scale);
    const small = reserved * min(1, scale);
    const stack = max(main / aspect, ny * (small / aspect + gap) - gap);
    const result = [];
    function strip(count, side, sign) {
      for (let i = 0; i < count; i++) {
        const offset = i - (count - 1) / 2;
        const x = side ? sign * (main / 2 + small / 2 + gap) : offset * (small + gap);
        const y = side ? offset * (small / aspect + gap) : sign * ((stack + small / aspect) / 2 + gap);
        result.push(tile(cx + x, cy + y, small, 1, .88));
      }
    }
    strip(horizontal - nx, false, -1);
    strip(vertical - ny, true, -1);
    strip(ny, true, 1);
    strip(nx, false, 1);
    result.splice(focus, 0, tile(cx, cy, main, 2));
    return result;
  }

  // A single orthographic camera for the coastlines, the graticule and every
  // screen's local east and down vectors. Depth is positive on the near side.
  const ca = cos(.24), sa = sin(.24), cb = cos(.18), sb = sin(.18);
  function camera(angle) {
    const c = cos(angle), s = sin(angle);
    return (v, out = {}) => {
      const horizontal = c * v[0] - s * v[2];
      const forward = s * v[0] + c * v[2];
      const vertical = ca * v[1] - sa * forward;
      out.x = cb * horizontal + sb * vertical;
      out.y = sb * horizontal - cb * vertical;
      out.z = sa * v[1] + ca * forward;
      return out;
    };
  }

  function location(lon, lat) {
    const x = sin(lon), z = cos(lon), r = cos(lat), y = sin(lat);
    return {
      normal: [x*r, y, z*r],
      east: [z, 0, -x],
      down: [x*y, -r, z*y]
    };
  }
  const dot = (a,b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];

  // Keep the best separated of a set of random candidates. Sample uniformly
  // in sin(latitude), away from the poles where a frame would be nearly flat.
  function anchor(points, angle, random, front) {
    const signed = () => random()*2 - 1;
    if (!points.size) return location(angle + signed()*.44, .20 + signed()*.38);
    const project = camera(angle);
    let best, score = Infinity;
    for (let i=0; i<160; i++) {
      const p = location(tau*random(), Math.asin(signed()*.82));
      let nearest = -1;
      for (const other of points.values()) nearest = max(nearest, dot(p.normal, other.normal));
      // At entry leave some space on the near side for the opening shot.
      // Thereafter every patch stays fixed, including those out of sight.
      if (front) nearest += max(0,.49-project(p.normal).z)*3.6;
      if (nearest < score) { best = p; score = nearest; }
      if (front && score<.60) break;
    }
    return best;
  }

  function sphere(points, w, h, radius, scale) {
    // Limit each panel to its own patch, even at the largest slider setting.
    let separation = 2;
    for (let i=0; i<points.length; i++) {
      for (let j=0; j<i; j++)
        separation = min(separation, Math.sqrt(2 - 2*dot(points[i].normal, points[j].normal)));
    }
    const base = min(separation*.73, .67 - .01*min(24,points.length));
    const width = radius * min(separation*.84, .85, base*scale);
    return project => points.map(p => {
      const center = project(p.normal), right = project(p.east), down = project(p.down);
      const r = tile(w/2 + radius*center.x, h/2 + radius*center.y, width,
        1 + Math.round(max(0,center.z)*1000), min(1,max(0,center.z/.16)));
      // The 2x2 determinant equals the facing depth. A frame narrows to an
      // edge at the horizon and is culled before it could become mirrored.
      r.matrix = [right.x, right.y, down.x, down.y];
      r.depth = center.z;
      return r;
    });
  }

  // Coarse coastlines in longitude/latitude. Sample the interiors at almost
  // equal distances on the sphere so the dots don't bunch up near the poles.
  let mesh;
  function earthMesh() {
    if (mesh) return mesh;
    const coast = [
      [-168,66,-151,71,-130,70,-105,73,-87,70,-80,63,-96,58,-80,51,-77,62,-56,52,-71,45,-81,32,-81,25,-89,30,-96,28,-95,19,-87,22,-83,10,-78,8,-83,8,-95,16,-107,22,-124,42,-126,53,-141,60,-163,55,-158,62],
      [-73,78,-35,84,-16,80,-23,69,-45,59,-53,67,-56,76],
      [-81,8,-71,12,-58,7,-51,1,-35,-6,-39,-19,-48,-25,-56,-37,-68,-55,-74,-50,-75,-19,-81,-5],
      [-17,16,-15,29,0,36,11,37,20,32,32,31,43,12,51,11,42,-2,40,-15,32,-27,20,-35,14,-29,9,-8,9,5,-3,5,-11,7],
      [-9,36,-10,44,-1,44,-5,49,9,55,5,60,16,69,31,71,23,58,33,65,52,69,69,67,97,77,118,72,141,73,162,68,180,69,180,63,164,60,157,51,153,58,138,54,132,42,128,42,129,35,124,39,121,31,112,22,107,21,109,12,105,9,100,15,103,2,98,8,94,21,88,22,78,8,71,22,59,25,57,20,45,13,35,31,27,37,39,42,25,41,23,37,14,45,18,40,15,38,9,44,2,42],
      [112,-22,122,-17,131,-12,139,-17,143,-11,153,-26,149,-37,138,-35,133,-31,115,-35],
      [130,32,140,37,142,44,146,43,140,35,132,31],
      [95,6,106,0,117,-8,106,-7],[109,0,119,7,118,-3,112,-4],
      [131,-2,142,-2,151,-10,137,-7],[120,19,126,9,123,5,119,14],
      [44,-23,49,-12,51,-16,46,-25],[-7,50,-5,58,1,53,0,50],
      [166,-46,178,-36,174,-42,168,-47],[-84,23,-75,21,-78,20]
    ];
    function inside(p, lon, lat) {
      let inLand = false;
      for (let j = p.length - 2, i = 0; i < p.length; j = i, i += 2) {
        const y = p[i + 1], other = p[j + 1];
        if ((y > lat) !== (other > lat) && lon < p[i] + (p[j] - p[i]) * (lat - y) / (other - y))
          inLand = !inLand;
      }
      return inLand;
    }
    const rad = tau / 360;
    function point(lon, lat) {
      const r = cos(lat * rad);
      return [sin(lon * rad) * r, sin(lat * rad), cos(lon * rad) * r];
    }
    const land = [], lines = [];
    for (let lat = -85; lat <= 85; lat += 2) {
      const step = 2 / cos(lat * rad);
      for (let lon = -180 + ((lat + 85) % 4) * step / 4; lon < 180; lon += step) {
        if (lat < -73 + 3 * sin(lon * .08) || coast.some(p => inside(p, lon, lat)))
          land.push(point(lon, lat));
      }
    }
    for (let lon = -180; lon < 180; lon += 15)
      lines.push(Array.from({length: 61}, (_, i) => point(lon, i * 3 - 90)));
    for (let lat = -75; lat <= 75; lat += 15)
      lines.push(Array.from({length: 121}, (_, i) => point(i * 3 - 180, lat)));
    return mesh = { land, lines };
  }

  function earth(host, w, h, radius) {
    const cx = w / 2, cy = h / 2;
    const layers = [];
    // Keep the stars still and attach the halo to the planet layer in CSS.
    // Only the planet's rectangle needs
    // repainting when time advances, even in a maximised 4K window.
    function layer(width, height) {
      const canvas = host.ownerDocument.createElement('canvas');
      const dpi = min(host.ownerDocument.defaultView.devicePixelRatio || 1, 1.75, 2200 / width, 1400 / height);
      canvas.width = Math.ceil(width * dpi);
      canvas.height = Math.ceil(height * dpi);
      canvas.style.cssText = 'position:absolute;pointer-events:none;left:' + (w-width)/2 +
        'px;top:' + (h-height)/2 + 'px;width:' + width + 'px;height:' + height + 'px';
      canvas.setAttribute('aria-hidden', 'true');
      host.append(canvas);
      layers.push(canvas);
      const ctx = canvas.getContext('2d');
      ctx.setTransform(canvas.width/width, 0, 0, canvas.height/height, canvas.width/2, canvas.height/2);
      return ctx;
    }
    function gradient(ctx, x, y, r, stops) {
      const paint = ctx.createRadialGradient(x, y, 0, 0, 0, r);
      for (const [at, color] of stops) paint.addColorStop(at, color);
      return paint;
    }
    const sky = layer(w, h);
    sky.fillStyle = gradient(sky, 0, 0, radius * 2.65,
      [[0,'#164755'],[.37,'#113847'],[.48,'#0d212d'],[.8,'#08111c'],[1,'#060d15']]);
    sky.fillRect(-cx, -cy, w, h);
    for (let i = 1; i < 210; i++) {
      sky.fillStyle = i % 5 ? '#78a9c33b' : '#b4e7f481';
      const s = i % 7 ? 1 : 1.6;
      sky.fillRect(w * ((i * .618034) % 1) - cx, cy * sin(i * i * 7.5), s, s);
    }
    const {land, lines} = earthMesh();
    const half = radius + 4, ctx = layer(2 * half, 2 * half);
    const ocean = gradient(ctx, -.38 * radius, -.51 * radius, radius,
      [[0,'#1b5966'],[.53,'#0e354a'],[.88,'#071d33'],[.975,'#0b3448'],[1,'#3c8791']]);
    const light = gradient(ctx, -.48 * radius, -.48 * radius, radius,
      [[0,'#a4f4d9'],[.6,'#48c6bc'],[.92,'#2a869c'],[1,'#56b4bd']]);
    const v2 = {};
    function paint(project) {
      ctx.clearRect(-half, -half, 2 * half, 2 * half);
      ctx.fillStyle = ocean;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, tau);
      ctx.fill();
      ctx.strokeStyle = '#86e8e12c';
      ctx.lineWidth = .8;
      ctx.beginPath();
      for (const row of lines) {
        let visible = false;
        for (const v of row) {
          const {x,y,z} = project(v,v2);
          if (z > 0) {
            if (visible) ctx.lineTo(x*radius,y*radius); else ctx.moveTo(x*radius,y*radius);
          }
          visible = z > 0;
        }
      }
      ctx.stroke();
      ctx.fillStyle = light;
      ctx.beginPath();
      for (const v of land) {
        const {x,y,z} = project(v,v2);
        if (z <= 0) continue;
        const d = max(.72, radius * .0067) * (.46 + .54 * z);
        ctx.moveTo(x*radius+d, y*radius);
        ctx.arc(x*radius, y*radius, d, 0, tau);
      }
      ctx.fill();
    }
    return { paint, destroy: () => layers.forEach(canvas => canvas.remove()) };
  }

  function createLayouts(host, random = Math.random) {
    let danmakuSizes = new Map(), freeSeed;
    const points = new Map();
    let previous, layout, background, frame, lastAngle, offset = 0;
    function destroy() {
      danmakuSizes.clear();
      background?.destroy();
      previous = layout = background = frame = null;
      points.clear();
      offset = 0;
    }
    function scatter() { points.clear(); freeSeed = null; previous = null; }
    function turn(radians) { offset -= radians; }
    function draw(mode, n, w, h, scale = 1, focus = 0, seconds = 0, ids, options = {}) {
      if (!(n > 0 && w > 0 && h > 0)) { destroy(); return []; }
      scale = min(1.45, max(.55, scale));
      focus = min(n - 1, max(0, focus));
      const angle = 1.77 + offset - seconds*tau/42;
      const key = [mode, n, w, h, scale, focus, options.gap];
      if (mode === 'free') key.push(options.direction);
      if (mode === 'danmaku' && ids) key.push(...ids);
      if (mode === 'globe' && ids) key.push(...ids);
      if (!previous || key.length !== previous.length || key.some((v,i)=>v !== previous[i])) {
        const capacity = mode==='free' ? max(4,n) : n;
        const gap = Number.isFinite(options.gap)
          ? min(options.gap,min(w,h)*.28/Math.ceil(Math.sqrt(capacity))) / max(1,scale)
          : min(12, min(w, h) * .014, min(w,h)*.65/n) / max(1, scale);
        if (mode === 'globe') {
          const radius = min(w,h)*.47;
          const keys = ids || Array.from({length:n}, (_,i) => i);
          for (const id of points.keys()) if (!keys.includes(id)) points.delete(id);
          const opening = !points.size && n>2 ? Math.ceil(.55*n) : 0;
          for (const id of keys) if (!points.has(id))
            points.set(id,anchor(points,angle,random,points.size<opening));
          layout = sphere(keys.map(id=>points.get(id)),w,h,radius,scale);
          frame = null;
          if (host && (!background || previous?.[2] !== w || previous?.[3] !== h)) {
            background?.destroy();
            background = earth(host,w,h,radius);
            host.parentElement?.style.setProperty('--planet-radius',radius+'px');
          }
        } else {
          background?.destroy();
          background = null;
          if (mode === 'free') {
            const direction = options.direction || 'right';
            const fixed = direction === 'random'
              ? collage(n,w,h,gap,scale,freeSeed ??= Math.floor(random()*4294967296))
              : edgeWindows(n,w,h,gap,scale,direction);
            layout = () => fixed;
          } else if (mode === 'focus') {
            const fixed = spotlight(n, w, h, gap, scale, focus);
            layout = () => fixed;
          } else if (mode === 'danmaku') {
            // Stable per video, including after shuffle, resize and zoom.
            const keys = ids || Array.from({length:n}, (_,i) => i);
            danmakuSizes = new Map(keys.map(id => [id, danmakuSizes.get(id) ?? (.78 + .22 * random())]));
            layout = rows(n, w, h, gap, scale, [...danmakuSizes.values()]);
          } else layout = rows(n, w, h, gap, scale);
        }
        previous = key;
      }
      if (mode !== 'globe') return layout(seconds, options.clocks);
      // Cache the entire pose, including the projected screens, between paints.
      if (frame && Math.abs(angle-lastAngle) < .003) return frame;
      const project = camera(angle);
      background?.paint(project);
      lastAngle = angle;
      return frame = layout(project);
    }
    return { draw, turn, scatter, destroy };
  }
  if (typeof window !== 'undefined') window.createLayouts = createLayouts;
  else module.exports = { createLayouts };
})();
