// Hawai Jahaj: screens, menu, glass-cockpit HUD, minimap, touch controls, results and sharing.
(function () {
  const HJ = window.HJ, G = HJ.G, A = HJ.audio, D = HJ.D, W = HJ.W, N = window.NEPAL;
  const $ = (id) => document.getElementById(id);
  const screens = ['menu', 'hud', 'pause', 'over', 'how', 'nogl', 'bigmap'];
  function show(...ids) {
    screens.forEach((s) => $(s).classList.toggle('show', ids.includes(s)));
    document.body.classList.toggle('flying', ids.includes('hud') && !ids.includes('pause'));
  }
  function tap(el, fn) { el.addEventListener('click', (e) => { e.stopPropagation(); A.init(); A.click(); fn(e); }); }
  const MKEY = ['m1', 'm2', 'm3', 'm4', 'm5'];
  const TODS = ['morning', 'noon', 'sunset', 'dawn', 'monsoon'], VIEW = ['KTM', 'PKR', 'LUA', 'MTN', 'BIR'];
  const unlocked = (i) => i === 'free' || i === 0 || (D.stars[G.MISSIONS[i - 1].id] || 0) >= 1;
  const apName = (r) => (D.lang === 'ne' ? r.ne : r.name);

  // a damaged save must never stop the game from starting
  (function repairSave() {
    const plain = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), known = (v, list, d) => (list.includes(v) ? v : d);
    const codes = N.AIRPORTS.map((a) => a[0]), f = plain(D.free);
    D.stars = plain(D.stars); D.best = plain(D.best);
    D.sel = known(D.sel, ['free', ...MKEY.keys()], 0); D.q = known(D.q, [0, 1, 2, 3, 4], 0);
    D.free = { from: known(f.from, codes, 'KTM'), to: known(f.to, codes, 'PKR'), plane: known(f.plane, ['atr', 'otter'], 'atr'), tod: known(f.tod, TODS, 'morning') };
    if (D.free.from === D.free.to) { D.free.from = 'KTM'; D.free.to = 'PKR'; }
  })();

  // ---------- menu ----------
  const starHTML = (n) => [0, 1, 2].map((i) => `<span class="${i < n ? 'on' : ''}">★</span>`).join('');
  function buildMissions() {
    const box = $('missions'); box.innerHTML = '';
    const items = G.MISSIONS.map((m, i) => ({ id: i, no: HJ.num(i + 1), name: HJ.t(MKEY[i]), sub: HJ.t(MKEY[i] + 's'), stars: D.stars[m.id] || 0, best: D.best[m.id] || 0, plane: m.plane }));
    items.push({ id: 'free', no: '∞', name: HJ.t('free'), sub: HJ.t('freeSub'), free: true });
    items.forEach((it) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'mcard' + (it.free ? ' free' : '') + (unlocked(it.id) ? '' : ' locked');
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(D.sel === it.id)); b.setAttribute('aria-disabled', String(!unlocked(it.id)));
      b.innerHTML = `<span class="no">${it.no}</span><b>${it.name}</b><small>${unlocked(it.id) ? it.sub : HJ.t('locked')}</small>` +
        `<span class="meta">${it.free ? '' : `<span class="st">${starHTML(it.stars)}</span><span>${it.best ? HJ.t('best') + ' ' + HJ.num(it.best) : HJ.t(it.plane)}</span>`}</span>`;
      tap(b, () => { if (!unlocked(it.id)) return; D.sel = it.id; HJ.save(); buildMissions(); menuView(); box.querySelector('[aria-checked="true"]').focus({ preventScroll: true }); }); // the cards were rebuilt: keep the keyboard where it was
      box.appendChild(b);
    });
    $('freebox').classList.toggle('on', D.sel === 'free');
  }
  function buildFree() {
    const opts = W.RWY.map((r) => `<option value="${r.code}">${r.code} · ${apName(r)}</option>`).join('');
    $('fFrom').innerHTML = opts; $('fTo').innerHTML = opts;
    $('fPlane').innerHTML = ['atr', 'otter'].map((k) => `<option value="${k}">${HJ.t(k)}</option>`).join('');
    $('fTod').innerHTML = TODS.map((k) => `<option value="${k}">${HJ.t('t_' + k)}</option>`).join(''); $('fTod').value = D.free.tod;
    $('quality').innerHTML = [0, 1, 2, 3, 4].map((q) => `<option value="${q}">${HJ.t('q' + q)}</option>`).join(''); $('quality').value = String(D.q);
    $('fFrom').value = D.free.from; $('fTo').value = D.free.to; $('fPlane').value = D.free.plane;
  }
  ['fFrom', 'fTo', 'fPlane', 'fTod'].forEach((id) => $(id).addEventListener('change', () => {
    if ($('fFrom').value === $('fTo').value) { const o = $(id === 'fTo' ? 'fFrom' : 'fTo'), was = id === 'fTo' ? D.free.to : D.free.from; o.value = was !== $('fFrom').value ? was : 'KTM'; } // same airport twice: swap them
    D.free = { from: $('fFrom').value, to: $('fTo').value, plane: $('fPlane').value, tod: $('fTod').value }; HJ.save(); menuView(); }));
  $('quality').addEventListener('change', () => { D.q = +$('quality').value; HJ.save(); G.setQuality(D.q); });
  function menuView() { if (D.sel === 'free') G.setMenu({ KTM: 'KTM', PKR: 'PKR', LUA: 'LUA', JMO: 'PKR', BIR: 'BIR' }[D.free.from] || 'KTM', D.free.tod); else G.setMenu(VIEW[D.sel], G.MISSIONS[D.sel].tod); }
  function refreshMenu() {
    $('lang').textContent = D.lang === 'ne' ? 'EN' : 'ने';
    $('snd').classList.toggle('off', D.muted);
    buildMissions(); buildFree();
  }
  tap($('lang'), () => { D.lang = D.lang === 'ne' ? 'en' : 'ne'; HJ.save(); HJ.applyLang(); refreshMenu(); });
  tap($('snd'), () => { D.muted = !D.muted; HJ.save(); A.setMuted(D.muted); refreshMenu(); });
  tap($('howBtn'), () => show('menu', 'how'));
  tap($('howOk'), () => { if (G.running) { show('hud'); G.paused = false; } else show('menu'); });

  // ---------- flying ----------
  let current = null;
  function missionObj(sel) {
    if (sel === 'free') return Object.assign({ id: 'free', par: 9999, free: true }, D.free);
    return Object.assign({ idx: sel }, G.MISSIONS[sel]);
  }
  function startFlight(sel) {
    current = sel;
    const m = missionObj(sel);
    G.cam = 0;
    waiting(true); G.start(m);
    if (qsAir) { const q = qsAir; qsAir = null; G.S.onReady = q; }
    $('mname').textContent = m.free ? `${m.from} → ${m.to}` : HJ.t(MKEY[sel]) + ' · ' + m.from + ' → ' + m.to;
    setThrKnob(0);
    show('hud');
  }
  tap($('play'), () => { if (!unlocked(D.sel)) D.sel = 0; startFlight(D.sel); });
  function pause(on) {
    if (!G.running || G.loading) return;
    G.paused = on;
    if (on) show('hud', 'pause'); else show('hud');
  }
  tap($('pauseBtn'), () => pause(true));
  tap($('resume'), () => pause(false));
  tap($('restart'), () => startFlight(current));
  tap($('toMenu'), () => { G.stop(); G.backToMenu(); menuView(); refreshMenu(); show('menu'); });
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if ($('bigmap').classList.contains('show')) { toggleMap(false); return; }
      if (G.running) pause(!G.paused);
    } else if (e.code === 'KeyM' && G.running) toggleMap();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    A.update(false, 0, 0, false); // no frames run in a hidden tab, so the engines have to be silenced here
    if (G.running && !G.paused) pause(true);
  });

  let qsAir = null;
  function waiting(on) { const l = $('loading'); if (on) { l.classList.remove('out'); l.classList.add('show', 'fly'); $('loadBar').style.transform = 'scaleX(.15)'; } else { l.classList.add('out'); setTimeout(() => { if (!G.loading) l.classList.remove('show', 'fly'); }, 500); } }
  let toastT = 0;
  function toast(msg, ms) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); toastT = performance.now() + (ms || 1800); }

  G.onEvent = (e, d) => {
    if (e === 'ready') { waiting(false); toast(HJ.t(G.S.m.plane) + ' · ' + HJ.t('t_' + G.S.m.tod), 2600); }
    else if (e === 'gear') { A.gear(); toast(HJ.t('gear') + ' ' + HJ.t(G.S.gear ? 'down' : 'up')); }
    else if (e === 'flaps') { A.flaps(); toast(HJ.t('flaps') + ' ' + HJ.num(G.S.flaps)); }
    else if (e === 'cam') toast(HJ.STR.camN[D.lang === 'ne' ? 1 : 0][G.cam]);
    else if (e === 'fixedGear') toast(HJ.t('fixedGear'));
    else if (e === 'liftoff') toast(HJ.t('liftoff'), 2500);
    else if (e === 'wp') { A.ding(); toast(HJ.t('wpok') + ': ' + (D.lang === 'ne' ? d.ne : d.name) + (G.S.wps[G.S.wpi] ? '' : ' · ' + HJ.t('toRunway')), 3000); }
    else if (e === 'touchdown') { A.touch(d.rating === 'hard'); toast(HJ.t(d.rating), 2500); }
    else if (e === 'crash') { A.crash(); }
    else if (e === 'edge') toast(HJ.t('edge'));
  };

  // ---------- results ----------
  let lastRes = null;
  const outcome = (r) => HJ.t(r.ok ? 'landed' : !r.landed ? 'crashed' : r.at === G.S.to ? 'missed' : 'wrong');
  G.onEnd = (res) => {
    lastRes = res;
    const m = res.m;
    if (res.ok) {
      A.chime();
      if (!m.free) {
        D.stars[m.id] = Math.max(D.stars[m.id] || 0, res.stars);
        D.best[m.id] = Math.max(D.best[m.id] || 0, res.score);
        HJ.save();
      }
    }
    $('oTitle').textContent = outcome(res);
    $('oStars').innerHTML = starHTML(res.stars);
    $('oSub').textContent = res.landed ? HJ.t(res.rating) + (res.at ? ' · ' + res.at.code + ' ' + apName(res.at) : '') : HJ.t({ terrain: 'terrain', gear: 'gearW', hard: 'hardW', attitude: 'attitude', overrun: 'overrun' }[res.why] || 'terrain');
    const mm = Math.floor(res.t / 60), ss = String(Math.floor(res.t % 60)).padStart(2, '0');
    $('oGrid').innerHTML = `<div><small>${HJ.t('time')}</small><b>${HJ.num(mm + ':' + ss)}</b></div>` +
      `<div><small>${HJ.t('sink')}</small><b>${res.vs != null ? HJ.num(res.vs.toFixed(1)) + ' m/s' : '–'}</b></div>` +
      `<div><small>${HJ.t('score')}</small><b>${HJ.num(res.score)}</b></div>`;
    const hasNext = res.ok && !m.free && m.idx < G.MISSIONS.length - 1;
    $('oNext').style.display = hasNext ? '' : 'none';
    show('over');
    refreshMenu();
  };
  tap($('oNext'), () => { D.sel = current + 1; HJ.save(); startFlight(D.sel); });
  tap($('oAgain'), () => startFlight(current));
  tap($('oMenu'), () => { G.stop(); G.backToMenu(); menuView(); show('menu'); });
  tap($('oShare'), () => {
    if (!lastRes) return;
    const r = lastRes, m = r.m;
    const txt = `✈ Hawai Jahaj · हवाईजहाज\n${m.from} → ${m.to}: ${r.ok ? '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars) + ' ' + HJ.t(r.rating) + ' · ' + r.score : outcome(r)}\n${location.href.split('?')[0]}`;
    if (navigator.share) navigator.share({ text: txt }).catch(() => {});
    else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast(HJ.t('copied')), () => {});
  });

  // ---------- touch controls ----------
  const thrPad = $('thrPad'), stickPad = $('stickPad');
  function setThrKnob(v) { $('thrKnob').style.setProperty('--v', v); }
  function thrFromEvent(e) { const r = thrPad.getBoundingClientRect(); const v = 1 - (e.clientY - r.top) / r.height; G.S.thr = Math.max(0, Math.min(1, v)); }
  thrPad.addEventListener('pointerdown', (e) => { A.init(); thrPad.setPointerCapture(e.pointerId); thrFromEvent(e); });
  thrPad.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') { if (thrPad.hasPointerCapture(e.pointerId)) thrFromEvent(e); } });
  let sid = null, sx = 0, sy = 0;
  stickPad.addEventListener('pointerdown', (e) => { A.init(); sid = e.pointerId; stickPad.setPointerCapture(sid); const r = stickPad.getBoundingClientRect(); sx = r.left + r.width / 2; sy = r.top + r.height / 2; moveStick(e); });
  function moveStick(e) {
    const R = stickPad.getBoundingClientRect().width * 0.4;
    let dx = (e.clientX - sx) / R, dy = (e.clientY - sy) / R; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    G.touch.roll = dx; G.touch.pitch = dy; // drag down = pull back = nose up
    $('stickKnob').style.transform = `translate(${dx * R}px, ${dy * R}px)`;
  }
  stickPad.addEventListener('pointermove', (e) => { if (e.pointerId === sid) moveStick(e); });
  const endStick = (e) => { if (e.pointerId !== sid) return; sid = null; G.touch.roll = 0; G.touch.pitch = 0; $('stickKnob').style.transform = ''; };
  stickPad.addEventListener('pointerup', endStick); stickPad.addEventListener('pointercancel', endStick);
  tap($('tGear'), () => G.toggleGear());
  tap($('tFlaps'), () => G.cycleFlaps());
  tap($('tBrk'), () => { G.S.brakeLatch = !G.S.brakeLatch; });
  tap($('tCam'), () => G.cycleCam());
  tap($('tMap'), () => toggleMap());
  window.addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });
  if (window.matchMedia && matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

  // ---------- look around: drag the view (mouse or a finger on open sky) ----------
  let lid = null, lx = 0, ly = 0;
  $('hud').addEventListener('pointerdown', (e) => { if (e.target.closest('button, .thrpad, .stickpad')) return; lid = e.pointerId; lx = e.clientX; ly = e.clientY; });
  window.addEventListener('pointermove', (e) => { if (e.pointerId !== lid) return; G.look(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; });
  for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, (e) => { if (e.pointerId === lid) lid = null; });

  // ---------- map ----------
  const MB = { x0: -430, x1: 430, z0: -270, z1: 235 };
  let mapBg = null, relief = null;
  function mapXf(w, h) { const s = Math.min(w / (MB.x1 - MB.x0), h / (MB.z1 - MB.z0)); const ox = (w - (MB.x1 - MB.x0) * s) / 2, oz = (h - (MB.z1 - MB.z0) * s) / 2; return { s, f: (x, z) => [ox + (x - MB.x0) * s, oz + (z - MB.z0) * s] }; }
  function drawBase(c, w, h, labels) {
    const { f } = mapXf(w, h);
    c.fillStyle = 'rgba(6,14,30,.92)'; c.fillRect(0, 0, w, h);
    c.beginPath(); N.RING.forEach((q, i) => { const p = N.project(q[0], q[1]), [a, b] = f(p.x, p.z); i ? c.lineTo(a, b) : c.moveTo(a, b); }); c.closePath();
    // real shaded relief, dimmed outside the border
    if (!relief) relief = HJ.T.relief(960, 576);
    const [rx, rz] = f(-480, -300), [rX, rZ] = f(480, 276); c.save(); c.globalAlpha = 0.28; c.drawImage(relief, rx, rz, rX - rx, rZ - rz); c.globalAlpha = 1; c.clip(); c.drawImage(relief, rx, rz, rX - rx, rZ - rz); c.restore(); c.strokeStyle = '#ff4a5e'; c.lineWidth = Math.max(1.2, w / 400); c.stroke();
    c.strokeStyle = 'rgba(90,170,230,.7)'; c.lineWidth = Math.max(0.8, w / 900);
    N.RIVERS.forEach((r) => { c.beginPath(); r[2].forEach((q, i) => { const p = N.project(q[0], q[1]), [a, b] = f(p.x, p.z); i ? c.lineTo(a, b) : c.moveTo(a, b); }); c.stroke(); });
    N.PEAKS.forEach((k) => { const p = N.project(k[2], k[3]), [a, b] = f(p.x, p.z); c.fillStyle = '#e8f1ff'; c.beginPath(); c.moveTo(a, b - 3); c.lineTo(a + 3, b + 2); c.lineTo(a - 3, b + 2); c.fill(); if (labels && k[4] > 8000) { c.font = '500 12px Mukta, sans-serif'; c.fillText(D.lang === 'ne' ? k[1] : k[0], a + 5, b + 4); } });
    W.RWY.forEach((r) => { const [a, b] = f(r.x, r.z); c.fillStyle = '#7fe3ff'; c.fillRect(a - 2, b - 2, 4, 4); if (labels) { c.font = '800 13px Mukta, sans-serif'; c.fillText(r.code, a + 5, b - 4); } });
  }
  function drawMap(c, w, h, full) {
    if (!full) { if (!mapBg) { mapBg = document.createElement('canvas'); mapBg.width = w; mapBg.height = h; drawBase(mapBg.getContext('2d'), w, h, false); } c.drawImage(mapBg, 0, 0); }
    else drawBase(c, w, h, true);
    const S = G.S; if (!S.m) return;
    const { f } = mapXf(w, h);
    c.setLineDash([5, 4]); c.strokeStyle = '#ffb547'; c.lineWidth = full ? 2 : 1.4; c.beginPath();
    const pts = [S.from].concat(S.wps, [S.to]);
    pts.forEach((p, i) => { const [a, b] = f(p.x, p.z); i ? c.lineTo(a, b) : c.moveTo(a, b); }); c.stroke(); c.setLineDash([]);
    S.wps.forEach((p) => { const [a, b] = f(p.x, p.z); c.strokeStyle = p.done ? '#3ddc84' : '#ffb547'; c.beginPath(); c.arc(a, b, full ? 7 : 4, 0, 7); c.stroke(); });
    const [px, pz] = f(S.x, S.z);
    c.save(); c.translate(px, pz); c.rotate(S.psi); c.fillStyle = '#fff'; c.beginPath(); const s = full ? 9 : 6; c.moveTo(0, -s); c.lineTo(s * 0.7, s * 0.8); c.lineTo(0, s * 0.4); c.lineTo(-s * 0.7, s * 0.8); c.closePath(); c.fill(); c.restore();
  }
  function toggleMap(on) {
    const el = $('bigmap'); const want = on == null ? !el.classList.contains('show') : on;
    el.classList.toggle('show', want);
    if (want) { const cv = $('big'); drawMap(cv.getContext('2d'), cv.width, cv.height, true); }
  }
  tap($('mapClose'), () => toggleMap(false));

  // ---------- HUD ----------
  const hdgC = $('hdg').getContext('2d'), adiC = $('adi').getContext('2d'), miniC = $('mini').getContext('2d');
  function drawHdg(hdg, brg) {
    const c = hdgC, w = 420, h = 54;
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(6,16,34,.62)'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(127,227,255,.9)'; c.fillStyle = '#cfefff'; c.lineWidth = 1.5; c.textAlign = 'center'; c.font = '800 15px Mukta, sans-serif';
    const ppd = 3.2;
    for (let d = Math.floor((hdg - 70) / 5) * 5; d <= hdg + 70; d += 5) {
      const x = w / 2 + (d - hdg) * ppd, dd = ((d % 360) + 360) % 360;
      c.beginPath(); c.moveTo(x, h); c.lineTo(x, h - (dd % 10 === 0 ? 12 : 6)); c.stroke();
      if (dd % 30 === 0) { const lab = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[dd] || String(dd / 10); c.fillText(lab, x, h - 17); }
    }
    let rel = ((brg - hdg + 540) % 360) - 180; rel = Math.max(-64, Math.min(64, rel));
    const bx = w / 2 + rel * ppd;
    c.fillStyle = '#ff4fd8'; c.beginPath(); c.moveTo(bx, 4); c.lineTo(bx + 8, 14); c.lineTo(bx - 8, 14); c.closePath(); c.fill();
    c.fillStyle = '#ffb547'; c.beginPath(); c.moveTo(w / 2, h - 2); c.lineTo(w / 2 + 7, h - 12); c.lineTo(w / 2 - 7, h - 12); c.fill();
    c.fillStyle = '#fff'; c.font = '800 13px Mukta, sans-serif'; c.fillText(String(Math.round(hdg) % 360).padStart(3, '0') + '°', w / 2, 15);
  }
  function drawAdi(th, ph) {
    const c = adiC, s = 160, r = 76;
    c.clearRect(0, 0, s, s);
    c.save(); c.beginPath(); c.arc(s / 2, s / 2, r, 0, 7); c.clip();
    c.translate(s / 2, s / 2); c.rotate(-ph);
    const off = th * 180;
    c.fillStyle = '#2f7fd0'; c.fillRect(-120, -240 + off, 240, 240);
    c.fillStyle = '#7a4f2a'; c.fillRect(-120, off, 240, 240);
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-120, off); c.lineTo(120, off); c.stroke();
    c.lineWidth = 1.2; c.fillStyle = '#fff'; c.font = '500 10px Mukta, sans-serif'; c.textAlign = 'left';
    for (let p = -30; p <= 30; p += 10) { if (!p) continue; const y = off - p * Math.PI / 180 * 180; const l = 18; c.beginPath(); c.moveTo(-l, y); c.lineTo(l, y); c.stroke(); c.fillText(Math.abs(p), l + 3, y + 3); }
    c.restore();
    c.strokeStyle = 'rgba(127,227,255,.8)'; c.lineWidth = 3; c.beginPath(); c.arc(s / 2, s / 2, r, 0, 7); c.stroke();
    c.strokeStyle = '#ffb547'; c.lineWidth = 4; c.beginPath(); c.moveTo(s / 2 - 40, s / 2); c.lineTo(s / 2 - 14, s / 2); c.lineTo(s / 2 - 8, s / 2 + 7); c.moveTo(s / 2 + 40, s / 2); c.lineTo(s / 2 + 14, s / 2); c.lineTo(s / 2 + 8, s / 2 + 7); c.stroke();
    c.fillStyle = '#ffb547'; c.beginPath(); c.arc(s / 2, s / 2, 3, 0, 7); c.fill();
    // bank pointer
    c.save(); c.translate(s / 2, s / 2); c.rotate(-ph); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -r + 2); c.lineTo(6, -r + 12); c.lineTo(-6, -r + 12); c.fill(); c.restore();
  }
  let hudT = 0;
  G.onFrame = (dt) => {
    const S = G.S;
    A.update(G.running && !G.paused, S.thr || 0, S.spd || 0, G.running && S.stall && !S.ground);
    if (performance.now() > toastT) $('toast').classList.remove('on');
    if (!G.running || !S.m) return;
    hudT += dt; if (hudT < 1 / 30) return; hudT = 0;
    const I = G.info();
    $('spd').textContent = HJ.num(Math.round(S.spd));
    $('spd').parentElement.classList.toggle('ok', S.spd >= I.vsMin * 1.02);
    $('spd').parentElement.classList.toggle('bad', !S.ground && S.stall);
    $('spdbar').style.setProperty('--v', Math.min(1, S.spd / S.P.vmax));
    $('alt').textContent = HJ.num(Math.round(I.alt / 10) * 10);
    $('vs').textContent = HJ.num((S.vs >= 0 ? '+' : '') + S.vs.toFixed(1));
    $('agl').textContent = HJ.num(Math.max(0, Math.round(I.agl)));
    $('sThr').textContent = HJ.num(Math.round(S.thr * 100)) + '%';
    $('sFlaps').textContent = HJ.num(S.flaps);
    $('sGear').textContent = S.P === G.PLANES.otter ? HJ.t('fixed') : S.gearT > 0.95 ? HJ.t('down') : S.gearT < 0.05 ? HJ.t('up') : '…';
    $('sGear').parentElement.classList.toggle('on', S.gearT > 0.95);
    $('cBrk').classList.toggle('on', !!S.brake);
    $('dist').textContent = HJ.num(I.dist.toFixed(I.dist < 10 ? 1 : 0));
    $('brg').textContent = HJ.num(String(Math.round(I.brg) % 360).padStart(3, '0')) + '°';
    const tgt = I.tgt; $('tname').textContent = tgt.code ? tgt.code + ' · ' + apName(tgt) : (D.lang === 'ne' ? tgt.ne : tgt.name);
    setThrKnob(S.thr);
    drawHdg(I.hdg, I.brg); drawAdi(S.th, S.ph); drawMap(miniC, 220, 140, false);
    let w = '';
    if (!S.ground && S.stall) w = HJ.t('stall');
    else if (!S.ground && I.agl < 300 && S.vs < -8) w = HJ.t('pullUp');
    else if (!S.ground && I.agl < 250 && S.vs < 0 && S.gearT < 0.5) w = HJ.t('gearWarn');
    $('warn').textContent = w; $('warn').classList.toggle('on', !!w);
  };

  // ---------- boot ----------
  async function boot() {
    HJ.applyLang();
    try { await Promise.race([document.fonts.load('800 40px "Mukta"'), new Promise((r) => setTimeout(r, 1200))]); } catch (e) { /* fonts optional */ }
    await new Promise((r) => setTimeout(r, 30));
    let ok = false, bad = '';
    try { ok = await G.init($('gl'), (p) => { $('loadBar').style.transform = `scaleX(${p})`; }); } catch (e) { console.warn(e); bad = 'noload'; }
    $('loadBar').style.transform = 'scaleX(1)';
    if (!ok) { if (bad) document.querySelector('#nogl [data-t]').textContent = HJ.t(bad); $('loading').classList.remove('show'); show('nogl'); return; }
    if (!unlocked(D.sel)) D.sel = 0; menuView();
    $('loading').classList.add('out'); setTimeout(() => { if (!G.loading) $('loading').classList.remove('show'); }, 650);
    refreshMenu();
    show('menu');
    if (!D.seenHow) { D.seenHow = true; HJ.save(); show('menu', 'how'); }
    // dev: ?fly=0..4 or ?fly=free jumps straight into a flight; &air=1 starts airborne at cruise
    const qs = new URLSearchParams(location.search), q = qs.get('fly');
    if (q !== null) {
      if (qs.get('air')) qsAir = () => { const S = G.S; S.ground = false; S.phase = 'air'; S.y += +qs.get('air') > 1 ? qs.get('air') / 1000 : 1.2; S.spd = 300; S.thr = 0.6; S.gear = 0; S.gearT = 0; S.flaps = 0; S.k = 12; };
      startFlight(q === 'free' ? 'free' : Math.max(0, Math.min(4, q | 0)));
    }
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
    try {
      const played = JSON.parse(localStorage.getItem('khel.played') || '[]');
      if (Array.isArray(played) && !played.includes('hawai-jahaj')) { played.push('hawai-jahaj'); localStorage.setItem('khel.played', JSON.stringify(played)); }
    } catch (e) { /* ignore */ }
  }
  HJ.ready = boot().then(() => { window.ready = true; });
})();
