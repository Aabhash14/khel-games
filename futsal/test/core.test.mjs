// node --test futsal/test/
import test from 'node:test'; import assert from 'node:assert/strict';
import { newBall, stepBall, setRolling, crossX, aimStrike, passSpeed, ballSpeed, launch, HIT } from '../js/ball.js';
import { InputCore, gaugePower } from '../js/input.js';
import { BALL } from '../js/constants.js';
const run = (b, n, f) => { for (let i = 0; i < n; i++) { stepBall(b); f?.(b, i); } return b; };

test('drop from 2 m rebounds inside the futsal law range (0.50-0.65 m)', () => {
  const b = newBall(); b.y = 2 + BALL.R; let top = 0, hit = false; run(b, 90, () => { if (b.hit & HIT.FLOOR) hit = true; if (hit && b.vy >= -0.2) top = Math.max(top, b.y - BALL.R); });
  assert.ok(top > 0.5 && top < 0.65, `rebound ${top}`);
});
test('a rolling ball slows by rolling loss plus air drag, then stops', () => {
  const b = newBall(); b.x = -18; setRolling(b, 6, 0); run(b, 60); assert.ok(b.vx > 4.4 && b.vx < 5.02, `v ${b.vx}`); run(b, 600); assert.equal(ballSpeed(b), 0); assert.ok(b.x < 2);
});
test('a skidding ball ends up rolling (v = w r)', () => { const b = newBall(); b.x = -18; b.vx = 10; run(b, 60); assert.ok(Math.abs(b.vx + b.wz * BALL.R) < 0.02); });
test('Magnus: side spin bends, top spin dips', () => {
  const at = (side, top) => { const b = newBall(); b.x = 6; launch(b, 1, 0, 0.2, 22, side, top); return crossX(b, 19.5); };
  assert.ok(Math.abs(at(0, 0).z) < 1e-9); assert.ok(at(50, 0).z < -0.3 || at(50, 0).z > 0.3); assert.ok(at(0, 40).y < at(0, 0).y - 0.2);
  assert.ok(Math.abs(at(50, 0).z + at(-50, 0).z) < 1e-9, 'mirror image');
});
test('aim solver hits its target with every spin', () => {
  for (const [side, top] of [[0, 6], [52, 0], [-52, 0], [0, 34]]) for (const z of [-1.2, 0, 1.2]) {
    const b = newBall(); b.x = 9; b.z = 4; const s = aimStrike(b, 20, 1.2, z, 22, side, top), c = crossX(s, 20); assert.ok(Math.hypot(c.y - 1.2, c.z - z) < 0.08, `${side} ${top} ${z}: ${c.y} ${c.z}`);
  }
});
test('no tunnelling: hard shots at the post, bar and net at 33 m/s', () => {
  const p = newBall(); p.x = 10; p.z = 1.54; p.vx = 33; let post = false; run(p, 60, () => { post ||= !!(p.hit & HIT.POST); }); assert.ok(post); assert.ok(p.x < 20.6);
  const g = newBall(); g.x = 10; g.y = 1; g.vx = 33; g.vy = 1; let far = 0; run(g, 240, () => { far = Math.max(far, g.x); }); assert.ok(far > 20.5 && far < 21.6, `net depth ${far}`); assert.ok(g.x > 20.05 && g.x < 21.05, `rests at ${g.x}`);
});
test('ball never leaves the hall or gains energy', () => {
  for (let k = 0; k < 200; k++) { const b = newBall(), a = k * 2.399; launch(b, Math.cos(a), Math.sin(a), (k % 9) * 0.1, 33, (k % 7 - 3) * 20, (k % 5 - 2) * 20); run(b, 300, () => { assert.ok(Math.abs(b.x) < 23 && Math.abs(b.z) < 13 && b.y > 0.09 && ballSpeed(b) < 34 && Number.isFinite(b.wx)); }); }
});
test('pass weight: arrives at the requested speed', () => { const v = passSpeed(12, 5), b = newBall(); b.x = -15; setRolling(b, v, 0); while (b.x < -3) stepBall(b); assert.ok(Math.abs(b.vx - 5) < 0.4, `${b.vx}`); });
test('same start, same path', () => { const f = () => { const b = newBall(); launch(b, 0.9, 0.436, 0.3, 24, 30, 12); return JSON.stringify(run(b, 600)); }; assert.equal(f(), f()); });

