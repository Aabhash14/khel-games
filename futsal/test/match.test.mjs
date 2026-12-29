import test from 'node:test'; import assert from 'node:assert/strict';
import { Match } from '../js/match.js'; import { InputCore } from '../js/input.js'; import { locomote, newActor, speedOf } from '../js/players.js';
// A scripted thumb: runs at goal, passes, shoots, jockeys. Purely a function of the tick, so it replays.
function play(seed, secs, look) {
  const m = new Match(seed), c = new InputCore(), n = {};
  for (let i = 0; i < secs * 60; i++) {
    const a = m.me; if (i % 6 === 0) { const x = m.attacking ? 20 - a.x : m.ball.x - a.x, y = m.attacking ? -a.z + Math.sin(i / 50) * 5 : m.ball.z - a.z, d = Math.hypot(x, y) || 1; c.stick(x / d, y / d); }
    if (m.owner === a && i % 70 === 0) { const s = a.x > 9 ? 'C' : 'A'; c.down(s); if (i % 3 === 0) c.drag(s, 0, i % 2 ? 40 : -40); } if (i % 70 === 25) { c.up('A'); c.up('C'); }
    if (i % 200 === 100) c.down('D'); if (i % 200 === 160) c.up('D'); if (!m.attacking && i % 90 === 40) c.down(i % 180 < 90 ? 'A' : 'C');
    const it = c.step({ attacking: m.attacking, face: a.face, lock: a.lock && !a.lock.done ? a.lock.dir : null }); m.step(it, c); for (const e of m.fx) n[e.type] = (n[e.type] || 0) + 1; look?.(m, i);
  }
  return { m, n };
}
const hash = (m) => JSON.stringify([m.ball, m.score, m.actors.map((a) => [a.x, a.z, a.face])]);
test('ten minutes across five seeds: everything stays finite, both sides score, play never stalls', () => {
  const all = {}, goals = [0, 0];
  for (let s = 1; s <= 5; s++) { let still = 0, lx = 0; const { m, n } = play(s, 120, (m, i) => { assert.ok([m.ball.x, m.ball.y, m.ball.z, ...m.actors.flatMap((a) => [a.x, a.z, a.vx, a.face])].every(Number.isFinite), `tick ${i}`); still = Math.abs(m.ball.x - lx) < 1e-3 ? still + 1 : 0; lx = m.ball.x; assert.ok(still < 600, `stalled at tick ${i}: ${m.state} ${m.ball.x} ${m.ball.z}`); }); for (const k in n) all[k] = (all[k] || 0) + n[k]; goals[0] += m.score[0]; goals[1] += m.score[1]; }
  console.log('events', JSON.stringify(all), 'goals', goals); assert.ok(goals[0] > 0 && goals[1] > 0); assert.ok(all.save > 0 && all.kick > 50);
});
test('same seed and inputs replay exactly', () => assert.equal(hash(play(7, 60).m), hash(play(7, 60).m)));
test('no instant 180: a sprinter must brake first', () => {
  const a = newActor(0, 0, false); a.x = -15; for (let i = 0; i < 120; i++) locomote(a, 1, 0, { dash: true }); const v = speedOf(a), x = a.x; assert.ok(v > 6.5, `${v}`);
  let t = 0; while (a.vx > 0) { locomote(a, -1, 0, { dash: true }); t++; } assert.ok(t > 20 && t < 60, `turned after ${t} ticks`); assert.ok(a.x - x > 1);
});
test('sprint turning circle is wider than the jog one', () => { const r = (d) => { const a = newActor(0, 0, false); for (let i = 0; i < 120; i++) locomote(a, 1, 0, { dash: d }); a.x = a.z = 0; let n = 0; const f0 = Math.atan2(a.vz, a.vx); while (Math.atan2(a.vz, a.vx) - f0 < 1.3 && n++ < 200) locomote(a, 0, 1, { dash: d }); return a.x; }; assert.ok(r(true) > r(false) * 1.4, `${r(true)} ${r(false)}`); });
test('dribbling at a jog and at a sprint keeps the ball', () => { for (const dash of [false, true]) { const m = new Match(3); m.actors.forEach((a) => { if (a !== m.me) a.z = 9.5; }); for (const a of m.actors) if (a.team === 1) a.stun = 99; const c = new InputCore(); if (dash) c.down('D'); for (let i = 0; i < 130; i++) { const t = i / 40; c.stick(Math.cos(t), Math.sin(t)); m.step(c.step({ attacking: true, face: m.me.face }), c); } assert.equal(m.owner, m.me, dash ? 'sprint' : 'jog'); } });
