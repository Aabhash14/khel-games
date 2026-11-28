// Bus Yatra world: the road (a spline through the real highway stops), terrain cut around it,
// river, villages, trees, snow peaks on the skyline, the bus and the traffic models.
(function () {
  const BY = window.BY = window.BY || {};
  const N = window.NEPAL;
  const T = THREE;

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

  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.anisotropy = 4; return t;
  }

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
    } else {
      const k = a - 6.2;
      // hill side: cut wall then terraces
      let hh = y + Math.min(k, 4) * 1.6 + Math.max(0, k - 4) * 0.55 + k * k * 0.0016 + (n1 - 0.45) * k * 0.35;
      const tq = 2.4, terr = Math.floor(hh / tq) * tq;
      hh = lerp(hh, terr, k > 10 ? 0.65 : 0);
      // valley side: down to the river, then up the far side
      const RV = 58;
      let vh;
      if (a < RV) vh = y - 0.4 - Math.pow(Math.max(0, k) / (RV - 6.2), 1.15) * 24 + (n2 - 0.5) * 2 * sm(8, 20, k);
      else vh = y - 24.4 + (a - RV) * 0.45 + (a - RV) ** 2 * 0.0018 + (n1 - 0.45) * (a - RV) * 0.3;
      const wt = (1 + P.vs[i] * Math.sign(d)) / 2;
      h = lerp(hh, vh, wt);
      // colours
      const band = ((h % tq) + tq) % tq < 0.35;
      if (wt < 0.5 && k < 3.5) { r = 0.46 + n2 * 0.1; g = 0.4; b = 0.32; }
      else if (wt > 0.5 && Math.abs(a - RV) < 9 && P.def.river) { r = 0.7; g = 0.66; b = 0.55; }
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

  // ---------- textures ----------
  let roadTex;
  function makeRoadTex() {
    return canvasTex(128, 256, (g, w, h) => {
      g.fillStyle = '#3d3d40'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2200; i++) { const v = 50 + Math.random() * 30 | 0; g.fillStyle = `rgb(${v},${v},${v + 3})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.fillStyle = '#e9e4d6'; g.fillRect(4, 0, 4, h); g.fillRect(w - 8, 0, 4, h);
      g.fillStyle = '#f2c230'; g.fillRect(w / 2 - 2, 0, 4, h * 0.5);
    });
  }

  // ---------- scene build ----------
  BY.buildWorld = function (scene, P) {
    const grp = new T.Group(); scene.add(grp);
    const def = P.def;
    roadTex = roadTex || makeRoadTex();
    roadTex.wrapS = T.ClampToEdgeWrapping; roadTex.wrapT = T.RepeatWrapping;

    // road ribbon
    {
      const pos = [], uv = [], idx = [];
      for (let i = 0; i < P.n; i++) {
        const rx = -P.tz[i], rz = P.tx[i];
        for (const s of [-4.2, 4.2]) { pos.push(P.x[i] + rx * s, P.y[i] + 0.03, P.z[i] + rz * s); uv.push(s < 0 ? 0 : 1, i * P.ds / 12); }
        if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      grp.add(new T.Mesh(geo, new T.MeshLambertMaterial({ map: roadTex, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })));
    }
    // near terrain strip (follows the road) and far grid
    const tmp = {};
    {
      const cols = [-160, -120, -90, -70, -55, -44, -36, -29, -23, -18, -14, -11, -8.5, -6.6, -4.4, 4.4, 6.6, 8.5, 11, 14, 18, 23, 29, 36, 44, 55, 70, 90, 120, 160];
      const step = 3, rows = Math.floor((P.n - 1) / step) + 1;
      const pos = new Float32Array(rows * cols.length * 3), col = new Float32Array(rows * cols.length * 3), idx = [];
      let v = 0;
      for (let r = 0; r < rows; r++) {
        const i = r * step, rx = -P.tz[i], rz = P.tx[i];
        // squeeze columns on the inside of tight bends so rows don't fold over
        const R = 1 / Math.max(1e-4, Math.abs(P.curv[i])), inSide = Math.sign(P.curv[i]);
        for (let c = 0; c < cols.length; c++) {
          let d = cols[c];
          if (Math.sign(d) === -inSide && Math.abs(d) > R * 0.7) d = Math.sign(d) * (R * 0.7 + (Math.abs(d) - R * 0.7) * 0.15);
          const x = P.x[i] + rx * d, z = P.z[i] + rz * d;
          profile(P, i, d, x, z, tmp);
          pos[v * 3] = x; pos[v * 3 + 1] = tmp.h; pos[v * 3 + 2] = z;
          col[v * 3] = tmp.r; col[v * 3 + 1] = tmp.g; col[v * 3 + 2] = tmp.b; v++;
        }
        if (r) {
          const a = (r - 1) * cols.length, b = r * cols.length;
          for (let c = 0; c < cols.length - 1; c++) idx.push(a + c, b + c, a + c + 1, a + c + 1, b + c, b + c + 1);
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
      geo.setIndex(idx); geo.computeVertexNormals();
      grp.add(new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })));
    }
    {
      let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
      for (let i = 0; i < P.n; i += 10) { minx = Math.min(minx, P.x[i]); maxx = Math.max(maxx, P.x[i]); minz = Math.min(minz, P.z[i]); maxz = Math.max(maxz, P.z[i]); }
      const M = 2600, cs = 40;
      minx -= M; maxx += M; minz -= M; maxz += M;
      const nx = Math.ceil((maxx - minx) / cs) + 1, nz = Math.ceil((maxz - minz) / cs) + 1;
      const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), idx = [];
      let hint;
      for (let j = 0; j < nz; j++) {
        hint = undefined;
        for (let k = 0; k < nx; k++) {
          const x = minx + k * cs, z = minz + j * cs;
          const o = groundAt(P, x, z, undefined);
          const a = Math.abs(o.d);
          const v = j * nx + k;
          pos[v * 3] = x; pos[v * 3 + 1] = o.h - 14 * (1 - sm(110, 170, a)) - 1.5; pos[v * 3 + 2] = z;
          col[v * 3] = o.r; col[v * 3 + 1] = o.g; col[v * 3 + 2] = o.b;
          if (j && k) { const a0 = (j - 1) * nx + k - 1; idx.push(a0, v - 1, a0 + 1, a0 + 1, v - 1, v); }
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
      geo.setIndex(idx); geo.computeVertexNormals();
      grp.add(new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true })));
    }
    // river ribbon on the valley side
    if (def.river) {
      const pos = [], idx = [];
      for (let i = 0; i < P.n; i += 3) {
        const rx = -P.tz[i], rz = P.tx[i], k = pos.length / 6;
        for (const s of [48, 68]) pos.push(P.x[i] + rx * s, P.y[i] - 23.6, P.z[i] + rz * s);
        if (k) { const a = (k - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      BY.riverMat = new T.MeshPhongMaterial({ color: 0x5a8f86, shininess: 80, specular: 0x99bbbb, side: T.DoubleSide });
      grp.add(new T.Mesh(geo, BY.riverMat));
    }
    // guard rail on the valley side (yellow/black), walls on the hill side
    if (def.hill) {
      const pos = [], col = [], idx = [];
      const addQuad = (x0, y0, z0, x1, y1, z1, h, c0, c1) => {
        const b = pos.length / 3;
        pos.push(x0, y0, z0, x1, y1, z1, x0, y0 + h, z0, x1, y1 + h, z1);
        col.push(...c0, ...c1, ...c0, ...c1);
        idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
      };
      const Y = [0.95, 0.76, 0.12], K = [0.12, 0.12, 0.12], S = [0.62, 0.58, 0.52], S2 = [0.5, 0.47, 0.42];
      for (let i = 0; i < P.n - 2; i += 2) {
        const vs = P.vs[i]; if (Math.abs(vs) < 0.5) continue;
        const side = Math.sign(vs), j = i + 2;
        const ra = { x: -P.tz[i], z: P.tx[i] }, rb = { x: -P.tz[j], z: P.tx[j] };
        const c = (Math.floor(i / 2) & 1) ? Y : K;
        addQuad(P.x[i] + ra.x * 4.9 * side, P.y[i] + 0.45, P.z[i] + ra.z * 4.9 * side, P.x[j] + rb.x * 4.9 * side, P.y[j] + 0.45, P.z[j] + rb.z * 4.9 * side, 0.35, c, c);
        addQuad(P.x[i] - ra.x * 5.6 * side, P.y[i] - 0.1, P.z[i] - ra.z * 5.6 * side, P.x[j] - rb.x * 5.6 * side, P.y[j] - 0.1, P.z[j] - rb.z * 5.6 * side, 0.9, S, S2);
      }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      geo.setIndex(idx); geo.computeVertexNormals();
      grp.add(new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })));
    }
    // instanced props along the road: posts, km stones, power poles, trees
    const dummy = new T.Object3D();
    const inst = (geo, mat, list) => {
      const m = new T.InstancedMesh(geo, mat, list.length);
      list.forEach((p, k) => { dummy.position.set(p[0], p[1], p[2]); dummy.rotation.set(0, p[3] || 0, 0); dummy.scale.setScalar(p[4] || 1); dummy.updateMatrix(); m.setMatrixAt(k, dummy.matrix); if (p[5]) m.setColorAt(k, p[5]); });
      grp.add(m); return m;
    };
    seed = 4242;
    const stones = [], poles = [], trees = [], flags = [];
    for (let i = 10; i < P.n; i += 50) {
      const rx = -P.tz[i], rz = P.tx[i], s = P.vs[i] > 0.5 ? -1 : -1;
      stones.push([P.x[i] + rx * 5.3 * s, P.y[i], P.z[i] + rz * 5.3 * s, Math.atan2(P.tx[i], P.tz[i])]);
    }
    for (let i = 0; i < P.n; i += 30) {
      const side = P.vs[i] > 0.5 ? -1 : 1, rx = -P.tz[i], rz = P.tx[i];
      poles.push([P.x[i] + rx * 7.5 * side, P.y[i] + (def.hill && side * P.vs[i] < 0 ? 2 : 0), P.z[i] + rz * 7.5 * side]);
    }
    const tc = new T.Color();
    for (let i = 0; i < P.n; i += 2) {
      for (let t = 0; t < (def.hill ? 2 : 1); t++) {
        const d = (rnd() < 0.5 ? -1 : 1) * (12 + Math.pow(rnd(), 1.6) * 150);
        const rx = -P.tz[i], rz = P.tx[i], x = P.x[i] + rx * d, z = P.z[i] + rz * d;
        if (rnd() < 0.5) continue;
        const o = groundAt(P, x, z, i);
        if (Math.abs(o.d) < 10) continue;
        if (def.river && o.d > 40 && o.d < 75) continue;
        tc.setHSL(0.27 + rnd() * 0.08, 0.45 + rnd() * 0.2, 0.2 + rnd() * 0.12);
        trees.push([x, o.h, z, rnd() * 6, 0.7 + rnd() * 0.8, tc.clone()]);
      }
    }
    inst(new T.BoxGeometry(0.35, 0.7, 0.18).translate(0, 0.35, 0), new T.MeshLambertMaterial({ color: 0xf4f1ea }), stones);
    inst(new T.BoxGeometry(0.37, 0.22, 0.2).translate(0, 0.6, 0), new T.MeshLambertMaterial({ color: 0xd42a20 }), stones);
    inst(new T.CylinderGeometry(0.1, 0.14, 9, 5).translate(0, 4.5, 0), new T.MeshLambertMaterial({ color: 0x8a8378 }), poles);
    inst(new T.BoxGeometry(2.2, 0.12, 0.12).translate(0, 8.5, 0), new T.MeshLambertMaterial({ color: 0x5a544c }), poles);
    inst(new T.CylinderGeometry(0.18, 0.25, 2.4, 5).translate(0, 1.2, 0), new T.MeshLambertMaterial({ color: 0x5b4130 }), trees);
    const crown = new T.ConeGeometry(2.2, 6.5, 7).translate(0, 5.2, 0);
    if (!def.hill) { crown.dispose(); }
    inst(def.hill ? crown : new T.IcosahedronGeometry(3, 0).translate(0, 5, 0), new T.MeshLambertMaterial({ color: 0xffffff }), trees);

    // horn signs at blind bends
    const hornMarks = [];
    if (def.hill) {
      for (let i = 60; i < P.n - 60; i++) {
        if (Math.abs(P.curv[i]) > 0.011 && (!hornMarks.length || i - hornMarks[hornMarks.length - 1].i > 120)) {
          const j = i - 45; // sign before the bend
          hornMarks.push({ i, s: i * P.ds, done: false });
          const rx = -P.tz[j], rz = P.tx[j];
          const sg = signBoard('horn', 1.2);
          sg.position.set(P.x[j] - rx * 5.8, P.y[j], P.z[j] - rz * 5.8);
          sg.rotation.y = Math.atan2(P.tx[j], P.tz[j]) + Math.PI;
          grp.add(sg);
        }
      }
    }
    P.hornMarks = hornMarks;

    // villages at stops
    P.villages = [];
    P.stops.forEach((st, k) => {
      const vg = new T.Group(); grp.add(vg); P.villages.push(vg);
      const i = st.i;
      // bus bay box painted on the left lane
      const bay = new T.Mesh(new T.PlaneGeometry(4.2, 24), new T.MeshBasicMaterial({ map: bayTex(), transparent: true, polygonOffset: true, polygonOffsetFactor: -4 }));
      bay.rotation.x = -Math.PI / 2;
      const rx = -P.tz[i], rz = P.tx[i], hd = Math.atan2(P.tx[i], P.tz[i]);
      bay.position.set(P.x[i] - rx * 2.1, P.y[i] + 0.06, P.z[i] - rz * 2.1);
      bay.rotation.z = hd; bay.rotation.order = 'YXZ'; bay.rotation.set(-Math.PI / 2, 0, 0); bay.rotateOnWorldAxis(new T.Vector3(0, 1, 0), hd);
      vg.add(bay);
      // stop sign with names
      const sign = nameBoard(st.en, st.ne);
      sign.position.set(P.x[i] - rx * 6.5 + P.tx[i] * 14, P.y[i], P.z[i] - rz * 6.5 + P.tz[i] * 14);
      sign.rotation.y = hd + Math.PI;
      vg.add(sign);
      // houses on both sides
      seed = 100 + k * 31;
      const houseCols = [0xe8553b, 0x2e86c1, 0xf2c230, 0x58b368, 0xf4f1ea, 0xd96aa7, 0xff9a3c, 0x7fc6d6];
      for (let h = 0; h < 12; h++) {
        const off = (h - 6) * 9 + rnd() * 3, j = Math.max(0, Math.min(P.n - 1, i + Math.round(off / P.ds)));
        const side = h % 2 ? 1 : -1;
        if (def.hill && side * P.vs[j] > 0.3) continue; // no houses over the gorge
        const d = side * (10 + rnd() * 3);
        const rjx = -P.tz[j], rjz = P.tx[j];
        const x = P.x[j] + rjx * d, z = P.z[j] + rjz * d;
        const floors = 2 + (rnd() * 2 | 0);
        const house = makeHouse(houseCols[(rnd() * houseCols.length) | 0], floors, h === 4 || h === 5);
        house.position.set(x, P.y[j] - 0.2, z);
        house.rotation.y = Math.atan2(P.tx[j], P.tz[j]) + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
        vg.add(house);
      }
      // prayer flags across the road
      const fl = flagLine(16);
      fl.position.set(P.x[i] + P.tx[i] * -20, P.y[i] + 6.5, P.z[i] + P.tz[i] * -20);
      fl.rotation.y = hd + Math.PI / 2;
      vg.add(fl);
      // waiting passengers on the bay kerb
      st.people = [];
      const want = k === 0 ? 0 : (k === P.stops.length - 1 ? 0 : 2 + (rnd() * 4 | 0));
      for (let p = 0; p < want; p++) {
        const fig = makePerson();
        const off = -6 + p * 1.6;
        fig.position.set(P.x[i] - rx * 5.4 + P.tx[i] * off, P.y[i], P.z[i] - rz * 5.4 + P.tz[i] * off);
        fig.rotation.y = hd + Math.PI / 2;
        vg.add(fig); st.people.push(fig);
      }
      st.wait = want;
    });
    return grp;
  };

  function bayTex() {
    if (BY._bay) return BY._bay;
    return (BY._bay = canvasTex(64, 256, (g, w, h) => {
      g.strokeStyle = '#f2c230'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8);
      g.lineWidth = 4; for (let y = 20; y < h; y += 26) { g.beginPath(); g.moveTo(6, y); g.lineTo(w - 6, y + 14); g.stroke(); }
    }));
  }
  function signBoard(kind, s) {
    const g = new T.Group();
    const post = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 2.2, 5), new T.MeshLambertMaterial({ color: 0x777777 })); post.position.y = 1.1; g.add(post);
    const tex = canvasTex(128, 128, (c, w, h) => {
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(64, 6); c.lineTo(122, 116); c.lineTo(6, 116); c.closePath(); c.fill();
      c.strokeStyle = '#d42a20'; c.lineWidth = 10; c.stroke();
      c.fillStyle = '#222'; c.font = '800 34px Mukta, sans-serif'; c.textAlign = 'center';
      c.beginPath(); c.moveTo(40, 88); c.lineTo(60, 76); c.lineTo(60, 102); c.closePath(); c.fill(); c.fillRect(28, 82, 14, 12);
      c.strokeStyle = '#222'; c.lineWidth = 4; c.beginPath(); c.arc(64, 89, 10, -0.9, 0.9); c.stroke(); c.beginPath(); c.arc(64, 89, 18, -0.9, 0.9); c.stroke();
    });
    const pl = new T.Mesh(new T.PlaneGeometry(s, s), new T.MeshBasicMaterial({ map: tex, transparent: true, side: T.DoubleSide }));
    pl.position.y = 2.3; g.add(pl); return g;
  }
  function nameBoard(en, ne) {
    const g = new T.Group();
    const m = new T.MeshLambertMaterial({ color: 0x3b3b3b });
    for (const x of [-1.6, 1.6]) { const p = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 3, 5), m); p.position.set(x, 1.5, 0); g.add(p); }
    const tex = canvasTex(512, 192, (c, w, h) => {
      c.fillStyle = '#0d5c3a'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#f4f1ea'; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, h - 20);
      c.fillStyle = '#fff'; c.textAlign = 'center';
      c.font = '800 66px Mukta, sans-serif'; c.fillText(ne, w / 2, 86);
      c.font = '800 44px Mukta, sans-serif'; c.fillText(en.toUpperCase(), w / 2, 152);
    });
    const pl = new T.Mesh(new T.PlaneGeometry(3.6, 1.35), new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }));
    pl.position.y = 3.2; g.add(pl); return g;
  }
  function flagLine(len) {
    const g = new T.Group(); const cols = [0x2457c5, 0xf4f1ea, 0xd42a20, 0x2e9a4a, 0xf2c230];
    const geo = new T.PlaneGeometry(0.45, 0.6);
    for (let k = 0; k < len * 2; k++) {
      const f = new T.Mesh(geo, new T.MeshBasicMaterial({ color: cols[k % 5], side: T.DoubleSide }));
      const x = -len / 2 + k * 0.5; f.position.set(x, -Math.cos((x / len) * Math.PI) * 0.8 - 0.3, 0); g.add(f);
    }
    return g;
  }
  function makeHouse(color, floors, shop) {
    const g = new T.Group();
    const w = 6 + Math.random() * 2, dpt = 6, fh = 2.8;
    const body = new T.Mesh(new T.BoxGeometry(w, floors * fh, dpt), new T.MeshLambertMaterial({ color }));
    body.position.y = floors * fh / 2; g.add(body);
    const win = new T.MeshLambertMaterial({ color: 0x2a2f3a });
    const trim = new T.MeshLambertMaterial({ color: 0xf4f1ea });
    for (let f = 0; f < floors; f++) for (let k = -1; k <= 1; k++) {
      if (f === 0 && shop) continue;
      const wi = new T.Mesh(new T.BoxGeometry(1, 1.2, 0.1), win); wi.position.set(k * 1.9, f * fh + 1.5, dpt / 2 + 0.03); g.add(wi);
    }
    const slab = new T.Mesh(new T.BoxGeometry(w + 0.6, 0.2, dpt + 0.6), trim); slab.position.y = floors * fh + 0.1; g.add(slab);
    const tank = new T.Mesh(new T.CylinderGeometry(0.6, 0.6, 1.2, 8), new T.MeshLambertMaterial({ color: 0x222222 })); tank.position.set(w / 3, floors * fh + 0.8, -1); g.add(tank);
    if (shop) {
      const sh = new T.Mesh(new T.BoxGeometry(w, 0.15, 2.2), new T.MeshLambertMaterial({ color: 0xd42a20 })); sh.position.set(0, 2.6, dpt / 2 + 1); sh.rotation.x = 0.15; g.add(sh);
      const op = new T.Mesh(new T.BoxGeometry(w - 1, 2.2, 0.1), new T.MeshLambertMaterial({ color: 0x5b3a1e })); op.position.set(0, 1.1, dpt / 2 + 0.03); g.add(op);
      const bench = new T.Mesh(new T.BoxGeometry(2.5, 0.5, 0.6), new T.MeshLambertMaterial({ color: 0x8b5a2b })); bench.position.set(-1, 0.25, dpt / 2 + 1.4); g.add(bench);
    }
    return g;
  }
  const skin = [0x8d5a3b, 0xa8704a, 0x6e4430], cloth = [0xd42a20, 0x2457c5, 0xf2c230, 0x2e9a4a, 0x9b3fb5, 0xff7f3c, 0xf4f1ea];
  function makePerson() {
    const g = new T.Group();
    const b = new T.Mesh(new T.CylinderGeometry(0.2, 0.26, 1.1, 6), new T.MeshLambertMaterial({ color: cloth[(Math.random() * cloth.length) | 0] })); b.position.y = 0.95; g.add(b);
    const l = new T.Mesh(new T.CylinderGeometry(0.16, 0.14, 0.45, 6), new T.MeshLambertMaterial({ color: 0x2b2b33 })); l.position.y = 0.22; g.add(l);
    const h = new T.Mesh(new T.SphereGeometry(0.17, 8, 6), new T.MeshLambertMaterial({ color: skin[(Math.random() * 3) | 0] })); h.position.y = 1.66; g.add(h);
    if (Math.random() < 0.5) { const bag = new T.Mesh(new T.BoxGeometry(0.4, 0.35, 0.25), new T.MeshLambertMaterial({ color: 0x6b4b2a })); bag.position.set(0.3, 0.7, 0); g.add(bag); }
    return g;
  }
  BY.makePerson = makePerson;

  // ---------- the bus ----------
  BY.makeBus = function () {
    const g = new T.Group();
    const L = 11, W = 2.5, H = 2.6, y0 = 0.75;
    const side = canvasTex(1024, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f6efe0'); gr.addColorStop(0.18, '#f6efe0'); gr.addColorStop(0.2, '#d42a20'); gr.addColorStop(1, '#a3161c');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      // windows
      c.fillStyle = '#1b2a3a';
      for (let k = 0; k < 9; k++) { c.fillRect(70 + k * 100, 56, 86, 70); }
      c.fillStyle = 'rgba(255,255,255,.18)'; for (let k = 0; k < 9; k++) c.fillRect(74 + k * 100, 60, 30, 62);
      // truck-art bands
      const band = (y, col1, col2) => { for (let x = 0; x < w; x += 24) { c.fillStyle = (x / 24) & 1 ? col1 : col2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 12, y - 10); c.lineTo(x + 24, y); c.closePath(); c.fill(); } };
      c.fillStyle = '#f2c230'; c.fillRect(0, 134, w, 10); band(156, '#2457c5', '#2e9a4a');
      c.fillStyle = '#f2c230'; c.fillRect(0, 232, w, 8);
      for (let x = 40; x < w; x += 110) { c.fillStyle = '#f2c230'; c.beginPath(); c.arc(x, 200, 13, 0, 7); c.fill(); c.fillStyle = '#2e9a4a'; c.beginPath(); c.arc(x, 200, 6, 0, 7); c.fill(); }
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '800 44px Mukta, sans-serif';
      c.strokeStyle = '#5a0b0e'; c.lineWidth = 6; c.strokeText('हिमाली यातायात  ·  HIMALI YATAYAT', w / 2, 212); c.fillText('हिमाली यातायात  ·  HIMALI YATAYAT', w / 2, 212);
      c.fillStyle = '#d42a20'; c.font = '800 22px Mukta, sans-serif'; c.fillText('काठमाडौँ ⇄ पोखरा ⇄ बुटवल', w / 2, 38);
    });
    const front = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#d42a20'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#1b2a3a'; c.fillRect(12, 40, w - 24, 104);
      c.fillStyle = 'rgba(255,255,255,.15)'; c.fillRect(16, 44, 70, 96);
      c.fillStyle = '#f6efe0'; c.fillRect(0, 0, w, 36);
      c.fillStyle = '#d42a20'; c.font = '800 24px Mukta, sans-serif'; c.textAlign = 'center'; c.fillText('हिमाली', w / 2, 28);
      c.fillStyle = '#f2c230'; c.fillRect(0, 150, w, 8);
      c.fillStyle = '#2457c5'; for (let x = 0; x < w; x += 20) { c.beginPath(); c.moveTo(x, 172); c.lineTo(x + 10, 162); c.lineTo(x + 20, 172); c.fill(); }
      c.fillStyle = '#ddd'; c.fillRect(70, 196, 116, 34); c.fillStyle = '#222'; c.font = '800 20px Mukta, sans-serif'; c.fillText('बा २ ख ४२०७', w / 2, 220);
      // fringe at the top of the windscreen
      for (let x = 14; x < w - 14; x += 8) { c.fillStyle = ['#f2c230', '#d42a20', '#2e9a4a', '#2457c5'][(x / 8) & 3]; c.fillRect(x, 40, 5, 14 + ((x / 8) & 1) * 6); }
    });
    const plain = new T.MeshLambertMaterial({ color: 0xa3161c });
    const roofM = new T.MeshLambertMaterial({ color: 0xf6efe0 });
    const sideM = new T.MeshLambertMaterial({ map: side });
    const frontM = new T.MeshLambertMaterial({ map: front });
    const body = new T.Mesh(new T.BoxGeometry(W, H, L), [sideM, sideM, roofM, plain, frontM, frontM]);
    body.position.y = y0 + H / 2; g.add(body);
    // rounded roof cap
    const cap = new T.Mesh(new T.CylinderGeometry(W / 2, W / 2, L - 0.2, 12, 1, false, -Math.PI / 2, Math.PI), roofM);
    cap.rotation.x = Math.PI / 2; cap.scale.set(1, 1, 0.22); cap.position.y = y0 + H; g.add(cap);
    // roof rack and luggage
    const rackM = new T.MeshLambertMaterial({ color: 0x333333 });
    const rack = new T.Mesh(new T.BoxGeometry(W - 0.2, 0.08, L * 0.6), rackM); rack.position.set(0, y0 + H + 0.45, -0.8); g.add(rack);
    for (const x of [-1, 1]) { const r = new T.Mesh(new T.BoxGeometry(0.06, 0.3, L * 0.6), rackM); r.position.set(x * (W / 2 - 0.12), y0 + H + 0.55, -0.8); g.add(r); }
    const bagCols = [0x2457c5, 0x6b4b2a, 0xd9a441, 0x2e9a4a, 0x8a2a5a, 0x444444];
    for (let k = 0; k < 9; k++) {
      const b = new T.Mesh(new T.BoxGeometry(0.6 + Math.random() * 0.5, 0.35 + Math.random() * 0.3, 0.6 + Math.random() * 0.5), new T.MeshLambertMaterial({ color: bagCols[k % bagCols.length] }));
      b.position.set((Math.random() - 0.5) * 1.4, y0 + H + 0.65, -3.6 + k * 0.7); b.rotation.y = Math.random() - 0.5; g.add(b);
    }
    // bumpers, horns, lights
    const chrome = new T.MeshPhongMaterial({ color: 0xdddddd, shininess: 90, specular: 0xffffff });
    const bump = new T.Mesh(new T.BoxGeometry(W + 0.1, 0.3, 0.25), chrome); bump.position.set(0, 0.75, L / 2 + 0.1); g.add(bump);
    const bump2 = bump.clone(); bump2.position.z = -L / 2 - 0.1; g.add(bump2);
    for (const x of [-0.4, 0.4]) { const hn = new T.Mesh(new T.ConeGeometry(0.12, 0.5, 8, 1, true), chrome); hn.rotation.x = Math.PI / 2; hn.position.set(x, y0 + H + 0.05, L / 2 - 0.1); g.add(hn); }
    const lampM = new T.MeshBasicMaterial({ color: 0xfff6d0 });
    g.userData.lamps = [];
    for (const x of [-0.85, 0.85]) { const lp = new T.Mesh(new T.CircleGeometry(0.17, 12), lampM); lp.position.set(x, 1.15, L / 2 + 0.01); g.add(lp); }
    const tailM = new T.MeshBasicMaterial({ color: 0x661111 }); g.userData.tail = tailM;
    for (const x of [-1, 1]) { const tl = new T.Mesh(new T.PlaneGeometry(0.25, 0.4), tailM); tl.position.set(x, 1.2, -L / 2 - 0.01); tl.rotation.y = Math.PI; g.add(tl); }
    // door (left side = +x in bus space)
    const door = new T.Mesh(new T.BoxGeometry(0.06, 2.0, 0.95), new T.MeshLambertMaterial({ color: 0x1b2a3a })); door.position.set(W / 2 + 0.02, y0 + 1.05, L / 2 - 1.3); g.add(door);
    g.userData.door = door;
    // fringe/tassels along the roof edge
    const tc = [0xf2c230, 0xd42a20, 0x2e9a4a, 0x2457c5];
    for (let k = 0; k < 24; k++) for (const sx of [-1, 1]) {
      const t = new T.Mesh(new T.BoxGeometry(0.04, 0.22, 0.12), new T.MeshBasicMaterial({ color: tc[k % 4] })); t.position.set(sx * (W / 2 + 0.03), y0 + H - 0.08, -L / 2 + 0.3 + k * 0.45); g.add(t);
    }
    // wheels
    const wheelGeo = new T.CylinderGeometry(0.52, 0.52, 0.35, 14); wheelGeo.rotateZ(Math.PI / 2);
    const tyre = new T.MeshLambertMaterial({ color: 0x1a1a1a });
    const hub = new T.MeshLambertMaterial({ color: 0xd8d8d8 });
    g.userData.wheels = []; g.userData.steer = [];
    for (const z of [3.6, -2.6, -3.7]) for (const x of [-1, 1]) {
      const pivot = new T.Group(); pivot.position.set(x * 1.15, 0.52, z); g.add(pivot);
      const wh = new T.Mesh(wheelGeo, tyre); pivot.add(wh);
      const hb = new T.Mesh(new T.BoxGeometry(0.37, 0.5, 0.12), hub); wh.add(hb);
      g.userData.wheels.push(wh); if (z > 0) g.userData.steer.push(pivot);
    }
    // blob shadow
    const sh = new T.Mesh(new T.PlaneGeometry(W + 0.8, L + 0.8), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.06; g.add(sh);
    // driver's cab: dashboard, wheel, decorations (seen in cab view)
    const cab = new T.Group(); g.add(cab); g.userData.cab = cab;
    const dash = new T.Mesh(new T.BoxGeometry(W - 0.2, 0.5, 0.7), new T.MeshLambertMaterial({ color: 0x5a2a1a })); dash.position.set(0, y0 + 0.85, L / 2 - 0.45); cab.add(dash);
    const cloth2 = new T.Mesh(new T.BoxGeometry(W - 0.25, 0.04, 0.68), new T.MeshLambertMaterial({ color: 0xd42a20 })); cloth2.position.set(0, y0 + 1.12, L / 2 - 0.45); cab.add(cloth2);
    const sw = new T.Mesh(new T.TorusGeometry(0.28, 0.035, 6, 20), new T.MeshLambertMaterial({ color: 0x222222 }));
    const swg = new T.Group(); swg.position.set(-0.6, y0 + 1.25, L / 2 - 1.0); swg.rotation.x = -0.9; swg.add(sw);
    const spoke = new T.Mesh(new T.BoxGeometry(0.56, 0.04, 0.03), new T.MeshLambertMaterial({ color: 0x222222 })); swg.add(spoke);
    cab.add(swg); g.userData.wheel = swg;
    const garland = new T.Group();
    for (let k = 0; k < 14; k++) { const f = new T.Mesh(new T.SphereGeometry(0.022, 5, 4), new T.MeshBasicMaterial({ color: k & 1 ? 0xff9a1f : 0xf2c230 })); const x = -1 + k * 0.155; f.position.set(x, -Math.cos((x / 1.1) * 1.4) * 0.12, 0); garland.add(f); }
    garland.position.set(0, y0 + 2.5, L / 2 - 0.08); cab.add(garland);
    const charm = new T.Mesh(new T.BoxGeometry(0.05, 0.08, 0.02), new T.MeshBasicMaterial({ color: 0xd42a20 })); charm.position.set(-0.1, y0 + 2.2, L / 2 - 0.25); cab.add(charm); g.userData.charm = charm;
    const shrine = new T.Mesh(new T.BoxGeometry(0.16, 0.12, 0.1), new T.MeshBasicMaterial({ color: 0xf2c230 })); shrine.position.set(0.4, y0 + 1.36, L / 2 - 0.3); 
    cab.visible = false;
    g.userData.L = L;
    return g;
  };

  // ---------- traffic ----------
  BY.makeVehicle = function (type) {
    const g = new T.Group();
    const cols = { truck: [0xe8553b, 0x2e86c1, 0xf2c230, 0x58b368], car: [0xf4f1ea, 0x9aa3ad, 0x2457c5, 0xc23b22, 0x222222], bus: [0x2e86c1, 0x58b368, 0xff9a3c], bike: [0xd42a20, 0x222222] }[type];
    const c = cols[(Math.random() * cols.length) | 0];
    const M = (col) => new T.MeshLambertMaterial({ color: col });
    const glass = M(0x1b2a3a);
    let L = 4.2;
    if (type === 'truck') {
      L = 8.5;
      const cabm = new T.Mesh(new T.BoxGeometry(2.4, 2.2, 2.2), M(c)); cabm.position.set(0, 1.9, 3); g.add(cabm);
      const ws = new T.Mesh(new T.PlaneGeometry(2.1, 0.9), glass); ws.position.set(0, 2.4, 4.11); g.add(ws);
      const crown = new T.Mesh(new T.BoxGeometry(2.4, 0.6, 0.3), M(0xf2c230)); crown.position.set(0, 3.2, 4.0); g.add(crown);
      const bed = new T.Mesh(new T.BoxGeometry(2.5, 2.0, 5.6), M(0xf2c230)); bed.position.set(0, 1.9, -1.2); g.add(bed);
      const art = new T.Mesh(new T.BoxGeometry(2.52, 0.4, 5.62), M(0x2e9a4a)); art.position.set(0, 2.5, -1.2); g.add(art);
      const art2 = new T.Mesh(new T.BoxGeometry(2.52, 0.2, 5.62), M(0xd42a20)); art2.position.set(0, 1.4, -1.2); g.add(art2);
    } else if (type === 'bus') {
      L = 10;
      const b = new T.Mesh(new T.BoxGeometry(2.5, 2.5, 10), M(c)); b.position.y = 2; g.add(b);
      const wb = new T.Mesh(new T.BoxGeometry(2.52, 0.8, 8.6), glass); wb.position.set(0, 2.5, -0.3); g.add(wb);
      const ws = new T.Mesh(new T.PlaneGeometry(2.2, 1.1), glass); ws.position.set(0, 2.5, 5.01); g.add(ws);
      const top = new T.Mesh(new T.BoxGeometry(2.52, 0.3, 10), M(0xf4f1ea)); top.position.y = 3.3; g.add(top);
    } else if (type === 'car') {
      const b = new T.Mesh(new T.BoxGeometry(1.8, 0.7, 4.2), M(c)); b.position.y = 0.75; g.add(b);
      const t = new T.Mesh(new T.BoxGeometry(1.6, 0.6, 2.2), glass); t.position.set(0, 1.4, -0.2); g.add(t);
    } else {
      L = 2;
      const b = new T.Mesh(new T.BoxGeometry(0.35, 0.6, 1.8), M(c)); b.position.y = 0.7; g.add(b);
      const r = new T.Mesh(new T.CylinderGeometry(0.22, 0.25, 0.8, 6), M(cloth[(Math.random() * cloth.length) | 0])); r.position.set(0, 1.4, -0.1); g.add(r);
      const h = new T.Mesh(new T.SphereGeometry(0.22, 8, 6), M(0xd42a20)); h.position.set(0, 1.95, -0.1); g.add(h);
    }
    const lm = new T.MeshBasicMaterial({ color: 0xfff6d0 });
    for (const x of type === 'bike' ? [0] : [-0.7, 0.7]) { const lp = new T.Mesh(new T.CircleGeometry(0.14, 8), lm); lp.position.set(x, 1, L / 2 + 0.02); g.add(lp); }
    if (type !== 'bike') {
      const wg = new T.CylinderGeometry(0.4, 0.4, 0.3, 10); wg.rotateZ(Math.PI / 2);
      for (const z of [L / 2 - 1, -L / 2 + 1]) for (const x of [-1, 1]) { const w = new T.Mesh(wg, M(0x1a1a1a)); w.position.set(x * (type === 'car' ? 0.85 : 1.15), 0.4, z); g.add(w); }
    }
    g.userData.L = L;
    return g;
  };

  // ---------- skyline peaks ----------
  BY.makePeaks = function () {
    const grp = new T.Group();
    const list = ['Annapurna I', 'Annapurna II', 'Machhapuchhre', 'Manaslu', 'Himalchuli', 'Ganesh Himal', 'Dhaulagiri', 'Langtang Lirung', 'Nilgiri'];
    const peaks = [];
    N.PEAKS.forEach((p) => {
      if (!list.includes(p[0])) return;
      const q = N.project(p[2], p[3]);
      const geo = new T.ConeGeometry(1, 1, 9, 4);
      geo.translate(0, 0.5, 0);
      const pos = geo.attributes.position, col = [];
      for (let k = 0; k < pos.count; k++) {
        const y = pos.getY(k), x = pos.getX(k), z = pos.getZ(k);
        const n = N.vnoise(x * 3 + k, z * 3);
        if (y > 0.05 && y < 0.99) { pos.setX(k, x * (0.8 + n * 0.5)); pos.setZ(k, z * (0.8 + n * 0.5)); }
        const s = y > 0.42 + n * 0.15;
        col.push(s ? 0.96 : 0.55, s ? 0.97 : 0.6, s ? 1 : 0.7);
      }
      geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
      const m = new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true, fog: false }));
      if (p[0] === 'Machhapuchhre') m.scale.set(1, 1, 1);
      grp.add(m);
      peaks.push({ m, x: q.x, z: q.z, h: p[4], name: p[0], ne: p[1] });
    });
    grp.userData.peaks = peaks;
    return grp;
  };
})();
