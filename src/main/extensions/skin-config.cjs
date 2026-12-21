'use strict';

const { crc32, deflateSync } = require('node:zlib');
const { isDeepStrictEqual } = require('node:util');

const MAX_IMAGE = 8 * 1024 * 1024;
const MAX_BASE64 = Math.ceil(MAX_IMAGE / 3) * 4;
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const areas = ['home','result','favorites','localLibrary','browser','sites','extensions','companion','settings','player'];
const fields = ['id','name','accent','base','shade','backgrounds','cardBorder','windowBorder'];
const borderFields = ['color','width','image'];

function requireImage(ok, message = '图片结构或尺寸信息损坏') {
  if (!ok) throw Error(message);
}
function dimensions(w, h, frames = 1) {
  requireImage(w > 0 && h > 0 && w <= 4096 && h <= 4096, '图片宽高须在 1 至 4096 像素之间');
  requireImage(frames > 0 && frames <= 240 && w * h * frames <= 128000000,
    '动图最多 240 帧，画布像素数乘帧数不能超过 1.28 亿');
}

// Inspect container boundaries and canvas dimensions before sending any
// image to Chromium. The schema never accepts file paths or CSS expressions.
function png(b,staticOnly=false) {
  let w, h, count = 0, frames = 0, pixels = false;
  for (let i = 8; i + 12 <= b.length;) {
    const size = b.readUInt32BE(i), type = b.toString('latin1', i + 4, i + 8);
    const start = i + 8, end = start + size;
    requireImage(end + 4 <= b.length && crc32(b.subarray(i + 4, end)) === b.readUInt32BE(end));
    if (type === 'IHDR') {
      requireImage(i === 8 && size === 13);
      w = b.readUInt32BE(start);
      h = b.readUInt32BE(start + 4);
      dimensions(w,h);
      requireImage(b[start + 10] === 0 && b[start + 11] === 0 && b[start + 12] <= 1);
    } else {
      requireImage(w);
      if (type === 'acTL') {
        requireImage(!staticOnly,'商城封面须为静态图片');
        requireImage(!count && !pixels && size === 8);
        count = b.readUInt32BE(start);
        dimensions(w,h,count);
      } else if (type === 'fcTL') {
        requireImage(size === 26 && ++frames <= count);
        const fw = b.readUInt32BE(start + 4), fh = b.readUInt32BE(start + 8);
        requireImage(fw && fh && fw + b.readUInt32BE(start + 12) <= w && fh + b.readUInt32BE(start + 16) <= h);
      } else if (type === 'IDAT' && size) pixels = true;
      else if (type === 'IEND') {
        requireImage(!size && end + 4 === b.length && pixels && count === frames);
        return;
      }
    }
    i = end + 4;
  }
  requireImage(false);
}

function gif(b) {
  const w = b.readUInt16LE(6), h = b.readUInt16LE(8);
  dimensions(w,h);
  const palette = flags => (flags & 128) ? 6 << (flags & 7) : 0;
  let i = 13 + palette(b[10]), frames = 0;
  while (i < b.length) {
    const block = b[i++];
    if (block === 0x3b) {
      requireImage(i === b.length && frames);
      return;
    }
    if (block === 0x2c) {
      dimensions(w,h,++frames);
      const fw = b.readUInt16LE(i+4), fh = b.readUInt16LE(i+6);
      requireImage(fw && fh && b.readUInt16LE(i) + fw <= w && b.readUInt16LE(i+2) + fh <= h);
      i += 9 + palette(b[i+8]);
      requireImage(b[i] >= 2 && b[i] <= 8 && b[i+1]);
      i++;
    } else {
      requireImage(block === 0x21);
      i++; // extension label
    }
    while (b[i]) i += b[i] + 1;
    i++;
  }
  requireImage(false);
}

