'use strict';

const fs = require('node:fs');
const dns = require('node:dns').promises;
const { isIPv4 } = require('node:net');
const path = require('node:path');
const http = require('node:http');
const { randomBytes } = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { EventEmitter, once } = require('node:events');
const { knownPage, publicVideo, blockSize } = require('./video-source.cjs');
const { onlineVideo, mediaURL, preferSitePlayer } = require('./stream-source.cjs');
const { playbackInput } = require('../search/links.cjs');
const { randomPosition } = require('./watch.cjs');
const run = promisify(execFile);
const token = () => '/' + randomBytes(24).toString('hex');
const MiB = 1024 * 1024;
const video = /\.(mp4|m4v|mkv|mov|webm|avi|wmv|asf|flv|ts|mts|m2ts|mpeg|mpg|vob|ogv|rmvb?|3gp|divx|f4v|mxf)$/i;
const formats = 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,mpeg,mpegts,flv,asf,rm,ogg,mxf';
const inputOptions = session => [
  '-v', 'error', '-threads', session.economy ? '1' : '2', '-protocol_whitelist', 'http,tcp',
  ...(session.file.hls ? ['-format_whitelist', 'hls,mpegts,mov,mp4,m4a,3gp,3g2,mj2',
    '-f', 'hls', '-http_seekable', '0', '-http_multiple', '0'] : ['-format_whitelist', formats]),
];
const normalProbe = ['-probesize', '5000000', '-analyzeduration', '4000000'];
const quickProbe = ['-probesize', '524288', '-analyzeduration', '750000'];

// Only the info hash and known tracker endpoints are consumed from untrusted pages.
// Never pass through local paths, web seeds, exact-source URLs or direct peer hints.
function magnetId(uri) {
  if (typeof uri !== 'string' || uri.length > 16384 || !/^\s*magnet(?::|%3a)(?:\?|%3f)/i.test(uri))
    throw Error('无效的磁力链接');
  // Floating windows receive the original card URI, including HTML entities.
  // Apply the same BTIH and query normalization used by the main player.
  const params = new URL(playbackInput(uri).uri).searchParams;
  const trackers = new Set();
  for (const value of params.getAll('tr')) {
    const match = /^udp:\/\/([a-z0-9.-]+:\d+)(?:\/announce)?\/?$/i.exec(value);
    if (match && require('../../config/media-rules.json').trackerAuthorities.includes(match[1].toLowerCase()))
      trackers.add('udp://' + match[1].toLowerCase() + '/announce');
  }
  return 'magnet:?xt=' + params.get('xt') + [...trackers].map(tr => '&tr=' + encodeURIComponent(tr)).join('');
}

function videoChoices(files, quality) {
  const videos = files.filter(f => video.test(f.name) && f.length > 0).sort((a, b) => b.length - a.length);
  if (!videos.length) throw Error('磁力链接中没有可播放的视频文件');
  const primary = videos.find(f => !/(?:^|[.\s_-])(sample|trailer|preview|预告|样片)(?:[.\s_-]|$)/i.test(f.name)) || videos[0];
  const sizeTag = /\b(360|480|540|576|720|1080|1440|2160|4320)p?\b/i;
  const stem = f => f.name.toLowerCase().replace(/[_ .-]+/g, ' ').replace(/ [^ ]+$/, '');
  const family = f => stem(f).replace(sizeTag, '').replace(/\s+/g, ' ').trim();
  const height = f => Number(stem(f).match(sizeTag)?.[1]);
  if (!height(primary) || !family(primary)) return [primary];
  // Avoid selecting another episode just because its file happens to be smaller.
  const target = quality === 'auto' ? 720 : Number(quality);
  const versions = videos.filter(f => height(f) && family(f) === family(primary));
  const preferred = quality === 'original' ? primary :
    versions.filter(f => height(f) <= target).sort((a, b) => height(b) - height(a) || a.length - b.length)[0]
    || versions.sort((a, b) => height(a) - height(b))[0];
  return [...new Set([preferred, primary, ...versions])].slice(0, 2);
}

