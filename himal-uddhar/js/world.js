// Himal Uddhar world: the helicopter, villages, camps, people, forest, rocks, snow and rotor wash.
(function () {
  const HU = window.HU, R = HU.R, W = HU.W = {};
  const V3 = THREE.Vector3, P = (lon, lat) => R.fromLL(lon, lat), TAU = Math.PI * 2;
  // Real places (lon, lat)
  const L = W.L = {
    syang: P(86.7119, 27.8119), khunde: P(86.7135, 27.8236), namche: P(86.7140, 27.8045), teng: P(86.7640, 27.8361), phe: P(86.8195, 27.8935),
    ding: P(86.8310, 27.8920), gorak: P(86.8285, 27.9807), ebc: P(86.8530, 28.0025), fall: P(86.8720, 27.9945), camp2: P(86.8985, 27.9805),
    ama: P(86.8535, 27.8570), gokyo: P(86.6957, 27.9535), mach: P(86.7150, 27.9036), lukla: P(86.7298, 27.6869), everest: P(86.9250, 27.9881), amaTop: P(86.8611, 27.8614), lhotse: P(86.9330, 27.9617)
  };
  R.ice = { x: L.fall.x, z: L.fall.z, rx: 900, rz: 620 };
  const pad = (k, a, l) => { L[k].pad = 1; R.flats.push(Object.assign(L[k], { r: 26, l: l || 26, a: a || 0 })); };
  pad('syang', -0.5, 150); pad('khunde'); pad('teng', 0, 40); pad('phe'); pad('gorak'); pad('ebc'); pad('gokyo'); pad('mach'); pad('lukla', 0.6, 260); pad('camp2');

  const mat = (c, o) => R.lit(new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.8, metalness: 0 }, o)));
  const rng = (s) => { let a = s | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  function canvas(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t; }
  W.canvas = canvas;

  // ---------- helicopter ----------
  const SEC = [[-2.62, .03, -.44, -.50, 2], [-2.5, .34, -.16, -.76, 2.1], [-2.15, .66, .14, -.95, 2.3], [-1.6, .88, .60, -1.03, 2.5], [-1.0, .97, .86, -1.05, 2.7], [0, 1.0, .93, -1.05, 2.8], [.9, .97, .93, -1.01, 2.7], [1.5, .82, .88, -.86, 2.5], [2.1, .52, .74, -.42, 2.3], [2.8, .29, .58, .0, 2], [5, .18, .52, .16, 2], [6.9, .115, .47, .24, 2], [7.0, .02, .37, .34, 2]];
  const COWL = [[-.95, .05, .86, .80, 2], [-.6, .36, 1.12, .6, 2.4], [0, .5, 1.3, .6, 2.6], [1.1, .5, 1.3, .5, 2.6], [1.9, .38, 1.12, .4, 2.3], [2.5, .2, .8, .4, 2], [2.6, .04, .62, .56, 2]];
  function sect(S, z) { let i = 0; while (i < S.length - 2 && z > S[i + 1][0]) i++; const p = S[Math.max(0, i - 1)], a = S[i], b = S[i + 1], c = S[Math.min(S.length - 1, i + 2)], t = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0]))), o = [];
    for (let k = 1; k < 5; k++) { const h = b[0] - a[0], m1 = (b[k] - p[k]) / (b[0] - p[0] || 1) * h, m2 = (c[k] - a[k]) / (c[0] - a[0] || 1) * h, t2 = t * t, t3 = t2 * t; o.push((2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * m2); } return o; }
  function around(S, z, u) { const [w, t, b, n] = sect(S, z), an = u * TAU, s = Math.sin(an), c = -Math.cos(an), q = (v) => Math.sign(v) * Math.pow(Math.abs(v), 2 / Math.max(1.6, n)); return [Math.max(.004, w) * q(s), (t + b) / 2 + (t - b) / 2 * q(c), z]; }
  function loft(S, nz, nu) { const z0 = S[0][0], z1 = S[S.length - 1][0], v = [], uv = [], ix = [];
    for (let i = 0; i <= nz; i++) { let f = i / nz; f = f < .5 ? f * f * .9 + f * .55 : .5 + (f - .5); const z = z0 + (z1 - z0) * Math.min(1, f); for (let j = 0; j <= nu; j++) { v.push(...around(S, z, j / nu)); uv.push((z - z0) / (z1 - z0), j / nu); } }
    for (let i = 0; i < nz; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + nu + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
    const n = g.attributes.normal; for (let i = 0; i <= nz; i++) { const a = i * (nu + 1), b = a + nu, m = new V3().fromBufferAttribute(n, a).add(new V3().fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, m.x, m.y, m.z); n.setXYZ(b, m.x, m.y, m.z); } return g; }
  const rbox = (px, py, x0, x1, y0, y1, r) => { const dx = Math.abs(px - (x0 + x1) / 2) - (x1 - x0) / 2 + r, dy = Math.abs(py - (y0 + y1) / 2) - (y1 - y0) / 2 + r; return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r; };
  function glassD(x, y, z) { // signed distance to the glazing, in the side view
    const ax = Math.abs(x), lean = z + (y - .2) * -.42; let d = 9;
    const top = sect(SEC, z)[1];
    d = Math.min(d, Math.max(rbox(z, y, -2.42 , -1.42 + (y - .2) * .55, -.22, top - .02 - .10 * (z > -1.2), .05), .045 - ax, z + 1.30 - (y - .1) * .5));
    d = Math.min(d, Math.max(rbox(lean, y, -1.22, -.36, -.14, .66, .13), .5 - ax));
    d = Math.min(d, Math.max(rbox(z, y, -.24, .62, -.14, .66, .13), .5 - ax));
    d = Math.min(d, Math.max(rbox(z, y, .84, 1.34, .02, .60, .14), .4 - ax));
    d = Math.min(d, Math.max(rbox(z, y, -2.38, -1.75, -.74, -.36, .10), .12 - ax));
    return d; }
  function skin() {
    const w = 2048, h = 1024, c = document.createElement('canvas'), m = document.createElement('canvas'); c.width = m.width = w; c.height = m.height = h; const x = c.getContext('2d'), y = m.getContext('2d'), a = x.createImageData(w, h), b = y.createImageData(w, h);
    const z0 = SEC[0][0], z1 = SEC[SEC.length - 1][0], mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * Math.min(1, Math.max(0, t)));
    for (let i = 0; i < w; i++) { const z = z0 + (z1 - z0) * (i + .5) / w; for (let j = 0; j < h; j++) { const u = 1 - (j + .5) / h, [px, py] = around(SEC, z, u); const k = (j * w + i) * 4;
      const sw = py - (-.42 + Math.max(0, z + .4) * .235 + Math.max(0, z - 1.6) * .16), aa = 90; let col = [238, 238, 234]; let ro = 70;
      col = mix(col, [20, 34, 74], (.115 - Math.abs(sw - .10)) * aa); col = mix(col, [184, 16, 30], (.02 - sw) * aa); if (z > 6.2) col = mix(col, [238, 238, 234], (z - 6.2) * 60);
      const door = Math.abs(rbox(z, py, -.30, .72, -.82, .80, .12)), door2 = Math.abs(rbox(z + (py - .2) * -.42, py, -1.30, -.30, -.82, .80, .12)); if (Math.abs(px) > .45) { const e = Math.min(door, door2); if (e < .010) { col = mix(col, [30, 30, 34], .8); ro = 150; } }
      for (const s of [1.62, 2.8, 4.2, 5.6]) if (Math.abs(z - s) < .006) col = mix(col, [50, 50, 54], .55);
      const riv = (z > 2.8 && ((z * 12) % 1) < .13 && (((u * 26) % 1) < .10)) ? 1 : 0; if (riv) col = mix(col, [90, 90, 90], .35);
      const g = glassD(px, py, z); if (g < .035) { col = mix([22, 23, 26], [5, 9, 13], (-g) * 120 + .5); ro = g < 0 ? 8 : 130; }
      if (z < -2.3 && g > .03) ro = 90;
      const n = R.rnd(i >> 1, j >> 1, 3) * 6 - 3; a.data[k] = col[0] + n; a.data[k + 1] = col[1] + n; a.data[k + 2] = col[2] + n; a.data[k + 3] = 255; b.data[k] = 0; b.data[k + 1] = ro + (g > .03 ? R.rnd(i >> 3, j >> 3, 4) * 26 : 0); b.data[k + 2] = 0; b.data[k + 3] = 255; } }
    x.putImageData(a, 0, 0); y.putImageData(b, 0, 0);
    const put = (t, z, u, s, col, left, sy) => { x.save(); x.translate((z - z0) / (z1 - z0) * w, (1 - u) * h); x.scale(left ? 1 : -1, left ? -sy : sy); x.font = `800 ${s}px Mukta, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(t, 0, 0); x.restore(); };
    for (const l of [0, 1]) { const u = (q) => l ? 1 - q : q; put('9N-KHEL', 4.3, u(.25), 46, '#f4f2ec', l, 3.9); put('उद्धार', .22, u(.172), 64, '#f4f2ec', l, .82); put('RESCUE', 1.62, u(.215), 30, '#f4f2ec', l, .95); }
    const T = (q, s) => { const t = new THREE.CanvasTexture(q); if (s) t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t; }; return [T(c, 1), T(m)];
  }
  function tube(pts, r, m) { return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p))), 24, r, 8), m); }
  W.makeHeli = function () {
    const g = new THREE.Group(), [cm, rm] = skin();
    const paint = R.lit(new THREE.MeshPhysicalMaterial({ map: cm, roughnessMap: rm, roughness: 1, metalness: 0, clearcoat: .7, clearcoatRoughness: .08, envMapIntensity: 1 }));
    const red = R.lit(new THREE.MeshPhysicalMaterial({ color: 0xb8101e, roughness: .32, clearcoat: .7, clearcoatRoughness: .1 })), white = R.lit(new THREE.MeshPhysicalMaterial({ color: 0xeeeeea, roughness: .32, clearcoat: .7, clearcoatRoughness: .1 }));
    const dark = mat(0x17181b, { roughness: .55, metalness: .3 }), steel = mat(0x9a9ea4, { roughness: .32, metalness: .95 }), burnt = mat(0x5a4636, { roughness: .4, metalness: .9 });
    const add = (geo, m, x, y, z, rx, ry, rz, par) => { const q = geo.isMesh ? geo : new THREE.Mesh(geo, m); q.position.set(x || 0, y || 0, z || 0); q.rotation.set(rx || 0, ry || 0, rz || 0); q.castShadow = q.receiveShadow = true; (par || g).add(q); return q; };
    add(loft(SEC, 130, 56), paint); add(loft(COWL, 44, 32), white);
    for (const s of [-1, 1]) { // intakes, skids, steps
      add(new THREE.BoxGeometry(.04, .3, .62), dark, s * .492, .98, .25); for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(.06, .02, .6), steel, s * .5, .86 + i * .048, .25);
      add(tube([[s * 1.12, -1.32, -2.35], [s * 1.12, -1.56, -2.0], [s * 1.12, -1.6, -1.5], [s * 1.12, -1.6, .4], [s * 1.12, -1.6, 1.9]], .052, dark));
      for (const z of [-1.05, .95]) add(tube([[s * .35, -.98, z], [s * .8, -1.06, z], [s * 1.06, -1.3, z], [s * 1.12, -1.6, z]], .046, dark));
      add(new THREE.BoxGeometry(.16, .03, 1.1), dark, s * 1.02, -1.28, -.35); add(new THREE.BoxGeometry(.03, .06, .1), dark, s * .95, .82, -1.2);
    }
    add(new THREE.CylinderGeometry(.13, .16, .55, 20, 1, true), burnt, 0, 1.08, 2.25, 1.15).material.side = THREE.DoubleSide;
    add(new THREE.CylinderGeometry(.075, .1, .55, 16), steel, 0, 1.5, .1); add(new THREE.CylinderGeometry(.3, .34, .1, 20), dark, 0, 1.33, .1);
    // tail: fin, stabiliser, guard
    const foil = (pts, th, m) => { const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))); const e = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelThickness: th * .5, bevelSize: th * .5, bevelSegments: 3 }); e.translate(0, 0, -th / 2); return new THREE.Mesh(e, m); };
    const fin = foil([[6.0, .4], [6.95, 1.62], [7.35, 1.62], [7.05, .4], [7.2, -.55], [6.95, -.55], [6.3, .25]], .05, red); fin.rotation.y = -Math.PI / 2; const fg = new THREE.Group(); fg.add(fin); fin.castShadow = true; g.add(fg);
    add(new THREE.BoxGeometry(2.5, .05, .42), white, 0, .36, 5.3); for (const s of [-1, 1]) add(new THREE.BoxGeometry(.04, .42, .5), red, s * 1.26, .36, 5.33);
    add(tube([[0, .1, 6.6], [0, -.7, 7.0], [0, -.85, 7.2]], .02, steel));
    // main rotor
    const rot = new THREE.Group(); rot.position.set(0, 1.78, .1); g.add(rot); add(new THREE.CylinderGeometry(.19, .24, .16, 20), dark, 0, 0, 0, 0, 0, 0, rot); add(new THREE.SphereGeometry(.15, 16, 10, 0, TAU, 0, 1.6), steel, 0, .07, 0, 0, 0, 0, rot);
    const bm = mat(0x202226, { roughness: .5 }), tip = mat(0xe8c21c, { roughness: .5 }), blades = [];
    for (let i = 0; i < 3; i++) { const b = new THREE.Group(); b.rotation.y = i * TAU / 3; rot.add(b); const s = new THREE.Shape(); s.moveTo(-.10, 0); s.quadraticCurveTo(-.09, .024, 0, .022); s.lineTo(.22, 0); s.quadraticCurveTo(0, -.016, -.10, 0); const e = new THREE.ExtrudeGeometry(s, { depth: 4.55, bevelEnabled: false, steps: 1 }); add(e, bm, 0, .02, .8, 0, 0, .08, b); add(new THREE.BoxGeometry(.33, .045, .22), tip, .06, .02, 5.2, 0, 0, .08, b); add(new THREE.BoxGeometry(.13, .07, .8), steel, 0, 0, .45, 0, 0, 0, b); blades.push(b); }
    const discT = canvas(512, 512, (x, w) => { const im = x.createImageData(w, w); for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const dx = (i - 256) / 256, dy = (j - 256) / 256, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), k = (j * w + i) * 4; let v = r > .985 || r < .05 ? 0 : 34 + 26 * Math.pow(.5 + .5 * Math.cos(a * 3), 10) + 7 * Math.sin(r * 60); const y = r > .955 && r < .985; im.data[k] = y ? 205 : 26; im.data[k + 1] = y ? 170 : 28; im.data[k + 2] = y ? 40 : 32; im.data[k + 3] = v; } x.putImageData(im, 0, 0); });
    const dm = new THREE.MeshBasicMaterial({ map: discT, transparent: true, depthWrite: false, side: THREE.DoubleSide }), disc = new THREE.Mesh(new THREE.CircleGeometry(5.35, 64), dm); disc.rotation.x = -Math.PI / 2; disc.position.y = .03; rot.add(disc);
    const tr = new THREE.Group(); tr.position.set(.2, .5, 6.72); tr.rotation.z = Math.PI / 2; g.add(tr); add(new THREE.CylinderGeometry(.05, .05, .24, 10), steel, 0, -.04, 0, 0, 0, 0, tr); const tb = add(new THREE.BoxGeometry(.14, .015, 1.85), bm, 0, .06, 0, 0, 0, 0, tr); const td = new THREE.Mesh(new THREE.CircleGeometry(.94, 40), dm.clone()); td.rotation.x = -Math.PI / 2; td.position.y = .06; tr.add(td);
    // hoist, search light, mirror, lights
    add(tube([[.55, 1.0, -.2], [1.0, 1.16, -.2], [1.45, 1.1, -.2]], .045, steel)); add(new THREE.CylinderGeometry(.12, .12, .34, 16), dark, 1.4, 1.0, -.2, Math.PI / 2);
    const lamp = add(new THREE.CylinderGeometry(.13, .09, .16, 20), dark, -.42, -1.16, -1.5, -.6); const glow = new THREE.Mesh(new THREE.CircleGeometry(.11, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .95, .85) })); glow.rotation.x = Math.PI / 2; glow.position.y = -.085; lamp.rotation.x = .5; lamp.add(glow);
    const li = (c, x, y, z) => { const m = new THREE.Mesh(new THREE.SphereGeometry(.05, 10, 8), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); g.add(m); return m; };
    const nav = [li(new THREE.Color(6, .1, .1), -1.28, .36, 5.1), li(new THREE.Color(.1, 6, .5), 1.28, .36, 5.1), li(new THREE.Color(9, .6, .3), 0, 1.72, 7.1), li(new THREE.Color(9, .6, .3), 0, -1.1, .5)];
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(.02, .02, .7), dark, s * .13, .5, -2.05, .62, s * .1);
    add(new THREE.BoxGeometry(.012, .5, .012), dark, 0, 1.05, -.95, -.3); add(new THREE.CylinderGeometry(.012, .012, .7, 6), dark, 0, -1.3, 1.5);
    g.userData = { rot, tr, tb, disc: dm, td: td.material, blades, nav, glow, hoist: new V3(1.42, .9, -.2) };
    g.rotation.order = 'YXZ'; return g;
  };

  // ---------- people ----------
  W.person = function (suit, pack) {
    const g = new THREE.Group(), s = mat(suit, { roughness: .7 }), d = mat(0x1a1c22), skinM = mat(0x9a6a48), h = mat(pack, { roughness: .4 });
    const add = (geo, m, x, y, z, rx, rz, p) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.set(rx || 0, 0, rz || 0); q.castShadow = true; (p || g).add(q); return q; };
    for (const k of [-1, 1]) { add(new THREE.CapsuleGeometry(.095, .55, 4, 10), s, k * .12, .47, 0); add(new THREE.BoxGeometry(.14, .13, .3), d, k * .12, .07, -.04); }
    add(new THREE.CapsuleGeometry(.21, .42, 6, 14), s, 0, 1.16, 0); add(new THREE.BoxGeometry(.34, .5, .2), h, 0, 1.2, .25); add(new THREE.SphereGeometry(.13, 16, 12), skinM, 0, 1.63, 0); add(new THREE.SphereGeometry(.155, 16, 10, 0, TAU, 0, 1.7), h, 0, 1.66, 0); add(new THREE.BoxGeometry(.2, .07, .06), d, 0, 1.65, -.11);
    const arms = [-1, 1].map((k) => { const a = new THREE.Group(); a.position.set(k * .25, 1.42, 0); g.add(a); add(new THREE.CapsuleGeometry(.075, .5, 4, 10), s, 0, -.28, 0, 0, 0, a); add(new THREE.SphereGeometry(.085, 10, 8), d, 0, -.6, 0, 0, 0, a); return a; });
    g.userData.arms = arms; return g;
  };

  // ---------- settlements ----------
  const inst = (geo, m, n, sh) => { const q = new THREE.InstancedMesh(geo, m, n); q.castShadow = sh !== 0; q.receiveShadow = true; q.frustumCulled = false; q.count = 0; R.scene.add(q); return q; };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new V3(0, 1, 0), S = new V3(), T = new V3(), col = new THREE.Color();
  const put = (q, x, y, z, ry, sx, sy, sz, c) => { M.compose(T.set(x, y, z), Q.setFromAxisAngle(UP, ry), S.set(sx, sy, sz)); q.setMatrixAt(q.count, M); if (c != null) q.setColorAt(q.count, col.set(c)); q.count++; };
  function flags(a, b, n, r) { const o = []; for (let i = 0; i < n; i++) { const t = (i + .5) / n, p = new V3().lerpVectors(a, b, t); p.y -= Math.sin(t * Math.PI) * a.distanceTo(b) * .10; o.push(p); } return o; }
  W.build = function () {
    const r = rng(7), wall = canvas(512, 256, (x, w, h) => { x.fillStyle = '#d9d2c4'; x.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${90 + r() * 60},${84 + r() * 50},${74 + r() * 40},.16)`; x.fillRect(r() * w, r() * h, 10 + r() * 26, 5 + r() * 8); } for (let f = 0; f < 2; f++) for (let i = 0; i < 5; i++) { const X = 28 + i * 98, Y = 30 + f * 118; x.fillStyle = '#1d4c86'; x.fillRect(X - 7, Y - 8, 62, 76); x.fillStyle = '#f3ead6'; x.fillRect(X - 2, Y - 3, 52, 66); x.fillStyle = '#141a22'; x.fillRect(X + 2, Y + 1, 21, 27); x.fillRect(X + 26, Y + 1, 21, 27); x.fillRect(X + 2, Y + 31, 21, 28); x.fillRect(X + 26, Y + 31, 21, 28); } });
    const hg = new THREE.BoxGeometry(1, 1, 1); hg.translate(0, .5, 0); const rg = new THREE.CylinderGeometry(.42, .78, .34, 4, 1); rg.rotateY(Math.PI / 4); rg.translate(0, 1.17, 0);
    const N = 420, body = inst(hg, mat(0xffffff, { map: wall, roughness: .9 }), N), roof = inst(rg, mat(0xffffff, { roughness: .42, metalness: .35 }), N);
    const roofs = [0x1f6b48, 0x28598f, 0x9c2f26, 0x3a6f52, 0x2f5f98, 0x6d7276];
    const placed = [], ok = (x, z, d) => { for (const f of R.flats) { const ca = Math.cos(f.a), sa = Math.sin(f.a), dx = x - f.x, dz = z - f.z; if (Math.abs(dx * ca + dz * sa) < f.l + d && Math.abs(-dx * sa + dz * ca) < f.r + d) return false; } return placed.every((p) => Math.hypot(p[0] - x, p[1] - z) > 15); };
    const town = (c, n, rad, big) => { let k = 0; for (let t = 0; t < n * 14 && k < n && body.count < N; t++) { const a = r() * TAU, d = Math.sqrt(r()) * rad, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; const nn = R.normalAt(x, z, 8); if (nn.y < .86 || R.isLake(x, z) || !ok(x, z, 9)) continue; const w = 9 + r() * 8 * (big || 1), h = 4.6 + r() * 3.6, dp = 6.5 + r() * 3, y = Math.min(R.heightAt(x - 4, z - 4), R.heightAt(x + 4, z + 4), R.heightAt(x - 4, z + 4), R.heightAt(x + 4, z - 4)) - 1.2; const ry = Math.atan2(nn.x, nn.z) + (r() - .5) * .3; const c2 = roofs[r() * 6 | 0]; put(body, x, y, z, ry, w, h + 1.2, dp, 0xffffff); put(roof, x, y, z, ry, w, h + 1.2, dp, c2); placed.push([x, z]); k++; } };
    town(L.namche, 110, 330, 1.2); town({ x: L.khunde.x + 450, z: L.khunde.z + 120 }, 80, 480); town(L.khunde, 26, 220); town(L.syang, 9, 200, 1.4); town(L.teng, 9, 130, 1.3); town(L.phe, 20, 240); town(L.ding, 34, 420); town(L.gorak, 8, 110, 1.5); town(L.gokyo, 13, 150, 1.3); town(L.mach, 9, 140, 1.2); town(L.lukla, 80, 420, 1.2);
    // helipads and strips
    const padT = canvas(512, 512, (x) => { x.fillStyle = '#54534f'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 4000; i++) { const v = r() * 80 + 55 | 0; x.fillStyle = `rgba(${v},${v},${v - 5},.3)`; x.fillRect(r() * 512, r() * 512, 3 + r() * 5, 2 + r() * 4); } x.strokeStyle = '#e8e2d2'; x.lineWidth = 20; x.beginPath(); x.arc(256, 256, 214, 0, TAU); x.stroke(); x.fillStyle = '#e8541c'; x.font = '800 270px Mukta, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('H', 256, 276); });
    W.pads = {}; for (const k of ['syang', 'khunde', 'teng', 'phe', 'gorak', 'ebc', 'gokyo', 'mach', 'lukla']) { const p = L[k]; const m = new THREE.Mesh(new THREE.CylinderGeometry(9, 9.4, .5, 48), [mat(0x77736a), mat(0xffffff, { map: padT, roughness: .95 }), mat(0x55524c)]); p.y = R.heightAt(p.x, p.z); m.position.set(p.x, p.y, p.z); m.receiveShadow = true; m.rotation.y = -p.a; R.scene.add(m); p.top = p.y + .25; W.pads[k] = p; const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, 5, 8), mat(0xc8c8c4)); pole.position.set(p.x + 13, p.y + 2.5, p.z - 9); pole.castShadow = true; R.scene.add(pole); const sock = new THREE.Mesh(new THREE.ConeGeometry(.42, 2.2, 14, 1, true), mat(0xe8541c, { side: THREE.DoubleSide })); sock.geometry.translate(0, 1.1, 0); sock.geometry.rotateX(-Math.PI / 2); sock.position.set(p.x + 13, p.y + 4.9, p.z - 9); sock.castShadow = true; R.scene.add(sock); (W.socks = W.socks || []).push(sock); }
    { const f = L.lukla, m = new THREE.Mesh(new THREE.BoxGeometry(500, .3, 20), mat(0x3c3d3f)); m.position.set(f.x + 14, f.y + .02, f.z + 18); m.rotation.y = -f.a; m.receiveShadow = true; R.scene.add(m); }
    // base camp and Camp II tents
    const tg = new THREE.SphereGeometry(1, 14, 8, 0, TAU, 0, Math.PI / 2); tg.scale(1, .82, 1.25); const tents = inst(tg, mat(0xffffff, { roughness: .6 }), 240); const tc = [0xf2a516, 0xe8541c, 0xf5c518, 0xd93a1a, 0x2f7fc1];
    const camp = (c, n, rad, c0) => { for (let k = 0, t = 0; t < n * 9 && k < n; t++) { const a = r() * TAU, d = Math.sqrt(r()) * rad, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (Math.hypot(x - c.x, z - c.z) < 20 || R.normalAt(x, z, 5).y < .82) continue; const s = 1.5 + r() * 1.3; put(tents, x, R.heightAt(x, z) - .25, z, r() * TAU, s, s, s, tc[r() * (c0 || 5) | 0]); k++; } };
    camp(L.ebc, 130, 330); camp(L.camp2, 34, 130, 4); camp({ x: L.phe.x + 90, z: L.phe.z }, 10, 60);
    // Tengboche monastery
    { const c = L.teng, g = new THREE.Group(), rd = mat(0x8c2f22), wh = mat(0xe9e2d2, { map: wall }), go = mat(0xd8a02a, { metalness: .85, roughness: .3 }), dk = mat(0x4a1d16); const b = (w, h, d, y, m) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.y = y; q.castShadow = q.receiveShadow = true; g.add(q); }; b(30, 9, 22, 3.5, wh); b(32, 1.6, 24, 8.6, dk); b(20, 6, 15, 12, rd); b(24, .7, 19, 15.2, go); b(11, 4, 9, 17.4, rd); b(15, .6, 13, 19.6, go); const s = new THREE.Mesh(new THREE.ConeGeometry(1.1, 4, 16), go); s.position.y = 21.8; s.castShadow = true; g.add(s); g.position.set(c.x - 62, R.heightAt(c.x - 62, c.z - 34), c.z - 34); g.rotation.y = .9; R.scene.add(g); }
    // stupas
    const eye = canvas(256, 256, (x) => { x.fillStyle = '#d8a02a'; x.fillRect(0, 0, 256, 256); for (const k of [70, 186]) { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(k, 120, 44, 20, 0, 0, TAU); x.fill(); x.fillStyle = '#1d4c86'; x.beginPath(); x.arc(k, 120, 17, 0, TAU); x.fill(); x.strokeStyle = '#8c1f14'; x.lineWidth = 9; x.beginPath(); x.arc(k, 142, 62, -2.3, -.85); x.stroke(); } x.strokeStyle = '#8c1f14'; x.lineWidth = 9; x.beginPath(); x.moveTo(140, 150); x.bezierCurveTo(108, 150, 112, 190, 134, 188); x.stroke(); });
    const stupas = [[L.syang.x + 70, L.syang.z - 60], [L.teng.x + 48, L.teng.z + 46], [L.namche.x + 60, L.namche.z + 150]].map(([x, z]) => { const g = new THREE.Group(), wh = mat(0xf2efe6), go = mat(0xd8a02a, { metalness: .85, roughness: .3 }); const a = (geo, m, y) => { const q = new THREE.Mesh(geo, m); q.position.y = y; q.castShadow = q.receiveShadow = true; g.add(q); }; a(new THREE.BoxGeometry(9, 2.4, 9), wh, .4); a(new THREE.BoxGeometry(7, 1, 7), wh, 2); a(new THREE.SphereGeometry(3.1, 32, 18, 0, TAU, 0, 1.6), wh, 2.5); a(new THREE.BoxGeometry(1.7, 1.5, 1.7), mat(0xffffff, { map: eye }), 6.2); a(new THREE.ConeGeometry(.8, 3, 20), go, 8.4); a(new THREE.SphereGeometry(.22, 12, 10), go, 10); g.position.set(x, R.heightAt(x, z), z); R.scene.add(g); return g.position.clone().add(new V3(0, 9.6, 0)); });
    const fg = new THREE.PlaneGeometry(.42, .5); fg.translate(0, -.25, 0); const fm = mat(0xffffff, { side: THREE.DoubleSide, roughness: .9 }), fl = inst(fg, fm, 1500), fc = [0x2457c5, 0xf4f1ea, 0xd42a20, 0x2e9a4a, 0xf2c230]; const string = (a, b) => { const n = Math.min(60, a.distanceTo(b) / .56 | 0), ry = Math.atan2(-(b.z - a.z), b.x - a.x); flags(a, b, n).forEach((p, i) => { if (fl.count < 1500) put(fl, p.x, p.y, p.z, ry, 1, 1, 1, fc[i % 5]); }); };
    stupas.forEach((p) => { for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + .3, x = p.x + Math.cos(a) * 19, z = p.z + Math.sin(a) * 19; string(p, new V3(x, R.heightAt(x, z) + 1.3, z)); } });
    { const c = L.ebc, m = new V3(c.x + 32, R.heightAt(c.x + 32, c.z + 22) + 7, c.z + 22); for (let i = 0; i < 7; i++) { const a = i * TAU / 7, x = m.x + Math.cos(a) * 17, z = m.z + Math.sin(a) * 17; string(m, new V3(x, R.heightAt(x, z) + .8, z)); } }
    // scattered seracs in the Icefall
    const ig = new THREE.IcosahedronGeometry(1, 1), ip = ig.attributes.position; for (let i = 0; i < ip.count; i++) { const v = new V3().fromBufferAttribute(ip, i), k = .72 + .5 * R.rnd(Math.round(v.x * 50), Math.round(v.y * 50) + Math.round(v.z * 50) * 7, 5); ip.setXYZ(i, v.x * k, v.y * k * 1.25, v.z * k); } const ig2 = ig; ig2.computeVertexNormals();
    const ser = inst(ig2, R.lit(new THREE.MeshPhysicalMaterial({ color: 0xdff0f6, roughness: .4, clearcoat: .4, clearcoatRoughness: .3, emissive: 0x3f7f96, emissiveIntensity: .55 })), 700); for (let i = 0; i < 700; i++) { const a = r() * TAU, d = Math.sqrt(r()), x = R.ice.x + Math.cos(a) * d * 820, z = R.ice.z + Math.sin(a) * d * 540, s = 2 + Math.pow(r(), 3) * 13; put(ser, x, R.heightAt(x, z) + s * .1, z, r() * TAU, s * (.6 + r() * .6), s, s * (.6 + r() * .6)); }
    for (const q of [body, roof, tents, fl, ser]) { q.instanceMatrix.needsUpdate = true; if (q.instanceColor) q.instanceColor.needsUpdate = true; }
    W.iceGeo = ig2; scatter();
  };

  // ---------- forest and boulders, refilled in cells around the camera ----------
  let layers = [];
  function scatter() {
    const parts = [], v = [], c = [], ix = []; const cone = (y, h, rad, n, k) => { const b = v.length / 3; v.push(0, y + h, 0); c.push(k * 1.3, k * 1.3, k * 1.3); for (let i = 0; i < n; i++) { const a = i / n * TAU + y, q = rad * (i % 2 ? 1 : .74); v.push(Math.cos(a) * q, y - (i % 2 ? .05 : 0), Math.sin(a) * q); c.push(k * .62, k * .62, k * .62); } for (let i = 0; i < n; i++) ix.push(b, b + 1 + (i + 1) % n, b + 1 + i); };
    cone(.12, .42, .24, 8, .8); cone(.36, .36, .175, 8, 1); cone(.6, .4, .11, 6, 1.2);
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); tg.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); tg.setIndex(ix); tg.computeVertexNormals();
    const trees = inst(tg, mat(0xffffff, { vertexColors: true, roughness: .95 }), 18 * 18 * 46), rocks = inst(W.iceGeo, mat(0xffffff, { roughness: .95, flatShading: true }), 14 * 14 * 22);
    layers = [{ m: trees, n: 18, cell: 210, k: 46, id: new Map(), f: (x, z, q, i) => { const y = R.heightAt(x, z), den = R.rnd(Math.floor(x / 90), Math.floor(z / 90), 21); if (y > 3980 + den * 120 || R.normalAt(x, z, 6).y < .68 || den < .22 || nearPad(x, z, 34)) return 0; const h = 8 + q * 11; col.setRGB(.030 + q * .03, .062 + q * .035, .026 + .01 * q); return [y - .8, h * .95, h, h * .95]; } },
      { m: rocks, n: 14, cell: 90, k: 22, id: new Map(), f: (x, z, q) => { const y = R.heightAt(x, z); if (R.isLake(x, z) || R.normalAt(x, z, 4).y < .6 || nearPad(x, z, 13)) return 0; const s = .25 + Math.pow(q, 7) * 3.6, sn = y > 5450 ? 1 : 0, ice = Math.hypot((x - R.ice.x) / R.ice.rx, (z - R.ice.z) / R.ice.rz) < 1, g = (.055 + q * .06) * (sn ? 1.7 : 1); if (ice || (sn && q < .72)) return 0; col.setRGB(g * 1.05, g, g * .93); return [y + s * .1, s * 1.2, s * .8, s]; } }];
    layers.forEach((l) => { l.slot = new Array(l.n * l.n).fill(''); l.m.count = l.n * l.n * l.k; l.m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(l.m.count * 3), 3); l.m.castShadow = true; });
  }
  function nearPad(x, z, d) { for (const f of R.flats) if (Math.hypot(x - f.x, z - f.z) < f.l + d) return true; return false; }
  const E = new THREE.Euler();
  W.scatterUpdate = function (p, all) {
    for (const l of layers) { const ci = Math.floor(p.x / l.cell), cj = Math.floor(p.z / l.cell), h = l.n >> 1; let budget = all ? 1e9 : 5, ch = false;
      for (let j = cj - h; j < cj + h && budget; j++) for (let i = ci - h; i < ci + h; i++) { const a = ((i % l.n) + l.n) % l.n, b = ((j % l.n) + l.n) % l.n, s = b * l.n + a, key = i + ',' + j; if (l.slot[s] === key) continue; l.slot[s] = key; ch = true;
        for (let k = 0; k < l.k; k++) { const x = (i + R.rnd(i, j * 91 + k, 31)) * l.cell, z = (j + R.rnd(i, j * 91 + k, 32)) * l.cell, q = R.rnd(i, j * 91 + k, 33), o = l.f(x, z, q), id = s * l.k + k; if (!o) M.makeScale(0, 0, 0); else { E.set((q - .5) * .12, q * 40, 0); M.compose(T.set(x, o[0], z), Q.setFromEuler(E), S.set(o[1], o[2], o[3])); l.m.setColorAt(id, col); } l.m.setMatrixAt(id, M); }
        if (!--budget) break; }
      if (ch) { l.m.instanceMatrix.needsUpdate = true; l.m.instanceColor.needsUpdate = true; } }
  };

  // ---------- snow, rotor wash, beacon ----------
  W.fx = new THREE.Scene(); let snow, wash;
  const common = { tD: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uC: { value: new V3() }, uT: { value: 0 } };
  W.makeFx = function () {
    const n = 5000, a = new Float32Array(n * 3), g = new THREE.BufferGeometry(); for (let i = 0; i < n * 3; i++) a[i] = Math.random(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    snow = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: Object.assign({ uOff: { value: new V3() }, uA: { value: 0 }, uCol: { value: new THREE.Color() } }, common), vertexShader: 'uniform vec3 uC, uOff; uniform vec2 uRes; varying float vA; varying float vZ; void main(){ vec3 b = vec3(46., 34., 46.); vec3 p = mod(position * b + uOff - uC, b) - b * .5 + uC; vec4 m = viewMatrix * vec4(p, 1.); float d = -m.z; vZ = d; vA = smoothstep(.6, 2.5, d) * (1. - smoothstep(15., 23., d)); gl_Position = projectionMatrix * m; gl_PointSize = clamp((.018 + .03 * fract(position.x * 91.)) * uRes.y / d, 1.2, 26.); }',
      fragmentShader: 'uniform float uA; uniform vec3 uCol; uniform highp sampler2D tD; uniform vec2 uRes; varying float vA; varying float vZ; void main(){ float z = texture2D(tD, gl_FragCoord.xy / uRes).r; float d = 2.*1.2*80000./(80001.2-(2.*z-1.)*79998.8); if (d < vZ) discard; float r = length(gl_PointCoord - .5); gl_FragColor = vec4(uCol, smoothstep(.5, .12, r) * vA * uA); }' }));
    const k = 520, s = new Float32Array(k * 3); for (let i = 0; i < k * 3; i++) s[i] = Math.random(); const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(s, 3));
    wash = new THREE.Points(h, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: Object.assign({ uG: { value: new V3() }, uA: { value: 0 }, uCol: { value: new THREE.Color() } }, common), vertexShader: 'uniform vec3 uG; uniform float uT; uniform vec2 uRes; varying float vA; varying float vZ; void main(){ float l = fract(uT * (.32 + position.z * .25) + position.x), a = position.y * 6.2832 + l * .7; float r = 3. + l * 23.; vec3 p = uG + vec3(cos(a) * r, .4 + pow(l, 2.) * 6.5 * position.z + sin(l * 9. + a) * .5, sin(a) * r); vec4 m = viewMatrix * vec4(p, 1.); vZ = -m.z; vA = smoothstep(0., .12, l) * (1. - l) * smoothstep(3., 9., vZ); gl_Position = projectionMatrix * m; gl_PointSize = clamp((2.2 + l * 6.) * uRes.y / vZ, 2., 420.); }',
      fragmentShader: 'uniform float uA; uniform vec3 uCol; uniform highp sampler2D tD; uniform vec2 uRes; varying float vA; varying float vZ; void main(){ float z = texture2D(tD, gl_FragCoord.xy / uRes).r; float d = 2.*1.2*80000./(80001.2-(2.*z-1.)*79998.8); float s = clamp((d - vZ) / 1.6, 0., 1.); vec2 q = gl_PointCoord - .5; float r = length(q); float n = .75 + .25 * sin(q.x * 21. + vZ) * sin(q.y * 17.); gl_FragColor = vec4(uCol, smoothstep(.5, .0, r) * n * vA * uA * s); }' }));
    snow.frustumCulled = wash.frustumCulled = false; W.fx.add(wash, snow);
  };
  const off = new V3();
  W.fxUpdate = function (dt, cam, o) { // o: wind vec, snow 0..1, ground point, wash strength, snowy ground, sun visibility
    common.tD.value = R.depthTex(); R.ren.getDrawingBufferSize(common.uRes.value); common.uC.value.copy(cam.position); common.uT.value += dt;
    off.x += o.wind.x * dt; off.z += o.wind.z * dt; off.y -= 1.6 * dt; snow.material.uniforms.uOff.value.copy(off); const u = R.U, lit = new THREE.Color().copy(u.uAmb.value).multiplyScalar(.9).add(new THREE.Color().copy(u.uSunC.value).multiplyScalar(.32 * o.vis));
    snow.material.uniforms.uA.value = o.snow; snow.visible = o.snow > .01; snow.material.uniforms.uCol.value.copy(lit); wash.visible = o.wash > .01; wash.material.uniforms.uA.value = o.wash * .34; wash.material.uniforms.uG.value.copy(o.ground); wash.material.uniforms.uCol.value.copy(lit).multiply(o.snowy ? new THREE.Color(.95, .97, 1) : new THREE.Color(.42, .35, .27));
  };
})();
