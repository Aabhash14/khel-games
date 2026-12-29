// How a player moves, dribbles and strikes. Works on plain actor objects; the match decides who does what.
import { MOVE as M, DRIBBLE as D, KICK, BALL, COURT, GAUGE, SIM } from './constants.js';
import { setRolling, passSpeed, aimStrike, launch, copyBall } from './ball.js';
import { angDiff } from './input.js';

const DT = SIM.DT, HL = COURT.L / 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;

export function newActor(team, idx, gk, stats) {
  return { team, idx, gk, stats: { speed: 75, dribble: 75, pass: 75, shot: 75, tackle: 72, physical: 74, balance: 74, ...stats },
    x: 0, z: 0, vx: 0, vz: 0, face: team ? Math.PI : 0, att: team ? -1 : 1, stam: 1, cap: 1, fit: 1, yellow: 0, down: 0, plant: 0, jockey: 0, lean: 0, phase: 0,
    lock: null, skill: null, touch: 0, foot: 1, immune: 0, cd: 0, stun: 0, noTake: 0, boost: 0, run: null, think: 0, side: idx % 2 ? 1 : -1,
    dive: 0, diveZ: 0, react: 0, hold: 0, dash: false };
}
export const speedOf = (a) => Math.hypot(a.vx, a.vz);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// wish: direction and size 0..1. mode: 'run' turns the body with the path, 'jockey' faces `look` and strafes.
export function locomote(a, wx, wz, { dash = false, ball = false, jockey = false, look = null } = {}) {
  let s = speedOf(a); const f0 = Math.atan2(a.vz, a.vx), s0 = s; const mag = Math.min(1, Math.hypot(wx, wz)), tired = lerp(0.86, 1, clamp(a.stam * 2.5, 0, 1)) * lerp(0.92, 1, a.fit);
  a.dash = dash && mag > 0.4 && !jockey; a.jockey += ((jockey ? 1 : 0) - a.jockey) * 0.2; a.plant = Math.max(0, a.plant - DT);
  a.stam = clamp(a.stam + (a.dash ? -0.055 : mag > 0.5 ? 0.018 : 0.05) * DT, 0, a.cap);
  const top = (a.dash ? M.DASH : mag < 0.4 ? M.WALK * mag / 0.4 : lerp(M.WALK, M.JOG, (mag - 0.4) / 0.6)) * (0.8 + a.stats.speed / 375) * tired * (ball ? M.WITH_BALL : 1) * (a.boost > 0 ? D.SHARP_BOOST : 1);
  const cap = a.down > 0 ? 0.3 : a.stun > 0 ? 1.2 : a.lock ? s * 0.965 : 99; a.boost = Math.max(0, a.boost - DT);
  if (jockey || a.stun > 0) {
    const v = Math.min(M.JOCKEY, top, cap), tx = mag ? wx / mag * v : 0, tz = mag ? wz / mag * v : 0, dx = tx - a.vx, dz = tz - a.vz, d = Math.hypot(dx, dz), k = Math.min(1, M.ACCEL * DT / (d || 1));
    a.vx += dx * k; a.vz += dz * k; if (look !== null) a.face += clamp(angDiff(look, a.face), -9 * DT, 9 * DT); a.lean *= 0.85;
  } else {
    let dir = s > 0.5 ? Math.atan2(a.vz, a.vx) : a.face; let want = Math.min(top, cap), turn = 0;
    if (mag > 0) {
      const diff = angDiff(Math.atan2(wz, wx), dir);
      if (Math.abs(diff) > M.PLANT_ANGLE && s > M.PLANT_V) { want = 0; a.plant = 0.18; } // brake on the planted foot before turning back
      else { const lim = M.TURN / (1 + s / M.TURN_V) * DT; turn = clamp(diff, -lim, lim); dir += turn; want *= 1 - 0.3 * Math.min(1, Math.abs(diff)); }
    } else want = 0;
    if (want > s) s = Math.min(want, s + M.ACCEL * (a.boost > 0 ? 1.7 : 1) * Math.pow(Math.max(0.02, 1 - s / (want + 0.01)), 1 / M.DASH_CURVE) * DT); else s = Math.max(want, s - M.BRAKE * DT);
    a.vx = Math.cos(dir) * s; a.vz = Math.sin(dir) * s; a.lean += (clamp(turn / DT * s / 40, -0.45, 0.45) - a.lean) * 0.15;
    if (!a.lock && !a.skill) { const t = look !== null && mag < 0.05 ? look : dir; a.face += clamp(angDiff(t, a.face), -14 * DT, 14 * DT); }
  }
  a.turn = s0 > 1 && speedOf(a) > 1 ? clamp(angDiff(Math.atan2(a.vz, a.vx), f0) / DT, -5, 5) : 0;
  a.x = clamp(a.x + a.vx * DT, -HL - 1.6, HL + 1.6); a.z = clamp(a.z + a.vz * DT, -COURT.W / 2 - 1.6, COURT.W / 2 + 1.6);
}

