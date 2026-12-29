// The hardwood: baked PBR plank set, painted markings from exact distances, scuffs, contact shadows and a planar mirror.
// The mirror is a second camera under the floor. Its picture keeps a mip chain, and the surface roughness picks the mip.
import { COURT as C, LOOK as K } from './constants.js';

export const PLAYERS = 10;

const NOISE = `precision highp float; varying vec2 vUv;
  float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vn(vec2 u, vec2 p, float s){ u *= p; vec2 i = floor(u), f = fract(u); f = f*f*(3.-2.*f); vec2 o = vec2(s * 17.3, s * 9.1);
    #define HH(a) h1(mod(i + a, p) + o)
    return mix(mix(HH(vec2(0,0)), HH(vec2(1,0)), f.x), mix(HH(vec2(0,1)), HH(vec2(1,1)), f.x), f.y); }
  float fb(vec2 u, vec2 p, float s){ float a = .5, r = 0.; for (int i = 0; i < 4; i++) { r += a * vn(u, p, s + float(i)); p *= 2.; a *= .5; } return r / .94; }
  const float ROWS = 48., COLS = 4.; // 8.3 cm maple strips, about 1 m long, random stagger
  vec4 plank(vec2 u, out vec2 e){ float r = floor(u.y * ROWS), sh = h1(vec2(r, 3.7)); float x = u.x * COLS + sh; float c = mod(floor(x), COLS); e = vec2(min(fract(x), 1. - fract(x)) / COLS, min(fract(u.y * ROWS), 1. - fract(u.y * ROWS)) / ROWS); return vec4(r, c, h1(vec2(r, c + 11.)), h1(vec2(r + 5., c + 29.))); }
  float height(vec2 u){ vec2 e; vec4 p = plank(u, e); float m = ${K.TEX_M.toFixed(1)}; float gap = 1. - smoothstep(.0004, .0014, min(e.x, e.y) * m);
    float g = vn(vec2(u.x, u.y + p.z), vec2(24., 640.), p.w * 9.) * .5 + fb(u, vec2(12., 160.), 3.) * .5; return g * .16 - gap * 1.; }`;
const BAKE = {
  // rgb: square root of linear albedo, a: ambient occlusion
  albedo: `void main(){ vec2 e; vec4 p = plank(vUv, e); float m = ${K.TEX_M.toFixed(1)};
    float ring = fb(vec2(vUv.x, vUv.y + p.z * .3), vec2(5., 90.), p.w * 7.), fine = vn(vec2(vUv.x, vUv.y + p.z), vec2(30., 700.), 2.);
    vec3 a = mix(vec3(.50, .285, .125), vec3(.66, .42, .21), p.z); a *= .80 + ring * .30; a = mix(a, a * vec3(.80, .68, .55), smoothstep(.56, .74, ring) * .5); a *= .94 + fine * .10; a *= .93 + p.w * .14;
    float gap = 1. - smoothstep(.0004, .0016, min(e.x, e.y) * m); a *= 1. - gap * .62; gl_FragColor = vec4(sqrt(a), 1. - gap * .5); }`,
  // rg: normal x and z, b: roughness detail, a: scuff mask
  surface: `void main(){ float d = 1. / ${K.TEX_PX.toFixed(1)}; vec2 e; vec4 p = plank(vUv, e); float h = height(vUv);
    vec2 n = vec2(height(vUv - vec2(d, 0.)) - height(vUv + vec2(d, 0.)), height(vUv - vec2(0., d)) - height(vUv + vec2(0., d))) * .10;
    n += (vec2(p.w, p.z) - .5) * vec2(.004, .012); // no two boards lie quite flat, which breaks up the reflections
    float sc = 0.; for (int i = 0; i < 26; i++) { float k = float(i); vec2 c = vec2(h1(vec2(k, 1.)), h1(vec2(k, 2.))), q = fract(vUv - c + .5) - .5; float an = h1(vec2(k, 3.)) * 6.283, l = .012 + h1(vec2(k, 4.)) * .03; q = mat2(cos(an), -sin(an), sin(an), cos(an)) * q; q.y += q.x * q.x * (h1(vec2(k, 6.)) - .5) * 24.; sc = max(sc, smoothstep(l, l * .4, abs(q.x)) * smoothstep(.0032, .0006, abs(q.y)) * (.4 + .6 * h1(vec2(k, 5.)))); }
    gl_FragColor = vec4(n * .5 / .25 + .5, fb(vUv, vec2(6.), 5.) * .6 + fb(vUv, vec2(60., 90.), 8.) * .4, sc); }`,
};

