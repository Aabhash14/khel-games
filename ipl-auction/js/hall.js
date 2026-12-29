// The 3D auction hall: stage, LED wall, auctioneer, player badge, trophy and ten team tables.
// main.js tells it what happens (lot, bid, call, sold); nothing in here changes the game.
// Without WebGL2, or with 3D switched off, the flat SVG hall in index.html stays.
(() => {
  'use strict';
  const IPLA = (globalThis.IPLA = globalThis.IPLA || {});
  const { TEAMS, teamById } = IPLA.data;
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const SHOW = ['home', 'mode', 'pick', 'auction'];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const KEY = 'ipla.3d';
  const pref = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
  const setPref = (on) => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private mode */ } };

  const st = { lot: null, bid: '', team: null, note: '', heat: 0, call: 0 }; // what the hall shows; kept even while 3D is off
  let G = null; let H = null; let on = false; let loading = false; let raf = 0;

  // ---------- geometry kit ----------
  // Collects parts, then merges them into one mesh per material. Every part gets a vertex colour and metre-scale UVs.
  function kit() {
    const T = THREE; const bins = new Map(); const nm = new T.Matrix3(); const v = new T.Vector3(); const n = new T.Vector3();
    const Q = new T.Quaternion(); const E = new T.Euler();
    const mat4 = (p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => new T.Matrix4().compose(new T.Vector3(...p), Q.setFromEuler(E.set(...r)), new T.Vector3(...s));
    let base = new T.Matrix4();
    const K = {
      at(p, r) { base = mat4(p, r); return K; },
      add(mat, geo, p, r, s, color = 0xffffff, uv = 1) {
        let b = bins.get(mat); if (!b) bins.set(mat, b = { p: [], n: [], u: [], c: [], i: [] });
        const m = base.clone().multiply(mat4(p, r, s)); nm.getNormalMatrix(m);
        const g = geo.attributes; const o = b.p.length / 3; const c = new T.Color(color);
        for (let i = 0; i < g.position.count; i++) {
          v.fromBufferAttribute(g.position, i); n.fromBufferAttribute(g.normal, i);
          v.applyMatrix4(m); n.applyMatrix3(nm).normalize();
          const ax = Math.abs(n.x); const ay = Math.abs(n.y); const az = Math.abs(n.z);
          if (ay > ax && ay > az) b.u.push(v.x * uv, v.z * uv); else if (ax > az) b.u.push(v.z * uv, v.y * uv); else b.u.push(v.x * uv, v.y * uv);
          b.p.push(v.x, v.y, v.z); b.n.push(n.x, n.y, n.z); b.c.push(c.r, c.g, c.b);
        }
        if (geo.index) for (const k of geo.index.array) b.i.push(o + k); else for (let i = 0; i < g.position.count; i++) b.i.push(o + i);
        return K;
      },
      build(parent, shadow = true, layer = 0) {
        const out = [];
        for (const [mat, b] of bins) {
          const g = new T.BufferGeometry();
          g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3));
          g.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i);
          const m = new T.Mesh(g, mat); m.castShadow = shadow && !mat.isMeshBasicMaterial; m.receiveShadow = true; m.layers.set(layer); parent.add(m); out.push(m);
        }
        bins.clear(); base = new T.Matrix4(); return out;
      },
    };
    // bevelled box, centred; capsule-like limbs; lathe from [radius, height] pairs
    const cache = {};
    K.box = (w, h, d, r = 0.02) => cache[[w, h, d, r]] || (cache[[w, h, d, r]] = (() => {
      if (Math.min(w, h, d) < 0.045) return new T.BoxGeometry(w, h, d); // too thin for a bevel to show
      const x = w / 2 - r; const y = h / 2 - r; const s = new T.Shape(); const k = Math.min(r * 2, x, y);
      s.moveTo(-x + k, -y); s.lineTo(x - k, -y); s.quadraticCurveTo(x, -y, x, -y + k); s.lineTo(x, y - k); s.quadraticCurveTo(x, y, x - k, y); s.lineTo(-x + k, y); s.quadraticCurveTo(-x, y, -x, y - k); s.lineTo(-x, -y + k); s.quadraticCurveTo(-x, -y, -x + k, -y);
      return new T.ExtrudeGeometry(s, { depth: d - 2 * r, bevelThickness: r, bevelSize: r, bevelSegments: 1, curveSegments: 2 }).translate(0, 0, r - d / 2);
    })());
    K.cyl = (a, b, h, n2 = 16) => new T.CylinderGeometry(a, b, h, n2);
    K.ball = (r, a = 14, b = 10) => new T.SphereGeometry(r, a, b);
    K.cap = (r, h) => new T.CapsuleGeometry(r, h, 3, 10);
    K.lathe = (pts, n2 = 40) => new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), n2);
    K.ring = (r, t, n2 = 96, arc = Math.PI * 2) => new T.TorusGeometry(r, t, 6, n2, arc);
    // a straight bar between two points
    K.bar = (mat, a, b, r, color) => { const p = new T.Vector3(...a); const q = new T.Vector3(...b); const d = q.clone().sub(p); const e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize())); return K.add(mat, K.cyl(r, r, d.length(), 8), p.add(q).multiplyScalar(0.5).toArray(), [e.x, e.y, e.z], undefined, color); };
    return K;
  }

  // Glow version of a team colour: the brighter of its two colours, scaled to full strength.
  function glowOf(id, out) {
    const t = teamById[id]; if (!t) return out.setRGB(1, 0.42, 0.1);
    out.set(t.c1 === '#1c2a4a' ? t.c2 : t.c1); const m = Math.max(out.r, out.g, out.b); return out.multiplyScalar(1 / m);
  }

  const canvasTex = (w, h) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return { c, x: c.getContext('2d'), t };
  };
  const FONT = "Anton, Mukta, Impact, sans-serif";
  function fit(x, s, size, max) { do { x.font = `${size}px ${FONT}`; size -= 4; } while (x.measureText(s).width > max && size > 14); }

  // ---------- build ----------
  function build() {
    const T = THREE; const { scene } = G; const K = kit(); const h = { t: 0 };
    const glow = (hex, k) => new T.MeshBasicMaterial({ color: new T.Color(hex).multiplyScalar(k) });
    const M = {
      wood: G.pbr('wood'), brass: G.pbr('brass', { envMapIntensity: 1.3 }), cloth: G.pbr('cloth'), leather: G.pbr('leather'), steel: G.pbr('steel'), panel: G.pbr('panel', { side: T.DoubleSide }),
      plain: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), glass: new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.38, clearcoat: 1 }),
      accent: glow(0xff7a1a, 4), gold: glow(0xffb347, 3.4), blue: glow(0x2f6bff, 3), lens: glow(0xfff2dc, 11), screen: glow(0x7fb0ff, 1.5),
    };
    h.M = M; h.accent = new T.Color(1, 0.42, 0.1); h.accentTo = h.accent.clone();
    const SZ = -1.5; const DH = 0.36; // stage centre and stage top height

    // --- mirrored surfaces: hall floor and stage top
    const floor = G.mirror(0, 'marble'); const top = G.mirror(DH, 'marble', { color: 0x9fb4e8 });
    const flat = (M2, geo, x, y, z) => { K.add(M2.mat, geo, [x, y, z], [-Math.PI / 2, 0, 0], undefined, 0xffffff, 0.25); M2.meshes = K.build(scene, false); };
    flat(floor, new T.PlaneGeometry(44, 44), 0, 0, 0); flat(top, new T.CircleGeometry(3.93, 96), 0, DH, SZ);

    // --- stage: stepped drum, brass lips, light rings
    K.add(M.wood, K.lathe([[4.62, 0], [4.62, 0.14], [4.58, 0.18], [4.2, 0.18]], 96), [0, 0, SZ], undefined, undefined, 0x8090c8)
      .add(M.wood, K.lathe([[4.2, 0.16], [4.12, 0.2], [4.12, DH - 0.05], [4.06, DH]], 96), [0, 0, SZ], undefined, undefined, 0x8090c8)
      .add(M.brass, K.lathe([[4.08, DH - 0.03], [4.09, DH], [4.06, DH + 0.012], [3.92, DH + 0.012], [3.91, DH]], 96), [0, 0, SZ])
      .add(M.brass, K.ring(4.6, 0.018, 128), [0, 0.17, SZ], [Math.PI / 2, 0, 0])
      .add(M.accent, K.ring(4.145, 0.018, 128), [0, 0.24, SZ], [Math.PI / 2, 0, 0]).add(M.accent, K.ring(4.64, 0.014, 128), [0, 0.03, SZ], [Math.PI / 2, 0, 0])
      .add(M.gold, K.ring(1.25, 0.012, 96), [0, DH + 0.006, SZ + 0.5], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; K.add(M.brass, K.box(0.05, 0.13, 0.03, 0.006), [Math.sin(a) * 4.125, 0.265, SZ + Math.cos(a) * 4.125], [0, a, 0]); }

    // --- LED wall: curved, with frame, ribs and side towers
    const R = 17; const ARC = 0.72; const WH = 4.9; const WY = 3.35; const wz = -6.4 + R;
    h.led = canvasTex(1280, 512); h.led.t.wrapS = T.ClampToEdgeWrapping;
    h.wallU = { tL: { value: h.led.t }, uT: { value: 0 }, uA: { value: h.accent }, uP: { value: 0 }, uHeat: { value: 0 } };
    const ledVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
    // LED modules: round pixels up close, smooth from far away; the picture sits over moving light bands
    h.wall = new T.Mesh(new T.CylinderGeometry(R, R, WH, 64, 1, true, Math.PI - ARC / 2, ARC), new T.ShaderMaterial({ side: T.BackSide, uniforms: h.wallU, vertexShader: ledVert, fragmentShader: `varying vec2 vUv; uniform sampler2D tL; uniform float uT, uP, uHeat; uniform vec3 uA;
      void main(){ vec2 u = vec2(1. - vUv.x, vUv.y); vec2 p = (u - .5) * vec2(2.5, 1.); float d = length(p - vec2(0., -.1)); float ang = atan(p.x, p.y + .9);
        vec3 bg = mix(vec3(.006, .02, .12), vec3(.02, .1, .55), smoothstep(1.3, .1, d)); float ray = smoothstep(.55, 1., sin(ang * 22. + uT * .25) * .5 + .5) * smoothstep(.1, 1.2, p.y + .9);
        bg += uA * ray * (.12 + .25 * uHeat); float sl = fract((u.x + u.y * .22) * 3. - uT * .07); bg += uA * smoothstep(.96, 1., sl) * .35; bg += uA * smoothstep(.06, 0., abs(d - uP * 1.8)) * (1. - uP) * 2.5 * step(.001, uP);
        vec4 t = texture2D(tL, u); vec3 c = mix(bg, t.rgb * 1.5, t.a); vec2 g = fract(u * vec2(640., 256.)) - .5; float fw = clamp(fwidth(u.y * 256.) * 1.4, 0., 1.); c *= mix(smoothstep(.52, .3, length(g)) * 1.5, .92, fw);
        vec2 mo = abs(fract(u * vec2(10., 4.)) - .5); c *= 1. - .22 * smoothstep(.494, .5, max(mo.x, mo.y)); gl_FragColor = vec4(c, 1.); }` }));
    h.wall.position.set(0, WY, wz); scene.add(h.wall);
    const onArc = (a, r) => [Math.sin(a) * r, 0, wz - Math.cos(a) * r];
    for (const y of [WY - WH / 2 - 0.07, WY + WH / 2 + 0.07]) for (let i = 0; i < 16; i++) {
      const a = (i + 0.5) / 16 * ARC - ARC / 2; const p = onArc(a, R - 0.03);
      K.add(M.steel, K.box(R * ARC / 16 + 0.02, 0.16, 0.3, 0.02), [p[0], y, p[2]], [0, -a, 0], undefined, 0x2a3358);
      K.add(M.gold, K.box(R * ARC / 16 + 0.01, 0.025, 0.02, 0.004), [p[0], y + (y > WY ? -0.075 : 0.075), p[2] + 0.16], [0, -a, 0]);
    }
    for (const s of [-1, 1]) {
      const p = onArc(s * (ARC / 2 + 0.012), R - 0.05);
      K.add(M.steel, K.box(0.24, WH + 0.5, 0.4, 0.03), [p[0], WY, p[2]], [0, -s * ARC / 2, 0], undefined, 0x2a3358);
      for (let j = 0; j < 3; j++) { // light towers
        const x = s * (7.3 + j * 1.15); const z = -5.4 + j * 0.75; const hh = 5.4 - j * 0.7;
        K.add(M.steel, K.box(0.62, hh, 0.3, 0.03), [x, hh / 2, z], [0, -s * 0.5, 0], undefined, 0x222b50).add(M.brass, K.box(0.74, 0.1, 0.42, 0.02), [x, 0.05, z], [0, -s * 0.5, 0]).add(M.brass, K.box(0.7, 0.06, 0.36, 0.015), [x, hh, z], [0, -s * 0.5, 0]);
        for (let k = 0; k < Math.round(hh / 0.42) - 1; k++) K.add(k % 3 ? M.blue : M.accent, K.box(0.42, 0.05, 0.03, 0.01), [x - s * 0.075, 0.5 + k * 0.42, z + 0.14], [0, -s * 0.5, s * 0.3]);
      }
    }

    // --- room shell with light fins
    const RR = 17; const shell = new T.CylinderGeometry(RR, RR, 14, 48, 1, true); shell.scale(-1, 1, 1); shell.computeVertexNormals();
    K.add(M.panel, shell, [0, 7, 2], undefined, undefined, 0xffffff, 0.3);
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; const p = [Math.sin(a) * (RR - 0.2), 0, 2 + Math.cos(a) * (RR - 0.2)]; K.add(M.steel, K.box(0.16, 8, 0.34, 0.03), [p[0], 4, p[2]], [0, a, 0], undefined, 0x1a2242).add(i % 2 ? M.blue : M.gold, K.box(0.03, 6.4, 0.02, 0.005), [p[0] * 0.988, 3.8, 2 + (p[2] - 2) * 0.988], [0, a, 0]); }

    K.build(scene, false, 1);

    // --- lighting truss: four chords, cross bracing, moving heads
    const truss = (x0, x1, y, z) => {
      const s = 0.17; for (const dy of [-s, s]) for (const dz of [-s, s]) K.bar(M.steel, [x0, y + dy, z + dz], [x1, y + dy, z + dz], 0.03, 0xaab4d0);
      const n = Math.round((x1 - x0) / 0.5); for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n; const b = x0 + (x1 - x0) * (i + 1) / n; const f = i % 2 ? 1 : -1;
        for (const dz of [-s, s]) K.bar(M.steel, [a, y - s * f, z + dz], [b, y + s * f, z + dz], 0.014, 0xaab4d0); for (const dy of [-s, s]) K.bar(M.steel, [a, y + dy, z - s * f], [b, y + dy, z + s * f], 0.014, 0xaab4d0); }
    };
    truss(-8, 8, 6.75, -4.6); truss(-8, 8, 7.3, 1.2);
    const beamMat = (c, k) => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { uC: { value: c }, uK: { value: k } },
      vertexShader: 'varying float vY; varying vec3 vN, vV; void main(){ vY = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying float vY; varying vec3 vN, vV; uniform vec3 uC; uniform float uK; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(uC * uK * f * f * pow(clamp(vY, 0., 1.), 2.2), 1.); }' });
    const cone = new T.CylinderGeometry(0.09, 1.05, 8, 28, 1, true).translate(0, -4, 0); h.beams = [];
    const bm = [beamMat(new T.Color(0xfff0d0), 0.2), beamMat(h.accent, 0.26), beamMat(new T.Color(0x3f78ff), 0.3)];
    for (let i = 0; i < 8; i++) {
      const x = -7 + i * 2; const z = i % 2 ? 1.2 : -4.6; const y = (i % 2 ? 7.3 : 6.75) - 0.42;
      K.add(M.steel, K.box(0.34, 0.12, 0.26, 0.03), [x, y + 0.2, z], undefined, undefined, 0x20263c).add(M.steel, K.box(0.05, 0.36, 0.12, 0.015), [x - 0.18, y, z], undefined, undefined, 0x20263c).add(M.steel, K.box(0.05, 0.36, 0.12, 0.015), [x + 0.18, y, z], undefined, undefined, 0x20263c);
      const g = new T.Group(); g.position.set(x, y - 0.06, z); const k2 = kit();
      k2.add(M.steel, k2.lathe([[0, 0.2], [0.1, 0.2], [0.135, 0.12], [0.135, -0.1], [0.155, -0.12], [0.155, -0.2], [0.12, -0.2]], 20), undefined, undefined, undefined, 0x20263c).add(M.lens, k2.cyl(0.115, 0.115, 0.02, 20), [0, -0.185, 0]); k2.build(g, false);
      const b = new T.Mesh(cone, bm[i % 3]); b.position.y = -0.2; g.add(b); scene.add(g); h.beams.push({ g, x, i });
    }

    // --- podium: lacquered walnut, brass trim, lit crest, microphone, sound block
    const PX = -2.35; const PZ = -0.7; const PR = 0.32; K.at([PX, DH, PZ], [0, PR, 0]);
    K.add(M.wood, K.box(1.3, 0.1, 0.8, 0.03), [0, 0.05, 0]).add(M.brass, K.box(1.22, 0.03, 0.72, 0.01), [0, 0.115, 0]).add(M.wood, K.box(1.06, 0.98, 0.56, 0.05), [0, 0.61, 0], undefined, undefined, 0xffffff, 1.4)
      .add(M.wood, K.box(0.8, 0.72, 0.06, 0.03), [0, 0.6, 0.28], undefined, undefined, 0xb0a0a0, 1.4).add(M.brass, K.box(1.12, 0.035, 0.62, 0.012), [0, 1.1, 0]).add(M.wood, K.box(1.26, 0.07, 0.74, 0.028), [0, 1.15, 0.02], [0.08, 0, 0]);
    for (const x of [-0.5, 0.5]) K.add(M.brass, K.lathe([[0.045, 0], [0.045, 0.04], [0.026, 0.07], [0.03, 0.48], [0.026, 0.88], [0.045, 0.92], [0.045, 0.96]], 16), [x, 0.13, 0.29]);
    K.add(M.brass, K.cyl(0.25, 0.25, 0.03, 6), [0, 0.62, 0.315], [Math.PI / 2, 0, 0]).add(M.accent, K.cyl(0.2, 0.2, 0.035, 6), [0, 0.62, 0.318], [Math.PI / 2, 0, 0]).add(M.steel, K.cyl(0.165, 0.165, 0.04, 6), [0, 0.62, 0.32], [Math.PI / 2, 0, 0], undefined, 0x20305c);
    K.add(M.steel, K.cyl(0.05, 0.06, 0.03, 16), [0.3, 1.2, 0.1], undefined, undefined, 0x30364c).add(M.steel, new T.TubeGeometry(new T.CatmullRomCurve3([[0.3, 1.2, 0.1], [0.3, 1.38, 0.13], [0.24, 1.5, 0.06], [0.16, 1.54, -0.06]].map((p) => new T.Vector3(...p))), 16, 0.009, 6), undefined, undefined, undefined, 0x50586c).add(M.steel, K.cap(0.022, 0.05), [0.14, 1.545, -0.09], [1.2, 0, 0.4], undefined, 0x15171f);
    K.add(M.wood, K.lathe([[0, 0.05], [0.1, 0.05], [0.115, 0.04], [0.12, 0], [0, 0]], 28), [-0.32, 1.19, 0.02], undefined, undefined, 0xffd0b0).add(M.brass, K.ring(0.112, 0.006, 32), [-0.32, 1.215, 0.02], [Math.PI / 2, 0, 0]);

    // --- people: suit, shirt, collar, hands, hair; `sit` folds the legs under the table
    const SKIN = [0x8d5a3a, 0xa9714a, 0x6f4329, 0xbf8a62]; const HAIR = [0x0c0a09, 0x15100d, 0x2a2522, 0x55504c];
    const person = (p, ry, sit, suit, i, parentM) => {
      const skin = SKIN[i % 4]; const hair = HAIR[(i * 7) % 4]; const y = sit ? 0 : 0.42; const P = M.plain; const c = Math.cos(ry); const s = Math.sin(ry);
      const a = (mat, g, q, r = [0, 0, 0], sc, col) => K.add(mat, g, [p[0] + q[0] * c + q[2] * s, p[1] + y + q[1], p[2] - q[0] * s + q[2] * c], [r[0], ry + r[1], r[2]], sc, col, 2);
      a(M.cloth, K.lathe([[0, 0.45], [0.16, 0.45], [0.175, 0.55], [0.17, 0.7], [0.2, 0.88], [0.205, 0.98], [0.15, 1.06], [0.07, 1.1], [0, 1.1]], 20), [0, 0, 0], undefined, [1.12, 1, 0.68], suit);
      for (const d of [-1, 1]) a(M.cloth, K.ball(0.078), [d * 0.205, 1.0, 0], undefined, undefined, suit);
      a(P, K.cyl(0.052, 0.06, 0.12, 14), [0, 1.13, 0.005], undefined, undefined, skin); a(P, K.cyl(0.066, 0.076, 0.05, 16), [0, 1.095, 0], undefined, undefined, 0xf2f2f2);
      a(P, K.ball(0.108, 16, 12), [0, 1.285, 0.01], undefined, [0.86, 1.14, 0.98], skin); a(P, K.ball(0.115, 16, 10), [0, 1.315, -0.014], [-0.32, 0, 0], [0.88, 1.02, 0.98], hair);
      for (const d of [-1, 1]) a(P, K.ball(0.024, 8, 6), [d * 0.094, 1.28, 0.004], undefined, [0.5, 1.2, 0.8], skin);
      if (parentM) return a;
      for (const d of [-1, 1]) { a(M.cloth, K.cap(0.05, 0.2), [d * 0.235, 0.87, 0.03], [-0.25, 0, d * 0.1], undefined, suit); a(M.cloth, K.cap(0.042, 0.2), [d * 0.215, 0.755, 0.17], [1.45, 0, -d * 0.2], undefined, suit); a(P, K.ball(0.044, 10, 8), [d * 0.175, 0.76, 0.33], undefined, [0.9, 0.6, 1.2], skin); }
      return a;
    };
    // auctioneer: faces the hall, right arm swings the gavel
    K.at([PX, DH, PZ], [0, PR, 0]);
    {
      const q = [0.02, 0, -0.5]; const suit = 0x1c2f78; const a = person(q, 0, false, suit, 1, true); const P = M.plain;
      for (const d of [-1, 1]) { a(M.cloth, K.cap(0.075, 0.7), [d * 0.09, 0.03, 0], undefined, undefined, 0x141d45); a(P, K.box(0.1, 0.07, 0.26, 0.03), [d * 0.09, -0.385, 0.04], undefined, undefined, 0x0b0b10); a(P, K.ball(0.012, 8, 6), [d * 0.036, 1.3, 0.106], undefined, undefined, 0x120c0a); a(P, K.box(0.036, 0.008, 0.012, 0.003), [d * 0.036, 1.325, 0.108], undefined, undefined, 0x120c0a); }
      a(P, K.ball(0.016, 8, 8), [0, 1.275, 0.118], undefined, [0.8, 1.3, 1], SKIN[1]); a(P, K.box(0.05, 0.008, 0.01, 0.003), [0, 1.228, 0.105], undefined, undefined, 0x6b2f2a);
      a(P, K.box(0.1, 0.26, 0.02, 0.008), [0, 0.96, 0.124], [0.08, 0, 0], undefined, 0xf4f4f4); a(P, K.box(0.036, 0.26, 0.02, 0.008), [0, 0.95, 0.134], [0.08, 0, 0], undefined, 0xff7a1a);
      for (const d of [-1, 1]) a(M.cloth, K.box(0.055, 0.27, 0.022, 0.008), [d * 0.07, 0.95, 0.13], [0.08, 0, -d * 0.2], undefined, 0x14235c);
      a(M.cloth, K.cap(0.052, 0.2), [0.245, 0.86, 0.05], [-0.35, 0, 0.12], undefined, suit); a(M.cloth, K.cap(0.044, 0.18), [0.22, 0.76, 0.2], [1.35, 0, -0.2], undefined, suit); a(P, K.ball(0.046, 10, 8), [0.18, 0.78, 0.35], undefined, [0.9, 0.6, 1.2], SKIN[1]);
      a(M.cloth, K.cap(0.052, 0.18), [-0.265, 0.88, 0.05], [-0.5, 0, -0.2], undefined, suit);
    }
    K.build(scene);
    h.arm = new T.Group(); h.arm.rotation.order = 'YXZ';
    { // forearm + gavel, hinged at the elbow; at angle 0 the gavel head rests on the sound block
      const hold = new T.Group(); hold.position.set(PX, DH, PZ); hold.rotation.y = PR; scene.add(hold); hold.add(h.arm); h.arm.position.set(-0.29, 1.2, -0.42);
      K.add(M.cloth, K.cap(0.045, 0.16), [0, 0.03, 0.1], [Math.PI / 2, 0, 0], undefined, 0x1c2f78, 2).add(M.plain, K.cyl(0.044, 0.044, 0.03, 14), [0, 0.035, 0.205], [Math.PI / 2, 0, 0], undefined, 0xf4f4f4).add(M.plain, K.ball(0.05, 12, 10), [0, 0.04, 0.25], undefined, [0.9, 0.9, 1.1], SKIN[1])
        .add(M.wood, K.lathe([[0.012, 0], [0.018, 0.03], [0.012, 0.08], [0.011, 0.24], [0.016, 0.26]], 12), [-0.0, 0.05, 0.22], [Math.PI / 2, 0, 0], undefined, 0xffc8a0)
        .add(M.wood, K.lathe([[0, -0.1], [0.05, -0.1], [0.056, -0.09], [0.056, -0.065], [0.042, -0.05], [0.046, 0], [0.042, 0.05], [0.056, 0.065], [0.056, 0.09], [0.05, 0.1], [0, 0.1]], 24), [0, 0.05, 0.47], undefined, [0.9, 0.9, 0.9], 0xffc8a0).add(M.brass, K.ring(0.043, 0.007, 28), [0, 0.05, 0.47], [Math.PI / 2, 0, 0]);
      K.build(h.arm);
    }

    // --- the player on the block: a hexagon badge on a lit pedestal
    const BX = 0; const BZ = SZ + 0.5;
    K.at([BX, DH, BZ]).add(M.wood, K.lathe([[0.62, 0], [0.62, 0.06], [0.56, 0.1], [0.42, 0.14], [0.36, 0.3], [0.36, 0.52], [0.44, 0.62], [0.5, 0.66], [0.5, 0.72], [0, 0.72]], 6), [0, 0, 0], [0, Math.PI / 6, 0], undefined, 0x7080b8)
      .add(M.brass, K.lathe([[0.5, 0.7], [0.53, 0.72], [0.53, 0.75], [0.44, 0.76]], 6), [0, 0, 0], [0, Math.PI / 6, 0]).add(M.accent, K.lathe([[0.63, 0.02], [0.645, 0.03], [0.63, 0.045]], 6), [0, 0, 0], [0, Math.PI / 6, 0]).add(M.gold, K.cyl(0.3, 0.3, 0.02, 6), [0, 0.755, 0], [0, Math.PI / 6, 0]);
    K.build(scene);
    h.badge = new T.Group(); h.badge.position.set(BX, DH + 1.62, BZ); scene.add(h.badge);
    const hex = (r, hole) => { const s = new T.Shape(); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); if (hole) { const o = new T.Path(); for (let i = 0; i < 6; i++) { const a = -i / 6 * Math.PI * 2 + Math.PI / 6; o[i ? 'lineTo' : 'moveTo'](Math.cos(a) * hole, Math.sin(a) * hole); } o.closePath(); s.holes.push(o); } return s; };
    const ext = (s, d, b) => new T.ExtrudeGeometry(s, { depth: d, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 1 }).translate(0, 0, -d / 2);
    K.add(M.brass, ext(hex(0.76, 0.66), 0.1, 0.035)).add(M.steel, ext(hex(0.66), 0.05, 0.01), undefined, undefined, undefined, 0x24305c).add(M.accent, ext(hex(0.645, 0.622), 0.085, 0.004)); K.build(h.badge);
    h.face = canvasTex(256, 256); const fg = new T.ShapeGeometry(hex(0.615)); { const p = fg.attributes.position; const u = fg.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 1.24 + 0.5, p.getY(i) / 1.24 + 0.5); }
    const fm = new T.MeshStandardMaterial({ map: h.face.t, emissiveMap: h.face.t, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.25, metalness: 0.1 });
    for (const s of [0, 1]) { const m = new T.Mesh(fg, fm); m.position.z = s ? -0.045 : 0.045; m.rotation.y = s * Math.PI; h.badge.add(m); }

    // --- trophy (our own shape) on a plinth
    K.at([2.45, DH, -0.8], [0, -0.3, 0]).add(M.wood, K.box(0.86, 0.12, 0.86, 0.03), [0, 0.06, 0]).add(M.wood, K.box(0.66, 0.8, 0.66, 0.04), [0, 0.5, 0], undefined, undefined, 0xffffff, 1.4).add(M.brass, K.box(0.72, 0.04, 0.72, 0.012), [0, 0.91, 0]).add(M.accent, K.box(0.68, 0.025, 0.68, 0.006), [0, 0.13, 0]).add(M.brass, K.box(0.36, 0.2, 0.02, 0.006), [0, 0.52, 0.335])
      .add(M.brass, K.lathe([[0, 0], [0.24, 0], [0.24, 0.05], [0.2, 0.08], [0.09, 0.13], [0.05, 0.2], [0.075, 0.25], [0.05, 0.3], [0.07, 0.36], [0.2, 0.46], [0.27, 0.62], [0.29, 0.82], [0.32, 0.9], [0.305, 0.905], [0.27, 0.82], [0.24, 0.62], [0.12, 0.48], [0, 0.46]], 56), [0, 0.93, 0]);
    for (const s of [-1, 1]) K.add(M.brass, new T.TubeGeometry(new T.CatmullRomCurve3([[0.26, 0.8, 0], [0.42, 0.84, 0], [0.47, 0.7, 0], [0.38, 0.54, 0], [0.18, 0.46, 0]].map(([x, y, z]) => new T.Vector3(x * s, y + 0.93, z))), 28, 0.02, 10));
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; K.add(M.brass, K.ball(0.022, 10, 8), [Math.sin(a) * 0.245, 0.99, Math.cos(a) * 0.245]); }

    K.build(scene);
    // --- ten team tables around the stage
    h.teams = {}; const atlas = canvasTex(1024, 512); h.atlas = atlas;
    TEAMS.forEach((t, i) => {
      const a = (i - 4.5) * 0.31; const r = 6.5; const x = Math.sin(a) * r; const z = SZ + Math.cos(a) * r; const c1 = t.c1; const c2 = t.c2;
      K.at([x, 0, z], [0, a, 0]);
      K.add(M.cloth, K.box(1.62, 0.7, 0.66, 0.03), [0, 0.36, 0], undefined, undefined, c1, 2).add(M.wood, K.box(1.72, 0.05, 0.76, 0.02), [0, 0.735, 0], undefined, undefined, 0xd8c8c0, 1.2).add(M.cloth, K.box(1.63, 0.09, 0.67, 0.02), [0, 0.62, 0], undefined, undefined, c2, 2).add(M.brass, K.box(1.735, 0.012, 0.775, 0.005), [0, 0.71, 0]);
      for (const s of [-1, 1]) {
        const px = s * 0.43; const pz = 0.72; const suit = new T.Color(s > 0 ? 0x1a2036 : c1).multiplyScalar(s > 0 ? 1 : 0.55);
        person([px, 0, pz], Math.PI, true, suit, i * 2 + (s > 0 ? 1 : 0));
        // chair: padded seat and back, five-star base
        K.add(M.leather, K.box(0.5, 0.09, 0.48, 0.035), [px, 0.44, pz + 0.02], undefined, undefined, 0x39415f, 2).add(M.leather, K.box(0.48, 0.5, 0.08, 0.035), [px, 0.78, pz + 0.25], [0.12, 0, 0], undefined, 0x39415f, 2).add(M.steel, K.cyl(0.025, 0.025, 0.34, 10), [px, 0.24, pz]);
        for (let k = 0; k < 5; k++) { const b = k / 5 * Math.PI * 2; K.add(M.steel, K.box(0.03, 0.03, 0.26, 0.01), [px + Math.sin(b) * 0.13, 0.07, pz + Math.cos(b) * 0.13], [0, b, 0]).add(M.plain, K.ball(0.028, 8, 6), [px + Math.sin(b) * 0.25, 0.03, pz + Math.cos(b) * 0.25], undefined, undefined, 0x101218); }
        for (const d of [-1, 1]) K.add(M.steel, K.box(0.04, 0.03, 0.3, 0.012), [px + d * 0.26, 0.66, pz], undefined, undefined, 0x20263c);
        K.add(M.steel, K.box(0.34, 0.014, 0.23, 0.005), [px, 0.77, 0.12], undefined, undefined, 0xb8c0d8).add(M.steel, K.box(0.34, 0.22, 0.012, 0.005), [px, 0.885, -0.02], [-0.25, 0, 0], undefined, 0xb8c0d8).add(M.screen, K.box(0.31, 0.19, 0.003, 0.001), [px, 0.886, -0.012], [-0.25, 0, 0]);
        K.add(M.glass, K.lathe([[0, 0], [0.032, 0], [0.036, 0.11], [0.033, 0.11], [0.029, 0.008]], 16), [px + s * 0.27, 0.762, 0.05]).add(M.glass, K.lathe([[0, 0], [0.034, 0.005], [0.034, 0.15], [0.014, 0.2], [0.014, 0.225]], 16), [px + s * 0.29, 0.762, -0.12], undefined, undefined, 0xa8d8ff).add(M.plain, K.cyl(0.016, 0.016, 0.025, 12), [px + s * 0.29, 0.995, -0.12], undefined, undefined, c1);
        K.add(M.plain, K.box(0.2, 0.008, 0.27, 0.003), [s * 0.08, 0.765, 0.2], [0, s * 0.2, 0], undefined, 0xe8ecf6);
      }
      K.add(M.brass, K.cyl(0.09, 0.1, 0.03, 20), [0, 0.775, -0.2]).add(M.brass, K.cyl(0.014, 0.014, 0.6, 10), [0, 1.06, -0.2]).add(M.steel, K.box(0.72, 0.31, 0.046, 0.014), [0, 1.5, -0.2], undefined, undefined, 0x20263c);
      // lit name sign
      const X = atlas.x; const cx = (i % 4) * 256; const cy = (i >> 2) * 128; X.fillStyle = c1; X.fillRect(cx, cy, 256, 128); X.fillStyle = c2; X.fillRect(cx, cy + 112, 256, 16);
      const g = new T.PlaneGeometry(0.67, 0.26); const u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setXY(k, (cx + u.getX(k) * 256) / 1024, 1 - (cy + (1 - u.getY(k)) * 128) / 512);
      const sg = new T.Group(); sg.position.set(x, 0, z); sg.rotation.y = a; scene.add(sg);
      const sign = new T.Mesh(g, new T.MeshBasicMaterial({ map: atlas.t })); sign.position.set(0, 1.5, -0.174); sg.add(sign);
      // paddle: hinged at the wrist, lies flat until the team bids
      const pg = new T.Group(); pg.position.set(0.72, 0.84, 0.5); sg.add(pg); const ink = canvasTex(128, 128); const k3 = kit();
      k3.add(M.cloth, k3.cap(0.043, 0.2), [0, 0.0, 0], undefined, undefined, 0x1a2036, 2).add(M.plain, k3.ball(0.048, 12, 10), [0, 0.17, 0], undefined, undefined, SKIN[(i * 2 + 1) % 4]).add(M.wood, k3.lathe([[0, 0], [0.024, 0.01], [0.018, 0.08], [0.02, 0.26]], 12), [0, 0.13, 0]).add(M.plain, k3.lathe([[0, -0.018], [0.215, -0.018], [0.23, -0.008], [0.23, 0.008], [0.215, 0.018], [0, 0.018]], 40), [0, 0.58, 0], [Math.PI / 2, 0, 0], undefined, c1).add(M.brass, k3.ring(0.228, 0.012, 48), [0, 0.58, 0]); k3.build(pg);
      const disc = new T.Mesh(new T.CircleGeometry(0.205, 40), new T.MeshBasicMaterial({ map: ink.t, color: new T.Color(1.25, 1.25, 1.25) })); disc.position.set(0, 0.58, 0.02); pg.add(disc);
      pg.visible = false; h.teams[t.id] = { x, z, sign, pg, ink, up: 0, until: 0, lit: 0 };
    });
    K.build(scene, true, 1);

    // --- light: warm key with shadows, blue and orange rims, soft fill
    const spot = (hex, k, p, q, ang, pen = 0.6) => { const l = new T.SpotLight(hex, k, 0, ang, pen); l.position.set(...p); l.target.position.set(...q); scene.add(l, l.target); l.target.updateMatrixWorld(); return l; };
    h.key = spot(0xfff0dc, 1.5, [1.5, 11, 9], [0, 0.6, 0.6], 0.66); h.key.castShadow = true; Object.assign(h.key.shadow.camera, { near: 4, far: 22 }); h.key.shadow.bias = -0.0006; h.key.shadow.normalBias = 0.03; G.shadowFrom(h.key);
    h.rim = spot(0xff7a1a, 0.9, [9, 6, -4], [-1, 1, 1], 0.7); spot(0x3f78ff, 1.3, [-9, 6.5, -4], [1, 1, 1], 0.7); h.block = spot(0xffffff, 1.2, [0, 7, 3], [0, 1.9, BZ], 0.13, 0.8);
    scene.add(new T.HemisphereLight(0x5f86ff, 0x1a0e08, 0.35)); scene.background = new T.Color(0x01030b);
    return h;
  }

  // ---------- pictures on the wall, badge and signs ----------
  function drawWall() {
    if (!H) return; const { x, c, t } = H.led; const W = c.width; x.clearRect(0, 0, W, c.height); x.textAlign = 'center'; x.textBaseline = 'middle';
    const lot = st.lot;
    H.badge.visible = !!lot && inAuction();
    if (H.badge.visible) { // the other screens have their own title over the wall: lights only
      x.fillStyle = '#e4ebff'; fit(x, lot.name.toUpperCase(), 104, 1060); x.fillText(lot.name.toUpperCase(), W / 2, 76);
      x.fillStyle = '#ffb627'; fit(x, st.bid, 176, 1000); x.fillText(st.bid, W / 2, 216);
      const tm = teamById[st.team]; const label = st.note || (tm ? tm.name.toUpperCase() : '');
      if (label) { fit(x, label, 58, 900); const w = x.measureText(label).width + 90; x.fillStyle = tm ? tm.c1 : '#3a4670'; x.beginPath(); x.moveTo(W / 2 - w / 2 + 16, 312); x.lineTo(W / 2 + w / 2 + 16, 312); x.lineTo(W / 2 + w / 2 - 16, 392); x.lineTo(W / 2 - w / 2 - 16, 392); x.fill(); x.fillStyle = tm ? tm.ink : '#fff'; x.fillText(label, W / 2, 354); }
    }
    t.needsUpdate = true;
  }
  function drawBadge() {
    if (!H) return; const { x, t } = H.face; const l = st.lot || { ini: '₹', c1: '#0b4ea2', c2: '#ffb627', ink: '#fff' }; const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, l.c1); g.addColorStop(1, l.c1);
    x.fillStyle = g; x.fillRect(0, 0, 256, 256); x.fillStyle = l.c2; x.fillRect(0, 196, 256, 60); x.fillStyle = l.ink; x.textAlign = 'center'; x.textBaseline = 'middle'; fit(x, l.ini, 128, 200); x.fillText(l.ini, 128, 112); t.needsUpdate = true;
  }
  function drawSigns() {
    const { x, t } = H.atlas; x.textAlign = 'center'; x.textBaseline = 'middle';
    TEAMS.forEach((tm, i) => { x.fillStyle = tm.ink; fit(x, tm.id, 92, 230); x.fillText(tm.id, (i % 4) * 256 + 128, (i >> 2) * 128 + 60); }); t.needsUpdate = true;
  }
  function drawPaddle(id, amt) {
    const T = teamById[id]; const { x, t } = H.teams[id].ink; x.fillStyle = T.c1; x.fillRect(0, 0, 128, 128); x.fillStyle = T.ink; x.textAlign = 'center'; x.textBaseline = 'middle'; fit(x, amt, 58, 108); x.fillText(amt, 64, 68); t.needsUpdate = true;
  }

  // ---------- camera: fits the stage into the free part of the screen ----------
  const inAuction = () => document.body.dataset.screen === 'auction';
  const view = { w: 0, h: 0, cx: 0, cy: 0, f: 1 };
  function layout() {
    if (!G) return; const w = window.innerWidth; const h = window.innerHeight;
    if (w !== view.w || h !== view.h) { view.w = w; view.h = h; G.resize(w, h); }
    let r = { left: 0, top: 0, width: w, height: h * 0.8 }; let WM = 10; let HM = 6.5;
    if (inAuction()) {
      const app = $('app').getBoundingClientRect(); const band = $('stage3d').getBoundingClientRect();
      if (band.height > 0) { r = { left: 0, top: band.top + window.scrollY, width: w, height: band.height }; WM = 8.4; HM = 5.9; } else { r = { left: 0, top: 0, width: app.left, height: h }; WM = 13; HM = 8.6; }
    }
    view.f = Math.min(r.width / WM, r.height / HM) * 18.2; view.cx = r.left + r.width / 2; view.cy = r.top + r.height / 2;
    kick();
  }
  function aim(dt) {
    const c = G.camera; const h = H; const calm = still.matches; const a = inAuction(); const k = 1 - Math.exp(-dt * 1.6);
    const lead = a && !calm && st.team && h.teams[st.team]; h.pan += ((lead ? lead.x * 0.11 : 0) - h.pan) * k; h.zoom += ((a && !calm ? st.heat : 0) - h.zoom) * k;
    const s = calm ? 0 : Math.sin(h.t * 0.16) * 0.7; c.position.set(s + h.pan * 1.4, 4.9 + (calm ? 0 : Math.sin(h.t * 0.11) * 0.15), 17 - h.zoom * 1.6); c.lookAt(h.pan, 2.75, -1.2);
    c.aspect = view.w / view.h; c.fov = 2 * Math.atan(view.h / 2 / view.f) * 180 / Math.PI; c.setViewOffset(view.w, view.h, view.w / 2 - view.cx, view.h / 2 - view.cy, view.w, view.h);
  }

  // ---------- frame ----------
  let last = 0; let slow = 0; let frames = 0; let since = 0; let lazy = 0; let full = false;
  function step(dt) {
    const h = H; const M = h.M; h.t += dt; const calm = still.matches; const ease = (r) => 1 - Math.exp(-dt * r); const now = performance.now();
    h.accent.lerp(h.accentTo, ease(5)); h.pulse = Math.max(0, h.pulse - dt * 1.4); h.glow += (st.heat - h.glow) * ease(3);
    const beat = calm ? 1 : 1 + Math.sin(h.t * (2 + h.glow * 6)) * (0.08 + h.glow * 0.22);
    M.accent.color.copy(h.accent).multiplyScalar(3.4 * beat + h.pulse * 7); h.rim.color.copy(h.accent); h.rim.intensity = 0.9 + h.glow * 0.8 + h.pulse * 1.6;
    h.wallU.uT.value = calm ? 0 : h.t; h.wallU.uHeat.value = h.glow; h.wallU.uP.value = h.pulse > 0 ? 1 - h.pulse : 0; G.flash = calm ? 0 : h.pulse * 0.35;
    for (const b of h.beams) { const s = calm ? 0 : h.t * (0.35 + h.glow * 0.7) + b.i * 1.3; b.g.rotation.set(Math.sin(s) * 0.2 + (b.i % 2 ? 0.05 : -0.32), 0, b.x * 0.05 + Math.cos(s * 0.8) * 0.2); }
    // badge: slow swing, one full turn for each new lot
    h.spin *= 1 - ease(3.2); h.badge.rotation.y = (calm ? 0 : Math.sin(h.t * 0.6) * 0.3) + (calm ? 0 : h.spin); h.badge.position.y = 0.36 + 1.62 + (calm ? 0 : Math.sin(h.t * 1.3) * 0.03);
    // gavel: raised with the call, then down on the block
    if (h.knock > 0) { h.knock -= dt; if (h.knock <= 0 && h.pulseOnHit) { h.pulse = 1; h.pulseOnHit = false; } }
    const raise = -0.35 - st.call * 0.28; const want = h.knock > 0.2 ? -1.35 : h.knock > -0.12 ? 0 : raise; if (h.knock <= 0 && h.knock > -0.12) h.knock -= dt;
    h.arm.rotation.x += (want - h.arm.rotation.x) * ease(want === 0 ? 38 : 9);
    for (const id in h.teams) {
      const o = h.teams[id]; const up = now < o.until ? 1 : 0; o.up += (up - o.up) * ease(up ? 12 : 7); o.pg.visible = o.up > 0.02; o.pg.rotation.x = -1.5 * (1 - o.up); o.pg.position.y = 0.84 + o.up * 0.36;
      o.lit += ((st.team === id && inAuction() ? 1 : 0) - o.lit) * ease(6); o.sign.material.color.setScalar(0.75 + o.lit * 1.9);
    }
    aim(dt);
  }
  function frame(ts) {
    raf = 0; if (!on || document.hidden || !SHOW.includes(document.body.dataset.screen)) return;
    raf = requestAnimationFrame(frame);
    // 30 a second unless the GPU is quick, and outside the auction: it is a backdrop, so save the battery
    const gap = last ? ts - last : 33; if ((!full || !inAuction()) && gap < 28) return;
    last = ts; const dt = Math.min(0.1, gap / 1000);
    step(dt); G.render();
    // too slow for this device: step the quality down, and at the bottom go back to the flat hall
    if (gap < 400 && ts > lazy) { frames++; since += gap; if (frames >= 40) { const avg = since / frames; frames = since = 0; slow = avg > 46 ? slow + 1 : 0; if (slow >= 3) { slow = 0; if (G.q > 0) G.setQuality(G.q - 1, view.w, view.h); else if (avg > 75) stop(); } } }
  }
  function kick() { if (on && !raf) { last = 0; lazy = performance.now() + 1500; raf = requestAnimationFrame(frame); } }

  // ---------- start and stop ----------
  const script = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
  async function start() {
    if (on || loading) return; loading = true;
    try {
      if (!G) {
        const v = document.querySelector('script[src*="hall.js"]').src.split('?')[1] || '';
        if (!globalThis.THREE) await script('js/vendor/three.min.js?' + v);
        await Promise.all(['40px Anton', '800 40px Mukta'].map((f) => document.fonts.load(f, 'A₹'))).catch(() => {});
        G = IPLA.hallGfx($('hall3d')); if (!G) throw new Error('no WebGL2');
        H = build(); Object.assign(H, { pan: 0, zoom: 0, pulse: 0, glow: 0, spin: 0, knock: -1 });
        view.w = window.innerWidth; view.h = window.innerHeight; G.setQuality(2, view.w, view.h); layout();
        drawSigns(); drawWall(); drawBadge(); step(0.016);
        // pick the best level that leaves the GPU room for the page itself
        let q = matchMedia('(pointer: coarse)').matches ? 1 : 2; let ms;
        for (; ; q--) { G.setQuality(q, view.w, view.h); G.render(); await new Promise((r) => setTimeout(r, 60)); ms = G.bench(); if (ms < 21 || q === 0) break; }
        full = ms < 9;
        $('hall3d').addEventListener('webglcontextrestored', kick);
      }
      if (!pref()) return; // switched off again while loading
      on = true; root.classList.add('has3d'); drawWall(); drawBadge(); layout();
    } catch (e) { console.warn('3D hall off:', e); G = null; $('btn3d').hidden = true; } finally { loading = false; paintBtn(); }
  }
  function stop() { on = false; cancelAnimationFrame(raf); raf = 0; root.classList.remove('has3d'); paintBtn(); }
  const paintBtn = () => $('btn3d').setAttribute('aria-pressed', String(on));
  $('btn3d').addEventListener('click', () => { if (on) { setPref(false); stop(); } else { setPref(true); start(); } });
  addEventListener('resize', layout);
  // the team chips and the controls arrive after the screen opens and move the free area
  if (globalThis.ResizeObserver) { const ro = new ResizeObserver(() => { if (on) layout(); }); ['board', 'stage3d'].forEach((id) => ro.observe($(id))); }
  document.addEventListener('visibilitychange', kick);

  // ---------- events from the game ----------
  const lead = (id) => { st.team = id; if (H) glowOf(id, H.accentTo); };
  IPLA.hall = {
    screen() { if (!on) return; if (!inAuction()) { lead(null); st.heat = 0; } drawWall(); layout(); },
    lot(l, base) { st.lot = l; st.bid = base; st.note = ''; st.call = 0; lead(null); if (on) { H.spin = -Math.PI * 2; for (const id in H.teams) H.teams[id].until = 0; drawWall(); drawBadge(); } },
    bid(team, amt, short) { st.bid = amt; st.call = 0; lead(team); if (on) { drawPaddle(team, short); H.teams[team].until = performance.now() + 1500; H.pulse = Math.max(H.pulse, 0.35); drawWall(); } },
    call(n) { st.call = n; },
    sold(team, amt, note) { st.bid = amt; st.note = note; st.call = 0; lead(team); if (on) { H.knock = 0.34; H.pulseOnHit = !!team; drawWall(); } },
    heat(v) { st.heat = v; },
    get state() { return { on, q: G && G.q, G, H, st, layout }; },
  };
  const boot = () => { if (pref()) start(); };
  if (document.readyState === 'complete') boot(); else addEventListener('load', boot);
})();