// Close control is a string of separate touches on the real ball. Each one rolls it to where the player will be at the next touch.
export function dribble(a, b, wishMag) {
  const s = speedOf(a), dx = Math.cos(a.face), dz = Math.sin(a.face); a.touch -= DT;
  if (s < 0.6 && wishMag < 0.15) { // sole trap
    let vx = (a.x + dx * D.LEAD * 0.8 - b.x) * 9, vz = (a.z + dz * D.LEAD * 0.8 - b.z) * 9; const m = Math.hypot(vx, vz), k = m > 3 ? 3 / m : 1; setRolling(b, vx * k, vz * k); a.touch = 0; return;
  }
  const w = a.turn || 0, T = a.dash && Math.abs(w) < 0.8 ? D.TOUCH_DASH : D.TOUCH, off = Math.abs(angDiff(Math.atan2(b.vz, b.vx), s > 0.5 ? Math.atan2(a.vz, a.vx) : a.face));
  if (a.touch <= 0 || (off > 0.4 && a.touch < T - 0.1)) {
    if (Math.hypot(b.x - a.x, b.z - a.z) > D.KICK_REACH + 0.1) return; // it has run away; wait until the foot can reach
    const c = Math.cos(w * T * 0.5), q = Math.sin(w * T * 0.5), c2 = Math.cos(w * T), q2 = Math.sin(w * T); // play the touch into the turn
    const vx = a.vx, vz = a.vz; a.vx = vx * c - vz * q; a.vz = vx * q + vz * c; knock(a, b, a.dash ? D.LEAD_DASH : D.LEAD, T, dx * c2 - dz * q2, dx * q2 + dz * c2); a.vx = vx; a.vz = vz; a.touch = T; a.foot = -a.foot; a.tapT = 0.12;
  }
}
function knock(a, b, lead, T, dx, dz) {
  const tx = a.x + a.vx * T + dx * lead - b.x, tz = a.z + a.vz * T + dz * lead - b.z, d = Math.hypot(tx, tz) || 1, v = Math.min(12, d / T + 0.7 * T); setRolling(b, tx / d * v, tz / d * v);
}
export function sharpTouch(a, b, ang) {
  const dx = Math.cos(ang), dz = Math.sin(ang), s = Math.max(speedOf(a), 3); a.vx = dx * s; a.vz = dz * s; a.face = ang; a.boost = 0.7; a.immune = 0.1; a.sharp = D.SHARP_T;
  knock(a, b, D.SHARP_LEAD, D.SHARP_T, dx, dz); a.touch = D.SHARP_T; a.tapT = 0.16;
}

// Skill moves: the ball follows a path in the player's own frame (ahead, across) and the body follows a spin.
const PATHS = {
  soleRoll: (k, s) => [lerp(0.35, 0.45, k), s * Math.sin(k * Math.PI * 0.5) * 0.7],
  doubleTap: (k, s) => [k < 0.45 ? 0.35 : lerp(0.35, 1.05, (k - 0.45) / 0.55), s * Math.min(1, k / 0.45) * 0.75],
  marseille: (k, s) => { const t = k * Math.PI * 1.15 * s; return [0.42 * Math.cos(t), 0.42 * Math.sin(t)]; },
};
export function startSkill(a, name, ang, side, spec) {
  a.skill = { name, t: 0, dur: spec.t, side, ang, face: a.face, x: a.x, z: a.z }; a.immune = spec.immune;
}
export function runSkill(a, b) {
  const k0 = a.skill, k = Math.min(1, (k0.t += DT) / k0.dur), [f, l] = PATHS[k0.name](k, k0.side), c = Math.cos(k0.face), s = Math.sin(k0.face);
  const tx = a.x + c * f - s * l, tz = a.z + s * f + c * l; let vx = a.vx + (tx - b.x) * 16, vz = a.vz + (tz - b.z) * 16; const m = Math.hypot(vx, vz), q = m > 9 ? 9 / m : 1; setRolling(b, vx * q, vz * q);
  const side = k0.name === 'marseille' ? 0 : 2.1; // step across with the ball
  const sp = k0.name === 'marseille' ? 2.4 : 3.2; a.vx += (Math.cos(k0.face) * sp - s * k0.side * side - a.vx) * 0.16; a.vz += (Math.sin(k0.face) * sp + c * k0.side * side - a.vz) * 0.16;
  if (k0.name === 'marseille') a.face = k0.face + k0.side * k * (2 * Math.PI - Math.abs(angDiff(k0.ang, k0.face)) * 1); // a full spin, ending in the flicked direction
  a.x += a.vx * DT; a.z += a.vz * DT;
  if (k >= 1) { a.skill = null; a.face = k0.name === 'marseille' ? k0.ang : k0.face; const v = 3.4; a.vx = Math.cos(k0.ang) * v; a.vz = Math.sin(k0.ang) * v; if (k0.name !== 'marseille') a.face += clamp(angDiff(k0.ang, a.face), -1, 1); a.boost = 0.4; a.touch = 0; }
}

