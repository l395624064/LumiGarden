'use strict';
const movie = $('movie'), media = $('media');
let playback = null, stream = null, playVersion = 0, seeking = false;
let mediaSources = [], position = 0, pausedByUser = false, lastStatus = {}, slowTimer;
const stamp = n => {
  n = Math.floor(n || 0);
  const parts = [Math.floor(n / 60) % 60, n % 60];
  if (n >= 3600) parts.unshift(Math.floor(n / 3600));
  return parts.map(x => String(x).padStart(2, '0')).join(':');
};

const mediaSource = node('select');
mediaSource.id = 'mediaSource';
mediaSource.hidden = true;
mediaSource.setAttribute('aria-label', '切换片源');
$('quality').before(mediaSource);
const notice = node('div', 'media-notice');
const noticeText = node('span'), noticeActions = node('div', 'media-actions');
const retryStream = btn('重试', () => playFrom(position), 'outline', 'refresh');
retryStream.id = 'retryStream';
const nextSource = btn('换一个片源', () => switchSource((mediaSource.selectedIndex + 1) % mediaSources.length), 'primary');
nextSource.id = 'nextSource';
const useMagnet = btn('改用磁力播放', () => {
  if (!playback?.uri) return;
  playback.p2pOnly = true;
  playFrom(currentPosition());
}, 'outline');
useMagnet.id = 'useMagnet';
const externalSource = btn('复制链接', async () => {
  const uri=playback?.uri;
  if(!uri)return;
  const selected=mediaSources.find(s=>s.uri===uri);
  try {
    const text=selected?.jobId ? await api.copyMagnet({id:selected.jobId,uri}) :
      await navigator.clipboard.writeText(uri).then(()=>'已复制链接，可粘贴到下载客户端');
    if(playback?.uri===uri)$('mediaStatus').textContent=text;
  } catch (e) {
    if(playback?.uri===uri)$('mediaStatus').textContent=errorText(e);
  }
}, 'outline');
externalSource.id = 'externalSource';
// Always require a separate user action after playback fails. The theater sends
// only a screen id so the current source stays in the main process.
function createMagnetOpener(request) {
  const button = btn('系统打开', async () => {
    if (button.hidden || button.disabled || !button.isConnected) return;
    const target = request();
    if (!target) return;
    button.disabled = true;
    try { toast(await api.externalMagnet(target)); }
    catch (e) { toast(errorText(e)); }
    finally { button.disabled = false; }
  }, 'systemMagnet outline');
  button.title = '复制磁力链接并用系统默认应用打开';
  button.hidden = true;
  return button;
}
const canOpenMagnet = () => notice.dataset.state === 'error' && /^magnet(?::\?|(?:%3a|:)%3f)/i.test(playback?.uri);
const systemMagnet = createMagnetOpener(() => canOpenMagnet() ? {uri:playback.uri} : null);
noticeActions.append(retryStream, useMagnet, nextSource, externalSource, systemMagnet);
notice.append(noticeText, noticeActions);
noticeText.setAttribute('role', 'status');
$('buffer').replaceChildren(notice);
movie.tabIndex = 0;
movie.preload = 'auto';

function message(text = '', kind = '') {
  clearTimeout(slowTimer);
  notice.dataset.state = kind;
  noticeText.textContent = text;
  $('buffer').hidden = !text;
  nextSource.hidden = mediaSources.length < 2 || kind === 'ended';
  const card = mediaSources.find(s=>s.uri===playback?.uri);
  externalSource.hidden = kind==='ended'||!playback?.uri;
  systemMagnet.hidden = !canOpenMagnet();
  externalSource.textContent = card?.jobId ? magnetLabels[settings.magnetAction] : '复制链接';
  useMagnet.hidden = kind === 'ended' || !/^magnet:/i.test(playback?.uri) || playback.online || !lastStatus.direct || playback.p2pOnly;
  retryStream.textContent = kind === 'ended' ? '重新播放' : '重试';
  noticeActions.hidden = kind !== 'error' && kind !== 'ended';
  if (kind === 'loading') {
    slowTimer = setTimeout(() => { noticeActions.hidden = false; }, 5000);
  }
}

