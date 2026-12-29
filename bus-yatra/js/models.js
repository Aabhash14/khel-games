// Bus Yatra models: a small geometry kit that merges many shaped parts into one mesh per PBR material,
// and the bus, traffic, houses, people, trees and roadside pieces built with it.
(function () {
  const BY = window.BY, GX = BY.GX, T = THREE, PI = Math.PI;
  const MD = BY.MD = {};
  const rand = (a) => a[(Math.random() * a.length) | 0];
  const col = new T.Color(), e3 = new T.Euler(), q4 = new T.Quaternion(), p3 = new T.Vector3(), s3 = new T.Vector3(), m4 = new T.Matrix4();
  // metres covered by one texture tile, per material
  const TILE = { paint: 2.2, carPaint: 2.2, metal: 0.9, plaster: 3.4, wood: 1.2, bark: 1.1, tin: 1.6, fabric: 0.3, rubber: 0.5, masonry: 2.6, rock: 2.4 };

  // ---------- kit ----------
  function Kit() { this.parts = {}; this.base = new T.Matrix4(); }
  // o: r [x,y,z] rotation, s [x,y,z] scale, c colour, uv true keeps the geometry's own UVs
  Kit.prototype.add = function (mat, geo, x, y, z, o) {
    o = o || {}; const g = geo.index ? geo.toNonIndexed() : geo.clone();
    e3.set(...(o.r || [0, 0, 0])); m4.compose(p3.set(x || 0, y || 0, z || 0), q4.setFromEuler(e3), s3.set(...(o.s || [1, 1, 1]))); g.applyMatrix4(m4);
    const P = g.attributes.position, N = g.attributes.normal, n = P.count;
    if (!o.uv || !g.attributes.uv) {
      const k = 1 / (TILE[mat] || 1), uv = new Float32Array(n * 2);
      for (let i = 0; i < n; i += 3) { // one projection axis per triangle, so no stretched faces
        const ax = Math.abs(N.getX(i) + N.getX(i + 1) + N.getX(i + 2)), ay = Math.abs(N.getY(i) + N.getY(i + 1) + N.getY(i + 2)), az = Math.abs(N.getZ(i) + N.getZ(i + 1) + N.getZ(i + 2));
        for (let j = i; j < i + 3; j++) { const a = ax >= ay && ax >= az ? P.getZ(j) : P.getX(j), b = ay > ax && ay > az ? P.getZ(j) : P.getY(j); uv[j * 2] = a * k; uv[j * 2 + 1] = b * k; }
      }
      g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    }
    col.setHex(o.c === undefined ? 0xffffff : o.c); const c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
    g.setAttribute('color', new T.BufferAttribute(c, 3)); g.applyMatrix4(this.base);
    (this.parts[mat] = this.parts[mat] || []).push(g); return this;
  };
  Kit.prototype.build = function (grp, noShadow) {
    grp = grp || new T.Group();
    for (const k in this.parts) {
      const list = this.parts[k]; let n = 0; list.forEach((g) => (n += g.attributes.position.count)); const out = new T.BufferGeometry();
      for (const [name, sz] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) { const a = new Float32Array(n * sz); let o = 0; list.forEach((g) => { a.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }); out.setAttribute(name, new T.BufferAttribute(a, sz)); }
      const m = new T.Mesh(out, GX.mat[k] || MD.extra[k]); m.userData.k = k; const glow = m.material.isMeshBasicMaterial; m.castShadow = !noShadow && !glow && k !== 'busGlass'; m.receiveShadow = !glow; if (k === 'busGlass') m.renderOrder = 8; grp.add(m);
    }
    this.parts = {}; return grp;
  };
  Kit.prototype.stamp = function (src) { // copy finished parts of another kit through this kit's base matrix
    for (const k in src.parts) for (const g of src.parts[k]) (this.parts[k] = this.parts[k] || []).push(g.clone().applyMatrix4(this.base)); return this;
  };
  Kit.prototype.pack = function () { // merge parts per material but keep them as a kit
    const g = this.build(); g.children.forEach((m) => { this.parts[m.userData.k] = [m.geometry]; }); return this;
  };
  MD.Kit = Kit; MD.extra = {};

  // ---------- shapes ----------
  const B = (w, h, d) => new T.BoxGeometry(w, h, d);
  const C = (a, b, h, n) => new T.CylinderGeometry(a, b, h, n || 10);
  const S = (r, a, b) => new T.SphereGeometry(r, a || 10, b || 8);
  function RB(w, h, d, r, s) { // box with rounded edges
    s = s || 2; const n = 2 * s + 1, g = new T.BoxGeometry(1, 1, 1, n, n, n), P = g.attributes.position, N = g.attributes.normal, H = [w / 2, h / 2, d / 2]; r = Math.min(r, H[0], H[1], H[2]);
    const at = (u, hf) => { const k = Math.round((u + 0.5) * n); return k <= s ? -hf + r * k / s : hf - r * (n - k) / s; };
    const v = new T.Vector3(), c = new T.Vector3();
    for (let i = 0; i < P.count; i++) {
      v.set(at(P.getX(i), H[0]), at(P.getY(i), H[1]), at(P.getZ(i), H[2])); c.set(Math.max(-H[0] + r, Math.min(H[0] - r, v.x)), Math.max(-H[1] + r, Math.min(H[1] - r, v.y)), Math.max(-H[2] + r, Math.min(H[2] - r, v.z)));
      v.sub(c).normalize(); N.setXYZ(i, v.x, v.y, v.z); P.setXYZ(i, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r);
    } return g;
  }
  function tube(pts, r, seg, n) { return new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), seg || 10, r, n || 6); }
  const rod = (a, b, r, n) => new T.TubeGeometry(new T.LineCurve3(new T.Vector3(...a), new T.Vector3(...b)), 1, r, n || 6);
  // side profile in (z, y) extruded across x, for car and bike bodies
  function slab(pts, w, bev) {
    const sh = new T.Shape(); pts.forEach((p, i) => (i ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1])));
    const g = new T.ExtrudeGeometry(sh, { depth: w - bev * 2, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 3, curveSegments: 8 });
    g.translate(0, 0, -w / 2 + bev); g.rotateY(-PI / 2); return g; // z stays forward after the turn
  }
  function bow(w, h, bulge, nx) { const g = new T.PlaneGeometry(w, h, nx || 14, 1), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i) / (w / 2); P.setZ(i, bulge * (1 - x * x)); } g.computeVertexNormals(); return g; }
  function lathe(pts, n) { const g = new T.LatheGeometry(pts.map((p) => new T.Vector2(p[0], p[1])), n || 24); g.rotateZ(-PI / 2); return g; } // axis along x
  Object.assign(MD, { B, C, S, RB, tube, rod, slab });

  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; }
  MD.canvasTex = canvasTex;
  const printed = (map, o) => new T.MeshStandardMaterial(Object.assign({ map, roughness: 0.55, vertexColors: true }, o));

  // ---------- wheels ----------
  // axle along x; twin = double rear tyres
  function wheel(k, x, y, z, R, W, side, twin) {
    const rw = R * 0.6, t = (o) => lathe([[rw, -W / 2], [R * 0.93, -W / 2], [R * 0.985, -W * 0.42], [R, -W * 0.3], [R, W * 0.3], [R * 0.985, W * 0.42], [R * 0.93, W / 2], [rw, W / 2]], 26).translate(o, 0, 0);
    k.add('rubber', t(0), x, y, z, { c: 0x17171a }); if (twin) k.add('rubber', t(-side * (W + 0.05)), x, y, z, { c: 0x17171a });
    const f = side; // outward
    k.add('metal', lathe(f > 0 ? [[0.001, W * 0.12], [rw * 0.34, W * 0.14], [rw * 0.46, W * 0.02], [rw * 0.84, -W * 0.08], [rw * 0.93, W * 0.44], [rw * 1.04, W * 0.5]].reverse() : [[0.001, -W * 0.12], [rw * 0.34, -W * 0.14], [rw * 0.46, -W * 0.02], [rw * 0.84, W * 0.08], [rw * 0.93, -W * 0.44], [rw * 1.04, -W * 0.5]], 22), x, y, z, { c: 0xb9b4a6 });
    k.add('metal', C(rw * 0.26, rw * 0.3, W * 0.36, 10).rotateZ(-f * PI / 2), x + f * W * 0.24, y, z, { c: 0xd42a20 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; k.add('metal', C(R * 0.045, R * 0.045, 0.06, 6).rotateZ(PI / 2), x + f * W * 0.06, y + Math.cos(a) * rw * 0.6, z + Math.sin(a) * rw * 0.6, { c: 0xdddddd }); }
  }
  function lampUnit(k, x, y, z, r, back) { // bezel, reflector and lens
    k.add('chrome', new T.TorusGeometry(r * 1.08, r * 0.16, 6, 18), x, y, z, {}); k.add(back ? 'tail' : 'lamp', S(r, 14, 6), x, y, z, { s: [1, 1, 0.32] });
  }

  // ---------- the bus ----------
  const L = 11, W = 2.5, Y0 = 0.52, YS = 2.95; // skirt bottom and top of the side wall
  const WINY = [1.86, 2.76];
  function livery() {
    const red = (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f6efe0'); g.addColorStop(0.44, '#f3ead8'); g.addColorStop(0.445, '#d42a20'); g.addColorStop(0.8, '#b81a1c'); g.addColorStop(1, '#7c1015'); c.fillStyle = g; c.fillRect(0, 0, w, h); };
    const dust = (c, w, h) => { const g = c.createLinearGradient(0, h * 0.72, 0, h); g.addColorStop(0, 'rgba(120,96,66,0)'); g.addColorStop(1, 'rgba(120,96,66,.6)'); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(116,92,64,${Math.random() * 0.12})`; const y = h - Math.pow(Math.random(), 2) * h * 0.4; c.beginPath(); c.arc(Math.random() * w, y, 1 + Math.random() * 7, 0, 7); c.fill(); } };
    const flower = (c, x, y, r, a, b) => { c.fillStyle = a; for (let i = 0; i < 8; i++) { const t = i * PI / 4; c.beginPath(); c.ellipse(x + Math.cos(t) * r * 0.6, y + Math.sin(t) * r * 0.6, r * 0.45, r * 0.22, t, 0, 7); c.fill(); } c.fillStyle = b; c.beginPath(); c.arc(x, y, r * 0.3, 0, 7); c.fill(); };
    const teeth = (c, w, y, s, a, b) => { for (let x = 0, i = 0; x < w; x += s, i++) { c.fillStyle = i & 1 ? a : b; c.beginPath(); c.moveTo(x, y); c.lineTo(x + s / 2, y - s * 0.55); c.lineTo(x + s, y); c.fill(); c.fillStyle = '#fff6e0'; c.beginPath(); c.arc(x + s / 2, y - s * 0.18, s * 0.07, 0, 7); c.fill(); } };
    const side = canvasTex(2048, 512, (c, w, h) => {
      red(c, w, h);
      c.fillStyle = '#c9211b'; c.font = '800 29px Mukta, sans-serif'; c.textAlign = 'center'; c.fillText('काठमाडौँ  ⇄  पोखरा  ⇄  बुटवल   ·   शुभ यात्रा   ·   काठमाडौँ  ⇄  पोखरा  ⇄  बुटवल', w / 2, 31);
      c.fillStyle = '#f2c230'; c.fillRect(0, 236, w, 9); c.fillStyle = '#17459e'; c.fillRect(0, 245, w, 26); teeth(c, w, 271, 32, '#f2c230', '#2e9a4a'); c.fillStyle = '#f2c230'; c.fillRect(0, 271, w, 5);
      // the Himal in silhouette behind the name
      c.fillStyle = 'rgba(255,236,206,.20)'; c.beginPath(); c.moveTo(0, 420); [[90, 350], [170, 385], [300, 306], [380, 360], [470, 322], [600, 390], [760, 300], [860, 372], [1000, 290], [1110, 366], [1250, 312], [1370, 384], [1520, 296], [1640, 370], [1760, 318], [1900, 386], [2048, 330]].forEach((p) => c.lineTo(p[0], p[1])); c.lineTo(w, 420); c.fill();
      c.lineJoin = 'round'; c.font = '800 76px Mukta, sans-serif'; c.strokeStyle = '#4a070b'; c.lineWidth = 13; c.strokeText('हिमाली यातायात', w * 0.395, 372); c.fillStyle = '#ffd23f'; c.fillText('हिमाली यातायात', w * 0.395, 372); // between the wheel arches
      c.font = '800 48px Mukta, sans-serif'; c.lineWidth = 10; c.strokeText('HIMALI YATAYAT', w * 0.632, 366); c.fillStyle = '#fff6e0'; c.fillText('HIMALI YATAYAT', w * 0.632, 366);
      [[90, 330], [1950, 330]].forEach((p) => flower(c, p[0], p[1], 42, '#f2c230', '#2e9a4a')); [[190, 395], [1850, 395]].forEach((p) => flower(c, p[0], p[1], 22, '#ff9ab8', '#fff6e0'));
      c.fillStyle = '#f2c230'; c.fillRect(0, 424, w, 5); c.strokeStyle = 'rgba(40,4,6,.45)'; c.lineWidth = 2; for (let x = 128; x < w; x += 186) { c.beginPath(); c.moveTo(x, 276); c.lineTo(x, h); c.stroke(); for (let y = 286; y < h; y += 26) { c.fillStyle = 'rgba(40,4,6,.4)'; c.fillRect(x - 6, y, 3, 3); } }
      dust(c, w, h);
    });
    const front = canvasTex(1024, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#dc2f22'); g.addColorStop(1, '#8d1217'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = '#f2c230'; c.fillRect(0, 10, w, 12); c.fillStyle = '#17459e'; c.fillRect(0, 22, w, 42); teeth(c, w, 64, 44, '#f2c230', '#2e9a4a'); c.fillStyle = '#f2c230'; c.fillRect(0, 64, w, 6);
      flower(c, 330, 128, 38, '#f2c230', '#2e9a4a'); flower(c, w - 330, 128, 38, '#f2c230', '#2e9a4a');
      c.textAlign = 'center'; c.font = '800 60px Mukta, sans-serif'; c.lineWidth = 9; c.strokeStyle = '#4a070b'; c.strokeText('हिमाली', w / 2, 146); c.fillStyle = '#fff6e0'; c.fillText('हिमाली', w / 2, 146); dust(c, w, h);
    });
    const rear = canvasTex(1024, 1024, (c, w, h) => {
      red(c, w, h); teeth(c, w, 480, 44, '#f2c230', '#2e9a4a'); c.fillStyle = '#f2c230'; c.fillRect(0, 480, w, 8); c.textAlign = 'center'; c.lineJoin = 'round';
      c.font = '800 92px Mukta, sans-serif'; c.lineWidth = 14; c.strokeStyle = '#4a070b'; c.strokeText('हर्न दिनुहोस्', w / 2, 600); c.fillStyle = '#ffd23f'; c.fillText('हर्न दिनुहोस्', w / 2, 600);
      c.font = '800 54px Mukta, sans-serif'; c.fillStyle = '#fff6e0'; c.fillText('फेरि भेटौँला · SEE YOU', w / 2, 690); flower(c, 160, 610, 54, '#ff9ab8', '#fff6e0'); flower(c, w - 160, 610, 54, '#ff9ab8', '#fff6e0'); dust(c, w, h);
    });
    const plate = canvasTex(256, 80, (c, w, h) => { c.fillStyle = '#e9e6dc'; c.fillRect(0, 0, w, h); c.strokeStyle = '#1a1a1a'; c.lineWidth = 5; c.strokeRect(5, 5, w - 10, h - 10); c.fillStyle = '#b3151a'; c.font = '800 44px Mukta, sans-serif'; c.textAlign = 'center'; c.fillText('बा २ ख ४२०७', w / 2, 56); });
    const board = canvasTex(1024, 128, (c, w, h) => { c.fillStyle = '#17459e'; c.fillRect(0, 0, w, h); c.strokeStyle = '#f2c230'; c.lineWidth = 8; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = '#ffe9a8'; c.textAlign = 'center'; c.font = '800 74px Mukta, sans-serif'; c.fillText('काठमाडौँ · POKHARA · पोखरा', w / 2, 90); });
    const paint = (map) => new T.MeshPhysicalMaterial({ map, vertexColors: true, roughness: 0.45, metalness: 0.08, clearcoat: 1, clearcoatRoughness: 0.1 });
    Object.assign(MD.extra, { busSide: paint(side), busFront: paint(front), busRear: paint(rear), plate: printed(plate), board: printed(board, { emissive: 0xffffff, emissiveMap: board, emissiveIntensity: 0.25 }) });
  }
  function sideWall(sx) {
    const sh = new T.Shape(), arch = 0.66, zf = 2.9, zr = -3.2;
    sh.moveTo(-L / 2, Y0); for (const zc of [zr, zf]) { sh.lineTo(zc - arch, Y0); sh.absarc(zc, 0.52, arch, PI, 0, true); }
    sh.lineTo(L / 2, Y0); sh.lineTo(L / 2, YS); sh.lineTo(-L / 2, YS); sh.lineTo(-L / 2, Y0);
    const hole = (a, b, c, d) => { const r = 0.07, p = new T.Path(); p.moveTo(a + r, c); p.lineTo(b - r, c); p.quadraticCurveTo(b, c, b, c + r); p.lineTo(b, d - r); p.quadraticCurveTo(b, d, b - r, d); p.lineTo(a + r, d); p.quadraticCurveTo(a, d, a, d - r); p.lineTo(a, c + r); p.quadraticCurveTo(a, c, a + r, c); sh.holes.push(p); };
    for (let k = 0; k < 8; k++) hole(-5.15 + k * 1.09, -5.15 + k * 1.09 + 0.99, WINY[0], WINY[1]);
    if (sx > 0) hole(3.72, 4.68, 0.78, 2.84); else hole(3.75, 5.15, 1.72, 2.76);
    const g = new T.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false, curveSegments: 14 }), P = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < P.count; i++) { const z = P.getX(i), y = P.getY(i), e = P.getZ(i); P.setXYZ(i, sx * (W / 2 - 0.05 + e), y, z); uv.setXY(i, sx < 0 ? (z + L / 2) / L : (L / 2 - z) / L, (y - Y0) / (YS - Y0)); }
    if (sx > 0) for (let i = 0; i < P.count; i += 3) for (const a of [P, uv]) { const sz = a.itemSize; for (let j = 0; j < sz; j++) { const t = a.array[(i + 1) * sz + j]; a.array[(i + 1) * sz + j] = a.array[(i + 2) * sz + j]; a.array[(i + 2) * sz + j] = t; } }
    g.computeVertexNormals(); for (let i = 0; i < P.count; i++) if (g.attributes.normal.getX(i) * sx < 0.5) uv.setXY(i, 0.5, 0.75); // plain cream inside and around the openings
    return g;
  }
  function roofShell() { // rounded cross-section swept along the bus
    const pts = []; for (let i = 0; i <= 6; i++) { const a = i / 6 * PI / 2; pts.push([W / 2 - 0.42 + Math.cos(a) * 0.42, YS + Math.sin(a) * 0.34]); } for (let i = 1; i <= 8; i++) { const t = i / 8; pts.push([(W / 2 - 0.42) * (1 - 2 * t), YS + 0.34 + Math.sin(t * PI) * 0.07]); } for (let i = 1; i <= 6; i++) { const a = PI / 2 + i / 6 * PI / 2; pts.push([-(W / 2 - 0.42) + Math.cos(a) * 0.42, YS + Math.sin(a) * 0.34]); }
    const pos = [], idx = [], n = pts.length; for (const z of [-L / 2, 0, L / 2]) pts.forEach((p) => pos.push(p[0], p[1], z)); for (let r = 0; r < 2; r++) for (let i = 0; i < n - 1; i++) { const a = r * n + i, b = a + n; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    if (g.attributes.normal.getY(9) < 0) { idx.reverse(); g.setIndex(idx); g.computeVertexNormals(); }
    const sh = new T.Shape(); pts.forEach((p, i) => (i ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1]))); return [g, new T.ShapeGeometry(sh)];
  }
  BY.makeBus = function () {
    if (!MD.extra.busSide) livery();
    const g = new T.Group(), k = new Kit(), F = L / 2, U = g.userData; U.L = L;
    const cream = 0xf3ead8, red = 0xc0201d, dark = 0x1d1d20;
    // shell
    k.add('busSide', sideWall(1), 0, 0, 0, { uv: true }).add('busSide', sideWall(-1), 0, 0, 0, { uv: true });
    const [roof, cap] = roofShell(); k.add('carPaint', roof, 0, 0, 0, { c: cream }).add('carPaint', cap, 0, 0, F, { c: cream }).add('carPaint', cap, 0, 0, -F, { r: [0, PI, 0], c: cream });
    k.add('busFront', bow(W, 1.22, 0.13), 0, Y0 + 0.61, F, { uv: true }).add('busRear', new T.PlaneGeometry(W, YS - Y0), 0, (YS + Y0) / 2, -F, { r: [0, PI, 0], uv: true });
    k.add('glass', bow(W - 0.24, 1.05, 0.12), 0, 2.32, F + 0.005); // windscreen
    for (const x of [-1, 1]) { k.add('carPaint', RB(0.14, 1.26, 0.14, 0.05), x * (W / 2 - 0.07), 2.34, F - 0.02, { c: cream }); k.add('rubber', B(0.03, 1.05, 0.03), x * (W / 2 - 0.135), 2.32, F + 0.03, { c: dark }); }
    k.add('rubber', bow(W - 0.2, 0.05, 0.135), 0, 1.79, F + 0.008, { c: dark }); k.add('rubber', B(0.045, 1.05, 0.03), 0, 2.32, F + 0.125, { c: dark }); // split screen
    k.add('carPaint', RB(W + 0.02, 0.3, 0.42, 0.1), 0, 2.99, F + 0.06, { c: red }); k.add('board', new T.PlaneGeometry(1.9, 0.23), 0, 3.0, F + 0.275, { uv: true });
    k.add('tin', B(W - 0.05, 0.02, 0.36), 0, 2.86, F + 0.26, { r: [0.35, 0, 0], c: 0xf2c230 }); // sun visor
    // rear window, ladder, door seams
    k.add('glass', RB(1.5, 0.7, 0.05, 0.03), 0, 2.32, -F - 0.01); k.add('chrome', RB(1.62, 0.82, 0.03, 0.015), 0, 2.32, -F - 0.005, { c: 0xcccccc });
    for (const x of [0.72, 1.06]) k.add('metal', rod([x, 0.95, -F - 0.12], [x, 3.55, -F - 0.12], 0.022), 0, 0, 0, { c: 0xd8d8d8 }); for (let i = 0; i < 8; i++) k.add('metal', rod([0.72, 1.1 + i * 0.32, -F - 0.12], [1.06, 1.1 + i * 0.32, -F - 0.12], 0.016), 0, 0, 0, { c: 0xd8d8d8 });
    // windows: tinted glass, sliding rails, top curtains
    for (const s of [-1, 1]) {
      k.add('busGlass', new T.PlaneGeometry(8.75, 0.94), s * (W / 2 - 0.035), 2.31, -0.82, { r: [0, s * PI / 2, 0] }); if (s < 0) k.add('busGlass', new T.PlaneGeometry(1.4, 1.04), s * (W / 2 - 0.035), 2.24, 4.45, { r: [0, s * PI / 2, 0] });
      for (let i = 0; i < 8; i++) { const z = -5.15 + i * 1.09 + 0.495; k.add('chrome', B(0.025, 0.9, 0.025), s * (W / 2 - 0.02), 2.31, z, { c: 0xd0d0d0 }); k.add('chrome', B(0.02, 0.02, 0.98), s * (W / 2 - 0.018), 2.56, z, { c: 0xd0d0d0 }); k.add('fabric', B(0.02, 0.2, 0.96), s * (W / 2 - 0.09), 2.67, z, { c: i & 1 ? 0xb8322b : 0xe0a92c }); }
      k.add('chrome', B(0.025, 0.04, L - 0.3), s * (W / 2 + 0.012), 1.8, 0, { c: 0xe8e8e8 }); k.add('chrome', B(0.025, 0.03, L - 0.3), s * (W / 2 + 0.012), 0.98 - 0.05, 0, { s: [1, 1, 0.38], c: 0xe8e8e8 });
      k.add('metal', RB(0.05, 0.3, 1.5, 0.02), s * (W / 2 + 0.005), 0.72, -1.1, { c: 0x8d1217 }); k.add('chrome', B(0.03, 0.05, 0.14), s * (W / 2 + 0.035), 0.78, -1.1, {});
      for (const zc of [2.9, -3.2]) { k.add('rubber', new T.TorusGeometry(0.665, 0.035, 6, 20, PI).rotateY(PI / 2), s * (W / 2), 0.52, zc, { c: dark }); k.add('rubber', B(0.5, 0.42, 0.02), s * 0.98, 0.45, zc - 0.74, { c: dark }); k.add('metal', new T.CylinderGeometry(0.7, 0.7, 0.62, 16, 1, true, 0, PI).rotateZ(PI / 2).scale(-1, 1, 1), s * 0.92, 0.52, zc, { c: 0x141416 }); }
      // tassels along the gutter
      for (let i = 0; i < 40; i++) { const z = -F + 0.25 + i * 0.27, c = [0xf2c230, 0xd42a20, 0x2e9a4a, 0x2457c5][i % 4]; k.add('fabric', C(0.012, 0.04, 0.16, 5), s * (W / 2 + 0.035), YS - 0.06, z, { c }); } k.add('chrome', B(0.05, 0.035, L), s * (W / 2 + 0.02), YS + 0.02, 0, { c: 0xe2e2e2 });
      // mirrors
      k.add('metal', tube([[s * 1.2, 2.72, F], [s * 1.42, 2.76, F + 0.3], [s * 1.48, 2.62, F + 0.42]], 0.02), 0, 0, 0, { c: dark }); k.add('rubber', RB(0.22, 0.42, 0.09, 0.04), s * 1.48, 2.36, F + 0.42, { c: dark }); k.add('chrome', B(0.17, 0.36, 0.01), s * 1.48, 2.36, F + 0.372, {});
      // lamps front and rear
      k.add('metal', RB(0.52, 0.34, 0.1, 0.05), s * 0.86, 1.13, F + 0.06, { c: 0x2a2a2d }); lampUnit(k, s * 0.76, 1.13, F + 0.125, 0.115); lampUnit(k, s * 1.0, 1.13, F + 0.1, 0.085); k.add('amber', RB(0.16, 0.1, 0.05, 0.02), s * 1.08, 0.9, F + 0.06, {});
      k.add('chrome', RB(0.3, 0.62, 0.05, 0.02), s * 1.02, 1.28, -F - 0.02, { c: 0xcccccc }); k.add('amber', RB(0.2, 0.14, 0.05, 0.02), s * 1.02, 1.48, -F - 0.05, {});
      for (let i = 0; i < 5; i++) k.add('amber', S(0.035, 8, 6), s * (W / 2 + 0.03), 1.74, -4.6 + i * 2.1, {});
      k.add('metal', tube([[s * 0.14, 1.85, F + 0.16], [s * 0.5, 1.87, F + 0.145], [s * 0.98, 1.92, F + 0.07]], 0.012), 0, 0, 0, { c: dark }); // wiper
      k.add('chrome', new T.CylinderGeometry(0.03, 0.11, 0.42, 12, 1, true).rotateX(-PI / 2), s * 0.42, 3.24, F + 0.2, { c: 0xf0d070 }); // air horns
    }
    // grille, bumper, plates
    k.add('metal', RB(1.0, 0.36, 0.06, 0.03), 0, 0.98, F + 0.13, { c: 0x202024 }); for (let i = 0; i < 6; i++) k.add('chrome', RB(0.94, 0.024, 0.05, 0.01), 0, 0.85 + i * 0.053, F + 0.16, {});
    k.add('chrome', new T.TorusGeometry(0.1, 0.016, 6, 20), 0, 1.32, F + 0.14, {}); k.add('chrome', bow(W + 0.12, 0.27, 0.16), 0, 0.62, F + 0.13, {}); k.add('chrome', RB(W + 0.12, 0.25, 0.22, 0.07), 0, 0.62, F + 0.06, {}); k.add('chrome', RB(W + 0.08, 0.24, 0.18, 0.06), 0, 0.64, -F - 0.08, {});
    k.add('plate', new T.PlaneGeometry(0.62, 0.19), 0, 0.63, F + 0.297, { uv: true }); k.add('plate', new T.PlaneGeometry(0.62, 0.19), 0, 0.64, -F - 0.175, { r: [0, PI, 0], uv: true });
    // underbody
    k.add('metal', B(W - 0.3, 0.14, L - 0.5), 0, 0.58, 0, { c: 0x1a1a1c }); for (const z of [2.9, -3.2]) k.add('metal', C(0.08, 0.08, 1.9, 8), 0, 0.5, z, { r: [0, 0, PI / 2], c: 0x2a2a2c }); k.add('metal', S(0.24, 12, 8), 0, 0.5, -3.2, { c: 0x2a2a2c }); k.add('metal', C(0.05, 0.05, 1.2, 8), -0.85, 0.42, -4.9, { r: [PI / 2, 0, 0], c: 0x6b5a48 });
    // roof rack with lashed luggage
    const ry = 3.62; for (const x of [-1, 1]) { k.add('metal', rod([x, ry, -4.6], [x, ry, 2.6], 0.024), 0, 0, 0, { c: 0xe6c04a }); k.add('metal', rod([x, ry - 0.22, -4.6], [x, ry - 0.22, 2.6], 0.02), 0, 0, 0, { c: 0xe6c04a }); for (let i = 0; i <= 8; i++) k.add('metal', rod([x, YS + 0.28, -4.6 + i * 0.9], [x, ry, -4.6 + i * 0.9], 0.016), 0, 0, 0, { c: 0xe6c04a }); }
    for (let i = 0; i <= 12; i++) k.add('metal', rod([-1, ry - 0.21, -4.6 + i * 0.6], [1, ry - 0.21, -4.6 + i * 0.6], 0.016), 0, 0, 0, { c: 0xe6c04a });
    const bags = [0x2457c5, 0x7a5430, 0xc9943a, 0x2e7a44, 0x7e2a52, 0x3a3f48, 0xb8462b, 0x587a8c]; for (let i = 0; i < 16; i++) { const z = -4.3 + (i >> 1) * 0.84, x = (i & 1 ? 0.45 : -0.45) + (Math.random() - 0.5) * 0.1, h = 0.32 + Math.random() * 0.28; k.add('fabric', RB(0.7 + Math.random() * 0.16, h, 0.62 + Math.random() * 0.14, 0.1, 3), x, ry - 0.19 + h / 2, z, { r: [0, (Math.random() - 0.5) * 0.4, 0], c: bags[i % 8] }); if (i % 3 === 0) k.add('rubber', B(0.05, h + 0.03, 0.7), x, ry - 0.19 + h / 2, z, { c: 0x2a2018 }); }
    k.add('fabric', C(0.17, 0.17, 1.7, 12), 0, ry + 0.5, -2.4, { r: [0, 0, PI / 2], c: 0xd9c9a0 }); for (const x of [-0.5, 0.5]) k.add('rubber', C(0.175, 0.175, 0.05, 12), x, ry + 0.5, -2.4, { r: [0, 0, PI / 2], c: 0x5a3a20 });
    k.add('rubber', lathe([[0.3, -0.1], [0.5, -0.12], [0.52, 0], [0.5, 0.12], [0.3, 0.1]], 22).rotateZ(PI / 2), 0, ry - 0.05, 2.05, { c: 0x1a1a1c });
    // interior: floor, seats, some passengers
    k.add('wood', B(W - 0.16, 0.06, L - 0.3), 0, 0.98, 0, { c: 0x5c4a3c }); k.add('fabric', B(W - 0.14, 0.03, L - 0.4), 0, YS + 0.1, 0, { c: 0xb8a98c });
    for (let r = 0; r < 8; r++) for (const x of [-0.74, 0.74]) { const z = -4.85 + r * 1.02; k.add('fabric', RB(0.84, 0.14, 0.46, 0.05), x, 1.42, z, { c: 0x23508c }); k.add('fabric', RB(0.84, 0.78, 0.12, 0.05), x, 1.8, z - 0.26, { r: [-0.12, 0, 0], c: 0x23508c }); k.add('fabric', RB(0.8, 0.16, 0.14, 0.04), x, 2.13, z - 0.3, { c: 0xe6ddc8 }); for (const o of [-0.2, 0.2]) if (Math.random() < 0.55) { k.add('fabric', RB(0.36, 0.56, 0.24, 0.1), x + o, 1.76, z - 0.06, { c: rand(CLOTH) }); k.add('skin', S(0.115, 10, 8), x + o, 2.18, z - 0.05, { s: [0.92, 1.12, 1], c: rand(SKIN) }); k.add('fabric', S(0.12, 10, 6), x + o, 2.22, z - 0.08, { s: [0.96, 1, 1], c: 0x15110f }); } }
    k.build(g);
    // tail lamps have their own material so braking can light them
    const tm = new T.MeshBasicMaterial({ fog: false }); U.tail = tm; for (const x of [-1.02, 1.02]) for (const y of [1.14, 1.3]) { const m = new T.Mesh(S(0.085, 12, 6), tm); m.scale.z = 0.35; m.position.set(x, y, -F - 0.05); g.add(m); }
    // sliding door: frame, two panes, handle
    const door = new T.Group(), dk = new Kit(); dk.add('carPaint', B(0.045, 0.72, 0.95), 0, -0.68, 0, { c: red }); for (const z of [-0.45, 0.45]) dk.add('carPaint', B(0.045, 1.4, 0.06), 0, 0.36, z, { c: red }); for (const y of [-0.3, 0.36, 1.02]) dk.add('carPaint', B(0.045, 0.07, 0.95), 0, y, 0, { c: red });
    dk.add('busGlass', new T.PlaneGeometry(0.86, 1.3), 0, 0.36, 0, { r: [0, PI / 2, 0] }).add('chrome', rod([0.05, -0.2, -0.34], [0.05, 0.3, -0.34], 0.014)).add('chrome', B(0.03, 0.04, 0.9), 0.01, -0.62, 0); dk.build(door); door.position.set(W / 2 + 0.03, 1.8, F - 1.3); g.add(door); U.door = door;
    // step well
    const st = new Kit(); st.add('metal', B(0.5, 0.05, 0.9), W / 2 - 0.3, 0.8, F - 1.3, { c: 0x6a6a6a }); st.build(g);
    // wheels
    U.wheels = []; U.steer = [];
    for (const z of [2.9, -3.2]) for (const x of [-1, 1]) { const pv = new T.Group(); pv.position.set(x * 1.06, 0.52, z); g.add(pv); const wk = new Kit(); wheel(wk, 0, 0, 0, 0.52, 0.27, x, z < 0); const wh = wk.build(); pv.add(wh); U.wheels.push(wh); if (z > 0) U.steer.push(pv); }
    // driver's cab, shown in the cab view
    const cab = new T.Group(), ck = new Kit(); g.add(cab); U.cab = cab;
    ck.add('fabric', RB(W - 0.16, 0.42, 0.62, 0.12, 3), 0, 1.6, F - 0.3, { c: 0x4a2a1c }).add('fabric', RB(W - 0.2, 0.03, 0.56, 0.015), 0, 1.825, F - 0.3, { c: 0xa8231c }); for (let i = 0; i < 30; i++) ck.add('fabric', C(0.006, 0.02, 0.07, 5), -1.1 + i * 0.076, 1.78, F - 0.6, { c: [0xf2c230, 0x2e9a4a, 0xd42a20][i % 3] });
    ck.add('rubber', RB(0.74, 0.24, 0.12, 0.05), -0.6, 1.86, F - 0.42, { r: [-0.5, 0, 0], c: 0x151517 });
    for (const [x, r] of [[-0.78, 0.085], [-0.56, 0.085], [-0.38, 0.05]]) { ck.add('chrome', new T.TorusGeometry(r, 0.009, 6, 22), x, 1.89, F - 0.485, { r: [-0.5, PI, 0] }); ck.add('skin', new T.CircleGeometry(r, 20), x, 1.888, F - 0.483, { r: [0.5, PI, 0], c: 0xf0ead8 }); ck.add('amber', B(0.006, r * 0.8, 0.004), x + r * 0.2, 1.905, F - 0.497, { r: [0.5, PI, 0.7] }); }
    ck.add('metal', rod([-0.12, 1.0, F - 1.35], [-0.16, 1.72, F - 1.15], 0.014), 0, 0, 0, { c: 0xcccccc }).add('rubber', S(0.045, 10, 8), -0.16, 1.74, F - 1.15, { c: 0x8a1016 });
    ck.add('fabric', RB(W - 0.2, 0.2, 0.3, 0.07), 0, 2.98, F - 0.2, { c: 0x3a2018 }); for (const x of [-1, 1]) ck.add('fabric', RB(0.12, 1.2, 0.12, 0.04), x * (W / 2 - 0.1), 2.35, F - 0.1, { c: 0x3a2018 }); for (let i = 0; i < 36; i++) ck.add('fabric', C(0.01, 0.026, 0.1, 5), -1.14 + i * 0.065, 2.85, F - 0.14, { c: [0xf2c230, 0xd42a20, 0x2e9a4a, 0x2457c5][i % 4] });
    for (let i = 0; i < 44; i++) { const x = -1.08 + i * 0.05; ck.add('fabric', S(0.027, 7, 5), x, 2.83 - (1 - (x / 1.1) ** 2) * 0.13, F - 0.08, { c: i & 1 ? 0xff8a12 : 0xf5bf1c }); }
    ck.add('wood', RB(0.2, 0.16, 0.1, 0.02), 0.42, 1.92, F - 0.28, { c: 0xd9a030 }).add('amber', S(0.012, 6, 5), 0.42, 1.95, F - 0.34, {}).add('fabric', S(0.04, 8, 6), 0.42, 1.9, F - 0.33, { c: 0xd42a20 }); ck.add('rubber', RB(0.34, 0.1, 0.05, 0.02), 0.1, 2.72, F - 0.3, { c: 0x111111 }).add('chrome', B(0.31, 0.075, 0.004), 0.1, 2.72, F - 0.328, {});
    ck.build(cab);
    const sg = new T.Group(), sk = new Kit(); sk.add('rubber', new T.TorusGeometry(0.27, 0.018, 8, 36), 0, 0, 0, { c: 0x141414 }).add('rubber', C(0.055, 0.065, 0.05, 14), 0, 0, 0, { r: [PI / 2, 0, 0], c: 0x1a1a1a }); for (let i = 0; i < 3; i++) { const a = PI / 2 + i * PI * 2 / 3; sk.add('metal', rod([0, 0, 0], [Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0], 0.012), 0, 0, 0, { c: 0x9a9a9a }); } sk.build(sg); sg.position.set(-0.6, 1.95, F - 0.78); sg.rotation.order = 'YXZ'; sg.rotation.x = 0.95; cab.add(sg); U.wheel = sg;
    const ch = new T.Group(), hk = new Kit(); hk.add('fabric', rod([0, 0, 0], [0, -0.12, 0], 0.004), 0, 0, 0, { c: 0xd42a20 }).add('metal', S(0.03, 10, 8), 0, -0.14, 0, { c: 0xe6b030 }).add('fabric', C(0.004, 0.022, 0.08, 6), 0, -0.2, 0, { c: 0xd42a20 }); hk.build(ch); ch.position.set(-0.1, 2.68, F - 0.26); cab.add(ch); U.charm = ch;
    cab.visible = false; return g;
  };
  BY.setBrake = function (bus, on) { const e = GX.tod && GX.tod.lamps, k = on ? 5.5 : e ? 1.6 : 0.3; bus.userData.tail.color.setRGB(1, 0.012, 0.01).multiplyScalar(k); };

  // ---------- people ----------
  const SKIN = [0x8d5a3b, 0xa8704a, 0x6e4430, 0xb98058], CLOTH = [0xc4281f, 0x2457c5, 0xe0a92c, 0x2e8a48, 0x8a3aa0, 0xe8763a, 0xe9e4d8, 0x2a8a94, 0xd1558a];
  let folk;
  function person(v) {
    const k = new Kit(), skin = SKIN[v % 4], top = CLOTH[(v * 5 + 1) % 9], woman = v % 3 === 1, cap = (r, l) => new T.CapsuleGeometry(r, l, 4, 8);
    if (woman) { k.add('fabric', lathe([[0.14, 0.92], [0.17, 0.7], [0.21, 0.3], [0.24, 0.06]], 12).rotateZ(PI / 2), 0, 0, 0, { c: top }); k.add('fabric', RB(0.36, 0.52, 0.22, 0.09, 3), 0, 1.16, 0, { c: CLOTH[(v * 2 + 3) % 9] }); k.add('fabric', B(0.13, 0.78, 0.012), 0.02, 1.14, 0.118, { r: [0, 0, 0.55], c: top }); }
    else { for (const s of [-1, 1]) k.add('fabric', cap(0.075, 0.64), s * 0.085, 0.46, 0, { r: [s * 0.05, 0, 0], c: v & 1 ? 0x2b2f3c : 0x5a4c3c }); k.add('fabric', RB(0.4, 0.6, 0.23, 0.09, 3), 0, 1.14, 0, { c: top }); if (v % 4 === 0) k.add('fabric', RB(0.42, 0.44, 0.25, 0.08, 3), 0, 1.2, 0, { c: 0x2c2c34 }); }
    for (const s of [-1, 1]) { k.add('fabric', cap(0.05, 0.26), s * 0.235, 1.23, 0, { r: [0, 0, s * 0.12], c: top }); k.add('skin', cap(0.038, 0.24), s * 0.265, 0.95, 0.04, { r: [-0.22, 0, 0], c: skin }); k.add('skin', S(0.045, 8, 6), s * 0.268, 0.79, 0.075, { c: skin }); k.add('rubber', RB(0.09, 0.07, 0.24, 0.03), s * 0.085, 0.035, 0.03, { c: 0x241c18 }); }
    k.add('skin', C(0.05, 0.06, 0.12, 8), 0, 1.48, 0, { c: skin }).add('skin', S(0.108, 14, 10), 0, 1.62, 0.005, { s: [0.9, 1.14, 1], c: skin }).add('skin', S(0.018, 6, 5), 0, 1.61, 0.112, { c: skin });
    k.add('fabric', S(0.115, 14, 8), 0, 1.645, -0.022, { s: [0.95, 1.06, 1], c: 0x14100e }); if (woman) k.add('fabric', S(0.06, 8, 6), 0, 1.6, -0.12, { c: 0x14100e }); else if (v % 2 === 0) k.add('fabric', C(0.088, 0.108, 0.1, 12), 0, 1.74, -0.005, { r: [0.08, 0, 0.1], c: [0xb03a48, 0x2f5c86, 0x34343a][v % 3] }); // Dhaka topi
    if (v % 2) { k.add('fabric', RB(0.3, 0.42, 0.17, 0.06, 3), 0, 1.16, -0.19, { c: [0x6b4b2a, 0x2a5a4a, 0x8a2a30][v % 3] }); } else { k.add('fabric', RB(0.32, 0.26, 0.14, 0.04), 0.31, 0.6, 0.08, { c: 0x6b4b2a }); }
    return k.build();
  }
  BY.makePerson = function () { folk = folk || Array.from({ length: 9 }, (_, i) => person(i)); return rand(folk).clone(); };

  // ---------- traffic ----------
  const COLS = { truck: [0xd9512f, 0x2872a8, 0xe0a92c, 0x3f9450], car: [0xe9e6de, 0x8b949e, 0x1d469c, 0xa82a18, 0x202226], bus: [0x2872a8, 0x3f9450, 0xe8853a], bike: [0xb82018, 0x1f2022, 0x20407c] }, cache = {};
  let truckArt;
  function axle(g, x, z, R, w, twin) { const k = new Kit(); for (const s of x ? [-1, 1] : [1]) wheel(k, s * x, 0, 0, R, w, s, twin); const a = k.build(); a.position.set(0, R, z); a.name = 'axle'; a.userData.R = R; g.add(a); }
  function vehicle(type, c) {
    const g = new T.Group(), k = new Kit(), dark = 0x19191c; let len = 4.2;
    if (type === 'truck') {
      len = 8.5; if (!truckArt) { truckArt = canvasTex(1024, 256, (x, w, h) => {
        x.fillStyle = '#e0a92c'; x.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { const X = i * w / 6; x.fillStyle = ['#17459e', '#b3201c', '#20743c'][i % 3]; x.fillRect(X + 10, 34, w / 6 - 20, h - 68); x.strokeStyle = '#fff1c8'; x.lineWidth = 4; x.strokeRect(X + 18, 42, w / 6 - 36, h - 84); const cx = X + w / 12, cy = h / 2; for (let p = 0; p < 10; p++) { x.fillStyle = p & 1 ? '#ff9ab8' : '#ffd23f'; const a = p * PI / 5; x.beginPath(); x.ellipse(cx + Math.cos(a) * 30, cy + Math.sin(a) * 30, 24, 11, a, 0, 7); x.fill(); } x.fillStyle = '#fff1c8'; x.beginPath(); x.arc(cx, cy, 15, 0, 7); x.fill(); }
        for (let X = 0, i = 0; X < w; X += 32, i++) { x.fillStyle = i & 1 ? '#b3201c' : '#20743c'; x.beginPath(); x.moveTo(X, 0); x.lineTo(X + 16, 26); x.lineTo(X + 32, 0); x.fill(); x.beginPath(); x.moveTo(X, h); x.lineTo(X + 16, h - 26); x.lineTo(X + 32, h); x.fill(); } }); MD.extra.truckArt = printed(truckArt, { roughness: 0.5 }); }
      k.add('carPaint', RB(2.36, 1.3, 2.0, 0.16, 3), 0, 1.45, 3.1, { c }).add('carPaint', RB(2.3, 1.2, 1.8, 0.2, 3), 0, 2.45, 3.0, { c }).add('glass', RB(1.98, 0.72, 0.1, 0.05), 0, 2.45, 3.88).add('glass', RB(2.34, 0.6, 0.9, 0.05), 0, 2.45, 3.2).add('rubber', B(0.05, 0.72, 0.06), 0, 2.45, 3.92, { c: dark });
      const cr = new T.Shape(); cr.moveTo(-1.25, 0); cr.lineTo(1.25, 0); cr.lineTo(1.25, 0.35); cr.quadraticCurveTo(0.7, 0.45, 0, 0.92); cr.quadraticCurveTo(-0.7, 0.45, -1.25, 0.35); k.add('carPaint', new T.ExtrudeGeometry(cr, { depth: 0.1, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), 0, 3.0, 3.7, { c: 0xe0a92c }); for (let i = 0; i < 9; i++) k.add('chrome', S(0.06, 8, 6), -1.0 + i * 0.25, 3.17 + (1 - Math.abs(i - 4) / 4) * 0.32, 3.84, { c: i & 1 ? 0xd42a20 : 0x3fbf60 });
      k.add('metal', RB(1.3, 0.5, 0.06, 0.03), 0, 1.4, 4.11, { c: 0x222226 }); for (let i = 0; i < 6; i++) k.add('chrome', B(1.24, 0.03, 0.04), 0, 1.2 + i * 0.08, 4.14); k.add('chrome', RB(2.5, 0.3, 0.24, 0.07), 0, 0.78, 4.12, { c: 0xe8e8e8 });
      k.add('metal', B(0.9, 0.24, 7.6), 0, 0.92, -0.2, { c: 0x2a2220 });
      k.add('wood', B(2.4, 0.14, 5.7), 0, 1.15, -1.25, { c: 0x7a5230 }); for (const s of [-1, 1]) { k.add('truckArt', new T.PlaneGeometry(5.7, 1.15), s * 1.235, 1.8, -1.25, { r: [0, s * PI / 2, 0], uv: true }); k.add('wood', B(0.06, 1.75, 5.7), s * 1.19, 2.05, -1.25, { c: 0xb07a3c }); for (let i = 0; i < 8; i++) k.add('wood', B(0.09, 1.9, 0.1), s * 1.25, 2.1, -4.05 + i * 0.8, { c: 0x8a1f18 }); k.add('wood', B(0.12, 0.1, 5.8), s * 1.22, 2.98, -1.25, { c: 0x20743c }); k.add('metal', RB(0.4, 0.45, 1.0, 0.08), s * 1.0, 0.85, 1.4, { c: 0x4a4a4e }); k.add('rubber', B(0.6, 0.5, 0.03), s * 0.95, 0.55, -3.5, { c: dark }); k.add('metal', tube([[s * 1.15, 2.7, 3.85], [s * 1.45, 2.7, 4.05], [s * 1.45, 2.5, 4.05]], 0.02), 0, 0, 0, { c: dark }).add('rubber', RB(0.2, 0.42, 0.07, 0.03), s * 1.45, 2.3, 4.05, { c: dark }); }
      k.add('truckArt', new T.PlaneGeometry(2.4, 1.3), 0, 1.85, -4.13, { r: [0, PI, 0], uv: true }).add('wood', B(2.4, 1.75, 0.06), 0, 2.05, -4.08, { c: 0xb07a3c }).add('wood', B(2.4, 1.75, 0.06), 0, 2.05, 1.6, { c: 0xb07a3c }); k.add('fabric', RB(2.3, 0.7, 5.5, 0.3, 3), 0, 2.95, -1.25, { c: 0x4a5c3c });
      axle(g, 1.04, 3.0, 0.5, 0.28); axle(g, 1.04, -2.6, 0.5, 0.28, true);
    } else if (type === 'bus') {
      len = 10; k.add('carPaint', RB(2.46, 2.6, 9.9, 0.24, 3), 0, 1.95, 0, { c }).add('carPaint', RB(2.5, 0.5, 9.92, 0.2, 3), 0, 1.05, 0, { c: 0xe9e4d8 }).add('glass', RB(2.5, 0.8, 8.3, 0.04), 0, 2.48, -0.45).add('glass', RB(2.16, 1.1, 0.1, 0.05), 0, 2.32, 4.93).add('glass', RB(1.7, 0.7, 0.06, 0.03), 0, 2.45, -4.95);
      for (const s of [-1, 1]) { for (let i = 0; i < 8; i++) k.add('carPaint', B(0.03, 0.82, 0.09), s * 1.255, 2.48, -4.4 + i * 1.12, { c }); k.add('chrome', B(0.03, 0.05, 9.5), s * 1.25, 1.95, 0); k.add('metal', tube([[s * 1.15, 2.75, 4.85], [s * 1.45, 2.8, 5.15], [s * 1.45, 2.6, 5.2]], 0.02), 0, 0, 0, { c: dark }).add('rubber', RB(0.2, 0.42, 0.07, 0.03), s * 1.45, 2.42, 5.2, { c: dark }); for (const z of [3.2, -3]) k.add('metal', C(0.62, 0.62, 0.36, 20), s * 1.1, 0.55, z, { r: [0, 0, PI / 2], c: 0x101012 }); }
      k.add('metal', RB(1.4, 0.3, 0.05, 0.02), 0, 1.3, 4.95, { c: 0x202024 }).add('chrome', RB(2.52, 0.26, 0.2, 0.07), 0, 0.72, 4.98).add('chrome', RB(2.5, 0.24, 0.16, 0.06), 0, 0.72, -4.98); for (const x of [-0.9, 0.9]) { k.add('metal', rod([x, 3.45, -4], [x, 3.45, 2.6], 0.025), 0, 0, 0, { c: 0xcccccc }); for (let i = 0; i < 7; i++) k.add('metal', rod([x, 3.2, -4 + i * 1.1], [x, 3.45, -4 + i * 1.1], 0.018), 0, 0, 0, { c: 0xcccccc }); } for (let i = 0; i < 5; i++) k.add('fabric', RB(1.3, 0.4, 0.8, 0.12, 3), (i & 1 ? 0.15 : -0.15), 3.43, -3.4 + i * 1.1, { c: CLOTH[(i * 3 + 2) % 9] });
      axle(g, 1.08, 3.2, 0.48, 0.27); axle(g, 1.08, -3, 0.48, 0.27, true);
    } else if (type === 'car') {
      k.add('carPaint', slab([[-2.05, 0.42], [-1.72, 0.36], [1.75, 0.36], [2.08, 0.46], [2.1, 0.66], [1.92, 0.82], [1.0, 0.96], [-1.75, 1.0], [-2.08, 0.9]], 1.76, 0.12), 0, 0, 0, { c });
      k.add('glass', slab([[-1.72, 0.95], [1.1, 0.93], [0.38, 1.42], [-0.05, 1.47], [-1.0, 1.46], [-1.5, 1.3]], 1.5, 0.1)); k.add('carPaint', slab([[-1.35, 1.42], [0.35, 1.42], [0.05, 1.5], [-0.95, 1.5]], 1.36, 0.035), 0, 0.01, 0, { c });
      for (const s of [-1, 1]) { k.add('carPaint', rod([s * 0.72, 0.95, 1.08], [s * 0.64, 1.45, 0.3], 0.035), 0, 0, 0, { c }).add('carPaint', rod([s * 0.74, 0.96, -0.35], [s * 0.66, 1.46, -0.35], 0.035), 0, 0, 0, { c }).add('carPaint', rod([s * 0.72, 0.97, -1.7], [s * 0.62, 1.44, -1.15], 0.045), 0, 0, 0, { c }); k.add('carPaint', RB(0.18, 0.13, 0.12, 0.04), s * 0.95, 1.0, 0.75, { c }).add('chrome', B(0.02, 0.025, 0.16), s * 0.885, 0.82, -0.15).add('chrome', B(0.02, 0.025, 0.16), s * 0.885, 0.82, -1.0); k.add('rubber', B(0.02, 0.06, 3.0), s * 0.875, 0.52, 0, { c: dark }); for (const z of [1.3, -1.3]) k.add('metal', C(0.38, 0.38, 0.14, 22), s * 0.815, 0.36, z, { r: [0, 0, PI / 2], c: 0x0e0e10 }); }
      k.add('rubber', RB(1.0, 0.16, 0.06, 0.03), 0, 0.6, 2.09, { c: dark }).add('chrome', B(0.9, 0.02, 0.04), 0, 0.64, 2.11).add('rubber', RB(1.72, 0.18, 0.14, 0.05), 0, 0.42, 2.04, { c: 0x2a2a2d }).add('rubber', RB(1.72, 0.18, 0.14, 0.05), 0, 0.46, -2.03, { c: 0x2a2a2d });
      axle(g, 0.8, 1.3, 0.32, 0.2); axle(g, 0.8, -1.3, 0.32, 0.2);
    } else {
      len = 2; k.add('carPaint', S(0.2, 14, 10), 0, 0.92, 0.18, { s: [0.75, 0.72, 1.35], c }).add('rubber', RB(0.24, 0.1, 0.7, 0.05), 0, 0.92, -0.36, { c: dark }).add('metal', RB(0.28, 0.34, 0.4, 0.06), 0, 0.5, 0.05, { c: 0x8a8a8e }).add('carPaint', RB(0.16, 0.16, 0.5, 0.05), 0, 0.8, -0.62, { r: [0.2, 0, 0], c });
      for (const s of [-1, 1]) k.add('chrome', rod([s * 0.09, 0.32, 0.72], [s * 0.09, 1.02, 0.45], 0.024)).add('chrome', rod([s * 0.1, 0.32, -0.62], [s * 0.1, 0.8, -0.4], 0.02)); k.add('chrome', rod([-0.09, 0.32, -0.3], [-0.12, 0.34, -0.95], 0.04)); k.add('metal', tube([[-0.34, 1.12, 0.28], [-0.12, 1.08, 0.44], [0.12, 1.08, 0.44], [0.34, 1.12, 0.28]], 0.016), 0, 0, 0, { c: dark });
      const j = CLOTH[(c >> 3) % 9]; k.add('fabric', RB(0.4, 0.6, 0.26, 0.1, 3), 0, 1.3, -0.24, { r: [0.18, 0, 0], c: j }); for (const s of [-1, 1]) { k.add('fabric', tube([[s * 0.2, 1.52, -0.18], [s * 0.33, 1.28, 0.02], [s * 0.32, 1.15, 0.28]], 0.05, 8, 7), 0, 0, 0, { c: j }).add('fabric', tube([[s * 0.1, 1.02, -0.3], [s * 0.2, 0.92, 0.12], [s * 0.18, 0.45, 0.0]], 0.075, 8, 7), 0, 0, 0, { c: 0x2b2f3c }).add('rubber', RB(0.1, 0.09, 0.26, 0.03), s * 0.18, 0.38, 0.06, { c: dark }); } k.add('carPaint', S(0.155, 14, 10), 0, 1.76, -0.14, { s: [0.95, 1.05, 1.1], c }).add('glass', S(0.15, 12, 6), 0, 1.76, -0.105, { s: [0.9, 0.55, 1.05] });
      axle(g, 0, 0.72, 0.32, 0.1); axle(g, 0, -0.62, 0.32, 0.1);
    }
    const w = { truck: 0.92, bus: 0.9, car: 0.64, bike: 0 }[type], y = { truck: 1.15, bus: 1.12, car: 0.7, bike: 0.96 }[type], zf = { truck: 4.16, bus: 4.98, car: 2.0, bike: 0.6 }[type], zb = { truck: -4.17, bus: -4.98, car: -2.04, bike: -0.9 }[type];
    for (const x of w ? [-w, w] : [0]) { if (type === 'car') k.add('lamp', RB(0.34, 0.13, 0.12, 0.05), x, y, zf); else lampUnit(k, x, y, zf, type === 'bike' ? 0.09 : 0.13); k.add('tail', RB(type === 'car' ? 0.3 : 0.16, 0.13, 0.05, 0.02), x, type === 'bike' ? 0.8 : y + 0.02, zb); if (w) k.add('amber', RB(0.12, 0.08, 0.05, 0.02), x * 1.12, y - 0.18, zf - 0.02); }
    k.build(g); g.userData.L = len; return g;
  }
  BY.makeVehicle = function (type) {
    const c = rand(COLS[type]), key = type + c, m = (cache[key] = cache[key] || vehicle(type, c)).clone(); m.userData = { L: cache[key].userData.L, axles: m.children.filter((o) => o.name === 'axle') }; return m;
  };

  // ---------- houses ----------
  const SIGNS = ['किराना पसल', 'खाजा घर', 'नमस्ते होटल', 'मोबाइल सेन्टर', 'औषधि पसल', 'चिया पसल', 'कपडा पसल', 'दाल भात'];
  function signs() { MD.extra.shopSign = printed(canvasTex(512, 1024, (c, w, h) => { const s = h / 8; SIGNS.forEach((t, i) => { c.fillStyle = ['#b3201c', '#17459e', '#20743c', '#e0a92c', '#1c7a86', '#7a2f8a', '#c25a18', '#23262e'][i]; c.fillRect(0, i * s, w, s); c.strokeStyle = 'rgba(255,246,224,.85)'; c.lineWidth = 5; c.strokeRect(8, i * s + 8, w - 16, s - 16); c.fillStyle = i === 3 ? '#2a1405' : '#fff6e0'; c.textAlign = 'center'; c.font = '800 72px Mukta, sans-serif'; c.fillText(t, w / 2, i * s + 90); }); }), { roughness: 0.6 }); }
  // adds a house to kit k in the frame given by k.base; front faces +z
  MD.house = function (k, r, color, floors, shop) {
    if (!MD.extra.shopSign) signs();
    const w = 6 + r() * 2, d = 6, fh = 2.8, H = floors * fh, f = d / 2, trim = 0xe9e4d8, frame = r() < 0.5 ? 0x5b3a22 : 0x2c5a72, brick = r() < 0.3;
    k.add(brick ? 'masonry' : 'plaster', B(w, H + 3, d), 0, H / 2 - 1.5, 0, { c: brick ? 0xb0563c : color }); // base runs into the slope
    k.add('masonry', B(w + 0.24, 0.5, d + 0.24), 0, 0.12, 0, { c: 0xb4aca0 });
    for (let i = 1; i <= floors; i++) k.add('plaster', B(w + 0.3, 0.16, d + 0.3), 0, i * fh, 0, { c: trim }); for (const x of [-1, 1]) k.add('plaster', B(0.28, H, 0.28), x * (w / 2 - 0.08), H / 2, f - 0.06, { c: trim });
    const win = (x, y, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry), at = (a, b, o) => [x + a * c + o * s, y + b, z - a * s + o * c], R = { r: [0, ry, 0], c: frame }, a = (m, g, p, o) => k.add(m, g, p[0], p[1], p[2], o); a(r() < 0.45 ? 'winLit' : 'glass', B(0.96, 1.16, 0.05), at(0, 0, 0.0), R); for (const q of [-0.52, 0, 0.52]) a('wood', B(q ? 0.1 : 0.05, 1.3, 0.12), at(q, 0, 0.03), R); for (const q of [-0.62, 0.62]) a('wood', B(1.14, 0.1, 0.12), at(0, q, 0.03), R); a('plaster', B(1.36, 0.09, 0.26), at(0, -0.72, 0.1), { r: R.r, c: trim }); a('plaster', B(1.4, 0.08, 0.36), at(0, 0.76, 0.15), { r: R.r, c: trim }); for (let i = 0; i < 4; i++) a('metal', B(0.014, 1.14, 0.014), at(-0.36 + i * 0.24, 0, 0.085), { r: R.r, c: 0x4a4a4a }); };
    const door = (x, y) => { k.add('wood', B(0.98, 2.1, 0.08), x, y + 1.05, f + 0.02, { c: frame }).add('wood', B(1.16, 0.1, 0.14), x, y + 2.14, f + 0.03, { c: 0x4a2f1c }); for (const s of [-0.24, 0.24]) for (const q of [0.55, 1.5]) k.add('wood', B(0.34, 0.72, 0.03), x + s, y + q, f + 0.07, { c: frame }); k.add('chrome', S(0.035, 8, 6), x + 0.06, y + 1.05, f + 0.1); };
    for (let fl = 0; fl < floors; fl++) {
      const y = fl * fh; if (!(fl === 0 && shop)) for (let q = -1; q <= 1; q++) { if (q === 0) door(0, y + 0.1); else win(q * w * 0.31, y + 1.5, f + 0.01, 0); }
      for (const s of [-1, 1]) for (const q of [-1.3, 1.3]) win(s * (w / 2 + 0.01), y + 1.5, q, s * PI / 2);
      if (fl > 0) { // balcony with railing and pots
        k.add('plaster', B(w * 0.94, 0.12, 1.1), 0, y + 0.03, f + 0.55, { c: trim }); const n = Math.round(w * 1.9); for (let i = 0; i <= n; i++) k.add('metal', C(0.014, 0.014, 0.85, 5), -w * 0.46 + i * w * 0.92 / n, y + 0.5, f + 1.04, { c: 0x3c4c58 }); k.add('metal', B(w * 0.94, 0.05, 0.05), 0, y + 0.94, f + 1.04, { c: 0x3c4c58 }); for (const s of [-1, 1]) k.add('metal', B(0.04, 0.05, 1.0), s * w * 0.46, y + 0.94, f + 0.56, { c: 0x3c4c58 });
        if (r() < 0.7) for (let i = 0; i < 3; i++) k.add('plaster', C(0.12, 0.08, 0.2, 8), -w * 0.4 + i * 0.35, y + 0.19, f + 0.9, { c: 0xa8502c }).add('fabric', S(0.17, 7, 5), -w * 0.4 + i * 0.35, y + 0.4, f + 0.9, { c: 0x2f6a2c });
        if (r() < 0.6) { const n2 = 4; k.add('metal', rod([w * 0.05, y + 1.9, f + 0.95], [w * 0.45, y + 1.9, f + 0.95], 0.006), 0, 0, 0, { c: 0x222222 }); for (let i = 0; i < n2; i++) k.add('fabric', B(0.36, 0.5 + r() * 0.3, 0.012), w * 0.1 + i * 0.5, y + 1.62, f + 0.95, { c: CLOTH[(r() * 9) | 0] }); }
      }
    }
    // rooftop: parapet, rebar left for the next floor, tank, dish
    for (const [x, z, a, b] of [[0, f, w, 0.12], [0, -f, w, 0.12], [-w / 2, 0, 0.12, d], [w / 2, 0, 0.12, d]]) k.add('plaster', B(a + 0.12, 0.7, b + 0.12), x, H + 0.4, z, { c: color });
    for (const x of [-1, 1]) for (const z of [-1, 1]) { k.add('plaster', B(0.3, 0.95, 0.3), x * (w / 2 - 0.15), H + 0.5, z * (f - 0.15), { c: 0xa8a298 }); for (let i = 0; i < 4; i++) k.add('metal', C(0.012, 0.012, 0.8, 4), x * (w / 2 - 0.15) + (i & 1 ? 0.08 : -0.08), H + 1.3, z * (f - 0.15) + (i & 2 ? 0.08 : -0.08), { r: [(r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3], c: 0x7a4a30 }); }
    k.add('metal', B(1.3, 0.8, 1.3), w / 3 - 0.3, H + 0.4, -1.2, { c: 0x6a6a6a }).add('rubber', lathe([[0.001, 0.72], [0.22, 0.72], [0.28, 0.62], [0.58, 0.48], [0.6, 0.2], [0.57, 0.16], [0.6, 0.12], [0.6, -0.2], [0.57, -0.24], [0.6, -0.28], [0.6, -0.6]], 18).rotateZ(PI / 2), w / 3 - 0.3, H + 1.42, -1.2, { c: 0x16161a });
    if (r() < 0.6) k.add('metal', S(0.45, 14, 6).scale(1, 1, 0.3), -w / 3, H + 1.3, 0.6, { r: [-0.6, 0.5, 0], c: 0xc4c4c4 }).add('metal', C(0.03, 0.03, 1.1, 6), -w / 3, H + 0.7, 0.5, { c: 0x888888 });
    if (shop) {
      const n = Math.round(w / 1.55), sw = (w - 0.6) / n; for (let i = 0; i < n; i++) { const x = -w / 2 + 0.3 + sw * (i + 0.5), open = i !== n - 1; if (open) { k.add('winLit', B(sw - 0.12, 2.1, 0.04), x, 1.15, f + 0.01).add('tin', B(sw - 0.08, 0.3, 0.14), x, 2.26, f + 0.06, { c: 0x6c8496 }); for (let s = 0; s < 3; s++) { k.add('wood', B(sw - 0.2, 0.04, 0.3), x, 0.55 + s * 0.55, f + 0.14, { c: 0x7a5230 }); for (let b = 0; b < 5; b++) k.add('paint', r() < 0.5 ? C(0.06, 0.06, 0.24, 8) : B(0.16, 0.22, 0.1), x - sw / 2 + 0.22 + b * (sw - 0.4) / 4, 0.69 + s * 0.55, f + 0.16, { c: CLOTH[(r() * 9) | 0] }); } } else k.add('tin', B(sw - 0.08, 2.2, 0.06), x, 1.15, f + 0.04, { r: [0, 0, 0], c: 0x5c7890 }); k.add('plaster', B(0.12, 2.4, 0.2), x - sw / 2, 1.2, f + 0.06, { c: trim }); }
      k.add('tin', B(w + 0.2, 0.04, 2.0), 0, 2.62, f + 1.0, { r: [0.16, 0, 0], c: 0xb8463a }); for (const x of [-1, 1]) k.add('wood', C(0.05, 0.06, 2.5, 7), x * (w / 2 - 0.1), 1.22, f + 1.85, { c: 0x6b4b2a });
      const v = (r() * 8) | 0, pg = new T.PlaneGeometry(w * 0.8, 0.8), uv = pg.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, 1 - (v + 1 - uv.getY(i)) / 8); k.add('shopSign', pg, 0, 3.25, f + 1.16, { uv: true, r: [-0.1, 0, 0] }).add('wood', B(w * 0.82, 0.86, 0.04), 0, 3.25, f + 1.13, { r: [-0.1, 0, 0], c: 0x4a2f1c });
      k.add('street', S(0.07, 10, 8), 0, 2.3, f + 0.9); // bulb under the awning
      k.add('wood', B(2.3, 0.07, 0.4), -1, 0.5, f + 1.5, { c: 0x8b5a2b }); for (const x of [-1.9, -0.1]) k.add('wood', B(0.07, 0.5, 0.34), x, 0.25, f + 1.5, { c: 0x7a4a22 }); k.add('fabric', RB(0.5, 0.34, 0.4, 0.12, 3), 1.6, 0.17, f + 1.3, { c: 0xd8c8a0 }).add('fabric', RB(0.5, 0.34, 0.4, 0.12, 3), 1.75, 0.48, f + 1.3, { r: [0, 0.3, 0], c: 0xcdbb90 });
    }
  };
  // a dozen ready-made houses, stamped through the bazaars
  const HOUSE = [], HC = [0xd9503a, 0x2e7fb4, 0xe5b52c, 0x55a862, 0xefebe2, 0xcf67a0, 0xf0903a, 0x7abccb];
  MD.houseKit = (n) => { let s = 911 + n * 77; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; r(); if (!HOUSE[n]) { const k = new Kit(); MD.house(k, r, HC[(n * 3 + 1) % 8], 2 + (n >> 1) % 2, n < 7); HOUSE[n] = k.pack(); } return HOUSE[n]; };
  MD.streetLamp = function (k) { k.add('metal', C(0.05, 0.08, 6, 8), 0, 3, 0, { c: 0x7c8488 }).add('metal', tube([[0, 5.9, 0], [0, 6.5, 0.4], [0, 6.6, 1.5]], 0.035), 0, 0, 0, { c: 0x7c8488 }).add('metal', RB(0.26, 0.12, 0.6, 0.05), 0, 6.6, 1.6, { c: 0x4c5458 }).add('street', RB(0.18, 0.05, 0.44, 0.02), 0, 6.53, 1.6); };

  // ---------- boards ----------
  MD.nameBoard = function (en, ne) {
    const k = new Kit(), g = new T.Group(); for (const x of [-1.5, 1.5]) k.add('metal', C(0.055, 0.055, 3.9, 10), x, 1.95, 0, { c: 0x8a9094 }).add('plaster', B(0.34, 0.3, 0.34), x, 0.05, 0, { c: 0xa8a298 }); k.add('metal', RB(3.72, 1.46, 0.06, 0.03), 0, 3.2, -0.04, { c: 0x8a9094 }); for (const y of [2.8, 3.6]) k.add('metal', B(3.4, 0.06, 0.05), 0, y, -0.09, { c: 0x6a7074 }); k.build(g);
    const tex = canvasTex(1024, 384, (c, w, h) => { c.fillStyle = '#0d5c3a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#f4f1ea'; c.lineWidth = 14; c.strokeRect(18, 18, w - 36, h - 36); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '800 132px Mukta, sans-serif'; c.fillText(ne, w / 2, 174, w - 90); c.font = '800 80px Mukta, sans-serif'; c.fillText(en.toUpperCase(), w / 2, 302, w - 90); });
    const pl = new T.Mesh(new T.PlaneGeometry(3.6, 1.35), new T.MeshStandardMaterial({ map: tex, roughness: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 })); pl.position.y = 3.2; pl.receiveShadow = true; g.add(pl); return g;
  };
  let hornM;
  MD.hornSign = function (s) {
    if (!hornM) hornM = new T.MeshStandardMaterial({ alphaTest: 0.5, side: T.DoubleSide, roughness: 0.5, map: canvasTex(256, 256, (c) => { c.scale(2, 2); c.lineJoin = 'round'; c.fillStyle = '#fff'; c.beginPath(); c.moveTo(64, 10); c.lineTo(120, 114); c.lineTo(8, 114); c.closePath(); c.fill(); c.strokeStyle = '#d42a20'; c.lineWidth = 11; c.stroke(); c.fillStyle = '#222'; c.beginPath(); c.moveTo(40, 88); c.lineTo(60, 76); c.lineTo(60, 102); c.closePath(); c.fill(); c.fillRect(28, 82, 14, 12); c.strokeStyle = '#222'; c.lineWidth = 4; c.beginPath(); c.arc(64, 89, 10, -0.9, 0.9); c.stroke(); c.beginPath(); c.arc(64, 89, 18, -0.9, 0.9); c.stroke(); }) });
    const g = new T.Group(), k = new Kit(); k.add('metal', C(0.04, 0.04, 2.7, 8), 0, 1.35, -0.04, { c: 0x9aa0a4 }).add('plaster', C(0.16, 0.2, 0.2, 8), 0, 0.05, 0, { c: 0xa8a298 }); k.build(g); const pl = new T.Mesh(new T.PlaneGeometry(s, s), hornM); pl.position.y = 2.3; pl.castShadow = true; g.add(pl); return g;
  };
  MD.flagLine = function (len) { // string of prayer flags, waving in the vertex shader
    const k = new Kit(), cols = [0x2457c5, 0xf4f1ea, 0xd42a20, 0x2e9a4a, 0xf2c230], n = len * 2, y = (x) => -Math.cos(x / len * PI) * 0.9; const pts = []; for (let i = 0; i <= 12; i++) { const x = -len / 2 + i * len / 12; pts.push([x, y(x), 0]); }
    k.add('fabric', tube(pts, 0.012, 24, 4), 0, 0, 0, { c: 0xe9e4d8 }); for (let i = 0; i < n; i++) { const x = -len / 2 + 0.25 + i * len / n; k.add('flag', new T.PlaneGeometry(0.44, 0.58, 3, 4), x, y(x) - 0.3, 0, { c: cols[i % 5], uv: true }); }
    const g = k.build(); for (const s of [-1, 1]) { const p = new Kit(); p.add('wood', C(0.05, 0.08, 7.2, 8), s * len / 2, -2.9, 0, { c: 0x7a5a3c }); p.build(g); } return g;
  };

  // ---------- plants ----------
  function leafTex(kind) {
    const t = canvasTex(512, 512, (c, w, h) => {
      const R = (a, b) => a + Math.random() * (b - a); c.clearRect(0, 0, w, h);
      if (kind === 'grass') { for (let i = 0; i < 64; i++) { const o = (Math.random() + Math.random() + Math.random() - 1.5) / 1.5, x = w / 2 + o * w * 0.3, t = x + o * 150 + R(-50, 50), y = 20 + Math.abs(o) * 260 + R(0, 210), g = R(110, 225); c.fillStyle = `rgb(${g * R(0.7, 0.98) | 0},${g | 0},${g * 0.42 | 0})`; const b = R(4, 9); c.beginPath(); c.moveTo(x - b, h); c.quadraticCurveTo(x - b * 0.4, (h + y) / 2, t, y); c.quadraticCurveTo(x + b, (h + y) / 2, x + b, h); c.fill(); } return; }
      const twigs = kind === 'pine' ? 26 : 34; for (let i = 0; i < twigs; i++) { const a = R(0, 6.28), d = Math.sqrt(Math.random()) * w * 0.33, x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d;
        if (kind === 'pine') { for (let q = 0; q < 46; q++) { const b = R(0, 6.28), l = R(40, 78), g = R(90, 215); c.strokeStyle = `rgb(${g * 0.72 | 0},${g | 0},${g * 0.55 | 0})`; c.lineWidth = R(2.4, 4.4); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l - 8); c.stroke(); } }
        else for (let q = 0; q < 11; q++) { const b = R(0, 6.28), l = R(16, 52), g = R(95, 230); c.fillStyle = `rgb(${g * R(0.62, 0.86) | 0},${g | 0},${g * 0.4 | 0})`; c.save(); c.translate(x + Math.cos(b) * l, y + Math.sin(b) * l); c.rotate(b + R(-0.7, 0.7)); c.beginPath(); c.ellipse(0, 0, R(18, 27), R(8, 12), 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(20,40,10,.35)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-18, 0); c.lineTo(18, 0); c.stroke(); c.restore(); } }
    });
    return t;
  }
  // crown of alpha-cut leaf cards with normals pointing out of the crown, so it shades as a soft volume
  function crown(kind, cards, size, r) {
    const pos = [], nor = [], uv = [], colr = [], q = new T.Quaternion(), v = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3();
    for (let i = 0; i < cards; i++) {
      let s = size; if (kind === 'pine') { const t = i / cards, a = i * 2.4, rad = (1 - t) * 2.2 + 0.25; c.set(Math.cos(a) * rad * 0.62, 2.6 + t * 6.0, Math.sin(a) * rad * 0.62); s *= 0.65 + (1 - t) * 0.6; q.setFromEuler(e3.set(-1.15 + (r() - 0.5) * 0.7, -a + PI / 2, 0, 'YXZ')); n.set(c.x, 0.9, c.z).normalize(); }
      else { const u = r() * 2 - 1, a = r() * 6.28, m = Math.sqrt(1 - u * u), k = 0.55 + r() * 0.45; c.set(Math.cos(a) * m * 2.3 * k, 5.2 + u * 1.9 * k, Math.sin(a) * m * 2.3 * k); q.setFromEuler(e3.set(r() * 6.28, r() * 6.28, r() * 6.28)); n.set(c.x, (c.y - 4.4), c.z).normalize(); }
      const sh = kind === 'pine' ? 0.62 + 0.38 * (i / cards) : 0.6 + 0.4 * Math.min(1, Math.max(0, (c.y - 3.4) / 3.4));
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set(a * s, b * s, 0).applyQuaternion(q).add(c); pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); uv.push(a * 0.5 + 0.5, b * 0.5 + 0.5); colr.push(sh, sh, sh); }
    }
    const g = new T.BufferGeometry(); for (const [k, a, z] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', colr, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(a, z)); return g;
  }
  MD.plants = function () { // geometry is rebuilt per route (routes dispose it), materials are shared
    let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    if (!MD.leaf) MD.leaf = { pine: GX.cut(leafTex('pine'), 0.38, 0.035, 'leafP'), broad: GX.cut(leafTex('leaf'), 0.4, 0.045, 'leafB'), grass: GX.cut(leafTex('grass'), 0.35, '0.07 * uv.y', 'grass', { roughness: 0.9 }) };
    const single = (k) => k.build().children[0].geometry, tk = (pine) => { const k = new Kit(); if (pine) k.add('bark', C(0.05, 0.24, 8.2, 8), 0, 4.0, 0, { c: 0x7a5a44 }); else { k.add('bark', C(0.17, 0.3, 3.4, 8), 0, 1.5, 0, { c: 0x7c6a58 }); for (let i = 0; i < 5; i++) { const a = i * 1.26; k.add('bark', tube([[0, 2.6, 0], [Math.cos(a) * 0.7, 3.7, Math.sin(a) * 0.7], [Math.cos(a) * 1.5, 5.0, Math.sin(a) * 1.5]], 0.075, 5, 5), 0, 0, 0, { c: 0x7c6a58 }); } } return single(k); };
    const g = new T.BufferGeometry(), pos = [], nor = [], uv = [], c = []; for (let i = 0; i < 3; i++) { const a = i * PI / 3, x = Math.cos(a) * 0.42, z = Math.sin(a) * 0.42; for (const [p, q] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { pos.push(p * x, q * 0.52 - 0.04, p * z); nor.push(0, 1, 0); uv.push(p * 0.5 + 0.5, q); const k = 0.55 + q * 0.45; c.push(k, k, k); } } for (const [k, a, z] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', c, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(a, z));
    const rk = new T.IcosahedronGeometry(1, 1), P = rk.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 0.72 + window.NEPAL.vnoise(x * 1.6 + 9, y * 1.6 + z * 2.3) * 0.55; P.setXYZ(i, x * k * 1.2, y * k * 0.72, z * k); } rk.computeVertexNormals();
    return { pineT: tk(true), broadT: tk(false), pine: crown('pine', 46, 1.15, r), pineFar: crown('pine', 14, 1.75, r), broad: crown('leaf', 44, 1.15, r), broadFar: crown('leaf', 13, 1.8, r), grass: g, rock: (() => { const k = new Kit(); k.add('rock', rk, 0, 0, 0, { c: 0xb8aea0 }); return single(k); })() };
  };
})();
