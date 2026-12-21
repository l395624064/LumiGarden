'use strict';

const { createHash } = require('node:crypto');
const { crc32, deflateRawSync, inflateRawSync } = require('node:zlib');

// A deliberately small subset of PKWARE APPNOTE 4.3: two backup files or four asset files,
// no ZIP64, spanning, prepended executables or extraction to disk. Only the
// interactive importer can opt into inspecting password-protected members.
const MAX_ZIP = 8 * 1024 * 1024;
const MAX_CONFIG = 5 * 1024 * 1024;
const MAX_SKIN_ZIP = 48 * 1024 * 1024;
const MAX_SKIN_CONFIG = 64 * 1024 * 1024;
const MAX_MANIFEST = 4 * 1024 * 1024;
const MAX_DEPTH = 48, MAX_VALUES = 200000;
const MANIFEST = 'manifest.json';
const FORMAT = 'lumigarden-extension';
const CONFIG='config.json', PROPERTIES='properties.json', README='README.md';
const assetFiles=[CONFIG,PROPERTIES,README];
const LOCAL = 0x04034b50, CENTRAL = 0x02014b50, END = 0x06054b50, DESCRIPTOR = 0x08074b50;
const UTF8 = 0x800, STREAM = 8;
const kinds = { sites:'Sites', scenes:'Scenes', skins:'Skins', favorites:'Favorites', playlists:'Playlists', charts:'Charts' };
const sizeLimit = filename => filename === MANIFEST ? MAX_MANIFEST :
  filename === PROPERTIES || filename === README ? 128 * 1024 :
  filename === 'sites.json' ? MAX_CONFIG : MAX_SKIN_CONFIG;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const supported = type => typeof type === 'string' && Object.hasOwn(kinds, type);
const unsafe = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;

function check(ok, message = 'ZIP 目录或文件头已损坏') {
  if (!ok) throw Error(message);
}

function packageName({ type, name }, date = new Date()) {
  check(supported(type), '扩展包类型无效');
  check(date instanceof Date && Number.isFinite(date.getTime()), '日期无效');
  const clean = String(name ?? '').normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu, '_')
    .replace(/\.{2,}/g, '_').trim();
  const safe = [...clean].slice(0, 48).join('').replace(/[. ]+$/g, '') || '未命名';
  const pad = n => String(n).padStart(2, '0');
  const day = String(date.getFullYear()).padStart(4, '0') + pad(date.getMonth() + 1) + pad(date.getDate());
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()].map(pad).join('');
  return 'LumiGarden-' + kinds[type] + '-' + safe + '-v1-' + day + '-' + time + '.zip';
}

// Canonicalize values before hashing. Object key order is irrelevant, but the
// user-specified order of sites, profiles and scenes is meaningful.
function canonical(value, depth = 0, budget = { remaining: MAX_VALUES }) {
  check(depth <= MAX_DEPTH && --budget.remaining >= 0, '扩展包 JSON 的嵌套或字段数量超限');
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value))
    return JSON.stringify(value);
  const next = part => canonical(part, depth + 1, budget);
  if (Array.isArray(value)) {
    check(value.length <= budget.remaining, '扩展包 JSON 的数组长度超限');
    return '[' + Array.from(value, next).join(',') + ']';
  }
  check(object(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value)), '扩展包仅支持 JSON 数据');
  const keys = Object.keys(value);
  check(keys.length <= budget.remaining, '扩展包 JSON 的字段数量超限');
  return '{' + keys.sort().map(key => {
    check(!['__proto__', 'prototype', 'constructor'].includes(key), '扩展包包含不允许的 JSON 字段');
    return JSON.stringify(key) + ':' + next(value[key]);
  }).join(',') + '}';
}

function validateManifest(manifest) {
  check(object(manifest) && [FORMAT,'magnet-hunter-extension'].includes(manifest.format) && manifest.version === 1, '扩展包清单格式或版本不受支持');
  check(Object.keys(manifest).every(key=>['format','version','type','name','items'].includes(key)), '旧版备份清单含未支持字段');
  const { type, name } = manifest;
  check(supported(type), '扩展包类型无效');
  check(typeof name === 'string' && !unsafe.test(name) && name.trim() && [...name].length <= 100, '扩展包名称无效或超过 100 个字符');
  return { type, name: name.trim().normalize('NFC') };
}

