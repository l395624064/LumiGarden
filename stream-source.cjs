'use strict';

const dns = require('node:dns');
const { isIP, BlockList } = require('node:net');
const { Readable } = require('node:stream');
const { rangedVideo, blockSize, bytes } = require('./video-source.cjs');

const MiB = 1024 * 1024;
const invalid = () => Error('此片源不能直接播放，请在内置浏览器中打开原页面');
const notPublic = () => Object.assign(Error('仅支持公开的 HTTP(S) 视频地址'), {code:'LG_MEDIA_ADDRESS'});
// Preserve the distinction from a timeout. Never pass a private or proxy-
// mapped address back to the socket on a second identical attempt.
const reservedDNS = () => Object.assign(Error('视频域名解析到了非公开地址，仅支持公开网络直连'), {code:'LG_MEDIA_DNS'});
const unsupported = () => Object.assign(Error('该 HLS 需要使用原站播放器'), {code:'LG_MEDIA_HLS'});
// Only skip duplicate attempts for errors that the same direct URL cannot fix.
// Timeouts, DNS EAI_AGAIN, rate limits and server errors retain normal retries.
const preferSitePlayer = code => ['LG_MEDIA_DNS','LG_MEDIA_ADDRESS','LG_MEDIA_HLS','LG_MEDIA_HTTP'].includes(code);
const blocked = new BlockList();
for (const [ip, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3], ['168.63.129.16', 32],
]) blocked.addSubnet(ip, prefix);
const global6 = new BlockList();
global6.addSubnet('2000::', 3, 'ipv6');
for (const [ip, prefix] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]])
  blocked.addSubnet(ip, prefix, 'ipv6');
function publicIP(ip) {
  return isIP(ip) === 4 ? !blocked.check(ip) :
    isIP(ip) === 6 && global6.check(ip, 'ipv6') && !blocked.check(ip, 'ipv6');
}

function mediaURL(value, base) {
  if (typeof value !== 'string' || !value || value.length > 16384 ||
      /[\\\x00-\x1f]/.test(value) || !URL.canParse(value, base)) throw notPublic();
  const url = new URL(value, base);
  if (!/^https?:$/.test(url.protocol) || url.port || url.username || url.password ||
      (base && url.origin !== base.origin)) throw notPublic();
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) ? !publicIP(host) : !/^(?:[a-z\d-]+\.)+[a-z][a-z\d-]*$/i.test(host) ||
    /\.(?:local|localhost|internal|lan|home|onion)$/i.test(host)) throw notPublic();
  url.hash = '';
  return url;
}

// Pin DNS answers to the socket lookup itself. A fresh agent per stream also
// prevents reuse of sockets opened by unrelated, less restrictive transports.
function transport(url, signal) {
  const http = url.protocol === 'https:' ? require('node:https') : require('node:http');
  const agent = new http.Agent({ keepAlive: true, maxSockets: 4 });
  signal.addEventListener('abort', () => agent.destroy(), { once: true });
  let answers;
  function lookup(hostname, opts, done) {
    answers ??= dns.promises.lookup(hostname, { all: true });
    answers.then(records => {
      if (!records.length) return done(notPublic());
      if (records.some(r => !publicIP(r.address))) return done(reservedDNS());
      if (opts.all) return done(null, records);
      done(null, records[0].address, records[0].family);
    }, error => done(error.code === 'ENOTFOUND'
      ? Object.assign(Error('无法解析视频域名，请尝试原站播放器'), {code:'LG_MEDIA_DNS'}) : error));
  }
  return (address, { signal, headers }) => new Promise((resolve, reject) => {
    const req = http.get(address, { agent, lookup, signal, headers }, response => {
      req.setTimeout(0);
      const headers = new Headers();
      for (const field of ['location', 'content-type', 'content-length', 'content-range', 'content-encoding']) {
        if (response.headers[field]) headers.set(field, response.headers[field]);
      }
      resolve({ status: response.statusCode, headers, body: Readable.toWeb(response) });
    });
    req.setTimeout(15000, () => req.destroy(invalid()));
    req.on('error', reject);
  });
}

function videoType(data) {
  if (data.toString('latin1', 4, 8) === 'ftyp') return 'mp4';
  if (data.length >= 4 && data.readUInt32BE() === 0x1a45dfa3) return 'webm';
}

