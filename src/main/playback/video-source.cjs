'use strict';

// Only resolve a known catalogue entry when its Play button is pressed.
// Neither the renderer nor a magnet supplies a URL for the media request.
const { Readable } = require('node:stream');
const { setTimeout: delay } = require('node:timers/promises');
const { magnetId } = require('../library/library.cjs');
const { archiveConfig } = require('../search/archive.cjs');
const { services } = require('../search/site-config.cjs');
const archive = archiveConfig?.origin;
const blockSize = 512 * 1024;
const list = value => Array.isArray(value) ? value : [];
const peerTube = new Set(list(services.peertube?.origins).filter(url => /^https:\/\/(?:[a-z0-9-]+\.)+[a-z]+$/.test(url)));
const itemId = /^[\w-][\w.-]{0,99}$/;
const videoId = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const invalid = () => Error('本站未提供对应的公开分段视频');
const options = { redirect: 'manual', credentials: 'omit' };

// Chromium fetch cancels manual redirects before exposing Location. Surface the
// redirect to fetchBlock for validation, never follow it inside the transport.
function publicRequest(session) {
  return (address,opts)=>{
    if(!opts.headers?.Range)return session.fetch(address,opts);
    return new Promise((resolve,reject)=>{
      const {signal}=opts;
      signal.throwIfAborted();
      const req=require('electron').net.request({url:address,method:'GET',session,redirect:'manual',credentials:'omit'});
      for(const [name,value] of Object.entries(opts.headers))req.setHeader(name,value);
      const abort=()=>{reject(signal.reason);req.abort();};
      signal.addEventListener('abort',abort,{once:true});
      req.once('close',()=>signal.removeEventListener('abort',abort));
      req.on('error',reject);
      req.once('redirect',(status,_method,url)=>{
        resolve(new Response(null,{status,headers:{location:url}}));
        req.abort();
      });
      req.once('response',response=>{
        const range=response.headers['content-range'];
        const headers=new Headers();
        if(range)headers.set('content-range',String(range));
        if(response.headers['retry-after'])headers.set('retry-after',String(response.headers['retry-after']));
        resolve({status:response.statusCode,headers,body:Readable.toWeb(response)});
      });
      req.end();
    });
  };
}

function knownPage(urls) {
  for (const raw of list(urls)) {
    if (typeof raw !== 'string' || !URL.canParse(raw)) continue;
    const url = new URL(raw);
    if (url.username || url.password) continue;
    const id = url.pathname.split('/').at(-1);
    if (url.origin === archive && itemId.test(id) && url.pathname === archiveConfig.detailsPath + id)
      return { origin: archive, id };
    if (peerTube.has(url.origin) && videoId.test(id) && url.pathname === '/videos/watch/' + id)
      return { origin: url.origin, id };
  }
}

async function bytes(response, limit) {
  const parts = [];
  let size = 0;
  for await (const chunk of response.body) {
    if ((size += chunk.length) > limit) throw invalid();
    parts.push(chunk);
  }
  return Buffer.concat(parts);
}

async function fromArchive(id, hash, quality, json) {
  const params = new URLSearchParams({
    q: 'identifier:"' + id + '" AND btih:"' + hash + '" AND mediatype:movies AND licenseurl:*' + archiveConfig.licenseHost + '*',
    output: 'json', rows: 1,
  });
  for (const key of ['identifier', 'btih']) params.append('fl[]', key);
  const [search, meta] = await Promise.all([
    json(archive + archiveConfig.searchPath + '?' + params), json(archive + archiveConfig.metadataPath + id),
  ]);
  const entry = search?.response?.docs?.[0];
  if (entry?.identifier !== id || entry.btih?.toLowerCase() !== hash || meta?.metadata?.identifier !== id ||
      meta.is_dark || meta.metadata['access-restricted-item'] === 'true') throw invalid();
  const files = list(meta.files).filter(f => !f?.private && typeof f?.name === 'string' &&
    /\.(?:mp4|m4v|mov|mkv|avi|webm|ogv|mpg|mpeg)$/i.test(f.name) && f.name.length <= 512 &&
    !/[\\\u0000-\u001f]/.test(f.name) && !f.name.split('/').some(p => !p || p === '.' || p === '..') &&
    Number.isSafeInteger(Number(f.size)) && Number(f.size) > 0);
  const originals = files.filter(f => f.source === 'original' && !/\b(?:sample|trailer|preview)\b/i.test(f.name));
  const main = (originals.length ? originals : files).sort((a, b) => b.size - a.size)[0];
  if (!main) throw invalid();
  // Restrict a lower bitrate choice to derivatives of this exact file.
  const cap = quality === 'auto' ? 720 : Number(quality);
  const choices = files.filter(f => (f === main || f.original === main.name) && /\.mp4$/i.test(f.name) &&
    (cap === 360 ? !/\b(?:sample|trailer|preview)\b/i.test(f.name) :
      !Number(f.height) || Number(f.height) <= cap)).sort((a, b) => b.size - a.size);
  // Even a 480p derivative can be much smaller than the sole 1080p
  // original. Use the smallest full version of the same film at 360p.
  const file = !cap ? main : (cap <= 480 ? choices.at(-1) : choices[0]) || main;
  const name = file.name.split('/').map(encodeURIComponent).join('/');
  return { name: file.name, length: Number(file.size), address: archive + archiveConfig.downloadPath + id + '/' + name };
}

