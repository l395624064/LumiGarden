'use strict';

window.showIntro = (() => {
  const entrance = 2680;
  const modes = [
    ['free', 1350], ['grid', 1450], ['globe', 1950],
    ['danmaku', 1650], ['focus', 1600], ['wall', 2350]
  ];
  let stop;

  function finish() {
    stop?.();
    stop = null;
  }

  function start({step, done}) {
    finish();
    const theater = document.getElementById('theater');
    const screens = document.getElementById('screens');
    const tools = document.getElementById('floatTools');
    if (!theater || !screens || !tools) {
      const pending = setTimeout(() => { finish(); done(); }, 0);
      stop = () => clearTimeout(pending);
      return;
    }

    const entries = new Map();
    let cue, frame, timer, started;

    function decoration(parent, className) {
      const layer = document.createElement('span');
      layer.className = className;
      layer.setAttribute('aria-hidden', 'true');
      layer.inert = true;
      parent.append(layer);
      return layer;
    }

    // Keep the skip control in the same stacking context, above the aperture.
    const intro = decoration(theater, 'show-intro');
    intro.id = 'showIntro';
    decoration(intro, 'show-grid');
    const particles = decoration(intro, 'show-particles');
    for (let i = 0; i < 72; i++) {
      const star = decoration(particles, 'show-star');
      star.style.transform = 'rotate(' + (i * 137.508) + 'deg)';
      star.style.setProperty('--distance', (17 + i * 23 % 48) + 'vmin');
      star.style.setProperty('--flight', (1350 + i * 173 % 820) + 'ms');
    }
    decoration(intro, 'show-beam');
    const lens = decoration(intro, 'show-lens');
    decoration(lens, 'show-reticle');
    decoration(lens, 'show-dial');
    decoration(lens, 'show-scale');
    decoration(lens, 'show-scale mirrored');
    const title = decoration(intro, 'show-title');
    title.textContent = '光影播放';
    decoration(title, 'show-brand').textContent = 'LUMIGARDEN';

    const tour = document.createElement('div');
    tour.id = 'showTour';
    tour.dataset.mode = 'intro';
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    status.textContent = '光影模式预演 · 开场';
    const counter = decoration(tour, 'show-count');
    counter.textContent = '0 / ' + modes.length;
    const track = decoration(tour, 'show-track');
    const bars = modes.map(() => decoration(track, 'show-segment'));
    const skip = document.createElement('button');
    skip.id = 'skipShow';
    skip.type = 'button';
    skip.textContent = '跳过演示';
    skip.title = '结束演示，专注播放你选择的影片';
    skip.onclick = complete;
    tour.append(status, skip);
    theater.append(tour);

    // Only decorate the existing players. Never detach an active webview.
    function update() {
      const elapsed = started === undefined ? 0 : performance.now() - started;
      for (const screen of screens.children) {
        if (!screen.matches('.projector') || entries.has(screen)) continue;
        const delay = Math.max(0, 1800 + Math.min(530, entries.size * 95) - elapsed);
        const entry = decoration(screen, 'show-entry');
        screen.style.setProperty('--show-delay', delay + 'ms');
        entries.set(screen, entry);
      }
      if (entries.size && !tools.hidden && !tools.classList.contains('show-guide')) {
        tools.style.setProperty('--guide-delay', Math.max(0, 2260 - elapsed) + 'ms');
        tools.classList.add('show-guide');
      }
    }

    // Finish the entrance before any layout reparents the screens.
    const observer = new MutationObserver(update);
    observer.observe(screens, {childList:true});
    observer.observe(tools, {attributes:true, attributeFilter:['hidden']});
    function clearEntrance() {
      observer.disconnect();
      intro.remove();
      for (const [screen, layer] of entries) {
        screen.style.removeProperty('--show-delay');
        layer.remove();
      }
      entries.clear();
      tools.classList.remove('show-guide');
      tools.style.removeProperty('--guide-delay');
      theater.classList.remove('show-running');
    }

    // Give each layout its own painted frame and dwell time. Loading several
    // players or restoring a minimized window must never skip through the tour.
    function afterPaint(delay, callback) {
      const due = performance.now() + delay;
      frame = requestAnimationFrame(() => {
        // A slow first frame belongs to this step. Don't accumulate two
        // extra frame waits per layout or let an overloaded step vanish.
        timer = setTimeout(callback, Math.max(550, due - performance.now()));
      });
    }
    function advance(index) {
      if (stop !== cleanup) return;
      if (index === 0) intro.remove();
      if (index === 1) clearEntrance();
      const [mode, duration] = modes[index];
      cue?.classList.remove('show-cue');
      cue = tools.querySelector(mode === 'wall' ? '#wallMode' : '[data-layout="' + mode + '"]');
      cue?.classList.add('show-cue');
      tour.dataset.mode = mode;
      const tips={free:'拖动窗口',grid:'一键排齐',globe:'左右拖动',danmaku:'调节速度',focus:'点选切换主画面',wall:'点图回放'};
      status.textContent = cue.textContent + '  ·  ' + tips[mode];
      counter.textContent = (index + 1) + ' / ' + modes.length;
      bars[index - 1]?.classList.replace('current', 'passed');
      bars[index].style.setProperty('--show-time', duration + 'ms');
      bars[index].classList.add('current');
      step(mode);
      if (stop === cleanup) afterPaint(duration, index + 1 === modes.length ? complete : () => advance(index + 1));
    }
    function complete() {
      if (stop !== cleanup) return;
      finish();
      done();
    }
    function cleanup() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      clearEntrance();
      cue?.classList.remove('show-cue');
      tour.remove();
    }
    stop = cleanup;
    update();
    frame = requestAnimationFrame(() => {
      started = performance.now();
      theater.classList.add('show-running');
      afterPaint(entrance, () => advance(0));
    });
  }

  return {start, finish};
})();