function validateConfig(type, config) {
  check(object(config) && ['lumigarden-' + type,'magnet-hunter-' + type].includes(config.format) && config.version === 1, '配置类型或版本与扩展包不符');
  const rows = config[type];
  check(Array.isArray(rows) && rows.length && rows.length <= MAX_VALUES && rows.every(object) &&
    !Object.keys(kinds).some(other => other !== type && Object.hasOwn(config, other)), '扩展包需要非空的同类配置列表');
  const json = canonical(config);
  const max = sizeLimit(type + '.json');
  check(Buffer.byteLength(json) <= max, '扩展包配置超过 ' + max / (1024 * 1024) + ' MiB');
  return json;
}

function fingerprint(value) {
  return createHash('sha256').update(canonical(value)).digest('hex');
}
// A store collection has a stable identity across membership and version changes.
function siteBundleId(packageId) {
  return 'sites-'+fingerprint(packageId).slice(0,32);
}
function checkSiteBundle(type,config) {
  if(type!=='sites'||config.sites.length<2)return;
  const urls=new Set(),adapters=new Set();
  for(const site of config.sites){
    check(typeof site.url==='string'&&URL.canParse(site.url),'网站合集需要完整网址');
    const url=new URL(site.url);url.hash='';
    const adapter=site.adapter?.id;
    check(!urls.has(url.href)&&(!adapter||!adapters.has(adapter)),'网站合集不能含重复入口或重复适配');
    urls.add(url.href);
    if(adapter)adapters.add(adapter);
  }
}
// The identity survives edits; the digest changes with the actual content.
// Old packages without the optional registry still use the same derived IDs.
function registry(type, rows) {
  return rows.map(row => {
    const sha256=fingerprint(row);
    const id=type==='sites'?fingerprint(row.url||sha256):
      type==='favorites'?fingerprint([...require('../library/favorites.cjs').keys(row)].sort()[0]||sha256):row.id||sha256;
    return {id,sha256};
  });
}
function encodePackage({ type, name, config }) {
  const label = validateManifest({ format: FORMAT, version: 1, type, name });
  const body=validateConfig(type,config);
  const manifest=JSON.stringify({format:FORMAT,version:1,...label,items:registry(type,config[type])});
  check(Buffer.byteLength(manifest)<=MAX_MANIFEST,'登记清单过大，请分批导出');
  return archive(type,[[MANIFEST,manifest],[type + '.json',body]]);
}

function sha(data) {
  return createHash('sha256').update(data).digest('hex');
}

// The CLI validates the asset payload using the same rules as the desktop.
// v1 remains the private backup format; v2 is the author-facing contract.
function encodeAssetPackage({type,config,...input}) {
  const {metadata,readme}=require('./asset-metadata.cjs');
  const meta=metadata(type,input);
  const {properties,...identity}=meta;
  const body=validateConfig(type,config);
  check(config.format==='lumigarden-'+type,'请使用当前品牌的配置');
  checkSiteBundle(type,config);
  const contents=[[CONFIG,body],[PROPERTIES,canonical(properties)],[README,readme(type,meta)]];
  const files=Object.fromEntries(contents.map(([name,text])=>[name,sha(text)]));
  const manifest=canonical({format:FORMAT,version:2,type,...identity,items:registry(type,config[type]),files});
  return archive(type,[[MANIFEST,manifest],...contents]);
}