function setMediaSources(uri, magnets) {
  const sources = new Map();
  for (const m of [...magnets, { uri }]) {
    if(m?.online&&/^https?:\/\//i.test(m.uri)){sources.set(m.uri,m);continue;}
    if (!/^magnet:\?/i.test(m?.uri)) continue;
    const id = new URL(m.uri).searchParams.get('xt')?.toLowerCase() || m.uri;
    if (!sources.has(id) || (m.uri === uri && m.name)) sources.set(id, m);
  }
  mediaSources = [...sources.values()];
  mediaSource.replaceChildren(...mediaSources.map((m, i) => {
    const size = m.size > 0 ? ' · ' + (m.size >= 1073741824 ? (m.size / 1073741824).toFixed(2) + ' GB' : Math.round(m.size / 1048576) + ' MB') : '';
    return new Option('片源 ' + (i + 1) + size + (m.name ? ' · ' + m.name : ''), String(i));
  }));
  mediaSource.hidden = mediaSources.length < 2;
  mediaSource.selectedIndex = Math.max(0, mediaSources.findIndex(m => m.uri === uri));
  mediaSource.title = mediaSource.selectedOptions[0]?.text || '';
}
function switchSource(index) {
  if (!mediaSources[index]) return;
  mediaSource.selectedIndex = index;
  mediaSource.title = mediaSource.selectedOptions[0].text;
  $('uri').value = mediaSources[index].uri;
  playback = { uri: $('uri').value,online:mediaSources[index].online };
  playFrom(currentPosition());
}
mediaSource.onchange = () => switchSource(mediaSource.selectedIndex);

let sitePlayback, mediaQueue;
function siteRect(){
  if(document.querySelector('dialog[open],#navOverflow:not([hidden])'))return null;
  const {x,y,width,height}=$('webViewport').getBoundingClientRect();
  return {x,y,width,height};
}
function resizeSitePlayer(){
  if(sitePlayback&&!media.hidden)api.webPlayer({op:'resize',token:sitePlayback.token,rect:siteRect()});
}
new ResizeObserver(resizeSitePlayer).observe($('webViewport'));
window.addEventListener('resize',resizeSitePlayer);
media.addEventListener('scroll',resizeSitePlayer);
function stopSitePlayer(){
  if(!sitePlayback)return;
  api.webPlayer({op:'close',token:sitePlayback.token});
  sitePlayback=null;
  $('mixDecoded').hidden=true;
  $('mixDecoded').textContent='';
  delete media.dataset.web;
  $('sitePlayer').hidden=true;
}
function sitePlayerStatus(data){
  if(data.token!==sitePlayback?.token)return;
  if(data.actualHeight){mixView.qualityActual(data);return;}
  if(sitePlayback.quality&&data.canSwitch)sitePlayback.original=!data.embedded;
  if(data.closed)return backFromUtility();
  if(data.ended){
    if(!mixView.advance()&&!mediaQueue?.ended())$('webStatus').textContent='播放结束';
    return;
  }
  const tip=$('webViewport').firstElementChild;
  if(data.error){tip.dataset.state='error';tip.firstElementChild.textContent=data.message;}
  $('webHost').textContent=data.host||'';
  $('webStatus').textContent=data.message;
  $('webSwitch').hidden=!data.canSwitch;
  $('webSwitch').textContent=data.embedded?'切换原站模式':'切换嵌入模式';
}
async function openSitePlayer({id,itemId,uri,title,original=false,quality}){
  if(!mediaQueue?.owns(id))mediaQueue?.detach();
  const token=crypto.randomUUID();
  stopSitePlayer();
  ++playVersion;playback=null;clearVideo();api.stop();message();
  sitePlayback={id,itemId,token,uri,title,original,...(quality&&{quality})};
  media.dataset.web='';
  $('sitePlayer').hidden=false;
  $('playerName').textContent=title||'站点播放器';
  $('webHost').textContent=new URL(uri).hostname;
  $('webSwitch').hidden=true;
  $('webStatus').textContent='正在加载…';
  const tip=$('webViewport').firstElementChild;
  tip.dataset.state='loading';tip.firstElementChild.textContent='正在连接站点播放器…';
  select('media');
  try{await api.webPlayer({...sitePlayback,op:'open',rect:siteRect()});}
  catch(error){sitePlayerStatus({token,error:true,message:errorText(error)});}
}
$('webSwitch').onclick=()=>openSitePlayer({...sitePlayback,original:!sitePlayback.original});
$('webRetry').onclick=()=>openSitePlayer(sitePlayback);
function openPlayer(uri = '', magnets = [], queued = false) {
  if(!queued)mediaQueue?.detach();
  stopSitePlayer();
  select('media');
  if (!uri) return $('uri').focus();
  setMediaSources(uri, magnets);
  $('uri').value = uri;
  playback = { uri,online:mediaSources.find(m=>m.uri===uri)?.online };
  pausedByUser = false;
  playFrom(0);
}
function currentPosition() {
  if (movie.ended) return 0;
  return stream ? stream.start + (movie.currentTime || 0) : position;
}
function toggleLabel(playing) {
  $('toggle').replaceChildren(icon(playing ? 'pause' : 'play'));
  $('toggle').title = playing ? '暂停' : '播放';
}
function clearVideo() {
  stream = null;
  seeking = false;
  movie.removeAttribute('src');
  movie.load();
  $('seek').disabled = true;
  $('seek').value = position;
  $('clock').textContent = stamp(position);
  $('length').textContent = '--:--';
  toggleLabel(false);
  $('toggle').disabled = true;
}
function playbackError(reason) {
  if (!playback || media.hidden || notice.dataset.state === 'error') return;
  ++playVersion;
  if (mixView.webFallback(playback)) return;
  if (stream && movie.currentTime) position = stream.start + movie.currentTime;
  clearVideo();
  api.stop({failed:true});
  $('mediaStatus').textContent = position > 0 ? '将从 ' + stamp(position) + ' 继续播放' : '';
  message(errorText(reason), 'error');
}
async function playFrom(start) {
  if (!playback) return;
  const version = ++playVersion;
  position = Math.max(0, start || 0);
  lastStatus = {};
  clearVideo();
  message(playback.local ? '正在读取视频…' : /^thunder:/i.test(playback.uri)?'正在解析迅雷链接…':
    playback.online||/^https?:/i.test(playback.uri)?'正在连接在线播放源…':'正在查找可用节点…', 'loading');
  $('mediaStatus').textContent = '';
  $('playerName').textContent = mediaSources[mediaSource.selectedIndex]?.name || '播放器';
  try {
    const quality = $('quality').value;
    const result = await api.play({ ...playback, quality, start: position, playlist:mediaQueue?.grant() });
    if (version !== playVersion || media.hidden) return;
    // A change during discovery should not tear down a working connection.
    if (quality !== $('quality').value) return playFrom(position);
    stream = result;
    lastStatus.direct = stream.direct;
    position = stream.start;
    $('toggle').disabled = false;
    $('playerName').textContent = stream.name;
    $('seek').disabled = !stream.duration;
    $('seek').max = stream.duration || 0;
    $('seek').value = position;
    $('length').textContent = stream.duration ? stamp(stream.duration) : '--:--';
    $('clock').textContent = stamp(position);
    movie.src = stream.url;
    message('正在缓冲…', 'loading');
    movie.focus({ preventScroll: true });
    if (!pausedByUser) await movie.play();
  } catch (err) {
    if (version === playVersion && !(pausedByUser && err.name === 'AbortError')) playbackError(err);
  }
}

function renderMediaStatus() {
  const s = lastStatus;
  const parts = [pausedByUser ? '已暂停' : s.message];
  if (stream && movie.videoHeight) parts.push(movie.videoHeight + 'p');
  if (playback?.local) parts.push('本地视频');
  else if (s.direct) parts.push('原站直连', '已接收 ' + ((s.bufferedBytes || 0) / 1048576).toFixed(1) + ' MB');
  else if (s.peers != null) {
    parts.push(s.peers + ' 个节点', (s.speed / 1048576).toFixed(2) + ' MB/s', '已缓存 ' + Math.round((s.cachedBytes || 0) / 1048576) + ' MB');
  }
  for (let i = 0; stream && i < movie.buffered.length; i++) {
    if (movie.buffered.start(i) <= movie.currentTime && movie.buffered.end(i) > movie.currentTime) {
      parts.push('可播放 ' + Math.floor(movie.buffered.end(i) - movie.currentTime) + ' 秒');
      break;
    }
  }
  const text = parts.filter(Boolean).join('　');
  if ($('mediaStatus').textContent !== text) $('mediaStatus').textContent = text;
}
function playbackStatus(s) {
  if (media.hidden || !playback || notice.dataset.state === 'error' || notice.dataset.state === 'ended') return;
  if (s.url && s.url !== stream?.url) return;
  if (s.error) return playbackError(s.error);
  lastStatus = s;
  useMagnet.hidden = !s.direct || !/^magnet:/i.test(playback.uri) || playback.online || playback.p2pOnly;
  if (!stream && s.message) noticeText.textContent = s.message + '…';
  renderMediaStatus();
}
function pauseResume() {
  if (!stream) return;
  pausedByUser = !pausedByUser;
  if (movie.ended) {
    pausedByUser = false;
    return playFrom(0);
  }
  if (pausedByUser) {
    movie.pause();
    api.pause(true);
    message();
    toggleLabel(false);
  } else {
    const version = playVersion;
    api.pause(false);
    if (movie.readyState < 3) message('正在缓冲…', 'loading');
    movie.play().catch(err => { if (version === playVersion && !pausedByUser) playbackError(err); });
  }
  renderMediaStatus();
}
movie.onloadeddata = () => {
  if (!stream || movie.currentSrc !== stream.url) return;
  if (pausedByUser) { api.pause(true); message(); }
  renderMediaStatus();
};
movie.onplaying = () => {
  if (!stream || pausedByUser || movie.currentSrc !== stream.url) return;
  api.pause(false);
  message();
  toggleLabel(true);
};
movie.onwaiting = () => {
  if (stream && !pausedByUser && notice.dataset.state !== 'loading') message('正在缓冲…', 'loading');
};
movie.onended = () => {
  if (!stream || !movie.ended) return;
  if (stream.duration && stream.start + movie.currentTime + 3 < stream.duration) return playbackError('视频传输中断');
  if(mixView.advance()||mediaQueue?.ended())return;
  position = 0;
  message('播放结束', 'ended');
  toggleLabel(false);
};
movie.onerror = () => {
  if (stream && movie.error && movie.currentSrc === stream.url) playbackError('无法播放此视频，请重试或切换片源');
};
movie.onclick = pauseResume;
movie.ondblclick = () => $('fullscreen').click();
movie.ontimeupdate = () => {
  if (!stream || seeking || movie.ended || movie.currentSrc !== stream.url) return;
  position = currentPosition();
  $('clock').textContent = stamp(position);
  $('seek').value = position;
  renderMediaStatus();
};
$('seek').oninput = () => { seeking = true; $('clock').textContent = stamp(Number($('seek').value)); };
$('seek').onchange = () => playFrom(Number($('seek').value));
$('volume').oninput = () => { movie.volume = Number($('volume').value); };
$('volume').oninput();
$('quality').onchange = () => {
  if (!playback) return;
  if (!stream && notice.dataset.state === 'loading') return;
  playFrom(currentPosition());
};
$('toggle').onclick = pauseResume;
$('fullscreen').onclick = () => document.fullscreenElement ? document.exitFullscreen() : $('screen').requestFullscreen();
// Only a user switching channels should release the active shelf. Starting
// a clip on that shelf also selects 'media' and must keep its job alive.
function leaveShelf(){
  if(view!=='media'||!$('media').hasAttribute('data-mix'))return;
  mixView.close();stopMainPlayer();moduleNavigation();
}
$('openPlayer').onclick=()=>{
  if(view==='media')leaveShelf();
  else openPlayer();
};
$('closePlayer').onclick = backFromUtility;
function stopMainPlayer() {
  mediaQueue?.clear();
  if(document.fullscreenElement===$('screen'))document.exitFullscreen().catch(()=>{});
  stopSitePlayer();
  ++playVersion;
  playback = null;
  pausedByUser = false;
  position = 0;
  clearVideo();
  setMediaSources('', []);
  api.stop();
  $('uri').value = '';
  $('playerName').textContent = '播放器';
  $('mediaStatus').textContent = '';
  message('选择本地视频，或粘贴磁力、迅雷、视频直链');
};
$('openFile').onclick = async () => {
  const file = await api.selectFile();
  if(file)playLocalSelection();
};
function playLocalSelection(){
  if (media.hidden) return;
  mediaQueue?.detach();
  playback = { local: true };
  $('uri').value = '';
  setMediaSources('', []);
  pausedByUser = false;
  playFrom(0);
};
$('magnetForm').onsubmit = e => {
  e.preventDefault();
  const uri=$('uri').value.trim();
  const inList=mediaSources.some(s=>s.uri===uri);
  openPlayer(uri,inList?mediaSources:[],inList&&!!mediaQueue?.grant());
};
media.onkeydown = e => {
  if (e.target.matches('input,button,select') || !stream || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === ' ') { e.preventDefault(); if (!e.repeat) pauseResume(); }
  if (['ArrowRight', 'ArrowLeft'].includes(e.key)) {
    e.preventDefault();
    playFrom(Math.max(0, currentPosition() + (e.key === 'ArrowRight' ? 10 : -10)));
  }
};
clearVideo();
message('选择本地视频，或粘贴磁力、迅雷、视频直链');
