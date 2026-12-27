// Himal Uddhar renderer: real Khumbu elevation data, CDLOD terrain, baked sun shadows and
// ambient occlusion, volumetric clouds, height fog, bloom, light shafts and filmic grading.
(function () {
  const HU = window.HU = window.HU || {};
  const R = HU.R = {};
  const W = 1536, H = 1792, C = 33.78;            // heightmap size and metres per pixel
  const HX = W / 2, HZ = H / 2;
  R.W = W; R.H = H; R.C = C;
  let hgt, amp;                                    // CPU copies used for collisions
  const N = 256, noise = new Float32Array(N * N * 4);
  R.S1 = 820; R.S2 = 97;                           // metres covered by one detail tile

  // ---------- coordinates ----------
  const X0 = 3033, Y0 = 1714, Z2 = 4096;
  R.fromLL = (lon, lat) => {
    const px = ((lon + 180) / 360 * Z2 - X0) * 256;
    const py = ((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * Z2 - Y0) * 256;
    return { x: (px - HX) * C, z: (py - HZ) * C };
  };

  // ---------- noise ----------
  function rnd(i, j, s) { let h = (i * 374761393 + j * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
  R.rnd = rnd;
  const sm = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  function pnoise(x, y, p, s) { // periodic value noise
    const i = Math.floor(x), j = Math.floor(y), u = sm(x - i), v = sm(y - j), m = (a) => ((a % p) + p) % p;
    const a = rnd(m(i), m(j), s), b = rnd(m(i + 1), m(j), s), c = rnd(m(i), m(j + 1), s), d = rnd(m(i + 1), m(j + 1), s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function makeNoise() {
    const v = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let s = 0, a = 0.5, p = 5, w = 1;
      for (let o = 0; o < 6; o++) {
        const n = pnoise(x / N * p, y / N * p, p, o + 1), r = 1 - Math.abs(n * 2 - 1);
        s += a * (0.35 * n + 0.65 * r * r) * w; w = 0.4 + 0.6 * r; a *= 0.5; p *= 2;
      }
      v[y * N + x] = s;
    }
    let mn = 1, mx = 0; for (const q of v) { if (q < mn) mn = q; if (q > mx) mx = q; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const g = (a, b) => (v[((b + N) % N) * N + (a + N) % N] - mn) / (mx - mn);
      const k = (y * N + x) * 4;
      noise[k] = g(x, y) - 0.5;
      noise[k + 1] = (g(x + 1, y) - g(x - 1, y)) * 0.5 * N;  // gradient per tile
      noise[k + 2] = (g(x, y + 1) - g(x, y - 1)) * 0.5 * N;
      noise[k + 3] = pnoise(x / N * 9, y / N * 9, 9, 40) * 0.6 + pnoise(x / N * 27, y / N * 27, 27, 41) * 0.4;
    }
  }
  function nz(u, v, ch) {
    u = (u - Math.floor(u)) * N - 0.5; v = (v - Math.floor(v)) * N - 0.5;
    const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, m = (a) => (a + N) % N;
    const q = (a, b) => noise[(m(b) * N + m(a)) * 4 + ch];
    return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g;
  }

  // ---------- height ----------
  const cl = (a, m) => a < 0 ? 0 : a > m ? m : a;
  function cr(t) { const t2 = t * t, t3 = t2 * t; return [-0.5 * t3 + t2 - 0.5 * t, 1.5 * t3 - 2.5 * t2 + 1, -1.5 * t3 + 2 * t2 + 0.5 * t, 0.5 * t3 - 0.5 * t2]; }
  function baseH(x, z) {
    const px = x / C + HX - 0.5, py = z / C + HZ - 0.5, i = Math.floor(px), j = Math.floor(py), a = cr(px - i), b = cr(py - j);
    let s = 0;
    for (let m = 0; m < 4; m++) { const row = cl(j + m - 1, H - 1) * W; s += b[m] * (a[0] * hgt[row + cl(i - 1, W - 1)] + a[1] * hgt[row + cl(i, W - 1)] + a[2] * hgt[row + cl(i + 1, W - 1)] + a[3] * hgt[row + cl(i + 2, W - 1)]); }
    return s;
  }
  function ampAt(x, z) {
    const px = x / C + HX - 0.5, py = z / C + HZ - 0.5, i = Math.floor(px), j = Math.floor(py), f = px - i, g = py - j;
    const q = (a, b) => amp[cl(b, H - 1) * W + cl(a, W - 1)];
    return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g;
  }
  R.isLake = (x, z) => ampAt(x, z) < -0.02;
  R.heightAt = (x, z) => baseH(x, z) + Math.max(0, ampAt(x, z)) * (nz(x / R.S1, z / R.S1, 0) + 0.16 * nz(x / R.S2, z / R.S2, 0));
  R.coarse = baseH;
  R.normalAt = (x, z, e) => {
    e = e || 3; const hx = R.heightAt(x + e, z) - R.heightAt(x - e, z), hz = R.heightAt(x, z + e) - R.heightAt(x, z - e);
    return new THREE.Vector3(-hx, 2 * e, -hz).normalize();
  };

  // Flat helipads and airstrips are cut into the terrain before it goes to the GPU.
  R.flats = [];
  function applyFlats() {
    for (const f of R.flats) {
      const ca = Math.cos(f.a || 0), sa = Math.sin(f.a || 0), L = f.l || f.r, r = Math.max(L, f.r) + 110;
      const cx = f.x / C + HX - 0.5, cz = f.z / C + HZ - 0.5, q = Math.ceil(r / C) + 1;
      if (f.y == null) f.y = baseH(f.x, f.z);
      for (let j = Math.floor(cz) - q; j <= cz + q; j++) for (let i = Math.floor(cx) - q; i <= cx + q; i++) {
        if (i < 0 || j < 0 || i >= W || j >= H) continue;
        const dx = (i - cx) * C, dz = (j - cz) * C, u = Math.abs(dx * ca + dz * sa), v = Math.abs(-dx * sa + dz * ca);
        const d = Math.hypot(Math.max(0, u - L), Math.max(0, v - f.r)), k = 1 - Math.min(1, Math.max(0, (d - 48) / 62)), s = k * k * (3 - 2 * k);
        const o = j * W + i; hgt[o] += (f.y - hgt[o]) * s; amp[o] *= 1 - s;
      }
    }
  }

  // ---------- textures ----------
  let texH, texN, texNoise, texRock, tex3D;
  function dtex(data, w, h, fmt, type, linear, repeat, mips) {
    const t = new THREE.DataTexture(data, w, h, fmt, type);
    t.minFilter = mips ? THREE.LinearMipmapLinearFilter : linear ? THREE.LinearFilter : THREE.NearestFilter;
    t.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter;
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.generateMipmaps = !!mips; t.needsUpdate = true; return t;
  }
  const half = (arr) => { const o = new Uint16Array(arr.length), f = THREE.DataUtils.toHalfFloat; for (let i = 0; i < arr.length; i++) o[i] = f(arr[i]); return o; };

  function buildMaps() {
    const n = new Float32Array(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const a = (i, j) => hgt[cl(y + j, H - 1) * W + cl(x + i, W - 1)];
      const dx = (a(1, -1) + 2 * a(1, 0) + a(1, 1) - a(-1, -1) - 2 * a(-1, 0) - a(-1, 1)) / (8 * C);
      const dz = (a(-1, 1) + 2 * a(0, 1) + a(1, 1) - a(-1, -1) - 2 * a(0, -1) - a(1, -1)) / (8 * C);
      const cv = (a(3, 0) + a(-3, 0) + a(0, 3) + a(0, -3)) / 4 - a(0, 0), o = y * W + x;
      n[o * 4] = dx; n[o * 4 + 1] = dz; n[o * 4 + 2] = amp[o]; n[o * 4 + 3] = Math.max(-1, Math.min(1, cv / 60));
    }
    texN = dtex(half(n), W, H, THREE.RGBAFormat, THREE.HalfFloatType, true, false, true);
    texH = dtex(hgt, W, H, THREE.RedFormat, THREE.FloatType, false);
    texNoise = dtex(half(noise), N, N, THREE.RGBAFormat, THREE.HalfFloatType, true, true, true);
    // tiling rock / snow micro surface: normal xy, height, grain
    const S = 512, hr = new Float32Array(S * S), d = new Uint8Array(S * S * 4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let s = 0, a = 0.5, p = 7;
      for (let o = 0; o < 6; o++) { const q = pnoise(x / S * p, y / S * p * 1, p, 60 + o); s += a * (1 - Math.abs(q * 2 - 1)); a *= 0.55; p *= 2; }
      hr[y * S + x] = s;
    }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const g = (a, b) => hr[((b + S) % S) * S + (a + S) % S], k = (y * S + x) * 4;
      d[k] = cl(128 + (g(x + 1, y) - g(x - 1, y)) * 900, 255); d[k + 1] = cl(128 + (g(x, y + 1) - g(x, y - 1)) * 900, 255);
      d[k + 2] = cl((g(x, y) - 0.35) * 300, 255); d[k + 3] = rnd(x, y, 9) * 255;
    }
    texRock = dtex(d, S, S, THREE.RGBAFormat, THREE.UnsignedByteType, true, true, true); texRock.anisotropy = 8; texN.anisotropy = 8; texNoise.anisotropy = 8;
    make3D();
  }
  function make3D() { // tiling cloud noise: R perlin-worley base, G fine erosion
    const S = 48, d = new Uint8Array(S * S * S * 2);
    const cells = (p, s) => { const a = []; for (let i = 0; i < p * p * p; i++) a.push([rnd(i, 1, s), rnd(i, 2, s), rnd(i, 3, s)]); return a; };
    const wor = (x, y, z, p, c) => {
      x *= p; y *= p; z *= p; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let m = 9;
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let e = -1; e < 2; e++) {
        const q = c[((i + a + p) % p) + p * (((j + b + p) % p) + p * ((k + e + p) % p))];
        const dx = i + a + q[0] - x, dy = j + b + q[1] - y, dz = k + e + q[2] - z; m = Math.min(m, dx * dx + dy * dy + dz * dz);
      } return 1 - Math.min(1, Math.sqrt(m));
    };
    const c1 = cells(3, 11), c2 = cells(6, 12), c3 = cells(12, 13);
    let o = 0;
    for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const a = wor(x / S, y / S, z / S, 3, c1), b = wor(x / S, y / S, z / S, 6, c2), c = wor(x / S, y / S, z / S, 12, c3);
      d[o++] = 255 * Math.min(1, a * 0.62 + b * 0.28 + c * 0.1); d[o++] = 255 * Math.min(1, b * 0.6 + c * 0.4);
    }
    tex3D = new THREE.Data3DTexture(d, S, S, S); tex3D.format = THREE.RGFormat; tex3D.type = THREE.UnsignedByteType;
    tex3D.minFilter = tex3D.magFilter = THREE.LinearFilter; tex3D.wrapS = tex3D.wrapT = tex3D.wrapR = THREE.RepeatWrapping; tex3D.unpackAlignment = 1; tex3D.needsUpdate = true;
  }

  // ---------- shared shader code ----------
  const U = R.U = {
    uT: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() },
    uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uStars: { value: 0 },
    uFog: { value: new THREE.Vector3(0.00003, 0.0006, 3500) }, uCam: { value: new THREE.Vector3() },
    uCl: { value: new THREE.Vector4(3300, 4100, 0.5, 1) }, uCl2: { value: new THREE.Vector4(6600, 7600, 0.3, 1) }, uWind: { value: new THREE.Vector2(8, 3) },
    tH: { value: null }, tN: { value: null }, tNoise: { value: null }, tRock: { value: null }, tCloud: { value: null }, tShade: { value: null }, uSnow: { value: 0 },
    tSh: { value: null }, uShM: { value: new THREE.Matrix4() }, uShOn: { value: 0 },
    uSpotP: { value: new THREE.Vector3() }, uSpotD: { value: new THREE.Vector3(0, -1, 0) }, uSpot: { value: 0 }, uIce: { value: new THREE.Vector4() }
  };
  const GL = `
    precision highp sampler2D; precision highp sampler3D;
    #define MAP vec2(${W}., ${H}.)
    #define CELL ${C}
    uniform float uT, uStars; uniform vec3 uSun, uSunC, uAmb, uZen, uHor, uGlow, uFog, uCam; uniform sampler2D tShade;
    vec2 muv(vec2 p){ return (p / CELL) / MAP + .5; }
    // tShade.r = altitude (km) above which the sun is visible, g = sky visibility
    float sunVis(vec3 p){ float s = textureLod(tShade, muv(p.xz), 0.).r * 1000.; return smoothstep(-30., 60., p.y - s); }
    float hg(float c, float g){ float k = 1. + g*g - 2.*g*c; return (1. - g*g) / (12.566 * k * sqrt(k)); }
    vec3 sky(vec3 d){
      float y = max(d.y, 0.), m = max(dot(d, uSun), 0.);
      vec3 c = mix(uHor, uZen, 1. - exp(-y * 4.2));
      float low = exp(-y * 7.) ;
      c += uGlow * (pow(m, 5.) * .35 * (.3 + low) + pow(m, 48.) * .55 + pow(m, 700.) * 2.5);
      return c;
    }
    vec3 fogCol(vec3 d){ float m = max(dot(d, uSun), 0.); return mix(uHor, uZen, .12) * .92 + uGlow * (pow(m, 4.) * .3 + pow(m, 24.) * .35); }
    float fogAmt(vec3 a, vec3 d, float t){ // constant haze plus exponential valley mist
      float b = uFog.y, k = d.y * .0011; float e = exp(-(a.y - uFog.z) * .0011);
      float h = abs(k * t) < 1e-3 ? t : (1. - exp(-k * t)) / k;
      return uFog.x * t + b * min(e, 6.) * max(h, 0.);
    }`;
  R.GL = GL;

  // ---------- terrain ----------
  const GRID = 32, LEVELS = 10, ROOT = W * C > H * C ? W * C : H * C;
  let tMesh, tGeo, inst, nodes = 0; const MAXI = 900; let mm = [];
  function buildMinMax() {
    // leaves of the min/max pyramid are 1792/128 = 14 px
    const L = 7; mm = []; const n = 1 << L, a = new Float32Array(n * n * 2);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      let lo = 1e9, hi = -1e9; const s = H / n, ox = (W - H) / 2;
      for (let y = Math.floor(j * s) - 1; y <= (j + 1) * s + 1; y += 1) for (let x = Math.floor(ox + i * s) - 1; x <= ox + (i + 1) * s + 1; x += 1) { const h = hgt[cl(y, H - 1) * W + cl(x, W - 1)]; if (h < lo) lo = h; if (h > hi) hi = h; }
      a[(j * n + i) * 2] = lo - 12; a[(j * n + i) * 2 + 1] = hi + 12;
    }
    mm[L] = a;
    for (let l = L - 1; l >= 0; l--) { const m = 1 << l, b = new Float32Array(m * m * 2), c = mm[l + 1], w = m * 2;
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const q = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => ((j * 2 + v) * w + i * 2 + u) * 2); b[(j * m + i) * 2] = Math.min(...q.map((k) => c[k])); b[(j * m + i) * 2 + 1] = Math.max(...q.map((k) => c[k + 1])); }
      mm[l] = b; }
  }
  const tVert = `
    attribute vec4 aN; varying vec3 vP; uniform sampler2D tH, tN, tNoise; uniform vec3 uEye;
    float hf(ivec2 p){ return texelFetch(tH, clamp(p, ivec2(0), ivec2(MAP) - 1), 0).r; }
    vec4 cr(float t){ float a=t*t, b=a*t; return vec4(-.5*b+a-.5*t, 1.5*b-2.5*a+1., -1.5*b+2.*a+.5*t, .5*b-.5*a); }
    float base(vec2 w){ vec2 p = w / CELL + MAP * .5 - .5; ivec2 i = ivec2(floor(p)); vec4 a = cr(p.x - floor(p.x)), b = cr(p.y - floor(p.y)); float s = 0.;
      for (int m = 0; m < 4; m++) s += b[m] * (a.x*hf(i+ivec2(-1,m-1)) + a.y*hf(i+ivec2(0,m-1)) + a.z*hf(i+ivec2(1,m-1)) + a.w*hf(i+ivec2(2,m-1))); return s; }
    void main(){
      vec2 g = position.xz; float s = aN.z; vec2 w = aN.xy + g * s;
      float d0 = distance(vec3(w.x, clamp(uEye.y, aN.w, aN.w + 400.), w.y), uEye);
      float R1 = s * 4.2, k = clamp((d0 - R1 * .74) / (R1 * .24), 0., 1.);
      vec2 f = fract(g * ${GRID / 2}.) * ${(2 / GRID).toFixed(8)}; g -= f * k; w = aN.xy + g * s;
      float d = distance(w, uEye.xz), am = max(textureLod(tN, muv(w), 0.).z, 0.);
      float h = base(w) + am * (textureLod(tNoise, w / ${R.S1}., 0.).r * (1. - smoothstep(5000., 11000., d)) + .16 * textureLod(tNoise, w / ${R.S2}., 0.).r * (1. - smoothstep(300., 800., d)));
      if (position.y < 0.) h -= s * .05 + 2.;
      vP = vec3(w.x, h, w.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }`;
  const tFrag = `
    varying vec3 vP; uniform sampler2D tN, tNoise, tRock, tSh; uniform mat4 uShM; uniform float uShOn, uSnow, uSpot; uniform vec3 uSpotP, uSpotD; uniform vec4 uIce;
    #include <packing>
    float shTap(vec2 uv, float z){ return step(z, unpackRGBAToDepth(textureLod(tSh, uv, 0.))); }
    float objShadow(vec3 p){ if (uShOn < .5) return 1.; vec4 q = uShM * vec4(p, 1.); vec3 c = q.xyz / q.w; if (any(lessThan(c, vec3(0.))) || any(greaterThan(c, vec3(1.)))) return 1.;
      float s = 0.; for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) s += shTap(c.xy + vec2(i, j) * .00075, c.z - .0009); vec2 e = abs(c.xy - .5); return mix(s / 9., 1., smoothstep(.42, .5, max(e.x, e.y))); }
    void main(){
      vec3 V = uCam - vP; float dist = length(V); V /= dist;
      vec4 b = texture(tN, muv(vP.xz)), n1 = texture(tNoise, vP.xz / ${R.S1}.), n2 = texture(tNoise, vP.xz / ${R.S2}.), n0 = texture(tNoise, vP.xz / 5200.);
      float fd = 1. - smoothstep(12000., 40000., dist), fn = 1. - smoothstep(900., 4200., dist), fm = 1. - smoothstep(60., 380., dist);
      vec2 g = b.xy + b.z * (n1.yz / ${R.S1}. * fd + .16 * n2.yz / ${R.S2}. * fn);
      vec3 N = normalize(vec3(-g.x, 1., -g.y)), Ng = N;
      float y = vP.y, slope = N.y, big = n0.w, mid = n1.w, fine = n2.w;
      // micro surface, projected on the dominant axes
      vec3 aw = pow(abs(Ng), vec3(5.)); aw /= aw.x + aw.y + aw.z;
      vec4 rx = texture(tRock, vP.zy * vec2(.045, .028)), ry = texture(tRock, vP.xz * .045), rz = texture(tRock, vP.xy * vec2(.045, .028));
      vec4 r = rx * aw.x + ry * aw.y + rz * aw.z;
      vec4 q = texture(tRock, vP.zy * .37) * aw.x + texture(tRock, vP.xz * .37) * aw.y + texture(tRock, vP.xy * .37) * aw.z;
      vec4 far = texture(tRock, vP.zy * vec2(.0052, .0031)) * aw.x + texture(tRock, vP.xz * .0052) * aw.y + texture(tRock, vP.xy * vec2(.0052, .0031)) * aw.z;
      vec3 t1 = vec3(0.); { vec3 k = r.xyz * 2. - 1.; vec3 kq = q.xyz * 2. - 1.; vec3 kf = far.xyz * 2. - 1.;
        vec2 dn = k.xy * fn * .9 + kq.xy * fm * .7 + kf.xy * 1.5;
        t1 = vec3(0., dn.y, dn.x) * aw.x + vec3(dn.x, 0., dn.y) * aw.y + vec3(dn.x, dn.y, 0.) * aw.z; }
      // --- rock ---
      float strata = sin((y + mid * 160. + dot(vP.xz, vec2(.09, .05))) * .055) * .5 + .5;
      vec3 rock = mix(vec3(.105, .098, .095), vec3(.25, .215, .18), smoothstep(.2, .8, big * .6 + strata * .4));
      rock = mix(rock, vec3(.36, .27, .165), smoothstep(8130., 8200., y) * (1. - smoothstep(8420., 8500., y)) * .75); // Everest's Yellow Band
      rock *= .55 + .75 * r.z * mix(1., q.z + .35, fm) + .25 * far.z;
      // --- ground cover by altitude ---
      vec3 scree = mix(vec3(.2, .185, .17), vec3(.33, .31, .285), fine) * (.7 + .5 * q.z);
      vec3 grass = mix(vec3(.135, .112, .062), vec3(.225, .185, .108), mid) * (.65 + .6 * r.z);
      vec3 wood = mix(vec3(.050, .056, .028), vec3(.088, .088, .042), fine) * (.55 + .9 * n2.x + .5);
      float jit = (big - .5) * 520. + (mid - .5) * 260.;
      vec3 ground = mix(wood, grass, smoothstep(3500., 3950., y + jit + b.w * 200.));
      { float tuft = texture(tRock, vP.xz * .93).z; ground *= mix(1., (.35 + 1.05 * q.z) * (.62 + .7 * tuft), fm) * mix(1., .7 + .6 * r.z, fn); ground = mix(ground, vec3(.20, .165, .125) * (.5 + q.z), fm * smoothstep(.56, .72, n2.x + .5 + (q.z - .5) * .3) * .7); }
      ground = mix(ground, scree, smoothstep(4500., 5000., y + jit));
      float steep = 1. - smoothstep(.6, .8, slope + (r.z - .5) * .22 + (far.z - .5) * .16);
      vec3 alb = mix(ground, rock, steep); float rough = .95;
      // --- snow ---
      float line = 5150. - uSnow + jit * .9 + N.z * 330.;
      float hold = smoothstep(.42, .68, slope + (far.z - .5) * .3 + (r.z - .5) * .16 * fn + clamp(b.w, -.2, .3) * .5 + smoothstep(6000., 7600., y) * .1);
      float snow = smoothstep(-260., 420., y - line) * hold;
      float ic = 0.;
      { vec2 e = (vP.xz - uIce.xy) / uIce.zw; ic = (1. - smoothstep(.55, 1., length(e))) ; }
      float iceface = smoothstep(5700., 6500., y) * (1. - smoothstep(.36, .6, slope)) * smoothstep(.42, .66, far.z + big * .3) * .7;
      vec3 snowC = mix(vec3(.80, .845, .90), vec3(.90, .915, .93), fine);
      vec3 iceC = mix(vec3(.30, .50, .60), vec3(.68, .80, .86), r.z);
      float crev = smoothstep(.015, .075, abs(n2.x + .06 + n1.x * .3));
      alb = mix(alb, iceC, iceface); alb = mix(alb, snowC, snow); 
      alb = mix(alb, mix(vec3(.26, .47, .56) * (.6 + .5 * r.z), snowC, crev), ic * .85);
      float sn = max(snow, ic); rough = mix(rough, .62, sn);
      N = normalize(N + t1 * mix(.95, .26, sn));
      // --- lakes ---
      float lake = b.z < -.02 && y < 4744.4 ? 1. : 0.;
      // --- light ---
      vec2 sh = texture(tShade, muv(vP.xz)).rg;
      float vis = smoothstep(-24., 34., y - sh.r * 1000. + n1.x * b.z) * objShadow(vP), ao = sh.g;
      float nl = max(dot(N, uSun), 0.), wrap = max((dot(N, uSun) + .3) / 1.3, 0.);
      ao *= mix(1., .55 + .6 * r.z, (1. - sn) * fn);
      vec3 bounce = uSunC * alb * .055 * ao;
      vec3 amb = uAmb * (.55 + .45 * N.y) * ao + bounce + uGlow * .05 * ao;
      vec3 col = alb * (uSunC * vis * mix(nl, wrap * .88, sn * .6) + amb);
      col += sn * vis * uSunC * vec3(.02, .035, .055) * pow(max(dot(-V, uSun), 0.), 3.);  // light through snow crests
      vec3 Hv = normalize(V + uSun); float nh = max(dot(N, Hv), 0.);
      col += uSunC * vis * nl * (pow(nh, 60.) * .16 * sn + iceface * pow(nh, 220.) * .9);
      if (dist < 260.) { float sp = texture(tRock, vP.xz * 1.9).a; float gl = pow(max(dot(normalize(N + (vec3(sp, texture(tRock, vP.zx * 1.7).a, fract(sp * 7.3)) - .5) * .8), Hv), 0.), 420.); col += sn * vis * uSunC * gl * 2.6 * (1. - dist / 260.); }
      if (lake > .5) { vec3 rn = normalize(vec3(n2.y * .0006 + sin(uT * 1.3 + vP.x * .4) * .006, 1., n2.z * .0006 + sin(uT * 1.1 + vP.z * .5) * .006)); vec3 rd = reflect(-V, rn); float f = .03 + .97 * pow(1. - max(dot(V, rn), 0.), 5.);
        col = mix(vec3(.012, .10, .12) * (uAmb + uSunC * vis * .35), sky(rd) * .8, f) + uSunC * vis * pow(max(dot(rd, uSun), 0.), 900.) * 9.; }
      if (uSpot > 0.) { vec3 L = uSpotP - vP; float d2 = dot(L, L); L /= sqrt(d2); float c = dot(-L, uSpotD); col += alb * vec3(1., .93, .8) * uSpot * smoothstep(.93, .985, c) * max(dot(N, L), 0.) * 2600. / (d2 + 60.); }
      gl_FragColor = vec4(col, 1.);
    }`;
  function buildTerrain(scene) {
    const g = tGeo = new THREE.InstancedBufferGeometry(), v = [], ix = [], G = GRID;
    for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) v.push(i / G, 0, j / G);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const a = j * (G + 1) + i, b = a + 1, c = a + G + 1, d = c + 1; if ((i + j) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); }
    const edge = (f) => { const s = v.length / 3; for (let i = 0; i <= G; i++) { const [x, z] = f(i); v.push(x / G, 0, z / G, x / G, -1, z / G); } for (let i = 0; i < G; i++) { const a = s + i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } };
    edge((i) => [i, 0]); edge((i) => [G - i, G]); edge((i) => [0, G - i]); edge((i) => [G, i]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    inst = new THREE.InstancedBufferAttribute(new Float32Array(MAXI * 4), 4); inst.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aN', inst);
    const m = new THREE.ShaderMaterial({ uniforms: Object.assign({ uEye: { value: new THREE.Vector3() } }, U), vertexShader: GL + tVert, fragmentShader: GL + tFrag, side: THREE.DoubleSide });
    tMesh = new THREE.Mesh(g, m); tMesh.frustumCulled = false; scene.add(tMesh); R.terrain = tMesh;
  }
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), box = new THREE.Box3();
  R.lodK = 2.6;
  function selectNodes(cam) {
    pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    const e = cam.position, a = inst.array; let n = 0; const HR = ROOT / 2, XL = HX * C;
    (function rec(l, i, j) {
      const s = ROOT / (1 << l), x = -HR + i * s, z = -HR + j * s;
      if (x + s <= -XL || x >= XL) return;
      let lo, hi; if (l <= 7) { const k = (j * (1 << l) + i) * 2; lo = mm[l][k]; hi = mm[l][k + 1]; } else { const q = l - 7, k = ((j >> q) * 128 + (i >> q)) * 2; lo = mm[7][k]; hi = mm[7][k + 1]; }
      box.min.set(x, lo - s * .05, z); box.max.set(x + s, hi, z + s);
      if (!fr.intersectsBox(box)) return;
      const dx = Math.max(x - e.x, 0, e.x - x - s), dz = Math.max(z - e.z, 0, e.z - z - s), dy = Math.max(lo - e.y, 0, e.y - hi), d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (l < LEVELS && d < s * 2.1 * 0.98) { rec(l + 1, i * 2, j * 2); rec(l + 1, i * 2 + 1, j * 2); rec(l + 1, i * 2, j * 2 + 1); rec(l + 1, i * 2 + 1, j * 2 + 1); return; }
      if (n < MAXI) { a[n * 4] = x; a[n * 4 + 1] = z; a[n * 4 + 2] = s; a[n * 4 + 3] = lo; n++; }
    })(0, 0, 0);
    tGeo.instanceCount = nodes = n; inst.updateRange.count = n * 4; inst.needsUpdate = true; tMesh.material.uniforms.uEye.value.copy(e);
  }

  // ---------- full screen passes ----------
  let ren; const qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const qg = new THREE.BufferGeometry(); qg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const qm = new THREE.Mesh(qg); qm.frustumCulled = false; qs.add(qm);
  const pass = (frag, uni, extra) => new THREE.ShaderMaterial(Object.assign({ uniforms: uni, vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 vUv;\n' + frag, depthTest: false, depthWrite: false }, extra));
  function draw(mat, target) { qm.material = mat; ren.setRenderTarget(target); ren.render(qs, qc); }
  const rt = (w, h, o) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), Object.assign({ type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, o));

  // Sun shadow altitude and sky visibility for the whole massif, ray marched once per time of day.
  let shadeRT, shadeMat;
  R.bakeLight = function () {
    if (!shadeRT) {
      shadeRT = rt(W, H); U.tShade.value = shadeRT.texture;
      shadeMat = pass(`precision highp sampler2D; uniform sampler2D tH; uniform vec3 uSun; uniform vec2 uB;
        float h(vec2 p){ vec2 q = clamp(p, vec2(.5), vec2(${W}., ${H}.) - .5) - .5; ivec2 i = ivec2(q); vec2 f = fract(q); return mix(mix(texelFetch(tH,i,0).r, texelFetch(tH,min(i+ivec2(1,0),ivec2(${W - 1},${H - 1})),0).r, f.x), mix(texelFetch(tH,min(i+ivec2(0,1),ivec2(${W - 1},${H - 1})),0).r, texelFetch(tH,min(i+ivec2(1,1),ivec2(${W - 1},${H - 1})),0).r, f.x), f.y); }
        void main(){ vec2 p = gl_FragCoord.xy; float h0 = h(p), m = h0 - 200.; vec2 d = normalize(uSun.xz); float tn = uSun.y / length(uSun.xz);
          float t = 1.5; for (int i = 0; i < 110; i++) { float s = h(p + d * t) - t * ${C} * tn; m = max(m, s); t += 1. + t * .022; if (8900. - t * ${C} * tn < m) break; }
          float a = 0.; for (int k = 0; k < 10; k++) { float an = float(k) * .6283 + .3; vec2 e = vec2(cos(an), sin(an)); float mx = 0., s = 1.5; for (int j = 0; j < 9; j++) { mx = max(mx, (h(p + e * s) - h0) / (s * ${C})); s *= 1.62; } a += 1. - mx / sqrt(1. + mx * mx); }
          gl_FragColor = vec4(m / 1000., pow(a / 10., 1.25), 0., 1.); }`, { tH: U.tH, uSun: U.uSun });
    }
    qm.material = shadeMat; ren.setRenderTarget(shadeRT); const n = 14; ren.setScissorTest(true); shadeRT.scissorTest = true;
    for (let i = 0; i < n; i++) { shadeRT.scissor.set(0, i * H / n, W, H / n); ren.setRenderTarget(shadeRT); ren.render(qs, qc); ren.getContext().flush(); }
    shadeRT.scissorTest = false; ren.setScissorTest(false); ren.setRenderTarget(null);
  };
  // CPU version for the helicopter itself
  R.sunVisAt = function (p) { const s = U.uSun.value, l = Math.hypot(s.x, s.z), dx = s.x / l, dz = s.z / l, tn = s.y / l; let t = 60, v = 1; for (let i = 0; i < 60; i++) { const y = p.y + t * tn; if (y > 8900) break; const d = y - baseH(p.x + dx * t, p.z + dz * t); if (d < 30) v = Math.min(v, Math.max(0, (d + 30) / 60)); t *= 1.11; } return v; };

  let P = {}, sw = 0, sh = 0, hist = 0, first = true; const pvp = new THREE.Matrix4(), ivp = new THREE.Matrix4();
  const CU = { tS: { value: null }, tD: { value: null }, tC: { value: null }, tPrev: { value: null }, uIVP: { value: ivp }, uPVP: { value: pvp }, uRes: { value: new THREE.Vector2() }, uFr: { value: 0 }, uRst: { value: 1 }, uKs: { value: 1 } };
  const post = { uBloom: { value: .5 }, uExp: { value: 1 }, uSat: { value: 1.06 }, uFade: { value: 0 }, uHit: { value: 0 }, uFrost: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uShadowT: { value: new THREE.Color(.96, 1, 1.06) } }; R.post = post;
  const WP = `uniform sampler2D tD; uniform mat4 uIVP; vec3 wpos(vec2 uv, float z){ vec4 p = uIVP * vec4(vec3(uv, z) * 2. - 1., 1.); return p.xyz / p.w; }
    float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }`;
  function makePasses(q) {
    const steps = [0, 18, 26, 36, 52][q];
    P.cloud = pass(GL + WP + `uniform sampler3D tCloud; uniform sampler2D tNoise, tPrev; uniform mat4 uPVP; uniform vec4 uCl, uCl2; uniform vec2 uWind, uRes; uniform float uFr, uRst;
      float dens(vec3 p, vec4 L, bool fine){ float h = (p.y - L.x) / (L.y - L.x); if (h < 0. || h > 1.) return 0.; vec2 w = p.xz + uWind * uT;
        float cov = textureLod(tNoise, w / 43000., 0.).w * .6 + textureLod(tNoise, w / 17000. + .37, 0.).w * .4; float s = smoothstep(1. - L.z - .16, 1. - L.z + .26, cov); if (s < .02) return 0.;
        float top = .28 + .72 * s; s *= smoothstep(0., .10, h) * smoothstep(top, top * .45, h);
        vec3 q = vec3(w.x, p.y * 1.7, w.y); vec2 n = textureLod(tCloud, q / 2500. + vec3(0., cov, 0.), 0.).rg; float m = 1. - s; float d = (n.r * 1.25 - m) / max(1. - m, .06); if (d <= 0.) return 0.; if (fine) { vec2 e = textureLod(tCloud, q / 640. + .3, 0.).rg; d -= (e.g * .30 + (1. - e.r) * .22) * (1. - d * .55); }
        return clamp(d * 1.9, 0., 1.) * L.w; }
      float dn(vec3 p, bool f){ return dens(p, uCl, f) + dens(p, uCl2, f) * .55; }
      void main(){ float z = textureLod(tD, vUv, 0.).r; vec3 e = wpos(vUv, z), d = e - uCam; float tm = length(d); d /= tm; if (z >= 1.) tm = 60000.;
        float lo = min(uCl.x, uCl2.x), hi = max(uCl.y, uCl2.y); if (uCl2.z < .02) { lo = uCl.x; hi = uCl.y; } if (uCl.z < .02) { lo = uCl2.x; hi = uCl2.y; }
        float a = (lo - uCam.y) / d.y, b = (hi - uCam.y) / d.y; float t0 = max(0., min(a, b)), t1 = min(tm, max(a, b)); if (abs(d.y) < 1e-4) { t0 = uCam.y > lo && uCam.y < hi ? 0. : 1e9; t1 = tm; } t1 = min(t1, 42000.);
        vec3 c = vec3(0.); float T = 1., dep = 0., dw = 0.;
        if (t1 > t0) { float j = fract(ign(gl_FragCoord.xy) + uFr * .61803), m = dot(d, uSun); float ph = mix(hg(m, .62), hg(m, -.18), .42) * 7.5; float prev = t0;
          for (int i = 0; i < ${steps}; i++) { float f = (float(i) + j) / ${steps}.; float t = t0 + (t1 - t0) * pow(f, 1.8); float ds = (t1 - t0) * 1.8 * pow(max(f, .02), .8) / ${steps}.; vec3 p = uCam + d * t; float n = dn(p, t < 14000.);
            if (n > .005) { float ext = n * .0085; float l = dn(p + uSun * 110., false) * 130. + dn(p + uSun * 380., false) * 380.; float be = exp(-l * .0065) + .28 * exp(-l * .0013); float v = sunVis(p);
              float hh = clamp((p.y - lo) / (hi - lo), 0., 1.); vec3 S = uSunC * be * ph * v * .5 + uAmb * (.62 + .55 * hh); float fa = 1. - exp(-fogAmt(uCam, d, t)); S = mix(S, fogCol(d), fa);
              float tr = exp(-ext * ds); c += T * S * (1. - tr); dep += t * T * (1. - tr); dw += T * (1. - tr); T *= tr; if (T < .015) break; } } }
        vec4 o = vec4(c, T); float rep = dw > .01 ? dep / dw : min(tm, 20000.); vec4 q = uPVP * vec4(uCam + d * rep, 1.); vec2 u = q.xy / q.w * .5 + .5;
        if (uRst < .5 && q.w > 0. && all(greaterThan(u, vec2(0.))) && all(lessThan(u, vec2(1.)))) { vec4 h = textureLod(tPrev, u, 0.); o = mix(h, o, .13 + .5 * smoothstep(.0, .06, distance(u, vUv))); }
        gl_FragColor = o; }`, Object.assign({}, U, CU));
    P.comp = pass(GL + WP + `uniform sampler2D tS, tC; uniform vec2 uRes; uniform float uFr;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      void main(){ float z = texture(tD, vUv).r; vec3 e = wpos(vUv, z), d = e - uCam; float t = length(d); d /= t; vec3 c = texture(tS, vUv).rgb;
        if (z >= 1.) { c = sky(d); float m = dot(d, uSun); c += uSunC * smoothstep(.99990, .99996, m) * 14.;
          if (uStars > 0.) { vec3 a = d * 210.; vec3 i = floor(a); float s = h2(i.xy + i.z * 17.); c += uStars * step(.9965, s) * smoothstep(.5, .0, length(fract(a) - .5)) * (.4 + .6 * h2(i.yz)) * smoothstep(.02, .3, d.y); } t = 60000.;
          float f = 1. - exp(-fogAmt(uCam, d, 9000.) * .5); c = mix(c, fogCol(d), f * .8); }
        else { // height fog with mountain shadows cut through it
          float o = fogAmt(uCam, d, t), f = 1. - exp(-o); float v = 0.; float j = ign(gl_FragCoord.xy + uFr * 5.3); for (int i = 0; i < 6; i++) v += sunVis(uCam + d * t * (float(i) + j) / 6.); v /= 6.;
          vec3 fc = fogCol(d) * mix(.62, 1.04, v); c = mix(c, fc, f); }
        vec4 k = texture(tC, vUv); c = c * k.a + k.rgb; gl_FragColor = vec4(max(c, 0.), 1.); }`, Object.assign({}, U, CU));
    const B = { tS: CU.tS, uPx: { value: new THREE.Vector2() }, uTh: { value: 0 } };
    P.down = pass(`uniform sampler2D tS; uniform vec2 uPx; uniform float uTh; void main(){ vec3 c = vec3(0.); vec2 p = uPx;
      c += texture(tS, vUv).rgb * .2; c += (texture(tS, vUv+p*vec2(1,1)).rgb + texture(tS, vUv+p*vec2(-1,1)).rgb + texture(tS, vUv+p*vec2(1,-1)).rgb + texture(tS, vUv-p).rgb) * .15; c += (texture(tS, vUv+p*vec2(2,0)).rgb + texture(tS, vUv-p*vec2(2,0)).rgb + texture(tS, vUv+p*vec2(0,2)).rgb + texture(tS, vUv-p*vec2(0,2)).rgb) * .05;
      c = min(c, 40.); if (uTh > 0.) { float l = max(c.r, max(c.g, c.b)); c *= max(l - uTh, 0.) / max(l, 1e-4); } gl_FragColor = vec4(c, 1.); }`, B);
    P.up = pass(`uniform sampler2D tS; uniform vec2 uPx; void main(){ vec2 p = uPx; vec3 c = texture(tS, vUv).rgb * 4.; c += (texture(tS, vUv+vec2(p.x,0)).rgb + texture(tS, vUv-vec2(p.x,0)).rgb + texture(tS, vUv+vec2(0,p.y)).rgb + texture(tS, vUv-vec2(0,p.y)).rgb) * 2.; c += texture(tS, vUv+p).rgb + texture(tS, vUv-p).rgb + texture(tS, vUv+vec2(p.x,-p.y)).rgb + texture(tS, vUv+vec2(-p.x,p.y)).rgb; gl_FragColor = vec4(c / 16. * .85, 1.); }`, B, { blending: THREE.AdditiveBlending, transparent: true });
    P.ray = pass(WP + `uniform sampler2D tS, tC; uniform vec3 uSS; uniform float uFr; void main(){ vec2 d = (uSS.xy - vUv) * .045; vec2 u = vUv + d * ign(gl_FragCoord.xy + uFr * 3.1); float a = 0., w = 1.; for (int i = 0; i < 20; i++) { float s = texture(tD, u).r >= 1. ? texture(tC, u).a : 0.; a += s * w; w *= .93; u += d; } float r = length((vUv - uSS.xy) * vec2(1.7, 1.)); gl_FragColor = vec4(vec3(a / 11.) * uSS.z * exp(-r * 2.6), 1.); }`, { tD: CU.tD, tC: CU.tC, uIVP: CU.uIVP, uFr: CU.uFr, uSS: { value: new THREE.Vector3() }, tS: CU.tS });
    P.final = pass(`uniform sampler2D tS, tB, tR; uniform highp sampler2D tNoise; uniform float uBloom, uExp, uSat, uFade, uHit, uFrost, uFr; uniform vec3 uGlow, uTint, uShadowT; uniform vec2 uRes;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      vec3 aces(vec3 v){ v = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777) * v; vec3 a = v * (v + .0245786) - .000090537, b = v * (.983729 * v + .4329510) + .238081; v = a / b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * v, 0., 1.); }
      void main(){ vec2 q = vUv - .5; float r2 = dot(q, q); vec3 c = texture(tS, vUv).rgb; c.r = texture(tS, vUv + q * r2 * .006).r; c.b = texture(tS, vUv - q * r2 * .006).b;
        c += texture(tB, vUv).rgb * uBloom * .16 + texture(tR, vUv).r * uGlow * .85; c *= uExp * uTint; c = aces(c * 1.15);
        float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, uSat); c *= mix(uShadowT, vec3(1.015, 1., .985), smoothstep(0., .6, l));
        c *= 1. - r2 * .45; c = mix(c, vec3(.75, .03, .02), uHit * smoothstep(.1, .55, r2)); 
        if (uFrost > 0.) { float a = texture(tNoise, vUv * vec2(1.7, 1.)).r + .5 * texture(tNoise, vUv.yx * 5.).r; c = mix(c, vec3(.80, .86, .92), uFrost * smoothstep(.14, .58, r2 + a * .16)); }
        c = pow(c, vec3(1. / 2.2)); gl_FragColor = vec4(c * (1. - uFade), 1.); }`, Object.assign({ tS: CU.tS, tB: { value: null }, tR: { value: null }, uFr: CU.uFr, uGlow: U.uGlow, uRes: CU.uRes, tNoise: U.tNoise }, post));
    P.fxaa = pass(`uniform sampler2D tS; uniform vec2 uPx; uniform float uFr; float L(vec3 c){ return dot(c, vec3(.299, .587, .114)); } float h2(vec2 p){ return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
      void main(){ vec3 m = texture(tS, vUv).rgb; float nw = L(texture(tS, vUv+uPx*vec2(-1,-1)).rgb), ne = L(texture(tS, vUv+uPx*vec2(1,-1)).rgb), sw = L(texture(tS, vUv+uPx*vec2(-1,1)).rgb), se = L(texture(tS, vUv+uPx).rgb), lm = L(m); float mn = min(lm, min(min(nw, ne), min(sw, se))), mx = max(lm, max(max(nw, ne), max(sw, se)));
        vec3 o; if (mx - mn < max(.03, mx * .1)) { vec3 b = (texture(tS, vUv+uPx*vec2(1,0)).rgb + texture(tS, vUv-uPx*vec2(1,0)).rgb + texture(tS, vUv+uPx*vec2(0,1)).rgb + texture(tS, vUv-uPx*vec2(0,1)).rgb) * .25; o = m + (m - b) * .35; }
        else { vec2 d = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se)); float rd = max((nw + ne + sw + se) * .03125, .0078); d = clamp(d / (min(abs(d.x), abs(d.y)) + rd), -8., 8.) * uPx; vec3 a = .5 * (texture(tS, vUv + d * (1./3.-.5)).rgb + texture(tS, vUv + d * (2./3.-.5)).rgb), b = a * .5 + .25 * (texture(tS, vUv - d * .5).rgb + texture(tS, vUv + d * .5).rgb); float lb = L(b); o = lb < mn || lb > mx ? a : b; }
        o += (h2(gl_FragCoord.xy + uFr) - .5) * .022; gl_FragColor = vec4(o, 1.); }`, { tS: CU.tS, uPx: { value: new THREE.Vector2() }, uFr: CU.uFr });
  }

  // ---------- quality ----------
  R.Q = 2; R.scale = 1; let auto = true, ema = 16, cool = 0, T = null, frame = 0;
  // level: [max pixels tall, cloud divisor, bloom mips]
  const QL = [null, [600, 4, 4], [760, 3, 5], [1000, 2.5, 5], [1440, 2, 6]];
  R.setQuality = function (q, au) { auto = !!au; R.Q = q; R.scale = 1; makePasses(q); size(true); first = true; };
  function size(force) {
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2), m = QL[R.Q];
    const k = Math.min(1, m[0] / (Math.min(w, h) * dpr)) * R.scale, nw = Math.max(320, Math.round(w * dpr * k)), nh = Math.max(200, Math.round(h * dpr * k));
    if (!force && nw === sw && nh === sh) return; sw = nw; sh = nh;
    ren.setPixelRatio(1); ren.setSize(sw, sh, false);
    if (T) { T.scene.depthTexture.dispose(); Object.values(T).flat().forEach((t) => t.dispose()); }
    T = { scene: rt(sw, sh, { depthBuffer: true }), comp: rt(sw, sh), ldr: rt(sw, sh, { type: THREE.UnsignedByteType }), cl: [0, 1].map(() => rt(sw / m[1], sh / m[1])), ray: rt(sw / 4, sh / 4), bl: [] };
    T.scene.depthTexture = new THREE.DepthTexture(sw, sh, THREE.FloatType); T.scene.depthTexture.format = THREE.DepthFormat;
    for (let i = 0, a = sw / 2, b = sh / 2; i < m[2]; i++, a /= 2, b /= 2) T.bl.push(rt(a, b));
    CU.uRes.value.set(sw, sh); first = true;
    if (R.camera) { R.camera.aspect = w / h; R.camera.updateProjectionMatrix(); }
  }
  R.resize = () => size(false);
  R.info = () => ({ q: R.Q, scale: +R.scale.toFixed(2), res: sw + 'x' + sh, ms: +ema.toFixed(1), tiles: nodes, tris: ren.info.render.triangles });

  // ---------- frame ----------
  const ss = new THREE.Vector3(); let last = 0;
  R.render = function (scene, cam, overlay) {
    const now = performance.now(), dtm = Math.min(200, now - last); last = now; frame++;
    if (dtm > 0 && !document.hidden) { ema += (dtm - ema) * 0.05; if (auto && --cool < 0) {
      if (ema > 29 && R.scale > 0.5) { R.scale = Math.max(0.5, R.scale * 0.88); size(true); cool = 60; ema = 24; }
      else if (ema > 31 && R.Q > 1) { R.setQuality(R.Q - 1, true); R.scale = 0.8; size(true); cool = 90; ema = 24; }
      else if (ema < 17.5 && R.scale < 1) { R.scale = Math.min(1, R.scale * 1.06); size(true); cool = 150; } } }
    cam.updateMatrixWorld(); U.uCam.value.copy(cam.position); selectNodes(cam);
    if (R.sunLight && R.sunLight.shadow.map) { U.tSh.value = R.sunLight.shadow.map.texture; U.uShM.value.copy(R.sunLight.shadow.matrix); U.uShOn.value = 1; }
    ren.setRenderTarget(T.scene); ren.clear(); ren.render(scene, cam);
    ivp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const vp = ivp.clone(); ivp.invert();
    CU.uFr.value = frame % 64; CU.tD.value = T.scene.depthTexture; CU.uRst.value = first ? 1 : 0;
    CU.tPrev.value = T.cl[hist].texture; hist ^= 1; draw(P.cloud, T.cl[hist]); CU.tC.value = T.cl[hist].texture;
    CU.tS.value = T.scene.texture; draw(P.comp, T.comp);
    if (overlay) { ren.setRenderTarget(T.comp); const ac = ren.autoClear; ren.autoClear = false; ren.render(overlay, cam); ren.autoClear = ac; }
    // light shafts
    ss.copy(U.uSun.value).multiplyScalar(40000).add(cam.position).project(cam); const inF = ss.z < 1 ? Math.max(0, 1 - Math.max(0, Math.max(Math.abs(ss.x), Math.abs(ss.y)) - 1) * 1.6) : 0;
    P.ray.uniforms.uSS.value.set(ss.x * .5 + .5, ss.y * .5 + .5, inF); draw(P.ray, T.ray);
    // bloom
    let src = T.comp; for (let i = 0; i < T.bl.length; i++) { CU.tS.value = src.texture; P.down.uniforms.uPx.value.set(1 / src.width, 1 / src.height); P.down.uniforms.uTh.value = i ? 0 : 1.1; draw(P.down, T.bl[i]); src = T.bl[i]; }
    ren.autoClear = false; for (let i = T.bl.length - 1; i > 0; i--) { CU.tS.value = T.bl[i].texture; P.up.uniforms.uPx.value.set(1 / T.bl[i].width, 1 / T.bl[i].height); draw(P.up, T.bl[i - 1]); } ren.autoClear = true;
    CU.tS.value = T.comp.texture; P.final.uniforms.tB.value = T.bl[0].texture; P.final.uniforms.tR.value = T.ray.texture; draw(P.final, T.ldr);
    CU.tS.value = T.ldr.texture; P.fxaa.uniforms.uPx.value.set(1 / sw, 1 / sh); draw(P.fxaa, null);
    pvp.copy(vp); first = false;
  };
  R.cut = () => { first = true; };
  R.depthTex = () => T.scene.depthTexture;

  // ---------- time of day ----------
  R.TIMES = {
    morning: { az: 118, el: 24, sun: [1, .86, .68], si: 5.2, amb: [.36, .55, .95], ai: .95, zen: [.045, .135, .40], hor: [.42, .60, .86], glow: [1, .74, .45], gi: .7, fog: [.000010, .000075, 3300], cl: [2900, 3750, .60, 1], cl2: [6900, 7900, .22, .5], exp: .74, stars: 0 },
    late: { az: 158, el: 38, sun: [1, .93, .82], si: 5.4, amb: [.38, .56, .92], ai: 1.05, zen: [.035, .125, .42], hor: [.40, .60, .90], glow: [1, .84, .62], gi: .5, fog: [.000009, .00005, 3300], cl: [4100, 4900, .42, .9], cl2: [7000, 8000, .24, .6], exp: .70, stars: 0 },
    noon: { az: 175, el: 44, sun: [1, .95, .87], si: 5.6, amb: [.36, .56, .98], ai: 1.05, zen: [.035, .125, .42], hor: [.40, .60, .90], glow: [1, .9, .74], gi: .45, fog: [.000009, .00005, 3300], cl: [4300, 5100, .34, .9], cl2: [6900, 8000, .30, .6], exp: .68, stars: 0 },
    sunset: { az: 258, el: 9.5, sun: [1, .60, .30], si: 5.4, amb: [.36, .43, .76], ai: 1.0, zen: [.04, .10, .31], hor: [.40, .37, .47], glow: [1, .46, .15], gi: 1.5, fog: [.000014, .00008, 3500], cl: [3300, 4200, .60, 1], cl2: [6700, 7700, .34, .5], exp: .72, stars: .15 },
    storm: { az: 235, el: 16, sun: [.70, .74, .84], si: .85, amb: [.42, .50, .64], ai: .62, zen: [.13, .165, .22], hor: [.27, .31, .37], glow: [.45, .45, .5], gi: .12, fog: [.00030, .00042, 4500], cl: [5100, 6500, .9, 1], cl2: [6900, 7900, .0, 0], exp: .95, stars: 0 },
    dawn: { az: 96, el: 7.5, sun: [1, .60, .36], si: 5.2, amb: [.36, .46, .82], ai: 1.02, zen: [.035, .095, .31], hor: [.40, .42, .56], glow: [1, .52, .24], gi: 1.35, fog: [.000011, .00007, 3500], cl: [3000, 4000, .66, 1], cl2: [7000, 7900, .22, .45], exp: .74, stars: .2 }
  };
  R.setTime = function (name, over) {
    const t = Object.assign({}, R.TIMES[name], over), a = t.az * Math.PI / 180, e = t.el * Math.PI / 180, k = (c, i) => new THREE.Color(c[0] * i, c[1] * i, c[2] * i);
    U.uSun.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); U.uSunC.value.copy(k(t.sun, t.si)); U.uAmb.value.copy(k(t.amb, t.ai)); U.uZen.value.copy(k(t.zen, 1)); U.uHor.value.copy(k(t.hor, 1)); U.uGlow.value.copy(k(t.glow, t.gi));
    U.uFog.value.set(...t.fog); U.uCl.value.set(...t.cl); U.uCl2.value.set(...t.cl2); U.uStars.value = t.stars; post.uExp.value = t.exp; R.time = t; R.bakeLight(); makeEnv(); first = true;
  };
  let pmrem, envRT;
  function makeEnv() {
    if (!pmrem) pmrem = new THREE.PMREMGenerator(ren);
    const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: U, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: GL + 'varying vec3 vD; void main(){ vec3 d = normalize(vD); vec3 c = sky(d); float a = atan(d.z, d.x), h = .10 + .07 * sin(a * 3.) + .05 * sin(a * 7. + 1.) + .03 * sin(a * 17.); vec3 g = mix(vec3(.10, .10, .11), vec3(.55, .6, .68), smoothstep(-.25, h, d.y)) * (uAmb * .7 + uSunC * .16); c = mix(g, c, smoothstep(h - .02, h + .02, d.y)); gl_FragColor = vec4(c, 1.); }' }));
    s.add(m); const o = pmrem.fromScene(s, 0.01, 0.1, 100); if (envRT) envRT.dispose(); envRT = o; R.scene.environment = o.texture; m.geometry.dispose(); m.material.dispose();
    R.sunLight.color.copy(U.uSunC.value); R.sunLight.intensity = 1;
  }
  // Ordinary materials also need the mountains' shadows.
  R.lit = function (m) {
    m.onBeforeCompile = (s) => { s.uniforms.tShade = U.tShade; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wq = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nwq = instanceMatrix * wq;\n#endif\nvWP = (modelMatrix * wq).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform highp sampler2D tShade;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n{ vec2 sh = texture2D(tShade, vWP.xz / ${C} / vec2(${W}., ${H}.) + .5).rg; float v = smoothstep(-30., 60., vWP.y - sh.r * 1000. + 24.); reflectedLight.directDiffuse *= v; reflectedLight.directSpecular *= v; reflectedLight.indirectDiffuse *= 1.7 * (.35 + .65 * sh.g); }`); };
    m.customProgramCacheKey = () => 'hu-lit'; return m;
  };

  // ---------- boot ----------
  R.load = async function (url, progress) {
    const im = new Image(); im.src = url; await im.decode(); progress(0.25);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' }); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, W, H).data; hgt = new Float32Array(W * H); amp = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) hgt[i] = (d[i * 4] * 256 + d[i * 4 + 1]) / 65535 * 8000 + 1000;
    await new Promise((r) => setTimeout(r, 0)); progress(0.4); makeNoise();
    for (let y = 0; y < H; y++) for (let q = 0; q < W; q++) { const o = y * W + q, a = hgt[y * W + Math.min(W - 1, q + 1)] - hgt[y * W + Math.max(0, q - 1)], b = hgt[Math.min(H - 1, y + 1) * W + q] - hgt[Math.max(0, y - 1) * W + q], s = Math.hypot(a, b) / (2 * C); amp[o] = 1.5 + Math.min(1, Math.max(0, (s - 0.25) / 0.9)) * 26; }
    const ic = R.ice; U.uIce.value.set(ic.x, ic.z, ic.rx, ic.rz);
    for (let y = 0; y < H; y++) for (let q = 0; q < W; q++) { const e = Math.hypot(((q - HX) * C - ic.x) / ic.rx, ((y - HZ) * C - ic.z) / ic.rz); if (e < 1) amp[y * W + q] = Math.max(amp[y * W + q], 30 * (1 - e * e)); }
    applyFlats(); findLakes(); await new Promise((r) => setTimeout(r, 0)); progress(0.6); buildMinMax(); buildMaps(); progress(0.85);
  };
  // Gokyo's lake is only a dip in the survey, so its surface is levelled by hand.
  function findLakes() {
    R.lakes = [{ x: (351.5 - HX) * C, z: (649 - HZ) * C, y: 4744, rx: 6.2, rz: 15 }];
    for (const l of R.lakes) { const cx = l.x / C + HX, cz = l.z / C + HZ; for (let j = -24; j < 25; j++) for (let i = -14; i < 15; i++) { const x = Math.round(cx) + i, y = Math.round(cz) + j, o = y * W + x, e = Math.hypot((x - cx) / l.rx, (y - cz) / l.rz); if (e < 1) { hgt[o] = l.y; amp[o] = -1; } else if (e < 1.45) { const k = (e - 1) / .45; hgt[o] = Math.max(l.y + 1.5, l.y + (hgt[o] - l.y) * k); amp[o] *= k; } } }
  }
  R.init = function (canvas) {
    try { ren = R.ren = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch (e) { return false; }
    if (!ren.capabilities.isWebGL2 || !ren.extensions.get('EXT_color_buffer_float')) return false;
    ren.info.autoReset = true; ren.outputEncoding = THREE.LinearEncoding; ren.toneMapping = THREE.NoToneMapping; ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap; ren.setClearColor(0, 1);
    THREE.ColorManagement.legacyMode = false; if ('enabled' in THREE.ColorManagement) THREE.ColorManagement.enabled = true;
    R.scene = new THREE.Scene(); R.camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 1.2, 80000);
    const s = R.sunLight = new THREE.DirectionalLight(0xffffff, 1); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); const k = s.shadow.camera; k.left = k.bottom = -70; k.right = k.top = 70; k.near = 10; k.far = 700; s.shadow.bias = -0.0006; s.shadow.normalBias = 0.05; R.scene.add(s, s.target);
    return true;
  };
  R.start = function () { U.tH.value = texH; U.tN.value = texN; U.tNoise.value = texNoise; U.tRock.value = texRock; U.tCloud.value = tex3D; buildTerrain(R.scene); };
  R.aimSun = function (p) { const s = R.sunLight; s.target.position.copy(p); s.position.copy(p).addScaledVector(U.uSun.value, 350); s.target.updateMatrixWorld(); };
  // shaded relief for the minimap
  R.relief = function (w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = (i + .5) / w * W | 0, b = (j + .5) / h * H | 0, o = b * W + a, k = (j * w + i) * 4, y = hgt[o], sx = (hgt[b * W + Math.min(W - 1, a + 2)] - hgt[b * W + Math.max(0, a - 2)]) / (4 * C), sz = (hgt[Math.min(H - 1, b + 2) * W + a] - hgt[Math.max(0, b - 2) * W + a]) / (4 * C), l = Math.max(0, Math.min(1, .55 + (sx * .5 + sz * .4))); const sn = Math.max(0, Math.min(1, (y - 4900) / 700));
      if (amp[o] < 0) { im.data.set([40, 120, 140, 255], k); continue; } im.data.set([(50 + 150 * sn) * (.45 + l), (62 + 145 * sn) * (.45 + l), (58 + 165 * sn) * (.45 + l), 255], k); }
    x.putImageData(im, 0, 0); return c; };
})();
