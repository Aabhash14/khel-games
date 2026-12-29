// Bus Yatra world: the road (a spline through the real highway stops), terrain cut around it,
// river, villages, trees, snow peaks on the skyline, the bus and the traffic models.
(function () {
  const BY = window.BY = window.BY || {};
  const N = window.NEPAL;
  const T = THREE, GX = BY.GX, MD = BY.MD;

  // Route definitions shown on the menu.
  BY.ROUTES = [
    { key: 'prithvi', hill: true, river: true, tod: 'morning', depart: 7 * 60, limit: 70 },
    { key: 'siddhartha', hill: true, river: false, tod: 'noon', depart: 11 * 60, limit: 65 },
    { key: 'mahendra', hill: false, river: false, tod: 'evening', depart: 16 * 60 + 30, limit: 90 }
  ];

  let seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const sm = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;

  // ---------- road path ----------
  function buildPath(def) {
    const R = N.ROUTES[def.key];
    const stops = R[2].map((s) => { const p = N.project(s[2], s[3]); return { en: s[0], ne: s[1], rx: p.x, rz: p.z }; });
    seed = def.key.length * 977 + 13;
    const pts = [], realAt = [];
    let gx = 0, gz = 0, realKm = 0;
    const segLen = [];
    stops.forEach((st, i) => {
      if (i === 0) { pts.push(new T.Vector3(0, 0, 0)); realAt.push({ seg: 0, f: 0 }); st.gx = 0; st.gz = 0; st.km = 0; return; }
      const a = stops[i - 1];
      const dx = st.rx - a.rx, dz = st.rz - a.rz, km = Math.hypot(dx, dz) * (def.hill ? 1.45 : 1.15);
      const L = Math.min(1150, 520 + km * 22);
      segLen.push(L);
      const hx = dx / Math.hypot(dx, dz), hz = dz / Math.hypot(dx, dz);
      const n = Math.max(2, Math.round(L / (def.hill ? 130 : 260)));
      for (let k = 1; k < n; k++) {
        const f = k / n;
        const amp = def.hill ? (30 + rnd() * 45) * (k % 2 ? 1 : -1) : (rnd() - 0.5) * 30;
        pts.push(new T.Vector3(gx + hx * L * f - hz * amp, 0, gz + hz * L * f + hx * amp));
        realAt.push({ seg: i - 1, f });
      }
      gx += hx * L; gz += hz * L; realKm += km;
      st.gx = gx; st.gz = gz; st.km = realKm;
      pts.push(new T.Vector3(gx, 0, gz)); realAt.push({ seg: i, f: 0 });
    });
    // lead-in and run-out so the first and last stops sit inside the road
    const p0 = pts[0], p1 = pts[1], pl = pts[pts.length - 1], pk = pts[pts.length - 2];
    const d0 = p0.clone().sub(p1).normalize().multiplyScalar(160), d1 = pl.clone().sub(pk).normalize().multiplyScalar(220);
    pts.unshift(p0.clone().add(d0)); pts.push(pl.clone().add(d1));
    const curve = new T.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    const len = curve.getLength();
    const NS = Math.round(len / 2);
    curve.arcLengthDivisions = NS * 2;
    const sp = curve.getSpacedPoints(NS);
    const P = { n: sp.length, ds: len / NS, len, x: new Float32Array(sp.length), z: new Float32Array(sp.length), y: new Float32Array(sp.length),
      tx: new Float32Array(sp.length), tz: new Float32Array(sp.length), curv: new Float32Array(sp.length), vs: new Float32Array(sp.length),
      rx: new Float32Array(sp.length), rz: new Float32Array(sp.length), stops, realKm, def };
    for (let i = 0; i < P.n; i++) { P.x[i] = sp[i].x; P.z[i] = sp[i].z; }
    for (let i = 0; i < P.n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(P.n - 1, i + 1);
      const dx = P.x[b] - P.x[a], dz = P.z[b] - P.z[a], l = Math.hypot(dx, dz) || 1;
      P.tx[i] = dx / l; P.tz[i] = dz / l;
    }
    for (let i = 0; i < P.n; i++) {
      const a = Math.max(0, i - 3), b = Math.min(P.n - 1, i + 3);
      const ang = Math.atan2(P.tx[a] * P.tz[b] - P.tz[a] * P.tx[b], P.tx[a] * P.tx[b] + P.tz[a] * P.tz[b]);
      P.curv[i] = ang / ((b - a) * P.ds);
    }
    // stop sample indices
    stops.forEach((st) => {
      let best = 1e9, bi = 0;
      for (let i = 0; i < P.n; i++) { const d = (P.x[i] - st.gx) ** 2 + (P.z[i] - st.gz) ** 2; if (d < best) { best = d; bi = i; } }
      st.i = bi; st.s = bi * P.ds;
    });
    // real position + height per sample: interpolate between stops by sample index
    const raw = new Float32Array(P.n);
    for (let i = 0; i < P.n; i++) {
      let k = 0; while (k < stops.length - 2 && i > stops[k + 1].i) k++;
      const a = stops[k], b = stops[k + 1];
      const f = Math.max(0, Math.min(1, (i - a.i) / Math.max(1, b.i - a.i)));
      P.rx[i] = lerp(a.rx, b.rx, f); P.rz[i] = lerp(a.rz, b.rz, f);
      raw[i] = N.heightAt(P.rx[i], P.rz[i], 0);
    }
    const h0 = raw[stops[0].i];
    const W = 120;
    for (let i = 0; i < P.n; i++) {
      let s = 0, c = 0;
      for (let j = Math.max(0, i - W); j <= Math.min(P.n - 1, i + W); j += 4) { s += raw[j]; c++; }
      P.y[i] = (s / c - h0) * (def.hill ? 0.09 : 0.05) + (def.hill ? Math.sin(i * P.ds / 320) * 1.5 : 0);
    }
    for (let i = 0; i < P.n; i++) {
      P.vs[i] = def.river ? 1 : def.hill ? Math.max(-1, Math.min(1, Math.sin(i * P.ds / 900 + 1.3) * 2.2)) : 0;
    }
    // level ground for the bazaars: 1 around each stop, easing out along the road
    P.flat = new Float32Array(P.n);
    stops.forEach((st) => { for (let i = 0; i < P.n; i++) P.flat[i] = Math.max(P.flat[i], 1 - sm(64, 92, Math.abs(i * P.ds - st.s))); });
    return P;
  }
  BY.buildPath = buildPath;

  // nearest sample for (x, z): coarse brute force then refine
  function nearest(P, x, z, hint) {
    let bi = 0, best = 1e18;
    if (hint === undefined) {
      for (let i = 0; i < P.n; i += 20) { const d = (P.x[i] - x) ** 2 + (P.z[i] - z) ** 2; if (d < best) { best = d; bi = i; } }
    } else bi = hint;
    const a = Math.max(0, bi - 26), b = Math.min(P.n - 1, bi + 26);
    for (let i = a; i <= b; i++) { const d = (P.x[i] - x) ** 2 + (P.z[i] - z) ** 2; if (d < best) { best = d; bi = i; } }
    return bi;
  }
  BY.nearest = nearest;

  // river bed: centre offset from the road, half width of the bed, water depth below the road
  const RIVER = BY.RIVER = { d: 58, half: 12, depth: 23.8 };
  // pull offsets in on the inside of tight bends so rows of vertices don't fold over
  function squeeze(P, i, d) { const R = 0.7 / Math.max(1e-4, Math.abs(P.curv[i])); return Math.sign(d) === Math.sign(P.curv[i]) && Math.abs(d) > R ? Math.sign(d) * (R + (Math.abs(d) - R) * 0.15) : d; }
  // height of the drawn strip (not the exact profile), so grass and rocks sit on the triangles
  // one vertex of the strip; far from the road it takes the height of whichever stretch of road is nearest, so loops don't overlap
  function stripPt(P, i, c, o) {
    const e = squeeze(P, i, c), x = P.x[i] - P.tz[i] * e, z = P.z[i] + P.tx[i] * e; let j = i, d = e;
    if (Math.abs(c) > 74) { j = nearest(P, x, z); d = (x - P.x[j]) * -P.tz[j] + (z - P.z[j]) * P.tx[j]; if (Math.abs(d) > Math.abs(e)) { j = i; d = e; } }
    profile(P, j, d, x, z, o); o.x = x; o.z = z; return o;
  }
  function stripH(P, i, d) {
    let c = 0; while (c < COLS.length - 2 && COLS[c + 1] < d) c++;
    const h = (r, q) => stripPt(P, r, COLS[q], {}).h, f = (d - COLS[c]) / (COLS[c + 1] - COLS[c]);
    const a = Math.min(i & ~1, P.n - 3 & ~1), t = (i - a) / 2, r0 = lerp(h(a, c), h(a, c + 1), f); return t ? lerp(r0, lerp(h(a + 2, c), h(a + 2, c + 1), f), t) : r0;
  }

  // hillside height by distance: steepens to about 45 degrees, then eases off so the snow peaks show above the ridges
  function slope(k, a, b) { const m = Math.min(k, 140), h = a * k + b * m * (2 * k - m); return h > 170 ? 170 + (h - 170) * 0.42 : h; }

  // ground height + colour given sample i and lateral offset d (+ = right of travel)
  function profile(P, i, d, x, z, out) {
    const a = Math.abs(d), y = P.y[i];
    const n1 = N.fbm(x * 0.012, z * 0.012, 3), n2 = N.vnoise(x * 0.05, z * 0.05);
    let h, r, g, b;
    if (a < 6.2) { out.h = y - 0.15; out.r = 0.42; out.g = 0.36; out.b = 0.28; return; }
    if (!P.def.hill) {
      const k = a - 6.2;
      h = y - 0.15 - sm(0, 4, k) * 0.6 + sm(10, 60, k) * (n2 - 0.4) * 2 + sm(500, 2500, a) * Math.pow(n1, 2) * 520;
      const f = (Math.floor(x / 28 + n2 * 2) + Math.floor(z / 22)) & 1;
      r = f ? 0.62 : 0.5; g = f ? 0.66 : 0.62; b = f ? 0.3 : 0.26;
      if (a > 400) { r = 0.3; g = 0.45; b = 0.24; }
      if (k < 3) { r = 0.5; g = 0.42; b = 0.3; }
      const v = P.flat[i] * (1 - sm(17, 22, a)); h = lerp(h, y - 0.15, v); r = lerp(r, 0.46, v); g = lerp(g, 0.39, v); b = lerp(b, 0.3, v);
    } else {
      const lev = P.flat[i] * 14, k = Math.max(0, a - 6.2 - lev);
      // hill side: cut wall then terraces
      let hh = y + Math.min(k, 4) * 1.6 + slope(Math.max(0, k - 4), 0.55, 0.0016) + (n1 - 0.45) * k * 0.35;
      const tq = 2.4, terr = Math.floor(hh / tq) * tq;
      hh = lerp(hh, terr, k > 10 ? 0.65 : 0);
      // valley side: down to the river, then up the far side
      const RA = RIVER.d - RIVER.half, RB = RIVER.d + RIVER.half;
      let vh;
      if (a < RB) vh = y - 0.15 - Math.pow(Math.min(1, k / (RA - 6.2 - lev)), 1.15) * 24.9 + (n2 - 0.5) * 2 * sm(6, 16, k) * (1 - sm(RA - 9, RA, a));
      else vh = y - 25.05 + slope(a - RB, 0.5, 0.0019) + (n1 - 0.45) * (a - RB) * 0.3;
      const wt = (1 + P.vs[i] * Math.sign(d)) / 2;
      h = lerp(hh, vh, wt);
      // colours
      const band = ((h % tq) + tq) % tq < 0.35;
      if (k < 0.5) { r = 0.46; g = 0.39; b = 0.3; }
      else if (wt < 0.5 && k < 3.5) { r = 0.46 + n2 * 0.1; g = 0.4; b = 0.32; }
      else if (wt > 0.5 && Math.abs(a - RIVER.d) < RIVER.half + 4 && P.def.river) { r = 0.7; g = 0.66; b = 0.55; }
      else if (h - y > 120) { r = 0.16 + n2 * 0.05; g = 0.32 + n2 * 0.06; b = 0.17; }
      else if (band) { r = 0.5; g = 0.42; b = 0.24; }
      else { r = 0.3 + n2 * 0.12 + n1 * 0.08; g = 0.52 + n2 * 0.08; b = 0.22; }
    }
    out.h = h; out.r = r; out.g = g; out.b = b;
  }
  function groundAt(P, x, z, hint) {
    const i = nearest(P, x, z, hint);
    const d = (x - P.x[i]) * -P.tz[i] + (z - P.z[i]) * P.tx[i];
    const o = {}; profile(P, i, d, x, z, o); o.i = i; o.d = d; return o;
  }
  BY.groundAt = groundAt;

  // ---------- scene build ----------
  const COLS = [-160, -132, -108, -88, -74, -64, -58, -52, -46, -41, -36, -31, -27, -23, -19.6, -17, -14.5, -12.5, -10.8, -9.2, -7.8, -6.8, -6.2, -4.3, 0, 4.3, 6.2, 6.8, 7.8, 9.2, 10.8, 12.5, 14.5, 17, 19.6, 23, 27, 31, 36, 41, 46, 52, 58, 64, 74, 88, 108, 132, 160];
  const lin = (c) => c < 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const share = (geo, a, b, i0, n) => { // slice of an indexed geometry with its own bounds, so off-screen parts are culled
    const g = new T.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); const Idx = geo.index.array; g.setIndex(new T.BufferAttribute(Idx.slice(i0, i0 + n), 1));
    const p = geo.attributes.position, bx = new T.Box3(), v = new T.Vector3(); for (let i = a; i < b; i++) bx.expandByPoint(v.fromBufferAttribute(p, i)); g.boundingSphere = bx.getBoundingSphere(new T.Sphere()); g.boundingBox = bx; return g;
  };
  // Rows of vertices along the road: row(i, put) calls put(offset, height, u, v) for each column.
  let chunks = []; // { m, s, near, far }: things shown only within a range of road distance from the bus
  function ribbon(P, grp, mat, i0, i1, step, row, shadow) {
    const pos = [], uv = [], idx = []; let w = 0, rows = 0;
    for (let i = i0; i <= i1; i += step) { let c = 0; const rx = -P.tz[i], rz = P.tx[i]; row(i, (d, h, u, v) => { pos.push(P.x[i] + rx * d, P.y[i] + h, P.z[i] + rz * d); uv.push(u, v); c++; }); w = c; rows++; if (rows > 1) for (let k = 0; k < w - 1; k++) { const a = (rows - 2) * w + k, b = a + w; idx.push(a, a + 1, b, b, a + 1, b + 1); } }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(new T.Uint32BufferAttribute(idx, 1)); geo.computeVertexNormals();
    const R = 60, per = (w - 1) * 6; for (let r = 0; r < rows - 1; r += R) { const n = Math.min(R, rows - 1 - r), m = new T.Mesh(share(geo, r * w, (r + n + 1) * w, r * per, n * per), mat); m.receiveShadow = true; m.castShadow = !!shadow; grp.add(m); if (rows > R) chunks.push({ m, s: (i0 + (r + n / 2) * step) * P.ds, near: 0, far: 1500 }); }
  }
  // Hard-edged strips (rail, wall, kerb): prof = [d0, h0, d1, h1] faces, colour(i) picks the tint.
  function strips(P, grp, mat, step, where, prof, colour) {
    const N0 = 150; for (let s = 0; s < P.n; s += N0) {
      const pos = [], uv = [], col = [], idx = [];
      for (let i = s; i < Math.min(P.n - step - 1, s + N0); i += step) { const side = where(i); if (!side || where(i + step) !== side) continue; const c = colour(i), j = i + step; let acc = 0;
        for (const f of prof) { const l = Math.hypot(f[2] - f[0], f[3] - f[1]), b = pos.length / 3; for (const q of [i, j]) for (const e of [0, 2]) { const d = f[e] * side; pos.push(P.x[q] - P.tz[q] * d, P.y[q] + f[e + 1], P.z[q] + P.tx[q] * d); uv.push(q * P.ds / 2.6, (acc + (e ? l : 0)) / 2.6); col.push(...c); } acc += l; if (side > 0) idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); else idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); } }
      if (!idx.length) continue; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new T.Mesh(g, mat); m.castShadow = m.receiveShadow = true; grp.add(m); chunks.push({ m, s: (s + N0 / 2) * P.ds, near: 0, far: 750 });
    }
  }
  const dbl = {}; const two = (k) => { if (!dbl[k]) { dbl[k] = GX.mat[k].clone(); dbl[k].side = T.DoubleSide; } return dbl[k]; };

  BY.buildWorld = function (scene, P) {
    const grp = new T.Group(); scene.add(grp);
    const def = P.def, M = GX.mat, tmp = {}, tiles = []; chunks = [];
    // road ribbon: u = metres from the centre line, v = metres along
    ribbon(P, grp, M.road, 0, P.n - 1, 1, (i, put) => { for (const s of [-4.2, -2.1, 0, 2.1, 4.2]) put(s, 0.03, s, i * P.ds); });
    // near terrain strip (follows the road)
    {
      const step = 2, rows = Math.floor((P.n - 1) / step) + 1, w = COLS.length;
      const pos = new Float32Array(rows * w * 3), col = new Float32Array(rows * w * 3), idx = new Uint32Array((rows - 1) * (w - 1) * 6);
      let v = 0, q = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < w; c++) {
          stripPt(P, r * step, COLS[c], tmp);
          pos[v * 3] = tmp.x; pos[v * 3 + 1] = tmp.h; pos[v * 3 + 2] = tmp.z;
          col[v * 3] = lin(tmp.r); col[v * 3 + 1] = lin(tmp.g); col[v * 3 + 2] = lin(tmp.b); v++;
        }
        if (r) { const a = (r - 1) * w, b = r * w; for (let c = 0; c < w - 1; c++) { idx[q++] = a + c; idx[q++] = a + c + 1; idx[q++] = b + c; idx[q++] = a + c + 1; idx[q++] = b + c + 1; idx[q++] = b + c; } }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
      geo.setIndex(new T.BufferAttribute(idx, 1)); geo.computeVertexNormals();
      const R = 60, per = (w - 1) * 6;
      for (let r = 0; r < rows - 1; r += R) { const n = Math.min(R, rows - 1 - r), m = new T.Mesh(share(geo, r * w, (r + n + 1) * w, r * per, n * per), M.terrain); m.receiveShadow = true; grp.add(m); chunks.push({ m, s: (r + n / 2) * step * P.ds, near: 0, far: 1500 }); }
    }
    // coarse far grid
    {
      let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
      for (let i = 0; i < P.n; i += 10) { minx = Math.min(minx, P.x[i]); maxx = Math.max(maxx, P.x[i]); minz = Math.min(minz, P.z[i]); maxz = Math.max(maxz, P.z[i]); }
      const G = 2600, cs = 40;
      minx -= G; maxx += G; minz -= G; maxz += G;
      const nx = Math.ceil((maxx - minx) / cs) + 1, nz = Math.ceil((maxz - minz) / cs) + 1;
      const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), off = new Float32Array(nx * nz), idx = [], cuts = [];
      for (let j = 0; j < nz; j++) {
        for (let k = 0; k < nx; k++) {
          const x = minx + k * cs, z = minz + j * cs;
          const o = groundAt(P, x, z, undefined), a = Math.abs(o.d), v = j * nx + k;
          pos[v * 3] = x; pos[v * 3 + 1] = o.h - 14 * (1 - sm(110, 170, a)) - 1.5; pos[v * 3 + 2] = z;
          col[v * 3] = lin(o.r); col[v * 3 + 1] = lin(o.g); col[v * 3 + 2] = lin(o.b);
          off[v] = a;
        }
      }
      const TS = 24; for (let tj = 0; tj < nz - 1; tj += TS) for (let tk = 0; tk < nx - 1; tk += TS) {
        const s0 = idx.length; for (let j = tj; j < Math.min(nz - 1, tj + TS); j++) for (let k = tk; k < Math.min(nx - 1, tk + TS); k++) { const a = j * nx + k, m = Math.min(off[a], off[a + 1], off[a + nx], off[a + nx + 1]); if (m > G) continue; idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
        if (idx.length > s0) cuts.push([s0, idx.length - s0]);
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
      geo.setIndex(new T.Uint32BufferAttribute(idx, 1)); geo.computeVertexNormals();
      for (const [i0, n] of cuts) { const g = new T.BufferGeometry(), bx = new T.Box3(), v = new T.Vector3(); g.attributes = geo.attributes; g.setIndex(new T.BufferAttribute(geo.index.array.slice(i0, i0 + n), 1)); for (const q of g.index.array) bx.expandByPoint(v.fromBufferAttribute(geo.attributes.position, q)); g.boundingSphere = bx.getBoundingSphere(new T.Sphere()); const m = new T.Mesh(g, M.terrain); grp.add(m); tiles.push(m); }
    }
    // river on the valley side
    if (def.river) ribbon(P, grp, M.water, 0, P.n - 1, 2, (i, put) => { for (let k = 0; k <= 4; k++) { const d = squeeze(P, i, RIVER.d - 12.5 + k * 6.25); put(d, -RIVER.depth, (k - 2) * 5, i * P.ds); } });
    // valley side: posts and beam rail; hill side: stone wall; villages: kerbs
    const inst = (geo, mat, list, range, o) => { // instances split into stretches of road, each culled on its own
      o = o || {}; const SZ = o.size || 60, bk = {}, d = new T.Object3D(); if (!geo.boundingSphere) geo.computeBoundingSphere(); const br = geo.boundingSphere.radius + geo.boundingSphere.center.length();
      list.forEach((p) => (bk[Math.floor(p[6] / SZ)] = bk[Math.floor(p[6] / SZ)] || []).push(p));
      for (const k in bk) {
        const l = bk[k], g = new T.BufferGeometry(); g.index = geo.index; g.attributes = geo.attributes; const bx = new T.Box3(), v = new T.Vector3(); let ms = 0; l.forEach((p) => { bx.expandByPoint(v.set(p[0], p[1], p[2])); ms = Math.max(ms, p[4] || 1); }); g.boundingSphere = bx.getBoundingSphere(new T.Sphere()); g.boundingSphere.radius += br * ms;
        const m = new T.InstancedMesh(g, mat, l.length); l.forEach((p, n) => { d.position.set(p[0], p[1], p[2]); d.rotation.set(0, p[3] || 0, 0); d.scale.setScalar(p[4] || 1); d.updateMatrix(); m.setMatrixAt(n, d.matrix); if (p[5]) m.setColorAt(n, p[5]); });
        m.castShadow = o.shadow !== false; m.receiveShadow = true; if (o.layer) m.layers.set(o.layer); grp.add(m); chunks.push({ m, s: (+k + 0.5) * SZ * P.ds, near: o.near || 0, far: range, grass: o.layer === 1 });
      }
    };
    const kit = (fn) => { const k = new MD.Kit(); fn(k); const g = k.build(); return g.children.map((c) => [c.geometry, c.material]); };
    const flat = (i) => P.flat[i] > 0.5;
    if (def.hill) {
      const Y = [0.82, 0.52, 0.03], K = [0.02, 0.02, 0.022], ST = [0.62, 0.57, 0.5], posts = [];
      const rail = (i) => (flat(i) || Math.abs(P.vs[i]) < 0.5 ? 0 : Math.sign(P.vs[i])), wall = (i) => -rail(i);
      strips(P, grp, two('paint'), 1, rail, [[4.94, 0.40, 4.88, 0.47], [4.88, 0.47, 4.88, 0.53], [4.88, 0.53, 4.94, 0.58], [4.94, 0.58, 4.88, 0.63], [4.88, 0.63, 4.88, 0.69], [4.88, 0.69, 4.94, 0.76]], (i) => (i >> 1) & 1 ? Y : K);
      strips(P, grp, two('masonry'), 2, wall, [[5.62, -0.2, 5.54, 0.82], [5.46, 0.82, 5.46, 0.95], [5.46, 0.95, 6.02, 0.95], [6.02, 0.95, 6.02, -0.2]], () => ST);
      for (let i = 0; i < P.n; i += 2) { const s = rail(i); if (s) posts.push([P.x[i] - P.tz[i] * 5.0 * s, P.y[i], P.z[i] + P.tx[i] * 5.0 * s, Math.atan2(P.tx[i], P.tz[i]), 1, null, i]); }
      kit((k) => k.add('metal', MD.RB(0.1, 0.95, 0.12, 0.02), 0, 0.3, 0, { c: 0xb8bcc0 })).forEach(([g, m]) => inst(g, m, posts, 200, { layer: 1 }));
    }
    strips(P, grp, two('masonry'), 2, (i) => (flat(i) ? 1 : 0), [[4.55, 0.0, 4.55, 0.17], [4.55, 0.17, 4.85, 0.17], [4.85, 0.17, 4.85, -0.15]], (i) => (i >> 1) & 1 ? [0.75, 0.73, 0.68] : [0.55, 0.36, 0.05]);
    strips(P, grp, two('masonry'), 2, (i) => (flat(i) ? -1 : 0), [[4.55, 0.0, 4.55, 0.17], [4.55, 0.17, 4.85, 0.17], [4.85, 0.17, 4.85, -0.15]], (i) => (i >> 1) & 1 ? [0.75, 0.73, 0.68] : [0.55, 0.36, 0.05]);

    // instanced props along the road: km stones, power poles and wires, trees, rocks, grass
    seed = 4242;
    const stones = [], poles = [], trees = [], rocks = [], grass = [], wire = [];
    for (let i = 10; i < P.n; i += 50) { if (flat(i)) continue; const rx = -P.tz[i], rz = P.tx[i]; stones.push([P.x[i] - rx * 5.25, P.y[i] - 0.1, P.z[i] - rz * 5.25, Math.atan2(P.tx[i], P.tz[i]), 1, null, i]); }
    let lp = null;
    for (let i = 0; i < P.n; i += 24) {
      const side = P.vs[i] > 0.5 ? -1 : 1, rx = -P.tz[i], rz = P.tx[i], x = P.x[i] + rx * 7.4 * side, z = P.z[i] + rz * 7.4 * side, y = groundAt(P, x, z, i).h - 0.2, a = Math.atan2(P.tx[i], P.tz[i]);
      poles.push([x, y, z, a, 1, null, i]);
      if (lp && lp.side === side) for (const o of [-0.95, 0, 0.95]) for (let t = 0; t < 8; t++) for (const f of [t / 8, (t + 1) / 8]) { const X = Math.cos(lp.a), Z = -Math.sin(lp.a), X2 = Math.cos(a), Z2 = -Math.sin(a); wire.push(lerp(lp.x + X * o, x + X2 * o, f), lerp(lp.y, y, f) + 8.75 - Math.sin(f * Math.PI) * 0.9, lerp(lp.z + Z * o, z + Z2 * o, f)); }
      lp = { x, y, z, a, side };
    }
    const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(wire, 3)); grp.add(new T.LineSegments(wg, wireM = wireM || new T.LineBasicMaterial({ color: 0x15171a })));
    const tint = (h, s, l) => new T.Color().setHSL(h, s, l);
    for (let i = 0; i < P.n; i += 2) {
      const rx = -P.tz[i], rz = P.tx[i], put = (d, ground) => { const dd = squeeze(P, i, d), x = P.x[i] + rx * dd, z = P.z[i] + rz * dd; if (ground) return [x, stripH(P, i, d), z]; const o = groundAt(P, x, z, i); return Math.abs(o.d) < 11 || (P.flat[o.i] > 0.05 && Math.abs(o.d) < 24) || (def.river && o.d > 42 && o.d < 74) ? null : [x, o.h - 0.15, z]; };
      for (let t = 0; t < (def.hill ? 2 : 1); t++) {
        const d = (rnd() < 0.5 ? -1 : 1) * (12 + Math.pow(rnd(), 1.6) * 145); if (rnd() < 0.45) continue;
        const p = put(d); if (!p) continue; trees.push([...p, rnd() * 6.28, 0.75 + rnd() * 0.75, tint(0.2 + rnd() * 0.09, 0.32 + rnd() * 0.2, 0.62 + rnd() * 0.2), i, rnd()]);
      }
      if (def.hill && rnd() < 0.5) { const s = P.vs[i] > 0 ? -1 : 1, d = s * (7 + rnd() * 12); if (!flat(i)) { const p = put(d, 1); rocks.push([p[0], p[1], p[2], rnd() * 6.28, 0.2 + rnd() * rnd() * 1.1, tint(0.09, 0.1, 0.6 + rnd() * 0.3), i]); } }
      if (def.river) for (let t = 0; t < 2; t++) { const d = RIVER.d + (rnd() < 0.5 ? -1 : 1) * (8 + rnd() * 6), p = put(d, 1); rocks.push([p[0], p[1], p[2], rnd() * 6.28, 0.4 + rnd() * rnd() * 2.2, tint(0.1, 0.05, 0.75 + rnd() * 0.2), i]); }
      if (!flat(i)) for (let t = 0; t < 14; t++) { const s = rnd() < 0.5 ? -1 : 1, d = s * (6.5 + rnd() * rnd() * 20), j = Math.min(P.n - 1, i + (rnd() * 2 | 0)); if (def.hill && s * P.vs[i] < 0 && Math.abs(d) < 10 && rnd() < 0.7) continue; const dd = squeeze(P, j, d), o = (rnd() - 0.5) * 2; grass.push([P.x[j] - P.tz[j] * dd + P.tx[j] * o, stripH(P, j, d), P.z[j] + P.tx[j] * dd + P.tz[j] * o, rnd() * 6.28, 0.55 + rnd() * 0.85, tint(0.17 + rnd() * 0.09, 0.3, 0.42 + rnd() * 0.2), i]); }
    }
    kit((k) => k.add('plaster', MD.RB(0.36, 0.95, 0.2, 0.09, 3), 0, 0.38, 0, { c: 0xf4f1ea }).add('plaster', MD.RB(0.375, 0.3, 0.215, 0.09, 3), 0, 0.74, 0, { c: 0xd42a20 }).add('plaster', MD.B(0.5, 0.12, 0.34), 0, 0.02, 0, { c: 0xb8b2a6 })).forEach(([g, m]) => inst(g, m, stones, 260, { layer: 1, size: 120 }));
    kit((k) => { k.add('wood', MD.C(0.1, 0.16, 9.2, 9), 0, 4.6, 0, { c: 0x9a8a78 }).add('metal', MD.B(2.3, 0.1, 0.1), 0, 8.5, 0, { c: 0x5a5e60 }).add('metal', MD.rod([0.6, 8.45, 0], [0, 7.8, 0], 0.025), 0, 0, 0, { c: 0x5a5e60 }).add('metal', MD.rod([-0.6, 8.45, 0], [0, 7.8, 0], 0.025), 0, 0, 0, { c: 0x5a5e60 }); for (const x of [-0.95, 0, 0.95]) k.add('metal', MD.C(0.05, 0.075, 0.2, 8), x, 8.65, 0, { c: 0x8a4a2c }); }).forEach(([g, m]) => inst(g, m, poles, 700, { size: 180 }));
    const pl = MD.plants(), pine = trees.filter((t) => def.hill && t[7] < 0.62), broad = trees.filter((t) => !(def.hill && t[7] < 0.62));
    for (const [list, trunk, near, far, mat] of [[pine, pl.pineT, pl.pine, pl.pineFar, MD.leaf.pine], [broad, pl.broadT, pl.broad, pl.broadFar, MD.leaf.broad]]) { if (!list.length) continue; const bare = list.map((t) => [t[0], t[1], t[2], t[3], t[4], null, t[6]]); inst(trunk, M.bark, bare, 420, { size: 90 }); inst(near, mat, list, 150); inst(far, mat, list, 1500, { near: 150 }); }
    if (rocks.length) inst(pl.rock, M.rock, rocks, 300, { layer: 1, size: 90 });
    inst(pl.grass, MD.leaf.grass, grass, 130, { shadow: false, layer: 1 }); // layer 1 is skipped by the mirrors

    // horn signs at blind bends
    const hornMarks = [];
    if (def.hill) {
      for (let i = 60; i < P.n - 60; i++) {
        if (Math.abs(P.curv[i]) > 0.011 && (!hornMarks.length || i - hornMarks[hornMarks.length - 1].i > 120)) {
          const j = i - 45; // sign before the bend
          hornMarks.push({ i, s: i * P.ds, done: false });
          const rx = -P.tz[j], rz = P.tx[j], sg = MD.hornSign(1.2);
          sg.position.set(P.x[j] - rx * 5.3, P.y[j], P.z[j] - rz * 5.3);
          sg.rotation.y = Math.atan2(P.tx[j], P.tz[j]) + Math.PI;
          grp.add(sg); chunks.push({ m: sg, s: j * P.ds, near: 0, far: 320 });
        }
      }
    }
    P.hornMarks = hornMarks;

    // villages at stops: everything static is merged into one mesh per material
    P.villages = [];
    const bayM = BY._bayM = BY._bayM || new T.MeshStandardMaterial({ map: bayTex(), transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false });
    P.stops.forEach((st, k) => {
      const vg = new T.Group(); grp.add(vg); P.villages.push(vg);
      const i = st.i, rx = -P.tz[i], rz = P.tx[i], hd = Math.atan2(P.tx[i], P.tz[i]);
      // bus bay box painted on the left lane, following the road surface
      const h = Math.round(12 / P.ds), i0 = Math.max(0, i - h), i1 = Math.min(P.n - 1, i + h);
      ribbon(P, vg, bayM, i0, i1, 1, (j, put) => { put(-4.2, 0.045, 0, (j - i0) / (i1 - i0)); put(0, 0.045, 1, (j - i0) / (i1 - i0)); });
      const sign = MD.nameBoard(st.en, st.ne);
      sign.position.set(P.x[i] - rx * 6.9 + P.tx[i] * 14, P.y[i] - 0.1, P.z[i] - rz * 6.9 + P.tz[i] * 14);
      sign.rotation.y = hd + Math.PI;
      vg.add(sign);
      seed = 100 + k * 31;
      const kt = new MD.Kit(), at = (j, d, turn, dy) => { kt.base.makeRotationY(Math.atan2(P.tx[j], P.tz[j]) + turn).setPosition(P.x[j] - P.tz[j] * d, P.y[j] + dy, P.z[j] + P.tx[j] * d); };
      for (let n = 0; n < 12; n++) {
        const j = Math.max(0, Math.min(P.n - 1, i + Math.round(((n - 6) * 9 + rnd() * 1.5) / P.ds))), side = n % 2 ? 1 : -1;
        at(j, side * (12 + rnd() * 2.2), side > 0 ? Math.PI / 2 : -Math.PI / 2, -0.15);
        const shop = n >= 3 && n <= 8; kt.stamp(MD.houseKit(shop ? (n - 3 + k * 5) % 7 : 7 + (n + k * 3) % 6)); // shops in the middle of the bazaar
      }
      for (let n = -2; n <= 2; n++) { const j = Math.max(0, Math.min(P.n - 1, i + Math.round((n * 22 + 5) / P.ds))), side = n & 1 ? 1 : -1; at(j, side * 5.9, side > 0 ? Math.PI / 2 : -Math.PI / 2, -0.15); MD.streetLamp(kt); }
      kt.build(vg);
      const fl = MD.flagLine(16); // prayer flags across the road
      fl.position.set(P.x[i] + P.tx[i] * -20, P.y[i] + 6.5, P.z[i] + P.tz[i] * -20);
      fl.rotation.y = hd;
      vg.add(fl);
      // waiting passengers on the bay kerb
      st.people = [];
      const want = k === 0 ? 0 : (k === P.stops.length - 1 ? 0 : 2 + (rnd() * 4 | 0));
      for (let p = 0; p < want; p++) {
        const fig = makePerson(), off = -6 + p * 1.6;
        fig.position.set(P.x[i] - rx * 5.4 + P.tx[i] * off, P.y[i] - 0.12, P.z[i] - rz * 5.4 + P.tz[i] * off);
        fig.rotation.y = hd - Math.PI / 2 + (p % 3 - 1) * 0.5; // facing the road
        vg.add(fig); st.people.push(fig);
      }
      st.wait = want;
    });
    P.chunks = chunks; P.tiles = tiles; P.trees = trees;
    return grp;
  };
  let wireM;
  // show each stretch of props only within its range; swaps detailed and simple tree crowns
  BY.updateWorld = function (P, s) { const low = GX.Q === 0; for (const c of P.chunks) { const d = Math.abs(c.s - s); c.m.visible = d < (low ? c.far * 0.6 : c.far) && d >= (low ? c.near * 0.6 : c.near) && !(low && c.grass); }
    const i = Math.min(P.n - 1, Math.max(0, Math.round(s / P.ds))), reach = low ? 2300 : 3200;
    for (const m of P.tiles) { const b = m.geometry.boundingSphere; m.visible = Math.hypot(b.center.x - P.x[i], b.center.z - P.z[i]) - b.radius < reach; }
  };

  function bayTex() {
    return MD.canvasTex(256, 1024, (g, w, h) => {
      g.strokeStyle = '#f2b820'; g.lineWidth = 16; g.strokeRect(14, 14, w - 28, h - 28);
      g.lineWidth = 10; for (let y = 70; y < h - 60; y += 74) { g.beginPath(); g.moveTo(22, y); g.lineTo(w - 22, y + 44); g.stroke(); }
      g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.6})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 5, 1 + Math.random() * 7); }
    });
  }
  const makePerson = () => BY.makePerson();

  // ---------- skyline peaks ----------
  BY.makePeaks = function () {
    const grp = new T.Group(), RN = 26, SN = 72, mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, fog: false });
    const list = ['Annapurna I', 'Annapurna II', 'Machhapuchhre', 'Manaslu', 'Himalchuli', 'Ganesh Himal', 'Dhaulagiri', 'Langtang Lirung', 'Nilgiri'];
    const peaks = []; grp.userData.mat = mat;
    const ridge = (x, z) => { let s = 0, a = 0.5, f = 1, w = 1; for (let o = 0; o < 5; o++) { const n = 1 - Math.abs(N.vnoise(x * f, z * f) * 2 - 1); s += a * n * n * w; w = 0.4 + 0.6 * n; f *= 2.05; a *= 0.5; } return s; };
    N.PEAKS.forEach((p, id) => {
      if (!list.includes(p[0])) return;
      const q = N.project(p[2], p[3]), pos = [], col = [], idx = [], fish = p[0] === 'Machhapuchhre', o = id * 7.3;
      const hAt = (x, z) => { const r = Math.min(1, Math.hypot(x, z)), a = Math.pow(1 - r, 1.35), b = fish ? 0.965 * Math.pow(Math.max(0, 1 - Math.hypot(x - 0.075, z - 0.02)), 1.9) : 0; return Math.max(fish ? Math.pow(1 - r, 1.9) : a, b) + (ridge(x * 3.1 + o, z * 3.1 + o) - 0.42) * 0.62 * Math.pow(r, 0.6) * (1 - r); };
      for (let r = 0; r <= RN; r++) for (let s = 0; s <= SN; s++) {
        const f = Math.pow(r / RN, 1.25), a = s / SN * Math.PI * 2, x = Math.cos(a) * f, z = Math.sin(a) * f, y = hAt(x, z), e = 0.012;
        const sl = Math.hypot(hAt(x + e, z) - y, hAt(x, z + e) - y) / e, n = N.vnoise(x * 14 + o, z * 14); pos.push(x, y, z);
        const k = sm(0.2, 0.36, y + (n - 0.5) * 0.16) * (1 - sm(1.7, 3.1, sl + n * 0.6) * 0.85);
        col.push(lerp(0.10 + n * 0.05, 0.86, k), lerp(0.105 + n * 0.04, 0.89, k), lerp(0.12 + n * 0.03, 0.95, k));
        if (r && s) { const v = r * (SN + 1) + s, u = v - SN - 1; idx.push(u - 1, u, v - 1, u, v, v - 1); }
      }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      const m = new T.Mesh(geo, mat); m.frustumCulled = false; grp.add(m);
      peaks.push({ m, x: q.x, z: q.z, h: p[4], name: p[0], ne: p[1] });
    });
    grp.userData.peaks = peaks;
    return grp;
  };
})();
