// Team shape and decisions. A formation is four slots that move with the ball; players are matched to slots, so rotations happen by themselves
// when somebody runs. Each role then has its own behaviour tree. No renderer, no Math.random: the match passes its seeded generator.
import { COURT as C, TACTICS as K, DEFEND as F, SKILL } from './constants.js';
import { locomote, startKick, startSkill, dist } from './players.js';
import { ballSpeed } from './ball.js';
import { angDiff } from './input.js';

const HL = C.L / 2, HW = C.W / 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const ROLES = ['pivot', 'alaL', 'alaR', 'fixo', 'gk']; // by squad index
export const ROLE_NAME = { pivot: 'Pivot', alaL: 'Ala', alaR: 'Ala', fixo: 'Fixo', gk: 'Goalkeeper' };

// Everything is in the team's own frame: u towards the rival goal, w to the right. A slot sits at ball.u + u, w + k * ball.w.
// `like` lists the roles that belong there; anyone else pays a price to take it, which is what makes a formation rigid or fluid.
const s = (u, w, k, ...like) => ({ u, w, k, like });
export const FORMATIONS = {
  '1-2-1': { name: 'Diamond', swap: 3.2,
    kick: [[-3.4, 0], [-5, -6], [-5, 6], [-10, 0]],
    attack: [s(8, 0, -0.35, 'pivot'), s(1, -7.2, 0.1, 'alaL'), s(1, 7.2, 0.1, 'alaR'), s(-6.5, 0, 0.35, 'fixo')],
    defend: [s(-1.8, 0, 0.8, 'pivot'), s(-4.6, -4, 0.5, 'alaL'), s(-4.6, 4, 0.5, 'alaR'), s(-8, 0, 0.45, 'fixo')] },
  '2-2': { name: 'Box', swap: 2.4,
    kick: [[-3.4, 3], [-4, -4], [-10, 3.6], [-10, -3.6]],
    attack: [s(6.5, 5.6, 0.1, 'pivot', 'alaR'), s(6.5, -5.6, 0.1, 'alaL', 'pivot'), s(-4.5, 3.8, 0.35, 'alaR', 'fixo'), s(-4.5, -3.8, 0.35, 'fixo', 'alaL')],
    defend: [s(-2.2, 2.8, 0.6, 'pivot', 'alaR'), s(-2.2, -2.8, 0.6, 'alaL', 'pivot'), s(-6.8, 2.6, 0.45, 'alaR', 'fixo'), s(-6.8, -2.6, 0.45, 'fixo', 'alaL')] },
  '4-0': { name: 'Four in line', swap: 0, // nobody owns a slot: whoever is nearest fills it
    kick: [[-3.4, 2], [-5, -7], [-5, 7], [-8, -2]],
    attack: [s(-2.4, 2.7, 0.15), s(1.8, -7.8, 0.05), s(1.8, 7.8, 0.05), s(-2.4, -2.7, 0.15)],
    defend: [s(-2.6, 1.9, 0.7), s(-4.2, -5.2, 0.45), s(-4.2, 5.2, 0.45), s(-4.8, -1.9, 0.6)] },
};
const PERMS = []; (function walk(a, r) { if (!r.length) PERMS.push(a); r.forEach((x, i) => walk([...a, x], r.filter((_, j) => j !== i))); })([], [0, 1, 2, 3]);

export const newTeam = (t, form = '1-2-1') => ({ t, att: t ? -1 : 1, form, slot: [0, 1, 2, 3], due: 0, presser: null, marks: [], phase: '' });

// closest any rival comes to the line of a pass; far along the pass they have longer to step in
export function lane(ax, az, bx, bz, foes) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1; let m = 9;
  for (const f of foes) { const t = ((f.x - ax) * dx + (f.z - az) * dz) / L; if (t < 0.04 || t > 1.05) continue; const d = Math.hypot(ax + dx * t - f.x, az + dz * t - f.z) - t * Math.sqrt(L) * 0.045; if (d < m) m = d; }
  return m;
}
const nearest = (l, p) => { let b = null, d = 1e9; for (const a of l) { const q = dist(a, p); if (q < d) { d = q; b = a; } } return [b, d]; };