// Some video hosts ignore Range. Relay streamable files with backpressure
// instead of buffering a whole film or scanning a large file for a tail index.
async function sequentialVideo(first, url, get, length) {
  async function open(response) {
    const reader = response.body.getReader();
    let prefix = Buffer.alloc(0);
    try {
      while (prefix.length < 8) {
        const { done, value } = await reader.read();
        if (done) throw invalid();
        prefix = Buffer.concat([prefix, value]);
      }
      const ext = videoType(prefix);
      if (!ext) throw invalid();
      return { reader, prefix, ext };
    } catch (error) { await reader.cancel().catch(() => {}); throw error; }
  }
  let initial = await open(first);
  const file = {
    name: '在线视频.' + initial.ext, length, downloaded: 0,
    async *sequential(signal, probing) {
      const { reader, prefix } = initial || await open((await get(url, { signal })).response);
      initial = null;
      let size = 0;
      try {
        for (let chunk = prefix; chunk;) {
          signal.throwIfAborted();
          size += chunk.length;
          if (probing && size > 8 * MiB) throw invalid();
          file.downloaded += chunk.length;
          yield chunk;
          const timer = setTimeout(() => reader.cancel().catch(() => {}), 20000);
          try { chunk = (await reader.read()).value; }
          finally { clearTimeout(timer); }
        }
        if (length && size !== length) throw invalid();
      } finally { await reader.cancel().catch(() => {}); }
    },
  };
  return file;
}

