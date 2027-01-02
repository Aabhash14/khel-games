// Ring Road Race geometry and texture helpers.
(function () {
  const RR = window.RR, T = window.THREE, K = RR.K = {};
  if (!T) return;
  T.ColorManagement.legacyMode = false; // hex colours are sRGB, converted for linear lighting

  K.rng = (s) => () => { s |= 0; s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  K.noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return (h2(i, j) * (1 - f) + h2(i + 1, j) * f) * (1 - g) + (h2(i, j + 1) * (1 - f) + h2(i + 1, j + 1) * f) * g; };
  K.fbm = (x, y, o = 4) => { let a = 0.5, r = 0, s = 0; for (let k = 0; k < o; k++) { r += a * K.noise(x, y); s += a; x = x * 2.03 + 17; y = y * 2.03 + 9; a *= 0.5; } return r / s; };
  K.ridge = (x, y, o = 5) => { let a = 0.5, r = 0, s = 0; for (let k = 0; k < o; k++) { r += a * (1 - Math.abs(K.noise(x, y) * 2 - 1)); s += a; x = x * 2.03 + 17; y = y * 2.03 + 9; a *= 0.5; } return r / s; };
  K.ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

  K.canvas = function (w, h, draw, srgb = true, repeat = true) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); if (srgb) t.encoding = T.sRGBEncoding; if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
  };
  K.speckle = function (g, w, h, n, cols, smin, smax, r = Math.random) { for (let i = 0; i < n; i++) { g.fillStyle = cols[r() * cols.length | 0]; const s = smin + r() * (smax - smin); g.fillRect(r() * w, r() * h, s, s); } };

  // Collects transformed, tinted parts into one geometry per material and map cell
  const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), SC = new T.Vector3();
  K.mat4 = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => new T.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), SC.set(sx, sy, sz));
  K.Batch = class {
    constructor(cell = 0) { this.cell = cell; this.m = new Map(); }
    add(mat, geo, mx, col = 0xffffff, uv) {
      const g = geo.index ? (geo._ni || (geo._ni = geo.toNonIndexed())) : geo;
      const key = this.cell ? Math.round(mx.elements[12] / this.cell) + ',' + Math.round(mx.elements[14] / this.cell) : '';
      let byMat = this.m.get(mat); if (!byMat) this.m.set(mat, byMat = new Map());
      let b = byMat.get(key); if (!b) byMat.set(key, b = { p: [], n: [], u: [], c: [] });
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, c = new T.Color(col);
      const e = mx.elements, nm = new T.Matrix3().getNormalMatrix(mx);
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        b.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
        V.set(N.getX(i), N.getY(i), N.getZ(i)).applyMatrix3(nm).normalize(); b.n.push(V.x, V.y, V.z);
        const u = U ? U.getX(i) : 0, v = U ? U.getY(i) : 0;
        if (uv) { const r = uv(u, v, N.getX(i), N.getY(i), N.getZ(i)); b.u.push(r[0], r[1]); } else b.u.push(u, v);
        if (C) b.c.push(c.r * C.getX(i), c.g * C.getY(i), c.b * C.getZ(i)); else b.c.push(c.r, c.g, c.b);
      }
      return this;
    }
    build(parent, cast = true, receive = true) {
      const out = [];
      this.m.forEach((byMat, mat) => byMat.forEach((b) => {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3));
        g.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(b.c, 3));
        const m = new T.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = receive; parent.add(m); out.push(m);
      }));
      return out;
    }
  };
  K.box = new T.BoxGeometry(1, 1, 1); K.cyl = new T.CylinderGeometry(1, 1, 1, 14); K.cyl6 = new T.CylinderGeometry(1, 1, 1, 6); K.cone = new T.ConeGeometry(1, 1, 14); K.sph = new T.SphereGeometry(1, 20, 14); K.pyr = new T.ConeGeometry(Math.SQRT1_2, 1, 4, 1); K.pyr.rotateY(Math.PI / 4); K.pyr = K.pyr.toNonIndexed(); K.pyr.computeVertexNormals();
  K.plane = new T.PlaneGeometry(1, 1);
  K.rod = (a, b, r) => { // thin box from a to b
    const d = new T.Vector3().subVectors(b, a), l = d.length(), m = new T.Matrix4().lookAt(a, b, Math.abs(d.y) > l * 0.98 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0));
    m.scale(new T.Vector3(r, r, l)); m.setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return m;
  };

  // Smooth shell through rings of points; caps optional
  K.shell = function (rings, capA = true, capB = true) {
    const n = rings[0].length, p = [], idx = []; rings.forEach((r) => r.forEach((v) => p.push(v[0], v[1], v[2])));
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; idx.push(a, c, b, b, c, d); }
    const cap = (k, flip) => { const r = rings[k], c = [0, 0, 0]; r.forEach((v) => { c[0] += v[0] / n; c[1] += v[1] / n; c[2] += v[2] / n; }); const ci = p.length / 3; p.push(...c); const base = p.length / 3; r.forEach((v) => p.push(...v)); for (let j = 0; j < n; j++) { const a = base + j, b = base + (j + 1) % n; flip ? idx.push(ci, b, a) : idx.push(ci, a, b); } };
    if (capA) cap(0, false); if (capB) cap(rings.length - 1, true);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const sg = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
  // ring across the car (x,y) at z; superellipse so corners are rounded, narrowing above the shoulder
  K.ringXY = (z, w, y0, y1, e = 0.32, tuck = 0.1, n = 36) => Array.from({ length: n }, (_, i) => { const a = -i / n * Math.PI * 2 + 0.01, c = sg(Math.cos(a), e), s = sg(Math.sin(a), e); return [c * w * (1 - tuck * Math.max(0, s) ** 2 - 0.06 * Math.max(0, -s) ** 2), (y0 + y1) / 2 + s * (y1 - y0) / 2, z]; });
  // ring lying flat (x,z) at height y
  K.ringXZ = (y, w, z0, z1, e = 0.3, n = 36) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2 + 0.01; return [sg(Math.cos(a), e) * w, y, (z0 + z1) / 2 + sg(Math.sin(a), e) * (z1 - z0) / 2]; });
})();
