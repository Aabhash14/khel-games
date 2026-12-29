// The playable session: 5 v 5. Owns the ball, the actors, who has possession and the score.
// The referee (rules.js) decides what is allowed and what happens next; the bench (bench.js) decides who is on.
// step(intent) advances exactly one tick. Everything random comes from the seed, so seed + inputs = the same match.
import { SIM, COURT as C, BALL, DRIBBLE as D, DEFEND as F, KEEPER as K, SKILL, MOVE, TACTICS, RULES as R, FOUL } from './constants.js';
import { newBall, stepBall, ballSpeed, crossX, passSpeed, setRolling, HIT } from './ball.js';
import { newActor, locomote, dribble, sharpTouch, startSkill, runSkill, startKick, passTarget, strike, speedOf, dist } from './players.js';
import { angDiff } from './input.js';
import { FORMATIONS, ROLES, newTeam, plan, act, onPass, outlet, coach } from './tactics.js';
import { Referee, RESTARTS, inArea } from './rules.js';
import { Bench } from './bench.js';

const DT = SIM.DT, HL = C.L / 2, HW = C.W / 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// squad order: pivot, left ala, right ala, fixo, keeper, then three on the bench (an ala, a fixo, a pivot)
const SQUAD = [
  [{ shot: 85, dribble: 80, physical: 82, balance: 83, speed: 74 }, { dribble: 87, speed: 84, pass: 79, shot: 76 }, { dribble: 82, speed: 81, pass: 81, shot: 79 }, { pass: 85, tackle: 84, physical: 80, speed: 73, dribble: 72 }, {}, { dribble: 80, speed: 83, pass: 76, shot: 75 }, { pass: 79, tackle: 80, physical: 78, speed: 74 }, { shot: 80, dribble: 76, physical: 80 }],
  [{ shot: 82, dribble: 77, physical: 81, balance: 82, speed: 72 }, { dribble: 83, speed: 82, pass: 77 }, { dribble: 80, speed: 78, pass: 78 }, { pass: 80, tackle: 80, physical: 80, speed: 72, dribble: 71 }, {}, { dribble: 78, speed: 81, pass: 75 }, { pass: 77, tackle: 78, physical: 79 }, { shot: 78, dribble: 74, physical: 79 }],
];
const PREFER = [...ROLES, 'alaL', 'fixo', 'pivot'];
export class Match {
  constructor(seed = 1, form = '1-2-1', { half } = {}) {
    this.rand = rng(seed); this.ball = newBall(); this.fx = []; this.score = [0, 0]; this.time = 0; this.tick = 0;
    this.squads = SQUAD.map((l, t) => l.map((st, i) => Object.assign(newActor(t, i, i === 4, st), { pid: t * 8 + i, on: i < 5, leaving: false, sentOff: false, prefer: PREFER[i], role: PREFER[i], home: { x: 0, z: 0 } })));
    this.ref = new Referee(this, half); this.bench = new Bench(this, this.squads); this.set = null; this.pend = null; this.autoTake = false; this.teams = [newTeam(0, form), newTeam(1)]; this.swT = 0;
    this.lineup(); this.me = this.actors[0]; this.owner = null; this.last = null; this.state = 'play'; this.stateT = 0; this.clock4 = 0; this.pressCall = 0; this.lookKick = null; this.kickoff(0);
  }
  team(t) { return this.all[t]; }
  field(t) { return this.out[t]; } // outfield players who are staying on
  lineup() { // after anybody comes on or goes off
    this.all = this.squads.map((l) => l.filter((a) => a.on).sort((a, b) => a.idx - b.idx)); this.actors = this.all.flat(); this.out = this.all.map((l) => l.filter((a) => !a.gk && !a.leaving));
    for (const T of this.teams) Object.assign(T, { slot: [0, 1, 2, 3], due: 0, presser: null, marks: [] }); for (const k of ['owner', 'receiver']) if (this[k] && !this[k].on) this[k] = null;
    if (this.me && (!this.me.on || this.me.leaving)) this.me = this.out[0].reduce((m, p) => (dist(p, this.ball) < dist(m, this.ball) ? p : m));
  }
  swapEnds() { for (const T of this.teams) T.att *= -1; for (const a of this.squads.flat()) a.att *= -1; }
  halt() { this.owner = null; this.receiver = null; this.shot = null; this.autoTake = false; for (const a of this.actors) { a.lock = a.skill = null; a.dive = 0; } }
  setFormation(t, f) { if (FORMATIONS[f]) { this.teams[t].form = f; this.teams[t].due = 0; } }
  get attacking() { if (this.state === 'goal') return this.next === 1; // still ours if we scored
    if (this.state === 'out') return this.pend.team === 0; return !this.owner ? this.last?.team === 0 : this.owner.team === 0; }
  emit(type, o) { this.fx.push({ type, ...o }); }

