// Hawai Jahaj world: the 14 airports with their real runways, taxiways and aprons, towns from
// real building outlines, trees, peak labels and landing guidance. Scene units are metres;
// the flight model works in kilometres (HJ.W speaks kilometres, HJ.T metres).
(function () {
  const HJ = window.HJ, R = HJ.R, U = R.U, T = HJ.T, N = window.NEPAL, W = (HJ.W = {});
  const V3 = THREE.Vector3; let scene, over, RWY = [], quality = 2;
  W.bounds = { X0: -480, X1: 480, Z0: -300, Z1: 276 };

  // ---------- runways ----------
  W.setAirports = function (A) {
    RWY = N.AIRPORTS.map((a) => {
      const d = A[a[0]], ax = d.a[0], az = d.a[1], bx = d.b[0], bz = d.b[1], len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len;
      return { code: a[0], name: a[1], ne: a[2], x: (ax + bx) / 2, z: (az + bz) / 2, y: (d.a[2] + d.b[2]) / 2000, ya: d.a[2] / 1000, yb: d.b[2] / 1000, elev: Math.round((d.a[2] + d.b[2]) / 2), hdg: (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360, dx, dz, len, w: d.w / 1000, d };
    }); W.RWY = RWY;
  };
  const rwLocal = W.rwLocal = (r, x, z) => { const ox = x - r.x, oz = z - r.z; return { a: ox * r.dx + oz * r.dz, c: ox * r.dz - oz * r.dx }; };
  const surf = (r, a) => r.y + (r.yb - r.ya) * a / r.len;
  W.surf = surf;
  // glide path in degrees: mountain fields are steep, and so is Kathmandu from the south, as in real life
  W.glide = (r, end) => (r.len < 0.9 ? 4.8 : r.code === 'KTM' && end < 0 ? 5.3 : 3.2);
  W.onRunway = function (x, z, slack) { for (const r of RWY) { const l = rwLocal(r, x, z); if (Math.abs(l.a) <= r.len / 2 + (slack || 0.05) && Math.abs(l.c) <= r.w / 2 + 0.012) return r; } return null; };
  W.groundY = function (x, z) {
    const h = T.heightAt(x * 1000, z * 1000) / 1000;
    for (const r of RWY) { if (Math.abs(x - r.x) > 3 || Math.abs(z - r.z) > 3) continue; const l = rwLocal(r, x, z), e = Math.max(Math.abs(l.a) - r.len / 2 - 0.02, Math.abs(l.c) - r.w / 2 - 0.004); if (e < 0.02) { const s = surf(r, l.a), k = Math.max(0, Math.min(1, e / 0.02)); return s + (h - s) * k; } }
    return h;
  };

  // ---------- one lighting model for everything that stands on the ground ----------
  const LIT = `
    varying vec3 vR, vN, vL; varying vec4 vC; uniform sampler2D tSh; uniform highp sampler2D tNoise; uniform float uShOn; uniform mat4 uShM;
    #include <packing>
    float objShadow(vec3 p){ if (uShOn < .5) return 1.; vec4 q = uShM * vec4(p, 1.); vec3 c = q.xyz / q.w; if (any(lessThan(c, vec3(0.))) || any(greaterThan(c, vec3(1.)))) return 1.;
      float s = 0.; for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) s += step(c.z - .001, unpackRGBAToDepth(textureLod(tSh, c.xy + vec2(i, j) * .0008, 0.))); vec2 e = abs(c.xy - .5); return mix(s / 9., 1., smoothstep(.42, .5, max(e.x, e.y))); }
    float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
    vec3 light(vec3 alb, vec3 n, float spec, float gl, float wrapK){ vec3 V = normalize(-vR); vec2 sh = shade(uCam + vR + vec3(0., 12., 0.)); float v = sh.x * objShadow(vR); float nl = max(dot(n, uSun), 0.), wr = max((dot(n, uSun) + .4) / 1.4, 0.);
      vec3 amb = uAmb * (.5 + .5 * n.y) * sh.y + uSunC * .06 * (1. - n.y * .5) * sh.y; vec3 H = normalize(V + uSun); return alb * (uSunC * v * mix(nl, wr, wrapK) + amb) + uSunC * v * nl * spec * pow(max(dot(n, H), 0.), gl); }`;
  const shU = { tNoise: U.tNoise, tSh: U.tSh, uShM: U.uShM, uShOn: U.uShOn, tRock: U.tRock };
  const mat = (vd, vb, fd, fb, uni, ex) => new THREE.ShaderMaterial(Object.assign({ uniforms: Object.assign({}, U, shU, uni),
    vertexShader: 'varying vec3 vR, vN, vL; varying vec4 vC;\n' + vd + '\nvoid main(){ vec3 p = position, n = normal; vC = vec4(1.); vL = position;\n' + vb + '\nvec4 mv = modelViewMatrix * vec4(p, 1.); mat3 iv = transpose(mat3(viewMatrix)); vR = iv * mv.xyz; vN = mat3(modelMatrix) * n; gl_Position = projectionMatrix * mv; }',
    fragmentShader: R.GL + LIT + fd + '\nvoid main(){ vec3 n = normalize(vN); vec3 col;\n' + fb + '\ngl_FragColor = vec4(col, 1.); }' }, ex));

  // ---------- runway surface ----------
  function numTex(r) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 512, 256); x.fillStyle = '#fff'; x.font = '800 190px Mukta, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const n = (h) => String(Math.round(((h + 360) % 360) / 10) || 36).padStart(2, '0'); [n(r.hdg), n(r.hdg + 180)].forEach((s, i) => { x.save(); x.translate(128 + i * 256, 140); x.scale(0.95, 1.2); x.fillText(s, 0, 0); x.restore(); });
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
  }
  function runway(r) {
    const L = r.len * 1000, w = r.w * 1000, big = w > 28, m = mat('', '', 'uniform sampler2D tNum, tRock; uniform vec3 uD;', `
      float u = vL.x, L = uD.x, W = uD.y, v = vL.z + L * .5, e = step(L * .5, v), vv = min(v, L - v), uu = e > .5 ? -u : u, au = abs(u); vec2 fw = fwidth(vL.xz) + .02; float ay = fw.y, ax = fw.x;
      #define BOX(a, b, x, w) (smoothstep((a) - w, (a) + w, x) * (1. - smoothstep((b) - w, (b) + w, x)))
      float g = texture(tRock, vL.xz / 7.).z, g2 = texture(tNoise, vL.xz / 90.).x, g3 = texture(tRock, vL.xz / 1.3).w;
      vec3 a = vec3(.112, .113, .116) * (.72 + .5 * g) * (.9 + .5 * g2) * (.86 + .28 * g3);
      a *= 1. - .10 * BOX(-.12, .12, abs(fract(v / 37.) - .5) * 37., ay) ;
      float rub = exp(-pow((au - 3.2) / 2.2, 2.)) * smoothstep(90., 260., vv) * (1. - smoothstep(420., 900., vv)) * step(1000., L) + exp(-pow((au - 2.) / 1.6, 2.)) * smoothstep(20., 60., vv) * (1. - smoothstep(120., 260., vv)) * step(L, 1000.); a *= 1. - .6 * rub * (.6 + .6 * g);
      float k = BOX(W * .5 - 1.5, W * .5 - .6, au, ax);
      k = max(k, BOX(6., uD.z > .5 ? 36. : 18., vv, ay) * step(au, W * .5 - 2.4) * BOX(.9, 2.7, abs(mod(au + 1.8, 3.6)), ax) * step(1.0, au));
      float nz0 = uD.z > .5 ? 44. : 24., nh = uD.z > .5 ? 13. : 9., nw = nh * .92; if (vv > nz0 && vv < nz0 + nh && au < nw * .5) k = max(k, texture(tNum, vec2((uu / nw + .5) * .5 + e * .5, (vv - nz0) / nh)).r);
      k = max(k, BOX(-.45, .45, u, ax) * step(nz0 + nh + 12., vv) * BOX(5., 35., mod(v - L * .5 + 20., 50.), ay));
      if (uD.z > .5) { k = max(k, BOX(300., 345., vv, ay) * BOX(5., 11., au, ax)); if (L > 1400.) { k = max(k, BOX(150., 172., vv, ay) * BOX(4., 9.4, au, ax) * step(.35, fract((au - 4.) / 1.8))); k = max(k, BOX(450., 472., vv, ay) * BOX(4., 7.6, au, ax) * step(.35, fract((au - 4.) / 1.8))); } }
      a = mix(a, vec3(.66, .66, .63) * (.72 + .4 * g), k * (.80 - .25 * rub)); a = mix(vec3(.16, .155, .14) * (.7 + .5 * g), a, smoothstep(0., .5, W * .5 - au));
      vec3 V = normalize(-vR); float fr = pow(1. - max(dot(V, n), 0.), 5.); col = light(a, n, .10, 26., 0.) + sky(reflect(-V, n)) * fr * .10;`, { tNum: { value: numTex(r) }, uD: { value: new V3(L, w, big ? 1 : 0) } }, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, extensions: { derivatives: true } });
    const g = new THREE.PlaneGeometry(w + 1, L, 1, 24); g.rotateX(-Math.PI / 2); const o = new THREE.Mesh(g, m); m.userData = {};
    // local +z runs along the runway from end a to end b
    const f = new V3(r.dx, (r.yb - r.ya) / r.len, r.dz).normalize(), x = new V3().crossVectors(new V3(0, 1, 0), f).normalize(), up = new V3().crossVectors(f, x), M = new THREE.Matrix4().makeBasis(x, up, f); o.quaternion.setFromRotationMatrix(M); o.position.set(r.x * 1000, r.y * 1000 + 0.03, r.z * 1000); return o;
  }

  // ---------- lights ----------
  const lampMat = new THREE.ShaderMaterial({ uniforms: Object.assign({ uPx: { value: 900 }, uK: { value: 1 } }, U), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec4 aC; attribute vec4 aD; varying vec3 vC; uniform float uPx, uK; uniform vec3 uCam; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); float d = length(mv.xyz); vec3 to = transpose(mat3(viewMatrix)) * (-mv.xyz) / d; vC = aC.rgb; float s = aC.w; if (aD.w > .5) { float an = asin(clamp(to.y, -1., 1.)) * 57.2958; vC = mix(vec3(1., .04, .02), vec3(1., .95, .85), smoothstep(-.04, .04, an - aD.w + 1.)); s *= step(.1, dot(to.xz, aD.xy)); } else if (aD.z > .5) s *= smoothstep(-.1, .2, dot(to.xz, aD.xy)); float px = uPx * s / d; gl_PointSize = clamp(px, 2.2, 26.); vC *= min(1., px / 1.1) * uK; vC *= exp(-d * .00005); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * 3.2 * pow(max(0., 1. - r), 2.2), 1.); }' });
  W.lampMat = lampMat;
  function lamps(r) {
    const p = [], c = [], d = [], L = r.len * 1000, w = r.w * 500 + 1.2, ox = r.x * 1000, oy = r.y * 1000, oz = r.z * 1000;
    const put = (a, cr, h, col, s, dir) => { p.push(a * r.dx + cr * r.dz, (surf(r, Math.max(-r.len / 2, Math.min(r.len / 2, a / 1000))) - r.y) * 1000 + h, a * r.dz - cr * r.dx); c.push(...col, s); d.push(...(dir || [0, 0, 0, 0])); };
    const W1 = [1, 0.86, 0.6], G = [0.1, 1, 0.35], Rd = [1, 0.08, 0.04], n = Math.round(L / 55);
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const a = -L / 2 + L * i / n; put(a, s * w, 0.4, W1, 0.55); }
    for (const e of [-1, 1]) { const dir = [r.dx * e, r.dz * e]; for (let i = 0; i <= 10; i++) { put(e * (L / 2 + 2), (i / 5 - 1) * w, 0.4, G, 0.7, [dir[0], dir[1], 1, 0]); put(e * (L / 2 + 1), (i / 5 - 1) * w, 0.4, Rd, 0.5, [-dir[0], -dir[1], 1, 0]); }
      if (r.w >= 0.03) for (let q = 1; q <= (r.w > 0.04 ? 14 : 7); q++) for (let i = -2; i <= 2; i++) put(e * (L / 2 + q * 30), i * 1.6 * (q === 10 ? 4 : 1), 0.8, [1, 0.95, 0.85], 0.7, [dir[0], dir[1], 1, 0]);
      const at = e * (L / 2 - Math.min(300, L * 0.22)); for (let i = 0; i < 4; i++) put(at, -e * (w + 14 + i * 6), 0.9, [1, 1, 1], 1.5, [dir[0], dir[1], 0, 1 + W.glide(r, -e) + 0.52 - i * 0.35]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 4)); g.setAttribute('aD', new THREE.Float32BufferAttribute(d, 4)); const o = new THREE.Points(g, lampMat); o.frustumCulled = false; o.position.set(ox, oy, oz); return o;
  }

  // ---------- taxiways and aprons, painted into the ground ----------
  function tarmac(r) {
    const S = 2048, size = Math.max(2.6, r.len + 1.3), x0 = r.x - size / 2, z0 = r.z - size / 2, k = S / size, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.lineJoin = x.lineCap = 'round';
    const path = (p) => { x.beginPath(); p.forEach((q, i) => { const a = (q[0] - x0) * k, b = (q[1] - z0) * k; if (i) x.lineTo(a, b); else x.moveTo(a, b); }); };
    x.globalCompositeOperation = 'lighter'; x.fillStyle = '#00ff00'; for (const p of r.d.apron) { path(p); x.closePath(); x.fill(); } x.strokeStyle = '#ff0000'; for (const t of r.d.taxi) { x.lineWidth = t[0] / 1000 * k; path(t.slice(1)); x.stroke(); }
    x.strokeStyle = '#330000'; x.lineWidth = (r.w + 0.014) * k; x.lineCap = 'butt'; path([[r.x - r.dx * r.len / 2, r.z - r.dz * r.len / 2], [r.x + r.dx * r.len / 2, r.z + r.dz * r.len / 2]]); x.stroke();
    x.strokeStyle = '#0000d0'; x.lineWidth = 0.6; for (const t of r.d.taxi) { path(t.slice(1)); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; r.dec = { t, x: x0 * 1000, z: z0 * 1000, s: 1 / (size * 1000) };
  }

  // ---------- buildings ----------
  const boxG = (() => { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); return g; })();
  const PAL = 'vec3 pal(float r){ return r < .16 ? vec3(.62, .52, .40) : r < .34 ? vec3(.40, .15, .09) : r < .5 ? vec3(.66, .63, .57) : r < .62 ? vec3(.62, .36, .30) : r < .74 ? vec3(.60, .50, .22) : r < .84 ? vec3(.36, .46, .50) : r < .92 ? vec3(.42, .52, .40) : vec3(.70, .68, .64); }';
  const houseMat = () => mat('attribute vec4 iA, iB; varying vec3 vS;', 'vS = vec3(iA.z, iB.y, iA.w); p *= vS; p.y -= (1. - position.y) * 5.; vL = vec3(position.x * iA.z, p.y, position.z * iA.w); float ca = cos(iB.z), sa = sin(iB.z); p.xz = vec2(p.x * ca - p.z * sa, p.x * sa + p.z * ca); n.xz = vec2(n.x * ca - n.z * sa, n.x * sa + n.z * ca); p += vec3(iA.x, iB.x, iA.y); vC = vec4(iB.w, normal);',
    'varying vec3 vS; ' + PAL, `float r = vC.x; vec3 nl0 = vC.yzw; float d = length(vR), fd = 1. - smoothstep(700., 2400., d); vec3 wall = pal(r) * (.8 + .35 * fract(r * 17.)); vec3 a; float sp = 0.;
      if (nl0.y > .5) { vec2 q = abs(vL.xz) / (vS.xz * .5); float rim = step(.86, max(q.x, q.y)); float tin = step(.62, fract(r * 7.7)) * step(vS.y, 8.); vec3 roof = tin > .5 ? mix(vec3(.10, .22, .38), vec3(.40, .42, .44), step(.5, fract(r * 31.))) * (.85 + .15 * sin(vL.x * 9.)) : mix(vec3(.34, .32, .29), vec3(.30, .17, .12), step(.7, fract(r * 13.))) * (.75 + .5 * h21(floor(vL.xz * .6) + r)); a = mix(roof, wall * .9, rim * (1. - tin)); sp = tin * .5;
        vec2 tk = abs(vL.xz - vS.xz * .22); if (tin < .5 && vS.y > 7. && max(tk.x, tk.y) < .9) a = vec3(.02, .02, .025); }
      else { float u = abs(nl0.x) > .5 ? vL.z : vL.x, w = abs(nl0.x) > .5 ? vS.z : vS.x; float nx = max(1., floor(w / 3.)), fx = fract((u / w + .5) * nx), fy = fract(vL.y / 3.1); float win = step(.26, fx) * step(fx, .74) * step(.30, fy) * step(fy, .78) * step(.2, vL.y); float id = h21(vec2(floor((u / w + .5) * nx) + r * 91., floor(vL.y / 3.1))); a = mix(wall * mix(1., .55, step(.93, fy)), mix(vec3(.02, .028, .035), vec3(.10, .12, .13), step(.7, id)), win * fd * .9); a = mix(a, wall * .72, (1. - fd) * .55); sp = win * fd * .6; a *= .62 + .38 * smoothstep(-.5, 4., vL.y); }
      col = light(a, n, sp, 60., 0.);`);
  let hm = null, chunks = [], bCode = null, bBusy = false, bWait = 0; const files = new Map();
  async function loadTown(r) {
    if (bBusy || performance.now() < bWait) return; bBusy = true; bCode = r.code;
    try {
      let buf = files.get(r.code); if (!buf) { const q = await fetch('data/b/' + r.code + '.bin?v=2'); if (!q.ok && q.status !== 404) throw new Error('town ' + q.status); buf = q.ok ? await q.arrayBuffer() : new ArrayBuffer(0); files.set(r.code, buf); }
      for (const c of chunks) { if (c.o) { scene.remove(c.o); c.o.geometry.dispose(); } } chunks = [];
      const n = buf.byteLength / 8, dv = new DataView(buf), p = N.project(...N.AIRPORTS.find((a) => a[0] === r.code).slice(3, 5)), m = new Map(), D = 900;
      for (let i = 0; i < n; i++) { if (i % 6000 === 5999) await new Promise((q) => setTimeout(q, 0)); const o = i * 8, x = dv.getInt16(o, true) / 3 + p.x * 1000, z = dv.getInt16(o + 2, true) / 3 + p.z * 1000, k = Math.floor(x / D) + '_' + Math.floor(z / D); let c = m.get(k); if (!c) m.set(k, (c = { x: (Math.floor(x / D) + 0.5) * D, z: (Math.floor(z / D) + 0.5) * D, b: [], o: null })); const w = dv.getUint8(o + 4), d = dv.getUint8(o + 5); c.b.push([x, z, w, d, dv.getUint8(o + 6) / 255 * Math.PI, dv.getUint8(o + 7) / 4, w * d]); }
      chunks = [...m.values()]; chunks.forEach((c) => c.b.sort((a, b) => b[6] - a[6]));
    } catch (e) { bCode = null; bWait = performance.now() + 5000; } // offline: this runs every frame, so do not ask again at once
    bBusy = false;
  }
  function makeChunk(c) {
    const n = c.b.length, A = new Float32Array(n * 4), B = new Float32Array(n * 4), y0 = T.heightAt(c.x, c.z); let top = 0;
    c.b.forEach((b, i) => { const y = T.heightAt(b[0], b[1]) - y0; A.set([b[0] - c.x, b[1] - c.z, b[2], b[3]], i * 4); B.set([y, b[5], b[4], R.rnd(Math.round(b[0]), Math.round(b[1]), 5)], i * 4); top = Math.max(top, Math.abs(y) + b[5]); });
    const g = new THREE.InstancedBufferGeometry(); g.index = boxG.index; g.attributes.position = boxG.attributes.position; g.attributes.normal = boxG.attributes.normal; g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new V3(), 700 + top);
    hm = hm || houseMat(); const o = c.o = new THREE.Mesh(g, hm); o.position.set(c.x, y0, c.z); scene.add(o); c.b = c.b.length;
  }

  // ---------- trees ----------
  const TC = 384, trees = new Map(); let tgB = null, tgP = null, tm = null, tc = [0, 0, 0];
  function treeGeo(pine, far) { // indexed, so the far version costs about 20 triangles a tree
    const P = [], Nn = [], C = [], I = [];
    const blob = (x, y, z, r, h, k, d) => { const g = new THREE.IcosahedronGeometry(1, d), a = g.attributes.position, m = new Map(); for (let i = 0; i < a.count; i++) { const v = new V3(a.getX(i), a.getY(i), a.getZ(i)), key = v.toArray().map((q) => Math.round(q * 500)).join(); let n = m.get(key); if (n == null) { n = P.length / 3; m.set(key, n); const q = 1 + (R.rnd(Math.round(v.x * 50) + 7, Math.round(v.y * 50), Math.round(v.z * 50)) - 0.5) * 0.4; P.push(x + v.x * r * q, y + v.y * h * q, z + v.z * r * q); Nn.push(v.x, v.y * 0.8 + 0.25, v.z); C.push(k * (0.58 + 0.42 * (v.y * 0.5 + 0.5))); } I.push(n); } };
    const cone = (y, r, h, k, s) => { const o = P.length / 3; for (let i = 0; i < s; i++) { const q = i / s * Math.PI * 2; P.push(Math.cos(q) * r, y - h / 2, Math.sin(q) * r); Nn.push(Math.cos(q), 0.35, Math.sin(q)); C.push(k * 0.6); } P.push(0, y + h / 2, 0); Nn.push(0, 1, 0); C.push(k * 1.1); for (let i = 0; i < s; i++) I.push(o + (i + 1) % s, o + i, o + s); };
    if (!far) { const o = P.length / 3; for (let i = 0; i < 4; i++) { const q = i / 4 * Math.PI * 2; for (const y of [-0.06, 0.32]) { P.push(Math.cos(q) * 0.03, y, Math.sin(q) * 0.03); Nn.push(Math.cos(q), 0, Math.sin(q)); C.push(-1); } } for (let i = 0; i < 4; i++) { const p = o + i * 2, n = o + ((i + 1) % 4) * 2; I.push(p, p + 1, n, n, p + 1, n + 1); } }
    if (pine) { if (far) cone(0.56, 0.22, 0.88, 0.95, 5); else { cone(0.36, 0.23, 0.46, 0.85, 7); cone(0.60, 0.175, 0.40, 0.95, 7); cone(0.82, 0.11, 0.36, 1.05, 6); } } else if (far) blob(0, 0.56, 0, 0.36, 0.42, 1, 0); else { blob(0, 0.62, 0, 0.34, 0.34, 1, 1); blob(0.20, 0.48, 0.10, 0.22, 0.2, 0.9, 0); blob(-0.18, 0.46, -0.12, 0.23, 0.2, 0.95, 0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(C, 1)); g.setIndex(I); return g;
  }
  const uTR = { value: 1600 };
  function makeTrees(i, j) {
    const x0 = i * TC, z0 = j * TC, st = 16, n = TC / st, out = []; let y0 = 0;
    const mid = T.coarse(x0 + TC / 2, z0 + TC / 2); if (mid > 4100) return { o: null };
    y0 = T.heightAt(x0 + TC / 2, z0 + TC / 2);
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const q = R.rnd(i * n + a, j * n + b, 3), x = x0 + (a + R.rnd(i * n + a, j * n + b, 4)) * st, z = z0 + (b + R.rnd(i * n + a, j * n + b, 6)) * st;
      if (!T.colourAt(x, z, tc)) return null; const [r, g, bl] = tc, L = r * 0.3 + g * 0.55 + bl * 0.15, gr = g - Math.max(r, bl); let p = gr > 6 && L < 62 ? 0.85 : gr > 4 && L < 88 ? 0.28 : L < 120 ? 0.05 : 0.02; if (q > p) continue;
      if (T.waterAt(x, z) > 0.2) continue; let bad = false; for (const w of RWY) { if (Math.abs(x / 1000 - w.x) > 3 || Math.abs(z / 1000 - w.z) > 3) continue; const l = rwLocal(w, x / 1000, z / 1000), al = Math.abs(l.a) - w.len / 2, ac = Math.abs(l.c) - w.w / 2; if (al < (w.len < 0.9 ? 0.12 : 0.6) && ac < (w.len < 0.9 ? 0.045 : 0.14)) bad = true; if (al < 0.1 && ac < 0.5 && p < 0.5) bad = true; } if (bad) continue;
      out.push(x - x0, T.heightAt(x, z) - y0, z - z0, (mid > 2300 ? 9 : 7) + 9 * R.rnd(a + i * 7, b + j * 5, 8), r / 255, g / 255, bl / 255, q / p);
    }
    if (!out.length) return { o: null };
    const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(out), 8), lod = (mid > 2200 ? tgP : tgB).map((s) => { const g = new THREE.InstancedBufferGeometry(); g.setIndex(s.index); for (const k of ['position', 'normal', 'aK']) g.setAttribute(k, s.attributes[k]); g.setAttribute('iP', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('iC', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.instanceCount = out.length / 8; g.boundingSphere = new THREE.Sphere(new V3(TC / 2, 0, TC / 2), 420); return g; });
    const o = new THREE.Mesh(lod[1], tm); o.position.set(x0, y0, z0); scene.add(o); return { o, lod };
  }
  function updateTrees(c, agl) {
    const rad = quality < 2 ? 900 : quality < 3 ? 1500 : 2000, on = agl < 1500; uTR.value = rad; const ci = Math.floor(c.x / TC), cj = Math.floor(c.z / TC), q = Math.ceil(rad / TC);
    if (!on) { for (const t of trees.values()) if (t.o) t.o.visible = false; return; }
    let made = 0; const list = []; for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const d = Math.hypot((i + ci + 0.5) * TC - c.x, (j + cj + 0.5) * TC - c.z); if (d < rad + 260) list.push([d, i + ci, j + cj]); } list.sort((a, b) => a[0] - b[0]);
    const seen = new Set(); for (const [d, i, j] of list) { const k = i + '_' + j; seen.add(k); let t = trees.get(k); if (!t && made < 2) { made++; t = makeTrees(i, j); if (t) trees.set(k, t); } if (t && t.o) { t.o.visible = true; t.o.geometry = t.lod[Math.hypot(d, agl) < 430 ? 0 : 1]; } }
    for (const [k, t] of trees) if (!seen.has(k)) { if (t.o) { scene.remove(t.o); t.lod.forEach((g) => g.dispose()); } trees.delete(k); }
  }
  W.clearNear = () => { for (const t of trees.values()) if (t.o) { scene.remove(t.o); t.lod.forEach((g) => g.dispose()); } trees.clear(); };

  W.warm = function () {
    const g = new THREE.Group(), one = (n) => new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 4, 4, 0, 8, 0, 0.5]), 4, false, n);
    hm = hm || houseMat(); const b = new THREE.InstancedBufferGeometry(); b.index = boxG.index; b.attributes.position = boxG.attributes.position; b.attributes.normal = boxG.attributes.normal; b.setAttribute('iA', one(1)); b.setAttribute('iB', one(1)); b.instanceCount = 1; g.add(new THREE.Mesh(b, hm));
    const t = new THREE.InstancedBufferGeometry(); t.setIndex(tgB[1].index); for (const k of ['position', 'normal', 'aK']) t.setAttribute(k, tgB[1].attributes[k]); t.setAttribute('iP', one(1)); t.setAttribute('iC', one(1)); t.instanceCount = 1; g.add(new THREE.Mesh(t, tm));
    const q = new THREE.PlaneGeometry(2, 2); q.setAttribute('uv2', q.attributes.uv.clone()); g.add(new THREE.Mesh(q, wallM = wallM || wallMat())); const r = runway(RWY[0]); r.position.set(0, -5, 0); g.add(r); const l = lamps(RWY[0]); l.position.set(0, 0, 0); g.add(l); return g;
  };

  // ---------- terminal, tower, hangars, windsock ----------
  let wallM = null;
  const wallMat = () => mat('attribute vec2 uv2;', 'vC = vec4(uv, uv2);', '', `vec3 a; float fd = 1. - smoothstep(900., 3000., length(vR)); if (n.y > .5) a = vec3(.42, .43, .44) * (.85 + .15 * sin(vL.x * 1.6)); else { float u = vC.x, y = vC.y; float gls = step(1.2, y) * step(y, 7.4) * step(.12, fract(u / 3.2)) * step(.08, fract(y / 3.1)); a = mix(vec3(.60, .33, .24), vec3(.62, .60, .55), step(7.6, y)); a = mix(a, vec3(.02, .035, .05), gls * mix(.6, 1., fd)); col = light(a, n, gls * .9, 90., 0.) + gls * sky(reflect(normalize(vR), n)) * .22; gl_FragColor = vec4(col, 1.); return; } col = light(a, n, .15, 40., 0.);`, {}, { side: THREE.DoubleSide });
  function structures(r) {
    const g = new THREE.Group(), ox = r.x * 1000, oy = r.y * 1000, oz = r.z * 1000; g.position.set(ox, oy, oz);
    wallM = wallM || wallMat();
    for (const t of r.d.term) {
      const p = t.slice(1).map((q) => new THREE.Vector2(q[0] * 1000 - ox, q[1] * 1000 - oz)); if (p.length < 4) continue; if (p[0].distanceTo(p[p.length - 1]) < 0.5) p.pop(); if (THREE.ShapeUtils.area(p) < 0) p.reverse();
      const cx = p.reduce((a, q) => a + q.x, 0) / p.length, cz = p.reduce((a, q) => a + q.y, 0) / p.length, y0 = T.heightAt(ox + cx, oz + cz) - oy, h = t[0] === 'tower' ? 24 : t[0] === 'hangar' ? 11 : r.w > 0.04 ? 13 : 7.5, P = [], Nn = [], uv = []; let u = 0;
      for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], l = a.distanceTo(b), nx = (b.y - a.y) / l, nz = -(b.x - a.x) / l, q = [[a, -4], [b, -4], [b, h], [a, -4], [b, h], [a, h]]; for (const [v, y] of q) { P.push(v.x, y0 + y, v.y); Nn.push(nx, 0, nz); uv.push(v === a ? u : u + l, y); } u += l; }
      for (const f of THREE.ShapeUtils.triangulateShape(p, [])) for (const i of f) { P.push(p[i].x, y0 + h, p[i].y); Nn.push(0, 1, 0); uv.push(0, h); }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ge.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ge.setAttribute('uv2', new THREE.Float32BufferAttribute(uv, 2)); g.add(new THREE.Mesh(ge, wallM));
    }
    const std = (o) => R.lit(new THREE.MeshStandardMaterial(o)), add = (ge, m, x, y, z) => { const o = new THREE.Mesh(ge, m); o.position.set(x, y, z); g.add(o); return o; };
    const ap = r.d.apron[0] || [[r.x + r.dz * 0.12, r.z - r.dx * 0.12]], c0 = ap.reduce((a, q) => [a[0] + q[0] / ap.length, a[1] + q[1] / ap.length], [0, 0]), side = Math.sign(rwLocal(r, c0[0], c0[1]).c) || 1;
    { const c = side * (r.w * 500 + (r.w > 0.04 ? 230 : r.w > 0.025 ? 150 : 62)), a = r.len * 120, x = a * r.dx + c * r.dz, z = a * r.dz - c * r.dx, y = T.heightAt(ox + x, oz + z) - oy, h = r.w > 0.04 ? 27 : 13; add(new THREE.CylinderGeometry(2.3, 3.1, h + 4, 16), std({ color: 0xd8d2c4, roughness: 0.8 }), x, y + h / 2 - 2, z); add(new THREE.CylinderGeometry(4.6, 3.6, 3.4, 12), std({ color: 0x0a1418, roughness: 0.08, metalness: 0.6 }), x, y + h + 1.7, z); add(new THREE.CylinderGeometry(5, 5, 0.6, 12), std({ color: 0xa92c22, roughness: 0.6 }), x, y + h + 3.7, z); }
    for (const e of [-1, 1]) { const a = e * (r.len * 500 - 130), c = -side * (r.w * 500 + 26), x = a * r.dx + c * r.dz, z = a * r.dz - c * r.dx, y = T.heightAt(ox + x, oz + z) - oy; add(new THREE.CylinderGeometry(0.06, 0.09, 6, 8), std({ color: 0xe8e8e8 }), x, y + 3, z); const s = add(new THREE.CylinderGeometry(0.28, 0.6, 3.6, 12, 1, true), std({ color: 0xff5a14, roughness: 0.8, side: THREE.DoubleSide }), x + 1.7, y + 5.6, z); s.rotation.z = Math.PI / 2 - 0.25; }
    // parked aircraft on the real apron
    const n = r.w > 0.04 ? 4 : r.code === 'LUA' || r.w > 0.025 ? 1 : 0, big = r.w > 0.025; for (let i = 0; i < n; i++) { const o = HJ.P.build(big && i !== 2 ? 'atr' : 'otter'), l = ap[Math.floor((i + 0.5) / n * ap.length)] || c0, x = (c0[0] * 0.55 + l[0] * 0.45) * 1000, z = (c0[1] * 0.55 + l[1] * 0.45) * 1000, q = rwLocal(r, x / 1000, z / 1000); if (Math.abs(q.c) < r.w / 2 + 0.03) continue; o.position.set(x - ox, T.heightAt(x, z) - oy + o.userData.gearDrop, z - oz); o.rotation.y = Math.atan2(-r.dx, -r.dz) + side * Math.PI / 2 + i * 0.05; HJ.P.animate(o, { thr: 0, spd: 0, gearT: 1, flaps: 0, eng: 0, y0agl: 9999 }, 0.1, 0.5); o.userData.land.forEach((q2) => { q2.visible = false; }); o.traverse((m) => { m.castShadow = false; }); g.add(o); }
    return g;
  }

  // ---------- labels ----------
  const labels = []; W.labels = labels;
  function label(text, sub, colour, x, y, z, far, big) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d'); g.textAlign = 'center'; g.shadowColor = 'rgba(0,10,25,.85)'; g.shadowBlur = 9; g.lineWidth = 5; g.strokeStyle = 'rgba(0,10,25,.35)'; g.font = '800 40px Mukta, sans-serif'; g.strokeText(text, 256, 46); g.fillStyle = colour; g.fillText(text, 256, 46); g.font = '500 28px Mukta, sans-serif'; g.fillStyle = 'rgba(255,255,255,.88)'; g.fillText(sub, 256, 82); g.fillRect(255, 98, 2, 28);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, depthWrite: false, sizeAttenuation: false, transparent: true, opacity: 0 })); s.material.color.setScalar(3); s.scale.set(big ? 0.21 : 0.17, big ? 0.0525 : 0.0425, 1); s.center.set(0.5, 0); s.position.set(x, y, z); s.visible = false; over.add(s); labels.push({ s, far, o: 0, t: 0, i: labels.length });
  }
  let li = 0;
  function updateLabels(cam, dt) {
    for (let k = 0; k < 3 && labels.length; k++) { const l = labels[li++ % labels.length], p = l.s.position, dx = p.x - cam.x, dy = p.y - cam.y, dz = p.z - cam.z, d = Math.hypot(dx, dz); l.t = 0; if (d < l.far && d > 900) { l.t = Math.min(1, (l.far - d) / 9000); const n = Math.min(60, Math.ceil(d / 600)); for (let i = 1; i < n - 1; i++) { const f = i / n; if (T.coarse(cam.x + dx * f, cam.z + dz * f) > cam.y + dy * f + 60) { l.t = 0; break; } } } }
    for (const l of labels) { l.o += (l.t - l.o) * Math.min(1, dt * 3); l.s.visible = l.o > 0.02; l.s.material.opacity = l.o * 0.92; }
  }

  // ---------- guidance: hoops down the glide path ----------
  function buildGuide() {
    const grp = new THREE.Group(), dm = (c, a) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, uniforms: { tD: { value: null }, c: { value: new THREE.Color(c) }, a: { value: a }, uR: { value: new THREE.Vector2(1, 1) }, h: { value: 0 } }, vertexShader: 'varying float vY; varying float vd; void main(){ vY = uv.y; vec4 m = modelViewMatrix * vec4(position, 1.); vd = length(m.xyz); gl_Position = projectionMatrix * m; }', fragmentShader: 'uniform highp sampler2D tD; uniform vec3 c; uniform float a, h; uniform vec2 uR; varying float vY, vd; void main(){ float k = gl_FragCoord.z > texture2D(tD, gl_FragCoord.xy / uR).r ? .0 : 1.; float f = a * k * exp(-vd * .00002) * smoothstep(30., 160., vd); if (h > .5) f *= pow(1. - vY, 1.4); gl_FragColor = vec4(c * 1.7, f); }' });
    const ringM = dm(0x38d5ff, 0.72), pilM = dm(0x38d5ff, 0.20), wpM = dm(0xffa52e, 0.85); pilM.uniforms.h.value = 1; const rings = [];
    for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(52, 1.3, 8, 56), ringM); grp.add(m); rings.push(m); }
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(26, 26, 5000, 24, 1, true), pilM), wp = new THREE.Mesh(new THREE.TorusGeometry(420, 13, 10, 72), wpM); grp.add(pil, wp); over.add(grp);
    return { grp, rings, pil, wp, mats: [ringM, pilM, wpM],
      set(r, end, w) { const tx = r.x - r.dx * end * r.len / 2, tz = r.z - r.dz * end * r.len / 2, ty = surf(r, -end * r.len / 2), slope = Math.tan(W.glide(r, end) * Math.PI / 180);
        rings.forEach((m, i) => { const d = 0.5 + i * 0.9, x = tx - r.dx * end * d, z = tz - r.dz * end * d; const y = (ty + 0.012 + d * slope) * 1000; m.position.set(x * 1000, y, z * 1000); m.visible = y > T.coarse(x * 1000, z * 1000) + 90 && !(r.len < 0.9 && d > 3.5); m.rotation.set(0, Math.atan2(r.dx, r.dz), 0); });
        pil.position.set(r.x * 1000, r.y * 1000 + 2500, r.z * 1000); wp.visible = !!w; if (w) { wp.position.set(w.x * 1000, w.y * 1000, w.z * 1000); wp.userData.w = w; } } };
  }

  // ---------- setup and per-frame work ----------
  W.build = function (sc, ov) {
    scene = sc; over = ov; tgB = [treeGeo(false), treeGeo(false, true)]; tgP = [treeGeo(true), treeGeo(true, true)];
    tm = mat('attribute vec4 iP, iC; attribute float aK; uniform float uTR; varying float vK;', 'float a = iC.w * 6.283; vec3 wp = iP.xyz + vec3(modelMatrix[3].x - uCam.x, 0., modelMatrix[3].z - uCam.z); float far = 1. - smoothstep(uTR * .72, uTR, length(wp.xz)); p *= vec3(iP.w * (.75 + .5 * iC.w), iP.w, iP.w * (.75 + .5 * iC.w)) * far; p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz; n.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * n.xz; p += iP.xyz - vec3(0., 1. - far, 0.); vC = vec4(iC.rgb, iC.w); vK = aK;', 'varying float vK;',
      'vec3 a = pow(max(vC.rgb, 0.), vec3(1.76)) * vec3(1.05, .98, .85); a = mix(a, vec3(.035, .055, .018), .45) * (.8 + .5 * vC.w) * max(vK, 0.) * 1.25; if (vK < 0.) a = vec3(.09, .065, .045); vec3 V = normalize(-vR); col = light(a, n, 0., 1., .7) + a * uSunC * pow(max(dot(-V, uSun), 0.), 5.) * .7 * shade(uCam + vR).x;', { uTR });
    tm.vertexShader = 'uniform vec3 uCam;\n' + tm.vertexShader;
    for (const r of RWY) { r.o = runway(r); scene.add(r.o); r.l = lamps(r); scene.add(r.l); label(r.name, r.ne + ' · ' + r.code, '#8fe6ff', r.x * 1000, r.y * 1000 + 180, r.z * 1000, 60000); }
    for (const k of N.PEAKS) { const p = N.project(k[2], k[3]); let bx = p.x * 1000, bz = p.z * 1000, b = -1; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const h = T.coarse(p.x * 1000 + i * 250, p.z * 1000 + j * 250); if (h > b) { b = h; bx = p.x * 1000 + i * 250; bz = p.z * 1000 + j * 250; } } label(k[0] + '  ' + k[4].toLocaleString('en') + ' m', k[1], '#ffffff', bx, Math.max(b, k[4]) + 120, bz, k[4] > 8000 ? 170000 : 90000, k[4] > 8000); }
    for (const c of N.CITIES) if (c[4] <= 2 && !RWY.some((r) => r.name === c[0])) { const p = N.project(c[2], c[3]); label(c[0], c[1], '#ffe7b0', p.x * 1000, T.coarse(p.x * 1000, p.z * 1000) + 260, p.z * 1000, 45000); }
    return buildGuide();
  };
  let near = null, stT = 0;
  W.setQuality = (q) => { quality = q; };
  W.update = function (cam, dt, agl) {
    updateLabels(cam, dt); const far = RWY.map((r) => [Math.hypot(r.x * 1000 - cam.x, r.z * 1000 - cam.z), r]).sort((a, b) => a[0] - b[0]);
    for (const [d, r] of far) { r.o.visible = d < 60000; r.l.visible = d < 30000; if (r.s) r.s.visible = d < 9000; }
    const [d, r] = far[0], sh = T.shared;
    if (d < 26000) { if (!r.dec) tarmac(r); if (near !== r) { near = r; sh.tAp.value = r.dec.t; sh.uAp.value.set(r.dec.x, r.dec.z, r.dec.s, 1); } if (bCode !== r.code) loadTown(r); if (!r.s && d < 14000 && T.tileAt(r.x * 1000, r.z * 1000).l === 8) { r.s = structures(r); scene.add(r.s); } } else if (near) { near = null; sh.uAp.value.w = 0; }
    stT -= dt; let made = false; const lim = [0, 4500, 7000, 9500, 13000][quality];
    for (const c of chunks) { const q = Math.hypot(c.x - cam.x, c.z - cam.z, Math.max(0, agl)); if (!c.o) { if (!made && q < lim && c.b.length && T.tileAt(c.x, c.z).l >= 7) { makeChunk(c); made = true; } } else { const v = q < lim; c.o.visible = v; if (v) c.o.geometry.instanceCount = Math.max(1, Math.round(c.b * Math.min(1, Math.max(0.12, 1.25 - q / lim)))); } }
    if (stT <= 0) { stT = 0.06; updateTrees(cam, agl); }
  };
})();
