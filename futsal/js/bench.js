// Eight players a side, five on the court. Fitness, rolling substitutions through the zone, and playing a man short after a red card.
import { COURT as C, RULES as R, FITNESS as F, MOVE } from './constants.js';
const HW = C.W / 2;
export class Bench {
  constructor(m, squads) { this.m = m; this.squads = squads; this.moves = []; this.short = [[], []]; this.auto = [true, true]; this.due = 0; }
  spare(t) { return this.squads[t].filter((a) => !a.on && !a.sentOff && !this.moves.some((q) => q.inn === a)); }
  zone(t) { return { x: -this.m.teams[t].att * (C.SUB_ZONE * 1.5), z: -HW }; } // the middle of the team's own zone, far touchline
  // Ask for a change. It happens while play goes on, as soon as the player going off has not got the ball.
  request(out, inn) {
    const t = out.team; if (inn.team !== t || !out.on || out.gk || inn.on || inn.sentOff || this.moves.some((q) => q.out === out || q.inn === inn)) return false; this.moves.push({ out, inn }); return true;
  }
  put(inn, spot, at) { // take over a place in the team
    Object.assign(inn, { on: true, idx: spot.idx, role: spot.role, side: spot.side, att: spot.att, home: spot.home, vx: 0, vz: 0, lock: null, skill: null, run: null, spot: null, stun: 0, down: 0, noTake: 0.3, think: 0, plant: 0, stam: 1, guarding: false, leaving: false, ...at });
  }
  swap(q, at) { const { out, inn } = q; this.put(inn, out, at); out.on = out.leaving = false; out.vx = out.vz = 0; out.jockey = 0; this.moves.splice(this.moves.indexOf(q), 1); this.m.lineup(); this.m.emit('sub', { team: out.team, out, inn }); }
  flush() { for (const q of [...this.moves]) this.swap(q, { x: q.out.x, z: q.out.z }); } // at a kick-off there is time to do it at once
  sendOff(a) {
    const m = this.m, t = a.team, q = this.moves.find((k) => k.out === a); if (q) this.moves.splice(this.moves.indexOf(q), 1); a.on = a.leaving = false; a.vx = a.vz = 0; this.short[t].push({ t: R.SHORT * m.ref.HALF, idx: a.idx, role: a.role, side: a.side, att: a.att, home: a.home }); m.lineup();
    return m.team(t).length >= R.MIN_MEN;
  }
  conceded(t) { if (this.short[t].length && this.m.team(t).length < this.m.team(1 - t).length) this.short[t][0].t = 0; } // a goal ends the punishment
  tick(dt) {
    const m = this.m; if (m.state === 'play') for (const l of this.squads) for (const a of l) { // tiredness that a breather does not cure
      if (a.on) { if (!a.gk) a.fit = Math.max(0.1, a.fit - Math.pow(Math.hypot(a.vx, a.vz) / MOVE.JOG, 1.4) * F.DRAIN / m.ref.HALF * dt); } else a.fit = Math.min(1, a.fit + F.REST / m.ref.HALF * dt); a.cap = 0.35 + 0.65 * a.fit;
    }
    for (const t of [0, 1]) { const s = this.short[t][0]; if (!s) continue; if (m.state === 'play') s.t -= dt; if (s.t <= 0 && m.state === 'play') { this.short[t].shift(); const inn = this.spare(t).sort((a, b) => b.fit - a.fit)[0]; if (inn) { s.att = m.teams[t].att; this.put(inn, s, this.zone(t)); m.lineup(); m.emit('back', { team: t, inn }); } } }
    for (const q of [...this.moves]) { const a = q.out; if (!a.on) continue; if (!a.leaving) { if (m.state !== 'play' || m.owner === a || a.lock || m.receiver === a) continue; if (m.me === a && !m.auto) { m.switchTo(0, 0); if (m.me === a) continue; } a.leaving = true; m.lineup(); } if (Math.abs(a.z) > HW + 0.4) this.swap(q, { x: a.x - m.teams[a.team].att * 0.9, z: a.z }); }
    if (m.state === 'play' && --this.due <= 0) { this.due = 60; for (const t of [0, 1]) if (this.auto[t] || m.auto) this.coach(t); }
  }
  coach(t) { // one change at a time, when we have the ball: the most tired player for the freshest, preferably of the same role
    const m = this.m; if (m.owner?.team !== t || this.short[t].length || this.moves.some((q) => q.out.team === t)) return; const out = m.field(t).filter((a) => a !== m.owner && (m.auto || a !== m.me)).sort((a, b) => a.fit - b.fit)[0]; if (!out || out.fit > F.SUB_AT) return;
    const inn = this.spare(t).map((a) => [a, a.fit + (a.prefer === out.role ? 0.15 : 0)]).sort((a, b) => b[1] - a[1])[0]?.[0]; if (inn && inn.fit > out.fit + F.SUB_GAIN) this.request(out, inn);
  }
}
