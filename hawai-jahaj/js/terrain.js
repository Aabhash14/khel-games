// Hawai Jahaj terrain: all of Nepal from survey elevation and satellite photographs.
// A quadtree of map tiles (level 5 = 32 km ... level 8 = 4 km) streams in around the aircraft;
// a finer quadtree of mesh patches is drawn on top of whichever tiles have arrived.
(function () {
  const HJ = window.HJ, R = HJ.R, U = R.U, T = HJ.T = { nodes: 0 };
  const X0 = -480000, Z0 = -300000, ROOT = 1024000, X1 = 480000, Z1 = 276000;
  const GRID = 32, MAXL = 12, NMAX = 256;
  const V = '2', WORKER = 'js/tile-worker.js?v=3'; // V: map data. Players keep the tiles they have, so only bump it when the tiles change
  const Q = { base: 1, 5: 4, 6: 2, 7: 1, 8: 0.25 };
  let have = {}, base = null, work = [], nextW = 0, scene = null;
  const tiles = new Map(), ready = []; let inflight = 0;
  const key = (l, i, j) => l + '_' + i + '_' + j;

  // ---------- loading ----------
  function makeTile(l, i, j) { const s = ROOT / (1 << l); return { l, i, j, s, x: X0 + i * s, z: Z0 + j * s, cell: s / 256, bd: 1, sx: s, sz: s, state: 0, used: 0, fade: 0, parent: null }; }
  function send(t, msg) { if (!work.length) { t.err = 'no worker'; return; } t.state = 1; inflight++; const id = nextW++; const w = work[id % work.length]; w.jobs.set(id, t); w.postMessage(Object.assign({ id }, msg)); }
  function addWorker() {
    const w = new Worker(WORKER), answer = (id, m) => { const t = w.jobs.get(id); w.jobs.delete(id); arrived(t, m); };
    w.jobs = new Map();
    w.onmessage = (e) => answer(e.data.id, e.data);
    // the script itself could not be loaded: hand back its jobs and never ask it again
    w.onerror = () => { work = work.filter((o) => o !== w); for (const id of [...w.jobs.keys()]) answer(id, { err: 'worker' }); };
    work.push(w);
  }
  const abs = (u) => new URL(u, document.baseURI).href;
  function request(t) { send(t, { h: abs(`data/h/${key(t.l, t.i, t.j)}.webp?v=${V}`), s: abs(`data/s/${key(t.l, t.i, t.j)}.webp?v=${V}`), q: Q[t.l], cell: t.cell }); }
  function arrived(t, m) {
    inflight--;
    if (m.err) { t.state = 0; t.err = m.err; t.retry = performance.now() + 4000; return; }
    t.H = m.h; t.Nn = m.n; t.W = m.W; t.HH = m.H; t.mm = m.mm; t.rgb = m.rgb; t.bmp = m.sat; t.nm = m.nm; t.state = 2; ready.push(t);
  }
  function chainTex(m) { const x = new THREE.DataTexture(m[0].data, m[0].width, m[0].height, THREE.RGBAFormat); x.mipmaps = m; x.generateMipmaps = false; x.minFilter = THREE.LinearMipmapLinearFilter; x.magFilter = THREE.LinearFilter; return x; }
  function upload(t, all) { // one texture per frame
    if (!t.th) { const h = t.th = new THREE.DataTexture(t.H, t.W, t.HH, THREE.RedFormat, THREE.FloatType); h.minFilter = h.magFilter = THREE.NearestFilter; h.needsUpdate = true; R.ren.initTexture(h); const n = t.tn = chainTex(t.nm); n.anisotropy = 4; n.needsUpdate = true; R.ren.initTexture(n); t.nm = n.mipmaps = null; n.image = { width: t.W, height: t.HH }; if (!all) return false; }
    const s = t.ts = chainTex(t.bmp); s.anisotropy = R.Q > 2 ? 6 : R.Q > 1 ? 4 : 2; s.needsUpdate = true; R.ren.initTexture(s); t.sw = t.bmp[0].width; t.sh = t.bmp[0].height; t.bmp = s.mipmaps = null; s.image = { width: t.sw, height: t.sh };
    t.state = 3; t.fade = 0; t.parent = findReady(t.l - 1, t.i >> 1, t.j >> 1) || base; T.dirty = true; return true;
  }
  function drop(t) { const r = ready.indexOf(t); if (r >= 0) ready.splice(r, 1); for (const q of ['th', 'tn', 'ts']) if (t[q]) t[q].dispose(); tiles.delete(key(t.l, t.i, t.j)); T.dirty = true; for (const o of tiles.values()) if (o.parent === t) { o.parent = base; o.fade = 1; } }
  function findReady(l, i, j) { for (; l >= 5; l--, i >>= 1, j >>= 1) { const t = tiles.get(key(l, i, j)); if (t && t.state === 3) return t; } return null; }

  // Which map tiles matter from here: the same distance rule as the mesh, seen from where the
  // aircraft is and where it will be in a few seconds, in every direction.
  const want = [];
  function plan(px, pz, vx, vz) {
    want.length = 0; const now = performance.now(), seen = new Set();
    const pts = [[px, pz, 0], [px + vx * 3, pz + vz * 3, 1], [px + vx * 8, pz + vz * 8, 2]];
    for (const [x, z, w] of pts) (function rec(l, i, j) {
      const s = ROOT / (1 << l), ax = X0 + i * s, az = Z0 + j * s, dx = Math.max(ax - x, 0, x - ax - s), dz = Math.max(az - z, 0, z - az - s), d = Math.hypot(dx, dz);
      if (l >= 5) { const k = key(l, i, j); if (!have[l].has(k)) return; if (!seen.has(k)) { seen.add(k); want.push([d / s + w * 0.6 + (l - 5) * 0.25, l, i, j]); } }
      if (l < 8 && d < s * 2.3) for (let q = 0; q < 4; q++) rec(l + 1, i * 2 + (q & 1), j * 2 + (q >> 1));
    })(0, 0, 0);
    want.sort((a, b) => a[0] - b[0]);
    const cap = T.cap; let n = 0;
    for (const [, l, i, j] of want) { if (n++ > cap) break; const k = key(l, i, j); let t = tiles.get(k); if (!t) { t = makeTile(l, i, j); tiles.set(k, t); } t.used = now; if (t.state === 0 && inflight < 10 && !(t.retry > now)) request(t); }
    if (tiles.size > cap * 1.15) { const old = [...tiles.values()].filter((t) => t.state !== 1 && t.state !== 2 && t.used < now - 4000).sort((a, b) => a.used - b.used); for (let q = 0; q < old.length && tiles.size > cap; q++) drop(old[q]); }
  }
  T.cap = 110;
  T.pending = (x, z, r) => { let n = 0; for (let l = 5; l <= 8; l++) { const s = ROOT / (1 << l); for (let j = Math.floor((z - r - Z0) / s); j <= Math.floor((z + r - Z0) / s); j++) for (let i = Math.floor((x - r - X0) / s); i <= Math.floor((x + r - X0) / s); i++) { const k = key(l, i, j); if (have[l].has(k)) { const t = tiles.get(k); if (!t || t.state !== 3) n++; } } } return n; };

  let planT = 0;
  T.update = function (dt, p, v) {
    planT -= dt; if (planT <= 0) { planT = 0.2; plan(p.x, p.z, v ? v.x : 0, v ? v.z : 0); }
    if (ready.length) { if (!ready[0].th) ready.sort((a, b) => a.l - b.l); if (upload(ready[0])) ready.shift(); }
    for (const t of tiles.values()) if (t.state === 3 && t.fade < 1) t.fade = Math.min(1, t.fade + dt * 1.6);
    local(p);
  };
  T.flush = () => { while (ready.length) upload(ready.shift(), true); for (const t of tiles.values()) if (t.state === 3) t.fade = 1; };

  // ---------- heights on the CPU (metres in, metres out) ----------
  function cr(t) { const a = t * t, b = a * t; return [-0.5 * b + a - 0.5 * t, 1.5 * b - 2.5 * a + 1, -1.5 * b + 2 * a + 0.5 * t, 0.5 * b - 0.5 * a]; }
  const cl = (v, m) => (v < 0 ? 0 : v > m ? m : v);
  function sample(t, x, z) {
    const px = (x - t.x) / t.cell + t.bd, pz = (z - t.z) / t.cell + t.bd, i = Math.floor(px), j = Math.floor(pz), a = cr(px - i), b = cr(pz - j), W = t.W, H = t.H; let s = 0;
    for (let m = 0; m < 4; m++) { const r = cl(j + m - 1, t.HH - 1) * W; s += b[m] * (a[0] * H[r + cl(i - 1, W - 1)] + a[1] * H[r + cl(i, W - 1)] + a[2] * H[r + cl(i + 1, W - 1)] + a[3] * H[r + cl(i + 2, W - 1)]); }
    return s;
  }
  function chan(t, x, z, c) {
    const px = (x - t.x) / t.cell + t.bd, pz = (z - t.z) / t.cell + t.bd, i = Math.floor(px), j = Math.floor(pz), f = px - i, g = pz - j, q = (a, b) => t.Nn[(cl(b, t.HH - 1) * t.W + cl(a, t.W - 1)) * 4 + c];
    return ((q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g) / 255;
  }
  function tileAt(x, z) { const s = ROOT / 256; return findReady(8, Math.floor((x - X0) / s), Math.floor((z - Z0) / s)) || base; }
  T.tileAt = tileAt;
  T.AMP = 26;
  T.heightAt = function (x, z) { if (!base) return 0; const t = tileAt(x, z); return sample(t, x, z) + (t === base ? 0 : T.AMP * chan(t, x, z, 3) * (R.nz(x / R.S1, z / R.S1, 0) + 0.16 * R.nz(x / R.S2, z / R.S2, 0))); };
  T.coarse = (x, z) => sample(base, x, z);
  T.waterAt = (x, z) => { const t = tileAt(x, z); return t === base ? 0 : chan(t, x, z, 2); };
  T.colourAt = function (x, z, out) { const t = tileAt(x, z); if (t === base) return false; const k = (cl(Math.floor((z - t.z) / t.s * 128), 127) * 128 + cl(Math.floor((x - t.x) / t.s * 128), 127)) * 4; out[0] = t.rgb[k]; out[1] = t.rgb[k + 1]; out[2] = t.rgb[k + 2]; return true; };

  // ---------- sharper shadows near the aircraft ----------
  let locTex = null, asm = null, locX = 0, locZ = 0, locT = 0; const LC = 62.5;
  function local(p) {
    const now = performance.now(), gx = Math.round((p.x - 32000) / 4000) * 4000, gz = Math.round((p.z - 32000) / 4000) * 4000, moved = Math.hypot(p.x - 32000 - locX, p.z - 32000 - locZ);
    if (asm) { blocks(asm.n + 24); return; }
    if (R.shadeBusy() || now < locT || !(T.dirty || moved > 9000 || U.uShL.value.w === 0)) return;
    T.dirty = false; locT = now + 700; locX = gx; locZ = gz;
    if (!locTex) { locTex = new THREE.DataTexture(new Float32Array(1024 * 1024), 1024, 1024, THREE.RedFormat, THREE.FloatType); }
    asm = { n: 0, gx, gz };
  }
  T.finishLocal = (p) => { asm = null; R.dropShade(); locT = 0; T.dirty = true; local(p); if (asm) blocks(256); R.finishShade(); };
  function blocks(to) { // a few 4 km blocks per frame; they line up with every tile size
    const D = locTex.image.data, gx = asm.gx, gz = asm.gz;
    for (; asm.n < Math.min(256, to); asm.n++) { const bi = asm.n & 15, bj = asm.n >> 4;
      const wx = gx + bi * 4000, wz = gz + bj * 4000, t = findReady(6, Math.floor((wx + 8 - X0) / 16000), Math.floor((wz + 8 - Z0) / 16000)) || base, st = LC / t.cell;
      const fx = (wx - t.x) / t.cell + t.bd, fz = (wz - t.z) / t.cell + t.bd;
      for (let y = 0; y < 64; y++) { const pz = cl(fz + y * st, t.HH - 1.001), j = pz | 0, g = pz - j, o = (bj * 64 + y) * 1024 + bi * 64, r0 = j * t.W, r1 = r0 + t.W;
        for (let x = 0; x < 64; x++) { const px = cl(fx + x * st, t.W - 1.001), i = px | 0, f = px - i; D[o + x] = (t.H[r0 + i] * (1 - f) + t.H[r0 + i + 1] * f) * (1 - g) + (t.H[r1 + i] * (1 - f) + t.H[r1 + i + 1] * f) * g; } }
    }
    if (asm.n >= 256) { asm = null; locTex.needsUpdate = true; R.localShade(locTex, gx, gz, LC); }
  }

  // ---------- mesh ----------
  const vert = `
    attribute vec4 aN; varying vec3 vR; varying vec2 vL; varying float vAmp;
    uniform highp sampler2D hA, hB, nA; uniform vec4 uA, uB; uniform vec3 uOrg; uniform float uF, uCr, uLod;
    float tx(highp sampler2D t, ivec2 p){ return texelFetch(t, clamp(p, ivec2(0), textureSize(t, 0) - 1), 0).r; }
    vec4 cr(float t){ float a = t*t, b = a*t; return vec4(-.5*b+a-.5*t, 1.5*b-2.5*a+1., -1.5*b+2.*a+.5*t, .5*b-.5*a); }
    float cubic(highp sampler2D t, vec2 p){ ivec2 i = ivec2(floor(p)); vec4 a = cr(p.x - floor(p.x)), b = cr(p.y - floor(p.y)); float s = 0.;
      for (int m = 0; m < 4; m++) s += b[m] * (a.x*tx(t,i+ivec2(-1,m-1)) + a.y*tx(t,i+ivec2(0,m-1)) + a.z*tx(t,i+ivec2(1,m-1)) + a.w*tx(t,i+ivec2(2,m-1))); return s; }
    float lin(highp sampler2D t, vec2 p){ ivec2 i = ivec2(floor(p)); vec2 f = p - floor(p); return mix(mix(tx(t,i), tx(t,i+ivec2(1,0)), f.x), mix(tx(t,i+ivec2(0,1)), tx(t,i+ivec2(1,1)), f.x), f.y); }
    void main(){
      vec2 g = position.xz; float s = aN.z; vec2 w = aN.xy + g * s; vec3 e = -uOrg;   // eye in tile space
      float d0 = distance(vec3(w.x, clamp(e.y, aN.w, aN.w + 400.), w.y), e), R1 = s * 2. * uLod, k = clamp((d0 - R1 * .74) / (R1 * .24), 0., 1.);
      vec2 f = fract(g * ${GRID / 2}.) * ${(2 / GRID).toFixed(8)}; g -= f * k; w = aN.xy + g * s;
      float d = distance(w, e.xz), am = 0.; vec2 pa = (w - uA.xy) * uA.z + uA.w; float h = s < 2100. ? cubic(hA, pa) : lin(hA, pa);
      if (uF < 1.) h = mix(lin(hB, (w - uB.xy) * uB.z + uB.w), h, uF);
      if (d < 16000.) { vec2 n = uCamMod.xz + uOrg.xz + w; am = textureLod(nA, (pa + .5) / vec2(textureSize(nA, 0)), 0.).a * ${T.AMP}. * uCr * uF;
        h += am * (textureLod(tNoise, n / ${R.S1}., 0.).r * (1. - smoothstep(7000., 15000., d)) + .16 * textureLod(tNoise, n / ${R.S2}., 0.).r * (1. - smoothstep(400., 1100., d))); }
      if (position.y < 0.) h -= s * .06 + 3.;
      vL = w; vAmp = am; vR = uOrg + vec3(w.x, h, w.y); gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * vR, 1.);
    }`;
  const frag = `
    varying vec3 vR; varying vec2 vL; varying float vAmp;
    uniform highp sampler2D nA, nB; uniform sampler2D cA, cB, tRock, tSh, tAp; uniform vec4 uA, uB, uCA, uCB, uAp; uniform float uF, uShOn, uCloudShade, uSnow; uniform mat4 uShM; uniform vec4 uCl; uniform vec2 uWind;
    #include <packing>
    float shTap(vec2 uv, float z){ return step(z, unpackRGBAToDepth(textureLod(tSh, uv, 0.))); }
    float objShadow(vec3 p){ if (uShOn < .5) return 1.; vec4 q = uShM * vec4(p, 1.); vec3 c = q.xyz / q.w; if (any(lessThan(c, vec3(0.))) || any(greaterThan(c, vec3(1.)))) return 1.;
      float s = 0.; for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) s += shTap(c.xy + vec2(i, j) * .0008, c.z - .001); vec2 e = abs(c.xy - .5); return mix(s / 9., 1., smoothstep(.42, .5, max(e.x, e.y))); }
    vec3 lin3(vec3 c){ return c * (c * (c * .305306011 + .682171111) + .012522878); }
    float cloudShade(vec3 p){ float t = (mix(uCl.x, uCl.y, .35) - p.y) / uSun.y; if (t < 0.) return 1.; vec2 w = p.xz + uSun.xz * t + uWind * uT;
      float c = textureLod(tNoise, w / 43000., 0.).w * .6 + textureLod(tNoise, w / 17000. + .37, 0.).w * .4 + (textureLod(tNoise, w / 2600., 0.).x) * .10; return 1. - .72 * smoothstep(1. - uCl.z - .02, 1. - uCl.z + .20, c) * uCl.w; }
    void main(){
      float dist = length(vR); vec3 V = -vR / dist, P = uCam + vR; vec3 D = vec3(uCamMod.x + vR.x, P.y, uCamMod.z + vR.z);
      vec4 n1 = texture(tNoise, D.xz / ${R.S1}.), n2 = texture(tNoise, D.xz / ${R.S2}.), n0 = texture(tNoise, D.xz / 8192.);
      vec4 b = texture(nA, ((vL - uA.xy) * uA.z + uA.w + .5) / vec2(textureSize(nA, 0)));
      // photograph: sharpened far away, and up close its square pixels are broken up into natural edges
      vec2 wob = (n2.xw - vec2(0., .5)) * 9. + (n1.xw - vec2(0., .5)) * 8.; vec2 cuv = (vL + wob * (1. - smoothstep(1500., 6000., dist)) - uCA.xy) * uCA.zw;
      float px = max(length(dFdx(cuv)), length(dFdy(cuv))) * 512., mag = 1. - smoothstep(.12, .8, px); vec3 c = lin3(texture(cA, cuv, -.5).rgb), cb = lin3(textureLod(cA, cuv, max(1.7, log2(px) + 1.7)).rgb); c = max(mix(c + (c - cb) * .35, mix(cb, c, .62), mag), 0.);
      if (uF < 1.) { b = mix(texture(nB, ((vL - uB.xy) * uB.z + uB.w + .5) / vec2(textureSize(nB, 0))), b, uF); c = mix(lin3(texture(cB, (vL - uCB.xy) * uCB.zw).rgb), c, uF); }
      float fd = 1. - smoothstep(9000., 26000., dist), fn = 1. - smoothstep(900., 5200., dist), fm = 1. - smoothstep(60., 420., dist);
      vec2 nx = (b.xy * 255. - 128.) / 127.; vec3 N = normalize(vec3(nx.x, sqrt(max(.02, 1. - dot(nx, nx))), nx.y));
      vec2 g = -N.xz / N.y + b.a * ${T.AMP}. * (n1.yz / ${R.S1}. * fd + .16 * n2.yz / ${R.S2}. * fn); N = normalize(vec3(-g.x, 1., -g.y));
      // ---- what the photograph shows ----
      float L = dot(c, vec3(.3, .55, .15)), wat = smoothstep(.35, .65, b.z);
      float green = smoothstep(.0, .35, (c.g - max(c.r, c.b)) / max(c.g, .004)), forest = green * (1. - smoothstep(.035, .10, L)), town = smoothstep(.10, .2, L) * (1. - green) * (1. - smoothstep(2600., 3200., P.y));
      float snow = smoothstep(.34, .62, min(c.r, min(c.g, c.b))) * smoothstep(2900., 3900., P.y);
      // cloud leftovers in the low country are not snow: calm them down
      c = mix(c, vec3(.05, .062, .034) + n1.w * .02, smoothstep(.36, .6, min(c.r, min(c.g, c.b))) * (1. - smoothstep(2700., 3500., P.y)) * smoothstep(400., 900., P.y));
      { float hi = dot(c, vec3(.3, .55, .15)), low = 1. - snow; c = mix(c, c / (1. + 2.6 * max(hi - .07, 0.)) * mix(vec3(1.), vec3(1., .985, .90), smoothstep(.1, .3, hi)), low * (1. - smoothstep(4300., 5200., P.y))); }
      vec3 alb = pow(max(c, 0.), vec3(.84)) * vec3(.98, .93, .90); { float l = dot(alb, vec3(.3, .55, .15)); alb = mix(vec3(l), alb, .86); }
      // ---- fine surface the satellite cannot see ----
      vec3 aw = pow(abs(N), vec3(5.)); aw /= aw.x + aw.y + aw.z; float steep = 1. - smoothstep(.60, .82, N.y);
      vec4 far = texture(tRock, D.xz / 256.), r = texture(tRock, D.zy / vec2(16., 32.)) * aw.x + texture(tRock, D.xz / 16.) * aw.y + texture(tRock, D.xy / vec2(16., 32.)) * aw.z, q = fm > 0. ? textureGrad(tRock, D.xz / 2., dFdx(D.xz) * .5, dFdy(D.xz) * .5) : vec4(.5);
      vec3 rk = r.xyz * 2. - 1., kf = far.xyz * 2. - 1.; vec2 dn = kf.xy * (.55 * fd) + rk.xy * fn * .7 + (q.xy * 2. - 1.) * fm * .5;
      float bump = mix(.34, 1.1, steep); bump = mix(bump, 1.35, forest); bump = mix(bump, .16, snow * (1. - steep)); bump *= 1. - wat; bump *= .25 + .75 * smoothstep(0., .12, b.a + forest * .4);
      N = normalize(N + vec3(dn.x, 0., dn.y) * bump);
      float tex = mix(1., .72 + .58 * far.z, fd * (.28 + .5 * forest)) * mix(1., .55 + .95 * r.z, fn * (.55 + .35 * forest)) * mix(1., .62 + .8 * q.z, fm * .8);
      alb *= mix(1., tex, (1. - snow * .8) * (1. - wat)); alb *= 1. + (n0.w - .5) * .22 * (1. - snow);
      alb = mix(alb, alb * vec3(1.16, 1.0, .82), (n1.w - .35) * green * .5);
      alb = mix(alb, vec3(.86, .885, .92), snow * .75);
      // ---- airport tarmac ----
      vec4 ap = vec4(0.); if (uAp.w > 0.) { vec2 u = (P.xz - uAp.xy) * uAp.z; if (all(greaterThan(u, vec2(0.))) && all(lessThan(u, vec2(1.)))) { ap = texture(tAp, u); float jt = .8 + .4 * r.z * fn + .2 * (n2.w - .5);
        alb = mix(alb, vec3(.115, .118, .12) * jt, ap.r); alb = mix(alb, vec3(.24, .235, .22) * jt, ap.g * (1. - ap.r)); alb = mix(alb, vec3(.62, .42, .06), ap.b); N = normalize(mix(N, vec3(0., 1., 0.), max(ap.r, ap.g) * .9)); } }
      // ---- light ----
      vec2 sh = shade(P + vec3(0., vAmp * n1.x, 0.)); float cs = cloudShade(P), vis = sh.x * objShadow(vR) * mix(1., cs, uCloudShade), ao = sh.y;
      float nl = max(dot(N, uSun), 0.), wrap = max((dot(N, uSun) + .35) / 1.35, 0.);
      vec3 amb = uAmb * (.5 + .5 * N.y) * ao * (.75 + .25 * cs) + uSunC * .05 * ao + uGlow * .05 * ao;
      vec3 col = alb * (uSunC * vis * mix(nl, wrap * .9, max(snow * .6, forest * .35)) + amb);
      vec3 Hv = normalize(V + uSun); float nh = max(dot(N, Hv), 0.);
      col += uSunC * vis * nl * pow(nh, 50.) * .14 * snow + snow * vis * uSunC * vec3(.015, .025, .04) * pow(max(dot(-V, uSun), 0.), 3.);
      col += alb * uSunC * vis * forest * pow(max(dot(-V, uSun), 0.), 4.) * .5;     // light through leaves
      col += uSunC * vis * town * pow(max(dot(reflect(-V, normalize(N + (far.xyz - .5) * .5)), uSun), 0.), 40.) * .5; // tin roofs flashing
      if (wat > .01) { float wf = 1. - smoothstep(3000., 30000., dist); vec2 rp = (texture(tNoise, D.xz / 64. + uT * vec2(.012, .008)).yz + texture(tNoise, D.xz / 128. - uT * vec2(.006, .009)).yz) * .0011 * wf; vec3 rn = normalize(vec3(rp.x, 1., rp.y)), rd = reflect(-V, rn); rd.y = abs(rd.y); float fz = .025 + .975 * pow(1. - max(dot(V, rn), 0.), 5.);
        vec3 deep = mix(vec3(.010, .045, .055), pow(max(c, 0.), vec3(.85)) * .7, .55) * (uAmb * ao + uSunC * vis * .55); vec3 wc = mix(deep, sky(rd) * mix(.72, 1., vis), fz) + uSunC * vis * (pow(max(dot(rd, uSun), 0.), 700.) * 7. + pow(max(dot(rd, uSun), 0.), 60.) * .10); col = mix(col, wc, wat); }
      gl_FragColor = vec4(col, 1.);
    }`;
  let geo0 = null, pool = [], proto = null;
  const shared = { tNoise: U.tNoise, tRock: U.tRock, tSh: U.tSh, uShM: U.uShM, uShOn: U.uShOn, uCloudShade: { value: 1 }, tAp: { value: null }, uAp: { value: new THREE.Vector4() }, uCr: { value: 1 }, uLod: { value: 2.1 } };
  T.shared = shared;
  function buildGeo() {
    const v = [], ix = [], G = GRID;
    for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) v.push(i / G, 0, j / G);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const a = j * (G + 1) + i, b = a + 1, c = a + G + 1, d = c + 1; if ((i + j) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); }
    const edge = (f) => { const s = v.length / 3; for (let i = 0; i <= G; i++) { const [x, z] = f(i); v.push(x / G, 0, z / G, x / G, -1, z / G); } for (let i = 0; i < G; i++) { const a = s + i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } };
    edge((i) => [i, 0]); edge((i) => [G - i, G]); edge((i) => [0, G - i]); edge((i) => [G, i]);
    geo0 = { p: new THREE.Float32BufferAttribute(v, 3), i: new THREE.Uint16BufferAttribute(ix, 1) };
  }
  function batch() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', geo0.p); g.setIndex(geo0.i);
    const a = new THREE.InstancedBufferAttribute(new Float32Array(NMAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aN', a);
    const own = {}; for (const k of ['hA', 'hB', 'nA', 'nB', 'cA', 'cB']) own[k] = { value: null }; for (const k of ['uA', 'uB', 'uCA', 'uCB']) own[k] = { value: new THREE.Vector4() }; own.uOrg = { value: new THREE.Vector3() }; own.uF = { value: 1 };
    const m = new THREE.ShaderMaterial({ uniforms: Object.assign({}, U, shared, own), vertexShader: R.GL + 'uniform sampler2D tNoise; uniform vec3 uCamMod;' + vert, fragmentShader: R.GL + 'uniform highp sampler2D tNoise; uniform vec3 uCamMod;' + frag, side: THREE.DoubleSide });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; scene.add(o); return { o, a, u: own, n: 0, t: null };
  }
  function setSrc(u, h, n, c, A, CA, t, ox, oz) { // everything relative to the drawn tile's corner
    u[h].value = t.th; u[n].value = t.tn; u[c].value = t.ts; u[A].value.set(t.x - ox, t.z - oz, 1 / t.cell, t.bd); u[CA].value.set(t.x - ox, t.z - oz, 1 / t.sx, 1 / t.sz);
  }
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), box = new THREE.Box3(), use = new Map();
  let mm = [];
  function buildMinMax() {
    const L = 7, n = 1 << L, s = ROOT / n / 500; const a = new Float32Array(n * n * 2);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let lo = 1e9, hi = -1e9; for (let y = j * s; y <= (j + 1) * s; y++) for (let x = i * s; x <= (i + 1) * s; x++) { const h = base.H[cl(y, base.HH - 1) * base.W + cl(x, base.W - 1)]; if (h < lo) lo = h; if (h > hi) hi = h; } const p = Math.min(500, (hi - lo) * 0.35 + 20); a[(j * n + i) * 2] = lo - p; a[(j * n + i) * 2 + 1] = hi + p; }
    mm[L] = a;
    for (let l = L - 1; l >= 0; l--) { const m = 1 << l, b = new Float32Array(m * m * 2), c = mm[l + 1], w = m * 2; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { let lo = 1e9, hi = -1e9; for (let q = 0; q < 4; q++) { const k = ((j * 2 + (q >> 1)) * w + i * 2 + (q & 1)) * 2; lo = Math.min(lo, c[k]); hi = Math.max(hi, c[k + 1]); } b[(j * m + i) * 2] = lo; b[(j * m + i) * 2 + 1] = hi; } mm[l] = b; }
  }
  T.lod = 2.1;
  T.setQuality = (q) => { T.cap = [0, 60, 85, 110, 150][q]; T.lod = shared.uLod.value = [0, 1.3, 1.5, 1.7, 2.2][q]; };
  T.select = function (cam) {
    if (!base) return; pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    for (const b of pool) b.n = 0; use.clear(); let total = 0, bi = 0; const e = cam.position;
    const put = (t, x, z, s, lo) => {
      let b = use.get(t); if (!b || b.n >= NMAX) { b = pool[bi] || (pool[bi] = batch()); bi++; b.t = t; use.set(t, b); b.n = 0; }
      const k = b.n * 4, a = b.a.array; a[k] = x - t.x; a[k + 1] = z - t.z; a[k + 2] = s; a[k + 3] = lo; b.n++; total++;
    };
    (function rec(l, i, j, tile) {
      const s = ROOT / (1 << l), x = X0 + i * s, z = Z0 + j * s; if (x >= X1 + 1) return;
      if (l >= 5) { const t = tiles.get(key(l, i, j)); if (t && t.state === 3) tile = t; }
      let lo, hi;
      if (tile !== base && l >= tile.l) { const q = l - tile.l; if (q >= 3) { const k = (((j >> (q - 3)) & 7) * 8 + ((i >> (q - 3)) & 7)) * 2; lo = tile.mm[k]; hi = tile.mm[k + 1]; } else { const n = 8 >> q, a = (i & ((1 << q) - 1)) * n, b = (j & ((1 << q) - 1)) * n; lo = 1e9; hi = -1e9; for (let v = b; v < b + n; v++) for (let u = a; u < a + n; u++) { const k = (v * 8 + u) * 2; if (tile.mm[k] < lo) lo = tile.mm[k]; if (tile.mm[k + 1] > hi) hi = tile.mm[k + 1]; } } }
      else { const q = Math.max(0, l - 7), L = Math.min(7, l), k = ((j >> q) * (1 << L) + (i >> q)) * 2; lo = mm[L][k]; hi = mm[L][k + 1]; }
      box.min.set(x, lo - s * 0.06 - 5, z); box.max.set(x + s, hi, z + s); if (!fr.intersectsBox(box)) return;
      const dx = Math.max(x - e.x, 0, e.x - x - s), dz = Math.max(z - e.z, 0, e.z - z - s), dy = Math.max(lo - e.y, 0, e.y - hi), d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (l < MAXL && (l < 4 || d < s * T.lod * 0.98)) { const f = (e.x > x + s / 2 ? 1 : 0) | (e.z > z + s / 2 ? 2 : 0); for (const o of [0, 1, 2, 3]) { const q = f ^ o; rec(l + 1, i * 2 + (q & 1), j * 2 + (q >> 1), tile); } return; } // nearest first
      put(tile, x, z, s, lo);
    })(0, 0, 0, base);
    for (let k = 0; k < pool.length; k++) {
      const b = pool[k], on = k < bi && b.n > 0; b.o.visible = on; if (!on) continue; b.o.renderOrder = 10 + k; const t = b.t, u = b.u, p = t.fade < 1 && t.parent && (t.parent === base || t.parent.state === 3) ? t.parent : null;
      b.o.geometry.instanceCount = b.n; b.a.updateRange.count = b.n * 4; b.a.needsUpdate = true;
      u.uOrg.value.set(t.x - e.x, -e.y, t.z - e.z); setSrc(u, 'hA', 'nA', 'cA', 'uA', 'uCA', t, t.x, t.z); setSrc(u, 'hB', 'nB', 'cB', 'uB', 'uCB', p || t, t.x, t.z); u.uF.value = p ? t.fade : 1;
    }
    T.nodes = total; T.batches = bi; T.loaded = tiles.size;
  };

  // ---------- boot ----------
  T.load = async function (progress) {
    const man = await (await fetch('data/tiles.json?v=' + V)).json(); for (let l = 5; l <= 8; l++) have[l] = new Set(man[l].map((k) => l + '_' + k));
    for (let i = 0; i < Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)); i++) addWorker();
    progress(0.1);
    base = { l: 0, x: X0, z: Z0, cell: 500, bd: 0, sx: 960000, sz: 576000, s: ROOT, fade: 1, state: 0 };
    send(base, { h: abs('data/base-h.webp?v=' + V), s: abs('data/base-s.webp?v=' + V), q: Q.base, cell: 500, base: 1 });
    await new Promise((ok, no) => { const t0 = performance.now(), f = () => { if (base.state === 2) ok(); else if (base.err) no(new Error(base.err)); else if (performance.now() - t0 > 60000) no(new Error('map did not load')); else setTimeout(f, 30); }; f(); });
    progress(0.5); T.base = base;
  };
  T.start = function (sc) { scene = sc; ready.length = 0; upload(base, true); base.fade = 1; base.parent = null; U.tH.value = base.th; buildMinMax(); buildGeo(); while (pool.length < 64) pool.push(batch()); T.dirty = false; };
  T.relief = function (w, h) { // shaded relief for the maps
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h), H = base.H, W = base.W, hh = base.HH;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = cl(Math.round((i + 0.5) / w * (W - 1)), W - 2) || 1, b = cl(Math.round((j + 0.5) / h * (hh - 1)), hh - 2) || 1, o = b * W + a, y = H[o], l = cl(0.72 + ((H[o + 1] - H[o - 1]) * 0.6 + (H[o + W] - H[o - W]) * 0.6) / 1000 * 0.9, 1.5), k = (j * w + i) * 4;
      const st = [[0, 74, 98, 60], [300, 70, 100, 58], [1500, 88, 104, 66], [3000, 104, 98, 78], [4400, 128, 118, 104], [5400, 205, 212, 222], [9000, 245, 248, 252]]; let q = 0; while (q < st.length - 2 && y > st[q + 1][0]) q++; const f = cl((y - st[q][0]) / (st[q + 1][0] - st[q][0]), 1);
      for (let m = 1; m < 4; m++) im.data[k + m - 1] = (st[q][m] + (st[q + 1][m] - st[q][m]) * f) * l; im.data[k + 3] = 255; }
    x.putImageData(im, 0, 0); return c;
  };
})();
