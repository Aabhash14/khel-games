// The referee: the clock, two halves, restarts, the four-second rule, fouls, cards and the keeper's restrictions.
// Pure logic on top of a Match. It decides; match.js moves the ball and the players.
// A decision is one object: { kind, team, x, z, why }. kind is one of the RESTARTS below, team is the side that takes it.
import { COURT as C, RULES as R, FOUL as F } from './constants.js';
import { angDiff } from './input.js';

const HL = C.L / 2, HW = C.W / 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// goal: may it go straight in? limit: does the four-second rule apply? late: what the other side gets when it runs out.
export const RESTARTS = {
  kickoff: { goal: false, limit: false },
  kickin: { goal: false, limit: true, late: 'kickin' },
  corner: { goal: true, limit: true, late: 'clear' },
  clear: { goal: false, limit: true, late: 'ifk' },     // goal clearance: the keeper throws it out
  dfk: { goal: true, limit: true, late: 'ifk' },        // direct free kick
  ifk: { goal: false, limit: true, late: 'ifk' },       // indirect free kick
  ten: { goal: true, limit: true, late: 'ifk', solo: true }, // from the second penalty mark, no wall
  penalty: { goal: true, limit: false, solo: true },
};
// The area is two quarter circles around the posts, joined by a straight line. s is the end, -1 or 1.
export const inArea = (x, z, s) => { const d = HL - x * s; return d >= 0 && Math.hypot(d, Math.max(0, Math.abs(z) - C.GOAL_W / 2)) < C.AREA_R; };
export function toAreaLine(x, z, s) { // nearest point on the line, for an indirect free kick given inside it
  const w = Math.sign(z) * Math.min(Math.abs(z), C.GOAL_W / 2), dx = Math.max(0.01, HL - x * s), dz = z - w, d = Math.hypot(dx, dz), k = C.AREA_R / d; return { x: s * (HL - dx * k), z: w + dz * k };
}

export class Referee {
  constructor(m, half = R.HALF) { this.m = m; this.HALF = half; this.half = 1; this.fouls = [0, 0]; this.stats = [0, 1].map(() => ({ fouls: 0, yellow: 0, red: 0, shots: 0 })); this.kept = [false, false]; this.rest = null; this.held = 0; this.log = []; this.first = 0; }
  get left() { return Math.max(0, this.HALF - this.m.time); }
  note(type, a, team = a?.team) { this.log.push({ type, team, pid: a?.pid ?? null, half: this.half, t: this.m.time }); }

  // ---------- the clock ----------
  tick(dt) {
    const m = this.m; if (m.state !== 'play') { this.held = 0; return; }
    const o = m.owner; this.held = o?.gk && o.x * o.att < 0 ? this.held + dt : 0; if (this.held > R.KEEP) return this.stop({ kind: 'ifk', team: 1 - o.team, x: o.x, z: o.z, why: 'Keeper held it over 4 seconds' });
    // a shot already on its way when time runs out may still count
    if (m.time >= this.HALF && !(m.shot && !m.owner && Math.hypot(m.ball.vx, m.ball.vz) > 5 && m.time < this.HALF + 2)) this.whistle();
  }
  whistle() {
    const m = this.m; m.halt(); if (this.half === 2) { m.state = 'end'; m.stateT = 1e9; m.emit('end'); } else { m.state = 'break'; m.stateT = R.BREAK; m.emit('half'); }
  }
  secondHalf() { this.half = 2; this.m.time = 0; this.fouls = [0, 0]; this.kept = [false, false]; this.m.swapEnds(); this.m.kickoff(1 - this.first); }

  // ---------- touches ----------
  // Called for every touch in open play. Returns true when the touch was an offence and play has stopped.
  touched(a) {
    const m = this.m, r = this.rest; if (m.state !== 'play') return false;
    if (r) { if (a !== r.taker) this.rest = null; else return this.stop({ kind: 'ifk', team: 1 - a.team, x: a.x, z: a.z, why: 'Played it twice' }); }
    this.kept[1 - a.team] = false;
    if (a.gk && this.kept[a.team]) { this.kept[a.team] = false; if (a.x * a.att < 0) return this.stop({ kind: 'ifk', team: 1 - a.team, x: a.x, z: a.z, why: 'Back-pass to the keeper' }); }
    return false;
  }
  taken(a, set) { this.rest = { taker: a, team: a.team, goal: RESTARTS[set.kind].goal }; }  // a restart has been played
  released(k) { if (k.x * k.att < 0) this.kept[k.team] = true; }                           // the keeper has let go of it in the own half
  barred(a) { return this.rest?.taker === a || (a.gk && this.kept[a.team]); }              // may not touch it next