// A fresh cache per torrent. Numeric block names never use torrent-controlled paths.
class PieceStore {
  constructor(chunkLength, options) {
    this.chunkLength = chunkLength;
    this.length = options.length;
    this.dir = options.path;
    this.torrent = options.torrent;
    // WebTorrent 2.8.5 normally reads and hashes every old piece before
    // 'ready'. This directory was just created. An empty bitfield describes
    // it exactly; skipVerify would incorrectly mark every piece as present.
    if ('_startupBitfield' in this.torrent)
      this.torrent._startupBitfield = new Uint8Array(Math.ceil(this.torrent.pieces.length / 8));
    this.limit = Math.max(options.cacheBytes, 4 * chunkLength);
    this.window = Math.min(8 * MiB, Math.max(chunkLength, Math.floor(this.limit / 8)));
    this.blocks = new Map();
    this.pins = new Set();
    this.bytes = 0;
    this.serial = 0;
    this.missing = Error('未缓存');
    this.pending = new Set();
    options.register(this);
  }
  protect(start, end) {
    // Include one neighbouring piece on either side of the active read window.
    const range = [Math.floor(start / this.chunkLength) - 1, Math.floor(end / this.chunkLength) + 1];
    this.pins.add(range);
    return () => { if (this.pins.delete(range)) this.trim(); };
  }
  trim() {
    const torrent = this.torrent;
    if (torrent.destroyed || this.bytes <= this.limit) return;
    for (const [i, entry] of this.blocks) {
      if (this.bytes <= this.limit) break;
      if (entry.readers || !torrent.bitfield.get(i) || [...this.pins].some(([a, b]) => a <= i && i <= b)) continue;
      // WebTorrent 2.8.5: losing a verified piece must invalidate the bitfield,
      // file.done and peer claims before a subsequent seek can select it again.
      torrent._markUnverified(i);
      torrent._reservations[i] = [];
      torrent._critical[i] = false;
      for (const wire of torrent.wires) wire.lt_donthave?.donthave(i);
      this.blocks.delete(i);
      this.bytes -= entry.size;
      const remove = fs.promises.rm(entry.path, { force: true });
      this.pending.add(remove);
      remove.catch(error => {
        if (!torrent.destroyed) torrent.emit('error', error);
      }).finally(() => this.pending.delete(remove));
    }
    if (torrent.done) torrent._checkDone();
  }
  put(i, bytes, done) {
    if (!Number.isSafeInteger(i) || i < 0) return done(Error('无效的数据块'));
    // A backward seek may refetch a piece before its old unlink finishes.
    const entry = { path: path.join(this.dir, i + '-' + ++this.serial), readers: 0, size: bytes.length };
    const write = fs.promises.writeFile(entry.path, bytes);
    this.pending.add(write);
    write.then(() => {
      this.blocks.set(i, entry);
      this.bytes += entry.size;
      done(null);
      this.trim();
    }, done).finally(() => this.pending.delete(write));
  }
  get(i, opts, done) {
    if (typeof opts === 'function') { done = opts; opts = {}; }
    const entry = this.blocks.get(i);
    if (!entry) return queueMicrotask(() => done(this.missing));
    this.blocks.delete(i);
    this.blocks.set(i, entry);
    entry.readers++;
    const read = fs.promises.readFile(entry.path);
    this.pending.add(read);
    read.then(bytes => {
      const offset = opts?.offset || 0;
      done(null, bytes.subarray(offset, offset + (opts?.length ?? bytes.length)));
    }, done).finally(() => {
      this.pending.delete(read);
      entry.readers--;
      this.trim();
    });
  }
  close(done) { Promise.allSettled(this.pending).then(() => done?.()); }
  destroy(done) { this.close(done); }
}

// A torrent can download many unrelated pieces while the decoder is
// blocked on one missing piece. Track the demanded piece at each offset,
// falling back to total traffic only for clients without piece counters.
function pendingPiece(torrent, file, pos) {
  const index = Math.floor((file.offset + pos) / torrent.pieceLength);
  const remaining = () => torrent.pieces?.[index]?.missing;
  const progress = Number.isFinite(remaining()) ? remaining : () => torrent.received;
  return { at: Date.now(), progress, value: progress() };
}

async function streamSource(session, req, res, snapshot = false) {
  const file = session.file;
  if (file.sequential) {
    res.writeHead(200, { 'Accept-Ranges': 'none', 'Content-Type': 'application/octet-stream' });
    if (req.method === 'HEAD') return res.end();
    const closed = new AbortController();
    res.once('close', () => closed.abort());
    const signal = AbortSignal.any([session.abort.signal, closed.signal]);
    for await (const chunk of file.sequential(signal, !session.ready)) {
      if (session.paused) await once(session.events, 'resume', { signal });
      if (!res.write(chunk)) await once(res, 'drain', { signal });
    }
    return res.end();
  }
  const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Math.min(file.length - 1, Number(range[2])) : file.length - 1;
  if ((req.headers.range && !range) || start > end) {
    res.writeHead(416, { 'Content-Range': 'bytes */' + file.length }).end();
    return;
  }
  if (range) res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + file.length);
  res.writeHead(range ? 206 : 200, {
    'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Content-Type': 'application/octet-stream',
  });
  if (req.method === 'HEAD') return res.end();
  // Limit outstanding WebTorrent selections. FFmpeg often asks for the entire
  // remaining file, then immediately seeks elsewhere to read the index.
  let reader, release;
  const closed = new AbortController();
  const waiting = session.torrent && !snapshot ? session.pendingReads : null;
  res.once('close', () => { closed.abort(); reader?.destroy(); release?.(); waiting?.delete(res); });
  for (let pos = start; pos <= end && !res.destroyed;) {
    if (!snapshot && session.paused) await once(session.events, 'resume', { signal: closed.signal });
    // During probing FFprobe often skips from the header to a tail index.
    // Don't compete with that seek by selecting 8 MiB at every offset.
    const windowSize = session.store && !session.ready
      ? Math.min(session.store.window, Math.max(MiB, session.store.chunkLength))
      : session.store?.window || 8 * MiB;
    // A random preview doesn't need playback's multi-megabyte read-ahead.
    // End on a cache block boundary so the ranged reader won't prefetch the next one.
    const last = Math.min(end, snapshot
      ? (Math.floor(pos / blockSize) + 1) * blockSize - 1
      : pos + windowSize - 1);
    release = session.store?.protect(file.offset + pos, file.offset + last);
    try {
      const range = { start: pos, end: last };
      if (session.direct && session.ready && !snapshot) range.playback = true;
      reader = file.createReadStream(range);
      waiting?.set(res, pendingPiece(session.torrent, file, pos));
      for await (const chunk of reader) {
        if (res.destroyed) return;
        const bytes = chunk.subarray(0, last - pos + 1);
        pos += bytes.length;
        if (!res.write(bytes)) {
          // Backpressure from a paused or fully buffered decoder is normal.
          waiting?.delete(res);
          await once(res, 'drain', { signal: closed.signal });
        }
        if (pos > last) break;
        waiting?.set(res, pendingPiece(session.torrent, file, pos));
      }
    } finally {
      waiting?.delete(res);
      release?.();
    }
    if (pos <= last) throw Error('媒体分片中断');
  }
  res.end();
}