async function fromPeerTube(origin, id, hash, json) {
  const video = await json(origin + '/api/v1/videos/' + id);
  if (video?.uuid !== id || video.isLive || video.isLocal === false) throw invalid();
  const all = [...list(video.files), ...list(video.streamingPlaylists).flatMap(p => list(p?.files))];
  for (const file of all) {
    if (file?.hasVideo === false || !file?.resolution?.id || magnetId(file.magnetUri) !== hash ||
        !Number.isSafeInteger(file.size) || file.size <= 0 || !URL.canParse(file.fileUrl, origin)) continue;
    const url = new URL(file.fileUrl, origin);
    if (url.origin !== origin || url.username || url.password ||
        !/^\/static\/(?:web-videos|webseed|streaming-playlists\/hls)\/[\w./-]+\.(?:mp4|webm|mkv)$/i.test(url.pathname)) continue;
    return { name: String(video.name || '视频').slice(0, 200), length: file.size, address: url.href };
  }
  throw invalid();
}

async function publicVideo({ page, uri, quality, signal, request = fetch }) {
  const { origin, id } = page || {};
  if (typeof id !== 'string' || !(archive && origin === archive && itemId.test(id) || peerTube.has(origin) && videoId.test(id)))
    throw Error('未安装匹配的公开视频配置，或影片地址无效');
  const hash = magnetId(uri);
  if (!hash) throw invalid();
  const json = async address => {
    const response = await request(address, { ...options, signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]) });
    if (response.status !== 200) { await response.body?.cancel(); throw invalid(); }
    return JSON.parse((await bytes(response, 4 * 1024 * 1024)).toString());
  };
  const file = origin === archive ? await fromArchive(id, hash, quality, json) : await fromPeerTube(origin, id, hash, json);
  return rangedVideo(file, signal, request, { origin, id });
}

// FFprobe and FFmpeg read the same header and index. Keep a small shared
// window and stream only the requested byte ranges through the loopback host.
async function rangedVideo(file, signal, request, { origin, id, head } = {}) {
  const cache = new Map();
  let address = file.address;
  const interrupted = () => Object.assign(invalid(), { code:'ERR_BLOCK_INTERRUPTED' });
  async function fetchBlock(index) {
    const start = index * blockSize, end = Math.min(start + blockSize, file.length) - 1;
    const opts = { ...options, signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
      headers: { Range: 'bytes=' + start + '-' + end, 'Accept-Encoding': 'identity' } };
    // Keep all attempts within the original deadline. Only retry transport
    // failures on a verified catalogue source, not denial or invalid ranges.
    for (let attempt = 0;; attempt++) {
      opts.signal.throwIfAborted();
      try {
        return await getRange(start, end, opts);
      } catch (error) {
        const code = error.cause?.code || error.code || error.message;
        if (!origin || attempt >= 2 || !/^(?:ERR_BLOCK_INTERRUPTED|ERR_STREAM_PREMATURE_CLOSE|ECONNRESET|ETIMEDOUT|net::ERR_(?:CONNECTION_RESET|CONNECTION_CLOSED|CONTENT_LENGTH_MISMATCH|TIMED_OUT))$/.test(code)) throw error;
        await delay(attempt ? 600 : 200, undefined, { signal: opts.signal });
      }
    }
  }
  async function getRange(start, end, opts) {
    let response = await request(address, opts);
    if (archive && origin === archive && [301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      const loc = new URL(response.headers.get('location'));
      const suffix = '.' + new URL(archive).hostname;
      const node = loc.hostname.endsWith(suffix) && loc.hostname.slice(0, -suffix.length).match(/^([a-z]+)\d+(?:\.[a-z0-9-]+)?$/);
      if (loc.protocol !== 'https:' || loc.port || loc.username || loc.password ||
          !node || !archiveConfig.cdnPrefixes.includes(node[1]) ||
          !decodeURIComponent(loc.pathname).endsWith(archiveConfig.itemsPath + id + '/' + file.name)) throw invalid();
      address = loc.href;
      response = await request(address, opts);
    }
    if ([408,500,502,503,504].includes(response.status) && !response.headers.has('retry-after')) {
      await response.body?.cancel(); throw interrupted();
    }
    if (response.status !== 206 || response.headers.get('content-range') !== 'bytes ' + start + '-' + end + '/' + file.length) {
      await response.body?.cancel(); throw invalid();
    }
    const data = await bytes(response, end - start + 1);
    if (data.length !== end - start + 1) throw interrupted();
    file.downloaded += data.length;
    return data;
  }
  function read(index) {
    signal.throwIfAborted();
    const pending = cache.get(index) || fetchBlock(index).catch(error => {
      if (cache.get(index) === pending) cache.delete(index);
      throw error;
    });
    cache.delete(index);
    cache.set(index, pending);
    if (cache.size > 16) cache.delete(cache.keys().next().value);
    return pending;
  }
  file.downloaded = head?.length || 0;
  if (head) cache.set(0, Promise.resolve(head));
  let prefetching = 0;
  file.createReadStream = ({ start, end, playback }) => Readable.from((async function* () {
    let next;
    for (let pos = start; pos <= end;) {
      signal.throwIfAborted();
      const index = Math.floor(pos / blockSize), offset = pos % blockSize;
      const pending = next || read(index);
      next = null;
      // Overlap the next 512 KiB with this transfer only for playback.
      // No speculative reads for FFprobe's index seeks or screenshots.
      if (origin && playback && (index + 1) * blockSize <= end && prefetching < 2) {
        next = read(index + 1);
        prefetching++;
        next.then(() => prefetching--, () => prefetching--);
      }
      const data = await pending;
      const chunk = data.subarray(offset, offset + end - pos + 1);
      pos += chunk.length;
      if (!origin && pos <= end && index > 0) read(index + 1).catch(() => {});
      yield chunk;
    }
  })());
  await read(0);
  return file;
}

module.exports = { knownPage, publicVideo, publicRequest, rangedVideo, blockSize, bytes };
