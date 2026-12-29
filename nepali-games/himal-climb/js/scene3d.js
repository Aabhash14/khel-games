/* Himal Climb in 3D: the mountain, camps, holds, climber, falling ice and sky.
   One world unit is one column. The plane z = 0 lines up exactly with the 2D grid in main.js, so taps, text and the HUD need no change. */
(() => {
  'use strict';
  const HC = (window.HC = window.HC || {});
  const GX = HC.gfx, T = window.THREE;
  if (!GX) return;
  const { clamp, lerp, hash, mulberry32, TAU } = HC;
  const RH = 0.6, S = 0.24, DIST = 11; // row height, climber scale, eye distance from the wall
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---------- Noise ----------
  const ih = (x, y, s) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  function vn(x, y, s) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(ih(i, j, s), ih(i + 1, j, s), u), lerp(ih(i, j + 1, s), ih(i + 1, j + 1, s), u), v); }
  const fbm = (x, y, s, o = 4) => { let a = 0.5, r = 0, n = 0; for (let k = 0; k < o; k++) { r += a * vn(x, y, s + k); n += a; x *= 2.03; y *= 2.03; a *= 0.5; } return r / n; };
  const ridged = (x, y, s, o = 4) => { let a = 0.5, r = 0, n = 0; for (let k = 0; k < o; k++) { r += a * (1 - Math.abs(vn(x, y, s + k) * 2 - 1)); n += a; x *= 2.03; y *= 2.03; a *= 0.5; } return r / n; };
  function cells(x, y, s) { // distance to the nearest cell edge, plus a tilted facet per cell: broken rock and serac blocks
    const i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, id = 0, dx = 0, dy = 0;
    for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const h = ih(i + p, j + q, s), ox = i + p + 0.1 + h * 0.8 - x, oy = j + q + 0.1 + ih(i + p, j + q, s + 9) * 0.8 - y, d = ox * ox + oy * oy; if (d < a) { b = a; a = d; id = h; dx = ox; dy = oy; } else if (d < b) b = d; }
    const e = Math.sqrt(b) - Math.sqrt(a); return [e, 0.6 + (id + dx * (id - 0.5) * 0.9 + dy * (((id * 7.3) % 1) - 0.5) * 0.9 - 0.6) * smooth(0, 0.3, e)];
  }

  // ---------- Geometry building ----------
  const C = (hex) => new T.Color(hex);
  class Build { // merges coloured parts into one geometry
    constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
    add(g, hex, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, uv = 1 } = {}) {
      const sc = typeof scale === 'number' ? [scale, scale, scale] : scale, c = C(hex);
      g = (g.index ? g.toNonIndexed() : g).clone().applyMatrix4(new T.Matrix4().compose(V(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot)), V(...sc)));
      const P = g.attributes.position.array, N = g.attributes.normal.array, Q = g.attributes.uv.array;
      for (let i = 0; i < P.length; i++) { this.p.push(P[i]); this.n.push(N[i]); }
      for (let i = 0; i < Q.length; i++) this.u.push(Q[i] * uv);
      for (let i = 0; i < P.length / 3; i++) this.c.push(c.r, c.g, c.b);
      return this;
    }
    geo() { const g = new T.BufferGeometry(), a = (k, d, s) => g.setAttribute(k, new T.Float32BufferAttribute(d, s)); a('position', this.p, 3); a('normal', this.n, 3); a('uv', this.u, 2); a('color', this.c, 3); return g; }
  }
  const box = (w, h, d) => new T.BoxGeometry(w, h, d), cyl = (a, b, h, n = 12) => new T.CylinderGeometry(a, b, h, n), ball = (r, a = 18, b = 14) => new T.SphereGeometry(r, a, b), pill = (r, h) => new T.CapsuleGeometry(r, h, 5, 12), ring = (r, t, arc = TAU) => new T.TorusGeometry(r, t, 8, 24, arc);
  function rod(b, hex, p, q, r, n = 8) { const d = V(...q).sub(V(...p)), e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); return b.add(cyl(r, r, d.length(), n), hex, { at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], rot: [e.x, e.y, e.z] }); }
  function boulder(seed, detail, facet) { // a displaced sphere: faceted for ice, rougher for rock
    const g = new T.IcosahedronGeometry(1, detail), p = g.attributes.position, c = [], v = V(0, 0, 0), planes = Array.from({ length: facet }, (_, k) => [V(hash(k, seed) - 0.5, hash(k, seed + 1) - 0.5, hash(k, seed + 2) - 0.5).normalize(), 0.62 + hash(k, seed + 3) * 0.25]);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize(); let r = 1; for (const [n, d] of planes) { const k = v.dot(n); if (k > 0.05) r = Math.min(r, d / k); }
      r *= 0.94 + 0.12 * fbm(v.x * 3 + 9 + v.z * 2, v.y * 3 + 9 - v.z * 2, seed, 3); v.multiplyScalar(r); p.setXYZ(i, v.x, v.y, v.z); c.push(1, 1, 1);
    }
    g.computeVertexNormals(); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); return g;
  }

  let scene, camera, G = {}, M, view, ready = false, seed = 1, sumY = 0, sumRow = 0;
  const mesh = (g, m, o = {}) => { const x = new T.Mesh(g, m); x.castShadow = o.cast !== false; x.receiveShadow = true; if (o.at) x.position.set(...o.at); if (o.rot) x.rotation.set(...o.rot); if (o.scale) x.scale.setScalar(o.scale); return x; };
  let haloTex;
  const halo = (r, g, b, size) => { const s = new T.Sprite(new T.SpriteMaterial({ map: haloTex, color: new T.Color(r, g, b), blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); s.scale.setScalar(size); s.layers.set(2); return s; };

  const glowing = (m, size) => { const s = new T.Sprite(m); s.scale.setScalar(size); s.layers.set(2); s.userData.shared = true; return s; };

  function flagCanvas() { // the flag of Nepal, with its blue border, moon and twelve-rayed sun
    const c = document.createElement('canvas'); c.width = 220; c.height = 260; const x = c.getContext('2d');
    x.beginPath(); [[8, 8], [206, 128], [84, 128], [206, 250], [8, 250]].forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fillStyle = '#dc143c'; x.fill(); x.strokeStyle = '#003893'; x.lineWidth = 13; x.stroke(); x.fillStyle = '#fff';
    const star = (cx, cy, r1, r2, n) => { x.beginPath(); for (let k = 0; k < n * 2; k++) { const a = (k / n) * Math.PI, r = k % 2 ? r2 : r1; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); x.fill(); };
    x.beginPath(); x.arc(58, 82, 27, 0, Math.PI); x.arc(58, 74, 26, Math.PI * 0.9, Math.PI * 0.1, true); x.closePath(); x.fill(); star(58, 82, 17, 10, 8); star(58, 192, 31, 19, 12);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
  }

  function makeModels() {
    const B = () => new Build();
    G.rocks = [0, 1, 2, 3, 4].map((k) => boulder(20 + k * 5, 4, 9)); G.serac = [0, 1, 2].map((k) => boulder(60 + k * 5, 3, 7)); G.chip = boulder(90, 1, 5);
    // a step kicked into snow: bright lip around a dark notch
    const lip = new T.TorusGeometry(1, 0.3, 12, 60), lp = lip.attributes.position;
    for (let i = 0; i < lp.count; i++) { const x = lp.getX(i), y = lp.getY(i), a = Math.atan2(y, x), low = smooth(0.3, -0.7, Math.sin(a)), f = (0.45 + low * 0.75) * (0.75 + 0.5 * vn(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 9, 5)), cx = Math.cos(a), cy = Math.sin(a), q = Math.hypot(x, y) - 1; lp.setXYZ(i, (cx + cx * q * f) * 0.172, (cy + cy * q * f * 1.4) * 0.098, lp.getZ(i) * 0.13 * f + low * 0.02); }
    lip.computeVertexNormals(); G.lip = B().add(lip, 0xffffff, { uv: 0.4 }).geo();
    // aluminium ladder, one row tall
    const lad = B(); for (const x of [-0.17, 0.17]) { lad.add(box(0.035, 1, 0.06), 0xb9c0c8, { at: [x, 0, 0] }); lad.add(box(0.014, 1, 0.075), 0xe2e7ec, { at: [x, 0, 0] }); }
    for (let k = 0; k < 4; k++) { const y = -0.375 + k * 0.25; lad.add(cyl(0.014, 0.014, 0.34, 10), 0xd6dce2, { at: [0, y, 0], rot: [0, 0, Math.PI / 2] }); for (const x of [-0.17, 0.17]) lad.add(cyl(0.02, 0.02, 0.02, 8), 0x7d858e, { at: [x * 1.13, y, 0], rot: [0, 0, Math.PI / 2] }); } G.ladder = lad.geo();
    const lash = B(); for (const x of [-0.17, 0.17]) for (let k = 0; k < 5; k++) lash.add(ring(0.042, 0.009), 0xe2452f, { at: [x, -0.03 + k * 0.016, 0], rot: [Math.PI / 2 + 0.1 * (k - 2), 0, 0] }); G.lash = lash.geo();
    // oxygen cylinder: painted steel, valve, regulator, gauge
    const o2 = B(); o2.add(cyl(0.062, 0.062, 0.24, 20), 0xf0640f).add(ball(0.062), 0xf0640f, { at: [0, 0.12, 0], scale: [1, 0.7, 1] }).add(ball(0.062), 0xb8480a, { at: [0, -0.12, 0], scale: [1, 0.4, 1] }).add(cyl(0.0635, 0.0635, 0.03, 20), 0xf4f0e6, { at: [0, 0.05, 0] }).add(cyl(0.0635, 0.0635, 0.012, 20), 0x1d2a66, { at: [0, 0.015, 0] }); G.o2 = o2.geo();
    const vl = B(); vl.add(cyl(0.02, 0.026, 0.05, 12), 0xd8c48a, { at: [0, 0.18, 0] }).add(cyl(0.03, 0.03, 0.014, 14), 0x8e969e, { at: [0, 0.21, 0] }).add(cyl(0.013, 0.013, 0.07, 10), 0xc5ccd3, { at: [0.03, 0.18, 0], rot: [0, 0, Math.PI / 2] }).add(cyl(0.027, 0.027, 0.018, 16), 0x9aa3ab, { at: [0.0, 0.18, 0.035], rot: [Math.PI / 2, 0, 0] }); G.valve = vl.geo();
    G.dial = new T.CircleGeometry(0.02, 16);
    // butter tea in a wooden cup banded with silver
    const prof = [[0.001, -0.07], [0.045, -0.07], [0.04, -0.055], [0.062, -0.035], [0.078, 0.005], [0.082, 0.05], [0.074, 0.05], [0.066, 0.005]].map((q) => new T.Vector2(...q));
    G.cup = B().add(new T.LatheGeometry(prof, 28), 0xb3122c).add(cyl(0.0815, 0.079, 0.018, 28), 0xffd98a, { at: [0, 0.02, 0] }).add(ring(0.032, 0.009, Math.PI), 0xb3122c, { at: [0.08, 0.005, 0], rot: [0, 0, -Math.PI / 2] }).geo();
    G.cupRim = B().add(ring(0.079, 0.006), 0xe8edf0, { at: [0, 0.05, 0], rot: [Math.PI / 2, 0, 0] }).add(ring(0.044, 0.006), 0xe8edf0, { at: [0, -0.068, 0], rot: [Math.PI / 2, 0, 0] }).geo(); G.teaTop = new T.CircleGeometry(0.073, 24);
    // expedition dome tent: panelled fly, poles, porch, guy lines, snow skirt
    const tent = B(), dome = new T.SphereGeometry(0.3, 40, 14, 0, TAU, 0, Math.PI / 2), dp = dome.attributes.position;
    for (let i = 0; i < dp.count; i++) { const a = Math.atan2(dp.getZ(i), dp.getX(i)), sag = 1 - 0.07 * Math.pow(Math.abs(Math.sin(a * 3)), 0.8) * smooth(0.02, 0.2, Math.hypot(dp.getX(i), dp.getZ(i))); dp.setXYZ(i, dp.getX(i) * sag, dp.getY(i) * 1.02 * (0.95 + 0.05 * sag), dp.getZ(i) * sag); } dome.computeVertexNormals();
    tent.add(dome, 0xf08a12, { uv: 4 }).add(new T.SphereGeometry(0.303, 40, 4, 0, TAU, 0, 0.5), 0xd8dde2, { uv: 3 });
    const porch = new T.CylinderGeometry(0.13, 0.16, 0.2, 20, 3, true, Math.PI / 2, Math.PI); tent.add(porch, 0xd9740a, { at: [0, 0.0, 0.26], rot: [Math.PI / 2, 0, 0], uv: 2 }); G.tent = tent.geo();
    G.door = B().add(new T.CircleGeometry(0.115, 24, 0, Math.PI), 0x5a2408, { at: [0, 0.005, 0.335] }).geo();
    const poles = B(); for (let k = 0; k < 3; k++) poles.add(ring(0.306, 0.0055, Math.PI), 0x30343c, { rot: [0, (k / 3) * Math.PI + 0.5236, 0] });
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.5236; rod(poles, 0xe8e2c0, [Math.cos(a) * 0.26, 0.17, Math.sin(a) * 0.26], [Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42], 0.0025, 5); poles.add(cyl(0.006, 0.004, 0.05, 6), 0xc8ced4, { at: [Math.cos(a) * 0.42, 0.01, Math.sin(a) * 0.42] }); } G.poles = poles.geo();
    const kit = B(); kit.add(box(0.17, 0.11, 0.12), 0x2456a8, { at: [0, 0.055, 0] }).add(box(0.18, 0.02, 0.13), 0x173a78, { at: [0, 0.115, 0] }).add(cyl(0.035, 0.035, 0.15, 14), 0xd23a2c, { at: [0.15, 0.035, 0.02], rot: [0, 0.5, Math.PI / 2] }).add(cyl(0.05, 0.055, 0.12, 14), 0x2d7a4a, { at: [-0.15, 0.06, 0.02] }); G.kit = kit.geo();
    const lant = B(); lant.add(cyl(0.028, 0.034, 0.02, 14), 0x3a3f46, { at: [0, 0.01, 0] }).add(cyl(0.012, 0.03, 0.025, 14), 0x3a3f46, { at: [0, 0.085, 0] }).add(ring(0.024, 0.003, Math.PI), 0xaab2ba, { at: [0, 0.095, 0] }); for (let k = 0; k < 4; k++) lant.add(cyl(0.002, 0.002, 0.06, 5), 0xaab2ba, { at: [Math.cos(k * 1.57) * 0.026, 0.045, Math.sin(k * 1.57) * 0.026] }); G.lantern = lant.geo(); G.bulb = pill(0.017, 0.022);
    G.anchor = B().add(cyl(0.012, 0.012, 0.09, 8), 0xaeb6be, { rot: [Math.PI / 2, 0, 0] }).add(box(0.05, 0.02, 0.008), 0xc6352c, { at: [0, 0.01, 0.045] }).add(ring(0.03, 0.007), 0xdfe5ea, { at: [0, -0.028, 0.045], rot: [0, 0.6, 0] }).geo();
    // summit cairn wrapped in khata scarves
    const cairn = B(); for (let k = 0; k < 16; k++) { const a = k * 2.4, q = k / 16; cairn.add(G.rocks[k % 5], [0x5d5a58, 0x77716b, 0x4a484b][k % 3], { at: [Math.cos(a) * 0.17 * (1 - q), 0.03 + q * 0.3, Math.sin(a) * 0.17 * (1 - q)], scale: 0.075 - q * 0.025, rot: [k, k * 2, 0], uv: 0.3 }); } G.cairn = cairn.geo();
    G.plane = new T.PlaneGeometry(1, 1);
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.3, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); haloTex = new T.CanvasTexture(c); M.haloTea = halo(1, 1, 1, 1).material; M.haloO2 = halo(1, 1, 1, 1).material;
    const fg = new T.PlaneGeometry(0.42, 0.5, 14, 14); fg.translate(0.21, 0, 0); const aw = [], cc = []; for (let i = 0; i < fg.attributes.position.count; i++) { aw.push(fg.attributes.position.getX(i) * 2.2); cc.push(1, 1, 1); } fg.setAttribute('aW', new T.Float32BufferAttribute(aw, 1)); fg.setAttribute('color', new T.Float32BufferAttribute(cc, 3)); G.nepal = fg;
    M.nepal = M.flag.clone(); M.nepal.onBeforeCompile = M.flag.onBeforeCompile; M.nepal.customProgramCacheKey = () => 'flagN'; M.nepal.map = flagCanvas(); M.nepal.color.setScalar(1); M.nepal.alphaTest = 0.5; M.nepal.metalness = 0;
  }

  // Prayer flags along a sagging line from a to b
  const FLAGC = HC.FLAG.map(C);
  function flagLine(a, b, sag, size, group) {
    const n = Math.max(5, Math.round(a.distanceTo(b) / (size * 1.25))), p = [], nn = [], u = [], c = [], w = [], at = (t) => a.clone().lerp(b, t).add(V(0, -sag * 4 * t * (1 - t), 0)), pts = [];
    for (let k = 0; k <= 16; k++) pts.push(at(k / 16));
    for (let k = 0; k < n; k++) {
      const q = at((k + 0.5) / n), d = at((k + 0.9) / n).sub(at((k + 0.1) / n)).normalize().multiplyScalar(size / 2), h = size * 1.15, N = 3, col = FLAGC[k % 5];
      for (let j = 0; j < N; j++) { const y0 = (j / N) * h, y1 = ((j + 1) / N) * h; for (const [s, y] of [[-1, y0], [-1, y1], [1, y0], [1, y0], [-1, y1], [1, y1]]) { p.push(q.x + d.x * s, q.y + d.y * s - y, q.z + d.z * s); nn.push(0, 0, 1); u.push(s * 0.5 + 0.5, y / h); const e = Math.abs(y / h - 0.5) < 0.2 ? 0.8 : 1; c.push(col.r * e, col.g * e, col.b * e); w.push(y / h); } }
    }
    const g = new T.BufferGeometry(); [['position', p, 3], ['normal', nn, 3], ['uv', u, 2], ['color', c, 3], ['aW', w, 1]].forEach(([k, d, s]) => g.setAttribute(k, new T.Float32BufferAttribute(d, s)));
    const m = mesh(g, M.flag); m.userData.own = true; group.add(m);
    const line = mesh(tint(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 16, 0.005, 5), 0xe8dfc8), M.plastic); line.userData.own = true; group.add(line);
  }
  function tint(g, hex) { const c = C(hex), a = []; for (let i = 0; i < g.attributes.position.count; i++) a.push(c.r, c.g, c.b); g.setAttribute('color', new T.Float32BufferAttribute(a, 3)); return g; }

  // ---------- The mountain ----------
  // weights: rock, ice, snow, moraine; bump height; tint of the rock or ice
  const GROUND = { moraine: [[0.25, 0, 0.1, 1], 0.32, 0x8d8176], ice: [[0, 1, 0.42, 0], 0.5, 0x9fc9dc], snow: [[0.12, 0.12, 1, 0], 0.2, 0x8a8d96], blueice: [[0.04, 1, 0.12, 0], 0.22, 0x5fa6cf], yellow: [[1, 0, 0.12, 0], 0.4, 0xc79a4e], dark: [[1, 0, 0.1, 0], 0.46, 0x5b5a64], ridge: [[0.45, 0, 1, 0], 0.24, 0x77757c] };
  for (const k in GROUND) GROUND[k][2] = C(GROUND[k][2]);
  const ledgeY = []; // heights of the camp terraces
  const wt = [0, 0, 0, 0], tc = [0, 0, 0]; let amp = 0.3;
  function ground(y, j) { // blend of ground types around a height
    wt[0] = wt[1] = wt[2] = wt[3] = tc[0] = tc[1] = tc[2] = amp = 0;
    for (const o of [-0.8, 0, 0.8]) { const g = GROUND[view.terrain(clamp(y / RH + o + j, 0, sumRow))], k = 1 / 3; for (let i = 0; i < 4; i++) wt[i] += g[0][i] * k; tc[0] += g[2].r * k; tc[1] += g[2].g * k; tc[2] += g[2].b * k; amp += g[1] * k; }
  }
  function crev(y) { const r = Math.round(y / RH), row = view.rows[r]; if (!row || !row.crev) return 0; const f = y / RH - r; return (row.crev === 'top' ? 1 - smooth(0.3, 0.46, f) : 1) * (row.crev === 'bottom' ? smooth(-0.46, -0.3, f) : 1); }
  const halfWidth = (y) => Math.min(4.2 + (vn(3.3, y * 0.23, seed + 40) - 0.5) * 2.4 + (vn(1.1, y * 0.9, seed + 41) - 0.5) * 0.8, 1.75 + (sumY - y) * 0.42);
  function surf(x, y) { // depth of the wall at (x, y); leaves the blend in wt, tc and amp
    ground(y, (vn(x * 0.9, y * 0.5, seed + 3) - 0.5) * 2.6);
    const ax = Math.abs(x), warp = (vn(x * 0.7, y * 0.7, seed + 8) - 0.5) * 0.7;
    const cr = cells(x * 1.25 + warp, y * 0.95 + warp, seed + 1), cf = cells(x * 3.1, y * 2.7, seed + 2);
    const rocky = (cr[1] - 0.6) * 0.8 + (cf[1] - 0.6) * 0.22 - smooth(0.16, 0, cr[0]) * 0.42 + (ridged(x * 1.4, y * 1.4, seed + 4, 3) - 0.6) * 0.35;
    const ci = cells(x * 1.5 + warp * 0.5, y * 0.55, seed + 5), icy = (ci[1] - 0.6) * 0.75 - smooth(0.1, 0, ci[0]) * 0.55 + (vn(x * 5, y * 0.8, seed + 6) - 0.5) * 0.16;
    const snowy = (fbm(x * 0.8, y * 0.8, seed + 7, 3) - 0.6) * 0.9 + Math.sin(y * 9 + vn(x * 1.6, y, seed + 9) * 7) * 0.025;
    const r = wt[0] + wt[3], sum = r + wt[1] + wt[2]; let z = -0.17 + (amp * (rocky * r + icy * wt[1] + snowy * wt[2])) / sum;
    z = Math.min(z, lerp(-0.05, 1, smooth(1.55, 2, ax)));
    if (ax < 1.5) { // the wall swells out to carry each hold
      const r0 = Math.round(y / RH), c0 = clamp(Math.round(x) + 1, 0, 2), row = view.rows[r0], cell = row && !row.ledge && row.cells[c0];
      if (cell && cell !== 'none' && cell !== 'ladder') z = lerp(z, cell === 'hold' && view.icy(r0) ? -0.015 : -0.07, smooth(0.36, 0.14, Math.hypot(x - c0 + 1, (y - r0 * RH) * 1.35)));
    }
    const edge = smooth(1.5, 2.5 + (vn(y * 0.6, x > 0 ? 5 : 9, seed + 11) - 0.5) * 0.9, ax); // the flanks step back behind the climbing face
    z += edge * (-1.3 + (cr[1] - 0.5) * 1.5 + (fbm(x * 0.6, y * 0.35, seed + 12, 3) - 0.5) * 2.2) - Math.max(0, ax - 1.9) * 0.55;
    for (const l of ledgeY) if (y > l && y < l + 5) z -= edge * 2.3 * (1 - smooth(0, 5, y - l)); // terraces cut into the flanks
    const over = ax - halfWidth(y); if (over > 0) z -= over * 5 + over * over * 3;
    return z;
  }
  const XS = []; for (let x = -7; x <= 7.001;) { XS.push(x); x += Math.abs(x + 0.001) < 1.9 ? 0.065 : Math.abs(x) < 3 ? 0.11 : 0.24; }
  const CH = 6, NY = 52, CHH = CH * RH; // rows per chunk
  const NX = XS.length, chunkIdx = (() => { const a = []; for (let j = 0; j < NY; j++) for (let i = 0; i < NX - 1; i++) { const q = j * NX + i; a.push(q, q + 1, q + NX, q + 1, q + NX + 1, q + NX); } return a; })();
  function buildChunk(c) {
    const y0 = c * CHH - RH / 2, dy = CHH / NY, n = (NY + 1) * NX, Z = new Float32Array((NY + 3) * NX), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), color = new Float32Array(n * 3), at = new Float32Array(n * 4), ac = new Float32Array(n), ys = [];
    for (let j = -1; j <= NY + 1; j++) {
      const y = Math.min(y0 + j * dy, sumY + 0.001), cv = crev(y); ys.push(y);
      for (let i = 0; i < NX; i++) {
        const x = XS[i]; let z = surf(x, y); if (cv) z -= cv * (1.7 + 0.5 * vn(x * 3, y * 3, 77)) * (1 - smooth(3, 5, Math.abs(x)));
        Z[(j + 1) * NX + i] = z;
        if (j < 0 || j > NY) continue;
        const q = j * NX + i; pos[q * 3] = x; pos[q * 3 + 1] = Math.min(y, sumY - Math.max(0, -z - 1.6) * 0.9); pos[q * 3 + 2] = z; at.set(wt, q * 4); color.set(tc, q * 3); ac[q] = cv;
      }
    }
    for (let j = 0; j <= NY; j++) for (let i = 0; i < NX; i++) {
      const a = Math.max(0, i - 1), b = Math.min(NX - 1, i + 1), r = (j + 1) * NX, gx = (Z[r + b] - Z[r + a]) / (XS[b] - XS[a]), gy = (Z[r + NX + i] - Z[r - NX + i]) / Math.max(1e-3, ys[j + 2] - ys[j]), l = 1 / Math.hypot(gx, gy, 1);
      nor.set([-gx * l, -gy * l, l], (j * NX + i) * 3);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('color', new T.BufferAttribute(color, 3)); g.setAttribute('aT', new T.BufferAttribute(at, 4)); g.setAttribute('aC', new T.BufferAttribute(ac, 1)); g.setIndex(chunkIdx);
    const grp = new T.Group(), m = mesh(g, M.wall); m.layers.set(1); m.userData.own = true; grp.add(m);
    // fixed rope for this stretch, laid over the surface
    const ra = Math.max(view.ropeRow, c * CH - 0.5), rb = Math.min(sumRow, (c + 1) * CH - 0.5);
    if (rb > ra) {
      const pts = []; for (let k = 0; k <= 14; k++) { const r = lerp(ra, rb, k / 14), x = view.ropeX(r), y = r * RH; pts.push(V(x, y, Math.max(surf(x, y), surf(x, y + 0.08), surf(x, y - 0.08)) + 0.045)); }
      const rope = mesh(tint(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 56, 0.014, 6), 0xffc21a), M.fabric); rope.userData.own = true; grp.add(rope);
      for (let r = Math.ceil(ra / 8) * 8; r <= rb; r += 8) if (!(view.rows[r] && view.rows[r].crev)) { const x = view.ropeX(r); grp.add(mesh(G.anchor, M.metal, { at: [x, r * RH + 0.03, surf(x, r * RH) + 0.04], scale: 1.3 })); }
    }
    return grp;
  }

  // Terrace: polished ice and snow on top, a broken lip below. The top cap also closes the summit.
  function buildTerrace(y, summit) {
    const p = [], c = [], idx = [], N = 110, X = summit ? 1.95 : 3.7, prof = 8;
    for (let i = 0; i <= N; i++) {
      const x = lerp(-X, X, i / N), ax = Math.abs(x), n = vn(x * 2.3, y, seed + 20), n2 = vn(x * 7, y, seed + 21), inner = 1 - smooth(1.45, 1.8, ax);
      const front = lerp(surf(x, y - 0.12) + 0.10, 0.80 + (n - 0.5) * 0.16, inner) + (n2 - 0.5) * 0.05, back = summit ? -2.4 + ax * 0.75 + n * 0.3 : surf(x, y + 0.12) - 0.25, under = Math.min(front - 0.2, surf(x, y - 0.3) - 0.1), drop = 0.13 + n * 0.09;
      const ring = [[back, 0], [lerp(back, front, 0.5), 0], [front - 0.09, 0], [front - 0.025, -0.012], [front, -0.05], [front - 0.03, -drop * 0.8], [front - 0.22, -drop - 0.03 * n2], [under, -drop - 0.13]];
      for (const [z, o] of ring) { p.push(x, y + o, z); c.push(1, summit ? 0.3 : 0.93, 1); }
    }
    for (let i = 0; i < N; i++) for (let k = 0; k < prof - 1; k++) { const a = i * prof + k, b = a + prof; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = mesh(g, M.ledge); m.userData.own = true; return m;
  }
  const icicle = new T.ConeGeometry(0.018, 1, 7); icicle.translate(0, -0.5, 0);
  function campProps(g, y, i, summit, stash) {
    for (let k = 0; k < 16; k++) { const x = -1.5 + (k + hash(i, k)) * 0.19, l = 0.06 + hash(k, i + 3) * 0.16, m = mesh(tintOnce(icicle, 0xd8f0fa), M.ice, { at: [x, y - 0.12, 0.70 + (vn(x * 2.3, y, seed + 20) - 0.5) * 0.16] }); m.scale.set(1, l, 1); g.add(m); }
    if (stash) for (let k = 0; k < 5; k++) g.add(...bottle(-1.35 + k * 0.16, y + 0.15, 0.3 - (k % 2) * 0.12, 0));
    if (summit) {
      g.add(mesh(G.cairn, M.rock, { at: [0.55, y, -0.35], scale: 1.25 })); g.add(mesh(tintOnce(cylPole, 0xb98c56), M.plastic, { at: [0.55, y + 0.55, -0.35] })); g.add(mesh(G.nepal, M.nepal, { at: [0.56, y + 0.86, -0.35], scale: 1.15 }));
      for (const [x, z] of [[-1.7, -0.5], [1.75, -0.7], [-0.9, -1.7], [1.5, 0.35]]) flagLine(V(0.55, y + 0.62, -0.35), V(x, y + 0.05, z), 0.08, 0.11, g);
      return;
    }
    const tents = [[-1.18, 0.28, 0.35, 0.92], [-2.55, -1.75, 0.5, 1.35], [2.5, -1.9, -0.45, 1.35], [3.0, -1.0, -0.6, 1.15]]; // the first always shows; the rest stand on the side terraces
    for (const [x, z0, r, s] of tents) { const z = Math.abs(x) < 1.5 ? z0 : surf(x, y - 0.12) - 0.42, t = new T.Group(); t.position.set(x, y, z); t.rotation.y = r; t.scale.setScalar(s); t.add(mesh(G.tent, M.tent), mesh(G.door, M.tent), mesh(G.poles, M.metal)); g.add(t); }
    g.add(mesh(G.kit, M.plastic, { at: [1.32, y, 0.22], rot: [0, -0.4, 0] }), mesh(G.kit, M.plastic, { at: [-1.75, y, -0.95], rot: [0, 0.8, 0], scale: 1.2 }));
    const lx = -0.78, lz = 0.5; g.add(mesh(G.lantern, M.metal, { at: [lx, y, lz], scale: 1.3 })); const b = mesh(G.bulb, M.lantern, { at: [lx, y + 0.058, lz], scale: 1.3, cast: false }); g.add(b); g.userData.lantern = V(lx, y + 0.25, lz + 0.15);
    flagLine(V(-1.75, y + 0.52, -0.35), V(1.75, y + 0.50, -0.35), 0.14, 0.105, g); flagLine(V(1.8, y + 0.5, -0.4), V(3.5, y + 1.0, -1.6), 0.15, 0.13, g); flagLine(V(-1.8, y + 0.52, -0.4), V(-3.5, y + 1.1, -1.6), 0.15, 0.13, g);
    for (const x of [-1.75, 1.75]) g.add(mesh(tintOnce(cylPole, 0xb98c56), M.plastic, { at: [x, y + 0.5, -0.35] }));
  }
  const cylPole = cyl(0.013, 0.016, 1.1, 8);
  const tintOnce = (g, hex) => (g.attributes.color ? g : tint(g, hex));
  const bottle = (x, y, z, rz) => { const b = new T.Group(); b.position.set(x, y, z); b.rotation.z = rz; b.add(mesh(G.o2, M.plastic), mesh(G.valve, M.metal), mesh(G.dial, M.gauge, { at: [0, 0.18, 0.0455], cast: false })); return [b]; };

  // ---------- Holds ----------
  const holdM = {};
  function buildRow(i, row) {
    const g = new T.Group(), y = i * RH; g.userData = { spin: [], shaky: [] };
    if (row.ledge) {
      if (i > 0) g.add(buildTerrace(y, row.camp === view.summit));
      if (i > 0 && (row.camp >= 0 || row.mark >= 0)) campProps(g, y, i, row.camp === view.summit, row.mark >= 0 && view.stash(row.mark));
      return g;
    }
    const ice = view.icy(i);
    for (let c = 0; c < 3; c++) {
      const cell = row.cells[c], x = c - 1, q = i * 7 + c; if (cell === 'none') continue;
      if (cell === 'ladder') { const l = mesh(G.ladder, M.metal, { at: [x, y, -0.02] }); l.scale.y = RH + (row.crev === 'mid' ? 0 : 0.16); l.position.y += row.crev === 'top' ? 0.08 : row.crev === 'bottom' ? -0.08 : 0; g.add(l); if (row.crev !== 'mid') g.add(mesh(G.lash, M.fabric, { at: [x, y + (row.crev === 'top' ? 0.3 : -0.3), -0.02] })); continue; }
      if (cell === 'hold' && ice) {
        const s = 0.95 + 0.2 * hash(i, c + 10), n = new T.Group(); n.position.set(x, y, 0); n.rotation.z = (hash(q, 4) - 0.5) * 0.35; n.scale.setScalar(s);
        const pit = mesh(ball1(), holdM.pit, { cast: false }); pit.scale.set(0.185, 0.105, 0.045); n.add(pit, mesh(G.lip, M.snow)); g.add(n); continue;
      }
      const loose = cell === 'loose', s = 0.165 * (0.9 + 0.25 * hash(i, c + 10)), h = new T.Group(); h.userData.moves = loose; h.position.set(x, y, 0); h.rotation.z = (hash(q, 4) - 0.5) * 0.5;
      const m = mesh(G.rocks[(hash(q, 6) * 5) | 0], loose ? holdM.loose : holdM.solid, { rot: [hash(q, 1) * 6, hash(q, 2) * 6, hash(q, 3) * 6] }); m.scale.setScalar(1); const sq = new T.Group(); sq.scale.set(s * 1.2, s * 0.82, s * 0.95); sq.add(m); h.add(sq);
      if (loose) { // glowing cracks mark the stones that will give way
        const pts = [[-0.8, -0.1], [-0.42, 0.22], [-0.1, -0.12], [0.16, 0.2], [0.44, -0.18], [0.8, 0.1]]; const b = new Build(); for (let k = 0; k < 5; k++) rod(b, 0xffffff, [pts[k][0] * s * 1.2, pts[k][1] * s, s * (1.0 - Math.abs(pts[k][0]) * 0.35)], [pts[k + 1][0] * s * 1.2, pts[k + 1][1] * s, s * (1.0 - Math.abs(pts[k + 1][0]) * 0.35)], 0.008, 5);
        const k = mesh(b.geo(), M.crack, { cast: false }); k.userData.own = true; h.add(k); for (let e = 0; e < 3; e++) h.add(mesh(tintOnce(G.chip, 0xffffff), holdM.loose, { at: [(hash(q, e) - 0.5) * 0.3, -0.13 - hash(q, e + 5) * 0.04, 0.04], scale: 0.022 })); mergeStatic(h); g.userData.shaky.push(h);
      } else { const cap = mesh(ball1(), M.snow, { at: [0, s * 0.62, -s * 0.15] }); cap.scale.set(s * 0.75, s * 0.16, s * 0.5); h.add(cap); }
      g.add(h);
    }
    if (row.tea >= 0) {
      const t = new T.Group(); t.position.set(row.tea - 1 + 0.2, y + 0.13, 0.2);
      if (row.kind === 'o2') { t.add(...bottle(0, 0, 0, 0.35)); t.add(glowing(M.haloO2, 0.75)); }
      else { const cup = new T.Group(); cup.rotation.x = 0.35; cup.scale.setScalar(1.2); cup.add(mesh(G.cup, M.plastic), mesh(G.cupRim, M.metal), mesh(G.teaTop, M.tea, { at: [0, 0.036, 0], rot: [-Math.PI / 2, 0, 0], cast: false })); t.add(cup, glowing(M.haloTea, 0.7)); for (let k = 0; k < 3; k++) { const st = halo(0.5, 0.5, 0.5, 0.1); st.userData.steam = k / 3; t.add(st); g.userData.spin.push(st); } }
      g.add(t);
    }
    return g;
  }
  let unitBall; const ball1 = () => (unitBall = unitBall || tint(ball(1, 20, 12), 0xffffff));
  function mergeStatic(root) { // joins fixed meshes that share a material: far fewer draw calls for the same picture
    root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), sets = new Map(), skip = new Set([M.flag, M.nepal, M.ledge, M.wall]), nm = new T.Matrix3(), mx = new T.Matrix4();
    (function walk(o) { for (const c of o.children) { if (c.userData.moves) continue; if (c.isMesh && !skip.has(c.material)) { const k = c.material.uuid + c.castShadow; if (!sets.has(k)) sets.set(k, []); sets.get(k).push(c); } walk(c); } })(root);
    for (const list of sets.values()) {
      if (list.length < 2) continue; let n = 0; for (const m of list) n += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count;
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Float32Array(n * 3).fill(1), Q = new Float32Array(n * 2), v = V(0, 0, 0); let w = 0;
      for (const m of list) {
        const g = m.geometry, { position: p, normal: r, uv: u, color: c } = g.attributes, ix = g.index, e = ix ? ix.count : p.count; mx.multiplyMatrices(inv, m.matrixWorld); nm.getNormalMatrix(mx);
        for (let i = 0; i < e; i++, w++) { const j = ix ? ix.getX(i) : i; v.fromBufferAttribute(p, j).applyMatrix4(mx).toArray(P, w * 3); v.fromBufferAttribute(r, j).applyMatrix3(nm).normalize().toArray(N, w * 3); if (u) { Q[w * 2] = u.getX(j); Q[w * 2 + 1] = u.getY(j); } if (c) { K[w * 3] = c.getX(j); K[w * 3 + 1] = c.getY(j); K[w * 3 + 2] = c.getZ(j); } }
        m.parent.remove(m); if (m.userData.own) g.dispose();
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(Q, 2)); g.setAttribute('color', new T.BufferAttribute(K, 3));
      const out = mesh(g, list[0].material, { cast: list[0].castShadow }); out.userData.own = true; root.add(out);
    }
    return root;
  }
  const freeGroup = (g) => { scene.remove(g); g.traverse((o) => { if (o.userData.own) o.geometry.dispose(); if (o.isSprite && !o.userData.shared) o.material.dispose(); }); };

  // ---------- Climber ----------
  // Built in climber units (1 = helmet radius × 2.6), hands at y = 0, facing the wall (−z).
  const me = { limbs: {} };
  function makeClimber() {
    const root = (me.root = new T.Group()), P = M.plastic, K = M.fabric, X = M.metal; root.scale.setScalar(S);
    const body = B2((b) => { // down suit with quilted baffles
      b.add(pill(0.46, 0.62), 0xd4122f, { at: [0, -1.5, 0], scale: [1.05, 1, 0.78], uv: 3 }); for (let k = 0; k < 6; k++) b.add(ring(0.455, 0.075), 0xdc1a37, { at: [0, -1.05 - k * 0.19, 0], rot: [Math.PI / 2, 0, 0], scale: [1.06, 0.79, 1], uv: 3 });
      b.add(ball(0.42), 0xa80f24, { at: [0, -2.06, 0], scale: [1.05, 0.7, 0.85], uv: 3 }).add(ring(0.26, 0.12), 0xb01028, { at: [0, -0.88, 0], rot: [Math.PI / 2, 0, 0], uv: 2 });
    });
    const harness = B2((b) => { b.add(ring(0.47, 0.05), 0x1b2a6b, { at: [0, -1.94, 0], rot: [Math.PI / 2, 0, 0], scale: [1.04, 0.82, 1.6] }); for (const x of [-0.24, 0.24]) b.add(ring(0.23, 0.035), 0x1b2a6b, { at: [x, -2.2, 0], rot: [Math.PI / 2 + 0.2, 0, 0] }); });
    const gear = B2((b) => { for (const [x, z] of [[-0.46, 0.2], [-0.5, 0.05], [0.47, 0.2], [0.5, 0.02]]) b.add(ring(0.075, 0.018), 0xe3e8ec, { at: [x, -2.06, z], rot: [0, 1, 0.2], scale: [0.8, 1.3, 1] }); for (const s of [-1, 1]) b.add(cyl(0.02, 0.02, 0.5, 8), 0xaab4bd, { at: [0.42 * s, -1.95, 0.42], rot: [0.1, 0, 0.1 * s] }); b.add(ring(0.1, 0.022), 0xf4a21b, { at: [0, -1.98, -0.4] }); });
    me.pack = B2((b) => { // rucksack on the back (towards the camera)
      b.add(rbox(0.86, 1.02, 0.42, 0.14), 0xf28c13, { at: [0, -1.46, 0.52], uv: 2 }).add(rbox(0.84, 0.24, 0.46, 0.1), 0xc56408, { at: [0, -0.9, 0.53], uv: 2 }).add(rbox(0.6, 0.42, 0.12, 0.05), 0xd9760c, { at: [0, -1.6, 0.76], uv: 2 }).add(cyl(0.15, 0.15, 0.96, 18), 0x2b6cc4, { at: [0, -2.08, 0.56], rot: [0, 0, Math.PI / 2], uv: 2 });
      for (const x of [-0.26, 0.26]) b.add(box(0.06, 1.2, 0.03), 0x23262e, { at: [x, -1.42, 0.745] }).add(ring(0.17, 0.03), 0x23262e, { at: [x, -2.08, 0.56], rot: [0, Math.PI / 2, 0] }).add(ring(0.33, 0.05, Math.PI * 1.1), 0x23262e, { at: [x * 1.05, -1.22, 0], rot: [0, Math.PI / 2, 0], scale: [1.2, 1, 1] });
    });
    const packMetal = B2((b) => { for (const x of [-0.26, 0.26]) b.add(box(0.1, 0.05, 0.05), 0xcfd6dc, { at: [x, -1.28, 0.77] }); b.add(cyl(0.022, 0.022, 1.15, 8), 0x4a4f58, { at: [0.36, -1.5, 0.75], rot: [0, 0, 0.06] }).add(box(0.34, 0.06, 0.03), 0xd2d9df, { at: [0.36, -0.94, 0.75], rot: [0, 0, -0.12] }); });
    const head = (me.head = new T.Group()); head.position.set(0, -0.56, 0);
    head.add(mesh(B2((b) => { b.add(new T.SphereGeometry(0.39, 28, 16, 0, TAU, 0, 1.75), 0xffc814, { at: [0, 0.03, 0.02], scale: [0.95, 0.95, 1.06] }).add(ring(0.375, 0.028), 0x20242c, { at: [0, -0.03, 0.02], rot: [Math.PI / 2, 0, 0], scale: [0.95, 1.06, 1] }); for (const x of [-0.14, 0, 0.14]) b.add(rbox(0.055, 0.03, 0.34, 0.012), 0x2a2e36, { at: [x, 0.385 - Math.abs(x) * 0.25, 0.08], rot: [0.2, 0, 0] }); b.add(ring(0.385, 0.03), 0x14161b, { at: [0, 0.02, 0.0], rot: [Math.PI / 2 - 0.12, 0, 0], scale: [0.97, 1.06, 1.6] }).add(rbox(0.5, 0.2, 0.12, 0.05), 0x15171c, { at: [0, -0.02, -0.34] }).add(box(0.14, 0.12, 0.1), 0x23262e, { at: [0, 0.2, -0.38] }); }), P),
      mesh(B2((b) => b.add(ball(0.33), 0x2456a8, { at: [0, -0.12, 0], scale: [1, 1, 1], uv: 2 }).add(ring(0.27, 0.08), 0x1b478f, { at: [0, -0.32, 0], rot: [Math.PI / 2, 0, 0], uv: 2 })), K), mesh(rbox(0.42, 0.15, 0.06, 0.03), M.lens, { at: [0, -0.02, -0.39] }));
    me.lamp = mesh(ball(0.065, 12, 8), M.lamp, { at: [0, 0.2, -0.44], cast: false }); head.add(me.lamp);
    me.glow = halo(1, 0.9, 0.7, 0.9); me.glow.position.set(0, 0.32, -0.35); head.add(me.glow); // light spilling over the helmet
    me.o2 = new T.Group(); me.o2.add(mesh(B2((b) => b.add(cyl(0.15, 0.15, 0.85, 18), 0xf0640f, { at: [0.2, -1.15, 0.86] }).add(ball(0.15), 0xf0640f, { at: [0.2, -0.725, 0.86], scale: [1, 0.7, 1] }).add(cyl(0.153, 0.153, 0.1, 18), 0xf4f0e6, { at: [0.2, -0.95, 0.86] }).add(new T.TubeGeometry(new T.CatmullRomCurve3([V(0.2, -0.55, 0.86), V(0.46, -0.42, 0.6), V(0.5, -0.7, 0.05), V(0.22, -0.76, -0.38)]), 20, 0.035, 8), 0x31353d).add(ball(0.17), 0x1d2026, { at: [0, -0.74, -0.35], scale: [1, 0.9, 0.7] })), P),
      mesh(B2((b) => b.add(cyl(0.05, 0.06, 0.16, 10), 0xd8c48a, { at: [0.2, -0.6, 0.86] })), X), mesh(new T.CircleGeometry(0.05, 14), M.gauge, { at: [0.2, -0.6, 0.93], cast: false }));
    const trunk = new T.Group(); trunk.add(mesh(body, K), mesh(harness, K), mesh(gear, X), mesh(me.pack, K), mesh(packMetal, X)); root.add(mergeStatic(trunk), head, me.o2);
    const seg = (r1, r2, hex, m) => mesh(B2((b) => { b.add(cyl(r2, r1, 1, 14), hex, { uv: 2 }); b.add(ball(r1, 12, 10), hex, { at: [0, -0.5, 0], scale: [1, 0.35, 1], uv: 2 }); for (let k = 0; k < 3; k++) b.add(ring(lerp(r1, r2, (k + 0.5) / 3) * 0.97, 0.045), hex, { at: [0, -0.33 + k * 0.33, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.8], uv: 2 }); }), m);
    for (const s of [-1, 1]) {
      const arm = { a: seg(0.2, 0.17, 0xd4122f, K), b: seg(0.17, 0.13, 0xd4122f, K), j: mesh(B2((b) => b.add(ball(0.19, 14, 10), 0xb01028, { uv: 2 })), K), end: new T.Group(), p: V(0.55 * s, 0, -0.7) };
      arm.end.add(mesh(B2((b) => { b.add(ball(0.17, 14, 10), 0x17191e, { scale: [0.95, 1.05, 0.85] }).add(cyl(0.17, 0.15, 0.16, 14), 0x2a2d35, { at: [0, -0.2, 0] }); for (let k = 0; k < 4; k++) b.add(pill(0.042, 0.1), 0x17191e, { at: [-0.1 + k * 0.068, 0.15, -0.06], rot: [-0.7, 0, 0] }); }), P));
      const axe = new T.Group(); axe.add(mesh(B2((b) => { rod(b, 0x3b4452, [0, -0.62, 0.05], [0, 0.3, -0.12], 0.035); b.add(rbox(0.09, 0.05, 0.42, 0.015), 0xd9e0e6, { at: [0, 0.32, -0.24], rot: [0.35, 0, 0] }).add(box(0.14, 0.03, 0.16), 0xc3cbd2, { at: [0, 0.31, 0.06] }).add(cyl(0.004, 0.03, 0.12, 8), 0xd9e0e6, { at: [0, -0.68, 0.06], rot: [Math.PI, 0, 0] }); }), X)); arm.end.add(axe); arm.axe = axe;
      const leg = { a: seg(0.25, 0.22, 0xa80f24, K), b: seg(0.23, 0.18, 0xa80f24, K), j: mesh(B2((b) => b.add(ball(0.24, 14, 10), 0x5e0b18, { uv: 2 })), K), end: new T.Group(), p: V(0.42 * s, -2.9, -0.55) };
      leg.end.add(mesh(B2((b) => b.add(rbox(0.3, 0.2, 0.62, 0.08), 0xf2c230, { at: [0, -0.05, -0.12] }).add(cyl(0.19, 0.18, 0.3, 14), 0xf2c230, { at: [0, 0.13, 0.03] }).add(box(0.32, 0.06, 0.64), 0x23262e, { at: [0, -0.16, -0.12] }).add(ring(0.185, 0.03), 0x23262e, { at: [0, 0.2, 0.03], rot: [Math.PI / 2, 0, 0] })), P));
      const cr = mesh(B2((b) => { b.add(box(0.34, 0.03, 0.66), 0xc9d1d8, { at: [0, -0.2, -0.12] }); for (let k = 0; k < 4; k++) for (const x of [-0.13, 0.13]) b.add(cyl(0.004, 0.03, 0.12, 5), 0xdfe5ea, { at: [x, -0.27, 0.12 - k * 0.17], rot: [Math.PI, 0, 0] }); for (const x of [-0.09, 0.09]) b.add(cyl(0.004, 0.032, 0.22, 5), 0xdfe5ea, { at: [x, -0.2, -0.53], rot: [-Math.PI / 2, 0, 0] }); }), X); leg.end.add(cr); leg.cr = cr;
      for (const l of [arm, leg]) { l.j.castShadow = false; root.add(l.a, l.b, l.j, l.end); } me.limbs['a' + s] = arm; me.limbs['l' + s] = leg;
    }
    me.tether = Array.from({ length: 8 }, () => mesh(tint(cyl(0.011, 0.011, 1, 6), 0x2f7ae0), K)); me.jumar = mesh(B2((b) => b.add(rbox(0.05, 0.11, 0.04, 0.012), 0x1f7fd1).add(ring(0.03, 0.008), 0x23262e, { at: [0, -0.07, 0] })), P);
    me.tether.forEach((t) => scene.add(t)); scene.add(root, me.jumar);
    me.pos = V(0, 0, 0.3); me.turn = 0; me.lift = 0;
  }
  const B2 = (fn) => { const b = new Build(); fn(b); return b.geo(); };
  function rbox(w, h, d, r) { const s = new T.Shape(), a = w / 2 - r, b = h / 2 - r; s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); s.absarc(a, -b, r, Math.PI * 1.5, TAU); const k = Math.min(r, d * 0.4) * 0.6; const g = new T.ExtrudeGeometry(s, { depth: d - k * 2, bevelEnabled: true, bevelThickness: k, bevelSize: k, bevelOffset: -k, bevelSegments: 3, curveSegments: 5 }); g.translate(0, 0, -(d - k * 2) / 2); return tint(g, 0xffffff); }
  const UP = V(0, 1, 0), t1 = V(0, 0, 0), t2 = V(0, 0, 0), t3 = V(0, 0, 0);
  const place = (m, a, b) => { t1.copy(b).sub(a); const l = t1.length() || 1e-3; m.position.copy(a).addScaledVector(t1, 0.5); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(UP, t1.multiplyScalar(1 / l)); };
  function limb(l, from, la, lb, bend) { // two-bone reach with the elbow or knee pushed along `bend`
    t2.copy(l.p).sub(from); let d = t2.length(); const max = (la + lb) * 0.995; if (d > max) { l.p.copy(from).addScaledVector(t2, max / d); d = max; } t2.normalize();
    const k = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - k * k)); t3.copy(bend).addScaledVector(t2, -bend.dot(t2)).normalize();
    const joint = from.clone().addScaledVector(t2, k).addScaledVector(t3, h); place(l.a, from, joint); place(l.b, joint, l.p); l.j.position.copy(joint); l.end.position.copy(l.p);
  }

  function poseClimber(dt, v) {
    const row = v.rows[v.pr], stand = !v.fall && !!row && row.ledge, cheer = v.won, ice = v.icy(v.pr), k = Math.min(1, dt * 20), s = me.root.scale.x, air = Math.sin(Math.PI * clamp(v.animT, 0, 1));
    const hx = v.fall ? v.toX(v.fall.x) : v.col - 1, hy = v.fall ? v.toY(v.fall.y) : v.row * RH;
    me.lift += ((stand ? 3.5 * S : 0) - me.lift) * Math.min(1, dt * 16);
    const z = v.fall ? Math.min(1.05, me.pos.z + dt * 4) : lerp(0.30, 0.46, me.lift / (3.5 * S)) + (stand || me.lift > 0.05 ? air * 0.6 : air * 0.04);
    me.pos.set(hx + (v.stun ? Math.sin(v.time * 60) * 0.03 : 0), hy + me.lift, z); me.root.position.copy(me.pos); me.turn += ((cheer ? Math.PI * 0.86 : 0) - me.turn) * Math.min(1, dt * 5);
    me.root.rotation.set(0, me.turn, v.fall ? -v.fall.rot : (v.colTo - v.col) * -0.22); me.root.visible = !!v.fall || !(v.invuln && Math.sin(v.time * 30) > 0);
    const reach = (1 - v.animT) * 0.4, wall = -(me.pos.z - 0.05) / s, br = Math.sin(v.time * 2.2) * 0.02;
    for (const q of [-1, 1]) {
      const up = (q < 0) === !!v.armUp, a = me.limbs['a' + q], l = me.limbs['l' + q];
      if (cheer) t1.set(q * 0.95, 0.42 + Math.sin(v.time * 7 + q) * 0.08, -0.15); else if (v.fall) t1.set(q * 0.85, -0.35 + Math.sin(v.time * 9 + q) * 0.12, -0.35); else if (stand) t1.set(q * 0.72, -1.95 + br, -0.28); else t1.set(q * 0.56, up ? 0.12 - reach : -0.62, wall);
      a.p.lerp(t1, k); if (v.fall) t1.set(q * 0.4, -2.95, -0.1); else if (stand) t1.set(q * 0.27, -3.27, -0.05); else t1.set(q * 0.46, up ? -2.95 : -2.5, wall + 0.42); l.p.lerp(t1, k);
      limb(a, V(q * 0.45, -1.0 + br, 0), 0.72, 0.72, t1.set(q, -0.75, 0.55)); limb(l, V(q * 0.23, -2.05, 0), 0.72, 0.72, t1.set(q * 0.9, 0.35, -0.75));
      a.end.rotation.set(cheer || !stand ? 0 : Math.PI, 0, 0); a.axe.visible = ice && !cheer && !stand && up && !v.fall; l.cr.visible = ice || stand;
    }
    me.head.rotation.set(stand ? 0.05 : -0.32 + br, (v.colTo - 1) * -0.15 + Math.sin(v.time * 0.7) * 0.12, 0); me.o2.visible = v.onO2;
    const night = GX.U.uNight.value; me.glow.material.opacity = night; me.glow.visible = night > 0.03;
    // tether from the harness to the fixed rope
    const on = v.row >= v.ropeRow && !cheer; me.jumar.visible = on; for (const t of me.tether) t.visible = on;
    if (on) {
      const r = v.row + 0.35, rx = v.ropeX(Math.min(r, sumRow)), a = me.root.localToWorld(V(0, -1.98, -0.42)), b = V(rx, r * RH, 0.07), mid = a.clone().add(b).multiplyScalar(0.5).add(V(0, -0.2, 0.16)), P = (t) => a.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(mid, 2 * t * (1 - t)).addScaledVector(b, t * t);
      me.jumar.position.copy(b); me.tether.forEach((t, i) => place(t, P(i / 8), P((i + 1) / 8)));
    }
  }

  // ---------- Surroundings ----------
  let far, base, flakes;
  function buildFar() { // the range around you, seen across a sea of cloud
    if (far) { scene.remove(far); far.geometry.dispose(); }
    const NXF = 190, NZ = 110, p = [], idx = [];
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NXF; i++) {
      const z = -330 - Math.pow(j / NZ, 1.35) * 4300, x = (i / NXF - 0.5) * (1100 + -z * 1.75), q = ridged(x / 820 + 50, z / 820 + 50, seed + 60, 5), m = vn(x / 1300 + 9, z / 1300 + 9, seed + 70);
      p.push(x, Math.pow(q, 1.9) * (250 + 460 * m) * smooth(-300, -900, z) - 60, z);
    }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NXF; i++) { const a = j * (NXF + 1) + i, b = a + NXF + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); far = mesh(g, M.far, { cast: false }); far.receiveShadow = false; far.layers.set(1); far.frustumCulled = false; scene.add(far);
  }
  function makeGround() { // glacier and frozen lake at the foot of the wall
    base = new T.Group(); const g = new T.PlaneGeometry(90, 70, 1, 1); g.rotateX(-Math.PI / 2); g.translate(0, 0, -24); base.add(mesh(tint(g, 0xffffff), M.ledge, { cast: false }));
    for (let k = 0; k < 46; k++) { const x = (hash(k, 1) - 0.5) * 22, z = -6 + hash(k, 2) * 11, s = 0.06 + Math.pow(hash(k, 3), 3) * 0.6; if (Math.abs(x) < 1.9 && z > -1) continue; const m = mesh(G.rocks[k % 5], holdM.stone, { at: [x, s * 0.25, z], rot: [k, k * 2, k * 3], scale: s }); base.add(m); if (k % 3 === 0) { const c = mesh(ball1(), M.snow, { at: [x, s * 0.92, z] }); c.scale.set(s * 0.7, s * 0.2, s * 0.65); base.add(c); } }
    mergeStatic(base); scene.add(base);
  }
  function makeSnow() {
    const n = 1100, p = []; for (let i = 0; i < n * 3; i++) p.push(Math.random());
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    flakes = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uOff: { value: V(0, 0, 0) }, uC: { value: V(0, 0, 0) }, uSize: { value: 1 }, uCol: { value: new T.Color(1, 1, 1) }, uAmt: { value: 0.5 } },
      vertexShader: 'uniform vec3 uOff, uC; uniform float uSize, uAmt; varying float vA; void main(){ vec3 B = vec3(16., 11., 11.); vec3 q = position * B + uOff * (.7 + .6 * fract(position.x * 37.)); q = mod(q - uC, B) - B * .5; q += uC; vec4 m = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * m; gl_PointSize = uSize * (.6 + .9 * fract(position.y * 91.)) / -m.z; vA = step(fract(position.z * 53.), uAmt) * smoothstep(1.5, 4., -m.z); }',
      fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ float d = length(gl_PointCoord - .5); if (vA < .01) discard; gl_FragColor = vec4(uCol, vA * smoothstep(.5, .1, d) * .8); }' })); flakes.frustumCulled = false; flakes.layers.set(2); scene.add(flakes);
  }

  // Light for the current height: the sky colours come from main.js (day, night push, sunrise, morning).
  const light = V(0.5, 0.6, 0.6), LD = { day: V(0.62, 0.62, 0.55).normalize(), night: V(-0.5, 0.62, 0.62).normalize(), dawn: V(0.86, 0.3, 0.44).normalize() }, SD = { day: V(0.62, 0.62, -0.48).normalize(), dawn: V(0.315, 0.05, -1).normalize() };
  let bakedAt = -9, baked = [];
  function setLight(v) {
    const U = GX.U, F = GX.F, s = v.sky, n = s.night, d = s.dawn; U.uTop.value.setStyle(s.top); U.uMid.value.setStyle(s.mid); U.uBot.value.setStyle(s.bot).lerp(U.uMid.value, 0.4 * (1 - n) * (1 - d)); U.uNight.value = n; U.uDay.value = 1 - n * 0.93;
    U.uSunC.value.setRGB(1, lerp(0.93, 0.5, d), lerp(0.82, 0.22, d)); U.uGlow.value.setRGB(1, 0.6, 0.32).multiplyScalar((0.35 + d * 1.1) * (1 - n)); U.uSun.value.copy(SD.day).lerp(SD.dawn, d).normalize();
    light.copy(LD.day).lerp(LD.dawn, d).lerp(LD.night, smooth(0.4, 1, n)).normalize();
    GX.sun.color.copy(U.uSunC.value).lerp(new T.Color(0.42, 0.58, 1), n); GX.sun.intensity = lerp(lerp(3.1, 2.7, d), 0.34, n); GX.spot.intensity = 0.75 * n; GX.lantern.intensity = 0.7 * n + 0.05;
    F.uLitC.value.copy(GX.sun.color).multiplyScalar(lerp(0.62, 0.05, n)); F.uFogC.value.copy(U.uBot.value).lerp(U.uMid.value, 0.35); F.uLC.value.setRGB(1, 0.92, 0.75).multiplyScalar(0.7 * n);
    F.uMist.value = v.mist; F.uExp.value = lerp(1.15, 1.45, n); F.uBloom.value = lerp(0.42, 0.6, n);
    M.lamp.color.setRGB(1, 0.92, 0.72).multiplyScalar(0.8 + 16 * n); M.lantern.color.setRGB(1, 0.62, 0.24).multiplyScalar(2 + 9 * n); M.haloTea.color.setRGB(1.5, 0.85, 0.2).multiplyScalar(0.22 + 0.5 * n); M.haloO2.color.setRGB(0.25, 0.9, 1.7).multiplyScalar(0.5 + 0.3 * n); M.tent.emissiveIntensity = 0.75 * n + 0.02; M.crack.color.setRGB(5, 1.1, 0.16).multiplyScalar(1 - 0.4 * n);
    const key = [...U.uTop.value.toArray(), ...U.uMid.value.toArray(), ...U.uBot.value.toArray(), n * 0.3, d * 0.3];
    if (key.some((x, i) => !(Math.abs(x - baked[i]) < 0.018)) && v.time - bakedAt > 0.25) { baked = key; bakedAt = v.time; GX.bake(); }
  }

  // ---------- Per frame ----------
  const chunks = new Map(), rowsOn = new Map(); let lastRows = null, lastSeed = -1, eyeX = 0, wind = V(0, 0, 0);
  function clear() { for (const m of [chunks, rowsOn]) { for (const e of m.values()) freeGroup(e.g || e); m.clear(); } }
  const sig = (row) => row.cells.join() + row.tea;

  const S3 = (HC.scene3d = {
    init(canvas) {
      return !/[?&]2d(&|=|$)/.test(location.search) && GX.init(canvas);
    },
    // Builds the scene in small steps so the page keeps responding; resolves to false if anything fails.
    async load() {
      const q = /[?&]q=([0-3])/.exec(location.search), coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches, breathe = () => new Promise((r) => { setTimeout(r, 0); });
      try {
        for (const _ of GX.load(q ? +q[1] : coarse || GX.modest ? 1 : 2)) await breathe();
        GX.auto = !q; ({ scene, camera, mat: M } = GX);
        const std = (hex) => { const m = M.rock.clone(); m.color.copy(C(hex)).multiplyScalar(2.4); return m; };
        holdM.solid = std(0xa06a3c); holdM.loose = std(0x8d8a88); holdM.stone = std(0x7c746e); holdM.pit = new T.MeshStandardMaterial({ color: 0x06182f, roughness: 0.8, envMapIntensity: 0.3 });
        makeModels(); await breathe(); makeClimber(); makeGround(); makeSnow(); GX.bake(); await breathe();
        for (const _ of GX.compile([...Object.values(M), ...Object.values(holdM)].filter((m) => !m.isSpriteMaterial), ball1())) await breathe();
        ready = true;
      } catch (e) { console.warn('3D view unavailable, using the 2D view', e); return false; }
      return true;
    },
    resize() { GX.resize(); },
    // v: a snapshot of the game, built in main.js
    render(dt, v) {
      if (!ready) return; view = v; const camY = v.camRow * RH, top = v.playerY / v.colW, bot = (v.H - v.playerY) / v.colW, hw = v.W / 2 / v.colW, yT = camY + top, yB = camY - bot, eyeY = yB + (yT - yB) * 0.82;
      if (v.rows !== lastRows || v.level !== lastSeed) {
        clear(); lastRows = v.rows; sumRow = v.summitRow; sumY = sumRow * RH; ledgeY.length = 0; v.ledges.forEach((r) => ledgeY.push(r * RH));
        if (v.level !== lastSeed) { lastSeed = v.level; seed = 100 + v.level * 97; buildFar(); }
      }
      // camera: a shift lens, so the wall plane keeps its exact place on screen while everything else gets real depth
      eyeX += ((v.calm ? 0 : (v.colTo - 1) * 0.55 + Math.sin(v.time * 0.23) * 0.45) - eyeX) * Math.min(1, dt * 1.8);
      const sx = v.shakeX / v.colW, sy = -v.shakeY / v.colW, near = 0.5, k = near / DIST; camera.position.set(eyeX, eyeY, DIST); camera.updateMatrixWorld();
      camera.near = near; camera.projectionMatrix.makePerspective((-hw - eyeX - sx) * k, (hw - eyeX - sx) * k, (yT - eyeY - sy) * k, (yB - eyeY - sy) * k, near, camera.far); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

      const a = Math.max(0, Math.floor((yB - 3.4) / CHH)), b = Math.min(Math.floor((sumY + RH / 2) / CHH), Math.floor((yT + 1.2) / CHH)); let made = 0;
      for (const [c, g] of chunks) if (c < a - 1 || c > b + 2) { freeGroup(g); chunks.delete(c); }
      for (let c = a; c <= Math.min(b + 1, Math.floor((sumY + RH / 2) / CHH)); c++) if (!chunks.has(c)) { if (c > b && made) break; if (!v.rows[Math.min(sumRow, (c + 1) * CH + 1)]) break; const g = buildChunk(c); scene.add(g); chunks.set(c, g); made++; }
      const r0 = Math.max(0, Math.floor((yB - 1.2) / RH)), r1 = Math.min(sumRow, Math.ceil(yT / RH) + 1);
      for (const [i, e] of rowsOn) if (i < r0 || i > r1 || e.s !== sig(v.rows[i])) { freeGroup(e.g); rowsOn.delete(i); }
      let lamp = null, mirrorY = null;
      for (let i = r0; i <= r1; i++) {
        const row = v.rows[i]; if (!row || row.sky) continue; let e = rowsOn.get(i);
        if (!e) { e = { g: mergeStatic(buildRow(i, row)), s: sig(row) }; scene.add(e.g); rowsOn.set(i, e); }
        const ud = e.g.userData; if (ud.lantern && !lamp) lamp = ud.lantern;
        if (row.ledge && i > 0 && mirrorY === null && i * RH > yB - 0.3 && i * RH < eyeY - 0.15) mirrorY = i * RH;
        for (const h of ud.shaky || []) h.rotation.x = Math.sin(v.time * 16 + i) * 0.05;
        for (const st of ud.spin || []) { const p = (v.time * 0.45 + st.userData.steam) % 1; st.position.set(Math.sin(v.time * 2 + p * 5) * 0.03, 0.08 + p * 0.26, 0.05); st.scale.setScalar(0.08 + p * 0.14); st.material.opacity = Math.sin(p * Math.PI) * 0.6; }
      }
      base.visible = yB < 2.5; if (base.visible && mirrorY === null) mirrorY = 0;
      if (lamp) GX.lantern.position.copy(lamp); GX.lantern.visible = true; if (!lamp) GX.lantern.position.set(0, -99, 0);

      setLight(v); poseClimber(dt, v); poseRocks(v);
      GX.spot.position.set(me.pos.x, me.pos.y + 0.1, 3.4); GX.spot.target.position.set(me.pos.x * 0.8, me.pos.y + 0.75, 0); GX.spot.target.updateMatrixWorld();
      GX.F.uLP.value.copy(me.pos).add(t1.set(0, -0.1, 0.15)); GX.F.uLD.value.set(0, 0.86, 0.16).normalize();
      // the higher you are, the further the other summits sink below the horizon
      const h = v.altK; far.position.set(eyeX * 0.4, eyeY + lerp(-70, -470, Math.pow(h, 0.8)), 0); GX.F.uSea.value.set(eyeY - lerp(95, 330, h), lerp(24, 40, h), lerp(0.012, 0.02, h), lerp(0.0002, 0.00009, h));
      const wx = v.calm ? 0.3 : v.windX; wind.x += wx * dt; wind.y -= 0.25 * dt; wind.z += 0.12 * dt; GX.F.uWind.value.copy(wind); GX.U.uTime.value = v.time;
      const fu = flakes.material.uniforms; fu.uOff.value.x = wind.x * 1.8; fu.uOff.value.y -= dt * 0.9; fu.uOff.value.z = Math.sin(v.time * 0.3); fu.uC.value.set(0, camY + 1, 3); fu.uSize.value = GX.ren.domElement.height * 0.042 * (5.8 / (top + bot)); fu.uAmt.value = v.snowAmt; fu.uCol.value.setScalar(lerp(1.05, 0.35, v.sky.night));
      const mid = v.terrain(clamp(v.camRow + 1, 0, sumRow)); iceWall += ((mid === 'blueice' ? 1 : mid === 'ice' ? 0.7 : 0) - iceWall) * Math.min(1, dt * 2);
      GX.render({ focus: t1.set(0, camY + 0.6, -0.5), light, mirrorY, iceWall }); GX.watch(dt * 1000);
    },
  });
  let iceWall = 0;
  const pool = [];
  function poseRocks(v) { // falling stones and serac blocks
    let n = 0;
    for (const r of v.rocks) {
      if (r.phase === 'warn') continue; let m = pool[n]; if (!m) { m = mesh(G.rocks[0], M.rock); pool.push(m); scene.add(m); } n++;
      m.visible = true; m.geometry = r.ice ? G.serac[r.col] : G.rocks[r.col + 1]; m.material = r.ice ? M.ice : holdM.stone; m.scale.setScalar(r.ice ? 0.25 : 0.23); m.position.set(r.col - 1, v.toY(r.y), 0.42); m.rotation.set(r.rot * 0.8, r.rot * 0.45, r.rot * 0.3);
    }
    for (; n < pool.length; n++) pool[n].visible = false;
  }
})();
