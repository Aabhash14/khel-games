// Himal Uddhar: menu, controls, instruments, results.
(function () {
  const HU = window.HU, R = HU.R, W = HU.W, G = HU.G, A = HU.A, D = HU.D, $ = (i) => document.getElementById(i), t = HU.t, num = HU.num;
  const SC = ['menu', 'hud', 'pause', 'over', 'how', 'nogl']; const show = (...a) => { SC.forEach((s) => $(s).classList.toggle('show', a.includes(s))); document.body.classList.toggle('flying', a.includes('hud') && a.length === 1); };
  const tap = (id, f) => $(id).addEventListener('click', () => { A.init(); A.click(); f(); }); const open = (i) => i === 0 || G.MISSIONS[i].id === 'free' || (D.stars[G.MISSIONS[i - 1].id] || 0) > 0; const touch = matchMedia('(pointer: coarse)').matches; document.body.classList.toggle('touch', touch);
  const star = (n) => '<span class="stars" aria-label="' + n + '/3">' + [0, 1, 2].map((i) => `<svg viewBox="0 0 24 24" class="${i < n ? 'on' : ''}"><path d="M12 2.5l2.9 6.2 6.8.8-5 4.6 1.3 6.7-6-3.3-6 3.3 1.3-6.7-5-4.6 6.8-.8z"/></svg>`).join('') + '</span>';

  // a damaged save or a mistyped link must never stop the game from starting
  const inRange = (v, n) => (Number.isInteger(v) && v >= 0 && v < n ? v : 0), plain = (v) => (v && typeof v === 'object' ? v : {});
  D.stars = plain(D.stars); D.best = plain(D.best); D.sel = inRange(D.sel, G.MISSIONS.length); D.q = inRange(D.q, 5);

  let loading = false;
  function calls() {
    const b = $('calls');
    b.innerHTML = '';
    G.MISSIONS.forEach((m, i) => {
      const e = document.createElement('button'), o = open(i);
      e.type = 'button';
      e.className = 'call';
      e.setAttribute('role', 'radio');
      e.setAttribute('aria-checked', String(D.sel === i));
      e.disabled = !o;
      e.innerHTML = `<b>${HU.tt(m.name)}</b><span>${HU.tt(m.place)}</span>${m.limit && o ? star(D.stars[m.id] || 0) : ''}`;
      e.addEventListener('click', () => { if (loading || D.sel === i) return; A.init(); A.click(); pick(i); });
      b.appendChild(e);
    });
    const m = G.MISSIONS[D.sel];
    $('brief').textContent = HU.tt(m.sub);
    $('bestl').textContent = D.best[m.id] ? t('best') + ' ' + num(D.best[m.id]) : '';
  }
  function pick(i) {
    D.sel = i;
    HU.save();
    calls();
    $('calls').children[i].focus({ preventScroll: true }); // the list was rebuilt: keep the keyboard where it was
    loading = true;
    G.fade = true;
    setTimeout(() => { G.load(i); G.fade = false; loading = false; }, 420);
  }
  function lang() {
    HU.applyLang();
    $('lang').textContent = D.lang === 'ne' ? 'EN' : 'ने';
    $('snd').classList.toggle('off', D.muted);
    $('gfx').innerHTML = [0, 1, 2, 3, 4].map((q) => `<option value="${q}"${q === D.q ? ' selected' : ''}>${t('q' + q)}</option>`).join('');
    calls();
  }
  const setQ = () => D.q ? R.setQuality(D.q, false) : R.setQuality(touch ? 1 : 3, true);
  function begin() {
    if (loading) return;
    if (G.used) G.load(D.sel);
    G.used = true;
    show('hud');
    $('radio').classList.remove('on');
    $('over').classList.remove('show');
    G.start();
    last = performance.now();
    if (!D.seen) { D.seen = 1; HU.save(); }
  }
  function home() {
    G.state = 'menu';
    G.used = false;
    G.load(D.sel);
    calls();
    show('menu');
    A.hush(false);
  }
  function pause(p) {
    if (p && G.state === 'fly') {
      G.state = 'pause';
      show('hud', 'pause');
      A.hush(true);
    } else if (!p && G.state === 'pause') {
      G.state = 'fly';
      show('hud');
      A.hush(false);
    }
  }

  // ---------- controls ----------
  const K = {}; const MAP = { KeyW: 'f+', KeyS: 'f-', KeyA: 'y+', KeyD: 'y-', KeyQ: 's-', KeyE: 'w', ArrowLeft: 's-', ArrowRight: 's+', ArrowUp: 'u+', ArrowDown: 'u-', Space: 'u+', ShiftLeft: 'u-', ShiftRight: 'u-' };
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'SELECT') return;
    if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) pause(G.state === 'fly'); return; }
    if (G.state !== 'fly') return;
    const act = MAP[e.code];
    if (act) {
      e.preventDefault();
      if (act !== 'w') K[act] = 1;
      else if (!e.repeat) G.winch();
    }
    if (e.code === 'KeyC' && !e.repeat) G.cycleCam();
  });
  addEventListener('keyup', (e) => { if (MAP[e.code]) K[MAP[e.code]] = 0; });
  const drop = () => { for (const k in K) K[k] = 0; };
  addEventListener('blur', () => { drop(); pause(true); });
  // no frames run in a hidden tab, so the rotor has to be silenced here (the results screen still has it turning)
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); A.hush(document.hidden || G.state === 'pause'); });
  const st = { L: { x: 0, y: 0 }, R: { x: 0, y: 0 } };
  for (const k of ['L', 'R']) { const e = $('st' + k), i = e.firstElementChild; let id = null; const mv = (ev) => { const b = e.getBoundingClientRect(), r = b.width / 2; let x = (ev.clientX - b.left - r) / r, y = (ev.clientY - b.top - r) / r; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } const dz = (v) => Math.abs(v) < .14 ? 0 : (v - Math.sign(v) * .14) / .86; st[k].x = dz(x); st[k].y = dz(y); i.style.transform = `translate(${x * r * .62}px,${y * r * .62}px)`; }; const up = (ev) => { if (ev.pointerId !== id) return; id = null; st[k].x = st[k].y = 0; i.style.transform = ''; }; e.addEventListener('pointerdown', (ev) => { A.init(); id = ev.pointerId; e.setPointerCapture(id); mv(ev); }); e.addEventListener('pointermove', (ev) => { if (ev.pointerId === id) mv(ev); }); e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up); }
  { let id = null, x, y; const c = $('gl'); c.addEventListener('pointerdown', (e) => { if (G.state !== 'fly') return; id = e.pointerId; x = e.clientX; y = e.clientY; c.setPointerCapture(id); }); c.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; G.look.x -= (e.clientX - x) * .005; G.look.y = Math.max(-1.1, Math.min(1.2, G.look.y + (e.clientY - y) * .004)); G.look.t = 0; x = e.clientX; y = e.clientY; }); const u = () => { id = null; }; c.addEventListener('pointerup', u); c.addEventListener('pointercancel', u); c.addEventListener('contextmenu', (e) => e.preventDefault()); }
  let pb = [];
  function read() {
    const I = G.input, k = (a) => (K[a + '+'] || 0) - (K[a + '-'] || 0);
    let f = k('f') - st.R.y, s = k('s') + st.R.x, y = k('y') - st.L.x, u = k('u') - st.L.y;
    const g = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean);
    if (g) {
      const d = (v) => Math.abs(v || 0) < .15 ? 0 : v;
      f -= d(g.axes[3]);
      s += d(g.axes[2]);
      y -= d(g.axes[0]);
      u -= d(g.axes[1]);
      const b = g.buttons.map((q) => q.pressed);
      if (b[0] && !pb[0]) G.winch();
      if (b[3] && !pb[3]) G.cycleCam();
      if (b[9] && !pb[9]) pause(G.state === 'fly');
      pb = b;
    }
    const c = (v) => Math.max(-1, Math.min(1, v));
    I.f = c(f);
    I.s = c(s);
    I.y = c(y);
    I.u = c(u);
  }

  // ---------- instruments ----------
  let map, mctx, rel, rt; const MS = 168, v = new THREE.Vector3();
  G.on.say = (s) => { const r = $('radio'); r.textContent = s; r.classList.add('on'); clearTimeout(rt); rt = setTimeout(() => r.classList.remove('on'), 9000); }; G.on.toast = (s) => G.on.say(s);
  function drawMap(S, T) {
    const c = mctx, z = 7200, px = map.width, k = px / (z * 2), RW = R.W * R.C, RH = R.H * R.C;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#101b24';
    c.fillRect(0, 0, px, px);
    c.imageSmoothingQuality = 'high';
    c.drawImage(rel, (-RW / 2 - S.p.x) * k + px / 2, (-RH / 2 - S.p.z) * k + px / 2, RW * k, RH * k);
    const P = (o) => [(o.x - S.p.x) * k + px / 2, (o.z - S.p.z) * k + px / 2];
    c.fillStyle = '#fff';
    for (const n in W.pads) {
      const [x, y] = P(W.pads[n]);
      c.beginPath();
      c.arc(x, y, 3.4, 0, 7);
      c.fill();
    }
    if (T) {
      let [x, y] = P(T);
      const dx = x - px / 2, dy = y - px / 2, l = Math.hypot(dx, dy), m = px / 2 - 16;
      c.strokeStyle = '#ff5a1f';
      c.lineWidth = 3;
      c.setLineDash([7, 6]);
      c.beginPath();
      c.moveTo(px / 2, px / 2);
      if (l > m) { x = px / 2 + dx / l * m; y = px / 2 + dy / l * m; }
      c.lineTo(x, y);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = '#ff5a1f';
      c.beginPath();
      c.arc(x, y, 8, 0, 7);
      c.fill();
    }
    c.translate(px / 2, px / 2);
    c.rotate(-S.yaw);
    c.fillStyle = '#fff';
    c.strokeStyle = '#0b1218';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, -15);
    c.lineTo(10, 11);
    c.lineTo(0, 5);
    c.lineTo(-10, 11);
    c.closePath();
    c.stroke();
    c.fill();
  }
  const set = (id, s) => { const e = $(id); if (e._v !== s) { e._v = s; e.textContent = s; } };
  let mf = 0, wt = 0;
  function hud(dt) {
    const S = G.S(), T = G.target();
    if (!S) return;
    const spd = Math.round(Math.hypot(S.v.x, S.v.z) * 3.6);
    set('alt', num(Math.round(S.p.y - 1.65).toLocaleString('en-US')));
    set('spd', num(spd));
    set('agl', num(Math.max(0, Math.round(S.agl || 0))));
    const vs = Math.round(S.v.y);
    set('vs', (vs > 0 ? '+' : '') + num(vs));
    $('vbar').style.transform = `scaleY(${Math.max(-1, Math.min(1, S.v.y / 22))})`;
    const m = G.MISSIONS[G.mi];
    $('vit').hidden = !m.limit;
    if (m.limit) {
      const h = S.left / m.limit;
      $('vfill').style.transform = `scaleX(${h})`;
      $('vit').classList.toggle('low', h < .3);
      const l = Math.ceil(S.left);
      set('clock', num((l / 60 | 0) + ':' + String(l % 60).padStart(2, '0')));
    }
    $('hfill').style.transform = `scaleX(${1 - S.dmg / 100})`;
    if (++mf % 4 === 0) drawMap(S, T);
    // marker pinned to the target, clamped to the screen edge
    const k = $('mark');
    if (T && !S.end) {
      v.set(T.x, T.y + (T.s.do === 'winch' ? 3.2 : 7), T.z);
      const d = v.distanceTo(S.p);
      v.project(R.camera);
      const beh = v.z > 1;
      let x = v.x, y = v.y;
      if (beh) { x = -x; y = -1; }
      const e = Math.max(Math.abs(x) / .9, y < 0 ? -y / .56 : y / .74);
      if (e > 1) { x /= e; y /= e; }
      k.style.transform = `translate(${(x * .5 + .5) * innerWidth}px,${(-y * .5 + .5) * innerHeight}px)`;
      k.classList.toggle('edge', beh || e > 1);
      k.hidden = d < 26 && T.s.do !== 'winch';
      set('mdist', d > 950 ? num((d / 1000).toFixed(1)) + ' km' : num(Math.round(d / 5) * 5) + ' m');
      set('mname', HU.tt(PN[T.s.at]));
    } else k.hidden = true;
    let h = S.hint;
    $('hint').classList.toggle('on', !!h && !S.end);
    if (h) set('hintt', t(h === 'lower' && touch ? 'lowerT' : h));
    $('prog').style.transform = `scaleX(${Math.min(1, S.prog)})`;
    $('bw').classList.toggle('hot', h === 'lower');
    const fast = -S.v.y > 9 && S.agl < 45, ter = !S.ground && ahead(S);
    const w = ter ? 'terrain' : fast ? 'sink' : '';
    $('warn').classList.toggle('on', !!w && G.state === 'fly');
    if (w) { set('warn', t(w)); wt -= dt; if (wt < 0 && G.state === 'fly') { wt = .55; A.warn(); } }
  }
  function ahead(S) {
    const s = S.v.length();
    if (s < 22) return false;
    for (let q = .6; q < 2.9; q += .55) if (R.heightAt(S.p.x + S.v.x * q, S.p.z + S.v.z * q) > S.p.y + S.v.y * q - 2) return true;
    return false;
  }
  const PN = { teng: ['Tengboche', 'तेङबोचे'], khunde: ['Khunde hospital', 'खुन्दे अस्पताल'], fall: ['Climber', 'आरोही'], gorak: ['Gorak Shep', 'गोरक्षेप'], ebc: ['Base Camp', 'बेस क्याम्प'], mach: ['Machhermo aid post', 'माछेर्मो स्वास्थ्य चौकी'], phe: ['Pheriche aid post', 'फेरिचे स्वास्थ्य चौकी'], ama: ['Climber', 'आरोही'], gokyo: ['Gokyo', 'गोक्यो'], camp2w: ['Climber, Camp Two', 'आरोही, क्याम्प दुई'] };

  G.on.end = (r) => {
    const m = G.MISSIONS[G.mi];
    const ok = r.r === 'done';
    $('rt').textContent = t(r.r);
    $('rs').textContent = t(r.r + 'S');
    $('rst').innerHTML = ok ? star(r.stars) : '';
    const l = Math.round(r.t);
    $('rl').innerHTML = m.limit ? [['time', (l / 60 | 0) + ':' + String(l % 60).padStart(2, '0')], ['health', r.h + '%'], ['damage', r.a + '%'], ['score', r.score]].map(([a, b]) => `<dt>${t(a)}</dt><dd>${num(b)}</dd>`).join('') : '';
    if (ok) { D.stars[m.id] = Math.max(D.stars[m.id] || 0, r.stars); D.best[m.id] = Math.max(D.best[m.id] || 0, r.score); HU.save(); }
    $('nx').hidden = !ok || G.mi >= G.MISSIONS.length - 1;
    show('hud', 'over');
    (ok && !$('nx').hidden ? $('nx') : $('ag')).focus();
  };

  tap('go', begin); tap('howb', () => show('menu', 'how')); tap('hok', () => show(G.state === 'menu' ? 'menu' : 'hud')); tap('lang', () => { D.lang = D.lang === 'ne' ? 'en' : 'ne'; HU.save(); lang(); }); tap('snd', () => { D.muted = !D.muted; HU.save(); A.mute(); lang(); }); $('gfx').addEventListener('change', (e) => { D.q = +e.target.value; HU.save(); setQ(); });
  tap('pb', () => pause(true)); tap('res', () => pause(false)); tap('rst2', () => { A.hush(false); G.state = 'fly'; G.used = true; begin(); }); tap('quit', home); tap('ag', begin); tap('nx', () => { D.sel = G.mi + 1; HU.save(); begin(); }); tap('hm', home); $('bw').addEventListener('pointerdown', () => { A.init(); G.winch(); }); $('bc').addEventListener('pointerdown', () => G.cycleCam());

  // ---------- boot ----------
  let last = performance.now();
  function loop(n) {
    requestAnimationFrame(loop);
    const dt = Math.min(.1, Math.max(.001, (n - last) / 1000));
    last = n;
    read();
    if (G.manual) return;
    G.step(dt);
    if (G.state !== 'menu') hud(dt);
    if (G.state !== 'pause' || mf % 2) R.render(R.scene, R.camera, W.fx);
    if (G.state === 'pause') mf++;
  }
  (async () => {
    HU.applyLang(); const bar = (f) => { $('lbar').style.transform = `scaleX(${f})`; }; const wait = () => new Promise((r) => setTimeout(r, 20));
    let why = 'noGL';
    const fail = (e) => { console.error(e); const p = document.querySelector('#nogl p'); p.dataset.t = why; p.textContent = t(why); show('nogl'); $('load').remove(); };
    try {
      await Promise.race([Promise.all([document.fonts.load('800 40px Mukta', 'H'), document.fonts.load('800 40px Mukta', 'उ')]), new Promise((r) => setTimeout(r, 1500))]).catch(() => 0);
      if (!R.init($('gl'))) return fail('no webgl2');
      why = 'noload';
      await R.load('data/khumbu.png', bar);
      why = 'noGL';
      await wait();
      R.start(); W.build(); W.makeFx(); G.build();
      bar(.93);
      await wait();
      const q = new URLSearchParams(location.search);
      if (q.has('q')) D.q = inRange(+q.get('q'), 5);
      if (q.has('call')) D.sel = inRange(+q.get('call'), G.MISSIONS.length);
      else if (!open(D.sel)) D.sel = 0;
      setQ();
      G.load(D.sel);
      map = $('map');
      map.width = map.height = MS * 2;
      mctx = map.getContext('2d');
      rel = R.relief(1536, 1792);
      addEventListener('resize', R.resize);
      lang();
      R.post.uFade.value = 1;
      show('menu');
      requestAnimationFrame((n) => { last = n; loop(n); });
      bar(1);
      $('load').classList.add('out');
      setTimeout(() => $('load').remove(), 900);
      if (q.has('call')) begin();
      window.ready = 1;
    } catch (e) { return fail(e.stack || e); }
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
    try { const p = JSON.parse(localStorage.getItem('khel.played') || '[]'); if (Array.isArray(p) && !p.includes('himal-uddhar')) { p.push('himal-uddhar'); localStorage.setItem('khel.played', JSON.stringify(p)); } } catch (e) { /* ignore */ }
  })();
})();