  kickoff(t) {
    this.halt(); this.bench.flush(); Object.assign(this.ball, newBall()); this.setFormation(1, coach(this.score[1] - this.score[0]));
    for (const a of this.actors) {
      const d = a.att, k = a.gk ? [-HL + 0.7, 0] : a === this.field(t)[0] ? [-0.45, 0] : FORMATIONS[this.teams[a.team].form].kick[a.idx];
      Object.assign(a, { vx: 0, vz: 0, lock: null, skill: null, run: null, spot: null, stun: 0, dive: 0, react: 0, hold: 0, cd: 0, noTake: 0, plant: 0, sharp: 0, think: 0, down: 0, wall: null, stam: Math.min(a.cap, a.stam + 0.3), face: d > 0 ? 0 : Math.PI, x: k[0] * d, z: k[1] * d });
    }
    this.state = 'set'; this.set = { kind: 'kickoff', team: t, x: 0, z: 0, wait: R.FREE - 0.9 }; this.stateT = R.FREE; this.take(this.field(t)[0]);
  }
  take(a) {
    if (this.ref.touched(a)) return; const mate = this.last?.team === a.team && this.last !== a; this.owner = a; this.last = a; a.touch = 0; a.run = null; this.shot = null; this.receiver = null; if (a.team === 0 && !a.gk) this.me = a; if (a.gk) { a.hold = K.HOLD; a.dive = 0; a.feet = this.state === 'play' && (mate || !inArea(a.x, a.z, -a.att)); } // no hands on a team-mate's pass, nor outside the area
  }
  loose(vx, vz, by) { this.owner = null; if (by) { this.last = by; if (this.ref.touched(by)) return; } const b = this.ball; setRolling(b, vx, vz); }

  step(it, core) {
    const b = this.ball; this.tick++; this.fx.length = 0; this.stateT -= DT; this.pressCall -= DT;
    if (this.state === 'play') this.time += DT;
    if (this.state === 'goal' && this.stateT <= 0) this.kickoff(this.next);
    if (this.state === 'out' && this.stateT <= 0) this.restart(); if (this.state === 'break' && this.stateT <= 0) this.ref.secondHalf();
    for (const a of this.actors) { a.cd -= DT; a.noTake -= DT; a.immune -= DT; a.stun -= DT; a.down = Math.max(0, a.down - DT); a.tapT = Math.max(0, (a.tapT || 0) - DT); a.sharp = Math.max(0, (a.sharp || 0) - DT); }
    if (!this.auto && !this.autoTake) this.user(it, core); // auto: the computer plays both sides
    for (const T of this.teams) plan(this, T); if (!this.auto) this.autoSwitch(it);
    for (const a of this.actors) if (this.auto || this.autoTake || a !== this.me) (a.gk ? this.keeper(a) : act(this, this.teams[a.team], a));
    for (const a of this.actors) if (a.lock) this.kick(a, it);
    this.contacts();
    const o = this.owner; if (o && !o.gk) { if (o.skill) runSkill(o, b); else if (this.state === 'set') setRolling(b, 0, 0); else if (!o.lock) dribble(o, b, o === this.me ? it.mag : 1); else if (!o.lock.done) this.setBall(o); }
    if (this.state === 'set') { this.standOff(); const t = this.owner; if (t && !t.gk) { t.x = b.x - Math.cos(t.face) * 0.45; t.z = b.z - Math.sin(t.face) * 0.45; t.vx = t.vz = 0; } } // the taker stands over the ball and turns round it
    stepBall(b);
    if (this.owner?.gk) this.carry(this.owner);
    if (b.hit & HIT.POST) this.emit('post', { v: b.hitV }); if (b.hit & HIT.FLOOR && b.hitV > 1) this.emit('bounce', { v: b.hitV }); if (b.hit & HIT.BOARD) this.emit('board', { v: b.hitV }); if (b.hit & HIT.NET && b.hitV > 2) this.emit('net', { v: b.hitV });
    this.possession(); this.lines(); this.ref.tick(DT); this.bench.tick(DT);
  }

