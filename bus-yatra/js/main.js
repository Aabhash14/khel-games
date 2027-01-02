// Bus Yatra: menus, input, saving.
(function () {
  const BY = window.BY, G = BY.G, A = BY.A;
  const $ = (id) => document.getElementById(id);
  const screens = ['loading', 'menu', 'hud', 'pause', 'over', 'how', 'nogl'];
  const KEY = 'bus-yatra-v1';
  let hub = null; try { hub = localStorage.getItem('khel.lang'); } catch (e) { /* storage blocked */ }
  let D = { sel: 0, best: [null, null, null], lang: hub === 'ne' ? 'ne' : 'en', snd: true, seenHow: false };
  try { D = Object.assign(D, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* ignore */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { /* ignore */ } };
  // a damaged save must never stop the game from starting
  if (!Array.isArray(D.best)) D.best = [null, null, null];
  if (![0, 1, 2].includes(D.sel)) D.sel = 0;
  BY.lang = D.lang;

  function show(id, keep) {
    screens.forEach((s) => { if (s !== keep) $(s).classList.toggle('show', s === id); });
    document.body.classList.toggle('driving', id === 'hud');
  }
  function tap(el, fn) { el.addEventListener('click', (e) => { e.preventDefault(); A.init(); fn(e); }); }

  let toastT = 0;
  BY.toast = function (a, b) {
    const t = $('toast'); t.querySelector('b').textContent = a; t.querySelector('span').textContent = b || '';
    t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800);
  };

  const unlocked = (i) => i === 0 || (D.best[i - 1] && D.best[i - 1].stars >= 1);
  function refreshMenu() {
    BY.applyLang();
    $('lang').textContent = BY.lang === 'en' ? 'ने' : 'EN';
    $('snd').classList.toggle('off', !D.snd);
    const N = window.NEPAL;
    $('routes').innerHTML = BY.ROUTES.map((r, i) => {
      const lk = !unlocked(i), b = D.best[i];
      const stops = N.ROUTES[r.key][2].length;
      const stars = [0, 1, 2].map((k) => `<i class="${b && b.stars > k ? 'on' : ''}"></i>`).join('');
      return `<button class="route ${D.sel === i ? 'sel' : ''} ${lk ? 'lock' : ''}" data-i="${i}" role="radio" aria-checked="${D.sel === i}" type="button">
        <span class="num">${i + 1}</span>
        <span class="rt"><b>${BY.t('r' + i)}</b><small>${BY.t('r' + i + 's')}</small>
        <em>${BY.t(r.tod)} · ${stops} ${BY.t('stopsN')}${b ? ' · ' + BY.t('best') + ' ' + b.score : ''}</em>
        ${lk ? `<em class="lk">🔒 ${BY.t('locked')}</em>` : ''}</span>
        <span class="st">${stars}</span></button>`;
    }).join('');
    $('routes').querySelectorAll('.route').forEach((el) => tap(el, () => {
      const i = +el.dataset.i; if (!unlocked(i)) return;
      D.sel = i; save(); refreshMenu(); G.preview(i);
      $('routes').children[i].focus({ preventScroll: true }); // the list was rebuilt: keep the keyboard where it was
    }));
  }

  function startTrip(i, force) {
    if (!force && !unlocked(i)) i = 0;
    D.sel = i; save();
    show('hud');
    G.start(i);
  }
  tap($('play'), () => startTrip(D.sel));
  tap($('lang'), () => { BY.lang = D.lang = BY.lang === 'en' ? 'ne' : 'en'; save(); refreshMenu(); });
  tap($('snd'), () => { D.snd = !D.snd; A.setOn(D.snd); save(); refreshMenu(); });
  tap($('howBtn'), () => show('how', 'menu'));
  document.querySelectorAll('#how .close').forEach((b) => tap(b, () => { $('how').classList.remove('show'); }));
  tap($('pauseBtn'), () => pause(true));
  tap($('resume'), () => pause(false));
  tap($('restart'), () => { $('pause').classList.remove('show'); startTrip(D.sel); });
  tap($('quit'), () => goMenu());
  tap($('again'), () => startTrip(D.sel));
  tap($('nextBtn'), () => startTrip(Math.min(2, D.sel + 1)));
  tap($('homeBtn'), () => goMenu());
  function goMenu() { G.stop(); show('menu'); refreshMenu(); G.preview(D.sel); }
  function pause(p) {
    if (p && G.state() !== 'drive') return;
    G.pause(p); $('pause').classList.toggle('show', p);
    if (p) { clear(); A.engine(0, 0, false); } // no frames run in a hidden tab, so the engine has to be silenced here
  }

  G.on.over = function (r) {
    clear(); A.horn(false);
    const prev = D.best[r.route];
    const nb = !r.wrecked && (!prev || r.score > prev.score);
    if (nb) D.best[r.route] = { score: r.score, stars: Math.max(r.stars, prev ? prev.stars : 0) };
    else if (prev && r.stars > prev.stars) prev.stars = r.stars;
    save();
    $('rRoute').textContent = BY.t('r' + r.route);
    const title = document.querySelector('#over h2'); title.dataset.t = r.wrecked ? 'wrecked' : 'resTitle'; title.textContent = BY.t(title.dataset.t);
    $('rStars').querySelectorAll('i').forEach((el, k) => el.classList.toggle('on', k < r.stars));
    const row = (k, v) => `<dt>${BY.t(k)}</dt><dd>${v}</dd>`;
    $('tally').innerHTML = row('earnings', 'Rs ' + r.earnings.toLocaleString('en-IN')) + row('ontime', r.onTime + ' / ' + r.stops) + row('comfortAvg', r.comfort + '%') +
      row('dmg', r.damage + '%') + row('hornB', r.horn) + row('fines', 'Rs ' + r.fines) + row('score', '<b>' + r.score + '</b>');
    $('newBest').hidden = !nb;
    $('nextBtn').hidden = r.route >= 2 || !unlocked(r.route + 1);
    $('over').classList.add('show');
  };

  // ---------- keyboard ----------
  const keys = {};
  function applyKeys() {
    const I = G.input;
    I.thr = keys.KeyW || keys.ArrowUp || touch.gas ? 1 : 0;
    I.brk = keys.KeyS || keys.ArrowDown || touch.brake ? 1 : 0;
    I.steer = ((keys.KeyD || keys.ArrowRight || touch.right) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft || touch.left) ? 1 : 0);
    I.hand = keys.Space ? 1 : 0;
  }
  function clear() { for (const k in keys) keys[k] = false; for (const k in touch) touch[k] = false; applyKeys(); G.horn(false); }
  window.addEventListener('keydown', (e) => {
    if (e.repeat && !/Arrow|Key[WASD]/.test(e.code)) return;
    if (G.state() === 'drive') {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      keys[e.code] = true; applyKeys();
      if (e.code === 'KeyH') G.horn(true);
      if (e.code === 'KeyE' || e.code === 'Enter') G.door();
      if (e.code === 'KeyC') G.cycleCam();
      if (e.code === 'KeyP' || e.code === 'Escape') pause(true);
      A.init();
    } else if (G.state() === 'pause' && (e.code === 'KeyP' || e.code === 'Escape')) pause(false);
    else if ($('menu').classList.contains('show') && e.code === 'Enter' && !$('how').classList.contains('show') && !e.target.closest('button, a')) startTrip(D.sel); // on a button Enter presses that button
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; applyKeys(); if (e.code === 'KeyH') G.horn(false); });
  window.addEventListener('blur', () => { clear(); pause(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

  // ---------- touch ----------
  const touch = {};
  const hold = (id, k, on, off) => {
    const el = $(id);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); A.init(); el.setPointerCapture && el.setPointerCapture(e.pointerId); touch[k] = true; el.classList.add('on'); applyKeys(); on && on(); });
    const up = () => { touch[k] = false; el.classList.remove('on'); applyKeys(); off && off(); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  };
  hold('tLeft', 'left'); hold('tRight', 'right'); hold('tGas', 'gas'); hold('tBrake', 'brake');
  hold('tHorn', 'horn', () => G.horn(true), () => G.horn(false));
  $('tDoor').addEventListener('pointerdown', (e) => { e.preventDefault(); G.door(); });
  $('tCam').addEventListener('pointerdown', (e) => { e.preventDefault(); G.cycleCam(); });

  // ---------- boot ----------
  async function boot() {
    const ok = await G.init($('gl'));
    if (!ok) { $('loading').classList.add('out'); show('nogl'); BY.applyLang(); return; }
    A.setOn(D.snd);
    refreshMenu();
    G.preview(unlocked(D.sel) ? D.sel : 0);
    await G.run();
    $('loading').classList.add('out');
    show('menu');
    const sp = new URLSearchParams(location.search), q = sp.get('route');
    if (!D.seenHow && q === null) { D.seenHow = true; save(); setTimeout(() => { if ($('menu').classList.contains('show')) $('how').classList.add('show'); }, 400); }
    if (q !== null) {
      D.seenHow = true; save();
      startTrip(Math.max(0, Math.min(2, q | 0)), true);
      if (sp.get('auto')) G.auto = true;
      if (+sp.get('cam')) for (let k = 0; k < +sp.get('cam'); k++) G.cycleCam();
      const ff = +sp.get('ff'); if (ff > 0) G.step(1 / 50, Math.round(ff * 50), true);
    }
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
    try {
      const played = JSON.parse(localStorage.getItem('khel.played') || '[]');
      if (Array.isArray(played) && !played.includes('bus-yatra')) { played.push('bus-yatra'); localStorage.setItem('khel.played', JSON.stringify(played)); }
    } catch (e) { /* ignore */ }
  }
  BY.applyLang();
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => setTimeout(boot, 30));
})();
