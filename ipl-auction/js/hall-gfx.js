// Renderer for the 3D auction hall (hall.js builds the scene, this file draws it):
// PBR texture sets made on the GPU, studio light for reflections, planar mirrors, emissive bloom, filmic grade.
(() => {
  'use strict';
  const IPLA = (globalThis.IPLA = globalThis.IPLA || {});

  // Quality levels: pixel ratio cap, pixel budget, MSAA, mirror scale, second mirror (the stage top), bloom mips, shadow map
  const LEVELS = [
    { dpr: 1, px: 0.62e6, msaa: 2, mirror: 0.3, two: false, bloom: 4, shadow: 512 },
    { dpr: 1.25, px: 1.0e6, msaa: 2, mirror: 0.4, two: true, bloom: 5, shadow: 1024 },
    { dpr: 1.6, px: 2.2e6, msaa: 4, mirror: 0.5, two: true, bloom: 6, shadow: 2048 },
  ];

  const NOISE = `precision highp float; varying vec2 vUv; uniform int uMode;
    float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float vn(vec2 u, vec2 p, float s){ u *= p; vec2 i = floor(u), f = fract(u); f = f * f * (3. - 2. * f); vec2 o = vec2(s * 17.3, s * 9.1);
      return mix(mix(h1(mod(i, p) + o), h1(mod(i + vec2(1., 0.), p) + o), f.x), mix(h1(mod(i + vec2(0., 1.), p) + o), h1(mod(i + 1., p) + o), f.x), f.y); }
    float fb(vec2 u, float p, float s){ float a = .5, r = 0.; for (int i = 0; i < 5; i++) { r += a * vn(u, vec2(p), s + float(i)); p *= 2.; a *= .5; } return r / .97; }
    float edge(vec2 u, float n, float w){ vec2 g = abs(fract(u * n) - .5) * 2.; return smoothstep(1., 1. - w * n, max(g.x, g.y)); }`;
  // [size, bump strength, code]. The code sets c (linear colour), h (height), r (roughness), m (metalness); all tile.
  const SETS = {
    // polished black marble slabs with pale veins, thin joints and faint wear
    marble: [1024, 0.5, `vec2 q = u + (vec2(fb(u, 4., 1.), fb(u, 4., 2.)) - .5) * .5; float v = 1. - abs(fb(q, 3., 3.) * 2. - 1.); float v2 = 1. - abs(fb(q + .3, 7., 9.) * 2. - 1.);
      float vein = smoothstep(.93, 1., v) * .8 + smoothstep(.95, 1., v2) * .35, e = edge(u, 2., .004), wear = fb(u, 9., 20.);
      c = mix(vec3(.008, .011, .022) * (.6 + wear), vec3(.13, .15, .2), vein * .55) * mix(.3, 1., e); h = e * .8; r = .1 + wear * .16 + (1. - e) * .5; m = 0.;`],
    // lacquered walnut
    wood: [512, 0.8, `float w = fb(u, 3., 1.); float g = vn(vec2(u.x + w * .06, u.y), vec2(42., 3.), 2.) * .6 + vn(vec2(u.x + w * .04, u.y), vec2(130., 5.), 5.) * .4; float ring = .5 + .5 * sin((u.x + w * .22) * 6.2832 * 7.);
      c = mix(vec3(.05, .018, .008), vec3(.24, .1, .042), g * .6 + ring * .35); h = g * .7; r = .3 + g * .2; m = 0.;`],
    // woven table cloth
    cloth: [512, 1.4, `float x = sin(u.x * 6.2832 * 64.), y = sin(u.y * 6.2832 * 64.); float k = step(0., x * y), a = fb(u, 4., 1.); h = mix(abs(x), abs(y), k) * .5 + a; c = vec3(.62 + a * .5) * (.82 + .18 * mix(abs(x), abs(y), k)); r = .86 + a * .1; m = 0.;`],
    // chair leather: small cells with creases
    leather: [512, 1.3, `vec2 p = u * 34.; vec2 i = floor(p), f = fract(p); float d1 = 9., d2 = 9.; for (int b = -1; b < 2; b++) for (int a = -1; a < 2; a++) { vec2 o = vec2(float(a), float(b)); vec2 q = mod(i + o, 34.); float d = length(o + vec2(h1(q), h1(q + 41.)) - f); if (d < d1) { d2 = d1; d1 = d; } else d2 = min(d2, d); }
      float cr = smoothstep(0., .22, d2 - d1), a = fb(u, 5., 3.); h = cr * .7 + a * .5; c = vec3(.55 + cr * .35 + a * .2); r = .6 - cr * .2 + a * .1; m = 0.;`],
    // brushed gold and brass
    brass: [512, 0.3, `float b = vn(u, vec2(4., 220.), 1.) * .6 + vn(u, vec2(9., 410.), 2.) * .4, a = fb(u, 5., 4.); h = b * .5; c = vec3(1., .66, .24) * (.86 + b * .14) * (.88 + a * .16); r = .16 + b * .12 + smoothstep(.55, .8, a) * .16; m = 1.;`],
    // powder-coated steel (truss, lamps, frames)
    steel: [256, 0.6, `float a = fb(u, 30., 1.), s = fb(u, 5., 3.); h = a; c = vec3(.75 + s * .3); r = .42 + a * .16; m = .85;`],
    // acoustic wall panels
    panel: [512, 1.8, `float g = abs(fract(u.x * 12.) - .5) * 2.; float s = smoothstep(.12, .3, g), e = edge(u, 1., .012), a = fb(u, 24., 2.); h = s * 1.4 * e + a * .12; c = vec3(.03, .045, .12) * (.4 + .6 * s) * (.7 + a * .5) * mix(.25, 1., e); r = .7 + a * .2; m = 0.;`],
  };

  IPLA.hallGfx = function (canvas) {
    const T = THREE;
    T.ColorManagement.legacyMode = false; // hex colours are sRGB, lighting is linear
    let ren;
    try { ren = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch { return null; }
    if (!ren.capabilities.isWebGL2 || !(ren.extensions.has('EXT_color_buffer_float') || ren.extensions.has('EXT_color_buffer_half_float'))) { ren.dispose(); return null; }
    ren.outputEncoding = T.LinearEncoding; ren.toneMapping = T.NoToneMapping;
    ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.shadowMap.autoUpdate = false;
    const scene = new T.Scene(); const camera = new T.PerspectiveCamera(40, 1, 0.5, 80);
    const G = { ren, scene, camera, q: 1, tex: {}, bloom: 0.75, exposure: 1, flash: 0 };
    let L = LEVELS[1];

    // ---------- full-screen passes ----------
    const qs = new T.Scene(); const qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); const qg = new T.BufferGeometry();
    qg.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const qm = new T.Mesh(qg); qm.frustumCulled = false; qs.add(qm);
    const pass = (fragmentShader, uniforms, extra) => new T.ShaderMaterial({ uniforms, fragmentShader, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', ...extra });
    const draw = (mat, target) => { qm.material = mat; ren.setRenderTarget(target); ren.render(qs, qc); };

    // ---------- PBR texture sets ----------
    const tiles = {};
    function bakeTextures() { // runs again after a lost WebGL context
      const tile = (s, srgb) => new T.WebGLRenderTarget(s, s, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping,
        depthBuffer: false, encoding: srgb ? T.sRGBEncoding : T.LinearEncoding, anisotropy: Math.min(8, ren.capabilities.getMaxAnisotropy()) });
      const bumpU = { tS: { value: null }, uK: { value: 1 } };
      const bump = pass(`precision highp float; uniform sampler2D tS; uniform float uK; void main(){ ivec2 z = textureSize(tS, 0), i = ivec2(gl_FragCoord.xy);
        #define H(a, b) texelFetch(tS, (i + ivec2(a, b) + z) % z, 0).r
        vec3 n = normalize(vec3((H(-1, 0) - H(1, 0)) * uK, (H(0, -1) - H(0, 1)) * uK, 1.)); gl_FragColor = vec4(n * .5 + .5, 1.); }`, bumpU);
      for (const [k, [size, strength, code]] of Object.entries(SETS)) {
        const uMode = { value: 0 };
        const mat = pass(`${NOISE} void main(){ vec2 u = vUv; vec3 c; float h, r, m; ${code} gl_FragColor = uMode == 0 ? vec4(c, 1.) : uMode == 1 ? vec4(h, 0., 0., 1.) : vec4(1., clamp(r, .04, 1.), m, 1.); }`, { uMode });
        const t = tiles[k] = tiles[k] || [tile(size, true), tile(size), tile(size)];
        const height = new T.WebGLRenderTarget(size, size, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
        draw(mat, t[0]); uMode.value = 1; draw(mat, height); uMode.value = 2; draw(mat, t[2]);
        bumpU.tS.value = height.texture; bumpU.uK.value = strength * size / 256; draw(bump, t[1]);
        G.tex[k] = { map: t[0].texture, normalMap: t[1].texture, roughnessMap: t[2].texture, metalnessMap: t[2].texture };
        height.dispose(); mat.dispose();
      }
      bump.dispose(); ren.setRenderTarget(null);
    }

    // A small room of soft boxes, blurred into the light that metal and lacquer reflect.
    let envRT = null;
    function bakeEnv() {
      const s = new T.Scene(); const geo = new T.BoxGeometry(1, 1, 1);
      const box = (hex, k, x, y, z, a, b, c) => { const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: new T.Color(hex).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.scale.set(a, b, c); s.add(m); };
      box(0x081230, 0.6, 0, 0, 0, 24, 16, 24);
      box(0xfff0d8, 9, 0, 7, 4, 7, 0.2, 2); box(0xfff0d8, 7, -6, 6, 6, 2, 0.2, 5); box(0xfff0d8, 7, 6, 6, 6, 2, 0.2, 5);
      box(0x2f6bff, 5, 0, 1, -11, 16, 6, 0.2); box(0xff7a1a, 5, -11, 1, 0, 0.2, 7, 1.2); box(0xff7a1a, 5, 11, 1, 0, 0.2, 7, 1.2); box(0x9fc0ff, 4, 0, 3, 11, 9, 1.2, 0.2);
      const pm = new T.PMREMGenerator(ren); const old = envRT;
      envRT = pm.fromScene(s, 0.02); scene.environment = envRT.texture; pm.dispose(); if (old) old.dispose();
      s.children.forEach((m) => m.material.dispose()); geo.dispose();
    }

    const pbr = (set, o) => new T.MeshStandardMaterial({ ...G.tex[set], roughness: 1, metalness: 1, vertexColors: true, ...o });
    G.pbr = pbr;

    // ---------- planar mirrors ----------
    // Each mirror is a level surface at height y. The scene is drawn again from below it, then the
    // surface's own PBR maps decide how sharp (roughness), bent (normals) and strong (Fresnel) the image is.
    const mirrors = [];
    G.mirror = function (y, set, o) {
      // layer 0 is in every mirror; layer 1 (the tables and room) is skipped by the small stage-top mirror
      const M = { y, cam: new T.PerspectiveCamera(), rt: null, uTex: { value: null }, uMat: { value: new T.Matrix4() }, uOn: { value: 0 }, meshes: [] };
      if (!y) M.cam.layers.enable(1);
      const mat = pbr(set, { envMapIntensity: 0.25, ...o });
      mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, { tMir: M.uTex, uMirM: M.uMat, uMirOn: M.uOn });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform sampler2D tMir; uniform mat4 uMirM; uniform float uMirOn;')
          .replace('#include <output_fragment>', `{ vec4 mp = uMirM * vec4(vWP, 1.); vec3 wn = inverseTransformDirection(normal, viewMatrix); vec2 mu = mp.xy / mp.w + wn.xz * .05;
            float lod = roughnessFactor * 7.; vec2 px = exp2(lod) * .6 / vec2(textureSize(tMir, 0));
            vec3 mc = textureLod(tMir, mu, lod).rgb * .4 + (textureLod(tMir, mu + px, lod).rgb + textureLod(tMir, mu - px, lod).rgb + textureLod(tMir, mu + vec2(px.x, -px.y), lod).rgb + textureLod(tMir, mu + vec2(-px.x, px.y), lod).rgb) * .15;
            float nv = saturate(dot(normal, geometry.viewDir)); float fr = .2 + .8 * pow(1. - nv, 4.);
            outgoingLight += min(mc, vec3(12.)) * fr * uMirOn * (1. - roughnessFactor * .7); }
            #include <output_fragment>`);
      };
      M.mat = mat; mirrors.push(M); return M;
    };
    const cp = new T.Vector3(); const look = new T.Vector3(); const plane = new T.Plane(); const cq = new T.Vector4(); const up = new T.Vector3(0, 1, 0); const pt = new T.Vector3();
    const bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    function drawMirror(M) {
      const c = M.cam; cp.setFromMatrixPosition(camera.matrixWorld); camera.getWorldDirection(look).add(cp);
      c.position.set(cp.x, 2 * M.y - cp.y, cp.z); look.y = 2 * M.y - look.y; c.up.set(0, 1, 0); c.lookAt(look); c.updateMatrixWorld();
      // three.js cameras cannot be left-handed, so this image is flipped top to bottom; the texture matrix undoes it
      c.projectionMatrix.copy(camera.projectionMatrix);
      const e = c.projectionMatrix.elements; e[9] = -e[9];
      M.uMat.value.copy(bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
      // cut away everything under the surface with a slanted near plane
      pt.set(0, M.y, 0); plane.setFromNormalAndCoplanarPoint(up, pt).applyMatrix4(c.matrixWorldInverse); cq.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const qx = (Math.sign(cq.x) + e[8]) / e[0]; const qy = (Math.sign(cq.y) + e[9]) / e[5]; const qw = (1 + e[10]) / e[14];
      cq.multiplyScalar(2 / (cq.x * qx + cq.y * qy - cq.z + cq.w * qw)); e[2] = cq.x; e[6] = cq.y; e[10] = cq.z + 1; e[14] = cq.w;
      c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
      M.meshes.forEach((m) => { m.visible = false; });
      ren.setRenderTarget(M.rt); ren.render(scene, c);
      M.meshes.forEach((m) => { m.visible = true; });
    }

    // ---------- bloom and grade ----------
    const F = { tS: { value: null }, tB: { value: null }, uPx: { value: new T.Vector2() }, uTh: { value: 0 }, uBloom: { value: 1 }, uExp: { value: 1 } };
    const down = pass(`varying vec2 vUv; uniform sampler2D tS; uniform vec2 uPx; uniform float uTh;
      vec3 s(float x, float y){ vec3 c = min(texture2D(tS, vUv + vec2(x, y) * uPx).rgb, vec3(40.)); if (uTh > 0.) { c = max(c, vec3(0.)); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uTh, uTh * 2.5, l) / (1. + l * .05); } return c; }
      void main(){ gl_FragColor = vec4(s(0., 0.) * .2 + (s(1., 1.) + s(-1., 1.) + s(1., -1.) + s(-1., -1.)) * .15 + (s(2., 0.) + s(-2., 0.) + s(0., 2.) + s(0., -2.)) * .05, 1.); }`, { tS: F.tS, uPx: F.uPx, uTh: F.uTh });
    const upP = pass(`varying vec2 vUv; uniform sampler2D tS; uniform vec2 uPx; vec3 s(float x, float y){ return texture2D(tS, vUv + vec2(x, y) * uPx).rgb; }
      void main(){ gl_FragColor = vec4((s(0., 0.) * 4. + (s(1., 0.) + s(-1., 0.) + s(0., 1.) + s(0., -1.)) * 2. + s(1., 1.) + s(-1., 1.) + s(1., -1.) + s(-1., -1.)) / 16. * .75, 1.); }`, { tS: F.tS, uPx: F.uPx }, { blending: T.AdditiveBlending, transparent: true });
    const final = pass(`varying vec2 vUv; uniform sampler2D tS, tB; uniform float uBloom, uExp;
      vec3 aces(vec3 v){ v = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * v; v = (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * v, 0., 1.); }
      void main(){ vec3 c = aces((texture2D(tS, vUv).rgb + texture2D(tB, vUv).rgb * uBloom) * uExp * 1.4); vec2 q = vUv - .5; c *= 1. - dot(q, q) * .5;
        c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; gl_FragColor = vec4(c, 1.); }`, { tS: F.tS, tB: F.tB, uBloom: F.uBloom, uExp: F.uExp });

    camera.layers.enable(1);
    let main = null; let mips = []; let shadowLight = null;
    const rt = (w, h, o) => new T.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...o });
    G.resize = function (w, h) {
      if (main) main.dispose(); mips.forEach((m) => m.dispose()); mips = [];
      const dpr = Math.min(window.devicePixelRatio || 1, L.dpr); const k = Math.min(1, Math.sqrt(L.px / (w * h * dpr * dpr)));
      ren.setPixelRatio(dpr * k); ren.setSize(w, h, false);
      const W = canvas.width; const H = canvas.height;
      main = rt(W, H, { depthBuffer: true, samples: L.msaa });
      for (let i = 1; i <= L.bloom; i++) mips.push(rt(W >> i, H >> i));
      mirrors.forEach((M, i) => {
        if (M.rt) M.rt.dispose();
        M.rt = i && !L.two ? null : rt(W * L.mirror, H * L.mirror, { depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
        M.uTex.value = M.rt ? M.rt.texture : null; M.uOn.value = M.rt ? 1 : 0;
      });
    };
    G.setQuality = function (q, w, h) {
      G.q = Math.max(0, Math.min(2, q)); L = LEVELS[G.q];
      if (shadowLight) { const s = shadowLight.shadow; if (s.map) { s.map.dispose(); s.map = null; } s.mapSize.set(L.shadow, L.shadow); }
      G.resize(w, h);
    };
    // Milliseconds per frame, waiting for the GPU to finish.
    G.bench = function (n = 5) {
      const gl = ren.getContext(); const px = new Uint8Array(4); const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      G.render(); G.render(); sync(); const t = performance.now(); for (let i = 0; i < n; i++) G.render(); sync(); return (performance.now() - t) / n;
    };
    G.shadowFrom = (light) => { shadowLight = light; };

    let tick = 0;
    G.render = function () {
      camera.updateMatrixWorld();
      ren.shadowMap.needsUpdate = tick++ % 3 === 0;
      for (const M of mirrors) if (M.rt) drawMirror(M);
      ren.setRenderTarget(main); ren.render(scene, camera);
      let src = main;
      mips.forEach((m, i) => { F.tS.value = src.texture; F.uPx.value.set(1 / src.width, 1 / src.height); F.uTh.value = i ? 0 : 1; draw(down, m); src = m; });
      ren.autoClear = false;
      for (let i = mips.length - 1; i > 0; i--) { F.tS.value = mips[i].texture; F.uPx.value.set(1 / mips[i].width, 1 / mips[i].height); draw(upP, mips[i - 1]); }
      ren.autoClear = true;
      F.tS.value = main.texture; F.tB.value = mips[0].texture; F.uBloom.value = G.bloom + G.flash; F.uExp.value = G.exposure;
      draw(final, null);
    };

    bakeTextures(); bakeEnv();
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => { bakeTextures(); bakeEnv(); });
    return G;
  };
})();
