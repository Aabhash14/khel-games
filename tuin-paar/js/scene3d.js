// The gorge in 3D, drawn on one canvas behind the page: stone terraces, river, cable, basket, forest and Himalaya.
// main.js stays in charge. Every frame this file reads where the page has put the tokens and the basket and draws them there,
// so taps, dragging, focus and screen readers keep working on the real buttons. Without WebGL2, or with 3D off, the flat scene stays.
import { CAST } from './cast.js';
import { createGfx, FOCAL } from './gfx.js';
import { createModels } from './models.js';

const KEY = 'tuin.3d';
const still = matchMedia('(prefers-reduced-motion: reduce)');
const pref = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
const setPref = (on) => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private mode */ } };

// Page layout in pixels, and how far from the camera each part stands. Row k of a bank stands on terrace k.
const HORIZON = 98; const FEET = 214; const ROW = 74; const LANE = 12.6;
const rowDepth = (k) => 13 - k * 1.3;
const PX = (d) => d / FOCAL; // metres per pixel at depth d

let T; let G = null; let S = null; let on = false; let loading = false; let raf = 0; let getState = null; let button = null;
const canvas = Object.assign(document.createElement('canvas'), { className: 'gl' });
canvas.setAttribute('aria-hidden', 'true');

// ---------- noise ----------
const hash = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
function n3(x, y, z) {
  const i = Math.floor(x); const j = Math.floor(y); const k = Math.floor(z); let u = x - i; let v = y - j; let w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const L = (a, b, t) => a + (b - a) * t; const e = (b, c) => L(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
  return L(L(e(0, 0), e(1, 0), v), L(e(0, 1), e(1, 1), v), w);
}
const fbm = (x, y, z, o = 4) => { let a = 0.5; let r = 0; for (let i = 0; i < o; i++) { r += a * n3(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; } return r / (1 - 0.5 ** o); };
const ridge = (x, y, z, o = 5) => { let a = 0.5; let r = 0; for (let i = 0; i < o; i++) { r += a * (1 - Math.abs(n3(x, y, z) * 2 - 1)); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; } return r / (1 - 0.5 ** o); };
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// ---------- geometry kit ----------
// Collects parts and merges them into one mesh per material, each part with a vertex colour and metre-scale UVs.
function kit() {
  const bins = new Map(); const nm = new T.Matrix3(); const v = new T.Vector3(); const n = new T.Vector3(); const Q = new T.Quaternion(); const E = new T.Euler();
  const K = {
    add(mat, geo, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], color = 0xffffff, uv = 1) {
      let b = bins.get(mat); if (!b) bins.set(mat, b = { p: [], n: [], u: [], c: [], i: [] });
      const m = new T.Matrix4().compose(new T.Vector3(...p), r.isQuaternion ? r : Q.setFromEuler(E.set(...r)), new T.Vector3(...s)); nm.getNormalMatrix(m);
      const g = geo.attributes; const o = b.p.length / 3; const c = new T.Color(color);
      for (let i = 0; i < g.position.count; i++) {
        v.fromBufferAttribute(g.position, i); n.fromBufferAttribute(g.normal, i);
        if (uv) { const ax = Math.abs(n.x); const ay = Math.abs(n.y); const az = Math.abs(n.z); const w = v.clone().multiply(new T.Vector3(...s)); if (ay > ax && ay > az) b.u.push(w.x * uv, w.z * uv); else if (ax > az) b.u.push(w.z * uv, w.y * uv); else b.u.push(w.x * uv, w.y * uv); }
        else b.u.push(g.uv.getX(i), g.uv.getY(i));
        v.applyMatrix4(m); n.applyMatrix3(nm).normalize(); b.p.push(v.x, v.y, v.z); b.n.push(n.x, n.y, n.z);
        if (g.color) b.c.push(c.r * g.color.getX(i), c.g * g.color.getY(i), c.b * g.color.getZ(i)); else b.c.push(c.r, c.g, c.b);
      }
      if (geo.index) for (const k of geo.index.array) b.i.push(o + k); else for (let i = 0; i < g.position.count; i++) b.i.push(o + i);
      return K;
    },
    bar(mat, a, b, r, color, sides = 8, r2 = r) { // a straight round bar between two points
      const p = new T.Vector3(...a); const d = new T.Vector3(...b).sub(p); const len = d.length();
      return K.add(mat, new T.CylinderGeometry(r2, r, len, sides), p.addScaledVector(d, 0.5).toArray(), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()), undefined, color);
    },
    merge(mat) { const b = bins.get(mat); const g = new T.BufferGeometry(); for (const [k, a, s] of [['position', b.p, 3], ['normal', b.n, 3], ['uv', b.u, 2], ['color', b.c, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(a, s)); g.setIndex(b.i); return g; },
    build(parent, cast = true) { for (const mat of bins.keys()) { const m = new T.Mesh(K.merge(mat), mat); m.castShadow = cast && !mat.isMeshBasicMaterial; m.receiveShadow = true; parent.add(m); } bins.clear(); },
  };
  return K;
}
function grid(nu, nv, f) { // a surface from f(u, v) -> [x, y, z]
  const p = []; const i = []; for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) p.push(...f(a / nu, b / nv));
  for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) { const k = b * (nu + 1) + a; i.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(i); g.computeVertexNormals(); return g;
}
const tint = (g, f) => { const p = g.attributes.position; const n = g.attributes.normal; const c = []; for (let i = 0; i < p.count; i++) c.push(...f(p.getX(i), p.getY(i), p.getZ(i), n.getY(i))); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); return g; };
function boulder(seed, detail = 4) { // a rounded, chipped stone
  const g = new T.IcosahedronGeometry(1, detail); const p = g.attributes.position; const v = new T.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const k = 0.62 + ridge(v.x * 1.1 + seed, v.y * 1.1, v.z * 1.1, 3) * 0.42 + fbm(v.x * 4 + seed, v.y * 4, v.z * 4, 3) * 0.16; v.multiplyScalar(k); p.setXYZ(i, v.x, Math.max(v.y, -0.55), v.z); }
  // weld the split faces so the normals are smooth
  const seen = new Map(); const pos = []; const idx = []; for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`; if (!seen.has(k)) { seen.set(k, pos.length / 3); pos.push(p.getX(i), p.getY(i), p.getZ(i)); } idx.push(seen.get(k)); }
  const out = new T.BufferGeometry(); out.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); out.setIndex(idx); out.computeVertexNormals(); return tint(out, () => [1, 1, 1]);
}

// ---------- materials ----------
function materials() {
  const glow = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) });
  return {
    cliff: G.land('cliff', { scale: 2.3, slope: [0.62, 0.9], top: 'grass', under: 'dirt', rock: 0xb09a86, topC: 0x7f8a4c, underC: 0xa88a68, wet: true, bump: 1.25 }),
    valley: G.land('valley', { scale: 4.2, slope: [0.34, 0.66], top: 'grass', under: 'grass', rock: 0x9a8878, topC: 0x5f7038, underC: 0x7d7440, wet: true, bump: 1.1 }),
    ridge: G.land('ridge', { scale: 26, slope: [0.3, 0.6], top: 'grass', under: 'grass', rock: 0x56605a, topC: 0x34482f, underC: 0x40502f }),
    peak: G.land('peak', { scale: 70, slope: [0.42, 0.62], top: 'snow', under: 'snow', rock: 0x7d7480, topC: 0x9a9fb0, bump: 1.5 }),
    wood: G.pbr('wood'), bamboo: G.pbr('bamboo', { side: T.DoubleSide }), steel: G.pbr('steel'), plaster: G.pbr('plaster'),
    rope: G.pbr('bamboo', { roughness: 1.6 }), gold: new T.MeshStandardMaterial({ color: 0xffc24a, roughness: 0.25, metalness: 1, vertexColors: true }),
    needles: G.sway(G.pbr('grass', { side: T.DoubleSide, metalness: 0 }), 'needles', 'position.y * position.y * .02', 'float ph = uTime * 1.3 + o.x * .4 + o.z * .3; transformed.x += sin(ph + position.y * 1.3) * k; transformed.z += cos(ph * .8) * k * .6;'),
    blades: G.sway(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.8 }), 'blades', 'position.y * position.y * 1.6', 'float ph = uTime * 2.1 + o.x * 2. + o.z; transformed.x += (sin(ph) + .5 * sin(ph * 2.3)) * k;'),
    lampL: glow(1, 0.5, 0.16), lampR: glow(1, 0.5, 0.16), lampB: glow(1, 0.5, 0.16), window: glow(5, 2.2, 0.6), flood: glow(1, 0.05, 0.03),
    white: new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, vertexColors: true }),
  };
}

// ---------- the valley that never changes: walls, forest, village, ridges, peaks ----------
const riverX = (d) => Math.sin((d - 13) * 0.055) * step(18, 60, d) * 5;                      // the river's middle line
const riverW = (d) => 1.75 + Math.max(0, d - 14) * 0.085 + (n3(d * 0.35, 3, 1) - 0.5) * 0.9; // and half its width
function valleyY(x, d) { // ground height above the cliffs
  const side = Math.sign(x - riverX(d)) || 1; const e = Math.abs(x - riverX(d)) - riverW(d);
  return -3.3 + step(0, 1, e) * 0.5 + Math.max(0, e - 1) * (0.2 + n3(d * 0.06, side, 9) * 0.14) + (fbm(x * 0.22, 5, d * 0.22) - 0.5) * 2.2 * step(0.5, 4, e) + step(58, 82, d) * 2.4 - step(15.1, 14.65, d) * 3; // the last term tucks the front edge in behind the terraces
}
function buildValley(root, M) {
  const K = kit(); const rand = rng(7);
  for (const side of [-1, 1]) {
    const g = grid(70, 120, (u, v) => {
      const d = 14.6 + 74 * v ** 1.5; const cx = riverX(d); const w = riverW(d); const cut = 0.42;
      if (u < cut) { // the cliff out of the water: strata and overhangs
        const t = u / cut; const y = -9 + t * (valleyY(cx + side * (w + 0.9), d) + 9); const layer = Math.floor(y * 1.7 + n3(d * 0.4, side, 2) * 1.5);
        return [cx + side * (w + t * 0.9 - (ridge(d * 0.32, y * 0.5, side * 4) - 0.5) * 1.5 * (1 - t * 0.7) - (hash(layer, side, 5) - 0.5) * 0.35), y, -d + (fbm(d * 0.7, y * 0.9, 8) - 0.5) * 0.9];
      }
      const t = (u - cut) / (1 - cut); const x = cx + side * (w + 0.9 + t ** 1.8 * (24 + d * 0.75)); return [x, valleyY(x, d), -d];
    });
    if (side < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const a = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = a; } }
    g.computeVertexNormals(); const n = g.attributes.normal; let sum = 0; for (let i = 0; i < n.count; i++) sum += n.getY(i); if (sum < 0) for (let i = 0; i < n.array.length; i++) n.array[i] *= -1;
    const m = new T.Mesh(flipToNormals(tint(g, (x, y, z) => { const k = 0.82 + n3(x * 0.3, y * 0.3, z * 0.3) * 0.36; return [k, k, k]; })), M.valley); m.castShadow = m.receiveShadow = true; root.add(m);
  }

  // blue pines: drooping star-shaped tiers, denser towards the top
  const tree = kit(); const tiers = 11;
  tree.add(M.wood, new T.CylinderGeometry(0.02, 0.075, 1.2, 7), [0, 0.6, 0], undefined, undefined, 0x5a4433);
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers; const r = 0.44 * (1 - t) ** 0.85 + 0.03; const y = 0.24 + t * 0.92; const pts = 13; const p = []; const idx = []; const c = []; const a0 = rand() * 6;
    p.push(0, y + 0.16, 0); c.push(0.55, 0.6, 0.5);
    for (let k = 0; k < pts * 2; k++) { const a = a0 + k / pts * Math.PI; const q = k % 2 ? 0.48 : 0.86 + rand() * 0.28; p.push(Math.cos(a) * r * q, y - r * (k % 2 ? 0.02 : 0.26), Math.sin(a) * r * q); const l = k % 2 ? 0.55 : 1.25; c.push(l, l, l * 0.9); idx.push(0, 1 + ((k + 1) % (pts * 2)), 1 + k); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals();
    tree.add(M.needles, g, undefined, undefined, undefined, 0x4c6338, 3);
  }
  const spots = []; const m4 = new T.Matrix4(); const q = new T.Quaternion(); const Y = new T.Vector3(0, 1, 0);
  for (let i = 0; i < 2600 && spots.length < 330; i++) {
    const d = 16 + 66 * rand() ** 1.25; const x = riverX(d) + (rand() - 0.5) * (18 + d * 1.35); const e = Math.abs(x - riverX(d)) - riverW(d);
    if (e < 1.3 || (d < 30 && Math.abs(x) < d * 0.17) || Math.abs(x) < d * 0.09 || n3(x * 0.16, 2, d * 0.16) < 0.36 || (x < 0 && d > 22 && d < 31 && e < 5) || (x > 0 && d > 25 && d < 34 && e < 6)) continue; // clearings for the chorten and the lodge
    const h = (2.1 + rand() * 1.9) * (d < 24 ? 0.85 : 1); spots.push(m4.compose(new T.Vector3(x, valleyY(x, d) - 0.1, -d), q.setFromAxisAngle(Y, rand() * 6.3), new T.Vector3(h * (0.85 + rand() * 0.3), h, h)).clone());
  }
  for (const mat of [M.needles, M.wood]) for (const near of [true, false]) { const set = spots.filter((s) => (s.elements[14] > -42) === near); const im = new T.InstancedMesh(tree.merge(mat), mat, set.length); set.forEach((s, i) => { im.setMatrixAt(i, s); const k = 0.7 + rand() * 0.6; im.setColorAt(i, new T.Color(k, k, k * 0.92)); }); im.castShadow = im.receiveShadow = near; im.frustumCulled = false; root.add(im); }

  // a chorten on the left bank: plinth, dome, eyes, thirteen gold rings
  { const d = 25; const x = riverX(d) - riverW(d) - 2.1; const y = valleyY(x, d) - 0.25; const W = 0xf4efe6;
    [[1.5, 0.35, 0], [1.2, 0.28, 0.35], [0.95, 0.22, 0.63]].forEach(([w, h, o]) => K.add(M.plaster, new T.BoxGeometry(w, h, w), [x, y + o + h / 2, -d], [0, 0.3, 0], undefined, W));
    K.add(M.plaster, new T.SphereGeometry(0.52, 28, 16, 0, 6.3, 0, 1.75), [x, y + 1.0, -d], undefined, [1, 0.95, 1], W).add(M.gold, new T.BoxGeometry(0.34, 0.28, 0.34), [x, y + 1.6, -d], [0, 0.3, 0]);
    for (let i = 0; i < 13; i++) K.add(M.gold, new T.CylinderGeometry(0.15 - i * 0.0095, 0.16 - i * 0.0095, 0.045, 14), [x, y + 1.78 + i * 0.05, -d]);
    K.add(M.gold, new T.SphereGeometry(0.07, 10, 8), [x, y + 2.48, -d]); }
  // a stone lodge on the right bank with lit windows and a slate roof
  { const d = 29; const x = riverX(d) + riverW(d) + 3; const y = valleyY(x, d) - 0.5; const r = [0, -0.35, 0]; const at = (a, b, c) => [x + a * Math.cos(0.35) - c * Math.sin(0.35), y + b, -d + a * Math.sin(0.35) + c * Math.cos(0.35)];
    K.add(M.plaster, new T.BoxGeometry(2.6, 1.7, 1.7), at(0, 0.85, 0), r, undefined, 0xc9b9a4);
    for (const s of [-1, 1]) K.add(M.wood, new T.BoxGeometry(3.1, 0.08, 1.25), at(0, 2.02, s * 0.52), [s * 0.62, -0.35, 0], undefined, 0x58606b);
    for (const a of [-0.8, 0, 0.8]) { K.add(M.wood, new T.BoxGeometry(0.46, 0.56, 0.06), at(a, 1.0, 0.86), r, undefined, 0x3f5f7a).add(M.window, new T.PlaneGeometry(0.32, 0.42), at(a, 1.0, 0.9), r); } }

  // forested ridges, then the snow range
  root.add(new T.Mesh(tint(flipToNormals(grid(150, 26, (u, v) => { const d = 84 + v * 110; const x = (u - 0.5) * d * 1.5; const off = Math.abs(x - 3) / d; return [x, -9 + v * 10 + (ridge(x * 0.028, 4, d * 0.028) * 10 + fbm(x * 0.3, 1, d * 0.3) * 1.6) * step(0, 0.5, v) * (0.22 + off * 1.7), -d]; })), () => [1, 1, 1]), M.ridge));
  const tops = [[-52, 330, 53, 58], [-41, 336, 48, 34], [30, 370, 30, 50], [76, 345, 52, 60], [104, 340, 40, 60], [-112, 340, 46, 70], [-6, 370, 40, 62], [150, 350, 48, 80], [-160, 350, 40, 70]];
  root.add(new T.Mesh(tint(flipToNormals(grid(300, 70, (u, v) => {
    const d = 250 + v * 150; const x = (u - 0.5) * 420; let h = 0; for (const [a, b, c, w] of tops) h = Math.max(h, c * Math.max(0, 1 - Math.hypot(x - a, (d - b) * 0.8) / w) ** 0.92);
    return [x + (n3(x * 0.06, 7, d * 0.06) - 0.5) * 5, h * (0.78 + ridge(x * 0.035, 2, d * 0.035) * 0.34) + ridge(x * 0.055, 8, d * 0.055, 6) * 11 * step(0, 14, h) - 6 + (ridge(x * 0.2, 3, d * 0.2, 3) - 0.6) * 3, -d];
  })), () => [1, 1, 1]), M.peak));
  K.build(root);
}
// make triangle winding agree with upward normals, so both faces of every slope light correctly
function flipToNormals(g) {
  const n = g.attributes.normal; const p = g.attributes.position; const ix = g.index.array; let up = 0; for (let i = 0; i < n.count; i++) up += n.getY(i);
  if (up < 0) for (let i = 0; i < n.array.length; i++) n.array[i] *= -1;
  const a = new T.Vector3(); const b = new T.Vector3(); const c = new T.Vector3(); const m = new T.Vector3();
  for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]).sub(a); c.fromBufferAttribute(p, ix[i + 2]).sub(a); m.fromBufferAttribute(n, ix[i]); if (b.cross(c).dot(m) < 0) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } }
  return g;
}

// ---------- the near gorge: rebuilt when the width or the number of rows changes ----------
function buildNear(root, M, W, rows) {
  const K = kit(); const rand = rng(23); const ledges = []; const tufts = [];
  for (let k = 0; k < rows; k++) { const d = rowDepth(k); ledges.push({ d, y: (HORIZON - FEET - 2 - k * ROW) * PX(d) }); }
  const last = ledges[rows - 1]; const high = last.y - 0.4; const low = high - 2.25; const bottom = low - 1.4;
  const sx = (px, d) => (px - W / 2) * PX(d); const bankPx = W * 0.357;

  for (const side of [-1, 1]) ledges.forEach(({ d, y }, k) => {
    // each terrace is one block of rock: a walkable top, a front face and a face over the river
    const inner = side * -sx(bankPx - 5, d); const outer = side * -sx(-70, d); const zf = -d + 0.5; const zb = k ? -ledges[k - 1].d + 0.1 : -d - 2.2; const s = side * 10 + k * 3;
    const shape = (x, py, z, top) => {
      const drop = y - py; const edge = Math.min(zf - z, (x - inner) * side); const layer = Math.floor(py * 2.6 + n3(x * 0.6, k, z * 0.6) * 1.4); const j = (hash(layer, s, 3) - 0.5) * 0.16 * step(0, 0.3, drop);
      const out = (ridge(x * 0.8 + s, py * 0.9, z * 0.8, 4) - 0.55) * 0.6 + (fbm(x * 3.1, py * 3.1, z * 3.1 + s, 3) - 0.5) * 0.16 + j; const a = 0.35 + 0.65 * step(0, 0.7, drop);
      return [x - side * out * a * (top ? step(0.7, 0, (x - inner) * side) : 1), py + (fbm(x * 2.2, s, z * 2.2, 3) - 0.5) * 0.09 - (top ? step(0.16, 0, edge) * 0.07 : 0), z + out * a * (top ? step(0.7, 0, zf - z) : 1)];
    };
    const wide = Math.abs(outer - inner); const deep = zf - zb; const tall = y - bottom; const n = (m) => Math.max(4, Math.round(m / 0.1)); const X = (u) => inner + (outer - inner) * u;
    const parts = [grid(n(wide), n(deep), (u, v) => shape(X(u), y, zb + deep * v, true)), grid(n(wide), n(tall), (u, v) => shape(X(u), y - tall * v, zf, false)), grid(n(deep), n(tall), (u, v) => shape(inner, y - tall * v, zb + deep * u, false))];
    const want = [[0, 1, 0], [0, 0, 1], [-side, 0, 0]];
    parts.forEach((g, i) => {
      const nn = g.attributes.normal; let dot = 0; for (let q = 0; q < nn.count; q++) dot += nn.getX(q) * want[i][0] + nn.getY(q) * want[i][1] + nn.getZ(q) * want[i][2]; if (dot < 0) { for (let q = 0; q < nn.array.length; q++) nn.array[q] *= -1; const ix = g.index.array; for (let q = 0; q < ix.length; q += 3) { const t = ix[q + 1]; ix[q + 1] = ix[q + 2]; ix[q + 2] = t; } }
      K.add(M.cliff, tint(g, (x, py, z) => { const c = (0.8 + n3(x * 0.9, py * 0.9, z * 0.9) * 0.4) * (i ? 1 - 0.35 * step(1.6, 0.2, py - bottom) : 1); return [c, c * 0.98, c * 0.95]; }));
    });
    // stones and grass along the lip, clear of where the feet go
    for (let i = 0; i < 9; i++) { const r = 0.05 + rand() * 0.11; const x = i < 3 ? inner + side * (0.05 + rand() * 0.2) : X(rand()); const z = i < 3 ? zf - rand() * deep * 0.8 : rand() < 0.5 ? zf - 0.03 : zb + 0.35 + rand() * 0.15; K.add(M.cliff, S.stones[i % 4], [x, y + r * 0.25, z], [0, rand() * 6, 0], [r * 1.3, r, r], 0xe8ded2); }
    for (let i = 0; i < 46; i++) { const f = rand(); tufts.push([f < 0.25 ? inner + side * rand() * 0.12 : X(rand()), y - 0.02 - (f > 0.8 ? 0.1 : 0), f < 0.25 ? zf - rand() * deep : f < 0.75 ? zf - 0.02 - rand() * 0.08 : zb + 0.3 + rand() * 0.2, 0.12 + rand() * 0.2]); }
  });

  // boulders in the river; the water shader is told where they are, for foam and wakes
  const rocks = [[-1.0, 15.2, 0.4, -0.1], [0.95, 17.2, 0.55, 0.12], [-1.6, 19, 0.6, 0.3], [2.0, 22, 0.75, 0.4], [-2.2, 25, 0.8, 0.45], [2.3, 31, 0.8, 0.3]];
  rocks.forEach(([x, d, r, o], i) => { K.add(M.cliff, S.stones[i % 4], [x, low + o, -d], [0, i * 1.7, 0], [r * 1.15, r * 1.05, r], 0xcfc6bc); }); S.rocks = rocks; S.low = low; S.high = high;

  // flood gauge: a painted stake wedged in a boulder; its top ring lights up as the river nears it
  { const x = 0.95; const z = -17.2; for (let y = low - 0.2, i = 0; y < high + 0.25; y += 0.25, i++) K.add(M.white, new T.CylinderGeometry(0.055, 0.055, 0.25, 12), [x, y + 0.125, z], undefined, undefined, i % 2 ? 0xf3ede2 : 0x1f448f);
    K.add(M.flood, new T.TorusGeometry(0.105, 0.045, 10, 28), [x, high + 0.02, z], [Math.PI / 2, 0, 0]).add(M.white, new T.SphereGeometry(0.075, 12, 8), [x, high + 0.4, z], undefined, undefined, 0xd7261e); }

  // cable: three twisted steel strands, and a slack hauling rope under it
  const cy = (px) => 8 + 64 * (px / W) * (1 - px / W); const cable = (px, o = 0) => [sx(px, LANE), (HORIZON - cy(px) - o) * PX(LANE), -LANE];
  const strand = (ph, r, tw, o, mat, color, tube) => { const pts = []; for (let i = 0; i <= 260; i++) { const px = -20 + (W + 40) * i / 260; const [x, y, z] = cable(px, o(px)); const a = ph + i * tw; pts.push(new T.Vector3(x, y + Math.sin(a) * r, z + Math.cos(a) * r)); } K.add(mat, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 320, tube, 4), undefined, undefined, undefined, color, 2); };
  for (let i = 0; i < 3; i++) strand(i * 2.09, 0.017, 0.8, () => 0, M.steel, 0xb8b4ae, 0.019);
  strand(0, 0.004, 1.6, (px) => 9 + 10 * Math.sin(Math.PI * px / W), M.rope, 0xd6ad74, 0.012);

  // timber towers: legs, braces, bolts, cable saddle, cairn, and a lantern on a bracket
  const y0 = ledges[0].y; const zt = -LANE - 0.75; const dt = -zt;
  for (const side of [-1, 1]) {
    const px = side < 0 ? 15 : W - 15; const x = sx(px, dt); const top = (HORIZON - 1) * PX(dt); const c = 0xa8764a;
    for (const a of [-1, 1]) K.bar(M.wood, [x + a * 0.2, y0 - 0.1, zt - a * 0.16], [x + a * 0.05, top, zt], 0.075, c, 12, 0.06);
    for (let i = 0; i < 4; i++) { const t = (i + 0.6) / 4.4; const y = y0 + (top - y0) * t; const w = 0.2 - 0.15 * t; K.bar(M.wood, [x - w - 0.06, y, zt + 0.07], [x + w + 0.06, y + (i % 2 ? 0.2 : -0.2) * 0.6, zt + 0.07], 0.034, 0x8d6340); for (const a of [-1, 1]) K.add(M.steel, new T.CylinderGeometry(0.018, 0.018, 0.04, 6), [x + a * w, y + a * (i % 2 ? 0.1 : -0.1) * 0.6, zt + 0.12], [Math.PI / 2, 0, 0], undefined, 0xc0bcb6); }
    K.add(M.steel, new T.TorusGeometry(0.1, 0.03, 8, 24), [x, top - 0.1, zt + 0.06], undefined, undefined, 0x9a958e); for (let i = 0; i < 5; i++) K.add(M.rope, new T.TorusGeometry(0.105, 0.014, 6, 18), [x, top - 0.42 - i * 0.03, zt], [Math.PI / 2, 0, 0], undefined, 0xd6ad74);
    for (let i = 0; i < 12; i++) { const r = 0.16 - i * 0.004; K.add(M.cliff, S.stones[i % 4], [x + (rand() - 0.5) * 0.7, y0 + 0.03 + (i > 7 ? 0.14 : 0), zt + (rand() - 0.3) * 0.45], [0, rand() * 6, 0], [r * 1.3, r * 0.8, r], 0xe0d6ca); }
    const lx = x - side * 0.42; const ly = top - 1.06; K.bar(M.wood, [x, ly + 0.36, zt + 0.05], [lx - side * 0.08, ly + 0.42, zt + 0.2], 0.026, 0x8d6340); lantern(K, M, side < 0 ? M.lampL : M.lampR, [lx, ly, zt + 0.19]); S.lamps[side < 0 ? 0 : 1].position.set(lx, ly + 0.02, zt + 0.24);
  }
  K.build(root);

  // two strings of printed prayer flags
  const flags = []; const line = (a, b, sag, count, size) => { const A = new T.Vector3(...a); const B = new T.Vector3(...b); const P = (t) => A.clone().lerp(B, t).add(new T.Vector3(0, -sag * 4 * t * (1 - t), 0)); K.add(M.rope, new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => P(i / 23))), 60, 0.008, 4), undefined, undefined, undefined, 0xefe3cf); for (let i = 0; i < count; i++) flags.push([P((i + 0.7) / (count + 0.4)), i % 5, size]); };
  const topY = (HORIZON - 12) * PX(dt); line([sx(15, dt), topY, zt - 0.05], [sx(W - 15, dt), topY, zt - 0.05], 0.72, 17, 0.36);
  line([sx(W - 15, dt), topY - 0.25, zt - 0.1], [riverX(25) - riverW(25) - 2.1, valleyY(riverX(25) - riverW(25) - 2.1, 25) + 2.2, -25], 1.5, 26, 0.34);
  const fk = kit(); const hues = [0x2a6fdb, 0xf6f2ea, 0xd7261e, 0x2e9e4f, 0xf2c230]; const fg = new T.PlaneGeometry(1, 1, 6, 6).translate(0, -0.5, 0);
  flags.forEach(([p, i, s]) => fk.add(S.flagMat, fg, p.toArray(), [0, 0, 0], [s * 0.85, s, 1], hues[i], 0)); fk.build(root); K.build(root);

  // grass blades
  const bl = []; const bc = []; for (let i = 0; i < 9; i++) { const a = i * 2.4; const r = 0.1 + (i % 3) * 0.12; const h = 0.6 + (i % 4) * 0.13; const x = Math.cos(a) * r; const z = Math.sin(a) * r; const lx = x * 2.6; const w = 0.07; for (const [f, g] of [[0, 0.5], [0.5, 1]]) { const at = (t, s) => [x + (lx - x) * t * t + s * w * (1 - t), h * t, z * (1 + t)]; bl.push(...at(f, -1), ...at(f, 1), ...at(g, 1), ...at(f, -1), ...at(g, 1), ...at(g, -1)); for (const t of [f, f, g, f, g, g]) bc.push(0.14 + t * 0.34, 0.18 + t * 0.32, 0.04 + t * 0.07); } }
  const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(bl, 3)); bg.setAttribute('color', new T.Float32BufferAttribute(bc, 3)); bg.setAttribute('normal', new T.Float32BufferAttribute(bl.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const im = new T.InstancedMesh(bg, M.blades, tufts.length); const o = new T.Object3D(); tufts.forEach(([x, y, z, h], i) => { o.position.set(x, y, z); o.rotation.y = rand() * 6; o.scale.set(h * 0.8, h, h * 0.8); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.receiveShadow = im.castShadow = true; im.frustumCulled = false; root.add(im);
  S.ledges = ledges;
}
function lantern(K, M, lamp, p) { // glass storm lantern
  const [x, y, z] = p; const c = 0x6f6a64; K.add(M.steel, new T.CylinderGeometry(0.085, 0.095, 0.05, 14), [x, y - 0.13, z], undefined, undefined, c).add(lamp, new T.SphereGeometry(0.062, 14, 12), [x, y, z], undefined, [1, 1.45, 1]).add(M.steel, new T.ConeGeometry(0.11, 0.09, 14), [x, y + 0.15, z], undefined, undefined, c).add(M.steel, new T.TorusGeometry(0.06, 0.009, 6, 18), [x, y + 0.23, z], undefined, undefined, c);
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78; K.bar(M.steel, [x + Math.cos(a) * 0.085, y - 0.12, z + Math.sin(a) * 0.085], [x + Math.cos(a) * 0.085, y + 0.12, z + Math.sin(a) * 0.085], 0.007, c, 5); }
}

// ---------- the basket: really woven, strip over stake ----------
function buildBasket(root, M, wpx) {
  const K = kit(); const m = PX(LANE); const w = wpx * m / 2 - 0.03; const dz = 0.46; const floor = -91 * m; const rim = floor + 0.44; const R = 0.2; const peri = [];
  { const seg = (x0, z0, x1, z1, n) => { for (let i = 0; i < n; i++) peri.push([x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n]); }; const arc = (cx, cz, a, n) => { for (let i = 0; i < n; i++) { const t = a + i / n * Math.PI / 2; peri.push([cx + Math.cos(t) * R, cz + Math.sin(t) * R]); } };
    const nx = Math.round(w * 26); seg(w, -dz + R, w, dz - R, 10); arc(w - R, dz - R, 0, 8); seg(w - R, dz, -w + R, dz, nx * 2); arc(-w + R, dz - R, Math.PI / 2, 8); seg(-w, dz - R, -w, -dz + R, 10); arc(-w + R, -dz + R, Math.PI, 8); seg(-w + R, -dz, w - R, -dz, nx * 2); arc(w - R, -dz + R, Math.PI * 1.5, 8); }
  while (peri.length % 8) peri.pop();
  const N = peri.length; const nor = peri.map((_, i) => { const a = peri[(i + N - 1) % N]; const b = peri[(i + 1) % N]; const x = b[1] - a[1]; const z = a[0] - b[0]; const l = Math.hypot(x, z) || 1; return [x / l, z / l]; });
  const strips = 7; const sh = (rim - floor + 0.06) / strips;
  for (let r = 0; r < strips; r++) { // bamboo strips, bulging over one stake and behind the next
    const y = floor - 0.06 + (r + 0.5) * sh; const flare = 1 + r * 0.006;
    const g = grid(N, 4, (u, v) => { const i = Math.round(u * N) % N; const o = Math.sin((i / 4 + r) * Math.PI + Math.PI / 4) * 0.022 + 0.008 * (1 - (v * 2 - 1) ** 2); return [(peri[i][0] + nor[i][0] * o) * flare, y + (v - 0.5) * sh * 0.88, (peri[i][1] + nor[i][1] * o) * flare]; });
    K.add(M.bamboo, g, undefined, undefined, undefined, [0xd9a865, 0xc58f4c, 0xe3b97a][r % 3], 3);
  }
  for (let i = 0; i < N; i += 4) K.bar(M.bamboo, [peri[i][0], floor - 0.07, peri[i][1]], [peri[i][0] * 1.05, rim + 0.02, peri[i][1] * 1.05], 0.013, 0x9a6a34, 6);
  for (let i = 0; i < 5; i++) K.add(M.wood, new T.BoxGeometry(w * 1.94, 0.035, 0.165), [0, floor, -0.36 + i * 0.18], undefined, undefined, i % 2 ? 0x9b7048 : 0x86603c);
  const loop = (y, s, t, mat, color, wind) => { const c = new T.CatmullRomCurve3(peri.filter((_, i) => i % 2 === 0).map(([x, z]) => new T.Vector3(x * s, y, z * s)), true); K.add(mat, new T.TubeGeometry(c, N, t, 8, true), undefined, undefined, undefined, color, 3); if (wind) for (let i = 0; i < N; i += 3) { const p = c.getPointAt(i / N); const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), c.getTangentAt(i / N)); K.add(M.rope, new T.TorusGeometry(t + 0.006, 0.009, 5, 10), p.toArray(), q, undefined, 0xe6c48c); } };
  loop(rim + 0.03, 1.055, 0.034, M.bamboo, 0xb47c3a, true); loop(floor - 0.07, 1, 0.026, M.bamboo, 0x8a5a2a);
  if (S.trim) S.trim.dispose();
  S.trim = new T.MeshBasicMaterial({ color: 0x000000 }); loop(rim + 0.074, 1.06, 0.014, S.trim);
  // spreader bar, ropes, pulley block with two grooved wheels
  const bar = -13 * m; K.bar(M.steel, [-w, bar, 0], [w, bar, 0], 0.024, 0x8b867f, 10); for (const s of [-1, 1]) { K.bar(M.steel, [s * 0.09, 0.02, 0.055], [s * 0.35, bar, 0], 0.012, 0x9a958e, 6); for (const z of [-1, 1]) K.bar(M.rope, [s * w * 0.97, bar, 0], [s * w * 1.02, rim, z * dz * 0.95], 0.015, 0xd6ad74, 7); K.add(M.rope, new T.TorusGeometry(0.036, 0.014, 6, 14), [s * w * 0.96, bar, 0], [0, Math.PI / 2, 0], undefined, 0xe6c48c); }
  K.add(M.steel, new T.BoxGeometry(0.34, 0.09, 0.025), [0, 0.02, 0.06], undefined, undefined, 0x7a756e).add(M.steel, new T.BoxGeometry(0.34, 0.09, 0.025), [0, 0.02, -0.06], undefined, undefined, 0x7a756e);
  lantern(K, M, M.lampB, [-w + 0.02, bar - 0.3, 0.1]); S.lampAt = new T.Vector3(-w + 0.02, bar - 0.28, 0.16); K.build(root);
  S.wheels = [-1, 1].map((s) => { const g = kit(); g.add(M.steel, new T.LatheGeometry([[0.02, -0.04], [0.09, -0.04], [0.095, -0.03], [0.07, 0], [0.095, 0.03], [0.09, 0.04], [0.02, 0.04]].map(([a, b]) => new T.Vector2(a, b)), 28), undefined, [Math.PI / 2, 0, 0], undefined, 0xc9c4bc); for (let i = 0; i < 5; i++) g.add(M.steel, new T.CylinderGeometry(0.012, 0.012, 0.09, 8), [Math.cos(i * 1.257) * 0.05, Math.sin(i * 1.257) * 0.05, 0], [Math.PI / 2, 0, 0], undefined, 0x55504a); const o = new T.Group(); g.build(o); o.position.set(s * 0.115, 0.085, 0); root.add(o); return o; });
}

// ---------- the cast ----------
// One material per character, so each can be dimmed alone. Fur, cloth and skin get fine noise and a soft sunlit edge; gloss comes from the models.
function coat() {
  return G.patch(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, metalness: 0, envMapIntensity: 0.9 }), 'cast', (s) => {
    s.uniforms.tNoise = G.U.tNoise; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform sampler2D tNoise;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vColor.a; float soft = smoothstep(.45, .7, vColor.a); { float n = texture2D(tNoise, vec2(vRest.x * 2.2 + vRest.z * 1.3, vRest.y * 1.1)).a * .5 + texture2D(tNoise, vRest.zy * vec2(1.7, .9) + vRest.x).g * .5; diffuseColor.rgb = pow(diffuseColor.rgb, vec3(.74)) * (1. + (n - .5) * .34 * soft); }')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (.2 + .3 * soft * pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.));');
  });
}
function actor(id) {
  if (S.actors[id]) return S.actors[id];
  const a = S.actors[id] = { g: new T.Group(), dir: 1, d: 13, seen: 0, walk: 0, x: 0, y: 0, mat: coat() }; a.g.visible = false; S.scene.add(a.g);
  Object.assign(a, S.model(id, a.mat)); a.spot = new T.Mesh(S.disc, S.discMat); a.spot.position.y = 0.025; a.spot.renderOrder = -1; a.g.add(a.mesh, a.spot); return a;
}
// Make the characters not on screen yet one at a time while the page is idle, so a puzzle opens without a hitch.
function prepare() {
  const id = Object.keys(CAST).find((k) => !S.actors[k]); if (!id) return;
  const go = () => { if (on && !getState().busy) actor(id); if (on) prepare(); }; if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 200);
}
// Small life: breathing heads, wagging tails, legs that step when someone moves, arms that haul when the basket does.
function pose3d(a, c, t, hauling) {
  const B = a.bones; const p = t + c.n * 1.9; const w = a.walk; const st = Math.sin(t * 15 + c.n);
  if (B.head) B.head.rotation.set(0, Math.sin(p * 0.7) * Math.sin(p * 0.31) * 0.35 - 0.12, Math.sin(p * 1.6) * 0.03 - (a.peck ? 0.9 * Math.max(0, Math.sin(p * 0.9) - 0.9) * 10 * Math.abs(Math.sin(p * 7)) : 0));
  if (B.tail) { const k = a.flop ? 0.35 : B.head ? 0.22 : 0.05; B.tail.rotation.set(B.head ? Math.sin(p * 2.3) * 0.16 : Math.sin(p * 1.5) * k, Math.sin(p * (a.flop ? 5 : 2.9)) * k, B.head ? 0 : Math.sin(p * 1.2) * 0.05); }
  for (const [n, s] of [['frontL', 1], ['frontR', -1], ['backL', -1], ['backR', 1]]) if (B[n]) B[n].rotation.z = st * s * 0.6 * w;
  const haul = CAST[c.id].pull ? hauling : 0; for (const [n, s] of [['armL', 1], ['armR', -1]]) if (B[n]) { if (CAST[c.id].pull) B[n].rotation.set(0, 0, -st * s * 0.6 * w * (1 - haul) + haul * (2.3 + Math.sin(t * 6) * s * 0.35)); else B[n].rotation.set(s * (Math.sin(p * 3) * 0.06 - w * (0.5 + st * 0.4)), 0, 0); }
}

// ---------- where things are ----------
const ID = { a: 1, b: 0 };
const turn = (el) => { const c = getComputedStyle(el); const m = c.transform === 'none' ? ID : new DOMMatrixReadOnly(c.transform); return { ang: Math.atan2(m.b, m.a) + (parseFloat(c.rotate) || 0) * Math.PI / 180, k: Math.hypot(m.a, m.b), o: Number(c.opacity) }; };
// From the page: basket pose, and for every token its feet, size and terrace.
function readPlay(st) {
  const o = canvas.getBoundingClientRect(); const b = st.basket; const r = b.getBoundingClientRect(); const bt = turn(b); const h = b.offsetHeight / 2;
  const cx = r.left + r.width / 2 - o.left; const cy = r.top + r.height / 2 - o.top; const pose = { w: b.offsetWidth, x: cx + Math.sin(bt.ang) * h, y: cy - Math.cos(bt.ang) * h, ang: bt.ang };
  const cast = st.tokens.filter((el) => el.isConnected).map((el, n) => {
    const q = el.getBoundingClientRect(); const t = turn(el); const seated = el.parentElement === st.seats; const ang = t.ang + (seated ? bt.ang : 0); const drop = (el.offsetHeight / 2 - 12) * t.k; const id = st.ids[el.dataset.i];
    return { id, n, size: CAST[id].size * t.k, x: q.left + q.width / 2 - o.left - Math.sin(ang) * drop, y: q.top + q.height / 2 - o.top + Math.cos(ang) * drop, ang, o: t.o, d: seated ? LANE : rowDepth(Math.round(el.offsetTop / ROW)), seated, dim: el.getAttribute('aria-disabled') === 'true' && !st.busy && !st.over, dir: Number(el.dataset.dir) || 1 };
  });
  return { pose, cast };
}
// On the home screen the goat and Didi ride back and forth on their own.
function readHome(W, t) {
  const bw = 130; const p = 0.5 - 0.5 * Math.cos(t * 0.5); const v = Math.sin(t * 0.5); const x = 12 + p * (W - bw - 24); const u = (x + bw / 2) / W; const y = 4 + 64 * u * (1 - u); const ang = -v * 0.05 + Math.sin(t * 1.7) * 0.012; const cx = x + bw / 2;
  const seat = (id, dx, n) => ({ id, n, size: CAST[id].size, x: cx + dx - Math.sin(ang) * 87, y: y + Math.cos(ang) * 87 + dx * Math.sin(ang), ang, o: 1, d: LANE, seated: true, dir: v < 0 ? -1 : 1 }); const stand = (id, px, n, dir) => ({ id, n, size: CAST[id].size, x: px, y: FEET, ang: 0, o: 1, d: 13, dir });
  return { pose: { w: bw, x: cx, y, ang }, cast: [seat('bakhra', -30, 0), seat('didi', 30, 1), stand('bagh', 58, 2, 1), stand('ghans', W - 88, 3, -1), stand('kukhura', W - 36, 4, -1)] };
}

// ---------- frame ----------
const view = { w: 0, h: 0, rows: 0, bw: 0, host: null };
function dispose(root) { root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); root.clear(); }
function fitTo(host, rows) {
  if (canvas.parentElement !== host) host.prepend(canvas);
  const w = host.clientWidth; const h = host.clientHeight; if (!w || !h) return false;
  if (w !== view.w || h !== view.h) G.resize(w, h, HORIZON);
  if (w !== view.w || rows !== view.rows) { dispose(S.near); buildNear(S.near, S.M, w, rows); S.level = null; }
  Object.assign(view, { w, h, rows, host }); return true;
}
function step3d(dt, st) {
  const calm = still.matches; const ease = (r) => (calm ? 1 : 1 - Math.exp(-dt * r)); const { U } = G; const M = S.M; S.t += calm ? 0 : dt; U.uTime.value = S.t;
  const home = st.screen === 'home'; const { pose, cast } = home ? readHome(view.w, S.t) : readPlay(st);
  if (pose.w !== view.bw) { dispose(S.basket); buildBasket(S.basket, M, pose.w); view.bw = pose.w; }

  // river: rises with the trips, over the ring in a flood
  const lvl = home ? 0.3 : st.level; const want = S.low + (S.high - S.low) * lvl + (st.flooded && !home ? 0.22 : 0); S.level = S.level == null ? want : S.level + (want - S.level) * ease(1.8);
  const wy = S.level + (calm ? 0 : Math.sin(S.t * 0.9) * 0.012); G.water.position.y = wy; U.uWaterY.value = wy; G.mist.value = 0.055 + lvl * 0.03;
  S.rocks.forEach(([x, d, r, o], i) => { const up = wy - S.low - o; G.rocks[i].set(x, -d, up < r * 0.8 ? r * Math.sqrt(Math.max(0.2, 1 - (Math.max(0, up) / r) ** 2)) : 0.01); });
  const near = Math.max(0, (lvl - 0.45) / 0.55); const beat = calm ? 1 : 0.75 + 0.25 * Math.sin(S.t * (2 + near * 4)); M.flood.color.setRGB(1, 0.07, 0.04).multiplyScalar(0.9 + near * 7 * beat);

  // basket on the cable; its lantern and rim light up when the load can go
  const m = PX(LANE); const x = (pose.x - view.w / 2) * m; S.basket.position.set(x, (HORIZON - pose.y - 4) * m, -LANE); S.basket.rotation.z = -pose.ang; const roll = -(x - S.lastX) / 0.09; if (Number.isFinite(roll)) S.wheels.forEach((o) => { o.rotation.z += roll; }); S.lastX = x;
  S.ready += ((home || st.ready ? 1 : 0) - S.ready) * ease(6); S.trim.color.setRGB(1, 0.62, 0.12).multiplyScalar(S.ready * 5);
  const flick = (i) => (calm ? 1 : 0.92 + 0.08 * Math.sin(S.t * 9 + i * 2) * Math.sin(S.t * 5.3 + i)); const lamp = [2.4 * flick(0), 2.4 * flick(1), (0.8 + S.ready * 2.6) * flick(2)];
  S.lamps[2].position.copy(S.lampAt).applyMatrix4((S.basket.updateMatrixWorld(), S.basket.matrixWorld));
  [M.lampL, M.lampR, M.lampB].forEach((mat, i) => { mat.color.setRGB(1, 0.46, 0.13).multiplyScalar(lamp[i] * 3.2); S.lamps[i].intensity = lamp[i] * 0.62; U.uLP.value[i].copy(S.lamps[i].position); U.uLC.value[i].setRGB(1, 0.5, 0.18).multiplyScalar(lamp[i] * 0.5); });

  // the cast
  S.frame++; const moving = Number.isFinite(roll) && Math.abs(roll) > 0.02 ? 1 : 0; S.haul += (moving - S.haul) * ease(7);
  for (const c of cast) {
    const a = actor(c.id); const first = a.seen !== S.frame - 1; a.seen = S.frame;
    const gone = Math.hypot(c.x - a.x, c.y - a.y); a.x = c.x; a.y = c.y; a.walk += ((!first && !c.seated && gone > 0.6 ? 1 : 0) - a.walk) * ease(12); if (calm) a.walk = 0;
    a.d = first ? c.d : a.d + (c.d - a.d) * ease(11); a.dir = first ? c.dir : a.dir + (c.dir - a.dir) * ease(8); const p = PX(a.d); const s = 70 * c.size * p; const breath = calm ? 1 : 1 + Math.sin(S.t * 2 + c.n * 1.9) * 0.01;
    a.g.visible = c.o > 0.02 && s > 0.01; a.g.position.set((c.x - view.w / 2) * p, (HORIZON - c.y) * p, -a.d + c.n * 0.004); a.g.rotation.z = -c.ang; a.g.scale.setScalar(Math.max(s, 0.01));
    // facing right, facing left, and through the camera in between; side-on in the basket so noses stay inside
    const yaw = c.seated ? Math.min(a.yaw, 0.32) + (CAST[c.id].human ? 0.45 : 0) : a.yaw; a.mesh.rotation.y = -Math.PI / 2 + a.dir * (Math.PI / 2 - yaw); a.mesh.scale.set(1, breath, 1); pose3d(a, c, S.t, c.seated && !calm ? S.haul : 0);
    a.spot.scale.setScalar(0.42); a.spot.visible = Math.abs(a.d - c.d) < 0.1; a.mat.color.setScalar(c.dim ? 0.5 : 1);
  }
  for (const id in S.actors) if (S.actors[id].seen !== S.frame) S.actors[id].g.visible = false;
}
const hostOf = (st) => (st.screen === 'home' ? document.querySelector('.hero-art') : st.screen === 'play' && st.ids ? document.querySelector('.scene') : null);
let last = 0; let frames = 0; let since = 0; let slow = 0; let lazy = 0; let fast = false;
function frame(ts) {
  raf = 0; if (!on || document.hidden) return; const st = getState(); const host = hostOf(st); if (!host) return;
  raf = requestAnimationFrame(frame); const gap = last ? ts - last : 33; if (!fast && !st.busy && gap < 24) return; // slower devices: 60 a second only while the basket moves
  if (!fitTo(host, Math.max(3, st.screen === 'play' ? Math.ceil(st.ids.length / 2) : 3))) return; last = ts; step3d(Math.min(0.1, gap / 1000), st); G.render();
  // too slow for this device: step the quality down, and from the bottom go back to the flat scene
  if (gap < 400 && ts > lazy) { frames++; since += gap; if (frames >= 40) { const avg = since / frames; frames = since = 0; slow = avg > 45 ? slow + 1 : 0; if (slow >= 3) { slow = 0; if (G.q > 0) G.setQuality(G.q - 1); else if (avg > 80) stop(); } } }
}
function kick() { if (on && !raf) { last = 0; lazy = performance.now() + 1500; raf = requestAnimationFrame(frame); } }

// ---------- start and stop ----------
const script = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
async function build() {
  G = createGfx(canvas); if (!G) throw new Error('no WebGL2'); await G.init();
  S = { scene: G.scene, t: 3, frame: 1, actors: {}, near: new T.Group(), basket: new T.Group(), ready: 0, haul: 0, level: null, lastX: NaN, stones: [1, 5, 9, 14].map((s) => boulder(s)) }; S.M = materials(); const { scene } = G;
  S.lamps = [0, 1, 2].map(() => { const l = new T.PointLight(0xff9440, 1, 6, 2); scene.add(l); return l; }); scene.add(new T.HemisphereLight(0xffe6d0, 0x3a4a48, 0.75)); const fill = new T.DirectionalLight(0xbcd0ff, 0.55); fill.position.set(-4, 5, 10); scene.add(fill);
  S.model = createModels(T); S.disc = new T.CircleGeometry(1, 28).rotateX(-Math.PI / 2).scale(1, 1, 0.5);
  const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new T.CanvasTexture(c); t.anisotropy = 8; t.encoding = T.sRGBEncoding; return t; };
  S.discMat = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, map: cv(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#000000c8'); g.addColorStop(0.5, '#00000070'); g.addColorStop(1, '#00000000'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }) });
  // printed cotton: a framed block with a wind horse and lines of prayer
  const print = cv(128, 128, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128); x.strokeStyle = x.fillStyle = '#00000088'; x.lineWidth = 2; x.strokeRect(10, 14, 108, 104); const r = rng(5); for (let i = 0; i < 11; i++) for (let q = 16; q < 110;) { const w = 3 + r() * 8; if (i < 3 || i > 7 || q < 36 || q > 88) x.fillRect(q, 20 + i * 9, w, 3.5); q += w + 3; } x.beginPath(); x.ellipse(62, 70, 15, 7, 0, 0, 7); x.fill(); x.fillRect(50, 72, 3, 15); x.fillRect(58, 72, 3, 15); x.fillRect(68, 72, 3, 15); x.fillRect(74, 72, 3, 15); x.fillRect(74, 52, 5, 18); x.fillRect(76, 50, 10, 6); x.beginPath(); x.moveTo(62, 62); x.lineTo(56, 48); x.lineTo(68, 48); x.fill(); });
  S.flagMat = G.sway(new T.MeshStandardMaterial({ map: print, vertexColors: true, side: T.DoubleSide, roughness: 0.9, emissive: 0x221a12 }), 'flags', '1. - uv.y', 'float ph = uTime * 3.2 + position.x * 2.6 - position.z; transformed.z += (sin(ph - k * 2.4) * .11 + sin(ph * 1.7 + position.x * 5.) * .04 - .05) * k; transformed.x += sin(ph * .6) * .05 * k; transformed.y += k * k * .05 * (1. + sin(ph));');
  const wg = grid(24, 90, (u, v) => { const d = 8 + 84 * v ** 1.6; const cx = riverX(d); const w = riverW(d) + 1.6; return [cx + (u - 0.5) * 2 * w, 0, -d]; }); { const p = wg.attributes.position; const sh = []; for (let i = 0; i < p.count; i++) { const d = -p.getZ(i); sh.push(1.45 + (riverW(d) - 1.45) * step(14, 19, d) - Math.abs(p.getX(i) - riverX(d))); } wg.setAttribute('shore', new T.Float32BufferAttribute(sh, 1)); }
  G.water = new T.Mesh(flipToNormals(wg), G.waterMat()); G.water.receiveShadow = true; G.water.frustumCulled = false;
  const far = new T.Group(); buildValley(far, S.M); scene.add(far, S.near, S.basket, G.water);
}
async function start() {
  if (on || loading) return; loading = true;
  try {
    if (!G) {
      if (!globalThis.THREE) await script(new URL('./vendor/three.min.js', import.meta.url).href); T = globalThis.THREE;
      await build(); const st = getState(); const home = document.querySelector('.hero-art'); let q = matchMedia('(pointer: coarse)').matches ? 1 : 2; G.setQuality(q);
      // draw once off the page to compile and to time this GPU, then pick the best level it holds with room to spare
      const w = document.getElementById('stage').clientWidth || 380; G.resize(w, 420, HORIZON); buildNear(S.near, S.M, w, 3); Object.assign(view, { w, h: 420, rows: 3, host: home });
      const calmSt = { ...st, screen: 'home' }; for (const c of readHome(w, 0).cast) { actor(c.id); await new Promise((r) => setTimeout(r)); } step3d(0.016, calmSt);
      await G.warm(); let ms; for (; ; q--) { if (q !== G.q) G.setQuality(q); G.render(); ms = 1e3; for (let i = 0; i < 4; i++) { await new Promise((r) => setTimeout(r, 30)); ms = Math.min(ms, G.bench()); } /* the best run counts: an idle GPU needs a moment to wake */ if (ms < 18 || q === 0) break; } fast = ms < 8; S.ms = ms;
      canvas.addEventListener('webglcontextrestored', kick);
    }
    if (!pref()) return; // switched off again while loading
    on = true; document.documentElement.classList.add('has3d'); kick(); prepare();
  } catch (e) { console.warn('3D gorge off:', e); G = null; if (button) button.hidden = true; } finally { loading = false; paint(); }
}
function stop() { on = false; cancelAnimationFrame(raf); raf = 0; canvas.remove(); document.documentElement.classList.remove('has3d'); paint(); }
const paint = () => { if (button) button.setAttribute('aria-pressed', String(on)); };

/** get() returns { screen, ids, tokens, basket, seats, level, flooded, ready, busy, over }; btn is the 3D switch. */
export function attach3d(get, btn) {
  getState = get; button = btn; paint();
  btn.addEventListener('click', () => { if (on) { setPref(false); stop(); } else { setPref(true); start(); } });
  document.addEventListener('visibilitychange', kick); addEventListener('resize', kick);
  const boot = () => { if (pref()) start(); }; if (document.readyState === 'complete') boot(); else addEventListener('load', boot);
  return { kick, get info() { return { on, q: G && G.q, ms: S && S.ms, G, S, view }; } };
}
