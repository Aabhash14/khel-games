// Bus Yatra graphics: PBR texture sets drawn on the GPU, image-based light from the sky, sun shadows,
// planar mirrors (wet road and river), volumetric fog with sun shafts, emissive bloom and filmic grading.
(function () {
  const BY = window.BY = window.BY || {};
  const T = THREE;
  T.ColorManagement.legacyMode = false; // hex colours are sRGB and get converted for linear lighting
  const GX = BY.GX = { tex: {}, mat: {}, Q: 2 };
  // Low and Medium use the PCF shadow type; swap its 17 taps for one smooth 4-tap comparison
  { const k = 'shadowmap_pars_fragment', s = T.ShaderChunk[k], a = s.indexOf('#if defined( SHADOWMAP_TYPE_PCF )'), b = s.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )');
    if (a > 0 && b > a) T.ShaderChunk[k] = s.slice(0, a) + `#if defined( SHADOWMAP_TYPE_PCF )
      vec2 st = shadowCoord.xy * shadowMapSize + .5, sf = fract(st), sb = (floor(st) - .5) / shadowMapSize, sx = 1. / shadowMapSize; float sz = shadowCoord.z; sf = sf * sf * (3. - 2. * sf);
      shadow = mix(mix(texture2DCompare(shadowMap, sb, sz), texture2DCompare(shadowMap, sb + vec2(sx.x, 0.), sz), sf.x), mix(texture2DCompare(shadowMap, sb + vec2(0., sx.y), sz), texture2DCompare(shadowMap, sb + sx, sz), sf.x), sf.y);
      ` + s.slice(b); }

  // Quality levels: pixel ratio cap, MSAA, fog buffer divisor and steps, mirror scale, bloom mips, shadow map size;
  // alt = refresh shadows and the road mirror on alternate frames
  const LEVELS = [
    { dpr: 0.85, msaa: 0, fog: 0, steps: 0, mirror: 0, bloom: 0, shadow: 1024 },
    { dpr: 1, msaa: 0, fog: 4, steps: 14, mirror: 0.25, bloom: 4, shadow: 1024, alt: true },
    { dpr: 1.25, msaa: 2, fog: 3, steps: 20, mirror: 0.36, bloom: 5, shadow: 2048 },
    { dpr: 1.6, msaa: 4, fog: 2, steps: 32, mirror: 0.5, bloom: 6, shadow: 2048 }
  ];

  const U = GX.U = {
    uTime: { value: 0 }, tNoise: { value: null },
    uTop: { value: new T.Color() }, uHor: { value: new T.Color() }, uGlow: { value: new T.Color() }, uGround: { value: new T.Color() },
    uSun: { value: new T.Vector3(0, 1, 0) }, uSunC: { value: new T.Color() }, uCloud: { value: 0.5 },
    uWet: { value: 0.5 },
    tMirR: { value: null }, uMirRM: { value: new T.Matrix4() }, uMirRP: { value: new T.Vector4(0, 1, 0, 0) }, uMirROn: { value: 0 },
    tMirW: { value: null }, uMirWM: { value: new T.Matrix4() }, uMirWOn: { value: 0 }
  };
  let ren, scene, camera, sun, hemi, spot, L = LEVELS[2];

  // ---------- procedural PBR sets ----------
  const NOISE = `precision highp float; varying vec2 vUv;
    float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float vn(vec2 u, float p, float s){ u *= p; vec2 i = floor(u), f = fract(u); f = f*f*f*(f*(f*6.-15.)+10.); vec2 o = vec2(s * 17.3, s * 9.1);
      #define HH(a) h1(mod(i + a, p) + o)
      return mix(mix(HH(vec2(0,0)), HH(vec2(1,0)), f.x), mix(HH(vec2(0,1)), HH(vec2(1,1)), f.x), f.y); }
    float fb(vec2 u, float p, float s){ float a = .5, r = 0.; for (int i = 0; i < 5; i++) { r += a * vn(u, p, s + float(i)); p *= 2.; a *= .5; } return r / .97; }
    float rg(vec2 u, float p, float s){ float a = .5, r = 0.; for (int i = 0; i < 5; i++) { r += a * (1. - abs(vn(u, p, s + float(i)) * 2. - 1.)); p *= 2.; a *= .5; } return r / .97; }
    vec3 wo(vec2 u, float p, float s){ u *= p; vec2 i = floor(u), f = fract(u); float a = 9., b = 9., id = 0.;
      for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(float(x), float(y)), c = mod(i + g, p) + s * 13.7; vec2 r = g + vec2(h1(c), h1(c + 71.3)) * .9 - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = h1(c + 7.7); } else if (d < b) b = d; }
      return vec3(sqrt(a), sqrt(b), id); }
    float ss(float a, float b, float x){ return smoothstep(a, b, x); }`;
  // surf(uv, colour, height, roughness, metal). "Modulator" sets average about 0.5 and multiply a vertex tint by 2.
  const SETS = {
    asphalt: [512, 1.6, `vec3 w = wo(u, 78., 1.); vec3 w2 = wo(u, 40., 2.); float n = fb(u, 5., 3.); vec2 q = u + (vec2(fb(u, 7., 5.), fb(u, 7., 6.)) - .5) * .16;
      vec3 k = wo(q, 4., 8.); float crack = (1. - ss(.004, .03, k.y - k.x)) * ss(.5, .62, fb(u, 3., 9.));
      h = (1. - w.x) * .5 + (1. - w2.x) * .3 - crack * 1.3; float st = w.z; c = mix(vec3(.052, .052, .056), vec3(.135, .13, .125), st * st) * (.72 + n * .6); c = mix(c, vec3(.016), crack * .85); r = .93 - st * .12 + crack * .05;`],
    grass: [512, 1.5, `float a = fb(vec2(u.x, u.y), 9., 1.), b = fb(u, 34., 2.); vec3 w = wo(u, 46., 3.); float f = vn(vec2(u.x, u.y), 120., 4.);
      h = b * .7 + (1. - w.x) * .5 + f * .15; float s = ss(.25, .8, h); c = mix(vec3(.26, .27, .2), vec3(.72, .74, .5), s) * (.65 + a * .7); c = mix(c, vec3(.75, .62, .38), ss(.62, .8, a) * .45); r = .95 - s * .12;`],
    dirt: [512, 1.6, `float a = fb(u, 6., 1.); vec3 w = wo(u, 26., 2.), w2 = wo(u, 60., 5.); float p = ss(.45, .1, w.x) * step(.55, w.z), p2 = ss(.45, .15, w2.x) * step(.4, w2.z);
      h = a * .7 + p * .8 + p2 * .35; c = vec3(.5, .47, .43) * (.55 + a * .85); c = mix(c, vec3(.62, .6, .57) * (.7 + w.z * .5), p * .8); c = mix(c, vec3(.5) * (.6 + w2.z * .6), p2 * .5); r = .96 - p * .15;`],
    rock: [512, 2.6, `vec2 q = u + (vec2(fb(u, 4., 11.), fb(u, 4., 12.)) - .5) * .18; float a = rg(q, 5., 1.), b = fb(q, 18., 2.); vec3 w = wo(q, 6., 4.); float cr = (1. - ss(.0, .05, w.y - w.x)) * ss(.45, .62, fb(u, 4., 31.)); float str = vn(vec2(q.y * 1., q.x * .0), 22., 7.);
      h = a * 1.1 + b * .35 + w.z * .3 + str * .16 - cr * .35; c = mix(vec3(.36, .34, .31), vec3(.66, .63, .58), ss(.4, 1.5, h)) * (.75 + b * .5); c = mix(c, vec3(.55, .42, .28), ss(.55, .8, fb(u, 3., 20.)) * .4); c *= 1. - cr * .4; r = .9 - b * .12;`],
    masonry: [512, 2.4, `vec2 q = u + (vec2(fb(u, 8., 11.), fb(u, 8., 12.)) - .5) * .04; vec3 w = wo(q, 9., 4.); float j = ss(.03, .2, w.y - w.x), b = fb(u, 22., 2.); h = j * (.9 + w.z * .4) + b * .3; 
      c = mix(vec3(.50, .48, .44), mix(vec3(.52, .49, .46), vec3(.86, .80, .72), w.z) * (.7 + b * .6), j); r = .95 - j * .1;`],
    plaster: [512, .7, `float a = fb(u, 4., 1.), b = fb(u, 40., 2.), d = vn(u, 160., 3.); vec2 q = u + (vec2(fb(u, 6., 5.), fb(u, 6., 6.)) - .5) * .25; vec3 k = wo(q, 3., 8.); float cr = (1. - ss(.002, .014, k.y - k.x)) * ss(.5, .6, fb(u, 3., 9.));
      float dr = ss(.55, .85, fb(vec2(u.x, u.y * .0) + vec2(0., .3), 24., 13.)) * ss(.35, .7, a); h = b * .5 + d * .25 - cr; c = vec3(.93, .92, .9) * (.8 + a * .28) * (.94 + b * .1); c *= 1. - dr * .28; c = mix(c, vec3(.35, .32, .3), cr * .6); r = .93;`],
    wood: [256, 1.2, `float g = fb(vec2(u.x * 1., u.y), 4., 1.); float l = vn(vec2(u.y + g * .05, .2), 48., 2.) * .6 + vn(vec2(u.y + g * .03, .6), 110., 3.) * .4; float pl = fract(u.y * 5.), j = ss(0., .05, pl) * ss(1., .95, pl); h = l * .6 + j * .8; c = vec3(.95, .9, .84) * (.5 + l * .55) * (.85 + h1(vec2(floor(u.y * 5.), 3.)) * .25) * (.4 + .6 * j); r = .82 - l * .15;`],
    bark: [256, 2.6, `float a = rg(vec2(u.x, u.y), 5., 1.); float v = 1. - abs(vn(vec2(u.x + a * .08, u.y * .0 + .4), 16., 2.) * 2. - 1.); vec3 w = wo(vec2(u.x, u.y), 9., 4.); h = v * .8 + a * .5 - (1. - ss(0., .14, w.y - w.x)) * .5; c = vec3(.95, .85, .75) * (.35 + .6 * ss(.2, 1.3, h)); r = .95;`],
    tin: [256, 2.2, `float s = sin(u.x * 6.2832 * 8.) * .5 + .5; float a = fb(u, 5., 1.), b = fb(u, 26., 2.); float ru = ss(.52, .72, a + b * .2 - .06); h = s * 1.6 + ru * b * .4; c = mix(vec3(.9), vec3(.42, .2, .1) * (.6 + b), ru * .75) * (.8 + s * .2); r = mix(.42, .95, ru); m = mix(.55, 0., ru);`],
    paint: [256, .22, `float a = fb(u, 4., 1.), b = fb(u, 30., 2.), sc = ss(.93, .97, vn(vec2(u.x + a * .1, u.y * .0 + .5), 90., 3.)) * ss(.5, .7, a); h = b * .4 - sc * .5; c = vec3(1.) * (.9 + a * .1); c = mix(c, vec3(.62, .56, .48), ss(.55, .85, a) * .28); r = .3 + ss(.45, .85, a) * .28 + sc * .3;`],
    metal: [256, .4, `float a = fb(u, 5., 1.), b = vn(vec2(u.x, u.y * .1), 120., 2.), ru = ss(.62, .78, a); h = b * .2 + a * .2; c = mix(vec3(.95), vec3(.42, .24, .14), ru * .7) * (.8 + a * .25); r = .3 + b * .12 + ru * .5; m = 1. - ru * .8;`],
    fabric: [256, 1.1, `float x = sin(u.x * 6.2832 * 48.), y = sin(u.y * 6.2832 * 48.); float a = fb(u, 5., 1.); h = max(x, y) * .3 + a * .8; c = vec3(.96) * (.72 + a * .3 + max(x, y) * .06); r = .96;`],
    rubber: [256, 1., `float a = fb(u, 14., 1.), t = abs(fract(u.x * 10. + abs(fract(u.y * 4.) - .5)) - .5); h = a * .3 + ss(.08, .16, t) * .5; c = vec3(1.) * (.75 + a * .5); r = .92 - a * .1;`],
    water: [256, 1.5, `h = rg(u + (vn(u, 4., 9.) - .5) * .1, 5., 1.) * .6 + fb(u, 9., 4.) * .7; c = vec3(1.); r = .06;`]
  };
  const qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), qg = new T.BufferGeometry();
  qg.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const qm = new T.Mesh(qg); qm.frustumCulled = false; qs.add(qm);
  const FV = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
  const pass = (frag, uniforms, extra) => new T.ShaderMaterial(Object.assign({ uniforms, vertexShader: FV, fragmentShader: frag, depthTest: false, depthWrite: false }, extra));
  function draw(mat, target) { qm.material = mat; ren.setRenderTarget(target); ren.render(qs, qc); }
  const tileRT = (s, srgb) => new T.WebGLRenderTarget(s, s, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping,
    depthBuffer: false, encoding: srgb ? T.sRGBEncoding : T.LinearEncoding, anisotropy: Math.min(8, ren.capabilities.getMaxAnisotropy()) });

  let tiles = null, vol3;
  const TM = {}; let bumpM, noiM;
  function tileMats() {
    for (const k in SETS) { const u = { uMode: { value: 0 } }; TM[k] = pass(NOISE + `uniform int uMode; void main(){ vec2 u = vUv; vec3 c; float h, r, m = 0.; ${SETS[k][2]} gl_FragColor = uMode == 0 ? vec4(c, 1.) : uMode == 1 ? vec4(h, 0., 0., 1.) : vec4(1., clamp(r, .04, 1.), m, 1.); }`, u); }
    bumpM = pass('varying vec2 vUv; uniform sampler2D tS; uniform float uK; void main(){ ivec2 z = textureSize(tS, 0), i = ivec2(gl_FragCoord.xy); float h = texelFetch(tS, i, 0).r, a = texelFetch(tS, ivec2((i.x + 1) % z.x, i.y), 0).r, b = texelFetch(tS, ivec2(i.x, (i.y + 1) % z.y), 0).r; gl_FragColor = vec4(normalize(vec3(vec2(h - a, h - b) * uK, 1.)) * .5 + .5, 1.); }', { tS: { value: null }, uK: { value: 1 } });
    noiM = pass(NOISE + 'void main(){ gl_FragColor = vec4(fb(vUv, 4., 1.), fb(vUv, 9., 21.), 1. - wo(vUv, 8., 3.).x, vn(vUv, 64., 5.)); }', {});
    const s = new T.Scene(); [...Object.values(TM), bumpM, noiM].forEach((m) => s.add(new T.Mesh(qg, m))); return s;
  }
  function drawTiles() { // also re-run after a lost WebGL context
    const first = !tiles; tiles = tiles || {};
    // each set is one shader run three times (colour, height, roughness and metal); a shared pass turns height into normals
    const hrt = {}, nu = bumpM.uniforms;
    for (const k in SETS) {
      const [size, str] = SETS[k], mat = TM[k], mode = mat.uniforms.uMode;
      const t = tiles[k] = tiles[k] || [tileRT(size, true), tileRT(size), tileRT(size)], ht = hrt[size] = hrt[size] || new T.WebGLRenderTarget(size, size, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
      mode.value = 0; draw(mat, t[0]); mode.value = 1; draw(mat, ht); mode.value = 2; draw(mat, t[2]);
      nu.tS.value = ht.texture; nu.uK.value = str * size / 100; draw(bumpM, t[1]);
      if (first) GX.tex[k] = { map: t[0].texture, normal: t[1].texture, orm: t[2].texture };
    }
    for (const k in hrt) hrt[k].dispose();
    tiles._n = tiles._n || tileRT(256); draw(noiM, tiles._n); U.tNoise.value = tiles._n.texture;
    ren.setRenderTarget(null);
  }
  // Compile many shaders at once. three.js waits on each program as it creates it; here every program is started first,
  // the driver builds them in parallel while the page stays responsive, and only then are their uniforms read.
  async function warm(sc) {
    const gl = ren.getContext(), ext = gl.getExtension('KHR_parallel_shader_compile'); if (!ext) return;
    const had = Object.prototype.hasOwnProperty.call(gl, 'getProgramParameter'), get = gl.getProgramParameter, chk = ren.debug.checkShaderErrors, before = new Set(ren.info.programs);
    try { ren.debug.checkShaderErrors = false; gl.getProgramParameter = (p, n) => (n === gl.ACTIVE_UNIFORMS ? 0 : get.call(gl, p, n)); ren.compile(sc, camera); } finally { if (had) gl.getProgramParameter = get; else delete gl.getProgramParameter; ren.debug.checkShaderErrors = chk; }
    const made = ren.info.programs.filter((p) => !before.has(p)), t0 = performance.now();
    while (performance.now() - t0 < 20000 && made.some((p) => !gl.getProgramParameter(p.program, ext.COMPLETION_STATUS_KHR))) await new Promise((r) => setTimeout(r, 15));
    for (const p of made) { const u = p.getUniforms(), n = new u.constructor(gl, p.program); u.seq = n.seq; u.map = n.map; p.usedTimes++; } // hold the program while its materials re-link to it
    sc.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => m.dispose()); });
  }
  GX.warm = async function () { // called once the first route is built, before the first frame
    await warm(scene); const s = new T.Scene(); Object.values(P).forEach((m) => s.add(new T.Mesh(qg, m))); await warm(s);
  };
  function makeVol() { // tiling 3D value noise for the drifting mist
    const S = 32, d = new Uint8Array(S * S * S), h = (x, y, z, p, s) => { let n = Math.imul((x % p) + 57 * (y % p) + 113 * (z % p) + s * 7919, 374761393); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
    const f = (x, y, z, p, s) => {
      x = x / S * p; y = y / S * p; z = z / S * p; const i = x | 0, j = y | 0, k = z | 0; let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
      let r = 0; for (let a = 0; a < 8; a++) r += h(i + (a & 1), j + (a >> 1 & 1), k + (a >> 2), p, s) * (a & 1 ? u : 1 - u) * (a & 2 ? v : 1 - v) * (a & 4 ? w : 1 - w); return r;
    };
    let o = 0; for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) d[o++] = 255 * (f(x, y, z, 4, 1) * 0.55 + f(x, y, z, 8, 2) * 0.3 + f(x, y, z, 16, 3) * 0.15);
    vol3 = new T.Data3DTexture(d, S, S, S); vol3.format = T.RedFormat; vol3.type = T.UnsignedByteType; vol3.minFilter = vol3.magFilter = T.LinearFilter;
    vol3.wrapS = vol3.wrapT = vol3.wrapR = T.RepeatWrapping; vol3.unpackAlignment = 1; vol3.needsUpdate = true;
  }

  // ---------- materials ----------
  // Every geometry built by models.js carries vertex colours and metre-scale UVs, so one material serves many parts.
  const pbr = (set, o) => { const t = GX.tex[set]; return new T.MeshStandardMaterial(Object.assign({ map: t.map, normalMap: t.normal, roughnessMap: t.orm, metalnessMap: t.orm, roughness: 1, metalness: 1, vertexColors: true }, o)); };
  function patch(m, key, fn) { m.onBeforeCompile = fn; m.customProgramCacheKey = () => key; return m; }
  const WPOS = (s) => { // world position varying (instancing aware)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 w = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nw = instanceMatrix * w;\n#endif\nvWP = (modelMatrix * w).xyz; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;');
  };
  const sway = (key, amt) => (s) => {
    s.uniforms.uTime = U.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec3 o = vec3(0.);\n#ifdef USE_INSTANCING\no = instanceMatrix[3].xyz;\n#endif\nfloat k = ${amt}; float ph = uTime * 1.7 + o.x * .21 + o.z * .17 + position.x * .9 + position.y * .6; transformed.x += sin(ph) * k; transformed.z += cos(ph * .83) * k * .7; }`);
  };
  function makeMaterials() {
    const M = GX.mat, X = GX.tex;
    M.paint = pbr('paint'); M.metal = pbr('metal'); M.plaster = pbr('plaster'); M.wood = pbr('wood'); M.bark = pbr('bark'); M.tin = pbr('tin', { side: T.DoubleSide });
    M.fabric = pbr('fabric', { side: T.DoubleSide }); M.rubber = pbr('rubber'); M.masonry = pbr('masonry'); M.rock = pbr('rock', { color: 0xffffff });
    M.chrome = new T.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.12, metalness: 1, vertexColors: true });
    M.glass = new T.MeshStandardMaterial({ color: 0x0b1216, roughness: 0.05, metalness: 0.35 });
    M.busGlass = new T.MeshStandardMaterial({ color: 0x16242a, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.42, depthWrite: false });
    M.winLit = new T.MeshStandardMaterial({ color: 0x1a1712, roughness: 0.15, emissive: 0xffa548, emissiveIntensity: 0 });
    M.carPaint = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08, roughnessMap: X.paint.orm });
    M.skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 });
    // emissive parts output values far above 1 so the bloom pass picks them up
    M.lamp = new T.MeshBasicMaterial({ fog: false }); M.tail = new T.MeshBasicMaterial({ fog: false }); M.amber = new T.MeshBasicMaterial({ fog: false }); M.street = new T.MeshBasicMaterial({ fog: false });
    M.flag = patch(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.9, map: X.fabric.map }), 'flag', (s) => {
      s.uniforms.uTime = U.uTime;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fk = 1. - uv.y; transformed.z += sin(uTime * 5. + position.x * 2.3) * .22 * fk; transformed.x += sin(uTime * 3.1 + position.x * 1.7) * .06 * fk;');
    });
    const cut = (map, test, amt, key, o) => patch(new T.MeshStandardMaterial(Object.assign({ map, alphaTest: test, side: T.DoubleSide, roughness: 0.82, vertexColors: true }, o)), key, (s) => {
      sway(key, amt)(s); // leaves let some sun through: keep the normal facing the same way on both sides
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); geometryNormal = normal;');
    });
    GX.cut = cut;
    // terrain: grass, soil and rock blended by slope and tint, mapped in world space
    M.terrain = patch(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 1 }), 'terrain', (s) => {
      Object.assign(s.uniforms, { tGa: { value: X.grass.map }, tGn: { value: X.grass.normal }, tDa: { value: X.dirt.map }, tDn: { value: X.dirt.normal }, tRa: { value: X.rock.map }, tRn: { value: X.rock.normal }, tNoise: U.tNoise });
      WPOS(s);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tGa, tGn, tDa, tDn, tRa, tRn, tNoise;')
        .replace('#include <normal_fragment_maps>', `{
          vec3 wn = inverseTransformDirection(normal, viewMatrix); if (wn.y < 0.) wn = -wn; vec3 vc = diffuseColor.rgb; vec2 p = vWP.xz; float dist = length(vViewPosition);
          vec4 nz = texture2D(tNoise, p / 190.); vec4 nf = texture2D(tNoise, p / 23.);
          float green = smoothstep(1.05, 1.5, vc.g / max(vc.r, .01)); vc = mix(vc, vec3(dot(vc, vec3(.33, .5, .17))) * vec3(.98, 1.02, .56), green * .42) * mix(1., .74, green);
          float wood = smoothstep(.17, .10, vc.g) * green, rk = smoothstep(mix(.80, .50, wood), mix(.62, .30, wood), wn.y + (nf.r - .5) * .22);
          float gr = clamp(green + (nf.g - .5) * .9, 0., 1.) * (1. - rk); gr = smoothstep(.3, .7, gr);
          vec2 ug = p / 3.1, uf = p.yx / 13.7; float far = smoothstep(18., 90., dist) * .65;
          vec3 ga = mix(texture2D(tGa, ug).rgb, texture2D(tGa, uf).rgb, far), da = mix(texture2D(tDa, p / 3.7).rgb, texture2D(tDa, uf).rgb, far);
          vec3 b = pow(abs(wn), vec3(5.)); b /= b.x + b.y + b.z; vec3 q = vWP / 5.3;
          vec3 qx = dFdx(q), qy = dFdy(q), ra = vec3(.5), rn = vec3(0.);
          if (rk > .004) { // explicit gradients keep the branch cheap and the mips right
            ra = textureGrad(tRa, q.zy, qx.zy, qy.zy).rgb * b.x + textureGrad(tRa, q.xz, qx.xz, qy.xz).rgb * b.y + textureGrad(tRa, q.xy, qx.xy, qy.xy).rgb * b.z;
            bool sx = b.x > b.z; vec2 fq = (sx ? q.zy : q.xy) * .113; ra = mix(ra, textureGrad(tRa, fq, (sx ? qx.zy : qx.xy) * .113, (sx ? qy.zy : qy.xy) * .113).rgb, smoothstep(40., 260., dist) * .75);
            vec2 rx = textureGrad(tRn, q.zy, qx.zy, qy.zy).xy * 2. - 1., ry = textureGrad(tRn, q.xz, qx.xz, qy.xz).xy * 2. - 1., rz = textureGrad(tRn, q.xy, qx.xy, qy.xy).xy * 2. - 1.;
            rn = vec3(0., rx.y, rx.x) * b.x + vec3(ry.x, 0., ry.y) * b.y + vec3(rz.x, rz.y, 0.) * b.z; }
          vec3 rt = mix(vc, vec3(.36, .32, .27), .75);
          diffuseColor.rgb = mix(mix(mix(vc, vec3(.30, .235, .16), green * .8) * da * 2., vc * ga * 2.1, gr), rt * ra * 1.7, rk) * (.72 + nz.r * .56);
          roughnessFactor = mix(.97, .88, rk);
          float nk = 1. - smoothstep(60., 220., dist);
          vec2 tn = vec2(0.), px = dFdx(p), py = dFdy(p); if (nk > .0 && rk < .996) tn = (mix(textureGrad(tDn, p / 3.7, px / 3.7, py / 3.7).xy, textureGrad(tGn, ug, px / 3.1, py / 3.1).xy, gr) * 2. - 1.) * nk;
          wn = normalize(wn + mix(vec3(tn.x, 0., tn.y) * .8, rn * 1.1 * (nk * .8 + .2), rk));
          normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`);
    });
    // road: asphalt with worn paint, wheel tracks, damp patches and puddles that mirror the scene
    M.road = patch(new T.MeshStandardMaterial({ side: T.DoubleSide, map: X.asphalt.map, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }), 'road', (s) => {
      Object.assign(s.uniforms, { tAn: { value: X.asphalt.normal }, tNoise: U.tNoise, tMirR: U.tMirR, uMirRM: U.uMirRM, uMirRP: U.uMirRP, uMirROn: U.uMirROn, uWet: U.uWet, uTime: U.uTime });
      WPOS(s);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tAn, tNoise, tMirR; uniform mat4 uMirRM; uniform vec4 uMirRP; uniform float uMirROn, uWet, uTime; float wetF, pudF;')
        .replace('#include <map_fragment>', 'vec2 rp = vWP.xz; diffuseColor.rgb = texture2D(map, rp / 2.9).rgb;')
        .replace('#include <normal_fragment_maps>', `{
          vec3 wn = inverseTransformDirection(normal, viewMatrix); if (wn.y < 0.) wn = -wn; float dist = length(vViewPosition);
          vec4 n1 = texture2D(tNoise, rp / 46.), n2 = texture2D(tNoise, rp / 9.); float x = vUv.x, ax = abs(x), y = vUv.y; // x = metres from the centre line
          float track = exp(-pow((abs(ax - 2.1) - .95) / .34, 2.));
          float patchM = smoothstep(.60, .63, texture2D(tNoise, rp.yx / 71.).b) * .5; diffuseColor.rgb *= mix(1., .62, patchM) * (.82 + n1.g * .4) * mix(1., .8, track);
          float edge = smoothstep(3.75, 4.2, ax + (n2.r - .5) * .5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.23, .185, .13) * (.6 + n2.g * .7), edge * .85);
          float aa = fwidth(ax) + .004, worn = smoothstep(.20, .46, n2.g * .55 + n2.a * .3 + (1. - track) * .12);
          float line = 1. - smoothstep(.06, .06 + aa, abs(ax - 3.72));
          float dash = (1. - smoothstep(.065, .065 + aa, ax)) * step(fract(y / 12.), .5);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .70, .64), line * worn * .9); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .50, .05), dash * worn * .92);
          float w = n1.r * .62 + n2.r * .2 + track * .11 + smoothstep(2.9, 3.9, ax) * .10;
          float lvl = 1. - uWet * .56; pudF = smoothstep(lvl - .02, lvl + .05, w + .14) * (1. - edge * .6); wetF = clamp(smoothstep(lvl - .30, lvl, w + .14) * min(1., uWet * 1.7), 0., 1.);
          diffuseColor.rgb *= mix(1., .48, wetF); roughnessFactor = mix(mix(.92, .50, wetF), .06, pudF * pudF);
          vec2 tn = (texture2D(tAn, rp / 2.9).xy * 2. - 1.) * (1. - smoothstep(25., 90., dist)) * mix(.9, .02, pudF) * (1. - wetF * .78);
          tn += (texture2D(tNoise, rp / 1.9 + uTime * .015).ra - .5) * .018 * pudF;
          wn = normalize(wn + vec3(tn.x, 0., tn.y)); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
          if (uMirROn > .5) { vec3 wn = inverseTransformDirection(normal, viewMatrix); if (wn.y < 0.) wn = -wn; float off = abs(dot(vWP, uMirRP.xyz) - uMirRP.w); vec4 q = uMirRM * vec4(vWP, 1.);
            vec2 uv = q.xy / q.w + (wn.xz - uMirRP.xz) * vec2(.10, .22); float k = wetF * (1. - smoothstep(.35, 1.6, off)) * step(0., q.w); vec2 e = smoothstep(vec2(0.), vec2(.04), uv) * smoothstep(vec2(1.), vec2(.96), uv); k *= e.x * e.y;
            if (k > .003) { vec3 mc = textureLod(tMirR, uv, roughnessFactor * 7.).rgb; float f = .025 + .975 * pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 5.); f *= mix(.34, 1., pudF);
              reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, mc * f, k); } }`);
      s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', 'vUv = uv;');
    });
    // river: two drifting wave layers, shallow edges, foam and the mirrored valley
    M.water = patch(new T.MeshStandardMaterial({ side: T.DoubleSide, color: 0x2f6a62, roughness: 0.09, normalMap: X.water.normal, map: X.water.map }), 'water', (s) => {
      Object.assign(s.uniforms, { tNoise: U.tNoise, tMirW: U.tMirW, uMirWM: U.uMirWM, uMirWOn: U.uMirWOn, uTime: U.uTime });
      WPOS(s);
      s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', 'vUv = uv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tNoise, tMirW; uniform mat4 uMirWM; uniform float uMirWOn, uTime; vec2 rip;')
        .replace('#include <map_fragment>', '').replace('#include <normal_fragment_maps>', `{
          vec2 u = vec2(vUv.x, vUv.y); float fl = uTime * 2.4; vec3 wn = inverseTransformDirection(normal, viewMatrix); if (wn.y < 0.) wn = -wn;
          vec2 a = texture2D(normalMap, vec2(u.x / 7., (u.y - fl) / 13.)).xy * 2. - 1., b = texture2D(normalMap, vec2(u.x / 2.7 + .3, (u.y - fl * 1.5) / 5.1)).xy * 2. - 1.; rip = a * .55 + b * .45;
          float e = abs(u.x) / 10.; float fo = texture2D(tNoise, vec2(u.x / 17., (u.y - fl) / 74.)).r * .6 + texture2D(tNoise, vec2(u.x / 5.5, (u.y - fl * 1.2) / 23.)).g * .4 + rip.x * .10;
          float foam = smoothstep(.60, .78, fo + smoothstep(.72, 1., e) * .12);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30, .34, .24), smoothstep(.6, 1., e) * .7); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82, .87, .86), foam * .85);
          roughnessFactor = mix(.07, .7, foam); wn = normalize(wn + vec3(rip.x, 0., rip.y) * .28); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
          if (uMirWOn > .5) { vec4 q = uMirWM * vec4(vWP, 1.); vec2 uv = q.xy / q.w + rip * vec2(.03, .055); vec2 e = smoothstep(vec2(-.02), vec2(.03), uv) * smoothstep(vec2(1.02), vec2(.97), uv);
            float f = .03 + .97 * pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 5.); reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, textureLod(tMirW, clamp(uv, 0., 1.), 1.2).rgb * f, e.x * e.y * step(0., q.w) * (1. - roughnessFactor)); }`);
    });
  }

  // ---------- sky ----------
  const SKY = `uniform vec3 uTop, uHor, uGlow, uSun, uSunC;
    vec3 skyC(vec3 d){ float y = max(d.y, 0.), m = max(dot(d, uSun), 0.); return mix(uHor, uTop, 1. - exp(-y * 3.4)) + uGlow * (pow(m, 5.) * .30 * (.35 + exp(-y * 6.)) + pow(m, 60.) * .55); }`;
  const skyUni = (disc) => ({ uTop: U.uTop, uHor: U.uHor, uGlow: U.uGlow, uSun: U.uSun, uSunC: U.uSunC, uGround: U.uGround, tNoise: U.tNoise, uTime: U.uTime, uCloud: U.uCloud, uDisc: { value: disc } });
  const skyMat = (disc) => new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: skyUni(disc),
    vertexShader: 'varying vec3 vp; void main(){ vp = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: SKY + `uniform vec3 uGround; uniform sampler2D tNoise; uniform float uTime, uCloud, uDisc; varying vec3 vp;
      void main(){ vec3 d = normalize(vp), c = skyC(d); float m = max(dot(d, uSun), 0.);
        c += uSunC * smoothstep(.99965, .99985, m) * 9. * uDisc;
        if (d.y > .01) { vec2 p = d.xz / (d.y + .16); vec2 w = p * .16 + uTime * .0012; float n = texture2D(tNoise, w).r * .6 + texture2D(tNoise, w * 2.7 + .3).g * .28 + texture2D(tNoise, w * 7.1).r * .12;
          float a = smoothstep(.60 - uCloud * .22, .86 - uCloud * .18, n) * smoothstep(.01, .16, d.y); float n2 = texture2D(tNoise, w + uSun.xz * .035).r; vec3 cc = mix(uHor * .8, uHor * .55 + uSunC * .30, clamp(.55 + (n - n2) * 2.2, 0., 1.)) + uGlow * pow(m, 8.) * .5; c = mix(c, cc, a * .82); }
        c = mix(c, uGround, smoothstep(.0, -.12, d.y) * (1. - uDisc)); gl_FragColor = vec4(c, 1.); }` });
  let sky, envScene, pmrem, envRT;
  function bakeEnv() {
    pmrem = pmrem || new T.PMREMGenerator(ren);
    if (!envScene) { envScene = new T.Scene(); envScene.add(new T.Mesh(new T.SphereGeometry(10, 32, 16), skyMat(0))); }
    const old = envRT; envRT = pmrem.fromScene(envScene, 0, 0.1, 50); scene.environment = envRT.texture; if (old) old.dispose();
  }

  // ---------- planar mirrors ----------
  const mirrors = {};
  const v = new T.Vector3(), w = new T.Vector3(), cp = new T.Vector3(), look = new T.Vector3(), rotM = new T.Matrix4(), plane = new T.Plane(), cq = new T.Vector4(), bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  function mirror(m, pt, n, texM) {
    cp.setFromMatrixPosition(camera.matrixWorld);
    if (v.copy(pt).sub(cp).dot(n) > -0.05) return false; // camera under the surface
    const c = m.cam; rotM.extractRotation(camera.matrixWorld);
    v.reflect(n).negate().add(pt); look.set(0, 0, -1).applyMatrix4(rotM).add(cp); w.copy(pt).sub(look).reflect(n).negate().add(pt);
    c.position.copy(v); c.up.set(0, 1, 0).applyMatrix4(rotM).reflect(n); c.lookAt(w); c.near = camera.near; c.far = camera.far;
    c.updateMatrixWorld(); c.projectionMatrix.copy(camera.projectionMatrix);
    texM.copy(bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // clip everything below the surface with an oblique near plane
    plane.setFromNormalAndCoplanarPoint(n, pt).applyMatrix4(c.matrixWorldInverse); cq.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = c.projectionMatrix.elements, qx = (Math.sign(cq.x) + e[8]) / e[0], qy = (Math.sign(cq.y) + e[9]) / e[5], qw = (1 + e[10]) / e[14];
    cq.multiplyScalar(2 / (cq.x * qx + cq.y * qy - cq.z + cq.w * qw)); e[2] = cq.x; e[6] = cq.y; e[10] = cq.z + 1 - 0.002; e[14] = cq.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    ren.setRenderTarget(m.rt); ren.render(scene, c); return true;
  }

  // ---------- post passes ----------
  let R = null, P = {}, W = 0, H = 0;
  const F = { tS: { value: null }, tD: { value: null }, tF: { value: null }, tB: { value: null }, tSh: { value: null }, t3: { value: null }, uIVP: { value: new T.Matrix4() }, uShM: { value: new T.Matrix4() }, uCam: { value: new T.Vector3() },
    uFog: { value: new T.Vector4(0.0008, 0.002, 0, 14) }, uFogC: { value: new T.Color() }, uShaft: { value: 1 }, uLP: { value: new T.Vector3() }, uLD: { value: new T.Vector3(0, 0, 1) }, uLC: { value: new T.Color(0, 0, 0) },
    uPx: { value: new T.Vector2() }, uFPx: { value: new T.Vector2() }, uTh: { value: 0 }, uExp: { value: 1 }, uBloom: { value: 1 }, uSat: { value: 1.06 }, uNF: { value: new T.Vector2(0.2, 14000) }, uTint: { value: new T.Color(1, 1, 1) } };
  GX.F = F;
  const rt = (a, b, o) => new T.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), Object.assign({ type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }, o));
  function makePasses() {
    Object.values(P).forEach((m) => m.dispose()); P = {};
    if (L.fog) P.fog = pass(SKY + `
      #include <packing>
      precision highp sampler3D; varying vec2 vUv; uniform highp sampler2D tD; uniform sampler2D tSh; uniform sampler3D t3; uniform mat4 uIVP, uShM; uniform vec3 uCam, uFogC, uLP, uLD, uLC; uniform vec4 uFog; uniform float uTime, uShaft;
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      float hg(float c, float g){ float k = 1. + g*g - 2.*g*c; return (1. - g*g) / (k * sqrt(k)); }
      float mist(vec3 p){ float h = max(p.y - uFog.z, -24.); vec3 q = p / vec3(46., 20., 46.) + vec3(uTime * .012, 0., uTime * .007); float n = textureLod(t3, q, 0.).r * .65 + textureLod(t3, q * 3.1 + .4, 0.).r * .35; return uFog.y * exp(-h / uFog.w) * smoothstep(.30, .68, n) * 1.7; }
      float vis(vec3 p){ vec3 q = (uShM * vec4(p, 1.)).xyz; vec2 e = min(q.xy, 1. - q.xy); float k = min(e.x, e.y); if (k < 0. || q.z > 1.) return 1.; return mix(1., step(q.z - .003, unpackRGBAToDepth(textureLod(tSh, q.xy, 0.))), smoothstep(0., .06, k)); }
      void main(){ float z = textureLod(tD, vUv, 0.).r; vec4 e = uIVP * vec4(vec3(vUv, z) * 2. - 1., 1.); vec3 d = e.xyz / e.w; float t = length(d); d /= t; if (z >= 1.) t = 12000.;
        float tm = min(t, 240.), m = dot(d, uSun), j = ign(gl_FragCoord.xy), T = 1., pt = 0.; float ph = mix(hg(m, .72), .55, .45); vec3 S = vec3(0.);
        for (int i = 0; i < ${L.steps}; i++) { float f = (float(i) + 1.) / ${L.steps}.; float nt = tm * f * f, ds = nt - pt, s = pt + ds * j; pt = nt; vec3 p = uCam + d * s;
          float sg = uFog.x + mist(p); vec3 li = uSunC * ph * vis(p) * .085 * uShaft + uFogC * .72;
          if (uLC.r > 0.) { vec3 q = p - uLP; float l = length(q); float c = dot(q / l, uLD); li += uLC * smoothstep(.86, .985, c) / (1. + l * l * .012); }
          float a = exp(-sg * ds); S += T * li * (1. - a); T *= a; }
        float te = mix(t, 1000., smoothstep(3800., 6000., t)); // peaks and sky stand clear of the haze, but dissolve near the horizon
        float up = max(d.y, 0.), od = uFog.x * max(te - tm, 0.) * mix(1., .25 + 2.2 * exp(-up * 9.), smoothstep(3800., 6000., t));
        float y1 = uCam.y + d.y * tm - uFog.z, k = d.y / uFog.w, len = max(min(te, 1600.) - tm, 0.); float hi = abs(k * len) < 1e-3 ? len : (1. - exp(-clamp(k * len, -3., 60.))) / k; od += uFog.y * .5 * min(exp(-max(y1, -24.) / uFog.w), 5.) * max(hi, 0.);
        float a = exp(-od); vec3 fc = mix(uFogC, skyC(normalize(vec3(d.x, .03, d.z))), .7); S += T * fc * (1. - a); T *= a;
        gl_FragColor = vec4(S, T); }`, { tD: F.tD, tSh: F.tSh, t3: F.t3, uIVP: F.uIVP, uShM: F.uShM, uCam: F.uCam, uFog: F.uFog, uFogC: F.uFogC, uShaft: F.uShaft, uLP: F.uLP, uLD: F.uLD, uLC: F.uLC, uTime: U.uTime, uTop: U.uTop, uHor: U.uHor, uGlow: U.uGlow, uSun: U.uSun, uSunC: U.uSunC });
    P.comp = pass(`varying vec2 vUv; uniform sampler2D tS, tF; uniform highp sampler2D tD; uniform vec2 uFPx, uNF;
      float lin(float z){ return uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); }
      void main(){ vec3 c = texture2D(tS, vUv).rgb; ${L.fog ? `float z = lin(texture2D(tD, vUv).r); vec4 s = vec4(0.); float a = 0.;
        for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec2 u = vUv + (vec2(float(x), float(y)) * 1.5 - .75) * uFPx; vec2 g = (floor(u / uFPx) + .5) * uFPx; float dz = abs(lin(textureLod(tD, g, 0.).r) - z) / z; float k = exp(-dz * 14.) + 1e-4; s += textureLod(tF, u, 0.) * k; a += k; }
        s /= a; c = c * s.a + s.rgb;` : ''} gl_FragColor = vec4(min(max(c, 0.), 60.), 1.); }`, { tS: F.tS, tF: F.tF, tD: F.tD, uFPx: F.uFPx, uNF: F.uNF });
    P.down = pass(`varying vec2 vUv; uniform sampler2D tS; uniform vec2 uPx; uniform float uTh; vec3 s(vec2 o){ vec3 c = texture2D(tS, vUv + o * uPx).rgb; if (uTh > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uTh, uTh * 2.2, l); c /= 1. + max(c.r, max(c.g, c.b)) * .03; } return c; }
      void main(){ gl_FragColor = vec4(s(vec2(0.)) * .2 + (s(vec2(1., 1.)) + s(vec2(-1., 1.)) + s(vec2(1., -1.)) + s(vec2(-1.))) * .15 + (s(vec2(2., 0.)) + s(vec2(-2., 0.)) + s(vec2(0., 2.)) + s(vec2(0., -2.))) * .05, 1.); }`, { tS: F.tS, uPx: F.uPx, uTh: F.uTh });
    P.up = pass(`varying vec2 vUv; uniform sampler2D tS; uniform vec2 uPx; vec3 s(float x, float y){ return texture2D(tS, vUv + vec2(x, y) * uPx).rgb; } void main(){ gl_FragColor = vec4((s(0.,0.) * 4. + (s(1.,0.) + s(-1.,0.) + s(0.,1.) + s(0.,-1.)) * 2. + s(1.,1.) + s(-1.,1.) + s(1.,-1.) + s(-1.,-1.)) / 16. * .8, 1.); }`, { tS: F.tS, uPx: F.uPx }, { blending: T.AdditiveBlending, transparent: true });
    P.final = pass(`varying vec2 vUv; uniform sampler2D tS, tB; uniform float uExp, uBloom, uSat; uniform vec3 uTint;
      vec3 aces(vec3 v){ v = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777) * v; vec3 a = v * (v + .0245786) - .000090537, b = v * (.983729 * v + .4329510) + .238081; v = a / b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * v, 0., 1.); }
      void main(){ vec3 c = texture2D(tS, vUv).rgb; ${L.bloom ? 'c += texture2D(tB, vUv).rgb * uBloom;' : ''} c = aces(c * uExp * uTint * 1.5); float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, uSat); vec2 q = vUv - .5; c *= 1. - dot(q, q) * .42;
        c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; gl_FragColor = vec4(c, 1.); }`, { tS: F.tS, tB: F.tB, uExp: F.uExp, uBloom: F.uBloom, uSat: F.uSat, uTint: F.uTint });
  }
  function free() { if (R) { R.scene.depthTexture.dispose(); [R.scene, R.comp, R.fog, ...R.b].forEach((t) => t && t.dispose()); } for (const k in mirrors) mirrors[k].rt && mirrors[k].rt.dispose(); }
  GX.resize = function () {
    if (!ren) return; free();
    const dpr = Math.min(window.devicePixelRatio || 1, L.dpr), iw = window.innerWidth, ih = window.innerHeight;
    // on very large windows keep the pixel count sensible
    const k = Math.min(1, Math.sqrt([0.8e6, 1.0e6, 1.6e6, 3.4e6][GX.Q] / (iw * ih * dpr * dpr)));
    ren.setPixelRatio(dpr * k); ren.setSize(iw, ih, false); W = ren.domElement.width; H = ren.domElement.height;
    const depth = new T.DepthTexture(W, H, T.UnsignedIntType); depth.minFilter = depth.magFilter = T.NearestFilter;
    R = { scene: rt(W, H, { depthBuffer: true, depthTexture: depth, samples: L.msaa }), comp: rt(W, H), fog: L.fog ? rt(W / L.fog, H / L.fog) : null, b: [] };
    let bw = W, bh = H; for (let i = 0; i < L.bloom; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); R.b.push(rt(bw, bh)); }
    for (const key of ['road', 'river']) {
      const m = mirrors[key] = mirrors[key] || { cam: new T.PerspectiveCamera() };
      m.rt = L.mirror ? rt(W * L.mirror, H * L.mirror, { depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }) : null;
      (key === 'road' ? U.tMirR : U.tMirW).value = m.rt ? m.rt.texture : tiles._n.texture; m.fresh = false;
    }
    camera.aspect = iw / ih; camera.fov = iw < ih ? 72 : 58; camera.updateProjectionMatrix();
  };
  // live = during a drive: keep the shader set as it is, since recompiling would freeze the game for a moment
  GX.setQuality = function (q, live) {
    GX.Q = Math.max(0, Math.min(3, q)); L = GX.L = LEVELS[GX.Q];
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } sun.shadow.mapSize.set(L.shadow, L.shadow);
    const type = GX.Q > 1 ? T.PCFSoftShadowMap : T.PCFShadowMap; if (!live) spot.visible = GX.Q > 0; // Low goes without the headlight pool
    if (!live && ren.shadowMap.type !== type) { ren.shadowMap.type = type; scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true)); }); }
    makePasses(); GX.resize();
  };

  // ---------- setup ----------
  GX.init = async function (canvas, q) {
    try { ren = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch (e) { return null; }
    if (!ren.getContext() || !ren.capabilities.isWebGL2 || !ren.extensions.has('EXT_color_buffer_float') && !ren.extensions.has('EXT_color_buffer_half_float')) return null;
    ren.outputEncoding = T.LinearEncoding; ren.toneMapping = T.NoToneMapping; ren.info.autoReset = false; // the final pass grades and encodes
    ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.shadowMap.autoUpdate = false;
    GX.ren = ren; scene = GX.scene = new T.Scene(); camera = GX.camera = new T.PerspectiveCamera(58, 1, 0.2, 14000);
    hemi = new T.HemisphereLight(0xdfefff, 0x4a5a30, 0); scene.add(hemi);
    sun = GX.sun = new T.DirectionalLight(0xffffff, 1); sun.castShadow = true; scene.add(sun, sun.target);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -70; sc.right = sc.top = 70; sc.near = 1; sc.far = 420; sun.shadow.normalBias = 0.06; sun.shadow.bias = -0.0004;
    spot = new T.SpotLight(0xffe2b0, 0, 70, 0.52, 0.6, 1.2); scene.add(spot, spot.target); // headlights
    await warm(tileMats()); drawTiles(); makeVol(); F.t3.value = vol3; makeMaterials();
    sky = new T.Mesh(new T.SphereGeometry(12000, 32, 16), skyMat(1)); sky.renderOrder = 5; sky.frustumCulled = false; scene.add(sky);
    scene.fog = new T.Fog(0xcfd9de, 500, 3400);
    GX.setQuality(q);
    window.addEventListener('resize', GX.resize);
    canvas.addEventListener('webglcontextrestored', () => { drawTiles(); if (GX.tod) GX.setTod(GX.tod); });
    return GX;
  };

  GX.setTod = function (t) {
    GX.tod = t; const M = GX.mat;
    U.uTop.value.setHex(t.top); U.uHor.value.setHex(t.hor); U.uGlow.value.setHex(t.glow).multiplyScalar(t.glowI); U.uGround.value.setHex(t.ground);
    U.uSun.value.set(...t.dir).normalize(); U.uSunC.value.setHex(t.sun).multiplyScalar(t.sunI); U.uCloud.value = t.cloud; U.uWet.value = t.wet;
    sun.color.setHex(t.sun); sun.intensity = t.sunI; hemi.intensity = t.hemiI;
    F.uFogC.value.setHex(t.fog); scene.fog.color.setHex(t.fog); F.uFog.value.set(t.haze, t.mist, 0, t.mistH); F.uShaft.value = t.shaft; F.uExp.value = t.exp; F.uTint.value.setHex(t.tint || 0xffffff); F.uBloom.value = t.bloom;
    const e = t.lamps;
    M.lamp.color.setRGB(1, 0.86, 0.6).multiplyScalar(e ? 26 : 2.2); M.tail.color.setRGB(1, 0.012, 0.01).multiplyScalar(e ? 3.2 : 0.4); M.amber.color.setRGB(1, 0.42, 0.06).multiplyScalar(e ? 9 : 0.8);
    M.street.color.setRGB(1, 0.72, 0.36).multiplyScalar(e ? 24 : 0.8); M.winLit.emissiveIntensity = e ? 5 : 0;
    spot.intensity = e ? 4 : 0; F.uLC.value.setRGB(1, 0.8, 0.5).multiplyScalar(e ? 3.2 : 0);
    bakeEnv();
  };

  // ---------- frame ----------
  let tick = 0; const fwd = new T.Vector3(), lx = new T.Vector3(), ly = new T.Vector3(), ctr = new T.Vector3();
  // c: { bus, road: {p, n}, river: {p, n} | null, base }: mirror planes as point and normal, base = mist floor height
  GX.render = function (dt, c) {
    tick++; U.uTime.value += dt; ren.info.reset();
    camera.updateMatrixWorld(); cp.setFromMatrixPosition(camera.matrixWorld); sky.position.copy(cp);
    if (c) {
      // shadow box follows the bus, snapped to texels so edges do not crawl
      camera.getWorldDirection(fwd); ctr.copy(c.bus.position).lerp(cp, 0.35).addScaledVector(fwd.setY(0).normalize(), 26);
      const d = U.uSun.value, tx = 140 / L.shadow; lx.set(0, 1, 0).cross(d).normalize(); ly.copy(d).cross(lx);
      ctr.addScaledVector(lx, Math.round(ctr.dot(lx) / tx) * tx - ctr.dot(lx)).addScaledVector(ly, Math.round(ctr.dot(ly) / tx) * tx - ctr.dot(ly));
      sun.position.copy(ctr).addScaledVector(d, 210); sun.target.position.copy(ctr); sun.target.updateMatrixWorld();
      const b = c.bus; b.updateMatrixWorld(); spot.position.set(0, 1.25, 5.8).applyMatrix4(b.matrixWorld); spot.target.position.set(0, 0.1, 24).applyMatrix4(b.matrixWorld); spot.target.updateMatrixWorld();
      F.uLP.value.copy(spot.position); F.uLD.value.copy(spot.target.position).sub(spot.position).normalize(); F.uFog.value.z = c.base;
    }
    ren.shadowMap.needsUpdate = !L.alt || tick % 2 === 0 || !sun.shadow.map;
    const fog = scene.fog, fd = GX.tod ? 2.2 / GX.tod.haze : 3000;
    fog.near = 60; fog.far = fd; // mirrors and the low setting use plain fog; otherwise the volumetric pass adds it
    let on = 0, wOn = 0;
    if (L.mirror && c) {
      camera.layers.set(0); const vis = [GX.mat.road, GX.mat.water]; vis.forEach((m) => (m.visible = false));
      mirrors.road.cam.layers.set(0); mirrors.river.cam.layers.set(0);
      if (L.alt && mirrors.road.fresh && tick % 2 === 0) on = mirrors.road.ok;
      else if (mirrors.road.fresh = true, mirrors.road.ok = 0, mirror(mirrors.road, c.road.p, c.road.n, U.uMirRM.value)) { on = mirrors.road.ok = 1; U.uMirRP.value.set(c.road.n.x, c.road.n.y, c.road.n.z, c.road.n.dot(c.road.p)); }
      if (c.river) { // the river is far below, so it can refresh every other frame
        if (!mirrors.river.fresh || tick % 2 === 0) mirrors.river.ok = mirror(mirrors.river, c.river.p, c.river.n, U.uMirWM.value); mirrors.river.fresh = true; wOn = mirrors.river.ok ? 1 : 0;
      }
      vis.forEach((m) => (m.visible = true)); camera.layers.enableAll();
    } else camera.layers.enableAll();
    U.uMirROn.value = on; U.uMirWOn.value = wOn;
    if (L.fog) { fog.near = 1e6; fog.far = 2e6; }
    ren.setRenderTarget(R.scene); ren.render(scene, camera);
    F.tD.value = R.scene.depthTexture; F.uNF.value.set(camera.near, camera.far);
    if (L.fog) {
      F.uCam.value.copy(cp); F.uShM.value.copy(sun.shadow.matrix); F.tSh.value = sun.shadow.map ? sun.shadow.map.texture : null;
      rotM.copy(camera.matrixWorld).setPosition(0, 0, 0); F.uIVP.value.copy(rotM).multiply(camera.projectionMatrixInverse); F.uFPx.value.set(1 / R.fog.width, 1 / R.fog.height);
      draw(P.fog, R.fog); F.tF.value = R.fog.texture;
    }
    let out = R.scene.texture;
    if (L.fog) { F.tS.value = out; draw(P.comp, R.comp); out = R.comp.texture; }
    if (L.bloom) {
      let src = out, sw = W, sh = H;
      R.b.forEach((t, i) => { F.tS.value = src; F.uPx.value.set(1 / sw, 1 / sh); F.uTh.value = i ? 0 : GX.tod ? GX.tod.thr : 3; draw(P.down, t); src = t.texture; sw = t.width; sh = t.height; });
      const ac = ren.autoClear; ren.autoClear = false;
      for (let i = R.b.length - 1; i > 0; i--) { F.tS.value = R.b[i].texture; F.uPx.value.set(1 / R.b[i].width, 1 / R.b[i].height); draw(P.up, R.b[i - 1]); }
      ren.autoClear = ac; F.tB.value = R.b[0].texture;
    }
    F.tS.value = out; draw(P.final, null);
  };

  // Time a few real frames behind the loading screen and start at the level this GPU can hold. The fastest frame counts,
  // so a busy moment cannot mislead it, and it never starts on Low: only GX.watch goes there, after sustained slow frames.
  GX.pick = async function (frame) {
    const gl = ren.getContext(), px = new Uint8Array(4), t = []; for (let i = 0; i < 9; i++) { const a = performance.now(); frame(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); if (i % 3 === 2) await new Promise((r) => setTimeout(r)); }
    const ms = t.slice(3).sort((a, b) => a - b)[0], cost = [0.3, 0.55, 1, 1.9], full = ms / cost[GX.Q]; let q = 3; while (q > 1 && full * cost[q] > 22) q--; GX.picked = +ms.toFixed(1); if (q !== GX.Q) { GX.setQuality(q); await GX.warm(); }
  };

  // Step the quality down when frames stay slow; never up, so it cannot flicker between levels.
  let ema = 16, slow = 0, seen = 0;
  GX.auto = true;
  GX.watch = function (ms) {
    if (!GX.auto || document.hidden || ms > 400) { slow = 0; return; }
    if ((seen += ms) < 2500) return;
    ema += (ms - ema) * 0.06; slow = ema > (GX.Q > 1 ? 27 : 36) ? slow + ms : 0;
    if (slow > 1800 && GX.Q > 0) { GX.setQuality(GX.Q - 1, true); slow = 0; seen = 0; ema = 16; }
  };
})();
