// Turns raw touches, keys and stick positions into game intent, one 60 Hz tick at a time.
// The recogniser is pure: it sees only what tick() is given, so a recorded input log replays exactly. The DOM part is at the bottom.
//
// Right thumb slots change meaning with possession:   attacking     defending
//                                             A       pass          press (swipe up: call a team-mate to press)
//                                             B       through ball  switch player (flick: towards that side)
//                                             C       shoot         match-up (hold)
//                                             D       dash          dash
import { INPUT as I, GAUGE as Q, SIM } from './constants.js';

const HZ = SIM.HZ, ticks = (s) => Math.round(s * HZ), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const angDiff = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };

// Seconds held -> gauge 0..1. A tap reports 0 and is handled as a tap, not as an empty gauge.
export function gaugePower(held, stunning) {
  const t = clamp((held - Q.TAP) / (stunning ? Q.STUN_FULL : Q.FULL), 0, 1);
  return Math.pow(t, stunning ? Q.STUN_CURVE : Q.CURVE);
}

export class InputCore {
  constructor() { this.reset(); }
  reset() {
    this.tick = 0; this.q = []; this.raw = { x: 0, y: 0 };
    this.btn = { A: null, B: null, C: null, D: null };
    this.rises = []; this.low = true; this.dashTap = -99; this.lastAng = 0; this.angHist = [];
    this.buffer = null; this.attacking = true; this.wasFlick = -99;
  }
  // ----- raw events, called whenever they happen; they wait for the next tick -----
  stick(x, y) { this.q.push({ k: 's', x, y }); }
  down(slot) { this.q.push({ k: 'd', slot }); }
  drag(slot, dx, dy) { this.q.push({ k: 'm', slot, dx, dy }); } // CSS px from where the press began, y down
  up(slot, cancelled = false) { this.q.push({ k: 'u', slot, cancelled }); }

