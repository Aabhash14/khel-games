// Frame pipeline: shadow map -> planar mirror (HDR, mips) -> main pass (HDR, MSAA) -> bloom -> ACES, sharpen, grade.
// The render size follows the frame time, so a slow phone drops pixels before it drops frames.
import { LOOK as K } from './constants.js';
import { createCourt } from './court.js';

export const TIERS = [ // mirror is a fraction of the main picture
  { dpr: 1.25, msaa: 2, mirror: 0.35, shadow: 1024, bloom: 4 },
  { dpr: 1.75, msaa: 4, mirror: 0.5, shadow: 2048, bloom: 5 },
  { dpr: 2, msaa: 4, mirror: 0.75, shadow: 2048, bloom: 5 },
];

export function createGfx(canvas, tier = 1) {
  const T = globalThis.THREE; T.ColorManagement.legacyMode = false; const Q = TIERS[tier];
  const ren = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
  if (!ren.capabilities.isWebGL2 || !(ren.extensions.has('EXT_color_buffer_float') || ren.extensions.has('EXT_color_buffer_half_float'))) throw new Error('webgl2-hdr');
  ren.outputEncoding = T.LinearEncoding; ren.toneMapping = T.NoToneMapping; ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.info.autoReset = false; ren.autoClear = true;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(27, 2, 0.5, 120), U = { uTime: { value: 0 } };
  const court = createCourt(T, ren, U); scene.add(court.mesh);

  const qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), qm = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); qm.frustumCulled = false; qs.add(qm);
  const pass = (frag, uniforms, extra) => new T.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 vUv; ${frag}`, ...extra });
  const draw = (m, t) => { qm.material = m; ren.setRenderTarget(t); ren.render(qs, qc); };
  const S = () => ({ value: null }), V = () => ({ value: new T.Vector2() });
  const bright = pass(`uniform sampler2D t; uniform vec2 px; vec3 g(vec2 o){ vec3 c = min(texture2D(t, vUv + o * px).rgb, vec3(24.)); float l = max(c.r, max(c.g, c.b)), s = clamp(l - ${K.BLOOM_T.toFixed(3)} + ${K.BLOOM_KNEE.toFixed(3)}, 0., ${(2 * K.BLOOM_KNEE).toFixed(3)}); s = s * s / ${(4 * K.BLOOM_KNEE).toFixed(2)}; c *= max(s, l - ${K.BLOOM_T.toFixed(3)}) / max(l, 1e-4); return c / (1. + max(c.r, max(c.g, c.b)) * .15); }
    void main(){ gl_FragColor = vec4((g(vec2(-1.)) + g(vec2(1.)) + g(vec2(1., -1.)) + g(vec2(-1., 1.))) * .25, 1.); }`, { t: S(), px: V() });
  const down = pass('uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = texture2D(t, vUv).rgb * .5; c += (texture2D(t, vUv + px).rgb + texture2D(t, vUv - px).rgb + texture2D(t, vUv + px * vec2(1., -1.)).rgb + texture2D(t, vUv + px * vec2(-1., 1.)).rgb) * .125; gl_FragColor = vec4(c, 1.); }', { t: S(), px: V() });
  const up = pass('uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.); for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) c += texture2D(t, vUv + vec2(float(x), float(y)) * px).rgb * (2. - abs(float(x))) * (2. - abs(float(y))) / 16.; gl_FragColor = vec4(c, 1.); }', { t: S(), px: V() }, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor });
  const final = pass(`uniform sampler2D t, tB; uniform vec2 px; uniform float uT, uE, uB;
    vec3 aces(vec3 c){ c = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.); }
    vec3 look(vec3 c){ return pow(aces(c * uE), vec3(1. / 2.2)); }
    void main(){ vec3 c = look(texture2D(t, vUv).rgb + texture2D(tB, vUv).rgb * uB); // sharpen after the curve, so bright edges do not ring
      vec3 n = (look(texture2D(t, vUv + vec2(px.x, 0.)).rgb) + look(texture2D(t, vUv - vec2(px.x, 0.)).rgb) + look(texture2D(t, vUv + vec2(0., px.y)).rgb) + look(texture2D(t, vUv - vec2(0., px.y)).rgb)) * .25; c += clamp(c - n, -.08, .08) * .35;
      vec2 v = vUv - .5; c *= 1. - dot(v, v) * .42; c += (fract(sin(dot(gl_FragCoord.xy + uT, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 160.; gl_FragColor = vec4(c, 1.); }`, { t: S(), tB: S(), px: V(), uT: { value: 0 }, uE: { value: K.EXPOSURE }, uB: { value: K.BLOOM } });

  let main = null, mips = [], W = 0, H = 0, dprMax = 1, level = 0; const hide = [];
  const rt = (w, h, o) => new T.WebGLRenderTarget(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)), { type: T.HalfFloatType, depthBuffer: false, ...o });
  function build() {
    main?.dispose(); mips.forEach((m) => m.dispose()); const k = K.DRS[level] * dprMax, w = W * k, h = H * k; main = rt(w, h, { depthBuffer: true, samples: Q.msaa }); mips = []; for (let i = 0; i < Q.bloom; i++) mips.push(rt(w / 2 ** (i + 1), h / 2 ** (i + 1))); court.resize(w * Q.mirror, h * Q.mirror);
  }
  const G = { T, ren, scene, camera, U, court, hide, tier: Q, final,
    stats: { scale: 1, calls: 0, tris: 0 },
    resize() { W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; dprMax = Math.min(devicePixelRatio || 1, Q.dpr); ren.setPixelRatio(dprMax); ren.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); build(); },
    render(time) {
      ren.info.reset(); U.uTime.value = time; scene.updateMatrixWorld(); camera.updateMatrixWorld();
      ren.shadowMap.needsUpdate = true; ren.shadowMap.autoUpdate = false; // drawn once, by the mirror pass, and reused by the main pass
      court.render(scene, camera, hide); ren.setRenderTarget(main); ren.clear(); ren.render(scene, camera);
      const set = (m, tex, t) => { m.uniforms.t.value = tex.texture; m.uniforms.px.value.set(1 / tex.width, 1 / tex.height); draw(m, t); };
      ren.autoClear = false; set(bright, main, mips[0]); for (let i = 1; i < mips.length; i++) set(down, mips[i - 1], mips[i]); for (let i = mips.length - 1; i > 0; i--) set(up, mips[i], mips[i - 1]);
      final.uniforms.tB.value = mips[0].texture; final.uniforms.uT.value = time % 7; set(final, main, null); ren.autoClear = true; G.stats.calls = ren.info.render.calls; G.stats.tris = ren.info.render.triangles; G.stats.scale = K.DRS[level];
    } };
  // Dynamic resolution. Judged on the median of 40 frames so one hiccup does not count; it climbs back slowly and gives up on a level that failed twice.
  const ft = []; let good = 0; const fails = K.DRS.map(() => 0);
  G.adapt = (ms) => {
    if (ms > 200) return; ft.push(ms); if (ft.length < 40) return; const m = [...ft].sort((a, b) => a - b)[20]; ft.length = 0;
    if (m > K.DRS_SLOW && level < K.DRS.length - 1) { fails[level]++; level++; good = 0; build(); } else if (m < K.DRS_FAST && level > 0 && ++good >= 8 && fails[level - 1] < 2) { level--; good = 0; build(); }
  };
  return G;
}