function playlist(data) {
  const lines = data.toString('utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (lines.shift() !== '#EXTM3U' || lines.length > 40000) throw unsupported();
  for (const line of lines) {
    if (/^#EXT-X-KEY:METHOD=NONE$/.test(line)) continue;
    if (/^#EXT-X-(?:KEY|SESSION-KEY|MEDIA:|PART|PRELOAD-HINT|DEFINE|SKIP|I-FRAMES-ONLY|BYTERANGE)/i.test(line)) throw unsupported();
  }
  return lines;
}

function rendition(lines, base, quality) {
  const variants = [];
  for (const [i, line] of lines.entries()) {
    if (!line.startsWith('#EXT-X-STREAM-INF:')) continue;
    const uri = lines[i + 1];
    if (!uri || uri.startsWith('#') || variants.length >= 64) throw unsupported();
    const height = Number(line.match(/\bRESOLUTION=\d+x(\d+)/i)?.[1]);
    const bitrate = Number(line.match(/\bBANDWIDTH=(\d+)/i)?.[1]) || 0;
    variants.push({ url: mediaURL(uri, base), height, bitrate });
  }
  if (!variants.length) return;
  const cap = quality === 'auto' ? 720 : quality === 'original' ? Infinity : Number(quality);
  if (cap === 360) {
    // Prefer a low-rate video rendition, never an unlabelled audio track
    // when the manifest also identifies video renditions by resolution.
    const video = variants.filter(v => v.height > 0);
    const choices = video.length ? video : variants;
    choices.sort((a,b) => (a.height || 0) - (b.height || 0) ||
      (a.bitrate || Infinity) - (b.bitrate || Infinity));
    return choices[0].url;
  }
  variants.sort((a, b) => b.height - a.height || b.bitrate - a.bitrate);
  return (variants.find(v => v.height ? v.height <= cap : v.bitrate <= cap * cap * 6) || variants.at(-1)).url;
}

// Rebuild the list from numeric durations and opaque loopback paths. No raw
// remote playlist, URI, attributes or comment ever reach FFmpeg's HLS parser.
function hlsVideo(lines, base, get) {
  const segments = [];
  let duration, map, discontinuity = false;
  if (lines.at(-1) !== '#EXT-X-ENDLIST') throw unsupported();
  for (const line of lines.slice(0, -1)) {
    if (line.startsWith('#EXT-X-MAP:')) {
      const path = line.match(/^#EXT-X-MAP:URI="([^"]+)"$/)?.[1];
      if (!path || map || segments.length) throw unsupported();
      map = mediaURL(path, base);
    } else if (line.startsWith('#EXTINF:')) {
      if (duration) throw unsupported();
      duration = Number(line.match(/^#EXTINF:(\d+(?:\.\d+)?)(?:,.*)?$/)?.[1]);
      if (!(duration > 0 && duration <= 300)) throw unsupported();
    } else if (line === '#EXT-X-DISCONTINUITY') discontinuity = true;
    else if (line.startsWith('#EXT-X-STREAM-INF') || line === '#EXT-X-ENDLIST') throw unsupported();
    else if (!line.startsWith('#')) {
      if (!duration || segments.length >= 16000) throw unsupported();
      segments.push({ url: mediaURL(line, base), duration, discontinuity });
      duration = undefined;
      discontinuity = false;
    }
  }
  if (!segments.length || duration) throw unsupported();
  const target = Math.ceil(Math.max(...segments.map(s => s.duration)));
  const manifest = ['#EXTM3U', '#EXT-X-VERSION:' + (map ? 7 : 3), '#EXT-X-TARGETDURATION:' + target];
  const paths = new Map();
  if (map) {
    paths.set('init.mp4', map);
    manifest.push('#EXT-X-MAP:URI="init.mp4"');
  }
  segments.forEach((s, i) => {
    const path = i + (map ? '.m4s' : '.ts');
    paths.set(path, s.url);
    if (s.discontinuity) manifest.push('#EXT-X-DISCONTINUITY');
    manifest.push('#EXTINF:' + s.duration + ',', path);
  });
  const list = Buffer.from([...manifest, '#EXT-X-ENDLIST', ''].join('\n'));
  const cache = new Map();
  let cached = 0;
  async function load(path) {
    const { response } = await get(paths.get(path));
    const data = await bytes(response, 32 * MiB);
    const kind = data.toString('latin1', 4, 8);
    if (map ? !['ftyp', 'styp', 'sidx', 'moof'].includes(kind) :
      data[0] !== 0x47 || data[188] !== 0x47 || data[376] !== 0x47) throw unsupported();
    file.downloaded += data.length;
    cached += data.length;
    while (cached > 16 * MiB && cache.size > 0) {
      const key = cache.keys().next().value;
      cached -= cache.get(key).length;
      cache.delete(key);
    }
    if (data.length > 16 * MiB) cached -= data.length;
    else cache.set(path, data);
    return data;
  }
  const file = {
    name: 'HLS 点播', hls: true, downloaded: 0, length: 0,
    async part(path) {
      if (path === 'index.m3u8') return list;
      if (!paths.has(path)) throw unsupported();
      return cache.get(path) || load(path);
    },
  };
  return file;
}

async function onlineVideo({ uri, quality, signal, request }) {
  const origin = mediaURL(uri);
  const send = request || transport(origin, signal);
  async function get(address, opts = {}) {
    let url = mediaURL(address.href || address, origin);
    const options = {
      redirect: 'manual', credentials: 'omit',
      signal: opts.signal || AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      headers: { 'Accept-Encoding': 'identity', ...opts.headers },
    };
    for (let n = 0; n <= 2; n++) {
      options.signal.throwIfAborted();
      const response = await send(url.href, options);
      if ((response.status === 200 || (response.status === 206 && options.headers.Range)) &&
          /^(?:identity)?$/i.test(response.headers.get('content-encoding') || '')) return { response, url };
      await response.body?.cancel();
      if ([401, 403, 404, 410].includes(response.status)) {
        throw Object.assign(Error('视频直链不可用（HTTP ' + response.status + '），请尝试原站播放器'), {code:'LG_MEDIA_HTTP'});
      }
      if (![301, 302, 303, 307, 308].includes(response.status)) throw invalid();
      url = mediaURL(response.headers.get('location'), url);
    }
    throw invalid();
  }
  const hls = /\.m3u8$/i.test(origin.pathname);
  const { response, url } = await get(origin, hls ? {} : { headers: { Range: 'bytes=0-' + (blockSize - 1) } });
  const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (hls || /\.m3u8$/i.test(url.pathname) || /^(?:audio|application)\/(?:vnd\.apple\.mpegurl|x-mpegurl|mpegurl)$/.test(mime)) {
    let lines = playlist(await bytes(response, MiB));
    const selected = rendition(lines, url, quality);
    if (!selected) return hlsVideo(lines, url, get);
    const child = await get(selected);
    lines = playlist(await bytes(child.response, MiB));
    return hlsVideo(lines, child.url, get);
  }
  const type = /\.(?:mp4|m4v|webm|mkv)$/i.test(url.pathname) || ['video/mp4', 'video/webm', 'video/x-m4v', 'video/x-matroska'].includes(mime);
  const range = response.headers.get('content-range')?.match(/^bytes 0-(\d+)\/(\d+)$/i);
  const length = Number(range?.[2]);
  if (!type || (response.status === 206 && (!Number.isSafeInteger(length) || length < 1 ||
      Number(range[1]) !== Math.min(blockSize, length) - 1))) {
    await response.body?.cancel();
    throw invalid();
  }
  const size = Number(response.headers.get('content-length'));
  if (response.status === 200 && !(size > 0 && size <= 8 * MiB)) {
    return sequentialVideo(response, url, get, Number.isSafeInteger(size) && size > 0 ? size : 0);
  }
  const head = await bytes(response, response.status === 206 ? Math.min(blockSize, length) : size);
  const ext = videoType(head);
  if (!ext || head.length !== (response.status === 206 ? Math.min(blockSize, length) : size)) throw invalid();
  const name = '在线视频.' + ext;
  if (response.status === 200) {
    return { name, length: head.length, downloaded: head.length,
      createReadStream: ({ start, end }) => Readable.from(head.subarray(start, end + 1)) };
  }
  return rangedVideo({ name, address: url.href, length }, signal,
    async (address, opts) => (await get(address, opts)).response, { head });
}

module.exports = { onlineVideo, mediaURL, preferSitePlayer };
