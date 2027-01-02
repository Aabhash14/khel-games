// Ring Road Race: vehicle dynamics, rivals, race rules, effects and cameras.
(function () {
  const RR = window.RR, T = window.THREE, K = RR.K, A = RR.A; if (!T) return;
  const G = RR.G = { state: 'menu', on: {}, cars: [], time: 0, cam: 0 };
  // Everything here is in real units: metres, seconds, metres a second.
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  let ren, cam, W = null, Tr = null, clock = 0, acc = 0, slow = 0, frames = 0, late = 0, dpr = 1, maxDpr = 1, demo = null, shake = 0, fov = 62;
  const input = G.input = { steer: 0, gas: 0, brake: 0, drift: 0, nitro: 0 };
  const params = new URLSearchParams(location.search);

  G.init = function (canvas) {
    ren = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    if (!ren.capabilities.isWebGL2) throw new Error('webgl2');
    ren.outputEncoding = T.sRGBEncoding; ren.toneMapping = T.ACESFilmicToneMapping; ren.shadowMap.enabled = true; ren.shadowMap.type = matchMedia('(pointer:coarse)').matches ? T.PCFSoftShadowMap : T.PCFShadowMap; /* the second is ours: see shadow.js */
    maxDpr = dpr = Math.min(window.devicePixelRatio || 1, matchMedia('(pointer:coarse)').matches ? 1.5 : 1.75);
    // graphics built into the processor: start at about a million pixels instead of finding out the slow way
    const gl = ren.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), chip = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    if (/Intel(?!.*Arc)|Radeon\(TM\) Graphics|Vega|SwiftShader|Basic Render/i.test(chip)) dpr = clamp(Math.sqrt(1.05e6 / (innerWidth * innerHeight)), 0.75, dpr);
    cam = new T.PerspectiveCamera(62, 1, 0.15, 5000); RR.worldInit(ren); addEventListener('resize', size); size(); requestAnimationFrame(frame);
  };
  function size() { ren.setPixelRatio(dpr); ren.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }

  // ---------- effects: dust and smoke, skid marks ----------
  let fx = null, sk = null, dust = null; const px = new T.Vector2();
  function makeFx(scene) {
    const n = 260, g = new T.BufferGeometry(), p = new Float32Array(n * 3).fill(-999), a = new Float32Array(n * 2), c = new Float32Array(n * 3); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('a', new T.BufferAttribute(a, 2)); g.setAttribute('color', new T.BufferAttribute(c, 3));
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: RR.glowTex() }, h: { value: 600 } }, vertexShader: 'attribute vec2 a; attribute vec3 color; varying vec4 c; uniform float h; void main(){ c = vec4(color, a.y); vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; gl_PointSize = min(h * a.x / max(.5, -v.z), h * .5); }', fragmentShader: 'varying vec4 c; uniform sampler2D t; void main(){ gl_FragColor = vec4(c.rgb, c.a * texture2D(t, gl_PointCoord).a);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}' });
    const o = new T.Points(g, m); o.frustumCulled = false; scene.add(o); fx = { g, m, p, a, c, n, k: 0, v: Array.from({ length: n }, () => ({ l: 0, L: 1, x: 0, y: 0, z: 0, s: 1, o: 0 })) };
    const M = 1400, sp = new Float32Array(M * 12), sa = new Float32Array(M * 4), idx = []; for (let k = 0; k < M; k++) idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 1, k * 4 + 3, k * 4 + 2);
    const s = new T.BufferGeometry(); s.setAttribute('position', new T.BufferAttribute(sp, 3).setUsage(T.DynamicDrawUsage)); s.setAttribute('al', new T.BufferAttribute(sa, 1).setUsage(T.DynamicDrawUsage)); s.setIndex(idx);
    const sm = new T.Mesh(s, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'attribute float al; varying float v; void main(){ v = al; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float v; void main(){ gl_FragColor = vec4(.02, .018, .015, v); }' })); sm.frustumCulled = false; scene.add(sm); sk = { s, sp, sa, M, k: 0, dirty: false };
  }
  const C = new T.Color();
  function puff(x, y, z, vx, vy, vz, size, life, op, col) { const i = fx.k = (fx.k + 1) % fx.n, v = fx.v[i]; v.l = v.L = life; v.x = vx; v.y = vy; v.z = vz; v.s = size; v.o = op; fx.p[i * 3] = x; fx.p[i * 3 + 1] = y; fx.p[i * 3 + 2] = z; C.set(col); fx.c[i * 3] = C.r; fx.c[i * 3 + 1] = C.g; fx.c[i * 3 + 2] = C.b; }
  function stepFx(dt) { for (let i = 0; i < fx.n; i++) { const v = fx.v[i]; if (v.l <= 0) { fx.a[i * 2 + 1] = 0; continue; } v.l -= dt; const u = 1 - v.l / v.L; fx.p[i * 3] += v.x * dt; fx.p[i * 3 + 1] += v.y * dt; fx.p[i * 3 + 2] += v.z * dt; v.x *= 1 - 1.6 * dt; v.z *= 1 - 1.6 * dt; fx.a[i * 2] = v.s * (1 + u * 3); fx.a[i * 2 + 1] = v.o * (1 - u) * Math.min(1, u * 8); } for (const k of ['position', 'a', 'color']) fx.g.attributes[k].needsUpdate = true; if (sk.dirty) { sk.s.attributes.position.needsUpdate = sk.s.attributes.al.needsUpdate = true; sk.dirty = false; } }
  function skid(c, w, j, strength) {
    const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), x = c.x + w.x * cs + w.z * sn, z = c.z - w.x * sn + w.z * cs, y = c.gy + 0.035, L = c.sk[j];
    if (strength <= 0) { c.sk[j] = null; return; }
    if (L) { const dx = x - L.x, dz = z - L.z, l = Math.hypot(dx, dz); if (l < 0.5) return; if (l < 4) { const nx = -dz / l * 0.11, nz = dx / l * 0.11, k = sk.k = (sk.k + 1) % sk.M; sk.sp.set([L.x - nx, L.y, L.z - nz, L.x + nx, L.y, L.z + nz, x - nx, y, z - nz, x + nx, y, z + nz], k * 12); sk.sa.set([L.a, L.a, strength, strength], k * 4); sk.dirty = true; } }
    c.sk[j] = { x, y, z, a: strength };
  }

  // ---------- vehicles ----------
  function spawn(def, color, idx, you) {
    const m = RR.makeCar(def.id, color, idx); W.scene.add(m.root);
    return { def, m, you, idx, x: 0, z: 0, y: 0, gy: 0, vy: 0, yaw: 0, vx: 0, vz: 0, w: 0, st: 0, drift: 0, beta: 0, nit: 0.35, boost: 0, q: { i: -1, s: 0, d: 0, y: 0, sl: 0 }, prog: 0, lap: 0, lapT: 0, best: 1e9, done: 0, v: 0, pow: 1, lane: 0, sk: [], roll: 0, pitch: 0, spin: 0, inp: { steer: 0, gas: 0, brake: 0, drift: 0, nitro: 0 }, stuck: 0, mark: 0, holeT: 0, air: 0, draft: 0, aiN: 2 + Math.random() * 4 };
  }
  function place(c, s, d) { const n = Tr.N, i = ((Math.round(s / Tr.ds) % n) + n) % n, p = Tr.q[i]; c.x = p.x + p.nx * d; c.z = p.z + p.nz * d; c.yaw = Math.atan2(p.tx, p.tz); c.vx = c.vz = c.w = c.vy = c.st = c.drift = 0; Tr.find(c.x, c.z, i, c.q); c.y = c.gy = c.q.y; c.sk = []; }

  function step(c, inp, dt) {
    const D = c.def, q = c.q, cut0 = q.cut, rough = cut0 ? !cut0.bridge : Math.abs(q.d) > Tr.half + 0.3, grav = W.kind === 'desert';
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw); let vf = c.vx * s + c.vz * k, vl = -c.vx * k + c.vz * s; // speed forwards, and sideways (to the right)
    const mu = Tr.D.mu * D.grip * (rough ? 0.72 + 0.24 * D.off : 1) * (grav ? 0.96 + 0.08 * D.off : 1), ground = c.air < 0.12; // what the tyres can hold, m/s²
    // nitro
    if (inp.nitro && (c.boost > 0 ? c.nit > 0 : c.nit > 0.08) && vf > 3) { c.boost = 1; c.nit = Math.max(0, c.nit - dt * 0.26); } else c.boost = 0;
    const top = D.top * c.pow * (cut0 ? cut0.pace + Math.max(0, 0.92 - cut0.pace) * D.off : rough ? 0.62 + 0.28 * D.off : 1) * (grav && !rough ? 0.94 + 0.05 * D.off : 1) * (c.boost ? 1.22 : 1) * (1 + 0.05 * c.draft);
    // the wheel turns at a human pace, slower at speed, and springs back to straight
    const back = inp.steer === 0 || inp.steer * c.st < 0, rate = (back ? 8 : 4.6 - Math.min(1.6, Math.abs(vf) * 0.045)) * D.turn; c.st += clamp(inp.steer - c.st, -dt * rate, dt * rate);
    if (ground) {
      let a = 0;
      if (inp.brake) a = vf > 0.6 ? -21 : vf > -7 ? -7 : 0;
      else if (inp.gas) a = vf < top ? D.acc * c.pow * (1 - Math.pow(Math.max(0, vf) / top, 2.4)) * inp.gas + (c.boost ? 8 : 0) : -(vf - top) * 1.2;
      else a = -Math.sign(vf) * Math.min(Math.abs(vf) / dt, 1 + Math.abs(vf) * 0.09);
      if (Math.abs(c.st) > 0.6 && vf * vf > mu * 34) a -= 5 * Math.abs(c.st); // full lock at speed scrubs some off
      vf += (a - q.sl * 6) * dt;
      // drift: hold the button and turn
      const av = Math.abs(vf);
      if (inp.drift && Math.abs(c.st) > 0.25 && vf > 9) c.drift = Math.min(1, c.drift + dt * 7); else if (!inp.drift || vf < 7) c.drift = Math.max(0, c.drift - dt * 2.4);
      const beta = av > 1.5 ? Math.atan2(vl, av) : 0;
      // turning: tight at walking pace, held to what the tyres can take at speed
      let wT = -c.st * Math.min(av / (4.2 + 2.2 / D.turn), mu * 0.95 / Math.max(av, 1)) * Math.sign(vf || 1);
      if (c.drift > 0.01) { const wd = -c.st * 2.5 * mu / Math.max(av, 9) - beta * (1.9 + 4 * Math.max(0, Math.abs(beta) - 0.5)); wT = wT * (1 - c.drift) + wd * c.drift; } else if (av > 4) wT -= beta * 1.5;
      // a little help for the player: the road's own bend is partly steered for you, and hands off the wheel you settle along it
      if (c.you && !G.auto && vf > 4) {
        const e = wrap(Math.atan2(q.p.tx, q.p.tz) - c.yaw), path = q.cut || Tr, n = path.q.length, at = q.cut ? q.k : q.i, f = Math.round(vf * 0.22 / path.ds), A = path.q[q.cut ? Math.max(0, at + f - 2) % n : (at + f - 2 + n) % n], B = path.q[q.cut ? Math.min(n - 1, at + f + 2) : (at + f + 2) % n];
        if (Math.abs(e) < 0.7) { const bend = wrap(Math.atan2(B.tx, B.tz) - Math.atan2(A.tx, A.tz)) / (4 * path.ds) * vf, hold = mu * 1.05 / Math.max(vf, 1), aid = bend * 0.4 + (inp.steer ? 0 : clamp(e * 1.1, -0.25, 0.25)); if (c.drift < 0.1) wT = clamp(wT + aid, -hold, hold); }
      }
      c.w += (wT - c.w) * (1 - Math.exp(-dt * 11 * D.turn));
      // tyres pull the slide out, up to their limit; most of the speed is kept
      const sp0 = Math.hypot(vf, vl), cap = mu * (c.drift > 0.1 ? 0.95 : 1.3) * dt; vl -= clamp(vl * (1 - Math.exp(-dt * 10)), -cap, cap);
      const sp1 = Math.hypot(vf, vl); if (sp0 > sp1 && sp1 > 1) { const f = (sp1 + (sp0 - sp1) * (c.drift > 0.1 ? 0.84 : 0.75)) / sp1; vf *= f; vl *= f; }
      if (c.drift > 0.3) { const bb = Math.min(0.7, Math.abs(beta)); if (bb > 0.1) c.nit = Math.min(1, c.nit + bb * av * dt * 0.016 * D.nit); }
      c.beta = beta;
    } else c.beta *= 0.99;
    c.vx = vf * s - vl * k; c.vz = vf * k + vl * s; c.yaw += c.w * dt; c.x += c.vx * dt; c.z += c.vz * dt; c.v = vf;
    const os = q.s; Tr.track(c.x, c.z, q, D.rad); let dsg = q.s - os; if (dsg > Tr.len / 2) dsg -= Tr.len; if (dsg < -Tr.len / 2) dsg += Tr.len; c.prog += dsg;
    // walls
    const p = q.p, lim = (q.cut || Tr).wall - D.rad - Math.min(1.6, Math.abs(Math.sin(c.yaw - Math.atan2(p.tx, p.tz))) * D.hit[D.hit.length - 1]);
    if (Math.abs(q.d) > lim) {
      const sd = Math.sign(q.d), ov = Math.abs(q.d) - lim; c.x -= p.nx * sd * ov; c.z -= p.nz * sd * ov; q.d = sd * lim;
      const vn = (c.vx * p.nx + c.vz * p.nz) * sd; if (vn > 0) {
        c.vx -= p.nx * sd * vn * 1.06; c.vz -= p.nz * sd * vn * 1.06; const f = 1 - Math.min(0.25, Math.max(0, vn - 1) * 0.018) - 0.3 * dt; /* you slide along it, and only a hard hit costs much */ c.vx *= f; c.vz *= f;
        const ang = wrap(Math.atan2(p.tx, p.tz) - c.yaw); if (Math.abs(ang) < 1.6) c.yaw += ang * Math.min(0.3, dt * 5 + Math.max(0, vn - 1) * 0.02); c.drift *= 0.7;
        if (vn > 3) bump(c, vn / 16, c.x + p.nx * sd * D.rad, c.z + p.nz * sd * D.rad);
      }
    }
    // height, with a little air over crests
    const gy = q.y, vg = (gy - c.gy) / dt; c.gy = gy;
    c.vy -= 24 * dt; c.y += c.vy * dt; if (c.y <= gy + (c.vy < 2.2 && c.air < 0.05 ? 0.12 : 0.02)) { if (c.air > 0.25) { if (c.you) shake = Math.max(shake, 0.25); c.holeT = 0.15; } c.y = gy; c.vy = clamp(vg, -8, 8); c.air = 0; } else c.air += dt;
    c.holeT = Math.max(0, c.holeT - dt);
  }
  function bump(c, p, x, z) { if (clock - c.mark < 0.18) return; c.mark = clock; const near = c.you || Math.hypot(x - G.you.x, z - G.you.z) < 30; if (c.you) { shake = Math.max(shake, Math.min(0.7, p)); G.hits++; } if (near) { if (G.state !== 'menu') A.hit(c.you ? p : p * 0.3); for (let i = 0; i < 7; i++) puff(x, c.y + 0.4, z, (Math.random() - 0.5) * 7, 1 + Math.random() * 3, (Math.random() - 0.5) * 7, 0.07, 0.35, 1, 0xffc860); } }

  function collide(dt) {
    const cs = G.cars;
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b = cs[j]; if (Math.abs(a.x - b.x) + Math.abs(a.z - b.z) > 13 || Math.abs(a.y - b.y) > 1.5) continue;
      const R = a.def.rad + b.def.rad, mt = a.def.mass + b.def.mass, fa = b.def.mass / mt, fb = a.def.mass / mt;
      for (const u of a.def.hit) for (const w of b.def.hit) {
        const ax = a.x + Math.sin(a.yaw) * u, az = a.z + Math.cos(a.yaw) * u, bx = b.x + Math.sin(b.yaw) * w, bz = b.z + Math.cos(b.yaw) * w, dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz) || 0.01; if (d > R) continue;
        const nx = dx / d, nz = dz / d, o = R - d; a.x -= nx * o * fa; a.z -= nz * o * fa; b.x += nx * o * fb; b.z += nz * o * fb;
        const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; if (rv < 0) { const im = -rv * 1.24; a.vx -= nx * im * fa; a.vz -= nz * im * fa; b.vx += nx * im * fb; b.vz += nz * im * fb; if (rv < -2) bump(a.you ? a : b, -rv / 20, (ax + bx) / 2, (az + bz) / 2); }
      }
    }
    for (const c of cs) {
      for (const o of W.cover) if (!o.hit && Math.abs(c.x - o.x) + Math.abs(c.z - o.z) < 7) for (const u of c.def.hit) { const dx = c.x + Math.sin(c.yaw) * u - o.x, dz = c.z + Math.cos(c.yaw) * u - o.z; if (Math.hypot(dx, dz) < 1.1 + c.def.rad) { o.hit = clock || 1; c.vx *= 0.985; c.vz *= 0.985; if (Math.hypot(c.x - G.you.x, c.z - G.you.z) < 60) for (let j = 0; j < 8; j++) puff(o.x + Math.random() - 0.5, o.y + 0.4 + Math.random(), o.z + Math.random() - 0.5, c.vx * 0.12 + (Math.random() - 0.5) * 4, 1 + Math.random() * 2, c.vz * 0.12 + (Math.random() - 0.5) * 4, 0.16, 0.9, 0.8, o.col); if (c.you) { shake = Math.max(shake, 0.2); A.hit(0.25); } break; } }
      for (const o of W.obstacles) for (const u of c.def.hit) { const dx = c.x + Math.sin(c.yaw) * u - o.x, dz = c.z + Math.cos(c.yaw) * u - o.z, d = Math.hypot(dx, dz), r = o.r + c.def.rad; if (d < r) { const nx = dx / d, nz = dz / d, vn = c.vx * nx + c.vz * nz; c.x += nx * (r - d); c.z += nz * (r - d); if (vn < 0) { c.vx -= nx * vn * 1.3; c.vz -= nz * vn * 1.3; c.vx *= 0.85; c.vz *= 0.85; if (c.you && vn < -2) { bump(c, -vn / 16, o.x, o.z); A.moo(); G.say('cow'); } } } }
      if (c.holeT <= 0 && c.air < 0.02 && !c.q.cut) for (const h of W.holes) if (Math.abs(c.q.s - h.s) < 1.2 && Math.abs(c.q.d - h.d) < h.r && Math.abs(c.v) > 6) { c.holeT = 0.5; c.vx *= 0.96; c.vz *= 0.96; c.kick = -1.1; if (c.you) { shake = Math.max(shake, 0.3); A.hit(0.5); G.say('hole'); } }
    }
  }

  // ---------- rivals ----------
  const LEVEL = { easy: [0.77, 0.83, 0], mid: [0.86, 0.91, 0.06], hard: [0.94, 0.99, 0.15] };
  function think(c, dt) {
    const n = Tr.N, I = c.inp, q = c.q, v = Math.max(0, c.v), look = 6 + v * 0.48, at = (q.s + look) / Tr.ds, i = Math.floor(at) % n, sk = c.skill || 1;
    // shortcut: on one, or about to turn into one this driver knows
    let sc = q.cut, sf = sc ? q.f + look + (sc.len - q.f < 30 ? 5 : 0) : 0, slowFor = 99, wide = 0; if (!sc && c.take) for (const k of c.take) { const ahead = ((k.a * Tr.ds - q.s + Tr.len / 2) % Tr.len + Tr.len) % Tr.len - Tr.len / 2; if (ahead < 62 && ahead > -40) { slowFor = k.turn; wide = -k.side * 2; } if (ahead < look + 12 && ahead > -40) { sc = k; sf = look + 12 - ahead; } }
    const room = q.cut ? q.cut.wall - c.def.rad - 0.6 : Tr.half - 1; let want = sc ? clamp(c.lane, -0.8, 0.8) : clamp((wide || Tr.line[i]) + c.lane, -Tr.half + 1.2, Tr.half - 1.2), block = false;
    // go around whatever is ahead
    for (const o of G.cars) { if (o === c || o.q.cut !== q.cut) continue; let gap = o.prog - c.prog; gap = ((gap + Tr.len / 2) % Tr.len + Tr.len) % Tr.len - Tr.len / 2; const len = c.def.hit[c.def.hit.length - 1] + o.def.hit[o.def.hit.length - 1], wid = c.def.rad + o.def.rad; if (gap > 1 && gap < 7.5 + len + Math.max(0, v - o.v) * 1.1 && Math.abs(o.q.d - q.d) < wid + 0.5) { const side = o.q.d > 0 ? -1 : 1; want = clamp(o.q.d + side * (wid + 0.9), -room, room); if (gap < 3.8 + len && v > o.v) block = true; } }
    if (!sc) for (const o of W.obstacles) { const gap = ((o.s - q.s) % Tr.len + Tr.len) % Tr.len; if (gap < 60 && Math.abs(o.d - want) < o.r + c.def.rad + 0.7) want = o.d + (o.d > 0 ? -1 : 1) * (o.r + c.def.rad + 0.9); }
    const p = !sc ? Tr.q[i] : sf > sc.len ? Tr.q[(sc.b + Math.round((sf - sc.len) / Tr.ds)) % n] : sc.q[Math.round(sf / sc.ds)], tx = p.x + p.nx * want, tz = p.z + p.nz * want, e = wrap(Math.atan2(tx - c.x, tz - c.z) - c.yaw);
    I.steer = clamp(-e * 3.2, -1, 1);
    const vt = (q.cut ? (q.cut.len - q.f < 28 ? 26 : 60) : Math.min(slowFor, Tr.v[q.i], Tr.v[Math.floor((q.s + v * 0.25) / Tr.ds) % n])) * sk * Math.sqrt(c.def.grip);
    I.gas = v < vt ? 1 : 0; I.brake = v > vt + 1 || (block && v > 8) ? 1 : 0; I.drift = 0;
    // nitro on the straights
    c.aiN -= dt; let clear = !sc; for (let k = 4; k < 34; k += 5) if (Tr.v[(q.i + k) % n] < 34) clear = false;
    if (c.aiN < 0 && clear && c.nit > 0.3) I.nitro = 1; if (!clear || c.nit <= 0.02) { if (I.nitro) c.aiN = 3 + Math.random() * 7; I.nitro = 0; }
    c.nit = Math.min(1, c.nit + dt * 0.02);
    if (v < 2 && I.gas && G.state !== 'grid') { c.stuck += dt; if (c.stuck > 0.5) { c.stuck = 0; rescue(c); } } else c.stuck = 0;
  }
  function rescue(c) { const s = c.q.s, d = clamp(Tr.line[c.q.i], -3, 3), pr = c.prog; place(c, s, d); c.prog = pr; const p = Tr.q[c.q.i]; c.vx = p.tx * 9; c.vz = p.tz * 9; }
  G.rescue = () => { if (G.state === 'race') rescue(G.you); };

  // ---------- race flow ----------
  const loaded = (ti) => W && G.ti === ti;
  function makeWorld(ti) {
    if (W) { clearCars(); W.dispose(); }
    G.ti = ti; W = G.W = RR.buildWorld(ti); Tr = G.Tr = W.T; ren.toneMappingExposure = W.th.exp; makeFx(W.scene); dust = RR.makeDust(W); G.cars = [];
  }
  G.load = function (ti) { if (loaded(ti)) return; makeWorld(ti); ren.compile(W.scene, cam); }; // world for a circuit, with the chosen car on show
  // The same in small steps, so the loading screen keeps moving. Building the shaders takes seconds on a first visit.
  G.prepare = async function (ti) {
    if (loaded(ti)) return;
    const breathe = () => new Promise((r) => setTimeout(r, 8)); G.hold = 1;
    try {
      makeWorld(ti); await breathe();
      const scene = W.scene, lights = [], things = []; scene.traverseVisible((o) => { if (o.isLight) lights.push(o); }); scene.traverse((o) => { if (o.material) things.push(o); });
      let t = performance.now();
      for (const o of things) { // the whole scene's light and fog, but one object at a time
        ren.compile(Object.create(scene, { traverseVisible: { value: (f) => lights.forEach(f) }, traverse: { value: (f) => f(o) } }), cam);
        if (performance.now() - t > 40) { await breathe(); t = performance.now(); }
      }
    } finally { G.hold = 0; }
  };
  function dropCar(c) { W.scene.remove(c.m.root); c.m.root.traverse((o) => { if (o.geometry && o.geometry !== K.plane) o.geometry.dispose(); }); }
  function clearCars() { G.cars.forEach(dropCar); G.cars = []; }
  // start lights off, and nothing left over from the last race: no smoke, dust or skid marks
  const lightsOff = () => W.lights.forEach((l) => l.material.emissiveIntensity = 0);
  function clean() { fx.v.forEach((v) => v.l = 0); dust.clear(); sk.sa.fill(0); sk.dirty = true; lightsOff(); }
  G.show = function (ti, car, color) { G.state = 'menu'; G.load(ti); clearCars(); const c = spawn(RR.CARS[car], RR.COLORS[color], 0, true); place(c, Tr.ds * 2 - 9, 0); G.cars = [c]; G.you = c; clean(); draw(0); };
  G.paint = (k) => { if (G.you) G.you.m.setColor(RR.COLORS[k]); };
  G.start = function (ti, car, color, level) {
    G.load(ti); clearCars(); const L = LEVEL[level] || LEVEL.mid, cols = RR.COLORS.map((_, i) => i).filter((i) => i !== color); // everyone drives the same vehicle as you
    const order = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5); G.cars = [];
    for (let k = 0; k < 6; k++) { const you = k === 4, r = k > 4 ? k - 1 : k, g = W.grid(k); // you start fifth
      const c = you ? spawn(RR.CARS[car], RR.COLORS[color], 0, true) : spawn(RR.CARS[car], RR.COLORS[cols[r]], r + 1, false); c.name = you ? null : RR.RIVALS[order[r]]; place(c, g.s, g.d); c.prog = g.s; c.nit = 0.35; c.pos = k + 1;
      if (you) G.you = c; else { c.base = L[0] + (L[1] - L[0]) * r / 4; c.skill = c.base; c.lane = (r - 2) * 0.5; }
      c.take = you ? (params.has('cuts') ? Tr.cuts : null) : Tr.cuts.filter(() => Math.random() < (L[2] || 0)); /* some rivals know the way */ G.cars.push(c); }
    Object.assign(G, { state: 'grid', time: 0, count: -1.2, laps: Tr.D.laps, hits: 0, pos: 5, finishT: 0, early: 0, wrong: 0, stuckT: 0, lastPos: 5, inCut: null }); W.resetCover(); Object.assign(input, { steer: 0, nitro: 0, drift: 0 }); camP = null; clean();
  };
  G.say = (k, sub) => G.on.say && G.on.say(k, sub);
  G.pause = (p) => { if (p && (G.state === 'race' || G.state === 'grid')) { G.was = G.state; G.state = 'pause'; A.idle(); } else if (!p && G.state === 'pause') G.state = G.was; };

  function update(dt) {
    const you = G.you;
    if (G.state === 'grid') {
      const was = Math.floor(G.count); G.count += dt; const now = Math.floor(G.count);
      if (now !== was && now >= 0 && now < 3) { const n = now + 1; W.lights.forEach((l, i) => l.material.emissiveIntensity = i < [2, 4, 5][now] ? 3.2 : 0); A.beep(false); G.on.count && G.on.count(4 - n); }
      if (G.count > 2.2 && input.gas && !G.touch) { if (!G.early) G.early = G.count; } else if (!input.gas) G.early = 0;
      A.drive(true, input.gas ? 7 : 0, input.gas, 0, 0, 0, you.def.id);
      if (G.count >= 3) { lightsOff(); G.state = 'race'; A.beep(true); G.on.count && G.on.count(0); G.launch = G.early > 2.55 ? 1 : 0; }
    }
    const drv = G.state !== 'grid';
    if (G.state === 'race' || G.state === 'over') {
      G.time += dt; launch(); drive(dt);
      const n = Math.max(1, Math.ceil(dt * 120 - 0.01)), h = dt / n;
      for (let k = 0; k < n; k++) { for (const c of G.cars) step(c, c.inp, h); collide(h); }
      rank(); countLaps(); if (G.state === 'race') watch(dt);
      if (G.state === 'over') { G.finishT += dt; if (G.finishT > 2.6 && !G.reported) { G.reported = 1; report(); } }
    }
    visuals(dt, drv);
    stepFx(dt); shake = Math.max(0, shake - dt * 1.8);
  }
  // Hitting the gas just as the last light goes out. G.launch: 0 not yet, 1 earned, 2 used
  function launch() {
    if (G.state === 'race' && !G.touch && !G.launch && G.time < 0.28 && input.gas && !G.early) G.launch = 1;
    if (G.launch !== 1) return;
    const you = G.you, p = you.q.p; G.launch = 2; you.vx += p.tx * 7; you.vz += p.tz * 7; you.nit = Math.min(1, you.nit + 0.15); G.say('launch'); A.chime();
  }
  // What every vehicle does this frame: the player's input or the computer's, how hard rivals push, and slipstreams
  function drive(dt) {
    const you = G.you;
    for (const c of G.cars) {
      if (!c.you || G.state === 'over' || G.auto) think(c, dt); else Object.assign(c.inp, input);
      if (!c.you) {
        const gap = clamp((you.prog - c.prog) / 110, -1, 1); c.pow = c.base * (1 + gap * (gap < 0 ? 0.07 : 0.05)); c.skill = (0.35 + 0.65 * c.base) * (1 + gap * 0.03); // they ease off when well ahead of you
        if (c.done) { c.skill *= 0.75; c.inp.nitro = 0; }
      }
      let dr = 0; for (const o of G.cars) if (o !== c && o.q.cut === c.q.cut) { const g = o.prog - c.prog; if (g > 2 && g < 21 && Math.abs(o.q.d - c.q.d) < 1.7 && c.v > 15) dr = 1; }
      c.draft = damp(c.draft, dr, 4, dt); if (c.draft > 0.5) c.nit = Math.min(1, c.nit + dt * 0.06 * c.def.nit);
    }
  }
  function rank() { // whoever has finished comes first, by time; the rest by distance
    [...G.cars].sort((a, b) => (a.done && b.done) ? a.done - b.done : a.done ? -1 : b.done ? 1 : b.prog - a.prog).forEach((c, k) => c.pos = k + 1);
    if (G.state === 'race') G.pos = G.you.pos;
  }
  function countLaps() {
    for (const c of G.cars) {
      const lap = Math.floor(c.prog / Tr.len); if (lap <= c.lap || c.done) continue;
      const lt = G.time - c.lapT, rec = lt < c.best && lap > 1; c.lapT = G.time; c.lap = lap; c.best = Math.min(c.best, lt);
      if (lap >= G.laps) { c.done = G.time; if (c.you) finish(); continue; }
      if (!c.you) continue;
      if (lap === G.laps - 1) { G.final = 0; G.say('final'); A.chime(); } else G.say('lapT', lt);
      if (rec && lap < G.laps - 1) G.say('fast', lt);
    }
  }
  // The player: shortcuts found, driving the wrong way, and being stuck
  function watch(dt) {
    const you = G.you, k = you.q.cut, p = you.q.p;
    if (k && k !== G.inCut && you.q.f > k.len * 0.35 && you.q.f < k.len * 0.9) { G.inCut = k; G.on.cut && G.on.cut(k.id); } else if (!k) G.inCut = null;
    G.wrong = you.vx * p.tx + you.vz * p.tz < -4 && you.v > 4 ? G.wrong + dt : 0;
    if (Math.abs(you.v) < 1.5 && input.gas) { G.stuckT += dt; if (G.stuckT > 2) { G.stuckT = -3; G.say(G.touch ? 'stuckT' : 'stuck'); } } else G.stuckT = Math.min(0, G.stuckT + dt);
  }
  function finish() { G.state = 'over'; G.finishT = 0; G.reported = 0; G.final = G.you.pos; A.win(); }
  function report() {
    const L = Tr.len * G.laps, rows = [...G.cars].sort((a, b) => a.pos - b.pos).map((c) => ({ you: c.you, name: c.name, car: c.def.id, t: c.done || G.time + (L - c.prog) / Math.max(9, c.prog / G.time), best: c.best })); rows.sort((a, b) => a.t - b.t);
    G.on.over && G.on.over({ pos: rows.findIndex((r) => r.you) + 1, time: G.you.done, best: G.you.best, rows });
  }

  function visuals(dt, drv) {
    const grav = W.kind === 'desert';
    for (const c of G.cars) {
      const m = c.m, cut = c.q.cut, rough = cut ? !cut.bridge : Math.abs(c.q.d) > Tr.half + 0.3, sp = Math.abs(c.v); m.root.position.set(c.x, c.y, c.z); m.root.rotation.set(-Math.atan(c.q.sl) * Math.cos(c.yaw - Math.atan2(c.q.p.tx, c.q.p.tz)), c.yaw, 0, 'YXZ');
      // the body rides on springs: it squats under power, dives on the brakes, rolls out of bends and jolts over bumps
      const al = clamp((c.v - (c.pv ?? c.v)) / Math.max(dt, 0.004), -25, 25), soft = c.def.id === 'bus' ? 0.75 : 1; c.pv = c.v; c.al = damp(c.al || 0, al, 12, dt);
      for (let h = Math.min(dt, 0.05), n = Math.ceil(h * 120), e = h / n, k = 0; k < n; k++) { c.pV = (c.pV || 0) + ((-c.al * 0.0034 * soft - c.pitch) * 110 - (c.pV || 0) * 11) * e; c.pitch += c.pV * e; c.rV = (c.rV || 0) + (((m.lean ? 0 : clamp(c.w * c.v / 20, -1, 1) * -0.085 * soft) - c.roll) * 95 - (c.rV || 0) * 10) * e; c.roll += c.rV * e; const road = (K.noise(c.x * 0.55 + 40, c.z * 0.55 + 40) - 0.5) * (rough ? 0.2 : grav ? 0.1 : 0.035) * Math.min(1, sp / 9); if (c.kick) { c.hV = (c.hV || 0) + c.kick; c.kick = 0; } c.hV = (c.hV || 0) + ((road - (c.hv || 0)) * 260 - (c.hV || 0) * 16) * e; c.hv = (c.hv || 0) + c.hV * e; }
      const j = clamp(c.hv || 0, -0.1, 0.1);
      m.body.rotation.set(c.pitch + j * 0.25, 0, c.roll); m.body.position.y = j - Math.abs(c.roll) * 0.25;
      c.spin += c.v / m.r * dt; m.wheels.forEach((w) => { w.w.rotation.x = c.spin * m.r / w.r; if (w.front) w.h.rotation.y = -c.st * (m.lean ? 0.16 : 0.42) + clamp(c.drift * c.beta, -0.5, 0.5) * -0.6; });
      if (m.lean) { // bikes lean into the bend, lift the front wheel under power, and the rider stands up over rough ground
        const fly = c.air > 0.05, e = drv && sp > 1; c.lean = damp(c.lean || 0, e ? clamp(c.w * sp / 18, -1, 1) * (0.66 - 0.24 * c.drift) : 0, fly ? 2 : 7, dt); c.tip = damp(c.tip || 0, !e || c.inp.brake ? 0 : c.boost ? 0.2 : fly ? 0.1 : c.inp.gas && sp < 20 ? 0.16 * (1 - sp / 20) : 0, 4, dt); c.up = damp(c.up || 0, e && (rough || fly || c.holeT > 0) ? 1 : 0, 6, dt);
        m.lean.rotation.z = -c.lean; m.tip.rotation.x = -c.tip; m.pose(m.wheels[0].h.rotation.y, c.up);
      }
      if (m.pedal) m.pedal(c.spin * 0.34); m.tail.emissiveIntensity = c.inp.brake && drv ? 3.5 : W.th.night ? 1.1 : 0.35; m.flames.forEach((f) => { f.visible = !!c.boost; if (c.boost) f.scale.set(1, 1, 0.9 + Math.random() * 0.7); }); m.beam.visible = !!W.th.night; m.sh.position.y = 0.05 - (c.y - c.gy);
      if (!drv || c.air > 0.05) { c.sk = []; continue; }
      const slip = Math.abs(c.beta) * (c.drift > 0.2 ? 1 : 0.6), hard = c.inp.brake && sp > 10, near = c.you || (Math.abs(c.x - G.you.x) + Math.abs(c.z - G.you.z) < 90);
      const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), launch = G.time < 0.8 && c.inp.gas && sp < 14 ? 0.7 : 0, loose = cut && cut.bridge ? 0.06 : grav ? (rough ? 1 : 0.85) : rough ? 0.9 : W.th.night ? 0.16 : 0.1;
      m.wheels.forEach((w, k) => {
        const str = sp > 6 && !rough ? clamp(slip * 1.9 - 0.15 + (hard ? 0.35 : 0) + (G.time < 0.7 && c.inp.gas ? 0.4 : 0), 0, grav ? 0.35 : 0.6) : 0; if (near && !w.front) skid(c, w, k, str);
        if (near && sp > 3) dust.wheel(c, k, c.x + w.x * cs + w.z * sn, c.gy, c.z - w.x * sn + w.z * cs, c.vx, c.vz, dt, w.front ? loose * 0.35 : loose, w.front ? 0 : clamp(slip * 2.2 - 0.2 + (hard ? 0.25 : 0), 0, 1) + launch, Math.sign(w.x)); });
    }
    const y = G.you; if (drv && G.state === 'race') A.drive(true, Math.abs(y.v) * 1.45, y.inp.gas, y.drift > 0.2 ? Math.abs(y.beta) : 0, y.q.cut ? !y.q.cut.bridge : Math.abs(y.q.d) > Tr.half + 0.3, y.boost, y.def.id);
    else if (G.state === 'over') A.drive(G.finishT < 2.6, Math.abs(y.v) * 1.45, 0, 0, 0, 0);
  }

  // ---------- cameras ----------
  let camP = null, camA = 0, drone = null, droneDir = 1; const look = new T.Vector3(), tmp = new T.Vector3();
  // point above the road, s metres round the lap and d metres across it
  function over(s, d, out) { const n = Tr.N, u = ((s / Tr.ds) % n + n) % n, i = Math.floor(u) % n, k = u - Math.floor(u), a = Tr.q[i], b = Tr.q[(i + 1) % n], m = (p, r) => p + (r - p) * k; return out.set(m(a.x + a.nx * d, b.x + b.nx * d), m(a.y, b.y), m(a.z + a.nz * d, b.z + b.nz * d)); }
  function camera(dt) {
    const c = G.you, port = cam.aspect < 1; let f = 62; if (G.cam !== 3 || !camP || G.state === 'menu' || G.state === 'over') drone = null;
    if (G.state === 'menu') { const a = c.yaw + 0.62 + Math.sin(clock * 0.16) * 0.5, big = c.def.id === 'bus', r = (port ? 10.5 : 6.4) * (c.def.id === 'bike' ? 0.8 : 1) * (big ? (port ? 2.3 : 1.75) : 1); cam.position.set(c.x + Math.sin(a) * r, c.y + (big ? 2.6 : 1.85), c.z + Math.cos(a) * r); look.set(c.x, c.y + (port ? (big ? -2.4 : -0.9) : big ? 0.95 : 0.78), c.z); const sh = port ? 0 : big ? 0.6 : 0.5, rx = Math.cos(a), rz = -Math.sin(a); look.x -= rx * sh; look.z -= rz * sh; cam.lookAt(look); f = 42; camP = null; }
    else if (G.state === 'over') { const a = c.yaw + 2.4 + G.finishT * 0.35, r = c.def.cam[0] + 1.8; tmp.set(c.x + Math.sin(a) * r, c.y + c.def.cam[1] * 0.9, c.z + Math.cos(a) * r); camP = camP || tmp.clone(); camP.lerp(tmp, 1 - Math.exp(-5 * dt)); cam.position.copy(camP); look.set(c.x, c.y + 0.8, c.z); cam.lookAt(look); f = 52; }
    else if (G.cam === 1) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), h = c.m.hood; cam.position.set(c.x + s * h[2], c.y + h[1], c.z + k * h[2]); look.set(c.x + s * 20, c.y + h[1] + c.q.sl * 18 - 0.9, c.z + k * 20); cam.lookAt(look); cam.rotation.z += c.w * 0.02 + (c.lean || 0) * 0.35; f = 70 + Math.min(10, Math.max(0, c.v) * 0.25) + c.boost * 5; camP = null; }
    else if (G.cam === 3) { // drone: flies above the road behind you, so houses on the bends never block it
      const p = c.q.p, along = Math.sin(c.yaw) * p.tx + Math.cos(c.yaw) * p.tz, k = (c.def.id === 'bus' ? 1.2 : 1) * (port ? 1.25 : 1); if (!drone) droneDir = along < 0 ? -1 : 1; else if (along * droneDir < -0.4) droneDir *= -1;
      // heading, distance behind and distance ahead are eased, so a U-turn swings the drone round instead of over the top
      if (c.q.cut) { const a = c.q.cut, at = (f, out) => { const r = a.q[clamp(Math.round(f / a.ds), 0, a.M)], e = f - clamp(f, 0, a.len); return out.set(r.x + r.tx * e, r.y, r.z + r.tz * e); }; at(c.q.f - droneDir * 17 * k, tmp); at(c.q.f + droneDir * 5.5 * k, look); } else { over(c.q.s - droneDir * 17 * k, c.q.d * 0.5, tmp); over(c.q.s + droneDir * 5.5 * k, c.q.d * 0.5, look); } const bx = c.x - tmp.x, bz = c.z - tmp.z, ax = look.x - c.x, az = look.z - c.z, h = Math.atan2(bx, bz), r = Math.hypot(bx, bz), b = wrap(Math.atan2(ax, az) - h), l = Math.hypot(ax, az);
      if (!drone) drone = { h, r, b, l, y: c.y }; const e = 1 - Math.exp(-4 * dt); drone.h += wrap(h - drone.h) * e; drone.r += (r - drone.r) * e; drone.b += wrap(b - drone.b) * e; drone.l += (l - drone.l) * e; drone.y = damp(drone.y, c.y, 6, dt);
      camP = camP || new T.Vector3(); camP.set(c.x - Math.sin(drone.h) * drone.r, drone.y + 16 * k, c.z - Math.cos(drone.h) * drone.r); cam.position.copy(camP); look.set(c.x + Math.sin(drone.h + drone.b) * drone.l, drone.y, c.z + Math.cos(drone.h + drone.b) * drone.l); cam.lookAt(look); f = (port ? 66 : 54) + c.boost * 4;
    }
    else {
      const far = G.cam === 2, sp = Math.hypot(c.vx, c.vz), va = sp > 6 ? Math.atan2(c.vx, c.vz) : c.yaw, want = c.yaw + clamp(wrap(va - c.yaw), -0.9, 0.9) * 0.55; if (!camP) { camP = new T.Vector3(); camA = want; } camA += wrap(want - camA) * (1 - Math.exp(-6.5 * dt));
      const r = c.def.cam[0] * (far ? 1.45 : 1) + clamp((c.al || 0) * 0.05, -0.5, 0.6) + c.boost * 0.5 + (port ? 1.2 : 0), h = c.def.cam[1] * (far ? 1.5 : 1) + (port ? 0.5 : 0); camP.set(c.x - Math.sin(camA) * r, damp(camP.y || c.y + h, c.y + h - c.q.sl * r * 0.8, 9, dt), c.z - Math.cos(camA) * r);
      cam.position.copy(camP); look.set(c.x + Math.sin(camA) * 4, c.y + c.def.cam[1] * 0.5 + c.q.sl * 4, c.z + Math.cos(camA) * 4); cam.lookAt(look); cam.rotation.z += clamp(c.roll, -0.1, 0.1) * -0.3; f = (port ? 72 : 58) + Math.min(14, sp * 0.36) + c.boost * 6;
    }
    if (shake > 0 && G.state !== 'menu') { const s = shake * shake * 0.5; cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; cam.rotation.z += (Math.random() - 0.5) * s * 0.06; }
    if (Math.abs(fov - f) > 0.05) { fov = damp(fov, f, G.state === 'menu' ? 30 : 5, dt || 1); cam.fov = fov; cam.updateProjectionMatrix(); }
  }

  let last = 0;
  function paint() { if (W.water) W.water.render(ren, W.scene, cam, W.dome, G.cars); RR.AO.render(ren, W.scene, cam, W.sunV, G.cars); RR.FOG.render(ren, W, cam, G.you ? G.you.gy : 0, clock); }
  function draw(dt) { if (!W) return; camera(dt); W.update(clock, G.you, cam); fx.m.uniforms.h.value = ren.domElement.height * 0.9; dust.update(clock, ren.getDrawingBufferSize(px)); paint(); }
  function frame(t) {
    requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; if (!W || !G.you || G.hold) return; const dt = clamp(raw, 0, 0.05);
    // step resolution down if the device cannot keep up
    // aiming for 60 a second: sharpness goes first, then the costliest effects, and never on a single hiccup
    if (raw > 0 && raw < 0.12 && G.state !== 'pause') { acc += raw; frames++; if (acc > 1.2) { slow = acc / frames; acc = frames = 0; late = slow > 0.0195 ? late + 1 : 0;
      if (late > 1) { late = 0; const heavy = slow > 0.0235; if (dpr > 1) { dpr = Math.max(1, dpr * (heavy ? 0.75 : 0.87)); size(); } else if (heavy && RR.FOG.on) RR.FOG.on = false; else if (dpr > 0.8) { dpr = Math.max(0.8, dpr * 0.9); size(); } else if (heavy && RR.AO.on) RR.AO.on = false; else if (slow > 0.03 && RR.WATER.on) RR.WATER.on = false; else if (slow > 0.03 && dpr > 0.6) { dpr = 0.6; size(); } } } }
    if (G.state !== 'pause') { clock += dt; update(dt); } if (G.state !== 'pause') draw(dt); G.on.tick && G.on.tick(dt);
  }
  // fast-forward for tests: simulate without drawing
  G.sim = (sec, quiet) => { for (let t = 0; t < sec; t += 1 / 60) { clock += 1 / 60; update(1 / 60); } if (!quiet) draw(1 / 60); };
  G.info = () => ({ r: ren.info.render, mem: ren.info.memory, slow, dpr });
  G.view = (x, y, z, a, b, c) => { G.hold = 1; cam.position.set(x, y, z); cam.fov = 55; cam.updateProjectionMatrix(); cam.lookAt(a, b, c); W.update(clock, { x: a, y: b, z: c }, cam); paint(); };
})();