  // ---------- the lines ----------
  overGoalLine(s, inNet) { // s: which end. Returns true if it is a goal.
    const m = this.m, def = m.teams[0].att === s ? 1 : 0, z = Math.sign(m.ball.z) || 1, corner = { kind: 'corner', x: s * (HL - 0.15), z: z * (HW - 0.15) };
    if (inNet) {
      const r = this.rest; if (!r || (r.goal && r.team !== def)) return true; // no restart in flight, or one that may go straight in
      this.stop(r.team === def ? { ...corner, team: 1 - def, why: 'Own goal straight from a restart does not count' } : { kind: 'clear', team: def, why: 'No goal, nobody touched it' }, R.DEAD.foul); return false;
    }
    this.stop(m.last?.team === def ? { ...corner, team: 1 - def } : { kind: 'clear', team: def }, R.DEAD.line); return false;
  }
  overTouchLine() { const b = this.m.ball; this.stop({ kind: 'kickin', team: 1 - (this.m.last?.team ?? 1), x: clamp(b.x, -HL + 0.3, HL - 0.3), z: Math.sign(b.z) * HW }, R.DEAD.line); }

  // ---------- decisions ----------
  stop(p, t = R.DEAD.foul) {
    const m = this.m; if (p.kind === 'ifk') { const s = m.teams[p.team].att; if (inArea(p.x, p.z, s)) Object.assign(p, toAreaLine(p.x, p.z, s)); p.x = clamp(p.x, -HL + 0.4, HL - 0.4); p.z = clamp(p.z, -HW + 0.3, HW - 0.3); }
    m.halt(); m.pend = p; m.state = 'out'; m.stateT = t; this.rest = null; this.kept = [false, false]; m.emit(p.why || p.foul ? 'ref' : 'out', p); return true;
  }
  late() { // the four seconds are up
    const m = this.m, { kind, team, x, z } = m.set, L = RESTARTS[kind]; if (!L.limit) { m.autoTake = true; return; }
    const k = m.owner, at = kind === 'clear' ? toAreaLine(k.x, k.z, -k.att) : { x, z }; m.emit('late'); this.stop({ kind: L.late, team: 1 - team, ...at, why: 'Four seconds' });
  }
  behind(a, o) { return Math.abs(angDiff(Math.atan2(a.z - o.z, a.x - o.x), Math.hypot(o.vx, o.vz) > 1 ? Math.atan2(o.vz, o.vx) : o.face)) > F.BEHIND_A; }
  through(o, off) { // nobody but the keeper between this player and the goal
    const g = Math.hypot(o.att * HL - o.x, o.z); return g < F.LAST_MAN_R && Math.abs(o.z) < 6 && !this.m.field(1 - o.team).some((f) => f !== off && f.x * o.att > o.x * o.att - 0.3);
  }
  careful(a) { return this.fouls[a.team] >= R.FOULS || a.yellow > 0 || inArea(a.x, a.z, -a.att); } // booked, on five fouls, or in the own area
  // Was this challenge a foul? base is the chance for this kind of contact.
  judge(off, vic, base) {
    const m = this.m; if (m.state !== 'play') return false; const back = this.behind(off, vic), rel = Math.hypot(off.vx - vic.vx, off.vz - vic.vz); if (m.rand() > base + (back ? F.BEHIND : 0) + rel * F.SPEED) return false;
    this.foul(off, vic, (back ? 0.4 : 0) + rel * 0.07 + m.rand() * 0.5); return true;
  }
  foul(off, vic, severity = 0) {
    const m = this.m, t = off.team, s = -off.att, x = clamp(vic.x, -HL + 0.4, HL - 0.4), z = clamp(vic.z, -HW + 0.3, HW - 0.3), pen = inArea(x, z, s), clear = this.through(vic, off); this.fouls[t]++; this.stats[t].fouls++;
    let card = severity > F.RED ? 'red' : severity > F.YELLOW ? 'yellow' : null; if (clear) card = pen ? card ?? 'yellow' : 'red'; // a clear chance: red, but only yellow if it already costs a penalty
    const p = { kind: 'dfk', team: 1 - t, x, z, foul: true, by: off, on: vic, n: this.fouls[t] };
    if (pen) Object.assign(p, { kind: 'penalty', x: s * (HL - C.PENALTY), z: 0 });
    else if (this.fouls[t] > R.FOULS) { p.kind = 'ten'; const d = HL - x * s; if (!(d < C.SECOND_PENALTY && Math.abs(z) < 4)) Object.assign(p, { x: s * (HL - C.SECOND_PENALTY), z: 0 }); } // closer in, it is taken from the spot
    if (card === 'yellow') { off.yellow++; this.stats[t].yellow++; this.note('yellow', off); if (off.yellow > 1) { card = 'red'; p.second = true; } }
    if (card === 'red') { this.stats[t].red++; this.note('red', off); off.sentOff = true; }
    p.card = card; vic.down = 1.1; this.stop(p, card ? R.DEAD.card : R.DEAD.foul);
  }
}