function jpeg(b, requiredSize) {
  let i = 2, frame = false, scan = false;
  while (i < b.length) {
    requireImage(b[i] === 0xff);
    while (b[i] === 0xff) i++;
    const marker = b[i++];
    if (marker === 0xd9) {
      requireImage(scan && i === b.length);
      return;
    }
    if (scan && (marker === 0 || (marker >= 0xd0 && marker <= 0xd7))) {
      // Byte stuffing and restart markers within an entropy-coded scan.
    } else {
      const size = b.readUInt16BE(i);
      requireImage(size >= 2 && i + size <= b.length);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4,0xc8,0xcc].includes(marker)) {
        requireImage(!frame && !scan && size >= 11 && [0xc0,0xc1,0xc2].includes(marker));
        const width = b.readUInt16BE(i+5), height = b.readUInt16BE(i+3);
        dimensions(width,height);
        if (requiredSize) requireImage(width === requiredSize[0] && height === requiredSize[1],
          'JPEG 贴图尺寸须为 ' + requiredSize.join(' × '));
        frame = true;
      }
      if (marker === 0xda) {
        requireImage(frame && size >= 8 && i + size < b.length - 2);
        scan = true;
      }
      i += size;
    }
    if (scan) {
      i = b.indexOf(0xff,i);
      requireImage(i !== -1);
    }
  }
  requireImage(false);
}

function webp(b) {
  requireImage(b.readUInt32LE(4) + 8 === b.length);
  const read24 = offset => b.readUIntLE(offset,3);
  let w, h, animated = false, frames = 0, animationHeader = false;
  function chunks(i, stop, fw, fh) {
    let seen = false;
    while (i < stop) {
      const type = b.toString('latin1',i,i+4), size = b.readUInt32LE(i+4), p = i + 8;
      i = p + size + (size & 1);
      requireImage(i <= stop);
      if (type === 'VP8X') {
        requireImage(!fw && p === 20 && size === 10);
        animated = Boolean(b[p] & 2);
        w = read24(p+4) + 1;
        h = read24(p+7) + 1;
        dimensions(w,h);
      } else if (type === 'ANIM') {
        requireImage(!fw && animated && !animationHeader && size === 6);
        animationHeader = true;
      } else if (type === 'ANMF') {
        requireImage(!fw && animationHeader && size >= 16);
        dimensions(w,h,++frames);
        const width = read24(p+6) + 1, height = read24(p+9) + 1;
        requireImage(2 * read24(p) + width <= w && 2 * read24(p+3) + height <= h);
        chunks(p+16,p+size,width,height);
      } else if (type === 'VP8 ' || type === 'VP8L') {
        requireImage(!seen && (fw || !animated));
        let width, height;
        if (type === 'VP8 ') {
          requireImage(size > 10 && b.readUIntBE(p+3,3) === 0x9d012a);
          width = b.readUInt16LE(p+6) & 0x3fff;
          height = b.readUInt16LE(p+8) & 0x3fff;
        } else {
          requireImage(size > 5 && b[p] === 0x2f);
          const bits = b.readUInt32LE(p+1);
          width = (bits & 0x3fff) + 1;
          height = ((bits >>> 14) & 0x3fff) + 1;
        }
        dimensions(width,height);
        requireImage(!(fw || w) || (width === (fw || w) && height === (fh || h)));
        seen = true;
      } else requireImage(['ALPH','ICCP','EXIF','XMP '].includes(type));
    }
    requireImage(seen || (!fw && animated && frames));
  }
  chunks(12,b.length);
}

function imageData(buffer, {jpegSize,staticOnly} = {}) {
  requireImage(Buffer.isBuffer(buffer) && buffer.length > 0 && buffer.length <= MAX_IMAGE, '图片文件不能为空且最大为 8 MiB');
  let type;
  try {
    if (buffer.subarray(0,8).equals(PNG)) { png(buffer,staticOnly); type = 'png'; }
    else if (/^GIF8[79]a$/.test(buffer.toString('latin1',0,6))) { gif(buffer); type = 'gif'; }
    else if (buffer[0] === 0xff && buffer[1] === 0xd8) { jpeg(buffer,jpegSize); type = 'jpeg'; }
    else if (buffer.toString('latin1',0,4) === 'RIFF' && buffer.toString('latin1',8,12) === 'WEBP') { webp(buffer); type = 'webp'; }
    else throw Error('仅支持 PNG、JPEG、GIF 或 WebP 图片');
  } catch (e) {
    if (e instanceof RangeError) throw Error('图片数据不完整');
    throw e;
  }
  return 'data:image/' + type + ';base64,' + buffer.toString('base64');
}