// ---------- shape ----------
export function slotPos(T, side, i, ball) {
  const q = FORMATIONS[T.form][side][i], bu = ball.x * T.att, bw = ball.z * T.att, lo = side === 'attack' ? -HL + 3 : -HL + 2.6, hi = side === 'attack' ? HL - 3.4 : HL - 6;
  const u = clamp(bu + q.u, lo, hi), w = clamp(q.w + q.k * bw, -HW + 1, HW - 1); return { x: u * T.att, z: w * T.att };
}
export function assign(T, side, men, ball, carrier) { // cheapest of the 24 ways to share out four slots. A man short, the highest slots go empty.
  const f = FORMATIONS[T.form], pos = f[side].map((_, i) => slotPos(T, side, i, ball)); let best = null, bc = 1e9;
  const cost = men.map((a, i) => pos.map((p, j) => { const like = f[side][j].like, r = like.length ? (like.includes(a.role) ? (like[0] === a.role ? 0 : f.swap * 0.4) : f.swap) : 0; return dist(a, p) * (a === carrier ? 2.5 : 1) + r - (T.slot[i] === j ? 1.6 : 0); })); while (cost.length < 4) cost.push(f[side].map((q) => -q.u * 4));
  for (const P of PERMS) { const c = cost[0][P[0]] + cost[1][P[1]] + cost[2][P[2]] + cost[3][P[3]]; if (c < bc) { bc = c; best = P; } } T.slot = best; return pos;
}
// Runs once a tick for each team, before its players think.
export function plan(m, T) {
  const men = m.field(T.t), foes = m.field(1 - T.t), o = m.owner, ours = o ? o.team === T.t : m.last?.team === T.t, phase = ours ? 'attack' : 'defend'; T.due--; T.foes = foes;
  if (T.phase !== phase) { T.phase = phase; T.due = 0; if (!ours) for (const a of men) a.run = null; }
  if (T.due <= 0) { T.due = 18; T.pos = assign(T, phase, men, m.ball, ours ? o : null); } else T.pos = T.pos.map((_, i) => slotPos(T, phase, i, m.ball));
  men.forEach((a, i) => { a.home = T.pos[T.slot[i]]; });
  if (!ours || !o) { // who goes to the ball: time to reach it, with a bonus for whoever is already going so two do not swap back and forth
    let b = null, s2 = 1e9; for (const a of men) { if (a.stun > 0.2 || m.ref.barred(a)) continue; const t = dist(a, m.ball) - (T.presser === a ? 1 : 0); if (t < s2) { s2 = t; b = a; } } T.presser = b;
    const left = foes.filter((f) => f !== o), men2 = men.filter((a) => a !== b); T.marks = []; // everyone else takes a rival, most dangerous first
    left.sort((p, q) => (q.x - p.x) * -T.att); for (const f of left) { if (!men2.length) break; const [a] = nearest(men2, f); T.marks.push([a, f]); men2.splice(men2.indexOf(a), 1); }
  }
}
// The computer coach: chase with a fluid four, protect a lead with a box, otherwise the diamond.
export const coach = (diff) => (diff < 0 ? '4-0' : diff > 0 ? '2-2' : '1-2-1');

// Pass and move. The passer's next job depends on the formation and on who gave it to whom.
export function onPass(m, T, a, to) {
  if (a.gk || !to || to.gk) return; const b = m.ball, u = a.x * T.att, w = a.z * T.att, side = Math.sign(w) || a.side, run = (ru, rw, t) => { a.run = { x: clamp(ru, -HL + 3, HL - 1.6) * T.att, z: clamp(rw, -HW + 1, HW - 1) * T.att, t }; };
  if (T.form === '1-2-1') { if (to.role === 'pivot' && a.role !== 'fixo') run(HL - 2, -side * 1.6, 2.4); else if (a.role === 'pivot') run(HL - 2.4, side * 1.8, 1.8); else if (a.role !== 'fixo' && u < 4) run(u + 9, side * 7.4, 1.8); } // wall pass to the back post; spin off the marker; down the line
  else if (T.form === '2-2') { if (u > b.x * T.att - 3) run(u + 5, -side * 3.5, 1.8); }
  else run(Math.min(u + 11, HL - 3), -side * 5, 2.2); // 4-0: cut through the middle, the others slide across
}

// ---------- behaviour trees: a node returns true once it has dealt with the tick ----------
const sel = (...n) => (c) => { for (const f of n) if (f(c)) return true; return false; }, seq = (...n) => (c) => { for (const f of n) if (!f(c)) return false; return true; };
const go = (c, p, opt = {}, slack = 1.1) => { const a = c.a, dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz), m = Math.min(1, d / slack); locomote(a, d > 0.2 ? dx / d * m : 0, d > 0.2 ? dz / d * m : 0, { look: Math.atan2(c.b.z - a.z, c.b.x - a.x), ...opt }); return true; };

