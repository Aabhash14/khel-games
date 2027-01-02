// Ring Road Race vehicles: Safa Tempo, Sajha bus, cycle rickshaw and dirt bike, modelled after the real ones in Kathmandu.
// Forward is +z and the vehicle's right-hand (driver's) side is -x. "paint" is the colour the player picks.
(function () {
  const RR = window.RR, T = window.THREE, K = RR.K; if (!T) return;
  const { shell, ringXZ, mat4, rod, canvas } = K, V = (x, y, z) => new T.Vector3(x, y, z), PI = Math.PI, HP = PI / 2;
  const sg = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e), NE = (n) => String(n).replace(/\d/g, (d) => '०१२३४५६७८९'[d]);
  let S = null;
  const shared = () => S || (S = {
    glass: new T.MeshStandardMaterial({ color: 0x141c22, roughness: 0.06, metalness: 0.4, envMapIntensity: 1.5 }),
    body: K.surface(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, envMapIntensity: 0.9 }), 'paint', 1.1, 0.8, 0, false, 0.6),
    trim: K.surface(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, envMapIntensity: 0.8 }), 'paint', 0.5, 0.7, 0, false, 0.5),
    tyre: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.5, map: K.tread(), bumpMap: K.tread(), bumpScale: 0.01 }),
    cloth: K.surface(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: T.DoubleSide, envMapIntensity: 0.6 }), 'cloth', 0.28, 0.8, 0.003),
    chrome: K.surface(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.9, envMapIntensity: 1.3 }), 'metal', 0.4, 0.6, 0, false, 0.5),
    head: new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 1.1, roughness: 0.2 }),
    amber: new T.MeshStandardMaterial({ color: 0xff8a1a, emissive: 0xff7a10, emissiveIntensity: 0.4, roughness: 0.3 })
  });
  const TX = {}, tex = (key, w, h, draw) => TX[key] || (TX[key] = canvas(w, h, draw, true, false));
  const text = (g, s, x, y, px, col, font = 'Mukta', w) => { g.font = (font === 'Mukta' ? '800 ' : '') + px + 'px ' + font; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y, w); };
  const plate = (g, x, y, w, h, a, b) => { g.fillStyle = '#16171b'; g.fillRect(x, y, w, h); g.strokeStyle = '#e9e7df'; g.lineWidth = 2; g.strokeRect(x + 4, y + 4, w - 8, h - 8); text(g, a, x + w / 2, y + h * 0.33, h * 0.36, '#f2f0e8', 'Mukta', w - 14); text(g, b, x + w / 2, y + h * 0.7, h * 0.44, '#f2f0e8', 'Mukta', w - 14); };
  const rust = (g, n, x0, y0, w, h, seed) => { const r = K.rng(seed); for (let i = 0; i < n; i++) { const x = x0 + r() * w, y = y0 + r() * h, l = 4 + r() * 26; g.fillStyle = `rgba(${120 + r() * 30 | 0},${62 + r() * 25 | 0},30,${0.12 + r() * 0.3})`; g.fillRect(x, y, 1 + r() * 4, l); g.fillRect(x - r() * 6, y, 4 + r() * 12, 1 + r() * 3); } };

  // curved patch lying on a ringXZ body between two heights; fn(y) = [y, halfWidth, z0, z1]; texture runs left to right as seen from the front
  function patch(fn, y0, y1, e, half, grow, n = 44) {
    const P = [], U = [], I = [], at = (l, t) => { const c = sg(Math.cos(t), e), s = sg(Math.sin(t), e); return [c * (l[1] + grow), l[0], (l[2] + l[3]) / 2 + s * ((l[3] - l[2]) / 2 + grow)]; }, rows = 8;
    const xs = Math.abs(at(fn(y0), HP + half)[0]);
    for (let j = 0; j <= rows; j++) { const f = j / rows, l = fn(y0 + (y1 - y0) * f); for (let i = 0; i <= n; i++) { const q = i / n * 2 - 1, p = at(l, HP - sg(q, 1.7) * half); P.push(...p); U.push(0.5 + p[0] / (2 * xs), f); } }
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i; I.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  const overlay = (t, rough = 0.5) => new T.MeshStandardMaterial({ map: t, transparent: true, roughness: rough, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, envMapIntensity: 0.8 });

  const well = new T.CylinderGeometry(1, 1, 1, 20, 1, false, 0, PI); // upper half only, so the wheel shows below it

  // places a unit cylinder so that it runs from a to d
  const seg = (a, d, r) => { const v = new T.Vector3().subVectors(d, a), l = v.length(); return new T.Matrix4().compose(a.clone().add(d).multiplyScalar(0.5), new T.Quaternion().setFromUnitVectors(V(0, 1, 0), v.normalize()), V(r, l, r)); };

  // wheel builders
  function roadWheel(r, wd, hub) {
    const s = shared(), b = new K.Batch(), g = new T.Group(), tyre = new T.TorusGeometry(r * 0.78, r * 0.22, 10, 28); tyre.scale(1, 1, wd / (r * 0.44)); tyre.rotateY(HP);
    b.add(s.tyre, tyre, mat4(0, 0, 0), 0x55555a, (u, v) => [u * 20, v]); b.add(s.trim, K.cyl, mat4(0, 0, 0, 0, r * 0.64, wd * 0.5, r * 0.64, 0, HP), hub);
    for (const k of [-1, 1]) { b.add(s.trim, K.cyl, mat4(k * wd * 0.34, 0, 0, 0, r * 0.52, 0.05, r * 0.52, 0, HP), hub); b.add(s.trim, K.cyl, mat4(k * wd * 0.42, 0, 0, 0, r * 0.2, 0.07, r * 0.2, 0, HP), 0x4b4540); for (let a = 0; a < 8; a++) b.add(s.trim, K.cyl6, mat4(k * wd * 0.42, Math.cos(a * 0.785) * r * 0.38, Math.sin(a * 0.785) * r * 0.38, 0, r * 0.06, 0.04, r * 0.06, 0, HP), 0x1d1b1a); }
    b.build(g, true, false); return g;
  }
  function spokeWheel(r) {
    const s = shared(), b = new K.Batch(), g = new T.Group(), ring = (q, t) => { const a = new T.TorusGeometry(q, t, 7, 36); a.rotateY(HP); return a; };
    b.add(s.tyre, ring(r - 0.022, 0.024), mat4(0, 0, 0), 0x55555a, (u, v) => [u * 50, v]); b.add(s.chrome, ring(r - 0.052, 0.014), mat4(0, 0, 0), 0xb9bcc0); b.add(s.chrome, K.cyl, mat4(0, 0, 0, 0, 0.035, 0.13, 0.035, 0, HP), 0x8c8f94);
    for (let a = 0; a < 24; a++) { const t = a / 24 * 2 * PI, k = a % 2 ? 1 : -1; b.add(s.chrome, K.box, rod(V(k * 0.05, Math.cos(t + 0.3 * k) * 0.03, Math.sin(t + 0.3 * k) * 0.03), V(0, Math.cos(t) * (r - 0.05), Math.sin(t) * (r - 0.05)), 0.007), 0xc9ccd0); }
    b.build(g, true, false); return g;
  }

  // ---------- Safa Tempo ----------
  function tempo(c) {
    const { b, s, paint, tail, add, decal, idx } = c, box = K.box, W = 0xefece2, E = 0.3, pl = ['४३८', '७०२', '११९', '५६४', '८२१', '२४५'][idx % 6], plEn = ['438', '702', '119', '564', '821', '245'][idx % 6];
    // cab: nose tucks in low, windscreen leans back
    const A = [0.52, 0.5, 0.0, 1.5], B = [0.66, 0.66, 0.0, 1.66], C1 = [0.96, 0.72, 0.0, 1.72], D = [1.2, 0.735, 0.0, 1.69], F = [1.84, 0.68, 0.0, 1.34], G = [1.93, 0.64, 0.0, 1.26], H = [1.98, 0.5, 0.05, 1.05], rg = (l) => ringXZ(l[0], l[1], l[2], l[3], E, 48);
    b.add(s.body, shell([A, B, C1, D, F, G, H].map(rg)), mat4(0, 0, 0), W);
    // taller passenger box, square at the back
    const q = (y, w, z0, z1) => ringXZ(y, w, z0, z1, 0.16, 48); b.add(s.body, shell([q(0.5, 0.72, -1.78, 0.28), q(0.62, 0.77, -1.84, 0.3), q(1.9, 0.77, -1.84, 0.3), q(2.1, 0.73, -1.8, 0.24), q(2.17, 0.6, -1.66, 0.1)]), mat4(0, 0, 0), W);
    b.add(s.body, box, mat4(0, 1.99, 0.62, 0, 1.1, 0.05, 0.9, 0.06), 0xddd8cb);
    // windscreen in its black rubber, with the red sun strip and route sticker
    const lv = (y) => { const f = (y - D[0]) / (F[0] - D[0]); return [y, D[1] + (F[1] - D[1]) * f, 0, D[3] + (F[3] - D[3]) * f]; };
    b.add(s.trim, patch(lv, 1.225, 1.82, E, 1.16, 0.008), mat4(0, 0, 0), 0x0e0f11); b.add(s.glass, patch(lv, 1.26, 1.79, E, 1.1, 0.016), mat4(0, 0, 0));
    add(patch(lv, 1.26, 1.79, E, 1.08, 0.021), overlay(tex('tempoGlass', 1024, 400, (g, w, h) => { g.fillStyle = 'rgba(178,20,24,.92)'; g.fillRect(150, 14, w - 300, 56); text(g, 'जय माता दी', w / 2, 44, 46, '#ffe9b0'); g.fillStyle = 'rgba(246,244,238,.95)'; g.fillRect(60, h - 62, w - 120, 50); text(g, 'रत्नपार्क · बागबजार · नयाँ बानेश्वर', w / 2, h - 35, 38, '#b3141a', 'Mukta', w - 160); }), 0.25));
    for (const k of [-0.28, 0.25]) b.add(s.trim, box, rod(V(k, 1.25, 1.69), V(k - 0.22, 1.6, 1.5), 0.016), 0x111214);
    // green band under the plates, then the sign writing
    const cl = (y) => { const L = [A, B, C1, D]; let k = 0; while (k < 2 && L[k + 1][0] < y) k++; const f = (y - L[k][0]) / (L[k + 1][0] - L[k][0]); return L[k].map((v, j) => j ? v + (L[k + 1][j] - v) * f : y); };
    b.add(paint, patch(cl, 0.87, 0.985, E, 1.3, 0.012), mat4(0, 0, 0));
    add(patch(cl, 0.86, 1.2, E, 1.12, 0.022), overlay(tex('tempoNose' + idx % 6, 1024, 260, (g, w, h) => { rust(g, 60, 0, 0, w, h, 5); plate(g, 46, 12, 236, 122, 'BA 1 HA', plEn); plate(g, w - 282, 12, 236, 122, 'बा १ ह', pl); text(g, 'ॐ ' + NE(11 + idx), w / 2, 76, 112, '#c5261f'); text(g, 'सुस्त जाऊ, छिटो पुग', w / 2, 212, 60, '#f6f3e6'); })));
    // headlamps in green boxes, horn, patched front mudguard
    for (const k of [-1, 1]) { b.add(paint, box, mat4(k * 0.47, 0.755, 1.6, k * 0.3, 0.27, 0.2, 0.14)); b.add(s.chrome, K.cyl, mat4(k * 0.49, 0.755, 1.675, 0, 0.088, 0.05, 0.088, HP, 0), 0xa9a69c); b.add(s.head, K.sph, mat4(k * 0.49, 0.755, 1.695, 0, 0.075, 0.075, 0.03)); b.add(s.amber, K.sph, mat4(k * 0.69, 0.92, 1.42, 0, 0.03, 0.04, 0.05)); }
    b.add(s.trim, K.cone, mat4(0, 0.77, 1.73, 0, 0.07, 0.12, 0.07, -HP), 0x151515);
    const mg = new T.SphereGeometry(1, 20, 8, 0, 2 * PI, 0, 1.25); b.add(paint, mg, mat4(0, 0.41, 1.46, 0, 0.24, 0.27, 0.4)); b.add(s.trim, box, mat4(0, 0.5, 0.75, 0, 0.9, 0.1, 1.5), 0x33312e);
    for (const k of [-1, 1]) b.add(s.chrome, box, rod(V(k * 0.16, 0.28, 1.46), V(k * 0.13, 0.72, 1.3), 0.045), 0x6f6b64);
    // sides: driver's doorway, windows, green belt, lettering
    for (const k of [-1, 1]) {
      b.add(s.glass, box, mat4(k * 0.722, 1.52, 0.74, 0, 0.05, 0.46, 0.6, 0, k * 0.085)); b.add(s.trim, box, mat4(k * 0.718, 1.52, 0.74, 0, 0.05, 0.53, 0.67, 0, k * 0.085), 0x17181a); b.add(s.trim, box, mat4(k * 0.738, 0.96, 0.42, 0, 0.012, 0.8, 0.014), 0x8a8578);
      for (let w = 0; w < 3; w++) { const z = -1.5 + w * 0.6; b.add(s.trim, box, mat4(k * 0.772, 1.62, z + 0.06, 0, 0.012, 0.5, 0.55), 0x222426); b.add(s.glass, box, mat4(k * 0.776, 1.62, z + 0.06, 0, 0.014, 0.44, 0.49)); b.add(s.chrome, box, mat4(k * 0.785, 1.62, z + 0.06, 0, 0.012, 0.44, 0.018), 0xa5a296); }
      b.add(paint, box, mat4(k * 0.772, 1.1, -0.78, 0, 0.014, 0.17, 2.0)); b.add(paint, box, mat4(k * 0.728, 1.1, 0.86, 0, 0.022, 0.17, 1.14)); b.add(s.trim, box, mat4(k * 0.774, 0.97, -0.78, 0, 0.012, 0.025, 2.0), 0x1f1f1f);
      decal(tex('tempoSide' + k, 1024, 300, (g, w, h) => { rust(g, 130, 0, 0, w, h, 9 + k); text(g, 'सफा टेम्पो', w * 0.5 - k * 250, 120, 84, '#c5261f'); g.fillStyle = 'rgba(70,60,45,.25)'; g.fillRect(0, h - 34, w, 34); }), 1.98, 0.5, k * 0.779, 0.77, -0.79, k * HP);
      b.add(s.trim, well, mat4(k * 0.66, 0.34, -1.05, 0, 0.37, 0.26, 0.37, 0, HP), 0x0b0b0c);
      b.add(s.trim, box, rod(V(k * 0.7, 1.32, 1.3), V(k * 0.9, 1.5, 1.42), 0.022), 0x1c1c1e); b.add(s.trim, K.sph, mat4(k * 0.92, 1.44, 1.43, 0, 0.085, 0.14, 0.03), 0x232427);
    }
    // open back with benches, step, lamps
    b.add(s.trim, box, mat4(0, 1.25, -1.835, 0, 0.78, 1.3, 0.03), 0x100f0f); for (const k of [-1, 1]) { b.add(s.trim, box, mat4(k * 0.27, 0.98, -1.845, 0, 0.2, 0.1, 0.03), 0x8a2a22); b.add(tail, box, mat4(k * 0.6, 0.86, -1.845, 0, 0.12, 0.18, 0.05)); b.add(s.chrome, box, mat4(k * 0.42, 1.25, -1.87, 0, 0.025, 1.2, 0.025), 0xaaa698); }
    b.add(s.trim, box, mat4(0, 0.5, -1.94, 0, 0.9, 0.05, 0.24), 0x3b3835);
    decal(tex('tempoRear' + idx % 6, 512, 128, (g) => { g.fillStyle = '#efece2'; g.fillRect(0, 0, 512, 128); plate(g, 10, 8, 200, 112, 'बा १ ह', pl); text(g, 'हर्न प्लिज', 360, 70, 62, '#c5261f'); }), 0.8, 0.2, 0, 0.66, -1.86, PI);
    decal(tex('tempoTop', 512, 96, (g) => text(g, 'धन्यवाद, फेरि भेटौँला', 256, 50, 48, '#0f6b38')), 1.1, 0.2, 0, 2.0, -1.852, PI);
    c.wheels = [[0, 1.46, 1, 0.28, roadWheel(0.28, 0.17, 0x6b6257)], [-0.725, -1.05, 0, 0.3, roadWheel(0.3, 0.18, 0x6b6257)], [0.725, -1.05, 0, 0.3, roadWheel(0.3, 0.18, 0x6b6257)]];
    return { h: 2.1, hood: [0, 1.5, 1.78], exhaust: [0.45, 0.45, -1.85] };
  }

  // ---------- Sajha bus ----------
  function bus(c) {
    const { b, s, paint, tail, add, decal, idx } = c, box = K.box, E = 0.17;
    const L = [[0.36, 1.1, -3.82, 3.86], [0.62, 1.16, -3.9, 3.98], [1.34, 1.17, -3.92, 3.96], [2.72, 1.15, -3.86, 3.7], [2.9, 1.06, -3.74, 3.5], [2.97, 0.8, -3.4, 3.1]], lv = (y) => { let k = 0; while (k < L.length - 2 && L[k + 1][0] < y) k++; const f = (y - L[k][0]) / (L[k + 1][0] - L[k][0]); return L[k].map((v, j) => v + (L[k + 1][j] - v) * f); };
    b.add(paint, shell(L.map((l) => ringXZ(l[0], l[1], l[2], l[3], E, 64))), mat4(0, 0, 0));
    b.add(paint, box, mat4(0, 3.02, -1.2, 0, 1.2, 0.14, 1.5)); // roof unit
    // windscreen in a black surround that wraps the corners
    b.add(s.trim, patch(lv, 1.3, 2.82, E, 1.16, 0.008), mat4(0, 0, 0), 0x121417); b.add(s.glass, patch(lv, 1.5, 2.66, E, 1.02, 0.018), mat4(0, 0, 0));
    add(patch(lv, 1.5, 2.66, E, 1.0, 0.024), overlay(tex('busGlass' + idx % 3, 1024, 560, (g, w) => { g.fillStyle = '#101114'; g.fillRect(190, 18, w - 380, 84); g.strokeStyle = '#3a3d42'; g.lineWidth = 4; g.strokeRect(190, 18, w - 380, 84); text(g, ['लगनखेल – रत्नपार्क', 'कलंकी – कोटेश्वर', 'बालाजु – सातदोबाटो'][idx % 3], w / 2, 63, 62, '#ffa62b', 'Mukta', w - 410); g.fillStyle = 'rgba(200,225,240,.1)'; g.beginPath(); g.moveTo(120, 560); g.lineTo(330, 110); g.lineTo(470, 110); g.lineTo(260, 560); g.fill(); }), 0.2));
    for (const k of [-1, 1]) b.add(s.trim, box, rod(V(k * 0.55 + 0.3, 1.47, 3.99), V(k * 0.55 - 0.25, 1.62, 3.96), 0.03), 0x0c0c0d);
    // face: grille, name, white stripes, black lamp pods
    add(patch(lv, 0.44, 1.3, E, 1.2, 0.014), overlay(tex('busFace', 1024, 400, (g, w, h) => {
      const rr = (x, y, ww, hh, r, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(x, y, ww, hh, r); g.fill(); };
      g.fillStyle = '#f4f5f1'; for (const y of [92, 112, 132]) { g.fillRect(0, y, 300, 9); g.fillRect(w - 300, y, 300, 9); }
      rr(322, 14, 380, 76, 20, '#14171a'); g.strokeStyle = '#b9bdc2'; g.lineWidth = 5; g.beginPath(); g.roundRect(336, 24, 352, 54, 14); g.stroke(); for (let y = 34; y < 72; y += 9) { g.fillStyle = '#4b5158'; g.fillRect(350, y, 324, 3); }
      rr(300, 104, 424, 92, 12, 'rgba(0,0,0,.16)'); text(g, 'साझा', 392, 152, 74, '#fff'); text(g, 'यातायात', 636, 152, 66, '#fff', 'Mukta', 170); g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.arc(508, 148, 27, 0, 7); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(508, 148, 9, 20, 0.7, 0, 7); g.fill();
      rr(330, 214, 364, 62, 12, '#10231a'); for (let x = 346; x < 680; x += 22) { g.fillStyle = '#05100b'; g.fillRect(x, 222, 12, 46); }
      for (const x of [56, w - 276]) rr(x, 168, 220, 78, 34, '#15181b'); for (const x of [96, w - 256]) rr(x, 296, 160, 54, 24, '#15181b'); rr(0, h - 22, w, 22, 0, 'rgba(0,0,0,.45)');
    }), 0.35));
    for (const k of [-1, 1]) { for (let j = 0; j < 3; j++) b.add(j === 2 ? s.amber : s.head, K.sph, mat4(k * (0.63 + j * 0.14), 0.845, 3.99 - j * 0.012, 0, 0.062, 0.062, 0.04)); b.add(s.head, K.sph, mat4(k * 0.76, 0.6, 3.98, 0, 0.055, 0.05, 0.04));
      // the big drooping mirrors
      b.add(s.trim, box, rod(V(k * 0.95, 2.78, 3.6), V(k * 1.3, 2.8, 4.08), 0.11), 0x131517); b.add(s.trim, box, rod(V(k * 1.3, 2.83, 4.06), V(k * 1.36, 2.5, 4.16), 0.1), 0x131517); b.add(s.trim, box, mat4(k * 1.36, 2.3, 4.15, k * 0.2, 0.25, 0.44, 0.1), 0x131517); b.add(s.chrome, box, mat4(k * 1.36, 2.3, 4.095, k * 0.2, 0.2, 0.38, 0.02), 0xcdd4da); }
    // sides
    const side = (k) => tex('busSide' + k, 2048, 384, (g, w, h) => {
      const X = (z) => (k > 0 ? 3.55 - z : z + 3.55) / 7.1 * w, sw = (pts, lw, col) => { g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([z, y], i) => i ? g.lineTo(X(z), y) : g.moveTo(X(z), y)); g.stroke(); };
      g.fillStyle = '#f3f3ee'; g.beginPath(); [[3.55, 120], [1.3, 205], [-0.6, 262], [-2.0, 190], [-3.55, 120], [-3.55, 300], [3.55, 300]].forEach(([z, y], i) => i ? g.lineTo(X(z), y) : g.moveTo(X(z), y)); g.fill();
      sw([[3.55, 118], [1.3, 203], [-0.6, 260], [-2.0, 188], [-3.55, 118]], 15, '#ecd9a6');
      g.fillStyle = '#128a38'; for (const y of [282, 304, 326]) g.fillRect(0, y, w, 9); g.fillStyle = 'rgba(40,34,24,.3)'; g.fillRect(0, h - 26, w, 26);
      text(g, 'साझायातायात', X(-0.55), 130, 104, '#fff'); g.fillStyle = '#fff'; g.beginPath(); g.arc(X(-0.6), 252, 50, 0, 7); g.fill(); g.strokeStyle = '#128a38'; g.lineWidth = 7; g.beginPath(); g.arc(X(-0.6), 252, 41, 0, 7); g.stroke(); g.fillStyle = '#128a38'; g.beginPath(); g.ellipse(X(-0.6), 252, 13, 31, 0.8, 0, 7); g.fill();
    });
    for (const k of [-1, 1]) {
      decal(side(k), 7.1, 1.04, k * 1.178, 0.94, 0, k * HP);
      b.add(s.trim, box, mat4(k * 1.163, 2.06, -0.55, 0, 0.03, 0.98, 6.1), 0x101214); for (let w = 0; w < 5; w++) { const z = -3.0 + w * 1.19; b.add(s.glass, box, mat4(k * 1.17, 2.24, z, 0, 0.03, 0.5, 1.08)); b.add(s.glass, box, mat4(k * 1.17, 1.78, z, 0, 0.03, 0.34, 1.08)); b.add(s.trim, box, mat4(k * 1.184, 1.78, z, 0, 0.012, 0.34, 0.03), 0x101214); }
      b.add(s.trim, box, mat4(k * 1.16, 1.43, -0.2, 0, 0.02, 0.03, 6.6), 0x0d4f24);
      for (const z of [2.35, -2.3]) b.add(s.trim, well, mat4(k * 1.06, 0.46, z, 0, 0.57, 0.27, 0.57, 0, HP), 0x0a0a0b);
      b.add(s.amber, box, mat4(k * 1.185, 1.1, 1.5, 0, 0.02, 0.06, 0.14)); b.add(s.trim, box, mat4(k * 1.1, 0.36, 0, 0, 0.1, 0.16, 3.2), 0x1a1a1b);
    }
    // driver's window on the right, folding door on the left
    b.add(s.trim, box, mat4(-1.163, 2.04, 3.02, 0, 0.03, 1.0, 0.8), 0x101214); b.add(s.glass, box, mat4(-1.17, 2.06, 3.02, 0, 0.03, 0.86, 0.68));
    b.add(s.trim, box, mat4(1.165, 1.5, 3.1, 0, 0.04, 2.1, 0.78), 0x15181a); for (const z of [2.93, 3.28]) b.add(s.glass, box, mat4(1.18, 1.56, z, 0, 0.03, 1.8, 0.28));
    // back
    b.add(s.trim, box, mat4(0, 2.12, -3.89, 0, 1.9, 0.86, 0.04), 0x101214); b.add(s.glass, box, mat4(0, 2.12, -3.9, 0, 1.78, 0.74, 0.05)); b.add(s.trim, box, mat4(0, 0.46, -3.94, 0, 2.2, 0.22, 0.14), 0x17181b);
    for (const k of [-1, 1]) { b.add(tail, box, mat4(k * 0.97, 1.16, -3.93, 0, 0.2, 0.42, 0.05)); b.add(s.amber, box, mat4(k * 0.97, 0.86, -3.93, 0, 0.2, 0.14, 0.05)); }
    decal(tex('busRear', 1024, 360, (g, w, h) => { g.fillStyle = '#f3f3ee'; g.fillRect(0, 196, w, 110); g.fillStyle = '#ecd9a6'; g.fillRect(0, 182, w, 14); text(g, 'साझा यातायात', w / 2, 96, 118, '#fff'); plate(g, w / 2 - 110, 200, 220, 102, 'बा ४ ख', ['२०७९', '३१५६', '८४०२'][idx % 3]); }), 1.66, 0.62, 0, 1.06, -3.935, PI);
    c.wheels = [[-1.085, 2.35, 1], [1.085, 2.35, 1], [-1.085, -2.3, 0], [1.085, -2.3, 0]].map((w) => [...w, 0.46, roadWheel(0.46, 0.27, 0x77746c)]);
    return { h: 2.97, hood: [0, 2.15, 4.25], exhaust: [0.8, 0.4, -3.95] };
  }

  // ---------- cycle rickshaw ----------
  function rickshaw(c) {
    const { b, s, paint, tail, add, decal, root, body, idx } = c, box = K.box, R = 0.47, RF = 0.44, ZB = -0.72, ZF = 1.26, tube = (a, d, r, col = 0x17181b, m = s.trim) => b.add(m, K.cyl6, seg(a, d, r), col);
    const BB = V(0, 0.46, 0.42), seat = V(0, 1.04, 0.16), hd = V(0, 1.06, 0.98), hl = V(0, 0.86, 1.06);
    tube(BB, seat, 0.02); tube(BB, hl, 0.024); tube(V(0, 0.94, 0.19), hd, 0.02); tube(V(0, 0.9, 0.2), V(0, 0.84, 1.05), 0.016); for (const k of [-1, 1]) { tube(BB, V(k * 0.2, R, ZB), 0.018); tube(V(0, 0.9, 0.2), V(k * 0.3, 0.72, -0.35), 0.016); tube(V(k * 0.36, 0.56, 0.05), V(k * 0.36, 0.56, -1.05), 0.022); } tube(hl, hd, 0.03);
    tube(V(-0.66, R, ZB), V(0.66, R, ZB), 0.022, 0x555555, s.chrome); b.add(s.trim, K.sph, mat4(0, 1.07, 0.14, 0, 0.1, 0.05, 0.16), 0x3a2417); tube(V(0.05, 0.5, 0.42), V(0.05, 0.5, ZB), 0.01, 0x6c6a66, s.chrome);
    // painted tub: panelled sides, back, footboard, red cushions
    const art = tex('rickArt', 512, 384, (g, w, h) => {
      g.fillStyle = '#c4161d'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2b51d'; g.fillRect(14, 14, w - 28, h - 28); g.fillStyle = '#1767a8'; g.fillRect(28, 28, w - 56, h - 56); const r = K.rng(4);
      for (let i = 0; i < 44; i++) { g.fillStyle = ['#e5195e', '#f2c230', '#2e9a4a', '#f4f1ea', '#e0662a'][i % 5]; const x = 50 + r() * (w - 100), y = 46 + r() * (h - 92); for (let p = 0; p < 6; p++) { g.beginPath(); g.ellipse(x + Math.cos(p * 1.047) * 11, y + Math.sin(p * 1.047) * 11, 9, 5, p * 1.047, 0, 7); g.fill(); } g.fillStyle = '#7a1016'; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); }
      g.fillStyle = '#0d7a3e'; g.beginPath(); g.ellipse(w / 2, h / 2, 138, 96, 0, 0, 7); g.fill(); g.strokeStyle = '#f2c230'; g.lineWidth = 9; g.stroke(); for (let i = 0; i < 11; i++) { const a = -PI * (0.1 + i * 0.08); g.strokeStyle = ['#2f8fd0', '#f2c230', '#e5195e'][i % 3]; g.lineWidth = 10; g.beginPath(); g.moveTo(w / 2, h / 2 + 50); g.lineTo(w / 2 + Math.cos(a) * 92, h / 2 + 50 + Math.sin(a) * 112); g.stroke(); } g.fillStyle = '#1b4fa0'; g.beginPath(); g.ellipse(w / 2, h / 2 + 40, 22, 34, 0, 0, 7); g.fill(); g.beginPath(); g.arc(w / 2, h / 2 - 8, 13, 0, 7); g.fill();
    });
    b.add(s.trim, box, mat4(0, 0.79, -0.76, 0, 0.92, 0.42, 0.68), 0xb3141c); b.add(s.trim, box, mat4(0, 1.16, -1.09, 0, 0.92, 0.66, 0.07, -0.12), 0xb3141c); b.add(s.trim, box, mat4(0, 0.58, -0.27, 0, 0.84, 0.05, 0.5), 0x2e7d4a); b.add(s.cloth, box, mat4(0, 1.03, -0.74, 0, 0.84, 0.11, 0.56), 0xa3121c); b.add(s.cloth, box, mat4(0, 1.3, -1.03, 0, 0.84, 0.42, 0.09, -0.12), 0xa3121c);
    for (const k of [-1, 1]) { decal(art, 0.68, 0.46, k * 0.465, 0.8, -0.76, k * HP); tube(V(k * 0.47, 1.0, -0.42), V(k * 0.47, 1.26, -0.5), 0.016, 0xc9a227, s.chrome); tube(V(k * 0.47, 1.26, -0.5), V(k * 0.47, 1.3, -1.05), 0.018, 0xc9a227, s.chrome);
      const gd = new T.TorusGeometry(R + 0.055, 0.03, 6, 26, PI * 0.95); gd.scale(1, 1, 2.6); gd.rotateY(HP); b.add(s.body, gd, mat4(k * 0.6, R, ZB), 0x1f7a4a); tube(V(k * 0.6, R + 0.53, ZB), V(k * 0.45, 0.94, ZB), 0.012); b.add(tail, K.sph, mat4(k * 0.4, 0.7, -1.13, 0, 0.045, 0.045, 0.025)); }
    decal(art, 0.9, 0.66, 0, 1.1, -1.155, PI, -0.12);
    // folding hood: pleated cloth fanned over hoops, with a red ruffle on the edge
    const pv = [1.3, -0.84], rib = (th, r, w) => Array.from({ length: 23 }, (_, j) => { const t = j / 22 * PI, q = Math.pow(Math.sin(t), 0.45) * r; return [sg(Math.cos(t), 0.45) * w, pv[0] + Math.sin(th) * q, pv[1] + Math.cos(th) * q]; }), a0 = 1.02, a1 = 3.3, ribs = []; for (let i = 0; i <= 16; i++) ribs.push(rib(a0 + (a1 - a0) * i / 16, 0.83 + (i % 2 ? 0.035 : -0.02), 0.52));
    const hood = new T.Mesh(shell(ribs, false, false), c.cloth); hood.castShadow = true; body.add(hood);
    for (const i of [0, 5, 10, 16]) { const q = ribs[i]; for (let j = 0; j < 22; j++) b.add(s.cloth, box, rod(V(...q[j]), V(...q[j + 1]), i ? 0.022 : 0.045), i === 5 ? 0xe9c04a : 0xa8181f); }
    for (let j = 1; j < 22; j++) { const q = ribs[0][j]; b.add(s.cloth, K.cone, mat4(q[0], q[1] - 0.05, q[2] + 0.02, 0, 0.035, 0.1, 0.035, PI), j % 2 ? 0xe9c04a : 0xa8181f); }
    for (const k of [-1, 1]) for (let j = 0; j < 4; j++) { tube(V(k * 0.53, 1.28, -0.5 - j * 0.09), V(k * 0.54, 1.02 - j * 0.03, -0.46 - j * 0.09), 0.009, [0xe5195e, 0x2e9a4a, 0xf2c230, 0x1767a8][j], s.cloth); }
    // passenger
    const sk = [0xa8744f, 0x8d5a3a, 0xc08a62][idx % 3], kur = [0xe5195e, 0xf2c230, 0x6a3f8f, 0x17857f, 0xd8662a, 0xf4f1ea][idx % 6]; b.add(s.cloth, K.sph, mat4(0.16, 1.32, -0.84, 0, 0.17, 0.3, 0.13), kur); b.add(s.trim, K.sph, mat4(0.16, 1.72, -0.8, 0, 0.1, 0.125, 0.11), sk); b.add(s.trim, K.sph, mat4(0.16, 1.77, -0.83, 0, 0.108, 0.1, 0.11), 0x15110f); for (const k of [-0.07, 0.07]) { tube(V(0.16 + k, 1.12, -0.74), V(0.16 + k, 1.1, -0.36), 0.065, 0x2b3350, s.cloth); tube(V(0.16 + k, 1.1, -0.36), V(0.16 + k, 0.64, -0.28), 0.05, 0x2b3350, s.cloth); }
    // rider in a checked shirt, legs driven by the pedals
    const shirt = new T.MeshStandardMaterial({ roughness: 0.9, map: tex('check', 64, 64, (g) => { g.fillStyle = '#25406e'; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(235,240,250,.75)'; for (const q of [6, 38]) { g.fillRect(q, 0, 4, 64); g.fillRect(0, q, 64, 4); } g.fillStyle = 'rgba(10,16,34,.5)'; for (const q of [20, 52]) { g.fillRect(q, 0, 6, 64); g.fillRect(0, q, 64, 6); } }) }); shirt.map.wrapS = shirt.map.wrapT = T.RepeatWrapping; shirt.map.repeat.set(4, 3);
    const tg = new T.SphereGeometry(1, 16, 12), to = new T.Mesh(tg, shirt); to.scale.set(0.2, 0.34, 0.14); to.position.set(0, 1.4, 0.3); to.rotation.x = 0.5; to.castShadow = true; body.add(to); b.add(s.trim, K.sph, mat4(0, 1.82, 0.52, 0, 0.1, 0.13, 0.115), sk); b.add(s.trim, K.sph, mat4(0, 1.87, 0.49, 0, 0.11, 0.1, 0.115), 0x15110f); tube(V(0, 1.64, 0.44), V(0, 1.76, 0.5), 0.05, sk);
    for (const k of [-1, 1]) { const sh = V(k * 0.18, 1.6, 0.42), el = V(k * 0.3, 1.32, 0.56), hn = V(k * 0.27, 1.19, 0.84); const u = new T.Mesh(K.cyl6, shirt); u.applyMatrix4(seg(sh, el, 0.055)); u.castShadow = true; body.add(u); tube(el, hn, 0.036, sk); b.add(s.trim, K.sph, mat4(hn.x, hn.y, hn.z, 0, 0.045, 0.04, 0.05), sk); }
    const jeans = K.surface(new T.MeshStandardMaterial({ color: 0x2b3446, roughness: 0.95 }), 'cloth', 0.9, 0.8), limb = () => { const m = new T.Mesh(K.cyl6, jeans); m.matrixAutoUpdate = false; m.castShadow = true; body.add(m); return m; }, legs = [-1, 1].map((k) => ({ k, a: limb(), b: limb(), f: limb() })), crank = new T.Group(), cb = new K.Batch(); crank.position.copy(BB); body.add(crank);
    cb.add(s.chrome, K.cyl, mat4(0.05, 0, 0, 0, 0.1, 0.012, 0.1, 0, HP), 0x9a9da2); for (const k of [-1, 1]) { cb.add(s.chrome, box, rod(V(k * 0.07, 0, 0), V(k * 0.07, k * 0.17, 0), 0.022), 0xa9acb1); cb.add(s.trim, box, mat4(k * 0.13, k * 0.17, 0, 0, 0.11, 0.025, 0.07), 0x1a1a1a); } cb.build(crank, true, false);
    const L1 = 0.44, L2 = 0.46, pedal = (a) => { crank.rotation.x = a; for (const l of legs) { const hip = V(l.k * 0.09, 1.1, 0.2), ft = V(l.k * 0.13, BB.y + Math.cos(a) * 0.17 * l.k + 0.05, BB.z + Math.sin(a) * 0.17 * l.k), d = new T.Vector3().subVectors(ft, hip), n = Math.min(d.length(), L1 + L2 - 0.01), q = (L1 * L1 - L2 * L2 + n * n) / (2 * n), h = Math.sqrt(Math.max(0, L1 * L1 - q * q)), u = d.normalize(), kn = V(hip.x, hip.y + u.y * q + u.z * h, hip.z + u.z * q - u.y * h); l.a.matrix.copy(seg(hip, kn, 0.068)); l.b.matrix.copy(seg(kn, ft, 0.048)); l.f.matrix.copy(mat4(ft.x, ft.y - 0.015, ft.z + 0.05, 0, 0.045, 0.05, 0.11)); } }; pedal(0.6);
    // everything that turns with the front wheel
    const st = new T.Group(), sb = new K.Batch(), rel = (x, y, z) => V(x, y - RF, z - ZF), tb = (a, d, r, col, m = s.trim) => sb.add(m, K.cyl6, seg(a, d, r), col);
    for (const k of [-1, 1]) { tb(rel(k * 0.055, RF, ZF), rel(k * 0.055, 0.84, 1.07), 0.015, 0x17181b); tb(rel(0, 1.17, 0.95), rel(k * 0.27, 1.17, 0.95), 0.014, 0xb9bcc0, s.chrome); tb(rel(k * 0.27, 1.17, 0.95), rel(k * 0.28, 1.16, 0.78), 0.019, 0x141414); tb(rel(k * 0.05, RF, ZF), rel(k * 0.05, 0.98, 1.24), 0.007, 0xb9bcc0, s.chrome); } tb(rel(0, 1.06, 0.98), rel(0, 1.17, 0.95), 0.018, 0xb9bcc0, s.chrome);
    const fg = new T.TorusGeometry(RF + 0.04, 0.02, 6, 20, PI * 0.72); fg.scale(1, 1, 2); fg.rotateY(HP); sb.add(s.body, fg, mat4(0, 0, 0, 0, 1, 1, 1, -0.5), 0x1f7a4a); sb.add(s.chrome, K.sph, mat4(0.1, 1.2 - RF, 0.97 - ZF, 0, 0.035, 0.03, 0.035), 0xd5d8dc); sb.add(s.head, K.sph, mat4(0, 1.0 - RF, 1.1 - ZF, 0, 0.05, 0.05, 0.04)); sb.build(st, true, false);
    c.wheels = [[0, ZF, 1, RF, spokeWheel(RF), st], [-0.6, ZB, 0, R, spokeWheel(R)], [0.6, ZB, 0, R, spokeWheel(R)]];
    return { h: 2.15, hood: [0, 1.62, 0.95], exhaust: [0.3, 0.55, -1.2], pedal };
  }

  // ---------- dirt bike ----------
  // knobbly tyre on a spoked rim, with a brake disc
  function knobWheel(r, wd, rim) {
    const s = shared(), b = new K.Batch(), g = new T.Group(), ring = (q, t, sx = 1) => { const a = new T.TorusGeometry(q, t, 8, 36); a.scale(1, 1, sx); a.rotateY(HP); return a; };
    b.add(s.tyre, ring(r - 0.055, 0.045, wd / 0.09), mat4(0, 0, 0), 0x3c3c40, (u, v) => [u * 30, v]); b.add(s.trim, ring(r - 0.1, 0.014, 2), mat4(0, 0, 0), rim); b.add(s.chrome, K.cyl, mat4(0, 0, 0, 0, 0.04, 0.15, 0.04, 0, HP), 0x8c8f94); b.add(s.chrome, K.cyl, mat4(0.07, 0, 0, 0, 0.115, 0.006, 0.115, 0, HP), 0xa9acb1);
    for (let a = 0; a < 26; a++) for (const k of [-1, 0, 1]) { const t = (a + (k ? 0.5 : 0)) / 26 * 2 * PI, q = r - (k ? 0.02 : 0.008); b.add(s.trim, K.box, mat4(k * wd * 0.34, Math.cos(t) * q, Math.sin(t) * q, 0, wd * 0.27, 0.028, 0.036, t), 0x1b1b1d); }
    for (let a = 0; a < 20; a++) { const t = a / 20 * 2 * PI, k = a % 2 ? 1 : -1; b.add(s.chrome, K.box, rod(V(k * 0.055, Math.cos(t + 0.4 * k) * 0.035, Math.sin(t + 0.4 * k) * 0.035), V(0, Math.cos(t) * (r - 0.1), Math.sin(t) * (r - 0.1)), 0.006), 0xc9ccd0); }
    b.build(g, true, false); return g;
  }
  // closed shell, turned the right way out whichever way its rings run
  function hull(rings) {
    const g = shell(rings), p = g.attributes.position, ix = g.index.array, a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0); let vol = 0;
    for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]); c.fromBufferAttribute(p, ix[i + 2]); vol += a.dot(b.cross(c)); }
    if (vol < 0) { for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } g.computeVertexNormals(); } return g;
  }
  // flat bodywork seen from the side, from a list of [z, y]
  const panel = (pts, t = 0.014) => { const sh = new T.Shape(pts.map((p) => new T.Vector2(p[0], p[1]))), g = new T.ExtrudeGeometry(sh, { depth: t, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.005, bevelSegments: 2 }); g.translate(0, 0, -t / 2); g.rotateY(-HP); return g; };
  function bike(c) {
    const { b, s, paint, cloth, tail, decal, body, idx } = c, box = K.box, RF = 0.365, RB = 0.35, ZF = 0.76, ZB = -0.72, RAKE = 0.43, BLK = 0x17181b, tube = (a, d, r, col = BLK, m = s.trim) => b.add(m, K.cyl, seg(a, d, r), col), xy = (z, w, y0, y1, e = 0.5) => K.ringXY(z, w, y0, y1, e, 0.15, 24);
    const num = NE([21, 7, 46, 93, 12, 58][idx % 6]), plate = tex('bikeNo' + num, 128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); text(g, num, w / 2, h / 2 + 4, 84, '#141416'); });
    // frame, swingarm, chain
    const HS = V(0, 0.99, 0.43), pv = V(0, 0.47, -0.2); tube(V(0, 0.9, 0.47), V(0, 1.06, 0.4), 0.032); tube(HS, V(0, 0.56, 0.31), 0.024); tube(V(0, 0.56, 0.31), V(0, 0.28, 0.16), 0.022);
    for (const k of [-1, 1]) { const x = (v, w) => V(k * w, v.y, v.z); tube(HS, V(k * 0.12, 0.76, 0.05), 0.024); tube(V(k * 0.12, 0.76, 0.05), x(pv, 0.11), 0.026); tube(V(k * 0.07, 0.28, 0.16), V(k * 0.1, 0.3, -0.14), 0.018); tube(V(k * 0.1, 0.3, -0.14), x(pv, 0.11), 0.02); tube(V(k * 0.11, 0.78, 0), V(k * 0.07, 0.9, -0.62), 0.014); tube(x(pv, 0.11), V(k * 0.08, 0.84, -0.48), 0.014);
      b.add(s.chrome, box, rod(x(pv, 0.085), V(k * 0.1, RB, ZB - 0.03), 0.05), 0xa9acb1); }
    tube(V(-0.12, RB, ZB), V(0.12, RB, ZB), 0.014, 0x8c8f94, s.chrome); b.add(s.trim, box, mat4(0, 0.265, 0.02, 0, 0.2, 0.02, 0.34), 0x2a2b2e);
    for (const y of [-0.035, 0.035]) b.add(s.trim, box, rod(V(0.075, pv.y + y * 0.8, pv.z + 0.05), V(0.075, RB + y * 1.9, ZB), 0.012), 0x2c2b29); b.add(s.chrome, K.cyl, mat4(0.075, RB, ZB, 0, 0.085, 0.008, 0.085, 0, HP), 0xc9a227);
    tube(V(0, 0.52, -0.3), V(0, 0.8, -0.16), 0.022, 0xd8d8dc, s.chrome); for (let i = 0; i < 7; i++) b.add(s.trim, K.cyl, mat4(0, 0.55 + i * 0.03, -0.285 + i * 0.015, 0, 0.042, 0.011, 0.042, 0.46), 0xd02a1e);
    // engine: cases, finned barrel, header pipe and silencer
    b.add(s.trim, hull([xy(-0.17, 0.08, 0.33, 0.5), xy(-0.1, 0.11, 0.3, 0.56), xy(0.12, 0.11, 0.3, 0.55), xy(0.22, 0.07, 0.34, 0.5)]), mat4(0, 0, 0), 0x55575c); for (const k of [-1, 1]) { b.add(s.chrome, K.cyl, mat4(k * 0.1, 0.43, 0.08, 0, 0.095, 0.05, 0.095, 0, HP), 0x9a9da2); b.add(s.trim, K.cyl, mat4(k * 0.1, 0.43, -0.09, 0, 0.065, 0.045, 0.065, 0, HP), 0x3a3b3f); }
    for (let i = 0; i < 8; i++) b.add(s.trim, box, mat4(0, 0.57 + i * 0.026, 0.11 + i * 0.006, 0, 0.17, 0.013, 0.18, 0.2), i > 5 ? 0x8c8f94 : 0x3c3d41); b.add(s.trim, box, mat4(0, 0.68, 0.11, 0, 0.12, 0.24, 0.13, 0.2), 0x2c2d30);
    const pipe = [V(0, 0.7, 0.2), V(-0.03, 0.66, 0.31), V(-0.1, 0.55, 0.32), V(-0.145, 0.5, 0.2), V(-0.15, 0.56, 0.02), V(-0.145, 0.68, -0.18), V(-0.14, 0.76, -0.36)]; b.add(s.chrome, new T.TubeGeometry(new T.CatmullRomCurve3(pipe), 26, 0.021, 8), mat4(0, 0, 0), 0xb98a5a); tube(V(-0.14, 0.75, -0.34), V(-0.145, 0.9, -0.84), 0.05, 0xb9bcc0, s.chrome); tube(V(-0.145, 0.895, -0.82), V(-0.145, 0.915, -0.885), 0.042, BLK);
    // bodywork in your colour: tank, shrouds, rear mudguard; white number boards
    b.add(paint, hull([xy(-0.1, 0.07, 0.82, 0.95), xy(0.02, 0.11, 0.78, 1.0), xy(0.2, 0.13, 0.78, 1.06), xy(0.33, 0.1, 0.84, 1.07), xy(0.38, 0.05, 0.9, 1.04)]), mat4(0, 0, 0)); b.add(s.trim, K.cyl, mat4(0, 1.07, 0.22, 0, 0.035, 0.03, 0.035), BLK);
    const shr = panel([[-0.08, 0.9], [0.1, 1.0], [0.3, 1.04], [0.5, 0.95], [0.53, 0.86], [0.4, 0.68], [0.3, 0.6], [0.2, 0.7], [0.02, 0.8]]), flash = panel([[0.02, 0.9], [0.28, 0.98], [0.46, 0.91], [0.3, 0.86]], 0.004), side = panel([[-0.12, 0.86], [-0.5, 0.95], [-0.58, 0.9], [-0.42, 0.68], [-0.2, 0.62]]);
    for (const k of [-1, 1]) { b.add(paint, shr, mat4(k * 0.15, 0, 0, k * 0.1)); b.add(s.body, flash, mat4(k * 0.165, 0, 0, k * 0.1), 0xf1efe8); b.add(s.body, side, mat4(k * (k < 0 ? 0.2 : 0.13), 0, 0, k * 0.05), 0xf1efe8); decal(plate, 0.17, 0.17, k * (k < 0 ? 0.235 : 0.165), 0.8, -0.33, k * HP); b.add(s.trim, box, mat4(k * 0.12, 0.8, 0.38, 0, 0.05, 0.3, 0.12, 0, 0), 0x202124); }
    b.add(s.cloth, hull([xy(0.16, 0.05, 0.98, 1.05), xy(0.02, 0.085, 0.9, 1.005), xy(-0.2, 0.115, 0.88, 0.985), xy(-0.45, 0.11, 0.9, 1.0), xy(-0.66, 0.08, 0.94, 1.02)]), mat4(0, 0, 0), 0x1c1d20);
    b.add(paint, hull([xy(-0.42, 0.1, 0.88, 0.91), xy(-0.62, 0.11, 0.93, 0.965), xy(-0.9, 0.095, 1.0, 1.03), xy(-1.1, 0.06, 1.015, 1.035)]), mat4(0, 0, 0)); b.add(tail, box, mat4(0, 0.985, -1.0, 0, 0.1, 0.035, 0.03)); b.add(s.trim, box, mat4(0, 0.9, -0.97, 0, 0.13, 0.12, 0.012, -0.25), 0xc4161d);
    // foot pegs and boots
    for (const k of [-1, 1]) { tube(V(k * 0.1, 0.39, -0.1), V(k * 0.24, 0.39, -0.1), 0.014, 0x8c8f94, s.chrome); b.add(s.trim, hull([xy(-0.22, 0.045, 0.41, 0.5), xy(-0.12, 0.052, 0.405, 0.53), xy(0.0, 0.05, 0.405, 0.49), xy(0.09, 0.035, 0.41, 0.45)]), mat4(k * 0.2, 0, 0), 0x202124); tube(V(k * 0.2, 0.47, -0.15), V(k * 0.19, 0.68, -0.08), 0.062, 0xe9e6de); for (const y of [0.53, 0.61]) b.add(s.trim, box, mat4(k * 0.2, y, -0.1, 0, 0.135, 0.02, 0.1), BLK); }

    // rider: torso and head move together, arms and legs bend to reach the bars and pegs
    const rid = new T.Group(), rb = new K.Batch(), sk = [0xa8744f, 0x8d5a3a, 0xc08a62][idx % 3]; body.add(rid);
    rb.add(cloth, hull([[1.0, 0.13, -0.33, -0.1], [1.12, 0.135, -0.3, -0.06], [1.28, 0.165, -0.23, 0.05], [1.41, 0.185, -0.14, 0.12], [1.49, 0.14, -0.05, 0.13], [1.53, 0.06, 0.0, 0.11]].map(([y, w, z0, z1]) => ringXZ(y, w, z0, z1, 0.75, 24))), mat4(0, 0, 0));
    rb.add(s.trim, K.sph, mat4(0, 1.02, -0.22, 0, 0.145, 0.1, 0.14), 0x23252b); rb.add(s.trim, hull([[1.2, 0.1, -0.275, -0.12], [1.34, 0.13, -0.225, -0.05], [1.45, 0.1, -0.14, 0]].map(([y, w, z0, z1]) => ringXZ(y, w, z0, z1, 0.5, 20))), mat4(0, 0, 0), 0x202124); rb.add(s.trim, K.cyl, seg(V(0, 1.48, 0.06), V(0, 1.6, 0.12), 0.052), sk);
    rb.add(paint, K.sph, mat4(0, 1.69, 0.13, 0, 0.128, 0.14, 0.155)); rb.add(paint, hull([[1.56, 0.075, 0.1, 0.27], [1.6, 0.098, 0.06, 0.315], [1.65, 0.1, 0.06, 0.3]].map(([y, w, z0, z1]) => ringXZ(y, w, z0, z1, 0.7, 24))), mat4(0, 0, 0)); rb.add(s.trim, K.sph, mat4(0, 1.69, 0.175, 0, 0.108, 0.055, 0.128), BLK); rb.add(s.glass, K.sph, mat4(0, 1.695, 0.195, 0, 0.09, 0.042, 0.122));
    rb.add(s.body, hull([[0.13, 0.085, 1.79], [0.25, 0.1, 1.785], [0.37, 0.075, 1.762]].map(([z, w, y]) => K.ringXY(z, w, y, y + 0.018, 0.6, 0, 20))), mat4(0, 0, 0), 0xf1efe8); { const band = new T.TorusGeometry(1, 0.1, 6, 28); band.rotateX(HP); rb.add(s.trim, band, mat4(0, 1.7, 0.13, 0, 0.122, 0.12, 0.149), BLK); } rb.build(rid, true, false);
    const pants = K.surface(new T.MeshStandardMaterial({ color: 0x23252b, roughness: 0.9 }), 'cloth', 0.5, 0.8), A1 = 0.3, A2 = 0.3, L1 = 0.44, L2 = 0.42, UP = V(0, 1, 0), ONE = V(1, 1, 1), d = V(0, 0, 0), side3 = V(0, 0, 0), mid = V(0, 0, 0), q = new T.Quaternion(), at = V(0, 0, 0);
    const limb = (r, l, m) => { const o = new T.Mesh(new T.CapsuleGeometry(r, l, 4, 10), m); o.matrixAutoUpdate = false; o.castShadow = true; body.add(o); return o; }, lay = (o, a, e) => { q.setFromUnitVectors(UP, d.subVectors(e, a).normalize()); o.matrix.compose(at.addVectors(a, e).multiplyScalar(0.5), q, ONE); };
    const bend = (o, a, e, l1, l2, pole) => { const u = mid.subVectors(e, a), n = Math.min(u.length(), l1 + l2 - 0.005), k = (l1 * l1 - l2 * l2 + n * n) / (2 * n), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)); u.normalize(); side3.copy(pole).addScaledVector(u, -pole.dot(u)).normalize(); const j = u.multiplyScalar(k).add(a).addScaledVector(side3, h); lay(o[0], a, j); lay(o[1], j, e); };
    const parts = [-1, 1].map((k) => ({ k, arm: [limb(0.055, A1, cloth), limb(0.042, A2, cloth)], leg: [limb(0.082, L1, pants), limb(0.062, L2, pants)], sh: V(0, 0, 0), hip: V(0, 0, 0), hand: V(0, 0, 0), foot: V(k * 0.19, 0.62, -0.09), pa: V(k, 0.45, -0.35), pl: V(k * 0.28, 0.25, 1) }));
    const axle = V(0, RF, ZF), ax = V(0, Math.cos(RAKE), -Math.sin(RAKE)), GX = 0.34, GY = 1.2, GZ = 0.37;
    // st: how far the bars are turned; up: 0 sitting, 1 standing on the pegs
    const pose = (st, up) => { rid.position.set(0, up * 0.13, up * 0.05); for (const p of parts) { p.sh.set(p.k * 0.185, 1.44 + up * 0.13, 0.02 + up * 0.05); p.hip.set(p.k * 0.085, 1.02 + up * 0.13, -0.2 + up * 0.05); p.hand.set(p.k * GX, GY, GZ - 0.03).sub(axle).applyAxisAngle(ax, st).add(axle); bend(p.arm, p.sh, p.hand, A1, A2, p.pa); bend(p.leg, p.hip, p.foot, L1, L2, p.pl); } }; pose(0, 0);

    // everything that turns with the front wheel: fork, bars, gloves, mudguard, number board, lamp
    const st = new T.Group(), sb = new K.Batch(), rel = (x, y, z) => V(x, y - RF, z - ZF), up = (x, l, z = 0) => V(x, l * Math.cos(RAKE) + z * Math.sin(RAKE), -l * Math.sin(RAKE) + z * Math.cos(RAKE)), tb = (a, e, r, col, m = s.trim) => sb.add(m, K.cyl, seg(a, e, r), col); // up: l metres along the fork from the axle
    for (const k of [-1, 1]) { tb(up(k * 0.1, 0), up(k * 0.1, 0.36), 0.024, 0xc9a227, s.chrome); tb(up(k * 0.1, 0.32), up(k * 0.1, 0.84), 0.031, BLK); sb.add(s.body, box, rod(up(k * 0.1, 0.02, 0.035), up(k * 0.1, 0.34, 0.035), 0.06), 0xf1efe8);
      tb(rel(k * 0.05, 1.1, 0.415), rel(k * 0.07, 1.16, 0.41), 0.016, BLK); tb(rel(0, 1.16, 0.41), rel(k * 0.16, 1.17, 0.41), 0.013, 0xc9a227, s.chrome); tb(rel(k * 0.16, 1.17, 0.41), rel(k * 0.27, GY, GZ + 0.01), 0.013, 0xc9a227, s.chrome); tb(rel(k * 0.26, GY, GZ + 0.01), rel(k * 0.41, GY, GZ - 0.01), 0.018, BLK);
      sb.add(s.trim, K.sph, mat4(k * GX, GY - RF, GZ - ZF, 0, 0.05, 0.045, 0.052), 0x202124); tb(rel(k * 0.27, GY, GZ + 0.06), rel(k * 0.4, GY + 0.01, GZ + 0.08), 0.006, 0xb9bcc0, s.chrome); sb.add(s.body, hull([[0.24, 0.035], [0.33, 0.05], [0.43, 0.025]].map(([x, h]) => K.ringXY(x, 0.012, -h, h, 0.6, 0, 16))), mat4(0, GY + 0.005 - RF, GZ + 0.12 - ZF, k * HP), 0xf1efe8); }
    for (const l of [0.62, 0.8]) sb.add(s.trim, box, mat4(0, up(0, l).y, up(0, l).z, 0, 0.27, 0.035, 0.08, -RAKE), 0x3a3b3f);
    sb.add(paint, hull([[0.3, 0.05, 0.8], [0.5, 0.085, 0.845], [0.75, 0.085, 0.835], [1.0, 0.065, 0.79], [1.16, 0.035, 0.74]].map(([z, w, y]) => K.ringXY(z - ZF, w, y - RF, y + 0.025 - RF, 0.6, 0, 20))), mat4(0, 0, 0));
    sb.add(s.body, panel([[0, 0.12], [0.012, 0.12], [0.045, -0.13], [0.033, -0.13]], 0.2), mat4(0, 1.07 - RF, 0.53 - ZF), 0xf1efe8); sb.add(s.head, K.sph, mat4(0, 0.985 - RF, 0.575 - ZF, 0, 0.06, 0.04, 0.03)); sb.build(st, true, false);
    const no = new T.Mesh(K.plane, overlay(plate)); no.scale.set(0.15, 0.15, 1); no.position.set(0, 1.11 - RF, 0.572 - ZF); no.rotation.x = -0.13; st.add(no);
    c.wheels = [[0, ZF, 1, RF, knobWheel(RF, 0.085, BLK), st, RAKE], [0, ZB, 0, RB, knobWheel(RB, 0.115, BLK)]];
    return { h: 1.85, hood: [0, 1.5, 0.5], exhaust: [-0.145, 0.92, -0.9], pose, pivot: ZB };
  }

  const MAKE = { tempo, bus, rickshaw, bike }, SHADOW = { tempo: [2.5, 5], bus: [3.9, 10.4], rickshaw: [2.1, 3.9], bike: [1.3, 3] }, BEAM = { rickshaw: [3.5, 9, 4.4], bike: [4, 13, 6.3] };
  RR.makeCar = function (id, color, idx = 0) {
    const s = shared(), root = new T.Group(), body = new T.Group(); root.add(body);
    const paint = K.surface(new T.MeshPhysicalMaterial({ color: new T.Color(color), roughness: 0.42, metalness: 0.1, clearcoat: id === 'bus' ? 1 : 0.4, clearcoatRoughness: 0.12, envMapIntensity: 1 }), 'paint', id === 'bus' ? 2.2 : 1.1, 0.7, 0, false, 0.6), cloth = K.surface(new T.MeshStandardMaterial({ color: new T.Color(color), roughness: 0.9, side: T.DoubleSide, envMapIntensity: 0.6 }), 'cloth', 0.28, 0.8, 0.003, false, 0.3, 0.5);
    const tail = new T.MeshStandardMaterial({ color: 0x7d0b0b, emissive: 0xff1408, emissiveIntensity: 0.7, roughness: 0.25 }), b = new K.Batch();
    const add = (g, m) => { const o = new T.Mesh(g, m); body.add(o); return o; }, decal = (t, w, h, x, y, z, ry, tilt = 0) => { const o = add(K.plane, overlay(t)); o.scale.set(w, h, 1); o.position.set(x, y, z); o.rotation.set(tilt ? -tilt : 0, ry, 0, 'YXZ'); return o; };
    const c = { b, s, paint, cloth, tail, add, decal, root, body, idx, wheels: [] }, d = MAKE[id](c); b.build(body, true, false);
    // two wheels: everything but the shadow leans as one (lean), and can tip up on the back wheel (tip)
    let rig = root, lean = null, tip = null; if (d.pose) { lean = new T.Group(); tip = new T.Group(); rig = new T.Group(); tip.position.z = d.pivot; rig.position.z = -d.pivot; root.add(lean); lean.add(tip); tip.add(rig); rig.add(body); }
    const wheels = c.wheels.map(([x, z, front, r, g, extra, rake]) => { const h = new T.Group(); let on = rig, hold = h;
      if (rake) { on = new T.Group(); on.position.set(x, r, z); on.rotation.x = -rake; rig.add(on); hold = new T.Group(); hold.rotation.x = rake; h.add(hold); } else h.position.set(x, r, z); // steers about the tilted fork
      hold.add(g); if (extra) hold.add(extra); on.add(h); return { h, w: g, front, x, z, r }; });
    // nitro flames, soft ground shadow, dusk headlight pool
    const ex = d.exhaust, fg = new T.ConeGeometry(0.13, 1, 12, 1, true).rotateX(-HP).translate(0, 0, -0.5), fm = new T.MeshBasicMaterial({ color: 0x66c8ff, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }), flames = [-1, 1].map((k) => { const m = new T.Mesh(fg, fm); m.position.set(d.pose ? ex[0] : k * ex[0], ex[1], ex[2]); m.visible = false; body.add(m); return m; });
    const flat = (w, l, col, op, blend) => new T.Mesh(new T.PlaneGeometry(w, l).rotateX(-HP), new T.MeshBasicMaterial({ map: RR.glowTex(), color: col, transparent: true, opacity: op, blending: blend || T.NormalBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: !blend }));
    const sh = flat(...SHADOW[id], 0x000000, 0.55); sh.position.y = 0.05; root.add(sh); const bm = BEAM[id] || [7, 17, 8], beam = flat(bm[0], bm[1], 0xffe0a8, 0.34, T.AdditiveBlending); beam.position.set(0, 0.07, SHADOW[id][1] * 0.4 + bm[2]); beam.visible = false; root.add(beam);
    root.traverse((o) => { o.userData.car = true; });
    return { root, body, wheels, paint, tail, flames, sh, beam, r: wheels[wheels.length - 1].r, h: d.h, hood: d.hood, pedal: d.pedal, pose: d.pose, lean, tip, setColor: (k) => { paint.color.set(k); cloth.color.set(k); } };
  };
})();
