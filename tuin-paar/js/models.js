// The 12 characters as real 3D models, built in code. Bodies are soft shapes melted together (a signed distance field turned into a mesh),
// small crisp parts (eyes, whiskers, kernels, blades) are added on top, and every model carries bones so it can look round, walk and wag.
// Model space: +x is forward, y is up from the feet, z is sideways, and everyone is about 1 tall; size comes from cast.js.

const FINE = 0.017; const BLOCK = 4; // mesh cell size, and cells per block when skipping empty space

export function createModels(T) {
  const V = (p) => new T.Vector3(...p);
  const rgb = (hex) => { const c = new T.Color(hex).convertSRGBToLinear(); return [c.r, c.g, c.b]; };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const wave = (x, y, z) => Math.sin(x * 23 + y * 11) * Math.sin(y * 19 - z * 17 + 1) * Math.sin(z * 13 + x * 7 + 2);

  function maker() {
    const prims = []; const bones = [{ name: 'body', at: [0, 0, 0], parent: -1 }]; const out = { p: [], n: [], c: [], si: [], sw: [], i: [] };
    const boneOf = (name) => Math.max(0, bones.findIndex((b) => b.name === name));
    const M = {
      paint: null, floor: null, rough: 0.72,
      bone(name, at, parent = 'body') { bones.push({ name, at, parent: boneOf(parent) }); return M; },
      // soft shapes: k is how far a shape melts into what is already there
      cone(a, b, ra, rb, color, bone = 'body', k = 0.04) {
        const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const L = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1e-9;
        prims.push({ k, c: rgb(color), b: boneOf(bone), lo: a.map((v, i) => Math.min(v - ra, b[i] - rb)), hi: a.map((v, i) => Math.max(v + ra, b[i] + rb)),
          f: (x, y, z) => { x -= a[0]; y -= a[1]; z -= a[2]; let t = (x * d[0] + y * d[1] + z * d[2]) / L; t = t < 0 ? 0 : t > 1 ? 1 : t; x -= d[0] * t; y -= d[1] * t; z -= d[2] * t; return Math.sqrt(x * x + y * y + z * z) - ra - (rb - ra) * t; } });
        return M;
      },
      ball(c, r, color, bone = 'body', k = 0.04, rot = null) {
        const e = new T.Matrix4().makeRotationFromEuler(new T.Euler(...(rot || [0, 0, 0]))).elements; const R = Math.max(...r); const [a, b, g] = r;
        prims.push({ k, c: rgb(color), b: boneOf(bone), lo: c.map((v) => v - R), hi: c.map((v) => v + R),
          f: (x, y, z) => {
            x -= c[0]; y -= c[1]; z -= c[2]; if (rot) { const u = x * e[0] + y * e[1] + z * e[2]; const v = x * e[4] + y * e[5] + z * e[6]; z = x * e[8] + y * e[9] + z * e[10]; x = u; y = v; }
            x /= a; y /= b; z /= g; const p = Math.sqrt(x * x + y * y + z * z); if (p < 1e-4) return -Math.min(a, b, g); x /= a; y /= b; z /= g; return p * (p - 1) / Math.sqrt(x * x + y * y + z * z);
          } });
        return M;
      },
      chain(pts, r, color, bone, k) { pts = new T.CatmullRomCurve3(pts.map(V)).getSpacedPoints(pts.length * 3).map((q) => q.toArray()); for (let i = 1; i < pts.length; i++) { const at = (j) => r[0] + (r[1] - r[0]) * j / (pts.length - 1); M.cone(pts[i - 1], pts[i], at(i - 1), at(i), color, bone, i === 1 ? k : 0); } return M; },
      both(f) { f(1, 'L'); f(-1, 'R'); return M; },
      // where a ray from inside leaves the body, so eyes and noses always sit on the skin
      skin(from, dir, sink = 0) { const d = V(dir).normalize(); let t = 0; for (let i = 0; i < 60; i++) { const s = dist(prims, from[0] + d.x * t, from[1] + d.y * t, from[2] + d.z * t); if (s > -0.0005) break; t += Math.max(0.0015, -s * 0.7); } t -= sink; return [from[0] + d.x * t, from[1] + d.y * t, from[2] + d.z * t]; },
      // crisp parts
      mesh(g, color, bone = 'body', gloss = 0.6) { // bone: a name, or a function of the vertex giving [name, weight]
        const o = out.p.length / 3; const c = typeof color === 'function' ? color : ((q) => () => q)(rgb(color)); const P = g.attributes.position; const N = g.attributes.normal;
        for (let i = 0; i < P.count; i++) {
          const x = P.getX(i); const y = P.getY(i); const z = P.getZ(i); const [name, w] = typeof bone === 'function' ? bone(x, y, z) : [bone, 1];
          out.p.push(x, y, z); out.n.push(N.getX(i), N.getY(i), N.getZ(i)); out.c.push(...c(x, y, z), gloss); out.si.push(boneOf(name), 0, 0, 0); out.sw.push(w, 1 - w, 0, 0);
        }
        for (const i of g.index.array) out.i.push(o + i); return M;
      },
      bead(at, r, color, bone, gloss = 0.3, rot = [0, 0, 0], seg = 14) { return M.mesh(new T.SphereGeometry(1, seg, Math.ceil(seg * 0.7)).applyMatrix4(new T.Matrix4().compose(V(at), new T.Quaternion().setFromEuler(new T.Euler(...rot)), Array.isArray(r) ? V(r) : V([r, r, r]))), color, bone, gloss); },
      tube(pts, r0, r1, color, bone, gloss = 0.6, closed = false) {
        const curve = new T.CatmullRomCurve3(pts.map(V), closed); const n = Math.max(6, pts.length * 5); const g = new T.TubeGeometry(curve, n, 1, 7, closed); const P = g.attributes.position; const N = g.attributes.normal;
        for (let i = 0; i < P.count; i++) { const t = Math.floor(i / 8) / n; const r = r0 + (r1 - r0) * t; const k = r - 1; P.setXYZ(i, P.getX(i) + N.getX(i) * k, P.getY(i) + N.getY(i) * k, P.getZ(i) + N.getZ(i) * k); }
        return M.mesh(g, color, bone, gloss);
      },
      blade(pts, width, out3, color, bone, cup = 0.3, gloss = 0.55) { // a leaf along a curve, edges curled toward out3
        const curve = new T.CatmullRomCurve3(pts.map(V)); const o = V(out3).normalize(); const n = 12; const m = 4; const p = []; const ix = []; const s = new T.Vector3();
        for (let i = 0; i <= n; i++) { const t = i / n; const c = curve.getPoint(t); s.crossVectors(curve.getTangent(t), o).normalize(); const w = width * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.7; for (let j = 0; j <= m; j++) { const u = j / m * 2 - 1; const b = cup * w * u * u; p.push(c.x + s.x * w * u + o.x * b, c.y + s.y * w * u + o.y * b, c.z + s.z * w * u + o.z * b); } }
        for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j; ix.push(a, a + 1, a + m + 1, a + 1, a + m + 2, a + m + 1); }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return M.mesh(g, color, bone, gloss);
      },
      eye(from, dir, r, bone, color = 0x1d1512) { const at = M.skin(from, dir, r * 0.35); const d = V(dir).normalize(); M.bead(at, [r, r * 1.25, r], color, bone, 0.12); return M.bead([at[0] + d.x * r * 0.75 + r * 0.2, at[1] + r * 0.6, at[2] + d.z * r * 0.72], r * 0.34, 0xffffff, bone, 0.2, undefined, 8); },
      done(extra) { if (prims.length) surface(prims, out, M); return { ...out, bones, ...extra }; },
    };
    return M;
  }

  function dist(list, x, y, z) {
    let d = 1e3; for (const p of list) { const e = p.f(x, y, z); if (p.k > 0) { const h = Math.max(p.k - Math.abs(d - e), 0) / p.k; d = Math.min(d, e) - h * h * p.k * 0.25; } else if (e < d) d = e; } return d;
  }

  // Surface nets over the field, skipping blocks the surface cannot reach; then each vertex is pulled onto the exact surface.
  function surface(prims, out, M) {
    const H = FINE; const lo = [0, 1, 2].map((a) => Math.min(...prims.map((p) => p.lo[a])) - 0.04); const n = [0, 1, 2].map((a) => Math.ceil((Math.max(...prims.map((p) => p.hi[a])) + 0.04 - lo[a]) / H / BLOCK) * BLOCK);
    const sx = n[0] + 1; const sy = n[1] + 1; const val = new Float32Array(sx * sy * (n[2] + 1)).fill(9); const at = (i, j, k) => i + sx * (j + sy * k);
    const field = (list, x, y, z) => { const d = dist(list, x, y, z); return M.floor == null ? d : Math.max(d, M.floor - y); };
    const reach = BLOCK * H * 0.87; const blocks = []; const near = new Map(); const bx = n[0] / BLOCK; const by = n[1] / BLOCK;
    for (let c = 0; c < n[2]; c += BLOCK) for (let b = 0; b < n[1]; b += BLOCK) for (let a = 0; a < n[0]; a += BLOCK) {
      const x = lo[0] + (a + BLOCK / 2) * H; const y = lo[1] + (b + BLOCK / 2) * H; const z = lo[2] + (c + BLOCK / 2) * H; if (Math.abs(field(prims, x, y, z)) > reach * 1.9) continue;
      const ds = prims.map((p) => p.f(x, y, z)); const m = Math.min(...ds); const list = prims.filter((p, i) => ds[i] < m + reach * 2.6 + p.k); blocks.push([a, b, c]); near.set(a / BLOCK + bx * (b / BLOCK + by * c / BLOCK), list);
      for (let k = c; k <= c + BLOCK; k++) for (let j = b; j <= b + BLOCK; j++) for (let i = a; i <= a + BLOCK; i++) { const q = at(i, j, k); if (val[q] === 9) val[q] = field(list, lo[0] + i * H, lo[1] + j * H, lo[2] + k * H); }
    }
    const id = new Int32Array(val.length).fill(-1); const base = out.p.length / 3; let count = 0; const edges = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) edges.push([a, a | b]);
    const v = new Float32Array(8);
    for (const [a, b, c] of blocks) {
      const list = near.get(a / BLOCK + bx * (b / BLOCK + by * c / BLOCK));
      for (let k = c; k < c + BLOCK; k++) for (let j = b; j < b + BLOCK; j++) for (let i = a; i < a + BLOCK; i++) {
        let mask = 0; for (let q = 0; q < 8; q++) { v[q] = val[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (v[q] < 0) mask |= 1 << q; } if (!mask || mask === 255) continue;
        let x = 0; let y = 0; let z = 0; let m = 0; for (const [p, q] of edges) { if ((v[p] < 0) === (v[q] < 0)) continue; const t = v[p] / (v[p] - v[q]); const d = q ^ p; x += (p & 1) + (d === 1 ? t : 0); y += (p >> 1 & 1) + (d === 2 ? t : 0); z += (p >> 2) + (d === 4 ? t : 0); m++; }
        x = lo[0] + (i + x / m) * H; y = lo[1] + (j + y / m) * H; z = lo[2] + (k + z / m) * H;
        const e = 0.004; let gx; let gy; let gz; const f = (q, w, r) => field(list, q, w, r);
        { const p0 = f(x + e, y - e, z - e); const p1 = f(x - e, y - e, z + e); const p2 = f(x - e, y + e, z - e); const p3 = f(x + e, y + e, z + e); const d = (p0 + p1 + p2 + p3) / 4; gx = p0 - p1 - p2 + p3; gy = p2 + p3 - p0 - p1; gz = p1 + p3 - p0 - p2; const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; const t = Math.max(-H, Math.min(H, d)) * 0.9; x -= gx * t; y -= gy * t; z -= gz * t; }
        // colour comes from the nearest shape with a thin soft edge; bone weights blend much wider, so joints bend smoothly
        const ds = list.map((p) => p.f(x, y, z)); const near0 = Math.min(...ds); let cr = 0; let cg = 0; let cb = 0; let cw = 0; const bw = {};
        list.forEach((p, q) => { const o = ds[q] - near0; const w = Math.exp(-o / 0.005); cr += p.c[0] * w; cg += p.c[1] * w; cb += p.c[2] * w; cw += w; bw[p.b] = Math.max(bw[p.b] || 0, Math.exp(-o / 0.022)); });
        let col = [cr / cw, cg / cw, cb / cw]; let rough = M.rough; if (M.paint) { const r = M.paint(col, x, y, z, gx, gy, gz); if (r) col = r; }
        const top = Object.entries(bw).sort((p, q) => q[1] - p[1]).slice(0, 4); const sum = top.reduce((s, q) => s + q[1], 0);
        out.p.push(x, y, z); out.n.push(gx, gy, gz); out.c.push(...col, rough); for (let q = 0; q < 4; q++) { out.si.push(top[q] ? Number(top[q][0]) : 0); out.sw.push(top[q] ? top[q][1] / sum : 0); }
        id[at(i, j, k)] = base + count++;
      }
    }
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) out.i.push(a, c, b, a, d, c); else out.i.push(a, b, c, a, c, d); };
    for (const [a, b, c] of blocks) for (let k = Math.max(1, c); k < c + BLOCK; k++) for (let j = Math.max(1, b); j < b + BLOCK; j++) for (let i = Math.max(1, a); i < a + BLOCK; i++) {
      const s = val[at(i, j, k)] < 0; const g = (x, y, z) => id[at(i - x, j - y, k - z)];
      if (s !== val[at(i + 1, j, k)] < 0) quad(g(0, 1, 1), g(0, 0, 1), g(0, 0, 0), g(0, 1, 0), !s);
      if (s !== val[at(i, j + 1, k)] < 0) quad(g(1, 0, 1), g(1, 0, 0), g(0, 0, 0), g(0, 0, 1), !s);
      if (s !== val[at(i, j, k + 1)] < 0) quad(g(1, 1, 0), g(0, 1, 0), g(0, 0, 0), g(1, 0, 0), !s);
    }
  }

  // ---------- shared bodies ----------
  // Four legs and a trunk. L: half the distance between the leg pairs, H: height of the spine, r: [hip, belly, chest], leg: [top, foot], w: half the stance.
  function fourLegs(M, { L, H, r, leg, w, color, foot = color, paw = 1.25 }) {
    M.bone('head', [L + 0.04, H + 0.06, 0]).bone('tail', [-L - r[0] * 0.8, H + 0.05, 0]);
    M.cone([-L, H, 0], [0, H - 0.015, 0], r[0], r[1], color, 'body', 0).cone([0, H - 0.015, 0], [L, H, 0], r[1], r[2], color, 'body', 0.05);
    M.both((s, n) => {
      const z = s * w; M.bone(`front${n}`, [L, H - 0.05, z]).bone(`back${n}`, [-L, H - 0.05, z]);
      M.ball([L, H - 0.05, z * 0.9], [leg[0] * 1.25, leg[0] * 1.7, leg[0]], color, 'body', 0.05).cone([L + 0.005, H - 0.1, z], [L + 0.012, H * 0.42, z], leg[0], leg[1] * 1.1, color, `front${n}`, 0.05).cone([L + 0.012, H * 0.42, z], [L, 0.045, z], leg[1] * 1.1, leg[1], color, `front${n}`, 0.03).ball([L + 0.022, 0.032, z], [leg[1] * paw * 1.3, 0.034, leg[1] * paw], foot, `front${n}`, 0.02);
      M.ball([-L - 0.005, H - 0.06, z * 0.9], [leg[0] * 1.6, leg[0] * 2, leg[0] * 1.1], color, 'body', 0.05).cone([-L + 0.01, H - 0.12, z], [-L - 0.045, H * 0.4, z], leg[0] * 1.15, leg[1] * 1.15, color, `back${n}`, 0.05).cone([-L - 0.045, H * 0.4, z], [-L - 0.015, 0.045, z], leg[1] * 1.15, leg[1], color, `back${n}`, 0.03).ball([-L + 0.012, 0.032, z], [leg[1] * paw * 1.3, 0.034, leg[1] * paw], foot, `back${n}`, 0.02);
    });
  }
  function person({ skin, hair, shirt, trousers, shoes, long }) {
    const M = maker(); M.rough = 0.78;
    M.bone('head', [0, 0.67, 0]).ball([0, 0.415, 0], [0.078, 0.07, 0.1], trousers, 'body', 0);
    M.both((s, n) => { const z = s * 0.056; M.bone(`front${n}`, [0, 0.39, z]); M.cone([0, 0.38, z], [0.008, 0.21, z], 0.058, 0.047, trousers, `front${n}`, 0.025).cone([0.008, 0.21, z], [0, 0.07, z], 0.047, 0.042, trousers, `front${n}`, 0.02).ball([0.028, 0.034, z], [0.07, 0.036, 0.042], shoes, `front${n}`, 0); });
    M.ball([0.002, 0.57, 0], [0.082, 0.115, 0.118], shirt, 'body', 0).cone([0, 0.5, 0], [0, long ? 0.355 : 0.44, 0], 0.09, long ? 0.118 : 0.096, shirt, 'body', 0.05);
    { const cloth = rgb(shirt); const leg = rgb(trousers); const gold = rgb(0xf2c230); const hem = long ? 0.262 : 0.405; M.paint = (c, x, y, z) => { if (y > 0.66 || (c[0] > 0.3 && c[2] < 0.16 && c[1] < 0.26 && !long && Math.abs(z) > 0.118) || (Math.abs(z) > 0.122 && y < 0.56)) return c; if (y > 0.1 && y < hem) return leg; if (y >= hem && y < 0.52) return long && y < hem + 0.022 ? gold : cloth; return c; }; }
    M.both((s, n) => { const z = s; M.bone(`arm${n}`, [0, 0.63, z * 0.11]); M.cone([0, 0.625, z * 0.1], [-0.008, 0.525, z * 0.148], 0.044, 0.042, shirt, `arm${n}`, 0.03).cone([-0.008, 0.525, z * 0.148], [0.012, 0.415, z * 0.158], 0.03, 0.024, skin, `arm${n}`, 0).ball([0.02, 0.385, z * 0.157], [0.027, 0.034, 0.022], skin, `arm${n}`, 0.015); });
    M.cone([0, 0.64, 0], [0, 0.73, 0], 0.04, 0.038, skin, 'head', 0.012).ball([0.008, 0.805, 0], [0.108, 0.122, 0.104], skin, 'head', 0.02).ball([0.03, 0.765, 0], [0.078, 0.07, 0.078], skin, 'head', 0.03).ball([0.116, 0.79, 0], [0.018, 0.016, 0.015], skin, 'head', 0.015);
    if (long) { M.ball([-0.03, 0.84, 0], [0.118, 0.115, 0.122], hair, 'head', 0).ball([0.045, 0.902, 0.03], [0.075, 0.034, 0.075], hair, 'head', 0.02, [0.3, 0, -0.35]).ball([-0.06, 0.74, 0], [0.072, 0.115, 0.112], hair, 'head', 0.03); M.both((s) => M.cone([0.01, 0.84, s * 0.1], [0.0, 0.7, s * 0.112], 0.034, 0.03, hair, 'head', 0.03)); } else {
      M.ball([-0.024, 0.852, 0], [0.114, 0.1, 0.112], hair, 'head', 0).ball([0.05, 0.915, 0.012], [0.085, 0.036, 0.082], hair, 'head', 0.02, [0.15, 0, -0.1]).ball([-0.05, 0.79, 0], [0.066, 0.07, 0.096], hair, 'head', 0.02); M.both((s) => M.ball([-0.005, 0.8, s * 0.106], [0.02, 0.027, 0.014], skin, 'head', 0.008)); }
    M.both((s) => { M.eye([0, 0.805, 0], [1, 0.02, s * 0.42], 0.0155, 'head'); M.tube([0.24, 0.42, 0.6].map((q, i) => M.skin([0, 0.846 + [0, 0.005, -0.003][i], 0], [1, 0, s * q], 0.001)), 0.0062, 0.0045, hair, 'head', 0.8); });
    M.tube([-0.3, -0.16, 0, 0.16, 0.3].map((q) => M.skin([0, 0.752 + q * q * 0.17, 0], [1, 0, q], 0.001)), 0.0068, 0.0068, 0x8f2430, 'head', 0.4); // a smile
    return M;
  }

  // ---------- the cast ----------
  const INK = 0x2b2026;
  const build = {
    didi() {
      const M = person({ skin: 0xd6a07c, hair: 0x3b2521, shirt: 0x8b5cd6, trousers: 0x9b98a8, shoes: 0x3d3a78, long: true });
      M.bead(M.skin([0, 0.853, 0], [1, 0, 0]), 0.0075, 0xd7261e, 'head', 0.5); // tika
      return M.done({ yaw: 1.0 });
    },
    bhai() { return person({ skin: 0xd6a07c, hair: 0x4a2f28, shirt: 0xff7a1a, trousers: 0x9b98a8, shoes: 0x3d3a78 }).done({ yaw: 0.85 }); },
    bandar() {
      const M = maker(); const fur = 0x9c6650; const pink = 0xf3a6b4; M.bone('head', [0.1, 0.5, 0]).bone('tail', [-0.24, 0.13, 0]);
      M.cone([-0.1, 0.19, 0], [0.06, 0.44, 0], 0.17, 0.118, fur, 'body', 0).ball([0, 0.27, 0], [0.14, 0.16, 0.13], 0xb98468, 'body', 0.05);
      M.both((s, n) => {
        M.bone(`arm${n}`, [0.07, 0.45, s * 0.11]); M.cone([0.06, 0.44, s * 0.1], [0.16, 0.25, s * 0.15], 0.056, 0.046, fur, `arm${n}`, 0.04).cone([0.16, 0.25, s * 0.15], [0.25, 0.06, s * 0.12], 0.046, 0.038, fur, `arm${n}`, 0.02).ball([0.272, 0.036, s * 0.12], [0.05, 0.036, 0.042], pink, `arm${n}`, 0.01);
        M.cone([-0.1, 0.17, s * 0.11], [0.08, 0.2, s * 0.18], 0.1, 0.062, fur, 'body', 0.05).cone([0.08, 0.2, s * 0.18], [0.04, 0.05, s * 0.18], 0.058, 0.042, fur, 'body', 0.03).ball([0.095, 0.03, s * 0.185], [0.066, 0.032, 0.042], pink, 'body', 0.01);
      });
      M.chain([[-0.22, 0.12, 0], [-0.35, 0.11, 0], [-0.44, 0.2, 0], [-0.44, 0.34, 0], [-0.39, 0.48, 0], [-0.4, 0.61, 0], [-0.48, 0.67, 0], [-0.55, 0.62, 0]], [0.038, 0.027], fur, 'tail', 0.03);
      M.ball([0.13, 0.67, 0], [0.155, 0.155, 0.158], fur, 'head', 0.04); M.both((s) => M.ball([0.11, 0.68, s * 0.165], [0.026, 0.055, 0.045], pink, 'head', 0.008).ball([0.2, 0.705, s * 0.05], [0.094, 0.072, 0.064], pink, 'head', 0.004)); M.ball([0.225, 0.615, 0], [0.09, 0.07, 0.092], pink, 'head', 0.02);
      M.both((s) => { M.eye([0.15, 0.705, 0], [1, 0, s * 0.36], 0.02, 'head'); M.bead(M.skin([0.2, 0.645, 0], [1, 0, s * 0.1]), 0.0075, 0x8a4350, 'head'); });
      const m = M.skin([0.2, 0.595, 0], [1, -0.1, 0], 0.004); M.bead(m, [0.012, 0.026, 0.048], 0x8e1f46, 'head', 0.3); M.bead([m[0] + 0.006, m[1] + 0.015, 0], [0.008, 0.008, 0.036], 0xffffff, 'head', 0.3);
      return M.done({ yaw: 0.8 });
    },
    bagh() {
      const M = maker(); const fur = 0xf57a1f; const cream = rgb(0xffe6c8); const ink = rgb(INK);
      fourLegs(M, { L: 0.19, H: 0.4, r: [0.128, 0.125, 0.14], leg: [0.062, 0.046], w: 0.085, color: fur, paw: 1.2 });
      M.cone([0.2, 0.45, 0], [0.3, 0.58, 0], 0.125, 0.11, fur, 'head', 0.06).ball([0.33, 0.62, 0], [0.145, 0.138, 0.15], fur, 'head', 0.04).ball([0.43, 0.572, 0], [0.075, 0.058, 0.082], 0xffe6c8, 'head', 0.025).ball([0.4, 0.525, 0], [0.07, 0.04, 0.06], 0xffe6c8, 'head', 0.025);
      M.both((s) => { M.ball([0.29, 0.745, s * 0.098], [0.032, 0.05, 0.048], fur, 'head', 0.02, [s * 0.35, 0, 0]).ball([0.32, 0.575, s * 0.115], [0.06, 0.07, 0.05], 0xffe6c8, 'head', 0.03); });
      M.chain([[-0.3, 0.44, 0], [-0.4, 0.38, 0], [-0.47, 0.33, 0], [-0.53, 0.38, 0], [-0.54, 0.5, 0], [-0.51, 0.61, 0]], [0.036, 0.03], fur, 'tail', 0.04);
      M.both((s) => { const at = M.skin([0.32, 0.648, 0], [1, 0.02, s * 0.5], 0.008); M.bead(at, [0.016, 0.027, 0.025], 0xffd873, 'head', 0.4); M.eye([0.32, 0.648, 0], [1, 0.02, s * 0.5], 0.019, 'head'); M.bead(M.skin([0.29, 0.752, s * 0.1], [1, 0, 0], 0.008), [0.012, 0.028, 0.026], INK, 'head', 0.8); });
      M.bead(M.skin([0.42, 0.605, 0], [1, 0.12, 0], 0.006), [0.018, 0.018, 0.027], INK, 'head', 0.2);
      M.paint = (c, x, y, z, nx, ny) => {
        const n = wave(x, y, z) * 0.9; const a = Math.abs(z);
        if (x < -0.33) return y > 0.56 || Math.sin((x * 0.7 + y) * 62) > 0.45 ? ink : c;                     // tail rings and tip
        if (x < 0.25 && y > 0.25) { if (x > 0.17) return c; if (ny < -0.45) return cream; const s = Math.sin(x * 52 + n * 1.5); const k = smooth(0.5, 0.72, s) * smooth(0.27, 0.36, y + n * 0.02); return mix(c, ink, k); }
        if (y <= 0.25) return y > 0.09 ? mix(c, ink, smooth(0.5, 0.75, Math.sin(y * 74 + 1)) * (x < 0 || a > 0.085 ? 1 : 0)) : c;
        if (c[2] < 0.3 && y > 0.66) return mix(c, ink, smooth(0.45, 0.7, Math.sin(a * 105 + 1.3)) * smooth(0.68, 0.72, y) * (ny < 0.97 ? 1 : 0.9) * (y < 0.765 ? 1 : 0));
        if (c[2] < 0.3 && a > 0.1) return mix(c, ink, smooth(0.4, 0.7, Math.sin(y * 78 + x * 20)) * (x < 0.36 ? 1 : 0)); return c;
      };
      return M.done({ yaw: 0.5 });
    },
    bakhra() {
      const M = maker(); const coat = 0xd29a63; const dark = rgb(0x4b2e33); const pale = rgb(0xf6e3c4);
      fourLegs(M, { L: 0.18, H: 0.45, r: [0.125, 0.135, 0.128], leg: [0.052, 0.03], w: 0.078, color: coat, paw: 1.15 });
      M.cone([0.2, 0.5, 0], [0.32, 0.72, 0], 0.1, 0.068, coat, 'head', 0.06).cone([0.325, 0.745, 0], [0.475, 0.672, 0], 0.076, 0.046, coat, 'head', 0.03).cone([0.44, 0.63, 0], [0.425, 0.53, 0], 0.024, 0.008, 0xfff3de, 'head', 0.015);
      M.cone([-0.29, 0.51, 0], [-0.37, 0.62, 0], 0.04, 0.022, coat, 'tail', 0.03);
      M.both((s) => { M.ball([0.285, 0.73, s * 0.112], [0.026, 0.03, 0.07], 0xb87f4c, 'head', 0.012, [s * 0.45, 0, 0]); M.eye([0.345, 0.755, 0], [0.7, 0.18, s], 0.017, 'head'); M.tube([[0.315, 0.8, s * 0.036], [0.285, 0.9, s * 0.05], [0.2, 0.955, s * 0.066], [0.115, 0.93, s * 0.085]], 0.026, 0.006, 0xa9a6b4, 'head', 0.4); M.bead(M.skin([0.46, 0.68, 0], [1, 0.1, s * 0.5]), 0.007, 0x4b2e33, 'head', 0.4, undefined, 8); });
      M.bead(M.skin([0.45, 0.67, 0], [1, 0.02, 0], 0.008), [0.014, 0.014, 0.024], 0x6b4145, 'head', 0.3);
      M.paint = (c, x, y, z, nx, ny) => (y < 0.055 ? dark : ny < -0.6 && y > 0.25 && x < 0.24 ? pale : x > 0.43 && y > 0.58 ? mix(c, pale, smooth(0.43, 0.47, x)) : c);
      return M.done({ yaw: 0.5 });
    },
    ghans() { // a tied sheaf of fodder grass with ripe heads
      const M = maker(); M.bone('tail', [0, 0.3, 0]); const bend = (x, y) => ['tail', smooth(0.3, 0.85, y)]; const gold = [0xf7c531, 0xffd84a, 0xe5a823]; let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const low = rgb(0x3f8f4a); const high = rgb(0xa9c84a);
      for (let i = 0; i < 30; i++) { const a = i * 2.4; const r = Math.sqrt((i + 0.5) / 30); const c = Math.cos(a) * r; const s = Math.sin(a) * r; const top = 0.66 + rnd() * 0.16 - r * 0.08; const P = [[c * 0.15, 0, s * 0.12], [c * 0.065, 0.28, s * 0.06], [c * 0.15, 0.5, s * 0.12], [c * 0.3, top, s * 0.2]];
        M.tube(P, 0.0115, 0.008, (x, y) => mix(low, high, smooth(0.1, 0.75, y)), bend); const dx = c * 0.5 + 0.12; const dz = s * 0.35; for (let k = 0; k < 7; k++) { const t = k / 6; const w = 0.021 * (1 - t * 0.35); const at = [c * 0.3 + dx * t * 0.2, top + 0.005 + t * 0.15 - t * t * 0.045, s * 0.2 + dz * t * 0.2]; const tw = k * 2.2; M.bead([at[0] + Math.cos(tw) * 0.011, at[1], at[2] + Math.sin(tw) * 0.011], [w * 0.75, w * 1.2, w * 0.75], gold[(i + k) % 3], bend, 0.5, [0, 0, -dx * 0.9], 7); } }
      for (let i = 0; i < 13; i++) { const a = i * 2.1 + 0.4; const c = Math.cos(a); const s = Math.sin(a); M.blade([[c * 0.05, 0.1, s * 0.05], [c * 0.07, 0.3, s * 0.07], [c * 0.2, 0.52, s * 0.17], [c * 0.36, 0.5 - rnd() * 0.12, s * 0.28]], 0.026, [c, 0.3, s], (x, y) => mix(low, high, smooth(0.15, 0.6, y) * 0.7), bend); }
      for (let k = 0; k < 3; k++) M.tube(Array.from({ length: 10 }, (_, i) => [Math.cos(i * 0.628) * 0.083, 0.262 + k * 0.02, Math.sin(i * 0.628) * 0.078]), 0.0125, 0.0125, 0xb5793a, 'body', 0.8, true);
      return M.done({ yaw: 1.2 });
    },
    kukur() {
      const M = maker(); const coat = 0xe0a468; const pale = rgb(0xffe9cf);
      fourLegs(M, { L: 0.17, H: 0.37, r: [0.1, 0.1, 0.118], leg: [0.05, 0.036], w: 0.07, color: coat, paw: 1.25 });
      M.cone([0.18, 0.43, 0], [0.27, 0.58, 0], 0.09, 0.08, coat, 'head', 0.06).ball([0.29, 0.645, 0], [0.122, 0.118, 0.122], coat, 'head', 0.04).cone([0.34, 0.615, 0], [0.45, 0.59, 0], 0.066, 0.05, 0xffe9cf, 'head', 0.03);
      M.both((s) => { M.ball([0.245, 0.655, s * 0.13], [0.052, 0.095, 0.026], 0x9a5f34, 'head', 0.01, [s * -0.18, 0, 0.12]); M.eye([0.29, 0.66, 0], [1, 0.1, s * 0.5], 0.019, 'head'); });
      M.chain([[-0.24, 0.41, 0], [-0.33, 0.47, 0], [-0.39, 0.57, 0], [-0.37, 0.68, 0], [-0.29, 0.72, 0], [-0.235, 0.67, 0]], [0.036, 0.024], coat, 'tail', 0.03);
      M.bead(M.skin([0.43, 0.61, 0], [1, 0.25, 0], 0.006), [0.02, 0.019, 0.026], INK, 'head', 0.15); M.bead([0.455, 0.53, 0.012], [0.026, 0.034, 0.022], 0xe8436b, 'head', 0.25, [0, 0, 0.5]);
      M.tube(Array.from({ length: 12 }, (_, i) => { const a = i * 0.5236; return [0.222 + Math.cos(a) * 0.088, 0.505 - Math.cos(a) * 0.052, Math.sin(a) * 0.1]; }), 0.014, 0.014, 0xd7261e, 'head', 0.4, true); M.bead([0.318, 0.437, 0], 0.02, 0xffcc33, 'head', 0.2);
      M.paint = (c, x, y, z, nx, ny) => (x > -0.1 && x < 0.24 && y > 0.22 && ny < -0.45 ? pale : x > 0.24 && x < 0.32 && y < 0.46 && y > 0.3 && nx > 0.5 ? pale : y < 0.05 ? mix(c, pale, 0.8) : x < -0.2 && y > 0.66 && x > -0.3 ? pale : c);
      return M.done({ yaw: 0.5 });
    },
    biralo() {
      const M = maker(); const coat = 0xf2a04e; const pale = rgb(0xffe8cc); const stripe = rgb(0xa85a24);
      fourLegs(M, { L: 0.155, H: 0.33, r: [0.1, 0.098, 0.1], leg: [0.046, 0.034], w: 0.064, color: coat, paw: 1.25 });
      M.cone([0.16, 0.38, 0], [0.24, 0.5, 0], 0.082, 0.08, coat, 'head', 0.05).ball([0.265, 0.575, 0], [0.128, 0.122, 0.142], coat, 'head', 0.03).ball([0.365, 0.54, 0], [0.042, 0.036, 0.056], 0xffe8cc, 'head', 0.02);
      M.both((s) => { M.cone([0.25, 0.655, s * 0.082], [0.238, 0.765, s * 0.108], 0.05, 0.01, coat, 'head', 0.02); M.bead([0.282, 0.7, s * 0.092], [0.012, 0.04, 0.022], 0xf3a6a0, 'head', 0.7, [s * 0.22, 0, 0.3]); M.eye([0.265, 0.59, 0], [1, 0.05, s * 0.52], 0.0225, 'head', 0x23301c); for (const k of [-1, 0, 1]) M.tube([[0.375, 0.545 + k * 0.006, s * 0.045], [0.375, 0.55 + k * 0.022, s * 0.12], [0.355, 0.548 + k * 0.042, s * 0.19]], 0.0035, 0.0015, 0xfff6ea, 'head'); });
      M.chain([[-0.22, 0.37, 0], [-0.32, 0.42, 0], [-0.385, 0.53, 0], [-0.385, 0.67, 0], [-0.33, 0.78, 0], [-0.34, 0.88, 0], [-0.4, 0.93, 0]], [0.033, 0.025], coat, 'tail', 0.03);
      M.bead(M.skin([0.35, 0.56, 0], [1, 0.15, 0], 0.004), [0.011, 0.01, 0.015], 0xe0607a, 'head', 0.3);
      M.paint = (c, x, y, z, nx, ny) => {
        const n = wave(x, y, z); const a = Math.abs(z); if (x < -0.27 && y > 0.4) return y > 0.87 || Math.sin(y * 52 + x * 20) > 0.55 ? stripe : c;
        if (x < 0.18 && y > 0.2) return ny < -0.45 ? pale : mix(c, stripe, smooth(0.5, 0.75, Math.sin(x * 56 + n)) * smooth(0.3, 0.37, y)); if (y < 0.055) return pale;
        if (x > 0.2 && y > 0.3 && y < 0.46 && nx > 0.35) return pale; if (c[2] < 0.3 && y > 0.62 && y < 0.71 && a < 0.06) return mix(c, stripe, smooth(0.3, 0.6, Math.cos(a * 190))); if (c[2] < 0.3 && a > 0.11 && y > 0.5 && y < 0.64) return mix(c, stripe, smooth(0.45, 0.7, Math.sin(y * 105))); return c;
      };
      return M.done({ yaw: 0.55 });
    },
    maachha() {
      const M = maker(); M.rough = 0.3; const blue = 0x43b0f5; const fin = 0x2a84ea; M.bone('tail', [-0.22, 0.4, 0]).bone('armL', [0.06, 0.34, 0.15]).bone('armR', [0.06, 0.34, -0.15]);
      M.ball([0.07, 0.4, 0], [0.33, 0.265, 0.19], blue, 'body', 0).cone([-0.12, 0.4, 0], [-0.32, 0.41, 0], 0.13, 0.045, blue, 'tail', 0.08);
      M.ball([-0.42, 0.53, 0], [0.15, 0.072, 0.024], fin, 'tail', 0.03, [0, 0, -0.95]).ball([-0.42, 0.29, 0], [0.15, 0.072, 0.024], fin, 'tail', 0.03, [0, 0, 0.95]);
      M.ball([0.02, 0.67, 0], [0.17, 0.085, 0.024], fin, 'body', 0.03, [0, 0, -0.18]).ball([0.02, 0.125, 0], [0.1, 0.07, 0.024], fin, 'body', 0.03, [0, 0, 0.5]);
      M.both((s, n) => M.ball([-0.02, 0.32, s * 0.205], [0.1, 0.052, 0.018], fin, `arm${n}`, 0.01, [s * 0.5, s * 0.5, 0.35])); M.ball([0.395, 0.385, 0], [0.028, 0.02, 0.045], 0x8fd6ff, 'body', 0.01).ball([0.385, 0.35, 0], [0.026, 0.018, 0.04], 0x8fd6ff, 'body', 0.01);
      M.both((s) => { const at = M.skin([0.16, 0.455, 0], [0.62, 0.12, s * 0.6], 0.016); M.bead(at, [0.046, 0.046, 0.036], 0xffffff, 'body', 0.15, [0, s * -0.75, 0]); M.bead([at[0] + 0.023, at[1] + 0.002, at[2] + s * 0.02], 0.027, 0x14202c, 'body', 0.1); M.bead([at[0] + 0.045, at[1] + 0.017, at[2] + s * 0.03], 0.008, 0xffffff, 'body', 0.1, undefined, 8); });
      const pale = rgb(0xcdeffe); const deep = rgb(0x1f6fd0); const mid = rgb(0x6cc8fb);
      M.paint = (c, x, y, z) => { if (x < -0.27 || Math.abs(y - 0.4) > 0.262 || Math.abs(z) > 0.195) return mix(c, deep, 0.5 * smooth(0.2, 0.9, Math.sin((y - 0.4) * 130 + x * 40))); const row = Math.floor(x / 0.062); const v = (y + (row % 2 ? 0.032 : 0)) / 0.064; const u = (x / 0.062 - row); const e = Math.hypot(u - 0.9, (v - Math.floor(v) - 0.5) * 1.5); let q = x < 0.12 ? mix(c, mid, smooth(0.95, 0.5, e) * 0.9) : c; const g = Math.abs(Math.hypot((x - 0.02) * 1.1, y - 0.4) - 0.155); if (x > 0.1) q = mix(q, deep, smooth(0.02, 0.006, g)); return mix(q, pale, smooth(0.3, 0.16, y)); };
      return M.done({ yaw: 0.45, flop: true });
    },
    kukhura() {
      const M = maker(); const body = 0x8f4a35; const neck = 0xf59a3c; const red = 0xe2264d; M.bone('head', [0.13, 0.5, 0]).bone('tail', [-0.17, 0.42, 0]).bone('armL', [0.06, 0.45, 0.14]).bone('armR', [0.06, 0.45, -0.14]).bone('frontL', [0.01, 0.24, 0.07]).bone('frontR', [0.01, 0.24, -0.07]);
      M.ball([0, 0.37, 0], [0.235, 0.18, 0.165], body, 'body', 0).cone([0.1, 0.42, 0], [0.19, 0.66, 0], 0.135, 0.075, neck, 'head', 0.05).ball([0.2, 0.72, 0], [0.083, 0.083, 0.077], neck, 'head', 0.03);
      M.both((s, n) => { M.ball([-0.03, 0.39, s * 0.15], [0.17, 0.105, 0.036], 0xd9702e, `arm${n}`, 0.01, [s * -0.12, s * 0.12, 0.18]).ball([0.235, 0.715, s * 0.058], [0.044, 0.05, 0.028], red, 'head', 0.006).ball([0.265, 0.63, s * 0.018], [0.02, 0.042, 0.017], red, 'head', 0.01).cone([0.0, 0.25, s * 0.07], [0.01, 0.17, s * 0.07], 0.055, 0.026, body, `front${n}`, 0.03);
        const z = s * 0.07; M.tube([[0.01, 0.2, z], [0, 0.1, z], [0.01, 0.015, z]], 0.017, 0.015, 0xf7a51c, `front${n}`, 0.5); for (const a of [-0.5, 0, 0.5, Math.PI]) M.tube([[0.01, 0.017, z], [0.01 + Math.cos(a) * 0.05, 0.02, z + Math.sin(a) * 0.05], [0.01 + Math.cos(a) * 0.095, 0.01, z + Math.sin(a) * 0.095]], 0.014, 0.007, 0xf7a51c, `front${n}`, 0.5); });
      [[0.245, 0.795, 0.034], [0.21, 0.835, 0.04], [0.165, 0.83, 0.038], [0.13, 0.79, 0.03]].forEach(([x, y, r]) => M.ball([x, y, 0], [r, r * 1.15, 0.021], red, 'head', 0.01)); M.cone([0.27, 0.715, 0], [0.35, 0.695, 0], 0.03, 0.006, 0xffc02e, 'head', 0);
      [[-0.3, 0.75, 0.03], [-0.4, 0.71, -0.035], [-0.47, 0.62, 0.03], [-0.49, 0.5, -0.02], [-0.42, 0.42, 0.01]].forEach(([x, y, z], i) => { const c = [0x1f7f63, 0x2a9a78, 0x17604f][i % 3]; M.cone([-0.15, 0.42, z * 0.5], [x * 0.72, y * 0.62 + 0.22, z], 0.07, 0.052, c, 'tail', 0.02).cone([x * 0.72, y * 0.62 + 0.22, z], [x, y - 0.03, z * 1.3], 0.05, 0.018, c, 'tail', 0.02); });
      M.both((s) => { const at = M.skin([0.2, 0.735, 0], [0.55, 0.05, s], 0.004); M.bead(at, [0.018, 0.019, 0.01], 0xfff2c8, 'head', 0.3); M.bead([at[0] + 0.004, at[1], at[2] + s * 0.006], 0.0115, 0x1d1512, 'head', 0.1, undefined, 10); });
      const tip = rgb(0xffc468); const dk = rgb(0x6a2f26); M.paint = (c, x, y, z) => { const a = Math.abs(z); const f = Math.sin(x * 70 + Math.cos(y * 75) * 1.4); if (a > 0.155 && x < 0.16 && y < 0.5) return mix(c, tip, smooth(0.5, 0.9, f) * 0.7); if (y < 0.5 && y > 0.18 && x > -0.2) return c[0] < 0.4 ? mix(c, dk, smooth(0.3, 0.9, f) * 0.6) : c; return x > 0.05 && y > 0.45 && y < 0.64 && c[2] < 0.1 ? mix(c, tip, smooth(0.3, 0.9, Math.sin(y * 90 + Math.cos(z * 80))) * 0.5) : c; };
      return M.done({ yaw: 0.5, peck: true });
    },
    makai() {
      const M = maker(); M.bone('tail', [0, 0.2, 0]); const bend = (x, y) => ['tail', smooth(0.2, 0.9, y)]; const ys = [0xffcf26, 0xffdc4d, 0xf7b91a, 0xffe372]; const g1 = rgb(0x2f8f35); const g2 = rgb(0x8fce5a);
      M.mesh(new T.CylinderGeometry(0.075, 0.13, 0.78, 16).translate(0, 0.5, 0), 0xd99a12, bend);
      for (let j = 0; j < 19; j++) { const t = j / 18; const y = 0.16 + t * 0.76; const r = 0.142 * Math.sqrt(Math.max(0.03, 1 - Math.max(0, (t - 0.25) / 0.78) ** 2.4)); const n = 14; for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + 0.1; M.bead([Math.cos(a) * r, y, Math.sin(a) * r], [0.026, 0.0235, r * 0.235 + 0.003], ys[(i * 7 + j * 5 + (i * j) % 3) % 4], bend, 0.25, [0, -a, 0], 8); } }
      M.bead([0, 0.935, 0], [0.03, 0.03, 0.03], ys[1], bend, 0.25);
      for (let i = 0; i < 7; i++) { const inner = i < 3; const a = i < 3 ? i * 2.094 + 0.5 : (i - 3) * 1.571 + 0.2; const c = Math.cos(a); const s = Math.sin(a); const o = inner ? [0.155, 0.17, 0.155] : [0.16, 0.24, 0.4]; const h = inner ? [0.3, 0.5, 0.68] : [0.2, 0.42, 0.56 - (i % 2) * 0.09];
        M.blade([[c * 0.05, 0.015, s * 0.05], [c * o[0], h[0] * 0.55, s * o[0]], [c * o[1], h[1], s * o[1]], [c * o[2], h[2], s * o[2]]], inner ? 0.12 : 0.105, [-c, 0.1, -s], (x, y, z) => mix(g2, g1, smooth(0.5, 0.05, y) * 0.6 + 0.4 * smooth(-0.2, 1, Math.sin(Math.atan2(z, x) * 40))), 'body', 0.35); }
      M.tube([[0, 0.05, 0], [0, 0, 0]], 0.06, 0.05, 0x3c8f3a, 'body');
      return M.done({ yaw: 1.2 });
    },
    momo() { // half-moon dumpling with a pleated edge
      const M = maker(); M.floor = 0.035; M.rough = 0.38; const dough = 0xfbe3b8; M.ball([0, 0.2, 0.01], [0.4, 0.33, 0.215], dough, 'body', 0);
      for (let i = 0; i <= 12; i++) { const a = 0.02 + i / 12 * 3.1; const x = Math.cos(a) * 0.425; const y = 0.13 + Math.sin(a) * 0.435; M.ball([x, y, i % 2 ? 0.016 : -0.012], [0.062, 0.078, 0.042], dough, 'body', 0.03, [0, 0, a + 0.3]); if (i && i < 12) M.cone([x * 0.9, y * 0.9, 0.05], [x * 0.66, 0.13 + (y - 0.13) * 0.66, 0.165], 0.022, 0.008, dough, 'body', 0.035); }
      const toast = rgb(0xd98f3e); const pale = rgb(0xfff3d9); M.paint = (c, x, y, z) => { const r = Math.hypot(x, y - 0.13); return mix(mix(c, pale, smooth(0.34, 0.1, r) * 0.6), toast, smooth(0.13, 0.03, y) * 0.75 + smooth(0.35, 0.4, r) * smooth(0.46, 0.4, r) * 0.3); };
      return M.done({ yaw: 0.25 });
    },
  };

  /** A character's mesh and bones: { mesh, bones: { head, tail, frontL... }, yaw, flop, peck }. Takes some tens of milliseconds. */
  return function model(id, material) {
    const d = build[id](); const g = new T.BufferGeometry();
    for (const [k, a, n] of [['position', d.p, 3], ['normal', d.n, 3], ['color', d.c, 4], ['skinWeight', d.sw, 4]]) g.setAttribute(k, new T.Float32BufferAttribute(a, n));
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(d.si, 4)); g.setIndex(d.i);
    const list = d.bones.map((b) => Object.assign(new T.Bone(), { name: b.name })); const mesh = new T.SkinnedMesh(g, material);
    d.bones.forEach((b, i) => { const up = b.parent < 0 ? [0, 0, 0] : d.bones[b.parent].at; list[i].position.set(b.at[0] - up[0], b.at[1] - up[1], b.at[2] - up[2]); (b.parent < 0 ? mesh : list[b.parent]).add(list[i]); });
    mesh.updateMatrixWorld(true); mesh.bind(new T.Skeleton(list)); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    return { mesh, bones: Object.fromEntries(list.map((b) => [b.name, b])), yaw: d.yaw, flop: d.flop, peck: d.peck, tris: d.i.length / 3 };
  };
}