// on the ball
const isLocked = ({ a }) => { if (!a.lock) return false; locomote(a, 0, 0); return true; };
const restart = (c) => { if (c.m.state !== 'set') return false; const { a, m, T } = c, k = m.set.kind; if (m.stateT > m.set.wait || a.lock) return true;
  const d = Math.hypot(T.att * HL - a.x, a.z), open = lane(a.x, a.z, T.att * HL, 0, c.foes); if (k === 'penalty' || k === 'ten' || (k === 'dfk' && d < 14 && m.rand() < (open > 0.7 ? 0.8 : 0.3))) return shoot(c); // over or round the wall now and then
  const p = bestPass(c, true); return pass(c, p?.to ?? c.mates.find((q) => q !== a)); };
const notYet = ({ a }) => a.think > 0;
const think = (c) => { c.a.think = 0.18 + c.m.rand() * 0.24; return true; };
const canShoot = (c) => { const { a, T, m } = c, gx = T.att * HL, d = Math.hypot(gx - a.x, a.z); if (d > K.SHOOT_R || Math.abs(a.z) > 7.5 || (a.x * T.att) > HL - 1) return false; const open = lane(a.x, a.z, gx, clamp(a.z * 0.2, -1, 1), c.foes); if (open < 0.45) return false; return m.rand() < clamp(1.3 - d / K.SHOOT_R, 0.15, 0.95) * (open > 0.9 ? 1 : 0.6) * (a.role === 'pivot' ? 1.15 : 1); };
const shoot = (c) => { const { a, T, m } = c, gx = T.att * HL, d = Math.hypot(gx - a.x, a.z), r = m.rand(); a.aim = (m.rand() * 2 - 1); startKick(a, { kind: d > 9 && r < 0.4 ? 'stunShoot' : Math.abs(a.z) > 3 && r < 0.6 ? 'finesse' : 'shoot', tap: false, power: 0.3 + m.rand() * 0.48 }, Math.atan2(-a.z, gx - a.x)); return true; };
export function bestPass(c, force) {
  const { a, T, foes } = c; let best = null; for (const p of c.mates) { if (p === a) continue; const d = dist(a, p); if (d < 2 || (p.gk && (c.m.ref.kept[a.team] || (!force && c.press > 1.8)))) continue;/* never an illegal back-pass */ const t = p.run && p.run.t > 0 ? { x: p.x + (p.run.x - p.x) * 0.45, z: p.z + (p.run.z - p.z) * 0.45, run: true } : p, L = lane(a.x, a.z, t.x, t.z, foes), open = nearest(foes, t)[1]; if (L < 0.5 && !force) continue;
    const s2 = clamp(L, 0, 2.5) * 0.9 + clamp(open, 0, 4) * 0.4 + clamp((t.x - a.x) * T.att, -8, 12) * 0.075 - Math.max(0, d - 9) * 0.09 + (p.role === 'pivot' ? 0.25 : 0) - (p.gk ? 1.4 : 0) + (t.run ? 0.35 : 0) - (p === a.gaveMe ? 0.25 : 0); if (!best || s2 > best.s) best = { to: p, s: s2, run: !!t.run, d }; } return best;
}
function pass(c, to, run) { const { a } = c; to = to ?? c.mates.find((p) => p !== a); startKick(a, { kind: run ? 'through' : 'pass', tap: true, power: 0, to }, Math.atan2(to.z - a.z, to.x - a.x)); return true; }
const passIf = (bar) => (c) => { const p = bestPass(c); if (!p) return false; const need = bar - clamp(2.6 - c.press, 0, 2) * 0.75; if (p.s < need || (c.press > 3 && c.m.rand() > 0.35)) return false; return pass(c, p.to, p.run); };
const takeOn = (c) => { const { a, m, foe, T } = c; if (a.skill || c.press > 1.7 || c.press < 0.7 || a.x * T.att < -4 || m.rand() > 0.3 || dist(a, m.ball) > SKILL.BALL_DIST) return false; const face = a.face, side = Math.sin(Math.atan2(foe.z - a.z, foe.x - a.x) - face) > 0 ? -1 : 1, name = a.stats.dribble > 79 && m.rand() < 0.35 ? 'marseille' : 'doubleTap'; if (a.stats.dribble < SKILL[name].min) return false; startSkill(a, name, name === 'marseille' ? Math.atan2(-a.z, T.att * HL - a.x) : face + side * 0.5, side, SKILL[name]); return true; };
const shield = (c) => { if (c.a.x * c.T.att < 6 || c.press > 1.5) return false; const { a, foe } = c, d = Math.hypot(a.x - foe.x, a.z - foe.z) || 1; locomote(a, (a.x - foe.x) / d * 0.5, (a.z - foe.z) / d * 0.5, { ball: true }); return true; }; // the pivot keeps the body between marker and ball
const dribbleOn = (c) => {
  const { a, T, foes } = c, gx = T.att * HL; let bx = 0, bz = 0, bs = -1e9; // look down nine headings and take the freest one that gains ground
  for (let i = -4; i <= 4; i++) { const g = Math.atan2(-a.z * 0.8, gx - a.x) + i * 0.38, dx = Math.cos(g), dz = Math.sin(g), px = a.x + dx * 3.2, pz = a.z + dz * 3.2; if (Math.abs(pz) > HW - 0.7 || Math.abs(px) > HL - 0.7) continue; const s2 = clamp(Math.min(nearest(foes, { x: px, z: pz })[1], lane(a.x, a.z, px, pz, foes) + 0.6), 0, 3.4) + dx * T.att * (a.role === 'fixo' ? 0.5 : 1.25) - Math.abs(i) * 0.06; if (s2 > bs) { bs = s2; bx = dx; bz = dz; } }
  const k = a.role === 'fixo' ? 0.72 : 0.9; locomote(a, bx * k, bz * k, { ball: true, dash: c.press > 4 && a.stam > 0.35 && a.role !== 'fixo' && a.x * T.att < 11 }); return true;
};
const thinkThen = (...n) => sel(seq(notYet, dribbleOn), seq(think, sel(...n)));
const ON = {
  pivot: sel(isLocked, restart, sel(seq(notYet, sel(shield, dribbleOn)), seq(think, sel(seq(canShoot, shoot), takeOn, passIf(2.75), shield, dribbleOn)))),
  ala: sel(isLocked, restart, thinkThen(seq(canShoot, shoot), takeOn, passIf(3.05), dribbleOn)),
  fixo: sel(isLocked, restart, thinkThen(seq(canShoot, shoot), passIf(2.35), dribbleOn)), // the fixo is last man: move it on early, never take anybody on
};
// off the ball, our side has it
const running = (c) => { const a = c.a; if (!a.run) return false; a.run.t -= 1 / 60; if (a.run.t <= 0 || dist(a, a.run) < 0.7) { a.run = null; return false; } return go(c, a.run, { dash: a.stam > 0.2 }); };
const receive = (c) => (c.m.receiver === c.a && !c.m.owner ? go(c, c.m.lead(c.a, 0.35), { dash: dist(c.a, c.b) > 6 }, 0.6) : false);
const loose = (c) => (!c.m.owner && c.T.presser === c.a && (c.m.receiver?.team !== c.a.team || !c.m.receiver.on) && (c.T.t === 1 || c.m.auto || c.m.me !== c.a) ? go(c, c.m.lead(c.a, 0.35), { dash: dist(c.a, c.b) > 2.5 }, 0.6) : false);
const lastMan = (c) => { const { a, T, b } = c; if (a.role !== 'fixo' || T.form === '4-0') return false; const cap = Math.min(a.home.x * T.att, b.x * T.att - 3); return go(c, { x: cap * T.att, z: a.home.z }, { dash: dist(a, a.home) > 7 }); }; // always behind the ball
const support = (c) => { // near the slot, but where the pass can actually reach
  const { a, b, m, foes } = c; a.spotT = (a.spotT || 0) - 1; if (!a.spot || a.spotT <= 0) { a.spotT = 14 + Math.floor(m.rand() * 8); let bs = -1e9; for (let i = 0; i < 9; i++) { const r = i ? 2.3 : 0, g = i * 0.785, p = { x: clamp(a.home.x + Math.cos(g) * r, -HL + 1.5, HL - 1.8), z: clamp(a.home.z + Math.sin(g) * r, -HW + 0.8, HW - 0.8) }, s2 = clamp(lane(b.x, b.z, p.x, p.z, foes), 0, 2) * 1.5 + clamp(nearest(foes, p)[1], 0, 3) * 0.6 - r * 0.3 - dist(a, p) * 0.1; if (s2 > bs) { bs = s2; a.spot = p; } } a.spot.dx = a.spot.x - a.home.x; a.spot.dz = a.spot.z - a.home.z; }
  const p = { x: a.home.x + a.spot.dx, z: a.home.z + a.spot.dz }, d = dist(a, p); return go(c, p, { dash: d > 6.5 && a.stam > 0.3 });
};
const OFF = sel(receive, running, loose, lastMan, support);
// they have it
const press = (c) => {
  const { a, m, T, b } = c, o = m.owner; if (!o || o.gk || T.presser !== a) return false; const mine = T.t === 0 && !m.auto, called = m.pressCall > 0;
  if (mine && dist(m.me, o) < dist(a, o) + 1.5 && !called) return false; // the user is on it
  const d = dist(a, o), g = m.guard(o, T.t, mine && !called ? 2.1 : d > 3 ? 0.6 : 1.05), opt = d < 2.6 ? { jockey: true, look: Math.atan2(o.z - a.z, o.x - a.x) } : { dash: d > 4 };
  const wary = m.ref.careful(a), back = m.ref.behind(a, o); // careful players only challenge from the front
  if ((!mine || called) && dist(a, b) < F.TACKLE_R && a.think <= 0 && !(back && (wary || m.rand() < 0.96))) { a.think = (0.7 + m.rand() * 0.9) * (wary ? 1.8 : 1); m.steal(a, mine ? 0.05 : -0.06); } return go(c, g, opt);
};
const cover = (c) => { // hold the slot, lean towards the rival being marked, and stay goal side
  const { a, m, T } = c, k = T.marks.find((q) => q[0] === a), h = a.home; let p = h; if (k) { const deep = clamp(1.25 - Math.hypot(T.att * -HL - k[1].x, k[1].z) / 24, K.MARK, 0.9), g = m.guard(k[1], T.t, 1.3); p = { x: h.x + (g.x - h.x) * deep, z: h.z + (g.z - h.z) * deep }; } return go(c, p, { dash: dist(a, p) > 5 });
};
const chase = (c) => (!c.m.owner && c.T.presser === c.a ? go(c, c.m.lead(c.a, 0.35), { dash: dist(c.a, c.b) > 2.5 }, 0.6) : false);
const DEF = sel(chase, press, cover);