  // ---------- user ----------
  user(it, core) {
    const a = this.me, b = this.ball, own = this.owner === a, setPlay = this.state === 'set';
    for (const e of it.events) {
      if (e.type === 'superCancel' && a.lock && !a.lock.done) { a.lock = null; a.noTake = 0; this.emit('cancel'); }
      if (e.type === 'switch') this.switchTo(e.dx, e.dz);
      if (e.type === 'callPress') { this.pressCall = 2.5; this.emit('call'); }
      if (own && !setPlay && !a.lock && !a.skill && a.stun <= 0) {
        const bd = dist(a, b);
        if (e.type === 'sharpTouch' && bd < 1.1) { sharpTouch(a, b, e.ang); this.emit('touch', { v: 6 }); }
        if (e.type === 'skill') { const S = SKILL[e.skill]; if (a.stats.dribble >= S.min && bd < SKILL.BALL_DIST) { startSkill(a, e.skill, e.ang, e.side, S); this.emit('skill', { name: e.skill }); } }
      }
    }
    if (this.me !== a) return this.user({ ...it, events: [] }, core); // switched: the new player moves on this same tick
    if (own && core?.buffer && !a.lock && !a.skill && this.state !== 'goal') { const r = core.take(); startKick(a, r, it.mag > 0.1 ? it.ang : a.face); }
    if (setPlay && own) { if (it.mag > 0.2 && !a.lock) a.face += clamp(angDiff(it.ang, a.face), -8 * DT, 8 * DT); return; }
    if (a.skill || (setPlay && this.set.solo) || (this.state !== 'play' && this.state !== 'set')) return locomote(a, 0, 0);
    let wx = it.mx, wz = it.mz, opt = { dash: it.dash, ball: own };
    if (!this.attacking && this.state === 'play') {
      const c = this.owner ?? b, d = dist(a, c);
      if (it.matchup) {
        if (it.mag < 0.1) { const g = this.guard(c, a.team, F.JOCKEY_GAP); wx = clamp((g.x - a.x) * 1.6, -1, 1); wz = clamp((g.z - a.z) * 1.6, -1, 1); }
        opt = { jockey: true, look: Math.atan2(c.z - a.z, c.x - a.x) }; a.guard = true;
        if (this.owner && dist(a, b) < F.STEAL_R) this.steal(a, 0.12);
      } else if (it.press) {
        const l = this.lead(a, 0.25), m = Math.hypot(l.x - a.x, l.z - a.z) || 1; wx = (l.x - a.x) / m + it.mx * 0.4; wz = (l.z - a.z) / m + it.mz * 0.4; opt.dash = it.dash || d > 3;
        if (this.owner && dist(a, b) < F.TACKLE_R) this.steal(a, 0);
      }
    } else if (!own && it.mag < 0.1 && this.receiver === a && this.state === 'play') { // a receiver left alone comes to the ball
      const l = this.lead(a, 0.3), m = Math.hypot(l.x - a.x, l.z - a.z); if (m > 0.25) { wx = (l.x - a.x) / m * Math.min(1, m); wz = (l.z - a.z) / m * Math.min(1, m); }
    }
    a.guarding = !!opt.jockey;
    locomote(a, wx, wz, opt);
  }
  switchTo(dx, dz) {
    const b = this.ball; let best = null, s = 1e9;
    for (const m of this.field(0)) { if (m === this.me) continue; const f = dx || dz ? Math.abs(angDiff(Math.atan2(m.z - this.me.z, m.x - this.me.x), Math.atan2(dz, dx))) * 6 + dist(m, this.me) * 0.1 : dist(m, b); if (f < s) { s = f; best = m; } }
    if (best) { this.me = best; this.emit('switch'); }
  }
  // When the ball gets away from the user's man, hand over the nearest defender. Never while a button is held.
  autoSwitch(it) {
    const c = this.owner, away = this.state === 'play' && !this.attacking && !it.press && !it.matchup; let n = this.me; if (away) for (const m of this.field(0)) if (dist(m, c ?? this.ball) < dist(n, c ?? this.ball)) n = m;
    this.swT = away && n !== this.me && dist(this.me, c ?? this.ball) - dist(n, c ?? this.ball) > TACTICS.AUTO_SWITCH ? this.swT + DT : 0; if (this.swT > TACTICS.AUTO_SWITCH_T) { this.me = n; this.swT = 0; this.emit('switch'); }
  }
  // the spot between a rival and our goal
  guard(c, team, gap) { const gx = -this.teams[team].att * HL, d = Math.hypot(gx - c.x, c.z) || 1, g = Math.min(gap, d * 0.6); return { x: c.x + (gx - c.x) / d * g, z: c.z - c.z / d * g }; }
  lead(a, max) { const b = this.ball, t = Math.min(max * 3, dist(a, b) / 6); return { x: b.x + b.vx * t * 0.8, z: b.z + b.vz * t * 0.8 }; }