const sheet = { cols: 5, rows: 3, frames: 15, fps: 6 };
const clipLength = sheet.frames / sheet.fps;
const stillFilter = "scale=w='min(480,iw)':h='min(480,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2";
// A 288x162 pixel budget and a 288px maximum edge, including for portrait
// and anamorphic material. Scale before tiling so no full-size sheet is built.
function motionFilter(layout) {
  const cap = layout.count ? 96 : 144;
  const edge = ratio => '2*clip(round(min('+cap+'*('+ratio+'),'+cap*.75+'*sqrt('+ratio+'))),1,'+cap+')';
  return [
    'fps=' + layout.fps + ':start_time=0',
    "scale=w='" + edge('dar') + "':h='" + edge('1/dar') + "':flags=fast_bilinear",
    'setsar=1',
    // Pad a slightly short stream with its last real frame.
    'tpad=stop_mode=clone:stop=' + (layout.frames - 1),
    'tile=' + layout.cols + 'x' + layout.rows,
  ].join(',');
}

// The snapshot has its own read cursor. It never starts or seeks the playback
// decoder, and the temporary source can only be reached through loopback.
async function snapshot(session, seconds, ffmpegPath, signal, motion, batch) {
  signal.throwIfAborted();
  const source = session.file.hls ? session.source : token();
  session.framePath = source;
  if (session.paused) session.torrent?.resume();
  const deadline = AbortSignal.timeout(15000);
  const job = AbortSignal.any([signal, deadline]);
  // During first paint a single seek can produce several 2.5 s loops whose
  // start times are one second apart. The views share one JPEG and decoder.
  // Keep the read short on torrents and never run past the source duration.
  const count = Math.min(Number.isInteger(batch) ? batch : 1, session.torrent ? 3 : 9,
    Math.floor(session.duration - seconds - clipLength) + 1);
  const layout = count > 1 ? {...sheet, count, cols:3, rows:5+(count-1)*2} : sheet;
  const span = layout.cols * layout.rows / layout.fps;
  async function grab(animated) {
    job.throwIfAborted();
    const at = motion ? Math.min(seconds, Math.max(0, session.duration - .25)) : seconds;
    const { stdout } = await run(ffmpegPath, [
      '-nostdin', '-filter_threads', '1', ...inputOptions(session), ...session.probeOptions,
      '-ss', String(at), ...(animated ? ['-t', String(span)] : []), '-i', session.base + source,
      '-map', '0:' + session.media.index, '-an', '-sn', '-dn', '-map_metadata', '-1', '-frames:v', '1',
      '-vf', animated ? motionFilter(layout) : stillFilter,
      '-threads:v', '1', '-c:v', 'mjpeg', '-q:v', animated ? '6' : '4', '-f', 'image2pipe', 'pipe:1',
    ], { maxBuffer: MiB, encoding: 'buffer', windowsHide: true, signal: job });
    job.throwIfAborted();
    if (stdout.length < 4 || stdout.readUInt16BE(0) !== 0xffd8 ||
        stdout.readUInt16BE(stdout.length - 2) !== 0xffd9) throw Error();
    return { seconds, url: 'data:image/jpeg;base64,' + stdout.toString('base64'), ...(animated && layout) };
  }
  try {
    if (motion && session.duration - seconds >= clipLength) {
      try { return await grab(true); }
      catch (error) {
        job.throwIfAborted();
        if (error.killed || error.code === 'ENOENT' || /timed? out|connection|server returned/i.test(error.stderr)) throw error;
      }
    }
    return await grab(false);
  } catch {
    signal.throwIfAborted();
    throw Error(deadline.aborted ? '截取画面超时，请更换时间或片源' : '无法截取此处画面');
  } finally {
    if (session.framePath === source) {
      session.framePath = null;
      if (session.paused && !session.abort.signal.aborted) session.torrent?.pause();
    }
  }
}