const step = (c, n, o = {}) => { const ev = []; let r; for (let i = 0; i < n; i++) { r = c.step({ attacking: true, ...o }); ev.push(...r.events); } return { r, ev }; };
test('gauge curve', () => { assert.equal(gaugePower(0.1), 0); assert.equal(gaugePower(2), 1); assert.ok(gaugePower(0.5) < 0.45); assert.ok(gaugePower(0.6) > gaugePower(0.5)); });
test('tap, hold, and a tap inside a single tick', () => {
  const c = new InputCore(); c.down('A'); c.up('A'); step(c, 1); assert.deepEqual([c.buffer.kind, c.buffer.tap], ['pass', true]);
  c.take(); c.down('C'); const { r } = step(c, 40); assert.ok(r.gauge.power > 0.4 && !r.gauge.stunning); c.up('C'); step(c, 1); assert.ok(c.buffer.power > 0.4 && !c.buffer.tap);
});
test('flicks pick stunning and finesse', () => {
  for (const [s, dx, dy, k] of [['A', 0, -30, 'stunPass'], ['B', 30, 0, 'stunThrough'], ['C', 0, -30, 'stunShoot'], ['C', 0, 30, 'finesse']]) { const c = new InputCore(); c.down(s); step(c, 3); c.drag(s, dx, dy); step(c, 20); c.up(s); step(c, 1); assert.equal(c.buffer.kind, k); }
  const c = new InputCore(); c.down('C'); step(c, 30); c.drag('C', 0, 40); c.up('C'); step(c, 1); assert.equal(c.buffer.kind, 'shoot', 'a late drag is not a flick');
});
test('buffer expires after 0.2 s', () => { const c = new InputCore(); c.down('A'); c.up('A'); step(c, 11); assert.ok(c.buffer); step(c, 4); assert.equal(c.buffer, null); });
const flick = (c, x, y, o) => { c.stick(0, 0); const a = step(c, 3, o).ev; c.stick(x, y); return [...a, ...step(c, 3, o).ev]; };
test('sharp touch needs dash and two flicks', () => {
  const c = new InputCore(); c.down('D'); step(c, 1); assert.deepEqual([...flick(c, 1, 0), ...flick(c, 1, 0)].map((e) => e.type), ['sharpTouch']);
  const d = new InputCore(); assert.equal([...flick(d, 1, 0), ...flick(d, 1, 0)].length, 0);
});
test('skills: dash tap then a flick, chosen by angle to the heading', () => {
  for (const [x, y, k] of [[1, 0.3, 'soleRoll'], [0, 1, 'doubleTap'], [-1, 0, 'marseille']]) { const c = new InputCore(); step(c, 20); c.down('D'); step(c, 4); c.up('D'); const e = flick(c, x, y); assert.equal(e[0]?.skill, k); }
});
test('super cancel: dash plus a different direction during a locked kick', () => {
  const c = new InputCore(); c.stick(0, 1); step(c, 5, { lock: 0 }); c.down('D'); assert.equal(step(c, 1, { lock: 0 }).ev[0]?.type, 'superCancel');
  const d = new InputCore(); d.stick(1, 0); step(d, 5, { lock: 0 }); d.down('D'); assert.equal(step(d, 1, { lock: 0 }).ev.length, 0);
});
test('losing the ball mid-press does not fire the other action', () => {
  const c = new InputCore(); c.down('C'); step(c, 10); const { r } = step(c, 5, { attacking: false }); c.up('C'); step(c, 1, { attacking: false }); assert.equal(c.buffer, null); assert.equal(r.matchup, true, 'a held C becomes match-up');
  const d = new InputCore(); d.down('C'); step(d, 5, { attacking: false }); step(d, 2); d.up('C'); step(d, 1); assert.equal(d.buffer, null, 'winning the ball while jockeying must not shoot');
});
test('defending: call press and directional switch', () => {
  const o = { attacking: false }, c = new InputCore(); step(c, 1, o); c.down('A'); c.drag('A', 0, -40); assert.equal(step(c, 1, o).ev[0].type, 'callPress'); c.down('B'); c.drag('B', 40, 0); c.up('B'); const e = step(c, 2, o).ev; assert.equal(e.length, 1); assert.ok(e[0].dx > 0);
});
