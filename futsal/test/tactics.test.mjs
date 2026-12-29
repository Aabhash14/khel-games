import test from 'node:test'; import assert from 'node:assert/strict';
import { Match } from '../js/match.js'; import { InputCore } from '../js/input.js'; import { FORMATIONS, assign, newTeam, lane, slotPos } from '../js/tactics.js';
const idle = new InputCore().step({ attacking: true });
function run(form, seed, secs, look) { const m = new Match(seed, form); m.auto = true; for (let i = 0; i < secs * 60; i++) { m.step(idle, null); look?.(m, i); } return m; }
test('ten players, one role each, and a keeper per side', () => { const m = new Match(1); assert.equal(m.actors.length, 10); for (const t of [0, 1]) assert.deepEqual(m.team(t).map((a) => a.role), ['pivot', 'alaL', 'alaR', 'fixo', 'gk']); });
test('slots: every man gets a different one, and all are on the court', () => {
  const m = new Match(1); for (const f in FORMATIONS) for (const side of ['attack', 'defend']) for (const t of [0, 1]) for (const [x, z] of [[-19, -9], [0, 0], [19, 9], [12, -8]]) { const T = newTeam(t, f), P = assign(T, side, m.field(t), { x, z }, null); assert.equal(new Set(T.slot).size, 4); for (const p of P) assert.ok(Math.abs(p.x) <= 18 && Math.abs(p.z) <= 9.01); }
});
test('left is left for both teams', () => { const b = { x: 0, z: 0 }; assert.ok(slotPos(newTeam(0), 'attack', 1, b).z < -5); assert.ok(slotPos(newTeam(1), 'attack', 1, b).z > 5); });
test('a rotation: when the ala has gone past the pivot in a 4-0, they trade slots', () => { const m = new Match(1), T = newTeam(0, '4-0'), men = m.field(0); men.forEach((a, i) => { const p = slotPos(T, 'attack', i, m.ball); a.x = p.x; a.z = p.z; }); assign(T, 'attack', men, m.ball, null); assert.deepEqual(T.slot, [0, 1, 2, 3]); [men[0].x, men[1].x] = [men[1].x, men[0].x]; [men[0].z, men[1].z] = [men[1].z, men[0].z]; assign(T, 'attack', men, m.ball, null); assert.deepEqual(T.slot, [1, 0, 2, 3]); });
test('a defender on the line closes the passing lane', () => { assert.ok(lane(0, 0, 10, 0, [{ x: 5, z: 0.2 }]) < 0.3); assert.ok(lane(0, 0, 10, 0, [{ x: 5, z: 3 }]) > 2); });
for (const f of Object.keys(FORMATIONS)) test(`computer v computer, ${f}: shape, passing, goals`, () => {
  const n = { pivot: 0, alaL: 0, alaR: 0, fixo: 0 }; let k = 0, gap = 0, crowd = 0, wide = 0, goals = 0, pass = 0, ok = 0, shots = 0, saves = 0, live = null, still = 0, lx = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) goals += run(f, seed, 90, (m, i) => {
    assert.ok(Number.isFinite(m.ball.x)); still = Math.abs(m.ball.x - lx) < 1e-3 ? still + 1 : 0; lx = m.ball.x; assert.ok(still < 420, `stalled ${m.state}`);
    for (const e of m.fx) { if (e.type === 'kick' && e.team === 0) { if (/shoot|finesse/i.test(e.kind)) { shots++; live = null; } else { pass++; live = m.last; } } if (e.type === 'save') saves++; } if (live && m.owner && m.owner !== live) { if (m.owner.team === 0) ok++; live = null; }
    if (m.state !== 'play' || i % 10 || m.owner?.team !== 0) return; const l = m.field(0); if (l.length < 4) return; k++; for (const a of l) n[a.role] += a.x; let g = 0; for (let p = 0; p < 4; p++) for (let q = p + 1; q < 4; q++) { const d = Math.hypot(l[p].x - l[q].x, l[p].z - l[q].z); g += d / 6; if (d < 1.5) crowd++; } gap += g; wide += Math.max(...l.map((a) => a.z)) - Math.min(...l.map((a) => a.z)); }).score.reduce((a, b) => a + b);
  for (const r in n) n[r] = +(n[r] / k).toFixed(1); console.log(f, JSON.stringify(n), 'gap', (gap / k).toFixed(1), 'width', (wide / k).toFixed(1), 'crowded', (crowd / k).toFixed(2), `possession samples ${k}, passes ${pass}, completed ${Math.round(ok / pass * 100)}%, shots ${shots}, saves(both) ${saves}, goals(both) ${goals} in 9 min`);
  assert.ok(k > 300); assert.ok(gap / k > 5.5, 'players keep apart'); assert.ok(crowd / k < 0.3, 'nobody bunches'); assert.ok(wide / k > 8, 'the court is used'); assert.ok(ok / pass > 0.6, 'passes find a team-mate'); assert.ok(goals > 0);
  if (f === '1-2-1') assert.ok(n.pivot > n.alaL && n.pivot > n.alaR && n.fixo < n.alaL && n.fixo < n.alaR, 'pivot highest, fixo deepest');
});
