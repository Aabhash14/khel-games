// Renderer for the 3D gorge (scene3d.js builds the scene, this file draws it): PBR texture sets made on the GPU,
// light from the dawn sky, sun shadows, a planar mirror for the river, volumetric fog, emissive bloom, filmic grade.
// The camera sits at the origin and looks down -z, with FOCAL pixels to a unit at distance 1, so page pixels map straight to metres.

export const FOCAL = 560;

// Quality: pixel ratio cap, MSAA, fog buffer divisor and steps, mirror scale, bloom mips, shadow map. Every level keeps every effect.
const LEVELS = [
  { dpr: 1, msaa: 2, fog: 4, steps: 12, mirror: 0.4, bloom: 4, shadow: 1024 },
  { dpr: 1.5, msaa: 4, fog: 3, steps: 18, mirror: 0.5, bloom: 5, shadow: 1024 },
  { dpr: 2, msaa: 4, fog: 2, steps: 28, mirror: 0.6, bloom: 5, shadow: 2048 },
];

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
// name: [size, bump strength, code]. The code sets c (linear colour), h (height), r (roughness), m (metalness); all of them tile.
// The colours average about 0.5 and multiply a vertex tint by 2, so one set serves many parts.
const SETS = {
  // layered gneiss: ridges, thin strata, a few open cracks, rusty stains
  rock: [512, 2.6, `vec2 q = u + (vec2(fb(u, 4., 11.), fb(u, 4., 12.)) - .5) * .18; float a = rg(q, 5., 1.), b = fb(q, 18., 2.); vec3 w = wo(q, 6., 4.); float cr = (1. - ss(0., .05, w.y - w.x)) * ss(.45, .62, fb(u, 4., 31.)), str = vn(vec2(q.y, 0.), 22., 7.);
    h = a * 1.1 + b * .35 + w.z * .3 + str * .22 - cr * .35; c = mix(vec3(.33, .31, .29), vec3(.68, .65, .6), ss(.4, 1.5, h)) * (.75 + b * .5); c = mix(c, vec3(.56, .4, .26), ss(.55, .8, fb(u, 3., 20.)) * .4); c *= 1. - cr * .45; r = .92 - b * .14;`],
  // short grass and moss
  grass: [512, 1.5, `float a = fb(u, 9., 1.), b = fb(u, 34., 2.); vec3 w = wo(u, 46., 3.); h = b * .7 + (1. - w.x) * .5; float s = ss(.25, .8, h); c = mix(vec3(.24, .26, .18), vec3(.72, .74, .48), s) * (.65 + a * .7); r = .95 - s * .1;`],
  // trodden earth with pebbles
  dirt: [512, 1.6, `float a = fb(u, 6., 1.); vec3 w = wo(u, 26., 2.), w2 = wo(u, 60., 5.); float p = ss(.45, .1, w.x) * step(.55, w.z), p2 = ss(.45, .15, w2.x) * step(.4, w2.z);
    h = a * .7 + p * .8 + p2 * .35; c = vec3(.52, .47, .42) * (.55 + a * .85); c = mix(c, vec3(.64, .61, .57) * (.7 + w.z * .5), p * .8); r = .96 - p * .15;`],
  // wind-packed snow
  snow: [256, 0.9, `float a = fb(u, 5., 1.), b = fb(vec2(u.x, u.y), 22., 2.); h = a * .8 + b * .3; c = vec3(.94, .96, 1.) * (.86 + a * .14); r = .62 + b * .2;`],
  // weathered timber: long grain, checks
  wood: [512, 1.4, `float g = fb(u, 4., 1.), l = vn(vec2(u.x + g * .05, .2), 48., 2.) * .6 + vn(vec2(u.x + g * .03, .6), 110., 3.) * .4, k = ss(.72, .8, vn(vec2(u.x + g * .06, u.y * .0 + .4), 22., 6.)) * ss(.4, .6, fb(u, 5., 8.));
    h = l * .7 - k * .9; c = vec3(.95, .9, .84) * (.38 + l * .5) * (1. - k * .6); r = .84 - l * .16;`],
  // split bamboo: fine fibres and a waxy skin
  bamboo: [256, 0.6, `float l = vn(vec2(.3, u.y), 90., 2.) * .6 + vn(vec2(.7, u.y), 40., 5.) * .4, a = fb(u, 4., 1.); h = l; c = vec3(.86, .8, .68) * (.5 + l * .25 + a * .3); r = .4 + a * .25;`],
  // galvanised steel going to rust
  steel: [256, 0.5, `float a = fb(u, 5., 1.), b = fb(u, 40., 2.), ru = ss(.55, .74, a + b * .15); h = b * .3 + ru * b * .5; c = mix(vec3(.82), vec3(.36, .18, .09) * (.6 + b), ru * .8); r = mix(.3 + b * .15, .92, ru); m = 1. - ru * .85;`],
  // lime plaster
  plaster: [256, 0.8, `float a = fb(u, 4., 1.), b = fb(u, 30., 2.); h = b * .5 + a * .3; c = vec3(.94, .92, .88) * (.72 + a * .4); r = .94;`],
  // river surface (only the normals are used)
  water: [256, 1.5, `h = rg(u + (vn(u, 4., 9.) - .5) * .1, 5., 1.) * .6 + fb(u, 9., 4.) * .7; c = vec3(1.); r = .06;`],
};