  // ---------- keepers (outfield players are in tactics.js) ----------
  keeper(k) {
    const b = this.ball, o = this.owner, s = -k.att; k.dive = Math.max(0, k.dive - DT);
    if (o === k) { k.hold -= DT; k.face += clamp(angDiff(s > 0 ? Math.PI : 0, k.face), -6 * DT, 6 * DT); k.vx *= 0.8; k.vz *= 0.8; if (k.hold <= 0 && (this.state === 'play' || (this.state === 'set' && this.stateT < this.set.wait))) this.distribute(k); return; }
    if (this.state === 'set' && this.set.kind === 'penalty' && this.set.team !== k.team) { k.x = s * (HL - 0.05); k.z += clamp(Math.sin(this.tick * 0.09) * 0.5 - k.z, -DT, DT); k.vx = k.vz = 0; k.face = s > 0 ? Math.PI : 0; k.jockey = 1; return; } // on the line until it is kicked
    let tx, tz, v = K.SPEED; const coming = !o && b.vx * s > 6 && this.last?.team !== k.team && !b.net && this.state === 'play';
    if (coming) { // read the flight, wait out the reaction, then go
      const c = crossX(b, k.x, 1.2); k.react += DT;
      if (c && Math.abs(c.z) < 2.6 && c.y < 2.6 && k.react > K.REACT) { tx = k.x; tz = clamp(c.z, -1.7, 1.7); const need = Math.abs(tz - k.z); if (need > 0.45 && c.t < 0.7 && k.dive <= 0) { k.dive = 0.75; k.diveZ = Math.sign(tz - k.z); k.diveY = c.y; } v = k.dive > 0 ? K.DIVE : K.SPEED * 1.3; }
    } else k.react = 0;
    if (tx === undefined) { const c = o ?? b, gd = Math.hypot(s * HL - c.x, c.z) || 1, out = o && o.team !== k.team && gd < 8 ? Math.min(3, gd * 0.42) : clamp(gd * 0.12, 0.6, K.OUT); tx = s * HL + (c.x - s * HL) / gd * out; tz = c.z / gd * out; if (!o && Math.abs(b.x) > HL - 5 && b.x * s > 0 && ballSpeed(b) < 4 && dist(k, b) < 3.2 && !this.ref.barred(k)) { tx = b.x; tz = b.z; v = 5; } }
    const dx = tx - k.x, dz = tz - k.z, d = Math.hypot(dx, dz) || 1, w = Math.min(v, d * 9), a = (k.dive > 0 ? 45 : 22) * DT, ex = dx / d * w - k.vx, ez = dz / d * w - k.vz, e = Math.hypot(ex, ez) || 1, q = Math.min(1, a / e);
    k.vx += ex * q; k.vz += ez * q; k.x += k.vx * DT; k.z += k.vz * DT; k.jockey = 1; if (k.dive <= 0) k.face += clamp(angDiff(Math.atan2(b.z - k.z, b.x - k.x), k.face), -10 * DT, 10 * DT);
    // hands and body
    if (o || b.net || k.noTake > 0 || this.state !== 'play' || (this.ref.barred(k) && this.receiver !== k)) return; const sp = ballSpeed(b), reach = K.REACH + BALL.R + (k.dive > 0 ? 0.28 : 0), off = k.dive > 0 ? k.diveZ * 0.4 : 0;
    if (Math.abs(b.x - k.x) < 0.5 && Math.abs(b.z - k.z - off) < reach && b.y < (k.dive > 0 ? 1.95 : 2.2)) {
      if (sp < K.CATCH_V || this.last?.team === k.team) { this.take(k); if (sp > 5) this.emit('save', { v: sp }); }
      else { k.noTake = 0.3; if (this.rand() < 0.1 || this.ref.touched(k)) return; b.vx *= -0.22; b.vz = (Math.sign(b.z - k.z) || 1) * (3 + this.rand() * 3); b.vy = 1 + this.rand() * 2; b.wx = b.wy = b.wz = 0; this.last = k; this.shot = null; this.emit('save', { v: sp }); }
    }
  }
  carry(k) { const b = this.ball, c = Math.cos(k.face), s = Math.sin(k.face); if (k.feet) { b.y = BALL.R; b.vy = 0; b.net = 0; setRolling(b, k.vx + (k.x + c * 0.42 - b.x) * 9, k.vz + (k.z + s * 0.42 - b.z) * 9); return; } Object.assign(b, { x: k.x + c * 0.34, y: 1.02, z: k.z + s * 0.34, vx: k.vx, vy: 0, vz: k.vz, wx: 0, wy: 0, wz: 0, net: 0 }); }
  distribute(k) {
    const b = this.ball, to = outlet(this, k), d = dist(to, k), t = d / 9, x = to.x + to.vx * t * 0.6, z = to.z + to.vz * t * 0.6, a = Math.atan2(z - k.z, x - k.x);
    Object.assign(b, { x: k.x + Math.cos(a) * 0.5, z: k.z + Math.sin(a) * 0.5, y: BALL.R + (k.feet ? 0 : 0.15), vy: 0 }); setRolling(b, Math.cos(a) * passSpeed(d, 4.5), Math.sin(a) * passSpeed(d, 4.5)); // bowled along the floor
    k.face = a; k.noTake = 0.8; k.tapT = 0.3; this.owner = null; this.last = k; this.receiver = to; if (this.state === 'set') this.begin(k); this.ref.released(k); if (k.team === 0) this.me = to; this.emit('kick', { v: 7 });
  }

