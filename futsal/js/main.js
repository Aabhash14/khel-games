// Fixed 60 Hz simulation, free-running picture. Wires input, match, figures, camera and HUD together.
import { SIM, COURT as C, BALL, DEFEND, RULES } from './constants.js';
import { InputCore, bindInput } from './input.js';
import { Match } from './match.js';
import { createGfx } from './gfx.js';
import { createArena } from './arena.js';
import { createFigure } from './figure.js';
import { loadFaces } from './faces.js';
import { loadBodies } from './bodies.js';
import { drawPortraits } from './portraits.js';
import { LOOKS, TEAMS } from './squads.js';
import { FORMATIONS, ROLE_NAME } from './tactics.js';
import { I18N } from './i18n.js';
import { startAudio, setAsleep, setMuted, play } from './audio.js';

const $ = (id) => document.getElementById(id), qs = new URLSearchParams(location.search), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const { t: tr, n: dig } = I18N, nameOf = (pid) => tr(LOOKS[pid].name);
let goText = 'Loading…'; const setGo = (s) => { goText = s; $('go').textContent = tr(s); }; setGo(goText); I18N.onChange(() => setGo(goText));
async function boot() {
  try { await Promise.race([document.fonts.load('40px Anton'), new Promise((r) => setTimeout(r, 1500))]); } catch { /* fallback font is fine */ }
  const canvas = $('view'), coarse = matchMedia('(pointer: coarse)').matches, tier = clamp(Number(qs.get('q') ?? (coarse ? ((navigator.deviceMemory ?? 6) < 4 ? 0 : 1) : 2)) | 0, 0, 2);
  let G; try { G = createGfx(canvas, tier); } catch { setGo('Not supported'); $('err').textContent = tr('This prototype needs WebGL 2 with HDR render targets. Try an up-to-date Chrome, Edge, Firefox or Safari.'); return; }
  const { T, scene, camera, U } = G, A = createArena(G), ids = LOOKS.map((l) => l.face), [faces, bodies] = await Promise.all([loadFaces(T, ids, { half: tier === 0 }), loadBodies(T, ids, { half: tier === 0 })]).catch(() => []);
  if (!faces) { setGo('Could not load'); $('err').textContent = tr('The player models did not download. Check the connection and reload.'); return; }
  const figs = LOOKS.map((l) => createFigure(T, l, faces[l.face], bodies[l.face])); figs.forEach((f) => scene.add(f.group));
  const core = new InputCore(), bind = bindInput(core, { zone: $('zone'), stickEl: $('stick'), knobEl: $('knob'), buttons: { A: $('bA'), B: $('bB'), C: $('bC'), D: $('bD') }, active: () => running });
  const half = clamp(Number(qs.get('half')) || RULES.HALF, 20, 1200), fresh = (f) => new Match(Number(qs.get('seed')) || (Date.now() & 0xffff), f, { half }); let M = fresh(), running = false, demo = true; M.auto = true; let it = core.step({ attacking: true });

  // ---------- under-foot ring: direction, power gauge, match-up cone ----------
  const ringU = { uAng: { value: 0 }, uP: { value: -1 }, uC: { value: new T.Color() }, uCone: { value: 0 }, uStick: { value: 0 }, uHit: { value: 0 } }, RS = DEFEND.MATCHUP_R * 2 + 0.2;
  const ring = new T.Mesh(new T.PlaneGeometry(RS, RS).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: ringU, vertexShader: `varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 p; uniform float uAng, uP, uCone, uStick, uHit; uniform vec3 uC; float band(float r, float a, float w){ float f = fwidth(r); return smoothstep(w + f, w - f, abs(r - a)); }
      void main(){ float r = length(p), a = atan(p.y, p.x); float d = abs(mod(a - uAng + 3.14159, 6.28318) - 3.14159); vec3 c = vec3(1., .86, .3); float o = band(r, .48, .022) * .85;
        vec2 q = mat2(cos(uAng), -sin(uAng), sin(uAng), cos(uAng)) * p; float tri = step(.56, q.x) * step(q.x, .8) * step(abs(q.y), (.8 - q.x) * .6); o = max(o, tri * (.45 + uStick * .5));
        if (uP >= 0.) { float g = mod(a - 1.5708 + 6.28318, 6.28318) / 6.28318; float on = step(g, uP), bk = band(r, .66, .055); o = max(o, bk * mix(.35, 1., on)); c = mix(c, mix(vec3(.02), uC, on), step(.59, r) * step(r, .73) * bk); } // a full turn is a full gauge
        float cone = step(d, ${DEFEND.MATCHUP_HALF.toFixed(2)}) * smoothstep(${DEFEND.MATCHUP_R.toFixed(2)}, ${(DEFEND.MATCHUP_R - 0.06).toFixed(2)}, r) * step(.56, r) * uCone; if (cone > o) { o = cone * (.16 + .16 * r / 2. + uHit * .25); c = vec3(.35, .65, 1.); }
        gl_FragColor = vec4(c * 1.05, o); }` })); ring.renderOrder = 3; scene.add(ring); G.hide.push(ring);
  const mark = new T.Mesh(new T.RingGeometry(0.4, 0.44, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false })); scene.add(mark); G.hide.push(mark);

  // ---------- line-up and formation ----------
  const saved = (() => { try { return localStorage.getItem('futsal-form'); } catch { return null; } })(); let form = FORMATIONS[saved] ? saved : '1-2-1';
  const card = (l, i) => { const d = document.createElement('li'), c = document.createElement('canvas'), n = document.createElement('b'), s = document.createElement('span'); d.append(c, n, s, document.createElement('i')); d.dataset.pid = i; return d; };
  LOOKS.forEach((l, i) => $(i < 8 ? 'home' : 'away').append(card(l, i))); drawPortraits(G, figs, [...document.querySelectorAll('#home canvas, #away canvas')]);
  const draw = (f) => FORMATIONS[f].attack.map((q) => `<circle cx="${(24 + q.u * 1.7).toFixed(1)}" cy="${(17 + q.w * 1.7).toFixed(1)}" r="3"/>`).join('') + '<circle class="k" cx="4" cy="17" r="3"/>';
  const paintForms = () => { $('forms').textContent = ''; for (const f in FORMATIONS) { const b = document.createElement('button'); b.type = 'button'; b.dataset.form = f; b.innerHTML = `<svg viewBox="0 0 48 34" aria-hidden="true"><rect x=".5" y=".5" width="47" height="33" rx="2"/>${draw(f)}</svg><span><b>${dig(f)}</b>${tr(FORMATIONS[f].name)}</span>`; b.addEventListener('click', () => setForm(f)); $('forms').append(b); } markForm(); };
  const markForm = () => { for (const b of $('forms').children) b.setAttribute('aria-pressed', b.dataset.form === form); $('shape').textContent = dig(form); };
  function setForm(f) { form = f; try { localStorage.setItem('futsal-form', f); } catch { /* private mode */ } M.setFormation(0, f); markForm(); } paintForms(); setForm(form);
  for (const i of ['shape', 'mute']) $(i).addEventListener('click', (e) => e.currentTarget.blur()); // Space is a game key, so buttons must not keep focus
  $('shape').addEventListener('click', () => { const k = Object.keys(FORMATIONS); setForm(k[(k.indexOf(form) + 1) % k.length]); call(`${dig(form)} ${tr(FORMATIONS[form].name)}`, false, 1.2); });
  for (const b of document.querySelectorAll('[data-tab]')) b.addEventListener('click', () => { for (const o of document.querySelectorAll('[data-tab]')) { o.setAttribute('aria-selected', o === b); $(o.dataset.tab).hidden = o !== b; } });

  // Changes: tap somebody on the court, then somebody on the bench.
  let pick = null; const who = (p) => M.squads[p >> 3][p & 7], say = (t) => { $('swap').textContent = t; };
  function lineup() {
    const go = M.bench.moves; for (const d of document.querySelectorAll('.squad li')) {
      const a = who(+d.dataset.pid), q = M.state !== 'end' && go.find((k) => k.out === a || k.inn === a), can = !demo && a.team === 0 && !a.gk && !a.sentOff && M.state !== 'end'; d.classList.toggle('bench', !a.on); d.classList.toggle('off', a.sentOff); d.classList.toggle('sel', pick === a); d.classList.toggle('due', !!q); d.classList.toggle('booked', a.yellow > 0 && !a.sentOff); d.lastChild.style.transform = `scaleX(${a.fit.toFixed(2)})`; d.lastChild.className = a.fit < 0.5 ? 'low' : '';
      d.children[1].textContent = nameOf(a.pid); d.children[2].textContent = a.sentOff ? tr('Sent off') : q ? (q.out === a ? tr('Coming off') : tr('Going on')) : `${dig(LOOKS[a.pid].n)} · ${tr(ROLE_NAME[a.on ? a.role : a.prefer])}`; if (can) { d.tabIndex = 0; d.setAttribute('role', 'button'); } else { d.removeAttribute('tabindex'); d.removeAttribute('role'); } }
    $('subs').hidden = demo || M.state === 'end'; if (!pick) say(tr('To make a change, tap a player on the court and then one on the bench.'));
  }
  const choose = (d) => { if (!d?.hasAttribute('tabindex')) return; const a = who(+d.dataset.pid); if (!pick || pick.on === a.on) { pick = pick === a ? null : a; if (pick) say(tr(a.on ? '{0}: now tap who goes on.' : '{0}: now tap who comes off.', nameOf(a.pid))); } else { const [o, n] = pick.on ? [pick, a] : [a, pick], ok = M.bench.request(o, n); pick = null; lineup(); say(ok ? tr('{0} goes on for {1} when play resumes.', nameOf(n.pid), nameOf(o.pid)) : tr('That change is already under way.')); return; } lineup(); };
  $('home').addEventListener('click', (e) => choose(e.target.closest('li'))); $('home').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(e.target.closest('li')); } }); $('auto').addEventListener('change', (e) => { M.bench.auto[0] = e.target.checked; });

  // ---------- state for interpolation ----------
  const prev = { b: { x: 0, y: BALL.R, z: 0 }, a: LOOKS.map(() => ({ x: 0, z: 0, f: 0 })) }, qA = new T.Quaternion(), qB = new T.Quaternion(), dq = new T.Quaternion(), ax = new T.Vector3();
  const save = () => { const b = M.ball; prev.b.x = b.x; prev.b.y = b.y; prev.b.z = b.z; for (const a of M.actors) { const p = prev.a[a.pid]; p.x = a.x; p.z = a.z; p.f = a.face; } qA.copy(qB); };
  // Off the court: walk to the bench at the far touchline and stand there. Only the picture knows about this.
  const off = LOOKS.map(() => null), seat = (a) => ({ x: -M.teams[a.team].att * (11.4 + M.squads[a.team].filter((q) => !q.on && !q.sentOff).indexOf(a) * 0.95), z: -11.5 }), seats = () => off.fill(null);
  function benched(a, dt) { let o = off[a.pid]; const s = seat(a); if (!o) { const p = prev.a[a.pid], w = Math.abs(p.z) > 9 && Math.abs(p.x - s.x) < 14 && M.time > 0; o = off[a.pid] = Object.assign(Object.create(a), { x: w ? p.x : s.x, z: w ? p.z : s.z, vx: 0, vz: 0, face: Math.PI / 2, down: 0, dash: false, lock: null, skill: null, tapT: 0, tackleT: 0, dive: 0 }); } const dx = s.x - o.x, dz = s.z - o.z, d = Math.hypot(dx, dz), v = Math.min(2.2, d * 3); o.vx = d > 0.05 ? dx / d * v : 0; o.vz = d > 0.05 ? dz / d * v : 0; o.x += o.vx * dt; o.z += o.vz * dt; const w = d > 0.3 ? Math.atan2(dz, dx) : Math.PI / 2; o.face += clamp(Math.atan2(Math.sin(w - o.face), Math.cos(w - o.face)), -6 * dt, 6 * dt); return o; }
  const NAMES = { soleRoll: 'Sole roll', doubleTap: 'Double touch', marseille: 'Marseille turn' }, KIND = { kickoff: 'Kick off', kickin: 'Kick it in', corner: 'Corner', dfk: 'Free kick', ifk: 'Indirect free kick, somebody else must touch it', ten: '10 m kick, no wall', penalty: 'Penalty' }, name = (a) => nameOf(a.pid);
  const score = () => { $('s0').textContent = dig(M.score[0]); $('s1').textContent = dig(M.score[1]); for (const t of [0, 1]) [...$(`f${t}`).children].forEach((d, i) => { d.className = i < M.ref.fouls[t] ? 'on' : ''; }); $('period').textContent = M.ref.half === 1 ? tr('1st') : tr('2nd'); };
  const ruling = (e) => { // what the referee has just decided, in one line
    if (!e.foul) return e.why && tr(e.why); const c = e.card === 'red' ? tr(e.second ? 'Second yellow, red card: {0}' : 'Red card: {0}', name(e.by)) : e.card === 'yellow' ? tr('Yellow card: {0}', name(e.by)) : '', k = e.kind === 'penalty' ? tr('Penalty') : e.kind === 'ten' ? tr('Foul number {0}: 10 m kick', e.n) : e.n === RULES.FOULS ? tr('Fifth foul: the next one is a 10 m kick') : tr('Foul'); return c && e.kind === 'dfk' ? c : c ? `${k}. ${c}` : k; };
  function paintResult() { const [p, q] = M.score, L = $('result'); L.hidden = false; L.querySelector('b').textContent = `${tr(TEAMS[0].name)} ${dig(p)} : ${dig(q)} ${tr(TEAMS[1].name)}`; const goals = M.ref.log.filter((g) => g.type === 'goal').map((g) => `${dig(Math.floor(((g.half - 1) * half + g.t) / half * 20) + 1)}' ${g.pid === null ? tr('own goal') : nameOf(g.pid)}`); L.querySelector('span').textContent = `${M.abandoned ? tr('Stopped: too few players left.') : p > q ? tr('You win.') : p < q ? tr('You lose.') : tr('A draw.')} ${goals.join(', ')}${goals.length ? (I18N.lang === 'ne' ? '। ' : '. ') : ''}${tr('Shots {0} : {1}, fouls {2} : {3}.', M.ref.stats[0].shots, M.ref.stats[1].shots, M.ref.stats[0].fouls, M.ref.stats[1].fouls)}`; }
  function finish() { running = false; core.reset(); paintResult(); $('start').hidden = false; setGo('Play again'); pick = null; lineup(); $('go').focus(); } let callT = 0; const call = (t, big, s = 1) => { const c = $('call'); c.textContent = t; c.className = big ? 'on' : 'on small'; callT = s; };
  let cheer = -1, shake = 0, lastHalf = 1, ended = false;
  function tick(now) {
    save(); const me = M.me, lock = me.lock && !me.lock.done ? me.lock.dir : null; it = core.step({ attacking: M.attacking, face: me.face, lock }); bind.consumed(now); M.step(it, core);
    const b = M.ball, w = Math.hypot(b.wx, b.wy, b.wz); if (w > 0.01) { dq.setFromAxisAngle(ax.set(b.wx / w, b.wy / w, b.wz / w), w * SIM.DT); qB.premultiply(dq).normalize(); } A.step(b);
    for (const e of M.fx) { if (e.type === 'sub' || e.type === 'back') off[e.inn.pid] = null; if (demo) { if (e.type === 'goal') cheer = e.team; continue; } play(e); if (e.type === 'ref') { call(ruling(e), false, e.card ? 2.4 : 1.7); $('card').className = e.card ?? ''; score(); } else if (e.type === 'half') call(tr('Half-time'), true, 4.5); else if (e.type === 'end') call(tr('Full time'), true, 3); else if (e.type === 'sub' && e.team === 0) call(tr('{0} on for {1}', name(e.inn), name(e.out)), false, 1.6); else if (e.type === 'back') call(tr('{0} back to five', tr(TEAMS[e.team].name)), false, 1.4); if (e.type === 'goal') { cheer = e.team; { const s = M.scorer; call(s ? tr('Goal! {0}', name(s)) : tr('Goal!'), true, 3.4); }; shake = 0.5; score(); } else if (e.type === 'skill') call(tr(NAMES[e.name]), false, 0.8); else if (e.type === 'cancel') call(tr('Super cancel'), false, 0.8); else if (e.type === 'call') call(tr('Double press'), false, 0.8); else if (e.type === 'intercept' && e.team === 0) call(tr('Interception'), false, 0.9); else if (e.type === 'post') { call(tr('Off the post'), false, 1); shake = 0.25; } else if (e.type === 'kick' && e.v > 24) shake = 0.12; }
    if (M.state !== 'goal') cheer = -1; callT -= SIM.DT; if (callT <= 0) { $('call').classList.remove('on'); $('card').className = ''; }
    if (M.ref.half !== lastHalf) { lastHalf = M.ref.half; seats(); if (!demo) { score(); if (lastHalf === 2) call(tr(M.teams[0].att > 0 ? 'Second half. You attack to the right' : 'Second half. You attack to the left'), false, 2.6); } }
    if (M.state === 'end' && !ended) { ended = true; setTimeout(() => { if (demo) { M = fresh(); M.auto = true; seats(); save(); save(); } else finish(); ended = false; }, demo ? 0 : 2600); }
    if (Math.hypot(b.x - prev.b.x, b.z - prev.b.z) > 2) save(); // a restart is a cut, not a glide
  }

  // ---------- camera: wide broadcast, damped, leans in for a one-on-one ----------
  const cam = { x: 0, z: 0, d: 25, sx: 0 };
  const fill = new T.PointLight(0xfff0de, 0, 7, 1.4); scene.add(fill); // the cameraman's lamp
  let cut = 0, star = null; const hero = { x: 0, z: 0, f: 0 };
  function moveCam(dt, bx, bz, time) {
    // after a goal: a second on the net, then the scorer's face
    const sc = demo ? null : M.state === 'goal' && M.stateT < 3 ? M.scorer : M.state === 'out' && M.pend.card && M.stateT > 0.3 && M.stateT < 2.1 ? M.pend.by : null; if (sc) { if (!cut) { hero.x = sc.x; hero.z = sc.z; hero.f = Math.atan2(1, clamp(Math.cos(sc.face), -0.6, 0.6)); } cut += dt; const g = hero.f + 0.34 - cut * 0.14, d = 2.75 - cut * 0.22; const h = figs[sc.pid].eye; camera.position.set(sc.x + Math.cos(g) * d, h + 0.02, sc.z + Math.sin(g) * d); camera.lookAt(sc.x, h - 0.08, sc.z); A.focus(sc.x, sc.z); fill.position.copy(camera.position); fill.position.y = 2.3; fill.intensity = 1.1; star = sc; return; } cut = 0; fill.intensity = 0;
    const b = M.ball, me = M.me, foes = M.field(1).map((f) => Math.hypot(f.x - me.x, f.z - me.z)), duel = M.state === 'play' && Math.min(...foes) < 2.6 ? 1 : 0, k = (r) => 1 - Math.exp(-dt * r), narrow = clamp(1.9 / camera.aspect, 1, 2.1);
    cam.x += (clamp(bx * 1.32 + b.vx * 0.2, -18.5, 18.5) - cam.x) * k(2.6); cam.z += (clamp(bz * 0.42, -3.6, 3.6) - cam.z) * k(2.2); cam.d += ((duel ? 22.5 : 25.5) * narrow - cam.d) * k(1.3); shake = Math.max(0, shake - dt); const s = shake * shake * 0.5;
    const pitch = 0.47; camera.position.set(cam.x * 0.93 + Math.sin(time * 61) * s, Math.sin(pitch) * cam.d + Math.sin(time * 53) * s, cam.z + Math.cos(pitch) * cam.d); camera.lookAt(cam.x, 0.4, cam.z - 0.6); A.focus(cam.x, cam.z);
  }

  // ---------- HUD ----------
  const rx = $('radar').getContext('2d'); let mode = '', clockS = -1;
  function hud() {
    const att = M.attacking, want = att ? 'att' : 'def'; if (mode !== want) { mode = want; $('pad').dataset.mode = want; const L = att ? ['Pass', 'Through', 'Shoot'] : ['Press', 'Switch', 'Match-up'];['bA', 'bB', 'bC'].forEach((i, n) => { $(i).firstChild.textContent = tr(L[n]); }); }
    const s = Math.ceil(M.ref.left); if (s !== clockS) { clockS = s; $('clock').textContent = dig(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); } $('stam').style.transform = `scaleX(${M.me.stam.toFixed(3)})`;
    const L = LOOKS[M.me.pid], tag = `${dig(L.n)} ${nameOf(M.me.pid)}`, role = tr(ROLE_NAME[M.me.role]); if ($('who').textContent !== tag || $('role').textContent !== role) { $('who').textContent = tag; $('role').textContent = role; }
    const mine = M.state === 'set' && M.owner?.team === 0 && M.set.kind !== 'clear' && callT <= 0; $('four').hidden = !mine; if (mine) { const k = M.set.kind, n = k === 'kickoff' || k === 'penalty' ? '' : dig(Math.ceil(M.clock4)), kind = tr(KIND[k]); if ($('four').firstChild.textContent !== n) $('four').firstChild.textContent = n; if ($('four').lastChild.textContent !== kind) $('four').lastChild.textContent = kind; }
    rx.clearRect(0, 0, 264, 140); rx.fillStyle = 'rgb(10 14 20 / .6)'; rx.fillRect(0, 0, 264, 140); rx.strokeStyle = 'rgb(243 239 228 / .55)'; rx.lineWidth = 2; const X = (x) => 132 + x * 6.1, Y = (z) => 70 + z * 6.1; rx.strokeRect(X(-20), Y(-10), 244, 122); rx.beginPath(); rx.moveTo(132, 9); rx.lineTo(132, 131); rx.moveTo(150, 70); rx.arc(132, 70, 18, 0, 7); rx.stroke();
    for (const a of M.actors) { rx.fillStyle = a.team ? '#7fb0ff' : '#ff4a5e'; rx.beginPath(); rx.arc(X(a.x), Y(a.z), 6, 0, 7); rx.fill(); if (a === M.me) { rx.strokeStyle = '#ffd95a'; rx.lineWidth = 3; rx.stroke(); } } rx.fillStyle = '#fff'; rx.beginPath(); rx.arc(X(M.ball.x), Y(M.ball.z), 4, 0, 7); rx.fill();
  }

  // ---------- frame ----------
  const dbg = $('debug'); dbg.hidden = !qs.has('debug'); let last = performance.now(), acc = 0, fr = [], dbT = 0, T0 = 0; const P = { x: 0, y: 0, z: 0 };
  function frame(now) {
    requestAnimationFrame(frame); const ms = now - last; last = now; const dt = Math.min(0.1, Math.max(0, ms / 1000)); T0 += dt;
    if (running || demo) { // on a 60 Hz screen every frame gets exactly one tick; other rates accumulate
      acc += Math.abs(ms - 1000 / SIM.HZ) < 1.6 ? SIM.DT : dt; let n = 0; while (acc >= SIM.DT - 1e-6 && n < SIM.MAX_CATCHUP) { tick(performance.now()); acc = Math.max(0, acc - SIM.DT); n++; } if (n === SIM.MAX_CATCHUP) acc = 0; G.adapt(ms); }
    const k = !(running || demo) || acc < 1e-4 ? 1 : clamp(acc / SIM.DT, 0, 1), // no leftover time: show the newest tick, one frame sooner
       b = M.ball; P.x = lerp(prev.b.x, b.x, k); P.y = lerp(prev.b.y, b.y, k); P.z = lerp(prev.b.z, b.z, k); A.ball.position.set(P.x, P.y, P.z); A.ball.quaternion.copy(qA).slerp(qB, k);
    U.uBall.value.set(P.x, P.y, P.z, BALL.R); const st = { owner: M.owner, cheer, hero: cut ? star : null, eye: camera.position };
    for (let i = M.actors.length * 2; i < 20; i++) U.uFeet.value[i].set(0, -9, 0, 0);
    for (const a of M.squads.flat()) { const f = figs[a.pid]; f.group.visible = a.on || !a.sentOff; if (a.on) off[a.pid] = null; else if (!a.sentOff) { const o = benched(a, running || demo ? dt : 0), p = prev.a[a.pid]; f.pose(o, o.x, o.z, o.face, P, dt, T0, st); f.lod(1); p.x = o.x; p.z = o.z; p.f = o.face; } }
    M.actors.forEach((a, i) => { const p = prev.a[a.pid], fig = figs[a.pid]; let df = a.face - p.f; df -= Math.round(df / (2 * Math.PI)) * 2 * Math.PI; const x = lerp(p.x, a.x, k), z = lerp(p.z, a.z, k), f = cut && a === star ? hero.f : p.f + df * k; fig.pose(a, x, z, f, P, dt, T0, st); fig.feetW.forEach((w, j) => U.uFeet.value[i * 2 + j].set(w.x, w.y, w.z, 0.085)); fig.lod(Math.hypot(x - camera.position.x, camera.position.y, z - camera.position.z) < 9 ? 0 : 1);
      if (a === M.me && !demo) { ring.position.set(x, 0.012, z); ringU.uAng.value = it.mag > 0.1 ? it.ang : f; ringU.uStick.value = it.mag; const L = a.lock, g = it.gauge; ringU.uP.value = L && !L.done ? (L.tap ? 0.25 : L.power) : g && M.owner === a ? g.power : -1; const kind = L ? L.kind : g?.kind ?? ''; ringU.uC.value.set(kind.startsWith('stun') ? '#a040ff' : kind === 'finesse' ? '#35d0ff' : ringU.uP.value > 0.82 ? '#ff4a2a' : '#ffc93c'); ringU.uCone.value += ((a.guarding && it.matchup ? 1 : 0) - ringU.uCone.value) * 0.25; if (ringU.uCone.value > 0.05) ringU.uAng.value = f; ringU.uHit.value = M.inCone(a) ? 1 : 0; } });
    const m2 = M.receiver && M.receiver !== M.me ? M.receiver : null; mark.visible = !!m2 && !demo; if (m2) mark.position.set(m2.x, 0.011, m2.z); U.uCheer.value += ((cheer >= 0 ? 1 : 0.02) - U.uCheer.value) * Math.min(1, dt * 4);
    moveCam(dt, P.x, P.z, T0); ring.visible = !demo && !cut; $('hud').classList.toggle('cut', cut > 0); if (running) hud(); G.render(T0);
    if (!dbg.hidden) { fr.push(ms); dbT += dt; if (dbT > 0.5) { const s = [...fr].sort((p, q) => p - q), l = bind.latency(); dbg.textContent = `frame  ${(fr.reduce((p, q) => p + q, 0) / fr.length).toFixed(1)} ms avg, ${s[Math.floor(s.length * 0.95)].toFixed(1)} ms p95\nscale  ${G.stats.scale}  tier ${tier}\ndraws  ${G.stats.calls}  tris ${(G.stats.tris / 1000).toFixed(0)}k\ninput  ${l.n ? `${l.avg.toFixed(1)} ms avg, ${l.max.toFixed(1)} max` : '-'} (event to tick)\nball   ${Math.hypot(b.vx, b.vy, b.vz).toFixed(1)} m/s  ${M.state}`; fr = []; dbT = 0; } }
  }
  addEventListener('resize', G.resize); G.resize(); save(); save(); cam.d = 25.5 * clamp(1.9 / camera.aspect, 1, 2.1);
  globalThis.futsal = { get M() { return M; }, core, G, cam, A, tick, figs, set running(v) { running = v; } }; // for the console and the browser checks
  figs.forEach((f) => f.lod(0)); moveCam(0.016, 0, 0, 0); G.render(0); // compile the close-up shaders now, not at the first goal
  const go = $('go'); go.disabled = false; setGo('Kick off');
  go.addEventListener('click', () => { startAudio(); $('start').hidden = true; $('hud').hidden = false; core.reset(); if (demo || M.state === 'end') { demo = false; $('result').hidden = true; M = fresh(form); M.bench.auto[0] = $('auto').checked; cheer = -1; seats(); score(); save(); save(); } running = true; acc = 0; setGo('Back to the match'); document.documentElement.requestFullscreen && coarse && document.documentElement.requestFullscreen().then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); });
  const pause = () => { if (!running || M.state === 'end') return; pick = null; lineup(); running = false; core.reset(); $('start').hidden = false; go.focus(); }; $('help').addEventListener('click', pause); addEventListener('keydown', (e) => { if (e.key === 'Escape') pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); setAsleep(document.hidden); }); lineup();
  const paintMute = () => { $('mute').textContent = $('mute').getAttribute('aria-pressed') === 'true' ? tr('Sound off') : tr('Sound on'); }; paintMute();
  $('mute').addEventListener('click', (e) => { const m = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', m); paintMute(); setMuted(m); });
  I18N.onChange(() => { pick = null; mode = ''; clockS = -1; paintForms(); paintMute(); lineup(); score(); if (!$('result').hidden) paintResult(); });
  requestAnimationFrame((t) => { last = t; frame(t); });
}
boot();