function archive(type,contents) {
  const files = [], directory = [];
  let offset = 0;
  for (const [filename, json] of contents) {
    const filenameBytes = Buffer.from(filename), raw = Buffer.from(json);
    check(raw.length<=sizeLimit(filename),filename+' 超过容量限制');
    const zipped = deflateRawSync(raw);
    const data = zipped.length < raw.length ? zipped : raw;
    const header = Buffer.alloc(30);
    header.writeUInt32LE(LOCAL);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(UTF8, 6);
    header.writeUInt16LE(data === raw ? 0 : 8, 8);
    header.writeUInt16LE(0x21, 12); // 1980-01-01; keep the archive reproducible.
    header.writeUInt32LE(crc32(raw), 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(raw.length, 22);
    header.writeUInt16LE(filenameBytes.length, 26);
    const record = Buffer.alloc(46);
    record.writeUInt32LE(CENTRAL);
    record.writeUInt16LE(20, 4);
    header.copy(record, 6, 4);
    record.writeUInt32LE(offset, 42);
    files.push(header, filenameBytes, data);
    directory.push(record, filenameBytes);
    offset += header.length + filenameBytes.length + data.length;
  }
  const central = Buffer.concat(directory), end = Buffer.alloc(22);
  end.writeUInt32LE(END);
  end.writeUInt16LE(contents.length, 8);
  end.writeUInt16LE(contents.length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  check(offset+central.length+end.length<=(type==='sites'?MAX_ZIP:MAX_SKIN_ZIP),'ZIP 超过容量限制');
  return Buffer.concat([...files, central, end]);
}

function findEnd(bytes) {
  // The final record is optionally followed by a 16-bit length ZIP comment.
  for (let pos = bytes.length - 22; pos >= Math.max(0, bytes.length - 22 - 65535); pos--) {
    if (bytes.readUInt32LE(pos) === END && pos + 22 + bytes.readUInt16LE(pos + 20) === bytes.length) return pos;
  }
  throw Error('不是有效的 ZIP 扩展包或文件不完整');
}

function checkExtras(bytes, start, end, aes) {
  let info;
  while (start < end) {
    check(start + 4 <= end);
    const id = bytes.readUInt16LE(start), length = bytes.readUInt16LE(start + 2);
    check(![0x0001, 0x7075, 0x0017].includes(id), '不支持 ZIP64、替代路径或该加密扩展');
    start += 4;
    check(start + length <= end);
    if (id === 0x9901) {
      check(aes && !info && length === 7, 'ZIP 加密信息无效');
      const v=bytes.readUInt16LE(start), strength=bytes[start+4];
      check((v===1||v===2) && bytes.readUInt16LE(start+2)===0x4541 && strength>=1 && strength<=3, '不支持该 ZIP 加密格式');
      info={v,strength,method:bytes.readUInt16LE(start+5),raw:bytes.subarray(start,start+7)};
    }
    start += length;
  }
  check(!aes||info,'缺少 ZIP 加密信息');
  return info;
}

function directoryEntries(bytes, allowPassword) {
  const end = findEnd(bytes);
  check(bytes.readUInt32LE(end + 4) === 0, '不支持分卷 ZIP');
  const count=bytes.readUInt16LE(end+8);
  check((count===2||count===4)&&bytes.readUInt16LE(end+10)===count,'扩展包需要两份旧版备份文件或四份新版资产文件');
  const directory = bytes.readUInt32LE(end + 16);
  check(directory + bytes.readUInt32LE(end + 12) === end);
  let pos = directory;
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    check(pos + 46 <= end && bytes.readUInt32LE(pos) === CENTRAL && !bytes.readUInt16LE(pos + 34));
    const version = bytes.readUInt16LE(pos + 6), flags = bytes.readUInt16LE(pos + 8), method = bytes.readUInt16LE(pos + 10);
    const encrypted=!!(flags&1),aes=encrypted && method===99;
    check(!encrypted||allowPassword,'需要在扩展中心输入 ZIP 密码');
    check(version <= (aes?51:20) && !(flags & ~(UTF8 | STREAM | 7)), '不支持该 ZIP 版本或加密方式');
    const attrs = bytes.readUInt32LE(pos + 38), mode = attrs >>> 16, kind = mode & 0o170000;
    check(!(attrs & 0x418) && (!kind || kind === 0o100000) && !(mode & 0o111), '扩展包不允许目录、链接或可执行文件');
    const dataStart = pos + 46, nameEnd = dataStart + bytes.readUInt16LE(pos + 28);
    const extraEnd = nameEnd + bytes.readUInt16LE(pos + 30);
    const next = extraEnd + bytes.readUInt16LE(pos + 32);
    check(next <= end);
    const name = bytes.toString('utf8', dataStart, nameEnd);
    check(name === MANIFEST || (count===4 ? assetFiles.includes(name) : Object.keys(kinds).some(type => name === type + '.json')), '扩展包包含不允许的文件名或路径');
    check(!entries.has(name), '扩展包包含同名文件');
    const info=checkExtras(bytes,nameEnd,extraEnd,aes), codec=info?.method??method;
    check(codec===8 || (codec===0 && !(flags&6)), '扩展包仅支持 Store 或 Deflate 压缩');
    const crc = bytes.readUInt32LE(pos + 16), packed = bytes.readUInt32LE(pos + 20), size = bytes.readUInt32LE(pos + 24);
    const payloadSize=packed-(info?16+4*info.strength:encrypted?12:0);
    check(payloadSize > 0 && size > 0 && size <= sizeLimit(name) && (codec !== 0 || size === payloadSize), '扩展包文件大小无效或超过限制');
    entries.set(name, { name, version, flags, method, encrypted, info, codec, payloadSize, crc, packed, size, offset: bytes.readUInt32LE(pos + 42) });
    pos = next;
  }
  check(pos === end && entries.has(MANIFEST), '扩展包清单缺失或目录无效');
  check(!entries.has('sites.json') || bytes.length <= MAX_ZIP, '网站 ZIP 超过 8 MiB');
  return { entries, directory };
}

function checkLocal(bytes, entry, end) {
  const { offset, name, version, flags, method, crc, packed, size } = entry;
  check(offset + 30 <= end && bytes.readUInt32LE(offset) === LOCAL);
  check(bytes.readUInt16LE(offset + 4) === version && bytes.readUInt16LE(offset + 6) === flags &&
    bytes.readUInt16LE(offset + 8) === method);
  const nameStart = offset + 30, nameEnd = nameStart + bytes.readUInt16LE(offset + 26);
  const start = nameEnd + bytes.readUInt16LE(offset + 28);
  const dataEnd = start + packed;
  check(dataEnd <= end && bytes.toString('utf8', nameStart, nameEnd) === name);
  const info=checkExtras(bytes,nameEnd,start,!!entry.info);
  if(info)check(info.raw.equals(entry.info.raw),'ZIP 加密信息不一致');
  const expected = [crc, packed, size];
  for (const [i, value] of expected.entries()) {
    const local = bytes.readUInt32LE(offset + 14 + i * 4);
    check(local === value || ((flags & STREAM) && local === 0));
  }
  if (flags & STREAM) {
    // Streaming writers can put CRC and sizes after data, with or without
    // a descriptor signature. Do not scan arbitrary compressed bytes for it.
    const length = end - dataEnd;
    check(length === 12 || (length === 16 && bytes.readUInt32LE(dataEnd) === DESCRIPTOR));
    check(expected.every((v, i) => bytes.readUInt32LE(end - 12 + i * 4) === v));
  } else check(dataEnd === end);
  entry.data = bytes.subarray(start, dataEnd);
}

// Bound the number of containers and separators before JSON.parse allocates
// the object graph. A skin can carry long strings but needs little structure.
function checkStructure(data) {
  // JSON.parse silently accepts the last of duplicate keys. Different tooling
  // might trust the first one. Track keys per object, including escaped names.
  const containers=[];
  let start=-1, escaped=false, budget=MAX_VALUES*2;
  for(let i=0;i<data.length;i++){
    const byte=data[i];
    if(start>=0){
      if(byte===92){escaped=true;i++;continue;}
      if(byte!==34)continue;
      let after=i+1;
      while(data[after]===32||data[after]===9||data[after]===10||data[after]===13)after++;
      if(data[after]===58){
        const keys=containers.at(-1);
        check(keys&&i-start<=2049,'扩展包 JSON 字段名称无效或过长');
        let key;
        try{key=escaped?JSON.parse(data.toString('utf8',start,i+1)):data.toString('utf8',start+1,i);}
        catch{throw Error('扩展包 JSON 字段转义无效');}
        check(!keys.has(key),'扩展包 JSON 包含重复字段');
        check(!['__proto__','constructor','prototype'].includes(key),'扩展包包含不允许的 JSON 字段');
        keys.add(key);
      }
      start=-1;
      continue;
    }
    if(byte===34){start=i;escaped=false;continue;}
    if(byte===91||byte===123){
      containers.push(byte===123?new Set():null);
      budget--;
    }else if(byte===93||byte===125){
      check(containers.length>0,'扩展包 JSON 结构无效');
      containers.pop();
    }else if(byte===44)budget--;
    check(containers.length<=MAX_DEPTH+1&&budget>=0,'扩展包 JSON 的嵌套或字段数量超限');
  }
}

function readMember({ data, method, size, crc }, authenticatedAE2=false) {
  if (method === 8) {
    let result;
    try { result = inflateRawSync(data, { maxOutputLength: size, info: true }); }
    catch { throw Error('ZIP 解压失败或内容超过声明大小'); }
    check(result.engine.bytesWritten === data.length, '压缩数据含额外内容');
    data = result.buffer;
  }
  check(data.length === size && (authenticatedAE2 && crc===0 || crc32(data) === crc), '扩展包长度或 CRC 校验失败');
  return data;
}

function parse(data) {
  checkStructure(data);
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data)); }
  catch { throw Error('扩展包需要有效的 UTF-8 JSON 文件'); }
}

