// Hawai Jahaj aircraft: a 27 m twin turboprop and a Twin Otter type, built in code in metres,
// nose toward -z, with lofted hulls, real wing sections and control surfaces that move.
(function () {
  const HJ = window.HJ, R = HJ.R, P = (HJ.P = {});
  const V3 = THREE.Vector3;
  function geo(pos, uv, idx) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }
  // hull through [z, y centre, half width, half height, squareness] stations, smoothed between them
  function hull(st, seg) {
    const pos = [], uv = [], idx = [], n = 72, z0 = st[0][0], z1 = st[st.length - 1][0], M = seg || 36;
    const at = (z) => { let i = 0; while (i < st.length - 2 && z > st[i + 1][0]) i++; const a = st[Math.max(0, i - 1)], b = st[i], c = st[i + 1], d = st[Math.min(st.length - 1, i + 2)], t = (z - b[0]) / (c[0] - b[0]);
      return [1, 2, 3, 4].map((k) => { const s = c[0] - b[0], m1 = (c[k] - a[k]) / Math.max(0.01, c[0] - a[0]) * s, m2 = (d[k] - b[k]) / Math.max(0.01, d[0] - b[0]) * s, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * m2; }); };
    for (let i = 0; i <= n; i++) { let f = i / n; f = f < 0.3 ? 0.3 * Math.pow(f / 0.3, 1.8) : f; const z = z0 + (z1 - z0) * f, [y, w, h, q] = at(z), e = 2 / (2 + q);
      for (let j = 0; j <= M; j++) { const a = j / M * Math.PI * 2, s = Math.sin(a), c = -Math.cos(a); pos.push(Math.sign(s) * Math.pow(Math.abs(s), e) * Math.max(0.004, w), y + Math.sign(c) * Math.pow(Math.abs(c), e) * Math.max(0.004, h), z); uv.push((z - z0) / (z1 - z0), j / M); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = geo(pos, uv, idx), N = g.attributes.normal; // weld the seam
    for (let i = 0; i <= n; i++) { const a = i * (M + 1), b = a + M, v = new V3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
    return g;
  }
  // wing panel between two stations {x, y, z (leading edge), c (chord)}; f0..f1 is the part of the chord
  function panel(a, b, th, f0, f1, vert) {
    const K = 14, sec = [], T = (x) => 5 * th * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1036 * x * x * x * x), up = [], lo = [];
    for (let i = 0; i <= K; i++) { const u = f0 + (f1 - f0) * (f0 > 0 ? i / K : Math.pow(i / K, 1.7)); up.push([u, T(u) * 1.15 + 0.02 * Math.sin(u * Math.PI)]); lo.push([u, -T(u) * 0.85 + 0.02 * Math.sin(u * Math.PI)]); }
    const loop = up.slice().reverse().concat(lo.slice(f0 > 0 ? 0 : 1)); void sec;
    const pos = [], uv = [], idx = [], n = loop.length, S = 8;
    for (let s = 0; s <= S; s++) { const t = s / S, c = a.c + (b.c - a.c) * t; for (const [u, h] of loop) { const X = a.x + (b.x - a.x) * t, Y = a.y + (b.y - a.y) * t, Z = a.z + (b.z - a.z) * t + u * c; if (vert) pos.push(h * c, Y, Z); else pos.push(X, Y + h * c, Z); uv.push(t, u); } }
    const flip = vert ? b.y < a.y : b.x > a.x; for (let s = 0; s < S; s++) for (let i = 0; i < n; i++) { const p = s * n + i, q = s * n + (i + 1) % n, r = p + n, w = q + n; if (flip) idx.push(p, q, r, q, w, r); else idx.push(p, r, q, q, r, w); }
    for (const s of [0, S]) { const c0 = pos.length / 3, o = s * n * 3; let cx = 0, cy = 0, cz = 0; for (let i = 0; i < n; i++) { cx += pos[o + i * 3]; cy += pos[o + i * 3 + 1]; cz += pos[o + i * 3 + 2]; } pos.push(cx / n, cy / n, cz / n); uv.push(0, 0); for (let i = 0; i < n; i++) { const p = s * n + i, q = s * n + (i + 1) % n; idx.push(c0, p, q, c0, q, p); } }
    return geo(pos, uv, idx);
  }
  const std = (o) => R.lit(new THREE.MeshStandardMaterial(o));
  const liv = {};
  function livery(otter, L) {
    if (liv[otter]) return liv[otter];
    const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const x = c.getContext('2d'), px = (m) => m / L * 2048, side = (f) => [f * 1024, (1 - f) * 1024];
    x.fillStyle = '#f3f5f7'; x.fillRect(0, 0, 2048, 1024);
    // v = 0 belly, 0.25 / 0.75 sides, 0.5 roof
    x.fillStyle = '#c9d0d8'; x.fillRect(0, 0, 2048, 120); x.fillRect(0, 904, 2048, 120);
    for (const m of [0, 1]) { x.save(); if (m) { x.translate(0, 1024); x.scale(1, -1); }
      const w = otter ? 300 : 262; // window line
      x.fillStyle = '#12408f'; x.beginPath(); x.moveTo(px(L * 0.03), w - 62); x.bezierCurveTo(px(L * 0.3), w - 72, px(L * 0.55), w - 60, px(L * 0.72), w + 30); x.lineTo(px(L * 0.86), 520); x.lineTo(px(L), 520); x.lineTo(px(L), 120); x.lineTo(px(L * 0.62), 112); x.bezierCurveTo(px(L * 0.4), 130, px(L * 0.2), w - 110, px(L * 0.03), w - 90); x.fill();
      x.fillStyle = '#d4183a'; x.beginPath(); x.moveTo(px(L * 0.05), w - 98); x.bezierCurveTo(px(L * 0.3), w - 122, px(L * 0.5), 122, px(L * 0.66), 104); x.lineTo(px(L * 0.52), 100); x.bezierCurveTo(px(L * 0.35), 118, px(L * 0.2), w - 132, px(L * 0.05), w - 108); x.fill();
      const a = otter ? 4.3 : 5.0, st = otter ? 1.02 : 0.80, n = otter ? 7 : 19;
      for (let i = 0; i < n; i++) { const X = px(a + i * st), ww = px(otter ? 0.52 : 0.30), hh = otter ? 58 : 44; x.fillStyle = '#b9c2cb'; x.beginPath(); x.roundRect(X - 3, w - hh / 2 - 3, ww + 6, hh + 6, 12); x.fill(); x.fillStyle = '#0c1118'; x.beginPath(); x.roundRect(X, w - hh / 2, ww, hh, 10); x.fill(); }
      x.strokeStyle = 'rgba(60,70,85,.55)'; x.lineWidth = 2; for (const d of otter ? [10.6] : [3.4, 20.6]) x.strokeRect(px(d), w - 95, px(otter ? 1.2 : 0.8), 170);
      x.strokeStyle = 'rgba(90,100,115,.22)'; x.lineWidth = 1.2; for (let q = 1.6; q < L; q += 1.45) { x.beginPath(); x.moveTo(px(q), 0); x.lineTo(px(q), 512); x.stroke(); } for (const q of [150, 215, 345, 430]) { x.beginPath(); x.moveTo(0, q); x.lineTo(2048, q); x.stroke(); }
      x.restore(); }
    // names, the right way up on both sides
    const word = (v, flipX) => { x.save(); x.translate(px(L * (otter ? 0.40 : 0.37)), v); if (flipX) x.scale(1, 1); x.fillStyle = '#12408f'; x.font = '800 ' + (otter ? 62 : 74) + 'px Mukta, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.scale(flipX ? -1 : 1, flipX ? -1 : 1); x.scale(1, -1); x.fillText('HIMAL AIR', -120, 0); x.font = '800 ' + (otter ? 52 : 60) + 'px Mukta, sans-serif'; x.fillStyle = '#d4183a'; x.fillText('हिमाल', 190, 0); x.restore(); };
    word(otter ? 385 : 352, false); word(1024 - (otter ? 385 : 352), true); void side;
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.flipY = false; t.anisotropy = 8; return (liv[otter] = t);
  }
  let discTex = null;
  function disc() { if (discTex) return discTex; const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), im = x.createImageData(256, 256); for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const u = i / 127.5 - 1, v = j / 127.5 - 1, r = Math.hypot(u, v), a = Math.atan2(v, u); let q = r > 1 || r < 0.08 ? 0 : 0.10 + 0.13 * Math.pow(Math.abs(Math.cos(a * 1.5)), 8); let g = 30; if (r > 0.92 && r < 0.98) { g = 150; q *= 1.1; } im.data.set([g, g, g * 0.95, q * 255], (j * 256 + i) * 4); } x.putImageData(im, 0, 0); discTex = new THREE.CanvasTexture(c); return discTex; }

  P.build = function (type) {
    const otter = type === 'otter', g = new THREE.Group();
    const L = otter ? 15.8 : 27.2, rad = otter ? 0.86 : 1.42, half = otter ? 9.9 : 13.5, zN = -L * 0.44;
    const skin = std({ map: livery(otter, L), roughness: 0.32, metalness: 0.08 }), white = std({ color: 0xeef1f4, roughness: 0.36, metalness: 0.08 }), blue = std({ color: 0x0d3585, roughness: 0.3, metalness: 0.1 }), red = std({ color: 0xc31432, roughness: 0.3, metalness: 0.1 });
    const metal = std({ color: 0xaab2ba, roughness: 0.3, metalness: 0.9 }), dark = std({ color: 0x14181e, roughness: 0.5, metalness: 0.3 }), rubber = std({ color: 0x15161a, roughness: 0.92 }), glass = std({ color: 0x05080c, roughness: 0.05, metalness: 0.55 });
    const add = (ge, m, to) => { const o = new THREE.Mesh(ge, m); o.castShadow = o.receiveShadow = true; (to || g).add(o); return o; };
    const st = otter
      ? [[zN, -0.18, 0.02, 0.02, 0], [zN + 0.35, -0.16, 0.40, 0.36, 0.3], [zN + 1.3, -0.08, 0.68, 0.60, 0.8], [zN + 2.5, 0.08, 0.80, 0.86, 1.3], [zN + 4, 0.12, 0.86, 0.94, 1.6], [zN + 9.6, 0.12, 0.86, 0.94, 1.6], [zN + 12.4, 0.36, 0.56, 0.62, 1], [zN + L, 0.70, 0.10, 0.20, 0.4]]
      : [[zN, -0.42, 0.03, 0.03, 0], [zN + 0.35, -0.38, 0.52, 0.46, 0], [zN + 1.3, -0.22, 0.98, 0.94, 0], [zN + 2.7, -0.03, 1.31, 1.33, 0], [zN + 4.4, 0, rad, rad, 0], [zN + 17.6, 0, rad, rad, 0], [zN + 22, 0.34, 0.98, 1.05, 0], [zN + 25.4, 0.74, 0.42, 0.52, 0], [zN + L, 0.95, 0.05, 0.10, 0]];
    add(hull(st, 44), skin);
    // cockpit glazing: slices of the same hull, pushed out a little
    const gl = hull(st.map((s) => [s[0], s[1], s[2] + 0.014, s[3] + 0.014, s[4]]), 72), ix = gl.index.array, keep = [], pa = gl.attributes.position;
    for (let i = 0; i < ix.length; i += 3) { const x = (pa.getX(ix[i]) + pa.getX(ix[i + 1]) + pa.getX(ix[i + 2])) / 3, y = (pa.getY(ix[i]) + pa.getY(ix[i + 1]) + pa.getY(ix[i + 2])) / 3, z = (pa.getZ(ix[i]) + pa.getZ(ix[i + 1]) + pa.getZ(ix[i + 2])) / 3 - zN, a = Math.abs(x);
      const ok = otter ? (z > 1.45 && z < 2.95 && y > 0.18 + (z - 1.45) * 0.10 && y < 0.72 + (z - 1.4) * 0.1 && a > 0.035 && Math.abs(z - 2.25) > 0.045) : (z > 1.35 && z < 3.3 && y > 0.12 + (z - 1.35) * 0.09 && y < 0.62 + (z - 1.35) * 0.13 && a > 0.05 && Math.abs(z - 2.05) > 0.05 && Math.abs(z - 2.72) > 0.045);
      if (ok) keep.push(ix[i], ix[i + 1], ix[i + 2]); }
    gl.setIndex(keep); add(gl, glass);
    // ---- wing ----
    const wy = otter ? 1.06 : 1.42, wz = otter ? -1.75 : -1.95, cr = otter ? 1.98 : 2.62, ct = otter ? 1.98 : 1.55, mid = otter ? half : 5.2, th = otter ? 0.15 : 0.16, H = 0.74, ail = [], flp = [];
    for (const s of [-1, 1]) {
      const A = { x: 0, y: wy, z: wz, c: cr }, B = { x: s * mid, y: wy + (otter ? 0.35 : 0.05), z: wz, c: cr }, E = { x: s * half, y: wy + (otter ? 0.36 : 0.35), z: wz + (otter ? 0 : 0.42), c: ct };
      const lerp = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t, c: p.c + (q.c - p.c) * t });
      const spans = otter ? [[A, B]] : [[A, B], [B, E]]; for (const [p, q] of spans) add(panel(p, q, th, 0, H, false), white);
      const move = (p, q, arr, m) => { const hz = p.z + p.c * H, piv = new THREE.Group(); piv.position.set(0, p.y, hz); const ax = new V3(q.x - p.x, q.y - p.y, q.z + q.c * H - hz).normalize(); const o = add(panel({ x: p.x, y: 0, z: p.z - hz, c: p.c }, { x: q.x, y: q.y - p.y, z: q.z - hz, c: q.c }, th, H + 0.008, 1, false), m || white, piv); piv.userData = { ax, s, base: new V3(p.x, 0, 0) }; void o; g.add(piv); arr.push(piv); };
      if (otter) { move(lerp(A, B, 0.10), lerp(A, B, 0.60), flp); move(lerp(A, B, 0.61), lerp(A, B, 0.985), ail); } else { move(lerp(A, B, 0.30), B, flp); move(B, lerp(B, E, 0.42), flp); move(lerp(B, E, 0.43), lerp(B, E, 0.98), ail); }
      const tip = add(new THREE.SphereGeometry(1, 14, 10), white); tip.scale.set(0.16, (otter ? 0.13 : 0.12) * ct * 0.5, ct * 0.42); tip.position.set(s * (otter ? half - 0.02 : half), E.y + 0.02, E.z + ct * 0.42);
      if (otter) { const a = new V3(s * 0.84, -0.62, wz + 0.9), b = new V3(s * 4.1, wy + 0.13, wz + 0.9), o = add(new THREE.CylinderGeometry(0.055, 0.055, a.distanceTo(b), 10), white); o.scale.z = 2.6; o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize()); }
    }
    if (!otter) { const f = add(new THREE.SphereGeometry(1, 28, 16), white); f.scale.set(1.12, 0.42, 2.5); f.position.set(0, 1.25, wz + 1.3); }
    // ---- tail ----
    const zt = zN + L, rud = new THREE.Group(), elv = new THREE.Group();
    const f0 = otter ? { x: 0, y: 0.78, z: zt - 2.75, c: 2.35 } : { x: 0, y: 1.0, z: zt - 5.1, c: 4.4 }, f1 = otter ? { x: 0, y: 4.05, z: zt - 1.55, c: 1.45 } : { x: 0, y: 5.45, z: zt - 1.95, c: 2.05 };
    add(panel(f0, f1, 0.11, 0, 0.70, true), blue); const hz = f0.z + f0.c * 0.7; rud.position.set(0, f0.y, hz); add(panel({ y: 0, x: 0, z: f0.z - hz, c: f0.c }, { x: 0, y: f1.y - f0.y, z: f1.z - hz, c: f1.c }, 0.11, 0.71, 1, true), red, rud); rud.userData.ax = new V3(0, f1.y - f0.y, f1.z + f1.c * 0.7 - hz).normalize(); g.add(rud);
    if (!otter) add(panel({ x: 0, y: 1.1, z: zt - 8.6, c: 4.2 }, { x: 0, y: 2.15, z: zt - 4.55, c: 0.8 }, 0.05, 0, 1, true), blue);
    const hy = otter ? 1.45 : 5.42, tz = otter ? zt - 2.05 : zt - 2.35, tc = otter ? 1.65 : 1.75, tt = otter ? 1.4 : 1.05, tw = otter ? 3.2 : 3.75, te = otter ? 0 : 0.35; elv.position.set(0, hy, tz + tc * 0.68); g.add(elv);
    for (const s of [-1, 1]) { const a = { x: 0, y: hy, z: tz, c: tc }, b = { x: s * tw, y: hy, z: tz + te, c: tt }; add(panel(a, b, 0.10, 0, 0.67, false), white); const o = -tz - tc * 0.68; add(panel({ x: s * 0.14, y: 0, z: tz + o, c: tc }, { x: s * tw, y: 0, z: tz + te + o, c: tt }, 0.10, 0.69, 1, false), white, elv); }
    if (!otter) { const b = add(new THREE.SphereGeometry(1, 18, 12), white); b.scale.set(0.24, 0.22, 1.5); b.position.set(0, hy, tz + 0.7); }
    // ---- engines and propellers ----
    const props = [], ex = otter ? 2.85 : 4.05, pr = otter ? 1.3 : 1.96, ey = wy - (otter ? 0.02 : 0.16), ez = wz - (otter ? 1.15 : 2.35);
    for (const s of [-1, 1]) {
      const e = new THREE.Group(); e.position.set(s * ex, ey, ez); g.add(e);
      add(hull(otter ? [[0, 0, 0.20, 0.20, 0], [0.3, -0.04, 0.32, 0.34, 0.3], [1.1, -0.08, 0.38, 0.42, 0.8], [2.2, -0.05, 0.36, 0.36, 0.8], [3.6, 0.08, 0.05, 0.05, 0.4]] : [[0, 0, 0.27, 0.27, 0], [0.3, -0.05, 0.46, 0.50, 0.2], [1.5, -0.14, 0.58, 0.72, 0.6], [3.2, -0.10, 0.60, 0.70, 0.7], [5.0, 0.0, 0.46, 0.44, 0.5], [6.6, 0.10, 0.05, 0.05, 0]], 24), white, e);
      const intake = add(new THREE.TorusGeometry(otter ? 0.15 : 0.22, 0.045, 8, 20), metal, e); intake.scale.y = 0.6; intake.position.set(0, otter ? -0.33 : -0.50, 0.34); const hole = add(new THREE.CircleGeometry(otter ? 0.15 : 0.22, 16), dark, e); hole.scale.y = 0.6; hole.rotation.y = Math.PI; hole.position.set(0, otter ? -0.33 : -0.50, 0.33);
      const ex2 = add(new THREE.CylinderGeometry(0.13, 0.15, 0.55, 14, 1, true), dark, e); ex2.material.side = THREE.DoubleSide; ex2.rotation.set(Math.PI / 2, 0, s * -0.5); ex2.position.set(s * (otter ? 0.36 : 0.56), -0.1, otter ? 0.8 : 2.4);
      const p = new THREE.Group(); p.position.set(0, 0, -0.10); e.add(p); const sp = add(hull([[-0.62, 0, 0.01, 0.01, 0], [-0.4, 0, 0.16, 0.16, 0], [0.08, 0, otter ? 0.21 : 0.28, otter ? 0.21 : 0.28, 0]], 20), otter ? white : red, p); void sp;
      const blades = new THREE.Group(); p.add(blades); const nb = otter ? 3 : 6;
      for (let i = 0; i < nb; i++) { const pos = [], uv = [], id = []; for (let k = 0; k <= 10; k++) { const t = k / 10, r = 0.16 + t * (pr - 0.16), c = (otter ? 0.13 : 0.15) * (0.5 + Math.sin(Math.min(1, t * 1.25) * 1.9) * 0.75) * (t > 0.92 ? 0.7 : 1), tw2 = 1.05 - t * 0.75, bx = (!otter ? t * t * 0.10 : 0); for (const q of [-1, 1]) { pos.push(q * c * Math.cos(tw2) + bx, r, q * c * Math.sin(tw2)); uv.push(q, t); } if (k) { const a = k * 2 - 2; id.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } const bm = add(geo(pos, uv, id), dark, blades); bm.material.side = THREE.DoubleSide; bm.rotation.z = i / nb * Math.PI * 2; }
      const d = new THREE.Mesh(new THREE.CircleGeometry(pr, 40), new THREE.MeshBasicMaterial({ map: disc(), transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0 })); d.material.color.setScalar(1.4); p.add(d); d.position.z = -0.12; props.push({ p, blades, d, s });
    }
    // ---- landing gear ----
    const gear = [], gh = otter ? 1.42 : 1.02, bot = otter ? -0.80 : -1.42, wr = otter ? 0.44 : 0.42;
    const wheel = (to, x, y, z, r, w) => { const t = add(new THREE.TorusGeometry(r * 0.72, r * 0.30, 12, 24), rubber, to); t.rotation.y = Math.PI / 2; t.scale.z = w / (r * 0.6); t.position.set(x, y, z); const h = add(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w * 0.8, 16), metal, to); h.rotation.z = Math.PI / 2; h.position.set(x, y, z); return t; };
    const leg = (to, a, b, r, m) => { const o = add(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 10), m || metal, to); o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize()); return o; };
    const low = -(gh + (otter ? 0.82 : 1.42)); // wheel bottoms
    if (otter) { for (const s of [-1, 1]) { const o = leg(g, new V3(s * 0.7, -0.62, 0.35), new V3(s * 1.75, low + wr, 0.35), 0.11, white); o.scale.z = 1.8; wheel(g, s * 1.88, low + wr, 0.35, wr, 0.27); } leg(g, new V3(0, -0.5, zN + 1.55), new V3(0, low + 0.36, zN + 1.5), 0.07); wheel(g, 0, low + 0.36, zN + 1.5, 0.36, 0.22); }
    else {
      for (const s of [-1, 1]) { const f = add(new THREE.SphereGeometry(1, 20, 14), white); f.scale.set(0.62, 0.52, 2.0); f.position.set(s * 1.15, -1.0, 0.35);
        const q = new THREE.Group(); q.position.set(s * 1.25, -1.05, 0.35); g.add(q); leg(q, new V3(0, 0, 0), new V3(s * 0.72, low + wr + 1.05, 0), 0.10); leg(q, new V3(0, 0, 0.7), new V3(s * 0.72, low + wr + 1.05, 0), 0.05); wheel(q, s * 0.58, low + wr + 1.05, 0, wr, 0.24); wheel(q, s * 0.92, low + wr + 1.05, 0, wr, 0.24); gear.push({ q, ax: 'z', a: -s * 1.75 }); }
      const q = new THREE.Group(); q.position.set(0, -1.05, zN + 2.6); g.add(q); leg(q, new V3(0, 0, 0), new V3(0, low + 0.3 + 1.05, -0.12), 0.08); wheel(q, -0.17, low + 0.3 + 1.05, -0.12, 0.3, 0.16); wheel(q, 0.17, low + 0.3 + 1.05, -0.12, 0.3, 0.16); gear.push({ q, ax: 'x', a: 1.75 });
    } void bot;
    // ---- lights: small bright cores that the bloom pass turns into glow ----
    const lamp = (c, k, r, x, y, z) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); o.position.set(x, y, z); g.add(o); return o; };
    const ty = wy + (otter ? 0.36 : 0.35), tzl = wz + 0.5; lamp(0xff1020, 9, 0.07, -half - 0.05, ty, tzl); lamp(0x10ff50, 7, 0.07, half + 0.05, ty, tzl);
    const strobes = [lamp(0xffffff, 60, 0.10, -half - 0.03, ty, tzl + 0.6), lamp(0xffffff, 60, 0.10, half + 0.03, ty, tzl + 0.6)], beacon = lamp(0xff2010, 30, 0.10, 0, otter ? 1.16 : 5.72, otter ? 1 : tz + 0.7), beacon2 = lamp(0xff2010, 30, 0.10, 0, otter ? -0.88 : -1.46, 1.2);
    const land = [-1, 1].map((s) => lamp(0xfff0d0, 26, 0.11, s * (otter ? half * 0.93 : 1.35), otter ? wy + 0.28 : -0.95, otter ? wz + 0.02 : -1.6));
    const outer = new THREE.Group(); outer.add(g); outer.rotation.order = 'YXZ';
    outer.userData = { props, gear, strobes, beacon, beacon2, land, ail, flp, rud, elv, gearDrop: -low, belly: rad, fixedGear: otter, len: L, eye: otter ? new V3(-0.36, 0.52, zN + 2.75) : new V3(-0.42, 0.62, zN + 2.75), spin: 0, vis: 1 };
    return outer;
  };
  const Qn = new THREE.Quaternion();
  // everything that moves: S is the flight state, t seconds
  P.animate = function (o, S, dt, t) {
    const u = o.userData, k = Math.min(1, dt * 7), eng = S.eng == null ? 1 : S.eng; u.spin += dt * (4 + 26 * (0.35 + S.thr * 0.65)) * eng;
    const fast = Math.min(1, Math.max(0, (S.spd > 1 || S.thr > 0.05 ? 1 : 0.75))) * eng;
    for (const p of u.props) { p.p.rotation.z = u.spin * p.s; p.blades.visible = fast < 0.9; p.d.material.opacity = fast; }
    u.gT = u.gT == null ? S.gearT : S.gearT; for (const q of u.gear) { q.q.rotation[q.ax] = q.a * (1 - S.gearT); q.q.visible = S.gearT > 0.04; q.q.scale.setScalar(0.55 + 0.45 * Math.min(1, S.gearT * 1.6)); }
    u.a = (u.a || 0) + ((S.inR || 0) - (u.a || 0)) * k; u.e = (u.e || 0) + ((S.inP || 0) - (u.e || 0)) * k; u.r = (u.r || 0) + ((S.inY || 0) - (u.r || 0)) * k; u.f = (u.f || 0) + ((S.flaps || 0) * 0.28 - (u.f || 0)) * Math.min(1, dt * 1.6);
    const turn = (p, a) => { const b = p.userData.base, ax = p.userData.ax; Qn.setFromAxisAngle(ax, a); p.quaternion.copy(Qn); p.children[0].position.set(0, 0, 0); void b; };
    for (const p of u.flp) turn(p, u.f * p.userData.s); for (const p of u.ail) turn(p, -u.a * 0.32 * 1); turn2(u.rud, -u.r * 0.35); u.elv.rotation.x = -u.e * 0.32;
    const c = t % 1.3, on = c < 0.05 || (c > 0.14 && c < 0.19); u.strobes.forEach((l) => { l.visible = on; }); u.beacon.visible = (t % 1.1) < 0.12; u.beacon2.visible = ((t + 0.5) % 1.1) < 0.12; const la = S.gearT > 0.9 && (u.fixedGear ? S.y0agl < 700 : true); u.land.forEach((l) => { l.visible = la; });
  };
  function turn2(p, a) { Qn.setFromAxisAngle(p.userData.ax, a); p.quaternion.copy(Qn); }

  // ---------- flight deck, seen only from the pilot's seat ----------
  P.cockpit = function (type) {
    const g = new THREE.Group(), otter = type === 'otter', dk = std({ color: 0x15171a, roughness: 0.9 }), md = std({ color: 0x202328, roughness: 0.85 }), bk = std({ color: 0x08090a, roughness: 0.96 });
    const box = (w, h, d, m, x, y, z, rx, ry, rz, to) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(rx || 0, ry || 0, rz || 0); (to || g).add(o); return o; };
    // origin is the pilot's eye; the panel sits below the view
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 320; const tx = new THREE.CanvasTexture(cv); tx.encoding = THREE.sRGBEncoding;
    const cx = 0.40; box(1.75, 0.03, 0.22, bk, cx, -0.355, -0.82, 0.12); box(1.75, 0.03, 0.03, bk, cx, -0.368, -0.71);
    const pn = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 0.515), new THREE.MeshBasicMaterial({ map: tx })); pn.material.color.setScalar(0.62); pn.position.set(cx, -0.60, -0.78); pn.rotation.x = -0.28; g.add(pn); box(1.8, 0.62, 0.05, dk, cx, -0.62, -0.83, -0.28);
    box(0.36, 0.10, 0.60, md, cx, -0.78, -0.35, 0.25); // pedestal
    const lev = []; for (const s of [-1, 1]) { const p = new THREE.Group(); p.position.set(cx + s * 0.04, -0.72, -0.40); g.add(p); box(0.014, 0.14, 0.02, md, 0, 0.07, 0, 0, 0, 0, p); box(0.05, 0.035, 0.035, bk, 0, 0.15, 0, 0, 0, 0, p); lev.push(p); }
    // window posts, roof and coaming
    for (const [x, y, z, h, rz, rx] of [[cx - 0.01, 0.12, -0.98, 1.0, 0, -0.42], [cx - 0.86, 0.06, -0.62, 1.1, 0.10, -0.36], [cx + 0.86, 0.06, -0.62, 1.1, -0.10, -0.36]]) box(0.036, h, 0.05, dk, x, y, z, rx, 0, rz);
    box(1.9, 0.10, 0.7, dk, cx, 0.52, -0.42, 0.28); box(1.9, 0.10, 0.9, md, cx, 0.62, 0.2); for (const s of [-1, 1]) { box(0.06, 0.09, 1.2, dk, cx + s * 0.92, -0.32, -0.15); box(0.06, 0.8, 1.2, dk, cx + s * 0.95, -0.75, -0.15); }
    const yk = new THREE.Group(); yk.position.set(0, -0.52, -0.42); g.add(yk); box(0.035, 0.05, 0.36, bk, 0, 0, -0.16, 0, 0, 0, yk); const wh = new THREE.Group(); yk.add(wh); box(0.24, 0.035, 0.03, bk, 0, 0, 0, 0, 0, 0, wh); for (const s of [-1, 1]) box(0.032, 0.13, 0.034, bk, s * 0.125, 0.045, 0, 0, 0, s * -0.22, wh);
    void otter; const c = cv.getContext('2d'); let tt = 1;
    g.userData = { update(S, I, dt) {
      wh.rotation.z = -(S.inR || 0) * 0.9; yk.position.z = -0.42 + (S.inP || 0) * 0.06; lev.forEach((l) => { l.rotation.x = 0.5 - S.thr * 1.0; });
      if ((tt += dt) < 0.05) return; tt = 0; const D = Math.PI / 180;
      c.fillStyle = '#1a1c20'; c.fillRect(0, 0, 1024, 320); for (let i = 0; i < 6; i++) { c.fillStyle = '#0b0c0e'; c.beginPath(); c.arc(395 + (i % 3) * 78, 88 + (i / 3 | 0) * 110, 33, 0, 7); c.fill(); c.strokeStyle = '#cfd6dc'; c.lineWidth = 2; c.beginPath(); c.arc(395 + (i % 3) * 78, 88 + (i / 3 | 0) * 110, 27, 2.4, 6.9); c.stroke(); const v = [S.thr, S.thr * 0.9 + 0.05, 0.6, S.thr, S.spd / S.P.vmax, 0.5][i], a = 2.4 + 4.5 * v; c.strokeStyle = '#ffb547'; c.lineWidth = 3; c.beginPath(); c.moveTo(395 + (i % 3) * 78, 88 + (i / 3 | 0) * 110); c.lineTo(395 + (i % 3) * 78 + Math.cos(a) * 24, 88 + (i / 3 | 0) * 110 + Math.sin(a) * 24); c.stroke(); }
      for (const ox of [30, 650]) { // attitude display
        c.save(); c.beginPath(); c.rect(ox, 24, 160, 270); c.clip(); c.translate(ox + 80, 125); c.rotate(-S.ph); c.fillStyle = '#1668b8'; c.fillRect(-220, -400 + S.th * 260, 440, 400); c.fillStyle = '#6b4526'; c.fillRect(-220, S.th * 260, 440, 400); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-220, S.th * 260); c.lineTo(220, S.th * 260); c.stroke(); for (let p = -20; p <= 20; p += 10) if (p) { const y = S.th * 260 - p * D * 260; c.beginPath(); c.moveTo(-22, y); c.lineTo(22, y); c.stroke(); } c.restore();
        c.strokeStyle = '#ffd34a'; c.lineWidth = 5; c.beginPath(); c.moveTo(ox + 34, 125); c.lineTo(ox + 64, 125); c.moveTo(ox + 96, 125); c.lineTo(ox + 126, 125); c.stroke(); c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(ox, 24, 38, 200); c.fillRect(ox + 118, 24, 42, 200); c.fillStyle = '#7dff9a'; c.font = '800 19px Mukta, sans-serif'; c.textAlign = 'center'; c.fillText(Math.round(S.spd), ox + 19, 131); c.fillText(Math.round(I.alt / 10) * 10, ox + 139, 131); c.fillStyle = '#06090d'; c.fillRect(ox, 226, 160, 68); c.fillStyle = '#fff'; c.fillText(String(Math.round(I.hdg) % 360).padStart(3, '0') + '°', ox + 80, 268);
        // navigation display
        c.save(); c.beginPath(); c.rect(ox + 172, 24, 160, 270); c.clip(); if (ox > 500 || ox < 100) { c.fillStyle = '#05080b'; c.fillRect(ox + 172, 24, 160, 270); c.translate(ox + 252, 210); c.strokeStyle = '#d7dee4'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 120, -2.6, -0.54); c.stroke(); for (let q = 0; q < 360; q += 30) { const a = (q - I.hdg) * D - Math.PI / 2; c.beginPath(); c.moveTo(Math.cos(a) * 120, Math.sin(a) * 120); c.lineTo(Math.cos(a) * 108, Math.sin(a) * 108); c.stroke(); } const b = (I.brg - I.hdg) * D - Math.PI / 2; c.strokeStyle = '#ff4fd8'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(b) * 118, Math.sin(b) * 118); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -12); c.lineTo(8, 10); c.lineTo(-8, 10); c.fill(); c.fillStyle = '#7fe3ff'; c.fillText(I.dist.toFixed(I.dist < 10 ? 1 : 0) + ' KM', 0, 60); } c.restore(); }
      tx.needsUpdate = true;
    } };
    return g;
  };
})();