export function act(m, T, a) {
  const o = m.owner; if (a.skill) return; a.think -= 1 / 60; a.guarding = false; if (m.state !== 'play' && m.state !== 'set') return locomote(a, 0, 0);
  if (a.leaving) { const z = m.bench.zone(T.t), dx = z.x - a.x, dz = z.z - 1.2 - a.z, d = Math.hypot(dx, dz) || 1; return locomote(a, dx / d, dz / d, { dash: a.stam > 0.15 }); } // off through the zone
  const foes = T.foes, [foe, press2] = nearest(foes, a), c = { m, T, a, b: m.ball, foes, foe, press: press2, mates: m.team(T.t) };
  if (o === a) ON[a.role === 'alaL' || a.role === 'alaR' ? 'ala' : a.role](c);
  else if (m.state === 'set' && m.set.solo) locomote(a, 0, 0, { look: Math.atan2(m.ball.z - a.z, m.ball.x - a.x) }); // penalty or 10 m kick: everybody waits
  else if (m.state === 'set' && o && o.team !== T.t && a.wall) go(c, a.wall, { jockey: true }, 0.4);
  else if (m.state === 'set' && o && o.team !== T.t) { const d = dist(a, m.ball) || 1; let p = a.home; if (Math.hypot(p.x - m.ball.x, p.z - m.ball.z) < 5.2) { const g = m.guard(m.ball, T.t, 5.3); p = { x: g.x, z: g.z + a.side * 0.8 }; } go(c, d < 5 ? { x: a.x + (a.x - m.ball.x) / d, z: a.z + (a.z - m.ball.z) / d } : p); }
  else (T.phase === 'attack' ? OFF : DEF)(c);
}
export function outlet(m, k) { const T = m.teams[k.team], foes = m.field(1 - k.team), p = bestPass({ a: k, T, foes, mates: m.field(k.team), press: 9, m }, true); return p.to; } // where the keeper sends it