const SKY = `uniform vec3 uTop, uMid, uHor, uGlow, uSun;
  vec3 skyC(vec3 d){ float y = max(d.y, 0.), m = max(dot(d, uSun), 0.); vec3 c = mix(uHor, uMid, smoothstep(0., .11, y)); c = mix(c, uTop, smoothstep(.07, .42, y)); return c + uGlow * (pow(m, 14.) * .28 + pow(m, 130.) * .7); }`;

export function createGfx(canvas) {
  const T = globalThis.THREE;
  T.ColorManagement.legacyMode = false; // hex colours are sRGB, lighting is linear
  let ren;
  try { ren = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch { return null; }
  if (!ren.capabilities.isWebGL2 || !(ren.extensions.has('EXT_color_buffer_float') || ren.extensions.has('EXT_color_buffer_half_float'))) { ren.dispose(); return null; }
  ren.outputEncoding = T.LinearEncoding; ren.toneMapping = T.NoToneMapping; // the last pass grades and encodes
  ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.shadowMap.autoUpdate = false;

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(40, 1, 1, 900);
  let L = LEVELS[1];

  const U = {
    uTime: { value: 0 }, tNoise: { value: null }, uWaterY: { value: -7 },
    uTop: { value: new T.Color(0x4a5f92) }, uMid: { value: new T.Color(0xc08f98) }, uHor: { value: new T.Color(0xffcf9c) }, uGlow: { value: new T.Color(0xffa860).multiplyScalar(1.5) },
    uSun: { value: new T.Vector3(0.082, 0.112, -1).normalize() }, uSunC: { value: new T.Color(0xffc48a).multiplyScalar(3) },
    tMir: { value: null }, uMirM: { value: new T.Matrix4() },
    uLP: { value: [new T.Vector3(), new T.Vector3(), new T.Vector3()] }, uLC: { value: [new T.Color(0, 0, 0), new T.Color(0, 0, 0), new T.Color(0, 0, 0)] },
  };
  const G = { T, ren, scene, camera, U, tex: {}, q: 1, exposure: 0.72, bloom: 0.6, water: null };

  // ---------- full-screen passes ----------
  const qs = new T.Scene(); const qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); const qg = new T.BufferGeometry();
  qg.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const qm = new T.Mesh(qg); qm.frustumCulled = false; qs.add(qm);
  const pass = (fragmentShader, uniforms, extra) => new T.ShaderMaterial({ uniforms, fragmentShader, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', ...extra });
  const draw = (mat, target) => { qm.material = mat; ren.setRenderTarget(target); ren.render(qs, qc); };

  // Start every program first, let the driver build them in parallel while the page stays responsive, then read their uniforms.
  async function warm(sc) {
    const gl = ren.getContext(); const ext = gl.getExtension('KHR_parallel_shader_compile'); if (!ext) return;
    const had = Object.prototype.hasOwnProperty.call(gl, 'getProgramParameter'); const get = gl.getProgramParameter; const before = new Set(ren.info.programs); const chk = ren.debug.checkShaderErrors;
    try { ren.debug.checkShaderErrors = false; gl.getProgramParameter = (p, n) => (n === gl.ACTIVE_UNIFORMS ? 0 : get.call(gl, p, n)); ren.compile(sc, camera); } finally { if (had) gl.getProgramParameter = get; else delete gl.getProgramParameter; ren.debug.checkShaderErrors = chk; }
    const made = ren.info.programs.filter((p) => !before.has(p)); const t0 = performance.now();
    while (performance.now() - t0 < 20000 && made.some((p) => !gl.getProgramParameter(p.program, ext.COMPLETION_STATUS_KHR))) await new Promise((r) => setTimeout(r, 15));
    for (const p of made) { const u = p.getUniforms(); const n = new u.constructor(gl, p.program); u.seq = n.seq; u.map = n.map; p.usedTimes++; } // hold the program while its materials re-link to it
    sc.traverse((o) => { if (o.material) o.material.dispose(); });
  }
  const sceneOf = (mats) => { const s = new T.Scene(); mats.forEach((m) => s.add(new T.Mesh(qg, m))); return s; };

  // ---------- PBR texture sets ----------
  const setMat = {};
  for (const k in SETS) setMat[k] = pass(`${NOISE} uniform int uMode; void main(){ vec2 u = vUv; vec3 c; float h, r, m = 0.; ${SETS[k][2]} gl_FragColor = uMode == 0 ? vec4(c, 1.) : uMode == 1 ? vec4(h, 0., 0., 1.) : vec4(1., clamp(r, .04, 1.), m, 1.); }`, { uMode: { value: 0 } });
  const bump = pass(`precision highp float; uniform sampler2D tS; uniform float uK; void main(){ ivec2 z = textureSize(tS, 0), i = ivec2(gl_FragCoord.xy);
    #define H(a, b) texelFetch(tS, (i + ivec2(a, b) + z) % z, 0).r
    gl_FragColor = vec4(normalize(vec3((H(-1, 0) - H(1, 0)) * uK, (H(0, -1) - H(0, 1)) * uK, 1.)) * .5 + .5, 1.); }`, { tS: { value: null }, uK: { value: 1 } });
  const noiseMat = pass(`${NOISE} void main(){ gl_FragColor = vec4(fb(vUv, 4., 1.), fb(vUv, 9., 21.), 1. - wo(vUv, 8., 3.).x, vn(vUv, 64., 5.)); }`, {});
  const tiles = {};
  function bakeTextures() { // runs again after a lost WebGL context
    const tile = (s, srgb) => new T.WebGLRenderTarget(s, s, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping,
      depthBuffer: false, encoding: srgb ? T.sRGBEncoding : T.LinearEncoding, anisotropy: Math.min(8, ren.capabilities.getMaxAnisotropy()) });
    for (const k in SETS) {
      const [size, strength] = SETS[k]; const mode = setMat[k].uniforms.uMode; const t = tiles[k] = tiles[k] || [tile(size, true), tile(size), tile(size)];
      const height = new T.WebGLRenderTarget(size, size, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
      mode.value = 0; draw(setMat[k], t[0]); mode.value = 1; draw(setMat[k], height); mode.value = 2; draw(setMat[k], t[2]);
      bump.uniforms.tS.value = height.texture; bump.uniforms.uK.value = strength * size / 200; draw(bump, t[1]); height.dispose();
      G.tex[k] = { map: t[0].texture, normalMap: t[1].texture, roughnessMap: t[2].texture, metalnessMap: t[2].texture };
    }
    tiles.noise = tiles.noise || tile(256); draw(noiseMat, tiles.noise); U.tNoise.value = tiles.noise.texture; ren.setRenderTarget(null);
  }
  const vol = (() => { // tiling 3D value noise for the drifting mist
    const S = 32; const d = new Uint8Array(S * S * S);
    const h = (x, y, z, p, s) => { let n = Math.imul((x % p) + 57 * (y % p) + 113 * (z % p) + s * 7919, 374761393); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
    const f = (x, y, z, p, s) => {
      x = x / S * p; y = y / S * p; z = z / S * p; const i = x | 0; const j = y | 0; const k = z | 0; let u = x - i; let v = y - j; let w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
      let r = 0; for (let a = 0; a < 8; a++) r += h(i + (a & 1), j + (a >> 1 & 1), k + (a >> 2), p, s) * (a & 1 ? u : 1 - u) * (a & 2 ? v : 1 - v) * (a & 4 ? w : 1 - w); return r;
    };
    let o = 0; for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) d[o++] = 255 * (f(x, y, z, 4, 1) * 0.55 + f(x, y, z, 8, 2) * 0.3 + f(x, y, z, 16, 3) * 0.15);
    const t = new T.Data3DTexture(d, S, S, S); t.format = T.RedFormat; t.type = T.UnsignedByteType; t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
  })();

  // ---------- materials ----------
  const pbr = G.pbr = (set, o) => { const { bump: b = 1, ...rest } = o || {}; const m = new T.MeshStandardMaterial({ ...G.tex[set], roughness: 1, metalness: 1, vertexColors: true, ...rest }); m.normalScale.set(b, b); return m; };
  const patch = G.patch = (m, key, fn) => { m.onBeforeCompile = fn; m.customProgramCacheKey = () => key; return m; };
  const worldPos = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 w = vec4(transformed, 1.); vec3 n = objectNormal;\n#ifdef USE_INSTANCING\nw = instanceMatrix * w; n = mat3(instanceMatrix) * n;\n#endif\nvWP = (modelMatrix * w).xyz; vWN = mat3(modelMatrix) * n; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;');
  };
  // Rock mapped from three sides in world space, with a second layer (grass, earth or snow) settling on whatever faces up.
  // o: metres per tile, [slope where the top layer starts, is full], top layer sets, tints, wet = darken near the river
  G.land = (key, o) => patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: T.DoubleSide }), `land-${key}`, (s) => {
    const X = G.tex; const top = X[o.top]; const under = X[o.under || o.top];
    Object.assign(s.uniforms, { tRa: { value: X.rock.map }, tRn: { value: X.rock.normalMap }, tTa: { value: top.map }, tTn: { value: top.normalMap }, tEa: { value: under.map }, tNoise: U.tNoise, uWaterY: U.uWaterY,
      uRockC: { value: new T.Color(o.rock) }, uTopC: { value: new T.Color(o.topC) }, uUnderC: { value: new T.Color(o.underC || o.topC) } });
    worldPos(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tRa, tRn, tTa, tTn, tEa, tNoise; uniform float uWaterY; uniform vec3 uRockC, uTopC, uUnderC;')
      .replace('#include <normal_fragment_maps>', `{
        vec3 wn = normalize(vWN) * (gl_FrontFacing ? 1. : -1.), vc = diffuseColor.rgb; vec3 b = pow(abs(wn), vec3(4.)); b /= b.x + b.y + b.z; vec3 q = vWP / ${o.scale.toFixed(2)};
        vec3 ra = texture2D(tRa, q.zy).rgb * b.x + texture2D(tRa, q.xz).rgb * b.y + texture2D(tRa, q.xy).rgb * b.z; ra = mix(ra, texture2D(tRa, (b.x > b.z ? q.zy : q.xy) * .21).rgb, .4);
        vec2 rx = texture2D(tRn, q.zy).xy * 2. - 1., ry = texture2D(tRn, q.xz).xy * 2. - 1., rz = texture2D(tRn, q.xy).xy * 2. - 1.;
        vec3 rn = vec3(0., rx.y, rx.x) * b.x + vec3(ry.x, 0., ry.y) * b.y + vec3(rz.x, rz.y, 0.) * b.z;
        vec4 nz = texture2D(tNoise, vWP.xz * ${(0.35 / o.scale).toFixed(4)} + vWP.y * .03); float up = smoothstep(${o.slope[0].toFixed(2)}, ${o.slope[1].toFixed(2)}, wn.y + rn.y * .25 + (nz.g - .5) * .5);
        vec2 tn = texture2D(tTn, q.xz * 1.7).xy * 2. - 1.; float mixT = smoothstep(.42, .58, nz.r); vec3 ta = mix(texture2D(tEa, q.xz * 1.3).rgb * uUnderC, texture2D(tTa, q.xz * 1.7).rgb * uTopC, mixT);
        diffuseColor.rgb = mix(ra * uRockC, ta, up) * 2. * vc * (.75 + nz.b * .4); roughnessFactor = mix(.86, .95, up);
        ${o.wet ? 'float wet = 1. - smoothstep(.05, .75, vWP.y - uWaterY + (nz.a - .5) * .5); diffuseColor.rgb *= mix(vec3(1.), vec3(.36, .42, .42), wet); roughnessFactor = mix(roughnessFactor, .22, wet);' : ''}
        wn = normalize(wn + mix(rn * ${(o.bump || 1).toFixed(2)}, vec3(tn.x, 0., tn.y) * .6, up)); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`);
  });
  // Foliage and flags move in the wind; `fix` is the shader expression for how free a vertex is.
  G.sway = (m, key, fix, body) => patch(m, key, (s) => {
    s.uniforms.uTime = U.uTime; if (key === 'blades') s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); geometryNormal = normal;'); // blades are lit like the ground, from both sides
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec3 o = vec3(0.);\n#ifdef USE_INSTANCING\no = instanceMatrix[3].xyz;\n#endif\nfloat k = ${fix}; ${body} }`);
  });
  // River: two drifting wave layers bend the mirror image; foam gathers along the banks, behind boulders and in the fast middle.
  G.rocks = Array.from({ length: 10 }, () => new T.Vector3(0, 999, 0.1)); // x, z, radius
  G.waterMat = () => patch(new T.MeshStandardMaterial({ color: 0x1c6f70, roughness: 0.08, metalness: 0 }), 'river', (s) => {
    Object.assign(s.uniforms, { tW: { value: G.tex.water.normalMap }, tNoise: U.tNoise, tMir: U.tMir, uMirM: U.uMirM, uTime: U.uTime, uRocks: { value: G.rocks } });
    worldPos(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float shore; varying float vShore;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShore = shore;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tW, tNoise, tMir; uniform mat4 uMirM; uniform float uTime; uniform vec3 uRocks[10]; varying float vShore; vec2 rip; float foamF;')
      .replace('#include <normal_fragment_maps>', `{ vec2 p = vWP.xz; float fl = uTime * 1.1;
        vec2 a = texture2D(tW, vec2(p.x / 2.3, (p.y - fl) / 4.6)).xy * 2. - 1., b = texture2D(tW, vec2(p.x / .95 + .3, (p.y - fl * 1.5) / 1.9)).xy * 2. - 1.; float dist = -vWP.z; rip = (a * .6 + b * .4) * mix(1., .35, smoothstep(14., 60., dist));
        float n = texture2D(tNoise, vec2(p.x / 4.3, (p.y - fl) / 15.)).r * .6 + texture2D(tNoise, vec2(p.x / 1.4, (p.y - fl * 1.25) / 5.2)).g * .4; float edge = 1. - smoothstep(0., .55, vShore), ring = 0.;
        for (int i = 0; i < 10; i++) { vec2 d = p - uRocks[i].xy; float r = uRocks[i].z; if (d.y > 0.) d.y *= .34; ring = max(ring, 1. - smoothstep(r * .8, r * 1.75, length(d))); }
        foamF = smoothstep(.63, .88, n + edge * .2 + ring * .24 + rip.x * .12);
        vec3 deep = mix(diffuseColor.rgb, vec3(.12, .42, .38), smoothstep(.9, .1, vShore) * .6); diffuseColor.rgb = mix(deep, vec3(.8, .9, .9), foamF * .85); roughnessFactor = mix(.07, .75, foamF);
        normal = normalize((viewMatrix * vec4(normalize(vec3(rip.x * .3, 1., rip.y * .3)), 0.)).xyz); }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        { vec4 mp = uMirM * vec4(vWP, 1.); vec2 uv = clamp(mp.xy / mp.w + rip * vec2(.035, .06), .002, .998); float f = .05 + .95 * pow(1. - saturate(dot(normal, geometry.viewDir)), 3.6);
          reflectedLight.indirectSpecular = textureLod(tMir, uv, .8 + roughnessFactor * 5.).rgb * f * (1. - foamF * .8); }`);
  });

  // ---------- sky and the light it gives ----------
  const skyMat = (disc) => new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { uTop: U.uTop, uMid: U.uMid, uHor: U.uHor, uGlow: U.uGlow, uSun: U.uSun, uSunC: U.uSunC, tNoise: U.tNoise, uTime: U.uTime, uDisc: { value: disc } },
    vertexShader: 'varying vec3 vp; void main(){ vp = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `${SKY} uniform vec3 uSunC; uniform sampler2D tNoise; uniform float uTime, uDisc; varying vec3 vp;
      void main(){ vec3 d = normalize(vp), c = skyC(d); float m = max(dot(d, uSun), 0.); c += uSunC * smoothstep(.99975, .9999, m) * 7. * uDisc;
        if (d.y > .0) { vec2 w = vec2(d.x / (d.y + .2), 1. / (d.y + .2)) * vec2(.10, .23) + uTime * .0015; float n = texture2D(tNoise, w).r * .6 + texture2D(tNoise, w * 3.1 + .3).g * .4; float a = smoothstep(.5, .78, n) * smoothstep(.03, .14, d.y); c = mix(c, uHor * .75 + uGlow * pow(m, 6.) * .5, a * .55); }
        gl_FragColor = vec4(mix(c, vec3(.05, .06, .055), smoothstep(0., -.2, d.y) * (1. - uDisc)), 1.); }` });
  const sky = new T.Mesh(new T.SphereGeometry(700, 32, 24), skyMat(1)); sky.frustumCulled = false; scene.add(sky);
  let envRT = null;
  function bakeEnv() { const s = new T.Scene(); const g = new T.SphereGeometry(10, 32, 16); const m = skyMat(0); s.add(new T.Mesh(g, m)); const pm = new T.PMREMGenerator(ren); const old = envRT; envRT = pm.fromScene(s, 0, 0.1, 50); scene.environment = envRT.texture; pm.dispose(); m.dispose(); g.dispose(); if (old) old.dispose(); }

  // sun: low, from the right and a little behind, so rock faces catch grazing light
  const sun = G.sun = new T.DirectionalLight(0xffc48a, 3); sun.castShadow = true; scene.add(sun, sun.target);
  sun.target.position.set(0, -3, -31); sun.position.copy(sun.target.position).addScaledVector(new T.Vector3(0.8, 0.52, 0.16).normalize(), 40); sun.target.updateMatrixWorld();
  Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 14, bottom: -14, near: 2, far: 80 } /* reaches from the terraces to where the river turns away */); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;

  // ---------- planar mirror: the scene drawn again from below the river ----------
  const mirCam = new T.PerspectiveCamera(); const plane = new T.Plane(); const cq = new T.Vector4(); const up = new T.Vector3(0, 1, 0); const pt = new T.Vector3();
  const bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  function drawMirror() {
    const y = U.uWaterY.value; const c = mirCam; c.position.set(0, 2 * y, 0); c.updateMatrixWorld();
    // three.js cameras cannot be left-handed, so this image is flipped top to bottom; the texture matrix undoes it
    c.projectionMatrix.copy(camera.projectionMatrix); const e = c.projectionMatrix.elements; e[9] = -e[9];
    U.uMirM.value.copy(bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // cut away everything under the surface with a slanted near plane
    plane.setFromNormalAndCoplanarPoint(up, pt.set(0, y, 0)).applyMatrix4(c.matrixWorldInverse); cq.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const qx = (Math.sign(cq.x) + e[8]) / e[0]; const qy = (Math.sign(cq.y) + e[9]) / e[5]; const qw = (1 + e[10]) / e[14];
    cq.multiplyScalar(2 / (cq.x * qx + cq.y * qy - cq.z + cq.w * qw)); e[2] = cq.x; e[6] = cq.y; e[10] = cq.z + 1; e[14] = cq.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    G.water.visible = false; ren.setRenderTarget(R.mirror); ren.render(scene, c); G.water.visible = true;
  }

  // ---------- fog, bloom, grade ----------
  const F = { tS: { value: null }, tB: { value: null }, tD: { value: null }, tF: { value: null }, tSh: { value: null }, t3: { value: vol }, uIP: { value: new T.Matrix4() }, uShM: { value: new T.Matrix4() },
    uMist: { value: 0.1 }, uPx: { value: new T.Vector2() }, uFPx: { value: new T.Vector2() }, uTh: { value: 0 }, uBloom: { value: 1 }, uExp: { value: 1 } };
  G.mist = F.uMist;
  const fogPass = (steps) => pass(`${SKY}
    #include <packing>
    precision highp sampler3D; varying vec2 vUv; uniform highp sampler2D tD; uniform sampler2D tSh; uniform sampler3D t3; uniform mat4 uIP, uShM; uniform vec3 uSunC; uniform vec3 uLP[3]; uniform vec3 uLC[3]; uniform float uTime, uWaterY, uMist;
    float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
    float hg(float c, float g){ float k = 1. + g*g - 2.*g*c; return (1. - g*g) / (k * sqrt(k)); }
    float mist(vec3 p){ float h = max(p.y - uWaterY, 0.); vec3 q = p / vec3(9., 4.5, 11.) + vec3(uTime * .012, uTime * -.006, uTime * .02); float n = textureLod(t3, q, 0.).r * .65 + textureLod(t3, q * 2.7 + .4, 0.).r * .35;
      return uMist * smoothstep(.36, .66, n) * (exp(-h / 1.1) * 1.5 + .10 * exp(-h / 5.)) * smoothstep(12.5, 17., -p.z); }
    float vis(vec3 p){ vec3 q = (uShM * vec4(p, 1.)).xyz; vec2 e = min(q.xy, 1. - q.xy); float k = min(e.x, e.y); if (k < 0. || q.z > 1.) return .7; return mix(.7, step(q.z - .002, unpackRGBAToDepth(textureLod(tSh, q.xy, 0.))), smoothstep(0., .06, k)); }
    void main(){ float z = textureLod(tD, vUv, 0.).r; vec4 e = uIP * vec4(vec3(vUv, z) * 2. - 1., 1.); vec3 d = e.xyz / e.w; float t = length(d); d /= t; bool isSky = z >= 1.;
      float t0 = 11.5, tm = min(t, 62.), T = 1., m = dot(d, uSun), j = ign(gl_FragCoord.xy), ph = .4 + .6 * hg(m, .6); vec3 S = vec3(0.), sk = skyC(normalize(vec3(d.x, max(d.y, 0.) * .4 + .02, d.z)));
      if (tm > t0) { float pt = t0; for (int i = 0; i < ${steps}; i++) { float f = (float(i) + 1.) / ${steps}.; float nt = t0 + (tm - t0) * f * sqrt(f), ds = nt - pt; vec3 p = d * (pt + ds * j); pt = nt;
        vec3 li = uSunC * ph * vis(p) * .16 + sk * .3; for (int k = 0; k < 3; k++) { vec3 q = p - uLP[k]; li += uLC[k] / (.12 + dot(q, q)); }
        float a = exp(-(.0032 + mist(p)) * ds); S += T * li * (1. - a); T *= a; } }
      // beyond the marched part: plain haze that lets the high peaks and the sky stand clear
      float od = isSky ? .4 * exp(-max(d.y, 0.) * 26.) : max(min(t, 170.) - 62., 0.) * .0045 * exp(-max(d.y, 0.) * 5.) + max(t - 170., 0.) * .0006 * exp(-max(d.y, 0.) * 7.); float a = exp(-od); S += T * sk * .8 * (1. - a); T *= a;
      gl_FragColor = vec4(S, T); }`, { tD: F.tD, tSh: F.tSh, t3: F.t3, uIP: F.uIP, uShM: F.uShM, uMist: F.uMist, uLP: U.uLP, uLC: U.uLC, uTime: U.uTime, uWaterY: U.uWaterY, uTop: U.uTop, uMid: U.uMid, uHor: U.uHor, uGlow: U.uGlow, uSun: U.uSun, uSunC: U.uSunC });
  // the fog is drawn small; weigh its samples by depth so it does not leak over edges
  const comp = pass(`varying vec2 vUv; uniform sampler2D tS, tF; uniform highp sampler2D tD; uniform vec2 uFPx; float lin(float z){ return 900. / (900. - z * 899.); }
    void main(){ vec3 c = texture2D(tS, vUv).rgb; float z = lin(texture2D(tD, vUv).r), a = 0.; vec4 s = vec4(0.);
      for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 u = vUv + vec2(float(x), float(y)) * uFPx; vec2 g = (floor(u / uFPx) + .5) * uFPx; float k = exp(-abs(lin(textureLod(tD, g, 0.).r) - z) / z * 16.) + 1e-4; s += textureLod(tF, g, 0.) * k; a += k; }
      s /= a; gl_FragColor = vec4(min(max(c * s.a + s.rgb, 0.), 50.), 1.); }`, { tS: F.tS, tF: F.tF, tD: F.tD, uFPx: F.uFPx });
  const down = pass(`varying vec2 vUv; uniform sampler2D tS; uniform vec2 uPx; uniform float uTh;
    vec3 s(float x, float y){ vec3 c = texture2D(tS, vUv + vec2(x, y) * uPx).rgb; if (uTh > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uTh, uTh * 2.4, l) / (1. + l * .05); } return c; }
    void main(){ gl_FragColor = vec4(s(0., 0.) * .2 + (s(1., 1.) + s(-1., 1.) + s(1., -1.) + s(-1., -1.)) * .15 + (s(2., 0.) + s(-2., 0.) + s(0., 2.) + s(0., -2.)) * .05, 1.); }`, { tS: F.tS, uPx: F.uPx, uTh: F.uTh });
  const upP = pass(`varying vec2 vUv; uniform sampler2D tS; uniform vec2 uPx; vec3 s(float x, float y){ return texture2D(tS, vUv + vec2(x, y) * uPx).rgb; }
    void main(){ gl_FragColor = vec4((s(0., 0.) * 4. + (s(1., 0.) + s(-1., 0.) + s(0., 1.) + s(0., -1.)) * 2. + s(1., 1.) + s(-1., 1.) + s(1., -1.) + s(-1., -1.)) / 16. * .75, 1.); }`, { tS: F.tS, uPx: F.uPx }, { blending: T.AdditiveBlending, transparent: true });
  const final = pass(`varying vec2 vUv; uniform sampler2D tS, tB; uniform float uBloom, uExp;
    vec3 aces(vec3 v){ v = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * v; v = (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * v, 0., 1.); }
    void main(){ vec3 c = aces((texture2D(tS, vUv).rgb + texture2D(tB, vUv).rgb * uBloom) * uExp * 1.4); float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, 1.1), 0.); vec2 q = vUv - .5; c *= 1. - dot(q, q) * .4;
      c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; gl_FragColor = vec4(c, 1.); }`, { tS: F.tS, tB: F.tB, uBloom: F.uBloom, uExp: F.uExp });

  let R = null; let fogs = {}; const size = { w: 0, h: 0, hy: 0 };
  const rt = (w, h, o) => new T.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...o });
  // w, h: canvas size in page pixels; hy: how far down the horizon sits
  G.resize = function (w, h, hy) {
    Object.assign(size, { w, h, hy });
    if (R) { R.main.depthTexture.dispose(); [R.main, R.comp, R.fog, R.mirror, ...R.mips].forEach((t) => t.dispose()); }
    ren.setPixelRatio(Math.min(window.devicePixelRatio || 1, L.dpr)); ren.setSize(w, h, false);
    const W = canvas.width; const H = canvas.height; const depth = new T.DepthTexture(W, H, T.UnsignedIntType); depth.minFilter = depth.magFilter = T.NearestFilter;
    R = { main: rt(W, H, { depthBuffer: true, depthTexture: depth, samples: L.msaa }), comp: rt(W, H), fog: rt(W / L.fog, H / L.fog), mips: [],
      mirror: rt(W * L.mirror, H * L.mirror, { depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }) };
    for (let i = 1; i <= L.bloom; i++) R.mips.push(rt(W >> i, H >> i));
    U.tMir.value = R.mirror.texture;
    const n = camera.near / FOCAL; camera.projectionMatrix.makePerspective(-w / 2 * n, w / 2 * n, hy * n, (hy - h) * n, camera.near, camera.far); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  };
  G.setQuality = function (q) {
    G.q = Math.max(0, Math.min(2, q)); L = LEVELS[G.q]; const s = sun.shadow; if (s.map) { s.map.dispose(); s.map = null; } s.mapSize.set(L.shadow, L.shadow);
    fogs[G.q] = fogs[G.q] || fogPass(L.steps); if (size.w) G.resize(size.w, size.h, size.hy);
  };

  let tick = 0;
  G.render = function () {
    ren.shadowMap.needsUpdate = G.q > 1 || tick % 2 === 0; tick++;
    drawMirror(); // also refreshes the shadow map
    ren.setRenderTarget(R.main); ren.render(scene, camera);
    F.tD.value = R.main.depthTexture; F.uIP.value.copy(camera.projectionMatrixInverse); F.uShM.value.copy(sun.shadow.matrix); F.tSh.value = sun.shadow.map ? sun.shadow.map.texture : null; F.uFPx.value.set(1 / R.fog.width, 1 / R.fog.height);
    draw(fogs[G.q], R.fog); F.tF.value = R.fog.texture; F.tS.value = R.main.texture; draw(comp, R.comp);
    let src = R.comp; R.mips.forEach((m, i) => { F.tS.value = src.texture; F.uPx.value.set(1 / src.width, 1 / src.height); F.uTh.value = i ? 0 : 1.5; draw(down, m); src = m; });
    ren.autoClear = false; for (let i = R.mips.length - 1; i > 0; i--) { F.tS.value = R.mips[i].texture; F.uPx.value.set(1 / R.mips[i].width, 1 / R.mips[i].height); draw(upP, R.mips[i - 1]); } ren.autoClear = true;
    F.tS.value = R.comp.texture; F.tB.value = R.mips[0].texture; F.uBloom.value = G.bloom; F.uExp.value = G.exposure; draw(final, null);
  };
  // Milliseconds per frame, waiting for the GPU to finish.
  G.bench = function (n = 5) {
    const gl = ren.getContext(); const px = new Uint8Array(4); const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    G.render(); G.render(); sync(); const t = performance.now(); for (let i = 0; i < n; i++) G.render(); sync(); return (performance.now() - t) / n;
  };
  G.init = async () => { await warm(sceneOf([...Object.values(setMat), bump, noiseMat])); bakeTextures(); bakeEnv(); };
  G.warm = async () => { await warm(scene); await warm(sceneOf([fogs[G.q], comp, down, upP, final])); };
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { bakeTextures(); bakeEnv(); });
  return G;
}
