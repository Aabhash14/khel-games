/* Himal Climb graphics: PBR texture sets drawn on the GPU, light from the sky, sun shadows, planar mirrors
   (ice terraces and glassy ice walls), volumetric fog with light shafts, emissive bloom and filmic grading. */
(() => {
  'use strict';
  const HC = (window.HC = window.HC || {});
  const T = window.THREE;
  if (!T) return; // main.js falls back to the 2D drawing
  T.ColorManagement.legacyMode = false; // hex colours are sRGB and get converted for linear lighting
  const GX = (HC.gfx = { tex: {}, mat: {}, Q: 2 });

  // Quality levels: pixel ratio cap, pixel budget, MSAA, fog buffer divisor and steps, mirror scale, bloom mips, shadow map size
  const LEVELS = [
    { dpr: 1, px: 0.7e6, msaa: 0, fog: 0, steps: 0, mirror: 0, bloom: 0, shadow: 1024 },
    { dpr: 1.25, px: 0.9e6, msaa: 0, fog: 4, steps: 12, mirror: 0.3, bloom: 4, shadow: 1024 },
    { dpr: 1.5, px: 1.6e6, msaa: 2, fog: 3, steps: 18, mirror: 0.4, bloom: 5, shadow: 2048 },
    { dpr: 2, px: 4e6, msaa: 4, fog: 2, steps: 34, mirror: 0.6, bloom: 6, shadow: 2048 },
  ];
  let L = LEVELS[2], ren, scene, camera, sun, spot, lantern;

  const col = () => ({ value: new T.Color() }), v3 = (x, y, z) => ({ value: new T.Vector3(x, y, z) }), m4 = () => ({ value: new T.Matrix4() }), f1 = (v) => ({ value: v }), tx = () => ({ value: null });
  const U = (GX.U = {
    uTime: f1(0), tNoise: tx(), uTop: col(), uMid: col(), uBot: col(), uGlow: col(), uSunC: col(), uSun: v3(0, 1, 0), uNight: f1(0), uDay: f1(1),
    tMirH: tx(), uMirHM: m4(), uMirHOn: f1(0), uMirHY: f1(0), // horizontal mirror: lake or terrace ice
    tMirV: tx(), uMirVM: m4(), uMirVOn: f1(0), // vertical mirror: the ice wall itself
  });

  // ---------- Procedural PBR sets ----------
  const NOISE = `precision highp float; varying vec2 vUv;
    vec2 md(vec2 a, float p){ return a - p * floor((a + .5) / p); } // wraps whole numbers without rounding errors, so tiles have no seams
    float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float vn(vec2 u, float p, float s){ u *= p; vec2 i = floor(u), f = fract(u); f = f*f*f*(f*(f*6.-15.)+10.); vec2 o = vec2(s * 17.3, s * 9.1);
      return mix(mix(h1(md(i, p) + o), h1(md(i + vec2(1,0), p) + o), f.x), mix(h1(md(i + vec2(0,1), p) + o), h1(md(i + vec2(1,1), p) + o), f.x), f.y); }
    float fb(vec2 u, float p, float s){ float a = .5, r = 0.; for (int i = 0; i < 5; i++) { r += a * vn(u, p, s + float(i)); p *= 2.; a *= .5; } return r / .97; }
    float rg(vec2 u, float p, float s){ float a = .5, r = 0.; for (int i = 0; i < 5; i++) { r += a * (1. - abs(vn(u, p, s + float(i)) * 2. - 1.)); p *= 2.; a *= .5; } return r / .97; }
    vec3 wo(vec2 u, float p, float s){ u *= p; vec2 i = floor(u), f = fract(u); float a = 9., b = 9., id = 0.;
      for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(float(x), float(y)), c = md(i + g, p) + s * 13.7; vec2 r = g + vec2(h1(c), h1(c + 71.3)) * .9 - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = h1(c + 7.7); } else if (d < b) b = d; }
      return vec3(sqrt(a), sqrt(b), id); }
    float ss(float a, float b, float x){ return smoothstep(a, b, x); }`;
  // [size, bump strength, surface code]: writes c (colour, average about 0.5 so it can multiply a tint by 2), h, r (roughness), m (metal)
  const SETS = {
    rock: [512, 2.6, `vec2 q = u + (vec2(fb(u, 4., 11.), fb(u, 4., 12.)) - .5) * .18; float a = rg(q, 5., 1.), b = fb(q, 18., 2.); vec3 w = wo(q, 6., 4.); float cr = 1. - ss(0., .09, w.y - w.x);
      h = a * 1.1 + b * .35 + w.z * .5 + vn(vec2(.3, q.y), 24., 7.) * .3 - cr * .55; c = mix(vec3(.30, .29, .28), vec3(.72, .69, .65), ss(.4, 1.5, h)) * (.75 + b * .5); c = mix(c, vec3(.60, .44, .30), ss(.55, .8, fb(u, 3., 20.)) * .4); c *= 1. - cr * .6; r = .88 - b * .16;`],
    moraine: [512, 2., `float a = fb(u, 6., 1.); vec3 w = wo(u, 11., 2.), w2 = wo(u, 34., 5.); float p = ss(.05, .24, w.y - w.x) * step(.3, w.z), p2 = ss(.06, .25, w2.y - w2.x) * step(.4, w2.z);
      h = a * .8 + p * (.35 + w.z * .7) + p2 * .35 * (1. - p); c = vec3(.46, .43, .40) * (.5 + a * .8); c = mix(c, vec3(.40 + w.z * .4) * vec3(1., .96, .92) * (.75 + fb(u, 40., 8.) * .5), p * .85); c = mix(c, vec3(.55) * (.6 + w2.z * .6), p2 * .5 * (1. - p)); r = .95 - p * .12;`],
    snow: [512, .9, `vec2 q = u + (vec2(fb(u, 5., 3.), fb(u, 5., 4.)) - .5) * .12; float a = fb(q, 5., 1.), sa = rg(vec2(q.x, q.y), 7., 6.), g = vn(u, 190., 2.); h = a * .8 + sa * .55 + g * .10; c = vec3(.88, .91, .95) * (.88 + a * .16); r = .72 - g * .30;`],
    ice: [512, 1.1, `vec2 q = u + (vec2(fb(u, 4., 3.), fb(u, 4., 4.)) - .5) * .22; vec3 k = wo(q, 4., 1.), k2 = wo(q * 1., 13., 2.); float cr = 1. - ss(.003, .035, k.y - k.x), c2 = (1. - ss(.004, .05, k2.y - k2.x)) * ss(.45, .7, fb(u, 4., 8.)); float a = fb(q, 6., 5.), bub = ss(.2, .05, wo(u, 60., 9.).x) * ss(.5, .7, a);
      h = a * .7 - cr * .5 + k.z * .25 - c2 * .2; c = vec3(.40, .46, .50) * (.62 + a * .7) * (.85 + k.z * .3); c = mix(c, vec3(.92, .96, .98), clamp(cr * .55 + c2 * .5 + bub * .5, 0., 1.)); r = .10 + a * .16 + cr * .35 + bub * .25;`],
    fabric: [256, 1.1, `float x = sin(u.x * 6.2832 * 48.), y = sin(u.y * 6.2832 * 48.), a = fb(u, 5., 1.); h = max(x, y) * .3 + a * .9; c = vec3(.5) * (.78 + a * .4 + max(x, y) * .06); r = .74 + a * .15;`],
    metal: [256, .4, `float a = fb(u, 5., 1.), b = vn(vec2(u.x, u.y * .1), 120., 2.); h = b * .2 + a * .2 - ss(.94, .97, vn(vec2(u.x + a * .1, .5), 90., 3.)) * .3; c = vec3(.5) * (.85 + a * .3); r = .24 + b * .14 + ss(.5, .8, a) * .2; m = 1.;`],
    plastic: [256, .25, `float a = fb(u, 4., 1.), b = fb(u, 30., 2.), sc = ss(.93, .97, vn(vec2(u.x + a * .1, .5), 90., 3.)) * ss(.45, .7, a); h = b * .4 - sc * .5; c = vec3(.5) * (.9 + a * .2) * (1. - sc * .25); r = .32 + a * .2 + sc * .3;`],
  };
  const qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), qg = new T.BufferGeometry();
  qg.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const qm = new T.Mesh(qg); qm.frustumCulled = false; qs.add(qm);
  const pass = (frag, uniforms, extra) => new T.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: frag, depthTest: false, depthWrite: false, ...extra });
  function draw(mat, target) { qm.material = mat; ren.setRenderTarget(target); ren.render(qs, qc); }
  const tileRT = (s, srgb) => new T.WebGLRenderTarget(s, s, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping,
    depthBuffer: false, encoding: srgb ? T.sRGBEncoding : T.LinearEncoding, anisotropy: Math.min(8, ren.capabilities.getMaxAnisotropy()) });

  let tiles = null, vol3;
  function* drawTiles() { // also re-run after a lost WebGL context
    const first = !tiles; tiles = tiles || {};
    // Each surface recipe runs once per pixel into a height buffer; the bump map is then taken from that, which keeps the shaders quick to compile.
    const hu = { tH: { value: null }, uE: { value: 0 }, uStr: { value: 0 } };
    const bump = pass('varying vec2 vUv; uniform sampler2D tH; uniform float uE, uStr; void main(){ float h = texture2D(tH, vUv).r, a = texture2D(tH, vUv + vec2(uE, 0.)).r, b = texture2D(tH, vUv + vec2(0., uE)).r; gl_FragColor = vec4(normalize(vec3(vec2(h - a, h - b) * uStr, 1.)) * .5 + .5, h); }', hu);
    const orm = pass('varying vec2 vUv; uniform sampler2D tH; void main(){ vec4 d = texture2D(tH, vUv); gl_FragColor = vec4(1., clamp(d.g, .04, 1.), d.b, 1.); }', hu);
    const copy = pass('varying vec2 vUv; uniform sampler2D tH; void main(){ gl_FragColor = texture2D(tH, vUv); }', hu);
    // Start every recipe compiling at once (plain WebGL, so the driver can use several threads) and draw each when it is ready.
    const gl = ren.getContext(), par = gl.getExtension('KHR_parallel_shader_compile'), vs = `#version 300 es
      out vec2 vUv; void main(){ vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
    const jobs = [...Object.keys(SETS).map((k) => [k, `vec3 c; float h, r, m = 0.; ${SETS[k][2]} o = uMode < .5 ? vec4(c, 1.) : vec4(h, r, m, 1.);`]), ['_n', 'o = vec4(fb(u, 4., 1.), fb(u, 9., 21.), 1. - wo(u, 8., 3.).x, vn(u, 64., 5.));']].map(([k, main]) => {
      const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, '#version 300 es\n' + NOISE.replace('varying', 'in') + `\nuniform float uMode; out vec4 o; void main(){ vec2 u = vUv; ${main} }`]].map(([type, src]) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); gl.attachShader(p, x); return x; });
      gl.linkProgram(p); return { k, p, sh };
    });
    const flat = (size) => new T.WebGLRenderTarget(size, size, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping });
    const raw = (p, mode, target) => { ren.setRenderTarget(target); ren.clear(); ren.resetState(); ren.setRenderTarget(target); gl.useProgram(p); gl.uniform1f(gl.getUniformLocation(p, 'uMode'), mode); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLES, 0, 3); ren.resetState(); };
    while (jobs.length) {
      const i = par ? jobs.findIndex((j) => gl.getProgramParameter(j.p, par.COMPLETION_STATUS_KHR)) : 0;
      if (i < 0) { yield; continue; }
      const { k, p, sh } = jobs.splice(i, 1)[0]; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('texture ' + k + ': ' + sh.map((x) => gl.getShaderInfoLog(x)).join());
      const [size, str] = SETS[k] || [256], C = flat(size); raw(p, 0, C); hu.tH.value = C.texture;
      if (k === '_n') { tiles._n = tiles._n || tileRT(256); draw(copy, tiles._n); U.tNoise.value = tiles._n.texture; } else {
        const t = (tiles[k] = tiles[k] || [tileRT(size, true), tileRT(size), tileRT(size)]); draw(copy, t[0]);
        raw(p, 1, C); hu.uE.value = 1 / size; hu.uStr.value = (str * size) / 100; draw(bump, t[1]); draw(orm, t[2]);
        if (first) GX.tex[k] = { map: t[0].texture, normal: t[1].texture, orm: t[2].texture };
      }
      C.dispose(); for (const x of sh) gl.deleteShader(x); gl.deleteProgram(p); yield;
    }
    for (const m of [bump, orm, copy]) m.dispose(); ren.setRenderTarget(null);
  }
  function makeVol() { // tiling 3D noise for the drifting mist
    const S = 32, d = new Uint8Array(S * S * S), h = (x, y, z, p, s) => { let n = Math.imul((x % p) + 57 * (y % p) + 113 * (z % p) + s * 7919, 374761393); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
    const f = (x, y, z, p, s) => {
      x = (x / S) * p; y = (y / S) * p; z = (z / S) * p; const i = x | 0, j = y | 0, k = z | 0; let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
      let r = 0; for (let a = 0; a < 8; a++) r += h(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2), p, s) * (a & 1 ? u : 1 - u) * (a & 2 ? v : 1 - v) * (a & 4 ? w : 1 - w); return r;
    };
    let o = 0; for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) d[o++] = 255 * (f(x, y, z, 4, 1) * 0.55 + f(x, y, z, 8, 2) * 0.3 + f(x, y, z, 16, 3) * 0.15);
    vol3 = new T.Data3DTexture(d, S, S, S); vol3.format = T.RedFormat; vol3.type = T.UnsignedByteType; vol3.minFilter = vol3.magFilter = T.LinearFilter;
    vol3.wrapS = vol3.wrapT = vol3.wrapR = T.RepeatWrapping; vol3.unpackAlignment = 1; vol3.needsUpdate = true;
  }

  // ---------- Materials ----------
  function patch(m, key, fn) { m.onBeforeCompile = fn; m.customProgramCacheKey = () => key; return m; }
  const pbr = (set, o) => { const t = GX.tex[set]; return new T.MeshStandardMaterial({ map: t.map, normalMap: t.normal, roughnessMap: t.orm, metalnessMap: t.orm, roughness: 1, metalness: 1, vertexColors: true, color: new T.Color(2, 2, 2), ...o }); };
  const WPOS = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;');
  };
  const TRI = 'vec3 tri(sampler2D t, vec3 q, vec3 b){ return texture2D(t, q.zy).rgb * b.x + texture2D(t, q.xz).rgb * b.y + texture2D(t, q.xy).rgb * b.z; }\n';
  // Blends the reflection for the mirror in s; k = strength, wob = normal wobble
  const mirrorGLSL = (n, k, wob) => `if (uMir${n}On > .01) { vec4 q = uMir${n}M * vec4(vWP, 1.); vec2 uv = q.xy / q.w + ${wob}; vec2 e = smoothstep(vec2(0.), vec2(.05), uv) * smoothstep(vec2(1.), vec2(.95), uv);
      float k = ${k} * e.x * e.y * step(0., q.w) * uMir${n}On; if (k > .003) reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, textureLod(tMir${n}, clamp(uv, 0., 1.), roughnessFactor * 7.).rgb * mirF, k); }`;

  function makeMaterials() {
    const M = GX.mat, X = GX.tex;
    M.fabric = pbr('fabric', { side: T.DoubleSide }); M.metal = pbr('metal'); M.plastic = pbr('plastic'); M.rock = pbr('rock', { metalness: 0 }); M.snow = pbr('snow', { metalness: 0, color: new T.Color(1.15, 1.15, 1.15) });
    M.ice = new T.MeshPhysicalMaterial({ map: X.ice.map, normalMap: X.ice.normal, roughnessMap: X.ice.orm, roughness: 1, metalness: 0, vertexColors: true, color: new T.Color(2, 2, 2), clearcoat: 0.8, clearcoatRoughness: 0.12, emissive: 0x0a2c40, emissiveIntensity: 0.6 });
    M.lens = new T.MeshStandardMaterial({ color: 0x3a1c08, roughness: 0.06, metalness: 0.9 });
    M.tent = pbr('fabric', { side: T.DoubleSide, emissive: 0xff8a2a, emissiveIntensity: 0 }); // lit from the inside at night
    // Emissive parts output values far above 1, which is what the bloom pass picks up
    const glow = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b), fog: false });
    M.lamp = glow(1, 1, 1); M.lantern = glow(1, 1, 1); M.crack = glow(5, 1.1, 0.16); M.gauge = glow(0.7, 3.2, 6); M.warn = glow(7, 0.5, 0.3); M.tea = glow(3.4, 1.9, 0.5);
    M.flag = patch(pbr('fabric', { side: T.DoubleSide, normalMap: null }), 'flag', (s) => {
      s.uniforms.uTime = U.uTime;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute float aW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float p = uTime * 6. + position.x * 5.; transformed.z += (sin(p) * .05 + .03) * aW; transformed.x += sin(p * .7 + 1.) * .025 * aW; transformed.y += abs(sin(p * .5)) * .02 * aW; }');
    });

    // The wall: rock, moraine, ice and snow blended by vertex weights, mapped in world space
    M.wall = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: T.DoubleSide }), 'wall', (s) => {
      Object.assign(s.uniforms, { tRa: { value: X.rock.map }, tRn: { value: X.rock.normal }, tMa: { value: X.moraine.map }, tMn: { value: X.moraine.normal }, tIa: { value: X.ice.map }, tIn: { value: X.ice.normal }, tIo: { value: X.ice.orm }, tSa: { value: X.snow.map }, tSn: { value: X.snow.normal },
        tNoise: U.tNoise, tMirV: U.tMirV, uMirVM: U.uMirVM, uMirVOn: U.uMirVOn, uDay: U.uDay });
      WPOS(s);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT; attribute float aC; varying vec4 vT; varying float vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = aT; vC = aC;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vT; varying float vC; uniform sampler2D tRa, tRn, tMa, tMn, tIa, tIn, tIo, tSa, tSn, tNoise, tMirV; uniform mat4 uMirVM; uniform float uMirVOn, uDay; float iceK; vec2 iceN;\n' + TRI)
        .replace('#include <normal_fragment_maps>', `{
          vec3 wn = inverseTransformDirection(normal, viewMatrix); vec3 tint = diffuseColor.rgb; vec3 b = pow(abs(wn), vec3(4.)); b /= b.x + b.y + b.z;
          vec4 n1 = texture2D(tNoise, vWP.xy / 7.3), n2 = texture2D(tNoise, vWP.xy / 1.9); vec3 q = vWP / 2.6, qi = vWP / 3.4, qs = vWP / 1.7;
          float up = smoothstep(.16, .52, wn.y + (n2.r - .5) * .5 + (n1.g - .5) * .35); // snow settles on whatever faces up
          vec4 w = vT; float cover = up * (w.x * .95 + w.w * .7 + w.y * .8); w.xyw *= 1. - up * vec3(.95, .8, .7); w.z += cover; w *= .55 + vec4(n2.g, n1.r, n2.r, n1.g); w = pow(max(w, 0.), vec4(2.5)); w /= w.x + w.y + w.z + w.w + 1e-4;
          float strata = texture2D(tNoise, vec2(.37, vWP.y / 2.3 + n1.r * .12)).g;
          vec3 ra = tri(tRa, q, b) * tint * 2.6 * (.62 + strata * .8), ma = texture2D(tMa, q.xy * 1.3).rgb * tint * 2.6, ia = texture2D(tIa, qi.xy).rgb * tint * 2.6, sa = mix(texture2D(tSa, qs.xy).rgb, texture2D(tSa, qs.xz).rgb, b.y) * vec3(.94, .96, 1.);
          diffuseColor.rgb = ra * w.x + ia * w.y + sa * w.z + ma * w.w;
          iceK = w.y; float ir = texture2D(tIo, qi.xy).g; roughnessFactor = dot(w, vec4(.86, ir, .68, .95));
          vec2 rx = texture2D(tRn, q.zy).xy * 2. - 1., ry = texture2D(tRn, q.xz).xy * 2. - 1., rz = texture2D(tRn, q.xy).xy * 2. - 1.;
          vec3 rn = vec3(0., rx.y, rx.x) * b.x + vec3(ry.x, 0., ry.y) * b.y + vec3(rz, 0.) * b.z;
          iceN = texture2D(tIn, qi.xy).xy * 2. - 1.; vec2 sn = texture2D(tSn, qs.xy).xy * 2. - 1., mn = texture2D(tMn, q.xy * 1.3).xy * 2. - 1.;
          wn = normalize(wn + rn * 1.1 * w.x + vec3(iceN * .5 * w.y + sn * .55 * w.z + mn * 1.1 * w.w, 0.));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .07, .15) * (.6 + n2.r), vC * .9);
          totalEmissiveRadiance += (vec3(.008, .055, .085) * iceK * (.4 + n1.r) + vec3(.0, .035, .07) * vC) * uDay; // light passing through the ice
          normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float mirF = .05 + .55 * pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.) + .07; ' + mirrorGLSL('V', 'iceK * (1. - vC) * smoothstep(1.2, .2, -vWP.z)', 'iceN * .025') + ' }');
    });
    // Terraces and the glacier lake: snow drifts around patches of polished ice that mirror the scene
    M.ledge = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: T.DoubleSide }), 'ledge', (s) => {
      Object.assign(s.uniforms, { tSa: { value: X.snow.map }, tSn: { value: X.snow.normal }, tRa: { value: X.rock.map }, tRn: { value: X.rock.normal }, tIa: { value: X.ice.map }, tIn: { value: X.ice.normal }, tNoise: U.tNoise, tMirH: U.tMirH, uMirHM: U.uMirHM, uMirHOn: U.uMirHOn, uMirHY: U.uMirHY });
      WPOS(s);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tSa, tSn, tRa, tRn, tIa, tIn, tNoise, tMirH; uniform mat4 uMirHM; uniform float uMirHOn, uMirHY; float pool; vec2 poolN;\n' + TRI)
        .replace('#include <normal_fragment_maps>', `{
          vec3 wn = inverseTransformDirection(normal, viewMatrix); vec3 b = pow(abs(wn), vec3(4.)); b /= b.x + b.y + b.z; float top = smoothstep(.75, .97, wn.y), lake = vColor.g; // vertex green: how icy
          vec4 n1 = texture2D(tNoise, vWP.xz / 6.1 + vWP.y * .13), n2 = texture2D(tNoise, vWP.xz / 1.3); float nn = n1.r * .72 + n2.r * .28;
          pool = top * smoothstep(.56, .47, nn + (1. - lake) * .6);
          vec3 sa = tri(tSa, vWP / 1.7, b) * vec3(.94, .96, 1.), ra = tri(tRa, vWP / 2.6, b) * vec3(.42, .39, .38); vec3 ia = texture2D(tIa, vWP.xz / 3.).rgb * vec3(.10, .30, .42);
          float snowy = smoothstep(-.25, .25, wn.y + (n2.g - .5) * .6);
          diffuseColor.rgb = mix(mix(ra, sa, snowy), ia, pool); roughnessFactor = mix(mix(.88, .7, snowy), .05 + n2.g * .10, pool);
          poolN = texture2D(tIn, vWP.xz / 3.).xy * 2. - 1.; vec2 sn = texture2D(tSn, vWP.xz / 1.7).xy * 2. - 1.; vec2 nm = mix(sn * .5, poolN * .06, pool); vec2 rn = (texture2D(tRn, vWP.xy / 2.6).xy * 2. - 1.) * (1. - top);
          wn = normalize(wn + vec3(nm.x + rn.x, rn.y, nm.y)); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float mirF = .06 + .94 * pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.2); ' + mirrorGLSL('H', 'pool * smoothstep(.06, .02, abs(vWP.y - uMirHY))', 'poolN * vec2(.006, .012)') + ' }');
    });
    // Distant ranges
    M.far = patch(new T.MeshStandardMaterial({ roughness: 0.9, side: T.DoubleSide }), 'far', (s) => {
      Object.assign(s.uniforms, { tNoise: U.tNoise, tRa: { value: X.rock.map } });
      WPOS(s);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP; uniform sampler2D tNoise, tRa;\n' + TRI)
        .replace('#include <normal_fragment_maps>', `{ vec3 wn = inverseTransformDirection(normal, viewMatrix); vec3 b = pow(abs(wn), vec3(4.)); b /= b.x + b.y + b.z; vec4 n = texture2D(tNoise, vLP.xz / 330.), n2 = texture2D(tNoise, vLP.xy / 90.);
          float sn = smoothstep(.50, .68, wn.y + (n.g - .5) * .35 + (n2.g - .5) * .45 + smoothstep(100., 420., vLP.y) * .16);
          diffuseColor.rgb = mix(tri(tRa, vLP / 170., b) * vec3(.42, .39, .40), vec3(.86, .90, .97), sn);
          wn = normalize(wn + vec3(n2.r - .5, n2.g - .5, n.a - .5) * .5 * (1. - sn * .6)); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`);
    });
  }

  // ---------- Sky ----------
  const SKY = `uniform vec3 uTop, uMid, uBot, uGlow, uSun;
    vec3 skyC(vec3 d){ float y = max(d.y, 0.), m = max(dot(d, uSun), 0.); vec3 c = mix(mix(uBot, uMid, smoothstep(-.01, .06, y)), uTop, smoothstep(.02, .32, y)); return c + uGlow * (pow(m, 5.) * .30 * (.3 + exp(-y * 6.)) + pow(m, 70.) * .7); }`;
  const skyMat = (disc) => new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: U.uTop, uMid: U.uMid, uBot: U.uBot, uGlow: U.uGlow, uSun: U.uSun, uSunC: U.uSunC, tNoise: U.tNoise, uTime: U.uTime, uNight: U.uNight, uDisc: { value: disc } },
    vertexShader: 'varying vec3 vp; void main(){ vp = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: SKY + `uniform sampler2D tNoise; uniform vec3 uSunC; uniform float uTime, uNight, uDisc; varying vec3 vp;
      float h3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      void main(){ vec3 d = normalize(vp), c = skyC(d); float m = max(dot(d, uSun), 0.);
        c += uSunC * smoothstep(.9992, .9996, m) * 14. * uDisc * (1. - uNight);
        if (d.y > .01) { vec2 w = d.xz / (d.y + .22) * vec2(.10, .22) + uTime * .0015; float n = texture2D(tNoise, w).r * .6 + texture2D(tNoise, w * 2.7 + .3).g * .28 + texture2D(tNoise, w * 7.1).r * .12;
          c = mix(c, uBot * .75 + uSunC * .10 + uGlow * pow(m, 8.) * .6, smoothstep(.48, .80, n) * smoothstep(.01, .16, d.y) * .55 * (1. - uNight * .7)); }
        if (uNight * uDisc > .01) { vec3 g = d * 170., i = floor(g); float r = h3(i); vec3 o = fract(g) - .5; float st = step(.985, r) * smoothstep(.36, .0, length(o)); c += vec3(.8, .9, 1.) * st * (.6 + 2.6 * fract(r * 991.)) * (.7 + .3 * sin(uTime * 2. + r * 900.)) * uNight * smoothstep(-.02, .12, d.y); }
        c = mix(c, uBot * (.85 - .25 * uNight), smoothstep(0., -.2, d.y) * (1. - uDisc)); gl_FragColor = vec4(c, 1.); }` });
  let sky, envScene, pmrem, envRT;
  function bakeEnv() {
    pmrem = pmrem || new T.PMREMGenerator(ren);
    if (!envScene) { envScene = new T.Scene(); envScene.add(new T.Mesh(new T.SphereGeometry(10, 32, 16), skyMat(0))); }
    const old = envRT; envRT = pmrem.fromScene(envScene, 0, 0.1, 50); scene.environment = envRT.texture; if (old) old.dispose();
  }

  // ---------- Planar mirrors ----------
  const mirrors = { H: { cam: new T.PerspectiveCamera(), rt: null }, V: { cam: new T.PerspectiveCamera(), rt: null } };
  const v = new T.Vector3(), w = new T.Vector3(), cp = new T.Vector3(), look = new T.Vector3(), rotM = new T.Matrix4(), plane = new T.Plane(), cq = new T.Vector4(), bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  function mirror(m, pt, n, texM) {
    cp.setFromMatrixPosition(camera.matrixWorld);
    if (v.copy(pt).sub(cp).dot(n) > -0.05) return false; // camera behind the surface
    const c = m.cam; rotM.extractRotation(camera.matrixWorld);
    v.reflect(n).negate().add(pt); look.set(0, 0, -1).applyMatrix4(rotM).add(cp); w.copy(pt).sub(look).reflect(n).negate().add(pt);
    c.position.copy(v); c.up.set(0, 1, 0).applyMatrix4(rotM).reflect(n); c.lookAt(w); c.updateMatrixWorld();
    c.projectionMatrix.copy(camera.projectionMatrix); const e = c.projectionMatrix.elements; e[8] = -e[8]; // our lens is shifted, and a mirror flips it sideways
    texM.copy(bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // clip everything behind the surface with an oblique near plane
    plane.setFromNormalAndCoplanarPoint(n, pt).applyMatrix4(c.matrixWorldInverse); cq.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const qx = (Math.sign(cq.x) + e[8]) / e[0], qy = (Math.sign(cq.y) + e[9]) / e[5], qw = (1 + e[10]) / e[14];
    cq.multiplyScalar(2 / (cq.x * qx + cq.y * qy - cq.z + cq.w * qw)); e[2] = cq.x; e[6] = cq.y; e[10] = cq.z + 1 - 0.002; e[14] = cq.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    ren.setRenderTarget(m.rt); ren.render(scene, c); return true;
  }

  // ---------- Post passes ----------
  let R = null, P = {}, W = 0, H = 0;
  const F = (GX.F = { tS: tx(), tD: tx(), tF: tx(), tB: tx(), tSh: tx(), t3: tx(), uIVP: m4(), uShM: m4(), uCam: v3(0, 0, 0), uFogC: col(), uLP: v3(0, 0, 0), uLD: v3(0, 0, -1), uLC: col(), uLitC: col(),
    uMist: f1(0.03), uWind: { value: new T.Vector3() }, uSea: { value: new T.Vector4(0, 60, 0.02, 0.00012) }, // cloud sea: level, thickness, density, plus clear-air haze
    uPx: { value: new T.Vector2() }, uFPx: { value: new T.Vector2() }, uTh: f1(0), uExp: f1(1), uBloom: f1(0.5), uNF: { value: new T.Vector2(0.5, 6000) } });
  const rt = (a, b, o) => new T.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...o });
  const pickU = (o, keys) => Object.fromEntries(keys.split(' ').map((k) => [k, o[k]]));
  function makePasses() {
    Object.values(P).forEach((m) => m.dispose()); P = {};
    if (L.fog) P.fog = pass(SKY + `
      #include <packing>
      precision highp sampler3D; varying vec2 vUv; uniform highp sampler2D tD; uniform sampler2D tSh, tNoise; uniform sampler3D t3; uniform mat4 uIVP, uShM; uniform vec3 uCam, uFogC, uLP, uLD, uLC, uLitC, uWind; uniform vec4 uSea; uniform float uMist, uTime;
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      float mist(vec3 p){ vec3 q = (p - uWind) / vec3(13., 8., 13.); float n = textureLod(t3, q, 0.).r * .62 + textureLod(t3, q * 2.7 + .4, 0.).r * .38; return uMist * (.12 + smoothstep(.42, .72, n) * 1.6); }
      float vis(vec3 p){ vec3 q = (uShM * vec4(p, 1.)).xyz; vec2 e = min(q.xy, 1. - q.xy); if (min(e.x, e.y) < 0. || q.z > 1.) return 1.; return step(q.z - .004, unpackRGBAToDepth(textureLod(tSh, q.xy, 0.))); }
      void main(){ float z = textureLod(tD, vUv, 0.).r; vec4 e = uIVP * vec4(vec3(vUv, z) * 2. - 1., 1.); vec3 d = e.xyz / e.w; float t = length(d); d /= t; bool skyPx = z >= 1.; if (skyPx) t = 5500.;
        float t0 = 3., tm = min(t, 44.), j = ign(gl_FragCoord.xy), T = 1., pt = t0, m = max(dot(d, uSun), 0.); vec3 S = vec3(0.);
        for (int i = 0; i < ${L.steps}; i++) { float f = (float(i) + 1.) / ${L.steps}.; float nt = t0 + max(tm - t0, 0.) * f, ds = nt - pt, s = pt + ds * j; pt = nt; vec3 p = uCam + d * s;
          float sg = mist(p); vec3 li = uFogC * .75 + uLitC * vis(p) * (.55 + 1.6 * pow(m, 6.));
          if (uLC.r > 0.) { vec3 q = p - uLP; float l = length(q); li += uLC * smoothstep(.80, .97, dot(q / l, uLD)) / (1. + l * l * .35); }
          float a = exp(-sg * ds); S += T * li * (1. - a); T *= a; }
        if (t > 180.) { // far away: clear-air haze and a sea of clouds filling the valleys
          float tc = d.y < -.001 ? min(t, (uSea.x - uCam.y) / d.y) : t; tc = max(tc, 180.); vec2 cx = (uCam + d * tc).xz + uWind.xz * 6.;
          float n = textureLod(tNoise, cx / 1500., 0.).r * .65 + textureLod(tNoise, cx / 430., 0.).g * .35, n2 = textureLod(tNoise, (cx + uSun.xz * 90.) / 1500., 0.).r * .65 + textureLod(tNoise, (cx + uSun.xz * 90.) / 430., 0.).g * .35;
          float ease = smoothstep(4200., 1400., tc); n = mix(.5, n, ease); n2 = mix(.5, n2, ease); // no streaks where the clouds meet the horizon
          float lvl = uSea.x + (n - .5) * uSea.y * 3.2, k = d.y / uSea.y, len = t - 180., y1 = uCam.y + d.y * 180. - lvl;
          float hi = abs(k * len) < 1e-3 ? len : (1. - exp(-clamp(k * len, -12., 60.))) / k; float od = uSea.z * min(exp(-clamp(y1 / uSea.y, -3., 30.)) * hi, 1e5);
          vec3 cc = uFogC * (.62 + n * .45) + uLitC * clamp(.75 + (n - n2) * 5., .15, 1.7); float a = exp(-od); 
          float hz = exp(-uSea.w * len * exp(-max(d.y, 0.) * 5.)); if (skyPx) hz = 1.; vec3 hc = skyC(normalize(vec3(d.x, .02, d.z)));
          S += T * (hc * (1. - hz) * a + mix(hc, cc, .35 + .65 * exp(-tc * .00035)) * (1. - a)); T *= a * hz; }
        gl_FragColor = vec4(S, T); }`, { ...pickU(F, 'tD tSh t3 uIVP uShM uCam uFogC uLP uLD uLC uLitC uMist uWind uSea'), ...pickU(U, 'tNoise uTime uTop uMid uBot uGlow uSun') });
    P.comp = pass(`varying vec2 vUv; uniform sampler2D tS, tF; uniform highp sampler2D tD; uniform vec2 uFPx, uNF;
      float lin(float z){ return uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); }
      void main(){ vec3 c = texture2D(tS, vUv).rgb; float z = lin(texture2D(tD, vUv).r); vec4 s = vec4(0.); float a = 0.; // depth-aware upsampling
        for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec2 u = vUv + (vec2(float(x), float(y)) * 1.5 - .75) * uFPx; vec2 g = (floor(u / uFPx) + .5) * uFPx; float dz = abs(lin(textureLod(tD, g, 0.).r) - z) / z; float k = exp(-dz * 14.) + 1e-4; s += textureLod(tF, u, 0.) * k; a += k; }
        s /= a; gl_FragColor = vec4(min(max(c * s.a + s.rgb, 0.), 60.), 1.); }`, pickU(F, 'tS tF tD uFPx uNF'));
    P.down = pass(`varying vec2 vUv; uniform sampler2D tS; uniform vec2 uPx; uniform float uTh; vec3 s(vec2 o){ vec3 c = texture2D(tS, vUv + o * uPx).rgb; if (uTh > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uTh, uTh * 2., l); c /= 1. + max(c.r, max(c.g, c.b)) * .03; } return c; }
      void main(){ gl_FragColor = vec4(s(vec2(0.)) * .2 + (s(vec2(1., 1.)) + s(vec2(-1., 1.)) + s(vec2(1., -1.)) + s(vec2(-1.))) * .15 + (s(vec2(2., 0.)) + s(vec2(-2., 0.)) + s(vec2(0., 2.)) + s(vec2(0., -2.))) * .05, 1.); }`, pickU(F, 'tS uPx uTh'));
    P.up = pass('varying vec2 vUv; uniform sampler2D tS; uniform vec2 uPx; vec3 s(float x, float y){ return texture2D(tS, vUv + vec2(x, y) * uPx).rgb; } void main(){ gl_FragColor = vec4((s(0.,0.) * 4. + (s(1.,0.) + s(-1.,0.) + s(0.,1.) + s(0.,-1.)) * 2. + s(1.,1.) + s(-1.,1.) + s(1.,-1.) + s(-1.,-1.)) / 16. * .8, 1.); }', pickU(F, 'tS uPx'), { blending: T.AdditiveBlending, transparent: true });
    P.final = pass(`varying vec2 vUv; uniform sampler2D tS, tB; uniform float uExp, uBloom;
      vec3 aces(vec3 v){ v = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777) * v; vec3 a = v * (v + .0245786) - .000090537, b = v * (.983729 * v + .4329510) + .238081; v = a / b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * v, 0., 1.); }
      void main(){ vec3 c = texture2D(tS, vUv).rgb; ${L.bloom ? 'c += texture2D(tB, vUv).rgb * uBloom;' : ''} c = aces(c * uExp); float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1.12); vec2 q = vUv - .5; c *= 1. - dot(q, q) * .35;
        c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; gl_FragColor = vec4(c, 1.); }`, pickU(F, 'tS tB uExp uBloom'));
  }
  function free() { if (R) { R.scene.depthTexture.dispose(); [R.scene, R.comp, R.fog, ...R.b].forEach((t) => t && t.dispose()); } for (const k in mirrors) if (mirrors[k].rt) mirrors[k].rt.dispose(); }
  GX.resize = () => {
    if (!ren) return; free();
    const dpr = Math.min(window.devicePixelRatio || 1, L.dpr), iw = Math.max(1, window.innerWidth), ih = Math.max(1, window.innerHeight);
    ren.setPixelRatio(dpr * Math.min(1, Math.sqrt(L.px / (iw * ih * dpr * dpr)))); ren.setSize(iw, ih, false); W = ren.domElement.width; H = ren.domElement.height;
    const depth = new T.DepthTexture(W, H, T.UnsignedIntType); depth.minFilter = depth.magFilter = T.NearestFilter;
    R = { scene: rt(W, H, { depthBuffer: true, depthTexture: depth, samples: L.msaa }), comp: L.fog ? rt(W, H) : null, fog: L.fog ? rt(W / L.fog, H / L.fog) : null, b: [] };
    let bw = W, bh = H; for (let i = 0; i < L.bloom; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); R.b.push(rt(bw, bh)); }
    for (const k in mirrors) {
      mirrors[k].rt = L.mirror ? rt(W * L.mirror, H * L.mirror, { depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }) : null;
      mirrors[k].ok = false; U['tMir' + k].value = L.mirror ? mirrors[k].rt.texture : tiles._n.texture;
    }
  };
  GX.setQuality = (q) => {
    GX.Q = Math.max(0, Math.min(3, q | 0)); L = LEVELS[GX.Q];
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } sun.shadow.mapSize.set(L.shadow, L.shadow);
    makePasses(); GX.resize();
  };

  // ---------- Setup ----------
  // init() checks the device and returns at once; load() is a generator that does the slow work in small steps.
  GX.init = (canvas) => {
    try { ren = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch { return false; }
    if (!ren.capabilities.isWebGL2 || (!ren.extensions.has('EXT_color_buffer_float') && !ren.extensions.has('EXT_color_buffer_half_float'))) { ren.dispose(); return false; }
    ren.outputEncoding = T.LinearEncoding; ren.toneMapping = T.NoToneMapping; ren.info.autoReset = false; // the final pass grades and encodes
    ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFShadowMap; ren.shadowMap.autoUpdate = false;
    const gl = ren.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
    GX.modest = /Intel|Iris|UHD|Mali|Adreno|PowerVR|SwiftShader|Basic Render/i.test(name) && !/Arc/i.test(name); // integrated graphics start one level lower
    GX.ren = ren; return true;
  };
  GX.load = function* (q) {
    scene = GX.scene = new T.Scene(); camera = GX.camera = new T.PerspectiveCamera(50, 1, 0.5, 6000); camera.layers.enableAll();
    sun = GX.sun = new T.DirectionalLight(0xffffff, 1); sun.castShadow = true; scene.add(sun, sun.target);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -9; sc.right = sc.top = 9; sc.near = 1; sc.far = 60; sun.shadow.normalBias = 0.02; sun.shadow.bias = -0.0006;
    spot = GX.spot = new T.SpotLight(0xfff0d0, 0, 16, 0.72, 0.85, 1); scene.add(spot, spot.target); // headlamp
    lantern = GX.lantern = new T.PointLight(0xffa04a, 0, 5, 1.6); scene.add(lantern); // nearest camp lantern
    yield* drawTiles(); makeVol(); yield; F.t3.value = vol3; makeMaterials();
    sky = new T.Mesh(new T.SphereGeometry(5600, 32, 16), skyMat(1)); sky.renderOrder = 5; sky.frustumCulled = false; scene.add(sky);
    scene.fog = new T.Fog(0xcfd9de, 60, 4200);
    mirrors.V.cam.layers.set(0); mirrors.H.cam.layers.enable(1); // layer 0 props, 1 wall and far peaks, 2 snowflakes
    GX.setQuality(q);
    ren.domElement.addEventListener('webglcontextrestored', () => { for (const _ of drawTiles()); GX.bake(); });
  };
  // Builds every shader before play starts. three.js waits for each program in turn, so first collect the sources without
  // compiling, let the driver compile them all in parallel, then run the normal build, which finds them in the program cache.
  GX.compile = function* (mats, geo) {
    const gl = ren.getContext(), par = gl.getExtension('KHR_parallel_shader_compile'), keep = scene.children.filter((c) => !c.isLight && c.type !== 'Object3D');
    const build = (list) => { ren.setRenderTarget(R.scene); for (const c of keep) scene.remove(c); const o = list.map((m) => { const x = new T.Mesh(geo, m); x.receiveShadow = true; scene.add(x); return x; }); try { ren.compile(scene, camera); } finally { for (const x of o) scene.remove(x); for (const c of keep) scene.add(c); ren.setRenderTarget(null); } };
    if (par) {
      const src = new Map(), progs = new Map(), names = ['shaderSource', 'compileShader', 'attachShader', 'bindAttribLocation', 'linkProgram', 'getProgramParameter', 'getShaderParameter', 'getProgramInfoLog', 'getShaderInfoLog'], check = ren.debug.checkShaderErrors;
      const get = (p) => progs.get(p) || progs.set(p, { sh: [], at: [] }).get(p), fake = { shaderSource: (x, t) => src.set(x, t), compileShader() {}, attachShader: (p, x) => get(p).sh.push(x), bindAttribLocation: (p, i, n) => get(p).at.push([i, n]), linkProgram() {}, getProgramParameter: () => 0, getShaderParameter: () => true, getProgramInfoLog: () => '', getShaderInfoLog: () => '' };
      const twins = mats.map((m) => { const c = m.clone(); if (Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) { c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; } return c; });
      ren.debug.checkShaderErrors = false; for (const n of names) gl[n] = fake[n];
      try { build(twins); } finally { for (const n of names) delete gl[n]; ren.debug.checkShaderErrors = check; }
      const real = [...progs.values()].map(({ sh, at }) => { const p = gl.createProgram(), xs = sh.map((x, i) => { const y = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(y, src.get(x)); gl.compileShader(y); gl.attachShader(p, y); return y; }); for (const [i, n] of at) gl.bindAttribLocation(p, i, n); gl.linkProgram(p); return { p, xs }; });
      for (const t of twins) t.dispose();
      while (real.some((r) => !gl.getProgramParameter(r.p, par.COMPLETION_STATUS_KHR))) yield;
      for (const m of mats) { build([m]); yield; }
      for (const r of real) { for (const x of r.xs) gl.deleteShader(x); gl.deleteProgram(r.p); }
    } else for (const m of mats) { build([m]); yield; }
  };
  GX.bake = bakeEnv;

  // ---------- Frame ----------
  let tick = 0, beat = false;
  const N_UP = new T.Vector3(0, 1, 0), N_OUT = new T.Vector3(0, 0, 1), pt = new T.Vector3(), lx = new T.Vector3(), ly = new T.Vector3(), ctr = new T.Vector3();
  // c: { focus: centre of the shadow box, light: direction to the light, mirrorY: height of the ice surface in view or null, iceWall: 0..1 }
  GX.render = (c) => {
    ren.info.reset(); cp.setFromMatrixPosition(camera.matrixWorld); sky.position.copy(cp);
    const d = c.light, px = 18 / L.shadow; ctr.copy(c.focus); lx.set(0, 1, 0).cross(d).normalize(); ly.copy(d).cross(lx); // snapped to texels so shadow edges do not crawl
    ctr.addScaledVector(lx, Math.round(ctr.dot(lx) / px) * px - ctr.dot(lx)).addScaledVector(ly, Math.round(ctr.dot(ly) / px) * px - ctr.dot(ly));
    sun.position.copy(ctr).addScaledVector(d, 28); sun.target.position.copy(ctr); sun.target.updateMatrixWorld(); ren.shadowMap.needsUpdate = GX.Q > 1 || !sun.shadow.map || (beat = !beat); // every other frame on the lower levels
    const fog = scene.fog; fog.color.copy(U.uBot.value); fog.near = 60; fog.far = 4200; // mirrors and the low setting use plain fog; otherwise the volumetric pass adds it
    U.uMirVOn.value = U.uMirHOn.value = 0; let onV = 0, onH = 0;
    if (L.mirror) {
      GX.mat.ledge.visible = false;
      const turn = (tick = (tick + 1) % 2); // each mirror refreshes every other frame
      if (c.iceWall <= 0.01) mirrors.V.ok = false; else if (turn || !mirrors.V.ok) mirrors.V.ok = mirror(mirrors.V, pt.set(0, cp.y, -0.12), N_OUT, U.uMirVM.value);
      if (mirrors.V.ok) onV = c.iceWall;
      U.uMirVOn.value = onV;
      if (c.mirrorY === null) mirrors.H.ok = false; else if (!turn || !mirrors.H.ok || U.uMirHY.value !== c.mirrorY) { mirrors.H.ok = mirror(mirrors.H, pt.set(0, c.mirrorY, 0), N_UP, U.uMirHM.value); U.uMirHY.value = c.mirrorY; }
      if (mirrors.H.ok) onH = 1;
      GX.mat.ledge.visible = true;
    }
    U.uMirHOn.value = onH;
    if (L.fog) { fog.near = 1e6; fog.far = 2e6; }
    ren.setRenderTarget(R.scene); ren.render(scene, camera);
    let out = R.scene.texture;
    if (L.fog) {
      F.tD.value = R.scene.depthTexture; F.uNF.value.set(camera.near, camera.far); F.uCam.value.copy(cp); F.uShM.value.copy(sun.shadow.matrix); F.tSh.value = sun.shadow.map ? sun.shadow.map.texture : null;
      rotM.copy(camera.matrixWorld).setPosition(0, 0, 0); F.uIVP.value.copy(rotM).multiply(camera.projectionMatrixInverse); F.uFPx.value.set(1 / R.fog.width, 1 / R.fog.height);
      draw(P.fog, R.fog); F.tF.value = R.fog.texture; F.tS.value = out; draw(P.comp, R.comp); out = R.comp.texture;
    }
    if (L.bloom) {
      let src = out, sw = W, sh = H;
      R.b.forEach((t, i) => { F.tS.value = src; F.uPx.value.set(1 / sw, 1 / sh); F.uTh.value = i ? 0 : 1.7; draw(P.down, t); src = t.texture; sw = t.width; sh = t.height; });
      const ac = ren.autoClear; ren.autoClear = false;
      for (let i = R.b.length - 1; i > 0; i--) { F.tS.value = R.b[i].texture; F.uPx.value.set(1 / R.b[i].width, 1 / R.b[i].height); draw(P.up, R.b[i - 1]); }
      ren.autoClear = ac; F.tB.value = R.b[0].texture;
    }
    F.tS.value = out; draw(P.final, null);
  };

  // Step the quality down when frames stay slow; never up, so it cannot flicker between levels.
  let ema = 16, slow = 0, warm = 0;
  GX.auto = true;
  GX.watch = (ms) => {
    if (!GX.auto || document.hidden || ms > 400) { slow = 0; return; }
    if ((warm += ms) < 2500) return;
    ema += (ms - ema) * 0.06; slow = ema > 34 ? slow + ms : 0;
    if (slow > 1500 && GX.Q > 0) { GX.setQuality(GX.Q - 1); slow = 0; warm = 0; ema = 16; }
  };
})();