  // ---------- kicks ----------
  setBall(a) { const b = this.ball, c = Math.cos(a.lock.dir), s = Math.sin(a.lock.dir), k = Math.max(DT, a.lock.wind - a.lock.t); let vx = a.vx + (a.x + c * 0.45 - b.x) / Math.max(k, 0.07), vz = a.vz + (a.z + s * 0.45 - b.z) / Math.max(k, 0.07); const m = Math.hypot(vx, vz), q = m > 7 ? 7 / m : 1; setRolling(b, vx * q, vz * q); }
  kick(a, it) {
    const L = a.lock, b = this.ball; L.t += DT; a.face += clamp(angDiff(L.dir, a.face), -13 * DT, 13 * DT);
    if (!L.done && this.owner !== a) { a.lock = null; return; } // tackled during the wind-up
    if (!L.done && L.t >= L.wind) {
      L.done = true; if (dist(a, b) > D.KICK_REACH || b.y > 1) return; // swung at air
      const me = a === this.me && !this.auto, r = strike(a, b, this.team(a.team).filter((p) => !p.leaving), me ? (it.mag > 0.15 ? it.mz : null) : a.aim ?? 0, this.rand);
      this.owner = null; this.last = a; a.noTake = 0.35; if (this.state === 'set') this.begin(a); if (r.shot) this.ref.stats[a.team].shots++;
      this.receiver = r.to ?? null; this.shot = r.shot ? a : null; if (r.to) { r.to.gaveMe = a; onPass(this, this.teams[a.team], a, r.to); } if (r.to && a.team === 0 && !r.to.gk) this.me = r.to; this.emit('kick', { v: ballSpeed(b), kind: L.kind, team: a.team });
    }
    if (L.t >= L.end) a.lock = null;
  }