function decodeAsset(entries,manifest) {
  const {metadata,readme}=require('./asset-metadata.cjs');
  const {format,version,type,items,files,...identity}=manifest;
  check(format===FORMAT&&version===2&&object(files),'新版资产清单格式或版本无效');
  // Match exactly three payload hashes. Reject extra/unknown keys or overrides.
  check(Object.keys(files).length===3&&['name','packageId','releaseVersion','minAppVersion'].every(k=>Object.hasOwn(identity,k))&&
    Object.keys(identity).length===4,'新版清单字段不完整');
  const data={};
  for(const filename of assetFiles){
    const member=readMember(entries.get(filename));
    check(files[filename]===sha(member),filename+' 摘要不匹配');
    data[filename]=member;
  }
  const properties=parse(data[PROPERTIES]);
  const meta=metadata(type,{...identity,properties});
  check(canonical(properties)===canonical(meta.properties)&&identity.name===meta.name,'资产说明须使用规范化文本');
  const content=readme(type,meta);
  check(data[README].equals(Buffer.from(content)),'README.md 与资产元数据不一致，请用打包 Skill 重新生成');
  const config=parse(data[CONFIG]);
  validateConfig(type,config);
  check(config.format==='lumigarden-'+type,'新版配置格式无效');
  check(Array.isArray(items)&&canonical(items)===canonical(registry(type,config[type])),'身份登记与配置不符');
  checkSiteBundle(type,config);
  const contentKey=contentId(type,config);
  // A partial upgrade must not change the version of unselected members,
  // even if the new version only changed the package description.
  const id=type==='sites'&&config.sites.length>1?
    fingerprint({contentKey,packageId:meta.packageId,releaseVersion:meta.releaseVersion}):contentKey;
  return {type,name:meta.name,config,id,manifest,properties,readme:content};
}