  // attacking: does the user's side have the ball?  face: player heading (rad)  lock: direction of a locked kick, or null
  step({ attacking, face = 0, lock = null }) {
    const n = ++this.tick, out = { mx: 0, mz: 0, mag: 0, ang: 0, dash: false, matchup: false, press: false, gauge: null, events: [] };
    if (attacking !== this.attacking) { // a held button must not turn into the other half's action
      this.attacking = attacking; for (const s of ['A', 'B', 'C']) if (this.btn[s]) this.btn[s].dead = attacking;
      if (this.buffer) this.buffer = null;
    }
    // Presses and releases that fell inside one tick are all applied in order, so a very fast tap is never lost.
    const q = this.q; this.q = [];
    for (const e of q) {
      if (e.k === 's') { this.raw.x = e.x; this.raw.y = e.y; }
      else if (e.k === 'd') { this.btn[e.slot] = { t: n, flick: null, dead: false }; if (e.slot === 'D' && lock !== null) this.tryCancel(lock, out); }
      else if (e.k === 'm') { const b = this.btn[e.slot]; if (b && !b.flick && n - b.t <= ticks(I.FLICK_T) && Math.hypot(e.dx, e.dy) >= I.FLICK_PX) { b.flick = Math.abs(e.dy) > Math.abs(e.dx) ? (e.dy > 0 ? 'down' : 'up') : 'side'; b.fx = e.dx; b.fy = e.dy; if (!b.dead) this.onFlick(e.slot, b, out); } }
      else this.release(e.slot, e.cancelled, n, out);
    }
    this.readStick(n, face, lock, out);
    out.dash = !!this.btn.D;
    if (attacking) {
      for (const s of ['C', 'B', 'A']) { const b = this.btn[s]; if (b && !b.dead) { const g = this.kind(s, b); out.gauge = { kind: g, stunning: g.startsWith('stun'), power: gaugePower((n - b.t) / HZ, g.startsWith('stun')) }; } }
    } else {
      out.press = !!(this.btn.A && !this.btn.A.dead); out.matchup = !!(this.btn.C && !this.btn.C.dead);
    }
    if (this.buffer && n > this.buffer.until) this.buffer = null;
    return out;
  }
  kind(s, b) {
    if (s === 'A') return b.flick ? 'stunPass' : 'pass';
    if (s === 'B') return b.flick ? 'stunThrough' : 'through';
    return b.flick === 'down' ? 'finesse' : b.flick ? 'stunShoot' : 'shoot';
  }
  onFlick(s, b, out) {
    if (this.attacking) return;
    if (s === 'A' && b.flick === 'up') out.events.push({ type: 'callPress' });
    if (s === 'B') { out.events.push({ type: 'switch', dx: b.fx, dz: b.fy }); b.dead = true; }
  }
  release(s, cancelled, n, out) {
    const b = this.btn[s]; this.btn[s] = null; if (!b) return;
    if (s === 'D') { if (n - b.t <= ticks(I.DASH_TAP)) this.dashTap = n; return; }
    if (b.dead || cancelled) return;
    if (!this.attacking) { if (s === 'B') out.events.push({ type: 'switch', dx: 0, dz: 0 }); return; }
    const kind = this.kind(s, b), held = (n - b.t) / HZ, stun = kind.startsWith('stun');
    this.buffer = { kind, tap: held <= Q.TAP, power: gaugePower(held, stun), until: n + ticks(I.BUFFER) };
  }
  // The buffered kick stays until the player can play it, or it runs out.
  take() { const b = this.buffer; this.buffer = null; return b; }
  tryCancel(lock, out) {
    if (Math.hypot(this.raw.x, this.raw.y) < I.WALK || Math.abs(angDiff(Math.atan2(this.raw.y, this.raw.x), lock)) < I.CANCEL_ANGLE) return;
    this.buffer = null; out.events.push({ type: 'superCancel' });
  }
  readStick(n, face, lock, out) {
    let { x, y } = this.raw, m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; m = 1; }
    const mag = m < I.DEAD ? 0 : (m - I.DEAD) / (1 - I.DEAD), ang = m > 0 ? Math.atan2(y, x) : this.lastAng;
    out.mag = mag; out.ang = ang; if (mag > 0) { out.mx = Math.cos(ang) * mag; out.mz = Math.sin(ang) * mag; }
    // a flick is centre to edge, or a sudden change of direction at the edge
    let flick = false;
    if (m < I.STICK_LO) this.low = true;
    else if (m > I.STICK_HI) {
      if (this.low) { this.low = false; flick = true; this.rises.push(n); while (this.rises.length > 2) this.rises.shift(); }
      else { const old = this.angHist[0]; if (old !== undefined && Math.abs(angDiff(ang, old)) > I.SKILL_TURN) flick = true; }
      this.angHist.push(ang); if (this.angHist.length > 6) this.angHist.shift();
    }
    if (this.low) this.angHist.length = 0;
    if (flick) this.angHist.length = 0;
    this.lastAng = ang;
    if (this.btn.D && lock !== null && flick) this.tryCancel(lock, out);
    if (!this.attacking) return;
    if (flick && this.btn.D && this.rises.length === 2 && n - this.rises[0] <= ticks(I.DOUBLE_FLICK_T)) { out.events.push({ type: 'sharpTouch', ang }); this.rises.length = 0; }
    else if (flick && !this.btn.D && n - this.dashTap <= ticks(I.SKILL_WINDOW)) {
      const d = angDiff(ang, face), a = Math.abs(d); this.dashTap = -99;
      out.events.push({ type: 'skill', skill: a > 2.36 ? 'marseille' : a > 1.13 ? 'doubleTap' : 'soleRoll', ang, side: d < 0 ? -1 : 1 });
    }
  }
}

// ---------- browser: Pointer Events for both thumbs, plus a keyboard ----------
const KEYS = { KeyJ: 'A', KeyK: 'B', KeyL: 'C', ShiftLeft: 'D', ShiftRight: 'D' };
const DIRS = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