export function createCourt(T, ren, U) {
  const rtOpt = { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: Math.min(8, ren.capabilities.getMaxAnisotropy()) };
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new T.Scene(), quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; sc.add(quad);
  const bake = (frag) => { const rt = new T.WebGLRenderTarget(K.TEX_PX, K.TEX_PX, rtOpt); quad.material = new T.ShaderMaterial({ depthTest: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: NOISE + frag }); ren.setRenderTarget(rt); ren.render(sc, cam); ren.setRenderTarget(null); quad.material.dispose(); return rt.texture; };

  Object.assign(U, {
    tWood: { value: bake(BAKE.albedo) }, tSurf: { value: bake(BAKE.surface) }, tMirror: { value: null }, uMirror: { value: new T.Matrix4() }, uMirrorPx: { value: new T.Vector2(1, 1) },
    uBall: { value: new T.Vector4(0, -9, 0, 0.1) }, uFeet: { value: Array.from({ length: PLAYERS * 2 }, () => new T.Vector4(0, -9, 0, 0)) }, uReflect: { value: K.REFLECT }, uRough: { value: K.COURT_ROUGH }, uScuff: { value: K.COURT_ROUGH_SCUFF },
  });

  const mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0 }); // the mirror replaces the environment map here
  mat.onBeforeCompile = (s) => {
    for (const k of ['tWood', 'tSurf', 'tMirror', 'uMirror', 'uMirrorPx', 'uBall', 'uFeet', 'uReflect', 'uRough', 'uScuff']) s.uniforms[k] = U[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec4 vM; uniform mat4 uMirror;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wp = modelMatrix * vec4(position, 1.); vW = wp.xyz; vM = uMirror * wp;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; varying vec4 vM; uniform sampler2D tWood, tSurf, tMirror; uniform vec2 uMirrorPx; uniform vec4 uBall, uFeet[${PLAYERS * 2}]; uniform float uReflect, uRough, uScuff;
      float ln(float d, float w){ float a = max(fwidth(d), 1e-4); return 1. - smoothstep(w * .5 - a * .5, w * .5 + a * .5, abs(d)); }
      float fill(float d){ float a = max(fwidth(d), 1e-4); return 1. - smoothstep(-a * .5, a * .5, d); }
      float hide(vec4 c, vec3 w){ vec3 d = c.xyz - w; float r2 = c.w * c.w, l2 = dot(d, d); return l2 > r2 * 90. ? 1. : 1. - clamp(r2 / max(l2, r2) * max(d.y, 0.) / sqrt(l2) * 1.8, 0., .92); }
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
      .replace('#include <map_fragment>', `
        const float HL = ${(C.L / 2).toFixed(2)}, HW = ${(C.W / 2).toFixed(2)}, LW = ${C.LINE.toFixed(3)};
        vec2 cuv = vW.xz / ${K.TEX_M.toFixed(1)}; vec4 wood = texture2D(tWood, cuv), surf = texture2D(tSurf, cuv); vec4 surf2 = texture2D(tSurf, cuv.yx * .37 + .31);
        vec3 col = wood.rgb * wood.rgb; vec2 q = abs(vW.xz); float gx = HL - q.x;
        float inside = max(q.x - HL, q.y - HW);
        float area = length(vec2(gx, max(0., q.y - ${(C.GOAL_W / 2).toFixed(2)}))) - ${C.AREA_R.toFixed(1)}, circ = length(vW.xz) - ${C.CENTRE_R.toFixed(1)};
        // stain sits in the grain, so the boards still show through the colour
        float grain = dot(col, vec3(.33)) * 2.6; vec3 crimson = vec3(.27, .018, .03) * grain, navy = vec3(.018, .06, .155) * grain;
        col = mix(col, crimson, .93 * max(fill(area) * step(inside, 0.), fill(circ))); col = mix(col, navy, .95 * (1. - fill(inside)));
        float L = ln(inside + LW * .5, LW), in1 = step(inside, 0.);
        L = max(L, in1 * ln(vW.x, LW)); L = max(L, ln(circ + LW * .5, LW)); L = max(L, in1 * ln(area + LW * .5, LW));
        L = max(L, fill(length(vW.xz) - .1)); L = max(L, fill(length(vec2(gx - ${C.PENALTY.toFixed(1)}, q.y)) - .1)); L = max(L, fill(length(vec2(gx - ${C.SECOND_PENALTY.toFixed(1)}, q.y)) - .1));
        L = max(L, in1 * ln(length(vec2(gx, HW - q.y)) - .25, LW)); L = max(L, step(abs(q.y - HW), .4) * ln(q.x - ${C.SUB_ZONE.toFixed(1)}, LW));
        float wear = smoothstep(.45, .8, surf2.b) * .16; col = mix(col, vec3(.80, .80, .77) * (.92 + wood.a * .08), L * (.95 - wear)); col *= wood.a;
        float scuff = clamp(surf.a * .9 + surf2.a * .7, 0., 1.); col *= 1. - scuff * .22;
        float haze = surf2.b * .6 + texture2D(tSurf, cuv * .11).b * .4; // where the polish has been walked off
        float rough = clamp(uRough * (.72 + haze * .56) + scuff * uScuff + (1. - wood.a) * .3 + L * .05, .05, 1.);
        // contact shadows: each foot and the ball hides part of the ceiling from the floor
        float occ = hide(uBall, vW); for (int i = 0; i < ${PLAYERS * 2}; i += 2) { vec2 d = uFeet[i].xz - vW.xz; if (dot(d, d) < 4.) occ *= hide(uFeet[i], vW) * hide(uFeet[i + 1], vW); }
        diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <normal_fragment_maps>', 'vec2 nn = (surf.rg - .5) * .5 / max(1., length(fwidth(vW.xz)) * 90.); vec3 wN = normalize(vec3(nn.x, 1., nn.y)); normal = normalize((viewMatrix * vec4(wN, 0.)).xyz);')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= occ; reflectedLight.directDiffuse *= mix(1., occ, .7); reflectedLight.directSpecular *= occ;
        vec3 V = normalize(cameraPosition - vW); float nv = clamp(dot(wN, V), 0., 1.), F = ${K.COURT_F0} + (max(1. - rough, ${K.COURT_F0}) - ${K.COURT_F0}) * pow(1. - nv, 5.);
        vec2 muv = vM.xy / vM.w + nn * vec2(.5, .9); float lod = rough * ${K.REFLECT_LOD.toFixed(1)}; vec2 px = uMirrorPx * exp2(lod); float j = hash(gl_FragCoord.xy) - .5;
        // glossy streak: more taps up and down the picture than across it, as grazing reflections smear
        vec3 R = textureLod(tMirror, muv + px * vec2(j * .5, 0.), lod).rgb * .3;
        R += (textureLod(tMirror, muv + px * vec2(.6, .8 + j), lod).rgb + textureLod(tMirror, muv + px * vec2(-.6, -.8 + j), lod).rgb) * .22; R += (textureLod(tMirror, muv + px * vec2(-.3, 1.9 + j), lod).rgb + textureLod(tMirror, muv + px * vec2(.3, -1.9 + j), lod).rgb) * .13;
        reflectedLight.indirectSpecular += R * F * uReflect * mix(1., occ, .35);`);
  };
  const mesh = new T.Mesh(new T.PlaneGeometry(C.L + C.RUNOFF_X * 2, C.W + C.RUNOFF_Z * 2).rotateX(-Math.PI / 2), mat); mesh.receiveShadow = true;

  // ---------- planar mirror ----------
  const vcam = new T.PerspectiveCamera(), n = new T.Vector3(), t = new T.Vector3(), bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1); let rt = null;
  return { mesh, get target() { return rt; },
    resize(w, h) { rt?.dispose(); w = Math.max(64, Math.round(w)); h = Math.max(64, Math.round(h)); rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true }); U.tMirror.value = rt.texture; U.uMirrorPx.value.set(1 / w, 1 / h); },
    // Reflect the camera in y = 0. Everything in the hall stands above the floor, so no oblique clip plane is needed.
    render(scene, camera, hide) {
      vcam.position.copy(camera.position); vcam.position.y *= -1; camera.getWorldDirection(n); n.y *= -1; vcam.up.set(0, 1, 0).applyQuaternion(camera.quaternion); vcam.up.y *= -1; vcam.up.negate(); t.copy(vcam.position).add(n); vcam.lookAt(t);
      vcam.projectionMatrix.copy(camera.projectionMatrix); vcam.projectionMatrixInverse.copy(camera.projectionMatrixInverse); vcam.updateMatrixWorld(); U.uMirror.value.copy(bias).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
      const was = hide.map((o) => o.visible); hide.forEach((o) => { o.visible = false; }); mesh.visible = false; const au = ren.shadowMap.autoUpdate; ren.shadowMap.autoUpdate = false;
      ren.setRenderTarget(rt); ren.clear(); ren.render(scene, vcam); ren.shadowMap.autoUpdate = au; mesh.visible = true; hide.forEach((o, i) => { o.visible = was[i]; });
    } };
}