  // ---------- duels ----------
  steal(a, bonus) {
    const o = this.owner, b = this.ball; if (!o || o.gk || o.team === a.team || a.cd > 0 || a.stun > 0 || this.state !== 'play') return; a.cd = F.TACKLE_CD; a.tackleT = 0.3; a.tapT = 0.2; const ref = this.ref;
    if (o.immune > 0) { a.stun = 0.35; this.emit('beaten'); return; }
    const away = Math.abs(angDiff(Math.atan2(b.z - o.z, b.x - o.x), Math.atan2(a.z - o.z, a.x - o.x))), shield = away > 1.6 ? 0.28 : 0, slack = clamp(dist(o, b) - D.LEAD, 0, 1);
    if (this.rand() < 0.5 + bonus + (a.stats.tackle - o.stats.dribble) / 110 + slack * 0.5 - shield) { if (ref.judge(a, o, FOUL.WON)) return; const an = Math.atan2(b.z - o.z, b.x - o.x); o.stun = 0.4; o.noTake = 0.5; o.lock = null; o.skill = null; this.loose(Math.cos(a.face) * -1 + Math.cos(an) * 1.2, Math.sin(a.face) * -1 + Math.sin(an) * 1.2, a); a.noTake = 0; this.emit('tackle', { team: a.team }); }
    else if (!ref.judge(a, o, FOUL.MISS)) { a.stun = 0.28; this.emit('miss'); }
  }
  contacts() {
    const A = this.actors; for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
      const p = A[i], q = A[j], dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz), R = MOVE.RADIUS * 2; if (d >= R || d < 1e-5) continue;
      const nx = dx / d, nz = dz / d, sp = p.stats.physical + (p.gk ? 40 : 0), sq = q.stats.physical + (q.gk ? 40 : 0), k = sq / (sp + sq), push = (R - d) * 0.6; p.x -= nx * push * k; p.z -= nz * push * k; q.x += nx * push * (1 - k); q.z += nz * push * (1 - k);
      const rel = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz; if (rel > 0) { const m = rel * 0.7; p.vx -= nx * m * k; p.vz -= nz * m * k; q.vx += nx * m * (1 - k); q.vz += nz * m * (1 - k); }
      const o = this.owner === p ? p : this.owner === q ? q : null, c = o === p ? q : p; // shoulder charge: a running rival, side on
      if (o && !o.gk && c.team !== o.team && c.dash && c.cd <= 0 && o.immune <= 0 && this.state === 'play') { c.cd = 0.8; if (this.ref.judge(c, o, FOUL.CHARGE - (this.auto || c !== this.me ? 0.02 : 0))) return; if (this.rand() < 0.35 + (c.stats.physical - o.stats.balance) / 90 + rel * 0.06) { o.stun = 0.3; o.noTake = 0.4; o.lock = null; o.skill = null; this.loose(this.ball.vx * 0.5 + c.vx * 0.3, this.ball.vz * 0.5 + c.vz * 0.3, c); this.emit('charge', { team: c.team }); } }
    }
  }
  inCone(a) { const b = this.ball; return a.guarding && dist(a, b) < F.MATCHUP_R && Math.abs(angDiff(Math.atan2(b.z - a.z, b.x - a.x), a.face)) < F.MATCHUP_HALF; }
  possession() {
    const b = this.ball, o = this.owner; if (this.state !== 'play') return;
    if (o) { if (!o.gk && !(o.lock?.done) && dist(o, b) > (o.sharp > 0 ? 3.2 : D.KEEP) + (o.dash ? 0.25 : 0)) { this.owner = null; if (o === this.me) this.receiver = o; } return; }
    if (b.y > 1.1 || b.net) return; let best = null, bd = 9; const sp = ballSpeed(b);
    for (const a of this.actors) { if (a.gk || a.noTake > 0 || a.stun > 0.1 || a.leaving || (this.ref.barred(a) && (this.auto || a !== this.me))) continue; const d = dist(a, b), r = this.inCone(a) ? F.INTERCEPT_REACH : D.REACH; if (d < r && d < bd) { bd = d; best = a; } }
    if (!best) return; const rel = Math.hypot(b.vx - best.vx, b.vz - best.vz), foe = this.last && this.last.team !== best.team;
    if (rel < D.CONTROL_V && b.y < 0.75) { if (foe) this.emit(this.inCone(best) ? 'intercept' : 'win', { team: best.team }); if (sp > 4) this.emit('touch', { v: sp }); this.take(best); b.vy = 0; }
    else { best.noTake = 0.25; if (this.ref.touched(best)) return; b.vx = b.vx * -0.2 + best.vx * 0.5; b.vz = b.vz * 0.3 + (this.rand() - 0.5) * 6; b.vy = Math.abs(b.vy) * 0.3 + 1; b.wx = b.wy = b.wz = 0; this.last = best; this.shot = null; this.emit('block', { v: sp }); }
  }

  // ---------- lines and restarts ----------
  lines() {
    const b = this.ball; if (this.state === 'set') { this.clock4 = Math.max(0, this.stateT); if (this.stateT <= 0 && !this.autoTake) this.ref.late(); return; }
    if (this.state !== 'play' || this.owner?.gk) return;
    if (Math.abs(b.x) > HL + BALL.R) {
      const s = Math.sign(b.x), scorer = this.teams[0].att === s ? 0 : 1; if (!this.ref.overGoalLine(s, !!b.net)) return;
      const by = this.last?.team === scorer && !this.last.gk ? this.last : null; this.score[scorer]++; this.halt(); this.state = 'goal'; this.stateT = 4; this.next = 1 - scorer; this.scorer = by; this.ref.note('goal', by, scorer); this.bench.conceded(1 - scorer); this.emit('goal', { team: scorer, v: ballSpeed(b) });
    } else if (Math.abs(b.z) > HW + BALL.R) this.ref.overTouchLine();
  }
  begin(a) { this.ref.taken(a, this.set); this.state = 'play'; this.clock4 = 0; this.autoTake = false; for (const p of this.actors) p.wall = null; } // the restart has been played
  restart() {
    const p = this.pend; if (p.card === 'red' && p.by.on && !this.bench.sendOff(p.by)) { this.state = 'end'; this.stateT = 1e9; this.abandoned = true; this.emit('end'); return; } this.give(p);
  }
  give(p) { // put the ball down, pick the taker, set out everybody else
    const b = this.ball, { kind, team } = p, L = RESTARTS[kind], att = this.teams[team].att, goal = att * HL; for (const a of this.actors) { a.wall = null; a.down = 0; a.stun = 0; }
    this.state = 'set'; this.set = { ...p, solo: !!L.solo, wait: (L.limit ? R.LIMIT : R.FREE) - (L.solo ? 1.5 : 1.1) }; this.stateT = this.clock4 = L.limit ? R.LIMIT : R.FREE;
    if (kind === 'clear') { const k = this.team(team).find((a) => a.gk); Object.assign(k, { x: -att * (HL - 2), z: 0, vx: 0, vz: 0, face: att > 0 ? 0 : Math.PI }); this.take(k); k.hold = 1.1; this.carry(k); this.standOff(); return; }
    Object.assign(b, newBall(), { x: p.x, z: p.z }); const men = this.field(team), shot = L.solo || (kind === 'dfk' && Math.hypot(goal - p.x, p.z) < R.WALL);
    const a = men.reduce((m, q) => (shot ? q.stats.shot > m.stats.shot : dist(q, b) < dist(m, b)) ? q : m), dir = kind === 'kickin' || kind === 'corner' ? Math.atan2(-p.z, -p.x * 0.4) : Math.atan2(-p.z, goal - p.x);
    Object.assign(a, { face: dir, x: p.x - Math.cos(dir) * 0.45, z: p.z - Math.sin(dir) * 0.45, vx: 0, vz: 0, lock: null, skill: null }); this.take(a);
    if (L.solo) { // everybody else behind the ball, five metres off, outside the area
      let i = 0; for (const q of this.actors) { if (q === a || q.gk) continue; const row = i++; Object.assign(q, { x: p.x - att * (5.2 + (row % 2) * 0.9), z: clamp((row - 3) * 2.1, -HW + 1, HW - 1), vx: 0, vz: 0, face: att > 0 ? 0 : Math.PI }); }
      const k = this.team(1 - team).find((q) => q.gk); Object.assign(k, { x: att * (HL - (kind === 'penalty' ? 0.05 : 1.4)), z: 0, vx: 0, vz: 0, face: att > 0 ? Math.PI : 0 });
    } else if (shot) { // a wall of two on the line to the goal
      const g = Math.atan2(-p.z, goal - p.x); this.field(1 - team).slice().sort((m, q) => dist(m, b) - dist(q, b)).slice(0, 2).forEach((q, i) => { const s = i ? 0.34 : -0.34; q.wall = { x: p.x + Math.cos(g) * 5.15 - Math.sin(g) * s, z: p.z + Math.sin(g) * 5.15 + Math.cos(g) * s }; q.x = q.wall.x; q.z = q.wall.z; q.vx = q.vz = 0; q.face = g + Math.PI; });
    }
    this.standOff();
  }
  // Rivals keep their distance until the ball is in play, whoever is steering them.
  standOff() {
    const { kind, team } = this.set, b = this.ball, lim = kind === 'kickoff' ? R.RIVALS_KICKOFF : R.RIVALS, own = -this.teams[team].att; if (this.set.solo) return;
    for (const f of this.field(1 - team)) {
      if (kind === 'clear') { if (inArea(f.x, f.z, own)) { const s = Math.sign(f.x) || 1, z = Math.sign(f.z) * Math.min(1.5, Math.abs(f.z)), dx = HL - f.x * s, dz = f.z - z, d = Math.hypot(dx, dz) || 1; f.x = s * (HL - dx / d * 6.05); f.z = z + dz / d * 6.05; } continue; }
      let dx = f.x - b.x, dz = f.z - b.z, d = Math.hypot(dx, dz); if (d >= lim) continue; if (d < 0.2) { dx = own; dz = 0; d = 1; }
      let x = b.x + dx / d * (lim + 0.02), z = b.z + dz / d * (lim + 0.02); // pushed off the court? slide round the circle instead
      if (Math.abs(z) > HW - 0.4) { z = Math.sign(z) * (HW - 0.4); const w = Math.sqrt(Math.max(0, lim * lim - (z - b.z) ** 2)); x = b.x + (Math.sign(dx) || own) * (w + 0.02); } if (Math.abs(x) > HL - 0.4) { x = Math.sign(x) * (HL - 0.4); const w = Math.sqrt(Math.max(0, lim * lim - (x - b.x) ** 2)); z = b.z - (Math.sign(b.z) || 1) * (w + 0.02); }
      f.x = x; f.z = clamp(z, -HW + 0.4, HW - 0.4);
    }
  }
}