export function bindInput(core, { zone, stickEl, knobEl, buttons, floating = () => true, active = () => true }) {
  const lat = { sum: 0, n: 0, max: 0, wait: [] }; // event time -> the tick that used it
  const stamp = (e) => { if (lat.wait.length < 32) lat.wait.push(e.timeStamp); };
  let sid = null, ox = 0, oy = 0; const held = new Set();
  const moveStick = (e) => {
    let dx = e.clientX - ox, dy = e.clientY - oy; const d = Math.hypot(dx, dy), R = I.STICK_R;
    if (d > R) { if (floating() && d > R * 1.5) { const k = (d - R * 1.5) / d; ox += dx * k; oy += dy * k; place(); } dx *= R / d; dy *= R / d; }
    knobEl.style.transform = `translate(${dx}px, ${dy}px)`; core.stick(dx / R, dy / R);
  };
  const place = () => { stickEl.style.left = `${ox}px`; stickEl.style.top = `${oy}px`; };
  const endStick = (e) => { if (e.pointerId !== sid) return; sid = null; stickEl.classList.remove('on'); stickEl.style.left = stickEl.style.top = ''; knobEl.style.transform = ''; core.stick(0, 0); stamp(e); };
  zone.addEventListener('pointerdown', (e) => {
    if (sid !== null) return; sid = e.pointerId; zone.setPointerCapture(sid); e.preventDefault();
    if (floating()) { ox = e.clientX; oy = e.clientY; } else { const r = stickEl.getBoundingClientRect(); ox = r.left + r.width / 2; oy = r.top + r.height / 2; }
    place(); stickEl.classList.add('on'); moveStick(e); stamp(e);
  });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === sid) moveStick(e); });
  zone.addEventListener('pointerup', endStick); zone.addEventListener('pointercancel', endStick);

  for (const [slot, el] of Object.entries(buttons)) {
    let id = null, sx = 0, sy = 0;
    el.addEventListener('pointerdown', (e) => { if (id !== null) return; id = e.pointerId; el.setPointerCapture(id); sx = e.clientX; sy = e.clientY; el.classList.add('on'); core.down(slot); stamp(e); e.preventDefault(); });
    // coalesced points keep a very quick swipe from being missed
    el.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const list = e.getCoalescedEvents?.() ?? []; for (const p of list.length ? list : [e]) core.drag(slot, p.clientX - sx, p.clientY - sy); });
    const end = (c) => (e) => { if (e.pointerId !== id) return; id = null; el.classList.remove('on'); core.up(slot, c); stamp(e); };
    el.addEventListener('pointerup', end(false)); el.addEventListener('pointercancel', end(true));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  const keyStick = () => { let x = 0, y = 0; for (const c of held) if (DIRS[c]) { x += DIRS[c][0]; y += DIRS[c][1]; } const m = Math.hypot(x, y) || 1, s = held.has('AltLeft') ? 0.45 : 1; core.stick(x / m * s, y / m * s); };
  addEventListener('keydown', (e) => { // on the menu, Space and the letters belong to the page
    if (!active() || e.repeat || e.ctrlKey || e.metaKey) return; const slot = KEYS[e.code];
    if (slot) { core.down(slot); buttons[slot].classList.add('on'); if (held.has('Space')) core.drag(slot, 0, -99); else if (held.has('KeyI')) core.drag(slot, 0, 99); }
    else if (!DIRS[e.code] && !['Space', 'KeyI', 'AltLeft'].includes(e.code)) return;
    held.add(e.code); if (DIRS[e.code]) keyStick(); stamp(e); e.preventDefault();
  });
  addEventListener('keyup', (e) => { if (!held.delete(e.code)) return; const slot = KEYS[e.code]; if (slot) { core.up(slot); buttons[slot].classList.remove('on'); } else keyStick(); stamp(e); });
  const drop = () => { for (const s in buttons) { core.up(s, true); buttons[s].classList.remove('on'); } held.clear(); core.stick(0, 0); };
  addEventListener('blur', drop); document.addEventListener('visibilitychange', () => { if (document.hidden) drop(); });

  return { // call right after a tick has used the queue
    consumed(now) { for (const t of lat.wait) { const d = now - t; lat.sum += d; lat.n++; lat.max = Math.max(lat.max, d); } lat.wait.length = 0; },
    latency() { const r = { avg: lat.n ? lat.sum / lat.n : 0, max: lat.max, n: lat.n }; lat.sum = lat.n = lat.max = 0; return r; },
  };
}