function inline(value) {
  if (value === '') return '';
  const prefix = typeof value === 'string' && /^data:image\/(?:png|jpeg|gif|webp);base64,/.exec(value)?.[0];
  if (!prefix || value.length - prefix.length > MAX_BASE64) throw Error('图片需为内嵌的 PNG、JPEG、GIF、WebP，每张最大 8 MiB');
  // Node's base64 decoder is permissive. Require an exact canonical round trip.
  if (imageData(Buffer.from(value.slice(prefix.length),'base64')) !== value) throw Error('图片类型或 Base64 编码不符');
  return value;
}

// A store card may carry a small static raster. It must not refer to a
// remote origin, a ZIP entry, an animated asset or a scriptable document.
function storeCover(value) {
  const match=typeof value==='string'&&value.length<=16410&&/^data:image\/(png|jpeg|webp);base64,/.exec(value);
  if(!match)throw Error('商城封面仅支持内嵌 PNG、JPEG 或 WebP 缩略图');
  const bytes=Buffer.from(value.slice(match[0].length),'base64');
  if(bytes.length>12288||imageData(bytes,{staticOnly:true})!==value)throw Error('商城封面限 12 KiB，图片格式或编码无效');
  if(match[1]==='webp'&&bytes.toString('ascii',12,16)==='VP8X'&&(bytes[20]&2))
    throw Error('商城封面须为静态图片');
  return value;
}

function record(input, allowed) {
  if (!input || typeof input !== 'object' || ![Object.prototype,null].includes(Object.getPrototypeOf(input)))
    throw Error('需要普通 JSON 对象');
  for (const key of Reflect.ownKeys(input)) {
    const descriptor = Object.getOwnPropertyDescriptor(input,key);
    if (!allowed.includes(key) || !descriptor.enumerable || !Object.hasOwn(descriptor,'value'))
      throw Error('存在不支持的皮肤字段');
  }
  return input;
}
function color(value) {
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) throw Error('颜色必须是 #RRGGBB 格式');
  return value.toLowerCase();
}
function border(input = {}, fallback) {
  const { color:fill = fallback, width = 0, image = '' } = record(input,borderFields);
  if (!Number.isInteger(width) || width < 0 || width > 14) throw Error('边框宽度必须是 0 至 14 的整数');
  return {color:color(fill), width, image:inline(image)};
}
function normalize(input) {
  const {id,name,accent='#55d9bc',base='#101214',shade=0.65,backgrounds={},cardBorder,windowBorder} = record(input,fields);
  if (typeof id !== 'string' || !/^[a-z][a-z0-9_-]{0,39}$/.test(id) || ['constructor','prototype'].includes(id))
    throw Error('id 应以小写字母开头，仅含小写字母、数字、下划线或短横线，最长 40 位');
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 72 || Array.from(name.trim()).length > 36 ||
      /[\p{Cc}\p{Cf}<>]|(?:https?|file|data|javascript|vbscript)\s*:|[\\/]{2}/iu.test(name))
    throw Error('名称应为 1 至 36 字的纯文本');
  if (!Number.isFinite(shade) || shade < 0 || shade > 1) throw Error('遮罩浓度须在 0 至 1 之间');
  record(backgrounds,areas);
  return {id,name:name.trim(),accent:color(accent),base:color(base),shade,
    backgrounds:Object.fromEntries(areas.map(key => [key,inline(Object.hasOwn(backgrounds,key) ? backgrounds[key] : '')])),
    cardBorder:border(cardBorder,'#30373e'),windowBorder:border(windowBorder,'#55d9bc')};
}

