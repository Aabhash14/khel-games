// Ring Road Race: menus, HUD, input, saving.
(function () {
  const RR = window.RR, G = RR.G, A = RR.A, $ = (id) => document.getElementById(id), t = RR.t, num = RR.num;
  const KEY = 'ring-road-race-v1', P = new URLSearchParams(location.search);
  let D = { lang: null, snd: true, track: 0, car: 0, color: 0, level: 'mid', best: {}, how: false, cam: 0, cuts: {} };
  try { D = Object.assign(D, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* first visit or private mode */ }
  if (D.v !== 4) { if (!(D.v >= 2)) Object.assign(D, { car: 0, color: 0 }); Object.assign(D, { v: 4, best: {} }); } // vehicles, then speeds, changed: old times no longer compare
  // Saved data and the page address can hold anything: keep only what the game can use
  const LANGS = ['en', 'ne'], LEVELS = ['easy', 'mid', 'hard'], index = (v, n) => Number.isInteger(v) && v >= 0 && v < n ? v : 0, plain = (v) => v && typeof v === 'object' ? v : {};
  Object.assign(D, { track: index(D.track, RR.TRACKS.length), car: index(D.car, RR.CARS.length), color: index(D.color, RR.COLORS.length), cam: index(D.cam, 4), level: LEVELS.includes(D.level) ? D.level : 'mid', best: plain(D.best), cuts: plain(D.cuts) });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { /* private mode */ } };
  if (!LANGS.includes(D.lang)) { let l = null; try { l = localStorage.getItem('khel.lang'); } catch (e) { /* ignore */ } D.lang = LANGS.includes(l) ? l : ((navigator.language || '').startsWith('ne') ? 'ne' : 'en'); }
  const show = (id) => { ['loading', 'menu', 'hud', 'over', 'nogl'].forEach((s) => $(s).classList.toggle('show', s === id)); ['pause', 'how'].forEach((s) => $(s).classList.remove('show')); };
  const tap = (id, fn) => $(id).addEventListener('click', () => { A.init(); A.click(); fn(); });
  const touchOn = () => { if (!G.touch) { G.touch = true; document.body.classList.add('is-touch'); if ($('menu').classList.contains('show')) menu(); } };
  if (matchMedia('(pointer:coarse)').matches) touchOn();

  // ---------- menu ----------
  const shape = RR.TRACKS.map((_, i) => { const q = RR.buildTrack(i).q, xs = q.map((p) => p.x), zs = q.map((p) => p.z), x0 = Math.min(...xs), z0 = Math.min(...zs), s = 84 / Math.max(Math.max(...xs) - x0, Math.max(...zs) - z0), ox = (100 - (Math.max(...xs) - x0) * s) / 2, oz = (100 - (Math.max(...zs) - z0) * s) / 2; return 'M' + q.filter((_, k) => k % 6 === 0).map((p) => ((p.x - x0) * s + ox).toFixed(1) + ' ' + ((p.z - z0) * s + oz).toFixed(1)).join('L') + 'Z'; });
  function radios(el, items, sel, pick) { el.innerHTML = items.map((h, i) => h.replace('>', ` type="button" role="radio" aria-checked="${i === sel}" data-i="${i}">`)).join(''); [...el.children].forEach((b) => b.addEventListener('click', () => { A.init(); A.click(); pick(+b.dataset.i); el.children[+b.dataset.i].focus({ preventScroll: true }); })); }
  function menu() {
    RR.lang = D.lang; document.documentElement.lang = D.lang; document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); }); document.querySelectorAll('[data-a]').forEach((e) => e.setAttribute('aria-label', t(e.dataset.a)));
    if (G.touch) ['h2', 'h4', 'h6'].forEach((k) => { document.querySelector(`#how [data-t=${k}]`).textContent = t(k + 'T'); });
    $('title').textContent = t('title'); $('lang').textContent = D.lang === 'en' ? 'ने' : 'EN'; $('snd').classList.toggle('off', !D.snd);
    radios($('tracks'), RR.TRACKS.map((T, i) => { const b = D.best[T.id]; return `<button class="trk"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="${shape[i]}"/></svg><span><b>${t(T.id)}</b><small>${t(T.id + 'S')}</small></span><span class="bst">${b ? `${num(b.pos)}/${num(6)}<small>${RR.fmt(b.time)}</small>` : ''}</span></button>`; }), D.track, (i) => { if (i === D.track) return; D.track = i; save(); menu(); busy(stage); });
    const c = RR.CARS[D.car], n = (v, a, b) => Math.round(18 + 82 * (v - a) / (b - a)); $('cName').textContent = t(c.id); $('cSub').textContent = t(c.id + 'S');
    $('stats').innerHTML = [['top', n(c.top, 34.5, 38)], ['acc', n(c.acc, 7.5, 13)], ['grip', n(c.grip, 0.94, 1.05)], ['off', n(c.off, 0, 1)]].map(([k, v]) => `<div><span>${t(k)}</span><i style="--v:${v}%"></i></div>`).join('');
    radios($('paints'), RR.COLORS.map((c, i) => `<button style="--c:${c}" aria-label="${t('colour')} ${num(i + 1)}"></button>`), D.color, (i) => { D.color = i; save(); menu(); G.paint(i); });
    radios($('level'), LEVELS.map((l) => `<button>${t(l)}</button>`), LEVELS.indexOf(D.level), (i) => { D.level = LEVELS[i]; save(); menu(); });
  }
  function stage() { G.show(D.track, D.car, D.color); }
  let loading = true; // from the start until the first circuit is ready
  const fail = (e) => { console.error(e); show('nogl'); };
  async function ready(fn) { loading = true; try { await G.prepare(D.track); fn(); } catch (e) { fail(e); } loading = false; }
  function busy(fn) { $('loading').classList.add('show'); loading = true; requestAnimationFrame(() => setTimeout(async () => { await ready(fn); $('loading').classList.remove('show'); }, 30)); }
  addEventListener('click', (e) => { if (loading) { e.stopImmediatePropagation(); e.preventDefault(); } }, true); // the menu is still there behind the loading screen
  const swap = (d) => { D.car = (D.car + d + RR.CARS.length) % RR.CARS.length; D.color = RR.CARS[D.car].color; save(); menu(); stage(); };
  tap('prev', () => swap(-1)); tap('nextCar', () => swap(1)); tap('lang', () => { D.lang = D.lang === 'en' ? 'ne' : 'en'; save(); menu(); }); tap('snd', () => { D.snd = !D.snd; A.setOn(D.snd); save(); menu(); });
  const go = () => { if (!D.how) { D.how = true; save(); G.afterHow = go; $('how').classList.add('show'); $('howOk').focus(); return; } busy(() => { show('hud'); G.start(D.track, D.car, D.color, D.level); hudReset(); }); };
  const home = () => { show('menu'); menu(); stage(); A.idle(); };
  tap('race', go); tap('howBtn', () => { G.afterHow = null; $('how').classList.add('show'); $('howOk').focus(); }); tap('howOk', () => { $('how').classList.remove('show'); const f = G.afterHow; G.afterHow = null; f && f(); });
  const pause = (p) => { if (p && G.state !== 'race' && G.state !== 'grid') return; G.pause(p); $('pause').classList.toggle('show', p); if (p) { clear(); $('resume').focus(); } else document.activeElement.blur(); };
  tap('pauseBtn', () => pause(true)); tap('resume', () => pause(false)); tap('restart', go); tap('quit', home); tap('again', go); tap('toMenu', home); tap('nextT', () => { D.track = (D.track + 1) % RR.TRACKS.length; save(); go(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) return; pause(true); if (G.state === 'over') A.idle(); }); // the finish has no pause, so at least quieten the engine

  // ---------- HUD ----------
  let map = null, secret = [], tickN = 0, toastT = 0, mapS;
  function hudReset() {
    const q = G.Tr.q, xs = q.map((p) => p.x), zs = q.map((p) => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), s = 264 / Math.max(x1 - x0, z1 - z0); mapS = (x, z) => [(x - (x0 + x1) / 2) * s + 150, (z - (z0 + z1) / 2) * s + 150];
    map = new Path2D(); q.forEach((p, k) => { const a = mapS(p.x, p.z); k ? map.lineTo(...a) : map.moveTo(...a); }); map.closePath(); secret = G.Tr.cuts.map((c) => { const p = new Path2D(); c.q.forEach((e, k) => { const a = mapS(e.x, e.z); k ? p.lineTo(...a) : p.moveTo(...a); }); return p; }); $('of').textContent = num(6); $('toast').classList.remove('on'); $('count').classList.remove('pop'); document.activeElement.blur();
  }
  const nameOf = (c) => c.you ? t('you') : c.name[D.lang === 'ne' ? 1 : 0];
  G.on.tick = () => {
    if (!$('hud').classList.contains('show') || !map) return; const y = G.you; tickN++;
    $('nit').style.transform = `scaleX(${y.nit})`; $('nit').parentNode.classList.toggle('hot', !!y.boost); $('draft').classList.toggle('on', y.draft > 0.5 && G.state === 'race');
    if (tickN % 3) return; $('spd').textContent = num(Math.round(Math.abs(y.v) * 3.6)); $('clock').textContent = RR.fmt(G.state === 'over' ? y.done : G.time); $('pos').textContent = num(G.final && G.state === 'over' ? G.final : G.pos); $('lap').textContent = num(Math.max(0, Math.min(100, Math.floor(y.prog / (G.Tr.len * G.laps) * 100)))) + '%';
    if (G.wrong > 0.8) say(t('wrong'), true, 400);
    const g = $('map').getContext('2d'); g.clearRect(0, 0, 300, 300); g.lineJoin = 'round'; g.strokeStyle = 'rgba(20,20,22,.75)'; g.lineWidth = 17; g.stroke(map); g.strokeStyle = '#fff'; g.lineWidth = 7; g.stroke(map);
    for (const k of found()) { g.strokeStyle = 'rgba(20,20,22,.75)'; g.lineWidth = 12; g.stroke(secret[k]); g.strokeStyle = '#ffb52e'; g.lineWidth = 5; g.setLineDash([9, 7]); g.stroke(secret[k]); g.setLineDash([]); } // shortcuts show up once you have found them
    [...G.cars].sort((a) => a.you ? 1 : -1).forEach((c) => { const a = mapS(c.x, c.z); g.beginPath(); g.arc(a[0], a[1], c.you ? 13 : 9, 0, 7); g.fillStyle = c.you ? '#ffb52e' : '#' + c.m.paint.color.getHexString(); g.fill(); g.lineWidth = 3; g.strokeStyle = '#141416'; g.stroke(); });
    if (tickN % 15 === 0) $('board').innerHTML = [...G.cars].sort((a, b) => a.pos - b.pos).map((c) => `<li class="${c.you ? 'me' : ''}" style="--c:${c.you ? '#ffb52e' : '#' + c.m.paint.color.getHexString()}">${num(c.pos)} ${nameOf(c)}</li>`).join('');
  };
  function say(txt, warn, ms = 1700) { const e = $('toast'); e.textContent = txt; e.classList.toggle('warn', !!warn); e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), ms); }
  const found = () => D.cuts[RR.TRACKS[G.ti].id] || [];
  G.on.cut = (k) => { const f = found(); if (f.includes(k)) return; D.cuts[RR.TRACKS[G.ti].id] = [...f, k]; save(); A.chime(); say(`${t('cut')} ${num(f.length + 1)}/${num(G.Tr.cuts.length)}`, false, 2600); };
  G.on.say = (k, v) => say(k === 'lapT' ? RR.fmt(v) : t(k) + (v ? ' ' + RR.fmt(v) : ''), k === 'cow' || k === 'hole');
  G.on.count = (n) => { const e = $('count'); e.textContent = n ? num(n) : t('go'); e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); };
  let share = '';
  G.on.over = (r) => {
    const id = RR.TRACKS[G.ti].id, b = D.best[id], rec = !b || r.time < b.time; D.best[id] = { pos: b ? Math.min(b.pos, r.pos) : r.pos, time: b ? Math.min(b.time, r.time) : r.time }; save();
    show('over'); $('oPos').textContent = num(r.pos) + '/' + num(6); $('oTitle').textContent = t('r' + Math.min(4, r.pos)); $('oSub').textContent = `${t(id)} · ${RR.fmt(r.time)}${rec ? ' · ' + t('record') : ''}`;
    $('rows').innerHTML = r.rows.map((c, i) => `<tr class="${c.you ? 'me' : ''}"><td>${num(i + 1)}</td><td>${nameOf(c)} <small>${t(c.car)}</small></td><td>${i ? '+' + num((c.t - r.rows[0].t).toFixed(2)) : RR.fmt(c.t)}</td></tr>`).join(''); share = RR.t('shareT')(num(r.pos), t(id), RR.fmt(r.time)); $('again').focus({ preventScroll: true });
  };
  tap('share', async () => { const url = location.origin + location.pathname; try { if (navigator.share) await navigator.share({ text: share, url }); else { await navigator.clipboard.writeText(share + ' ' + url); $('share').textContent = t('copied'); setTimeout(() => $('share').textContent = t('share'), 1500); } } catch (e) { /* cancelled */ } });

  // ---------- input ----------
  const I = G.input, held = new Set(), MAP = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'L', ArrowLeft: 'L', KeyD: 'R', ArrowRight: 'R', Space: 'drift', ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyN: 'nitro' };
  const apply = () => { const h = (k) => held.has(k) || held.has('t' + k); I.steer = (h('R') ? 1 : 0) - (h('L') ? 1 : 0); I.brake = h('brake') ? 1 : 0; I.drift = h('drift') ? 1 : 0; I.nitro = h('nitro') ? 1 : 0; I.gas = h('gas') || (G.touch && !I.brake) ? 1 : 0; };
  const clear = () => { held.clear(); document.querySelectorAll('.touch .dn').forEach((b) => b.classList.remove('dn')); apply(); };
  const cams = () => { G.cam = D.cam = (G.cam + 1) % 4; save(); say(t('cam' + G.cam), false, 900); }; G.cam = D.cam;
  const live = () => G.state === 'race' || G.state === 'grid';
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape' || (e.code === 'KeyP' && !e.repeat)) { if (G.state === 'pause') pause(false); else if ($('how').classList.contains('show')) { G.afterHow = null; $('how').classList.remove('show'); } else pause(true); return; }
    if (!live()) return; if (MAP[e.code]) { held.add(MAP[e.code]); apply(); e.preventDefault(); } if (e.repeat) return; if (e.code === 'KeyC') cams(); if (e.code === 'KeyH') A.horn(); if (e.code === 'KeyR') G.rescue();
  });
  addEventListener('keyup', (e) => { const k = MAP[e.code]; if (!k) return; held.delete(k); apply(); }); addEventListener('blur', clear);
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { touchOn(); apply(); } }, { capture: true });
  [['tL', 'L'], ['tR', 'R'], ['tB', 'brake'], ['tD', 'drift'], ['tN', 'nitro']].forEach(([id, k]) => { const b = $(id), on = (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } held.add('t' + k); b.classList.add('dn'); apply(); }, off = () => { held.delete('t' + k); b.classList.remove('dn'); apply(); }; b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off); });
  $('tReset').addEventListener('click', () => G.rescue()); $('tCam').addEventListener('click', cams); document.addEventListener('contextmenu', (e) => e.preventDefault()); apply();

  // ---------- start ----------
  RR.lang = D.lang; A.setOn(D.snd); menu();
  const fonts = document.fonts ? Promise.all([document.fonts.load('800 40px Mukta', 'क'), document.fonts.load('800 40px Mukta', 'A'), document.fonts.load('40px Anton', 'A')]).catch(() => 0) : Promise.resolve();
  fonts.then(() => setTimeout(() => {
    try { if (!window.THREE) throw new Error('three'); G.init($('gl')); } catch (e) { loading = false; fail(e); return; }
    if (P.has('track')) { D.track = index(+P.get('track'), RR.TRACKS.length); D.how = true; if (P.has('car')) D.car = index(+P.get('car'), RR.CARS.length); G.auto = P.has('auto'); ready(() => { show('hud'); G.start(D.track, D.car, D.color, D.level); hudReset(); }); } else ready(() => { stage(); show('menu'); });
  }, 30));
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !P.has('track')) navigator.serviceWorker.register('sw.js').catch(() => 0);
})();