// Both formats use the historical content identity to retain duplicate detection.
function contentId(type,config) {
  return fingerprint({...config,format:'magnet-hunter-'+type});
}

function inspectZip(bytes,allowPassword=false) {
  check(Buffer.isBuffer(bytes) && bytes.length <= MAX_SKIN_ZIP, '网站 ZIP 最大 8 MiB，其他 ZIP 最大 48 MiB');
  const { entries, directory } = directoryEntries(bytes,allowPassword);
  // Require every byte before the central directory to belong to exactly
  // one declared member. Verify all headers before inflating any payload.
  const sorted=[...entries.values()].sort((a,b)=>a.offset-b.offset);
  check(sorted[0].offset===0 && sorted.at(-1).offset<directory);
  for(const [i,entry] of sorted.entries())checkLocal(bytes,entry,sorted[i+1]?.offset??directory);
  return entries;
}
function decodePackage(bytes, beforeInflate) {
  const entries=inspectZip(bytes);
  // Debit the full declared output before decompressing even the manifest.
  // The per-member zlib cap below independently enforces each declaration.
  if(beforeInflate)beforeInflate([...entries.values()].reduce((sum,entry)=>sum+entry.size,0));
  const manifest=parse(readMember(entries.get(MANIFEST)));
  canonical(manifest);
  if(entries.size===4){
    check(object(manifest)&&manifest.version===2,'四文件包需要版本 2 清单');
    check(supported(manifest.type)&&manifest.type!=='favorites','新版资产类型无效');
    const config=entries.get(CONFIG);
    check(manifest.type!=='sites'||(bytes.length<=MAX_ZIP&&config.size<=MAX_CONFIG),'网站包超过限制');
    return decodeAsset(entries,manifest);
  }
  const { type, name } = validateManifest(manifest);
  const entry = entries.get(type + '.json');
  check(entry, '清单与配置文件名不一致');
  const config = parse(readMember(entry));
  validateConfig(type,config);
  if(Object.hasOwn(manifest,'items'))check(canonical(manifest.items)===canonical(registry(type,config[type])),'身份登记与配置不符');
  return {type,name,config,id:contentId(type,config)};
}

module.exports = { encodePackage, encodeAssetPackage, decodePackage, parseJSON:parse, packageName, fingerprint, registry, siteBundleId,
  inspectZip,readMember,archive };