// ---------- kicks ----------
export function startKick(a, req, dir) {
  const K = KICK[req.kind]; a.lock = { ...req, t: 0, wind: K.wind, end: K.wind + K.follow, dir, done: false };
}
// Pick the team-mate the stick points at. Angle matters most, then distance.
export function passTarget(a, mates, dir) {
  let best = null, bs = 1.05; for (const m of mates) { if (m === a) continue; const d = dist(a, m); if (d < 1.2) continue; const s = Math.abs(angDiff(Math.atan2(m.z - a.z, m.x - a.x), dir)) + d * 0.008 + (m.gk ? 0.4 : 0); if (s < bs) { bs = s; best = m; } } return best;
}
// Applies the strike to the ball. Returns { to } for passes. `aimZ` is the stick across the goal, -1..1, or null.
export function strike(a, b, mates, aimZ, rand) {
  const { kind, tap, power, dir } = a.lock, K = KICK[kind], att = a.att, v0 = tap ? K.speed[2] : lerp(K.speed[0], K.speed[1], power);
  const slop = (st) => (rand() + rand() - 1) * (1.25 - st / 100);
  if (kind === 'shoot' || kind === 'finesse' || kind === 'stunShoot') {
    const far = b.z > 0 ? -1 : 1, z = aimZ === null || Math.abs(aimZ) < 0.15 ? far * 1.05 : clamp(aimZ * 1.5, -1.28, 1.28), p = tap ? 0.35 : power;
    const y = lerp(0.25, 1.65, Math.min(1, p / GAUGE.SWEET)) + Math.max(0, p - GAUGE.SWEET) * 6, e = (kind === 'stunShoot' ? 0.75 : kind === 'finesse' ? 0.4 : 0.55) * (0.6 + Math.abs(HL - Math.abs(b.x)) / 18);
    // spin about the vertical bends the shot back in towards the middle of the goal, spin across it makes it dip
    const side = kind === 'finesse' ? Math.sign(z) * att * K.spin : 0, top = kind === 'finesse' ? 4 : K.spin;
    copyBall(aimStrike(b, att * HL, Math.max(BALL.R, y + slop(a.stats.shot) * e), z + slop(a.stats.shot) * e * 1.4, v0, side, top), b); return { shot: true };
  }
  const through = kind === 'through' || kind === 'stunThrough', to = a.lock.to ?? passTarget(a, mates, dir); let tx, tz;
  if (to) {
    const d0 = dist(to, b), t = d0 / Math.max(v0, 7); tx = to.x + to.vx * t * 0.7; tz = to.z + to.vz * t * 0.7;
    if (through && !to.gk) { const L = tap ? 3.6 : 2 + power * 5; tx = clamp(tx + att * L, -HL + 2, HL - 2); tz = clamp(tz * 0.92, -9, 9); to.run = { x: tx, z: tz, t: 2 }; }
  } else { const L = tap ? 8 : 5 + power * 14; tx = b.x + Math.cos(dir) * L; tz = b.z + Math.sin(dir) * L; }
  let ang = Math.atan2(tz - b.z, tx - b.x) + slop(a.stats.pass) * 0.09; const d = Math.hypot(tx - b.x, tz - b.z);
  if (K.loft) { const el = 0.6, D0 = (tap ? 1 : lerp(0.8, 1.25, power)) * d * 0.82; launch(b, Math.cos(ang), Math.sin(ang), el, Math.sqrt(BALL.G * D0 / Math.sin(2 * el)) * 1.04, 0, K.spin); }
  else { const v = tap ? Math.min(Math.max(passSpeed(d, kind === 'stunPass' ? 10 : through ? 3.5 : 5), K.speed[0]), K.speed[1] + 2) : v0; setRolling(b, Math.cos(ang) * v, Math.sin(ang) * v); }
  return { to };
}