function streamMp4(session, req, res, ffmpegPath) {
  const { quality, start, media } = session;
  res.setHeader('Content-Type', 'video/mp4');
  res.setHeader('Accept-Ranges', 'none');
  if (req.method === 'HEAD') return res.end();
  session.decoder?.kill();
  const cap = quality === 'auto' ? 720 : quality === 'original' ? 0 : Number(quality);
  const copy = !start && media.codec_name === 'h264' && media.pix_fmt === 'yuv420p' && (!cap || media.height <= cap);
  const encode = copy ? ['-c:v', 'copy'] : [
    '-vf', cap ? "scale=w=-2:h='min(" + cap + ",trunc(ih/2)*2)'" : 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    '-c:v', 'libx264', '-threads:v', session.economy ? '1' : '2', '-pix_fmt', 'yuv420p', '-preset', session.economy ? 'ultrafast' : 'veryfast', '-tune', 'zerolatency', '-crf', cap && cap <= 480 ? '27' : '23', '-g', '48',
  ];
  const child = session.decoder = spawn(ffmpegPath, [
    '-nostdin', '-filter_threads', '1', ...inputOptions(session), ...session.probeOptions, '-readrate', '1.1', '-readrate_initial_burst', session.economy ? '3' : '8',
    ...(start ? ['-ss', String(start)] : []), '-i', session.base + session.source,
    '-map', '0:' + media.index, '-map', '0:a:0?', '-sn', '-dn', '-map_metadata', '-1',
    ...encode, '-c:a', 'aac', '-ac', '2', '-b:a', '128k',
    '-movflags', '+frag_keyframe+empty_moov+default_base_moof', '-frag_duration', '500000', '-f', 'mp4', 'pipe:1',
  ], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  function fail(error) {
    if (session.decoder === child && !res.destroyed) {
      session.report(error?.code === 'ENOENT' ? '找不到 FFmpeg 播放组件' : '无法解码此视频，或当前资源已中断', true);
      res.destroy();
    }
  }
  child.once('error', fail);
  child.once('close', code => {
    if (code !== 0 || !child.stdout.readableDidRead) fail();
    if (session.decoder === child) session.decoder = null;
    res.end();
  });
  res.once('close', () => { if (child.exitCode === null) child.kill(); });
  child.stdout.once('data', () => {
    if (session.decoder === child) session.report(copy ? '原始视频流' : '正在转码预览');
  });
  child.stdout.pipe(res, { end: false });
}

async function probe(session, ffprobePath, signal = session.abort.signal, quick = true) {
  session.report('正在读取视频索引');
  const fast = quick && (session.direct || /\.(?:mp4|m4v|mkv|mov|webm)$/i.test(session.file.name));
  session.probeOptions = fast ? quickProbe : normalProbe;
  let result;
  try {
    const { stdout } = await run(ffprobePath, [
      ...inputOptions(session), ...session.probeOptions, '-show_entries', 'format=duration:stream=index,codec_type,codec_name,height,pix_fmt,duration:stream_disposition=attached_pic',
      '-of', 'json', session.base + session.source,
    ], { timeout: session.torrent ? 90000 : 45000, windowsHide: true, signal });
    result = JSON.parse(stdout);
  } catch (error) {
    signal.throwIfAborted();
    if (['ENOENT', 'EACCES', 'EPERM'].includes(error.code))
      throw Object.assign(Error('无法启动 FFprobe，请检查播放器组件是否完整'), { code: 'PROBE_UNAVAILABLE' });
    if (fast && !error.killed) return probe(session, ffprobePath, signal, false);
    throw Error(error.killed ? '视频索引读取超时，请尝试其他资源' : '无法读取视频信息，请检查文件格式或资源可用性');
  }
  const media = result.streams?.find(stream => stream.codec_type === 'video' && !stream.disposition?.attached_pic);
  if (fast && (!media?.height || !media.codec_name)) return probe(session, ffprobePath, signal, false);
  if (!media?.height || !media.codec_name) throw Error('此文件中没有可识别的视频轨道');
  session.duration = Number(result.format?.duration) || Number(media.duration) || 0;
  session.media = media;
}

function torrentError(cause) {
  if (cause?.code === 'ENOSPC') return Error('缓存空间不足，请清理磁盘后重试');
  if (['EACCES', 'EPERM', 'EROFS', 'ENOTDIR'].includes(cause?.code) && cause?.path)
    return Error('播放缓存目录不可写，请检查磁盘和文件夹权限');
  if (['EADDRINUSE', 'EADDRNOTAVAIL', 'EACCES', 'EPERM'].includes(cause?.code))
    return Error('无法启动磁力连接，请检查网络和应用的联网权限');
  return Error('无法读取磁力资源，请更换链接');
}

// One shared budget per settings provider. The main player, theater windows
// and room screens each create a WebTorrent client. A per-client full limit
// lets N screens use N times the configured bandwidth.
const bandwidthPools = new WeakMap();
function shareBandwidth(session, bandwidth) {
  if (typeof bandwidth !== 'function') return;
  let pool = bandwidthPools.get(bandwidth);
  if (!pool) {
    const clients = new Map();
    function update() {
      const limits = bandwidth();
      // UI values are decimal kbit/s. WebTorrent expects bytes/s and uses
      // -1 for unlimited, whereas 0 would stop even metadata exchange.
      const split = n => Number.isFinite(n) && n > 0 ? Math.max(1, Math.floor(n * 125 / clients.size)) : -1;
      const down = split(limits?.downloadKbps), up = split(limits?.uploadKbps);
      for (const [client, old] of clients) {
        if (client.destroyed) continue;
        if (old.down !== down) client.throttleDownload?.(down);
        if (old.up !== up) client.throttleUpload?.(up);
        old.down = down;
        old.up = up;
      }
    }
    pool = { clients, update, tick: setInterval(update, 1000).unref() };
    bandwidthPools.set(bandwidth, pool);
  }
  const client = session.client;
  pool.clients.set(client, {});
  session.abort.signal.addEventListener('abort', () => {
    pool.clients.delete(client);
    if (pool.clients.size) pool.update();
    else {
      clearInterval(pool.tick);
      bandwidthPools.delete(bandwidth);
    }
  }, { once: true });
  pool.update();
}

// Only keep a few public DHT contacts from the current application session.
// No torrent identifiers, peer hints or local network addresses are retained.
const recentRouters = new Map();
const virtualIP = host => /^198\.(18|19)\./.test(host);
function publicRouter(host) {
  if (!isIPv4(host) || virtualIP(host)) return false;
  const [a,b,c] = host.split('.').map(Number);
  return a > 0 && a < 224 && a !== 10 && a !== 127 &&
    !(a === 100 && b >= 64 && b < 128) && !(a === 169 && b === 254) &&
    !(a === 172 && b >= 16 && b < 32) && !(a === 192 && (b === 168 || b === 0 || b === 88 && c === 99)) &&
    !(a === 198 && b === 51 && c === 100) && !(a === 203 && b === 0 && c === 113);
}

function bootstrapRecovery(dht, signal) {
  // This version of k-rpc starts an IPv4 socket but queries just the first
  // DNS answer. Retry its own configured hosts with all OS-provided IPv4s.
  // A DHT "ready" event can also mean that every query timed out.
  const routers = dht?._rpc?.bootstrap;
  if (!routers?.length || !dht.addNode) return;
  const hosts = routers.filter(p => p.host && !isIPv4(p.host));
  if (!hosts.length) return;
  const remember = ({host, port}) => {
    if (!publicRouter(host) || !Number.isInteger(port) || port < 1 || port > 65535) return;
    recentRouters.delete(host);
    recentRouters.set(host, { port, expires: Date.now() + 10 * 60 * 1000 });
    if (recentRouters.size > 24) recentRouters.delete(recentRouters.keys().next().value);
  };
  dht.on('node', remember);
  signal.addEventListener('abort', () => dht.removeListener('node', remember), { once: true });
  let attempts = 0, pending = false, hint = '', syntheticRounds = 0;
  function refresh(seconds) {
    if (pending || attempts >= 3 || seconds < [3,10,20][attempts]) return;
    attempts++;
    pending = true;
    const active = () => !signal.aborted && !dht.destroyed && !dht.nodes.count();
    // Omit the ID so addNode must get a fresh pong before trusting a route.
    const recent = [...recentRouters].reverse().filter(([host, entry]) => {
      if (entry.expires > Date.now()) return true;
      recentRouters.delete(host);
      return false;
    });
    for (const [host,{port}] of recent.slice((attempts - 1) * 8, attempts * 8)) {
      if (active()) dht.addNode({host, port});
    }
    Promise.all(hosts.map(async ({host,port}) => {
      const records = await dns.lookup(host, {family:4, all:true}).catch(() => []);
      const addresses = [...new Set(records.map(r => r.address))];
      for (const ip of addresses.filter(publicRouter).slice(0,4)) {
        if (active()) dht.addNode({host:ip, port});
      }
      // A system proxy may legitimately forward UDP for synthetic answers.
      // Retry the configured router by its name through the normal socket,
      // without caching its synthetic address or changing the resolver.
      if (active() && addresses.length && addresses.every(virtualIP)) dht.addNode({host,port});
      return addresses;
    })).then(answers => {
      if (!active()) return;
      syntheticRounds = answers.every(a => a.length && a.every(virtualIP)) ? syntheticRounds + 1 : 0;
      hint = !answers.flat().length ? '引导域名未解析到 IPv4 地址，请检查系统 DNS' :
        syntheticRounds ? '引导地址均为保留地址，可能使用了代理的 Fake-IP 模式，请检查 UDP 转发' : '';
    }).finally(() => { pending = false; });
  }
  return { refresh, hint: () => hint, repeatedSynthetic: () => syntheticRounds >= 2 };
}

function monitorTorrent(session, torrent, fail) {
  const dht = session.client.dht, started = Date.now();
  const hasTracker = !!session.client.tracker && session.key.includes('&tr=');
  const lookup = hasTracker ? 'DHT 与 Tracker' : 'DHT';
  let candidates = 0, connected = false, announced = false, trackerReply = false, attempts = 0, querying = false;
  let ready = false, cancelLookup;
  const routed = () => !!dht?.nodes?.count?.();
  // A candidate near the end of discovery still needs a TCP handshake and
  // metadata exchange. Cap extensions so churning peers cannot stall forever.
  let deadline = started + (hasTracker ? 45000 : 30000);
  function extend(ms) {
    deadline = Math.min(started + 90000, Math.max(deadline, Date.now() + ms));
  }
  const signal = session.abort.signal;
  const recovery = bootstrapRecovery(dht, signal);
  session.pendingReads = new Map();
  torrent.on('peer', () => { candidates++; if (!ready) extend(20000); });
  torrent.on('wire', () => { connected = true; if (!ready) extend(35000); });
  torrent.once('dhtAnnounce', () => { announced = true; });
  torrent.once('trackerAnnounce', () => { trackerReply = true; });
  torrent.once('metadata', () => { extend(15000); session.report('已取得片源目录，正在准备缓存'); });
  torrent.once('ready', () => { ready = true; attempts = 0; });
  signal.addEventListener('abort', () => { cancelLookup?.(); session.pendingReads.clear(); }, { once: true });

  // torrent-discovery otherwise waits ~15 minutes after its first search.
  // Query only the existing DHT, never add a tracker or publish to a new service.
  function retry(seconds) {
    // The initial announce can still be waiting on slow nodes after
    // bootstrap. A populated routing table is sufficient for a lookup.
    if (attempts >= 3 || seconds < [7, 17, 34][attempts] || querying || (!announced && !routed()) ||
        torrent.private || !torrent.infoHash || !dht?.lookup || dht.destroyed) return;
    attempts++;
    querying = true;
    try {
      cancelLookup = dht.lookup(torrent.infoHash, () => { querying = false; });
    } catch { querying = false; }
  }
  return () => {
    if (signal.aborted || torrent.destroyed) return;
    const now = Date.now(), seconds = Math.floor((now - started) / 1000);
    const found = torrent.numPeers > 0;
    if (!ready) {
      const activeRoute = routed() || trackerReply;
      // Do not penalize late peers, working proxies or Tracker discovery.
      // Only cut the empty, repeatedly synthetic bootstrap wait short.
      const noRoute = !hasTracker && !activeRoute && !connected && !found && !candidates &&
        seconds >= 16 && recovery?.repeatedSynthetic();
      if (noRoute || now >= Math.max(deadline, activeRoute ? started + 50000 : 0)) {
        if (found || connected) return fail(Error('节点未返回完整片源目录，请重试或更换片源'));
        if (candidates) return fail(Error('已发现候选节点，但未能建立连接，请检查网络或换源'));
        if (!activeRoute && recovery?.hint())
          return fail(Error('未连接到 DHT 网络，' + recovery.hint() + (hasTracker ? '，Tracker 也未响应' : '，此磁链缺少可用 Tracker')));
        if (!activeRoute && hasTracker)
          return fail(Error('DHT 和 Tracker 均未响应，请检查 UDP 网络或换源'));
        if (!activeRoute)
          return fail(Error('未连接到 DHT 网络，此磁链没有可用的 Tracker。请检查 UDP 网络或换源'));
        return fail(Error(seconds + ' 秒内未找到可用节点，降低画质不会加快连接，请重试或更换片源'));
      }
      if (!found && !torrent.private && !routed()) recovery?.refresh(seconds);
      if (!found) retry(seconds);
      const stage = found ? '正在读取片源目录' : candidates ? '正在连接候选节点' :
        !activeRoute && recovery?.hint() ? 'DHT 重连中 · ' + recovery.hint() :
        (attempts ? '正在重新查找节点' : '正在查找资源节点') + ' · ' + lookup;
      return session.report(stage + ' · ' + seconds + ' 秒');
    }
    let idle = 0;
    for (const read of session.pendingReads.values()) {
      const value = read.progress();
      if (session.paused || read.value !== value) {
        read.at = now;
        read.value = value;
      }
      idle = Math.max(idle, (now - read.at) / 1000);
    }
    if (!session.paused && session.pendingReads.size) {
      // A connected peer may not have the required range. Look for another
      // source while keeping the existing connection alive.
      if (idle >= 7) retry(idle);
      if (idle >= (found ? 38 : 26)) return fail(Error(found
        ? '节点未提供所需视频分片，请换一个片源' : '片源节点已断开，未能取得视频分片，请重试或换源'));
      if (idle >= 5) return session.report(found ? '正在等待视频分片' : '正在等待片源重新连接', false, true);
    }
    session.report();
  };
}

// A signed overlay lives outside the install tree. Always load its native
// dependencies from the original, installer-verified player component.
function loadTorrent(){
  if(!global.lumiHost)return import('webtorrent');
  const file=require('node:path').join(global.lumiHost.base,'node_modules','webtorrent','index.js');
  return import(require('node:url').pathToFileURL(file).href);
}

async function openTorrent(session, uri, cacheDir, makeClient, bandwidth) {
  session.report('正在连接资源节点');
  const WebTorrent = (await loadTorrent().catch(() => { throw Error('无法加载磁力播放组件，请检查安装文件'); })).default;
  const { signal } = session.abort;
  signal.throwIfAborted();
  try {
    await fs.promises.mkdir(cacheDir, { recursive: true });
    signal.throwIfAborted();
    session.dir = fs.mkdtempSync(path.join(cacheDir, 'stream-'));
  } catch (error) {
    signal.throwIfAborted();
    throw Error(error.code === 'ENOSPC' ? '缓存空间不足，请清理磁盘后重试' : '无法创建播放缓存，请检查缓存目录和写入权限');
  }
  signal.throwIfAborted();
  const opts = { webSeeds: false, lsd: false, natUpnp: false, natPmp: false, utp: false };
  let client;
  try { client = session.client = makeClient ? makeClient(WebTorrent, opts) : new WebTorrent(opts); }
  catch (error) { throw makeClient && !error.code ? error : torrentError(error); }
  shareBandwidth(session, bandwidth);
  await new Promise((resolve, reject) => {
    const fail = error => {
      if (signal.aborted) return;
      if (session.ready) session.report(error.message, true);
      // The metadata promise may already be resolved while FFprobe is waiting
      // for pieces. A failed torrent must cancel that read immediately too.
      session.abort.abort(error);
      reject(error);
    };
    const onError = cause => fail(torrentError(cause));
    client.on('error', onError);
    let torrent;
    try {
      torrent = session.torrent = client.add(uri, {
        path: session.dir, store: PieceStore, storeCacheSlots: 4, deselect: true, strategy: 'sequential',
        storeOpts: { cacheBytes: session.cacheBytes, register: store => { session.store = store; } },
      });
    } catch (error) { return onError(error); }
    if (signal.aborted) return reject(signal.reason);
    torrent.on('error', onError);
    session.poll = monitorTorrent(session, torrent, fail);
    const cancel = () => reject(signal.reason);
    signal.addEventListener('abort', cancel, { once: true });
    torrent.once('ready', () => {
      signal.removeEventListener('abort', cancel);
      resolve();
    });
  });
}

async function dispose(session) {
  if (!session) return;
  clearInterval(session.tick);
  session.abort.abort(Error('已停止播放'));
  session.decoder?.kill();
  session.server?.close();
  session.server?.closeAllConnections();
  if (session.client && !session.client.destroyed) await new Promise(resolve => session.client.destroy(resolve));
  if (session.dir) await fs.promises.rm(session.dir, { recursive: true, force: true, maxRetries: 4 });
}

function createPlayer({ installed = true, ffmpegPath = 'ffmpeg', ffprobePath = 'ffprobe', cacheDir, cacheBytes = 1024 * MiB, onStatus = () => {}, makeClient, request, onlineRequest, random = Math.random, bandwidth }) {
  let active;
  function pause(paused) {
    if (!active) return;
    // Chromium may post the previous media element's pause event after a seek.
    if (paused && !active.decoder?.stdout.readableDidRead) return;
    active.paused = !!paused;
    if (paused) {
      if (!active.framePath) active.torrent?.pause();
      active.decoder?.stdout.pause();
    } else {
      active.events.emit('resume');
      active.torrent?.resume();
      active.decoder?.stdout.resume();
    }
  }
  async function stop() {
    const session = active;
    active = null;
    await dispose(session);
  }
  function cancelFrames() {
    if (!active?.frames) return;
    active.frames.controller.abort(Error('已取消截图'));
    active.frames = null;
  }
  async function frame(seconds, motion = false, batch = 1) {
    const session = active;
    if (!session?.ready || !(session.duration > 0) || session.file.sequential) throw Error('此片源暂不支持定位截图');
    if (!Number.isFinite(seconds) || seconds < 0 || seconds >= session.duration) throw Error('截图时间超出影片范围');
    const queue = session.frames ??= { controller: new AbortController(), last: Promise.resolve(), count: 0 };
    if (queue.count >= 3) throw Error('截图队列已满');
    const signal = AbortSignal.any([session.abort.signal, queue.controller.signal]);
    queue.count++;
    const task = queue.last.then(() => snapshot(session, seconds, ffmpegPath, signal, motion === true, batch));
    queue.last = task.then(() => {}, () => {});
    try { return await task; }
    finally { queue.count--; }
  }
  async function play({ uri, filePath, quality = 'auto', start, randomStart = false, siteUrls, p2pOnly = false, online = false, economy = false }) {
    if(!installed)throw Error('需要播放器组件，请退出后重新运行分包安装器，勾选「本地播放引擎」');
    if (!['auto', '360', '480', '720', '1080', 'original'].includes(quality)) throw Error('不支持的画质');
    const pickStart = randomStart === true && start === undefined;
    if (start === undefined) start = 0;
    if (!Number.isFinite(start) || start < 0) throw Error('无效的播放时间');
    if (filePath && (!path.isAbsolute(filePath) || !video.test(filePath))) throw Error('请选择有效的本地视频');
    // The main process opts in only after matching a collected resource.
    if (online && (online !== true || filePath || p2pOnly)) throw Error('视频来源不正确');
    const key = filePath || (online ? mediaURL(uri).href : magnetId(uri));
    const previous = active;
    const page = !filePath && !online && !p2pOnly && knownPage(siteUrls);
    const reuse = previous?.key === key && previous.ready && !previous.abort.signal.aborted &&
      (!previous.direct || (online && !previous.file.hls) || ((online || page) && previous.quality === quality));
    const session = active = reuse ? previous : {
      key, cacheBytes, abort: new AbortController(), events: new EventEmitter(),
      report(message = this.message, failed = false, transient = false) {
        if (active !== this || this.abort.signal.aborted) return;
        if (!transient) this.message = message;
        const t = !this.torrent?.destroyed && this.torrent;
        const bufferedBytes = (this.direct || t) && this.file ? this.file.downloaded : 0;
        onStatus({
          message, progress: bufferedBytes && this.file.length ? Math.min(1, bufferedBytes / this.file.length) : 0, bufferedBytes,
          cachedBytes: this.store?.bytes || 0,
          direct: !!this.direct,
          ...(this.ready && { url: this.base + this.output }),
          speed: t?.downloadSpeed || 0, peers: t?.numPeers || 0, local: !!filePath, ...(failed && { error: message }),
        });
      },
    };
    try {
      session.economy = economy === true;
      session.ready = false;
      if (!reuse) {
        await dispose(previous);
        session.abort.signal.throwIfAborted();
        if (filePath) {
          const stat = await fs.promises.stat(filePath).catch(() => { throw Error('无法访问本地视频，请重新选择文件'); });
          if (!stat.isFile() || !stat.size) throw Error('请选择有效的本地视频');
          session.file = { name: path.basename(filePath), length: stat.size, createReadStream: range => fs.createReadStream(filePath, range) };
        } else session.tick = setInterval(() => session.poll ? session.poll() : session.report(), 1000);
        session.abort.signal.throwIfAborted();
        const server = session.server = http.createServer((req, res) => {
          res.setHeader('Cache-Control', 'no-store');
          if (req.headers.host !== session.host || !['GET', 'HEAD'].includes(req.method)) return res.writeHead(403).end();
          if (session.list && req.url.startsWith(session.list)) {
            const name = req.url.slice(session.list.length);
            return void session.file.part(name).then(data => {
              const type = name.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : name.endsWith('.ts') ? 'video/mp2t' : 'video/mp4';
              res.writeHead(200, { 'Content-Type': type, 'Content-Length': data.length });
              res.end(req.method === 'HEAD' ? undefined : data);
            }).catch(() => res.writeHead(502).end());
          }
          if (req.url === session.source) return void streamSource(session, req, res).catch(() => res.destroy());
          if (req.url === session.framePath) return void streamSource(session, req, res, true).catch(() => res.destroy());
          if (req.url === session.output && session.ready) {
            // Electron's local file renderer needs origin-clean video for WebGL.
            if (req.headers.origin === 'null' || req.headers.origin === 'file://')
              res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
            return streamMp4(session, req, res, ffmpegPath);
          }
          res.writeHead(404).end();
        });
        server.listen({ port: 0, host: '127.0.0.1', signal: session.abort.signal });
        await once(server, 'listening', { signal: session.abort.signal });
        session.host = '127.0.0.1:' + server.address().port;
        session.base = 'http://' + session.host;
        if (online) {
          session.direct = true;
          session.report('正在读取原站视频');
          try {
            session.file = await onlineVideo({ uri: key, quality, signal: session.abort.signal, request: onlineRequest });
          } catch (error) {
            session.abort.signal.throwIfAborted();
            if (preferSitePlayer(error?.code)) throw error;
            throw Error('无法读取原站视频，请在内置浏览器中打开原页面');
          }
        } else if (page) {
          const attempt = new AbortController();
          let timeout = setTimeout(() => attempt.abort(), 10000);
          const signal = AbortSignal.any([attempt.signal, session.abort.signal]);
          try {
            session.direct = true;
            session.report('正在核对原站视频');
            session.file = await publicVideo({ page, uri: key, quality, signal, request });
            // The public catalogue, file identity and first range are now
            // verified. Index reads need their own deadline on slow links.
            clearTimeout(timeout);
            timeout = setTimeout(() => attempt.abort(), 16000);
            session.source = token();
            await probe(session, ffprobePath, signal);
          } catch (error) {
            attempt.abort();
            session.abort.signal.throwIfAborted();
            if (error.code === 'PROBE_UNAVAILABLE') throw error;
            session.file = null;
            session.direct = false;
            session.source = '';
          } finally { clearTimeout(timeout); }
        }
        if (!filePath && !session.direct) {
          await openTorrent(session, key, cacheDir, makeClient, bandwidth);
          session.abort.signal.throwIfAborted();
        }
      } else {
        session.frames?.controller.abort(Error('已切换播放位置'));
        session.frames = null;
        session.decoder?.kill();
        session.decoder = null;
        pause(false);
      }
      const candidates = session.torrent ? videoChoices(session.torrent.files, quality) : [session.file];
      for (const file of candidates) {
        if (session.media && file === session.file) break;
        session.file = file;
        if (file.hls) {
          session.list = token() + '/';
          session.source = session.list + 'index.m3u8';
        } else session.source = token();
        try { await probe(session, ffprobePath); break; }
        catch (error) {
          session.abort.signal.throwIfAborted();
          if (file === candidates.at(-1) || error.code === 'PROBE_UNAVAILABLE') throw error;
          session.report('此版本无法读取，正在尝试同片其他画质');
        }
      }
      const file = session.file;
      session.abort.signal.throwIfAborted();
      session.output = token();
      const seekable = Number.isFinite(session.duration) && session.duration > 0 && !session.file.sequential;
      if (pickStart && seekable) start = randomPosition(session.duration, undefined, random);
      session.start = session.duration ? Math.min(start, Math.max(0, session.duration - 0.1)) : start;
      session.quality = quality;
      session.ready = true;
      session.report('正在缓冲');
      const alternateQuality = !!file.hls || !!(session.direct && page) ||
        !!(session.torrent && videoChoices(session.torrent.files, '360').length > 1);
      return { url: session.base + session.output, name: file.name, bytes: file.length, duration: session.duration, start: session.start, seekable, quality, local: !!filePath, direct: !!session.direct,
        sourceHeight: session.media.height, alternateQuality };
    } catch (error) {
      if (active === session) await stop();
      throw error;
    }
  }
  return { play, pause, stop, frame, cancelFrames };
}

module.exports = { createPlayer, loadTorrent };