// A previous installation may have exported the illustrated or the
// redistributable placeholder variant. Compare full normalized records
// so a reserved ID cannot be reused with arbitrary artwork or settings.
function archivedLumi(skin) {
  return skin.id==='lumi-rain' && [
    '4f9e71bcede1af539bd76246ef2189be7654b18c980dde2c4c93e3e58d641e31',
    '7b99cb9d2c7e83ea05a938a039df44600b943f0a51a52582dfc9ff664ff17aed'
  ].includes(require('./extension-package.cjs').fingerprint(skin));
}

function validateSkins(input) {
  if (!Array.isArray(input)) throw Error('皮肤配置必须是数组');
  const ids = new Set();
  return Array.from(input,(item,index) => {
    try {
      const skin = normalize(item);
      if (ids.has(skin.id)) throw Error('id 与其他皮肤重复');
      ids.add(skin.id);
      const original = defaults.find(s => s.id === skin.id);
      if (original && !isDeepStrictEqual(original,skin) && !archivedLumi(skin)) throw Error('请为自定义皮肤设置不同于内置皮肤的 id');
      return skin;
    } catch (e) { throw Error('第 ' + (index + 1) + ' 个皮肤，' + e.message); }
  });
}

// Tiny generated RGB swatches keep the examples portable, including offline.
function texture(stops) {
  function chunk(type,data) {
    const out = Buffer.alloc(data.length + 12);
    out.writeUInt32BE(data.length);
    out.write(type,4);
    data.copy(out,8);
    out.writeUInt32BE(crc32(out.subarray(4,-4)),out.length-4);
    return out;
  }
  const w = 64, h = 32, row = 3*w + 1;
  const header = Buffer.alloc(13), raw = Buffer.alloc(row*h);
  header.writeUInt32BE(w);
  header.writeUInt32BE(h,4);
  header[8] = 8;
  header[9] = 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = (1 + Math.sin(2*Math.PI*x/w + 1.5*Math.sin(2*Math.PI*y/h))) * 0.999;
    const i = Math.floor(t);
    for (let c = 0; c < 3; c++)
      raw[row*y + 1 + x*3 + c] = Math.round(stops[i][c]*(1-t+i) + stops[i+1][c]*(t-i));
  }
  return imageData(Buffer.concat([PNG,chunk('IHDR',header),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]));
}
function builtIn(input) {
  const skin = normalize(input);
  for (const k of ['backgrounds','cardBorder','windowBorder']) Object.freeze(skin[k]);
  return Object.freeze(skin);
}
const hasLumiArtwork=!!require('./artwork.cjs').lumi;
const defaults = Object.freeze([
  builtIn({id:'default',name:'原生暗色'}),
  builtIn({id:'lumi-rain',name:'Lumi · 雨幕放映',shade:0.48,
    backgrounds:{home:hasLumiArtwork?imageData(Buffer.from(require('./artwork.cjs').lumi,'base64')):texture([[24,45,65],[42,89,96],[35,46,72]])}}),
  builtIn({id:'aurora',name:'极光之夜',base:'#10132b',accent:'#a7baff',shade:0.55,
    backgrounds:{home:texture([[30,21,71],[17,32,66],[18,96,104]])},
    cardBorder:{width:2,color:'#504b95'},windowBorder:{width:3,color:'#a7baff',image:texture([[113,88,226],[90,190,221],[124,247,202]])}}),
]);
// Preserve the canonical identity for old exports and active user profiles.
// The signed store supplies it on demand for new installations.
const lumi = defaults.find(s => s.id === 'lumi-rain');
const networkDefaults = Object.freeze(defaults.filter(s => s.id === 'default'));
const aurora = defaults.find(s => s.id === 'aurora');
const starterDefaults = Object.freeze(defaults.filter(s => s !== aurora));
const [template] = validateSkins([{id:'amber',name:'琥珀暮色',base:'#211516',accent:'#ffc275',shade:0.60,
  cardBorder:{width:3,color:'#ca854c',image:texture([[168,69,52],[251,171,90],[255,224,162]])},
  windowBorder:{width:4,color:'#f5ac68'}}]);

module.exports = { defaults,starterDefaults,networkDefaults,hasLumiArtwork,lumi,aurora,template,validateSkins,imageData,storeCover };
