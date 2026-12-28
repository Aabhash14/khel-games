// Hawai Jahaj renderer: HDR pipeline with volumetric clouds, height fog cut by mountain
// shadows, bloom, light shafts, filmic grading and FXAA. Terrain lives in terrain.js.
// Scene units are metres; the world is wide, so full-screen passes work relative to the camera.
(function () {
  const HJ = (window.HJ = window.HJ || {});
  const R = HJ.R = {};
  const N = 256, noise = new Float32Array(N * N * 4);
  R.S1 = 1024; R.S2 = 128;                         // metres covered by one detail tile
  const cl = (a, m) => a < 0 ? 0 : a > m ? m : a;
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
  R.nz = nz;

  // ---------- textures ----------
  let texNoise, texRock, tex3D; R.dtex = dtex;
  R.buildMaps = function () {
    makeNoise();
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
    texRock = dtex(d, S, S, THREE.RGBAFormat, THREE.UnsignedByteType, true, true, true); texRock.anisotropy = 4; texNoise.anisotropy = 2;    make3D();
    U.tNoise.value = texNoise; U.tRock.value = texRock; U.tCloud.value = tex3D;
  };
  function dtex(data, w, h, fmt, type, linear, repeat, mips) {
    const t = new THREE.DataTexture(data, w, h, fmt, type);
    t.minFilter = mips ? THREE.LinearMipmapLinearFilter : linear ? THREE.LinearFilter : THREE.NearestFilter;
    t.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter;
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.generateMipmaps = !!mips; t.needsUpdate = true; return t;
  }
  const half = (arr) => { const o = new Uint16Array(arr.length), f = THREE.DataUtils.toHalfFloat; for (let i = 0; i < arr.length; i++) o[i] = f(arr[i]); return o; };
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
    tH: { value: null }, uCamMod: { value: new THREE.Vector3() }, uGust: { value: 0 }, tNoise: { value: null }, tRock: { value: null }, tCloud: { value: null }, tShade: { value: null }, uSnow: { value: 0 },
    tSh: { value: null }, uShM: { value: new THREE.Matrix4() }, uShOn: { value: 0 },
    tShL: { value: null }, uShL: { value: new THREE.Vector4(0, 0, 1, 0) }
  };
  const GL = `
    precision highp sampler2D; precision highp sampler3D;
    uniform float uT, uStars; uniform vec3 uSun, uSunC, uAmb, uZen, uHor, uGlow, uFog, uCam; uniform sampler2D tShade, tShL; uniform vec4 uShL;
    vec2 muv(vec2 p){ return (p - vec2(-480000., -300000.)) / vec2(960500., 576500.); }
    // tShade.r = altitude (km) above which the sun is visible, g = sky visibility
    float sunVis(vec3 p){ float s = textureLod(tShade, muv(p.xz), 0.).r * 1000.; return smoothstep(-90., 160., p.y - s); }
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
    }
    // sharper shadows close to the aircraft, the whole-country map everywhere else
    vec2 shade(vec3 p){ vec2 a = textureLod(tShade, muv(p.xz), 0.).rg, r = vec2(smoothstep(-90., 160., p.y - a.r * 1000.), a.g); vec2 u = (p.xz - uShL.xy) * uShL.z, e = abs(u - .5);
      float k = uShL.w * (1. - smoothstep(.42, .495, max(e.x, e.y))); if (k > 0.) { vec2 b = textureLod(tShL, u, 0.).rg; r = mix(r, vec2(smoothstep(-22., 38., p.y - b.r * 1000.), b.g), k); } return r; }`;
  R.GL = GL;

  // ---------- full screen passes ----------
  let ren; const qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const qg = new THREE.BufferGeometry(); qg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const qm = new THREE.Mesh(qg); qm.frustumCulled = false; qs.add(qm);
  const pass = (frag, uni, extra) => new THREE.ShaderMaterial(Object.assign({ uniforms: uni, vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 vUv;\n' + frag, depthTest: false, depthWrite: false }, extra));
  function draw(mat, target) { qm.material = mat; ren.setRenderTarget(target); ren.render(qs, qc); }
  const rt = (w, h, o) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), Object.assign({ type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, o));
  // Sun shadow altitude (km) and sky visibility, ray marched on the GPU: once for the whole
  // country at 500 m, and again at 62 m around the aircraft as it moves (a strip per frame).
  const BW = 1921, BH = 1153;
  const shadeSrc = (local) => `precision highp sampler2D; uniform sampler2D tH, tL; uniform vec3 uSun; uniform vec4 uO;
    float bh(vec2 w){ vec2 q = clamp((w + vec2(480000., 300000.)) / 500., vec2(0.), vec2(${BW - 1}., ${BH - 1}.) - .001); ivec2 i = ivec2(q); vec2 f = fract(q); return mix(mix(texelFetch(tH, i, 0).r, texelFetch(tH, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(tH, i + ivec2(0, 1), 0).r, texelFetch(tH, i + ivec2(1), 0).r, f.x), f.y); }
    float h(vec2 w){ ${local ? 'vec2 q = (w - uO.xy) / uO.z; if (all(greaterThan(q, vec2(0.))) && all(lessThan(q, vec2(1023.)))) { ivec2 i = ivec2(q); vec2 f = fract(q); return mix(mix(texelFetch(tL, i, 0).r, texelFetch(tL, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(tL, i + ivec2(0, 1), 0).r, texelFetch(tL, i + ivec2(1), 0).r, f.x), f.y); }' : ''} return bh(w); }
    void main(){ vec2 p = uO.xy + (gl_FragCoord.xy - .5) * uO.z; float C = uO.z, h0 = h(p), m = h0 - 300.; vec2 d = normalize(uSun.xz); float tn = uSun.y / length(uSun.xz);
      float t = C * ${local ? '1.6' : '1.2'}; for (int i = 0; i < 80; i++) { m = max(m, h(p + d * t) - t * tn); t += C + t * .045; if (8900. - t * tn < m) break; }
      float a = 0.; for (int k = 0; k < 8; k++) { float an = float(k) * .7854 + .3; vec2 e = vec2(cos(an), sin(an)); float mx = 0., s = C * 1.5; for (int j = 0; j < 7; j++) { mx = max(mx, (h(p + e * s) - h0) / s); s *= 1.8; } a += 1. - mx / sqrt(1. + mx * mx); }
      gl_FragColor = vec4(m / 1000., pow(a / 8., 1.2), 0., 1.); }`;
  let shadeRT, shadeMat, locMat, locRT, locI = 0, job = null;
  R.bakeLight = function () {
    if (!shadeRT) {
      shadeRT = rt(BW, BH); U.tShade.value = shadeRT.texture;
      shadeMat = pass(shadeSrc(false), { tH: U.tH, tL: { value: null }, uSun: U.uSun, uO: { value: new THREE.Vector4(-480000, -300000, 500, 0) } });
      locMat = pass(shadeSrc(true), { tH: U.tH, tL: { value: null }, uSun: U.uSun, uO: { value: new THREE.Vector4() } });
      locRT = [rt(1024, 1024), rt(1024, 1024)]; U.tShL.value = locRT[0].texture;
    }
    strips(shadeMat, shadeRT, 0, 12, 12); U.uShL.value.w = 0; job = null;
  };
  function strips(mat, t, from, to, n) {
    t.scissorTest = true; qm.material = mat;
    for (let i = from; i < to; i++) { t.scissor.set(0, Math.floor(i * t.height / n), t.width, Math.ceil(t.height / n) + 1); ren.setRenderTarget(t); ren.render(qs, qc); if (to - from > 4) ren.getContext().flush(); }
    t.scissorTest = false; ren.setRenderTarget(null);
  }
  R.localShade = function (tex, x, z, cell) { locMat.uniforms.tL.value = tex; locMat.uniforms.uO.value.set(x, z, cell, 0); job = { i: 0, x, z, cell }; };
  R.shadeBusy = () => !!job; R.dropShade = () => { job = null; };
  function shadeStep(all) {
    if (!job) return; const o = locRT[locI ^ 1], n = 16, e = all ? n : job.i + 1; strips(locMat, o, job.i, e, n); job.i = e;
    if (e >= n) { locI ^= 1; U.tShL.value = o.texture; U.uShL.value.set(job.x - job.cell / 2, job.z - job.cell / 2, 1 / (1024 * job.cell), 1); job = null; }
  }
  R.finishShade = () => shadeStep(true);

  let P = {}, sw = 0, sh = 0, hist = 0, first = true; const pvp = new THREE.Matrix4(), pcam = new THREE.Vector3(), dcam = new THREE.Vector3(), ivp = new THREE.Matrix4();
  const CU = { tS: { value: null }, tD: { value: null }, tC: { value: null }, tPrev: { value: null }, uIVP: { value: ivp }, uPVP: { value: pvp }, uDC: { value: dcam }, uRes: { value: new THREE.Vector2() }, uFr: { value: 0 }, uRst: { value: 1 }, uKs: { value: 1 } };
  const post = { uBloom: { value: .5 }, uExp: { value: 1 }, uSat: { value: 1.06 }, uFade: { value: 0 }, uHit: { value: 0 }, uFrost: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uShadowT: { value: new THREE.Color(.96, 1, 1.06) } }; R.post = post;
  const WP = `uniform sampler2D tD; uniform mat4 uIVP; vec3 wpos(vec2 uv, float z){ vec4 p = uIVP * vec4(vec3(uv, z) * 2. - 1., 1.); return p.xyz / p.w; } // relative to the camera
    float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }`;
  function makePasses(q) {
    const steps = [0, 18, 26, 36, 52][q];
    P.cloud = pass(GL + WP + `uniform sampler3D tCloud; uniform sampler2D tNoise, tPrev; uniform mat4 uPVP; uniform vec3 uDC; uniform vec4 uCl, uCl2; uniform vec2 uWind, uRes; uniform float uFr, uRst;
      float dens(vec3 p, vec4 L, bool fine){ float h = (p.y - L.x) / (L.y - L.x); if (h < 0. || h > 1.) return 0.; vec2 w = p.xz + uWind * uT;
        float cov = textureLod(tNoise, w / 43000., 0.).w * .6 + textureLod(tNoise, w / 17000. + .37, 0.).w * .4; float s = smoothstep(1. - L.z - .16, 1. - L.z + .26, cov); if (s < .10) return 0.; s = smoothstep(.12, .62, s) * (.35 + .65 * s);
        float top = .25 + .75 * s; s *= smoothstep(0., .10, h) * smoothstep(top, top * .45, h);
        vec3 q = vec3(w.x, p.y * 1.7, w.y); vec2 n = textureLod(tCloud, q / 4700. + vec3(0., cov, 0.), 0.).rg * .56 + textureLod(tCloud, vec3(q.x * .8 - q.z * .6, q.y, q.x * .6 + q.z * .8) / 1730. + .21, 0.).rg * .44; float m = 1. - s; float d = (n.r * 1.25 - m) / max(1. - m, .06); if (d <= 0.) return 0.; if (fine) { vec2 e = textureLod(tCloud, q / 640. + .3, 0.).rg; d -= (e.g * .30 + (1. - e.r) * .22) * (1. - d * .55); }
        return clamp(d * 1.9, 0., 1.) * L.w; }
      float dn(vec3 p, bool f){ return dens(p, uCl, f) + dens(p, uCl2, f) * .55; }
      void main(){ float z = textureLod(tD, vUv, 0.).r; vec3 e = wpos(vUv, z), d = e; float tm = length(d); d /= tm; if (z >= 1.) tm = 120000.;
        float lo = min(uCl.x, uCl2.x), hi = max(uCl.y, uCl2.y); if (uCl2.z < .02) { lo = uCl.x; hi = uCl.y; } if (uCl.z < .02) { lo = uCl2.x; hi = uCl2.y; }
        float a = (lo - uCam.y) / d.y, b = (hi - uCam.y) / d.y; float t0 = max(0., min(a, b)), t1 = min(tm, max(a, b)); if (abs(d.y) < 1e-4) { t0 = uCam.y > lo && uCam.y < hi ? 0. : 1e9; t1 = tm; } t1 = min(t1, 95000.);
        vec3 c = vec3(0.); float T = 1., dep = 0., dw = 0.;
        if (t1 > t0) { float j = fract(ign(gl_FragCoord.xy) + uFr * .61803), m = dot(d, uSun); float ph = mix(hg(m, .62), hg(m, -.18), .42) * 7.5; float prev = t0;
          for (int i = 0; i < ${steps}; i++) { float f = (float(i) + j) / ${steps}.; float t = t0 + (t1 - t0) * pow(f, 2.2); float ds = (t1 - t0) * 2.2 * pow(max(f, .02), 1.2) / ${steps}.; vec3 p = uCam + d * t; float n = dn(p, t < 22000.);
            if (n > .005) { float ext = n * .0085; float l = dn(p + uSun * 110., false) * 130. + dn(p + uSun * 380., false) * 380.; float be = exp(-l * .0065) + .28 * exp(-l * .0013); float v = sunVis(p);
              float hh = clamp((p.y - lo) / (hi - lo), 0., 1.); vec3 S = uSunC * be * ph * v * .5 + uAmb * (.62 + .55 * hh); float fa = 1. - exp(-fogAmt(uCam, d, t)); S = mix(S, fogCol(d), fa);
              float tr = exp(-ext * ds); c += T * S * (1. - tr); dep += t * T * (1. - tr); dw += T * (1. - tr); T *= tr; if (T < .015) break; } } }
        vec4 o = vec4(c, T); float rep = dw > .01 ? dep / dw : min(tm, 20000.); vec4 q = uPVP * vec4(d * rep + uDC, 1.); vec2 u = q.xy / q.w * .5 + .5;
        if (uRst < .5 && q.w > 0. && all(greaterThan(u, vec2(0.))) && all(lessThan(u, vec2(1.)))) { vec4 h = textureLod(tPrev, u, 0.); o = mix(h, o, .13 + .5 * smoothstep(.0, .06, distance(u, vUv))); }
        gl_FragColor = o; }`, Object.assign({}, U, CU));
    P.comp = pass(GL + WP + `uniform sampler2D tS, tC; uniform vec2 uRes; uniform float uFr;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      void main(){ float z = texture(tD, vUv).r; vec3 e = wpos(vUv, z), d = e; float t = length(d); d /= t; vec3 c = texture(tS, vUv).rgb;
        if (z >= 1.) { c = sky(d); float m = dot(d, uSun); c += uSunC * smoothstep(.99990, .99996, m) * 14.;
          if (uStars > 0.) { vec3 a = d * 210.; vec3 i = floor(a); float s = h2(i.xy + i.z * 17.); c += uStars * step(.9965, s) * smoothstep(.5, .0, length(fract(a) - .5)) * (.4 + .6 * h2(i.yz)) * smoothstep(.02, .3, d.y); } t = 120000.;
          float f = 1. - exp(-fogAmt(uCam, d, 30000.) * .5); c = mix(c, fogCol(d), f * .8); }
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
  R.Q = 2; R.scale = 1; let limit = 9, limT = 0, auto = true, ema = 16, cool = 0, T = null, frame = 0;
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
  R.info = () => ({ q: R.Q, scale: +R.scale.toFixed(2), res: sw + 'x' + sh, ms: +ema.toFixed(1), tiles: HJ.T.nodes, tris: ren.info.render.triangles });

  // ---------- frame ----------
  const ss = new THREE.Vector3(), trn = new THREE.Matrix4(), rot = new THREE.Matrix4(); let last = 0;
  R.render = function (scene, cam, overlay) {
    const now = performance.now(), dtm = Math.min(200, now - last); last = now; frame++;
    if (dtm > 0 && !document.hidden) { ema += (dtm - ema) * 0.05; if (auto && --cool < 0) {
      // step down quickly, step back up rarely, and never straight back to a size that was too slow
      if (ema > 21 && R.scale > 0.6) { limit = R.scale; limT = now + 45000; R.scale = Math.max(0.6, R.scale * 0.84); size(true); cool = 90; ema = 17; }
      else if (ema > 26 && R.Q > 1) { HJ.G.setQuality(-(R.Q - 1)); R.scale = 0.8; size(true); cool = 120; ema = 17; }
      else if (ema < 17.2 && R.scale < 1 && (now > limT || R.scale * 1.12 < limit)) { R.scale = Math.min(1, R.scale * 1.12); size(true); cool = 480; } } }
    cam.updateMatrixWorld(); U.uCam.value.copy(cam.position); U.uCamMod.value.set(((cam.position.x % 8192) + 8192) % 8192, cam.position.y, ((cam.position.z % 8192) + 8192) % 8192); HJ.T.select(cam);
    if (R.sunLight && R.sunLight.shadow.map) { U.tSh.value = R.sunLight.shadow.map.texture; U.uShM.value.multiplyMatrices(R.sunLight.shadow.matrix, trn.makeTranslation(cam.position.x, cam.position.y, cam.position.z)); U.uShOn.value = 1; }
    shadeStep(false); ren.setRenderTarget(T.scene); ren.clear(); ren.render(scene, cam);
    rot.copy(cam.matrixWorldInverse).setPosition(0, 0, 0); ivp.multiplyMatrices(cam.projectionMatrix, rot); dcam.copy(cam.position).sub(pcam); const vp = ivp.clone(); ivp.invert();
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
    pvp.copy(vp); pcam.copy(cam.position); first = false;
  };
  R.cut = () => { first = true; };
  R.depthTex = () => T.scene.depthTexture;

  // ---------- time of day ----------
  R.TIMES = {
    morning: { az: 122, el: 30, sun: [1, .89, .74], si: 5.2, amb: [.38, .56, .92], ai: .95, zen: [.045, .145, .42], hor: [.42, .60, .85], glow: [1, .78, .52], gi: .6, fog: [.0000060, .000045, 900], cl: [3600, 4700, .27, 1], cl2: [8200, 9000, .22, .35], exp: .74, stars: 0 },
    noon: { az: 172, el: 46, sun: [1, .955, .88], si: 5.5, amb: [.36, .56, .98], ai: 1.02, zen: [.035, .13, .43], hor: [.40, .60, .90], glow: [1, .9, .74], gi: .42, fog: [.0000055, .000034, 900], cl: [3700, 5000, .30, 1], cl2: [8300, 9200, .26, .35], exp: .69, stars: 0 },
    sunset: { az: 256, el: 9, sun: [1, .60, .30], si: 5.4, amb: [.38, .44, .76], ai: 1.05, zen: [.04, .10, .31], hor: [.42, .38, .47], glow: [1, .46, .15], gi: 1.4, fog: [.0000075, .000050, 1000], cl: [3500, 4500, .30, 1], cl2: [8000, 9000, .40, .4], exp: .78, stars: .15 },
    dawn: { az: 104, el: 9, sun: [1, .63, .38], si: 5.2, amb: [.38, .47, .82], ai: 1.05, zen: [.035, .095, .31], hor: [.42, .43, .56], glow: [1, .54, .26], gi: 1.25, fog: [.0000065, .000060, 1100], cl: [2700, 3400, .36, 1], cl2: [8200, 9000, .28, .4], exp: .78, stars: .15 },
    monsoon: { az: 200, el: 40, sun: [1, .96, .90], si: 4.0, amb: [.44, .54, .68], ai: 1.0, zen: [.12, .19, .33], hor: [.44, .52, .60], glow: [.7, .7, .7], gi: .25, fog: [.0000105, .000042, 1300], cl: [2300, 4600, .50, 1], cl2: [8000, 9000, .5, .5], exp: .86, stars: 0 }
  };
  R.setTime = function (name, over) {
    const t = Object.assign({}, R.TIMES[name], over), a = t.az * Math.PI / 180, e = t.el * Math.PI / 180, k = (c, i) => new THREE.Color(c[0] * i, c[1] * i, c[2] * i);
    U.uSun.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); U.uSunC.value.copy(k(t.sun, t.si)); U.uAmb.value.copy(k(t.amb, t.ai)); U.uZen.value.copy(k(t.zen, 1)); U.uHor.value.copy(k(t.hor, 1)); U.uGlow.value.copy(k(t.glow, t.gi));
    U.uFog.value.set(...t.fog); U.uCl.value.set(...t.cl); U.uCl2.value.set(...t.cl2); U.uStars.value = t.stars; post.uExp.value = t.exp; R.time = t; R.bakeLight(); makeEnv(); first = true;
  };  let pmrem, envRT;
  function makeEnv() {
    if (!pmrem) pmrem = new THREE.PMREMGenerator(ren);
    const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: U, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: GL + 'varying vec3 vD; void main(){ vec3 d = normalize(vD); vec3 c = sky(d); float a = atan(d.z, d.x), h = .10 + .07 * sin(a * 3.) + .05 * sin(a * 7. + 1.) + .03 * sin(a * 17.); vec3 g = mix(vec3(.10, .10, .11), vec3(.55, .6, .68), smoothstep(-.25, h, d.y)) * (uAmb * .7 + uSunC * .16); c = mix(g, c, smoothstep(h - .02, h + .02, d.y)); gl_FragColor = vec4(c, 1.); }' }));
    s.add(m); const o = pmrem.fromScene(s, 0.01, 0.1, 100); if (envRT) envRT.dispose(); envRT = o; R.scene.environment = o.texture; m.geometry.dispose(); m.material.dispose();
    R.sunLight.color.copy(U.uSunC.value); R.sunLight.intensity = 1;
  }  // Ordinary materials also need the mountains' shadows.
  R.lit = function (m) {
    m.onBeforeCompile = (s) => { for (const k of ['tShade', 'tShL', 'uShL']) s.uniforms[k] = U[k];
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wq = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nwq = instanceMatrix * wq;\n#endif\nvWP = (modelMatrix * wq).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform highp sampler2D tShade, tShL; uniform vec4 uShL;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n{ vec2 a = texture2D(tShade, (vWP.xz - vec2(-480000., -300000.)) / vec2(960500., 576500.)).rg; vec2 u = (vWP.xz - uShL.xy) * uShL.z, e = abs(u - .5); vec2 sh = uShL.w > .5 && max(e.x, e.y) < .49 ? texture2D(tShL, u).rg : a; float v = smoothstep(-30., 60., vWP.y - sh.r * 1000. + 24.); reflectedLight.directDiffuse *= v; reflectedLight.directSpecular *= v; reflectedLight.indirectDiffuse *= 1.7 * (.35 + .65 * sh.g); }`); };
    m.customProgramCacheKey = () => 'hj-lit'; return m;
  };

  // ---------- boot ----------
  R.init = function (canvas) {
    try { ren = R.ren = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch (e) { return false; }
    if (!ren.capabilities.isWebGL2 || !ren.extensions.get('EXT_color_buffer_float')) return false;
    ren.info.autoReset = true; ren.outputEncoding = THREE.LinearEncoding; ren.toneMapping = THREE.NoToneMapping; ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap; ren.setClearColor(0, 1);
    THREE.ColorManagement.legacyMode = false; if ('enabled' in THREE.ColorManagement) THREE.ColorManagement.enabled = true;
    R.scene = new THREE.Scene(); R.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 1.5, 700000);
    const s = R.sunLight = new THREE.DirectionalLight(0xffffff, 1); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); const k = s.shadow.camera; k.left = k.bottom = -48; k.right = k.top = 48; k.near = 10; k.far = 700; s.shadow.bias = -0.0006; s.shadow.normalBias = 0.05; R.scene.add(s, s.target);
    return true;
  };
  R.aimSun = function (p) { const s = R.sunLight; s.target.position.copy(p); s.position.copy(p).addScaledVector(U.uSun.value, 350); s.target.updateMatrixWorld(); };
})();
